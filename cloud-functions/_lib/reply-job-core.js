const JOB_ID = /^[0-9a-f]{32}$/;
const MAX_BODY_BYTES = 2_000_000;
const MAX_SSE_LINE_CHARS = 1_000_000;
const MAX_JOB_AGE = 10 * 60 * 1000;
const RETENTION_MS = 24 * 60 * 60 * 1000;
const RETRY_STATUSES = new Set([400, 415, 422, 501]);
const ROLES = new Set(['system', 'user', 'assistant']);
const BASE_HEADERS = {
  'X-Snow-Reply-Job': '1',
  'Cache-Control': 'no-store'
};
const encoder = new TextEncoder();

// Serialize the existence check and initial write within this instance.
const reservations = new Map();

function json(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...BASE_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function storageUnavailable() {
  return json(503, { error: 'storage-unavailable' });
}

async function requestOwner(request) {
  const cookies = request.headers.get('cookie');
  if (!cookies) return '';

  for (const cookie of cookies.split(';')) {
    const separator = cookie.indexOf('=');
    if (separator < 0 || cookie.slice(0, separator).trim() !== 'xl_gate') continue;

    const value = cookie.slice(separator + 1).trim();
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(value));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  return '';
}

function validId(id) {
  return typeof id === 'string' && id.length === 32 && JOB_ID.test(id);
}

function jobTimestamp(id) {
  return Number.parseInt(id.slice(0, 12), 16);
}

function endpointURL(value) {
  if (typeof value !== 'string') return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' || url.username || url.password ||
      url.href.includes('#') || !url.pathname.endsWith('/chat/completions')) {
    return null;
  }

  const host = url.hostname.replace(/\.+$/, '');
  if (host.includes('[') || host === 'localhost' ||
      /\.(?:localhost|local|internal)$/.test(host)) {
    return null;
  }

  // WHATWG URL normalizes alternate IPv4 spellings before this check.
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)) {
      return null;
    }
  }

  return url.href;
}

function cancelQuietly(streamOrReader) {
  try {
    streamOrReader?.cancel().catch(() => {});
  } catch {
    // The underlying stream may already be closed or locked.
  }
}

async function readRequest(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    return { tooLarge: true };
  }
  const { body } = request;
  if (!body) return { text: '' };

  if (typeof body.getReader === 'function') {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return { text: text + decoder.decode() };

        bytes += value.byteLength;
        if (bytes > MAX_BODY_BYTES) {
          cancelQuietly(reader);
          return { tooLarge: true };
        }
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }
  }

  // EdgeOne Makers Node runtime (observed 2026-12-03): request.body has no getReader(),
  // and iterating it can race with the platform's own buffering (empty body). Its
  // request.arrayBuffer()/text() return the full body reliably, so prefer them.
  if (typeof request.arrayBuffer === 'function') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > MAX_BODY_BYTES) return { tooLarge: true };
    return { text: new TextDecoder().decode(buf) };
  }

  if (typeof request.text === 'function') {
    const text = await request.text();
    if (encoder.encode(text).byteLength > MAX_BODY_BYTES) return { tooLarge: true };
    return { text };
  }

  if (typeof body[Symbol.asyncIterator] === 'function') {
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    for await (const chunk of body) {
      const value = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        if (typeof body.destroy === 'function') {
          try {
            body.destroy();
          } catch {
            // The body may already be closed.
          }
        } else {
          cancelQuietly(body);
        }
        return { tooLarge: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { text: text + decoder.decode() };
  }

  return { text: '' };
}

async function reserve(store, key, record) {
  const previous = reservations.get(key);
  let release;
  const current = new Promise(resolve => { release = resolve; });
  reservations.set(key, current);
  try {
    await previous;
    if (await store.get(key, { type: 'json' }) != null) return false;
    await store.set(key, JSON.stringify(record));
    return true;
  } finally {
    if (reservations.get(key) === current) reservations.delete(key);
    release();
  }
}

async function cleanup(store, cutoff) {
  try {
    let cursor;
    do {
      const page = await store.list(cursor
        ? { prefix: 'jobs/', cursor }
        : { prefix: 'jobs/' });
      const blobs = Array.isArray(page) ? page : page?.blobs ?? [];
      for (const blob of blobs) {
        const key = typeof blob === 'string' ? blob : blob?.key;
        if (typeof key !== 'string') continue;
        const match = /^jobs\/([0-9a-f]{32})\.json$/.exec(key);
        if (match && jobTimestamp(match[1]) < cutoff) {
          try {
            await store.delete(key);
          } catch {
            // Continue cleaning up other records.
          }
        }
      }
      const next = page?.cursor;
      if (!next || next === cursor || page?.hasMore === false) break;
      cursor = next;
    } while (cursor);
  } catch {
    // Cleanup must not affect a reply.
  }
}

function abortable(signal, operation) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });

    function finish(settle, value) {
      signal.removeEventListener('abort', abort);
      settle(value);
    }

    try {
      Promise.resolve(operation()).then(
        value => finish(resolve, value),
        error => finish(reject, error)
      );
    } catch (error) {
      finish(reject, error);
    }
  });
}

class ReplyError extends Error {
  constructor(message, status, upstreamStatus) {
    super(message);
    this.status = status;
    this.upstreamStatus = upstreamStatus;
  }
}

function replyText(data, streaming) {
  if (data?.error && typeof data.error === 'object') {
    // Do not relay provider error details, which may echo request data.
    throw new ReplyError('上游接口返回错误', 502);
  }

  const choice = data?.choices?.[0];
  const candidates = streaming
    ? [choice?.delta?.content, choice?.message?.content, choice?.text]
    : [choice?.message?.content];
  return candidates.find(value => typeof value === 'string') ?? '';
}

async function readSSE(body, signal, append) {
  if (!body) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let skipLF = false;
  let ended = false;

  async function line(value) {
    if (!value.startsWith('data:')) return;
    const payload = value.slice(5).trim();
    if (!payload || payload === '[DONE]') return;

    let data;
    try {
      data = JSON.parse(payload);
    } catch {
      return;
    }

    const chunk = replyText(data, true);
    if (chunk) await append(chunk);
  }

  try {
    for (;;) {
      const { done, value } = await abortable(signal, () => reader.read());
      const decoded = done ? decoder.decode() : decoder.decode(value, { stream: true });
      const pendingLength = buffer.length;
      if (decoded) {
        buffer += skipLF && decoded.startsWith('\n') ? decoded.slice(1) : decoded;
        skipLF = false;
      }

      let start = 0;
      for (let i = pendingLength; i < buffer.length; i++) {
        const char = buffer[i];
        if (char !== '\r' && char !== '\n') {
          if (i - start >= MAX_SSE_LINE_CHARS) {
            throw new ReplyError('上游接口返回格式无效', 502);
          }
          continue;
        }
        signal.throwIfAborted();
        await line(buffer.slice(start, i));
        if (char === '\r') {
          if (buffer[i + 1] === '\n') i++;
          else if (i === buffer.length - 1) skipLF = true;
        }
        start = i + 1;
      }
      buffer = buffer.slice(start);

      if (done) {
        ended = true;
        if (buffer) await line(buffer);
        return;
      }
    }
  } finally {
    if (!ended) cancelQuietly(reader);
    reader.releaseLock();
  }
}

// Settings diagnostics share the deployed, gated route but never create a reply job.
// An operator must explicitly allow each exact API base; no arbitrary relay.
const DIAGNOSTIC_HEADER = 'X-Snow-Api-Diagnostic';

function diagnosticJSON(status, value) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...BASE_HEADERS, [DIAGNOSTIC_HEADER]: '1', 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function diagnosticBase(value) {
  if (typeof value !== 'string' || value.length > 1024) return null;
  try {
    const url = new URL(value.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, ''));
    if (url.search || url.hash || url.port ||
        !/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(url.hostname) ||
        !/[a-z]/i.test(url.hostname.split('.').at(-1)) ||
        !endpointURL(url.href.replace(/\/+$/, '') + '/chat/completions')) return null;
    return url.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

// The public browser origin is operator-owned configuration. Cloud gateways may
// rewrite request.url; Host and forwarded headers are not trusted origin authorities.
function diagnosticOriginAllowed(context) {
  const configured = context.env?.SNOWFALL_API_DIAGNOSTIC_ORIGIN;
  if (typeof configured !== 'string' || !configured || configured.length > 512) return false;
  try {
    const url = new URL(configured);
    if (url.protocol !== 'https:' || url.port || configured !== url.origin) return false;
  } catch {
    return false;
  }
  const headers = context.request.headers;
  const site = headers.get('Sec-Fetch-Site');
  return headers.get('Origin') === configured && (site === null || site === 'same-origin');
}

async function handleDiagnostic(context, input, fetchImpl) {
  const { request } = context;
  const unavailable = () => diagnosticJSON(400, { error: 'diagnostic-unavailable' });
  const allowed = new Set(String(context.env?.SNOWFALL_API_DIAGNOSTIC_BASES || '')
    .split(/[\s,;]+/).map(diagnosticBase).filter(Boolean));
  const base = diagnosticBase(input.base);
  if (!base || !allowed.has(base)) return unavailable();
  // This route requires the deployment's existing signed-cookie middleware.
  // Presence alone is NOT authentication; it is only an additional defense here.
  if (!diagnosticOriginAllowed(context) || !await requestOwner(request)) {
    return diagnosticJSON(403, { error: 'diagnostic-forbidden' });
  }
  const { diagnostic, key, model } = input;
  if (diagnostic === 'capability') {
    if (Object.hasOwn(input, 'key')) return diagnosticJSON(400, { error: 'bad-diagnostic' });
    return diagnosticJSON(200, { allowed: true });
  }
  if (!['models', 'connection'].includes(diagnostic) ||
      typeof key !== 'string' || !key.length || key.length > 4096 ||
      (diagnostic === 'connection' && (typeof model !== 'string' || !model.length || model.length > 200))) {
    return diagnosticJSON(400, { error: 'bad-diagnostic' });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), diagnostic === 'models' ? 25000 : 55000);
  try {
    const response = await fetchImpl(base + (diagnostic === 'models' ? '/models' : '/chat/completions'), {
      method: diagnostic === 'models' ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json',
        ...(diagnostic === 'connection' ? { 'Content-Type': 'application/json' } : {}) },
      ...(diagnostic === 'connection' ? { body: JSON.stringify({ model,
        messages: [{ role: 'user', content: '只回复：好' }], max_tokens: 16, stream: false }) } : {}),
      redirect: 'error', credentials: 'omit', signal: controller.signal
    });
    if (!response.ok) {
      cancelQuietly(response.body);
      return diagnosticJSON(response.status >= 400 && response.status <= 599 ? response.status : 502,
        { error: 'upstream-error' });
    }
    const body = await readRequest(response);
    if (body.tooLarge) return diagnosticJSON(502, { error: 'bad-upstream-format' });
    const value = JSON.parse(body.text);
    if (diagnostic === 'connection') {
      return diagnosticJSON(200, { connected: Boolean(value?.choices?.[0]?.message) });
    }
    const models = value?.data || value?.models;
    if (!Array.isArray(models)) return diagnosticJSON(502, { error: 'bad-upstream-format' });
    const ids = models.map(item => item?.id || item?.name)
      .filter(id => typeof id === 'string' && id.length > 0 && id.length <= 200 && !id.includes(key))
      .slice(0, 10000);
    return diagnosticJSON(200, { data: ids.map(id => ({ id })) });
  } catch {
    return diagnosticJSON(controller.signal.aborted ? 504 : 502, { error: 'diagnostic-failed' });
  } finally {
    clearTimeout(timer);
  }
}

export async function handleReplyJob(context, {
  getStore,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  maxMs = 110000,
  flushMs = 2000,
  cleanupChance = 0.1,
  maxTextChars = 200000
}) {
  const { request } = context;
  const { method } = request;

  if (method === 'GET' || method === 'DELETE') {
    const id = new URL(request.url).searchParams.get('id');
    if (!validId(id)) return json(400, { error: 'bad-job' });
    const key = `jobs/${id}.json`;

    try {
      const store = await getStore();
      const record = await store.get(key, { type: 'json' });
      const owned = record != null &&
        (Object.hasOwn(record, 'owner') ? record.owner : '') === await requestOwner(request);

      if (method === 'DELETE') {
        if (owned) await store.delete(key);
        return new Response(null, { status: 204, headers: BASE_HEADERS });
      }

      if (!owned) return json(404, { status: 'missing' });
      const { status, text, error, upstreamStatus, createdAt, updatedAt } = record;
      return json(200, { status, text, error, upstreamStatus, createdAt, updatedAt });
    } catch {
      return storageUnavailable();
    }
  }

  if (method !== 'POST') return json(405, { error: 'method-not-allowed' });

  let input;
  try {
    const body = await readRequest(request);
    if (body.tooLarge) return json(413, { error: 'body-too-large' });
    input = JSON.parse(body.text);
  } catch {
    return json(400, { error: 'bad-json' });
  }

  if (['capability', 'models', 'connection'].includes(input?.diagnostic)) {
    return handleDiagnostic(context, input, fetchImpl);
  }

  const { jobId, key, model, messages } = input ?? {};
  const createdAt = now();
  if (!validId(jobId) || Math.abs(createdAt - jobTimestamp(jobId)) > MAX_JOB_AGE) {
    return json(400, { error: 'bad-job' });
  }

  const endpoint = endpointURL(input.endpoint);
  if (!endpoint) return json(400, { error: 'bad-endpoint' });
  if (typeof key !== 'string' || !key.length || key.length > 4096) {
    return json(400, { error: 'bad-key' });
  }
  if (typeof model !== 'string' || !model.length || model.length > 200) {
    return json(400, { error: 'bad-model' });
  }
  if (!Array.isArray(messages) || !messages.length || messages.length > 400 ||
      !messages.every(message => ROLES.has(message?.role) && typeof message.content === 'string')) {
    return json(400, { error: 'bad-messages' });
  }

  const blobKey = `jobs/${jobId}.json`;
  let record;
  let store;
  try {
    record = {
      v: 1,
      owner: await requestOwner(request),
      status: 'running',
      text: '',
      createdAt,
      updatedAt: createdAt
    };
    store = await getStore();
    if (!await reserve(store, blobKey, record)) {
      return json(409, { error: 'job-exists' });
    }
  } catch {
    return storageUnavailable();
  }

  let clientGone = false;
  let controller;
  const body = new ReadableStream({
    start(value) {
      controller = value;
    },
    cancel() {
      clientGone = true;
    }
  });

  function emit(event) {
    if (clientGone) return;
    try {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
    } catch {
      clientGone = true;
    }
  }

  async function run() {
    let text = '';
    let lastFlush = now();
    const upstreamAbort = new AbortController();
    let signal;
    let final = { status: 'done' };
    let event;

    async function append(chunk) {
      signal.throwIfAborted();
      const remaining = maxTextChars - text.length;
      const tooLong = chunk.length > remaining;
      const delta = tooLong ? chunk.slice(0, remaining) : chunk;
      text += delta;
      if (delta) emit({ type: 'delta', text: delta });

      if (tooLong) {
        const error = new ReplyError('回复过长，已截断', 413);
        upstreamAbort.abort(error);
        throw error;
      }

      const updatedAt = now();
      if (updatedAt - lastFlush >= flushMs) {
        try {
          await store.set(blobKey, JSON.stringify({ ...record, text, updatedAt }));
        } catch {
          // A failed checkpoint does not stop upstream reading.
        } finally {
          lastFlush = now();
        }
      }
    }

    try {
      signal = AbortSignal.any([AbortSignal.timeout(maxMs), upstreamAbort.signal]);
      const cleanMessages = messages.map(({ role, content }) => ({ role, content }));
      const send = stream => abortable(signal, () => fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
          Accept: stream ? 'text/event-stream' : 'application/json'
        },
        body: JSON.stringify({ model, messages: cleanMessages, stream }),
        redirect: 'error',
        signal
      }));

      let upstream = await send(true);
      if (!upstream.ok && RETRY_STATUSES.has(upstream.status)) {
        cancelQuietly(upstream.body);
        upstream = await send(false);
      }
      if (!upstream.ok) {
        cancelQuietly(upstream.body);
        throw new ReplyError(
          `上游接口返回 HTTP ${upstream.status}`,
          upstream.status,
          upstream.status
        );
      }

      if (upstream.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) {
        await readSSE(upstream.body, signal, append);
      } else {
        const data = await abortable(signal, () => upstream.json());
        const chunk = replyText(data, false);
        if (chunk) await append(chunk);
      }

      signal.throwIfAborted();
      if (!text.trim()) throw new ReplyError('上游接口没有返回可显示的文字', 502);
      event = { type: 'done', text };
    } catch (error) {
      if (upstreamAbort.signal.aborted) {
        const { status, message } = upstreamAbort.signal.reason;
        final = { status: 'partial', error: 'too-long' };
        event = { type: 'error', status, message };
      } else {
        const timedOut = signal?.aborted || error?.name === 'TimeoutError';
        const knownError = error instanceof ReplyError;
        const message = timedOut ? '上游接口超时' :
          knownError ? error.message : '上游接口请求失败';
        final = {
          status: text ? 'partial' : 'error',
          error: timedOut ? 'timeout' : message
        };
        if (!timedOut && knownError && error.upstreamStatus !== undefined) {
          final.upstreamStatus = error.upstreamStatus;
        }
        event = {
          type: 'error',
          status: timedOut ? 504 : knownError ? error.status : 502,
          message
        };
      }
    }

    try {
      await store.set(blobKey, JSON.stringify({
        ...record,
        ...final,
        text,
        updatedAt: now()
      }));
    } catch {
      event = { type: 'error', status: 503, message: '保存回复失败' };
    }

    emit(event);
    if (!clientGone) {
      try {
        controller.close();
      } catch {
        clientGone = true;
      }
    }
  }

  const work = run();
  context.waitUntil?.(work);
  if (Math.random() < cleanupChance) {
    const maintenance = cleanup(store, now() - RETENTION_MS);
    context.waitUntil?.(maintenance);
  }

  return new Response(body, {
    headers: { ...BASE_HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8' }
  });
}

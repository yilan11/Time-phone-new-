import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { handleReplyJob } from '../../cloud-functions/_lib/reply-job-core.js';

const URL_BASE = 'https://app.example.com/api/reply-job';
const NOW = 1_800_000_000_000;
const ENDPOINT = 'https://api.example.com/v1/chat/completions';
const KEY = 'secret-test-key-not-for-storage';
const MODEL = 'model-test-not-for-storage';
const MESSAGE = 'message-test-not-for-storage';
const encoder = new TextEncoder();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function jobId(timestamp = NOW) {
  return timestamp.toString(16).padStart(12, '0') + 'a'.repeat(20);
}

function data(chunk) {
  return `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`;
}

function sse(parts, beforeChunk = async () => {}) {
  let index = 0;
  let cancelled = false;
  return new Response(new ReadableStream({
    async pull(controller) {
      if (index === parts.length) {
        controller.close();
        return;
      }
      const i = index++;
      await beforeChunk(i);
      if (!cancelled) controller.enqueue(encoder.encode(parts[i]));
    },
    cancel() {
      cancelled = true;
    }
  }, { highWaterMark: 0 }), {
    headers: { 'Content-Type': 'text/event-stream' }
  });
}

function fakeStore({ writeDelay = 0 } = {}) {
  const values = new Map();
  const writes = [];
  let inFlight = 0;
  let maxInFlight = 0;

  return {
    values,
    writes,
    get maxInFlight() {
      return maxInFlight;
    },
    async get(key, options) {
      assert.deepEqual(options, { type: 'json' });
      return values.has(key) ? JSON.parse(values.get(key)) : null;
    },
    async set(key, value) {
      assert.equal(typeof value, 'string');
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        if (writeDelay) await sleep(writeDelay);
        writes.push(JSON.parse(value));
        values.set(key, value);
      } finally {
        inFlight--;
      }
    },
    async delete(key) {
      values.delete(key);
    },
    async list({ prefix }) {
      return {
        blobs: [...values.keys()].filter(key => key.startsWith(prefix)).map(key => ({ key }))
      };
    }
  };
}

function harness({
  store = fakeStore(),
  getStore = () => store,
  fetchImpl = async () => sse([data('好'), 'data: [DONE]\n\n']),
  ...overrides
} = {}) {
  const background = [];
  const calls = [];
  const deps = {
    getStore,
    async fetchImpl(...args) {
      calls.push(args);
      return fetchImpl(...args);
    },
    now: () => NOW,
    cleanupChance: 0,
    ...overrides
  };

  function request(method, id, body, headers) {
    const url = id === undefined ? URL_BASE : `${URL_BASE}?id=${encodeURIComponent(id)}`;
    return handleReplyJob({
      request: new Request(url, { method, body, headers }),
      waitUntil(promise) {
        background.push(promise);
      }
    }, deps);
  }

  function payload(fields) {
    return JSON.stringify({
      jobId: jobId(),
      endpoint: ENDPOINT,
      key: KEY,
      model: MODEL,
      messages: [{ role: 'user', content: MESSAGE }],
      ...fields
    });
  }

  function raw(fields, makeBody) {
    const {
      body,
      text,
      arrayBuffer
    } = makeBody(payload(fields));
    return handleReplyJob({
      request: {
        method: 'POST',
        url: URL_BASE,
        headers: new Headers({ 'Content-Type': 'application/json' }),
        body,
        text,
        arrayBuffer
      },
      waitUntil(promise) {
        background.push(promise);
      }
    }, deps);
  }

  return {
    store,
    calls,
    background,
    request,
    post(fields = {}) {
      return request('POST', undefined, payload(fields), { 'Content-Type': 'application/json' });
    },
    raw,
    record() {
      const raw = store.values.get(`jobs/${jobId()}.json`);
      return raw === undefined ? undefined : JSON.parse(raw);
    }
  };
}

function assertHeaders(response, type) {
  assert.equal(response.headers.get('X-Snow-Reply-Job'), '1');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  if (type) assert.equal(response.headers.get('Content-Type'), `${type}; charset=utf-8`);
}

async function assertJSON(response, status, value) {
  assert.equal(response.status, status);
  assertHeaders(response, 'application/json');
  assert.deepEqual(await response.json(), value);
}

async function events(response) {
  assert.equal(response.status, 200);
  assertHeaders(response, 'text/event-stream');
  return (await response.text()).trim().split('\n\n').filter(Boolean).map(frame => {
    assert.ok(frame.startsWith('data: '));
    return JSON.parse(frame.slice(6));
  });
}

test('POST rejects invalid endpoints before opening storage or calling upstream', async () => {
  const h = harness({ getStore: () => assert.fail('storage must not be opened') });
  for (const endpoint of [
    'not a URL',
    'http://api.example.com/v1/chat/completions',
    'https://localhost/v1/chat/completions',
    'https://api.localhost./v1/chat/completions',
    'https://api.local/v1/chat/completions',
    'https://api.internal/v1/chat/completions',
    'https://10.1.2.3/v1/chat/completions',
    'https://[2001:db8::1]/v1/chat/completions',
    'https://api.example.com/v1/chat/completions/extra',
    'https://user:password@api.example.com/v1/chat/completions',
    'https://api.example.com/v1/chat/completions#fragment'
  ]) {
    await assertJSON(await h.post({ endpoint }), 400, { error: 'bad-endpoint' });
  }
  assert.equal(h.calls.length, 0);
});

test('POST validates job IDs, timestamps, keys, models and messages', async () => {
  const h = harness({ getStore: () => assert.fail('storage must not be opened') });
  for (const id of ['bad', jobId().toUpperCase(), `${jobId()}\n`, jobId(NOW - 600001), jobId(NOW + 600001)]) {
    await assertJSON(await h.post({ jobId: id }), 400, { error: 'bad-job' });
  }
  for (const messages of [
    [], null, {}, [null], [{ role: 'tool', content: 'x' }],
    [{ role: 'user', content: 123 }],
    Array.from({ length: 401 }, () => ({ role: 'user', content: 'x' }))
  ]) {
    await assertJSON(await h.post({ messages }), 400, { error: 'bad-messages' });
  }
  await assertJSON(await h.post({ key: '' }), 400, { error: 'bad-key' });
  await assertJSON(await h.post({ model: 'x'.repeat(201) }), 400, { error: 'bad-model' });
  assert.equal(h.calls.length, 0);
});

test('POST rejects malformed JSON and oversized request bytes', async () => {
  const h = harness({ getStore: () => assert.fail('storage must not be opened') });
  await assertJSON(await h.request('POST', undefined, '{'), 400, { error: 'bad-json' });
  await assertJSON(await h.request('POST', undefined, '{}', {
    'Content-Length': '2000001'
  }), 413, { error: 'body-too-large' });
  await assertJSON(await h.request('POST', undefined, JSON.stringify('雪'.repeat(700000))),
    413, { error: 'body-too-large' });
});

test('POST accepts a Node-style async-iterable request body (EdgeOne runtime)', async () => {
  const h = harness();
  const messages = [{ role: 'user', content: `${MESSAGE}雪` }];
  const response = await h.raw({ messages }, json => {
    const bytes = Buffer.from(json);
    const split = bytes.indexOf(Buffer.from('雪')) + 1;
    return { body: Readable.from([bytes.subarray(0, split), bytes.subarray(split)]) };
  });

  assert.deepEqual(await events(response), [
    { type: 'delta', text: '好' },
    { type: 'done', text: '好' }
  ]);
  assert.equal(h.record().status, 'done');
  assert.deepEqual(JSON.parse(h.calls[0][1].body).messages, messages);
});

test('POST accepts a body without getReader or async iterator via arrayBuffer()', async () => {
  const h = harness();
  const response = await h.raw({}, json => ({
    body: {},
    async arrayBuffer() {
      return encoder.encode(json).buffer;
    }
  }));

  assert.deepEqual(await events(response), [
    { type: 'delta', text: '好' },
    { type: 'done', text: '好' }
  ]);
  assert.equal(h.record().status, 'done');
});

test('POST prefers text() over an already-drained Node-style body (EdgeOne race)', async () => {
  const h = harness();
  const response = await h.raw({}, json => ({
    body: Readable.from([]),
    async text() {
      return json;
    }
  }));

  assert.deepEqual(await events(response), [
    { type: 'delta', text: '好' },
    { type: 'done', text: '好' }
  ]);
  assert.equal(h.record().status, 'done');
});

test('POST rejects an oversized async-iterable body', async () => {
  const h = harness({ getStore: () => assert.fail('storage must not be opened') });
  const body = Readable.from([Buffer.alloc(1_000_000), Buffer.alloc(999_998), '雪']);

  await assertJSON(await h.raw({}, () => ({ body })), 413, { error: 'body-too-large' });
  assert.equal(body.destroyed, true);
  assert.equal(h.calls.length, 0);
});

test('POST returns 503 if getStore or the initial write throws', async () => {
  const store = fakeStore();
  store.set = async () => { throw new Error('write failed'); };
  for (const h of [
    harness({ getStore: () => { throw new Error('unavailable'); } }),
    harness({ store })
  ]) {
    await assertJSON(await h.post(), 503, { error: 'storage-unavailable' });
    assert.equal(h.calls.length, 0);
    assert.equal(h.background.length, 0);
  }
});

test('POST streams split SSE deltas, persists done, and never stores request credentials or input', async () => {
  const first = data('你好');
  const h = harness({
    fetchImpl: async () => sse([
      ': comment\r\n\r',
      '\ndata: invalid JSON\n\n',
      first.slice(0, 3),
      first.slice(3),
      'data: {"choices":[{"message":{"content":"，"}}]}\n\n',
      'data: {"choices":[{"text":"雪！"}]}\n\n',
      'data: [DONE]\n\n'
    ])
  });
  assert.deepEqual(await events(await h.post()), [
    { type: 'delta', text: '你好' },
    { type: 'delta', text: '，' },
    { type: 'delta', text: '雪！' },
    { type: 'done', text: '你好，雪！' }
  ]);
  assert.equal(h.background.length, 1);
  await h.background[0];

  assert.deepEqual(h.record(), {
    v: 1, owner: '', status: 'done', text: '你好，雪！', createdAt: NOW, updatedAt: NOW
  });
  for (const raw of [...h.store.values.values(), ...h.store.writes.map(record => JSON.stringify(record))]) {
    assert.equal(raw.includes(KEY), false);
    assert.equal(raw.includes(ENDPOINT), false);
    assert.equal(raw.includes(MODEL), false);
    assert.equal(raw.includes(MESSAGE), false);
    const record = JSON.parse(raw);
    for (const field of ['key', 'endpoint', 'model', 'messages']) {
      assert.equal(Object.hasOwn(record, field), false);
    }
  }

  const [[url, options]] = h.calls;
  assert.equal(url, ENDPOINT);
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  assert.equal(options.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(options.headers.Accept, 'text/event-stream');
  assert.deepEqual(JSON.parse(options.body), {
    model: MODEL, messages: [{ role: 'user', content: MESSAGE }], stream: true
  });
});

test('reader.cancel mid-stream leaves upstream reading and persistence running', async () => {
  let releaseSlowChunk;
  const slowChunk = new Promise(resolve => { releaseSlowChunk = resolve; });
  const h = harness({
    fetchImpl: async () => sse([data('先'), data('后')], i => i === 1 ? slowChunk : undefined)
  });
  const response = await h.post();
  assert.equal(response.status, 200);
  const reader = response.body.getReader();

  try {
    const first = await reader.read();
    assert.equal(first.done, false);
    assert.match(new TextDecoder().decode(first.value), /"type":"delta","text":"先"/);
    await reader.cancel();
    assert.equal(h.record().status, 'running');
    assert.equal(h.calls[0][1].signal.aborted, false);
  } finally {
    releaseSlowChunk();
  }

  assert.equal(h.background.length, 1);
  await h.background[0];
  assert.equal(h.record().status, 'done');
  assert.equal(h.record().text, '先后');
});

test('upstream 401 emits an error and stores the status without provider details', async () => {
  const h = harness({ fetchImpl: async () => new Response(KEY, { status: 401 }) });
  assert.deepEqual(await events(await h.post()), [
    { type: 'error', status: 401, message: '上游接口返回 HTTP 401' }
  ]);
  await h.background[0];
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.record(), {
    v: 1,
    owner: '',
    status: 'error',
    upstreamStatus: 401,
    error: '上游接口返回 HTTP 401',
    text: '',
    createdAt: NOW,
    updatedAt: NOW
  });
  assert.equal(JSON.stringify(h.record()).includes(KEY), false);
});

test('upstream 400 on stream retries once as non-stream JSON and succeeds', async () => {
  const h = harness({
    async fetchImpl(_url, options) {
      return JSON.parse(options.body).stream
        ? new Response(null, { status: 400 })
        : Response.json({ choices: [{ message: { content: ' 普通回复 ' } }] });
    }
  });
  assert.deepEqual(await events(await h.post()), [
    { type: 'delta', text: ' 普通回复 ' },
    { type: 'done', text: ' 普通回复 ' }
  ]);
  await h.background[0];

  assert.equal(h.calls.length, 2);
  const [, retry] = h.calls[1];
  assert.equal(retry.headers.Accept, 'application/json');
  assert.equal(retry.signal, h.calls[0][1].signal);
  assert.deepEqual(JSON.parse(retry.body), {
    model: MODEL, messages: [{ role: 'user', content: MESSAGE }], stream: false
  });
  assert.equal(h.record().status, 'done');
  assert.equal(h.record().text, ' 普通回复 ');
});

test('upstream SSE error after a delta stores partial text without provider details', async () => {
  const h = harness({
    fetchImpl: async () => sse([
      data('部分'),
      `data: ${JSON.stringify({ error: { message: KEY } })}\n\n`
    ])
  });
  assert.deepEqual(await events(await h.post()), [
    { type: 'delta', text: '部分' },
    { type: 'error', status: 502, message: '上游接口返回错误' }
  ]);
  await h.background[0];
  assert.equal(h.record().status, 'partial');
  assert.equal(h.record().text, '部分');
  assert.equal(JSON.stringify(h.record()).includes(KEY), false);
});

test('timeout while waiting for more SSE stores partial text', async () => {
  let timer;
  let upstreamCancelled = false;
  const h = harness({
    maxMs: 60,
    fetchImpl: async () => new Response(new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(data('未完成')));
        // Keep Node alive while the deadline fires; this source ignores the fetch signal.
        timer = setTimeout(() => controller.close(), 2000);
      },
      cancel() {
        upstreamCancelled = true;
        clearTimeout(timer);
      }
    }), { headers: { 'Content-Type': 'text/event-stream' } })
  });

  try {
    assert.deepEqual(await events(await h.post()), [
      { type: 'delta', text: '未完成' },
      { type: 'error', status: 504, message: '上游接口超时' }
    ]);
    await h.background[0];
    assert.equal(upstreamCancelled, true);
    assert.equal(h.record().status, 'partial');
    assert.equal(h.record().text, '未完成');
    assert.equal(h.record().error, 'timeout');
  } finally {
    clearTimeout(timer);
  }
});

test('GET returns a record or 404; DELETE removes it', async () => {
  const h = harness();
  await assertJSON(await h.request('GET', 'bad'), 400, { error: 'bad-job' });
  await assertJSON(await h.request('DELETE', 'bad'), 400, { error: 'bad-job' });
  await assertJSON(await h.request('GET', jobId()), 404, { status: 'missing' });

  await events(await h.post());
  await h.background[0];
  { const { v, owner, ...publicFields } = h.record(); await assertJSON(await h.request('GET', jobId()), 200, publicFields); }

  const deleted = await h.request('DELETE', jobId());
  assert.equal(deleted.status, 204);
  assertHeaders(deleted);
  assert.equal(await deleted.text(), '');
  assert.equal(h.record(), undefined);
  await assertJSON(await h.request('GET', jobId()), 404, { status: 'missing' });
  await assertJSON(await h.request('PATCH'), 405, { error: 'method-not-allowed' });
});

test('concurrent POSTs with the same job ID produce one job and a 409', async () => {
  const h = harness({ store: fakeStore({ writeDelay: 5 }) });
  const [first, duplicate] = await Promise.all([h.post(), h.post()]);
  await assertJSON(duplicate, 409, { error: 'job-exists' });
  await events(first);
  await h.background[0];
  assert.equal(h.calls.length, 1);
  assert.equal(h.background.length, 1);
});

test('partial flushes are throttled and never overlap each other or the final write', async () => {
  let clock = NOW;
  const store = fakeStore({ writeDelay: 5 });
  const h = harness({
    store,
    now: () => clock,
    flushMs: 10,
    fetchImpl: async () => sse(['A', 'B', 'C', 'D', 'E'].map(data), i => {
      clock = NOW + [1, 10, 11, 20, 21][i];
    })
  });

  const received = await events(await h.post());
  assert.deepEqual(received.at(-1), { type: 'done', text: 'ABCDE' });
  await h.background[0];

  assert.deepEqual(store.writes.map(({ status, text, updatedAt }) => [
    status, text, updatedAt - NOW
  ]), [
    ['running', '', 0],
    ['running', 'AB', 10],
    ['running', 'ABCD', 20],
    ['done', 'ABCDE', 21]
  ]);
  assert.equal(store.maxInFlight, 1);
});

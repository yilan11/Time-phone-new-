/* 雪落机 · 回复方式（流式 / 离开后继续回复）与传输（ADR-0006）。在 app.js 之前加载，只暴露 window.snowReply。 */
(() => {
  'use strict';

  const MODE_KEY = 'snowfall-reply-mode-v1';
  const JOB_DB = 'snowfall-reply-jobs-v1';
  const JOB_STORE = 'jobs';
  const JOB_PATH = '/api/reply-job';
  const JOB_HEADER = 'X-Snow-Reply-Job';
  const POLL_MS = 2500;
  const MAX_JOB_AGE = 24 * 60 * 60 * 1000;
  const STREAM_FALLBACK = [400, 415, 422, 501];
  const SERVER_UNAVAILABLE = [404, 405, 501, 503];
  const NO_TEXT = '接口没有返回可显示的文字，请检查模型是否支持 Chat Completions。';

  const pendingMemory = new Map();
  const deletedMemory = new Set();
  const active = new Set();
  const acknowledged = new Set();
  let dbPromise;
  let serverUsable = true;
  let pollTimer = null;
  let recovery = null;

  const saved = readMode();
  let replyMode = saved.mode;

  function readMode() {
    const defaults = { stream: true, keepAlive: false };
    try {
      const raw = window.localStorage.getItem(MODE_KEY);
      if (raw === null) return { mode: defaults, protected: false };
      const value = JSON.parse(raw);
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return { mode: defaults, protected: true };
      }
      const mode = { ...defaults };
      for (const field of Object.keys(defaults)) {
        if (!Object.prototype.hasOwnProperty.call(value, field)) continue;
        if (typeof value[field] !== 'boolean') {
          return { mode: defaults, protected: true };
        }
        mode[field] = value[field];
      }
      return { mode, protected: false };
    } catch {
      return { mode: defaults, protected: true };
    }
  }

  function mountSettings() {
    const form = document.getElementById('apiForm');
    if (!form) return;

    const fieldset = document.createElement('fieldset');
    fieldset.className = 'reply-mode';
    const legend = document.createElement('legend');
    legend.textContent = '回复方式';
    fieldset.append(legend);

    const status = document.createElement('p');
    status.id = 'replyModeStatus';
    status.className = 'hint';
    status.setAttribute('role', 'status');
    if (saved.protected) {
      status.textContent = '回复方式设置无法读取，已暂停保存以保护原值。';
    }

    function addOption(field, id, title, description) {
      const label = document.createElement('label');
      label.htmlFor = id;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = id;
      checkbox.setAttribute('role', 'switch');
      checkbox.checked = replyMode[field];
      checkbox.disabled = saved.protected;
      const hint = document.createElement('small');
      hint.className = 'hint';
      hint.id = id + 'Hint';
      hint.textContent = description;
      checkbox.setAttribute('aria-describedby', hint.id);
      label.append(checkbox, ' ' + title, hint);
      fieldset.append(label);

      checkbox.addEventListener('change', () => {
        if (saved.protected) {
          checkbox.checked = replyMode[field];
          return;
        }
        const next = { ...replyMode, [field]: checkbox.checked };
        try {
          window.localStorage.setItem(MODE_KEY, JSON.stringify(next));
          replyMode = next;
          status.textContent = '已保存。';
        } catch {
          checkbox.checked = replyMode[field];
          status.textContent = '保存失败';
        }
      });
    }

    addOption('stream', 'replyStream', '流式输出',
      '开：回复逐字出现（默认）；关：等完整回复后一次显示。服务商不支持流式时会自动改用非流式重试一次。');
    addOption('keepAlive', 'replyKeepAlive', '离开页面后继续回复（经本站服务器转发）',
      '开启后，消息和 key 会经本站服务器转给服务商，只在这次请求中使用，不保存、不记录。服务器不可用时自动改为直连。');
    fieldset.append(status);
    form.append(fieldset);
  }

  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise(resolve => {
        try {
          const request = window.indexedDB.open(JOB_DB, 1);
          let blocked = false;
          request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains(JOB_STORE)) {
              request.result.createObjectStore(JOB_STORE, { keyPath: 'jobId' });
            }
          };
          request.onblocked = () => {
            blocked = true;
            resolve(null);
          };
          request.onerror = () => resolve(null);
          request.onsuccess = () => {
            const db = request.result;
            if (blocked) {
              db.close();
              return;
            }
            db.onversionchange = () => {
              db.close();
              dbPromise = undefined;
            };
            resolve(db);
          };
        } catch {
          resolve(null);
        }
      });
    }
    return dbPromise;
  }

  async function jobTransaction(mode, operation) {
    const db = await openDb();
    if (!db) return { ok: false };
    return new Promise(resolve => {
      try {
        const tx = db.transaction(JOB_STORE, mode);
        const request = operation(tx.objectStore(JOB_STORE));
        tx.oncomplete = () => resolve({ ok: true, value: request.result });
        tx.onabort = tx.onerror = () => resolve({ ok: false });
      } catch {
        resolve({ ok: false });
      }
    });
  }

  async function savePending(record) {
    const result = await jobTransaction('readwrite', store => store.put(record));
    if (!result.ok) pendingMemory.set(record.jobId, record);
  }

  async function removePending(jobId) {
    pendingMemory.delete(jobId);
    deletedMemory.add(jobId);
    const result = await jobTransaction('readwrite', store => store.delete(jobId));
    if (result.ok) deletedMemory.delete(jobId);
  }

  async function listPending() {
    const result = await jobTransaction('readonly', store => store.getAll());
    const jobs = new Map();
    if (result.ok) {
      for (const record of result.value) jobs.set(record.jobId, record);
    }
    for (const [jobId, record] of pendingMemory) jobs.set(jobId, record);
    for (const jobId of deletedMemory) jobs.delete(jobId);
    return [...jobs.values()];
  }

  function newJobId() {
    const bytes = window.crypto.getRandomValues(new Uint8Array(10));
    const suffix = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return Date.now().toString(16).padStart(12, '0') + suffix;
  }

  function jobUrl(jobId) {
    return JOB_PATH + '?id=' + encodeURIComponent(jobId);
  }

  function getJob(jobId) {
    return fetch(jobUrl(jobId), { credentials: 'same-origin' });
  }

  function deleteRemote(jobId) {
    void (async () => {
      try {
        const response = await fetch(jobUrl(jobId), {
          method: 'DELETE',
          credentials: 'same-origin'
        });
        discard(response);
      } catch {
        // The server expires abandoned jobs.
      }
    })();
  }

  function discard(response) {
    try {
      response.body?.cancel().catch(() => {});
    } catch {
      // The body may already be closed or locked.
    }
  }

  function isJobResponse(response) {
    return response.headers.get(JOB_HEADER) === '1';
  }

  function contentType(response) {
    return (response.headers.get('Content-Type') || '').toLowerCase();
  }

  function httpError(status) {
    const error = new Error('接口返回 HTTP ' + status + '。');
    error.status = status;
    return error;
  }

  function safeMessage(value, key, fallback) {
    if (typeof value !== 'string' || !value) return fallback;
    return typeof key === 'string' && key ? value.split(key).join('［已隐藏］') : value;
  }

  function notify(callback, text) {
    try {
      if (typeof callback === 'function') callback(text);
    } catch {
      // UI callbacks must not interrupt transport or job cleanup.
    }
  }

  function requireText(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error(NO_TEXT);
    return text;
  }

  function parseEvent(raw) {
    const text = raw.trim();
    if (!text || text === '[DONE]') return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }

  function* decodeEvent(lines) {
    if (!lines.length) return;
    const value = parseEvent(lines.join('\n'));
    if (value !== undefined) {
      yield value;
    } else if (lines.length > 1) {
      // Also accept providers that omit blank lines between JSON data lines.
      for (const line of lines) {
        const item = parseEvent(line);
        if (item !== undefined) yield item;
      }
    }
  }

  async function* sseEvents(body) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let lines = [];
    let ended = false;
    try {
      while (!ended) {
        const { done, value } = await reader.read();
        ended = done;
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });

        let start = 0;
        for (let i = 0; i < buffer.length; i++) {
          const char = buffer[i];
          if (char !== '\n' && char !== '\r') continue;
          if (char === '\r' && i + 1 === buffer.length && !done) break;
          const line = buffer.slice(start, i);
          if (char === '\r' && buffer[i + 1] === '\n') i++;
          start = i + 1;

          if (line === '') {
            yield* decodeEvent(lines);
            lines = [];
          } else if (line.startsWith('data:')) {
            lines.push(line.slice(5).replace(/^ /, ''));
          }
        }
        buffer = buffer.slice(start);
      }
      if (buffer.startsWith('data:')) lines.push(buffer.slice(5).replace(/^ /, ''));
      yield* decodeEvent(lines);
    } finally {
      if (!ended) {
        try {
          reader.cancel().catch(() => {});
        } catch {
          // The stream may already be closed.
        }
      }
      reader.releaseLock();
    }
  }

  function deltaReporter(callback) {
    let full = '';
    let last = -Infinity;
    let timer = null;

    function clear() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }

    function emit() {
      clear();
      last = Date.now();
      notify(callback, full);
    }

    return {
      update(text) {
        if (typeof callback !== 'function') return;
        full = text;
        const wait = 50 - (Date.now() - last);
        if (wait <= 0) emit();
        else if (timer === null) timer = setTimeout(emit, wait);
      },
      finish(text) {
        full = text;
        emit();
      },
      clear
    };
  }

  async function readDirectStream(response, opts) {
    let full = '';
    const delta = deltaReporter(opts.onDelta);
    try {
      for await (const event of sseEvents(response.body)) {
        if (event?.error && typeof event.error === 'object') {
          throw new Error('接口返回错误：' +
            safeMessage(event.error.message, opts.key, '未知错误'));
        }
        const choice = event?.choices?.[0];
        const text = [choice?.delta?.content, choice?.message?.content, choice?.text]
          .find(value => typeof value === 'string');
        if (text) {
          full += text;
          delta.update(full);
        }
      }
      requireText(full);
      delta.finish(full);
      return full;
    } finally {
      delta.clear();
    }
  }

  function directRequest(opts, stream) {
    return fetch(opts.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + opts.key,
        Accept: stream ? 'text/event-stream' : 'application/json'
      },
      body: JSON.stringify({ model: opts.model, messages: opts.messages, stream }),
      credentials: 'omit',
      redirect: 'error',
      signal: opts.signal
    });
  }

  function callerAborted(error, signal) {
    return signal?.aborted && error?.name === 'AbortError';
  }

  async function completeDirect(opts, stream) {
    let response;
    try {
      response = await directRequest(opts, stream);
      if (stream && !response.ok && STREAM_FALLBACK.includes(response.status)) {
        discard(response);
        notify(opts.onStatus, '该接口不支持流式输出，已改用普通方式。');
        stream = false;
        response = await directRequest(opts, false);
      }
    } catch (error) {
      if (callerAborted(error, opts.signal)) throw error;
      throw new Error('网络请求失败，可能是跨域限制、地址错误或网络不可用。');
    }

    if (!response.ok) {
      discard(response);
      throw httpError(response.status);
    }
    if (stream && contentType(response).includes('text/event-stream')) {
      return readDirectStream(response, opts);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      if (callerAborted(error, opts.signal)) throw error;
      throw new Error('接口回复格式无法读取。');
    }
    return requireText(data?.choices?.[0]?.message?.content);
  }

  function stopPolling() {
    if (pollTimer !== null) clearTimeout(pollTimer);
    pollTimer = null;
  }

  function schedulePolling() {
    if (document.visibilityState !== 'visible' || pollTimer !== null) return;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (document.visibilityState === 'visible') void recover();
    }, POLL_MS);
  }

  function backgroundError() {
    schedulePolling();
    const error = new Error('回复在后台继续生成，回来时会自动出现。');
    error.background = true;
    return error;
  }

  async function readJobStream(response, opts) {
    let full = '';
    try {
      for await (const event of sseEvents(response.body)) {
        if (event?.type === 'delta' && typeof event.text === 'string') {
          full += event.text;
          notify(opts.onDelta, full);
        } else if (event?.type === 'done' && typeof event.text === 'string') {
          return { text: event.text };
        } else if (event?.type === 'error') {
          const error = new Error(safeMessage(event.message, opts.key, '后台回复失败。'));
          if (typeof event.status === 'number') error.status = event.status;
          return { error };
        }
      }
    } catch {
      // A broken client stream does not mean the server stopped working.
    }
    throw backgroundError();
  }

  async function completeJob(opts, stream) {
    const jobId = newJobId();
    active.add(jobId);

    async function fallBack(error) {
      await removePending(jobId);
      serverUsable = false;
      if (callerAborted(error, opts.signal)) throw error;
      notify(opts.onStatus, '本站后台回复不可用，已改为直连。');
      return completeDirect(opts, stream);
    }

    try {
      await savePending({ jobId, contactId: opts.contactId, createdAt: Date.now() });
      let response;
      try {
        response = await fetch(JOB_PATH, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream'
          },
          body: JSON.stringify({
            jobId,
            endpoint: opts.endpoint,
            key: opts.key,
            model: opts.model,
            messages: opts.messages
          }),
          credentials: 'same-origin',
          redirect: 'error',
          signal: opts.signal
        });
      } catch (error) {
        let exists = false;
        try {
          const probe = await getJob(jobId);
          exists = isJobResponse(probe) && probe.status === 200;
          discard(probe);
        } catch {
          // No confirmed background job.
        }
        if (exists) throw backgroundError();
        return fallBack(error);
      }

      if (!isJobResponse(response) || SERVER_UNAVAILABLE.includes(response.status) ||
          /(?:text\/html|application\/xhtml\+xml)/.test(contentType(response))) {
        discard(response);
        return fallBack();
      }

      if (response.status === 400) {
        let code;
        try {
          code = (await response.json())?.error;
        } catch {
          // Use the generic reason for an unreadable response.
        }
        await removePending(jobId);
        const error = new Error('后台回复请求无效：' + safeMessage(code, opts.key, '未知错误'));
        error.status = 400;
        throw error;
      }

      if (!response.ok) {
        discard(response);
        await removePending(jobId);
        throw httpError(response.status);
      }

      const result = await readJobStream(response, { ...opts, onDelta: stream ? opts.onDelta : undefined });
      if (!result.error) acknowledged.add(jobId);
      await removePending(jobId);
      deleteRemote(jobId);
      if (result.error) throw result.error;
      return result.text;
    } finally {
      active.delete(jobId);
    }
  }

  async function complete(opts) {
    const { stream, keepAlive } = replyMode;
    if (keepAlive && serverUsable) return completeJob(opts, stream);
    return completeDirect(opts, stream);
  }

  async function deliver(contactId, text) {
    return (await window.snowfallCommReply?.deliver(contactId, text)) === true;
  }

  function interruptedNotice() {
    const text = '后台回复中断，未能取回完整内容。';
    if (typeof window.snowReplyNotice === 'function') {
      notify(window.snowReplyNotice, text);
    } else {
      console.warn(text);
    }
  }

  // Return true when this job still needs to be checked.
  async function recoverJob(record) {
    const { jobId, contactId, createdAt } = record;
    if (Date.now() - createdAt > MAX_JOB_AGE) {
      await removePending(jobId);
      return false;
    }

    const response = await getJob(jobId);
    if (!isJobResponse(response)) {
      discard(response);
      return true;
    }

    if (response.status === 404) {
      discard(response);
      if (Date.now() - createdAt > 300000) {
        await removePending(jobId);
        return false;
      }
      return true;
    }

    if (!response.ok) {
      discard(response);
      return true;
    }

    const job = await response.json();
    if (job?.status === 'done') {
      if (typeof job.text !== 'string') return true;
      if (!(await deliver(contactId, job.text))) {
        // 联系人已被删除时不再反复取回；其他失败（例如暂停保存）稍后重试。
        const exists = window.comm?.contacts?.some?.(c => c.id === contactId);
        if (exists !== false) return true;
      }
    } else if (job?.status === 'error' || job?.status === 'partial' ||
               (job?.status === 'running' && Date.now() - job.updatedAt > 150000)) {
      if (typeof job.text === 'string' && job.text.length) {
        const delivered = await deliver(contactId, job.text + '\n（后台回复中断）');
        if (!delivered && window.comm?.contacts?.some?.(c => c.id === contactId) !== false) return true;
      }
      interruptedNotice();
    } else {
      return true;
    }

    await removePending(jobId);
    deleteRemote(jobId);
    return false;
  }

  async function runRecovery() {
    try {
      await window.snowfallCommStore?.ready;
    } catch {
      // Recovery can still inspect jobs if chat history failed to load.
    }
    const liveAtStart = new Set(active);
    let needsPoll = false;
    for (const record of await listPending()) {
      if (liveAtStart.has(record.jobId) || active.has(record.jobId) || acknowledged.has(record.jobId)) continue;
      try {
        if (await recoverJob(record)) needsPoll = true;
      } catch {
        needsPoll = true;
      }
    }
    if (needsPoll) schedulePolling();
  }

  function recover() {
    if (recovery) return recovery;
    stopPolling();
    recovery = Promise.resolve().then(runRecovery).finally(() => {
      recovery = null;
    });
    return recovery;
  }

  window.snowReply = {
    mode: () => ({ ...replyMode }),
    complete,
    recover
  };

  function start() {
    mountSettings();
    setTimeout(() => { void recover(); }, 0);
  }

  // 作为 defer 脚本执行时 DOMContentLoaded 还没触发；等它触发，确保 app.js 与设置页都已就绪。
  if (document.readyState === 'complete') {
    setTimeout(start, 0);
  } else {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void recover();
    else stopPolling();
  });
  window.addEventListener('pageshow', () => { void recover(); });
})();

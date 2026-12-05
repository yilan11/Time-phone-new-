(() => {
  'use strict';

  const JOB_DB = 'snowfall-reply-jobs-v1';
  const JOB_STORE = 'jobs';
  const JOB_PATH = '/api/reply-job';
  const JOB_HEADER = 'X-Snow-Reply-Job';
  const POLL_MS = 2500;
  const MAX_JOB_AGE = 24 * 60 * 60 * 1000;
  const SERVER_UNAVAILABLE = [404, 405, 501, 503];
  const deletedMemory = new Set();
  const active = new Set();
  let dbPromise;
  let serverUsable = true;
  let pollTimer = null;
  let recovery = null;

  const { discard, contentType, httpError, safeMessage, notify, sseEvents, callerAborted } = window.snowfallReplyWire;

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
    return result.ok;
  }

  async function removePending(jobId) {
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

  function isJobResponse(response) {
    return response.headers.get(JOB_HEADER) === '1';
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

  async function completeJob(opts, stream, completeDirect) {
    if (!serverUsable) return completeDirect(opts, stream);
    const jobId = newJobId();
    const send = () => sendJob(jobId, opts, stream, completeDirect);
    return navigator.locks ? navigator.locks.request(jobId, send) : send();
  }

  async function sendJob(jobId, opts, stream, completeDirect) {
    const replace = opts.replace ? { ...opts.replace, contactId: opts.contactId } : undefined;
    const now = Date.now();
    const createdAt = replace?.time === now ? now + 1 : now;
    active.add(jobId);

    async function fallBack(error) {
      await removePending(jobId);
      serverUsable = false;
      if (callerAborted(error, opts.signal)) throw error;
      notify(opts.onStatus, '本站后台回复不可用，已改为直连。');
      return completeDirect(opts, stream);
    }

    try {
      // A rollback to an append-only client must not deliver a replacement as a new message.
      if (!await savePending({ jobId, contactId: replace ? null : opts.contactId, createdAt, ...(replace ? { replace } : {}) })) {
        serverUsable = false;
        notify(opts.onStatus, '待取回列表无法保存，已改为直连。');
        return completeDirect(opts, stream);
      }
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
        // The server may already have accepted the POST. An immediate retry could bill twice.
        // A recognizable unavailable route is safe to fall back from.
        try {
          const probe = await getJob(jobId);
          const unavailable = !isJobResponse(probe);
          discard(probe);
          if (unavailable) return fallBack(error);
        } catch {
          // Wait for the existing job when its status cannot be confirmed.
        }
        throw backgroundError();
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
      if (!result.error) {
        if (!await deliver(opts.contactId, result.text, createdAt, replace)) throw backgroundError();
      }
      await removePending(jobId);
      deleteRemote(jobId);
      if (result.error) throw result.error;
      return null; // The communications owner has already committed this reply.
    } finally {
      active.delete(jobId);
    }
  }

  async function deliver(contactId, text, createdAt, replace) {
    const result = await window.snowfallCommReply?.deliver(contactId, text, createdAt, replace);
    return result === 'saved' || result === 'missing';
  }

  function interruptedNotice() {
    const text = '后台回复中断，未能取回完整内容。';
    notify(window.snowfallCommReply?.notice, text);
  }

  // Return true when this job still needs to be checked.
  async function recoverJob(record) {
    const { jobId, contactId, createdAt, replace } = record;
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
      if (!await deliver(replace === undefined ? contactId : replace?.contactId, job.text, createdAt, replace)) return true;
    } else if (job?.status === 'error' || job?.status === 'partial' ||
               (job?.status === 'running' && Date.now() - job.updatedAt > 150000)) {
      // Incomplete regeneration must never replace the original reply.
      if (replace === undefined && typeof job.text === 'string' && job.text.length) {
        const delivered = await deliver(contactId, job.text + '\n（后台回复中断）', createdAt);
        if (!delivered) return true;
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
      if (liveAtStart.has(record.jobId) || active.has(record.jobId)) continue;
      try {
        const check = async () => {
          const pending = await jobTransaction('readonly', store => store.get(record.jobId));
          if (!pending.ok) return true;
          return pending.value ? recoverJob(pending.value) : false;
        };
        const retry = navigator.locks
          ? await navigator.locks.request(record.jobId, { ifAvailable: true }, lock => lock ? check() : true)
          : await check();
        if (retry) needsPoll = true;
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

  window.snowfallReplyJobs = Object.freeze({ complete: completeJob });
  document.addEventListener('DOMContentLoaded', () => { void recover(); }, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void recover();
    else stopPolling();
  });
  window.addEventListener('pageshow', () => { void recover(); });
})();

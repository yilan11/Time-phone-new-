import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { handleReplyJob } from '../../cloud-functions/_lib/reply-job-core.js';

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

const URL_BASE = 'https://app.example.com/api/reply-job';
const NOW = 1_800_000_000_000;
const JOB_ID = NOW.toString(16).padStart(12, '0') + 'a'.repeat(20);
const BLOB_KEY = `jobs/${JOB_ID}.json`;
const OWNER_COOKIE = 'xl_gate=owner-token==';
const encoder = new TextEncoder();

function data(chunk) {
  return `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`;
}

function sse(parts, { onPull = () => {}, onCancel = () => {} } = {}) {
  let index = 0;
  return new Response(new ReadableStream({
    pull(controller) {
      if (index === parts.length) {
        controller.close();
        return;
      }
      onPull(index);
      controller.enqueue(encoder.encode(parts[index++]));
    },
    cancel() {
      onCancel();
    }
  }, { highWaterMark: 0 }), {
    headers: { 'Content-Type': 'text/event-stream' }
  });
}

function fakeStore() {
  const values = new Map();
  const deletes = [];
  return {
    values,
    deletes,
    async get(key, options) {
      assert.deepEqual(options, { type: 'json' });
      return values.has(key) ? JSON.parse(values.get(key)) : null;
    },
    async set(key, value) {
      assert.equal(typeof value, 'string');
      values.set(key, value);
    },
    async delete(key) {
      deletes.push(key);
      values.delete(key);
    }
  };
}

function harness({
  fetchImpl = async () => sse([data('好'), 'data: [DONE]\n\n']),
  ...overrides
} = {}) {
  const store = fakeStore();
  const background = [];
  const calls = [];
  const deps = {
    getStore: () => store,
    async fetchImpl(...args) {
      calls.push(args);
      return fetchImpl(...args);
    },
    now: () => NOW,
    cleanupChance: 0,
    ...overrides
  };

  function request(method, cookie, body) {
    const url = method === 'POST' ? URL_BASE : `${URL_BASE}?id=${JOB_ID}`;
    const headers = new Headers();
    if (cookie !== undefined) headers.set('Cookie', cookie);
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    return handleReplyJob({
      request: new Request(url, { method, headers, body }),
      waitUntil(promise) {
        background.push(promise);
      }
    }, deps);
  }

  return {
    store,
    background,
    calls,
    request,
    post(cookie) {
      return request('POST', cookie, JSON.stringify({
        jobId: JOB_ID,
        endpoint: 'https://api.example.com/v1/chat/completions',
        key: 'test-key',
        model: 'test-model',
        messages: [{ role: 'user', content: 'test message' }]
      }));
    },
    record() {
      return store.get(BLOB_KEY, { type: 'json' });
    }
  };
}

function assertHeaders(response) {
  assert.equal(response.headers.get('X-Snow-Reply-Job'), '1');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
}

async function assertJSON(response, status, value) {
  assert.equal(response.status, status);
  assertHeaders(response);
  assert.equal(response.headers.get('Content-Type'), 'application/json; charset=utf-8');
  assert.deepEqual(await response.json(), value);
}

async function events(response) {
  assert.equal(response.status, 200);
  assertHeaders(response);
  assert.equal(response.headers.get('Content-Type'), 'text/event-stream; charset=utf-8');
  return (await response.text()).trim().split('\n\n').filter(Boolean).map(frame => {
    assert.ok(frame.startsWith('data: '));
    return JSON.parse(frame.slice(6));
  });
}

test('owner mismatch makes GET and DELETE behave as if the record is missing', async () => {
  const h = harness();
  await events(await h.post(OWNER_COOKIE));
  await h.background[0];
  const original = await h.record();
  assert.equal(original.status, 'done');

  for (const cookie of ['xl_gate=other-token', undefined]) {
    await assertJSON(await h.request('GET', cookie), 404, { status: 'missing' });
    const deleted = await h.request('DELETE', cookie);
    assert.equal(deleted.status, 204);
    assertHeaders(deleted);
    assert.equal(await deleted.text(), '');
  }

  assert.deepEqual(h.store.deletes, []);
  assert.deepEqual(await h.record(), original);
});

test('matching xl_gate cookie can read only the public fields and delete the record', async () => {
  const h = harness();
  await events(await h.post(`unrelated=one; ${OWNER_COOKIE}; theme=dark`));
  await h.background[0];

  const record = await h.record();
  assert.equal(record.owner, createHash('sha256').update('owner-token==').digest('hex'));
  assert.equal(record.v, 1);
  await assertJSON(await h.request('GET', OWNER_COOKIE), 200, {
    status: 'done',
    text: '好',
    createdAt: NOW,
    updatedAt: NOW
  });

  const deleted = await h.request('DELETE', OWNER_COOKIE);
  assert.equal(deleted.status, 204);
  assert.deepEqual(h.store.deletes, [BLOB_KEY]);
  await assertJSON(await h.request('GET', OWNER_COOKIE), 404, { status: 'missing' });
});

test('records without an owner field match requests without an xl_gate cookie', async () => {
  const h = harness();
  const publicRecord = { status: 'done', text: '旧回复', createdAt: NOW, updatedAt: NOW };
  await h.store.set(BLOB_KEY, JSON.stringify({ v: 1, ...publicRecord }));

  await assertJSON(await h.request('GET', OWNER_COOKIE), 404, { status: 'missing' });
  await assertJSON(await h.request('GET', 'theme=dark'), 200, publicRecord);
  assert.equal((await h.request('DELETE')).status, 204);
  assert.deepEqual(h.store.deletes, [BLOB_KEY]);
});

test('text overflow emits only the capped text, aborts upstream, and stores partial/too-long', async () => {
  const pulls = [];
  let cancelled = false;
  const h = harness({
    maxTextChars: 5,
    fetchImpl: async () => sse([data('ab'), data('cdef'), data('not read')], {
      onPull: index => pulls.push(index),
      onCancel: () => { cancelled = true; }
    })
  });

  assert.deepEqual(await events(await h.post()), [
    { type: 'delta', text: 'ab' },
    { type: 'delta', text: 'cde' },
    { type: 'error', status: 413, message: '回复过长，已截断' }
  ]);
  await h.background[0];
  assert.deepEqual(pulls, [0, 1]);
  assert.equal(cancelled, true);
  assert.equal(h.calls[0][1].signal.aborted, true);
  assert.equal((await h.record()).owner, '');
  await assertJSON(await h.request('GET'), 200, {
    status: 'partial',
    text: 'abcde',
    error: 'too-long',
    createdAt: NOW,
    updatedAt: NOW
  });
});

test('reply text exactly at the cap completes normally', async () => {
  const h = harness({ maxTextChars: 1 });

  assert.deepEqual(await events(await h.post()), [
    { type: 'delta', text: '好' },
    { type: 'done', text: '好' }
  ]);
  await h.background[0];
  assert.equal((await h.record()).status, 'done');
  assert.equal(h.calls[0][1].signal.aborted, false);
});

test('a pending SSE line longer than 1,000,000 chars fails with 502', async () => {
  const pulls = [];
  let cancelled = false;
  const h = harness({
    fetchImpl: async () => sse([
      'data: ' + 'x'.repeat(1_000_000 - 6),
      'x',
      '\n\n'
    ], {
      onPull: index => pulls.push(index),
      onCancel: () => { cancelled = true; }
    })
  });

  assert.deepEqual(await events(await h.post()), [
    { type: 'error', status: 502, message: '上游接口返回格式无效' }
  ]);
  await h.background[0];
  assert.deepEqual(pulls, [0, 1]);
  assert.equal(cancelled, true);
  await assertJSON(await h.request('GET'), 200, {
    status: 'error',
    text: '',
    error: '上游接口返回格式无效',
    createdAt: NOW,
    updatedAt: NOW
  });
});

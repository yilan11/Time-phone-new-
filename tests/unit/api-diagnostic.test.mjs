import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { handleReplyJob } from '../../cloud-functions/_lib/reply-job-core.js';

if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
const origin = 'https://app.example.com';
const base = 'https://provider.example.com/v1';
const key = 'fixture-key';
function harness(env = { SNOWFALL_API_DIAGNOSTIC_BASES: base }, upstream = () => Response.json({ data: [{ id: 'model-a' }] })) {
  const calls = [];
  async function post(input, headers = { Origin: origin, Cookie: 'xl_gate=fixture' }) {
    return handleReplyJob({ env, request: new Request(origin + '/api/reply-job', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ diagnostic: 'models', base, key, ...input })
    }) }, {
      getStore: () => { throw new Error('diagnostics must never use Blob'); },
      fetchImpl: async (...args) => { calls.push(args); return upstream(...args); }
    });
  }
  return { calls, post };
}

test('diagnostics are disabled by default and reject non-allowlisted targets', async () => {
  const disabled = harness({});
  assert.deepEqual(await (await disabled.post({})).json(), { error: 'diagnostic-unavailable' });
  assert.equal(disabled.calls.length, 0);
  const h = harness();
  for (const target of ['http://provider.example.com/v1', 'https://other.example.com/v1',
    base + '/other', 'https://provider.example.com:444/v1', base + '?x=1',
    'https://user@provider.example.com/v1', 'https://127.0.0.1/v1']) {
    assert.equal((await h.post({ base: target })).status, 400);
  }
  assert.equal(h.calls.length, 0);
});

test('diagnostics reject missing session or different origin before contacting upstream', async () => {
  const h = harness();
  for (const headers of [{ Origin: origin }, { Cookie: 'xl_gate=fixture' },
    { Origin: 'https://other.example.com', Cookie: 'xl_gate=fixture' }]) {
    assert.equal((await h.post({}, headers)).status, 403);
  }
  assert.equal(h.calls.length, 0);
});

test('model diagnostic is a fixed GET, no upstream headers or secrets returned', async () => {
  const h = harness(undefined, () => Response.json({ data: [{ id: 'model-a' }, { id: key }, { id: 7 }], key }));
  const response = await h.post({ messages: ['ignore'] });
  assert.equal(response.headers.get('X-Snow-Api-Diagnostic'), '1');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), { data: [{ id: 'model-a' }] });
  const [url, opts] = h.calls[0];
  assert.equal(url, base + '/models');
  assert.equal(opts.method, 'GET');
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.headers.Authorization, 'Bearer ' + key);
  assert.equal(opts.body, undefined);
});

test('connection test ignores caller messages and uses fixed small request', async () => {
  const h = harness(undefined, () => Response.json({ choices: [{ message: { content: key } }] }));
  const response = await h.post({ diagnostic: 'connection', model: 'm', messages: [{ role: 'user', content: 'not allowed' }] });
  assert.deepEqual(await response.json(), { connected: true });
  const [url, opts] = h.calls[0];
  assert.equal(url, base + '/chat/completions');
  assert.deepEqual(JSON.parse(opts.body), { model: 'm', messages: [{ role: 'user', content: '只回复：好' }], max_tokens: 16, stream: false });
});

test('upstream errors are reduced to status and never echo the secret', async () => {
  const h = harness(undefined, () => Response.json({ error: key }, { status: 401 }));
  const response = await h.post({});
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'upstream-error' });
  assert.equal(h.calls.length, 1);
});


test('capability confirms exact allowed base without key or upstream call', async () => {
  const h = harness();
  const response = await h.post({ diagnostic: 'capability', key: undefined });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { allowed: true });
  assert.equal((await h.post({ diagnostic: 'capability' })).status, 400);
  assert.equal((await h.post({ diagnostic: 'capability', key: undefined, base: 'https://other.example.com' })).status, 400);
  assert.equal(h.calls.length, 0);
});

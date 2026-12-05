import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { handleReplyJob } from '../../cloud-functions/_lib/reply-job-core.js';

if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
const origin = 'https://app.example.com';
const base = 'https://provider.example.com/v1';
const key = 'fixture-key';
const enabledEnv = { SNOWFALL_API_DIAGNOSTIC_BASES: base, SNOWFALL_API_DIAGNOSTIC_ORIGIN: origin };
function harness(env = enabledEnv, upstream = () => Response.json({ data: [{ id: 'model-a' }] }), requestOrigin = origin) {
  const calls = [];
  async function post(input, headers = { Origin: origin, Cookie: 'xl_gate=fixture' }) {
    return handleReplyJob({ env, request: new Request(requestOrigin + '/api/reply-job', {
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

test('configured public origin works when cloud gateway rewrites the request URL', async () => {
  const h = harness(enabledEnv, undefined, 'http://internal-gateway.example.com');
  const headers = { Origin: origin, Cookie: 'xl_gate=fixture', 'Sec-Fetch-Site': 'same-origin' };
  assert.deepEqual(await (await h.post({ diagnostic: 'capability', key: undefined }, headers)).json(), { allowed: true });
  assert.equal(h.calls.length, 0);
  assert.equal((await h.post({}, headers)).status, 200);
  assert.equal(h.calls.length, 1);
});

test('public origin must be configured as one exact HTTPS origin, with no URL fallback', async () => {
  for (const value of [undefined, '', 'http://app.example.com', origin + '/', origin + '/x',
    origin + '?q=1', origin + '#x', 'https://user@app.example.com', origin + ':444',
    origin + ',https://other.example.com', 'null']) {
    const h = harness({ ...enabledEnv, SNOWFALL_API_DIAGNOSTIC_ORIGIN: value });
    assert.equal((await h.post({ diagnostic: 'capability', key: undefined })).status, 403);
    assert.equal((await h.post({})).status, 403);
    assert.equal(h.calls.length, 0);
  }
});

test('forwarded host, internal URL, preview domains and cross-site metadata cannot authorize diagnostics', async () => {
  const internal = 'http://internal-gateway.example.com';
  const h = harness(enabledEnv, undefined, internal);
  for (const headers of [
    { Origin: 'https://other.example.com', Cookie: 'xl_gate=fixture', Host: 'other.example.com', 'X-Forwarded-Host': 'other.example.com' },
    { Origin: internal, Cookie: 'xl_gate=fixture', 'X-Forwarded-Host': 'app.example.com' },
    { Origin: 'https://preview.example.com', Cookie: 'xl_gate=fixture' },
    { Origin: origin + ':444', Cookie: 'xl_gate=fixture' },
    { Origin: 'null', Cookie: 'xl_gate=fixture' },
    { Origin: origin, Cookie: 'xl_gate=fixture', 'Sec-Fetch-Site': 'cross-site' },
    { Origin: origin, Cookie: 'xl_gate=fixture', 'Sec-Fetch-Site': 'same-site' },
    { Origin: origin, 'X-Forwarded-Host': 'app.example.com' },
    { Cookie: 'xl_gate=fixture', 'X-Forwarded-Host': 'app.example.com' }
  ]) {
    assert.equal((await h.post({ diagnostic: 'capability', key: undefined }, headers)).status, 403);
    assert.equal((await h.post({}, headers)).status, 403);
  }
  assert.equal(h.calls.length, 0);
});

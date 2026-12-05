// 运行：node tests/gate/middleware.test.mjs
import assert from 'node:assert/strict';
import { onRequest, parseCodes } from '../../functions/_middleware.js';

const kvStore = new Map();
const kv = { get: async k => kvStore.has(k) ? kvStore.get(k) : null, put: async (k, v) => { kvStore.set(k, v); }, delete: async k => { kvStore.delete(k); } };
const baseEnv = () => ({ ACCESS_CODES: '我:kk666\n小雨:yu123\n测试:t1:不绑定', GATE_SECRET: 's3cret', GATE_KV: kv });
const next = async () => new Response('APP', { status: 200 });
const URLB = 'https://snowfall-phone-101.top/';
const get = (env, cookie) => onRequest({ request: new Request(URLB, { headers: cookie ? { Cookie: cookie } : {} }), env, next });
const post = (env, code) => { const f = new FormData(); f.set('password', code); return onRequest({ request: new Request(URLB, { method: 'POST', body: f }), env, next }); };
const cookieOf = r => (r.headers.get('Set-Cookie') || '').split(';')[0];
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

await t('parse codes', () => {
  const c = parseCodes(baseEnv());
  assert.equal(c.length, 3); assert.equal(c[2].bind, false); assert.equal(c[0].bind, true);
  assert.deepEqual(parseCodes({ SITE_PASSWORD: 'x' }), [{ name: 'default', code: 'x', bind: false }]);
});
await t('no config -> 503', async () => assert.equal((await get({}, '')).status, 503));
await t('no cookie -> gate page 401', async () => assert.equal((await get(baseEnv(), '')).status, 401));
await t('wrong code -> 401', async () => assert.equal((await post(baseEnv(), 'nope')).status, 401));
let c1;
await t('right code -> 303 + cookie, binds device', async () => {
  const r = await post(baseEnv(), 'kk666'); assert.equal(r.status, 303); c1 = cookieOf(r);
  assert.ok(c1.startsWith('xl_gate=')); assert.ok(kvStore.get('bind:我'));
});
await t('cookie lets you in', async () => { const r = await get(baseEnv(), c1); assert.equal(r.status, 200); assert.equal(await r.text(), 'APP'); });
await t('same code on 2nd device -> 403', async () => assert.equal((await post(baseEnv(), 'kk666')).status, 403));
await t('unbound code works on many devices', async () => {
  assert.equal((await post(baseEnv(), 't1')).status, 303); assert.equal((await post(baseEnv(), 't1')).status, 303);
});
await t('removing a person revokes only them', async () => {
  const r = await post(baseEnv(), 'yu123'); const c2 = cookieOf(r);
  const env = { ...baseEnv(), ACCESS_CODES: '我:kk666' };
  assert.equal((await get(env, c2)).status, 401); assert.equal((await get(env, c1)).status, 200);
});
await t('changing a code revokes old cookie', async () => assert.equal((await get({ ...baseEnv(), ACCESS_CODES: '我:new999' }, c1)).status, 401));
await t('tampered cookie rejected', async () => assert.equal((await get(baseEnv(), c1.slice(0, -2) + '00')).status, 401));
await t('reset binding lets a new device in', async () => {
  kvStore.delete('bind:我'); const r = await post(baseEnv(), 'kk666'); assert.equal(r.status, 303);
  assert.equal((await get(baseEnv(), c1)).status, 401); // old phone no longer matches
  assert.equal((await get(baseEnv(), cookieOf(r))).status, 200);
});
await t('without KV: codes work, no binding', async () => {
  const env = { ...baseEnv(), GATE_KV: undefined };
  assert.equal((await post(env, 'kk666')).status, 303); assert.equal((await post(env, 'kk666')).status, 303);
});
await t('legacy SITE_PASSWORD still works', async () => {
  const r = await post({ SITE_PASSWORD: 'pw' }, 'pw'); assert.equal(r.status, 303);
  assert.equal((await get({ SITE_PASSWORD: 'pw' }, cookieOf(r))).status, 200);
});
console.log(`\n${n} passed`);

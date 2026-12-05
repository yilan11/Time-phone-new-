// 雪落机进入码（一人一码，可绑定一台设备）。只在 Cloudflare Pages 上生效；GitHub Pages 会忽略本目录。
//
// 在 Cloudflare Pages 项目里设置：
//   ACCESS_CODES  每行一个：名字:进入码        例：我:kk666
//                 不想绑定设备的码，后面加 :不绑定  例：测试:abc123:不绑定
//                 删掉某一行 = 收回这个人的进入资格（他下次打开就要重新输码，旧码已无效）。
//   GATE_SECRET   一串随机字符，用来给登录凭证签名。换掉它 = 所有人都要重新输码。
//   GATE_KV       （绑定 KV 命名空间）有它才会“一码一机”：一个码第一次在哪台手机上用，就只认那台。
//                 想让某人换手机：在 KV 里删掉 bind:<名字> 这一条即可。
// 兼容旧设置：没有 ACCESS_CODES 时，SITE_PASSWORD 视为一个不绑定设备的码。
const COOKIE = 'xl_gate';
const MAX_AGE = 60 * 60 * 24 * 365;
const enc = new TextEncoder();

export function parseCodes(env) {
  const list = [];
  const raw = String(env.ACCESS_CODES || '');
  for (const line of raw.split(/[\n,;，；]+/)) {
    const t = line.trim();
    if (!t) continue;
    const parts = t.split(/[:：]/).map(s => s.trim());
    if (parts.length < 2 || !parts[0] || !parts[1]) continue;
    list.push({ name: parts[0], code: parts[1], bind: parts[2] !== '不绑定' && parts[2] !== 'multi' });
  }
  if (!list.length && env.SITE_PASSWORD) list.push({ name: 'default', code: String(env.SITE_PASSWORD), bind: false });
  return list;
}

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

function randomId() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

// 凭证 = 名字(base64url) . 设备号 . 签名；签名里带上这个人当前的码，所以改码/删码后旧凭证自动失效。
const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

async function makeToken(secret, entry, device) {
  return `${b64(entry.name)}.${device}.${await hmac(secret, `v2|${entry.name}|${entry.code}|${device}`)}`;
}

async function checkToken(secret, codes, token) {
  const [n, device, sig] = String(token || '').split('.');
  if (!n || !device || !sig) return null;
  let name;
  try { name = unb64(n); } catch { return null; }
  const entry = codes.find(c => c.name === name);
  if (!entry) return null;
  if (!same(sig, await hmac(secret, `v2|${entry.name}|${entry.code}|${device}`))) return null;
  return { entry, device };
}

function page(message, status = 200) {
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>雪落机</title><style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:linear-gradient(160deg,#f4f0fb,#e4ecf7);color:#3e3655}
form{background:rgba(255,255,255,.8);padding:28px 24px;border-radius:22px;box-shadow:0 8px 24px rgba(62,54,85,.12);width:min(84vw,320px);text-align:center}
h1{font-size:20px;margin:0 0 6px}p{font-size:13px;margin:0 0 16px;color:#7a7090}
input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #d8cfe6;border-radius:12px;font-size:16px;margin-bottom:12px}
button{width:100%;padding:12px;border:0;border-radius:12px;background:#8f7ab0;color:#fff;font-size:16px}
.err{color:#c0587a}</style></head><body>
<form method="post"><h1>欢迎进入雪落机</h1><p class="${message ? 'err' : ''}">${message || '请输入你的进入码'}</p>
<input type="password" name="password" autocomplete="current-password" autofocus required>
<button type="submit">进入</button></form></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

const closed = () => new Response('雪落机暂未开放', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export async function onRequest(context) {
  const { request, env, next } = context;
  const codes = parseCodes(env);
  if (!codes.length) return closed();
  const secret = String(env.GATE_SECRET || env.SITE_PASSWORD || '');
  if (!secret) return closed();
  const kv = env.GATE_KV;

  const ok = await checkToken(secret, codes, readCookie(request, COOKIE));
  if (ok) {
    let allowed = true;
    if (kv && ok.entry.bind) {
      const bound = await kv.get(`bind:${ok.entry.name}`);
      allowed = bound === ok.device;
    }
    if (allowed) {
      const res = await next();
      const out = new Response(res.body, res);
      out.headers.set('X-Robots-Tag', 'noindex');
      return out;
    }
  }

  if (request.method === 'POST') {
    let given = '';
    try { given = String((await request.formData()).get('password') || '').trim(); } catch {}
    const entry = given ? codes.find(c => same(c.code, given)) : null;
    if (!entry) return page('进入码不对，再试一次', 401);
    const device = randomId();
    if (kv && entry.bind) {
      const bound = await kv.get(`bind:${entry.name}`);
      if (bound) return page('这个进入码已经在另一台手机上用过了', 403);
      await kv.put(`bind:${entry.name}`, device);
    }
    return new Response(null, { status: 303, headers: {
      Location: new URL(request.url).pathname || '/',
      'Set-Cookie': `${COOKIE}=${await makeToken(secret, entry, device)}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
      'Cache-Control': 'no-store' } });
  }
  return page('', 401);
}

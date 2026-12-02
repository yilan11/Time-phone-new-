// 雪落机进入密码：只在 Cloudflare Pages 上生效（GitHub Pages 会忽略本目录）。
// 密码放在 Cloudflare 项目的环境变量 SITE_PASSWORD 里；改密码后，旧的登录全部失效。
const COOKIE = 'xl_gate';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 天

async function tokenFor(password) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('xueluo-gate-v1'));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function same(a, b) {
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
<form method="post"><h1>欢迎进入雪落机</h1><p class="${message ? 'err' : ''}">${message || '请输入进入密码'}</p>
<input type="password" name="password" autocomplete="current-password" autofocus required>
<button type="submit">进入</button></form></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const password = env.SITE_PASSWORD;
  if (!password) return new Response('雪落机暂未开放', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const expected = await tokenFor(password);

  if (same(readCookie(request, COOKIE), expected)) {
    const res = await next();
    const out = new Response(res.body, res);
    out.headers.set('X-Robots-Tag', 'noindex');
    return out;
  }

  if (request.method === 'POST') {
    let given = '';
    try { given = String((await request.formData()).get('password') || ''); } catch {}
    if (given && same(await tokenFor(given), expected)) {
      return new Response(null, { status: 303, headers: {
        Location: new URL(request.url).pathname || '/',
        'Set-Cookie': `${COOKIE}=${expected}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
        'Cache-Control': 'no-store' } });
    }
    return page('密码不对，再试一次', 401);
  }
  return page('', 401);
}

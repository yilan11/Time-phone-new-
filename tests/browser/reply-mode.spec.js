const { test, expect } = require('@playwright/test');

test.use({
  browserName: 'chromium',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

const MODE_KEY = 'snowfall-reply-mode-v1';
const API_KEY = 'little-phone-api-v1';
const API_BASE = 'https://api.example.invalid/v1';
const AI_ENDPOINT = `${API_BASE}/chat/completions`;
const FIXTURE_SECRET = 'fixture-only-secret';
const JOB_ROUTE = '**/api/reply-job**';
const JOB_HEADERS = { 'X-Snow-Reply-Job': '1' };
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type',
};

async function seedStorage(page, entries) {
  await page.addInitScript(values => {
    for (const [key, value] of Object.entries(values)) {
      localStorage.setItem(key, value);
    }
  }, entries);
}

async function openOtherSettings(page) {
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await expect(page.locator('#setOtherGroup')).toBeVisible();
}

async function sendChatMessage(page, mode, dialogs = []) {
  page.on('dialog', async dialog => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  });
  const entries = {
    [API_KEY]: JSON.stringify({
      enabled: true,
      base: API_BASE,
      model: 'fixture-model',
      key: FIXTURE_SECRET,
      remember: true,
    }),
  };
  if (mode !== null) entries[MODE_KEY] = JSON.stringify(mode);
  await seedStorage(page, entries);
  await page.goto('/index.html');
  await page.evaluate(async () => {
    await window.snowfallCommStore.ready;
  });
  await page.locator('[data-go="communications"]').first().click();
  await page.locator('#commContent .comm-row').first().click();
  await expect(page.locator('#chat.active')).toBeVisible();
  await page.locator('#chatInput').fill('测试');
  await page.locator('#chatForm button[type="submit"]').click();
  await page.locator('#chatForm button[type="submit"]').click();
}

function lastReply(page) {
  return page.locator('#messages .bubble:not(.mine)').last();
}

function sse(events) {
  return events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('');
}

function aiStream(...chunks) {
  return {
    contentType: 'text/event-stream; charset=utf-8',
    body: sse(chunks.map(content => ({ choices: [{ delta: { content } }] }))) +
      'data: [DONE]\n\n',
  };
}

function aiJson(content) {
  return { json: { choices: [{ message: { content } }] } };
}

async function mockAI(page, responseFor) {
  const calls = [];
  await page.route(AI_ENDPOINT, async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: CORS_HEADERS });
    }
    const body = request.postDataJSON();
    calls.push(body);
    return route.fulfill({
      status: 200,
      ...responseFor(body, calls.length),
      headers: CORS_HEADERS,
    });
  });
  return calls;
}

test('streaming and background keep-alive default on, and turning streaming off persists after reload', async ({ page }) => {
  await page.goto('/index.html');
  await openOtherSettings(page);
  const stream = page.locator('#replyStream');
  const keepAlive = page.locator('#replyKeepAlive');

  await expect(stream).toBeVisible();
  await expect(keepAlive).toBeVisible();
  await expect(page.locator('#setOtherGroup .reply-toggle b')).toHaveText(['流式传输', '后台保活']);
  await expect(page.locator('#apiForm #replyStream')).toHaveCount(0);
  await expect(stream).toBeChecked();
  await expect(keepAlive).toBeChecked();

  await stream.uncheck();
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)), MODE_KEY))
    .toEqual({ stream: false, keepAlive: true });

  await page.reload();
  await openOtherSettings(page);
  await expect(stream).not.toBeChecked();
  await expect(keepAlive).toBeChecked();
});

test('malformed reply mode is preserved and both controls are disabled', async ({ page }) => {
  const raw = '{oops';
  await seedStorage(page, { [MODE_KEY]: raw });
  await page.goto('/index.html');
  await openOtherSettings(page);

  await expect(page.locator('#replyStream')).toBeDisabled();
  await expect(page.locator('#replyKeepAlive')).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), MODE_KEY)).toBe(raw);
});

test('with no saved reply mode a chat reply is requested with stream:true', async ({ page }) => {
  const calls = await mockAI(page, () => aiStream('默认流式回复'));

  await sendChatMessage(page, null);

  await expect(lastReply(page)).toContainText('默认流式回复');
  expect(calls.map(body => body.stream)).toEqual([true]);
});

test('streaming assembles SSE deltas and removes the temporary bubble', async ({ page }) => {
  const calls = await mockAI(page, () => aiStream('你', '好'));

  await sendChatMessage(page, { stream: true, keepAlive: false });

  await expect(lastReply(page)).toContainText('你好');
  await expect(page.locator('#messages .bubble.streaming')).toHaveCount(0);
  await expect(lastReply(page)).toContainText('你好');
  expect(calls.map(body => body.stream)).toEqual([true]);
});

test('streaming off requests a JSON reply', async ({ page }) => {
  const calls = await mockAI(page, () => aiJson('普通回复'));

  await sendChatMessage(page, { stream: false });

  await expect(lastReply(page)).toContainText('普通回复');
  expect(calls.map(body => body.stream)).toEqual([false]);
});

test('a provider rejecting streaming is retried once without streaming', async ({ page }) => {
  const calls = await mockAI(page, (_body, callNumber) =>
    callNumber === 1
      ? { status: 400, json: { error: { message: 'Streaming is not supported' } } }
      : aiJson('降级成功')
  );

  await sendChatMessage(page, { stream: true, keepAlive: false });

  await expect(lastReply(page)).toContainText('降级成功');
  expect(calls.map(body => body.stream)).toEqual([true, false]);
});

test('keep-alive falls back to one direct streaming request when the server is unavailable', async ({ page }) => {
  await page.route(JOB_ROUTE, route => route.fulfill({
    status: 404,
    contentType: 'text/html',
    body: '<!doctype html><title>Not found</title>',
  }));
  const calls = await mockAI(page, () => aiStream('你', '好'));

  await sendChatMessage(page, { stream: true, keepAlive: true });

  await expect(lastReply(page)).toContainText('你好');
  await expect(page.locator('#messages .bubble.streaming')).toHaveCount(0);
  expect(calls.map(body => body.stream)).toEqual([true]);
});

test('keep-alive streams a live job without contacting the AI endpoint directly', async ({ page }) => {
  const posts = [];
  const directCalls = await mockAI(page, () => aiStream('直连回复'));
  await page.route(JOB_ROUTE, async route => {
    const request = route.request();
    if (request.method() === 'DELETE') {
      return route.fulfill({ status: 204, headers: JOB_HEADERS });
    }
    if (request.method() !== 'POST') {
      return route.fulfill({ status: 405, headers: JOB_HEADERS });
    }
    posts.push(request.postDataJSON());
    return route.fulfill({
      status: 200,
      headers: JOB_HEADERS,
      contentType: 'text/event-stream; charset=utf-8',
      body: sse([
        { type: 'delta', text: '后台' },
        { type: 'delta', text: '你好' },
        { type: 'done', text: '后台你好' },
      ]),
    });
  });

  await sendChatMessage(page, { stream: true, keepAlive: true });

  await expect(lastReply(page)).toContainText('后台你好');
  await expect(page.locator('#messages .bubble.streaming')).toHaveCount(0);
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({
    jobId: expect.stringMatching(/^[0-9a-f]{32}$/),
    key: FIXTURE_SECRET,
    messages: expect.any(Array),
  });
  expect(directCalls).toHaveLength(0);
});

test('keep-alive recovers a background reply after the POST connection fails', async ({ page }) => {
  const dialogs = [];
  const directCalls = await mockAI(page, () => aiStream('直连回复'));
  let jobId;
  let getCount = 0;
  await page.route(JOB_ROUTE, async route => {
    const request = route.request();
    if (request.method() === 'POST') {
      jobId = request.postDataJSON().jobId;
      return route.abort('failed');
    }
    if (!jobId || new URL(request.url()).searchParams.get('id') !== jobId) {
      return route.fulfill({ status: 404, headers: JOB_HEADERS, json: { status: 'missing' } });
    }
    if (request.method() === 'DELETE') {
      return route.fulfill({ status: 204, headers: JOB_HEADERS });
    }
    if (request.method() === 'GET') {
      const now = Date.now();
      const json = ++getCount === 1
        ? { status: 'running', text: '', createdAt: now, updatedAt: now }
        : { status: 'done', text: '回来后看到的回复' };
      return route.fulfill({ status: 200, headers: JOB_HEADERS, json });
    }
    return route.fulfill({ status: 405, headers: JOB_HEADERS });
  });

  await sendChatMessage(page, { stream: true, keepAlive: true }, dialogs);

  await expect(lastReply(page)).toContainText('回来后看到的回复', { timeout: 15_000 });
  expect(getCount).toBeGreaterThanOrEqual(2);
  expect(directCalls).toHaveLength(0);
  expect(dialogs.filter(({ type, message }) =>
    type === 'alert' && message.includes('AI 回复失败')
  )).toHaveLength(0);
});

test('editing a historical mode preserves unknown fields', async ({ page }) => {
  await seedStorage(page, { [MODE_KEY]: JSON.stringify({ keepAlive: true, future: { format: 2 } }) });
  await page.goto('/index.html');
  await openOtherSettings(page);
  await page.locator('#replyStream').uncheck();
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), MODE_KEY))
    .toEqual({ stream: false, keepAlive: true, future: { format: 2 } });
});

test('an unavailable local job store falls back before sending a background POST', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function(name, ...args) {
      if (name === 'snowfall-reply-jobs-v1') throw new Error('job storage unavailable');
      return open.call(this, name, ...args);
    };
  });
  const posts = [];
  await page.route(JOB_ROUTE, route => {
    posts.push(route.request().method());
    return route.fulfill({ status: 503 });
  });
  const direct = await mockAI(page, () => aiJson('直连完成'));
  await sendChatMessage(page, { stream: false, keepAlive: true });
  await expect(lastReply(page)).toContainText('直连完成');
  expect(direct).toHaveLength(1);
  expect(posts).toEqual([]);
});

test('closing the sending page and reopening the shell retrieves one persisted reply', async ({ page, context }) => {
  let jobId;
  let done = false;
  let removed = false;
  const text = '关闭发送页之后生成的回复';
  await context.route(JOB_ROUTE, route => {
    const request = route.request();
    if (request.method() === 'POST') {
      jobId = request.postDataJSON().jobId;
      return route.fulfill({ headers: JOB_HEADERS, contentType: 'text/event-stream',
        body: sse([{ type: 'delta', text: '生成中' }]) });
    }
    if (new URL(request.url()).searchParams.get('id') !== jobId) return route.abort();
    if (request.method() === 'DELETE') {
      removed = true;
      return route.fulfill({ status: 204, headers: JOB_HEADERS });
    }
    return route.fulfill({ headers: JOB_HEADERS, json: {
      status: done ? 'done' : 'running', updatedAt: Date.now(), text: done ? text : ''
    } });
  });
  await sendChatMessage(page, { stream: true, keepAlive: true });
  await expect.poll(() => jobId).toMatch(/^[0-9a-f]{32}$/);
  await page.close();
  done = true;
  const reopened = await context.newPage();
  await reopened.goto('/index.html');
  await expect.poll(() => removed).toBe(true);
  await reopened.reload();
  await reopened.evaluate(() => window.snowfallCommStore.ready);
  await reopened.locator('[data-go="communications"]').first().click();
  await reopened.locator('#commContent .comm-row').first().click();
  await expect(reopened.locator('#messages .bubble').filter({ hasText: text })).toHaveCount(1);
});


async function regenerateViaPanel(page) {
  await page.getByRole('button', { name: '更多聊天功能' }).click();
  await page.locator('#chatActions').getByRole('button', { name: '重新生成' }).click();
}

for (const stream of [true, false]) {
  test('regeneration uses the background route, preserves on failure and replaces once (stream=' + stream + ')', async ({ page }) => {
    const posts = [];
    const dialogs = [];
    const direct = await mockAI(page, () => aiJson('unexpected direct'));
    await page.route(JOB_ROUTE, async route => {
      const request = route.request();
      if (request.method() === 'DELETE') return route.fulfill({ status: 204, headers: JOB_HEADERS });
      if (request.method() !== 'POST') return route.fulfill({ status: 405, headers: JOB_HEADERS });
      posts.push(request.postDataJSON());
      const events = posts.length === 2
        ? [{ type: 'delta', text: '不完整' }, { type: 'error', message: 'fixture failure' }]
        : [{ type: 'done', text: posts.length === 1 ? '原始回复' : '替换回复' }];
      return route.fulfill({ status: 200, headers: JOB_HEADERS, contentType: 'text/event-stream', body: sse(events) });
    });
    await sendChatMessage(page, { stream, keepAlive: true }, dialogs);
    await expect(lastReply(page)).toHaveText('原始回复');
    await expect(page.locator('#chatSend')).toBeEnabled();
    const count = await page.locator('#messages .bubble').count();
    await regenerateViaPanel(page);
    await expect.poll(() => dialogs.some(d => d.message.includes('原有聊天消息已保留'))).toBe(true);
    await expect(lastReply(page)).toHaveText('原始回复');
    await expect(page.locator('#messages .bubble')).toHaveCount(count);
    await expect(page.locator('#chatSend')).toBeEnabled();
    await regenerateViaPanel(page);
    await expect(lastReply(page)).toHaveText('替换回复');
    await expect(page.locator('#messages .bubble')).toHaveCount(count);
    expect(posts).toHaveLength(3);
    expect(posts[2].messages.slice(1)).toEqual(posts[0].messages.slice(1));
    expect(posts[2]).not.toHaveProperty('replace');
    expect(direct).toHaveLength(0);
  });
}

for (const outcome of ['done', 'partial']) {
  test('regeneration recovery after closing page (' + outcome + ')', async ({ page, context }) => {
    let posts = 0, jobId, done = false, removed = false;
    const original = '关页前原回复', replacement = '关页后新回复';
    await context.route(JOB_ROUTE, route => {
      const request = route.request();
      if (request.method() === 'POST') {
        if (++posts === 1) return route.fulfill({ headers: JOB_HEADERS, contentType: 'text/event-stream',
          body: sse([{ type: 'done', text: original }]) });
        jobId = request.postDataJSON().jobId;
        return route.fulfill({ headers: JOB_HEADERS, contentType: 'text/event-stream',
          body: sse([{ type: 'delta', text: '生成中' }]) });
      }
      const id = new URL(request.url()).searchParams.get('id');
      if (request.method() === 'DELETE') {
        if (id === jobId) removed = true;
        return route.fulfill({ status: 204, headers: JOB_HEADERS });
      }
      if (id !== jobId) return route.fulfill({ status: 404, headers: JOB_HEADERS });
      return route.fulfill({ headers: JOB_HEADERS, json: {
        status: done ? outcome : 'running', updatedAt: Date.now(), text: done ? replacement : ''
      } });
    });
    await sendChatMessage(page, { stream: true, keepAlive: true });
    await expect(lastReply(page)).toHaveText(original);
    await expect(page.locator('#chatSend')).toBeEnabled();
    const count = await page.locator('#messages .bubble').count();
    await regenerateViaPanel(page);
    await expect.poll(() => jobId).toMatch(/^[0-9a-f]{32}$/);
    await page.close();
    done = true;
    const reopened = await context.newPage();
    await reopened.goto('/index.html');
    await expect.poll(() => removed).toBe(true);
    await reopened.reload();
    await reopened.evaluate(() => window.snowfallCommStore.ready);
    await reopened.locator('[data-go="communications"]').first().click();
    await reopened.locator('#commContent .comm-row').first().click();
    await expect(lastReply(reopened)).toHaveText(outcome === 'done' ? replacement : original);
    await expect(reopened.locator('#messages .bubble')).toHaveCount(count);
  });
}

test('owner rejects stale regeneration and acknowledges repeated delivery without appending', async ({ page }) => {
  await mockAI(page, () => aiJson('原始回复'));
  await sendChatMessage(page, { stream: false, keepAlive: false });
  await expect(lastReply(page)).toHaveText('原始回复');
  await expect(page.locator('#chatSend')).toBeEnabled();
  const count = await page.locator('#messages .bubble').count();
  const result = await page.evaluate(async () => {
    const contact = window.comm.contacts.find(c => c.messages.at(-1)?.text === '原始回复');
    const last = contact.messages.at(-1);
    const target = { contactId: contact.id, index: contact.messages.length - 1, time: last.time, text: last.text };
    const time = last.time + 1;
    const owner = window.snowfallCommReply;
    return [
      await owner.deliver(contact.id, '错误覆盖', time, { ...target, text: '不匹配' }),
      await owner.deliver(contact.id, '正确替换', time, target),
      await owner.deliver(contact.id, '正确替换', time, target),
      await owner.deliver(contact.id, '过期结果', time + 1, target),
    ];
  });
  expect(result).toEqual(['missing', 'saved', 'saved', 'missing']);
  await expect(lastReply(page)).toHaveText('正确替换');
  await expect(page.locator('#messages .bubble')).toHaveCount(count);
});




test('diagnostic transport requires explicit consent and preflights without key', async ({ page }) => {
  const posts = [];
  await page.route(JOB_ROUTE, async route => {
    const body = route.request().postDataJSON();
    posts.push(body);
    const capability = body.diagnostic === 'capability';
    return route.fulfill({ status: capability || body.diagnostic === 'models' ? 200 : 502,
      headers: { 'X-Snow-Api-Diagnostic': '1' },
      json: capability ? { allowed: true } : body.diagnostic === 'models' ? { data: [{ id: 'fixture-model' }] } : { error: 'diagnostic-failed' } });
  });
  await page.goto('/index.html');
  const result = await page.evaluate(async ({ base, key }) => {
    const api = window.snowReply;
    const unauthorized = await api.diagnose(base, key, 'models');
    const models = await api.diagnose(base, key, 'models', undefined, undefined, true);
    let failed = false;
    try { await api.diagnose(base, key, 'connection', 'fixture-model', undefined, true); } catch { failed = true; }
    return { unauthorized, models, failed };
  }, { base: API_BASE, key: FIXTURE_SECRET });
  expect(result).toEqual({ unauthorized: null, models: { data: [{ id: 'fixture-model' }] }, failed: true });
  expect(posts.map(p => p.diagnostic)).toEqual(['capability', 'models', 'capability', 'connection']);
  expect(posts[0]).not.toHaveProperty('key');
  expect(posts[2]).not.toHaveProperty('key');
});

test('unavailable capability never sends a key and disabled or invalid mode never contacts relay', async ({ page }) => {
  const posts = [];
  await page.route(JOB_ROUTE, route => {
    posts.push(route.request().postDataJSON());
    return route.fulfill({ status: 400, headers: { 'X-Snow-Api-Diagnostic': '1' },
      json: { error: 'diagnostic-unavailable' } });
  });
  await page.goto('/index.html');
  const call = () => page.evaluate(({ base, key }) => window.snowReply.diagnose(base,key,'models',undefined,undefined,true),
    { base: API_BASE, key: FIXTURE_SECRET });
  expect(await call()).toBeNull();
  expect(posts).toEqual([{ diagnostic: 'capability', base: API_BASE }]);
  await openOtherSettings(page);
  await page.locator('#replyKeepAlive').uncheck();
  expect(await call()).toBeNull();
  await page.evaluate(key => localStorage.setItem(key,'{broken'),MODE_KEY);
  await page.reload();
  expect(await call()).toBeNull();
  expect(posts).toHaveLength(1);
});

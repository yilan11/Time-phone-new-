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

async function openTextSettings(page) {
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="text"]').click();
  await expect(page.locator('#apiForm')).toBeVisible();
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

test('streaming defaults on, keep-alive off, and turning streaming off persists after reload', async ({ page }) => {
  await page.goto('/index.html');
  await openTextSettings(page);
  const stream = page.locator('#replyStream');
  const keepAlive = page.locator('#replyKeepAlive');

  await expect(stream).toBeVisible();
  await expect(keepAlive).toBeVisible();
  await expect(stream).toHaveAttribute('role', 'switch');
  await expect(keepAlive).toHaveAttribute('role', 'switch');
  await expect(stream).toBeChecked();
  await expect(keepAlive).not.toBeChecked();

  await stream.uncheck();
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)), MODE_KEY))
    .toEqual({ stream: false, keepAlive: false });

  await page.reload();
  await openTextSettings(page);
  await expect(stream).not.toBeChecked();
  await expect(keepAlive).not.toBeChecked();
});

test('malformed reply mode is preserved and both controls are disabled', async ({ page }) => {
  const raw = '{oops';
  await seedStorage(page, { [MODE_KEY]: raw });
  await page.goto('/index.html');
  await openTextSettings(page);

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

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

test('streaming defaults on, and turning streaming off persists after reload', async ({ page }) => {
  await page.goto('/index.html');
  await openTextSettings(page);
  const stream = page.locator('#replyStream');

  await expect(stream).toBeVisible();
  await expect(stream).toHaveAttribute('role', 'switch');
  await expect(stream).toBeChecked();

  await stream.uncheck();
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key)), MODE_KEY))
    .toEqual({ stream: false, keepAlive: false });

  await page.reload();
  await openTextSettings(page);
  await expect(stream).not.toBeChecked();
});

test('malformed reply mode is preserved and the stream control is disabled', async ({ page }) => {
  const raw = '{oops';
  await seedStorage(page, { [MODE_KEY]: raw });
  await page.goto('/index.html');
  await openTextSettings(page);

  await expect(page.locator('#replyStream')).toBeDisabled();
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

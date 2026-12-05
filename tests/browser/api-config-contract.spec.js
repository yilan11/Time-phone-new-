const { test, expect } = require('@playwright/test');

const KEY = 'little-phone-api-v1';
const BASE = 'https://api.example.invalid/v1';
const MODEL = 'fixture-model';
const SECRET = 'fixture-only-secret';

async function openTextApi(page) {
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="text"]').click();
  await expect(page.locator('#apiForm')).toBeVisible();
}

async function saveFixture(page, remember) {
  await page.locator('#apiBase').fill(BASE);
  await page.locator('#apiModel').fill(MODEL);
  await page.locator('#apiKey').fill(SECRET);
  if (remember) await page.locator('#rememberKey').check();
  else await page.locator('#rememberKey').uncheck();
  await page.locator('#apiForm button[type="submit"]').click();
}

test('API key is not persisted when remember-key is unchecked', async ({ page }) => {
  await openTextApi(page);
  await saveFixture(page, false);

  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  expect(stored).toMatchObject({ enabled: true, base: BASE, model: MODEL, key: '', remember: false });

  await page.reload();
  await expect(page.locator('[data-go="settings"]').first()).toBeVisible();
  await page.locator('[data-go="settings"]').first().click();
  await page.locator('#settings [data-view="text"]').click();
  await expect(page.locator('#apiKey')).toHaveValue('');
});

test('API key is persisted only when remember-key is explicitly checked', async ({ page }) => {
  await openTextApi(page);
  await saveFixture(page, true);

  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  expect(stored).toMatchObject({ enabled: true, base: BASE, model: MODEL, key: SECRET, remember: true });

  await page.reload();
  await page.locator('[data-go="settings"]').first().click();
  await page.locator('#settings [data-view="text"]').click();
  await expect(page.locator('#apiKey')).toHaveValue(SECRET);
});

test('disabling the text API removes the persisted configuration and clears the visible key', async ({ page }) => {
  await openTextApi(page);
  await saveFixture(page, true);
  await page.locator('#disableApi').click();

  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBeNull();
  await expect(page.locator('#apiKey')).toHaveValue('');
  await expect(page.locator('#apiStatus')).toContainText('已关闭');
});

test('owner-mediated restore updates persisted and in-memory API configuration', async ({ page }) => {
  await page.goto('/index.html');
  const raw = JSON.stringify({ enabled: true, base: BASE, model: 'restored-model', key: SECRET, remember: true });
  const result = await page.evaluate(value => window.snowfallApiConfig.restoreRaw(value), raw);
  expect(result).toBe(true);
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBe(raw);
  await expect(page.locator('#apiModel')).toHaveValue('restored-model');
  await expect(page.locator('#apiKey')).toHaveValue(SECRET);
  await expect(page.locator('#rememberKey')).toBeChecked();
});

test('backup import restores text API configuration through its owner API', async ({ page }) => {
  const restored = {
    enabled: true,
    base: 'https://restored.example.invalid/v1',
    model: 'restored-model',
    key: 'restored-fixture-secret',
    remember: true
  };
  const payload = {
    app: '雪落机',
    version: 1,
    includesKeys: true,
    data: { [KEY]: JSON.stringify(restored) }
  };

  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await page.locator('#settings [data-view="data"]').click();
  page.once('dialog', dialog => dialog.accept());
  const loaded = page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({
    name: 'api-config-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });
  await loaded;

  await openTextApi(page);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  expect(stored).toEqual(restored);
  await expect(page.locator('#apiBase')).toHaveValue(restored.base);
  await expect(page.locator('#apiModel')).toHaveValue(restored.model);
  await expect(page.locator('#apiKey')).toHaveValue(restored.key);
  await expect(page.locator('#rememberKey')).toBeChecked();
});


test('actual text API buttons require one-time consent; other API forms never relay credentials', async ({ page }) => {
  const relay = [], direct = [];
  await page.route('**/api/reply-job', route => {
    const body = route.request().postDataJSON();
    relay.push(body);
    return route.fulfill({ headers: { 'X-Snow-Api-Diagnostic': '1' },
      json: body.diagnostic === 'capability' ? { allowed: true } :
        body.diagnostic === 'models' ? { data: [{ id: MODEL }] } : { connected: true } });
  });
  await page.route('https://api.example.invalid/**', route => {
    const req = route.request();
    if (req.method() !== 'OPTIONS') direct.push(req.url());
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' },
      json: req.url().endsWith('/models') ? { data: [{ id: MODEL }] } : { choices: [{ message: { content: '好' } }] } });
  });
  await openTextApi(page);
  await page.locator('#apiBase').fill(BASE);
  await page.locator('#apiKey').fill(SECRET);
  await page.locator('#apiModel').fill(MODEL);
  const opt = page.locator('#apiDiagnosticRelay');
  await expect(opt).not.toBeChecked();
  await page.locator('#apiForm .set-pull').click();
  await expect(page.locator('#apiStatus')).toContainText('拉取到 1');
  expect(relay).toHaveLength(0);
  await opt.check();
  await page.locator('#apiForm .set-test').click();
  await expect(page.locator('#apiStatus')).toContainText('连接成功');
  await expect(opt).not.toBeChecked();
  expect(relay).toEqual([{ diagnostic: 'capability', base: BASE }, { diagnostic: 'connection', base: BASE, key: SECRET, model: MODEL }]);
  await opt.check();
  await page.locator('#apiForm .set-pull').click();
  await expect(page.locator('#apiStatus')).toContainText('拉取到 1');
  expect(relay.slice(2)).toEqual([{ diagnostic: 'capability', base: BASE }, { diagnostic: 'models', base: BASE, key: SECRET }]);
  await page.locator('#settings header .back').click();
  for (const kind of ['sub','image','voice']) {
    await page.locator('#settings [data-view="'+kind+'"]').click();
    const form = page.locator('#f-'+kind);
    await form.locator('[name=base]').fill(BASE);
    await form.locator('[name=key]').fill(SECRET);
    await form.locator('.set-pull').click();
    await expect(form.locator('.set-status')).toContainText('拉取到 1');
    await form.locator('.set-test').click();
    await expect(form.locator('.set-status')).toContainText('连接成功');
    await page.locator('#settings header .back').click();
  }
  expect(relay).toHaveLength(4);
  expect(direct.length).toBe(7);
});


test('one-time consent is bound to exact form values even when inputs change programmatically', async ({ page }) => {
  const relay=[];
  await page.route('**/api/reply-job',route=>{relay.push(route.request().postDataJSON());return route.fulfill({status:400})});
  await page.route('https://api.example.invalid/**',route=>route.fulfill({
    headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'},
    json:{data:[{id:MODEL}]}
  }));
  await openTextApi(page);
  await page.locator('#apiBase').fill(BASE);
  await page.locator('#apiKey').fill(SECRET);
  await page.locator('#apiModel').fill(MODEL);
  await page.locator('#apiDiagnosticRelay').check();
  await page.locator('#apiKey').evaluate(node=>{node.value='different-fixture-key'});
  await page.locator('#apiForm .set-pull').click();
  await expect(page.locator('#apiStatus')).toContainText('拉取到 1');
  await expect(page.locator('#apiDiagnosticRelay')).not.toBeChecked();
  expect(relay).toHaveLength(0);
});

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


test('malformed main API configuration is preserved until explicit reset', async ({ page }) => {
  const malformed = JSON.stringify({
    enabled: true,
    base: BASE,
    model: 42,
    key: SECRET,
    remember: true
  });
  await page.addInitScript(value => localStorage.setItem('little-phone-api-v1', value), malformed);
  await openTextApi(page);

  await expect(page.locator('#apiStatus')).toContainText('原始文字 API 配置无法读取');
  await expect(page.locator('#apiForm button[type="submit"]')).toBeDisabled();
  const rejected = await page.evaluate(value => window.snowfallApiConfig.restoreRaw(value), malformed);
  expect(rejected).toBe(false);
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBe(malformed);

  await page.locator('#disableApi').click();
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBeNull();
  await expect(page.locator('#apiForm button[type="submit"]')).toBeEnabled();

  await saveFixture(page, false);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  expect(stored).toMatchObject({ enabled: true, base: BASE, model: MODEL, key: '', remember: false });
});


test('backup import compensation restores exact malformed API bytes after a later write fails', async ({ page }) => {
  const malformed = JSON.stringify({ enabled: true, base: BASE, model: 42, key: SECRET, remember: true });
  await page.addInitScript(({ key, raw }) => {
    localStorage.setItem(key, raw);
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === 'snowfall-wardrobe-v1' && value === 'fixture-write-failure') throw new Error('fixture write failure');
      return original.call(this, name, value);
    };
  }, { key: KEY, raw: malformed });
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await page.locator('#settings [data-view="data"]').click();

  const payload = {
    app: '雪落机',
    version: 1,
    includesKeys: true,
    data: {
      [KEY]: JSON.stringify({ enabled: true, base: BASE, model: MODEL, key: SECRET, remember: true }),
      'snowfall-wardrobe-v1': 'fixture-write-failure'
    }
  };
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'rollback-preserves-malformed-api.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('已恢复导入前的数据');
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBe(malformed);
});


test('export refuses to silently strip malformed secret records but preserves them in an explicit full backup', async ({ page }) => {
  const malformed = '{broken-api-config';
  await page.addInitScript(({ key, raw }) => localStorage.setItem(key, raw), { key: KEY, raw: malformed });
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await page.locator('#settings [data-view="data"]').click();

  await page.locator('#setExport').click();
  await expect(page.locator('#setDataStatus')).toContainText('无法解析的密钥数据');
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBe(malformed);

  await page.locator('#setIncKeys').check();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#setExport').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const backup = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(backup.includesKeys).toBe(true);
  expect(backup.data[KEY]).toBe(malformed);
});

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

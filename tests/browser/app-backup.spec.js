const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');

test.beforeEach(async ({page}) => {
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await page.locator('#settings [data-view="data"]').click();
});

async function download(page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#setExport').click()]);
  return readFileSync(await file.path());
}

test('unregistered app scalars stop export and legacy invalid imports write nothing', async ({page}) => {
  const key = 'snowfall-app-weather-unit';
  const downloads = [];
  page.on('download', file => downloads.push(file));
  for (const raw of ['c', '"c"', '1', 'false', 'null']) {
    await page.evaluate(([k,v]) => localStorage.setItem(k,v), [key,raw]);
    await page.locator('#setIncKeys').setChecked(raw === '1');
    await page.locator('#setExport').click();
    await expect(page.locator('#setDataStatus')).toContainText('无法通过恢复校验');
    expect(await page.evaluate(k => localStorage.getItem(k),key)).toBe(raw);
  }
  expect(downloads).toHaveLength(0);
  const other = 'snowfall-app-notes-demo-v1';
  await page.evaluate(k => localStorage.setItem(k,'{"title":"original"}'),other);
  const payload = {app:'雪落机',version:1,includesKeys:false,data:{[other]:'{}',[key]:'c'}};
  await page.locator('#setImport').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await expect(page.locator('#setDataStatus')).toContainText('未执行任何写入');
  expect(await page.evaluate(k => localStorage.getItem(k),other)).toBe('{"title":"original"}');
});

test('unclassified app records and API suffixes require explicit opt-in and restore exact bytes', async ({page}) => {
  const raw = ' { "nested": {"token":"fixture-private"} } ';
  const downloads = [];
  page.on('download', file => downloads.push(file));
  for (const key of ['snowfall-app-weather-v1','snowfall-weather-api-v1','snowfall-app-weather-api-v1']) {
    await page.evaluate(([k,v]) => localStorage.setItem(k,v), [key,raw]);
    await page.locator('#setExport').click();
    await expect(page.locator('#setDataStatus')).toContainText(key);
    await expect(page.locator('#setDataStatus')).not.toContainText('fixture-private');
    await page.evaluate(k => localStorage.removeItem(k),key);
  }
  expect(downloads).toHaveLength(0);
  const key = 'snowfall-app-weather-v1';
  await page.evaluate(([k,v]) => localStorage.setItem(k,v),[key,raw]);
  await page.locator('#setIncKeys').check();
  const buffer = await download(page);
  expect(JSON.parse(buffer).includesKeys).toBe(true);
  await page.evaluate(k => localStorage.removeItem(k),key);
  page.on('dialog', d => d.accept());
  const loaded = page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({name:'real.json',mimeType:'application/json',buffer});
  await loaded;
  expect(await page.evaluate(k => localStorage.getItem(k),key)).toBe(raw);
});

test('registered public records retain unknown fields in default export', async ({page}) => {
  const key = 'snowfall-app-notes-demo-v1', raw = ' { "title":"notes", "future":[1] } ';
  await page.evaluate(([k,v]) => localStorage.setItem(k,v),[key,raw]);
  const backup = JSON.parse(await download(page));
  expect(backup.includesKeys).toBe(false);
  expect(backup.data[key]).toBe(raw);
});

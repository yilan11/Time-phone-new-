const { test, expect } = require('@playwright/test');

const KEY = 'snowfall-app-notes-demo-v1';

test('notes autosave survives a reload in the same browser origin', async ({ page }) => {
  await page.goto('/notes-demo.html');
  await page.locator('#notes-title').fill('回归测试标题');
  await page.locator('#notes-body').fill('这是一条仅用于隔离浏览器上下文的测试记录。');

  await expect.poll(() => page.evaluate(key => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, KEY)).toMatchObject({
    version: 1,
    title: '回归测试标题',
    body: '这是一条仅用于隔离浏览器上下文的测试记录。'
  });

  await page.reload();
  await expect(page.locator('#notes-title')).toHaveValue('回归测试标题');
  await expect(page.locator('#notes-body')).toHaveValue('这是一条仅用于隔离浏览器上下文的测试记录。');
});

test('invalid existing notes data is not overwritten', async ({ page }) => {
  await page.goto('/notes-demo.html');
  await page.evaluate(key => localStorage.setItem(key, '{invalid-json'), KEY);
  await page.reload();

  await expect(page.locator('#notes-status')).toContainText('原记录无法读取');
  await page.locator('#notes-title').fill('不应覆盖旧记录');
  await page.locator('#notes-body').fill('保护原始损坏数据');
  await expect(page.locator('#notes-status')).toContainText('未保存');

  const preserved = await page.evaluate(key => localStorage.getItem(key), KEY);
  expect(preserved).toBe('{invalid-json');
});


test('unreadable notes data can only be cleared through an explicit reset', async ({ page }) => {
  const damaged = '{invalid-notes-json';
  await page.goto('/notes-demo.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEY, value: damaged });
  await page.reload();
  await expect(page.locator('#notes-status')).toContainText('原记录无法读取');
  await expect(page.locator('.notes-reset-storage')).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.notes-reset-storage').click();
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), KEY)).toBeNull();
  await expect(page.locator('#notes-title')).toHaveValue('');
  await expect(page.locator('#notes-body')).toHaveValue('');
});

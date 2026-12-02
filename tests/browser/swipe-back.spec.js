const { test, expect } = require('@playwright/test');

test.use({
  browserName: 'chromium',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

async function expectDepth(page, depth) {
  await expect.poll(() => page.evaluate(() => history.state?.snowNav)).toBe(depth);
}

async function openHome(page) {
  await page.goto('/index.html');
  await expect(page.locator('#home.active')).toBeVisible();
  await expectDepth(page, 0);
}

async function openCommunications(page) {
  await page.locator('[data-go="communications"]').first().click();
  await expect(page.locator('#communications.active')).toBeVisible();
}

function commRows(page) {
  return page.locator('#commContent .comm-row');
}

async function waitForCommStore(page) {
  await page.evaluate(async () => {
    await window.snowfallCommStore.ready;
  });
}

function expectSelectedTab(page, tab) {
  return expect(page.locator(`[data-comm-tab="${tab}"]`)).toHaveClass(/\bselected\b/);
}

test('browser Back goes from chat to communications to home', async ({ page }) => {
  await openHome(page);
  await waitForCommStore(page);
  await openCommunications(page);
  await commRows(page).first().click();
  await expect(page.locator('#chat.active')).toBeVisible();
  await expectDepth(page, 2);

  await page.goBack();
  await expect(page.locator('#chat')).not.toHaveClass(/\bactive\b/);
  await expect(page.locator('#communications.active')).toBeVisible();

  await page.goBack();
  await expect(page.locator('#home.active')).toBeVisible();
  await expectDepth(page, 0);
});

test('browser Back returns to contacts, then messages, then home', async ({ page }) => {
  await openHome(page);
  await waitForCommStore(page);
  await openCommunications(page);
  await page.locator('[data-comm-tab="contacts"]').click();
  await expectSelectedTab(page, 'contacts');
  await commRows(page).filter({ hasText: 'kk小助手' }).first().click();
  await expect(page.locator('#chat.active')).toBeVisible();
  await expectDepth(page, 3);

  await page.goBack();
  await expect(page.locator('#communications.active')).toBeVisible();
  await expectSelectedTab(page, 'contacts');

  await page.goBack();
  await expect(page.locator('#communications.active')).toBeVisible();
  await expectSelectedTab(page, 'messages');
  await expectDepth(page, 1);

  await page.goBack();
  await expect(page.locator('#home.active')).toBeVisible();
  await expectDepth(page, 0);
});

test('browser Back closes the text settings view before leaving settings', async ({ page }) => {
  await openHome(page);
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="text"]').click();
  await expect(page.locator('#apiForm')).toBeVisible();
  await expectDepth(page, 2);

  await page.goBack();
  await expect(page.locator('#apiForm')).toBeHidden();
  await expect(page.locator('#settings.active')).toBeVisible();
  await expectDepth(page, 1);

  await page.goBack();
  await expect(page.locator('#home.active')).toBeVisible();
  await expectDepth(page, 0);
});

test('the in-app back button returns home and unwinds history', async ({ page }) => {
  await openHome(page);
  await openCommunications(page);
  await expectDepth(page, 1);

  const back = page.locator(
    '#communications.active header .back:visible, ' +
    '#communications.active header [aria-label^="返回"]:visible'
  );
  await back.first().tap();

  await expect(page.locator('#home.active')).toBeVisible();
  await expectDepth(page, 0);
});

test('preview mode leaves browser history unchanged', async ({ page }) => {
  await page.goto('/index.html?preview=1');
  await expect(page.locator('#home.active')).toBeVisible();
  const initialLength = await page.evaluate(() => history.length);

  await openCommunications(page);

  expect(await page.evaluate(() => history.length)).toBe(initialLength);
  expect(await page.evaluate(() => typeof window.snowHistoryNav)).toBe('undefined');
});

test('browser Forward after Back does not trigger another back step', async ({ page }) => {
  await openHome(page);
  await waitForCommStore(page);
  await openCommunications(page);
  await commRows(page).first().click();
  await expect(page.locator('#chat.active')).toBeVisible();
  await expectDepth(page, 2);

  await page.goBack();
  await expect(page.locator('#communications.active')).toBeVisible();

  await page.goForward();
  await expect(page.locator('#communications.active')).toBeVisible();
  await expect(page.locator('#home')).not.toHaveClass(/\bactive\b/);
});

test('reload inside an app unwinds history to home', async ({ page }) => {
  await openHome(page);
  await openCommunications(page);
  await expectDepth(page, 1);

  await page.reload();

  await expect(page.locator('#home.active')).toBeVisible();
  await expectDepth(page, 0);
  await expect(page).toHaveURL(/\/index\.html$/);
});

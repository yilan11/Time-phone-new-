const { test, expect } = require('@playwright/test');

test('profile detail can use the mask-owned reference editor after deferred scripts load', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => {
    localStorage.setItem('snowfall-char-profiles-v1', JSON.stringify([{
      id: 'profile-load-order-fixture',
      name: 'Load order fixture',
      gender: '',
      setting: 'Test only',
      image: '',
      commId: 'load_order_1',
      refs: [],
      face: ''
    }]));
  });
  await page.reload();

  const contracts = await page.evaluate(() => ({
    profiles: typeof window.snowfallProfiles,
    masks: typeof window.snowMasks,
    referenceEditor: typeof window.snowRefEditor
  }));
  expect(contracts).toEqual({
    profiles: 'object',
    masks: 'object',
    referenceEditor: 'function'
  });

  await page.evaluate(() => go('profiles'));
  await page.locator('#profileGrid .profile-card').click();
  await expect(page.locator('#profileDetailBody .profile-refs')).toBeVisible();
  await expect(page.locator('#profileDetailBody .mk-ref-add')).toBeVisible();
});

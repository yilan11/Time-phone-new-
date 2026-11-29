const { test, expect } = require('@playwright/test');

const KEY = 'snowfall-desktop-layout-v4';

test('retired widget cleanup preserves unrelated v4 widget records', async ({ page }) => {
  const fixture = {
    version: 4,
    pages: 1,
    current: 0,
    items: {},
    widgets: {
      'widget:retired-letter': {
        typeId: 'letter', page: 0, x: 0, y: 0, w: 2, h: 2,
        settings: {}, removed: false
      },
      'widget:preserved-memo': {
        typeId: 'memo', page: 0, x: 2, y: 0, w: 2, h: 2,
        settings: {}, removed: true
      }
    }
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => {
    localStorage.setItem(key, JSON.stringify(value));
  }, { key: KEY, value: fixture });
  await page.reload();

  await expect.poll(() => page.evaluate(key => {
    const layout = JSON.parse(localStorage.getItem(key));
    return {
      retiredStillPresent: Object.values(layout.widgets || {}).some(item => item?.typeId === 'letter'),
      preservedMemoPresent: Object.values(layout.widgets || {}).some(item => item?.typeId === 'memo')
    };
  }, KEY)).toEqual({
    retiredStillPresent: false,
    preservedMemoPresent: true
  });
});

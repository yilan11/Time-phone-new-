const { test, expect } = require('@playwright/test');

test('phone shell stays within the requested CSS viewport', async ({ page }) => {
  await page.goto('/index.html');
  const metrics = await page.evaluate(() => {
    const phone = document.querySelector('.phone');
    const rect = phone.getBoundingClientRect();
    return {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      phoneLeft: rect.left,
      phoneRight: rect.right,
      phoneTop: rect.top,
      phoneBottom: rect.bottom,
      documentWidth: document.documentElement.scrollWidth
    };
  });

  expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth);
  expect(metrics.phoneLeft).toBeGreaterThanOrEqual(-1);
  expect(metrics.phoneRight).toBeLessThanOrEqual(metrics.viewportWidth + 1);
  expect(metrics.phoneTop).toBeGreaterThanOrEqual(-1);
  expect(metrics.phoneBottom).toBeLessThanOrEqual(metrics.viewportHeight + 1);
});

test('desktop keeps its four-column by six-row app grid without horizontal overflow', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#home .desktop-grid').first()).toBeAttached();
  const metrics = await page.locator('#home').evaluate(home => {
    const grid = home.querySelector('.desktop-grid:not([hidden])') || home.querySelector('.desktop-grid');
    const style = getComputedStyle(grid);
    return {
      clientWidth: home.clientWidth,
      scrollWidth: home.scrollWidth,
      columns: style.gridTemplateColumns.split(' ').length,
      rows: style.gridTemplateRows.split(' ').length,
      gridRight: grid.getBoundingClientRect().right,
      homeRight: home.getBoundingClientRect().right
    };
  });

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.columns).toBe(4);
  expect(metrics.rows).toBe(6);
  expect(metrics.gridRight).toBeLessThanOrEqual(metrics.homeRight + 1);
});

test('the active app screen remains contained by the phone shell', async ({ page }) => {
  await page.goto('/index.html');
  const result = await page.evaluate(() => {
    const phone = document.querySelector('.phone').getBoundingClientRect();
    const screen = document.querySelector('.phone > .screen.active');
    if (!screen) return null;
    const rect = screen.getBoundingClientRect();
    return {
      left: rect.left >= phone.left - 1,
      right: rect.right <= phone.right + 1,
      top: rect.top >= phone.top - 1,
      bottom: rect.bottom <= phone.bottom + 1
    };
  });

  expect(result).not.toBeNull();
  expect(result).toEqual({ left: true, right: true, top: true, bottom: true });
});

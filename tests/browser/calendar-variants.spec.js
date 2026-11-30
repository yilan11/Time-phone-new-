const { test, expect } = require('@playwright/test');

test('calendar variants share the calendar core but keep the photo-background feature distinct', async ({ page }) => {
  await page.goto('/calendar.html');
  await expect(page.locator('#calendarGrid')).toBeVisible();
  await expect(page.locator('#caption')).toBeVisible();
  await expect(page.locator('#bgPick')).toBeAttached();
  await expect(page.locator('#bgFile')).toBeAttached();

  await page.goto('/calendar-snow.html');
  await expect(page.locator('#calendarGrid')).toBeVisible();
  await expect(page.locator('#caption')).toBeVisible();
  await expect(page.locator('#bgPick')).toHaveCount(0);
  await expect(page.locator('#bgFile')).toHaveCount(0);
});

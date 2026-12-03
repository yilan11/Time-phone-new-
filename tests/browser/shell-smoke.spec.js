const { test, expect } = require('@playwright/test');

test('main phone shell opens on the home screen', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page).toHaveTitle('雪落机');
  await expect(page.locator('main.phone')).toBeVisible();
  await expect(page.locator('#home.screen.active')).toBeVisible();
  await expect(page.locator('#home .desktop-stage .desktop-grid .desktop-item').first()).toBeVisible();
});

const standalonePages = [
  { path: '/calendar.html', title: '雪山月历 · 雪落机', root: '.app' },
  { path: '/calendar-snow.html', title: '雪山月历 · 雪落机', root: '.app' },
  { path: '/theater.html', title: '小剧场 · 雪落机', root: '.app' },
  { path: '/tarot.html', title: '塔罗抽牌', root: 'main' },
  { path: '/notes-demo.html', title: '备忘录 · 雪落机独立 HTML 试点', root: '.notes-app' },
  { path: '/schedule.html', title: '课程表 · 雪落机', root: '.app' }
];

for (const entry of standalonePages) {
  test(`standalone page loads: ${entry.path}`, async ({ page }) => {
    await page.goto(entry.path);
    await expect(page).toHaveTitle(entry.title);
    await expect(page.locator('body')).toBeVisible();
    await expect(page.locator(entry.root).first()).toBeVisible();
  });
}

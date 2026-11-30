const { test, expect } = require('@playwright/test');

const KEY = 'snowfall-app-timetable-v1';
const LEGACY = 'timetable.v1';
const day6 = () => Array.from({ length: 6 }, (_, i) => {
  const s = 8 * 60 + i * 50, e = s + 45, f = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { start: f(s), end: f(e) };
});
const week = () => Array.from({ length: 7 }, day6);
const read = (page, key = KEY) => page.evaluate(k => localStorage.getItem(k), key);
async function seed(page, entries) {
  await page.goto('/schedule.html');
  await page.evaluate(e => { localStorage.clear(); for (const [k, v] of Object.entries(e)) localStorage.setItem(k, v); }, entries);
  await page.reload();
}

test.use({ viewport: { width: 360, height: 760 } });

test('add a course through the sheet, it persists under its own key and survives reload', async ({ page }) => {
  await seed(page, { 'snowfall-app-notes-demo-v1': '{"keep":1}' });
  await page.locator('#addCourse').click();
  await page.locator('#name').fill('高等数学');
  await page.locator('#day').selectOption('1');
  await page.locator('#periodPicker label').nth(0).click();
  await page.locator('#periodPicker label').nth(1).click();
  await page.locator('#room').fill('教学楼 302');
  await page.locator('#saveCourse').click();
  const saved = JSON.parse(await read(page));
  expect(saved).toMatchObject({ version: 1, courses: [{ name: '高等数学', day: 1, period: 0, periodEnd: 1, room: '教学楼 302' }] });
  expect(saved.settings).toHaveLength(7);
  expect(await read(page, 'snowfall-app-notes-demo-v1')).toBe('{"keep":1}');
  await page.reload();
  const card = page.locator('.course:not(.empty)', { hasText: '高等数学' });
  await expect(card).toBeVisible();
  await expect(card).toHaveCSS('grid-row-start', '1');
  expect(await card.evaluate(el => el.style.gridRow)).toBe('1 / span 2');
});

test('tapping an empty cell pre-selects that day and period; edit and delete work', async ({ page }) => {
  await seed(page, { [KEY]: JSON.stringify({ version: 1, courses: [{ id: 'a', name: '英语', day: 0, period: 2, periodEnd: 2, color: '#d9dfe8', extra: 'keep-me' }], settings: week(), prefs: { theme: 'light' }, future: { x: 1 } }) });
  await page.locator('.course.empty').first().click();
  await expect(page.locator('#day')).toHaveValue('0');
  await expect(page.locator('#periodPicker input').nth(0)).toBeChecked();
  await page.locator('#cancelCourse').click();
  await page.locator('.course:not(.empty)', { hasText: '英语' }).click();
  await page.locator('#name').fill('英语听说');
  await page.locator('#saveCourse').click();
  let saved = JSON.parse(await read(page));
  expect(saved.courses[0]).toMatchObject({ id: 'a', name: '英语听说', extra: 'keep-me' });
  expect(saved.future).toEqual({ x: 1 });
  page.once('dialog', d => d.accept());
  await page.locator('.course:not(.empty)', { hasText: '英语听说' }).click();
  await page.locator('#deleteCourse').click();
  saved = JSON.parse(await read(page));
  expect(saved.courses).toHaveLength(0);
});

test('week navigation, weekend layout and theme toggle', async ({ page }) => {
  await seed(page, {});
  const title = await page.locator('#weekTitle').textContent();
  await page.locator('#next').click();
  await expect(page.locator('#weekTitle')).not.toHaveText(title);
  await page.locator('#current').click();
  await expect(page.locator('#weekTitle')).toHaveText(title);
  await expect(page.locator('#weekHead .weekday')).toHaveCount(6);
  await page.locator('#weekendToggle').click();
  await expect(page.locator('#weekHead .weekday')).toHaveCount(3);
  await expect(page.locator('#weekHead')).toContainText('星期六');
  await expect(page.locator('#weekHead')).toContainText('星期日');
  await page.locator('#theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('period settings: cancel discards draft, save confirms removal of out-of-range courses', async ({ page }) => {
  await seed(page, { [KEY]: JSON.stringify({ version: 1, courses: [{ id: 'z', name: '晚课', day: 2, period: 5, periodEnd: 5 }], settings: week(), prefs: {} }) });
  await page.locator('#settings').click();
  await page.locator('#globalAdd').click();
  await page.locator('#cancelSettings').click();
  expect(JSON.parse(await read(page)).settings[0]).toHaveLength(6);
  await expect(page.locator('.timecell')).toHaveCount(6);
  await page.locator('#settings').click();
  await page.locator('#globalRemove').click();
  page.once('dialog', d => { expect(d.message()).toContain('晚课'); d.accept(); });
  await page.locator('#saveSettings').click();
  const saved = JSON.parse(await read(page));
  expect(saved.settings.every(d => d.length === 5)).toBe(true);
  expect(saved.courses).toHaveLength(0);
});

test('malformed data is preserved and saving is disabled', async ({ page }) => {
  await seed(page, { [KEY]: '{broken' });
  await expect(page.locator('#dataNotice')).toBeVisible();
  await page.locator('#addCourse').click();
  await page.locator('#name').fill('不应写入');
  await page.locator('#saveCourse').click();
  await expect(page.locator('#toast')).toContainText('未保存');
  expect(await read(page)).toBe('{broken');
});

test('legacy timetable.v1 is imported read-only and never modified', async ({ page }) => {
  const legacy = JSON.stringify({ courses: [{ id: '1', name: '旧课程', day: 3, period: 0, periodEnd: 1 }], settings: week() });
  await seed(page, { [LEGACY]: legacy });
  await expect(page.locator('.course:not(.empty)', { hasText: '旧课程' })).toBeVisible();
  expect(await read(page)).toBeNull();
  await page.locator('#theme').click();
  expect(JSON.parse(await read(page)).courses[0].name).toBe('旧课程');
  expect(await read(page, LEGACY)).toBe(legacy);
});

test('no horizontal page overflow at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, {});
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.locator('#addCourse').click();
  const box = await page.locator('#courseOverlay .sheet').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test('phone shell opens the schedule app in an iframe', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => go('app-schedule'));
  const frame = page.frameLocator('#app-schedule iframe');
  await expect(frame.locator('#addCourse')).toBeVisible();
  await expect(page.locator('#app-schedule .html-app-header b')).toHaveText('课程表');
});

test('backgrounds: inside grid defaults to sky image, outside page none; each can take its own image; cancel discards', async ({ page }) => {
  await seed(page, {});
  await page.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('snowfall-schedule-bg-v1'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
  await page.reload();
  const v = n => page.evaluate(n => document.documentElement.style.getPropertyValue(n), n);
  const html = page.locator('html');
  await expect(html).toHaveClass(/has-grid-bg/);
  await expect(html).not.toHaveClass(/(^|\s)has-bg(\s|$)/);
  expect(await v('--tt-grid-bg')).toContain('snowfall-assets/schedule-bg.jpg');
  const gridImg = await page.locator('.gridwrap').evaluate(el => getComputedStyle(el).backgroundImage);
  expect(gridImg).toContain('schedule-bg.jpg');
  // cancel discards
  await page.locator('#bgBtn').click();
  await page.locator('#bgNone').click();
  await page.locator('#bgCancel').click();
  await expect(html).toHaveClass(/has-grid-bg/);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8Dwn4GBgYGJAQoAAD8xA/2vX5o9AAAAAElFTkSuQmCC', 'base64');
  // outside page image
  await page.locator('#bgBtn').click();
  await page.locator('[data-bgtab="page"]').click();
  await page.locator('#bgFile').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png });
  await expect.poll(() => page.locator('#bgPreview').evaluate(el => el.style.backgroundImage)).toContain('blob:');
  // inside grid image
  await page.locator('[data-bgtab="grid"]').click();
  await page.locator('#bgFile').setInputFiles({ name: 'g.png', mimeType: 'image/png', buffer: png });
  await expect.poll(() => page.locator('#bgPreviewCard').evaluate(el => el.style.backgroundImage)).toContain('blob:');
  await page.locator('#bgSave').click();
  await expect.poll(async () => { const r = await read(page); return r && JSON.parse(r).prefs.bgGrid + '/' + JSON.parse(r).prefs.bgPage; }).toBe('custom/custom');
  await page.reload();
  await expect.poll(() => v('--tt-grid-bg')).toContain('blob:');
  await expect.poll(() => v('--tt-bg')).toContain('blob:');
  // none for both
  await page.locator('#bgBtn').click();
  await page.locator('#bgNone').click();
  await page.locator('[data-bgtab="page"]').click();
  await page.locator('#bgNone').click();
  await page.locator('#bgSave').click();
  await expect(html).not.toHaveClass(/has-grid-bg/);
  await expect(html).not.toHaveClass(/(^|\s)has-bg(\s|$)/);
});

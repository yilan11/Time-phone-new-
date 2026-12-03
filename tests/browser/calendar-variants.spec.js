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

test('both calendar entrypoints load one shared runtime and exchange edits through the original storage contract',async({page})=>{
  await page.goto('/calendar.html');
  await page.evaluate(()=>{
    localStorage.setItem('schedule.calendar.v1','[]');
    localStorage.setItem('schedule.calendar.preferences.v1',JSON.stringify({version:1,caption:'Shared calendar',manualDate:'2024-02-29',decorations:{},futureField:'keep'}));
  });
  await page.reload();
  const ready=async()=>{
    await expect(page.locator('html')).toHaveAttribute('data-calendar-ready','true');
    await expect(page.locator('script[src^="apps/calendar/runtime.js"]')).toHaveCount(1);
  };
  await ready();
  await page.locator('#addBtn').click();
  await page.locator('#eventName').fill('Shared event');
  await page.locator('#eventNote').fill('Original note');
  await page.locator('#saveBtn').click();
  await expect(page.locator('#eventList')).toContainText('Shared event');
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('schedule.calendar.v1')));
  const before=await read();
  expect(before).toHaveLength(1);
  expect(before[0]).toMatchObject({date:'2024-02-29',title:'Shared event',note:'Original note'});
  await page.goto('/calendar-snow.html');
  await ready();
  await expect(page.locator('#eventList')).toContainText('Shared event');
  await expect(page.locator('#bgPick')).toHaveCount(0);
  await page.locator('#eventList .edit').click();
  await page.locator('#eventName').fill('Edited in snow');
  await page.locator('#saveBtn').click();
  await expect(page.locator('#eventList')).toContainText('Edited in snow');
  const after=await read();
  expect(after).toEqual([{...before[0],title:'Edited in snow'}]);
  await page.goto('/calendar.html');
  await ready();
  await expect(page.locator('#eventList')).toContainText('Edited in snow');
  await expect(page.locator('#bgPick')).toBeAttached();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('schedule.calendar.preferences.v1')).futureField)).toBe('keep');
});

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
    localStorage.setItem('schedule.calendar.preferences.v1',JSON.stringify({version:1,caption:'Shared calendar',manualDate:'2024-02-29',decorations:{'2024-02-29':{note:'old',future:{value:42}}},futureField:'keep'}));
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
  before[0].future={nested:['keep']};
  await page.evaluate(events=>localStorage.setItem('schedule.calendar.v1',JSON.stringify(events)),before);
  await page.goto('/calendar-snow.html');
  await ready();
  await page.locator('#decorateBtn').click();
  await page.locator('#decorationNote').fill('edited');
  await page.locator('#saveDecorationBtn').click();
  await expect(page.locator('#decorationWrap')).toBeHidden();
  const decoration=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('schedule.calendar.preferences.v1')).decorations['2024-02-29']);
  expect(await decoration()).toMatchObject({note:'edited',future:{value:42}});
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
  await page.locator('#decorateBtn').click();
  await page.locator('#clearDecorationBtn').click();
  await expect(page.locator('#decorationWrap')).toBeHidden();
  expect(await decoration()).toBeUndefined();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('schedule.calendar.preferences.v1')).futureField)).toBe('keep');
});

test('photo owner shares committed bytes between settings and photo calendar, without loading in snow variant',async({page})=>{
 await page.goto('/index.html');
 const saved=await page.evaluate(async()=>{
   const owner=window.snowfallCalendarPhotoStore;
   await owner.save(new Blob([new Uint8Array([9,8,7])],{type:'image/webp'}));
   const {value:raw}=await owner.readRaw();
   return {frozen:Object.isFrozen(owner),bytes:Array.from(new Uint8Array(await raw.arrayBuffer())),type:raw.type};
 });
 expect(saved).toEqual({frozen:true,bytes:[9,8,7],type:'image/webp'});
 await page.goto('/calendar.html');
 await expect(page.locator('#bgPick')).toBeEnabled();
 const loaded=await page.evaluate(async()=>Array.from(new Uint8Array(await (await window.snowfallCalendarPhotoStore.readRaw()).value.arrayBuffer())));
 expect(loaded).toEqual([9,8,7]);
 await page.goto('/calendar-snow.html');
 expect(await page.evaluate(()=>typeof window.snowfallCalendarPhotoStore)).toBe('undefined');
 await page.goto('/index.html');
 await page.evaluate(()=>window.snowfallCalendarPhotoStore.clear());
 expect(await page.evaluate(async()=> !(await window.snowfallCalendarPhotoStore.readRaw()).present)).toBe(true);
});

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
  await expect(page.locator('#weekHead .weekday[aria-label^="星期六"]')).toHaveCount(1);
  await expect(page.locator('#weekHead .weekday[aria-label^="星期日"]')).toHaveCount(1);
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

test('one background covers the whole timetable: default sky, custom image, none; cancel discards; old split prefs still read', async ({ page }) => {
  await seed(page, {});
  await page.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('snowfall-schedule-bg-v1'); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
  await page.reload();
  const v = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--tt-bg'));
  const html = page.locator('html');
  await expect(html).toHaveClass(/(^|\s)has-bg(\s|$)/);
  await expect.poll(v).toContain('snowfall-assets/schedule-bg.jpg');
  // the grid itself has no panel of its own
  expect(await page.locator('.gridwrap').evaluate(el => getComputedStyle(el).backgroundImage)).toBe('none');
  // cancel discards
  await page.locator('#bgBtn').click();
  await page.locator('#bgNone').click();
  await page.locator('#bgCancel').click();
  await expect(html).toHaveClass(/(^|\s)has-bg(\s|$)/);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mP8z8Dwn4GBgYGJAQoAAD8xA/2vX5o9AAAAAElFTkSuQmCC', 'base64');
  await page.locator('#bgBtn').click();
  await page.locator('#bgFile').setInputFiles({ name: 'upload-light' + '.png', mimeType: 'image/png', buffer: png });
  await expect.poll(() => page.locator('#bgPreview').evaluate(el => el.style.backgroundImage)).toContain('blob:');
  await page.locator('#bgSave').click();
  await expect.poll(async () => { const r = await read(page); return r && JSON.parse(r).prefs.bgAll; }).toBe('custom');
  await page.reload();
  await expect.poll(v).toContain('blob:');
  await page.locator('#bgBtn').click();
  await page.locator('#bgNone').click();
  await page.locator('#bgSave').click();
  await expect(html).not.toHaveClass(/(^|\s)has-bg(\s|$)/);
  // records saved by the earlier split version still show: an old custom inside-grid image is used for the whole page
  const old = { version: 1, courses: [], settings: week(), prefs: { theme: 'light', bgGrid: 'custom', bgPage: 'none' } };
  await page.evaluate(async ([o, b64]) => {
    localStorage.setItem('snowfall-app-timetable-v1', JSON.stringify(o));
    const blob = await (await fetch('data:image/png;base64,' + b64)).blob();
    await new Promise((res, rej) => { const r = indexedDB.open('snowfall-schedule-bg-v1', 1); r.onupgradeneeded = () => r.result.createObjectStore('images'); r.onsuccess = () => { const t = r.result.transaction('images', 'readwrite'); t.objectStore('images').put(blob, 'grid'); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; r.onerror = rej; });
  }, [old, png.toString('base64')]);
  await page.reload();
  await expect.poll(v).toContain('blob:');
  const after = JSON.parse(await read(page));
  expect(after.prefs.bgGrid).toBe('custom');
  expect(after.prefs.bgAll).toBeUndefined();
});

test('dark background switches the floating text to light colors', async ({ page }) => {
  await seed(page, {});
  const dark = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGMUEZNjYGBgYmBgYGBgAAADgABMfZCIRAAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#bgBtn').click();
  await page.locator('#bgFile').setInputFiles({ name: 'upload-dark' + '.png', mimeType: 'image/png', buffer: dark });
  await page.locator('#bgSave').click();
  await expect(page.locator('html')).toHaveClass(/tone-dark/);
});

test('desktop schedule widget lists today\'s remaining courses read-only and opens the app', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 3, 12, 0));
  await page.goto('/index.html');
  const d = await page.evaluate(() => (new Date().getDay() + 6) % 7);
  const settings = Array.from({ length: 7 }, () => [{ start: '00:00', end: '00:01' }, { start: '23:57', end: '23:59' }]);
  const rec = { version: 1, courses: [{ id: 'a', name: '早课', day: d, period: 0, room: '', note: '', color: '#e5e5e5' }, { id: 'b', name: '晚课', day: d, period: 1, room: '五楼', note: '', color: '#e5e5e5' }], settings, prefs: { theme: 'light' } };
  await page.evaluate(r => localStorage.setItem('snowfall-app-timetable-v1', JSON.stringify(r)), rec);
  const before = await read(page);
  const text = await page.evaluate(() => { const w = window.snowScheduleWidget.create(); document.getElementById('home').append(w.node); return w.node.textContent; });
  expect(text).toContain('课程表');
  expect(text).toContain('晚课');
  expect(text).not.toContain('早课');
  await page.evaluate(() => document.querySelector('#home .tt-w').click());
  await expect(page.locator('#app-schedule')).toHaveClass(/active/);
  expect(await read(page)).toBe(before);
  // unreadable data: widget only points to the app, writes nothing
  await page.evaluate(() => localStorage.setItem('snowfall-app-timetable-v1', '{bad'));
  const bad = await page.evaluate(() => window.snowScheduleWidget.create().node.textContent);
  expect(bad).toContain('打开课程表');
  expect(await read(page)).toBe('{bad');
  // it is in the widget catalog
  expect(await page.evaluate(() => !!window.snowScheduleWidget)).toBe(true);
});

const validTimetableFixture = () => ({ courses: [{ id: 12, name: '兼容课', day: 0, period: 0, extra: 'retain' }], settings: week(), prefs: { custom: 'retain' }, future: { x: 1 } });
async function openTimetableBackup(page){
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="data"]').click();
  await expect(page.locator('#settings [data-v="data"]')).toBeVisible();
}
const invalidTimetables = [
  ['future version', v=>({...v,version:2})],
  ['out of range day',v=>({...v,courses:[{name:'bad',day:7,period:0}]})],
  ['reversed periods',v=>({...v,courses:[{name:'bad',day:0,period:2,periodEnd:1}]})],
  ['empty period list',v=>({...v,settings:Array.from({length:7},()=>[])})],
  ['invalid time syntax',v=>({...v,settings:Array.from({length:7},()=>[{start:'25:00',end:'08:45'}])})],
  ['non-string period start',v=>({...v,settings:Array.from({length:7},()=>[{start:['08:00'],end:'08:45'}])})],
  ['non-string period end',v=>({...v,settings:Array.from({length:7},()=>[{start:'08:00',end:['08:45']}])})]
];
for(const [description,makeInvalid] of invalidTimetables){
  test('owner, widget and backup reject the same '+description,async({page})=>{
    // This is a persistence contract test, not a splash animation test. Use the
    // application's supported reduced-motion path and real navigation controls.
    await page.emulateMedia({reducedMotion:'reduce'});
    const raw=JSON.stringify(makeInvalid(validTimetableFixture()));
    const worldKey='snowfall-worldbook-v1';
    const worldRaw=JSON.stringify({books:[{id:'keep',name:'保留的世界书'}]});
    await seed(page,{[KEY]:raw,[worldKey]:worldRaw});
    await expect(page.locator('#dataNotice')).toBeVisible();
    expect(await read(page)).toBe(raw);
    await openTimetableBackup(page);
    const widgetText=await page.evaluate(()=>window.snowScheduleWidget.create().node.textContent);
    expect(widgetText).toContain('打开课程表');
    expect(await read(page)).toBe(raw);
    const beforeWorld=await read(page,worldKey);
    expect(JSON.parse(beforeWorld).books.some(b=>b.id==='keep')).toBe(true);
    let dialogs=0;
    page.on('dialog',async d=>{dialogs++;await d.dismiss()});
    const payload={app:'雪落机',version:1,includesKeys:false,data:{[worldKey]:JSON.stringify({books:[]}),[KEY]:raw}};
    await page.locator('#setImport').setInputFiles({name:'invalid-timetable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
    await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
    expect(dialogs).toBe(0);
    expect(await read(page)).toBe(raw);
    expect(await read(page,worldKey)).toBe(beforeWorld);
  });
}
test('versionless timetable and unknown fields survive backup import unchanged',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  const valid=validTimetableFixture(),raw=JSON.stringify(valid);
  await seed(page,{});
  await openTimetableBackup(page);
  expect(await read(page)).toBeNull();
  page.on('dialog',d=>d.accept());
  const loaded=page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({name:'valid-timetable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({app:'雪落机',version:1,includesKeys:false,data:{[KEY]:raw}}))});
  await loaded;
  expect(await read(page)).toBe(raw);
  await page.goto('/schedule.html');
  await expect(page.locator('#dataNotice')).toBeHidden();
  await expect(page.locator('.course:not(.empty)',{hasText:'兼容课'})).toBeVisible();
  expect(await read(page)).toBe(raw);
});

test('non-string optional course times use period fallback without rewriting the record',async({page})=>{
  await page.clock.setFixedTime(new Date(2026,11,3,12,0));
  const day=3;
  const settings=Array.from({length:7},()=>[{start:'23:57',end:'23:59'}]);
  const rec={version:1,courses:[{id:'a',name:'兼容课',day,period:0,start:['08:00'],end:['08:45'],extra:'retain'}],settings};
  const raw=JSON.stringify(rec);
  await seed(page,{[KEY]:raw});
  await expect(page.locator('#dataNotice')).toBeHidden();
  await expect(page.locator('.course:not(.empty)',{hasText:'兼容课'})).toContainText('23:57–23:59');
  expect(await read(page)).toBe(raw);
  await page.goto('/index.html');
  const text=await page.evaluate(()=>window.snowScheduleWidget.create().node.textContent);
  expect(text).toContain('兼容课');
  expect(text).toContain('23:57');
  expect(await read(page)).toBe(raw);
});

const oldBackgroundBytes = [1, 3, 5, 7, 9];
const newBackgroundImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGMUEZNjYGBgYmBgYGBgAAADgABMfZCIRAAAAABJRU5ErkJggg==', 'base64');
async function seedBackground(page, present) {
  await page.evaluate(async ({ bytes, present }) => {
    const db = await new Promise((resolve,reject)=>{const r=indexedDB.open('snowfall-schedule-bg-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try { await new Promise((resolve,reject)=>{const t=db.transaction('images','readwrite'),s=t.objectStore('images');if(present)s.put(new Blob([Uint8Array.from(bytes)],{type:'image/png'}),'background');else s.delete('background');s.put(new Blob([Uint8Array.from([42])],{type:'image/png'}),'grid');t.oncomplete=resolve;t.onabort=()=>reject(t.error)}) } finally {db.close()}
  }, {bytes:oldBackgroundBytes,present});
}
async function backgroundRecords(page) {
  return page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('snowfall-schedule-bg-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    try{
      const result={};
      for(const key of ['background','grid']){
        const blob=await new Promise((resolve,reject)=>{const r=db.transaction('images').objectStore('images').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
        result[key]=blob?{type:blob.type,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))}:null;
      }
      return result;
    }finally{db.close()}
  });
}
async function pickNewBackground(page){
  await page.locator('#bgBtn').click();
  await page.locator('#bgFile').setInputFiles({name:'replacement'+'.png',mimeType:'image/png',buffer:newBackgroundImage});
  await expect.poll(()=>page.locator('#bgPreview').evaluate(el=>el.style.backgroundImage)).toContain('blob:');
}
for(const present of [true,false]){
  test('failed preference write aborts background transaction; prior Blob present='+present,async({page})=>{
    const raw=JSON.stringify({version:1,courses:[],settings:week(),prefs:{theme:'light',bgAll:'none',custom:'retain'},future:{x:1}});
    await seed(page,{[KEY]:raw});
    await seedBackground(page,present);
    const before=await backgroundRecords(page);
    await pickNewBackground(page);
    await page.evaluate(key=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('fixture quota','QuotaExceededError');return set.call(this,k,v)}},KEY);
    await page.locator('#bgSave').click();
    await expect(page.locator('#toast')).toContainText('保存失败');
    await expect(page.locator('#bgSave')).toBeEnabled();
    await expect(page.locator('#bgOverlay')).toHaveClass(/open/);
    expect(await read(page)).toBe(raw);
    expect(await backgroundRecords(page)).toEqual(before);
    expect(await page.evaluate(()=>window.__snowTimetable.get().prefs)).toEqual({theme:'light',bgAll:'none',custom:'retain'});
    await page.reload();
    expect(await read(page)).toBe(raw);
    expect(await backgroundRecords(page)).toEqual(before);
  });
}
test('IDB abort after preference write compensates the exact original JSON and preserves both blobs',async({page})=>{
  const raw=JSON.stringify({version:1,courses:[],settings:week(),prefs:{theme:'light',bgAll:'none'},future:{x:1}});
  await seed(page,{[KEY]:raw});
  await seedBackground(page,true);
  const before=await backgroundRecords(page);
  await pickNewBackground(page);
  await page.evaluate(key=>{
    const put=IDBObjectStore.prototype.put,set=Storage.prototype.setItem;
    let tx=null,aborted=false;
    IDBObjectStore.prototype.put=function(value,k){if(this.name==='images'&&k==='background')tx=this.transaction;return put.call(this,value,k)};
    Storage.prototype.setItem=function(k,v){const result=set.call(this,k,v);if(k===key&&tx&&!aborted){aborted=true;tx.abort()}return result};
  },KEY);
  await page.locator('#bgSave').click();
  await expect(page.locator('#toast')).toContainText('保存失败');
  await expect(page.locator('#bgSave')).toBeEnabled();
  expect(await read(page)).toBe(raw);
  expect(await backgroundRecords(page)).toEqual(before);
  expect(await page.evaluate(()=>window.__snowTimetable.get().prefs)).toEqual({theme:'light',bgAll:'none'});
});

test('schedule refresh follows connected instances without retaining discarded previews',async({page})=>{
  await page.clock.setFixedTime(new Date(2026,11,3,12,0));
  await page.goto('/index.html');
  const result=await page.evaluate(()=>{
    const key=window.snowfallTimetableRecord.key,d=(new Date().getDay()+6)%7;
    const settings=Array.from({length:7},()=>[{start:'13:00',end:'14:00'}]);
    const write=name=>localStorage.setItem(key,JSON.stringify({version:1,courses:[{id:'a',name,day:d,period:0}],settings}));
    write('initial course');
    const a=window.snowScheduleWidget.create(),b=window.snowScheduleWidget.create();
    const discarded=window.snowScheduleWidget.create(),neverAttached=window.snowScheduleWidget.create();
    const host=document.createElement('div');document.body.append(host);
    host.append(a.node,b.node,discarded.node);discarded.node.remove();
    b.node.hidden=true; // hidden desktop pages are still mounted.
    const clone=a.node.cloneNode(true);host.append(clone); // a drag clone is not an instance.
    const contents=()=>[a,b,discarded,neverAttached].map(c=>c.node.textContent);
    write('updated course');const before=localStorage.getItem(key);
    window.dispatchEvent(new StorageEvent('storage',{key}));
    const afterEvent=contents(),cloneText=clone.textContent,afterRead=localStorage.getItem(key);
    host.append(discarded.node);
    window.snowScheduleWidget.refresh();
    const afterAttach=contents();
    return {afterEvent,cloneText,afterAttach,before,afterRead};
  });
  expect(result.afterEvent[0]).toContain('updated course');
  expect(result.afterEvent[1]).toContain('updated course');
  expect(result.afterEvent[2]).toContain('initial course');
  expect(result.afterEvent[3]).toContain('initial course');
  expect(result.cloneText).toContain('initial course');
  expect(result.afterAttach[2]).toContain('updated course');
  expect(result.afterAttach[3]).toContain('initial course');
  expect(result.afterRead).toBe(result.before);
});

test('legacy oversized course span only selects actual period controls and retains raw data',async({page})=>{
  const rec={version:1,courses:[{id:'legacy',name:'旧版跨度',day:0,period:0,periodEnd:Number.MAX_SAFE_INTEGER}],settings:week()};
  const raw=JSON.stringify(rec);
  await seed(page,{[KEY]:raw});
  await expect(page.locator('#dataNotice')).toBeHidden();
  await page.locator('.course:not(.empty)',{hasText:'旧版跨度'}).click();
  await expect(page.locator('#courseOverlay')).toHaveClass(/open/);
  await expect(page.locator('#periodPicker input:checked')).toHaveCount(6);
  await page.locator('#cancelCourse').click();
  expect(await read(page)).toBe(raw);
});

// Two documents share storage; the stale editor must not overwrite any newer raw record.
const conflictRecord = () => ({version:1,courses:[{id:'a',name:'旧课程',day:0,period:0}],settings:week(),prefs:{theme:'light',bgAll:'none'},future:{keep:1}});
async function externalRecord(page, value) {
  const other=await page.context().newPage();
  try {
    await other.goto('/schedule.html');
    await other.evaluate(({key,value})=>{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)},{key:KEY,value});
  } finally {await other.close()}
}
for(const action of ['edit','delete','settings','theme','background']){
  test('stale timetable '+action+' cannot overwrite newer record',async({page})=>{
    const initial=conflictRecord(),raw=JSON.stringify(initial);
    const latest=JSON.stringify({...initial,courses:[{...initial.courses[0],name:'外部更新'}],future:{keep:2}});
    await seed(page,{[KEY]:raw});
    if(action==='edit'||action==='delete'){
      await page.locator('.course:not(.empty)',{hasText:'旧课程'}).click();
      if(action==='edit')await page.locator('#name').fill('不应覆盖');
    }else if(action==='settings'){
      await page.locator('#settings').click();
      await page.locator('#globalAdd').click();
    }else if(action==='background'){
      await seedBackground(page,true);
      await pickNewBackground(page);
    }
    const blobs=action==='background'?await backgroundRecords(page):null;
    await externalRecord(page,latest);
    if(action==='delete')page.once('dialog',d=>d.accept());
    const button={edit:'#saveCourse',delete:'#deleteCourse',settings:'#saveSettings',theme:'#theme',background:'#bgSave'}[action];
    await page.locator(button).click();
    await expect(page.locator('#toast')).toContainText('未保存');
    expect(await page.locator('#dataNoticeText').textContent()).toContain('其他页面更新或删除');
    expect(await read(page)).toBe(latest);
    const state=await page.evaluate(()=>window.__snowTimetable.get());
    expect(state.readOnly).toBe(true);
    expect(state.courses).toEqual(initial.courses);
    expect(state.settings).toEqual(initial.settings);
    expect(state.prefs).toEqual(initial.prefs);
    if(blobs)expect(await backgroundRecords(page)).toEqual(blobs);
    await page.reload();
    await expect(page.locator('.course:not(.empty)',{hasText:'外部更新'})).toBeVisible();
  });
}
for(const [start,end] of [[null,'created'],['existing',null]]){
  test('stale timetable theme refuses external '+(start?'deletion':'creation'),async({page})=>{
    const raw=JSON.stringify(conflictRecord());
    await seed(page,start?{[KEY]:raw}:{});
    await externalRecord(page,end?raw:null);
    await page.locator('#theme').click();
    await expect(page.locator('#toast')).toContainText('未保存');
    expect(await read(page)).toBe(end?raw:null);
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  });
}
test('successful own writes advance exact snapshot and compensation restores it',async({page})=>{
  const raw=JSON.stringify(conflictRecord());
  await seed(page,{[KEY]:raw});
  await page.locator('#theme').click();
  const own=await read(page);
  expect(JSON.parse(own).prefs.theme).toBe('dark');
  await seedBackground(page,true);
  await pickNewBackground(page);
  await page.evaluate(key=>{
    const put=IDBObjectStore.prototype.put,set=Storage.prototype.setItem;
    let tx=null,aborted=false;
    IDBObjectStore.prototype.put=function(value,k){if(this.name==='images'&&k==='background')tx=this.transaction;return put.call(this,value,k)};
    Storage.prototype.setItem=function(k,v){const result=set.call(this,k,v);if(k===key&&tx&&!aborted){aborted=true;tx.abort()}return result};
  },KEY);
  await page.locator('#bgSave').click();
  await expect(page.locator('#toast')).toContainText('保存失败');
  await expect(page.locator('#bgSave')).toBeEnabled();
  expect(await read(page)).toBe(own);
  await page.locator('#bgCancel').click();
  await page.locator('#theme').click();
  expect(JSON.parse(await read(page)).prefs.theme).toBe('light');
  expect(await page.evaluate(()=>window.__snowTimetable.get().readOnly)).toBe(false);
});

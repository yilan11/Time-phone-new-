const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/1uoAAAAASUVORK5CYII=';
const image = 'data:image/png;base64,' + png;
const widgets = [
  { page: 'pw', images: ['pwImg1', 'pwImg2'], text: ['pwName1', 'pwName2'], defaults: ['名字', '名字'] },
  { page: 'pl', images: ['plImg1', 'plImg2'], text: ['plTxt'], defaults: ['写点什么'] },
  { page: 'dc', images: ['dcImg1', 'dcImg2'], text: [], defaults: [] }
];
const allValues = Object.fromEntries(widgets.flatMap(w => [
  ...w.images.map(k => [k, image]),
  ...w.text.map(k => [k, '旧文字 ' + k])
]));
const keySelector = key => '[data-k="' + key + '"]';
const url = widget => '/widgets/' + widget.page + '.html';
const read = (page, keys) => page.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), keys);
async function seed(page, values) {
  await page.goto('/widgets/pw.html', { waitUntil: 'domcontentloaded' });
  await page.evaluate(values => Object.entries(values).forEach(([k, v]) => localStorage.setItem(k, v)), values);
}
for (const w of widgets) {
  test(w.page + ': all dynamic fields persist under their exact legacy keys', async ({ page }) => {
    await seed(page, allValues);
    await page.goto(url(w), { waitUntil: 'domcontentloaded' });
    for (const key of w.images) {
      await expect(page.locator(keySelector(key))).toHaveAttribute('style', /data:image\/png;base64/);
    }
    // Upload to both fields and edit all text fields through their existing UI.
    for (const key of w.images) {
      await page.evaluate(key => localStorage.removeItem(key), key);
      await page.locator(keySelector(key) + ' input').setInputFiles({
        name: 'fixture' + '.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64')
      });
      await expect.poll(() => page.evaluate(key => localStorage.getItem(key), key)).toBe(image);
    }
    for (const key of w.text) {
      await expect(page.locator(keySelector(key))).toHaveText(allValues[key]);
      await page.locator(keySelector(key)).fill('新文字 ' + key);
      await expect.poll(() => page.evaluate(key => localStorage.getItem(key), key)).toBe('新文字 ' + key);
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    for (const key of w.images) await expect(page.locator(keySelector(key))).toHaveAttribute('style', /data:image\/png;base64/);
    for (const key of w.text) await expect(page.locator(keySelector(key))).toHaveText('新文字 ' + key);
    const otherKeys = Object.keys(allValues).filter(k => !w.images.includes(k) && !w.text.includes(k));
    expect(await read(page, otherKeys)).toEqual(Object.fromEntries(otherKeys.map(k => [k, allValues[k]])));
  });

  test(w.page + ': malformed image, cancelled reset, and accepted reset stay page-local', async ({ page }) => {
    const broken = { ...allValues, [w.images[0]]: 'not-an-image' };
    await seed(page, broken);
    await page.goto(url(w), { waitUntil: 'domcontentloaded' });
    const warning = page.locator('.' + w.page + '-storage-warning');
    await expect(warning).toBeVisible();
    for (const key of w.images) await expect(page.locator(keySelector(key) + ' input')).toBeDisabled();
    for (const key of w.text) await expect(page.locator(keySelector(key))).toHaveAttribute('contenteditable', 'false');
    page.once('dialog', dialog => dialog.dismiss());
    await warning.locator('button').click();
    await expect(warning).toBeVisible();
    expect(await read(page, Object.keys(broken))).toEqual(broken);
    page.once('dialog', dialog => dialog.accept());
    await warning.locator('button').click();
    await expect(warning).toHaveCount(0);
    for (const key of w.images) {
      await expect(page.locator(keySelector(key) + ' input')).toBeEnabled();
      expect(await page.locator(keySelector(key)).evaluate(el => el.style.backgroundImage)).toBe('');
    }
    for (const [i, key] of w.text.entries()) {
      await expect(page.locator(keySelector(key))).toHaveText(w.defaults[i]);
      await expect(page.locator(keySelector(key))).toHaveAttribute('contenteditable', 'true');
    }
    const expected = { ...broken };
    for (const key of [...w.images, ...w.text]) expected[key] = null;
    expect(await read(page, Object.keys(expected))).toEqual(expected);
  });
}

test('preview iframes retain independent widget data and behavior', async ({ page }) => {
  await seed(page, allValues);
  await page.goto('/widgets/index.html', { waitUntil: 'domcontentloaded' });
  for (const w of widgets) {
    const frame = page.frameLocator('iframe[src="' + w.page + '.html"]');
    for (const key of w.images) await expect(frame.locator(keySelector(key))).toHaveAttribute('style', /data:image\/png;base64/);
    for (const key of w.text) await expect(frame.locator(keySelector(key))).toHaveText(allValues[key]);
  }
});

test('settings backup round trips every photo-widget key without changing raw representation', async ({ page }) => {
  await seed(page, allValues);
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="data"]').click();
  await expect(page.locator('#settings [data-v="data"]')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#setExport').click()]);
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  expect(backup.version).toBe(1);
  const keys = Object.keys(allValues);
  const data = Object.fromEntries(keys.map(k => [k, backup.data[k]]));
  expect(data).toEqual(allValues);
  await page.evaluate(keys => keys.forEach(k => localStorage.removeItem(k)), keys);
  page.on('dialog', dialog => dialog.accept());
  const loaded = page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({
    name: 'widget-backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: backup.app, version: backup.version, includesKeys: backup.includesKeys, data }))
  });
  await loaded;
  expect(await read(page, keys)).toEqual(allValues);
  for (const w of widgets) {
    await page.goto(url(w), { waitUntil: 'domcontentloaded' });
    for (const key of w.images) await expect(page.locator(keySelector(key))).toHaveAttribute('style', /data:image\/png;base64/);
    for (const key of w.text) await expect(page.locator(keySelector(key))).toHaveText(allValues[key]);
  }
});

test('photo widget fragments declare UTF-8 on direct and iframe entrypoints',async({page})=>{
  for(const w of widgets){
    await page.goto(url(w),{waitUntil:'domcontentloaded'});
    expect(await page.evaluate(()=>document.characterSet)).toBe('UTF-8');
    for(const [i,key] of w.text.entries())await expect(page.locator(keySelector(key))).toHaveText(w.defaults[i]);
  }
  await page.goto('/widgets/index.html',{waitUntil:'domcontentloaded'});
  for(const w of widgets){
    const frame=page.frameLocator('iframe[src="'+w.page+'.html"]');
    await expect(frame.locator('.'+w.page)).toBeAttached();
    expect(await frame.locator('html').evaluate(el=>el.ownerDocument.characterSet)).toBe('UTF-8');
    for(const [i,key] of w.text.entries())await expect(frame.locator(keySelector(key))).toHaveText(w.defaults[i]);
  }
});

for(const w of widgets){
  test(w.page+': image write failure preserves the previous stored photo and visual',async({page})=>{
    await seed(page,allValues);
    await page.goto(url(w),{waitUntil:'domcontentloaded'});
    const key=w.images[0],photo=page.locator(keySelector(key));
    const before=await photo.evaluate(el=>el.style.backgroundImage);
    await page.evaluate(key=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('fixture quota','QuotaExceededError');return set.call(this,k,v)};
    },key);
    const replacement=await page.evaluate(()=>{
      const c=document.createElement('canvas');c.width=2;c.height=2;c.getContext('2d').fillRect(0,0,2,2);
      return c.toDataURL('image/png').split(',')[1];
    });
    await photo.locator('input').setInputFiles({name:'replacement'+'.png',mimeType:'image/png',buffer:Buffer.from(replacement,'base64')});
    await expect(page.locator('.'+w.page+'-storage-warning')).toBeVisible();
    expect(await photo.evaluate(el=>el.style.backgroundImage)).toBe(before);
    expect(await read(page,Object.keys(allValues))).toEqual(allValues);
    for(const k of w.images)await expect(page.locator(keySelector(k)+' input')).toBeDisabled();
  });
}

// Control completion order without depending on real disk/decoder timing.
async function deferPhotoReads(page) {
  await page.evaluate(() => {
    const pending = [];
    FileReader.prototype.readAsDataURL = function () { pending.push(this); };
    window.__photoPending = () => pending.length;
    window.__releasePhoto = (index, value) => {
      const reader = pending[index];
      Object.defineProperty(reader, 'result', { value, configurable: true });
      reader.onload();
    };
  });
}
async function queuePhoto(page, key, name) {
  await page.locator(keySelector(key) + ' input').setInputFiles({
    name, mimeType:'image/png', buffer:Buffer.from(png,'base64')
  });
}
async function otherPhoto(page) {
  return page.evaluate(() => {
    const c=document.createElement('canvas'); c.width=c.height=2;
    c.getContext('2d').fillRect(0,0,2,2); return c.toDataURL('image/png');
  });
}
test('latest selection wins even if an older file read finishes last', async ({page}) => {
  await seed(page,allValues);
  await page.goto('/widgets/pw.html');
  await deferPhotoReads(page);
  const next=await otherPhoto(page);
  await queuePhoto(page,'pwImg1','old.png');
  await queuePhoto(page,'pwImg1','new.png');
  expect(await page.evaluate(()=>window.__photoPending())).toBe(2);
  await page.evaluate(v=>window.__releasePhoto(1,v),next);
  await page.evaluate(v=>window.__releasePhoto(0,v),image);
  expect(await read(page,Object.keys(allValues))).toEqual({...allValues,pwImg1:next});
  expect(await page.locator(keySelector('pwImg1')).evaluate(el=>el.style.backgroundImage)).toContain(next);
});
test('accepted reset invalidates pending upload after another photo fails to save', async ({page}) => {
  await seed(page,allValues);
  await page.goto('/widgets/pl.html');
  await deferPhotoReads(page);
  await queuePhoto(page,'plImg1','pending.png');
  await queuePhoto(page,'plImg2','fails.png');
  const next=await otherPhoto(page);
  await page.evaluate(v=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,value){if(k==='plImg2')throw new DOMException('fixture quota','QuotaExceededError');return set.call(this,k,value)};
    try { window.__releasePhoto(1,v); } finally { Storage.prototype.setItem=set; }
  },next);
  const warning=page.locator('.pl-storage-warning');
  await expect(warning).toBeVisible();
  page.once('dialog',d=>d.accept());
  await warning.locator('button').click();
  await expect(warning).toHaveCount(0);
  await page.evaluate(v=>window.__releasePhoto(0,v),next);
  expect(await read(page,Object.keys(allValues))).toEqual({...allValues,plImg1:null,plImg2:null,plTxt:null});
  expect(await page.locator(keySelector('plImg1')).evaluate(el=>el.style.backgroundImage)).toBe('');
});
test('large image is compressed by shared runtime and survives reload', async ({page}) => {
  await seed(page,allValues);
  await page.goto('/widgets/dc.html');
  const b64=await page.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=1600;c.height=800;
    const ctx=c.getContext('2d'), data=ctx.createImageData(c.width,c.height);
    let n=12345;
    for(let i=0;i<data.data.length;i+=4){
      for(let j=0;j<3;j++){n=(Math.imul(n,1664525)+1013904223)>>>0;data.data[i+j]=n>>>24}
      data.data[i+3]=255;
    }
    ctx.putImageData(data,0,0); return c.toDataURL('image/png').split(',')[1];
  });
  const buffer=Buffer.from(b64,'base64');
  expect(buffer.length).toBeGreaterThan(1024*1024);
  await page.locator(keySelector('dcImg1')+' input').setInputFiles({name:'large.png',mimeType:'image/png',buffer});
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem('dcImg1'))).toMatch(/^data:image\/jpeg;base64,/);
  const saved=await page.evaluate(()=>localStorage.getItem('dcImg1'));
  expect(saved.length).toBeLessThanOrEqual(3*1024*1024);
  const dimensions=await page.evaluate(v=>new Promise((resolve,reject)=>{
    const img=new Image();img.onload=()=>resolve([img.naturalWidth,img.naturalHeight]);img.onerror=reject;img.src=v;
  }),saved);
  expect(dimensions).toEqual([1200,600]);
  expect(await read(page,Object.keys(allValues))).toEqual({...allValues,dcImg1:saved});
  await page.reload();
  await expect(page.locator(keySelector('dcImg1'))).toHaveAttribute('style',/data:image\/jpeg;base64/);
  expect(await read(page,Object.keys(allValues))).toEqual({...allValues,dcImg1:saved});
});

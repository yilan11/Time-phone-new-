const { test, expect } = require('@playwright/test');

const KEY = 'little-phone-beauty-v1';

test('theme owner updates global CSS without overwriting other theme fields', async ({ page }) => {
  const initial = {
    title: '保留的桌面标题',
    subtitle: '保留的副标题',
    bg: 'wallpaper',
    solid: '#dfe8f4',
    icon: '#eeeeee',
    size: '16',
    wallpaper: '',
    css: '--theme-accent: #111111;',
    apps: {}
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => {
    localStorage.setItem(key, JSON.stringify(value));
  }, { key: KEY, value: initial });
  await page.reload();

  const css = '--theme-accent: #abcdef;';
  const result = await page.evaluate(value => window.snowfallTheme.setGlobalCSS(value), css);
  expect(result).toBe('');

  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), KEY);
  expect(stored).toMatchObject({
    title: initial.title,
    subtitle: initial.subtitle,
    bg: initial.bg,
    css
  });
  await expect.poll(() => page.evaluate(() => window.snowfallTheme.getGlobalCSS())).toBe(css);

  const beforeInvalidUpdate = JSON.stringify(stored);
  const error = await page.evaluate(() => window.snowfallTheme.setGlobalCSS('background-image: url(https://example.invalid/wallpaper.png);'));
  expect(error).toContain('不支持');

  const afterInvalidUpdate = await page.evaluate(key => localStorage.getItem(key), KEY);
  expect(afterInvalidUpdate).toBe(beforeInvalidUpdate);
});

test('theme parts JSON import and export use the canonical theme owner API', async ({ page }) => {
  const css = '--theme-accent: #123456;';
  await page.goto('/index.html');
  const setResult = await page.evaluate(value => window.snowfallTheme.setGlobalCSS(value), css);
  expect(setResult).toBe('');

  await page.locator('[data-go="beauty"]').first().click();
  await expect(page.locator('#beauty.active')).toBeVisible();
  await expect(page.locator('#tp-desk')).toBeVisible();

  await page.locator('#tp-desk .tp-io > button').first().click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#tp-desk .tp-menu button').first().click()
  ]);
  const downloaded = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));
  expect(downloaded.desk.global).toBe(css);

  const importedCss = '--theme-accent: #fedcba;';
  const payload = {
    type: 'xueluo-theme',
    version: 1,
    desk: { global: importedCss },
    comm: {},
    enc: {}
  };
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#tp-desk .tp-file input[type="file"]').setInputFiles({
    name: 'theme.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect.poll(() => page.evaluate(key => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw).css : null;
  }, 'little-phone-beauty-v1')).toBe(importedCss);
});



test('malformed theme storage blocks all theme writes until explicit reset', async ({ page }) => {
  const damaged = '{damaged-theme-json';
  await page.addInitScript(value => localStorage.setItem('little-phone-beauty-v1', value), damaged);
  await page.goto('/index.html');
  await expect(page.locator('#themeStorageWarning')).toBeVisible();

  const result = await page.evaluate(() => window.snowfallTheme.setGlobalCSS('--theme-accent: #abcdef;'));
  expect(result).toContain('主题数据读取异常');
  expect(await page.evaluate(key => localStorage.getItem(key), KEY)).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#themeStorageWarning button').click();
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), KEY)).toBeNull();
  await expect(page.locator('#themeStorageWarning')).toHaveCount(0);
});

test('malformed theme section storage blocks writes until explicit reset', async ({ page }) => {
  const damaged = '{damaged-theme-parts-json';
  await page.addInitScript(value => localStorage.setItem('snowfall-desktop-parts-v1', value), damaged);
  await page.goto('/index.html');
  await expect(page.locator('#themePartsStorageWarning')).toBeVisible();

  const result = await page.evaluate(() => window.snowThemeParts.save('desk', {
    status: 'color: red;'
  }));
  expect(result).toContain('读取异常');
  expect(await page.evaluate(() => localStorage.getItem('snowfall-desktop-parts-v1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#themePartsStorageWarning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-desktop-parts-v1'))).toBeNull();
  await expect(page.locator('#themePartsStorageWarning')).toHaveCount(0);
});


test('unsupported SVG theme background is preserved and blocks section writes', async ({ page }) => {
  const raw = JSON.stringify({ bgImage: 'data:image/svg+xml;base64,PHN2Zy8+' });
  await page.addInitScript(value => localStorage.setItem('snowfall-comm-parts-v1', value), raw);
  await page.goto('/index.html');
  await expect(page.locator('#themePartsStorageWarning')).toBeVisible();
  const result = await page.evaluate(() => window.snowThemeParts.save('comm', { bgImage: '' }));
  expect(result).toContain('读取异常');
  expect(await page.evaluate(() => localStorage.getItem('snowfall-comm-parts-v1'))).toBe(raw);
});

test('invalid theme bundle section is rejected before any section is written', async ({ page }) => {
  const oldDesk = JSON.stringify({ futureDeskField: 'keep desk bytes' });
  const oldComm = JSON.stringify({ futureCommField: 'keep comm bytes' });
  await page.addInitScript(({ desk, comm }) => {
    localStorage.setItem('snowfall-desktop-parts-v1', desk);
    localStorage.setItem('snowfall-comm-parts-v1', comm);
  }, { desk: oldDesk, comm: oldComm });
  await page.goto('/index.html');
  await page.locator('[data-go="beauty"]').first().click();
  await expect(page.locator('#beauty.active')).toBeVisible();
  await page.locator('#beauty .theme-nav [aria-controls="themeDesktop"]').click();
  await expect(page.locator('#tp-desk')).toBeVisible();

  let dialogCount = 0;
  page.on('dialog', async dialog => { dialogCount++; await dialog.accept(); });
  const payload = {
    type: 'xueluo-theme', version: 1,
    desk: { futureDeskField: 'would replace' },
    comm: { bgImage: 'not-an-image-data-url' },
    enc: {}
  };
  await page.locator('#tp-desk .tp-io input[type="file"]').setInputFiles({
    name: 'invalid-theme-bundle.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#tp-desk > .tp-status').filter({ hasText: '通讯 分区结构无效' }).first()).toBeVisible();
  expect(dialogCount).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('snowfall-desktop-parts-v1'))).toBe(oldDesk);
  expect(await page.evaluate(() => localStorage.getItem('snowfall-comm-parts-v1'))).toBe(oldComm);
});

for (const [label,raw,shown] of [
  ['hidden',JSON.stringify({show:false,futureField:'keep'}),false],
  ['visible',JSON.stringify({show:true}),true],
  ['invalid','{damaged-statusbar',true],
  ['json-null','null',true],
  ['json-array','[]',true],
  ['wrong-show',JSON.stringify({show:'false'}),true],
  ['absent',null,true]
]) {
  test('statusbar settings and live theme preview share owner read: '+label,async({page})=>{
    await page.addInitScript(()=>{
      window.addEventListener('message',e=>{
        if(e.origin===location.origin&&e.data?.type==='snow-theme-preview')document.documentElement.dataset.testPreviewStatus=String(e.data.status);
      });
    });
    await page.goto('/index.html');
    await page.evaluate(raw=>{
      if(raw===null)localStorage.removeItem('snowfall-statusbar-v1');
      else localStorage.setItem('snowfall-statusbar-v1',raw);
    },raw);
    await page.reload();
    expect(await page.evaluate(()=>({shown:window.snowStatusBar.isShown(),frozen:Object.isFrozen(window.snowStatusBar)}))).toEqual({shown,frozen:true});
    const root=page.locator('html');
    if(shown)await expect(root).not.toHaveClass(/\bno-statusbar\b/);
    else await expect(root).toHaveClass(/\bno-statusbar\b/);
    await page.locator('[data-go="beauty"]').first().click();
    const preview=page.frameLocator('#themeDesktop .theme-live iframe').locator('html');
    await expect(preview).toHaveAttribute('data-test-preview-status',String(shown));
    if(shown)await expect(preview).not.toHaveClass(/\bno-statusbar\b/);
    else await expect(preview).toHaveClass(/\bno-statusbar\b/);
    expect(await page.evaluate(()=>localStorage.getItem('snowfall-statusbar-v1'))).toBe(raw);
  });
}

test('theme section owner never exposes mutable definitions or persisted state',async({page})=>{
  const key='snowfall-desktop-parts-v1';
  const initial={status:'color: #123456;',future:{nested:[{name:'original'}]}};
  await page.addInitScript(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});
  await page.goto('/index.html');
  const result=await page.evaluate(({key,initial})=>{
    const api=window.snowThemeParts,legacy=window.snowDesktopParts;
    const frozen=[api,legacy,api.GROUPS,api.GROUPS.desk,api.GROUPS.desk.parts,api.GROUPS.desk.parts[0],legacy.PARTS].every(Object.isFrozen);
    const before=localStorage.getItem(key),style=document.getElementById('snowParts-desk').textContent;
    const snapshot=api.data();
    snapshot.desk.future.nested[0].name='changed';
    snapshot.desk.status='color: red;';
    Reflect.set(legacy.PARTS[0],'sel','.unexpected-selector');
    Reflect.set(api,'save',()=>{throw Error('replacement')});
    api.apply('desk');
    const preserved=JSON.stringify(api.data().desk)===JSON.stringify(initial)&&localStorage.getItem(key)===before&&document.getElementById('snowParts-desk').textContent===style;
    const input={status:'color: #654321;',newFuture:{nested:[1,2]}};
    const error=api.save('desk',input);
    input.newFuture.nested.push(3);
    const committed=JSON.parse(localStorage.getItem(key));
    return {frozen,preserved,error,committed,live:api.data().desk};
  },{key,initial});
  expect(result.frozen).toBe(true);
  expect(result.preserved).toBe(true);
  expect(result.error).toBe('');
  expect(result.committed).toEqual({status:'color: #654321;',future:initial.future,newFuture:{nested:[1,2]}});
  expect(result.live).toEqual(result.committed);
});

test('unserializable or serialization-invalid theme save cannot overwrite storage or live style',async({page})=>{
  await page.goto('/index.html');
  const result=await page.evaluate(()=>{
    const key='snowfall-desktop-parts-v1',api=window.snowThemeParts;
    const initError=api.save('desk',{status:'color: #123456;',future:{value:'keep'}});
    const before=localStorage.getItem(key),style=document.getElementById('snowParts-desk').textContent;
    const cyclic={};cyclic.self=cyclic;
    const errors=[
      api.save('desk',{status:'color: #654321;',cycle:cyclic}),
      api.save('desk',{status:'color: #654321;',toJSON(){return {status:42}}})
    ];
    return {initError,errors,raw:localStorage.getItem(key),before,styleUnchanged:document.getElementById('snowParts-desk').textContent===style,live:api.data().desk};
  });
  expect(result.initError).toBe('');
  expect(result.errors.every(Boolean)).toBe(true);
  expect(result.raw).toBe(result.before);
  expect(result.live).toEqual(JSON.parse(result.before));
  expect(result.styleUnchanged).toBe(true);
});

test('theme section save rejects executable input without invoking accessors or serialization hooks',async({page})=>{
  const key='snowfall-desktop-parts-v1';
  const initial={status:'color: #123456;',future:{nested:[{name:'keep'}]}};
  await page.addInitScript(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key,initial});
  await page.goto('/index.html');
  const result=await page.evaluate(key=>{
    const api=window.snowThemeParts,before=localStorage.getItem(key),style=document.getElementById('snowParts-desk').textContent;
    let calls=0;
    const getter=Object.defineProperty({status:'color: #abcdef;'},'future',{enumerable:true,get(){calls++;throw Error('getter invoked')}});
    const hook=()=>{calls++;return {status:'color: #abcdef;'}};
    const inputs=[{status:'color: #abcdef;',toJSON:hook},{status:'color: #abcdef;',newFuture:{toJSON:hook}},getter,{status:'color: #abcdef;',newFuture:undefined}];
    const failures=inputs.map(input=>api.save('desk',input));
    return {calls,failures,raw:localStorage.getItem(key),before,live:api.data().desk,styleUnchanged:document.getElementById('snowParts-desk').textContent===style,warning:!!document.getElementById('themePartsStorageWarning')};
  },key);
  expect(result.calls).toBe(0);
  expect(result.failures.every(Boolean)).toBe(true);
  expect(result.raw).toBe(result.before);
  expect(result.live).toEqual(initial);
  expect(result.styleUnchanged).toBe(true);
  expect(result.warning).toBe(false);
});

test('theme section save retains JSON unknown fields including prototype-shaped keys with existing precedence',async({page})=>{
  const key='snowfall-desktop-parts-v1';
  const raw='{"status":"color: #123456;","future":{"nested":[1,{"keep":true}]},"__proto__":{"old":true}}';
  await page.addInitScript(({key,raw})=>localStorage.setItem(key,raw),{key,raw});
  await page.goto('/index.html');
  const result=await page.evaluate(key=>{
    const api=window.snowThemeParts;
    const input=JSON.parse('{"status":"color: #abcdef;","future":"ignored","__proto__":{"new":true},"newFuture":{"__proto__":{"nested":true},"list":[null,false,7]}}');
    const error=api.save('desk',input);
    return {error,raw:localStorage.getItem(key),live:JSON.stringify(api.data().desk),polluted:Object.prototype.old!==undefined||Object.prototype.nested!==undefined};
  },key);
  const expected=JSON.parse('{"status":"color: #abcdef;","future":{"nested":[1,{"keep":true}]},"__proto__":{"old":true},"newFuture":{"__proto__":{"nested":true},"list":[null,false,7]}}');
  expect(result.error).toBe('');
  expect(JSON.parse(result.raw)).toEqual(expected);
  expect(result.live).toBe(result.raw);
  expect(result.polluted).toBe(false);
});

test('theme section quota failure preserves raw storage, live data and applied style and permits retry',async({page})=>{
  const key='snowfall-desktop-parts-v1';
  await page.goto('/index.html');
  const result=await page.evaluate(key=>{
    const api=window.snowThemeParts,initialError=api.save('desk',{status:'color: #123456;',future:{keep:1}});
    const before=localStorage.getItem(key),style=document.getElementById('snowParts-desk').textContent;
    const original=Storage.prototype.setItem;
    let error,unchanged;
    try{
      Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('quota','QuotaExceededError');return original.call(this,k,v)};
      error=api.save('desk',{status:'color: #abcdef;'});
      unchanged=localStorage.getItem(key)===before&&JSON.stringify(api.data().desk)===before&&document.getElementById('snowParts-desk').textContent===style;
    }finally{Storage.prototype.setItem=original}
    const retry=api.save('desk',{status:'color: #abcdef;'});
    return {initialError,error,unchanged,retry,live:api.data().desk,raw:localStorage.getItem(key)};
  },key);
  expect(result.initialError).toBe('');
  expect(result.error).toContain('保存失败');
  expect(result.unchanged).toBe(true);
  expect(result.retry).toBe('');
  expect(result.live).toEqual({status:'color: #abcdef;',future:{keep:1}});
  expect(JSON.parse(result.raw)).toEqual(result.live);
});

test('theme file import and export round-trip preserves prototype-shaped JSON fields and existing unknown precedence',async({page})=>{
  const keys={desk:'snowfall-desktop-parts-v1',comm:'snowfall-comm-parts-v1',enc:'snowfall-encounter-parts-v1'};
  const initial={desk:'{"status":"color: #111111;","future":{"old":true}}',enc:'{"__proto__":{"old":true}}'};
  const payload=JSON.parse('{"type":"xueluo-theme","version":1,"desk":{"status":"color: #123456;","global":"--theme-accent: #abcdef;","future":{"new":true},"__proto__":{"future":1}},"comm":{"top":"color: #654321;","__proto__":null},"enc":{"top":"color: #112233;","__proto__":{"new":true},"newFuture":{"__proto__":{"nested":true}}}}');
  const expected=JSON.parse('{"desk":{"status":"color: #123456;","global":"--theme-accent: #abcdef;","future":{"old":true},"__proto__":{"future":1}},"comm":{"top":"color: #654321;","__proto__":null},"enc":{"top":"color: #112233;","__proto__":{"old":true},"newFuture":{"__proto__":{"nested":true}}}}');
  await page.goto('/index.html');
  await page.evaluate(({keys,initial})=>{for(const [g,raw] of Object.entries(initial))localStorage.setItem(keys[g],raw)},{keys,initial});
  const open=async()=>{
    await page.reload();
    await page.locator('[data-go="beauty"]').first().click();
    await expect(page.locator('#beauty.active')).toBeVisible();
    await page.locator('#beauty .theme-nav [aria-controls="themeDesktop"]').click();
    await expect(page.locator('#tp-desk')).toBeVisible();
  };
  await open();
  let dialogs=0;
  page.on('dialog',async d=>{dialogs++;await d.accept()});
  const importJSON=async raw=>{
    await page.locator('#tp-desk .tp-file input[type="file"]').setInputFiles({name:'theme.json',mimeType:'application/json',buffer:Buffer.from(raw)});
    await expect(page.locator('#tp-desk > .tp-status').filter({hasText:'导入好了，已经应用。'})).toBeVisible();
  };
  const verify=async()=>{
    const state=await page.evaluate(keys=>{
      const live=window.snowThemeParts.data();
      return {raw:Object.fromEntries(Object.entries(keys).map(([g,k])=>[g,localStorage.getItem(k)])),live:JSON.stringify(live),own:Object.values(live).every(v=>Object.prototype.hasOwnProperty.call(v,'__proto__')),polluted:Object.prototype.future!==undefined||Object.prototype.old!==undefined||Object.prototype.nested!==undefined,global:window.snowfallTheme.getGlobalCSS()};
    },keys);
    // Parse serialized values in the test realm; preserve own __proto__ keys.
    for(const g of Object.keys(keys))expect(JSON.parse(state.raw[g])).toEqual(expected[g]);
    expect(JSON.parse(state.live)).toEqual(expected);
    expect(state.own).toBe(true);
    expect(state.polluted).toBe(false);
    expect(state.global).toBe(expected.desk.global);
    await expect(page.locator('#themePartsStorageWarning')).toHaveCount(0);
    await expect(page.locator('#part-desk-status')).toHaveValue(expected.desk.status);
  };
  await importJSON(JSON.stringify(payload));
  await verify();
  await page.locator('#tp-desk .tp-io > button').first().click();
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#tp-desk .tp-menu button').first().click()]);
  const raw=require('node:fs').readFileSync(await download.path(),'utf8'),exported=JSON.parse(raw);
  for(const g of Object.keys(keys))expect(exported[g]).toEqual(expected[g]);
  // Import the exported file into empty section storage, so old unknown values
  // cannot mask a failure to retain the new file's own keys.
  await page.evaluate(keys=>{for(const key of Object.values(keys))localStorage.removeItem(key)},keys);
  await open();
  await importJSON(raw);
  await verify();
  expect(dialogs).toBe(2);
});


const SETS_KEY='snowfall-theme-sets-v1';
for(const [action,button] of [['create','存为整套预设'],['rename','改名'],['delete','删除']]){
  test('theme preset '+action+' quota failure never leaks into a later successful write',async({page})=>{
    const initial={desk:[{name:'预设 A',data:{status:'color: #123456;',future:{keep:1}},at:1},{name:'预设 B',data:{},at:2}],comm:[{name:'通讯预设',data:{},at:3}],future:{keep:true}};
    await page.goto('/index.html');
    await page.evaluate(({key,initial})=>localStorage.setItem(key,JSON.stringify(initial)),{key:SETS_KEY,initial});
    await page.reload();
    await page.locator('[data-go="beauty"]').first().click();
    await expect(page.locator('#beauty.active')).toBeVisible();
    await page.locator('#beauty .theme-nav [aria-controls="themeDesktop"]').click();
    const section=page.locator('#tp-desk .tp-sets'),select=section.locator('select');
    await expect(section).toBeVisible();
    const names=()=>select.locator('option').allTextContents();
    expect(await names()).toEqual(['切换到…','预设 A','预设 B']);
    if(action!=='create')await select.selectOption('0');
    const before=await page.evaluate(key=>localStorage.getItem(key),SETS_KEY);
    let promptValue='失败的修改',failures=0;
    page.on('dialog',async d=>{
      if(d.type()==='alert'&&d.message().includes('预设保存失败'))failures++;
      await (d.type()==='prompt'?d.accept(promptValue):d.accept());
    });
    await page.evaluate(key=>{
      const original=Storage.prototype.setItem;
      window.__restorePresetSetItem=()=>{Storage.prototype.setItem=original};
      Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('quota','QuotaExceededError');return original.call(this,k,v)};
    },SETS_KEY);
    try{
      await section.getByRole('button',{name:button,exact:true}).click();
      expect(failures).toBe(1);
      expect(await page.evaluate(key=>localStorage.getItem(key),SETS_KEY)).toBe(before);
      expect(await names()).toEqual(['切换到…','预设 A','预设 B']);
      if(action!=='create')await expect(select).toHaveValue('0');
    }finally{await page.evaluate(()=>window.__restorePresetSetItem())}
    promptValue='成功的新预设';
    await section.getByRole('button',{name:'存为整套预设',exact:true}).click();
    await expect(select.locator('option')).toHaveCount(4);
    const committed=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SETS_KEY);
    expect(committed.desk.map(x=>x.name)).toEqual(['预设 A','预设 B','成功的新预设']);
    expect(committed.desk.slice(0,2)).toEqual(initial.desk);
    expect(committed.comm).toEqual(initial.comm);
    expect(committed.future).toEqual(initial.future);
  });
}

test('communications preset without a background image is saved as a valid preset',async({page})=>{
  await page.goto('/index.html');
  await page.locator('[data-go="beauty"]').first().click();
  await expect(page.locator('#beauty.active')).toBeVisible();
  await page.locator('#beauty .theme-nav [aria-controls="themeComm"]').click();
  const section=page.locator('#tp-comm .tp-sets');
  await expect(section).toBeVisible();
  let alert='';
  page.on('dialog',async d=>{if(d.type()==='alert')alert=d.message();await (d.type()==='prompt'?d.accept('无背景通讯预设'):d.dismiss())});
  await section.getByRole('button',{name:'存为整套预设',exact:true}).click();
  expect(alert).toBe('');
  const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SETS_KEY);
  expect(stored.comm).toHaveLength(1);
  expect(stored.comm[0].name).toBe('无背景通讯预设');
  expect(stored.comm[0].data).not.toHaveProperty('bgImage');
  expect(await page.locator('#tp-comm .tp-sets select').inputValue()).toBe('0');
});

test('empty preset selection never targets or applies the first preset',async({page})=>{
  const initial={comm:[{name:'通讯 A',data:{top:'color: #123456;'},at:1},{name:'通讯 B',data:{top:'color: #654321;'},at:2}]};
  await page.goto('/index.html');
  await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:SETS_KEY,value:initial});
  await page.reload();
  await page.locator('[data-go="beauty"]').first().click();
  await expect(page.locator('#beauty.active')).toBeVisible();
  await page.locator('#beauty .theme-nav [aria-controls="themeComm"]').click();
  const section=page.locator('#tp-comm .tp-sets'),select=section.locator('select'),status=page.locator('#tp-comm > .tp-io + [role="status"]');
  await expect(section).toBeVisible();
  expect(await select.inputValue()).toBe('');
  const dialogs=[];
  page.on('dialog',async d=>{dialogs.push(d.type());await d.dismiss()});
  await section.getByRole('button',{name:'改名',exact:true}).click();
  await section.getByRole('button',{name:'删除',exact:true}).click();
  expect(dialogs).toEqual([]);
  await expect(status).toContainText('先在下拉框选一个预设');
  const top=page.locator('#part-comm-top');
  await select.selectOption('0');
  await expect(top).toHaveValue('color: #123456;');
  await top.fill('color: #abcdef;');
  await select.selectOption('');
  await expect(top).toHaveValue('color: #abcdef;');
  // A stale option can refer to a row beyond the current preset list.
  await select.evaluate(el => el.add(new Option('已移除的预设', '2')));
  await select.selectOption('2');
  await section.getByRole('button',{name:'改名',exact:true}).click();
  await section.getByRole('button',{name:'删除',exact:true}).click();
  expect(dialogs).toEqual([]);
  await expect(top).toHaveValue('color: #abcdef;');
  expect(await page.evaluate(key=>localStorage.getItem(key),SETS_KEY)).toBe(JSON.stringify(initial));
});

test.describe('theme file import rollback', () => {
  const deskKey = 'snowfall-desktop-parts-v1';
  const commKey = 'snowfall-comm-parts-v1';
  const encKey = 'snowfall-encounter-parts-v1';
  const oldDesk = '{ "status": "color: #111111;", "future": [1, 2] }';
  const partial = '{\n "title": "旧桌面", "css": "--theme-accent: #123456;", "future": {"nested":[1]}, "__proto__": null\n}';
  const bundle = {
    type: 'xueluo-theme', version: 1,
    desk: { global: '--theme-accent: #abcdef;', status: 'color: red;' },
    comm: { top: 'color: blue;' }, enc: { top: 'color: green;' }
  };
  const status = page => page.locator('#tp-desk > .tp-io + [role="status"]');

  async function openTheme(page, before) {
    await page.goto('/index.html');
    await page.evaluate(({ before, key, deskKey, oldDesk }) => {
      if (before === null) localStorage.removeItem(key);
      else localStorage.setItem(key, before);
      localStorage.setItem(deskKey, oldDesk);
    }, { before, key: KEY, deskKey, oldDesk });
    await page.reload();
    await page.locator('[data-go="beauty"]').first().click();
    await page.locator('#beauty .theme-nav [aria-controls="themeDesktop"]').click();
    await expect(page.locator('#tp-desk')).toBeVisible();
  }

  async function importBundle(page, body = bundle) {
    await page.locator('#tp-desk .tp-io input[type="file"]').setInputFiles({
      name: 'rollback.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(body))
    });
  }

  async function readState(page) {
    return page.evaluate(keys => ({
      raw: keys.map(key => localStorage.getItem(key)),
      groups: window.snowThemeParts.data(),
      quote: window.snowfallTheme.getQuote(),
      css: window.snowfallTheme.getGlobalCSS(),
      field: document.getElementById('beautyGlobalCSS').value,
      rendered: document.getElementById('home').style.getPropertyValue('--theme-accent'),
      deskField: document.getElementById('part-desk-status').value
    }), [KEY, deskKey, commKey, encKey]);
  }

  for (const [name, raw] of [['absent', null], ['partial with unknown fields', partial]]) {
    test('restores ' + name + ' desktop record after a later write fails and permits retry', async ({ page }) => {
      await openTheme(page, raw);
      const before = await readState(page);
      expect(before.raw).toEqual([raw, oldDesk, null, null]);
      await page.evaluate(key => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, value) {
          if (this === localStorage && k === key) {
            Storage.prototype.setItem = set;
            throw new DOMException('test storage full', 'QuotaExceededError');
          }
          return set.call(this, k, value);
        };
      }, encKey);
      page.on('dialog', dialog => dialog.accept());
      await importBundle(page);
      await expect(status(page)).toContainText('已恢复原有数据');
      expect(await readState(page)).toEqual(before);

      await importBundle(page);
      await expect(status(page)).toContainText('导入好了');
      const after = await readState(page);
      expect(after.css).toBe(bundle.desk.global);
      expect(after.groups.comm.top).toBe(bundle.comm.top);
      expect(after.groups.enc.top).toBe(bundle.enc.top);
      if (raw !== null) expect(JSON.parse(after.raw[0]).future).toEqual({ nested: [1] });
    });
  }

  test('restores a persisted global change when its UI update throws before the first section', async ({ page }) => {
    await openTheme(page, partial);
    const before = await readState(page);
    await page.evaluate(() => {
      const home = document.getElementById('home');
      home.toggleAttribute = function () {
        delete home.toggleAttribute;
        throw new Error('simulated desktop rendering failure');
      };
    });
    page.once('dialog', dialog => dialog.accept());
    await importBundle(page);
    await expect(status(page)).toContainText('simulated desktop rendering failure');
    await expect(status(page)).toContainText('已恢复原有数据');
    expect(await readState(page)).toEqual(before);
  });

  test('reports each failed compensation and still restores the other sections', async ({ page }) => {
    await openTheme(page, partial);
    await page.evaluate(({ globalKey, deskKey, encKey }) => {
      const set = Storage.prototype.setItem;
      let compensating = false;
      Storage.prototype.setItem = function (key, value) {
        if (this === localStorage) {
          if (key === encKey) compensating = true;
          if (compensating && [encKey, deskKey, globalKey].includes(key)) {
            throw new DOMException('test storage full', 'QuotaExceededError');
          }
        }
        return set.call(this, key, value);
      };
    }, { globalKey: KEY, deskKey, encKey });
    page.once('dialog', dialog => dialog.accept());
    await importBundle(page);
    await expect(status(page)).toContainText('回滚也未完全成功');
    await expect(status(page)).toContainText(deskKey);
    await expect(status(page)).toContainText(KEY);
    const after = await readState(page);
    expect(after.raw.slice(2)).toEqual([null, null]);
    expect(JSON.parse(after.raw[0]).css).toBe(bundle.desk.global);
    expect(after.css).toBe(bundle.desk.global);
    expect(after.groups.comm).toEqual({});
  });

  test('checks the rollback interface before confirmation only for files containing global CSS', async ({ page }) => {
    await openTheme(page, partial);
    const before = await readState(page);
    await page.evaluate(() => { delete window.snowfallTheme.captureGlobalCSSRollback; });
    let dialogs = 0;
    page.on('dialog', async dialog => { dialogs++; await dialog.accept(); });
    await importBundle(page);
    await expect(status(page)).toContainText('未执行任何写入');
    expect(dialogs).toBe(0);
    expect(await readState(page)).toEqual(before);

    await importBundle(page, { comm: bundle.comm });
    await expect(status(page)).toContainText('导入好了');
    expect(dialogs).toBe(1);
    const after = await readState(page);
    expect(after.groups.comm.top).toBe(bundle.comm.top);
    expect(after.raw[0]).toBe(partial);
  });
});

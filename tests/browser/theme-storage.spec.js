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

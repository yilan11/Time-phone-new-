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

test('deployed widget-fit typography scales in actual card factories, including small cards', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html');
  const measurements = await page.evaluate(() => {
    const ui = window.snowfallWidgetUI;
    const host = document.createElement('div');
    host.className = 'widget-live';
    Object.assign(host.style, {position:'fixed',left:'0',top:'0',width:'320px',visibility:'hidden',pointerEvents:'none'});
    document.body.append(host);
    const mount = (type,w,h,settings) => {
      const card = ui.createCard(type);
      card.node.classList.add('desktop-item');
      Object.assign(card.node.style,{width:w+'px',height:h+'px'});
      host.append(card.node);card.draw(settings,new Date(2026,11,3,12));return card.node;
    };
    const inner = node => {
      const c = getComputedStyle(node);
      return Math.min(node.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight),node.clientHeight-parseFloat(c.paddingTop)-parseFloat(c.paddingBottom));
    };
    const number = node => ({size:parseFloat(getComputedStyle(node.querySelector('.snow-num')).fontSize),basis:inner(node)});
    const small=number(mount('year',78,70,{})),large=number(mount('year',300,300,{}));
    const memo=mount('memo',300,300,{text:'测试便签'});
    const memoStyle=getComputedStyle(memo.querySelector('.snow-widget-main'));
    // Container units on the card itself resolve against its ancestor, not
    // its own content box. A sibling probe has exactly that same context.
    const probe=document.createElement('span');
    probe.style.fontSize='clamp(10px,9cqmin,28px)';host.append(probe);
    const backgroundBasis=parseFloat(getComputedStyle(probe).fontSize);
    const result={small,large,memo:{size:parseFloat(memoStyle.fontSize),lineHeight:parseFloat(memoStyle.lineHeight),backgroundSize:getComputedStyle(memo).backgroundSize,basis:inner(memo),backgroundBasis}};
    host.remove();return result;
  });
  const clamp=(min,value,max)=>Math.max(min,Math.min(value,max));
  for(const value of [measurements.small,measurements.large]){
    expect(Math.abs(value.size-clamp(26,0.36*value.basis,140))).toBeLessThan(1);
  }
  expect(measurements.large.size).toBeGreaterThan(64);
  expect(measurements.large.size).toBeGreaterThan(measurements.small.size);
  const memo=measurements.memo;
  expect(Math.abs(memo.size-clamp(10,0.09*memo.basis,28))).toBeLessThan(1);
  expect(Math.abs(memo.lineHeight-memo.size*1.5)).toBeLessThan(1);
  expect(Math.abs(parseFloat(memo.backgroundSize.split(' ')[1])-memo.backgroundBasis*1.5)).toBeLessThan(1);
});

test('deployed image fitting and circular exceptions survive home and editor previews', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/index.html');
  const result=await page.evaluate(()=>{
    const ui=window.snowfallWidgetUI;
    const canvas=document.createElement('canvas');canvas.width=40;canvas.height=10;
    canvas.getContext('2d').fillRect(0,0,40,10);
    const src=canvas.toDataURL('image/jpeg');
    const preview=document.createElement('div');preview.className='widget-live';document.body.append(preview);
    const home=document.querySelector('#home');
    const mount=(host,card,settings)=>{
      card.node.classList.add('desktop-item');
      Object.assign(card.node.style,{position:'absolute',width:'180px',height:'180px',visibility:'hidden',pointerEvents:'none'});
      host.append(card.node);card.draw(settings,new Date(2026,11,3,12));return card.node;
    };
    const samples=[];
    for(const host of [home,preview]){
      const photo=mount(host,ui.createCard('photo'),{src});
      const panel=mount(host,ui.createCard('panel'),{text:'面板',avatarSrc:src});
      const polaroid=mount(host,window.snowInsWidgets.polaroid(),{});
      const image=document.createElement('img');image.src=src;polaroid.querySelector('.ins-pol-pic').replaceChildren(image);
      const music=mount(host,window.snowfallMusic.createWidget(),{});
      ui.applyLook(photo,{kind:'custom',bg:src});
      const sample={photo:getComputedStyle(photo.querySelector('.snow-widget-image')).objectFit,
        background:getComputedStyle(photo).backgroundSize,
        panelFit:getComputedStyle(panel.querySelector('.snow-panel-avatar')).objectFit,
        panelRadius:getComputedStyle(panel.querySelector('.snow-panel-avatar')).borderRadius,
        polaroid:getComputedStyle(image).objectFit,
        musicFit:getComputedStyle(music.querySelector('.snow-vinyl-disc img')).objectFit,
        musicRadius:getComputedStyle(music.querySelector('.snow-vinyl-disc img')).borderRadius};
      ui.applyLook(photo,{kind:'custom',bg:src,css:'background-size: cover;'});
      sample.inlineOverride=getComputedStyle(photo).backgroundSize;samples.push(sample);
      for(const n of [photo,panel,polaroid,music])n.remove();
    }
    preview.remove();return samples;
  });
  for(const sample of result){
    expect(sample).toEqual({photo:'contain',background:'contain',panelFit:'cover',panelRadius:'50%',polaroid:'contain',musicFit:'contain',musicRadius:'50%',inlineOverride:'cover'});
  }
});

const { test, expect } = require('@playwright/test');

const contacts = [
  { id: 'kk', name: 'kk小助手', messages: [{ mine: false, text: '你好，先聊一句。', time: 1700000000000 }] },
  { id: 'beta', name: '小冰', messages: [], replySettings: { editorMetadata: '保留这个字段' } }
];

async function start(page, { api = false, seedContacts = contacts } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(({ contacts, api }) => {
    if (sessionStorage.getItem('chat-reply-seeded')) return;
    localStorage.setItem('little-phone-communications-v1', JSON.stringify({
      contacts, profile: { name: '我', account: 'local-user', status: '' }
    }));
    if (api) localStorage.setItem('little-phone-api-v1', JSON.stringify({
      enabled: true, base: location.origin + '/mock-api/v1', key: 'test-key', model: 'test-model', remember: true
    }));
    sessionStorage.setItem('chat-reply-seeded', '1');
  }, { contacts: seedContacts, api });
  await page.goto('/index.html');
  await page.evaluate(() => window.snowfallCommStore.ready);
}

async function openComm(page) {
  await page.locator('#home [data-go="communications"]').click();
}

async function openContact(page, name = 'kk小助手') {
  await page.locator('#commContent .comm-row').filter({ hasText: name }).click();
}

async function settings(page) {
  await page.getByRole('button', { name: '聊天设置' }).click();
  return {
    auto: page.getByRole('checkbox', { name: '自动回复' }),
    seconds: page.getByRole('spinbutton', { name: '回复时间间隔（秒）' }),
    back: page.getByRole('button', { name: '返回聊天' })
  };
}

const bubbles = page => page.locator('#messages .bubble');
const send = page => page.getByRole('button', { name: '发送', exact: true });
const input = page => page.getByRole('textbox', { name: '聊天消息' });

test('the arrow batches manual messages and an empty press requests exactly one reply', async ({ page }) => {
  const requests = [];
  await page.route('**/mock-api/v1/chat/completions', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { choices: [{ message: { content: '我一起收到了。' } }] } });
  });
  await start(page, { api: true });
  await openComm(page);
  await openContact(page);
  expect(await send(page).textContent()).toBe('↑');
  const prefs = await settings(page);
  await expect(prefs.auto).not.toBeChecked();
  await expect(prefs.seconds).toHaveValue('5');
  await expect(prefs.seconds).toBeDisabled();
  await prefs.back.click();

  await send(page).click();
  await input(page).fill('第一条');
  await send(page).click();
  await input(page).fill('第二条');
  await send(page).click();
  await expect(bubbles(page)).toHaveCount(3);
  await expect(page.getByRole('status').filter({ hasText: '再点发送键' })).toBeVisible();
  expect(requests).toHaveLength(0);
  await send(page).click();
  await expect(bubbles(page).last()).toHaveText('我一起收到了。');
  expect(requests).toHaveLength(1);
  expect(requests[0].messages.slice(-2)).toEqual([
    { role: 'user', content: '第一条' }, { role: 'user', content: '第二条' }
  ]);
  await send(page).click();
  await expect(bubbles(page)).toHaveCount(4);
  expect(requests).toHaveLength(1);
});

test('automatic reply waits for inactivity after typing and sending and keeps the draft', async ({ page }) => {
  await start(page);
  await openComm(page);
  await openContact(page);
  const prefs = await settings(page);
  const interval = page.locator('.cs-interval');
  await expect(interval).toHaveCSS('color', 'rgb(119, 119, 119)');
  await expect(prefs.seconds).toHaveCSS('color', 'rgb(119, 119, 119)');
  await prefs.auto.check();
  await expect(prefs.seconds).toBeEnabled();
  await expect(prefs.seconds).toHaveValue('5');
  await expect(interval).toHaveCSS('color', 'rgb(34, 34, 34)');
  await expect(prefs.seconds).toHaveCSS('color', 'rgb(34, 34, 34)');
  expect(await prefs.auto.evaluate(box => {
    const style = getComputedStyle(box);
    return [style.width, style.height, style.borderRadius, getComputedStyle(box, '::after').borderBottomWidth];
  })).toEqual(['22px', '22px', '0px', '2px']);
  await prefs.back.click();
  const time = new Date('2026-01-01T00:00:00Z');
  await page.clock.install({ time });
  await page.clock.pauseAt(new Date(time.valueOf() + 1000));

  await input(page).fill('第一条');
  await send(page).click({ force: true });
  await page.clock.runFor(4000);
  await input(page).fill('第二条');
  await page.clock.runFor(2000);
  await expect(bubbles(page)).toHaveCount(2);
  await send(page).click({ force: true });
  await page.clock.runFor(4000);
  await expect(bubbles(page)).toHaveCount(3);
  await input(page).fill('还没发出的草稿');
  await page.clock.runFor(4999);
  await expect(page.locator('#chatStatus')).toHaveText('等待自动回复…');
  await page.clock.runFor(1);
  await expect(page.locator('#chatStatus')).toHaveText('正在回复…');
  await page.clock.runFor(350);
  await expect(bubbles(page)).toHaveCount(4);
  await expect(bubbles(page).last()).toContainText('演示回复');
  await expect(input(page)).toHaveValue('还没发出的草稿');
});

test('reply settings survive reload, are per conversation and cancel when leaving', async ({ page }) => {
  await start(page);
  await openComm(page);
  await openContact(page, '小冰');
  let prefs = await settings(page);
  await prefs.auto.check();
  await prefs.seconds.fill('10');
  await prefs.seconds.press('Enter');
  const raw = await page.evaluate(() => window.snowfallCommStore.exportRaw());
  expect(JSON.parse(raw).contacts.find(c => c.id === 'beta').replySettings).toEqual({
    auto: true, seconds: 10, editorMetadata: '保留这个字段'
  });
  await page.reload();
  await page.evaluate(() => window.snowfallCommStore.ready);
  await openComm(page);
  await openContact(page, '小冰');
  prefs = await settings(page);
  await expect(prefs.auto).toBeChecked();
  await expect(prefs.seconds).toHaveValue('10');
  await prefs.back.click();

  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
  await input(page).fill('十秒后回复');
  await send(page).click({ force: true });
  await page.clock.runFor(6000);
  await expect(bubbles(page)).toHaveCount(1);
  await input(page).fill('留给小冰的草稿');
  await page.locator('#chat header .back').click({ force: true });
  await page.locator('#commContent .comm-row').filter({ hasText: 'kk小助手' }).click({ force: true });
  await page.clock.runFor(10000);
  await expect(input(page)).toHaveValue('');
  await expect(bubbles(page)).toHaveCount(1);
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'beta').messages.length)).toBe(1);
  await page.locator('#chat header .back').click({ force: true });
  await page.locator('#commContent .comm-row').filter({ hasText: '小冰' }).click({ force: true });
  await expect(input(page)).toHaveValue('留给小冰的草稿');
  await page.clock.runFor(9999);
  await expect(page.locator('#chatStatus')).toHaveText('等待自动回复…');
  await page.clock.runFor(1);
  await expect(page.locator('#chatStatus')).toHaveText('正在回复…');
});

test('the upward panel sends a virtual gift and replaces the latest reply only after success', async ({ page }) => {
  const requests = [];
  await page.route('**/mock-api/v1/chat/completions', async route => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 2) return route.fulfill({ status: 503 });
    const content = requests.length === 1 ? '谢谢你的红包。' : '好开心收到红包！';
    await route.fulfill({ json: { choices: [{ message: { content } }] } });
  });
  await start(page, { api: true });
  await openComm(page);
  await openContact(page);
  const walletBefore = await page.evaluate(() => localStorage.getItem('snowfall-wallet-v1'));
  const plus = page.getByRole('button', { name: '更多聊天功能' });
  const panel = page.locator('#chatActions');
  await expect(panel).toBeHidden();
  const closedHeight = (await page.locator('#messages').boundingBox()).height;
  await plus.click();
  const [panelBox, composerBox, messagesBox] = await Promise.all([panel.boundingBox(), page.locator('#chatForm').boundingBox(), page.locator('#messages').boundingBox()]);
  expect(panelBox.y).toBeGreaterThanOrEqual(composerBox.y + composerBox.height - 1);
  expect(messagesBox.height).toBeLessThan(closedHeight);
  expect(messagesBox.y + messagesBox.height).toBeLessThanOrEqual(composerBox.y + 1);
  await panel.getByRole('button', { name: '发红包' }).click();
  const gift = page.getByRole('dialog', { name: '发红包' });
  await gift.getByLabel('金额（元）').fill('8.88');
  await gift.getByLabel('祝福语').fill('节日快乐');
  await gift.getByRole('button', { name: '发送红包' }).click();
  await expect(gift).toBeHidden();
  await expect(bubbles(page).last()).toContainText('¥8.88');
  expect(await page.evaluate(() => localStorage.getItem('snowfall-wallet-v1'))).toBe(walletBefore);
  expect(requests).toHaveLength(0);

  await send(page).click();
  await expect(bubbles(page).last()).toHaveText('谢谢你的红包。');
  const regenerate = async () => {
    await plus.click();
    await panel.getByRole('button', { name: '重新生成' }).click();
  };
  const failure = page.waitForEvent('dialog').then(async dialog => {
    const message = dialog.message();
    await dialog.accept();
    expect(message).toContain('原有聊天消息已保留');
  });
  await regenerate();
  await failure;
  await expect(bubbles(page).last()).toHaveText('谢谢你的红包。');
  await regenerate();
  await expect(bubbles(page).last()).toHaveText('好开心收到红包！');
  await expect(bubbles(page)).toHaveCount(3);
  expect(requests).toHaveLength(3);
  expect(requests[2].messages.slice(1)).toEqual(requests[0].messages.slice(1));
});

test('history search is settings-only, reads full history, isolates contacts and opens the selected message', async ({ page }) => {
  const first = { mine: false, text: '唯一旧记录 <b>原样显示</b>', time: 1700000000000 };
  const history = [first, ...Array.from({ length: 85 }, (_, i) => ({
    mine: i % 2 === 0, text: '普通消息 ' + i, time: first.time + (i + 1) * 60000
  }))];
  await start(page, { seedContacts: [
    { id: 'kk', name: 'kk小助手', messages: history },
    { id: 'beta', name: '小冰', messages: [{ ...first, text: '唯一旧记录 其他角色' }] }
  ] });
  await page.reload();
  await page.evaluate(() => window.snowfallCommStore.ready);
  await openComm(page);
  await openContact(page);
  await page.getByRole('button', { name: '更多聊天功能' }).click();
  await expect(page.locator('#chatActions').getByText('搜索聊天记录')).toHaveCount(0);
  await page.getByRole('button', { name: '更多聊天功能' }).click();
  await settings(page);
  const search = page.getByRole('button', { name: '搜索聊天记录' });
  await search.click();
  const screen = page.locator('#chatHistorySearch');
  const query = screen.getByRole('searchbox', { name: '搜索聊天记录' });
  const result = screen.locator('.chat-history-result');
  await expect(screen).toBeVisible();
  await query.fill('唯一旧记录');
  await expect(result).toHaveCount(1);
  await expect(result).toContainText(first.text);
  await expect(result.locator('b')).toHaveCount(0);
  await query.fill('不存在的关键词');
  await expect(result).toHaveCount(0);
  await expect(screen.getByRole('status')).toHaveText('没有匹配的聊天记录');
  await query.fill('普通消息');
  await expect(result).toHaveCount(50);
  await screen.getByRole('button', { name: '查看更多' }).click();
  await expect(result).toHaveCount(85);
  await query.fill('唯一旧记录');
  await result.click();
  await expect(page.locator('#chat')).toBeVisible();
  await expect(bubbles(page).first()).toHaveText(first.text);
  await expect.poll(() => page.locator('#messages').evaluate(box => {
    const row = box.querySelector('.msg-row');
    return !!row && row.getBoundingClientRect().top >= box.getBoundingClientRect().top - 1
      && row.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom;
  })).toBe(true);
  await expect(bubbles(page)).toHaveCount(history.length);
  await page.locator('#chat header .back').click();
  await openContact(page, '小冰');
  await settings(page);
  await search.click();
  await expect(query).toHaveValue('');
  await query.fill('唯一旧记录');
  await expect(result).toHaveCount(1);
  await expect(result).toContainText('其他角色');
  await screen.getByRole('button', { name: '返回聊天设置' }).click();
  await expect(page.locator('#chatSettings')).toBeVisible();
});

test('conversation preferences are per-contact, persist across reload, sort pinned and suppress only muted badges', async ({ page }) => {
  await start(page, { seedContacts: [
    { id: 'kk', name: 'kk小助手', messages: [{ mine: false, text: '旧消息', time: 1700000000000 }], unread: true,
      conversationPreferences: { extension: '保留' } },
    { id: 'beta', name: '小冰', messages: [{ mine: false, text: '新消息', time: 1700000001000 }], unread: true }
  ] });
  await openComm(page);
  const rows=page.locator('#commContent .comm-row');
  await expect(rows.first()).toContainText('小冰');
  await openContact(page);
  const prefs=await settings(page);
  const mute=page.getByRole('checkbox',{name:'消息免打扰'});
  const pin=page.getByRole('checkbox',{name:'置顶'});
  const care=page.getByRole('checkbox',{name:'特别关心'});
  await expect(mute).not.toBeChecked();
  await expect(pin).not.toBeChecked();
  await expect(care).not.toBeChecked();
  await mute.check();await pin.check();await care.check();
  await prefs.back.click();
  await page.locator('#chat header .back').click();
  await expect(rows.first()).toContainText('kk小助手');
  await expect(rows.first().locator('.comm-conversation-flags')).toHaveText('置顶 · 免打扰 · 特别关心');
  await expect(page.locator('#commHeading')).toHaveText('通讯(1)');
  // Background delivery must retain the muted contact's real unread flag and message.
  await page.evaluate(async()=>{await window.snowfallCommReply.deliver('kk','后台消息',1700000002000)});
  await expect(rows.first()).toContainText('后台消息');
  await expect(rows.first().locator('.comm-unread-dot')).toHaveCount(0);
  await expect(page.locator('#commHeading')).toHaveText('通讯(1)');
  const raw=await page.evaluate(async()=>JSON.parse(await window.snowfallCommStore.exportRaw()));
  const kk=raw.contacts.find(c=>c.id==='kk');
  expect(kk.unread).toBe(true);
  expect(kk.conversationPreferences).toEqual({extension:'保留',muted:true,pinned:true,specialCare:true});
  expect(kk.messages.map(m=>m.text)).toEqual(['旧消息','后台消息']);
  await page.reload();await page.evaluate(()=>window.snowfallCommStore.ready);
  await openComm(page);await expect(rows.first()).toContainText('kk小助手');
  await openContact(page,'小冰');await settings(page);
  await expect(mute).not.toBeChecked();await expect(pin).not.toBeChecked();await expect(care).not.toBeChecked();
  await page.getByRole('button',{name:'返回聊天'}).click();await page.locator('#chat header .back').click();
  await openContact(page);await settings(page);
  await expect(mute).toBeChecked();await expect(pin).toBeChecked();await expect(care).toBeChecked();
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='little-phone-communications-v1')throw new DOMException('test quota','QuotaExceededError');
      return original.call(this,key,value);
    };
  });
  await pin.click();
  await expect(pin).toBeChecked();
  await expect(page.locator('#commDialog')).toBeVisible();
  await expect(page.locator('#commDialogTitle')).toHaveText('保存失败');
});

test('composer panels reflow without overlay, are mutually exclusive, and emoji inserts into the draft', async ({ page }) => {
  await page.setViewportSize({width:320,height:568});
  await start(page);
  await openComm(page);await openContact(page);
  const plus=page.getByRole('button',{name:'更多聊天功能'});
  const emoji=page.getByRole('button',{name:'表情',exact:true});
  const actions=page.locator('#chatActions'),palette=page.locator('#chatEmojiPanel');
  await expect(plus).toHaveCSS('background-color','rgb(238, 243, 248)');
  await expect(send(page)).toHaveCSS('background-color','rgb(238, 243, 248)');
  await expect(plus).toHaveCSS('-webkit-tap-highlight-color','rgba(0, 0, 0, 0)');
  const [inputBox,emojiBox,sendBox]=await Promise.all([input(page).boundingBox(),emoji.boundingBox(),send(page).boundingBox()]);
  expect(inputBox.x+inputBox.width).toBeLessThanOrEqual(emojiBox.x);
  expect(emojiBox.x+emojiBox.width).toBeLessThanOrEqual(sendBox.x);
  await input(page).fill('你好');
  await input(page).evaluate(node=>node.setSelectionRange(1,1));
  await plus.click();await expect(actions).toBeVisible();
  await emoji.click();await expect(actions).toBeHidden();await expect(palette).toBeVisible();
  await palette.getByRole('button',{name:'插入 😊',exact:true}).click();
  await expect(input(page)).toHaveValue('你😊好');
  await expect(bubbles(page)).toHaveCount(1);
  await plus.click();await expect(palette).toBeHidden();await expect(actions).toBeVisible();
  await page.keyboard.press('Escape');await expect(actions).toBeHidden();
  await emoji.click();await expect(palette).toBeVisible();
  await send(page).click();
  await expect(palette).toBeHidden();
  await expect(bubbles(page).last()).toHaveText('你😊好');
  await emoji.click();await page.getByRole('button',{name:'聊天设置'}).click();
  await expect(palette).toBeHidden();
  await page.getByRole('button',{name:'返回聊天'}).click();
  await expect(palette).toBeHidden();
});

// P1-01: the authoritative write must succeed before a message is published.
async function failChatSave(page){
 await page.evaluate(()=>{
  const set=Storage.prototype.setItem;
  window.__restoreChatSave=()=>{Storage.prototype.setItem=set};
  Storage.prototype.setItem=function(key,value){
   if(key==='little-phone-communications-v1')throw new DOMException('test quota','QuotaExceededError');
   return set.call(this,key,value);
  };
 });
}
async function savedChatMessages(page){
 return page.evaluate(async()=>JSON.parse(await window.snowfallCommStore.exportRaw()).contacts.find(c=>c.id==='kk').messages);
}
test('P1-01 location save failure retains the dialog and retries exactly once without a false automatic reply',async({page})=>{
 await start(page,{seedContacts:contacts.map(c=>c.id==='kk'?{...c,replySettings:{auto:true,seconds:1}}:c)});
 await openComm(page);await openContact(page);
 const original=await savedChatMessages(page);
 await page.getByRole('button',{name:'更多聊天功能'}).click();
 await page.locator('#chatActions').getByRole('button',{name:'发送位置'}).click();
 const dialog=page.getByRole('dialog',{name:'发送位置'}),field=dialog.getByLabel('位置名称或地址');
 await field.fill('失败后仍保留的旧书店');
 await failChatSave(page);
 await dialog.getByRole('button',{name:'发送位置'}).click();
 await expect(page.locator('#commDialog')).toBeVisible();
 await expect(page.locator('#commDialogTitle')).toHaveText('保存失败');
 await page.locator('#commDialog').getByRole('button',{name:'知道了'}).click();
 await expect(dialog).toBeVisible();
 await expect(field).toHaveValue('失败后仍保留的旧书店');
 await page.waitForTimeout(1600);
 await expect(bubbles(page)).toHaveCount(1);
 expect(await savedChatMessages(page)).toEqual(original);
 await page.evaluate(()=>window.__restoreChatSave());
 await dialog.getByRole('button',{name:'发送位置'}).click();
 await expect(dialog).toBeHidden();
 await expect(bubbles(page)).toHaveCount(3);
 const saved=await savedChatMessages(page);
 expect(saved.filter(m=>m.mine).map(m=>m.text)).toEqual(['【位置】失败后仍保留的旧书店']);
 expect(saved.at(-1).mine).toBe(false);
 await page.reload();await page.evaluate(()=>window.snowfallCommStore.ready);
 await openComm(page);await openContact(page);
 await expect(bubbles(page)).toHaveCount(3);
 expect((await savedChatMessages(page)).filter(m=>m.mine)).toHaveLength(1);
});

test('location is only sent after confirmation and remains in the current chat',async({page,context})=>{
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude:31.2304,longitude:121.4737});
  await start(page);await openComm(page);await openContact(page,'小冰');
  const plus=page.getByRole('button',{name:'更多聊天功能'});
  await plus.click();await page.locator('#chatActions').getByRole('button',{name:'发送位置'}).click();
  const dialog=page.getByRole('dialog',{name:'发送位置'});
  await expect(bubbles(page)).toHaveCount(0);
  await dialog.getByRole('button',{name:'使用设备当前位置'}).click();
  await expect(dialog.getByLabel('位置名称或地址')).toHaveValue('31.23040, 121.47370');
  await expect(bubbles(page)).toHaveCount(0);
  await dialog.getByRole('button',{name:'取消'}).click();
  await expect(bubbles(page)).toHaveCount(0);
  await plus.click();await page.locator('#chatActions').getByRole('button',{name:'发送位置'}).click();
  await dialog.getByLabel('位置名称或地址').fill('旧书店');
  await dialog.getByRole('button',{name:'发送位置'}).click();
  await expect(bubbles(page)).toHaveCount(1);
  await expect(bubbles(page).last()).toHaveText('【位置】旧书店');
  await page.locator('#chat header .back').click();await openContact(page);
  await expect(bubbles(page)).toHaveCount(1);
  await expect(bubbles(page).last()).not.toContainText('旧书店');
});
test('chat transfer reuses wallet, locks recipient, requires confirmation and returns to the original contact',async({page})=>{
  await page.addInitScript(()=>{
    if(!sessionStorage.getItem('wallet-test-seeded')){
      localStorage.setItem('snowfall-wallet-v1',JSON.stringify({version:1,balance:10000,hidden:false,transactions:[],cards:[]}));
      sessionStorage.setItem('wallet-test-seeded','1');
    }
  });
  await start(page);await openComm(page);await openContact(page,'小冰');
  await page.getByRole('button',{name:'更多聊天功能'}).click();
  await page.locator('#chatActions').getByRole('button',{name:'转账',exact:true}).click();
  await expect(page.locator('#wallet')).toBeVisible();
  const recipient=page.locator('#walletRecipient');
  await expect(recipient).toHaveValue('beta');await expect(recipient).toBeDisabled();
  await page.locator('#walletAmount').fill('8.88');
  await page.getByRole('button',{name:'确认转账',exact:true}).click();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('snowfall-wallet-v1')).balance)).toBe(10000);
  await page.locator('#walletAcknowledge').check();
  await page.getByRole('button',{name:'确认模拟交易'}).click();
  const wallet=await page.evaluate(()=>JSON.parse(localStorage.getItem('snowfall-wallet-v1')));
  expect(wallet.balance).toBe(9112);
  expect(wallet.transactions).toHaveLength(1);
  expect(wallet.transactions[0].recipientId).toBe('beta');
  await page.getByRole('button',{name:'返回聊天',exact:true}).click();
  await expect(page.locator('#chat')).toBeVisible();
  await expect(page.locator('#chat header b')).toHaveText('小冰');
  await expect(bubbles(page)).toHaveCount(0);
});

test('P1-01 quote and text stay in the draft on save failure, retry sends once and schedules only the saved message',async({page})=>{
 await start(page,{seedContacts:contacts.map(c=>c.id==='kk'?{...c,replySettings:{auto:true,seconds:1}}:c)});
 await openComm(page);await openContact(page);
 const original=await savedChatMessages(page);
 await bubbles(page).first().click({button:'right'});
 await page.getByRole('dialog',{name:'角色消息操作'}).getByRole('button',{name:'引用',exact:true}).click();
 await input(page).fill('保留的引用草稿');
 await failChatSave(page);
 await send(page).click();
 await expect(page.locator('#commDialogTitle')).toHaveText('保存失败');
 await page.locator('#commDialog').getByRole('button',{name:'知道了'}).click();
 await expect(input(page)).toHaveValue('保留的引用草稿');
 await expect(page.locator('#chatQuote')).toBeVisible();
 await expect(page.locator('#chatQuoteText')).toContainText('你好，先聊一句。');
 await page.waitForTimeout(1600);
 await expect(bubbles(page)).toHaveCount(1);
 expect(await savedChatMessages(page)).toEqual(original);
 await page.evaluate(()=>window.__restoreChatSave());
 await send(page).click();
 await expect(input(page)).toHaveValue('');
 await expect(page.locator('#chatQuote')).toBeHidden();
 await expect(bubbles(page)).toHaveCount(3);
 const saved=await savedChatMessages(page);
 expect(saved.filter(m=>m.mine).map(m=>m.text)).toEqual(['【引用】你好，先聊一句。\n保留的引用草稿']);
 expect(saved.at(-1).mine).toBe(false);
 await page.reload();await page.evaluate(()=>window.snowfallCommStore.ready);
 await openComm(page);await openContact(page);
 await expect(bubbles(page)).toHaveCount(3);
 expect((await savedChatMessages(page)).filter(m=>m.mine)).toHaveLength(1);
});

test('role bubble long press shows only favorite and quote, favorites survive reload, quote stays in the current draft',async({page})=>{
  await start(page);await openComm(page);await openContact(page);
  const original=bubbles(page).first(),dialog=page.getByRole('dialog',{name:'角色消息操作'});
  const bounds=await original.boundingBox();
  await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  await page.mouse.down();
  await expect(dialog).toBeVisible();
  await page.mouse.up();
  await expect(dialog.getByRole('button')).toHaveText(['收藏','引用']);
  await dialog.getByRole('button',{name:'收藏',exact:true}).click();
  await expect(page.locator('#chatActionFeedback')).toHaveText('已收藏');
  await expect(bubbles(page)).toHaveCount(1);
  await original.click({button:'right'});
  await dialog.getByRole('button',{name:'收藏',exact:true}).click();
  await expect(page.locator('#chatActionFeedback')).toHaveText('已在收藏中');
  await original.click({button:'right'});
  await dialog.getByRole('button',{name:'引用',exact:true}).click();
  await expect(page.locator('#chatQuote')).toBeVisible();
  await expect(page.locator('#chatQuoteText')).toContainText('你好，先聊一句。');
  await expect(bubbles(page)).toHaveCount(1);
  await input(page).fill('我的回复');
  await page.locator('#chat header .back').click();await openContact(page,'小冰');
  await expect(page.locator('#chatQuote')).toBeHidden();
  await expect(input(page)).toHaveValue('');
  await page.locator('#chat header .back').click();await openContact(page);
  await expect(page.locator('#chatQuote')).toBeVisible();
  await expect(input(page)).toHaveValue('我的回复');
  await send(page).click();
  await expect(bubbles(page).last()).toHaveText('【引用】你好，先聊一句。\n我的回复');
  await expect(page.locator('#chatQuote')).toBeHidden();
  await bubbles(page).last().click({button:'right'});
  await expect(dialog).toBeHidden();
  await page.reload();await page.evaluate(()=>window.snowfallCommStore.ready);
  await openComm(page);await page.locator('[data-comm-tab="me"]').click();
  await page.locator('#commContent').getByRole('button',{name:'收藏',exact:true}).click();
  const favorites=page.locator('#commFavoritesList .chat-favorite-card');
  await expect(favorites).toHaveCount(1);
  await expect(favorites.first()).toContainText('kk小助手');
  await expect(favorites.first()).toContainText('你好，先聊一句。');
});
test('favorite write failure preserves the original record and does not claim success',async({page})=>{
  await start(page);await openComm(page);await openContact(page);
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='little-phone-communications-v1')throw new DOMException('test quota','QuotaExceededError');
      return original.call(this,key,value);
    };
  });
  await bubbles(page).first().click({button:'right'});
  await page.getByRole('dialog',{name:'角色消息操作'}).getByRole('button',{name:'收藏',exact:true}).click();
  await expect(page.locator('#commDialog')).toBeVisible();
  await expect(page.locator('#chatActionFeedback')).toBeHidden();
  const data=await page.evaluate(async()=>JSON.parse(await window.snowfallCommStore.exportRaw()));
  expect(data.contacts.find(c=>c.id==='kk').chatFavorites).toBeUndefined();
  await expect(bubbles(page)).toHaveCount(1);
});

test('camera and phone album share one saved photo, survive reload and restore, and can resend from the local album',async({page})=>{
 await start(page);await openComm(page);await openContact(page,'小冰');
 const plus=page.getByRole('button',{name:'更多聊天功能'}),panel=page.locator('#chatActions'),dialog=page.locator('#chatPhotoDialog');
 const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.fillStyle='red';x.fillRect(0,0,24,24);return c.toDataURL('image/png').split(',')[1]});
 await plus.click();
 const chooser=page.waitForEvent('filechooser');
 await panel.getByRole('button',{name:'拍照',exact:true}).click();
 const capture=await chooser;
 await expect(page.locator('#chatPhotoFile')).toHaveAttribute('capture','environment');
 await capture.setFiles({name:'camera-fixture',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
 await expect(dialog.locator('#chatPhotoPreview')).toBeVisible();
 await expect(bubbles(page)).toHaveCount(0);
 await dialog.getByRole('button',{name:'发送照片',exact:true}).click();
 await expect(bubbles(page).last().locator('img.chat-message-photo')).toBeVisible();
 const raw=await page.evaluate(()=>window.snowfallCommStore.exportRaw());
 const data=JSON.parse(raw),photo=data.chatAlbum[0];
 expect(data.chatAlbum).toHaveLength(1);
 expect(data.contacts.find(c=>c.id==='beta').messages[0].photoId).toBe(photo.id);
 await page.reload();await page.evaluate(()=>window.snowfallCommStore.ready);
 await openComm(page);await openContact(page,'小冰');
 await expect(bubbles(page).last().locator('img.chat-message-photo')).toHaveAttribute('src',photo.src);
 await plus.click();await panel.getByRole('button',{name:'相册',exact:true}).click();
 await dialog.getByRole('button',{name:'选择照片'}).click();
 await dialog.getByRole('button',{name:'发送照片',exact:true}).click();
 await expect(bubbles(page).locator('img.chat-message-photo')).toHaveCount(2);
 const after=await page.evaluate(async()=>JSON.parse(await window.snowfallCommStore.exportRaw()));
 expect(after.chatAlbum).toHaveLength(1);
 expect(after.contacts.find(c=>c.id==='beta').messages.map(m=>m.photoId)).toEqual([photo.id,photo.id]);
 expect(await page.evaluate(raw=>window.snowfallCommStore.restoreRaw(raw),raw)).toBe(true);
 await page.reload();await page.evaluate(()=>window.snowfallCommStore.ready);
 await page.locator('#home [data-go="app-album"]').click();
 await expect(page.locator('#albumPhotos img')).toHaveCount(1);
 await expect(page.locator('#albumPhotos img')).toHaveAttribute('src',photo.src);
});
test('photo cancel and storage quota failure leave existing chat and album unchanged',async({page})=>{
 await start(page);await openComm(page);await openContact(page);
 const dialog=page.locator('#chatPhotoDialog'),plus=page.getByRole('button',{name:'更多聊天功能'});
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=16;return c.toDataURL('image/png').split(',')[1]});
 async function choose(){
  await plus.click();await page.locator('#chatActions').getByRole('button',{name:'相册',exact:true}).click();
  const chooser=page.waitForEvent('filechooser');await dialog.getByRole('button',{name:'手机相册'}).click();
  await expect(page.locator('#chatPhotoFile')).not.toHaveAttribute('capture','environment');
  await (await chooser).setFiles({name:'phone-fixture',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await expect(dialog.locator('#chatPhotoPreview')).toBeVisible();
 }
 await choose();await dialog.getByRole('button',{name:'取消',exact:true}).click();
 await expect(bubbles(page)).toHaveCount(1);
 await choose();
 await page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='little-phone-communications-v1')throw new DOMException('test quota','QuotaExceededError');return set.call(this,key,value)}});
 await dialog.getByRole('button',{name:'发送照片',exact:true}).click();
 await expect(page.locator('#commDialog')).toBeVisible();
 const after=await page.evaluate(async()=>JSON.parse(await window.snowfallCommStore.exportRaw()));
 expect(after.chatAlbum).toBeUndefined();expect(after.contacts.find(c=>c.id==='kk').messages).toHaveLength(1);
});

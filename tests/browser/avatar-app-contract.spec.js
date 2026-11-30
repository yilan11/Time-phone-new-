const { test, expect } = require('@playwright/test');

// 头像 App：只新增可选字段（contact.nick/bio/auto/status/patSuffix/pendingCouple、message.sys），不改已有字段。
test('avatar app: role profile tags are parsed only when the per-role switch is on, and double-tap pat sends a system line', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof window.snowAvatar === 'object' && typeof commOpenChat === 'function');

  await page.evaluate(() => {
    comm.contacts.push({ id: 'avatar-fixture', name: '林雪', persona: 'test only', avatar: '林', extraField: 'keep-me',
      messages: [{ mine: false, text: '你好', time: 1 }], auto: { name: true, bio: false }, myPatVerb: '捏了捏', myPatSuffix: '的脸', patVerb: '戳了戳' });
    commPersist();
    commOpenChat(comm.contacts.find(c => c.id === 'avatar-fixture'));
    go('chat');
  });

  await page.evaluate(() => message('【拍一拍】\n今天好冷\n【改网名：雪人】\n【改简介：不该生效】', false));
  const after = await page.evaluate(() => {
    const c = comm.contacts.find(x => x.id === 'avatar-fixture');
    return { nick: c.nick, bio: c.bio || '', extra: c.extraField, texts: state.messages.map(m => (m.sys ? '[sys]' : '') + m.text) };
  });
  expect(after.nick).toBe('雪人');
  expect(after.bio).toBe('');
  expect(after.extra).toBe('keep-me');
  expect(after.texts).toContain('今天好冷');
  expect(after.texts.some(t => t.startsWith('[sys]') && t.includes('林雪戳了戳我'))).toBe(true);
  expect(after.texts.some(t => t.includes('【'))).toBe(false);

  await page.locator('#chat .msg-row:not(.mine) .chat-face').last().dblclick();
  await expect.poll(() => page.evaluate(() => state.messages.some(m => m.sys && m.mine && m.text.includes('我捏了捏「林雪」的脸')))).toBe(true);

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('little-phone-communications-v1')).contacts.find(c => c.id === 'avatar-fixture'));
  expect(stored.extraField).toBe('keep-me');
  expect(stored.nick).toBe('雪人');

  await page.evaluate(() => go('app-avatar'));
  await expect(page.locator('#app-avatar .av-card')).not.toHaveCount(0);
  expect(errors).toEqual([]);
});

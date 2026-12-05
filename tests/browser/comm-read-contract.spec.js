const { test, expect } = require('@playwright/test');

test('read-only communications bridge returns immutable contact, message and profile snapshots', async ({ page }) => {
  await page.goto('/index.html');

  const result = await page.evaluate(() => {
    const source = window.comm.contacts[0];
    source.messages = [{ text: 'contract fixture', mine: true, time: 123, privateExtra: 'not exposed' }];
    const snapshot = window.snowfallCommRead.contacts()[0];
    const contacts = window.snowfallCommRead.contacts();
    const profile = window.snowfallCommRead.profile();
    const messages = window.snowfallCommRead.messages(source.id);
    const message = messages[0];

    return {
      apiFrozen: Object.isFrozen(window.snowfallCommRead),
      contactsArrayIsSnapshot: contacts !== window.comm.contacts,
      contactIsSnapshot: snapshot !== source,
      contactFrozen: Object.isFrozen(snapshot),
      profileFrozen: Object.isFrozen(profile),
      messagesArrayFrozen: Object.isFrozen(messages),
      messageIsSnapshot: message !== source.messages[0],
      messageFrozen: Object.isFrozen(message),
      contactFields: Object.keys(snapshot).sort(),
      profileFields: Object.keys(profile).sort(),
      messageFields: Object.keys(message).sort(),
      contactMutationRejected: Reflect.set(snapshot, 'name', '不应写入通讯录'),
      messageMutationRejected: Reflect.set(message, 'text', '不应写入消息'),
      sourceNameUnchanged: source.name !== '不应写入通讯录',
      sourceMessageUnchanged: source.messages[0].text === 'contract fixture',
      unknownContactMessages: window.snowfallCommRead.messages('missing-contact').length
    };
  });

  expect(result).toMatchObject({
    apiFrozen: true,
    contactsArrayIsSnapshot: true,
    contactIsSnapshot: true,
    contactFrozen: true,
    profileFrozen: true,
    messagesArrayFrozen: true,
    messageIsSnapshot: true,
    messageFrozen: true,
    contactFields: ['avatar', 'group', 'id', 'name'],
    profileFields: ['account', 'name', 'status'],
    messageFields: ['mine', 'text', 'time'],
    contactMutationRejected: false,
    messageMutationRejected: false,
    sourceNameUnchanged: true,
    sourceMessageUnchanged: true,
    unknownContactMessages: 0
  });
});

test('memory role list consumes read-only contact snapshots', async ({ page }) => {
  await page.goto('/index.html');
  const contactName = await page.evaluate(() => window.snowfallCommRead.contacts()[0].name);
  await page.evaluate(() => window.snowMemory.open());
  await expect(page.locator('#app-memory.active .mem-role').first()).toContainText(contactName);
});

test('wardrobe uses the read-only profile snapshot when building AI context', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => {
    localStorage.setItem('snowfall-wardrobe-v1', JSON.stringify({
      items: [{ id: 'wardrobe-contract-fixture', owner: 'user', cat: 'global', name: '测试外套', desc: '蓝色外套', parts: { coat: '长款' } }],
      cats: []
    }));
  });
  await page.reload();

  const profileName = await page.evaluate(() => window.snowfallCommRead.profile().name);
  const context = await page.evaluate(() => window.snowWardrobe.inject('kk'));
  expect(context).toContain(profileName + '的衣柜');
  expect(context).toContain('测试外套');
});

test('memory counts without message snapshots and summarizes only the selected history', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('snowfall-memory-v1', JSON.stringify({
      roles: { a: { sumAt: 10, mems: [], events: [], bookmark: {} } }
    }));
  });
  await page.goto('/index.html');
  const result = await page.evaluate(async () => {
    await window.snowfallCommStore.ready;
    const reads = { a: 0, b: 0 };
    const row = (id, text, time) => ({
      text, time,
      get mine() { reads[id]++; return false; }
    });
    window.comm.contacts = [
      { id: 'a', name: 'A', messages: [
        row('a', 'already-counted', 10), row('a', '【演示回复】skip', 12),
        row('a', 'current-row', 11), row('a', 'missing-time', null)
      ] },
      { id: 'b', name: 'B', messages: [row('b', 'other-contact', 20)] }
    ];
    window.snowMemory.open();
    const labels = Array.from(document.querySelectorAll('.mem-count'), node => node.textContent);
    window.snowMemory.open('a');
    const before = { ...reads };
    let prompt;
    window.snowSubApi = () => ({ enabled: true, base: location.origin, key: 'fixture', model: 'fixture' });
    window.fetch = async (_, options) => {
      prompt = JSON.parse(options.body).messages[1].content;
      return Response.json({ choices: [{ message: { content: '{"memories":[]}' } }] });
    };
    await window.snowMemory.summarize('a');
    const progress = document.querySelector('.mem-progress').textContent;
    return { labels, before, reads, prompt, progress };
  });
  expect(result.labels).toEqual(['1/3', '1/1']);
  expect(result.before).toEqual({ a: 0, b: 0 });
  expect(result.reads.a).toBeGreaterThan(0);
  expect(result.reads.b).toBe(0);
  expect(result.prompt).toContain('current-row');
  expect(result.prompt).not.toMatch(/already-counted|other-contact|missing-time|【演示回复】/);
  expect(result.progress).toContain('还没整理 0 层 / 总共 3 层');
});

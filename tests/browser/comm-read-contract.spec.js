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

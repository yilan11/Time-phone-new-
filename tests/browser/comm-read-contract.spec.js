const { test, expect } = require('@playwright/test');

test('read-only communications bridge returns immutable contact and profile snapshots', async ({ page }) => {
  await page.goto('/index.html');

  const result = await page.evaluate(() => {
    const source = window.comm.contacts[0];
    const snapshot = window.snowfallCommRead.contacts()[0];
    const contacts = window.snowfallCommRead.contacts();
    const profile = window.snowfallCommRead.profile();

    return {
      apiFrozen: Object.isFrozen(window.snowfallCommRead),
      contactsArrayIsSnapshot: contacts !== window.comm.contacts,
      contactIsSnapshot: snapshot !== source,
      contactFrozen: Object.isFrozen(snapshot),
      profileFrozen: Object.isFrozen(profile),
      contactFields: Object.keys(snapshot).sort(),
      profileFields: Object.keys(profile).sort(),
      mutationRejected: Reflect.set(snapshot, 'name', '不应写入通讯录'),
      sourceNameUnchanged: source.name !== '不应写入通讯录'
    };
  });

  expect(result).toMatchObject({
    apiFrozen: true,
    contactsArrayIsSnapshot: true,
    contactIsSnapshot: true,
    contactFrozen: true,
    profileFrozen: true,
    contactFields: ['avatar', 'group', 'id', 'name'],
    profileFields: ['account', 'name', 'status'],
    mutationRejected: false,
    sourceNameUnchanged: true
  });
});

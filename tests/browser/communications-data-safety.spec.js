const { test, expect } = require('@playwright/test');
const COMM_KEY = 'little-phone-communications-v1';
async function openBackupView(page) {
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="data"]').click();
  await expect(page.locator('#settings [data-v="data"]')).toBeVisible();
}
async function importBackup(page, backupText, name = 'communications-backup.json') {
  page.on('dialog', dialog => dialog.accept());
  const loaded = page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(backupText) });
  await loaded;
}

test('failed first-run communications migration write leaves the original legacy payload intact', async ({ page }) => {
  const legacy = {
    contacts: [
      {
        id: 'legacy-kk',
        name: '旧版 KK 角色',
        persona: '旧版人设',
        messages: [{ text: '旧版聊天记录', mine: false, time: 111, legacyField: { keep: true } }],
        unread: false
      },
      {
        id: 'legacy-external-role',
        name: '从其他平台导入的角色',
        persona: '外部角色设定',
        messages: [{ text: '不可丢失的旧消息', mine: true, time: 222 }],
        unread: true,
        source: 'external-platform',
        profileId: 'legacy-profile-001',
        commId: 'LEGACY001'
      }
    ],
    profile: {
      name: '旧版用户',
      account: 'legacy-user',
      profileExtension: { preserve: ['all', 'fields'] }
    },
    unknownLegacyRoot: { revision: 1, keep: true }
  };

  await page.addInitScript(({ key, value }) => {
    localStorage.setItem(key, JSON.stringify(value));
    const originalSetItem = Storage.prototype.setItem;
    let failedFirstWrite = false;
    Storage.prototype.setItem = function (name, nextValue) {
      if (name === key && !failedFirstWrite) {
        failedFirstWrite = true;
        throw new DOMException('simulated first-run migration quota failure', 'QuotaExceededError');
      }
      return originalSetItem.call(this, name, nextValue);
    };
  }, { key: COMM_KEY, value: legacy });

  await page.goto('/index.html');
  await page.evaluate(() => window.commPersist());

  const storedAfterFailedMigration = await page.evaluate(key => localStorage.getItem(key), COMM_KEY);
  expect(storedAfterFailedMigration).toBe(JSON.stringify(legacy));
});


test('first-run legacy migration preserves every imported contact, group, profile link and unknown field', async ({ page }) => {
  const legacy = {
    version: 3,
    contacts: [
      {
        id: 'kk',
        name: 'kk小助手',
        persona: 'KK 角色',
        messages: [{ text: 'KK 旧消息', mine: false, time: 10 }],
        unread: false
      },
      {
        id: 'ayao',
        name: '阿遥',
        persona: '旧版默认角色，不应被迁移删除',
        messages: [{ text: '阿遥历史消息', mine: true, time: 20 }],
        unread: true,
        legacyAlias: 'default-character'
      },
      {
        id: 'external-role-01',
        name: '外部导入角色',
        persona: '来自其他聊天平台',
        messages: [{ text: '外部角色历史消息', mine: false, time: 30, raw: { preserve: true } }],
        unread: false,
        profileId: 'profile-external-01',
        commId: 'EXT001',
        sourcePlatform: 'third-party',
        unknownContactField: { keep: ['a', 'b'] }
      },
      {
        id: 'legacy-group-01',
        name: '旧版群聊',
        group: true,
        members: ['阿遥', '外部导入角色'],
        persona: '群聊设定',
        messages: [{ text: '群聊历史消息', mine: false, time: 40, speaker: '阿遥' }],
        unread: true,
        groupExtension: { provider: 'legacy-chat' }
      }
    ],
    profile: {
      name: '旧版用户资料',
      account: 'legacy-account',
      status: '保留状态',
      profileExtension: { keep: true }
    },
    unknownRootField: { preserve: 'legacy-root' }
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: COMM_KEY,
    value: legacy
  });
  await page.reload();

  const migrated = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
  expect(migrated.contacts.map(contact => contact.id)).toEqual([
    'kk', 'ayao', 'external-role-01', 'legacy-group-01'
  ]);
  expect(migrated.kkOnlyMigrated).toBe(true);
  expect(migrated.contacts[1]).toMatchObject({
    id: 'ayao',
    name: '阿遥',
    legacyAlias: 'default-character'
  });
  expect(migrated.contacts[2]).toMatchObject({
    profileId: 'profile-external-01',
    commId: 'EXT001',
    sourcePlatform: 'third-party',
    unknownContactField: { keep: ['a', 'b'] }
  });
  expect(migrated.contacts[2].messages).toEqual(legacy.contacts[2].messages);
  expect(migrated.contacts[3]).toMatchObject(legacy.contacts[3]);
  expect(migrated.profile).toEqual(legacy.profile);
  expect(migrated.unknownRootField).toEqual(legacy.unknownRootField);

  await page.evaluate(() => window.commPersist());
  const afterSave = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
  expect(afterSave.contacts.map(contact => contact.id)).toEqual([
    'kk', 'ayao', 'external-role-01', 'legacy-group-01'
  ]);
  expect(afterSave.contacts[2].messages).toEqual(legacy.contacts[2].messages);
});

test('unreadable communications payload cannot overwrite the separate legacy app snapshot', async ({ page }) => {
  const legacyAppKey = 'little-phone-demo-v1';
  const legacyAppState = {
    messages: [{ text: '必须保留的旧消息', mine: true, time: 777 }],
    posts: [{ id: 'legacy-post', type: '日常', text: '旧动态', likes: 0, liked: false, comments: [] }],
    notices: [{ text: '旧通知', target: 'chat', read: false }]
  };
  const legacyRaw = JSON.stringify(legacyAppState);
  await page.addInitScript(({ appKey, appRaw, commKey }) => {
    localStorage.setItem(appKey, appRaw);
    localStorage.setItem(commKey, JSON.stringify({
      version: 8,
      contacts: [{ id: 'opaque', name: '旧格式角色', messages: 'unreadable' }],
      profile: { name: '旧用户' }
    }));
  }, { appKey: legacyAppKey, appRaw: legacyRaw, commKey: COMM_KEY });

  await page.goto('/index.html');
  expect(await page.evaluate(key => localStorage.getItem(key), legacyAppKey)).toBe(legacyRaw);

  // Exercise a normal navigation path that calls the shared app save() function.
  await page.locator('[data-go="feed"]').first().click();
  expect(await page.evaluate(key => localStorage.getItem(key), legacyAppKey)).toBe(legacyRaw);
});

test('imported malformed communications payload is preserved instead of replaced by startup defaults', async ({ page }) => {
  const malformed = {
    version: 8,
    contacts: [
      {
        id: 'legacy-opaque-role',
        name: '旧格式角色',
        messages: 'legacy-message-container',
        legacyPayload: { keep: ['raw', 'data'] }
      }
    ],
    profile: { name: '旧格式用户', account: 'legacy-account' },
    unknownRootField: { preserve: true }
  };
  const raw = JSON.stringify(malformed);
  const payload = {
    app: '雪落机',
    version: 1,
    includesKeys: true,
    data: { [COMM_KEY]: raw }
  };

  await openBackupView(page);
  await importBackup(page, JSON.stringify(payload), 'malformed-communications.json');

  await expect(page.locator('#commDialogText')).toContainText('无法按当前结构读取');
  const stored = await page.evaluate(key => localStorage.getItem(key), COMM_KEY);
  expect(stored).toBe(raw);
});

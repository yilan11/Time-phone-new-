const { test, expect } = require('@playwright/test');
test('fresh install seeds only the KK helper and does not invent a deleted demo contact', async ({ page }) => {
  await page.goto('/index.html');
  const contacts = await page.evaluate(() => window.comm.contacts.map(contact => ({
    id: contact.id,
    name: contact.name
  })));
  expect(contacts).toEqual([{ id: 'kk', name: 'kk小助手' }]);
});

test('removing the default Ayao contact cleans only its seeded feed posts', async ({ page }) => {
  const snapshot = {
    messages: [{ text: 'KK 对话', mine: false, time: 10 }],
    posts: [
      { id: 'daily', type: '日常', text: '默认阿遥日常动态', likes: 0, liked: false, comments: [] },
      { id: 'story', type: '剧情事件', text: '默认阿遥剧情动态', likes: 0, liked: false, comments: [], choice: null },
      { id: 'user-post-001', type: '日常', text: '需要保留的其他动态', likes: 2, liked: false, comments: ['保留评论'] }
    ],
    notices: [
      { text: '阿遥发来一条消息', target: 'chat', read: false },
      { text: '阿遥发布了一条日常动态', target: 'feed', read: false },
      { text: '其他提醒', target: 'feed', read: false }
    ]
  };
  const communications = {
    contacts: [{ id: 'kk', name: 'kk小助手', persona: 'KK', messages: [], unread: false }],
    profile: { name: '我', account: 'local-user', status: '' },
    kkOnlyMigrated: true
  };
  await page.addInitScript(({ demoKey, snapshot, commKey, comm }) => {
    // addInitScript also runs in same-origin iframes; seed storage only once
    // from the top-level document so child frames cannot restore stale fixtures.
    if (window.top !== window) return;
    localStorage.setItem(demoKey, JSON.stringify(snapshot));
    localStorage.setItem(commKey, JSON.stringify(comm));
  }, {
    demoKey: 'little-phone-demo-v1', snapshot,
    commKey: 'little-phone-communications-v1', comm: communications
  });
  await page.goto('/index.html');
  await expect(page.locator('#posts')).toContainText('需要保留的其他动态');
  await expect(page.locator('#posts')).not.toContainText('默认阿遥日常动态');
  await expect(page.locator('#posts')).not.toContainText('默认阿遥剧情动态');
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), 'little-phone-demo-v1');
  expect(stored.posts.map(post => post.id)).toEqual(['user-post-001']);
  expect(stored.notices.map(notice => notice.text)).toEqual(['其他提醒']);
});

test('legacy demo snapshot migrates its existing Ayao conversation without filtering contacts', async ({ page }) => {
  const legacy = {
    messages: [{ text: '必须保留的旧版阿遥聊天', mine: true, time: 123 }],
    posts: [{ id: 'legacy-post', type: '日常', text: '旧动态', likes: 0, liked: false, comments: [] }],
    notices: [{ text: '旧通知', target: 'chat', read: false }]
  };
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: 'little-phone-demo-v1',
    value: legacy
  });
  await page.goto('/index.html');
  const migrated = await page.evaluate(() => window.comm.contacts.map(contact => ({
    id: contact.id,
    name: contact.name,
    messages: contact.messages
  })));
  expect(migrated.map(contact => contact.id)).toEqual(['kk', 'ayao']);
  expect(migrated[1].messages).toEqual(legacy.messages);
});

const fs = require('node:fs');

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
  await page.locator('#setImport').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(backupText)
  });
  await loaded;
}

test('communications backup round-trips non-KK roles, groups, legacy messages and unknown fields', async ({ page }) => {
  const fixture = {
    version: 7,
    kkOnlyMigrated: true,
    contacts: [
      {
        id: 'kk',
        name: 'kk小助手',
        avatar: 'data:image/png;base64,a2s=',
        persona: 'KK fixture',
        messages: [{ text: 'KK 历史消息', mine: false, time: 1700000000000 }],
        unread: false
      },
      {
        id: 'imported-role-001',
        name: '导入的非 KK 角色',
        persona: '来自其他平台的角色设定',
        avatar: 'data:image/png;base64,YXZhdGFy',
        messages: [
          {
            text: '旧格式消息正文',
            mine: false,
            time: 1600000000000,
            timestamp: 'legacy-time-1600000000',
            role: 'assistant',
            attachments: [{ type: 'image', data: 'legacy-image-payload' }],
            unknownMessageField: { keep: ['message', 'metadata'] }
          },
          {
            text: '玩家的旧消息',
            mine: true,
            time: 1600000001000,
            name: '玩家旧称呼',
            extra: 'preserve-me'
          }
        ],
        unread: true,
        sourcePlatform: 'external-chat',
        profileId: 'legacy-profile-001',
        commId: 'LEGACY001',
        unknownContactField: { nested: { keep: true } }
      },
      {
        id: 'group-import-001',
        name: '跨平台群聊',
        group: true,
        members: ['导入的非 KK 角色', '另一位外部角色'],
        persona: '群聊角色设定',
        messages: [
          { text: '群聊旧记录', mine: false, time: 1500000000000, speaker: '导入的非 KK 角色', raw: { keep: true } }
        ],
        unread: false,
        groupProvider: 'legacy-group-provider'
      },
      {
        id: 'imported-role-002',
        name: '另一位外部角色',
        persona: '第二位外部角色',
        messages: [{ text: '第二位角色的旧记录', mine: true, time: 1500000002000 }],
        unread: false
      }
    ],
    profile: {
      name: '旧版用户资料',
      account: 'legacy-account',
      status: '保留原状态',
      customProfileField: { theme: 'unknown-but-valid' }
    },
    unknownRootField: { source: 'legacy-export', revision: 3 }
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: COMM_KEY,
    value: fixture
  });
  await page.reload();
  await openBackupView(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backupText = fs.readFileSync(await download.path(), 'utf8');
  const backup = JSON.parse(backupText);
  expect(backup.data[COMM_KEY]).toBeTruthy();

  const exported = JSON.parse(backup.data[COMM_KEY]);
  expect(exported.contacts.map(contact => contact.id)).toEqual([
    'kk', 'imported-role-001', 'group-import-001', 'imported-role-002'
  ]);
  expect(exported.contacts[1].messages[0].unknownMessageField).toEqual({ keep: ['message', 'metadata'] });
  expect(exported.contacts[1].unknownContactField).toEqual({ nested: { keep: true } });
  expect(exported.contacts[1]).toMatchObject({ profileId: 'legacy-profile-001', commId: 'LEGACY001' });
  expect(exported.contacts[2]).toMatchObject({
    group: true,
    members: ['导入的非 KK 角色', '另一位外部角色'],
    groupProvider: 'legacy-group-provider'
  });
  expect(exported.unknownRootField).toEqual(fixture.unknownRootField);
  expect(exported.profile.customProfileField).toEqual(fixture.profile.customProfileField);

  await page.evaluate(key => localStorage.removeItem(key), COMM_KEY);
  await importBackup(page, backupText);
  await page.reload();

  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
  expect(restored.contacts.map(contact => contact.id)).toEqual([
    'kk', 'imported-role-001', 'group-import-001', 'imported-role-002'
  ]);
  expect(restored.contacts[1].messages).toEqual(fixture.contacts[1].messages);
  expect(restored.contacts[1].unknownContactField).toEqual(fixture.contacts[1].unknownContactField);
  expect(restored.contacts[1]).toMatchObject({ profileId: 'legacy-profile-001', commId: 'LEGACY001' });
  expect(restored.contacts[2]).toMatchObject(fixture.contacts[2]);
  expect(restored.profile.customProfileField).toEqual(fixture.profile.customProfileField);
  expect(restored.unknownRootField).toEqual(fixture.unknownRootField);
});

test('failed communications restore compensates the earlier communications write', async ({ page }) => {
  const previous = {
    kkOnlyMigrated: true,
    contacts: [
      { id: 'kk', name: 'kk小助手', avatar: 'data:image/png;base64,a2s=', messages: [], unread: false },
      {
        id: 'previous-non-kk',
        name: '原有非 KK 角色',
        persona: '原有人设',
        messages: [{ text: '原有聊天记录', mine: false, time: 123, oldField: 'keep' }],
        unread: false,
        preservedUnknown: { value: 1 }
      }
    ],
    profile: { name: '原有用户', account: 'old-account', custom: 'keep' },
    unknownRootField: 'previous-root'
  };
  const incoming = {
    ...previous,
    contacts: [
      previous.contacts[0],
      {
        id: 'incoming-non-kk',
        name: '导入的新角色',
        persona: '新角色',
        messages: [{ text: '不应落盘的新消息', mine: true, time: 456 }],
        unread: false
      }
    ],
    unknownRootField: 'incoming-root'
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: COMM_KEY,
    value: previous
  });
  await page.reload();
  await openBackupView(page);

  await page.evaluate(failingKey => {
    const original = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (key, value) {
      if (key === failingKey && !failed) {
        failed = true;
        throw new DOMException('simulated communications restore failure', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  }, 'snowfall-memory-v1');

  const payload = {
    app: '雪落机',
    version: 1,
    includesKeys: true,
    data: {
      [COMM_KEY]: JSON.stringify(incoming),
      'snowfall-memory-v1': JSON.stringify({ roles: { imported: [{ id: 'new', text: 'new' }] } })
    }
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'communications-partial-failure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect(page.locator('#setDataStatus')).toContainText('导入失败');
  const afterFailure = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
  // ADR-0005: localStorage now holds a light snapshot marker; the data itself must be the previous data.
  delete afterFailure.lightSnapshot;
  expect(afterFailure).toEqual(previous);
});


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

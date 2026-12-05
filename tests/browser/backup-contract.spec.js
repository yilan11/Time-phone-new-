const { test, expect } = require('@playwright/test');

const API_KEY = 'little-phone-api-v1';
const WORLD_KEY = 'snowfall-worldbook-v1';
const MCP_KEY = 'snowfall-mcp-v1';
const CALENDAR_KEY = 'schedule.calendar.v1';
const CALENDAR_PREFS_KEY = 'schedule.calendar.preferences.v1';
const CALENDAR_REMINDER_KEY = 'schedule.reminded.date';

async function openBackupView(page) {
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="data"]').click();
  await expect(page.locator('#settings [data-v="data"]')).toBeVisible();
}

test('backup export excludes secrets by default while retaining ordinary domain data', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(({ apiKey, worldKey, mcpKey }) => {
    localStorage.setItem(apiKey, JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'fixture-model', key: 'fixture-secret', remember: true }));
    localStorage.setItem(worldKey, JSON.stringify({ books: [{ id: 'fixture', name: '保留的世界书' }] }));
    localStorage.setItem(mcpKey, JSON.stringify({ servers: [{ id: 'fixture', name: 'Fixture', token: 'fixture-token', url: 'https://example.invalid/mcp?token=fixture-url-secret' }] }));
    localStorage.setItem('schedule.calendar.v1', JSON.stringify([{ id: 'event-1', date: '2026-12-01', title: '备份日程', note: '' }]));
    localStorage.setItem('schedule.calendar.preferences.v1', JSON.stringify({ caption: '日历', manualDate: null, decorations: {} }));
    localStorage.setItem('schedule.reminded.date', '2026-12-01');
  }, { apiKey: API_KEY, worldKey: WORLD_KEY, mcpKey: MCP_KEY });
  await page.reload();

  await openBackupView(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backup = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));

  expect(backup).toMatchObject({ app: '雪落机', version: 1, includesKeys: false });
  expect(JSON.parse(backup.data[API_KEY])).toMatchObject({ enabled: true, key: '', remember: false });
  expect(JSON.parse(backup.data[WORLD_KEY]).books[0].name).toBe('保留的世界书');
  const mcp = JSON.parse(backup.data[MCP_KEY]);
  expect(mcp.servers[0].token).toBe('');
  expect(mcp.servers[0].url).not.toContain('fixture-url-secret');
  expect(JSON.parse(backup.data[CALENDAR_KEY])[0].title).toBe('备份日程');
  expect(JSON.parse(backup.data[CALENDAR_PREFS_KEY]).caption).toBe('日历');
  expect(backup.data[CALENDAR_REMINDER_KEY]).toBe('2026-12-01');
});

test('import without keys preserves matching secrets already stored on this device', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'fixture-model', key: 'local-device-secret', remember: true }));
  }, API_KEY);
  await page.reload();
  await openBackupView(page);

  const payload = {
    app: '雪落机',
    version: 1,
    exportedAt: '2026-11-30T00:00:00.000Z',
    includesKeys: false,
    data: {
      [API_KEY]: JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'imported-model', key: '', remember: false }),
      [WORLD_KEY]: JSON.stringify({ books: [{ id: 'imported', name: '导入的世界书' }] }),
      [CALENDAR_KEY]: JSON.stringify([{ id: 'event-1', date: '2026-12-01', title: '导入日程', note: '' }]),
      [CALENDAR_PREFS_KEY]: JSON.stringify({ caption: '导入日历', manualDate: null, decorations: {} }),
      [CALENDAR_REMINDER_KEY]: '2026-12-01',
      unrelated: JSON.stringify({ shouldNotImport: true })
    }
  };
  page.on('dialog', dialog => dialog.accept());
  const loaded = page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });
  await loaded;

  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), API_KEY);
  expect(restored).toMatchObject({ model: 'imported-model', key: 'local-device-secret', remember: true });
  expect(await page.evaluate(key => localStorage.getItem(key), WORLD_KEY)).toContain('导入的世界书');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key))[0].title, CALENDAR_KEY)).toBe('导入日程');
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).caption, CALENDAR_PREFS_KEY)).toBe('导入日历');
  expect(await page.evaluate(key => localStorage.getItem(key), CALENDAR_REMINDER_KEY)).toBe('2026-12-01');
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBeNull();
});

test('invalid top-level backup is rejected without overwriting existing data', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ books: [{ id: 'existing', name: '原有数据' }] })), WORLD_KEY);
  await page.reload();
  await openBackupView(page);

  await page.locator('#setImport').setInputFiles({
    name: 'not-a-phone-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'other-app', data: { [WORLD_KEY]: JSON.stringify({ books: [] }) } }))
  });

  await expect(page.locator('#setDataStatus')).toContainText('导入失败');
  const preserved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), WORLD_KEY);
  expect(preserved.books[0].name).toBe('原有数据');
});


test('domain-invalid JSON backup is rejected before writing any valid earlier item', async ({ page }) => {
  await page.goto('/index.html');
  const oldApi = { enabled: true, base: 'https://api.example.invalid/v1', model: 'old-model', key: 'old-secret', remember: true };
  await page.evaluate(({ apiKey, worldKey, api }) => {
    localStorage.setItem(apiKey, JSON.stringify(api));
    localStorage.setItem(worldKey, JSON.stringify({ books: [{ id: 'old', name: '原有世界书' }] }));
  }, { apiKey: API_KEY, worldKey: WORLD_KEY, api: oldApi });
  await page.reload();
  await openBackupView(page);

  let dialogCount = 0;
  page.on('dialog', async dialog => { dialogCount++; await dialog.accept(); });
  const payload = {
    app: '雪落机', version: 1, includesKeys: true,
    data: {
      [API_KEY]: JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'new-model', key: 'new-secret', remember: true }),
      [WORLD_KEY]: JSON.stringify({ books: 'not-an-array' })
    }
  };
  await page.locator('#setImport').setInputFiles({
    name: 'invalid-domain-schema.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
  expect(dialogCount).toBe(0);
  const state = await page.evaluate(({ apiKey, worldKey }) => ({
    api: JSON.parse(localStorage.getItem(apiKey)),
    world: JSON.parse(localStorage.getItem(worldKey))
  }), { apiKey: API_KEY, worldKey: WORLD_KEY });
  expect(state.api).toEqual(oldApi);
  expect(state.world.books[0].name).toBe('原有世界书');
});

test('out-of-bounds desktop layout backup is rejected during preflight', async ({ page }) => {
  await page.goto('/index.html');
  await page.reload();
  await openBackupView(page);
  let dialogCount = 0;
  page.on('dialog', async dialog => { dialogCount++; await dialog.accept(); });
  const payload = {
    app: '雪落机', version: 1, includesKeys: true,
    data: {
      [API_KEY]: JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'new-model', key: 'new-secret', remember: true }),
      'snowfall-desktop-layout-v4': JSON.stringify({
        version: 4, pages: 1, current: 0, items: {},
        widgets: { 'widget:bad': { typeId: 'text', page: 0, x: 0, y: 0, w: 99, h: 1, removed: false } }
      })
    }
  };
  await page.locator('#setImport').setInputFiles({
    name: 'invalid-desktop-layout.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
  expect(dialogCount).toBe(0);
  expect(await page.evaluate(key => localStorage.getItem(key), API_KEY)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('snowfall-desktop-layout-v4'))).toBeNull();
});

test('malformed calendar backup records are rejected before any other key is written', async ({ page }) => {
  await page.goto('/index.html');
  const oldEvent = [{ id: 'old-event', date: '2026-12-01', title: '原有日程' }];
  await page.evaluate(({ calendarKey, oldEvent }) => localStorage.setItem(calendarKey, JSON.stringify(oldEvent)), {
    calendarKey: CALENDAR_KEY, oldEvent
  });
  await page.reload();
  await openBackupView(page);
  let dialogCount = 0;
  page.on('dialog', async dialog => { dialogCount++; await dialog.accept(); });
  const payload = {
    app: '雪落机', version: 1, includesKeys: true,
    data: {
      [API_KEY]: JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'new-model', key: 'new-secret', remember: true }),
      [CALENDAR_KEY]: JSON.stringify([{ id: 'bad-event', date: 'not-a-date', title: 7 }])
    }
  };
  await page.locator('#setImport').setInputFiles({
    name: 'invalid-calendar-record.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
  expect(dialogCount).toBe(0);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key))[0].title, CALENDAR_KEY)).toBe('原有日程');
  expect(await page.evaluate(key => localStorage.getItem(key), API_KEY)).toBeNull();
});

test('invalid standalone widget records are rejected during backup preflight', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => localStorage.setItem('pwImg1', 'data:image/png;base64,not-valid!'));
  await page.reload();
  await openBackupView(page);

  let dialogCount = 0;
  page.on('dialog', async dialog => { dialogCount++; await dialog.accept(); });
  const payload = {
    app: '雪落机', version: 1, includesKeys: true,
    data: {
      pwImg1: 'data:image/png;base64,not-valid!',
      'snowfall-worldbook-v1': JSON.stringify({ books: [] })
    }
  };
  await page.locator('#setImport').setInputFiles({
    name: 'invalid-widget-record.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
  expect(dialogCount).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('pwImg1'))).toBe('data:image/png;base64,not-valid!');
});

test('failed multi-key restore rolls back earlier writes instead of leaving a mixed backup state', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(({ worldKey, memoryKey }) => {
    localStorage.setItem(worldKey, JSON.stringify({ books: [{ id: 'old-world', name: '旧世界书' }] }));
    localStorage.setItem(memoryKey, JSON.stringify({ roles: { old: { core: '旧记忆', mems: [], bookmark: { text: '', at: 0 }, events: [], sumAt: 0 } }, settings: { auto: true, every: 20 } }));
  }, { worldKey: WORLD_KEY, memoryKey: 'snowfall-memory-v1' });
  await page.reload();
  await openBackupView(page);

  await page.evaluate(memoryKey => {
    const original = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (key, value) {
      if (key === memoryKey && !failed) {
        failed = true;
        throw new DOMException('simulated quota failure', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  }, 'snowfall-memory-v1');

  const payload = {
    app: '雪落机',
    version: 1,
    includesKeys: true,
    data: {
      [WORLD_KEY]: JSON.stringify({ books: [{ id: 'new-world', name: '新世界书' }] }),
      'snowfall-memory-v1': JSON.stringify({ roles: { fresh: { core: '新记忆', mems: [], bookmark: { text: '', at: 0 }, events: [], sumAt: 0 } }, settings: { auto: true, every: 20 } })
    }
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'partial-failure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect(page.locator('#setDataStatus')).toContainText('导入失败');
  const state = await page.evaluate(({ worldKey, memoryKey }) => ({
    world: JSON.parse(localStorage.getItem(worldKey)),
    memory: JSON.parse(localStorage.getItem(memoryKey))
  }), { worldKey: WORLD_KEY, memoryKey: 'snowfall-memory-v1' });
  expect(state.world.books[0].name).toBe('旧世界书');
  expect(state.memory.roles.old.core).toBe('旧记忆');
});


test('restore reports exact keys when a rollback write also fails', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(({ worldKey, memoryKey }) => {
    localStorage.setItem(worldKey, JSON.stringify({ books: [{ id: 'old-world', name: '旧世界书' }] }));
    localStorage.setItem(memoryKey, JSON.stringify({ roles: { old: { core: '旧记忆', mems: [], bookmark: { text: '', at: 0 }, events: [], sumAt: 0 } }, settings: { auto: true, every: 20 } }));
  }, { worldKey: WORLD_KEY, memoryKey: 'snowfall-memory-v1' });
  await page.reload();
  await openBackupView(page);

  await page.evaluate(({ worldKey, memoryKey }) => {
    const original = Storage.prototype.setItem;
    let memoryFailed = false;
    let worldWrites = 0;
    Storage.prototype.setItem = function (key, value) {
      if (key === worldKey) {
        worldWrites += 1;
        if (worldWrites === 2) throw new DOMException('simulated rollback failure', 'QuotaExceededError');
      }
      if (key === memoryKey && !memoryFailed) {
        memoryFailed = true;
        throw new DOMException('simulated import failure', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  }, { worldKey: WORLD_KEY, memoryKey: 'snowfall-memory-v1' });

  const payload = {
    app: '雪落机',
    version: 1,
    includesKeys: true,
    data: {
      [WORLD_KEY]: JSON.stringify({ books: [{ id: 'new-world', name: '新世界书' }] }),
      'snowfall-memory-v1': JSON.stringify({ roles: { fresh: { core: '新记忆', mems: [], bookmark: { text: '', at: 0 }, events: [], sumAt: 0 } }, settings: { auto: true, every: 20 } })
    }
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'rollback-failure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect(page.locator('#setDataStatus')).toContainText('自动恢复时以下项目失败');
  await expect(page.locator('#setDataStatus')).toContainText(WORLD_KEY);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), WORLD_KEY);
  expect(stored.books[0].name).toBe('新世界书');
});


test('backup round-trips standalone widgets, theater materials, and calendar photo Blob bytes', async ({ page }) => {
  await page.goto('/index.html');
  const originalBytes = [0, 1, 2, 127, 128, 200, 255];
  await page.evaluate(async bytes => {
    localStorage.setItem('pwImg1', 'data:image/png;base64,AQIDBA==');
    localStorage.setItem('plTxt', '独立小组件文字');
    localStorage.setItem('dcImg2', 'data:image/webp;base64,AQIDBA==');
    localStorage.setItem('ntText', '便签内容');
    localStorage.setItem('nwContent', '周计划内容');
    localStorage.setItem('wkDone-2026-11-30', '0100000');
    localStorage.setItem('rain_theater_studio_v1', JSON.stringify({
      files: [{ id: 'material-1', name: '剧场素材', content: '完整素材内容', unknownField: { keep: true } }],
      history: [{ id: 'history-1', content: '生成记录' }]
    }));
    localStorage.setItem('theater_theme', JSON.stringify('dark'));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').put(new Blob([new Uint8Array(bytes)], { type: 'image/webp' }), 'background');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, originalBytes);
  await openBackupView(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backupText = require('node:fs').readFileSync(await download.path(), 'utf8');
  const backup = JSON.parse(backupText);
  for (const key of ['pwImg1', 'plTxt', 'dcImg2', 'ntText', 'nwContent', 'wkDone-2026-11-30', 'rain_theater_studio_v1', 'theater_theme']) {
    expect(backup.data[key], key).toBeTruthy();
  }
  expect(backup.data.rain_theater_studio_v1).toContain('unknownField');
  expect(backup.calendarPhoto.dataUrl).toMatch(/^data:image\/webp;base64,/);

  await page.evaluate(async () => {
    for (const key of ['pwImg1', 'plTxt', 'dcImg2', 'ntText', 'nwContent', 'wkDone-2026-11-30', 'rain_theater_studio_v1', 'theater_theme']) localStorage.removeItem(key);
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').delete('background');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  page.on('dialog', dialog => dialog.accept());
  const loaded = page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({
    name: 'full-backup.json', mimeType: 'application/json', buffer: Buffer.from(backupText)
  });
  await loaded;
  const restored = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const blob = await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readonly');
      const request = tx.objectStore('images').get('background');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return {
      widget: localStorage.getItem('pwImg1'),
      theater: JSON.parse(localStorage.getItem('rain_theater_studio_v1')),
      theme: JSON.parse(localStorage.getItem('theater_theme')),
      photoType: blob && blob.type,
      photoBytes: blob ? Array.from(new Uint8Array(await blob.arrayBuffer())) : null
    };
  });
  expect(restored.widget).toBe('data:image/png;base64,AQIDBA==');
  expect(restored.theater.files[0].unknownField).toEqual({ keep: true });
  expect(restored.theme).toBe('dark');
  expect(restored.photoType).toBe('image/webp');
  expect(restored.photoBytes).toEqual(originalBytes);
});

test('unsupported or malformed backup versions are rejected before any write', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => localStorage.setItem('snowfall-worldbook-v1', JSON.stringify({ books: [{ name: '原有数据' }] })));
  await page.reload();
  await openBackupView(page);
  const payloads = [
    { app: '雪落机', version: 99, data: { 'snowfall-worldbook-v1': JSON.stringify({ books: [] }) } },
    { app: '雪落机', version: 1, data: { 'snowfall-worldbook-v1': JSON.stringify({ books: [] }) }, calendarPhoto: { dataUrl: 'not-a-data-url' } }
  ];
  for (const payload of payloads) {
    await page.locator('#setImport').setInputFiles({
      name: 'invalid-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
    });
    await expect(page.locator('#setDataStatus')).toContainText('导入失败');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('snowfall-worldbook-v1')).books[0].name)).toBe('原有数据');
  }
});


test('failed IndexedDB photo restore rolls back local data and preserves the previous Blob', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(async () => {
    localStorage.setItem('snowfall-worldbook-v1', JSON.stringify({ books: [{ id: 'old', name: '原有世界书' }] }));
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').put(new Blob([new Uint8Array([9, 8, 7])], { type: 'image/webp' }), 'background');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  await openBackupView(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    let failed = false;
    IDBObjectStore.prototype.put = function (...args) {
      if (!failed) {
        failed = true;
        throw new DOMException('simulated IndexedDB write failure', 'QuotaExceededError');
      }
      return original.apply(this, args);
    };
  });
  const payload = {
    app: '雪落机', version: 1, includesKeys: true,
    data: { 'snowfall-worldbook-v1': JSON.stringify({ books: [{ id: 'new', name: '不应覆盖' }] }) },
    calendarPhoto: { type: 'image/webp', dataUrl: 'data:image/webp;base64,AQIDBA==' }
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'photo-write-failure.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('导入失败');
  const state = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const blob = await new Promise((resolve, reject) => {
      const request = db.transaction('images', 'readonly').objectStore('images').get('background');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return {
      world: JSON.parse(localStorage.getItem('snowfall-worldbook-v1')).books[0].name,
      photoBytes: Array.from(new Uint8Array(await blob.arrayBuffer()))
    };
  });
  expect(state.world).toBe('原有世界书');
  expect(state.photoBytes).toEqual([9, 8, 7]);
});

test('failed backup import restores API config through its owner, including live form state', async ({ page }) => {
  await page.goto('/index.html');
  const originalApi = { enabled: true, base: 'https://api.example.invalid/v1', model: 'before-import', key: 'local-secret', remember: true };
  await page.evaluate(({ apiKey, value }) => localStorage.setItem(apiKey, JSON.stringify(value)), { apiKey: API_KEY, value: originalApi });
  await page.reload();
  await openBackupView(page);
  await page.evaluate(worldKey => {
    const original = Storage.prototype.setItem;
    let failed = false;
    Storage.prototype.setItem = function (key, value) {
      if (key === worldKey && !failed) {
        failed = true;
        throw new DOMException('simulated quota failure', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  }, WORLD_KEY);
  const payload = {
    app: '雪落机', version: 1, includesKeys: true,
    data: {
      [API_KEY]: JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'after-import', key: 'import-secret', remember: true }),
      [WORLD_KEY]: JSON.stringify({ books: [{ id: 'new', name: '不应保留' }] })
    }
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'api-rollback.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(payload))
  });
  await expect(page.locator('#setDataStatus')).toContainText('导入失败');
  const restored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), API_KEY);
  expect(restored).toEqual(originalApi);
  await expect(page.locator('#apiModel')).toHaveValue('before-import');
  await expect(page.locator('#apiKey')).toHaveValue('local-secret');
  await expect(page.locator('#rememberKey')).toBeChecked();
});


test('backup export refuses an unreadable calendar photo Blob instead of creating an incomplete backup', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').put('not-a-Blob', 'background');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await openBackupView(page);
  let downloaded = false;
  page.on('download', () => { downloaded = true; });
  await page.locator('#setExport').click();
  await expect(page.locator('#setDataStatus')).toContainText('日历背景图片数据无法识别');
  expect(downloaded).toBe(false);
  const raw = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('images', 'readonly');
      const get = tx.objectStore('images').get('background');
      get.onsuccess = () => { resolve(get.result); db.close(); };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  }));
  expect(raw).toBe('not-a-Blob');
});


test('keyless export refuses to leak an unparseable secret record but explicit key export preserves it', async ({ page }) => {
  const damaged = '{"enabled":true,"key":"cannot-redact-this-secret';
  await page.addInitScript(value => localStorage.setItem('little-phone-api-v1', value), damaged);
  await openBackupView(page);

  let downloaded = false;
  page.on('download', () => { downloaded = true; });
  await page.locator('#setExport').click();
  await expect(page.locator('#setDataStatus')).toContainText('无法解析的密钥数据');
  expect(downloaded).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('little-phone-api-v1'))).toBe(damaged);

  await page.locator('#setIncKeys').check();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#setExport').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('雪落机备份');
  expect(await page.evaluate(() => localStorage.getItem('little-phone-api-v1'))).toBe(damaged);
});

test('calendar owner-valid early dates and Unicode preferences survive backup restore unchanged',async({page})=>{
 await openBackupView(page);
 const events=[{id:'early',date:'0099-12-31',title:'旧日期',note:null,createdAt:1,future:{keep:true}}];
 const prefs={version:1,caption:'雪😀'.repeat(60),manualDate:'0001-01-01',decorations:{'0001-01-01':{color:'#abcdef',emoji:'雪',future:'keep'}},future:{nested:[1]}};
 const data={[CALENDAR_KEY]:JSON.stringify(events),[CALENDAR_PREFS_KEY]:JSON.stringify(prefs),[CALENDAR_REMINDER_KEY]:'0099-12-31'};
 const payload={app:'雪落机',version:1,includesKeys:false,data};
 page.on('dialog',dialog=>dialog.accept());
 const loaded=page.waitForEvent('load');
 await page.locator('#setImport').setInputFiles({name:'calendar.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
 await loaded;
 expect(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(data))).toEqual(data);
 for(const url of ['/calendar.html','/calendar-snow.html']){
   await page.goto(url);
   await expect(page.locator('html')).toHaveAttribute('data-calendar-ready','true');
   await expect(page.locator('#calendarStorageWarning')).toHaveCount(0);
   expect(await page.evaluate(({eventKey,prefKey})=>{
     const c=window.snowfallCalendarRecord;
     return {frozen:Object.isFrozen(c),events:c.validEvents(JSON.parse(localStorage.getItem(eventKey))),prefs:c.validPrefs(JSON.parse(localStorage.getItem(prefKey)))};
   },{eventKey:CALENDAR_KEY,prefKey:CALENDAR_PREFS_KEY})).toEqual({frozen:true,events:true,prefs:true});
   expect(await page.evaluate(k=>localStorage.getItem(k),CALENDAR_PREFS_KEY)).toBe(data[CALENDAR_PREFS_KEY]);
 }
});

for(const [label,key,value] of [
 ['empty id',CALENDAR_KEY,[{id:'',date:'2024-02-29',title:'bad'}]],
 ['invalid createdAt',CALENDAR_KEY,[{id:'id',date:'2024-02-29',title:'bad',createdAt:'yesterday'}]],
 ['coercible color',CALENDAR_PREFS_KEY,{decorations:{'2024-02-29':{color:['#abcdef']}}}],
 ['invalid leap day',CALENDAR_KEY,[{id:'id',date:'2025-02-29',title:'bad'}]]
]){
 test('backup preflight rejects calendar owner-invalid '+label,async({page})=>{
   await openBackupView(page);
   const old=JSON.stringify([{id:'old',date:'2024-02-29',title:'keep'}]);
   await page.evaluate(({old,key})=>localStorage.setItem(key,old),{old,key:CALENDAR_KEY});
   let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.dismiss()});
   const payload={app:'雪落机',version:1,includesKeys:true,data:{[API_KEY]:JSON.stringify({enabled:true,base:'https://example.invalid',model:'fixture',key:'fixture',remember:true}),[key]:JSON.stringify(value)}};
   await page.locator('#setImport').setInputFiles({name:'bad-calendar.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
   await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
   expect(dialogs).toBe(0);
   expect(await page.evaluate(k=>localStorage.getItem(k),CALENDAR_KEY)).toBe(old);
   expect(await page.evaluate(k=>localStorage.getItem(k),API_KEY)).toBeNull();
 });
}

test('backup export rejects stored falsy invalid calendar photo records instead of treating them as absent',async({page})=>{
 await openBackupView(page);
 let downloaded=false;page.on('download',()=>{downloaded=true});
 for(const raw of [false,0,'',null,undefined]){
   await page.evaluate(async raw=>{
     const db=await new Promise((ok,no)=>{const r=indexedDB.open('snowfall-calendar-photo-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
     try{await new Promise((ok,no)=>{const tx=db.transaction('images','readwrite');tx.objectStore('images').put(raw,'background');tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})}finally{db.close()}
     document.getElementById('setDataStatus').textContent='';
   },raw);
   await page.locator('#setExport').click();
   await expect(page.locator('#setDataStatus')).toContainText('日历背景图片数据无法识别');
   const snapshot=await page.evaluate(()=>window.snowfallCalendarPhotoStore.readRaw());
   expect(snapshot.present).toBe(true);
   expect(snapshot.value).toEqual(raw);
   expect(downloaded).toBe(false);
 }
});

test('failed photo restore preserves an existing damaged falsy raw record during compensation',async({page})=>{
 await openBackupView(page);
 await page.evaluate(async()=>{
   const db=await new Promise((ok,no)=>{const r=indexedDB.open('snowfall-calendar-photo-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
   try{await new Promise((ok,no)=>{const tx=db.transaction('images','readwrite');tx.objectStore('images').put(false,'background');tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})}finally{db.close()}
   const put=IDBObjectStore.prototype.put;
   let failed=false;
   IDBObjectStore.prototype.put=function(...args){
     if(!failed&&this.name==='images'&&this.transaction.db.name==='snowfall-calendar-photo-v1'){failed=true;throw new DOMException('fixture write failure','QuotaExceededError')}
     return put.apply(this,args);
   };
 });
 const payload={app:'雪落机',version:1,includesKeys:false,data:{},calendarPhoto:{type:'image/webp',dataUrl:'data:image/webp;base64,AQIDBA=='}};
 page.on('dialog',d=>d.accept());
 await page.locator('#setImport').setInputFiles({name:'photo-rollback.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
 await expect(page.locator('#setDataStatus')).toContainText('已恢复导入前的数据');
 expect(await page.evaluate(()=>window.snowfallCalendarPhotoStore.readRaw())).toEqual({present:true,value:false});
});

test('photo rollback snapshot distinguishes missing key from stored undefined',async({page})=>{
 await openBackupView(page);
 const states=await page.evaluate(async()=>{
   const owner=window.snowfallCalendarPhotoStore;
   await owner.clear();
   const absent=await owner.readRaw();
   await owner.restoreRawForRollback({present:true,value:undefined});
   const damaged=await owner.readRaw();
   await owner.save(new Blob([new Uint8Array([1])],{type:'image/webp'}));
   await owner.restoreRawForRollback(damaged);
   const restored=await owner.readRaw();
   await owner.restoreRawForRollback(absent);
   return {absent:absent.present,damaged:damaged.present,restored:restored.present,undefinedValue:restored.value===undefined,cleared:(await owner.readRaw()).present===false};
 });
 expect(states).toEqual({absent:false,damaged:true,restored:true,undefinedValue:true,cleared:true});
});

const APPEARANCE_KEY='little-phone-beauty-v1';
for(const [label,value] of [
  ['disallowed global CSS',{css:'background-image: url(https://example.invalid/x);'}],
  ['SVG wallpaper',{bg:'custom',wallpaper:'data:image/svg+xml;base64,PHN2Zy8+'}],
  ['invalid app ID',{apps:{'bad/id':{}}}],
  ['empty custom shape',{apps:{clock:{shape:'custom',shapeCSS:''}}}],
  ['oversized icon',{apps:{clock:{image:'data:image/png;base64,'+'A'.repeat(115001)}}}]
]){
  test('backup preflight rejects theme owner-invalid '+label,async({page})=>{
    await page.goto('/index.html');
    const oldTheme=JSON.stringify({title:'原有主题',future:{keep:true}});
    const oldWorld=JSON.stringify({books:[{id:'old',name:'原有世界书'}]});
    await page.evaluate(({themeKey,worldKey,oldTheme,oldWorld})=>{localStorage.setItem(themeKey,oldTheme);localStorage.setItem(worldKey,oldWorld)},{themeKey:APPEARANCE_KEY,worldKey:WORLD_KEY,oldTheme,oldWorld});
    await openBackupView(page);
    expect(await page.evaluate(v=>window.snowfallTheme.validRecord(v),value)).toBe(false);
    let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.accept()});
    const payload={app:'雪落机',version:1,includesKeys:true,data:{[WORLD_KEY]:JSON.stringify({books:[]}),[APPEARANCE_KEY]:JSON.stringify(value)}};
    await page.locator('#setImport').setInputFiles({name:'invalid-theme-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
    await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
    await expect(page.locator('#setDataStatus')).toContainText(APPEARANCE_KEY);
    expect(dialogs).toBe(0);
    expect(await page.evaluate(({themeKey,worldKey})=>[localStorage.getItem(themeKey),localStorage.getItem(worldKey)],{themeKey:APPEARANCE_KEY,worldKey:WORLD_KEY})).toEqual([oldTheme,oldWorld]);
  });
}
test('theme owner-valid raw legacy and unknown fields survive settings restore unchanged',async({page})=>{
  await openBackupView(page);
  const raw='{ "title": "兼容主题", "css": "--theme-accent: #123456;", "apps": {"clock":{"shape":"default","future":[1,true]}}, "future":{"nested":[null,2]} }';
  expect(await page.evaluate(raw=>window.snowfallTheme.validRecord(JSON.parse(raw)),raw)).toBe(true);
  page.on('dialog',d=>d.accept());
  const loaded=page.waitForEvent('load');
  const payload={app:'雪落机',version:1,includesKeys:true,data:{[APPEARANCE_KEY]:raw}};
  await page.locator('#setImport').setInputFiles({name:'valid-theme-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await loaded;
  expect(await page.evaluate(key=>localStorage.getItem(key),APPEARANCE_KEY)).toBe(raw);
  await expect(page.locator('#themeStorageWarning')).toHaveCount(0);
  expect(await page.evaluate(()=>window.snowfallTheme.getQuote().title)).toBe('兼容主题');
});
test('theme backup preflight fails closed if canonical owner is unavailable',async({page})=>{
  await openBackupView(page);
  await page.evaluate(()=>{delete window.snowfallTheme});
  let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.accept()});
  const before=await page.evaluate(key=>localStorage.getItem(key),APPEARANCE_KEY);
  const payload={app:'雪落机',version:1,includesKeys:true,data:{[APPEARANCE_KEY]:JSON.stringify({title:'不应写入'})}};
  await page.locator('#setImport').setInputFiles({name:'missing-theme-owner.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
  expect(dialogs).toBe(0);
  expect(await page.evaluate(key=>localStorage.getItem(key),APPEARANCE_KEY)).toBe(before);
});

const PARTS_KEYS={desk:'snowfall-desktop-parts-v1',comm:'snowfall-comm-parts-v1',enc:'snowfall-encounter-parts-v1',sets:'snowfall-theme-sets-v1'};
for(const [label,key,value] of [
  ['disallowed section CSS',PARTS_KEYS.desk,{status:'position: fixed;'}],
  ['SVG section background',PARTS_KEYS.comm,{bgImage:'data:image/svg+xml;base64,PHN2Zy8+'}],
  ['invalid preset section CSS',PARTS_KEYS.sets,{desk:[{name:'valid name',data:{status:'position: fixed;'}}]}],
  ['oversized preset name',PARTS_KEYS.sets,{desk:[{name:'a'.repeat(31),data:{}}]}]
]){
  test('backup rejects theme parts owner-invalid '+label,async({page})=>{
    await page.goto('/index.html');
    const old=key===PARTS_KEYS.sets?'{ "desk": [{"name":"old","data":{}}] }':'{ "future": "old" }';
    await page.evaluate(({key,old})=>localStorage.setItem(key,old),{key,old});
    await openBackupView(page);
    const before=await page.evaluate(({key,world})=>[localStorage.getItem(key),localStorage.getItem(world)],{key,world:WORLD_KEY});
    expect(await page.evaluate(({key,value})=>window.snowThemeParts.validRecord(key,value),{key,value})).toBe(false);
    let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.accept()});
    const payload={app:'雪落机',version:1,includesKeys:true,data:{[WORLD_KEY]:JSON.stringify({books:[]}),[key]:JSON.stringify(value)}};
    await page.locator('#setImport').setInputFiles({name:'invalid-parts-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
    await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
    await expect(page.locator('#setDataStatus')).toContainText(key);
    expect(dialogs).toBe(0);
    expect(await page.evaluate(({key,world})=>[localStorage.getItem(key),localStorage.getItem(world)],{key,world:WORLD_KEY})).toEqual(before);
  });
}
test('theme parts and preset owner-valid unknown records survive raw no-secrets backup round trip',async({page})=>{
  const raws={
    [PARTS_KEYS.desk]:'{ "status":"color: #123456;", "future":{"nested":[null,true]}, "__proto__":{"keep":1} }',
    [PARTS_KEYS.comm]:'{ "top":"color: #654321;", "future":[1,2] }',
    [PARTS_KEYS.enc]:'{ "top":"color: #123456;", "future":null }',
    [PARTS_KEYS.sets]:'{ "desk":[{"name":"old","data":{"future":{"x":1}},"at":1}], "future":{"version":1} }'
  };
  await page.goto('/index.html');
  await page.evaluate(raws=>{for(const [k,v] of Object.entries(raws))localStorage.setItem(k,v)},raws);
  await openBackupView(page);
  expect(await page.evaluate(raws=>Object.entries(raws).every(([k,v])=>window.snowThemeParts.validRecord(k,JSON.parse(v))),raws)).toBe(true);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#setExport').click()]);
  const exported=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
  expect(exported.includesKeys).toBe(false);
  for(const [k,v] of Object.entries(raws))expect(exported.data[k]).toBe(v);
  await page.evaluate(keys=>keys.forEach(k=>localStorage.removeItem(k)),Object.keys(raws));
  await openBackupView(page);
  // Isolate the four records from unrelated exported domains while retaining
  // the actual downloaded strings and no-secrets envelope.
  exported.data=Object.fromEntries(Object.keys(raws).map(k=>[k,exported.data[k]]));
  delete exported.calendarPhoto;
  page.on('dialog',d=>d.accept());
  const loaded=page.waitForEvent('load');
  await page.locator('#setImport').setInputFiles({name:'parts-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
  await loaded;
  expect(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(raws))).toEqual(raws);
  await expect(page.locator('#themePartsStorageWarning')).toHaveCount(0);
  expect(await page.evaluate(()=>window.snowThemeParts.data().desk.status)).toBe('color: #123456;');
});
test('theme parts backup fails closed if canonical provider is missing',async({page})=>{
  await openBackupView(page);
  await page.evaluate(()=>{delete window.snowThemeParts});
  const key=PARTS_KEYS.desk,before=await page.evaluate(k=>localStorage.getItem(k),key);
  let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.accept()});
  const payload={app:'雪落机',version:1,includesKeys:true,data:{[key]:'{"status":"color: #123456;"}'}};
  await page.locator('#setImport').setInputFiles({name:'missing-parts-provider.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await expect(page.locator('#setDataStatus')).toContainText('备份数据项结构无效');
  expect(dialogs).toBe(0);
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe(before);
});

test('tarot backup uses the shared limits and preserves legacy flip and unknown fields', async ({ page }) => {
  await openBackupView(page);
  const key = 'tarot_spreads_v1';
  const record = { id: 'a', name: 'fixture', positions: Array(12).fill('x'), future: 7 };
  const raw = JSON.stringify([record]);
  const data = { tarot_flip_v1: 'manual', [key]: raw };
  const upload = () => page.locator('#setImport').setInputFiles({
    name: 'tarot.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app:'雪落机', version:1, includesKeys:false, data }))
  });
  await page.evaluate(() => localStorage.setItem('tarot_flip_v1', 'auto'));
  data[key] = JSON.stringify([{ ...record, positions: Array(13).fill('x') }]);
  await upload();
  await expect(page.locator('#setDataStatus')).toContainText(key);
  expect(await page.evaluate(() => localStorage.getItem('tarot_flip_v1'))).toBe('auto');
  data[key] = raw;
  page.on('dialog', dialog => dialog.accept());
  await Promise.all([page.waitForEvent('load'), upload()]);
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(raw);
  expect(await page.evaluate(() => localStorage.getItem('tarot_flip_v1'))).toBe('manual');
});

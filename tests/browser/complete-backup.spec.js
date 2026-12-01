const { test, expect } = require('@playwright/test');

async function openBackupView(page) {
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settings.active')).toBeVisible();
  await page.locator('#settings [data-view="data"]').click();
  await expect(page.locator('#settings [data-v="data"]')).toBeVisible();
}

test('complete backup includes arbitrary localStorage namespaces, theater, widgets and error logs', async ({ page }) => {
  const values = {
    rain_theater_studio_v1: JSON.stringify({ files: [{ id: 'theater-file', title: 'Theater fixture' }], history: [] }),
    theater_theme: JSON.stringify('dark'),
    pwImg1: 'data:image/png;base64,AA==',
    ntText: 'widget note fixture',
    'snowfall-errorlog-v1': JSON.stringify([{ t: 1, kind: 'fixture', text: 'keep log' }]),
    future_plugin_namespace: JSON.stringify({ keep: true })
  };
  await page.goto('/index.html');
  await page.evaluate(entries => Object.entries(entries).forEach(([key, value]) => localStorage.setItem(key, value)), values);
  await page.reload();
  await openBackupView(page);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backup = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));
  expect(JSON.parse(backup.data.rain_theater_studio_v1).files.some(file => file.id === 'theater-file')).toBe(true);
  for (const key of ['theater_theme', 'pwImg1', 'ntText', 'snowfall-errorlog-v1', 'future_plugin_namespace']) expect(backup.data[key]).toBe(values[key]);
  expect(backup.version).toBe(2);
});

test('complete backup exports calendar photo IndexedDB Blob and restores it on import', async ({ page }) => {
  await page.goto('/calendar.html');
  await page.evaluate(async () => {
    localStorage.setItem('backup-v2-extra', 'restore this unknown namespace');
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').put(new Blob(['calendar-photo-fixture'], { type: 'image/png' }), 'background');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await openBackupView(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backup = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));
  expect(backup.indexedDB).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'snowfall-calendar-photo-v1' })
  ]));
  expect(JSON.stringify(backup.indexedDB)).toContain(Buffer.from('calendar-photo-fixture').toString('base64'));

  await page.goto('/calendar.html');
  await page.evaluate(async () => {
    localStorage.removeItem('backup-v2-extra');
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
  await openBackupView(page);
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'complete-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup))
  });
  await expect.poll(async () => page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const value = await new Promise((resolve, reject) => {
      const request = db.transaction('images').objectStore('images').get('background');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return value ? await value.text() : null;
  })).toBe('calendar-photo-fixture');
  expect(await page.evaluate(() => localStorage.getItem('backup-v2-extra'))).toBe('restore this unknown namespace');
});



test('malformed communications backup is rejected before any other data is written', async ({ page }) => {
  const oldCommunications = {
    contacts: [{ id: 'old-role', name: '原有角色', messages: [{ id: 'm1', text: '保留原聊天' }] }],
    profile: { name: '本机用户' }
  };
  await page.goto('/index.html');
  await page.evaluate(value => localStorage.setItem('little-phone-communications-v1', JSON.stringify(value)), oldCommunications);
  await openBackupView(page);

  let dialogCount = 0;
  page.on('dialog', async dialog => { dialogCount++; await dialog.accept(); });
  const payload = {
    app: '雪落机', version: 2, includesKeys: true,
    data: {
      'little-phone-communications-v1': JSON.stringify({
        contacts: [{ id: 'broken-role', name: '损坏角色', messages: 'not-an-array' }],
        profile: { name: '导入用户' }
      }),
      'backup-preflight-sentinel': 'must not be written'
    },
    indexedDB: []
  };
  await page.locator('#setImport').setInputFiles({
    name: 'invalid-communications-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect(page.locator('#setDataStatus')).toContainText('备份通讯数据结构无效');
  expect(dialogCount).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('backup-preflight-sentinel'))).toBeNull();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('little-phone-communications-v1')))).toEqual(oldCommunications);
});

test('failed IndexedDB restore rolls back localStorage and preserves prior database records', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(async () => {
    localStorage.setItem('backup-rollback-key', 'before');
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('backup-rollback-db', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('records', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('records', 'readwrite');
      tx.objectStore('records').put({ id: 'old', value: 'keep this record' });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await openBackupView(page);

  const payload = {
    app: '雪落机',
    version: 2,
    includesKeys: true,
    data: { 'backup-rollback-key': 'after' },
    indexedDB: [{
      name: 'backup-rollback-db',
      version: 1,
      stores: [{
        name: 'records',
        keyPath: 'id',
        autoIncrement: false,
        indexes: [],
        records: [{ key: 'new', value: { missingRequiredKeyPath: true } }]
      }]
    }]
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'invalid-indexeddb-restore.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect(page.locator('#setDataStatus')).toContainText('导入失败');
  expect(await page.evaluate(() => localStorage.getItem('backup-rollback-key'))).toBe('before');
  const records = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('backup-rollback-db', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction('records').objectStore('records').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return rows;
  });
  expect(records).toEqual([{ id: 'old', value: 'keep this record' }]);
});

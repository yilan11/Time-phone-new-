const { test, expect } = require('@playwright/test');

const API_KEY = 'little-phone-api-v1';
const WORLD_KEY = 'snowfall-worldbook-v1';
const MCP_KEY = 'snowfall-mcp-v1';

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
    localStorage.setItem('snowfall-errorlog-v1', JSON.stringify([{ t: 1, kind: 'fixture', text: 'failed https://example.invalid/?token=log-secret' }]));
  }, { apiKey: API_KEY, worldKey: WORLD_KEY, mcpKey: MCP_KEY });
  await page.reload();

  await openBackupView(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backup = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));

  expect(backup).toMatchObject({ app: '雪落机', version: 2, includesKeys: false });
  expect(JSON.parse(backup.data[API_KEY])).toMatchObject({ enabled: true, key: '', remember: false });
  expect(JSON.parse(backup.data[WORLD_KEY]).books[0].name).toBe('保留的世界书');
  const mcp = JSON.parse(backup.data[MCP_KEY]);
  expect(mcp.servers[0].token).toBe('');
  expect(mcp.servers[0].url).not.toContain('fixture-url-secret');
  expect(backup.data['snowfall-errorlog-v1']).toContain('failed');
  expect(backup.data['snowfall-errorlog-v1']).not.toContain('log-secret');
});

test('import without keys preserves matching secrets already stored on this device', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(key => {
    localStorage.setItem(key, JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'fixture-model', key: 'local-device-secret', remember: true }));
    localStorage.setItem('keep-current-unmentioned-key', 'must remain');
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
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('unrelated')))).toEqual({ shouldNotImport: true });
  expect(await page.evaluate(() => localStorage.getItem('keep-current-unmentioned-key'))).toBe('must remain');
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


test('failed multi-key restore rolls back earlier writes instead of leaving a mixed backup state', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(({ worldKey, memoryKey }) => {
    localStorage.setItem(worldKey, JSON.stringify({ books: [{ id: 'old-world', name: '旧世界书' }] }));
    localStorage.setItem(memoryKey, JSON.stringify({ roles: { old: [{ id: 'old-memory', text: '旧记忆' }] } }));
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
      'snowfall-memory-v1': JSON.stringify({ roles: { fresh: [{ id: 'new-memory', text: '新记忆' }] } })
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
  expect(state.memory.roles.old[0].text).toBe('旧记忆');
});


test('restore reports exact keys when a rollback write also fails', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(({ worldKey, memoryKey }) => {
    localStorage.setItem(worldKey, JSON.stringify({ books: [{ id: 'old-world', name: '旧世界书' }] }));
    localStorage.setItem(memoryKey, JSON.stringify({ roles: { old: [{ id: 'old-memory', text: '旧记忆' }] } }));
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
      'snowfall-memory-v1': JSON.stringify({ roles: { fresh: [{ id: 'new-memory', text: '新记忆' }] } })
    }
  };
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#setImport').setInputFiles({
    name: 'rollback-failure.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(payload))
  });

  await expect(page.locator('#setDataStatus')).toContainText('自动恢复失败');
  await expect(page.locator('#setDataStatus')).toContainText(WORLD_KEY);
  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), WORLD_KEY);
  expect(stored.books[0].name).toBe('新世界书');
});


test('credential-inclusive export retains API credentials and marks the backup accordingly', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ enabled: true, base: 'https://api.example.invalid/v1', model: 'fixture-model', key: 'explicitly-included-secret', remember: true })), API_KEY);
  await page.reload();
  await openBackupView(page);
  await page.locator('#setIncKeys').check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#setExport').click()
  ]);
  const backup = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));
  expect(backup.includesKeys).toBe(true);
  expect(JSON.parse(backup.data[API_KEY]).key).toBe('explicitly-included-secret');
});

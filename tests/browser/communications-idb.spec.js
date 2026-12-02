const { test, expect } = require('@playwright/test');
const COMM_KEY = 'little-phone-communications-v1';
const IDB_NAME = 'snowfall-comm-v1';

const legacyMessages = Array.from({ length: 100 }, (_, i) => ({
  text: `旧版消息 ${i + 1}`,
  mine: i % 2 === 0,
  time: 1700000000000 + i
}));

const legacy = {
  contacts: [{
    id: 'kk',
    name: 'kk小助手',
    avatar: '❄',
    messages: legacyMessages,
    unread: false
  }],
  profile: { name: '旧版用户', account: 'legacy-user', status: '' },
  kkOnlyMigrated: true
};

async function openLegacy(page, { disableIDB = false } = {}) {
  await page.addInitScript(({ key, raw, disableIDB }) => {
    if (disableIDB) delete window.indexedDB;

    // Seed only the first document so a reload tests what the app actually saved.
    const marker = `${key}-test-seeded`;
    if (sessionStorage.getItem(marker) === null) {
      localStorage.setItem(key, raw);
      sessionStorage.setItem(marker, '1');
    }
  }, { key: COMM_KEY, raw: JSON.stringify(legacy), disableIDB });

  await page.goto('/index.html');
  await waitForComm(page);
}

async function waitForComm(page) {
  await page.evaluate(() => window.snowfallCommStore.ready);
}

async function readSnapshot(page) {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
}

async function readFullMessages(page) {
  return page.evaluate(async () => {
    const full = await window.snowfallCommIDB.readFull();
    return full?.contacts.find(contact => contact.id === 'kk')?.messages ?? null;
  });
}

test('legacy communications migrate to IndexedDB and reload from a 60-message snapshot', async ({ page }) => {
  await openLegacy(page);

  expect(await page.evaluate(() => window.snowfallCommStore.mode())).toBe('idb');
  expect(await readFullMessages(page)).toEqual(legacyMessages);

  const snapshot = await readSnapshot(page);
  expect(snapshot.lightSnapshot).toMatchObject({ v: 1, perContact: 60 });
  expect(snapshot.contacts.find(contact => contact.id === 'kk').messages).toEqual(legacyMessages.slice(-60));

  await page.reload();
  await waitForComm(page);

  const reloaded = await page.evaluate(() => {
    const contact = comm.contacts.find(item => item.id === 'kk');
    return {
      mode: window.snowfallCommStore.mode(),
      messages: contact.messages,
      sharesMessages: state.messages === contact.messages
    };
  });
  expect(reloaded).toEqual({ mode: 'idb', messages: legacyMessages, sharesMessages: true });
});

test('a message added after reload persists with the full IndexedDB history', async ({ page }) => {
  await openLegacy(page);
  await page.reload();
  await waitForComm(page);

  const message = { text: '重载后发送的新消息', mine: true, time: 1700000000100 };
  const persisted = await page.evaluate(message => {
    comm.contacts.find(contact => contact.id === 'kk').messages.push(message);
    const result = commPersist();
    // Inspect the return value in this task, before Playwright could unwrap a Promise.
    return result === true;
  }, message);
  expect(persisted).toBe(true);

  const expectedMessages = [...legacyMessages, message];
  await expect.poll(() => readFullMessages(page)).toEqual(expectedMessages);

  await page.reload();
  await waitForComm(page);
  expect(await page.evaluate(() => comm.contacts.find(contact => contact.id === 'kk').messages))
    .toEqual(expectedMessages);

  const snapshot = await readSnapshot(page);
  expect(snapshot.lightSnapshot).toMatchObject({ v: 1, perContact: 60 });
  expect(snapshot.contacts.find(contact => contact.id === 'kk').messages).toEqual(expectedMessages.slice(-60));
});

test('unreadable communications leave localStorage unchanged and never write to IndexedDB', async ({ page }) => {
  const raw = '{"contacts":';
  await page.addInitScript(({ key, raw, dbName }) => {
    localStorage.setItem(key, raw);
    window.commIDBWriteAttempts = [];
    for (const method of ['put', 'add', 'delete', 'clear']) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function (...args) {
        if (this.transaction.db.name === dbName) window.commIDBWriteAttempts.push(method);
        return original.apply(this, args);
      };
    }
  }, { key: COMM_KEY, raw, dbName: IDB_NAME });

  await page.goto('/index.html');
  await waitForComm(page);

  const result = await page.evaluate(key => {
    const returnedFalse = commPersist() === false;
    // Exercise the immediate flush path as well as the normal save path.
    window.dispatchEvent(new Event('pagehide'));
    return {
      mode: window.snowfallCommStore.mode(),
      returnedFalse,
      raw: localStorage.getItem(key),
      writes: window.commIDBWriteAttempts
    };
  }, COMM_KEY);

  expect(result).toEqual({ mode: 'blocked', returnedFalse: true, raw, writes: [] });
});

test('without IndexedDB, communications keep their full history in localStorage', async ({ page }) => {
  await openLegacy(page, { disableIDB: true });

  const message = { text: '仅本地保存的新消息', mine: true, time: 1700000000100 };
  const result = await page.evaluate(message => {
    state.messages.push(message);
    return {
      indexedDBMissing: typeof window.indexedDB === 'undefined',
      mode: window.snowfallCommStore.mode(),
      returnedTrue: commPersist() === true
    };
  }, message);
  expect(result).toEqual({ indexedDBMissing: true, mode: 'local', returnedTrue: true });

  const expectedMessages = [...legacyMessages, message];
  const snapshot = await readSnapshot(page);
  expect(snapshot).not.toHaveProperty('lightSnapshot');
  expect(snapshot.contacts.find(contact => contact.id === 'kk').messages).toEqual(expectedMessages);

  await page.reload();
  await waitForComm(page);
  expect(await page.evaluate(() => comm.contacts.find(contact => contact.id === 'kk').messages))
    .toEqual(expectedMessages);
});

test('a full localStorage record written after migration replaces the older IndexedDB history', async ({ page }) => {
  await openLegacy(page);
  const replacement = {
    ...legacy,
    contacts: [{ ...legacy.contacts[0], messages: [{ text: '导入后的唯一消息', mine: true, time: 1800000000000 }] }]
  };
  // A legacy-format (no lightSnapshot) value is what restore writes while saving is paused.
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: COMM_KEY, raw: JSON.stringify(replacement) });
  await page.reload();
  await waitForComm(page);

  expect(await page.evaluate(() => window.snowfallCommStore.mode())).toBe('idb');
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'kk').messages)).toEqual(replacement.contacts[0].messages);
  expect(await readFullMessages(page)).toEqual(replacement.contacts[0].messages);
});

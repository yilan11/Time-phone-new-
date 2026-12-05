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


async function replaceLast(page, text = '重新生成成功') {
  return page.evaluate(async text => {
    const c = comm.contacts.find(c => c.id === 'kk');
    const original = c.messages.at(-1);
    return window.snowfallCommReply.deliver(c.id, text, original.time + 1000,
      { contactId: c.id, index: c.messages.length - 1, time: original.time, text: original.text });
  }, text);
}

test('aborted full replacement keeps exact light snapshot and all 100 messages after reload, then retries', async ({ page }) => {
  await openLegacy(page);
  await page.reload();
  await waitForComm(page);
  const rawBefore = await page.evaluate(key => localStorage.getItem(key), COMM_KEY);
  await page.evaluate(dbName => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, ...args) {
      const request = original.call(this, value, ...args);
      if (this.transaction.db.name === dbName && value?.replacement) this.transaction.abort();
      return request;
    };
  }, IDB_NAME);
  expect(await replaceLast(page)).toBe('retry');
  expect(await page.evaluate(key => localStorage.getItem(key), COMM_KEY)).toBe(rawBefore);
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'kk').messages)).toEqual(legacyMessages);
  await page.reload();
  await waitForComm(page);
  expect(await readFullMessages(page)).toEqual(legacyMessages);
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'kk').messages)).toEqual(legacyMessages);
  expect(await replaceLast(page)).toBe('saved');
  const expected = [...legacyMessages.slice(0,-1), { mine: false, text: '重新生成成功', time: legacyMessages.at(-1).time + 1000 }];
  await page.reload();
  await waitForComm(page);
  expect(await readFullMessages(page)).toEqual(expected);
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'kk').messages)).toEqual(expected);
});

test('replacement light quota failure compensates full history', async ({ page }) => {
  await openLegacy(page);
  const rawBefore = await page.evaluate(key => localStorage.getItem(key), COMM_KEY);
  await page.evaluate(key => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if(k === key && v.includes('重新生成成功')) throw new DOMException('fixture', 'QuotaExceededError');
      return set.call(this,k,v);
    };
  }, COMM_KEY);
  expect(await replaceLast(page)).toBe('retry');
  expect(await page.evaluate(key => localStorage.getItem(key), COMM_KEY)).toBe(rawBefore);
  expect(await readFullMessages(page)).toEqual(legacyMessages);
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'kk').messages)).toEqual(legacyMessages);
});

test('startup recovers original full history when interrupted between full and light replacement commits', async ({ page }) => {
  await openLegacy(page);
  await page.evaluate(async key => {
    const previousRaw = localStorage.getItem(key);
    const draft = await window.snowfallCommIDB.readFull();
    const contact = draft.contacts.find(c => c.id === 'kk');
    const index = contact.messages.length - 1, original = contact.messages[index];
    const entry = { mine: false, text: 'not yet published', time: original.time + 1 };
    contact.messages[index] = entry;
    const nextRaw = JSON.stringify(window.snowfallCommIDB.buildLight(draft));
    await window.snowfallCommIDB.writeFull(draft,{previousRaw,nextRaw,contactId:contact.id,index,original,entry});
  }, COMM_KEY);
  await page.reload();
  await waitForComm(page);
  expect(await readFullMessages(page)).toEqual(legacyMessages);
  expect(await page.evaluate(() => comm.contacts.find(c => c.id === 'kk').messages)).toEqual(legacyMessages);
});


test('committed replacement does not republish light snapshot on render and clears journal on reload', async ({ page }) => {
  await openLegacy(page);
  await page.locator('[data-go="communications"]').first().click();
  await page.locator('#commContent .comm-row').first().click();
  await expect(page.locator('#chat.active')).toBeVisible();
  expect(await replaceLast(page)).toBe('saved');
  async function record() {
    return page.evaluate(async () => {
      const db = await window.snowfallCommIDB.open();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction('kv','readonly');
          const req = tx.objectStore('kv').get('comm');
          tx.oncomplete = () => resolve(req.result);
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    });
  }
  await expect(page.locator('#messages > .msg-row')).toHaveCount(legacyMessages.length);
  const lastRow=page.locator('#messages > .msg-row').last();
  await expect(lastRow.locator('.chat-face')).toHaveCount(1);
  await expect(lastRow.locator('.bubble')).toHaveText('重新生成成功');
  await expect(lastRow.locator('.bubble > small')).toHaveCount(0);
  await expect(lastRow.locator('.msg-meta .msg-time')).toHaveCount(1);
  await expect(page.locator('#messages > .msg-divider').first()).toBeVisible();
  const saved = await record();
  expect(saved.replacement.nextRaw).toBe(await page.evaluate(key=>localStorage.getItem(key),COMM_KEY));
  const expected = [...legacyMessages.slice(0,-1), { mine: false, text: '重新生成成功', time: legacyMessages.at(-1).time + 1000 }];
  for(let i=0;i<2;i++){
    await page.reload();await waitForComm(page);
    expect(await page.evaluate(()=>window.snowfallCommStore.mode())).toBe('idb');
    expect(await page.evaluate(()=>comm.contacts.find(c=>c.id==='kk').messages)).toEqual(expected);
    expect((await record()).replacement).toBeUndefined();
  }
});

test('failed light write and aborted compensation recover original history on reload', async ({ page }) => {
  await openLegacy(page);
  const rawBefore = await page.evaluate(key => localStorage.getItem(key), COMM_KEY);
  await page.evaluate(({key,dbName})=>{
    const set=Storage.prototype.setItem,put=IDBObjectStore.prototype.put;
    let wroteJournal=false;
    Storage.prototype.setItem=function(k,v){
      if(k===key&&v.includes('重新生成成功'))throw new DOMException('fixture','QuotaExceededError');
      return set.call(this,k,v);
    };
    IDBObjectStore.prototype.put=function(value,...args){
      const req=put.call(this,value,...args);
      if(this.transaction.db.name===dbName){
        if(value?.replacement)wroteJournal=true;
        else if(wroteJournal)this.transaction.abort();
      }
      return req;
    };
  },{key:COMM_KEY,dbName:IDB_NAME});
  expect(await replaceLast(page)).toBe('retry');
  expect(await page.evaluate(key=>localStorage.getItem(key),COMM_KEY)).toBe(rawBefore);
  expect(await page.evaluate(()=>comm.contacts.find(c=>c.id==='kk').messages)).toEqual(legacyMessages);
  await page.reload();await waitForComm(page);
  expect(await readFullMessages(page)).toEqual(legacyMessages);
  expect(await page.evaluate(()=>comm.contacts.find(c=>c.id==='kk').messages)).toEqual(legacyMessages);
});

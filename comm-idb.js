(() => {
  'use strict';

  const DB_NAME = 'snowfall-comm-v1';
  const STORE_NAME = 'kv';
  const COMM_KEY = 'comm';
  const MIN_TAIL = 10;
  const SPLICE_BATCH = 8192;

  let idb;
  try {
    idb = window.indexedDB;
  } catch {
    // 浏览器可能禁止访问 IndexedDB。
  }
  const available = Boolean(idb && typeof idb.open === 'function');

  function assertStorageAllowed() {
    if ((typeof commStorageUnreadable !== 'undefined' && commStorageUnreadable) ||
        (typeof commPersistenceBlocked !== 'undefined' && commPersistenceBlocked)) {
      throw new Error('通讯数据保护中，已暂停访问通讯数据库。');
    }
  }

  async function open() {
    // 打开一个尚不存在的数据库也可能触发写入。
    assertStorageAllowed();
    if (!available) throw new Error('当前浏览器无法使用通讯数据库。');

    return new Promise((resolve, reject) => {
      const request = idb.open(DB_NAME, 1);
      let failed = false;

      function fail(error) {
        failed = true;
        reject(error);
      }

      request.onupgradeneeded = () => {
        try {
          if (failed) {
            request.transaction.abort();
            return;
          }
          assertStorageAllowed();
          if (!request.result.objectStoreNames.contains(STORE_NAME)) {
            request.result.createObjectStore(STORE_NAME);
          }
        } catch (error) {
          fail(error);
          request.transaction.abort();
        }
      };

      request.onblocked = () => fail(new Error('通讯数据库被其他页面占用。'));
      request.onerror = () => fail(request.error || new Error('无法打开通讯数据库。'));
      request.onsuccess = () => {
        const db = request.result;
        if (failed) {
          db.close();
          return;
        }
        db.onversionchange = () => db.close();
        resolve(db);
      };
    });
  }

  async function runTransaction(mode, issueRequest) {
    const db = await open();
    try {
      // 打开数据库期间，应用可能已经进入保护状态。
      assertStorageAllowed();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        tx.onabort = () => reject(tx.error || new Error('通讯数据库操作已中止。'));
        const request = issueRequest(tx.objectStore(STORE_NAME));
        // 等事务提交，不能把 put 请求成功当成保存成功。
        tx.oncomplete = () => resolve(request.result);
      });
    } finally {
      db.close();
    }
  }

  async function readFullRecord() {
    const record = await runTransaction('readonly', store => store.get(COMM_KEY));
    if (record === undefined) return null;
    if (!record || !record.comm || typeof record.comm !== 'object' ||
        Array.isArray(record.comm)) {
      throw new Error('通讯数据库中的全量记录无法读取。');
    }
    return record;
  }

  async function readFull() {
    return (await readFullRecord())?.comm ?? null;
  }

  async function writeFull(obj, replacement) {
    await runTransaction('readwrite', store =>
      store.put({ savedAt: Date.now(), comm: obj, ...(replacement ? { replacement } : {}) }, COMM_KEY)
    );
  }

  // A full replacement and its recovery metadata are in the same IDB transaction.
  // On a crash before the light snapshot was published, recover the original reply.
  async function readFullForStartup(raw) {
    const record = await readFullRecord();
    if (!record) return null;
    if (record.replacement === undefined) return record.comm;
    const journal = record.replacement;
    if (!journal || typeof journal.previousRaw !== 'string' || typeof journal.nextRaw !== 'string' ||
        typeof journal.contactId !== 'string' || !Number.isSafeInteger(journal.index) ||
        journal.index < 0 || !journal.original || journal.original.mine !== false ||
        !journal.entry || journal.entry.mine !== false) throw new Error('Invalid replacement recovery record');
    const contact = record.comm.contacts.find(c => c.id === journal.contactId);
    if (!contact || !sameMessage(contact.messages[journal.index], journal.entry)) {
      throw new Error('Replacement recovery target mismatch');
    }
    if (raw === journal.nextRaw) {
      // Clear the journal before startup rewrites the light snapshot timestamp.
      await writeFull(record.comm);
      return record.comm;
    }
    if (raw === journal.previousRaw) {
      contact.messages[journal.index] = journal.original;
      await writeFull(record.comm);
      return record.comm;
    }
    // A subsequent ordinary light snapshot may already include the committed reply.
    // If it cannot prove that, stop rather than risking a truncated historical merge.
    const light = JSON.parse(raw);
    const current = light?.contacts?.find(c => c.id === journal.contactId);
    if (!current?.messages?.some(m => sameMessage(m, journal.entry))) {
      throw new Error('Ambiguous replacement recovery snapshot');
    }
    await writeFull(record.comm);
    return record.comm;
  }

  function stripMessageImages(value) {
    if (typeof value === 'string') {
      return value.replace(/data:image\/[^\s"'<>()[\]`]+/gi, '');
    }
    if (value && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        value[key] = stripMessageImages(value[key]);
      }
    }
    return value;
  }

  function buildLight(comm, { perContact = 60, maxBytes = 1500000 } = {}) {
    let limit = Number.isFinite(perContact) ? Math.max(0, Math.floor(perContact)) : 60;
    const budget = Number.isFinite(maxBytes) ? Math.max(0, maxBytes) : 1500000;
    const light = JSON.parse(JSON.stringify({
      ...comm,
      contacts: comm.contacts.map(contact => ({
        ...contact,
        messages: limit ? contact.messages.slice(-limit) : []
      })),
      lightSnapshot: { v: 1, perContact: limit, savedAt: Date.now() }
    }));

    const exceedsBudget = () => new Blob([JSON.stringify(light)]).size > budget;
    if (!exceedsBudget()) return light;

    for (const contact of light.contacts) stripMessageImages(contact.messages);

    // 若资料或最低保留条数本身已超限，仍保留它们，不再删减。
    while (limit > MIN_TAIL && exceedsBudget()) {
      limit = Math.max(MIN_TAIL, Math.floor(limit / 2));
      for (const contact of light.contacts) {
        if (contact.messages.length > limit) {
          contact.messages.splice(0, contact.messages.length - limit);
        }
      }
      light.lightSnapshot.perContact = limit;
    }

    return light;
  }

  function sameMessage(a, b) {
    return Boolean(a && b && typeof a === 'object' && typeof b === 'object' &&
      a.time === b.time && a.text === b.text && a.mine === b.mine);
  }

  function suffixOverlap(history, live) {
    // 启动后追加的消息不参与对齐。选取与完整历史末尾匹配的最长实时前缀。
    for (let count = live.length; count > 0; count--) {
      const start = history.length - count;
      let i = count - 1;
      while (i >= 0 && sameMessage(history[start + i], live[i])) i--;
      if (i < 0) return count;
    }
    return 0;
  }

  function mergeFull(comm, full) {
    if (!Array.isArray(full?.contacts) || full.contacts.some(contact =>
      !contact || typeof contact.id !== 'string' || !Array.isArray(contact.messages)
    )) {
      throw new Error('通讯数据库中的联系人记录无法读取。');
    }

    const histories = new Map(full.contacts.map(contact => [contact.id, contact.messages]));
    let mergedCount = 0;

    for (const contact of comm.contacts) {
      const live = contact.messages;
      const history = histories.get(contact.id);
      if (!history || history.length <= live.length) continue;

      const overlap = suffixOverlap(history, live);
      // 没有可验证的重叠时，不用旧记录填充空会话或覆盖当前消息。
      if (!overlap) continue;

      const merged = history.concat(live.slice(overlap));
      // 分批原地替换，避免长会话超过函数参数数量限制。
      live.splice(0, live.length, ...merged.slice(0, SPLICE_BATCH));
      for (let i = SPLICE_BATCH; i < merged.length; i += SPLICE_BATCH) {
        live.splice(live.length, 0, ...merged.slice(i, i + SPLICE_BATCH));
      }
      mergedCount++;
    }

    return mergedCount;
  }

  window.snowfallCommIDB = { available, open, readFull, readFullForStartup, writeFull, buildLight, mergeFull };
})();

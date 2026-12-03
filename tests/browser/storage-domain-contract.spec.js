const { test, expect } = require('@playwright/test');

const MAIN_FIXTURES = {
  'little-phone-encounter-v1': {
    config: { title: 'Fixture Story', persona: '角色设定', world: '世界设定', opening: '开场' },
    messages: [{ mine: false, text: '保留的故事记录', time: 1700000000000 }],
    demoStep: 0
  },
  'snowfall-memory-v1': {
    roles: {
      'role-fixture': {
        core: '核心记忆',
        mems: [{ id: 'memory-fixture', text: '长期记忆', pinned: true, at: 1700000000000 }],
        bookmark: { text: '书签', at: 1700000000000 },
        events: [],
        sumAt: 0
      }
    },
    settings: { auto: true, every: 20 }
  },
  'snowfall-char-profiles-v1': [{
    id: 'profile-fixture', name: 'Fixture Role', gender: '未填写', setting: '保留角色设定',
    commId: 'PROFILE_01', refs: [], face: '', updatedAt: 1700000000000
  }],
  'snowfall-masks-v1': {
    current: 'mask-fixture',
    list: [{ id: 'mask-fixture', name: '我', avatar: '', desc: '面具设定', fields: { nick: '我' }, refs: [], face: '' }]
  },
  'snowfall-worldbook-v1': {
    books: [{
      id: 'book-fixture', name: 'Fixture Book', scope: 'global', roles: [], enabled: true,
      entries: [{ id: 'entry-fixture', title: 'Fixture Entry', content: '保留世界观条目', mode: 'always', keys: [], enabled: true, order: 0 }]
    }]
  },
  'snowfall-wardrobe-v1': {
    items: [{ id: 'wardrobe-fixture', owner: 'user', cat: 'global', name: 'Fixture Coat', cover: '', desc: '保留衣物', parts: { coat: '长外套' }, at: 1700000000000 }],
    cats: []
  },
  'snowfall-wallet-v1': { version: 1, balance: 12345, hidden: false, transactions: [], cards: [] },
  'snowfall-gomoku-v1': [0, 16, 1],
  'snowfall-css-presets-v1': {},
  'snowfall-music-v1': {
    api: 'https://music.example.invalid', cookie: '', user: null,
    queue: [{ id: 101, name: 'Fixture Track', artist: 'Fixture Artist' }], index: 0
  },
  'snowfall-mcp-v1': { servers: [], proxy: 'https://proxy.example.invalid' },
  'little-phone-beauty-v1': {
    title: 'Fixture Title', subtitle: 'Fixture Subtitle', bg: 'wallpaper', solid: '#dfe8f4',
    icon: '#eeeeee', size: '16', wallpaper: '', css: '--theme-accent: #123456;', apps: {}
  },
  'snowfall-desktop-parts-v1': { status: 'color: #123456;' },
  'snowfall-comm-parts-v1': { top: 'color: #234567;' },
  'snowfall-encounter-parts-v1': { title: 'color: #345678;' },
  'snowfall-theme-sets-v1': { desk: [], comm: [], enc: [] },
  'snowfall-inswidgets-v1': { todo: [{ t: '保留清单', d: false }], polaroid: { img: '', cap: '保留拍立得文字' } },
  'snowfall-time-v1': { aware: true, custom: '', flow: true, setAt: 1700000000000 },
  'snowfall-statusbar-v1': { show: true },
  'snowfall-text-provider-v1': 'OpenAI',
  'snowfall-api-presets-v1': { text: [], sub: [], image: [], voice: [] }
};

test('main-shell domain envelopes survive boot without eager schema rewrites', async ({ page }) => {
  await page.addInitScript(fixtures => {
    for (const [key, value] of Object.entries(fixtures)) localStorage.setItem(key, JSON.stringify(value));
  }, MAIN_FIXTURES);
  await page.goto('/index.html');

  await expect.poll(() => page.evaluate(() => Boolean(
    window.snowMemory && window.snowfallProfiles && window.snowMasks &&
    window.snowWorld && window.snowWardrobe && window.snowMcp &&
    window.snowfallMusic && window.snowfallTheme && window.snowfallDesktop
  ))).toBe(true);

  const result = await page.evaluate(fixtures => Object.fromEntries(
    Object.keys(fixtures).map(key => [key, localStorage.getItem(key)])
  ), MAIN_FIXTURES);

  for (const [key, value] of Object.entries(MAIN_FIXTURES)) {
    expect(result[key], key + ' should not be rewritten during boot').toBe(JSON.stringify(value));
  }

  const exposed = await page.evaluate(() => ({
    profileId: window.snowfallProfiles.byCommId('PROFILE_01')?.id,
    maskId: window.snowMasks.get('mask-fixture')?.id,
    worldbookId: window.snowWorld.books()[0]?.id,
    musicTrackId: window.snowfallMusic.state.queue[0]?.id,
    mcpProxy: window.snowMcp.config().proxy,
    themeTitle: window.snowfallTheme.getQuote().title
  }));
  expect(exposed).toEqual({
    profileId: 'profile-fixture',
    maskId: 'mask-fixture',
    worldbookId: 'book-fixture',
    musicTrackId: 101,
    mcpProxy: 'https://proxy.example.invalid',
    themeTitle: 'Fixture Title'
  });
});

test('profile commId backfill is preserved and idempotent across reloads', async ({ page }) => {
  await page.goto('/index.html');
  const legacy = [{ id: 'legacy-profile', name: 'Legacy Role', gender: '', setting: 'legacy setting', refs: [], face: '' }];
  await page.evaluate(value => localStorage.setItem('snowfall-char-profiles-v1', JSON.stringify(value)), legacy);
  await page.reload();

  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('snowfall-char-profiles-v1')));
  expect(migrated).toHaveLength(1);
  expect(migrated[0]).toMatchObject({ id: 'legacy-profile', name: 'Legacy Role', setting: 'legacy setting' });
  expect(migrated[0].commId).toMatch(/^[A-Za-z0-9_]{4,20}$/);
  const commId = migrated[0].commId;

  await page.reload();
  const reloaded = await page.evaluate(() => JSON.parse(localStorage.getItem('snowfall-char-profiles-v1')));
  expect(reloaded[0].commId).toBe(commId);
  expect(reloaded[0].setting).toBe('legacy setting');
});

test('malformed profile storage is preserved and not overwritten on boot', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => localStorage.setItem('snowfall-char-profiles-v1', '{malformed-profile-json'));
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-char-profiles-v1')))
    .toBe('{malformed-profile-json');
});

test('music saves preserve unknown top-level storage fields', async ({ page }) => {
  const original = { api: '', cookie: '', user: null, queue: [], index: -1, futureMusicField: { keep: true } };
  await page.addInitScript(value => localStorage.setItem('snowfall-music-v1', JSON.stringify(value)), original);
  await page.goto('/index.html');
  const state = await page.evaluate(() => window.snowfallMusic.state);
  expect(state.futureMusicField).toEqual({ keep: true });
  await page.evaluate(() => window.snowfallMusic.playList([{ id: 101, name: 'Fixture', artist: 'Test' }]));
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('snowfall-music-v1')));
  expect(saved.futureMusicField).toEqual({ keep: true });
});

test('malformed music storage is preserved and all music writes stay blocked until explicit reset', async ({ page }) => {
  const damaged = '{damaged-music-json';
  await page.addInitScript(value => localStorage.setItem('snowfall-music-v1', value), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => go('app-music'));
  await expect(page.locator('#app-music .music-setup')).toBeVisible();
  await expect(page.locator('#app-music .music-setup .music-status')).toContainText('已暂停所有写入');
  await expect(page.locator('#app-music .music-setup button', { hasText: '明确重置音乐数据' })).toBeVisible();

  const blocked = await page.evaluate(() => {
    window.snowfallMusic.playList([{ id: 202, name: 'Should not persist', artist: 'Fixture' }]);
    return {
      readable: window.snowfallMusic.storageReadable,
      raw: localStorage.getItem('snowfall-music-v1')
    };
  });
  expect(blocked).toEqual({ readable: false, raw: damaged });

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#app-music .music-setup button', { hasText: '明确重置音乐数据' }).click();
  await expect.poll(() => page.evaluate(() => ({
    readable: window.snowfallMusic.storageReadable,
    raw: localStorage.getItem('snowfall-music-v1')
  }))).toEqual({ readable: true, raw: null });
});

test('unsupported wallet schema version is not eagerly overwritten', async ({ page }) => {
  const unsupported = JSON.stringify({ version: 99, balance: 999999, transactions: [], cards: [] });
  await page.goto('/index.html');
  await page.evaluate(value => localStorage.setItem('snowfall-wallet-v1', value), unsupported);
  await page.reload();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-wallet-v1'))).toBe(unsupported);
});

const CALENDAR_VARIANTS = ['/calendar.html', '/calendar-snow.html'];
for (const path of CALENDAR_VARIANTS) {
  test('calendar event and preference envelopes survive boot in ' + path, async ({ page }) => {
    const events = [{ id: 'event-fixture', date: '2099-01-02', title: 'Fixture Event', note: 'Keep this note' }];
    const prefs = {
      version: 1, caption: 'Fixture Caption', manualDate: null,
      decorations: { '2099-01-02': { emoji: '❄', color: '#123456', bold: true, dot: false, note: 'Fixture decoration' } }
    };
    await page.addInitScript(({ events, prefs }) => {
      localStorage.setItem('schedule.calendar.v1', JSON.stringify(events));
      localStorage.setItem('schedule.calendar.preferences.v1', JSON.stringify(prefs));
      localStorage.removeItem('schedule.reminded.date');
    }, { events, prefs });
    await page.goto(path);
    await expect(page.locator('#calendarGrid')).toBeVisible();
    const stored = await page.evaluate(() => ({
      events: JSON.parse(localStorage.getItem('schedule.calendar.v1')),
      prefs: JSON.parse(localStorage.getItem('schedule.calendar.preferences.v1'))
    }));
    expect(stored.events).toEqual(events);
    expect(stored.prefs).toEqual(prefs);
  });

  test('damaged calendar JSON remains untouched in ' + path, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('schedule.calendar.v1', '{damaged-calendar-data');
      localStorage.setItem('schedule.calendar.preferences.v1', JSON.stringify({ version: 1, caption: 'Safe', manualDate: null, decorations: {} }));
      localStorage.removeItem('schedule.reminded.date');
    });
    await page.goto(path);
    await expect(page.locator('#calendarGrid')).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('schedule.calendar.v1')))
      .toBe('{damaged-calendar-data');
  });
}

test('calendar photo IndexedDB record survives a page reload', async ({ page }) => {
  await page.goto('/calendar.html');
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction('images', 'readwrite');
      tx.objectStore('images').put(new Blob(['fixture-photo'], { type: 'image/jpeg' }), 'background');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
  await page.reload();
  const result = await page.evaluate(async () => {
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
    return blob ? { type: blob.type, size: blob.size } : null;
  });
  expect(result).toEqual({ type: 'image/jpeg', size: 13 });
});

test('tarot history, daily draw, custom spreads and flip mode survive boot', async ({ page }) => {
  const history = [{ ts: 1700000000000, spread: '单张指引', q: 'Fixture question', cards: [] }];
  const daily = { date: '2099-01-02', key: 'M0', rev: false };
  const spreads = [{ id: 'spread-fixture', name: 'Fixture Spread', positions: ['过去', '现在'] }];
  const interp = { mode: 'custom', name: 'Fixture Reader', persona: 'Calm', charVer: 'serious', charStyle: 'gentle' };
  await page.addInitScript(({ history, daily, spreads, interp }) => {
    localStorage.setItem('tarot_history_v1', JSON.stringify(history));
    localStorage.setItem('tarot_daily_v1', JSON.stringify(daily));
    localStorage.setItem('tarot_flip_v1', 'manual');
    localStorage.setItem('tarot_spreads_v1', JSON.stringify(spreads));
    localStorage.setItem('tarot_interp_v1', JSON.stringify(interp));
  }, { history, daily, spreads, interp });
  await page.goto('/tarot.html');
  await expect(page.locator('#spreads')).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tarot_history_v1'))))
    .toEqual(history);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tarot_daily_v1'))))
    .toEqual(daily);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tarot_spreads_v1'))))
    .toEqual(spreads);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tarot_flip_v1'))).toBe('manual');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('tarot_interp_v1'))))
    .toMatchObject(interp);
});

test('calendar IndexedDB background preserves invalid records until explicit reset', async ({ page }) => {
  await page.goto('/calendar.html');
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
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
  await page.reload();
  await expect(page.locator('#bgStatus')).toContainText('存储无法读取');
  await expect(page.locator('#bgPick')).toBeDisabled();
  await expect(page.locator('#bgReset')).toBeVisible();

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

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#bgReset').click();
  const cleared = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('images', 'readonly');
      const get = tx.objectStore('images').get('background');
      get.onsuccess = () => { resolve(get.result ?? null); db.close(); };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  }));
  expect(cleared).toBeNull();
  await expect(page.locator('#bgPick')).toBeEnabled();
});

test('theater startup keeps user files while recovering interrupted work', async ({ page }) => {
  const fixture = {
    files: [{ id: 'user-file-fixture', title: 'User-authored file', description: 'Must remain intact', category: '用户分类' }],
    categories: ['未分类', '初始', '用户分类'],
    history: [],
    running: [{ id: 'run-fixture', title: 'Interrupted fixture', charName: 'Fixture', created: 1700000000000 }],
    kkChats: [],
    kkNoticeSeen: true,
    userAvatar: '',
    kkLastMaterial: '',
    page: 'history',
    filter: '全部',
    historyTab: 'done'
  };
  await page.addInitScript(({ fixture }) => {
    localStorage.setItem('rain_theater_studio_v1', JSON.stringify(fixture));
    localStorage.setItem('theater_theme', JSON.stringify('dark'));
  }, { fixture });
  await page.goto('/theater.html');
  await expect(page.locator('#view')).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('rain_theater_studio_v1'));
    return {
      userFile: data.files.some(file => file.id === 'user-file-fixture' && file.description === 'Must remain intact'),
      runningCount: data.running.length,
      recovered: data.history.some(item => item.id === 'run-fixture' && item.status === 'error')
    };
  })).toEqual({ userFile: true, runningCount: 0, recovered: true });
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('theater_theme')))).toBe('dark');
});

test('note, vertical text and weekly check-in widgets persist their page-owned keys', async ({ page }) => {
  await page.goto('/widgets/nt.html');
  await page.locator('.say').fill('便签契约测试');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('ntText'))).toBe('便签契约测试');

  await page.goto('/widgets/nw.html');
  await page.locator('.txt').fill('竖排文字契约测试');
  await page.locator('.dot input[type="color"]').evaluate(element => { element.value = '#123456'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nwText'))).toBe('竖排文字契约测试');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nwColor'))).toBe('#123456');

  await page.goto('/widgets/wk.html');
  await page.locator('.title').fill('每周契约测试');
  await page.locator('.day').first().click();
  const weekKey = await page.evaluate(() => {
    const now = new Date(), wd = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd);
    return 'wkDone-' + monday.getFullYear() + '-' + (monday.getMonth() + 1) + '-' + monday.getDate();
  });
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), weekKey)).toMatch(/^[01]{7}$/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('wkTitle'))).toBe('每周契约测试');
});


test('calendar reminder marker keeps the existing adapter plus localStorage dual-write contract', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date();
    const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    const adapter = new Map();
    window.__calendarAdapter = adapter;
    window.rain = {
      storage: {
        get: async key => adapter.has(key) ? adapter.get(key) : null,
        set: async (key, value) => { adapter.set(key, value); return true; }
      }
    };
    localStorage.setItem('schedule.calendar.v1', JSON.stringify([
      { id: 'today-reminder-fixture', date: today, title: 'Adapter reminder fixture', note: 'dual write' }
    ]));
    localStorage.setItem('schedule.calendar.preferences.v1', JSON.stringify({
      version: 1, caption: 'Adapter fixture', manualDate: null, decorations: {}
    }));
    localStorage.removeItem('schedule.reminded.date');
  });
  await page.goto('/calendar.html');
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.calendarReady)).toBe('true');

  const marker = await page.evaluate(() => {
    const date = new Date();
    const today = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    return {
      expected: today,
      adapter: window.__calendarAdapter.get('schedule.reminded.date'),
      local: localStorage.getItem('schedule.reminded.date')
    };
  });
  expect(marker.adapter).toBe(marker.expected);
  expect(marker.local).toBe(marker.expected);
});


test('malformed desktop app positions are preserved and layout writes stay blocked', async ({ page }) => {
  const raw = JSON.stringify({
    version: 4,
    pages: 1,
    current: 0,
    items: { 'app:communications': { page: 0, x: 9, y: 0, w: 1, h: 1 } },
    widgets: {}
  });
  await page.addInitScript(value => localStorage.setItem('snowfall-desktop-layout-v4', value), raw);
  await page.goto('/index.html');
  await expect(page.locator('#home .desktop-hint')).toContainText('原布局读取异常');
  await page.locator('#home .desktop-pages button').first().click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-desktop-layout-v4'))).toBe(raw);
  await page.reload();
  await expect(page.locator('#home .desktop-hint')).toContainText('原布局读取异常');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-desktop-layout-v4'))).toBe(raw);
});

test('malformed desktop widget dimensions are preserved instead of normalized', async ({ page }) => {
  const raw = JSON.stringify({
    version: 4,
    pages: 1,
    current: 0,
    items: {},
    widgets: {
      'widget:clock': { typeId: 'clock', page: 0, x: 0, y: 0, w: 99, h: 1, settings: {}, removed: false }
    }
  });
  await page.addInitScript(value => localStorage.setItem('snowfall-desktop-layout-v4', value), raw);
  await page.goto('/index.html');
  await expect(page.locator('#home .desktop-hint')).toContainText('原布局读取异常');
  await page.locator('#home .desktop-pages button').first().click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-desktop-layout-v4'))).toBe(raw);
});


test('malformed settings-owned records are preserved and automatic writes are blocked', async ({ page }) => {
  const broken = {
    time: '{broken-time-settings',
    status: '{broken-status-settings',
    sub: '{broken-sub-api-settings',
    log: '{broken-error-log'
  };
  await page.addInitScript(value => {
    localStorage.setItem('snowfall-time-v1', value.time);
    localStorage.setItem('snowfall-statusbar-v1', value.status);
    localStorage.setItem('snowfall-sub-api-v1', value.sub);
    localStorage.setItem('snowfall-errorlog-v1', value.log);
  }, broken);
  await page.goto('/index.html');
  page.on('dialog', dialog => dialog.accept());
  await page.locator('[data-go="settings"]').first().click();
  await expect(page.locator('#settingsStorageWarning')).toBeVisible();

  await page.locator('[data-view="time"]').click();
  await page.locator('#setTimeSave').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-time-v1'))).toBe(broken.time);

  await page.locator('#settings header .back').click();
  await page.locator('[data-view="statusbar"]').click();
  await expect(page.locator('#setStatusShow')).toBeDisabled();
  await page.locator('#setStatusShow').evaluate(element => { element.checked = false; element.dispatchEvent(new Event('change', { bubbles: true })); });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-statusbar-v1'))).toBe(broken.status);

  await page.locator('#settings header .back').click();
  await page.locator('[data-view="sub"]').click();
  await page.locator('#f-sub [name="base"]').fill('https://api.example.invalid/v1');
  await page.locator('#f-sub [name="key"]').fill('fixture-key');
  await page.locator('#f-sub [name="model"]').fill('fixture-model');
  await page.locator('#f-sub').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-sub-api-v1'))).toBe(broken.sub);

  await page.evaluate(() => console.error('fixture error must not overwrite unreadable log'));
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-errorlog-v1'))).toBe(broken.log);
});

test('standalone weekly widget preserves unsupported completion data', async ({ page }) => {
  const key = await page.evaluate(() => {
    const now = new Date(), wd = (now.getDay() + 6) % 7;
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd);
    return 'wkDone-' + mon.getFullYear() + '-' + (mon.getMonth() + 1) + '-' + mon.getDate();
  });
  const malformed = '0102bad';
  await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key, value: malformed });
  await page.goto('/widgets/wk.html');
  await expect(page.locator('[data-widget-storage-warning]')).toBeVisible();
  await expect.poll(() => page.evaluate(k => localStorage.getItem(k), key)).toBe(malformed);
});
test('standalone photo widget preserves invalid image data', async ({ page }) => {
  const malformed = 'data:image/png;base64,not_base64!';
  await page.addInitScript(value => localStorage.setItem('dcImg1', value), malformed);
  await page.goto('/widgets/dc.html');
  await expect(page.locator('[data-widget-storage-warning]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('dcImg1'))).toBe(malformed);
});
test('standalone note widget preserves invalid color data', async ({ page }) => {
  const malformed = 'not-a-color';
  await page.addInitScript(value => localStorage.setItem('nwColor', value), malformed);
  await page.goto('/widgets/nw.html');
  await expect(page.locator('[data-widget-storage-warning]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('nwColor'))).toBe(malformed);
});


test('malformed MCP configuration is preserved and tools are disabled', async ({ page }) => {
  const malformed = '{broken-mcp-data';
  await page.addInitScript(value => localStorage.setItem('snowfall-mcp-v1', value), malformed);
  await page.goto('/index.html');
  await page.locator('[data-go="settings"]').click();
  await expect.poll(() => page.evaluate(() => Boolean(window.snowMcp))).toBe(true);
  await expect(page.locator('#mcpStatus')).toContainText('原始 MCP 配置无法读取');
  expect(await page.evaluate(() => window.snowMcp.active())).toBe(false);
  await page.locator('#mcpAddAmap').evaluate(button => button.click());
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-mcp-v1'))).toBe(malformed);
});


test('malformed wardrobe storage is preserved and save attempts are blocked', async ({ page }) => {
  const malformed = '{broken-wardrobe-data';
  await page.addInitScript(value => localStorage.setItem('snowfall-wardrobe-v1', value), malformed);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => Boolean(window.snowWardrobe))).toBe(true);
  await page.evaluate(() => document.querySelector('[data-go="app-wardrobe"]')?.click());
  await expect(page.locator('#wdBody')).toContainText('原始衣柜数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-wardrobe-v1'))).toBe(malformed);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(window.snowWardrobe))).toBe(true);
  await page.evaluate(() => document.querySelector('[data-go="app-wardrobe"]')?.click());
  await expect(page.locator('#wdBody')).toContainText('原始衣柜数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-wardrobe-v1'))).toBe(malformed);
});


test('malformed memory storage is preserved and automatic writes are blocked', async ({ page }) => {
  const malformed = '{broken-memory-data';
  await page.addInitScript(value => localStorage.setItem('snowfall-memory-v1', value), malformed);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => Boolean(window.snowMemory))).toBe(true);
  await page.evaluate(() => {
    window.snowMemory.open();
    window.snowMemory.note('role-fixture', '通讯', '不应覆盖损坏数据');
  });
  await expect(page.locator('#memBody')).toContainText('原始记忆数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-memory-v1'))).toBe(malformed);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(window.snowMemory))).toBe(true);
  await page.evaluate(() => window.snowMemory.open());
  await expect(page.locator('#memBody')).toContainText('原始记忆数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-memory-v1'))).toBe(malformed);
});


test('malformed worldbook storage is preserved and writes are blocked', async ({ page }) => {
  const malformed = '{broken-worldbook-data';
  await page.addInitScript(value => localStorage.setItem('snowfall-worldbook-v1', value), malformed);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => Boolean(window.snowWorld))).toBe(true);
  await page.evaluate(() => document.querySelector('[data-go="app-worldbook"]')?.click());
  await expect(page.locator('#wbBody')).toContainText('原始世界书数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-worldbook-v1'))).toBe(malformed);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(window.snowWorld))).toBe(true);
  await page.evaluate(() => document.querySelector('[data-go="app-worldbook"]')?.click());
  await expect(page.locator('#wbBody')).toContainText('原始世界书数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-worldbook-v1'))).toBe(malformed);
});


test('malformed mask storage is preserved instead of being replaced by the startup default', async ({ page }) => {
  const malformed = '{broken-mask-data';
  await page.addInitScript(value => localStorage.setItem('snowfall-masks-v1', value), malformed);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => Boolean(window.snowMasks))).toBe(true);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-masks-v1'))).toBe(malformed);
});

test('malformed theater studio storage is preserved and startup writes are blocked', async ({ page }) => {
  const malformed = '{broken-theater-data';
  await page.addInitScript(value => localStorage.setItem('rain_theater_studio_v1', value), malformed);
  await page.goto('/theater.html');
  await expect(page.locator('#view')).toContainText('原始小剧场数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('rain_theater_studio_v1'))).toBe(malformed);
  await page.reload();
  await expect(page.locator('#view')).toContainText('原始小剧场数据无法读取');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('rain_theater_studio_v1'))).toBe(malformed);
});

test('malformed CSS preset storage is preserved until explicit reset', async ({ page }) => {
  const damaged = '{damaged-css-presets-json';
  await page.addInitScript(value => localStorage.setItem('snowfall-css-presets-v1', value), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => go('beauty'));
  await page.locator('#beauty .theme-code summary').first().click();
  await expect(page.locator('#beautyGlobalCSS')).toBeAttached();
  const warning = page.locator('.css-preset-warning').first();
  await expect(warning).toBeVisible();
  await expect(warning).toContainText('已暂停保存');
  await expect(page.locator('.css-preset-bar .css-preset-btn').first()).toBeDisabled();

  expect(await page.evaluate(() => localStorage.getItem('snowfall-css-presets-v1'))).toBe(damaged);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('.css-preset-reset').first().click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-css-presets-v1'))).toBeNull();
});


test('malformed Gomoku storage is preserved until explicit reset', async ({ page }) => {
  const damaged = '{damaged-gomoku-json';
  await page.addInitScript(value => localStorage.setItem('snowfall-gomoku-v1', value), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => go('app-gomoku'));
  await expect(page.locator('#app-gomoku .gm-board .gm-cell').first()).toBeAttached();
  await expect(page.locator('#app-gomoku .gm-save')).toContainText('已暂停保存');
  await expect(page.locator('#app-gomoku .gm-reset-storage')).toBeVisible();
  await expect(page.locator('#app-gomoku .gm-board .gm-cell').first()).toBeDisabled();
  await expect(page.locator('#app-gomoku .gm-undo')).toBeDisabled();
  await expect(page.locator('#app-gomoku .gm-restart')).toBeDisabled();

  await page.locator('#app-gomoku .gm-board .gm-cell').first().evaluate(el => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  expect(await page.evaluate(() => localStorage.getItem('snowfall-gomoku-v1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#app-gomoku .gm-reset-storage').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-gomoku-v1'))).toBeNull();
});


test('malformed wallet storage is preserved until explicit reset', async ({ page }) => {
  const damaged = '{damaged-wallet-json';
  await page.addInitScript(value => localStorage.setItem('snowfall-wallet-v1', value), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => walletOpen('topup'));
  await expect(page.locator('#walletContent .wallet-storage-warning')).toBeVisible();
  await expect(page.locator('#walletContent .wallet-storage-warning')).toContainText('已暂停所有写入');

  const writeResult = await page.evaluate(() => wSave({
    version: 1, balance: 99999, hidden: false, transactions: [], cards: []
  }));
  expect(writeResult).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('snowfall-wallet-v1'))).toBe(damaged);
  await page.locator('#commDialog button').click();

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#walletContent .wallet-storage-warning button').click();
  await expect.poll(() => page.evaluate(() => ({
    readable: window.snowfallWalletStorage.readable,
    raw: localStorage.getItem('snowfall-wallet-v1')
  }))).toEqual({ readable: true, raw: null });
});


test('malformed profile storage blocks every profile write until explicit reset', async ({ page }) => {
  const damaged = '{damaged-profile-records';
  await page.addInitScript(value => localStorage.setItem('snowfall-char-profiles-v1', value), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => go('profiles'));
  await expect(page.locator('#profiles .profile-storage-warning')).toBeVisible();
  await expect(page.locator('#profileCreate')).toBeDisabled();
  await expect(page.locator('#profileImport')).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('snowfall-char-profiles-v1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#profiles .profile-storage-reset').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-char-profiles-v1'))).toBeNull();
  await expect(page.locator('#profileCreate')).toBeEnabled();
});


test('note widget blocks writes when its storage read fails', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem;
    localStorage.setItem('ntText', 'keep-original-note');
    window.__readOriginalNote = () => original.call(localStorage, 'ntText');
    Storage.prototype.getItem = function (key) {
      if (key === 'ntText') throw new Error('simulated storage read failure');
      return original.call(this, key);
    };
  });
  await page.goto('/widgets/nt.html');
  await expect(page.locator('.nt-storage-warning')).toBeVisible();
  await expect(page.locator('.say')).not.toHaveAttribute('contenteditable', 'true');
  await page.locator('.say').evaluate(el => {
    el.textContent = 'must-not-overwrite';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await page.evaluate(() => window.__readOriginalNote())).toBe('keep-original-note');

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.nt-storage-warning button').click();
  expect(await page.evaluate(() => window.__readOriginalNote())).toBeNull();
});


test('vertical text widget blocks writes when one owned key cannot be read', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem;
    localStorage.setItem('nwText', 'keep-original-vertical-text');
    localStorage.setItem('nwColor', '#b9dce4');
    window.__readVerticalText = () => original.call(localStorage, 'nwText');
    window.__readVerticalColor = () => original.call(localStorage, 'nwColor');
    Storage.prototype.getItem = function (key) {
      if (key === 'nwColor') throw new Error('simulated storage read failure');
      return original.call(this, key);
    };
  });
  await page.goto('/widgets/nw.html');
  await expect(page.locator('.nw-storage-warning')).toBeVisible();
  await expect(page.locator('.txt')).not.toHaveAttribute('contenteditable', 'true');
  await expect(page.locator('.dot input')).toBeDisabled();
  await page.locator('.txt').evaluate(el => {
    el.textContent = 'must-not-overwrite';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(await page.evaluate(() => [window.__readVerticalText(), window.__readVerticalColor()]))
    .toEqual(['keep-original-vertical-text', '#b9dce4']);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.nw-storage-warning button').click();
  expect(await page.evaluate(() => [window.__readVerticalText(), window.__readVerticalColor()]))
    .toEqual([null, null]);
});


test('weekly check-in widget blocks malformed week records until explicit reset', async ({ page }) => {
  await page.addInitScript(() => {
    const now = new Date(), wd = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd);
    const key = 'wkDone-' + monday.getFullYear() + '-' + (monday.getMonth() + 1) + '-' + monday.getDate();
    localStorage.setItem('wkTitle', 'keep-week-title');
    localStorage.setItem(key, 'broken-week-record');
    window.__weekStorageKey = key;
  });
  await page.goto('/widgets/wk.html');
  await expect(page.locator('.wk-storage-warning')).toBeVisible();
  await expect(page.locator('.title')).not.toHaveAttribute('contenteditable', 'true');
  await page.locator('.day').first().evaluate(el => el.click());
  const raw = await page.evaluate(key => ({
    title: localStorage.getItem('wkTitle'),
    week: localStorage.getItem(key)
  }), await page.evaluate(() => window.__weekStorageKey));
  expect(raw).toEqual({ title: 'keep-week-title', week: 'broken-week-record' });

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.wk-storage-warning button').click();
  const reset = await page.evaluate(key => ({
    title: localStorage.getItem('wkTitle'),
    week: localStorage.getItem(key)
  }), await page.evaluate(() => window.__weekStorageKey));
  expect(reset).toEqual({ title: null, week: null });
});


test('diamond collage widget preserves invalid photo data until explicit reset', async ({ page }) => {
  const damaged = 'not-an-image-data-url';
  await page.addInitScript(value => localStorage.setItem('dcImg1', value), damaged);
  await page.goto('/widgets/dc.html');
  await expect(page.locator('.dc-storage-warning')).toBeVisible();
  await expect(page.locator('.photo input').first()).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('dcImg1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.dc-storage-warning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('dcImg1'))).toBeNull();
});


test('polaroid widget preserves invalid photo data until explicit reset', async ({ page }) => {
  const damaged = 'not-an-image-data-url';
  await page.addInitScript(value => localStorage.setItem('plImg2', value), damaged);
  await page.goto('/widgets/pl.html');
  await expect(page.locator('.pl-storage-warning')).toBeVisible();
  await expect(page.locator('.photo input').first()).toBeDisabled();
  await expect(page.locator('.cap')).not.toHaveAttribute('contenteditable', 'true');
  expect(await page.evaluate(() => localStorage.getItem('plImg2'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.pl-storage-warning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('plImg2'))).toBeNull();
});


test('two-person card widget preserves invalid photo data until explicit reset', async ({ page }) => {
  const damaged = 'not-an-image-data-url';
  await page.addInitScript(value => localStorage.setItem('pwImg1', value), damaged);
  await page.goto('/widgets/pw.html');
  await expect(page.locator('.pw-storage-warning')).toBeVisible();
  await expect(page.locator('.photo input').first()).toBeDisabled();
  await expect(page.locator('.nm').first()).not.toHaveAttribute('contenteditable', 'true');
  expect(await page.evaluate(() => localStorage.getItem('pwImg1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.pw-storage-warning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pwImg1'))).toBeNull();
});


test('independent home widgets preserve malformed data and block writes until explicit reset', async ({ page }) => {
  const damaged = '{damaged-ins-widgets-json';
  await page.addInitScript(value => localStorage.setItem('snowfall-inswidgets-v1', value), damaged);
  await page.goto('/index.html');
  await page.evaluate(() => {
    const home = document.getElementById('home');
    const todo = window.snowInsWidgets.todo(), polaroid = window.snowInsWidgets.polaroid();
    todo.node.classList.add('test-ins-todo'); polaroid.node.classList.add('test-ins-polaroid');
    home.append(todo.node, polaroid.node);
  });
  await expect(page.locator('.test-ins-todo .ins-storage-warning')).toBeVisible();
  await expect(page.locator('.test-ins-polaroid .ins-storage-warning')).toBeVisible();
  await expect(page.locator('.test-ins-todo .ins-todo-add')).toBeDisabled();
  await expect(page.locator('.test-ins-polaroid .ins-pol-pic')).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('snowfall-inswidgets-v1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('.test-ins-todo .ins-storage-warning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('snowfall-inswidgets-v1'))).toBeNull();
  await expect(page.locator('.test-ins-todo .ins-todo-add')).toBeEnabled();
  await expect(page.locator('.test-ins-polaroid .ins-pol-pic')).toBeEnabled();
});


test('fresh Tarot install accepts absent storage keys as defaults', async ({ page }) => {
  await page.goto('/tarot.html');
  await expect(page.locator('#tarotStorageWarning')).toHaveCount(0);
  await expect(page.locator('#drawBtn')).toBeVisible();
});

test('malformed Tarot storage blocks all writes until explicit reset', async ({ page }) => {
  const damaged = '{damaged-tarot-history';
  await page.addInitScript(value => localStorage.setItem('tarot_history_v1', value), damaged);
  await page.goto('/tarot.html');
  await expect(page.locator('#tarotStorageWarning')).toBeVisible();
  await page.locator('#drawBtn').evaluate(el => el.click());
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => localStorage.getItem('tarot_history_v1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#tarotStorageWarning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tarot_history_v1'))).toBeNull();
  await expect(page.locator('#tarotStorageWarning')).toHaveCount(0);
});


test('calendar preference normalization preserves unknown fields', async ({ page }) => {
  const prefs = { version: 1, caption: 'Before', manualDate: null, decorations: { '2026-12-01': { emoji: '❄', futureDecorationField: 'keep' } }, futurePreferenceField: 'keep' };
  await page.addInitScript(value => localStorage.setItem('schedule.calendar.preferences.v1', JSON.stringify(value)), prefs);
  await page.goto('/calendar.html');
  await page.evaluate(() => {
    document.getElementById('caption').click();
    document.getElementById('captionInput').value = 'After';
    document.getElementById('saveCaptionBtn').click();
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('schedule.calendar.preferences.v1')));
  expect(saved.caption).toBe('After');
  expect(saved.futurePreferenceField).toBe('keep');
  expect(saved.decorations['2026-12-01'].futureDecorationField).toBe('keep');
});

test('calendar malformed preferences remain untouched until explicit reset', async ({ page }) => {
  const damaged = '{damaged-calendar-preferences';
  await page.addInitScript(value => localStorage.setItem('schedule.calendar.preferences.v1', value), damaged);
  await page.goto('/calendar.html');
  await expect(page.locator('#calendarStorageWarning')).toBeVisible();
  await page.evaluate(() => {
    document.getElementById('caption').click();
    document.getElementById('captionInput').value = 'replacement';
    document.getElementById('saveCaptionBtn').click();
  });
  await expect(page.locator('#toast')).toContainText('原始日历数据仍处于保护状态');
  expect(await page.evaluate(() => localStorage.getItem('schedule.calendar.preferences.v1'))).toBe(damaged);

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#calendarStorageWarning button').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('schedule.calendar.preferences.v1'))).toBeNull();
  await expect(page.locator('#calendarStorageWarning')).toHaveCount(0);
});


test('calendar IndexedDB background preserves invalid records until explicit reset', async ({ page }) => {
  await page.goto('/calendar.html');
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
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
  await page.reload();
  await expect(page.locator('#bgStatus')).toContainText('存储无法读取');
  await expect(page.locator('#bgPick')).toBeDisabled();
  await expect(page.locator('#bgReset')).toBeVisible();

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

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#bgReset').click();
  const cleared = await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('snowfall-calendar-photo-v1', 1);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('images', 'readonly');
      const get = tx.objectStore('images').get('background');
      get.onsuccess = () => { resolve(get.result ?? null); db.close(); };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  }));
  expect(cleared).toBeNull();
  await expect(page.locator('#bgPick')).toBeEnabled();
});


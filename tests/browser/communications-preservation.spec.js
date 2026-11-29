const { test, expect } = require('@playwright/test');

const COMM_KEY = 'little-phone-communications-v1';

test('startup preserves every imported contact and complete chat history regardless of KK migration marker', async ({ page }) => {
  const fixture = {
    kkOnlyMigrated: false,
    contacts: [
      { id: 'ayao', name: '阿遥', persona: 'legacy contact', messages: [{ id: 'a1', mine: false, text: 'legacy message', time: 1 }] },
      { id: 'role-imported-01', name: 'Imported OC', persona: 'non-KK role', messages: [{ id: 'r1', mine: true, text: 'first', time: 2 }, { id: 'r2', mine: false, text: 'second', time: 3 }] },
      { id: 'group-foreign', name: 'Imported group', group: true, members: ['A', 'B'], messages: [{ id: 'g1', mine: false, text: 'group history', time: 4 }] }
    ],
    profile: { name: 'Fixture User', account: 'fixture', status: 'online' }
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: COMM_KEY, value: fixture });
  await page.reload();

  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
  expect(stored.contacts.filter(contact => contact.id !== 'kk')).toEqual(fixture.contacts);
  expect(stored.contacts.some(contact => contact.id === 'kk')).toBe(true);
  expect(stored.contacts.find(contact => contact.id === 'role-imported-01').messages).toHaveLength(2);
  expect(stored.contacts.find(contact => contact.id === 'group-foreign').messages[0].text).toBe('group history');
  expect(stored.profile).toEqual(fixture.profile);
});

test('startup does not re-filter legacy contacts when the old KK-only migration marker is already set', async ({ page }) => {
  const fixture = {
    kkOnlyMigrated: true,
    contacts: [
      { id: 'kk', name: 'kk小助手', avatar: '❄', persona: 'helper', messages: [{ id: 'k1', mine: false, text: 'KK history', time: 1 }] },
      { id: 'ayao', name: '阿遥', persona: 'legacy', messages: [{ id: 'a1', mine: false, text: 'must survive', time: 2 }] },
      { id: 'role-any-origin', name: 'Any origin', persona: 'external', messages: [{ id: 'x1', mine: false, text: 'must survive too', time: 3 }] }
    ],
    profile: { name: 'Fixture User', account: 'fixture', status: '' }
  };

  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: COMM_KEY, value: fixture });
  await page.reload();

  const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), COMM_KEY);
  expect(stored.contacts.map(contact => contact.id)).toEqual(['kk', 'ayao', 'role-any-origin']);
  expect(stored.contacts.find(contact => contact.id === 'ayao').messages[0].text).toBe('must survive');
});


test('unreadable communications data is preserved and startup does not overwrite it', async ({ page }) => {
  const raw = JSON.stringify({
    contacts: [
      { id: 'valid-role', name: 'Valid role', messages: [{ text: 'keep this history' }] },
      { id: 'partial-role', name: 'Partial role', messages: 'unsupported-shape', importedPayload: { keep: true } }
    ],
    profile: { name: 'Fixture User', account: 'fixture', status: '' }
  });
  await page.goto('/index.html');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: COMM_KEY, value: raw });
  await page.reload();
  expect(await page.evaluate(key => localStorage.getItem(key), COMM_KEY)).toBe(raw);
});

const { test, expect } = require('@playwright/test');

test('profile detail can use the mask-owned reference editor after deferred scripts load', async ({ page }) => {
  await page.goto('/index.html');
  await page.evaluate(() => {
    localStorage.setItem('snowfall-char-profiles-v1', JSON.stringify([{
      id: 'profile-load-order-fixture',
      name: 'Load order fixture',
      gender: '',
      setting: 'Test only',
      image: '',
      commId: 'load_order_1',
      refs: [],
      face: ''
    }]));
  });
  await page.reload();

  const contracts = await page.evaluate(() => ({
    profiles: typeof window.snowfallProfiles,
    masks: typeof window.snowMasks,
    referenceEditor: typeof window.snowRefEditor
  }));
  expect(contracts).toEqual({
    profiles: 'object',
    masks: 'object',
    referenceEditor: 'function'
  });

  await page.evaluate(() => go('profiles'));
  await page.locator('#profileGrid .profile-card').click();
  await expect(page.locator('#profileDetailBody .profile-refs')).toBeVisible();
  await expect(page.locator('#profileDetailBody .mk-ref-add')).toBeVisible();
});

test('profile commId backfill is idempotent and preserves linked communications data', async ({ page }) => {
  const profile = {
    id: 'profile-linked-fixture',
    name: 'Linked profile',
    gender: 'unspecified',
    setting: 'Preserve profile metadata',
    image: '',
    refs: [{ id: 'ref-1', label: 'keep' }],
    face: '',
    customProfileField: { keep: ['unknown', 'metadata'] }
  };
  const contact = {
    id: 'external-linked-role',
    name: 'External role',
    persona: 'Fixture persona',
    messages: [{ mine: false, text: 'Keep this message', time: 123, customMessageField: 'preserve' }],
    unread: false,
    profileId: profile.id,
    commId: 'LEGACY001',
    customContactField: { preserve: true }
  };
  await page.goto('/index.html');
  await page.evaluate(({ profile, contact }) => {
    localStorage.setItem('snowfall-char-profiles-v1', JSON.stringify([profile]));
    localStorage.setItem('little-phone-communications-v1', JSON.stringify({
      contacts: [contact],
      profile: { name: 'Local user', account: 'local-user', status: '' },
      customRootField: 'preserve'
    }));
  }, { profile, contact });
  await page.reload();

  const first = await page.evaluate(() => ({
    profiles: JSON.parse(localStorage.getItem('snowfall-char-profiles-v1')),
    communications: JSON.parse(localStorage.getItem('little-phone-communications-v1'))
  }));
  const generatedId = first.profiles[0].commId;
  expect(generatedId).toMatch(/^[A-Za-z0-9_]{4,20}$/);
  expect(first.profiles[0].customProfileField).toEqual(profile.customProfileField);
  expect(first.communications.contacts.find(item => item.id === contact.id)).toMatchObject({
    profileId: profile.id,
    commId: contact.commId,
    messages: contact.messages,
    customContactField: contact.customContactField
  });
  expect(first.communications.customRootField).toBe('preserve');

  await page.reload();
  const second = await page.evaluate(() => JSON.parse(localStorage.getItem('snowfall-char-profiles-v1')));
  expect(second[0].commId).toBe(generatedId);
});

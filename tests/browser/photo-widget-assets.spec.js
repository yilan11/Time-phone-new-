const { test, expect } = require('@playwright/test');

const widgets = ['pw', 'pl', 'dc'];

async function assertLocalArt(locator, name, base) {
  await expect(locator).toHaveAttribute('src', '../snowfall-assets/line-art/' + name + '.png');
  await expect.poll(() => locator.evaluate(img => ({
    url: img.currentSrc,
    loaded: img.complete && img.naturalWidth > 0 && img.naturalHeight > 0
  }))).toEqual({
    url: new URL('snowfall-assets/line-art/' + name + '.png', base).href,
    loaded: true
  });
}

async function offlineFromOtherHosts(page, baseURL, prefix = '') {
  const origin = new URL(baseURL).origin;
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    // The local HTTP server serves the repo at /. Simulate a deployment
    // under a repository prefix without changing the browser's visible URL.
    if (prefix) {
      if (!url.pathname.startsWith(prefix + '/')) return route.abort();
      url.pathname = url.pathname.slice(prefix.length);
      const response = await route.fetch({ url: url.href });
      return route.fulfill({ response });
    }
    return route.continue();
  });
}

for (const name of widgets) {
  test(name + ' standalone art loads with all other hosts blocked', async ({ page, baseURL }) => {
    await offlineFromOtherHosts(page, baseURL);
    await page.goto('/widgets/' + name + '.html');
    await assertLocalArt(page.locator('img.art'), name, new URL('/', baseURL));
  });
}

for (const prefix of ['', '/Time-phone-new-']) {
  test('preview iframe art loads locally at ' + (prefix || '/'), async ({ page, baseURL }) => {
    await offlineFromOtherHosts(page, baseURL, prefix);
    await page.goto(prefix + '/widgets/index.html');
    for (const name of widgets) {
      const frame = page.frameLocator('iframe[src="' + name + '.html"]');
      await assertLocalArt(frame.locator('img.art'), name, new URL(prefix + '/', baseURL));
    }
  });
}

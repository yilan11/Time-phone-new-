const { test, expect } = require('@playwright/test');

test.use({
  browserName: 'chromium',
  viewport: { width: 392, height: 818 },
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; U; Android 13; zh-cn; M2102J2SC Build/TKQ1.221114.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/135.0.7049.79 Mobile Safari/537.36 XiaoMi/MiuiBrowser/18.9.70925',
  storageState: { cookies: [], origins: [] },
});

async function swipe(page, x1, y1, x2, y2) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: x1, y: y1, id: 0 }],
    });

    for (let step = 1; step <= 12; step += 1) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{
          x: x1 + (x2 - x1) * step / 12,
          y: y1 + (y2 - y1) * step / 12,
          id: 0,
        }],
      });
    }

    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await page.waitForTimeout(400);
  } finally {
    await session.detach();
  }
}

async function expectHorizontalDesktop(page) {
  const home = page.locator('#home');

  await expect(home).toHaveClass(/\bdesktop-home\b/);
  await expect.poll(() => home.evaluate(element =>
    getComputedStyle(element).overflowY
  )).not.toBe('auto');

  await expect.poll(() => page.evaluate(() =>
    window.snowfallDesktop.getLayout().pages
  )).toBeGreaterThanOrEqual(2);

  await page.evaluate(() => window.snowfallSplash?.skip());
  await page.waitForFunction(() => {
    const home = document.querySelector('#home');
    return home && !home.closest('[inert]');
  });

  const currentPage = () => page.evaluate(() =>
    window.snowfallDesktop.getLayout().current
  );

  await expect.poll(currentPage).toBe(0);
  await swipe(page, 330, 450, 60, 458);
  await expect.poll(currentPage).toBe(1);

  await swipe(page, 60, 458, 330, 450);
  await expect.poll(currentPage).toBe(0);

  const beforeVerticalSwipe = await currentPage();
  await swipe(page, 200, 650, 200, 200);
  await expect.poll(currentPage).toBe(beforeVerticalSwipe);
  await expect.poll(() => home.evaluate(element => element.scrollTop)).toBe(0);
}

test('fresh data + MiuiBrowser UA: desktop pages left/right, not vertical', async ({ page }) => {
  await page.goto('/index.html');
  await page.waitForFunction(() => window.snowfallDesktop);
  await expectHorizontalDesktop(page);
});

test('slow script: legacy vertical grid is never shown while loading', async ({ page }) => {
  await page.route('**/desktop.js*', async route => {
    await new Promise(resolve => setTimeout(resolve, 2500));
    await route.continue();
  });

  await page.goto('/index.html', { waitUntil: 'commit' });

  await expect.poll(() => page.evaluate(() => {
    const grid = document.querySelector('#home .app-grid');
    return {
      booting: document.documentElement.classList.contains('snow-boot'),
      visibility: grid ? getComputedStyle(grid).visibility : null,
    };
  }), {
    timeout: 2000,
    intervals: [25, 50, 100],
  }).toEqual({
    booting: true,
    visibility: 'hidden',
  });

  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(() => window.snowfallDesktop);
  await expect(page.locator('html')).not.toHaveClass(/\bsnow-boot\b/);
  await expectHorizontalDesktop(page);
});

test('widget module missing keeps legacy fallback usable', async ({ page }) => {
  await page.route('**/desktop-widgets.js*', route => route.fulfill({
    status: 200,
    contentType: 'application/javascript',
    body: '',
  }));

  await page.goto('/index.html');

  await expect(page.locator('html')).not.toHaveClass(/\bsnow-boot\b/);
  await expect(page.locator('#home .app-grid')).toHaveCSS('visibility', 'visible');
  expect(await page.evaluate(() =>
    typeof window.snowfallDesktop
  )).toBe('undefined');
});

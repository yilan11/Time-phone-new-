const { test, expect } = require('@playwright/test');

const widgets = [
  { path: '/widgets/pw.html', root: '.pw' },
  { path: '/widgets/pl.html', root: '.pl' },
  { path: '/widgets/dc.html', root: '.dc' }
];

for (const widget of widgets) {
  test(`photo widget behavior persists for ${widget.path}`, async ({ page }) => {
    await page.goto(widget.path);
    await expect(page.locator(widget.root)).toBeVisible();

    const input = page.locator(`${widget.root} label[data-k] input[type="file"]`).first();
    const imageKey = await input.evaluate(element => element.closest('label').dataset.k);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#123456"/></svg>';
    await input.setInputFiles({
      name: 'fixture.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(svg)
    });
    await expect.poll(() => page.evaluate(key => localStorage.getItem(key), imageKey))
      .toMatch(/^data:image\/jpeg;base64,/);

    const editable = page.locator(`${widget.root} [contenteditable="true"]`).first();
    if (await editable.count()) {
      const textKey = await editable.getAttribute('data-k');
      await editable.fill('架构测试文本');
      await expect.poll(() => page.evaluate(key => localStorage.getItem(key), textKey))
        .toBe('架构测试文本');
    }

    await page.reload();
    await expect.poll(() => page.evaluate(key => localStorage.getItem(key), imageKey))
      .toMatch(/^data:image\/jpeg;base64,/);
  });
}

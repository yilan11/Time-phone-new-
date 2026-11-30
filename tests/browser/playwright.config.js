const path = require('node:path');
const { defineConfig } = require('@playwright/test');
const repositoryRoot = path.resolve(__dirname, '../..');

module.exports = defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.js',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'functional-browser',
      testMatch: /^(?!.*responsive-layout\.spec\.js$).*\.spec\.js$/
    },
    {
      name: 'responsive-320x568',
      testMatch: '**/responsive-layout.spec.js',
      use: { viewport: { width: 320, height: 568 }, deviceScaleFactor: 1 }
    },
    {
      name: 'responsive-360x800',
      testMatch: '**/responsive-layout.spec.js',
      use: { viewport: { width: 360, height: 800 }, deviceScaleFactor: 1 }
    },
    {
      name: 'responsive-user-392x818',
      testMatch: '**/responsive-layout.spec.js',
      use: { viewport: { width: 392, height: 818 }, deviceScaleFactor: 1 }
    },
    {
      name: 'responsive-430x932',
      testMatch: '**/responsive-layout.spec.js',
      use: { viewport: { width: 430, height: 932 }, deviceScaleFactor: 1 }
    },
    {
      name: 'responsive-tablet-768x1024',
      testMatch: '**/responsive-layout.spec.js',
      use: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 1 }
    }
  ],
  webServer: {
    cwd: repositoryRoot,
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});

import { defineConfig } from '@playwright/test';

/**
 * Real-browser tests of the built website. Build it first:
 *   npm run recogniser && EXPO_BASE_URL=/calories-from-photo npx expo export --platform web
 *   npm run test:browser                       (add -- --project=phone for one kind of screen)
 * To test the published site instead, set SITE=https://…/calories-from-photo/
 */
const local = 'http://localhost:4180/calories-from-photo/';
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

export default defineConfig({
  testDir: './browser-tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 2,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  outputDir: './browser-tests/results',
  use: { baseURL: process.env.SITE ?? local, locale: 'en-US', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: process.env.SITE ? undefined : { command: 'node browser-tests/serve.mjs', url: local, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'phone', use: { browserName: 'chromium', ...phone } },
    { name: 'small-phone', testMatch: /covered/, use: { browserName: 'chromium', ...phone, viewport: { width: 320, height: 568 } } },
    { name: 'computer', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
    { name: 'phone-webkit', use: { browserName: 'webkit', ...phone, viewport: { width: 390, height: 664 } } },
  ],
});

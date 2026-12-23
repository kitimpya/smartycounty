import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180000,
  workers: 1,
  reporter: 'list',
  // CHROMIUM_PATH points at a browser that is already installed. Otherwise run "npx playwright install chromium".
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
});

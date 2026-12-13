import { defineConfig, devices } from '@playwright/test';

const port = 4455;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  // Locally the installed Chrome is used; CI installs Playwright's full Chromium,
  // because its default headless shell does not keep notifications.
  use: { baseURL: 'http://localhost:' + port, channel: process.env.CI ? 'chromium' : 'chrome' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: { command: 'npm run start -- -p ' + port, url: 'http://localhost:' + port + '/risk', reuseExistingServer: false },
});

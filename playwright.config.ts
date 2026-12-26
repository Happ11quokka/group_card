import { defineConfig, devices } from '@playwright/test';

// Tests run against the built page. PORT can be changed when 4317 is taken.
const port = Number(process.env.PORT ?? 4317);

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  reporter: [['list']],
  // everybody has seen the opening already, except in intro.spec.ts
  use: { storageState: { cookies: [], origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: 'saehae-hanjul:intro', value: '1' }] }] }, baseURL: `http://127.0.0.1:${port}`, channel: 'chrome', locale: 'ko-KR' },     // the Chrome installed on this machine
  projects: [
    { name: 'pc', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } },
  ],
  webServer: { command: `npm run build && npx vite preview --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false },
});

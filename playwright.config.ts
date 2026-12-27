import { cpus } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

// Tests run against the built page. PORT can be changed when 4317 is taken.
const port = Number(process.env.PORT ?? 4317);

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  // most of the time a page is waiting for a movement to end, so half of the processors carry it easily
  workers: Math.max(2, Math.min(6, cpus().length >> 1)),
  // room for a busy machine; a page that answers at once is not slowed down by it
  timeout: 90_000, expect: { timeout: 10_000 },
  reporter: [['list']],
  // everybody has seen the opening already, except in intro.spec.ts
  use: { storageState: { cookies: [], origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: 'saehae-hanjul:intro', value: '1' }] }] }, baseURL: `http://127.0.0.1:${port}`, locale: 'ko-KR' },     // the browser itself: tests/browser/test.ts
  projects: [
    { name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } },
  ],
  webServer: { command: `npm run build && npx vite preview --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`, url: `http://127.0.0.1:${port}`, reuseExistingServer: false },
});

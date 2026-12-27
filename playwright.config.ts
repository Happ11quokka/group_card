import { cpus } from 'node:os';
import { defineConfig, devices } from '@playwright/test';
import { TRYING } from './tests/browser/server';

// Tests run against the built pages and the real server. PORT can be changed when 4317 is taken.
const port = Number(process.env.PORT ?? 4317);

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  // most of the time a page is waiting for a movement to end, so half of the processors carry it easily
  workers: Math.max(2, Math.min(6, cpus().length >> 1)),
  // room for a busy machine; a page that answers at once is not slowed down by it
  timeout: 90_000, expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}`, locale: 'ko-KR' },     // the browser itself, and who has seen the opening already: tests/browser/test.ts
  projects: [
    { name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } },
  ],
  // one server with an empty database for everybody who only looks; whoever writes takes one of their own (`ownServer`)
  webServer: { command: 'npm run build && exec node dist-server/main.mjs', env: { ...TRYING, PORT: String(port) }, url: `http://127.0.0.1:${port}/api/health`, reuseExistingServer: false, gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 } },
});

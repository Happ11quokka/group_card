// The `test` of all specs here. It differs from Playwright's own in some things. A script error nobody caught fails the test that is
// running, whatever it looks at. Everybody has seen the opening of the demo already, except in intro.spec.ts. A test can have a server
// with an empty database for itself. And Chrome is spoken to over a socket instead of a pipe.
// Over the pipe Chrome now and then breaks off a long message (a screenshot) after exactly 64 KiB to begin the next one, and the test
// that is just running dies of "SyntaxError ... in JSON at position 65538". That hit about every third full run.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test as base, type Browser } from '@playwright/test';
import { ownServer, type Server, type Settings } from './server';

export * from '@playwright/test';

/** the Chrome installed on this machine; CHROME names another one */
const CHROME = process.env.CHROME ?? (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : 'google-chrome');
/** what Playwright itself starts Chrome with, as far as it matters to a page */
const SWITCHES = ['--headless', '--remote-debugging-port=0', '--no-startup-window', '--no-first-run', '--no-default-browser-check', '--disable-field-trial-config', '--disable-extensions', '--disable-sync',
  '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-breakpad', '--disable-popup-blocking', '--disable-back-forward-cache', '--disable-search-engine-choice-screen',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-hang-monitor', '--disable-ipc-flooding-protection', '--allow-pre-commit-input',
  '--disable-features=PaintHolding,HttpsUpgrades,MediaRouter,OptimizationHints,PreconnectToSearch', '--enable-features=CDPScreenshotNewSurface',
  '--force-color-profile=srgb', '--password-store=basic', '--use-mock-keychain', '--metrics-recording-only', '--hide-scrollbars', '--mute-audio',
  '--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'];

interface Mine {
  /** `test.use({ ownServer: {} })`: every test gets a server and an empty database for itself, with these settings. Needed by all that write. */
  ownServer: Settings | undefined;
  /** the server of this test; `restart` and `everything` only with `ownServer` */
  server: Server;
}
const common = () => { throw new Error('this server belongs to all tests: test.use({ ownServer: {} })'); };
export const test = base.extend<Mine, { browser: Browser }>({
  ownServer: [undefined, { option: true }],
  server: async ({ ownServer: settings }, use, info) => {
    if (settings) await ownServer(settings, use);
    else await use({ url: info.project.use.baseURL!, restart: common, everything: common });
  },
  baseURL: async ({ server }, use) => use(server.url),
  storageState: async ({ baseURL }, use) => use({ cookies: [], origins: [{ origin: baseURL!, localStorage: [{ name: 'saehae-hanjul:intro', value: '1' }] }] }),
  page: async ({ page }, use) => {
    const broken: string[] = []; page.on('pageerror', e => broken.push(e.stack ?? String(e)));
    await use(page); expect(broken, 'uncaught errors on the page').toEqual([]);
  },
  browser: [async ({ playwright, launchOptions }, use) => {
    const { ignoreDefaultArgs: without } = launchOptions, home = await mkdtemp(join(tmpdir(), 'saehae-chrome-')), chrome = spawn(CHROME, [...SWITCHES.filter(s => !(Array.isArray(without) && without.includes(s))), ...launchOptions.args ?? [], `--user-data-dir=${home}`], { stdio: ['ignore', 'ignore', 'pipe'] });
    const address = await new Promise<string>((ok, no) => {
      let said = ''; chrome.on('error', no); chrome.on('exit', () => no(new Error(`Chrome did not start: ${said}`)));
      chrome.stderr.on('data', d => { said += d; const found = /DevTools listening on (\S+)/.exec(said); if (found) ok(found[1]); });
    });
    const browser = await playwright.chromium.connectOverCDP(address);
    await use(browser);
    const gone = new Promise(done => chrome.on('exit', done)); await browser.close(); chrome.kill(); await gone; await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }, { scope: 'worker', timeout: 60_000 }],
});

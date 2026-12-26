// How long cutting out a photo takes, whether the page stays responsive and how much memory it needs.
// usage: node tools/photo-speed.mjs <url> <slowdown of the page itself; Chrome cannot slow down the worker that does the cutting> <photo>... 
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
const [url, rate, ...photos] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' }), root = await browser.newBrowserCDPSession();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), cdp = await page.context().newCDPSession(page);
const memory = async () => { const { processInfo } = await root.send('SystemInfo.getProcessInfo'); return Math.max(...processInfo.filter(p => p.type === 'renderer').map(p => Number(execFileSync('ps', ['-o', 'rss=', '-p', p.id])) / 1024)); };
await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
await page.getByRole('button', { name: '한 줄 남기기' }).tap(); await page.locator('[data-mind=바람]').tap(); await page.waitForTimeout(1200); await page.locator('[data-form=photo]').tap(); await page.waitForTimeout(500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(rate) });
const run = async (name, start) => {
  const before = await memory(); let peak = before; const watch = setInterval(async () => { peak = Math.max(peak, await memory().catch(() => 0)); }, 150);
  await page.evaluate(() => { const w = window; w.worst = 0; w.on = true; let last = performance.now(); const beat = () => { const n = performance.now(); w.worst = Math.max(w.worst, n - last); last = n; if (w.on) requestAnimationFrame(beat); }; beat(); });
  const t = Date.now(); await start(); await page.locator('.photo-tray.busy').waitFor(); const opened = Date.now() - t;
  await page.locator('.photo-tray:not(.busy)').waitFor({ timeout: 120000 }); const all = Date.now() - t; clearInterval(watch);
  const worst = await page.evaluate(() => { window.on = false; return Math.round(window.worst); });
  console.log(`${name}: photo on the paper after ${opened} ms, cut after ${all} ms, longest standstill ${worst} ms, memory ${Math.round(before)} -> ${Math.round(peak)} MB, "${await page.locator('#photo-state').textContent()}"`);
};
for (const p of photos) {
  await run(p.split('/').pop(), () => page.locator('#photo-file').setInputFiles(p));
}
await browser.close();

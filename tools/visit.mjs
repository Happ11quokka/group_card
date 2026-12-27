// Visits the demo of a deployed server like a first-time visitor on a phone and a desktop: write, pin, reveal, reload.
// usage: node tools/visit.mjs https://saehae-hanjul.up.railway.app/demo/ <out dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2), host = new URL(url).host;
const browser = await chromium.launch({ channel: 'chrome' });
let bad = false;
await Promise.all([['phone', 390, 844, 3, true], ['pc', 1440, 900, 1, false]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  const errors = [], others = []; let first = 0, open = true;
  page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && u.host !== host || r.method() !== 'GET') others.push(r.method() + ' ' + r.url()); });
  page.on('requestfinished', async r => { if (open) first += (await r.sizes()).responseBodySize; });
  const t = Date.now(); await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor(); const ready = Date.now() - t; await page.waitForTimeout(1200); await page.screenshot({ path: `${dir}/${name}-0-intro.png` });
  const skip = page.getByRole('button', { name: '건너뛰기' }); const intro = await skip.isVisible(); if (intro) await skip.click(); await page.waitForTimeout(1500); open = false;
  await page.locator('.intro').waitFor({ state: 'detached' });
  await page.screenshot({ path: `${dir}/${name}-1-open.png` });
  await page.locator('#write').click(); await page.getByText('제안', { exact: true }).first().click();
  await page.getByRole('textbox').first().fill('등본 한 장이면 다 되는 새해'); await page.waitForTimeout(1600); await page.screenshot({ path: `${dir}/${name}-2-write.png` });
  await page.getByRole('button', { name: '벽으로 가져가기' }).click(); const pin = page.getByRole('button', { name: '압정 꽂기' }); await pin.waitFor(); await page.waitForTimeout(1500); await page.screenshot({ path: `${dir}/${name}-2b-carry.png` }); await pin.click();
  await page.getByRole('button', { name: '병풍 전체 보기' }).waitFor({ timeout: 45000 }); await page.screenshot({ path: `${dir}/${name}-3-reveal.png` });
  const total = Math.round((Date.now() - t) / 1000);
  await page.reload(); await page.locator('#app[data-panels=ready]').waitFor(); const kept = await page.getByRole('button', { name: /내 한 줄/ }).first().isVisible();
  console.log(name, { intro, readyMs: ready, firstScreenMB: +(first / 1e6).toFixed(2), secondsToReveal: total, keptAfterReload: kept, errors, others }); bad ||= !kept || errors.length > 0 || others.length > 0;
}));
await browser.close(); process.exitCode = bad ? 1 : 0;

// Screenshots of the built page for looking at by eye.
// usage: npm run build && npx vite preview --port 4318 &   then   node tools/shots.mjs http://localhost:4318 <out dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, reducedMotion: 'reduce' });
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  await page.goto(url); await page.locator('#app:not([aria-busy])').waitFor();
  const shot = async n => { await page.waitForTimeout(250); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  await shot('near');
  const out = page.locator('#out');
  await out.click(); await shot('middle-1');
  await out.click(); await shot('middle-2');
  while (await out.isEnabled()) { await out.click(); await page.waitForTimeout(60); }
  await shot('panel');
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

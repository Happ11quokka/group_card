// Screenshots of the built page for looking at by eye.
// usage: npm run build && NODE_ENV=test PORT=4318 npm start &   then   node tools/shots.mjs http://localhost:4318/demo/ <out dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, reducedMotion: 'reduce' });
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  const shot = async n => { await page.waitForTimeout(250); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  const out = page.locator('#out'), toggle = page.locator('#toggle');
  await shot('near');
  await out.click(); await shot('middle');
  await toggle.click();
  await page.locator('#prev').click();                         // the visit starts at the second panel
  for (let i = 1; ; i++) {
    await shot(`panel-${i}`); await toggle.click(); await shot(`panel-${i}-near`); await toggle.click();
    if (i === 6) break;
    await page.locator('#next').click();
  }
  // halfway between one panel and the whole screen
  await page.locator('#stage').dispatchEvent('wheel', { clientX: width / 2, clientY: height / 2, deltaY: name === 'pc' ? 200 : 160, bubbles: true, cancelable: true });
  await shot('between'); await page.locator('#out').click(); await shot('whole');
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

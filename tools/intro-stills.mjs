// The upright first picture and the last pictures for the film of the opening, taken from the doors that the page moves itself.
// They land in the main checkout's assets-src/raw. usage: node tools/intro-stills.mjs <url of the built page>
import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';
const raw = `${dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim())}/assets-src/raw`;
const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, width, height] of [['wide', 1280, 720], ['tall', 540, 960]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  await page.route('**/intro/*.mp4', r => r.abort()); await page.goto(process.argv[2]); await page.locator('.intro').waitFor();
  const set = open => page.evaluate(open => {
    const box = document.querySelector('.intro').cloneNode(true), q = s => box.querySelector(s); document.body.replaceChildren(box);
    box.querySelectorAll('.intro-buttons, .intro-wait, .intro-dusk').forEach(e => e.remove());
    q('[data-part=left]').style.transform = `rotateY(${open * 82}deg)`; q('[data-part=right]').style.transform = `rotateY(${open * -82}deg)`;
    q('.intro-glare').style.opacity = open * 0.22; q('[data-part=light]').style.opacity = open;
  }, open);
  await set(1); await page.waitForTimeout(400); await page.screenshot({ path: `${raw}/intro-open-${name}.png` });
  if (name === 'tall') { await set(0); await page.screenshot({ path: `${raw}/intro-closed-tall.png` }); }
  await page.close();
}
await browser.close();

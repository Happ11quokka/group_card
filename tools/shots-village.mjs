// Screenshots of the village for looking at by eye: every place, a walk through all of it, and spots at the edges.
// usage: node tools/shots-village.mjs http://localhost:4318/village/ <out dir> [names of windows, e.g. phone,pc] [places|walk|edges] [나도요, e.g. 300] [folding screens, e.g. 3]
import { chromium } from '@playwright/test';
const [url, dir, only = 'phone,pc', what = 'places,walk,edges', metoo, screens = '1'] = process.argv.slice(2);
const WINDOWS = { pc: [1440, 900, 1], phone: [390, 844, 2], small: [280, 640, 2], side: [844, 390, 2], tablet: [820, 1180, 1], wide: [2560, 1080, 1] };
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
for (const name of only.split(',')) {
  const [width, height, deviceScaleFactor] = WINDOWS[name], page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch: name !== 'pc' });
  page.on('console', m => ['error', 'warning'].includes(m.type()) && console.log(`${name}: ${m.text()}`)); page.on('pageerror', e => console.log(`${name}: ${e}`));
  const shot = n => page.screenshot({ path: `${dir}/${name}-${n}.png` }), button = n => page.getByRole('button', { name: n, exact: true });
  const there = () => page.locator('#places [aria-current]').waitFor(); const rest = () => page.waitForTimeout(1500);
  if (metoo) await page.route('**/api/state', r => r.fulfill({ json: { open: true, until: 9e15, lines: Number(metoo), metoo: Number(metoo), filling: Number(screens), screens: Array.from({ length: Number(screens) }, (_, i) => i + 1), full: Array.from({ length: Number(screens) - 1 }, (_, i) => i + 1), perScreen: 738 } }));                // instead of what the server knows
  await page.goto(url); await page.locator('#village:not([aria-busy])').waitFor(); await page.waitForTimeout(700);
  if (what.includes('places')) { await rest(); await shot('gate'); for (const [n, f] of [['마당', 'yard'], ['사랑방', 'study']]) { await button(n).click(); await page.waitForTimeout(100); await there(); await rest(); await shot(f); } console.log(name, 'calls, triangles:', await page.locator('#scene').getAttribute('data-drawn')); }
  if (what.includes('walk')) {
    await button('대문').click(); await page.waitForTimeout(100); await there(); await rest(); let i = 0;
    for (const n of ['마당', '사랑방', '대문']) { await button(n).click(); await page.waitForTimeout(150); while (!await page.locator('#places [aria-current]').count()) { await shot(`walk-${String(++i).padStart(2, '0')}`); await page.waitForTimeout(250); } }
  }
  if (what.includes('edges')) for (const [n, keys] of [['left', ['ArrowLeft']], ['right', ['ArrowRight']], ['near', ['ArrowDown']], ['far', ['ArrowUp']]]) for (const start of ['대문', '마당', '사랑방']) {
    await button(start).click(); await page.waitForTimeout(100); await there(); for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(2600); await shot(`edge-${start === '대문' ? 'gate' : start === '마당' ? 'yard' : 'study'}-${n}`); for (const k of keys) await page.keyboard.up(k);
  }
  await page.close();
}
await browser.close();

// Frame rate while moving, on a phone-sized page with the processor slowed down. The graphics chip is NOT slowed down.
// usage: node tools/fps.mjs http://localhost:4318 [slow-down, default 6]
import { chromium } from '@playwright/test';
const [url, slow = '6'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
await page.addInitScript(() => {
  window.long = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true });
});
const t = Date.now(); await page.goto(url); await page.locator('#app:not([aria-busy])').waitFor(); const first = Date.now() - t;
await page.locator('#app[data-panels=ready]').waitFor();
console.log(`first panel ${first} ms, all six ${Date.now() - t} ms, long tasks`, await page.evaluate(() => window.long.join(' ')));
const run = (name, act) => page.evaluate(async ([name, act]) => {
  const stage = document.getElementById('stage'), gaps = []; let last = performance.now();
  const click = id => document.getElementById(id).click();
  if (act !== 'pan' && act !== 'look') click(act);
  for (let i = 0; i < 110; i++) {
    if (act === 'pan') stage.dispatchEvent(new KeyboardEvent('keydown', { key: i % 40 < 20 ? 'ArrowRight' : 'ArrowLeft' }));
    await new Promise(requestAnimationFrame); const now = performance.now(); gaps.push(now - last); last = now;
  }
  gaps.sort((a, b) => a - b); const mean = gaps.reduce((a, b) => a + b) / gaps.length;
  return `${name}: ${(1000 / mean).toFixed(0)} fps, slowest 5 % ${(1000 / gaps[Math.floor(gaps.length * .95)]).toFixed(0)} fps`;
}, [name, act]);
console.log(await run('moving among notes', 'pan'));
console.log(await run('notes to panel', 'toggle')); console.log(await run('moving at panel', 'pan'));
console.log(await run('panel to whole screen', 'whole')); await page.waitForTimeout(2500); console.log(await run('whole screen, pictures moving', 'look')); console.log(await run('whole screen to notes', 'toggle'));
await browser.close();

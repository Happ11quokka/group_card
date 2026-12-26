// Frame rate while the sheep walks through the whole village, what a frame costs, and how much was fetched. The graphics chip is NOT slowed down.
// usage: node tools/fps-village.mjs http://localhost:4318/village/ [slow-down of the processor, default 6] [나도요, e.g. 300]
import { chromium } from '@playwright/test';
const [url, slow = '6', metoo = '0'] = process.argv.slice(2), browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=metal'] });
for (const [name, width, height, deviceScaleFactor, rate] of [['phone', 390, 844, 3, Number(slow)], ['pc', 1440, 900, 2, 1]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch: name === 'phone' }), cdp = await page.context().newCDPSession(page); let bytes = 0;
  await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; }); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.route('**/api/state', r => r.fulfill({ json: { open: true, until: 9e15, lines: 1, metoo: Number(metoo), filling: 3, screens: [1, 2, 3], full: [1, 2], perScreen: 738 } }));
  const t = Date.now(); await page.goto(url); await page.locator('#village:not([aria-busy])').waitFor(); const first = Date.now() - t; await page.waitForTimeout(1500);
  const chip = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), i = gl.getExtension('WEBGL_debug_renderer_info'); return i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : '?'; });
  console.log(`${name}: ${width}x${height}, processor ${rate} times slower, ${chip}`); console.log(`  first look after ${first} ms, ${(bytes / 1e6).toFixed(2)} MB with everything`);
  for (const [button, title] of [['마당', 'gate to yard'], ['사랑방', 'yard to study'], ['대문', 'study to gate']]) console.log(`  ${title}:`, await page.evaluate(async name => {
    const gaps = []; [...document.querySelectorAll('#places button')].find(b => b.textContent === name).click(); let last = await new Promise(requestAnimationFrame);
    do { const now = await new Promise(requestAnimationFrame); gaps.push(now - last); last = now; } while (!document.querySelector('#places [aria-current]')); gaps.sort((a, b) => a - b);
    return `${(1000 * gaps.length / gaps.reduce((a, b) => a + b)).toFixed(0)} fps, slowest 5 % ${(1000 / gaps[Math.floor(gaps.length * .95)]).toFixed(0)} fps, drawn (calls, triangles) ${document.getElementById('scene').dataset.drawn}`;
  }, button)); await page.close();
}
await browser.close();

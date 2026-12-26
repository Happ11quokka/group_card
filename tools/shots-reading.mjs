// Screenshots of reading and stamping, for looking at by eye.
// usage: node tools/shots-reading.mjs <url of the built page> <existing dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' }), errors = [];
/** an own line, as the page stores it */
const own = { form: 'memo', paper: 'yellow', topics: [], stickers: [], mind: '제안', text: '등본 한 장이면 다 되는 새해가 오면 좋겠어요', id: 'shot-1', spot: { panel: 'tiger', x: 6.6, y: 10.2, rot: 0.04 }, at: 1 };
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  await page.addInitScript(l => localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines: [l] })), own);
  const shot = async (n, wait = 0) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  const tap = (x, y) => hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const press = async n => { const b = page.getByRole('button', { name: n, exact: true }); await (hasTouch ? b.tap() : b.click()); };
  /** examples well inside the screen, light and dark papers alike */
  const papers = () => page.locator('#notes li').evaluateAll((all, [w, h]) => all.map(li => { const r = li.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, text: li.textContent }; })
    .filter(p => p.x > 60 && p.x < w - 60 && p.y > 130 && p.y < h - 190 && p.w > 80), [width, height]);
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor(); await shot('1-wall', 400);
  let n = 0;
  for (const p of (await papers()).filter((_, i, a) => i % Math.ceil(a.length / 6) === 0)) {
    n++; await tap(p.x, p.y);
    if (n === 1) { await shot('2-taking-a', 60); await shot('2-taking-b', 60); }
    await shot(`3-reading-${n}`, 900);
    await press('나도요 도장 찍기');
    if (n === 1) { await shot('4-stamping-a', 230); await shot('4-stamping-b', 200); }
    await shot(`5-stamped-${n}`, 1800);
    await press('제자리로'); if (n === 1) await shot('6-going-back', 200);
    await page.waitForTimeout(1300);
  }
  await shot('7-wall-stamped', 300);
  await press('내 한 줄'); await shot('8-own-line', 1700);
  await press('떼어 내기'); await shot('9-falling', 300); await shot('9-taken-off', 900);
  await press('다시 붙이기'); await press('그림 보기'); await shot('10-picture', 2500);
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

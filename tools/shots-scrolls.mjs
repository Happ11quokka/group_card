// Screenshots of the hanging scrolls: on the wall, while one is pulled, open, written on, for looking at by eye.
// usage: node tools/shots-scrolls.mjs <url of the built page> <existing dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const shot = async (n, wait = 0, clip) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png`, clip }); };
  const button = n => page.getByRole('button', { name: n });
  const touchScroll = async n => { const b = await button(new RegExp(`^${n} 두루마리`)).boundingBox(), p = [b.x + b.width / 2, b.y + b.height / 2]; await (hasTouch ? page.touchscreen.tap(...p) : page.mouse.click(...p)); };
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  await shot('0-reading', 3200); await page.getByRole('button', { name: '그림 보기' }).click(); await shot('0-panel', 1600);
  await button('병풍 전체').click(); await shot('1-whole', 4300);
  const at = await button(/^땅 두루마리/).boundingBox();
  await shot('2-closed', 0, { x: Math.max(0, at.x - 12), y: at.y - 14, width: at.width + 24, height: at.height + 44 });
  // pulled by a hand that goes down slowly
  const x = at.x + at.width / 2, y = at.y + at.height * 0.85;
  const cdp = await page.context().newCDPSession(page), touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y]) => ({ x, y })) });
  const down = () => hasTouch ? touch('touchStart', [x, y]) : page.mouse.move(x, y).then(() => page.mouse.down());
  const to = (px, py) => hasTouch ? touch('touchMove', [px, py]) : page.mouse.move(px, py);
  await down();
  for (let i = 1; i <= 24; i++) { await to(x + i * 0.4, y + i * Math.min(5, (height - 30 - y) / 24)); await page.waitForTimeout(16); if (i === 9) await shot('3-pulled-a'); if (i === 15) await shot('3-pulled-b'); }
  await shot('3-pulled-c'); if (hasTouch) await touch('touchEnd'); else await page.mouse.up();
  await shot('4-let-go', 260); await shot('5-open', 1500); await page.keyboard.press('Home'); await shot('5-long', 1800);
  await button('이어 쓰기').click(); await page.getByRole('textbox').fill('저도 갈게요. 돗자리는 제가 챙길 테니 경사로 옆에서 만나요'); await shot('6-writing', 900);
  if (hasTouch) { await page.setViewportSize({ width, height: 500 }); await shot('6b-keyboard', 900); await page.setViewportSize({ width, height }); await page.waitForTimeout(500); }
  await button('제안 낙관 찍고 잇기').click(); await shot('7-written', 1300);
  await button('말아 두기').click(); await shot('8-closing', 230); await page.waitForTimeout(1500);
  for (const [i, n] of ['하늘', '물', '불'].entries()) { await touchScroll(n); await shot(`9-open-${i + 1}`, 1500); await page.keyboard.press('End'); await shot(`9-end-${i + 1}`, 1300); await button('말아 두기').click(); await page.waitForTimeout(1500); }
  await button('한 줄 남기기').click(); await button(/종이$/).click(); await shot('10-forms', 500); await button(/^두루마리/).click(); await shot('10-topics', 500);
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

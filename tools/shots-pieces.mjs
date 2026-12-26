// Screenshots of decorating a memo and a postcard, and of the wall, for looking at by eye.
// usage: node tools/shots-pieces.mjs <url> <existing dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const MEMO = '등본 한 장이면 다 되는 새해가 오면 좋겠어요';
const CARD = '이사하고 주소를 열두 군데나 바꿨어요. 번호표를 뽑고 기다리는 동안 떡국이 다 불었답니다. 새해에는 이사 신고 한 번으로 주소가 모두 바뀌면 좋겠어요. 창구 너머 분들도 새해 복 많이 받으세요! 😊';
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true], ['small', 360, 640, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const shot = async (n, wait = 0) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  const tap = async (name, exact = false) => { const b = page.getByRole('button', { name, exact }); await (hasTouch ? b.tap() : b.click()); };
  const pull = async (from, to) => {
    const at = t => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    if (hasTouch) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / 10)] });
      return () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 10 }); return () => page.mouse.up();
  };
  const middle = async l => { const b = await l.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const paper = async (x, y) => { const b = await page.locator('#own-paper').boundingBox(); return { x: b.x + b.width * x, y: b.y + b.height * y }; };
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  await shot('1-wall', 400);
  await tap('한 줄 남기기'); await shot('1b-mood-drawer', 600); await tap(/^제안/); await page.waitForTimeout(1200);
  await page.getByRole('textbox').fill(MEMO); await page.locator('#desk-go').focus();
  await tap('꾸미기'); await shot('2-memo-drawer', 400);
  await tap('복주머니', true); await shot('3-memo-one', 400);
  await tap('민원', true); await tap('서류 나르는 거북이', true); await tap('이모지', true); await tap('박수', true); await shot('4-memo-emoji', 400);
  let up = await pull(await middle(page.locator('.piece').last()), await paper(0.5, 0.5)); await shot('5-memo-moving', 150); await up(); await shot('6-memo-over-words', 400);
  up = await pull(await middle(page.locator('.knob')), await paper(1.0, 0.72)); await shot('7-memo-turning', 150); await up();
  await tap('떼기', true);
  await page.locator('[data-tray=paper]').click(); await shot('8-paper-drawer', 400);
  await page.locator('[data-form=scroll]').click(); await shot('8b-roll-drawer', 400); await page.locator('[data-tray=paper]').click();
  await page.locator('[data-form=postcard]').click(); await page.locator('[data-paper=white]').click(); await page.getByRole('textbox').fill(CARD.slice(0, 118)); await page.locator('#desk-go').focus(); await shot('9-postcard-written', 700);
  await tap('꾸미기'); await tap('기분', true); await tap('부글부글 주전자', true); await tap('새해', true);
  up = await pull(await middle(page.locator('[data-kind=tteokguk]')), await paper(0.62, 0.8)); await up(); await shot('10-postcard-decorated', 500);
  await tap('벽으로 가져가기'); await shot('11-in-hand', 1600);
  await tap('압정 꽂기'); await page.waitForTimeout(2500); await page.mouse.wheel(0, 0); await page.waitForTimeout(400); await shot('12-on-wall', 400);
  for (let i = 0; i < 2; i++) await tap('확대'); await shot('13-close', 700);
  await page.reload(); await page.locator('#app[data-panels=ready]').waitFor(); await tap('내 한 줄'); await shot('14-after-reload-in-hand', 1400); await tap('제자리로');
  await page.waitForTimeout(900); await page.evaluate(() => [...document.querySelectorAll('#notes li[data-sticker]:not([aria-hidden]) button')][4].click()); await shot('15-example-in-hand', 1500);
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

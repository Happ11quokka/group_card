// Screenshots of lighting a topic, answering a paper and the red threads, for looking at by eye.
// usage: node tools/shots-threads.mjs <url of the built page> <existing dir>
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' }), errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const shot = async (n, wait = 0) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  const press = async (n, exact = true) => { const b = page.getByRole('button', { name: n, exact }).first(); await (hasTouch ? b.tap() : b.click()); };
  const touch = async text => {
    const r = await page.locator('#notes li').evaluateAll((all, text) => { const b = all.filter(li => li.textContent.startsWith(text)).map(li => li.getBoundingClientRect()).find(b => b.x > 0 && b.right < innerWidth + 60 && b.y > 60); return { x: Math.min(innerWidth - 12, b.x + b.width / 2), y: b.y + b.height / 2 }; }, text);
    await (hasTouch ? page.touchscreen.tap(r.x, r.y) : page.mouse.click(r.x, r.y));
  };
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor(); await shot('01-threads-near', 500);
  await touch('저는 주차 자리'); await shot('02-in-the-hand', 1000);
  await press('#주차 이야기 모아 보기'); await shot('03-topic-lit-near', 700); await shot('04-light-running', 1100); await shot('05-topic-lit-whole', 3000);
  await press('하나씩 읽기'); await shot('06-lit-paper-near', 2400);
  await press('병풍 전체'); await page.waitForTimeout(2000); await press('원래대로'); await shot('07-as-before', 2200);
  await touch('저는 주차 자리'); await page.waitForTimeout(800); await press('이어 쓰기'); await shot('08-answering', 900);
  await press(/^바람/, false); await page.waitForTimeout(1000);
  await page.getByRole('textbox').fill('버스에서 내리면 바로 앞이래요 #주ㅊ'); await page.getByRole('textbox').press('End'); await shot('09-topics-offered', 300);
  await press('#주차'); await press('하양'); await shot('10-written', 600);
  await press('벽으로 가져가기'); await shot('11-carrying-a', 450); await shot('11-carrying-b', 1600);
  await press('압정 꽂기'); await shot('12-pinned', 900); await shot('13-moving-back', 3500);
  await press('건너뛰기'); await press('닫기'); await press('글 읽기'); await page.waitForTimeout(1600);
  await press('내 한 줄'); await shot('14-own-answer', 1800); await press(/^앞글로 가기/, false); await shot('15-along-the-thread', 500); await shot('16-arrived', 2400);
  await press('제자리로'); await press('그림 보기'); await shot('17-panel', 2200);
  await press('앞 폭', false); await page.waitForTimeout(1800); await press('글 읽기'); await page.waitForTimeout(1500);
  await page.evaluate(() => { const s = document.querySelector('#stage'); for (let i = 0; i < 3; i++) s.dispatchEvent(new WheelEvent('wheel', { deltaY: 130, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true, cancelable: true })); });
  const from = { x: width * 0.85, y: height * 0.5 };
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x - width * 0.55, from.y, { steps: 8 }); await page.waitForTimeout(200); await page.mouse.up(); await shot('18-across-panels', 900);
  await press('그림 보기'); await page.waitForTimeout(1500); await press('병풍 전체'); await shot('19-threads-far', 2600);
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

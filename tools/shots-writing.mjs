// Screenshots of every step of writing and pinning a line, for looking at by eye.
// usage: node tools/shots-writing.mjs <url of the built page> <existing dir> [paper] [mood] [text]
import { chromium } from '@playwright/test';
const [url, dir, paper = '노랑', mood = '제안', text = '등본 한 장이면 다 되는 새해가 오면 좋겠어요'] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const shot = async (n, wait = 0) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  const tap = async name => { const b = page.getByRole('button', { name }); await (hasTouch ? b.tap() : b.click()); };
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  await shot('1-wall', 300);
  await tap('한 줄 남기기'); await shot('2-desk', 700);
  await tap(new RegExp(`^${mood}`)); await shot('3-stamping', 530);
  await page.waitForTimeout(700);
  if (paper !== '노랑') await tap(paper); await shot('4-paper', 500);
  await page.getByRole('textbox').fill(text); await shot('5-written', 200);
  if (hasTouch) { await page.setViewportSize({ width, height: 500 }); await shot('5b-keyboard', 300); await page.setViewportSize({ width, height }); }
  await page.locator('#desk-go').focus();
  await tap('벽으로 가져가기'); await shot('6-on-the-way', 250); await shot('7-in-hand', 1200);
  const y = height * 0.45;
  await page.mouse.move(width / 2, y); await page.mouse.down(); await page.mouse.move(width * 0.72, y * 0.55, { steps: 15 }); await shot('7b-dragging', 350);
  await page.mouse.up(); await shot('7c-moved-to-fit', 900);
  await tap('복주머니'); await shot('7d-other-panel', 2000);
  await tap('압정 꽂기'); await shot('8-pin', 90); await shot('9-pinned', 2200); await tap('건너뛰기');
  await tap('닫기'); await shot('10-on-wall', 300);
  await tap('그림 보기'); await shot('11-picture', 2800); await tap('병풍 전체'); await shot('11b-whole', 2300);
  await tap('내 한 줄'); await shot('12-own-line', 1300);
  await tap('떼어 내기'); await shot('13-taken-off', 420);
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

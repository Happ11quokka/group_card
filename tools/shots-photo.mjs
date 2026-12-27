// Screenshots of a photo sticker from choosing to the wall, for looking at by eye.
// usage: node tools/shots-photo.mjs <url> <existing dir> <photo> [words] [second photo for a postcard]
import { chromium } from '@playwright/test';
const [url, dir, photo, words = '#산책 신청도 한 번에', second = photo] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true], ['small', 360, 640, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch });
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`));
  page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const shot = async (n, wait = 0) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); };
  const tap = async (name, exact = false) => { const b = page.getByRole('button', { name, exact }); await (hasTouch ? b.tap() : b.click()); };
  const done = () => page.locator('#photo-state', { hasText: '배경을 지웠어요' }).waitFor({ timeout: 60000 });
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:intro', '1'));                  // without the opening
  await page.goto(url); await page.locator('#app[data-panels=ready]').waitFor();
  await tap('한 줄 남기기'); await tap(/^바람/); await page.waitForTimeout(1200);
  await shot('1-forms'); await page.locator('[data-form=photo]').click(); await shot('2-choosing', 500);
  await page.locator('#photo-file').setInputFiles(photo); await page.locator('.photo-tray.busy').waitFor(); await shot('3-cutting', 350);
  await done(); await shot('4-cut', 900);
  await page.locator('[data-way=whole]').click(); await shot('5-whole', 800); await page.locator('[data-way=cut]').click();
  await page.getByRole('textbox').fill(words); await page.locator('#desk-go').focus(); await shot('6-words', 700);
  await tap('벽으로 가져가기'); await shot('7-in-hand', 1700);
  await tap('압정 꽂기'); await page.waitForTimeout(1900); await page.mouse.wheel(0, 0); await page.waitForTimeout(400); await shot('8-on-wall', 500);
  await tap('그림 보기'); await shot('9-one-picture', 1800); await tap('병풍 전체'); await shot('9b-whole-screen', 2600);
  await page.reload(); await page.locator('#app[data-panels=ready]').waitFor(); await tap('내 한 줄'); await shot('10-after-reload-in-hand', 1500);
  await tap('이미지 저장'); await page.locator('#share-image').waitFor(); await shot('10b-picture-to-send', 400); await page.locator('#share-image').screenshot({ path: `${dir}/${name}-10c-picture.png` }); await page.locator('#share-close').click(); await tap('제자리로'); await page.waitForTimeout(700);
  // as a piece on a postcard
  await tap('한 줄 남기기'); await tap(/^제안/); await page.waitForTimeout(1100); await page.locator('[data-form=postcard]').click(); await page.locator('[data-paper=blue]').click();
  await page.getByRole('textbox').fill('사진 한 장이면 신청이 끝나면 좋겠어요. 서류는 이제 그만!'); await page.locator('#desk-go').focus();
  await tap('꾸미기'); await tap('사진', true); await page.locator('#photo-file').setInputFiles(second); await done(); await shot('11-piece-on-postcard', 900);
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

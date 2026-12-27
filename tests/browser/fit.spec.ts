import { expect, test, type Page } from './test';

/** Width, height, and how large the letters of the device are. 640 x 360 and 720 x 450 are windows of 1280 x 720 and 1440 x 900 seen at twice their size. */
const SIZES: [number, number, string?][] = [[280, 653], [320, 568], [360, 640], [640, 360], [667, 375], [720, 450], [780, 360], [844, 390], [820, 1180], [1024, 768], [1280, 720], [2560, 1080], [390, 844, '200%'], [1440, 900, '200%'], [280, 653, '130%']];
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const LINE = { form: 'memo', paper: 'white', topics: [], stickers: [], mind: '바람', text: '꽃길 따라 가요 #주차', id: 'own-1', spot: { panel: 'tiger', x: 5.7, y: 10.5, rot: 0.03 }, at: 1000 };

/** Whatever lies on top of the wall: nothing covers anything else, nothing sticks out of the window. Only the note about the examples may be a line of the title. */
const clashes = (page: Page) => page.evaluate(() => {
  const KNOWN = '.title, .demo > *, .example, .tip, .hint, .walk, .means, .tools button, .chip, .roll-in, .lamp p, .lamp button, .hand-links > *, .hand-row button, .reveal p, .reveal button', seen = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('[hidden]');
  const all = [...document.querySelectorAll<HTMLElement>(KNOWN)]
    .filter(seen).map(e => {
      // of a line of words only the words count, not the empty room beside them
      const range = document.createRange(); range.selectNodeContents(e); const r = (e.tagName === 'P' ? range : e).getBoundingClientRect(); return { e, name: `${e.className || e.id || e.parentElement!.className} “${(e.textContent ?? '').trim().slice(0, 14)}”`, r };
    });
  // letters that do not fit into their own slip or button
  const cut = all.filter(({ e, r }) => { if (e.matches('.title, .roll-in, .follow')) return false; const range = document.createRange(); range.selectNodeContents(e); const w = range.getBoundingClientRect(); return w.left < r.left - 1 || w.right > r.right + 1; }).map(({ name }) => `${name} is cut off`);
  const found = all.filter(({ e, r }) => r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || (r.top < -1 && !e.matches('.roll-in'))).map(({ name }) => `${name} sticks out`).concat(cut);
  all.forEach((a, i) => all.slice(i + 1).forEach(b => {
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w < 2 || h < 2) return;
    const line = [a, b].find(o => o.e.matches('.example')), title = [a, b].find(o => o.e.matches('.title'));
    if (line && title && line.r.right <= title.r.right && line.r.bottom <= title.r.bottom) return;
    found.push(`${a.name} and ${b.name}`);
  }));
  // a slip that came later and that KNOWN does not name: it has a ground of its own and lies over the wall. The scrolls belong to the pictures, and the paper in the hand covers them on purpose
  const wall = '.stage, .panels, .scrolls, .hand, .hand-shade', strange = [...document.querySelectorAll<HTMLElement>('#app *')].filter(e => {
    if (!seen(e) || e.closest(`${KNOWN}, ${wall}`) || e.querySelector(KNOWN)) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && (s.backgroundImage !== 'none' || !/^rgba\(.*, 0\)$|^transparent$/.test(s.backgroundColor));
  }).map(e => `${e.id || e.className || `${e.tagName} in ${e.parentElement!.id || e.parentElement!.className}`} is not measured here: name it in KNOWN`);
  return found.concat(strange);
});

for (const [width, height, letters = '100%'] of SIZES) test(`nothing covers anything else in a window of ${width} x ${height}, letters ${letters}`, async ({ page, isMobile }) => {
  test.skip(isMobile, 'the size is all that counts here');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(line => localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines: [line] })), LINE);
  await page.setViewportSize({ width, height }); await page.goto('/demo/'); await page.evaluate(size => { document.documentElement.style.fontSize = size; dispatchEvent(new Event('resize')); }, letters); await page.locator('#app[data-panels=ready]').waitFor();
  const look = async (where: string) => { await page.waitForTimeout(60); expect.soft(await clashes(page), where).toEqual([]); };
  await look('the first moment');
  await button(page, '그림 보기').click(); await look('in front of a picture');
  await button(page, '모두 보기').click(); await look('the whole screen');
  await button(page, '글 읽기').click(); await expect(page.locator('#status')).toContainText('읽을 수 있는 거리');
  await page.locator('#notes li:not([aria-hidden]) button').first().press('Enter'); await expect(page.getByRole('dialog')).toBeVisible(); await look('an example in the hand');
  await button(page, /^나도요 도장/).click(); await look('stamped'); await page.keyboard.press('Escape');
  await button(page, '내 한 줄').click(); await look('an own line in the hand');
  await button(page, '#주차 이야기 모아 보기').click(); await look('a topic is lit'); await button(page, '모두 보기').click(); await look('a topic from afar'); await button(page, '원래대로').click();
  await button(page, '내 한 줄').click(); await button(page, '그림에서 찾기').click(); await expect(button(page, '그림 모두 보기')).toBeVisible(); await look('the picture with one’s own line'); await button(page, '닫기').click();
});

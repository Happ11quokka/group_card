import { expect, test, type Page } from './test';

const SIZES = [[360, 640], [667, 375], [780, 360], [844, 390], [820, 1180], [1024, 768], [1280, 720], [2560, 1080]] as const;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const LINE = { form: 'memo', paper: 'white', topics: [], stickers: [], mind: '바람', text: '꽃길 따라 가요 #주차', id: 'own-1', spot: { panel: 'tiger', x: 5.7, y: 10.5, rot: 0.03 }, at: 1000 };

/** Whatever lies on top of the wall: nothing covers anything else, nothing sticks out of the window. Only the note about the examples may be a line of the title. */
const clashes = (page: Page) => page.evaluate(() => {
  const all = [...document.querySelectorAll<HTMLElement>('.title, .demo > *, .example, .tip, .hint, .walk, .tools button, .chip, .roll-in, .lamp p, .lamp button, .hand-links > *, .hand-row button, .reveal p, .reveal button')]
    .filter(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('[hidden]')).map(e => {
      // of a line of words only the words count, not the empty room beside them
      const range = document.createRange(); range.selectNodeContents(e); const r = (e.tagName === 'P' ? range : e).getBoundingClientRect(); return { e, name: `${e.className || e.id || e.parentElement!.className} “${(e.textContent ?? '').trim().slice(0, 14)}”`, r };
    });
  const found = all.filter(({ e, r }) => r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || (r.top < -1 && !e.matches('.roll-in'))).map(({ name }) => `${name} sticks out`);
  all.forEach((a, i) => all.slice(i + 1).forEach(b => {
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top); if (w < 2 || h < 2) return;
    const line = [a, b].find(o => o.e.matches('.example')), title = [a, b].find(o => o.e.matches('.title'));
    if (line && title && line.r.right <= title.r.right && line.r.bottom <= title.r.bottom) return;
    found.push(`${a.name} and ${b.name}`);
  }));
  return found;
});

test('nothing covers anything else on any size of window', async ({ page, isMobile }) => {
  test.skip(isMobile, 'goes through all sizes by itself');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(line => localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines: [line] })), LINE);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height }); await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor();
    const look = async (where: string) => { await page.waitForTimeout(60); expect.soft(await clashes(page), `${width} x ${height}, ${where}`).toEqual([]); };
    await look('the first moment');
    await button(page, '그림 보기').click(); await look('in front of a picture');
    await button(page, '병풍 전체').click(); await look('the whole screen');
    await button(page, '글 읽기').click(); await expect(page.locator('#status')).toContainText('읽을 수 있는 거리');
    await page.locator('#notes li:not([aria-hidden]) button').first().press('Enter'); await expect(page.getByRole('dialog')).toBeVisible(); await look('an example in the hand');
    await button(page, /^나도요 도장/).click(); await look('stamped'); await page.keyboard.press('Escape');
    await button(page, '내 한 줄').click(); await look('an own line in the hand');
    await button(page, '#주차 이야기 모아 보기').click(); await look('a topic is lit'); await button(page, '병풍 전체').click(); await look('a topic from afar'); await button(page, '원래대로').click();
    await button(page, '내 한 줄').click(); await button(page, '그림에서 찾기').click(); await expect(button(page, '병풍 전체 보기')).toBeVisible(); await look('the picture with one’s own line'); await button(page, '닫기').click();
  }
});

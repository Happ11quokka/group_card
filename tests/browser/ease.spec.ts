import { expect, test, type Page } from './test';
import { contrast, readPng } from './pixels';

// Whoever sees badly, has a small phone, large letters or a screen reader (#25). That nothing covers anything else is in fit.spec.ts.
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const text = (page: Page) => page.getByRole('textbox', { name: '한 줄 쓰기' });
const TEXT = '등본 한 장이면 다 되는 새해';
const OWN = { form: 'memo', paper: 'white', topics: [], stickers: [], mind: '바람', text: '꽃길 따라 가요 #주차', id: 'own-1', spot: { panel: 'tiger', x: 5.7, y: 10.5, rot: 0.03 }, at: 1000 };

async function open(page: Page, lines: object[] = []) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(lines => { if (lines.length && !localStorage.getItem('saehae-hanjul:lines')) localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines })); }, lines);
  await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor();
}

/**
 * All words that are to be seen now: the size of their letters, and for buttons and links whether a finger's breadth of 44px answers
 * in both directions. The papers of the wall are left out: they are pictures, and each can be taken off and read large.
 */
const survey = (page: Page) => page.evaluate(() => {
  const small: string[] = [], thin: string[] = [], seen = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('.texts, .mine, .jokja[inert], .visually-hidden, .status, .skip');
  const walk = document.createTreeWalker(document.getElementById('app')!, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement!, words = n.textContent!.trim(), r = e.getBoundingClientRect();
    if (words && r.width > 1 && seen(e) && parseFloat(getComputedStyle(e).fontSize) < 13.99) small.push(`${words.slice(0, 16)}: ${getComputedStyle(e).fontSize}`);
  }
  for (const e of document.querySelectorAll<HTMLElement>('#app :is(button, a[href], label)')) {
    if (!seen(e) || (e as HTMLButtonElement).disabled || e.closest('[inert]') || e.matches('.piece') || (e.closest('.top') && e.closest('.reading'))) continue;          // a paper in the hand hides the title
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = (dx: number, dy: number) => { const at = document.elementFromPoint(x + dx, y + dy); return !!at && (e.contains(at) || at === e); };
    if (r.bottom < 0 || r.top > innerHeight || !hit(0, 0)) continue;                       // scrolled away, or under something else at the moment
    const reach = (dx: number, dy: number) => { let d = 0; while (d < 22 && hit(dx * (d + 1), dy * (d + 1))) d++; return d; };
    const wide = reach(-1, 0) + reach(1, 0), high = reach(0, -1) + reach(0, 1);
    if (wide < 42 || high < 42) thin.push(`${(e.getAttribute('aria-label') ?? e.textContent!).trim().slice(0, 16)}: ${wide} x ${high}`);
  }
  return { small, thin };
});

for (const [width, height] of [[280, 653], [390, 844], [1440, 900]]) test(`letters are large enough to read and buttons to press, ${width} wide`, async ({ page, isMobile }) => {
  test.skip(isMobile !== width < 800, 'once is enough'); await page.setViewportSize({ width, height }); await open(page, [OWN]);
  const look = async (where: string) => { await page.waitForTimeout(80); expect.soft(await survey(page), where).toEqual({ small: [], thin: [] }); };
  await look('the first moment');
  await button(page, '그림 보기').click(); await look('one picture'); await button(page, '모두 보기').click(); await look('all pictures');
  await button(page, /^땅 두루마리/).press('Enter'); await expect(button(page, '이어 쓰기')).toBeVisible(); await look('a roll'); await button(page, '이어 쓰기').click(); await look('writing on a roll');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await button(page, '글 읽기').click();
  await button(page, '내 한 줄').click(); await look('an own line'); await button(page, '#주차 이야기 모아 보기').click(); await look('a lit topic'); await button(page, '원래대로').click();
  await page.locator('#notes li:not([aria-hidden]) button').first().press('Enter'); await look('an example'); await button(page, '제자리로').click();
  await button(page, /가상의 예시예요.*안내/).click(); await look('about'); await page.keyboard.press('Escape');
  await button(page, '한 줄 남기기').click(); await look('the desk');
  for (const tab of ['도장', '종이', '꾸미기']) { await page.locator('.tabs').getByRole('button', { name: tab }).click(); await look(`the drawer ${tab}`); }
  await page.getByRole('button', { name: '이모지', exact: true }).click(); await look('emoji'); await page.getByRole('button', { name: '사진', exact: true }).click(); await look('photo');
  await page.locator('.tabs').getByRole('button', { name: '종이' }).click(); for (const form of [/^엽서/, /^메모지/]) { await button(page, form).click(); await look(String(form)); }
  await button(page, /^두루마리, 60자/).click(); await look('the rolls to choose from');
  await text(page).fill('전화는 010-1234-5678로'); await button(page, '붙일 자리 보기').click(); await expect(page.getByRole('alert')).toContainText('전화번호'); await look('something to mend');
  await text(page).fill(TEXT); await button(page, '붙일 자리 보기').click(); await button(page, /^제안/).click(); await expect(button(page, '여기에 붙이기')).toBeVisible(); await look('choosing a place');
  await button(page, '여기에 붙이기').click(); await expect(button(page, '그림 모두 보기')).toBeVisible(); await look('the finished picture');
});

test('the first thing one reads says what this is and how to begin', async ({ page }) => {
  await open(page); const tip = page.locator('#tip');
  await expect(tip).toBeInViewport({ ratio: 1 }); await expect(tip).toContainText('한 줄 남기기'); await expect(tip).toContainText('불편을 적어'); await expect(tip).toContainText('글이 모여 새해 그림이 돼요');
  await expect(button(page, '한 줄 남기기')).toBeInViewport({ ratio: 1 });
});

test('no word is left that only insiders know', async ({ page }) => {
  await open(page, [OWN]); const hard = /낙관|압정 꽂|접어 두|말아 두|벽으로 가져|\S 폭|병풍/;
  const said = () => page.evaluate(() => [...document.querySelectorAll('body *')].flatMap(e => [...['aria-label', 'aria-description', 'title', 'placeholder'].map(a => e.getAttribute(a) ?? ''), ...[...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent!)]).filter(t => t.trim()));
  expect((await said()).filter(t => hard.test(t))).toEqual([]);
  await button(page, '그림 보기').click(); await button(page, '모두 보기').click(); await expect(page.getByRole('status')).toContainText('모두 보여요'); expect((await said()).filter(t => hard.test(t))).toEqual([]);
  await button(page, '한 줄 남기기').click(); await button(page, '붙일 자리 보기').click(); await text(page).fill(TEXT); await button(page, '붙일 자리 보기').click(); expect((await said()).filter(t => hard.test(t))).toEqual([]);
  await button(page, /^제안/).click(); await expect(button(page, '여기에 붙이기')).toBeVisible(); expect((await said()).filter(t => hard.test(t))).toEqual([]);
});

test('letters follow the size that is set on the device', async ({ page }) => {
  await open(page); await button(page, '한 줄 남기기').click();
  const sizes = () => page.evaluate(() => ['.title h1', '#write', '.example', '.demo a', '#desk-go', '.tabs button', '.drawer b', '.drawer small', '#about-close', '.about p', '#carry-pin', '.hand-note', '#reveal-words', '.scroll-word'].map(q => parseFloat(getComputedStyle(document.querySelector(q)!).fontSize)));
  const before = await sizes(); await page.evaluate(() => { document.documentElement.style.fontSize = '125%'; }); const after = await sizes();
  after.forEach((size, i) => expect(size).toBeGreaterThan(before[i] * 1.2));
});

test('on small, low and enlarged windows one can write from beginning to end, and nothing is out of reach', async ({ page, isMobile }) => {
  test.skip(isMobile, 'goes through the sizes by itself'); test.setTimeout(120_000);
  for (const [width, height, letters] of [[280, 653, '100%'], [320, 568, '100%'], [360, 225, '100%'], [640, 360, '100%'], [720, 450, '100%'], [390, 844, '200%'], [280, 653, '200%']] as const) {
    const where = `${width} x ${height}, letters ${letters}`; await page.setViewportSize({ width, height }); await open(page); await page.evaluate(size => { localStorage.removeItem('saehae-hanjul:drafts'); document.documentElement.style.fontSize = size; dispatchEvent(new Event('resize')); }, letters);
    await button(page, '한 줄 남기기').click(); const box = (await text(page).boundingBox())!;
    expect.soft(box.width, where).toBeGreaterThan(100); expect.soft(box.x, where).toBeGreaterThanOrEqual(0); expect.soft(box.x + box.width, where).toBeLessThanOrEqual(width); expect.soft(box.y, where).toBeGreaterThanOrEqual(0); expect.soft(box.y + box.height, where).toBeLessThanOrEqual(height);
    await text(page).fill(TEXT); await text(page).blur();
    // whatever is on the desk can be brought into view, whole
    const wide = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('.desk :is(button, p, b, small, textarea)')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => e.getBoundingClientRect().right)) - innerWidth); expect.soft(await wide(), where).toBeLessThanOrEqual(0);
    for (const tab of ['도장', '종이', '꾸미기']) {
      await page.locator('.tabs').getByRole('button', { name: tab }).click();
      for (const b of await page.locator('.desk').getByRole('button').all()) if (await b.isVisible()) { await b.scrollIntoViewIfNeeded(); await expect.soft(b, `${where}: ${await b.getAttribute('aria-label') ?? await b.textContent()}`).toBeInViewport({ ratio: 0.95 }); }
      expect.soft(await wide(), where).toBeLessThanOrEqual(0);
    }
    await button(page, '붙일 자리 보기').click(); await button(page, /^제안/).click(); await button(page, '여기에 붙이기').click(); await expect(button(page, '그림 모두 보기')).toBeInViewport({ ratio: 1 }); await expect(button(page, '닫기')).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => localStorage.removeItem('saehae-hanjul:lines'));
  }
});

test('the names under the pictures never run into each other', async ({ page, isMobile }) => {
  test.skip(isMobile, 'goes through the sizes by itself'); await open(page); await button(page, '그림 보기').click(); await button(page, '모두 보기').click(); await expect(page.getByRole('status')).toContainText('모두 보여요');
  for (const [width, height, letters] of [[280, 653, '100%'], [320, 568, '100%'], [360, 640, '100%'], [390, 844, '100%'], [390, 844, '200%'], [640, 360, '100%'], [844, 390, '100%'], [1024, 768, '150%'], [1440, 900, '100%']] as const) {
    await page.setViewportSize({ width, height }); await page.evaluate(size => { document.documentElement.style.fontSize = size; dispatchEvent(new Event('resize')); }, letters); await page.waitForTimeout(120);
    const look = () => page.evaluate(() => {
      const all = [...document.querySelectorAll('.panels span, .scroll-names span')].filter(e => e.checkVisibility()).map(e => { const range = document.createRange(); range.selectNodeContents(e); return { name: e.textContent!, r: range.getBoundingClientRect() }; });
      const lower = [...document.querySelectorAll('.panels button')].map(b => ({ name: `the picture ${b.textContent}`, r: b.getBoundingClientRect() })), hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
      return { shown: all.length, over: all.flatMap((a, i) => [...all.slice(i + 1), ...lower].filter(b => hit(a.r, b.r)).map(b => `${a.name} and ${b.name}`)) };
    });
    await expect.soft.poll(async () => (await look()).over, { message: `${width} x ${height}, letters ${letters}`, timeout: 4000 }).toEqual([]); if (letters === '100%') expect.soft((await look()).shown, `${width} x ${height}`).toBe(10);
  }
});

test('what is written on a paper of any colour stands out, also before anything is written', async ({ page }) => {
  await open(page); await button(page, '한 줄 남기기').click(); await page.locator('.tabs').getByRole('button', { name: '종이' }).click(); await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  for (const paper of ['노랑', '빨강', '파랑', '하양', '검정']) {
    await button(page, paper).click(); await page.evaluate(() => (document.activeElement as HTMLElement).blur()); await page.waitForTimeout(80);
    const shot = readPng(await page.screenshot({ scale: 'css' })), b = (await page.locator('#own-paper').boundingBox())!;
    // the strongest strokes against the paper around them; thin letters are never drawn in their full colour
    expect.soft(contrast(shot, { x: b.x + b.width * 0.1, y: b.y + b.height * 0.24, width: b.width * 0.75, height: b.height * 0.3 }), paper).toBeGreaterThan(4);
  }
});

test('with a screen reader or the keyboard one gets past hundreds of lines to writing at once', async ({ page }) => {
  await open(page); expect(await page.locator('#notes li').count()).toBeGreaterThan(200);
  // the very first thing on the page
  await page.keyboard.press('Tab'); const skip = page.getByRole('link', { name: /건너뛰고 한 줄 쓰러 가기/ }); await expect(skip).toBeFocused(); await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter'); await expect(button(page, '한 줄 남기기')).toBeFocused(); await page.keyboard.press('Enter'); await expect(text(page)).toBeVisible();
  // on the desk the paper comes before everything one may add to it
  expect(await page.evaluate(() => { const b = document.querySelector('#line-text')!; return !!(b.compareDocumentPosition(document.querySelector('.tray')!) & Node.DOCUMENT_POSITION_FOLLOWING); })).toBe(true);
});

test('what one was writing is still there after a reload, and gone once it hangs', async ({ page }) => {
  const kept = () => page.evaluate(() => localStorage.getItem('saehae-hanjul:drafts'));
  await open(page); await button(page, '한 줄 남기기').click(); await text(page).fill(TEXT); await page.reload();
  await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue(TEXT); await expect(page.locator('#line-count')).toHaveText('24자 남았어요');
  // colour, shape, seal and stickers as well
  await button(page, /^바람/).click(); await button(page, /^엽서/).click(); await button(page, '하양').click(); await button(page, /꾸미기$/).click(); await page.getByRole('button', { name: '복주머니', exact: true }).click(); await page.reload();
  await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue(TEXT); await expect(button(page, '바람 도장. 바꾸기')).toBeVisible(); await expect(button(page, /^엽서/)).toHaveAttribute('aria-pressed', 'true'); await expect(button(page, '하양')).toHaveAttribute('aria-pressed', 'true'); await expect(button(page, /^복주머니, /)).toHaveCount(1);
  await button(page, '붙일 자리 보기').click(); await button(page, '여기에 붙이기').click(); await expect(button(page, '그림 모두 보기')).toBeVisible(); expect(await kept()).toBeNull();
  await page.reload(); await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue('');
});

test('words on a roll and the paper one goes on from are there again as well; something broken in the storage hurts nobody', async ({ page }) => {
  await open(page, [OWN]); await button(page, '내 한 줄').click(); await button(page, '이어 쓰기').click(); await text(page).fill('저도 같이 가요'); await page.reload(); await page.locator('#app[data-panels=ready]').waitFor();
  await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue('저도 같이 가요'); await expect(page.locator('#answering')).toContainText('꽃길 따라 가요'); await button(page, '닫기').click();
  const roll = page.getByRole('textbox', { name: '이어 쓰기' }), take = async () => { await button(page, '그림 보기').click(); await button(page, '모두 보기').click(); await button(page, /^땅 두루마리/).press('Enter'); await button(page, '이어 쓰기').click(); };
  await take(); await roll.fill('돗자리는 제가 챙길게요'); await page.reload(); await page.locator('#app[data-panels=ready]').waitFor(); await take(); await expect(roll).toHaveValue('돗자리는 제가 챙길게요');
  for (const bad of ['no json', '7', '[1]', '{"desk":3}', '{"desk":{"text":"남은 글","form":"plane","paper":1,"mind":"x","stickers":[null,{"kind":"tiger"}]}}']) {
    await page.evaluate(v => localStorage.setItem('saehae-hanjul:drafts', v), bad); await page.reload(); await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue(bad.includes('남은 글') ? '남은 글' : '');
  }
});

test('photos of a paper that does not hang yet are not kept, its words are', async ({ page }) => {
  await open(page); await button(page, '한 줄 남기기').click(); await page.locator('.tabs').getByRole('button', { name: '종이' }).click(); await button(page, /^사진, 20자/).click();
  await page.locator('#photo-file').setInputFiles('tests/browser/photos/dog-lying-with-place.jpg'); await expect(button(page, '원본 그대로')).toBeVisible(); await text(page).fill('우리 집 막내');
  await page.reload(); await button(page, '한 줄 남기기').click(); await expect(text(page)).toHaveValue('우리 집 막내'); await expect(button(page, /여기에 사진이 붙어요/)).toBeVisible();
});

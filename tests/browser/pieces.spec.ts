import { expect, test, type Page } from './test';
import { colorGap, readPng, shrink, type Picture } from './pixels';

const button = (page: Page, name: string | RegExp, exact = true) => page.getByRole('button', { name, exact });
const text = (page: Page) => page.getByRole('textbox', { name: '한 줄 쓰기' });
const live = (page: Page) => page.locator('#say');
const pieces = (page: Page) => page.getByRole('application', { name: '종이에 붙인 스티커' }).getByRole('button');
const mine = (page: Page) => page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button');
type P = { x: number; y: number };

/** Desk with a written paper, drawer with the pieces open. */
async function desk(page: Page, { words = '올해는 한 번에 통과!', paper = '하양', postcard = false, calm = true } = {}) {
  if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo/'); await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click();
  if (postcard) await button(page, /^엽서/).click();
  await button(page, paper).click(); await text(page).fill(words); await button(page, /꾸미기$/).click();
}
const middle = async (l: ReturnType<Page['locator']>): Promise<P> => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** A point of the paper on the desk, 0..1 both ways. */
const on = async (page: Page, x: number, y: number): Promise<P> => { const b = (await page.locator('#own-paper').boundingBox())!; return { x: b.x + b.width * x, y: b.y + b.height * y }; };
/** One finger on the phone, the mouse on the PC. */
async function pull(page: Page, isMobile: boolean, from: P, to: P) {
  const at = (t: number) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  if (!isMobile) { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); return; }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i / 8)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const look = async (page: Page) => { await page.waitForTimeout(80); return readPng(await page.screenshot({ scale: 'css' })); };
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('saehae-hanjul:lines')!).lines[0]);
async function pin(page: Page) {
  await button(page, '붙일 자리 보기').click(); await button(page, '여기에 붙이기').click();
  await expect(page.getByText(/^붙였어요\./).first()).toBeVisible();
  await page.getByRole('group', { name: /종이 벽/ }).dispatchEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true });     // no reveal scene here
  await expect(button(page, '한 줄 남기기')).toBeVisible();
}

test('pieces are stuck on, moved, turned, sized and taken off with one finger or the mouse', async ({ page, isMobile }) => {
  await desk(page);
  await button(page, '호랑이').click(); await expect(pieces(page)).toHaveCount(1);
  await expect(live(page)).toContainText('호랑이를');
  // move
  let to = await on(page, 0.25, 0.22); await pull(page, isMobile, await middle(pieces(page)), to);
  let at = await middle(pieces(page)); expect(Math.hypot(at.x - to.x, at.y - to.y)).toBeLessThan(6);
  await expect(pieces(page)).toHaveAccessibleName('호랑이, 왼쪽 위');
  // the corner turns and sizes at once: from the lower right to straight below and further out
  const side = () => pieces(page).evaluate((b: HTMLElement) => ({ w: b.offsetWidth, turn: Number(/rotate\((.+)rad\)/.exec(b.getAttribute('style')!)![1]) }));
  const before = await side(); await pull(page, isMobile, await middle(page.locator('.knob')), { x: at.x, y: at.y + before.w * 1.2 });
  const after = await side(); expect(after.w).toBeGreaterThan(before.w * 1.25); expect(Math.abs(after.turn - before.turn)).toBeGreaterThan(0.5);
  at = await middle(pieces(page)); expect(Math.hypot(at.x - to.x, at.y - to.y)).toBeLessThan(6);
  // straight out of the drawer onto the paper
  await button(page, '이모지').click(); to = await on(page, 0.6, 0.8); await pull(page, isMobile, await middle(button(page, '박수')), to);
  await expect(pieces(page)).toHaveCount(2); at = await middle(pieces(page).last()); expect(Math.hypot(at.x - to.x, at.y - to.y)).toBeLessThan(14);
  // a touch beside the pieces lets go and does not open the keyboard
  const free = await on(page, 0.75, 0.5); await page.mouse.click(free.x, free.y);
  await expect(button(page, '떼기')).toBeHidden(); await expect(text(page)).not.toBeFocused();
  const clap = await middle(pieces(page).last()); await page.mouse.click(clap.x, clap.y); await button(page, '떼기').click();
  await expect(pieces(page)).toHaveCount(1); await expect(live(page)).toContainText('박수 이모지를 떼어 냈어요');
});

test('two fingers size and turn a piece', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a touch screen');
  await desk(page); await button(page, '조각보 하트').isHidden(); await button(page, '기분').click(); await button(page, '조각보 하트').click();
  const box = () => pieces(page).evaluate((b: HTMLElement) => ({ w: b.offsetWidth, turn: Number(/rotate\((.+)rad\)/.exec(b.getAttribute('style')!)![1]) }));
  const c = await middle(pieces(page)), was = await box(), cdp = await page.context().newCDPSession(page);
  const two = (r: number, a: number) => [{ x: c.x + 12 * Math.cos(a), y: c.y + 12 * Math.sin(a), id: 0 }, { x: c.x + r * Math.cos(a), y: c.y - r * Math.sin(a) - 30, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [two(40, 0)[0]] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(40, 0) });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(40 + i * 6, i * 0.12) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const now = await box(); expect(now.w).toBeGreaterThan(was.w * 1.2); expect(Math.abs(now.turn - was.turn)).toBeGreaterThan(0.2);
  await expect(pieces(page)).toHaveCount(1);
});

test('pieces can be used with the keyboard alone', async ({ page }) => {
  await desk(page); await button(page, '복주머니').focus(); await page.keyboard.press('Enter');
  await expect(live(page)).toContainText('복주머니를');
  await pieces(page).focus(); const from = await middle(pieces(page));
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
  expect((await middle(pieces(page))).y).toBeLessThan(from.y - 20); await expect(live(page)).toContainText('옮겼어요');
  const wide = () => pieces(page).evaluate((b: HTMLElement) => b.offsetWidth), was = await wide();
  await page.keyboard.press('+'); expect(await wide()).toBeGreaterThan(was); await expect(live(page)).toContainText('크게 했어요');
  await page.keyboard.press('-'); await page.keyboard.press(']'); await expect(live(page)).toContainText('도 돌아가 있어요');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toBeVisible();      // only lets go of the piece
  await pieces(page).focus(); await page.keyboard.press('Delete'); await expect(pieces(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
});

test('words stay readable on top of a large piece', async ({ page, isMobile }) => {
  for (const paper of ['하양', '파랑']) {
    await desk(page, { paper, words: '등본 한 장이면 다 되는 새해' });
    const b = (await page.locator('#own-paper').boundingBox())!, area = { x: b.x + b.width * 0.12, y: b.y + b.height * 0.22, width: b.width * 0.66, height: b.height * 0.44 };
    const bare = await look(page);
    await button(page, '호랑이').click(); await pull(page, isMobile, await middle(pieces(page)), await on(page, 0.45, 0.45));
    for (let i = 0; i < 7; i++) await button(page, '크게').click();
    await button(page, '이모지').click(); await page.locator('#desk-title').click({ force: true }).catch(() => {});
    await page.keyboard.press('Escape'); const full = await look(page);
    const changed = (p: Picture, q: Picture, i: number) => Math.hypot(...[0, 1, 2].map(k => p.rgb[i * 3 + k] - q.rgb[i * 3 + k])) > 0.25;
    const light = (i: number) => bare.rgb[i * 3] * 0.3 + bare.rgb[i * 3 + 1] * 0.59 + bare.rgb[i * 3 + 2] * 0.11;
    let ring = 0, spoiled = 0, covered = 0, all = 0;
    for (let y = Math.ceil(area.y); y < area.y + area.height; y++) for (let x = Math.ceil(area.x); x < area.x + area.width; x++) {
      const i = y * bare.width + x, ink = (j: number) => paper === '하양' ? light(j) < 0.4 : light(j) > 0.75; all++; if (changed(bare, full, i)) covered++;
      if (ink(i) || ![1, -1, bare.width, -bare.width].some(d => ink(i + d))) continue;
      ring++; if (changed(bare, full, i)) spoiled++;
    }
    expect(ring).toBeGreaterThan(200); expect(covered / all).toBeGreaterThan(0.12);      // there really is a sticker below
    expect(spoiled / ring).toBeLessThan(0.05);                                            // and the paper still shows around every letter
    await page.evaluate(() => localStorage.removeItem('saehae-hanjul:drafts'));           // the next paper starts empty
  }
});

test('a decorated postcard with 120 letters hangs on the wall and is the same after a reload', async ({ page, isMobile }) => {
  const words = '이사하고 주소를 열두 군데나 바꿨어요. '.repeat(6).slice(0, 119) + '끝';
  await desk(page, { words, postcard: true, paper: '노랑' });
  await button(page, /종이$/).click(); await expect(page.locator('#line-count')).toHaveText('0자 남았어요'); await button(page, /꾸미기$/).click();
  await button(page, '민원').click(); await button(page, '통과 도장').click(); for (let i = 0; i < 3; i++) await button(page, '크게').click();
  await button(page, '이모지').click(); await button(page, '빨간 하트').click(); await page.keyboard.press('Escape');
  const table = await look(page), a = (await page.locator('#own-paper').boundingBox())!;
  await pin(page);
  const line = await stored(page); expect(line.form).toBe('postcard'); expect([...line.text]).toHaveLength(120);
  expect(line.stickers.map((s: { kind: string }) => s.kind)).toEqual(['pass', 'emoji:❤️']);
  await expect(mine(page)).toHaveAccessibleDescription('꾸민 것: 통과 도장, 빨간 하트 이모지');
  const close = async () => { await button(page, '내 한 줄', false).first().click(); await button(page, '제자리로').click(); if (!isMobile) await button(page, '확대').click(); await page.waitForTimeout(300); return { p: await look(page), b: (await mine(page).boundingBox())! }; };
  const wall = await close(); expect(wall.b.width / wall.b.height).toBeGreaterThan(1.3);      // hangs a little askew
  expect(colorGap(shrink(table, a, 24, 16), shrink(wall.p, wall.b, 24, 16))).toBeLessThan(0.13);
  await page.reload(); const again = await close();
  expect(colorGap(shrink(wall.p, wall.b, 24, 16), shrink(again.p, again.b, 24, 16))).toBeLessThan(0.03);
});

test('the seal on the desk is the whole mood seal', async ({ page }) => {
  await desk(page); const p = await look(page), b = (await page.locator('#seal').boundingBox())!;
  const red = (x: number, y: number) => { const i = (Math.round(b.y + b.height * y) * p.width + Math.round(b.x + b.width * x)) * 3; return p.rgb[i] - p.rgb[i + 1] > 0.35; };
  // a square stone: red up to its four corners
  let corners = 0; for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if ([0.08, 0.11, 0.14].some(d => red(cx ? 1 - d : d, cy ? 1 - d : d))) corners++;
  expect(corners).toBe(4);
});

test('changing between memo and postcard keeps words and pieces', async ({ page }) => {
  await desk(page, { words: '가'.repeat(60), postcard: true }); await button(page, '붉은 양').click();
  await button(page, /종이$/).click(); await button(page, /^메모지/).click();
  await expect(pieces(page)).toHaveCount(1); await expect(page.locator('#line-count')).toHaveText('20자 넘었어요');
  await button(page, '붙일 자리 보기').click(); await expect(page.getByRole('alert')).toContainText('20자만 줄여 주세요. 40자까지');
});

test('the examples on the wall carry stickers as well', async ({ page }) => {
  await page.goto('/demo/'); await expect(button(page, '한 줄 남기기')).toBeVisible();
  const kinds = await page.locator('#notes li[data-sticker]').evaluateAll(l => l.map(e => (e as HTMLElement).dataset.sticker));
  expect(kinds.length).toBeGreaterThan(60); expect(new Set(kinds).size).toBe(24);
});

test('the knob of a piece at the lower edge does not cover the names of the steps', async ({ page, isMobile }) => {
  await desk(page); await button(page, '호랑이').click(); const steps = page.locator('.tabs button');
  for (const x of [0.12, 0.3, 0.5]) {
    await pull(page, isMobile, await middle(pieces(page)), await on(page, x, 0.93)); await page.waitForTimeout(250); const k = (await page.locator('.knob').boundingBox())!;
    for (const s of await steps.all()) { const b = (await s.boundingBox())!; expect(k.x >= b.x + b.width || k.x + k.width <= b.x || k.y >= b.y + b.height || k.y + k.height <= b.y, `${x}: ${await s.textContent()}`).toBe(true); }
  }
});

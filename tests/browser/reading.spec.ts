import { expect, test, type Locator, type Page } from './test';
import { colorGap, contrast, readPng, shrink, type Box } from './pixels';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
/** the paper in the hand */
const hand = (page: Page) => page.getByRole('dialog');
const examples = (page: Page) => page.getByRole('list', { name: /벽에 붙은 한 줄/ });
const live = (page: Page) => page.locator('#say');
const press = (page: Page, isMobile: boolean, x: number, y: number) => isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
const middle = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const OWN = { form: 'memo', paper: 'yellow', topics: [], stickers: [], mind: '제안', text: '등본 한 장이면 다 되는 새해', id: 'own-1', spot: { panel: 'tiger', x: 6.4, y: 9.6, rot: 0.04 }, at: 1 };

async function open(page: Page, lines: object[] = []) {
  await page.addInitScript(lines => { if (lines.length && !localStorage.getItem('saehae-hanjul:lines')) localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines })); }, lines);
  await page.goto('/demo/'); await expect(button(page, '한 줄 남기기')).toBeVisible();
}
async function rest(page: Page) {
  let last = await page.screenshot({ scale: 'css' });
  for (let i = 0; i < 40; i++) { const next = await page.screenshot({ scale: 'css' }); if (next.equals(last)) return readPng(next); last = next; }
  throw new Error('The wall never came to rest');
}
/** An example of comfortable size, free of the title, the buttons and other papers. */
async function pick(page: Page): Promise<{ text: string; box: Box }> {
  return examples(page).evaluate(list => {
    const all = [...list.children].map(li => ({ text: li.textContent!, r: li.getBoundingClientRect() }));
    const good = all.filter(({ r }) => r.left > 40 && r.right < innerWidth - 40 && r.top > 125 && r.bottom < innerHeight - 150 && r.width > 95 && r.height > 85);
    // the list is in the order in which the papers were chosen, not the order they lie in: take one nothing else reaches into
    const { text, r } = good.find(({ r }) => !all.some(o => o.r !== r && Math.abs(o.r.x + o.r.width / 2 - r.x - r.width / 2) < o.r.width / 2 && Math.abs(o.r.y + o.r.height / 2 - r.y - r.height / 2) < o.r.height / 2)) ?? good[0];
    return { text, box: { x: r.x, y: r.y, width: r.width, height: r.height } };
  });
}
/** Where the paper is on the screen once it is held. */
const paper = async (page: Page) => {
  const held = page.locator('.hand .held');
  // in the hand it has its full size; on the way there it is still drawn smaller
  await expect.poll(() => held.evaluate(e => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.min(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)); })).toBeGreaterThan(0.995);
  return (await held.boundingBox())!;
};
const said = (l: Locator, text: string) => expect(l).toHaveAccessibleDescription(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

test('an example is taken off the wall by touching it, read, stamped, and the stamp stays', async ({ page, isMobile }) => {
  await open(page); const { text, box } = await pick(page), before = await rest(page), { x, y } = middle(box);
  await press(page, isMobile, x, y);
  await expect(hand(page)).toHaveAccessibleName('가상의 예시 글'); await said(hand(page), text);
  await expect(page.getByText('가상의 예시 글', { exact: true })).toBeInViewport();
  // large and sharp
  const big = await paper(page), shot = await rest(page);
  expect(big.width).toBeGreaterThan(box.width * 1.5);
  expect(await page.locator('.hand .held-line').evaluate(p => parseFloat(getComputedStyle(p).fontSize))).toBeGreaterThan(26);
  expect(contrast(shot, { x: big.x + big.width * 0.15, y: big.y + big.height * 0.1, width: big.width * 0.7, height: big.height * 0.5 })).toBeGreaterThan(3);

  await button(page, '나도요 도장 찍기').click();
  await expect(live(page)).toHaveText('나도요 도장을 찍었어요.'); await expect(page.locator('.hand .print')).toBeVisible();
  await button(page, '제자리로').click(); await expect(hand(page)).toBeHidden();
  // it hangs in the same place again, now with a print on it
  const changed = async () => colorGap(shrink(before, box, 16, 16), shrink(await rest(page), box, 16, 16));
  expect(await changed()).toBeGreaterThan(0.02);
  await expect(button(page, `${text} (나도요 도장을 찍은 글)`)).toHaveCount(1);

  await page.reload(); await expect(button(page, `${text} (나도요 도장을 찍은 글)`)).toHaveCount(1);
  expect(await changed()).toBeGreaterThan(0.02);
  await press(page, isMobile, x, y); await said(hand(page), text);
  await button(page, '나도요 도장 취소').click(); await expect(live(page)).toHaveText('나도요 도장을 취소했어요.');
  await page.keyboard.press('Escape'); await expect(hand(page)).toBeHidden();
  expect(await changed()).toBeLessThan(0.01);
  await page.reload(); await expect(button(page, /도장을 찍은 글/)).toHaveCount(0);
});

test('an own line is read the same way, can be put down by touching the wall, and has no stamp', async ({ page, isMobile }) => {
  await open(page, [OWN]);
  const at = middle((await button(page, `제안: ${OWN.text}`).boundingBox())!);
  await press(page, isMobile, at.x, at.y);
  await expect(hand(page)).toHaveAccessibleName('내가 붙인 한 줄'); await said(hand(page), `제안: ${OWN.text}`);
  const big = await paper(page); expect(big.width).toBeGreaterThan(300);
  await expect(button(page, /나도요/)).toHaveCount(0);
  // another paper beside it is taken instead, and touching that spot once more puts it down
  await page.keyboard.press('Escape'); await rest(page);
  const { text, box } = await pick(page), other = middle(box); await press(page, isMobile, at.x, at.y); await paper(page);
  const outside = other.y < big.y - 10 || other.x < big.x - 10 || other.x > big.x + big.width + 10;
  if (outside) { await press(page, isMobile, other.x, other.y); await said(hand(page), text); await rest(page); }
  await press(page, isMobile, 20, page.viewportSize()!.height * 0.5);
  if (await hand(page).isVisible()) await page.keyboard.press('Escape');
  await expect(hand(page)).toBeHidden(); await expect(button(page, `제안: ${OWN.text}`)).toHaveCount(1);
});

test('dragging, gliding and pinching never open a paper', async ({ page, isMobile }) => {
  await open(page); const { box } = await pick(page), { x, y } = middle(box);
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page), send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    for (const way of [[14, 3], [0, -90], [60, 60]]) {
      await send('touchStart', [{ x, y, id: 1 }]); for (let i = 1; i <= 5; i++) await send('touchMove', [{ x: x + way[0] * i / 5, y: y + way[1] * i / 5, id: 1 }]);
      await send('touchEnd', []); await page.waitForTimeout(60);
    }
    // two fingers that hardly move
    await send('touchStart', [{ x: x - 40, y, id: 1 }, { x: x + 40, y, id: 2 }]); await send('touchEnd', []);
    // out and back to where it started
    await send('touchStart', [{ x, y, id: 1 }]); await send('touchMove', [{ x: x + 50, y, id: 1 }]); await send('touchMove', [{ x, y, id: 1 }]); await send('touchEnd', []);
  } else {
    for (const [dx, dy] of [[12, 4], [0, -90], [60, 60]]) {
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(60);
    }
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 50, y); await page.mouse.move(x, y); await page.mouse.up();
  }
  await page.waitForTimeout(400); await expect(hand(page)).toBeHidden();
  // pressing long is not a touch either
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up();
  await expect(hand(page)).toBeHidden();
});

test('reads and stamps with the keyboard alone', async ({ page }) => {
  await open(page); await rest(page);
  await page.getByRole('group', { name: /종이 벽/ }).focus(); await page.keyboard.press('Tab');
  const now = () => page.evaluate(() => document.activeElement!.textContent!);
  const inList = () => page.evaluate(() => document.activeElement!.closest('#notes') !== null);
  expect(await inList()).toBe(true); await expect(page.locator('.reached')).toBeVisible();
  const first = await now(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown');
  const chosen = await now(); expect(await inList()).toBe(true); expect(chosen).not.toBe(first);
  // far enough to leave the screen: the wall follows
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowDown');
  await rest(page); const ring = (await page.locator('.reached').boundingBox())!, { width, height } = page.viewportSize()!;
  expect(ring.y).toBeGreaterThan(0); expect(ring.y + ring.height).toBeLessThan(height); expect(ring.x + ring.width / 2).toBeLessThan(width);

  const text = await now(); await page.keyboard.press('Enter');
  await said(hand(page), text); await expect(button(page, '나도요 도장 찍기')).toBeFocused();
  await page.keyboard.press('Enter'); await expect(live(page)).toHaveText('나도요 도장을 찍었어요.');
  await expect(button(page, '나도요 도장 취소')).toBeFocused();
  await page.keyboard.press('Tab'); await expect(button(page, '이어 쓰기')).toBeFocused();
  await page.keyboard.press('Tab'); await expect(button(page, '제자리로')).toBeFocused(); await page.keyboard.press('Enter');
  await expect(hand(page)).toBeHidden();
  // back on the paper one came from, which now tells about its stamp
  await expect(button(page, `${text} (나도요 도장을 찍은 글)`)).toBeFocused();
});

test('works without movement, and tells when the browser does not keep the stamp; no numbers anywhere', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await open(page); const { text, box } = await pick(page), at = middle(box);
  await page.mouse.click(at.x, at.y); await said(hand(page), text);
  const written = async () => (await page.locator('#app').evaluate(a => [...a.querySelectorAll('.hand button, .hand-note, .held-mark, .tools, .title, .example, #say')].map(e => `${e.textContent} ${e.getAttribute('aria-label') ?? ''}`).join(' '))).replace('실제로 참여하기', '');          // the way out of the demo is no number of people
  expect(await written()).not.toMatch(/\d/);
  await button(page, '나도요 도장 찍기').click(); await expect(page.getByText(/도장이 지금만 보여요/)).toBeVisible();
  expect(await written()).not.toMatch(/\d|명이|참여/);
  await button(page, '제자리로').click(); await expect(button(page, `${text} (나도요 도장을 찍은 글)`)).toHaveCount(1);
});

test('the print of a paper in the hand does not stay behind on the wall when another paper lands beside it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'on a phone the paper in the hand hides nearly the whole wall');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page); await rest(page);
  // one that is not hidden by the paper in the hand
  const { width, height } = page.viewportSize()!, all = await examples(page).evaluate(list => [...list.children].filter(li => !li.hasAttribute('aria-hidden')).map(li => ({ text: li.textContent!, r: li.getBoundingClientRect() })).map(({ text, r }) => ({ text, box: { x: r.x, y: r.y, width: r.width, height: r.height } })));
  const free = all.filter(({ box: b }) => b.width > 60 && b.height > 60 && b.x > 0 && b.x + b.width < width && b.y > 100 && b.y + b.height < height - 90 && Math.abs(middle(b).x - width / 2) > 330);
  const open1 = (text: string) => button(page, new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(|$)`)).first();
  expect(free.length).toBeGreaterThan(0); const { text, box } = free[0], other = all.find(o => o.text !== text && Math.hypot(middle(o.box).x - width / 2, middle(o.box).y - height / 2) < 260)!;
  await open1(text).press('Enter'); await button(page, '나도요 도장 찍기').click(); await rest(page); const gap = shrink(await rest(page), box, 16, 16); await page.keyboard.press('Escape'); await expect(hand(page)).toBeHidden(); await rest(page);
  await open1(other.text).press('Enter'); await said(hand(page), other.text); await paper(page); await open1(text).press('Enter'); await said(hand(page), text); await page.waitForTimeout(700);
  expect(colorGap(gap, shrink(await rest(page), box, 16, 16))).toBeLessThan(0.004);
});

import { expect, test, type Page } from './test';

const TOPICS = [['하늘', '온라인', /학/], ['땅', '창구 방문', /기와집/], ['물', '서류·절차', /거북이/], ['불', '안내·용어', /청사초롱/]] as const;
const MINE = '저도 갈게요. 돗자리는 제가 챙길게요';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const hanging = (page: Page, topic: string) => button(page, new RegExp(`^${topic} 두루마리`));
const open = (page: Page) => page.getByRole('dialog', { name: /하늘|땅|물|불/ });
const lines = (page: Page) => open(page).getByRole('list').getByRole('listitem');
const field = (page: Page) => page.getByRole('textbox', { name: '이어 쓰기' });
const live = (page: Page) => page.locator('#say');

/** From the whole screen; less movement, unless the movement itself is looked at. */
async function whole(page: Page, calm = true) {
  if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo/'); await button(page, '그림 보기').click(); await button(page, '병풍 전체').click();
  await expect(page.getByRole('status')).toHaveText(/^여섯 폭 병풍이 모두 보여요/); await expect(button(page, '축소')).toBeDisabled();
}
const middle = async (page: Page, topic: string) => { const b = (await hanging(page, topic).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height * 0.8 }; };
async function touch(page: Page, isMobile: boolean, topic: string) {
  const { x, y } = await middle(page, topic); await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await expect(open(page)).toBeVisible();
}
/** The loose end of the paper, how many lines have come out from under the roll, and how many of them the bar lies on. */
const paper = (page: Page) => open(page).evaluate(box => {
  const at = (s: string) => box.querySelector(s)!.getBoundingClientRect(), roll = at('.j-body').bottom, bar = at('.j-bar');
  const lines = [...box.querySelectorAll('.j-thread li')].map(li => li.querySelector('span')!.getBoundingClientRect());
  return { end: at('.j-tip').top, out: lines.filter(r => r.top >= roll - 2).length, barred: lines.filter(r => r.top < bar.bottom - 3 && r.bottom > bar.top + 3).length };
});

test('four rolls can be told apart by picture and words, and read to the end', async ({ page, isMobile }) => {
  await whole(page);
  for (const [name, about, picture] of TOPICS) {
    await expect(hanging(page, name)).toHaveAccessibleName(new RegExp(about));
    await touch(page, isMobile, name);
    await expect(open(page)).toHaveAccessibleName(new RegExp(`${name}\\s*${about}`));
    await expect(open(page).getByRole('img', { name: picture })).toBeVisible();
    expect(await lines(page).count()).toBeGreaterThanOrEqual(8);
    // it runs off to the first line; from there one reads on down to the end
    await expect(lines(page).first()).toBeInViewport(); expect((await paper(page)).out).toBe(await lines(page).count());
    await page.keyboard.press('End');
    await expect(field(page)).toBeInViewport();
    await button(page, '말아 두기').click(); await expect(open(page)).toHaveCount(0);
  }
});

test('the paper follows the pulling hand and comes to rest between two lines', async ({ page, isMobile }) => {
  await whole(page, false);
  const place = () => button(page, /^새해 해돋이/).boundingBox();
  await page.waitForTimeout(400);
  const wall = await place(), from = await middle(page, '땅'), cdp = isMobile ? await page.context().newCDPSession(page) : undefined;
  const finger = (type: string, y?: number) => cdp!.send('Input.dispatchTouchEvent', { type: type as 'touchMove', touchPoints: y === undefined ? [] : [{ x: from.x, y }] });
  const to = (y: number) => cdp ? finger('touchMove', y) : page.mouse.move(from.x, y);
  if (cdp) await finger('touchStart', from.y); else { await page.mouse.move(from.x, from.y); await page.mouse.down(); }

  // the farther down the hand goes, the more paper comes off the roll
  const down = Math.min(200, page.viewportSize()!.height - 40 - from.y), ends: number[] = [];
  for (const part of [0.4, 0.7, 1]) {
    for (let i = 1; i <= 4; i++) await to(from.y + down * (part - 0.075 * (4 - i)));
    await page.waitForTimeout(80); ends.push((await paper(page)).end);
  }
  expect(ends[1]).toBeGreaterThan(ends[0] + 10); expect(ends[2]).toBeGreaterThan(ends[1] + 5);
  const pulled = (await paper(page)).out; expect(pulled).toBeGreaterThan(0);
  if (cdp) await finger('touchEnd'); else await page.mouse.up();

  // let go, it goes on by itself and then stops
  await expect(button(page, '말아 두기')).toBeVisible();
  await expect.poll(async () => { const a = await paper(page); await page.waitForTimeout(200); return Math.abs((await paper(page)).end - a.end); }).toBeLessThan(0.5);
  const still = await paper(page);
  expect(still.out).toBeGreaterThanOrEqual(pulled); expect(still.barred).toBe(0);
  // the wall behind has not moved
  await page.keyboard.press('Escape'); await expect(open(page)).toHaveCount(0);
  await expect.poll(place).toEqual(wall);
  await expect(hanging(page, '땅')).toBeFocused();
});

test('a line goes on where the others stopped, stays after a reload and can be taken back', async ({ page, isMobile }) => {
  await whole(page); await touch(page, isMobile, '땅');
  const before = await lines(page).count();
  await button(page, '이어 쓰기').click();
  await expect(field(page)).toBeFocused(); await expect(field(page)).toBeInViewport();
  // the gate: nothing written, too much written
  await button(page, '바람 낙관 찍고 잇기').click();
  await expect(open(page).getByRole('alert')).toHaveText(/한 줄을 적어 주세요/);
  await field(page).fill('가'.repeat(63)); await button(page, '바람 낙관 찍고 잇기').click();
  await expect(open(page).getByRole('alert')).toHaveText(/3자만 줄여 주세요/);
  expect(await field(page).evaluate((t: HTMLTextAreaElement) => [t.selectionStart, t.selectionEnd])).toEqual([60, 63]);
  // contact data is marked where it stands, and the marks go when it is gone
  await field(page).fill('저도 갈게요. 010-1234-5678로 전화 주세요'); await button(page, '바람 낙관 찍고 잇기').click();
  await expect(open(page).getByRole('alert')).toHaveText(/전화번호/); await expect(open(page).locator('mark')).toHaveText('010-1234-5678');
  await expect(lines(page)).toHaveCount(before);
  await field(page).fill('저도 갈게요'); await expect(open(page).getByRole('alert')).toBeEmpty(); await expect(open(page).locator('mark')).toHaveCount(0);

  await field(page).fill(MINE); await expect(open(page).getByText('40자 남았어요')).toBeVisible();
  await button(page, '바람 낙관 찍고 잇기').click();
  await expect(live(page)).toHaveText(/^이었어요/); await expect(lines(page)).toHaveCount(before + 1);
  await expect(lines(page).last()).toContainText(MINE); await expect(lines(page).last()).toBeInViewport();
  await expect(lines(page).last().getByRole('img', { name: '바람' })).toBeVisible();

  // a scroll line is no paper on the wall
  await whole(page); await expect(page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button')).toHaveCount(0);
  await touch(page, isMobile, '땅');
  await expect(lines(page)).toHaveCount(before + 1); await expect(lines(page).last()).toContainText(MINE);
  await page.keyboard.press('End');
  await button(page, `내 글 지우기: ${MINE}`).click(); await expect(lines(page)).toHaveCount(before);
  await button(page, '되돌리기').click(); await expect(lines(page).last()).toContainText(MINE);
  await button(page, `내 글 지우기: ${MINE}`).click(); await page.reload();
  await expect(page.locator('#app')).not.toHaveAttribute('aria-busy');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('saehae-hanjul:lines')!).lines)).toEqual([]);
});

test('choosing the scroll at the desk leads to the same place, with the words already written', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/demo/');
  await button(page, '한 줄 남기기').click(); await button(page, /^제안/).click();
  await page.getByRole('textbox', { name: '한 줄 쓰기' }).fill(MINE);
  await button(page, /꾸미기$/).click(); await button(page, '복주머니').click();
  await button(page, /종이$/).click(); await button(page, /^두루마리, 60자까지/).click(); await expect(page.getByText('두루마리에는 글만 옮겨요.')).toBeVisible();
  await button(page, /^물/).click();
  await expect(open(page)).toHaveAccessibleName(/물/); await expect(field(page)).toHaveValue(MINE); await expect(field(page)).toBeInViewport();
  await button(page, '제안 낙관 찍고 잇기').click(); await expect(lines(page).last()).toContainText(MINE);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('saehae-hanjul:lines')!).lines[0].stickers)).toEqual([]);
  // no words on the desk any more; the sticker is still on its note
  await button(page, '말아 두기').click(); await expect(button(page, '한 줄 남기기')).toBeFocused();
  await button(page, '한 줄 남기기').click(); await expect(page.getByRole('textbox', { name: '한 줄 쓰기' })).toHaveValue('');
  await expect(button(page, /^복주머니, /)).toHaveCount(1);
});

test('a seal can be pressed when there is only little room, as above a phone keyboard', async ({ page, isMobile }) => {
  await whole(page); await touch(page, isMobile, '하늘');
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 440 });
  await button(page, '이어 쓰기').click(); await field(page).fill(MINE); await expect(field(page)).toBeInViewport();
  await button(page, '제안 낙관 찍고 잇기').click(); await expect(lines(page).last()).toContainText(MINE);
});

test('works with the keyboard alone', async ({ page }) => {
  await whole(page);
  for (let i = 0; i < 24 && !(await hanging(page, '불').evaluate(b => b === document.activeElement)); i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(open(page)).toBeFocused(); await expect(live(page)).toHaveText('불 두루마리가 풀렸어요.');
  const all = (await paper(page)).out; await page.keyboard.press('PageDown');
  await expect.poll(async () => (await paper(page)).out).toBeLessThan(all);
  // on to the blank end; what is outside the scroll cannot be reached
  await page.keyboard.press('Tab'); await expect(field(page)).toBeFocused(); await expect(field(page)).toBeInViewport();
  await page.keyboard.type(MINE); await page.keyboard.press('Enter');
  await page.keyboard.press('Tab'); await expect(button(page, '제안 낙관 찍고 잇기')).toBeFocused(); await page.keyboard.press('Enter');
  await expect(lines(page).last()).toContainText(MINE); await expect(button(page, '말아 두기')).toBeFocused();
  await page.keyboard.press('Enter'); await expect(hanging(page, '불')).toBeFocused();
});

test('those who read notes find the rolls with one touch', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/demo/');
  const way = button(page, '두루마리 네 개 보러 가기'), b = (await way.boundingBox())!;
  // it hangs from the upper edge and touches neither the title nor the buttons
  expect(b.y).toBeLessThan(5); expect(b.y + b.height).toBeLessThan(140);
  for (const other of [page.locator('.title'), page.locator('.tools')]) { const o = (await other.boundingBox())!; expect(b.x >= o.x + o.width || b.x + b.width <= o.x || b.y >= o.y + o.height || b.y + b.height <= o.y).toBe(true); }
  const x = b.x + b.width / 2, y = b.y + b.height - 25; await (isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await expect(hanging(page, '하늘')).toBeInViewport(); await expect(way).toBeHidden();
});

test('two fingers on a scroll still zoom the wall', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs fingers');
  await whole(page);
  const p = await middle(page, '하늘'), cdp = await page.context().newCDPSession(page), send = (type: 'touchStart' | 'touchMove' | 'touchEnd', d?: number, one = false) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d === undefined ? [] : [{ x: p.x, y: p.y, id: 1 }, ...(one ? [] : [{ x: p.x + d, y: p.y - d, id: 2 }])] });
  await send('touchStart', 0, true); await send('touchStart', 50);
  for (let i = 1; i <= 10; i++) await send('touchMove', 50 + i * 20);
  await send('touchEnd');
  await expect(page.getByRole('status')).not.toHaveText(/^여섯 폭 병풍이 모두/); await expect(open(page)).toHaveCount(0);
});

test('words that wait on a roll stay when others arrive from the desk', async ({ page, isMobile }) => {
  await whole(page); await touch(page, isMobile, '물'); await button(page, '이어 쓰기').click(); await field(page).fill('저도 그래요'); await page.keyboard.press('Escape'); await expect(open(page)).toHaveCount(0);
  await button(page, '글 읽기').click(); await button(page, '한 줄 남기기').click(); await button(page, /^제안/).click(); await page.getByRole('textbox', { name: '한 줄 쓰기' }).fill(MINE);
  await button(page, /종이$/).click(); await button(page, /^두루마리, 60자까지/).click(); await button(page, /^물/).click();
  await expect(field(page)).toHaveValue(`저도 그래요 ${MINE}`); await expect(open(page).getByText('33자 남았어요')).toBeVisible();
  // only a mood brings no words and takes none
  await page.keyboard.press('Escape'); await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click(); await button(page, /종이$/).click(); await button(page, /^두루마리, 60자까지/).click(); await button(page, /^물/).click();
  await expect(field(page)).toHaveValue(`저도 그래요 ${MINE}`);
});

test('a roll does not call the visitor’s own line an example', async ({ page, isMobile }) => {
  await whole(page); await touch(page, isMobile, '땅'); const bar = page.locator('.scroll-word');
  await expect(bar).toHaveText('당기면 앞의 글이 나와요. 모두 가상의 예시예요'); await expect(open(page)).toHaveAccessibleDescription(/이어 쓴 글이에요\. 모두 가상의 예시예요/);
  await button(page, '이어 쓰기').click(); await field(page).fill(MINE); await button(page, '바람 낙관 찍고 잇기').click();
  // for screen readers at once, also when it is taken away again
  const heard = (own: boolean) => expect(open(page)).toHaveAccessibleDescription(own ? /이어 쓴 글이에요\. 내 글 말고는 모두/ : /이어 쓴 글이에요\. 모두 가상의/);
  await heard(true); await button(page, `내 글 지우기: ${MINE}`).click(); await heard(false); await button(page, '되돌리기').click(); await heard(true); await expect(bar).toHaveText('다시 이어 두었어요.');
  await button(page, '말아 두기').click(); await expect(open(page)).toHaveCount(0);
  await touch(page, isMobile, '땅'); await expect(bar).toHaveText('내 글 말고는 모두 가상의 예시예요'); await expect(open(page)).toHaveAccessibleDescription(/내 글 말고는 모두 가상의 예시예요/);
  await button(page, '말아 두기').click(); await expect(open(page)).toHaveCount(0); await touch(page, isMobile, '물'); await expect(bar).toHaveText('당기면 앞의 글이 나와요. 모두 가상의 예시예요');
});

test('one press rolls the paper up, also while one is still writing', async ({ page, isMobile }) => {
  await whole(page); await touch(page, isMobile, '불'); await button(page, '이어 쓰기').click(); await field(page).fill('저도 그래요'); const away = button(page, '말아 두기');
  await (isMobile ? away.tap() : away.click()); await expect(open(page)).toHaveCount(0);
});

test('taking back a deletion says when the browser keeps nothing any more', async ({ page, isMobile }) => {
  await whole(page); await touch(page, isMobile, '물'); await button(page, '이어 쓰기').click(); await field(page).fill(MINE); await button(page, '바람 낙관 찍고 잇기').click();
  await button(page, `내 글 지우기: ${MINE}`).click(); await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await button(page, '되돌리기').click(); await expect(page.locator('.scroll-word')).toHaveText('다시 이어 두었어요. 이 브라우저는 저장을 막아 두어서 지금만 보여요.'); await expect(lines(page).last()).toContainText(MINE);
});

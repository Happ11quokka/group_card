import { expect, test, type Page } from './test';
import { colorGap, readPng, shrink, type Box, type Picture } from './pixels';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const hand = (page: Page) => page.getByRole('dialog');
const live = (page: Page) => page.locator('#say');
const mine = (page: Page) => page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button');
/** the bar that stands there while a topic is lit */
const lamp = (page: Page) => page.getByRole('group', { name: '빛나는 주제' });
const middle = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const press = (page: Page, isMobile: boolean, { x, y }: { x: number; y: number }) => isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
const FRONT = '주차하고 나니 상담이 끝나 있었어요', ANSWER = '저는 주차 자리 찾다가 해넘이까지 봤어요';
const line = (id: string, text: string, panel: string, x: number, y: number, more = {}) =>
  ({ form: 'memo', paper: 'white', topics: [], stickers: [], mind: '바람', text, id, spot: { panel, x, y, rot: 0.03 }, at: 1000 + id.length * 77, ...more });

async function open(page: Page, lines: object[] = []) {
  await page.addInitScript(lines => { if (lines.length && !localStorage.getItem('saehae-hanjul:lines')) localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines })); }, lines);
  await page.goto('/demo/'); await expect(page.locator('#app[data-panels=ready]')).toBeVisible({ timeout: 20_000 });
}
async function rest(page: Page) {
  let last = await page.screenshot({ scale: 'css' });
  for (let i = 0; i < 40; i++) { const next = await page.screenshot({ scale: 'css' }); if (next.equals(last)) return readPng(next); last = next; }
  throw new Error('The wall never came to rest');
}
/** The example with these words that hangs in view of the start. */
const example = (page: Page, text: string): Promise<Box> => page.locator('#notes li').evaluateAll((all, text) => {
  const r = all.filter(li => li.textContent === text).map(li => li.getBoundingClientRect()).sort((a, b) => Math.hypot(a.x - innerWidth / 2, a.y - innerHeight / 2) - Math.hypot(b.x - innerWidth / 2, b.y - innerHeight / 2))[0];
  return { x: r.x, y: r.y, width: r.width, height: r.height };
}, text);
const brightness = (p: Picture, b: Box) => { const s = shrink(p, b, 1, 1).rgb; return (s[0] + s[1] + s[2]) / 3; };
/** Pixels of red thread in a part of the screen. */
function red(p: Picture, b: Box) {
  let n = 0;
  for (let y = Math.max(0, Math.round(b.y)); y < Math.min(p.height, b.y + b.height); y++) for (let x = Math.max(0, Math.round(b.x)); x < Math.min(p.width, b.x + b.width); x++) {
    const [r, g, u] = p.rgb.subarray((y * p.width + x) * 3); if (r > 0.42 && g < 0.27 && u < 0.27 && r - g > 0.28) n++;
  }
  return n;
}
/** Stands between two spots of the wall, a little further away than for reading. */
async function standBetween(page: Page, a: () => Promise<Box>, b: () => Promise<Box>) {
  for (let i = 0; i < 12; i++) {
    const p = middle(await a()), q = middle(await b()), { width, height } = page.viewportSize()!;
    const dx = Math.max(-300, Math.min(300, width / 2 - (p.x + q.x) / 2)), dy = Math.max(-300, Math.min(300, height / 2 - (p.y + q.y) / 2)); if (Math.hypot(dx, dy) < 6) return;
    await page.mouse.move(width / 2, height / 2); await page.mouse.down(); await page.mouse.move(width / 2 + dx, height / 2 + dy, { steps: 3 }); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(60);
  }
}

test('touching a topic lights its papers on all panels, and everything comes back just as easily', async ({ page, isMobile }) => {
  // the hint in the lower strip goes for good once one has done what it says; here it is about the papers
  await open(page); await page.addStyleTag({ content: '#tip { visibility: hidden }' }); const before = await rest(page), front = await example(page, FRONT), other = await example(page, '키오스크 옆에 사람 한 명').catch(() => undefined);
  await press(page, isMobile, middle(await example(page, ANSWER)));
  await expect(hand(page)).toHaveAccessibleDescription(`불편: ${ANSWER} #주차`);
  const tag = button(page, '#주차 이야기 모아 보기'); await expect(tag).toHaveText('#주차'); await expect.poll(async () => (await tag.boundingBox())!.height).toBeGreaterThanOrEqual(43); await tag.click();
  // a sign of life on the wall, and the camera stays here: near by one can look as long as one needs
  await page.getByRole('group', { name: /종이 벽/ }).dispatchEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true });
  await expect(hand(page)).toBeHidden(); await expect(lamp(page)).toContainText('#주차'); await expect(live(page)).toContainText('#주차 이야기가 적힌 종이만 빛나요. 여섯 그림 모두에 있어요.');
  // near by: these papers are bright, the others dark
  const near = await rest(page);
  expect(brightness(near, front)).toBeGreaterThan(brightness(before, front) * 0.85);
  if (other) expect(brightness(near, other) / brightness(before, other)).toBeLessThan(brightness(near, front) / brightness(before, front) * 0.8);
  // left alone, the camera follows the light to the whole screen; every panel has lights, most of it is dark
  await press(page, isMobile, middle(await example(page, ANSWER))); await tag.click();
  await expect(page.locator('#status')).toContainText('여섯 그림이 모두 보여요', { timeout: 8000 }); const far = await rest(page);
  for (const name of ['새해 해돋이', '까치와 호랑이', '붉은 양', '복주머니', '방패연', '매화와 달항아리']) {
    const b = (await button(page, `${name} 그림 가까이 보기`).boundingBox())!, cells = shrink(far, b, 40, 70).rgb; let lit = 0, dark = 0;
    for (let i = 0; i < 2800; i++) { const v = cells[i * 3]; if (v > 0.75 && cells[i * 3 + 1] > 0.5) lit++; if (v < 0.42) dark++; }
    expect(lit, name).toBeGreaterThan(4); expect(dark, name).toBeGreaterThan(1300);
  }
  // one after the other
  await button(page, '하나씩 읽기').click(); await expect(live(page)).toContainText(/그림|: /); await expect(page.locator('#status')).toContainText('읽을 수 있는 거리', { timeout: 6000 });
  await expect(page.locator('#notes li[data-lit] button').first()).toHaveAccessibleName(/\(#주차\)$/);
  await expect(page.locator('#notes li:not([aria-hidden]):not([data-lit])')).toHaveCount(0);
  await button(page, '모두 보기').click(); await expect(page.locator('#status')).toContainText('여섯 그림이 모두 보여요', { timeout: 6000 });
  await button(page, '원래대로').click(); await expect(lamp(page)).toBeHidden(); await expect(page.locator('#status')).toContainText('읽을 수 있는 거리', { timeout: 6000 });
  const all = { x: 0, y: 0, width: before.width, height: before.height }, after = await rest(page);
  expect(colorGap(shrink(before, all, 40, 40), shrink(after, all, 40, 40))).toBeLessThan(0.02);
  await expect(page.locator('#notes li[data-lit]')).toHaveCount(0);
});

test('without movement a topic is lit where one stands; Escape or a touch beside it puts the light out', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page, [line('own-1', '꽃길 따라 가는 길 #꽃길', 'tiger', 6.4, 9.6)]);
  const at = middle((await mine(page).boundingBox())!); await press(page, isMobile, at); await button(page, '#꽃길 이야기 모아 보기').click();
  await expect(lamp(page)).toContainText('아직 이 한 줄뿐이에요'); await expect(button(page, '하나씩 읽기')).toBeHidden(); await expect(page.locator('.mine li')).toHaveAttribute('data-lit', '');
  await expect(page.locator('#status')).toContainText('읽을 수 있는 거리'); await page.keyboard.press('Escape'); await expect(lamp(page)).toBeHidden(); await expect(page.locator('.mine li')).not.toHaveAttribute('data-lit', '');
  // the light stays while one of its papers is read, and goes with a touch on a dark one
  await press(page, isMobile, at); await button(page, '#꽃길 이야기 모아 보기').click(); await press(page, isMobile, at); await expect(hand(page)).toBeVisible();
  await page.keyboard.press('Escape'); await expect(hand(page)).toBeHidden(); await expect(lamp(page)).toBeVisible();
  await press(page, isMobile, { x: 30, y: page.viewportSize()!.height * 0.45 }); await expect(lamp(page)).toBeHidden(); await expect(hand(page)).toBeHidden();
});

test('answers a paper: written at the desk, tied with red thread, found again after a reload', async ({ page, isMobile }) => {
  await open(page); await press(page, isMobile, middle(await example(page, FRONT)));
  await button(page, '이어 쓰기').click(); const desk = page.getByRole('dialog', { name: '이어 쓰기' });
  await expect(desk).toHaveAccessibleDescription(new RegExp(FRONT)); await expect(page.locator('#answering')).toContainText(FRONT);
  await button(page, /^바람/).click(); await button(page, '바람 도장. 바꾸기').waitFor(); await button(page, '하양').click();
  const text = page.getByRole('textbox', { name: '한 줄 쓰기' }); await text.fill('버스에서 내리면 바로 앞이래요');
  // the topic is offered while it is typed
  await button(page, '#주제 달기').click(); await expect(text).toHaveValue(/앞이래요 #$/); await text.press('End'); await text.pressSequentially('주'); await button(page, '#주차').click();
  await expect(text).toHaveValue('버스에서 내리면 바로 앞이래요 #주차 '); await expect(page.locator('#line-marks u')).toHaveText('#주차');
  await button(page, '붙일 자리 보기').click(); await expect(page.getByText(/붉은 실로 이어져요/).first()).toBeVisible();
  await button(page, '여기에 붙이기').click(); await expect(page.getByText(/^붙였어요\./).first()).toBeVisible();
  await page.getByRole('group', { name: /종이 벽/ }).dispatchEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true });
  const check = async () => {
    const own = mine(page); await expect(own).toHaveAccessibleName('바람: 버스에서 내리면 바로 앞이래요 #주차'); await expect(own).toHaveAccessibleDescription(new RegExp(`‘${FRONT}’에 이어 쓴 글`));
    await button(page, '내 한 줄').click(); await button(page, `앞글로 가기: ${FRONT}`).click();
    await expect(hand(page)).toHaveAccessibleDescription(new RegExp(FRONT), { timeout: 6000 });
    await button(page, /^이어 쓴 글로 가기: 버스에서/).click(); await expect(hand(page)).toHaveAccessibleName('내가 붙인 한 줄', { timeout: 6000 });
    await button(page, '제자리로').click(); await expect(hand(page)).toBeHidden();
  };
  await check(); await page.reload(); await expect(page.locator('#app[data-panels=ready]')).toBeVisible({ timeout: 20_000 }); await check();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('saehae-hanjul:lines')!).lines[0]); expect(stored.replyTo).toMatch(/^ex\./); expect(stored.topics).toEqual(['주차']);
});

test('the thread runs from one panel to the next, near by and from afar, and hangs between its papers', async ({ page }) => {
  const front = line('own-a', '함께 걸어요', 'sheep', 8.2, 10.2), answer = line('own-bb', '좋아요, 같이 가요', 'pouch', 0.9, 10.6, { replyTo: 'own-a' });
  await open(page, [front, answer]);
  // `sheep` and `pouch` are neighbours in a row only where all six hang side by side
  const phone = page.viewportSize()!.width < 700; if (phone) await page.setViewportSize({ width: 844, height: 600 });
  await button(page, '내 한 줄').click(); await button(page, '제자리로').click();
  const a = async () => (await button(page, '바람: 함께 걸어요').boundingBox())!, b = async () => (await button(page, '바람: 좋아요, 같이 가요').boundingBox())!;
  await standBetween(page, a, b);
  const look = async (least: number) => {
    const p = await rest(page), l = await a(), r = await b(), unit = l.width / 1.15, x = (l.x + l.width + r.x) / 2, y = Math.max(middle(l).y, middle(r).y);
    // only silk is between the two paintings, and that is blue
    const strip = { x: x - unit * 0.22, y: y - unit * 0.62, width: unit * 0.44, height: unit * 1.5 }; expect(red(p, strip), `at ${unit} px`).toBeGreaterThan(least);
  };
  await look(40);
  await page.mouse.wheel(0, 260); await page.waitForTimeout(200); await look(12);
});

test('an answer stays when the paper it points at is gone', async ({ page }) => {
  await open(page, [line('own-a', '함께 걸어요', 'tiger', 5.2, 10.8), line('own-bb', '좋아요, 같이 가요', 'tiger', 6.3, 9.3, { replyTo: 'own-a' }), line('own-ccc', '저도 갈게요', 'tiger', 5.2, 9.0, { replyTo: 'ex.000words@tiger:4.00,9.00' })]);
  const answer = button(page, '바람: 좋아요, 같이 가요'); await expect(answer).toHaveAccessibleDescription('‘함께 걸어요’에 이어 쓴 글');
  await button(page, '바람: 함께 걸어요').press('Enter'); await expect(button(page, '이어 쓴 글로 가기: 좋아요, 같이 가요')).toBeVisible();
  await button(page, '떼어 내기').click(); await expect(button(page, '다시 붙이기')).toBeVisible(); await expect(answer).toHaveCount(1); await expect(answer).toHaveAccessibleDescription('');
  await button(page, '다시 붙이기').click(); await expect(answer).toHaveAccessibleDescription('‘함께 걸어요’에 이어 쓴 글');
  await button(page, '바람: 함께 걸어요').press('Enter'); await button(page, '떼어 내기').click(); await button(page, '닫기').click();
  await page.reload(); await expect(page.locator('#app[data-panels=ready]')).toBeVisible({ timeout: 20_000 }); await expect(mine(page)).toHaveCount(2);
  for (const name of ['바람: 좋아요, 같이 가요', '바람: 저도 갈게요']) {
    await button(page, name).press('Enter'); await expect(page.getByText('앞글은 이제 벽에 없어요. 이 글은 그대로 남아 있어요.')).toBeVisible(); await expect(button(page, /^앞글로 가기/)).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

test('answers and follows a thread with the keyboard alone', async ({ page }) => {
  await open(page, [line('own-a', '함께 걸어요 #주차', 'tiger', 5.2, 10.8)]);
  await button(page, /함께 걸어요/).press('Enter'); await expect(hand(page)).toBeVisible(); await page.keyboard.press('@');
  await expect(page.locator('#answering')).toContainText('함께 걸어요'); await button(page, /^제안/).press('Enter'); await button(page, '제안 도장. 바꾸기').waitFor();
  const text = page.getByRole('textbox', { name: '한 줄 쓰기' }); await text.fill('좋아요 #주'); await text.press('End'); await expect(button(page, '#주차')).toBeVisible();
  await text.pressSequentially('차'); await text.press('Enter'); await expect(button(page, '붙일 자리 보기')).toBeFocused(); await page.keyboard.press('Enter');
  await expect(button(page, '여기에 붙이기')).toBeFocused(); await page.waitForTimeout(1000); await page.keyboard.press('Enter');
  await button(page, '건너뛰기').press('Enter'); await button(page, '닫기').press('Enter'); await button(page, '글 읽기').press('Enter');
  await button(page, '제안: 좋아요 #주차').press('Enter'); await button(page, /^앞글로 가기/).press('Enter');
  await expect(hand(page)).toHaveAccessibleDescription(/함께 걸어요/, { timeout: 6000 });
  // the line can also be untied before it goes up
  await page.keyboard.press('@'); await button(page, '잇지 않기').press('Enter'); await expect(page.locator('#answering')).toBeHidden();
});

test('a topic on a roll leads to the one paper on the wall that is about it', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, [line('own-1', '꽃길 따라 가는 길 #꽃길', 'tiger', 6.4, 9.6), line('roll-22', '저도 가요 #꽃길', 'scroll-sky', 0, 0, { form: 'scroll' }), line('roll-333', '하늘 보러 가요 #하늘길', 'scroll-sky', 0, 0, { form: 'scroll' })]);
  const light = async (topic: string) => {
    await button(page, '그림 보기').click(); await button(page, '모두 보기').click(); const roll = (await button(page, /^하늘 두루마리/).boundingBox())!;
    await press(page, isMobile, { x: roll.x + roll.width / 2, y: roll.y + roll.height * 0.8 }); await page.keyboard.press('End'); await button(page, `#${topic} 이야기 모아 보기`).click(); await expect(lamp(page)).toContainText(`#${topic}`);
  };
  await light('꽃길'); await expect(lamp(page)).toContainText('빛나고 있어요'); await expect(live(page)).toContainText('까치와 호랑이 그림에 있어요');
  await button(page, '하나씩 읽기').click(); await expect(live(page)).toContainText('꽃길 따라 가는 길'); await button(page, '원래대로').click();
  // nothing on the wall: then it is the only one
  if (await button(page, '글 읽기').isVisible()) await button(page, '글 읽기').click(); await light('하늘길'); await expect(lamp(page)).toContainText('아직 이 한 줄뿐이에요'); await expect(button(page, '하나씩 읽기')).toBeHidden();
});

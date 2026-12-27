// What people have made together, as the village shows it: the folding screen in the yard, the full ones beside the gate, a lantern for every 나도요.
import { randomUUID } from 'node:crypto';
import type { State } from '../../src/shared/api';
import { MOST } from '../../src/village/strings';
import { shown, somewhere, write } from './lines';
import { readPng, settledShot, type Picture } from './pixels';
import { expect, test, type APIRequestContext, type Page } from './test';

const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true }), button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }), said = (page: Page) => page.locator('#status');
const door = (page: Page) => page.getByRole('region', { name: /한옥 문이 열리고/ }), slip = (page: Page) => page.locator('#lanterns');
const wall = (page: Page) => page.locator('#app[data-panels=ready][data-lines=ready]').waitFor();
async function open(page: Page, place = 'yard', still = true) { if (still) await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(`/village/#${place}`); await page.locator('#village:not([aria-busy])').waitFor(); }
/** What the server would say; the pages ask it again with every visit. */
async function given(page: Page, now: Partial<State>) { const state: State = { open: true, until: 9e15, lines: 0, metoo: 0, filling: 1, screens: [1], full: [], perScreen: 738, ...now }; await page.unroute('**/api/state'); await page.route('**/api/state', r => r.fulfill({ json: state })); }
const metoo = (request: APIRequestContext, id: string) => request.put(`/api/lines/${id}/metoo`, { headers: { 'X-Device': randomUUID(), 'X-Real-IP': somewhere() } });
/** the folding screen in the picture of the yard: its panel with the tiger */
const TIGER = (page: Page) => { const { width, height } = page.viewportSize()!; return width > height ? [width * 0.40, height * 0.47] as const : [width * 0.27, height * 0.53] as const; };

test('the folding screen in the yard is pressed, a door opens onto the public wall, and the way leads back into the yard', async ({ page }) => {
  await open(page, 'yard', false); await page.mouse.click(...TIGER(page)); await expect(door(page)).toBeVisible(); await expect(page).toHaveURL('/wall/'); await expect(link(page, '한 줄 쓰기')).toBeHidden();
  await expect(door(page)).toHaveCount(0, { timeout: 12_000 }); await wall(page); await expect(page.getByRole('heading', { name: '함께 쓰는 병풍' })).toBeVisible(); await expect(link(page, '한 줄 쓰기')).toBeVisible();
  await page.reload(); await wall(page); await expect(door(page)).toHaveCount(0);                                    // whoever loads the page again is inside already
  await link(page, '마을로 가기').click(); await expect(page).toHaveURL('/village/#yard'); await expect(button(page, '마당')).toHaveAttribute('aria-current', 'location');
  // and once more: the same door, which can be passed at once
  await link(page, '함께 쓰는 병풍 보기').press('Enter'); await expect(door(page)).toBeVisible(); await button(page, '건너뛰기').click(); await expect(door(page)).toHaveCount(0, { timeout: 1500 }); await wall(page);
  await page.goBack(); await expect(page).toHaveURL('/village/#yard'); await expect(button(page, '마당')).toHaveAttribute('aria-current', 'location');
});

test('with less motion there is no door, and from elsewhere the wall has none', async ({ page }) => {
  const films: string[] = []; page.on('request', r => { if (r.url().includes('/intro/')) films.push(r.url()); });
  await open(page, 'gate'); await button(page, '마당').click(); await link(page, '함께 쓰는 병풍 보기').click(); await wall(page); await expect(page).toHaveURL('/wall/'); expect(films).toEqual([]);
  await page.goBack(); await expect(button(page, '마당')).toHaveAttribute('aria-current', 'location');                      // where one stood, not where one began
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.goto('/wall/'); await wall(page); expect(films).toEqual([]);
});

/** how much of the picture has the colour of cloth with a candle behind it */
function burning({ rgb }: Picture) { let n = 0; for (let i = 0; i < rgb.length; i += 3) if (rgb[i] > 0.85 && rgb[i + 1] > 0.28 && rgb[i + 1] < 0.62 && rgb[i + 2] < 0.32) n++; return n; }

test('every 나도요 lights one more lantern: a box of cloth, red above and blue below', async ({ page }) => {
  const shot = async (n: number) => { await given(page, { lines: 1, metoo: n }); await open(page); await page.reload(); await page.locator('#village:not([aria-busy])').waitFor(); await expect(slip(page)).toBeVisible(); return settledShot(page); };
  const none = await shot(0), one = await shot(1), few = await shot(6), many = await shot(60); await expect(slip(page)).toHaveText('‘나도요’ 60개만큼 초롱이 켜졌어요');
  const [by1, by6, by60] = [one, few, many].map(p => burning(p) - burning(none)); expect(by1).toBeGreaterThan(20); expect(by6).toBeGreaterThan(by1 * 3); expect(by60).toBeGreaterThan(by6 * 3);
  // the first one is where the two pictures differ above the folding screen
  const { width, height } = one, box = { l: width, r: 0, t: height, b: 0 }, wide = new Map<number, number>();
  for (let y = Math.floor(height * 0.12); y < height * 0.45; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 3; if (Math.hypot(...[0, 1, 2].map(k => one.rgb[i + k] - none.rgb[i + k])) > 0.22) { box.l = Math.min(box.l, x); box.r = Math.max(box.r, x); box.t = Math.min(box.t, y); box.b = Math.max(box.b, y); wide.set(y, (wide.get(y) ?? 0) + 1); } }
  const [w, h] = [box.r - box.l + 1, box.b - box.t + 1]; expect(w).toBeGreaterThan(8); expect(w).toBeLessThan(width * 0.12); expect(h / w).toBeGreaterThan(1.1); expect(h / w).toBeLessThan(2.4);
  const mean = (from: number, to: number) => { const s = [0, 0, 0]; let n = 0; for (let y = Math.round(box.t + h * from); y < box.t + h * to; y++) for (let x = Math.round(box.l + w * 0.2); x < box.r - w * 0.2; x++) { n++; for (let k = 0; k < 3; k++) s[k] += one.rgb[(y * width + x) * 3 + k]; } return s.map(v => v / n); };
  const above = mean(0.08, 0.4), below = mean(0.62, 0.88); expect(above[0]).toBeGreaterThan(above[2] + 0.35); expect(below[2]).toBeGreaterThan(below[0] + 0.2);
  const rows = [0.15, 0.5, 0.8].map(q => wide.get(Math.round(box.t + h * q)) ?? 0); expect(Math.min(...rows) / Math.max(...rows), `as wide above as below: ${rows}`).toBeGreaterThan(0.6);          // a round one would not be
});

test('before the first 나도요 the yard is as bright as with many, and says how a lantern is lit', async ({ page }) => {
  const bright = async (n: number) => { await given(page, { metoo: n }); await page.goto('about:blank'); await open(page); await expect(slip(page)).toBeVisible(); const { rgb } = await settledShot(page); return rgb.reduce((a, b) => a + b) / rgb.length; };
  const first = await bright(0); await expect(slip(page)).toHaveText('글에 ‘나도요’를 누르면 초롱이 켜져요'); await expect(slip(page)).toBeInViewport({ ratio: 1 }); expect(first).toBeGreaterThan(0.5); expect(first).toBeGreaterThan(await bright(200) - 0.02);
});

test('more 나도요 than lanterns are told as a number, and a screen reader hears of the lanterns and the screens', async ({ page }) => {
  await given(page, { lines: 1500, metoo: 12_345, filling: 3, screens: [1, 2, 3], full: [1, 2] }); await open(page, 'gate'); await button(page, '마당').click();
  await expect(slip(page)).toHaveText(`‘나도요’ 12,345개. 초롱은 ${MOST}개까지 켜져요`); await expect(slip(page)).toBeInViewport({ ratio: 1 });
  await expect(said(page)).toContainText('모두의 한 줄로 채우는 병풍이 서 있어요'); await expect(said(page)).toContainText('모두의 한 줄 1,500개가 붙었어요'); await expect(said(page)).toContainText(`‘나도요’ 12,345개. 초롱은 ${MOST}개까지 켜져요.`);
  await button(page, '대문').click(); await expect(said(page)).toContainText('대문 옆에 다 채운 병풍 2개가 서 있어요.'); await expect(slip(page)).toBeHidden();
});

test('a full folding screen stands beside the gate and is read by pressing it or with the keyboard', async ({ page, isMobile }) => {
  await given(page, { lines: 740, filling: 2, screens: [1, 2], full: [1] }); await page.route('**/api/screens/1', r => r.fulfill({ json: { screen: 1, lines: [{ id: 'line00000000', text: '첫 병풍의 첫 글', paper: 'yellow', form: 'memo', stickers: [], metoo: 0, at: 1, screen: 1, slot: 0 }] } }));
  const there = async () => { await wall(page); await expect(page).toHaveURL('/wall/?screen=1'); await expect(page.locator('#screens')).toContainText('1번째 병풍'); await expect(page.locator('#count')).toContainText('1개가 붙어 있어요'); };
  await open(page, 'gate'); await link(page, '다 채운 병풍 보기').press('Enter'); await there();
  await page.goBack(); await page.locator('#village:not([aria-busy])').waitFor(); await settledShot(page); const { width, height } = page.viewportSize()!; if (isMobile) await page.mouse.click(width * 0.975, height * 0.61); else await page.mouse.click(width * 0.78, height * 0.60); await there();
  // several of them: a list
  await given(page, { lines: 2300, filling: 4, screens: [1, 2, 3, 4], full: [1, 2, 3] }); await open(page, 'gate'); await page.reload(); await button(page, '다 채운 병풍 보기').press('Enter'); const list = page.getByRole('dialog', { name: '다 채운 병풍' }); await expect(list.getByRole('link')).toHaveText(['3번째 병풍', '2번째 병풍', '1번째 병풍']);
  await page.keyboard.press('Escape'); await expect(list).toBeHidden(); await expect(button(page, '다 채운 병풍 보기')).toBeFocused(); await button(page, '다 채운 병풍 보기').click(); await list.getByRole('link', { name: '1번째 병풍' }).click(); await there();
});

test('when the server does not answer, the yard and the way to the wall are there all the same', async ({ page }) => {
  await page.route('**/api/state', r => r.abort()); await open(page); await expect(slip(page)).toBeHidden(); await expect(link(page, '함께 쓰는 병풍 보기')).toBeInViewport({ ratio: 1 }); await button(page, '마당').click(); await expect(said(page)).toHaveText(/사랑방이 있어요\.$/);
});

test('when the first answer does not come, the lanterns of the second one all burn at once', async ({ page }) => {
  await given(page, { lines: 5, metoo: 239 }); await open(page, 'yard', false); const all = burning(await settledShot(page));
  await page.unroute('**/api/state'); await page.route('**/api/state', r => r.abort()); await page.goto('about:blank'); await open(page, 'yard', false); await expect(slip(page)).toBeHidden(); await given(page, { lines: 5, metoo: 239 });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(slip(page)).toHaveText('‘나도요’ 239개만큼 초롱이 켜졌어요'); await page.waitForTimeout(600); expect(burning(readPng(await page.screenshot({ scale: 'css' })))).toBeGreaterThan(all * 0.9);
  // very many new ones do not take a minute either
  await given(page, { lines: 5, metoo: 1 }); await page.goto('about:blank'); await open(page, 'yard', false); await expect(slip(page)).toContainText('1개만큼'); await given(page, { lines: 5, metoo: 239 }); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(slip(page)).toContainText('239개');
  await expect.poll(async () => burning(readPng(await page.screenshot({ scale: 'css' }))), { timeout: 5000 }).toBeGreaterThan(all * 0.9);
});

test.describe('with real lines', () => {
  test.use({ ownServer: {} });
  test('a 나도요 said meanwhile is there when somebody comes back to the yard; lines that wait are not counted', async ({ page, request }) => {
    const line = await shown(request, '번호표를 두 번 뽑아요'); await write(request, '아직 확인 중인 글'); for (let i = 0; i < 2; i++) expect((await metoo(request, line.id)).status()).toBe(200);
    await open(page); await expect(slip(page)).toHaveText('‘나도요’ 2개만큼 초롱이 켜졌어요'); await button(page, '마당').click(); await expect(said(page)).toContainText('한 줄 1개가 붙었어요');
    await metoo(request, line.id); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(slip(page)).toHaveText('‘나도요’ 3개만큼 초롱이 켜졌어요');
    await link(page, '함께 쓰는 병풍 보기').click(); await wall(page); await expect(page.locator('#count')).toContainText('1개'); await metoo(request, line.id); await link(page, '마을로 가기').click(); await expect(slip(page)).toHaveText('‘나도요’ 4개만큼 초롱이 켜졌어요');
  });
});

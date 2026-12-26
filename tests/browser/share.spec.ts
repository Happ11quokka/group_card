import { expect, test, type Page } from './test';
import { readFileSync } from 'node:fs';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const line = (id: string, panel: string, text: string, x: number, y: number) => ({ id, form: 'memo', paper: 'yellow', text, topics: [], stickers: [], mind: '제안', spot: { panel, x, y, rot: 0 }, at: 1798270000000 });
const LINES = [line('a', 'tiger', '등본 한 장이면 다 되는 새해', 5.6, 8.2), line('b', 'sheep', '점심시간에도 열린 창구', 1.6, 2.4)];

/** Comes back with own lines on the wall. `agent` = another browser; `sheet` = it can hand on files. */
async function visit(page: Page, { agent, sheet }: { agent?: string; sheet: boolean }) {
  await page.addInitScript(([lines, agent, sheet]) => {
    localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines }));
    if (agent) Object.defineProperty(navigator, 'userAgent', { value: agent, configurable: true });
    const w = window as unknown as { made: number; sent: File[] }; w.made = 0; w.sent = [];
    const { toBlob } = HTMLCanvasElement.prototype; HTMLCanvasElement.prototype.toBlob = function (...a) { w.made++; toBlob.apply(this, a); };
    Object.assign(navigator, { canShare: () => sheet, share: async (d: ShareData) => { w.sent.push(...d.files!); } });
  }, [LINES, agent, sheet] as const);
  await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor();
}
const made = (page: Page) => page.evaluate(() => (window as unknown as { made: number }).made);
const image = (page: Page) => page.getByRole('img', { name: /한 줄로 그리는 새해\. ‘/ });

test('the picture is made only when asked for, holds line, painting and name, and is saved', async ({ page }) => {
  const others: string[] = []; page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1') && !/^(blob|data):/.test(r.url()) || r.method() !== 'GET') others.push(r.url()); });
  await visit(page, { agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150', sheet: false });
  // straight from the scene that shows the line in the painting
  await button(page, '내 한 줄').click(); await button(page, '그림에서 찾기').click(); await button(page, '건너뛰기').click(); await expect(button(page, '병풍 전체 보기')).toBeInViewport({ ratio: 1 });
  expect(await made(page)).toBe(0);
  await button(page, '이미지 저장').click(); await expect(image(page)).toHaveAccessibleName(/점심시간에도 열린 창구.*붉은 양/); expect(await made(page)).toBe(1); await expect(image(page)).toBeInViewport({ ratio: 1 }); await expect(page.getByText(/내 사진이 들어 있어요/)).toBeHidden();
  const [file] = await Promise.all([page.waitForEvent('download'), button(page, '저장').click()]);
  expect(file.suggestedFilename()).toBe('saehae-hanjul.jpg');
  const jpg = readFileSync((await file.path())!).toString('base64');
  // looks into the file: the paper in its colour with dark words on it, the name beside, the painting on the right
  const seen = await page.evaluate(async b64 => {
    const i = new Image(); i.src = `data:image/jpeg;base64,${b64}`; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d')!; g.drawImage(i, 0, 0);
    const part = (x: number, y: number, w: number, h: number) => { const d = g.getImageData(x, y, w, h).data, m = [0, 0, 0]; let dark = 0; for (let k = 0; k < d.length; k += 4) { for (const j of [0, 1, 2]) m[j] += d[k + j] / (d.length / 4); if (d[k] + d[k + 1] + d[k + 2] < 260) dark++; } return { m, dark: dark / (d.length / 4) }; };
    return { w: c.width, h: c.height, paper: part(80, 120, 420, 380), name: part(200, 600, 80, 400), wool: part(700, 900, 250, 80) };
  }, jpg);
  expect([seen.w, seen.h]).toEqual([1080, 1350]);
  expect(seen.paper.m[0] - seen.paper.m[2]).toBeGreaterThan(90); expect(seen.paper.dark).toBeGreaterThan(0.02); expect(seen.name.dark).toBeGreaterThan(0.03); expect(seen.wool.m[0] - seen.wool.m[1]).toBeGreaterThan(60);
  await page.getByRole('dialog', { name: /내 한 줄이 담긴/ }).getByRole('button', { name: '닫기' }).click(); await expect(image(page)).toHaveCount(0); await expect(button(page, '이미지 저장')).toBeVisible(); expect(others).toEqual([]);
});

test('a phone gets its share sheet, a browser inside an app gets a picture to hold', async ({ page }) => {
  await visit(page, { agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) Version/27.2 Mobile Safari/604.1', sheet: true });
  await button(page, '내 한 줄').click(); await button(page, '이미지 저장').click(); await expect(button(page, '보내기')).toBeFocused(); await button(page, '보내기').click();
  expect(await page.evaluate(() => (window as unknown as { sent: File[] }).sent.map(f => [f.name, f.type, f.size > 50_000]))).toEqual([['saehae-hanjul.jpg', 'image/jpeg', true]]);

  await visit(page, { agent: 'Mozilla/5.0 (Linux; Android 16; wv) Chrome/150 Mobile Safari/537.36 KAKAOTALK/26.1.0 (INAPP)', sheet: false });
  await button(page, '내 한 줄').click(); await button(page, '이미지 저장').click(); await expect(page.getByText('이미지를 길게 눌러 저장해 주세요.')).toBeVisible();
  await expect(button(page, '저장')).toBeHidden(); await expect(button(page, '보내기')).toBeHidden(); await expect(image(page)).toBeInViewport({ ratio: 1 }); expect(await image(page).getAttribute('src')).toMatch(/^data:image\/jpeg/);
});

/** The finished picture, small. */
const pixels = (page: Page) => image(page).evaluate(async i => { const c = document.createElement('canvas'); c.width = 540; c.height = 675; const g = c.getContext('2d')!; g.drawImage(i as HTMLImageElement, 0, 0, 540, 675); return [...g.getImageData(0, 0, 540, 675).data]; });

test('made from the paper in the hand it is the same picture, and Escape closes only what lies on top', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await visit(page, { agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/150', sheet: false });
  await button(page, '내 한 줄').click(); await button(page, '이미지 저장').click(); await expect(image(page)).toBeVisible(); const held = await pixels(page);
  const dialog = page.getByRole('dialog', { name: /내 한 줄이 담긴/ }), hand = page.getByRole('dialog', { name: '내가 붙인 한 줄' });
  await page.keyboard.press('Escape'); await expect(dialog).toBeHidden(); await expect(hand).toBeVisible();
  // also when nothing in it has the focus any more
  await button(page, '이미지 저장').click(); await expect(image(page)).toBeVisible(); await image(page).click(); await page.keyboard.press('Escape'); await expect(dialog).toBeHidden(); await expect(hand).toBeVisible();
  await page.keyboard.press('Escape'); await expect(hand).toBeHidden();
  await button(page, '내 한 줄').click(); await page.keyboard.press('Escape');          // the button goes through both lines in turn
  await button(page, '내 한 줄').click(); await button(page, '그림에서 찾기').click(); await button(page, '이미지 저장').click(); await expect(image(page)).toBeVisible(); const hung = await pixels(page);
  expect(held.filter((v, i) => Math.abs(v - hung[i]) > 24).length).toBeLessThan(40);
});

test('the slip about this work is closed with Escape alone as well, with a paper in the hand behind it', async ({ page }) => {
  await visit(page, { sheet: false }); test.skip(page.viewportSize()!.width > 800, 'only narrow screens show the way to it meanwhile');
  await button(page, '내 한 줄').click(); const hand = page.getByRole('dialog', { name: '내가 붙인 한 줄' }), slip = page.getByRole('dialog', { name: '작품 안내' });
  await page.locator('#about').click(); await slip.getByRole('heading', { name: '작품 안내' }).click(); await page.keyboard.press('Escape'); await expect(slip).toBeHidden(); await expect(hand).toBeVisible();
});

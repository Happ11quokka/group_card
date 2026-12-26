import { expect, test, type Page } from './test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const opening = (page: Page) => page.getByRole('region', { name: /한옥 문이 열리고/ });
const write = (page: Page) => button(page, '한 줄 남기기');
test.use({ storageState: { cookies: [], origins: [] } });

test('the door opens onto the wall by itself, fills the screen, and does not come again', async ({ page }) => {
  await page.goto('/demo/'); await expect(opening(page)).toBeVisible(); await expect(write(page)).toBeHidden();
  const { width, height } = page.viewportSize()!, room = page.locator('[data-part=room]');
  const covers = await room.evaluate(e => ({ l: (e as HTMLElement).offsetLeft, t: (e as HTMLElement).offsetTop, w: (e as HTMLElement).offsetWidth, h: (e as HTMLElement).offsetHeight, src: getComputedStyle(e).backgroundImage }));
  expect(covers.l).toBeLessThanOrEqual(1); expect(covers.t).toBeLessThanOrEqual(1); expect(covers.l + covers.w).toBeGreaterThanOrEqual(width - 1); expect(covers.t + covers.h).toBeGreaterThanOrEqual(height - 1);
  expect(covers.src).toContain(width < height ? 'room-tall' : 'room-wide');
  const film = page.locator('.intro-film'); await expect.poll(() => film.evaluate(v => (v as HTMLVideoElement).currentTime)).toBeGreaterThan(0.2);
  expect(await film.evaluate(v => (v as HTMLVideoElement).videoWidth < (v as HTMLVideoElement).videoHeight)).toBe(width < height);
  await expect(page.getByRole('heading', { name: '한 줄로 그리는 새해' })).toBeInViewport();        // from the first moment to the wall
  await expect(opening(page)).toHaveCount(0, { timeout: 12_000 }); await expect(write(page)).toBeVisible();
  await page.reload(); await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0);
});

test('without the film the doors open by themselves', async ({ page }) => {
  await page.route('**/intro/*.mp4', r => r.abort()); await page.goto('/demo/'); await expect(opening(page)).toBeVisible();
  const leaf = () => page.locator('[data-part=left]').evaluate(e => new DOMMatrix(getComputedStyle(e).transform).m11);         // 1 = closed, 0 = at a right angle
  await expect.poll(leaf).toBeLessThan(0.5); await expect(page.locator('.intro-film')).toHaveCount(0);
  await expect(opening(page)).toHaveCount(0, { timeout: 12_000 }); await expect(write(page)).toBeVisible();
});

test('a browser that never answers whether it plays the film holds nobody up', async ({ page }) => {
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => new Promise(() => {}); });
  await page.goto('/demo/'); await expect(opening(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0, { timeout: 12_000 }); await expect(write(page)).toBeVisible();
});

test('it can be skipped at any time, with the button, a touch or a key', async ({ page }) => {
  for (const skip of [() => button(page, '건너뛰기').click(), () => page.mouse.click(200, 420), () => page.keyboard.press('Escape')]) {
    await page.goto('/demo/'); await page.evaluate(() => localStorage.clear()); await page.reload();
    await expect(opening(page)).toBeVisible(); await skip(); await expect(opening(page)).toHaveCount(0, { timeout: 1500 }); await expect(write(page)).toBeVisible();
  }
  await write(page).click(); await expect(page.getByRole('textbox', { name: '한 줄 쓰기' })).toBeVisible();
});

test('without its pictures there is just the wall', async ({ page }) => {
  await page.route('**/intro/*', r => r.abort()); await page.goto('/demo/');
  await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0);
  // pictures that never arrive hold nobody up either
  await page.unroute('**/intro/*'); await page.route('**/intro/*', () => {}); await page.reload({ waitUntil: 'commit' }); await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0);
});

test('with reduced motion it is neither shown nor loaded', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); const asked: string[] = []; page.on('request', r => { if (r.url().includes('/intro/')) asked.push(r.url()); });
  await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor(); await expect(write(page)).toBeVisible(); expect(asked).toEqual([]);
});

test('the door does not open over the page that says the wall could not be loaded', async ({ page }) => {
  let come = () => {}; const later = new Promise<void>(done => { come = done; });
  await page.route('**/art/sheets.webp', r => r.abort()); await page.route('**/intro/*.webp', async r => { await later; await r.continue(); });
  await page.goto('/demo/', { waitUntil: 'commit' }); await expect(page.getByRole('heading', { name: '벽을 불러오지 못했어요' })).toBeVisible();
  const last = page.waitForResponse(/leaf-right\.webp/); come(); await last; await page.waitForTimeout(600);
  await expect(opening(page)).toHaveCount(0); await expect(button(page, '다시 열기')).toBeInViewport();
});

test('the switch of the page for less movement counts as well', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:still', '1')); const asked: string[] = []; page.on('request', r => { if (r.url().includes('/intro/')) asked.push(r.url()); });
  await page.goto('/demo/'); await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0); expect(asked).toEqual([]);
});

import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const opening = (page: Page) => page.getByRole('region', { name: /한옥 문이 열리고/ });
const write = (page: Page) => button(page, '한 줄 남기기');
test.use({ storageState: { cookies: [], origins: [] } });

test('the door opens onto the wall by itself, fills the screen, and does not come again', async ({ page }) => {
  await page.goto('/'); await expect(opening(page)).toBeVisible(); await expect(write(page)).toBeHidden();
  const { width, height } = page.viewportSize()!, room = page.locator('[data-part=room]');
  const covers = await room.evaluate(e => ({ l: (e as HTMLElement).offsetLeft, t: (e as HTMLElement).offsetTop, w: (e as HTMLElement).offsetWidth, h: (e as HTMLElement).offsetHeight, src: getComputedStyle(e).backgroundImage }));
  expect(covers.l).toBeLessThanOrEqual(1); expect(covers.t).toBeLessThanOrEqual(1); expect(covers.l + covers.w).toBeGreaterThanOrEqual(width - 1); expect(covers.t + covers.h).toBeGreaterThanOrEqual(height - 1);
  expect(covers.src).toContain(width < height ? 'room-tall' : 'room-wide');
  await expect(page.getByRole('heading', { name: '한 줄로 그리는 새해' })).toBeInViewport();        // from the first moment to the wall
  await expect(opening(page)).toHaveCount(0, { timeout: 12_000 }); await expect(write(page)).toBeVisible();
  await page.reload(); await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0);
});

test('it can be skipped at any time, with the button, a touch or a key', async ({ page }) => {
  for (const skip of [() => button(page, '건너뛰기').click(), () => page.mouse.click(200, 420), () => page.keyboard.press('Escape')]) {
    await page.goto('/'); await page.evaluate(() => localStorage.clear()); await page.reload();
    await expect(opening(page)).toBeVisible(); await skip(); await expect(opening(page)).toHaveCount(0, { timeout: 1500 }); await expect(write(page)).toBeVisible();
  }
  await write(page).click(); await expect(page.getByRole('textbox', { name: '한 줄 쓰기' })).toBeVisible();
});

test('without its pictures there is just the wall', async ({ page }) => {
  await page.route('**/intro/*', r => r.abort()); await page.goto('/');
  await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0);
  // pictures that never arrive hold nobody up either
  await page.unroute('**/intro/*'); await page.route('**/intro/*', () => {}); await page.reload({ waitUntil: 'commit' }); await expect(write(page)).toBeVisible(); await expect(opening(page)).toHaveCount(0);
});

test('with reduced motion it is neither shown nor loaded', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); const asked: string[] = []; page.on('request', r => { if (r.url().includes('/intro/')) asked.push(r.url()); });
  await page.goto('/'); await page.locator('#app[data-panels=ready]').waitFor(); await expect(write(page)).toBeVisible(); expect(asked).toEqual([]);
});

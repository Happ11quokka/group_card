// What only shows in a Chrome like that of visitors: with scrollbars that take room, as on Windows, and with the cache that brings a page back just as
// it was left. All other tests run without both.
import { expect, test } from './test';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars', '--disable-back-forward-cache'] } });

test('the scrollbar of what one reads scrolls and closes nothing, a press beside it does', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no such scrollbars'); await page.setViewportSize({ width: 1366, height: 600 }); const dialog = page.getByRole('dialog'), bars = () => page.addStyleTag({ content: '::-webkit-scrollbar { width: 15px; } ::-webkit-scrollbar-thumb { background: #555; }' });
  await page.goto('/village/#study'); await page.locator('#village:not([aria-busy])').waitFor(); await bars(); await page.getByRole('button', { name: '바뀐 일 읽기' }).click(); await expect(dialog).toBeVisible();
  const box = await dialog.evaluate(d => { const r = d.getBoundingClientRect(); return { right: r.right, left: r.left, middle: r.top + r.height / 2, bar: (d as HTMLElement).offsetWidth - d.clientWidth }; }); expect(box.bar, 'a scrollbar that takes room').toBeGreaterThan(8);
  await page.mouse.click(box.right - 6, box.middle); await expect(dialog).toBeVisible(); await expect.poll(() => dialog.evaluate(d => d.scrollTop)).toBeGreaterThan(50); await page.mouse.click(box.left - 40, box.middle); await expect(dialog).toBeHidden();
  // the same at the desk of the wall
  await page.goto('/wall/#desk'); await page.locator('#app[data-panels=ready]').waitFor(); await bars(); const desk = page.getByRole('dialog', { name: '한 줄 남기기' }); await page.setViewportSize({ width: 1366, height: 540 }); await expect.poll(() => desk.evaluate(d => innerWidth - d.clientWidth)).toBeGreaterThan(8);
  await page.mouse.click(1366 - 6, 400); await expect(desk).toBeVisible(); await page.mouse.click(20, 300); await expect(desk).toBeHidden();
});

test.describe('going back', () => {
  test.use({ ownServer: {} });
  test('from the desk to the easy page the words are the newest ones, and none are left once they are up', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); const easy = page.getByRole('textbox', { name: /바꾸고 싶은 점/ }), words = page.getByRole('textbox', { name: '한 줄 쓰기' }), back = () => page.evaluate(() => { setTimeout(() => history.back()); });
    await page.goto('/write/'); await page.evaluate(() => { (window as unknown as { same: boolean }).same = true; }); await easy.fill('첫 번째 글');
    await page.getByRole('link', { name: '종이와 스티커로 꾸미기' }).click(); await words.fill('책상에서 고친 더 좋은 글'); await back(); await expect(easy).toHaveValue('책상에서 고친 더 좋은 글');
    expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same), 'the page came out of the cache').toBe(true);
    await page.getByRole('button', { name: '제안', exact: true }).click(); expect(await page.evaluate(() => localStorage.getItem('saehae-public:unsent'))).toContain('책상에서 고친 더 좋은 글');
    await page.getByRole('link', { name: '종이와 스티커로 꾸미기' }).click(); await page.locator('#app[data-lines=ready]').waitFor(); await page.getByRole('button', { name: '붙이기' }).click(); await expect(page.getByText('붙였어요.')).toBeVisible(); await back();
    await expect(easy).toHaveValue(''); await expect(page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('listitem')).toHaveCount(1);
  });
});

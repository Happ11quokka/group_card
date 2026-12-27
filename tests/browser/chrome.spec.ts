// What only shows in a Chrome like that of visitors: with scrollbars that take room, as on Windows, and with the cache that brings a page back just as
// it was left. All other tests run without both.
import { decide, shown, signIn } from './lines';
import { expect, test, type Page } from './test';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars', '--disable-back-forward-cache'] } });

test('the scrollbar of what one reads scrolls and closes nothing, a press beside it does', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no such scrollbars'); await page.setViewportSize({ width: 1366, height: 600 }); const dialog = page.getByRole('dialog'), bars = () => page.addStyleTag({ content: '::-webkit-scrollbar { width: 15px; } ::-webkit-scrollbar-thumb { background: #555; }' });
  await page.goto('/village/#study'); await page.locator('#village:not([aria-busy])').waitFor(); await bars(); await page.getByRole('button', { name: '바뀐 일 읽기' }).click(); await expect(dialog).toBeVisible();
  const box = await dialog.evaluate(d => { const r = d.getBoundingClientRect(); return { right: r.right, left: r.left, middle: r.top + r.height / 2, bar: (d as HTMLElement).offsetWidth - d.clientWidth }; }); expect(box.bar, 'a scrollbar that takes room').toBeGreaterThan(8);
  // a scrollbar that has just come does not react at once
  await expect(async () => { await page.mouse.click(box.right - 6, box.middle); await expect(dialog).toBeVisible({ timeout: 100 }); expect(await dialog.evaluate(d => d.scrollTop)).toBeGreaterThan(50); }).toPass(); await page.mouse.click(box.left - 40, box.middle); await expect(dialog).toBeHidden();
  // the same at the desk of the wall
  await page.goto('/wall/#desk'); await page.locator('#app[data-panels=ready]').waitFor(); await bars(); const desk = page.getByRole('dialog', { name: '한 줄 남기기' }); await page.setViewportSize({ width: 1366, height: 540 }); await expect.poll(() => desk.evaluate(d => innerWidth - d.clientWidth)).toBeGreaterThan(8);
  await expect(async () => { await page.mouse.click(1366 - 6, 500); await expect(desk).toBeVisible({ timeout: 100 }); expect(await desk.evaluate(d => d.scrollTop)).toBeGreaterThan(10); }).toPass(); await page.mouse.click(20, 300); await expect(desk).toBeHidden();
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

  const setup = (page: Page) => ({ easy: page.getByRole('textbox', { name: /바꾸고 싶은 점/ }), words: page.getByRole('textbox', { name: '한 줄 쓰기' }), done: page.getByRole('group', { name: '붙였어요' }), button: (name: string) => page.getByRole('button', { name, exact: true }),
    /** and it has to be the very page that was left */
    back: async (url: RegExp) => { await page.evaluate(() => { setTimeout(() => history.back()); }); await expect(page).toHaveURL(url); await expect.poll(() => page.evaluate(() => (window as unknown as { same?: boolean }).same).catch(() => undefined)).toBe(true); }, mark: () => page.evaluate(() => { (window as unknown as { same: boolean }).same = true; }) });
  test('a second line that was begun meanwhile is there, and not thrown away for the first one', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); const { easy, words, done, button, back, mark } = setup(page); await page.goto('/write/'); await mark(); await easy.fill('첫 번째 글'); await button('붙이기').click(); await expect(done).toBeVisible();
    await page.getByRole('link', { name: '함께 쓰는 병풍 보기' }).click(); await page.locator('#app[data-lines=ready]').waitFor(); await mark(); await page.getByRole('link', { name: '한 줄 쓰기', exact: true }).click(); await easy.fill('두 번째 글'); await mark();
    await page.getByRole('link', { name: '종이와 스티커로 꾸미기' }).click(); await expect(words).toHaveValue('두 번째 글'); await words.fill('더 좋은 두 번째 글'); await back(/\/write\/$/); await expect(easy).toHaveValue('더 좋은 두 번째 글'); await back(/\/wall\/$/); await back(/\/write\/$/);
    await expect(done).toBeHidden(); await expect(easy).toHaveValue('더 좋은 두 번째 글'); await button('붙이기').click(); await expect(done).toContainText('더 좋은 두 번째 글'); await button('한 줄 더 쓰기').click(); await expect(easy).toHaveValue('');
  });
  test('what is said about a line that is up is true of it now', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); const { easy, done, button, back, mark } = setup(page); await page.goto('/write/'); await easy.fill('기다리는 글'); await button('붙이기').click(); await expect(done).toContainText('지금은 확인 중이에요'); await mark();
    const away = () => page.getByRole('link', { name: '함께 쓰는 병풍 보기' }).click(), { id } = await signIn(request).then(async () => (await (await request.get('/api/admin/lines')).json()).lines[0]);
    await away(); await decide(request, id, 'shown'); await back(/\/write\/$/); await expect(done).toContainText('이제 모두에게 보여요.'); await away(); await decide(request, id, 'hidden'); await back(/\/write\/$/); await expect(done).toContainText('지금은 가려져 있어요.');
    // taken back on another page: nothing is said to be up
    await away(); await page.locator('#app[data-lines=ready]').waitFor(); await mark(); await page.goto('/write/?q=x'); await page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('button', { name: '지우기' }).click(); await button('네, 지울게요').click(); await expect(page.getByText('지웠어요.')).toBeVisible(); await back(/\/wall\/$/); await back(/\/write\/$/);
    await expect(done).toBeHidden(); await expect(easy).toHaveValue(''); await expect(page.getByRole('heading', { name: '내가 쓴 한 줄' })).toBeHidden();
  });
  test('a wall that comes back lays the newest paper on its desk, not the one it was left with', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); const { words, button, back, mark } = setup(page), color = (name: string) => page.getByRole('button', { name, exact: true }), ready = () => page.locator('#app[data-panels=ready][data-lines=ready]').waitFor();
    await page.goto('/wall/#desk'); await ready(); await words.fill('꾸미던 글'); await color('하양').click(); await button('닫기').click(); await mark(); await page.getByRole('link', { name: '한 줄 쓰기', exact: true }).click(); await expect(page).toHaveURL(/\/write\/$/); await mark();
    await page.getByRole('link', { name: '종이와 스티커로 꾸미기' }).click(); await ready(); await expect(color('하양')).toHaveAttribute('aria-pressed', 'true'); await color('파랑').click(); await page.getByRole('button', { name: /^엽서/ }).click(); await button('꾸미기').click(); await button('청사초롱').click(); await expect(page.locator('.piece')).toHaveCount(1);
    await back(/\/write\/$/); await back(/\/wall\/$/); await page.evaluate(() => { location.hash = '#desk'; });
    await expect(words).toHaveValue('꾸미던 글'); await expect(color('파랑')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('.piece')).toHaveCount(1); await expect(page.getByRole('button', { name: /^엽서/ })).toHaveAttribute('aria-pressed', 'true');
    await words.fill('고친 글'); const kept = await page.evaluate(() => localStorage.getItem('saehae-public:drafts')); for (const part of ['blue', 'postcard', 'lantern', '고친 글']) expect(kept).toContain(part);
  });
  test('a line that was taken back on another page has left the wall, and the hand', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); const { easy, button, back, mark } = setup(page); await shown(request, '다른 사람의 글'); await page.goto('/write/'); await easy.fill('지울 글'); await button('붙이기').click(); await page.getByRole('link', { name: '그림에서 내 한 줄 보기' }).click(); await page.locator('#app[data-panels=ready][data-lines=ready]').waitFor(); await mark();
    const flag = page.locator('.flag.here'), hand = page.getByRole('dialog', { name: '내가 쓴 한 줄' }), b = (await flag.boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect(hand).toBeVisible(); await hand.getByRole('link', { name: /^내가 쓴 한 줄/ }).click();
    await page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('button', { name: '지우기' }).click(); await button('네, 지울게요').click(); await expect(page.getByText('지웠어요.')).toBeVisible(); await back(/\/wall\//);
    await expect(hand).toBeHidden(); await expect(flag).toHaveCount(0); await expect(page.locator('#notes li').filter({ hasText: '지울 글' })).toHaveCount(0); await expect(page).toHaveURL('/wall/?screen=1'); await expect(page.locator('#count')).toHaveText('모두의 한 줄 1개가 붙어 있어요');
  });
});

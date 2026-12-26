// What has changed elsewhere, in the study and on its own page, and the way from an own line to where the government takes proposals.
import { shown } from './lines';
import { expect, test, type BrowserContext, type Page } from './test';

test.use({ ownServer: {} });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }), PROPOSE = '정부에 정식으로 제안하기', THERE = /^https:\/\/www\.modu\.go\.kr\/front\/propseTalk\/govInnovPage\.do\?menu_id=807$/;
const mine = (page: Page) => page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('listitem'), done = (page: Page) => page.getByRole('group', { name: '붙였어요' });
/** No test knocks at the government's door. */
const stayHere = (context: BrowserContext) => context.route(/\.go\.kr\//, r => r.fulfill({ contentType: 'text/html', body: '<title>there</title>' }));
/** and a moment later: what comes to lie under 붙이기 does not answer the second half of a double tap */
async function put(page: Page, words: string) { await page.goto('/write/'); await page.getByRole('textbox', { name: /바꾸고 싶은 점/ }).fill(words); await button(page, '붙이기').click(); await expect(done(page)).toContainText(words); await page.waitForTimeout(700); }
const words = (page: Page) => page.locator('.elsewhere, .change, .checked').evaluateAll(all => all.map(e => e.textContent));

test('every example has its source, its day and a link, and is not claimed for this page', async ({ page }) => {
  await page.goto('/write/'); await page.getByRole('link', { name: '의견을 내서 바뀐 일 보기' }).click(); await expect(page).toHaveURL('/changes/'); await expect(page.getByRole('heading', { level: 1, name: '의견을 내서 바뀐 일' })).toBeVisible();
  await expect(page.getByText('이 페이지에서 이룬 일이 아니에요')).toBeVisible(); await expect(page.getByText('원문은 2026년 12월 27일에 열어 확인했어요')).toBeVisible();
  const all = page.locator('.change'); expect(await all.count()).toBeGreaterThanOrEqual(2);
  for (const one of await all.all()) {
    await expect(one).toContainText(/출처: .+ “.+”, 202\d년 \d+월 \d+일/); const link = one.getByRole('link', { name: '원문 보기 (새 창)' });
    await expect(link).toHaveAttribute('href', /^https:\/\/www\.mois\.go\.kr\//); await expect(link).toHaveAttribute('target', '_blank'); await expect(link).toHaveAttribute('rel', /noopener/);
  }
  await expect(page.getByRole('link', { name: /정부혁신 국민제안 열기/ })).toHaveAttribute('href', THERE); await expect(page.getByRole('link', { name: /국민신문고 열기/ })).toHaveAttribute('href', 'https://www.epeople.go.kr/');
});

test('in the study the same words can be read, from the button and from the wall', async ({ page, isMobile }) => {
  await page.goto('/changes/'); const there = await words(page); expect(there.length).toBeGreaterThan(3);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/village/#study'); await page.locator('#village:not([aria-busy])').waitFor(); const dialog = page.getByRole('dialog', { name: '의견을 내서 바뀐 일' });
  await expect(dialog).toBeHidden(); await button(page, '바뀐 일 읽기').press('Enter'); await expect(dialog).toBeVisible(); expect(await words(page)).toEqual(there);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Escape'); await expect(dialog).toBeHidden(); await expect(button(page, '바뀐 일 읽기')).toBeFocused();
  // the sheets on the wall are hung up a moment after the room is there
  const [x, y] = isMobile ? [238, 420] : [815, 385];
  await expect(async () => { await page.mouse.click(x, y); await expect(dialog).toBeVisible({ timeout: 500 }); }).toPass();
  await expect(button(page, '닫기')).toBeInViewport({ ratio: 1 }); await button(page, '닫기').click(); await expect(dialog).toBeHidden();
  await button(page, '마당').click(); await expect(button(page, '바뀐 일 읽기')).toBeHidden();
});

test('without 3D the village leads to the examples', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; }); await page.goto('/village/'); await page.getByRole('link', { name: '의견을 내서 바뀐 일 읽기' }).click(); await expect(page).toHaveURL('/changes/'); await expect(page.locator('.change').first()).toBeVisible();
});

test('one press copies the line and opens the place for proposals, after writing and from the own lines', async ({ page, context, baseURL }) => {
  await stayHere(context); await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL }); await put(page, '같은 서류를 <b>또</b> 내지 않게');
  const copied = () => page.evaluate(() => navigator.clipboard.readText()), press = async (where: ReturnType<typeof done>) => {
    await page.evaluate(() => navigator.clipboard.writeText('something else')); const [opened] = await Promise.all([context.waitForEvent('page'), where.getByRole('button', { name: PROPOSE }).click()]);
    await expect(opened).toHaveURL(THERE); expect(await opened.evaluate(() => window.opener)).toBeNull(); await opened.close(); await page.bringToFront(); expect(await copied()).toBe('같은 서류를 <b>또</b> 내지 않게'); await expect(where).toContainText('글을 복사했어요'); await expect(where.getByRole('link', { name: /안 열렸으면/ })).toHaveAttribute('href', THERE);
  };
  // said before it is pressed
  for (const said of ['여기 쓴 글은 자동으로 접수되지 않아요', '실명인증이 필요해요', '민원은 국민신문고에']) await expect(done(page)).toContainText(said);
  await press(done(page)); await expect(done(page).getByRole('button', { name: PROPOSE })).toBeFocused();
  await page.reload(); await expect(page.getByText('여기 쓴 글은 자동으로 접수되지 않아요')).toBeVisible(); await expect(page.getByRole('link', { name: /국민신문고 열기/ })).toHaveAttribute('href', 'https://www.epeople.go.kr/'); await press(mine(page).first());
  // the question whether to take it back stands alone, and leaves everything as it was
  await mine(page).getByRole('button', { name: '지우기' }).click(); await expect(mine(page).getByRole('button', { name: PROPOSE })).toBeHidden(); await button(page, '그만두기').click(); await expect(mine(page).getByRole('button', { name: PROPOSE })).toBeVisible();
});

test('where copying is not allowed the words are shown for copying by hand, before anything opens', async ({ page, context }) => {
  await stayHere(context); await page.addInitScript(() => { document.execCommand = () => false; Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); });
  await put(page, '복사가 막힌 곳의 한 줄'); await done(page).getByRole('button', { name: PROPOSE }).click(); const box = done(page).getByRole('textbox', { name: '복사할 글' });
  await expect(box).toHaveValue('복사가 막힌 곳의 한 줄'); await expect(box).toBeFocused(); expect(await box.evaluate((b: HTMLTextAreaElement) => b.value.slice(b.selectionStart, b.selectionEnd))).toBe('복사가 막힌 곳의 한 줄'); expect(context.pages()).toHaveLength(1);
  const [opened] = await Promise.all([context.waitForEvent('page'), done(page).getByRole('link', { name: /정부혁신 국민제안 열기/ }).click()]); await expect(opened).toHaveURL(THERE);
});

test('others are not offered to hand in what somebody else wrote, and nothing calls itself 공식', async ({ page, request }) => {
  await shown(request, '다른 사람의 한 줄'); await page.goto('/write/'); await expect(page.getByRole('list', { name: '모두의 한 줄' })).toContainText('다른 사람의 한 줄'); await expect(button(page, PROPOSE)).toHaveCount(0);
  await put(page, '내 한 줄'); for (const path of ['', '/changes/', '/village/']) { if (path) await page.goto(path); expect(await page.locator('body').evaluate(b => b.textContent), path).not.toContain('공식'); }
});

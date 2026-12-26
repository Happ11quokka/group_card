// What becomes of one's own lines, and finding those of others.
import { randomUUID } from 'node:crypto';
import { decide, send, shown, signIn, write } from './lines';
import { expect, test, type Page } from './test';

test.use({ ownServer: {} });
const text = (page: Page) => page.getByRole('textbox', { name: /바꾸고 싶은 점/ }), button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }), go = (page: Page) => button(page, '붙이기');
const mine = (page: Page) => page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('listitem'), all = (page: Page) => page.getByRole('list', { name: '모두의 한 줄' }).getByRole('listitem');
const done = (page: Page) => page.getByRole('group', { name: '붙였어요' }), wrong = (page: Page) => page.getByRole('alert').first();
const put = async (page: Page, words: string) => { await text(page).fill(words); await go(page).click(); await expect(done(page)).toContainText(words); };
/** The line arrives and its answer does not, once. */
async function loseAnswer(page: Page) {
  let lost = false; await page.route('**/api/lines', async r => { if (r.request().method() !== 'POST' || lost) return r.fallback(); lost = true; await r.fetch(); await r.abort(); });
}
const waiting = async (page: Page) => { await signIn(page.request); return ((await (await page.request.get('/api/admin/lines')).json()).lines as { text: string }[]).map(l => l.text); };

test('says what became of every line, and takes one back everywhere', async ({ page, request, browser, baseURL }) => {
  await page.goto('/write/'); await expect(page.getByRole('heading', { name: '내가 쓴 한 줄' })).toBeHidden();
  for (const words of ['가려질 한 줄', '보이게 될 한 줄', '아직 기다리는 한 줄']) { await put(page, words); await button(page, '한 줄 더 쓰기').click(); }
  await signIn(request); const { lines } = await (await request.get('/api/admin/lines')).json(), id = (words: string) => lines.find((l: { text: string }) => l.text === words).id;
  await decide(request, id('가려질 한 줄'), 'hidden'); await decide(request, id('보이게 될 한 줄'), 'shown');
  await page.reload(); await expect(mine(page)).toHaveText([/아직 기다리는 한 줄\s*확인 중.*아직 나에게만 보여요/, /보이게 될 한 줄\s*모두에게 보여요/, /가려질 한 줄\s*가려졌어요.*지금은 나에게만 보여요/]); await expect(all(page)).toHaveCount(1);

  const card = mine(page).filter({ hasText: '보이게 될 한 줄' }); await card.getByRole('button', { name: '지우기' }).click(); await expect(card).toContainText('정말 지울까요?'); await expect(button(page, '그만두기')).toBeFocused();
  await button(page, '그만두기').click(); await expect(mine(page)).toHaveCount(3); await expect(card.getByRole('button', { name: '지우기' })).toBeFocused();
  // without a connection it stays, and says why
  await card.getByRole('button', { name: '지우기' }).click(); await page.route('**/api/lines/*', r => r.abort()); await button(page, '네, 지울게요').click(); await expect(card.getByRole('alert')).toContainText('서버와 연결하지 못했어요'); await page.unroute('**/api/lines/*');
  await button(page, '네, 지울게요').click(); await expect(mine(page)).toHaveCount(2); await expect(page.getByText('지웠어요. 이제 아무에게도 보이지 않아요.')).toBeVisible(); await expect(all(page)).toHaveCount(0); await expect(page.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible();
  await page.reload(); await expect(mine(page)).toHaveCount(2);

  const other = await browser.newContext({ baseURL }), reader = await other.newPage(); await reader.goto('/write/'); await expect(reader.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible(); await expect(all(reader)).toHaveCount(0); await other.close();
  expect((await request.get(`/api/lines/${id('보이게 될 한 줄')}`)).status()).toBe(404); for (const s of ['shown', 'waiting', 'hidden']) expect(await (await request.get(`/api/admin/lines?status=${s}`)).text()).not.toContain('보이게 될');
});

test('nothing of a line is kept once it is taken back, and only its key can do that', async ({ request, server }) => {
  const first = await shown(request, '지울 한 줄', { mind: '제안' }), answer = await shown(request, '이어 쓴 한 줄', { replyTo: first.id }), remove = (id: string, headers = {}) => request.delete(`/api/lines/${id}`, { headers });
  for (const headers of [{}, { 'X-Line-Key': randomUUID() }, { 'X-Line-Key': answer.key }, { 'X-Line-Key': 'x' }]) { const no = await remove(first.id, headers); expect(no.status()).toBe(403); expect((await no.json()).message).toContain('쓴 사람만'); }
  expect((await request.get(`/api/lines/${first.id}`)).status()).toBe(200);
  expect((await remove(first.id, { 'X-Line-Key': first.key })).status()).toBe(204); expect((await remove(first.id, { 'X-Line-Key': first.key })).status()).toBe(404);
  // whoever went on from it keeps the own line
  const left = await (await request.get('/api/lines')).json(); expect(left).toMatchObject({ total: 1, lines: [{ text: '이어 쓴 한 줄' }] }); expect(left.lines[0]).not.toHaveProperty('replyTo');
  const kept = await server.everything(); expect(kept).toContain('이어 쓴'); expect(kept).not.toMatch(/지울 한 줄/);
});

test('tells the lines of a browser by their keys alone', async ({ request }) => {
  const a = await write(request, '하나'), b = await write(request, '둘'), ask = (keys: unknown) => request.post('/api/mine', { data: { keys } });
  expect((await (await ask([b.key, randomUUID(), a.key])).json()).lines).toMatchObject([{ text: '둘', status: 'waiting' }, null, { text: '하나' }]);
  for (const odd of [undefined, 'x', ['x'], [5], Array.from({ length: 51 }, () => randomUUID())]) expect((await ask(odd)).status()).toBe(400);
});

test('finds words inside words, topics, and kinds, in parts', async ({ request, page }) => {
  await shown(request, '#주차장이 너무 좁아요', { mind: '불편' }); await shown(request, '관공서 #주차가 어려워요 100%', { mind: '불편' }); await shown(request, '무인발급기 옆에 의자를 놓아 주세요', { mind: '제안' }); await shown(request, 'KTX 역에도 발급기가 있으면'); await write(request, '아직 확인 중인 발급기');
  for (let i = 1; i <= 21; i++) await shown(request, `새해 소원 ${i}`, { mind: '바람' });
  const found = async (q: string, mind = '') => { const a = await request.get('/api/lines', { params: { q, mind } }); expect(a.status(), q).toBe(200); const { lines, total } = await a.json(); expect(total).toBeGreaterThanOrEqual(lines.length); return lines.map((l: { text: string }) => l.text.slice(0, 7)); };
  expect(await found('발급기')).toEqual(['KTX 역에도', '무인발급기 옆']); expect(await found('  의자   발급 ')).toEqual(['무인발급기 옆']); expect(await found('ktx')).toEqual(['KTX 역에도']); expect(await found('주차')).toHaveLength(2);
  expect(await found('#주차')).toEqual(['관공서 #주차']); expect(await found('#주차 좁아요')).toEqual([]); expect(await found('#주차장')).toEqual(['#주차장이 너']); expect(await found('100%')).toHaveLength(1);
  for (const plain of ['%', '_', '\\', "'", '#', '(', '.*']) expect((await found(plain)).length, plain).toBeLessThan(5);
  expect(await found('', '제안')).toEqual(['무인발급기 옆']); expect(await found('발급기', '불편')).toEqual([]);
  expect((await request.get('/api/lines?mind=nonsense')).status()).toBe(400); expect((await request.get('/api/lines', { params: { q: '가'.repeat(121) } })).status()).toBe(400);

  await page.goto('/write/'); const box = page.getByRole('searchbox', { name: '낱말이나 #주제로 찾기' }), kind = (name: string) => page.getByRole('radio', { name });
  await box.fill('발급기'); await box.press('Enter'); await expect(page.getByText('찾은 글은 2개예요')).toBeVisible(); await expect(all(page)).toHaveCount(2); await expect(button(page, '찾기')).toBeFocused();
  await kind('제안').check(); await expect(all(page)).toHaveText([/무인발급기 옆에/]);
  await page.reload(); await expect(all(page)).toHaveText([/무인발급기 옆에/]); await expect(box).toHaveValue('발급기'); await expect(kind('제안')).toBeChecked();                // it is still there
  await box.fill('#없는주제'); await button(page, '찾기').click(); await expect(page.getByText('찾는 글이 없어요. #을 빼거나 더 짧은 낱말로 찾아 보세요.')).toBeVisible(); await expect(all(page)).toHaveCount(0);
  await button(page, '모든 글 보기').click(); await expect(all(page)).toHaveCount(20); await expect(box).toHaveValue(''); await expect(kind('모두')).toBeChecked(); await expect(page).toHaveURL('/write/');
  // the parts of a search are parts of that search
  await kind('바람').check(); await expect(page.getByText('찾은 글은 21개예요')).toBeVisible(); await button(page, '더 보기').click(); await expect(all(page)).toHaveCount(21); await expect(all(page).filter({ hasText: '새해 소원' })).toHaveCount(21); await expect(button(page, '더 보기')).toBeHidden();
});

test('a slow answer to an earlier search does not replace the later one', async ({ request, page }) => {
  await shown(request, '사과 한 알'); await shown(request, '배 한 알'); await page.goto('/write/'); await expect(all(page)).toHaveCount(2);
  let late: () => void = () => {}; const held = new Promise<void>(go => { late = go; });
  await page.route(url => url.searchParams.get('q') === '사과', async r => { await held; await r.continue(); });
  const box = page.getByRole('searchbox'); await box.fill('사과'); await box.press('Enter'); await box.fill('배'); await box.press('Enter'); await expect(all(page)).toHaveText([/배 한 알/]);
  const came = page.waitForResponse(r => r.url().includes(encodeURIComponent('사과'))); late(); await came; await page.waitForTimeout(100); await expect(all(page)).toHaveText([/배 한 알/]); await expect(page.getByText('찾은 글은 1개예요')).toBeVisible();
});

test('what is being written is still there after a reload, until it is up', async ({ page, context }) => {
  await page.goto('/write/'); await text(page).fill('서류를 한 번만 내고 싶'); await button(page, '바람').click(); await page.reload(); await expect(text(page)).toHaveValue('서류를 한 번만 내고 싶'); await expect(button(page, '바람')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('#count')).toHaveText('27자 남았어요');
  await context.setOffline(true); await go(page).click(); await expect(wrong(page)).toContainText('서버와 연결하지 못했어요'); await expect(button(page, '다시 시도')).toBeVisible(); await expect(text(page)).toHaveValue('서류를 한 번만 내고 싶');
  await context.setOffline(false); await page.reload(); await expect(text(page)).toHaveValue('서류를 한 번만 내고 싶'); await go(page).click(); await expect(done(page)).toBeVisible();
  await page.reload(); await expect(text(page)).toHaveValue(''); await expect(mine(page)).toHaveCount(1);
});

test('a line whose answer got lost is never lost itself', async ({ page }) => {
  await page.goto('/write/'); await loseAnswer(page); await text(page).fill('답을 못 받은 한 줄'); await go(page).click(); await expect(button(page, '다시 시도')).toBeVisible();
  // other words are another line; the first one turns up among the own ones and can be taken back
  await text(page).fill('고쳐 쓴 한 줄'); await expect(button(page, '다시 시도')).toBeHidden(); await go(page).click(); await expect(done(page)).toContainText('고쳐 쓴 한 줄');
  await expect(mine(page)).toHaveText([/고쳐 쓴 한 줄/, /답을 못 받은 한 줄/]); await expect(page.getByText('앞에서 보낸 글도 잘 붙어 있어요')).toBeVisible();
  await mine(page).last().getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(mine(page)).toHaveCount(1); expect(await waiting(page)).toEqual(['고쳐 쓴 한 줄']);
});

test('after a lost answer and a reload the page knows that the line is up', async ({ page }) => {
  await page.goto('/write/'); await loseAnswer(page); await text(page).fill('닫기 직전에 보낸 한 줄'); await go(page).click(); await expect(button(page, '다시 시도')).toBeVisible();
  await page.reload(); await expect(done(page)).toContainText('닫기 직전에 보낸 한 줄'); await expect(mine(page)).toHaveCount(1); await button(page, '한 줄 더 쓰기').click(); await expect(text(page)).toHaveValue(''); expect(await waiting(page)).toHaveLength(1);
});

test('somebody else answering in place of the server costs no line and no key', async ({ page }) => {
  await page.goto('/write/'); await put(page, '지키고 싶은 한 줄');
  await page.route('**/api/lines/*', r => r.fulfill({ status: 404, json: { status: 'error', code: 404, message: 'Application not found' } }));
  await mine(page).getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(mine(page).getByRole('alert')).toContainText('서버가 잠깐 쉬고 있어요');
  await page.unroute('**/api/lines/*'); await page.reload(); await expect(mine(page)).toHaveCount(1);
  await page.route('**/api/mine', r => r.abort()); await page.reload(); await expect(page.getByText('내가 쓴 글을 불러오지 못했어요.')).toBeVisible(); await page.unroute('**/api/mine'); await button(page, '내 글 다시 불러오기').click(); await expect(mine(page)).toHaveCount(1);
});

test('a browser that keeps nothing can write, is told so before and after, and can take the line back while the page is open', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }));
  await page.goto('/write/'); await expect(page.getByText('이 페이지를 닫으면 나중에 지울 수 없어요')).toBeVisible(); await put(page, '잊힐 한 줄'); await expect(done(page)).toContainText('이 페이지를 닫으면 나중에 이 글을 지울 수 없어요');
  await mine(page).getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(mine(page)).toHaveCount(0); await expect(done(page)).toBeHidden(); await expect(text(page)).toHaveValue(''); expect(await waiting(page)).toEqual([]);
});

test('many own lines are shown a few at a time', async ({ page, request }) => {
  const own = []; for (let i = 1; i <= 52; i++) { const { id, key, at } = await write(request, `내 글 ${i}`); own.push({ id, key, at }); }
  await page.addInitScript(own => localStorage.setItem('saehae-public:lines', JSON.stringify({ own, metoo: [] })), own); await page.goto('/write/');
  await expect(mine(page)).toHaveCount(5); await expect(mine(page).first()).toContainText('내 글 52'); await button(page, '내 글 더 보기').click(); await expect(mine(page)).toHaveCount(10); await expect(mine(page).nth(5)).toBeFocused();
});

test('says before anybody writes that no lines are taken now', async ({ page, server, request }) => {
  await shown(request, '계속 읽을 수 있는 글'); await page.goto('/write/'); await put(page, '늦기 전에 쓴 글'); await button(page, '한 줄 더 쓰기').click(); await text(page).fill('쓰다 만 글');
  await server.restart({ OPEN_UNTIL: '2020-01-01T00:00:00+09:00' }); await page.reload();
  await expect(page.getByText('글 받는 기간이 끝났어요')).toBeVisible(); await expect(go(page)).toBeHidden(); await expect(text(page)).toHaveValue('쓰다 만 글'); await expect(text(page)).not.toBeEditable();
  await expect(all(page)).toHaveCount(1); await mine(page).getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(mine(page)).toHaveCount(0);            // still possible
  expect((await send(request, { text: '몰래 쓴 글' })).status()).toBe(409);
});

test('what became of a line while its answer was lost is said as it is', async ({ page, request }) => {
  for (const [status, says] of [['shown', '이제 모두에게 보여요.'], ['hidden', '지금은 가려져 있어요. 나에게만 보여요.']] as const) {
    await page.goto('/write/'); await loseAnswer(page); await text(page).fill(`${status} 한 줄`); await go(page).click(); await expect(button(page, '다시 시도')).toBeVisible();
    await signIn(request); await decide(request, (await (await request.get('/api/admin/lines')).json()).lines[0].id, status);
    await page.reload(); await expect(done(page)).toContainText(`${status} 한 줄`); await expect(done(page)).toContainText(says); await expect(done(page)).not.toContainText('확인 중'); await page.unroute('**/api/lines');
  }
});

test('when no lines are taken any more, nobody is led to an empty box', async ({ page, request }) => {
  await page.goto('/write/'); await loseAnswer(page); await text(page).fill('멈추기 직전에 보낸 한 줄'); await go(page).click(); await expect(button(page, '다시 시도')).toBeVisible();
  await signIn(request); await request.post('/api/admin/writing', { data: { on: false } }); await page.reload(); await expect(done(page)).toContainText('멈추기 직전에 보낸 한 줄'); await expect(page.getByText('잠시 멈췄어요')).toBeVisible(); await expect(button(page, '한 줄 더 쓰기')).toBeHidden(); await expect(text(page)).toBeHidden();
});

test('coming back with the button of the browser, the words are those from the desk', async ({ page }) => {
  // the browser shows the page just as it was left; here only the event that comes with it is played, the tests run without that cache
  const back = (unsent: object | null) => page.evaluate(kept => { if (kept) localStorage.setItem('saehae-public:unsent', JSON.stringify(kept)); else localStorage.removeItem('saehae-public:unsent'); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }, unsent), kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('saehae-public:unsent') ?? 'null'));
  await page.goto('/write/'); await text(page).fill('첫 번째 글'); await back({ text: '책상에서 고친 더 좋은 글', mind: '바람' }); await expect(text(page)).toHaveValue('책상에서 고친 더 좋은 글'); await expect(button(page, /^바람$/)).toHaveAttribute('aria-pressed', 'true');
  await button(page, /^제안$/).click(); expect(await kept()).toEqual({ text: '책상에서 고친 더 좋은 글', mind: '제안' });
  // it went up there: nothing is left to send a second time
  await back(null); await expect(text(page)).toHaveValue(''); expect(await kept()).toBeNull(); await expect(button(page, /^제안$/)).toHaveAttribute('aria-pressed', 'false');
});

test('a part of the list that does not come is asked for again where it is missing', async ({ page, request, context }) => {
  for (let i = 1; i <= 23; i++) await shown(request, `${i}번째 한 줄`); await page.goto('/write/'); await expect(all(page)).toHaveCount(20); const more = button(page, /^더 보기$/), said = page.getByRole('alert').filter({ hasText: '서버와 연결하지 못했어요' });
  await more.scrollIntoViewIfNeeded(); await context.setOffline(true); await more.click(); await expect(said).toBeInViewport({ ratio: 1 }); await expect(button(page, /^다시 불러오기$/)).toBeHidden(); await expect(all(page)).toHaveCount(20);
  await context.setOffline(false); await more.click(); await expect(all(page)).toHaveCount(23); await expect(said).toHaveCount(0);
});

test('the second half of a slow double tap on the button presses nothing', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'for fingers'); await page.setViewportSize({ width: 360, height: 640 }); await page.goto('/write/'); await text(page).fill('두 번 누르는 한 줄'); const opened: string[] = []; page.context().on('page', p => opened.push(p.url()));
  await go(page).evaluate(b => b.scrollIntoView({ block: 'end' })); const b = (await go(page).boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.touchscreen.tap(x, y); await expect(done(page)).toBeVisible(); const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('a, button')?.textContent ?? '', [x, y]); expect(under, 'something to press has come to lie there').not.toBe('');
  await page.touchscreen.tap(x, y); await page.waitForTimeout(400); expect(opened).toEqual([]); await expect(page).toHaveURL('/write/'); await expect(done(page)).toContainText('두 번 누르는 한 줄'); await expect(done(page)).not.toContainText('글을 복사했어요');
  await page.waitForTimeout(500); await button(page, '한 줄 더 쓰기').tap(); await expect(text(page)).toBeVisible();
});

test('what is said about a line is mended as soon as the server can be asked again', async ({ page, request }) => {
  await page.goto('/write/'); await put(page, '확인을 기다리는 한 줄'); await expect(done(page)).toContainText('지금은 확인 중이에요'); await signIn(request); const id = (await (await request.get('/api/admin/lines')).json()).lines[0].id;
  /** the page is looked at again, and the server does not answer */
  const failing = async () => { await page.route('**/api/mine', r => r.abort()); await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await expect(page.getByText('내가 쓴 글을 불러오지 못했어요.')).toBeVisible(); await page.unroute('**/api/mine'); };
  await decide(request, id, 'shown'); await failing(); await expect(done(page)).toContainText('지금은 확인 중이에요'); await button(page, '내 글 다시 불러오기').click(); await expect(done(page)).toContainText('이제 모두에게 보여요.');
  await decide(request, id, 'hidden'); await failing(); await page.evaluate(() => dispatchEvent(new Event('online'))); await expect(done(page)).toContainText('지금은 가려져 있어요.');
  // taken back in another window, while this one could not ask
  await decide(request, id, 'shown'); await page.getByRole('button', { name: '찾기' }).click(); await expect(all(page)).toHaveCount(1); await failing();
  const other = await page.context().newPage(); await other.goto(page.url()); await mine(other).getByRole('button', { name: '지우기' }).click(); await button(other, '네, 지울게요').click(); await expect(other.getByText('지웠어요.')).toBeVisible(); await other.close();
  await button(page, '내 글 다시 불러오기').click(); await expect(done(page)).toBeHidden(); await expect(text(page)).toHaveValue(''); await expect(all(page)).toHaveCount(0); await expect(mine(page)).toHaveCount(0);
});

// The easy page and the admin's: writing, approving, reading.
import { randomUUID } from 'node:crypto';
import { decide, send, shown, signIn, write } from './lines';
import { ADMIN_PASSWORD } from './server';
import { expect, test, type Page } from './test';

test.use({ ownServer: {} });
const text = (page: Page) => page.getByRole('textbox', { name: /바꾸고 싶은 점/ }), go = (page: Page) => page.getByRole('button', { name: '붙이기' }), button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const mine = (page: Page) => page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('listitem'), all = (page: Page) => page.getByRole('list', { name: '모두의 한 줄' }).getByRole('listitem');
const done = (page: Page) => page.getByRole('group', { name: '붙였어요' }), wrong = (page: Page) => page.getByRole('alert'), marked = (page: Page) => page.locator('mark');

test('written and put up with one press, waiting for its writer only, and there for everybody once the admin has approved it', async ({ page, browser, baseURL }) => {
  await page.goto('/'); await page.getByRole('link', { name: '바로 한 줄 쓰기' }).click(); await expect(page).toHaveURL('/write/');
  for (const words of ['누구나 볼 수 있어요.', '이름과 연락처는 적지 마세요.']) await expect(page.getByText(words)).toBeInViewport({ ratio: 1 });
  await expect(page.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible();
  await text(page).fill('같은 서류를 창구마다 <b>또</b> 내요'); await go(page).click();
  await expect(done(page)).toContainText('확인하고 나면 모두에게 보여요'); await expect(mine(page)).toHaveText(/같은 서류를 창구마다 <b>또<\/b> 내요\s*확인 중/);
  await page.reload(); await expect(mine(page)).toContainText('확인 중'); await expect(all(page)).toHaveCount(0);

  const other = await browser.newContext({ baseURL }), reader = await other.newPage(); await reader.goto('/write/'); await expect(reader.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible();
  await expect(all(reader)).toHaveCount(0); await expect(reader.getByText('같은 서류를')).toHaveCount(0);

  // the admin, on a phone or not: a password, and one press
  const boss = await browser.newContext({ baseURL, viewport: page.viewportSize() }), desk = await boss.newPage(); await desk.goto('/admin/');
  await desk.getByLabel('관리자 비밀번호').fill('guess'); await button(desk, '들어가기').click(); await expect(wrong(desk)).toHaveText('비밀번호가 맞지 않아요.'); await expect(desk.getByRole('listitem')).toHaveCount(0);
  await desk.getByLabel('관리자 비밀번호').fill(ADMIN_PASSWORD); await button(desk, '들어가기').click();
  const card = desk.getByRole('list', { name: '글 목록' }).getByRole('listitem'); await expect(card).toContainText('같은 서류를 창구마다'); await expect(button(desk, /^확인할 글/)).toHaveText('확인할 글 1');
  await expect(button(desk, '승인')).toBeInViewport({ ratio: 1 }); expect((await button(desk, '승인').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await button(desk, '승인').click(); await expect(card).toContainText('모두에게 보여요'); await expect(button(desk, /^확인할 글/)).toHaveText('확인할 글');

  await reader.reload(); await expect(all(reader)).toContainText('같은 서류를 창구마다 <b>또</b> 내요'); await expect(reader.getByText('글은 1개예요')).toBeVisible(); await expect(mine(reader)).toHaveCount(0);
  await page.reload(); await expect(mine(page)).toContainText('모두에게 보여요');

  // and hidden again, with the other button; the writer is told
  await button(desk, '숨기기').click(); await expect(card).toContainText('가려졌어요'); await reader.reload(); await expect(reader.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible(); await page.reload(); await expect(mine(page)).toContainText('가려졌어요');
  await desk.reload(); await expect(desk.getByText('확인할 글이 없어요.')).toBeVisible(); await button(desk, '가린 글').click(); await expect(card).toHaveCount(1);
  await button(desk, '나가기').click(); await expect(desk.getByLabel('관리자 비밀번호')).toBeFocused(); await desk.reload(); await expect(desk.getByLabel('관리자 비밀번호')).toBeVisible(); await expect(card).toHaveCount(0);
  await other.close(); await boss.close();
});

test('with the keyboard alone, and what became of it can be heard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no keyboard to walk with');
  const reach = async (name: string) => { for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); if (await page.evaluate(n => document.activeElement?.textContent?.trim() === n || document.activeElement?.id === n, name)) return; } throw new Error(`Tab does not reach ${name}`); };
  await page.goto('/'); await reach('바로 한 줄 쓰기'); await page.keyboard.press('Enter'); await expect(page).toHaveURL('/write/');
  await reach('text'); await page.keyboard.insertText('전화 010 1234 5678'); await page.keyboard.press('Enter'); await expect(go(page)).toBeFocused(); await page.keyboard.press('Enter');
  // brought back to the place to mend, which is selected
  await expect(wrong(page)).toContainText('전화번호처럼 보여요'); await expect(text(page)).toBeFocused(); await expect(text(page)).toHaveAccessibleDescription(/전화번호처럼 보여요/); await expect(text(page)).toHaveAttribute('aria-invalid', 'true');
  await page.keyboard.insertText('말고 화면으로 묻고 싶어요'); await expect(wrong(page)).toBeEmpty(); await expect(page.locator('#say')).toHaveText('고쳤어요. 이제 붙일 수 있어요.'); await expect(text(page)).toHaveAttribute('aria-invalid', 'false');
  await reach('제안'); await page.keyboard.press('Space'); await reach('go'); await page.keyboard.press('Enter');
  await expect(done(page)).toBeFocused(); await expect(done(page)).toHaveAccessibleDescription('지금은 확인 중이에요. 확인하고 나면 모두에게 보여요.');
  await expect(mine(page)).toHaveText(/전화 말고 화면으로 묻고 싶어요\s*확인 중\s*제안/);
  await reach('한 줄 더 쓰기'); await page.keyboard.press('Enter'); await expect(text(page)).toBeFocused(); await expect(text(page)).toHaveValue(''); await expect(page.getByRole('button', { name: '제안', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('says how many letters are left, and takes no more than 40', async ({ page }) => {
  await page.goto('/write/'); const count = page.locator('#count'), sent: string[] = []; page.on('request', r => { if (r.method() === 'POST') sent.push(r.url()); });
  await expect(count).toHaveText('40자 남았어요'); await go(page).click(); await expect(wrong(page)).toHaveText('종이에 한 줄을 적어 주세요.');
  await text(page).fill('가'.repeat(40)); await expect(count).toHaveText('0자 남았어요'); await text(page).fill(`${'가'.repeat(40)}👨‍👩‍👧나`); await expect(count).toHaveText('2자 넘었어요');
  await go(page).click(); await expect(wrong(page)).toHaveText('2자만 줄여 주세요. 40자까지 적을 수 있어요.'); await expect(marked(page)).toHaveText('👨‍👩‍👧나'); expect(sent).toEqual([]);
  await text(page).fill('가'.repeat(40)); await go(page).click(); await expect(done(page)).toBeVisible();
});

const REFUSED: [string, string, RegExp][] = [
  ['연락은 010-1234-5678', '010-1234-5678', /전화번호/], ['답은 abc@naver.com 으로', 'abc@naver.com', /이메일/], ['900101-1234567 또 적어요', '900101-1234567', /주민등록번호/], ['창구가 씨발 멀어요', '씨발', /욕으로 읽힐/],
];
test('contact data and swearing are stopped on the page, and by the server as well', async ({ page, request }) => {
  await page.goto('/write/');
  for (const [words, part, why] of REFUSED) { await text(page).fill(words); await go(page).click(); await expect(marked(page)).toHaveText(part); await expect(wrong(page)).toContainText(`‘${part}’`); await expect(wrong(page)).toHaveText(why); }
  // the marks lie under the words they belong to
  const box = (id: string) => page.locator(id).evaluate(e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, s.font, s.padding, s.wordBreak, s.letterSpacing, s.whiteSpace]; }); expect(await box('#marks')).toEqual(await box('#text'));

  for (const [words, part, why] of REFUSED) {
    const answer = await send(request, { text: words }); expect(answer.status()).toBe(422);
    const no = await answer.json(); expect(no).toMatchObject({ error: 'text', message: expect.stringMatching(why) }); expect(words.slice(no.marks[0].from, no.marks[0].to)).toBe(part);
  }
  for (const words of ['', ' \u200b\n', '가'.repeat(41), '010\u0001-1234\u0001-5678']) expect((await send(request, { text: words })).status(), JSON.stringify(words)).toBe(422);
  for (const odd of [{ text: 1 }, { text: '가'.repeat(5000) }, { text: '한 줄', mind: '칭찬' }, { text: '한 줄', paper: 'pink' }, { text: '한 줄', form: 'photo' }, { text: '한 줄', key: 'short' }, { text: '한 줄', replyTo: 5 }, { text: '한 줄', stickers: [{ kind: 'photo:1', x: 0.5, y: 0.5, size: 0.3, rot: 0 }] }, { text: '한 줄', stickers: [{ kind: 'tiger', x: 9, y: 0.5, size: 0.3, rot: 0 }] }])
    expect((await send(request, odd)).status(), JSON.stringify(odd).slice(0, 80)).toBe(400);
  expect((await send(request, { text: '한 줄' }, {})).status()).toBe(400); expect((await request.post('/api/lines', { data: 'x'.repeat(40_000) })).status()).toBe(400);
  await signIn(request); expect(await (await request.get('/api/admin/lines')).json()).toEqual({ lines: [], waiting: 0, reported: 0, reviewFirst: true });
});

test('one line, however often it is sent', async ({ page, request }) => {
  const key = randomUUID(), sent = await Promise.all([1, 2, 3].map(() => send(request, { text: '번호표를 두 번 뽑아요', key }))), ids = new Set(await Promise.all(sent.map(async a => (await a.json()).id)));
  expect(sent.map(a => a.status()).sort()).toEqual([200, 200, 201]); expect(ids.size).toBe(1);
  // the answer gets lost on the way: the words stay, and pressing again is not a second line
  await page.goto('/write/'); let lost = false;
  await page.route('**/api/lines', async r => { if (r.request().method() !== 'POST' || lost) return r.continue(); lost = true; await r.fetch(); await r.abort(); });
  await text(page).fill('접수했다는 말을 듣고 싶어요'); await go(page).click(); await expect(wrong(page)).toContainText('서버와 연결하지 못했어요'); await expect(text(page)).toHaveValue('접수했다는 말을 듣고 싶어요');
  await button(page, '다시 시도').dblclick(); await expect(done(page)).toBeVisible(); await expect(mine(page)).toHaveCount(1);
  await signIn(request); expect((await (await request.get('/api/admin/lines')).json()).waiting).toBe(2);
});

test('nobody does the work of the admin without the password', async ({ request, server, page }) => {
  const { id } = await write(request, '민원 서식이 너무 어려워요');
  const locked = async (status: number) => { for (const answer of [await request.get('/api/admin/lines'), await request.post(`/api/admin/lines/${id}`, { data: { status: 'shown' } })]) expect(answer.status()).toBe(status); };
  await locked(403); for (const password of ['', 'guess', 5, null]) expect((await request.post('/api/admin/login', { data: { password } })).status()).toBe(403);
  for (const Cookie of ['saehae-admin=1', `saehae-admin=${Date.now() + 1e9}.${'A'.repeat(43)}%3D`]) expect((await request.get('/api/admin/lines', { headers: { Cookie } })).status()).toBe(403);
  const cookie = (await request.post('/api/admin/login', { data: { password: ADMIN_PASSWORD } })).headers()['set-cookie']; for (const part of ['HttpOnly', 'SameSite=Strict', 'Path=/api/admin']) expect(cookie).toContain(part);
  expect((await request.get('/api/admin/lines')).status()).toBe(200);
  await server.restart({ ADMIN_PASSWORD: 'another one' }); await locked(403);                                // whoever had the old password is out
  await server.restart({ ADMIN_PASSWORD: '' }); await locked(409); expect((await request.post('/api/admin/login', { data: { password: '' } })).status()).toBe(409);
  await page.goto('/admin/'); await expect(wrong(page)).toContainText('관리 화면이 닫혀 있어요'); await expect(page.getByLabel('관리자 비밀번호')).toBeHidden();
  expect((await request.get(`/api/lines/${id}`)).status()).toBe(404);
});

test('keeps nothing about the person, and tells nobody what only the writer knows', async ({ request, server }) => {
  const key = randomUUID(), device = randomUUID(), made = await send(request, { text: '무인발급기가 고장 나 있어요', key, name: '홍길동', phone: '01012345678', photo: 'data:image/png;base64,AAAA', mind: '불편' }, { 'X-Device': device, 'X-Forwarded-For': '203.0.113.7', 'User-Agent': 'somebody' });
  const line = await made.json(); expect(line).toMatchObject({ text: '무인발급기가 고장 나 있어요', mind: '불편', status: 'waiting' });
  // only the key opens a line that is not shown
  expect((await request.get(`/api/lines/${line.id}`)).status()).toBe(404); expect((await request.get(`/api/lines/${line.id}`, { headers: { 'X-Line-Key': randomUUID() } })).status()).toBe(404);
  expect(await (await request.get(`/api/lines/${line.id}`, { headers: { 'X-Line-Key': key } })).json()).toEqual(line);
  await signIn(request); await decide(request, line.id, 'shown');
  const said = await Promise.all(['/api/lines', `/api/lines/${line.id}`, '/api/admin/lines?status=shown', '/api/state'].map(async path => (await request.get(path)).text())); expect(said[1]).not.toContain('status');
  const kept = await server.everything(); expect(kept).toContain('무인발급기');
  for (const secret of [key, device]) for (const all of [...said, kept]) expect(all).not.toContain(secret);
  for (const all of [...said, kept]) expect(all).not.toMatch(/홍길동|01012345678|base64|203\.0\.113|127\.0\.0\.1|somebody/); for (const all of said) expect(all).not.toMatch(/hash|device|key/i);
});

test('after the season nobody can write, and everybody can still read', async ({ request, server, page }) => {
  const before = randomUUID(), old = await write(request, '주차장이 모자라요', { key: before }); await signIn(request); await decide(request, old.id, 'shown');
  await page.goto('/write/'); await server.restart({ OPEN_UNTIL: '2020-01-01T00:00:00+09:00' });                            // it ends while somebody is writing
  await expect(all(page)).toContainText('주차장이 모자라요'); await text(page).fill('너무 늦게 왔어요'); await go(page).click();
  await expect(wrong(page)).toContainText('글 받는 기간이 끝났어요'); await expect(text(page)).toHaveValue('너무 늦게 왔어요');
  expect((await send(request, { text: '주차장이 모자라요', key: before })).status()).toBe(200);                      // was taken in time, only the answer got lost
  expect(await (await request.get('/api/state')).json()).toMatchObject({ open: false, lines: 1 });
});

test('a long list comes in parts, newest first; an answer loses its thread, not its place, when the first line is hidden', async ({ request, page }) => {
  const first = await shown(request, '첫 번째 한 줄'), answer = await shown(request, '저도 그랬어요', { replyTo: first.id }); for (let i = 3; i <= 23; i++) await shown(request, `${i}번째 한 줄`);
  await page.goto('/write/'); await expect(all(page)).toHaveCount(20); await expect(all(page).first()).toContainText('23번째 한 줄'); await expect(page.getByText('글은 23개예요')).toBeVisible();
  await write(request, '그사이에 온 글');
  await button(page, '더 보기').focus(); await page.keyboard.press('Enter'); await expect(all(page)).toHaveCount(23); await expect(all(page).last()).toContainText('첫 번째 한 줄'); await expect(all(page).nth(20)).toBeFocused(); await expect(button(page, '더 보기')).toBeHidden();
  const one = async () => (await request.get(`/api/lines/${answer.id}`)).json(); expect((await one()).replyTo).toBe(first.id); await decide(request, first.id, 'hidden'); expect(await one()).toMatchObject({ text: '저도 그랬어요' }); expect(await one()).not.toHaveProperty('replyTo');
  expect((await request.get('/api/lines?before=nonsense')).status()).toBe(400); expect((await (await request.get('/api/lines?limit=2')).json()).lines).toHaveLength(2);
});

test('the easy page is light, also with a line on it', async ({ page, request }) => {
  await shown(request, '새해에는 줄이 짧았으면 좋겠어요'); const parts: Promise<number>[] = []; page.on('response', r => parts.push(r.body().then(b => b.length, () => 0)));
  await page.goto('/write/', { waitUntil: 'networkidle' }); await text(page).fill('글꼴까지 모두 받아요'); await go(page).click(); await expect(done(page)).toBeVisible(); await page.waitForLoadState('networkidle');
  const bytes = (await Promise.all(parts)).reduce((a, b) => a + b, 0); expect(bytes).toBeGreaterThan(100_000); expect(bytes).toBeLessThan(1_000_000);
});

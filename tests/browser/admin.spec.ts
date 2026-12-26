// The admin's page when something goes wrong, when somebody sends very many lines, and what there is to see before a line is approved.
import { randomUUID } from 'node:crypto';
import { decide, send, shown, signIn, somewhere, write } from './lines';
import { colorGap, readPng, shrink } from './pixels';
import { ADMIN_PASSWORD } from './server';
import { expect, test, type Page } from './test';

test.use({ ownServer: {} });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }), cards = (page: Page) => page.getByRole('list', { name: '글 목록' }).getByRole('listitem');
async function enter(page: Page) { await page.goto('/admin/'); await page.getByLabel('관리자 비밀번호').fill(ADMIN_PASSWORD); await button(page, '들어가기').click(); await expect(button(page, /^확인할 글/)).toBeVisible(); }

test('what goes wrong is said where the finger is, and a press shows that it is on its way', async ({ page, request, context }) => {
  for (let i = 1; i <= 22; i++) await write(request, `${i}번째로 온 글`); await enter(page); await expect(cards(page)).toHaveCount(20);
  const card = cards(page).nth(6), yes = card.getByRole('button', { name: '승인' }), more = button(page, '더 보기'), said = card.getByRole('alert'); await yes.scrollIntoViewIfNeeded(); await context.setOffline(true);
  await yes.click(); await expect(said).toContainText('서버와 연결하지 못했어요'); await expect(said).toBeInViewport({ ratio: 1 }); await expect(card).toContainText('확인 중'); await expect(yes).toHaveText('승인');
  await more.click(); const below = page.getByRole('alert').last(); await expect(below).toContainText('서버와 연결하지 못했어요'); await expect(below).toBeInViewport({ ratio: 1 }); await expect(more).toBeVisible(); await expect(cards(page)).toHaveCount(20);
  await button(page, '나가기').click(); await expect(page.locator('#leave-wrong')).toContainText('서버와 연결하지 못했어요'); await expect(page.locator('#leave-wrong')).toBeInViewport({ ratio: 1 });
  // back again: the same buttons do it now, and the next part follows on
  await context.setOffline(false); let answer = () => {}; const held = new Promise<void>(go => { answer = go; }); await page.route('**/api/admin/lines/*', async r => { await held; await r.continue(); });
  await yes.click(); await expect(card.getByRole('button', { name: '보내는 중' })).toBeVisible(); await expect(said).toBeEmpty(); answer(); await expect(card).toContainText('모두에게 보여요'); await expect(yes).toHaveAttribute('aria-pressed', 'true');
  await more.click(); await expect(cards(page)).toHaveCount(22); await expect(page.getByText('서버와 연결하지 못했어요')).toHaveCount(1);
  // one that is gone says so in its place
  const last = cards(page).last(), lines = (await (await signedIn(request)).json()).lines as { id: string; text: string }[]; expect(lines.length).toBe(20); await page.unroute('**/api/admin/lines/*'); await page.route('**/api/admin/lines/*', r => r.fulfill({ status: 404, json: { error: 'missing', message: '이 글은 이미 지워졌어요.' } }));
  await last.getByRole('button', { name: '숨기기' }).click(); await expect(last).toHaveText('이 글은 이미 지워졌어요.');
});
const signedIn = async (request: Parameters<typeof signIn>[0]) => { await signIn(request); return request.get('/api/admin/lines'); };

test('when the first question fails there is a way on, by hand and when the connection is back', async ({ page, request, context }) => {
  await write(request, '기다리는 글'); await enter(page); let away = true; await page.route('**/api/admin/**', r => away ? r.abort() : r.continue());
  await page.reload(); await expect(page.getByRole('alert')).toContainText('서버와 연결하지 못했어요'); await expect(button(page, '다시 불러오기')).toBeInViewport({ ratio: 1 }); await button(page, '다시 불러오기').click(); await expect(button(page, '다시 불러오기')).toBeVisible();
  away = false; await button(page, '다시 불러오기').click(); await expect(cards(page)).toHaveCount(1); await expect(button(page, '다시 불러오기')).toBeHidden(); await expect(page.getByText('서버와 연결하지 못했어요')).toBeHidden(); await expect(page.locator('#taking')).toContainText('지금 글을 받고 있어요');
  away = true; await page.reload(); await expect(button(page, '다시 불러오기')).toBeVisible(); away = false; await context.setOffline(true); await context.setOffline(false); await expect(cards(page)).toHaveCount(1);
  // somebody who is not signed in is asked for the password and nothing else
  await button(page, '나가기').click(); await page.reload(); await expect(page.getByLabel('관리자 비밀번호')).toBeVisible(); await expect(button(page, '다시 불러오기')).toBeHidden();
});

test('the list is always the one of the pressed name', async ({ page, request }) => {
  await shown(request, '보이는 글 하나'); await write(request, '기다리는 글 하나'); await enter(page); await expect(cards(page)).toContainText('기다리는 글 하나');
  const pile = (name: string) => (url: URL) => url.pathname === '/api/admin/lines' && url.searchParams.get('status') === name, hidden = pile('hidden');
  await page.route(hidden, r => r.abort()); await button(page, '가린 글').click(); await expect(page.getByRole('alert').filter({ hasText: '서버와' })).toBeVisible(); await expect(cards(page)).toHaveCount(0); await expect(button(page, '가린 글')).toHaveAttribute('aria-pressed', 'true');
  await page.unroute(hidden); await button(page, '다시 불러오기').click(); await expect(page.getByText('가린 글이 없어요.')).toBeVisible(); await expect(page.getByText('서버와 연결하지 못했어요')).toBeHidden();
  // a slow answer to an earlier press says nothing about the later one
  let late = () => {}; const held = new Promise<void>(go => { late = go; }); await page.route(pile('reported'), async r => { await held; await r.continue(); });
  await button(page, '신고된 글').click(); await expect(cards(page)).toHaveCount(0); await button(page, '보이는 글').click(); await expect(cards(page)).toContainText('보이는 글 하나');
  const came = page.waitForResponse(r => pile('reported')(new URL(r.url()))); late(); await came; await page.waitForTimeout(150); await expect(cards(page)).toHaveCount(1); await expect(page.locator('#nothing')).toBeEmpty();
});

test('all that wait from one device go with one press, after one question; what it is stays on the server', async ({ page, request }) => {
  const device = randomUUID(), other = await write(request, '다른 사람의 글'), old = await send(request, { text: '전에 승인된 글' }, { 'X-Device': device, 'X-Real-IP': somewhere() }); await signIn(request); await decide(request, (await old.json()).id, 'shown');
  for (let i = 1; i <= 9; i++) expect((await send(request, { text: `광고 ${i}` }, { 'X-Device': device, 'X-Real-IP': somewhere() })).status()).toBe(201);
  const answer = await (await request.get('/api/admin/lines')).json(); expect(answer.lines.map((l: { alike: number }) => l.alike)).toEqual([...Array(9).fill(9), 1]); expect(JSON.stringify(answer)).not.toMatch(/hash|device/i);
  await enter(page); await expect(cards(page).filter({ hasText: '다른 사람의 글' }).getByRole('button')).toHaveCount(2);
  const card = cards(page).filter({ hasText: '광고 5' }), all = card.getByRole('button', { name: '이 글과 같은 기기에서 온 확인할 글 9개 모두 숨기기' }); expect((await all.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await all.click(); await expect(card).toContainText('이 글과 같은 기기에서 온 확인할 글 9개를 모두 숨길까요?'); await expect(card.getByRole('button', { name: '그만두기' })).toBeFocused(); await card.getByRole('button', { name: '그만두기' }).click(); await expect(all).toBeFocused(); await expect(cards(page)).toHaveCount(10);
  await all.click(); await card.getByRole('button', { name: '네, 모두 숨길게요' }).click(); await expect(page.getByText('한 기기에서 온 글 9개를 숨겼어요.')).toBeVisible(); await expect(cards(page)).toHaveText([/다른 사람의 글/]); await expect(button(page, /^확인할 글/)).toHaveText('확인할 글 1');
  // what was decided before stays, and so does everybody else's
  expect((await (await request.get('/api/state')).json()).lines).toBe(1); await button(page, '가린 글').click(); await expect(cards(page)).toHaveCount(9);
  expect((await request.post('/api/admin/lines/nothing-here/alike')).status()).toBe(404); await request.post('/api/admin/logout'); expect((await request.post(`/api/admin/lines/${other.id}/alike`)).status()).toBe(403);
});

test('before approving one sees the line it answers and the paper as others will see it', async ({ page, request }) => {
  const front = await shown(request, '창구 직원이 자꾸 바뀌어요'); await write(request, '글만 있는 글');
  await write(request, '맞아요, 그 사람 때문이에요', { replyTo: front.id, paper: 'blue', form: 'postcard', mind: '불편', stickers: [{ kind: 'tiger', x: 0.8, y: 0.75, size: 0.38, rot: 0.1 }, { kind: 'emoji:🔥', x: 0.5, y: 0.8, size: 0.2, rot: 0 }] }); await enter(page);
  const card = cards(page).filter({ hasText: '맞아요' }), paper = card.locator('.looks-paper'); await expect(card).toContainText('‘창구 직원이 자꾸 바뀌어요’에 이어 쓴 글이에요.'); await expect(card).toContainText('이렇게 보여요: 파란 엽서, 불편 도장, 호랑이, 불꽃 스티커');
  await paper.scrollIntoViewIfNeeded(); await expect(card.locator('.looks[data-painted]')).toBeVisible(); await expect(cards(page).filter({ hasText: '글만 있는' })).toContainText('노란 메모지에 글만 있어요.');
  // blue paper on the left above, a tiger that is not blue on the right below
  const whole = readPng(await paper.screenshot()), shot = shrink(whole, { x: 0, y: 0, width: whole.width, height: whole.height }, 16, 11), at = (x: number, y: number) => [0, 1, 2].map(k => shot.rgb[(y * 16 + x) * 3 + k]); expect(at(1, 7)[2]).toBeGreaterThan(at(1, 7)[0] + 0.15); expect(colorGap({ width: 1, height: 1, rgb: Float32Array.from(at(12, 8)) }, { width: 1, height: 1, rgb: Float32Array.from(at(1, 7)) })).toBeGreaterThan(0.15);
  for (const width of [280, 390]) { await page.setViewportSize({ width, height: 700 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); }

  // and in the easy list everybody reads what it answers, until that one is hidden
  await signIn(request); await decide(request, (await (await request.get('/api/admin/lines')).json()).lines[0].id, 'shown'); await page.goto('/write/'); const all = page.getByRole('list', { name: '모두의 한 줄' }).getByRole('listitem').filter({ hasText: '맞아요' }); await expect(all).toContainText('‘창구 직원이 자꾸 바뀌어요’에 이어 쓴 글이에요.');
  await decide(request, front.id, 'hidden'); await page.reload(); await expect(all).toHaveCount(1); await expect(all).not.toContainText('이어 쓴');
  // the admin still knows what it was said to, and that nobody else can read that now; the public answers have none of it
  await page.goto('/admin/'); await button(page, '보이는 글').click(); await expect(card).toContainText('‘창구 직원이 자꾸 바뀌어요’에 이어 쓴 글이에요.'); await expect(card).toContainText('앞글은 지금 가려져 있어요.');
  for (const path of ['/api/lines', '/api/screens/1']) { const said = await (await request.get(path)).text(); expect(said, path).toContain('그 사람 때문'); expect(said, path).not.toMatch(/자꾸 바뀌어요|replyText|"front"/); }
});

// As the public server runs: nobody approves lines. What has passed the automatic check is there for everybody at once.
import { randomUUID } from 'node:crypto';
import { send, signIn, somewhere, write } from './lines';
import { ADMIN_PASSWORD } from './server';
import { expect, test, type Page } from './test';

test.use({ ownServer: { REVIEW_FIRST: '' } });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }), text = (page: Page) => page.getByRole('textbox', { name: /바꾸고 싶은 점/ }), done = (page: Page) => page.getByRole('group', { name: '붙였어요' });
const list = (page: Page, name: string) => page.getByRole('list', { name }).getByRole('listitem'), mine = (page: Page) => list(page, '내가 쓴 한 줄'), all = (page: Page) => list(page, '모두의 한 줄'), cards = (page: Page) => list(page, '글 목록');
const enter = async (page: Page) => { await page.goto('/admin/'); await page.getByLabel('관리자 비밀번호').fill(ADMIN_PASSWORD); await button(page, '들어가기').click(); await expect(button(page, '보이는 글')).toBeVisible(); };

test('what is written on the easy page is there for everybody at once, and gone at once when it is taken back', async ({ page, browser, baseURL, request }) => {
  await page.goto('/write/'); await expect(page.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible();
  // what the check refuses is not kept, let alone shown
  await text(page).fill('제 번호는 010-1234-5678이에요'); await button(page, '붙이기').click(); await expect(page.getByRole('alert').first()).toContainText('전화번호처럼 보여요'); expect((await (await request.get('/api/lines')).json()).total).toBe(0);
  await text(page).fill('번호표를 두 번 뽑아요'); await button(page, '붙이기').click(); await expect(done(page)).toContainText('이제 모두에게 보여요.'); await expect(done(page)).toBeFocused();
  await expect(mine(page)).toContainText('모두에게 보여요'); await expect(all(page)).toHaveText([/번호표를 두 번 뽑아요/]); await expect(page.locator('body')).not.toContainText('확인 중');

  const other = await browser.newContext({ baseURL }), reader = await other.newPage(); await reader.goto('/'); await expect(reader.getByText('첫 한 줄을 기다리고 있어요')).toBeHidden(); await reader.goto('/write/'); await expect(all(reader)).toHaveText([/번호표를 두 번 뽑아요/]);
  expect(await (await request.get('/api/state')).json()).toMatchObject({ lines: 1, screens: [1], filling: 1 });
  await mine(page).getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(all(page)).toHaveCount(0); await reader.reload(); await expect(all(reader)).toHaveCount(0); await other.close();
});

test('a line that is taken back does not come back with a slow answer', async ({ page }) => {
  await page.goto('/write/'); await expect(page.getByText('아직 모두에게 보이는 글이 없어요')).toBeVisible(); let late = () => {}; const held = new Promise<void>(go => { late = go; });
  await page.route(/\/api\/lines\?/, async r => { const answer = await r.fetch(); await held; await r.fulfill({ response: answer }); });
  const asked = page.waitForRequest(/\/api\/lines\?/); await text(page).fill('곧 지울 글'); await button(page, '붙이기').click(); await asked; await page.waitForTimeout(300);
  await mine(page).getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(page.getByText('지웠어요. 이제 아무에게도 보이지 않아요.')).toBeVisible();
  const came = page.waitForResponse(/\/api\/lines\?/); late(); await came; await page.waitForTimeout(200); await expect(all(page)).toHaveCount(0); await expect(page.locator('#lines-note')).toContainText('아직 모두에게 보이는 글이 없어요');
});

test('a new line does not disturb a search', async ({ page, request }) => {
  await write(request, '주차장이 좁아요'); await page.goto('/write/?q=주차장'); await expect(all(page)).toHaveCount(1);
  await text(page).fill('의자가 모자라요'); await button(page, '붙이기').click(); await expect(done(page)).toContainText('이제 모두에게 보여요.'); await expect(all(page)).toHaveText([/주차장이 좁아요/]);
});

test('a decorated paper hangs on the wall for everybody as soon as it is up', async ({ page, browser, baseURL }) => {
  const words = '등본은 휴대폰으로 받고 싶어요', ready = (p: Page) => p.locator('#app[data-panels=ready][data-lines=ready]').waitFor(); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/write/'); await text(page).fill(words); await page.getByRole('link', { name: '종이와 스티커로 꾸미기' }).click(); await ready(page); await button(page, '붙이기').click();
  await expect(page.locator('#notice-text')).toHaveText('붙였어요. 이제 모두에게 보여요.'); await expect(page.locator('.flag.here')).toHaveText('내 한 줄'); await expect(page.locator('#count')).toHaveText('모두의 한 줄 1개가 붙어 있어요');
  const other = await browser.newContext({ baseURL }), reader = await other.newPage(); await reader.emulateMedia({ reducedMotion: 'reduce' }); await reader.goto(`/wall/${new URL(page.url()).hash}`); await ready(reader); await expect(reader.locator('#count')).toHaveText('모두의 한 줄 1개가 붙어 있어요');
  await expect(reader.locator('.flag.here')).toHaveText('이 글이에요'); await expect(reader.getByRole('list', { name: /그림에 붙은 한 줄/ }).getByRole('listitem').filter({ hasText: words })).toHaveCount(1); await other.close();
});

test('the admin finds the newest lines, no pile to approve, and hides all of one device with one press', async ({ page, request }) => {
  const device = randomUUID(); await write(request, '다른 사람의 글'); for (let i = 1; i <= 3; i++) expect((await send(request, { text: `광고 ${i}` }, { 'X-Device': device, 'X-Real-IP': somewhere() })).status()).toBe(201);
  await enter(page); await expect(button(page, '보이는 글')).toHaveAttribute('aria-pressed', 'true'); await expect(button(page, /^확인할 글/)).toBeHidden(); await expect(cards(page)).toHaveText([/광고 3/, /광고 2/, /광고 1/, /다른 사람의 글/]);
  await button(page, '새 글이 있는지 보기').click(); await expect(page.locator('#say')).toHaveText('새로 봤어요.');
  await expect(cards(page).filter({ hasText: '다른 사람의 글' }).getByRole('button')).toHaveCount(2); const card = cards(page).filter({ hasText: '광고 2' });
  await card.getByRole('button', { name: '이 글과 같은 기기에서 온 글 3개 모두 숨기기' }).click(); await expect(card).toContainText('이 글과 같은 기기에서 온 글 3개를 모두 숨길까요?'); await card.getByRole('button', { name: '네, 모두 숨길게요' }).click();
  await expect(page.getByText('한 기기에서 온 글 3개를 숨겼어요.')).toBeVisible(); await expect(cards(page)).toHaveText([/다른 사람의 글/]); expect((await (await request.get('/api/lines')).json()).total).toBe(1);
  // one of them after all
  await button(page, '가린 글').click(); await cards(page).filter({ hasText: '광고 1' }).getByRole('button', { name: '승인' }).click(); await expect(cards(page).filter({ hasText: '광고 1' })).toContainText('모두에게 보여요'); expect((await (await request.get('/api/lines')).json()).total).toBe(2);
});

test('a line that slipped in between two servers has its pile, and that one goes when it is empty', async ({ page, request }) => {
  await write(request, '보이는 글 하나'); let left = 1; await page.route(/status=waiting/, async r => { const answer = await r.fetch(); await r.fulfill(answer.ok() ? { json: { ...await answer.json(), waiting: left } } : { response: answer }); });
  await enter(page); await expect(button(page, /^확인할 글/)).toHaveAttribute('aria-pressed', 'true'); left = 0; await button(page, '새 글이 있는지 보기').click();
  await expect(button(page, /^확인할 글/)).toBeHidden(); await expect(button(page, '보이는 글')).toHaveAttribute('aria-pressed', 'true'); await expect(cards(page)).toHaveText([/보이는 글 하나/]);
});

test('a report still hides a line at once, and the admin sees that first', async ({ page, request }) => {
  const bad = await write(request, '싸게 팔아요'); await write(request, '창구가 멀어요');
  expect(await (await request.post(`/api/lines/${bad.id}/report`, { data: { reason: '광고' }, headers: { 'X-Device': randomUUID(), 'X-Real-IP': somewhere() } })).json()).toEqual({ hidden: true }); expect((await (await request.get('/api/lines')).json()).total).toBe(1);
  await enter(page); await expect(button(page, /^신고된 글/)).toHaveAttribute('aria-pressed', 'true'); await expect(cards(page)).toHaveText([/싸게 팔아요/]); await expect(button(page, /^확인할 글/)).toBeHidden();
});

test('lines that waited are shown when the server starts without a review, on their places; hidden ones stay hidden', async ({ request, server }) => {
  await server.restart({ REVIEW_FIRST: '1' }); const first = await write(request, '먼저 기다린 글'), second = await write(request, '나중에 기다린 글'), no = await write(request, '숨긴 글');
  await signIn(request); expect((await request.post(`/api/admin/lines/${no.id}`, { data: { status: 'hidden' } })).status()).toBe(200); expect((await (await request.get('/api/lines')).json()).total).toBe(0);
  await server.restart({ REVIEW_FIRST: '' }); const { lines, total } = await (await request.get('/api/lines')).json(); expect(total).toBe(2); expect(lines).toMatchObject([{ id: second.id, screen: second.screen, slot: second.slot }, { id: first.id, screen: first.screen, slot: first.slot }]);
  // and back again: only new ones wait
  await server.restart({ REVIEW_FIRST: '1' }); expect((await write(request, '다시 기다리는 글')).status).toBe('waiting'); expect((await (await request.get('/api/lines')).json()).total).toBe(2);
});

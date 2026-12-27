// 나도요 and reports: in the list, on the public wall, and what the admin does about them.
import { randomUUID } from 'node:crypto';
import { decide, shown, somewhere, write } from './lines';
import { ADMIN_PASSWORD } from './server';
import { expect, test, type APIRequestContext, type Browser, type Page } from './test';

test.use({ ownServer: {} });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }), dialog = (page: Page) => page.getByRole('dialog');
const all = (page: Page) => page.getByRole('list', { name: '모두의 한 줄' }).getByRole('listitem'), mine = (page: Page) => page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('listitem'), cards = (page: Page) => page.getByRole('list', { name: '글 목록' }).getByRole('listitem');
const from = (device: string = randomUUID(), place = somewhere()) => ({ 'X-Device': device, 'X-Real-IP': place });
const metoo = (request: APIRequestContext, id: string, on = true, headers = from()) => request.fetch(`/api/lines/${id}/metoo`, { method: on ? 'PUT' : 'DELETE', headers });
const report = (request: APIRequestContext, id: string, reason: unknown = '광고', headers = from()) => request.post(`/api/lines/${id}/report`, { data: { reason }, headers });
const state = async (request: APIRequestContext) => (await request.get('/api/state')).json(), one = async (request: APIRequestContext, id: string) => (await request.get(`/api/lines/${id}`)).json();
/** The public wall with this line in the hand. */
async function hold(page: Page, id: string) { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(`/wall/#${id}`); await page.locator('#app[data-panels=ready][data-lines=ready]').waitFor(); const b = (await page.locator('.flag.here').boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect(dialog(page)).toBeVisible(); }
const somebody = async (browser: Browser, baseURL: string | undefined) => { const c = await browser.newContext({ baseURL }), page = await c.newPage(); return { page, close: () => c.close() }; };

test('나도요 counts once for every device, is taken back with the same button, and is the same number in the list and on the wall', async ({ page, browser, baseURL, request }) => {
  const line = await shown(request, '번호표를 두 번 뽑아요'); for (let i = 0; i < 2; i++) expect(await (await metoo(request, line.id)).json()).toEqual({ metoo: i + 1 });
  await page.goto('/write/'); const card = all(page).filter({ hasText: '번호표를' }), too = card.getByRole('button', { name: /^나도요/ });
  await expect(too).toHaveText('나도요 2'); await expect(too).toHaveAttribute('aria-pressed', 'false'); await expect(too).toHaveAccessibleDescription('번호표를 두 번 뽑아요'); await too.click(); await expect(too).toHaveText('나도요 3'); await expect(too).toHaveAttribute('aria-pressed', 'true');
  await page.reload(); await expect(too).toHaveText('나도요 3'); await expect(too).toHaveAttribute('aria-pressed', 'true');

  await hold(page, line.id); await expect(dialog(page)).toContainText('3명이 나도요라고 했어요.'); await button(page, '나도요 도장 취소').click(); await expect(dialog(page)).toContainText('2명이 나도요라고 했어요.'); await expect(page.locator('.hand .print')).toBeHidden();
  await button(page, '나도요 도장 찍기').click(); await expect(page.locator('.hand .print')).toBeVisible(); await expect(dialog(page)).toContainText('3명이 나도요라고 했어요.');
  const other = await somebody(browser, baseURL); await hold(other.page, line.id); await expect(dialog(other.page)).toContainText('3명이 나도요라고 했어요.'); await expect(button(other.page, '나도요 도장 찍기')).toBeVisible(); await other.close();
  await page.goto('/write/'); await expect(too).toHaveText('나도요 3'); await too.click(); await expect(too).toHaveText('나도요 2'); await expect(too).toHaveAttribute('aria-pressed', 'false');

  // however often a device says so, also at once, and only the shown lines count together
  const device = from(); expect((await Promise.all([1, 2, 3, 4].map(() => metoo(request, line.id, true, device)))).map(a => a.status())).toEqual([200, 200, 200, 200]); expect((await one(request, line.id)).metoo).toBe(3);
  const second = await shown(request, '주차장이 모자라요'); await metoo(request, second.id); expect(await state(request)).toMatchObject({ lines: 2, metoo: 4 });
  await decide(request, line.id, 'hidden'); expect(await state(request)).toMatchObject({ lines: 1, metoo: 1 }); await decide(request, line.id, 'shown'); expect(await state(request)).toMatchObject({ metoo: 4 });
  expect(await (await metoo(request, line.id, false, device)).json()).toEqual({ metoo: 2 }); expect(await (await metoo(request, line.id, false, device)).json()).toEqual({ metoo: 2 });
});

test('there is no ranking: a line with many 나도요 stays where its time puts it', async ({ page, request }) => {
  const old = await shown(request, '먼저 쓴 글'); await shown(request, '나중에 쓴 글'); for (let i = 0; i < 3; i++) await metoo(request, old.id);
  await page.goto('/write/'); await expect(all(page)).toHaveText([/나중에 쓴 글/, /먼저 쓴 글/]); await expect(page.getByText(/인기|순위|베스트|많이 받은/)).toHaveCount(0);
});

test('nobody says 나도요 to a line that waits or is hidden, or to the own one', async ({ page, request }) => {
  const wait = await write(request, '아직 기다려요'), hide = await shown(request, '숨길 글'); await decide(request, hide.id, 'hidden');
  for (const id of [wait.id, hide.id, 'nonsense', 'AAAAAAAAAAAA']) for (const on of [true, false]) { const no = await metoo(request, id, on); expect(no.status()).toBe(404); expect((await no.json()).message).toContain('이제 볼 수 없어요'); }
  expect((await metoo(request, hide.id, true, { 'X-Device': 'x', 'X-Real-IP': somewhere() })).status()).toBe(400); expect(await state(request)).toMatchObject({ metoo: 0 });

  await page.goto('/write/'); await page.getByRole('textbox', { name: /바꾸고 싶은 점/ }).fill('내가 쓴 글이에요'); await button(page, '붙이기').click(); await expect(mine(page)).toHaveCount(1); await expect(mine(page).getByRole('button', { name: /나도요|신고/ })).toHaveCount(0);
  const id = (await mine(page).getAttribute('data-id'))!, device = await page.evaluate(() => localStorage.getItem('saehae-public:device')!); await decide(request, id, 'shown');
  for (const answer of [await metoo(request, id, true, from(device)), await report(request, id, '광고', from(device))]) { expect(answer.status()).toBe(403); expect((await answer.json()).message).toContain('내가 쓴 글이에요'); }
  for (let i = 0; i < 2; i++) await metoo(request, id); await page.reload();
  for (const list of [mine, all]) { await expect(list(page).filter({ hasText: '내가 쓴 글이에요' })).toContainText('2명이 나도요라고 했어요.'); await expect(list(page).getByRole('button', { name: /나도요|신고/ })).toHaveCount(0); }
  await hold(page, id); await expect(dialog(page)).toContainText('2명이 나도요라고 했어요.'); await expect(dialog(page).getByRole('button', { name: /나도요|신고/ })).toHaveCount(0);
});

test('a reported line is gone for everybody at once; the admin sees it and the reason first, and once shown again it stays', async ({ page, browser, baseURL, request }) => {
  const bad = await shown(request, '여기로 오면 싸게 팔아요'); await shown(request, '창구가 너무 멀어요'); await metoo(request, bad.id); await write(request, '새로 온 글'); const other = await somebody(browser, baseURL);
  await other.page.goto('/write/'); await expect(all(other.page)).toHaveCount(2);
  await page.goto('/write/'); const card = all(page).filter({ hasText: '싸게 팔아요' }); await card.getByRole('button', { name: '신고' }).click(); await expect(card).toContainText('왜 신고하나요?');
  await card.getByRole('button', { name: '그만두기' }).click(); await expect(card.getByRole('button', { name: '신고' })).toBeFocused(); expect((await request.get(`/api/lines/${bad.id}`)).status()).toBe(200);
  await card.getByRole('button', { name: '신고' }).click(); await card.getByRole('button', { name: '광고', exact: true }).click(); await expect(all(page).filter({ hasText: '신고했어요. 운영자가 볼 때까지 이 글은 가려져요.' })).toBeFocused(); await expect(page.getByText('싸게 팔아요')).toHaveCount(0); await expect(page.getByText('읽을 수 있는 글은 1개예요')).toBeVisible();
  // whoever has the page open finds out as well, and may still say why
  const late = all(other.page).filter({ hasText: '싸게 팔아요' }); await late.getByRole('button', { name: /^나도요/ }).click(); await expect(other.page.getByText('이 글은 이제 볼 수 없어요')).toBeVisible(); expect((await report(request, bad.id, '다른 이유')).status()).toBe(200);
  await other.page.reload(); await expect(all(other.page)).toHaveText([/창구가 너무 멀어요/]);
  expect((await request.get(`/api/lines/${bad.id}`)).status()).toBe(404); expect((await (await request.get('/api/screens/1')).json()).lines).toHaveLength(1); expect(await state(request)).toMatchObject({ lines: 1, metoo: 0 });

  // the admin comes in, and there it is
  const boss = await browser.newContext({ baseURL, viewport: page.viewportSize() }), desk = await boss.newPage(); await desk.goto('/admin/'); await desk.getByLabel('관리자 비밀번호').fill(ADMIN_PASSWORD); await button(desk, '들어가기').click();
  await expect(cards(desk)).toHaveCount(1); await expect(cards(desk)).toContainText(/싸게 팔아요[^]*신고 2번: (광고, 다른 이유|다른 이유, 광고)\./); await expect(cards(desk).getByText(/신고 2번/)).toBeInViewport({ ratio: 1 });
  await expect(button(desk, /^신고된 글/)).toHaveText('신고된 글 1'); await expect(button(desk, /^신고된 글/)).toHaveAttribute('aria-pressed', 'true'); await expect(button(desk, /^확인할 글/)).toHaveText('확인할 글 1');
  for (const name of ['승인', '숨기기']) await expect(button(desk, name)).toHaveAttribute('aria-pressed', 'false');
  await button(desk, '승인').click(); await expect(cards(desk)).toContainText('모두에게 보여요'); await expect(button(desk, /^신고된 글/)).toHaveText('신고된 글');
  expect(await one(request, bad.id)).toMatchObject({ metoo: 1, screen: bad.screen, slot: bad.slot });

  // now it stays, whoever reports it
  await page.reload(); await card.getByRole('button', { name: '신고' }).click(); await card.getByRole('button', { name: '욕설이나 비하' }).click(); await expect(card).toContainText('이미 확인하고 남겨 둔 글이라서 그대로 보여요.');
  expect(await (await report(request, bad.id, '개인정보')).json()).toEqual({ hidden: false }); await other.page.reload(); await expect(all(other.page)).toHaveCount(2);
  await desk.reload(); await expect(cards(desk)).toHaveText(/새로 온 글/);                                             // nothing to decide about it again
  await button(desk, '보이는 글').click(); await expect(cards(desk).filter({ hasText: '싸게 팔아요' })).toContainText(/신고 3번/); await other.close(); await boss.close();
});

test('the admin may leave a reported line hidden, and only what was shown can be reported', async ({ page, request }) => {
  const bad = await shown(request, '가려질 글'), wait = await write(request, '아직 확인 중인 글'), headers = from();
  for (const reason of [null, '', '그냥', 5]) expect((await report(request, bad.id, reason)).status()).toBe(400); expect((await report(request, bad.id, '광고', { 'X-Device': '', 'X-Real-IP': somewhere() })).status()).toBe(400); for (const id of [wait.id, 'nonsense']) expect((await report(request, id)).status()).toBe(404);
  // twice from one device, at once: one report
  expect((await Promise.all([1, 2, 3].map(() => report(request, bad.id, '개인정보', headers)))).map(a => a.status())).toEqual([200, 200, 200]);
  // several people at the same moment: hidden once, and every reason is kept
  const other = await shown(request, '여럿이 함께 신고한 글'); expect(await Promise.all(['광고', '광고', '다른 이유'].map(async r => (await report(request, other.id, r)).json()))).toEqual([1, 2, 3].map(() => ({ hidden: true })));
  expect((await (await request.get('/api/admin/lines?status=reported')).json()).lines[0].reports).toHaveLength(3); await decide(request, other.id, 'hidden');
  const { lines } = await (await request.get('/api/admin/lines?status=reported')).json(); expect(lines).toMatchObject([{ text: '가려질 글', status: 'hidden', reported: true, reports: [{ reason: '개인정보' }] }]); expect(lines[0].reports).toHaveLength(1); expect(lines[0]).not.toHaveProperty('slot');
  await page.goto('/admin/'); await page.getByLabel('관리자 비밀번호').fill(ADMIN_PASSWORD); await button(page, '들어가기').click(); await button(page, '숨기기').click(); await expect(button(page, /^신고된 글/)).toHaveText('신고된 글'); await expect(button(page, '숨기기')).toHaveAttribute('aria-pressed', 'true');
  await page.reload(); await expect(cards(page)).toHaveText(/아직 확인 중인 글/); expect((await report(request, bad.id)).status()).toBe(404);
  await button(page, '신고된 글').click(); await expect(page.getByText('신고된 글이 없어요.')).toBeVisible(); await button(page, '가린 글').click(); await expect(cards(page).filter({ hasText: '가려질 글' })).toContainText('신고 1번: 개인정보');
});

test('a reported line gives its place up, and has it again if it is still free', async ({ request }) => {
  const [a, b] = [await shown(request, '첫 글'), await shown(request, '둘째 글')]; expect([a.slot, b.slot]).toEqual([0, 1]);
  await report(request, a.id); await decide(request, a.id, 'shown'); expect(await one(request, a.id)).toMatchObject({ slot: 0 });
  await report(request, b.id); expect(await write(request, '빈자리에 온 글')).toMatchObject({ slot: 1 }); await decide(request, b.id, 'shown'); expect(await one(request, b.id)).toMatchObject({ slot: 2 });
});

test('on the wall a reported paper falls out of the hand, and blank paper hangs in its place', async ({ page, request }) => {
  const line = await shown(request, '벽에서 가려질 글'); await shown(request, '남는 글'); await hold(page, line.id); await expect(page.getByText('모두의 한 줄 2개가 붙어 있어요')).toBeAttached();
  await button(page, '신고').click(); await expect(dialog(page)).toContainText('왜 신고하나요?'); for (const name of ['개인정보', '욕설이나 비하', '광고', '다른 이유', '그만두기']) await expect(button(page, name)).toBeInViewport({ ratio: 1 });
  await button(page, '그만두기').click(); await expect(button(page, '신고')).toBeFocused(); await expect(button(page, '나도요 도장 찍기')).toBeVisible();
  await button(page, '신고').click(); await button(page, '욕설이나 비하').click(); await expect(dialog(page)).toBeHidden(); await expect(page.getByRole('alert')).toContainText('운영자가 볼 때까지 이 글은 가려져요.');
  await expect(page.getByText('모두의 한 줄 1개가 붙어 있어요')).toBeVisible(); await expect(page.getByRole('list', { name: /그림에 붙은 한 줄/ }).getByRole('listitem').filter({ hasText: '벽에서 가려질 글' })).toHaveCount(0); await expect(page.getByText('벽에서 가려질 글').filter({ visible: true })).toHaveCount(0); expect((await request.get(`/api/lines/${line.id}`)).status()).toBe(404);
  await page.reload(); await page.locator('#app[data-lines=ready]').waitFor(); await expect(page.getByRole('alert')).toContainText('이 글은 지금 볼 수 없어요');
});

test('without a connection nothing is counted, and it can be tried again', async ({ page, request }) => {
  const line = await shown(request, '줄이 너무 길어요'); await page.goto('/write/'); const card = all(page), too = card.getByRole('button', { name: /^나도요/ });
  await page.route('**/api/lines/*/*', r => r.abort()); await too.click(); await expect(card.getByRole('alert')).toContainText('서버와 연결하지 못했어요'); await expect(too).toHaveAttribute('aria-pressed', 'false');
  await card.getByRole('button', { name: '신고' }).click(); await card.getByRole('button', { name: '광고', exact: true }).click(); await expect(card.getByRole('alert')).toContainText('서버와 연결하지 못했어요'); await card.getByRole('button', { name: '그만두기' }).click();
  await page.unroute('**/api/lines/*/*'); await too.click(); await expect(too).toHaveText('나도요 1'); await expect(card.getByRole('alert')).toBeEmpty();
  await hold(page, line.id); await page.route('**/api/lines/*/*', r => r.abort()); await button(page, '나도요 도장 취소').click(); await expect(dialog(page)).toContainText('서버와 연결하지 못했어요'); await expect(page.locator('.hand .print')).toBeVisible(); await expect(button(page, '나도요 도장 취소')).toBeVisible();
});

test('when nobody can write any more, 나도요 is only taken back, and reports still come through', async ({ request, server }) => {
  const line = await shown(request, '늦게 본 글'), device = from(); await metoo(request, line.id, true, device); await server.restart({ OPEN_UNTIL: '2020-01-01T00:00:00+09:00' });
  const no = await metoo(request, line.id); expect(no.status()).toBe(409); expect((await no.json()).message).toContain('글 받는 기간이 끝났어요'); expect(await (await metoo(request, line.id, false, device)).json()).toEqual({ metoo: 0 });
  expect(await (await report(request, line.id)).json()).toEqual({ hidden: true });
});

test('nobody clears the wall with reports: from one device and from one place only a few come through', async ({ request }) => {
  const ids: string[] = []; for (let i = 0; i < 16; i++) ids.push((await shown(request, `${i}번째 글`)).id);
  const device = randomUUID(), alone = await Promise.all(ids.slice(0, 7).map(id => report(request, id, '광고', from(device)))); expect(alone.filter(a => a.status() === 429)).toHaveLength(2);
  const no = alone.find(a => a.status() === 429)!; expect((await no.json()).message).toMatch(/신고가 많이 왔어요\. \d+분 뒤에/); expect(Number(no.headers()['retry-after'])).toBeGreaterThan(0);
  // with a new device number every time; what did not count before is not counted either
  const place = somewhere(); for (let i = 0; i < 20; i++) expect((await report(request, 'AAAAAAAAAAAA', '광고', from(randomUUID(), place))).status()).toBe(404);
  const left = (await (await request.get('/api/lines?limit=50')).json()).lines.map((l: { id: string }) => l.id); expect(left).toHaveLength(11); const flood = await Promise.all(left.map((id: string) => report(request, id, '광고', from(randomUUID(), place)))); expect(flood.filter(a => a.status() === 429)).toHaveLength(1);
  // nor are the reports of a line that is hidden already a way around it
  expect((await report(request, ids[0], '광고', from(randomUUID(), place))).status()).toBe(429);
});

test('the buttons of a card fit on a small phone, also with large letters', async ({ page, request }) => {
  const line = await shown(request, '글자를 크게 보는 사람도 눌러요'); for (let i = 0; i < 3; i++) await metoo(request, line.id); await page.goto('/write/'); const card = all(page);
  for (const width of [280, 390]) for (const letters of ['100%', '200%']) {
    await page.setViewportSize({ width, height: 640 }); await page.evaluate(size => { document.documentElement.style.fontSize = size; }, letters);
    const fits = async () => { for (const b of await card.getByRole('button').all()) { await b.scrollIntoViewIfNeeded(); await expect(b, `${width} wide, letters ${letters}`).toBeInViewport({ ratio: 0.99 }); const r = (await b.boundingBox())!; expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44); } expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); };
    await fits(); await card.getByRole('button', { name: '신고' }).click(); await expect(card.getByRole('button')).toHaveCount(5); await fits(); await card.getByRole('button', { name: '그만두기' }).click();
  }
});

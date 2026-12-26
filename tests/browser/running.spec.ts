// Running it: stopping and starting, the last day, floods, and guessing the password.
import { randomUUID } from 'node:crypto';
import { send, shown, signIn, somewhere, write } from './lines';
import { ADMIN_PASSWORD } from './server';
import { expect, test, type APIRequestContext, type Page } from './test';

test.use({ ownServer: {} });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const text = (page: Page) => page.getByRole('textbox', { name: /바꾸고 싶은 점/ }), wrong = (page: Page) => page.getByRole('alert').first(), taking = (page: Page) => page.getByRole('region', { name: '글 받기' });
const state = async (request: APIRequestContext) => (await request.get('/api/state')).json(), set = (request: APIRequestContext, data: object) => request.post('/api/admin/writing', { data });
async function enter(page: Page) { await page.goto('/admin/'); await page.getByLabel('관리자 비밀번호').fill(ADMIN_PASSWORD); await button(page, '들어가기').click(); }

test('the admin stops everybody from writing with one press and starts again; reading goes on', async ({ page, request, browser, baseURL, server }) => {
  await shown(request, '주차장이 모자라요'); await enter(page); await expect(taking(page)).toContainText('지금 글을 받고 있어요. 2998년 12월 31일까지 받아요.');
  const stop = button(page, '글 받기 멈추기'); await expect(stop).toBeInViewport({ ratio: 1 }); expect((await stop.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const other = await browser.newContext({ baseURL }), writer = await other.newPage(); await writer.goto('/write/'); await expect(writer.getByText('주차장이 모자라요')).toBeVisible(); await expect(writer.locator('#closed')).toBeEmpty();
  await stop.click(); await expect(taking(page)).toContainText('글 받기를 멈췄어요. 읽기는 계속 돼요.');

  // at once, also for whoever has the page open already
  await text(writer).fill('막 쓰고 있었어요'); await button(writer, '붙이기').click(); await expect(wrong(writer)).toHaveText('지금은 글 받기를 잠시 멈췄어요. 붙어 있는 글은 계속 읽을 수 있어요.'); await expect(text(writer)).toHaveValue('막 쓰고 있었어요');
  await writer.reload(); await expect(writer.locator('#closed')).toHaveText(/잠시 멈췄어요/); await expect(writer.getByText('주차장이 모자라요')).toBeVisible();
  const no = await send(request, { text: '바로 보내도 안 돼요' }); expect(no.status()).toBe(409); expect(await no.json()).toMatchObject({ error: 'closed' }); expect(await state(request)).toMatchObject({ open: false, closed: 'paused', lines: 1 });
  await server.restart(); expect(await state(request)).toMatchObject({ open: false, closed: 'paused' });               // a new deployment does not open it again

  await page.reload(); await button(page, '글 받기 다시 켜기').click(); await expect(taking(page)).toContainText('지금 글을 받고 있어요');
  await writer.reload(); await expect(writer.getByText('주차장이 모자라요')).toBeVisible(); await expect(writer.locator('#closed')).toBeEmpty(); await write(request, '이제 다시 써져요'); await other.close();
});

test('the last day is moved while the server runs, and counts more than what it was started with', async ({ page, request, server }) => {
  const choose = async (day: string) => { await taking(page).getByText('마지막 날 바꾸기').click(); await page.getByLabel('이 날 밤 12시까지 받아요').fill(day); await button(page, '이 날로 바꾸기').click(); };
  await enter(page); await choose('2026-01-31'); await expect(taking(page)).toContainText('2026년 1월 31일에 기간이 끝나서 글을 받지 않아요.');
  expect(await state(request)).toMatchObject({ open: false, closed: 'after', until: Date.parse('2026-02-01T00:00:00+09:00') });
  await page.goto('/write/'); await expect(page.locator('#closed')).toHaveText('글 받는 기간이 끝났어요. 붙어 있는 글은 계속 읽을 수 있어요.'); expect((await send(request, { text: '늦었어요' })).status()).toBe(409);
  await server.restart({ OPEN_UNTIL: '2998-01-01T00:00:00+09:00' }); expect((await state(request)).closed).toBe('after');

  // not beyond the day by which everything is deleted, and only a real day
  await page.goto('/admin/'); await choose('2028-01-01'); await expect(wrong(page)).toContainText('2027년 12월 31일에 모두 지운다고 안내하고 있어요');
  await signIn(request); for (const odd of [{}, { lastDay: '2027-02-30' }, { lastDay: 5 }, { on: 'yes' }]) expect((await set(request, odd)).status(), JSON.stringify(odd)).toBe(400);
  expect((await state(request)).closed).toBe('after');
  await page.getByLabel('이 날 밤 12시까지 받아요').fill('2027-12-31'); await button(page, '이 날로 바꾸기').click(); await expect(taking(page)).toContainText('2027년 12월 31일까지 받아요.'); await write(request, '다시 열렸어요');
});

for (const [name, says] of [['CONTACT', '문의를 받을 메일 주소'], ['STORED_IN', '글이 저장되는 지역']] as const) test.describe(`without ${name}`, () => {
  test.use({ ownServer: { [name]: '' } });
  test('nobody can write, the admin cannot turn it on and is told why', async ({ page, request, server }) => {
    expect((await send(request, { text: '한 줄' })).status()).toBe(409); expect(await state(request)).toMatchObject({ open: false, closed: 'paused' });
    await enter(page); await expect(taking(page)).toContainText(says); await expect(taking(page)).toContainText(name);
    await button(page, '글 받기 다시 켜기').click(); await expect(wrong(page)).toContainText(says); expect((await send(request, { text: '한 줄' })).status()).toBe(409);
    await page.goto('/privacy/'); await expect(page.getByText('정하기 전에는 글을 받지 않아요.')).toBeVisible();
    await server.restart({ [name]: name === 'CONTACT' ? 'other@example.org' : '다른 곳' }); await write(request, '이제 받아요');
  });
});

test('the switch and the day fit on a small phone, also with large letters', async ({ page }) => {
  await enter(page); await taking(page).getByText('마지막 날 바꾸기').click();
  for (const width of [280, 390]) for (const letters of ['100%', '200%']) {
    await page.setViewportSize({ width, height: 640 }); await page.evaluate(size => { document.documentElement.style.fontSize = size; }, letters);
    for (const part of [button(page, '글 받기 멈추기'), page.getByLabel('이 날 밤 12시까지 받아요'), button(page, '이 날로 바꾸기')]) { await part.scrollIntoViewIfNeeded(); await expect(part, `${width} wide, letters ${letters}`).toBeInViewport({ ratio: 0.99 }); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('a slow answer does not change the day somebody is choosing', async ({ page }) => {
  await enter(page); await expect(taking(page)).toBeVisible(); let answer: () => void = () => {}; const held = new Promise<void>(go => { answer = go; });
  await page.route('**/api/admin/writing', async r => { if (r.request().method() === 'GET') await held; await r.continue(); });
  await button(page, '새 글이 있는지 보기').click(); await taking(page).getByText('마지막 날 바꾸기').click(); const day = page.getByLabel('이 날 밤 12시까지 받아요'); await day.fill('2027-03-01');
  const came = page.waitForResponse('**/api/admin/writing'); answer(); await came; await expect(page.locator('#say')).toContainText('새로 봤어요'); await expect(day).toHaveValue('2027-03-01');
});

test('nobody else turns writing on or off', async ({ request }) => {
  for (const answer of [await request.get('/api/admin/writing'), await set(request, { on: false })]) expect(answer.status()).toBe(403); expect((await state(request)).open).toBe(true);
});

test('a flood from one place is held back with the time to wait, a whole class behind one address is not', async ({ request, page, server }) => {
  const from = (place: string, device: string = randomUUID()) => ({ 'X-Device': device, 'X-Real-IP': place }), school = somewhere();
  // 40 children, three lines each, all at once
  const children = Array.from({ length: 40 }, () => randomUUID());
  for (const round of [1, 2, 3]) { const all = await Promise.all(children.map((child, i) => send(request, { text: `${i}번 친구의 ${round}번째 한 줄` }, from(school, child)))); expect(all.map(a => a.status()).filter(s => s !== 201)).toEqual([]); }
  // a program goes on, with a new device number every time
  const flood = await Promise.all(Array.from({ length: 60 }, (_, i) => send(request, { text: `광고 ${i}` }, from(school)))), no = flood.filter(a => a.status() !== 201); expect(no).toHaveLength(30);
  expect(no[0].status()).toBe(429); expect(await no[0].json()).toMatchObject({ error: 'too-many', message: expect.stringMatching(/한꺼번에 많이 왔어요\. \d+분 뒤에 다시 쓸 수 있어요/) }); expect(Number(no[0].headers()['retry-after'])).toBeGreaterThan(0);
  expect((await send(request, { text: '이웃 학교의 한 줄' }, from(somewhere()))).status()).toBe(201);

  // one device alone reaches its end sooner, and the page says so and keeps the words; mending a word does not count
  await page.goto('/write/'); await text(page).fill('첫 한 줄'); await button(page, '붙이기').click(); await expect(page.getByRole('group', { name: '붙였어요' })).toBeVisible();
  const mine = await page.evaluate(() => localStorage.getItem('saehae-public:device')!);
  for (let i = 0; i < 20; i++) expect((await send(request, { text: '전화는 010-1234-5678' }, from(somewhere(), mine))).status()).toBe(422);
  for (let i = 2; i <= 10; i++) expect((await send(request, { text: `${i}번째` }, from(somewhere(), mine))).status()).toBe(201);
  await button(page, '한 줄 더 쓰기').click(); await text(page).fill('열한 번째'); await button(page, '붙이기').click(); await expect(wrong(page)).toHaveText(/글을 많이 붙였어요\. \d+분 뒤에 다시 쓸 수 있어요\./); await expect(text(page)).toHaveValue('열한 번째');
  expect(await server.everything()).not.toContain(school);
});

test('the same words are not taken again and again', async ({ request }) => {
  const device = randomUUID(), again = (text: string, headers: Record<string, string>) => send(request, { text }, headers), place = somewhere();
  expect((await again('줄이 너무 길어요', { 'X-Device': device })).status()).toBe(201); const no = await again(' 줄이 너무  길어요', { 'X-Device': device }); expect(no.status()).toBe(429); expect((await no.json()).message).toContain('이미 붙인 글과 똑같아요');
  // the very same line, twice at once, is no repetition
  const key = randomUUID(), twice = await Promise.all([1, 2, 3, 4].map(() => send(request, { text: '창구가 멀어요', key }, { 'X-Device': device }))); expect(twice.map(a => a.status()).sort()).toEqual([200, 200, 200, 201]);
  expect((await again('줄이 너무 길어요', { 'X-Device': randomUUID() })).status()).toBe(201);                           // two people may think the same
  for (let i = 0; i < 20; i++) expect((await again(`싸게 팔아요${'!'.repeat(i)}`, { 'X-Device': randomUUID(), 'X-Real-IP': place })).status()).toBe(201);
  const over = await again('싸게 팔아요', { 'X-Device': randomUUID(), 'X-Real-IP': place }); expect(over.status()).toBe(429); expect((await over.json()).message).toContain('똑같은 글이 여러 번 왔어요');
});

test('guessing the password ends after five times, for that place only', async ({ request, page }) => {
  const guess = (password: string, place: string) => request.post('/api/admin/login', { data: { password }, headers: { 'X-Real-IP': place } }), here = somewhere();
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => guess(`guess ${i}`, here))); expect(all.map(a => a.status()).sort()).toEqual([...Array(5).fill(403), ...Array(7).fill(429)]);
  const right = await guess(ADMIN_PASSWORD, here); expect(right.status()).toBe(429); expect((await right.json()).message).toMatch(/여러 번 틀렸어요\. \d+분 뒤에/); expect(right.headers()['set-cookie']).toBeUndefined();
  for (let i = 0; i < 8; i++) expect((await guess(ADMIN_PASSWORD, somewhere())).status()).toBe(204);
  await page.goto('/admin/'); for (let i = 0; i < 6; i++) { await page.getByLabel('관리자 비밀번호').fill(`guess ${i}`); await button(page, '들어가기').click(); await expect(wrong(page)).toHaveText(i < 5 ? '비밀번호가 맞지 않아요.' : /여러 번 틀렸어요/); }
});

test.describe('who is asking', () => {
  const tries = async (request: APIRequestContext, header: () => Record<string, string>) => { const all: number[] = []; for (let i = 0; i < 7; i++) all.push((await request.post('/api/admin/login', { data: { password: 'guess' }, headers: header() })).status()); return all.filter(s => s === 429).length; };
  test.describe('without a proxy that is known', () => {
    test.use({ ownServer: { ADDRESS_HEADER: '' } });
    test('nobody passes for somebody else with a header', async ({ request }) => { expect(await tries(request, () => ({ 'X-Real-IP': somewhere(), 'X-Forwarded-For': somewhere() }))).toBe(2); });
  });
  test.describe('on Railway', () => {
    test.use({ ownServer: { ADDRESS_HEADER: '', RAILWAY_PROJECT_ID: 'some-project' } });
    test('X-Real-IP counts, which Railway writes itself, and nothing else', async ({ request }) => {
      expect(await tries(request, () => ({ 'X-Real-IP': somewhere() }))).toBe(0); expect(await tries(request, () => ({ 'X-Real-IP': '203.0.113.7', 'X-Forwarded-For': somewhere() }))).toBe(2);
      let n = 1; expect(await tries(request, () => ({ 'X-Real-IP': `2001:db8:1:2::${n++}` }))).toBe(2);            // one home, many addresses
    });
  });
});

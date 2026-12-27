// The public wall: blank paper that is the painting, and on it only what people have really written.
import { randomUUID } from 'node:crypto';
import SLOTS from '../../src/data/slots.json' with { type: 'json' };
import { READABLE } from '../../src/slots';
import { decide, send, shown, signIn, write } from './lines';
import { painting, settledShot, shrink, similarity } from './pixels';
import { expect, test, type Page } from './test';

const TITLES = ['새해 해돋이', '까치와 호랑이', '붉은 양', '복주머니', '방패연', '매화와 달항아리'], KEYS = ['sunrise', 'tiger', 'sheep', 'pouch', 'kite', 'maehwa'];
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name }), link = (page: Page, name: string | RegExp) => page.getByRole('link', { name }), dialog = (page: Page) => page.getByRole('dialog');
const notes = (page: Page) => page.getByRole('list', { name: /그림에 붙은 한 줄/ }).getByRole('listitem'), flag = (page: Page) => page.locator('.flag.here');
const ready = (page: Page) => page.locator('#app[data-panels=ready][data-lines=ready]').waitFor();
async function open(page: Page, path = '/wall/') { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto(path); await ready(page); }
/** The sheet of the line somebody came for: which picture and where on it, whatever the window is like. */
const place = async (page: Page, text: string) => `${await page.getByRole('list', { name: /그림에 붙은 한 줄/ }).getAttribute('aria-label')} ${await notes(page).filter({ hasText: text }).evaluate(li => (({ left, top, width, height }) => [left, top, width, height])((li as HTMLElement).style).join())}`;

test('without a single line the six pictures are whole, made of blank paper', async ({ page }) => {
  await open(page); await expect(page.locator('#status')).toHaveText('여섯 그림이 모두 보여요. 하나를 고르면 가까이 볼 수 있어요.'); await expect(page.getByText('두루마리')).toHaveCount(0);
  const shot = await settledShot(page);
  for (const [i, title] of TITLES.entries()) {
    const b = (await button(page, `${title} 그림으로 가기`).boundingBox())!, cut = 0.04, inner = { x: b.x + b.width * cut, y: b.y + b.height * cut, width: b.width * (1 - 2 * cut), height: b.height * (1 - 2 * cut) };
    const want = shrink(await painting(page, 720, 1280, KEYS[i]), { x: 720 * cut, y: 1280 * cut, width: 720 * (1 - 2 * cut), height: 1280 * (1 - 2 * cut) }, 18, 32);
    expect(similarity(shrink(shot, inner, 18, 32), want), title).toBeGreaterThan(0.9);
  }
  await button(page, '까치와 호랑이 그림으로 가기').press('Enter'); await button(page, '가까이 보기').click(); await expect(page.getByText('아직 빈 한지예요. 첫 한 줄을 써 주세요')).toBeInViewport({ ratio: 1 }); await expect(notes(page)).toHaveCount(0);
  await link(page, /^한 줄 쓰기$/).click(); await expect(page).toHaveURL('/write/');
});

test('when the server does not answer the pictures are there all the same, and the lines can be asked for again', async ({ page }) => {
  let away = true; await page.route('**/api/**', r => away ? r.abort() : r.continue()); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/wall/');
  await expect(page.getByRole('alert')).toContainText('서버와 연결하지 못했어요'); await expect(button(page, /그림으로 가기$/)).toHaveCount(6); await expect(link(page, /^한 줄 쓰기$/)).toBeInViewport({ ratio: 1 });
  away = false; await button(page, '다시 불러오기').click(); await ready(page); await expect(page.getByRole('alert')).toBeHidden(); await expect(page.getByText('모두의 한 줄이 이 종이를 채워요')).toBeVisible();
});

test('a full wall: every sheet that is given out holds 40 letters that can be read, on all six pictures', async ({ page }) => {
  // as in the worst case: no spaces, in turns with ordinary words
  const long = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소오조초코토', words = '이십 분을 기다려 전화했는데 다른 부서라고 해서 또 걸었어요 정말로요 네';
  const lines = SLOTS.map((_, slot) => ({ id: `line${String(slot).padStart(8, '0')}`, text: slot % 2 ? long : words, paper: 'yellow', form: 'memo', stickers: [], metoo: 0, at: slot, screen: 1, slot }));
  await page.route('**/api/state', r => r.fulfill({ json: { open: true, until: 9e15, lines: lines.length, metoo: 0, filling: 2, screens: [1], full: [1], perScreen: lines.length } })); await page.route('**/api/screens/1', r => r.fulfill({ json: { screen: 1, lines } }));
  const said: string[] = []; page.on('console', m => said.push(m.text())); expect([...long].length).toBe(40);
  await open(page, '/wall/?screen=1'); await button(page, '새해 해돋이 그림으로 가기').press('Enter'); let sum = 0;
  for (const [i, title] of TITLES.entries()) {
    if (i) await button(page, /^다음 그림,/).click(); await expect(page.getByRole('list', { name: new RegExp(`^${title} 그림에 붙은 한 줄 \\d`) })).toHaveCount(1); const here = SLOTS.filter(s => s[0] === i).length; await expect(notes(page)).toHaveCount(here); sum += here;
    // 100 px for a unit of the wall
    const sizes = await notes(page).evaluateAll(all => all.map(li => parseFloat((li as HTMLElement).style.fontSize) / 100)); expect(Math.min(...sizes), title).toBeGreaterThanOrEqual(READABLE);
  }
  expect(sum).toBe(SLOTS.length); expect(said.filter(s => /full/.test(s))).toEqual([]);
});

test('nothing sticks out or lies on anything else, also with letters twice as large', async ({ page, isMobile }) => {
  test.skip(isMobile, 'goes through the sizes by itself'); await page.setViewportSize({ width: 390, height: 844 }); await open(page);
  for (const [width, height] of [[280, 640], [320, 640], [390, 844], [844, 390], [720, 450], [1440, 900]]) for (const letters of ['100%', '200%']) {
    if (letters === '200%' && height < 640) continue;                                                       // that is what 720 x 450 is about
    await page.setViewportSize({ width, height }); await page.evaluate(size => { document.documentElement.style.fontSize = size; dispatchEvent(new Event('resize')); }, letters);
    for (const go of ['#whole', '#toggle', '#toggle']) {
      await page.locator(go).evaluate(b => (b as HTMLElement).click()); await page.waitForTimeout(80);
      const found = await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('.slip, .slip :is(a, button), .foot > *, .tools > *, .walk > *, .panels span')].filter(e => e.checkVisibility({ visibilityProperty: true })).map(e => ({ e, r: e.getBoundingClientRect(), name: e.id || e.className }));
        const out = all.filter(({ r }) => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(o => `${o.name} sticks out`);
        out.push(...all.filter(o => o.e.matches('a, button') && (o.r.height < 44 || o.r.width < 44)).map(o => `${o.name} is small`), ...all.filter(o => o.e.scrollWidth > o.e.clientWidth + 1).map(o => `${o.name} is cut off`));
        all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (!a.e.contains(b.e) && Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) out.push(`${a.name} on ${b.name}`); })); return out;
      });
      expect.soft(found, `${width} x ${height}, letters ${letters}, ${go}`).toEqual([]);
    }
  }
});

test('says on the wall itself whose it is, that nobody settles complaints here, and what made the pictures', async ({ page }) => {
  await open(page); const about = page.getByRole('dialog', { name: '작품 안내' }); await button(page, '작품 안내').click();
  for (const words of ['개인이 만든 공모전 출품작이에요. 민원을 접수하는 곳이 아니에요.', '자동 검사를 통과한 글만 보여요. 신고가 들어온 글은 운영자가 볼 때까지 가려요.', '생성형 AI로 만들었어요.']) await expect(about).toContainText(words);
  await expect(about.getByRole('link', { name: '글꼴과 라이선스 보기' })).toHaveAttribute('href', '/licenses.html'); await expect(about.getByRole('link', { name: '개인정보 안내' })).toHaveAttribute('href', '/privacy/');
  await about.getByRole('button', { name: '닫기' }).click(); await expect(about).toBeHidden(); await expect(button(page, '작품 안내')).toBeFocused();
});

test.describe('with lines', () => {
  test.use({ ownServer: {} });

  test('the writer sees the waiting line in its place, and after it is approved everybody finds it there, reads it large and puts it back', async ({ page, browser, baseURL, request, isMobile }) => {
    const text = '등본은 이제 휴대폰으로 받고 싶어요', button_ = (p: Page) => notes(p).filter({ hasText: text }).getByRole('button');
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/write/'); await page.getByRole('textbox', { name: /바꾸고 싶은 점/ }).fill(text); await button(page, '붙이기').click();
    await link(page, '그림에서 내 한 줄 보기').click(); await expect(page).toHaveURL(/\/wall\/\?screen=1#[\w-]{12}$/); await ready(page);
    await expect(flag(page)).toHaveText('내 한 줄, 확인 중'); await expect(flag(page)).toBeInViewport({ ratio: 1 }); await expect(page.locator('#status')).toHaveText('한 줄을 읽을 수 있는 거리예요.');
    await expect(button_(page)).toHaveAccessibleDescription('내가 쓴 글. 지금은 확인 중이에요'); const mine = await place(page, text), address = page.url();
    await expect(page.getByText('모두의 한 줄이 이 종이를 채워요')).toBeVisible();                       // only approved ones are counted

    // another browser, with a window of another size, has the address but not the key
    const other = await browser.newContext({ baseURL, viewport: isMobile ? { width: 1200, height: 800 } : { width: 390, height: 844 } }), reader = await other.newPage(); await open(reader, address);
    await expect(reader.getByRole('alert')).toContainText('이 글은 지금 볼 수 없어요'); await expect(flag(reader)).toHaveCount(0); await expect(reader.getByText(text)).toHaveCount(0);

    await signIn(request); await decide(request, new URL(address).hash.slice(1), 'shown');
    await reader.goto('/write/'); await link(reader, `그림에서 보기: ${text}`).click(); await ready(reader); await expect(flag(reader)).toHaveText('이 글이에요'); await expect(flag(reader)).toBeInViewport({ ratio: 1 });
    expect(await place(reader, text)).toBe(mine); await page.reload(); await ready(page); await expect(flag(page)).toHaveText('내 한 줄'); expect(await place(page, text)).toBe(mine);

    // a touch on the paper
    const b = (await flag(reader).boundingBox())!; await reader.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect(dialog(reader)).toHaveAccessibleDescription(text); await expect(reader.locator('.held-words canvas')).toBeInViewport();
    expect((await reader.locator('.held').boundingBox())!.width).toBeGreaterThan(280); await button(reader, '제자리로').click(); await expect(dialog(reader)).toBeHidden();
    await decide(request, new URL(address).hash.slice(1), 'hidden'); await reader.reload(); await ready(reader); await expect(reader.getByRole('alert')).toContainText('이 글은 지금 볼 수 없어요'); await expect(reader.getByText(text)).toHaveCount(0);
    await other.close();
  });

  test('with the keyboard and a screen reader: past all lines to writing, or from line to line', async ({ page, request, isMobile }) => {
    test.skip(isMobile, 'no keyboard to walk with'); for (let i = 0; i < 14; i++) await shown(request, `${i + 1}번째 사람이 쓴 한 줄`, i ? {} : { mind: '제안' });
    await open(page); await page.keyboard.press('Tab'); await expect(link(page, '글을 건너뛰고 한 줄 쓰기로 가기')).toBeFocused(); await expect(link(page, '글을 건너뛰고 한 줄 쓰기로 가기')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Enter'); await expect(link(page, /^한 줄 쓰기$/)).toBeFocused();
    await button(page, `${TITLES[SLOTS[0][0]]} 그림으로 가기`).press('Enter'); const first = notes(page).filter({ hasText: /^1번째 사람/ }); await expect(first).toHaveCount(1); await page.keyboard.press('Tab'); expect(await notes(page).count()).toBeGreaterThan(1);
    await expect(notes(page).getByRole('button').and(page.locator(':focus'))).toHaveCount(1); await first.getByRole('button').press('Enter'); await expect(dialog(page)).toHaveAccessibleDescription('제안: 1번째 사람이 쓴 한 줄'); await expect(dialog(page)).toHaveAccessibleName('벽에 붙은 한 줄');
    await page.keyboard.press('Escape'); await expect(first.getByRole('button')).toBeFocused();
  });

  test('lines that arrive at the same moment get places of their own, and a place that is given back is used again', async ({ request }) => {
    const all = await Promise.all(Array.from({ length: 40 }, (_, i) => write(request, `${i + 1}번째로 같이 온 글`))), at = (l: { screen?: number; slot?: number }) => [l.screen, l.slot];
    expect(all.map(l => l.slot).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 40 }, (_, i) => i)); expect(new Set(all.map(l => l.screen))).toEqual(new Set([1]));
    // one line, sent several times at once, takes one place
    const key = randomUUID(), same = await Promise.all([1, 2, 3, 4].map(async () => (await send(request, { text: '같은 글', key })).json())); expect(new Set(same.map(l => String(at(l))))).toEqual(new Set(['1,40'])); expect((await write(request, '그다음 글')).slot).toBe(41);

    await signIn(request); const one = async (l: { id: string }) => (await request.get(`/api/lines/${l.id}`)).json(), on = (slot: number) => all.find(l => l.slot === slot)!;
    const a = on(3), b = on(7), hidden = async (l: { id: string }) => { await decide(request, l.id, 'hidden'); }; await decide(request, a.id, 'shown'); expect(at(await one(a))).toEqual([1, 3]);
    // hidden and shown again it is where it was, as long as nobody else has come
    await hidden(a); expect(await (await request.get('/api/admin/lines?status=hidden')).json()).not.toMatchObject({ lines: [{ slot: 3 }] }); await decide(request, a.id, 'shown'); expect(at(await one(a))).toEqual([1, 3]);
    await hidden(a); await hidden(b); const [c, d] = await Promise.all([write(request, '빈자리에 온 글'), write(request, '빈자리에 또 온 글')]); expect([c.slot, d.slot].sort()).toEqual([3, 7]);
    await decide(request, a.id, 'shown'); expect(at(await one(a))).toEqual([1, 42]);
    // taken back by its writer
    const gone = on(12); expect((await request.delete(`/api/lines/${gone.id}`, { headers: { 'X-Line-Key': gone.key } })).status()).toBe(204); expect((await write(request, '지운 자리에 온 글')).slot).toBe(12);
    // both at once: approved again, and new
    await hidden(a); const [, e] = await Promise.all([decide(request, a.id, 'shown'), write(request, '같은 때 온 글')]); expect(new Set([e.slot, (await one(a)).slot])).toEqual(new Set([42, 43]));
  });

  test('a folding screen is full when everybody can read a line on every place; lines that wait keep their places and change nothing for others', async ({ page, request, browser, baseURL, isMobile }) => {
    test.skip(isMobile, 'nothing here depends on the window'); test.setTimeout(240_000);
    const many = async (n: number, work: (i: number) => Promise<unknown>) => { for (let i = 0; i < n; i += 40) await Promise.all(Array.from({ length: Math.min(40, n - i) }, (_, k) => work(i + k))); };
    const state = async () => { const { lines, filling, screens, full } = await (await request.get('/api/state')).json(); return { lines, filling, screens, full }; }, about = (words: string) => page.getByText(words, { exact: true });
    /** what hangs on the picture of this place, on the screen that is open */
    const hangs = async (p: Page, slot: number, texts: string[]) => { await button(p, `${TITLES[SLOTS[slot][0]]} 그림으로 가기`).press('Enter'); await expect(notes(p)).toHaveText(texts); };
    const first = await shown(request, '첫 번째 병풍의 첫 글'), rest: { id: string }[] = []; await many(SLOTS.length - 1, async i => { rest.push(await write(request, `${i + 2}번째 글`)); });
    expect(await state()).toEqual({ lines: 1, filling: 1, screens: [1], full: [] });

    // every place is given out, so the next lines hang on the second screen: whoever wrote one is led there, and nobody else
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/write/'); await page.getByRole('textbox', { name: /바꾸고 싶은 점/ }).fill('두 번째 병풍에서 기다려요'); await button(page, '붙이기').click(); await link(page, '그림에서 내 한 줄 보기').click();
    await expect(page).toHaveURL(/\/wall\/\?screen=2#/); await ready(page); await expect(about('2번째 병풍')).toBeVisible(); await expect(flag(page)).toHaveText('내 한 줄, 확인 중'); await expect(link(page, '지난 병풍')).toBeVisible(); const own = page.url();
    const other = await browser.newContext({ baseURL }), reader = await other.newPage();
    for (const path of ['/wall/', '/wall/?screen=2']) { await open(reader, path); await expect(reader.locator('#count')).toHaveText('모두의 한 줄 1개가 붙어 있어요'); await expect(reader.locator('#screens')).toBeHidden(); await hangs(reader, 0, ['첫 번째 병풍의 첫 글']); }
    await reader.goto('/village/#gate'); await reader.locator('#village:not([aria-busy])').waitFor(); await expect(reader.getByText('바로 한 줄 쓰기')).toBeVisible(); await expect(reader.getByText('다 채운 병풍 보기')).toHaveCount(0);

    // something to read on both: the first one is still being filled, and each leads to the other
    const next = await shown(request, '두 번째 병풍의 글'); expect(next).toMatchObject({ screen: 2, slot: 1 }); expect(await state()).toEqual({ lines: 2, filling: 1, screens: [1, 2], full: [] });
    await open(reader); await expect(reader.locator('#screens')).toHaveText('1번째 병풍다음 병풍'); await hangs(reader, 0, ['첫 번째 병풍의 첫 글']); await link(reader, '다음 병풍').click(); await expect(reader).toHaveURL('/wall/?screen=2'); await ready(reader); await expect(reader.locator('#screens')).toHaveText('지난 병풍2번째 병풍'); await hangs(reader, 1, ['두 번째 병풍의 글']);
    await open(reader, `/wall/#${next.id}`); await expect(reader.locator('#screens')).toContainText('2번째 병풍'); await expect(flag(reader)).toBeInViewport({ ratio: 1 });          // an address without a number finds its screen

    // all approved: full, and the second one is the one to come to
    await many(rest.length, i => decide(request, rest[i].id, 'shown')); expect(await state()).toEqual({ lines: SLOTS.length + 1, filling: 2, screens: [1, 2], full: [1] });
    await open(reader); await expect(reader.locator('#screens')).toHaveText('지난 병풍2번째 병풍'); await link(reader, '지난 병풍').click(); await expect(reader).toHaveURL('/wall/?screen=1'); await ready(reader); await expect(reader.locator('#screens')).toHaveText('1번째 병풍다음 병풍');
    await reader.goto('/village/#gate'); await link(reader, '다 채운 병풍 보기').click(); await expect(reader).toHaveURL('/wall/?screen=1');

    // a place on the first one is given back: that one is being filled again, and the next line goes there
    await decide(request, first.id, 'hidden'); expect(await state()).toEqual({ lines: SLOTS.length, filling: 1, screens: [1, 2], full: [] }); expect(await write(request, '빈자리로')).toMatchObject({ screen: 1, slot: 0 });
    await open(reader); await expect(reader.locator('#screens')).toHaveText('1번째 병풍다음 병풍'); await open(page, own); await expect(flag(page)).toHaveText('내 한 줄, 확인 중');
    for (const [n, status] of [['1', 200], ['2', 200], ['3', 404], ['0', 404], ['x', 404]]) expect((await request.get(`/api/screens/${n}`)).status(), String(n)).toBe(status);
    await other.close();
  });
});

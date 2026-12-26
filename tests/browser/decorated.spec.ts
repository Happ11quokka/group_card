// Decorated papers and red threads on the public wall: from the easy page to the desk, up to the place the server gives, and what others see of it.
import SLOTS from '../../src/data/slots.json' with { type: 'json' };
import { decide, send, shown, signIn, write } from './lines';
import { colorGap, readPng, settledShot, shrink, type Box, type Picture } from './pixels';
import { expect, test, type Page } from './test';

test.use({ ownServer: {} });
const DOG = 'tests/browser/photos/dog-lying-with-place.jpg', TITLES = ['새해 해돋이', '까치와 호랑이', '붉은 양', '복주머니', '방패연', '매화와 달항아리'];
const button = (page: Page, name: string | RegExp, exact = false) => page.getByRole('button', { name, exact }), link = (page: Page, name: string | RegExp) => page.getByRole('link', { name });
const desk = (page: Page) => page.getByRole('dialog', { name: /^(한 줄 남기기|이어 쓰기)$/ }), hand = (page: Page) => page.getByRole('dialog', { name: /한 줄$/ }), words = (page: Page) => page.getByRole('textbox', { name: '한 줄 쓰기' });
const notes = (page: Page) => page.getByRole('list', { name: /그림에 붙은 한 줄/ }).getByRole('listitem'), flag = (page: Page) => page.locator('.flag.here'), alert = (page: Page) => page.locator('#notice-text'), lamp = (page: Page) => page.getByRole('group', { name: '빛나는 주제' });
const ready = (page: Page) => page.locator('#app[data-panels=ready][data-lines=ready]').waitFor(), still = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' });
const easy = (page: Page) => page.getByRole('textbox', { name: /바꾸고 싶은 점/ });
/** From the easy page to the desk, with these words. */
async function decorate(page: Page, text: string) { await page.goto('/write/'); await easy(page).fill(text); await link(page, '종이와 스티커로 꾸미기').click(); await expect(page).toHaveURL(/\/wall\/#desk$/); await expect(desk(page)).toBeVisible(); await expect(words(page)).toHaveValue(text); }
/** Takes the paper somebody came for. */
async function take(page: Page) { const b = (await flag(page).boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await expect(hand(page)).toBeVisible(); }
async function visit(page: Page, line: { id: string }) { await still(page); await page.goto('about:blank'); await page.goto(`/wall/#${line.id}`); await ready(page); await expect(flag(page)).toBeVisible(); }
const whole = async (page: Page) => { await page.locator('#whole').evaluate(b => (b as HTMLElement).click()); await expect(page.locator('#status')).toContainText('여섯 그림이 모두 보여요'); };
const idOf = (page: Page) => new URL(page.url()).hash.slice(1);
/** Counts the places at which a paper is seen on its way to the wall. */
const watch = (page: Page) => page.evaluate(() => {
  const seen = new Set<string>(); (window as unknown as { seen: Set<string> }).seen = seen;
  const look = () => { const h = document.querySelector<HTMLElement>('.held.leaving'); if (h) seen.add(h.style.transform); requestAnimationFrame(look); }; look();
});
const places = (page: Page) => page.evaluate(() => (window as unknown as { seen: Set<string> }).seen.size);
const inner = ({ x, y, width, height }: Box): Box => ({ x: x + width * 0.12, y: y + height * 0.12, width: width * 0.76, height: height * 0.76 });
/** Pixels that are another colour in one of two pictures of the same view. */
function differs(a: Picture, b: Picture) { let n = 0; for (let i = 0; i < a.rgb.length; i += 3) if (Math.abs(a.rgb[i] - b.rgb[i]) + Math.abs(a.rgb[i + 1] - b.rgb[i + 1]) + Math.abs(a.rgb[i + 2] - b.rgb[i + 2]) > 0.35) n++; return n; }
/** Pixels of red thread. */
function red({ width, height, rgb }: Picture) { let n = 0; for (let i = 0; i < width * height; i++) { const [r, g, b] = rgb.subarray(i * 3); if (r > 0.42 && g < 0.27 && b < 0.27 && r - g > 0.28) n++; } return n; }

for (const moves of [true, false]) test(moves ? 'a decorated paper flies to the place the server has given it, and everybody sees the decoration once it is approved' : 'without movement it hangs there at once', async ({ page, browser, baseURL, request }) => {
  if (!moves) await still(page); const text = '등본은 이제 휴대폰으로 받고 싶어요'; await decorate(page, text);
  for (const w of ['누구나 볼 수 있어요.', '이름과 연락처는 적지 마세요.']) await expect(desk(page).getByText(w)).toBeInViewport(); await expect(link(page, /^무엇을 저장하나요/)).toHaveAttribute('href', '/privacy/');
  // no roll and no photo of its own here, and nobody is asked for a mood
  await expect(page.getByText('두루마리')).toHaveCount(0); await expect(page.locator('[data-form]:not(.desk)')).toHaveText([/메모지/, /엽서/]);
  await button(page, '파랑').click(); await button(page, '꾸미기', true).click(); await button(page, '호랑이', true).click(); await button(page, '복주머니', true).click();
  await page.locator('.cloth').click({ position: { x: 4, y: 40 } }); const lies = (await page.locator('#own-paper').boundingBox())!, before = readPng(await page.screenshot({ scale: 'css' }));
  await ready(page); await watch(page); await button(page, '붙이기').click();
  await expect(alert(page)).toHaveText('붙였어요. 확인하고 나면 모두에게 보여요.'); await expect(desk(page)).toBeHidden(); await expect(page.locator('.held')).toHaveCount(0);
  if (moves) expect(await places(page)).toBeGreaterThan(12); else expect(await places(page)).toBeLessThan(3);
  await expect(flag(page)).toHaveText('내 한 줄, 확인 중'); await expect(flag(page)).toBeInViewport({ ratio: 1 }); await expect(page).toHaveURL(/\/wall\/\?screen=1#[\w-]{12}$/);
  await expect(notes(page).filter({ hasText: text })).toHaveCount(1); const id = idOf(page);

  await signIn(request); expect((await (await request.get('/api/admin/lines')).json()).lines).toMatchObject([{ id, text, paper: 'blue', form: 'memo', slot: 0, stickers: [{ kind: 'tiger' }, { kind: 'pouch' }] }]); await decide(request, id, 'shown');
  const other = await browser.newContext({ baseURL, viewport: page.viewportSize() }), reader = await other.newPage(); await visit(reader, { id });
  // on the wall there are only the words; in the hand it is what lay on the desk
  await expect(notes(reader).filter({ hasText: text })).not.toHaveAttribute('data-sticker'); await take(reader); await expect(hand(reader)).toHaveAccessibleDescription(`${text}. 꾸민 것: 호랑이, 복주머니`);
  await expect.poll(async () => { const b = (await reader.locator('.held').boundingBox())!; return colorGap(shrink(before, inner(lies), 8, 8), shrink(readPng(await reader.screenshot({ scale: 'css' })), inner(b), 8, 8)); }).toBeLessThan(0.09);
  // the easy page starts with an empty sheet again
  await page.goto('/write/'); await expect(easy(page)).toHaveValue(''); await expect(page.getByRole('list', { name: '내가 쓴 한 줄' })).toContainText(text); await other.close();
});

test('the beginning of a long postcard stands on the wall, all of it in the hand', async ({ page, request }) => {
  const long = '새해에는 이사하고 나서 동사무소와 은행과 학교에 같은 서류를 따로 내지 않고 한 곳에만 말하면 모두 함께 바뀌었으면 좋겠어요 그러면 휴가를 내지 않아도 돼요'; await still(page);
  await decorate(page, long); await expect(page.getByText(/자 넘었어요/).first()).toBeVisible(); await button(page, '붙이기').click(); await expect(page.locator('#desk-notice')).toContainText('40자까지');
  await button(page, /^엽서/).click(); await button(page, '붙이기').click(); await expect(flag(page)).toBeVisible(); const id = idOf(page); await signIn(request); await decide(request, id, 'shown');
  // as large letters as on a full memo: only so many of them are drawn on the sheet
  await visit(page, { id }); const size = await notes(page).filter({ hasText: long }).evaluate(li => parseFloat((li as HTMLElement).style.fontSize)); expect(size).toBeGreaterThan(14 / 185 * 100);
  await take(page); await expect(hand(page)).toHaveAccessibleDescription(long); const b = (await page.locator('.held').boundingBox())!; expect(b.width / b.height).toBeCloseTo(1.5, 1);
});

test('going on from the line of somebody else: a red thread ties both, and goes when the first one does', async ({ page, request }) => {
  const front = await shown(request, '주차하고 나니 상담이 끝나 있었어요', { paper: 'blue' }); await visit(page, front); const bare = red(await settledShot(page));
  await take(page); await button(page, '이어 쓰기').click(); await expect(desk(page)).toHaveAccessibleName('이어 쓰기'); await expect(page.locator('#answering')).toContainText('주차하고 나니');
  // a reload loses neither the words nor the thread
  await words(page).fill('저는 주차 자리 찾다가 해넘이까지 봤어요'); await page.reload(); await expect(page.locator('#answering')).toContainText('주차하고 나니'); await expect(words(page)).toHaveValue('저는 주차 자리 찾다가 해넘이까지 봤어요');
  await button(page, '붙이기').click(); await expect(alert(page)).toContainText('붙였어요'); const id = idOf(page);
  await expect(notes(page).filter({ hasText: '해넘이' }).getByRole('button')).toHaveAccessibleDescription('내가 쓴 글. 지금은 확인 중이에요. ‘주차하고 나니 상담이 끝나 있었어요’에 이어 쓴 글');
  await take(page); await expect(button(page, '이어 쓰기')).toHaveCount(0);                                   // nobody can go on from what nobody sees
  await button(page, /^앞글로 가기: 주차하고/).click(); await expect(hand(page)).toHaveAccessibleDescription(front.text); await expect(button(page, /^이어 쓴 글로 가기: 저는 주차/)).toBeVisible(); await page.keyboard.press('Escape');

  // for others it is there once it is approved
  await visit(page, front); await page.evaluate(() => localStorage.clear()); await visit(page, front); expect(Math.abs(red(await settledShot(page)) - bare)).toBeLessThan(40);
  await decide(request, id, 'shown'); await visit(page, front); expect(red(await settledShot(page))).toBeGreaterThan(bare + 120);
  await expect(notes(page).filter({ hasText: front.text }).getByRole('button')).toHaveAccessibleDescription('‘저는 주차 자리 찾다가 해넘이까지 봤어요’ 글이 이어져요');

  // the first one is hidden: only the thread goes
  await visit(page, { id }); const tied = red(await settledShot(page)); await decide(request, front.id, 'hidden'); await visit(page, { id }); expect(red(await settledShot(page))).toBeLessThan(tied - 60); await take(page); await expect(button(page, /앞글로 가기/)).toHaveCount(0); await expect(hand(page)).toHaveAccessibleDescription('저는 주차 자리 찾다가 해넘이까지 봤어요');
  // shown again it is back, taken back by its writer it is gone for good
  await decide(request, front.id, 'shown'); await visit(page, { id }); await take(page); await expect(button(page, /^앞글로 가기/)).toBeVisible();
  expect((await request.delete(`/api/lines/${front.id}`, { headers: { 'X-Line-Key': front.key } })).status()).toBe(204); await visit(page, { id }); await take(page); await expect(button(page, /앞글로 가기/)).toHaveCount(0); expect(await (await request.get(`/api/lines/${id}`)).json()).not.toHaveProperty('replyTo');
});

test('a reported line falls out of the hand and takes its thread along', async ({ page, request }) => {
  const front = await shown(request, '앞에 있던 글이에요'), answer = await shown(request, '뒤에 이어 쓴 글이에요', { replyTo: front.id }); await visit(page, front); await take(page); await expect(button(page, '나도요')).toBeFocused();
  await button(page, '신고').click(); await button(page, '광고').click(); await expect(alert(page)).toContainText('신고했어요'); await expect(hand(page)).toBeHidden(); await expect(notes(page).filter({ hasText: front.text })).toHaveCount(0);
  await visit(page, answer); await expect(notes(page).filter({ hasText: answer.text }).getByRole('button')).toHaveAccessibleDescription(''); await take(page); await expect(button(page, /앞글로/)).toHaveCount(0);
});

test('photos stay on the device: said before, never sent, not there for others, and gone with the line', async ({ page, browser, baseURL, request, server }) => {
  test.setTimeout(120_000); await still(page); const sent: string[] = [], home = new URL(baseURL!).origin; page.on('request', r => { if (r.method() !== 'GET' || !r.url().startsWith(home) && !/^(blob|data):/.test(r.url())) sent.push(`${r.method()} ${r.url().replace(home, '')} ${r.postData() ?? ''}`); });
  await decorate(page, '산책 신청도 한 번에 하고 싶어요'); await button(page, '꾸미기', true).click(); await button(page, '편지 문 까치').click(); await button(page, '사진', true).click(); await expect(page.getByText('사진은 나에게만 보여요.')).toBeVisible(); await expect(page.locator('#photo-only')).toBeEmpty();
  await page.locator('#photo-file').setInputFiles(DOG); await expect(page.locator('#photo-only')).toHaveText('사진은 이 기기에만 남아요. 다른 사람에게는 보이지 않아요.'); await expect(page.locator('#photo-only')).toBeInViewport({ ratio: 1 }); await button(page, '원본 그대로').click();
  await button(page, '붙이기').click(); await expect(alert(page)).toHaveText('붙였어요. 확인하고 나면 모두에게 보여요. 사진은 이 기기에서만 보여요.'); const id = idOf(page);
  expect(sent).toHaveLength(1); const body = JSON.parse(sent[0].slice(sent[0].indexOf('{'))); expect(body.stickers).toMatchObject([{ kind: 'magpie' }]); expect(sent[0].length).toBeLessThan(500); expect(await server.everything()).not.toContain('photo:');
  // after a reload the writer still has it, and is told
  await visit(page, { id }); await take(page); await expect(hand(page)).toHaveAccessibleDescription(/꾸민 것: 편지 문 까치, 내 사진/); await expect(hand(page).getByText('확인 중이에요. 확인하고 나면 모두에게 보여요. 사진은 이 기기에서만 보여요.')).toBeVisible();
  await signIn(request); await decide(request, id, 'shown'); const other = await browser.newContext({ baseURL }), reader = await other.newPage(); await visit(reader, { id }); await take(reader); await expect(hand(reader)).toHaveAccessibleDescription('산책 신청도 한 번에 하고 싶어요. 꾸민 것: 편지 문 까치'); await other.close();
  const kept = () => page.evaluate(() => new Promise<number>((ok, no) => { const r = indexedDB.open('saehae-public', 1); r.onerror = no; r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => { const all = r.result.transaction('photos').objectStore('photos').count(); all.onsuccess = () => { r.result.close(); ok(all.result); }; }; }));
  expect(await kept()).toBe(1); await page.goto('/write/'); await button(page, '지우기').click(); await button(page, '네, 지울게요').click(); await expect(page.getByText('지웠어요.')).toBeVisible(); await expect.poll(kept).toBe(0); expect(await page.evaluate(() => localStorage.getItem('saehae-public:photos'))).toBeNull();
  // the demo's own drawer has never been touched
  expect((await page.evaluate(async () => (await indexedDB.databases()).map(d => d.name)))).toEqual(['saehae-public']);
});

test('the server takes no sticker that the desk cannot make', async ({ request }) => {
  const good = { kind: 'tiger', x: 0.5, y: 0.5, size: 0.3, rot: 0 }, status = async (stickers: unknown, more = {}) => (await send(request, { text: `한 줄 ${Math.random()}`, stickers, ...more })).status();
  expect(await status(Array(12).fill(good))).toBe(201); expect(await status([{ ...good, kind: 'emoji:😊' }])).toBe(201);
  for (const bad of [Array(13).fill(good), 'tiger', [null], [{ ...good, kind: 'dragon' }], [{ ...good, kind: 'emoji:💩' }], [{ ...good, kind: 'photo:abc' }], [{ ...good, kind: ['tiger'] }], [{ ...good, x: 1.2 }], [{ ...good, y: -0.2 }], [{ ...good, y: '0.5' }], [{ ...good, size: 0.01 }], [{ ...good, size: 1 }], [{ ...good, rot: 50 }], [{ ...good, rot: null }]]) expect(await status(bad), JSON.stringify(bad).slice(0, 90)).toBe(400);
  expect(await status([{ ...good, size: 0.55 }], { form: 'postcard' })).toBe(400);
  // nothing else that comes along is kept
  const line = await (await send(request, { text: '덧붙인 것은 버려요', stickers: [{ ...good, note: '홍길동' }] })).json(); expect(line.stickers).toEqual([good]);
});

test('a topic lights the real lines about it, and nothing else', async ({ page, request }) => {
  const first = await shown(request, '주차장이 늘 모자라요 #주차'); await shown(request, '저도 #주차가 힘들어요'); await shown(request, '#주차장 안내가 없어요'); await shown(request, '등본을 두 번 떼었어요');
  await visit(page, first); await take(page); await button(page, '#주차 이야기 모아 보기').click(); await expect(lamp(page)).toContainText('#주차 이야기가 빛나고 있어요'); await expect(page.locator('#notes li[data-lit]')).toHaveText([first.text]);
  await expect(page.locator('#say')).toContainText(`${TITLES[SLOTS[0][0]]}, ${TITLES[SLOTS[1][0]]} 그림에 있어요.`);
  await button(page, '하나씩 읽기').click(); await expect(page.locator('#say')).toContainText('저도 #주차가 힘들어요'); await expect(page.locator('#notes li[data-lit]')).toHaveText(['저도 #주차가 힘들어요']);
  await button(page, '하나씩 읽기').click(); await expect(page.locator('#say')).toContainText(first.text); await button(page, '원래대로').click(); await expect(lamp(page)).toBeHidden(); await expect(page.locator('#notes li[data-lit]')).toHaveCount(0); await expect(link(page, /^한 줄 쓰기$/)).toBeVisible();
});

test('coming closer leads to lines, also from a picture that has none', async ({ page, request }) => {
  await shown(request, '하나뿐인 글이에요'); await still(page); await page.goto('/wall/'); await ready(page); const here = SLOTS[0][0], text = notes(page).filter({ hasText: '하나뿐인 글이에요' });
  for (const i of TITLES.keys()) {
    await whole(page); await button(page, `${TITLES[i]} 그림으로 가기`).press('Enter'); await button(page, '가까이 보기').click();
    await expect(text.getByRole('button')).toBeInViewport({ ratio: 0.99 }); if (i !== here) await expect(page.locator('#say')).toHaveText(`${TITLES[i]} 그림에는 아직 글이 없어요. 글이 있는 ${TITLES[here]} 그림으로 가요.`); await button(page, '그림 보기').click();
  }
  await whole(page); await button(page, '가까이 보기').click(); await expect(text.getByRole('button')).toBeInViewport({ ratio: 0.99 });
  // of several on one picture the newest
  const many = await Promise.all(Array.from({ length: 13 }, (_, i) => write(request, `${i + 2}번째 글`))); await signIn(request); for (const l of many) await decide(request, l.id, 'shown');
  const newest = many.filter(l => SLOTS[l.slot!][0] === here).sort((a, b) => b.at - a.at)[0]; await page.reload(); await ready(page); await button(page, `${TITLES[here]} 그림으로 가기`).press('Enter'); await button(page, '가까이 보기').click(); await expect(notes(page).filter({ hasText: newest.text }).getByRole('button')).toBeInViewport({ ratio: 0.99 });
});

test('words go back and forth between the easy page and the desk, and nothing is lost when it goes wrong', async ({ page, request, server }) => {
  await still(page); await decorate(page, '처음 쓴 말'); await button(page, '하양').click(); await button(page, '꾸미기', true).click(); await button(page, '청사초롱').click(); await words(page).fill('책상에서 고친 말'); await button(page, '닫기').click(); await expect(desk(page)).toBeHidden(); await expect(page).toHaveURL(/\/wall\/$/);
  await page.goto('/write/'); await expect(easy(page)).toHaveValue('책상에서 고친 말'); await easy(page).fill('전화 010-1234-5678'); await link(page, '종이와 스티커로 꾸미기').click(); await expect(words(page)).toHaveValue('전화 010-1234-5678'); await expect(button(page, '하양')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('.piece')).toHaveCount(1);
  await button(page, '붙이기').click(); await expect(page.locator('#desk-notice')).toContainText('전화번호처럼 보여요'); await expect(page.locator('#line-marks mark')).toHaveText('010-1234-5678');
  await words(page).fill('답이 사라져도 하나뿐인 글'); let lost = 0; await page.route('**/api/lines', async r => { if (r.request().method() !== 'POST' || lost++) return r.continue(); await r.fetch(); await r.abort(); });
  await button(page, '붙이기').click(); await expect(page.locator('#desk-notice')).toContainText('서버와 연결하지 못했어요'); await expect(words(page)).toHaveValue('답이 사라져도 하나뿐인 글');
  await button(page, '다시 시도').dblclick(); await expect(alert(page)).toContainText('붙였어요'); await signIn(request); expect((await (await request.get('/api/admin/lines')).json()).waiting).toBe(1);

  // the answer is lost, and the page is opened anew: it is up already, and the desk is empty
  lost = 0; await decorate(page, '이번에도 답이 사라져요'); await button(page, '붙이기').click(); await expect(page.locator('#desk-notice')).toContainText('서버와 연결하지 못했어요'); await page.reload(); await ready(page);
  await expect(alert(page)).toContainText('앞에서 보낸 글도 잘 붙어 있어요'); await expect(desk(page)).toBeHidden(); expect((await (await request.get('/api/admin/lines')).json()).waiting).toBe(2);

  // it ends while somebody is writing, and then nobody is led to the desk any more
  const front = await shown(request, '이어 쓸 수 있는 글'); await decorate(page, '너무 늦은 글'); await server.restart({ OPEN_UNTIL: '2020-01-01T00:00:00+09:00' }); await button(page, '붙이기').click(); await expect(page.locator('#desk-notice')).toContainText('글 받는 기간이 끝났어요'); await expect(words(page)).toHaveValue('너무 늦은 글');
  await page.reload(); await expect(alert(page)).toContainText('글 받는 기간이 끝났어요'); await expect(desk(page)).toBeHidden(); await visit(page, front); await take(page); await expect(button(page, '제자리로')).toBeVisible(); await expect(button(page, '이어 쓰기')).toHaveCount(0);
  await page.goto('/write/'); await expect(link(page, '종이와 스티커로 꾸미기')).toBeHidden();
});

test('an answer to a line on another folding screen has a way there instead of a thread', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'nothing here depends on the window'); test.setTimeout(180_000); const front = await shown(request, '첫 병풍의 글');
  for (let n = 1; n < SLOTS.length; n += 40) await Promise.all(Array.from({ length: Math.min(40, SLOTS.length - n) }, (_, i) => write(request, `${n + i + 1}번째 글`)));
  // written on the first screen, it goes to the second one, which is opened for it
  await visit(page, front); await take(page); await button(page, '이어 쓰기').click(); await words(page).fill('둘째 병풍에 붙는 글'); await button(page, '붙이기').click(); await expect(alert(page)).toContainText('붙였어요'); await expect(page).toHaveURL(/screen=2#/); await expect(page.getByText('2번째 병풍')).toBeVisible(); await expect(flag(page)).toBeInViewport({ ratio: 1 });
  await take(page); await link(page, '앞글로 가기: 첫 병풍의 글').click(); await expect(page).toHaveURL(`/wall/?screen=1#${front.id}`); await ready(page); await expect(flag(page)).toBeVisible();
});

test('with the keyboard alone from the easy page to the wall', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no keyboard to walk with'); await still(page); await page.goto('/write/');
  const reach = async (name: RegExp) => { for (let i = 0; i < 45; i++) { if (await page.evaluate(n => new RegExp(n).test((document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim()), name.source)) return; await page.keyboard.press('Tab'); } throw new Error(`Tab does not reach ${name}`); };
  await easy(page).focus(); await page.keyboard.insertText('줄을 서지 않는 새해'); await reach(/^종이와 스티커로 꾸미기$/); await page.keyboard.press('Enter'); await expect(words(page)).toBeFocused(); await ready(page);
  await reach(/^도장$/); await page.keyboard.press('Enter'); await reach(/^바람/); await page.keyboard.press('Enter'); await expect(button(page, '바람 도장. 바꾸기')).toBeVisible(); await reach(/^꾸미기$/); await page.keyboard.press('Enter'); await reach(/^떡국$/); await page.keyboard.press('Enter');
  await reach(/^붙이기$/); await page.keyboard.press('Enter'); await expect(alert(page)).toContainText('붙였어요'); await expect(page.getByRole('group', { name: /^종이 벽/ })).toBeFocused();
  await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await expect(hand(page)).toHaveAccessibleDescription('바람: 줄을 서지 않는 새해. 꾸민 것: 떡국'); await page.keyboard.press('Escape'); await expect(hand(page)).toBeHidden();
  // the mood can be taken off again, nobody needs one
  await page.goto('/wall/#desk'); await reach(/^도장$/); await page.keyboard.press('Enter'); await reach(/^바람/); await page.keyboard.press('Enter'); await expect(button(page, '바람 도장. 바꾸기')).toBeVisible(); await button(page, '도장', true).first().press('Enter'); await page.locator('[data-mind=바람]').press('Enter'); await expect(button(page, '도장 찍을 자리. 안 찍어도 돼요. 고르기')).toBeVisible();
});

test('desk, hand and light fit on small windows and with letters twice as large', async ({ page, request, isMobile }) => {
  test.skip(isMobile, 'goes through the sizes by itself'); test.setTimeout(150_000); const front = await shown(request, '주차하고 나니 상담이 끝나 있었어요 #주차'); await shown(request, '저도 그랬어요 #주차', { replyTo: front.id }); await visit(page, front);
  const check = async (what: string, inside: string, scrolls: boolean) => {
    const found = await page.evaluate(([inside, scrolls]) => {
      const all = [...document.querySelectorAll<HTMLElement>(`:is(${inside}) :is(button, a, p)`)].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.textContent !== '' && !e.closest('.visually-hidden, .follow, .paper-foot, .answering, .pieces')).map(e => ({ e, r: e.getBoundingClientRect(), name: `${e.className || e.id} ${e.textContent!.trim().slice(0, 12)}` }));
      return all.flatMap(({ e, r, name }) => [r.left < -1 || r.right > innerWidth + 1 ? `${name} sticks out` : '', !scrolls && (r.top < -1 || r.bottom > innerHeight + 1) ? `${name} is outside` : '', e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.matches('.seal, .pad') && getComputedStyle(e).display !== 'inline' ? `${name} is cut off` : '', e.matches('button') && (r.height < 43.5 || r.width < 43.5) ? `${name} is small` : ''].filter(Boolean));
    }, [inside, scrolls] as const); expect.soft(found, what).toEqual([]);
  };
  for (const [width, height] of [[280, 640], [390, 844], [844, 390], [1440, 900]]) for (const letters of ['100%', '200%']) {
    if (letters === '200%' && height < 640) continue; const what = `${width} x ${height}, letters ${letters}`;
    await page.setViewportSize({ width, height }); await page.evaluate(size => { document.documentElement.style.fontSize = size; dispatchEvent(new Event('resize')); }, letters); await page.waitForTimeout(100);
    await notes(page).filter({ hasText: front.text }).getByRole('button').evaluate(b => (b as HTMLElement).click()); await expect(hand(page)).toBeVisible(); await check(`${what}, hand`, '.hand-row, .hand-note', letters === '200%');
    await button(page, '이어 쓰기').evaluate(b => (b as HTMLElement).click()); await expect(desk(page)).toBeVisible(); await check(`${what}, desk`, '.desk', true);
    if (letters === '100%') await expect.soft(button(page, '붙이기'), what).toBeInViewport({ ratio: 1 }); else { await button(page, '붙이기').scrollIntoViewIfNeeded(); await expect.soft(button(page, '붙이기'), what).toBeInViewport({ ratio: 1 }); }
    await button(page, '닫기').evaluate(b => (b as HTMLElement).click()); await notes(page).filter({ hasText: front.text }).getByRole('button').evaluate(b => (b as HTMLElement).click()); await page.locator('.tag').evaluate(b => (b as HTMLElement).click()); await expect(lamp(page)).toBeVisible(); await check(`${what}, light`, '.lamp', false); await button(page, '원래대로').evaluate(b => (b as HTMLElement).click());
  }
});

test('a decorated line leads on to where the government takes proposals and to the list of all own lines', async ({ page, context, baseURL, request }) => {
  await context.route(url => url.origin !== new URL(baseURL!).origin, r => r.fulfill({ contentType: 'text/html', body: '<h1>somewhere else</h1>' })); await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
  const PROPOSE = '정부에 정식으로 제안하기', slip = page.getByRole('dialog', { name: PROPOSE }), text = '같은 서류를 두 번 내지 않게'; await still(page); await decorate(page, text); await button(page, '붙이기').click(); await expect(alert(page)).toContainText('붙였어요');
  const handIn = async () => {
    await expect(slip).toContainText(text); await expect(slip).toContainText('여기 쓴 글은 자동으로 접수되지 않아요.'); await page.evaluate(() => navigator.clipboard.writeText('something else'));
    const [opened] = await Promise.all([context.waitForEvent('page'), button(page, PROPOSE).last().click()]); await expect(opened).toHaveURL(/^https:\/\/www\.modu\.go\.kr\//); await opened.close(); expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text); await expect(slip.getByRole('status')).toContainText('글을 복사했어요');
  };
  await button(page, PROPOSE).click(); await handIn(); await slip.getByRole('button', { name: '닫기' }).click(); await expect(slip).toBeHidden();
  // the same with the paper in the hand; Escape closes the slip and leaves the paper there
  await take(page); await hand(page).getByRole('button', { name: PROPOSE }).click(); await handIn(); await page.keyboard.press('Escape'); await expect(slip).toBeHidden(); await expect(hand(page)).toBeVisible(); await expect(hand(page).getByRole('button', { name: PROPOSE })).toBeFocused();
  await hand(page).getByRole('link', { name: /^내가 쓴 한 줄/ }).click(); await expect(page).toHaveURL('/write/#mine'); await expect(page.getByRole('heading', { name: '내가 쓴 한 줄' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('list', { name: '내가 쓴 한 줄' }).getByRole('button', { name: '지우기' }).click(); await button(page, '네, 지울게요').click(); await expect(page.getByText('지웠어요.')).toBeVisible();
  // the line of somebody else is not theirs to hand in
  await visit(page, await shown(request, '다른 사람의 글')); await take(page); await expect(hand(page).getByRole('button', { name: '신고' })).toBeVisible(); await expect(hand(page).getByRole('button', { name: PROPOSE })).toHaveCount(0);
});

test('whoever closes the desk without a word does not answer that line any more', async ({ page, request }) => {
  const front = await shown(request, '도서관이 일찍 닫아요'); await visit(page, front); await take(page); await button(page, '이어 쓰기').click(); await expect(page.locator('#answering')).toContainText('도서관이'); await button(page, '닫기').click(); await expect(desk(page)).toBeHidden();
  await decorate(page, '버스가 더 자주 오면 좋겠어요'); await expect(desk(page)).toHaveAccessibleName('한 줄 남기기'); await expect(page.locator('#answering')).toBeHidden(); await button(page, '붙이기').click(); await expect(alert(page)).toContainText('붙였어요');
  await signIn(request); expect((await (await request.get('/api/admin/lines')).json()).lines).toEqual([expect.not.objectContaining({ replyTo: expect.anything() })]);
  // nor when the page was left with the empty desk open, and words come from the easy page
  await visit(page, front); await take(page); await button(page, '이어 쓰기').click(); await expect(page.locator('#answering')).toBeVisible(); await decorate(page, '공원에 의자가 있으면 좋겠어요'); await expect(page.locator('#answering')).toBeHidden();
  // words that are written there still go on from it, also after closing
  await words(page).fill(''); await button(page, '닫기').click(); await visit(page, front); await take(page); await button(page, '이어 쓰기').click(); await words(page).fill('저도 그래요'); await button(page, '닫기').click(); await page.goto('/wall/#desk'); await page.reload(); await expect(page.locator('#answering')).toContainText('도서관이');
});

test('coming back to the desk with the button of the browser, the words are the newest ones', async ({ page }) => {
  // the browser shows the page as it was left; only the event that comes with it is played here
  const back = (unsent: object | null) => page.evaluate(kept => { if (kept) localStorage.setItem('saehae-public:unsent', JSON.stringify(kept)); else localStorage.removeItem('saehae-public:unsent'); dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }, unsent);
  await still(page); await decorate(page, '책상에 있던 말'); await ready(page); await back({ text: '쉬운 화면에서 고친 말' }); await expect(words(page)).toHaveValue('쉬운 화면에서 고친 말'); await back(null); await expect(desk(page)).toBeHidden();
});

test('a photo stays on the paper when the desk is closed and opened again', async ({ page }) => {
  await still(page); await decorate(page, '사진이 있는 글'); await button(page, '꾸미기', true).click(); await button(page, '사진', true).click(); await page.locator('#photo-file').setInputFiles(DOG); await button(page, '원본 그대로').click(); await expect(page.locator('.piece')).toHaveCount(1); await ready(page);
  await button(page, '닫기').click(); await expect(desk(page)).toBeHidden(); await page.evaluate(() => { location.hash = '#desk'; }); await expect(desk(page)).toBeVisible(); await expect(page.locator('.piece')).toHaveCount(1); await expect(page.locator('#photo-only')).toContainText('이 기기에만');
});

for (const moment of [60, 700, 1400]) test(`a window that changes its size ${moment} ms into the flight does not keep the camera from the line`, async ({ page }) => {
  const { width, height } = page.viewportSize()!; await page.goto('/write/'); await easy(page).fill('자판이 사라져도 도착하는 글'); await link(page, '종이와 스티커로 꾸미기').click(); await ready(page); await page.setViewportSize({ width, height: Math.round(height * 0.6) }); await words(page).focus();
  await button(page, '붙이기').click(); await expect(page.locator('.held.leaving')).toHaveCount(1); await page.waitForTimeout(moment); await page.setViewportSize({ width, height });
  await expect(alert(page)).toContainText('붙였어요'); await expect(flag(page)).toBeInViewport({ ratio: 1 }); await expect(page.locator('#status')).toHaveText('한 줄을 읽을 수 있는 거리예요.');
  await expect.poll(async () => { const b = (await flag(page).boundingBox())!; return Math.hypot(b.x + b.width / 2 - width / 2, b.y + b.height / 2 - height / 2); }).toBeLessThan(height * 0.12);
});

test('a phone that is turned on the way to a line still arrives there', async ({ page, request }) => {
  const line = await shown(request, '눕혀도 찾아가는 글'); await page.goto(`/wall/#${line.id}`); await ready(page); await page.waitForTimeout(3200); const { width, height } = page.viewportSize()!; await page.setViewportSize({ width: height, height: width });
  await expect.poll(async () => { const b = await flag(page).boundingBox(); return b ? Math.hypot(b.x + b.width / 2 - height / 2, b.y + b.height / 2 - width / 2) : 9999; }, { timeout: 8000 }).toBeLessThan(width * 0.15); await expect(page.locator('#status')).toHaveText('한 줄을 읽을 수 있는 거리예요.');
});

test('a phone that is turned while the light goes out comes back to where the topic was lit', async ({ page, request }) => {
  const front = await shown(request, '주차장이 늘 모자라요 #주차'); await shown(request, '저도 #주차가 힘들어요'); await visit(page, front); await take(page); await page.emulateMedia({ reducedMotion: 'no-preference' }); await button(page, '#주차 이야기 모아 보기').click();
  await button(page, '모두 보기').or(page.locator('#lamp-whole')).first().click(); await expect(page.locator('#status')).toContainText('여섯 그림이 모두 보여요', { timeout: 8000 }); await button(page, '원래대로').click(); await page.waitForTimeout(500);
  const { width, height } = page.viewportSize()!; await page.setViewportSize({ width: height, height: width }); await expect(page.locator('#status')).toHaveText('한 줄을 읽을 수 있는 거리예요.');
  await expect.poll(async () => { const b = await notes(page).filter({ hasText: front.text }).boundingBox(); return b ? Math.hypot(b.x + b.width / 2 - height / 2, b.y + b.height / 2 - width / 2) : 9999; }).toBeLessThan(width * 0.2);
});

test('emoji of every colour are written in ink', async ({ page, request }) => {
  // one after the other in the same place, and before them hardly anything
  const shot = async (text: string) => { const line = await shown(request, text); await visit(page, line); await page.evaluate(() => { document.getElementById('flags')!.style.display = 'none'; }); const picture = await settledShot(page); await decide(request, line.id, 'hidden'); return picture; };
  const bare = await shot('.'), ink = async (text: string) => differs(await shot(text), bare), red = await ink('❤️❤️❤️'), blue = await ink('💙💙💙'), green = await ink('💚💚💚');
  expect(red).toBeGreaterThan(1000); expect(blue).toBeGreaterThan(red * 0.7); expect(green).toBeGreaterThan(red * 0.7);
});

test('when the picture is lost while a paper is read, the page that takes its place is not dark', async ({ page, request }) => {
  await visit(page, await shown(request, '읽던 글')); await take(page); await page.locator('#wall').evaluate(c => (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.getByRole('heading', { name: '그림을 그리다 멈췄어요' })).toBeVisible(); for (const what of ['.hand-shade', '.held', '.hand']) await expect(page.locator(what)).toBeHidden();
});

test('among many threads the one of the line somebody looks at runs from end to end, and only few of the others', async ({ page, request }) => {
  test.setTimeout(150_000); const all: { id: string }[] = []; await write(request, '기다리는 글'); await signIn(request);
  for (let i = 0; i < 120; i++) { const { id } = await write(request, `${i}번째로 온 글이에요`, i > 9 && i % 2 ? { replyTo: all[(i * 7) % (i - 8)].id } : {}); await decide(request, id, 'shown'); all.push({ id }); }
  // the same view without any thread, with that of this line only, and with all of them
  let left = (_line: { id: string }) => true; await page.route('**/api/screens/1', async r => { const answer = await r.fetch(), body = await answer.json(); for (const l of body.lines) if (!left(l)) delete l.replyTo; await r.fulfill({ json: body }); });
  const line = all[61], look = async () => { await visit(page, line); return settledShot(page); }; left = () => false; const none = await look(); left = l => l.id === line.id; const own = await look(); left = () => true; const many = await look();
  const thread = differs(own, none); expect(thread).toBeGreaterThan(150); expect(differs(many, own)).toBeLessThan(thread * 4);
});

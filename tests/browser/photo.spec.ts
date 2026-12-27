import { expect, test, type Page } from './test';
import { colorGap, readPng, shrink } from './pixels';

// Drawn by us (a plush dog in a hanok), saved like a photo from a phone: lying on its side, with place and camera inside.
const DOG = 'tests/browser/photos/dog-lying-with-place.jpg';
const button = (page: Page, name: string | RegExp, exact = true) => page.getByRole('button', { name, exact });
const text = (page: Page) => page.getByRole('textbox', { name: '한 줄 쓰기' });
const state = (page: Page) => page.locator('#photo-state');
const file = (page: Page) => page.locator('#photo-file');
const mine = (page: Page) => page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button');
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('saehae-hanjul:lines') ?? '{"lines":[]}').lines);
/** What lies in the browser's own drawer for photos. */
const album = (page: Page) => page.evaluate(() => new Promise<{ key: string; type: string; text: string }[]>((ok, no) => {
  const r = indexedDB.open('saehae-hanjul', 1); r.onerror = no; r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => {
    const s = r.result.transaction('photos').objectStore('photos'), keys = s.getAllKeys(), all = s.getAll();
    all.onsuccess = () => { r.result.close(); ok(all.result.map((f: { type: string; bytes: ArrayBuffer }, i: number) => ({ key: String(keys.result[i]), type: f.type, text: new TextDecoder('latin1').decode(f.bytes) }))); };
  };
}));

async function desk(page: Page, form: string | RegExp = /^사진/) {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/demo/');
  await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click(); await button(page, form).click();
}
async function pin(page: Page) {
  await button(page, '붙일 자리 보기').click(); await button(page, '여기에 붙이기').click();
  await expect(page.getByText(/^붙였어요\./).first()).toBeAttached();
}
const look = async (page: Page) => { await page.waitForTimeout(80); return readPng(await page.screenshot({ scale: 'css' })); };

test('a photo becomes a sticker, stays on the device and is there again after a reload', async ({ page }) => {
  test.setTimeout(90_000);
  const asked: { method: string; url: string; body: boolean }[] = [], broken: string[] = [];
  page.context().on('request', r => asked.push({ method: r.method(), url: r.url(), body: !!r.postDataBuffer() })); page.on('websocket', w => asked.push({ method: 'WS', url: w.url(), body: true }));
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => console.error('policy', e.violatedDirective, e.blockedURI)));
  page.on('console', m => { if (m.type() === 'error') broken.push(m.text()); });
  const answer = page.waitForResponse(r => new URL(r.url()).pathname === '/demo/'); await desk(page);
  expect((await answer).headers()['content-security-policy']).toContain("connect-src 'self'");          // the policy of the public server is on
  // the notice comes first, the model only with the wish to choose a photo
  await expect(page.getByText('얼굴이나 개인정보가 없는 사진을 써 주세요. 사진은 기기 밖으로 나가지 않아요.')).toBeVisible();
  const model = () => asked.filter(r => /\.(onnx|wasm|bin)$/.test(r.url)); expect(model()).toHaveLength(0);
  await file(page).setInputFiles(DOG);
  await expect(button(page, '원본 그대로')).toBeVisible(); await text(page).fill('산책 신청도 한 번에!');        // nobody has to wait
  await expect(state(page)).toHaveText('배경을 지웠어요.', { timeout: 45_000 }); expect(model()).toHaveLength(2);
  // upright and cut out: the dog is there, beside its ears one sees the cloth of the desk and not the brown hanok
  const p = await look(page), b = (await page.locator('#own-paper').boundingBox())!, at = (x: number, y: number) => { const i = (Math.round(b.y + b.height * y) * p.width + Math.round(b.x + b.width * x)) * 3; return [p.rgb[i], p.rgb[i + 1], p.rgb[i + 2]]; };
  const [r, , blue] = at(0.06, 0.08); expect(r - blue).toBeLessThan(0.2); expect(Math.min(...at(0.48, 0.55))).toBeGreaterThan(0.6);
  // where there is a photo and not what lies behind it: the dog's middle and the slip with the words
  const inner = (o: { x: number; y: number; width: number; height: number }) => ({ x: o.x + o.width * 0.38, y: o.y + o.height * 0.12, width: o.width * 0.24, height: o.height * 0.82 }), table = shrink(p, inner(b), 6, 20);

  await pin(page); await expect(page.getByText('이 한 줄은 이 브라우저에만 저장돼요.').first()).toBeAttached();
  const kept = await album(page); expect(kept).toHaveLength(1); expect(kept[0].text).not.toMatch(/Exif|GPS|TestCam|TestPhone/);
  expect((await stored(page))[0]).toMatchObject({ form: 'photo', photo: kept[0].key, text: '산책 신청도 한 번에!' });

  await page.reload(); await expect(mine(page)).toHaveAccessibleName('바람: 산책 신청도 한 번에!');
  await button(page, '내 한 줄', false).first().click(); await expect(page.getByRole('dialog', { name: '내가 붙인 한 줄' })).toBeVisible();
  const held = (await page.locator('.held').boundingBox())!; expect(colorGap(table, shrink(await look(page), inner(held), 6, 20))).toBeLessThan(0.08);
  // nothing was ever sent, and everything that was fetched came from our own server
  const home = new URL(page.url()).origin;
  expect(asked.filter(q => q.method !== 'GET' || q.body || !(q.url.startsWith(home) || q.url.startsWith('blob:') || q.url.startsWith('data:')))).toEqual([]);
  expect(broken).toEqual([]);

  // taken off, it is gone from the device as well; put back, it is kept again
  await button(page, '떼어 내기').click(); await expect.poll(async () => (await album(page)).length).toBe(0);
  await button(page, '다시 붙이기').click(); await expect.poll(async () => (await album(page)).length).toBe(1);
});

test('without the model, or without the patience, the original goes up', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort()); await desk(page); await file(page).setInputFiles(DOG);
  await expect(state(page)).toHaveText('배경을 지우지 못했어요. 원본 그대로 붙여 두었어요.'); await pin(page);
  expect((await stored(page))[0]).toMatchObject({ form: 'photo', text: '' });                       // words are not a must
  await expect(mine(page)).toHaveAccessibleName('바람: 사진 스티커'); expect((await album(page))[0]).toMatchObject({ type: 'image/jpeg' });

  // the picture to send has it as well
  await button(page, '이미지 저장').first().click(); await expect(page.getByRole('img', { name: /사진 스티커가 ‘.+’ 그림의 한 조각/ })).toBeVisible(); await expect(page.getByText('이 이미지에는 내 사진이 들어 있어요. 보낼 때만 기기 밖으로 나가요.')).toBeVisible(); await page.locator('#share-close').click();

  await page.unroute(/\.onnx$/); await page.route(/\.onnx$/, () => { /* never answers */ }); await desk(page); await file(page).setInputFiles(DOG);
  await expect(state(page)).toHaveText('배경 지우는 도구를 받고 있어요.'); await expect(state(page)).toHaveText(/기다리지 않고 원본으로/, { timeout: 12_000 });
  await button(page, '원본 그대로').click(); await expect(state(page)).toHaveText('원본 그대로 붙여요.'); await pin(page); expect(await stored(page)).toHaveLength(2);
});

test('a photo is a piece on a memo as well, cut out or whole', async ({ page }) => {
  test.setTimeout(90_000);
  await desk(page, /^메모지/); await text(page).fill('우리 집 막내'); await button(page, /꾸미기$/).click(); await button(page, '사진').click();
  await expect(page.getByText(/사진은 기기 밖으로 나가지 않아요/)).toBeVisible(); await file(page).setInputFiles(DOG);
  const piece = page.getByRole('application', { name: '종이에 붙인 스티커' }).getByRole('button', { name: /^내 사진/ }); await expect(piece).toHaveCount(1);
  const shape = () => piece.evaluate((b: HTMLElement) => b.offsetWidth / b.offsetHeight);
  await expect(state(page)).toHaveText('배경을 지웠어요.', { timeout: 45_000 }); const cut = await shape();
  await button(page, '원본 그대로').click(); const whole = await shape(); expect(whole).toBeLessThan(0.8); expect(Math.abs(cut - whole)).toBeGreaterThan(0.02);
  await button(page, '배경 지우기').click(); expect(await shape()).toBeCloseTo(cut, 2);
  await pin(page); const [line] = await stored(page); expect(line.stickers[0].kind).toMatch(/^photo:.+-cut$/); expect(line.photo).toBeUndefined();
  await expect(mine(page)).toHaveAccessibleDescription('꾸민 것: 내 사진'); expect(await album(page)).toHaveLength(1);
});

test('a cut-out that has probably gone wrong is not passed off as a good one', async ({ page }) => {
  test.setTimeout(90_000);
  await desk(page); await file(page).setInputFiles('tests/browser/photos/dog-before-paintings.jpg');
  await expect(state(page)).toHaveText('배경이 깔끔하게 지워지지 않은 것 같아요. 원본 그대로 붙여도 좋아요.', { timeout: 45_000 });
  await button(page, '원본 그대로').click(); await expect(state(page)).toHaveText('원본 그대로 붙여요.');
});

test('a red thread passes behind a photo sticker, not across it', async ({ page }) => {
  // hung right between two examples that are tied together; its photo is gone, so there is one pale empty print to look at
  await page.addInitScript(() => localStorage.setItem('saehae-hanjul:lines', JSON.stringify({ version: 1, lines: [{ id: 'p', form: 'photo', photo: 'gone-whole', paper: 'yellow', text: '', topics: [], stickers: [], mind: '바람', spot: { panel: 'tiger', x: 5.7, y: 10.4, rot: 0 }, at: 1798270000000 }] })));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor();
  await button(page, '내 한 줄', false).first().click(); await button(page, '제자리로').click(); await page.mouse.move(1, 1); await page.waitForTimeout(400);
  const p = await look(page), b = (await mine(page).boundingBox())!, red = (x0: number, x1: number, y0: number, y1: number) => { let n = 0; for (let y = Math.round(b.y + b.height * y0); y < b.y + b.height * y1; y++) for (let x = Math.round(b.x + b.width * x0); x < b.x + b.width * x1; x++) { const i = (y * p.width + x) * 3; if (p.rgb[i] > 0.5 && p.rgb[i + 1] < 0.3 && p.rgb[i + 2] < 0.3) n++; } return n; };
  expect(b.width).toBeGreaterThan(80); expect(red(0.14, 0.86, 0.12, 0.7)).toBe(0);
});

test('no room, no picture, no photo at all: plain words', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort());
  await page.addInitScript(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await desk(page); await button(page, '붙일 자리 보기').click();
  await expect(page.locator('#desk-notice')).toHaveText('붙일 사진을 먼저 골라 주세요.'); await expect(file(page)).toBeFocused();
  await file(page).setInputFiles({ name: 'list.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await expect(state(page)).toContainText('사진으로 열 수 없어요');
  await file(page).setInputFiles({ name: 'IMG_1.HEIC', mimeType: 'image/heic', buffer: Buffer.from('hello') }); await expect(state(page)).toContainText('아이폰 사진 형식');
  await file(page).setInputFiles(DOG); await expect(state(page)).toContainText('원본 그대로'); await expect(page.locator('#desk-notice')).toHaveText(''); await pin(page);
  await expect(page.getByText('저장 공간이 모자라서 사진은 지금만 보여요. 새로고침하면 사라져요.').first()).toBeAttached();
  await expect(mine(page)).toHaveCount(1); await page.reload(); await expect(button(page, '한 줄 남기기')).toBeVisible(); await expect(mine(page)).toHaveCount(0);
});

test('from afar the photo takes on the colours of the painting', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort()); await desk(page); await file(page).setInputFiles(DOG); await expect(state(page)).toContainText('원본 그대로'); await pin(page);
  // calm visitors stand in front of the whole picture at once; there the line is, and there it is taken off again
  await page.getByRole('group', { name: /종이 벽/ }).dispatchEvent('wheel', { deltaY: 0, bubbles: true, cancelable: true }); await page.waitForTimeout(600);
  const box = () => mine(page).evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const b = await box(), there = await look(page); expect(b.width).toBeGreaterThan(20); expect(b.width).toBeLessThan(160);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await expect(button(page, '한 줄 남기기')).toBeVisible(); await button(page, '그림 보기').click(); await page.waitForTimeout(600);
  expect(colorGap(shrink(there, b, 6, 7), shrink(await look(page), b, 6, 7))).toBeLessThan(0.09);
});

test('a photo that is being moved while its background goes comes down without it', async ({ page }) => {
  test.setTimeout(90_000); let come = () => {}; const later = new Promise<void>(done => { come = done; });
  await page.route(/\.onnx$/, async r => { await later; await r.continue(); });
  await desk(page, /^메모지/); await button(page, /꾸미기$/).click(); await button(page, '사진').click(); await file(page).setInputFiles(DOG);
  const piece = page.getByRole('application', { name: '종이에 붙인 스티커' }).getByRole('button', { name: /^내 사진/ }); await expect(piece).toHaveCount(1); await piece.scrollIntoViewIfNeeded();
  const b = (await piece.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2, shape = () => piece.evaluate((e: HTMLElement) => e.offsetWidth / e.offsetHeight), whole = await shape();
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 14, y + 10, { steps: 3 });
  come(); await expect(state(page)).toHaveText('배경을 지웠어요.', { timeout: 45_000 });
  await page.mouse.move(x + 24, y + 16, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(100);
  expect(Math.abs(await shape() - whole)).toBeGreaterThan(0.02);
  await text(page).fill('우리 집 막내'); await pin(page); expect((await stored(page))[0].stickers[0].kind).toMatch(/^photo:.+-cut$/);
});

test('the tool for the background is not thrown away while it is still on its way, only when it has had nothing to do', async ({ page }) => {
  test.setTimeout(90_000); let come = () => {}, asked = 0; const later = new Promise<void>(done => { come = done; });
  await page.route(/\.onnx$/, async r => { asked++; await later; await r.continue(); });
  await page.clock.install(); await desk(page);
  // somebody looks through the album for a long time
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.photo-choose').click()]); await expect.poll(() => asked).toBe(1);
  // also not after a drawing that needs no tool, because its background is empty already
  await chooser.setFiles({ name: 'ring.png', mimeType: 'image/png', buffer: Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d')!; g.fillStyle = '#c22a18'; g.beginPath(); g.arc(100, 100, 60, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1]; }), 'base64') });
  await expect(state(page)).toHaveText('배경을 지웠어요.');
  await page.clock.fastForward(20_000); await page.waitForTimeout(200); come(); await file(page).setInputFiles(DOG);
  await expect(state(page)).toHaveText('배경을 지웠어요.', { timeout: 45_000 }); expect(asked).toBe(1); expect(page.workers()).toHaveLength(1);
  await page.clock.fastForward(20_000); await expect.poll(() => page.workers().length).toBe(0);
});

/** From now on photos cannot be kept, and it takes `ms` until that is known; without a number until `tellNow`. */
const tellNow = (page: Page) => page.evaluate(() => { document.body.dataset.known = 'yes'; dispatchEvent(new Event('known')); });
const noRoom = (page: Page, ms: number | null = 0) => page.evaluate(ms => {
  const { arrayBuffer } = Blob.prototype; Blob.prototype.arrayBuffer = async function () { await (ms === null ? !document.body.dataset.known && new Promise(done => addEventListener('known', done)) : new Promise(done => setTimeout(done, ms))); return arrayBuffer.call(this); };
  IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
}, ms);
const LOST = '저장 공간이 모자라서 사진은 지금만 보여요. 새로고침하면 사라져요.', NOTHING = '이 브라우저는 저장을 막아 두어서 지금만 보여요.';

test('a photo that turns out late not to be kept: the visitor is told, in the scene or after it, and the line stays for now', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort()); await desk(page); await noRoom(page, 2000);
  for (const [n, stay] of [[1, true], [2, false]] as const) {
    if (n > 1) { await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click(); await button(page, /^사진/).click(); }
    await file(page).setInputFiles(DOG); await expect(state(page)).toContainText('원본 그대로'); await pin(page);
    const strip = page.locator('#reveal-words'); await expect(strip).toContainText('이 브라우저에만 저장돼요');
    if (stay) { await expect(strip).toContainText(LOST); await expect(page.locator('#say')).toContainText(LOST); await button(page, '닫기').click(); }
    else { await button(page, '닫기').click(); await expect(page.locator('.card')).toContainText(LOST); await expect(page.locator('.card').getByRole('button')).toHaveText(['닫기']); await page.locator('.card').getByRole('button', { name: '닫기' }).click(); }
    await expect(page.locator('.card')).toBeHidden(); await expect(mine(page)).toHaveCount(n); expect(await stored(page)).toHaveLength(0);
  }
});

test('putting a photo back up says when it can no longer be kept', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort()); await desk(page); await file(page).setInputFiles(DOG); await expect(state(page)).toContainText('원본 그대로'); await pin(page);
  await button(page, '닫기').click(); await button(page, '내 한 줄').click(); await button(page, '떼어 내기').click(); await noRoom(page); await button(page, '다시 붙이기').click();
  await expect(page.locator('.card')).toContainText(`제자리에 다시 붙였어요. ${LOST}`); await expect(mine(page)).toHaveCount(1); expect(await stored(page)).toHaveLength(0);
  // not even the words: that is what counts, also right after pinning
  await page.locator('.card').getByRole('button', { name: '닫기' }).click(); await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
  await button(page, '내 한 줄').click(); await button(page, '떼어 내기').click(); await button(page, '다시 붙이기').click(); await expect(page.locator('.card')).toContainText(`제자리에 다시 붙였어요. ${NOTHING}`); await page.locator('.card').getByRole('button', { name: '닫기' }).click();
  await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click(); await button(page, /^사진/).click(); await file(page).setInputFiles(DOG); await expect(state(page)).toContainText('원본 그대로'); await pin(page); await expect(page.locator('#reveal-words')).toContainText(NOTHING);
});

test('a tool for the background that could not be fetched does not stay for ever', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort()); await page.clock.install(); await desk(page);
  await Promise.all([page.waitForEvent('filechooser'), page.locator('.photo-choose').click()]); await expect.poll(() => page.workers().length).toBe(1);
  await page.waitForTimeout(500); await page.clock.fastForward(61_000); await expect.poll(() => page.workers().length).toBe(0);
});

test('late news about photos waits until nothing is in the hand, and none of it gets lost', async ({ page }) => {
  await page.route(/\.onnx$/, r => r.abort()); await desk(page); await noRoom(page, null);
  for (const words of ['첫 사진', '둘째 사진']) {
    if (words !== '첫 사진') { await button(page, '한 줄 남기기').click(); await button(page, /^바람/).click(); await button(page, /^사진/).click(); }
    await file(page).setInputFiles(DOG); await expect(state(page)).toContainText('원본 그대로'); await text(page).fill(words); await pin(page); await button(page, '닫기').click();
  }
  await button(page, '내 한 줄').click(); const hand = page.getByRole('dialog', { name: '내가 붙인 한 줄' }), card = page.locator('.card'); await expect(hand).toBeVisible();
  await tellNow(page); await page.waitForTimeout(1200); await expect(hand).toBeVisible(); await expect(card).toBeHidden();
  await button(page, '제자리로').click(); await expect(card).toContainText(LOST); const first = (await card.locator('#card-text').textContent())!;
  await card.getByRole('button', { name: '닫기' }).click(); await expect(card.locator('#card-text')).not.toHaveText(first); await expect(card).toContainText(LOST); await card.getByRole('button', { name: '닫기' }).click(); await expect(card).toBeHidden();
});

import { expect, test, type Page } from './test';
import { colorGap, contrast, readPng, relief, shrink, similarity, type Box, type Picture } from './pixels';

/**
 * The zoomed-out view was accepted on 2026-12-26 with a measured similarity of 0.97 on both screen sizes.
 * This is that value minus a small margin.
 */
const SIMILARITY_AT_PANEL_DISTANCE = 0.94;
/** Every panel is only about 100 to 180 pixels wide there. */
const SIMILARITY_FROM_AFAR = 0.9;

const picture = (page: Page) => page.getByRole('img', { name: /까치.*호랑이/ });
const status = (page: Page) => page.getByRole('status');
const box = async (page: Page): Promise<Box> => (await picture(page).boundingBox())!;

/** These tests are about the still paintings; the moving ones are in reveal.spec.ts. */
async function open(page: Page) {
  await page.route('**/motion/*', r => r.abort());
  await page.goto('/demo/');
  await expect(status(page)).toHaveText('한 줄을 읽을 수 있는 거리예요.');
}

/** The wall is there. The button alone would not do: before the style sheet has come it counts as visible already. */
async function up(page: Page) { await expect(page.locator('#app')).not.toHaveAttribute('aria-busy', { timeout: 25_000 }); await expect(page.getByRole('button', { name: '한 줄 남기기' })).toBeVisible(); }

/** Notes completely on screen and not under the title or the buttons. */
const notesInView = (page: Page) => page.getByRole('list', { name: /벽에 붙은 한 줄/ }).evaluate(list => {
  const free = { left: 0, right: innerWidth, top: 110, bottom: innerHeight - 70 };
  return [...list.children].flatMap(li => {
    const r = li.getBoundingClientRect(), scale = r.width / (li as HTMLElement).offsetWidth;
    if (r.left < free.left || r.right > free.right || r.top < free.top || r.bottom > free.bottom) return [];
    return [{ text: li.textContent!, letter: parseFloat(getComputedStyle(li).fontSize) * scale, x: r.x, y: r.y, width: r.width, height: r.height }];
  });
});

/** Waits until two frames in a row look the same, then returns the screen in CSS pixels. */
async function settledShot(page: Page): Promise<Picture> {
  let last = await page.screenshot({ scale: 'css' });
  for (let i = 0; i < 40; i++) {
    const next = await page.screenshot({ scale: 'css' });
    if (next.equals(last)) return readPng(next);
    last = next;
  }
  throw new Error('The wall never came to rest');
}

async function painting(page: Page, w: number, h: number, key = 'tiger'): Promise<Picture> {
  const data = await page.evaluate(async ([w, h, key]) => {
    const img = new Image(); img.src = `/art/panel-${key}.webp`; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png').split(',')[1];
  }, [w, h, key] as const);
  return readPng(Buffer.from(data, 'base64'));
}

async function wheel(page: Page, x: number, y: number, amount: number) {
  await page.getByRole('group', { name: /종이 벽/ }).dispatchEvent('wheel', { clientX: x, clientY: y, deltaY: amount, bubbles: true, cancelable: true });
}

test('starts with notes that can be read', async ({ page }) => {
  await open(page);
  const notes = await notesInView(page);
  expect(notes.length).toBeGreaterThan(8);
  for (const n of notes) expect(n.letter, n.text).toBeGreaterThan(12);
  // and the writing is really there: strong light/dark contrast on the drawn paper
  const shot = await settledShot(page);
  const clear = notes.filter(n => contrast(shot, { x: n.x + n.width * 0.12, y: n.y + n.height * 0.2, width: n.width * 0.76, height: n.height * 0.7 }) > 3);
  expect(clear.length / notes.length).toBeGreaterThan(0.85);
});

test('says that the lines are invented examples', async ({ page }) => {
  await open(page);
  await expect(page.getByText('벽에 붙은 글은 모두 가상의 예시예요')).toBeInViewport();
});

test('moves by dragging', async ({ page, isMobile }) => {
  await open(page);
  const before = await box(page), { width, height } = page.viewportSize()!, x = width / 2, y = height / 2;
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 10, y: y - i * 10 }] });
    await page.waitForTimeout(120);                                  // rest before letting go, so nothing glides
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 80, y - 80, { steps: 8 });
    await page.waitForTimeout(120); await page.mouse.up();
  }
  await settledShot(page);
  const after = await box(page);
  expect(after.x - before.x).toBeCloseTo(80, -0.5); expect(after.y - before.y).toBeCloseTo(-80, -0.5);
});

test('zooms towards the pointer or between two fingers', async ({ page, isMobile }) => {
  await open(page);
  const { width, height } = page.viewportSize()!, before = await box(page), cx = width / 2, cy = height / 2;
  // the spot of the wall that lies under the middle of the screen
  const spot = (b: Box) => ({ u: (cx - b.x) / b.width, v: (cy - b.y) / b.height });
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    const two = (d: number) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: two(120) });
    for (let d = 115; d >= 80; d -= 5) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: two(d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, 200);
  }
  await settledShot(page);
  const after = await box(page);
  expect(after.width / before.width).toBeLessThan(0.75);
  expect(spot(after).u).toBeCloseTo(spot(before).u, 2); expect(spot(after).v).toBeCloseTo(spot(before).v, 2);
});

test('zooms with the buttons and the keyboard', async ({ page }) => {
  await open(page);
  const start = await box(page);
  await page.getByRole('button', { name: '축소' }).click(); await settledShot(page);
  const smaller = await box(page);
  expect(smaller.width).toBeLessThan(start.width * 0.7);
  await page.getByRole('group', { name: /종이 벽/ }).focus();
  await page.keyboard.press('+'); await settledShot(page);
  expect((await box(page)).width).toBeGreaterThan(smaller.width * 1.2);
  await page.keyboard.press('ArrowRight'); await settledShot(page);
  expect((await box(page)).x).toBeLessThan(smaller.x + smaller.width);
});

test('paper stays where it is while zooming', async ({ page }) => {
  await open(page);
  const { width, height } = page.viewportSize()!, cx = width / 2, cy = height / 2;
  const a = await settledShot(page), ba = await box(page);
  await wheel(page, cx, cy, 170); const b = await settledShot(page), bb = await box(page);
  const zoom = bb.width / ba.width;
  expect(zoom).toBeLessThan(0.85);
  // Put both screenshots on top of each other at the same scale: they must match, and only when not shifted.
  const half = 150 * zoom, cells = 100;
  const small = shrink(b, { x: cx - half, y: cy - half, width: 2 * half, height: 2 * half }, cells, cells);
  const at = (dx: number, dy: number) => similarity(small, shrink(a, { x: cx - 150 + dx, y: cy - 150 + dy, width: 300, height: 300 }, cells, cells));
  const fit = at(0, 0);
  expect(fit).toBeGreaterThan(0.85);
  for (const [dx, dy] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) expect(at(dx, dy)).toBeLessThan(fit - 0.05);
});

test('colours blend into the painting step by step on the way out', async ({ page }) => {
  await open(page);
  const gaps: number[] = [], { width, height } = page.viewportSize()!;
  for (;;) {
    const shot = await settledShot(page), b = await box(page);
    // the part of the panel that is on screen and free of buttons, in cells of a quarter unit
    const x0 = Math.max(b.x, 0), x1 = Math.min(b.x + b.width, width), y0 = Math.max(b.y, 110), y1 = Math.min(b.y + b.height, height - 70);
    const cell = b.width / 36, w = Math.floor((x1 - x0) / cell), h = Math.floor((y1 - y0) / cell);
    const full = await painting(page, 720, 1280), k = 720 / b.width;
    gaps.push(colorGap(shrink(shot, { x: x0, y: y0, width: w * cell, height: h * cell }, w, h),
      shrink(full, { x: (x0 - b.x) * k, y: (y0 - b.y) * k, width: w * cell * k, height: h * cell * k }, w, h)));
    if ((await status(page).textContent())!.includes('한 폭이 보여요')) break;
    await page.getByRole('button', { name: '축소' }).click();
  }
  test.info().annotations.push({ type: 'colour gap', description: gaps.map(g => g.toFixed(3)).join(' > ') });
  expect(gaps.length).toBeGreaterThan(3);
  expect(gaps.at(-1)!).toBeLessThan(gaps[0] * 0.75);
  for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1] + 0.012);
});

const PANELS = [
  { key: 'sunrise', title: '새해 해돋이', alt: /봉우리.*해.*달/ }, { key: 'tiger', title: '까치와 호랑이', alt: /까치.*호랑이/ },
  { key: 'sheep', title: '붉은 양', alt: /붉은 양/ }, { key: 'pouch', title: '복주머니', alt: /붉은 복주머니/ },
  { key: 'kite', title: '방패연', alt: /방패연/ }, { key: 'maehwa', title: '매화와 달항아리', alt: /달항아리.*매화/ },
];
const ready = (page: Page) => page.locator('#app[data-panels=ready]').waitFor();
const panelButton = (page: Page, title: string) => page.getByRole('button', { name: `${title} 폭으로 들어가기` });
const onePanel = (page: Page, title: string) => expect(status(page)).toHaveText(`${title} 그림 한 폭이 보여요.`);
const wholeScreen = (page: Page) => expect(status(page)).toHaveText(/^여섯 폭 병풍이 모두 보여요/);

test('from the distance of one panel each of the six is its painting, still made of paper', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page); await ready(page);
  await page.getByRole('button', { name: '그림 보기' }).click();
  await onePanel(page, '까치와 호랑이');
  await page.getByRole('button', { name: /^앞 폭/ }).click();
  const { width, height } = page.viewportSize()!;
  for (const [i, { key, title, alt }] of PANELS.entries()) {
    if (i) await page.getByRole('button', { name: /^다음 폭/ }).click();
    await onePanel(page, title);
    const shot = await settledShot(page), b = (await page.getByRole('img', { name: alt }).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(width); expect(b.y + b.height).toBeLessThanOrEqual(height);

    const seen = shrink(shot, b, 72, 128), w = Math.round(b.width), h = Math.round(b.height);
    const real = await painting(page, w, h, key), want = shrink(real, { x: 0, y: 0, width: w, height: h }, 72, 128);
    const score = similarity(seen, want);
    test.info().annotations.push({ type: `similarity ${key}`, description: score.toFixed(4) });
    expect(score, title).toBeGreaterThan(SIMILARITY_AT_PANEL_DISTANCE);
    // the measure can tell pictures apart
    expect(similarity(seen, shrink(await painting(page, w, h, PANELS[(i + 1) % 6].key), { x: 0, y: 0, width: w, height: h }, 72, 128)), title).toBeLessThan(0.7);

    // calm ground at the top right or left: the painting is flat there, paper edges and shadows are not
    const calm = (o: { x: number; y: number }) => ({ x: o.x + w * (key === 'sheep' ? 0.7 : 0.04), y: o.y + h * (key === 'sheep' ? 0.02 : 0.05), width: w * 0.18, height: h * 0.07 });
    if (key !== 'maehwa') expect(relief(shot, calm(b)), title).toBeGreaterThan(relief(real, calm({ x: 0, y: 0 })) * 1.8);
  }
});

test('the whole folding screen shows all six pictures, in one row or in two rows of three', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page); await ready(page);
  await page.getByRole('button', { name: '그림 보기' }).click();
  await page.getByRole('button', { name: '병풍 전체' }).click();
  await wholeScreen(page);
  await expect(page.getByRole('button', { name: '축소' })).toBeDisabled();
  const shot = await settledShot(page), { width, height } = page.viewportSize()!, tops: number[] = [];
  for (const { key, title } of PANELS) {
    const b = (await panelButton(page, title).boundingBox())!; tops.push(b.y);
    expect(b.x).toBeGreaterThan(0); expect(b.x + b.width).toBeLessThan(width); expect(b.y).toBeGreaterThan(80); expect(b.y + b.height).toBeLessThan(height - 60);
    // the zigzag slants the edges a little, so the outermost strip is left out
    const cut = 0.04, inner = { x: b.x + b.width * cut, y: b.y + b.height * cut, width: b.width * (1 - 2 * cut), height: b.height * (1 - 2 * cut) };
    const want = shrink(await painting(page, 720, 1280, key), { x: 720 * cut, y: 1280 * cut, width: 720 * (1 - 2 * cut), height: 1280 * (1 - 2 * cut) }, 18, 32);
    const score = similarity(shrink(shot, inner, 18, 32), want);
    test.info().annotations.push({ type: `similarity from afar ${key}`, description: score.toFixed(4) });
    expect(score, title).toBeGreaterThan(SIMILARITY_FROM_AFAR);
  }
  expect(new Set(tops.map(t => Math.round(t / 40))).size).toBe(isMobile ? 2 : 1);
});

test('zooms on from the notes to one panel to the whole screen without a break', async ({ page }) => {
  await open(page); await ready(page);
  const { width, height } = page.viewportSize()!, stages: string[] = [], sizes: number[] = [];
  for (let i = 0; i < 60; i++) {
    const text = (await status(page).textContent())!; if (stages.at(-1) !== text) stages.push(text);
    sizes.push((await box(page)).height);
    if (/^여섯 폭/.test(text) && await page.getByRole('button', { name: '축소' }).isDisabled()) break;
    await wheel(page, width / 2, height / 2, 40); await page.waitForTimeout(40);
  }
  expect(stages).toEqual(['한 줄을 읽을 수 있는 거리예요.', '종이들이 그림으로 모이고 있어요.', '까치와 호랑이 그림 한 폭이 보여요.', '병풍이 펼쳐지고 있어요.', expect.stringMatching(/^여섯 폭/)]);
  for (let i = 1; i < sizes.length; i++) { expect(sizes[i]).toBeLessThan(sizes[i - 1] * 1.001); expect(sizes[i]).toBeGreaterThan(sizes[i - 1] * 0.88); }
});

test('touching a panel of the folding screen goes there', async ({ page, isMobile }) => {
  await open(page); await ready(page);
  await page.getByRole('button', { name: '그림 보기' }).click(); await onePanel(page, '까치와 호랑이');
  await page.getByRole('button', { name: '병풍 전체' }).click(); await wholeScreen(page); await settledShot(page);
  const b = (await panelButton(page, '방패연').boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2;
  if (isMobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  await onePanel(page, '방패연');
  await expect(page.getByRole('img', { name: /방패연/ })).toBeInViewport({ ratio: 1 });
  // and on to its notes
  await page.getByRole('button', { name: '글 읽기' }).click();
  await expect(status(page)).toHaveText('한 줄을 읽을 수 있는 거리예요.'); await settledShot(page);
  expect((await notesInView(page)).length).toBeGreaterThan(5);
});

test('walks through the panels with the keyboard alone', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page); await ready(page);
  const wall = page.getByRole('group', { name: /종이 벽/ });
  await wall.focus();
  await page.keyboard.press('PageDown');                             // stays at reading distance
  await expect(page.getByRole('img', { name: /붉은 양/ })).toHaveCount(1);
  await expect(status(page)).toHaveText('한 줄을 읽을 수 있는 거리예요.');
  while (!/^여섯 폭/.test((await status(page).textContent())!)) { await page.keyboard.press('-'); await page.waitForTimeout(40); }
  await page.keyboard.press('Tab'); await expect(panelButton(page, '새해 해돋이')).toBeFocused();
  for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
  await expect(panelButton(page, '매화와 달항아리')).toBeFocused();
  await page.keyboard.press('Enter'); await onePanel(page, '매화와 달항아리');
  await expect(wall).toBeFocused();                                  // the panel buttons are gone, the keys keep working
  await page.keyboard.press('PageUp'); await onePanel(page, '방패연');
});

test('returns from the picture to the notes', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '그림 보기' }).click();
  await expect(status(page)).toHaveText('까치와 호랑이 그림 한 폭이 보여요.');
  await page.getByRole('button', { name: '글 읽기' }).click();
  await expect(status(page)).toHaveText('한 줄을 읽을 수 있는 거리예요.');
});

test('loads nothing from other servers', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', r => { if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) foreign.push(r.url()); });
  await open(page); await settledShot(page);
  expect(foreign).toEqual([]);
});

test('a picture that does not come at first is asked for again; one that stays away is left out, and what one has written stays', async ({ page }) => {
  let asked = 0; await page.route('**/art/panel-sheep.webp', r => asked++ ? r.continue() : r.abort()); await page.route('**/art/panel-maehwa.webp', r => r.abort());
  await page.goto('/demo/'); await page.getByRole('button', { name: '한 줄 남기기' }).click();
  const words = page.getByRole('textbox', { name: '한 줄 쓰기' }); await words.fill('기다림이 짧은 새해');
  await expect(page.locator('#app')).toHaveAttribute('data-panels', 'ready', { timeout: 30_000 }); expect(asked).toBe(2);
  await expect(page.getByRole('button', { name: '다시 열기' })).toBeHidden(); await expect(words).toHaveValue('기다림이 짧은 새해');
  await page.getByRole('button', { name: '접어 두기' }).click(); await page.getByRole('button', { name: '그림 보기' }).click(); await page.getByRole('button', { name: /^다음 폭/ }).click();
  await expect(status(page)).toHaveText('붉은 양 그림 한 폭이 보여요.'); await expect.poll(() => page.locator('#notes li').count()).toBeGreaterThan(50);
  // what is not there is not called visible
  const gone = '매화와 달항아리 그림은 불러오지 못했어요. 페이지를 다시 열면 보일 수 있어요.', note = page.locator('#absent'); await expect(note).toBeHidden();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^다음 폭/ }).click();
  await expect(status(page)).toHaveText(gone); await expect(note).toBeInViewport({ ratio: 1 }); await expect(note).toHaveText(gone);
  await page.getByRole('button', { name: '병풍 전체' }).click(); await expect(status(page)).toHaveText(new RegExp(`^병풍이 보여요\\. ${gone}`)); await expect(note).toBeHidden();
  await page.getByRole('button', { name: '한 줄 남기기' }).click(); await page.getByRole('button', { name: /^제안/ }).click(); await expect(page.getByRole('button', { name: '제안 낙관. 바꾸기' })).toBeVisible();
  await page.getByRole('button', { name: '벽으로 가져가기' }).click(); await page.getByRole('button', { name: '매화와 달항아리', exact: true }).dispatchEvent('click'); await expect(page.locator('.carry-words')).toHaveText('매화와 달항아리 그림은 불러오지 못했어요. 한 줄을 붙인 뒤 페이지를 다시 열면 보일 수 있어요.');
});

test('without one of its fonts the page works all the same', async ({ page }) => {
  let asked = 0; await page.route('**/*nanum-pen-script-korean*', r => { asked++; return r.abort(); });
  await page.goto('/demo/'); await expect(page.getByRole('button', { name: '한 줄 남기기' })).toBeVisible(); await expect(page.getByRole('button', { name: '다시 열기' })).toBeHidden(); expect(asked).toBeGreaterThan(0);
  expect((await notesInView(page)).length).toBeGreaterThan(8);
});

test('a font that never answers does not hold the page up', async ({ page }) => {
  await page.route('**/*nanum-pen-script-korean*', () => { /* never answers */ });
  await page.goto('/demo/', { waitUntil: 'commit' }); await up(page); await expect(page.getByRole('button', { name: '다시 열기' })).toBeHidden();
});

test('a font that is only slow is waited for, because the papers are written once', async ({ page }) => {
  await page.route('**/*nanum-pen-script-korean*', async r => { await new Promise(done => setTimeout(done, 8000)); await r.continue(); });
  await page.goto('/demo/', { waitUntil: 'commit' }); await up(page);
  expect(await page.evaluate(() => [...document.fonts].filter(f => f.family.includes('Nanum Pen') && f.status === 'loading').length)).toBe(0);
  expect(await page.evaluate(() => [...document.fonts].filter(f => f.family.includes('Nanum Pen') && f.status === 'loaded').length)).toBeGreaterThan(0);
});

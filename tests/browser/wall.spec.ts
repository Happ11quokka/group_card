import { expect, test, type Page } from '@playwright/test';
import { colorGap, contrast, mirror, readPng, relief, shrink, similarity, type Box, type Picture } from './pixels';

/**
 * PROVISIONAL. The creator has to approve the zoomed-out view in person (last criterion of ticket #2);
 * then this becomes the measured value of the approved picture, minus a small margin.
 */
const SIMILARITY_AT_PANEL_DISTANCE = 0.9;

const picture = (page: Page) => page.getByRole('img', { name: /까치.*호랑이/ });
const status = (page: Page) => page.getByRole('status');
const box = async (page: Page): Promise<Box> => (await picture(page).boundingBox())!;

async function open(page: Page) {
  await page.goto('/');
  await expect(status(page)).toHaveText('한 줄을 읽을 수 있는 거리예요.');
}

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

async function painting(page: Page, w: number, h: number): Promise<Picture> {
  const data = await page.evaluate(async ([w, h]) => {
    const img = new Image(); img.src = '/art/panel-tiger.webp'; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png').split(',')[1];
  }, [w, h]);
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
    if (await page.getByRole('button', { name: '축소' }).isDisabled()) break;
    await page.getByRole('button', { name: '축소' }).click();
  }
  test.info().annotations.push({ type: 'colour gap', description: gaps.map(g => g.toFixed(3)).join(' > ') });
  expect(gaps.length).toBeGreaterThan(3);
  expect(gaps.at(-1)!).toBeLessThan(gaps[0] * 0.75);
  for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1] + 0.012);
});

test('from the distance of one panel it is the tiger and the magpie, still made of paper', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '그림 보기' }).click();
  await expect(status(page)).toHaveText('까치와 호랑이 그림 한 폭이 보여요.');
  const shot = await settledShot(page), b = await box(page), { width, height } = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(width); expect(b.y + b.height).toBeLessThanOrEqual(height);

  const seen = shrink(shot, b, 72, 128), w = Math.round(b.width), h = Math.round(b.height);
  const real = await painting(page, w, h), want = shrink(real, { x: 0, y: 0, width: w, height: h }, 72, 128);
  const score = similarity(seen, want);
  test.info().annotations.push({ type: 'similarity', description: score.toFixed(4) });
  expect(score).toBeGreaterThan(SIMILARITY_AT_PANEL_DISTANCE);
  // the measure can tell pictures apart
  expect(similarity(seen, mirror(want))).toBeLessThan(0.6);

  // calm sky at the top left: the painting is flat there, paper edges and shadows are not
  const sky = (o: { x: number; y: number }) => ({ x: o.x + w * 0.04, y: o.y + h * 0.05, width: w * 0.18, height: h * 0.07 });
  expect(relief(shot, sky(b))).toBeGreaterThan(relief(real, sky({ x: 0, y: 0 })) * 1.8);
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

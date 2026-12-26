import { expect, test, type Page } from './test';
import { colorGap, readPng, relief, shrink, similarity, type Box } from './pixels';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const mine = (page: Page) => page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button');
const live = (page: Page) => page.locator('#say');
const status = (page: Page) => page.getByRole('status');
const ring = (page: Page) => page.locator('.ring.drawn');
const picture = (page: Page, alt = /까치.*호랑이/) => page.getByRole('img', { name: alt });
const shot = async (page: Page) => readPng(await page.screenshot({ scale: 'css' }));

/** Writes a line, optionally for another panel, and pins it. */
async function pin(page: Page, panel?: string, open = true) {
  if (open) await page.goto('/demo/');
  if (panel) await page.locator('#app[data-panels=ready]').waitFor();
  await button(page, '한 줄 남기기').click(); await button(page, /^제안/).click();
  await button(page, '노랑').click(); await page.getByRole('textbox', { name: '한 줄 쓰기' }).fill('등본 한 장이면 다 되는 새해');
  await expect(button(page, '제안 낙관. 바꾸기')).toBeVisible();
  await button(page, '벽으로 가져가기').click(); await expect(live(page)).toContainText('자리예요');
  if (panel) { await button(page, panel).click(); await expect(live(page)).toContainText(`${panel} 그림`); }
  await button(page, '압정 꽂기').click(); await expect(live(page)).toContainText('붙였어요');
}
/** The ring lies around the visitor's own line. */
async function ringed(page: Page) {
  await expect(ring(page)).toBeVisible();
  const r = (await page.locator('.ring').boundingBox())!, b = (await mine(page).last().boundingBox())!;
  expect(Math.abs(r.x + r.width / 2 - b.x - b.width / 2)).toBeLessThan(3); expect(Math.abs(r.y + r.height / 2 - b.y - b.height / 2)).toBeLessThan(3);
  expect(r.width).toBeGreaterThan(b.width);
}

test('the camera moves back to the picture, then the tiger moves as paper and comes to rest where it started', async ({ page }) => {
  await pin(page);
  const small = (await picture(page).boundingBox())!.width;
  await expect(page.getByText('붙였어요.', { exact: true })).toBeVisible();
  await expect(status(page)).toHaveText('까치와 호랑이 그림 한 폭이 보여요.', { timeout: 15_000 });
  await ringed(page);
  await expect(live(page)).toContainText('한 조각이 됐어요');
  const b = (await picture(page).boundingBox())!; expect(b.width).toBeLessThan(small * 0.7); await ringed(page);
  await page.waitForTimeout(1700);                                         // the own line has taken on the picture
  const still = await shot(page);
  await expect(live(page)).toContainText('눈을 깜빡이고');

  // the eyes move, the paws do not, and the paper is still paper there
  const part = (x: number, y: number, w: number, h: number): Box => ({ x: b.x + b.width * x, y: b.y + b.height * y, width: b.width * w, height: b.height * h });
  const eyes = part(0.18, 0.33, 0.38, 0.11), bird = part(0.42, 0.12, 0.56, 0.16), paws = part(0.05, 0.84, 0.7, 0.08);
  const change = (a: typeof still, box: Box) => colorGap(shrink(a, box, 24, 16), shrink(still, box, 24, 16));
  let most = 0, birdMost = 0, moved = still;
  while (!await button(page, '닫기').isVisible()) {
    const now = await shot(page); birdMost = Math.max(birdMost, change(now, bird)); expect(change(now, paws)).toBeLessThan(0.01);
    if (change(now, eyes) > most) { most = change(now, eyes); moved = now; }
  }
  test.info().annotations.push({ type: 'movement', description: `eyes ${most.toFixed(3)}, magpie ${birdMost.toFixed(3)}` });
  // the glance at the magpie is held for four seconds and measures 0.04; the blink is stronger, but too short to rely on,
  // and so is the magpie's second of bobbing: on a busy machine one screenshot can take longer than that
  expect(most).toBeGreaterThan(0.03);
  expect(relief(moved, eyes)).toBeGreaterThan(relief(still, eyes) * 0.55);
  // between two passes: the same picture as before the first one
  const after = await shot(page);
  expect(change(after, eyes)).toBeLessThan(0.012); expect(change(after, bird)).toBeLessThan(0.012);
  await ringed(page); await button(page, '닫기').click(); await expect(button(page, '한 줄 남기기')).toBeVisible();
});

test('a line on another panel wakes the picture of that panel, and only that one', async ({ page }) => {
  await pin(page, '방패연'); await button(page, '건너뛰기').click();
  await expect(status(page)).toHaveText('방패연 그림 한 폭이 보여요.');
  await page.waitForTimeout(1700);                                         // the own line has taken on the picture, the kite rests for a second at first
  const b = (await picture(page, /방패연/).boundingBox())!, still = await shot(page);
  const change = async (box: Box) => colorGap(shrink(await shot(page), box, 30, 20), shrink(still, box, 30, 20));
  const kite = { x: b.x + b.width * 0.05, y: b.y + b.height * 0.03, width: b.width * 0.9, height: b.height * 0.5 };
  await expect.poll(() => change(kite), { timeout: 9000, intervals: [150] }).toBeGreaterThan(0.03);
  expect(await change({ x: b.x, y: b.y + b.height * 0.94, width: b.width, height: b.height * 0.05 })).toBeLessThan(0.012);
  // desktop: a piece of the pouch is in sight to the left and keeps still while the kite moves
  if (b.x > 200) expect(await change({ x: b.x - b.width * 0.5, y: b.y + b.height * 0.4, width: b.width * 0.4, height: b.height * 0.4 })).toBeLessThan(0.012);
});

test('any movement or skipping ends the scene at once and gives the wall back', async ({ page }) => {
  await pin(page); await expect(status(page)).toHaveText('종이들이 그림으로 모이고 있어요.');
  const { width, height } = page.viewportSize()!;
  await page.mouse.click(width / 2, height / 2);                            // stops, and does nothing else
  await expect(button(page, '한 줄 남기기')).toBeVisible(); await expect(button(page, '건너뛰기')).toBeHidden();
  const a = (await picture(page).boundingBox())!; await page.waitForTimeout(500); expect(await picture(page).boundingBox()).toEqual(a);
  await expect(status(page)).toHaveText('종이들이 그림으로 모이고 있어요.'); await expect(button(page, '떼어 내기')).toBeHidden();
  await page.mouse.move(width / 2, height / 2); await page.mouse.down(); await page.mouse.move(width / 2 + 60, height / 2, { steps: 4 }); await page.mouse.up();
  await expect.poll(async () => (await picture(page).boundingBox())!.x).toBeGreaterThan(a.x + 30);

  // the scene can be seen again, and skipping leads straight to the picture
  await button(page, '내 한 줄').click(); await button(page, '그림에서 찾기').click(); await button(page, '건너뛰기').click();
  await expect(status(page)).toHaveText('까치와 호랑이 그림 한 폭이 보여요.', { timeout: 400 });
  await ringed(page); await button(page, '병풍 전체 보기').click(); await expect(status(page)).toHaveText(/^여섯 폭 병풍이 모두/); await ringed(page);
});

test('with reduced motion only the result is there, on every panel', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const clips: string[] = []; page.on('request', r => { if (r.url().includes('/motion/')) clips.push(r.url()); });
  const all: [string, RegExp][] = [['까치와 호랑이', /까치.*호랑이/], ['새해 해돋이', /봉우리/], ['붉은 양', /붉은 양/], ['복주머니', /복주머니/], ['방패연', /방패연/], ['매화와 달항아리', /달항아리/]];
  for (const [i, [title, alt]] of all.entries()) {
    await pin(page, i ? title : undefined, !i);
    await expect(status(page)).toHaveText(`${title} 그림 한 폭이 보여요.`, { timeout: 500 });
    await expect(live(page)).toContainText(`‘${title}’ 그림의 한 조각이 됐어요`); await expect(picture(page, alt)).toBeInViewport({ ratio: 0.9999 });          // all of it, but for the rounding of the browser
    await ringed(page); await button(page, '닫기').click();
  }
  expect(clips).toEqual([]);
});

test('without the clip the scene is complete with the still picture', async ({ page }) => {
  await page.route('**/motion/*', r => r.abort()); await page.clock.install();
  await pin(page); await page.clock.runFor(12_000);                        // the whole scene, without sitting through it: the first test does that
  await expect(button(page, '닫기')).toBeVisible();
  await expect(page.getByText('내 한 줄이 ‘까치와 호랑이’ 그림의 한 조각이 됐어요.', { exact: true })).toBeVisible(); await ringed(page);
  const now = await shot(page), b = (await picture(page).boundingBox())!;
  const png = await page.evaluate(async () => {
    const i = new Image(); i.src = '/art/panel-tiger.webp'; await i.decode(); const c = document.createElement('canvas'); c.width = 72; c.height = 128;
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 72, 128); return c.toDataURL().split(',')[1];
  });
  expect(similarity(shrink(now, b, 72, 128), readPng(Buffer.from(png, 'base64')))).toBeGreaterThan(0.9);
});

test('on the whole screen the six pictures move one after the other, from one video that comes only when needed', async ({ page }) => {
  const clips: string[] = []; page.on('request', r => { if (r.url().includes('/motion/')) clips.push(r.url()); });
  // The film is turned by hand here, picture by picture: what is seen at which second of it does not depend on how fast the machine is.
  // That it runs by itself is seen in the first test.
  await page.addInitScript(() => {
    const film = new Set<HTMLVideoElement>(); Object.assign(window, { film });
    HTMLMediaElement.prototype.play = async function () { film.add(this as HTMLVideoElement); };
  });
  await page.goto('/demo/'); await page.locator('#app[data-panels=ready]').waitFor(); expect(clips).toEqual([]);
  await button(page, '그림 보기').click(); await button(page, '병풍 전체').click();
  await expect(status(page)).toHaveText(/^여섯 폭 병풍이 모두/);
  const turnTo = async (second: number) => {
    await page.evaluate(second => new Promise<void>(done => {
      const [v] = (window as unknown as { film: Set<HTMLVideoElement> }).film; let there = false;
      v.requestVideoFrameCallback(() => { there = true; }); v.currentTime = second;
      const look = () => { if (there && !v.seeking) requestAnimationFrame(() => requestAnimationFrame(() => done())); else setTimeout(look, 10); }; look();
    }), second);
  };
  await page.waitForFunction(() => (window as unknown as { film: Set<unknown> }).film.size > 0);
  await turnTo(0.02); await expect(live(page)).toContainText('차례로 움직여요');
  const names = ['새해 해돋이', '까치와 호랑이', '붉은 양', '복주머니', '방패연', '매화와 달항아리'], all = page.getByRole('group', { name: '병풍 여섯 폭' });
  const measure = () => Promise.all(names.map(async n => (await all.getByRole('button', { name: n }).boundingBox())!));
  let boxes = await measure(); for (let last = ''; last !== JSON.stringify(boxes); boxes = await measure()) { last = JSON.stringify(boxes); await page.waitForTimeout(60); }
  const part = (b: Box, y: number, h: number): Box => ({ x: b.x + b.width * 0.08, y: b.y + b.height * y, width: b.width * 0.84, height: b.height * h });
  await page.waitForTimeout(400);                                          // the film has faded in; it shows the still paintings
  const still = await shot(page), began: (number | undefined)[] = names.map(() => undefined);
  for (let second = 1; second < 20 && began.includes(undefined); second++) {
    await turnTo(second); const now = await shot(page);
    boxes.forEach((b, i) => {
      const change = (box: Box, w: number, h: number) => {                 // the strongest change of any spot: a petal is small
        const [a, c] = [shrink(now, box, w, h), shrink(still, box, w, h)]; return Math.max(...Array.from(a.rgb, (v, k) => Math.abs(v - c.rgb[k])));
      };
      if (change(part(b, 0.06, 0.8), 12, 22) > 0.2) began[i] ??= second;
      // nothing spills over from a neighbour; only the petals really fall past the stripes at the bottom
      if (i < 5) expect(change(part(b, 0.945, 0.02), 6, 1), names[i]).toBeLessThan(0.05);
    });
  }
  test.info().annotations.push({ type: 'movement begins', description: began.join(' ') });
  // strictly one after the other, by the seconds of the film
  expect(began).not.toContain(undefined); expect(began).toEqual([...new Set(began)].sort((a, b) => a! - b!));
  expect(clips).toHaveLength(1); expect(await page.evaluate(() => (window as unknown as { film: Set<unknown> }).film.size)).toBe(1);
});

test('the wall is drawn once for every picture on the screen, not twice', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { drawn: Map<number, number> }; w.drawn = new Map(); const { clear } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.clear = function (mask) { const t = Number(document.timeline.currentTime); w.drawn.set(t, (w.drawn.get(t) ?? 0) + 1); clear.call(this, mask); };
  });
  await pin(page); await page.locator('#app[data-panels=ready]').waitFor(); await page.evaluate(() => (window as unknown as { drawn: Map<number, number> }).drawn.clear());
  await expect(live(page)).toContainText('눈을 깜빡이고', { timeout: 30_000 }); await page.waitForTimeout(1500);
  const often = await page.evaluate(() => [...(window as unknown as { drawn: Map<number, number> }).drawn.values()]); expect(often.length).toBeGreaterThan(40); expect(often.filter(n => n > 1).length).toBe(0);
});

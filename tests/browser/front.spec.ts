// The first page: what one sees before reading anything, and that it is whole without a film, without movement and without an answer of the server.
import { PNG } from 'pngjs';
import { decide, shown, write } from './lines';
import { expect, test, type Page } from './test';

const link = (page: Page, name: string) => page.getByRole('link', { name }), WAYS = ['바로 한 줄 쓰기', '마을 둘러보기', '데모 보기'];
const count = (page: Page) => page.locator('#count'), whose = (page: Page) => page.getByText('민원을 접수하는 곳이 아니에요'), still = (page: Page) => page.getByRole('button', { name: '움직임 멈추기' });
const SIZES = [[280, 653], [360, 640], [390, 664], [390, 844], [768, 1024], [844, 390], [1024, 768], [1440, 900], [1920, 1080], [2560, 1080]];
/** the picture is there, and not just its place */
const picture = (page: Page) => expect.poll(() => page.getByRole('img', { name: /한옥 대문/ }).evaluate((i: HTMLImageElement) => i.complete ? i.naturalWidth : 0)).toBeGreaterThan(200);
const moving = (page: Page) => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length);

test.describe('at every size', () => {
  test.skip(({ isMobile }) => isMobile, 'goes through the sizes by itself');

  test('all is in the first view: three ways of clearly different weight, and whose page this is', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/'); await picture(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height }); const at = `${width} x ${height}`, boxes = [];
      for (const name of WAYS) { await expect(link(page, name), at).toBeInViewport({ ratio: 1 }); boxes.push((await link(page, name).boundingBox())!); }
      await expect(whose(page), at).toBeInViewport({ ratio: 1 });
      const [first, second, third] = boxes.map(b => b.width * b.height), letters = await Promise.all(WAYS.map(name => link(page, name).evaluate(e => parseFloat(getComputedStyle(e).fontSize))));
      expect(first / second, at).toBeGreaterThan(1.4); expect(second / third, at).toBeGreaterThan(1.4); expect(letters[0] / letters[1], at).toBeGreaterThan(1.3); expect(Math.min(...boxes.map(b => b.height)), at).toBeGreaterThanOrEqual(44);
      // title, sentence and ways do not lie on each other
      const edge = (name: string) => page.locator(name).evaluate(e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }), [title, sentence, ways] = [await edge('h1'), await edge('header p'), await edge('nav')];
      expect(title[1], at).toBeLessThanOrEqual(sentence[0] + 1); expect(sentence[1], at).toBeLessThanOrEqual(ways[0] + 1);
    }
  });

  test('title and sentence stand out from the picture behind them', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/'); await picture(page);
    const light = (r: number, g: number, b: number) => [r, g, b].map(c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
    for (const [width, height] of SIZES) for (const name of ['h1', 'header p']) {
      await page.setViewportSize({ width, height }); const words = page.locator(name), ink = (await words.evaluate(e => getComputedStyle(e).color)).match(/\d+/g)!.map(Number);
      const clip = await words.evaluate(e => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
      const hide = await page.addStyleTag({ content: 'header :is(h1, p) { color: transparent !important; }' }), { data } = PNG.sync.read(await page.screenshot({ clip })); await hide.evaluate(e => (e as Element).remove());
      const all: number[] = []; for (let i = 0; i < data.length; i += 4) all.push(light(data[i], data[i + 1], data[i + 2])); all.sort((a, b) => a - b);
      const dark = all[Math.floor(all.length * .01)], own = light(ink[0], ink[1], ink[2]); expect.soft((dark + .05) / (own + .05), `${name}, ${width} x ${height}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test.describe('how many lines there are', () => {
  test.use({ ownServer: {} });
  test('counts what is approved and nothing else, and has fitting words for a beginning', async ({ page, request }) => {
    await page.goto('/'); await expect(count(page)).toHaveText('첫 한 줄을 기다리고 있어요');
    await write(request, '아직 아무도 확인하지 않은 글이에요'); await page.reload(); await expect(count(page)).toHaveText('첫 한 줄을 기다리고 있어요');
    const line = await shown(request, '서류를 한 번만 내고 싶어요'); await page.reload(); await expect(count(page)).toHaveText('이제 막 한 줄 1개가 모였어요');
    await decide(request, line.id, 'hidden'); await page.reload(); await expect(count(page)).toHaveText('첫 한 줄을 기다리고 있어요');
  });
  test('many', async ({ page }) => {
    await page.route('**/api/state', r => r.fulfill({ json: { open: true, until: 0, lines: 1284 } })); await page.goto('/'); await expect(count(page)).toHaveText('지금까지 한 줄 1,284개가 모였어요');
  });
});

test('whole without an answer of the server', async ({ page }) => {
  await page.route('**/api/**', r => r.abort()); await page.goto('/'); await picture(page); await expect(count(page)).toBeHidden(); for (const name of WAYS) await expect(link(page, name)).toBeVisible();
});

test('what moves by itself can be stopped, and does not begin where less movement is wished for', async ({ page }) => {
  await page.goto('/'); await expect.poll(() => moving(page)).toBeGreaterThan(0); await still(page).click(); await expect(still(page)).toHaveAttribute('aria-pressed', 'true'); expect(await moving(page)).toBe(0);
  await page.reload(); await expect(still(page)).toHaveAttribute('aria-pressed', 'true'); expect(await moving(page)).toBe(0); await still(page).click(); await expect.poll(() => moving(page)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await picture(page); await expect(still(page)).toBeHidden(); expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test.describe('the film', () => {
  /** as if its address were written into index.html; any film of ours will do */
  const withFilm = async (page: Page, address: string) => {
    const asked: string[] = []; page.on('request', r => { if (r.url().endsWith('.mp4')) asked.push(new URL(r.url()).pathname); });
    await page.route(url => url.pathname === '/', async r => { const answer = await r.fetch(); await r.fulfill({ response: answer, body: (await answer.text()).replace('data-film-wide=""', `data-film-wide="${address}"`).replace('data-film-tall=""', `data-film-tall="${address}"`) }); }); return asked;
  };
  const video = (page: Page) => page.locator('#view video');
  test('plays over the picture without a sound, and stops with everything else', async ({ page }) => {
    await withFilm(page, '/motion/screen.mp4'); await page.goto('/'); await expect(page.locator('#view')).toHaveClass(/playing/);
    expect(await video(page).evaluate((v: HTMLVideoElement) => [v.muted, v.loop, v.playsInline, v.paused])).toEqual([true, true, true, false]); await expect(video(page)).toHaveCSS('opacity', '1');
    await still(page).click(); await expect(video(page)).toHaveCount(0); await picture(page); await expect(page.locator('.lantern').first()).toBeVisible(); await still(page).click(); await expect(page.locator('#view')).toHaveClass(/playing/);
  });
  test('is not even asked for where less movement is wished for', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' }); const asked = await withFilm(page, '/motion/screen.mp4'); await page.goto('/', { waitUntil: 'networkidle' }); await picture(page); expect(asked).toEqual([]); await expect(video(page)).toHaveCount(0);
  });
  test('leaves the picture when it cannot come', async ({ page }) => {
    const asked = await withFilm(page, '/gate/not-there.mp4'); await page.goto('/', { waitUntil: 'networkidle' }); await picture(page); expect(asked).toContain('/gate/not-there.mp4'); await expect(page.locator('#view')).not.toHaveClass(/playing/); await expect(page.locator('.lantern').first()).toBeVisible();
  });
});

test('every page that is shared shows the gate, and says what it is itself', async ({ page, request }) => {
  const meta = (name: string) => page.locator(`meta[property="og:${name}"]`).getAttribute('content'), titles = new Set<string>();
  for (const path of ['/write/', '/wall/', '/village/', '/changes/']) {
    await page.goto(path); titles.add((await meta('title'))!); expect(await meta('title')).toBe(await page.title()); expect(await meta('description')).toBe(await page.locator('meta[name=description]').getAttribute('content'));
    expect(await meta('url')).toMatch(new RegExp(`^https://[^/]+${path}$`)); expect(await meta('image:alt')).toContain('한옥 대문'); const picture = await request.get(new URL((await meta('image'))!).pathname); expect(picture.headers()['content-type'], path).toBe('image/jpeg');
  }
  expect(titles.size).toBe(4);
});

test('a shared link shows the gate with the title; what made it is said', async ({ page, request }) => {
  await page.goto('/'); const meta = (name: string) => page.locator(`meta[property="og:${name}"]`).getAttribute('content');
  expect(await meta('title')).toBe('한 줄로 그리는 새해'); expect(await meta('image:alt')).toMatch(/한옥 대문.*한 줄로 그리는 새해/); const address = new URL((await meta('image'))!); expect(address.protocol).toBe('https:');
  const answer = await request.get(address.pathname); expect(answer.headers()['content-type']).toBe('image/jpeg');
  const size = await page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight].map(String); }, address.pathname); expect(size).toEqual([await meta('image:width'), await meta('image:height')]);
  await expect(page.getByText('그림은 생성형 AI로 만들었어요')).toBeVisible(); await link(page, '만든 재료 보기').click(); await expect(page).toHaveURL('/licenses.html');
});

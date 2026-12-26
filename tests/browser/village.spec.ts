import { FREE, PLACES, TAKEN } from '../../src/village/plan';
import { Ground, type Point } from '../../src/village/walk';
import { expect, test, type Page } from './test';

const ground = new Ground(FREE, TAKEN), names = PLACES.map(p => p.name);
/** what is said of the screen and the lanterns in the yard before anybody has written, see yard.spec.ts */
const FIRST_DAY = ' 병풍에는 아직 글이 없어요. 첫 한 줄을 기다려요. 청사초롱은 아직 켜지지 않았어요. 글에 ‘나도요’를 누르면 초롱이 켜져요.';
const button = (page: Page, name: string) => page.getByRole('navigation', { name: '장소' }).getByRole('button', { name }), status = (page: Page) => page.getByRole('status');
/** where the sheep stands on the plan */
const at = (page: Page) => page.locator('#scene').evaluate(c => (c as HTMLCanvasElement).dataset.at!.split(' ').map(Number)) as Promise<Point>;
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
async function open(page: Page, path = '/village/') { await page.goto(path); await page.locator('#village:not([aria-busy])').waitFor(); }
const arrive = async (page: Page, name: string) => { await expect(button(page, name)).toHaveAttribute('aria-current', 'location', { timeout: 30_000 }); };

test('the place buttons lead to all three places, and each arrival is said', async ({ page }) => {
  await open(page); await expect(button(page, '대문')).toHaveAttribute('aria-current', 'location');
  for (const name of ['마당', '사랑방', '대문']) {
    await button(page, name).click(); await expect(status(page)).toHaveText(new RegExp(`^${name}으로 가고 있어요`)); await arrive(page, name); await expect(status(page)).toHaveText(new RegExp(`^${name}.* 왔어요`));
    await expect(page.locator('[aria-current]')).toHaveCount(1); expect(far(await at(page), PLACES.find(p => p.name === name)!.spot)).toBeLessThan(0.05);
  }
});

test('with the keyboard alone: to every place, and out to writing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page); const pressed: string[] = [];
  for (let i = 0; i < 9; i++) {
    await page.keyboard.press('Tab'); const name = await page.evaluate(() => document.activeElement!.closest('nav') && document.activeElement!.textContent); if (!name) continue;
    await page.keyboard.press('Enter'); await arrive(page, name); await expect(page.locator(':focus')).toHaveText(name); pressed.push(name);
  }
  expect(pressed).toEqual(names); await page.locator('body').press('Shift+Tab'); await page.getByRole('link', { name: '바로 한 줄 쓰기' }).press('Enter'); await expect(page).toHaveURL('/write/');
});

test('the gate offers the way in; its button does not take the focus away with it', async ({ page }) => {
  await open(page); const enter = page.getByRole('button', { name: '마당으로 들어가기' }); await enter.focus(); await page.keyboard.press('Enter'); await expect(enter).toBeHidden(); await expect(button(page, '마당')).toBeFocused(); await arrive(page, '마당'); await expect(enter).toBeHidden();
  await button(page, '대문').click(); await arrive(page, '대문'); await expect(enter).toBeVisible();
});

test('the sheep walks to where the ground is pressed, and after the finger that is held down', async ({ page }) => {
  await open(page); const { width, height } = page.viewportSize()!, start = await at(page);
  await page.mouse.click(width * 0.2, height * 0.72); await expect.poll(async () => (await at(page))[0], { message: 'to the left' }).toBeLessThan(start[0] - 1); await arrive(page, '대문'); const left = await at(page);
  await page.mouse.move(width * 0.5, height * 0.72); await page.mouse.down(); for (let i = 0; i < 12; i++) { await page.mouse.move(width * (0.5 + i * 0.03), height * 0.72); await page.waitForTimeout(120); } await page.mouse.up();
  await expect.poll(async () => (await at(page))[0], { message: 'to the right' }).toBeGreaterThan(left[0] + 1);
});

test('arrow keys walk, and nothing leads through walls, the house or what stands there', async ({ page }) => {
  await open(page); const seen: Point[] = [];
  const walk = async (key: string, ms: number) => { await page.keyboard.down(key); for (let t = 0; t < ms; t += 100) { await page.waitForTimeout(100); seen.push(await at(page)); } await page.keyboard.up(key); };
  await walk('ArrowRight', 1500); await walk('ArrowUp', 2500); expect((await at(page))[1], 'stopped by the wall beside the gate').toBeGreaterThan(2);
  await button(page, '마당').click(); await arrive(page, '마당'); await walk('ArrowUp', 2500); expect((await at(page))[1], 'stopped by the mat').toBeGreaterThan(-11.3); await walk('ArrowRight', 1500);
  await button(page, '사랑방').click(); await arrive(page, '사랑방'); await walk('ArrowRight', 1500); await walk('ArrowUp', 1500); await walk('ArrowLeft', 2000); await expect(button(page, '사랑방')).toHaveAttribute('aria-current', 'location');
  for (const p of seen) expect(ground.isFree(p) || ground.isFree([p[0] + 0.01, p[1] + 0.01]) || ground.isFree([p[0] - 0.01, p[1] - 0.01]), String(p)).toBe(true);
});

test('with less motion the sheep is there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page);
  for (const p of [PLACES[2], PLACES[0], PLACES[1]]) {
    // in the same moment, before anything could have moved
    const [there, said] = await button(page, p.name).evaluate(b => { (b as HTMLElement).click(); return [(document.getElementById('scene') as HTMLCanvasElement).dataset.at, document.getElementById('status')!.textContent] as const; });
    expect(there!.split(' ').map(Number)).toEqual(p.spot); expect(said).toBe(p.told + (p.id === 'yard' ? FIRST_DAY : ''));
  }
  const before = await at(page); await page.keyboard.press('ArrowLeft'); expect(far(before, await at(page))).toBeCloseTo(0.5, 1);
});

test('writing is one press away at every place, and an address leads right to a place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page, '/village/#yard'); await arrive(page, '마당');
  for (const name of names) { await button(page, name).click(); await expect(page.getByRole('link', { name: '바로 한 줄 쓰기' })).toBeInViewport({ ratio: 1 }); }
  await page.getByRole('link', { name: '바로 한 줄 쓰기' }).click(); await expect(page).toHaveURL('/write/');
});

test('the first look is light, comes from here alone, and brings no code for models that are not there', async ({ page, baseURL, isMobile }) => {
  const all: { url: string; size: number; body: string }[] = [], done: Promise<void>[] = [];
  page.on('requestfinished', r => done.push((async () => { const answer = await r.response(), script = r.url().endsWith('.js'); all.push({ url: r.url(), size: (await r.sizes()).responseBodySize, body: script ? await answer!.text() : '' }); })()));
  await open(page); await page.waitForLoadState('networkidle'); await Promise.all(done);
  expect(all.reduce((n, r) => n + r.size, 0)).toBeLessThan(3e6); expect(all.filter(r => !r.url.startsWith(baseURL!) && !/^(data|blob):/.test(r.url))).toEqual([]);
  expect(all.some(r => r.body.includes('WebGLRenderer'))).toBe(true); expect(all.filter(r => r.body.includes('KHR_draco_mesh_compression')).map(r => r.url)).toEqual([]);
  const triangles = Number((await page.locator('#scene').getAttribute('data-drawn'))!.split(' ')[1]); if (isMobile) expect(triangles).toBeLessThan(25_000); else expect(triangles).toBeGreaterThan(25_000);
});

for (const [when, state] of [['on the first day', undefined], ['with many lanterns and full screens', { open: true, until: 9e15, lines: 2100, metoo: 12345, filling: 3, screens: [1, 2, 3], full: [1, 2], perScreen: 738 }]] as const) test(`nothing covers anything else on any size of window, ${when}`, async ({ page, isMobile }) => {
  test.skip(isMobile, 'goes through all sizes by itself'); await page.emulateMedia({ reducedMotion: 'reduce' }); if (state) await page.route('**/api/state', r => r.fulfill({ json: state })); await open(page); await expect(page.locator('#deed > *')).toHaveCount(state ? 2 : 1);
  for (const [width, height, letters] of [[280, 640, 1], [320, 568, 1], [360, 640, 1], [390, 844, 1], [667, 375, 1], [844, 390, 1], [820, 1180, 1], [1440, 900, 1], [2560, 1080, 1], [280, 640, 2], [390, 844, 2], [1440, 900, 2]]) {
    await page.setViewportSize({ width, height }); await page.evaluate(n => { document.documentElement.style.fontSize = `${n * 100}%`; }, letters);
    for (const name of names) {
      await button(page, name).click(); await page.waitForTimeout(60);
      expect.soft(await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('.slip, header .write, .hint, .deed > *, nav button')].filter(e => e.checkVisibility()).map(e => ({ name: e.textContent!.trim().slice(0, 12), e, r: e.getBoundingClientRect() }));
        const found = all.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map(a => `${a.name} sticks out`); if (document.documentElement.scrollWidth > innerWidth) found.push('the page is too wide');
        found.push(...[...document.querySelectorAll<HTMLElement>('main a, main button')].filter(e => e.checkVisibility() && e.getBoundingClientRect().height < 44).map(e => `${e.textContent} is too low to press`));
        all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) found.push(`${a.name} and ${b.name}`); })); return found;
      }), `${width} x ${height}, letters ${letters}, ${name}`).toEqual([]);
    }
  }
});

test('when the picture is taken away, the page says so and leads on', async ({ page }) => {
  await open(page); await page.locator('#scene').evaluate(c => (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.getByRole('heading', { name: '마을 그림이 멈췄어요' })).toBeVisible(); await expect(page.getByRole('button', { name: '다시 열기' })).toBeVisible(); await page.getByRole('link', { name: '쉬운 화면으로 가기' }).click(); await expect(page).toHaveURL('/write/');
});

test('a finger that begins on something only leads the sheep; a short press opens it', async ({ page }) => {
  await page.route('**/api/state', r => r.fulfill({ json: { open: true, until: 9e15, lines: 900, metoo: 0, filling: 2, screens: [1, 2], full: [1], perScreen: 738 } }));
  const { width, height } = page.viewportSize()!, wide = width > height, dialog = page.getByRole('dialog');
  // the folding screen fills the middle of the yard, the sheets the wall of the study, a full screen stands beside the gate
  const things: [string, number, number][] = [['yard', wide ? 0.4 : 0.27, wide ? 0.47 : 0.53], ['study', wide ? 0.566 : 0.61, wide ? 0.428 : 0.498], ['gate', wide ? 0.78 : 0.975, wide ? 0.6 : 0.61]];
  for (const [place, x, y] of things) {
    await page.goto('about:blank'); await open(page, `/village/#${place}`); await page.waitForTimeout(1200); const before = await at(page);
    await page.mouse.move(width * x, height * y); await page.mouse.down(); await page.waitForTimeout(80); expect(far(before, await at(page)), `${place}: nothing yet`).toBeLessThan(0.05);
    for (let i = 1; i <= 6; i++) { await page.mouse.move(width * (x + (x > 0.5 ? -0.04 : 0.04) * i), height * (y + 0.03 * i)); await page.waitForTimeout(100); } await page.mouse.up(); await page.waitForTimeout(300);
    await expect(page).toHaveURL(/\/village\//); await expect(dialog).toHaveCount(0); expect(far(before, await at(page)), `${place}: it has followed`).toBeGreaterThan(0.2);
  }
  await page.goto('about:blank'); await open(page, '/village/#study'); await page.waitForTimeout(600); await page.mouse.click(width * things[1][1], height * things[1][2]); await expect(dialog).toBeVisible();
});

test('a press on the sky, the lanterns or a wall sends nobody anywhere', async ({ page }) => {
  const { width, height } = page.viewportSize()!;
  for (const [place, y] of [['gate', 0.12], ['gate', 0.2], ['gate', 0.3], ['yard', 0.05], ['yard', 0.12]] as const) for (const x of [0.15, 0.5, 0.75]) {
    if (place === 'gate' && x > 0.7 && width > height && y > 0.12) continue;                          // there the house can be seen, and a press on it leads there
    await page.goto('about:blank'); await open(page, `/village/#${place}`); await page.waitForTimeout(150); const before = await at(page); await page.evaluate(([x, y]) => { const s = document.getElementById('stage')!; for (const type of ['pointerdown', 'pointerup']) s.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, isPrimary: true, pointerId: 1, bubbles: true })); }, [width * x, height * y]).catch(() => {});
    await page.waitForTimeout(500); expect.soft(far(before, await at(page)), `${place}, ${x} ${y}`).toBeLessThan(0.05);
  }
});

test('an arrow key that is let go at once leaves the village as it was', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no keyboard'); await open(page, '/village/#yard'); await page.waitForTimeout(500);
  for (let i = 0; i < 5; i++) { await page.evaluate(() => { for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { key: 'ArrowLeft', cancelable: true })); }); await page.waitForTimeout(120); await expect(button(page, '마당')).toHaveAttribute('aria-current', 'location'); await expect(page.locator('#deed')).toBeVisible(); }
});

test('after the picture is lost the arrow keys scroll the page that takes its place', async ({ page, isMobile }) => {
  test.skip(isMobile, 'no keyboard'); await page.setViewportSize({ width: 640, height: 300 }); await open(page); await page.locator('#scene').evaluate(c => (c as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  const title = page.getByRole('heading', { name: '마을 그림이 멈췄어요' }); await expect(title).toBeVisible(); await title.click(); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown'); await expect.poll(() => page.locator('#village').evaluate(v => v.scrollTop)).toBeGreaterThan(60);
});

test('whoever leaves for any page and comes back stands where he was', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page); await button(page, '사랑방').click(); await arrive(page, '사랑방'); await page.getByRole('link', { name: '바로 한 줄 쓰기' }).click(); await expect(page).toHaveURL('/write/');
  await page.goBack(); await page.locator('#village:not([aria-busy])').waitFor(); await arrive(page, '사랑방'); expect(far(await at(page), PLACES[2].spot)).toBeLessThan(0.05);
});

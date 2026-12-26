import { expect, test, type Page } from './test';

/** Pages without 3D: they load none of its code. A new page goes into one of the two lists. */
const FLAT = ['/', '/write/', '/changes/', '/admin/', '/privacy/', '/licenses.html', '/nowhere/'], DEEP = ['/demo/', '/wall/', '/village/'];
const THREE = /WebGLRenderer|onnx/;

/** Opens a page and gives all it asked for, with what came. */
async function visit(page: Page, path: string) {
  const all: { url: string; type: string; body: Promise<string> }[] = [];
  page.on('response', r => { const type = r.headers()['content-type'] ?? ''; all.push({ url: r.url(), type, body: /javascript/.test(type) ? r.text() : Promise.resolve('') }); });
  await page.goto(path, { waitUntil: 'networkidle' }); return all;
}

for (const path of FLAT) test(`${path} works without the code for 3D and fits on every window`, async ({ page, baseURL }) => {
  const all = await visit(page, path); await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect((await Promise.all(all.map(r => r.body))).filter(code => THREE.test(code))).toEqual([]); expect(all.filter(r => !r.url.startsWith(baseURL!))).toEqual([]);
  for (const width of [280, 320, 390, 1440]) for (const letters of ['100%', '200%']) {
    await page.setViewportSize({ width, height: 640 }); await page.evaluate(size => { document.documentElement.style.fontSize = size; }, letters);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width} wide, letters ${letters}`).toBeLessThanOrEqual(0);
    for (const link of await page.getByRole('main').getByRole('link').all()) { await link.scrollIntoViewIfNeeded(); await expect(link).toBeInViewport({ ratio: 0.99 }); expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44); }
  }
});
for (const path of DEEP) test(`${path} does load it`, async ({ page }) => {
  expect((await Promise.all((await visit(page, path)).map(r => r.body))).some(code => THREE.test(code))).toBe(true);           // or the check above looks for the wrong thing
});

test('letters grow with the setting of the browser and are never small', async ({ page }) => {
  for (const path of [...FLAT, '/village/', '/wall/']) {
    await page.goto(path, { waitUntil: 'networkidle' }); const sizes = () => page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>('main :is(p, li, a, button, summary, pre, label)')].filter(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.textContent!.trim() && e.getBoundingClientRect().width > 1 && !e.closest('.texts, .panels, #flags'));
      return all.map(e => ({ name: `${e.tagName} ${e.textContent!.trim().slice(0, 20)}`, px: parseFloat(getComputedStyle(e).fontSize), text: !e.matches('pre') }));
    }), usual = await sizes(); expect(usual.length, path).toBeGreaterThan(1); expect(usual.filter(s => s.px < (s.text ? 16.99 : 13.99)).map(s => `${path} ${s.name}: ${s.px}`)).toEqual([]);
    if (path === '/licenses.html') { await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); expect((await sizes()).map(s => s.px)).toEqual(usual.map(s => s.px * 2)); }
  }
});

test('from the first page to writing, to the village and to the demo, and from the demo to the real thing', async ({ page }) => {
  const go = (name: string) => page.getByRole('link', { name }).click(), title = (name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.goto('/'); await go('바로 한 줄 쓰기'); await expect(page).toHaveURL('/write/'); await title('바로 한 줄 쓰기'); await go('처음으로');
  await go('마을 둘러보기'); await expect(page).toHaveURL('/village/'); await title('마을 둘러보기'); await go('처음으로');
  await go('데모 보기'); await expect(page).toHaveURL('/demo/'); await expect(page).toHaveTitle(/^데모/); await expect(page.getByText('데모', { exact: true })).toBeInViewport({ ratio: 1 });
  await go('실제로 참여하기'); await expect(page).toHaveURL('/write/');
});

test('the way out of the demo lies on no picture and no scroll when all of them are seen together', async ({ page, isMobile }) => {
  test.skip(isMobile, 'goes through the sizes by itself'); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/demo/');
  await page.getByRole('button', { name: '그림 보기' }).click(); await page.getByRole('button', { name: '모두 보기' }).click(); await expect(page.getByRole('status')).toHaveText(/^여섯 그림이 모두 보여요/);
  for (const [width, height] of [[360, 640], [390, 844], [667, 375], [780, 360], [844, 390], [820, 1180], [1024, 768], [1440, 900]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(150);
    const under = await page.evaluate(() => { const a = document.querySelector('.demo')!.getBoundingClientRect(); return [...document.querySelectorAll('.panels button, .scroll-names button')].filter(b => { const r = b.getBoundingClientRect(); return Math.min(a.right, r.right) - Math.max(a.left, r.left) > 1 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 1; }).map(b => b.getAttribute('aria-label') ?? b.textContent); });
    expect.soft(under, `${width} x ${height}`).toEqual([]); expect(await page.locator('.panels button, .scroll-names button').count()).toBe(10);
  }
});

test('every page and file comes with the headers of the first phase', async ({ request }) => {
  const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; form-action 'none'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
  for (const path of [...FLAT, ...DEEP, '/icon.png', '/api/state', '/api/nothing']) expect((await request.get(path)).headers(), path).toMatchObject({ 'content-security-policy': POLICY, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
});

test('addresses: one for every page, a page for wrong ones, nothing from outside the folder', async ({ page, request }) => {
  await page.goto('/demo?a=1#b'); await expect(page).toHaveURL('/demo/?a=1#b');
  expect((await page.goto('/nowhere'))!.status()).toBe(404); await page.getByRole('link', { name: '처음으로' }).click(); await expect(page).toHaveURL('/');
  for (const path of ['/..%2fpackage.json', '/%2e%2e/package.json', '/demo/..%2f..%2fpackage.json', '/.env.production']) expect((await request.get(path)).status(), path).toBeGreaterThanOrEqual(400);
});

test('whoever comes again loads only what is new; films can be read in parts', async ({ request }) => {
  const first = await request.get('/art/wall.webp'); expect(first.headers()['cache-control']).toBe('no-cache');
  const again = await request.get('/art/wall.webp', { headers: { 'If-Modified-Since': first.headers()['last-modified'] } }); expect(again.status()).toBe(304); expect((await again.body()).length).toBe(0);
  expect((await request.get('/art/wall.webp', { headers: { 'If-Modified-Since': new Date().toUTCString() } })).status()).toBe(200);           // not the same file: a later one, before going back to an older deployment
  const code = /src="(\/assets\/[^"]+\.js)"/.exec(await (await request.get('/demo/')).text())![1], script = await request.get(code); expect(script.headers()).toMatchObject({ 'cache-control': 'public, max-age=31536000, immutable', 'content-encoding': expect.stringMatching(/br|gzip/) });
  const part = await request.get('/motion/screen.mp4', { headers: { Range: 'bytes=0-99' } }); expect(part.status()).toBe(206); expect((await part.body()).length).toBe(100);
});

test('the demo keeps to its own storage', async ({ page }) => {
  // what the public pages keep, by the names in src/shared/client.ts
  const theirs = { 'saehae-public:lines': JSON.stringify({ own: [{ id: 'real', key: 'k', at: 1 }], metoo: ['other'] }), 'saehae-public:device': 'somebody' };
  await page.addInitScript(kept => { for (const [k, v] of Object.entries(kept)) if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, theirs);
  const button = (name: string | RegExp) => page.getByRole('button', { name }), mine = page.getByRole('list', { name: '내가 붙인 한 줄' }).getByRole('button');
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/demo/'); await button('한 줄 남기기').click(); await expect(mine).toHaveCount(0);
  await button(/^바람/).click(); await page.getByRole('textbox', { name: '한 줄 쓰기' }).fill('데모에만 남는 한 줄'); await button('붙일 자리 보기').click(); await button('여기에 붙이기').click(); await expect(mine).toHaveCount(1);
  const kept = await page.evaluate(() => ({ ...localStorage })); expect(kept).toMatchObject(theirs);
  expect(Object.entries(kept).filter(([, v]) => v.includes('데모에만')).map(([k]) => k)).toEqual(['saehae-hanjul:lines']);
  expect(Object.keys(kept).filter(k => !k.startsWith('saehae-hanjul:'))).toEqual(expect.arrayContaining(Object.keys(theirs))); expect(Object.keys(kept).filter(k => k.startsWith('saehae-public:'))).toHaveLength(2);
});

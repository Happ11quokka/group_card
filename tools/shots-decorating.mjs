// Screenshots of the desk of the public wall, of a paper on its way to its place, of threads and of a lit topic, for looking at by eye. Writes and
// approves lines, so only for a server with a database of its own.
// usage: npm run build && NODE_ENV=test ADMIN_PASSWORD=shots PORT=4318 npm start &   then   node tools/shots-decorating.mjs http://localhost:4318 <existing dir>
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
const [url, dir] = process.argv.slice(2), DOG = 'tests/browser/photos/dog-lying-with-place.jpg';
const browser = await chromium.launch({ channel: 'chrome' }), errors = [], { request } = await browser.newContext({ baseURL: url });
const ok = async a => { if (!a.ok()) throw new Error(`${a.status()} ${await a.text()}`); return a; };
const shown = async (text, more = {}) => {
  const l = await (await ok(await request.post('/api/lines', { headers: { 'X-Device': randomUUID() }, data: { text, paper: 'yellow', form: 'memo', stickers: [], key: randomUUID(), ...more } }))).json();
  await ok(await request.post(`/api/admin/lines/${l.id}`, { data: { status: 'shown' } })); return l;
};
await ok(await request.post('/api/admin/login', { data: { password: 'shots' } }));
const stuck = (kind, x, y, rot = 0.1) => ({ kind, x, y, size: 0.3, rot });
const first = await shown('주차하고 나니 상담이 끝나 있었어요 #주차', { paper: 'blue', mind: '불편', stickers: [stuck('tiger', 0.2, 0.85), stuck('magpie', 0.85, 0.12, -0.2)] });
for (const [i, text] of ['같은 서류를 창구마다 또 내요', '주차장이 늘 모자라요 #주차', '새해에는 한 번에 끝나는 민원', '등본은 이제 휴대폰으로 받고 싶어요', '안내문이 너무 어려워요', '저도 주차가 힘들어요 #주차', '무인발급기 글자를 크게'].entries()) await shown(text, i % 3 ? {} : { replyTo: first.id });
await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true], ['tiny', 280, 640, 2, true], ['side', 844, 390, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch, reducedMotion: 'reduce' }), page = await context.newPage();
  page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`)); page.on('pageerror', e => errors.push(`${name}: ${e}`));
  const shot = async (n, wait = 350) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${dir}/${name}-${n}.png` }); }, up = () => page.locator('#app[data-panels=ready][data-lines=ready]').waitFor(), press = s => page.locator(s).first().evaluate(b => b.click());
  await page.goto(`${url}/write/`); await page.fill('#text', '산책하다가 등본도 떼고 싶어요 #산책'); await page.locator('.decorate').scrollIntoViewIfNeeded(); await shot('1-easy');
  await page.locator('.decorate a').click(); await page.locator('.desk:not([hidden])').waitFor(); await shot('2-desk', 900);
  await press('[data-tray=pieces]'); await press('[data-kind=tiger]'); await press('[data-kind=pouch]'); await shot('3-pieces');
  await press('[data-set=사진]'); await page.locator('#photo-file').setInputFiles(DOG); await page.getByText('배경을 지웠어요.').first().waitFor({ timeout: 60000 }); await shot('4-photo');
  await up(); await page.emulateMedia({ reducedMotion: 'no-preference' }); await press('#desk-go'); await page.locator('.held').waitFor(); for (const i of [1, 2, 3, 4]) await shot(`5-flight-${i}`, 500); await page.locator('#notice:not([hidden])').waitFor(); await shot('6-up'); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.flag.here').waitFor(); const b = await page.locator('.flag.here').boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await shot('7-hand'); await page.keyboard.press('Escape');
  await page.goto(`${url}/wall/?screen=1#${first.id}`); await up(); await shot('8-threads'); await press('#out'); await press('#out'); await shot('9-threads-further'); await page.reload(); await up();
  const c = await page.locator('.flag.here').boundingBox(); await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2); await shot('10-front'); await press('.tag'); await shot('11-lit', 700); await press('#lamp-whole'); await shot('12-lit-whole', 700); await press('#lamp-off');
  await page.goto(`${url}/wall/?screen=1#${first.id}`); await page.reload(); await up(); await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2); await page.getByRole('button', { name: '이어 쓰기' }).click(); await shot('13-answer');
}));
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

// Screenshots of the public wall, for looking at by eye. Writes and approves lines, so only for a server with a database of its own.
// usage: npm run build && NODE_ENV=test ADMIN_PASSWORD=shots PORT=4318 npm start &   then   node tools/shots-together.mjs http://localhost:4318 <existing dir> [how many lines]
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
const [url, dir, many = '12'] = process.argv.slice(2);
const TEXTS = ['같은 서류를 창구마다 또 내요', '주차장이 늘 모자라요', '무인발급기 글자를 크게 해 주시면 부모님도 혼자 하실 수 있어요', '새해에는 한 번에 끝나는 민원', '이십 분을 기다려 전화했는데 다른 부서라고 해서 또 걸었어요', '등본은 이제 휴대폰으로 받고 싶어요', '안내문이 너무 어려워요'];
const browser = await chromium.launch({ channel: 'chrome' }), errors = [], boss = await browser.newContext({ baseURL: url }), { request } = boss;
const ok = async a => { if (!a.ok()) throw new Error(`${a.status()} ${await a.text()}`); return a; };
const post = async (text, more = {}) => { const key = randomUUID(); return { key, ...await (await ok(await request.post('/api/lines', { headers: { 'X-Device': randomUUID() }, data: { text, paper: 'yellow', form: 'memo', stickers: [], key, ...more } }))).json() }; };
await ok(await request.post('/api/admin/login', { data: { password: 'shots' } }));
const looks = ['empty', 'some'];
for (const look of looks) {
  let mine;
  if (look === 'some') {
    for (let i = 0; i < Number(many); i++) { const l = await post(TEXTS[i % TEXTS.length], i % 5 === 3 ? { paper: 'blue', mind: '바람', stickers: [{ kind: 'tiger', x: 0.2, y: 0.85, size: 0.3, rot: 0.2 }] } : {}); await ok(await request.post(`/api/admin/lines/${l.id}`, { data: { status: 'shown' } })); }
    mine = await post('내가 쓴 이 한 줄은 아직 확인 중인 글이에요');
  }
  await Promise.all([['pc', 1440, 900, 1, false], ['phone', 390, 844, 2, true], ['tiny', 280, 640, 2, true]].map(async ([name, width, height, deviceScaleFactor, hasTouch]) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor, hasTouch, isMobile: hasTouch, reducedMotion: 'reduce' });
    page.on('console', m => ['error', 'warning'].includes(m.type()) && errors.push(`${name}: ${m.text()}`)); page.on('pageerror', e => errors.push(`${name}: ${e}`));
    if (mine) await page.addInitScript(o => localStorage.setItem('saehae-public:lines', JSON.stringify({ own: [o], metoo: [] })), { id: mine.id, key: mine.key, at: mine.at });
    const shot = async n => { await page.waitForTimeout(300); await page.screenshot({ path: `${dir}/${name}-${look}-${n}.png` }); }, up = () => page.locator('#app[data-panels=ready]').waitFor();
    await page.goto(`${url}/wall/`); await up(); await shot('1-whole');
    await page.locator('#panels button').nth(1).press('Enter'); await shot('2-picture'); await page.locator('#toggle').click(); await shot('3-near');
    if (!mine) return;
    await page.locator('#notes li button').first().press('Enter'); await shot('4-hand'); await page.keyboard.press('Escape');
    await page.goto(`${url}/wall/?screen=1#${mine.id}`); await page.reload(); await up(); await shot('5-my-line'); await page.locator('#out').click({ force: true }).catch(() => {}); await shot('6-my-line-further');
    if (name === 'pc') { await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.reload(); await up(); await page.waitForTimeout(2300); await shot('7-on-the-way'); }
  }));
}
await browser.close();
if (errors.length) { console.log(errors.join('\n')); process.exitCode = 1; }

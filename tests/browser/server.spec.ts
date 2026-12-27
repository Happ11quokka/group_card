import { expect, test } from './test';
import SLOTS from '../../src/data/slots.json' with { type: 'json' };
import { createServer, connect, type AddressInfo } from 'node:net';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { send, somewhere, write } from './lines';
import { run, TRYING } from './server';

test.beforeEach(({ isMobile }) => test.skip(isMobile, 'nothing here depends on the window'));
const PUBLIC = { ...TRYING, NODE_ENV: 'production', PORT: '0', SECRET: 'x'.repeat(32) };

test('the public server does not start without its settings, and says why', async () => {
  const without = async (settings: object) => { const { said, code, child } = await run({ ...PUBLIC, ...settings }); child.kill(); expect(code, said).toBe(1); return said; };
  expect(await without({})).toMatch(/시작하지 않아요[^]*DATABASE_URL이 없어요/);
  expect(await without({ NODE_ENV: '' })).toContain('DATABASE_URL이 없어요');                          // whoever forgets to say what this is gets no toy database
  // a database that does not answer; the password in its address is not repeated
  const lost = await without({ DATABASE_URL: 'postgres://somebody:hush-hush@127.0.0.1:1/wall', DATABASE_PATIENCE: '1' }); expect(lost).toContain('데이터베이스를 열지 못해'); expect(lost).not.toContain('hush');
  const all = await without({ SECRET: 'short', OPEN_FROM: '2027-01-01', CONTACT: 'nobody', REVIEW_FIRST: 'no', SEARCHABLE: 'yes', DATABASE_PATIENCE: '-1' }); for (const name of ['DATABASE_URL', 'SECRET', 'OPEN_FROM', 'CONTACT', 'REVIEW_FIRST', 'SEARCHABLE', 'DATABASE_PATIENCE']) expect(all).toContain(name);
});

test('a database that does not answer yet is asked again for a while before the server gives up', async () => {
  let asked = 0; const nobody = createServer(s => { asked++; s.destroy(); }).listen(0, '127.0.0.1'); await new Promise(done => nobody.on('listening', done));
  const { said, code } = await run({ ...PUBLIC, DATABASE_URL: `postgres://somebody:hush-hush@127.0.0.1:${(nobody.address() as AddressInfo).port}/wall`, DATABASE_PATIENCE: '2' }); nobody.close();
  expect(code, said).toBe(1); expect(asked).toBeGreaterThan(2); expect(said).toContain('trying again'); expect(said).not.toContain('hush');
});

test('says whether it is up, and answers in plain words when there is nothing', async ({ request }) => {
  expect(await (await request.get('/api/health')).json()).toEqual({ ok: true });
  const nothing = await request.get('/api/nothing'); expect(nothing.status()).toBe(404); expect(await nothing.json()).toEqual({ error: 'missing', message: '찾는 것이 없어요.' });
  expect(nothing.headers()['cache-control']).toBe('no-store');
});

test.describe('with a server of its own', () => {
  test.use({ ownServer: { OPEN_FROM: '2020-01-01T00:00:00+09:00', OPEN_UNTIL: '2999-01-01T00:00:00+09:00' } });
  test('lines are taken only between the two times that are set, without another build', async ({ server, request }) => {
    const state = async () => (await request.get('/api/state')).json();
    expect(await state()).toEqual({ open: true, from: Date.parse('2019-12-31T15:00Z'), until: Date.parse('2998-12-31T15:00Z'), lines: 0, metoo: 0, filling: 1, screens: [], full: [], perScreen: SLOTS.length, contact: 'maker@example.org', storedIn: '시험용 컴퓨터' });
    await server.restart({ OPEN_UNTIL: '2020-02-01T00:00:00+09:00' }); expect(await state()).toMatchObject({ open: false, closed: 'after' });
    await server.restart({ OPEN_FROM: '2998-01-01T00:00:00+09:00', OPEN_UNTIL: '2999-01-01T00:00:00+09:00' }); expect(await state()).toMatchObject({ open: false, closed: 'before' });
  });
});

// What happens when the database goes away needs one that can: a real Postgres, see docs/phase2.md
test.describe('on a real Postgres', () => {
  test.skip(!process.env.TEST_POSTGRES, 'needs TEST_POSTGRES'); test.use({ ownServer: {} });
  test('a connection that breaks in the middle of writing costs that one answer and not the server', async ({ server, request }) => {
    const db = new pg.Client({ connectionString: server.database }); await db.connect(); await db.query('select pg_advisory_lock(20270102)');                 // the server waits for its turn to give out a place
    const sent = send(request, { text: '잃어버릴 뻔한 글' }); let cut = 0;
    await expect.poll(async () => cut ||= (await db.query("select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'")).rowCount ?? 0).toBeGreaterThan(0);
    expect((await sent).status()).toBe(500); expect((await request.get('/api/health')).status()).toBe(200); await db.end();
    await write(request, '그다음 글은 잘 붙어요');
  });
  test('a server that starts before its database waits for it', async ({ server }) => {
    const { hostname, port } = new URL(server.database!), door = createServer(s => { const to = connect(Number(port || 5432), hostname); s.pipe(to).pipe(s); for (const one of [s, to]) one.on('error', () => { s.destroy(); to.destroy(); }); });
    const free = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); }); });
    const url = new URL(server.database!); url.hostname = '127.0.0.1'; url.port = String(free); const up = run({ ...PUBLIC, DATABASE_URL: String(url) }), first = await Promise.race([up, new Promise(done => setTimeout(done, 2500))]); expect(first).toBeUndefined();
    door.listen(free, '127.0.0.1'); const { child, port: at, said } = await up; try { expect(at, said).toBeGreaterThan(0); expect((await fetch(`http://127.0.0.1:${at}/api/health`)).status).toBe(200); } finally { child.kill(); await new Promise(done => child.on('exit', done)); door.close(); }
  });
});

test('no other site can show a page inside its own, and search engines stay out unless they are let in', async ({ request }) => {
  for (const path of ['/', '/write/', '/wall/', '/admin/', '/licenses.html', '/nothing', '/api/state']) { const h = (await request.get(path)).headers(); expect(h['content-security-policy'], path).toContain("frame-ancestors 'none'"); expect(h['x-robots-tag'], path).toBe('noindex'); }
});
test.describe('open to search engines', () => {
  test.use({ ownServer: { SEARCHABLE: '1' } });
  test('one setting lets them find the public pages, never the one of the admin', async ({ request }) => {
    for (const path of ['/', '/write/', '/wall/', '/village/', '/changes/', '/demo/', '/privacy/']) { const a = await request.get(path); expect(a.headers()['x-robots-tag'], path).toBeUndefined(); expect(await a.text(), path).not.toContain('noindex'); }
    for (const path of ['/admin/', '/admin', '/api/state', '/api/lines']) expect((await request.get(path, { maxRedirects: 0 })).headers()['x-robots-tag'], path).toBe('noindex');
  });
});

test.describe('words that are refused', () => {
  test.use({ ownServer: {} });
  test('cost next to nothing, and are not looked at without end', async ({ request }) => {
    const device = randomUUID(), place = somewhere(), from = { 'X-Device': device, 'X-Real-IP': place }, heavy = `${'바이브레이터'.repeat(39)}\u200b`;
    // more letters than any paper has, words the swear word list knows, and one letter that is thousands long
    const begun = Date.now(), all = await Promise.all([...Array.from({ length: 15 }, () => send(request, { text: heavy }, from)), send(request, { text: '\u1100'.repeat(2600) }, from), send(request, { text: Array(900).fill('😀').join('\u200d'), form: 'postcard' }, from)]);
    expect(all.map(a => a.status())).toEqual(Array(17).fill(422)); expect(Date.now() - begun).toBeLessThan(3000); expect((await all[0].json()).message).toContain('줄여 주세요');
    // whoever mends a word has room for it, a program has not
    for (let i = 0; i < 43; i++) expect((await send(request, { text: '전화는 010-1234-5678' }, from)).status()).toBe(422);
    const no = await send(request, { text: '전화는 010-1234-5678' }, from); expect(no.status()).toBe(429); expect((await no.json()).message).toMatch(/여러 번 왔어요\. \d+분 뒤에 다시 붙일 수 있어요/); expect((await send(request, { text: '이번에는 괜찮은 글' }, from)).status()).toBe(429);
    expect((await send(request, { text: '옆 사람의 글' }, { 'X-Device': randomUUID(), 'X-Real-IP': place })).status()).toBe(201);
    // one new device number after the other does not help
    const rest: number[] = []; for (let i = 0; i < 14; i++) rest.push(...await Promise.all(Array.from({ length: 40 }, async () => (await send(request, { text: '010-1234-5678' }, { 'X-Device': randomUUID(), 'X-Real-IP': place })).status())));
    expect(rest.filter(s => s === 422)).toHaveLength(540); expect(rest.filter(s => s === 429)).toHaveLength(20);
  });
});

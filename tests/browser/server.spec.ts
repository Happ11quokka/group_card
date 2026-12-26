import { expect, test } from './test';
import SLOTS from '../../src/data/slots.json' with { type: 'json' };
import { run, TRYING } from './server';

test.beforeEach(({ isMobile }) => test.skip(isMobile, 'nothing here depends on the window'));
const PUBLIC = { ...TRYING, NODE_ENV: 'production', PORT: '0', SECRET: 'x'.repeat(32) };

test('the public server does not start without its settings, and says why', async () => {
  const without = async (settings: object) => { const { said, code, child } = await run({ ...PUBLIC, ...settings }); child.kill(); expect(code, said).toBe(1); return said; };
  expect(await without({})).toMatch(/시작하지 않아요[^]*DATABASE_URL이 없어요/);
  expect(await without({ NODE_ENV: '' })).toContain('DATABASE_URL이 없어요');                          // whoever forgets to say what this is gets no toy database
  // a database that does not answer; the password in its address is not repeated
  const lost = await without({ DATABASE_URL: 'postgres://somebody:hush-hush@127.0.0.1:1/wall' }); expect(lost).toContain('데이터베이스를 열지 못해'); expect(lost).not.toContain('hush');
  const all = await without({ SECRET: 'short', OPEN_FROM: '2027-01-01', CONTACT: 'nobody' }); for (const name of ['DATABASE_URL', 'SECRET', 'OPEN_FROM', 'CONTACT']) expect(all).toContain(name);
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
    expect(await state()).toEqual({ open: true, from: Date.parse('2019-12-31T15:00Z'), until: Date.parse('2998-12-31T15:00Z'), lines: 0, metoo: 0, screens: 1, perScreen: SLOTS.length, contact: 'maker@example.org', storedIn: '시험용 컴퓨터' });
    await server.restart({ OPEN_UNTIL: '2020-02-01T00:00:00+09:00' }); expect(await state()).toMatchObject({ open: false, closed: 'after' });
    await server.restart({ OPEN_FROM: '2998-01-01T00:00:00+09:00', OPEN_UNTIL: '2999-01-01T00:00:00+09:00' }); expect(await state()).toMatchObject({ open: false, closed: 'before' });
  });
});

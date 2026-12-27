// What only the admin may do, below /api/admin. One password and no accounts: whoever has it gets a signed cookie. A new password makes
// all earlier cookies worthless, and so does a new SECRET.
import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import type { Alike, Pile } from '../src/shared/api';
import { endOf, KEPT_UNTIL, spoken } from '../src/shared/season';
import type { Config } from './config';
import { type Counts, later, placeOf } from './counts';
import { isId, jsonOf } from './incoming';
import type { Lines } from './lines';
import { refuse, slowDown } from './refuse';
import type { Writing } from './writing';

const COOKIE = 'saehae-admin', DAYS = 7, PAGE = 20, PILES: Pile[] = ['waiting', 'reported', 'shown', 'hidden'];
/** wrong passwords from one place; a guess that comes after them is not even looked at */
const GUESSES = { what: 'password', most: 5, within: 10 * 6e4 };
const digest = (text: string) => createHash('sha256').update(text).digest();

export function admin({ config, counts, lines, writing }: { config: Config; counts: Counts; lines: Lines; writing: Writing }) {
  const app = new Hono(), password = config.adminPassword, signing = digest(`admin\n${config.secret}\n${password}`).toString('base64');
  const where = { path: '/api/admin', httpOnly: true, sameSite: 'Strict', secure: config.secure } as const;

  app.use(async (c, next) => password ? next() : refuse(c, { error: 'closed', message: '관리 화면이 닫혀 있어요. 서버에 관리자 비밀번호를 정하면 열려요.' }));
  app.post('/login', async c => {
    const given = (await jsonOf(c))?.password, guess = counts.take([{ ...GUESSES, who: placeOf(c, config.addressHeader) }]);
    if (guess.over) return refuse(c, slowDown(`비밀번호를 여러 번 틀렸어요. ${later(guess.wait)} 뒤에 다시 해 주세요.`, guess.wait));
    if (typeof given !== 'string' || !timingSafeEqual(digest(given), digest(password!))) return refuse(c, { error: 'not-allowed', message: '비밀번호가 맞지 않아요.' });
    guess.undo(); await setSignedCookie(c, COOKIE, String(Date.now() + DAYS * 864e5), signing, { ...where, maxAge: DAYS * 86400 }); return c.body(null, 204);
  });
  app.post('/logout', c => { deleteCookie(c, COOKIE, where); return c.body(null, 204); });

  // everything below is for whoever is signed in; new routes go under this line
  app.use(async (c, next) => Number(await getSignedCookie(c, signing, COOKIE)) > Date.now() ? next() : refuse(c, { error: 'not-allowed', message: '비밀번호를 넣어 주세요.' }));

  app.get('/lines', async c => {
    const status = (c.req.query('status') ?? 'waiting') as Pile; if (!PILES.includes(status)) return refuse(c, { error: 'invalid', message: '그런 목록은 없어요.' });
    return c.json(await lines.review(status, c.req.query('before'), PAGE));
  });
  app.post('/lines/:id', async c => {
    const id = c.req.param('id'), to = (await jsonOf(c))?.status; if (to !== 'shown' && to !== 'hidden') return refuse(c, { error: 'invalid', message: '승인하거나 숨길 수만 있어요.' });
    const line = isId(id) ? await lines.decide(id, to) : undefined; return line ? c.json(line) : refuse(c, { error: 'missing', message: '이 글은 이미 지워졌어요.' });
  });

  app.post('/lines/:id/alike', async c => {
    const id = c.req.param('id'), hidden = isId(id) ? await lines.hideAlike(id) : undefined;
    return hidden === undefined ? refuse(c, { error: 'missing', message: '이 글은 이미 지워졌어요.' }) : c.json<Alike>({ hidden });
  });

  app.get('/writing', async c => c.json(await writing.now()));
  app.post('/writing', async c => {
    const { on, lastDay } = await jsonOf(c) ?? {}, until = typeof lastDay === 'string' ? endOf(lastDay) : undefined;
    if (on === undefined && lastDay === undefined || on !== undefined && typeof on !== 'boolean' || lastDay !== undefined && !until) return refuse(c, { error: 'invalid', message: '글 받기를 켜거나 멈추고, 마지막 날을 고를 수 있어요. 날짜를 다시 봐 주세요.' });
    if (on && writing.why) return refuse(c, { error: 'closed', message: writing.why });
    if (until && until > endOf(KEPT_UNTIL)!) return refuse(c, { error: 'invalid', message: `글을 늦어도 ${spoken(KEPT_UNTIL)}에 모두 지운다고 안내하고 있어요. 그날이나 그보다 이른 날을 골라 주세요.` });
    if (until && config.season.from !== undefined && until <= config.season.from) return refuse(c, { error: 'invalid', message: '글을 받기 시작하는 날보다 빨라요. 더 늦은 날을 골라 주세요.' });
    await writing.set({ paused: on === undefined ? undefined : !on, until }); return c.json(await writing.now());
  });
  return app;
}

// What only the admin may do, below /api/admin. One password and no accounts: whoever has it gets a signed cookie. A new password makes
// all earlier cookies worthless, and so does a new SECRET.
import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import type { Status } from '../src/shared/api';
import type { Config } from './config';
import { isId, jsonOf } from './incoming';
import type { Lines } from './lines';
import { refuse } from './refuse';

const COOKIE = 'saehae-admin', DAYS = 7, PAGE = 20, STATUSES: Status[] = ['waiting', 'shown', 'hidden'];
const digest = (text: string) => createHash('sha256').update(text).digest();

export function admin(config: Config, lines: Lines) {
  const app = new Hono(), password = config.adminPassword, signing = digest(`admin\n${config.secret}\n${password}`).toString('base64');
  const where = { path: '/api/admin', httpOnly: true, sameSite: 'Strict', secure: config.secure } as const;

  app.use(async (c, next) => password ? next() : refuse(c, { error: 'closed', message: '관리 화면이 닫혀 있어요. 서버에 관리자 비밀번호를 정하면 열려요.' }));
  app.post('/login', async c => {
    const given = (await jsonOf(c))?.password;
    if (typeof given !== 'string' || !timingSafeEqual(digest(given), digest(password!))) return refuse(c, { error: 'not-allowed', message: '비밀번호가 맞지 않아요.' });
    await setSignedCookie(c, COOKIE, String(Date.now() + DAYS * 864e5), signing, { ...where, maxAge: DAYS * 86400 }); return c.body(null, 204);
  });
  app.post('/logout', c => { deleteCookie(c, COOKIE, where); return c.body(null, 204); });

  // everything below is for whoever is signed in; new routes go under this line
  app.use(async (c, next) => Number(await getSignedCookie(c, signing, COOKIE)) > Date.now() ? next() : refuse(c, { error: 'not-allowed', message: '비밀번호를 넣어 주세요.' }));

  app.get('/lines', async c => {
    const status = (c.req.query('status') ?? 'waiting') as Status; if (!STATUSES.includes(status)) return refuse(c, { error: 'invalid', message: '그런 목록은 없어요.' });
    return c.json(await lines.review(status, c.req.query('before'), PAGE));
  });
  app.post('/lines/:id', async c => {
    const id = c.req.param('id'), to = (await jsonOf(c))?.status; if (to !== 'shown' && to !== 'hidden') return refuse(c, { error: 'invalid', message: '승인하거나 숨길 수만 있어요.' });
    const line = isId(id) ? await lines.decide(id, to) : undefined; return line ? c.json(line) : refuse(c, { error: 'missing', message: '이 글은 이미 지워졌어요.' });
  });
  return app;
}

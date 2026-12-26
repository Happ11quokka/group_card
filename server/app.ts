// What the server answers: the API below /api/, and the built pages for everything else.
import { type Context, Hono } from 'hono';
import type { Failure, State } from '../src/shared/api';
import type { Config } from './config';
import type { Db } from './db';
import { HEADERS } from './headers';
import { pages } from './pages';

export interface Parts { db: Db; config: Config }

const STATUS = { invalid: 400, 'not-allowed': 403, missing: 404, closed: 409, text: 422, 'too-many': 429, server: 500 } as const;
export const refuse = (c: Context, failure: Failure) => c.json(failure, STATUS[failure.error]);

/** Only what went wrong, never what somebody sent: messages of the database can quote it. */
function tell(c: Context, e: unknown) {
  const { name, code, stack, severity } = e as Error & { code?: string; severity?: string };
  console.error(c.req.method, c.req.path, severity ? `database ${code}` : code ?? name, (stack ?? '').split('\n').filter(l => /^\s+at /.test(l)).slice(0, 6).join('\n'));
}

export function api({ db, config }: Parts) {
  const app = new Hono().basePath('/api');
  app.use(async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); });

  /** for the host: this server is up and reaches its database */
  app.get('/health', async c => { await db.query('select 1'); return c.json({ ok: true }); });

  app.get('/state', c => {
    const { from, until } = config.season, now = Date.now(), closed = from !== undefined && now < from ? 'before' : now >= until ? 'after' : undefined;
    return c.json<State>({ open: !closed, closed, from, until });
  });

  app.all('*', c => refuse(c, { error: 'missing', message: '찾는 것이 없어요.' }));
  app.onError((e, c) => { tell(c, e); return refuse(c, { error: 'server', message: '서버에 문제가 생겼어요. 잠시 뒤에 다시 해 주세요.' }); });
  return app;
}

/** `folder`: what `vite build` made */
export function server(parts: Parts, folder: string) {
  const app = new Hono();
  app.use(async (c, next) => { await next(); for (const [name, value] of Object.entries(HEADERS)) c.header(name, value); });
  app.route('/', api(parts)).route('/', pages(folder));
  return app;
}

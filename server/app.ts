// What the server answers: the API below /api/, and the built pages for everything else.
import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import type { Failure, Metoo, Mine, Reported, ScreenLines, State } from '../src/shared/api';
import { wrongWith } from '../src/shared/check';
import { admin } from './admin';
import type { Config } from './config';
import type { Counts } from './counts';
import type { Db } from './db';
import { headers } from './headers';
import { isId, isNumber, jsonOf, keys, newLine, reasonOf, search } from './incoming';
import { Nowhere, openLines, PER_SCREEN } from './lines';
import { pages } from './pages';
import { mayMetoo, mayReport, mayTry, mayWrite } from './permit';
import { refuse } from './refuse';
import { openWriting } from './writing';

export interface Parts { db: Db; config: Config; counts: Counts }

/** how many lines a list gives at once, without being asked for a number, and at most */
const PAGE = 20, LARGEST_PAGE = 50;

const UNKNOWN: Failure = { error: 'invalid', message: '누른 것을 받지 못했어요. 페이지를 새로 열고 다시 해 주세요.' }, UNSEEN: Failure = { error: 'missing', message: '이 글은 이제 볼 수 없어요. 지워졌거나 가려졌어요.' };

/** Only what went wrong, never what somebody sent: messages of the database can quote it. */
function tell(c: Context, e: unknown) {
  const { name, code, stack, severity } = e as Error & { code?: string; severity?: string };
  console.error(c.req.method, c.req.path, severity ? `database ${code}` : code ?? name, (stack ?? '').split('\n').filter(l => /^\s+at /.test(l)).slice(0, 6).join('\n'));
}

export function api({ db, config, counts }: Parts) {
  const app = new Hono().basePath('/api'), lines = openLines(db, config.secret, config.reviewFirst), writing = openWriting(db, config);
  app.use(async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); });
  app.use(bodyLimit({ maxSize: 32 * 1024, onError: c => refuse(c, { error: 'invalid', message: '보낸 내용이 너무 길어요.' }) }));

  /** for the host: this server is up and reaches its database */
  app.get('/health', async c => { await db.query('select 1'); return c.json({ ok: true }); });

  app.get('/state', async c => {
    const { paused, why, ...now } = await writing.now(); return c.json<State>({ ...now, lines: await lines.shown(), metoo: await lines.metoos(), ...await lines.screens(), perScreen: PER_SCREEN });
  });

  app.get('/lines', async c => {
    const limit = Number(c.req.query('limit') ?? PAGE); if (!Number.isInteger(limit) || limit < 1) return refuse(c, { error: 'invalid', message: '글을 몇 개씩 볼지 알 수 없어요.' });
    const what = search(c.req.query('q'), c.req.query('mind')); if (!what) return refuse(c, { error: 'invalid', message: '이 말로는 찾을 수 없어요. 짧은 낱말로 찾아 주세요.' });
    return c.json(await lines.page(c.req.query('before'), Math.min(limit, LARGEST_PAGE), what));
  });
  app.get('/lines/:id', async c => {
    const id = c.req.param('id'), key = c.req.header('X-Line-Key'), line = isId(id) ? await lines.one(id, isNumber(key) ? key : undefined) : undefined;
    return line ? c.json(line) : refuse(c, { error: 'missing', message: '이 글은 지금 볼 수 없어요. 지워졌거나 가려졌을 수 있어요.' });
  });
  app.delete('/lines/:id', async c => {
    const id = c.req.param('id'), key = c.req.header('X-Line-Key'), done = isId(id) ? await lines.takeBack(id, isNumber(key) ? key : '') : 'missing';
    if (done === 'gone') return c.body(null, 204);
    return refuse(c, done === 'missing' ? { error: 'missing', message: '이미 지워진 글이에요.' } : { error: 'not-allowed', message: '이 글은 쓴 사람만, 글을 쓴 그 브라우저에서 지울 수 있어요.' });
  });
  // the keys are secrets, so they come in the body and not in the address
  app.post('/mine', async c => {
    const all = keys(await jsonOf(c)); return all ? c.json<Mine>({ lines: await lines.mine(all) }) : refuse(c, { error: 'invalid', message: '내 글을 찾지 못했어요. 페이지를 새로 열어 주세요.' });
  });
  app.post('/lines', async c => {
    const line = newLine(await jsonOf(c)), device = c.req.header('X-Device');
    if (!line || !isNumber(device)) return refuse(c, { error: 'invalid', message: '글을 받지 못했어요. 페이지를 새로 열고 다시 해 주세요.' });
    // sent again because the answer got lost: it is there already, whatever has changed since
    const taken = await lines.taken(line.key); if (taken) return c.json(taken);
    const may = await mayWrite(c, line, device, { config, counts, writing }); if ('error' in may) return refuse(c, may);
    const tried = mayTry(c, device, { config, counts }); if ('error' in tried) { may.undo(); return refuse(c, tried); }
    let fresh = false, refused = true;
    try {
      const wrong = wrongWith(line.text, line.form); if (wrong) return refuse(c, { error: 'text', message: wrong.message, marks: wrong.marks });
      if (await lines.repeats(line, device)) return refuse(c, { error: 'too-many', message: '이미 붙인 글과 똑같아요. 다른 이야기를 적어 주세요.' });
      refused = false; const added = await lines.add(line, device); fresh = added.fresh; return c.json(added.line, fresh ? 201 : 200);
    } finally { if (!fresh) may.undo(); if (!refused) tried.undo(); }
  });

  app.on(['PUT', 'DELETE'], '/lines/:id/metoo', async c => {
    const id = c.req.param('id'), device = c.req.header('X-Device'), on = c.req.method === 'PUT'; if (!isNumber(device)) return refuse(c, UNKNOWN);
    const may = on ? await mayMetoo(c, device, { config, counts, writing }) : undefined; if (may && 'error' in may) return refuse(c, may);
    const now = isId(id) ? await lines.metoo(id, device, on) : 'missing'; if (typeof now === 'number') return c.json<Metoo>({ metoo: now });
    may?.undo(); return refuse(c, now === 'own' ? { error: 'not-allowed', message: '내가 쓴 글이에요. 나도요는 다른 사람의 글에 누를 수 있어요.' } : UNSEEN);
  });
  app.post('/lines/:id/report', async c => {
    const id = c.req.param('id'), device = c.req.header('X-Device'), reason = reasonOf((await jsonOf(c))?.reason); if (!isNumber(device)) return refuse(c, UNKNOWN);
    if (!reason) return refuse(c, { error: 'invalid', message: '신고하는 이유를 하나 골라 주세요.' });
    const may = mayReport(c, device, { config, counts }); if ('error' in may) return refuse(c, may);
    const done = isId(id) ? await lines.report(id, device, reason) : 'missing'; if (typeof done === 'string' || !done.fresh) may.undo();
    if (typeof done !== 'string') return c.json<Reported>({ hidden: done.hidden });
    return refuse(c, done === 'own' ? { error: 'not-allowed', message: '내가 쓴 글이에요. 신고하지 않고 바로 지울 수 있어요.' } : UNSEEN);
  });

  // a full one has many hundred lines
  app.get('/screens/:screen', compress(), async c => {
    const screen = Number(c.req.param('screen')); if (!Number.isInteger(screen) || screen < 1 || screen > await lines.opened()) return refuse(c, { error: 'missing', message: '그런 병풍은 아직 없어요.' });
    return c.json<ScreenLines>({ screen, lines: await lines.screen(screen) });
  });

  app.route('/admin', admin({ config, counts, lines, writing }));

  app.all('*', c => refuse(c, { error: 'missing', message: '찾는 것이 없어요.' }));
  app.onError((e, c) => {
    if (e instanceof Nowhere) return refuse(c, { error: 'invalid', message: '목록이 바뀌었어요. 처음부터 다시 봐 주세요.' });
    tell(c, e); return refuse(c, { error: 'server', message: '서버에 문제가 생겼어요. 잠시 뒤에 다시 해 주세요.' });
  });
  return app;
}

/** `folder`: what `vite build` made */
export function server(parts: Parts, folder: string) {
  const app = new Hono();
  app.use(async (c, next) => { await next(); for (const [name, value] of Object.entries(headers(c.req.path, parts.config.searchable))) c.header(name, value); });
  app.route('/', api(parts)).route('/', pages(folder));
  return app;
}

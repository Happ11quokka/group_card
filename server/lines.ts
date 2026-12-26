// The lines: the one module that reads and writes their table, and that knows what may happen to a line and who may see it.
//
//   (new) ── add ──> waiting ── decide ──> shown <── decide ──> hidden        any of them ── takeBack ──> (gone)
//
// A place on the wall is given in `add` and given back or taken again in `decide`, each in one transaction (#21). `takeBack` removes the
// whole row, and with it everything that hangs on it: what refers to a line does so with `on delete`. Reports (#23) are one more way of
// a line and belong here as well, not into the routes.
import { createHmac, randomBytes } from 'node:crypto';
import type { Mind, PaperKey, Sticker } from '../src/line';
import { tidy } from '../src/line';
import { topicPattern, topicsIn } from '../src/topics';
import type { AdminLine, AdminPage, NewLine, OwnLine, Page, PublicForm, PublicLine, Status } from '../src/shared/api';
import type { Db, Queries } from './db';

interface Row { id: string; text: string; mind: Mind | null; paper: PaperKey; form: PublicForm; stickers: Sticker[]; reply_to: string | null; status: Status; at: number }
/** Never the hashes: what is not read here cannot get out. A line answers another one only as long as everybody can see that one. */
const ROW = `l.id, l.text, l.mind, l.paper, l.form, l.stickers, l.status, l.at, (select p.id from lines p where p.id = l.reply_to and p.status = 'shown') as reply_to`;

const forAll = (r: Row): PublicLine => ({ id: r.id, text: r.text, mind: r.mind ?? undefined, paper: r.paper, form: r.form, stickers: r.stickers, replyTo: r.reply_to ?? undefined, metoo: 0, at: r.at });
const forWriter = (r: Row): OwnLine => ({ ...forAll(r), status: r.status });
const forAdmin = (r: Row): AdminLine => ({ ...forWriter(r), reports: [] });

/** Where a list goes on: behind the line with this time and id. It still holds when that line is gone. */
const after = (r: Row) => `${r.at}.${r.id}`;
function position(before: string | undefined): [number, string] | undefined {
  const m = /^(\d{1,15})\.([\w-]{12})$/.exec(before ?? ''); return m ? [Number(m[1]), m[2]] : undefined;
}
/** What a list is narrowed down to. */
export interface Search { q?: string; mind?: Mind }
/**
 * The condition for it, with its values added to `values`. Every word has to be somewhere in the line, also inside a longer word; a #topic
 * has to be that topic. This looks at all lines: ten thousand of them, 120 letters long, take a tenth of a second, and an index that
 * finds Korean words of two letters inside others would need an extension of the database.
 */
function fitting({ q = '', mind }: Search, values: unknown[]) {
  const topics = topicsIn(q, new Set()), rest = topics.reduceRight((text, t) => `${text.slice(0, t.from)} ${text.slice(t.to)}`, q), and: string[] = [];
  if (mind) and.push(`l.mind = $${values.push(mind)}`);
  for (const { topic } of topics) and.push(`lower(l.text) ~ $${values.push(topicPattern(topic))}`);
  for (const word of new Set(rest.split(/\s+/).filter(Boolean))) and.push(`strpos(lower(l.text), lower($${values.push(word)})) > 0`);
  return and.map(a => ` and ${a}`).join('');
}

/** no such position in a list */
export class Nowhere extends Error {}

export function openLines(db: Db, secret: string) {
  const hash = (what: 'key' | 'device', number: string) => createHmac('sha256', secret).update(`${what}:${number.toLowerCase()}`).digest('base64url');
  const byKey = async (q: Queries, key: string) => (await q.query<Row>(`select ${ROW} from lines l where l.key_hash = $1`, [hash('key', key)]))[0];
  async function count(status: Status, search: Search = {}) {
    const values: unknown[] = [status]; return (await db.query<{ n: number }>(`select count(*) as n from lines l where l.status = $1${fitting(search, values)}`, values))[0].n;
  }

  /** Newest first. */
  async function some(status: Status, before: string | undefined, limit: number, search: Search = {}) {
    const from = position(before); if (before !== undefined && !from) throw new Nowhere();
    const values: unknown[] = [status, limit + 1, ...from ?? []], where = `l.status = $1${from ? ' and (l.at, l.id) < ($3, $4)' : ''}${fitting(search, values)}`;
    const rows = await db.query<Row>(`select ${ROW} from lines l where ${where} order by l.at desc, l.id desc limit $2`, values);
    return { rows: rows.slice(0, limit), next: rows.length > limit ? after(rows[limit - 1]) : undefined };
  }

  return {
    /** The line that was already taken with this key. */
    async taken(key: string): Promise<OwnLine | undefined> { const r = await byKey(db, key); return r && forWriter(r); },

    /** The same device has put up the same words already, in another line: the same one may have arrived twice at once. */
    async repeats({ text, key }: NewLine, device: string) { return (await db.query('select 1 from lines where device_hash = $1 and text = $2 and key_hash <> $3 limit 1', [hash('device', device), tidy(text), hash('key', key)])).length > 0; },

    /** Takes a line whose words have passed the checks. Sent again with the same key it is still one line, even when both arrive at once. */
    async add(line: NewLine, device: string): Promise<{ line: OwnLine; fresh: boolean }> {
      return db.transaction(async q => {
        const [made] = await q.query<Row>(`insert into lines as l (id, key_hash, device_hash, text, mind, paper, form, stickers, reply_to, at)
          values ($1, $2, $3, $4, $5, $6, $7, $8, (select id from lines where id = $9 for key share), $10) on conflict (key_hash) do nothing returning ${ROW}`,
        [randomBytes(9).toString('base64url'), hash('key', line.key), hash('device', device), tidy(line.text), line.mind ?? null, line.paper, line.form, JSON.stringify(line.stickers), line.replyTo ?? null, Date.now()]);
        return { line: forWriter(made ?? await byKey(q, line.key)), fresh: !!made };
      });
    },

    /** One line, for whoever may see it: a shown one for everybody, any of them for its writer. */
    async one(id: string, key?: string): Promise<PublicLine | OwnLine | undefined> {
      const own = key === undefined ? undefined : await byKey(db, key); if (own?.id === id) return forWriter(own);
      const [r] = await db.query<Row>(`select ${ROW} from lines l where l.id = $1 and l.status = 'shown'`, [id]); return r && forAll(r);
    },

    /** The lines of these keys, for whoever wrote them; null for a key that has none. */
    async mine(keys: string[]): Promise<(OwnLine | null)[]> {
      const hashes = keys.map(k => hash('key', k)), rows = await db.query<Row & { key_hash: string }>(`select l.key_hash, ${ROW} from lines l where l.key_hash = any($1::text[])`, [hashes]);
      const there = new Map(rows.map(r => [r.key_hash, forWriter(r)])); return hashes.map(h => there.get(h) ?? null);
    },

    /** Its writer does not want a line any more: nothing of it is kept, whatever its state was. */
    async takeBack(id: string, key: string): Promise<'gone' | 'not-yours' | 'missing'> {
      return db.transaction(async q => {
        const [gone] = await q.query('delete from lines where id = $1 and key_hash = $2 returning id', [id, hash('key', key)]); if (gone) return 'gone';
        return (await q.query('select id from lines where id = $1', [id])).length ? 'not-yours' : 'missing';
      });
    },

    /** The shown lines, all or those that fit a search. */
    async page(before: string | undefined, limit: number, search?: Search): Promise<Page> {
      const [{ rows, next }, total] = await Promise.all([some('shown', before, limit, search), count('shown', search)]); return { lines: rows.map(forAll), next, total };
    },
    shown: () => count('shown'),

    /** For the admin. */
    async review(status: Status, before: string | undefined, limit: number): Promise<AdminPage> {
      const { rows, next } = await some(status, before, limit); return { lines: rows.map(forAdmin), next, waiting: await count('waiting') };
    },
    /** The admin lets everybody see a line, or nobody. undefined: it is gone. */
    async decide(id: string, to: 'shown' | 'hidden'): Promise<AdminLine | undefined> {
      return db.transaction(async q => { const [r] = await q.query<Row>(`update lines as l set status = $2 where l.id = $1 returning ${ROW}`, [id, to]); return r && forAdmin(r); });
    },
  };
}
export type Lines = ReturnType<typeof openLines>;

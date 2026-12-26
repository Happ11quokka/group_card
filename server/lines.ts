// The lines: the one module that reads and writes their table, and that knows what may happen to a line and who may see it.
//
//   (new) ── add ──> waiting ── decide ──> shown <── decide ──> hidden
//
// Every line that is not hidden has a place on the wall that no other one has. It takes one in `add`, and in `decide` when it is shown
// again; both ask `placing` first. A hidden line gives its place up by being hidden, a removed one by being gone, so nothing has to be done
// for that. Taking a line back (#22) and reports (#23) are two more ways of a line and belong here as well, not into the routes.
import { createHmac, randomBytes } from 'node:crypto';
import type { Mind, PaperKey, Sticker } from '../src/line';
import { tidy } from '../src/line';
import SLOTS from '../src/data/slots.json';
import type { AdminLine, AdminPage, NewLine, OwnLine, Page, PublicForm, PublicLine, Status } from '../src/shared/api';
import type { Db, Queries } from './db';

interface Row { id: string; text: string; mind: Mind | null; paper: PaperKey; form: PublicForm; stickers: Sticker[]; reply_to: string | null; status: Status; at: number; place: number | null }
/** Never the hashes: what is not read here cannot get out. A line answers another one only as long as everybody can see that one. */
const ROW = `l.id, l.text, l.mind, l.paper, l.form, l.stickers, l.status, l.at, case when l.status <> 'hidden' then l.place end as place, (select p.id from lines p where p.id = l.reply_to and p.status = 'shown') as reply_to`;

const forAll = (r: Row): PublicLine => ({ id: r.id, text: r.text, mind: r.mind ?? undefined, paper: r.paper, form: r.form, stickers: r.stickers, replyTo: r.reply_to ?? undefined, ...(r.place === null ? {} : { screen: Math.floor(r.place / PER_SCREEN) + 1, slot: r.place % PER_SCREEN }), metoo: 0, at: r.at });
const forWriter = (r: Row): OwnLine => ({ ...forAll(r), status: r.status });
const forAdmin = (r: Row): AdminLine => ({ ...forWriter(r), reports: [] });

/** How many places a folding screen has. The numbers of all lines hang on it: it never changes once there are lines. */
export const PER_SCREEN = SLOTS.length;
/** Places are given out one after the other: whoever wants one waits here until the one before has taken its own. */
const placing = (q: Queries) => q.query('select pg_advisory_xact_lock(20270102)');
/** The first place nobody has. Earlier screens are filled up again before a later one goes on. */
const FREE = `(select min(n) from (select 0 as n union all select place + 1 from lines where status <> 'hidden') as next where n is not null and not exists (select 1 from lines t where t.place = n and t.status <> 'hidden'))`;

/** Where a list goes on: behind the line with this time and id. It still holds when that line is gone. */
const after = (r: Row) => `${r.at}.${r.id}`;
function position(before: string | undefined): [number, string] | undefined {
  const m = /^(\d{1,15})\.([\w-]{12})$/.exec(before ?? ''); return m ? [Number(m[1]), m[2]] : undefined;
}
/** no such position in a list */
export class Nowhere extends Error {}

export function openLines(db: Db, secret: string) {
  const hash = (what: 'key' | 'device', number: string) => createHmac('sha256', secret).update(`${what}:${number.toLowerCase()}`).digest('base64url');
  const byKey = async (q: Queries, key: string) => (await q.query<Row>(`select ${ROW} from lines l where l.key_hash = $1`, [hash('key', key)]))[0];
  const count = async (status: Status) => (await db.query<{ n: number }>('select count(*) as n from lines where status = $1', [status]))[0].n;

  /** Newest first. */
  async function some(status: Status, before: string | undefined, limit: number) {
    const from = position(before); if (before !== undefined && !from) throw new Nowhere();
    const rows = await db.query<Row>(`select ${ROW} from lines l where l.status = $1 ${from ? 'and (l.at, l.id) < ($3, $4)' : ''} order by l.at desc, l.id desc limit $2`, [status, limit + 1, ...from ?? []]);
    return { rows: rows.slice(0, limit), next: rows.length > limit ? after(rows[limit - 1]) : undefined };
  }

  return {
    /** The line that was already taken with this key. */
    async taken(key: string): Promise<OwnLine | undefined> { const r = await byKey(db, key); return r && forWriter(r); },

    /** Takes a line whose words have passed the checks. Sent again with the same key it is still one line, even when both arrive at once. */
    async add(line: NewLine, device: string): Promise<{ line: OwnLine; fresh: boolean }> {
      return db.transaction(async q => {
        await placing(q);
        const [made] = await q.query<Row>(`insert into lines as l (id, key_hash, device_hash, text, mind, paper, form, stickers, reply_to, at, place)
          values ($1, $2, $3, $4, $5, $6, $7, $8, (select id from lines where id = $9), $10, ${FREE}) on conflict (key_hash) do nothing returning ${ROW}`,
        [randomBytes(9).toString('base64url'), hash('key', line.key), hash('device', device), tidy(line.text), line.mind ?? null, line.paper, line.form, JSON.stringify(line.stickers), line.replyTo ?? null, Date.now()]);
        return { line: forWriter(made ?? await byKey(q, line.key)), fresh: !!made };
      });
    },

    /** One line, for whoever may see it: a shown one for everybody, any of them for its writer. */
    async one(id: string, key?: string): Promise<PublicLine | OwnLine | undefined> {
      const own = key === undefined ? undefined : await byKey(db, key); if (own?.id === id) return forWriter(own);
      const [r] = await db.query<Row>(`select ${ROW} from lines l where l.id = $1 and l.status = 'shown'`, [id]); return r && forAll(r);
    },

    /** The shown lines. */
    async page(before: string | undefined, limit: number): Promise<Page> {
      const { rows, next } = await some('shown', before, limit); return { lines: rows.map(forAll), next, total: await count('shown') };
    },
    shown: () => count('shown'),
    /** How many folding screens there are. The next one opens as soon as the others are full. */
    async screens(): Promise<number> {
      const [{ last }] = await db.query<{ last: number }>(`select greatest(${FREE}, (select max(place) from lines where status <> 'hidden')) as last`); return Math.floor(last / PER_SCREEN) + 1;
    },
    /** The shown lines of one of them, counted from 1. */
    async screen(n: number): Promise<PublicLine[]> {
      return (await db.query<Row>(`select ${ROW} from lines l where l.status = 'shown' and l.place >= $1 and l.place < $2 order by l.place`, [(n - 1) * PER_SCREEN, n * PER_SCREEN])).map(forAll);
    },

    /** For the admin. */
    async review(status: Status, before: string | undefined, limit: number): Promise<AdminPage> {
      const { rows, next } = await some(status, before, limit); return { lines: rows.map(forAdmin), next, waiting: await count('waiting') };
    },
    /** The admin lets everybody see a line, or nobody. undefined: it is gone. */
    async decide(id: string, to: 'shown' | 'hidden'): Promise<AdminLine | undefined> {
      return db.transaction(async q => {
        if (to === 'hidden') { const [r] = await q.query<Row>(`update lines as l set status = 'hidden' where l.id = $1 returning ${ROW}`, [id]); return r && forAdmin(r); }
        // back to where it was, if nobody has taken that place meanwhile
        await placing(q); const [r] = await q.query<Row>(`update lines as l set status = 'shown', place = case
          when l.place is not null and not exists (select 1 from lines t where t.place = l.place and t.status <> 'hidden' and t.id <> l.id) then l.place else ${FREE} end where l.id = $1 returning ${ROW}`, [id]);
        return r && forAdmin(r);
      });
    },
  };
}
export type Lines = ReturnType<typeof openLines>;

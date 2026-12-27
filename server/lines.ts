// The lines: the one module that reads and writes their table, and that knows what may happen to a line and who may see it.
//
//   (new) ── add ──> shown <── decide ──> hidden        any of them ── takeBack ──> (gone)
//                    shown ── report ──> hidden, until the admin decides
//
// With `reviewFirst` a new line is `waiting` instead, until the admin decides. Without it nothing waits: what did is shown by `release`.
//
// Only a line that has never been reported is hidden by a report: one that is shown although there are reports was shown again by the
// admin, who has seen them, and that stands.
//
// Every line that is not hidden has a place on the wall that no other one has. It takes one in `add`, and in `decide` when it is shown
// again; both ask `placing` first. A hidden line gives its place up by being hidden, a removed one by being gone, so nothing has to be done
// for that. `takeBack` removes the whole row, and with it everything that hangs on it: what refers to a line does so with `on delete`.
import { createHmac, randomBytes } from 'node:crypto';
import type { Mind, PaperKey, Sticker } from '../src/line';
import { tidy } from '../src/line';
import SLOTS from '../src/data/slots.json';
import { topicPattern, topicsIn } from '../src/topics';
import type { AdminLine, AdminPage, NewLine, OwnLine, Page, Pile, PublicForm, PublicLine, Reason, Reported, State, Status } from '../src/shared/api';
import type { Db, Queries } from './db';

interface Row { id: string; text: string; mind: Mind | null; paper: PaperKey; form: PublicForm; stickers: Sticker[]; reply_to: string | null; status: Status; reported: boolean; at: number; place: number | null; metoo: number; reply_text: string | null }
/** Never the hashes: what is not read here cannot get out. A line answers another one only as long as everybody can see that one. */
const ROW = `l.id, l.text, l.mind, l.paper, l.form, l.stickers, l.status, l.reported, l.at, (select count(*) from metoos m where m.line_id = l.id) as metoo, case when l.status <> 'hidden' then l.place end as place, (select p.id from lines p where p.id = l.reply_to and p.status = 'shown') as reply_to, (select p.text from lines p where p.id = l.reply_to and p.status = 'shown') as reply_text`;

const forAll = (r: Row): PublicLine => ({ id: r.id, text: r.text, mind: r.mind ?? undefined, paper: r.paper, form: r.form, stickers: r.stickers, replyTo: r.reply_to ?? undefined, replyText: r.reply_text ?? undefined, ...(r.place === null ? {} : { screen: Math.floor(r.place / PER_SCREEN) + 1, slot: r.place % PER_SCREEN }), metoo: r.metoo, at: r.at });
const forWriter = (r: Row): OwnLine => ({ ...forAll(r), status: r.status });
/** With what was said against them, newest first, the words they answer even when nobody else can read those any more, and how many lines of the same device `hideAlike` would hide. Which device it is stays here. */
async function forAdmin(q: Queries, rows: Row[], alike: string): Promise<AdminLine[]> {
  const all = await q.query<{ line_id: string; reason: Reason; at: number }>('select line_id, reason, at from reports where line_id = any($1::text[]) order by at desc', [rows.map(r => r.id)]);
  const wait = await q.query<{ id: string; n: number }>(`select l.id, count(*) as n from lines l join lines o on o.device_hash = l.device_hash and o.status in (${alike}) where l.id = any($1::text[]) group by l.id`, [rows.map(r => r.id)]);
  const fronts = await q.query<{ id: string; text: string; status: Status }>('select l.id, p.text, p.status from lines l join lines p on p.id = l.reply_to where l.id = any($1::text[])', [rows.map(r => r.id)]), front = (r: Row) => { const p = fronts.find(f => f.id === r.id); return p && { replyText: p.text, front: p.status }; };
  return rows.map(r => ({ ...forWriter(r), ...front(r), reported: r.reported, alike: wait.find(w => w.id === r.id)?.n ?? 0, reports: all.filter(o => o.line_id === r.id).map(({ reason, at }) => ({ reason, at })) }));
}
/** What the admin looks through: the lines of one state, or those a report has hidden. */
const inPile = (pile: Pile) => pile === 'reported' ? `l.status = 'hidden' and l.reported` : `l.status = '${pile}'`;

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

/** `reviewFirst`: as in the settings of the server */
export function openLines(db: Db, secret: string, reviewFirst: boolean) {
  /** What goes when all lines of a device are hidden at once: those nobody has looked at yet. Without a review these are among the shown ones. */
  const alike = reviewFirst ? `'waiting'` : `'waiting', 'shown'`, described = (q: Queries, rows: Row[]) => forAdmin(q, rows, alike);
  const hash = (what: 'key' | 'device' | `on ${string}`, number: string) => createHmac('sha256', secret).update(`${what}:${number.toLowerCase()}`).digest('base64url');
  const byKey = async (q: Queries, key: string) => (await q.query<Row>(`select ${ROW} from lines l where l.key_hash = $1`, [hash('key', key)]))[0];
  async function count(pile: Pile, search: Search = {}) {
    const values: unknown[] = []; return (await db.query<{ n: number }>(`select count(*) as n from lines l where ${inPile(pile)}${fitting(search, values)}`, values))[0].n;
  }

  /** Newest first. */
  async function some(pile: Pile, before: string | undefined, limit: number, search: Search = {}) {
    const from = position(before); if (before !== undefined && !from) throw new Nowhere();
    const values: unknown[] = [limit + 1, ...from ?? []], where = `${inPile(pile)}${from ? ' and (l.at, l.id) < ($2, $3)' : ''}${fitting(search, values)}`;
    const rows = await db.query<Row>(`select ${ROW} from lines l where ${where} order by l.at desc, l.id desc limit $1`, values);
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
        await placing(q);
        const [made] = await q.query<Row>(`insert into lines as l (id, key_hash, device_hash, text, mind, paper, form, stickers, reply_to, at, status, place)
          values ($1, $2, $3, $4, $5, $6, $7, $8, (select id from lines where id = $9 for key share), $10, $11, ${FREE}) on conflict (key_hash) do nothing returning ${ROW}`,
        [randomBytes(9).toString('base64url'), hash('key', line.key), hash('device', device), tidy(line.text), line.mind ?? null, line.paper, line.form, JSON.stringify(line.stickers), line.replyTo ?? null, Date.now(), reviewFirst ? 'waiting' : 'shown']);
        return { line: forWriter(made ?? await byKey(q, line.key)), fresh: !!made };
      });
    },

    /** Nobody has to approve lines any more: those that still wait are shown, each on the place it has. How many. */
    async release(): Promise<number> { return (await db.query(`update lines set status = 'shown' where status = 'waiting' returning id`)).length; },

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
    /** All 나도요 of the shown lines together. */
    metoos: async () => (await db.query<{ n: number }>(`select count(*) as n from metoos m join lines l on l.id = m.line_id where l.status = 'shown'`))[0].n,

    /** A device says 나도요 to a shown line, or takes it back; once, however often it says so. How many there are then. */
    async metoo(id: string, device: string, on: boolean): Promise<number | 'own' | 'missing'> {
      const mark = hash(`on ${id}`, device), [line] = await db.query<{ own: boolean }>(`select device_hash = $2 as own from lines where id = $1 and status = 'shown'`, [id, hash('device', device)]);
      if (!line) return 'missing'; if (line.own) return 'own';
      if (on) await db.query(`insert into metoos (line_id, device_hash) select id, $2 from lines where id = $1 and status = 'shown' for key share on conflict do nothing`, [id, mark]);
      else await db.query('delete from metoos where line_id = $1 and device_hash = $2', [id, mark]);
      return (await db.query<{ n: number }>('select count(*) as n from metoos where line_id = $1', [id]))[0].n;
    },
    /**
     * A device reports a line that everybody sees: it is hidden at once, unless the admin has shown it again after an earlier report. Others
     * who still have it before them may add their reason. `fresh`: this device had not reported it yet.
     */
    async report(id: string, device: string, reason: Reason): Promise<Reported & { fresh: boolean } | 'own' | 'missing'> {
      return db.transaction(async q => {
        const [line] = await q.query<{ status: Status; reported: boolean; own: boolean }>('select status, reported, device_hash = $2 as own from lines where id = $1 for update', [id, hash('device', device)]);
        if (!line || line.status !== 'shown' && !line.reported) return 'missing'; if (line.own) return 'own';
        // asked only now that the line is held, or a report that came at the same moment would not be seen
        const stays = line.status === 'shown' && (await q.query('select 1 from reports where line_id = $1 limit 1', [id])).length > 0;
        const fresh = (await q.query('insert into reports (line_id, device_hash, reason, at) values ($1, $2, $3, $4) on conflict do nothing returning at', [id, hash(`on ${id}`, device), reason, Date.now()])).length > 0;
        if (!stays) await q.query(`update lines set status = 'hidden', reported = true where id = $1`, [id]); return { hidden: !stays, fresh };
      });
    },
    /**
     * The folding screens as visitors are shown them: only lines that everybody can read count. Places are kept for waiting ones, but nobody is
     * sent to a screen because of those, and none is called full. `filling`: the first one that is not full, which may have nothing on it yet.
     */
    async screens(): Promise<Pick<State, 'filling' | 'screens' | 'full'>> {
      const all = await db.query<{ screen: number; n: number }>(`select place / ${PER_SCREEN} + 1 as screen, count(*) as n from lines where status = 'shown' group by 1 order by 1`), full = all.filter(s => s.n === PER_SCREEN).map(s => s.screen);
      let filling = 1; while (full.includes(filling)) filling++; return { filling, screens: all.map(s => s.screen), full };
    },
    /** How many folding screens have places that are given out, waiting lines included: each of them can be asked for, because a waiting line opens its own for its writer. */
    async opened(): Promise<number> {
      const [{ last }] = await db.query<{ last: number }>(`select greatest(${FREE}, (select max(place) from lines where status <> 'hidden')) as last`); return Math.floor(last / PER_SCREEN) + 1;
    },
    /** The shown lines of one of them, counted from 1. */
    async screen(n: number): Promise<PublicLine[]> {
      return (await db.query<Row>(`select ${ROW} from lines l where l.status = 'shown' and l.place >= $1 and l.place < $2 order by l.place`, [(n - 1) * PER_SCREEN, n * PER_SCREEN])).map(forAll);
    },

    /** For the admin. */
    async review(pile: Pile, before: string | undefined, limit: number): Promise<AdminPage> {
      const { rows, next } = await some(pile, before, limit); return { lines: await described(db, rows), next, waiting: await count('waiting'), reported: await count('reported'), reviewFirst };
    },
    /** The admin lets everybody see a line, or nobody. undefined: it is gone. */
    async decide(id: string, to: 'shown' | 'hidden'): Promise<AdminLine | undefined> {
      return db.transaction(async q => {
        if (to === 'hidden') { const [r] = await q.query<Row>(`update lines as l set status = 'hidden', reported = false where l.id = $1 returning ${ROW}`, [id]); return r && (await described(q, [r]))[0]; }
        // back to where it was, if nobody has taken that place meanwhile
        await placing(q); const [r] = await q.query<Row>(`update lines as l set status = 'shown', reported = false, place = case
          when l.place is not null and not exists (select 1 from lines t where t.place = l.place and t.status <> 'hidden' and t.id <> l.id) then l.place else ${FREE} end where l.id = $1 returning ${ROW}`, [id]);
        return r && (await described(q, [r]))[0];
      });
    },
    /** All lines from the device this line came from are hidden at once, with `reviewFirst` only those that wait: how many. undefined: the line is gone, and with it the way to its device. */
    async hideAlike(id: string): Promise<number | undefined> {
      const [line] = await db.query<{ device_hash: string }>('select device_hash from lines where id = $1', [id]); if (!line) return undefined;
      return (await db.query(`update lines set status = 'hidden' where status in (${alike}) and device_hash = $1 returning id`, [line.device_hash])).length;
    },
  };
}
export type Lines = ReturnType<typeof openLines>;

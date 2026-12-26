// What comes from outside, brought into the shapes of src/shared/api.ts or refused. Only the fields named here go any further, so nothing
// else that somebody sends along is ever kept.
import type { Context } from 'hono';
import { capped, MINDS, PAPERS, tidy, type Mind, type Sticker } from '../src/line';
import { DRAWN, EMOJI, EMOJI_KIND, MOST } from '../src/pieces';
import { MOST_KEYS, REASONS, type NewLine, type Reason } from '../src/shared/api';

/** undefined: no JSON object */
export async function jsonOf(c: Context): Promise<Record<string, unknown> | undefined> {
  const o: unknown = await c.req.json().catch(() => undefined); return o && typeof o === 'object' && !Array.isArray(o) ? o as Record<string, unknown> : undefined;
}

/** The random numbers that a page makes for a line and for its browser (src/shared/client.ts). */
export const isNumber = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{12}$/.test(v);

/** The text boxes take no more than this either (`capped`), an emoji being up to eleven units long. Looking for contact data takes long in very long texts. */
const LONGEST = 2700, typed = (text: string) => text.length <= LONGEST && capped(text) === text;
/** Drawn ones and emoji. A photo stays on the device of its writer. */
const KINDS = new Set([...DRAWN.map(d => d.kind), ...EMOJI.map(([sign]) => EMOJI_KIND + sign)]);

function sticker(v: unknown): Sticker | undefined {
  const { kind, x, y, size, rot } = (v ?? {}) as Sticker, within = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo && n <= hi;
  return KINDS.has(kind) && within(x, 0, 1) && within(y, 0, 1) && within(size, 0.02, 1) && within(rot, -100, 100) ? { kind, x, y, size, rot } : undefined;
}

export const reasonOf = (v: unknown): Reason | undefined => REASONS.find(r => r === v);
const mindOf = (v: unknown): Mind | undefined => MINDS.find(m => m.key === v)?.key;

/** no line is longer than this, so nothing longer can be found in one */
const LONGEST_SEARCH = 120;
export function search(q = '', mind = ''): { q: string; mind?: Mind } | undefined {
  const words = q.length <= LONGEST ? tidy(q) : q; return words.length > LONGEST_SEARCH || mind && !mindOf(mind) ? undefined : { q: words, mind: mindOf(mind) };
}

export const keys = (o: Record<string, unknown> | undefined): string[] | undefined => Array.isArray(o?.keys) && o.keys.length <= MOST_KEYS && o.keys.every(isNumber) ? o.keys : undefined;

export function newLine(o: Record<string, unknown> | undefined): NewLine | undefined {
  if (!o || typeof o.text !== 'string' || !typed(o.text) || !isNumber(o.key)) return undefined;
  const mind = mindOf(o.mind), paper = PAPERS.find(p => p.key === o.paper)?.key, form = o.form === 'memo' || o.form === 'postcard' ? o.form : undefined;
  const stickers = Array.isArray(o.stickers) && o.stickers.length <= MOST ? o.stickers.map(sticker) : [undefined];
  if (o.mind !== undefined && !mind || !paper || !form || o.replyTo !== undefined && !isId(o.replyTo) || stickers.includes(undefined)) return undefined;
  return { text: o.text, mind, paper, form, stickers: stickers as Sticker[], replyTo: o.replyTo as string | undefined, key: o.key };
}

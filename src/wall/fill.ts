// A line on the sheet it was given: broken into rows so that its letters get as large as the free part of the sheet allows. Pure calculation.
import { formOf, letters } from '../line';
import { READABLE } from '../slots';
import { letterSize, type Room } from './writing';

/** `width` of a piece of text and the `leading` from row to row, both in letter sizes. `rim`: what a written block has around it. */
export interface Pen { width(text: string): number; leading: number; rim: { w: number; h: number } }

const MOST = formOf('memo').letters;
/** What stands on the wall. Every place has room for a memo; a postcard shows how it begins, and the rest in the hand. */
export function onSheet(text: string): string { const all = letters(text); return all.length > MOST ? `${all.slice(0, MOST - 1).join('').trimEnd()}…` : text; }

/** Rows of at most this width, or nothing when a single part is wider. */
function rowsOf(parts: string[], gap: string, width: (s: string) => number, most: number): string[] | undefined {
  const rows: string[] = [];
  for (const part of parts) {
    const last = rows.at(-1), both = `${last}${gap}${part}`;
    if (last !== undefined && width(both.trim()) <= most) rows[rows.length - 1] = both; else if (width(part) <= most) rows.push(part); else return undefined;
  }
  return rows.map(r => r.trim()).filter(Boolean);
}

export function fill(text: string, room: Room, { width, leading, rim }: Pen): { rows: string[]; size: number } {
  const known = new Map<string, number>(), wide = (s: string) => { let w = known.get(s); if (w === undefined) known.set(s, w = width(s)); return w; };
  const best = (parts: string[], gap: string) => {
    let rows: string[] | undefined, size = letterSize(room, { w: 0, h: leading + rim.h });
    for (; size > 0.01; size *= 0.98) if ((rows = rowsOf(parts, gap, wide, room.w / size - rim.w)) && rows.length * leading + rim.h <= room.h / size) return { rows, size: letterSize(room, { w: Math.max(...rows.map(wide)) + rim.w, h: rows.length * leading + rim.h }) };
    return { rows: [text], size: letterSize(room, { w: wide(text) + rim.w, h: leading + rim.h }) };
  };
  // Korean may break anywhere, but it reads better with whole words: they stay together unless the letters would get too small for that
  const words = best(text.split(' '), ' '), free = best(letters(text), '');
  return words.size >= free.size || words.size >= Math.max(READABLE, free.size * 0.8) ? words : free;
}

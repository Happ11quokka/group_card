// The places for lines on the public wall: which sheets can hold one, and in which order they are given out. Pure calculation.
//
// It was done once, by tools/slots.mjs, and what came out is kept in src/data/sheets.json and slots.json. From then on the files count:
// the server gives a line a number in slots.json, and every browser looks up the same sheet there. Nothing here or in layout.ts may
// make them come out differently any more, or lines that people have written would move; tests/layout/slots.test.ts watches over that.
import { rng, type Rgb, type Sheet } from './layout';
import { FORMS } from './line';
import { findRooms, letterSize, type Room } from './wall/writing';

/** A sheet in sheets.json: x, y, w, h, turn, red, green, blue, curl, backing (1 or 0), seed. */
export type Packed = [number, number, number, number, number, number, number, number, number, number, number];
const round = (v: number) => Math.round(v * 1e4) / 1e4 + 0;           // + 0: never -0, which a file cannot hold
/** To a ten-thousandth of a unit, which nobody can see. */
export const pack = (s: Sheet) => [s.x, s.y, s.w, s.h, s.rot, ...s.color, s.curl, Number(s.backing), s.seed].map(round) as Packed;
export const unpack = ([x, y, w, h, rot, r, g, b, curl, backing, seed]: Packed): Sheet => ({ x, y, w, h, rot, color: [r, g, b] as Rgb, curl, backing: !!backing, seed });

/** A place: a sheet of a panel, both counted as in sheets.json and in PANELS. */
export type Slot = [panel: number, sheet: number];

const LETTERS = FORMS.memo!.letters;
/** Room for one Korean letter, in letter sizes: the widest of the three hands, and the most any of them needs from row to row. */
export const CELL = { w: 0.84, h: 1.02 };
/** A letter of a full line is at least 14 px high where a phone shows 185 px for a unit, its usual distance for reading (camera.ts). */
export const READABLE = 14 / 185;
/** From here on it reads with ease. */
const EASY = 0.1;

/** How large the letters of a full line can be in this room, in panel units. */
export function fullSize(room: Room): number {
  let best = 0;
  for (let rows = 1; rows <= LETTERS; rows++) best = Math.max(best, letterSize(room, { w: Math.ceil(LETTERS / rows) * CELL.w + 0.1, h: rows * CELL.h + 0.14 }));
  return best;
}

/**
 * All places, in the order in which they are given out: after any number of lines every picture is filled to about the same part, and the
 * sheets that read with ease come first on each.
 */
export function findSlots(panels: Sheet[][], seed = 2027): Slot[] {
  const random = rng(seed);
  return panels.flatMap((sheets, panel) => {
    const fit = findRooms(sheets).flatMap((room, sheet) => { const size = room ? fullSize(room) : 0; return size < READABLE ? [] : [{ sheet, order: random() + (size < EASY ? 1 : 0) }]; });
    return fit.sort((a, b) => a.order - b.order).map(({ sheet }, i) => ({ slot: [panel, sheet] as Slot, at: (i + 0.5) / fit.length }));
  }).sort((a, b) => a.at - b.at || a.slot[0] - b.slot[0]).map(s => s.slot);
}

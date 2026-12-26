// Stickers on the example papers. Some papers give up a part of their free room for one before the words are
// shared out, so that a sticker never lies on words or below another paper. Pure calculation.
import { rng, type Sheet } from '../layout';
import type { Mind } from '../line';
import { DRAWN } from '../pieces';
import type { Room, Written } from './writing';

/** `cell` = number in DRAWN; centre relative to the middle of the sheet and turned with it, y up, in panel units. */
export interface Stuck { sheet: number; cell: number; x: number; y: number; size: number; turn: number }
export type Spot = Omit<Stuck, 'cell'>;

const SUITS: Record<Mind, string[]> = {
  불편: ['ticket', 'papers', 'lock', 'runner', 'turtle', 'kettle', 'goguma', 'jar', 'kiosk'],
  제안: ['magnifier', 'magpie', 'kiosk', 'pass', 'ginseng', 'heart', 'cider', 'turtle', 'tiger'],
  바람: ['tiger', 'sheep', 'pouch', 'kite', 'tteokguk', 'lantern', 'yut', 'bow', 'hahoe', 'magpie', 'heart', 'cider'],
};
const cellOf = new Map(DRAWN.map((d, i) => [d.kind, i]));
const SHARE = 0.6, LEAST = 0.215, MOST = 0.42;

/** Takes the place for a sticker out of some rooms: at the side of a wide one, at the foot of a high one. */
export function setAside(sheets: Sheet[], rooms: (Room | undefined)[], seed: number): { rooms: (Room | undefined)[]; spots: Spot[] } {
  const random = rng(seed ^ 0x571c4e5), spots: Spot[] = [];
  const left = rooms.map((r, sheet) => {
    const take = random(), turn = (random() - 0.5) * 0.6, side = random() < 0.65 ? 1 : -1; if (!r || take > SHARE) return r;
    const wide = r.w > r.h * 1.1, size = Math.min(MOST, wide ? Math.min(r.h, r.w * 0.45) : Math.min(r.w, r.h * 0.5));
    if (size < LEAST) return r;
    const s = sheets[sheet], drop = 0.03;                                     // slips a little towards the edge of the paper
    if (wide) {
      spots.push({ sheet, size, turn, x: r.x + side * (r.w - size) / 2 + side * drop, y: r.y - (r.h - size) / 2 * (random() < 0.7 ? 1 : 0) });
      return { ...r, w: r.w - size - 0.02, x: r.x - side * (size + 0.02) / 2 };
    }
    spots.push({ sheet, size, turn, x: r.x + side * (r.w - size) / 2, y: Math.max(r.y - (r.h - size) / 2 - drop, -s.h / 2 + size * 0.45) });
    return { ...r, h: r.h - size - 0.02, y: r.y + (size + 0.02) / 2 };
  });
  return { rooms: left, spots };
}

/** Which sticker goes where: one that suits the mood of the words beside it, not the same one again nearby. */
export function chooseStickers(sheets: Sheet[], spots: Spot[], written: Written[], mind: (line: number) => Mind, seed: number): Stuck[] {
  const random = rng(seed ^ 0x2b1d), lineOn = new Map(written.map(w => [w.sheet, w.line])), out: Stuck[] = [], used = DRAWN.map(() => 0);
  for (const spot of spots) {
    const s = sheets[spot.sheet], line = lineOn.get(spot.sheet), cells = SUITS[line === undefined ? '바람' : mind(line)].map(k => cellOf.get(k)!);
    const near = new Set(out.filter(o => Math.hypot(sheets[o.sheet].x - s.x, sheets[o.sheet].y - s.y) < 3).map(o => o.cell));
    const rank = cells.map(cell => ({ cell, v: used[cell] + (near.has(cell) ? 9 : 0) + random() })).sort((a, b) => a.v - b.v);
    used[rank[0].cell]++; out.push({ ...spot, cell: rank[0].cell });
  }
  return out;
}

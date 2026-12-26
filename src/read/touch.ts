// Which paper a finger means. Pure calculation.
import type { Sheet } from '../layout';
import type { Point } from '../screen';
import type { Hung } from '../textLayer';
import type { Note } from '../wall/wall';

/** Distance of a point of the panel to a box that is turned with its sheet, 0 = inside. */
function away(s: Sheet, b: { x: number; y: number; w: number; h: number }, p: Point) {
  const dx = p.x - s.x, dy = p.y - s.y, c = Math.cos(s.rot), q = Math.sin(s.rot);
  return Math.hypot(Math.max(0, Math.abs(dx * c + dy * q - b.x) - b.w / 2), Math.max(0, Math.abs(dy * c - dx * q - b.y) - b.h / 2));
}
export const contains = (s: Sheet, p: Point) => !away(s, { x: 0, y: 0, w: s.w, h: s.h }, p);

/** The written sheet under a point. Fingers are not exact: words closer than `near` count when there is only a scrap. */
export function noteAt({ sheets, written }: Pick<Hung, 'sheets' | 'written'>, p: Point, near: number): Note | undefined {
  const top = sheets.findLastIndex(s => contains(s, p)); if (top < 0) return undefined;
  return written.find(n => n.sheet === top) ?? written.map(n => ({ n, d: away(sheets[n.sheet], n.room, p) })).filter(o => o.d < near).sort((a, b) => a.d - b.d)[0]?.n;
}

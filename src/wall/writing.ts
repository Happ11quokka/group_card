// Decides where on each sheet there is room to write, and which line goes there. Pure calculation.
import { rng, type Sheet } from '../layout';

/** Free part of a sheet, relative to its centre and turned with it, in panel units. */
export interface Room { x: number; y: number; w: number; h: number }
/** Size of a written block in multiples of the letter size. */
export interface Shape { w: number; h: number }
/** `size` is the letter size in panel units. */
export interface Written { sheet: number; room: Room; line: number; shape: number; size: number; /** which of the kept places, as an index into the given ones */ seat?: number }
/** A line that has to hang near a certain spot. */
export interface Seat { line: number; x: number; y: number }

const N = 12, EDGE = 0.07, TOP = 0.17;             // margins, the top one leaves space for the pin
export const LARGEST = 0.17, SMALLEST = 0.066;       // letter sizes in panel units

/** True if a later sheet covers this spot of sheet `i` (relative to its centre, turned with it). */
export function isCovered(sheets: Sheet[], i: number, lx: number, ly: number, margin = 0): boolean {
  return isUnder(sheets[i], sheets.slice(i + 1), lx, ly, margin);
}

function isUnder(s: Sheet, above: Sheet[], lx: number, ly: number, margin: number): boolean {
  const x = s.x + lx * Math.cos(s.rot) - ly * Math.sin(s.rot), y = s.y + lx * Math.sin(s.rot) + ly * Math.cos(s.rot);
  return above.some(o => {
    const dx = x - o.x, dy = y - o.y, c = Math.cos(o.rot), q = Math.sin(o.rot);
    return Math.abs(dx * c + dy * q) < o.w / 2 + margin && Math.abs(dy * c - dx * q) < o.h / 2 + margin;
  });
}

export const findRooms = (sheets: Sheet[]) => sheets.map((_, i) => roomOn(sheets, i));

/** The best rectangle on a sheet that no later sheet covers; undefined where nothing useful is left. */
export function roomOn(sheets: Sheet[], i: number): Room | undefined {
  const s = sheets[i]; if (s.backing) return undefined;
  const iw = s.w * (1 - 2 * EDGE), ih = s.h * (1 - EDGE - TOP), left = -iw / 2, low = -s.h / 2 + s.h * EDGE;
  // only sheets that can touch this one at all
  const reach = Math.hypot(s.w, s.h) / 2 + 0.05, above = sheets.slice(i + 1).filter(o => Math.hypot(o.x - s.x, o.y - s.y) < reach + Math.hypot(o.w, o.h) / 2);
  // sum[y][x] = number of covered cells below and left of (x, y)
  const sum = Array.from({ length: N + 1 }, () => new Uint16Array(N + 1));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const lx = left + (x + 0.5) / N * iw, ly = low + (y + 0.5) / N * ih;
    const hit = isUnder(s, above, lx, ly, 0.025);
    sum[y + 1][x + 1] = sum[y][x + 1] + sum[y + 1][x] - sum[y][x] + (hit ? 1 : 0);
  }
  let best: Room | undefined, score = 0;
  for (let y0 = 0; y0 < N; y0++) for (let y1 = y0 + 2; y1 <= N; y1++) for (let x0 = 0; x0 < N; x0++) for (let x1 = x0 + 3; x1 <= N; x1++) {
    if (sum[y1][x1] - sum[y0][x1] - sum[y1][x0] + sum[y0][x0]) continue;
    const w = (x1 - x0) / N * iw, h = (y1 - y0) / N * ih, v = Math.min(w, h * 2.2) * Math.min(h, w * 1.1);
    if (v > score) { score = v; best = { x: left + (x0 + x1) / 2 / N * iw, y: low + (y0 + y1) / 2 / N * ih, w, h }; }
  }
  return best;
}

export const letterSize = (r: Room, s: Shape) => Math.min(r.w / s.w, r.h / s.h, LARGEST);

/**
 * Shares the lines out over the sheets. `shapes[line]` lists the ways a line can be broken into rows.
 * Every line is used about equally often, never close to itself, and long lines get the roomy sheets.
 * `seats` keeps places for certain lines; lines from number `common` on hang nowhere else.
 */
export function shareLines(sheets: Sheet[], rooms: (Room | undefined)[], shapes: Shape[][], seed: number, seats: (Seat | undefined)[] = [], common = shapes.length): Written[] {
  const random = rng(seed), used = shapes.map(() => 0), places: Sheet[][] = shapes.map(() => []);
  const free = rooms.flatMap((room, sheet) => room ? [{ room, sheet }] : []);
  // tight sheets choose first, they can only take short lines
  free.sort((a, b) => a.room.w * a.room.h - b.room.w * b.room.h);
  const out: Written[] = [];
  for (const { room, sheet } of free) {
    const s = sheets[sheet];
    let best = -1, shape = 0, score = Infinity;
    shapes.forEach((ways, line) => line < common && ways.forEach((w, i) => {
      const size = letterSize(room, w); if (size < SMALLEST) return;
      const close = places[line].reduce((m, p) => Math.min(m, Math.hypot(p.x - s.x, p.y - s.y)), 9);
      const v = used[line] * 0.9 + Math.max(0, 5 - close) + Math.max(0, 0.115 - size) * 60 + random() * 0.6;
      if (v < score) { score = v; best = line; shape = i; }
    }));
    if (best < 0) continue;                            // too small for a whole line
    used[best]++; places[best].push(s); out.push({ sheet, room, line: best, shape, size: letterSize(room, shapes[best][shape]) });
  }
  // the kept places last: each takes over a sheet close by on which its line can be read well
  seats.forEach((seat, i) => {
    if (!seat) return;
    let best: Written | undefined, choice = {}, least = Infinity;
    for (const w of out) {
      if (w.seat !== undefined) continue;
      const sizes = shapes[seat.line].map(s => letterSize(w.room, s)), size = Math.max(...sizes), s = sheets[w.sheet];
      const v = Math.hypot(s.x - seat.x, s.y - seat.y) + Math.max(0, 0.13 - size) * 40; if (size < SMALLEST || v >= least) continue;
      least = v; best = w; choice = { size, shape: sizes.indexOf(size) };
    }
    if (best) Object.assign(best, choice, { line: seat.line, seat: i });
  });
  return out;
}

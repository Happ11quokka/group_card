// Where a thread is sewn to a paper, and how it hangs. Pure calculation.
import type { Sheet } from '../layout';
import { isCovered, type Written } from './writing';

/** The end of a thread on a paper, in panel units. `way` = the direction in which its last stitches run over the paper, in radians. */
export interface Tie { panel: number; x: number; y: number; way: number }

/** How far the stitches reach from the knot. */
export const SEAM = 0.17;

/**
 * A spot that no other paper hides, off the words, high up on the sheet rather than low, and such that the thread does
 * not run over the words on its way `towards` the other paper (a direction in the units of the wall).
 */
export function tiePlace(sheets: Sheet[], note: Written & { words: { w: number; h: number } }, towards = { x: 0, y: 1 }): Omit<Tie, 'panel'> {
  const s = sheets[note.sheet], reach = Math.hypot(s.w, s.h) / 2 + 0.1, near = [s, ...sheets.slice(note.sheet + 1).filter(o => Math.hypot(o.x - s.x, o.y - s.y) < reach + Math.hypot(o.w, o.h) / 2)], N = 12, out = (v: number, half: number) => Math.max(0, Math.abs(v) - half);
  const far = Math.hypot(towards.x, towards.y) || 1, tx = (towards.x * Math.cos(s.rot) + towards.y * Math.sin(s.rot)) / far, ty = (towards.y * Math.cos(s.rot) - towards.x * Math.sin(s.rot)) / far;
  const crossed = (x: number, y: number) => { let n = 0; for (let k = 1; k <= 12; k++) { const px = x + tx * k * 0.1 - note.room.x, py = y + ty * k * 0.1 - note.room.y; if (Math.abs(px) < note.words.w / 2 && Math.abs(py) < note.words.h / 2) n++; } return n; };
  let best = { x: 0, y: 0, way: 0 }, least = Infinity;
  const hides = (x: number, y: number) => Math.abs(x) > s.w * 0.47 || Math.abs(y) > s.h * 0.47 || isCovered(near, 0, x, y, 0.045);
  const free = (x: number, y: number) => Math.hypot(out(x - note.room.x, note.words.w / 2), out(y - note.room.y, note.words.h / 2));
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = (i / N - 0.5) * s.w * 0.88, y = (j / N - 0.5) * s.h * 0.88, here = (hides(x, y) ? 9 : 0) + crossed(x, y) * 0.16 + (0.5 - y / s.h) * 0.6 + Math.abs(x) / s.w * 0.25;
    if (here >= least) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const half = [x + dx * SEAM / 2, y + dy * SEAM / 2] as const, end = [x + dx * SEAM, y + dy * SEAM] as const;
      const v = here + (hides(...half) ? 4 : 0) + (hides(...end) ? 4 : 0) + Math.max(0, 0.08 - Math.min(free(x, y), free(...half), free(...end))) * 30 + (dx ? 0 : 0.1) + Math.max(0, dx * tx + dy * ty) * 0.5;
      if (v < least) { least = v; best = { x, y, way: Math.atan2(dy, dx) }; }
    }
  }
  const c = Math.cos(s.rot), q = Math.sin(s.rot);
  return { x: s.x + best.x * c - best.y * q, y: s.y + best.x * q + best.y * c, way: best.way + s.rot };
}

/** So many threads of others run through what one is looking at; of the rest only the stitches at both ends are left. */
export const FEW = 2;
/**
 * Which threads are drawn from end to end, and do not only show that there is one. `matters`: the visitor's own ones, those of a lit topic or of the
 * paper in the hand. `away`: how far its nearer end is from the middle of the window, `reach`: how far is still near. As long as there are only a few, all of them.
 */
export function whole(threads: { matters: boolean; away: number }[], reach: number): boolean[] {
  const others = threads.filter(t => !t.matters), near = new Set(others.length <= FEW ? others : others.filter(t => t.away <= reach).sort((a, b) => a.away - b.away).slice(0, FEW)); return threads.map(t => t.matters || near.has(t));
}

/** How a thread between two points hangs when it is at rest: depth of its middle, and how far it bows aside when they are above each other. */
export function hanging(dx: number, dy: number, seed: number): { sag: number; bow: number } {
  const far = Math.hypot(dx, dy) || 1e-6, loose = Math.min(0.17 * far, 0.42 + 0.045 * far) * (0.8 + 0.45 * seed);
  return { sag: loose, bow: loose * 0.55 * Math.abs(dy) / far * (seed > 0.5 ? 1 : -1) };
}

/** Swings back to 0, a little beyond and back again, like thread in still air. Exact for any step. */
export class Sway {
  at = 0; speed = 0;
  constructor(private stiff = 90, private drag = 7) {}
  push(v: number) { this.speed += v; }
  /** `dt` in seconds; true while it moves */
  step(dt: number): boolean {
    const w = Math.sqrt(this.stiff - this.drag ** 2 / 4), k = Math.exp(-this.drag / 2 * dt), c = Math.cos(w * dt), s = Math.sin(w * dt), { at, speed } = this;
    this.at = k * (at * c + (speed + this.drag / 2 * at) / w * s);
    this.speed = k * (speed * c - (this.stiff * at + this.drag / 2 * speed) / w * s);
    if (Math.abs(this.at) + Math.abs(this.speed) * 0.1 > 0.002) return true;
    this.at = this.speed = 0; return false;
  }
}

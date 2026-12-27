// Where to stand for reading. Pure calculation.
import type { Point } from '../screen';

/** The middle of a window of `w` x `h` that holds the first of these points and, of the others, as many of the closest as fit in with it. */
export function around([first, ...others]: Point[], w: number, h: number): Point {
  let l = first.x, r = first.x, b = first.y, t = first.y; const away = (p: Point) => Math.hypot(p.x - first.x, p.y - first.y);
  for (const p of others.sort((a, b) => away(a) - away(b))) {
    const grown = [Math.min(l, p.x), Math.max(r, p.x), Math.min(b, p.y), Math.max(t, p.y)]; if (grown[1] - grown[0] <= w && grown[3] - grown[2] <= h) [l, r, b, t] = grown;
  }
  return { x: (l + r) / 2, y: (b + t) / 2 };
}

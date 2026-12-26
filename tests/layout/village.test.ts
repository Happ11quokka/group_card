import { describe, expect, it } from 'vitest';
import { FREE, height, HOUSE, placeAt, PLACES, STANDS, TAKEN, WALLS } from '../../src/village/plan';
import { viewFrom } from '../../src/village/view';
import { Ground, type Point } from '../../src/village/walk';

const ground = new Ground(FREE, TAKEN);
/** every spot the way touches, a hand apart */
function along(from: Point, way: Point[]) {
  const all: Point[] = [from]; let at = from;
  for (const to of way) { const n = Math.ceil(Math.hypot(to[0] - at[0], to[1] - at[1]) / 0.1); for (let i = 1; i <= n; i++) all.push([at[0] + (to[0] - at[0]) * i / n, at[1] + (to[1] - at[1]) * i / n]); at = to; } return all;
}
/** all free spots half a step apart */
const spots = (() => { const all: Point[] = []; for (let x = -9; x <= 14; x += 0.5) for (let z = -14; z <= 9; z += 0.5) if (ground.isFree([x, z])) all.push([x, z]); return all; })();

describe('the way through the village', () => {
  it('leads from every place to every other one, and never through a wall or a thing', () => {
    for (const a of PLACES) for (const b of PLACES) {
      const way = ground.way(a.spot, b.spot), end = way.at(-1)!; expect(end, `${a.id} to ${b.id}`).toEqual(b.spot); expect(placeAt(end)).toBe(b.id);
      for (const p of along(a.spot, way)) expect(ground.isFree(p), `${a.id} to ${b.id} at ${p}`).toBe(true);
    }
  });
  it('is there from every free spot, so nobody is caught anywhere', () => {
    expect(spots.length).toBeGreaterThan(300);
    for (const p of spots.filter((_, i) => i % 5 === 0)) { const way = ground.way(p, [0, 5.6]); expect(way.at(-1), String(p)).toEqual([0, 5.6]); for (const q of along(p, way)) expect(ground.isFree(q), `${p} at ${q}`).toBe(true); }
  });
  it('goes as near as it can to a spot nobody can stand on', () => {
    for (const to of [[0, -12.5], [HOUSE.x, HOUSE.z - 1.9], [-30, 3], [5, 0], [0, 40]] as Point[]) { const end = ground.way([0, 5.6], to).at(-1)!; expect(ground.isFree(end), String(to)).toBe(true); }
  });
  it('passes the wall only through the gate and the front of the house only over the steps', () => {
    for (const p of spots) { if (Math.abs(p[1]) < 1) expect(Math.abs(p[0])).toBeLessThan(1); if (p[1] < HOUSE.z + 2.3 && p[0] > HOUSE.x - HOUSE.half[0]) expect(Math.abs(p[0] - HOUSE.x)).toBeLessThan(HOUSE.study); }
  });
  it('climbs no more than a step at once', () => {
    for (const a of PLACES) for (const b of PLACES) { let last = height(a.spot); for (const p of along(a.spot, ground.way(a.spot, b.spot))) { expect(Math.abs(height(p) - last), `${a.id} to ${b.id} at ${p}`).toBeLessThan(0.3); last = height(p); } }
  });
  it('slides along a wall when keys lead against it', () => {
    let at: Point = [0, 5.6]; for (let i = 0; i < 400; i++) { at = ground.step(at, 0.05, -0.05); expect(ground.isFree(at)).toBe(true); } expect(at[0]).toBeGreaterThan(5);
  });
});

describe('room for what comes later', () => {
  it('is not walked through: the folding screen, the full ones, the wall for examples', () => {
    const { screen, finished, examples } = STANDS;
    for (const p of spots) { expect(Math.abs(p[0] - screen.x) < screen.width / 2 && Math.abs(p[1] - screen.z) < screen.depth / 2 && p[1] < -11.5, String(p)).toBe(false); for (const f of finished) expect(Math.abs(p[0] - f.x) < f.width / 2 && p[1] < f.z + 0.5 && p[1] > 0, String(p)).toBe(false); }
    expect(examples.z).toBeLessThan(HOUSE.z); expect(STANDS.lanterns.length).toBeGreaterThanOrEqual(20); for (const [x, y, z] of STANDS.lanterns) { expect(x).toBeGreaterThan(WALLS.left); expect(x).toBeLessThan(WALLS.right); expect(y).toBeGreaterThan(1.5); expect(z).toBeGreaterThan(WALLS.back); }
  });
});

describe('the eye of the visitor', () => {
  it('is never inside a wall or the house, and always has the sheep before it', () => {
    for (const aspect of [0.44, 0.7, 1.6, 2.4]) for (const p of spots) {
      const { eye: [x, y, z], at, fov } = viewFrom(p, aspect), where = `${p} seen from ${[x, y, z].map(v => v.toFixed(1))}, window ${aspect}`;
      if (Math.abs(z) < 0.9) { expect(Math.abs(x), where).toBeLessThan(1.4); expect(y, where).toBeLessThan(3); } expect(z, where).toBeGreaterThan(HOUSE.z + HOUSE.half[1] + 1.5);
      // the middle of the sheep lies in the window, not only somewhere before the eye
      const to = [at[0] - x, at[1] - y, at[2] - z], n = Math.hypot(...to), f = to.map(v => v / n), side = [-f[2], 0, f[0]].map(v => v / Math.hypot(f[0], f[2])), up = [side[1] * f[2] - side[2] * f[1], side[2] * f[0] - side[0] * f[2], side[0] * f[1] - side[1] * f[0]];
      const d = [p[0] - x, height(p) + 0.9 - y, p[1] - z], dot = (a: number[]) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], deep = dot(f), half = Math.tan(fov * Math.PI / 360) * deep;
      expect(deep, where).toBeGreaterThan(3.5); expect(Math.abs(dot(side)) / (half * aspect), where).toBeLessThan(0.8); expect(Math.abs(dot(up)) / half, where).toBeLessThan(0.75);
    }
  });
});

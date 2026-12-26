// Where the visitor's eye is. It always looks into the picture, never back out of it, and follows from the place of the sheep alone, so every
// spot has one view that can be looked at and judged. Through the gate it goes behind the sheep, low enough for the lintel.
import { HOUSE } from './plan';
import type { Point } from './walk';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
export interface View { eye: [number, number, number]; at: [number, number, number]; fov: number }

export function viewFrom([x, z]: Point, aspect: number): View {
  const tall = 1 - ease(0.55, 1.5, aspect), away = mix(8.2, 9.4, tall);
  // before the gate the eye keeps its distance; while the sheep crosses it the eye catches up, and in the yard it stays inside the wall
  const inside = Math.min(-1.15, z + away + 0.6), ez = z > -6.4 ? mix(-1.15, 3.2 + away, ease(-6.4, 3.2, z)) + Math.max(0, z - 3.2) : inside;
  const passing = 1 - ease(1.2, 6, Math.abs(ez - 0.2)), ex = x * mix(mix(0.86, 1, tall), 0.1, passing), rise = ease(-4.8, -7.2, z), ey = mix(mix(3.3, 3.7, tall), 1.95 + 0.95 * rise, passing);                        // in the yard it looks over the sheep at the folding screen
  const gate = ease(-3, 4, z), close = mix(0.25, 0.55, tall) * (1 - ease(5, 8, ez - z)), at: View['at'] = [x * mix(0.94, 1, tall), mix(mix(1.45, 1.9, tall), mix(1.7, 2.3, tall), gate) - close + 0.3 * rise * passing, z - mix(2.5, 4.5, gate)];
  // the study is seen from before the house, like a room in a doll's house, whatever the sheep does in it
  const front = HOUSE.z + HOUSE.half[1], room = Math.abs(x - HOUSE.x) < HOUSE.study ? ease(front + 1.6, front - 0.5, z) : 0;
  const eye: View['eye'] = [ex, ey, ez], seat: View['eye'] = [mix(x, HOUSE.x, 0.8), mix(2.35, 2.55, tall), front + mix(5, 8.2, tall)], middle: View['at'] = [mix(x, HOUSE.x, 0.85), mix(1.95, 2.35, tall), HOUSE.z];
  return { eye: eye.map((v, i) => mix(v, seat[i], room)) as View['eye'], at: at.map((v, i) => mix(v, middle[i], room)) as View['at'], fov: mix(42, 60, tall) };
}

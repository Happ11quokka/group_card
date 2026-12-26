// Where the 청사초롱 hang: ropes over the yard and hooks along the eaves, and in which order they are taken. Only numbers.
//
// One 나도요 lights one lantern. The first few hang over the folding screen from the beginning, unlit: they show what a 나도요 does, and
// a yard where nobody has said it yet looks ready, not empty. Everything beyond them, ropes included, is there only once it is lit.
import { STANDS } from './plan';

export type Spot = [x: number, y: number, z: number];
/** From one end to the other, hanging through by `sag` in the middle, with room for `many` lanterns. */
export interface Rope { from: Spot; to: Spot; sag: number; many: number }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** the spot at 0..1 along a rope */
export const along = ({ from, to, sag }: Rope, t: number): Spot => [mix(from[0], to[0], t), mix(from[1], to[1], t) - sag * 4 * t * (1 - t), mix(from[2], to[2], t)];

/** The long ropes that carry the others run from poles at the back of the yard, up to poles beside the way in, and down to the wall at its front: so every row hangs higher than the one behind it, and all of them are seen. */
const BACK = -13.9, MIDDLE = -5.2, FRONT = -1;
interface Long { back: Rope; front: Rope }
const long = (x: number, end = x): Long => ({ back: { from: [x, 4.75, BACK], to: [x, 5.95, MIDDLE], sag: 0.1, many: 0 }, front: { from: [x, 5.95, MIDDLE], to: [end, 4.4, FRONT], sag: 0.15, many: 0 } });
const on = ({ back, front }: Long, z: number): Spot => z < MIDDLE ? along(back, (z - BACK) / (MIDDLE - BACK)) : along(front, (z - MIDDLE) / (FRONT - MIDDLE));
/** the sides of the canopy over the way, and of the one over the jars. The house stands to the right, so there they end before it */
const X = 3.1, LEFT = long(-X, -2.5), RIGHT = long(X, 2.5), FAR = long(-9.7);
const across = (z: number, a: Long, b: Long, many: number): Rope => ({ from: on(a, z), to: on(b, z), sag: 0.26, many });
const ROWS = [-12.5, -10.5, -8.5, -6.5, -4.5];

/** over the folding screen; its lanterns are always there */
const FIRST: Rope = { from: [-X, 3.95, BACK], to: [X, 3.95, BACK], sag: 0.2, many: 9 };
const OVER = ROWS.map(z => across(z, LEFT, RIGHT, 12)), JARS = ROWS.map(z => across(z, FAR, LEFT, 13));
/** outside along the wall from the roof of the gate, before the house, and beside the folding screen */
const LANE = [-1, 1].map((side): Rope => ({ from: [side * 2.7, 3.75, 0.4], to: [side * 13.5, 3.7, 0.4], sag: 0.35, many: 17 }));
const HOUSE_FRONT = [-6.6, -5.2, -3.8].map((z): Rope => { const [x, y] = on(RIGHT, z); return { from: [x, y, z], to: [14.6, y, z], sag: 0.4, many: 18 }; });
const BESIDE: Rope = { from: [-9.7, 3.5, BACK], to: [-X, 3.5, BACK], sag: 0.25, many: 11 };

export interface Hook { at: Spot; /** the rope it hangs from; without one it is a hook under the eaves */ rope?: Rope }
const onRope = (rope: Rope): Hook[] => { const middle = (rope.from[0] + rope.to[0]) / 2, near = Math.abs(middle) < 0.1 ? 0 : rope.from[0]; return Array.from({ length: rope.many }, (_, i) => ({ at: along(rope, (i + 0.5) / rope.many), rope })).sort((a, b) => Math.abs(a.at[0] - near) - Math.abs(b.at[0] - near) || a.at[0] - b.at[0]); };        // from the middle of the yard
const eaves = (at: Spot[]): Hook[] => at.map(a => ({ at: a }));
/** Every place for a lantern, the first one to be lit first: over the way, where everybody sees them, then in all of the village. */
export const HOOKS: Hook[] = [...onRope(FIRST), ...eaves(STANDS.lanterns.gate), ...OVER.slice(0, 3).flatMap(onRope), ...eaves(STANDS.lanterns.house), ...OVER.slice(3).flatMap(onRope), ...LANE.flatMap(onRope), ...onRope(BESIDE).reverse(), ...JARS.flatMap(onRope), ...HOUSE_FRONT.flatMap(onRope)];
/** the first few hang there before anybody has lit them: over the folding screen and at the gate */
export const UNLIT = FIRST.many + STANDS.lanterns.gate.length;
/** more than these are only told as a number */
export const MOST = HOOKS.length;

/** What hangs in the village when `metoo` people have said 나도요, with the ropes and poles it needs. */
export function hung(metoo: number) {
  const lit = HOOKS.slice(0, metoo), unlit = HOOKS.slice(lit.length, UNLIT), ropes = [...new Set([...lit, ...unlit].flatMap(h => h.rope ?? []))], poles: Spot[] = [FIRST.from, FIRST.to];
  const used = (...some: Rope[]) => some.some(r => ropes.includes(r)), carry = (...some: Long[]) => { for (const { back, front } of some) { ropes.push(back, front); poles.push(back.from, back.to); } };
  if (used(...OVER)) carry(LEFT, RIGHT); if (used(...JARS)) { carry(FAR); poles.push(FAR.front.to); } else if (used(BESIDE)) poles.push(BESIDE.from); for (const r of [...LANE, ...HOUSE_FRONT]) if (used(r)) poles.push(r.to);
  return { lit, unlit, ropes, /** their tops */ poles };
}

// The red sheep in its new year's clothes. As a paper doll it has a front, a side and a back, and turns over like one when it changes its direction.
import { Group, type Object3D } from 'three';
import { corners, Sheaf, wideness, type Sheets } from './paper';
import { shade } from './shade';

export interface Pose {
  /** the direction it looks in: 0 = to the visitor, growing to the right */
  turn: number;
  /** steps taken so far; half of one is the left foot */
  steps: number;
  /** 0 stands, 1 walks */
  going: number;
  /** 0..1 how far it bows */
  bow: number;
  /** seconds since the last time */
  dt: number;
  /** at once, without turning over */
  still: boolean;
}
export interface Figure { object: Object3D; show(pose: Pose): /** still turning over */ boolean }

const under = () => { const m = shade(1.35, 0.62); m.position.set(0.16, 0.012, 0); return m; };
const SIDES = ['sheep-front', 'sheep-back', 'sheep-side'] as const;
export function doll(sheets: Sheets, high: number): Figure {
  const object = new Group(), body = new Group(), papers = SIDES.map(part => { const s = new Sheaf(1), w = high * wideness('figures', part) / 2; s.face([[-w, 0, 0], [w, 0, 0], [w, high, 0], [-w, high, 0]], 0xffffff, { uv: corners('figures', part) }, 0); return s.build(sheets.figures, 'none'); });
  body.add(...papers); object.add(body, under()); body.position.y = -0.02;
  /** which side is asked for: its number, less than nothing if mirrored; and the one that is seen */
  let asked = 0, shown: number | undefined, wide = 1;
  return {
    object,
    show({ turn, steps, going, bow, dt, still }) {
      const a = Math.atan2(Math.sin(turn), Math.cos(turn)), flat = Math.abs(a), kept = (side: number) => Math.abs(asked) === side ? 0.12 : -0.12;          // keeps its side a little longer, or it would flutter on slanting ways
      asked = flat < 0.62 + kept(0) ? 0 : flat > 2.55 - kept(1) ? 1 : a > 0 ? 2 : -2;
      // turning over: narrower until only the edge is seen, then the other side
      if (still || shown === undefined) { shown = asked; wide = 1; } else if (shown !== asked) { wide -= dt * 9; if (wide <= 0.06) { shown = asked; wide = 0.06; } } else wide = Math.min(1, wide + dt * 9);
      papers.forEach((p, i) => { p.visible = i === Math.abs(shown!); });
      const step = steps * Math.PI * 2, lift = Math.abs(Math.sin(step)) * going, profile = Math.abs(shown) === 2;
      body.scale.set(wide * (shown < 0 ? -1 : 1), 1 + (lift - 0.5) * 0.045 * going, 1);
      body.rotation.set(bow * 0.42, 0, Math.sin(step) * going * (profile ? 0.075 : 0.1)); body.position.y = lift * 0.11 - 0.02 - bow * 0.02;
      return wide < 1 || shown !== asked;
    },
  };
}

/** The same with a model: it turns as a whole and rocks from one foot to the other. */
export function solid(model: Object3D): Figure {
  const object = new Group(), body = new Group(); body.add(model); object.add(body, under()); let at: number | undefined;
  return {
    object,
    show({ turn, steps, going, bow, dt, still }) {
      const way = Math.atan2(Math.sin(turn - (at ?? turn)), Math.cos(turn - (at ?? turn))); at = still || at === undefined ? turn : at + way * Math.min(1, dt * 9);
      const step = steps * Math.PI * 2; body.rotation.set(0, at, 0); model.rotation.set(bow * 0.42, 0, Math.sin(step) * going * 0.08); body.position.y = Math.abs(Math.sin(step)) * going * 0.09; return !still && Math.abs(way) > 0.01;
    },
  };
}

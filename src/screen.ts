// The folding screen: where the six panels hang, how the screen folds, and what a point of a panel
// looks like from the camera. Pure calculation, no DOM and no WebGL.
//
// Two kinds of coordinates. "Panel": 0..9 x 0..16 inside one panel, see layout.ts. "Wall": one flat plane with all
// panels on it, used by the camera. A folded screen is only drawn differently, wall coordinates never change.

import { PANEL } from './layout';
import type { Area, View } from './camera';

/** silk border around a painting; neighbouring panels touch */
export const BORDER = 0.36;
export const PITCH = PANEL.w + 2 * BORDER, TALL = PANEL.h + 2 * BORDER;
/** vertical opening angle of the camera, in degrees */
export const FOV = 24;
/** how far every panel turns when the whole screen is in view */
const TURN = 24 * Math.PI / 180, SQUEEZE = Math.cos(TURN);
const ROW_GAP = 3.7;                                // room for the names under the panels, at least

/** height of the row of scrolls under an upright screen, and what is free above it, in units */
const STRIP = 9.6, OVER = 0.6;

export interface Point { x: number; y: number }
export interface Arrangement {
  columns: number;
  /** bottom-left corner of every painting, in wall coordinates */
  panels: Point[];
  /** all panels with their borders, laid flat: as far as one can walk */
  wall: Area;
  /** what has to be visible when standing furthest away; includes the room for the hanging scrolls */
  whole: Area;
  /** free places for the four hanging scrolls (#12), true to size at the furthest distance */
  scrolls: Area[];
}

/**
 * One row on wide screens, two rows of three on upright ones. Without `scrolls` the pictures get their room. `names`: how much room
 * the names need under each row of an upright screen, in units; on a small phone that is more than usual.
 */
export function arrange(count: number, upright: boolean, { scrolls = true, names = ROW_GAP } = {}): Arrangement {
  const columns = upright ? Math.ceil(count / 2) : count, rows = Math.ceil(count / columns);
  const under = upright ? names : ROW_GAP, w = columns * PITCH, h = rows * TALL + (rows - 1) * under;
  const panels = Array.from({ length: count }, (_, i) => ({
    x: (i % columns) * PITCH + BORDER, y: h - TALL - Math.floor(i / columns) * (TALL + under) + BORDER,
  }));
  const wall: Area = { x: 0, y: 0, w, h }, folded = w * SQUEEZE, left = (w - folded) / 2, right = left + folded;
  if (!scrolls) return { columns, panels, wall, whole: { x: left - (upright ? 0.5 : 1.5), y: -under, w: folded + (upright ? 1 : 3), h: h + under + OVER }, scrolls: [] };
  if (upright) {
    // the scrolls hang side by side under the second row
    const strip = STRIP, gap = 0.9, sw = (folded - 3 * gap) / 4;
    return {
      columns, panels, wall, whole: { x: left - 0.5, y: -under - strip, w: folded + 1, h: h + under + strip + OVER },
      scrolls: [0, 1, 2, 3].map(i => ({ x: left + i * (sw + gap), y: -under - strip, w: sw, h: strip })),
    };
  }
  // two above each other on both sides
  const sw = 4.2, sh = 7.8, side = sw + 1.8;
  return {
    columns, panels, wall, whole: { x: left - side, y: -ROW_GAP, w: folded + 2 * side, h: h + 2 * ROW_GAP },
    scrolls: [left - side + 0.7, right + side - 0.7 - sw].flatMap(x => [h - sh, 0].map(y => ({ x, y, w: sw, h: sh }))),
  };
}

/**
 * For an upright screen on which `width` x `height` CSS pixels are free: the room for names of `high` pixels in units, as for
 * `arrange`, and how wide a name may be. The smaller the pictures get, the more of them is needed for letters that stay the same.
 */
export function roomForNames(count: number, width: number, height: number, high: number, scrolls = true): { names: number; wide: number } {
  const columns = Math.ceil(count / 2), rows = 2, rest = rows * TALL + (scrolls ? STRIP : 0) + OVER, across = columns * PITCH * SQUEEZE + 1;
  const scale = (names: number) => Math.min(width / across, height / (rest + rows * names)), usual = scale(ROW_GAP);
  const k = usual * ROW_GAP >= high ? usual : Math.min(width / across, Math.max(1, height - rows * high) / rest);
  return { names: Math.max(ROW_GAP, high / k), wide: PITCH * SQUEEZE * k };
}

/** The painting itself as an area of the wall. */
export const panelArea = (a: Arrangement, i: number): Area => ({ ...a.panels[i], w: PANEL.w, h: PANEL.h });

export function nearestPanel(a: Arrangement, p: Point): number {
  let best = 0, least = Infinity;
  a.panels.forEach((o, i) => {
    const d = Math.hypot((p.x - o.x - PANEL.w / 2) / PITCH, (p.y - o.y - PANEL.h / 2) / TALL);
    if (d < least) { least = d; best = i; }
  });
  return best;
}

/** `fold` 0 = flat on the wall, 1 = standing in a zigzag. */
export interface Pose { x: number; y: number; turn: number }
const turnOf = (fold: number) => TURN * fold;
/** Folding makes the row shorter, towards its middle. */
export const squeezed = (a: Arrangement, x: number, fold: number) => a.wall.w / 2 + (x - a.wall.w / 2) * Math.cos(turnOf(fold));

/** Centre and turn of a panel in space. Its hinges lie before and behind the wall plane in turns. */
export function pose(a: Arrangement, i: number, fold: number): Pose {
  const o = a.panels[i];
  return { x: squeezed(a, o.x + PANEL.w / 2, fold), y: o.y + PANEL.h / 2, turn: (i % a.columns % 2 ? -1 : 1) * turnOf(fold) };
}

/** Where a point given in panel coordinates appears on a screen of this size, in CSS pixels. */
export function project(a: Arrangement, i: number, p: Point, view: View, fold: number, width: number, height: number): Point {
  const s = pose(a, i, fold), dx = p.x - PANEL.w / 2;
  const x = s.x + dx * Math.cos(s.turn), z = -dx * Math.sin(s.turn), y = s.y + p.y - PANEL.h / 2;
  const far = view.h / 2 / Math.tan(FOV * Math.PI / 360), k = height / view.h * far / (far - z);
  return { x: width / 2 + (x - squeezed(a, view.x, fold)) * k, y: height / 2 - (y - view.y) * k };
}

/** The four corners of a panel's painting on the screen, clockwise from the top left. */
export const outline = (a: Arrangement, i: number, view: View, fold: number, width: number, height: number): Point[] =>
  [[0, PANEL.h], [PANEL.w, PANEL.h], [PANEL.w, 0], [0, 0]].map(([x, y]) => project(a, i, { x, y }, view, fold, width, height));

/** The panel under a point of the screen, if there is one. */
export function panelAt(a: Arrangement, at: Point, view: View, fold: number, width: number, height: number): number | undefined {
  const i = a.panels.findIndex((_, i) => {
    const c = outline(a, i, view, fold, width, height);
    return c.every((p, k) => { const q = c[(k + 1) % 4]; return (q.x - p.x) * (at.y - p.y) - (q.y - p.y) * (at.x - p.x) >= 0; });
  });
  return i < 0 ? undefined : i;
}

/**
 * Where the free place of a scroll appears on the screen, in CSS pixels. The scrolls hang beside the folding screen (or
 * under it) and keep that distance to its edge while it unfolds and gets wider.
 */
export function scrollPlace(a: Arrangement, i: number, view: View, fold: number, width: number, height: number): Area {
  const s = a.scrolls[i], k = height / view.h, middle = a.wall.w / 2, x = s.x + s.w / 2;
  const wider = squeezed(a, 0, 1) - squeezed(a, 0, fold);          // how much further out its edge is than when folded
  const beside = s.x + s.w < 0.5 + squeezed(a, 0, 1) || s.x > squeezed(a, a.wall.w, 1) - 0.5;
  const at = beside ? x + Math.sign(x - middle) * wider : middle + (x - middle) * (1 + wider * 2 / a.wall.w);
  return { x: width / 2 + (at - s.w / 2 - squeezed(a, view.x, fold)) * k, y: height / 2 - (s.y + s.h - view.y) * k, w: s.w * k, h: s.h * k };
}

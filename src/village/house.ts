// The house with the study: three bays under a hipped and gabled roof, the middle one open to the yard like a room in a doll's house.
import { Group } from 'three';
import { rafter } from './gate';
import { corners, DYE, Sheaf, wideness, type Sheets, type StudySheets } from './paper';
import { HOUSE } from './plan';
import { roof } from './roof';
import { shade } from './shade';

const [W, D] = HOUSE.half, M = HOUSE.study, FLOOR = HOUSE.floor, TOP = 3.3;

/** The outside. The study itself comes later, see `study`. */
export function house({ paper, flats }: Sheets, light: boolean) {
  const all = new Group(), s = new Sheaf(21), f = new Sheaf(22);
  // a low platform of cut stones, and steps up to it
  const long = W + 0.85, deep = D + 1.1;
  for (const [z, dir] of [[deep, 1], [-deep, -1]] as const) for (let row = 0; row < 2; row++) { if (dir < 0) continue; let x = -long + (row ? 0 : -0.2); while (x < long - 0.02) { const w = Math.min(long - x, 0.55 + s.any() * 0.6), l = Math.max(x, -long); s.box((l + x + w) / 2, row * 0.2, z - 0.2, x + w - l - 0.02, 0.195, 0.4 + s.any() * 0.03, s.stone(), row ? 0.95 : 0.75); x += w; } }
  for (const x of [-long, long]) for (let row = 0; row < 2; row++) { let z = -deep; while (z < deep - 0.42) { const w = Math.min(deep - 0.4 - z, 0.6 + s.any() * 0.5); s.box(x - Math.sign(x) * 0.2, row * 0.2, z + w / 2, 0.4, 0.195, w - 0.02, s.stone(), row ? 0.95 : 0.75); z += w; } }
  s.face([[-long + 0.35, 0.385, deep - 0.35], [long - 0.35, 0.385, deep - 0.35], [long - 0.35, 0.385, -deep], [-long + 0.35, 0.385, -deep]], 0xc4b69e, { shade: [1, 1, 0.8, 0.8] });
  for (const [x, w] of [[-0.68, 1.3], [0.66, 1.32]]) s.box(x, 0, deep + 0.22, w, 0.2, 0.5, s.stone(), 0.75);
  s.box(0, 0.39, D + 0.42, 2.1, 0.22, 0.6, 0xc6beb2, 0.8);                                // where shoes are left

  const posts = [-W, -M, M, W];
  for (const x of posts) for (const z of [D, -D]) { s.post(x, 0.38, z, 0.31, 0.16, 7, 0xc2bbb0, 0.8); s.post(x, 0.52, z, 0.2, TOP - 0.52, light ? 7 : 10, DYE.wood, 0.72); }
  for (const z of [D, -D]) { s.box(0, TOP - 0.3, z, W * 2 + 0.6, 0.3, 0.24, DYE.wood, 0.85); s.box(0, TOP, z, W * 2 + 0.7, 0.13, 0.3, DYE.woodDark); }
  for (const x of posts) s.box(x, TOP - 0.16, D + 0.22, 0.2, 0.2, 0.34, DYE.woodLight);
  // the closed bays on both sides: wall, lattice door and boards from the picture
  for (const side of [-1, 1]) {
    const l = side < 0 ? -W + 0.16 : M + 0.16, r = side < 0 ? -M - 0.16 : W - 0.16, z = D - 0.04, h = Math.min(TOP - 0.3 - 0.85, (r - l) / wideness('flats', 'bay') + 0.12), y = TOP - 0.3 - h;
    f.face([[l, y, z], [r, y, z], [r, TOP - 0.3, z], [l, TOP - 0.3, z]], 0xffffff, { uv: corners('flats', 'bay', side < 0), shade: [0.92, 0.92, 0.84, 0.84] }, 0);
    s.box((l + r) / 2, y - 0.17, z, r - l + 0.1, 0.18, 0.18, DYE.wood, 0.85); s.face([[l, 0.4, z], [r, 0.4, z], [r, y - 0.15, z], [l, y - 0.15, z]], DYE.plaster, { shade: [0.7, 0.7, 0.9, 0.9] }, 0.01);
    // the short ends of the house, plastered between beams
    const x = side * W; s.face([[x, 0.4, D], [x, 0.4, -D], [x, TOP, -D], [x, TOP, D]], DYE.plaster, { shade: [0.75, 0.75, 0.9, 0.9] }, 0.01);
    for (const y of [0.55, 1.75, TOP - 0.3]) s.box(x + side * 0.02, y, 0, 0.16, 0.2, D * 2, DYE.wood); s.box(x + side * 0.02, 0.5, 0, 0.18, TOP - 0.5, 0.2, DYE.wood);
  }
  // the edge of the raised floor before the study, and a narrow veranda of boards
  s.box(0, FLOOR - 0.2, D + 0.08, M * 2, 0.2, 0.3, DYE.wood, 0.8);
  // between the beams and the roof
  for (const z of [D, -D]) s.box(0, TOP + 0.1, z, W * 2 + 0.3, 0.48, 0.16, DYE.plaster, 0.6, 0.01); for (const x of [W, -W]) s.box(x, TOP + 0.1, 0, 0.16, 0.48, D * 2, DYE.plaster, 0.6, 0.01);
  // rafters all around the front
  const step = light ? 0.62 : 0.42, n = Math.floor((W * 2 + 1.7) / step);
  for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (W * 2 + 1.7), up = 0.34 * (Math.abs(x) / (W + 1.2)) ** 3; rafter(s, [x, TOP + 0.52 + up, D - 0.1], [x, TOP + 0.13 + up, D + 1.06], 0.075); }
  if (!light) for (const f of [-1, 1]) for (let i = 0; i < 9; i++) { const z = (i / 8 - 0.5) * (D * 2 + 0.6); const up = 0.34 * Math.min(1, Math.abs(z) / (D + 1.2) + 0.12); rafter(s, [f * (W - 0.1), TOP + 0.5 + up * 0.5, z], [f * (W + 1.06), TOP + 0.13 + up, z], 0.075); }
  s.at(0, TOP + 0.24, 0); roof(s, { half: [W + 1.2, D + 1.2], ridge: W - 0.35, high: 2.15, lift: 0.34, row: 0.37, thick: 0.1, detail: light ? 1 : 2, front: true }); s.at(0, 0, 0);
  all.add(s.build(paper), f.build(flats)); return all;
}

/** What one sees through the open bay. It has its own light, that of a room with the sun in the window on the left. */
export function study({ paper, floor, window, things }: StudySheets) {
  const all = new Group(), s = new Sheaf(31), f = new Sheaf(32), w = new Sheaf(33), t = new Sheaf(34), l = -M + 0.1, r = M - 0.1, k = -D + 0.1, z = D - 0.1, top = TOP - 0.12;
  f.face([[l, FLOOR, z], [r, FLOOR, z], [r, FLOOR, k], [l, FLOOR, k]], 0xffffff, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]], shade: [1, 0.92, 0.84, 0.95] }, 0);
  const wall = 0xffecd0; s.face([[l, FLOOR, k], [r, FLOOR, k], [r, top, k], [l, top, k]], wall, { shade: [1, 0.92, 0.88, 0.98] }, 0);
  s.face([[l, FLOOR, z], [l, FLOOR, k], [l, top, k], [l, top, z]], wall, { shade: [0.66, 0.74, 0.68, 0.6] }, 0); s.face([[r, FLOOR, k], [r, FLOOR, z], [r, top, z], [r, top, k]], wall, { shade: [0.94, 1.02, 0.96, 0.88] }, 0);
  s.face([[l, top, k], [r, top, k], [r, top + 0.05, z], [l, top + 0.05, z]], 0xe6d6ba, { shade: [0.72, 0.72, 0.55, 0.55] }, 0);
  for (let i = 0; i < 9; i++) { const x = l + (r - l) * (i + 0.5) / 9; s.face([[x - 0.06, top - 0.03, k], [x + 0.06, top - 0.03, k], [x + 0.06, top - 0.01, z], [x - 0.06, top - 0.01, z]], DYE.wood, { shade: [0.8, 0.8, 0.5, 0.5] }); }
  for (const y of [FLOOR, 2.82]) { s.box(0, y, k + 0.03, r - l, 0.1, 0.08, DYE.wood, 1); for (const x of [l, r]) s.box(x, y, (k + z) / 2, 0.08, 0.1, z - k, DYE.wood, 1); }
  for (const x of [l + 0.05, r - 0.05]) s.box(x, FLOOR, k + 0.05, 0.13, top - FLOOR, 0.13, DYE.wood, 0.85);
  // the window lets the morning in
  const [a, b, y0, y1] = [z - 0.75, k + 0.95, 1.3, 2.72]; w.face([[l + 0.03, y0, a], [l + 0.03, y0, b], [l + 0.03, y1, b], [l + 0.03, y1, a]], 0xffffff, { uv: corners('window', 'window') }, 0);
  for (const y of [y0 - 0.1, y1]) s.box(l + 0.05, y, (a + b) / 2, 0.12, 0.1, a - b + 0.2, DYE.woodLight, 1); for (const q of [a, b]) s.box(l + 0.05, y0, q, 0.12, y1 - y0, 0.1, DYE.woodLight, 1);
  // what stands in it, cut out of the picture
  const stand = (part: 'desk' | 'cushion' | 'moonjar' | 'bookcase', x: number, z: number, h: number) => {
    const wide = h * wideness('study', part) / 2; t.face([[x - wide, FLOOR, z], [x + wide, FLOOR, z], [x + wide, FLOOR + h, z], [x - wide, FLOOR + h, z]], 0xffffff, { uv: corners('study', part) }, 0);
    const under = shade(wide * 2.5, h * 0.9); under.position.set(x + 0.1, FLOOR + 0.008, z - 0.06); all.add(under);
  };
  stand('desk', -0.1, k + 0.62, 0.98); stand('moonjar', 1.24, k + 0.42, 0.6); stand('bookcase', 1.66, k + 1.1, 1); stand('cushion', -0.1, k + 1.1, 0.5);
  all.add(f.build(floor, 'none'), s.build(paper, 'none'), w.build(window, 'none'), t.build(things, 'none')); return all;
}

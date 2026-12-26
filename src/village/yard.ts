// Everything around the gate and the house: ground, stone path, walls, the jars and pines, and behind the walls more roofs, hills and the morning sky.
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { corners, DYE, Sheaf, wideness, type Sheets, type V3 } from './paper';
import { HOUSE, STANDS, WALLS } from './plan';
import { roof } from './roof';

const WALL = 1.75;                                              // height of the walls without their tiles

export function surroundings(sheets: Sheets, light: boolean) {
  const all = new Group(), s = new Sheaf(41), g = new Sheaf(42), w = new Sheaf(43);
  ground(g); paths(s); walls(s, w, light); green(s); mat(s);
  far(s, light); all.add(g.build(sheets.ground, 'takes'), s.build(sheets.paper), w.build(sheets.wall)); return all;
}

function ground(g: Sheaf) {
  const [l, r, k, f] = [-60, 60, -60, 26], uv = (x: number, z: number): [number, number] => [x / 11 + 0.36, -z / 8.25 + 0.2];
  // light in the yard, a little darker away from it
  const xs = [l, WALLS.left, 0, WALLS.right, r], zs = [k, WALLS.back, 0, 9, f], bright = (x: number, z: number) => Math.abs(x) > 20 || z < WALLS.back - 1 ? 0.8 : z > 20 ? 0.9 : 1.12;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const q: [number, number][] = [[xs[i], zs[j + 1]], [xs[i + 1], zs[j + 1]], [xs[i + 1], zs[j]], [xs[i], zs[j]]]; g.face(q.map(([x, z]): V3 => [x, 0, z]), 0xffffff, { uv: q.map(([x, z]) => uv(x, z)), shade: q.map(([x, z]) => bright(x, z)) }, 0); }
}

/** One flat stone, cut by hand: four corners that are never quite square. */
function slab(s: Sheaf, x0: number, z0: number, x1: number, z1: number, y = 0) {
  const o = () => (s.any() - 0.5) * 0.09, h = y + 0.035 + s.any() * 0.02, q: [number, number][] = [[x0 + o(), z1 + o()], [x1 + o(), z1 + o()], [x1 + o(), z0 + o()], [x0 + o(), z0 + o()]], c = s.stone();
  s.face(q.map(([x, z]): V3 => [x, h, z]), c, {}, 0.05); s.face([[q[0][0], y, q[0][1]], [q[1][0], y, q[1][1]], [q[1][0], h, q[1][1]], [q[0][0], h, q[0][1]]], c, { shade: [0.55, 0.55, 0.7, 0.7] }); s.face([[q[1][0], y, q[1][1]], [q[2][0], y, q[2][1]], [q[2][0], h, q[2][1]], [q[1][0], h, q[1][1]]], c, { shade: [0.55, 0.55, 0.7, 0.7] });
}
function paths(s: Sheaf) {
  const rows = (x0: number, x1: number, from: number, to: number) => {
    for (let z = from; z < to - 0.2;) { const d = Math.min(to - z, 0.5 + s.any() * 0.32); let x = x0; while (x < x1 - 0.1) { let wide = 0.6 + s.any() * 0.75; if (x1 - x - wide < 0.45) wide = x1 - x; slab(s, x + 0.03, z + 0.03, x + wide - 0.03, z + d - 0.03); x += wide; } z += d; }
  };
  rows(-1.1, 1.1, 1.9, 16); rows(-1.05, 1.05, -10.3, -1.8);                          // to the gate and on to the mat
  for (let x = 1.25; x < HOUSE.x + 1.1;) { const wide = 0.62 + s.any() * 0.5; let z = -7.55; while (z < -6.1) { let d = 0.5 + s.any() * 0.4; if (-6 - z - d < 0.35) d = -6 - z; slab(s, x + 0.03, z + 0.03, x + wide - 0.03, z + d - 0.03); z += d; } x += wide; }        // to the study
}

function walls(s: Sheaf, w: Sheaf, light: boolean) {
  /** from a to b, seen from its front */
  const wall = (x: number, z: number, long: number, turn: number, back = false) => {
    w.at(x, 0, z, turn); s.at(x, 0, z, turn); const n = Math.ceil(long / 6), t = 3;
    for (const f of back ? [1, -1] : [1]) for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map(k => (k / n - 0.5) * long); w.face([[a, 0, 0.24 * f], [b, 0, 0.24 * f], [b, WALL, 0.24 * f], [a, WALL, 0.24 * f]], 0xffffff, { uv: [[(a + x) / t, 0.02], [(b + x) / t, 0.02], [(b + x) / t, 0.8], [(a + x) / t, 0.8]], shade: [0.8, 0.8, 1.06, 1.06] }, 0); }
    s.at(x, WALL, z, turn); s.box(0, -0.02, 0, long, 0.1, 0.62, DYE.woodDark); s.at(x, WALL + 0.05, z, turn); roof(s, { half: [long / 2, 0.5], ridge: long / 2, high: 0.34, row: 0.3, thick: 0.075, detail: light ? 0 : 1, front: !back }); s.at(0, 0, 0); w.at(0, 0, 0);
  };
  const out = 24; wall(-(out + 1.98) / 2, 0, out - 1.98, 0); wall((out + 1.98) / 2, 0, out - 1.98, 0);
  const deep = -WALLS.back; wall((WALLS.left + WALLS.right) / 2, WALLS.back, WALLS.right - WALLS.left, 0);
  wall(WALLS.left, -deep / 2, deep, Math.PI / 2); wall(WALLS.right, -deep / 2, deep, -Math.PI / 2);
}

/** Half a lens of paper: a bush, or a whole hill. */
function mound(s: Sheaf, x: number, z: number, wide: number, high: number, colour: number, peak = 0.5) {
  const n = 14, line = Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n, p = t < peak ? t / peak : (1 - t) / (1 - peak); return [x + (t - 0.5) * wide, high * Math.sin(p * Math.PI / 2) ** 0.85 * (1 + (s.any() - 0.5) * 0.05) + 0.01]; }); s.cutout(line, z, colour, 0.8, 0.05);
}
/** Blades of grass standing in a fan. */
function tuft(s: Sheaf, x: number, z: number, size: number) {
  for (let i = 0, n = 9; i < n; i++) { const lean = (i / (n - 1) - 0.5) * 1.5, h = size * (1 - Math.abs(lean) * 0.45) * (0.8 + s.any() * 0.4), b = x + lean * size * 0.4, q = 0.05 * size + 0.02, zz = z + (i % 3) * 0.03; s.face([[b - q, 0, zz], [b + q, 0, zz], [b + lean * size * 0.6, h, zz + 0.05]], [DYE.leaf, DYE.leafDark, DYE.leafLight][i % 3], { shade: [0.7, 0.7, 1.1] }, 0.1); }
}
function green(s: Sheaf) {
  // along the wall on both sides of the gate
  for (const [x, w] of [[-3.4, 2.1], [-7.4, 2.8], [3.8, 1.8], [8.2, 3], [-12.4, 2.4], [13, 2.6]]) { mound(s, x, 0.62, w, 0.2, DYE.leaf, 0.4); mound(s, x + 0.3, 0.72, w * 0.7, 0.13, DYE.leafLight, 0.6); tuft(s, x - 0.3, 0.7, 0.55); tuft(s, x + 0.45, 0.74, 0.42); }
  // beds inside, so that the way into the yard is one: low enough to look over
  for (const f of [-1, 1]) for (const [x, z, w, h] of [
    [2.6, -2, 2.2, 0.42], [4.8, -2.3, 2.6, 0.5], [7.4, -2, 3, 0.44], [3, -3.6, 2.4, 0.34], [6, -3.8, 3, 0.4], [2.6, -5, 2, 0.26],
    [5, -5.2, 2.6, 0.3], [7.6, -5, 2.4, 0.32],
  ]) {
    mound(s, x * f, z, w, h, f * x % 2 > 0 ? DYE.leaf : DYE.leafDark, 0.45); mound(s, x * f + 0.5, z + 0.12, w * 0.7, h * 0.6, DYE.leafLight, 0.6); tuft(s, x * f - 0.5, z + 0.16, h * 1.2);
  }
  // at the foot of the walls behind the yard
  for (const [x, w, h] of [[-8.6, 2.6, 0.5], [-5.4, 2, 0.34], [-2.4, 2.4, 0.26], [2.6, 2.6, 0.3], [14, 2, 0.5]]) { mound(s, x, WALLS.back + 0.5, w, h, DYE.leafDark, 0.45); mound(s, x + 0.4, WALLS.back + 0.62, w * 0.7, h * 0.66, DYE.leaf, 0.6); tuft(s, x - 0.6, WALLS.back + 0.7, h * 1.1); }
  for (const [x, z] of [[-9.4, -6.4], [-9.6, -10.6], [14.4, -6.8], [14.2, -9.4], [3.5, -9.9], [-9.2, -3.9], [-9.7, -8.2]]) { mound(s, x, z, 1.7, 0.4, DYE.leaf, 0.5); tuft(s, x + 0.2, z + 0.1, 0.5); }
  // close to the eye, at the edge of the lane
  for (const [x, z, w, h, c] of [
    [-7.4, 9.3, 3.4, 0.42, DYE.leaf], [-5.6, 9.7, 2.8, 0.3, DYE.leafLight], [7.2, 9.4, 3.6, 0.44, DYE.leaf], [5.4, 9.8, 2.8, 0.3, DYE.leafLight], [-10.8, 6, 3.6, 0.7, DYE.leaf],
    [-10, 6.3, 2.6, 0.4, DYE.leafLight], [11, 5.6, 3.8, 0.7, DYE.leaf], [10, 5.9, 2.6, 0.4, DYE.leafLight], [-10.4, 3.4, 2.4, 0.5, DYE.leafDark], [10.6, 3, 2.6, 0.5, DYE.leafDark],
  ] as const) {
    mound(s, x, z, w, h, c, 0.45); for (const q of [-0.7, 0.2, 0.9]) tuft(s, x + q, z + 0.06, 0.34 + s.any() * 0.2);
  }
}

/** A straw mat, where one plays yut in the new year; the folding screen will stand on its back half. */
function mat(s: Sheaf) {
  const { x, z, width } = STANDS.screen, [l, r, k, f] = [x - width / 2, x + width / 2, z - 0.6, z + 1.1], n = 26;
  for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map(q => l + (r - l) * q / n); s.face([[a, 0.05, f], [b, 0.05, f], [b, 0.05, k], [a, 0.05, k]], i % 2 ? 0xd9bd80 : 0xcdae6e, {}, 0.05); }
  s.box(x, 0, k, width + 0.1, 0.075, 0.12, DYE.woodDark, 1); s.box(x, 0, f, width + 0.1, 0.075, 0.12, 0xa8321f, 1); for (const q of [l, r]) s.box(q, 0, (k + f) / 2, 0.12, 0.075, f - k, 0x1f4fa3, 1);
}

/** Behind the walls: neighbours, hills. The farther, the paler; the sky is a picture. */
function far(s: Sheaf, light: boolean) {
  const home = (x: number, z: number, half: number, turn = 0, low = 0) => {
    s.at(x, -low, z, turn); s.box(0, 0, 0, half * 2 - 0.4, 2.7, 4, DYE.plaster, 0.8); for (let i = 0; i <= 3; i++) s.box((i / 3 - 0.5) * (half * 2 - 0.4), 0, 2.02, 0.26, 2.7, 0.1, DYE.wood); s.box(0, 2.45, 2.02, half * 2, 0.26, 0.12, DYE.wood);
    s.at(x, 2.75 - low, z, turn); roof(s, { half: [half + 0.8, 3], ridge: half - 0.6, high: 1.9, lift: 0.3, row: light ? 0.62 : 0.5, thick: 0.13, detail: light ? 0 : 1, front: true, colour: 0x5d6068 }); s.at(0, 0, 0);
  };
  home(-7.5, -22.5, 3.8, 0.12, 0.3); home(1.8, -27, 4, -0.1, 0.4); home(18.5, -21, 4, -0.25, 0.1); if (!light) { home(-19, -13, 4, 0.5, 0.2); home(23, -9, 3.6, -0.5, 0.2); home(-15, -29, 4, 0.2, 0.3); }
  for (const [x, z, w, h, c, p] of [[-13, -20.5, 7, 2.9, 0x5f8268, 0.5], [-10, -20, 5, 2.4, 0x7c9a72, 0.4], [7.5, -21.5, 8, 3, 0x6f9172, 0.4], [-2.6, -21, 5, 2.5, 0x7d9b74, 0.6], [12.5, -21, 6, 2.8, 0x5f8268, 0.5], [-24, -26, 20, 4.4, 0x6f9484, 0.55], [30, -28, 26, 5, 0x6f9484, 0.4]] as const) mound(s, x, z, w, h, c, p);
}

/** The morning: one wide picture around the eye. The sun stands in the middle of the picture and is turned to where one sees it (village.ts). */
export function sky({ sky }: Sheets) {
  const r = 90, once = 1.36, arc = once * 2.4, high = r * once * 1298 / 2048, g = new CylinderGeometry(r, r, high, 60, 1, true, Math.PI - arc / 2, arc); g.scale(-1, 1, 1); g.translate(0, high / 2 - r * 0.035, 0);
  const uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setX(i, (0.5 - uv.getX(i)) * 2.4 + 0.5);                       // the picture once in the middle, and again on both sides
  const m = new Mesh(g, sky); m.renderOrder = -1; m.frustumCulled = false; return m;
}

/** A figure cut out of paper: it stands upright with its middle at the foot, and throws the shadow of a thing that is as deep as it is wide. */
export function cutout(sheets: Sheets, part: 'pine' | 'jar' | 'jar-big', high: number, mirrored = false, bright = 1): Group {
  const all = new Group(), s = new Sheaf(1), half = high * wideness('figures', part) / 2, uv = corners('figures', part, mirrored);
  const foot = part === 'pine' ? (mirrored ? -1 : 1) * half * 0.02 : 0;                          // where the trunk meets the ground
  s.face([[-half - foot, 0, 0], [half - foot, 0, 0], [half - foot, high, 0], [-half - foot, high, 0]], 0xffffff, { uv, shade: [0.86, 0.86, 1, 1].map(v => v * bright) }, 0);
  const paper = s.build(sheets.figures, 'none'); all.add(paper);
  const shade = new Mesh(paper.geometry, UNSEEN(sheets)); shade.castShadow = true; shade.rotation.y = -1.15; all.add(shade); return all;
}
let unseen: MeshBasicMaterial | undefined;
const UNSEEN = ({ figures }: Sheets) => unseen ??= new MeshBasicMaterial({ map: figures.map, alphaTest: 0.5, colorWrite: false, depthWrite: false, side: figures.side });

/** The sauce jars of the house on their low platform of stone. */
export function jars(sheets: Sheets) {
  const all = new Group(), s = new Sheaf(51), [W, D] = [3.3, 2.1];
  for (const row of [0, 1]) { let x = -W / 2; while (x < W / 2 - 0.02) { const w = Math.min(W / 2 - x, 0.4 + s.any() * 0.4); s.box(x + w / 2, row * 0.17, D / 2 - 0.2, w - 0.02, 0.165, 0.4 + s.any() * 0.03, s.stone(), row ? 0.95 : 0.75); x += w; } for (const f of [-1, 1]) for (let i = 0; i < 4; i++) s.box(f * (W / 2 - 0.2), row * 0.17, -D / 2 + 0.2 + i * 0.44, 0.4, 0.165, 0.42, s.stone(), 0.85); }
  s.face([[-W / 2 + 0.3, 0.33, D / 2 - 0.3], [W / 2 - 0.3, 0.33, D / 2 - 0.3], [W / 2 - 0.3, 0.33, -D / 2], [-W / 2 + 0.3, 0.33, -D / 2]], 0xaaa59c);
  for (const [part, x, z, h, m] of [['jar-big', -1.02, -0.55, 1.32, 0], ['jar-big', 0.12, -0.62, 1.42, 1], ['jar-big', 1.12, -0.5, 1.2, 0], ['jar', -0.6, 0.2, 0.86, 0], ['jar', 0.38, 0.26, 0.92, 1], ['jar', 1.18, 0.34, 0.74, 0], ['jar', -1.22, 0.42, 0.62, 1]] as const) {
    const j = cutout(sheets, part, h, !!m, 1.12); j.position.set(x, 0.33, z); all.add(j);
    const r = h * 0.3; s.face([[x - r, 0.336, z + 0.12], [x + r * 1.2, 0.336, z + 0.12], [x + r * 1.5, 0.336, z - 0.2], [x - r, 0.336, z - 0.2]], 0x5d5650, {}, 0);
  }
  all.add(s.build(sheets.paper)); return all;
}

/** a ring of paper on the ground: "there" */
export function mark(sheets: Sheets): Object3D {
  const s = new Sheaf(61), n = 20, dyes = [0xc8321f, 0xf0b429, 0x1f4fa3, 0x2c7a56, 0xef8fa5];
  for (let i = 0; i < n; i++) { const at = (k: number, r: number): V3 => [Math.cos(k / n * Math.PI * 2) * r, 0, Math.sin(k / n * Math.PI * 2) * r]; s.face([at(i, 0.3), at(i + 1, 0.3), at(i + 1, 0.19), at(i, 0.19)], dyes[Math.floor(i / 4)], {}, 0); }
  const m = s.build(new MeshBasicMaterial({ map: sheets.grain, vertexColors: true, side: 2 }), 'none'); m.visible = false; return m;
}

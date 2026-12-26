// A Korean tiled roof: slopes that sag a little, eaves that rise softly towards the corners, round tiles in rows with white ends, a white plastered ridge.
import { DYE, type Sheaf, type V3 } from './paper';

export interface Roof {
  /** half its length and half its depth at the eaves */
  half: [number, number];
  /** half the length of the ridge. As long as the eaves: a gable roof (gate, walls); shorter: hipped below and gabled above (house) */
  ridge: number;
  /** height of the ridge over the eaves */
  high: number;
  /** how much the corners rise */
  lift?: number;
  /** distance of the rows of tiles, and how thick one is */
  row?: number;
  thick?: number;
  /** 0 from afar, 1 a wall or a house on a phone, 2 everything */
  detail: 0 | 1 | 2;
  /** nobody ever sees it from behind */
  front?: boolean;
  colour?: number;
}

export function roof(s: Sheaf, { half: [E, D], ridge: G, high, lift = 0, row = 0.34, thick = 0.09, detail, front = false, colour = DYE.tile }: Roof) {
  const hipped = G < E - 0.01, turn = hipped ? Math.max(0.05, 1 - (E - G) / D) : 1;                                  // from here down the slope goes around the corner
  const fall = (v: number) => high * (1 - v - 0.16 * 4 * v * (1 - v) * (1 - v * 0.35)), up = (x: number, z: number) => lift * (Math.abs(x) / E) ** 3 * Math.min(1, Math.abs(z) / D + 0.12);
  const y = (x: number, z: number) => { const side = hipped && Math.abs(x) > G ? turn + (Math.abs(x) - G) / (E - G) * (1 - turn) : 0; return fall(Math.max(side, Math.abs(z) / D)) + up(x, z); };
  const reach = (v: number) => v <= turn ? (hipped ? G : E) : G + (E - G) * (v - turn) / (1 - turn), steps = detail ? 5 : 3, arc = detail === 2 ? 5 : 3, sides = front ? [1] : [1, -1];

  for (const f of sides) {
    for (let i = 0; i < steps; i++) {
      const [v0, v1] = [i / steps, (i + 1) / steps], n = lift ? 8 : 2, [w0, w1] = [reach(v0), reach(v1)];
      for (let k = 0; k < n; k++) {
        const [a, b] = [k / n * 2 - 1, (k + 1) / n * 2 - 1], q = ([[a * w1, D * v1], [b * w1, D * v1], [b * w0, D * v0], [a * w0, D * v0]] as const).map(([x, z]): V3 => [x * f, y(x, z), z * f]);
        s.face(q, DYE.tileDark, {}, 0.02);
        if (i === steps - 1) { const [p, r] = q; s.face([[p[0], p[1] - 0.13, p[2]], [r[0], r[1] - 0.13, r[2]], r, p], DYE.woodLight, { shade: [0.7, 0.7, 0.85, 0.85] }, 0.02); }
        s.face(q.map(([x, h, z]): V3 => [x, h - 0.13, z]), DYE.wood, { shade: [0.5, 0.5, 0.8, 0.8] }, 0.02);           // from below
      }
    }
    // rows of round tiles, from the ridge or from the hip down to the eaves
    const rows = Math.floor(E * 2 / row), start = -(rows - 1) / 2 * row;
    for (let i = 0; i < rows; i++) {
      const x = start + i * row, from = hipped && Math.abs(x) > G ? turn + (Math.abs(x) - G) / (E - G) * (1 - turn) : 0.02; if (from > 0.94) continue;
      const n = Math.max(1, Math.round(steps * (1 - from))), line = Array.from({ length: n + 1 }, (_, k): V3 => { const z = D * (from + (1.02 - from) * k / n); return [x * f, y(x, Math.min(z, D)) + 0.02, z * f]; });
      s.roll(line, thick, arc, colour, detail ? DYE.cream : undefined, [f, 0, 0]);
      if (detail === 2 && i + 1 < rows) lip(s, [(x + row / 2) * f, y(x + row / 2, D) + 0.02, (D + 0.015) * f], [f, 0, 0], row / 2 - thick * 0.6);
    }
  }
  for (const f of [1, -1]) {
    // the short sides of a hipped roof
    if (hipped) {
      for (let i = 0, n = 3; i < n; i++) {
        const [a, b] = [i / n, (i + 1) / n].map(t => G + (E - G) * t), [za, zb] = [a, b].map(x => D * (turn + (x - G) / (E - G) * (1 - turn)));
        s.face([[b * f, y(b, zb), zb * f], [b * f, y(b, zb), -zb * f], [a * f, y(a, za), -za * f], [a * f, y(a, za), za * f]], DYE.tileDark, {}, 0.02);
        s.face([[b * f, y(b, zb) - 0.13, zb * f], [b * f, y(b, zb) - 0.13, -zb * f], [a * f, y(a, za) - 0.13, -za * f], [a * f, y(a, za) - 0.13, za * f]], DYE.wood, { shade: [0.8, 0.8, 0.5, 0.5] }, 0.02);
        if (i === n - 1) s.face([[b * f, y(b, zb) - 0.13, zb * f], [b * f, y(b, zb) - 0.13, -zb * f], [b * f, y(b, zb), -zb * f], [b * f, y(b, zb), zb * f]], DYE.woodLight, {}, 0.02);
      }
      for (let i = 0, n = Math.floor(D * 2 / row); i < n; i++) {
        const z = (i - (n - 1) / 2) * row, from = Math.max(0, (Math.abs(z) / D - turn) / (1 - turn)); if (from > 0.94) continue;
        s.roll([0, 0.5, 1].map((t): V3 => { const x = G + (E - G) * (from + (1.01 - from) * t); return [x * f, y(Math.min(Math.max(x, G + 0.001), E), z) + 0.02, z]; }), thick, arc, colour, detail ? DYE.cream : undefined, [0, 0, -f]);
      }
      const g = G - 0.22; s.face([[g * f, y(G, D * turn), D * turn * f], [g * f, y(G, D * turn), -D * turn * f], [g * f, high - 0.05, 0]], DYE.woodLight, {}, 0.02);       // the gable
    }
  }
  // the ridge, then the ones that run down from it
  const bow = (x: number) => high + 0.02 + (lift ? 0.16 * (x / G) ** 2 : 0), big = detail ? 1 : 0.7, end = G - (hipped ? 0 : 0.12);
  ridge(s, Array.from({ length: lift ? 9 : 2 }, (_, i, n = lift ? 8 : 1): V3 => { const x = (i / n * 2 - 1) * end; return [x, bow(x), 0]; }), lift ? 0.24 * big : 0.1, lift ? 0.3 : 0.22, [0, 0, 1], lift > 0, colour);
  if (lift) for (const f of sides) for (const g of [-1, 1]) {
    const x = G - (hipped ? 0.06 : 0.16), foot = hipped ? turn : 0.86;
    ridge(s, [0.04, 0.35, 0.7, 1].map((t): V3 => { const z = D * foot * t; return [x * g, y(Math.min(x, G), z) + 0.03, z * f]; }), 0.15, 0.24, [1, 0, 0], false, colour, true);
    if (hipped) ridge(s, [0, 0.33, 0.66, 0.97].map((t): V3 => { const v = turn + (1 - turn) * t, q = reach(v); return [q * g, y(q, D * v) + 0.03, D * v * f]; }), 0.13, 0.24, [D * 0.7, 0, -(E - G) * f * g * 0.7], false, colour, true);
  }
}

/** White plaster with dark tiles on top. `across` points to its side; `horns` = an upright tile at both ends. */
function ridge(s: Sheaf, line: V3[], high: number, wide: number, across: V3, horns: boolean, colour: number, foot = false) {
  const long = Math.hypot(...across), a = across.map(k => k / long * wide / 2) as V3, side = ([x, y, z]: V3, f: number, h: number, w = 1): V3 => [x + a[0] * f * w, y + h, z + a[2] * f * w];
  for (let i = 0; i + 1 < line.length; i++) for (const f of [1, -1]) {
    const [p, q] = [line[i], line[i + 1]]; s.face([side(p, f, -0.06, 0.8), side(q, f, -0.06, 0.8), side(q, f, high, 0.8), side(p, f, high, 0.8)], DYE.cream, { shade: [0.86, 0.86, 1, 1] }, 0.02);
  }
  s.roll(line.map(([x, y, z]): V3 => [x, y + high, z]), wide / 2, 4, colour, colour, a.map(k => k / (wide / 2)) as V3);
  if (horns) for (const [x, y, z] of [line[0], line[line.length - 1]]) {
    const f = Math.sign(x), top = y + high; s.box(x + f * 0.02, y - 0.05, z, 0.1, high + 0.12, wide * 1.1, colour);
    const curl = (q: number): V3[] => [[x - 0.16 * f, top + 0.05, z + q], [x + 0.07 * f, top + 0.05, z + q], [x + 0.15 * f, top + 0.42, z + q * 0.3], [x + 0.03 * f, top + 0.24, z + q * 0.7]]; s.face(curl(0.14), colour); s.face(curl(-0.14), colour);
    const [i, o] = [curl(0.14), curl(-0.14)]; for (const [m, n] of [[1, 2], [2, 3], [3, 0]]) s.face([i[m], o[m], o[n], i[n]], colour);
  }
  if (foot) { const [x, y, z] = line[line.length - 1]; s.box(x, y - 0.06, z, 0.26, high + 0.1, 0.26, DYE.cream); }
}

/** the hanging edge of the flat tiles between two rows */
function lip(s: Sheaf, [x, y, z]: V3, across: V3, r: number) {
  for (let k = 0; k < 4; k++) { const [a, b] = [k, k + 1].map((q): V3 => { const w = Math.PI + Math.PI * q / 4; return [x + Math.cos(w) * r * across[0], y + Math.sin(w) * r * 0.8, z]; }); s.face([[x, y, z], a, b], DYE.tile, {}, 0.03); }
}

// The gate: a private house's gate in plain wood, wide open. What is built here is what one can walk through; src/village/plan.ts knows the same measures.
import { Group } from 'three';
import { corners, DYE, Sheaf, type Sheets, type V3 } from './paper';
import { roof } from './roof';

export function gate({ paper, flats, figures }: Sheets, light: boolean) {
  const all = new Group(), s = new Sheaf(11), f = new Sheaf(12), birds = new Sheaf(13);
  // three rows of flat stones under it
  for (let r = 0; r < 4; r++) { const z = 1.3 - r * 0.87; let x = -2.6; while (x < 2.55) { const w = Math.min(2.6 - x, 0.9 + s.any() * 0.6); s.box(x + w / 2, 0, z, w - 0.03, 0.14 + s.any() * 0.015, 0.84, s.stone(), 0.75); x += w; } }
  for (const x of [-1.78, 1.78]) for (const z of [0.85, -0.85]) { s.post(x, 0.12, z, 0.36, 0.2, 7, 0xc2bbb0, 0.8); s.box(x, 0.3, z, 0.4, 2.95, 0.4, DYE.wood, 0.72); }
  for (const x of [-1.78, 1.78]) {                                                // the sides
    s.box(x, 0.3, 0, 0.12, 2.8, 1.35, DYE.woodLight, 0.7); for (const y of [0.32, 1.5, 2.8]) s.box(x, y, 0, 0.24, 0.17, 1.35, DYE.woodDark);
  }
  for (const z of [0.85, -0.85]) { s.box(0, 3.02, z, 4.5, 0.34, 0.3, DYE.wood, 0.9); s.box(0, 3.42, z, 4.7, 0.14, 0.24, DYE.woodDark); for (const x of [-1.78, 1.78]) s.box(x, 3.22, z + Math.sign(z) * 0.28, 0.3, 0.2, 0.4, DYE.woodLight); }
  s.box(0, 0.12, 0.62, 3.2, 0.14, 0.2, DYE.woodDark);
  s.face([[-1.7, 3.4, 0.9], [1.7, 3.4, 0.9], [1.7, 3.4, -0.9], [-1.7, 3.4, -0.9]], DYE.woodLight, { shade: [0.75, 0.75, 0.6, 0.6] });
  // two leaves, open to the inside
  for (const side of [-1, 1]) {
    const open = 1.32, w = 1.42, at = (k: number, y: number, o = 0): V3 => [side * (1.5 - Math.cos(open) * k * w + Math.sin(open) * o), y, 0.5 - Math.sin(open) * k * w - Math.cos(open) * o];
    const uv = corners('flats', 'door'), face: V3[] = [at(1, 0.24), at(0, 0.24), at(0, 2.9), at(1, 2.9)];
    f.face(face, 0xffffff, { uv, shade: [0.8, 0.8, 1, 1] }, 0); for (const k of [0, 1]) s.face([at(k, 0.24), at(k, 0.24, 0.09), at(k, 2.9, 0.09), at(k, 2.9)], DYE.wood); s.face([at(0, 0.24, 0.09), at(1, 0.24, 0.09), at(1, 2.9, 0.09), at(0, 2.9, 0.09)], DYE.wood, { shade: [0.7, 0.7, 0.9, 0.9] });
  }
  // rafters with pale round ends under the eaves
  const step = light ? 0.5 : 0.36, n = Math.floor(5.3 / step);
  for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * 5.3; for (const z of light ? [1] : [1, -1]) rafter(s, [x, 3.72, z * 0.7], [x, 3.52, z * 1.68], 0.075); }
  s.at(0, 3.62, 0); roof(s, { half: [2.95, 1.85], ridge: 2.95, high: 1.3, lift: 0.16, row: 0.34, thick: 0.09, detail: 2 }); s.at(0, 0, 0);
  for (const [x, turned] of [[-1.35, false], [1.45, true]] as const) { const h = 0.44, w = h * 1.875; birds.face([[x - w / 2, 5.3, 0.06], [x + w / 2, 5.3, 0.06], [x + w / 2, 5.3 + h, 0.06], [x - w / 2, 5.3 + h, 0.06]], 0xffffff, { uv: corners('figures', 'magpie', turned) }, 0); }
  all.add(s.build(paper), f.build(flats), birds.build(figures, 'none')); return all;
}

/** A round beam from the wall to the eaves; one sees its end and its lower half. */
export function rafter(s: Sheaf, a: V3, b: V3, r: number) {
  const ring = ([x, y, z]: V3, k: number): V3 => { const w = k / 6 * Math.PI * 2; return [x + Math.cos(w) * r * (b[2] === a[2] ? 0 : 1), y + Math.sin(w) * r, z + Math.cos(w) * r * (b[2] === a[2] ? 1 : 0)]; };
  for (let k = 2; k < 7; k++) s.face([ring(a, k), ring(a, k + 1), ring(b, k + 1), ring(b, k)], DYE.wood, { shade: [0.6, 0.6, 1, 1] }, 0.03);
  for (let k = 0; k < 6; k++) s.face([b, ring(b, k), ring(b, k + 1)], 0xe2c39a, {}, 0);
}

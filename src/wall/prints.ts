// The "나도요" prints on the examples of the wall.
import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NoColorSpace, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import { luminance, PANEL, rng, type Sheet } from '../layout';
import { printFragment, printVertex } from './shaders';
import { PAINT, type Note, type Wall } from './wall';
import { isCovered } from './writing';

/** height : width of public/art/metoo.webp */
export const PRINT_SHAPE = 420 / 512;
/** Indigo, and white on papers that are written on in white. The page (read.css) uses the same inks. */
export const INK = { indigo: '#1c3478', white: '#fdf0d8' };
export const isDark = (s: Sheet) => luminance(s.color) < 0.46;

/** `lit`: its sheet is one of those that shine */
export interface Print { x: number; y: number; w: number; rot: number; lit?: boolean }

/** Where on its sheet a print goes: fully visible, off the writing as far as possible, best at the lower right. Pure. */
export function printPlace(sheets: Sheet[], note: Note): Print {
  const s = sheets[note.sheet], w = Math.min(0.42, Math.max(0.25, Math.min(s.w, s.h) * 0.52)), h = w * PRINT_SHAPE, turn = (rng(note.sheet + 1)() - 0.5) * 0.3;
  const tb = { ...note.words, x: note.room.x, y: note.room.y };
  let best = { x: 0, y: 0 }, least = Infinity; const N = 8;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = (i / N - 0.5) * Math.max(0, s.w - w * 1.12), y = (j / N - 0.5) * Math.max(0, s.h - h * 1.2);
    let hidden = 0; for (const dx of [-0.42, 0, 0.42]) for (const dy of [-0.42, 0, 0.42]) if (isCovered(sheets, note.sheet, x + dx * w, y + dy * h)) hidden++;
    const over = (a: number, aw: number, b: number, bw: number) => Math.max(0, Math.min(a + aw / 2, b + bw / 2) - Math.max(a - aw / 2, b - bw / 2));
    const words = over(x, w, tb.x, tb.w) * over(y, h, tb.y, tb.h) / (w * h);
    const t = note.stuck, sticker = t ? over(x, w, t.x, t.size) * over(y, h, t.y, t.size) / (w * h) : 0;
    const v = hidden * 0.6 + words * 2 + sticker * 1.5 + (1 - i / N) * 0.25 + (j / N) * 0.35;
    if (v < least) { least = v; best = { x, y }; }
  }
  const c = Math.cos(s.rot), q = Math.sin(s.rot);
  return { x: s.x + best.x * c - best.y * q, y: s.y + best.x * q + best.y * c, w, rot: s.rot + turn };
}

export class Prints {
  private meshes: (Mesh<InstancedBufferGeometry, ShaderMaterial> | undefined)[] = [];
  constructor(private wall: Wall, private art: Texture) {}

  /** Shows exactly these prints on a panel. */
  show(panel: number, prints: { print: Print; sheet: Sheet }[]) {
    const old = this.meshes[panel]; old?.removeFromParent(); old?.geometry.dispose(); old?.material.dispose(); this.meshes[panel] = undefined;
    if (!prints.length) return;
    const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1);
    g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('uv', quad.getAttribute('uv')); g.instanceCount = prints.length;
    g.setAttribute('iPlace', new InstancedBufferAttribute(new Float32Array(prints.flatMap(({ print: p }) => [p.x, p.y, p.w, p.rot])), 4));
    g.setAttribute('iSheet', new InstancedBufferAttribute(new Float32Array(prints.flatMap(({ sheet: s, print: p }) => [s.x, s.y, (isDark(s) ? 1 : 0) + (p.lit ? 2 : 0)])), 3));
    g.setAttribute('iTint', new InstancedBufferAttribute(new Float32Array(prints.flatMap(({ sheet: s }) => s.color)), 3));
    const { group, uniforms } = this.wall.panels[panel], ink = (c: string) => new Color().setStyle(c, NoColorSpace);
    const mesh = this.meshes[panel] = new Mesh(g, new ShaderMaterial({
      uniforms: { ...uniforms, uPrint: { value: this.art }, uShape: { value: PRINT_SHAPE }, uInks: { value: [ink(INK.indigo), ink(INK.white)] } },
      vertexShader: printVertex, fragmentShader: printFragment, ...PAINT,
    }));
    mesh.position.set(-PANEL.w / 2, -PANEL.h / 2, 0); mesh.frustumCulled = false; mesh.renderOrder = 2.5;       // over the examples, under own papers
    group.add(mesh);
  }
}

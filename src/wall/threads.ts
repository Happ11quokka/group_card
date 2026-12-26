// Red sewing thread between papers. Every thread is one strip in one instanced draw: the shader bends it, keeps it as thin
// as real thread near by and never thinner than a hairline from afar, twists its strands and lets it catch the light.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2 } from 'three';
import type { Camera } from '../camera';
import { threadFragment, threadVertex } from './shaders';
import { PAINT, type Wall } from './wall';

export interface Dot { x: number; y: number; z: number }
/** One thread as it is right now, in wall space. */
export interface Strand {
  a: Dot; b: Dot;
  /** how far its middle hangs down and aside */
  sag: number; bow: number;
  seed: number; opacity: number;
  /** 0: only its stitches at both ends are to be seen */
  whole: number;
  /** keeps its light while a topic is lit */
  lit: boolean;
  /** the stitches at both ends: from the knot to their last point; none while a hand holds that end */
  seamA?: Dot; seamB?: Dot;
}

const STEPS = 40, FIELDS = { iA: 3, iB: 3, iHang: 4, iLook: 4 } as const;
const KNOT = 1.55;
/** Where the threads come when the wall is drawn. */
export const THREADS = 60;

function strip() {
  const g = new BufferGeometry(), at = new Float32Array((STEPS + 1) * 6), index: number[] = [];
  for (let i = 0; i <= STEPS; i++) for (const side of [0, 1]) at.set([i / STEPS, side * 2 - 1, 0], (i * 2 + side) * 3);
  for (let i = 0; i < STEPS; i++) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setIndex(index); return g;
}

export class Threads {
  private mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private room = 0;
  private uniforms = { uScreen: { value: new Vector2(1, 1) }, uUnit: { value: 1 }, uWide: { value: 0 }, uDark: { value: 0 } };

  /** `order`: threads between examples pass below the visitor's own papers (2.8), all others above everything */
  constructor(private wall: Wall, order = THREADS) {
    this.mesh = new Mesh(new InstancedBufferGeometry(), new ShaderMaterial({ uniforms: this.uniforms, vertexShader: threadVertex, fragmentShader: threadFragment, ...PAINT }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; wall.add(this.mesh);        // above every paper, also one in the hand; only photo stickers hang higher, see Mine.stack
  }

  private grow(count: number) {
    if (count <= this.room) return;
    this.room = Math.ceil(count * 1.5); const g = new InstancedBufferGeometry(), base = strip(); g.index = base.index; g.setAttribute('position', base.getAttribute('position'));
    for (const [name, size] of Object.entries(FIELDS)) { const a = new InstancedBufferAttribute(new Float32Array(this.room * size), size); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); }
    this.mesh.geometry.dispose(); this.mesh.geometry = g;
  }

  /** Draws exactly these the next time the wall is drawn. */
  show(strands: Strand[], c: Camera) {
    this.mesh.visible = !!strands.length; if (!strands.length) return;
    this.uniforms.uScreen.value.set(c.width, c.height); this.uniforms.uUnit.value = c.pxPerUnit; this.uniforms.uWide.value = c.wide; this.uniforms.uDark.value = this.wall.lamp.amount;
    type Bit = { a: Dot; b: Dot; sag: number; bow: number; seed: number; opacity: number; thick: number; short: number; lit: boolean };
    const bits: Bit[] = strands.flatMap(s => {
      const small = { sag: 0, bow: 0, seed: s.seed, opacity: s.opacity, lit: s.lit, short: 1 }, between = (a: Dot, b: Dot, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
      const aside = (knot: Dot, end: Dot, along: number, off: number) => { const p = between(knot, end, along); return { x: p.x - (end.y - knot.y) * off, y: p.y + (end.x - knot.x) * off, z: p.z }; };
      const seam = (knot: Dot, end?: Dot): Bit[] => end ? [
        { ...small, a: between(knot, end, 0.26), b: between(knot, end, 0.56), thick: 1.15 }, { ...small, a: between(knot, end, 0.78), b: end, thick: 1.15 },
        // a plain knot: wound over itself twice, with one loose end
        { ...small, a: aside(knot, end, 0.05, 0.13), b: aside(knot, end, -0.05, -0.13), thick: KNOT }, { ...small, a: aside(knot, end, 0.07, -0.1), b: aside(knot, end, -0.07, 0.1), thick: KNOT * 0.8 },
        { ...small, a: knot, b: aside(knot, end, -0.24, 0.3), thick: 0.8 }] : [];
      return [...s.whole > 0 ? [{ ...small, a: s.a, b: s.b, sag: s.sag, bow: s.bow, short: 0, thick: 1, opacity: s.opacity * s.whole }] : [], ...seam(s.a, s.seamA), ...seam(s.b, s.seamB)];
    });
    this.grow(bits.length * 2);
    const g = this.mesh.geometry, set = (name: keyof typeof FIELDS, f: (b: Bit, shadow: number) => number[]) => {
      const a = g.getAttribute(name) as InstancedBufferAttribute; [1, 0].forEach((shadow, k) => bits.forEach((b, i) => a.set(f(b, shadow), (k * bits.length + i) * FIELDS[name]))); a.needsUpdate = true;
    };
    set('iA', b => [b.a.x, b.a.y, b.a.z]); set('iB', b => [b.b.x, b.b.y, b.b.z]);
    set('iHang', b => [b.sag, b.bow, b.seed, b.opacity]); set('iLook', (b, shadow) => [b.thick, shadow, b.short, b.lit ? 1 : 0]);
    g.instanceCount = bits.length * 2;
  }
}

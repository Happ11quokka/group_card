// 청사초롱 as the 나도요 light them: boxes of cloth between four bars, red above and blue below, never round. All of them are one mesh that is
// drawn many times at once, so several hundred cost as much as one more thing in the yard.
import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, Quaternion, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type Mesh, type Texture } from 'three';
import { DYE, Sheaf, type Sheets, type V3 } from './paper';
import { along, hung, MOST, type Rope, type Spot } from './strings';

/** half the width of the cloth, where it begins below the hook, how high it is, and the tassel under it */
const HALF = 0.165, TOP = 0.13, HIGH = 0.56, TASSEL = 0.2;
const WOOD: V3 = [0.2, 0.1, 0.07], STRAW: V3 = [0.72, 0.53, 0.29];

/** One lantern, hanging from (0, 0, 0). `cloth` 1: from the picture; 0: in its own colour; 2: the open bottom, bright when the candle burns. */
function shape() {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], colour: number[] = [], cloth: number[] = [];
  const face = (q: V3[], n: V3, c: V3, kind = 0, t: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]]) => { for (const i of q.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { at.push(...q[i]); normal.push(...n); uv.push(...t[i]); colour.push(...c); cloth.push(kind); } };
  const h = HALF, t = -TOP, b = -TOP - HIGH;
  for (const [x, z] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const p = (side: number, y: number): V3 => [x * h + z * side * h, y, z * h - x * side * h]; face([p(-1, b), p(1, b), p(1, t), p(-1, t)], [x, 0, z], WOOD, 1); }
  face([[-h, b, h], [-h, b, -h], [h, b, -h], [h, b, h]], [0, -1, 0], WOOD, 2);
  // the handle, seen from the front, and the tassel
  const k = 0.016, w = 0.07; for (const [x0, y0, x1, y1] of [[-w - k, t, -w + k, t + 0.09], [w - k, t, w + k, t + 0.09], [-w - k, t + 0.07, w + k, t + 0.1], [-k / 2, t + 0.1, k / 2, 0]]) face([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], [0, 0, 1], WOOD);
  for (const [x, z] of [[1, 0], [0, 1]]) face([[-0.035 * x, b - TASSEL, -0.035 * z], [0.035 * x, b - TASSEL, 0.035 * z], [0.01 * x, b - 0.02, 0.01 * z], [-0.01 * x, b - 0.02, -0.01 * z]], [0, 0, 1], STRAW);
  const g = new BufferGeometry(); for (const [name, data, size] of [['position', at, 3], ['normal', normal, 3], ['uv', uv, 2], ['tint', colour, 3], ['cloth', cloth, 1]] as const) g.setAttribute(name, new Float32BufferAttribute(data, size)); return g;
}

/** It turns about its hook as one sways, a little behind its neighbour. */
const SWAY = /* glsl */ `
  attribute float lit; uniform float time; uniform float wind; varying float vLit;
  vec3 hang(vec3 p, mat4 where) { float own = dot(where[3].xyz, vec3(2.1, 0.7, 1.3)), a = wind * 0.11 * sin(time * 2.1 + own), b = wind * 0.05 * sin(time * 1.6 + own * 1.7); p.x += p.y * -a; p.z += p.y * b; return p; }`;
const CLOTH = () => new ShaderMaterial({
  uniforms: UniformsUtils.merge([UniformsLib.fog, { cloth: { value: null }, time: { value: 0 }, wind: { value: 0 } }]), fog: true, side: 2,
  vertexShader: /* glsl */ `${SWAY} attribute vec3 tint; attribute float cloth; varying vec2 vUv; varying vec3 vTint; varying float vCloth; varying float vSun;
    #include <fog_pars_vertex>
    void main() { vUv = uv; vTint = tint; vCloth = cloth; vLit = lit; vec3 n = normalize(mat3(instanceMatrix) * normal); vSun = max(0.0, dot(n, vec3(-0.70, 0.54, 0.46)));
      vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(hang(position, instanceMatrix), 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `uniform sampler2D cloth; varying vec2 vUv; varying vec3 vTint; varying float vLit; varying float vCloth; varying float vSun;
    #include <fog_pars_fragment>
    void main() { vec2 at = vec2(clamp(vUv.x, 0.01, 0.99) * 0.5, vUv.y); float day = 0.62 + 0.6 * vSun; vec3 c;
      if (vCloth > 1.5) c = mix(vec3(0.10, 0.09, 0.16), vec3(1.0, 0.83, 0.5), vLit); else if (vCloth > 0.5) c = mix(texture2D(cloth, at).rgb * day, texture2D(cloth, at + vec2(0.5, 0.0)).rgb * (0.92 + 0.22 * vSun), vLit); else c = vTint * (0.7 + 0.5 * vSun);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});
/** The warm air around a candle, turned to the eye. */
const GLOW = () => new ShaderMaterial({
  uniforms: UniformsUtils.merge([UniformsLib.fog, { time: { value: 0 }, wind: { value: 0 } }]), fog: false, transparent: true, depthWrite: false,
  vertexShader: /* glsl */ `${SWAY} varying vec2 vUv; void main() { vUv = uv; vLit = lit; vec4 at = modelViewMatrix * instanceMatrix * vec4(hang(vec3(0.0, ${-(TOP + HIGH * 0.5)}, 0.0), instanceMatrix), 1.0); at.xy += position.xy; at.z += 0.2; gl_Position = projectionMatrix * at; }`,
  fragmentShader: /* glsl */ `varying vec2 vUv; varying float vLit; void main() { float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(1.0, 0.72, 0.30, vLit * 0.42 * pow(max(0.0, 1.0 - r), 1.8)); if (gl_FragColor.a < 0.004) discard;
      #include <colorspace_fragment>
    }`,
});

export class Lanterns {
  readonly object = new Group(); private body: InstancedMesh; private glow: InstancedMesh; private lit: InstancedBufferAttribute; private ropes?: Mesh; private poles?: Mesh; private goal: number[] = []; private time = 0; private wind = 0; private shown = -1; private pace = 5;

  constructor(private sheets: Sheets, cloth: Texture) {
    this.lit = new InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(DynamicDrawUsage);
    const many = (g: BufferGeometry, m: ShaderMaterial) => { g.setAttribute('lit', this.lit); const mesh = new InstancedMesh(g, m, MOST); mesh.count = 0; mesh.frustumCulled = false; this.object.add(mesh); return mesh; };
    this.body = many(shape(), CLOTH()); this.glow = many(new PlaneGeometry(1.25, 1.25), GLOW()); (this.body.material as ShaderMaterial).uniforms.cloth.value = cloth; this.glow.renderOrder = 1;
  }

  /** So many people have said 나도요. `at once`: what is lit already when one comes; otherwise the new ones catch fire. */
  show(metoo: number, atOnce: boolean) {
    if (metoo === this.shown) return; this.shown = metoo; const { lit, unlit, ropes, poles } = hung(metoo), all = [...lit, ...unlit];
    const place = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
    all.forEach(({ at }, i) => { place.compose(new Vector3(...at), turn.setFromAxisAngle(up, 0.5 + ((i * 7) % 5 - 2) * 0.13), one); this.body.setMatrixAt(i, place); this.glow.setMatrixAt(i, place); });
    this.body.count = this.glow.count = all.length; this.body.instanceMatrix.needsUpdate = this.glow.instanceMatrix.needsUpdate = true;
    this.goal = all.map((_, i) => i < lit.length ? 1 : 0); this.goal.forEach((g, i) => { if (atOnce || g < this.lit.array[i]) this.lit.array[i] = g; }); for (let i = all.length; i < MOST; i++) this.lit.array[i] = 0; this.lit.needsUpdate = true;
    // one after the other, but the last one not much later than the words that say how many there are
    const dark = this.goal.reduce((n, g, i) => n + g - this.lit.array[i], 0); this.pace = Math.max(5, dark / 1.8); this.string(ropes, poles);
  }
  private string(ropes: Rope[], poles: Spot[]) {
    this.ropes?.geometry.dispose(); this.ropes?.removeFromParent(); this.poles?.geometry.dispose(); this.poles?.removeFromParent();
    const s = new Sheaf(81), r = 0.013, rope = (one: Rope) => { const n = 10; for (let i = 0; i < n; i++) { const [a, b] = [along(one, i / n), along(one, (i + 1) / n)]; s.face([[a[0], a[1] - r, a[2]], [b[0], b[1] - r, b[2]], [b[0], b[1] + r, b[2]], [a[0], a[1] + r, a[2]]], 0x5b3527, {}, 0); } };
    ropes.forEach(one => rope(one)); this.ropes = s.build(this.sheets.paper, 'none');
    const p = new Sheaf(82); for (const [x, y, z] of poles) { p.post(x, 0, z, 0.07, y + 0.1, 6, DYE.woodLight, 0.7); p.box(x, y + 0.1, z, 0.17, 0.07, 0.17, DYE.woodDark); }
    this.poles = p.build(this.sheets.paper); this.object.add(this.ropes, this.poles);
  }

  /** As long as the sheep walks, the air moves; then they come to rest. true: there is still something to draw */
  moves = (dt: number, going: number, still: boolean) => {
    if (still) { this.wind = 0; this.goal.forEach((g, i) => { this.lit.array[i] = g; }); this.lit.needsUpdate = true; } else {
      this.time += dt; this.wind += (going - this.wind) * (1 - Math.exp(-(going > this.wind ? 2.5 : 1.1) * dt)); if (this.wind < 0.01 && !going) this.wind = 0;
      let left = dt * this.pace; for (let i = 0; i < this.goal.length && left > 0; i++) { const more = Math.min(this.goal[i] - this.lit.array[i], dt * 1.6); if (more > 0) { this.lit.array[i] += more; left -= more; this.lit.needsUpdate = true; } }
    }
    for (const m of [this.body, this.glow]) { const { uniforms } = m.material as ShaderMaterial; uniforms.time.value = this.time; uniforms.wind.value = this.wind; }
    return this.wind > 0 || this.goal.some((g, i) => g - this.lit.array[i] > 0.001);
  };
}

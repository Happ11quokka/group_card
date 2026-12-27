// The material of the village: folded paper in one piece of geometry each (Sheaf), and the pictures that lie on it or are cut out of it (Sheets).
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshLambertMaterial, MirroredRepeatWrapping, SRGBColorSpace, TextureLoader, type Material, type Texture,
} from 'three';
import places from './sheets.json';

export type V3 = [number, number, number];
export type Colour = number;
/** the colours of the pictures, so that what is built and what is cut out belong together */
export const DYE = { tile: 0x5a5b60, tileDark: 0x404147, wood: 0x8f5a3c, woodDark: 0x6d432e, woodLight: 0xb98a5e, plaster: 0xf7f0e2, stone: 0xc6bdae, cream: 0xf6efe0, earth: 0xcfae83, leaf: 0x55744f, leafDark: 0x2f5a4e, leafLight: 0x8a9c5a } as const;
const STONES = [0xd8cdbb, 0xcbc2b4, 0xdfd0b6, 0xbdb8b0, 0xd9d1c4, 0xcfc3ae, 0xb0afae];

/** always the same accident */
export function chance(seed: number) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const GRAIN = 2.4;                                                // so much is one repeat of the paper grain
const known = new Map<Colour, Color>();
const dye = (c: Colour) => { let k = known.get(c); if (!k) known.set(c, k = new Color(c)); return k; };

interface How {
  /** places on a picture, one per corner; without them the grain of the paper runs over the face */
  uv?: [number, number][];
  /** how much light reaches each corner; 1 is all */
  shade?: number[];
}
/** Many faces of paper as one mesh. `at` sets where the following ones go. */
export class Sheaf {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private t: number[] = [];
  private x = 0; private y = 0; private z = 0; private cos = 1; private sin = 0;
  readonly any: () => number;
  constructor(seed = 1) { this.any = chance(seed); }
  get triangles() { return this.p.length / 9; }

  at(x: number, y: number, z: number, turn = 0) { this.x = x; this.y = y; this.z = z; this.cos = Math.cos(turn); this.sin = Math.sin(turn); return this; }
  /** a colour a little lighter or darker each time, as cut from different sheets */
  private tint(colour: Colour, by = 0.07) { const c = dye(colour), f = 1 + (this.any() - 0.5) * 2 * by; return [c.r * f, c.g * f, c.b * f]; }
  stone() { return STONES[Math.floor(this.any() * STONES.length)]; }

  /** Three or four corners, one after the other around the face. */
  face(corners: V3[], colour: Colour, { uv, shade }: How = {}, by?: number) {
    const [a, b, c] = corners, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], long = Math.hypot(...n) || 1, m = n.map(k => k / long), most = Math.abs(m[1]) > 0.7 ? 1 : Math.abs(m[0]) > Math.abs(m[2]) ? 0 : 2;
    const [r, g, bl] = this.tint(colour, by);
    for (const i of corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      const [x, y, z] = corners[i], s = shade?.[i] ?? 1; this.p.push(this.x + x * this.cos + z * this.sin, this.y + y, this.z - x * this.sin + z * this.cos);
      this.n.push(m[0] * this.cos + m[2] * this.sin, m[1], -m[0] * this.sin + m[2] * this.cos); this.c.push(r * s, g * s, bl * s);
      if (uv) this.t.push(...uv[i]); else this.t.push(...(most === 1 ? [x / GRAIN, z / GRAIN] : most === 0 ? [z / GRAIN, y / GRAIN] : [x / GRAIN, y / GRAIN]).map(k => k + 3.3));
    }
  }
  /** A box standing on y; `foot` = how much light its lower edge gets. Its underside is left out. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: Colour, foot = 1, by?: number) {
    const [l, r, k, f, t] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h], s = [foot, foot, 1, 1];
    this.face([[l, y, f], [r, y, f], [r, t, f], [l, t, f]], colour, { shade: s }, by); this.face([[r, y, k], [l, y, k], [l, t, k], [r, t, k]], colour, { shade: s }, by);
    this.face([[r, y, f], [r, y, k], [r, t, k], [r, t, f]], colour, { shade: s }, by); this.face([[l, y, k], [l, y, f], [l, t, f], [l, t, k]], colour, { shade: s }, by);
    this.face([[l, t, f], [r, t, f], [r, t, k], [l, t, k]], colour, {}, by);
  }
  /** A round post, a little thinner above. */
  post(x: number, y: number, z: number, r: number, h: number, sides: number, colour: Colour, foot = 0.8) {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1].map(k => (k + 0.5) / sides * Math.PI * 2), top = r * 0.93, at = (k: number, y1: number, q: number): V3 => [x + Math.sin(k) * q, y1, z + Math.cos(k) * q];
      this.face([at(a, y, r), at(b, y, r), at(b, y + h, top), at(a, y + h, top)], colour, { shade: [foot, foot, 1, 1] }, 0.03);
    }
  }
  /** Half a tube along a line (one row of tiles, the top of a ridge), with a round end at its last point. */
  roll(line: V3[], r: number, sides: number, colour: Colour, end?: Colour, across: V3 = [1, 0, 0]) {
    const at = (i: number, k: number): V3 => { const w = Math.PI * k / sides, [x, y, z] = line[i]; return [x - Math.cos(w) * r * across[0], y + Math.sin(w) * r, z - Math.cos(w) * r * across[2]]; };
    for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k < sides; k++) this.face([at(i + 1, k + 1), at(i, k + 1), at(i, k), at(i + 1, k)].reverse() as V3[], colour, {}, 0.06);
    if (end !== undefined) { const i = line.length - 1, [x, y, z] = line[i]; for (let k = 0; k < sides * 2; k++) { const p = [k, k + 1].map((q): V3 => { const w = Math.PI * q / sides; return [x + Math.cos(w) * r * across[0], y + Math.sin(w) * r, z + Math.cos(w) * r * across[2]]; }); this.face([[x, y, z], p[0], p[1]], end, {}, 0); } }
  }
  /** A flat piece cut from paper that stands upright, like the hills and bushes of a pop-up card: its outline from the left foot over the top to the right foot. */
  cutout(outline: [number, number][], z: number, colour: Colour, foot = 0.86, by?: number) {
    const top = Math.max(...outline.map(p => p[1])), n = outline.length, kept = this.any();
    for (let i = 0; i + 1 < n; i++) { const [a, b] = [outline[i], outline[i + 1]]; this.face([[a[0], 0, z], [b[0], 0, z], [b[0], b[1], z], [a[0], a[1], z]], colour, { shade: [foot, foot, foot + (1 - foot) * b[1] / top, foot + (1 - foot) * a[1] / top] }, (by ?? 0) * kept); }
  }

  build(material: Material, shadow: 'casts' | 'takes' | 'both' | 'none' = 'both') {
    const g = new BufferGeometry(); for (const [name, data, size] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.t, 2]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    const mesh = new Mesh(g, material); mesh.castShadow = shadow === 'casts' || shadow === 'both'; mesh.receiveShadow = shadow === 'takes' || shadow === 'both'; mesh.matrixAutoUpdate = true; return mesh;
  }
}

type Spots = typeof places;
type Spot = [x: number, y: number, w: number, h: number, wide: number];
/** the corners of a part of a sheet: lower left, lower right, upper right, upper left; mirrored if wanted */
export function corners<S extends keyof Spots>(sheet: S, part: keyof Spots[S], mirrored = false): [number, number][] {
  const [x, y, w, h] = places[sheet][part] as unknown as Spot, [l, r] = mirrored ? [x + w, x] : [x, x + w]; return [[l, y], [r, y], [r, y + h], [l, y + h]];
}
/** how wide a part is for its height */
export const wideness = <S extends keyof Spots>(sheet: S, part: keyof Spots[S]) => (places[sheet][part] as unknown as Spot)[4];

const loader = new TextureLoader();
async function sheet(name: string, repeats = false) {
  const t = await loader.loadAsync(`${import.meta.env.BASE_URL}village/${name}.webp`); t.colorSpace = SRGBColorSpace; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = 4; if (repeats) t.wrapS = t.wrapT = MirroredRepeatWrapping; return t;
}
/** cut out: soft edges come from the picture itself, so these are drawn last and from back to front */
const cut = (map: Texture) => ({ map, vertexColors: true, transparent: true, alphaTest: 0.06, side: DoubleSide } as const);

/** What the first look at the village needs. */
export async function openSheets() {
  const [grain, wall, ground, flats, figures, sky] = await Promise.all([sheet('grain', true), sheet('wall', true), sheet('ground', true), sheet('flats'), sheet('figures'), sheet('sky')]); sky.wrapS = MirroredRepeatWrapping;
  return {
    /** seen from both sides, so nobody has to mind which way round a face is cut */
    paper: new MeshLambertMaterial({ map: grain, vertexColors: true, side: DoubleSide }),
    wall: new MeshLambertMaterial({ map: wall, vertexColors: true }), ground: new MeshLambertMaterial({ map: ground, vertexColors: true }), flats: new MeshLambertMaterial({ map: flats, vertexColors: true, side: DoubleSide }),
    figures: new MeshBasicMaterial(cut(figures)), sky: new MeshBasicMaterial({ map: sky, fog: false, depthWrite: false }), grain,
  };
}
/** What is only seen in the study. */
export async function openStudy(grain: Texture) {
  const [floor, window, study] = await Promise.all([sheet('floor'), sheet('window'), sheet('study')]);
  return { paper: new MeshBasicMaterial({ map: grain, vertexColors: true, side: DoubleSide }), floor: new MeshBasicMaterial({ map: floor, vertexColors: true }), window: new MeshBasicMaterial({ map: window, vertexColors: true, side: DoubleSide }), things: new MeshBasicMaterial(cut(study)) };
}
/** The small folding screen and the lanterns. */
export const openStands = async () => { const [screen, lantern] = await Promise.all([sheet('screen'), sheet('lantern')]); screen.anisotropy = 8; return { screen, lantern }; };
export type Sheets = Awaited<ReturnType<typeof openSheets>>;
export type StudySheets = Awaited<ReturnType<typeof openStudy>>;

// The folding screen in the yard, a small one of the one on the public wall: the six paintings made of paper, framed in dark silk with a
// thin gold line, folded in zigzag. The full ones beside the gate are the same screen, smaller, each with its number on a slip of hanji.
import { CanvasTexture, Group, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, type Texture } from 'three';
import { Sheaf, type Sheets } from './paper';
import { shade } from './shade';

const PANELS = 6, WIDE = 1.02, FOLD = 0.36;
/** the painting on its panel, and what the silk adds below and above it */
const PICTURE = { w: 0.92, h: 0.92 * 16 / 9 }, BELOW = 0.27, ABOVE = 0.14, FEET = 0.1, HIGH = FEET + BELOW + PICTURE.h + ABOVE;
/** how much room it takes, folded like this */
export const SCREEN = { width: PANELS * WIDE * Math.cos(FOLD), height: HIGH };
const SILK = 0x2b2a55, GOLD = 0xc9a04a, FOOT = 0x3a2320;

export function foldingScreen({ paper }: Sheets, pictures: Texture) {
  const all = new Group(), s = new Sheaf(71), p = new Sheaf(72), step = WIDE * Math.cos(FOLD), low = FEET + BELOW, [w, h] = [PICTURE.w / 2, PICTURE.h];
  for (let i = 0; i < PANELS; i++) {
    const turn = i % 2 ? -FOLD : FOLD, x = (i - (PANELS - 1) / 2) * step; s.at(x, 0, 0, turn); p.at(x, 0, 0, turn);
    s.box(0, FEET, 0, WIDE - 0.012, HIGH - FEET, 0.045, SILK, 0.85, 0.02); for (const f of [-1, 1]) s.box(f * (WIDE / 2 - 0.05), 0, 0, 0.07, FEET, 0.06, FOOT);
    const line = (x0: number, y0: number, x1: number, y1: number) => s.face([[x0, y0, 0.026], [x1, y0, 0.026], [x1, y1, 0.026], [x0, y1, 0.026]], GOLD, {}, 0);
    line(-w - 0.014, low - 0.014, w + 0.014, low + h + 0.014); line(-w - 0.014, FEET + 0.055, w + 0.014, FEET + 0.069); line(-w - 0.014, low - 0.055, w + 0.014, low - 0.041);
    p.face([[-w, low, 0.03], [w, low, 0.03], [w, low + h, 0.03], [-w, low + h, 0.03]], 0xffffff, { uv: [[i / PANELS + 0.001, 0.002], [(i + 1) / PANELS - 0.001, 0.002], [(i + 1) / PANELS - 0.001, 0.998], [i / PANELS + 0.001, 0.998]], shade: [1.25, 1.25, 1.25, 1.25] }, 0);
  }
  pictures.colorSpace = SRGBColorSpace; const under = shade(SCREEN.width * 1.08, 1.1); under.position.set(0.1, 0.01, 0.05);
  all.add(s.build(paper), p.build(new MeshLambertMaterial({ map: pictures, vertexColors: true }), 'takes'), under); return all;
}

/** A slip that stands before a full screen: which one it is. */
export function slip(words: string) {
  const c = document.createElement('canvas'), wide = 0.92, high = 0.3; c.width = 368; c.height = 120; const x = c.getContext('2d')!;
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#c8321f'; x.fillRect(0, 0, 12, c.height); x.fillStyle = '#1f4fa3'; x.fillRect(c.width - 12, 0, 12, c.height);
  x.fillStyle = '#2a2428'; x.font = '700 62px "Gowun Batang", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(words, c.width / 2, c.height / 2 + 4);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.minFilter = LinearMipmapLinearFilter; map.anisotropy = 4;
  const m = new Mesh(new PlaneGeometry(wide, high), new MeshLambertMaterial({ map })); m.geometry.translate(0, high / 2, 0); m.castShadow = true; return m;
}

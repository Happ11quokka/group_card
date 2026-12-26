// Turns a painting into paper: every region of the picture becomes a note, postcard or sticker
// whose own colour already matches the picture, so nothing has to move when the camera pulls back.
export const PW = 9, PH = 16;              // painted area of one panel, world units
const GX = 144, GY = 256;                  // sampling grid (16 px per unit)

export interface Target { data: Float32Array; }          // GX*GY*3, sRGB 0..1
export interface Note {
  x: number; y: number; w: number; h: number; rot: number; curl: number;
  r: number; g: number; b: number; cell: number; kind: number; pin: number; seed: number;
}

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function readTarget(img: CanvasImageSource): Target {
  const c = document.createElement('canvas'); c.width = GX; c.height = GY;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, GX, GY);
  const px = g.getImageData(0, 0, GX, GY).data, data = new Float32Array(GX * GY * 3);
  for (let i = 0; i < GX * GY; i++) for (let k = 0; k < 3; k++) data[i * 3 + k] = px[i * 4 + k] / 255;
  return { data };
}

/** mean colour and spread of a region; x,y are panel units from the bottom-left corner */
export function region(t: Target, x: number, y: number, w: number, h: number) {
  const x0 = Math.max(0, Math.floor(x / PW * GX)), x1 = Math.min(GX, Math.ceil((x + w) / PW * GX));
  const y0 = Math.max(0, Math.floor((1 - (y + h) / PH) * GY)), y1 = Math.min(GY, Math.ceil((1 - y / PH) * GY));
  const m = [0, 0, 0], q = [0, 0, 0]; let n = 0;
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const o = (j * GX + i) * 3; n++;
    for (let k = 0; k < 3; k++) { const v = t.data[o + k]; m[k] += v; q[k] += v * v; }
  }
  n = n || 1;
  let sd = 0;
  for (let k = 0; k < 3; k++) { m[k] /= n; sd += Math.max(0, q[k] / n - m[k] * m[k]); }
  return { c: m as [number, number, number], sd: Math.sqrt(sd) };
}

export function buildPanel(t: Target, seed: number, cells: { text: number; stickers: number; pins: number }): Note[] {
  const R = rng(seed), out: Note[] = [];
  const paper = (x: number, y: number, s: number) => {
    const { c } = region(t, x, y, s, s);
    const lum = c[0] * .3 + c[1] * .59 + c[2] * .11;
    // neighbouring sheets differ like a real pack of paper would, but average out to the painting
    const v = (R() - .5) * .16, warm = (R() - .5) * .07;
    const aspect = s > .8 ? [1, 1, .74, 1.3][Math.floor(R() * 4)] : [1, 1, 1.25, .85][Math.floor(R() * 4)];
    const over = s > .8 ? 1.16 : s > .4 ? 1.3 : 1.5;
    const k = R();
    const kind = s < .4 ? (k < .25 ? 2 : 0) : k < .035 ? 1 : k < .085 ? 2 : k < .12 ? 3 : 0;
    const w = s * over * Math.sqrt(aspect), h = s * over / Math.sqrt(aspect);
    out.push({
      x: x + s / 2 + (R() - .5) * s * .24, y: y + s / 2 + (R() - .5) * s * .24, w, h,
      rot: (R() - .5) * (s > .8 ? .2 : .34), curl: R() < .3 ? .4 + R() * .6 : R() * .25,
      r: clamp(c[0] + v + warm), g: clamp(c[1] + v), b: clamp(c[2] + v - warm),
      cell: kind === 1 ? Math.floor(R() * cells.stickers) : s < .4 ? -1 : Math.floor(R() * cells.text),
      kind, pin: kind === 1 || s < .4 ? -1 : R() < .8 ? Math.floor(R() * cells.pins) : -1,
      seed: R() + (lum < .42 ? 1 : 0),                     // +1 marks dark paper, written on in white
    });
  };
  const split = (x: number, y: number, s: number, depth: number) => {
    const { sd } = region(t, x, y, s, s);
    const limit = depth === 0 ? .13 : .2;
    if (depth < 2 && (sd > limit || (depth === 0 && R() < .3))) {
      const q = s / 2;
      for (const [a, b] of [[0, 1], [1, 1], [0, 0], [1, 0]]) split(x + a * q, y + b * q, q, depth + 1);
    } else paper(x, y, s);
  };
  for (let y = PH - 1; y >= 0; y--) for (let x = 0; x < PW; x++) split(x, y, 1, 0);
  // big sheets go down first, small detail pieces end up on top
  return out.map((n, i) => ({ n, k: -n.w * n.h + R() * .5 + i * 1e-5 })).sort((a, b) => a.k - b.k).map(o => o.n);
}
const clamp = (v: number) => Math.min(1, Math.max(0, v));

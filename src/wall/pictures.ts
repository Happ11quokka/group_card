// Pictures for the pieces on a paper. A piece only stores a `kind`; what it looks like is looked up here, so
// moving, turning, sizing and drawing work the same for the drawn set, for emoji and for a visitor's photo.
import { COLUMNS, DRAWN, drawnSize, EMOJI, EMOJI_KIND, ROWS } from '../pieces';

export interface Picture {
  /** how screen readers and buttons call it */
  name: string;
  /** width : height */
  ratio: number;
  /** already painted with its white rim; the whole canvas or image is the picture unless `part` says otherwise */
  image: CanvasImageSource;
  part?: [x: number, y: number, w: number, h: number];
}

export class Pictures {
  private own = new Map<string, Picture>();

  constructor(atlas: HTMLImageElement) {
    const cell = atlas.naturalWidth / COLUMNS;
    DRAWN.forEach(({ kind, name }, i) => {
      const [w, h] = drawnSize(kind) ?? [cell, cell];
      this.add(kind, { name, ratio: w / h, image: atlas, part: [(i % COLUMNS + 0.5) * cell - w / 2, (Math.floor(i / COLUMNS) + 0.5) * atlas.naturalHeight / ROWS - h / 2, w, h] });
    });
  }

  /** Makes a picture known, for example a photo under the key it is kept by. Call it before lines that use it are drawn. */
  add(kind: string, picture: Picture) { this.own.set(kind, picture); }

  /** undefined: not known (any more); the piece is then left out. */
  of(kind: string): Picture | undefined {
    if (!this.own.has(kind) && kind.startsWith(EMOJI_KIND)) this.add(kind, emoji(kind.slice(EMOJI_KIND.length)));
    return this.own.get(kind);
  }
  ratio = (kind: string) => this.of(kind)?.ratio ?? 1;
}

/** An emoji as a die-cut sticker like the others. */
function emoji(sign: string): Picture {
  const EM = 200, SIDE = 300, rim = 13, a = document.createElement('canvas'); a.width = a.height = SIDE;
  const g = a.getContext('2d', { willReadFrequently: true })!; g.font = `${EM}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#221b24'; g.fillText(sign, SIDE / 2, SIDE / 2);
  // fonts place their emoji differently, so look where it really is
  const px = g.getImageData(0, 0, SIDE, SIDE).data; let x0 = SIDE, y0 = SIDE, x1 = 0, y1 = 0;
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) if (px[(y * SIDE + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  if (x1 <= x0) { x0 = y0 = 0; x1 = y1 = SIDE; }
  const w = x1 - x0, h = y1 - y0, flat = document.createElement('canvas'); flat.width = w; flat.height = h;
  const f = flat.getContext('2d')!; f.drawImage(a, -x0, -y0); f.globalCompositeOperation = 'source-in'; f.fillStyle = RIM; f.fillRect(0, 0, w, h);
  const out = document.createElement('canvas'); out.width = w + 2 * rim; out.height = h + 2 * rim; const o = out.getContext('2d')!;
  for (let i = 0; i < 24; i++) o.drawImage(flat, rim + Math.cos(i / 12 * Math.PI) * (rim - 1), rim + Math.sin(i / 12 * Math.PI) * (rim - 1));
  o.drawImage(a, rim - x0, rim - y0);
  return { name: `${EMOJI.find(e => e[0] === sign)?.[1] ?? sign} 이모지`, ratio: out.width / out.height, image: out };
}
/** The white paper around a sticker; the same as in assets-src/pack.py. */
export const RIM = '#fbf6ea';

/** Paints a picture around the origin, `size` = its longer side. */
export function paint(g: CanvasRenderingContext2D, p: Picture, size: number) {
  const w = size * Math.min(1, p.ratio), h = size * Math.min(1, 1 / p.ratio);
  if (p.part) g.drawImage(p.image, ...p.part, -w / 2, -h / 2, w, h); else g.drawImage(p.image, -w / 2, -h / 2, w, h);
}

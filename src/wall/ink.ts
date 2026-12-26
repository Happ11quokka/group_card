// Handwriting: draws lines of text once into one big texture and remembers where each one is.
// Only coverage is stored (one byte per pixel); the paper shader decides the ink colour.
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat, Texture } from 'three';

/** Place in the texture, 0..1, v upwards. */
export interface InkBlock { u: number; v: number; du: number; dv: number }

/** A text broken into rows; w and h are multiples of the letter size. */
export interface Composed { hand: number; rows: string[]; px: { w: number; h: number }; w: number; h: number }

export interface Hand { font: string; leading: number }
/** The people who write on the wall. */
export const HANDS: Hand[] = [
  { font: '700 #px Gaegu, "Gowun Batang"', leading: 0.98 },
  { font: '400 #px "Nanum Pen Script", "Gowun Batang"', leading: 0.86 },
  { font: '700 #px "Gowun Batang"', leading: 1.28 },
];
const SCALE = [1, 1.16, 0.8];                 // the three fonts have very different letter sizes

const SIZE = 4096, EM = 48, PAD = 5;

export class InkSheet {
  readonly texture: Texture;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private x = PAD; private y = PAD; private row = 0;

  constructor(height = SIZE) {
    this.canvas.width = SIZE; this.canvas.height = height;
    this.g = this.canvas.getContext('2d', { alpha: false })!;
    this.g.fillStyle = '#000'; this.g.fillRect(0, 0, SIZE, height);
    this.g.fillStyle = '#fff'; this.g.textBaseline = 'alphabetic';
    const t = this.texture = new Texture(this.canvas);
    t.format = RedFormat; t.colorSpace = NoColorSpace; t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
    // the canvas is only needed until it is on the graphics card
    t.onUpdate = () => { this.canvas.width = this.canvas.height = 1; };
  }

  /** Breaks a text into rows, `wide` being the preferred width : height, and tells how big it gets. Draws nothing. */
  compose(text: string, hand: number, wide: number): Composed {
    const em = EM * SCALE[hand], line = em * HANDS[hand].leading, width = this.width(hand);
    const rows = wrap(text, width, line, wide);
    const w = Math.ceil(Math.max(...rows.map(width))) + 4, h = Math.ceil(line * rows.length + em * 0.12);
    return { hand, rows, px: { w, h }, w: w / EM, h: h / EM };
  }

  /** Draws the text. Returns undefined when the sheet is full. */
  write(c: Composed): InkBlock | undefined {
    const em = EM * SCALE[c.hand], line = em * HANDS[c.hand].leading, { w, h } = c.px, H = this.canvas.height;
    if (this.x + w + PAD > SIZE) { this.x = PAD; this.y += this.row + PAD; this.row = 0; }
    if (this.y + h + PAD > H) { console.warn('Ink sheet is full, left out:', c.rows.join(' ')); return undefined; }
    this.width(c.hand);
    c.rows.forEach((r, i) => this.g.fillText(r, this.x + 2, this.y + line * i + em * 0.84));
    const block = { u: this.x / SIZE, v: 1 - (this.y + h) / H, du: w / SIZE, dv: h / H };
    this.x += w + PAD; this.row = Math.max(this.row, h);
    return block;
  }

  private width(hand: number) {
    this.g.font = HANDS[hand].font.replace('#', String(EM * SCALE[hand]));
    return (s: string) => this.g.measureText(s).width;
  }
}

/** Breaks at spaces, choosing the number of rows whose shape comes closest to `wide`. */
export function wrap(text: string, measure: (s: string) => number, line: number, wide: number): string[] {
  const words = text.split(' ');
  let best = [text], score = Infinity;
  const widest = Math.max(...words.map(measure)), full = measure(text);
  for (let n = 1; n <= 7; n++) for (const slack of [1.02, 1.15, 1.3]) {
    const max = Math.max(widest, full / n * slack), rows: string[] = [];
    for (const w of words) {
      const last = rows.at(-1);
      if (last !== undefined && measure(`${last} ${w}`) <= max) rows[rows.length - 1] = `${last} ${w}`; else rows.push(w);
    }
    const widths = rows.map(measure), widestRow = Math.max(...widths);
    // a single short word left over on the last row looks like a mistake
    const lonely = rows.length > 1 ? Math.max(0, 0.55 - widths.at(-1)! / widestRow) * 1.6 : 0;
    const s = Math.abs(Math.log(widestRow / (rows.length * line) / wide)) + lonely;
    if (s < score) { score = s; best = rows; }
  }
  return best;
}

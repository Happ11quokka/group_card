// Handwriting: draws lines of text once into one big texture and remembers where each one is.
// Only coverage is stored (one byte per pixel); the paper shader decides the ink colour.
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RedFormat, Texture } from 'three';
import { fill } from './fill';
import { HANDS } from './hands';
import type { Room } from './writing';

/** Place in the texture, 0..1, v upwards. */
export interface InkBlock { u: number; v: number; du: number; dv: number }

/** A text broken into rows; w and h are multiples of the letter size. */
export interface Composed { hand: number; rows: string[]; px: { w: number; h: number }; w: number; h: number }

const SCALE = [1, 1.16, 0.8];                 // the three fonts have very different letter sizes

const SIZE = 4096, EM = 48, PAD = 5;
const COLOURED = /\p{Extended_Pictographic}|\p{RI}|\u20e3/u;

export class InkSheet {
  readonly texture: Texture;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private x = PAD; private y = PAD; private row = 0;

  /** `em` = letter size in px; the sheet is always as wide as it can be */
  constructor(height = SIZE, private em = EM) {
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
    return this.block(hand, wrap(text, this.width(hand), this.em * SCALE[hand] * HANDS[hand].leading, wide));
  }

  /** The same for one certain place: rows and letter size (in panel units) that suit this room best. */
  fit(text: string, hand: number, room: Room): Composed & { size: number } {
    const { em } = this, width = this.width(hand), { rows, size } = fill(text, room, { width: s => width(s) / em, leading: SCALE[hand] * HANDS[hand].leading, rim: { w: 5 / em, h: 0.12 * SCALE[hand] + 1 / em } });
    return { ...this.block(hand, rows), size };
  }

  private block(hand: number, rows: string[]): Composed {
    const em = this.em * SCALE[hand], w = Math.ceil(Math.max(...rows.map(this.width(hand)))) + 4, h = Math.ceil(em * HANDS[hand].leading * rows.length + em * 0.12);
    return { hand, rows, px: { w, h }, w: w / this.em, h: h / this.em };
  }

  /** Draws the text. Returns undefined when the sheet is full. */
  write(c: Composed): InkBlock | undefined {
    const em = this.em * SCALE[c.hand], line = em * HANDS[c.hand].leading, { w, h } = c.px, H = this.canvas.height;
    if (this.x + w + PAD > SIZE) { this.x = PAD; this.y += this.row + PAD; this.row = 0; }
    if (this.y + h + PAD > H) { console.warn('Ink sheet is full, left out:', c.rows.join(' ')); return undefined; }
    this.width(c.hand);
    c.rows.forEach((r, i) => { const x = this.x + 2, y = this.y + line * i + em * 0.84; if (COLOURED.test(r)) this.stencil(r, x, y, em); else this.g.fillText(r, x, y); });
    const block = { u: this.x / SIZE, v: 1 - (this.y + h) / H, du: w / SIZE, dv: h / H };
    this.x += w + PAD; this.row = Math.max(this.row, h);
    return block;
  }

  /** Emoji bring their own colours, and only red is kept: a blue heart would hardly leave any ink. So the whole row is made white first. */
  private stencil(row: string, x: number, y: number, em: number) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, up = Math.ceil(em * 1.2); c.width = Math.ceil(this.g.measureText(row).width) + 4; c.height = Math.ceil(em * 1.6);
    g.font = this.g.font; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(row, x % 1, up + y % 1); g.globalCompositeOperation = 'source-in'; g.fillRect(0, 0, c.width, c.height);
    this.g.drawImage(c, Math.floor(x), Math.floor(y) - up);
  }

  private width(hand: number) {
    this.g.font = HANDS[hand].font.replace('#', String(this.em * SCALE[hand]));
    return (s: string) => this.g.measureText(s).width;
  }
}

/** A sheet just high enough for these lines, each in its room, and all of them written on it. Very many get smaller letters rather than none. */
export function writeInto<T extends { text: string; hand: number; room: Room }>(all: T[]): { ink: InkSheet; written: { of: T; composed: Composed & { size: number }; block: InkBlock }[] } {
  for (let em = 40; ; em *= 0.85) {
    const trial = new InkSheet(1, em), sorted = all.map(of => ({ of, composed: trial.fit(of.text, of.hand, of.room) })).sort((a, b) => b.composed.px.h - a.composed.px.h);
    let x = PAD, y = PAD, row = 0;                                             // the same walk as in `write`
    for (const { composed: { px: { w, h } } } of sorted) { if (x + w + PAD > SIZE) { x = PAD; y += row + PAD; row = 0; } x += w + PAD; row = Math.max(row, h); }
    const high = y + row + PAD; trial.texture.dispose(); if (high > SIZE && em > 8) continue;
    const ink = new InkSheet(Math.min(SIZE, Math.ceil(high / 64) * 64), em);
    return { ink, written: sorted.flatMap(s => { const block = ink.write(s.composed); return block ? [{ ...s, block }] : []; }) };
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

// Where on a panel a paper of a given colour belongs. Pure calculation, no DOM and no WebGL.
//
// A place suits a paper when most of the paper would lie on parts of the painting that have about
// its colour. Everything else is refused, and the nearest place that suits is offered instead.
import { luminance, PANEL, type Painting, type Rgb } from './layout';

export interface Point { x: number; y: number }
export interface Size { w: number; h: number }
/** A paper that is already up and should stay readable. */
export interface Taken extends Point, Size {}

/** Part of the paper that has to lie on its own colour. */
export const ENOUGH = 0.48;
/** How much of an earlier line may be covered. */
const COVER = 0.12;
const NEAR = 0.24, FAR = 0.34;                      // colour distances: surely the same, surely different
/** Distance as the eye judges it from afar: a dark green is not a black, a deep yellow is still a yellow. */
const distance = (r: number, g: number, b: number, c: Rgb) => {
  const y = luminance([r, g, b]), z = luminance(c);
  return Math.hypot((y - z) * 0.8, (r - y - c[0] + z) * 1.5, (b - y - c[2] + z) * 1.2);
};

export class Places {
  /** 0..1 per pixel of the painting, first row at the top: how well the paper's colour suits there */
  readonly match: Float32Array;
  private ok: Uint8Array;
  private sum: Float64Array;
  private enough: number;
  private W: number; private H: number;

  constructor(painting: Painting, paper: Rgb, private size: Size, private taken: Taken[] = []) {
    const { width: W, height: H, data } = painting; this.W = W; this.H = H;
    const gap = new Float32Array(W * H);
    for (let i = 0; i < gap.length; i++) gap[i] = distance(data[i * 3], data[i * 3 + 1], data[i * 3 + 2], paper);
    // A painting may not have this colour at all. Then the closest colours it has count as suiting.
    let best = 0, wider = 0;
    for (this.match = gap, this.sum = new Float64Array(0); best < ENOUGH && wider < 1.8; wider += 0.08) {
      this.match = gap.map(d => clamp((FAR + wider - d) / (FAR - NEAR), 0, 1));
      this.sum = table(this.match, W, H);
      best = 0; this.each((_, x, y) => { best = Math.max(best, this.share(x, y)); });
    }
    this.enough = Math.min(ENOUGH, best);

    this.ok = new Uint8Array(W * H); let any = false;
    this.each((i, x, y) => { if (this.suits(x, y) && this.isFree(x, y)) { this.ok[i] = 1; any = true; } });
    // Every matching place is taken: overlapping an earlier line is better than breaking the picture.
    if (!any) this.each((i, x, y) => { if (this.suits(x, y)) this.ok[i] = 1; });
  }

  /** Part of the paper (0..1) that would lie on its own colour. */
  share(x: number, y: number): number { return this.around(x, y, this.size.w, this.size.h); }

  /** True where the paper may stay as it was put. */
  fits(x: number, y: number): boolean {
    const i = Math.floor(x / PANEL.w * this.W), j = Math.floor((1 - y / PANEL.h) * this.H);
    return i >= 0 && j >= 0 && i < this.W && j < this.H && this.ok[j * this.W + i] === 1;
  }

  /** The spot itself if it fits, otherwise the closest one that does. */
  settle(x: number, y: number): Point {
    if (this.fits(x, y)) return { x, y };
    let best = { x, y }, least = Infinity;
    this.each((i, px, py) => {
      if (!this.ok[i]) return;
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < least) { least = d; best = { x: px, y: py }; }
    });
    return best;
  }

  /** Good places, best first, well apart from each other. Those close to `near` are preferred, the more the stronger the `pull`. */
  recommend(near: Point, most = 6, pull = 0.07): Point[] {
    const all: (Point & { score: number })[] = [];
    this.each((i, x, y) => {
      if (!this.ok[i]) return;
      // in the middle of its colour rather than at the rim
      const inside = this.share(x, y) + this.around(x, y, this.size.w * 1.5, this.size.h * 1.5);
      all.push({ x, y, score: inside - Math.hypot(x - near.x, y - near.y) * pull });
    });
    all.sort((a, b) => b.score - a.score);
    const out: Point[] = [], apart = Math.max(this.size.w, this.size.h) * 1.15;
    for (const p of all) {
      if (out.length >= most) break;
      if (out.every(o => Math.hypot(o.x - p.x, o.y - p.y) > apart)) out.push({ x: p.x, y: p.y });
    }
    return out;
  }

  private suits(x: number, y: number) { return this.share(x, y) >= this.enough - 1e-6; }

  private isFree(x: number, y: number) {
    const { w, h } = this.size;
    return this.taken.every(t => {
      const ox = Math.min(x + w / 2, t.x + t.w / 2) - Math.max(x - w / 2, t.x - t.w / 2);
      const oy = Math.min(y + h / 2, t.y + t.h / 2) - Math.max(y - h / 2, t.y - t.h / 2);
      return ox <= 0 || oy <= 0 || ox * oy <= COVER * Math.min(w * h, t.w * t.h);
    });
  }

  private around(x: number, y: number, w: number, h: number) {
    const { W, H } = this, px = (v: number) => clamp(Math.round(v / PANEL.w * W), 0, W), py = (v: number) => clamp(Math.round((1 - v / PANEL.h) * H), 0, H);
    const x0 = px(x - w / 2), x1 = px(x + w / 2), y0 = py(y + h / 2), y1 = py(y - h / 2), s = this.sum, n = W + 1;
    return (s[y1 * n + x1] - s[y0 * n + x1] - s[y1 * n + x0] + s[y0 * n + x0]) / Math.max(1, (x1 - x0) * (y1 - y0));
  }

  /** Every spot where the whole paper is on the panel. */
  private each(f: (i: number, x: number, y: number) => void) {
    const { W, H } = this, { w, h } = this.size;
    for (let j = 0; j < H; j++) {
      const y = (1 - (j + 0.5) / H) * PANEL.h; if (y < h / 2 || y > PANEL.h - h / 2) continue;
      for (let i = 0; i < W; i++) { const x = (i + 0.5) / W * PANEL.w; if (x >= w / 2 && x <= PANEL.w - w / 2) f(j * W + i, x, y); }
    }
  }
}

/** Summed-area table, one row and column larger than the source. */
function table(v: Float32Array, W: number, H: number) {
  const s = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0, row = 0; x < W; x++) {
    row += v[y * W + x]; s[(y + 1) * (W + 1) + x + 1] = s[y * (W + 1) + x + 1] + row;
  }
  return s;
}

const clamp = (v: number, lo: number, hi: number) => v < lo ? lo : v > hi ? hi : v;

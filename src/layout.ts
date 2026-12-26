// Layout: turns a painting into sheets of paper. Pure calculation, no DOM and no WebGL.
//
// Every sheet already sits where the picture needs its colour, so nothing has to move when the
// camera pulls back. Same painting + same seed = same sheets, always.
//
// Units: one panel is 9 wide and 16 high, origin at its bottom-left corner. Colours are sRGB 0..1.

export const PANEL = { w: 9, h: 16 } as const;

export type Rgb = [number, number, number];

/** The painting as a small pixel grid, first row at the top. */
export interface Painting { width: number; height: number; data: Float32Array }

export type Form = 'memo';                          // postcards, photos and scrolls arrive with later tickets

export interface Sheet {
  /** centre, size and turn (radians, counter-clockwise) in panel units */
  x: number; y: number; w: number; h: number; rot: number;
  color: Rgb;
  form: Form;
  /** 0 = lies flat, 1 = lower edge lifts clearly off the wall */
  curl: number;
  /** backing sheets fill gaps under the others and are never written on */
  backing: boolean;
  /** 0..1, for any further variation the wall wants to add (kind of paper, pin, ...) */
  seed: number;
}

export function paintingFromPixels(px: ArrayLike<number>, width: number, height: number, channels = 4): Painting {
  const data = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++)
    for (let k = 0; k < 3; k++) data[i * 3 + k] = px[i * channels + k] / 255;
  return { width, height, data };
}

/** Small fast seeded random numbers (mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const luminance = (c: Rgb) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

// ---------------------------------------------------------------------------------------------
// Reading the painting

interface Rect { x: number; y: number; w: number; h: number }

function pixels(p: Painting, r: Rect) {
  const x0 = clamp(Math.floor(r.x / PANEL.w * p.width), 0, p.width - 1);
  const x1 = clamp(Math.ceil((r.x + r.w) / PANEL.w * p.width), x0 + 1, p.width);
  const y0 = clamp(Math.floor((1 - (r.y + r.h) / PANEL.h) * p.height), 0, p.height - 1);
  const y1 = clamp(Math.ceil((1 - r.y / PANEL.h) * p.height), y0 + 1, p.height);
  return { x0, x1, y0, y1 };
}

/** Mean colour of a region, and how much the colour varies inside it. */
export function regionColor(p: Painting, r: Rect): { mean: Rgb; spread: number } {
  const { x0, x1, y0, y1 } = pixels(p, r);
  const m: Rgb = [0, 0, 0]; let sq = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const o = (y * p.width + x) * 3;
    for (let k = 0; k < 3; k++) { const v = p.data[o + k]; m[k] += v; sq += v * v; }
  }
  const n = (x1 - x0) * (y1 - y0);
  for (let k = 0; k < 3; k++) { m[k] /= n; sq -= m[k] * m[k] * n; }
  return { mean: m, spread: Math.sqrt(Math.max(0, sq / n)) };
}

/** The colour most of the region has. A sheet half on orange and half on black becomes one of the two, not brown. */
function mainColor(p: Painting, r: Rect): Rgb {
  const { x0, x1, y0, y1 } = pixels(p, r);
  const { mean, spread } = regionColor(p, r);
  if (spread < 0.08) return mean;
  let a = [...mean] as Rgb, b = [...mean] as Rgb, far = -1;
  const each = (f: (o: number) => void) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) f((y * p.width + x) * 3); };
  const d2 = (o: number, c: Rgb) => (p.data[o] - c[0]) ** 2 + (p.data[o + 1] - c[1]) ** 2 + (p.data[o + 2] - c[2]) ** 2;
  each(o => { const d = d2(o, mean); if (d > far) { far = d; a = [p.data[o], p.data[o + 1], p.data[o + 2]]; } });
  far = -1;
  each(o => { const d = d2(o, a); if (d > far) { far = d; b = [p.data[o], p.data[o + 1], p.data[o + 2]]; } });
  let na = 0, nb = 0;
  for (let pass = 0; pass < 4; pass++) {
    const sa: Rgb = [0, 0, 0], sb: Rgb = [0, 0, 0]; na = nb = 0;
    each(o => {
      const near = d2(o, a) <= d2(o, b); const s = near ? sa : sb;
      if (near) na++; else nb++;
      for (let k = 0; k < 3; k++) s[k] += p.data[o + k];
    });
    for (let k = 0; k < 3; k++) { if (na) a[k] = sa[k] / na; if (nb) b[k] = sb[k] / nb; }
  }
  return na >= nb ? a : b;
}

// ---------------------------------------------------------------------------------------------
// Cutting the panel into pieces

const BIG = 1.45;                                   // no piece is longer than this
/** Colour spread from which a piece of this size is cut again. Flat areas stay big, details get small paper. */
const tooBusy = (r: Rect, spread: number) => {
  const s = Math.sqrt(r.w * r.h);
  return s > 0.95 ? spread > 0.18 : s > 0.72 ? spread > 0.27 : s > 0.52 ? spread > 0.36 : false;
};

function cut(p: Painting, r: Rect, random: () => number, out: Rect[]) {
  const long = Math.max(r.w, r.h);
  const { spread } = regionColor(p, r);
  if (long <= BIG && !tooBusy(r, spread)) { out.push(r); return; }
  const across = r.w * (0.9 + random() * 0.2) > r.h;       // cut the longer side
  // Try a few places and take the one that separates the colours best, so that paper edges follow the picture.
  let best: [Rect, Rect] | undefined, score = Infinity;
  for (let i = 0; i < 6; i++) {
    const f = 0.36 + 0.28 * random();
    const a: Rect = across ? { ...r, w: r.w * f } : { ...r, h: r.h * f };
    const b: Rect = across ? { ...r, x: r.x + a.w, w: r.w - a.w } : { ...r, y: r.y + a.h, h: r.h - a.h };
    const s = f * regionColor(p, a).spread ** 2 + (1 - f) * regionColor(p, b).spread ** 2 + random() * 0.002;
    if (s < score) { score = s; best = [a, b]; }
  }
  cut(p, best![0], random, out); cut(p, best![1], random, out);
}

// ---------------------------------------------------------------------------------------------
// What is visible once all sheets are up

/** For every pixel of the painting: index of the topmost sheet there, or -1. Sheets are given back to front. */
export function visibleSheets(p: Painting, sheets: Sheet[]): Int32Array {
  const owner = new Int32Array(p.width * p.height).fill(-1);
  sheets.forEach((s, i) => {
    const c = Math.cos(s.rot), q = Math.sin(s.rot);
    const rx = (Math.abs(c) * s.w + Math.abs(q) * s.h) / 2, ry = (Math.abs(q) * s.w + Math.abs(c) * s.h) / 2;
    const { x0, x1, y0, y1 } = pixels(p, { x: s.x - rx, y: s.y - ry, w: 2 * rx, h: 2 * ry });
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const dx = (x + 0.5) / p.width * PANEL.w - s.x, dy = (1 - (y + 0.5) / p.height) * PANEL.h - s.y;
      if (Math.abs(dx * c + dy * q) <= s.w / 2 && Math.abs(dy * c - dx * q) <= s.h / 2) owner[y * p.width + x] = i;
    }
  });
  return owner;
}

/** Box-blurred copy: the average colour around every pixel, `radius` in panel units. */
export function localMean(p: Painting, radius: number): Float32Array {
  const { width: W, height: H } = p, r = Math.round(radius / PANEL.w * W);
  const pass = (src: Float32Array, n: number, m: number, step: number, line: number) => {
    const out = new Float32Array(src.length);
    for (let l = 0; l < m; l++) for (let k = 0; k < 3; k++) {
      let sum = 0, cnt = 0; const at = (i: number) => (l * line + i * step) * 3 + k;
      for (let i = 0; i < Math.min(r, n); i++) { sum += src[at(i)]; cnt++; }
      for (let i = 0; i < n; i++) {
        if (i + r < n) { sum += src[at(i + r)]; cnt++; }
        if (i - r - 1 >= 0) { sum -= src[at(i - r - 1)]; cnt--; }
        out[at(i)] = sum / cnt;
      }
    }
    return out;
  };
  return pass(pass(p.data, W, H, 1, W), H, W, W, 1);
}

/** The wall as flat colours, as if photographed from far away without shadows or writing. */
export function mosaic(p: Painting, sheets: Sheet[], owner = visibleSheets(p, sheets)): Painting {
  const data = new Float32Array(p.data.length);
  for (let i = 0; i < owner.length; i++) if (owner[i] >= 0) data.set(sheets[owner[i]].color, i * 3);
  return { width: p.width, height: p.height, data };
}

// ---------------------------------------------------------------------------------------------

/** Obangsaek and saekdong papers that liven up calm areas. Their neighbours make up for the difference. */
const ACCENTS: Rgb[] = [[0.80, 0.20, 0.17], [0.96, 0.74, 0.20], [0.16, 0.34, 0.66], [0.97, 0.94, 0.87], [0.95, 0.60, 0.66], [0.16, 0.48, 0.36], [0.97, 0.94, 0.87]];

/** The sheets of one panel, back to front. */
export function layoutPanel(p: Painting, seed: number): Sheet[] {
  const random = rng(seed), pieces: Rect[] = [];
  cut(p, { x: 0, y: 0, w: PANEL.w, h: PANEL.h }, random, pieces);

  const accent = new Set<Sheet>();
  const made = pieces.map(r => {
    const s = Math.sqrt(r.w * r.h), small = s < 0.5;
    const c = mainColor(p, r);
    // neighbouring sheets differ like papers from different packs would
    const light = (random() - 0.5) * (small ? 0.08 : 0.13), warm = (random() - 0.5) * (0.02 + 0.06 * luminance(c));
    let color: Rgb = [c[0] + light + warm, c[1] + light, c[2] + light - warm];
    const calm = regionColor(p, { x: r.x - 0.6, y: r.y - 0.6, w: r.w + 1.2, h: r.h + 1.2 }).spread < 0.12;
    const pop = random() < 0.2 && calm && s > 0.45 && s < 1.05;
    // On dark ground a bright accent could not be made up for by its neighbours, so it takes on more of the ground.
    const own = 0.14 + Math.max(0, 0.45 - luminance(c)) * 1.45;
    if (pop) color = ACCENTS[Math.floor(random() * ACCENTS.length)].map((v, k) => v * (1 - own) + c[k] * own) as Rgb;
    const over = small ? 1.16 : 1.11;
    const sheet: Sheet = {
      x: r.x + r.w / 2 + (random() - 0.5) * s * 0.09, y: r.y + r.h / 2 + (random() - 0.5) * s * 0.09,
      w: r.w * over, h: r.h * over, rot: (random() - 0.5) * (small ? 0.26 : 0.14),
      color: color.map(v => clamp(v, 0, 1)) as Rgb, form: 'memo',
      curl: random() < 0.35 ? 0.4 + random() * 0.6 : random() * 0.3, backing: false, seed: random(),
    };
    if (pop) accent.add(sheet);
    return { sheet, order: -s + random() * 0.45 };        // big sheets first, small details end up on top
  });
  let sheets = made.sort((a, b) => a.order - b.order).map(m => m.sheet);

  // Close the gaps: wherever the wall would show through, one more sheet goes underneath.
  const bare = visibleSheets(p, sheets), backing: Sheet[] = [];
  for (const r of pieces) {
    const { x0, x1, y0, y1 } = pixels(p, r); let gap = false;
    for (let y = y0; y < y1 && !gap; y++) for (let x = x0; x < x1; x++) if (bare[y * p.width + x] < 0) { gap = true; break; }
    if (gap) backing.push({
      x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w * 1.12, h: r.h * 1.12, rot: 0, color: mainColor(p, r),
      form: 'memo', curl: 0, backing: true, seed: random(),
    });
  }
  sheets = [...backing, ...sheets];

  // Nudge the colours until the average around every spot matches the painting again.
  // No sheet moves far from its own colour, otherwise a pale accent would turn its neighbours neon.
  const owner = visibleSheets(p, sheets), want = localMean(p, 0.8), before = sheets.map(s => [...s.color]);
  for (let pass = 0; pass < 6; pass++) {
    const have = localMean(mosaic(p, sheets, owner), 0.8);
    const err = new Float32Array(sheets.length * 3), n = new Uint32Array(sheets.length);
    for (let i = 0; i < owner.length; i++) {
      const o = owner[i]; if (o < 0) continue; n[o]++;
      for (let k = 0; k < 3; k++) err[o * 3 + k] += want[i * 3 + k] - have[i * 3 + k];
    }
    sheets.forEach((s, i) => {
      if (!n[i] || accent.has(s)) return;
      const room = 0.03 + 0.05 * luminance(before[i] as Rgb);        // a shift shows more on dark paper
      for (let k = 0; k < 3; k++) s.color[k] = clamp(s.color[k] + err[i * 3 + k] / n[i], Math.max(0, before[i][k] - room), Math.min(1, before[i][k] + room));
    });
  }
  return sheets;
}

function clamp(v: number, lo: number, hi: number) { return v < lo ? lo : v > hi ? hi : v; }

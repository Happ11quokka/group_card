// From the model's rough guess (320 x 320, 0..1 per point: "belongs to the subject") to a die-cut sticker with a
// white paper rim. Pure calculation on arrays, no DOM: runs in the worker and in the unit tests.

export interface Pixels { width: number; height: number; /** RGBA */ data: Uint8ClampedArray }
export interface Mask { width: number; height: number; /** 0..1 */ data: Float32Array }
/** A finished cut-out. `share` = part of the picture that is the subject; `doubt` = it probably went wrong. */
export interface Cut extends Pixels { share: number; doubt: boolean }
export interface Frame { x: number; y: number; w: number; h: number }

/** Side of the picture the model looks at. */
export const SIDE = 320;
/** Longer side of a finished sticker in px, with its rim, and the width of the rim as part of it. */
export const LONGEST = 1024, RIM_PART = 0.025;
/** The white of the paper around a sticker, RIM in wall/pictures.ts. */
const PAPER = [251, 246, 234];

const clamp = (v: number, lo: number, hi: number) => v < lo ? lo : v > hi ? hi : v;
const smooth = (lo: number, hi: number, v: number) => { const t = clamp((v - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };

/** A part of a picture in another size. Averages when it gets smaller, blends when it gets larger. */
export function resample(p: Pixels, f: Frame, W: number, H: number): Pixels {
  const across = weights(f.x, f.w, W, p.width), down = weights(f.y, f.h, H, p.height), rows = new Map<number, Float32Array>(), data = new Uint8ClampedArray(W * H * 4);
  const row = (y: number) => {
    let r = rows.get(y); if (r) return r;
    rows.set(y, r = new Float32Array(W * 4));
    for (let x = 0; x < W; x++) { const { from, w } = across[x]; for (let k = 0; k < w.length; k++) { const s = (y * p.width + from + k) * 4; for (let c = 0; c < 4; c++) r[x * 4 + c] += p.data[s + c] * w[k]; } }
    return r;
  };
  const sum = new Float32Array(W * 4);
  for (let y = 0; y < H; y++) {
    const { from, w } = down[y]; sum.fill(0);
    for (let k = 0; k < w.length; k++) { const r = row(from + k); for (let i = 0; i < sum.length; i++) sum[i] += r[i] * w[k]; }
    data.set(sum, y * W * 4);
    for (const done of rows.keys()) if (done < from) rows.delete(done);
  }
  return { width: W, height: H, data };
}
function weights(start: number, long: number, n: number, most: number) {
  const step = long / n, reach = Math.max(1, step);
  return Array.from({ length: n }, (_, i) => {
    const mid = start + (i + 0.5) * step, from = clamp(Math.floor(mid - reach + 0.5), 0, most - 1), to = clamp(Math.ceil(mid + reach - 0.5), from + 1, most), w: number[] = [];
    for (let s = from; s < to; s++) w.push(Math.max(0, 1 - Math.abs(s + 0.5 - mid) / reach));
    const all = w.reduce((a, b) => a + b, 0) || 1; return { from, w: all === 1 ? w : w.map(v => v / all) };
  });
}

/** What the model wants to see: three planes, brightest point = 1, then the usual mean and spread of its training pictures. */
export function forModel(p: Pixels): Float32Array {
  const n = p.width * p.height, out = new Float32Array(n * 3); let top = 1;
  for (let i = 0; i < n * 4; i++) if (i % 4 < 3 && p.data[i] > top) top = p.data[i];
  [[0.485, 0.229], [0.456, 0.224], [0.406, 0.225]].forEach(([mean, spread], c) => { for (let i = 0; i < n; i++) out[c * n + i] = (p.data[i * 4 + c] / top - mean) / spread; });
  return out;
}

/** The box around the subject, or undefined if the model saw none, or nothing else. */
export function subject(m: Mask): Frame | undefined {
  let x0 = m.width, y0 = m.height, x1 = 0, y1 = 0, n = 0;
  for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (m.data[y * m.width + x] > 0.5) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  const part = n / m.data.length;
  return part < 0.004 || part > 0.985 ? undefined : { x: x0 / m.width, y: y0 / m.height, w: (x1 - x0) / m.width, h: (y1 - y0) / m.height };
}

export function mirror(p: Pixels): Pixels {
  const data = new Uint8ClampedArray(p.data.length), from = new Uint32Array(p.data.buffer, p.data.byteOffset, p.width * p.height), to = new Uint32Array(data.buffer);
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) to[y * p.width + x] = from[(y + 1) * p.width - 1 - x];
  return { width: p.width, height: p.height, data };
}

/** The part `f` (0..1 both ways) of a mask, as large as the mask itself. */
export const part = (m: Mask, f: Frame): Mask => ({ width: m.width, height: m.height, data: stretch(m, m.width, m.height, f) });

/** Blends a mask up (or down) to another size. */
function stretch(m: Mask, W: number, H: number, f: Frame = { x: 0, y: 0, w: 1, h: 1 }): Float32Array {
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = clamp((f.y + (y + 0.5) / H * f.h) * m.height - 0.5, 0, m.height - 1), y0 = Math.floor(v), y1 = Math.min(m.height - 1, y0 + 1), b = v - y0;
    for (let x = 0; x < W; x++) {
      const u = clamp((f.x + (x + 0.5) / W * f.w) * m.width - 0.5, 0, m.width - 1), x0 = Math.floor(u), x1 = Math.min(m.width - 1, x0 + 1), a = u - x0, d = m.data;
      out[y * W + x] = (d[y0 * m.width + x0] * (1 - a) + d[y0 * m.width + x1] * a) * (1 - b) + (d[y1 * m.width + x0] * (1 - a) + d[y1 * m.width + x1] * a) * b;
    }
  }
  return out;
}

/** Mean over a square of 2r + 1 around every point; at the border only what is there counts. */
function mean(v: Float32Array, W: number, H: number, r: number): Float32Array {
  const across = new Float32Array(v.length), out = new Float32Array(v.length);
  const pass = (from: Float32Array, to: Float32Array, n: number, lines: number, step: number, next: number) => {
    for (let l = 0; l < lines; l++) {
      const o = l * next; let sum = 0, count = 0;
      for (let i = 0; i < Math.min(n, r); i++) { sum += from[o + i * step]; count++; }
      for (let i = 0; i < n; i++) {
        if (i + r < n) { sum += from[o + (i + r) * step]; count++; }
        if (i - r - 1 >= 0) { sum -= from[o + (i - r - 1) * step]; count--; }
        to[o + i * step] = sum / count;
      }
    }
  };
  pass(v, across, W, H, 1, W); pass(across, out, H, W, W, 1); return out;
}

/**
 * Pulls the soft border of the rough mask onto the edges that are really in the picture (guided filter with the
 * colours as a guide: around every point the mask is explained as a blend of red, green and blue).
 */
function snapToEdges(p: Pixels, rough: Mask): Float32Array {
  const k = Math.min(1, 512 / Math.max(p.width, p.height)), W = Math.max(1, Math.round(p.width * k)), H = Math.max(1, Math.round(p.height * k)), n = W * H;
  const small = resample(p, { x: 0, y: 0, w: p.width, h: p.height }, W, H).data, m = stretch(rough, W, H), r = Math.max(2, Math.round(Math.max(W, H) / 64)), avg = (v: Float32Array) => mean(v, W, H, r);
  const I = [0, 1, 2].map(c => { const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = small[i * 4 + c] / 255; return v; });
  const times = (a: Float32Array, b: Float32Array) => { const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = a[i] * b[i]; return v; };
  const mI = I.map(avg), mm = avg(m), mIm = I.map(v => avg(times(v, m))), pairs = [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([a, b]) => avg(times(I[a], I[b])));
  const a = [0, 1, 2].map(() => new Float32Array(n)), b = new Float32Array(n), EPS = 4e-4;
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [mI[0][i], mI[1][i], mI[2][i]], rr = pairs[0][i] - x * x + EPS, rg = pairs[1][i] - x * y, rb = pairs[2][i] - x * z, gg = pairs[3][i] - y * y + EPS, gb = pairs[4][i] - y * z, bb = pairs[5][i] - z * z + EPS;
    const cr = mIm[0][i] - x * mm[i], cg = mIm[1][i] - y * mm[i], cb = mIm[2][i] - z * mm[i];
    const A = gg * bb - gb * gb, B = gb * rb - rg * bb, C = rg * gb - gg * rb, D = rr * bb - rb * rb, E = rb * rg - rr * gb, F = rr * gg - rg * rg, det = rr * A + rg * B + rb * C;
    a[0][i] = (A * cr + B * cg + C * cb) / det; a[1][i] = (B * cr + D * cg + E * cb) / det; a[2][i] = (C * cr + E * cg + F * cb) / det;
    b[i] = mm[i] - a[0][i] * x - a[1][i] * y - a[2][i] * z;
  }
  const large = [...a, b].map(v => stretch({ width: W, height: H, data: avg(v) }, p.width, p.height)), out = large[3];
  for (let i = 0; i < out.length; i++) out[i] += (large[0][i] * p.data[i * 4] + large[1][i] * p.data[i * 4 + 1] + large[2][i] * p.data[i * 4 + 2]) / 255;
  return out;
}

/** Numbers every connected area of points for which `is` holds; 0 = does not hold. Also their sizes. */
function areas(n: number, W: number, is: (i: number) => boolean): { of: Int32Array; size: number[] } {
  const of = new Int32Array(n), size = [0], stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (of[s] || !is(s)) continue;
    const id = size.length; let count = 0; of[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!, x = i % W; count++;
      if (x > 0 && !of[i - 1] && is(i - 1)) { of[i - 1] = id; stack.push(i - 1); }
      if (x < W - 1 && !of[i + 1] && is(i + 1)) { of[i + 1] = id; stack.push(i + 1); }
      if (i >= W && !of[i - W] && is(i - W)) { of[i - W] = id; stack.push(i - W); }
      if (i < n - W && !of[i + W] && is(i + W)) { of[i + W] = id; stack.push(i + W); }
    }
    size.push(count);
  }
  return { of, size };
}

/** How far two guesses for the same part agree: 1 = the same subject. */
export function agreement(a: Mask, b: Mask): number {
  let both = 0, any = 0; for (let i = 0; i < a.data.length; i++) { const p = a.data[i] > 0.5, q = b.data[i] > 0.5; if (p && q) both++; if (p || q) any++; } return any ? both / any : 0;
}
/** How much of a guess is neither yes nor no, compared with its subject. */
export function blurred(m: Mask): number { let grey = 0, yes = 0; for (const v of m.data) { if (v > 0.15 && v < 0.85) grey++; if (v > 0.5) yes++; } return grey / Math.max(1, yes); }

/** Drops crumbs beside the subject and closes small holes in it. Returns how large the holes that are left are, compared with the subject. */
export function tidyUp(alpha: Float32Array, W: number): number {
  const n = alpha.length, there = areas(n, W, i => alpha[i] > 0.5), most = Math.max(...there.size);
  for (let i = 0; i < n; i++) if (alpha[i] > 0 && there.of[i] && there.size[there.of[i]] < most * 0.2) alpha[i] = 0;
  const empty = areas(n, W, i => alpha[i] <= 0.5), open = new Set<number>(), H = n / W;
  for (let x = 0; x < W; x++) { open.add(empty.of[x]); open.add(empty.of[(H - 1) * W + x]); }
  for (let y = 0; y < H; y++) { open.add(empty.of[y * W]); open.add(empty.of[y * W + W - 1]); }
  for (let i = 0; i < n; i++) { const e = empty.of[i]; if (e && !open.has(e) && empty.size[e] < most * 0.05) alpha[i] = 1; }
  return empty.size.reduce((s, size, e) => e && !open.has(e) && size >= most * 0.05 ? s + size : s, 0) / Math.max(1, most);
}

/** Distance of every point to the nearest one for which `is` holds (Felzenszwalb and Huttenlocher), at most `far`. */
export function distance(is: (i: number) => boolean, W: number, H: number, far: number): Float32Array {
  const BIG = 1e9, d = new Float32Array(W * H), long = Math.max(W, H), f = new Float64Array(long), v = new Int32Array(long), z = new Float64Array(long + 1);
  for (let i = 0; i < d.length; i++) d[i] = is(i) ? 0 : BIG;
  const line = (o: number, step: number, n: number) => {
    let any = false; for (let i = 0; i < n; i++) { f[i] = d[o + i * step]; any ||= f[i] < BIG; } if (!any) return;
    let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG;
    for (let q = 1; q < n; q++) {
      let s = 0; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1);
      v[++k] = q; z[k] = s; z[k + 1] = BIG;
    }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; d[o + q * step] = (q - v[j]) ** 2 + f[v[j]]; }
  };
  for (let y = 0; y < H; y++) line(y * W, 1, W);
  for (let x = 0; x < W; x++) line(x, W, H);
  for (let i = 0; i < d.length; i++) d[i] = Math.min(far, Math.sqrt(d[i]));
  return d;
}

/**
 * The finished sticker. `p` is the part of the photo with the subject, `rough` the model's guess for the same part;
 * one as large as `p` counts as exact. Undefined: nothing left.
 */
export function dieCut(p: Pixels, rough: Mask): Cut | undefined {
  const exact = rough.width === p.width && rough.height === p.height, alpha = exact ? rough.data.slice() : snapToEdges(p, rough), W0 = p.width, H0 = p.height;
  if (!exact) for (let i = 0; i < alpha.length; i++) alpha[i] = smooth(0.3, 0.75, alpha[i]);
  const torn = tidyUp(alpha, W0); let sum = 0; for (const v of alpha) sum += v;
  const box = subject({ width: W0, height: H0, data: alpha }); if (!box) return undefined;
  // rim and a little air around the subject; where the photo ends the sticker gets its rim as well
  const x0 = Math.round(box.x * W0), y0 = Math.round(box.y * H0), w = Math.round(box.w * W0), h = Math.round(box.h * H0), rim = Math.max(3, Math.round(Math.max(w, h) * RIM_PART / (1 - 2 * RIM_PART))), out = rim + 2;
  const W = w + 2 * out, H = h + 2 * out, a = new Float32Array(W * H), data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[(y + out) * W + x + out] = alpha[(y + y0) * W0 + x + x0];
  // the knife does not follow every notch: go out further than the rim, then come back
  const slack = rim * 1.6, near = distance(i => a[i] > 0.5, W, H, 1e4), pad = Math.ceil(slack) + 1, WW = W + 2 * pad, HH = H + 2 * pad;
  const back = distance(i => { const x = i % WW - pad, y = Math.floor(i / WW) - pad; return x < 0 || y < 0 || x >= W || y >= H ? !within(near, W, H, x, y, rim + slack) : near[y * W + x] > rim + slack; }, WW, HH, slack + 9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, s = a[i], edge = Math.max(clamp(rim + 0.5 - near[i], 0, 1), clamp(back[(y + pad) * WW + x + pad] - slack + 0.5, 0, 1)), all = Math.max(edge, s);
    const from = clamp(y - out + y0, 0, H0 - 1) * W0 + clamp(x - out + x0, 0, W0 - 1);
    for (let c = 0; c < 3; c++) data[i * 4 + c] = p.data[from * 4 + c] * s + PAPER[c] * (1 - s);
    data[i * 4 + 3] = all * 255;
  }
  return { width: W, height: H, data, share: sum / alpha.length, doubt: !exact && torn > 0 };
}
/** Beyond the picture the distance goes on from its border. */
function within(near: Float32Array, W: number, H: number, x: number, y: number, most: number) {
  const cx = clamp(x, 0, W - 1), cy = clamp(y, 0, H - 1); return near[cy * W + cx] + Math.hypot(x - cx, y - cy) <= most;
}

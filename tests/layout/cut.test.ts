import { describe, expect, it } from 'vitest';
import { agreement, blurred, dieCut, distance, forModel, mirror, resample, subject, tidyUp, type Mask, type Pixels } from '../../src/photo/cut';
import { photosOf } from '../../src/photo/photos';

/** A red disc on green, and the rough guess of a model: about right, but coarse and blurred. */
function scene(size = 200, r = 60) {
  const data = new Uint8ClampedArray(size * size * 4), m = 40, rough = new Float32Array(m * m);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set(Math.hypot(x - 100, y - 100) < r ? [200, 40, 30, 255] : [40, 140, 70, 255], (y * size + x) * 4);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) rough[y * m + x] = Math.min(1, Math.max(0, (r - Math.hypot(x * 5 + 2 - 100, y * 5 + 2 - 100)) / 16 + 0.5));
  return { photo: { width: size, height: size, data } as Pixels, rough: { width: m, height: m, data: rough } as Mask };
}
const at = (p: Pixels, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];

describe('cutting out a photo', () => {
  const { photo, rough } = scene(), cut = dieCut(photo, rough)!, mid = Math.round(cut.width / 2);

  it('keeps the subject, puts a white paper rim around it and leaves the rest empty', () => {
    expect(cut.width).toBeGreaterThan(120); expect(cut.width).toBeLessThan(140);
    const [r, g] = at(cut, mid, mid); expect(r).toBeGreaterThan(190); expect(g).toBeLessThan(50);
    expect(at(cut, 0, 0)[3]).toBe(0);
    const rim = at(cut, mid, 3); expect(rim[3]).toBeGreaterThan(200); expect(Math.min(rim[0], rim[1], rim[2])).toBeGreaterThan(220);
  });
  it('follows the edge in the picture, not the blurred guess: no green is left', () => {
    let green = 0; for (let i = 0; i < cut.data.length; i += 4) if (cut.data[i + 3] > 128 && cut.data[i + 1] > cut.data[i] + 30) green++;
    expect(green).toBeLessThan(cut.width * cut.height * 0.002);
  });
  it('says so when there is nothing, or nothing but the subject', () => {
    const flat = (v: number): Mask => ({ width: 40, height: 40, data: new Float32Array(1600).fill(v) });
    expect(subject(flat(0))).toBeUndefined(); expect(subject(flat(1))).toBeUndefined(); expect(dieCut(photo, flat(0))).toBeUndefined();
  });
  it('knows how large the subject is, and has a doubt when a large hole is left in it', () => {
    expect(cut.share).toBeGreaterThan(0.26); expect(cut.share).toBeLessThan(0.31); expect(cut.doubt).toBe(false);          // the disc covers 28 %
    const holed = { ...rough, data: rough.data.map((v, i) => Math.hypot(i % 40 - 20, Math.floor(i / 40) - 20) < 5 ? 0 : v) }, patched = { ...photo, data: photo.data.slice() };
    for (let y = 75; y < 125; y++) for (let x = 75; x < 125; x++) if (Math.hypot(x - 100, y - 100) < 25) patched.data.set([20, 20, 160], (y * 200 + x) * 4);
    expect(dieCut(patched, holed)!.doubt).toBe(true);
  });
  it('compares two looks at the same photo', () => {
    const half = (from: number): Mask => ({ width: 10, height: 1, data: Float32Array.from({ length: 10 }, (_, i) => i >= from && i < from + 5 ? 1 : 0) });
    expect(agreement(half(0), half(0))).toBe(1); expect(agreement(half(0), half(5))).toBe(0); expect(blurred(half(0))).toBe(0);
    expect(blurred({ width: 4, height: 1, data: new Float32Array([1, 0.4, 0.4, 0.4]) })).toBe(3);
  });
  it('drops crumbs and closes small holes', () => {
    const W = 60, a = new Float32Array(W * W); for (let y = 10; y < 50; y++) for (let x = 10; x < 50; x++) a[y * W + x] = 1;
    a[30 * W + 30] = 0; a[2 * W + 2] = 1; tidyUp(a, W); expect(a[30 * W + 30]).toBe(1); expect(a[2 * W + 2]).toBe(0);
  });
});

describe('small helpers for photos', () => {
  it('measures distances like a ruler', () => { const d = distance(i => i === 5 * 11 + 5, 11, 11, 99); expect(d[5 * 11 + 8]).toBeCloseTo(3); expect(d[0]).toBeCloseTo(Math.hypot(5, 5)); });
  it('keeps the mean colour when a photo gets smaller, and mirrors it', () => {
    const p: Pixels = { width: 4, height: 2, data: new Uint8ClampedArray([0, 200, 0, 200, 0, 200, 0, 200].flatMap(v => [v, v, v, 255])) };
    const s = resample(p, { x: 0, y: 0, w: 4, h: 2 }, 2, 1); expect(s.data[0]).toBeGreaterThan(70); expect(s.data[0]).toBeLessThan(130);
    expect(mirror(p).data[0]).toBe(200); expect(forModel(p)).toHaveLength(24);
  });
  it('finds the photos of a line', () => {
    const piece = (kind: string) => ({ kind, x: 0, y: 0, size: 1, rot: 0 });
    expect(photosOf({ photo: 'a', stickers: [piece('tiger'), piece('photo:b'), piece('photo:a')] })).toEqual(['a', 'b']);
  });
});

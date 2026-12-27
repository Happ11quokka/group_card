import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { paintingFromPixels, PANEL, regionColor, type Painting, type Rgb } from '../../src/layout';
import { FORMS, PAPERS, paperOf } from '../../src/line';
import { ENOUGH, Places } from '../../src/placing';

const png = PNG.sync.read(readFileSync(new URL('../../src/data/panel-tiger-grid.png', import.meta.url)));
const tiger = paintingFromPixels(png.data, png.width, png.height), memo = FORMS.memo!;
/** Which paper of the set comes closest to the painting, over the area of a paper: the most frequent answer. */
function closestPaper(p: Painting, at: { x: number; y: number }) {
  const votes = new Map<string, number>(), step = PANEL.w / p.width;
  for (let y = at.y - memo.h / 2; y < at.y + memo.h / 2; y += step) for (let x = at.x - memo.w / 2; x < at.x + memo.w / 2; x += step) {
    const here = regionColor(p, { x, y, w: step / 2, h: step / 2 }).mean;
    const [first] = [...PAPERS].sort((a, b) => gap(a.color, here) - gap(b.color, here));
    if (gap(first.color, here) < 0.35) votes.set(first.key, (votes.get(first.key) ?? 0) + 1);      // the celadon sky is nobody's
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0][0];
}
const gap = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const middle = { x: PANEL.w / 2, y: PANEL.h / 2 };

describe('where a paper belongs', () => {
  for (const paper of PAPERS) {
    const places = new Places(tiger, paper.color, memo);

    it(`${paper.name}: recommends places whose colour is close to the paper`, () => {
      const good = places.recommend(middle);
      expect(good.length).toBeGreaterThan(0);
      for (const p of good) {
        expect(places.fits(p.x, p.y)).toBe(true);
        expect(places.share(p.x, p.y)).toBeGreaterThanOrEqual(ENOUGH - 1e-6);
        // no other paper of the set would have suited better there
        expect(closestPaper(tiger, p)).toBe(paper.key);
      }
    });

    it(`${paper.name}: refuses the empty sky and moves to the closest fitting place`, () => {
      const sky = { x: 1.2, y: 14.9 };
      expect(places.fits(sky.x, sky.y)).toBe(false);
      const to = places.settle(sky.x, sky.y), far = Math.hypot(to.x - sky.x, to.y - sky.y);
      expect(places.fits(to.x, to.y)).toBe(true);
      // nothing closer would have fitted
      for (let a = 0; a < 64; a++) for (let r = 0.1; r < far - 0.13; r += 0.1)
        expect(places.fits(sky.x + r * Math.cos(a / 32 * Math.PI), sky.y + r * Math.sin(a / 32 * Math.PI))).toBe(false);
    });
  }

  it('leaves a paper alone where it already fits', () => {
    const places = new Places(tiger, paperOf('yellow').color, memo), [p] = places.recommend(middle);
    expect(places.settle(p.x + 0.01, p.y)).toEqual({ x: p.x + 0.01, y: p.y });
  });

  it('refuses spots beside the panel and keeps the whole paper on it', () => {
    const places = new Places(tiger, paperOf('yellow').color, memo);
    for (const [x, y] of [[-3, 5], [20, 5], [4, -2], [4, 40]]) {
      expect(places.fits(x, y)).toBe(false);
      const to = places.settle(x, y);
      expect(to.x).toBeGreaterThanOrEqual(memo.w / 2); expect(to.x).toBeLessThanOrEqual(PANEL.w - memo.w / 2);
      expect(to.y).toBeGreaterThanOrEqual(memo.h / 2); expect(to.y).toBeLessThanOrEqual(PANEL.h - memo.h / 2);
    }
  });

  it('does not hide lines that are already up', () => {
    const color = paperOf('yellow').color, taken: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const [p] = new Places(tiger, color, memo, taken).recommend(middle);
      for (const t of taken) {
        const over = Math.max(0, memo.w - Math.abs(p.x - t.x)) * Math.max(0, memo.h - Math.abs(p.y - t.y));
        expect(over / (memo.w * memo.h)).toBeLessThan(0.15);
      }
      taken.push({ ...p, ...memo });
    }
  });

  it('still finds a matching place when a small colour is used up', () => {
    const color = paperOf('blue').color, taken: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = 0; i < 15; i++) {
      const places = new Places(tiger, color, memo, taken), [p] = places.recommend(middle);
      expect(places.share(p.x, p.y)).toBeGreaterThanOrEqual(ENOUGH - 1e-6);
      taken.push({ ...p, ...memo });
    }
  });

  it('offers the closest colour when a painting does not have the one of the paper', () => {
    // left half pale pink, right half dark green: a white paper belongs to the left
    const px = new Uint8Array(90 * 160 * 4).map((_, i) => (i >> 2) % 90 < 45 ? [240, 190, 200, 255][i % 4] : [20, 70, 40, 255][i % 4]);
    const [p] = new Places(paintingFromPixels(px, 90, 160), paperOf('white').color, memo).recommend(middle);
    expect(p.x).toBeLessThan(4.5);
  });
});

it('has more than one place for every colour of the tiger panel', () => {
  for (const paper of PAPERS) expect(new Places(tiger, paper.color, memo).recommend(middle).length, paper.name).toBeGreaterThan(1);
});

it('knows a place for every colour on all six panels', () => {
  for (const key of ['sunrise', 'tiger', 'sheep', 'pouch', 'kite', 'maehwa']) {
    const p = PNG.sync.read(readFileSync(new URL(`../../src/data/panel-${key}-grid.png`, import.meta.url)));
    const painting = paintingFromPixels(p.data, p.width, p.height);
    for (const paper of PAPERS) {
      const places = new Places(painting, paper.color, memo), good = places.recommend(middle);
      expect(good.length, `${key} ${paper.name}`).toBeGreaterThan(0);
      for (const g of good) expect(places.share(g.x, g.y), `${key} ${paper.name}`).toBeGreaterThanOrEqual(ENOUGH - 1e-6);
    }
  }
});

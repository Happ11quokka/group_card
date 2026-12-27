import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { layoutPanel, localMean, mosaic, paintingFromPixels, PANEL, visibleSheets } from '../../src/layout';

const read = (key: string) => {
  const png = PNG.sync.read(readFileSync(new URL(`../../src/data/panel-${key}-grid.png`, import.meta.url)));
  return paintingFromPixels(png.data, png.width, png.height);
};
/** same seeds as in src/data/panels.ts */
const SEEDS = { sunrise: 2116, tiger: 2027, sheep: 2103, pouch: 2107, kite: 2105, maehwa: 2135 };

describe.each(Object.entries(SEEDS))('layout of the %s panel', (key, seed) => {
  const painting = read(key), sheets = layoutPanel(painting, seed);

  it('gives the same sheets for the same painting and seed', () => {
    expect(layoutPanel(painting, seed)).toEqual(sheets);
  });

  it('gives a different wall for another seed', () => {
    expect(layoutPanel(painting, seed + 1)).not.toEqual(sheets);
  });

  it('covers the whole panel', () => {
    const owner = visibleSheets(painting, sheets);
    const bare = owner.filter(o => o < 0).length / owner.length;
    expect(bare).toBeLessThan(0.002);
  });

  it('keeps every sheet on the panel, apart from a small overhang', () => {
    for (const s of sheets) {
      expect(s.x).toBeGreaterThan(0); expect(s.x).toBeLessThan(PANEL.w);
      expect(s.y).toBeGreaterThan(0); expect(s.y).toBeLessThan(PANEL.h);
      expect(Math.max(s.w, s.h)).toBeLessThan(2);
    }
  });

  it('has the average colour of the painting around every spot', () => {
    // 1.6 x 1.6 units is roughly one big sheet and its closest neighbours
    const want = localMean(painting, 0.8), have = localMean(mosaic(painting, sheets), 0.8);
    const off: number[] = [];
    for (let i = 0; i < want.length; i += 3)
      off.push(Math.hypot(want[i] - have[i], want[i + 1] - have[i + 1], want[i + 2] - have[i + 2]) / Math.sqrt(3));
    off.sort((a, b) => a - b);
    expect(off.reduce((a, b) => a + b) / off.length).toBeLessThan(0.02);
    expect(off[Math.floor(off.length * 0.99)]).toBeLessThan(0.06);
    expect(off.at(-1)!).toBeLessThan(0.12);
  });
});

describe('layout of the tiger panel', () => {
  const sheets = layoutPanel(read('tiger'), SEEDS.tiger);

  it('uses small paper for details and big paper for calm areas', () => {
    const area = (x: number, y: number) => {
      const near = sheets.filter(s => !s.backing && Math.hypot(s.x - x, s.y - y) < 1.3);
      return near.reduce((a, s) => a + s.w * s.h, 0) / near.length;
    };
    expect(area(3.4, 10)).toBeLessThan(area(2, 14.8) * 0.8);      // tiger's eyes against the empty sky
  });
});

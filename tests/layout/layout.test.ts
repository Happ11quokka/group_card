import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { layoutPanel, localMean, mosaic, paintingFromPixels, PANEL, visibleSheets } from '../../src/layout';

const png = PNG.sync.read(readFileSync(new URL('../../src/data/panel-tiger-grid.png', import.meta.url)));
const tiger = paintingFromPixels(png.data, png.width, png.height);
const sheets = layoutPanel(tiger, 2027);

describe('layout of a panel', () => {
  it('gives the same sheets for the same painting and seed', () => {
    expect(layoutPanel(tiger, 2027)).toEqual(sheets);
  });

  it('gives a different wall for another seed', () => {
    expect(layoutPanel(tiger, 2028)).not.toEqual(sheets);
  });

  it('covers the whole panel', () => {
    const owner = visibleSheets(tiger, sheets);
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
    const want = localMean(tiger, 0.8), have = localMean(mosaic(tiger, sheets), 0.8);
    const off: number[] = [];
    for (let i = 0; i < want.length; i += 3)
      off.push(Math.hypot(want[i] - have[i], want[i + 1] - have[i + 1], want[i + 2] - have[i + 2]) / Math.sqrt(3));
    off.sort((a, b) => a - b);
    expect(off.reduce((a, b) => a + b) / off.length).toBeLessThan(0.02);
    expect(off[Math.floor(off.length * 0.99)]).toBeLessThan(0.06);
    expect(off.at(-1)!).toBeLessThan(0.12);
  });

  it('uses small paper for details and big paper for calm areas', () => {
    const area = (x: number, y: number) => {
      const near = sheets.filter(s => !s.backing && Math.hypot(s.x - x, s.y - y) < 1.3);
      return near.reduce((a, s) => a + s.w * s.h, 0) / near.length;
    };
    expect(area(3.4, 10)).toBeLessThan(area(2, 14.8) * 0.8);      // tiger's eyes against the empty sky
  });
});

import { describe, expect, it } from 'vitest';
import { FORMS, type LineForm } from '../../src/line';
import { couldBe, DRAWN, drawnSize, keepOn } from '../../src/pieces';
import { around } from '../../src/together/around';

describe('where to stand for reading', () => {
  it('holds the first line, and the close ones that fit in with it', () => {
    expect(around([{ x: 3, y: 4 }], 2, 2)).toEqual({ x: 3, y: 4 });
    expect(around([{ x: 0, y: 0 }, { x: 9, y: 9 }, { x: 1, y: 0 }, { x: 1, y: 2 }], 2, 2)).toEqual({ x: 0.5, y: 1 });
    // nothing fits beside it in a very small window
    expect(around([{ x: 0, y: 0 }, { x: 0.5, y: 0 }], -0.3, 1)).toEqual({ x: 0, y: 0 });
  });
  it('never leaves the first line outside', () => {
    for (let n = 0; n < 200; n++) {
      const all = Array.from({ length: 8 }, (_, i) => ({ x: (n * 37 + i * 53) % 90 / 10, y: (n * 71 + i * 29) % 160 / 10 })), p = around(all, 3, 2);
      expect(Math.abs(p.x - all[0].x)).toBeLessThanOrEqual(1.5); expect(Math.abs(p.y - all[0].y)).toBeLessThanOrEqual(1);
    }
  });
});

describe('what the server takes for a sticker', () => {
  it('is everything the desk can make, and nothing beyond that', () => {
    for (const form of ['memo', 'postcard'] as LineForm[]) for (const { kind } of DRAWN) for (const v of [-9, 0, 0.4, 1, 9]) for (const size of [0, 0.3, 7]) {
      const [w, h] = drawnSize(kind)!, p = keepOn({ kind, x: v, y: 1 - v, size, rot: v * 3 }, form, w / h); expect(couldBe(p, form), JSON.stringify(p)).toBe(true);
    }
    const good = { kind: 'tiger', x: 0.5, y: 0.5, size: 0.3, rot: 0 };
    for (const bad of [{ x: -0.1 }, { y: 1.1 }, { size: 0.05 }, { size: 0.9 }, { rot: 7 }, { x: NaN }, { size: '0.3' }, { rot: null }]) expect(couldBe({ ...good, ...bad } as typeof good, 'memo'), JSON.stringify(bad)).toBe(false);
    expect(couldBe({ ...good, size: 0.55 }, 'memo')).toBe(true); expect(couldBe({ ...good, size: 0.55 }, 'postcard')).toBe(false); expect(Object.keys(FORMS)).toContain('postcard');
  });
});

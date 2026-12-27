import { describe, expect, it } from 'vitest';
import where from '../../src/data/motion.json';

const parts = Object.values(where);
describe('the video with all six pictures', () => {
  it('has a place of its own for every panel, with room between them', () => {
    expect(parts).toHaveLength(6);
    for (const { crop: [x, y, w, h] } of parts) { expect(x).toBeGreaterThan(0); expect(y).toBeGreaterThan(0); expect(x + w).toBeLessThan(1); expect(y + h).toBeLessThan(1); }
    parts.forEach((a, i) => parts.slice(i + 1).forEach(b => {
      const apart = Math.max(Math.abs(a.crop[0] - b.crop[0]) - a.crop[2], Math.abs(a.crop[1] - b.crop[1]) - a.crop[3]);
      expect(apart).toBeGreaterThan(0.005);
    }));
  });
  it('lets the movement wander: one after the other, never more than half of them within their time', () => {
    const starts = parts.map(p => p.from); expect(starts).toEqual([...starts].sort((a, b) => a - b)); expect(new Set(starts).size).toBe(6);
    // every part begins and ends with a second of rest
    for (let t = 0; t < Math.max(...parts.map(p => p.to)); t += 0.1) expect(parts.filter(p => t > p.from + 1 && t < p.to - 1).length).toBeLessThanOrEqual(3);
  });
});

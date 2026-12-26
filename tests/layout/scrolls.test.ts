import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { refuse } from '../../src/gate';
import { newDraft } from '../../src/line';
import { PANEL } from '../../src/layout';
import { arrange, BORDER, project, scrollPlace } from '../../src/screen';
import { rollRadius, Swing, Unroll } from '../../src/scrolls/unroll';

const FRAME = 1 / 60;
const settle = (u: Unroll) => { let n = 0; while (u.tick(FRAME) && n < 1000) n++; return n * FRAME; };

describe('unrolling', () => {
  const fresh = () => { const u = new Unroll(20, 900); u.stops = [120, 260, 400, 560, 700]; return u; };

  it('goes with the hand and gives less and less beyond its ends', () => {
    const u = fresh(); u.hold(); u.pull(200);
    expect(u.out).toBe(220);
    u.pull(780); const a = u.out; u.pull(300); const b = u.out;
    expect(a).toBeGreaterThan(900); expect(b).toBeGreaterThan(a); expect(b).toBeLessThan(950);
    u.letGo(); settle(u); expect(u.out).toBe(900);
  });

  it('runs on after a quick pull, slows down smoothly and stops where no line is cut', () => {
    const u = fresh(); u.hold(); u.pull(150); u.letGo(900);
    const way: number[] = [u.out]; let n = 0;
    while (u.tick(FRAME) && n++ < 1000) way.push(u.out);
    expect(u.stops).toContain(u.out); expect(u.out).toBeGreaterThan(300);
    const steps = way.slice(1).map((v, i) => v - way[i]);
    // never backwards, never a jump, and at rest within two seconds
    for (const s of steps) { expect(s).toBeGreaterThan(-0.3); expect(s).toBeLessThan(900 * FRAME * 1.2); }
    expect(steps.at(-2)!).toBeLessThan(1); expect(n * FRAME).toBeLessThan(2);
  });

  it('comes to rest at the same place on a slow and on a fast screen', () => {
    const [a, b] = [1 / 20, 1 / 120].map(dt => { const u = fresh(); u.hold(); u.pull(100); u.letGo(1300); let n = 0; while (u.tick(dt) && n++ < 2000); return u.out; });
    expect(a).toBe(b);
  });

  it('gets thinner while it opens, down to the bare rod', () => {
    const r = [900, 600, 300, 0].map(left => rollRadius(left, 900, 3, 8));
    expect(r[0]).toBe(8); expect(r[3]).toBe(3); expect(r).toEqual([...r].sort((x, y) => y - x));
  });

  it('swings out', () => { const s = new Swing(); s.push(20); let n = 0; while (s.tick(FRAME) && n++ < 1000); expect(s.angle).toBe(0); expect(n * FRAME).toBeLessThan(4); });
});

describe('places', () => {
  it.each([[1440, 900], [390, 844]])('the scrolls make way for the screen when it unfolds (%i x %i)', (w, h) => {
    const a = arrange(6, w < h), view = { x: a.wall.w / 2, y: a.wall.h / 2, h: 60 }, k = h / view.h;
    a.scrolls.forEach((free, i) => {
      // folded: exactly in the free places the whole view was made for
      expect((scrollPlace(a, i, view, 1, w, h).x - w / 2) / k + a.wall.w / 2).toBeCloseTo(free.x, 5);
      // flat: still beside or under every panel
      const s = scrollPlace(a, i, view, 0, w, h);
      a.panels.forEach((_, p) => {
        const at = (x: number, y: number) => project(a, p, { x, y }, view, 0, w, h), lo = at(-BORDER, PANEL.h + BORDER), hi = at(PANEL.w + BORDER, -BORDER);
        expect(s.x + s.w < lo.x || s.x > hi.x || s.y > hi.y || s.y + s.h < lo.y).toBe(true);
      });
    });
  });
});

describe('threads', () => {
  const rows = readFileSync(new URL('../../src/data/scrolls.txt', import.meta.url), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('|'));
  it('every scroll has a thread that ends with a wish and fits its paper', () => {
    expect([...new Set(rows.map(r => r[1]))]).toEqual(['하늘', '땅', '물', '불']);
    for (const t of ['하늘', '땅', '물', '불']) { const own = rows.filter(r => r[1] === t); expect(own.length).toBeGreaterThanOrEqual(8); expect(own.at(-1)![0]).toBe('바'); }
    for (const [mind, , text] of rows) expect(refuse({ ...newDraft(), form: 'scroll', mind: ({ 불: '불편', 제: '제안', 바: '바람' } as const)[mind as '불'], text }), text).toBeUndefined();
  });
  it('takes up to 60 letters, a note still 40', () => {
    const draft = { ...newDraft(), mind: '제안' as const, text: '가'.repeat(61) };
    expect(refuse({ ...draft, form: 'scroll' })).toMatchObject({ field: 'text', from: 60 });
    expect(refuse({ ...draft, form: 'scroll', text: '가'.repeat(60) })).toBeUndefined();
    expect(refuse({ ...draft, text: '가'.repeat(41) })).toMatchObject({ from: 40 });
  });
});

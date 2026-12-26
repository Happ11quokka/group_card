import { describe, expect, it } from 'vitest';
import { Camera } from '../../src/camera';
import { arrange, nearestPanel, outline, panelAt, pose, PITCH } from '../../src/screen';

const SCREENS = [['wide screen', 1440, 900], ['phone', 390, 844], ['tablet, upright', 820, 1180], ['phone on its side', 844, 390]] as const;

describe.each(SCREENS)('folding screen on a %s', (_, width, height) => {
  const screen = arrange(6, width < height);
  const camera = () => new Camera(screen, { x: screen.panels[1].x + 5, y: screen.panels[1].y + 9 }, width, height);

  it('hangs all panels in one row, or in two rows of three when upright', () => {
    const rows = new Set(screen.panels.map(p => p.y));
    expect(rows.size).toBe(width < height ? 2 : 1);
    expect(screen.panels.map((p, i) => nearestPanel(screen, { x: p.x + 1, y: p.y + 1 }) === i)).not.toContain(false);
  });

  it('shows every panel completely from furthest away, and finds the panel under a finger', () => {
    const c = camera(); c.flyTo(c.wholeView(), 0);
    expect(c.wide).toBe(1); expect(c.fold).toBe(1);
    screen.panels.forEach((_, i) => {
      const corners = outline(screen, i, c.view, 1, width, height);
      for (const p of corners) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(width); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(height); }
      const middle = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 };
      expect(panelAt(screen, middle, c.view, 1, width, height)).toBe(i);
    });
    expect(panelAt(screen, { x: 1, y: 1 }, c.view, 1, width, height)).toBeUndefined();
  });

  it('is flat in front of one panel and shows it completely', () => {
    const c = camera();
    screen.panels.forEach((_, i) => {
      c.flyTo(c.panelView(i), 0);
      expect(c.fold).toBe(0); expect(c.far).toBeCloseTo(1); expect(c.panel).toBe(i);
      const [a, , b] = outline(screen, i, c.view, 0, width, height);
      expect(a.x).toBeGreaterThan(0); expect(a.y).toBeGreaterThan(0); expect(b.x).toBeLessThan(width); expect(b.y).toBeLessThan(height);
      expect((a.x + b.x) / 2).toBeCloseTo(width / 2);
    });
  });

  it('keeps folded panels joined at their hinges', () => {
    for (let i = 0; i + 1 < screen.columns; i++) {
      const a = pose(screen, i, 1), b = pose(screen, i + 1, 1), half = PITCH / 2;
      expect(a.x + half * Math.cos(a.turn)).toBeCloseTo(b.x - half * Math.cos(b.turn));
      expect(-half * Math.sin(a.turn)).toBeCloseTo(half * Math.sin(b.turn));
    }
  });

  it('leaves free places for four hanging scrolls', () => {
    const c = camera(); c.flyTo(c.wholeView(), 0);
    expect(screen.scrolls).toHaveLength(4);
    for (const s of screen.scrolls) {
      expect(s.x).toBeGreaterThanOrEqual(screen.whole.x); expect(s.x + s.w).toBeLessThanOrEqual(screen.whole.x + screen.whole.w);
      expect(s.y).toBeGreaterThanOrEqual(screen.whole.y); expect(s.y + s.h).toBeLessThanOrEqual(screen.whole.y + screen.whole.h);
      const x = width / 2 + (s.x + s.w / 2 - c.view.x) * c.pxPerUnit, y = height / 2 - (s.y + s.h / 2 - c.view.y) * c.pxPerUnit;
      expect(panelAt(screen, { x, y }, c.view, 1, width, height)).toBeUndefined();
    }
  });

  it('zooms without a jump all the way from the notes to the whole screen and back', () => {
    const c = camera();
    for (const factor of [1.04, 1 / 1.04]) for (let i = 0; i < 90; i++) {
      const { x, y, h } = c.view; c.zoomBy(factor);
      expect(Math.hypot(c.view.x - x, c.view.y - y) / h).toBeLessThan(0.16);
    }
  });
});

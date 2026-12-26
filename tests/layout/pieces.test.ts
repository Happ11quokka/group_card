import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { PANELS } from '../../src/data/panels';
import { SAMPLES } from '../../src/data/samples';
import { refuse } from '../../src/gate';
import { layoutPanel, paintingFromPixels } from '../../src/layout';
import { formOf, newDraft, PAPERS } from '../../src/line';
import { DRAWN, drawnSize, freePlace, halfBox, keepOn, moveOver, tall, usualSize, type Box } from '../../src/pieces';
import { Places } from '../../src/placing';
import { chooseStickers, setAside } from '../../src/wall/sticking';
import { findRooms, isCovered } from '../../src/wall/writing';

const paintingOf = (key: string) => { const p = PNG.sync.read(readFileSync(new URL(`../../src/data/panel-${key}-grid.png`, import.meta.url))); return paintingFromPixels(p.data, p.width, p.height); };
const piece = { kind: 'tiger', x: 0.5, y: 0.5, size: 0.3, rot: 0 };

describe('pieces on a paper', () => {
  it('has 24 different drawn stickers, each with a picture', () => {
    expect(new Set(DRAWN.map(d => d.kind)).size).toBe(24); expect(DRAWN.every(d => drawnSize(d.kind))).toBe(true);
  });
  it('never loses a piece over the edge and keeps its size within reason', () => {
    for (const form of ['memo', 'postcard'] as const) {
      const far = keepOn({ ...piece, x: 9, y: -9, size: 50 }, form, 1), half = halfBox(far.size, 0, 1);
      expect(far.x).toBeLessThanOrEqual(1); expect(far.y).toBeGreaterThanOrEqual(0); expect(far.x + half.w).toBeLessThanOrEqual(1.2);
      expect(far.size * formOf(form).w).toBeLessThan(0.7); expect(keepOn({ ...piece, size: 0 }, form, 1).size * formOf(form).w).toBeGreaterThan(0.15);
    }
  });
  it('looks as large on a postcard as on a memo', () => {
    const [p] = moveOver([piece], 'memo', 'postcard', () => 1); expect(p.size * formOf('postcard').w).toBeCloseTo(piece.size * formOf('memo').w);
  });
  it('finds a place beside the words', () => {
    const words: Box = { x: 0.1, y: 0.2, w: 0.8, h: 0.45 }, size = usualSize('memo'), p = freePlace([words], 'memo', size, 1);
    expect(p.y * tall('memo') - size / 2).toBeGreaterThanOrEqual(words.y + words.h - 0.03);
  });
  it('lets 120 letters on a postcard pass and not one more', () => {
    const card = { ...newDraft(), mind: '바람' as const, form: 'postcard' as const, text: '가'.repeat(120) };
    expect(refuse(card)).toBeUndefined(); expect(refuse({ ...card, text: card.text + '가' })?.message).toContain('120자');
  });
});

describe.each(PANELS.map(p => [p.key, p] as const))('panel %s', (key, info) => {
  const painting = paintingOf(key), sheets = layoutPanel(painting, info.seed);
  it('has places for a postcard of every colour', () => {
    for (const { color } of PAPERS) expect(new Places(painting, color, formOf('postcard')).recommend({ x: 4.5, y: 8 }).length).toBeGreaterThan(0);
  });
  it('sticks stickers beside the words, never below another paper, and always the same ones', () => {
    const { rooms, spots } = setAside(sheets, findRooms(sheets), info.seed), choose = () => chooseStickers(sheets, spots, [], l => SAMPLES[l].mind, info.seed);
    expect(spots.length).toBeGreaterThan(40); expect(choose()).toEqual(choose());
    for (const s of spots) {
      const r = rooms[s.sheet]!; expect(isCovered(sheets, s.sheet, s.x, s.y)).toBe(false);
      expect(Math.abs(s.x - r.x) >= (s.size + r.w) / 2 - 0.001 || Math.abs(s.y - r.y) >= (s.size + r.h) / 2 - 0.001).toBe(true);
    }
  });
});

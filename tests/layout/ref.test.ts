import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { parseSamples } from '../../src/data/samples';
import { layoutPanel, paintingFromPixels } from '../../src/layout';
import { closest, exampleRef, readExample, wordsKey } from '../../src/ref';
import { StampStore } from '../../src/store';
import { PRINT_SHAPE, printPlace } from '../../src/wall/prints';
import { findRooms, isCovered, shareLines } from '../../src/wall/writing';

const read = (key: string) => { const p = PNG.sync.read(readFileSync(new URL(`../../src/data/panel-${key}-grid.png`, import.meta.url))); return paintingFromPixels(p.data, p.width, p.height); };
const texts = parseSamples(readFileSync(new URL('../../src/data/samples.txt', import.meta.url), 'utf8')).map(s => s.text), painting = read('tiger');
/** the tiger's papers as they would hang with this seed */
const hang = (seed: number) => {
  const sheets = layoutPanel(painting, seed), rooms = findRooms(sheets);
  const written = shareLines(sheets, rooms, texts.map(t => [{ w: Math.min(9, t.length * 0.45), h: 2 }]), seed);
  return { sheets, written, papers: written.map(w => ({ text: texts[w.line], x: sheets[w.sheet].x, y: sheets[w.sheet].y })) };
};

describe('pointing at a line', () => {
  const now = hang(2027);
  it('has a different key for every example, which small corrections do not change', () => {
    expect(new Set(texts.map(wordsKey)).size).toBe(texts.length);
    expect(wordsKey('힘내세요, 우리!')).toBe(wordsKey('힘내세요 우리')); expect(wordsKey('힘내세요')).not.toBe(wordsKey('힘내셔요'));
  });
  it('finds exactly the paper that was meant, also among papers with the same words', () => {
    now.papers.forEach((p, i) => expect(closest(exampleRef('tiger', p.text, p), now.papers)).toBe(i));
  });
  it('finds the same words near by when the sheets have been laid out anew', () => {
    const later = hang(99), found = now.papers.map(p => closest(exampleRef('tiger', p.text, p), later.papers));
    found.forEach((f, i) => { if (f !== undefined) expect(later.papers[f].text).toBe(now.papers[i].text); });
    expect(found.filter(f => f !== undefined).length / found.length).toBeGreaterThan(0.95);
  });
  it('can tell examples from own lines', () => {
    expect(readExample('mabc123-x1y2z3')).toBeUndefined(); expect(closest('mabc123-x1y2z3', now.papers)).toBeUndefined();
    expect(readExample(exampleRef('kite', texts[0], { x: 1.234, y: 5 }))).toEqual({ words: wordsKey(texts[0]), panel: 'kite', x: 1.23, y: 5 });
  });
  it('puts prints on their own sheet, where no other paper hides them', () => {
    let hidden = 0;
    for (const w of now.written) {
      const s = now.sheets[w.sheet], p = printPlace(now.sheets, { ...w, words: { w: w.room.w * 0.8, h: w.room.h * 0.8 }, paper: 0, hand: 0 });
      const dx = p.x - s.x, dy = p.y - s.y, x = dx * Math.cos(s.rot) + dy * Math.sin(s.rot), y = dy * Math.cos(s.rot) - dx * Math.sin(s.rot);
      expect(Math.abs(x)).toBeLessThan(s.w / 2 - p.w * 0.3); expect(Math.abs(y)).toBeLessThan(s.h / 2 - p.w * PRINT_SHAPE * 0.3);
      if (isCovered(now.sheets, w.sheet, x, y)) hidden++;
    }
    expect(hidden / now.written.length).toBeLessThan(0.01);
  });
});

describe('keeping stamps in the browser', () => {
  it('gives them back after a reload, once each, and takes them back', () => {
    const m = new Map<string, string>(), s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
    const a = new StampStore(s); a.add('one'); a.add('one'); a.add('two');
    expect(new StampStore(s).stamps.map(x => x.to)).toEqual(['one', 'two']);
    a.remove(['one']); expect(new StampStore(s).stamps.map(x => x.to)).toEqual(['two']);
  });
});

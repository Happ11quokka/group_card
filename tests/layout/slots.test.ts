import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import SHEETS from '../../src/data/sheets.json';
import SLOTS from '../../src/data/slots.json';
import { layoutPanel, paintingFromPixels } from '../../src/layout';
import { letters } from '../../src/line';
import { CELL, findSlots, pack, READABLE, unpack, type Packed } from '../../src/slots';
import { fill, onSheet } from '../../src/wall/fill';
import { findRooms } from '../../src/wall/writing';

/** in the order and with the seeds of src/data/panels.ts */
const PANELS: [string, number][] = [['sunrise', 2116], ['tiger', 2027], ['sheep', 2103], ['pouch', 2107], ['kite', 2105], ['maehwa', 2135]];
const file = (name: string) => readFileSync(new URL(`../../src/data/${name}`, import.meta.url));
const sheets = (SHEETS as Packed[][]).map(all => all.map(unpack)), rooms = sheets.map(findRooms);

describe('the places of the public wall', () => {
  // Every line that somebody has written keeps the number of its place. When one of these two fails, a change to the paintings, the layout or
  // the choice of places would move lines that are already there: take the change back. Do not make the files or the sums anew.
  it('are the ones the lines were given', () => {
    const sum = (name: string) => createHash('sha256').update(file(name)).digest('hex');
    expect({ sheets: sum('sheets.json'), slots: sum('slots.json') }).toEqual({ sheets: '07972684365695ec8762c9ecaedc1eb20aeff79223b41053e4e9735c95e8c780', slots: '6bf8243d18611a519cfcc6ef12871a0b050963cd7b0d5c591c2685d48daa5210' });
  });
  it('still come out of the paintings and the layout', () => {
    const now = PANELS.map(([key, seed]) => { const png = PNG.sync.read(file(`panel-${key}-grid.png`)); return layoutPanel(paintingFromPixels(png.data, png.width, png.height), seed).map(pack); });
    now.forEach((all, i) => expect(all, PANELS[i][0]).toEqual(SHEETS[i])); expect(findSlots(sheets)).toEqual(SLOTS);
  });

  it('are sheets of their own', () => { expect(new Set(SLOTS.map(String)).size).toBe(SLOTS.length); expect(SLOTS.length).toBeGreaterThan(700); });

  it('all have room for 40 letters that can be read, with and without spaces', () => {
    const pen = { width: (s: string) => letters(s).length * CELL.w, leading: CELL.h, rim: { w: 0.1, h: 0.14 } };
    for (const text of ['가'.repeat(40), '가나다 라마바사 아자 '.repeat(4).slice(0, 40), `가 ${'나'.repeat(38)}`]) for (const [panel, sheet] of SLOTS) {
      const room = rooms[panel][sheet]!, { rows, size } = fill(text, room, pen), where = `${text} on ${panel}, ${sheet}`;
      expect(size, where).toBeGreaterThanOrEqual(READABLE); expect(rows.join('').replaceAll(' ', ''), where).toBe(text.replaceAll(' ', ''));
      expect(Math.max(...rows.map(pen.width)) * size, where).toBeLessThanOrEqual(room.w + 1e-9); expect(rows.length * pen.leading * size, where).toBeLessThanOrEqual(room.h + 1e-9);
    }
  });

  it('fill all six pictures to the same part, whenever one stops', () => {
    const all = PANELS.map((_, p) => SLOTS.filter(s => s[0] === p).length); expect(new Set(SLOTS.slice(0, 6).map(s => s[0])).size).toBe(6);
    for (let n = 1; n <= SLOTS.length; n++) { const now = SLOTS.slice(0, n); all.forEach((of, p) => expect(Math.abs(now.filter(s => s[0] === p).length - of * n / SLOTS.length), `${n} lines, picture ${p}`).toBeLessThan(1.5)); }
  });
});

it('a long text shows how it begins, whole words stay together where they can', () => {
  expect(onSheet('짧은 한 줄')).toBe('짧은 한 줄'); expect(letters(onSheet('가'.repeat(120)))).toHaveLength(40); expect(onSheet('가'.repeat(120))).toMatch(/가…$/);
  const pen = { width: (s: string) => letters(s).length * 0.8, leading: 1, rim: { w: 0, h: 0 } }, { rows } = fill('같은 서류를 창구마다 또 내요', { x: 0, y: 0, w: 1, h: 1 }, pen);
  expect(rows.join(' ')).toBe('같은 서류를 창구마다 또 내요'); expect(rows.length).toBeGreaterThan(1);
});

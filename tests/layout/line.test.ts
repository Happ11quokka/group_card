import { describe, expect, it } from 'vitest';
import { refuse } from '../../src/gate';
import { letters, newDraft, tidy, type Line } from '../../src/line';
import { LineStore } from '../../src/store';

const line = (id: string): Line => ({ ...newDraft(), id, mind: '바람', text: `글 ${id}`, spot: { panel: 'tiger', x: 1, y: 2, rot: 0.1 }, at: 1 });
const shelf = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('before a line goes up', () => {
  const good = { ...newDraft(), mind: '제안' as const, text: '가'.repeat(40) };
  it('lets a complete line pass', () => expect(refuse(good)).toBeUndefined());
  it('asks for a mood and for words', () => {
    expect(refuse({ ...good, mind: undefined })?.field).toBe('mind');
    expect(refuse({ ...good, text: ' \n ' })?.field).toBe('text');
  });
  it('says how many letters are too many and where', () => {
    const no = refuse({ ...good, text: '가'.repeat(43) })!;
    expect(no.message).toContain('3자'); expect([no.from, no.to]).toEqual([40, 43]);
  });
  it('counts an emoji as one letter', () => expect(letters('새해👨‍👩‍👧')).toHaveLength(3));
  it('makes one line out of pasted text', () => expect(tidy('  한\n줄\u200b  이에요 ')).toBe('한 줄 이에요'));
});

describe('keeping lines in the browser', () => {
  it('gives them back exactly after a reload', () => {
    const s = shelf(), a = new LineStore(s);
    expect(a.add(line('a'))).toBe(true); a.add(line('b')); a.remove('a');
    expect(new LineStore(s).lines).toEqual([line('b')]);
  });
  it('does not lose the lines of another tab', () => {
    const s = shelf(), one = new LineStore(s), two = new LineStore(s);
    one.add(line('a')); two.add(line('b'));
    expect(new LineStore(s).lines.map(l => l.id)).toEqual(['a', 'b']);
  });
  it('survives damaged data and a browser that keeps nothing', () => {
    const s = shelf(); s.setItem('saehae-hanjul:lines', '{"lines":[{"id":3},null'); expect(new LineStore(s).lines).toEqual([]);
    const none = new LineStore({ getItem: () => null, setItem: () => { throw new Error('full'); } });
    expect(none.add(line('a'))).toBe(false); expect(none.lines).toHaveLength(1);
  });
});

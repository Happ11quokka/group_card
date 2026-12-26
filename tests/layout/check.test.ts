import { describe, expect, it } from 'vitest';
import { tidy } from '../../src/line';
import { left, wrongWith } from '../../src/shared/check';

describe('what the words of a line have to be like', () => {
  it('lets an ordinary line through, up to the last letter', () => {
    expect(wrongWith('번호표 47번, 5시 10분까지 기다렸어요', 'memo')).toBeUndefined(); expect(wrongWith('가'.repeat(40), 'memo')).toBeUndefined(); expect(wrongWith('가'.repeat(120), 'postcard')).toBeUndefined();
    expect(left(`  ${'가'.repeat(38)}  👨‍👩‍👧 `, 'memo')).toBe(0);
  });
  it('says what is too much, and where', () => {
    const text = `${'가'.repeat(40)}나다`; expect(wrongWith(text, 'memo')).toEqual({ as: 'long', message: '2자만 줄여 주세요. 40자까지 적을 수 있어요.', marks: [{ from: 40, to: 42 }] });
  });
  it('finds nothing to read in blanks and invisible letters', () => { for (const text of ['', ' \n\t', '\u200b\u200d', '\u3164', '\u202e', '\u0000', '\u0301']) expect(wrongWith(text, 'memo')?.as, JSON.stringify(text)).toBe('empty'); });
  it('sees through what is taken out before the line is kept', () => {
    for (const text of ['연락은 010\u0000-1234\u0000-5678', '연락은 0\u000110-12\u000134-5678', '010\u202e-1234-5678']) { const no = wrongWith(text, 'memo'); expect(no?.as, JSON.stringify(text)).toBe('unsafe'); expect(no?.message).toContain('전화번호'); expect(no?.marks.length).toBeGreaterThan(0); }
  });
});

it('leaves nothing in a line that hides, turns it around or piles up over it', () => {
  expect(tidy('가\u202e나\u0000다\u2066라\u3164')).toBe('가나다라'); expect(tidy(`a${'\u0301'.repeat(200)}b`).length).toBeLessThan(7); expect(tidy('한'.normalize('NFD'))).toBe('한'); expect(tidy('👨‍👩‍👧 é')).toBe('👨‍👩‍👧 é');
});

// Text as the checks read it: full-width and circled digits, half-width and split Hangul, capitals and
// invisible characters are all brought to one plain form. Every unit remembers which part of the original
// text it came from, so that a finding can be marked on the paper exactly where the visitor typed it.
import { letters } from '../line';

export interface Folded { text: string; from: number[]; to: number[] }

const LEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', TAIL = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const code = (c: string) => c.charCodeAt(0);
const jamo = (c: string) => c >= 'ㄱ' && c <= 'ㅣ', consonant = (c: string) => c >= 'ㄱ' && c <= 'ㅎ', vowel = (c: string) => c >= 'ㅏ' && c <= 'ㅣ';

function plain(letter: string): string {
  if (letter.length === 1 && jamo(letter)) return letter;
  return letter.normalize('NFKC').toLowerCase()
    .replace(/[\p{Cf}\p{M}\u115f\u1160]/gu, '').replace(/\s/g, ' ')
    // NFKC turns single jamo into their conjoining twins; bring them back to the ones people type
    .replace(/[\u1100-\u1112]/g, c => LEAD[code(c) - 0x1100]).replace(/[\u1161-\u1175]/g, c => String.fromCharCode(code(c) - 0x1161 + 0x314f))
    .replace(/[\u11a8-\u11c2]/g, c => TAIL[code(c) - 0x11a8])
    // circled digits that NFKC leaves alone: ❶ ➀ ➊ ⓵ ⓿
    .replace(/[\u2776-\u277e\u2780-\u2788\u278a-\u2792]/g, c => String((code(c) - 0x2776) % 10 + 1)).replace(/[\u24f5-\u24fd]/g, c => String(code(c) - 0x24f4)).replace(/\u24ff/g, '0');
}

export function fold(source: string): Folded {
  const out: Folded = { text: '', from: [], to: [] }; let at = 0;
  for (const letter of letters(source)) {
    for (const c of plain(letter).split('')) { out.text += c; out.from.push(at); out.to.push(at + letter.length); }
    at += letter.length;
  }
  return out;
}

/** Puts split letters back together: ㅅㅣㅂㅏㄹ, ㅅ ㅣ ㅂ ㅏ ㄹ and 시바ㄹ all become 시발. */
export function join(f: Folded): Folded {
  // only letters count between two single jamo, except in a list such as ㄱ, ㄴ, ㄷ
  const keep = [...f.text.split('').keys()].filter(i => {
    if (/[가-힣ㄱ-ㅣ]/.test(f.text[i])) return true;
    let a = i, b = i; while (a >= 0 && !/[가-힣ㄱ-ㅣ]/.test(f.text[a])) a--; while (b < f.text.length && !/[가-힣ㄱ-ㅣ]/.test(f.text[b])) b++;
    return b - a > 4 || f.text.slice(a + 1, b).includes(',') || !(jamo(f.text[a] ?? '') && jamo(f.text[b] ?? ''));
  });
  const s = keep.map(i => f.text[i]), out: Folded = { text: '', from: [], to: [] };
  for (let i = 0; i < s.length;) {
    const start = i; let c = s[i++];
    if (consonant(c) && LEAD.includes(c) && vowel(s[i] ?? '')) c = String.fromCharCode(0xac00 + (LEAD.indexOf(c) * 21 + code(s[i++]) - 0x314f) * 28);
    const open = c >= '가' && c <= '힣' && (code(c) - 0xac00) % 28 === 0, tail = TAIL.indexOf(s[i] ?? ' ');
    if (open && tail >= 0 && !vowel(s[i + 1] ?? '')) { c = String.fromCharCode(code(c) + tail + 1); i++; }
    out.text += c; out.from.push(f.from[keep[start]]); out.to.push(f.to[keep[i - 1]]);
  }
  return out;
}

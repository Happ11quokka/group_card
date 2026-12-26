// Text as the checks read it: full-width and circled digits, half-width and split Hangul, capitals and
// invisible characters are all brought to one plain form. Every unit remembers which part of the original
// text it came from, so that a finding can be marked on the paper exactly where the visitor typed it.
import { letters } from '../line';

export interface Folded { text: string; from: number[]; to: number[] }

const LEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', TAIL = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const code = (c: string) => c.charCodeAt(0);
const hangul = (c: string) => /[가-힣ㄱ-ㅣ]/.test(c), jamo = (c: string) => c >= 'ㄱ' && c <= 'ㅣ', consonant = (c: string) => c >= 'ㄱ' && c <= 'ㅎ', vowel = (c: string) => c >= 'ㅏ' && c <= 'ㅣ';

/** The digits of every script stand in tens, from 0 to 9 (some tens right behind each other), so the way back to where they begin tells the value. */
function valueOf(digit: string): string { const own = digit.codePointAt(0)!; let n = own; while (/\p{Nd}/u.test(String.fromCodePoint(n - 1))) n--; return String((own - n) % 10); }
/** Small Cyrillic and Greek letters that nobody can tell from Latin ones. */
const TWINS = new Map('аa вb сc ԁd еe һh іi јj кk ӏl мm ոn оo рp ԛq ѕs тt уy ԝw хx нh αa βb εe ιi κk νv οo ρp τt υu χx γy ωw'.split(' ').map(([strange, latin]) => [strange, latin]));

function plain(letter: string): string {
  if (letter.length === 1 && jamo(letter)) return letter;
  return letter.normalize('NFKC').toLowerCase()
    .replace(/[\p{Cf}\p{M}\u115f\u1160]/gu, '').replace(/\s/g, ' ')
    // NFKC turns single jamo into their conjoining twins; bring them back to the ones people type
    .replace(/[\u1100-\u1112]/g, c => LEAD[code(c) - 0x1100]).replace(/[\u1161-\u1175]/g, c => String.fromCharCode(code(c) - 0x1161 + 0x314f))
    .replace(/[\u11a8-\u11c2]/g, c => TAIL[code(c) - 0x11a8])
    // circled digits that NFKC leaves alone: ❶ ➀ ➊ ⓵ ⓿
    .replace(/[\u2776-\u277e\u2780-\u2788\u278a-\u2792]/g, c => String((code(c) - 0x2776) % 10 + 1)).replace(/[\u24f5-\u24fd]/g, c => String(code(c) - 0x24f4)).replace(/\u24ff/g, '0')
    // ٠١٠ and ०१० are digits as well, and аbс may be written with Cyrillic letters
    .replace(/(?![0-9])\p{Nd}/gu, valueOf).replace(/[\u0370-\u058f]/g, c => TWINS.get(c) ?? c);
}

/**
 * `without`: parts that are left out, `instead` stands in the place of each. `apart`: a blank between a digit of another script and one of ours that
 * it touches, as at 5678٩ where nothing else shows that the last one is an arm.
 */
export function fold(source: string, { without = [], instead = ' ', apart = false }: { without?: { from: number; to: number }[]; instead?: string; apart?: boolean } = {}): Folded {
  const out: Folded = { text: '', from: [], to: [] }; let at = 0, next = 0, before: 'own' | 'strange' | undefined; const put = (c: string, from: number, to: number) => { out.text += c; out.from.push(from); out.to.push(to); };
  for (const letter of letters(source)) {
    const end = at + letter.length; while (next < without.length && without[next].to <= at) next++;
    const gap = without[next]; if (gap && gap.from < end) { if (out.from.at(-1) !== gap.from) put(instead, gap.from, gap.from); before = undefined; at = end; continue; }
    const digit = !apart ? undefined : /^\p{Nd}/u.test(letter) ? /^[0-9]/.test(letter.normalize('NFKC')) ? 'own' : 'strange' : undefined;
    if (digit && before && digit !== before) put(' ', at, at); before = digit;
    for (const c of plain(letter).split('')) put(c, at, end);
    at = end;
  }
  return out;
}

/** Puts split letters back together: ㅅㅣㅂㅏㄹ, ㅅ ㅣ ㅂ ㅏ ㄹ and 시바ㄹ all become 시발. */
export function join(f: Folded): Folded {
  // only letters count between two single jamo, except in a list such as ㄱ, ㄴ, ㄷ
  const keep: number[] = [];
  for (let i = 0; i < f.text.length;) {
    if (hangul(f.text[i])) { keep.push(i++); continue; }
    const from = i; while (i < f.text.length && !hangul(f.text[i])) i++;
    if (i - from > 3 || f.text.slice(from, i).includes(',') || !(jamo(f.text[from - 1] ?? '') && jamo(f.text[i] ?? ''))) for (let k = from; k < i; k++) keep.push(k);
  }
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

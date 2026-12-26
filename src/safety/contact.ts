// Phone numbers, e-mail addresses and resident registration numbers, also when they are written with
// spaces, symbols, look-alike letters or Korean number words. Dates, times, prices, room and form
// numbers have to pass, so it is the shape of the whole number that counts, not single digits.
import type { Folded } from './fold';

export interface Span { from: number; to: number }

const WORDS: Record<string, string> = { 공: '0', 영: '0', 빵: '0', 일: '1', 이: '2', 삼: '3', 사: '4', 오: '5', 육: '6', 륙: '6', 칠: '7', 팔: '8', 구: '9',
  '〇': '0', 零: '0', 空: '0', 一: '1', 壹: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9' };
const ALIKE: Record<string, string> = { o: '0', 'ㅇ': '0', '○': '0', '◯': '0', '⭕': '0', l: '1', i: '1', '|': '1' };

/** A digit and how it was written. `glued`: nothing stands between it and the digit before. */
interface Digit { value: string; at: number; real: boolean; alike: boolean; glued: boolean }

/** Times, dates and amounts of money are not parts of a longer number. */
const APART = /(?<![\d:])(?:[01]?\d|2[0-4]):[0-5]\d(?![\d:])|(?<!\d)(?:19|20)\d\d ?[.\-/] ?(?:0?[1-9]|1[0-2]) ?[.\-/] ?(?:0?[1-9]|[12]\d|3[01])(?!\d)|(?<!\d)(?:19|20)\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!\d)|(?<![\d,])[1-9]\d{0,2}(?:,\d{3})+(?![\d,])/g;
/** What may stand between two digits of one number: a few symbols or blanks, or the words people read a dash as. */
const BETWEEN = /^(?:[^\p{L}\p{N}\0]{1,6}|[^\p{L}\p{N}\0]{0,2}(?:에|의|다시|대시|하이픈|국에?|ㅡ+|ー+)[^\p{L}\p{N}\0]{0,2})$/u;
/** 一 is a one, and also a dash to some: between two groups of other digits, 010一1234. */
const DASH = /(?<=[\d공영빵일이삼사오육륙칠팔구] ?[\d공영빵일이삼사오육륙칠팔구] ?)一+(?= ?[\d공영빵일이삼사오육륙칠팔구] ?[\d공영빵일이삼사오육륙칠팔구])/g;
/** Behind this the digits were an amount, a room, or the beginning of a longer number. */
const UNIT = /^(?:원|명|건|개|년|월|호|쪽|점|분|초|동|층|장|권|회|kg|%|-\d)|^ (?:원|명|건|호)(?![가-힣])/;

/** Rows of digits that may belong to one number. */
function rows(text: string): Digit[][] {
  const masked = text.replace(APART, m => '\0'.repeat(m.length)).replace(DASH, m => '-'.repeat(m.length)), all: Digit[][] = []; let row: Digit[] = [];
  for (let i = 0; i < masked.length; i++) {
    const c = masked[i], real = c >= '0' && c <= '9', value = real ? c : WORDS[c] ?? ALIKE[c]; if (value === undefined) continue;
    const last = row.at(-1), between = last ? masked.slice(last.at + 1, i) : '';
    if (between && !BETWEEN.test(between)) { all.push(row); row = []; }
    row.push({ value, at: i, real, alike: !real && c in ALIKE, glued: !!row.length && !between });
  }
  if (row.length) all.push(row);
  return all;
}

/** How the digits of one number were written: the size of each piece, and whether a list or a range (1, 2 or 1~2) stood between them. */
interface Written { pieces: number[]; list: boolean }

/** True if the number was written in its usual parts (031 | 214 | 3015), in one go, or digit by digit. */
function follows({ pieces, list }: Written, parts: number[]): boolean {
  if (list) return false;
  if (pieces.length === 1) return true;
  const edges = new Set([0]); let sum = 0, at = 0; for (const n of parts) edges.add(sum += n);
  return pieces.every(n => { const begins = edges.has(at); return edges.has(at += n) && begins || n === 1; });
}

/** Reads one number from the start of `d`; returns its length or 0. `as(n)`: how the first n digits were written, if the number can end there; `amount(n)`: they count something. */
type Shape = (d: string, as: (length: number) => Written | undefined, amount: (length: number) => boolean) => number;

const AREA = '2|3[1-3]|4[1-4]|5[1-5]|6[1-4]';
const phone: Shape = (d, as, amount) => {
  if (/^010\d{8}/.test(d)) {
    // nothing else is eleven digits long and begins with 010, unless it is really 01.01 and 115
    const own = as(11); let at = 0;
    if (own && (own.pieces.every(n => n < 3) || own.pieces.some(n => (at += n) === 3) || own.pieces[0] > 3 && !own.list)) return 11;
  }
  const country = /^(?:00)?82(?=0?(?:1|70|[2-6]))/.exec(d)?.[0].length ?? 0, rest = d.slice(country), zero = country ? '0?' : '0';
  const mobile = new RegExp(`^${zero}1[016789]`).exec(rest)?.[0].length;
  // no exchange begins with 1, but the number everybody makes up does: 02-123-4567
  const home = new RegExp(`^${zero}(?:(?:${AREA})(?=[2-9]|123)|70|80|50\\d)`).exec(rest)?.[0].length;
  for (const lead of [mobile, home]) if (lead) for (const n of [8, 7]) {
    const length = country + lead + n, own = length <= d.length && !amount(length) ? as(length) : undefined;
    if (own && follows(own, [country, lead, n - 4, 4])) return length;
  }
  return /^10\d{8}/.test(d) && !amount(10) && as(10)?.pieces.join() === '2,4,4' ? 10 : 0;       // the first zero left out
};

const resident: Shape = (d, as, amount) => {
  const m = /^(\d\d)(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])([1-8])\d{6}/.exec(d); if (!m) return 0;
  if (/[3478]/.test(m[2]) && Number(m[1]) > 40) return 0;             // nobody was born in 2041 yet
  const own = as(13); return own && !amount(13) && follows(own, [2, 2, 2, 1, 6]) ? 13 : 0;
};

function find(f: Folded, shape: Shape, least: number): Span[] {
  const found: Span[] = [];
  for (const row of rows(f.text)) for (let a = 0; a < row.length; a++) {
    const first = row[a], before = row[a - 1];
    // not from the middle of a number; behind a syllable that only looks like a digit (…는 이공일공) a zero may begin one
    if (first.glued && first.real === before.real && (first.real || !/[공영빵〇零空]/.test(f.text[first.at]))) continue;
    // 23.02.10 or 115-1588: the end of something else
    if (/\d[./-]$/.test(f.text.slice(0, first.at)) && !/^010/.test(f.text.slice(first.at))) continue;
    if (first.alike && /[a-z가-힣]/.test(f.text[first.at - 1] ?? ' ')) continue;
    const part = row.slice(a), n = shape(part.map(x => x.value).join(''), length => {
      const next = part[length], own = part.slice(0, length), pieces: number[] = [];
      if (own.length < length || next?.glued && next.real || own.filter(x => !x.alike).length < least) return undefined;
      own.forEach((x, i) => { if (i && x.glued) pieces[pieces.length - 1]++; else pieces.push(1); });
      return { pieces, list: /, |~/.test(f.text.slice(first.at, own.at(-1)!.at)) };
    }, length => UNIT.test(f.text.slice(part[length - 1].at + 1)));
    if (n) { found.push({ from: first.at, to: part[n - 1].at + 1 }); a += n - 1; }
  }
  return found;
}

const all = (text: string, re: RegExp, part = 0): Span[] => Array.from(text.matchAll(re), m => {
  const from = m.index + (part ? m[0].lastIndexOf(m[part]) : 0); return { from, to: from + m[part].length };
});

/** `whole`: only numbers that are complete by themselves, and none that is one because of the words before it. */
export function phones(f: Folded, whole = false): Span[] {
  const t = f.text, found = find(f, phone, 6);
  for (const s of found) while (/[(+]/.test(t[s.from - 1] ?? '')) s.from--;
  if (whole) return found;
  return [...found,
    // letters thrown in between: 010ㅋ1234ㅋ5678
    ...all(t, /(?<!\d)010[^\d번호년월일시분원명개층동건장]{1,4}\d{4}[^\d번호년월일시분원명개층동건장]{1,4}\d{4}(?!\d)/g),
    // company numbers have no area code, but look like the number of a document
    ...all(t, /(?<!\d[./-]?|(?:접수|문서|관리|등록|민원|신청|사건) ?번호 ?:? ?)(?!\d\d[03]0.\d\d[03]0)(?:15(?:00|22|33|44|55|66|77|88|99)|16(?:00|44|55|61|66|68|70|88)|18(?:00|11|33|55|66|77|99))[-.·]\d{4}(?!\d|[-.]\d| ?(?:원|명|건|개|년|호))/g),
    // without area code only where the text itself speaks of calling
    ...all(t, /(?:전화|전번|[제내] ?번호|연락|폰|휴대|문자|콜|tel|phone|hp|☎|☏|📞|📱)[^\d]{0,8}(?<!\d)((?!20[23]\d|\d\d[03]0\D*\d\d[03]0)\d{3,4}(?: ?[-.~*·_] ?| )\d{4})(?!\d)(?! ?(?:원|명|건|개|년|호|분|시))/g, 1),
  ];
}

export function residents(f: Folded, whole = false): Span[] {
  const day = '\\d\\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])';
  const found = find(f, resident, 8); if (whole) return found;
  return [...found,
    // the visible half still tells the birthday: 900101-1******
    ...all(f.text, new RegExp(`(?<!\\d)${day} ?[^\\p{L}\\p{N}]? ?[1-8] ?[*x●○•_#]{3,6}`, 'gu')),
    ...all(f.text, new RegExp(`(?<!\\d)(?:19|20)${day} ?[-.*/]? ?[1-8]\\d{6}(?!\\d| ?원)`, 'g')),
    ...all(f.text, new RegExp(`주민[^\\d]{0,10}(${day}(?: ?[-~.*] ?[1-8])?)(?!\\d)`, 'g'), 1),
  ];
}

const AT = '(?:@+|골뱅이|\\(at\\)|\\[at\\]|\\{at\\}|<at>|앳)', DOT = '(?:\\.|\\(dot\\)|\\[dot\\]| dot |닷|쩜|점)', ID = '[a-z0-9][a-z0-9._%+-]*';
const HOSTS = 'naver|gmail|daum|hanmail|kakao|nate|outlook|hotmail|yahoo|icloud|네이버|지메일|한메일|카카오|네이트|구글|야후|핫메일|아웃룩';
const ADDRESSES = [
  `${ID} ?${AT} ?[a-z0-9가-힣-]+(?: ?${DOT} ?(?:[a-z]{2,}|컴|넷|한국))+`,
  `(?=[0-9._-]*[a-z])${ID} ?${AT} ?(?:${HOSTS})`,
  `${ID} at (?:${HOSTS}) ?${DOT} ?(?:com|net)`,
  `[\\p{L}\\p{N}._%+-]{1,20}@[a-z0-9가-힣-]+(?: ?${DOT} ?(?:com|net|org|kr|co|go|or|컴|넷|한국))+`,
].map(a => new RegExp(a, 'gu'));

export function mails(f: Folded): Span[] {
  for (const a of ADDRESSES) { const found = all(f.text, a); if (found.length) return found; }
  // letter by letter: a b c @ n a v e r . c o m
  const at: number[] = []; let tight = '';
  for (let i = 0; i < f.text.length; i++) if (f.text[i] !== ' ') { at.push(i); tight += f.text[i]; }
  return ADDRESSES.slice(0, 2).flatMap(a => all(tight, a)).map(s => {
    // words in front that only became part of it because the blanks were taken out
    let from = at[s.from]; const to = at[s.to - 1] + 1, own = f.text.slice(from, to), name = own.slice(0, own.search(new RegExp(AT))).trimEnd(), blank = name.lastIndexOf(' ');
    if (blank >= 0 && name.length - blank > 2) from += blank + 1;
    return { from, to };
  });
}

// Faces made of signs, such as ٩(๑•̀ㅂ•́)و✧. People put them right behind a number or a word, and their arms, eyes and mouths are digits and
// letters to a machine: 5678٩ would be one long number, and ㄱㅅ(๑•̀ㅂ•́) half a swear word. So the checks read the text without them as well.
import { fold } from './fold';

/** From the first arm to the last, and what stands between the brackets, as string indexes. */
export interface Face { from: number; to: number; inside: { from: number; to: number } }

/** Digits of other scripts that are drawn as raised hands. No others: a digit that is not one of them belongs to a number. */
const ARM = '(?:[٩۶٦୧୨੧੭૭໒໑๑७]\\p{M}*)';
/** with at most so many arms on each side */
const group = (arms: number) => new RegExp(`${ARM}{0,${arms}}(?:\\(([^()]{1,24})\\)|（([^（）]{1,24})）|\\[([^[\\]]{1,24})\\]|ʕ([^ʕʔ]{1,24})ʔ)${ARM}{0,${arms}}`, 'gu'), GROUPS = { 1: group(1), 2: group(2) };
/** something no word and no number is made of */
const SIGN = /[^\sA-Za-z0-9ㄱ-ㅣ가-힣.,+-]/u;
/** ㅇㅅㅇ, OwO */
const EVEN = /^\s*([ㄱ-ㅣA-Za-z])[ㄱ-ㅣA-Za-z]\1\s*$/;

/** A bracket with a word or several digits in it is no face, whatever else is there: (010), (٠٣١), (공일공). */
function drawn(inside: string) {
  if (!SIGN.test(inside) && !EVEN.test(inside)) return false; const { text } = fold(inside), count = (what: RegExp) => text.match(what)?.length ?? 0;
  return !/[가-힣]/.test(text) && count(/[0-9〇零空一壹二三四五六七八九]/g) <= 2 && count(/[a-z]/g) <= 3;
}

/** `arms`: nearly every face has one on a side. A second one may as well be the first digit of a number. */
export function faces(text: string, arms: 1 | 2 = 1): Face[] {
  return Array.from(text.matchAll(GROUPS[arms]), m => {
    const inside = m[1] ?? m[2] ?? m[3] ?? m[4], from = m.index + /[(（[ʕ]/.exec(m[0])!.index + 1; return { from: m.index, to: m.index + m[0].length, inside: { from, to: from + inside.length } };
  }).filter(f => drawn(text.slice(f.inside.from, f.inside.to)));
}

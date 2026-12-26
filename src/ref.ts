// Points at any line on the wall in one short text, so that a stamp (or an answer, `replyTo`) finds its line again
// after a reload. An own line is simply its id. An example has no id of its own: the same words hang in several
// places, and the sheets may be laid out anew when a painting or the layout changes. So its ref keeps the words
// (as a short key) and the place, and means "the paper with these words closest to this place".
import type { Point } from './screen';

export type LineRef = string;

/** Same words, same key. Spaces and punctuation do not count, so small corrections of an example keep its stamps. */
export function wordsKey(text: string): string {
  let key = keys.get(text); if (key === undefined) keys.set(text, key = keyOf(text)); return key;
}
const keys = new Map<string, string>();         // the same few hundred texts are asked for again and again
function keyOf(text: string): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (const c of text.normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '')) {
    const n = c.codePointAt(0)!; a = Math.imul(a ^ n, 0x01000193); b = Math.imul(b ^ n, 0x85ebca6b) ^ (b >>> 13);
  }
  return ((a >>> 0) * 2 ** 20 + ((b >>> 0) >>> 12)).toString(36);
}

export const exampleRef = (panel: string, text: string, at: Point): LineRef => `ex.${wordsKey(text)}@${panel}:${at.x.toFixed(2)},${at.y.toFixed(2)}`;

/** undefined: this ref is the id of an own line. */
export function readExample(ref: LineRef): { words: string; panel: string; x: number; y: number } | undefined {
  const m = /^ex\.([0-9a-z]+)@([a-z]+):(-?[\d.]+),(-?[\d.]+)$/.exec(ref);
  return m ? { words: m[1], panel: m[2], x: Number(m[3]), y: Number(m[4]) } : undefined;
}

/** Index of the paper an example ref means, among the papers of its panel. */
export function closest(ref: LineRef, papers: { text: string; x: number; y: number }[]): number | undefined {
  const r = readExample(ref); if (!r) return undefined;
  let best: number | undefined, least = Infinity;
  papers.forEach((p, i) => {
    const d = Math.hypot(p.x - r.x, p.y - r.y);
    if (d < least && wordsKey(p.text) === r.words) { least = d; best = i; }
  });
  return best;
}

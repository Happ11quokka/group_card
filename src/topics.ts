// Free topics: "#주차" typed anywhere in a line. Pure calculation.
import { disassemble } from 'es-hangul';

/** A topic as it stands in a text: string indexes from the # to the end of its word. */
export interface Tagged { topic: string; from: number; to: number }

/** What may be stuck to a topic without belonging to it: "#주차가" means "#주차". Longer ones first. */
const PARTICLES = ['에서는', '에서도', '이라도', '에서', '까지', '부터', '이랑', '처럼', '보다', '으로', '이나', '은', '는', '이', '가', '을', '를', '의', '에', '도', '만', '로', '과', '와', '랑'];

/** Same topic, same key. */
export const keyOf = (topic: string) => topic.normalize('NFC').toLowerCase();

/**
 * All topics of a text. In Korean a particle often sticks to the word; it is cut off when what remains is one of the
 * `known` topics, otherwise nobody can tell where the topic ends and the whole word counts. Mere numbers are no topic.
 */
export function topicsIn(text: string, known: ReadonlySet<string>): Tagged[] {
  return [...text.matchAll(/#([\p{L}\p{N}_]+)/gu)].flatMap(m => {
    const word = m[1]; if (!/\p{L}/u.test(word)) return [];
    const end = known.has(keyOf(word)) ? undefined : PARTICLES.find(p => word.endsWith(p) && known.has(keyOf(word.slice(0, -p.length))));
    const topic = end ? word.slice(0, -end.length) : word;
    return [{ topic, from: m.index, to: m.index + 1 + topic.length }];
  });
}

/**
 * A pattern for Postgres that finds a searched topic in the lower-case words of a line by the same rule: alone or with a particle, but
 * not as the beginning of another topic. The letters are listed because the database may not know that Hangul are letters.
 */
export const topicPattern = (topic: string) => `#${keyOf(topic)}(?:${PARTICLES.join('|')})?(?![[:alnum:]_ㄱ-ㆎ가-힣一-鿿])`;

/** Every topic once, in the order it is written. */
export function topicList(text: string, known: ReadonlySet<string>): string[] {
  const seen = new Set<string>();
  return topicsIn(text, known).map(t => t.topic).filter(t => !seen.has(keyOf(t)) && !!seen.add(keyOf(t)));
}

/** The topic being written right before the caret, without its #; undefined: none is. */
export const openTopic = (before: string): string | undefined => /#([\p{L}\p{N}_]*)$/u.exec(before)?.[1];

/**
 * Topics to offer while `typed` is being written, best first. Letters are compared one by one, so that half a syllable
 * ("줓" on the way to "주차") already fits. With nothing typed yet, those come first that the line talks about anyway.
 */
export function suggest(typed: string, line: string, all: string[], most = 6): string[] {
  const want = disassemble(keyOf(typed)), plain = line.replace(/#\S*/g, ' ');
  return all.map((topic, i) => ({ topic, v: (plain.includes(topic) ? -100 : 0) + i })).filter(o => disassemble(keyOf(o.topic)).startsWith(want) && keyOf(o.topic) !== keyOf(typed))
    .sort((a, b) => a.v - b.v).slice(0, most).map(o => o.topic);
}

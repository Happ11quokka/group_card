import raw from './samples.txt?raw';
import type { Mind } from '../line';
import { keyOf } from '../topics';

/** `topic` without its #; empty: none */
export interface SampleLine { mind: Mind; topic: string; text: string }

const MINDS: Record<string, Mind> = { 불: '불편', 제: '제안', 바: '바람' };
export const rowsOf = (source: string) => source.split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('|').map(s => s.trim()));

export function sampleLine(mind: string, topic: string, text: string): SampleLine {
  if (!MINDS[mind] || !topic || !text) throw new Error(`Bad sample line: ${mind}|${topic}|${text}`);
  return { mind: MINDS[mind], topic: topic === '-' ? '' : topic, text };
}

/** Invented example lines, one per row: mind|topic|text */
export const parseSamples = (source: string): SampleLine[] => rowsOf(source).map(([mind, topic, text]) => sampleLine(mind, topic, text));

export const SAMPLES = parseSamples(raw);

/** The topics people use on the wall, the most common ones first. */
export const TAGS: string[] = [...SAMPLES.reduce((n, { topic }) => topic ? n.set(topic, (n.get(topic) ?? 0) + 1) : n, new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([t]) => t);
export const KNOWN: ReadonlySet<string> = new Set(TAGS.map(keyOf));

/** Tiny words for scraps too small for a whole line. */
export const WORDS = ['복', '새해', '까치', '좋다', '힘!', '얼쑤', '또 봐요', '2027', '맞아요', '지화자', '고마워요', '한 줄'];

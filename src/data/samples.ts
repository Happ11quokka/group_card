import raw from './samples.txt?raw';

export type Mind = '불편' | '제안' | '바람';
export interface SampleLine { mind: Mind; topic: string; text: string }

const MINDS: Record<string, Mind> = { 불: '불편', 제: '제안', 바: '바람' };

/** Invented example lines, one per row: mind|topic|text */
export function parseSamples(source: string): SampleLine[] {
  return source.split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => {
    const [mind, topic, text] = l.split('|').map(s => s.trim());
    if (!MINDS[mind] || !topic || !text) throw new Error(`Bad sample line: ${l}`);
    return { mind: MINDS[mind], topic, text };
  });
}

export const SAMPLES = parseSamples(raw);

/** Tiny words for scraps too small for a whole line. */
export const WORDS = ['복', '새해', '까치', '좋다', '힘!', '얼쑤', '또 봐요', '2027', '맞아요', '지화자', '고마워요', '한 줄'];

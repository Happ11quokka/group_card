// The four hanging scrolls and the threads that are already written on them.
import type { Draft, Line } from '../line';
import { parseSamples, type SampleLine } from './samples';
import raw from './scrolls.txt?raw';

export interface TopicInfo {
  /** `spot.panel` of a line that belongs to this scroll. It is no panel, so the wall leaves such lines alone. */
  key: string;
  name: string; about: string;
  /** what the picture on it shows */
  alt: string;
}

/** In the order of the pictures in public/art/scroll-topics.webp and of `Arrangement.scrolls`. */
export const TOPICS: TopicInfo[] = [
  { key: 'scroll-sky', name: '하늘', about: '온라인', alt: '구름 사이를 나는 학' },
  { key: 'scroll-earth', name: '땅', about: '창구 방문', alt: '언덕 위에 문을 열어 둔 기와집' },
  { key: 'scroll-water', name: '물', about: '서류·절차', alt: '물결을 타고 가는 거북이' },
  { key: 'scroll-fire', name: '불', about: '안내·용어', alt: '불을 밝힌 청사초롱' },
];

const all = parseSamples(raw);
/** What earlier people wrote on a scroll, first line first. */
export const threadOf = (topic: number): SampleLine[] => all.filter(l => l.topic === TOPICS[topic].name);

/** The visitor's own lines on a scroll, among all stored ones. */
export const ownOf = (topic: number, lines: Line[]): Line[] => lines.filter(l => l.spot.panel === TOPICS[topic].key);

/** What was typed at the desk goes on as a scroll line: words and mood only, a roll carries no stickers and no thread. */
export const asScroll = (d: Draft): Draft => ({ ...d, form: 'scroll', paper: 'white', stickers: [], replyTo: undefined, photo: undefined });

// A line: what a visitor leaves on the wall. This is the shape that is stored, so later forms
// (postcard, photo sticker, scroll) and mentions fill in fields that already exist here. The server and the pages without 3D
// use it too, so it does not import anything of the wall or the examples.
import type { Rgb } from './layout';

export type Mind = '불편' | '제안' | '바람';
export type LineForm = 'memo' | 'postcard' | 'photo' | 'scroll';
export type PaperKey = 'blue' | 'red' | 'yellow' | 'white' | 'black';

/**
 * One piece stuck onto the paper. Centre as parts of the paper's width and height (0..1, y down), size = longer side as part of
 * the paper's width, turn in radians, clockwise. `kind` is looked up in src/wall/pictures.ts. Later pieces lie on top.
 */
export interface Sticker { kind: string; x: number; y: number; size: number; rot: number }

/** Where a line hangs: centre in units of its panel (see PANEL) and turn in radians, counter-clockwise. */
export interface Spot { panel: string; x: number; y: number; rot: number }

/** Everything the visitor decides before the line has a place. */
export interface Draft {
  mind?: Mind; form: LineForm; paper: PaperKey; text: string;
  /** free topics without the leading #, as they were found in the text when it went up; `topicsIn(text)` is what counts */
  topics: string[];
  /** the line this one goes on from, see ref.ts */
  replyTo?: string;
  stickers: Sticker[];
  /** key of the picture a photo sticker is made of; the picture itself is kept in src/photo, on this device only */
  photo?: string;
}

export interface Line extends Draft { id: string; mind: Mind; spot: Spot; at: number }

export const newDraft = (): Draft => ({ form: 'memo', paper: 'yellow', text: '', topics: [], stickers: [] });

/** In the order of the cells in public/art/seals.webp and stones.webp. */
export const MINDS: { key: Mind; hint: string }[] = [
  { key: '불편', hint: '이런 게 불편했어요' },
  { key: '제안', hint: '이렇게 바꿔 봐요' },
  { key: '바람', hint: '이런 새해가 되길' },
];

/** Obangsaek, the five traditional directions' colours. `dark` papers are written on in white. */
export const PAPERS: { key: PaperKey; name: string; adjective: string; color: Rgb; dark: boolean }[] = [
  { key: 'yellow', name: '노랑', adjective: '노란', color: [0.97, 0.71, 0.17], dark: false },
  { key: 'red', name: '빨강', adjective: '빨간', color: [0.77, 0.17, 0.13], dark: true },
  { key: 'blue', name: '파랑', adjective: '파란', color: [0.08, 0.32, 0.76], dark: true },
  { key: 'white', name: '하양', adjective: '하얀', color: [0.96, 0.92, 0.85], dark: false },
  { key: 'black', name: '검정', adjective: '검은', color: [0.19, 0.17, 0.19], dark: true },
];
export const paperOf = (key: PaperKey) => PAPERS.find(p => p.key === key)!;

/** Name, size on the wall in panel units, and how many letters fit. */
export const FORMS: Partial<Record<LineForm, { name: string; w: number; h: number; letters: number }>> = {
  memo: { name: '메모지', w: 1.12, h: 1.12, letters: 40 },
  postcard: { name: '엽서', w: 1.62, h: 1.08, letters: 120 },
  // the box around photo and slip together; the photo itself has whatever shape it has. The words may be left out.
  photo: { name: '사진', w: 1.44, h: 1.64, letters: 20 },
  // hangs on one of the four scrolls (src/scrolls), never on a panel, so it has no size there; words only, no stickers
  scroll: { name: '두루마리', w: 0, h: 0, letters: 60 },
};
/** Letters that a text box takes: far more than fit on any paper, so that nobody loses words by changing to a smaller one. */
const ROOM = 2 * Math.max(...Object.values(FORMS).map(f => f.letters));
export const formOf = (key: LineForm) => FORMS[key] ?? FORMS.memo!;

/** What a line is called where there have to be words: a photo may hang without any. */
export const titleOf = (line: Pick<Draft, 'text'>) => line.text || '사진 스티커';

const splitter = 'Segmenter' in Intl ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : undefined;
/** Letters as people count them: one emoji is one letter. */
export const letters = (text: string): string[] => splitter ? Array.from(splitter.segment(text), s => s.segment) : [...text];
/** No real letter or emoji is longer than this (two people kissing, each with a colour of skin: 15 units). What only counts as one because its parts hang together, such as a thousand ㄱ made for old syllables, is as many as it takes. */
const LONGEST = 16;
const room = (letter: string) => Math.ceil(letter.length / LONGEST);
/** How many letters a text is long, by the rule that says what still fits on a paper. */
export const lengthOf = (text: string) => letters(text).reduce((n, l) => n + room(l), 0);
/** The string index up to which so many letters fit. */
export function reach(text: string, most: number) { let n = 0, at = 0; for (const l of letters(text)) { if ((n += room(l)) > most) break; at += l.length; } return at; }

/** What was typed or pasted, cut off only far beyond every limit; never shorter than `before`, which was there already. */
export function capped(text: string, before = '') {
  const all = letters(text), most = Math.max(ROOM, letters(before).length); return all.length > most ? all.slice(0, most).join('') : text;
}

/** Takes no room or turns the reading direction of what follows: control characters, zero-width and bidi marks, the Hangul filler. Not the joiner inside emoji. */
const UNSEEN = /[^\P{Cc}\s]|[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\u3164\uffa0\ufeff]/gu;
/** A line is one line: no line breaks, no runs of spaces, nothing invisible, no towers of accents over a letter. */
export const tidy = (text: string) => text.normalize('NFC').replace(UNSEEN, '').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();

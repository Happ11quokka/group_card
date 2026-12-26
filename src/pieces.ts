// Pieces stuck onto a paper: emoji, drawn stickers and photos. Pure calculation, no DOM.
//
// Measures: `x` and `y` are the centre as parts of the paper's width and height (0..1, y down), `size` is the
// longer side as part of the paper's width, `rot` turns clockwise. Boxes count both ways in paper widths.
import { formOf, type LineForm, type Sticker } from './line';
import sizes from './data/sticker-sizes.json';

export interface Box { x: number; y: number; w: number; h: number }

/** The drawn set in the order of the cells of public/art/stickers.webp (6 x 4), see assets-src/pack.py. */
export const SETS = [
  { name: '새해', stickers: [['tiger', '호랑이'], ['magpie', '편지 문 까치'], ['sheep', '붉은 양'], ['pouch', '복주머니'], ['kite', '방패연'], ['tteokguk', '떡국'], ['lantern', '청사초롱'], ['yut', '윷가락']] },
  { name: '민원', stickers: [['ticket', '수염 난 번호표'], ['papers', '서류 산'], ['pass', '통과 도장'], ['magnifier', '암행 돋보기'], ['runner', '뛰는 서류'], ['lock', '비밀번호 잊은 자물쇠'], ['kiosk', '기와지붕 발급기'], ['turtle', '서류 나르는 거북이']] },
  { name: '기분', stickers: [['hahoe', '하하 하회탈'], ['kettle', '부글부글 주전자'], ['goguma', '답답한 고구마'], ['cider', '속 시원한 사이다'], ['ginseng', '힘내는 인삼'], ['bow', '꾸벅 세배'], ['heart', '조각보 하트'], ['jar', '우는 달항아리']] },
] as const;
export const DRAWN: { kind: string; name: string }[] = SETS.flatMap(s => s.stickers.map(([kind, name]) => ({ kind, name })));
export const COLUMNS = 6, ROWS = 4;

/** The same cell for `background` of the class .sticker. */
export function cellStyle(kind: string) {
  const i = DRAWN.findIndex(d => d.kind === kind);
  return `background-position:${i % COLUMNS / (COLUMNS - 1) * 100}% ${Math.floor(i / COLUMNS) / (ROWS - 1) * 100}%`;
}

/** Emoji every phone and computer of the last years knows. */
export const EMOJI: [string, string][] = [
  ['😊', '웃는 얼굴'], ['😂', '웃다가 눈물'], ['😭', '엉엉 우는 얼굴'], ['😤', '콧김 뿜는 얼굴'], ['😴', '조는 얼굴'], ['🤔', '갸우뚱한 얼굴'], ['🥳', '신난 얼굴'], ['🙏', '두 손 모으기'],
  ['👍', '엄지 척'], ['👏', '박수'], ['💪', '불끈 힘'], ['🤝', '악수'], ['❤️', '빨간 하트'], ['🔥', '불꽃'], ['✨', '반짝반짝'], ['🎉', '축포'],
];
/** Prefix of `Sticker.kind` for an emoji. */
export const EMOJI_KIND = 'emoji:';

/** Longer side of a drawn sticker in px of its atlas cell, and its shape. */
export const drawnSize = (kind: string): [number, number] | undefined => (sizes as Record<string, number[]>)[kind] as [number, number] | undefined;

/** So many pieces fit on one paper. */
export const MOST = 12;
/** Smallest, usual and largest size in panel units: a piece is as big on a memo as on a postcard. */
const LEAST_UNITS = 0.17, USUAL_UNITS = 0.31, LARGEST_UNITS = 0.68;
/** A visitor's own photo may be larger, or nobody would recognise it. Its `kind` starts with this, then follows the key it is kept by. */
export const PHOTO_KIND = 'photo:';
const PHOTO_UNITS = 0.52, LARGEST_PHOTO = 0.95;
/** How far a piece may stick out over the edge of the paper, in paper widths. Faces are drawn with this margin. */
export const MARGIN = 0.2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const usualSize = (form: LineForm, kind = '') => (kind.startsWith(PHOTO_KIND) ? PHOTO_UNITS : USUAL_UNITS) / formOf(form).w;
export const tall = (form: LineForm) => formOf(form).h / formOf(form).w;

/** Half width and half height of the upright box around a turned piece. `ratio` = width : height of the picture. */
export function halfBox(size: number, rot: number, ratio: number) {
  const w = size * Math.min(1, ratio) / 2, h = size * Math.min(1, 1 / ratio) / 2, c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  return { w: w * c + h * s, h: w * s + h * c };
}

/** Keeps a piece on its paper: centre on the paper, and not further over the edge than MARGIN. */
export function keepOn(p: Sticker, form: LineForm, ratio: number): Sticker {
  const { w } = formOf(form), high = tall(form);
  const size = clamp(p.size, LEAST_UNITS / w, (p.kind.startsWith(PHOTO_KIND) ? LARGEST_PHOTO : LARGEST_UNITS) / w), half = halfBox(size, p.rot, ratio), edge = MARGIN - 0.02;
  const inside = (v: number, half: number, long: number) => { const lo = Math.max(0, half - edge); return clamp(v, lo, long - lo); };
  return { ...p, size, rot: Math.atan2(Math.sin(p.rot), Math.cos(p.rot)), x: inside(p.x, half.w, 1), y: inside(p.y * high, half.h, high) / high };
}

/** Whether a piece could have been stuck on like this: what `keepOn` makes always could. */
export function couldBe({ x, y, size, rot }: Sticker, form: LineForm): boolean {
  const { w } = formOf(form), within = (n: number, lo: number, hi: number) => Number.isFinite(n) && n >= lo - 1e-6 && n <= hi + 1e-6;
  return within(x, 0, 1) && within(y, 0, 1) && within(size, LEAST_UNITS / w, LARGEST_UNITS / w) && within(rot, -Math.PI, Math.PI);
}

/** The same pieces on another kind of paper, as large as before to the eye. */
export function moveOver(all: Sticker[], from: LineForm, to: LineForm, ratio: (kind: string) => number): Sticker[] {
  const k = formOf(from).w / formOf(to).w;
  return all.map(p => keepOn({ ...p, size: p.size * k }, to, ratio(p.kind)));
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Where a new piece covers the least of what is already there: words, seal, other pieces. */
export function freePlace(taken: Box[], form: LineForm, size: number, ratio: number): { x: number; y: number } {
  const high = tall(form), half = halfBox(size, 0, ratio); let best = { x: 0.5, y: 0.5 }, least = Infinity;
  for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) {
    // a little over the edge is fine, that is what stickers do
    const x = half.w * 0.8 + (1 - half.w * 1.6) * i / 16, y = half.h * 0.8 + (high - half.h * 1.6) * j / 16;
    const box = { x: x - half.w, y: y - half.h, w: half.w * 2, h: half.h * 2 };
    const cost = taken.reduce((s, t) => s + overlap(box, t), 0) / (box.w * box.h) + (1 - j / 16) * 0.02 + Math.abs(i / 16 - 0.5) * -0.01;
    if (cost < least - 1e-9) { least = cost; best = { x, y: y / high }; }
  }
  return best;
}

/** Straightens a turn that is almost straight. */
export function snap(rot: number): number {
  const quarter = Math.PI / 2, near = Math.round(rot / quarter) * quarter;
  return Math.abs(rot - near) < 0.07 ? near : rot;
}

/** Place on the paper in words. */
export function placeInWords({ x, y }: { x: number; y: number }): string {
  const row = y < 0.36 ? '위' : y > 0.64 ? '아래' : '', col = x < 0.36 ? '왼쪽' : x > 0.64 ? '오른쪽' : '';
  return row || col ? `${col || '가운데'}${row ? ` ${row}` : ''}` : '한가운데';
}

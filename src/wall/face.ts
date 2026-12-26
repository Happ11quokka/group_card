// The written side of a visitor's own paper: pieces, words and mood seal, drawn once into a small picture that the
// paper shader lays over the sheet. The desk shows the same thing with ordinary HTML for words and seal, so both
// take every measure from here, and both draw what lies below the words with `drawPieces`.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { letters, MINDS, paperOf, tidy, type Draft, type LineForm, type Sticker } from '../line';
import { halfBox, MARGIN, tall, type Box } from '../pieces';
import { HANDS } from './ink';
import { KNOWN } from '../data/samples';
import { topicsIn } from '../topics';
import { paint, Pictures } from './pictures';

/** The visitor's hand. */
export const HAND = HANDS[1];
/** Places on a kind of paper as parts of its WIDTH, y down. Seal: centre and size. `sheet` = cell of public/art/sheets.webp. */
export interface Plan { area: Box; seal: { x: number; y: number; size: number; turn: number }; sheet: number; largest: number; smallest: number; px: number }
const MEMO: Plan = { area: { x: 0.1, y: 0.18, w: 0.8, h: 0.56 }, seal: { x: 0.815, y: 0.82, size: 0.21, turn: 0.05 }, sheet: 0, largest: 0.2, smallest: 0.06, px: 512 };
/** The seal of a postcard is stamped onto its postage stamp; below it there is room for pieces. */
const POSTCARD: Plan = { area: { x: 0.065, y: 0.095, w: 0.655, h: 0.46 }, seal: { x: 0.863, y: 0.143, size: 0.138, turn: 0.05 }, sheet: 1, largest: 0.115, smallest: 0.04, px: 704 };
export const planOf = (form: LineForm): Plan => form === 'postcard' ? POSTCARD : MEMO;
/** Printed on every postcard: stamp around the seal, patchwork band along the lower edge. Paper widths. */
const STAMP = 0.205;
export const BAND = { x: 0.03, y: 0.576, w: 0.94, h: 0.064 };

export const SLIP_COLOR = '#fdf0d8';
export const PEN = { light: '#fdf6e6', dark: '#221b24' };
/** cell of the torn slip under a seal on dark paper */
export const SLIP = 6;
const LEADING = 0.98;

export interface Fitted { size: number; line: number; rows: string[]; top: number; area: Box }

/** Greedy line breaking exactly as the browser does it with word-break: keep-all and overflow-wrap: anywhere. */
function breakRows(text: string, width: (s: string) => number, room: number): { rows: string[]; cut: boolean } {
  const rows: string[] = []; let row = '', cut = false;
  for (const word of text.split(' ')) {
    const both = row ? `${row} ${word}` : word;
    if (width(both) <= room) { row = both; continue; }
    if (row) rows.push(row);
    row = '';
    for (const l of letters(word)) {
      if (row && width(row + l) > room) { rows.push(row); row = ''; cut = true; }
      row += l;
    }
  }
  if (row) rows.push(row);
  return { rows, cut };
}

/** Largest letters with which the text fills the writing area. Sizes are parts of the paper's width. */
export function fitText(text: string, g: CanvasRenderingContext2D, form: LineForm): Fitted {
  const { area, largest, smallest } = planOf(form);
  g.font = HAND.font.replace('#', '100');
  const known = new Map<string, number>();
  const width = (s: string) => { let w = known.get(s); if (w === undefined) known.set(s, w = g.measureText(s).width / 100); return w; };
  const words = tidy(text); let best: Fitted | undefined, fallback: Fitted | undefined;
  for (let size = largest; size >= smallest; size -= form === 'memo' ? 0.0025 : 0.00125) {
    const room = area.w / size, { rows, cut } = breakRows(words, width, room), line = size * LEADING, high = rows.length * line;
    if (high > area.h) continue;
    // a row that only just fits could break differently in the text box: use the next size
    if (breakRows(words, width, room * 0.985).rows.join('\n') !== rows.join('\n')) continue;
    const fitted = { size, line, rows, top: area.y + (area.h - high) * 0.42, area };
    if (cut) { fallback ??= fitted; if (size < fallback.size * 0.72) break; continue; }
    // rather a little smaller than a word cut in two or a last word all by itself
    best ??= fitted; if (size < best.size * 0.75) break;
    if (rows.length === 1 || width(rows.at(-1)!) > Math.max(...rows.map(width)) * 0.34) return fitted;
  }
  return best ?? fallback ?? { size: smallest, line: smallest * LEADING, rows: breakRows(words, width, area.w / smallest).rows, top: area.y, area };
}

/** The rows of the text as boxes, for finding places beside them. */
export function rowBoxes(t: Fitted, g: CanvasRenderingContext2D): Box[] {
  g.font = HAND.font.replace('#', '100');
  return t.rows.map((r, i) => ({ x: t.area.x, y: t.top + t.line * i, w: g.measureText(r).width / 100 * t.size, h: t.line }));
}

/** Where the topics of a line stand, in paper widths. One that is broken over two rows gives two boxes. */
export function tagBoxes(draft: Draft, g: CanvasRenderingContext2D, t = fitText(draft.text, g, draft.form)): (Box & { topic: string })[] {
  const words = tidy(draft.text), tags = topicsIn(words, KNOWN); let at = 0; g.font = HAND.font.replace('#', '100');
  const wide = (s: string) => g.measureText(s).width / 100 * t.size;
  return t.rows.flatMap((row, i) => {
    const from = words.indexOf(row, at); at = from + row.length;
    return tags.filter(a => a.from < at && a.to > from).map(a => {
      const x = wide(row.slice(0, Math.max(0, a.from - from)));
      return { topic: a.topic, x: t.area.x + x, y: t.top + t.line * i, w: wide(row.slice(0, a.to - from)) - x, h: t.line };
    });
  });
}

export interface FaceArt { seals: HTMLImageElement; sheets: HTMLImageElement; stamp: HTMLImageElement; band: HTMLImageElement; pictures: Pictures }
export async function loadFaceArt(base: string): Promise<FaceArt> {
  const load = async (name: string) => { const i = new Image(); i.src = `${base}art/${name}.webp`; await i.decode(); return i; };
  const [seals, sheets, stamp, band, stickers] = await Promise.all(['seals', 'sheets', 'stamp', 'band', 'stickers'].map(load));
  return { seals, sheets, stamp, band, pictures: new Pictures(stickers) };
}

/** Writes or outlines the rows exactly where the text box on the desk has them. */
function eachRow(g: CanvasRenderingContext2D, t: Fitted, px: number, draw: (row: string, x: number, y: number) => void) {
  g.font = HAND.font.replace('#', String(t.size * px)); g.textBaseline = 'alphabetic';
  const m = g.measureText('한'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
  t.rows.forEach((r, i) => draw(r, t.area.x * px, (t.top + t.line * i) * px + (t.line * px - up - down) / 2 + up));
}

/** On dark paper, or where a piece lies below it, the red seal needs a slip of undyed hanji to be seen. */
export function needsSlip(draft: Draft, pictures: Pictures): boolean {
  if (draft.form === 'postcard') return false;                 // has its stamp
  const { seal } = planOf(draft.form), high = tall(draft.form);
  return paperOf(draft.paper).dark || draft.stickers.some(p => {
    const half = halfBox(p.size, p.rot, pictures.ratio(p.kind));
    return Math.abs(p.x - seal.x) < half.w + seal.size * 0.4 && Math.abs(p.y * high - seal.y) < half.h + seal.size * 0.4;
  });
}

/**
 * Everything below the words: what is printed on the paper, and the pieces. The canvas is larger than the paper by
 * MARGIN on every side, because pieces may stick out. Around the words the pieces are cut away, so that every word
 * stays readable, whatever lies under it. `held` = the piece in the hand; it floats a little.
 */
export function drawPieces(c: HTMLCanvasElement, px: number, draft: Draft, t: Fitted, art: FaceArt, held?: { piece: Sticker; lift: number }) {
  const high = tall(draft.form), w = Math.round((1 + 2 * MARGIN) * px), h = Math.round((high + 2 * MARGIN) * px);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(1, 0, 0, 1, MARGIN * px, MARGIN * px);
  for (const p of draft.stickers) {
    const picture = art.pictures.of(p.kind); if (!picture) continue;
    const lift = held?.piece === p ? held.lift : 0;
    g.save(); g.translate(p.x * px, (p.y * high - lift * 0.012) * px); g.rotate(p.rot);
    g.shadowColor = `rgba(40,20,12,${0.5 - lift * 0.18})`; g.shadowBlur = px * (0.008 + lift * 0.03); g.shadowOffsetX = px * (0.002 + lift * 0.008); g.shadowOffsetY = px * (0.005 + lift * 0.022);
    paint(g, picture, p.size * px * (1 + lift * 0.06)); g.restore();
  }
  g.save(); g.globalCompositeOperation = 'destination-out'; g.lineJoin = 'round'; g.lineWidth = 2 * px * (0.0055 + 0.045 * t.size);
  eachRow(g, t, px, (r, x, y) => g.strokeText(r, x, y));
  g.restore();
  if (draft.form !== 'postcard') return;
  const { seal } = planOf('postcard');
  g.save(); g.globalCompositeOperation = 'destination-over';   // the print of the postcard lies below the pieces
  const print = () => {
    g.drawImage(art.stamp, (seal.x - STAMP / 2) * px, (seal.y - STAMP / 2) * px, STAMP * px, STAMP * px);
    g.drawImage(art.band, BAND.x * px, BAND.y * px, BAND.w * px, BAND.h * px);
  };
  print();                                                     // once more for the shadow, which now comes to lie below the first
  g.shadowColor = 'rgba(40,20,12,.4)'; g.shadowBlur = px * 0.005; g.shadowOffsetY = px * 0.003; print();
  g.restore();
}

/** A torn bit of undyed hanji, so that the red seal also shows on dark and red paper. */
function slip(sheets: HTMLImageElement, cell: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = cell; const g = c.getContext('2d')!;
  const draw = () => g.drawImage(sheets, SLIP % 4 * cell, Math.floor(SLIP / 4) * cell, cell, cell, 0, 0, cell, cell);
  draw(); g.globalCompositeOperation = 'multiply'; g.fillStyle = SLIP_COLOR; g.fillRect(0, 0, cell, cell);
  g.globalCompositeOperation = 'destination-in'; draw();
  return c;
}

/** Everything that is on an own paper of `px` pixels width. The picture is larger than the paper by MARGIN (in paper widths) on every side. */
export function paintFace(draft: Draft, art: FaceArt, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, { seal } = planOf(draft.form), t = fitText(draft.text, g, draft.form);
  drawPieces(c, px, draft, t, art);
  g.fillStyle = paperOf(draft.paper).dark ? PEN.light : PEN.dark;
  eachRow(g, t, px, (r, x, y) => g.fillText(r, x, y));
  // a topic is underlined, on the desk as well (.marks u)
  g.strokeStyle = g.fillStyle; g.lineCap = 'round'; g.lineWidth = t.size * px * 0.05;
  for (const b of tagBoxes(draft, g, t)) { const y = (b.y + b.h * 0.93) * px; g.beginPath(); g.moveTo(b.x * px, y); g.quadraticCurveTo((b.x + b.w / 2) * px, y + b.h * px * 0.035, (b.x + b.w) * px, y - b.h * px * 0.01); g.stroke(); }

  const mind = MINDS.findIndex(x => x.key === draft.mind);
  if (mind >= 0) {
    const s = seal.size * px;
    g.save(); g.translate(seal.x * px, seal.y * px); g.rotate(seal.turn);
    if (needsSlip(draft, art.pictures)) {
      const cell = art.sheets.naturalWidth / 4, w = s * 1.16 / 0.8;
      g.shadowColor = 'rgba(30,15,10,.45)'; g.shadowBlur = px * 0.012; g.shadowOffsetY = px * 0.006;
      g.drawImage(slip(art.sheets, cell), -w / 2, -w / 2, w, w);
      g.shadowColor = 'transparent';
    }
    const cell = art.seals.naturalHeight;
    g.drawImage(art.seals, mind * cell, 0, cell, cell, -s / 2, -s / 2, s, s);
    g.restore();
  }
  return c;
}

export function drawFace(draft: Draft, art: FaceArt): CanvasTexture {
  const c = paintFace(draft, art, planOf(draft.form).px);
  const tex = new CanvasTexture(c);
  tex.colorSpace = NoColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
  tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter;
  return tex;
}

// The written side of a visitor's own paper: words and mood seal, drawn once into a small picture that the
// paper shader lays over the sheet. The desk shows the same thing with ordinary HTML, so both take every
// measure from here. Later decorations (stickers, a photo) are drawn in `drawFace` as well.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import { letters, MINDS, paperOf, tidy, type Draft } from '../line';
import { HANDS } from './ink';

/** The visitor's hand. */
export const HAND = HANDS[1];
/** Places on the paper as parts of its width, y down. Seal: centre and size. */
export const AREA = { x: 0.1, y: 0.18, w: 0.8, h: 0.56 }, SEAL = { x: 0.815, y: 0.82, size: 0.21, turn: 0.05 };
export const SLIP_COLOR = '#fdf0d8';
export const PEN = { light: '#fdf6e6', dark: '#221b24' };
/** kind of paper = cell of public/art/sheets.webp; 6 is the torn slip under a seal on dark paper */
export const OWN_SHEET = 0, SLIP = 6;
const LARGEST = 0.2, SMALLEST = 0.06, LEADING = 0.98;

export interface Fitted { size: number; line: number; rows: string[]; top: number }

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
export function fitText(text: string, g: CanvasRenderingContext2D): Fitted {
  g.font = HAND.font.replace('#', '100');
  const known = new Map<string, number>();
  const width = (s: string) => { let w = known.get(s); if (w === undefined) known.set(s, w = g.measureText(s).width / 100); return w; };
  const words = tidy(text); let best: Fitted | undefined, fallback: Fitted | undefined;
  for (let size = LARGEST; size >= SMALLEST; size -= 0.0025) {
    const room = AREA.w / size, { rows, cut } = breakRows(words, width, room), line = size * LEADING, high = rows.length * line;
    if (high > AREA.h) continue;
    // a row that only just fits could break differently in the text box: use the next size
    if (breakRows(words, width, room * 0.985).rows.join('\n') !== rows.join('\n')) continue;
    const fitted = { size, line, rows, top: AREA.y + (AREA.h - high) * 0.42 };
    if (cut) { fallback ??= fitted; if (size < fallback.size * 0.72) break; continue; }
    // rather a little smaller than a word cut in two or a last word all by itself
    best ??= fitted; if (size < best.size * 0.75) break;
    if (rows.length === 1 || width(rows.at(-1)!) > Math.max(...rows.map(width)) * 0.34) return fitted;
  }
  return best ?? fallback ?? { size: SMALLEST, line: SMALLEST * LEADING, rows: breakRows(words, width, AREA.w / SMALLEST).rows, top: AREA.y };
}

export interface FaceArt { seals: HTMLImageElement; sheets: HTMLImageElement }
export async function loadFaceArt(base: string): Promise<FaceArt> {
  const load = async (url: string) => { const i = new Image(); i.src = url; await i.decode(); return i; };
  const [seals, sheets] = await Promise.all([load(`${base}art/seals.webp`), load(`${base}art/sheets.webp`)]);
  return { seals, sheets };
}

const PX = 512;                                   // on the wall; the paper in the hand is drawn larger

/** A torn bit of undyed hanji, so that the red seal also shows on dark and red paper. */
function slip(sheets: HTMLImageElement, cell: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = cell; const g = c.getContext('2d')!;
  const draw = () => g.drawImage(sheets, SLIP % 4 * cell, Math.floor(SLIP / 4) * cell, cell, cell, 0, 0, cell, cell);
  draw(); g.globalCompositeOperation = 'multiply'; g.fillStyle = SLIP_COLOR; g.fillRect(0, 0, cell, cell);
  g.globalCompositeOperation = 'destination-in'; draw();
  return c;
}

/** Everything that is on an own paper, `PX` pixels wide. */
export function paintFace(draft: Draft, art: FaceArt, PX: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = c.height = PX;
  const g = c.getContext('2d')!, paper = paperOf(draft.paper), t = fitText(draft.text, g);
  g.font = HAND.font.replace('#', String(t.size * PX)); g.textBaseline = 'alphabetic';
  g.fillStyle = paper.dark ? PEN.light : PEN.dark;
  const m = g.measureText('한'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
  t.rows.forEach((r, i) => g.fillText(r, AREA.x * PX, (t.top + t.line * i) * PX + (t.line * PX - up - down) / 2 + up));

  const mind = MINDS.findIndex(x => x.key === draft.mind);
  if (mind >= 0) {
    const s = SEAL.size * PX;
    g.save(); g.translate(SEAL.x * PX, SEAL.y * PX); g.rotate(SEAL.turn);
    if (paper.dark) {
      const cell = art.sheets.naturalWidth / 4, w = s * 1.16 / 0.8;
      g.shadowColor = 'rgba(30,15,10,.45)'; g.shadowBlur = PX * 0.012; g.shadowOffsetY = PX * 0.006;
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
  const c = paintFace(draft, art, PX);
  const tex = new CanvasTexture(c);
  tex.colorSpace = NoColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
  tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter;
  return tex;
}

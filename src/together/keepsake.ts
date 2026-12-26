// Photos on the visitor's own lines. A line goes to the server without them; how it really looks is kept here, in this browser only: its pieces under
// the id of the line, and the pictures in the drawer of the public pages (photo/album.ts).
import type { Sticker } from '../line';
import { Album } from '../photo/album';
import { PHOTO_KIND } from '../pieces';
import { own } from '../shared/client';

const NAME = 'saehae-public:photos';
export const album = new Album('saehae-public');
export const isPhoto = (s: Sticker) => s.kind.startsWith(PHOTO_KIND);

type Dressed = Record<string, Sticker[]>;
/** what counts once the browser has refused to keep something */
let memory: Dressed | undefined;
function read(): Dressed {
  if (memory) return memory;
  try {
    const all: unknown = JSON.parse(localStorage.getItem(NAME) ?? 'null'); if (!all || typeof all !== 'object') return {};
    return Object.fromEntries(Object.entries(all).filter(([, s]) => Array.isArray(s) && s.every(p => typeof p?.kind === 'string' && [p.x, p.y, p.size, p.rot].every(Number.isFinite))));
  } catch { return {}; }
}
function write(all: Dressed): boolean {
  try { if (Object.keys(all).length) localStorage.setItem(NAME, JSON.stringify(all)); else localStorage.removeItem(NAME); memory = undefined; return true; } catch { memory = all; return false; }
}

/** All pieces of an own line that has photos on it, in their order; undefined: it has none. */
export const dressed = (id: string): Sticker[] | undefined => read()[id];
/** false: only remembered until the page is closed */
export const keepDressed = (id: string, stickers: Sticker[]): boolean => write({ ...read(), [id]: stickers.map(s => ({ ...s })) });
/** What is still needed; lines that are not this browser's any more are forgotten. */
export function stillDressed(): { stickers: Sticker[] }[] {
  const all = read(), mine = new Set(own().map(o => o.id)), left = Object.entries(all).filter(([id]) => mine.has(id)); if (left.length < Object.keys(all).length) write(Object.fromEntries(left));
  return left.map(([, stickers]) => ({ stickers }));
}
/** The line is taken back: its photos go as well. */
export async function forgetPhotos(id: string) {
  const { [id]: gone, ...left } = read(); if (!gone) return;
  write(left); const needed = new Set(Object.values(left).flat().map(s => s.kind)); await album.remove(gone.filter(s => isPhoto(s) && !needed.has(s.kind)).map(s => s.kind.slice(PHOTO_KIND.length)));
}

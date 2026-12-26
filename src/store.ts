// Keeps the visitor's lines in this browser. Nothing is ever sent anywhere.
import type { Line } from './line';

const KEY = 'saehae-hanjul:lines', VERSION = 1;
type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

const isLine = (l: unknown): l is Line => {
  const o = l as Line;
  return !!o && typeof o.id === 'string' && typeof o.text === 'string' && typeof o.spot?.panel === 'string'
    && [o.spot.x, o.spot.y, o.spot.rot, o.at].every(Number.isFinite)
    && Array.isArray(o.stickers);
};

export class LineStore {
  /** lines in the order they were put up; also right when the browser refuses to keep them */
  lines: Line[] = [];
  constructor(private shelf: Shelf | undefined) { this.lines = this.read() ?? []; }

  /** false: the line is only there for this visit, the browser would not keep it */
  add(line: Line) { return this.change(all => [...all.filter(l => l.id !== line.id), line]); }
  remove(id: string) { return this.change(all => all.filter(l => l.id !== id)); }

  /** Reads again before writing, so that a second open tab does not lose its lines. */
  private change(edit: (all: Line[]) => Line[]): boolean {
    this.lines = edit(this.read() ?? this.lines);
    try {
      if (!this.shelf) return false;
      this.shelf.setItem(KEY, JSON.stringify({ version: VERSION, lines: this.lines }));
      return true;
    } catch { return false; }
  }

  /** undefined: nothing usable there */
  private read(): Line[] | undefined {
    try {
      const saved = JSON.parse(this.shelf?.getItem(KEY) ?? 'null');
      return Array.isArray(saved?.lines) ? saved.lines.filter(isLine) : undefined;
    } catch { return undefined; }
  }
}

/** localStorage, or undefined where the browser forbids even looking at it. */
export function browserShelf(): Shelf | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

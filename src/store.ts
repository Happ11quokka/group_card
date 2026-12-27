// Keeps the visitor's lines and stamps in this browser. Nothing is ever sent anywhere.
import type { Line } from './line';
import type { LineRef } from './ref';

const VERSION = 1;
type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

/** A list under one key of the browser's storage. */
class Kept<T> {
  protected all: T[];
  constructor(private shelf: Shelf | undefined, private name: string, private valid: (o: unknown) => o is T) { this.all = this.read() ?? []; }

  /** Reads again before writing, so that a second open tab does not lose anything. */
  protected change(edit: (all: T[]) => T[]): boolean {
    this.all = edit(this.read() ?? this.all);
    try {
      if (!this.shelf) return false;
      this.shelf.setItem(`saehae-hanjul:${this.name}`, JSON.stringify({ version: VERSION, [this.name]: this.all }));
      return true;
    } catch { return false; }
  }

  /** undefined: nothing usable there */
  private read(): T[] | undefined {
    try {
      const saved = JSON.parse(this.shelf?.getItem(`saehae-hanjul:${this.name}`) ?? 'null')?.[this.name];
      return Array.isArray(saved) ? saved.filter(this.valid) : undefined;
    } catch { return undefined; }
  }
}

const isLine = (l: unknown): l is Line => {
  const o = l as Line;
  return !!o && typeof o.id === 'string' && typeof o.text === 'string' && typeof o.spot?.panel === 'string'
    && [o.spot.x, o.spot.y, o.spot.rot, o.at].every(Number.isFinite)
    && Array.isArray(o.stickers);
};

export class LineStore extends Kept<Line> {
  constructor(shelf: Shelf | undefined) { super(shelf, 'lines', isLine); }
  /** lines in the order they were put up; also right when the browser refuses to keep them */
  get lines() { return this.all; }
  /** false: the line is only there for this visit, the browser would not keep it */
  add(line: Line) { return this.change(all => [...all.filter(l => l.id !== line.id), line]); }
  remove(id: string) { return this.change(all => all.filter(l => l.id !== id)); }
}

/** One "나도요" of this visitor. */
export interface Stamp { to: LineRef; at: number }
const isStamp = (s: unknown): s is Stamp => { const o = s as Stamp; return !!o && typeof o.to === 'string' && Number.isFinite(o.at); };

export class StampStore extends Kept<Stamp> {
  constructor(shelf: Shelf | undefined) { super(shelf, 'stamps', isStamp); }
  get stamps() { return this.all; }
  add(to: LineRef) { return this.change(all => [...all.filter(s => s.to !== to), { to, at: Date.now() }]); }
  remove(refs: LineRef[]) { return this.change(all => all.filter(s => !refs.includes(s.to))); }
}

/** localStorage, or undefined where the browser forbids even looking at it. */
export function browserShelf(): Shelf | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

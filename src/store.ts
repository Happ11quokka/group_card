// Keeps the visitor's lines, stamps and drafts in this browser. Nothing is ever sent anywhere.
import { capped, FORMS, MINDS, PAPERS, tidy, type Draft, type Line, type Sticker } from './line';
import { MOST, PHOTO_KIND } from './pieces';
import type { LineRef } from './ref';

const VERSION = 1;
type Shelf = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>;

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

/**
 * What is being written and not up yet, so that a reload or a phone that closes the page does not take it away. One draft for
 * each `place` where one writes. Photos are not in it: they are kept only once a line hangs.
 */
export class DraftStore {
  constructor(private shelf: Shelf | undefined, private name = 'saehae-hanjul:drafts') {}

  private read(): Record<string, unknown> {
    try { const all = JSON.parse(this.shelf?.getItem(this.name) ?? 'null'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; }
  }

  /** undefined: nothing was left there */
  get(place: string): Draft | undefined {
    const d = this.read()[place] as Partial<Draft> | undefined; if (!d || typeof d !== 'object' || typeof d.text !== 'string') return undefined;
    const known = <T extends { key: string }>(all: T[], key: unknown) => all.find(o => o.key === key)?.key as T['key'] | undefined;
    return {
      mind: known(MINDS, d.mind), form: d.form && d.form in FORMS ? d.form : 'memo', paper: known(PAPERS, d.paper) ?? 'yellow', text: capped(d.text), topics: [],
      ...(typeof d.replyTo === 'string' ? { replyTo: d.replyTo } : {}),
      stickers: Array.isArray(d.stickers) ? d.stickers.filter((s: Sticker | null) => typeof s?.kind === 'string' && [s.x, s.y, s.size, s.rot].every(Number.isFinite)).slice(0, MOST) : [],
    };
  }

  /** Without a draft, or with one that has nothing in it, the place is empty again. */
  put(place: string, draft?: Draft) {
    const all = this.read(), stickers = draft?.stickers.filter(s => !s.kind.startsWith(PHOTO_KIND)) ?? [];
    if (draft && (tidy(draft.text) || draft.mind || draft.replyTo || stickers.length)) { const { mind, form, paper, text, replyTo } = draft; all[place] = { mind, form, paper, text, replyTo, stickers }; }
    else if (place in all) delete all[place]; else return;
    try { if (Object.keys(all).length) this.shelf?.setItem(this.name, JSON.stringify(all)); else this.shelf?.removeItem?.(this.name); } catch { /* then only until the page is closed */ }
  }
}

/** localStorage, or undefined where the browser forbids even looking at it. */
export function browserShelf(): Shelf | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

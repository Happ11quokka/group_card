// The visitor's photos: read from a file, made small, cut out, kept in this browser. Nothing here sends anything
// anywhere. What is kept is painted anew from the picture alone, so place, camera and time of the photo are gone.
import type { Draft } from '../line';
import { PHOTO_KIND } from '../pieces';
import { RIM, type Picture, type Pictures } from '../wall/pictures';
import { LONGEST, RIM_PART, type Cut, type Pixels } from './cut';
import type { Answer, Ask } from './worker';

export const photoKind = (key: string) => PHOTO_KIND + key;
/** Longer side in px of what the cutting works on. */
const WORK = 1600;
/** No word from the worker for so long: it will not come any more. */
const SILENCE = 60_000;
/** The model leaves the memory again when it has had nothing to do for so long. */
const REST = 12_000;

/** Something a visitor can do something about; `message` is plain Korean. */
export class Trouble extends Error {}

/** One photo that has been opened. */
export interface Shot { /** key of the whole photo with a white border, and of the cut-out */ whole: string; cut?: string; pixels?: Pixels; /** the cut-out has probably gone wrong */ doubt?: boolean }

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const picture = (image: HTMLCanvasElement | HTMLImageElement, w: number, h: number): Picture => ({ name: '내 사진', ratio: w / h, image });
const fresh = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** Keys of all photos of a line: the one it is made of and those stuck onto it. */
export const photosOf = (d: Pick<Draft, 'photo' | 'stickers'>) => [...new Set([...(d.photo ? [d.photo] : []), ...d.stickers.filter(s => s.kind.startsWith(PHOTO_KIND)).map(s => s.kind.slice(PHOTO_KIND.length))])];

/** Reads a picture file upright and not larger than needed. */
async function read(file: Blob): Promise<HTMLCanvasElement> {
  const img = new Image(), url = URL.createObjectURL(file); img.src = url;
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; });
    const { naturalWidth: w, naturalHeight: h } = img; if (!w || !h) throw new Error('empty');
    const k = Math.min(1, WORK / Math.max(w, h)), c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = c.getContext('2d', { willReadFrequently: true })!;
    // off the page's thread where the browser can; the older way does the same, but the page stands still for a moment
    const small = await createImageBitmap(img, { resizeWidth: c.width, resizeHeight: c.height, resizeQuality: 'high' }).catch(() => undefined);
    g.imageSmoothingQuality = 'high'; g.drawImage(small ?? img, 0, 0, c.width, c.height); small?.close();
    return c;
  } catch {
    const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test((file as File).name ?? '');
    throw new Trouble(heic ? '이 브라우저는 아이폰 사진 형식(HEIC)을 열지 못해요. 아이폰에서 바로 올리거나, JPG로 바꾼 사진을 골라 주세요.' : '이 파일은 사진으로 열 수 없어요. JPG나 PNG 사진을 골라 주세요.');
  } finally { URL.revokeObjectURL(url); }
}

/** The whole photo like a print with a white border. */
function print(from: HTMLCanvasElement): HTMLCanvasElement {
  const k = Math.min(1, LONGEST * (1 - 2 * RIM_PART) / Math.max(from.width, from.height)), w = Math.max(1, Math.round(from.width * k)), h = Math.max(1, Math.round(from.height * k)), rim = Math.round(Math.max(w, h) * RIM_PART / (1 - 2 * RIM_PART));
  const c = canvas(w + 2 * rim, h + 2 * rim), g = c.getContext('2d')!; g.fillStyle = RIM; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(from, rim, rim, w, h); return c;
}

export class Photos {
  private worker?: Worker; private rest = 0; private asked = 0;
  private waiting = new Map<number, { done(cut?: Cut): void; failed(e: Error): void }>(); private silence = 0;
  /** 0..1 while the model is being fetched, 1 when it is there */
  loaded = 0; onLoaded?: () => void;

  constructor(private pictures: Pictures, private album: Album) {}

  /** The model starts to load. Call it when somebody is about to choose a photo, not before. */
  prepare() { try { this.start().postMessage('prepare' satisfies Ask); this.tire(); } catch { /* told when it is needed */ } }

  /** Opens a photo; from then on the whole of it can be used. Throws `Trouble`. */
  async open(file: Blob): Promise<Shot> {
    const c = await read(file), whole = `${fresh()}-whole`, p = print(c);
    this.pictures.add(photoKind(whole), picture(p, p.width, p.height));
    return { whole, pixels: c.getContext('2d')!.getImageData(0, 0, c.width, c.height) };
  }

  /** Cuts the subject out. True: `shot.cut` is there. False: nothing was found that stands out. Throws when it cannot be done. */
  async cut(shot: Shot): Promise<boolean> {
    if (shot.cut) return true; if (!shot.pixels) return false;
    const { width, height, data } = shot.pixels, id = ++this.asked;
    const done = await new Promise<Cut | undefined>((ok, no) => {
      const worker = this.start(); this.waiting.set(id, { done: ok, failed: no }); this.listen();
      worker.postMessage({ id, photo: { width, height, data } } satisfies Ask);
    });
    if (!done) return false;
    const c = canvas(done.width, done.height), key = shot.whole.replace(/whole$/, 'cut');
    c.getContext('2d')!.putImageData(new ImageData(done.data as Uint8ClampedArray<ArrayBuffer>, done.width, done.height), 0, 0);
    this.pictures.add(photoKind(key), picture(c, done.width, done.height)); shot.cut = key; shot.doubt = done.doubt; shot.pixels = undefined; return true;
  }

  // ---- the worker
  private start(): Worker {
    clearTimeout(this.rest); if (this.worker) return this.worker;
    const w = this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (this.waiting.size) this.listen();
      if ('loaded' in data || 'ready' in data) { this.loaded = 'ready' in data ? 1 : Math.min(0.99, data.loaded); this.onLoaded?.(); if (!this.waiting.size) this.tire(); return; }
      const one = this.waiting.get(data.id); this.waiting.delete(data.id); if (!this.waiting.size) { clearTimeout(this.silence); this.tire(); }
      if ('failed' in data) { one?.failed(new Error(data.failed)); if (!this.waiting.size) this.stop('failed'); } else one?.done(data.cut);
    };
    w.onerror = e => { e.preventDefault(); this.stop(e.message || 'worker'); };
    return w;
  }
  private listen() { clearTimeout(this.silence); this.silence = window.setTimeout(() => this.stop('slow'), SILENCE); }
  /** Nobody waits for it: it ends after a rest. One that is still loading has longer, counted from its last word, in case the download has failed. */
  private tire() { clearTimeout(this.rest); this.rest = window.setTimeout(() => { if (!this.waiting.size) this.stop('rest'); }, this.loaded === 1 ? REST : SILENCE); }
  /** Ends the worker; whatever still waits for it has failed. */
  private stop(why: string) {
    clearTimeout(this.silence); clearTimeout(this.rest); this.worker?.terminate(); this.worker = undefined; this.loaded = 0;
    const all = [...this.waiting.values()]; this.waiting.clear(); all.forEach(w => w.failed(new Error(why)));
  }

  // ---- kept in this browser
  /** Keeps the photos of a line. False: there is no room, they are only there for this visit. */
  async keep(line: Pick<Draft, 'photo' | 'stickers'>): Promise<boolean> {
    const all = await Promise.all(photosOf(line).map(async key => {
      const p = this.pictures.of(photoKind(key)); if (!p) return false;
      for (const longest of [LONGEST, 512]) { const file = await pack(p, longest); if (file && await this.album.put(key, file)) return true; }
      return false;
    }));
    return all.every(Boolean);
  }
  /** Throws away the photos of a line, except those that other lines still show. They stay in sight until the page is closed. */
  forget(line: Pick<Draft, 'photo' | 'stickers'>, others: Pick<Draft, 'photo' | 'stickers'>[]) {
    const needed = new Set(others.flatMap(photosOf)); return this.album.remove(photosOf(line).filter(k => !needed.has(k)));
  }
  /** Makes the kept photos of these lines known, and throws away all others. */
  async load(lines: Pick<Draft, 'photo' | 'stickers'>[]) {
    const needed = new Set(lines.flatMap(photosOf)); if (!needed.size && !await this.album.exists()) return;
    await Promise.all([...needed].map(async key => {
      const file = await this.album.get(key); if (!file) return;
      const img = new Image(), url = URL.createObjectURL(file); img.src = url;
      try { await img.decode(); this.pictures.add(photoKind(key), picture(img, img.naturalWidth, img.naturalHeight)); } catch { /* left out */ } finally { URL.revokeObjectURL(url); }
    }));
    await this.album.sweep(needed);
  }
}

/** Painted anew and packed. A cut-out needs its empty background: WebP, or PNG where the browser cannot write that. */
async function pack({ image }: Picture, longest: number): Promise<Blob | undefined> {
  const { width, height } = image as HTMLCanvasElement | HTMLImageElement, k = Math.min(1, longest / Math.max(width, height));
  const c = canvas(Math.round(width * k), Math.round(height * k)), g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, c.width, c.height);
  const whole = g.getImageData(0, 0, 1, 1).data[3] === 255;                      // the corner of a cut-out is always empty
  return new Promise(done => c.toBlob(b => done(b ?? undefined), whole ? 'image/jpeg' : 'image/webp', 0.88));
}

/** A drawer of picture files under keys in IndexedDB; every call works, or says that it did not. */
export class Album {
  private opened?: Promise<IDBDatabase>;
  private name = 'saehae-hanjul'; private drawer = 'photos';

  async exists() { try { return !indexedDB.databases || (await indexedDB.databases()).some(d => d.name === this.name); } catch { return false; } }

  private open() {
    return this.opened ??= new Promise<IDBDatabase>((ok, no) => {
      const r = indexedDB.open(this.name, 1); r.onupgradeneeded = () => { r.result.createObjectStore(this.drawer); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.opened = undefined; }; ok(r.result); }; r.onerror = r.onblocked = () => no(r.error);
    }).catch(e => { this.opened = undefined; throw e; });
  }
  private async run<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await this.open();
    return new Promise((ok, no) => {
      const t = db.transaction(this.drawer, mode), r = what(t.objectStore(this.drawer));
      t.oncomplete = () => ok(r ? r.result : undefined); t.onabort = t.onerror = () => no(t.error);
    });
  }

  // bytes, not a Blob: some versions of Safari lose Blobs that are kept
  async put(key: string, file: Blob): Promise<boolean> {
    try { const bytes = await file.arrayBuffer(); await this.run('readwrite', s => s.put({ type: file.type, bytes }, key)); return true; } catch { return false; }
  }
  async get(key: string): Promise<Blob | undefined> {
    try { const f = await this.run<{ type: string; bytes: ArrayBuffer }>('readonly', s => s.get(key)); return f && new Blob([f.bytes], { type: f.type }); } catch { return undefined; }
  }
  async remove(keys: string[]) { try { if (keys.length) await this.run('readwrite', s => { keys.forEach(k => s.delete(k)); }); } catch { /* gone at the next visit */ } }
  async sweep(needed: Set<string>) { try { const all = await this.run('readonly', s => s.getAllKeys()); await this.remove((all ?? []).map(String).filter(k => !needed.has(k))); } catch { /* next time */ } }
}

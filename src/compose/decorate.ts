// Decorating the paper on the desk: pieces are moved, turned, sized and taken off with one finger, two fingers,
// buttons or keys. It knows nothing about what a piece shows, so photos (#10) work like the drawn stickers.
import type { Draft, Sticker } from '../line';
import { freePlace, halfBox, keepOn, MARGIN, MOST, placeInWords, snap, tall, usualSize, type Box } from '../pieces';
import { drawPieces, type FaceArt, type Fitted } from '../wall/face';
import { josa } from './josa';

interface Hooks {
  /** the words as they stand on the paper right now, and everything a new piece should not cover */
  words(): { text: Fitted; taken: Box[] };
  /** pieces have changed, or another one is picked */
  changed(): void;
  /** seen and heard: why a piece cannot be added */
  refuse(text: string): void;
  say(text: string): void;
  calm(): boolean;
}

/** A finger or the mouse: where it is, in paper widths from the upper left corner of the paper. */
interface Point { x: number; y: number }
interface Hold { piece: Sticker; by: 'body' | 'knob'; fingers: Map<number, Point>; from: Map<number, Point>; at: Sticker; moved: boolean; fresh?: boolean }

const KEYS = '화살표로 옮기고, 더하기와 빼기로 크기를 바꾸고, 대괄호로 돌리고, 딜리트로 떼요.';
const STEP = 0.03, TURN = Math.PI / 12, GROW = 1.14;

export class Decorator {
  private canvas = document.createElement('canvas'); private layer = document.createElement('div'); private knob = document.createElement('span');
  private draft!: Draft; private chosen?: Sticker; private hold?: Hold;
  private boxes = new Map<Sticker, HTMLButtonElement>(); private corner = [1, 1];
  private lift = 0; private raised?: Sticker; private frame = 0;

  constructor(private paper: HTMLElement, below: HTMLElement, private art: FaceArt, private hooks: Hooks) {
    this.canvas.className = 'pieces-drawn'; this.canvas.setAttribute('aria-hidden', 'true');
    // role=application: screen readers hand the arrow keys on to us here
    this.layer.className = 'pieces'; this.layer.setAttribute('role', 'application'); this.layer.setAttribute('aria-label', '종이에 붙인 스티커');
    this.knob.className = 'knob'; this.knob.setAttribute('aria-hidden', 'true');
    this.knob.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12a7 7 0 0 1 12-5l2 2M19 4v5h-5M19 12a7 7 0 0 1-12 5l-2-2M5 20v-5h5"/></svg>';
    below.after(this.canvas); paper.append(this.layer);
    this.layer.addEventListener('pointerdown', e => {
      const piece = [...this.boxes].find(([, b]) => b.contains(e.target as Node))?.[0]; if (!piece || this.hold) return;
      this.grab(e, piece, this.knob.contains(e.target as Node) ? 'knob' : 'body');
    });
    // a second finger may come down anywhere on the paper
    paper.addEventListener('pointerdown', e => {
      const h = this.hold; if (!h || h.fingers.has(e.pointerId) || h.fingers.size > 1) return;
      e.preventDefault(); e.stopPropagation(); h.by = 'body'; h.fingers.set(e.pointerId, this.point(e)); this.anew(h);
    }, true);
    addEventListener('pointermove', e => this.follow(e));
    for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, e => this.letGo(e));
    this.layer.addEventListener('keydown', e => this.key(e));
    this.layer.addEventListener('focusin', e => { const p = [...this.boxes].find(([, b]) => b === e.target)?.[0]; if (p && p !== this.chosen) this.pick(p); });
  }

  get picked() { return this.chosen; }
  get holding() { return !!this.hold; }

  /** The draft whose pieces are shown and changed from now on. */
  use(draft: Draft) { this.draft = draft; this.hold = undefined; this.raised = undefined; this.pick(undefined); }

  // ---- what buttons, keys and later tickets call
  /** Sticks a new piece where the least is in its way. False: no more room. */
  add(kind: string): boolean {
    const piece = this.make(kind); if (!piece) return false;
    this.draft.stickers.push(piece); this.pick(piece); this.settle(piece);
    this.hooks.say(`${josa(this.name(piece), '을', '를')} ${placeInWords(piece)}에 붙였어요. ${KEYS}`);
    return true;
  }

  /** Pulls a new piece out of the drawer under a finger that is already down. */
  pull(kind: string, e: PointerEvent): boolean {
    const piece = this.make(kind); if (!piece) return false;
    const p = this.point(e); Object.assign(piece, { x: p.x, y: p.y / this.high }); this.draft.stickers.push(piece);
    this.pick(piece); this.start(e, piece, 'body'); this.hold!.fresh = true; this.follow(e); return true;
  }

  move(dx: number, dy: number) { this.change(p => ({ ...p, x: p.x + dx, y: p.y + dy / this.high }), p => `${josa(placeInWords(p), '으로', '로')} 옮겼어요.`); }
  turn(by: number) { this.change(p => ({ ...p, rot: snap(p.rot + by) }), p => `${Math.round(p.rot * 180 / Math.PI) || 0}도 돌아가 있어요.`); }
  grow(by: number) { this.change(p => ({ ...p, size: p.size * by }), (p, was) => p.size === was.size ? (by > 1 ? '더 크게는 안 돼요.' : '더 작게는 안 돼요.') : by > 1 ? '크게 했어요.' : '작게 했어요.'); }
  bigger() { this.grow(GROW); } smaller() { this.grow(1 / GROW); }
  left() { this.turn(-TURN); } right() { this.turn(TURN); }

  remove() {
    const p = this.chosen; if (!p) return;
    const i = this.draft.stickers.indexOf(p); this.draft.stickers.splice(i, 1); this.hold = undefined;
    const next = this.draft.stickers[Math.min(i, this.draft.stickers.length - 1)], keyboard = this.layer.contains(document.activeElement);
    this.pick(undefined); this.hooks.say(`${josa(this.name(p), '을', '를')} 떼어 냈어요.`);
    if (keyboard) { if (next) this.boxes.get(next)!.focus({ preventScroll: true }); else this.paper.closest('.desk')?.querySelector<HTMLElement>('.set:not([hidden]) button')?.focus({ preventScroll: true }); }
  }

  pick(piece: Sticker | undefined) { this.chosen = piece; this.corner = [1, 1]; this.show(); this.hooks.changed(); }

  // ---- drawing
  /** Call it when words, paper or pieces have changed. */
  show() {
    if (!this.draft || !this.paper.offsetWidth) return;
    const { text } = this.hooks.words(), px = this.paper.offsetWidth;
    drawPieces(this.canvas, Math.round(px * Math.min(2, devicePixelRatio)), this.draft, text, this.art, this.raised && { piece: this.raised, lift: this.lift }, true);
    this.canvas.style.left = this.canvas.style.top = `${-MARGIN * px}px`;
    this.canvas.style.width = `${(1 + 2 * MARGIN) * px}px`; this.canvas.style.height = `${(this.high + 2 * MARGIN) * px}px`;
    this.outline();
  }

  /** One real button over every piece. */
  private outline() {
    const all = this.draft.stickers, high = this.high;
    for (const [p, b] of this.boxes) if (!all.includes(p)) { b.remove(); this.boxes.delete(p); }
    all.forEach(p => {
      let b = this.boxes.get(p);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'piece'; b.setAttribute('aria-description', KEYS); this.boxes.set(p, b); this.layer.append(b); }
      const ratio = this.art.pictures.ratio(p.kind), label = `${this.name(p)}, ${placeInWords(p)}`;
      if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
      b.style.cssText = `left:${p.x * 100}%;top:${p.y * 100}%;width:${p.size * Math.min(1, ratio) * 100}%;height:${p.size * Math.min(1, 1 / ratio) / high * 100}%;transform:translate(-50%,-50%) rotate(${p.rot}rad);z-index:${all.indexOf(p) + (p === this.chosen ? 99 : 1)}`;
      b.setAttribute('aria-pressed', String(p === this.chosen));
    });
    const b = this.chosen && this.boxes.get(this.chosen); if (!b) { this.knob.remove(); return; }
    if (this.knob.parentElement !== b) b.append(this.knob);
    if (!this.hold) this.corner = this.reachable(this.chosen!);
    this.knob.style.left = this.corner[0] > 0 ? '100%' : '0'; this.knob.style.top = this.corner[1] > 0 ? '100%' : '0';
    this.knob.style.transform = `translate(-50%, -50%) translate(${this.corner[0] * 12}px, ${this.corner[1] * 12}px)`;
  }

  /** The corner for the knob: lower right, unless that is off the screen or on the names of the steps. */
  private reachable(p: Sticker): number[] {
    const r = this.frameOf(), { w, h } = this.corners(p), c = Math.cos(p.rot), s = Math.sin(p.rot), room = visualViewport?.height ?? innerHeight;
    const steps = [...this.paper.closest('.desk')!.querySelectorAll('.tabs button')].map(b => b.getBoundingClientRect()), near = 19;
    return [[1, 1], [1, -1], [-1, 1], [-1, -1]].find(([a, b]) => {
      const x = a * (w * r.px + 12), y = b * (h * r.px + 12), at = { x: r.x + (p.x - 0.5) * r.px + x * c - y * s, y: r.y + (p.y - 0.5) * this.high * r.px + x * s + y * c };
      return at.x > 22 && at.x < innerWidth - 22 && at.y > 22 && at.y < room - 22
        && steps.every(s => at.x < s.left - near || at.x > s.right + near || at.y < s.top - near || at.y > s.bottom + near);
    }) ?? [1, 1];
  }
  private corners(p: Sticker) { return halfBox(p.size, 0, this.art.pictures.ratio(p.kind)); }

  // ---- fingers
  private grab(e: PointerEvent, piece: Sticker, by: Hold['by']) {
    if (e.button) return;
    e.preventDefault(); e.stopPropagation();
    // what one touches comes to the top
    const all = this.draft.stickers; all.push(...all.splice(all.indexOf(piece), 1));
    (document.activeElement as HTMLElement | null)?.blur();
    this.pick(piece); this.start(e, piece, by);
  }
  private start(e: PointerEvent, piece: Sticker, by: Hold['by']) {
    const p = this.point(e); this.hold = { piece, by, fingers: new Map([[e.pointerId, p]]), from: new Map(), at: piece, moved: false }; this.anew(this.hold);
    this.paper.closest('.desk')?.classList.add('holding'); this.raise(piece, 1);
  }
  private anew(h: Hold) { h.from = new Map(h.fingers); h.at = { ...h.piece }; }

  private follow(e: PointerEvent) {
    const h = this.hold; if (!h?.fingers.has(e.pointerId)) return;
    h.fingers.set(e.pointerId, this.point(e));
    const now = [...h.fingers.values()], was = [...h.from.values()], a = h.at, high = this.high, px = this.paper.offsetWidth;
    if (!h.moved && now.every((p, i) => Math.hypot(p.x - was[i].x, p.y - was[i].y) * px < 5)) return;
    h.moved = true;
    let next: Sticker;
    if (now.length > 1) {                              // two fingers: like a photo on a phone
      const mid = (p: Point[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }), m = mid(now), n = mid(was);
      const span = (p: Point[]) => Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), way = (p: Point[]) => Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
      next = { ...a, x: a.x + m.x - n.x, y: a.y + (m.y - n.y) / high, size: a.size * span(now) / Math.max(0.02, span(was)), rot: snap(a.rot + way(now) - way(was)) };
    } else if (h.by === 'knob') {                      // the corner follows the finger: turns and sizes at once
      const from = { x: was[0].x - a.x, y: was[0].y - a.y * high }, to = { x: now[0].x - a.x, y: now[0].y - a.y * high };
      next = { ...a, size: a.size * Math.hypot(to.x, to.y) / Math.max(0.02, Math.hypot(from.x, from.y)), rot: snap(a.rot + Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x)) };
    } else next = { ...a, x: a.x + now[0].x - was[0].x, y: a.y + (now[0].y - was[0].y) / high };
    // only its place: what it shows may have changed meanwhile, when the background of a photo is gone
    const { x, y, size, rot } = this.kept({ ...next, kind: h.piece.kind }); Object.assign(h.piece, { x, y, size, rot }); this.redraw();
  }

  private letGo(e: PointerEvent) {
    const h = this.hold; if (!h?.fingers.has(e.pointerId)) return;
    const p = h.fingers.get(e.pointerId)!; h.fingers.delete(e.pointerId);
    if (h.fingers.size) { this.anew(h); return; }
    this.hold = undefined; this.paper.closest('.desk')?.classList.remove('holding');
    // let go before it reached the paper: it finds its own place
    if (h.fresh && (p.y > this.high + 0.06 || p.y < -0.2 || p.x < -0.2 || p.x > 1.2)) Object.assign(h.piece, this.free(h.piece.kind, h.piece));
    this.settle(h.piece); this.hooks.changed();
    if (h.moved) this.hooks.say(`${this.name(h.piece)}, ${placeInWords(h.piece)}.`);
  }

  // ---- keys
  private key(e: KeyboardEvent) {
    if (!this.chosen || e.ctrlKey || e.metaKey || e.altKey) return;
    const far = e.shiftKey ? STEP * 3 : STEP;
    const act = ({
      ArrowLeft: () => this.move(-far, 0), ArrowRight: () => this.move(far, 0), ArrowUp: () => this.move(0, -far), ArrowDown: () => this.move(0, far),
      '+': () => this.bigger(), '=': () => this.bigger(), '-': () => this.smaller(), '[': () => this.left(), ']': () => this.right(),
      Delete: () => this.remove(), Backspace: () => this.remove(),
    } as Record<string, () => void>)[e.key];
    if (act) { e.preventDefault(); e.stopPropagation(); act(); }
  }

  // ---- small helpers
  private get high() { return tall(this.draft.form); }
  private name(p: Sticker) { return this.art.pictures.of(p.kind)?.name ?? '스티커'; }
  private kept(p: Sticker) { return keepOn(p, this.draft.form, this.art.pictures.ratio(p.kind)); }
  private free(kind: string, not?: Sticker) {
    const ratio = this.art.pictures.ratio, all = this.draft.stickers.filter(p => p !== not), high = this.high, size = usualSize(this.draft.form, kind);
    const others = all.map(p => { const b = halfBox(p.size, p.rot, ratio(p.kind)); return { x: p.x - b.w, y: p.y * high - b.h, w: b.w * 2, h: b.h * 2 }; });
    return freePlace([...this.hooks.words().taken, ...others], this.draft.form, size, ratio(kind));
  }
  private make(kind: string): Sticker | undefined {
    if (this.draft.stickers.length >= MOST) { this.hooks.refuse(`한 장에 ${MOST}개까지 붙일 수 있어요. 하나를 떼면 더 붙일 수 있어요.`); return undefined; }
    // hands do not stick things on perfectly straight
    const n = this.draft.stickers.length, rot = [-0.12, 0.09, -0.05, 0.14, -0.09, 0.05][n % 6];
    return this.kept({ kind, ...this.free(kind), size: usualSize(this.draft.form, kind), rot });
  }
  private change(by: (p: Sticker) => Sticker, words: (p: Sticker, was: Sticker) => string) {
    const p = this.chosen; if (!p || this.hold) return;
    const was = { ...p }; Object.assign(p, this.kept(by(p))); this.show(); this.hooks.changed(); this.hooks.say(words(p, was));
  }

  private frameOf() { const r = this.paper.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, px: this.paper.offsetWidth }; }
  /** The paper lies a little askew on the desk. */
  private point(e: PointerEvent): Point {
    const r = this.frameOf(), dx = e.clientX - r.x, dy = e.clientY - r.y, m = new DOMMatrix(getComputedStyle(this.paper).transform), c = m.a, s = m.b;
    return { x: (dx * c + dy * s) / r.px + 0.5, y: (dy * c - dx * s) / r.px + this.high / 2 };
  }

  private redraw() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; this.show(); }); }
  private raise(p: Sticker, lift: number) { this.raised = p; this.lift = this.hooks.calm() ? 0 : lift; this.redraw(); }
  /** Pressed on: comes down from the hand within a moment. */
  private settle(p: Sticker) {
    if (this.hooks.calm()) { this.raised = undefined; this.show(); return; }
    this.raised = p; const start = performance.now(), from = this.lift || 1.6; navigator.vibrate?.(8);
    const step = (now: number) => {
      if (this.raised !== p || this.hold) return;
      this.lift = from * (1 - Math.min(1, Math.max(0, now - start) / 150)) ** 2; if (!this.lift) this.raised = undefined;
      this.show(); if (this.raised) requestAnimationFrame(step);
    };
    this.lift = from; requestAnimationFrame(step);
  }
}

// A paper in the hand. It comes off the wall where it hangs, is held in front of the visitor, large and sharp,
// and goes back to the same spot. The wall stays there meanwhile: it can be moved, and touching another paper
// takes that one instead. Knows nothing about what kind of line it is; see examples.ts and compose/mine.ts.
import './read.css';
import type { Camera } from '../camera';
import { el, type Scene } from '../compose/scene';
import type { Rgb } from '../layout';
import type { LineRef } from '../ref';
import { project } from '../screen';

/** A paper that can be taken off the wall. */
export interface Paper {
  ref: LineRef;
  /** what it is, for example "내가 붙인 한 줄"; read out before the text */
  name: string; text: string;
  /** its place on the wall */
  panel: number; x: number; y: number; rot: number; w: number; h: number;
  /** width : height in the hand, if it is another paper there than on the wall */
  shape?: number;
  color: Rgb; dark: boolean;
  /** cell of public/art/sheets.webp; -1 = no sheet, `write` brings everything */
  sheet: number;
  /** puts the writing on the paper, which is `w` x `h` CSS pixels large */
  write(on: HTMLElement, w: number, h: number): void;
  /** takes the drawn paper off the wall (true) or shows it again */
  off(gone: boolean): void;
  /** the topics on the paper of this size, to be touched there */
  tags?(w: number, h: number): Tag[];
}

/** A topic on the paper in the hand, in CSS pixels. With a `font` it is written there as well, otherwise it already is. */
export interface Tag { topic: string; x: number; y: number; w: number; h: number; font?: string }
/** What an `Offer` may add to: the paper itself, slips that lead to other papers, the row of buttons. */
export interface InHand { sheet: HTMLElement; links: HTMLElement; row: HTMLElement }

/** Adds something to a paper that has just been taken, usually buttons for the row below it: the stamp (examples.ts), what one can do with an own line (compose/mine.ts), the way along a thread (tie.ts). */
export type Offer = (paper: Paper, held: InHand) => void;

const HTML = `
  <p class="visually-hidden" id="hand-text"></p>
  <div class="hand-foot"><p class="hand-note" id="hand-note"></p><div class="hand-links" id="hand-links"></div><div class="hand-row" id="hand-row"></div></div>`;
const LEAVE = 520, RETURN = 400, FALL = 620;
const css = (c: Rgb) => `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`;
/** quick at the wall, gentle in the hand; the same curve backwards lands on the wall with a small slap */
const ease = (t: number) => 1 - (1 - t) ** 3;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

class Held {
  box = document.createElement('div'); sheet = document.createElement('div');
  w = 1; h = 1; t = 0; goal: 'hand' | 'wall' | 'floor' = 'hand'; fallen = 0;
  /** where a finger has pulled it, and how it leans */
  /** middle of its upper edge on the screen */
  top = { x: 0, y: 0 };
  /** another place than the hand to start from, and how long the way back takes */
  from?: { x: number; y: number }; ms = RETURN; landed?: () => void;
  pull = { x: 0, y: 0 }; lean = { x: 0, y: 0 }; leanTo = { x: 0, y: 0 }; gripped = false; then?: () => void;
  constructor(readonly paper: Paper, private onTopic: (topic: string) => void) {
    this.box.className = 'held';
    this.sheet.className = `held-sheet${paper.dark ? ' dark' : ''}`; this.box.append(this.sheet);
  }
  write() {
    const { paper: p, sheet } = this, skin = document.createElement('i'), words = document.createElement('div');
    skin.className = 'skin'; skin.style.cssText = `--paper:${css(p.color)};--sheet:${p.sheet % 4 * 33.333}% ${Math.floor(p.sheet / 4) * 100}%`;
    words.className = 'held-words'; words.setAttribute('aria-hidden', 'true');       // the dialog's description has the words
    p.write(words, this.w, this.h);
    const tags = p.tags?.(this.w, this.h).map(t => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'tag'; b.setAttribute('aria-label', `#${t.topic} 이야기 모아 보기`);
      b.style.cssText = `left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px`; b.style.color = words.style.color; if (t.font) { b.style.font = t.font; b.textContent = `#${t.topic}`; }
      b.onclick = () => this.onTopic(t.topic); return b;
    }) ?? [];
    sheet.querySelectorAll(':scope > :is(.skin, .held-words, .tag)').forEach(o => o.remove()); sheet.prepend(...(p.sheet < 0 ? [] : [skin]), words, ...tags);
    this.box.style.cssText = `width:${this.w}px;height:${this.h}px;--s:${Math.min(this.w, this.h)}px`;
  }
}

export class Reader {
  readonly offers: Offer[] = [];
  /** a paper is about to be taken: whatever else is open has to go */
  onTake?: () => void;
  /** a topic on the paper has been touched */
  onTopic?: (topic: string, paper: Paper) => void;
  private box = document.createElement('section'); private shade = document.createElement('div');
  private held?: Held; private leaving: Held[] = []; private back?: HTMLElement;
  private slap?: { panel: number; x: number; y: number; t: number };
  /** the free space above the buttons */
  private room = { w: 1, h: 1, x: 0, y: 0 };

  constructor(private scene: Pick<Scene, 'app' | 'stage' | 'camera' | 'wall' | 'calm' | 'changed'>) {
    const { app } = scene, { box, shade } = this;
    shade.className = 'hand-shade'; box.className = 'hand'; box.hidden = true; box.innerHTML = HTML;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-describedby', 'hand-text');
    app.append(shade, box);
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.held) { e.preventDefault(); this.putBack(); } });
  }

  /** ref of the paper in the hand */
  get ref() { return this.held?.paper.ref; }

  /** Takes a paper off the wall. `back` gets the keyboard focus afterwards; without it the wall does. */
  take(paper: Paper, back?: HTMLElement) {
    if (this.held?.paper.ref === paper.ref) return;
    this.onTake?.(); this.putBack(false);
    // the same paper may still be on its way back
    this.leaving = this.leaving.filter(l => l.paper.ref !== paper.ref || (l.box.remove(), l.landed?.(), false));
    const held = this.held = new Held(paper, topic => this.onTopic?.(topic, paper)), { box } = this, row = el(box, '#hand-row'), links = el(box, '#hand-links');
    this.back = back; box.hidden = false; this.scene.app.classList.add('reading');
    box.setAttribute('aria-label', paper.name); el(box, '#hand-text').textContent = paper.text; this.note();
    const away = document.createElement('button'); away.type = 'button'; away.className = 'plain'; away.textContent = '제자리로'; away.onclick = () => this.putBack();
    row.replaceChildren(); links.replaceChildren(); this.offers.forEach(f => f(paper, { sheet: held.sheet, links, row })); row.append(away);
    this.fit(held); held.write(); this.grip(held); box.prepend(held.box);
    paper.off(true); if (this.scene.calm()) held.t = 1;
    el(row, 'button').focus({ preventScroll: true }); this.scene.changed();
  }

  /** Back to the wall, to the very same place. */
  putBack(focus = true) {
    const { held } = this; if (!held) return;
    this.let(held, 'wall', focus);
    if (this.scene.calm()) held.t = 0;
  }

  /** A paper that has never hung before flies to its place from where it lies on the screen: middle and width. `landed` when it hangs, or when somebody has caught it on the way. */
  fly(paper: Paper, from: { x: number; y: number; w: number }, ms: number, landed: () => void) {
    const held = new Held(paper, topic => this.onTopic?.(topic, paper)); Object.assign(held, { w: from.w, h: from.w / (paper.shape ?? paper.w / paper.h), t: this.scene.calm() ? 0 : 1, goal: 'wall', from, ms, landed });
    held.write(); held.box.classList.add('leaving'); this.leaving.push(held); paper.off(true); this.scene.app.append(held.box); this.update(this.scene.camera); this.scene.changed();
  }

  /** Lets go of the paper: it falls and does not hang on the wall any more. */
  drop() { if (this.held) { if (this.scene.calm()) this.held.fallen = 1; this.let(this.held, 'floor', false); } }

  private let(held: Held, goal: 'wall' | 'floor', focus: boolean) {
    held.goal = goal; held.leanTo = { x: 0, y: 0 }; held.box.classList.add('leaving'); this.leaving.push(held); this.held = undefined;
    this.scene.app.append(held.box);                         // it flies on while the row is already gone
    this.box.hidden = true; this.scene.app.classList.remove('reading');
    if (focus) (this.back?.isConnected ? this.back : this.scene.stage).focus({ preventScroll: true });
    this.back = undefined; this.scene.changed();
  }

  /** Where on the screen a paper is held right now, or flies: the middle of its upper edge. undefined: it hangs on the wall. */
  holds(ref: LineRef) { return [this.held, ...this.leaving].find(h => h?.paper.ref === ref && h.goal !== 'floor')?.top; }

  /** Runs once the paper has reached the hand, at once if it is there; never if it is put back before. */
  whenHeld(run: () => void) { if (this.held?.t === 1) run(); else if (this.held) this.held.then = run; }

  /** A few words under the paper. */
  note(text = '') { const n = el(this.box, '#hand-note'); n.textContent = text; n.hidden = !text; }

  /** A short push from above, as from a stamp. */
  jolt() {
    if (!this.scene.calm()) this.held?.sheet.animate([{ transform: 'none' }, { transform: 'translateY(5px) scale(.972) rotate(.5deg)', offset: 0.3 }, { transform: 'translateY(-2px) scale(1.006) rotate(-.2deg)', offset: 0.65 }, { transform: 'none' }], 300);
  }

  resized() { if (this.held) { this.fit(this.held); this.held.write(); this.scene.changed(); } }

  /** As large as there is room for. Very long papers are held a little shorter, or their words would stay small. */
  private fit(held: Held) {
    const { w, h, shape: other = w / h } = held.paper, shape = Math.min(1.7, Math.max(0.66, other));
    const foot = el(this.box, '.hand-foot').offsetHeight, high = innerHeight - foot, low = innerHeight < 520;
    const room = this.room = { w: Math.min(innerWidth - 40, 440), h: Math.min(high - (low ? 28 : 90), 430), x: innerWidth / 2, y: high / 2 + (low ? 0 : 8) };
    held.w = Math.round(Math.min(room.w, room.h * shape)); held.h = Math.round(held.w / shape);
  }

  /** The paper leans towards the pointer and can be pulled; pulled far enough it goes back to the wall. */
  private grip(held: Held) {
    const { box } = held; let from = { x: 0, y: 0 };
    box.addEventListener('pointerdown', e => { if (e.button || (e.target as Element).closest('button')) return; box.setPointerCapture(e.pointerId); held.gripped = true; from = { x: e.clientX - held.pull.x, y: e.clientY - held.pull.y }; });
    box.addEventListener('pointermove', e => {
      const r = box.getBoundingClientRect(); held.leanTo = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
      if (held.gripped) held.pull = { x: e.clientX - from.x, y: e.clientY - from.y };
      this.scene.changed();
    });
    box.addEventListener('pointerleave', () => { held.leanTo = { x: 0, y: 0 }; this.scene.changed(); });
    const up = () => {
      if (!held.gripped) return;
      held.gripped = false; if (Math.hypot(held.pull.x, held.pull.y) > 120 && this.held === held) this.putBack(); this.scene.changed();
    };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  }

  /** true while something still moves */
  tick(dt: number): boolean {
    let moving = false; const { wall } = this.scene;
    for (const held of [this.held, ...this.leaving]) {
      if (!held) continue;
      const before = held.t; held.t = Math.min(1, Math.max(0, held.t + Math.max(0, dt) * (held.goal === 'hand' ? 1 / LEAVE : held.goal === 'wall' ? -1 / held.ms : 0)));
      if (held.goal === 'floor') held.fallen = Math.min(1, held.fallen + dt / FALL);
      // springs back softly
      const soft = Math.exp(-dt / 70);
      for (const k of ['x', 'y'] as const) { held.lean[k] = mix(held.leanTo[k], held.lean[k], soft); if (!held.gripped) held.pull[k] *= soft; }
      if (before < 1 || held.goal !== 'hand' || Math.hypot(held.pull.x, held.pull.y) > 0.3 || Math.hypot(held.lean.x - held.leanTo.x, held.lean.y - held.leanTo.y) > 0.004) moving = true;
      if (held === this.held && held.t === 1 && held.then) { this.update(this.scene.camera); const { then } = held; held.then = undefined; then(); }
      if (held.goal === 'wall' && held.t <= 0) this.landed(held);
      if (held.goal === 'floor' && held.fallen >= 1) { this.leaving = this.leaving.filter(l => l !== held); held.box.remove(); }
    }
    const s = this.slap;
    if (s) { s.t += dt / 1000; const over = s.t > 0.9; wall.knock(s.panel, s.x, s.y, over ? 9 : s.t, over ? 0 : 0.7); if (over) this.slap = undefined; moving = true; }
    return moving;
  }

  private landed(held: Held) {
    const { panel, x, y } = held.paper;
    this.leaving = this.leaving.filter(l => l !== held); held.paper.off(false); held.landed?.();
    if (this.scene.calm()) { held.box.remove(); return; }
    this.slap = { panel, x, y, t: 0 };
    // its neighbours lie over it again
    held.box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }).onfinish = () => held.box.remove();
  }

  /** Between its place on the wall, wherever that is on the screen now, and the hand. */
  update(c: Camera) {
    let dark = 0;
    for (const held of [this.held, ...this.leaving]) {
      if (!held) continue;
      const { paper: p } = held, room = held.from ?? this.room, e = ease(held.t), at = project(c.screen, p.panel, p, c.view, c.fold, c.width, c.height), k = c.pxPerUnit;
      const sx = p.w * k / held.w, sy = p.h * k / held.h, swing = Math.sin(e * Math.PI) * 0.1, f = held.fallen;
      const x = mix(at.x, room.x, e) + held.pull.x + Math.sin(f * 5) * 26, y = mix(at.y, room.y, e) + held.pull.y + f * f * innerHeight * 0.9;
      const turn = mix(-p.rot, -0.02, e) + swing + held.pull.x * 0.0006 + Math.sin(f * 4) * 0.3;
      const flat = this.scene.calm() ? 0 : e * 11;
      held.box.style.transform = `translate(${x - held.w / 2}px, ${y - held.h / 2}px) perspective(900px) rotateX(${-held.lean.y * flat}deg) rotateY(${held.lean.x * flat}deg) rotate(${turn}rad) scale(${mix(sx, 1, e)}, ${mix(sy, 1, e)})`;
      const up = mix(sy, 1, e) * held.h * 0.45; held.top = { x: x + Math.sin(turn) * up, y: y - Math.cos(turn) * up };
      held.box.style.opacity = String(1 - Math.max(0, f - 0.55) / 0.45);
      dark = Math.max(dark, e * (1 - f));
    }
    this.shade.style.opacity = String(dark);
  }
}

// Touching a topic lights every paper that is about it, on all six panels, while everything else steps back into the dark.
// The light starts at the paper one was reading and runs over the wall; the camera follows it to the whole screen.
import './lamp.css';
import type { View } from './camera';
import { el, type Scene } from './compose/scene';
import type { Paper, Reader } from './read/reader';
import type { LineRef } from './ref';
import type { TextLayer } from './textLayer';
import { keyOf } from './topics';
import type { Note } from './wall/wall';

const HTML = `
  <p><b id="lamp-topic"></b> <span id="lamp-words"></span></p>
  <div class="lamp-buttons">
    <button type="button" class="plain" id="lamp-next">하나씩 읽기</button>
    <button type="button" class="plain" id="lamp-whole">모두 보기</button>
    <button type="button" class="main" id="lamp-off">원래대로</button>
  </div>`;
/** in ms: on and off, the light running to the furthest corner, how long one still looks at the papers near by, the way out */
const TIME = { on: 260, off: 420, run: 2600, stay: 750, back: 2600 };
const FURTHEST = 74;

/** where a paper about the topic hangs */
export interface Stop { panel: number; x: number; y: number; words: string }
/** The papers there are: those of the demo (read/demo.ts), or the real lines (together/lines.ts). */
export interface Lit {
  /** All that is about a topic: notes of every panel, and own papers that hang above them. */
  about(topic: string): { notes: Set<Note>[]; own: string[]; stops: Stop[] };
  isOneOf(ref: LineRef, notes: Set<Note>[]): boolean;
  /** While a topic is lit, only its papers are for taking: true for a sheet that has stepped back. */
  dim?: (panel: number, note: Note) => boolean;
  /** `dim` has changed, and these own papers are the ones that shine */
  relight(own: Set<string>): void;
}
/** How a page flies whose window may change its size on the way: `here` tells where one is, in a way that `fly` can work out for any window. */
export interface Way { here(): () => View; fly(to: () => View, ms: number): void }
type Around = Pick<Scene, 'app' | 'stage' | 'wall' | 'camera' | 'panels' | 'calm' | 'changed' | 'approach' | 'say'>;

export class Lamp {
  readonly box = document.createElement('section');
  private topic?: string; private glowing = false; private clock = 0; private from?: () => View; private leave = false;
  private notes: Set<Note>[] = []; private own = new Set<string>(); private start?: Stop; private stops: Stop[] = []; private seen = new Set<Stop>(); private last?: Stop;

  constructor(private scene: Around, private papers: Lit, private texts: TextLayer, reader: Reader, private whole: (ms: number) => void, private way?: Way) {
    this.box.className = 'lamp'; this.box.hidden = true; this.box.innerHTML = HTML; this.box.setAttribute('role', 'group'); this.box.setAttribute('aria-label', '빛나는 주제');
    scene.app.append(this.box);
    el(this.box, '#lamp-off').onclick = () => this.off(true);
    el(this.box, '#lamp-whole').onclick = () => { this.leave = false; this.whole(1600); };
    el(this.box, '#lamp-next').onclick = () => this.next();
    addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented && this.on && !reader.ref) { e.preventDefault(); this.off(true); } });
    reader.onTopic = (topic, paper) => { reader.putBack(false); this.light(topic, paper); };
  }

  get on() { return this.topic !== undefined; }
  /** true for a paper that is not about the lit topic */
  isDim = (panel: number, note: Note) => !this.notes[panel]?.has(note);
  has(ref: LineRef) { return this.on && (this.own.has(ref) || this.papers.isOneOf(ref, this.notes)); }

  /** Lights a topic, starting at a paper; without one, where the visitor stands. */
  light(topic: string, at?: Pick<Paper, 'panel' | 'x' | 'y'>) {
    const { scene } = this, { camera } = scene, o = at && camera.screen.panels[at.panel];
    if (!this.on) { const { goal } = camera; this.from = this.way?.here() ?? (() => goal); }
    this.topic = topic; this.glowing = true; this.clock = 0;
    Object.assign(scene.wall.lamp, { x: o ? o.x + at.x : camera.view.x, y: o ? o.y + at.y : camera.view.y, reach: 0 });
    this.gather();
    this.last = undefined;
    // the one that has just been read does not come again at once
    this.start = at && { panel: at.panel, x: at.x, y: at.y, words: '' }; const first = at && this.stops.find(s => s.panel === at.panel && Math.hypot(s.x - at.x, s.y - at.y) < 0.01); if (first) this.seen.add(first);
    // a line on a roll is not on the wall itself: whatever is lit there is another one
    const alone = this.stops.every(s => s === first); this.leave = !alone && !scene.calm();
    el(this.box, '#lamp-topic').textContent = `#${topic}`; el(this.box, '#lamp-words').textContent = alone ? '이야기는 아직 이 한 줄뿐이에요' : '이야기가 빛나고 있어요';
    el(this.box, '#lamp-next').hidden = el(this.box, '#lamp-whole').hidden = alone;
    this.box.hidden = false; scene.app.classList.add('lit'); el(this.box, '#lamp-off').focus({ preventScroll: true });
    const where = scene.panels.filter((_, i) => this.stops.some(s => s.panel === i)).map(p => p.title);
    scene.say(alone ? `#${topic} 이야기는 아직 이 한 줄뿐이에요.` : `#${topic} 이야기가 적힌 종이만 빛나요. ${where.length === scene.panels.length ? '여섯 그림 모두에' : `${where.join(', ')} 그림에`} 있어요.`);
    scene.changed();
  }

  /** Looks for all papers about the topic. Call it as well when paper has gone up or come down. */
  gather() {
    const { scene } = this; if (this.topic === undefined) return;
    const { notes, own, stops } = this.papers.about(keyOf(this.topic)); this.notes = notes; this.own = new Set(own); this.stops = stops; this.seen.clear();
    this.notes.forEach((notes, i) => scene.wall.light(i, [...notes].map(n => n.sheet)));
    this.texts.light(this.notes, this.topic); this.papers.dim = this.isDim; this.papers.relight(this.own);
  }

  /** Light out. `back`: to where one was when it went on, unless one is reading somewhere by now. */
  off(back = false) {
    if (!this.on) return;
    const { scene, from } = this, inside = this.box.contains(document.activeElement);
    this.topic = undefined; this.leave = false; this.box.hidden = true; scene.app.classList.remove('lit');
    this.papers.dim = undefined; this.texts.light(undefined);
    if (scene.calm()) this.dark();
    if (back && from && scene.camera.far > 0.3) { if (this.way) this.way.fly(from, 1500); else scene.camera.flyTo(from(), scene.calm() ? 0 : 1500); }
    this.from = undefined; if (inside) scene.stage.focus({ preventScroll: true });
    scene.say('모든 종이가 다시 보여요.'); scene.changed();
  }
  private dark() { this.glowing = false; this.scene.wall.lamp.amount = 0; this.notes = []; this.own.clear(); this.scene.panels.forEach((_, i) => this.scene.wall.light(i, [])); this.papers.relight(this.own); }

  /** From one lit paper to the closest one that has not been read yet, other words each time. */
  private next() {
    const { scene } = this, { screen } = scene.camera, spot = (s: Stop) => ({ x: screen.panels[s.panel].x + s.x, y: screen.panels[s.panel].y + s.y });
    const here = this.last ?? this.start, from = here ? spot(here) : scene.camera.view, away = (s: Stop) => Math.hypot(spot(s).x - from.x, spot(s).y - from.y);
    this.leave = false;
    const pick = () => { const read = new Set([...this.seen].map(s => s.words)); return this.stops.filter(s => !read.has(s.words)).sort((a, b) => away(a) - away(b))[0]; };
    let to = pick(); if (!to) { this.seen.clear(); if (this.last) this.seen.add(this.last); to = pick() ?? this.last; } if (!to) return;       // round again, not to the one that is there
    this.seen.add(to); this.last = to; scene.approach(to.panel, to, scene.camera.nearHeight, 700 + Math.min(1500, away(to) * 60)); scene.say(`${scene.panels[to.panel].title}: ${to.words}`); scene.changed();
  }

  /** A touch on the wall that was not on a lit paper puts the light out, as long as one is near. From afar it is for the panels. */
  tapped(): boolean { if (!this.on || this.scene.camera.wide > 0.02 || this.scene.camera.far > 0.7) return false; this.off(); return true; }
  /** The visitor moves the wall. */
  taken() { this.leave = false; }

  /** true while something still moves */
  tick(dt: number): boolean {
    if (!this.glowing) return false;
    const { lamp } = this.scene.wall, calm = this.scene.calm(); this.clock += dt;
    lamp.amount = this.on ? Math.min(1, lamp.amount + (calm ? 1 : dt / TIME.on)) : lamp.amount - dt / TIME.off;
    if (lamp.amount <= 0 && !this.on) { this.dark(); return true; }
    const t = Math.min(1, this.clock / TIME.run); if (this.on) lamp.reach = calm ? FURTHEST : 3 + (FURTHEST - 3) * t ** 1.7;
    if (this.leave && this.clock > TIME.stay) { this.leave = false; this.whole(TIME.back); }
    return !this.on || t < 1 && !calm || lamp.amount < 1 || this.leave;
  }
}

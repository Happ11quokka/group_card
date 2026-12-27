// The scene after pinning: the camera moves back from one's own line until it is a piece of the painting, everything is
// quiet for a moment, then the painting comes alive.
//
// What moves the camera and hides the buttons is the scene; it ends at once when the visitor does anything. The ring
// around the own line and the moving picture belong to the wall and stay as long as they can be seen.
import './reveal.css';
import type { Camera } from './camera';
import { ONLY_NOW, type Mine } from './compose/mine';
import { el, sideOf, type Scene } from './compose/scene';
import { formOf, titleOf, type Line } from './line';
import type { Motion } from './motion';
import { project } from './screen';

/** back = on the way out, found = the own line becomes part of the picture, alive = the picture moves, end = the visitor decides */
type Beat = 'start' | 'back' | 'quiet' | 'found' | 'alive' | 'end';

/** in ms */
const TIME = {
  start: 1300,                                     // the own line, just pinned
  back: 6000,
  quiet: 900,                                      // the whole picture, nothing happens
  found: 3000,                                     // the own line takes on the picture, then silence
  soak: 1500,
  alive: 3500,                                     // longest wait for a clip that is not there yet
};

const HTML = `
  <p id="reveal-words"><span></span><small></small></p>
  <div class="reveal-buttons">
    <button type="button" class="plain" id="reveal-skip">건너뛰기</button>
    <button type="button" class="main" id="reveal-whole">병풍 전체 보기</button>
    <button type="button" class="plain" id="reveal-share">이미지 저장</button>
    <button type="button" class="plain" id="reveal-close">닫기</button>
  </div>`;
// a brush that goes round once and a little further; light underneath, so that it shows on every colour
const PATH = 'M66 9C40-1 10 14 6 44c-4 30 17 51 45 50 27-1 45-21 43-48C92 21 70 5 42 12';
const RING = `<svg viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="${PATH}"/><path pathLength="1" d="${PATH}"/></svg><span>내 한 줄</span>`;

export class Reveal {
  readonly box = document.createElement('section');
  private ring = document.createElement('div'); private words: HTMLElement;
  private line?: Line;                             // the one with the ring
  private panel = 0; private beat?: Beat; private since = 0; private clock = 0; private soak = 1;
  private stopping = false; private note = ''; private missed: { line: Line; note: string }[] = [];

  constructor(private scene: Scene, private mine: Mine, private motion: Motion, whole: () => void) {
    this.box.className = 'reveal'; this.box.hidden = true; this.box.innerHTML = HTML; this.box.setAttribute('aria-label', '그림 속 내 한 줄');
    this.ring.className = 'ring'; this.ring.innerHTML = RING; this.ring.setAttribute('aria-hidden', 'true');
    scene.stage.append(this.ring); scene.app.append(this.box); this.words = el(this.box, '#reveal-words');
    el(this.box, '#reveal-skip').onclick = () => this.skip();
    el(this.box, '#reveal-share').onclick = () => { if (this.line) this.onShare?.(this.line); };
    el(this.box, '#reveal-close').onclick = () => this.close();
    el(this.box, '#reveal-whole').onclick = () => { this.close(); whole(); };
    scene.stage.addEventListener('pointerdown', () => { this.stopping = false; }, true);       // a new touch; see `tapped`
    this.box.addEventListener('keydown', e => { if (e.key === 'Escape') { if (this.beat === 'end') this.close(); else this.skip(); } });
  }

  /** makes the picture to send of the line that is shown (#14) */
  onShare?: (line: Line) => void;

  /** Starts where the visitor is. `kept` right after pinning: whether the browser stores the line. */
  play(line: Line, kept?: boolean, note?: string) {
    const { scene } = this, panel = scene.panels.findIndex(p => p.key === line.spot.panel); if (panel < 0) return;
    if (this.line && this.line !== line) this.merge();
    this.line = line; this.panel = panel; this.clock = 0; this.soak = 1; this.ring.className = 'ring';
    this.motion.sleep(); this.motion.prepare();
    this.box.hidden = false; scene.app.classList.add('revealing'); this.box.classList.remove('done');
    this.note = note ? note : kept === undefined ? '' : kept ? '이 한 줄은 이 브라우저에만 저장돼요.' : ONLY_NOW;
    this.tell(kept === undefined ? '' : '붙였어요.', this.note); this.words.classList.add('slip');
    scene.say(`${kept === undefined ? '' : `붙였어요. ${this.note} `}${line.mind}: ${titleOf(line)}`);
    this.enter('start'); el(this.box, '#reveal-skip').focus({ preventScroll: true });
    if (scene.calm()) this.end();
    scene.changed();
  }

  private enter(beat: Beat) { this.beat = beat; this.since = this.clock; }
  /** Shows words below the picture; without any, those that are there fade away. */
  private tell(text: string, small = '') {
    this.words.classList.toggle('gone', !text); if (!text) return;
    el(this.words, 'span').textContent = text; el(this.words, 'small').textContent = small;
  }

  /** Only now it turned out that something of a line could not be kept. The scene of this line says so at its end; otherwise a strip does, one after the other, as soon as nothing else is going on. */
  lost(line: Line, note: string) {
    this.missed = [...this.missed.filter(m => m.line.id !== line.id), { line, note }]; if (this.beat && this.line === line) { this.note = note; if (this.beat === 'end') this.confess(); }
    this.scene.changed();
  }
  private confess() { this.missed = this.missed.filter(m => m.line !== this.line); this.tell(this.caption, this.note); this.scene.say(this.note); }

  /** true from the pin to the finished picture */
  get playing() { return !!this.beat && this.beat !== 'end'; }
  private get caption() { return `내 한 줄이 ‘${this.scene.panels[this.panel].title}’ 그림의 한 조각이 됐어요.`; }
  private found() {
    this.words.classList.remove('slip');
    const { x, y } = this.line!.spot; this.tell(this.caption);
    this.scene.say(`${this.beat === 'start' && this.note ? `붙였어요. ${this.note} ` : ''}${this.caption} 그림의 ${sideOf(x, y)}에 있어요.`);
  }

  private back(ms: number) {
    const { camera, approach } = this.scene, v = camera.panelView(this.panel), o = camera.screen.panels[this.panel];
    approach(this.panel, { x: v.x - o.x, y: v.y - o.y }, v.h, ms, true);
  }

  /** Straight to the finished picture. */
  private skip() { if (this.beat && this.beat !== 'end') this.end(); }

  private end() {
    const { scene } = this, before = this.beat;
    if (before !== 'alive') { this.back(0); this.wake(); }
    if (before !== 'alive' && before !== 'found') this.found();
    this.merge(); if (this.missed.some(m => m.line === this.line)) this.confess(); else this.tell(this.caption, this.note);
    const here = this.box.contains(document.activeElement);
    this.box.classList.add('done'); this.enter('end'); if (here) el(this.box, '#reveal-close').focus({ preventScroll: true });
    scene.changed();
  }

  private wake() { return this.motion.wake(this.panel); }
  /** the own line is a piece of the picture like all others */
  private merge() { this.soak = 1; if (this.line) this.mine.soak(this.line, 1); }

  /** Ends the scene where it is and gives the buttons back. */
  close() {
    if (!this.beat) return;
    const inside = this.box.contains(document.activeElement);
    this.beat = undefined; this.box.hidden = true; this.scene.app.classList.remove('revealing');
    if (this.scene.camera.flying) this.scene.camera.stop();
    if (inside) this.scene.stage.focus({ preventScroll: true });
    this.scene.changed();
  }

  /** The visitor has touched the wall, turned the wheel or pressed a key on it. */
  taken() { if (this.beat) { this.stopping = this.beat !== 'end'; this.close(); } }
  /** True for the touch that stopped the scene: it is not meant for anything else. */
  tapped(): boolean { const s = this.stopping; this.stopping = false; return s; }
  /** The visitor does something else, for example writes the next line. */
  leave() { this.close(); this.merge(); this.line = undefined; }
  /** The window has another size: the camera stands somewhere else now. */
  resized() { if (this.beat === 'start' || this.beat === 'back') this.back(0); }

  /** advances the scene; true while something still moves */
  tick(dt: number): boolean {
    const { line, beat, scene } = this;
    if (this.missed.length && !beat && !this.mine.busy) { this.missed = this.missed.filter(m => this.mine.has(m.line)); const next = this.missed.shift(); if (next) this.mine.tell(next.note, next.line); }
    if (!line) return false;
    this.clock += dt; const t = this.clock - this.since;
    // on the way out the own line keeps its own colour, so that one never loses sight of it
    const to = beat === 'start' || beat === 'back' || beat === 'quiet' ? 0 : 1;
    if (this.soak !== to) {
      const step = dt / (to ? TIME.soak : TIME.start * 0.8); this.soak = to ? Math.min(1, this.soak + step) : Math.max(0, this.soak - step);
      this.mine.soak(line, this.soak * this.soak * (3 - 2 * this.soak));
    }
    if (beat === 'start' && t > TIME.start) { this.back(TIME.back); this.enter('back'); }
    else if (beat === 'back') { if (t > TIME.start * 0.7) this.tell(''); if (!scene.camera.flying) this.enter('quiet'); }
    else if (beat === 'quiet' && t > TIME.quiet) { this.found(); this.enter('found'); }
    else if (beat === 'found' && t > TIME.found) {
      if (this.wake()) { this.enter('alive'); scene.say(scene.panels[this.panel].motion.alt); } else this.end();
    } else if (beat === 'alive' && (this.motion.passes || this.motion.broken || (!this.motion.running && t > TIME.alive))) this.end();
    return (!!beat && beat !== 'end') || this.soak !== to;
  }

  /** Keeps the ring on the own line. */
  update(camera: Camera) {
    const { line, ring } = this;
    if (line && !this.mine.has(line)) this.line = undefined;
    const near = !this.line || camera.far < 0.3;
    ring.classList.toggle('drawn', !near && (camera.far > 0.4 || ring.classList.contains('drawn')));
    if (near) return;
    const { x, y } = line!.spot, { w, h } = formOf(line!.form);
    const at = (dx: number, dy: number) => project(camera.screen, this.panel, { x: x + dx, y: y + dy }, camera.view, camera.fold, camera.width, camera.height);
    const c = at(0, 0), size = Math.max(30, Math.hypot(at(w / 2, 0).x - at(-w / 2, 0).x, at(0, h / 2).y - at(0, -h / 2).y) * 1.16);
    ring.style.cssText = `width:${size}px;height:${size}px;transform:translate(${c.x - size / 2}px,${c.y - size / 2}px);--aside:${Math.min(Math.max(c.x, 44), camera.width - 44) - c.x}px`;
    ring.classList.toggle('low', y > 12.5); ring.classList.toggle('small', camera.wide > 0.5);
  }
}

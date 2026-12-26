// The visitor's own lines on the wall: hangs them up after a reload, opens one when it is touched,
// takes it off again. Every line is also a real button over its paper, for keyboard and screen reader.
import type { Camera } from '../camera';
import { PANEL } from '../layout';
import { formOf, paperOf, type Line } from '../line';
import type { Taken } from '../placing';
import type { LineStore } from '../store';
import { drawFace } from '../wall/face';
import { OwnNote } from '../wall/ownNote';
import { el, toWall, type Scene } from './scene';

const PX = 100;                                    // as in textLayer.ts
const HTML = `
  <p class="card-head" id="card-head"></p>
  <p class="card-text" id="card-text"></p>
  <div class="card-buttons"><button type="button" class="plain" id="card-act"></button><button type="button" class="main" id="card-close">닫기</button></div>`;

/** the same paper looks the same after every reload */
export const seedOf = (line: { at: number }) => (line.at % 9973) / 9973;

export class Mine {
  private notes = new Map<string, { line: Line; note: OwnNote; button: HTMLButtonElement }>();
  private list = document.createElement('ul'); private card = document.createElement('section'); private chip = document.createElement('button');
  private open?: string; private back?: HTMLElement; private falling?: { note: OwnNote; start: number; x: number; y: number; rot: number }; private round = -1;
  /** touching a line does nothing while another one is being written */
  asleep = false;

  constructor(private scene: Scene, private store: LineStore) {
    const { stage, app } = scene;
    this.list.className = 'texts mine'; this.list.setAttribute('aria-label', '내가 붙인 한 줄');
    this.list.style.width = `${PANEL.w * PX}px`; this.list.style.height = `${PANEL.h * PX}px`;
    this.card.className = 'card'; this.card.hidden = true; this.card.innerHTML = HTML; this.card.setAttribute('aria-label', '내가 붙인 한 줄');
    this.chip.type = 'button'; this.chip.className = 'chip'; this.chip.textContent = '내 한 줄'; this.chip.hidden = true;
    stage.append(this.list); app.append(this.chip, this.card);
    el(this.card, '#card-close').onclick = () => this.close();
    this.card.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
    // one after the other, newest first
    this.chip.onclick = () => {
      const all = [...this.notes.values()]; if (!all.length) return;
      this.round = (this.round <= 0 ? all.length : this.round) - 1; this.show(all[this.round].line, this.chip);
    };

    let down: { x: number; y: number; at: number; id: number } | undefined;
    stage.addEventListener('pointerdown', e => { down = down ? undefined : { x: e.clientX, y: e.clientY, at: e.timeStamp, id: e.pointerId }; });
    stage.addEventListener('pointerup', e => {
      const d = down; down = undefined;
      if (!d || d.id !== e.pointerId || this.asleep || e.timeStamp - d.at > 500 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      const p = toWall(scene.camera, e.clientX, e.clientY), hit = [...this.notes.values()].reverse().find(n => n.note.contains(p.x, p.y));
      if (hit) this.show(hit.line); else this.close();
    });
    stage.addEventListener('pointercancel', () => { down = undefined; });

    for (const line of store.lines) if (line.spot.panel === scene.panel.key) {
      const note = new OwnNote(scene.wall, drawFace(line, scene.art), paperOf(line.paper).color, formOf(line.form), seedOf(line));
      note.hang(line.spot.x, line.spot.y, line.spot.rot); this.adopt(line, note);
    }
  }

  /** Places the next paper should not hide. */
  get taken(): Taken[] { return [...this.notes.values()].map(({ line }) => ({ x: line.spot.x, y: line.spot.y, ...formOf(line.form) })); }

  /** Takes over a paper that hangs on the wall. */
  adopt(line: Line, note: OwnNote) {
    const { w, h } = formOf(line.form), li = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.textContent = line.text; button.setAttribute('aria-label', `${line.mind}: ${line.text}`);
    li.style.cssText = `left:${(line.spot.x - w / 2) * PX}px;top:${(PANEL.h - line.spot.y - h / 2) * PX}px;width:${w * PX}px;height:${h * PX}px;transform:rotate(${-line.spot.rot}rad)`;
    button.onclick = () => this.show(line, button);
    li.append(button); this.list.append(li);
    note.order = 2 + this.notes.size * 0.01;
    this.notes.set(line.id, { line, note, button }); this.chip.hidden = false; this.round = -1;
    this.scene.changed();
  }

  /** Opens the card of a line. `head` replaces its usual title, for example right after pinning. */
  show(line: Line, back?: HTMLElement, head = '내가 붙인 한 줄') {
    if (this.asleep) return;
    this.open = line.id; this.back = back;
    this.fill(head, `“${line.text}”`, '떼어 내기', () => this.remove(line));
    const { camera, fly } = this.scene, h = Math.min(camera.view.h, camera.nearHeight * 1.3);
    if (back) fly({ x: line.spot.x, y: line.spot.y - h * 0.08, h }, 700);
    this.scene.say(`${head}. ${line.mind}: ${line.text}`);
    el(this.card, '#card-close').focus({ preventScroll: true });
  }

  close() {
    if (this.card.hidden) return;
    const back = this.back?.isConnected ? this.back : this.scene.stage;
    this.card.hidden = true; this.scene.app.classList.remove('reading'); this.open = undefined; back.focus({ preventScroll: true });
  }

  private fill(head: string, text: string, act: string, run: () => void) {
    el(this.card, '#card-head').textContent = head; el(this.card, '#card-text').textContent = text;
    const b = el(this.card, '#card-act'); b.textContent = act; b.onclick = run; this.card.hidden = false; this.scene.app.classList.add('reading');
  }

  private remove(line: Line) {
    const n = this.notes.get(line.id); if (!n || this.open !== line.id) return;
    this.store.remove(line.id); this.notes.delete(line.id); n.button.parentElement!.remove(); this.chip.hidden = !this.notes.size; this.round = -1;
    this.finishFall();
    if (this.scene.calm()) n.note.dispose(); else { n.note.order = 30; this.falling = { note: n.note, start: -1, x: n.note.x, y: n.note.y, rot: n.note.rot }; }
    this.back = undefined; this.fill('한 줄을 떼어 냈어요', `“${line.text}”`, '다시 붙이기', () => {
      this.store.add(line);
      const note = new OwnNote(this.scene.wall, drawFace(line, this.scene.art), paperOf(line.paper).color, formOf(line.form), seedOf(line));
      note.hang(line.spot.x, line.spot.y, line.spot.rot); this.adopt(line, note); this.show(line, undefined, '제자리에 다시 붙였어요');
    });
    this.scene.say('한 줄을 떼어 냈어요. 다시 붙일 수도 있어요.'); el(this.card, '#card-close').focus({ preventScroll: true }); this.scene.changed();
  }

  private finishFall() { this.falling?.note.dispose(); this.falling = undefined; }

  /** The pin comes out, the paper loses its hold and floats down. */
  tick(now: number): boolean {
    const f = this.falling; if (!f) return false;
    if (f.start < 0) f.start = now;
    const t = (now - f.start) / 1000, s = Math.max(0, t - 0.16);
    f.note.pin = Math.max(0, 1 - t / 0.16); f.note.lift = Math.min(1, s * 4); f.note.soak = Math.max(0, 1 - s * 4);
    f.note.x = f.x + Math.sin(s * 7) * 0.22 * Math.min(1, s * 3); f.note.y = f.y - s * s * 3.2; f.note.rot = f.rot + Math.sin(s * 6) * 0.35 * Math.min(1, s * 2);
    f.note.fade = Math.min(1, Math.max(0, 1 - (s - 0.35) / 0.5)); f.note.move();
    if (s > 0.9) this.finishFall();
    return true;
  }

  update(camera: Camera) {
    const k = camera.pxPerUnit, v = camera.view;
    this.list.style.transform = `translate(${camera.width / 2 - v.x * k}px, ${camera.height / 2 - (PANEL.h - v.y) * k}px) scale(${k / PX})`;
  }
}

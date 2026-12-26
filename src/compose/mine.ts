// The visitor's own lines on the wall: hangs them up after a reload, opens one when it is touched,
// takes it off again. Every line is also a real button over its paper, for keyboard and screen reader.
import type { Camera } from '../camera';
import { formOf, paperOf, type Line } from '../line';
import type { Taken } from '../placing';
import type { LineStore } from '../store';
import { drawFace, planOf } from '../wall/face';
import { OwnNote } from '../wall/ownNote';
import { project } from '../screen';
import { el, toPanel, type Scene } from './scene';

const HTML = `
  <p class="card-head" id="card-head"></p>
  <p class="card-text" id="card-text"></p>
  <div class="card-buttons"><button type="button" class="plain" id="card-act"></button><button type="button" class="plain" id="card-find">그림에서 찾기</button><button type="button" class="main" id="card-close">닫기</button></div>`;

/** the same paper looks the same after every reload */
export const seedOf = (line: { at: number }) => (line.at % 9973) / 9973;

export class Mine {
  private notes = new Map<string, { line: Line; note: OwnNote; button: HTMLButtonElement }>();
  private list = document.createElement('ul'); private card = document.createElement('section'); private chip = document.createElement('button');
  private open?: string; private back?: HTMLElement; private falling?: { note: OwnNote; start: number; x: number; y: number; rot: number }; private round = -1;
  /** what happens when somebody wants to see where in the painting a line is */
  find?: (line: Line) => void;
  /** touching a line does nothing while another one is being written */
  asleep = false;

  constructor(private scene: Scene, private store: LineStore) {
    const { stage, app } = scene;
    this.list.className = 'mine'; this.list.setAttribute('aria-label', '내가 붙인 한 줄');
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

    for (const line of store.lines) if (this.panelOf(line) >= 0) this.adopt(line, this.hang(line));
  }

  private panelOf(line: Line) { return this.scene.panels.findIndex(p => p.key === line.spot.panel); }
  private hang(line: Line): OwnNote {
    const { wall, art } = this.scene, { x, y, rot } = line.spot;
    const note = new OwnNote(wall, this.panelOf(line), drawFace(line, art), paperOf(line.paper).color, formOf(line.form), planOf(line.form).sheet, seedOf(line));
    note.hang(x, y, rot); return note;
  }

  /** Opens the own line under a point of the screen; from further away than one panel a touch means the panel. */
  tapped(at: { x: number; y: number }): boolean {
    const { camera } = this.scene, here = this.scene.here(), p = toPanel(camera, here, at.x, at.y);
    const hit = camera.wide > 0.02 ? undefined : [...this.notes.values()].reverse().find(n => this.panelOf(n.line) === here && n.note.contains(p.x, p.y));
    if (hit) this.show(hit.line); else this.close();
    return !!hit;
  }

  /** Places of a panel that the next paper should not hide. */
  taken(panel: number): Taken[] {
    return [...this.notes.values()].filter(({ line }) => this.panelOf(line) === panel).map(({ line }) => ({ x: line.spot.x, y: line.spot.y, ...formOf(line.form) }));
  }

  has(line: Line) { return this.notes.has(line.id); }
  /** 0 = the line keeps its own colour from afar, 1 = it takes on the painting */
  soak(line: Line, v: number) { const n = this.notes.get(line.id); if (n) n.note.soak = v; }

  /** Takes over a paper that hangs on the wall. */
  adopt(line: Line, note: OwnNote) {
    const li = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.textContent = line.text; button.setAttribute('aria-label', `${line.mind}: ${line.text}`);
    const stuck = line.stickers.map(p => this.scene.art.pictures.of(p.kind)?.name).filter(Boolean); if (stuck.length) button.setAttribute('aria-description', `꾸민 것: ${stuck.join(', ')}`);
    button.onclick = () => this.show(line, button);
    li.append(button); this.list.append(li);
    note.order = 3 + this.notes.size * 0.01;
    this.notes.set(line.id, { line, note, button }); this.chip.hidden = false; this.round = -1;
    this.scene.changed();
  }

  /** Opens the card of a line. `head` replaces its usual title, for example right after pinning. */
  show(line: Line, back?: HTMLElement, head = '내가 붙인 한 줄') {
    if (this.asleep) return;
    this.open = line.id; this.back = back;
    this.fill(head, `“${line.text}”`, '떼어 내기', () => this.remove(line));
    const find = el(this.card, '#card-find'); find.hidden = !this.find; find.onclick = () => { this.close(); this.find!(line); };
    const { camera, approach } = this.scene, h = Math.min(camera.view.h, camera.nearHeight * 1.3);
    if (back) approach(this.panelOf(line), { x: line.spot.x, y: line.spot.y - h * 0.08 }, h, 900);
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
    const b = el(this.card, '#card-act'); b.textContent = act; b.onclick = run; el(this.card, '#card-find').hidden = true; this.card.hidden = false; this.scene.app.classList.add('reading');
  }

  private remove(line: Line) {
    const n = this.notes.get(line.id); if (!n || this.open !== line.id) return;
    this.store.remove(line.id); this.notes.delete(line.id); n.button.parentElement!.remove(); this.chip.hidden = !this.notes.size; this.round = -1;
    this.finishFall();
    if (this.scene.calm()) n.note.dispose(); else { n.note.order = 30; this.falling = { note: n.note, start: -1, x: n.note.x, y: n.note.y, rot: n.note.rot }; }
    this.back = undefined; this.fill('한 줄을 떼어 냈어요', `“${line.text}”`, '다시 붙이기', () => {
      this.store.add(line);
      this.adopt(line, this.hang(line)); this.show(line, undefined, '제자리에 다시 붙였어요');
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

  /** Keeps the buttons on their papers. */
  update(camera: Camera) {
    for (const { line, button } of this.notes.values()) {
      const { x, y, rot } = line.spot, { w, h } = formOf(line.form), i = this.panelOf(line);
      const at = (dx: number, dy: number) => project(camera.screen, i, { x: x + dx, y: y + dy }, camera.view, camera.fold, camera.width, camera.height);
      const l = at(-w / 2, 0).x, r = at(w / 2, 0).x, t = at(0, h / 2).y, b = at(0, -h / 2).y;
      button.parentElement!.style.cssText = `left:${l}px;top:${t}px;width:${r - l}px;height:${b - t}px;transform:rotate(${-rot}rad)`;
    }
  }
}

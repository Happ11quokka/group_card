// The visitor's own lines on the wall: hangs them up after a reload, opens one when it is touched,
// takes it off for good. Every line is also a real button over its paper, for keyboard and screen reader.
import type { Camera } from '../camera';
import { formOf, paperOf, titleOf, type Line } from '../line';
import type { Taken } from '../placing';
import type { LineStore } from '../store';
import type { Reader } from '../read/reader';
import { MARGIN, tall } from '../pieces';
import { photosOf } from '../photo/photos';
import { THREADS } from '../wall/threads';
import type { Tie } from '../wall/ties';
import { drawFace, paintFace, pinOf, planOf, tagBoxes } from '../wall/face';
import { OwnNote } from '../wall/ownNote';
import { project } from '../screen';
import { el, toPanel, type Scene } from './scene';

const HTML = `
  <p class="card-head" id="card-head"></p>
  <p class="card-text" id="card-text"></p>
  <div class="card-buttons"><button type="button" class="plain" id="card-act"></button><button type="button" class="main" id="card-close">닫기</button></div>`;

/** That many of the newest lines are as sharp on the wall as they can be; whoever writes a hundred must not fill the memory of a phone. */
const SHARP = 20;
export const ONLY_NOW = '이 브라우저는 저장을 막아 두어서 지금만 보여요.';
const pen = document.createElement('canvas').getContext('2d')!;
/** the same paper looks the same after every reload */
export const seedOf = (line: { at: number }) => (line.at % 9973) / 9973;

export class Mine {
  private notes = new Map<string, { line: Line; note: OwnNote; button: HTMLButtonElement; stuck: string }>();
  private list = document.createElement('ul'); private card = document.createElement('section'); private chip = document.createElement('button');
  private round = -1;
  /** what happens when somebody wants to see where in the painting a line is */
  find?: (line: Line) => void;
  /** makes a picture of a line to keep or send (#14) */
  share?: (line: Line) => void;
  /** a line hangs there now, or does not any more */
  onChange?: () => void;
  /** something of a line could not be kept, and that was not known at first */
  onLost?: (line: Line, note: string) => void;
  private sleeping = false;
  /** touching a line does nothing while another one is being written */
  get asleep() { return this.sleeping; }
  /** a line is being written, a paper is in the hand, or the strip at the bottom has something to say */
  get busy() { return this.sleeping || !!this.reader.ref || !this.card.hidden; }
  set asleep(v: boolean) { this.sleeping = v; this.stack(); }

  constructor(private scene: Scene, private store: LineStore, private reader: Reader) {
    const { stage, app } = scene;
    this.list.className = 'mine'; this.list.setAttribute('aria-label', '내가 붙인 한 줄');
    this.card.className = 'card'; this.card.hidden = true; this.card.innerHTML = HTML; this.card.setAttribute('aria-label', '내가 붙인 한 줄');
    this.chip.type = 'button'; this.chip.className = 'chip'; this.chip.textContent = '내 한 줄'; this.chip.hidden = true;
    stage.append(this.list); app.append(this.card); (app.querySelector('#side') ?? app).append(this.chip);
    el(this.card, '#card-close').onclick = () => this.close();
    this.card.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
    // one after the other, newest first
    this.chip.onclick = () => {
      const all = [...this.notes.values()]; if (!all.length) return;
      this.round = (this.round <= 0 ? all.length : this.round) - 1; this.show(all[this.round].line, this.chip);
    };

    reader.offers.push((paper, { row }) => {
      const line = this.notes.get(paper.ref)?.line; if (!line) return;
      const add = (text: string, run: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'plain'; b.textContent = text; b.onclick = run; row.append(b); };
      add('떼어 내기', () => this.remove(line)); if (this.find) add('그림에서 찾기', () => { this.close(); this.find!(line); });
      if (this.share) add('이미지 저장', () => this.share!(line));
    });

    const old = store.lines.filter(l => this.panelOf(l) >= 0); old.forEach((line, i) => this.adopt(line, this.hang(line, old.length - i > SHARP ? 0.5 : 1)));
  }

  private panelOf(line: Line) { return this.scene.panels.findIndex(p => p.key === line.spot.panel); }
  private hang(line: Line, sharp = 1): OwnNote {
    const { wall, art } = this.scene, { x, y, rot } = line.spot;
    const note = new OwnNote(wall, this.panelOf(line), drawFace(line, art, sharp), paperOf(line.paper).color, formOf(line.form), planOf(line.form).sheet, seedOf(line), pinOf(line));
    note.hang(x, y, rot); return note;
  }

  /** Opens the own line under a point of the screen; from further away than one panel a touch means the panel. */
  tapped(at: { x: number; y: number }): boolean {
    const { camera } = this.scene, here = this.scene.here(), p = toPanel(camera, here, at.x, at.y);
    const hit = camera.wide > 0.02 ? undefined : [...this.notes.values()].reverse().find(n => this.panelOf(n.line) === here && n.note.contains(p.x, p.y));
    this.close(); if (hit) this.show(hit.line);
    return !!hit;
  }

  /** Places of a panel that the next paper should not hide. */
  taken(panel: number): Taken[] {
    return [...this.notes.values()].filter(({ line }) => this.panelOf(line) === panel).map(({ line }) => ({ x: line.spot.x, y: line.spot.y, ...formOf(line.form) }));
  }

  /** Photos were found later than the wall was ready. */
  refresh() { for (const { line, note } of this.notes.values()) if (photosOf(line).length) note.face = drawFace(line, this.scene.art); this.scene.changed(); }
  /** Where a thread is tied: right below the head of the pin. */
  tie(id: string): Tie | undefined {
    const n = this.notes.get(id); if (!n) return undefined;
    const { x, y, rot } = n.line.spot, pin = pinOf(n.line), up = pin.y - 0.045, c = Math.cos(rot), s = Math.sin(rot); return { panel: this.panelOf(n.line), x: x + pin.x * c - up * s, y: y + pin.x * s + up * c, way: rot };
  }
  look(id: string) { const l = this.notes.get(id)?.line; return l && { text: titleOf(l), color: paperOf(l.paper).color, dark: paperOf(l.paper).dark, sheet: Math.max(0, planOf(l.form).sheet) }; }
  take(id: string) { const l = this.notes.get(id)?.line; if (l) this.show(l); }
  /** All lines on the wall, oldest first. */
  get lines(): Line[] { return [...this.notes.values()].map(n => n.line); }
  /** Which of them are lit, while a topic is. */
  light(ids: Set<string>) { for (const [id, n] of this.notes) { n.note.lit = ids.has(id) ? 1 : 0; n.button.parentElement!.toggleAttribute('data-lit', ids.has(id)); } }
  /** What else there is to say about a line, for screen readers. */
  tellAbout(id: string, more: string) { const n = this.notes.get(id); if (n) n.button.setAttribute('aria-description', [n.stuck, more].filter(Boolean).join('. ')); }

  /** Newer lines hang over older ones. A thread never runs across a photo sticker, it passes behind; while a paper is carried over the wall, photos lie as low as all others. */
  private stack() { [...this.notes.values()].forEach(({ line, note }, i) => { note.order = (line.form === 'photo' && !this.sleeping ? THREADS + 1 : 3) + i * 0.01; }); }

  has(line: Line) { return this.notes.has(line.id); }
  /** Runs something with the line hanging on the wall as part of the painting, also while it is in the hand or still has its own colour. */
  hung<T>(line: Line, run: () => T): T {
    const n = this.notes.get(line.id)?.note; if (!n) return run();
    const { fade, soak } = n; n.fade = n.soak = 1; try { return run(); } finally { Object.assign(n, { fade, soak }); }
  }
  /** 0 = the line keeps its own colour from afar, 1 = it takes on the painting */
  soak(line: Line, v: number) { const n = this.notes.get(line.id); if (n) n.note.soak = v; }

  /** Takes over a paper that hangs on the wall. */
  adopt(line: Line, note: OwnNote) {
    const li = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.textContent = titleOf(line); button.setAttribute('aria-label', `${line.mind}: ${titleOf(line)}`);
    const stuck = line.stickers.map(p => this.scene.art.pictures.of(p.kind)?.name).filter(Boolean); const told = stuck.length ? `꾸민 것: ${stuck.join(', ')}` : ''; if (told) button.setAttribute('aria-description', told);
    button.onclick = () => this.show(line, button);
    li.append(button); this.list.append(li);
    this.notes.set(line.id, { line, note, button, stuck: told }); this.stack(); this.chip.hidden = false; this.round = -1; this.onChange?.();
    this.scene.changed();
  }

  /** Where an own line hangs, for anything that points at it. */
  locate(id: string) { const l = this.notes.get(id)?.line; return l && { panel: this.panelOf(l), x: l.spot.x, y: l.spot.y, rot: l.spot.rot, ...formOf(l.form) }; }

  /** Takes a line into the hand. */
  show(line: Line, back?: HTMLElement) {
    if (this.asleep) return;
    this.close();
    const { camera, approach, art } = this.scene, panel = this.panelOf(line), { x, y, rot } = line.spot, size = formOf(line.form), paper = paperOf(line.paper);
    if (back) approach(panel, { x, y }, Math.min(camera.view.h, camera.nearHeight * 1.3), 900);
    this.reader.take({
      ref: line.id, name: '내가 붙인 한 줄', text: `${line.mind}: ${titleOf(line)}`, panel, x, y, rot, w: size.w, h: size.h, color: paper.color, dark: paper.dark, sheet: planOf(line.form).sheet,
      tags: w => tagBoxes(line, pen).map(b => { const high = Math.max(44, b.h * w); return { topic: b.topic, x: b.x * w - 4, y: (b.y + b.h / 2) * w - high / 2, w: b.w * w + 8, h: high }; }),
      write: (on, w) => {
        const face = paintFace(line, art, Math.round(w * Math.min(3, Math.max(2, devicePixelRatio))));      // larger than the paper, pieces may stick out
        face.style.cssText = `position:absolute;left:${-MARGIN * w}px;top:${-MARGIN * w}px;width:${(1 + 2 * MARGIN) * w}px;height:${(tall(line.form) + 2 * MARGIN) * w}px`; on.append(face);
      },
      off: gone => { const n = this.notes.get(line.id)?.note; if (n) n.fade = gone ? 0 : 1; },
    }, back);
  }

  /** Keeps the photos of a line. They take a moment longer than words, and more room: plain words if that did not work. */
  async keepPhotos(line: Line): Promise<string | undefined> {
    if (!photosOf(line).length || await this.scene.photos.keep(line)) return undefined;
    if (line.form === 'photo') this.store.remove(line.id);             // without its photo there is nothing to hang up again
    return '저장 공간이 모자라서 사진은 지금만 보여요. 새로고침하면 사라져요.';
  }

  /** The strip at the bottom that tells what has just happened to a line. */
  tell(head: string, line: Line, act = '', run = () => {}) {
    this.reader.putBack(false);
    el(this.card, '#card-head').textContent = head; el(this.card, '#card-text').textContent = `“${titleOf(line)}”`;
    const b = el(this.card, '#card-act'); b.textContent = act; b.hidden = !act; b.onclick = run; this.card.hidden = false; this.scene.app.classList.add('reading');
    this.scene.say(`${head} ${line.mind}: ${titleOf(line)}`); el(this.card, '#card-close').focus({ preventScroll: true });
  }

  /** Puts everything away that is open. */
  close() {
    this.reader.putBack(); if (this.card.hidden) return;
    this.card.hidden = true; this.scene.app.classList.remove('reading'); this.scene.stage.focus({ preventScroll: true }); this.scene.changed();
  }

  /** The paper falls out of the hand. */
  remove(line: Line) {
    const n = this.notes.get(line.id); if (!n) return;
    this.store.remove(line.id); void this.scene.photos.forget(line, this.store.lines); this.notes.delete(line.id); n.button.parentElement!.remove(); this.chip.hidden = !this.notes.size; this.round = -1;
    n.note.dispose(); this.onChange?.(); if (this.reader.ref === line.id) this.reader.drop();
    this.tell('한 줄을 떼어 냈어요. 다시 붙일 수도 있어요.', line, '다시 붙이기', () => {
      const kept = this.store.add(line), photos = this.keepPhotos(line); this.adopt(line, this.hang(line)); this.close(); this.scene.say('제자리에 다시 붙였어요.');
      void photos.then(note => { const lost = kept ? note : ONLY_NOW; if (lost) this.onLost?.(line, `제자리에 다시 붙였어요. ${lost}`); });
    });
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

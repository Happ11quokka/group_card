// The wall as text. Screen readers read it, the browser tests look things up in it, and it lies
// exactly over the drawn paper, so touching a note with a screen reader finds the right one.
//
// The notes and the picture of the panel one stands at are written out. From afar there is one button for each panel.
import { PANEL, type Sheet } from './layout';
import type { Camera } from './camera';
import { absent, type PanelInfo } from './data/panels';
import type { SampleLine } from './data/samples';
import { DRAWN } from './pieces';
import { outline, project } from './screen';
import type { Note } from './wall/wall';

const PX = 100;                                    // CSS px per panel unit before scaling

/** What hangs on one panel: `line` of a note counts in `lines`. */
export interface Hung<L extends { text: string } = SampleLine> { sheets: Sheet[]; written: Note[]; lines: L[] }

export interface TextParts { box: HTMLElement; notes: HTMLElement; picture: HTMLElement; status: HTMLElement; panels: HTMLElement }

/** One example in the list. `again`: the same words are already further up. */
interface Item { li: HTMLLIElement; button: HTMLButtonElement; note: Note; x: number; y: number; again: boolean; marked: boolean }

export class TextLayer {
  /** somebody wants to read an example; its button gets the focus back afterwards */
  onRead?: (panel: number, note: Note, button: HTMLElement) => void;
  /** the keyboard has reached an example: it has to be visible */
  onReach?: (panel: number, at: { x: number; y: number }) => void;
  /** panels whose picture did not come at all */
  absent = new Set<number>();
  private items: Item[] = [];
  private current?: Item;                           // the one example the Tab key stops at
  private marked: Set<Note>[] = [];
  private lit?: Set<Note>[]; private topic = '';    // while a topic is lit: its papers on every panel
  private told: Map<Note, string>[] = [];
  private ring = document.createElement('i');       // shows it; the list itself is invisible
  private stage = '';
  private at = -1;                                  // panel whose notes are written out
  private late = 0;
  private hung: (Hung<{ text: string }> | undefined)[] = [];
  private buttons: HTMLButtonElement[];

  constructor(private parts: TextParts, private infos: PanelInfo[], enter: (panel: number) => void, private beside = ' 두루마리 네 개를 열면 여럿이 이어 쓴 글이 나와요.') {
    parts.box.style.width = `${PANEL.w * PX}px`; parts.box.style.height = `${PANEL.h * PX}px`;
    this.buttons = infos.map((p, i) => {
      const b = document.createElement('button'), name = document.createElement('span');
      b.type = 'button'; b.onclick = () => enter(i); b.setAttribute('aria-label', `${p.title} 그림 가까이 보기`); b.setAttribute('aria-description', p.alt);
      name.textContent = p.title; b.append(name); return b;
    });
    parts.panels.replaceChildren(...this.buttons);
    this.ring.className = 'reached'; this.ring.hidden = true; parts.box.after(this.ring);
    parts.notes.addEventListener('keydown', e => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!way || !this.current) return;
      e.preventDefault(); e.stopPropagation();        // these keys choose a paper here; on the wall itself they move the wall
      const { x, y } = this.current;
      const next = this.items.filter(i => this.isUp(i)).map(i => ({ i, along: (i.x - x) * way[0] + (i.y - y) * way[1], aside: Math.abs((i.x - x) * way[1]) + Math.abs((i.y - y) * way[0]) }))
        .filter(o => o.along > 0.12 && o.aside < o.along * 2.5).sort((a, b) => a.along + a.aside * 2 - b.along - b.aside * 2)[0]?.i;
      if (next) { this.stopAt(next); next.button.focus({ preventScroll: true }); }
    });
    parts.notes.addEventListener('focusin', e => {
      const i = this.items.find(o => o.button === e.target); if (!i) return;
      this.stopAt(i); this.ring.hidden = !i.button.matches(':focus-visible'); this.onReach?.(this.at, i);
    });
    parts.notes.addEventListener('focusout', () => { this.ring.hidden = true; });
  }

  /** Call it when the paper of a panel is up. */
  show(panel: number, hung: Hung<{ text: string }>) {
    this.hung[panel] = hung;
    if (panel === this.at || this.at < 0) { this.at = panel; this.writeNotes(); }
  }

  private standAt(panel: number) {
    this.parts.picture.setAttribute('aria-label', this.absent.has(panel) ? absent(this.infos[panel]) : this.infos[panel].alt);
    if (panel === this.at) return;
    // Hundreds of list items: not while someone is passing by on the way to another panel.
    this.at = panel; clearTimeout(this.late); this.late = window.setTimeout(() => this.writeNotes(), 150);
  }

  private writeNotes() {
    const { sheets = [], written = [], lines = [] } = this.hung[this.at] ?? {}, seen = new Set<number>();
    const { notes, box } = this.parts; if (notes.contains(document.activeElement)) box.parentElement!.focus();
    this.current = undefined;
    this.items = written.map(note => {
      const { sheet, line, size } = note, s = sheets[sheet], li = document.createElement('li'), button = document.createElement('button');
      button.type = 'button'; button.tabIndex = -1; button.textContent = lines[line].text; li.append(button);
      if (note.stuck) li.dataset.sticker = DRAWN[note.stuck.cell].name;
      button.onclick = () => this.onRead?.(this.at, note, button);
      li.style.cssText = `left:${(s.x - s.w / 2) * PX}px;top:${(PANEL.h - s.y - s.h / 2) * PX}px;width:${s.w * PX}px;height:${s.h * PX}px;font-size:${size * PX}px`;
      const again = seen.has(line); seen.add(line);
      return { li, button, note, x: s.x, y: s.y, again, marked: false };
    });
    this.items.forEach(i => this.label(i)); notes.replaceChildren(...this.items.map(i => i.li));
  }

  private label(i: Item) {
    i.marked = !!this.marked[this.at]?.has(i.note); const told = this.told[this.at]?.get(i.note), lit = !!this.lit?.[this.at]?.has(i.note);
    i.li.toggleAttribute('data-lit', lit); if (told) i.button.setAttribute('aria-description', told); else i.button.removeAttribute('aria-description');
    // repeats are only read out once, unless they are special; while a topic is lit only its papers count
    if (i !== this.current && (!this.isUp(i) || (i.again && !i.marked && !told))) i.li.setAttribute('aria-hidden', 'true'); else i.li.removeAttribute('aria-hidden');
    const more = [lit && `#${this.topic}`, i.marked && '나도요 도장을 찍은 글'].filter(Boolean);
    if (more.length) i.button.setAttribute('aria-label', `${i.button.textContent} (${more.join(', ')})`); else i.button.removeAttribute('aria-label');
  }

  private stopAt(i: Item) {
    const old = this.current; if (old === i) return;
    this.current = i; i.button.tabIndex = 0; this.label(i);
    if (old) { old.button.tabIndex = -1; this.label(old); }
  }

  private isUp(i: Item) { return !this.lit?.[this.at]?.size || this.lit[this.at].has(i.note); }

  /** Only these examples are lit now; undefined: all are as usual. */
  light(notes: Set<Note>[] | undefined, topic = '') { this.lit = notes; this.topic = topic; this.items.forEach(i => this.label(i)); }

  /** More about some examples of a panel, read out after their text. */
  tellAbout(panel: number, more: Map<Note, string>) { this.told[panel] = more; if (panel === this.at) this.items.forEach(i => this.label(i)); }

  /** These examples of a panel carry the visitor's stamp. */
  mark(panel: number, notes: Set<Note>) {
    this.marked[panel] = notes; if (panel === this.at) for (const i of this.items) if (i.marked !== notes.has(i.note)) this.label(i);
  }

  /** `panel` is the one the visitor stands at. */
  update(camera: Camera, panel: number) {
    const { far, wide, fold } = camera, whole = wide > 0.9;
    this.standAt(panel);
    const frame = (el: HTMLElement, i: number, w: number, h: number) => {
      const c = outline(camera.screen, i, camera.view, fold, camera.width, camera.height);
      // on a folded screen the upper and lower edges are slanted; the box takes their middle
      const left = c[0].x, right = c[1].x, top = (c[0].y + c[1].y) / 2, bottom = (c[2].y + c[3].y) / 2;
      if (w) el.style.transform = `translate(${left}px, ${top}px) scale(${(right - left) / w}, ${(bottom - top) / h})`;
      else el.style.cssText = `left:${left}px;top:${top}px;width:${right - left}px;height:${bottom - top}px`;
    };
    frame(this.parts.box, panel, PANEL.w * PX, PANEL.h * PX);
    // the Tab key stops at the example in the middle of the screen
    if (!this.parts.notes.contains(document.activeElement) && this.items.length) {
      const o = camera.screen.panels[this.at], away = (i: Item) => Math.hypot(i.x + o.x - camera.view.x, i.y + o.y - camera.view.y);
      const up = this.items.filter(i => this.isUp(i));      // none while the list of another panel is on its way
      this.stopAt((up.length ? up : this.items).reduce((a, b) => away(b) < away(a) ? b : a));
    }
    if (!this.ring.hidden && this.current) {
      const s = this.hung[this.at]!.sheets[this.current.note.sheet], k = camera.pxPerUnit, at = project(camera.screen, this.at, s, camera.view, fold, camera.width, camera.height);
      this.ring.style.cssText = `left:${at.x - s.w * k / 2}px;top:${at.y - s.h * k / 2}px;width:${s.w * k}px;height:${s.h * k}px;transform:rotate(${-s.rot}rad)`;
    }
    if (whole) this.buttons.forEach((b, i) => frame(b, i, 0, 0));
    if (this.parts.panels.hidden === whole) {
      // someone who entered a panel with the keyboard goes on with the keys of the wall
      const inside = this.parts.panels.contains(document.activeElement);
      this.parts.panels.hidden = !whole; if (inside) this.parts.box.parentElement!.focus();
    }

    const { title } = this.infos[panel], gaps = [...this.absent].sort().map(i => this.infos[i]);
    const stage = whole ? `${gaps.length ? `그림들이 보여요. ${absent(...gaps)}` : '여섯 그림이 모두 보여요.'} 하나를 고르면 가까이 볼 수 있어요.${this.beside}`
      : wide > 0.12 ? '그림들이 펼쳐지고 있어요.' : this.absent.has(panel) ? absent(this.infos[panel]) : far >= 0.9 ? `${title} 그림이 다 보여요.`
      : far >= 0.3 ? '종이들이 그림으로 모이고 있어요.' : '한 줄을 읽을 수 있는 거리예요.';
    if (stage !== this.stage) { this.stage = stage; this.parts.status.textContent = stage; }
  }
}

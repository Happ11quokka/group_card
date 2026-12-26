// The wall as text. Screen readers read it, the browser tests look things up in it, and it lies
// exactly over the drawn paper, so touching a note with a screen reader finds the right one.
//
// The notes and the picture of the panel one stands at are written out. From afar there is one button for each panel.
import { PANEL, type Sheet } from './layout';
import type { Camera } from './camera';
import type { PanelInfo } from './data/panels';
import type { SampleLine } from './data/samples';
import { outline } from './screen';
import type { Stuck } from './wall/sticking';
import type { Written } from './wall/writing';
import { DRAWN } from './pieces';

const PX = 100;                                    // CSS px per panel unit before scaling

/** What hangs on one panel. */
export interface Hung { sheets: Sheet[]; written: Written[]; lines: SampleLine[]; stuck: Stuck[] }

export interface TextParts { box: HTMLElement; notes: HTMLElement; picture: HTMLElement; status: HTMLElement; panels: HTMLElement }

export class TextLayer {
  private stage = '';
  private at = -1;                                  // panel whose notes are written out
  private late = 0;
  private hung: (Hung | undefined)[] = [];
  private buttons: HTMLButtonElement[];

  constructor(private parts: TextParts, private infos: PanelInfo[], enter: (panel: number) => void) {
    parts.box.style.width = `${PANEL.w * PX}px`; parts.box.style.height = `${PANEL.h * PX}px`;
    this.buttons = infos.map((p, i) => {
      const b = document.createElement('button'), name = document.createElement('span');
      b.type = 'button'; b.onclick = () => enter(i); b.setAttribute('aria-label', `${p.title} 폭으로 들어가기`); b.setAttribute('aria-description', p.alt);
      name.textContent = p.title; b.append(name); return b;
    });
    parts.panels.replaceChildren(...this.buttons);
  }

  /** Call it when the paper of a panel is up. */
  show(panel: number, hung: Hung) {
    this.hung[panel] = hung;
    if (panel === this.at || this.at < 0) { this.at = panel; this.writeNotes(); }
  }

  private standAt(panel: number) {
    this.parts.picture.setAttribute('aria-label', this.infos[panel].alt);
    if (panel === this.at) return;
    // Hundreds of list items: not while someone is passing by on the way to another panel.
    this.at = panel; clearTimeout(this.late); this.late = window.setTimeout(() => this.writeNotes(), 150);
  }

  private writeNotes() {
    const { sheets = [], written = [], lines = [], stuck = [] } = this.hung[this.at] ?? {}, seen = new Set<number>();
    const on = new Map(stuck.map(t => [t.sheet, DRAWN[t.cell].name]));
    this.parts.notes.replaceChildren(...written.map(({ sheet, line, size }) => {
      const s = sheets[sheet], li = document.createElement('li');
      li.textContent = lines[line].text; if (on.has(sheet)) li.dataset.sticker = on.get(sheet);
      li.style.cssText = `left:${(s.x - s.w / 2) * PX}px;top:${(PANEL.h - s.y - s.h / 2) * PX}px;width:${s.w * PX}px;height:${s.h * PX}px;font-size:${size * PX}px`;
      if (seen.has(line)) li.setAttribute('aria-hidden', 'true');      // repeats are only read once
      seen.add(line);
      return li;
    }));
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
    if (whole) this.buttons.forEach((b, i) => frame(b, i, 0, 0));
    if (this.parts.panels.hidden === whole) {
      // someone who entered a panel with the keyboard goes on with the keys of the wall
      const inside = this.parts.panels.contains(document.activeElement);
      this.parts.panels.hidden = !whole; if (inside) this.parts.box.parentElement!.focus();
    }

    const { title } = this.infos[panel], stage = whole ? '여섯 폭 병풍이 모두 보여요. 한 폭을 고르면 가까이 볼 수 있어요.'
      : wide > 0.12 ? '병풍이 펼쳐지고 있어요.' : far >= 0.9 ? `${title} 그림 한 폭이 보여요.`
      : far >= 0.3 ? '종이들이 그림으로 모이고 있어요.' : '한 줄을 읽을 수 있는 거리예요.';
    if (stage !== this.stage) { this.stage = stage; this.parts.status.textContent = stage; }
  }
}

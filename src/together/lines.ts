// The real lines on the public wall. Each hangs on the sheet the server gave it (src/data/slots.json); all other sheets are blank. On the
// wall there are only its words. Taken into the hand it is the paper its writer has made, with colour, stickers and seal.
//
// Whatever can be done with a line one reads goes into `reader.offers`, as in compose/mine.ts: the ref of the paper is the id of the line,
// and `at(id)` has the line itself. 나도요 and reports are there (agree.ts), red threads (#26) find their ends with `at`.
import { toPanel, toScreen, type Scene } from '../compose/scene';
import SHEETS from '../data/sheets.json';
import SLOTS from '../data/slots.json';
import type { Sheet } from '../layout';
import { paperOf } from '../line';
import { MARGIN, tall } from '../pieces';
import type { Reader } from '../read/reader';
import { noteAt } from '../read/touch';
import type { Point } from '../screen';
import { unpack, type Packed, type Slot } from '../slots';
import type { Hung, TextLayer } from '../textLayer';
import { paintFace, planOf, type FaceArt } from '../wall/face';
import { onSheet } from '../wall/fill';
import type { Note } from '../wall/wall';
import { roomOn } from '../wall/writing';
import type { Up } from './gather';

/** A line as it hangs. */
export interface Hanging { panel: number; note: Note; sheet: Sheet; line: Up }
/** in whose hand a place is written, see HANDS: the same for everybody */
const handAt = (slot: number) => [0, 0, 1, 1, 2][slot % 5];

export class Lines {
  /** What hangs on each panel. */
  readonly hung: Hung<Up>[] = (SHEETS as Packed[][]).map(all => ({ sheets: all.map(unpack), written: [], lines: [] }));
  all: Hanging[] = [];
  /** the visitor has found out that papers can be taken */
  known = false;

  constructor(private scene: Pick<Scene, 'app' | 'stage' | 'camera' | 'wall' | 'calm' | 'changed' | 'approach' | 'here' | 'panels'>, private reader: Reader, private texts: TextLayer, private art: FaceArt) {
    texts.onRead = (panel, note, button) => this.open(this.found(panel, note), button);
    texts.onReach = (panel, at) => { if (!this.seen(panel, at)) scene.approach(panel, at, Math.min(scene.camera.view.h, scene.camera.nearHeight), 500); scene.changed(); };
    scene.stage.addEventListener('pointermove', e => { if (!e.buttons && e.pointerType === 'mouse') scene.stage.classList.toggle('on-paper', !!this.under({ x: e.clientX, y: e.clientY })); });
    reader.offers.push(paper => { if (this.at(paper.ref)?.line.waiting) reader.note('확인 중이에요. 확인하고 나면 모두에게 보여요.'); });
  }

  /** Puts up the blank paper of a panel. */
  blank(panel: number) { this.scene.wall.hangBlank(panel, this.hung[panel].sheets, this.scene.panels[panel].seed); this.texts.show(panel, this.hung[panel]); }

  /** These lines are on the wall now, and no others. Every panel has its blank paper by then. */
  show(all: Up[]) {
    this.hung.forEach((h, panel) => {
      const here = all.flatMap(line => { const [p, sheet] = SLOTS[line.slot ?? -1] as Slot | undefined ?? [], room = p === panel && roomOn(h.sheets, sheet!); return room ? [{ line, sheet: sheet!, room }] : []; });
      h.lines = here.map(o => o.line); h.written = this.scene.wall.write(panel, here.map(({ line, sheet, room }) => ({ sheet, room, text: onSheet(line.text), hand: handAt(line.slot!) })));
      this.texts.show(panel, h);
      this.texts.tellAbout(panel, new Map(h.written.flatMap(n => { const { mine, waiting } = h.lines[n.line]; return mine ? [[n, waiting ? '내가 쓴 글. 지금은 확인 중이에요' : '내가 쓴 글'] as const] : []; })));
    });
    this.all = this.hung.flatMap((h, panel) => h.written.map(n => this.found(panel, n))); this.scene.changed();
  }

  /** Nobody can read this line any more: its paper falls out of the hand, and a blank one hangs in its place. */
  remove(id: string) {
    const f = this.at(id); if (!f) return; if (this.reader.ref === id) this.reader.drop();
    this.scene.wall.takeOff(f.panel, f.note.sheet, f.sheet, false); this.show(this.all.filter(o => o !== f).map(o => o.line));
  }

  private found(panel: number, note: Note): Hanging { const h = this.hung[panel]; return { panel, note, sheet: h.sheets[note.sheet], line: h.lines[note.line] }; }
  /** Where a line hangs. undefined: not on this screen. */
  at(id: string): Hanging | undefined { return this.all.find(f => f.line.id === id); }
  /** The newest line of a panel. */
  newest(panel: number) { return this.all.filter(f => f.panel === panel).sort((a, b) => b.line.at - a.line.at)[0]; }
  /** The line closest to a point of the screen, on the panel one stands at. */
  closest(at: Point): Hanging | undefined {
    const panel = this.scene.here(), p = toPanel(this.scene.camera, panel, at.x, at.y), away = (f: Hanging) => Math.hypot(f.sheet.x - p.x, f.sheet.y - p.y);
    return this.all.filter(f => f.panel === panel).sort((a, b) => away(a) - away(b))[0];
  }

  private under(at: Point): Hanging | undefined {
    const { camera } = this.scene, panel = this.scene.here(), note = camera.far > 0.9 ? undefined : noteAt(this.hung[panel], toPanel(camera, panel, at.x, at.y), 16 / camera.pxPerUnit);
    return note && this.found(panel, note);
  }
  /** A short touch on the wall. True if it took a paper or put one back. */
  tapped(at: Point): boolean {
    const f = this.under(at), had = this.reader.ref; if (f && f.line.id !== had) this.open(f); else this.reader.putBack(); return !!f || !!had;
  }

  /** Near enough to read and not behind the title or the buttons. */
  private seen(panel: number, at: Point) { const c = this.scene.camera, p = toScreen(c, panel, at.x, at.y); return c.far < 0.5 && p.x > 70 && p.y > 120 && p.x < c.width - 70 && p.y < c.height - 150; }

  /** Takes a line into the hand. `back`: chosen from the list, for example by a screen reader; the wall comes along. */
  open({ panel, note, sheet, line }: Hanging, back?: HTMLElement) {
    this.known = true; const { wall, camera } = this.scene, { x, y, w, h, rot } = sheet, paper = paperOf(line.paper), draft = { ...line, topics: [] };
    if (back && !this.seen(panel, sheet)) this.scene.approach(panel, { x, y }, camera.nearHeight, 700);
    this.reader.take({
      ref: line.id, name: line.mine ? '내가 쓴 한 줄' : '벽에 붙은 한 줄', text: line.mind ? `${line.mind}: ${line.text}` : line.text,
      panel, x, y, w, h, rot, shape: 1 / tall(line.form), color: paper.color, dark: paper.dark, sheet: planOf(line.form).sheet,
      write: (on, w) => {
        const face = paintFace(draft, this.art, Math.round(w * Math.min(3, Math.max(2, devicePixelRatio))));      // larger than the paper, pieces may stick out
        face.style.cssText = `position:absolute;left:${-MARGIN * w}px;top:${-MARGIN * w}px;width:${(1 + 2 * MARGIN) * w}px;height:${(tall(line.form) + 2 * MARGIN) * w}px`; on.append(face);
      },
      off: gone => wall.takeOff(panel, note.sheet, sheet, gone),
    }, back);
  }
}

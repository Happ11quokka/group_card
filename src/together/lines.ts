// The real lines on the public wall. Each hangs on the sheet the server gave it (src/data/slots.json); all other sheets are blank. On the
// wall there are only its words. Taken into the hand it is the paper its writer has made, with colour, stickers and seal.
//
// Whatever can be done with a line one reads goes into `reader.offers`, as in compose/mine.ts: the ref of the paper is the id of the line,
// and `at(id)` has the line itself. 나도요 and reports are there (agree.ts). Red threads and the light of a topic ask papers.ts.
import { toPanel, toScreen, type Scene } from '../compose/scene';
import SHEETS from '../data/sheets.json';
import SLOTS from '../data/slots.json';
import type { Sheet } from '../layout';
import { paperOf } from '../line';
import { tall } from '../pieces';
import { drawn, stuckOn } from '../read/drawn';
import type { Paper, Reader } from '../read/reader';
import { contains, noteAt } from '../read/touch';
import type { Point } from '../screen';
import { agreed } from '../shared/words';
import { unpack, type Packed, type Slot } from '../slots';
import type { Hung, TextLayer } from '../textLayer';
import { planOf, type FaceArt } from '../wall/face';
import { onSheet } from '../wall/fill';
import type { Note } from '../wall/wall';
import { roomOn } from '../wall/writing';
import type { Up } from './gather';
import { dressed, isPhoto } from './keepsake';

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
  /** the papers are other ones now */
  onShow?: () => void;
  /** While a topic is lit, only its papers are for taking: true for a sheet that has stepped back. */
  dim?: (panel: number, note: Note) => boolean;
  private more = new Map<string, string>();

  constructor(private scene: Pick<Scene, 'app' | 'stage' | 'camera' | 'wall' | 'calm' | 'changed' | 'approach' | 'here' | 'panels'>, private reader: Reader, private texts: TextLayer, private art: FaceArt) {
    texts.onRead = (panel, note, button) => this.open(this.found(panel, note), button);
    texts.onReach = (panel, at) => { if (!this.seen(panel, at)) scene.approach(panel, at, Math.min(scene.camera.view.h, scene.camera.nearHeight), 500); scene.changed(); };
    scene.stage.addEventListener('pointermove', e => { if (!e.buttons && e.pointerType === 'mouse') scene.stage.classList.toggle('on-paper', !!this.under({ x: e.clientX, y: e.clientY })); });
    reader.offers.push(paper => {
      const line = this.at(paper.ref)?.line; if (!line?.mine) return;
      reader.note([line.waiting && '확인 중이에요. 확인하고 나면 모두에게 보여요.', dressed(line.id)?.some(isPhoto) && '사진은 이 기기에서만 보여요.', !line.waiting && agreed(line.metoo)].filter(Boolean).join(' '));
    });
  }

  /** Puts up the blank paper of a panel. */
  blank(panel: number) { this.scene.wall.hangBlank(panel, this.hung[panel].sheets, this.scene.panels[panel].seed); this.texts.show(panel, this.hung[panel]); }

  /** These lines are on the wall now, and no others. Every panel has its blank paper by then. */
  show(all: Up[]) {
    this.hung.forEach((h, panel) => {
      const here = all.flatMap(line => { const [p, sheet] = SLOTS[line.slot ?? -1] as Slot | undefined ?? [], room = p === panel && roomOn(h.sheets, sheet!); return room ? [{ line, sheet: sheet!, room }] : []; });
      h.lines = here.map(o => o.line); h.written = this.scene.wall.write(panel, here.map(({ line, sheet, room }) => ({ sheet, room, text: onSheet(line.text), hand: handAt(line.slot!) })));
      this.texts.show(panel, h);
    });
    this.all = this.hung.flatMap((h, panel) => h.written.map(n => this.found(panel, n))); this.told(); this.onShow?.(); this.scene.changed();
  }

  /** What else there is to say about some lines, for screen readers: the threads they are tied to. */
  tell(more: Map<string, string>) { this.more = more; this.told(); }
  private told() {
    this.hung.forEach((h, panel) => this.texts.tellAbout(panel, new Map(h.written.flatMap(n => {
      const { id, mine, waiting } = h.lines[n.line], about = [mine && '내가 쓴 글', mine && waiting && '지금은 확인 중이에요', this.more.get(id)].filter(Boolean); return about.length ? [[n, about.join('. ')] as const] : [];
    }))));
  }

  /** Nobody can read this line any more: its paper falls out of the hand, and a blank one hangs in its place. */
  remove(id: string) {
    const f = this.at(id); if (!f) return; if (this.reader.ref === id) this.reader.drop();
    this.scene.wall.takeOff(f.panel, f.note.sheet, f.sheet, false); this.show(this.all.filter(o => o !== f).map(o => o.line));
  }

  private found(panel: number, note: Note): Hanging { const h = this.hung[panel]; return { panel, note, sheet: h.sheets[note.sheet], line: h.lines[note.line] }; }
  /** Where a line hangs. undefined: not on this screen. */
  at(id: string): Hanging | undefined { return this.all.find(f => f.line.id === id); }
  /** The lines of a panel, or of all, newest first. */
  newest(panel?: number) { return this.all.filter(f => panel === undefined || f.panel === panel).sort((a, b) => b.line.at - a.line.at); }
  /** The line closest to a point of the screen, on the panel one stands at. */
  closest(at: Point): Hanging | undefined {
    const panel = this.scene.here(), p = toPanel(this.scene.camera, panel, at.x, at.y), away = (f: Hanging) => Math.hypot(f.sheet.x - p.x, f.sheet.y - p.y);
    return this.all.filter(f => f.panel === panel).sort((a, b) => away(a) - away(b))[0];
  }

  private under(at: Point): Hanging | undefined {
    const { camera } = this.scene, panel = this.scene.here(), h = this.hung[panel], p = toPanel(camera, panel, at.x, at.y); if (camera.far > 0.9) return undefined;
    // papers that are lit lie on top of all others
    const lit = this.dim && h.written.filter(n => contains(h.sheets[n.sheet], p) && !this.dim!(panel, n)).sort((a, b) => b.sheet - a.sheet)[0], note = lit ?? noteAt(h, p, 16 / camera.pxPerUnit);
    return note && this.found(panel, note);
  }
  /** A short touch on the wall. True if it took a paper or put one back. */
  tapped(at: Point): boolean {
    const f = this.under(at), had = this.reader.ref; if (f && !had && this.dim?.(f.panel, f.note)) return false;
    if (f && f.line.id !== had) this.open(f); else this.reader.putBack(); return !!f || !!had;
  }

  /** Near enough to read and not behind the title or the buttons. */
  private seen(panel: number, at: Point) { const c = this.scene.camera, p = toScreen(c, panel, at.x, at.y); return c.far < 0.5 && p.x > 70 && p.y > 120 && p.x < c.width - 70 && p.y < c.height - 150; }

  /** Takes a line into the hand. `back`: chosen from the list, for example by a screen reader; the wall comes along. */
  open(f: Hanging, back?: HTMLElement) {
    this.known = true; const { x, y } = f.sheet; if (back && !this.seen(f.panel, f.sheet)) this.scene.approach(f.panel, { x, y }, this.scene.camera.nearHeight, 700);
    this.reader.take(this.paper(f), back);
  }
  /** The paper as its writer has made it. Photos on it are seen only where it was written. */
  paper({ panel, note, sheet, line }: Hanging): Paper {
    const { x, y, w, h, rot } = sheet, { color, dark } = paperOf(line.paper), draft = { ...line, topics: [], stickers: line.mine && dressed(line.id) || line.stickers };
    return {
      ref: line.id, name: line.mine ? '내가 쓴 한 줄' : '벽에 붙은 한 줄', text: [line.mind ? `${line.mind}: ${line.text}` : line.text, stuckOn(draft, this.art)].filter(Boolean).join('. '),
      panel, x, y, w, h, rot, shape: 1 / tall(line.form), color, dark, sheet: planOf(line.form).sheet, ...drawn(draft, this.art),
      off: gone => this.scene.wall.takeOff(panel, note.sheet, sheet, gone),
    };
  }
}

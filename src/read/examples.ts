// The invented examples on the wall: touching one takes it into the hand, and there it can get a "나도요" stamp.
// How many people agree is never shown, because nobody can know it: a stamp is this visitor's own.
import { toPanel, toScreen, type Scene } from '../compose/scene';
import { luminance, type Sheet } from '../layout';
import { closest, exampleRef, readExample, type LineRef } from '../ref';
import type { Point } from '../screen';
import type { StampStore } from '../store';
import type { Hung, TextLayer } from '../textLayer';
import { cellStyle, DRAWN } from '../pieces';
import type { Stuck } from '../wall/sticking';
import { HANDS, wrap } from '../wall/ink';
import { INK, isDark, printPlace, type Prints } from '../wall/prints';
import type { Note } from '../wall/wall';
import { tiePlace, type Tie } from '../wall/ties';
import type { Paper, Reader, Tag } from './reader';

/** An example as it hangs. */
interface Found { panel: number; note: Note; sheet: Sheet }
/** where a line hangs, in panel units */
export interface Place { panel: number; x: number; y: number; w: number; h: number; rot: number }

const pen = document.createElement('canvas').getContext('2d')!;
const COLOR = { light: '#fcf5e3', dark: '#1f1a21', blue: '#1a2b66' };

export class Examples {
  /** Something may only be taken off the wall when this says so, for example not while writing. */
  free = () => true;
  /** papers in the hand: their prints are not on the wall either */
  private gone = new Set<Note>();
  /** the print has just come down on the paper, or has been taken back; a place for sounds (#14) */
  onStamp?: (there: boolean) => void;

  /** the visitor has found out that papers can be taken */
  known = false;

  constructor(private scene: Scene, private reader: Reader, private hung: (Hung | undefined)[], private store: StampStore, private prints: Prints, private texts: TextLayer) {
    reader.offers.push((paper, held) => { if (readExample(paper.ref)) this.offer(paper, held); });
    texts.onRead = (panel, note, button) => this.open(panel, note, button);
    texts.onReach = (panel, at) => { if (!this.seen(panel, at)) scene.approach(panel, at, Math.min(scene.camera.view.h, scene.camera.nearHeight), 500); scene.changed(); };
    // one can see beforehand what can be taken
    scene.stage.addEventListener('pointermove', e => { if (!e.buttons && e.pointerType === 'mouse') scene.stage.classList.toggle('on-paper', this.free() && !!this.under({ x: e.clientX, y: e.clientY })); });
  }

  private line(f: Found) { return this.hung[f.panel]!.lines[f.note.line]; }
  private ref(f: Found): LineRef { return exampleRef(this.scene.panels[f.panel].key, this.line(f).text, f.sheet); }

  /** The example a ref points at. undefined: no example, or its panel is not up yet. */
  private find(ref: LineRef): Found | undefined {
    const panel = this.scene.panels.findIndex(p => p.key === readExample(ref)?.panel), h = this.hung[panel]; if (!h) return undefined;
    const i = closest(ref, h.written.map(n => ({ text: h.lines[n.line].text, x: h.sheets[n.sheet].x, y: h.sheets[n.sheet].y })));
    return i === undefined ? undefined : { panel, note: h.written[i], sheet: h.sheets[h.written[i].sheet] };
  }
  /** The same example always gives the same ref; undefined: it does not hang here (any more). */
  settle(ref: LineRef): LineRef | undefined { const f = this.find(ref); return f && this.ref(f); }
  /** The example that hangs in one of the kept places, see data/answers.ts. */
  seated(panel: string, seat: number): LineRef | undefined {
    const i = this.scene.panels.findIndex(p => p.key === panel), note = this.hung[i]?.written.find(n => n.seat === seat);
    return note && this.ref({ panel: i, note, sheet: this.hung[i]!.sheets[note.sheet] });
  }
  /** Where a thread is sewn on that leads to this spot of the wall (flat coordinates). */
  tie(ref: LineRef, to: Point): Tie | undefined {
    const f = this.find(ref); if (!f) return undefined;
    const o = this.scene.camera.screen.panels[f.panel]; return { panel: f.panel, ...tiePlace(this.hung[f.panel]!.sheets, f.note, { x: to.x - o.x - f.sheet.x, y: to.y - o.y - f.sheet.y }) };
  }
  isOneOf(ref: LineRef, notes: Set<Note>[]) { const f = this.find(ref); return !!f && !!notes[f.panel]?.has(f.note); }
  /** What else there is to say about some examples, for screen readers: the threads they are tied to. */
  tellAbout(more: Map<LineRef, string>) {
    const all = this.scene.panels.map(() => new Map<Note, string>()); more.forEach((text, ref) => { const f = this.find(ref); if (f) all[f.panel].set(f.note, text); });
    all.forEach((m, i) => this.texts.tellAbout(i, m));
  }
  look(ref: LineRef) { const f = this.find(ref); return f && { text: this.line(f).text, color: f.sheet.color, dark: isDark(f.sheet), sheet: f.note.paper }; }
  take(ref: LineRef) { const f = this.find(ref); if (f) this.open(f.panel, f.note); }

  /** Where the example hangs that a ref points at (own lines: Mine.locate). */
  locate(ref: LineRef): Place | undefined {
    const f = this.find(ref); if (!f) return undefined;
    const { x, y, w, h, rot } = f.sheet; return { panel: f.panel, x, y, w, h, rot };
  }

  /** While a topic is lit, only its papers are for taking: true for a sheet that has stepped back. */
  dim?: (panel: number, note: Note) => boolean;

  /** The example under a point of the screen. Fingers are not exact: words close by count when there is only a scrap. */
  private under(at: { x: number; y: number }): Found | undefined {
    const { camera } = this.scene, panel = this.scene.here(), h = this.hung[panel]; if (!h || camera.wide > 0.02) return undefined;
    const p = toPanel(camera, panel, at.x, at.y), near = 16 / camera.pxPerUnit;
    /** distance to a box that is turned with its sheet, 0 = inside */
    const away = (s: Sheet, b: { x: number; y: number; w: number; h: number }) => {
      const dx = p.x - s.x, dy = p.y - s.y, c = Math.cos(s.rot), q = Math.sin(s.rot);
      return Math.hypot(Math.max(0, Math.abs(dx * c + dy * q - b.x) - b.w / 2), Math.max(0, Math.abs(dy * c - dx * q - b.y) - b.h / 2));
    };
    const notes = h.written.map(note => ({ panel, note, sheet: h.sheets[note.sheet] })), inside = (s: Sheet) => !away(s, { x: 0, y: 0, w: s.w, h: s.h });
    // papers that are lit lie on top of all others
    if (this.dim) { const lit = notes.filter(n => inside(n.sheet) && !this.dim!(panel, n.note)).sort((a, b) => b.note.sheet - a.note.sheet)[0]; if (lit) return lit; }
    const top = h.sheets.findLastIndex(inside); if (top < 0) return undefined;
    const hit = notes.find(n => n.note.sheet === top);
    return hit ?? notes.map(n => ({ n, d: away(n.sheet, n.note.room) })).filter(o => o.d < near).sort((a, b) => a.d - b.d)[0]?.n;
  }

  /** A short touch on the wall. True if it took a paper or put one back. */
  tapped(at: { x: number; y: number }): boolean {
    const f = this.under(at), had = this.reader.ref; if (f && this.dim?.(f.panel, f.note) && !had) return false;
    if (f && this.ref(f) !== had) this.open(f.panel, f.note); else this.reader.putBack();
    return !!f || !!had;
  }

  /** Near enough to read and not behind the title or the buttons. */
  private seen(panel: number, at: { x: number; y: number }) {
    const c = this.scene.camera, p = toScreen(c, panel, at.x, at.y);
    return c.far < 0.5 && p.x > 70 && p.y > 120 && p.x < c.width - 70 && p.y < c.height - 120;
  }

  open(panel: number, note: Note, back?: HTMLElement) {
    if (!this.free()) return;
    this.known = true;
    const sheet = this.hung[panel]!.sheets[note.sheet], f = { panel, note, sheet }, line = this.line(f), { x, y, w, h, rot } = sheet;
    // chosen from the list, for example by a screen reader: the wall comes along
    if (back && !this.seen(panel, sheet)) this.scene.approach(panel, { x, y }, this.scene.camera.nearHeight, 700);
    this.reader.take({
      ref: this.ref(f), name: '가상의 예시 글', text: `${line.mind}: ${line.text}${line.topic ? ` #${line.topic}` : ''}${this.stamped(this.ref(f)).length ? '. 나도요 도장을 찍은 글이에요.' : ''}`,
      panel, x, y, w, h, rot, color: sheet.color, dark: isDark(sheet), sheet: note.paper,
      tags: (w, h) => line.topic ? [this.tag(w, h, line.topic, note.hand)] : [],
      write: (on, w, h) => { this.write(on, w, h, line, note.hand, sheet); if (note.stuck) this.stick(on, w, h, note.stuck, line.topic ? this.tag(w, h, line.topic, note.hand).w : 0); }, off: gone => { this.scene.wall.takeOff(panel, note.sheet, sheet, gone); if (gone) this.gone.add(note); else this.gone.delete(note); this.show(panel); },
    }, back);
  }

  /** The same words in the same hand as on the wall, but with the whole paper to themselves. */
  private write(on: HTMLElement, w: number, h: number, { text, topic }: { text: string; topic: string }, hand: number, s: Sheet) {
    const { font, leading } = HANDS[hand], foot = Math.max(Math.min(w, h) * 0.34, topic ? h - this.tag(w, h, topic, hand).y : 0), room = { w: w * 0.82, h: h * 0.86 - foot };
    pen.font = font.replace('#', '100');
    const measure = (t: string) => pen.measureText(t).width, rows = wrap(text, measure, 100 * leading, room.w / room.h);
    const size = Math.min(room.w / Math.max(...rows.map(measure)), room.h / (rows.length * 100 * leading), 0.72) * 100;
    const p = document.createElement('p'), mark = document.createElement('p');
    p.className = 'held-line'; p.style.cssText = `font:${font.replace('#px', `${size}px/${leading}`)};height:${room.h}px`;
    p.append(...rows.map(r => Object.assign(document.createElement('span'), { textContent: `${r} ` })));
    mark.className = 'held-mark'; mark.textContent = '가상의 예시 글';
    const blue = (s.seed * 5.7) % 1 >= 0.72 && luminance(s.color) >= 0.62;       // as in the paper shader
    on.style.color = isDark(s) ? COLOR.light : blue ? COLOR.blue : COLOR.dark; on.append(p, mark);
  }

  /** The topic stands in the same hand between the words and the label. */
  private tag(w: number, h: number, topic: string, hand: number): Tag {
    const s = Math.min(w, h), size = Math.min(34, Math.max(21, s * 0.078)) * [1, 1.12, 0.8][hand], font = HANDS[hand].font.replace('#px', `${size}px/1`), high = Math.max(44, size * 1.5);
    pen.font = font; return { topic, font, x: w * 0.09 - 6, y: h - s * 0.085 - 29 - high, w: Math.ceil(pen.measureText(`#${topic}`).width) + 16, h: high };
  }

  /** Its sticker: between the label and the place of the stamp, or at the upper corner of a narrow paper. */
  private stick(on: HTMLElement, w: number, h: number, stuck: Stuck, beside: number) {
    const s = Math.min(w, h), from = w * 0.09 + Math.max(112, beside), to = w * 0.94 - s * 0.35, gap = to - from, below = gap > 58, size = below ? Math.min(gap + 8, s * 0.3) : s * 0.22;
    const i = document.createElement('i'); i.className = 'sticker held-sticker'; i.style.cssText = `${cellStyle(DRAWN[stuck.cell].kind)};width:${size}px;rotate:${-stuck.turn}rad;`
      + (below ? `left:${(from + to - size) / 2}px;top:${h - size * 1.04}px` : `left:${w * 0.97 - size / 2}px;top:${-size / 2}px`);
    on.append(i);
  }

  // ---- stamps
  /** Stored refs that mean the same paper as this one. More than one only after the sheets have been laid out anew. */
  private stamped(ref: LineRef): LineRef[] {
    const f = this.find(ref);
    return this.store.stamps.map(s => s.to).filter(to => to === ref || (f && this.find(to)?.note === f.note));
  }

  /** The stamp beside the paper: the wooden block comes over, presses, and leaves its print. The same button takes it back. */
  private offer({ ref, dark, panel }: Paper, { sheet, row }: { sheet: HTMLElement; row: HTMLElement }) {
    const print = document.createElement('i'), button = document.createElement('button'), tool = document.createElement('i'), label = document.createElement('span');
    print.className = 'print'; print.style.setProperty('--ink', dark ? INK.white : INK.indigo); tool.className = 'metoo-tool'; tool.classList.toggle('white', dark);
    button.type = 'button'; button.className = 'main metoo'; button.append(tool, label); sheet.append(print); row.append(button);
    let there = this.stamped(ref).length > 0, busy = false;
    const show = () => {
      print.hidden = !there; button.classList.toggle('done', there);
      label.textContent = there ? '도장 취소' : '나도요'; button.setAttribute('aria-label', there ? '나도요 도장 취소' : '나도요 도장 찍기');
    };
    const calm = this.scene.calm;
    show();
    button.onclick = () => {
      if (busy) return;
      there = !there;
      const kept = there ? this.store.add(ref) : this.store.remove(this.stamped(ref));
      this.show(panel);
      const done = () => {
        show(); this.onStamp?.(there); this.scene.say(there ? '나도요 도장을 찍었어요.' : '나도요 도장을 취소했어요.');
        if (this.reader.ref === ref) this.reader.note(there && !kept ? '이 브라우저는 저장을 막아 두어서, 도장이 지금만 보여요.' : '');
      };
      if (calm()) { done(); return; }
      busy = true;
      if (!there) { print.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.96)' }], 220).onfinish = () => { busy = false; done(); }; return; }
      this.reader.whenHeld(() => this.press(tool, print, () => {
        done(); navigator.vibrate?.(18); if (this.reader.ref === ref) this.reader.jolt();
        // the ink is still wet
        print.animate([{ filter: 'brightness(.72) saturate(1.4)' }, { filter: 'none' }], { duration: 1500, easing: 'ease-out' });
      }, () => { busy = false; }));
    };
  }

  /** The wooden stamp goes from its button to the place of the print and back. `hit` = it is down. */
  private press(tool: HTMLElement, print: HTMLElement, hit: () => void, over: () => void) {
    print.hidden = false; const a = tool.getBoundingClientRect(), b = print.getBoundingClientRect(); print.hidden = true;
    const flying = tool.cloneNode() as HTMLElement; flying.classList.add('flying'); flying.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    this.scene.app.append(flying); tool.style.visibility = 'hidden';
    const k = b.width * 1.02 / a.width, dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.bottom - a.bottom + b.height * 0.06;
    const above = `translate(${dx}px, ${dy - 90}px) scale(${k * 1.06}) rotate(-7deg)`, down = `translate(${dx}px, ${dy}px) scale(${k})`, ms = 880, at = 0.54;
    flying.animate([
      { transform: 'none', easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: above, offset: 0.42, easing: 'cubic-bezier(.8,0,1,.8)' }, { transform: down, offset: at },
      { transform: `${down} scale(1.03, .96)`, offset: 0.6 }, { transform: down, offset: 0.7, easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: 'none' },
    ], { duration: ms }).onfinish = () => { flying.remove(); tool.style.visibility = ''; over(); };
    setTimeout(hit, ms * at);
  }

  /** Brings the prints on a panel up to date. Call it when its paper is up. */
  show(panel: number) {
    const h = this.hung[panel]; if (!h) return;
    const key = this.scene.panels[panel].key, notes = new Set(this.store.stamps.filter(s => readExample(s.to)?.panel === key).flatMap(s => this.find(s.to)?.note ?? []));
    this.prints.show(panel, [...notes].filter(n => !this.gone.has(n)).map(note => ({ print: { ...printPlace(h.sheets, note), lit: !!this.dim && !this.dim(panel, note) }, sheet: h.sheets[note.sheet] })));
    this.texts.mark(panel, notes); this.scene.changed();
  }
}

// Red threads between papers: one paper goes on from another (`Line.replyTo`). Knows which papers belong together, lets
// the threads hang and sway between them, and leads from one to the other. Every thread follows its two papers at every
// distance, also while one of them is being carried or read. What the papers are, and where, is told by `Tied`.
import './tie.css';
import type { Scene } from './compose/scene';
import type { Rgb } from './layout';
import type { Reader } from './read/reader';
import type { LineRef } from './ref';
import { pose, squeezed } from './screen';
import { Threads, type Dot, type Strand } from './wall/threads';
import { hanging, SEAM, Sway, whole, type Tie } from './wall/ties';

/** What a paper looks like, to show it once more in small. */
export interface Look { text: string; color: Rgb; dark: boolean; sheet: number }
/** `from` goes on from `to`; both hang on the wall. */
export interface Link { from: LineRef; to: LineRef }
/** The paper in the visitor's hand on its way to the wall: middle of its upper edge, in panel units. */
export interface Loose { to: LineRef; panel: number; x: number; y: number }

/** The papers the threads run between: those of the demo (read/demo.ts), or the real lines (together/lines.ts). */
export interface Tied {
  /** all that belong together, as far as both hang on the wall */
  links(): Link[];
  /** the one name of a paper; undefined: it does not hang here */
  settle(ref: LineRef): LineRef | undefined;
  look(ref: LineRef): Look | undefined;
  locate(ref: LineRef): { panel: number; x: number; y: number } | undefined;
  /** where a thread that leads to this spot is fixed to the paper */
  tie(ref: LineRef, to?: { panel: number; x: number; y: number }): Tie | undefined;
  take(ref: LineRef): void;
  /** the visitor's own ones: their threads run above all paper and can also be seen from afar */
  own(ref: LineRef): boolean;
  /** one may go on from this paper */
  answerable(ref: LineRef): boolean;
  /** this paper went on from another one that is gone */
  missing(ref: LineRef): boolean;
  /** for screen readers: what each tied paper has to do with others */
  tellAbout(more: Map<LineRef, string>): void;
}
type Around = Pick<Scene, 'wall' | 'camera' | 'calm' | 'changed' | 'approach'>;

interface Moving { to: LineRef; a: Tie; b: Tie; sway: Sway; slack: Sway; opacity: number; /** 1: drawn from end to end, 0: only stitches */ whole: number; before?: { a: Dot; b: Dot }; seed: number }

/** two papers and the thread between them */
const THREAD = '<svg class="thread" viewBox="0 0 34 26" aria-hidden="true"><path class="papers" d="M1.5 2.5l11-1 .8 10-11 1zM21 13.5l11.5 .8-.7 10-11.5-.8z"/><path d="M7.5 6.5C8 24 19 25 26.5 18.5"/></svg>';
/** From afar only one's own threads and those of a lit topic are left: across a painted face a single thin line reads as a scratch. */
const sinks = (far: number) => 1 - Math.min(1, Math.max(0, (far - 0.45) / 0.45));
/** What a slip says that leads to another paper. */
export function label(on: HTMLElement, name: string, text: string) {
  const words = document.createElement('span'), small = document.createElement('small'); small.textContent = name; words.textContent = short(text);
  on.className = 'follow'; on.setAttribute('aria-label', `${name}로 가기: ${text}`); on.innerHTML = THREAD; on.append(small, words);
}
const seedOf = (id: string) => { let h = 7; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return (h >>> 0) % 997 / 997; };
const short = (t: string) => t.length > 26 ? `${t.slice(0, 25).trimEnd()}…` : t;

export class Ties {
  private threads: Threads; private low: Threads; private links: Link[] = [];
  private alive = new Map<LineRef, Moving>(); private hand?: Moving;
  private going?: LineRef;
  /** the visitor wants to go on from this paper */
  onAnswer?: (to: LineRef) => void;
  /** the paper that is being carried, if it is tied to another one */
  loose: () => Loose | undefined = () => undefined;
  /** while a topic is lit: whether this paper is */
  lit: (ref: LineRef) => boolean = () => false;

  constructor(private scene: Around, readonly papers: Tied, private reader: Reader) {
    this.threads = new Threads(scene.wall); this.low = new Threads(scene.wall, 2.8);
    reader.offers.push((paper, { links, row }) => {
      const to = this.before(paper.ref), from = this.after(paper.ref);
      for (const [name, ref] of [...(to ? [['앞글', to]] : []), ...from.map(f => ['이어 쓴 글', f])]) {
        const look = papers.look(ref), b = document.createElement('button'); if (!look) continue;
        b.type = 'button'; label(b, name, look.text); b.onclick = () => this.follow(ref); links.append(b);
      }
      if (papers.missing(paper.ref)) reader.note('앞글은 이제 벽에 없어요. 이 글은 그대로 남아 있어요.');
      if (!papers.answerable(paper.ref)) return;
      const answer = document.createElement('button'); answer.type = 'button'; answer.className = 'plain answer'; answer.innerHTML = '<b aria-hidden="true">@</b> 이어 쓰기'; answer.setAttribute('aria-keyshortcuts', '@');
      answer.onclick = () => this.onAnswer?.(paper.ref); row.append(answer);
    });
    addEventListener('keydown', e => { if (e.key === '@' && reader.ref && papers.answerable(reader.ref) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); this.onAnswer?.(reader.ref); } });
  }

  // ---- which papers belong together
  private before(ref: LineRef) { return this.links.find(l => l.from === ref)?.to; }
  private after(ref: LineRef) { return this.links.filter(l => l.to === ref).map(l => l.from); }

  /** Looks again which papers are tied. Call it when a panel's paper has gone up. */
  refresh() {
    const { papers } = this; this.links = papers.links();
    for (const { from, to } of this.links) {
      const old = this.alive.get(from); if (old?.to === to) continue;
      const a = papers.tie(from, papers.locate(to))!, b = papers.tie(to, papers.locate(from))!;
      if (old) Object.assign(old, { a, b, to }); else { this.alive.set(from, this.hand ? { ...this.hand, a, b, to, seed: seedOf(from) } : this.start(to, a, b, seedOf(from), 1)); this.hand = undefined; }
    }
    // for screen readers
    const about = (ref: LineRef) => [...[this.before(ref)].flatMap(r => r ? [`‘${papers.look(r)!.text}’에 이어 쓴 글`] : []), ...this.after(ref).map(r => `‘${papers.look(r)!.text}’ 글이 이어져요`)].join('. ');
    papers.tellAbout(new Map([...new Set(this.links.flatMap(l => [l.from, l.to]))].map(r => [r, about(r)])));
    this.scene.changed();
  }
  private start(to: LineRef, a: Tie, b: Tie, seed: number, opacity: number): Moving { return { to, a, b, seed, opacity, whole: 1, sway: new Sway(), slack: new Sway(120, 9) }; }

  // ---- along a thread
  /** Puts this paper back, goes along the thread and takes the other one. */
  private follow(ref: LineRef) {
    const { scene, reader } = this, here = reader.ref && this.papers.locate(reader.ref), there = this.papers.locate(ref); if (!there) return;
    const thread = this.alive.get(ref)?.sway ?? (reader.ref ? this.alive.get(reader.ref)?.sway : undefined);
    reader.putBack(); thread?.push(scene.calm() ? 0 : 2.4);
    const o = scene.camera.screen.panels, far = here ? Math.hypot(o[there.panel].x + there.x - o[here.panel].x - here.x, o[there.panel].y + there.y - o[here.panel].y - here.y) : 9;
    scene.approach(there.panel, { x: there.x, y: there.y }, scene.camera.nearHeight, Math.min(2600, 750 + far * 110)); this.going = ref; scene.changed();
  }
  /** The visitor has taken over. */
  taken() { this.going = undefined; }

  // ---- how they hang
  private dot({ panel, x, y }: { panel: number; x: number; y: number }): Dot {
    const p = pose(this.scene.camera.screen, panel, this.scene.camera.fold), dx = x - 4.5; return { x: p.x + dx * Math.cos(p.turn), y: p.y + y - 8, z: -dx * Math.sin(p.turn) };
  }
  /** An end on the wall, or wherever the hand holds its paper. */
  private end(tie: Tie, ref?: LineRef): { at: Dot; seam?: Dot } {
    const { camera: c } = this.scene, held = ref && this.reader.holds(ref);
    if (held && c.fold < 0.01) return { at: { x: squeezed(c.screen, c.view.x, c.fold) + (held.x - c.width / 2) / c.pxPerUnit, y: c.view.y - (held.y - c.height / 2) / c.pxPerUnit, z: 0 } };
    return { at: this.dot(tie), seam: this.dot({ panel: tie.panel, x: tie.x + Math.cos(tie.way) * SEAM, y: tie.y + Math.sin(tie.way) * SEAM }) };
  }

  /** Moves the threads and hands them to the wall. True while one still moves. */
  tick(dt: number): boolean {
    const { scene } = this, calm = scene.calm(), s = dt / 1000, out: Strand[] = [], low: Strand[] = []; let moving = false;
    if (this.going && !scene.camera.flying) { const ref = this.going; this.going = undefined; this.papers.take(ref); }
    const draw = (m: Moving, a: { at: Dot; seam?: Dot }, b: { at: Dot; seam?: Dot }, lit: boolean, own: boolean) => {
      const from = m.before; m.before = { a: a.at, b: b.at };
      if (from && s > 0 && !calm) {      // whoever pulls an end lets the whole thread swing
        const way = (k: 'x' | 'y') => (a.at[k] - from.a[k] + b.at[k] - from.b[k]) / 2, limit = (v: number) => Math.min(0.5, Math.max(-0.5, v));
        m.sway.push(-limit(way('x')) * 5); m.slack.push(-limit(way('y')) * 5);
      }
      if (calm) { m.sway.at = m.slack.at = 0; } else moving = [m.sway.step(s), m.slack.step(s)].some(Boolean) || moving;
      const { sag, bow } = hanging(b.at.x - a.at.x, b.at.y - a.at.y, m.seed), most = sag * 0.9 + 0.1, soft = (v: number) => most * Math.tanh(v / most);
      (own ? out : low).push({ a: a.at, b: b.at, sag: sag + soft(m.slack.at), bow: bow + soft(m.sway.at), seed: m.seed, whole: m.whole, opacity: m.opacity * (lit || own ? 1 : sinks(scene.camera.far)), lit, seamA: a.seam, seamB: b.seam });
    };
    const tied = new Set(this.links.map(l => l.from));
    // with many of them the wall would be full of threads that have nothing to do with what one reads
    const all = [...this.alive].map(([from, m]) => ({ from, m, lit: this.lit(from) || this.lit(m.to), a: this.end(m.a, tied.has(from) ? from : undefined), b: this.end(m.b, tied.has(from) ? m.to : undefined) })), { camera: c } = scene, at = { x: squeezed(c.screen, c.view.x, c.fold), y: c.view.y };
    const seen = whole(all.map(({ from, m, lit, a, b }) => ({ matters: lit || this.papers.own(from) || this.going === from || this.going === m.to || !!this.reader.holds(from) || !!this.reader.holds(m.to), away: Math.min(...[a, b].map(e => Math.hypot(e.at.x - at.x, e.at.y - at.y))) })), Math.min(c.width, c.height) / 2 / c.pxPerUnit);
    all.forEach(({ from, m, lit, a, b }, i) => {
      const link = this.links.find(l => l.from === from); m.opacity = Math.min(1, Math.max(0, m.opacity + (tied.has(from) ? 1 : -1) * (calm ? 1 : s / 0.35)));
      if (!link && m.opacity <= 0) { this.alive.delete(from); return; }
      m.whole = Math.min(1, Math.max(0, m.whole + (seen[i] ? 1 : -1) * (calm ? 1 : s / 0.35))); if (m.opacity < 1 || m.whole !== Number(seen[i])) moving = true;
      draw(m, a, b, lit, this.papers.own(from));
    });
    const free = this.loose(), to = free && this.papers.settle(free.to), tie = to && (this.hand?.b ?? this.papers.tie(to, free));
    if (free && tie) {
      const a: Tie = { panel: free.panel, x: free.x, y: free.y, way: 0 }; this.hand ??= this.start(to!, a, tie, 0.7, 0);
      Object.assign(this.hand, { a, b: tie }); this.hand.opacity = Math.min(1, this.hand.opacity + (calm ? 1 : s / 0.3));
      draw(this.hand, { at: this.dot(a) }, this.end(tie), false, true); moving = true;
    } else this.hand = undefined;
    this.threads.show(out, scene.camera); this.low.show(low, scene.camera);
    return moving || !!this.going;
  }
}

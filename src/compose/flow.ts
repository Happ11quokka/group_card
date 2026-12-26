// Leads from "한 줄 남기기" to a pinned line: desk -> in the hand -> on the wall.
import './compose.css';
import { refuse } from '../gate';
import { lineFrom } from '../finish';
import { newDraft, type Draft, type Line } from '../line';
import type { Taken } from '../placing';
import type { LineRef } from '../ref';
import { panelAt } from '../screen';
import type { Look, Loose } from '../tie';
import type { DraftStore, LineStore } from '../store';
import type { Reader } from '../read/reader';
import type { OwnNote } from '../wall/ownNote';
import { Carry } from './carry';
import { Desk } from './desk';
import { Mine, seedOf } from './mine';
import type { Scene } from './scene';

export interface Pinned {
  line: Line;
  /** false: the browser would not keep it, it is only there for this visit */
  kept: boolean;
  /** plain words if a photo could not be kept */
  note?: string;
}

/** where the desk keeps its draft */
const DESK = 'desk';

export class WritingFlow {
  readonly mine: Mine;
  private desk: Desk; private carry: Carry; private draft: Draft;
  private at = 0; private last?: Pinned; private saving?: Promise<unknown>; private listeners: ((e: Pinned) => void)[] = [];
  /** The paper a line goes on from: how it looks, and where it hangs. Undefined when it is gone. */
  front: (ref: LineRef) => (Look & Taken & { panel: number }) | undefined = () => undefined;
  private toScroll: (topic: number, draft: Draft) => void = () => {};

  constructor(private scene: Scene, private opener: HTMLElement, private store: LineStore, private drafts: DraftStore, reader: Reader) {
    this.draft = drafts.get(DESK) ?? newDraft();
    this.mine = new Mine(scene, store, reader);
    this.desk = new Desk(scene.app, scene.art, scene.photos, { go: () => this.toWall(), ask: () => refuse(this.draft), close: () => this.end(), scroll: i => this.leaveFor(i), front: ref => this.front(ref), calm: scene.calm, say: scene.say, sealed: () => this.onNoise?.('seal'), changed: () => drafts.put(DESK, this.draft) });
    this.carry = new Carry(scene, {
      back: () => { this.carry.stop(); this.write(); },
      allow: () => !this.stopped(),
      press: () => this.onNoise?.('pin'),
      hit: spot => {
        const line = lineFrom(this.draft, spot, this.at);
        const e: Pinned = this.last = { line, kept: this.store.add(line) }; this.drafts.put(DESK);
        this.saving = this.mine.keepPhotos(line).then(note => { if (note && e.kept) { e.note = note; e.kept = line.form !== 'photo'; } });      // if not even the words are kept, that is what counts
      },
      done: note => this.pinned(note),
    });
    opener.addEventListener('click', () => this.write());
  }

  /** what is to be heard right now: `pin` when the hand starts to press, `seal` when the seal is down */
  onNoise?: (noise: 'pin' | 'seal') => void;

  /** Called once a line hangs on the wall and has come to rest. This is where the reveal scene starts. */
  onPinned(listener: (e: Pinned) => void) { this.listeners.push(listener); }

  /** The visitor chose the scroll as a form: what is written so far goes on there. `topic` counts as in TOPICS. */
  onScroll(listener: (topic: number, draft: Draft) => void) { this.toScroll = listener; }

  private leaveFor(topic: number) {
    const words = this.draft; this.draft = { ...newDraft(), paper: words.paper, form: words.form, stickers: words.stickers, replyTo: words.replyTo, photo: words.photo };     // a roll takes words only
    this.drafts.put(DESK, this.draft); this.desk.close(); this.finish(); this.toScroll(topic, words);
  }

  /** Starts a line that goes on from another one; both will be tied together. What is already written stays. */
  answer(to: LineRef) { this.draft.replyTo = to; this.write(); }

  /** The paper on its way to the wall, if a thread hangs on it. */
  get loose(): Loose | undefined { const { replyTo: to } = this.draft, at = to && this.carry.top; return at ? { ...at, to } : undefined; }

  /** Lays the paper on the desk; whatever was written before is still on it. */
  write() {
    // taken off in the meantime; right after a reload its panel may only not be up yet
    if (this.draft.replyTo && !this.front(this.draft.replyTo) && this.scene.panels.every((_, i) => this.scene.painting(i) || this.scene.absent(i))) this.draft.replyTo = undefined;
    this.mine.close(); this.mine.asleep = true; this.scene.app.classList.add('writing');
    this.scene.stage.inert = true; this.desk.open(this.draft);
  }

  private toWall() {
    if (this.stopped()) return;
    const from = this.desk.paper.getBoundingClientRect();
    this.desk.close(); this.scene.stage.inert = false; this.at = Date.now();
    const front = this.draft.replyTo ? this.front(this.draft.replyTo) : undefined;
    this.carry.start(this.draft, from, i => [...this.mine.taken(i), ...(front?.panel === i ? [front] : [])], seedOf({ at: this.at }), front);
  }

  /** Asks the gate. If it refuses, the paper is back on the desk with the reason. */
  private stopped(): boolean {
    const no = refuse(this.draft); if (!no) return false;
    if (this.carry.active) { this.carry.stop(); this.write(); }
    this.desk.refuse(no); return true;
  }

  private async pinned(note: OwnNote) {
    const e = this.last!, { saving } = this; await Promise.race([saving, new Promise(ok => setTimeout(ok, 2500))]); const known = e.note; this.last = undefined; this.draft = { ...newDraft(), paper: this.draft.paper };
    this.mine.adopt(e.line, note); this.finish();
    this.listeners.forEach(f => f(e));
    // the scene does not wait for ever, but what it has said about keeping the line must not stay wrong
    if (!known) void saving?.then(() => { if (e.note) this.mine.onLost?.(e.line, e.note); });
  }

  private end() { this.desk.close(); this.finish(); this.opener.focus({ preventScroll: true }); }
  private finish() { this.mine.asleep = false; this.scene.stage.inert = false; this.scene.app.classList.remove('writing'); this.scene.changed(); }

  /** Another panel's paper is up. */
  ready() { this.carry.mark(); }

  /** A short touch on the wall. True if it was meant for writing or for an own line. */
  tapped(at: { x: number; y: number }): boolean {
    if (!this.mine.asleep) return this.mine.tapped(at);
    const { camera } = this.scene, i = camera.far > 0.9 ? panelAt(camera.screen, at, camera.view, camera.fold, camera.width, camera.height) : undefined;
    if (i !== undefined) this.carry.choose(i);
    return true;
  }

  /** true while something still moves */
  tick(now: number, dt: number): boolean { return this.carry.tick(now, dt); }
}

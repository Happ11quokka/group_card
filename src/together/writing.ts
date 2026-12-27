// From the easy page, or from a paper one reads, to the desk; and from there to the place on the wall that the server gives. Nobody chooses a place
// here, that is only done in the demo (compose/flow.ts). Words and mood are the same ones that wait on the easy page, so one can go back and
// forth between the two without losing anything.
import { Desk } from '../compose/desk';
import type { Scene } from '../compose/scene';
import { refuseWords } from '../gate';
import { newDraft, tidy, type Draft, type LineForm } from '../line';
import type { Photos } from '../photo/photos';
import { CLOSED, type Closed, type OwnLine, type PublicForm, type Status } from '../shared/api';
import { getLine, keepUnsent, post, Refused, remembers, unsent } from '../shared/client';
import { browserShelf, DraftStore } from '../store';
import type { Look } from '../tie';
import { isPhoto, keepDressed } from './keepsake';
import { lookOf } from './papers';

const FORMS: LineForm[] = ['memo', 'postcard'], DESK = 'desk', HASH = '#desk';
const CARE = '누구나 볼 수 있어요. 이름과 연락처는 적지 마세요. <a href="/privacy/" target="_blank" rel="noopener">무엇을 저장하나요?<span class="visually-hidden"> (새 창)</span></a>';
const ONLY_HERE = '사진은 이 기기에만 남아요. 다른 사람에게는 보이지 않아요.';
/** what follows from the state the line is in; one that is hidden by now is told about on the easy page */
const NEXT: Record<Status, string> = { waiting: ' 확인하고 나면 모두에게 보여요.', shown: ' 이제 모두에게 보여요.', hidden: '' };

/** Where a paper lies on the screen: its middle and its width. */
export interface Lying { x: number; y: number; w: number }
interface Around {
  /** the paper of a line that hangs on this screen */
  look(id: string): Look | undefined;
  /** the server has taken this line: makes its place ready. The desk stays that long */
  ready(line: OwnLine): Promise<void>;
  /** the desk is gone, the paper goes up from where it lay; `words`: what there is to say then */
  up(line: OwnLine, from: Lying, words: string): void;
  tell(text: string): void;
}

export class Writing {
  private desk: Desk; private drafts = new DraftStore(browserShelf(), 'saehae-public:drafts'); private draft: Draft; private busy = false;
  /** the draft as this page has left it in the store: another one there is newer */
  private left = '';
  /** papers one goes on from that hang on another folding screen */
  private away = new Map<string, Look>();
  /** no lines are taken now */
  closed?: Closed;

  constructor(private scene: Pick<Scene, 'app' | 'stage' | 'calm' | 'changed' | 'say' | 'art'>, private photos: Photos, private around: Around) {
    this.draft = newDraft(); this.fetch();
    this.desk = new Desk(scene.app, scene.art, photos, {
      go: () => void this.send(), ask: () => refuseWords(this.draft), close: () => { if (!this.busy) this.close(); }, front: id => around.look(id) ?? this.away.get(id),
      calm: scene.calm, say: scene.say, sealed: () => {}, changed: () => this.keep(),
    }, { forms: FORMS, go: '붙이기', free: true, care: CARE, photos: ONLY_HERE, photoNote: '얼굴이나 개인정보가 없는 사진을 써 주세요. 사진은 나에게만 보여요.' });
    this.match();
  }

  /** The address asks for the desk. */
  static get asked() { return location.hash === HASH; }
  get on() { return !this.desk.box.hidden; }

  /** Lays the paper on the desk. What was written before, here or on the easy page, is on it. */
  open() {
    if (this.on) return; this.match(); if (this.closed) { this.address(); this.around.tell(CLOSED[this.closed]); return; }
    this.address(HASH); this.scene.app.classList.add('writing'); this.scene.stage.inert = true; this.desk.open(this.draft); void this.meet();
  }
  /** The browser shows this page again just as it was left: the words may be other ones by now, or up. */
  again() { if (!this.on || this.busy) return; const before = JSON.stringify(this.draft); this.match(); const { text, stickers, replyTo } = this.draft; if (JSON.stringify(this.draft) === before) return; if (text || stickers.length || replyTo) this.desk.open(this.draft); else this.close(); }
  /** A line that goes on from another one. What is already written stays. */
  answer(id: string) { this.match(); this.draft.replyTo = id; this.keep(); this.open(); }

  /** What the server has said about this browser's lines: whether any are taken now, and which had arrived although their answer was lost. */
  learn(closed: Closed | undefined, found: OwnLine[]) {
    this.closed = closed; const line = found.find(l => l.text === tidy(this.draft.text) && l.mind === this.draft.mind); if (this.busy || !line) return;
    this.clear(); if (this.on) this.close(); else this.address(); this.around.tell(`앞에서 보낸 글도 잘 붙어 있어요.${NEXT[line.status]}`);
  }

  // ---- the draft
  private stored() { return JSON.stringify(this.drafts.get(DESK) ?? null); }
  /** Another page has laid something else on the desk, or cleared it, while the browser kept this one just as it was. What only this page has, the photos, stays unless that is so. */
  private fetch() {
    const now = this.stored(); if (now === this.left) return; this.left = now; this.draft = this.drafts.get(DESK) ?? { ...newDraft(), paper: this.draft.paper }; if (!FORMS.includes(this.draft.form)) this.draft.form = 'memo';
  }
  private keep() { this.drafts.put(DESK, this.draft); this.left = this.stored(); keepUnsent({ text: this.draft.text, mind: this.draft.mind }); }
  private clear() { this.draft = { ...newDraft(), paper: this.draft.paper }; this.drafts.put(DESK); this.left = this.stored(); keepUnsent({ text: '' }); }
  /** The words may have changed on the easy page. If they are gone, they went up there, and what was stuck around them belongs to nothing any more. */
  private match() {
    if (!remembers()) return; this.fetch(); const { text, mind } = unsent(); if (!this.draft.text && text) this.draft.replyTo = undefined;          // words from the easy page answer nobody
    if (this.draft.text && !text) this.draft = { ...newDraft(), paper: this.draft.paper }; Object.assign(this.draft, { text, mind });
  }
  /** After a reload the paper this one goes on from may hang elsewhere, or nowhere. */
  private async meet() {
    const { draft } = this, to = draft.replyTo; if (!to || this.around.look(to)) return;
    try { this.away.set(to, lookOf(await getLine(to))); } catch (e) { if (!(e instanceof Refused)) throw e; if (e.status === 404 && draft.replyTo === to) { draft.replyTo = undefined; this.keep(); } }
    this.desk.tied();
  }

  /** So that a reload comes back to the desk. */
  private address(hash = '') { if (hash || Writing.asked) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`); }
  /** Whoever leaves without a word does not go on from that paper any more, or the thread would hang on something else written days later. */
  private close() { if (this.draft.replyTo && !tidy(this.draft.text)) { this.draft.replyTo = undefined; this.keep(); } this.desk.close(); this.address(); this.scene.app.classList.remove('writing'); this.scene.stage.inert = false; this.scene.stage.focus({ preventScroll: true }); this.scene.changed(); }

  private async send() {
    if (this.busy) return; const no = refuseWords(this.draft); if (no) { this.desk.refuse(no); return; }
    this.busy = true; this.desk.wait(true); const { text, mind, paper, form, replyTo, stickers } = this.draft; let again = true;
    try {
      const { line, kept } = await post({ text, mind, paper, form: form as PublicForm, stickers: stickers.filter(s => !isPhoto(s)), replyTo }), words = [`붙였어요.${NEXT[line.status]}`];
      if (stickers.some(isPhoto)) { const there = keepDressed(line.id, stickers); words.push(await this.photos.keep({ stickers }) && there ? '사진은 이 기기에서만 보여요.' : '저장 공간이 모자라서 사진은 지금만 보여요.'); }
      if (!kept) words.push('이 브라우저는 저장을 막아 두었어요. 이 페이지를 닫으면 나중에 이 글을 지울 수 없어요.');
      this.clear(); await this.around.ready(line);
      const { paper: sheet } = this.desk, b = sheet.getBoundingClientRect(), from = { x: b.x + b.width / 2, y: b.y + b.height / 2, w: sheet.offsetWidth }; this.close(); this.around.up(line, from, words.join(' '));
    } catch (e) {
      if (!(e instanceof Refused)) throw e; const { error, message, marks } = e.failure; this.desk.wait(false); again = error !== 'closed';
      if (error === 'text') this.desk.refuse({ field: 'text', message, ...marks?.[0], marks }); else this.desk.trouble(message, again);
    } finally { this.busy = false; }
  }
}

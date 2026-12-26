// The four paper rolls beside the folding screen: a walnut board, a thick roll of hanji on brass brackets, and the strip
// that runs down from it under a slim bar. Pulled or touched, one comes closer and the paper runs off the roll: first the
// loose end where one goes on writing, then, the more one pulls, what others wrote before, back to the first line.
//
// They are ordinary page elements made of pictures, moved along with the camera: the text stays sharp at every size
// and there is one text for eyes, screen readers and tests. While a scroll is open the wall is neither moved nor drawn.
import './scrolls.css';
import type { Camera } from '../camera';
import { asScroll, ownOf, threadOf, TOPICS } from '../data/scrolls';
import { ONLY_NOW } from '../compose/mine';
import { markWords } from '../compose/marks';
import { refuse, type Refusal } from '../gate';
import { lineFrom } from '../finish';
import { capped, formOf, letters, MINDS, newDraft, tidy, type Draft, type Line, type Mind } from '../line';
import { scrollPlace } from '../screen';
import type { DraftStore, LineStore } from '../store';
import { KNOWN } from '../data/samples';
import { topicsIn } from '../topics';
import { HANDS } from '../wall/ink';
import { rollRadius, Swing, Unroll } from './unroll';

// Measures of a holder, in hundredths of the width of its paper. The same numbers stand in scrolls.css.
/** the board; cord and rod on top of it are only a little wider */
const WIDE = 136;
/** from the nail down: upper edge of the picture on the board, middle of the roll, middle of the bar, loose end while it hangs on the wall */
const SIGN = 39, AXIS = 118, PRESS = 186, END = 224;
/** the torn edge below the strip */
const TIP = 4;
/** half the thickness of the roll when nearly all paper is on it, and when it has run off */
const FULL = 22, THIN = 14;
/** width of the board compared to the place that is free for it */
const SHARE = 0.97;

/** paper this quick, in hundredths of the silk's width per second, sounds as loud as it gets */
const RUSH = 500;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const el = <T extends HTMLElement>(root: ParentNode, selector: string) => root.querySelector(selector) as T;

interface Surroundings {
  stage: HTMLElement; app: HTMLElement; camera: Camera; store: LineStore; drafts: DraftStore;
  calm(): boolean; changed(): void; say(text: string): void;
  /** to the whole screen, where the four rolls hang */
  goThere(): void;
  /** a topic in a line of the visitor has been touched */
  topic(topic: string): void;
  /** a scroll is about to come forward: whatever else is going on should end */
  opening(): void;
  /** for the ears (#14): paper runs at this speed, 1 = quickly; and the seal is down */
  pulled(speed: number): void; sealed(): void;
}

interface Jokja {
  box: HTMLElement; window: HTMLElement; strip: HTMLElement; thread: HTMLElement; end: HTMLElement; roll: HTMLElement; tip: HTMLElement;
  name: HTMLButtonElement;
  paper: Unroll;
  /** what has been typed at its end and not been signed yet */
  draft: Draft;
}

/** Where a holder is drawn: middle of its nail, and size. */
interface Pose { x: number; y: number; size: number }

export class Scrolls {
  private layer = document.createElement('div'); private back = document.createElement('div'); private bar = document.createElement('div');
  private word: HTMLElement; private undo: HTMLButtonElement; private go: HTMLButtonElement;
  private wayIn = document.createElement('button');  // a small roll at the upper edge, for those who are reading notes
  private all: Jokja[];
  private k = 4;                                     // CSS pixels per hundredth of the silk's width, when open
  private open?: number;                             // the one in front of the wall
  private closing = false;
  /** 0 = in its place on the wall, 1 = in front of the visitor */
  private near = 0; private nearSpeed = 0; private nearGoal = 0;
  private swing = new Swing();
  private press?: { id: number; i: number; x: number; y: number; on: boolean; t: number; v: number;
    /** how far above the loose end the hand has taken the paper, in full size */ hold: number };       // a hand on a scroll on the wall
  private drag?: { id: number; x: number; y: number; t: number; v: number };       // a hand on the open one
  private pulled = false;                          // the present touch belongs to a scroll
  private frame = 0; private before = 0; private from?: HTMLElement; private greeted = false;
  private wide = 0; private rem = 16; private arranged?: unknown;        // what the measures were taken for

  constructor(private around: Surroundings) {
    const { stage, app } = around;
    this.layer.className = 'scrolls'; this.back.className = 'scroll-back'; this.bar.className = 'scroll-bar';
    this.bar.innerHTML = `<p class="scroll-word"></p><button type="button" class="plain" data-do="undo" hidden>되돌리기</button>
      <button type="button" class="plain" data-do="close">닫기</button><button type="button" class="main" data-do="write">이어 쓰기</button>`;
    this.word = el(this.bar, '.scroll-word'); this.undo = el(this.bar, '[data-do=undo]'); this.go = el(this.bar, '[data-do=write]');
    this.all = TOPICS.map((_, i) => this.make(i));
    const names = document.createElement('div'); names.className = 'scroll-names';
    names.setAttribute('role', 'group'); names.setAttribute('aria-label', '두루마리 네 개'); names.append(...this.all.map(j => j.name));
    this.wayIn.type = 'button'; this.wayIn.className = 'roll-in'; this.wayIn.setAttribute('aria-label', '두루마리 네 개 보러 가기');
    this.wayIn.innerHTML = '<span class="in-strip"><i class="in-tip"></i><b>두루마리<br>이어 쓰기</b></span><i class="in-roll"></i>';
    this.leadIn();
    (app.querySelector('#side') ?? this.layer).prepend(this.wayIn); this.layer.append(names, this.back, ...this.all.map(j => j.box), this.bar); app.append(this.layer);

    this.back.onclick = () => this.close(); this.back.onmousedown = e => e.preventDefault();       // keeps the focus in the scroll
    const away = el(this.bar, '[data-do=close]'); away.onclick = () => this.close();
    // while one is writing, the buttons beside it are hidden: if it took the focus already now, they would come back and push it away from under the pointer
    away.onmousedown = e => e.preventDefault();
    this.go.onclick = () => this.write();
    this.layer.addEventListener('keydown', e => this.key(e));
    this.layer.addEventListener('wheel', e => {
      const j = this.front(); if (!j || this.closing) return;
      e.preventDefault(); this.roll(-e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1));
    }, { passive: false });
    // whatever gets the focus has to be on the unrolled part
    this.layer.addEventListener('focusin', e => { const t = e.target as HTMLElement; if (this.front()?.strip.contains(t)) this.reveal(t); });
    this.layer.addEventListener('pointerdown', e => this.grab(e));
    this.layer.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel'] as const) this.layer.addEventListener(t, e => this.drop(e));

    // Pulling one off the wall. A hand that starts on a scroll moves the scroll, every other hand the wall, and two hands always the wall.
    stage.addEventListener('pointerdown', e => {
      if (this.press) { this.letGo(false); return; }
      const i = e.pointerType === 'mouse' && e.button !== 0 ? undefined : this.at(e.clientX, e.clientY);
      this.pulled = false;
      if (i !== undefined && around.camera.wide > 0.9) {
        const p = this.wallPose(i);
        this.press = { id: e.pointerId, i, x: e.clientX, y: e.clientY, on: false, t: e.timeStamp, v: 0, hold: (p.y - e.clientY) / p.size + AXIS * this.k + this.hung() };
      }
    }, true);
    stage.addEventListener('pointermove', e => {
      const p = this.press;
      if (!p) { if (e.pointerType === 'mouse') this.peek(e.buttons ? undefined : this.at(e.clientX, e.clientY)); return; }
      if (e.pointerId !== p.id) return;
      e.stopImmediatePropagation();
      if (!p.on && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 7) { p.on = this.pulled = true; this.take(p.i); this.nearGoal = 0; }
      if (p.on) this.draw(e);
    }, true);
    for (const t of ['pointerup', 'pointercancel'] as const) stage.addEventListener(t, e => { if (e.pointerId === this.press?.id) this.letGo(t === 'pointerup'); }, true);

    // After a touch a phone also plays a mouse click at that spot, which would now hit whatever the scroll has brought there.
    stage.addEventListener('touchend', e => { if (this.pulled && e.cancelable) e.preventDefault(); }, { passive: false });

    const view = window.visualViewport;
    const resized = () => this.measure();
    addEventListener('resize', resized); view?.addEventListener('resize', resized); view?.addEventListener('scroll', resized);
    this.measure(); document.fonts.addEventListener('loadingdone', resized);
  }

  /** A touch or a pull on the small roll: its paper comes down a bit, then one stands before the four big ones. */
  private leadIn() {
    const b = this.wayIn; let from: number | undefined, done = false;
    const pull = (px: number) => b.style.setProperty('--pull', `${px}px`);
    const go = () => { if (done) return; done = true; pull(26); this.greeted = false; this.layer.classList.remove('greet'); setTimeout(() => { this.around.goThere(); done = false; from = undefined; pull(0); }, this.around.calm() ? 0 : 170); };
    b.onpointerdown = e => { from = e.clientY; b.setPointerCapture(e.pointerId); };
    b.onpointermove = e => { if (from === undefined || done) return; const d = clamp(e.clientY - from, 0, 40); pull(d * 0.8); if (d > 30) go(); };
    b.onpointerup = b.onpointercancel = () => { from = undefined; if (!done) pull(0); };
    b.onclick = go;
  }

  // ---- building
  private make(i: number): Jokja {
    const t = TOPICS[i], box = document.createElement('article'), name = document.createElement('button');
    box.className = 'jokja'; box.tabIndex = -1; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', `${t.key}-name`); box.setAttribute('aria-describedby', `${t.key}-how`);
    box.innerHTML = `
      <div class="j-head"></div><div class="j-board"></div>
      <div class="j-sign"><div class="j-picture" role="img" aria-label="${t.alt}" style="--col:${i % 2};--row:${Math.floor(i / 2)}"></div><h2 id="${t.key}-name">${t.name}<small>${t.about}</small></h2></div>
      <p class="visually-hidden" id="${t.key}-how">두루마리가 풀렸어요. 앞사람들이 이어 쓴 글이에요. <span class="j-whose"></span> 위아래 화살표로 풀고 감아요. 끝에서 이어 쓸 수 있어요.</p>
      <div class="j-window"><div class="j-strip">
        <p class="j-first" aria-hidden="true">첫 글</p><ol class="j-thread" aria-label="${t.name} 두루마리에 이어진 글"></ol><div class="j-end"></div>
      </div></div>
      <div class="j-tip"></div><div class="j-bar"></div>
      <div class="j-roll"><i class="j-body"></i></div>`;
    this.rest(box, true);
    name.type = 'button'; name.innerHTML = `<span><b>${t.name}</b> <small>${t.about}</small></span>`; name.setAttribute('aria-label', `${t.name} 두루마리, ${t.about}. 열어서 읽기`);
    name.setAttribute('aria-description', t.alt); name.onclick = () => this.show(i, { from: name });
    const thread = el(box, '.j-thread');
    thread.append(...threadOf(i).map((l, n) => this.entry(l.text, l.mind, n)));
    const j: Jokja = { box, thread, name, window: el(box, '.j-window'), strip: el(box, '.j-strip'), end: el(box, '.j-end'), roll: el(box, '.j-roll'), tip: el(box, '.j-tip'), paper: new Unroll(0, 1), draft: asScroll(this.around.drafts.get(t.key) ?? newDraft()) };
    for (const l of ownOf(i, this.around.store.lines)) thread.append(this.own(j, l));
    return j;
  }

  /** On the wall a scroll is only a picture; its button speaks for it. */
  private rest(box: HTMLElement, yes: boolean) { box.inert = yes; if (yes) box.setAttribute('aria-hidden', 'true'); else box.removeAttribute('aria-hidden'); }

  /** One line of the thread, in the hand of whoever wrote it. */
  private entry(text: string, mind: Mind, hand: number, tags = false): HTMLElement {
    const li = document.createElement('li'), words = document.createElement('span'), print = document.createElement('i'), tail = document.createElement('span');
    const [, weight, family] = HANDS[hand % HANDS.length].font.match(/^(\d+) #px (.*)$/)!;
    li.style.fontFamily = family; li.style.fontWeight = weight; li.dataset.hand = String(hand % HANDS.length);
    const cut = text.lastIndexOf(' ') + 1;            // the seal never stands on a row of its own
    /** with its topics as buttons that light the wall */
    const rich = (part: string) => {
      let at = 0; const found = tags ? topicsIn(part, KNOWN) : [];
      return [...found.flatMap(({ topic, from, to }) => {
        const b = document.createElement('button'), before = part.slice(at, from); at = to; b.type = 'button'; b.className = 'j-topic'; b.textContent = part.slice(from, to); b.setAttribute('aria-label', `#${topic} 이야기 모아 보기`);
        b.onclick = () => { this.close(); this.around.topic(topic); }; return [before, b];
      }), part.slice(at)];
    };
    tail.className = 'tail'; tail.append(...rich(text.slice(cut)), ' ', print); words.append(...rich(text.slice(0, cut))); print.className = 'j-print'; print.setAttribute('role', 'img'); print.setAttribute('aria-label', mind);
    print.style.setProperty('--cell', String(MINDS.findIndex(m => m.key === mind)));
    words.append(tail); li.append(words); return li;
  }

  private own(j: Jokja, line: Line): HTMLElement {
    const li = this.entry(line.text, line.mind, 1, true), b = document.createElement('button');
    li.classList.add('own'); b.type = 'button'; b.textContent = '지우기'; b.setAttribute('aria-label', `내 글 지우기: ${line.text}`);
    b.onclick = () => {
      const kept = this.around.store.lines.includes(line) || this.around.store.lines.some(l => l.id === line.id);
      this.around.store.remove(line.id); const next = li.nextSibling; li.remove(); this.measure(); this.whose(j);
      this.tell('내 글을 지웠어요.'); this.undo.hidden = !kept; this.undo.focus();
      this.undo.onclick = () => { const kept = this.around.store.add(line); j.thread.insertBefore(li, next); this.measure(); this.whose(j); this.tell(`다시 이어 두었어요.${kept ? '' : ` ${ONLY_NOW}`}`); this.undo.hidden = true; b.focus(); };
    };
    li.append(' ', b); return li;
  }

  /** The blank end of the paper: write, then sign with one of the three seals. */
  private blank(j: Jokja) {
    const last = j.thread.lastElementChild!.querySelector('span')!.textContent!.trim();
    j.end.innerHTML = `
      <div class="j-write"><div class="marks" aria-hidden="true"></div><textarea rows="1" spellcheck="false" autocomplete="off" enterkeyhint="done" aria-label="이어 쓰기" placeholder="여기에 이어서 적어요"></textarea></div>
      <p class="j-count"></p><p class="j-notice" role="alert"></p>
      <div class="j-seals" role="group" aria-label="도장을 찍으면 글이 이어져요">
        <p aria-hidden="true">도장을 찍으면 이어져요</p>
        ${MINDS.map((m, n) => `<button type="button" data-mind="${m.key}" aria-label="${m.key} 도장 찍고 잇기" title="${m.hint}"><i class="j-print" style="--cell:${n}"></i></button>`).join('')}
      </div>`;
    const text = el<HTMLTextAreaElement>(j.end, 'textarea'); text.value = j.draft.text; text.setAttribute('aria-description', `바로 앞의 글: ${last}`);
    text.addEventListener('input', () => {
      const v = capped(text.value.replace(/\s*\n\s*/g, ' '), j.draft.text);
      if (v !== text.value) text.value = v;
      j.draft.text = v; this.keep(j);
      // while something is marked every change is looked at again, so that the marks go as soon as the place is mended
      const marked = text.getAttribute('aria-invalid') === 'true', no = marked ? refuse({ ...j.draft, mind: j.draft.mind ?? MINDS[0].key }) : undefined;
      this.warn(j, no?.marks ? no : undefined); if (marked && !no) this.around.say('고쳤어요. 이제 도장을 찍을 수 있어요.');
      this.fit(j);
    });
    text.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;       // Enter that ends a Korean syllable is not ours
      e.preventDefault(); el(j.end, '[data-mind]').focus();
    });
    text.addEventListener('focus', () => this.typing(true)); text.addEventListener('blur', () => this.typing(false));
    j.end.querySelectorAll<HTMLElement>('[data-mind]').forEach(b => {
      b.classList.toggle('chosen', b.dataset.mind === j.draft.mind);
      b.onmousedown = e => e.preventDefault();       // the words keep the focus: without it the paper would move away under the hand
      b.onclick = () => this.sign(j, b.dataset.mind as Mind);
    });
    this.fit(j);
  }

  /** What is typed here is still there after a reload. */
  private keep(j: Jokja) { this.around.drafts.put(TOPICS[this.all.indexOf(j)].key, j.draft); }

  /** The paper grows with the words. */
  private fit(j: Jokja) {
    const text = j.end.querySelector('textarea'), count = j.end.querySelector('.j-count'); if (!text || !count) return;
    text.style.height = 'auto'; text.style.height = `${text.scrollHeight}px`;
    const left = formOf('scroll').letters - letters(tidy(text.value)).length;
    count.textContent = left < 0 ? `${-left}자 넘었어요` : `${left}자 남았어요`; count.classList.toggle('over', left < 0);
    if (left === 10 || left === 0 || left === -1) this.around.say(count.textContent);
    this.measure();
  }
  /** Says what has to be mended and marks the places; without a refusal all is well again. */
  private warn(j: Jokja, no?: Refusal) {
    const p = el(j.end, '.j-notice'), text = no?.message ?? '';
    markWords(el(j.end, '.marks'), el(j.end, 'textarea'), no?.marks);
    if (p.textContent !== text) { p.textContent = text; this.measure(); }
  }
  private tell(text: string) { this.word.textContent = text; this.undo.hidden = true; if (text) this.around.say(text); }
  private typing(yes: boolean) { this.layer.classList.toggle('typing', yes); this.measure(); }

  // ---- opening and closing
  private front() { return this.open === undefined ? undefined : this.all[this.open]; }

  /** A touch on the wall has ended. True if it was meant for a scroll, which has dealt with it already. */
  tapped(): boolean { return this.pulled; }

  /** Unrolls a scroll. `draft` = words that were already written at the desk; then it opens at its end, behind words that wait there already. */
  show(i: number, { draft, from }: { draft?: Draft; from?: HTMLElement } = {}) {
    const j = this.all[i];
    if (draft && (draft.text || draft.mind)) j.draft = asScroll({ ...draft, text: [j.draft.text, draft.text].map(tidy).filter(Boolean).join(' ') }); this.keep(j);
    this.take(i); this.from = from; this.settle();
    if (draft) this.write(); else { j.paper.go(j.paper.most, j.paper.speed, 4.6); j.box.focus({ preventScroll: true }); }
    this.around.say(`${TOPICS[i].name} 두루마리가 풀렸어요.`); this.run();
  }

  /** Takes a scroll off the wall; it still lies exactly where it hung. */
  private take(i: number) {
    if (this.open === i && !this.closing) return;
    if (this.open !== undefined && this.open !== i) this.finish();
    const j = this.all[i], { app } = this.around, first = this.open === undefined;
    this.open = i; this.closing = false; this.peek(undefined);
    for (const c of app.children) if (c !== this.layer && !c.classList.contains('status') && c !== this.around.stage) (c as HTMLElement).inert = true;
    // taken while the camera was still on its way back: the hand stopped it, but it was meant to arrive
    const { camera, changed, calm } = this.around;
    if (camera.wide > 0.9 && camera.view.h < camera.fitHeight * 0.999) { camera.flyTo(camera.wholeView(), calm() ? 0 : 300); changed(); }
    app.classList.add('unrolled'); this.layer.classList.add('open'); j.box.classList.add('front'); this.rest(j.box, false); j.box.setAttribute('aria-modal', 'true');
    el(this.layer, '.scroll-names').inert = this.wayIn.inert = true;
    if (!j.end.firstElementChild) this.blank(j);
    // whoever has written here knows already how to pull it, and small phones have no room for both
    this.tell(''); this.word.textContent = this.whose(j) ? '내 글 말고는 모두 가상의 예시예요' : '당기면 앞의 글이 나와요. 모두 가상의 예시예요';
    if (first) { this.around.opening(); this.near = this.nearSpeed = 0; this.swing.still(); }
    this.measure();
  }

  /** What screen readers hear about the thread has to stay true. Returns whether a line of the visitor is in it. */
  private whose(j: Jokja) {
    const own = ownOf(this.all.indexOf(j), this.around.store.lines).length > 0; el(j.box, '.j-whose').textContent = `${own ? '내 글 말고는 ' : ''}모두 가상의 예시예요.`; return own;
  }

  /** From here on the scroll belongs to the hand in front of the wall. */
  private settle() {
    this.nearGoal = 1; this.around.stage.inert = true; this.layer.classList.add('settled');
    if (this.around.calm()) this.near = 1;
  }

  close() {
    const j = this.front(); if (!j || this.closing) return;
    // the wall is free again at once: a scroll can be caught on its way back, or another one taken
    this.closing = true; this.nearGoal = 0; this.drag = undefined; this.around.stage.inert = false; this.layer.classList.remove('settled', 'typing');
    (document.activeElement as HTMLElement | null)?.blur();
    j.paper.least = this.hung(); j.paper.go(j.paper.least, j.paper.speed, 9);
    if (this.around.calm()) this.near = 0;
    this.run();
  }

  /** It hangs in its place again. */
  private finish() {
    const j = this.front(); if (!j) return;
    const { app, stage } = this.around;
    for (const c of app.children) (c as HTMLElement).inert = false;
    stage.inert = false; el(this.layer, '.scroll-names').inert = this.wayIn.inert = false;
    app.classList.remove('unrolled'); this.layer.classList.remove('open', 'settled', 'typing'); j.box.classList.remove('front'); j.box.removeAttribute('aria-modal'); this.rest(j.box, true);
    j.end.replaceChildren(); this.open = undefined; this.closing = false; this.near = this.nearGoal = this.nearSpeed = 0; this.swing.still(); this.back.style.opacity = '';
    this.measure();
    const back = this.from?.isConnected && this.from.checkVisibility({ visibilityProperty: true }) ? this.from : stage;
    this.from = undefined; if (!document.activeElement || document.activeElement === document.body) back.focus({ preventScroll: true }); this.around.changed();
  }

  // ---- writing
  private write() {
    const j = this.front(); if (!j) return;
    j.paper.go(j.paper.least); el(j.end, 'textarea').focus({ preventScroll: true }); this.run();
  }

  /** The seal is the last thing on a line: it goes through the gate, is stored, and the paper runs on. */
  private sign(j: Jokja, mind: Mind) {
    j.draft.mind = mind; const no = refuse(j.draft), text = el<HTMLTextAreaElement>(j.end, 'textarea');
    if (no) {
      this.warn(j, no); text.focus({ preventScroll: true });
      if (no.field === 'text' && no.from !== undefined) text.setSelectionRange(no.from, no.to ?? no.from);
      if (!this.around.calm()) this.swing.push(9);
      j.paper.go(j.paper.least); this.run(); return;
    }
    const line = lineFrom(j.draft, { panel: TOPICS[this.open!].key, x: 0, y: 0, rot: 0 }, Date.now()), kept = this.around.store.add(line), li = this.own(j, line);
    li.classList.add('fresh'); j.thread.append(li); this.whose(j); j.draft = asScroll(newDraft()); this.keep(j); navigator.vibrate?.(12); this.around.sealed();
    this.blank(j); this.layer.classList.remove('typing'); this.measure();
    this.tell(kept ? '이었어요. 이 브라우저에만 저장돼요.' : `이었어요. ${ONLY_NOW}`);
    j.paper.go(j.paper.least); el(this.bar, '[data-do=close]').focus({ preventScroll: true }); this.run();
  }

  // ---- hands on the open scroll
  private grab(e: PointerEvent) {
    const j = this.front(), t = e.target as HTMLElement;
    if (!j || this.closing || this.drag || !j.box.contains(t) || t.closest('button, textarea') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (this.layer.classList.contains('typing')) (document.activeElement as HTMLElement).blur();       // puts a phone's keyboard away
    j.box.setPointerCapture(e.pointerId); j.box.classList.add('held');
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0 }; j.paper.hold(); this.run();
  }
  private move(e: PointerEvent) {
    const d = this.drag, j = this.front(); if (!d || !j || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y, dx = e.clientX - d.x, dt = Math.max(1, e.timeStamp - d.t);
    d.v = d.v * 0.6 + dy / dt * 0.4; Object.assign(d, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    j.paper.pull(dy); if (!this.around.calm()) this.swing.push(dx * 0.04);
    this.run();
  }
  private drop(e: PointerEvent) {
    const d = this.drag, j = this.front(); if (!d || !j || d.id !== e.pointerId) return;
    this.drag = undefined; j.box.classList.remove('held');
    const speed = e.type === 'pointerup' && e.timeStamp - d.t < 70 ? d.v * 1000 : 0;
    j.paper.letGo(speed);
    this.run();
  }

  /** Rolls on by some pixels, for wheel and keys. */
  private roll(by: number) { const j = this.front()!; j.paper.go(j.paper.target + by); this.run(); }

  private key(e: KeyboardEvent) {
    const j = this.front(); if (!j || e.isComposing) return;
    if (e.key === 'Escape') { e.stopPropagation(); this.close(); return; }
    if ((e.target as HTMLElement).tagName === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
    const page = this.room().height * 0.5, act: Record<string, number> = { ArrowDown: -90, ArrowUp: 90, PageDown: -page, PageUp: page, End: -1e6, Home: 1e6 };       // down = on towards the end
    if (act[e.key]) { e.preventDefault(); this.roll(act[e.key]); }
  }

  // ---- pulling one off the wall
  private draw(e: PointerEvent) {
    const p = this.press!, j = this.all[p.i], wall = this.wallPose(p.i), down = Math.max(0, e.clientY - p.y);
    this.near = this.nearGoal = smooth(clamp(down / 130, 0, 1)); this.nearSpeed = 0;
    // the hand keeps hold of the same spot of the paper while the holder comes closer
    const { y, size } = this.pose(p.i, wall), was = j.paper.out, dt = Math.max(1, e.timeStamp - p.t);
    j.paper.pullTo(Math.max(this.hung() * (1 - this.near), (e.clientY - y) / size - AXIS * this.k + p.hold));
    p.v = p.v * 0.6 + (j.paper.out - was) / dt * 400; p.t = e.timeStamp;
    if (!this.around.calm()) this.swing.push((e.movementX || 0) * 0.04);
    this.run();
  }
  /** `opens` false: called off, for example by a second finger. */
  private letGo(opens: boolean) {
    const p = this.press; this.press = undefined; if (!p) return;
    // only touched, however long: opens by itself
    if (!p.on) { if (opens) { this.pulled = true; this.show(p.i, { from: this.all[p.i].name }); } return; }
    const j = this.all[p.i];
    if (!opens || this.near < 0.35) { this.from = this.all[p.i].name; this.close(); return; }
    this.from = j.name; this.settle(); 
    // it runs on a little and never stops in the middle of a line
    const far = j.paper.out + Math.max(0, p.v) / 5 - 4;
    j.paper.go(j.paper.stops.find(s => s >= far) ?? j.paper.most, clamp(p.v, 0, 2500), 5); j.box.focus({ preventScroll: true });
   
    this.around.say(`${TOPICS[p.i].name} 두루마리가 풀렸어요.`); this.run();
  }

  /** A mouse over a scroll: it stirs a little on its nail. */
  private peek(i: number | undefined) {
    const on = i !== undefined && this.around.camera.wide > 0.9 && this.open === undefined;
    this.around.stage.classList.toggle('on-scroll', on);
    this.all.forEach((j, n) => j.box.classList.toggle('peek', on && n === i));
  }

  // ---- where things are
  private room() { const v = window.visualViewport; return { top: v?.offsetTop ?? 0, height: v?.height ?? innerHeight }; }
  /** a phone's keyboard leaves little: then the holder moves up for the words */
  private get tight() { return this.layer.classList.contains('typing') && this.room().height < 560; }
  private floor() { const r = this.room(); return r.top + r.height - (this.tight ? 6 : this.bar.offsetHeight + 8); }
  private radius(j: Jokja) { return rollRadius(j.paper.most - j.paper.out, j.paper.most, THIN, FULL) * this.k; }
  /** Upper end of an open holder on the screen. Nail and cord are out of sight, on a low screen the picture as well. */
  private top(j: Jokja) {
    const r = this.room(), floor = this.floor(), top = r.top + 10 - (SIGN - 9) * this.k, roll = top + (AXIS + FULL) * this.k;
    const usual = top - Math.max(0, roll - (floor - (floor - r.top) * 0.45));
    // the end where one writes has to be in view: towards it the holder moves up as far as it needs
    const below = Math.max(0, usual + AXIS * this.k + j.paper.least - floor + 8), near = 1 - clamp((j.paper.out - j.paper.least) / (70 * this.k), 0, 1);
    return usual - below * smooth(near);
  }
  /** Rolls so far that an element of the paper is well in view. */
  private reveal(t: HTMLElement) {
    const j = this.front()!, li = t.closest('li');
    j.paper.go(li ? j.paper.stops[j.thread.children.length - 1 - [...j.thread.children].indexOf(li)] : j.paper.least); this.run();
  }

  /** The paper that is out while a scroll hangs on the wall, in its full size: it fills its place. */
  private hung() { const s = this.around.camera.screen.scrolls[0]; return (Math.min(END, s.h / (s.w * SHARE) * WIDE) - AXIS) * this.k; }

  private wallPose(i: number): Pose {
    const c = this.around.camera, a = scrollPlace(c.screen, i, c.view, c.fold, c.width, c.height);
    return { x: a.x + a.w / 2, y: a.y, size: a.w * SHARE / (WIDE * this.k) };
  }
  /** The scroll whose place lies under a point. */
  private at(x: number, y: number): number | undefined {
    const c = this.around.camera; if ((this.open !== undefined && !this.closing) || c.wide < 0.5 || this.around.app.classList.contains('writing')) return undefined;
    const i = this.all.findIndex((_, i) => { const a = scrollPlace(c.screen, i, c.view, c.fold, c.width, c.height); return x > a.x - 6 && x < a.x + a.w + 6 && y > a.y - 6 && y < a.y + a.h + 24; });
    return i < 0 ? undefined : i;
  }
  private pose(i: number, wall = this.wallPose(i)): Pose {
    const y = this.top(this.all[i]), t = this.near;
    // from where its place cannot be seen a holder comes down from above
    if (this.around.camera.wide < 0.5) wall = { x: innerWidth / 2, y: -AXIS * this.k - this.hung() - 40, size: 1 };
    return { x: mix(wall.x, innerWidth / 2, t), y: mix(wall.y, y, t), size: mix(wall.size, 1, t) };
  }

  /** After anything that changes sizes: window, keyboard, words. */
  private measure() {
    this.layer.classList.toggle('tight', this.tight); this.arranged = this.around.camera.screen;
    // a phone that makes the page lower for its keyboard must not make the scroll narrower
    if (!this.layer.classList.contains('typing') || innerWidth !== this.wide) this.k = clamp(Math.min((innerWidth + 12) / 132, innerHeight * 0.0042), 2.7, 3.8);
    this.wide = innerWidth; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize); this.layer.style.setProperty('--k', `${this.k}px`);
    this.all.forEach((j, i) => {
      const writing = this.layer.classList.contains('typing'), long = j.strip.offsetHeight, bar = (PRESS - AXIS + TIP) * this.k, all = [...j.thread.children] as HTMLElement[];
      const atEnd = this.open === i && !this.drag && !this.closing && (writing || Math.abs(j.paper.target - j.paper.least) < 1);
      // lengths at which the bar lies between two lines, from the last one back to the first
      const below = (y: number) => bar + long - j.thread.offsetTop - y;
      j.paper.stops = all.map(l => below(l.offsetTop + l.offsetHeight - 4.4 * this.k)).reverse();
      // all of it: the first line has come out from under the roll
      const first = (THIN + 5 + TIP) * this.k + long - j.thread.offsetTop;
      j.paper.most = j.paper.stops.find(s => s >= first) ?? first;
      j.paper.least = this.open === i && !this.closing ? j.paper.stops[0] : this.hung();
      if (this.open !== i) j.paper.jump(this.hung()); else if (atEnd) { j.paper.go(j.paper.least); this.run(); }
      this.paint(j, i);
    });
  }

  /** Call it whenever the camera has moved. */
  update() {
    const c = this.around.camera, whole = c.wide > 0.9;
    if (c.screen !== this.arranged) this.measure();
    this.all.forEach((j, i) => {
      if (this.open === i) return;
      // they belong to the whole screen: in front of one panel only a rod end would look in from the side
      const a = scrollPlace(c.screen, i, c.view, c.fold, c.width, c.height), seen = clamp(c.wide * 4 - 0.2, 0, 1);
      j.box.style.visibility = seen ? '' : 'hidden'; j.box.style.opacity = String(seen);
      if (seen) { const p = this.wallPose(i); j.box.style.transform = `translate(${p.x}px, ${p.y}px) scale(${p.size}) rotate(var(--tilt))`; }
      j.name.style.cssText = `left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px`;
    });
    if (this.wayIn.hidden !== c.wide > 0.12) { if (document.activeElement === this.wayIn) this.around.stage.focus({ preventScroll: true }); this.wayIn.hidden = c.wide > 0.12; }
    const names = el(this.layer, '.scroll-names');
    names.classList.toggle('narrow', this.tooNarrow(c)); names.classList.toggle('over', c.screen.columns > 3 && (c.screen.scrolls[0].y - c.screen.scrolls[1].y - c.screen.scrolls[1].h) * c.pxPerUnit < this.rem * 1.2);
    if (names.hidden === whole) {
      const inside = names.contains(document.activeElement); names.hidden = !whole; if (inside) this.around.stage.focus();
      if (whole && !this.greeted && !this.around.calm()) { this.greeted = true; this.layer.classList.add('greet'); }
    }
  }

  /** Whether there is only room for the names: beside a wide screen they stand in one row between two scrolls, below an upright one in two. */
  private tooNarrow(c: Camera) {
    const place = c.screen.scrolls[0].w * c.pxPerUnit, letter = Math.max(this.rem * 0.875, Math.min(this.rem * 1.0625, innerWidth * 0.01));
    return c.screen.columns > 3 ? place * 1.3 < letter * 6.8 : place * 1.12 < letter * 4.6 || innerHeight < 700;
  }

  private paint(j: Jokja, i: number) {
    const r = this.radius(j), out = j.paper.out, s = j.box.style, axis = AXIS * this.k;
    s.height = `${axis + out}px`; j.window.style.height = `${out - TIP * this.k}px`; j.tip.style.transform = `translateY(${axis + out - (TIP + 0.4) * this.k}px)`;
    j.roll.style.transform = `translateY(${axis - r}px)`; j.roll.style.setProperty('--r', `${r}px`); j.roll.style.setProperty('--turn', `${-out}px`);
    if (this.open !== i) return;
    const p = this.pose(i); s.visibility = s.opacity = '';
    s.transform = `translate(${p.x}px, ${p.y}px) scale(${p.size}) rotate(${this.swing.angle}deg)`;
    this.back.style.opacity = String(this.near);
  }

  private run() {
    const paper = this.front()?.paper;
    if (paper && !paper.held && this.around.calm()) paper.jump(paper.target);           // no movement wanted: it is there at once
    if (!this.frame) { this.before = performance.now(); this.frame = requestAnimationFrame(t => this.step(t)); }
  }
  private step(now: number) {
    this.frame = 0; const j = this.front(); if (!j) return;
    const s = Math.min(0.05, Math.max(0, now - this.before) / 1000); this.before = now;
    const { out } = j.paper; let busy = j.paper.tick(s); if (s) this.around.pulled(Math.abs(j.paper.out - out) / s / RUSH); busy = this.swing.tick(s) || busy;
    if (!this.press?.on && this.near !== this.nearGoal) {
      const x = this.near - this.nearGoal, k = 10, b = this.nearSpeed + k * x, fade = Math.exp(-k * s);
      this.near = this.nearGoal + (x + b * s) * fade; this.nearSpeed = (this.nearSpeed - k * b * s) * fade;
      if (Math.abs(this.near - this.nearGoal) < 0.002 && Math.abs(this.nearSpeed) < 0.02) this.near = this.nearGoal; else busy = true;
    }
    this.paint(j, this.open!);
    if (this.closing && this.near === 0 && !j.paper.speed) { this.finish(); return; }
    if (busy || this.closing) { this.frame = requestAnimationFrame(t => this.step(t)); }
  }
}

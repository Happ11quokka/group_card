// The desk: a sheet of paper on a patchwork cloth, three seals and five colours. The visitor writes
// straight onto the paper; what lies here is what will hang on the wall.
import { capped, formOf, FORMS, lengthOf, MINDS, paperOf, PAPERS, tidy, type Draft, type LineForm, type Mind, type PaperKey } from '../line';
import { TOPICS } from '../data/scrolls';
import type { Refusal } from '../gate';
import type { Photos } from '../photo/photos';
import { PhotoTray } from '../photo/tray';
import { KNOWN, TAGS } from '../data/samples';
import type { LineRef } from '../ref';
import type { Look } from '../tie';
import { openTopic, suggest, topicsIn } from '../topics';
import { cellStyle, EMOJI, EMOJI_KIND, moveOver, PHOTO_KIND, SETS, tall } from '../pieces';
import { BAND, fitText, HAND, needsSlip, PEN, planOf, rowBoxes, type FaceArt } from '../wall/face';
import { Decorator } from './decorate';
import { markWords } from './marks';
import { el } from './scene';

/** small pictures of the forms, made of the same papers as the real ones */
const PICTURES: Record<string, string> = {
  memo: '<i><i class="skin"></i></i>', postcard: '<i><i class="skin" style="--sheet:33.333% 0%"></i><i class="band"></i><i class="stamp"></i></i>', scroll: '<i></i>',
  photo: `<i><i class="sticker" style="${cellStyle('tiger')}"></i><i class="label"></i></i>`,
};

/** Which desk it is. The one of the public wall has fewer papers, asks for nothing but words, and says first who will read them. */
export interface Kind {
  forms: LineForm[];
  /** the button that ends it */
  go: string;
  /** the mood may be left out, and a seal taken off again */
  free?: boolean;
  /** what one has to know before writing, as HTML of our own, and what is added to it once a photo is on the paper */
  care?: string; photos?: string;
  /** what stands above the choice of a photo */
  photoNote?: string;
}
const DEMO: Kind = { forms: Object.keys(FORMS) as LineForm[], go: '붙일 자리 보기' };

const html = ({ forms, go, free, care, photos = '' }: Kind) => `
  <div class="cloth">
    <h2 id="desk-title" class="visually-hidden">한 줄 남기기</h2>
    ${care ? `<div class="care"><p>${care}</p><p id="photo-only" role="status" data-text="${photos}"></p></div>` : ''}
    <div class="answering" id="answering" hidden><div class="answering-slip"><i class="skin"></i><b aria-hidden="true">@</b><p id="answering-text"></p></div><button type="button" id="untie">잇지 않기</button><svg aria-hidden="true"></svg></div>
    <div class="own-paper" id="own-paper">
      <div class="skins"><i class="skin"></i></div>
      <button type="button" class="photo-blank" id="photo-blank" hidden><i class="sticker" style="${cellStyle('tiger')}"></i>여기에 사진이 붙어요</button>
      <div class="marks" id="line-marks" aria-hidden="true"></div>
      <textarea id="line-text" rows="1" spellcheck="false" autocomplete="off" enterkeyhint="done" aria-label="한 줄 쓰기" aria-describedby="line-count desk-notice" placeholder="여기에 한 줄을 적어요"></textarea>
      <div class="paper-foot"><p class="count" id="line-count"></p><button type="button" class="add-topic" id="add-topic" aria-label="#주제 달기">#주제</button></div>
      <button type="button" class="seal" id="seal"><b>도장</b><span class="slip skin"></span><span class="print"></span></button>
    </div>
    <div class="tray">
      <div class="tabs">
        <button type="button" data-tray="mind">도장</button>
        <button type="button" data-tray="paper">종이</button>
        <button type="button" data-tray="pieces">꾸미기</button>
      </div>
      <div class="drawer" data-drawer="mind" role="group" aria-label="글에 맞는 도장 고르기. ${free ? '안 골라도 돼요. ' : ''}고르면 종이에 찍혀요.">
        ${MINDS.map((m, i) => `<button type="button" class="stone" data-mind="${m.key}" aria-pressed="false"><span class="stone-picture" style="--cell:${i}"></span><b>${m.key}</b><small>${m.hint}</small></button>`).join('')}
      </div>
      <div class="drawer" data-drawer="paper">
        <div class="forms" role="group" aria-label="모양 고르기">
          ${forms.map(key => [key, FORMS[key]!] as const).map(([key, f]) => `<button type="button" class="form" data-form="${key}" aria-pressed="false" aria-label="${f.name}, ${f.letters}자까지${key === 'scroll' ? '. 앞의 글에 이어 써요' : ''}"><span class="form-picture">${PICTURES[key] ?? PICTURES.memo}</span><b>${f.name}</b><small>${f.letters}자</small></button>`).join('')}
        </div>
        <div class="pads" role="group" aria-label="종이색 고르기">
        ${PAPERS.map(p => `<button type="button" class="pad" data-paper="${p.key}" aria-pressed="false" style="--paper:${css(p.color)}"><span class="pile"><i class="skin"></i><i class="skin"></i><i class="skin"></i></span><b>${p.name}</b></button>`).join('')}
        </div>
      </div>
      <div class="drawer" data-drawer="pieces" role="group" aria-label="꾸미기">
        <div class="piece-tools">
          <p id="piece-hint">누르면 종이에 붙어요. 끌어다 놓아도 돼요.</p>
          <div role="group" aria-label="고른 스티커 바꾸기" id="piece-acts" hidden>
            <button type="button" data-act="smaller" aria-label="작게">−</button><button type="button" data-act="bigger" aria-label="크게">+</button>
            <button type="button" data-act="left" aria-label="왼쪽으로 돌리기"><svg viewBox="0 0 24 24"><path d="M5 5v5h5M5.5 10A7.5 7.5 0 1 1 5 14"/></svg></button><button type="button" data-act="right" aria-label="오른쪽으로 돌리기"><svg class="mirrored" viewBox="0 0 24 24"><path d="M5 5v5h5M5.5 10A7.5 7.5 0 1 1 5 14"/></svg></button>
            <button type="button" data-act="remove">떼기</button>
          </div>
        </div>
        <div class="choice sets" role="group" aria-label="스티커 묶음">
          ${[...SETS.map(s => s.name), '이모지', '사진'].map(n => `<button type="button" data-set="${n}" aria-pressed="false">${n}</button>`).join('')}
        </div>
        ${SETS.map(s => `<div class="set" data-of="${s.name}" hidden>${s.stickers.map(([kind, name]) => `<button type="button" data-kind="${kind}" aria-label="${name}" title="${name}"><i class="sticker" style="${cellStyle(kind)}"></i></button>`).join('')}</div>`).join('')}
        <div class="set emoji" data-of="이모지" hidden>${EMOJI.map(([sign, name]) => `<button type="button" data-kind="${EMOJI_KIND}${sign}" aria-label="${name}" title="${name}">${sign}</button>`).join('')}</div>
        <div class="set photo" data-of="사진" hidden></div>
      </div>
      <div class="drawer" data-drawer="photo" role="group" aria-label="사진 고르기"></div>
      ${forms.includes('scroll') ? `<div class="drawer" data-drawer="scroll" role="group" aria-label="이어 쓸 두루마리 고르기">
        <p class="topic-hint" id="topic-hint"></p>
        <div class="topics">${TOPICS.map((t, i) => `<button type="button" class="topic" data-topic="${i}"><span class="topic-picture" style="--col:${i % 2};--row:${Math.floor(i / 2)}"></span><b>${t.name}</b><small>${t.about}</small></button>`).join('')}</div>
      </div>` : ''}
    </div>
    <p class="notice" id="desk-notice" role="alert"></p>
    <div class="desk-go">
      <button type="button" class="plain" id="desk-close">닫기</button>
      <button type="button" class="main" id="desk-go">${go}</button>
      <div class="topic-row" id="topic-row" role="group" aria-label="많이 쓰는 주제" hidden></div>
    </div>
  </div>`;

function css(c: number[]) { return `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`; }

/** a mouse, not a finger */
const FINE = '(hover: hover) and (pointer: fine)';
/** a paper lower than this, in CSS pixels, is no place to write any more */
const LEAST = 170;

type Tray = 'mind' | 'paper' | 'pieces' | 'scroll' | 'photo';
interface Hooks { go(): void; ask(): Refusal | undefined; close(): void; /** on to the end of one of the hanging scrolls */ scroll?(topic: number): void; /** the paper this one goes on from */ front(ref: LineRef): Look | undefined; calm(): boolean; say(text: string): void; /** the seal is down */ sealed(): void; /** something on the paper is different now */ changed(): void }

export class Desk {
  readonly box = document.createElement('section');
  readonly paper: HTMLElement;
  private text: HTMLTextAreaElement; private count: HTMLElement; private notice: HTMLElement; private seal: HTMLElement; private marks: HTMLElement;
  /** marks are on the paper and wait to be mended */
  private mending = false;
  readonly pieces: Decorator; private photo: PhotoTray;
  /** only the seal was missing for going on */
  private asked = false;
  /** the notice says that no more pieces fit */
  private full = false;
  private draft!: Draft; private pen = document.createElement('canvas').getContext('2d')!;

  constructor(parent: HTMLElement, private art: FaceArt, photos: Photos, private hooks: Hooks, private kind = DEMO) {
    this.box.className = 'desk'; this.box.hidden = true; this.box.innerHTML = html(kind);
    this.box.tabIndex = -1; this.box.setAttribute('role', 'dialog'); this.box.setAttribute('aria-modal', 'true'); this.box.setAttribute('aria-labelledby', 'desk-title');
    parent.append(this.box);
    this.paper = el(this.box, '#own-paper'); this.text = el(this.box, '#line-text'); this.count = el(this.box, '#line-count');
    this.notice = el(this.box, '#desk-notice'); this.seal = el(this.box, '#seal'); this.marks = el(this.box, '#line-marks');
    this.pieces = new Decorator(this.paper, el(this.paper, '.skins'), art, { words: () => this.words(), changed: () => this.stuck(), refuse: text => { this.warn(text); this.full = true; }, say: hooks.say, calm: hooks.calm });
    this.photo = new PhotoTray(photos, {
      place: key => { this.warn(''); if (this.draft.form === 'photo') { this.draft.photo = key; this.show(); this.write(); } else this.pieces.add(PHOTO_KIND + key); },
      swap: (from, to) => this.swap(from, to), say: hooks.say,
    }, kind.photoNote);
    el(this.box, '#photo-blank').onclick = () => { this.pull('photo'); el(this.box, '#photo-file').click(); };
    this.marks.style.fontFamily = this.text.style.fontFamily = HAND.font.replace(/^.*#px /, '');

    this.box.querySelectorAll<HTMLElement>('[data-tray]').forEach(b => b.onclick = () => this.pull(b.dataset.tray as Tray));
    this.box.querySelectorAll<HTMLElement>('[data-mind]').forEach(b => b.onclick = e => this.stamp(b.dataset.mind as Mind, b, e.detail === 0));
    this.box.querySelectorAll<HTMLElement>('[data-paper]').forEach(b => b.onclick = () => this.take(b.dataset.paper as PaperKey, b));
    this.box.querySelectorAll<HTMLElement>('[data-form]').forEach(b => b.onclick = () => {
      if (b.dataset.form !== 'scroll') { this.shape(b.dataset.form as LineForm); if (b.dataset.form === 'photo') this.pull('photo'); return; }
      this.pull('scroll'); el(this.box, '[data-topic]').focus({ preventScroll: true });
    });
    this.box.querySelectorAll<HTMLElement>('[data-set]').forEach(b => b.onclick = () => this.unfold(b.dataset.set!));
    this.box.querySelectorAll<HTMLElement>('[data-act]').forEach(b => b.onclick = () => this.pieces[b.dataset.act as 'left']());
    this.box.querySelectorAll<HTMLElement>('[data-kind]').forEach(b => this.offer(b, b.dataset.kind!));
    this.unfold(SETS[0].name);
    // While decorating, a touch beside a piece only lets go of it; the keyboard of a phone would be in the way.
    this.text.addEventListener('mousedown', e => { if (this.pieces.picked) { e.preventDefault(); this.pieces.pick(undefined); } });
    el(this.box, '.cloth').addEventListener('pointerdown', e => { if (!(e.target as Element).closest('button, textarea, .piece')) this.pieces.pick(undefined); });
    this.box.querySelectorAll<HTMLElement>('[data-topic]').forEach(b => b.onclick = () => hooks.scroll?.(Number(b.dataset.topic)));
    this.seal.onclick = () => { this.pull('mind'); el(this.box, `[data-mind='${this.draft.mind ?? MINDS[0].key}']`).focus(); };
    el(this.box, '#desk-go').onclick = () => hooks.go();
    el(this.box, '#desk-close').onclick = () => hooks.close();
    // While one types in a low window the drawers are away. If these buttons took the focus already now, the drawers would come back and push them away from under the finger.
    el(this.box, '.desk-go').addEventListener('mousedown', e => { if (this.box.classList.contains('tight')) e.preventDefault(); });
    this.box.addEventListener('pointerdown', e => { if (e.target === this.box && e.clientX < this.box.clientWidth) hooks.close(); });      // the wall behind the cloth, not the scrollbar beside it
    this.box.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.isComposing) { e.stopPropagation(); if (this.pieces.picked) this.letGo(); else hooks.close(); }
      if (e.key === 'Tab') this.keepFocus(e);
    });

    this.text.addEventListener('input', () => this.typed());
    for (const t of ['keyup', 'click', 'focus'] as const) this.text.addEventListener(t, () => this.offerTopics());
    el(this.box, '#add-topic').onclick = () => this.addTopic(); el(this.box, '#untie').onclick = () => { this.draft.replyTo = undefined; hooks.changed(); this.showFront(); this.hooks.say('실을 풀었어요.'); this.text.focus({ preventScroll: true }); };
    el(this.box, '#topic-row').addEventListener('mousedown', e => e.preventDefault());       // the words keep the focus, and the phone its keyboard
    this.text.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;       // Enter that ends a Korean syllable is not ours
      e.preventDefault(); this.offerTopics(false); el(this.box, '#desk-go').focus();
    });
    this.text.addEventListener('focus', () => { this.box.classList.add('typing'); this.room(); });
    this.text.addEventListener('blur', e => { if (!el(this.box, '#topic-row').contains(e.relatedTarget as Node | null)) this.offerTopics(false); this.box.classList.remove('typing'); this.room(); });
    new ResizeObserver(() => this.box.hidden || this.write()).observe(this.paper);
    // the part of the screen that a phone's keyboard leaves free
    const view = window.visualViewport;
    view?.addEventListener('resize', () => this.room()); view?.addEventListener('scroll', () => this.room());
    addEventListener('resize', () => this.room()); new ResizeObserver(() => { if (this.draft && !this.box.hidden) { this.room(); this.write(); } }).observe(el(this.box, '.tray'));
  }

  open(draft: Draft) {
    this.draft = draft; this.photo.begin(draft); this.pieces.use(draft); this.text.value = draft.text; this.box.hidden = false; this.box.classList.remove('leaving');
    this.showFront(); this.offerTopics(false); this.warn(''); this.mark(); this.room(); this.show(); this.pull(draft.mind || this.kind.free ? 'paper' : 'mind'); this.wait(false); this.write(); this.tieFront();
    // the paper is what matters: with a mouse one writes at once; on a phone the keyboard would come up over everything else there is to see
    this.asked = false; (matchMedia(FINE).matches ? this.text : this.box).focus({ preventScroll: true }); this.box.scrollTop = 0;
    if (!this.hooks.calm()) el(this.box, '.cloth').animate([{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }

  close() { this.photo.end(); this.text.blur(); this.box.hidden = true; }

  /** Shows what has to be mended and brings the visitor there. */
  refuse(no: Refusal) {
    this.warn(no.message); this.mark(no);
    if (no.field === 'photo') { this.pull('photo'); el(this.box, '#photo-file').focus(); }
    else if (no.field === 'mind') { this.asked = true; this.pull('mind'); el(this.box, '[data-mind]').focus(); }
    else { this.text.focus(); if (no.from !== undefined) this.text.setSelectionRange(no.from, no.to ?? no.from); }
    if (!this.hooks.calm()) this.paper.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px) rotate(-1.2deg)` })), 340);
  }

  /** The line is on its way: nothing on the paper changes until it is known what became of it. */
  wait(on: boolean) { this.box.classList.toggle('sending', on); this.text.readOnly = on; el(this.box, '#desk-go').setAttribute('aria-disabled', String(on)); this.name(on ? '붙이는 중이에요' : this.kind.go); }
  /** Something that no change of the words can mend. `again`: but another try may. */
  trouble(message: string, again: boolean) { this.warn(message); this.name(again ? '다시 시도' : this.kind.go); el(this.box, '#desk-go').focus({ preventScroll: true }); }
  private name(go: string) { const b = el(this.box, '#desk-go'); if (b.textContent !== go) b.textContent = go; }
  /** Looks again at the paper this one goes on from. */
  tied() { if (!this.box.hidden) { this.showFront(); this.room(); this.write(); } }

  private warn(text: string) { if (this.notice.textContent !== text) { this.notice.textContent = text; this.room(); } }

  /** Marks what has to be mended right where it stands on the paper. */
  private mark(no?: Refusal) {
    this.mending = !!no?.marks?.length; markWords(this.marks, this.text, no?.marks, topicsIn(this.text.value, KNOWN));
  }

  /** While something is marked every change is looked at again, so that the marks go as soon as the place is mended. */
  private mended() {
    const no = this.hooks.ask(), left = no?.marks ? no : undefined;
    this.warn(left?.message ?? ''); this.mark(left);
    if (!no || no.field === 'mind') this.hooks.say('고쳤어요. 이제 붙일 수 있어요.');
  }

  private pull(tray: Tray) {
    if (tray !== 'pieces') this.pieces.pick(undefined);
    this.box.classList.toggle('decorating', tray === 'pieces');
    // the four rolls lie in the same drawer as the forms, one step further
    this.box.querySelectorAll<HTMLElement>('[data-tray]').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.tray === (tray === 'scroll' || tray === 'photo' ? 'paper' : tray))));
    this.box.querySelectorAll<HTMLElement>('[data-drawer]').forEach(d => d.classList.toggle('open', d.dataset.drawer === tray));
    if (tray === 'photo' || tray === 'pieces') el(this.box, tray === 'photo' ? '[data-drawer=photo]' : '.set.photo').append(this.photo.box);
  }

  // ---- pieces
  private unfold(set: string) {
    this.box.querySelectorAll<HTMLElement>('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.set === set)));
    this.box.querySelectorAll<HTMLElement>('[data-of]').forEach(s => { s.hidden = s.dataset.of !== set; });
  }

  /** A button in the drawer: a touch sticks the piece on, pulling takes it along. */
  private offer(b: HTMLElement, kind: string) {
    let from: PointerEvent | undefined, pulled = false;
    b.addEventListener('pointerdown', e => { from = e; pulled = false; b.setPointerCapture(e.pointerId); });   // a quick mouse has left the button at once
    b.addEventListener('pointermove', e => {
      if (!from || pulled || e.pointerId !== from.pointerId || !e.buttons || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 9) return;
      pulled = true; this.pieces.pull(kind, e);
    });
    for (const t of ['pointerup', 'pointercancel'] as const) b.addEventListener(t, () => { from = undefined; });
    b.addEventListener('click', e => { if (pulled && e.detail) { pulled = false; return; } this.pieces.add(kind); });
  }

  /** What a new piece should not cover, in paper widths: words, seal, pin, print. */
  private words() {
    const written = tidy(this.text.value), text = fitText(written, this.pen, this.draft.form), { seal } = planOf(this.draft.form), high = tall(this.draft.form);
    const s = seal.size * 1.1, taken = [{ x: seal.x - s / 2, y: seal.y - s / 2, w: s, h: s }, { x: 0.43, y: (planOf(this.draft.form).pin?.y ?? 0) - (this.draft.form === 'photo' ? 0.07 : 0), w: 0.14, h: 0.1 * high }, ...(this.draft.form === 'postcard' ? [BAND] : [])];
    // before anything is written the middle is kept free for it
    return { text, taken: [...taken, ...(written ? rowBoxes(text, this.pen) : [{ ...text.area, y: text.area.y + 0.08, h: text.area.h * 0.6 }])] };
  }

  /** A photo has been cut out or put back: it changes where it is. */
  private swap(from: string[], to: string) {
    const { draft, paper } = this, own = draft.photo !== undefined && from.includes(draft.photo) && draft.photo !== to, stuck = draft.stickers.filter(s => from.some(k => s.kind === PHOTO_KIND + k) && s.kind !== PHOTO_KIND + to);
    if (!own && !stuck.length) return;
    const drawn = el<HTMLCanvasElement>(paper, '.pieces-drawn'), seen = !this.box.hidden && !this.hooks.calm() && drawn.width > 1;
    const old = drawn.cloneNode() as HTMLCanvasElement; if (seen) old.getContext('2d')!.drawImage(drawn, 0, 0);
    if (own) draft.photo = to; stuck.forEach(s => { s.kind = PHOTO_KIND + to; }); if (this.box.hidden) return;
    this.pieces.show(); this.stuck();
    if (!seen) return;
    // what was there fades out over what is there now
    old.className = 'falling'; old.setAttribute('aria-hidden', 'true'); drawn.after(old);
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' }).onfinish = () => old.remove();
  }

  /** Pieces have changed. */
  private stuck() {
    this.hooks.changed();
    if (this.full) { this.full = false; this.warn(''); }
    if (this.pieces.picked && !this.box.classList.contains('decorating')) this.pull('pieces');
    this.photo.use(this.draft, this.pieces.picked?.kind);
    const one = !!this.pieces.picked, acts = el(this.box, '#piece-acts');
    if (!one && acts.contains(document.activeElement)) el(this.box, '.set:not([hidden]) button').focus({ preventScroll: true });
    const only = this.box.querySelector<HTMLElement>('#photo-only'), photos = this.draft.stickers.some(s => s.kind.startsWith(PHOTO_KIND)) ? only?.dataset.text ?? '' : ''; if (only && only.textContent !== photos) { only.textContent = photos; this.room(); }
    const hint = this.box.querySelector('#topic-hint'); if (hint) hint.textContent = this.draft.replyTo ? '두루마리에는 글만 옮겨요. 붉은 실은 이 종이에 남아요.' : this.draft.stickers.length ? '두루마리에는 글만 옮겨요. 스티커는 이 종이에 남아요.' : '두루마리는 여럿이 이어 쓰는 긴 종이예요. 어디에 쓸지 골라 주세요.';
    acts.hidden = !one; el(this.box, '#piece-hint').hidden = one;
    this.paper.classList.toggle('stuck', !!this.draft.stickers.length); this.paper.classList.toggle('slipped', needsSlip(this.draft, this.art.pictures));
  }

  /** Escape: out of the piece, back to the drawer it came from. */
  private letGo() { this.pieces.pick(undefined); el(this.box, '.set:not([hidden]) button').focus({ preventScroll: true }); }

  // ---- seal
  private stamp(mind: Mind, from: HTMLElement, byKeyboard: boolean) {
    if (this.kind.free && this.draft.mind === mind) { this.draft.mind = undefined; this.show(); this.hooks.say(`${mind} 도장을 지웠어요.`); return; }
    this.draft.mind = mind; this.warn(''); const at = document.activeElement;
    const next = () => {
      // whoever has gone on to the words or somewhere else in the meantime is not called back
      const now = document.activeElement, gone = now !== at && this.box.contains(now);
      this.show(); if (this.asked && !gone) { this.asked = false; this.hooks.go(); return; }
      this.pull('paper');
      this.hooks.say(`${mind} 도장을 찍었어요. 종이색과 모양도 고를 수 있어요.`);
      if (gone) return;
      // with a mouse one can type right away; on a phone the keyboard would cover the colours
      if (byKeyboard) el(this.box, `[data-paper='${this.draft.paper}']`).focus();
      else if (matchMedia(FINE).matches) this.text.focus({ preventScroll: true });
    };
    if (this.hooks.calm()) { this.hooks.sealed(); next(); return; }
    // the stone comes over, presses, and leaves its print
    const picture = el(from, '.stone-picture'), a = picture.getBoundingClientRect(), b = this.seal.getBoundingClientRect();
    const stone = picture.cloneNode() as HTMLElement; stone.classList.add('flying');
    stone.style.cssText += `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    this.box.append(stone); picture.style.visibility = 'hidden';
    this.seal.classList.remove('printed');
    const k = b.width * 0.95 / a.width, dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.bottom - 0.1 * b.height - a.bottom;
    const over = `translate(${dx}px, ${dy - 46}px) scale(${k}) rotate(5deg)`, down = `translate(${dx}px, ${dy}px) scale(${k * 0.97})`;
    const fly = stone.animate([
      { transform: 'none', opacity: 1, easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: over, offset: 0.46, easing: 'cubic-bezier(.7,0,1,1)' },
      { transform: down, offset: 0.6 }, { transform: down, offset: 0.76, opacity: 1, easing: 'cubic-bezier(.2,0,.4,1)' }, { transform: `translate(${dx}px, ${dy - 60}px) scale(${k})`, opacity: 0 },
    ], { duration: 820 });
    setTimeout(() => { this.show(); this.hooks.sealed(); navigator.vibrate?.(12); this.paper.animate([{ transform: 'rotate(-1.2deg)' }, { transform: 'rotate(-1.2deg) translateY(3px) scale(.988)' }, { transform: 'rotate(-1.2deg)' }], 200); }, 500);
    fly.onfinish = () => { stone.remove(); picture.style.visibility = ''; next(); };
  }

  // ---- paper
  private shape(form: LineForm) {
    const { draft } = this; if (form === draft.form) return;
    draft.stickers = moveOver(draft.stickers, draft.form, form, this.art.pictures.ratio); draft.form = form;
    this.warn(''); if (this.mending) this.mended();
    this.show(); this.write(); const f = formOf(form); this.hooks.say(`${f.name}로 바꿨어요. ${f.letters}자까지 쓸 수 있어요.`);
    if (!this.hooks.calm()) this.paper.animate([{ transform: 'rotate(-3deg) scale(.94)', opacity: 0.4 }, { transform: 'rotate(-1.2deg)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }

  private take(key: PaperKey, from: HTMLElement) {
    if (key === this.draft.paper) return;
    this.draft.paper = key;
    const skins = el(this.paper, '.skins'), fresh = document.createElement('i'); fresh.className = 'skin';
    fresh.style.setProperty('--paper', css(paperOf(key).color));
    const old = [...skins.children]; skins.append(fresh);
    this.hooks.say(`${paperOf(key).adjective} 종이로 바꿨어요.`);
    this.show(false);
    const clean = () => { old.forEach(o => o.remove()); };
    if (this.hooks.calm()) { clean(); return; }
    const a = el(from, '.pile').getBoundingClientRect(), b = this.paper.getBoundingClientRect();
    fresh.animate([
      { transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) rotate(7deg) scale(${a.width / b.width})` },
      { transform: 'none' },
    ], { duration: 340, easing: 'cubic-bezier(.25,.8,.3,1)' }).onfinish = clean;
  }

  // ---- words
  private typed() {
    const v = capped(this.text.value.replace(/\s*\n\s*/g, ' '), this.draft.text);
    if (v !== this.text.value) this.text.value = v;
    this.draft.text = v; this.asked = false; this.name(this.kind.go); this.hooks.changed(); if (this.mending) this.mended(); else { this.warn(''); this.mark(); }
    this.write(); this.offerTopics();
  }

  // ---- topics
  /** While a # is being written: the topics others use, in the place of the buttons below. */
  private offerTopics(yes = true) {
    const row = el(this.box, '#topic-row'), { value, selectionStart: at, selectionEnd } = this.text, typed = yes && at === selectionEnd && document.activeElement === this.text ? openTopic(value.slice(0, at)) : undefined;
    const all = typed === undefined ? [] : suggest(typed, value, TAGS, 8);
    row.hidden = !all.length; this.box.classList.toggle('tagging', !!all.length); if (row.dataset.now === all.join()) return;
    row.dataset.now = all.join(); row.scrollLeft = 0;
    row.replaceChildren(...all.map(topic => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = `#${topic}`;
      b.onclick = () => {
        const { value: v, selectionStart: i } = this.text, from = v.slice(0, i).length - (openTopic(v.slice(0, i))?.length ?? 0), rest = v.slice(i).replace(/^[\p{L}\p{N}_]+/u, '');
        this.text.value = `${v.slice(0, from)}${topic}${rest.startsWith(' ') ? '' : ' '}${rest}`; const end = from + topic.length + 1; this.text.focus({ preventScroll: true }); this.text.setSelectionRange(end, end);
        this.typed(); this.offerTopics(false); this.hooks.say(`#${topic} 주제를 달았어요.`);
      };
      return b;
    }));
  }
  private addTopic() {
    const v = this.text.value; this.text.focus({ preventScroll: true });
    if (openTopic(v) === undefined) this.text.value = `${v}${v && !v.endsWith(' ') ? ' ' : ''}#`;
    const end = this.text.value.length; this.text.setSelectionRange(end, end); this.typed();
  }

  // ---- the paper this one goes on from
  private showFront() {
    const look = this.draft.replyTo ? this.hooks.front(this.draft.replyTo) : undefined, slip = el(this.box, '.answering-slip');
    el(this.box, '#answering').hidden = !look; this.box.setAttribute('aria-description', look ? `‘${look.text}’에 이어 써요. 두 종이가 붉은 실로 이어져요.` : '');
    el(this.box, '#desk-title').textContent = look ? '이어 쓰기' : '한 줄 남기기'; if (!look) return;
    el(slip, 'p').textContent = look.text; slip.style.setProperty('--paper', css(look.color)); slip.style.color = look.dark ? PEN.light : PEN.dark; slip.classList.toggle('dark', look.dark);
  }
  /** A thread from there to the paper on the desk. */
  private tieFront() {
    const box = el(this.box, '#answering'); if (box.hidden) return;
    const o = box.getBoundingClientRect(), a = el(box, '.answering-slip').getBoundingClientRect(), p = this.paper.getBoundingClientRect();
    const x = a.right - o.left - 8, y = a.bottom - o.top - 12, to = { x: p.left + p.width / 2 - o.left, y: p.top + p.height * 0.05 - o.top }, right = x < to.x ? 1 : -1;
    const line = `M${x} ${y}C${x + 14 * right} ${y + 30} ${to.x - 6 * right} ${to.y - 26} ${to.x} ${to.y}`, seams = `M${x - 6} ${y - 1}h-6M${x - 17} ${y - 1.5}h-6M${to.x + 6} ${to.y}h7M${to.x + 18} ${to.y + 0.5}h7`;
    el(box, 'svg').innerHTML = `<path d="${line}" stroke="#2a1810" stroke-opacity=".35" stroke-width="3" transform="translate(1.5 3)"/><path d="${line}${seams}" stroke="#b31a14" stroke-width="2.6"/><path d="${line}" stroke="#ee8a78" stroke-width=".9" stroke-dasharray="3 3.4" transform="translate(-.4 -.5)"/><circle cx="${x}" cy="${y}" r="2.6" fill="#b31a14"/><circle cx="${to.x}" cy="${to.y}" r="2.6" fill="#b31a14"/>`;
  }

  /** Lays the words out exactly as they will be on the wall. */
  private write() {
    const px = this.paper.offsetWidth, { area } = planOf(this.draft.form), t = fitText(this.text.value || this.text.placeholder, this.pen, this.draft.form); if (!px) return;
    for (const { style: s } of [this.text, this.marks]) {
      s.left = `${area.x * px}px`; s.width = `${area.w * px}px`; s.top = `${area.y * px}px`; s.height = `${area.h * px}px`;
      s.fontSize = `${t.size * px}px`; s.lineHeight = `${t.line * px}px`; s.paddingTop = `${(t.top - area.y) * px}px`;
    }
    this.paper.classList.toggle('small', px < 245); this.paper.classList.toggle('tiny', px * planOf(this.draft.form).seal.size < 34); this.text.scrollTop = 0; this.pieces.show(); this.tieFront();
    const left = formOf(this.draft.form).letters - lengthOf(tidy(this.text.value));
    this.count.textContent = left < 0 ? `${-left}자 넘었어요` : `${left}자 남았어요`;
    this.count.classList.toggle('over', left < 0);
    if (left === 10 || left === 0 || left === -1) this.hooks.say(this.count.textContent);
  }

  private show(withPaper = true) {
    const { mind, paper, form } = this.draft, p = paperOf(paper), { seal, sheet } = planOf(form), set = (name: string, v: string | number) => this.paper.style.setProperty(name, String(v));
    this.box.style.setProperty('--high', String(tall(form))); this.box.dataset.form = form; set('--sheet', `${sheet % 4 / 3 * 100}% ${Math.floor(sheet / 4) * 100}%`);
    set('--seal-x', `${seal.x * 100}%`); set('--seal-y', `${seal.y / tall(form) * 100}%`); set('--seal-size', `${seal.size * 100}%`); set('--seal-turn', `${seal.turn}rad`);
    this.box.querySelectorAll<HTMLElement>('[data-form]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.form === form)));
    el(this.box, '#photo-blank').hidden = form !== 'photo' || !!this.draft.photo; this.text.placeholder = form === 'photo' ? '짧은 글도 써 보세요' : '여기에 한 줄을 적어요';
    this.stuck(); if (form === 'photo') this.pieces.show();
    this.paper.classList.toggle('dark', p.dark); this.paper.style.setProperty('--pen', p.dark ? PEN.light : PEN.dark); this.box.style.setProperty('--paper-now', css(p.color));
    this.room();
    if (withPaper) el(this.paper, '.skins .skin:last-child').style.setProperty('--paper', css(p.color));
    this.box.querySelectorAll<HTMLElement>('[data-mind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mind === mind)));
    this.box.querySelectorAll<HTMLElement>('[data-paper]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.paper === paper)));
    this.seal.classList.toggle('printed', !!mind); this.seal.style.setProperty('--cell', String(Math.max(0, MINDS.findIndex(m => m.key === mind))));
    this.seal.setAttribute('aria-label', mind ? `${mind} 도장. 바꾸기` : `도장 찍을 자리. ${this.kind.free ? '안 찍어도 돼요. ' : ''}고르기`);
  }

  private room() {
    if (!this.draft || this.box.hidden) return;
    const v = window.visualViewport, h = v?.height ?? innerHeight;
    this.box.style.setProperty('--room', `${h}px`); this.box.style.setProperty('--room-top', `${v?.offsetTop ?? 0}px`);
    // The paper gets what the rest of the cloth leaves: a drawer with more in it than usual, a notice or larger letters make it smaller, but only as far as one can still write on it.
    const cloth = el(this.box, '.cloth'), care = cloth.querySelector<HTMLElement>('.care'), { form } = this.draft, least = LEAST / Math.max(tall(form), 0.7), typing = this.box.classList.contains('typing');
    const wide = (tight: boolean) => {
      this.box.classList.toggle('tight', tight); const s = getComputedStyle(cloth), beside = s.gridTemplateColumns.split(' ').length > 1;
      if (beside && !tight && [...cloth.querySelectorAll<HTMLElement>(':scope > :is(.tray, .notice, .desk-go)')].reduce((sum, e) => sum + e.offsetHeight + 12, 20) > h) return 0;       // the other column is too high
      return (h - (beside ? parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) + (this.draft.replyTo ? 70 : 0) + (care ? care.offsetHeight + 12 : 0) : cloth.offsetHeight - this.paper.offsetHeight)) / tall(form);
    };
    // too low for all of it: what is not needed for typing goes away meanwhile. On a phone held sideways paper and drawers lie side by side and need less
    let room = wide(false); if (typing && (room < least || h < (innerWidth < 600 ? 560 : 330))) room = wide(true);
    this.box.style.setProperty('--paper-wide', `${Math.max(least, room)}px`);
  }

  private keepFocus(e: KeyboardEvent) {
    const all = [...this.box.querySelectorAll<HTMLElement>('a[href], button, textarea, input')].filter(b => b.checkVisibility({ visibilityProperty: true }));
    const first = all[0], last = all.at(-1)!;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === this.box)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

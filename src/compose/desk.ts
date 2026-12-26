// The desk: a sheet of paper on a patchwork cloth, three seals and five colours. The visitor writes
// straight onto the paper; what lies here is what will hang on the wall.
import { formOf, letters, MINDS, paperOf, PAPERS, tidy, type Draft, type Mind, type PaperKey } from '../line';
import { TOPICS } from '../data/scrolls';
import type { Refusal } from '../gate';
import { AREA, fitText, HAND, PEN, SEAL } from '../wall/face';
import { markWords } from './marks';
import { el } from './scene';

const HTML = `
  <div class="cloth">
    <h2 id="desk-title" class="visually-hidden">한 줄 남기기</h2>
    <div class="tray">
      <div class="tabs">
        <button type="button" data-tray="mind"><i>1</i> 마음</button>
        <button type="button" data-tray="paper"><i>2</i> 종이</button>
        <button type="button" data-tray="form">모양</button>
      </div>
      <div class="drawer" data-drawer="mind" role="group" aria-label="마음 고르기. 고르면 종이에 낙관이 찍혀요.">
        ${MINDS.map((m, i) => `<button type="button" class="stone" data-mind="${m.key}" aria-pressed="false"><span class="stone-picture" style="--cell:${i}"></span><b>${m.key}</b><small>${m.hint}</small></button>`).join('')}
      </div>
      <div class="drawer" data-drawer="paper" role="group" aria-label="종이색 고르기">
        ${PAPERS.map(p => `<button type="button" class="pad" data-paper="${p.key}" aria-pressed="false" style="--paper:${css(p.color)}"><span class="pile"><i class="skin"></i><i class="skin"></i><i class="skin"></i></span><b>${p.name}</b></button>`).join('')}
      </div>
      <div class="drawer" data-drawer="form" role="group" aria-label="모양 고르기">
        <button type="button" class="form" data-form="memo" aria-pressed="true"><span class="form-memo"><i class="skin"></i></span><b>메모지</b><small>그림 벽에 붙여요</small></button>
        <button type="button" class="form" data-form="scroll" aria-pressed="false"><span class="form-scroll"></span><b>두루마리</b><small>앞의 글에 이어 써요</small></button>
      </div>
      <div class="drawer" data-drawer="scroll" role="group" aria-label="이어 쓸 두루마리 고르기">
        ${TOPICS.map((t, i) => `<button type="button" class="topic" data-topic="${i}"><span class="topic-picture" style="--col:${i % 2};--row:${Math.floor(i / 2)}"></span><b>${t.name}</b><small>${t.about}</small></button>`).join('')}
      </div>
    </div>
    <div class="own-paper" id="own-paper">
      <div class="skins"><i class="skin"></i></div>
      <div class="marks" id="line-marks" aria-hidden="true"></div>
      <textarea id="line-text" rows="1" spellcheck="false" autocomplete="off" enterkeyhint="done" aria-label="한 줄 쓰기" aria-describedby="line-count desk-notice" placeholder="여기에 한 줄을 적어요"></textarea>
      <p class="count" id="line-count"></p>
      <button type="button" class="seal" id="seal"><span class="slip skin"></span><span class="print"></span></button>
    </div>
    <p class="notice" id="desk-notice" role="alert"></p>
    <div class="desk-go">
      <button type="button" class="plain" id="desk-close">접어 두기</button>
      <button type="button" class="main" id="desk-go">벽으로 가져가기</button>
    </div>
  </div>`;

function css(c: number[]) { return `rgb(${c.map(v => Math.round(v * 255)).join(' ')})`; }

interface Hooks { go(): void; ask(): Refusal | undefined; close(): void; /** on to the end of one of the hanging scrolls */ scroll(topic: number): void; calm(): boolean; say(text: string): void; /** the seal is down */ sealed(): void }

type Tray = 'mind' | 'paper' | 'form' | 'scroll';

export class Desk {
  readonly box = document.createElement('section');
  readonly paper: HTMLElement;
  private text: HTMLTextAreaElement; private count: HTMLElement; private notice: HTMLElement; private seal: HTMLElement; private marks: HTMLElement;
  /** marks are on the paper and wait to be mended */
  private mending = false;
  private draft!: Draft; private pen = document.createElement('canvas').getContext('2d')!;

  constructor(parent: HTMLElement, private hooks: Hooks) {
    this.box.className = 'desk'; this.box.hidden = true; this.box.innerHTML = HTML;
    this.box.setAttribute('role', 'dialog'); this.box.setAttribute('aria-modal', 'true'); this.box.setAttribute('aria-labelledby', 'desk-title');
    parent.append(this.box);
    this.paper = el(this.box, '#own-paper'); this.text = el(this.box, '#line-text'); this.count = el(this.box, '#line-count');
    this.notice = el(this.box, '#desk-notice'); this.seal = el(this.box, '#seal'); this.marks = el(this.box, '#line-marks');
    this.paper.style.setProperty('--seal-x', `${SEAL.x * 100}%`); this.paper.style.setProperty('--seal-y', `${SEAL.y * 100}%`);
    this.paper.style.setProperty('--seal-size', `${SEAL.size * 100}%`); this.paper.style.setProperty('--seal-turn', `${SEAL.turn}rad`);
    this.marks.style.fontFamily = this.text.style.fontFamily = HAND.font.replace(/^.*#px /, '');

    this.box.querySelectorAll<HTMLElement>('[data-tray]').forEach(b => b.onclick = () => this.pull(b.dataset.tray as Tray));
    this.box.querySelectorAll<HTMLElement>('[data-mind]').forEach(b => b.onclick = e => this.stamp(b.dataset.mind as Mind, b, e.detail === 0));
    this.box.querySelectorAll<HTMLElement>('[data-paper]').forEach(b => b.onclick = () => this.take(b.dataset.paper as PaperKey, b));
    this.box.querySelectorAll<HTMLElement>('[data-form]').forEach(b => b.onclick = () => {
      const scroll = b.dataset.form === 'scroll'; this.pull(scroll ? 'scroll' : 'paper');
      el(this.box, scroll ? '[data-topic]' : `[data-paper='${this.draft.paper}']`).focus({ preventScroll: true });
    });
    this.box.querySelectorAll<HTMLElement>('[data-topic]').forEach(b => b.onclick = () => hooks.scroll(Number(b.dataset.topic)));
    this.seal.onclick = () => { this.pull('mind'); el(this.box, `[data-mind='${this.draft.mind ?? MINDS[0].key}']`).focus(); };
    el(this.box, '#desk-go').onclick = () => hooks.go();
    el(this.box, '#desk-close').onclick = () => hooks.close();
    this.box.addEventListener('pointerdown', e => { if (e.target === this.box) hooks.close(); });      // the wall behind the cloth
    this.box.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !e.isComposing) { e.stopPropagation(); hooks.close(); }
      if (e.key === 'Tab') this.keepFocus(e);
    });

    this.text.addEventListener('input', () => this.typed());
    this.text.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;       // Enter that ends a Korean syllable is not ours
      e.preventDefault(); el(this.box, '#desk-go').focus();
    });
    this.text.addEventListener('focus', () => { this.box.classList.add('typing'); this.room(); });
    this.text.addEventListener('blur', () => { this.box.classList.remove('typing'); this.room(); });
    new ResizeObserver(() => this.box.hidden || this.write()).observe(this.paper);
    // the part of the screen that a phone's keyboard leaves free
    const view = window.visualViewport;
    view?.addEventListener('resize', () => this.room()); view?.addEventListener('scroll', () => this.room());
    addEventListener('resize', () => this.room());
  }

  open(draft: Draft) {
    this.draft = draft; this.text.value = draft.text; this.box.hidden = false; this.box.classList.remove('leaving');
    this.warn(''); this.mark(); this.room(); this.show(); this.pull(draft.mind ? 'paper' : 'mind'); this.write();
    el(this.box, draft.mind ? `[data-paper='${draft.paper}']` : `[data-mind]`).focus({ preventScroll: true });
    if (!this.hooks.calm()) el(this.box, '.cloth').animate([{ transform: 'translateY(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }

  close() { this.text.blur(); this.box.hidden = true; }

  /** Shows what has to be mended and brings the visitor there. */
  refuse(no: Refusal) {
    this.warn(no.message); this.mark(no);
    if (no.field === 'mind') { this.pull('mind'); el(this.box, '[data-mind]').focus(); }
    else { this.text.focus(); if (no.from !== undefined) this.text.setSelectionRange(no.from, no.to ?? no.from); }
    if (!this.hooks.calm()) this.paper.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px) rotate(-1.2deg)` })), 340);
  }

  private warn(text: string) { if (this.notice.textContent !== text) { this.notice.textContent = text; this.room(); } }

  /** Marks what has to be mended right where it stands on the paper. */
  private mark(no?: Refusal) {
    this.mending = !!no?.marks?.length; markWords(this.marks, this.text, no?.marks);
  }

  /** While something is marked every change is looked at again, so that the marks go as soon as the place is mended. */
  private mended() {
    const no = this.hooks.ask(), left = no?.marks ? no : undefined;
    this.warn(left?.message ?? ''); this.mark(left);
    if (!no) this.hooks.say('고쳤어요. 이제 벽으로 가져갈 수 있어요.');
  }

  private pull(tray: Tray) {
    this.box.querySelectorAll<HTMLElement>('[data-tray]').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.tray === tray || (tray === 'scroll' && b.dataset.tray === 'form'))));
    this.box.querySelectorAll<HTMLElement>('[data-drawer]').forEach(d => d.classList.toggle('open', d.dataset.drawer === tray));
  }

  // ---- seal
  private stamp(mind: Mind, from: HTMLElement, byKeyboard: boolean) {
    this.draft.mind = mind; this.warn('');
    const next = () => {
      this.show(); this.pull('paper');
      this.hooks.say(`${mind} 낙관을 찍었어요. 이제 종이를 고르고 한 줄을 적어요.`);
      // with a mouse one can type right away; on a phone the keyboard would cover the colours
      if (byKeyboard) el(this.box, `[data-paper='${this.draft.paper}']`).focus();
      else if (matchMedia('(hover: hover) and (pointer: fine)').matches) this.text.focus({ preventScroll: true });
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
    const most = formOf(this.draft.form).letters;
    let v = this.text.value.replace(/\s*\n\s*/g, ' ');
    const all = letters(v); if (all.length > most * 2) v = all.slice(0, most * 2).join('');       // a whole pasted letter
    if (v !== this.text.value) this.text.value = v;
    this.draft.text = v; if (this.mending) this.mended(); else this.warn('');
    this.write();
  }

  /** Lays the words out exactly as they will be on the wall. */
  private write() {
    const px = this.paper.offsetWidth, t = fitText(this.text.value || this.text.placeholder, this.pen); if (!px) return;
    for (const { style: s } of [this.text, this.marks]) {
      s.left = `${AREA.x * px}px`; s.width = `${AREA.w * px}px`; s.top = `${AREA.y * px}px`; s.height = `${AREA.h * px}px`;
      s.fontSize = `${t.size * px}px`; s.lineHeight = `${t.line * px}px`; s.paddingTop = `${(t.top - AREA.y) * px}px`;
    }
    this.text.scrollTop = 0;
    const left = formOf(this.draft.form).letters - letters(tidy(this.text.value)).length;
    this.count.textContent = left < 0 ? `${-left}자 넘었어요` : `${left}자 남았어요`;
    this.count.classList.toggle('over', left < 0);
    if (left === 10 || left === 0 || left === -1) this.hooks.say(this.count.textContent);
  }

  private show(withPaper = true) {
    const { mind, paper } = this.draft, p = paperOf(paper);
    this.paper.classList.toggle('dark', p.dark); this.paper.style.setProperty('--pen', p.dark ? PEN.light : PEN.dark);
    if (withPaper) el(this.paper, '.skins .skin:last-child').style.setProperty('--paper', css(p.color));
    this.box.querySelectorAll<HTMLElement>('[data-mind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mind === mind)));
    this.box.querySelectorAll<HTMLElement>('[data-paper]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.paper === paper)));
    this.seal.classList.toggle('printed', !!mind); this.seal.style.setProperty('--cell', String(Math.max(0, MINDS.findIndex(m => m.key === mind))));
    this.seal.setAttribute('aria-label', mind ? `${mind} 낙관. 바꾸기` : '낙관 찍을 자리. 마음 고르기');
  }

  private room() {
    const v = window.visualViewport, h = v?.height ?? innerHeight;
    this.box.style.setProperty('--room', `${h}px`); this.box.style.setProperty('--room-top', `${v?.offsetTop ?? 0}px`);
    // only little height left: put everything away that is not needed for typing
    this.box.classList.toggle('tight', this.box.classList.contains('typing') && h < 560 && innerWidth < 700);
    this.box.style.setProperty('--notice', `${this.notice.textContent ? this.notice.offsetHeight + 12 : 0}px`);       // the paper makes room for it
  }

  private keepFocus(e: KeyboardEvent) {
    const all = [...this.box.querySelectorAll<HTMLElement>('button, textarea')].filter(b => b.checkVisibility({ visibilityProperty: true }));
    const first = all[0], last = all.at(-1)!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
}

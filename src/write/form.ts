// Writing one line: a text box, one button, and what is wrong if something is.
import { markWords } from '../compose/marks';
import { capped, tidy, type Mind } from '../line';
import type { OwnLine } from '../shared/api';
import { left, wrongWith } from '../shared/check';
import { keepUnsent, post, Refused, remembers, unsent } from '../shared/client';

const FORM = 'memo';
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class Form {
  private form = el<HTMLFormElement>('write'); private text = el<HTMLTextAreaElement>('text'); private marks = el('marks'); private wrong = el('wrong');
  private count = el('count'); private say = el('say'); private go = el<HTMLButtonElement>('go'); private minds = [...this.form.querySelectorAll<HTMLButtonElement>('[data-mind]')];
  private busy = false; private marked = false; private before = '';

  /** `kept` false: this browser will not know the line any more when the page is closed */
  constructor(private done: (line: OwnLine, kept: boolean) => void) {
    this.form.addEventListener('submit', e => { e.preventDefault(); void this.send(); });
    this.text.addEventListener('input', () => this.typed());
    this.text.addEventListener('scroll', () => { this.marks.scrollTop = this.text.scrollTop; });
    // a line has no line breaks: Enter means "written", and the next one presses the button. Not the Enter that ends a Korean syllable
    this.text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); this.go.focus(); } });
    for (const b of this.minds) b.onclick = () => { this.choose(b.ariaPressed === 'true' ? undefined : b.dataset.mind as Mind); this.keep(); };
    const { text, mind } = unsent(); if (!this.text.value) this.text.value = text; if (mind) this.choose(mind);           // what was being written when the page went away
    this.typed();
  }

  /** The words have perhaps gone on elsewhere since this page was left: they are read again, also when nothing is left of them because they went up. */
  again() {
    if (this.busy || !remembers()) return; const { text, mind } = unsent(); if (text === this.text.value && mind === this.mind) return;
    this.before = ''; this.text.value = text; this.choose(mind); this.show(''); this.typed();
  }
  /** An empty sheet. */
  clear() { this.text.value = ''; this.choose(undefined); this.show(''); this.typed(); }
  focus() { this.text.focus(); }
  /** No lines are taken now. Words that are there already can still be read and copied. */
  close() { this.text.readOnly = true; this.form.dataset.closed = ''; if (!this.text.value) this.form.hidden = true; }
  /** Whether this line is the one that stands here. */
  holds(line: OwnLine) { return !this.busy && tidy(this.text.value) === line.text && this.mind === line.mind; }

  private get mind() { return this.minds.find(b => b.ariaPressed === 'true')?.dataset.mind as Mind | undefined; }
  private choose(mind?: Mind) { for (const b of this.minds) b.ariaPressed = String(b.dataset.mind === mind); }

  private keep() { keepUnsent({ text: this.text.value, mind: this.mind }); this.go.textContent = '붙이기'; }

  private typed() {
    const text = capped(this.text.value, this.before); if (text !== this.text.value) this.text.value = text; this.before = text; this.keep();
    const n = left(text, FORM); this.count.textContent = n < 0 ? `${-n}자 넘었어요` : `${n}자 남았어요`; this.count.classList.toggle('over', n < 0);
    if (n === 10 || n === 0 || n === -1) this.say.textContent = this.count.textContent;
    if (this.marked) {                                                          // marks go as soon as their place is mended
      const no = wrongWith(text, FORM), still = no?.marks.length ? no : undefined; this.show(still?.message ?? '', still?.marks); if (!no) this.say.textContent = '고쳤어요. 이제 붙일 수 있어요.';
    } else { this.show(''); }
  }

  /** What to mend, in words and right where it stands. */
  private show(message: string, marks: { from: number; to: number }[] = []) {
    if (this.wrong.textContent !== message) this.wrong.textContent = message;
    this.marked = !!marks.length; markWords(this.marks, this.text, marks); this.marks.scrollTop = this.text.scrollTop;
  }
  private refuse(message: string, marks: { from: number; to: number }[] = []) {
    this.show(message, marks); this.text.setAttribute('aria-invalid', 'true'); this.text.focus(); if (marks[0]) this.text.setSelectionRange(marks[0].from, marks[0].to);
  }

  private async send() {
    if (this.busy) return;
    const text = this.text.value, mind = this.mind, no = wrongWith(text, FORM); if (no) return this.refuse(no.message, no.marks);
    this.busy = true; this.show(''); this.go.ariaDisabled = 'true'; this.go.textContent = '붙이는 중이에요'; this.text.readOnly = true; let next = '붙이기';
    try {
      const { line, kept } = await post({ text, mind, paper: 'yellow', form: FORM, stickers: [] }); keepUnsent({ text: '' }); this.done(line, kept);
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      if (e.failure.error === 'text') this.refuse(e.failure.message, e.failure.marks); else { this.show(e.message); if (e.failure.error !== 'closed') next = '다시 시도'; }
    } finally { this.busy = false; this.go.ariaDisabled = 'false'; this.go.textContent = next; this.text.readOnly = false; }
  }
}

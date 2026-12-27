// What everybody can read, newest first, and a search in it. The search stands in the address, so that it is still there after a reload and
// on the way back from another page.
import { MINDS, tidy, type Mind } from '../line';
import type { OwnLine, PublicLine, State } from '../shared/api';
import { getLines, Refused } from '../shared/client';
import { agree } from './agree';
import { placed } from './card';
import { List } from './list';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export class All {
  private box = el('lines'); private note = el('lines-note'); private retry = el<HTMLButtonElement>('lines-retry'); private form = el<HTMLFormElement>('find'); private words = el<HTMLInputElement>('find-words');
  private reset = el<HTMLButtonElement>('find-reset'); private minds = [...this.form.querySelectorAll<HTMLInputElement>('[name=mind]')];
  private q = ''; private mind: Mind | undefined; private total: number | undefined; private open = true; private begin: () => Promise<unknown>;
  /** taken back while this page is open: an answer that was on its way may still have them */
  private dropped = new Set<string>();

  /** `state`: whether anything can be written, which matters while there is nothing to read */
  constructor(state: Promise<State | undefined>) {
    const list = new List<PublicLine>(this.box, el<HTMLButtonElement>('lines-more'), async before => {
      const { q, mind } = this, there = await getLines({ q, mind, before }), lines = there.lines.filter(l => !this.dropped.has(l.id)), page = { ...there, lines, total: there.total - there.lines.length + lines.length };
      if (q === this.q && mind === this.mind) { this.total = page.total; this.retry.hidden = true; this.tell(); } return page;       // else it answers an earlier search
    }, line => { const li = placed(line); agree(li, line, () => this.less()); return li; }, (e, at = this.note) => { at.textContent = e instanceof Refused ? e.message : '글을 불러오지 못했어요.'; if (at === this.note) this.retry.hidden = false; });
    this.begin = () => list.begin(); this.retry.onclick = () => void list.begin();
    void state.then(now => { this.open = now?.open ?? true; this.tell(); });

    const look = () => {
      this.q = tidy(this.words.value); this.mind = this.minds.find(m => m.checked && m.value)?.value as Mind | undefined; this.reset.hidden = !this.q && !this.mind;
      const to = new URL(location.href); for (const [name, value] of [['q', this.q], ['mind', this.mind]] as const) if (value) to.searchParams.set(name, value); else to.searchParams.delete(name);
      if (to.href !== location.href) history.replaceState(history.state, '', to); return list.begin();
    };
    const there = new URL(location.href).searchParams, mind = MINDS.find(m => m.key === there.get('mind'))?.key; this.words.value = there.get('q') ?? ''; for (const m of this.minds) m.checked = m.value === (mind ?? '');
    // on a phone the letters go away, and what was found comes into view
    this.form.onsubmit = e => { e.preventDefault(); el('find-go').focus(); void look(); };
    for (const m of this.minds) m.onchange = () => void look();
    this.reset.onclick = () => { this.words.value = ''; for (const m of this.minds) m.checked = !m.value; el('find-go').focus(); void look(); };
    void look();
  }

  /** It was just put up. A search that somebody has made stays as it is. */
  add(line: OwnLine) { if (line.status === 'shown' && !this.q && !this.mind) void this.begin(); }
  /** It was taken back: nobody can read it any more, so neither can this page. */
  drop(id: string) { this.dropped.add(id); const li = this.box.querySelector(`[data-id="${id}"]`); if (li) { li.remove(); this.less(); } }
  private less() { if (this.total) this.total--; this.tell(); }

  private tell() {
    if (this.total === undefined || !this.retry.hidden) return;
    const n = this.total.toLocaleString('ko');
    this.note.textContent = this.q || this.mind ? this.total ? `찾은 글은 ${n}개예요. 새로 쓴 글이 먼저 나와요.` : this.q ? `찾는 글이 없어요. ${this.q.includes('#') ? '#을 빼거나 ' : ''}더 짧은 낱말로 찾아 보세요.` : `아직 ‘${this.mind}’ 글이 없어요.`
      : this.total ? `지금 모두가 읽을 수 있는 글은 ${n}개예요. 새로 쓴 글이 먼저 나와요.` : `아직 모두에게 보이는 글이 없어요.${this.open ? ' 첫 한 줄을 남겨 주세요.' : ''}`;
  }
}

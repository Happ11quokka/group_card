// What this browser has written: what became of every line, and a way to take it back.
import type { OwnLine, Status } from '../shared/api';
import { getMine, own, Refused, takeBack, unanswered } from '../shared/client';
import { forgetPhotos } from '../together/keepsake';
import { proposal, proposalNotes, whatItDoes } from '../propose';
import { countOf } from './agree';
import { placed } from './card';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** so many are shown at first, and so many more each time */
const FEW = 5;
/** what follows from a state, where its name alone does not say it */
const MEANING: Partial<Record<Status, string>> = { waiting: '아직 나에게만 보여요. 확인이 끝나면 다 함께 읽어요.', hidden: '지금은 나에게만 보여요.' };

function button(text: string, press: () => void) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = press; return b; }

export class Mine {
  private all = el('mine'); private box = el('mine-lines'); private more = el<HTMLButtonElement>('mine-more'); private note = el('mine-note'); private retry = el<HTMLButtonElement>('mine-retry');
  private lines: OwnLine[] = []; private room = FEW;

  /** `gone`: a line was taken back. `found`: this one had been sent and its answer lost, but it is there; true: whoever is told has said so. `known`: whenever the server
   *  has told what there is: all lines, and the ids of those that were here before and are taken back */
  constructor(private gone: (line: OwnLine) => void, private found: (line: OwnLine) => boolean, private known: (lines: OwnLine[], gone: string[]) => void) {
    this.more.onclick = () => { const next = this.room; this.room += FEW; this.draw(); const li = this.box.children[next] as HTMLElement | undefined; if (li) { li.tabIndex = -1; li.focus(); } };
    this.retry.onclick = () => void this.look(); el('mine-propose').append(...proposalNotes(whatItDoes()));
    addEventListener('online', () => { if (unanswered() || !this.retry.hidden) void this.look(); });
  }

  add(line: OwnLine) { this.lines = [line, ...this.lines.filter(l => l.id !== line.id)]; this.say(''); this.draw(); }

  /** Somebody comes from the wall to see the own lines. */
  arrive() { if (this.all.hidden) return; this.all.scrollIntoView(); el('mine-title').focus({ preventScroll: true }); }

  /** Asks the server for all of them. */
  async look() {
    const tell = (now: OwnLine[]) => { const gone = this.lines.filter(l => !now.some(n => n.id === l.id)).map(l => l.id); this.lines = now; this.retry.hidden = true; this.say(''); this.draw(); return () => this.known(now, gone); };
    if (!own().length && !unanswered()) { if (this.lines.length) { tell([])(); this.all.hidden = true; } return; }
    try {
      const { lines, found } = await getMine(), ids = new Set(lines.map(l => l.id)), still = new Set(own().map(o => o.id));
      const told = tell([...this.lines.filter(l => still.has(l.id) && !ids.has(l.id)), ...lines]);
      if (found.filter(line => !this.found(line)).length) this.say('앞에서 보낸 글도 잘 붙어 있어요. 필요 없으면 지울 수 있어요.');
      told();
    } catch (e) { if (!(e instanceof Refused)) throw e; this.say('내가 쓴 글을 불러오지 못했어요.'); this.retry.hidden = false; }
  }

  private say(text: string) { if (text) this.all.hidden = false; this.note.textContent = text; }
  private draw() {
    this.box.replaceChildren(...this.lines.slice(0, this.room).map(line => this.item(line))); this.more.hidden = this.lines.length <= this.room; if (this.lines.length) this.all.hidden = false;
  }

  private item(line: OwnLine) {
    const li = placed(line, line.status), words = li.querySelector('.words')!, row = document.createElement('div'), wrong = document.createElement('p'), means = MEANING[line.status];
    if (means) { const p = document.createElement('p'); p.className = 'about'; p.textContent = means; li.insertBefore(p, li.querySelector('.to-picture')); }
    li.querySelector('.about')!.after(countOf(line)); words.id = `mine-${line.id}`; row.className = 'row'; wrong.className = 'wrong'; wrong.setAttribute('role', 'alert'); const { button: propose, answer } = proposal(line.text, words.id);
    const first = button('지우기', () => {
      const sure = document.createElement('p'), stay = button('그만두기', () => { wrong.textContent = ''; row.replaceChildren(propose, first); first.focus(); }); sure.id = `sure-${line.id}`; sure.textContent = '정말 지울까요? 되돌릴 수 없어요.';
      const yes = button('네, 지울게요', async () => {
        if (li.ariaBusy === 'true') return; li.ariaBusy = 'true'; wrong.textContent = '';
        try { await takeBack(line.id); void forgetPhotos(line.id); this.lines = this.lines.filter(l => l.id !== line.id); this.gone(line); this.draw(); this.say('지웠어요. 이제 아무에게도 보이지 않아요.'); el('mine-title').focus(); }
        catch (e) { if (!(e instanceof Refused)) throw e; wrong.textContent = e.message; } finally { li.ariaBusy = 'false'; }
      });
      // the question is heard with the button that does no harm, and a second press on the same key does not answer it
      yes.className = 'yes'; stay.setAttribute('aria-describedby', sure.id); yes.setAttribute('aria-describedby', words.id); row.replaceChildren(sure, yes, stay); stay.focus();
    });
    first.setAttribute('aria-describedby', words.id); row.append(propose, first); li.append(row, answer, wrong); return li;
  }
}

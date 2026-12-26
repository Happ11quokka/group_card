// What one can do with somebody else's line in a list: say 나도요, take that back, or report it. One's own line only says how many there are.
import { REASONS, type PublicLine } from '../shared/api';
import { metoo, own, Refused, report, saidMetoo } from '../shared/client';
import { agreed, reported, WHY } from '../shared/words';

function button(text: string, press: () => void) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = press; return b; }

/** How many said 나도요, for a card whose reader cannot say it. */
export function countOf(line: PublicLine): HTMLElement | '' { if (!line.metoo) return ''; const p = document.createElement('p'); p.className = 'about'; p.textContent = agreed(line.metoo); return p; }

/** Goes to the end of a card. `gone`: nobody can read the line any more. */
export function agree(li: HTMLLIElement, line: PublicLine, gone: () => void) {
  if (own().some(o => o.id === line.id)) { li.append(countOf(line)); return; }
  const words = li.querySelector('.words')!, row = document.createElement('div'), said = document.createElement('p'); words.id = `line-${line.id}`; row.className = 'row'; said.className = 'wrong'; said.setAttribute('role', 'alert');
  /** One thing at a time; whatever goes wrong is said on the card, and a line that is gone gives way to a word about that. */
  const run = async (work: () => Promise<void>) => {
    if (li.ariaBusy === 'true') return; li.ariaBusy = 'true'; said.textContent = ''; if (!said.isConnected) li.append(said);         // there before its words, or screen readers may miss them
    try { await work(); } catch (e) { if (!(e instanceof Refused)) throw e; if (e.failure.error === 'missing') leave(e.message); else said.textContent = e.message; } finally { li.ariaBusy = 'false'; }
  };
  const leave = (text: string) => { const p = document.createElement('p'); p.textContent = text; delete li.dataset.id; li.replaceChildren(p); li.tabIndex = -1; li.focus(); gone(); };

  const too = button('', () => void run(async () => { line.metoo = await metoo(line.id, !saidMetoo(line.id)); show(); })), bad = button('신고', () => ask()), stay = button('그만두기', () => { said.textContent = ''; rest(); bad.focus(); }); bad.className = stay.className = 'report';
  const show = () => { too.textContent = `나도요${line.metoo ? ` ${line.metoo.toLocaleString('ko')}` : ''}`; too.ariaPressed = String(saidMetoo(line.id)); };
  for (const b of [too, bad]) b.setAttribute('aria-describedby', words.id);
  const rest = () => row.replaceChildren(too, bad);
  const ask = () => {
    const why = document.createElement('p'); why.textContent = WHY; why.tabIndex = -1; said.textContent = '';
    row.replaceChildren(why, ...REASONS.map(reason => button(reason, () => void run(async () => {
      const done = await report(line.id, reason); if (done.hidden) return leave(reported(done)); rest(); said.textContent = reported(done); bad.focus();
    }))), stay); why.focus();
  };
  show(); rest(); li.append(row);
}

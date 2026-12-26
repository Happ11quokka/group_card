// The easy page: write one line, see what became of it, and read what everybody can read. No 3D here.
import { CLOSED, type OwnLine } from '../shared/api';
import { getState, keepUnsent, remembers, unanswered } from '../shared/client';
import { proposal, proposalNotes, whatItDoes } from '../propose';
import { All } from './all';
import { wayToPicture } from './card';
import { Form } from './form';
import { Mine } from './mine';

const el = (id: string) => document.getElementById(id)!;
/** the line that the page says it has put up */
let up: OwnLine | undefined;
function show(line: OwnLine | undefined) { up = line; el('done').hidden = !line; el('write').hidden = !!line; el('done-words').textContent = line?.text ?? ''; el('see').replaceChildren(line && wayToPicture(line, '그림에서 내 한 줄 보기') || ''); showProposal(line); }
function showProposal(line: OwnLine | undefined) { const { button, answer } = proposal(line?.text ?? '', 'done-words'); el('done-propose').replaceChildren(...line ? proposalNotes(whatItDoes(), button, answer) : []); }

const state = getState().catch(() => undefined);                                // without an answer the page goes on; the server says no by itself
const form = new Form((line, kept) => {
  const lost = unanswered(); show(line); mine.add(line); el('done-kept').textContent = kept ? '' : '이 브라우저는 저장을 막아 두었어요. 이 페이지를 닫으면 나중에 이 글을 지울 수 없어요.';
  el('done').focus({ preventScroll: true }); el('done').scrollIntoView({ block: 'nearest' }); if (lost) void mine.look();
});
const all = new All(state), mine = new Mine(line => {
  all.drop(line.id); if (line.id === up?.id) { form.clear(); show(undefined); void state.then(close); }
}, line => {
  if (!form.holds(line)) return false;
  // the words in the box are up already: said here too
  const here = el('write').contains(document.activeElement); keepUnsent({ text: '' }); show(line); if (here) el('done').focus({ preventScroll: true }); return true;
});
el('again').onclick = () => { form.clear(); show(undefined); form.focus(); };

function close(now: Awaited<typeof state>) { if (now?.closed) { el('closed').textContent = CLOSED[now.closed]; form.close(); } }
el('unkept').hidden = remembers(); void state.then(close); void mine.look();

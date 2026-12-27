// The easy page: write one line, see what became of it, and read what everybody can read. No 3D here.
import { CLOSED, type OwnLine, type Status } from '../shared/api';
import { getState, keepUnsent, remembers, unanswered, unsent } from '../shared/client';
import { proposal, proposalNotes, whatItDoes } from '../propose';
import { All } from './all';
import { wayToPicture } from './card';
import { Form } from './form';
import { Mine } from './mine';

const el = (id: string) => document.getElementById(id)!;
/** the line that the page says it has put up */
let up: OwnLine | undefined;
/** since when it says so, and where 붙이기 was pressed */
let since = -Infinity, press: MouseEvent | undefined;
// It takes the place of the form, so the second half of a slow double tap on 붙이기 would press whatever has come to lie there. The keyboard (`detail` 0) has no such place.
el('go').addEventListener('click', e => { press = e; });
el('done').addEventListener('click', e => { if (press && e.detail && e.timeStamp - since < 700 && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) < 40) { e.preventDefault(); e.stopPropagation(); } }, true);
/** what follows from the state the line is in: whoever comes back after a lost answer may find it decided already */
const NEXT: Record<Status, string> = { waiting: '지금은 확인 중이에요. 확인하고 나면 모두에게 보여요.', shown: '이제 모두에게 보여요.', hidden: '지금은 가려져 있어요. 나에게만 보여요.' };
function show(line: OwnLine | undefined) { up = line; if (line) { el('done-next').textContent = NEXT[line.status]; since = performance.now(); } el('done').hidden = !line; el('write').hidden = !!line; el('done-words').textContent = line?.text ?? ''; el('see').replaceChildren(line && wayToPicture(line, '그림에서 내 한 줄 보기') || ''); showProposal(line); }
function showProposal(line: OwnLine | undefined) { const { button, answer } = proposal(line?.text ?? '', 'done-words'); el('done-propose').replaceChildren(...line ? proposalNotes(whatItDoes(), button, answer) : []); }

const state = getState().catch(() => undefined);                                // without an answer the page goes on; the server says no by itself
const form = new Form((line, kept) => {
  const lost = unanswered(); show(line); mine.add(line); all.add(line); el('done-kept').textContent = kept ? '' : '이 브라우저는 저장을 막아 두었어요. 이 페이지를 닫으면 나중에 이 글을 지울 수 없어요.';
  el('done').focus({ preventScroll: true }); el('done').scrollIntoView({ block: 'nearest' }); if (lost) void mine.look();
});
const all = new All(state), mine = new Mine(line => {
  all.drop(line.id); if (line.id === up?.id) { next(); void state.then(close); }
}, line => {
  if (!form.holds(line)) return false;
  // the words in the box are up already: said here too
  const here = el('write').contains(document.activeElement); keepUnsent({ text: '' }); show(line); all.add(line); if (here) el('done').focus({ preventScroll: true }); return true;
}, (lines, gone) => {
  // what is said here about lines has to be true of them now: one may have been decided about, or taken back in another window
  for (const id of gone) all.drop(id); if (!up) return; const now = lines.find(l => l.id === up!.id); if (now) { if (now.status !== up.status) show(now); return; }
  const here = el('done').contains(document.activeElement); next(); void state.then(close); if (here) form.focus();
});
/** Back to the paper: an empty one, unless something newer has been begun elsewhere meanwhile. */
function next() { if (remembers() && unsent().text) form.again(); else form.clear(); show(undefined); }
el('again').onclick = () => { next(); form.focus(); };

function close(now: Awaited<typeof state>) { if (now?.closed) { el('closed').textContent = CLOSED[now.closed]; form.close(); el('again').hidden = true; } }
el('unkept').hidden = remembers(); void state.then(close); void mine.look().then(() => { if (location.hash === '#mine') mine.arrive(); });
// The browser may show this page again just as it was left. What was written or put up at the desk of the wall meanwhile counts more than what stands here.
addEventListener('pageshow', e => {
  if (!e.persisted) return; if (up && remembers() && unsent().text) { next(); void state.then(close); } else form.again(); void mine.look();
});

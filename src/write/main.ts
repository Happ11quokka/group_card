// The easy page: write one line, see what became of it, and read what everybody can read. No 3D here.
import { CLOSED, type OwnLine, type PublicLine } from '../shared/api';
import { getLines, getOwn, getState, own, Refused } from '../shared/client';
import { card } from './card';
import { Form } from './form';
import { List } from './list';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** so many of this browser's own lines are shown here */
const MINE = 5;

// what this browser has written, with its state: nobody else sees it before it is approved
const mine = el('mine-lines');
const addMine = (line: OwnLine, first: boolean) => {
  mine.querySelector(`[data-id="${line.id}"]`)?.remove(); const c = card(line, line.status); if (first) mine.prepend(c); else mine.append(c); el('mine').hidden = false;
};
async function showMine() {
  const last = own().sort((a, b) => b.at - a.at).slice(0, MINE), all = await Promise.all(last.map(o => getOwn(o).catch((e: unknown) => { if (e instanceof Refused) return undefined; throw e; })));
  for (const line of all) if (line && !mine.querySelector(`[data-id="${line.id}"]`)) addMine(line, false);
}

const form = new Form(line => {
  addMine(line, true); el('done-words').textContent = line.text; el('write').hidden = true; const done = el('done'); done.hidden = false; done.focus({ preventScroll: true }); done.scrollIntoView({ block: 'nearest' });
});
el('again').onclick = () => { el('done').hidden = true; el('write').hidden = false; form.clear(); };

const note = el('lines-note'), retry = el<HTMLButtonElement>('lines-retry');
const list = new List<PublicLine>(el('lines'), el<HTMLButtonElement>('lines-more'), async before => {
  const page = await getLines({ before }); retry.hidden = true;
  note.textContent = page.total ? `지금 모두가 읽을 수 있는 글은 ${page.total.toLocaleString('ko')}개예요. 새로 쓴 글이 먼저 나와요.` : '아직 모두에게 보이는 글이 없어요. 첫 한 줄을 남겨 주세요.'; return page;
}, line => card(line), e => { note.textContent = e instanceof Refused ? e.message : '글을 불러오지 못했어요.'; retry.hidden = false; });
retry.onclick = () => void list.begin();

/** Said before anybody has written for nothing. Without an answer the server says it when the line is sent. */
async function showClosed() { const { closed } = await getState().catch(e => { if (e instanceof Refused) return { closed: undefined }; throw e; }); if (closed) el('closed').textContent = CLOSED[closed]; }

void showClosed(); void showMine(); void list.begin();

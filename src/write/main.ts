// The easy page: write one line, see what became of it, and read what everybody can read. No 3D here.
import type { OwnLine, PublicLine, Status } from '../shared/api';
import { getLines, getOwn, own, Refused } from '../shared/client';
import { card, wayToPicture } from './card';
import { Form } from './form';
import { List } from './list';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** so many of this browser's own lines are shown here */
const MINE = 5;

/** A card that leads to the place of its line on the wall. */
const placed = (line: PublicLine, status?: Status) => { const li = card(line, status), way = wayToPicture(line); if (way) { way.setAttribute('aria-label', `그림에서 보기: ${line.text}`); li.append(way); } return li; };

// what this browser has written, with its state: nobody else sees it before it is approved
const mine = el('mine-lines');
const addMine = (line: OwnLine, first: boolean) => {
  mine.querySelector(`[data-id="${line.id}"]`)?.remove(); const c = placed(line, line.status); if (first) mine.prepend(c); else mine.append(c); el('mine').hidden = false;
};
async function showMine() {
  const last = own().sort((a, b) => b.at - a.at).slice(0, MINE), all = await Promise.all(last.map(o => getOwn(o).catch((e: unknown) => { if (e instanceof Refused) return undefined; throw e; })));
  for (const line of all) if (line && !mine.querySelector(`[data-id="${line.id}"]`)) addMine(line, false);
}

const form = new Form(line => {
  addMine(line, true); el('done-words').textContent = line.text; el('see').replaceChildren(wayToPicture(line, '그림에서 내 한 줄 보기') ?? ''); el('write').hidden = true; const done = el('done'); done.hidden = false; done.focus({ preventScroll: true }); done.scrollIntoView({ block: 'nearest' });
});
el('again').onclick = () => { el('done').hidden = true; el('write').hidden = false; form.clear(); };

const note = el('lines-note'), retry = el<HTMLButtonElement>('lines-retry');
const list = new List<PublicLine>(el('lines'), el<HTMLButtonElement>('lines-more'), async before => {
  const page = await getLines({ before }); retry.hidden = true;
  note.textContent = page.total ? `지금 모두가 읽을 수 있는 글은 ${page.total.toLocaleString('ko')}개예요. 새로 쓴 글이 먼저 나와요.` : '아직 모두에게 보이는 글이 없어요. 첫 한 줄을 남겨 주세요.'; return page;
}, line => placed(line), e => { note.textContent = e instanceof Refused ? e.message : '글을 불러오지 못했어요.'; retry.hidden = false; });
retry.onclick = () => void list.begin();

void showMine(); void list.begin();

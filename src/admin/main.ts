// For the admin, mostly on a phone: every new line with two big buttons. A line stays where it is after a decision, so that the other
// button takes a wrong tap back.
import type { AdminLine, Status } from '../shared/api';
import { decide, getReview, Refused, signIn, signOut } from '../shared/client';
import { card, STATUS } from '../write/card';
import { List } from '../write/list';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const wrong = el('wrong'), say = el('say'), login = el<HTMLFormElement>('login'), password = el<HTMLInputElement>('password'), desk = el('desk'), tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-list]')];
const NOTHING: Record<Status, string> = { waiting: '확인할 글이 없어요.', shown: '보이는 글이 없어요.', hidden: '가린 글이 없어요.' };
let now: Status = 'waiting', waiting = 0;

function failed(e: unknown) {
  if (!(e instanceof Refused)) throw e;
  if (e.failure.error === 'not-allowed') signedOut();
  wrong.textContent = e.message;
}
function signedOut() { desk.hidden = true; login.hidden = false; el('lines').replaceChildren(); password.focus(); }

const count = (n: number) => { waiting = n; el('waiting').textContent = n ? ` ${n.toLocaleString('ko')}` : ''; };

function item(line: AdminLine): HTMLElement {
  const li = card(line, line.status), words = li.querySelector('.words')!, row = document.createElement('div'); words.id = `words-${line.id}`; row.className = 'decide';
  let status = line.status;
  const buttons = (['shown', 'hidden'] as const).map(to => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.to = to; b.textContent = to === 'shown' ? '승인' : '숨기기'; b.ariaPressed = String(status === to); b.setAttribute('aria-describedby', words.id);
    b.onclick = async () => {
      if (status === to || li.ariaBusy === 'true') return;
      li.ariaBusy = 'true'; wrong.textContent = '';
      try {
        const there = await decide(line.id, to); if (status === 'waiting') count(Math.max(0, waiting - 1)); status = there.status;
        for (const x of buttons) x.ariaPressed = String(x.dataset.to === status);
        const s = li.querySelector<HTMLElement>('.status')!; s.textContent = STATUS[status]; s.dataset.status = status; say.textContent = to === 'shown' ? '승인했어요. 이제 모두에게 보여요.' : '숨겼어요. 다른 사람에게는 보이지 않아요.';
      } catch (e) { failed(e); if (e instanceof Refused && e.status === 404) li.remove(); } finally { li.ariaBusy = 'false'; }
    };
    return b;
  });
  row.append(...buttons); li.append(row); return li;
}

const list = new List<AdminLine>(el('lines'), el<HTMLButtonElement>('more'), async before => {
  const page = await getReview(now, before); count(page.waiting); login.hidden = true; desk.hidden = false; wrong.textContent = ''; if (!before) el('nothing').textContent = page.lines.length ? '' : NOTHING[now]; return page;
}, item, failed);

function show(status: Status) { now = status; for (const t of tabs) t.ariaPressed = String(t.dataset.list === status); return list.begin(); }
for (const t of tabs) t.onclick = () => void show(t.dataset.list as Status);
el('look').onclick = async () => { if (await list.begin()) say.textContent = `새로 봤어요. 확인할 글은 ${waiting}개예요.`; };

login.onsubmit = async e => {
  e.preventDefault(); wrong.textContent = '';
  try { await signIn(password.value); password.value = ''; if (await show('waiting')) el('title').focus(); } catch (e) { failed(e); password.select(); }
};
el('leave').onclick = async () => { try { await signOut(); signedOut(); } catch (e) { failed(e); } };

void show('waiting');

// For the admin, mostly on a phone: every new line with two big buttons. A line stays where it is after a decision, so that the other
// button takes a wrong tap back.
import type { AdminLine, AdminState, Status } from '../shared/api';
import { decide, getReview, getWriting, Refused, setWriting, signIn, signOut } from '../shared/client';
import { lastDay, spoken } from '../shared/season';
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

// the switch for everybody's writing, and its last day
const taking = el('taking'), turn = el<HTMLButtonElement>('switch'), season = el<HTMLFormElement>('season'), day = el<HTMLInputElement>('day'), choosing = season.closest('details')!;
let writing: AdminState | undefined;
function tell(now: AdminState) {
  const until = spoken(lastDay(now.until)); writing = now; el('writing').hidden = false; if (!choosing.open) day.value = lastDay(now.until);           // not into the hand of whoever is choosing
  const words = now.closed === 'after' ? `${until}에 기간이 끝나서 글을 받지 않아요.${now.paused ? ' 글 받기도 멈춰 두었어요.' : ''}` : now.closed === 'before' ? `아직 글을 받기 전이에요.${now.paused ? ' 글 받기도 멈춰 두었어요.' : ''}` : now.why ?? (now.paused ? '글 받기를 멈췄어요. 읽기는 계속 돼요.' : `지금 글을 받고 있어요. ${until}까지 받아요.`);
  if (taking.textContent !== words) taking.textContent = words;
  taking.dataset.open = String(now.open); turn.textContent = now.paused || now.why ? '글 받기 다시 켜기' : '글 받기 멈추기';
}
async function change(to: Parameters<typeof setWriting>[0]) {
  if (turn.ariaBusy === 'true') return; turn.ariaBusy = 'true'; wrong.textContent = '';
  try { tell(await setWriting(to)); return true; } catch (e) { failed(e); return false; } finally { turn.ariaBusy = 'false'; }
}
const look = () => getWriting().then(tell).catch(failed);
turn.onclick = () => { if (writing) void change({ on: writing.paused || !!writing.why }); };
season.onsubmit = async e => { e.preventDefault(); if (await change({ lastDay: day.value })) { choosing.open = false; choosing.querySelector('summary')!.focus(); } };
choosing.addEventListener('toggle', () => { if (!choosing.open && writing) day.value = lastDay(writing.until); });

function show(status: Status) { now = status; for (const t of tabs) t.ariaPressed = String(t.dataset.list === status); return list.begin(); }
for (const t of tabs) t.onclick = () => void show(t.dataset.list as Status);
el('look').onclick = async () => { const [came] = await Promise.all([list.begin(), look()]); if (came) say.textContent = `새로 봤어요. 확인할 글은 ${waiting}개예요.`; };

login.onsubmit = async e => {
  e.preventDefault(); wrong.textContent = '';
  try { await signIn(password.value); password.value = ''; if (await show('waiting')) { void look(); el('title').focus(); } } catch (e) { failed(e); password.select(); }
};
el('leave').onclick = async () => { try { await signOut(); signedOut(); } catch (e) { failed(e); } };

void show('waiting').then(came => { if (came) void look(); });

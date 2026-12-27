// For the admin, mostly on a phone: every line with two big buttons. New ones wait here only when the server is told so (REVIEW_FIRST). A line stays where it is after a decision, so that the other
// button takes a wrong tap back.
import type { AdminLine, AdminState, Pile } from '../shared/api';
import { decide, getReview, getWriting, hideAlike, Refused, setWriting, signIn, signOut } from '../shared/client';
import { lastDay, spoken } from '../shared/season';
import { card, STATUS } from '../write/card';
import { List } from '../write/list';
import { looks } from './paper';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const wrong = el('wrong'), say = el('say'), login = el<HTMLFormElement>('login'), password = el<HTMLInputElement>('password'), desk = el('desk'), tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-list]')];
const NOTHING: Record<Pile, string> = { waiting: '확인할 글이 없어요.', reported: '신고된 글이 없어요.', shown: '보이는 글이 없어요.', hidden: '가린 글이 없어요.' };
/** `now`: the pile that is asked for; `there`: the one whose lines stand in the list */
let now: Pile = 'waiting', there: Pile | undefined, waiting = 0, reported = 0, reviewFirst = false;
/** whoever comes in sees what was reported, if there is anything, and else what is new */
let first = true;

/** What went wrong is said at `at`, right where the finger is. Only whoever has to sign in again is told at the top, where the password goes. */
function failed(e: unknown, at = wrong) {
  if (!(e instanceof Refused)) throw e;
  if (e.failure.error === 'not-allowed') { signedOut(); at = wrong; }
  at.hidden = false; at.textContent = e.message; at.scrollIntoView({ block: 'nearest' });
}
/** The list could not be fetched from its beginning: the way to try again stands below the reason. */
function noList(e: unknown, at?: HTMLElement) {
  if (at) return failed(e, at);
  if (now !== there) { empty(); el('nothing').textContent = ''; }
  if (desk.hidden) { failed(e); el('retry').hidden = !login.hidden || e instanceof Refused && e.failure.error === 'closed'; return; }
  failed(e, el('lines-wrong')); el('trouble').hidden = false;
}
function empty() { there = undefined; el('lines').replaceChildren(); el('more').hidden = true; }
function signedOut() { desk.hidden = true; login.hidden = false; el('retry').hidden = true; empty(); password.focus(); }

const some = (n: number) => n ? ` ${n.toLocaleString('ko')}` : '';
const count = (w: number, r: number) => { waiting = w; reported = r; el('waiting').textContent = some(w); el('reported').textContent = some(r); };

/** Why somebody reported it, the most frequent reason first, and what comes of the two buttons. */
function why({ reported, reports }: AdminLine) {
  const p = document.createElement('p'), all = [...new Set(reports.map(r => r.reason))].map(reason => ({ reason, n: reports.filter(r => r.reason === reason).length })).sort((a, b) => b.n - a.n);
  p.className = 'why'; p.textContent = `신고 ${reports.length.toLocaleString('ko')}번: ${all.map(({ reason, n }) => n > 1 ? `${reason} ${n.toLocaleString('ko')}번` : reason).join(', ')}.${reported ? ' 지금은 가려져 있어요. 승인하면 다시 보이고, 또 신고돼도 가려지지 않아요.' : ''}`; return p;
}

function button(text: string, press: () => void) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = press; return b; }

function item(line: AdminLine): HTMLElement {
  const li = card(line, line.status), words = li.querySelector('.words')!, row = document.createElement('div'), said = document.createElement('p'); words.id = `words-${line.id}`; row.className = 'decide'; said.className = 'wrong'; said.setAttribute('role', 'alert');
  if (line.front && line.front !== 'shown') { const p = document.createElement('p'); p.className = 'about'; p.textContent = line.front === 'hidden' ? '앞글은 지금 가려져 있어요.' : '앞글은 아직 확인 중이에요.'; li.querySelector('.front')!.after(p); }
  li.append(looks(line)); let told = why(line); if (line.reports.length) li.append(told);
  /** One thing at a time, and the button that was pressed says so; whatever goes wrong is said on the card. */
  const run = async (b: HTMLButtonElement, work: () => Promise<void>) => {
    if (li.ariaBusy === 'true') return; const { textContent: name } = b; li.ariaBusy = 'true'; b.textContent = '보내는 중'; said.textContent = ''; if (!said.isConnected) li.append(said);
    try { await work(); } catch (e) {
      if (e instanceof Refused && e.status === 404) { const p = document.createElement('p'); p.textContent = e.message; li.replaceChildren(p); li.tabIndex = -1; li.focus(); } else failed(e, said);
    } finally { li.ariaBusy = 'false'; b.textContent = name; }
  };
  let { status, reported: open } = line;             // open: nothing has been decided about the report, so neither button is pressed
  const buttons = (['shown', 'hidden'] as const).map(to => {
    const b = button(to === 'shown' ? '승인' : '숨기기', () => { if (open || status !== to) void run(b, async () => {
      const done = await decide(line.id, to); count(Math.max(0, waiting - Number(status === 'waiting')), Math.max(0, reported - Number(open))); status = done.status; open = false; const now = why(done); told.replaceWith(now); told = now;
      for (const x of buttons) x.ariaPressed = String(x.dataset.to === status);
      const s = li.querySelector<HTMLElement>('.status')!; s.textContent = STATUS[status]; s.dataset.status = status; say.textContent = to === 'shown' ? '승인했어요. 이제 모두에게 보여요.' : '숨겼어요. 다른 사람에게는 보이지 않아요.';
    }); });
    b.dataset.to = to; b.ariaPressed = String(!open && status === to); b.setAttribute('aria-describedby', words.id); return b;
  });
  row.append(...buttons); li.append(row); if (line.alike > Number(status === 'waiting' || !reviewFirst && status === 'shown')) li.append(together(line, run)); return li;
}

/** Somebody has sent many: all from that device go with one press, after one question; with `reviewFirst` only those that still wait. */
function together({ id, alike }: AdminLine, run: (b: HTMLButtonElement, work: () => Promise<void>) => Promise<void>) {
  const box = document.createElement('div'), n = alike.toLocaleString('ko'), from = `이 글과 같은 기기에서 온 ${reviewFirst ? '확인할 ' : ''}글 ${n}개`; box.className = 'row alike';
  const first = button(`${from} 모두 숨기기`, () => {
    const sure = document.createElement('p'), stay = button('그만두기', () => { box.replaceChildren(first); first.focus(); }), yes = button('네, 모두 숨길게요', () => void run(yes, async () => {
      const gone = `한 기기에서 온 글 ${(await hideAlike(id)).toLocaleString('ko')}개를 숨겼어요.`; await list.begin(); tabs.find(t => t.dataset.list === now)!.focus(); el('nothing').textContent = `${gone} ${el('nothing').textContent}`;
    }));
    // the question is heard with the button that does no harm, and a second press on the same key does not answer it
    sure.id = `sure-${id}`; sure.textContent = `${from}를 모두 숨길까요? ‘가린 글’에서 하나씩 다시 승인할 수 있어요.`; yes.className = 'yes'; stay.setAttribute('aria-describedby', sure.id); box.replaceChildren(sure, yes, stay); stay.focus();
  });
  box.append(first); return box;
}

const list = new List<AdminLine>(el('lines'), el<HTMLButtonElement>('more'), async before => {
  let of = now, page = await getReview(of, before); if (first && page.reported && of === now) page = await getReview(of = mark('reported'));
  reviewFirst = page.reviewFirst; el('waiting').parentElement!.hidden = !reviewFirst && !page.waiting;
  // nothing waits: what is new is among what everybody sees
  if (!before && !reviewFirst && of === now && of === 'waiting' && !page.waiting) page = await getReview(of = mark('shown'));
  first = false; login.hidden = true; desk.hidden = false; el('retry').hidden = true;
  if (of !== now) return page;                                       // another pile has been asked for meanwhile, and what is said is about that one
  there = of; count(page.waiting, page.reported); wrong.textContent = ''; el('trouble').hidden = true; el('lines-wrong').textContent = ''; if (!before) el('nothing').textContent = page.lines.length ? '' : NOTHING[of]; return page;
}, item, noList);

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

function mark(pile: Pile) { now = pile; for (const t of tabs) t.ariaPressed = String(t.dataset.list === pile); return pile; }
/** Lines of another pile do not stay below the name of this one while it is on its way. */
function show(pile: Pile) { mark(pile); if (there !== pile) { empty(); el('trouble').hidden = true; el('nothing').textContent = '글을 불러오고 있어요.'; } return list.begin(); }
for (const t of tabs) t.onclick = () => void show(t.dataset.list as Pile);
el('look').onclick = async () => { const [came] = await Promise.all([list.begin(), look()]); if (came) say.textContent = `새로 봤어요.${reviewFirst || waiting ? ` 확인할 글은 ${waiting}개예요.` : ''}${reported ? ` 신고된 글이 ${reported}개 있어요.` : ''}`; };

login.onsubmit = async e => {
  e.preventDefault(); wrong.textContent = '';
  try { await signIn(password.value); password.value = ''; first = true; if (await show('waiting')) { void look(); el('title').focus(); } } catch (e) { failed(e); password.select(); }
};
el('leave').onclick = async () => { const at = el('leave-wrong'); at.textContent = ''; try { await signOut(); signedOut(); } catch (e) { failed(e, at); } };

const begin = async () => { if (await show(now)) void look(); };
el('retry').onclick = el('lines-retry').onclick = () => void begin(); addEventListener('online', () => { if (!el('retry').hidden || !desk.hidden && !el('trouble').hidden) void begin(); });
void begin();

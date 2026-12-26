// One line in a list, for the pages without 3D. What people wrote only ever goes in as text, never as HTML.
import type { PublicLine, Status } from '../shared/api';

/** What a state is called, everywhere. */
export const STATUS: Record<Status, string> = { waiting: '확인 중', shown: '모두에게 보여요', hidden: '가려졌어요' };

const day = new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' });

function part<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text: string) { const e = document.createElement(tag); e.className = name; e.textContent = text; return e; }

/** Leads to the paper this line is written on. undefined: it has no place, because it is hidden. */
export function wayToPicture(line: PublicLine, words = '그림에서 보기'): HTMLAnchorElement | undefined {
  if (!line.screen) return undefined;
  const a = document.createElement('a'); a.className = 'to-picture'; a.href = `/wall/?screen=${line.screen}#${line.id}`; a.textContent = words; a.setAttribute('aria-label', `${words}: ${line.text}`); return a;
}
/** A card with that link. */
export function placed(line: PublicLine, status?: Status): HTMLLIElement { const li = card(line, status), way = wayToPicture(line); if (way) li.append(way); return li; }

/** `status`: for the writer and the admin; what is behind the words and the day, such as buttons, is appended by the caller. */
export function card(line: PublicLine, status?: Status): HTMLLIElement {
  const li = document.createElement('li'), about = part('p', 'about', ''), when = part('time', 'day', day.format(line.at)); li.className = 'card'; li.dataset.id = line.id; when.dateTime = new Date(line.at).toISOString();
  if (status) { const s = part('span', 'status', STATUS[status]); s.dataset.status = status; about.append(s, ' '); }
  if (line.mind) about.append(part('span', 'mind', line.mind), ' ');
  about.append(when); li.append(part('p', 'words', line.text), about); if (line.replyText) li.prepend(part('p', 'front', `‘${line.replyText}’에 이어 쓴 글이에요.`)); return li;
}

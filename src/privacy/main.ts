// What only the server knows: how to reach the maker, where the lines are kept, and the last day for writing.
import { getState, Refused } from '../shared/client';
import { lastDay, spoken } from '../shared/season';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const contact = el<HTMLAnchorElement>('contact'), none = el('no-contact'), place = el('stored-in');

try {
  const { contact: mail, storedIn, until, closed } = await getState(), last = spoken(lastDay(until));
  el('until').textContent = closed === 'after' ? `글 받는 기간은 ${last}에 끝났어요. 지금은 읽기만 할 수 있어요.` : closed === 'paused' ? `지금은 글 받기를 잠시 멈췄어요. 다시 받으면 ${last}까지 받아요.` : `글은 ${last}까지 받아요. 그 뒤에는 읽기만 할 수 있어요.`;
  place.textContent = storedIn ?? '아직 정하지 않았어요. 정하기 전에는 글을 받지 않아요.';
  if (mail) { contact.href = `mailto:${mail}`; contact.textContent = mail; contact.hidden = false; none.hidden = true; } else none.textContent = '메일 주소를 아직 정하지 않았어요. 정하기 전에는 글을 받지 않아요.';
} catch (e) {
  if (!(e instanceof Refused)) throw e;
  place.textContent = none.textContent = '지금 불러오지 못했어요. 잠시 뒤에 페이지를 새로 열어 주세요.';
}

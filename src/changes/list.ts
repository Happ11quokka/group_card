// The examples of what has changed, as words: the same ones on their own page and in the study of the village.
import { CHANGES, CHECKED } from '../data/changes';
import { outside } from '../propose';

const long = new Intl.DateTimeFormat('ko', { dateStyle: 'long', timeZone: 'UTC' });
function part<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text = '') { const e = document.createElement(tag); e.className = name; e.textContent = text; return e; }
const day = (date: string) => { const t = part('time', '', long.format(new Date(date))); t.dateTime = date; return t; };

/** `level`: of the heading over each example */
export function changes(level: 'h2' | 'h3'): HTMLElement[] {
  const list = part('ul', 'changes');
  list.append(...CHANGES.map(({ title, now, how, source }, i) => {
    const li = part('li', 'change'), head = part(level, '', title), from = part('p', 'source', `출처: ${source.by} “${source.name}”, `), link = outside('원문 보기', source.url);
    head.id = `change-${i + 1}`; link.setAttribute('aria-describedby', head.id); from.append(day(source.date)); li.append(head, part('p', '', now), part('p', '', how), from, link); return li;
  }));
  const checked = part('p', 'checked'); checked.append('원문은 ', day(CHECKED), '에 열어 확인했어요.');
  return [part('p', 'elsewhere', '국민이 낸 의견으로 실제로 바뀐 일이에요. 모두 다른 제안 창구나 토론회에서 나온 의견이고, 이 페이지에서 이룬 일이 아니에요.'), list, checked];
}

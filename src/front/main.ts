// The first page. It is complete without any of this: here the number of lines is asked for, and what moves can be stopped.
import type { State } from '../shared/api';
import { getState } from '../shared/client';
import { Calm } from '../calm';
import { film } from './film';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, calm = new Calm();

/** below this many a bare number looks like a failure, so it says that it has just begun */
const FEW = 10;
function words({ lines, closed }: State): string {
  const n = lines.toLocaleString('ko');
  if (closed === 'after') return lines ? `한 줄 ${n}개가 모였어요` : '';
  if (!lines) return '첫 한 줄을 기다리고 있어요';
  return lines < FEW ? `이제 막 한 줄 ${n}개가 모였어요` : `지금까지 한 줄 ${n}개가 모였어요`;
}
// without an answer the place stays empty: the way to writing does not depend on it
void getState().then(state => { el('count').textContent = words(state); }, () => {});

const still = el<HTMLButtonElement>('still');
const show = () => { still.hidden = calm.given; still.setAttribute('aria-pressed', String(calm.on)); };
still.onclick = () => { calm.turn(!calm.on); show(); };
calm.onChange(show); show();

film(el('view'), el('world'), calm);

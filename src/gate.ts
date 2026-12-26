// The one place where a line can be stopped before it goes up. The composer asks here when the paper
// leaves the desk and once more right before the pin goes in. Add further checks to `CHECKS`.
import { formOf, letters, tidy, type Draft } from './line';
import { advise, inspect } from './safety';

export interface Refusal {
  /** what to mend; the composer brings the visitor back there */
  field: 'mind' | 'text' | 'photo';
  /** plain Korean: what is wrong and how to mend it */
  message: string;
  /** part of `draft.text` to point at, as string indexes */
  from?: number; to?: number;
  /** every place to mend, if there can be several; they are marked on the paper until they are gone */
  marks?: { from: number; to: number }[];
}
export type Check = (draft: Draft) => Refusal | undefined;

const CHECKS: Check[] = [
  d => d.form !== 'photo' || d.photo ? undefined : { field: 'photo', message: '붙일 사진을 먼저 골라 주세요.' },
  d => tidy(d.text) || d.form === 'photo' ? undefined : { field: 'text', message: '종이에 한 줄을 적어 주세요.' },
  d => {
    const found = inspect(d.text);
    return found.length ? { field: 'text', message: advise(d.text, found), from: found[0].from, to: found[0].to, marks: found } : undefined;
  },
  d => {
    const most = formOf(d.form).letters, all = letters(d.text), over = letters(tidy(d.text)).length - most;
    return over > 0 ? { field: 'text', message: `${over}자만 줄여 주세요. ${most}자까지 적을 수 있어요.`, from: all.slice(0, most).join('').length, to: d.text.length } : undefined;
  },
  // last: whoever has written something can say best what it is
  d => d.mind ? undefined : { field: 'mind', message: '불편, 제안, 바람 가운데 이 글에 맞는 도장을 하나 골라 주세요.' },
];

export function refuse(draft: Draft): Refusal | undefined {
  for (const check of CHECKS) { const no = check(draft); if (no) return no; }
  return undefined;
}

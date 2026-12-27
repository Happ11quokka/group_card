// The one place where a line can be stopped before it goes up. The composer asks here when the paper
// leaves the desk and once more right before the pin goes in. Add further checks to `CHECKS`;
// what concerns the words alone belongs into src/shared/check.ts, where the server asks too.
import { tidy, type Draft } from './line';
import { wrongWith } from './shared/check';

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

/** What concerns the words. All there is on the public wall, where nobody has to choose a mood. */
export const refuseWords: Check = d => {
  const no = d.form === 'photo' && !tidy(d.text) ? undefined : wrongWith(d.text, d.form); if (!no) return undefined;
  return { field: 'text', message: no.message, ...no.marks[0], marks: no.as === 'unsafe' ? no.marks : undefined };
};

const CHECKS: Check[] = [
  d => d.form !== 'photo' || d.photo ? undefined : { field: 'photo', message: '붙일 사진을 먼저 골라 주세요.' },
  refuseWords,
  // last: whoever has written something can say best what it is
  d => d.mind ? undefined : { field: 'mind', message: '불편, 제안, 바람 가운데 이 글에 맞는 도장을 하나 골라 주세요.' },
];

export function refuse(draft: Draft): Refusal | undefined {
  for (const check of CHECKS) { const no = check(draft); if (no) return no; }
  return undefined;
}

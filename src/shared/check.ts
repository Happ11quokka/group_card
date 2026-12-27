// What the words of a line have to be like before it goes up. The pages ask before they send, the server asks again before it keeps
// anything, and both get the same answer from here.
import { formOf, lengthOf, reach, tidy, type LineForm } from '../line';
import { advise, inspect } from '../safety';

export interface Wrong {
  as: 'empty' | 'unsafe' | 'long';
  /** plain Korean: what is wrong and how to mend it */
  message: string;
  /** every place to mend, as string indexes in `text` */
  marks: { from: number; to: number }[];
}

/** letters left on the paper; below 0 there are too many */
export const left = (text: string, form: LineForm) => formOf(form).letters - lengthOf(tidy(text));

export function wrongWith(text: string, form: LineForm): Wrong | undefined {
  if (!/[^\p{C}\p{M}\p{Z}]/u.test(tidy(text))) return { as: 'empty', message: '종이에 한 줄을 적어 주세요.', marks: [] };
  // before anything is searched: looking for swear words costs the more the longer the text is, and what is too long has to change anyway
  const over = -left(text, form), most = formOf(form).letters;
  if (over > 0) return { as: 'long', message: `${over}자만 줄여 주세요. ${most}자까지 적을 수 있어요.`, marks: [{ from: reach(text, most), to: text.length }] };
  const found = inspect(text); if (found.length) return { as: 'unsafe', message: advise(text, found), marks: found.map(({ from, to }) => ({ from, to })) };
  // hidden behind something that `tidy` takes out: where it stands in `text` is hard to say, so all of it is marked
  const plain = tidy(text), hidden = plain === text ? [] : inspect(plain); if (hidden.length) return { as: 'unsafe', message: advise(plain, hidden), marks: [{ from: 0, to: text.length }] };
  return undefined;
}

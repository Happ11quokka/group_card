// Looks through a text for contact data and swear words and says what and where. It knows nothing about
// papers or screens, keeps nothing and sends nothing: use it for anything a visitor writes.
import { abuses, remembering } from './abuse';
import { mails, phones, residents, type Span } from './contact';
import { faces, type Face } from './face';
import { fold, type Folded } from './fold';

export type Trouble = 'resident' | 'phone' | 'mail' | 'abuse';
/** `from`..`to` are string indexes into the text that was passed in. */
export interface Finding { kind: Trouble; from: number; to: number }

export function inspect(text: string): Finding[] {
  const drawn = faces(text), all = drawn.flatMap(({ inside: { from, to } }) => look(text.slice(from, to), []).map(x => ({ ...x, from: x.from + from, to: x.to + from }))); all.push(...look(text, drawn));
  // one mark per place: whatever overlaps is one finding, named after the more serious kind
  const found: Finding[] = [];
  for (const x of all.sort((a, b) => a.from - b.from)) {
    const last = found.at(-1);
    if (!last || x.from >= last.to) { found.push({ ...x }); continue; }
    last.to = Math.max(last.to, x.to); if (RANK.indexOf(x.kind) < RANK.indexOf(last.kind)) last.kind = x.kind;
  }
  return found;
}

const JAMO = /[ㄱ-ㅣ]/;
/** Everything there is to find, some of it more than once. A face stands beside a number or a word and hides neither: what is inside of it is looked at by itself. */
function look(text: string, drawn: Face[]): Finding[] {
  const put = (f: Folded, kind: Trouble, spans: Span[]): Finding[] => spans.map(s => ({ kind, from: f.from[s.from], to: f.to[s.to - 1] })), plain = fold(text), bare = drawn.length ? fold(text, { without: drawn }) : plain, readings = [bare, fold(text, { without: drawn, apart: true }), ...drawn.length ? [fold(text, { without: faces(text, 2) })] : []];
  const found = readings.filter((f, i) => readings.findIndex(o => o.text === f.text) === i).flatMap(f => [...put(f, 'resident', residents(f)), ...put(f, 'phone', phones(f))]), bad = remembering(), abuse = (f: Folded): Finding[] => abuses(f, bad).map(s => ({ kind: 'abuse', ...s }));
  found.push(...put(plain, 'mail', mails(plain)), ...abuse(drawn.length ? fold(text, { without: drawn, instead: ',' }) : plain)); if (!drawn.length) return found;
  // What was taken for a face may have been part of something after all. A number has to be complete then: 101-120٩ is no 101-1209. A swear word may not
  // go on in letters that belong to others, as in ㄱㅅ(๑•̀ㅂ•́)
  return [...found, ...put(plain, 'resident', residents(plain, true)), ...put(plain, 'phone', phones(plain, true)),
    ...abuse(plain).filter(x => drawn.some(d => x.from < d.to && x.to > d.from) && !JAMO.test(text[x.from - 1] ?? '') && !JAMO.test(text[x.to] ?? ''))];
}
const RANK: Trouble[] = ['resident', 'phone', 'mail', 'abuse'];

const ADVICE: Record<Trouble, string> = {
  resident: '주민등록번호처럼 보여요. 개인정보가 남지 않게 지워 주세요.',
  phone: '전화번호처럼 보여요. 개인정보가 남지 않게 지워 주세요.',
  mail: '이메일 주소처럼 보여요. 개인정보가 남지 않게 지워 주세요.',
  abuse: '욕으로 읽힐 수 있어요. 다른 말로 바꿔 주세요.',
};

/** What to tell the visitor, in plain words and with the place itself, so that it also makes sense when read aloud. */
export function advise(text: string, found: Finding[]): string {
  const kinds = [...new Set(found.map(x => x.kind))];
  return kinds.map(k => `${found.filter(x => x.kind === k).map(x => `‘${text.slice(x.from, x.to).trim()}’`).join(', ')} 부분이 ${ADVICE[k]}`).join('\n');
}

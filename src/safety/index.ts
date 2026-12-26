// Looks through a text for contact data and swear words and says what and where. It knows nothing about
// papers or screens, keeps nothing and sends nothing: use it for anything a visitor writes.
import { abuses } from './abuse';
import { mails, phones, residents, type Span } from './contact';
import { fold, type Folded } from './fold';

export type Trouble = 'resident' | 'phone' | 'mail' | 'abuse';
/** `from`..`to` are string indexes into the text that was passed in. */
export interface Finding { kind: Trouble; from: number; to: number }

export function inspect(text: string): Finding[] {
  // Numbers are read twice: with the digits of a face that touches them kept apart, and without, or half a number in another script would hide the other half
  const f = fold(text), g = fold(text, true), put = (f: Folded, kind: Trouble, spans: Span[]): Finding[] => spans.map(s => ({ kind, from: f.from[s.from], to: f.to[s.to - 1] }));
  const numbers = (g.text === f.text ? [f] : [f, g]).flatMap(f => [...put(f, 'resident', residents(f)), ...put(f, 'phone', phones(f))]);
  const all = [...numbers, ...put(f, 'mail', mails(f)), ...abuses(f).map(s => ({ kind: 'abuse' as const, ...s }))];
  // one mark per place: whatever overlaps is one finding, named after the more serious kind
  const found: Finding[] = [];
  for (const x of all.sort((a, b) => a.from - b.from)) {
    const last = found.at(-1);
    if (!last || x.from >= last.to) { found.push({ ...x }); continue; }
    last.to = Math.max(last.to, x.to); if (RANK.indexOf(x.kind) < RANK.indexOf(last.kind)) last.kind = x.kind;
  }
  return found;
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

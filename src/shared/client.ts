// The only way from the pages to the server, and what this browser remembers about its own public lines.
import { MINDS, tidy, type Mind } from '../line';
import { MOST_KEYS, type AdminLine, type AdminPage, type AdminState, type Alike, type Failure, type Metoo, type Mine, type NewLine, type OwnLine, type Page, type Pile, type Problem, type PublicLine, type Query, type Reason, type Reported, type ScreenLines, type State } from './api';

export class Refused extends Error {
  constructor(readonly failure: Failure, readonly status: number) { super(failure.message); }
}
const OFFLINE: Failure = { error: 'server', message: '서버와 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' };
/** somebody else answered: the host while the server starts again, or a login page of a public wifi */
const STRANGE: Failure = { error: 'server', message: '서버가 잠깐 쉬고 있어요. 잠시 뒤에 다시 눌러 주세요.' };

/** What our own server says when something is wrong. A host in front of it may answer with some other JSON, even with a 404. */
const OURS: Record<Problem, true> = { text: true, closed: true, 'too-many': true, missing: true, 'not-allowed': true, invalid: true, server: true };

export async function ask<T>(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  let answer: Response;
  try {
    answer = await fetch(`/api/${path}`, {
      method: init.method ?? 'GET', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch { throw new Refused(OFFLINE, 0); }
  if (answer.status === 204) return undefined as T;
  const body = await answer.json().catch(() => undefined);
  if (!answer.ok || body === undefined) throw new Refused(typeof body?.error === 'string' && typeof body.message === 'string' && body.error in OURS ? body : STRANGE, answer.status);
  return body as T;
}

// The names of the public pages. The demo has its own, see "저장 공간" in docs/phase2.md: neither ever reads or changes what belongs to the other.
const KEPT = 'saehae-public:lines', DEVICE = 'saehae-public:device', UNSENT = 'saehae-public:unsent';
/** One of this browser's lines: enough to find it again and to take it back. */
export interface Own { id: string; key: string; at: number }
/** A line that was sent and not answered yet. It may be on the server, so its key is kept until that is known. `what`: all of the line, to know it again. */
interface Sent { key: string; at: number; what: string }
interface Kept { own: Own[]; sent: Sent[]; metoo: string[] }
/** After so long a line that has not arrived never will: page, server and database have all given up on it. */
const LATE = 10 * 60_000;

const shelf = () => { try { return window.localStorage; } catch { return undefined; } };
/** what counts once the browser has refused to keep something */
let memory: Kept | undefined;
function read(): Kept {
  if (memory) return memory;
  try {
    const k = JSON.parse(shelf()?.getItem(KEPT) ?? 'null'), text = (o: unknown) => typeof o === 'string';
    return { own: Array.isArray(k?.own) ? k.own.filter((o: Own | null) => text(o?.id) && text(o?.key) && Number.isFinite(o?.at)) : [], sent: Array.isArray(k?.sent) ? k.sent.filter((s: Sent | null) => text(s?.key) && text(s?.what) && Number.isFinite(s?.at)) : [], metoo: Array.isArray(k?.metoo) ? k.metoo.filter(text) : [] };
  } catch { return { own: [], sent: [], metoo: [] }; }
}
/** false: only remembered until the page is closed */
function write(k: Kept): boolean {
  try { const s = shelf(); if (s) { s.setItem(KEPT, JSON.stringify(k)); memory = undefined; return true; } } catch { /* full, or not allowed */ }
  memory = k; return false;
}

/** Whether this browser remembers anything beyond the closing of the page. */
export function remembers(): boolean {
  try { const s = shelf(); if (!s) return false; s.setItem('saehae-public:try', '1'); s.removeItem('saehae-public:try'); return true; } catch { return false; }
}

/** What is being written and not sent yet. */
export interface Unsent { text: string; mind?: Mind }
export function unsent(): Unsent {
  try { const u = JSON.parse(shelf()?.getItem(UNSENT) ?? 'null'); return typeof u?.text === 'string' ? { text: u.text, mind: MINDS.find(m => m.key === u.mind)?.key } : { text: '' }; } catch { return { text: '' }; }
}
export function keepUnsent(u: Unsent) {
  try { if (u.text || u.mind) shelf()?.setItem(UNSENT, JSON.stringify(u)); else shelf()?.removeItem(UNSENT); } catch { /* it stays in the text box */ }
}

let device: string | undefined;
/** A random number of this browser. It says nothing about the person; the server keeps only a hash of it. */
function deviceId(): string {
  if (device) return device;
  try { device = shelf()?.getItem(DEVICE) ?? undefined; } catch { /* a new one, then */ }
  if (!device) { device = crypto.randomUUID(); try { shelf()?.setItem(DEVICE, device); } catch { /* for this visit only */ } }
  return device;
}
const me = () => ({ 'X-Device': deviceId() });

export const own = (): Own[] => read().own;
export const saidMetoo = (id: string) => read().metoo.includes(id);

export const getState = () => ask<State>('state');
export const getScreen = (screen: number) => ask<ScreenLines>(`screens/${screen}`);
export function getLines(query: Query = {}) {
  const p = new URLSearchParams(); for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') p.set(k, String(v));
  return ask<Page>(`lines?${p}`);
}
/** any line that everybody can read */
export const getLine = (id: string) => ask<PublicLine>(`lines/${id}`);
export const getOwn = (o: Own) => ask<OwnLine>(`lines/${o.id}`, { headers: { 'X-Line-Key': o.key } });

const remember = (k: Kept, line: OwnLine, key: string): Kept => ({ ...k, own: [...k.own.filter(o => o.id !== line.id), { id: line.id, key, at: line.at }], sent: k.sent.filter(s => s.key !== key) });

/**
 * Sends a line. Its key is kept before that, so that it is never lost, whatever happens on the way; and the same line sent again, also
 * after a reload, has the same key and stays one line. `kept` false: this browser cannot remember that the line is its own.
 */
export async function post(line: Omit<NewLine, 'key'>): Promise<{ line: OwnLine; kept: boolean }> {
  const what = JSON.stringify([tidy(line.text), line.mind ?? '', line.paper, line.form, line.stickers, line.replyTo ?? '']), before = read(), again = before.sent.find(s => s.what === what), key = again?.key ?? crypto.randomUUID();
  write({ ...before, sent: [...before.sent.filter(s => s.key !== key), { key, at: Date.now(), what }] });
  try {
    const there = await ask<OwnLine>('lines', { method: 'POST', body: { ...line, key }, headers: me() }); return { line: there, kept: write(remember(read(), there, key)) };
  } catch (e) {
    // a clear no to the first try: there is no such line. After a lost answer nobody knows, and `getMine` finds out
    if (!again && e instanceof Refused && e.failure.error !== 'server') { const k = read(); write({ ...k, sent: k.sent.filter(s => s.key !== key) }); }
    throw e;
  }
}

/** Something was sent and its answer never came. */
export const unanswered = () => read().sent.length > 0;
/** All lines of this browser that are still there, newest first. `found`: those of them whose answer had got lost. */
export async function getMine(): Promise<{ lines: OwnLine[]; found: OwnLine[] }> {
  const asked = Date.now(), k = read(), keys = [...new Set([...k.own, ...k.sent].map(o => o.key))], there = new Map<string, OwnLine | null>();
  for (let i = 0; i < keys.length; i += MOST_KEYS) {
    const part = keys.slice(i, i + MOST_KEYS), { lines } = await ask<Mine>('mine', { method: 'POST', body: { keys: part } }); part.forEach((key, n) => there.set(key, lines[n]));
  }
  let now = read(); const found: OwnLine[] = [], lost = now.sent.filter(s => there.has(s.key));
  for (const { key, at } of lost) { const line = there.get(key); if (line) { found.push(line); now = remember(now, line, key); } else if (asked - at > LATE) now = { ...now, sent: now.sent.filter(s => s.key !== key) }; }
  if (lost.length) write(now);
  const still = new Set(now.own.map(o => o.id));                                  // one may have been taken back meanwhile
  return { lines: [...there.values()].filter(line => line !== null).filter(line => still.has(line.id)).sort((a, b) => b.at - a.at), found };
}
/** Removes one of this browser's lines from everywhere. */
export async function takeBack(id: string) {
  const o = read().own.find(x => x.id === id); if (!o) return;                  // done in another window
  await ask<void>(`lines/${id}`, { method: 'DELETE', headers: { 'X-Line-Key': o.key } }).catch(e => { if (!(e instanceof Refused && e.failure.error === 'missing')) throw e; });
  const k = read(); write({ ...k, own: k.own.filter(x => x.id !== id) });
}
export async function metoo(id: string, on: boolean): Promise<number> {
  const { metoo } = await ask<Metoo>(`lines/${id}/metoo`, { method: on ? 'PUT' : 'DELETE', headers: me() });
  const k = read(); write({ ...k, metoo: on ? [...new Set([...k.metoo, id])] : k.metoo.filter(x => x !== id) });
  return metoo;
}
export const report = (id: string, reason: Reason) => ask<Reported>(`lines/${id}/report`, { method: 'POST', body: { reason }, headers: me() });

export const signIn = (password: string) => ask<void>('admin/login', { method: 'POST', body: { password } });
export const signOut = () => ask<void>('admin/logout', { method: 'POST' });
export const getReview = (status: Pile, before?: string) => ask<AdminPage>(`admin/lines?${new URLSearchParams({ status, ...before && { before } })}`);
export const decide = (id: string, status: 'shown' | 'hidden') => ask<AdminLine>(`admin/lines/${id}`, { method: 'POST', body: { status } });
/** Hides all lines that wait and came from the device of this one; how many. */
export const hideAlike = async (id: string) => (await ask<Alike>(`admin/lines/${id}/alike`, { method: 'POST' })).hidden;
export const getWriting = () => ask<AdminState>('admin/writing');
export const setWriting = (change: { on?: boolean; lastDay?: string }) => ask<AdminState>('admin/writing', { method: 'POST', body: change });

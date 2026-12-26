// The only way from the pages to the server, and what this browser remembers about its own public lines.
import type { Failure, NewLine, OwnLine, Page, Posted, PublicLine, Query, Reason, State } from './api';

export class Refused extends Error {
  constructor(readonly failure: Failure, readonly status: number) { super(failure.message); }
}
const OFFLINE: Failure = { error: 'server', message: '서버와 연결하지 못했어요. 인터넷을 확인하고 다시 눌러 주세요.' };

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
  if (!answer.ok || body === undefined) throw new Refused(typeof body?.message === 'string' ? body : OFFLINE, answer.status);
  return body as T;
}

const KEPT = 'saehae-hanjul:public', DEVICE = 'saehae-hanjul:device';
/** One of this browser's lines: enough to find it again and to take it back. */
export interface Own { id: string; key: string; at: number }
interface Kept { own: Own[]; metoo: string[] }

const shelf = () => { try { return window.localStorage; } catch { return undefined; } };
let memory: Kept = { own: [], metoo: [] };                    // for browsers that keep nothing
function read(): Kept {
  try {
    const k = JSON.parse(shelf()?.getItem(KEPT) ?? 'null');
    if (Array.isArray(k?.own) && Array.isArray(k?.metoo)) return memory = { own: k.own, metoo: k.metoo };
  } catch { /* nothing usable there */ }
  return memory;
}
/** false: only remembered until the page is closed */
function write(k: Kept): boolean {
  memory = k;
  try { const s = shelf(); if (!s) return false; s.setItem(KEPT, JSON.stringify(k)); return true; } catch { return false; }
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
export const getScreen = (screen: number) => ask<{ screen: number; lines: PublicLine[] }>(`screens/${screen}`);
export function getLines(query: Query = {}) {
  const p = new URLSearchParams(); for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') p.set(k, String(v));
  return ask<Page>(`lines?${p}`);
}
export const getOwn = (o: Own) => ask<OwnLine>(`lines/${o.id}`, { headers: { 'X-Line-Key': o.key } });

/** `kept` false: this browser cannot remember that the line is its own */
export async function post(line: NewLine): Promise<Posted & { kept: boolean }> {
  const posted = await ask<Posted>('lines', { method: 'POST', body: line, headers: me() }), k = read();
  return { ...posted, kept: write({ ...k, own: [...k.own.filter(o => o.id !== posted.line.id), { id: posted.line.id, key: posted.key, at: posted.line.at }] }) };
}
export async function takeBack(o: Own) {
  await ask<void>(`lines/${o.id}`, { method: 'DELETE', headers: { 'X-Line-Key': o.key } }).catch(e => { if (!(e instanceof Refused && e.status === 404)) throw e; });
  const k = read(); write({ ...k, own: k.own.filter(x => x.id !== o.id) });
}
export async function metoo(id: string, on: boolean): Promise<number> {
  const { metoo } = await ask<{ metoo: number }>(`lines/${id}/metoo`, { method: on ? 'PUT' : 'DELETE', headers: me() });
  const k = read(); write({ ...k, metoo: on ? [...new Set([...k.metoo, id])] : k.metoo.filter(x => x !== id) });
  return metoo;
}
export const report = (id: string, reason: Reason) => ask<void>(`lines/${id}/report`, { method: 'POST', body: { reason }, headers: me() });

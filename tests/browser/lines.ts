// Lines for tests that are about something else than writing or approving them: straight to the server, as a page would send them.
import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import type { NewLine, OwnLine } from '../../src/shared/api';
import { ADMIN_PASSWORD } from './server';
import { expect } from './test';

/** What the server says to a line; anything may be sent instead of what belongs there. */
export const send = (request: APIRequestContext, line: Partial<Record<keyof NewLine, unknown>> & Record<string, unknown>, headers: Record<string, string> = { 'X-Device': randomUUID() }) =>
  request.post('/api/lines', { headers, data: { paper: 'yellow', form: 'memo', stickers: [], key: randomUUID(), ...line } });

export async function write(request: APIRequestContext, text: string, more: Partial<NewLine> = {}): Promise<OwnLine & { key: string }> {
  const key = more.key ?? randomUUID(), answer = await send(request, { text, ...more, key }); expect(answer.status(), await answer.text()).toBe(201); return { ...await answer.json(), key };
}
/** From then on `request` is the admin. */
export async function signIn(request: APIRequestContext) { expect((await request.post('/api/admin/login', { data: { password: ADMIN_PASSWORD } })).status()).toBe(204); }
export async function decide(request: APIRequestContext, id: string, status: 'shown' | 'hidden') { const a = await request.post(`/api/admin/lines/${id}`, { data: { status } }); expect(a.status(), await a.text()).toBe(200); }
/** Written and approved. */
export async function shown(request: APIRequestContext, text: string, more: Partial<NewLine> = {}) { const line = await write(request, text, more); await signIn(request); await decide(request, line.id, 'shown'); return line; }

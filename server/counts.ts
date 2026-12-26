// How often something came from the same place lately, to keep floods and guessing out. Nothing of it is ever written down: the counts are
// in memory only, below names that are hashed with a secret of this process, and every midnight in Korea both are thrown away. So not even
// the counts of two days can be put together.
import { createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';
import { dayOf, endOf } from '../src/shared/season';

/** `who` may do `what` at most `most` times `within` so many ms. */
export interface Use { what: string; who: string; most: number; within: number }

export class Counts {
  private secret = randomBytes(32); private day: string; private looked = 0;
  /** by hashed name, the times; public only to be looked at in tests */
  readonly seen = new Map<string, { at: number[]; within: number }>();
  constructor(private clock: () => number = Date.now) { this.day = dayOf(clock()); }

  /** Counts one more, or says which use is over its limit and in how many ms there is room again; then nothing is counted. `undo`: it did not happen after all. */
  take<U extends Use>(uses: U[]): { over: U; wait: number; undo?: undefined } | { over?: undefined; undo: () => void } {
    this.tidy(); const now = this.clock();
    const all = uses.map(use => {
      const name = createHmac('sha256', this.secret).update(`${use.what}\n${use.who}`).digest('base64url'), one = this.seen.get(name) ?? { at: [], within: use.within };
      one.at = one.at.filter(t => t > now - use.within); return { use, name, one };
    });
    const [full] = all.filter(({ use, one }) => one.at.length >= use.most).map(({ use, one }) => ({ over: use, wait: Math.min(one.at[one.at.length - use.most] + use.within, endOf(this.day)!) - now })).sort((a, b) => b.wait - a.wait);
    if (full) return full;
    for (const { name, one } of all) { one.at.push(now); this.seen.set(name, one); }
    return { undo: () => { for (const { one } of all) { const i = one.at.indexOf(now); if (i >= 0) one.at.splice(i, 1); } } };
  }

  /** Forgets what no longer counts. The server calls it every minute, so that nothing stays only because nobody came. */
  tidy() {
    const now = this.clock(), day = dayOf(now);
    if (day !== this.day) { this.day = day; this.secret = randomBytes(32); this.seen.clear(); }
    if (now - this.looked < 60_000) return; this.looked = now;
    for (const [name, { at, within }] of this.seen) if (!at.some(t => t > now - within)) this.seen.delete(name);
  }
}

/** "7분", "3시간" */
export const later = (ms: number) => ms < 36e5 ? `${Math.max(1, Math.ceil(ms / 6e4))}분` : `${Math.ceil(ms / 36e5)}시간`;

let told = false;
/**
 * Where a request comes from, for `Counts` only. Behind a proxy the connection is the proxy's, so the address has to come from a header, and
 * only from one that the proxy itself writes over whatever a visitor sent (`addressHeader` in config.ts). X-Forwarded-For is never read.
 */
export function placeOf(c: Context, header: string | undefined): string {
  const said = header && c.req.header(header)?.trim(); if (said && isIP(said)) return place(said);
  if (header && !told) { told = true; console.error(`no address in ${header}: until that is mended, visitors are counted by the connection`); }
  return place(getConnInfo(c).remote.address ?? '');
}
/** One home has a whole IPv6 network and could take a new address for every line, so the first half of it counts. */
export function place(address: string): string {
  const plain = address.replace(/%.*$/, ''); if (isIP(plain) !== 6) return plain;
  const [head, tail] = new URL(`http://[${plain}]`).hostname.slice(1, -1).split('::').map(s => s ? s.split(':') : []), all = tail ? [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail] : head;
  if (all.slice(0, 5).every(g => g === '0') && all[5] === 'ffff') return all.slice(6).flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255]; }).join('.');       // an IPv4 address in IPv6 clothes
  return all.slice(0, 4).join(':');
}

// Which folding screen this visit is about, and the lines on it: what everybody can read, and what this browser has written itself.
import type { OwnLine, PublicLine } from '../shared/api';
import { getLine, getOwn, getScreen, getState, own, Refused } from '../shared/client';

/** `mine`: written with this browser. `waiting`: nobody else sees it yet. */
export type Up = PublicLine & { mine: boolean; waiting: boolean };
export interface Gathered { screen: number; screens: number; lines: Up[] }

/** so many of one's own lines are asked for, the newest ones */
const OWN = 30;

/** What is asked for in the address: `?screen=2`, `#<id of a line>`. */
export const wanted = () => ({ screen: Number(new URLSearchParams(location.search).get('screen')) || undefined, id: /^#([\w-]{12})$/.exec(location.hash)?.[1] });
export const wayTo = (screen: number, id?: string) => `/wall/?screen=${screen}${id ? `#${id}` : ''}`;

/** undefined: nobody can see it any more, or this browser may not */
const unlessGone = (e: unknown) => { if (e instanceof Refused && e.status === 404) return undefined; throw e; };

export async function gather(): Promise<Gathered> {
  const { screen: asked, id } = wanted(), keys = own().sort((a, b) => b.at - a.at), written = new Set(keys.map(o => o.id));
  const [state, mine] = await Promise.all([getState(), Promise.all(keys.filter((o, i) => i < OWN || o.id === id).map(o => getOwn(o).catch(unlessGone)))]);
  // a line that is asked for decides which screen it is, whatever else the address says
  const target = id === undefined ? undefined : mine.find(l => l?.id === id) ?? await getLine(id).catch(unlessGone);
  const screen = Math.min(state.screens, Math.max(1, Math.floor(target?.screen ?? asked ?? state.screens))), there = await getScreen(screen);
  const waiting = mine.filter((l): l is OwnLine => l?.status === 'waiting' && l.screen === screen);
  return { screen, screens: state.screens, lines: [...there.lines.map(l => ({ ...l, mine: written.has(l.id), waiting: false })), ...waiting.map(l => ({ ...l, mine: true, waiting: true }))] };
}

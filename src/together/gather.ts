// Which folding screen this visit is about, and the lines on it: what everybody can read, and what this browser has written itself.
import type { Closed, OwnLine, PublicLine } from '../shared/api';
import { getLine, getMine, getScreen, getState, own, Refused, unanswered } from '../shared/client';

/** `mine`: written with this browser. `waiting`: nobody else sees it yet. */
export type Up = PublicLine & { mine: boolean; waiting: boolean };
/** `standing`: the screens one can go to, in order: those with something to read and the one that is being filled. `closed`: why nobody can write now. `found`: lines of this browser that had arrived although their answer was lost */
export interface Gathered { screen: number; standing: number[]; lines: Up[]; closed?: Closed; found: OwnLine[] }

/** What is asked for in the address: `?screen=2`, `#<id of a line>`. */
export const wanted = (): { screen?: number; id?: string } => ({ screen: Number(new URLSearchParams(location.search).get('screen')) || undefined, id: /^#([\w-]{12})$/.exec(location.hash)?.[1] });
export const wayTo = (screen: number, id?: string) => `/wall/?screen=${screen}${id ? `#${id}` : ''}`;

/** undefined: nobody can see it any more, or this browser may not */
const unlessGone = (e: unknown) => { if (e instanceof Refused && e.status === 404) return undefined; throw e; };

/** `which`: another screen than the address says */
export async function gather(which = wanted()): Promise<Gathered> {
  const { screen: asked, id } = which, [state, { lines: mine, found }] = await Promise.all([getState(), own().length || unanswered() ? getMine() : { lines: [], found: [] }]), written = new Set(mine.map(l => l.id));
  // a line that is asked for decides which screen it is, whatever else the address says
  const target = id === undefined ? undefined : mine.find(l => l.id === id) ?? await getLine(id).catch(unlessGone);
  // the server counts only what everybody can read (State in shared/api.ts); a line that waits still has its place, and shows it to its writer
  const standing = [...new Set([...state.screens, state.filling])].sort((a, b) => a - b), open = (n: number) => standing.includes(n) || mine.some(l => l.screen === n);
  const screen = target?.screen ?? (asked && open(Math.floor(asked)) ? Math.floor(asked) : state.filling), there = await getScreen(screen);
  return { screen, standing, closed: state.closed, found, lines: [...there.lines.map(l => ({ ...l, mine: written.has(l.id), waiting: false })), ...mine.filter(l => l.status === 'waiting' && l.screen === screen).map(l => ({ ...l, mine: true, waiting: true }))] };
}

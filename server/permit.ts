// The one place that is asked right before a new line is taken, after it has a sound shape and before its words are looked at. Whatever
// has to be true of the moment or of the person goes in here. Today anybody may write while the season lasts. An agency that takes this
// over puts its identity check here (본인확인, 정보통신망법 제44조의5): the request has the cookies and headers it needs for that.
import type { Context } from 'hono';
import { CLOSED, type Failure, type State } from '../src/shared/api';
import type { Config, Season } from './config';

/** Whether lines are taken now. */
export function season({ from, until }: Season, now = Date.now()): Pick<State, 'open' | 'closed'> {
  const closed = from !== undefined && now < from ? 'before' : now >= until ? 'after' : undefined; return { open: !closed, closed };
}

/** undefined: go on */
export async function mayWrite(_: Context, config: Config): Promise<Failure | undefined> {
  const { closed } = season(config.season); if (closed) return { error: 'closed', message: CLOSED[closed] };
  return undefined;
}

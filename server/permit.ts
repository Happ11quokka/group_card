// The one place that is asked right before a new line is taken, after it has a sound shape and before its words are looked at. Whatever
// has to be true of the moment or of the person goes in here. Today anybody may write while lines are taken, only not too much at once.
// An agency that takes this over puts its identity check here (본인확인, 정보통신망법 제44조의5): the request has the cookies and headers it
// needs for that.
import type { Context } from 'hono';
import { CLOSED, type Failure, type NewLine } from '../src/shared/api';
import type { Config } from './config';
import { type Counts, later, placeOf, type Use } from './counts';
import { slowDown } from './refuse';
import type { Writing } from './writing';

const MINUTES = 6e4, DAY = 864e5;

interface Around { config: Config; counts: Counts; writing: Writing }
type Limit = Use & { say: (wait: string) => string };
/** Counts one more or refuses. `undo` when nothing came of it. */
function within(counts: Counts, limits: Limit[]): Failure | { undo: () => void } {
  const taken = counts.take(limits); return taken.over ? slowDown(taken.over.say(later(taken.wait)), taken.wait) : taken;
}

/**
 * Whoever wants to can have a new device number for every line, so the address is what holds a flood back. But a school, an office or
 * thousands of phones of one provider share a single address: there is room for a class of 40 where everybody writes three lines at once.
 */
const uses = (line: NewLine, device: string, place: string): Limit[] => [
  { what: 'line from a device', who: device, most: 10, within: 10 * MINUTES, say: w => `짧은 시간에 글을 많이 붙였어요. ${w} 뒤에 다시 쓸 수 있어요.` },
  ...[{ what: 'line from a place', most: 150, within: 10 * MINUTES }, { what: 'line from a place in a day', most: 1500, within: DAY }]
    .map(u => ({ ...u, who: place, say: (w: string) => `같은 인터넷을 쓰는 곳에서 글이 한꺼번에 많이 왔어요. ${w} 뒤에 다시 쓸 수 있어요.` })),
  { what: 'same words from a place', who: `${place}\n${line.text.normalize('NFKC').toLowerCase().replace(/[\p{C}\p{P}\p{Z}]/gu, '')}`, most: 20, within: DAY, say: () => '똑같은 글이 여러 번 왔어요. 조금 다르게 적어 주세요.' },
];

/** A `Failure`, or go on; `undo` when no line came of it, so that whoever mends a word is not counted twice; that has a limit of its own (`mayTry`). */
export async function mayWrite(c: Context, line: NewLine, device: string, { config, counts, writing }: Around): Promise<Failure | { undo: () => void }> {
  const { closed } = await writing.now(); if (closed) return { error: 'closed', message: CLOSED[closed] };
  return within(counts, uses(line, device, placeOf(c, config.addressHeader)));
}

/**
 * Before the words are looked at. Whoever has a line refused may mend it and send it again as often as people do that, but not without end:
 * nothing else a visitor can ask for is as much work. Counted until something else is known: `undo` unless the words were refused.
 */
export function mayTry(c: Context, device: string, { config, counts }: Omit<Around, 'writing'>) {
  const say = (w: string) => `고쳐야 하는 글이 짧은 시간에 여러 번 왔어요. ${w} 뒤에 다시 붙일 수 있어요.`;
  return within(counts, [{ what: 'refused words from a device', who: device, most: 60, within: 10 * MINUTES, say }, { what: 'refused words from a place', who: placeOf(c, config.addressHeader), most: 600, within: 10 * MINUTES, say }]);
}

/** 나도요 is something new on the wall as well: when that can only be read, nobody adds any. Taking one back is always possible. A class of 40 may go through a whole page each. */
export async function mayMetoo(c: Context, device: string, { config, counts, writing }: Around) {
  const { closed } = await writing.now(); if (closed) return { error: 'closed', message: CLOSED[closed] } satisfies Failure;
  const who = placeOf(c, config.addressHeader), many = (w: string) => `짧은 시간에 나도요를 많이 눌렀어요. ${w} 뒤에 다시 누를 수 있어요.`, together = (w: string) => `같은 인터넷을 쓰는 곳에서 나도요가 한꺼번에 많이 왔어요. ${w} 뒤에 다시 누를 수 있어요.`;
  return within(counts, [{ what: 'metoo from a device', who: device, most: 60, within: 10 * MINUTES, say: many }, { what: 'metoo from a place', who, most: 1000, within: 10 * MINUTES, say: together }, { what: 'metoo from a place in a day', who, most: 5000, within: DAY, say: together }]);
}

/**
 * A single report hides a line from everybody, so few of them come through from one place: whoever wants to clear the wall gets no further
 * than what the admin can look at in a minute. They are taken at any time, also when nobody can write.
 */
export function mayReport(c: Context, device: string, { config, counts }: Omit<Around, 'writing'>) {
  const who = placeOf(c, config.addressHeader), many = (w: string) => `짧은 시간에 신고가 많이 왔어요. ${w} 뒤에 다시 해 주세요.`;
  return within(counts, [{ what: 'report from a device', who: device, most: 5, within: 10 * MINUTES, say: many }, { what: 'report from a place', who, most: 10, within: 10 * MINUTES, say: many }, { what: 'report from a place in a day', who, most: 40, within: DAY, say: many }]);
}

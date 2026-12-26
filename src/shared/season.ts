// The last day on which lines are taken, the way people say it. The server counts in ms, up to the end of that day in Korea.
const KOREA = 9 * 36e5, DAY = 864e5;

/** Everything visitors wrote is deleted by this day at the latest. /privacy/ promises it, so the text there and this change together. */
export const KEPT_UNTIL = '2027-12-31';

/** The day in Korea, as 2027-02-07. */
export const dayOf = (ms: number) => new Date(ms + KOREA).toISOString().slice(0, 10);
export const lastDay = (until: number) => dayOf(until - 1);
/** The end of a day in Korea in ms; undefined when there is no such day. */
export function endOf(day: string): number | undefined {
  const start = /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T00:00:00+09:00`) : NaN; return !Number.isNaN(start) && dayOf(start) === day ? start + DAY : undefined;
}
/** 2027년 2월 7일 */
export const spoken = (day: string) => { const [y, m, d] = day.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };

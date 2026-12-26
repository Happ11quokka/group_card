// Ready-made answers: a few examples that go on from another one, so that the first visit already finds red threads.
// Unlike all other examples an answer hangs in one place only, or it would answer something that is not there.
import type { Seat } from '../wall/writing';
import raw from './answers.txt?raw';
import { rowsOf, SAMPLES, sampleLine, type SampleLine } from './samples';

/** A kept place on a panel for one line. */
export interface Kept extends Seat { panel: string }

/** `lines` = the given ones and the answers behind them. Links count in `seats`: `from` goes on from `to`. */
export function parseAnswers(source: string, samples: SampleLine[]) {
  const lines = [...samples], seats: Kept[] = [], links: { from: number; to: number }[] = [];
  const seat = (where: string, text: string, line: number) => {
    const m = /^([a-z]+) ([\d.]+) ([\d.]+)$/.exec(where); if (!m || line < 0) throw new Error(`Bad place or unknown line: ${where}|${text}`);
    const [, panel, x, y] = m, there = seats.findIndex(s => s.line === line && s.panel === panel);
    return there >= 0 ? there : seats.push({ panel, x: Number(x), y: Number(y), line }) - 1;
  };
  for (const [at, mind, topic, text, frontAt, front] of rowsOf(source)) {
    const to = seat(frontAt, front, lines.findIndex(l => l.text === front));
    links.push({ from: seat(at, text, lines.push(sampleLine(mind, topic, text)) - 1), to });
  }
  return { lines, seats, links };
}

export const { lines: LINES, seats: SEATS, links: ANSWERS } = parseAnswers(raw, SAMPLES);

/** A short line shows its topic already on the wall; all others show it in the hand. */
export const onWall = ({ text, topic }: SampleLine) => topic && text.length + topic.length <= 19 ? `${text} #${topic}` : text;

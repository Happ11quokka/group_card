// The papers of the demo as the red threads (tie.ts) and the light of a topic (lamp.ts) want to know them: invented examples, and among them the visitor's own.
import type { Mine } from '../compose/mine';
import type { Scene } from '../compose/scene';
import { ANSWERS, SEATS } from '../data/answers';
import { KNOWN } from '../data/samples';
import type { Lit } from '../lamp';
import type { LineRef } from '../ref';
import type { LineStore } from '../store';
import type { Hung } from '../textLayer';
import type { Link, Tied } from '../tie';
import { keyOf, topicList } from '../topics';
import type { Examples } from './examples';

/** `locate` also has the size of the paper: whoever goes on from it must not cover it. */
export type DemoPapers = Omit<Tied, 'locate'> & { locate(ref: LineRef): ReturnType<Examples['locate']> | ReturnType<Mine['locate']> };

export function tiedOf(scene: Scene, store: LineStore, examples: Examples, mine: Mine): DemoPapers {
  const settle = (ref: LineRef) => mine.look(ref) ? ref : examples.settle(ref);
  const links = () => [
    ...ANSWERS.map(({ from, to }) => ({ from: examples.seated(SEATS[from].panel, from), to: examples.seated(SEATS[to].panel, to) })),
    ...store.lines.flatMap(l => l.replyTo ? [{ from: mine.look(l.id) && l.id, to: settle(l.replyTo) }] : []),
  ].filter((l): l is Link => !!l.from && !!l.to && l.from !== l.to);
  return {
    links, settle, look: ref => mine.look(ref) ?? examples.look(ref), locate: ref => examples.locate(ref) ?? mine.locate(ref),
    tie(ref, to) { const o = to && scene.camera.screen.panels[to.panel]; return mine.tie(ref) ?? examples.tie(ref, o ? { x: o.x + to.x, y: o.y + to.y } : { x: 0, y: 0 }); },
    take(ref) { if (mine.look(ref)) mine.take(ref); else examples.take(ref); },
    own: ref => !!mine.look(ref), answerable: () => true,
    missing: ref => !!store.lines.find(l => l.id === ref)?.replyTo && !links().some(l => l.from === ref) && scene.panels.every((_, i) => scene.painting(i)),
    tellAbout(more) { for (const l of mine.lines) mine.tellAbout(l.id, more.get(l.id) ?? ''); examples.tellAbout(more); },
  };
}

export function litOf(scene: Scene, hung: (Hung | undefined)[], mine: Mine, examples: Examples): Lit {
  return {
    about(key) {
      const notes = scene.panels.map((_, i) => new Set(hung[i]?.written.filter(n => keyOf(hung[i]!.lines[n.line].topic) === key))), own = mine.lines.filter(l => topicList(l.text, KNOWN).some(t => keyOf(t) === key));
      return { notes, own: own.map(l => l.id), stops: [
        ...own.map(l => ({ panel: scene.panels.findIndex(p => p.key === l.spot.panel), x: l.spot.x, y: l.spot.y, words: l.text })),
        ...notes.flatMap((some, panel) => [...some].map(n => { const s = hung[panel]!.sheets[n.sheet]; return { panel, x: s.x, y: s.y, words: hung[panel]!.lines[n.line].text }; })),
      ] };
    },
    isOneOf: (ref, notes) => examples.isOneOf(ref, notes),
    get dim() { return examples.dim; }, set dim(d) { examples.dim = d; },
    relight(own) { mine.light(own); scene.panels.forEach((_, i) => examples.show(i)); },
  };
}

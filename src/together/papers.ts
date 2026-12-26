// The real lines as the red threads (tie.ts) and the light of a topic (lamp.ts) want to know them; for the demo it is read/demo.ts.
import type { Lit } from '../lamp';
import { paperOf } from '../line';
import type { PublicLine } from '../shared/api';
import type { Look, Tied } from '../tie';
import { keyOf, topicList } from '../topics';
import { planOf } from '../wall/face';
import { tiePlace } from '../wall/ties';
import type { Camera } from '../camera';
import type { Lines } from './lines';

export const lookOf = ({ text, paper, form }: PublicLine): Look => ({ text, color: paperOf(paper).color, dark: paperOf(paper).dark, sheet: planOf(form).sheet });

/** `open`: lines are taken. Both ends of a thread have to hang on this screen; the server names no line as the front of another one that not everybody can see. */
export function tiedOf(camera: Camera, lines: Lines, open: () => boolean): Tied {
  const locate = (id: string) => { const f = lines.at(id); return f && { panel: f.panel, x: f.sheet.x, y: f.sheet.y }; };
  return {
    links: () => lines.all.flatMap(({ line: { id, replyTo } }) => replyTo && replyTo !== id && lines.at(replyTo) ? [{ from: id, to: replyTo }] : []),
    settle: id => lines.at(id) && id, look: id => { const f = lines.at(id); return f && lookOf(f.line); }, locate,
    tie(id, to) {
      const f = lines.at(id); if (!f) return undefined; const o = camera.screen.panels, here = o[f.panel], there = to ? { x: o[to.panel].x + to.x, y: o[to.panel].y + to.y } : { x: 0, y: 0 };
      return { panel: f.panel, ...tiePlace(lines.hung[f.panel].sheets, f.note, { x: there.x - here.x - f.sheet.x, y: there.y - here.y - f.sheet.y }) };
    },
    take(id) { const f = lines.at(id); if (f) lines.open(f); },
    own: id => !!lines.at(id)?.line.mine, answerable: id => open() && lines.at(id)?.line.waiting === false, missing: () => false, tellAbout: more => lines.tell(more),
  };
}

export function litOf(lines: Lines): Lit {
  return {
    about(key) {
      // by the same rule as the search of the server: the topic alone or with a particle, but not as the beginning of another one
      const known = new Set([key]), found = lines.all.filter(f => topicList(f.line.text, known).some(t => keyOf(t) === key));
      return { notes: lines.hung.map((_, i) => new Set(found.filter(f => f.panel === i).map(f => f.note))), own: [], stops: found.map(({ panel, sheet: { x, y }, line }) => ({ panel, x, y, words: line.text })) };
    },
    isOneOf(id, notes) { const f = lines.at(id); return !!f && !!notes[f.panel]?.has(f.note); },
    get dim() { return lines.dim; }, set dim(d) { lines.dim = d; }, relight() {},
  };
}

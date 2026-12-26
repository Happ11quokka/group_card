// What one can do with somebody else's line while its paper is in the hand: stamp 나도요 on it, or report it. The same as in the list
// (write/agree.ts), with the stamp of the demo. One's own line only says how many there are.
import type { Scene } from '../compose/scene';
import type { InHand, Reader } from '../read/reader';
import { stampOn } from '../read/stamp';
import { REASONS } from '../shared/api';
import { metoo, Refused, report, saidMetoo } from '../shared/client';
import { agreed, reported, WHY } from '../shared/words';
import type { Up } from './gather';
import type { Lines } from './lines';

/** `gone`: nobody can read this line any more, and this is what to say about it. */
export function offerAgree(scene: Pick<Scene, 'app' | 'calm'>, reader: Reader, lines: Lines, say: (text: string) => void, gone: (id: string, text: string) => void) {
  reader.offers.push((paper, held) => {
    const line = lines.at(paper.ref)?.line; if (!line || line.waiting) return;
    if (line.mine) { reader.note(agreed(line.metoo)); return; }
    const tell = (text: string) => { if (reader.ref === line.id) reader.note(text); }, count = () => tell(agreed(line.metoo) || '나도 그렇다면 나도요를 눌러 주세요.');
    count();
    stampOn(scene, reader, paper, held, saidMetoo(line.id), there => {
      // sent at once, and said once the stamp is down
      const answer = metoo(line.id, there).then(n => { line.metoo = n; return undefined; }, (e: unknown) => { if (!(e instanceof Refused)) throw e; return e; });
      return async () => {
        const no = await answer; if (!no) { count(); say(`${there ? '나도요 도장을 찍었어요.' : '나도요 도장을 취소했어요.'} ${agreed(line.metoo)}`); return true; }
        if (no.failure.error === 'missing') gone(line.id, no.message); else { tell(no.message); say(no.message); } return false;
      };
    });
    const bad = document.createElement('button'); bad.type = 'button'; bad.className = 'plain'; bad.textContent = '신고'; bad.onclick = () => ask(reader, held, line, bad, count, tell, say, gone); held.row.append(bad);
  });
}

/** The reasons take the place of the buttons until one is chosen. */
function ask(reader: Reader, { row }: InHand, line: Up, bad: HTMLElement, count: () => void, tell: (text: string) => void, say: (text: string) => void, gone: (id: string, text: string) => void) {
  const before = [...row.children]; let busy = false;
  const back = () => { row.replaceChildren(...before); for (const name of ['role', 'aria-label', 'tabindex']) row.removeAttribute(name); if (reader.ref === line.id) { reader.resized(); bad.focus({ preventScroll: true }); } };
  const button = (text: string, press: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'plain'; b.textContent = text; b.onclick = press; return b; };
  row.replaceChildren(...REASONS.map(reason => button(reason, async () => {
    if (busy) return; busy = true;
    try { const done = await report(line.id, reason), text = reported(done); if (done.hidden) gone(line.id, text); else { back(); tell(text); say(text); } }
    catch (e) { if (!(e instanceof Refused)) throw e; if (e.failure.error === 'missing') gone(line.id, e.message); else { tell(e.message); say(e.message); } } finally { busy = false; }
  })), button('그만두기', () => { back(); count(); }));
  // the question gets the focus, so that a second press of the same key does not answer it
  tell(WHY); row.setAttribute('role', 'group'); row.setAttribute('aria-label', WHY); row.tabIndex = -1; row.focus({ preventScroll: true }); reader.resized();
}

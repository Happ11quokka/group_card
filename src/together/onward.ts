// What one can do next with an own line on the public wall: hand it in where the government takes proposals (propose.ts), or go to the list of
// all own lines, where it can be taken back. Offered with the paper in the hand, and once a line from the desk is up.
import '../propose.css';
import { beside } from '../beside';
import type { Scene } from '../compose/scene';
import { proposal, proposalNotes, whatItDoes } from '../propose';
import type { Reader } from '../read/reader';
import type { Lines } from './lines';

export class Onward {
  private box = document.createElement('dialog'); private words = document.createElement('blockquote'); private way = document.createElement('div');

  constructor(scene: Pick<Scene, 'app'>, reader: Reader, lines: Lines) {
    const { box, words, way } = this, title = document.createElement('h2'), close = document.createElement('button');
    title.id = 'onward-title'; title.textContent = '정부에 정식으로 제안하기'; words.id = 'onward-words'; way.className = 'onward'; close.type = 'button'; close.className = 'plain'; close.textContent = '닫기'; close.onclick = () => box.close();
    box.className = 'about onward-box'; box.setAttribute('aria-labelledby', title.id); box.append(title, words, way, close); scene.app.append(box);
    // Escape is meant for this slip alone, not for the paper in the hand behind it
    box.addEventListener('click', e => { if (beside(box, e)) box.close(); }); box.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
    reader.offers.push(({ ref }, { row }) => { const line = lines.at(ref)?.line; if (line?.mine) row.append(...this.ways(line.text)); });
  }

  /** The two ways, for the row below a paper or beside a notice. */
  ways(text: string): HTMLElement[] {
    const hand = document.createElement('button'), all = document.createElement('a'); hand.type = 'button'; hand.textContent = '정부에 정식으로 제안하기'; hand.ariaHasPopup = 'dialog'; hand.onclick = () => this.open(text);
    all.href = '/write/#mine'; all.textContent = '내가 쓴 한 줄'; all.setAttribute('aria-label', '내가 쓴 한 줄. 모두 보고 지울 수 있어요'); hand.className = all.className = 'plain'; return [hand, all];
  }
  private open(text: string) {
    const { button, answer } = proposal(text, this.words.id); button.classList.add('main'); this.words.textContent = text; this.way.replaceChildren(...proposalNotes(whatItDoes(), button, answer)); this.box.showModal(); this.box.scrollTop = 0;
  }
}

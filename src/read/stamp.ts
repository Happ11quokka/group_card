// The "나도요" stamp beside a paper in the hand: the wooden block comes over, presses, and leaves its print. The same button takes it back.
// Whose stamp it is and where it is kept is up to the caller: the demo keeps it in the browser (examples.ts), the public wall sends it to
// the server (together/agree.ts).
import type { Scene } from '../compose/scene';
import { INK } from '../wall/prints';
import type { InHand, Paper, Reader } from './reader';

/**
 * `turn` is called when the button is pressed and gives what has to happen once the print is there, or gone. If that answers false, it did
 * not work, and the stamp is as it was before. Nothing can be pressed until then.
 */
export function stampOn(scene: Pick<Scene, 'app' | 'calm'>, reader: Reader, { ref, dark }: Paper, { sheet, row }: InHand, there: boolean, turn: (there: boolean) => () => void | Promise<boolean>) {
  const print = document.createElement('i'), button = document.createElement('button'), tool = document.createElement('i'), label = document.createElement('span');
  print.className = 'print'; print.style.setProperty('--ink', dark ? INK.white : INK.indigo); tool.className = 'metoo-tool'; tool.classList.toggle('white', dark);
  button.type = 'button'; button.className = 'main metoo'; button.append(tool, label); sheet.append(print); row.append(button);
  let busy = false;
  const show = () => {
    print.hidden = !there; button.classList.toggle('done', there);
    label.textContent = there ? '도장 취소' : '나도요'; button.setAttribute('aria-label', there ? '나도요 도장 취소' : '나도요 도장 찍기');
  };
  show();
  button.onclick = () => {
    if (busy) return;
    there = !there; busy = true; const over = turn(there);
    let moving = !scene.calm(), asking = true; const free = () => { busy = moving || asking; };
    const done = () => {
      show(); const answer = over();
      if (answer) void answer.then(ok => { if (!ok) { there = !there; show(); } }).finally(() => { asking = false; free(); }); else { asking = false; free(); }
    };
    if (!moving) { done(); return; }
    const still = () => { moving = false; free(); };
    if (!there) { print.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.96)' }], 220).onfinish = () => { still(); done(); }; return; }
    reader.whenHeld(() => press(scene.app, tool, print, () => {
      done(); navigator.vibrate?.(18); if (reader.ref === ref) reader.jolt();
      // the ink is still wet
      print.animate([{ filter: 'brightness(.72) saturate(1.4)' }, { filter: 'none' }], { duration: 1500, easing: 'ease-out' });
    }, still));
  };
}

/** The wooden stamp goes from its button to the place of the print and back. `hit` = it is down. */
function press(app: HTMLElement, tool: HTMLElement, print: HTMLElement, hit: () => void, over: () => void) {
  print.hidden = false; const a = tool.getBoundingClientRect(), b = print.getBoundingClientRect(); print.hidden = true;
  const flying = tool.cloneNode() as HTMLElement; flying.classList.add('flying'); flying.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
  app.append(flying); tool.style.visibility = 'hidden';
  const k = b.width * 1.02 / a.width, dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.bottom - a.bottom + b.height * 0.06;
  const above = `translate(${dx}px, ${dy - 90}px) scale(${k * 1.06}) rotate(-7deg)`, down = `translate(${dx}px, ${dy}px) scale(${k})`, ms = 880, at = 0.54;
  flying.animate([
    { transform: 'none', easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: above, offset: 0.42, easing: 'cubic-bezier(.8,0,1,.8)' }, { transform: down, offset: at },
    { transform: `${down} scale(1.03, .96)`, offset: 0.6 }, { transform: down, offset: 0.7, easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: 'none' },
  ], { duration: ms }).onfinish = () => { flying.remove(); tool.style.visibility = ''; over(); };
  setTimeout(hit, ms * at);
}

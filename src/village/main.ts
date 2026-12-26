// The page around the village: the place buttons, what can be done at each place, keys and fingers, and what is said to those who do not see it.
import { Calm } from '../calm';
import { changes } from '../changes/list';
import { PLACES, type PlaceId } from './plan';
import type { Village } from './village';

/** Something to do at a place. The page shows a real button for it while the sheep is there: a link with `href`, otherwise it does `run`. */
export interface Deed { label: string; href?: string; run?(): void }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const page = $('village'), stage = $('stage'), canvas = $<HTMLCanvasElement>('scene'), status = $('status'), calm = new Calm();
let village: Village | undefined;
/** /village/#yard begins in the yard: for whoever comes back from something that was there */
let here: PlaceId = PLACES.find(p => `#${p.id}` === location.hash)?.id ?? 'gate';

const deeds: Partial<Record<PlaceId, Deed>> = { gate: { label: '마당으로 들어가기', run: () => village?.go('yard') } };
/** Gives a place something to do (#29: yard). */
export function offer(place: PlaceId, deed: Deed | undefined) { deeds[place] = deed; if (place === here) showDeed(); }

// what has changed, on the wall of the study: read here, not off the wall
const readings = $<HTMLDialogElement>('readings'); $('examples').append(...changes('h3'));
$('readings-close').onclick = () => readings.close(); readings.addEventListener('pointerdown', e => { if (e.target === readings) readings.close(); });      // beside the paper
const read = () => { if (!readings.open) readings.showModal(); };
/** Once the finger is up again: before that, the dialog would take the end of the press away from the picture. */
function readAfterPress() { const over = new AbortController(); for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { over.abort(); if (type === 'pointerup') read(); }, { signal: over.signal }); }
deeds.study = { label: '바뀐 일 읽기', run: read };
function showDeed(away = false) {
  const deed = away ? undefined : deeds[here], box = $('deed'); box.hidden = !deed; if (!deed) return;
  const button = document.createElement(deed.href ? 'a' : 'button'); button.textContent = deed.label;
  if (button instanceof HTMLAnchorElement) button.href = deed.href!; else { button.type = 'button'; button.addEventListener('click', () => deed.run?.()); }
  box.replaceChildren(button);
}

const buttons = PLACES.map(({ id, name }) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.addEventListener('click', () => village?.go(id)); $('places').append(b); return b;
});
function show(at: PlaceId, away = false) { here = at; buttons.forEach((b, i) => { if (!away && PLACES[i].id === at) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current'); }); showDeed(away); }

function flat(title: string, text: string, again = false) {
  readings.close(); village?.close(); village = undefined; page.removeAttribute('aria-busy'); page.classList.add('flat'); $('fallback-title').textContent = title; $('fallback-text').textContent = text; $('fallback').hidden = false;
  $('retry').hidden = !again; $('retry').onclick = () => location.reload();
}
const has3d = () => { try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } };

async function open() {
  if (!has3d()) return flat('이 기기에서는 마을을 걸을 수 없어요', '걱정하지 마세요. 한 줄 쓰기와 읽기는 쉬운 화면에서 모두 할 수 있어요.');
  const light = Math.min(innerWidth, innerHeight) < 600 || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900);
  try {
    const { Village } = await import('./village');
    village = await Village.open(canvas, light, here, {
      leaves(to) {
        $('hint').hidden = true; if (to && $('deed').contains(document.activeElement)) buttons[PLACES.findIndex(p => p.id === to)].focus();              // its button goes away
        show(here, true); if (to) status.textContent = `${PLACES.find(p => p.id === to)!.towards} 가고 있어요.`;
      },
      stands(at, asked) { $('hint').hidden = true; const moved = at !== here; show(at); if (asked || moved) status.textContent = PLACES.find(p => p.id === at)!.told; },
      lost: () => flat('마을 그림이 멈췄어요', '다시 열어 보거나, 쉬운 화면에서 한 줄을 쓸 수 있어요.', true),
    });
  } catch (e) { console.error(e); return flat('마을을 열지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요. 한 줄 쓰기는 쉬운 화면에서도 할 수 있어요.', true); }
  const v = village; v.still = calm.on; calm.onChange(() => { v.still = calm.on; }); new ResizeObserver(() => v.resize()).observe(stage);
  void import('./examples').then(e => e.examples()).then(sheets => v.add(sheets, { place: 'study', press: readAfterPress })).catch(console.error);        // the button leads to the same words
  controls(v); show(here); page.removeAttribute('aria-busy'); if (here === 'gate') v.greet();
}

function controls(v: Village) {
  const place = (e: PointerEvent) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const; };
  // a press sends the sheep there; held down and moved, it follows the finger
  let finger: number | undefined, last = 0, from = [0, 0], dragged = false;
  stage.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button) return; finger = e.pointerId; from = [e.clientX, e.clientY]; dragged = false; last = e.timeStamp; stage.setPointerCapture(e.pointerId); if (!v.still) v.press(...place(e)); });
  stage.addEventListener('pointermove', e => {
    if (e.pointerId !== finger) return; dragged ||= Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8;
    if (dragged && !v.still && e.timeStamp - last > 90) { last = e.timeStamp; v.press(...place(e), true); }
  });
  const up = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = undefined; if (e.type === 'pointerup' && (dragged || v.still)) v.press(...place(e), dragged); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

  const held = new Set<string>(), arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const steer = () => { let [x, z] = [0, 0]; for (const k of held) { x += arrows[k][0]; z += arrows[k][1]; } v.steer(x, z); };
  addEventListener('keydown', e => { if (!(e.key in arrows) || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return; e.preventDefault(); if (held.has(e.key) && !v.still) return; held.add(e.key); steer(); });
  addEventListener('keyup', e => { if (held.delete(e.key)) steer(); }); addEventListener('blur', () => { if (held.size) { held.clear(); steer(); } });
}
open();

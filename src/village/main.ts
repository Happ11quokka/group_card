// The page around the village: the place buttons, what can be done at each place, keys and fingers, and what is said to those who do not see it.
import { beside } from '../beside';
import { Calm } from '../calm';
import { changes } from '../changes/list';
import type { State } from '../shared/api';
import { getState } from '../shared/client';
import { PLACES, type PlaceId } from './plan';
import { MOST } from './strings';
import type { Village } from './village';

/** Something to do at a place. The page shows a real button for it while the sheep is there: a link with `href`, otherwise it does `run`. */
export interface Deed { label: string; href?: string; run?(): void }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const page = $('village'), stage = $('stage'), canvas = $<HTMLCanvasElement>('scene'), status = $('status'), calm = new Calm();
let village: Village | undefined;
/** /village/#yard begins in the yard: for whoever comes back from something that was there */
let here: PlaceId = PLACES.find(p => `#${p.id}` === location.hash)?.id ?? 'gate';

const enter: Deed = { label: '마당으로 들어가기', run: () => village?.go('yard') };
const deeds: Record<PlaceId, Deed[]> = { gate: [enter], yard: [], study: [] };
/** Gives a place something to do, the most important first. */
export function offer(place: PlaceId, ...now: Deed[]) { deeds[place] = now; if (place === here) showDeed(); }

// what has changed, on the wall of the study: read here, not off the wall
const readings = $<HTMLDialogElement>('readings'); $('examples').append(...changes('h3'));
$('readings-close').onclick = () => readings.close(); readings.addEventListener('pointerdown', e => { if (beside(readings, e)) readings.close(); });      // beside the paper
const read = () => { if (!readings.open) readings.showModal(); };
deeds.study = [{ label: '바뀐 일 읽기', run: read }];
let walking = false;
function showDeed() {
  const now = walking ? [] : deeds[here], box = $('deed'), held = box.contains(document.activeElement); box.hidden = !now.length;
  box.replaceChildren(...now.map(deed => {
    const button = document.createElement(deed.href ? 'a' : 'button'); button.textContent = deed.label;
    if (button instanceof HTMLAnchorElement) button.href = deed.href!; else { button.type = 'button'; button.addEventListener('click', () => deed.run?.()); } return button;
  }));
  if (held) box.querySelector<HTMLElement>('a, button')?.focus();
  $('hint').hidden ||= here === 'yard'; showLanterns();
}
function showLanterns() { $('lanterns').hidden = walking || here !== 'yard' || !state; if (state) $('lanterns').textContent = lit(state); tighten(); }
/** Very large letters on a small window: everything a little smaller, so that what is above and below do not meet. */
function tighten() { page.classList.remove('tight'); page.classList.toggle('tight', page.querySelector('header')!.getBoundingClientRect().bottom + 8 > $('foot').getBoundingClientRect().top); }

// What people have made together: the folding screens and a lantern for every 나도요. All of it is said in words as well.
let state: State | undefined;
const number = (n: number) => n.toLocaleString('ko');
/** `?from=village` opens the doors on the way in, and is gone from the address at once (src/together/main.ts) */
const toWall = (screen?: number) => `/wall/?${screen ? `screen=${screen}&` : ''}from=village`;
/** The address follows the sheep: whoever leaves for any page and comes back with the button of the browser stands where he was. */
const keepPlace = () => { if (location.hash.slice(1) !== here) history.replaceState(history.state, '', `#${here}`); };
const lit = ({ metoo }: State) => !metoo ? '글에 ‘나도요’를 누르면 초롱이 켜져요' : metoo > MOST ? `‘나도요’ ${number(metoo)}개. 초롱은 ${number(MOST)}개까지 켜져요` : `‘나도요’ ${number(metoo)}개만큼 초롱이 켜졌어요`;
/** What a screen reader hears of it on arrival. */
function made(at: PlaceId) {
  if (!state) return ''; const full = state.full.length;
  if (at === 'gate') return full ? ` 대문 옆에 다 채운 병풍 ${number(full)}개가 서 있어요.` : '';
  if (at !== 'yard') return '';
  return ` ${state.lines ? `지금까지 모두의 한 줄 ${number(state.lines)}개가 붙었어요.` : '병풍에는 아직 글이 없어요. 첫 한 줄을 기다려요.'} ${state.metoo ? '' : '청사초롱은 아직 켜지지 않았어요. '}${lit(state)}.`;
}
const told = (at: PlaceId) => PLACES.find(p => p.id === at)!.told + made(at);
const full = $<HTMLDialogElement>('full'); $('full-close').onclick = () => full.close(); full.addEventListener('pointerdown', e => { if (beside(full, e)) full.close(); });
function know(now: State) {
  const all = [...now.full].reverse(), n = all.length, other = String(now.full) !== String(state?.full ?? []); state = now; showLanterns();
  if (other) {                                               // otherwise the buttons stay as they are: somebody may just be pressing one
    $('full-list').replaceChildren(...all.map(screen => { const li = document.createElement('li'), a = document.createElement('a'); a.href = toWall(screen); a.textContent = `${screen}번째 병풍`; li.append(a); return li; }));
    offer('gate', enter, ...n ? [{ label: '다 채운 병풍 보기', ...n > 1 ? { run: () => full.showModal() } : { href: toWall(all[0]) } }] : []);
  }
  if (status.textContent && !walking) status.textContent = told(here);                         // it came late, or has changed since somebody was told
}
offer('yard', { label: '함께 쓰는 병풍 보기', href: toWall() });

const buttons = PLACES.map(({ id, name }) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.addEventListener('click', () => village?.go(id)); $('places').append(b); return b;
});
function show(at: PlaceId, away = false) { here = at; walking = away; buttons.forEach((b, i) => { if (!away && PLACES[i].id === at) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current'); }); showDeed(); }

/** ends when there is no picture any more: the page that takes its place is scrolled with the same keys */
const steering = new AbortController();
function flat(title: string, text: string, again = false) {
  steering.abort();
  readings.close(); full.close(); village?.close(); village = undefined; page.removeAttribute('aria-busy'); page.classList.add('flat'); $('fallback-title').textContent = title; $('fallback-text').textContent = text; $('fallback').hidden = false;
  $('retry').hidden = !again; $('retry').onclick = () => location.reload();
}
const has3d = () => { try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } };

async function open() {
  const asked = getState().catch(e => { console.warn(e); return undefined; });
  if (!has3d()) return flat('이 기기에서는 마을을 걸을 수 없어요', '걱정하지 마세요. 한 줄 쓰기와 읽기는 쉬운 화면에서 모두 할 수 있어요.');
  const light = Math.min(innerWidth, innerHeight) < 600 || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900);
  try {
    const { Village } = await import('./village');
    village = await Village.open(canvas, light, here, {
      leaves(to) {
        $('hint').hidden = true; if (to && $('deed').contains(document.activeElement)) buttons[PLACES.findIndex(p => p.id === to)].focus();              // its button goes away
        show(here, true); if (to) status.textContent = `${PLACES.find(p => p.id === to)!.towards} 가고 있어요.`;
      },
      stands(at, asked) { $('hint').hidden = true; const moved = at !== here; show(at); if (asked || moved) { keepPlace(); status.textContent = told(at); } },
      lost: () => flat('마을 그림이 멈췄어요', '다시 열어 보거나, 쉬운 화면에서 한 줄을 쓸 수 있어요.', true),
    });
  } catch (e) { console.error(e); return flat('마을을 열지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요. 한 줄 쓰기는 쉬운 화면에서도 할 수 있어요.', true); }
  const v = village; v.still = calm.on; calm.onChange(() => { v.still = calm.on; }); new ResizeObserver(() => v.resize()).observe(stage); new ResizeObserver(tighten).observe($('foot'));
  void import('./examples').then(e => e.examples()).then(sheets => v.add(sheets, { place: 'study', press: read })).catch(console.error);        // the button leads to the same words
  const things = await import('./stands').then(s => s.stands(v, { yard: () => location.assign(toWall()), full: n => location.assign(toWall(n)) })).catch(e => { console.error(e); return undefined; });       // without them the buttons still lead there
  const learn = (now: State | undefined, first = false) => { if (!now) return; const news = !!state && !first; know(now); things?.show(now, !news); };         // when the first question got no answer, nothing of what the second one tells has just happened
  void asked.then(now => learn(now, true));
  // somebody comes back to this page after having read there, and perhaps said 나도요
  const again = () => { if (document.visibilityState === 'visible') void getState().then(learn, () => {}); }; document.addEventListener('visibilitychange', again); addEventListener('pageshow', e => { if (e.persisted) again(); });
  controls(v); show(here); page.removeAttribute('aria-busy'); if (here === 'gate') v.greet();
}

function controls(v: Village) {
  const place = (e: PointerEvent) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const; };
  const { signal } = steering;
  // A press on the ground sends the sheep there; held down and moved, it follows the finger. What opens or leads away waits until the finger is up
  // again and has not moved: whoever leads the sheep may begin anywhere.
  let finger: number | undefined, last = 0, from = [0, 0], dragged = false, waits = false;
  stage.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button) return; finger = e.pointerId; from = [e.clientX, e.clientY]; dragged = false; last = e.timeStamp; stage.setPointerCapture(e.pointerId); waits = v.still || v.holds(...place(e)); if (!waits) v.press(...place(e)); }, { signal });
  stage.addEventListener('pointermove', e => {
    if (e.pointerId !== finger) return; dragged ||= Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 8;
    if (dragged && !v.still && e.timeStamp - last > 90) { last = e.timeStamp; v.press(...place(e), true); }
  }, { signal });
  const up = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = undefined; if (e.type === 'pointerup' && (dragged || waits)) v.press(...place(e), dragged); };
  stage.addEventListener('pointerup', up, { signal }); stage.addEventListener('pointercancel', up, { signal });

  const held = new Set<string>(), arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const steer = () => { let [x, z] = [0, 0]; for (const k of held) { x += arrows[k][0]; z += arrows[k][1]; } v.steer(x, z); };
  addEventListener('keydown', e => { if (!(e.key in arrows) || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return; e.preventDefault(); if (held.has(e.key) && !v.still) return; held.add(e.key); steer(); }, { signal });
  addEventListener('keyup', e => { if (held.delete(e.key)) steer(); }, { signal }); addEventListener('blur', () => { if (held.size) { held.clear(); steer(); } }, { signal });
}
open();

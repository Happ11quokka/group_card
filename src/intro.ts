// The opening: the door of a hanok, seen from inside, opens at sunrise, and one walks through it to the wall.
//
// It is not a film but the approved picture itself, cut into room and door leaves (assets-src/pack-intro.py) and moved by the
// browser. So the wall behind the door is the real one, there is no cut where the opening ends, and it plays where phones
// refuse to start a video. Only `transform` and `opacity` change: that runs smoothly while the page is still putting up paper.
//
// It never holds anybody up: seen once, it does not come again; whoever does not want it touches it; and if its pictures
// are later than the wall, there is just the wall.
import './intro.css';

/** in pixels of the original picture, see pack-intro.py */
const DOOR = { top: 320, foot: 1220, left: 874, middle: 1280, right: 1687 }, EYE = { x: 1280, y: 830 }, FLOOR = 1236;
/** how far the visitor stands from the door */
const AWAY = 1800;
const ROOMS = {
  wide: { x: 0, y: 0, w: 2560, h: 1440 },
  tall: { x: 840, y: -210, w: 880, h: 1920 },
};
/** in ms from the first picture */
const TIME = { open: 600, swing: 2100, walk: 1500, over: 4000, clear: 2400, late: 900, brief: 260 };
/** The leaves are hinged at the outer edge and swing outwards, away from the room, as yeodaji doors of a hanok do; almost all the way round. */
const WIDE_OPEN = 118;
/** the pictures may be this late, no more */
const PATIENCE = 2500;
const KEY = 'saehae-hanjul:intro';

const seen = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* then it is shown again next time */ } };
const picture = async (name: string) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}intro/${name}.webp`; await i.decode(); return i.src; };

export class Intro {
  private box?: HTMLElement; private runs: Animation[] = []; private wall = false; private timers: number[] = [];
  private opened = false; private since = 0;

  /** `arrive`: the wall can be seen through the light from now on and has `ms` until it stands there alone */
  constructor(private app: HTMLElement, private arrive: (ms: number) => void) {}

  /** Shows the opening, unless there is a reason not to. */
  async play() {
    if (seen() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shape = innerWidth / innerHeight < 0.85 ? 'tall' : 'wide';
    let late = false; const timer = setTimeout(() => { late = true; }, PATIENCE);
    try {
      const [room, light, left, right] = await Promise.all([`room-${shape}`, `light-${shape}`, 'leaf-left', 'leaf-right'].map(picture));
      if (!late && !this.wall) this.show(shape, { room, light, left, right });
    } catch { /* no pictures, no opening */ } finally { clearTimeout(timer); }
  }

  /** The wall is up. From now on the opening may let it be seen. */
  ready() { this.wall = true; if (this.opened) this.clear(performance.now() - this.since > TIME.over ? TIME.late : TIME.clear); }

  private show(shape: keyof typeof ROOMS, src: Record<'room' | 'light' | 'left' | 'right', string>) {
    const box = this.box = document.createElement('section'), room = ROOMS[shape];
    box.className = 'intro'; box.setAttribute('aria-label', '여는 장면. 한옥 문이 열리고 새해 첫 햇살이 들어와요.');
    box.innerHTML = `<div class="intro-sky"></div>
      <div class="intro-eye"><div class="intro-walk"><i class="intro-leaf" data-part="left"></i><i class="intro-leaf" data-part="right"></i><i data-part="room"></i><i data-part="light"></i></div></div>
      <div class="intro-dusk"></div><div class="intro-glare"></div><p class="intro-wait">종이를 붙이고 있어요</p><div class="intro-buttons"><button type="button" class="plain" id="intro-skip">건너뛰기</button></div>`;
    const part = (name: string) => box.querySelector<HTMLElement>(`[data-part=${name}]`)!, all = <T extends HTMLElement>(q: string) => box.querySelector<T>(q)!;
    for (const [name, url] of Object.entries(src)) part(name).style.backgroundImage = `url('${url}')`;
    const place = () => {
      // fills the screen; the eye stays in the middle as far as the picture reaches
      const k = Math.max(innerWidth / room.w, innerHeight / room.h), keep = (v: number, size: number, screen: number) => Math.min(0, Math.max(screen - size, v));
      const x0 = keep(innerWidth / 2 - (EYE.x - room.x) * k, room.w * k, innerWidth), y0 = keep(innerHeight * 0.5 - (EYE.y - room.y) * k, room.h * k, innerHeight);
      const put = (name: string, x: number, y: number, w: number, h: number) => { part(name).style.cssText += `;left:${x0 + (x - room.x) * k}px;top:${y0 + (y - room.y) * k}px;width:${w * k}px;height:${h * k}px`; };
      put('room', room.x, room.y, room.w, room.h); put('light', room.x, FLOOR, room.w, room.y + room.h - FLOOR); 
      put('left', DOOR.left, DOOR.top, DOOR.middle - DOOR.left, DOOR.foot - DOOR.top); put('right', DOOR.middle, DOOR.top, DOOR.right - DOOR.middle, DOOR.foot - DOOR.top);
      box.style.cssText = `--x:${x0 + (EYE.x - room.x) * k}px;--y:${y0 + (EYE.y - room.y) * k}px;--away:${AWAY * k}px`;
      return AWAY * k;
    };
    const away = place(); addEventListener('resize', place); 
    part('left').style.transformOrigin = '0 50%'; part('right').style.transformOrigin = '100% 50%';

    const run = (e: HTMLElement, frames: Keyframe[], o: KeyframeAnimationOptions) => { const a = e.animate(frames, { fill: 'both', ...o }); this.runs.push(a); return a; };
    const swing = { delay: TIME.open, duration: TIME.swing, easing: 'cubic-bezier(.45,.02,.3,1)' };
    // two hands, so the leaves are not exactly in step
    run(part('left'), [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${WIDE_OPEN}deg)` }], swing);
    run(part('right'), [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${-WIDE_OPEN}deg)` }], { ...swing, delay: TIME.open + 110 });
    run(all('.intro-dusk'), [{ opacity: 0.34 }, { opacity: 0 }], { duration: TIME.open + TIME.swing * 0.7, easing: 'ease-in-out' });
    run(part('light'), [{ opacity: 0 }, { opacity: 1 }], { delay: TIME.open + 200, duration: TIME.swing * 0.6, easing: 'ease-in-out' });
    run(all('.intro-walk'), [{ transform: 'translateZ(1px)' }, { transform: `translateZ(${away * 0.93}px)` }], { delay: TIME.walk, duration: TIME.over - TIME.walk, easing: 'cubic-bezier(.5,0,.7,.7)' });
    run(all('.intro-glare'), [{ opacity: 0 }, { opacity: 0.5, offset: 0.45 }, { opacity: 0.85 }], { delay: TIME.open + 100, duration: TIME.over - TIME.open - 500, easing: 'ease-in-out' });
    run(all('.intro-eye'), [{ opacity: 1 }, { opacity: 0 }], { delay: TIME.over - 550, duration: 550, easing: 'ease-in' });

    run(all('.intro-wait'), [{ opacity: 0 }, { opacity: 1 }], { delay: TIME.over, duration: 400 });          // a slow phone: the light stays until the wall is there
    all('#intro-skip').onclick = () => this.skip(); box.onclick = e => { if (!(e.target as HTMLElement).closest('.intro-buttons')) this.skip(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') this.skip(); }; addEventListener('keydown', key);
    this.since = performance.now(); remember(); this.app.classList.add('arriving'); this.stage.inert = true; this.app.append(box);
    this.undo = () => { removeEventListener('resize', place); removeEventListener('keydown', key); };
    this.timers.push(window.setTimeout(() => { this.opened = true; if (this.wall) this.clear(TIME.clear); }, TIME.walk + 200));
  }

  private undo = () => {};
  private get stage() { return this.app.querySelector<HTMLElement>('.stage')!; }

  /** The light gives way to the wall. */
  private clear(ms: number) {
    if (!this.box) return;
    const out = (q: string, o: KeyframeAnimationOptions) => this.box!.querySelector(q)!.animate([{ opacity: getComputedStyle(this.box!.querySelector(q)!).opacity }, { opacity: 0 }], { fill: 'both', duration: ms, easing: 'ease-in-out', ...o });
    out('.intro-sky', {}); out('.intro-glare', { delay: ms * 0.5, duration: ms * 0.5 }); out('.intro-buttons', { delay: ms * 0.7, duration: ms * 0.3 });
    this.box.querySelector('.intro-wait')!.remove();
    this.arrive(ms);
    this.timers.push(window.setTimeout(() => this.end(), ms));
  }

  /** At once, whatever is there: the wall, or the page that is still getting ready. */
  skip() {
    const { box } = this; if (!box) return;
    box.style.pointerEvents = 'none';
    box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TIME.brief, fill: 'both' }).onfinish = () => box.remove();
    this.end(false);
  }

  private end(away = true) {
    const { box } = this; if (!box) return;
    this.box = undefined; this.timers.forEach(clearTimeout); this.undo();
    const inside = box.contains(document.activeElement);
    if (away) box.remove();
    this.stage.inert = false; this.app.classList.remove('arriving');
    if (inside) this.stage.focus({ preventScroll: true });
  }
}

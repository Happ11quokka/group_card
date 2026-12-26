// The opening: the door of a hanok, seen from inside, opens at sunrise, and one walks through it to the wall.
//
// A film shows how the doors open. It lies over the same room made of parts (assets-src/pack-intro.py): the picture with a hole,
// and the two leaves. When the film ends, the parts stand exactly as in its last frame, it fades, and the way through the door goes
// on with them. So the wall behind the door is the real one and there is no cut. Where the film is late, broken or refused, as by
// phones that save power, the leaves are swung by the browser instead. Only `transform` and `opacity` change: that runs smoothly
// while the page is still putting up paper.
//
// It never holds anybody up: seen once, it does not come again; whoever does not want it touches it; and if its pictures
// are later than the wall, there is just the wall. Only on the way from the village to the public wall it is the door one has just
// pressed, so there it opens every time (`always`).
import './intro.css';

/** in pixels of the original picture, see pack-intro.py */
const DOOR = { top: 320, foot: 1220, left: 874, middle: 1280, right: 1687 }, EYE = { x: 1280, y: 830 }, FLOOR = 1236;
/** how far the visitor stands from the door */
const AWAY = 1800;
const ROOMS = {
  wide: { x: 0, y: 0, w: 2560, h: 1440 },
  tall: { x: 840, y: -210, w: 880, h: 1920 },
};
/** Part of the original picture that the film shows, and how long it runs, see pack-intro.py. */
const FILMS = { wide: { x: 0, y: 0, w: 2560, h: 1440 }, tall: { x: 840, y: 47.8, w: 880, h: 1564.4 } }, FILM = 2.6;
/** in ms from the moment the doors begin to move */
const TIME = { open: 600, swing: 2100, walk: 1500, through: 2300, clear: 2200, late: 900, brief: 260 };
/** the film may keep the closed doors waiting this long */
const CURTAIN = 900;
/** whatever happens, the wall is free this long after it is up */
const LONGEST = 8000;
/** The leaves are hinged at the outer edge and swing outwards, away from the room, as yeodaji doors of a hanok do; almost all the way round; in the film not quite as far. */
const WIDE_OPEN = 118, FILM_OPEN = 82;
/** the pictures may be this late, no more */
const PATIENCE = 2500;
const KEY = 'saehae-hanjul:intro';

const seen = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* then it is shown again next time */ } };
const picture = async (name: string) => { const i = new Image(); i.src = `${import.meta.env.BASE_URL}intro/${name}.webp`; await i.decode(); return i.src; };

export class Intro {
  private box?: HTMLElement; private wall = false; private timers: number[] = [];
  private opened = false; private late = 0; private unwanted = false;

  /** `arrive`: the wall can be seen through the light from now on and has `ms` until it stands there alone */
  constructor(private app: HTMLElement, private calm: () => boolean, private arrive: (ms: number) => void, private always = false) {
    let begin = () => {}; this.begun = new Promise(done => { begin = done; }); this.begin = begin;
  }

  /** The doors are moving, or there is no opening. Until then heavy work should wait a moment: on a phone it would keep the film from starting. */
  readonly begun: Promise<void>; private begin: () => void;

  /** Shows the opening, unless there is a reason not to. */
  async play() { if (!await this.prepare()) this.begin(); }

  /** true: it is on the screen */
  private async prepare() {
    if ((!this.always && seen()) || this.calm()) return false;
    const shape = innerWidth / innerHeight < 0.85 ? 'tall' : 'wide';
    let late = false; const timer = setTimeout(() => { late = true; }, PATIENCE);
    const film = this.film(shape); film.catch(() => {});
    try {
      const [room, light, left, right] = await Promise.all([`room-${shape}`, `light-${shape}`, 'leaf-left', 'leaf-right'].map(picture));
      if (late || this.wall || this.unwanted) return false;
      this.show(shape, { room, light, left, right }, film); return true;
    } catch { return false; /* no pictures, no opening */ } finally { clearTimeout(timer); }
  }

  /** The film, ready to play. Fetched as a whole, so that it also plays from servers that do not answer range requests. */
  private async film(shape: keyof typeof ROOMS): Promise<HTMLVideoElement> {
    const r = await fetch(`${import.meta.env.BASE_URL}intro/door-${shape}.mp4`); if (!r.ok) throw new Error(`${r.status}`);
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(await r.blob()) });
    v.className = 'intro-film'; v.setAttribute('aria-hidden', 'true');
    // the whole file is here, so its first picture is enough; phones do not get any further before it plays
    await new Promise((done, no) => { v.onloadeddata = done; v.onerror = no; v.load(); });
    return v;
  }

  /** The wall is up. From now on the opening may let it be seen. */
  ready() {
    this.wall = true; this.timers.push(window.setTimeout(() => this.skip(), LONGEST));
    if (this.opened) this.clear(performance.now() > this.late ? TIME.late : TIME.clear);
  }

  private show(shape: keyof typeof ROOMS, src: Record<'room' | 'light' | 'left' | 'right', string>, coming: Promise<HTMLVideoElement>) {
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
      Object.assign(this.screen, { shape, x: x0 - room.x * k, y: y0 - room.y * k, k }); this.fit();
      const put = (name: string, x: number, y: number, w: number, h: number) => { part(name).style.cssText += `;left:${x0 + (x - room.x) * k}px;top:${y0 + (y - room.y) * k}px;width:${w * k}px;height:${h * k}px`; };
      put('room', room.x, room.y, room.w, room.h); put('light', room.x, FLOOR, room.w, room.y + room.h - FLOOR); 
      put('left', DOOR.left, DOOR.top, DOOR.middle - DOOR.left, DOOR.foot - DOOR.top); put('right', DOOR.middle, DOOR.top, DOOR.right - DOOR.middle, DOOR.foot - DOOR.top);
      box.style.cssText = `--x:${x0 + (EYE.x - room.x) * k}px;--y:${y0 + (EYE.y - room.y) * k}px;--away:${AWAY * k}px`;
    };
    place(); addEventListener('resize', place);
    part('left').style.transformOrigin = '0 50%'; part('right').style.transformOrigin = '100% 50%';

    all('#intro-skip').onclick = () => this.skip(); box.onclick = e => { if (!(e.target as HTMLElement).closest('.intro-buttons')) this.skip(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') this.skip(); }; addEventListener('keydown', key);
    if (!this.always) remember(); this.app.classList.add('arriving'); this.stage.inert = true; this.app.append(box);
    this.undo = () => { removeEventListener('resize', place); removeEventListener('keydown', key); };
    // the closed doors are there; the film has a moment to take over from them
    const patience = () => new Promise<undefined>(done => setTimeout(done, CURTAIN));
    void Promise.race([coming.catch(() => undefined), patience()]).then(async film => {
      if (film && this.box === box) {
        this.reel = film; this.fit(); all('.intro-eye').after(film);
        // refused, or no answer at all: some browsers leave the question open
        const plays = await Promise.race([film.play().then(() => true, () => false), patience()]);
        if (!plays) { film.pause(); film.remove(); film = undefined; }
      }
      if (this.box === box) this.open(film);
      this.begin();
    });
  }

  private reel?: HTMLVideoElement; private screen = { shape: 'wide' as keyof typeof ROOMS, x: 0, y: 0, k: 1 };
  /** The film lies exactly over the part of the room that it shows. */
  private fit() {
    const { shape, x, y, k } = this.screen, f = FILMS[shape]; if (!this.reel) return;
    this.reel.style.cssText = `left:${x + f.x * k}px;top:${y + f.y * k}px;width:${f.w * k}px;height:${f.h * k}px`; this.reel.classList.toggle('soft', shape === 'tall');
  }

  /** The doors open, in the film or by themselves, and one walks through. */
  private open(film?: HTMLVideoElement) {
    const box = this.box!, all = (q: string) => box.querySelector<HTMLElement>(q)!, { open, swing } = TIME;
    const run = (e: HTMLElement, frames: Keyframe[], o: KeyframeAnimationOptions) => e.animate(frames, { fill: 'both', ...o }), left = all('[data-part=left]'), right = all('[data-part=right]');
    run(all('.intro-dusk'), [{ opacity: 0.34 }, { opacity: 0 }], { duration: open + swing * 0.7, easing: 'ease-in-out' });
    run(all('[data-part=light]'), [{ opacity: 0 }, { opacity: 1 }], { delay: open + 200, duration: swing * 0.6, easing: 'ease-in-out' });
    if (film) {
      left.style.transform = `rotateY(${FILM_OPEN}deg)`; right.style.transform = `rotateY(${-FILM_OPEN}deg)`;
      // not by the clock: only its last frame is the same as what lies below. Should it get stuck, it goes on all the same.
      let gone = false; const over = () => { if (gone || this.box !== box) return; gone = true; run(film, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 }); this.walk(run, 0, true); };
      film.onended = over; film.onerror = over; this.timers.push(window.setTimeout(over, FILM * 1000 + 700));
      return;
    }
    // two hands, so the leaves are not exactly in step
    const how = { delay: open, duration: swing, easing: 'cubic-bezier(.45,.02,.3,1)' };
    run(left, [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${WIDE_OPEN}deg)` }], how);
    run(right, [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${-WIDE_OPEN}deg)` }], { ...how, delay: open + 110 });
    this.walk(run, TIME.walk, false);
  }

  /** Through the door, beginning `delay` ms from now. */
  private walk(run: (e: HTMLElement, frames: Keyframe[], o: KeyframeAnimationOptions) => Animation, delay: number, filmed: boolean) {
    const all = (q: string) => this.box!.querySelector<HTMLElement>(q)!, over = delay + TIME.through;
    run(all('.intro-walk'), [{ transform: 'translateZ(1px)' }, { transform: `translateZ(${AWAY * this.screen.k * 0.93}px)` }], { delay, duration: TIME.through, easing: 'cubic-bezier(.5,0,.7,.7)' });
    // the last picture of the film has some glare already
    if (filmed) run(all('.intro-glare'), [{ opacity: 0 }, { opacity: 0.22, offset: 0.12 }, { opacity: 0.85 }], { duration: over });
    else run(all('.intro-glare'), [{ opacity: 0 }, { opacity: 0.5, offset: 0.45 }, { opacity: 0.85 }], { delay: TIME.open + 100, duration: over - TIME.open - 500, easing: 'ease-in-out' });
    run(all('.intro-eye'), [{ opacity: 1 }, { opacity: 0 }], { delay: over - 550, duration: 550, easing: 'ease-in' });
    run(all('.intro-wait'), [{ opacity: 0 }, { opacity: 1 }], { delay: over, duration: 400 });          // a slow phone: the light stays until the wall is there
    this.late = performance.now() + over;
    this.timers.push(window.setTimeout(() => { this.opened = true; if (this.wall) this.clear(TIME.clear); }, delay + 100));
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

  /** At once, whatever is there: the wall, or the page that is still getting ready. Before it is on the screen: it does not come at all. */
  skip() {
    this.unwanted = true;
    const { box } = this; if (!box) return;
    box.style.pointerEvents = 'none';
    box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TIME.brief, fill: 'both' }).onfinish = () => box.remove();
    this.end(false);
  }

  private end(away = true) {
    const { box } = this; if (!box) return;
    this.box = undefined; this.timers.forEach(clearTimeout); this.undo(); this.begin();
    if (this.reel) { const { src } = this.reel; this.reel.pause(); setTimeout(() => URL.revokeObjectURL(src), 1000); this.reel = undefined; }
    const inside = box.contains(document.activeElement);
    if (away) box.remove();
    this.stage.inert = false; this.app.classList.remove('arriving');
    if (inside) this.stage.focus({ preventScroll: true });
  }
}

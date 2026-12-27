// Pictures that move: plays a video into the place where the paintings are, so that the paper itself changes colour.
// One video element for the whole page, with all six panels in it. In front of the whole folding screen it runs from
// beginning to end and the movement wanders from panel to panel; in front of one panel only the part of that panel runs.
// Whatever goes wrong here, the still paintings simply stay.
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, VideoTexture } from 'three';
import type { Camera } from './camera';
import type { PanelInfo } from './data/panels';
import type { Wall } from './wall/wall';

/** The browser reports every new frame of a video. Where it does not, the wall is drawn all the time while it plays. */
const REPORTS = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

/** still painting <-> clip, in ms. Both show the same picture at that moment, this only hides differences between decoders. */
const FADE = 350;
/** the pictures rest between two passes */
const PAUSE = 2600;
/** before the picture one has just turned to begins: the one that was moving fades back first */
const TURN = 420;
/** a panel is still again this long before its part ends, in s: arriving that late one gets it from the start */
const LATE = 1.5;
const WHOLE = -1;

export class Motion {
  /** how often the pictures in front have gone through their movement since they were woken */
  passes = 0;
  private video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
  private texture?: VideoTexture;
  private loading = false; private ready = false; private primed = false; private failed = false;
  private awake = false; private seen = false; private shown = false;      // wanted, in view, first frame is there
  private watching = false; private front = WHOLE;                         // the panel one stands in front of, or the whole screen
  private amounts: number[]; private back = false; private rest = 0; private jump?: number;      // where the video has to go before it runs on

  constructor(private wall: Wall, private panels: PanelInfo[], private film: string, private calm: () => boolean, private changed: () => void) {
    const { video } = this;
    this.amounts = panels.map(() => 0);
    video.addEventListener('loadeddata', () => { this.ready = true; this.go(); });
    video.addEventListener('error', () => { if (video.src) this.fail(); });
    video.addEventListener('ended', () => this.over());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.video.pause(); else this.go(); });
    // Phones that save power only play after a touch: every touch while the clip is waiting counts.
    document.addEventListener('click', () => {
      if (!this.ready || this.primed || this.awake) return;
      this.primed = true;
      video.play().then(() => { if (!this.awake) { video.pause(); this.jump ??= 0; } }, () => { this.primed = false; });
    }, true);
  }

  /** true once the paper follows the clip */
  get running() { return this.shown; }
  /** true if the video could not be loaded or played; the next `prepare` tries again */
  get broken() { return this.failed; }

  /** Fetches the video. Call it early. */
  prepare() {
    if (this.loading || this.calm()) return;
    this.loading = true; this.failed = false;
    // as a whole, so that it also plays from servers that do not answer range requests
    fetch(this.film).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.blob(); })
      .then(b => { this.video.src = URL.createObjectURL(b); this.video.load(); }).catch(() => this.fail());
  }

  /**
   * From now on the pictures move whenever one looks at them, beginning with this panel or, without one, with the first.
   * False: they must not or cannot move. Does nothing if they are awake.
   */
  wake(panel = WHOLE): boolean {
    if (this.calm() || this.failed) return false;
    if (this.awake) return true;
    this.prepare(); this.passes = 0; this.awake = true; this.front = panel;
    this.start(0); return true;
  }

  /** Back to the still pictures. */
  sleep() { this.awake = false; this.changed(); }

  /** The part in front begins, after a while. */
  private start(wait: number) {
    clearTimeout(this.rest); this.video.pause();
    this.jump = this.front === WHOLE ? 0 : this.panels[this.front].motion.from;
    this.rest = window.setTimeout(() => { this.rest = 0; this.go(); }, wait);
  }
  /** It has come to its end: first and last frame are the painting, so going back does not show. */
  private over() { this.passes++; this.start(PAUSE); this.changed(); }

  /** One turns to another panel, or steps back to see all of them. */
  private turn(to: number) {
    this.front = to; if (!this.awake) return;
    const { video } = this;
    if (to === WHOLE) {                                      // it runs on from where it is, and all others join in
      if (video.ended) this.jump = 0;                        // after the usual rest
      else { clearTimeout(this.rest); this.rest = 0; this.jump = undefined; }
      this.go(); return;
    }
    const { from, to: end } = this.panels[to].motion, t = video.currentTime;
    if (this.rest || t < from || t > end - LATE) this.start(TURN);
  }

  private go() {
    const { video } = this;
    if (!this.ready || !this.awake || !this.seen || this.rest || document.hidden || !video.paused) return;
    if (!this.texture) {
      const t = this.texture = new VideoTexture(video);
      t.colorSpace = NoColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
      this.panels.forEach((p, i) => this.wall.setMotion(i, t, p.motion.crop));
    }
    if (this.jump !== undefined) { if (Math.abs(video.currentTime - this.jump) > 0.02) video.currentTime = this.jump; this.jump = undefined; }
    this.watch();
    video.play().catch(e => { if ((e as DOMException).name !== 'AbortError') this.fail(); });
  }

  /** Draws again whenever the clip has a new frame. */
  private watch() {
    if (!REPORTS || this.watching) return;
    this.watching = true;
    const { video } = this, frame = () => { this.shown = true; this.changed(); if (this.watching) video.requestVideoFrameCallback(frame); };
    video.requestVideoFrameCallback(frame);
  }

  private fail() {
    const { video } = this;
    clearTimeout(this.rest); this.rest = 0; this.watching = this.shown = this.ready = this.primed = this.loading = this.awake = false; this.amounts.fill(0);
    this.panels.forEach((_, i) => this.wall.setMotion(i));
    this.texture?.dispose(); this.texture = undefined;
    if (video.src) { video.pause(); URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.load(); }
    this.failed = true; this.changed();
  }

  /** True while the picture has to be drawn again without anything else changing. */
  tick(dt: number, camera: Camera): boolean {
    const { video, amounts } = this;
    // from close up the notes show their own colours, there is nothing to see of the picture
    this.seen = camera.far > 0.6;
    const back = camera.wide > 0.3; if (back && !this.back) this.prepare(); this.back = back;       // on the way to the whole screen
    const front = camera.wide > 0.4 ? WHOLE : camera.panel;
    if (front !== this.front && this.seen) this.turn(front);
    if (!this.loading) return false;
    const on = this.awake && this.seen && !this.calm();
    if (on) this.go();
    if (!REPORTS && !video.paused && video.currentTime > 0) this.shown = true;
    if (on && !this.rest && !video.paused && !video.seeking && this.front !== WHOLE && video.currentTime >= this.panels[this.front].motion.to - 0.02) this.over();
    // in front of one panel its neighbours keep still, also because the video may have to jump
    let open = false; const step = dt / FADE, waits = !!this.rest || video.seeking, t = video.currentTime;
    amounts.forEach((a, i) => {
      const { from, to: end } = this.panels[i].motion, halfway = waits && t > from + 0.1 && t < end - 0.1;
      const to = on && this.shown && (this.front === WHOLE || (this.front === i && !halfway)) ? 1 : 0;
      amounts[i] = a + Math.max(-step, Math.min(step, to - a)); this.wall.setAlive(i, amounts[i]); open ||= amounts[i] !== to;
    });
    if (!on && !open) {
      video.pause();
      if (!this.awake && this.shown) { clearTimeout(this.rest); this.rest = 0; this.shown = this.watching = false; }
    }
    return open || (!REPORTS && !video.paused);
  }
}

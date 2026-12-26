// Pictures that move: plays the clip of a panel into the place where its painting is, so that the paper itself changes
// colour. One video element for the whole page. Whatever goes wrong here, the still painting simply stays.
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, VideoTexture } from 'three';
import type { Camera } from './camera';
import type { PanelInfo } from './data/panels';
import type { Wall } from './wall/wall';

/** The browser reports every new frame of a video. Where it does not, the wall is drawn all the time while it plays. */
const REPORTS = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;

/** still painting <-> clip, in ms. Both show the same picture at that moment, this only hides differences between decoders. */
const FADE = 350;
/** the picture rests between two passes */
const PAUSE = 2600;

export class Motion {
  /** how often the clip has run to its end since it was woken */
  passes = 0;
  private video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
  private texture?: VideoTexture;
  private src = ''; private ready = false; private primed = false;
  private awake = false; private seen = false; private shown = false;      // wanted, in view, first frame is there
  private watching = false; private failed = false;
  private amount = 0; private rest = 0;

  constructor(private wall: Wall, private panels: PanelInfo[], private calm: () => boolean, private changed: () => void) {
    const { video } = this;
    video.addEventListener('loadeddata', () => { this.ready = true; this.go(); });
    video.addEventListener('error', () => { if (video.src) this.fail(); });
    video.addEventListener('ended', () => {
      this.passes++; this.changed();
      // first and last frame are the painting, so going back to the start does not show
      this.rest = window.setTimeout(() => { this.rest = 0; video.currentTime = 0; this.go(); }, PAUSE);
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.video.pause(); else this.go(); });
    // Phones that save power only play after a touch: every touch while the clip is waiting counts.
    document.addEventListener('click', () => {
      if (!this.ready || this.primed || this.awake) return;
      this.primed = true;
      video.play().then(() => { if (!this.awake) { video.pause(); video.currentTime = 0; } }, () => { this.primed = false; });
    }, true);
  }

  /** true once the paper follows the clip */
  get running() { return this.shown; }
  /** true if the clip could not be loaded or played; the next `prepare` tries again */
  get broken() { return this.failed; }

  /** Fetches the clip of a panel, if it has one. Call it early. */
  prepare(panel: number) {
    const src = this.panels[panel].motion?.src;
    if (!src || src === this.src || this.calm()) return;
    this.sleep(); this.unload(); this.src = src; this.failed = false;
    // as a whole, so that it also plays from servers that do not answer range requests
    fetch(src).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.blob(); })
      .then(b => { if (this.src === src) { this.video.src = URL.createObjectURL(b); this.video.load(); } }, () => { if (this.src === src) this.fail(); });
  }

  /** From now on the picture of this panel moves whenever one looks at it. False: it has no clip or must not move. */
  wake(panel: number): boolean {
    if (!this.panels[panel].motion || this.calm() || this.failed) return false;
    this.prepare(panel); this.passes = 0; this.awake = true;
    if (!this.rest && this.video.currentTime > 0 && !this.shown) this.video.currentTime = 0;
    this.go(); return true;
  }

  /** Back to the still picture. */
  sleep() { this.awake = false; this.changed(); }

  private go() {
    if (!this.ready || !this.awake || !this.seen || this.rest || document.hidden || !this.video.paused) return;
    if (!this.texture) {
      const t = this.texture = new VideoTexture(this.video);
      t.colorSpace = NoColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
      this.panels.forEach((p, i) => { if (p.motion?.src === this.src) this.wall.setMotion(i, t, p.motion.crop); });
    }
    this.watch();
    this.video.play().catch(e => { if ((e as DOMException).name !== 'AbortError') this.fail(); });
  }

  /** Draws again whenever the clip has a new frame. */
  private watch() {
    if (!REPORTS || this.watching) return;
    this.watching = true;
    const { video } = this, frame = () => { this.shown = true; this.changed(); if (this.watching) video.requestVideoFrameCallback(frame); };
    video.requestVideoFrameCallback(frame);
  }

  private fail() { this.unload(); this.failed = true; this.changed(); }
  private unload() {
    const { video } = this;
    clearTimeout(this.rest); this.rest = 0; this.watching = this.shown = this.ready = this.primed = false; this.src = ''; this.amount = 0;
    this.panels.forEach((_, i) => this.wall.setMotion(i));
    this.texture?.dispose(); this.texture = undefined;
    if (video.src) { video.pause(); URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.load(); }
  }

  /** True while the picture has to be drawn again without anything else changing. */
  tick(dt: number, camera: Camera): boolean {
    const { video } = this;
    if (!this.src) return false;
    // from close up the notes show their own colours, there is nothing to see of the picture
    this.seen = camera.far > 0.6 && this.panels.some((p, i) => p.motion?.src === this.src && (camera.wide > 0.1 || camera.panel === i));
    const on = this.awake && this.seen;
    if (on) this.go();
    if (!REPORTS && !video.paused && video.currentTime > 0) this.shown = true;
    const to = on && this.shown ? 1 : 0, step = dt / FADE;
    this.amount += Math.max(-step, Math.min(step, to - this.amount));
    this.panels.forEach((p, i) => { if (p.motion?.src === this.src) this.wall.setAlive(i, this.amount); });
    if (!on && !this.amount && !video.paused && this.awake) video.pause();
    if (!this.awake && !this.amount && this.shown) { video.pause(); clearTimeout(this.rest); this.rest = 0; this.shown = this.watching = false; }
    return this.amount !== to || (!REPORTS && !video.paused);
  }
}

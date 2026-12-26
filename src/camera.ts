// Camera: where the visitor stands in front of the wall. Knows nothing about WebGL;
// the wall and the text layer both read the current view from here.
//
// `h` is the height of the visible area in panel units, so a larger `h` means further away.

import { PANEL } from './layout';
import { BORDER, nearestPanel, panelArea, PITCH, TALL, type Arrangement } from './screen';

export interface View { x: number; y: number; h: number }
export interface Area { x: number; y: number; w: number; h: number }

/** starts and ends just as softly as `ease`, but does not rush in between */
const drift = (t: number) => { const s = t * t * (3 - 2 * t); return s * 0.65 + (1 - Math.cos(Math.PI * t)) / 2 * 0.35; };
const ease = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Space at the top and bottom of the screen that belongs to the title and the buttons, in CSS pixels: in front of one panel, and of the whole screen. */
export interface Insets { panel: Inset; whole: Inset }
export interface Inset { top: number; bottom: number }
/** What title and buttons take when nobody has measured both cases; on an upright phone `below` and `foot` more than that at the top and at the bottom. */
export const usual = (width: number, height: number, below = 0, foot = 0): Insets => { const i = width < 840 && height > 480 ? { top: 92 + below, bottom: 126 + foot } : { top: 26, bottom: 78 }; return { panel: i, whole: i }; };
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Three distances: reading notes, one panel, the whole folding screen. Zooming between them is continuous. */
export class Camera {
  view: View;
  /** set while something must stay in front of one panel: nobody gets further away than this */
  leash = Infinity;
  private flight?: { from: View; to: View; start: number; ms: number; slow: boolean };
  private glide = { x: 0, y: 0 };               // units per ms, after letting go

  /** `start` in wall coordinates; width and height of the canvas in CSS pixels; `insets`: what lies over it */
  constructor(public screen: Arrangement, start: { x: number; y: number }, public width: number, public height: number, private insets?: Insets) {
    this.view = { ...start, h: 1 };
    this.view = this.limit({ ...start, h: this.nearHeight });
  }

  /** distance at which notes are comfortable to read */
  get nearHeight() { return this.height / Math.max(this.width < 700 ? 185 : 250, this.height / 4.6); }
  /** distance at which one panel fits */
  get panelHeight() { return this.fitting(PITCH, TALL, 1.03, this.taken.panel); }
  /** distance at which the whole folding screen fits, with the hanging scrolls: as far away as one can go */
  get fitHeight() { return Math.max(this.panelHeight * 1.2, this.fitting(this.screen.whole.w, this.screen.whole.h, 1, this.taken.whole)); }
  get closestHeight() { return this.nearHeight * 0.55; }
  get pxPerUnit() { return this.height / this.view.h; }
  /** 0 = reading distance, 1 = one panel or further. Same meaning on every screen size. */
  get far() { return this.farAt(this.view.h); }
  /** 0 = one panel or closer, 1 = the whole folding screen */
  get wide() { return this.wideAt(this.view.h); }
  /** how much the screen stands in a zigzag: it is flat as long as one is close to a panel */
  get fold() { return smooth(clamp((this.wide - 0.15) / 0.85, 0, 1)); }
  /** where a flight is heading, or where the camera is */
  get goal(): View { return this.flight?.to ?? this.view; }
  /** the panel one is standing in front of */
  get panel() { return nearestPanel(this.screen, { x: this.view.x, y: this.view.y + this.shift(this.view.h) }); }

  private get taken() { return this.insets ?? usual(this.width, this.height); }
  private fitting(w: number, h: number, room: number, i: Inset) {
    return Math.max(h * room * this.height / Math.max(120, this.height - i.top - i.bottom), w * room * this.height / this.width);
  }
  private farAt(h: number) { return clamp(Math.log(h / this.nearHeight) / Math.log(this.panelHeight / this.nearHeight), 0, 1); }
  private wideAt(h: number) { return clamp(Math.log(h / this.panelHeight) / Math.log(this.fitHeight / this.panelHeight), 0, 1); }
  /** how far the middle of the free space lies above the middle of the canvas, in units */
  private shift(h: number) { const { panel, whole } = this.taken, up = (i: Inset) => (i.bottom - i.top) / 2, t = smooth(this.wideAt(h)); return (up(panel) + (up(whole) - up(panel)) * t) * h / this.height * smooth(this.farAt(h)); }

  /** The view of one panel, filling the free space. */
  panelView(i: number): View {
    const a = panelArea(this.screen, i), h = this.panelHeight;
    return { x: a.x + a.w / 2, y: a.y + a.h / 2 - this.shift(h), h };
  }
  wholeView(): View { const a = this.screen.whole, h = this.fitHeight; return { x: a.x + a.w / 2, y: a.y + a.h / 2 - this.shift(h), h }; }

  /** Turning a phone may rearrange the panels: one stays in front of the same spot of the same panel. */
  resize(width: number, height: number, screen = this.screen, insets = this.insets) {
    const at = this.wide > 0.98 ? 'whole' : this.far > 0.98 ? 'panel' : 'near', i = this.panel, px = this.pxPerUnit;
    const from = this.screen.panels[i], to = screen.panels[i];
    this.stop(); this.width = width; this.height = height; this.screen = screen; this.insets = insets;
    this.view = at === 'whole' ? this.wholeView() : at === 'panel' ? this.panelView(i)
      : this.limit({ x: this.view.x - from.x + to.x, y: this.view.y - from.y + to.y, h: height / px });
  }

  panBy(dx: number, dy: number) {
    this.stop();
    this.view = this.limit({ ...this.view, x: this.view.x - dx / this.pxPerUnit, y: this.view.y + dy / this.pxPerUnit });
  }

  /** factor > 1 moves back. The point under (px, py) stays where it is on screen. */
  zoomBy(factor: number, px = this.width / 2, py = this.height / 2) {
    this.stop();
    const h = clamp(this.view.h * factor, this.closestHeight, Math.min(this.fitHeight, this.leash));
    const ox = (px - this.width / 2) / this.height, oy = (this.height / 2 - py) / this.height;
    const v = { x: this.view.x + ox * (this.view.h - h), y: this.view.y + oy * (this.view.h - h), h };
    this.view = this.limit(factor > 1 && h <= this.panelHeight ? this.towardsPanel(v, Math.min(1, Math.log(factor) * 6)) : v);
  }

  /** One press of the plus or minus button. The way out stops at the panel and then at the whole screen. */
  step(out: boolean): View {
    const v = this.view, p = this.panelHeight;
    if (out) return v.h > p * 0.98 ? this.wholeView() : v.h * 1.6 > p * 0.85 ? this.panelView(this.panel) : this.towardsPanel({ ...v, h: v.h * 1.6 }, 1);
    return v.h > p * 1.02 ? this.panelView(this.panel) : { ...v, h: v.h / 1.6 };
  }

  get flying() { return !!this.flight; }

  /** ms = 0 jumps. `slow` is for long flights that are to be watched. Any pan or zoom by the visitor ends the flight at once. */
  flyTo(to: View, ms: number, slow = false) {
    this.stop(); to = this.limit(to);
    if (ms <= 0) this.view = to; else this.flight = { from: this.view, to, start: -1, ms, slow };
  }

  /** keep moving a little after a drag, velocity in pixels per ms */
  release(vx: number, vy: number) { this.glide = { x: -vx / this.pxPerUnit, y: vy / this.pxPerUnit }; }

  stop() { this.flight = undefined; this.glide = { x: 0, y: 0 }; }

  /** advance animations; true while something is still moving */
  tick(now: number, dt: number): boolean {
    const f = this.flight;
    if (f) {
      if (f.start < 0) f.start = now;
      const t = clamp((now - f.start) / f.ms, 0, 1), e = f.slow ? drift(t) : ease(t);
      const h = f.from.h * (f.to.h / f.from.h) ** e;
      const dh = f.to.h - f.from.h, k = Math.abs(dh) > f.from.h * 0.05 ? (h - f.from.h) / dh : e;
      this.view = this.limit({ x: f.from.x + (f.to.x - f.from.x) * k, y: f.from.y + (f.to.y - f.from.y) * k, h });
      if (t >= 1) this.flight = undefined;
      return true;
    }
    const g = this.glide;
    if (Math.hypot(g.x, g.y) * this.pxPerUnit > 0.02) {
      this.view = this.limit({ ...this.view, x: this.view.x + g.x * dt, y: this.view.y + g.y * dt });
      const drag = Math.exp(-dt / 260); g.x *= drag; g.y *= drag;
      return true;
    }
    return false;
  }

  /**
   * On the way out the panel one was reading comes into the middle of the picture. One may look a little past its
   * edge, so that zooming near it does not push the paper aside; at the distance of one panel nothing is left of that.
   */
  private towardsPanel(v: View, how: number): View {
    const a = panelArea(this.screen, nearestPanel(this.screen, v)), past = this.past(v.h), up = this.shift(v.h);
    const axis = (c: number, lo: number, size: number, seen: number) => {
      const slack = seen / 2 - BORDER - seen * past;
      return slack * 2 >= size ? lo + size / 2 : clamp(c, lo + slack, lo + size - slack);
    };
    const x = axis(v.x, a.x, a.w, v.h * this.width / this.height), y = axis(v.y + up, a.y, a.h, v.h) - up;
    return { x: v.x + (x - v.x) * how, y: v.y + (y - v.y) * how, h: v.h };
  }
  private past(h: number) { return 0.22 * (1 - this.farAt(h) ** 2); }

  private limit(v: View): View {
    const h = clamp(v.h, this.closestHeight, Math.min(this.fitHeight, this.leash)), { wall, whole, panels } = this.screen;
    const past = this.past(h), up = this.shift(h), home = smooth(this.wideAt(h));
    // One can walk along the wall and stand in front of every panel; further back everything moves to the middle.
    const axis = (c: number, lo: number, size: number, seen: number, stands: number[], middle: number) => {
      const slack = seen / 2 - seen * past, first = Math.min(...stands), last = Math.max(...stands);
      const from = Math.min(first, lo + slack), to = Math.max(last, lo + size - slack);
      return clamp(c, from + (middle - from) * home, to + (middle - to) * home);
    };
    return {
      x: axis(v.x, wall.x, wall.w, h * this.width / this.height, panels.map(p => p.x + PANEL.w / 2), whole.x + whole.w / 2),
      y: axis(v.y + up, wall.y, wall.h, h, panels.map(p => p.y + PANEL.h / 2), whole.y + whole.h / 2) - up, h,
    };
  }
}

/** Drag, wheel, pinch and keyboard on `el`. `changed` is called after every input, `tapped` after a short touch without movement. */
export function attachGestures(el: HTMLElement, camera: Camera, changed: () => void, calm: () => boolean, tapped?: (at: { x: number; y: number }) => void) {
  const fingers = new Map<number, { x: number; y: number }>();
  let vx = 0, vy = 0, last = 0, down = { x: 0, y: 0, t: 0 }, still = false;
  const local = (e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pinch = () => {
    const [a, b] = [...fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
  };

  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    el.setPointerCapture(e.pointerId); fingers.set(e.pointerId, local(e));
    vx = vy = 0; last = e.timeStamp; still = fingers.size === 1; if (still) down = { ...local(e), t: last }; camera.stop(); el.classList.add('dragging'); changed();
  });
  el.addEventListener('pointermove', e => {
    const old = fingers.get(e.pointerId); if (!old) return;
    const p = local(e);
    if (Math.hypot(p.x - down.x, p.y - down.y) > 7) still = false;
    if (fingers.size === 1) {
      const dt = Math.max(1, e.timeStamp - last), dx = p.x - old.x, dy = p.y - old.y;
      vx = vx * 0.6 + dx / dt * 0.4; vy = vy * 0.6 + dy / dt * 0.4;
      camera.panBy(dx, dy); fingers.set(e.pointerId, p);
    } else if (fingers.size === 2) {
      const a = pinch(); fingers.set(e.pointerId, p); const b = pinch();
      camera.panBy(b.x - a.x, b.y - a.y); camera.zoomBy(a.d / b.d, b.x, b.y);
    }
    last = e.timeStamp; changed();
  });
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size === 0) {
      el.classList.remove('dragging');
      if (e.type === 'pointerup' && still && e.timeStamp - down.t < 500) { vx = vy = 0; tapped?.(local(e)); }
      if (e.type === 'pointerup' && e.timeStamp - last < 60 && !calm()) camera.release(vx, vy);
    }
    vx = vy = 0; changed();
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  el.addEventListener('wheel', e => {
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1, p = local(e);
    // a pinch on a trackpad arrives as ctrl + wheel with much smaller steps
    const step = clamp(e.deltaY * lines * (e.ctrlKey ? 0.012 : 0.0018), -0.4, 0.4);
    camera.zoomBy(Math.exp(step), p.x, p.y); changed();
  }, { passive: false });

  el.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const s = Math.min(camera.width, camera.height) * 0.2;
    const act: Record<string, () => void> = {
      ArrowLeft: () => camera.panBy(s, 0), ArrowRight: () => camera.panBy(-s, 0),
      ArrowUp: () => camera.panBy(0, s), ArrowDown: () => camera.panBy(0, -s),
      '+': () => camera.zoomBy(0.8), '=': () => camera.zoomBy(0.8), '-': () => camera.zoomBy(1.25), _: () => camera.zoomBy(1.25),
    };
    if (act[e.key]) { e.preventDefault(); act[e.key](); changed(); }
  });
}

// Camera: where the visitor stands in front of the wall. Knows nothing about WebGL;
// the wall and the text layer both read the current view from here.
//
// `h` is the height of the visible area in panel units, so a larger `h` means further away.

export interface View { x: number; y: number; h: number }
export interface Area { x: number; y: number; w: number; h: number }

const ease = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export class Camera {
  view: View;
  /** size of the canvas in CSS pixels */
  width = 1; height = 1;
  private flight?: { from: View; to: View; start: number; ms: number };
  private glide = { x: 0, y: 0 };               // units per ms, after letting go

  constructor(private area: Area, start: { x: number; y: number }, width: number, height: number) {
    this.width = width; this.height = height;
    this.view = { ...start, h: 1 };
    this.view = this.limit({ ...start, h: this.nearHeight });
  }

  /** distance at which notes are comfortable to read */
  get nearHeight() { return this.height / Math.max(this.width < 700 ? 185 : 250, this.height / 4.6); }
  /** distance at which the whole area fits */
  get fitHeight() { return Math.max(this.area.h * 1.15, this.area.w * 1.1 * this.height / this.width); }
  get closestHeight() { return this.nearHeight * 0.55; }
  get pxPerUnit() { return this.height / this.view.h; }
  /** 0 = reading distance, 1 = the whole picture. Same meaning on every screen size. */
  get far() { return this.farAt(this.view.h); }
  private farAt(h: number) { return clamp(Math.log(h / this.nearHeight) / Math.log(this.fitHeight / this.nearHeight), 0, 1); }

  /** where a flight is heading, or where the camera is */
  get goal(): View { return this.flight?.to ?? this.view; }

  resize(width: number, height: number) {
    const far = this.far, wasFit = far > 0.98, px = this.pxPerUnit;
    this.width = width; this.height = height;
    this.view = this.limit({ ...this.view, h: wasFit ? this.fitHeight : height / px });
  }

  panBy(dx: number, dy: number) {
    this.stop();
    this.view = this.limit({ ...this.view, x: this.view.x - dx / this.pxPerUnit, y: this.view.y + dy / this.pxPerUnit });
  }

  /** factor > 1 moves back. The point under (px, py) stays where it is on screen. */
  zoomBy(factor: number, px = this.width / 2, py = this.height / 2) {
    this.stop();
    const h = clamp(this.view.h * factor, this.closestHeight, this.fitHeight);
    const ox = (px - this.width / 2) / this.height, oy = (this.height / 2 - py) / this.height;
    this.view = this.limit({ x: this.view.x + ox * (this.view.h - h), y: this.view.y + oy * (this.view.h - h), h });
  }

  /** ms = 0 jumps. Any pan or zoom by the visitor ends the flight at once. */
  flyTo(to: View, ms: number) {
    this.stop(); to = this.limit(to);
    if (ms <= 0) this.view = to; else this.flight = { from: this.view, to, start: -1, ms };
  }

  /** keep moving a little after a drag, velocity in pixels per ms */
  release(vx: number, vy: number) { this.glide = { x: -vx / this.pxPerUnit, y: vy / this.pxPerUnit }; }

  stop() { this.flight = undefined; this.glide = { x: 0, y: 0 }; }

  /** advance animations; true while something is still moving */
  tick(now: number, dt: number): boolean {
    const f = this.flight;
    if (f) {
      if (f.start < 0) f.start = now;
      const t = clamp((now - f.start) / f.ms, 0, 1), e = ease(t);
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

  private limit(v: View): View {
    const h = clamp(v.h, this.closestHeight, this.fitHeight), a = this.area;
    // One may look a little past the edge, so that zooming out near it does not push the paper aside.
    // At full distance nothing is left of that and the picture sits in the middle.
    const past = 0.22 * (1 - this.farAt(h) ** 2);
    const axis = (c: number, lo: number, size: number, seen: number) => {
      const slack = seen / 2 - 0.35 - seen * past;
      return slack * 2 >= size ? lo + size / 2 : clamp(c, lo + slack, lo + size - slack);
    };
    return { x: axis(v.x, a.x, a.w, h * this.width / this.height), y: axis(v.y, a.y, a.h, h), h };
  }
}

/** Drag, wheel, pinch and keyboard on `el`. `changed` is called after every input. */
export function attachGestures(el: HTMLElement, camera: Camera, changed: () => void, calm: () => boolean) {
  const fingers = new Map<number, { x: number; y: number }>();
  let vx = 0, vy = 0, last = 0;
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
    vx = vy = 0; last = e.timeStamp; camera.stop(); el.classList.add('dragging'); changed();
  });
  el.addEventListener('pointermove', e => {
    const old = fingers.get(e.pointerId); if (!old) return;
    const p = local(e);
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

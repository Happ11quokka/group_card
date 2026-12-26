// Carrying the written paper to the wall: it starts in the hand over a place that needs its colour,
// can be dragged or moved with the arrow keys, always comes to rest where it suits, and is pinned.
import { formOf, paperOf, type Draft, type Spot } from '../line';
import { Places, type Point, type Taken } from '../placing';
import { pinOf, planOf } from '../wall/face';
import { drawFace } from '../wall/faceTexture';
import { THREADS } from '../wall/threads';
import { Guide, OwnNote } from '../wall/ownNote';
import { nearestPanel } from '../screen';
import { el, sideOf, toPanel, toScreen, type Scene } from './scene';

const HTML = `
  <p class="carry-words" id="carry-words"></p>
  <div class="which" id="which" role="group" aria-label="어느 그림에 붙일까요"></div>
  <div class="carry-buttons">
    <button type="button" class="plain" id="carry-back">다시 쓰기</button>
    <button type="button" class="plain" id="carry-next">다른 자리</button>
    <button type="button" class="main pin-button" id="carry-pin"><span class="pin-picture"></span>여기에 붙이기</button>
  </div>`;

interface Hooks {
  back(): void;
  /** right before the pin goes in; false stops it */
  allow(): boolean;
  /** the hand presses paper and pin against the wall; the pin is in after HIT ms */
  press(): void;
  /** the pin touches the wall */
  hit(spot: Spot): void;
  /** everything has come to rest; the note now belongs to the caller */
  done(note: OwnNote): void;
}

const FITS = '이 자리에 잘 어울려요. ‘여기에 붙이기’를 눌러 주세요.';
const REST = 0.5;                                  // how far a paper floats that nobody holds
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const out = (t: number) => 1 - (1 - t) ** 3;

export class Carry {
  readonly box = document.createElement('section');
  private guide: Guide; private note?: OwnNote; private draft!: Draft; private places!: Places;
  private words: HTMLElement; private taken: (panel: number) => Taken[] = () => [];
  /** the panel the paper is going to */
  private panel = 0; private pictures: HTMLButtonElement[];
  private front?: Point & { panel: number };
  private spots: Point[] = []; private spot = 0; private turn = 0;
  private target: Point = { x: 0, y: 0 };
  private entry?: { x: number; y: number; w: number; start: number };
  private drag?: { id: number; px: number; py: number; dx: number; dy: number; x0: number; y0: number; at: number; moved: boolean };
  private soon = false;                            // the pin was asked for while the paper was still on its way
  private pinning?: { start: number; hit: boolean };
  /** set while a paper is in the hand */
  get active() { return !!this.note; }

  constructor(private scene: Scene, private hooks: Hooks) {
    this.guide = new Guide(scene.wall);
    this.box.className = 'carry'; this.box.hidden = true; this.box.innerHTML = HTML; this.box.setAttribute('aria-label', '종이 붙일 자리 고르기');
    scene.app.append(this.box);
    this.words = el(this.box, '#carry-words');
    this.pictures = scene.panels.map((p, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', p.title); b.onclick = () => this.choose(i); return b;
    });
    el(this.box, '#which').replaceChildren(...this.pictures);
    el(this.box, '#carry-back').onclick = () => { if (!this.pinning) hooks.back(); };
    el(this.box, '#carry-next').onclick = () => this.next();
    el(this.box, '#carry-pin').onclick = () => this.pin();

    const { stage } = scene;
    stage.addEventListener('pointerdown', e => this.grab(e), true);
    stage.addEventListener('pointermove', e => { if (this.drag?.id === e.pointerId) { this.drag.px = e.clientX; this.drag.py = e.clientY; this.pull(); } }, true);
    for (const t of ['pointerup', 'pointercancel'] as const) stage.addEventListener(t, e => { if (this.drag?.id === e.pointerId) this.letGo(e); }, true);
    const keys = (e: KeyboardEvent) => this.key(e);
    this.box.addEventListener('keydown', keys); stage.addEventListener('keydown', keys, true);
  }

  /** Where the paper in the hand will be pinned, and its thread tied. */
  get top() { const n = this.note; if (!n) return undefined; const pin = pinOf(this.draft), along = pin.x * n.scale, up = pin.y * n.scale - 0.045, c = Math.cos(n.rot), s = Math.sin(n.rot); return { panel: this.panel, x: n.x + along * c - up * s, y: n.y + along * s + up * c }; }

  /** `from` is where the paper lies on the desk right now. `front` = the paper this one goes on from: it goes up close to it. */
  start(draft: Draft, from: DOMRect, taken: (panel: number) => Taken[], seed: number, front?: Point & { panel: number }) {
    const { scene } = this, form = formOf(draft.form), color = paperOf(draft.paper).color;
    this.draft = draft; this.turn = (seed - 0.5) * 0.16; this.taken = taken; this.front = front;
    // the panel one is looking at; should its paper not be up yet, the first one that is
    const here = front?.panel ?? scene.here(); this.stand(scene.painting(here) ? here : scene.panels.findIndex((_, i) => scene.painting(i)));
    this.suggest(front ?? toPanel(scene.camera, this.panel, scene.camera.width / 2, scene.camera.height / 2));
    const note = this.note = new OwnNote(scene.wall, this.panel, drawFace(draft, scene.art), color, form, planOf(draft.form).sheet, seed, pinOf(draft));
    note.order = draft.form === 'photo' ? THREADS + 1 : 50; note.pin = 0; note.soak = 0; note.lift = 1;
    this.entry = { x: from.left + from.width / 2, y: from.top + from.height / 2, w: from.width, start: -1 };
    this.box.hidden = false; scene.app.classList.add('carrying');
    scene.camera.leash = scene.camera.panelHeight; this.look(900);
    this.tell(front ? '앞글과 붉은 실로 이어져요. 끌어서 옮겨도 돼요.' : `${paperOf(draft.paper).adjective} 종이가 필요한 자리예요. 끌어서 옮겨도 돼요.`, `${this.where()} 화살표로 옮기고 엔터로 붙여요.`);
    el(this.box, '#carry-pin').focus({ preventScroll: true });
    if (scene.calm()) { this.entry = undefined; Object.assign(note, { ...this.target, rot: this.turn }); }
    this.tick(performance.now(), 0); scene.changed();
  }

  /** Puts the paper away without pinning it. */
  stop() { this.note?.dispose(); this.leave(); }

  private leave() {
    this.note = undefined; this.pinning = undefined; this.drag = undefined; this.entry = undefined; this.soon = false;
    this.guide.show = 0; this.guide.mark(undefined, formOf('memo')); this.box.hidden = true;
    this.scene.camera.leash = Infinity; this.scene.app.classList.remove('carrying'); this.scene.changed();
  }

  // ---- which panel
  /** From now on places are looked for on this panel. */
  private stand(panel: number) {
    const { scene } = this, painting = scene.painting(panel)!;
    this.panel = panel;
    this.places = new Places(painting, paperOf(this.draft.paper).color, formOf(this.draft.form), this.taken(panel));
    this.guide.use(panel, this.places.match, painting.width, painting.height);
    this.mark();
  }

  /** The row of small paintings. Call it again when another panel's paper has gone up. */
  mark() {
    this.pictures.forEach((b, i) => {
      const ready = !!this.scene.painting(i);
      if (ready && !b.style.backgroundImage) b.style.backgroundImage = `url('${this.scene.panels[i].grid}')`;
      b.setAttribute('aria-pressed', String(i === this.panel)); b.setAttribute('aria-disabled', String(!ready));
    });
  }

  private suggest(near: Point) {
    this.spots = this.places.recommend(near, 6, this.front?.panel === this.panel ? 0.3 : 0.07); this.spot = 0; this.target = this.spots[0];
    el(this.box, '#carry-next').hidden = this.spots.length < 2;
  }

  /** Takes the paper over to another panel, to a place that needs its colour there. */
  choose(panel: number) {
    const { scene, note } = this; if (!note || this.pinning || this.drag || !scene.panels[panel]) return;
    const { title } = scene.panels[panel], colour = paperOf(this.draft.paper).adjective;
    if (scene.absent(panel)) { this.tell(`${title} 그림은 불러오지 못했어요.`, '한 줄을 붙인 뒤 페이지를 다시 열면 보일 수 있어요.', true); return; }
    if (!scene.painting(panel)) { scene.say(`${title} 그림은 아직 붙이는 중이에요.`); return; }
    if (panel === this.panel) return;
    const walk = Math.min(3, Math.abs(panel - this.panel));
    this.over(panel); this.suggest(scene.panels[panel].start); this.look(1000 + walk * 200);
    this.tell(`${title} 그림에도 ${colour} 종이가 필요해요.`, this.where()); scene.changed();
  }

  private over(panel: number) {
    const { note, scene } = this, a = scene.camera.screen.panels[this.panel], b = scene.camera.screen.panels[panel];
    note!.change(panel, note!.x + a.x - b.x, note!.y + a.y - b.y); this.stand(panel);
  }

  // ---- moving
  private look(ms: number) {
    const { camera } = this.scene, f = this.front?.panel === this.panel ? this.front : undefined, wide = camera.width / camera.height, { x, y } = this.target;
    // the paper it is tied to should be seen as well
    const both = f ? Math.max((Math.abs(f.x - x) + 1.9) / wide, (Math.abs(f.y - y) + 1.9) / 0.6) : 0;
    const h = Math.min(camera.panelHeight, Math.max(both, camera.nearHeight * (camera.width < 700 ? 1.8 : 1.45))), at = f && both <= camera.panelHeight ? { x: (x + f.x) / 2, y: (y + f.y) / 2 } : { x, y };
    this.scene.approach(this.panel, { x: at.x, y: at.y - h * this.above() }, h, ms);
  }

  private next() {
    if (this.pinning || !this.note) return;
    this.spot = (this.spot + 1) % this.spots.length; this.target = this.spots[this.spot]; this.look(700);
    this.tell('이 자리에도 잘 어울려요.', this.where()); this.scene.changed();
  }

  private grab(e: PointerEvent) {
    const { note, scene } = this; if (!note || this.entry || this.pinning || this.drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = toPanel(scene.camera, this.panel, e.clientX, e.clientY); if (!note.contains(p.x, p.y, 0.12)) return;
    e.stopPropagation(); scene.stage.setPointerCapture(e.pointerId); scene.stage.classList.add('dragging'); scene.camera.stop();
    this.drag = { id: e.pointerId, px: e.clientX, py: e.clientY, dx: note.x - p.x, dy: note.y - p.y, x0: e.clientX, y0: e.clientY, at: e.timeStamp, moved: false };
    // a finger would cover the paper, so it is held a little higher
    if (e.pointerType !== 'mouse') this.drag.dy = Math.max(this.drag.dy, note.size.h * 0.42);
    scene.changed();
  }

  private pull() {
    const d = this.drag!; if (!d.moved && Math.hypot(d.px - d.x0, d.py - d.y0) < 7) return;
    d.moved = true; this.scene.changed();
  }

  private letGo(e: PointerEvent) {
    const d = this.drag!, note = this.note!; this.drag = undefined; this.scene.stage.classList.remove('dragging'); this.scene.changed();
    if (e.type === 'pointercancel') { this.target = this.places.settle(note.x, note.y); return; }
    if (!d.moved) { if (e.timeStamp - d.at < 500) this.pin(); return; }
    const p = this.held(), to = this.places.settle(p.x, p.y), moved = Math.hypot(to.x - p.x, to.y - p.y);
    this.target = to; this.reveal();
    if (moved > 0.05) this.tell(`${paperOf(this.draft.paper).adjective} 종이가 어울리는 가까운 자리로 옮겼어요.`, this.where());
    else this.tell(FITS, this.where());
  }

  /** where the hand holds the paper, in panel units */
  private held(): Point {
    const d = this.drag, n = this.note!; if (!d) return { x: n.x, y: n.y };
    const p = toPanel(this.scene.camera, this.panel, d.px, d.py); return { x: p.x + d.dx, y: p.y + d.dy };
  }

  private key(e: KeyboardEvent) {
    if (!this.note || this.pinning || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); this.hooks.back(); return; }
    const step = { PageUp: -1, PageDown: 1 }[e.key];
    if (step) { e.preventDefault(); e.stopPropagation(); this.choose(this.panel + step); return; }
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key];
    if (e.key === 'Enter' && e.currentTarget === this.scene.stage) { e.preventDefault(); e.stopPropagation(); this.pin(); return; }
    if (!dir) return;
    e.preventDefault(); e.stopPropagation();
    // the next fitting place in that direction, jumping over everything that does not suit
    for (let far = 0.35; far < 16; far += 0.35) {
      const p = { x: this.target.x + dir[0] * far, y: this.target.y + dir[1] * far }, to = this.places.settle(p.x, p.y);
      const along = (to.x - this.target.x) * dir[0] + (to.y - this.target.y) * dir[1], aside = Math.abs((to.x - this.target.x) * dir[1]) + Math.abs((to.y - this.target.y) * dir[0]);
      if (along < 0.2 || aside > along * 1.5) continue;
      this.target = to; this.reveal(); this.tell(FITS, this.where()); this.scene.changed(); return;
    }
    this.scene.say('그쪽에는 이 색이 어울리는 자리가 없어요.');
  }

  /** Follows the paper when it has come close to the edge of the screen. */
  private reveal() {
    const { camera } = this.scene, p = toScreen(camera, this.panel, this.target.x, this.target.y), half = this.note!.size.w / 2 * camera.pxPerUnit;
    const bottom = this.box.getBoundingClientRect().top;
    if (p.x < half || p.x > camera.width - half || p.y < half + 20 || p.y > bottom - half) this.scene.approach(this.panel, { x: this.target.x, y: this.target.y - camera.view.h * this.above() }, camera.view.h, 500);
  }

  /** How far the paper hangs above the middle of the screen, so that the bar at the bottom leaves it free. Part of the height. */
  private above() { return Math.min(0.2, this.box.offsetHeight / 2 / this.scene.camera.height * 0.8); }

  // ---- pinning
  private pin() {
    if (!this.note || this.pinning || this.drag) return;
    if (this.entry) { this.soon = true; return; }
    if (!this.hooks.allow()) return;
    this.pinning = { start: -1, hit: false }; this.hooks.press(); this.scene.changed();
  }

  private hit() {
    const n = this.note!, { calm, panels } = this.scene;
    Object.assign(n, { ...this.target, rot: this.turn, scale: 1 });
    if (!calm()) navigator.vibrate?.(18);
    this.hooks.hit({ panel: panels[this.panel].key, x: n.x, y: n.y, rot: n.rot });
  }

  /** advances everything; true while something still moves */
  tick(now: number, dt: number): boolean {
    const { note: n, scene } = this, { camera } = scene; if (!n) return false;
    const calm = scene.calm(), follow = calm ? 1 : 1 - Math.exp(-dt / 65);
    this.guide.show += ((this.pinning ? 0 : 1) - this.guide.show) * (calm ? 1 : 1 - Math.exp(-dt / 160));

    if (this.pinning) {
      const p = this.pinning; if (p.start < 0) p.start = now;
      const t = calm ? 9e9 : now - p.start, HIT = 190;
      this.guide.mark(undefined, n.size);
      if (t < HIT) {
        const k = t / HIT; n.pin = k * k; n.lift = REST * (1 - k * k * 0.5);
        n.x += (this.target.x - n.x) * follow; n.y += (this.target.y - n.y) * follow; n.rot += (this.turn - n.rot) * follow;
      } else {
        if (!p.hit) { p.hit = true; this.hit(); }
        const s = (t - HIT) / 1000; if (!calm) scene.wall.knock(this.panel, n.x, n.y, s);
        // pressed flat, one short bounce of the pin, then the colour of the picture soaks in
        n.lift = REST * 0.5 * Math.max(0, 1 - s * 14); n.pin = 1 - (calm ? 0 : 0.16 * Math.exp(-s * 13) * Math.abs(Math.sin(s * 34)));
        n.scale = 1 - (calm ? 0 : 0.035 * Math.exp(-s * 11) * Math.cos(s * 38));
        n.soak = clamp((s - 0.35) / 0.8, 0, 1);
        if (s > 1.2) { n.hang(n.x, n.y, n.rot); scene.wall.knock(this.panel, 0, 0, 9, 0); this.leave(); this.hooks.done(n); return true; }
      }
      n.move(); return true;
    }

    if (this.entry) {                                 // from the desk to the wall, along the screen
      const e = this.entry; if (e.start < 0) e.start = now;
      const t = clamp((now - e.start) / 900, 0, 1), k = out(t), view = camera.goal, unit = camera.height / view.h;
      // straight to where the place will be on screen once the camera has arrived
      const { x, y } = toScreen(camera, this.panel, this.target.x, this.target.y, view);
      const at = toPanel(camera, this.panel, e.x + (x - e.x) * k, e.y + (y - e.y) * k);
      n.x = at.x; n.y = at.y; n.scale = (e.w + (n.size.w * unit - e.w) * k) / (n.size.w * camera.pxPerUnit); n.rot = 0.021 + (this.turn - 0.021) * k; n.lift = 1 - (1 - REST) * k; n.move();
      if (t >= 1) { this.entry = undefined; if (this.soon) { this.soon = false; this.pin(); } }
      return true;
    }

    const d = this.drag;
    if (d?.moved) { this.push(d, dt); this.cross(); }
    const to = d?.moved ? this.held() : this.target, dx = to.x - n.x, dy = to.y - n.y;
    n.x += dx * follow; n.y += dy * follow; n.scale = 1;
    const lift = d ? 1 : REST, sway = clamp(-dx * 0.5, -0.3, 0.3);       // hangs behind the hand a little
    n.lift += (lift - n.lift) * follow; n.rot += (this.turn + sway - n.rot) * follow; n.move();
    if (d?.moved) { const s = this.places.settle(to.x, to.y); this.guide.mark({ ...s, rot: this.turn }, n.size); } else this.guide.mark({ ...this.target, rot: this.turn }, n.size, 0.8);
    return !!d?.moved || Math.abs(dx) + Math.abs(dy) > 0.002 || Math.abs(lift - n.lift) > 0.01 || this.guide.show < 0.99;
  }

  /** Dragged beyond the border: the paper belongs to the next panel now. */
  private cross() {
    const { camera } = this.scene, o = camera.screen.panels[this.panel], p = this.held();
    const i = nearestPanel(camera.screen, { x: p.x + o.x, y: p.y + o.y });
    if (i !== this.panel && this.scene.painting(i)) { this.over(i); this.words.textContent = `${this.scene.panels[i].title} 그림으로 넘어왔어요.`; }
  }

  /** Near the edge of the screen the wall moves along. */
  private push(d: NonNullable<Carry['drag']>, dt: number) {
    const { camera } = this.scene, zone = 54, bottom = this.box.getBoundingClientRect().top;
    const by = (v: number, lo: number, hi: number) => v < lo + zone ? (lo + zone - v) / zone : v > hi - zone ? (hi - zone - v) / zone : 0;
    const x = clamp(by(d.px, 0, camera.width), -1, 1), y = clamp(by(d.py, 0, bottom), -1, 1);
    if (x || y) camera.panBy(x * dt * 0.5, y * dt * 0.5);
  }

  // ---- words
  private where(): string {
    const { x, y } = this.target, near = this.scene.neighbour(this.panel, x, y), { title } = this.scene.panels[this.panel];
    return `${title} 그림 ${sideOf(x, y)}${near ? `, ‘${near}’ 옆이에요.` : '이에요.'}`;
  }
  private tell(seen: string, more: string, all = false) { this.words.textContent = all ? `${seen} ${more}` : seen; this.scene.say(`${seen} ${more}`); }
}

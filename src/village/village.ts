// The village in 3D: puts it together from the plan, moves the sheep and the eye, and says what is pressed. It draws only while something moves.
import { DirectionalLight, Fog, HemisphereLight, PCFShadowMap, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Object3D } from 'three';
import { study } from './house';
import { bring, bringSheep, MODELS } from './models';
import { openSheets, openStudy, type Sheets } from './paper';
import { FREE, height, HOUSE, placeAt, PLACES, TAKEN, WALLS, type PlaceId } from './plan';
import type { Figure } from './sheep';
import { viewFrom } from './view';
import { Ground, type Point } from './walk';
import { mark, sky, surroundings } from './yard';

/** what the page wants to hear */
export interface Listener {
  /** the sheep has set out; for one of the places if that is known */
  leaves(to?: PlaceId): void;
  /** it stands again. `asked` = it was sent to this place, and did not just stop there */
  stands(at: PlaceId, asked: boolean): void;
  /** the browser has taken the picture away */
  lost(): void;
}
export interface Addition {
  /** it can be pressed: `press` happens if the sheep is at `place`, otherwise it goes there */
  place?: PlaceId; press?(): void;
  /** asked before every picture, with the seconds since the last one and how much the sheep walks (0..1); true: it has to be drawn again */
  moves?(dt: number, going: number, still: boolean): boolean;
}
const SPEED = 3.3, STRIDE = 0.62;
/** half the width of the gate; beside it stands the wall */
const GATE = 2.6;

export class Village {
  private scene = new Scene(); private camera = new PerspectiveCamera(42, 1, 0.1, 220); private ground = new Ground(FREE, TAKEN); private ray = new Raycaster();
  private at: Point = [0, 0]; private seen: Point = [0, 0]; private way: Point[] = []; private to?: PlaceId; private steering: Point = [0, 0];
  private turn = 0; private steps = 0; private going = 0; private lift = 0; private bow = -1; private frame = 0; private last = 0; private under = false; private furnished?: Promise<void>;
  private pressable: { thing: Object3D; place: PlaceId; press(): void }[] = []; private moving: NonNullable<Addition['moves']>[] = [];
  /** things may not move by themselves: the sheep is there at once */
  still = false;

  private constructor(private canvas: HTMLCanvasElement, private renderer: WebGLRenderer, readonly sheets: Sheets, private sheep: Figure, private ring: Object3D, private heaven: Object3D, private hear: Listener, private light: boolean) {}

  static async open(canvas: HTMLCanvasElement, light: boolean, start: PlaceId, hear: Listener) {
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    const sheets = await openSheets(), [sheep, gate, house, jars, ...pines] = await Promise.all([bringSheep(sheets), ...(['gate', 'house', 'jars', 'pine', 'pine', 'pine'] as (keyof typeof MODELS)[]).map(n => bring(n, sheets, light))] as const);
    const v = new Village(canvas, renderer, sheets, sheep, mark(sheets), sky(sheets), hear, light), { scene } = v;
    const put = (o: Object3D, x: number, z: number, turn = 0, size = 1) => { o.position.set(x, 0, z); o.rotation.y = turn; o.scale.multiplyScalar(size); scene.add(o); };
    put(gate, 0, 0); put(house, HOUSE.x, HOUSE.z); put(jars, -7.1, -12.6, 0.06); put(pines[0], -9.3, -8.6, 0.05); put(pines[1], -8.6, 1.4, 0.1, 0.94); put(pines[2], 13.9, -4.4, -0.1, 0.8); pines[1].scale.x *= -1;
    scene.add(surroundings(sheets, light), sheep.object, v.ring, v.heaven);
    // the light of a low morning sun from the left, soft from everywhere else
    const sun = new DirectionalLight(0xffe4c2, 2.5); sun.position.set(-20, 17, 9.5); sun.target.position.set(2, 0, -5); sun.castShadow = true; sun.shadow.mapSize.setScalar(light ? 1536 : 3072); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0004; sun.shadow.radius = 2.5;
    Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 16, bottom: -14, near: 1, far: 60 });
    scene.add(sun, sun.target, new HemisphereLight(0xeef0f4, 0xe6c6a4, 2.15)); scene.fog = new Fog(0xf3d9bd, 26, 95); v.at = [...PLACES.find(p => p.id === start)!.spot]; v.seen = [...v.at]; v.lift = height(v.at);
    canvas.addEventListener('webglcontextlost', () => hear.lost()); renderer.shadowMap.needsUpdate = true; v.resize(); setTimeout(() => v.furnish()); return v;
  }

  // ---- what the page asks for
  /** Sends the sheep to a place or a spot, or as near as it can come. */
  go(to: PlaceId | Point) {
    const place = PLACES.find(p => p.id === to), goal = place ? place.spot : this.ground.nearest(to as Point); this.furnish();
    this.to = place?.id; this.bow = -1;
    if (this.still) { this.at = [...goal]; this.stop(); return; }
    this.way = this.ground.way(this.at, goal); this.ring.visible = !place; this.ring.position.set(goal[0], height(goal) + 0.05, goal[1]); this.hear.leaves(place?.id); this.wake();
  }
  /** The arrow keys that are held: right and to the front are positive. [0, 0] lets go. */
  steer(x: number, z: number) {
    const was = this.steering; this.steering = [x, z]; if (!x && !z) { if (this.still && (was[0] || was[1])) this.stop(); return; }
    this.furnish(); this.way = []; this.to = undefined; this.ring.visible = false; this.bow = -1;
    if (this.still) { this.turn = Math.atan2(x, z); this.at = this.ground.step(this.at, x * 0.5, z * 0.5); this.draw(0); return; }
    // `walking` at once: a key may be let go before the first picture, and then that one has to end it
    if (!was[0] && !was[1]) this.hear.leaves(); this.walking = true; this.wake();
  }
  /** What is under this spot of the canvas (0..1 from the upper left corner). A thing at the place where the sheep is does what it does; a place or the ground is gone to. */
  press(x: number, y: number, drag = false) {
    const found = drag ? undefined : this.thingAt(x, y); if (found) { if (placeAt(this.at) === found.place && !this.way.length) found.press(); else this.go(found.place); return; }
    this.aim(x, y); const spot = this.spotUnder(drag); if (spot) this.go(spot);
  }
  /** Something that can be pressed is under this spot. */
  holds(x: number, y: number) { return !!this.thingAt(x, y); }
  private aim(x: number, y: number) { this.ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), this.camera); }
  private thingAt(x: number, y: number) { this.aim(x, y); return this.pressable.find(({ thing }) => this.ray.intersectObject(thing, true).length); }
  /** A bow for the new year. */
  greet() { if (this.still) return; this.bow = 0; this.wake(); }
  /** Something more for the village. Where there is room for it says STANDS in plan.ts. */
  add(thing: Object3D, { place, press, moves }: Addition = {}) { this.scene.add(thing); if (place && press) this.pressable.push({ thing, place, press }); if (moves) this.moving.push(moves); this.refresh(); }
  /** Something that was added has changed: draws again, with its shadow. It can be pressed at once, also before the next picture. */
  refresh() { this.scene.updateMatrixWorld(); this.renderer.shadowMap.needsUpdate = true; this.wake(); }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas; if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.light ? 1.5 : 1.75)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.draw(0);
  }

  // ---- inside
  /** what is in the study is fetched when the sheep sets out for the first time */
  private furnish() { this.furnished ??= openStudy(this.sheets.grain).then(s => { const room = study(s); room.position.set(HOUSE.x, 0, HOUSE.z); this.scene.add(room); this.wake(); }).catch(() => { this.furnished = undefined; }); }

  /** undefined: the sky, or what stands behind the walls. A finger that leads the sheep still means that way. */
  private spotUnder(drag: boolean): PlaceId | Point | undefined {
    const { origin: o, direction: d } = this.ray.ray, on = (y: number): Point | undefined => { const t = (y - o.y) / d.y; return t > 0 && t < 60 ? [o.x + d.x * t, o.z + d.z * t] : undefined; };
    // the front of the house: the open room or the walls beside it
    const front = HOUSE.z + HOUSE.half[1], t = (front - o.z) / d.z, x = o.x + d.x * t - HOUSE.x, y = o.y + d.y * t;
    if (t > 0 && y > HOUSE.floor && y < 5.8 && Math.abs(x) < HOUSE.half[0] + 0.8 && (this.at[1] < 0 || y > 2.2)) { const floor = on(HOUSE.floor); return Math.abs(x) < HOUSE.study && !drag && y < 3.2 ? floor && placeAt(floor) === 'study' && floor[1] > HOUSE.z - 2 ? floor : 'study' : drag ? [HOUSE.x + x, front] : 'study'; }
    for (const level of [HOUSE.floor, 0.62, 0.4, 0.2, 0.14]) { const p = on(level); if (p && Math.abs(height(p) - level) < 0.01) return p; }
    const p = on(0); if (drag) return p ?? [o.x + d.x * 30, o.z + d.z * 30];
    // through the wall beside the gate or over the one at the back there is no ground to be seen
    const wall = -o.z / d.z, beside = o.z > 0 && wall > 0 && Math.abs(o.x + d.x * wall) > GATE && o.y + d.y * wall > 0; return p && !beside && (p[1] > 0 || p[1] > WALLS.back && p[0] > WALLS.left && p[0] < WALLS.right) ? p : undefined;
  }

  private stop() {
    const asked = !!this.to; this.way = []; this.to = undefined; this.ring.visible = false; this.turn = 0; if (this.still) { this.seen = [...this.at]; this.draw(0); }
    this.hear.stands(placeAt(this.at), asked);
  }
  /** Begins to draw, and goes on for as long as `draw` finds something to do. */
  private wake() { if (this.under) return; this.under = true; this.last = 0; this.frame = requestAnimationFrame(this.tick); }
  private tick = (now: number) => {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60; this.last = now;
    if (this.draw(dt)) this.frame = requestAnimationFrame(this.tick); else this.under = false;
  };

  private draw(dt: number): boolean {
    const [sx, sz] = this.steering, moving = this.way.length > 0 || (!this.still && (sx !== 0 || sz !== 0));
    if (moving) {
      let left = SPEED * dt * (this.way.length ? 1 + 0.35 * Math.min(1, this.rest() / 12) : 1); const from = this.at;
      if (this.way.length) {
        while (left > 0 && this.way.length) { const [x, z] = this.way[0], dx = x - this.at[0], dz = z - this.at[1], d = Math.hypot(dx, dz); if (d <= left) { this.at = this.way.shift()!; left -= d; } else { this.at = [this.at[0] + dx / d * left, this.at[1] + dz / d * left]; left = 0; } if (d > 0.02) this.turn = Math.atan2(dx, dz); }
      } else { const long = Math.hypot(sx, sz); this.turn = Math.atan2(sx, sz); this.at = this.ground.step(this.at, sx / long * left, sz / long * left); }
      this.steps += Math.hypot(this.at[0] - from[0], this.at[1] - from[1]) / STRIDE / 2; if (!this.way.length && !sx && !sz) this.stop();
    } else if (this.walking) this.stop();
    this.walking = this.way.length > 0 || (!this.still && (sx !== 0 || sz !== 0));
    // everything follows softly: the gait, the height of the ground, the eye
    const near = (rate: number) => this.still ? 1 : 1 - Math.exp(-rate * dt), h = height(this.at);
    this.going += ((this.walking ? 1 : 0) - this.going) * near(10); if (this.going < 0.01) this.going = 0; this.lift += (h - this.lift) * near(14);
    // … but never so late that the sheep leaves a narrow window
    const wide = Math.max(0.25, this.camera.aspect * 1.1), late = (this.at[0] - this.seen[0]) * (1 - near(3.6)); this.seen = [this.at[0] - Math.max(-wide, Math.min(wide, late)), this.seen[1] + (this.at[1] - this.seen[1]) * near(4.2)];
    let bow = 0; if (this.bow >= 0) { this.bow += dt; const t = this.bow; bow = t < 0.35 ? 0 : t < 0.95 ? Math.sin((t - 0.35) / 0.6 * Math.PI / 2) : t < 1.35 ? 1 : t < 1.95 ? Math.cos((t - 1.35) / 0.6 * Math.PI / 2) : 0; if (t > 2) this.bow = -1; }
    const turning = this.sheep.show({ turn: this.turn, steps: this.steps, going: this.going, bow, dt, still: this.still }); this.sheep.object.position.set(this.at[0], this.lift, this.at[1]);
    const { eye, at, fov } = viewFrom(this.seen, this.camera.aspect); this.camera.position.set(...eye); this.camera.fov = fov; this.camera.lookAt(new Vector3(...at)); this.camera.updateProjectionMatrix();
    this.heaven.position.set(eye[0], 0, eye[2]); this.heaven.rotation.y = Math.min(0.3, 0.06 + this.camera.aspect * 0.15);         // the sun left of the gate, nearer to it where the window is narrow
    let more = false; for (const moves of this.moving) if (moves(dt, this.going, this.still)) more = true;
    this.renderer.render(this.scene, this.camera);
    const { calls, triangles } = this.renderer.info.render; Object.assign(this.canvas.dataset, { at: this.at.map(v => v.toFixed(2)).join(' '), drawn: `${calls} ${triangles}` });
    return more || this.walking || turning || this.bow >= 0 || this.going > 0 || Math.abs(h - this.lift) > 0.002 || Math.hypot(this.at[0] - this.seen[0], this.at[1] - this.seen[1]) > 0.004;
  }
  private walking = false;
  private rest() { let d = 0, from = this.at; for (const p of this.way) { d += Math.hypot(p[0] - from[0], p[1] - from[1]); from = p; } return d; }
  close() { cancelAnimationFrame(this.frame); this.renderer.dispose(); }
}

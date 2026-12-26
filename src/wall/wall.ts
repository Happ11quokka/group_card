// Wall: draws the paper with three.js. Give it sheets and lines, tell it where the camera is.
import {
  CustomBlending, DataTexture, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MirroredRepeatWrapping,
  NoColorSpace, type Object3D, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, RedFormat, Scene, ShaderMaterial, Texture, TextureLoader, Vector2, Vector4, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { luminance, PANEL, rng, type Sheet } from '../layout';
import type { Camera } from '../camera';
import { InkSheet, writeInto, type Composed, type InkBlock } from './ink';
import type { Mind } from '../line';
import { chooseStickers, setAside, type Stuck } from './sticking';
import { findRooms, isCovered, letterSize, shareLines, type Room, type Seat, type Written } from './writing';
import { BORDER, FOV, PITCH, pose, squeezed, TALL, type Arrangement } from '../screen';
import { boardFragment, boardVertex, glowFragment, glowVertex, paperFragment, paperVertex, wallFragment, wallVertex } from './shaders';

/** cells of public/art/sheets.webp, see assets-src/pack.py */
const PAPER = { deckle: 0, cut: 1, fold: 2, dogear: 3, ruled: 4, grid: 5, torn: 6, stitched: 7 };
const PIN = { none: -1, wood: 0, brass: 1, red: 2, tape: 3 };

export interface Art { sheets: Texture; pins: Texture; wall: Texture; silk: Texture; stickers: Texture }

const loader = new TextureLoader();
export async function loadTexture(url: string): Promise<Texture> {
  const t = await loader.loadAsync(url);
  t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
  return t;
}

export async function loadArt(base: string): Promise<Art> {
  const [sheets, pins, wall, silk, stickers] = await Promise.all(['sheets', 'pins', 'wall', 'silk', 'stickers'].map(n => loadTexture(`${base}art/${n}.webp`)));
  for (const t of [wall, silk]) t.wrapS = t.wrapT = MirroredRepeatWrapping;
  return { sheets, pins, wall, silk, stickers };
}

export type Uniforms = Record<string, { value: unknown }>;
/** premultiplied colours, painted from back to front */
export const PAINT = {
  transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
} as const;

/**
 * Sheets as one instanced draw, for the group of a panel. `own` = the visitor's own paper, see OWN in the shader.
 * Sheets count from the lower left corner of the painting, the group from its middle.
 */
export function paperMesh(attributes: Record<string, Float32Array>, count: number, uniforms: Uniforms, own = false, lit = false): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1);
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
  for (const [name, data] of Object.entries(attributes)) g.setAttribute(name, new InstancedBufferAttribute(data, 4));
  g.instanceCount = count;
  const mesh = new Mesh(g, new ShaderMaterial({ uniforms, vertexShader: paperVertex, fragmentShader: paperFragment, defines: own ? { OWN: '' } : lit ? { LIT: '' } : {}, ...PAINT }));
  mesh.position.set(-PANEL.w / 2, -PANEL.h / 2, 0); mesh.frustumCulled = false;
  return mesh;
}

/** An example as it hangs: which line and where on its sheet, how much room its words take, on which kind of paper and in whose hand (see HANDS). */
export interface Note extends Written { words: { w: number; h: number }; paper: number; hand: number; stuck?: Stuck }
const handOf = (line: number) => [0, 0, 1, 1, 2][line % 5];

/** What goes onto a sheet: a written block in its room, `size` being the letter size. */
interface Inscribed { block?: InkBlock; room: Room; w: number; h: number; size: number }
interface PanelMesh { group: Group; uniforms: Uniforms; papers?: number[]; sheets?: Mesh<InstancedBufferGeometry, ShaderMaterial>; /** the lit ones once more, and their light */ lit?: Mesh<InstancedBufferGeometry, ShaderMaterial>[]; litSheets?: number[] }
interface Letters { ink: InkSheet; lines: Composed[][]; words: Composed[]; blocks: Map<Composed, InkBlock | undefined> }

export class Wall {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 900);
  private shared: Uniforms;
  /** one group per panel; `uniforms` carry its painting, light and knock. Own papers and helpers go in here too. */
  readonly panels: PanelMesh[];
  /** While a paper is carried to `panel`, the others are darker by `amount`. */
  spot = { panel: 0, amount: 0 };
  /** A topic is lit: from this spot of the wall (flat coordinates) the light has come as far as `reach`; all other paper is darker by `amount`. */
  lamp = { x: 0, y: 0, reach: 0, amount: 0 };
  private letters?: Letters;
  private rows = [new Vector4(), new Vector4()];
  private room = new Vector4(0, 0, 1, 1);

  constructor(canvas: HTMLCanvasElement, art: Art, private screen: Arrangement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.sortObjects = true;
    this.shared = {
      uSheets: { value: art.sheets }, uPins: { value: art.pins }, uWall: { value: art.wall }, uSilk: { value: art.silk }, uStickers: { value: art.stickers },
      uFar: { value: 0 }, uFold: { value: 0 }, uPanel: { value: new Vector2(PANEL.w, PANEL.h) }, uBorder: { value: BORDER },
      uRows: { value: this.rows }, uRoom: { value: this.room }, uNight: { value: 0 },
    };
    const back = new Mesh(new PlaneGeometry(400, 400), new ShaderMaterial({
      uniforms: this.shared, vertexShader: wallVertex, fragmentShader: wallFragment, depthTest: false, depthWrite: false,
    }));
    back.renderOrder = 0; this.scene.add(back);

    const plane = new PlaneGeometry(PITCH, TALL + 0.3);
    this.panels = screen.panels.map(() => {
      const group = new Group(), uniforms: Uniforms = {
        ...this.shared, uPainting: { value: null }, uCrop: { value: new Vector4(0, 0, 1, 1) }, uMotion: { value: null }, uMotionCrop: { value: new Vector4(0, 0, 1, 1) }, uAlive: { value: 0 }, uLight: { value: new Vector2(1, 1) },
        uKnock: { value: new Vector4(0, 0, 9, 0) }, uLamp: { value: new Vector4(0, 0, 0, 0) },
      };
      const board = new Mesh(plane, new ShaderMaterial({ uniforms, vertexShader: boardVertex, fragmentShader: boardFragment, ...PAINT }));
      board.renderOrder = 1; group.add(board); group.visible = false; this.scene.add(group);
      return { group, uniforms };
    });
  }

  /**
   * The picture the paper of a panel blends into from afar. When one texture shows several panels, `crop` is the
   * part for this one: x, y of the lower left corner, width, height, all 0..1.
   */
  setPainting(panel: number, t: Texture, crop: [number, number, number, number] = [0, 0, 1, 1]) {
    const u = this.panels[panel].uniforms; u.uPainting.value = t; (u.uCrop.value as Vector4).set(...crop);
    this.renderer.initTexture(t);                            // now, not in the middle of the first flight past it
  }

  /** The same picture as a video, or nothing. It is mixed in with `setAlive`, 0 = still painting, 1 = video. `crop` as above. */
  setMotion(panel: number, t: Texture | null = null, crop: [number, number, number, number] = [0, 0, 1, 1]) {
    const u = this.panels[panel].uniforms; u.uMotion.value = t; (u.uMotionCrop.value as Vector4).set(...crop); if (!t) u.uAlive.value = 0;
  }
  setAlive(panel: number, amount: number) { const u = this.panels[panel].uniforms; u.uAlive.value = u.uMotion.value ? amount : 0; }

  /** Shakes the papers around a spot of a panel, `seconds` after a pin has gone in there. */
  knock(panel: number, x: number, y: number, seconds: number, strength = 1) { (this.panels[panel].uniforms.uKnock.value as Vector4).set(x, y, seconds, strength); }

  /** Panels in another arrangement, for example after turning a phone. */
  arrange(screen: Arrangement) { this.screen = screen; }

  /** Writes all lines into one texture that every panel shares. */
  private letter(lines: string[], words: string[]): Letters {
    const ink = new InkSheet(), blocks = new Map<Composed, InkBlock | undefined>();
    // every line can be broken into rows in a squarish and in a wide way
    const composed = lines.map((l, i) => [1.05, 2].map(wide => ink.compose(l, handOf(i), wide)));
    const tiny = words.map((w, i) => ink.compose(w, i % 2, 1.5));
    // Both ways often end up the same. Blocks of similar height side by side waste the least room.
    const same = new Map<string, InkBlock | undefined>(), all = [...composed.flat(), ...tiny].sort((a, b) => b.px.h - a.px.h);
    for (const c of all) {
      const key = `${c.hand}|${c.rows.join('|')}`;
      if (!same.has(key)) same.set(key, ink.write(c));
      blocks.set(c, same.get(key));
    }
    ink.texture.needsUpdate = true;
    return { ink, lines: composed, words: tiny, blocks };
  }

  /** Puts up the sheets of a panel, in the given order. Returns which line went where. Every panel gets the same lines and words. */
  hang(panel: number, sheets: Sheet[], lines: string[], words: string[], seed: number, mind: (line: number) => Mind, seats: (Seat | undefined)[] = [], common = lines.length): Note[] {
    const { ink, lines: composed, words: tiny, blocks } = this.letters ??= this.letter(lines, words);
    const random = rng(seed), { rooms, spots } = setAside(sheets, findRooms(sheets), seed);
    const written = shareLines(sheets, rooms, composed, seed, seats, common), stuck = chooseStickers(sheets, spots, written, mind, seed), noteOn = new Map(written.map(w => [w.sheet, w]));

    const sticker = new Float32Array(sheets.length * 4).fill(-1); for (const t of stuck) sticker.set([t.x, t.y, t.size, t.cell + (t.turn / (2 * Math.PI) % 1 + 1) % 1 * 0.999], t.sheet * 4);
    const papers = this.put(panel, sheets, random, ink.texture, sticker, i => {
      const note = noteOn.get(i), room = rooms[i];
      let text = note && composed[note.line][note.shape];
      if (!text && room && random() < 0.6) text = tiny[Math.floor(random() * tiny.length)];
      const size = note ? note.size : text && room ? Math.min(letterSize(room, text) * 0.8, 0.14) : 0;
      return text && room && size > 0.05 ? { block: blocks.get(text), room, w: text.w, h: text.h, size } : undefined;
    });
    return written.map(w => {
      const c = composed[w.line][w.shape];
      return { ...w, words: { w: c.w * w.size, h: c.h * w.size }, paper: papers[w.sheet], hand: handOf(w.line), stuck: stuck.find(t => t.sheet === w.sheet) };
    });
  }

  /** Puts up the sheets of a panel without a word on them. `write` brings the words, as often as there are other ones. */
  hangBlank(panel: number, sheets: Sheet[], seed: number) {
    const nothing = new DataTexture(new Uint8Array(1), 1, 1, RedFormat); nothing.needsUpdate = true;
    this.panels[panel].papers = this.put(panel, sheets, rng(seed), nothing, new Float32Array(sheets.length * 4).fill(-1));
  }

  /** What is written on the sheets of a panel put up by `hangBlank`, instead of what was there. `sheet` counts in its sheets, `room` is the free part of that one. */
  write(panel: number, lines: { sheet: number; room: Room; text: string; hand: number }[]): Note[] {
    const { sheets: mesh, papers } = this.panels[panel]; if (!mesh || !papers) return [];
    const { ink, written } = writeInto(lines.map((l, line) => ({ ...l, line }))), uv = mesh.geometry.getAttribute('iInk'), box = mesh.geometry.getAttribute('iInkBox');
    for (let i = 0; i < box.count; i++) box.setXYZW(i, 0, 0, 1e-4, 1e-4);
    const notes = written.map(({ of: { sheet, room, line, hand }, composed: { w, h, size }, block: b }) => {
      uv.setXYZW(sheet, b.u, b.v, b.du, b.dv); box.setXYZW(sheet, room.x, room.y, w * size / 2, h * size / 2);
      return { sheet, room, line, shape: 0, size, words: { w: w * size, h: h * size }, paper: papers[sheet], hand };
    });
    uv.needsUpdate = box.needsUpdate = ink.texture.needsUpdate = true;
    const { uInk } = mesh.material.uniforms; (uInk.value as Texture).dispose(); uInk.value = ink.texture;
    this.renderer.initTexture(ink.texture);                  // at once, because its canvas is large
    return notes.sort((a, b) => a.line - b.line);
  }

  /** Builds the sheets of a panel, in the given order. `words` says what is written on each. Returns their kinds of paper. */
  private put(panel: number, sheets: Sheet[], random: () => number, ink: Texture, sticker: Float32Array, words: (sheet: number) => Inscribed | undefined = () => undefined): number[] {
    const n = sheets.length, at = (size: number) => new Float32Array(n * size), { group, uniforms } = this.panels[panel];
    const papers: number[] = [], place = at(4), form = at(4), tint = at(4), inkUv = at(4), inkBox = at(4), pin = at(4);
    sheets.forEach((s, i) => {
      const text = words(i), block = text?.block;
      const paper = papers[i] = pickPaper(s, random());
      const p = random(), px = (random() - 0.5) * s.w * 0.16, py = s.h * 0.42;
      const bare = s.backing || Math.min(s.w, s.h) < 0.42 || isCovered(sheets, i, px, py, 0.05);
      const red = Math.min(...s.color) > 0.62 ? PIN.brass : PIN.red;      // no red dot on white paper
      const kind = bare ? PIN.none : p < 0.38 ? PIN.wood : p < 0.62 ? PIN.brass : p < 0.74 ? red : p < 0.94 ? PIN.tape : PIN.none;
      place.set([s.x, s.y, s.w, s.h], i * 4);
      form.set([s.rot, s.curl, paper, s.seed], i * 4);
      tint.set([...s.color, luminance(s.color) < 0.46 ? 1 : 0], i * 4);
      inkBox.set([0, 0, 1e-4, 1e-4], i * 4);
      if (text && block) {
        inkUv.set([block.u, block.v, block.du, block.dv], i * 4);
        inkBox.set([text.room.x, text.room.y, text.w * text.size / 2, text.h * text.size / 2], i * 4);
      }
      pin.set([kind, px, kind === PIN.tape ? s.h * 0.485 : py, (random() - 0.5) * (kind === PIN.tape ? 0.3 : 3)], i * 4);
    });
    const mesh = paperMesh({ iStick: sticker, iPlace: place, iForm: form, iTint: tint, iInk: inkUv, iInkBox: inkBox, iPin: pin }, n, { ...uniforms, uInk: { value: ink } });
    mesh.renderOrder = 2; this.panels[panel].sheets = mesh; group.add(mesh); return papers;
  }

  /** Takes a sheet off the wall while it is in somebody's hand, or puts it back. */
  takeOff(panel: number, sheet: number, s: Sheet, off: boolean) {
    const place = this.panels[panel].sheets?.geometry.getAttribute('iPlace'); if (!place) return;
    place.setZ(sheet, off ? 0 : s.w); place.setW(sheet, off ? 0 : s.h); place.needsUpdate = true;
    const { lit, litSheets } = this.panels[panel], i = litSheets?.indexOf(sheet) ?? -1; if (i < 0) return;
    for (const m of lit!) { const p = m.geometry.getAttribute('iPlace'); p.setZ(i, off ? 0 : s.w); p.setW(i, off ? 0 : s.h); p.needsUpdate = true; }
  }

  /** Lights these sheets of a panel: they are drawn once more above all others, and shine on what is around them. Without any it is dark again. */
  light(panel: number, sheets: number[]) {
    const p = this.panels[panel], { group, uniforms, sheets: all } = p; p.lit?.forEach(m => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); }); p.lit = p.litSheets = undefined;
    if (!all || !sheets.length) return;
    const names = ['iPlace', 'iForm', 'iTint', 'iInk', 'iInkBox', 'iPin', 'iStick'];
    const some = Object.fromEntries(names.map(n => { const from = all.geometry.getAttribute(n).array; return [n, new Float32Array(sheets.flatMap(i => [...from.slice(i * 4, i * 4 + 4)]))]; }));
    const papers = paperMesh(some, sheets.length, all.material.uniforms, false, true); papers.renderOrder = 2.4;       // below the prints
    const glow = new Mesh(papers.geometry.clone(), new ShaderMaterial({ uniforms, vertexShader: glowVertex, fragmentShader: glowFragment, ...PAINT }));
    glow.position.copy(papers.position); glow.frustumCulled = false; glow.renderOrder = 2.3;
    p.lit = [glow, papers]; p.litSheets = sheets; group.add(glow, papers);
  }

  /** Something that belongs to the whole wall, not to one panel. */
  add(o: Object3D) { this.scene.add(o); this.across.push(o); }
  private across: Object3D[] = [];

  resize(width: number, height: number) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }

  /** `far` 0..1 from reading distance to one panel, `wide` 0..1 from there to the whole screen, `fold` 0..1 from flat to a zigzag */
  render({ view, far, wide, fold }: Pick<Camera, 'view' | 'far' | 'wide' | 'fold'>) {
    const a = this.screen, seen = view.h * this.camera.aspect, middle = squeezed(a, view.x, fold), squeeze = squeezed(a, 1, fold) - squeezed(a, 0, fold);
    this.shared.uFar.value = far; this.shared.uFold.value = fold; this.shared.uNight.value = this.lamp.amount * Math.min(1, this.lamp.reach / 30);
    this.room.set(a.wall.w / 2, a.wall.h / 2, a.wall.w / 2, Math.max(a.wall.h / 2, 12));
    this.rows.forEach((r, i) => i * a.columns < a.panels.length
      ? r.set(a.wall.w / 2, a.panels[i * a.columns].y + PANEL.h / 2, a.wall.w / 2 * squeeze, TALL / 2) : r.set(0, 0, 0, 0));
    this.panels.forEach(({ group, uniforms }, i) => {
      const p = pose(a, i, fold), side = p.turn > 0 ? 1 : -1;
      group.position.set(p.x, p.y, 0); group.rotation.y = p.turn;
      group.visible = !!uniforms.uPainting.value && Math.abs(p.x - middle) < (seen / 2 + PITCH) && Math.abs(p.y - view.y) < (view.h + TALL) / 2 + 1;
      // panels turned to the morning light are brighter; both get darker towards the hinge at the back
      const [left, right] = side > 0 ? [1 - 0.05 * fold, 1 - 0.2 * fold] : [1 - 0.1 * fold, 1 + 0.06 * fold];
      // in front of one panel its neighbours step back into the shade
      const aside = smooth(Math.max(Math.abs(p.x - middle) / PITCH, Math.abs(p.y - view.y) / TALL) * 1.6 - 0.4);
      const dim = (1 - 0.5 * aside * smooth(far * 2.5 - 1.5) * (1 - smooth(wide * 3))) * (i === this.spot.panel ? 1 : 1 - 0.55 * this.spot.amount);
      (uniforms.uLight.value as Vector2).set(left * dim, right * dim);
      const { lamp } = this; (uniforms.uLamp.value as Vector4).set(lamp.x - a.panels[i].x, lamp.y - a.panels[i].y, lamp.reach, lamp.amount);
    });
    this.camera.position.set(middle, view.y, view.h / 2 / Math.tan(FOV * Math.PI / 360));
    this.renderer.render(this.scene, this.camera);
  }

  /** One panel in its silk border as it hangs there now, but without the threads that run across the wall, seen from afar, `width` pixels wide. Off screen; the wall has to be rendered again afterwards. */
  picture(panel: number, width: number): HTMLCanvasElement {
    const w = Math.round(width), h = Math.round(width * TALL / PITCH), target = new WebGLRenderTarget(w, h, { depthBuffer: false }), pixels = new Uint8Array(w * h * 4);
    const { aspect } = this.camera, { amount } = this.spot, light = this.lamp.amount, alive = this.panels[panel].uniforms.uAlive, moved = alive.value, { x, y } = pose(this.screen, panel, 0);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.spot.amount = this.lamp.amount = 0; alive.value = 0;       // the still painting, not the middle of a blink
    const shown = this.across.filter(o => o.visible); shown.forEach(o => { o.visible = false; });
    this.renderer.setRenderTarget(target);
    this.render({ view: { x, y, h: TALL }, far: 1, wide: 0, fold: 0 });
    this.renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    this.renderer.setRenderTarget(null); target.dispose();
    this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); this.spot.amount = amount; this.lamp.amount = light; alive.value = moved; shown.forEach(o => { o.visible = true; });
    const c = document.createElement('canvas'), image = new ImageData(w, h); c.width = w; c.height = h;
    for (let row = 0; row < h; row++) image.data.set(pixels.subarray((h - 1 - row) * w * 4, (h - row) * w * 4), row * w * 4);
    c.getContext('2d')!.putImageData(image, 0, 0); return c;
  }
}

const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

function pickPaper(s: Sheet, r: number): number {
  if (s.backing) return PAPER.cut;
  const small = Math.min(s.w, s.h) < 0.52;
  const from = small ? [PAPER.deckle, PAPER.cut, PAPER.torn, PAPER.torn]
    : [PAPER.deckle, PAPER.deckle, PAPER.cut, PAPER.cut, PAPER.fold, PAPER.dogear, PAPER.ruled, PAPER.grid, PAPER.torn, PAPER.stitched];
  return from[Math.floor(r * from.length)];
}

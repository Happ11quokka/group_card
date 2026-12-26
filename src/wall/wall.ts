// Wall: draws the paper with three.js. Give it sheets and lines, tell it where the camera is.
import {
  CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MirroredRepeatWrapping,
  NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Texture, TextureLoader, Vector2, Vector4, WebGLRenderer,
} from 'three';
import { luminance, PANEL, rng, type Sheet } from '../layout';
import type { View } from '../camera';
import { InkSheet, type Composed, type InkBlock } from './ink';
import { findRooms, isCovered, letterSize, shareLines, type Written } from './writing';
import { paperFragment, paperVertex, wallFragment, wallVertex } from './shaders';

const FOV = 24;
/** cells of public/art/sheets.webp, see assets-src/pack.py */
const PAPER = { deckle: 0, cut: 1, fold: 2, dogear: 3, ruled: 4, grid: 5, torn: 6, stitched: 7 };
const PIN = { none: -1, wood: 0, brass: 1, tape: 2 };

export interface Art { sheets: Texture; pins: Texture; wall: Texture; silk: Texture; painting: Texture }

export async function loadArt(base: string, painting: string): Promise<Art> {
  const loader = new TextureLoader();
  const load = async (url: string) => {
    const t = await loader.loadAsync(url);
    t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4;
    return t;
  };
  const [sheets, pins, wall, silk, paint] = await Promise.all(
    [`${base}art/sheets.webp`, `${base}art/pins.webp`, `${base}art/wall.webp`, `${base}art/silk.webp`, painting].map(load));
  for (const t of [wall, silk]) t.wrapS = t.wrapT = MirroredRepeatWrapping;
  return { sheets, pins, wall, silk, painting: paint };
}

type Uniforms = Record<string, { value: unknown }>;

/** Sheets as one instanced draw. `own` = the visitor's own paper, see OWN in the shader. */
export function paperMesh(attributes: Record<string, Float32Array>, count: number, uniforms: Uniforms, own = false): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1);
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
  for (const [name, data] of Object.entries(attributes)) g.setAttribute(name, new InstancedBufferAttribute(data, 4));
  g.instanceCount = count;
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms, vertexShader: paperVertex, fragmentShader: paperFragment, defines: own ? { OWN: '' } : {},
    transparent: true, depthTest: false, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export class Wall {
  private renderer: WebGLRenderer;
  readonly scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 500);
  /** uniforms every paper on the wall uses */
  readonly shared: Uniforms;
  /** where a pin has just gone in: x, y, seconds since then, strength */
  readonly knock = new Vector4(0, 0, 9, 0);

  constructor(canvas: HTMLCanvasElement, art: Art) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.sortObjects = true;
    this.shared = {
      uSheets: { value: art.sheets }, uPins: { value: art.pins }, uWall: { value: art.wall }, uSilk: { value: art.silk },
      uPainting: { value: art.painting }, uFar: { value: 0 }, uPanel: { value: new Vector2(PANEL.w, PANEL.h) },
      uKnock: { value: this.knock },
    };
    const back = new Mesh(new PlaneGeometry(120, 120), new ShaderMaterial({
      uniforms: this.shared, vertexShader: wallVertex, fragmentShader: wallFragment, depthTest: false, depthWrite: false,
    }));
    back.position.set(PANEL.w / 2, PANEL.h / 2, 0); back.renderOrder = 0;
    this.scene.add(back);
  }

  /** The picture the paper blends into from afar. A video texture works as well. */
  setPainting(t: Texture) { this.shared.uPainting.value = t; }

  /** Puts up the sheets of a panel, in the given order. Returns which line went where. */
  hang(sheets: Sheet[], lines: string[], words: string[], seed: number): Written[] {
    const ink = new InkSheet(), random = rng(seed), rooms = findRooms(sheets);
    // every line can be broken into rows in a squarish and in a wide way
    const composed = lines.map((l, i) => [1.05, 2].map(wide => ink.compose(l, [0, 0, 1, 1, 2][i % 5], wide)));
    const written = shareLines(sheets, rooms, composed, seed), noteOn = new Map(written.map(w => [w.sheet, w]));
    const tiny = words.map((w, i) => ink.compose(w, i % 2, 1.5));
    const drawn = new Map<Composed, InkBlock | undefined>();
    const draw = (c: Composed) => { if (!drawn.has(c)) drawn.set(c, ink.write(c)); return drawn.get(c); };

    const n = sheets.length, at = (size: number) => new Float32Array(n * size);
    const place = at(4), form = at(4), tint = at(4), inkUv = at(4), inkBox = at(4), pin = at(4);
    sheets.forEach((s, i) => {
      const note = noteOn.get(i), room = rooms[i];
      let text = note && composed[note.line][note.shape];
      if (!text && room && random() < 0.6) text = tiny[Math.floor(random() * tiny.length)];
      const size = note ? note.size : text && room ? Math.min(letterSize(room, text) * 0.8, 0.14) : 0;
      const block = text && size > 0.05 ? draw(text) : undefined;
      const paper = pickPaper(s, random());
      const p = random(), px = (random() - 0.5) * s.w * 0.16, py = s.h * 0.42;
      const bare = s.backing || Math.min(s.w, s.h) < 0.42 || isCovered(sheets, i, px, py, 0.05);
      const kind = bare ? PIN.none : p < 0.42 ? PIN.wood : p < 0.74 ? PIN.brass : p < 0.94 ? PIN.tape : PIN.none;
      place.set([s.x, s.y, s.w, s.h], i * 4);
      form.set([s.rot, s.curl, paper, s.seed], i * 4);
      tint.set([...s.color, luminance(s.color) < 0.46 ? 1 : 0], i * 4);
      inkBox.set([0, 0, 1e-4, 1e-4], i * 4);
      if (block) {
        inkUv.set([block.u, block.v, block.du, block.dv], i * 4);
        inkBox.set([room!.x, room!.y, text!.w * size / 2, text!.h * size / 2], i * 4);
      }
      pin.set([kind, px, kind === PIN.tape ? s.h * 0.485 : py, (random() - 0.5) * (kind === PIN.tape ? 0.3 : 3)], i * 4);
    });

    const mesh = paperMesh({ iPlace: place, iForm: form, iTint: tint, iInk: inkUv, iInkBox: inkBox, iPin: pin }, n, { ...this.shared, uInk: { value: ink.texture } });
    mesh.renderOrder = 1;
    this.scene.add(mesh);
    ink.texture.needsUpdate = true;
    return written;
  }

  resize(width: number, height: number) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
  }

  render(view: View, far: number) {
    this.shared.uFar.value = far;
    this.camera.position.set(view.x, view.y, view.h / 2 / Math.tan(FOV * Math.PI / 360));
    this.renderer.render(this.scene, this.camera);
  }
}

function pickPaper(s: Sheet, r: number): number {
  if (s.backing) return PAPER.cut;
  const small = Math.min(s.w, s.h) < 0.52;
  const from = small ? [PAPER.deckle, PAPER.cut, PAPER.torn, PAPER.torn]
    : [PAPER.deckle, PAPER.deckle, PAPER.cut, PAPER.cut, PAPER.fold, PAPER.dogear, PAPER.ruled, PAPER.grid, PAPER.torn, PAPER.stitched];
  return from[Math.floor(r * from.length)];
}

// The visitor's own papers on the wall. Each is its own draw, on top of the examples, so that it can be held,
// pinned and taken off one by one. Also the two helpers shown while a paper is in the hand.
import { DataTexture, LinearFilter, Mesh, NoColorSpace, PlaneGeometry, RedFormat, ShaderMaterial, type Texture } from 'three';
import { PANEL, type Rgb } from '../layout';
import type { Size } from '../placing';
import { guideFragment, guideVertex, outlineFragment } from './shaders';
import { paperMesh, type Wall } from './wall';

const BRASS = 1;

export class OwnNote {
  /** centre in panel units, turn in radians, size as a factor */
  x = 0; y = 0; rot = 0; scale = 1;
  private place = new Float32Array(4); private form = new Float32Array(4);
  private knobs = { uLift: { value: 1 }, uPinIn: { value: 0 }, uSoak: { value: 0 }, uFade: { value: 1 }, uLit: { value: 0 } };
  private mesh;

  constructor(private wall: Wall, panel: number, face: Texture, color: Rgb, readonly size: Size, sheet: number, seed: number, at = { x: 0, y: size.h * 0.43 }) {
    this.form.set([0, 0.25, sheet, seed]);
    const pin = new Float32Array([BRASS, at.x, at.y, 0.4]);
    this.mesh = paperMesh({ iPlace: this.place, iForm: this.form, iTint: new Float32Array([...color, 0]), iInk: new Float32Array(4), iInkBox: new Float32Array([0, 0, 1, 1]), iPin: pin },
      1, { ...wall.panels[panel].uniforms, ...this.knobs, uFace: { value: face } }, true);
    wall.panels[panel].group.add(this.mesh);
  }

  /** Shows another picture, for example once a photo has been found. */
  set face(t: Texture) { const u = this.mesh.material.uniforms.uFace; (u.value as Texture).dispose(); u.value = t; }

  /** Over to another panel; x and y count from that one afterwards. */
  change(panel: number, x: number, y: number) {
    const { group, uniforms } = this.wall.panels[panel];
    group.add(this.mesh); Object.assign(this.mesh.material.uniforms, uniforms); Object.assign(this, { x, y }); this.move();
  }

  /** 1 = in the hand, 0 = flat on the wall */
  set lift(v: number) { this.knobs.uLift.value = v; }
  get lift() { return this.knobs.uLift.value; }
  /** 0 = no pin, 1 = pin is in */
  set pin(v: number) { this.knobs.uPinIn.value = v; }
  /** 1 = takes on the painting from afar like every other paper */
  set soak(v: number) { this.knobs.uSoak.value = v; }
  get soak() { return this.knobs.uSoak.value; }
  /** 1 = keeps its light while a topic is lit */
  set lit(v: number) { this.knobs.uLit.value = v; }
  /** 0 = not there, for example because it is in the visitor's hand */
  set fade(v: number) { this.knobs.uFade.value = v; }
  get fade() { return this.knobs.uFade.value; }
  set order(v: number) { this.mesh.renderOrder = v; }

  /** Call after changing x, y, rot or scale. */
  move() {
    const k = this.scale * (1 + this.lift * 0.05);
    this.place.set([this.x, this.y, this.size.w * k, this.size.h * k]); this.form[0] = this.rot;
    this.mesh.geometry.getAttribute('iPlace').needsUpdate = this.mesh.geometry.getAttribute('iForm').needsUpdate = true;
  }

  /** Straight onto the wall, as after a reload. */
  hang(x: number, y: number, rot: number) {
    Object.assign(this, { x, y, rot, scale: 1 }); this.lift = 0; this.pin = 1; this.soak = 1; this.move();
  }

  contains(x: number, y: number, margin = 0): boolean {
    const dx = x - this.x, dy = y - this.y, c = Math.cos(this.rot), s = Math.sin(this.rot);
    return Math.abs(dx * c + dy * s) < this.size.w / 2 + margin && Math.abs(dy * c - dx * s) < this.size.h / 2 + margin;
  }

  dispose() {
    this.mesh.removeFromParent();
    (this.mesh.material.uniforms.uFace.value as Texture).dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose();
  }
}

/** Shades everything that does not suit the paper, and outlines where it would come to lie. */
export class Guide {
  private shade; private outline;
  constructor(private wall: Wall) {
    const make = (w: number, h: number, fragmentShader: string, order: number, more = {}) => {
      const m = new Mesh(new PlaneGeometry(w, h), new ShaderMaterial({
        uniforms: { uShow: { value: 0 }, ...more }, vertexShader: guideVertex, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
      }));
      m.renderOrder = order; m.frustumCulled = false; m.visible = false; return m;
    };
    this.shade = make(PANEL.w, PANEL.h, guideFragment, 40, { uMatch: { value: null } });
    this.outline = make(1.12, 1.12, outlineFragment, 41);
  }

  /** `match` is Places.match. */
  use(panel: number, match: Float32Array, width: number, height: number) {
    const px = new Uint8Array(match.length);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) px[(height - 1 - y) * width + x] = match[y * width + x] * 255;
    (this.shade.material.uniforms.uMatch.value as Texture | null)?.dispose();
    const t = new DataTexture(px, width, height, RedFormat);
    t.colorSpace = NoColorSpace; t.minFilter = t.magFilter = LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    this.shade.material.uniforms.uMatch.value = t;
    this.wall.panels[panel].group.add(this.shade, this.outline); this.wall.spot.panel = panel;
  }

  set show(v: number) { this.shade.material.uniforms.uShow.value = v; this.shade.visible = v > 0.004; this.wall.spot.amount = v; }
  get show() { return this.shade.material.uniforms.uShow.value as number; }

  mark(at: { x: number; y: number; rot: number } | undefined, size: Size, strength = 1) {
    this.outline.visible = !!at; if (!at) return;
    this.outline.position.set(at.x - PANEL.w / 2, at.y - PANEL.h / 2, 0); this.outline.rotation.z = at.rot; this.outline.scale.set(size.w, size.h, 1);
    this.outline.material.uniforms.uShow.value = strength;
  }
}

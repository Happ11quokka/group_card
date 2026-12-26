import type { Camera, View } from '../camera';
import type { PanelInfo } from '../data/panels';
import type { Painting } from '../layout';
import type { FaceArt } from '../wall/face';
import type { Wall } from '../wall/wall';

/** What the writing flow needs from the page around it. */
export interface Scene {
  stage: HTMLElement; app: HTMLElement;
  camera: Camera; wall: Wall; art: FaceArt;
  /** the panel new lines go onto */
  panel: PanelInfo; painting: Painting;
  /** no movement wanted */
  calm(): boolean;
  fly(to: View, ms: number): void;
  /** draw again */
  changed(): void;
  /** text of the example closest to a spot, for describing it in words */
  neighbour(x: number, y: number): string | undefined;
  /** tells screen readers what has just happened */
  say(text: string): void;
}

export const el = <T extends HTMLElement>(root: ParentNode, selector: string) => root.querySelector(selector) as T;

/** Screen point -> panel units. */
export function toWall(c: Camera, px: number, py: number) {
  return { x: c.view.x + (px - c.width / 2) / c.pxPerUnit, y: c.view.y - (py - c.height / 2) / c.pxPerUnit };
}
export function toScreen(c: Camera, x: number, y: number) {
  return { x: c.width / 2 + (x - c.view.x) * c.pxPerUnit, y: c.height / 2 - (y - c.view.y) * c.pxPerUnit };
}

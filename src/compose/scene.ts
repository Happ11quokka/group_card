import type { Camera } from '../camera';
import type { PanelInfo } from '../data/panels';
import type { Painting } from '../layout';
import type { FaceArt } from '../wall/face';
import type { Wall } from '../wall/wall';

/** What the writing flow needs from the page around it. Panels are numbered as in `panels`. */
export interface Scene {
  stage: HTMLElement; app: HTMLElement;
  camera: Camera; wall: Wall; art: FaceArt; panels: PanelInfo[];
  /** the painting a panel's places are worked out from; undefined until its paper is up */
  painting(panel: number): Painting | undefined;
  /** the panel the visitor stands at */
  here(): number;
  /** moves in front of a spot of a panel; `h` = height of the visible area */
  approach(panel: number, at: { x: number; y: number }, h: number, ms: number): void;
  /** no movement wanted */
  calm(): boolean;
  /** draw again */
  changed(): void;
  /** text of the example closest to a spot, for describing it in words */
  neighbour(panel: number, x: number, y: number): string | undefined;
  /** tells screen readers what has just happened */
  say(text: string): void;
}

export const el = <T extends HTMLElement>(root: ParentNode, selector: string) => root.querySelector(selector) as T;

/** Screen point -> coordinates of a panel. Both only hold while the folding screen is flat, that is up to the distance of one panel. */
export function toPanel(c: Camera, panel: number, px: number, py: number) {
  const o = c.screen.panels[panel];
  return { x: c.view.x - o.x + (px - c.width / 2) / c.pxPerUnit, y: c.view.y - o.y - (py - c.height / 2) / c.pxPerUnit };
}
export function toScreen(c: Camera, panel: number, x: number, y: number, view = c.view) {
  const o = c.screen.panels[panel], k = c.height / view.h;
  return { x: c.width / 2 + (x + o.x - view.x) * k, y: c.height / 2 - (y + o.y - view.y) * k };
}

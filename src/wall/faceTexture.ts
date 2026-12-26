// The painted side of an own paper (face.ts) as a texture for the wall.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import type { Draft } from '../line';
import { paintFace, planOf, type FaceArt } from './face';

/** `sharp`: 1 = as sharp as one can see on the wall, 0.5 = a quarter of the memory. In the hand a line is painted anew anyway. */
export function drawFace(draft: Draft, art: FaceArt, sharp = 1): CanvasTexture {
  const c = paintFace(draft, art, planOf(draft.form).px * sharp);
  const tex = new CanvasTexture(c);
  tex.colorSpace = NoColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4;
  tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter;
  tex.onUpdate = () => { c.width = c.height = 0; };          // it is on the graphics chip now; phones allow little memory for canvases
  return tex;
}

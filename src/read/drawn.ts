// A decorated paper in the hand: everything its writer has made, painted anew as sharp as the screen, and its topics to be touched.
import { MARGIN, tall } from '../pieces';
import type { Draft } from '../line';
import { paintFace, tagBoxes, type FaceArt } from '../wall/face';
import type { Paper } from './reader';

const pen = document.createElement('canvas').getContext('2d')!;

export const drawn = (draft: Draft, art: FaceArt): Required<Pick<Paper, 'tags' | 'write'>> => ({
  tags: w => tagBoxes(draft, pen).map(b => { const high = Math.max(44, b.h * w); return { topic: b.topic, x: b.x * w - 4, y: (b.y + b.h / 2) * w - high / 2, w: b.w * w + 8, h: high }; }),
  write: (on, w) => {
    const face = paintFace(draft, art, Math.round(w * Math.min(3, Math.max(2, devicePixelRatio))));      // larger than the paper, pieces may stick out
    face.style.cssText = `position:absolute;left:${-MARGIN * w}px;top:${-MARGIN * w}px;width:${(1 + 2 * MARGIN) * w}px;height:${(tall(draft.form) + 2 * MARGIN) * w}px`; on.append(face);
  },
});

/** The names of what is stuck on it, for those who do not see it. */
export const stuckOn = (draft: Pick<Draft, 'stickers'>, art: FaceArt) => { const all = draft.stickers.map(p => art.pictures.of(p.kind)?.name).filter(Boolean); return all.length ? `꾸민 것: ${all.join(', ')}` : ''; };

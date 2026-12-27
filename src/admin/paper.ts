// The paper of a line as everybody will see it once it is approved: colour, stickers and seal, painted by the same code as in the hand on the
// public wall. Without 3D. A line of nothing but words on the usual yellow paper is only said to be one.
import { formOf, MINDS, paperOf, type Draft } from '../line';
import { DRAWN, EMOJI, EMOJI_KIND, MARGIN, tall } from '../pieces';
import type { PublicLine } from '../shared/api';
import { HAND, loadFaceArt, paintFace, planOf } from '../wall/face';

/** px of the picture's width: twice what it takes on the screen */
const SHARP = 512;
const nameOf = (kind: string) => DRAWN.find(d => d.kind === kind)?.name ?? EMOJI.find(([sign]) => EMOJI_KIND + sign === kind)?.[1] ?? kind;
/** fetched when the first paper is to be painted; one that did not come is asked for again with the next */
let art: ReturnType<typeof loadFaceArt> | undefined;
const pictures = () => art ??= loadFaceArt(import.meta.env.BASE_URL).catch(e => { art = undefined; throw e; });

/** Only those near the window keep their picture: a phone has little memory for very many. */
const near = new IntersectionObserver(all => { for (const { target, isIntersecting } of all) if (isIntersecting) void paint.get(target)?.(); else target.querySelector('canvas')?.remove(); }, { rootMargin: '800px' }), paint = new WeakMap<Element, () => Promise<void>>();

export function looks(line: PublicLine): HTMLElement {
  const { color, adjective } = paperOf(line.paper), stuck = line.stickers.map(s => nameOf(s.kind)), box = document.createElement('div'), words = document.createElement('p'); box.className = 'looks'; words.className = 'about';
  if (!stuck.length && !line.mind && line.paper === 'yellow' && line.form === 'memo') { words.textContent = '노란 메모지에 글만 있어요.'; box.append(words); return box; }
  words.textContent = `이렇게 보여요: ${adjective} ${formOf(line.form).name}${line.mind ? `, ${line.mind} 도장` : ''}${stuck.length ? `, ${stuck.join(', ')} 스티커` : ''}`;
  const sheet = document.createElement('div'), skin = document.createElement('i'), high = tall(line.form), cell = planOf(line.form).sheet, draft: Draft = { ...line, topics: [], mind: MINDS.find(m => m.key === line.mind)?.key }; sheet.className = 'looks-paper'; sheet.ariaHidden = 'true'; skin.className = 'skin';
  sheet.style.cssText = `aspect-ratio:${1 / high};--paper:rgb(${color.map(v => Math.round(v * 255)).join(' ')});--sheet:${cell % 4 * 33.333}% ${Math.floor(cell / 4) * 100}%`; sheet.append(skin);
  let busy = false; paint.set(sheet, async () => {
    if (busy || sheet.querySelector('canvas')) return; busy = true;
    try {
      const [art] = await Promise.all([pictures(), document.fonts.load(HAND.font.replace('#', '20'), line.text).catch(() => {})]), face = paintFace(draft, art, SHARP);
      face.style.cssText = `position:absolute;left:${-MARGIN * 100}%;top:${-MARGIN / high * 100}%;width:${(1 + 2 * MARGIN) * 100}%;height:${(1 + 2 * MARGIN / high) * 100}%`; sheet.querySelector('canvas')?.remove(); sheet.append(face); box.dataset.painted = '';
    } catch (e) { console.warn('paper', e); } finally { busy = false; }                   // the words below it say what is on it
  });
  near.observe(sheet); box.append(sheet, words); return box;
}

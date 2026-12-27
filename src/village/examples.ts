// Three sheets of hanji on the empty wall of the study, with what has changed in a few large letters. They are a picture: the words
// themselves, with their sources, are read on the page (src/changes/list.ts), which opens when the sheets are pressed.
import { CanvasTexture, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { CHANGES } from '../data/changes';
import { STANDS } from './plan';

const EDGES = ['#1f4fa3', '#2c7a56', '#c8321f'];
/** dots per unit of the wall */
const FINE = 360;
/** where the sheets hang: right of the middle, beside the sheep that stands before the wall on the left */
const LEFT = 1.1, GAP = 0.09;

export async function examples() {
  const { x, y, z, width, height } = STANDS.examples, wide = width - LEFT, c = document.createElement('canvas'); c.width = wide * FINE; c.height = height * FINE;
  const p = c.getContext('2d')!, each = (wide - GAP * (CHANGES.length - 1) - 0.06) / CHANGES.length * FINE, high = c.height - 0.07 * FINE, size = each / 4.5;
  await document.fonts.load(`700 ${size}px "Gowun Batang"`, CHANGES.flatMap(e => e.wall).join('')).catch(() => []);                    // another letter is better than no sheet
  CHANGES.forEach(({ wall }, i) => {
    p.save(); p.translate(0.03 * FINE + i * (each + GAP * FINE), 0.02 * FINE); p.shadowColor = '#4a2c1a88'; p.shadowBlur = 9; p.shadowOffsetY = 5; p.fillStyle = '#fffaf0'; p.fillRect(0, 0, each, high);
    p.shadowColor = 'transparent'; p.fillStyle = EDGES[i % EDGES.length]; p.fillRect(0, 0, each, high * 0.06);
    p.fillStyle = '#2a2428'; p.textAlign = 'center'; p.textBaseline = 'middle';
    wall.forEach((words, k) => { p.font = `700 ${size}px "Gowun Batang", serif`; const by = Math.min(1, each * 0.92 / p.measureText(words).width); p.font = `700 ${size * by}px "Gowun Batang", serif`; p.fillText(words, each / 2, high * (0.26 + k * 0.27)); });
    p.restore();
  });
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace; map.minFilter = LinearMipmapLinearFilter; map.anisotropy = 4;
  const sheets = new Mesh(new PlaneGeometry(wide, height), new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02 })); sheets.position.set(x + LEFT / 2, y, z + 0.06); return sheets;
}

import { PNG } from 'pngjs';

export interface Picture { width: number; height: number; rgb: Float32Array }
export interface Box { x: number; y: number; width: number; height: number }

export const readPng = (buffer: Buffer): Picture => {
  const p = PNG.sync.read(buffer), rgb = new Float32Array(p.width * p.height * 3);
  for (let i = 0; i < p.width * p.height; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = p.data[i * 4 + k] / 255;
  return { width: p.width, height: p.height, rgb };
};

/** Averages a part of a picture into w x h cells. */
export function shrink(p: Picture, box: Box, w: number, h: number): Picture {
  const rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(box.x + x / w * box.width), x1 = Math.max(x0 + 1, Math.floor(box.x + (x + 1) / w * box.width));
    const y0 = Math.floor(box.y + y / h * box.height), y1 = Math.max(y0 + 1, Math.floor(box.y + (y + 1) / h * box.height));
    let n = 0; const s = [0, 0, 0];
    for (let j = Math.max(0, y0); j < Math.min(p.height, y1); j++) for (let i = Math.max(0, x0); i < Math.min(p.width, x1); i++) {
      n++; for (let k = 0; k < 3; k++) s[k] += p.rgb[(j * p.width + i) * 3 + k];
    }
    for (let k = 0; k < 3; k++) rgb[(y * w + x) * 3 + k] = s[k] / Math.max(1, n);
  }
  return { width: w, height: h, rgb };
}

export const mirror = (p: Picture): Picture => {
  const rgb = new Float32Array(p.rgb.length);
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) for (let k = 0; k < 3; k++)
    rgb[(y * p.width + x) * 3 + k] = p.rgb[(y * p.width + p.width - 1 - x) * 3 + k];
  return { ...p, rgb };
};

/** 1 = the same picture, 0 = nothing in common. Overall brightness and contrast do not matter. */
export function similarity(a: Picture, b: Picture): number {
  let total = 0;
  for (let k = 0; k < 3; k++) {
    const n = a.width * a.height; let ma = 0, mb = 0, ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < n; i++) { ma += a.rgb[i * 3 + k] / n; mb += b.rgb[i * 3 + k] / n; }
    for (let i = 0; i < n; i++) { const p = a.rgb[i * 3 + k] - ma, q = b.rgb[i * 3 + k] - mb; ab += p * q; aa += p * p; bb += q * q; }
    total += ab / Math.sqrt(aa * bb || 1);
  }
  return total / 3;
}

/** Mean colour distance, 0..1. */
export function colorGap(a: Picture, b: Picture): number {
  let s = 0; const n = a.width * a.height;
  for (let i = 0; i < n; i++) s += Math.hypot(...[0, 1, 2].map(k => a.rgb[i * 3 + k] - b.rgb[i * 3 + k])) / Math.sqrt(3);
  return s / n;
}

const light = (p: Picture, i: number) => p.rgb[i * 3] * 0.299 + p.rgb[i * 3 + 1] * 0.587 + p.rgb[i * 3 + 2] * 0.114;

/** How much fine relief (edges, shadows) there is: mean brightness step between neighbouring pixels. */
export function relief(p: Picture, box: Box): number {
  let s = 0, n = 0;
  for (let y = Math.ceil(box.y); y < box.y + box.height - 1; y++) for (let x = Math.ceil(box.x); x < box.x + box.width - 1; x++) {
    const i = y * p.width + x; n++;
    s += Math.abs(light(p, i) - light(p, i + 1)) + Math.abs(light(p, i) - light(p, i + p.width));
  }
  return s / n;
}

/** WCAG contrast between the darkest and lightest 3 % of an area. */
export function contrast(p: Picture, box: Box): number {
  const l: number[] = [], lin = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  for (let y = Math.floor(box.y); y < box.y + box.height; y++) for (let x = Math.floor(box.x); x < box.x + box.width; x++) {
    const o = (y * p.width + x) * 3; if (x < 0 || y < 0 || x >= p.width || y >= p.height) continue;
    l.push(0.2126 * lin(p.rgb[o]) + 0.7152 * lin(p.rgb[o + 1]) + 0.0722 * lin(p.rgb[o + 2]));
  }
  l.sort((a, b) => a - b);
  return (l[Math.floor(l.length * 0.97)] + 0.05) / (l[Math.floor(l.length * 0.03)] + 0.05);
}

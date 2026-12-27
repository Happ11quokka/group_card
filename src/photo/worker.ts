// Cuts the subject out of a photo, away from the page's own thread. The model and its engine come from our own
// server and are fetched only when this worker is started; the photo never leaves it except back to the page.
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import engine from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { agreement, blurred, dieCut, forModel, LONGEST, mirror, part, resample, SIDE, subject, type Cut, type Frame, type Mask, type Pixels } from './cut';
import model from './u2netp.onnx?url';

/** 'prepare' fetches the model already while the visitor is still choosing a picture. */
export type Ask = 'prepare' | { id: number; photo: Pixels };
export type Answer = { loaded: number } | { ready: true } | { id: number; cut?: Cut } | { id: number; failed: string };

const tell = (a: Answer, move: Transferable[] = []) => self.postMessage(a, { transfer: move });
/** Both files unpacked, about; only for the progress shown. */
const ALL = 14_850_000 + 4_575_000;
/** ms the first look may take for a second one to be worth waiting for */
const PATIENCE = 4000;

let got = 0;
async function fetchAll(url: string): Promise<Uint8Array> {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`${r.status} ${url}`);
  const parts: Uint8Array[] = []; let n = 0;
  for (const reader = r.body.getReader(); ;) {
    const { done, value } = await reader.read(); if (done) break;
    parts.push(value); n += value.length; got += value.length; tell({ loaded: Math.min(1, got / ALL) });
  }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}

let session: Promise<InferenceSession> | undefined;
function prepare(): Promise<InferenceSession> {
  if (session) return session;
  got = 0; session = (async () => {
    const [wasm, net] = await Promise.all([fetchAll(engine), fetchAll(model)]);
    env.wasm.numThreads = 1; env.wasm.wasmBinary = wasm.buffer as ArrayBuffer;       // several threads would need headers that shut out other things
    const made = await InferenceSession.create(net, { executionProviders: ['wasm'] });
    env.wasm.wasmBinary = undefined; tell({ ready: true }); return made;             // the memory of a phone is small
  })();
  session.catch(() => { session = undefined; }); return session;
}

async function look(s: InferenceSession, photo: Pixels, f: Frame, mirrored: boolean): Promise<Mask> {
  const small = resample(photo, f, SIDE, SIDE), input = new Tensor('float32', forModel(mirrored ? mirror(small) : small), [1, 3, SIDE, SIDE]);
  // the first output is the best one, the other six are steps on the way
  const out = await s.run({ [s.inputNames[0]]: input }, [s.outputNames[0]]), t = out[s.outputNames[0]], data = Float32Array.from(t.data as Float32Array); t.dispose(); input.dispose();
  let lo = 1, hi = 0; for (const v of data) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  // spread it as in training, but do not blow up a guess that is no guess at all
  if (hi > 0.35) for (let i = 0; i < data.length; i++) data[i] = (data[i] - lo) / (hi - lo);
  if (mirrored) for (let y = 0; y < SIDE; y++) data.subarray(y * SIDE, (y + 1) * SIDE).reverse();
  return { width: SIDE, height: SIDE, data };
}

const grown = (b: Frame, by: number): Frame => {
  const x = Math.max(0, b.x - b.w * by), y = Math.max(0, b.y - b.h * by); return { x, y, w: Math.min(1, b.x + b.w * (1 + by)) - x, h: Math.min(1, b.y + b.h * (1 + by)) - y };
};
const inside = (b: Frame, p: Pixels): Frame => ({ x: b.x * p.width, y: b.y * p.height, w: b.w * p.width, h: b.h * p.height });

async function cut(photo: Pixels): Promise<Cut | undefined> {
  const shape = ownShape(photo); if (shape) return dieCut(photo, shape);
  const s = await prepare(), start = performance.now(), first = await look(s, photo, { x: 0, y: 0, w: photo.width, h: photo.height }, false), box = subject(first); if (!box) return undefined;
  // Look twice: once more from closer by and mirrored. What one look misses, the other mostly sees. A slow phone looks once.
  const frame = grown(box, 0.25), mask = part(first, frame); let doubt = blurred(mask) > 0.45;
  if (performance.now() - start < PATIENCE) {
    const again = await look(s, photo, inside(frame, photo), true); doubt ||= agreement(mask, again) < 0.75;       // two looks that see different things
    for (let i = 0; i < mask.data.length; i++) mask.data[i] = Math.max(mask.data[i], again.data[i]);
  }
  const f = inside(frame, photo), k = Math.min(1, LONGEST / Math.max(f.w, f.h));
  const done = dieCut(resample(photo, f, Math.max(1, Math.round(f.w * k)), Math.max(1, Math.round(f.h * k))), mask); if (!done) return undefined;
  const share = done.share * frame.w * frame.h; return { ...done, doubt: doubt || done.doubt || share < 0.015 || share > 0.88 };
}

/** A drawing whose background is already empty needs no model. */
function ownShape(p: Pixels): Mask | undefined {
  const n = p.width * p.height, data = new Float32Array(n); let clear = 0;
  for (let i = 0; i < n; i++) { data[i] = p.data[i * 4 + 3] / 255; if (data[i] < 0.1) clear++; }
  return clear > n * 0.02 ? { width: p.width, height: p.height, data } : undefined;
}

self.onmessage = async (e: MessageEvent<Ask>) => {
  if (e.data === 'prepare') { prepare().catch(() => {}); return; }        // tried again, and told, when it is needed
  const { id, photo } = e.data;
  try { const done = await cut(photo); tell({ id, cut: done }, done ? [done.data.buffer] : []); } catch (error) { tell({ id, failed: String(error) }); }
};

#!/usr/bin/env python3
"""Joins the generated clips of the six panels into the one video of the page, so that a phone never plays more than one.

usage: python3 assets-src/pack-motion.py [panel ...]      (needs ffmpeg, Pillow, numpy, OpenCV)
Writes public/motion/screen.mp4 and src/data/motion.json (where and when each panel is in it). Cleaned clips are kept in
assets-src/raw/motion-<panel>.npy: name panels to clean only those again, or "-" to clean none.

The clips do not start together: the movement wanders over the folding screen in reading order while the rest is still.

A generated clip never quite equals the painting it started from: colours are a little off and flat areas shimmer.
So everything that does not move is taken from the painting itself, the rest gets the painting's colours, and the
first and last frames fade into the painting. That also keeps the file small.
"""
import json, subprocess, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MAIN = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
RAW = MAIN / 'assets-src/raw'
W, H, FPS = 720, 1280, 24                            # size at which clips are cleaned
JOIN = 6                                             # frames that lead from the painting into the clip and back
COLS, CELL, EDGE = 3, (540, 960), 8                  # the edge around a cell repeats its colours: small mipmaps mix neighbours
STEP = 2.4                                           # seconds after which the next panel begins

# panel: (clip, painting), originals in assets-src/raw. In the order in which they move and lie in the video.
CLIPS = {
    'sunrise': ('m8-sunrise-a.mp4', 'p7-sunrise-h.png'),
    'tiger': ('m5-tiger-b.mp4', 'p4-tiger-pine-a.png'),
    'sheep': ('m8-sheep-a.mp4', 'p7-sheep-a.png'),
    'pouch': ('m8-pouch-b.mp4', 'p7-pouch-d.png'),
    'kite': ('m8-kite-c.mp4', 'p7-kite-a.png'),
    'maehwa': ('m8-maehwa-d.mp4', 'p7-maehwa-m.png'),
}
MOVES = 34                                           # change of colour that counts as movement, 0..255

def blur(a, r):
    """Gaussian blur of an H x W x 3 or H x W array of 0..255"""
    f = lambda c: np.asarray(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)
    return f(a) if a.ndim == 2 else np.dstack([f(a[..., k]) for k in range(3)])

def terms(a):
    r, g, b = (a.reshape(-1, 3).astype(np.float32) / 255).T
    return np.stack([np.ones_like(r), r, g, b, r * r, g * g, b * b, r * g, g * b, b * r], 1)

def sky(paint):
    """Sunrise only: the ground with sun and moon. The clip lets the hidden sun shine through the gaps of the right pine."""
    p = blur(paint, 1.2); top = p[40:120, 100:600].reshape(-1, 3).mean(0)
    free = (np.abs(p - top).max(2) < 40) | (p[..., 0] > 190) & (p[..., 1] > 130)
    free[int(H * 0.40):] = False                     # nothing of the sky there but slits between the pines
    im = Image.fromarray((free * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    ImageDraw.floodfill(im, (W // 2, 20), 128)
    return Image.fromarray(((np.asarray(im) == 128) * 255).astype(np.uint8))

def even(f, ground, mask):
    """What a moving thing uncovers is the plain ground, a shade off: brings it to the ground of the painting."""
    near = np.clip(2 - np.abs(blur(f, 2) - ground).max(2) / 14, 0, 1)[..., None]
    there = near[..., 0] * mask[..., 0] > 0.9
    return f + (ground - np.median(f[there], 0)) * near if there.sum() > 400 else f

def petals(frames, paint, fit):
    """Maehwa only. The clip's petal flies well, but it is three times too big and an egg. Its flight and its paper are kept,
    cut to the size and the round shape of the painted petals; a cream one follows later on the mirrored way."""
    paper = blur(frames[110], 2)[790, 185]; before = blur(frames[0], 2); way = {}
    for i, f in enumerate(frames):
        f = blur(f, 2); m = ((np.abs(f - paper).max(2) < 26) & (np.abs(f - before).max(2) > 25)).astype(np.uint8)
        _, label, stats, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)))
        if len(stats) < 2 or stats[1:, 4].max() < 15000: continue
        edge = cv2.findContours((label == 1 + stats[1:, 4].argmax()).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0][0]
        (x, y), size, turn = cv2.fitEllipse(cv2.convexHull(edge))
        if y > size[1] / 2 and y < 1165: way[i] = (x, y, turn)
    k = np.array(sorted(way)); x, y, turn = np.array([way[i] for i in k]).T
    smooth = lambda v: np.convolve(np.pad(v, 3, 'edge'), np.ones(7) / 7, 'valid')
    t = np.arange(k[0], k[-1] + 1); x, y, turn = (np.interp(t, k, smooth(v)) for v in (x, y, np.unwrap(turn, period=180)))
    # in from above the picture and out below it
    on = np.arange(1, 13); x = np.r_[x[0] + (x[0] - x[6]) / 6 * on[::-1], x, x[-1] + (x[-1] - x[-7]) / 6 * on * 0.6]
    y = np.r_[y[0] + (y[0] - y[6]) / 6 * on[::-1], y, y[-1] + 4 * on + 1.4 * on ** 2]
    turn = np.r_[np.full(12, turn[0]), turn, turn[-1] - 4 * on]; t = np.arange(t[0] - 12, t[-1] + 13)

    # pink: to the jar, a rest, down its side. A small petal has to sit further in to lie on the jar.
    sit = np.interp(t, [62, 90, 116, 132], [0, 1, 1, 0]); first = {int(i): (a + 52 * s, b + 26 * s, c) for i, a, b, c, s in zip(t, x, y, turn, sit)}
    # cream: mirrored, without the rest, past the jar on the right
    a, b = np.searchsorted(t, 76), np.searchsorted(t, 122); gap = np.linspace(0, 1, 10)[1:-1]
    join = lambda v: np.r_[v[:a], v[a] + (v[b] - v[a]) * gap, v[b:]]
    x2, y2, turn2 = join(x), join(y), join(turn); x2 = 720 - x2 + np.interp(y2, [0, 700, 1000, 1250], [40, 95, 95, 250])
    second = {64 + i: (p, q, -r) for i, (p, q, r) in enumerate(zip(x2, y2, turn2))}

    piece = (terms(frames[104][741:821, 146:226]) @ fit).reshape(80, 80, 3); pink, cream = blur(paint, 3)[272, 646], blur(paint, 3)[62, 100]
    own = piece.reshape(-1, 3).mean(0); v, u = np.mgrid[-40:40, -40:40] + 0.5
    r = np.hypot(u / 28, v / 33 * (1 - 0.07 * v / 33)) * (1 + 0.012 * np.sin(5 * np.arctan2(v, u)))   # broad and round at one end, a little narrower at the other
    shape = np.clip((1 - r) * 28 + 0.5, 0, 1).astype(np.float32)
    out = []
    for i in range(len(frames)):
        f = paint.copy()
        for flight, colour in (second, cream), (first, pink):
            if i not in flight: continue
            px, py, a = flight[i]; put = lambda im, dx, dy: cv2.warpAffine(im.astype(np.float32), cv2.getRotationMatrix2D((39.5, 39.5), -a, 1) + [[0, 0, px + dx - 39.5], [0, 0, py + dy - 39.5]], (W, H), flags=cv2.INTER_CUBIC)
            f *= 1 - 0.30 * cv2.GaussianBlur(put(shape, 3, 5), (0, 0), 3)[..., None]
            on = np.clip(put(shape, 0, 0), 0, 1)[..., None]; f = f * (1 - on) + put(np.clip(piece * colour / own, 0, 255), 0, 0) * on
        out.append(f)
    return out

def cell(a):
    """one frame as it lies in the video"""
    w, h = CELL[0] - 2 * EDGE, CELL[1] - 2 * EDGE
    small = np.asarray(Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS))
    return np.pad(small, ((EDGE, EDGE), (EDGE, EDGE), (0, 0)), 'edge')

def clean(panel):
    clip, still = CLIPS[panel]
    paint = np.asarray(Image.open(RAW / still).convert('RGB').resize((W, H), Image.LANCZOS), np.float32)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', RAW / clip, '-map', '0:v', '-fps_mode', 'passthrough', '-vf', f'scale={W}:{H}:flags=lanczos',
                          '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3); n = len(frames)

    first = blur(frames[0], 1.5)
    moved = np.zeros((H, W), np.float32)
    for f in frames[::2]: moved = np.maximum(moved, np.abs(blur(f, 1.5) - first).max(2))
    print(f'{panel}: {n} frames, share of the picture that moves {(moved > MOVES).mean():.1%}', flush=True)
    mask = Image.fromarray(((moved > MOVES) * 255).astype(np.uint8))
    # single specks are shimmer, not movement; then some room around what moves, with a soft edge
    mask = mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    mask = mask.filter(ImageFilter.MaxFilter(61)).filter(ImageFilter.MinFilter(37)).filter(ImageFilter.GaussianBlur(5))
    if panel == 'sunrise': mask = Image.fromarray(np.minimum(np.asarray(mask), np.asarray(sky(paint).filter(ImageFilter.GaussianBlur(0.8)))))
    mask.save(RAW / f'motion-{panel}-mask.png'); mask = np.asarray(mask, np.float32)[..., None] / 255

    # how the clip's colours turn into the painting's: learnt from the first frame, colour by colour and not place by
    # place, so that an orange tail stays orange where there was sky before
    fit, *_ = np.linalg.lstsq(terms(blur(frames[0], 3))[::37], blur(paint, 3).reshape(-1, 3)[::37], rcond=None)
    ground = np.median(paint[60:200, 20:60].reshape(-1, 3), 0)
    if panel == 'maehwa': frames, fit, mask = petals(frames, paint, fit), None, 1
    out = [cell(paint)]                              # the still picture, then the clip
    for i, f in enumerate(frames):
        if fit is not None: f = even((terms(f) @ fit).reshape(H, W, 3), ground, mask)
        join = min(1, i / JOIN, (n - 1 - i) / JOIN)
        out.append(cell(paint + (f - paint) * mask * join))
    np.save(RAW / f'motion-{panel}.npy', np.stack(out))

def film():
    clips = {p: np.load(RAW / f'motion-{p}.npy', mmap_mode='r') for p in CLIPS}
    start = {p: round(i * STEP * FPS) for i, p in enumerate(CLIPS)}
    total = max(start[p] + len(c) - 1 for p, c in clips.items())
    size = (COLS * CELL[0], -(-len(clips) // COLS) * CELL[1])
    place = {p: (i % COLS * CELL[0], i // COLS * CELL[1]) for i, p in enumerate(CLIPS)}
    where = {p: {'crop': [round(v, 6) for v in ((x + EDGE) / size[0], 1 - (y + CELL[1] - EDGE) / size[1], (CELL[0] - 2 * EDGE) / size[0], (CELL[1] - 2 * EDGE) / size[1])],
                 'from': round(start[p] / FPS, 3), 'to': round((start[p] + len(clips[p]) - 1) / FPS, 3)} for p, (x, y) in place.items()}

    out = ROOT / 'public/motion/screen.mp4'; out.parent.mkdir(exist_ok=True)
    # a key frame wherever a panel begins: in front of a single panel the page jumps there
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{size[0]}x{size[1]}', '-r', str(FPS), '-i', '-', '-an',
                            '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '30', '-tune', 'animation', '-profile:v', 'high', '-level:v', '5.0', '-pix_fmt', 'yuv420p',
                            '-force_key_frames', ','.join(f'{s / FPS - 0.01:.3f}' for s in start.values() if s),
                            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    frame = np.zeros((size[1], size[0], 3), np.uint8)
    for t in range(total):
        for p, c in clips.items():
            (x, y), k = place[p], t - start[p] + 1
            frame[y:y + CELL[1], x:x + CELL[0]] = c[k if 0 < k < len(c) else 0]
        enc.stdin.write(frame.tobytes())
    enc.stdin.close(); assert enc.wait() == 0
    (ROOT / 'src/data/motion.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(p)}: {json.dumps(w)}' for p, w in where.items()) + '\n}\n')
    print(f'{out.relative_to(ROOT)}: {size[0]} x {size[1]}, {out.stat().st_size / 1e6:.2f} MB, {total / FPS:.1f} s')

for p in sys.argv[1:] or CLIPS:
    if p != '-': clean(p)
film()

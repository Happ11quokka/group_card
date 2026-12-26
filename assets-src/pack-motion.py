#!/usr/bin/env python3
"""Turns a generated clip into the web version that joins its painting without a jump.

usage: python3 assets-src/pack-motion.py [panel ...]      (needs ffmpeg, Pillow, numpy)

A generated clip never quite equals the painting it started from: colours are a little off and flat areas shimmer.
So everything that does not move is taken from the painting itself, the rest gets the painting's colours, and the
first and last frames fade into the painting. That also keeps the file small.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MAIN = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
RAW = MAIN / 'assets-src/raw'
W, H, FPS = 720, 1280, 24
JOIN = 6                                             # frames that lead from the painting into the clip and back

# panel: (clip, painting), originals in assets-src/raw
CLIPS = {
    'tiger': ('m5-tiger-b.mp4', 'p4-tiger-pine-a.png'),
}

def blur(a, r):
    """Gaussian blur of an H x W x 3 or H x W array of 0..255"""
    f = lambda c: np.asarray(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)
    return f(a) if a.ndim == 2 else np.dstack([f(a[..., k]) for k in range(3)])

def terms(a):
    r, g, b = (a.reshape(-1, 3) / 255).T
    return np.stack([np.ones_like(r), r, g, b, r * r, g * g, b * b, r * g, g * b, b * r], 1)

def pack(panel):
    clip, still = CLIPS[panel]
    paint = np.asarray(Image.open(RAW / still).convert('RGB').resize((W, H), Image.LANCZOS), np.float32)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', RAW / clip, '-fps_mode', 'passthrough', '-vf', f'scale={W}:{H}:flags=lanczos', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
                         stdout=subprocess.PIPE, check=True).stdout
    frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.float32); n = len(frames)

    first = blur(frames[0], 1.5)
    moved = np.zeros((H, W), np.float32)
    for f in frames[::2]: moved = np.maximum(moved, np.abs(blur(f, 1.5) - first).max(2))
    print(f'{panel}: {n} frames, share of the picture that moves {(moved > 34).mean():.1%}')
    mask = Image.fromarray(((moved > 34) * 255).astype(np.uint8))
    # single specks are shimmer, not movement; then some room around what moves, with a soft edge
    mask = mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    mask = mask.filter(ImageFilter.MaxFilter(61)).filter(ImageFilter.MinFilter(37)).filter(ImageFilter.GaussianBlur(5))
    mask.save(RAW / f'motion-{panel}-mask.png'); mask = np.asarray(mask, np.float32)[..., None] / 255

    # how the clip's colours turn into the painting's: learnt from the first frame, colour by colour and not place by
    # place, so that an orange tail stays orange where there was sky before
    fit, *_ = np.linalg.lstsq(terms(blur(frames[0], 3))[::37], blur(paint, 3).reshape(-1, 3)[::37], rcond=None)
    out = ROOT / f'public/motion/{panel}.mp4'; out.parent.mkdir(exist_ok=True)
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-an',
                            '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '22', '-profile:v', 'high', '-level:v', '3.1', '-refs', '3', '-pix_fmt', 'yuv420p',
                            '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for i, f in enumerate(frames):
        f = (terms(f) @ fit).reshape(H, W, 3); join = min(1, i / JOIN, (n - 1 - i) / JOIN)
        enc.stdin.write(np.clip(paint + (f - paint) * mask * join + 0.5, 0, 255).astype(np.uint8).tobytes())
    enc.stdin.close(); assert enc.wait() == 0
    print(f'{out.relative_to(ROOT)}: {out.stat().st_size / 1e6:.2f} MB, {n / FPS:.1f} s')

for p in sys.argv[1:] or CLIPS: pack(p)

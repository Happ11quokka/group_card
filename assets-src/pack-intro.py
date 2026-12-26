#!/usr/bin/env python3
"""Cuts the approved picture of the hanok doors (raw/kr-door.png) into the parts of the opening scene, and makes its films.

usage: python3 assets-src/pack-intro.py [parts] [films]        (both without arguments; needs Pillow, numpy, ffmpeg)

Order when something changes: parts -> build the page -> tools/intro-stills.mjs (first and last pictures) -> gen-intro.sh -> films.

Nothing here is newly painted: the room with a hole where the two middle leaves are, the two leaves, and the floor
as it looks with sunlight coming in. The upright room is the middle of the same picture; what a tall phone needs above
and below is drawn out of the rafters and the floor, along the lines on which they run towards the viewer.
All measures are pixels of the original, src/intro.ts uses the same ones.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MAIN = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
OUT = ROOT / 'public/intro'; OUT.mkdir(exist_ok=True)
SRC = Image.open(MAIN / 'assets-src/raw/kr-door.png').convert('RGB'); A = np.asarray(SRC, np.float32); H, W = A.shape[:2]

TOP, FOOT = 320, 1219                                # the leaves
LEFT, MIDDLE, RIGHT = 874, 1280, 1687                # hinge, where they meet, hinge
FLOOR, EYE = 1238, 830                               # where the floor begins; height of the eye
EASE = 1.35                                          # the first drawn-out rows a little less than the last
TALL = dict(x=840, w=880, up=210, down=270)          # the upright room: a strip of the picture, longer at both ends

def sample(x, y):
    """bilinear"""
    x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001); i, j = x.astype(int), y.astype(int); a, b = (x - i)[..., None], (y - j)[..., None]
    return (A[j, i] * (1 - a) + A[j, i + 1] * a) * (1 - b) + (A[j + 1, i] * (1 - a) + A[j + 1, i + 1] * a) * b

def tall():
    x0, w, up, down = TALL['x'], TALL['w'], TALL['up'], TALL['down']; h = H + up + down
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32); X += x0; Y -= up
    # above: every rafter runs along a line through one point far below; its grain goes the same way, so drawing it out does not show
    join, low, far = 128., 6., 1700.
    t = np.clip((join - Y) / (join + up), 0, 1)
    ys = np.where(Y < join, join - (join - low) * t * (EASE - (EASE - 1) * t), Y)
    xs = np.where(Y < join, 1285 + (X - 1285) * (far - ys) / np.maximum(1, far - Y), X)
    # below: the shining floor, whose reflections run straight down
    join, end = 1262., H - 2.; t = np.clip((Y - join) / (H + down - join), 0, 1)
    ys = np.where(Y > join, join + (end - join) * t * (EASE - (EASE - 1) * t), ys)
    return Image.fromarray(np.clip(sample(xs, ys) + .5, 0, 255).astype(np.uint8))

def lit(room, x0, up):
    """The floor in the light of the open doors: without the lattice's reflection, bright at the door and fading towards the viewer."""
    w, h = room.size; mask = Image.new('L', (w, h)); y = lambda v: v + up
    spread = lambda v: (v - EYE) / (FLOOR - EYE)                   # the light widens like everything that comes closer
    bottom = h - up
    ImageDraw.Draw(mask).polygon([(LEFT + 6 - x0, y(FLOOR)), (RIGHT - 6 - x0, y(FLOOR)), (MIDDLE + (RIGHT - MIDDLE) * spread(bottom) - x0, h), (MIDDLE - (MIDDLE - LEFT) * spread(bottom) - x0, h)], fill=255)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    rows = np.arange(h, dtype=np.float32); fade = np.clip(1 - (rows - y(FLOOR)) / (h - y(FLOOR)), 0, 1) ** .7 * .62 + .3
    m *= fade[:, None] * (rows >= y(FLOOR) - 1)[:, None]
    smooth = np.asarray(room.filter(ImageFilter.GaussianBlur(26)), np.float32)
    colour = np.clip(smooth * .35 + np.array([255, 226, 160]) * .72, 0, 255)
    return Image.fromarray(np.dstack([colour, m * 255]).astype(np.uint8), 'RGBA').crop((0, y(FLOOR) - 2, w, h))

def room(picture, x0, up):
    a = np.full(picture.size[::-1], 255, np.uint8); a[TOP + up:FOOT + 1 + up, LEFT - x0:RIGHT - x0] = 0
    out = picture.convert('RGBA'); out.putalpha(Image.fromarray(a)); return out

def save(im, name, q):
    p = OUT / f'{name}.webp'; im.save(p, quality=q, method=6, alpha_quality=90); print(p.relative_to(ROOT), im.size, f'{p.stat().st_size / 1e3:.0f} kB')

def parts():
    upright = tall()
    for name, picture, x0, up in [('wide', SRC, 0, 0), ('tall', upright, TALL['x'], TALL['up'])]:
        save(room(picture, x0, up), f'room-{name}', 80); save(lit(picture, x0, up), f'light-{name}', 70)
    save(SRC.crop((LEFT, TOP, MIDDLE, FOOT + 1)), 'leaf-left', 80); save(SRC.crop((MIDDLE, TOP, RIGHT, FOOT + 1)), 'leaf-right', 80)
    upright.save(MAIN / 'assets-src/raw/intro-tall.png')

# shape: (clip, first picture, last picture, size of the web version, quality, the seconds in which the doors move)
FILMS = {'wide': ('i14-wide-a', 'kr-door', 'intro-open-wide', (1920, 1080), 25, (.5, 4.02)), 'tall': ('i14-tall-a', 'intro-closed-tall', 'intro-open-tall', (900, 1600), 25, (.95, 4.02))}
LENGTH, FPS = 2.6, 30                                 # how long it lasts on the page (FILM in src/intro.ts)

def terms(a):
    r, g, b = (a.reshape(-1, 3) / 255).T
    return np.stack([np.ones_like(r), r, g, b, r * r, g * g, b * b, r * g, g * b, b * r], 1)

def film(name):
    """The clip in the colours of the picture, quicker, and at both ends one with the pictures it comes from and leads to."""
    clip, first, last, (w, h), crf, cut = FILMS[name]; raw = MAIN / 'assets-src/raw'
    a, b = (np.asarray(Image.open(raw / f'{i}.png').convert('RGB').resize((w, h), Image.LANCZOS), np.float32) for i in (first, last))
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', raw / f'{clip}.mp4', '-vf', f'fps=48,trim={cut[0]}:{cut[1]},setpts=(PTS-STARTPTS)*{LENGTH / (cut[1] - cut[0])},fps={FPS},scale={w}:{h}:flags=lanczos', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, check=True).stdout
    f = np.frombuffer(out, np.uint8).reshape(-1, h, w, 3); n = len(f)
    soft = lambda x: np.asarray(Image.fromarray(np.clip(x, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32)
    fit, *_ = np.linalg.lstsq(np.vstack([terms(soft(f[0]))[::41], terms(soft(f[-1]))[::41]]), np.vstack([soft(a).reshape(-1, 3)[::41], soft(b).reshape(-1, 3)[::41]]), rcond=None)
    path = OUT / f'door-{name}.mp4'
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{w}x{h}', '-r', str(FPS), '-i', '-', '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', str(crf),
                            '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', path], stdin=subprocess.PIPE)
    for i, x in enumerate(f):
        x = (terms(x.astype(np.float32)) @ fit).reshape(h, w, 3); start, end = max(0, 1 - i / 5), max(0, 1 - (n - 1 - i) / 4)
        x = x * (1 - start) + a * start; x = x * (1 - end) + b * end
        if i in (6, n - 11): print(f'  frame {i}: differs from the picture by {np.abs(x - (a if i < 9 else b)).mean():.1f} of 255')
        enc.stdin.write(np.clip(x + .5, 0, 255).astype(np.uint8).tobytes())
    enc.stdin.close(); assert enc.wait() == 0
    print(path.relative_to(ROOT), f'{n} frames, {n / FPS:.2f} s, {path.stat().st_size / 1e3:.0f} kB')

if __name__ == '__main__':
    if 'parts' in sys.argv or len(sys.argv) < 2: parts()
    if 'films' in sys.argv or len(sys.argv) < 2: [film(n) for n in FILMS]
    [film(n) for n in FILMS if n in sys.argv]

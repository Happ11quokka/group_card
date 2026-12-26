#!/usr/bin/env python3
"""Cuts the approved picture of the hanok doors (raw/kr-door.png) into the parts of the opening scene.

usage: python3 assets-src/pack-intro.py        (needs Pillow, numpy)

Nothing here is newly painted: the room with a hole where the two middle leaves are, the two leaves, and the floor
as it looks with sunlight coming in. The upright room is the middle of the same picture; what a tall phone needs above
and below is drawn out of the rafters and the floor, along the lines on which they run towards the viewer.
All measures are pixels of the original, src/intro.ts uses the same ones.
"""
import subprocess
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

upright = tall()
for name, picture, x0, up in [('wide', SRC, 0, 0), ('tall', upright, TALL['x'], TALL['up'])]:
    save(room(picture, x0, up), f'room-{name}', 80); save(lit(picture, x0, up), f'light-{name}', 70)
save(SRC.crop((LEFT, TOP, MIDDLE, FOOT + 1)), 'leaf-left', 80); save(SRC.crop((MIDDLE, TOP, RIGHT, FOOT + 1)), 'leaf-right', 80)
upright.save(MAIN / 'assets-src/raw/intro-tall.png')

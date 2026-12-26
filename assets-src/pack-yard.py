#!/usr/bin/env python3
"""Makes the pictures for the folding screens and the lanterns of the village (public/village/screen.webp, lantern.webp).

usage: python3 assets-src/pack-yard.py            (needs Pillow, numpy and opencv-python)

The screen is made of what the public wall is made of: the six paintings in public/art and the sheets of paper in src/data/sheets.json.
The lantern is one side of the picture v28-lantern-b in the git-ignored assets-src/raw, laid straight, once lit and once not.
"""
import importlib.util, json, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('pack_village', Path(__file__).with_name('pack-village.py')); village = importlib.util.module_from_spec(spec); spec.loader.exec_module(village)
ROOT = village.ROOT
PANELS = ['sunrise', 'tiger', 'sheep', 'pouch', 'kite', 'maehwa']                # as in src/data/panels.ts

def screen(width=300):
    """The six paintings side by side, each made of its sheets of paper: every sheet a little lighter or darker, with a thin shadow under its lower edge."""
    sheets = json.loads((ROOT / 'src/data/sheets.json').read_text()); k, W, H = 120, 1080, 1920; height = round(width * 16 / 9); out = Image.new('RGB', (width * 6, height)); any_ = np.random.default_rng(29)
    for i, (key, papers) in enumerate(zip(PANELS, sheets)):
        a = np.asarray(Image.open(ROOT / f'public/art/panel-{key}.webp').convert('RGB'), np.float32); light = np.ones((H, W), np.float32)
        for x, y, w, h, turn, *_ in papers:
            c, s = np.cos(turn), np.sin(turn); q = np.float32([[(x + dx * c - dy * s) * k, H - (y + dx * s + dy * c) * k] for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))])
            one = np.zeros((H, W), np.uint8); cv2.fillPoly(one, [np.int32(q + 5)], 1); light[one > 0] *= .9; one[:] = 0; cv2.fillPoly(one, [np.int32(q)], 1); light[one > 0] = any_.uniform(.95, 1.06)
            cv2.polylines(light, [np.int32(q)], True, .74, 4, cv2.LINE_AA); cv2.line(light, *[tuple(int(v) for v in p) for p in (q[3], q[2])], 1.16, 3, cv2.LINE_AA)
        a = np.clip(a * light[..., None], 0, 255); out.paste(Image.fromarray(np.uint8(a)).resize((width, height), Image.LANCZOS), (i * width, 0))
    return out

def lantern(size=(104, 208)):
    """One side of the 청사초롱, red above and blue below, between its four bars: with the candle burning behind the cloth, and without."""
    im = village.picture('v28-lantern-b'); k = im.width / 1100; w, h = size
    side = np.asarray(village.flat(im, [(x * k, y * k) for x, y in ((421, 180), (574, 186), (574, 556), (419, 541))], size), np.float32); X, Y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    # without the light in the picture: every row takes its colour from its darker half, the folds of the cloth stay
    grey = side.mean(2); fold = np.clip(grey / cv2.GaussianBlur(grey, (0, 0), 9, borderType=cv2.BORDER_REFLECT), .8, 1.18)[..., None]; seam = .468
    red, blue = np.float32([190, 32, 34]), np.float32([32, 62, 134]); t = np.clip((Y - seam) * h / 1.5 + .5, 0, 1)[..., None]
    cloth = (red * (1 - t) + blue * t) * (1 - .22 * np.exp(-((Y - seam) * h / 2.2) ** 2))[..., None] * fold
    away = np.hypot((X - .5) / .5, (Y - .4) / .36); burn = np.clip(1 - away, 0, 1)[..., None] ** 1.1
    lit = (np.float32([236, 40, 26]) * (1 - t) + np.float32([30, 74, 186]) * t) * fold; hot = np.float32([255, 196, 72]) * (1 - t) + np.float32([112, 156, 226]) * t; lit = lit * (1 - burn * .85) + hot * burn * .85 * (.4 + .6 * fold)
    bar = np.maximum(np.clip((np.abs(X - .5) - .455) * w / 1.2, 0, 1), np.clip((np.abs(Y - .5) - .478) * h / 1.2, 0, 1))[..., None]; wood = np.float32([84, 46, 34])
    both = np.concatenate([cloth * .92 * (1 - bar) + wood * bar, lit * (1 - bar) + wood * 1.1 * bar], 1); return Image.fromarray(np.uint8(np.clip(both, 0, 255)))

if __name__ == '__main__': village.save(screen(), 'screen', 72); village.save(lantern(), 'lantern', 90)

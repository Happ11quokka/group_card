"""Turn the git-ignored originals in assets-src/raw into the web-sized files in public/art and src/data.
usage: python3 assets-src/pack.py            (needs Pillow and numpy)
Sheet atlas : 4 x 2 cells of 512 px, each blank paper scaled to fill the middle 80 % of its cell.
Pin atlas   : 4 x 1 cells of 256 px, each prop scaled to fill the middle 90 % of its cell (contain).
"""
import subprocess, pathlib
import numpy as np
from PIL import Image, ImageFilter

here = pathlib.Path(__file__).resolve().parent
common = subprocess.check_output(['git', 'rev-parse', '--git-common-dir'], cwd=here, text=True).strip()
raw = (here / common).resolve().parent / 'assets-src' / 'raw'
art = here.parent / 'public' / 'art'; art.mkdir(parents=True, exist_ok=True)
data = here.parent / 'src' / 'data'

PANELS = {'sunrise': 'p7-sunrise-h', 'tiger': 'p4-tiger-pine-a', 'sheep': 'p7-sheep-a', 'pouch': 'p7-pouch-d', 'kite': 'p7-kite-a', 'maehwa': 'p7-maehwa-m'}
SHEETS = ['deckle', 'cut', 'fold', 'dogear', 'ruled', 'grid', 'torn', 'stitched']   # order is used by src/wall/looks.ts
PINS = ['pr-pin-wood', 'pr-pin-brass', 'pr-tape']

def cutout(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im); h, w = a.shape[:2]
    a[:h // 11, :w // 9, 3] = np.where(a[:h // 11, :w // 9, 3] < 250, 0, a[:h // 11, :w // 9, 3])   # stray label outside the object
    rows = np.where((a[..., 3] > 128).sum(1) > w * .02)[0]; cols = np.where((a[..., 3] > 128).sum(0) > h * .02)[0]
    return Image.fromarray(a).crop((cols[0], rows[0], cols[-1] + 1, rows[-1] + 1))

def bleed(im, radius=12):
    """spread edge colour into the transparent area so that filtering never picks up black"""
    a = np.array(im).astype(np.float32); al = a[..., 3:] / 255
    pre = Image.fromarray(np.uint8(np.concatenate([a[..., :3] * al, a[..., 3:]], 2)))
    b = np.array(pre.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32)
    mean = (a[..., :3] * al).sum((0, 1)) / max(al.sum(), 1)
    fill = np.where(b[..., 3:] > 2, b[..., :3] / np.maximum(b[..., 3:] / 255, 1e-3), mean)
    a[..., :3] = np.where(al > .9, a[..., :3], fill)
    return Image.fromarray(np.uint8(np.clip(a, 0, 255)))

for key, src in PANELS.items():
    im = Image.open(raw / f'{src}.png').convert('RGB')
    w, h = im.size; tw = min(w, h * 9 // 16); th = tw * 16 // 9
    im = im.crop(((w - tw) // 2, (h - th) // 2, (w - tw) // 2 + tw, (h - th) // 2 + th))
    im.resize((1080, 1920), Image.LANCZOS).save(art / f'panel-{key}.webp', quality=84, method=6)
    im.resize((144, 256), Image.BOX).save(data / f'panel-{key}-grid.png', optimize=True)   # exact input of the layout

C = 512; atlas = Image.new('RGBA', (C * 4, C * 2), (0, 0, 0, 0))
for i, name in enumerate(SHEETS):
    im = cutout(raw / f'sheet-{name}.png').resize((round(C * .8),) * 2, Image.LANCZOS)
    a = np.array(im).astype(np.float32); m = a[..., 3] > 200
    lum = a[..., :3] @ np.array([.3, .59, .11], np.float32)
    lum = lum / lum[m].mean() * 226                         # every paper is neutral, mean 226, so tinting keeps the mean colour
    a[..., :3] = np.clip(lum, 0, 255)[..., None]
    cell = Image.new('RGBA', (C, C), (0, 0, 0, 0)); cell.paste(Image.fromarray(np.uint8(a)), (round(C * .1),) * 2)
    atlas.paste(bleed(cell), (i % 4 * C, i // 4 * C))
atlas.save(art / 'sheets.webp', quality=82, method=6, exact=True)

P = 256; pins = Image.new('RGBA', (P * 4, P), (0, 0, 0, 0))
for i, name in enumerate(PINS):
    im = cutout(raw / f'{name}.png'); im.thumbnail((round(P * .9),) * 2, Image.LANCZOS)
    cell = Image.new('RGBA', (P, P), (0, 0, 0, 0)); cell.paste(im, ((P - im.width) // 2, (P - im.height) // 2))
    pins.paste(bleed(cell, 6), (i * P, 0))
pins.save(art / 'pins.webp', quality=86, method=6, exact=True)

for key, size in {'wall': 1024, 'silk': 512}.items():
    im = Image.open(raw / f'tex-{key}.png').convert('RGB').crop((180, 180, 1868, 1868)).resize((size, size), Image.LANCZOS)
    im.save(art / f'{key}.webp', quality=80, method=6)

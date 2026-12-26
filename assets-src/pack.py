"""Turn the git-ignored originals in assets-src/raw into the web-sized files in public/art and src/data.
usage: python3 assets-src/pack.py            (needs Pillow and numpy)
Sheet atlas : 4 x 2 cells of 512 px, each blank paper scaled to fill the middle 80 % of its cell.
Pin atlas   : 4 x 1 cells of 256 px, each prop scaled to fill the middle 90 % of its cell (contain).
Stickers    : 6 x 4 cells of 320 px, each cut out with the same white rim; their sizes go to src/data/sticker-sizes.json.
"""
import json, subprocess, pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

here = pathlib.Path(__file__).resolve().parent
common = subprocess.check_output(['git', 'rev-parse', '--git-common-dir'], cwd=here, text=True).strip()
raw = (here / common).resolve().parent / 'assets-src' / 'raw'
art = here.parent / 'public' / 'art'; art.mkdir(parents=True, exist_ok=True)
data = here.parent / 'src' / 'data'

PANELS = {'sunrise': 'p7-sunrise-h', 'tiger': 'p4-tiger-pine-a', 'sheep': 'p7-sheep-a', 'pouch': 'p7-pouch-d', 'kite': 'p7-kite-a', 'maehwa': 'p7-maehwa-m'}
SHEETS = ['deckle', 'cut', 'fold', 'dogear', 'ruled', 'grid', 'torn', 'stitched']   # order is used by src/wall/looks.ts
PINS = ['pr-pin-wood', 'pr-pin-brass', 'pr-pin-red-a', 'pr-tape']       # order is used by src/wall/wall.ts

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

# ---- writing a line: mood seals and the desk they lie on
def ink(path):
    """red print on white -> the same ink on nothing"""
    a = np.array(Image.open(path).convert('RGB')).astype(np.float32)
    al = np.clip((250 - a[..., 1:].max(2)) / 175, 0, 1)
    al[:a.shape[0] // 14, :a.shape[1] // 14] = 0             # stray label in the corner
    rgb = np.clip((a - 255 * (1 - al[..., None])) / np.maximum(al[..., None], .05), 0, 255)
    im = Image.fromarray(np.uint8(np.dstack([rgb, al * 255])))
    ys, xs = np.where(al > .6); return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

MOODS = ['complaint-a', 'proposal-b', 'hope-a']                    # order is used by src/line.ts
P = 320; prints = Image.new('RGBA', (P * 3, P), (0, 0, 0, 0))
for i, name in enumerate(MOODS):
    im = ink(raw / f'seal-{name}.png').resize((P - 16,) * 2, Image.LANCZOS)
    cell = Image.new('RGBA', (P, P), (0, 0, 0, 0)); cell.paste(im, (8, 8)); prints.paste(bleed(cell, 6), (i * P, 0))
prints.save(art / 'seals.webp', quality=86, method=6, exact=True)

im = Image.open(raw / 'seal-stones-a.png').convert('RGBA'); a = np.array(im)
a[:a.shape[0] // 11, :a.shape[1] // 9, 3] = 0
solid = (a[..., 3] > 128).sum(0) > a.shape[0] * .02; edge = np.flatnonzero(np.diff(np.r_[0, solid.astype(int), 0]))
W, H = 220, 440; stones = Image.new('RGBA', (W * 3, H), (0, 0, 0, 0))
for i in range(3):
    x0, x1 = edge[i * 2], edge[i * 2 + 1]; part = a[:, x0:x1]
    ys = np.flatnonzero((part[..., 3] > 128).any(1)); one = Image.fromarray(part[ys[0]:ys[-1] + 1])
    one.thumbnail((W - 8, H - 8), Image.LANCZOS)
    stones.paste(one, (i * W + (W - one.width) // 2, H - 4 - one.height))   # they all stand on the same line
stones.save(art / 'stones.webp', quality=84, method=6)

im = Image.open(raw / 'seal-mat-a.png').convert('RGB'); w, h = im.size
a = np.array(im).astype(np.float32); k = np.clip((a[..., :1] - a[..., 2:] - 60) / 50, 0, 1) * .62       # quieter persimmon, labels lie on it
im = Image.fromarray(np.uint8(a * (1 - k) + np.array([226, 206, 184]) * k))
im.crop((w // 10, h // 10, w // 10 + int(h * .88 * 4 / 3), h // 10 + int(h * .88))).resize((1200, 900), Image.LANCZOS).save(art / 'mat.webp', quality=78, method=6)

# ---- pieces to decorate a paper with, and the print of the postcard
STICKERS = {'tiger': 'h', 'magpie': 'j', 'sheep': 'h', 'pouch': 'h', 'kite': 'i', 'tteokguk': 'i', 'lantern': 'i', 'yut': 'i',       # order is used by src/pieces.ts
            'ticket': 'i', 'papers': 'j', 'pass': 'i', 'magnifier': 'h', 'runner': 'i', 'lock': 'i', 'kiosk': 'i', 'turtle': 'h',
            'hahoe': 'h', 'kettle': 'h', 'goguma': 'h', 'cider': 'j', 'ginseng': 'h', 'bow': 'h', 'heart': 'i', 'jar': 'i'}

def yut(im):
    """The stick without crosses lies on its back: its flat side is pale wood, not brown."""
    a = np.array(im).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    k = np.clip((g - b - 8) / 14, 0, 1) * np.clip((185 - r) / 12, 0, 1) * np.clip((r - g - 28) / 20, 0, 1)
    k = np.array(Image.fromarray(np.uint8(k * 255)).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(1))).astype(np.float32)[..., None] / 255
    grain = np.clip((r / 143)[..., None], .82, 1.12)
    a[..., :3] = a[..., :3] * (1 - k) + np.array([226, 186, 134]) * grain * k
    return Image.fromarray(np.uint8(np.clip(a, 0, 255)))

OPEN = {'kite', 'lock', 'kettle'}                                     # one looks through these; every other gap shows white paper

def rimmed(im, longest, see_through=False, rim=9):
    """scaled to `longest` px and set on white paper that shows evenly all around"""
    im = im.copy(); im.thumbnail((longest - 2 * rim,) * 2, Image.LANCZOS)
    big = Image.new('RGBA', (im.width + 2 * rim, im.height + 2 * rim), (0, 0, 0, 0)); big.paste(im, (rim, rim))
    a = np.array(big).astype(np.float32) / 255; al = np.where(a[..., 3] < .3, 0, a[..., 3])                 # no haze
    yy, xx = np.mgrid[-rim:rim + 1, -rim:rim + 1]; spots = np.argwhere(np.hypot(yy, xx) <= rim - .5) - rim
    solid = np.pad(al > .5, rim); wide = np.zeros_like(solid)
    for dy, dx in spots: wide |= np.roll(solid, (dy, dx), (0, 1))
    wide = wide[rim:-rim, rim:-rim]
    soft = np.array(Image.fromarray(np.uint8(wide * 255)).filter(ImageFilter.GaussianBlur(2.2))) / 255.
    under = np.clip((soft - .5) * 2.4 + .5, 0, 1)
    around = Image.fromarray(np.uint8(np.pad(al > .5, 1) * 255)).copy(); ImageDraw.floodfill(around, (0, 0), 128)
    hole = (np.array(around)[1:-1, 1:-1] == 0)
    under[hole] = 0 if see_through else 1; out = np.maximum(under, al)
    rgb = a[..., :3] * al[..., None] + np.array([251, 246, 234]) / 255 * (1 - al[..., None])
    return Image.fromarray(np.uint8(np.dstack([rgb, out]) * 255))

C = 320; atlas = Image.new('RGBA', (C * 6, C * 4), (251, 246, 234, 0)); sizes = {}
for i, (key, take) in enumerate(STICKERS.items()):
    im = cutout(raw / f's9-{key}-{take}.png')
    if key == 'yut': im = yut(im)
    im = rimmed(im, C - 8, key in OPEN); sizes[key] = im.size
    cell = Image.new('RGBA', (C, C), (251, 246, 234, 0)); cell.paste(im, ((C - im.width) // 2, (C - im.height) // 2))
    atlas.paste(cell, (i % 6 * C, i // 6 * C))
atlas.save(art / 'stickers.webp', quality=88, method=6, exact=True)
(data / 'sticker-sizes.json').write_text(json.dumps(sizes) + '\n')

bleed(cutout(raw / 's9-stamp-a.png').resize((220, 220), Image.LANCZOS), 4).save(art / 'stamp.webp', quality=86, method=6)
im = cutout(raw / 's9-band-a.png').resize((900, 124), Image.LANCZOS); two = Image.new('RGBA', (1800, 124))
two.paste(im, (0, 0)); two.paste(im.transpose(Image.ROTATE_180), (900, 0)); two.save(art / 'band.webp', quality=84, method=6)

# ---- "나도요": the print (only its shape counts, the page inks it) and the wooden stamp, once with indigo and once with white ink
a = np.array(Image.open(raw / 'stamp-pouch-a.png').convert('RGBA')); a[:a.shape[0] // 12, :a.shape[1] // 12, 3] = 0       # stray label
ys, xs = np.where(a[..., 3] > 150); one = Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1, 3])
one.thumbnail((504, 504), Image.LANCZOS); shape = Image.new('L', (512, 420), 0); shape.paste(one, ((512 - one.width) // 2, (420 - one.height) // 2))
full = Image.new('L', (532, 440), 0); full.paste(shape.point(lambda v: 255 * (v > 100)), (10, 10)); full = full.filter(ImageFilter.MaxFilter(5))
ImageDraw.floodfill(full, (0, 0), 128); full = full.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(2)).crop((10, 10, 522, 430))
# red = the pouch without its letters: on the wall it hides the handwriting under a print, so that both stay legible
Image.merge('RGBA', [full, full, full, shape]).save(art / 'metoo.webp', quality=90, method=6, exact=True)

im = cutout(raw / 'stamp-handle-a.png'); im.thumbnail((292, 392), Image.LANCZOS); a = np.array(im).astype(np.float32)
low = np.arange(a.shape[0])[:, None] > a.shape[0] * .8                               # the blue stripe of the saekdong band stays
blue = np.clip((a[..., 2] - a[..., 0]) / 50, 0, 1) * low; light = (a[..., :3].mean(2, keepdims=True) / 90).clip(.94, 1.03)
white = a.copy(); white[..., :3] = a[..., :3] * (1 - blue[..., None]) + (np.array([246, 234, 210]) * light).clip(0, 255) * blue[..., None]
tool = Image.new('RGBA', (600, 400), (0, 0, 0, 0))
for i, v in enumerate([a, white]):
    one = Image.fromarray(np.uint8(v)); tool.paste(one, (i * 300 + (300 - one.width) // 2, 396 - one.height))
tool.save(art / 'metoo-stamp.webp', quality=86, method=6)

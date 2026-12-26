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

# ---- paper rolls: hanging cord, walnut board with brass brackets, roll, bar, silk and the four topic pictures
def trim(name):
    """cut out, without the stray label: nothing in these pictures reaches into the corner"""
    a = np.array(Image.open(raw / f'{name}.png').convert('RGBA')); a[:a.shape[0] // 6, :a.shape[1] // 14, 3] = 0
    ys, xs = np.where(a[..., 3] > 60); return Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1])

# The cord came out steeper than on real Korean scrolls: only the part between nail and rings is pressed flat.
im = trim('t12-head-a'); W, H = im.size
al = np.array(im)[..., 3] > 60; wide = np.array([np.ptp(np.flatnonzero(r)) if r.any() else 0 for r in al])
nail = next(y for y in range(H) if al[y].sum() < 0.6 * al[:H // 12].sum(1).max() and y > H * .04)       # below the ball of the nail
ring = int(H * .80)
cord = im.crop((0, nail, W, ring)).resize((W, round((ring - nail) * .46)), Image.LANCZOS)
flat = Image.new('RGBA', (W, nail + cord.height + H - ring), (0, 0, 0, 0))
flat.paste(cord, (0, nail)); flat.paste(im.crop((0, ring, W, H)), (0, nail + cord.height)); flat.alpha_composite(im.crop((0, 0, W, nail)))
a = np.array(flat.resize((1000, round(flat.height * 1000 / W)), Image.LANCZOS)).astype(np.float32)
wood = np.clip((a[..., 0] - a[..., 1] - 25) / 30, 0, 1)[..., None] * (np.arange(a.shape[0]) > a.shape[0] * .8)[:, None, None]
a[..., :3] *= 1 - wood * np.array([.36, .34, .30])                            # reddish pine to walnut, like the board
bleed(Image.fromarray(np.uint8(np.clip(a, 0, 255))), 4).save(art / 'scroll-head.webp', quality=88, method=6, exact=True)

# The holder is taken apart: board, roll and bar move and are layered differently on the page. One unit = 4.98 px (a hundredth of the paper's width).
src = Image.open(raw / 'scroll-holder.png').convert('RGB'); X0, X1, U = 373, 1054, 4.98
def rounded(im, r, scale=4):
    from PIL import ImageDraw
    m = Image.new('L', (im.width * scale, im.height * scale), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r * scale, fill=255)
    im = im.convert('RGBA'); im.putalpha(m.resize(im.size, Image.LANCZOS)); return im
H = round(163 * U); board = src.crop((X0, 1000, X1, 1000 + H))
m = np.ones((H, 570), np.float32); m[:, :34] *= np.linspace(0, 1, 34); m[:, -34:] *= np.linspace(1, 0, 34)
wood = src.crop((540, 378, 880, 512)).resize((570, H), Image.LANCZOS); board.paste(wood, (434 - X0, 0), Image.fromarray(np.uint8(m * 255)))   # clean wood where the paper was
foot = src.crop((X0, 2735, X1, 2784)); m = Image.new('L', foot.size, 255); m.paste(Image.fromarray(np.uint8(np.linspace(0, 255, 20)[:, None].repeat(foot.width, 1))), (0, 0)); board.paste(foot, (0, H - foot.height), m)
for x0, x1 in ((X0, 461), (973, X1)):                                         # the brackets with their shadows; their middle is 87 units below the upper edge
    part = src.crop((x0, 540, x1, 800)); m = np.ones((260, x1 - x0), np.float32); r = np.linspace(0, 1, 16); m[:16] *= r[:, None]; m[-16:] *= r[::-1, None]
    board.paste(part, (x0 - X0, round(87 * U) - (708 - 540)), Image.fromarray(np.uint8(m * 255)))
bleed(rounded(board, 10), 4).save(art / 'roll-board.webp', quality=80, method=6, exact=True)

im = src.crop((452, 580, 982, 838)); a = np.array(im).astype(np.float32); cream = (a[..., 2] > 96) & (a[..., 0] - a[..., 2] < 78)
al = np.zeros(a.shape[:2], np.float32)
left = np.array([np.flatnonzero(r[:60])[0] if r[:60].any() else 14 for r in cream]); right = np.array([470 + np.flatnonzero(r[470:])[-1] if r[470:].any() else 515 for r in cream])
smooth = lambda v: np.convolve(np.pad(np.array([np.median(np.pad(v, 12, 'edge')[i:i + 25]) for i in range(len(v))]), 8, 'edge'), np.ones(17) / 17, 'valid')
for y, (l, r) in enumerate(zip(smooth(left), smooth(right))): al[y] = np.clip(np.arange(a.shape[1]) - l, 0, 1) * np.clip(r - np.arange(a.shape[1]), 0, 1)
im = Image.fromarray(np.uint8(np.dstack([a, al * 255]))); im = im.crop(im.getbbox()); print('roll', im.size)
bleed(im, 4).save(art / 'roll-paper.webp', quality=82, method=6, exact=True)
bleed(rounded(src.crop((415, 2658, 1014, 2693)), 13), 3).save(art / 'roll-bar.webp', quality=86, method=6, exact=True)
rounded(src.crop((X0, 548, X1, 868)), 10).resize((408, 192), Image.LANCZOS).save(art / 'roll-small.webp', quality=82, method=6)

# loose end of the strip: the lower edge of a deckled sheet, in the colour of the strip
im = cutout(raw / 'sheet-deckle.png'); w, h = im.size; im = im.crop((int(w * .03), h - int(w * .07), int(w * .97), h)); im = im.resize((900, round(im.height * 900 / im.width)), Image.LANCZOS)
a = np.array(im).astype(np.float32); solid = a[..., 3] > 230; a[..., :3] += np.array([242, 233, 214]) - np.median(a[:20][a[:20, :, 3] > 230][..., :3], 0)
a[:14, :, 3] = 255; bleed(Image.fromarray(np.uint8(np.clip(a, 0, 255))), 4).save(art / 'roll-end.webp', quality=80, method=6, exact=True); print('end', im.size)

for name, box in (('blue', 560),):
    im = Image.open(raw / f't12-silk-{name}.png').convert('RGB'); w, h = im.size; im = im.crop((w // 10, h // 10, w - w // 10, h - h // 10)).resize((box, box), Image.LANCZOS)
    im.save(art / f'scroll-silk-{name}.webp', quality=74, method=6)
# Paper of the strip: folded over at the middle, so that it repeats downwards without a seam, also while the roll turns.
im = Image.open(raw / 'tex-wall.png').convert('RGB'); w, h = im.size; im = im.crop((w // 10, h // 10, w - w // 10, h - h // 4)).resize((640, 512), Image.LANCZOS)
a = np.array(im).astype(np.float32); low = np.array(im.filter(ImageFilter.GaussianBlur(60))).astype(np.float32)
im = Image.fromarray(np.uint8(np.clip((a - low) * 1.25 + np.array([242, 233, 214]), 0, 255)))                # even light, colour of undyed hanji
paper = Image.new('RGB', (640, 1024)); paper.paste(im, (0, 0)); paper.paste(im.transpose(Image.FLIP_TOP_BOTTOM), (0, 512))
paper.save(art / 'scroll-paper.webp', quality=66, method=6)
T = (640, 500); topics = Image.new('RGB', (T[0] * 2, T[1] * 2))      # order is used by src/data/scrolls.ts
for i, name in enumerate(['sky-a', 'earth-b', 'water-b', 'fire-b']):
    im = Image.open(raw / f't12-{name}.png').convert('RGB'); w, h = im.size; th = round(w * T[1] / T[0])
    a = np.array(im); a[:h // 14, :w // 16] = a[h // 14:h // 14 * 2, :w // 16]                            # label in the corner: plain ground instead
    im = Image.fromarray(a); th = min(h, th); tw = th * T[0] // T[1]
    topics.paste(im.crop(((w - tw) // 2, h - th, (w - tw) // 2 + tw, h)).resize(T, Image.LANCZOS), (i % 2 * T[0], i // 2 * T[1]))
topics.save(art / 'scroll-topics.webp', quality=84, method=6)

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

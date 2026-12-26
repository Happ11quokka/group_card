#!/usr/bin/env python3
"""Makes the pictures of the first page (public/gate/) out of the approved gates: raw/v27-gate-i.png and raw/v27-gate-tall-h.png.

usage: python3 assets-src/pack-gate.py        (needs Pillow, numpy, opencv-python)

wide  A window is often twice as wide as high, and the title wants sky. So the wide picture gets more room on three sides: the walls, the
      ground and the mountains go on as in a mirror, the sky is new (the colours at the edge with the grain of raw/v28-sky-b.png), and
      the second pine that the mirror makes gives way to another one (raw/v28-pine-a.png).
tall  The picture as it is.
Both  The two lanterns are cut out, to swing by themselves in front of the place that is filled behind them.

The page lays the pieces, and later the film, over the picture by the numbers printed at the end (src/front/front.css).
"""
import subprocess
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MAIN = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
OUT = ROOT / 'public/gate'; OUT.mkdir(exist_ok=True)
raw = lambda name: np.asarray(Image.open(MAIN / f'assets-src/raw/{name}.png').convert('RGB'))

UP, SIDE = 260, 440                                          # how much is added to the wide picture above, and left and right
VIEW = 2560 / 1200                                           # the outlines below were read off a copy 1200 wide

# The lanterns: outline of paper, handle and tassel, and the string with the point it hangs from. In pixels of the originals.
def lantern(x, y, k, shape, hook): return dict(shape=[(x + a / k, y + b / k) for a, b in shape], hook=(x + hook[0] / k, y + hook[1] / k))
LANTERNS = {
    'tall': [lantern(280, 1420, 3, [(82, 184), (146, 176), (146, 156), (213, 156), (216, 176), (280, 188), (277, 518), (203, 522), (210, 664), (132, 660), (162, 520), (76, 514)], (180, 36)),
             lantern(1080, 1420, 3, [(88, 185), (138, 178), (142, 154), (210, 155), (214, 176), (275, 184), (292, 514), (214, 522), (226, 664), (150, 662), (168, 518), (89, 514)], (180, 28))],
    'wide': [lantern(660, 620, 390 / 160, [(93, 180), (160, 172), (162, 148), (234, 148), (238, 172), (303, 182), (296, 530), (212, 535), (224, 692), (136, 690), (166, 526), (80, 520)], (200, 14)),
             lantern(1680, 620, 390 / 160, [(89, 182), (154, 174), (156, 148), (222, 148), (226, 174), (292, 180), (308, 522), (222, 534), (240, 690), (158, 690), (176, 530), (92, 524)], (188, 14))],
}
STRING = 2.6                                                 # half the width of the string

def soft(mask, r): return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), r)
def polygon(size, points, over=4):
    """anti-aliased, 0 to 1"""
    m = np.zeros((size[0] * over, size[1] * over), np.uint8); cv2.fillPoly(m, [np.round(np.array(points) * over).astype(np.int32)], 255)
    return cv2.resize(m, size[::-1], interpolation=cv2.INTER_AREA).astype(np.float32) / 255

def cut_lanterns(a, which):
    """the picture without its lanterns, and each of them alone: pixels with alpha, and where they belong"""
    h, w = a.shape[:2]; out, pieces = a.copy(), []
    for l in LANTERNS[which]:
        (hx, hy), top = l['hook'], min(y for _, y in l['shape'])
        body = polygon((h, w), l['shape']); string = polygon((h, w), [(hx - STRING, hy), (hx + STRING, hy), (hx + STRING, top + 8), (hx - STRING, top + 8)]); m = np.maximum(body, string)
        ys, xs = np.nonzero(m > 0); x0, x1, y0, y1 = xs.min() - 2, xs.max() + 3, ys.min() - 2, ys.max() + 3
        tight = cv2.erode(m, np.ones((3, 3))) * .5 + m * .5          # a hair inside the edge: nothing of what is behind comes along
        pieces.append(dict(rgba=np.dstack([a, np.round(tight * 255)]).astype(np.uint8)[y0:y1, x0:x1], box=(x0, y0, x1 - x0, y1 - y0), hook=(hx, hy)))
        X0, X1, Y0, Y1 = x0 - 60, x1 + 60, y0 - 40, y1 + 40; hole = cv2.dilate((m[Y0:Y1, X0:X1] > 0).astype(np.uint8), np.ones((9, 9)))
        out[Y0:Y1, X0:X1] = cv2.inpaint(out[Y0:Y1, X0:X1], hole, 7, cv2.INPAINT_TELEA)
    return out, pieces

def pine():
    """raw/v28-pine-a.png without its grey ground"""
    a = raw('v28-pine-a'); h, w = a.shape[:2]; s = cv2.resize(a, (w // 2, h // 2), interpolation=cv2.INTER_AREA).astype(np.float32)
    ground = cv2.GaussianBlur(cv2.medianBlur(s.astype(np.uint8), 5).astype(np.float32), (0, 0), 1); ink = ground.max(2) - ground.min(2); dark = ground.mean(2)
    m = np.clip((np.maximum(ink - 16, (118 - dark) * .8)) / 16, 0, 1); ys, xs = np.nonzero(m > .5)
    return np.dstack([s, m * 255])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

def lay(a, piece, x, foot, height, light=1.):
    """puts a cut-out into the picture: its middle at x, its foot at `foot`"""
    k = height / piece.shape[0]; p = cv2.resize(piece, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); h, w = p.shape[:2]; x0, y0 = int(x - w / 2), int(foot - h)
    cx0, cx1 = max(0, x0), min(a.shape[1], x0 + w); p = p[:, cx0 - x0:cx1 - x0]; m = p[..., 3:] / 255
    a[y0:y0 + h, cx0:cx1] = a[y0:y0 + h, cx0:cx1] * (1 - m) + np.clip(p[..., :3] * light, 0, 255) * m

def grain(h, w):
    """fibres of the paper sky, without its colours"""
    s = raw('v28-sky-b')[:250, 420:-420].astype(np.float32); s = .7 * s - .7 * cv2.GaussianBlur(s, (0, 0), 14); s = np.vstack([s, s[::-1]])
    s = np.hstack([s, s[:, ::-1]]); return np.tile(s, (h // s.shape[0] + 1, w // s.shape[1] + 1, 1))[:h, :w]

def paper(a, points, colour, foot, shade=.86):
    """One more layer of cut paper: a light cut edge, a soft shadow on what is behind, a little darker towards its foot."""
    size = a.shape[:2]; m = polygon(size, points, 2)[..., None]; back = soft(m[..., 0], 5)[..., None]; back = np.roll(back, -4, 0) * .22 * (1 - m)
    a *= 1 - back; top = min(y for _, y in points); t = np.clip((np.arange(size[0]) - top) / (foot - top), 0, 1)[:, None, None]
    edge = np.clip(m - np.roll(m, 2, 0), 0, 1) * 26; a[:] = a * (1 - m) + np.clip(np.array(colour, np.float32) * (1 - (1 - shade) * t) + grain(*size) * 1.6 + edge, 0, 255) * m

def curve(points, step=14):
    """a line by hand through the points: soft, but not smooth like a machine's"""
    p = np.array(points, float); x = np.arange(p[0, 0], p[-1, 0] + 1, step); y = np.interp(x, p[:, 0], p[:, 1])
    y = np.convolve(np.pad(y, 3, mode='edge'), np.ones(7) / 7, 'valid') + np.random.default_rng(27).normal(0, 1.6, len(x)); return list(zip(x, y))

def widen(a):
    h, w = a.shape[:2]; out = cv2.copyMakeBorder(a, UP, 0, SIDE, SIDE, cv2.BORDER_REFLECT_101).astype(np.float32); H, W = out.shape[:2]; mirror = out.copy()
    X, Y = lambda x: SIDE + x * VIEW, lambda y: UP + y * VIEW; at = lambda *p: [(X(x), Y(y)) for x, y in p]
    pick = lambda x0, x1, y0, y1: np.median(a[int(y0 * VIEW):int(y1 * VIEW), int(x0 * VIEW):int(x1 * VIEW)].reshape(-1, 3), 0)

    # The new sky: the colours of the picture's own sky at its edge, drawn on outwards. Below the ridge there is no sky at the edge, so its last colour goes on.
    base = a.astype(np.float32); cols = np.stack([np.median(base[:, 6:46], 1), np.median(base[:, -46:-6], 1)], 1)
    for i, (y0, y1, end) in enumerate([(84, 118, 184), (46, 90, 222)]):          # nor the cloud that touches the edge
        y0, y1, end = int(y0 * VIEW), int(y1 * VIEW), int(end * VIEW); t = np.linspace(0, 1, y1 - y0)[:, None]
        cols[y0:y1, i] = cols[y0 - 9:y0, i].mean(0) * (1 - t) + cols[y1:y1 + 9, i].mean(0) * t; cols[end:, i] = cols[end - 12:end, i].mean(0)
    top = base[4:60].mean(0); top = cv2.GaussianBlur(top[None], (0, 0), 60, borderType=cv2.BORDER_REPLICATE)[0]
    sky = np.zeros_like(out); yy = np.clip(np.arange(H) - UP, 20, h - 1); sky[:, :SIDE] = cols[yy, 0][:, None]; sky[:, SIDE + w:] = cols[yy, 1][:, None]
    sky[UP:, SIDE:SIDE + w] = base; sky[:UP + 30, SIDE:SIDE + w] = top; sky[:UP + 30, :SIDE] = top[0]; sky[:UP + 30, SIDE + w:] = top[-1]
    calm = cv2.GaussianBlur(sky, (0, 0), 30, borderType=cv2.BORDER_REPLICATE)
    for x0, x1 in ((0, SIDE), (SIDE + w, W)): calm[UP + 90:, x0:x1] = cv2.GaussianBlur(sky[:, x0:x1], (0, 0), 30, borderType=cv2.BORDER_REPLICATE)[UP + 90:]
    sky = calm + grain(H, W)

    # It is seen above everything and at the right down to the mountains. The two clouds that touch the edge go on in the mirror.
    m = np.zeros((H, W), np.float32); m[:UP] = 1; m[:, :SIDE] = 1; m[:, SIDE + w:] = 1
    even = cv2.GaussianBlur(out, (0, 0), 1.2); land = ((even[..., 0] - even[..., 2]) < 30).astype(np.uint8); land[:int(Y(200))] = 0; land[:, :SIDE + w] = 0
    land = np.maximum.accumulate(cv2.morphologyEx(land, cv2.MORPH_OPEN, np.ones((9, 9))), 0); m = np.clip(soft(m * (1 - land), 1), 0, 1)
    ramp = np.clip((np.arange(H) - UP - 4) / 56, 0, 1)[:, None]; m[:, SIDE:SIDE + w] = np.maximum(m[:, SIDE:SIDE + w] * 0, 1 - ramp)
    for c in (at((-172, 99), (-90, 86), (4, 84), (4, 116), (-90, 112)), at((1196, 50), (1290, 52), (1376, 64), (1290, 82), (1196, 82))): m *= 1 - np.clip(soft(polygon((H, W), c), 5), 0, 1)
    out = out * (1 - m[..., None]) + sky * m[..., None]

    # At the left the mirror would show the pine twice. New hills of cut paper there, and in front of them what may stay of the mirror.
    foot = Y(404); down = [(X(3), foot), (X(-207), foot)]
    for ridge, colour in [([(-207, 180), (-168, 190), (-128, 214), (-84, 222), (-40, 208), (3, 194)], pick(2, 24, 204, 222)), ([(-207, 262), (-150, 246), (-96, 258), (-46, 280), (3, 277)], pick(6, 30, 270, 284)),
                          ([(-62, 340), (-52, 318), (-36, 306), (-22, 296), (3, 291)], pick(8, 30, 296, 312)), ([(-207, 330), (-130, 322), (-80, 312), (-34, 318), (3, 331)], pick(84, 104, 340, 352))]: paper(out, curve(at(*ridge)) + down, colour, foot)
    fan = np.s_[int(Y(222)):int(Y(264)), int(X(-46)):int(X(0)) + 1]; near = cv2.GaussianBlur(mirror[fan], (0, 0), .6); needles = np.clip((112 - near.mean(2)) / 24, 0, 1) * (1 - soft((near[..., 0] - near[..., 1] > 14) & (np.arange(near.shape[1]) < 24 * VIEW), 1.5).clip(0, .5) * 2); needles = needles[..., None]; out[fan] = out[fan] * (1 - needles) + mirror[fan] * needles
    house = np.clip(soft(polygon((H, W), at((-78, 372), (-92, 356), (-86, 352), (-98, 344), (-148, 318), (-154, 318), (-158, 326), (-210, 330), (-210, 406), (-90, 406))), 1.2), 0, 1)[..., None]; out = out * (1 - house) + mirror * house
    paper(out, curve(at((-104, 404), (-84, 372), (-48, 356), (-20, 358), (3, 360))) + at((3, 404)), pick(8, 34, 372, 392), foot, .9)
    for y0, y1, reach in ((186, 208, 14), (208, 404, 40)):                       # right beside the edge the mirror fits best, higher up only until its next needles
        t = np.clip((np.arange(SIDE) - SIDE + reach + 4) / reach, 0, 1)[None, :, None]; t = t * t * (3 - 2 * t); r = np.s_[int(Y(y0)):int(Y(y1)), :SIDE]; out[r] = out[r] * (1 - t) + mirror[r] * t
    lay(out, pine(), X(-132), foot + 50, 500)

    out[int(foot) - 1:] = mirror[int(foot) - 1:]; out[UP + 60:, SIDE:SIDE + w] = a[60:]                    # the middle stays what was approved, to the pixel
    return np.clip(out + .5, 0, 255).astype(np.uint8)

def save(rgb, name, width, q):
    im = Image.fromarray(rgb); im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS); p = OUT / f'{name}.webp'; im.save(p, quality=q, method=6, alpha_quality=95)
    print(p.relative_to(ROOT), im.size, f'{p.stat().st_size / 1e3:.0f} kB')

if __name__ == '__main__':
    for which, name, widths in [('wide', 'v27-gate-i', (3440, 2560, 1600)), ('tall', 'v27-gate-tall-h', (1440, 900))]:
        a, pieces = cut_lanterns(raw(name), which); up, side = (UP, SIDE) if which == 'wide' else (0, 0)
        whole = widen(a) if which == 'wide' else a; H, W = whole.shape[:2]
        for width in widths: save(whole, f'{which}-{width}', width, 78)
        for side_name, p in zip(('left', 'right'), pieces):
            x, y, w, h = p['box']; hx, hy = p['hook']; save(p['rgba'], f'{which}-lantern-{side_name}', w, 88)
            print(f'  left {(x + side) / W:.4%} top {(y + up) / H:.4%} width {w / W:.4%}, hangs from {(hx - x) / w:.1%} {(hy - y) / h:.1%}')
        print(f'  {which}: {W} x {H}; the film lies at left {side / W:.4%} top {up / H:.4%} width {(W - 2 * side) / W:.4%} height {(H - up) / H:.4%}')

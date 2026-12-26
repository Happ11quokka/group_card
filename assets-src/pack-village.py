#!/usr/bin/env python3
"""Makes the paper of the village (public/village/) out of the pictures in the git-ignored assets-src/raw.

usage: python3 assets-src/pack-village.py            (needs Pillow, numpy and opencv-python)

Nothing is newly painted. Figures are cut out along their outline and get the narrow rim of a paper doll, flat things
(door leaf, front of a room, window) are laid straight, surfaces are cut to a size that can be repeated.
Where each part lies in its sheet goes to src/village/sheets.json; src/village/paper.ts reads it.
"""
import json, subprocess
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MAIN = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
RAW = MAIN / 'assets-src/raw'; OUT = ROOT / 'public/village'; OUT.mkdir(parents=True, exist_ok=True)
RIM = (250, 243, 226)                                       # the paper the figures are cut out of
picture = lambda name: Image.open(RAW / f'{name}.png').convert('RGB')

def save(im, name, q):
    p = OUT / f'{name}.webp'; im.save(p, quality=q, method=6, alpha_quality=88, exact=im.mode == 'RGBA'); print(p.relative_to(ROOT), im.size, f'{p.stat().st_size / 1e3:.0f} kB')

# ---- figures

def outline(im, box, sure=(), never=(), holes=(), rounds=6):
    """How much of each pixel belongs to the figure inside `box`, found by colour. All places are shares of the picture's width and height.
    `sure` and `never` are polygons that belong to it or do not; it has no holes but those at the points `holes`."""
    small = 1100 / max(im.size); s = im.resize((round(im.width * small), round(im.height * small)), Image.LANCZOS); a = cv2.cvtColor(np.asarray(s), cv2.COLOR_RGB2BGR)
    h, w = a.shape[:2]; x0, y0, x1, y1 = (round(v * (w if i % 2 == 0 else h)) for i, v in enumerate(box))
    mask = np.full((h, w), cv2.GC_BGD, np.uint8); mask[y0:y1, x0:x1] = cv2.GC_PR_BGD
    # everything that differs from the smooth background is probably the figure
    lab = cv2.cvtColor(a, cv2.COLOR_BGR2LAB).astype(np.float32); edge = np.concatenate([lab[y0:y1, x0 - 6:x0].reshape(-1, 3), lab[y0:y1, x1:x1 + 6].reshape(-1, 3)])
    far = np.abs(lab - np.median(edge, 0)); mask[(far[..., 1:].sum(2) > 14) & (mask == cv2.GC_PR_BGD)] = cv2.GC_PR_FGD; mask[(far[..., 0] > 70) & (mask == cv2.GC_PR_BGD)] = cv2.GC_PR_FGD
    for polys, what in ((sure, cv2.GC_FGD), (never, cv2.GC_BGD)):
        for poly in polys: cv2.fillPoly(mask, [np.int32([(x * w, y * h) for x, y in poly])], what)
    cv2.grabCut(a, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), rounds, cv2.GC_INIT_WITH_MASK)
    m = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    n, label, stat, _ = cv2.connectedComponentsWithStats(m); big = stat[1:, cv2.CC_STAT_AREA].max(); m = np.isin(label, [i for i in range(1, n) if stat[i, cv2.CC_STAT_AREA] > big * .04]).astype(np.uint8)
    n, label = cv2.connectedComponents(1 - m, connectivity=4); m = 1 - np.isin(label, [label[0, 0]] + [label[int(y * h), int(x * w)] for x, y in holes if not m[int(y * h), int(x * w)]]).astype(np.uint8)
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.1)
    return np.clip((cv2.resize(m, im.size, interpolation=cv2.INTER_CUBIC) - .5) * 3.2 + .5, 0, 1)

def doll(im, alpha, height, rim, flip=False):
    """Cut out, `height` px high, on a rim of paper `rim` px wide."""
    a = np.asarray(im, np.float32); ys, xs = np.where(alpha > .5); pad = round((ys.max() - ys.min()) / height * (rim + 3))
    y0, y1, x0, x1 = ys.min() - pad, ys.max() + pad, xs.min() - pad, xs.max() + pad
    a = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), 'edge')[y0 + pad:y1 + pad, x0 + pad:x1 + pad]; m = np.pad(alpha, pad)[y0 + pad:y1 + pad, x0 + pad:x1 + pad]
    size = (max(1, round(a.shape[1] * height / a.shape[0])), height)
    # the background shines through at the edge, so colours come from a little further inside
    core = (cv2.erode(m, np.ones((5, 5))) > .98).astype(np.uint8); _, near = cv2.distanceTransformWithLabels(1 - core, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    colours = np.zeros((near.max() + 1, 3), np.float32); colours[near[core > 0]] = a[core > 0]; a = np.where(core[..., None] > 0, a, colours[near])
    pre = cv2.resize(np.dstack([a * m[..., None], m * 255]), size, interpolation=cv2.INTER_AREA); al = pre[..., 3:] / 255
    if rim: whole = cv2.GaussianBlur(cv2.dilate(al[..., 0], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * rim + 1,) * 2)), (0, 0), .7)[..., None]
    else: whole = al
    rgb = (pre[..., :3] + np.float32(RIM) * np.clip(whole - al, 0, 1)) / np.maximum(whole, 1e-3); rgb = np.where(whole > .02, rgb, RIM if rim else a.reshape(-1, 3).mean(0))
    out = Image.fromarray(np.uint8(np.clip(np.dstack([rgb, whole * 255]) + .5, 0, 255)), 'RGBA')
    return out.transpose(Image.FLIP_LEFT_RIGHT) if flip else out

def flat(im, corners, size):
    """The four-cornered part of a picture (upper left, upper right, lower right, lower left; pixels) seen straight from the front."""
    w, h = size; k = 2; m = cv2.getPerspectiveTransform(np.float32(corners), np.float32([(0, 0), (w * k, 0), (w * k, h * k), (0, h * k)]))
    return Image.fromarray(cv2.warpPerspective(np.asarray(im), m, (w * k, h * k), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)).resize(size, Image.LANCZOS)

SHEETS = {}
def sheet(name, width, parts, q, gap=6):
    """Packs parts in rows and notes where they lie: x, y, w, h as shares of the sheet, y from below as in the 3D code."""
    x = y = row = 0; at = {}
    for key, im in sorted(parts.items(), key=lambda p: -p[1].height):
        if x + im.width + gap > width: x, y, row = 0, y + row, 0
        at[key] = (x + gap // 2, y + gap // 2); x += im.width + gap; row = max(row, im.height + gap)
    height = (y + row + 3) // 4 * 4; solid = all(p.mode == 'RGB' for p in parts.values()); out = Image.new('RGB' if solid else 'RGBA', (width, height), RIM + (() if solid else (0,)))
    for key, (px, py) in at.items():
        im = parts[key]
        if im.mode == 'RGB':                                # its edge goes on into the gap, or the neighbour shows through from afar
            a = np.pad(np.asarray(im), ((gap // 2,) * 2, (gap // 2,) * 2, (0, 0)), 'edge'); out.paste(Image.fromarray(a), (px - gap // 2, py - gap // 2))
        else: out.paste(im, (px, py))
    SHEETS[name] = {k: [round(px / width, 5), round(1 - (py + parts[k].height) / height, 5), round(parts[k].width / width, 5), round(parts[k].height / height, 5), round(parts[k].width / parts[k].height, 4)] for k, (px, py) in at.items()}
    save(out, name, q)

# places in the pictures, in pixels of a copy 1100 px long
UP, WIDE = (825, 1100), (1100, 825)
share = lambda size, *polys: [[(x / size[0], y / size[1]) for x, y in p] for p in polys]
mirrored = lambda polys, middle: [*polys, *([(2 * middle - x, y) for x, y in p] for p in polys)]
ARM = [[(152, 610), (238, 658), (214, 712), (138, 650)], [(158, 660), (206, 706), (172, 738), (128, 706), (134, 684)]]
FACE = [[(330, 228), (500, 228), (498, 410), (470, 450), (412, 470), (355, 450), (326, 400)], [(330, 484), (412, 530), (496, 484), (505, 490), (412, 574), (322, 490)]]
SHEEP = {
    'front': dict(sure=mirrored([*ARM, [(286, 962), (384, 962), (380, 1022), (280, 1022)]], 411) + FACE, never=[[(388, 975), (438, 975), (440, 1050), (386, 1050)], [(0, 1029), (825, 1029), (825, 1100), (0, 1100)]], holes=[(238, 200), (586, 200)]),
    'back': dict(sure=mirrored([*ARM, [(286, 962), (384, 962), (380, 1018), (280, 1018)]], 411), never=[[(388, 975), (438, 975), (440, 1050), (386, 1050)], [(0, 1026), (825, 1026), (825, 1100), (0, 1100)]], holes=[(238, 205), (584, 205)]),
    'side': dict(sure=[[(290, 628), (396, 640), (393, 706), (284, 690)], [(300, 690), (378, 700), (372, 748), (304, 748)], [(500, 232), (556, 242), (560, 300), (500, 310)], [(318, 964), (470, 964), (492, 1008), (320, 1024)], [(400, 476), (440, 490), (516, 560), (500, 510)]], never=[[(0, 1030), (825, 1030), (825, 1100), (0, 1100)]]),
}

JARS = {
    'jar': [(516, 299), (590, 306), (639, 335), (661, 375), (663, 395), (689, 440), (704, 500), (700, 550), (679, 620), (649, 680), (620, 714), (540, 727), (470, 725), (400, 699), (376, 650), (351, 580), (338, 500), (346, 450), (386, 400), (385, 370), (411, 326), (455, 306)],
    'jar-big': [(800, 35), (880, 41), (939, 66), (949, 95), (961, 110), (954, 140), (989, 180), (1019, 230), (1027, 290), (1014, 370), (984, 450), (939, 520), (898, 554), (808, 569), (718, 554), (677, 520), (632, 450), (602, 370), (589, 290), (597, 230), (627, 180), (676, 140), (674, 100), (692, 80), (697, 55), (740, 40)],
}

def figures():
    parts = {}
    for side, how in SHEEP.items():
        im = picture(f'v28-sheep-{side}'); holes = [(x / 825, y / 1100) for x, y in how.get('holes', [])]
        parts[f'sheep-{side}'] = doll(im, outline(im, (.1, .05, .9, .945), share(UP, *how['sure']), share(UP, *how['never']), holes), 560, 5)
    # dark needles before light grey: their colour alone tells them apart, and better than an outline
    im = picture('v28-pine-a'); a = np.asarray(im, np.float32); key = np.clip((np.maximum(168 - a.mean(2), (a.max(2) - a.min(2) - 26) * 2)) / 40, 0, 1); h, w = key.shape
    key[round(h * .9365):] = 0; key[round(h * .9):, :round(w * .47)] = 0; key[round(h * .9):, round(w * .5165):] = 0; key[:, :round(w * .28)] = 0; key[:, round(w * .7):] = 0; parts['pine'] = doll(im, key, 640, 0)
    im = picture('v28-jars-c').resize((2200, 1650), Image.LANCZOS).crop((860, 380, 1920, 1130))
    for name, line in JARS.items(): parts[name] = jar(im, line, name == 'jar-big')
    im = picture('v27-gate-i')
    x, y, w, h = 870, 262, 166, 94; part = im.crop((x, y, x + w, y + h)).resize((w * 4, h * 4), Image.LANCZOS)
    parts['magpie'] = doll(part, dark_and_white(part, [(px * 4, py * 4) for px, py in [(0, 74), (60, 78), (166, 92), (166, 200), (0, 200)]]), 96, 0)
    return parts

def round_off(line):
    """the same line without corners"""
    p = np.float32(line); n = len(p); t = np.arange(0, n, .1); i = t.astype(int); f = (t - i)[:, None]; a, b, c, d = (p[(i + k) % n] for k in (-1, 0, 1, 2))
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)

def jar(im, line, hidden):
    """One jar out of the group, along a line drawn by hand. The big one stands behind another; a jar is the same on both sides, so its free side says how the other one goes on."""
    a = np.asarray(im, np.float32); h, w = a.shape[:2]; m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.int32(round_off(line))], 1)
    if hidden:
        middle = 808; both = np.arange(w); back = np.clip(2 * middle - both, 0, w - 1); t = (np.clip((724 - both) / 24, 0, 1)[None] * np.clip((np.arange(h) - 285) / 20, 0, 1)[:, None])[..., None]; a = a * (1 - t) + a[:, back] * t
    soft = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 5); return doll(Image.fromarray(np.uint8(a)), np.clip((soft - .5) * 6 + .5, 0, 1), 300 if hidden else 240, 0)

def dark_and_white(im, below):
    """A magpie before the sky: black, and the white that touches it."""
    a = np.asarray(im, np.float32); warm = a[..., 0] - a[..., 2]; light = a.mean(2); m = ((light < 150) | (warm < 48)).astype(np.uint8)
    cv2.fillPoly(m, [np.int32(below)], 0)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5))); n, label, stat, _ = cv2.connectedComponentsWithStats(m); m = (label == 1 + stat[1:, cv2.CC_STAT_AREA].argmax()).astype(np.float32)
    return np.clip((cv2.GaussianBlur(m, (0, 0), 3) - .5) * 3 + .5, 0, 1)

# ---- the study: what stands in it, cut along lines drawn by hand (pixels of the picture, less 820 and 960)
FURNITURE = {
    'desk': [(30, 100), (80, 56), (119, 54), (121, 43), (180, 43), (182, 54), (446, 54), (450, 37), (460, 36), (467, 54), (590, 58), (628, 100), (628, 118), (598, 122), (598, 282), (566, 282), (566, 262), (542, 234), (542, 187), (426, 183), (425, 160), (238, 160), (238, 183), (125, 188), (125, 232), (97, 264), (96, 282), (63, 282), (63, 122), (30, 118)],
    'bookcase': [(822, 92), (862, 90), (864, 62), (958, 56), (1026, 76), (1027, 99), (1060, 100), (1131, 124), (1132, 181), (1175, 193), (1175, 214), (1168, 219), (1166, 435), (1141, 435), (1135, 409), (1015, 413), (1015, 440), (979, 440), (976, 404), (853, 297), (829, 296), (829, 110), (822, 106)],
    'moonjar': [(730, 112), (763, 108), (797, 112), (796, 126), (814, 146), (827, 180), (821, 215), (800, 241), (760, 250), (724, 242), (704, 215), (698, 180), (710, 148), (732, 127)],
    'cushion': [(168, 271), (240, 257), (330, 261), (431, 263), (434, 243), (441, 223), (470, 216), (508, 229), (521, 262), (521, 326), (532, 355), (500, 361), (350, 370), (172, 362), (140, 355), (158, 330), (166, 300)],
}
def furniture():
    im = picture('v28-room-d'); part = im.crop((820, 960, 2120, 1420)); a = np.asarray(part, np.float32).copy(); parts = {}
    page = np.zeros(a.shape[:2], np.float32); cv2.fillPoly(page, [np.int32([(238, 58), (318, 56), (312, 88), (226, 92)]), np.int32([(324, 58), (410, 60), (418, 90), (322, 88)])], 1)      # nothing may be written in the open book
    blank = cv2.GaussianBlur(cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((9, 9))), (0, 0), 4); page = cv2.GaussianBlur(page, (0, 0), 1.5)[..., None]; a = a * (1 - page) + blank * page
    for name, line in FURNITURE.items():
        m = np.zeros(a.shape[:2], np.uint8); cv2.fillPoly(m, [np.int32(round_off(line) if name == 'moonjar' else line)], 1); high = {'desk': 250, 'bookcase': 384, 'moonjar': 150, 'cushion': 156}[name]
        parts[name] = doll(Image.fromarray(np.uint8(np.clip(a, 0, 255))), np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2) - .5) * 3 + .5, 0, 1), high, 0)
    return parts

# ---- surfaces

def even(im, how, sigma):
    """Takes `how` much of the large light and dark places out, the grain stays."""
    a = np.asarray(im, np.float32); wide = cv2.GaussianBlur(a, (0, 0), sigma, borderType=cv2.BORDER_REFLECT); mean = a.reshape(-1, 3).mean(0); return a * (mean / wide) ** how

def grain():
    """Plain hanji without a colour of its own (mean 244): it lies on everything that is built, and the colour comes from there."""
    a = even(picture('v28-wall-a').crop((260, 70, 1560, 850)).resize((854, 512), Image.LANCZOS).crop((0, 0, 512, 512)), 1, 30).mean(2); return Image.fromarray(np.uint8(np.clip((a / a.mean() - 1) * .62 * 244 + 244, 0, 255))).convert('RGB')

def floor(size=(512, 448)):
    """The yellow oiled paper of an ondol floor, pasted in sheets, with the morning lying on it as it comes through the window on the left: patches of light, no rays."""
    w, h = size; k = 2; W, H = w * k, h * k; g = np.asarray(grain().resize((W, H), Image.LANCZOS), np.float32) / 244; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); u, v = X / W, Y / H
    a = np.float32([216, 170, 66]) * (1 + (g - 1) * 1.2) * (1.02 - .1 * np.abs(u - .45))[..., None]
    for i in range(1, 4): a *= (1 - .16 * np.exp(-((X - W * i / 4 - 3 * np.sin(Y / 70 + i)) / 2.2) ** 2))[..., None]
    for i in range(1, 3): a *= (1 - .16 * np.exp(-((Y - H * i / 3 - 3 * np.sin(X / 80 + i)) / 2.2) ** 2))[..., None]
    light = np.zeros((H, W), np.float32)                    # two leaves with six rows of paper between bars each, as long and slanting as the sun is low
    for leaf in range(2):
        for c in range(6):
            for r0, r1 in ((0, .07), (.085, .155), (.17, .24), (.27, .5), (.53, .6), (.615, .685), (.7, .77), (.8, 1)):
                z0 = .26 + leaf * .27 + c * .04; q = [(.07 + r * .5, z + r * .13) for r, z in ((r0, z0), (r1, z0), (r1, z0 + .031), (r0, z0 + .031))]; cv2.fillPoly(light, [np.int32([(x * W, y * H) for x, y in q])], 1)
    light = cv2.GaussianBlur(light, (0, 0), 5) * np.clip(1.15 - u * 1.2, 0, 1); a = a * (1 + light[..., None] * np.float32([.24, .3, .5]))
    return Image.fromarray(np.uint8(np.clip(a, 0, 255))).resize(size, Image.LANCZOS)

def sky():
    """The panorama, and above it more of the blue it ends with: a phone held upright looks far up."""
    a = np.asarray(picture('v28-sky-b').resize((2048, 878), Image.LANCZOS), np.float32); more = 420; top = a[:more][::-1]; fibres = top - cv2.GaussianBlur(top, (0, 0), 24, borderType=cv2.BORDER_REFLECT)
    edge = cv2.GaussianBlur(a, (0, 0), 24, borderType=cv2.BORDER_REFLECT)[0]; t = np.linspace(1, 0, more)[:, None, None]; blue = edge * (1 - t) + np.float32([176, 201, 212]) * t
    return Image.fromarray(np.uint8(np.clip(np.concatenate([blue + fibres, a]), 0, 255)))

bright = lambda im, by: Image.fromarray(np.uint8(np.clip(np.asarray(im, np.float32) * by, 0, 255)))

def flats():
    gate, house = picture('v28-gate-c'), picture('v28-hanok-c'); at = lambda x, y, *p: [(x + a, y + b) for a, b in p]
    return {
        'door': bright(flat(gate, at(640, 720, (119, 94), (276, 72), (278, 555), (124, 603)), (232, 512)), 1.75),
        'bay': flat(house, at(400, 720, (793, 116), (1126, 142), (1121, 526), (793, 488)), (416, 460)),
    }

if __name__ == '__main__':
    sheet('figures', 1536, figures(), 86); sheet('flats', 660, flats(), 84); sheet('study', 1024, furniture(), 86)
    sheet('window', 300, {'window': flat(picture('v28-room-d'), [(282, 345), (566, 460), (562, 940), (288, 1055)], (288, 480))}, 82)
    save(floor(), 'floor', 80); save(grain(), 'grain', 78)
    save(picture('v28-wall-a').resize((1024, 768), Image.LANCZOS), 'wall', 78)
    save(Image.fromarray(np.uint8(np.clip(even(picture('v28-ground-a').crop((600, 330, 1860, 1275)).resize((1024, 768), Image.LANCZOS), .5, 90), 0, 255))), 'ground', 76)
    save(sky(), 'sky', 80)
    (ROOT / 'src/village').mkdir(exist_ok=True); (ROOT / 'src/village/sheets.json').write_text(json.dumps(SHEETS, indent=1) + '\n')

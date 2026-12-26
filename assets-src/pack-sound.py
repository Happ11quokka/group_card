#!/usr/bin/env python3
"""Turns the generated sounds into web files: cuts away silence, levels them, joins the endless ones to themselves.

usage: python3 assets-src/pack-sound.py [--report DIR]        (needs ffmpeg, numpy; Pillow for the report)

Endless pieces: the end is blended into the beginning, and the file holds a bit more than one round at both ends, so a
player may start its loop anywhere (every browser cuts an mp3 a little differently). Copy the printed lengths to LOOPS in
src/sound.ts. --report writes one picture per take and a table of what was measured; nobody hears anything here.
"""
import subprocess, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
MAIN = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], cwd=ROOT, text=True).strip()).parent
RAW, OUT, SR = MAIN / 'assets-src/raw/sound', ROOT / 'public/sound', 48000

# name: (take, second take, loudest 50 ms in dB below full scale, how far below the loudest it begins: a knock at once, paper with its rustle)
EFFECTS = {'pin': ('pin-a', 'pin-b', -20, 14), 'paper': ('paper-a', 'paper-b', -24, 34), 'stamp': ('stamp-b', 'stamp-a', -19, 14)}
# name: (take, second take, average level in dB, shortest and longest round in s, seconds that are blended, seconds left out at the ends of the take)
LOOPS = {'roll': ('roll-a', 'roll-b', -26, 3, 6, .5, .4), 'music': ('music-c', 'music-b', -25, 60, 100, 2.5, 4)}

db = lambda v: 20 * np.log10(np.maximum(v, 1e-7))
def read(key):
    f = next(RAW.glob(f'{key}.*'))
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
def rms(a, ms=50, hop=10):
    p = np.concatenate([[0], np.cumsum((a ** 2).mean(1))]); n, h = SR * ms // 1000, SR * hop // 1000
    i = np.arange(0, max(1, len(a) - n), h); return np.sqrt((p[np.minimum(i + n, len(a))] - p[i]) / n)
def lufs(a):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=a.astype(np.float32).tobytes(), capture_output=True).stderr.decode()
    return float(r.rsplit('I:', 1)[1].split('LUFS')[0])
def bright(a):
    """middle of the spectrum in Hz"""
    s = np.abs(np.fft.rfft(a.mean(1))) ** 2; return float((np.fft.rfftfreq(len(a), 1 / SR) * s).sum() / s.sum())

def effect(key, level, begin):
    a = read(key); a = a - a.mean(0); e = db(rms(a, 5, 1)); top = e.max(); loud = np.nonzero(e > top - 34)[0]
    a = a[max(0, np.nonzero(e > top - begin)[0][0] * 48 - 96):loud[-1] * 48 + 240 + 1440].copy()              # starts at once: a noise that comes late is wrong
    n = min(1440, len(a) // 3); a[-n:] *= np.linspace(1, 0, n)[:, None] ** 2; a[:96] *= np.linspace(0, 1, 96)[:, None]
    a *= 10 ** ((level - db(rms(a)).max()) / 20); peak = np.abs(a).max()
    return a * min(1, .89 / peak)

def endless(key, level, short, long, blend, edge, even=False):
    a = read(key); a = a[int(edge * SR):len(a) - int(edge * SR)]; b = int(blend * SR); e = rms(a, 200, 50); step = SR // 20
    # where both ends sound alike and little is going on, a blend cannot be heard; spectrum in bands of a second each
    hop = SR // 4; frames = np.arange(0, len(a) - b, hop); w = np.hanning(b)[:, None]
    bands = np.stack([np.log(1e-6 + np.add.reduceat(np.abs(np.fft.rfft((a[i:i + b] * w).mean(1)))[:b // 6], np.unique(np.geomspace(8, b // 6 - 1, 28).astype(int)))) for i in frames])
    level_at = np.array([db(e[i // step:(i + b) // step].mean()) for i in frames]); quiet = level_at - np.median(level_at)
    best = None
    for i, s in enumerate(frames):
        for j in range(i + 1, len(frames)):
            t = (frames[j] - s) / SR
            if short <= t <= long:
                c = np.abs(bands[i] - bands[j]).mean() * 6 + max(quiet[i], -12) * .5 + max(quiet[j], -12) * .5 - t / long * 4
                if best is None or c < best[0]: best = (c, s, frames[j])
    _, s, t = best; r = a[s:t].copy(); k = np.linspace(0, 1, b)[:, None]
    r[:b] = a[s:s + b] * np.sin(k * np.pi / 2) + a[t:t + b] * np.cos(k * np.pi / 2)      # the end goes on into the beginning
    if even:                                                                             # paper that is pulled evenly; the page makes it louder and softer
        w = rms(np.vstack([r[-SR:], r, r[:SR]]), 300, 10); r /= np.interp(np.arange(len(r)) / SR, np.arange(len(w)) * .01 - .85, w)[:, None] ** .85
    r *= 10 ** ((level - db(np.sqrt((r ** 2).mean()))) / 20); r *= min(1, .89 / np.abs(r).max())
    return r, b

def write(a, name, rate, channels, folder=OUT):
    folder.mkdir(parents=True, exist_ok=True); f = folder / f'{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ac', str(channels), '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', f], input=a.astype(np.float32).tobytes(), check=True)
    return f

def tell(name, key, a, f, more=''):
    e = db(rms(a)); print(f'{name:6} {key:8} {len(a) / SR:7.3f} s  peak {db(np.abs(a).max()):6.1f} dB  loudest 50 ms {e.max():6.1f}  average {db(np.sqrt((a ** 2).mean())):6.1f}  quietest {e.min():6.1f}  {lufs(a) if len(a) > SR / 2 else float("nan"):6.1f} LUFS  centre {bright(a):5.0f} Hz  {f.stat().st_size / 1e3:6.1f} kB {more}')

def picture(a, key, folder):
    from PIL import Image
    n = 1024; m = a.mean(1); m = np.pad(m, (0, max(0, n * 2 - len(m)))); at = np.linspace(0, len(m) - n, 900).astype(int)
    s = db(np.abs(np.fft.rfft(np.stack([m[i:i + n] for i in at]) * np.hanning(n), axis=1)) / n * 4)[:, :340].T[::-1]
    top = np.zeros((120, 900)); w = [np.abs(m[i:i + max(n, len(m) // 900)]).max() for i in at]; w = np.array(w) / max(w)
    for x, v in enumerate(w): top[int(60 - v * 58):int(61 + v * 58), x] = 255
    Image.fromarray(np.vstack([top, np.clip((s + 100) * 2.8, 0, 255)]).astype(np.uint8)).save(folder / f'{key}.png')

report = Path(sys.argv[sys.argv.index('--report') + 1]) if '--report' in sys.argv else None
if report: report.mkdir(parents=True, exist_ok=True)
for name, (take, second, level, begin) in EFFECTS.items():
    for key in [take, second] if report else [take]:
        a = effect(key, level, begin); f = write(a, key if key != take else name, '96k', 1, OUT if key == take else report); tell(name, key, a, f)
        if report: picture(a, key, report)
for name, (take, second, level, short, long, blend, edge) in LOOPS.items():
    for key in [take, second] if report else [take]:
        a, b = endless(key, level, short, long, blend, edge, name == 'roll'); pad = int((1.5 if name == 'music' else .5) * SR); whole = np.vstack([a[-pad:], a, a[:pad]])
        f = write(whole, key if key != take else name, '112k' if name == 'music' else '80k', 2 if name == 'music' else 1, OUT if key == take else report)
        # decoded again, as a player hears it: how the join compares with any other moment of the piece
        d = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], stdout=subprocess.PIPE, check=True).stdout, np.float32).astype(np.float64)
        p = int((1 if name == 'music' else .3) * SR); lap = d[p:p + len(a)]; twice = np.concatenate([lap, lap]); jump = np.abs(np.diff(twice)); j = len(a)
        steps = np.abs(np.diff(db(rms(np.stack([twice] * 2, 1), 100, 50)))); at = j / SR / .05
        tell(name, key, a, f, f'\n       round {len(a) / SR:.4f} s; step in the wave at the join {jump[j - 1]:.5f} (99 % of all others are below {np.quantile(jump, .99):.5f}); level within 0.5 s of the join changes by up to {steps[int(at) - 10:int(at) + 10].max():.1f} dB, elsewhere up to {steps.max():.1f}')
        if report: picture(np.vstack([a[-4 * SR:], a[:4 * SR]]) if name == 'music' else np.vstack([a, a]), f'{key}-join', report); picture(a, key, report)

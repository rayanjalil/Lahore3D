# Cuts the public-domain street recordings into loops and single sounds.  python -I build.py <wav dir> <work dir> <out dir>
# wav dir holds the recordings converted with:  afconvert -f WAVE -d LEI16@32000 in.mp3 <id>.wav
import sys, wave, subprocess, os, json
import numpy as np
SRC, TMP, OUT = sys.argv[1:4]; os.makedirs(TMP, exist_ok=True); os.makedirs(OUT, exist_ok=True); SR = 32000
def load(i):
    w = wave.open(f'{SRC}/{i}.wav'); assert w.getframerate() == SR
    return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, w.getnchannels()).astype(np.float64) / 32768
def band(x, lo=0, hi=0):
    F = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(len(x), 1 / SR)[:, None]; g = np.ones_like(f)
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6)
    if hi: g *= 1 / np.sqrt(1 + (f / hi) ** 8)
    return np.fft.irfft(F * g, len(x), axis=0)
def cut(x, a, b): return x[int(a * SR):int(b * SR)]
def rms(x): return np.sqrt((x ** 2).mean())
def level(x, db, top=.89):
    x = x * (10 ** (db / 20) / max(rms(x), 1e-6)); return np.tanh(x / top) * top
def fades(x, a=.02, b=.06):
    n, m = int(a * SR), int(b * SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n)[:, None] ** 1; x[-m:] *= np.linspace(1, 0, m)[:, None] ** 1; return x
def even(x, win=4.0, k=.6):
    """ride the volume so a loop has no obvious loud and quiet halves"""
    n = int(win * SR); e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, 'same') / np.maximum(np.convolve(np.ones(len(x)), np.ones(n) / n, 'same'), 1e-6)); return x * ((np.median(e) / np.maximum(e, 1e-5)) ** k)[:, None]
def loop(x, fade=3.0, pad=.2):
    """end melts into the start; a little of each side is repeated so any codec delay still lands inside the loop"""
    n = int(fade * SR); t = np.linspace(0, np.pi / 2, n)[:, None]; body = x[n:].copy(); body[-n:] = body[-n:] * np.cos(t) + x[:n] * np.sin(t); p = int(pad * SR); return np.concatenate([body[-p:], body, body[:p]]), len(body) / SR
def save(name, x, kbps, mono=False):
    if mono: x = x.mean(1, keepdims=True)
    y = (np.clip(x, -1, 1) * 32767).astype(np.int16); p = f'{TMP}/{name}.wav'; w = wave.open(p, 'wb'); w.setnchannels(y.shape[1]); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y.tobytes()); w.close()
    subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', str(kbps * 1000), '-q', '127', p, f'{OUT}/{name}.m4a'], check=True)
meta = {}
def do_loop(name, i, a, b, db, kbps, lo=70, hi=0, mono=False, k=.6):
    x, n = loop(level(even(band(cut(load(i), a, b), lo, hi), k=k), db)); save(name, x, kbps, mono); meta[name] = [round(.2, 3), round(.2 + n, 4)]
do_loop('traffic', '33730_38800', 86, 147, -22, 96, 60)
do_loop('bazaar', '33725_38795', 12, 92, -22, 96, 90)
do_loop('lane', '15204_17737', 28, 88, -25, 80, 160)
do_loop('birds', '51429_58684', 30, 118, -25, 80, 700, k=.4)
do_loop('pa', '33729_38799', 9, 59, -21, 64, 220, 7000, True)
do_loop('bell', '60179_69119', 40, 53, -23, 64, 900, 0, True)
do_loop('tuk', '51430_58685', 103, 116, -20, 64, 45, 6000, True, k=1)
x = band(load('30886_35516'), 110); save('azan1', fades(level(cut(x, 1.0, 186), -20), .3, 3), 64, True)
x = band(load('33724_38794'), 120); save('azan2', fades(level(cut(x, 143.4, 331), -22), .6, 5), 56, True)
# single sounds: find the stretches where one tone stands out, then keep the cleanest
def bursts(x, lo, hi, thr, tmin, tmax, gap=.12):
    m = band(x, lo, hi).mean(1); n = int(.02 * SR); e = np.sqrt(np.convolve(m ** 2, np.ones(n) / n, 'same')); on = e > thr * np.percentile(e, 98); out = []; i = 0
    idx = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(int), [0]]))); seg = [[idx[j], idx[j + 1]] for j in range(0, len(idx), 2)]; mer = []
    for s in seg:
        if mer and s[0] - mer[-1][1] < gap * SR: mer[-1][1] = s[1]
        else: mer.append(list(s))
    for a, b in mer:
        d = (b - a) / SR
        if tmin <= d <= tmax:
            q = e[max(0, a - int(.25 * SR)):max(1, a - int(.05 * SR))]; out.append((float(e[a:b].mean() / (q.mean() + 1e-5 if len(q) else 1)), a / SR, b / SR))
    return sorted(out, reverse=True)
x = load('51430_58685'); H = bursts(x, 350, 620, .45, .35, 2.2); print('rickshaw horns', [(round(q, 1), round(a, 2), round(b, 2)) for q, a, b in H[:9]])
for k, (q, a, b) in enumerate(H[:4]): save(f'horn{k}', fades(level(band(cut(x, a - .03, b + .08), 300), -17), .012, .07), 64, True)
x = load('62101_71475'); H = bursts(x, 300, 3000, .3, .12, .8, .06); print('bulb horns', [(round(q, 1), round(a, 2), round(b, 2)) for q, a, b in H[:9]])
for k, (q, a, b) in enumerate(H[:3]): save(f'bulb{k}', fades(level(band(cut(x, a - .02, b + .1), 220), -17), .008, .08), 64, True)
x = band(load('56000_64025'), 190); H = bursts(x, 250, 2500, .22, .9, 5.5, .22); print('calls', [(round(q, 1), round(a, 2), round(b, 2)) for q, a, b in H[:12]])
for k, (q, a, b) in enumerate(H[:6]): save(f'call{k}', fades(level(cut(x, a - .06, b + .12), -18), .03, .12), 64, True)
json.dump(meta, open(f'{OUT}/loops.json', 'w')); print(meta)

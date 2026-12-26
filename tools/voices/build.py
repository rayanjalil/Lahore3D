"""Records everything people say in the game and packs it: python build.py <folder with the Kokoro model> <folder for finished takes>
Needs kokoro-onnx (voices: Kokoro-82M, Apache-2.0) and the Mac's afconvert. Takes in the folder are kept, and so are lines already in the game whose Urdu has not changed, so a new line costs a second."""
import hashlib, json, os, re, struct, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); MODEL, CACHE = sys.argv[1:3]; OUT = os.path.join(HERE, '../../public/assets/audio'); os.makedirs(CACHE, exist_ok=True)
VOICE = {'o': ('hm_omega', 1.06, 1), 'p': ('hm_psi', 1.06, 1), 'a': ('hf_alpha', 1.04, 1), 'b': ('hf_beta', 1.04, 1), 'k': ('hf_beta', .86, 1.2), 'l': ('hf_alpha', .96, 1)}; MAN = 'op'; RATE = 24000; BITS = 16000
half = lambda s, i: re.sub(r'\{([^/}]*)/([^}]*)\}', lambda m: m.group(i), s)
def lines():
    v = []
    for n, l in enumerate(open(os.path.join(HERE, 'lines.txt'), encoding='utf8'), 1):
        l = l.strip()
        if not l or l.startswith('# '): continue
        if l.startswith('@'): v = l[1:].split(); continue
        q = [s.strip() for s in l.split('|')]; assert len(q) == 3, f'line {n}: {l}'; yield (*q, v)
def name(v, hi): return hashlib.sha1(f'{VOICE[v]}|{BITS}|{hi}'.encode()).hexdigest()[:16]
def shape(x, up):
    if up != 1: i = np.arange(0, len(x) - 1, up); x = np.interp(i, np.arange(len(x)), x)
    e = np.convolve(np.abs(x), np.ones(240) / 240, 'same'); w = np.where(e > max(.004, e.max() * .02))[0]; x = x[max(0, w[0] - 360):w[-1] + 900].astype(np.float64)
    loud = np.sqrt(np.mean(x[np.abs(x) > .01] ** 2)); x = np.tanh(x * (.17 / loud) * 1.05) / 1.05; f = np.linspace(0, 1, 240); x[:240] *= f; x[-600:] *= np.linspace(1, 0, 600); return x
def encode(job):
    n, x = job; w = os.path.join(CACHE, n + '.wav')
    with wave.open(w, 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE); f.writeframes((np.clip(x, -1, 1) * 32600).astype('<i2').tobytes())
    subprocess.run(['afconvert', '-f', 'adts', '-d', f'aac@{RATE}', '-c', '1', '-b', str(BITS), '-q', '127', '-s', '0', w, os.path.join(CACHE, n + '.aac')], check=True)
L = list(lines()); todo = {}; kept = {}
try: OLD = json.load(open(os.path.join(OUT, 'voices.json'), encoding='utf8')); OLDB = {v: open(os.path.join(OUT, f'voice-{v}.bin'), 'rb').read() for v in VOICE}
except FileNotFoundError: OLD = {}; OLDB = {}
def old(en, ur, v):
    e = OLD.get(en); return (OLDB[v][e[v][0]:e[v][0] + e[v][1]], e[v][2]) if e and v in e and e['u'] == half(ur, 1) and e.get('w', e['u']) == half(ur, 2) else None
for en, ur, hi, vs in L:
    for v in vs:
        t = half(hi, 1 if v in MAN else 2); n = name(v, t); q = old(en, ur, v)
        if q: kept[n] = q
        todo.setdefault(n, (v, t))
new = [(n, *q) for n, q in todo.items() if n not in kept and not os.path.exists(os.path.join(CACHE, n + '.aac'))]; print(len(L), 'lines', len(todo), 'takes', len(new), 'to record', flush=True)
if new:
    from kokoro_onnx import Kokoro
    k = Kokoro(MODEL + '/kokoro-v1.0.onnx', MODEL + '/voices-v1.0.bin')
    with ThreadPoolExecutor(4) as pool:
        for i, (n, v, t) in enumerate(new): x, _ = k.create(t, voice=VOICE[v][0], speed=VOICE[v][1], lang='hi'); pool.submit(encode, (n, shape(x, VOICE[v][2]))); i % 40 == 39 and print(i + 1, flush=True)
packs = {v: bytearray() for v in VOICE}; index = {}; sec = 0
for en, ur, hi, vs in L:
    m, f = half(ur, 1), half(ur, 2); e = {'u': m}; f != m and e.update(w=f); assert en not in index, 'twice: ' + en
    for v in vs:
        n = name(v, half(hi, 1 if v in MAN else 2))
        if n in kept: b, T = kept[n]
        else: b = open(os.path.join(CACHE, n + '.aac'), 'rb').read(); T = round((os.path.getsize(os.path.join(CACHE, n + '.wav')) - 44) / 2 / RATE, 2)
        e[v] = [len(packs[v]), len(b), T]; packs[v] += b; sec += T
    index[en] = e
for v, b in packs.items(): open(os.path.join(OUT, f'voice-{v}.bin'), 'wb').write(b)
json.dump(index, open(os.path.join(OUT, 'voices.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('packed', {v: len(b) // 1000 for v, b in packs.items()}, 'kB', round(sum(map(len, packs.values())) / 1e6, 2), 'MB', round(sec), 's of speech')

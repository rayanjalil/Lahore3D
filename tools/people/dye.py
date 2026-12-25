"""Lets the ready-made jacket, suit, striped shirt and T-shirt take any colour. Their photographs of cloth are turned into neutral grey cloth, and every
piece is told which dye it uses. Run once after make.sh:  python dye.py <public/assets/people> [<folder with the untouched files>]"""
import json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
A = Path(sys.argv[1]); SRC = Path(sys.argv[2]) if len(sys.argv) > 2 else A
b = bytearray((SRC / "people.bin").read_bytes()); n = struct.unpack("<I", b[:4])[0]; at = 8 if b[8:9] == b"{" else 4; meta = json.loads(bytes(b[at:at + n])); D = meta["_"]; TY = {"u2": "<u2", "i1": "i1", "f4": "<f4", "u1": "u1", "u4": "<u4"}
for base in {(at + n + a - 1) // a * a for a in (1, 4, 8, 16)}:
    t, o, c = D["m.head_a.l"]; L = np.frombuffer(b, "u1", c, base + o).reshape(-1, 2)
    if L[:, 0].max() < 17 and L[:, 1].max() < 9: break
get = lambda k: np.frombuffer(b, TY[D[k][0]], D[k][2], base + D[k][1])
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
IMG = {9 + i: np.asarray(Image.open(SRC / f"cloth_{q}.webp").convert("RGBA")).copy() for i, q in enumerate("abc")}; OUT = {k: v.copy() for k, v in IMG.items()}; TOP, BOTTOM, EXTRA = 1, 2, 3
WHAT = dict(jacket=lambda c, y: BOTTOM if y < 0 else (EXTRA if c[0] > c[1] * 1.25 else TOP), stripes=lambda c, y: BOTTOM if y < 0 else TOP, tee=lambda c, y: BOTTOM if y < 0 else TOP, suit=lambda c, y: 0 if c.mean() > .2 or (y > .3 and c[2] > c[0] * 1.35) else TOP)
done = set()
for body, B in meta["bodies"].items():
    for part, f in WHAT.items():
        if part not in B["parts"]: continue
        k = f"{body}.{part}"; m = B["parts"][part]; T = get(k + ".0").reshape(-1, 3).astype(int); P = get(k + ".p").reshape(-1, 3) * m["sc"] + np.array(m["lo"]); U = get(k + ".u").reshape(-1, 2); Ls = get(k + ".l").reshape(-1, 2); layer = int(np.bincount(Ls[:, 0]).argmax()); im = IMG[layer]; H, W = im.shape[:2]
        own = Ls[:, 0] == layer; p = np.arange(len(P))
        def root(i):
            while p[i] != i: p[i] = p[p[i]]; i = p[i]
            return i
        for a, q, c in T: ra = root(a); p[root(q)] = ra; p[root(c)] = ra
        R = np.array([root(i) for i in range(len(P))]); ce = U[T].mean(1); px = np.clip((ce * [W, H]).astype(int), 0, [W - 1, H - 1]); col = lin(im[px[:, 1], px[:, 0], :3] / 255.); off = D[k + ".l"][1] + base; tr = R[T[:, 0]]
        from PIL import ImageDraw
        for r in np.unique(tr):
            q = tr == r; c = np.median(col[q], 0); s = f(c, P[T[q]].mean((0, 1))[1]); v = np.where((R == r) & own)[0]
            if not s: continue
            for i in v: b[off + i * 2 + 1] = s
            key = (layer, part, round(float(U[v][:, 0].min()), 3), round(float(U[v][:, 1].min()), 3))
            if key in done: continue
            done.add(key); mask = Image.new("L", (W, H), 0); d = ImageDraw.Draw(mask)
            for t in T[q]: d.polygon([tuple(x) for x in (U[t] * [W, H]).tolist()], fill=255)
            M = np.asarray(mask.filter(ImageFilter.MaxFilter(9))) > 0; core = np.asarray(mask) > 0; lum = lin(im[..., :3] / 255.) @ [.3, .55, .15]; mean = np.median(lum[core]); g = np.clip(lum / max(mean, 1e-4), .12, 1.9)
            if part == "tee" and s == TOP: # the sample shirt carries somebody's logo: keep only the soft folds
                blur = np.asarray(Image.fromarray((np.clip(np.where(core, g, 1), 0, 2) * 127).astype("u1")).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(26)), float) / 127; g = np.clip(blur ** .5, .8, 1.15)
            elif part == "suit": g = np.clip(g, .55, 1.7) ** .8
            g = np.clip(g * .6, 0, 1); e = np.where(g <= .0031308, g * 12.92, 1.055 * g ** (1 / 2.4) - .055); OUT[layer][M, :3] = np.round(e[M] * 255)[:, None]; OUT[layer][M, 3] = 255
        print(k, {int(s): int((get(k + ".l").reshape(-1, 2)[:, 1] == s).sum()) for s in range(4)})
(A / "people.bin").write_bytes(b)
for i, q in ((10, "b"), (11, "c")): Image.fromarray(OUT[i]).save(A / f"cloth_{q}.webp", "WEBP", quality=88, method=6)

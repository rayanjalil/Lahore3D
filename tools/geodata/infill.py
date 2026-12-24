"""Open footprint datasets miss most of dense old Lahore. Where the satellite height raster shows buildings but no outline exists,
generate lots along the surveyed lanes (then behind them) until the block is as full as the raster says it is."""
import glob, json, struct, sys, time
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from rasterio.warp import transform as rtransform
from region import *

R, DATA = Path(sys.argv[1]), Path(sys.argv[2]); CH, X0, Z0, NX, NZ = 1024, -12288, -11264, 24, 22; PAD = 24; RES = .5; W = int((CH + 2 * PAD) / RES)
T = dict(u1="u1", i1="i1", u2="<u2", i2="<i2", u4="<u4", i4="<i4")
def pack(p): b = open(p, "rb").read(); n = struct.unpack("<I", b[:4])[0]; m = json.loads(b[4:4 + n]); return m, {k: np.frombuffer(b, T[t], c, 4 + n + o) for k, (t, o, c) in m["_"].items()}
def basis(x, z): x, z = x / 1e4, z / 1e4; return np.stack([np.ones_like(x), x, z, x * x, x * z, z * z, x**3, x * x * z, x * z * z, z**3], -1)

def init():
    global RA, cE, cN, gm, g, xy, vo, plans
    RA = [(np.load(f, mmap_mode="r"), *map(float, open(f[:-4] + ".txt").read().split())) for f in sorted(glob.glob(str(R / "hm_*.npy")))]  # shared pages, not one copy per process
    gx, gz = np.meshgrid(np.linspace(WEST, EAST, 24), np.linspace(SOUTH, NORTH, 24)); E, N = rtransform("EPSG:4326", "EPSG:32643", gx.ravel().tolist(), gz.ravel().tolist()); X, Z = to_world(gz.ravel(), gx.ravel()); B = basis(X, Z)
    cE = np.linalg.lstsq(B, np.array(E), rcond=None)[0]; cN = np.linalg.lstsq(B, np.array(N), rcond=None)[0]
    gm, g = pack(DATA / "graph.bin"); xy = g["xy"].reshape(-1, 2) / 50.; vo = g["vo"].astype(int); plans = json.load(open(DATA / "landmarks.json"))["plans"]

def chunk(k):
    cx, cz = k % NX, k // NX; ox, oz = X0 + cx * CH + 512, Z0 + cz * CH + 512; m, c = pack(DATA / f"chunks/{cx}_{cz}.bin")
    u = np.arange(-512 - PAD + 1, 512 + PAD, 2.); gx, gz = np.meshgrid(u + ox, u + oz); bb = basis(gx, gz); e, n = bb @ cE, bb @ cN; H = np.zeros(gx.shape, np.float32); Q = np.zeros(gx.shape, np.float32)
    for r, E0, N0 in RA:
        ci, ri = ((e - E0) / 2).astype(int), ((N0 - n) / 2).astype(int); q = (ci >= 0) & (ri >= 0) & (ci < r.shape[2]) & (ri < r.shape[1]) & (e >= E0) & (n <= N0); H[q] = r[0, ri[q], ci[q]] / 2; Q[q] = r[1, ri[q], ci[q]] / 255
    built = (Q > .3) & (H > 2.0)
    if built.mean() < .02: return k, [], [], 0, 0
    im = Image.new("L", (W, W), 0); d = ImageDraw.Draw(im); P = lambda a: [((x + 512 + PAD) / RES, (z + 512 + PAD) / RES) for x, z in a]
    def polys(p, col):  # draw buildings of a neighbouring chunk too, so seams stay clean
        for dz in (-1, 0, 1):
            for dx in (-1, 0, 1):
                f = DATA / f"chunks/{cx + dx}_{cz + dz}.bin"
                if not f.exists() or (dx or dz) and False: continue
                mm, cc = (m, c) if not (dx or dz) else pack(f); off = np.array([mm["ox"] - ox, mm["oz"] - oz]); bv = cc["bv"].reshape(-1, 2) / 20. + off; o = 0
                for w in cc["bn"].tolist():
                    r = bv[o:o + w]; o += w
                    if (dx or dz) and (np.abs(r).max(1).min() > 512 + PAD): continue
                    d.polygon(P(r), fill=col)
                if not (dx or dz):
                    av = cc["av"].reshape(-1, 2) / 20.; o = 0
                    for w, t in zip(cc["an"].tolist(), cc["at"].tolist()):
                        r = av[o:o + w]; o += w
                        if t < 128 and t not in (6, 16, 3): d.polygon(P(r), fill=col)
    polys(P, 255)
    for q in plans.values():
        r = np.array(q["ring"]) - [ox, oz]
        if np.abs(r).max(1).min() < 700: d.polygon(P(r), fill=255); d.line(P(r) + [P(r)[0]], fill=255, width=10)
    fp = np.asarray(im).copy(); near = np.where((np.abs(xy[vo[:-1]] - [ox, oz]).max(1) < 900))[0]; E = []
    for i in near:
        if g["cls"][i] >= 9: continue
        p = xy[vo[i]:vo[i + 1]] - [ox, oz]
        if np.abs(p).max(1).min() > 512 + PAD: continue
        w = g["width"][i] / 10; d.line(P(p), fill=255, width=max(2, int(round((w + .1) / RES))), joint="curve"); E.append((i, p, w / 2))
    occ = np.asarray(im) > 0; occ = occ.copy(); gs = built.shape[0]
    cover = fp[::4, ::4][:gs, :gs] > 0; miss = built & ~cover[:gs, :gs]
    if miss.mean() < .012: return k, [], [], float(built.mean()), float((built & cover).sum() / max(1, built.sum()))
    rng = np.random.default_rng(k + 5); out, hs, dirs, w0 = [], [], [], [0]
    def test(px, pz, ex, ez, w, D):
        nu, nv = max(4, int(w / .75) + 1), max(4, int(D / .75) + 1); a = np.linspace(.42, w - .42, nu); b = np.linspace(.3, D - .42, nv); A, B_ = np.meshgrid(a, b); x = px + ex * A - ez * B_; z = pz + ez * A + ex * B_
        i = ((x + 512 + PAD) / RES).astype(int); j = ((z + 512 + PAD) / RES).astype(int); I, J = i // 4, j // 4
        if i.min() < 0 or j.min() < 0 or i.max() >= W or j.max() >= W: return None
        if occ[j, i].any(): return 0
        J, I = np.minimum(J, gs - 1), np.minimum(I, gs - 1); return built[J, I].mean(), H[J, I][built[J, I]] if built[J, I].any() else None
    def free(x0, z0, x1, z1):
        n = max(3, int(np.hypot(x1 - x0, z1 - z0) / .5)); t = np.linspace(.08, .92, n); x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t; i = ((x + 512 + PAD) / RES).astype(int); j = ((z + 512 + PAD) / RES).astype(int)
        return i.min() >= 0 and j.min() >= 0 and i.max() < W and j.max() < W and not occ[j, i].any() and built[np.minimum(j // 4, gs - 1), np.minimum(i // 4, gs - 1)].mean() > .45
    def put(px, pz, ex, ez, w, D, h, front=True):
        # grow sideways and backwards until the lot shares walls with its neighbours
        go = [True] * 4
        for _ in range(7):
            if go[0]: go[0] = free(px + ex * (w + .45), pz + ez * (w + .45), px + ex * (w + .45) - ez * D, pz + ez * (w + .45) + ex * D) and w < 10.5; w += .45 if go[0] else 0
            if go[1]: go[1] = free(px - ez * (D + .45), pz + ex * (D + .45), px + ex * w - ez * (D + .45), pz + ez * w + ex * (D + .45)) and D < 16; D += .45 if go[1] else 0
            if go[2]:
                go[2] = free(px - ex * .45, pz - ez * .45, px - ex * .45 - ez * D, pz - ez * .45 + ex * D) and w < 10.5
                if go[2]: px -= ex * .45; pz -= ez * .45; w += .45
            if go[3] and not front:
                go[3] = free(px + ez * .45, pz - ex * .45, px + ex * w + ez * .45, pz + ez * w - ex * .45) and D < 14
                if go[3]: px += ez * .45; pz -= ex * .45; D += .45
        w0[0] = w
        r = np.array([[px, pz], [px + ex * w, pz + ez * w], [px + ex * w - ez * D, pz + ez * w + ex * D], [px - ez * D, pz + ex * D]]); im2 = Image.fromarray((occ * 255).astype("u1")) if False else None
        lo = np.maximum(((r.min(0) + 512 + PAD) / RES).astype(int) - 1, 0); hi = ((r.max(0) + 512 + PAD) / RES).astype(int) + 2; s = Image.new("L", tuple((hi - lo).tolist()), 0); ImageDraw.Draw(s).polygon([tuple(((q + 512 + PAD) / RES - lo).tolist()) for q in r], fill=1); a = np.asarray(s, bool); v = occ[lo[1]:hi[1], lo[0]:hi[0]]; v |= a[:v.shape[0], :v.shape[1]]
        if np.abs(r.mean(0)).max() < 512: out.append(r + [ox, oz]); hs.append(h); dirs.append((r.mean(0), ex, ez))
    for i, p, hw in sorted(E, key=lambda q: g["cls"][q[0]]):
        if g["flags"][i] & (4 | 8): continue
        for sd in (1, -1):
            q = p if sd > 0 else p[::-1]
            for a, b in zip(q[:-1], q[1:]):
                L = np.hypot(*(b - a))
                if L < 3.2: continue
                ex, ez = (b - a) / L; s = .2
                while s < L - 3:
                    w = min(rng.uniform(4.2, 8.6), L - s - .1); D0 = rng.uniform(7.5, 13.5); done = False
                    for ww, D in ((w, D0), (w, D0 * .74), (min(w, 4.6), D0 * .8), (min(w, 4.2), 4.6), (3.2, 3.4)):
                        t = test(a[0] + ex * s - ez * (hw + .14), a[1] + ez * s + ex * (hw + .14), ex, ez, ww, D)
                        if t is None: break
                        if t == 0 or t[0] < .62: continue
                        put(a[0] + ex * s - ez * (hw + .14), a[1] + ez * s + ex * (hw + .14), ex, ez, ww, D, float(np.percentile(t[1], 75))); s += max(ww, w0[0]) + (.02 if rng.random() < .9 else .9); done = True; break
                    if not done: s += 1.1
    # blocks behind the street frontage
    if dirs:
        dc = np.array([q[0] for q in dirs]); de = np.array([q[1:] for q in dirs])
        for step, sizes in ((5.5, ((7.6, 8.6), (6, 6.6))), (3.2, ((4.6, 5), (3.4, 3.6)))):
            for z in np.arange(-512, 512, step):
                for x in np.arange(-512, 512, step):
                    i, j = int((x + 512 + PAD) / RES), int((z + 512 + PAD) / RES)
                    if occ[j, i] or not built[min(gs - 1, j // 4), min(gs - 1, i // 4)]: continue
                    n_ = np.argmin((dc[:, 0] - x) ** 2 + (dc[:, 1] - z) ** 2)
                    if np.hypot(*(dc[n_] - [x, z])) > 45: continue
                    ex, ez = de[n_]
                    for w, D in sizes:
                        w2, D2 = w * rng.uniform(.85, 1.15), D * rng.uniform(.85, 1.15); px, pz = x - ex * w2 / 2 + ez * D2 / 2, z - ez * w2 / 2 - ex * D2 / 2; t = test(px, pz, ex, ez, w2, D2)
                        if t and t[0] > .6: put(px, pz, ex, ez, w2, D2, float(np.percentile(t[1], 75)), False); break
    return k, out, hs, float(built.mean()), float((built & cover).sum() / max(1, built.sum()))

if __name__ == "__main__":
    t0 = time.time(); ks = [int(k) for k in sys.argv[3].split(",")] if len(sys.argv) > 3 else list(range(NX * NZ))
    for f in glob.glob(str(R / "h_*.npz")):
        o = str(R / ("hm_" + Path(f).stem[2:]))
        if not Path(o + ".npy").exists(): r = np.load(f); np.save(o + ".npy", r["a"]); open(o + ".txt", "w").write(f"{float(r['E0'])} {float(r['N0'])}")
    if len(ks) < 9:  # quick check on a few chunks, in process
        init()
        for k in ks: t = time.time(); r = chunk(k); print(k, "lots", len(r[1]), "built %.2f covered %.2f" % r[3:], f"{time.time() - t:.1f}s"); np.savez(R / f"infill_{k}.npz", p=np.array(r[1]), h=np.array(r[2]))
        sys.exit()
    with Pool(6, init) as p: res = list(p.imap_unordered(chunk, sorted(ks, key=lambda k: abs(k % NX - 11) + abs(k // NX - 10)), chunksize=2)); res.sort(key=lambda r: r[0])
    P = [q for r in res for q in r[1]]; H = [h for r in res for h in r[2]]; b = np.array([r[3] for r in res]); c = np.array([r[4] for r in res]); np.savez(R / "infill.npz", p=np.array(P, np.float32), h=np.array(H, np.float32)); print("infill lots", len(P), "mean built %.3f, already covered %.3f" % (b.mean(), (b * c).sum() / b.sum()), f"{time.time() - t0:.0f}s")
    n = np.array([len(r[1]) for r in res]).reshape(NZ, NX); print(n)

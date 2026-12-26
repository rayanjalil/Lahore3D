"""New faces and hairstyles for the young men and women, as an extra pack beside people.bin.
usage: style.py <raw> <out dir> <public/assets/people>   writes <out>/m.npz and f.npz ; lod.mjs turns them into style.bin (see style.sh)"""
import sys
from pathlib import Path
A = Path(sys.argv[3]); sys.argv = sys.argv[:3]
from build import *
import textures as TX
TX.OUT = A
from PIL import Image, ImageDraw
NEW = ["hair_c", "hair_d", "hair_e", "hair_f", "skin_m4", "skin_m5", "skin_f3", "skin_f4"]; LI.update({n: len(LAYERS) + i for i, n in enumerate(NEW)})
# name -> (folder, layer, quarter, bodies)
READY = dict(quiff=("elvs_maxwell_hair", "hair_c", 0, "m"), slick=("elvs_grump_hair", "hair_c", 1, "m"), waves=("culturalibre_hair_02", "hair_c", 2, "m"), afro=("elvs_micky_afro", "hair_c", 3, "f"),
    bun=("rehmanpolanski_hair_bun_brown", "hair_d", 0, "mf"), wolf=("cortu_shaggy_green_hair", "hair_d", 1, "mf"), layers=("elvs_hazel_hair", "hair_d", 2, "f"),
    cloud=("cortu_strawberry_cloud_hair", "hair_e", 0, "f"), fringe=("culturalibre_hair_18", "hair_e", 1, "f"), lob=("elvs_short_daisy_hair", "hair_e", 2, "f"), bob=("toigo_blunt_bob_with_bangs", "hair_e", 3, "f"),
    blowout=("elvs_ashley_may_hair", "hair_f", 0, "f"), swoop=("culturalibre_hair_17", "hair_f", 1, "f"), shag=("elvs_inverted_curly_bob", "hair_f", 2, "f"))
FACES = dict(m=dict(
    d=("skin_m4", "eyebrow012", {"head-diamond": .4, "l-cheek-bones-incr": .7, "r-cheek-bones-incr": .7, "nose-hump-decr": .3, "chin-prominent-incr": .5, "head-fat-decr": .5, "l-cheek-volume-decr": .5, "r-cheek-volume-decr": .5}),
    e=("skin_m4", "eyebrow001", {"head-oval": .7, "nose-volume-decr": .4, "mouth-lowerlip-volume-incr": .4, "l-eye-scale-incr": .3, "r-eye-scale-incr": .3, "chin-jaw-drop-decr": .3}),
    f=("skin_m5", "eyebrow001", {"head-square": .7, "chin-width-incr": .5, "chin-prominent-incr": .5, "nose-hump-incr": .4, "eyebrows-trans-down": .4}),
    g=("skin_m5", "eyebrow012", {"head-rectangular": .6, "nose-scale-vert-incr": .4, "nose-width1-decr": .4, "l-cheek-bones-incr": .5, "r-cheek-bones-incr": .5, "l-eye-corner2-up": .5, "r-eye-corner2-up": .5}),
    h=("skin_m4", "eyebrow008", {"head-round": .6, "nose-point-up": .3, "nose-scale-vert-decr": .3, "l-cheek-volume-incr": .3, "r-cheek-volume-incr": .3, "l-eye-scale-incr": .4, "r-eye-scale-incr": .4, "mouth-angles-up": .4})), f=dict(
    d=("skin_f3", "eyebrow010", {"head-diamond": .5, "l-cheek-bones-incr": .7, "r-cheek-bones-incr": .7, "l-eye-corner2-up": .6, "r-eye-corner2-up": .6, "mouth-lowerlip-volume-incr": .5, "mouth-upperlip-volume-incr": .4, "nose-volume-decr": .4}),
    e=("skin_f4", "eyebrow002", {"head-oval": .8, "l-eye-scale-incr": .5, "r-eye-scale-incr": .5, "nose-scale-vert-decr": .3, "mouth-lowerlip-volume-incr": .3}),
    f=("skin_f3", "eyebrow012", {"head-invertedtriangular": .5, "l-eye-scale-incr": .4, "r-eye-scale-incr": .4, "nose-point-up": .3, "chin-width-decr": .4, "mouth-angles-up": .3}),
    g=("skin_f4", "eyebrow010", {"head-round": .7, "l-cheek-volume-incr": .3, "r-cheek-volume-incr": .3, "nose-width1-incr": .2, "mouth-angles-up": .5, "l-eye-scale-incr": .3, "r-eye-scale-incr": .3}),
    h=("skin_f3", "eyebrow001", {"head-square": .4, "nose-hump-incr": .3, "chin-prominent-incr": .3, "l-cheek-bones-incr": .5, "r-cheek-bones-incr": .5, "mouth-upperlip-volume-incr": .5, "l-eye-corner2-up": .4, "r-eye-corner2-up": .4})))

def locks():
    """four locks of hair side by side, root at the top, thinning out to the tips"""
    r = np.random.default_rng(5); S = 2; im = Image.new("RGBA", (512 * S, 512 * S), (120, 120, 120, 0)); d = ImageDraw.Draw(im)
    for c in range(4):
        for k in range(150):
            u = r.uniform(-1, 1); end = 512 * (1 - .42 * abs(u) ** 1.5 - r.uniform(0, .22)); g = int(np.clip(135 + r.normal(0, 38), 45, 235)); sw = r.normal(0, 9); pts = [((c * 128 + 64 + u * 54 * (1 - .55 * (t / 512) ** 2 * (t / end)) + sw * np.sin(t / 512 * 3)) * S, t * S) for t in np.linspace(0, end, 14)]; d.line(pts, fill=(g, g, g, 255), width=int(r.integers(3, 8)))
    return im.resize((512, 512), Image.LANCZOS)

def pad(P, r=6):
    """carry the edge of each patch outwards, so the hair is painted across the seam at the back of the head"""
    from scipy.ndimage import distance_transform_edt
    d, i = distance_transform_edt(~np.isfinite(P[..., 0]), return_indices=True); return np.where((d <= r)[..., None], P[i[0], i[1]], np.nan)

def sheets():
    H = TX.X / "hair"; tex = lambda n: (H / n) / next(l.split(None, 1)[1].strip() for l in open(next((H / n).glob("*.mhmat")), errors="replace") if l.startswith("diffuseTexture"))
    for L in ("hair_c", "hair_d", "hair_e", "hair_f"):
        O = Image.new("RGBA", (1024, 1024), (128, 128, 128, 0))
        for n, l, q, _ in READY.values():
            if l != L: continue
            i = Image.open(tex(n)).convert("RGBA"); a = np.asarray(i.resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255; y = TX.lin(a[..., :3]) @ np.array([.34, .5, .16]); o = a[..., 3] > .5; lo, m = np.percentile(y[o], [4, 60]); y = np.clip((y - lo * .6) / max(m - lo * .6, 1e-4) * .30, 0, 1) ** .85; y = np.where(o, y, np.median(y[o])); y = np.clip(TX.srgb(np.clip(y, 0, 1)), .16, .92); print(n, i.size, "alpha", round(float(o.mean()), 2)); O.paste(Image.fromarray((np.dstack([y, y, y, a[..., 3]]) * 255).astype(np.uint8)), (q % 2 * 512, q // 2 * 512))
        if L == "hair_f": O.paste(locks(), (512, 512))
        O.save(A / f"{L}.webp", quality=88, method=6, exact=True); print(L, (A / f"{L}.webp").stat().st_size >> 10, "KB")
    Hu = Human(R / "mh"); P = pad(TX.posmap(Hu, Hu.base)); BK = (24, 19, 17); S = TX.X / "skins"; pick = lambda d: next(p for p in sorted((S / d).glob("*.png")) if "diffuse" in p.name)
    TX.skin(Hu, P, pick("young_caucasian_male"), (188, 138, 104), .9, .05, .0, BK, .96, 0, "skin_m4", 101, "eyebrow012"); TX.skin(Hu, P, pick("young_caucasian_male2"), (180, 128, 94), .9, .42, .55, BK, .96, .02, "skin_m5", 117, "eyebrow001")
    TX.skin(Hu, P, pick("young_caucasian_female"), (200, 150, 118), .95, 0, 0, BK, .96, 0, "skin_f3", 131, "eyebrow010", 1.0, 1.0); TX.skin(Hu, P, pick("young_caucasian_female2"), (190, 138, 106), .9, 0, 0, BK, .96, 0, "skin_f4", 143, "eyebrow002", .55, .6)

class Scalp:
    """places locks of hair on a head: each one follows a direction, bends down with its weight and lies on the skull"""
    def __init__(s, b, F, seed):
        o = b.H.obj; T, _ = tris([o.f[i] for i in range(13378)], [o.ft[i] for i in range(13378)]); P = F[:13380]; B = b.H.base[:13380]; s.N = vnormals(P, T); s.P, s.B, s.k, s.r = P, B, b.k, np.random.default_rng(seed); y, z = B[:, 1], B[:, 2]; hl = np.interp(z, [-1.2, -.35, .05, .32, .62, .78, 1.0, 1.2, 1.7], [6.35, 6.62, 6.85, 7.38, 7.34, 7.62, 7.86, 8.02, 8.08]); s.on = (y > hl + .02) & (b.H.W[:13380, BI["head"]] > .5); s.T = T[s.on[T].all(1)]; hd = b.H.W[:13380, BI["head"]] + b.H.W[:13380, BI["neck"]] > .5; s.tr = cKDTree(P[hd]); s.hP, s.hN = P[hd], s.N[hd]; s.G, s.U, s.F, s.NN = [], [], [], []; s.c = P[s.on].mean(0)
    def spots(s, n, ok):
        a = np.linalg.norm(np.cross(s.P[s.T[:, 1]] - s.P[s.T[:, 0]], s.P[s.T[:, 2]] - s.P[s.T[:, 0]]), axis=1); out = []
        for i in s.r.choice(len(s.T), n * 6, p=a / a.sum()):
            w = s.r.dirichlet([1, 1, 1]); q = w @ s.B[s.T[i]]
            if ok(*q): out.append((w @ s.P[s.T[i]], w @ s.N[s.T[i]], q))
            if len(out) >= n: break
        return out
    def lock(s, p, n, flow, length, width, lift=.1, weight=.5, curl=0., turns=1.6, seg=6, off=.05, high=.3):
        """flow(q) -> direction wanted at a point"""
        k = s.k; r = s.r; q = p - n * .03 * k; d = n * lift + flow(p) * (1 - lift); d /= np.linalg.norm(d) + 1e-9; st = length * k / seg; L = [q.copy()]; ph = r.uniform(0, 6.28)
        for i in range(seg):
            t = (i + 1) / seg; g = flow(q) * (1 - weight * t) + np.array([0, -1., 0]) * weight * t; _, j = s.tr.query(q); g = g - s.hN[j] * (g @ s.hN[j]) * .85; d = d * .45 + g * .55; d /= np.linalg.norm(d) + 1e-9; q = q + d * st; _, j = s.tr.query(q); h = ((q - s.hP[j]) @ s.hN[j]); m = (off + lift * .55 * np.sin(np.pi * min(1, t * .9))) * k
            if h < m: q = q + s.hN[j] * (m - h)
            top = max(high * (1 - .55 * t), off + .03) * k
            if h > top: q = q - s.hN[j] * (h - top) * .8
            L.append(q.copy())
        L = np.array(L); T = np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; _, j = s.tr.query(L); N = s.hN[j]; S = np.cross(T, N); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9; N = np.cross(S, T)
        if curl: a = ph + np.linspace(0, turns * 6.28, seg + 1); e = np.linspace(.25, 1, seg + 1)[:, None] * curl * k; L = L + (np.cos(a)[:, None] * S + (np.sin(a)[:, None] * .8 + .8) * N) * e; T = np.gradient(L, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; S = np.cross(T, N); S /= np.linalg.norm(S, axis=1, keepdims=True) + 1e-9
        tw = r.normal(0, .35); S = S * np.cos(tw) + N * np.sin(tw); w = width * k * np.linspace(1, .72, seg + 1)[:, None] / 2; o = len(s.G); c = r.integers(0, 4); u0, u1 = 512 + c * 128 + 4, 512 + c * 128 + 124
        for i in range(seg + 1): v = (512 + 6 + i / seg * 500) / 1024; s.G += [L[i] - S[i] * w[i], L[i] + S[i] * w[i]]; s.U += [(u0 / 1024, v), (u1 / 1024, v)]; m = L[i] - s.c; m /= np.linalg.norm(m); m = m * .55 + N[i] * .45; s.NN += [m / np.linalg.norm(m)] * 2
        for i in range(seg): a = o + i * 2; s.F += [(a, a + 1, a + 2), (a + 1, a + 3, a + 2)]
    def part(s): W = np.zeros((len(s.G), 31)); W[:, BI["head"]] = 1; return Part(np.array(s.G), np.array(s.F), np.array(s.U), W, "hair_f", HAIR, np.array(s.NN))

def made(b, F):
    k = b.k; r = np.random.default_rng(3); unit = lambda *v: np.array(v, float) / np.linalg.norm(v)
    # B coordinates: y 7.4 temples, 8.1 forehead hairline, 8.7 crown; z 1.2 front, -.9 back
    top = lambda x, y, z: y > np.interp(z, [-.9, -.4, .4, 1.2], [8.05, 7.98, 7.96, 7.95])
    fwd = lambda q: unit(0, -.05, 1)
    s = Scalp(b, F, 11)  # fluffy curls over a fade
    for p, n, q in s.spots(520, top): a = r.normal(0, .7); s.lock(p, n, lambda _q, a=a, z=q[2]: unit(np.sin(a) * .8, .15, .35 + .5 * (z > .2)), r.uniform(.42, .62) + .14 * (q[2] > .7), r.uniform(.17, .25), lift=.62, weight=.45, curl=.085, turns=r.uniform(1.3, 2.2), seg=7, off=.09, high=.42)
    b.add("hair_curls", s.part())
    s = Scalp(b, F, 12)  # a middle parting, falling to both sides
    for p, n, q in s.spots(430, lambda x, y, z: y > np.interp(z, [-.9, -.3, .4, 1.2], [7.35, 7.55, 7.75, 7.95])):
        sg = np.sign(p[0]) if abs(p[0]) > .01 else 1; fr = ss(.1, .9, q[2]); s.lock(p, n, lambda _q, sg=sg, fr=fr: unit(sg * (.9 + .2 * fr), .10, .55 * fr - .55 * (1 - fr)), .62 + .55 * fr + r.uniform(0, .2), r.uniform(.22, .32), lift=.30 + .16 * fr, weight=.78, curl=.02, turns=.6, seg=8, off=.07, high=.34)
    b.add("hair_curtains", s.part())
    s = Scalp(b, F, 13)  # textured crop, brushed forward
    for p, n, q in s.spots(520, top): a = r.normal(0, .38); s.lock(p, n, lambda _q, a=a: unit(np.sin(a), -.05, np.cos(a)), r.uniform(.30, .46) + .10 * (q[2] > .8), r.uniform(.15, .23), lift=.36, weight=.35, curl=.012, turns=.7, seg=5, off=.05, high=.2)
    b.add("hair_crop", s.part())
    s = Scalp(b, F, 14)  # short on top, long at the neck
    for p, n, q in s.spots(400, top): a = r.normal(0, .5); s.lock(p, n, lambda _q, a=a: unit(np.sin(a), .05, np.cos(a) * .8), r.uniform(.34, .52), r.uniform(.17, .25), lift=.42, weight=.4, curl=.03, turns=.9, seg=5, off=.06, high=.24)
    for p, n, q in s.spots(260, lambda x, y, z: z < .02 and y < 8.2): s.lock(p, n, lambda _q, x=p[0]: unit(x * .25, -1, -.32), r.uniform(.85, 1.25), r.uniform(.24, .34), lift=.16, weight=.75, curl=.035, turns=1.1, seg=8, off=.06, high=.2)
    b.add("hair_mullet", s.part())

def style(name):
    H = Human(R / "mh"); sex, age, race, wt, mus, sc = SPEC[name]; V = H.shape(sex, age, race, wt, mus, {}, sc); b = Body(H, name, V, np.random.default_rng(1)); face = lambda e: H.shape(sex, age, race, wt, mus, e, sc)
    for e, (skin, brow, m) in FACES[name].items(): b.skin("head_" + e, skin, mask(b, ["head"]), face(m), True, brow, 0.)
    F0 = face(FACE["a" if name == "m" else "w"])
    for k, (d, l, q, who) in READY.items():
        if name in who: b.garment("hair_" + k, "hair/" + d, l, BOX(q), HAIR, F0)
    if name == "m": made(b, F0)
    out = dict(J=b.J * .1, foot=np.array([V[:13380, 1].min() * .1]))
    for k, p in b.parts.items():
        o = np.argsort(-p.W, 1)[:, :4]; w = np.take_along_axis(p.W, o, 1); w /= w.sum(1, keepdims=True)
        for q, a in dict(P=p.P * .1, N=p.N, UV=p.UV, T=p.T, B=o, W=w, L=p.L, S=p.S).items(): out[f"{k}/{q}"] = a.astype(np.float32) if a.dtype.kind == "f" else a.astype(np.int32)
    np.savez(OUT / f"{name}.npz", **out); print(name, {k: len(p.T) for k, p in b.parts.items()}, flush=True)

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    if "--mesh" not in sys.orig_argv: sheets()
    for n in ("m", "f"): style(n)

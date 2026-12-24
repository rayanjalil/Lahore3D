"""Bodies, faces and a Lahori wardrobe as mix-and-match parts, all on one 31-bone skeleton.
usage: build.py <raw> <out dir> [body ...]   writes <out>/<body>.npz ; lod.mjs turns them into public/assets/people/people.bin"""
import sys
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull, cKDTree
from mh import *
R, OUT = Path(sys.argv[1]), Path(sys.argv[2])
import textures as TX
LAYERS = ["skin_m1", "skin_m2", "skin_m3", "skin_mo", "skin_f1", "skin_f2", "skin_fo", "hair_a", "hair_b", "cloth_a", "cloth_b", "cloth_c", "fab_plain", "fab_buti", "fab_floral", "fab_ajrak", "trims"]; LI = {n: i for i, n in enumerate(LAYERS)}
# dye slots: what the game multiplies the texture with
NONE, TOP, BOTTOM, EXTRA, SKIN, HAIR, PTOP, PEXTRA, EYE = range(9)
ss = lambda a, b, x: np.clip((np.asarray(x, float) - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))

def vnormals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P); [np.add.at(N, T[:, i], n) for i in range(3)]
    key = np.round(P * 200).astype(int); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); A = np.zeros((inv.max() + 1, 3)); np.add.at(A, inv, N); N = A[inv]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

class Part:
    def __init__(s, P, T, UV, W, layer, slot, N=None):
        s.P, s.T, s.UV, s.W = np.asarray(P, float), np.asarray(T, int), np.asarray(UV, float), np.asarray(W, float); n = len(s.P); s.L = np.full(n, LI[layer] if isinstance(layer, str) else layer) if np.isscalar(layer) or isinstance(layer, str) else np.asarray(layer); s.S = np.full(n, slot) if np.isscalar(slot) else np.asarray(slot); s.N = N if N is not None else vnormals(s.P, s.T)
    @staticmethod
    def join(L):
        o = 0; Ts = []
        for p in L: Ts.append(p.T + o); o += len(p.P)
        c = lambda k: np.concatenate([getattr(p, k) for p in L]); return Part(c("P"), np.concatenate(Ts), c("UV"), c("W"), c("L"), c("S"), c("N"))
    def used(s):
        u = np.unique(s.T); m = np.full(len(s.P), -1); m[u] = np.arange(len(u)); q = Part(s.P[u], m[s.T], s.UV[u], s.W[u], s.L[u], s.S[u], s.N[u]); return q

def corner(P, W, T, TT, vt, mapuv, layer, slot):
    """split vertices where their texture coordinates differ"""
    k = T.ravel() * 100000 + TT.ravel(); u, inv = np.unique(k, return_inverse=True); vi, ti = u // 100000, u % 100000; return Part(P[vi], inv.reshape(-1, 3), mapuv(vt[ti]), W[vi], layer, slot)

def clip(P, W, T, f):
    """cut a triangle mesh along f = 0 and keep f <= 0"""
    P, W, f, out, E = list(P), list(W), list(f), [], {}
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in E: t = f[a] / (f[a] - f[b]); P.append(P[a] + (P[b] - P[a]) * t); W.append(W[a] + (W[b] - W[a]) * t); f.append(0.); E[k] = len(P) - 1
        return E[k]
    for t in T:
        i = [q for q in range(3) if f[t[q]] <= 1e-9]
        if len(i) == 3: out.append(t)
        elif len(i) == 2: o = 3 - sum(i); a, b, c = t[(o + 1) % 3], t[(o + 2) % 3], t[o]; ab, bc = cut(b, c), cut(a, c); out += [(a, b, ab), (a, ab, bc)]
        elif len(i) == 1: a, b, c = t[i[0]], t[(i[0] + 1) % 3], t[(i[0] + 2) % 3]; out.append((a, cut(a, b), cut(a, c)))
    P, W, T = np.array(P), np.array(W), np.array(out, int); u = np.unique(T); m = np.full(len(P), -1); m[u] = np.arange(len(u)); return P[u], W[u], m[T]

def loops(T):
    e = {}
    for a, b, c in T:
        for x, y in ((a, b), (b, c), (c, a)): e[(x, y)] = 1
    nx = {y: x for (x, y) in e if (y, x) not in e}; out = []  # walks against the face winding
    while nx:
        s = next(iter(nx)); l = [s]; c = nx.pop(s)
        while c != s and c in nx: l.append(c); c = nx.pop(c)
        out.append(np.array(l))
    return sorted(out, key=lambda l: -len(l))

def smooth(P, T, it, lam, mask=None):
    n = len(P); I = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); I = np.concatenate([I, I[:, ::-1]]); d = np.bincount(I[:, 0], minlength=n)[:, None]
    for _ in range(it): A = np.zeros_like(P); np.add.at(A, I[:, 0], P[I[:, 1]]); Q = A / np.maximum(d, 1); P = P + (Q - P) * (lam if mask is None else lam * mask[:, None])
    return P

class Body:
    def __init__(s, H, name, V, rng):
        s.H, s.name, s.V, s.rng = H, name, V, rng; s.J, s.ends = H.joints(V); s.J[0] = (s.J[BI["thighL"]] + s.J[BI["thighR"]]) / 2; s.parts = {}; s.under = None; o = H.obj; ix = [i for i, g in enumerate(o.g) if g == "helper-tights"]; T, _ = tris([o.f[i] for i in ix], [o.ft[i] for i in ix]); u = np.unique(T); m = np.full(len(V), -1); m[u] = np.arange(len(u)); s.tP, s.tW, s.tT = V[u].copy(), H.W[u].copy(), m[T]; s.tN = vnormals(s.tP, s.tT)
        arm = [BI[b + a] for a in "LR" for b in ("arm", "fore", "hand", "fing1", "fing2", "thumb1", "thumb2")]; s.tarm = s.tW[:, arm].sum(1); s.k = (V[:13380, 1].max() - V[:13380, 1].min()) / 16.7  # scale against an adult
        s.yk = lambda y: s.J[0][1] + (y - 1.1) * s.k  # heights below are written for an adult body
        s.ncz = float(s.J[BI["neck"]][2] * .5 + s.J[BI["spine3"]][2] * .0) + .10 * s.k; s.cz = float(s.tP[(s.tarm < .1) & (abs(s.tP[:, 1] - s.yk(3)) < .5 * s.k), 2].mean())
    def add(s, name, p): s.parts[name] = p.used()
    # ------------------------------------------------------------ skin
    def skin(s, name, layer, keep, extra=None, eyes=False, brow="eyebrow001", beard=0.):
        o, V = s.H.obj, (s.V if extra is None else extra); T, TT, KU = [], [], {}; P = V[:13380].copy(); D = s.H.W
        if beard:  # a real beard has volume: push the jaw out before texturing it
            B = s.H.base[:13380]; x, y, z = abs(B[:, 0]), B[:, 1], B[:, 2]; top = np.interp(z, [.3, .55, .8, 1.1, 1.35, 1.6], [7.0, 7.02, 6.86, 6.66, 6.58, 6.56]); m = ss(0, .2, top - y) * ss(6.0, 6.35, y) * ss(.45, .8, z) * (1 - ss(.0, .16, .30 - np.hypot(x / 1.05, (y - 6.62) * 2.6)) * (z > 1.2)); n = vnormals(P, tris([o.f[i] for i in range(13378)], [o.ft[i] for i in range(13378)])[0]); P += n * (m * .13 * beard * s.k)[:, None]; P[:, 1] -= m * ss(6.75, 6.2, y) * .30 * beard * s.k; P[:, 2] += m * ss(6.75, 6.2, y) * .05 * beard * s.k
        uvs, vi, seen = [], [], {}
        for f, t, g in zip(o.f, o.ft, o.g):
            if g != "body" or not all(keep[i] for i in f): continue
            k, uv = TX.uvmap(o.vt[t])
            if k is None: k, uv = "patch", np.stack([.56 + .1 * (P[f][:, 0] % 1) / 1, .52 + .06 * (P[f][:, 1] % 1)], 1)
            c = []
            for a, q in zip(f, uv):
                key = (a, round(q[0] * 8192), round(q[1] * 8192))
                if key not in seen: seen[key] = len(vi); vi.append(a); uvs.append(q)
                c.append(seen[key])
            T += [(c[0], c[j], c[j + 1]) for j in range(1, len(c) - 1)]
        if not T: return
        T = np.array(T); fT, _ = tris([o.f[i] for i in range(13378)], [o.ft[i] for i in range(13378)]); N = vnormals(P, fT); L = [Part(P[vi], T, uvs, D[vi], layer, SKIN, N[vi])]
        if eyes:
            for d, box, slot in ((R / "mhpack/x/eyes/low-poly", "eye", EYE), (R / f"mhpack/x/eyebrows/{brow}", "brow", NONE), (R / "mhpack/x/eyelashes/eyelashes01", "lash", NONE)):
                g = Garment(d); a, b = tris(g.obj.f, g.obj.ft); bx = TX.EXTRA[box]; W = np.zeros((len(g.i), len(BONES))); W[:, BI["head"]] = 1; Q = g.fit(V); Q += (vnormals(Q, a) * .012 if box == "brow" else 0); Q[:, 1] += (.075 if s.name[0] == "f" or s.name == "girl" else .03) * np.clip(1 - np.abs(Q[:, 0]) / (.62 * s.k), 0, 1) if box == "brow" else 0; L.append(corner(Q, W, a, b, np.clip(g.obj.vt, 0, 1), lambda uv, bx=bx: np.stack([(bx[0] + uv[:, 0] * bx[2]) / 1024, (bx[1] + (1 - uv[:, 1]) * bx[3]) / 1024], 1), layer, slot))
        s.add(name, Part.join(L))
    # ------------------------------------------------------------ ready-made garments
    def garment(s, name, d, layer, box, slot, V=None, push=0., wfix=None, only=None):
        g = Garment(R / "mhpack/x" / d); a, b = tris(g.obj.f, g.obj.ft); P = g.fit(s.V if V is None else V); W = g.weights(s.H.W)
        if push: P = P + vnormals(P, a) * push
        if wfix is not None: W = np.zeros_like(W); W[:, BI[wfix]] = 1
        s.add(name, corner(P, W, a, b, g.obj.vt, lambda uv: np.stack([(box[0] + (uv[:, 0] % 1.00001) * box[2]) / 1024, (box[1] + (1 - uv[:, 1] % 1.00001) * box[3]) / 1024], 1), layer, slot)); return P, a
    # ------------------------------------------------------------ draped cloth
    def profile(s, ease, hem, taper, flare, waist=0., legs=.22):
        """how far the cloth hangs from the body axis, for every direction and height"""
        nt, dy = 72, .1 * s.k; ys = np.arange(s.yk(6.2), hem - dy, -dy); th = np.arange(nt) / nt * 2 * np.pi; D = np.stack([np.sin(th), np.cos(th)], 1); sel = s.tarm < .25; T = s.tT[sel[s.tT].all(1)]; r = np.random.default_rng(1); b = r.dirichlet([1, 1, 1], (len(T), 10)); pts = np.einsum("tki,tij->tkj", b, s.tP[T]).reshape(-1, 3); pts = np.concatenate([pts, s.under[s.under[:, 1] < s.yk(1.9)]]) if s.under is not None else pts; R_ = np.zeros((len(ys), nt)); prev = np.zeros(nt)
        for i, y in enumerate(ys):
            q = pts[abs(pts[:, 1] - y) < dy * .9][:, [0, 2]] - [0, s.cz]
            if len(q) > 8:
                h = q[ConvexHull(q).vertices]; e = np.roll(h, -1, 0) - h; n = np.stack([e[:, 1], -e[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; c = (n * h).sum(1); dn = D @ n.T; rr = np.where(dn > 1e-3, c / np.maximum(dn, 1e-3), 1e9).min(1)
            else: rr = prev * .98 if i else np.full(nt, .6)
            yy = (y - s.J[0][1]) / s.k + 1.1; rr = rr + ease * s.k + (legs * s.k if yy < 1 else 0); w = waist * np.exp(-((yy - 2.6) / 1.0) ** 2); hang = prev - (taper + w) * dy + (flare * dy if yy < 1.2 else 0); cur = np.maximum(rr, hang); R_[i] = cur; prev = cur
        k = np.array([.25, .5, .25]); [R_.__setitem__(slice(None), k[0] * np.roll(R_, 1, 1) + k[1] * R_ + k[2] * np.roll(R_, -1, 1)) for _ in range(3)]; s.ys, s.nt = ys, nt; return R_
    def rad(s, Rt, th, y): a = (th / (2 * np.pi) * s.nt) % s.nt; i = a.astype(int) % s.nt; f = a - np.floor(a); t = np.clip(np.interp(-y, -s.ys, np.arange(len(s.ys))), 0, len(s.ys) - 1.001); j = t.astype(int); g = t - j; A = Rt[j, i] * (1 - f) + Rt[j, (i + 1) % s.nt] * f; B = Rt[j + 1, i] * (1 - f) + Rt[j + 1, (i + 1) % s.nt] * f; return A * (1 - g) + B * g
    def tunic(s, name, hem, ease=.16, taper=.05, flare=.02, waist=0., sleeve=1., arm=.24, slit=True, collar=True, neck=(.74, .74, .70), layer="fab_plain", slot=TOP, folds=1., trim=None, vee=None, rows=12, torso_only=False, push=0., wrap=0.):
        """kameez, kurta, waistcoat, abaya: shoulders and sleeves follow the body, everything below the chest hangs"""
        k, yk = s.k, s.yk; Rt = s.profile(ease, yk(hem) - .3 * k, taper, flare, waist); P, W, T = s.tP.copy(), s.tW.copy(), s.tT; cut = yk(.55 if hem < .3 else hem); f = np.maximum(cut - P[:, 1], np.where(s.tarm > .5, -9, -9)); f = np.where(s.tarm > .35, -9, f)
        # neckline: an oval hole round the neck, pushed forward for lower fronts; waistcoats add a V
        rx, rzf, rzb = neck; zc = s.ncz; hole = lambda P: np.sqrt((P[:, 0] / (rx * k)) ** 2 + (np.where(P[:, 2] > zc, (P[:, 2] - zc) / (rzf * k), (P[:, 2] - zc) / (rzb * k))) ** 2); yb = (P[:, 1] - s.J[0][1]) / k + 1.1; f = np.maximum(f, np.where(yb > 3.2, (1 - hole(P)) * rx * k, -9))
        if vee: f = np.maximum(f, np.where(P[:, 2] > s.cz, (yb - (vee[0] + np.abs(P[:, 0]) / k * vee[1])) * k * .6, -9))
        if torso_only: f = np.maximum(f, (s.tarm - .42) * 1.2 * k)
        elif sleeve < 1: a = np.zeros(len(P)); [a.__setitem__(m, np.where(m, ((P - s.J[BI["fore" + q]]) @ (s.J[BI["hand" + q]] - s.J[BI["fore" + q]])) / np.sum((s.J[BI["hand" + q]] - s.J[BI["fore" + q]]) ** 2), 0)[m]) for q in "LR" for m in [(s.tarm > .5) & (P[:, 0] * (1 if q == "L" else -1) > 0)]]; f = np.maximum(f, np.where(s.tarm > .5, (a - (sleeve - .5) * 2) * 2.4 * k, -9))
        Nn = s.tN; WA = s.tarm.copy(); ext = np.column_stack([W, WA, Nn]); P, E, T = clip(P, ext, T, f); W, wa, Nn = E[:, :31], E[:, 31], E[:, 32:]; Nn = Nn / np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9); W = W / W.sum(1, keepdims=True); Q = P.copy()
        # sleeves: loose tube round the arm
        for q in "LR":
            sg = 1 if q == "L" else -1
            for a, b, e0, e1 in (("arm", "fore", arm * .75, arm), ("fore", "hand", arm, arm * .62)):
                A, B = s.J[BI[a + q]], s.J[BI[b + q]]; d = B - A; L = np.linalg.norm(d); d /= L; t = (P - A) @ d / L; m = (P[:, 0] * sg > 0) & (wa > .3) & (t > (-.4 if a == "arm" else 0)) & (t <= (1 if a == "arm" else 9)); ra = P - A - (t * L)[:, None] * d; rl = np.linalg.norm(ra, axis=1, keepdims=True); dirn = ra / np.maximum(rl, 1e-6); e = np.interp(t, [0, 1], [e0, e1]) * k * ss(.3, .75, wa); down = np.clip(-dirn[:, 1], 0, 1); wr = .05 * np.sin(t * 17 + dirn[:, 2] * 2.2) * ss(.1, .5, t) * (1 if a == "fore" else .6); Q[m] = (P + dirn * (e * (1 + .9 * down) + wr * k * folds)[:, None])[m]
        # torso: near the shoulders follow the body, below the chest hang from it
        dx, dz = P[:, 0], P[:, 2] - s.cz; th = np.arctan2(dx, dz); yb = (P[:, 1] - s.J[0][1]) / k + 1.1; r = s.rad(Rt, th, P[:, 1]); H_ = np.column_stack([np.sin(th) * r, P[:, 1], np.cos(th) * r + s.cz]); S_ = P + Nn * ease * k * .8; a = ss(5.2, 4.1, yb)[:, None]; torso = S_ * (1 - a) + H_ * a; b = ss(.12, .6, wa)[:, None]; Q = torso * (1 - b) + Q * b
        nk = (1 - ss(1.0, 1.5, hole(P))) * (yb > 3.2)  # keep the neckline crisp
        lp = loops(T); bd = np.zeros(len(Q), bool); [bd.__setitem__(l, True) for l in lp]; mk = np.where(bd, 0., 1.) * (1 - .6 * nk); Q = smooth(Q, T, 7, .5, mk); d = ((Q - P) * Nn).sum(1); mn = (.05 + .05 * (1 - nk)) * k + push; Q = Q + Nn * np.maximum(mn - d, 0)[:, None]
        reg = np.where(wa[T].mean(1) > .5, np.where(P[T][:, :, 0].mean(1) > 0, 1, 2), 0); uvs = [np.column_stack([th * 1.45 * k * .1, -Q[:, 1] * .1])]
        for q in "LR": A, B = s.J[BI["arm" + q]], s.J[BI["hand" + q]]; d = (B - A) / np.linalg.norm(B - A); t = (P - A) @ d; u = np.cross(d, [0, 0, 1.]); u /= np.linalg.norm(u); v = np.cross(d, u); ang = np.arctan2((P - A - t[:, None] * d) @ u, (P - A - t[:, None] * d) @ v); uvs.append(np.column_stack([np.abs(ang) * .06 * k, .3 + t * .1]))
        thT = th[T]; wrapT = (reg == 0) & (np.ptp(thT, axis=1) > np.pi); ky = {}; vs = []; T2 = np.zeros_like(T); uv = []
        for i, t in enumerate(T):  # one vertex per body region, and one more where the pattern meets itself at the back
            for j, v in enumerate(t):
                e = (v, reg[i], bool(wrapT[i] and th[v] < 0))
                if e not in ky: ky[e] = len(vs); vs.append(v); c = uvs[reg[i]][v].copy(); c[0] += 2 * np.pi * 1.45 * k * .1 if e[2] else 0; uv.append(c)
                T2[i, j] = ky[e]
        Nq = vnormals(Q, T); vs = np.array(vs); base = Part(Q[vs], T2, np.array(uv), W[vs], layer, slot, Nq[vs]); L = [base]; first = {v: i for i, v in reversed(list(enumerate(vs)))}
        # the skirt of the kameez, from the waist loop down to the hem
        hip = [l for l in lp if abs(P[l, 1] - cut).max() < .02 and len(l) > 14]
        if hip and hem < cut - .1 * k or hip and hem < .3:
            l = hip[0]; th = np.arctan2(Q[l, 0], Q[l, 2] - s.cz); o = np.argsort(th); l, th = l[o], th[o]; keep = np.concatenate([[True], np.diff(th) > .035]); l, th = l[keep], th[keep]; n = len(l); y0, y1 = Q[l, 1].mean(), yk(hem); t = np.linspace(0, 1, rows + 1); rn = s.rng; ph = rn.uniform(0, 6.28, 6); fr = [5, 7, 8, 11, 13, 17]; am = np.array([1, .9, .8, .5, .35, .25]); fd = sum(a * np.sin(g * th + p + .6 * np.sin(2 * th + p)) for a, g, p in zip(am, fr, ph)) / 2.2
            side = np.minimum(abs(th - np.pi / 2), abs(th + np.pi / 2)); rows_P, rows_W = [], []; r0 = np.hypot(Q[l, 0], Q[l, 2] - s.cz)
            for i, u in enumerate(t):
                y = y0 + (y1 - y0) * u; r = s.rad(Rt, th, np.full(n, y)); r = r0 * (1 - ss(0, .3, u)) + r * ss(0, .3, u); r = r * (1 + .085 * folds * ss(0, .75, u) * fd) + wrap * u; px, pz = np.sin(th) * r, np.cos(th) * r + s.cz
                if slit: open_ = ss(.16, .5, u) * np.exp(-(side / .16) ** 2); px = px * (1 - .05 * open_)
                w = W[l].copy(); g = ss(0, .42, u); lat = ss(-.42, .42, px / (1.35 * k)); X = np.zeros_like(w); front = ss(-.3, .5, np.cos(th)); q = (.76 + .21 * front) * g; low = ss(-2.2, -4.6, (y - s.J[0][1]) / k + 1.1) * .55 if hem < -4.4 else 0; X[:, BI["thighL"]] = q * lat * (1 - low); X[:, BI["thighR"]] = q * (1 - lat) * (1 - low); X[:, BI["calfL"]] = q * lat * low; X[:, BI["calfR"]] = q * (1 - lat) * low; X[:, 0] = 1 - q; w = w * (1 - g)[..., None] if np.ndim(g) else w * (1 - g); w = w + X * ss(0, .25, u); w = w / w.sum(1, keepdims=True); rows_P.append(np.column_stack([px, np.full(n, y) + .05 * k * np.sin(th * 3 + 1) * u, pz])); rows_W.append(w)
            # columns are doubled at both sides so the slits can open
            sl = [int(np.argmin(abs(th - np.pi / 2))), int(np.argmin(abs(th + np.pi / 2)))] if slit else []; col = []; [col.extend([(j, 0), (j, 1)] if j in sl else [(j, 0)]) for j in range(n)]; col.append((0, 2)); m = len(col); G = []; GW = []; GU = []
            for i in range(rows + 1):
                for c, (j, sd) in enumerate(col):
                    p = rows_P[i][j].copy(); op = ss(.22, .5, t[i]) if j in sl else 0; p[2] += (-1 if (sd == 0) == (p[0] < 0) else 1) * -.0 if not op else 0
                    if op: tdir = np.array([np.cos(th[j]), 0, -np.sin(th[j])]); p += tdir * (.30 * k * op * (1 if sd else -1) * 1.0) - np.array([np.sin(th[j]), 0, np.cos(th[j])]) * .10 * k * op; 
                    G.append(p); GW.append(rows_W[i][j]); GU.append((((th[j] if sd != 2 else th[0] + 2 * np.pi)) * 1.45 * k * .1, -p[1] * .1))
            G, GW, GU = np.array(G), np.array(GW), np.array(GU); F = []; cut_cols = {c for c, (j, sd) in enumerate(col[:-1]) if j in sl and sd == 0}; s0 = int(np.searchsorted(t, .30))
            for i in range(rows):
                for c in range(m - 1):
                    if c in cut_cols: continue
                    a, b, d, e = i * m + c, i * m + c + 1, (i + 1) * m + c, (i + 1) * m + c + 1; F += [(a, d, b), (b, d, e)]
            sk = Part(G, F, GU, GW, layer, slot); q0 = sk.N[:m]; jl = [j for j, _ in col]; sk.N[:m] = Nq[l][jl]; G[:m] = Q[l][jl]; sk.P = G; L.append(sk)
            # hem turned under so the cloth has an edge
            h = G[-m:]; inn = h.copy(); inn[:, 1] += .16 * k; ctr = np.array([0, 0, s.cz]); inn[:, [0, 2]] = (inn[:, [0, 2]] - ctr[[0, 2]]) * .965 + ctr[[0, 2]]; F = [q for c in range(m - 1) if c not in cut_cols for q in ((c, m + c, c + 1), (c + 1, m + c, m + c + 1))]; L.append(Part(np.concatenate([h, inn]), F, np.concatenate([GU[-m:], GU[-m:]]), np.concatenate([GW[-m:]] * 2), layer, slot))
            if trim is not None:  # embroidered band just above the hem
                i1 = rows; band = .75 * k; tt = 1 - band / (y0 - y1); A = np.array([np.array([np.interp(tt, t, [rows_P[i][j][q] for i in range(rows + 1)]) for q in range(3)]) for j, _ in col]); up = A + (sk.N[-m:] * .03 * k); lo = h + sk.N[-m:] * .03 * k + [0, .06 * k, 0]; for_u = np.array([g[0] for g in GU[-m:]]) * 2; v0, v1 = trim * .125 + .004, trim * .125 + .121; F = [q for c in range(m - 1) if c not in cut_cols for q in ((c, m + c, c + 1), (c + 1, m + c, m + c + 1))]; L.append(Part(np.concatenate([up, lo]), F, np.concatenate([np.column_stack([for_u, np.full(m, v0)]), np.column_stack([for_u, np.full(m, v1)])]), np.concatenate([GW[-m:]] * 2), "trims", NONE))
        # collar, cuffs and hems of the cut edges
        for l in lp:
            c = Q[l].mean(0); isn = abs(c[0]) < .4 * k and c[1] > yk(4.0); isw = abs(c[0]) > 2 * k
            if not (isn or isw or (abs(P[l, 1] - cut).max() < .02 and not hem < .3)): continue
            n = len(l); A = Q[l]; ax = np.array([0, 1., .12]) if isn else (s.J[BI["hand" + ("L" if c[0] > 0 else "R")]] - s.J[BI["fore" + ("L" if c[0] > 0 else "R")]]) if isw else np.array([0, -1., 0]); ax = ax / np.linalg.norm(ax); rd = A - c; rd -= (rd @ ax)[:, None] * ax; ur = rd / np.maximum(np.linalg.norm(rd, axis=1, keepdims=True), 1e-6); w = W[l]
            if isn and collar: ring = [A, A + ax * .16 * k + ur * -.03 * k, A + ax * .34 * k - ur * .06 * k, A + ax * .34 * k - ur * .13 * k, A + ax * .08 * k - ur * .12 * k]
            elif isw: ring = [A, A + ax * .10 * k + ur * .035 * k, A + ax * .42 * k + ur * .02 * k, A + ax * .42 * k - ur * .05 * k, A + ax * .05 * k - ur * .06 * k]
            else: ring = [A, A + ur * .02 * k + ax * .05 * k, A - ur * .05 * k + ax * .02 * k, A - ur * .07 * k - ax * .22 * k]
            m = len(ring); G = np.concatenate([np.vstack([r_, r_[:1]]) for r_ in ring]); per = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(A, -1, 0) - A, axis=1))]) * .1; GU = np.concatenate([np.column_stack([per, np.full(n + 1, .02 * i)]) for i in range(m)]); GW = np.concatenate([np.vstack([w, w[:1]])] * m); F = [q for i in range(m - 1) for j in range(n) for q in ((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j), (i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))]; L.append(Part(G, F, GU, GW, layer, slot))
            if trim is not None and isw: v0, v1 = trim * .125 + .004, trim * .125 + .121; G2 = np.concatenate([np.vstack([r_, r_[:1]]) for r_ in (A - ax * .45 * k + ur * .19 * k, A + ax * .06 * k + ur * .10 * k)]); L.append(Part(G2, [q for j in range(n) for q in ((j, j + 1, n + 1 + j), (j + 1, n + 2 + j, n + 1 + j))], np.concatenate([np.column_stack([per * 2, np.full(n + 1, v0)]), np.column_stack([per * 2, np.full(n + 1, v1)])]), np.concatenate([np.vstack([w, w[:1]])] * 2), "trims", NONE))
        if collar or vee:  # button placket down the front
            tree = cKDTree(Q); n = 9; fr = Q[(np.abs(Q[:, 0]) < .3 * k) & (Q[:, 2] > s.cz), 1]; y = np.linspace(fr.max() + (.22 * k if collar else -.03 * k), yk(3.3 if not vee else 1.4), n); front = Q[(np.abs(Q[:, 0]) < .5 * k) & (Q[:, 2] > s.cz)]; ft = cKDTree(front[:, :2]); G = []; GW = []; w_ = .16 * k
            for yy in y:
                for x in (-w_, w_): d, i = ft.query([x, yy], k=4); g = 1 / (d + .02); z = (front[i, 2] * g).sum() / g.sum(); G.append((x, yy, z + .05 * k)); GW.append(W[tree.query([x, yy, z])[1]])
            G, GW = np.array(G), np.array(GW); F = [q for i in range(n - 1) for q in ((2 * i, 2 * i + 2, 2 * i + 1), (2 * i + 1, 2 * i + 2, 2 * i + 3))]; L.append(Part(G, F, np.column_stack([G[:, 0] * .1, -G[:, 1] * .1]), GW, layer, slot))
            for i in range(1, n, 2 if not vee else 2): c = (G[2 * i] + G[2 * i + 1]) / 2 + [0, 0, .03 * k]; a = np.arange(8) / 8 * 2 * np.pi; B = np.vstack([c + [0, 0, .02 * k], c + np.column_stack([np.cos(a), np.sin(a), a * 0]) * .055 * k]); L.append(Part(B, [(0, 1 + j, 1 + (j + 1) % 8) for j in range(8)], np.tile([.53, .5], (9, 1)), np.tile(GW[2 * i], (9, 1)), "cloth_a", NONE))
        s.add(name, Part.join(L)); s.last = (Q, T, W, vnormals(Q, T)); return s.last
    def dupatta(s, name, surf, layer="fab_plain", slot=EXTRA, trim=None, one=False):
        """long scarf: over both shoulders with a dip across the chest, ends hanging behind"""
        Q, T, W, N = surf; k, yk = s.k, s.yk; tr = cKDTree(Q); C = np.array([(1.15, .4, -1), (1.2, 2.6, -1), (1.12, 4.9, -1), (1.0, 6.0, 0), (.80, 5.3, 1), (.42, 4.45, 1), (0, 4.15, 1), (-.42, 4.45, 1), (-.80, 5.3, 1), (-1.0, 6.0, 0), (-1.12, 4.9, -1), (-1.2, 2.6, -1), (-1.15, .4, -1)]) if not one else np.array([(1.1, .0, 1), (1.12, 2.4, 1), (1.05, 4.7, 1), (.98, 5.98, 0), (1.05, 4.8, -1), (1.1, 2.6, -1), (1.1, .4, -1)]); ns, nw = 60, 9; u = np.linspace(0, len(C) - 1, ns); from_ = lambda a: np.interp(u, np.arange(len(C)), C[:, a]); path = np.column_stack([from_(0) * k, [yk(y) for y in from_(1)], np.zeros(ns)]); side = from_(2); wd = np.interp(u, np.arange(len(C)), [1.5, 1.5, 1.2, .62, .9, 1.25, 1.4, 1.25, .9, .62, 1.2, 1.5, 1.5] if not one else [1.4, 1.4, 1.0, .6, 1.0, 1.4, 1.5]) * k; G = []; GW = []; GU = []; ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]) * .1; mid = []
        for i in range(ns): z = s.cz + side[i] * 1.3 * k; p = path[i] + [0, 0, z]; _, j = tr.query(p); mid.append(j)
        tang = np.gradient(path[:, :2], axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True) + 1e-9
        for i in range(ns):
            for j in range(nw):
                t = j / (nw - 1) * 2 - 1; d = np.array([-tang[i, 1], tang[i, 0]]); vert = abs(side[i]) < .75; off = t * wd[i] * .5; p = np.array([path[i, 0] + d[0] * off * (0 if vert else 1), path[i, 1] + d[1] * off * (0 if vert else 1), s.cz + side[i] * 1.6 * k + (off if vert else 0)]); _, q = tr.query(p, k=5); w = 1 / (np.linalg.norm(Q[q] - p, axis=1) + .1); w /= w.sum(); n = (N[q] * w[:, None]).sum(0); n /= np.linalg.norm(n) + 1e-9; b = (Q[q] * w[:, None]).sum(0); b = b if vert else np.array([p[0], p[1], b[2] if p[1] > yk(.9) else Q[tr.query([p[0], yk(.9), p[2]])[1]][2]]); fo = .10 * np.cos(t * 9.5 + i * .05) + .05 * np.sin(t * 17 + 1); G.append(b + n * (.17 + fo) * k); GW.append((W[q] * w[:, None]).sum(0)); GU.append((t * .35, ln[i]))
        G, GW, GU = np.array(G), np.array(GW), np.array(GU); G = G.reshape(ns, nw, 3); [G.__setitem__((slice(1, -1), slice(None)), .5 * G[1:-1] + .25 * (G[2:] + G[:-2])) for _ in range(5)]; G = G.reshape(-1, 3); [G.__setitem__(slice(None), lift(G)) for lift in [lambda G: (lambda d, q: (lambda n, b: G + n * np.maximum(.16 * k - ((G - b) * n).sum(1), 0)[:, None])((lambda x: x / (np.linalg.norm(x, axis=1, keepdims=True) + 1e-9))((N[q] / (d[..., None] + .05)).sum(1)), (Q[q] / (d[..., None] + .05)).sum(1) / (1 / (d[..., None] + .05)).sum(1)))(*tr.query(G, k=4))] * 2]; F = [q for i in range(ns - 1) for j in range(nw - 1) for q in ((i * nw + j, i * nw + j + 1, (i + 1) * nw + j), (i * nw + j + 1, (i + 1) * nw + j + 1, (i + 1) * nw + j))]; pt = Part(G, F, GU, GW, layer, slot); flip = (pt.N * (G - [0, 0, s.cz]) * [1, 0, 1]).sum() < 0
        if flip: pt.T = pt.T[:, ::-1]; pt.N = -pt.N
        L = [pt]
        if trim is not None:
            for r0 in (0, ns - 3): a = np.arange(nw); up, lo = G[r0 * nw + a], G[(r0 + 2) * nw + a]; nn = pt.N[r0 * nw + a] * .03 * k; v0, v1 = trim * .125 + .004, trim * .125 + .121; F = [q for c in range(nw - 1) for q in ((c, nw + c, c + 1), (c + 1, nw + c, nw + c + 1))]; L.append(Part(np.concatenate([up + nn, lo + nn]), F, np.concatenate([np.column_stack([a / nw, np.full(nw, v0)]), np.column_stack([a / nw, np.full(nw, v1)])]), np.concatenate([GW[r0 * nw + a], GW[(r0 + 2) * nw + a]]), "trims", NONE))
        s.add(name, Part.join(L))
    def topi(s, name, h=.62, layer="fab_ajrak", slot=PEXTRA, brim=0., crown=1.):
        V = s.V[:13380]; B = s.H.base[:13380]; hd = V[(B[:, 1] > 7.75) & (s.H.W[:13380, BI["head"]] > .9)]; k = s.k; y0 = np.percentile(hd[:, 1], 18); q = hd[abs(hd[:, 1] - y0) < .14 * k]; cx, cz = 0, (q[:, 2].min() + q[:, 2].max()) / 2; a, b = np.abs(q[:, 0]).max() + .07 * k, (q[:, 2].max() - q[:, 2].min()) / 2 + .07 * k; top = V[:, 1].max(); n = 28; th = np.arange(n + 1) / n * 2 * np.pi; prof = [(1.0, 0), (1.01, .06), (1.0, h * .55), (.96, h * .92), (.86, h * 1.05), (.5, h * 1.12 * crown), (0, h * 1.15 * crown)]; H_ = max(h * k, top - y0 + .05 * k) / (h * 1.0); G, GU = [], []
        tilt = .10
        for r, y in prof:
            for t in th: z = np.cos(t) * b * r + cz; G.append((np.sin(t) * a * r, y0 + y * H_ - (z - cz) * -tilt * .6 + (.06 * k if y == 0 else 0), z)); GU.append((t / (2 * np.pi) * 1.5, y * .3 + (1 - r) * .2))
        m = n + 1; F = [q for i in range(len(prof) - 1) for j in range(n) for q in ((i * m + j, i * m + j + 1, (i + 1) * m + j), (i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j))]; W = np.zeros((len(G), 31)); W[:, BI["head"]] = 1; s.add(name, Part(G, F, GU, W, layer, slot))

def mask(b, parts, ytop=None, ankle=None):
    """which body vertices stay visible"""
    W = b.H.W[:13380]; D = W.argmax(1); V = b.V; k, yk = b.k, b.yk; m = np.zeros(13380, bool); g = lambda *n: np.isin(D, [BI[x + a] if x + a in BI else BI[x] for x in n for a in ("L", "R")])
    if "head" in parts: m |= g("head", "jaw", "neck") | ((V[:13380, 1] > yk(5.0)) & (np.abs(V[:13380, 0]) < 1.25 * k))
    if "hand" in parts: m |= g("hand", "fing1", "fing2", "thumb1", "thumb2")
    if "wrist" in parts or "fore" in parts or "arm" in parts:
        for a in "LR": A, B = b.J[BI["fore" + a]], b.J[BI["hand" + a]]; t = ((V[:13380] - A) @ (B - A)) / ((B - A) @ (B - A)); s_ = V[:13380, 0] * (1 if a == "L" else -1) > 0; m |= s_ & (D == BI["fore" + a]) & (t > (.62 if "wrist" in parts else -9)); m |= s_ & (D == BI["arm" + a]) & ("arm" in parts) & (((V[:13380] - b.J[BI["arm" + a]]) @ (A - b.J[BI["arm" + a]])) / ((A - b.J[BI["arm" + a]]) @ (A - b.J[BI["arm" + a]])) > .35)
    if "foot" in parts: m |= g("foot", "toe") | (g("calf") & (V[:13380, 1] < yk(ankle if ankle is not None else -6.3)))
    if "shin" in parts: m |= g("calf")
    return m

BOX = lambda i: (i % 2 * 512, i // 2 * 512, 512, 512); BX4 = lambda i, x, y: (x + i % 2 * 256, y + i // 2 * 256, 256, 256); SHOE = dict(sandal=("clothes/dressupdoc_sandals1", BX4(0, 0, 512)), chappal=("clothes/elvs_male_flip_flop_sandals1", BX4(1, 0, 512)), oxford=("clothes/mindfront_shoes_oxford_male", BX4(2, 0, 512)), sneaker=("clothes/punkduck_comfortable_sneakers", BX4(3, 0, 512)), brogue=("clothes/shoes01", BX4(0, 512, 512)), black=("clothes/shoes04", BX4(2, 512, 512)))
SPEC = dict(  # sex, age, race mix, weight, muscle, scale
    m=("male", 27, (.18, .12, .70), 0., .15, 1.0), mh=("male", 44, (.18, .12, .70), .62, 0., .985), mo=("male", 68, (.18, .12, .70), .1, 0., .96), f=("female", 26, (.16, .14, .70), .05, 0., .985), fh=("female", 46, (.16, .14, .70), .55, 0., .975), boy=("male", 15, (.18, .12, .70), 0., 0., 1.0), girl=("female", 14.5, (.18, .12, .70), 0., 0., 1.0))
FACE = dict(a={"nose-hump-incr": .35, "head-oval": .5}, b={"nose-hump-incr": .7, "nose-volume-incr": .4, "head-square": .5, "chin-width-incr": .3}, c={"nose-scale-vert-incr": .5, "nose-width1-incr": .5, "head-rectangular": .6, "chin-prominent-incr": .4}, d={"nose-point-down": .5, "nose-volume-incr": .5, "head-round": .6, "head-fat-incr": .4, "chin-jaw-drop-incr": .3}, w={"nose-hump-incr": .2, "head-oval": .8}, x={"head-round": .6, "nose-width1-incr": .3})

def build(name):
    H = Human(R / "mh"); sex, age, race, wt, mus, sc = SPEC[name]; V = H.shape(sex, age, race, wt, mus, {}, sc); rng = np.random.default_rng(abs(hash(name)) % 1000 + 3 if False else sum(map(ord, name))); b = Body(H, name, V, rng); male = sex == "male"; kid = name in ("boy", "girl")
    face = lambda e: H.shape(sex, age, race, wt, mus, FACE[e], sc) + (V.mean(0) - V.mean(0))
    def head(nm, layer, e, brow, beard=0.): F = face(e); F[:, 1] += V[13000:13380, 1].mean() * 0; b.skin(nm, layer, mask(b, ["head"]), F, True, brow, beard); return F
    heads = dict(m=(("head_a", "skin_m1", "a", "eyebrow012", 0), ("head_b", "skin_m2", "b", "eyebrow001", 0), ("head_c", "skin_m3", "c", "eyebrow001", 1.)), mh=(("head_b", "skin_m2", "d", "eyebrow001", 0), ("head_c", "skin_m3", "d", "eyebrow001", 1.1)), mo=(("head_o", "skin_mo", "b", "eyebrow006", 1.25),), f=(("head_a", "skin_f1", "w", "eyebrow010", 0), ("head_b", "skin_f2", "x", "eyebrow002", 0)), fh=(("head_b", "skin_f2", "x", "eyebrow002", 0), ("head_o", "skin_fo", "x", "eyebrow010", 0)), boy=(("head_a", "skin_m1", "a", "eyebrow012", 0),), girl=(("head_a", "skin_f1", "w", "eyebrow010", 0),))[name]; fv = {}
    for h in heads: fv[h[0]] = head(*h[:4], h[4])
    base_skin = heads[0][1]; b.skin("hands", base_skin, mask(b, ["hand", "wrist"])); b.skin("arms", base_skin, mask(b, ["hand", "fore", "arm"])); b.skin("feet", base_skin, mask(b, ["foot"]))
    F0 = fv[heads[0][0]]; hair = dict(m=("short01", "short02", "short03", "short04", "cortu_short_messy_hair"), mh=("short01", "short02", "short04"), mo=("short02",), f=("long01", "ponytail01", "braid01"), fh=("braid01",), boy=("short02", "short03"), girl=("braid01", "ponytail01"))[name]; HB = dict(short01=("hair_a", 0), short02=("hair_a", 1), short03=("hair_a", 2), short04=("hair_a", 3), long01=("hair_b", 0), ponytail01=("hair_b", 1), braid01=("hair_b", 2), cortu_short_messy_hair=("hair_b", 3))
    for h in hair: b.garment("hair_" + h.replace("01", "1").replace("02", "2").replace("03", "3").replace("04", "4").split("_")[-1 if "messy" not in h else 2], "hair/" + h, HB[h][0], BOX(HB[h][1]), HAIR, F0)
    b.garment("shalwar", "clothes/toigo_harem_pants", "fab_plain", (0, 0, 1024, 1024), BOTTOM); p = b.parts["shalwar"]; yy = p.P; ax_ = np.sign(yy[:, 0]) * (1.10 + .10 * np.clip((1.1 - (yy[:, 1] - b.J[0][1]) / b.k - 1.1) / 4, 0, 1)) * b.k; hid = ss(-2.9, -1.4, (yy[:, 1] - b.J[0][1]) / b.k + 1.1) * .22; yy[:, 0] = np.where(np.abs(yy[:, 0]) > .15 * b.k, yy[:, 0] + (ax_ - yy[:, 0]) * hid, yy[:, 0]); yy[:, 2] += (.08 * b.k - yy[:, 2]) * hid; b.under = yy; p.UV = np.column_stack([np.arctan2(yy[:, 0] - np.sign(yy[:, 0]) * 1.4 * b.k, yy[:, 2]) * .15, -yy[:, 1] * .1])
    if male:
        b.tunic("kameez", -3.35, .20, .045, .01, layer="fab_plain", slot=TOP); b.tunic("waistcoat", -.15, .30, .02, 0, layer="fab_plain", slot=EXTRA, collar=False, neck=(.86, .86, .74), vee=(3.9, 2.55), torso_only=True, push=.13, folds=.3); b.topi("topi")
        b.garment("jeans", "clothes/elvs_jeans_straight_leg", "cloth_a", BOX(2), BOTTOM); b.garment("trouser", "clothes/elvs_male_trouser", "cloth_a", BOX(1), BOTTOM); b.garment("shirt", "clothes/elvs_male_shirt_untucked_bd1", "cloth_a", BOX(0), TOP, push=.03); b.garment("polo", "clothes/namuhekam_male_polo_shirt", "cloth_a", BOX(3), TOP, push=.03)
        if name == "m": b.garment("jacket", "clothes/male_casualsuit05", "cloth_b", BOX(1), NONE); b.garment("suit", "clothes/male_elegantsuit01", "cloth_b", BOX(2), NONE); b.garment("stripes", "clothes/male_casualsuit03", "cloth_b", BOX(0), NONE); b.garment("tee", "clothes/male_casualsuit06", "cloth_c", BOX(1), NONE); b.tunic("kurta", -1.9, .18, .05, .01, layer="fab_plain", slot=TOP, neck=(.76, .80, .70))
        for k in ("chappal", "oxford", "sneaker", "brogue", "black") if not kid else ("chappal", "sneaker"): b.garment(k, SHOE[k][0], "cloth_c", SHOE[k][1], NONE)
    else:
        k1 = b.tunic("kameez", -2.9, .10, .10, .055, waist=.16 if name == "f" else .06, arm=.17, sleeve=.93, collar=False, neck=(.88, 1.12, .74), layer="fab_buti", slot=PTOP, trim=0); b.dupatta("dupatta", k1, trim=3)
        k2 = b.tunic("kameez2", -3.3, .13, .07, .05, waist=.08, arm=.20, sleeve=.97, collar=False, neck=(.84, 1.0, .74), layer="fab_floral", slot=PTOP, trim=4); b.dupatta("scarf", k2, one=True)
        if not kid: b.tunic("abaya", -7.05, .26, .02, .05, arm=.42, sleeve=1., slit=False, collar=False, neck=(.76, .78, .70), layer="fab_plain", slot=TOP, rows=16, folds=1.1); b.garment("veil", "clothes/elvs_charity_veil1", "cloth_b", BOX(3), EXTRA, F0, push=.05); b.tunic("kurti", -1.0, .12, .08, .05, waist=.1, arm=.17, sleeve=.8, collar=False, neck=(.86, 1.05, .74), layer="fab_ajrak", slot=PTOP)
        if name == "f": b.garment("jeans", "clothes/female_casualsuit01", "cloth_c", BOX(0), NONE); p = b.parts["jeans"]; keep = (p.P[p.T][:, :, 1] < b.yk(1.6)).all(1); p.T = p.T[keep]; b.parts["jeans"] = p.used()
        b.garment("sandal", SHOE["sandal"][0], "cloth_c", SHOE["sandal"][1], NONE)
        if name in ("f", "girl"): b.garment("sneaker", SHOE["sneaker"][0], "cloth_c", SHOE["sneaker"][1], NONE)
    out = dict(J=b.J * .1, foot=np.array([V[:13380, 1].min() * .1]))
    for k, p in b.parts.items():
        o = np.argsort(-p.W, 1)[:, :4]; w = np.take_along_axis(p.W, o, 1); w /= w.sum(1, keepdims=True)
        for q, a in dict(P=p.P * .1, N=p.N, UV=p.UV, T=p.T, B=o, W=w, L=p.L, S=p.S).items(): out[f"{k}/{q}"] = a.astype(np.float32) if a.dtype.kind == "f" else a.astype(np.int32)
    np.savez(OUT / f"{name}.npz", **out); return name, {k: len(p.T) for k, p in b.parts.items()}

if __name__ == "__main__":
    OUT.mkdir(exist_ok=True); names = sys.argv[3:] or list(SPEC)
    with Pool(min(7, len(names))) as p:
        for n, c in p.imap_unordered(build, names): print(n, c, flush=True)

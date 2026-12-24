"""MakeHuman CC0 body: morphs, joints, reduced skeleton weights and garment fitting."""
import json, re
from pathlib import Path
import numpy as np

class Obj:
    """OBJ with per-corner uv, quads kept as fans"""
    def __init__(s, path, groups=None):
        V, VT, F, FT, G, g = [], [], [], [], [], ""
        for l in open(path, errors="replace"):
            p = l.split()
            if not p: continue
            if p[0] == "v": V.append([float(q) for q in p[1:4]])
            elif p[0] == "vt": VT.append([float(q) for q in p[1:3]])
            elif p[0] in "go" and len(p) > 1: g = p[1]
            elif p[0] == "f":
                c = [q.split("/") for q in p[1:]]; a = [int(q[0]) for q in c]; t = [int(q[1]) if len(q) > 1 and q[1] else 0 for q in c]
                a = [q - 1 if q > 0 else len(V) + q for q in a]; t = [q - 1 if q > 0 else (len(VT) + q if q < 0 else -1) for q in t]; F.append(a); FT.append(t); G.append(g)
        s.v = np.array(V); s.vt = np.array(VT) if VT else np.zeros((1, 2)); s.f, s.ft, s.g = F, FT, np.array(G)

BONES = ["pelvis", "spine1", "spine2", "spine3", "neck", "head", "jaw"] + [b + "L" for b in ("clav", "arm", "fore", "hand", "fing1", "fing2", "thumb1", "thumb2")] + [b + "R" for b in ("clav", "arm", "fore", "hand", "fing1", "fing2", "thumb1", "thumb2")] + ["thighL", "calfL", "footL", "toeL", "thighR", "calfR", "footR", "toeR"]
BI = {b: i for i, b in enumerate(BONES)}
PARENT = [-1, 0, 1, 2, 3, 4, 5, 3, 7, 8, 9, 10, 11, 10, 13, 3, 15, 16, 17, 18, 19, 18, 21, 0, 23, 24, 25, 0, 27, 28, 29]
def reduce(n):
    """full MakeHuman bone name -> reduced bone"""
    s = "L" if n.endswith(".L") else "R" if n.endswith(".R") else ""; b = n[:-2] if s else n
    if b in ("root", "pelvis"): return "pelvis"
    if b in ("spine05",): return "spine1"
    if b in ("spine04", "spine03"): return "spine2"
    if b in ("spine02", "spine01", "breast"): return "spine3"
    if b.startswith("neck"): return "neck"
    if b in ("jaw", "special04", "oris01", "oris02", "oris06", "oris07") or b.startswith("tongue"): return "jaw" if b not in ("oris06",) or s else "head"
    if b in ("clavicle", "shoulder01"): return "clav" + s
    if b.startswith("upperarm"): return "arm" + s
    if b.startswith("lowerarm"): return "fore" + s
    if b == "wrist" or b.startswith("metacarpal"): return "hand" + s
    m = re.match(r"finger(\d)-(\d)", b)
    if m: return ("thumb" if m[1] == "1" else "fing") + ("1" if m[2] == "1" else "2") + s
    if b.startswith("upperleg"): return "thigh" + s
    if b.startswith("lowerleg"): return "calf" + s
    if b == "foot": return "foot" + s
    if b.startswith("toe"): return "toe" + s
    return "head"

class Human:
    def __init__(s, root):
        s.root = Path(root); s.obj = Obj(s.root / "base.obj"); s.base = s.obj.v; s.sk = json.load(open(s.root / "default.mhskel")); w = json.load(open(s.root / "default_weights.mhw"))["weights"]
        W = np.zeros((len(s.base), len(BONES)))
        for b, l in w.items():
            a = np.array(l)
            if len(a): np.add.at(W[:, BI[reduce(b)]], a[:, 0].astype(int), a[:, 1])
        t = W.sum(1, keepdims=True); s.W = np.where(t > 0, W / np.maximum(t, 1e-9), 0); s.cache = {}
    def target(s, n):
        if n not in s.cache:
            a = np.array([[float(x) for x in l.split()] for l in open(s.root / "targets" / f"{n}.target") if l.strip() and not l.startswith("#")]); d = np.zeros_like(s.base)
            if len(a): d[a[:, 0].astype(int)] = a[:, 1:4]
            s.cache[n] = d
        return s.cache[n]
    def shape(s, sex, age=25, race=(.25, .15, .6), weight=0., muscle=0., extra={}, scale=1.0):
        """age years; race = african, asian, caucasian; weight -1..1"""
        k = dict(child=0., young=0., old=0.)
        if age < 25: k["child"] = np.clip((25 - age) / 14, 0, 1); k["young"] = 1 - k["child"]
        else: k["old"] = np.clip((age - 25) / 55, 0, 1); k["young"] = 1 - k["old"]
        v = s.base.copy()
        for a, wa in k.items():
            if wa <= 0: continue
            for r, wr in zip(("african", "asian", "caucasian"), race): v += wa * wr * s.target(f"{r}-{sex}-{a}")
            wm = abs(weight); v += wa * (1 - wm) * s.target(f"universal-{sex}-{a}-averagemuscle-averageweight")
            if wm: v += wa * wm * s.target(f"universal-{sex}-{a}-averagemuscle-{'maxweight' if weight > 0 else 'minweight'}")
            if muscle and a == "young" and sex == "male": v += wa * muscle * (s.target("universal-male-young-maxmuscle-averageweight") - s.target("universal-male-young-averagemuscle-averageweight"))
        for n, x in extra.items(): v += x * s.target(n)
        return v * scale
    def joints(s, v):
        """rest joint positions for the reduced skeleton (metres are applied by the caller)"""
        J = lambda b, e="head": v[s.sk["joints"][f"{b}____{e}"]].mean(0); o = {}
        o.update(pelvis=(J("upperleg01.L") + J("upperleg01.R")) / 2 + [0, .35, 0], spine1=J("spine05"), spine2=J("spine04"), spine3=J("spine02"), neck=J("neck01"), head=J("head"), jaw=J("jaw"))
        for a in "LR":
            q = "." + a; o.update({"clav" + a: J("clavicle" + q), "arm" + a: J("upperarm01" + q), "fore" + a: J("lowerarm01" + q), "hand" + a: J("wrist" + q), "fing1" + a: J("finger3-1" + q), "fing2" + a: J("finger3-2" + q), "thumb1" + a: J("finger1-1" + q), "thumb2" + a: J("finger1-2" + q), "thigh" + a: J("upperleg01" + q), "calf" + a: J("lowerleg01" + q), "foot" + a: J("foot" + q), "toe" + a: J("toe1-1" + q) * .4 + J("toe4-1" + q) * .6})
        ends = {"fing2L": J("finger3-3.L", "tail"), "fing2R": J("finger3-3.R", "tail"), "thumb2L": J("finger1-3.L", "tail"), "thumb2R": J("finger1-3.R", "tail"), "toeL": J("toe2-3.L", "tail"), "toeR": J("toe2-3.R", "tail"), "head": J("head", "tail")}
        return np.array([o[b] for b in BONES]), ends

class Garment:
    """MakeClothes .mhclo: every vertex is tied to three body vertices"""
    def __init__(s, folder):
        s.dir = Path(folder); f = next(s.dir.glob("*.mhclo")); s.name = s.dir.name; ref, dl, sc, mode = [], [], {}, 0
        for l in open(f, errors="replace"):
            p = l.split()
            if not p or p[0].startswith("#"): continue
            if p[0] == "verts": mode = 1; continue
            if p[0] in ("delete_verts",): mode = 2; continue
            if p[0] == "obj_file": s.obj = Obj(s.dir / " ".join(p[1:]))
            elif p[0] in ("x_scale", "y_scale", "z_scale"): sc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
            elif mode == 1 and re.match(r"^-?\d", p[0]) and len(p) in (1, 9): ref.append([float(q) for q in p] if len(p) == 9 else [float(p[0])] * 3 + [1, 0, 0, 0, 0, 0])
            elif mode == 2 and p[0][0].isdigit():
                q = " ".join(p).replace(" - ", "-").split()
                for r in q:
                    if "-" in r: a, b = r.split("-"); dl += range(int(a), int(b) + 1)
                    else: dl.append(int(r))
            elif p[0] == "weights": mode = 0
        a = np.array(ref); s.i = a[:, :3].astype(int); s.w = a[:, 3:6]; s.o = a[:, 6:9]; s.sc = sc; s.delete = np.array(sorted(set(dl)), int); m = next(s.dir.glob("*.mhmat"), None); s.tex = None
        if m:
            for l in open(m, errors="replace"):
                p = l.split(None, 1)
                if p and p[0] == "diffuseTexture": s.tex = s.dir / p[1].strip()
    def fit(s, v):
        k = [abs(v[s.sc[a][0], j] - v[s.sc[a][1], j]) / s.sc[a][2] if a in s.sc else 1. for j, a in enumerate("xyz")]
        return (v[s.i] * s.w[..., None]).sum(1) + s.o * k
    def weights(s, W): w = (W[s.i] * np.clip(s.w, 0, 1)[..., None]).sum(1); return w / np.maximum(w.sum(1, keepdims=True), 1e-9)

def tris(f, ft):
    a, b = [], []
    for q, t in zip(f, ft):
        for k in range(1, len(q) - 1): a.append((q[0], q[k], q[k + 1])); b.append((t[0], t[k], t[k + 1]))
    return np.array(a, int).reshape(-1, 3), np.array(b, int).reshape(-1, 3)

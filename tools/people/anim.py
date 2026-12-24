"""Mesh2Motion CC0 clips -> the game's 31-bone skeleton. Global rotation deltas are carried over after aligning both rest poses.
usage: anim.py <raw> <public/assets/people>"""
import sys, json, struct
from pathlib import Path
import numpy as np
from mh import *; from glb import Clip, qmat
R, OUT = Path(sys.argv[1]), Path(sys.argv[2]); FPS = 30
H = Human(R / "mh"); V = H.shape("male", 27, (.18, .12, .70), 0., .15) * .1; J, _ = H.joints(V * 10); J = J * .1; J[0] = (J[BI["thighL"]] + J[BI["thighR"]]) / 2; J[:, 1] -= V[:13380, 1].min(); floor = V[:13380, 1].min(); jt = lambda n: (V[H.sk["joints"][n + "____head"]].mean(0) - [0, floor, 0])
SRC = dict(pelvis="pelvis", spine1="spine_01", spine2="spine_02", spine3="spine_03", neck="neck_01", head="head"); [SRC.update({"clav" + a: "clavicle_" + s, "arm" + a: "upperarm_" + s, "fore" + a: "lowerarm_" + s, "hand" + a: "hand_" + s, "fing1" + a: "middle_01_" + s, "fing2" + a: "middle_02_" + s, "thumb1" + a: "thumb_01_" + s, "thumb2" + a: "thumb_02_" + s, "thigh" + a: "thigh_" + s, "calf" + a: "calf_" + s, "foot" + a: "foot_" + s, "toe" + a: "ball_" + s}) for a, s in (("L", "l"), ("R", "r"))]
unit = lambda v: v / np.linalg.norm(v)
def frame(d, s): x = unit(d); y = unit(s - (s @ x) * x); return np.stack([x, y, np.cross(x, y)], 1)
def minrot(a, b): a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def align(c0):
    """rotation that lays each of our rest bones along the source's rest bone"""
    B = lambda n: c0.bind[n][:3, 3]; T = lambda n: J[BI[n]]; A = {b: np.eye(3) for b in BONES}
    for a, s, sg in (("L", "l", 1), ("R", "r", -1)):
        ut, ft = T("fore" + a) - T("arm" + a), T("hand" + a) - T("fore" + a); ht = np.cross(ut, ft); us, fs = B("lowerarm_" + s) - B("upperarm_" + s), B("hand_" + s) - B("lowerarm_" + s); hs = np.array([0, -1., 0]) * sg
        q = "." + a; w = T("hand" + a); pt = -np.cross(jt("finger2-1" + q) - w, jt("finger5-1" + q) - w) * sg; ws = B("hand_" + s); ps = -np.cross(B("index_01_" + s) - ws, B("pinky_01_" + s) - ws) * sg; mt, ms = jt("finger3-1" + q) - w, B("middle_01_" + s) - ws
        A["arm" + a] = frame(us, hs) @ frame(ut, ht).T; pa = A["hand" + a] = frame(ms, ps) @ frame(mt, pt).T; h1 = unit(ht) * sg; p1 = unit(pt); fa, fb = frame(fs, hs * sg) @ frame(ft, h1).T, frame(fs, ps) @ frame(ft, p1).T; U, _, W = np.linalg.svd(fa + fb); A["fore" + a] = U @ np.diag([1, 1, np.linalg.det(U @ W)]) @ W
        A["fing1" + a] = minrot(pa @ (jt("finger3-2" + q) - jt("finger3-1" + q)), B("middle_02_" + s) - B("middle_01_" + s)) @ pa; A["fing2" + a] = minrot(pa @ (jt("finger3-3" + q) - jt("finger3-2" + q)), B("middle_03_" + s) - B("middle_02_" + s)) @ pa
        A["thumb1" + a] = minrot(pa @ (jt("finger1-2" + q) - jt("finger1-1" + q)), B("thumb_02_" + s) - B("thumb_01_" + s)) @ pa; A["thumb2" + a] = minrot(pa @ (jt("finger1-3" + q) - jt("finger1-2" + q)), B("thumb_03_" + s) - B("thumb_02_" + s)) @ pa
        A["thigh" + a] = minrot(T("calf" + a) - T("thigh" + a), B("calf_" + s) - B("thigh_" + s)); A["calf" + a] = minrot(T("foot" + a) - T("calf" + a), B("foot_" + s) - B("calf_" + s)); yf = (T("toe" + a) - T("foot" + a)) * [1, 0, 1]; ys = (B("ball_" + s) - B("foot_" + s)) * [1, 0, 1]; A["foot" + a] = A["toe" + a] = minrot(yf, ys)
    return A
def fk(D, p0):
    P = np.zeros((len(D), 31, 3)); P[:, 0] = p0
    for i in range(1, 31): P[:, i] = P[:, PARENT[i]] + np.einsum("fij,j->fi", D[:, PARENT[i]], J[i] - J[PARENT[i]])
    return P
c0 = Clip(R / "anim2/walk.glb"); AL = align(c0); SB = {b: c0.bind[s][:3, :3] / np.linalg.norm(c0.bind[s][:3, :3], axis=0) for b, s in SRC.items()}; hs_ = c0.bind["pelvis"][1, 3]; hip = J[0, 1]; k_ = hip / hs_
def convert(f, grounded=True):
    c = Clip(f); t, G = c.sample(FPS); n = len(t); D = np.tile(np.eye(3), (n, 31, 1, 1))
    for b, s in SRC.items(): g = G[c.id[s]][:, :3, :3]; g = g / np.linalg.norm(g, axis=1, keepdims=True); D[:, BI[b]] = g @ SB[b].T @ AL[b]
    D[:, BI["jaw"]] = D[:, BI["head"]]; p = G[c.id["pelvis"]][:, :3, 3]; p0 = J[0] + (p - c0.bind["pelvis"][:3, 3]) * k_; return D, p0
SOLE = [(BI["foot" + a], np.array([J[BI["foot" + a]][0], 0.0, J[BI["foot" + a]][2] - .045]) - J[BI["foot" + a]]) for a in "LR"] + [(BI["toe" + a], np.array([J[BI["toe" + a]][0], .0, J[BI["toe" + a]][2] + dz]) - J[BI["toe" + a]]) for a in "LR" for dz in (.0, .05)]
def soles(D, P): return np.stack([P[:, b] + np.einsum("fij,j->fi", D[:, b], o) for b, o in SOLE], 1)
def ground(D, p0, mode):
    y = soles(D, fk(D, p0))[:, :, 1].min(1)
    if mode == "med": p0 = p0 - [0, np.median(y), 0]
    elif mode == "each": p0 = p0 - np.stack([y * 0, y, y * 0], 1)
    return p0
def speed(D, p0):
    S = soles(D, fk(D, p0)); y = S[:, :, 1]; v = np.gradient(S[:, :, 2], 1 / FPS, axis=0); i = y.argmin(1); q = -v[np.arange(len(v)), i]; return float(np.median(q[q > 0])) if (q > 0).any() else 0.
def aim(D, P0, a, target, pole, hand=None):
    """two-bone arm reach, frame by frame"""
    P = fk(D, P0); iA, iF, iH = BI["arm" + a], BI["fore" + a], BI["hand" + a]; l1, l2 = np.linalg.norm(J[iF] - J[iA]), np.linalg.norm(J[iH] - J[iF]); f1, f2 = [BI[x + a] for x in ("fing1", "fing2")], [BI[x + a] for x in ("thumb1", "thumb2")]; ht = np.cross(J[iF] - J[iA], J[iH] - J[iF])
    for k in range(len(D)):
        S = P[k, iA]; tg = target[k] if target.ndim > 1 else target; d = tg - S; L = min(np.linalg.norm(d), (l1 + l2) * .995); u = unit(d); c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L); pl = unit(pole - (pole @ u) * u); E = S + u * l1 * c + pl * l1 * np.sqrt(max(0, 1 - c * c)); W = S + u * L; hg = np.cross(E - S, W - E); D[k, iA] = frame(E - S, hg) @ frame(J[iF] - J[iA], ht).T; D[k, iF] = frame(W - E, hg) @ frame(J[iH] - J[iF], ht).T; old = D[k, iH].copy(); D[k, iH] = hand[k] if hand is not None and hand.ndim > 2 else hand if hand is not None else D[k, iF]; dl = D[k, iH] @ old.T
        for b in f1 + f2: D[k, b] = dl @ D[k, b]
    return D
def handframe(a, fingers, palm):
    """hand orientation from where the fingers point and where the palm faces"""
    q = "." + a; w = J[BI["hand" + a]]; sg = 1 if a == "L" else -1; pt = -np.cross(jt("finger2-1" + q) - w, jt("finger5-1" + q) - w) * sg; return frame(np.array(fingers, float), np.array(palm, float)) @ frame(jt("finger3-1" + q) - w, pt).T
def curl(D, a, f1, f2, th=0.):
    """bend fingers towards the palm by the given angles, relative to a flat hand"""
    q = "." + a; sg = 1 if a == "L" else -1; w = J[BI["hand" + a]]; m = unit(jt("finger3-1" + q) - w); pt = unit(-np.cross(jt("finger2-1" + q) - w, jt("finger5-1" + q) - w) * sg); ax = np.cross(m, pt)
    def rot(x, t): x = unit(x); K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]]); return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
    for k in range(len(D)): h = D[k, BI["hand" + a]]; D[k, BI["fing1" + a]] = h @ rot(ax, f1); D[k, BI["fing2" + a]] = h @ rot(ax, f1 + f2); D[k, BI["thumb1" + a]] = h @ rot(ax, th); D[k, BI["thumb2" + a]] = h @ rot(ax, th * 1.6)
    return D
LOOP = "idle-a idle-subtle idle-foldarms idle-listening idle-talking idle-talkingphone idle-rail idle-shakeoff walk walk-female walk-formal walk-relaxed walk-carry walk-happy walk-backwards strafe-left strafe-right texting-walk jog sprint run-female jump-air crouch-idle crouch-walk sitting-idle sitting-talking sit-ground-idle driving mount-idle clapping cheer-one-arms cheer-two-arms climb-ladder ladder-idle push hammering fixing-kneeling pray two-handed-horizontal-swing dance-simple head-nod confused ledge-hang".split()
ONCE = "jump-start jump-land interact pick-up pickup-table greeting reject yes consume open-door overhandthrow throw-ball sitting-enter sitting-exit kneel ledge-climb-up climbup-1m-rm angry".split()
RAWY = {"mount-idle", "jump-air", "jump-start", "jump-land", "ledge-climb-up", "climbup-1m-rm", "ledge-hang", "climb-ladder", "ladder-idle", "pray", "sit-ground-idle", "driving", "sitting-idle", "sitting-talking", "sitting-enter", "sitting-exit", "kneel", "fixing-kneeling"}
clips = {}
for n in LOOP + ONCE:
    D, p = convert(R / f"anim2/{n}.glb"); p = p if n in RAWY else ground(D, p, "med"); clips[n] = (D, p, n in LOOP, speed(D, p) / hip if n.startswith(("walk", "jog", "sprint", "run", "crouch-walk", "strafe", "texting", "push")) else 0.)
def new(name, src, fn, loop=True, sp=0.): D, p = clips[src][0].copy(), clips[src][1].copy(); r = fn(D, p); clips[name] = (r[0], r[1], loop, sp)
eye = J[BI["head"]][1] + .055; n_ = lambda D: np.arange(len(D)) / len(D) * 2 * np.pi
def photo(D, p):
    s = .006 * np.sin(n_(D))[:, None] * [0, 1, 0]; D = aim(D, p, "R", np.array([-.085, eye - .21, .36]) + s, np.array([-.8, -1, 0]), handframe("R", (.18, .95, .1), (.95, -.1, .35))); D = aim(D, p, "L", np.array([.085, eye - .21, .36]) + s, np.array([.8, -1, 0]), handframe("L", (-.18, .95, .1), (-.95, -.1, .35))); return curl(curl(D, "R", .7, .9, .2), "L", .7, .9, .2), p
def selfie(D, p): s = .01 * np.sin(n_(D))[:, None] * [0, 1, 0]; D = aim(D, p, "R", np.array([-.26, eye + .10, .50]) + s, np.array([-1, -.6, 0]), handframe("R", (-.1, .95, .2), (.1, 0, -1))); return curl(D, "R", .9, 1.0, .4), p
def scroll(D, p):
    D = aim(D, p, "R", np.tile([-.07, eye - .38, .27], (len(D), 1)), np.array([-.7, -1, -.3]), handframe("R", (.45, .75, .5), (.25, .35, -.9)))
    for b in ("neck", "head", "jaw"): a = .38 if b != "neck" else .2; D[:, BI[b]] = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]) @ D[:, BI[b]]
    return curl(D, "R", .8, .9, .3), p
def bike(D, p):
    seat = p.copy(); seat[:] = [0, hip * .93, 0]; a = .22; L = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    for b in ("spine1", "spine2", "spine3"): D[:, BI[b]] = L @ D[:, BI[b]]
    for q, sg in (("L", 1), ("R", -1)):  # knees forward and out, feet on the pegs
        th, cf = unit(np.array([.30 * sg, -.42, .86])), unit(np.array([.02 * sg, -.93, -.36])); hg = np.array([1., 0, 0]); D[:, BI["thigh" + q]] = frame(th, hg) @ frame(J[BI["calf" + q]] - J[BI["thigh" + q]], hg).T; D[:, BI["calf" + q]] = frame(cf, hg) @ frame(J[BI["foot" + q]] - J[BI["calf" + q]], hg).T; D[:, BI["foot" + q]] = D[:, BI["toe" + q]] = np.eye(3); D = aim(D, seat, q, np.array([.33 * sg, hip * .93 + .20, .54]), np.array([.7 * sg, -.6, -.2]), handframe(q, (.12 * sg, -.35, .92), (-.1 * sg, -.95, -.3))); D = curl(D, q, 1.1, 1.2, .6)
    return D, seat
def pillion(D, p):
    D, s = bike(D, p)
    for q, sg in (("L", 1), ("R", -1)): D = curl(aim(D, s, q, np.array([.17 * sg, hip * .93 + .03, .30]), np.array([.9 * sg, -.4, -.4]), handframe(q, (.1 * sg, -.3, .9), (-.2 * sg, -.9, .1))), q, .4, .5, .2)
    return D, s
def carry(D, p):
    for q, sg in (("L", 1), ("R", -1)): D = curl(aim(D, p, q, np.array([.17 * sg, hip + .10, .34]), np.array([.8 * sg, -1, -.3]), handframe(q, (-.25 * sg, .05, .95), (0, .95, -.1))), q, .25, .3, .3)
    return D, p
def wheel(D, p): s = np.array([0, p[0, 1], p[0, 2]]); D = aim(D, p, "L", s + [.17, .37, .43], np.array([.6, -1, 0]), handframe("L", (-.5, .8, .4), (-.35, -.3, .9))); D = aim(D, p, "R", s + [-.17, .37, .43], np.array([-.6, -1, 0]), handframe("R", (.5, .8, .4), (.35, -.3, .9))); return curl(curl(D, "L", 1.1, 1.2, .7), "R", 1.1, 1.2, .7), p
def rick(D, p):  # rickshaw handlebar: wide, low, close to the lap
    s = np.array([0, p[0, 1], p[0, 2]])
    for q, sg in (("L", 1), ("R", -1)): D = curl(aim(D, p, q, s + [.30 * sg, .24, .42], np.array([.8 * sg, -.8, -.2]), handframe(q, (.1 * sg, -.2, .95), (0, -.98, -.2))), q, 1.1, 1.2, .6)
    return D, p
def eat(D, p):
    t = n_(D); up = np.clip(np.sin(t) * 1.6, 0, 1)[:, None]; a = np.array([-.16, p[0, 1] + .22, p[0, 2] + .40]); b = np.array([-.035, p[0, 1] + .62, p[0, 2] + .20]); return curl(aim(D, p, "R", a + (b - a) * up, np.array([-.9, -.7, 0]), None), "R", .9, .8, .5), p
def call(D, p): t = n_(D); s = np.stack([.05 * np.sin(t), .05 * np.cos(t * 2), .03 * np.sin(t)], 1); return curl(aim(D, p, "R", np.array([-.33, eye - .02, .28]) + s, np.array([-1, -.8, -.2]), handframe("R", (.2, .9, .35), (.8, 0, .6))), "R", .3, .3, .1), p
new("photo", "idle-subtle", photo); new("selfie", "idle-subtle", selfie); new("scroll", "idle-subtle", scroll); new("bike", "idle-subtle", bike); new("pillion", "idle-subtle", pillion); new("carry-idle", "idle-subtle", carry); new("wheel", "sitting-idle", wheel); new("rickshaw", "sitting-idle", rick); new("sit-eat", "sitting-talking", eat); new("vendor-call", "idle-talking", call)
def m2q(M):
    M = M.reshape(-1, 3, 3); K = np.zeros((len(M), 4, 4)); m = lambda i, j: M[:, i, j]; K[:, 0] = np.stack([m(0, 0) - m(1, 1) - m(2, 2), m(1, 0) + m(0, 1), m(2, 0) + m(0, 2), m(2, 1) - m(1, 2)], 1); K[:, 1] = np.stack([m(1, 0) + m(0, 1), m(1, 1) - m(0, 0) - m(2, 2), m(2, 1) + m(1, 2), m(0, 2) - m(2, 0)], 1); K[:, 2] = np.stack([m(2, 0) + m(0, 2), m(2, 1) + m(1, 2), m(2, 2) - m(0, 0) - m(1, 1), m(1, 0) - m(0, 1)], 1); K[:, 3] = np.stack([m(2, 1) - m(1, 2), m(0, 2) - m(2, 0), m(1, 0) - m(0, 1), m(0, 0) + m(1, 1) + m(2, 2)], 1); w, v = np.linalg.eigh(K / 3); q = v[:, :, -1]; return q * np.where(q[:, 3:] < 0, -1, 1)
Q, P, meta, o = [], [], {}, 0
for n, (D, p, lp, sp) in clips.items():
    f = len(D); p = np.broadcast_to(p, (f, 3)).copy()
    if lp and f > 8:  # close the loop softly
        k = min(6, f // 5); q = m2q(D).reshape(f, 31, 4)
        for i in range(k): w = (i + 1) / (k + 1) * .5 if False else .5 * (i + 1) / k; j = f - k + i; a, b = q[j], q[0]; b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b); x = a * (1 - w) + b * w; D[j] = qmat(x / np.linalg.norm(x, axis=1, keepdims=True)); p[j] = p[j] * (1 - w) + p[0] * w
    L = D.copy()
    for i in range(1, 31): L[:, i] = np.einsum("fji,fjk->fik", D[:, PARENT[i]], D[:, i])
    q = m2q(L).reshape(f, 31, 4); Q.append(np.round(q * 32767).astype("<i2")); P.append((p / hip).astype("<f4")); meta[n] = [o, f, int(lp), round(sp, 4)]; o += f
arr = dict(q=np.concatenate(Q).ravel(), p=np.concatenate(P).ravel()); off, sec, bl = 0, {}, []
for k, a in arr.items(): b = a.tobytes(); pad = -len(b) % 8; sec[k] = [a.dtype.str[1:], off, a.size]; bl.append(b + b"\0" * pad); off += len(b) + pad
h = json.dumps(dict(fps=FPS, bones=BONES, parent=PARENT, clips=meta, _=sec), separators=(",", ":")).encode(); h += b" " * (-(len(h) + 4) % 8); (OUT / "anim.bin").write_bytes(struct.pack("<I", len(h)) + h + b"".join(bl)); print("clips", len(meta), "frames", o, (OUT / "anim.bin").stat().st_size >> 10, "KB"); print({n: round(m[3] * hip, 2) for n, m in meta.items() if m[3]})

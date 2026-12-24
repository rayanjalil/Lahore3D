"""OSM ways -> routable road graph with fitted widths, flyover/underpass profiles and medians.

Output: raw/roads.npz  (edges as polylines in world metres)
"""
import json, math, sys, time, heapq
from collections import defaultdict
from pathlib import Path
import numpy as np, shapely
from region import *

R = Path(sys.argv[1]); t0 = time.time()
CLS = dict(motorway=0, trunk=1, primary=2, secondary=3, tertiary=4, unclassified=5, residential=5, road=5, living_street=6,
           service=7, pedestrian=8, footway=9, path=9, cycleway=9, corridor=9, steps=10, track=11, busway=12)
W1 = {0: 11.5, 1: 10.8, 2: 10.2, 3: 7.6, 4: 6.6, 5: 5.4, 6: 3.6, 7: 4.0, 8: 4.0, 9: 2.4, 10: 2.6, 11: 3.0, 12: 3.8}
W2 = {0: 15.0, 1: 14.0, 2: 13.2, 3: 10.4, 4: 8.4, 5: 5.8, 6: 3.8, 7: 4.4, 8: 4.4, 9: 2.4, 10: 2.6, 11: 3.0, 12: 7.4}
LINK, ONEWAY, BRIDGE, TUNNEL, ROUND, PASSAGE, DECK, ALLEY = 1, 2, 4, 8, 16, 32, 64, 128

ways = []
for f in ("roads_major", "roads_minor", "paths"):
    ways += json.load(open(R / f"osm_{f}.json"))["elements"]
seen, W = set(), []
for w in ways:
    t = w.get("tags", {})
    if w["id"] in seen or "geometry" not in w or t.get("tunnel") == "culvert" or t.get("area") == "yes" and t.get("highway") != "pedestrian": continue
    if t.get("service") in ("parking_aisle", "drive-through") or t.get("highway") == "corridor": continue
    seen.add(w["id"]); W.append(w)

use = defaultdict(int); pos = {}
for w in W:
    for i, (n, g) in enumerate(zip(w["nodes"], w["geometry"])):
        use[n] += 2 if i in (0, len(w["nodes"]) - 1) else 1
        pos[n] = to_world(g["lat"], g["lon"])

names, name_ix = [("", "")], {"": 0}
def name_id(t):
    en = t.get("name:en") or t.get("name") or t.get("ref") or ""; ur = t.get("name:ur") or (t.get("name", "") if not t.get("name", "").isascii() else "")
    if not en: return 0
    if not en.isascii(): ur, en = en, t.get("name:en") or t.get("ref") or ""
    k = en or ur
    if k not in name_ix: name_ix[k] = len(names); names.append((en, ur))
    return name_ix[k]

E = []  # [a, b, pts(list), cls, flags, lanes, name, layer, wayid]
for w in W:
    t = w["tags"]; hw = t["highway"]; link = hw.endswith("_link"); base = hw[:-5] if link else hw
    if base not in CLS: continue
    c = CLS[base]; fl = LINK if link else 0
    if t.get("service") == "alley": c, fl = 6, fl | ALLEY
    ow = t.get("oneway") in ("yes", "1", "true", "-1") or t.get("junction") in ("roundabout", "circular") or base == "motorway"
    if t.get("junction") in ("roundabout", "circular"): fl |= ROUND
    if ow and c < 9: fl |= ONEWAY
    br = t.get("bridge", "no") not in ("no", ""); tn = t.get("tunnel") in ("yes", "underpass", "passage")
    if t.get("tunnel") == "building_passage": fl |= PASSAGE; tn = False
    try: layer = int(float(t.get("layer", "1" if br else "-1" if tn else "0")))
    except ValueError: layer = 1 if br else 0
    if br: fl |= BRIDGE
    if tn or layer < 0 and not br: fl |= TUNNEL if tn else 0
    try: lanes = int(float(t.get("lanes", 0)))
    except ValueError: lanes = 0
    nid = name_id(t); ns = w["nodes"]; rev = t.get("oneway") == "-1"
    if rev: ns = ns[::-1]
    s = 0
    for i in range(1, len(ns)):
        if use[ns[i]] >= 2 or i == len(ns) - 1:
            seg = ns[s:i + 1]
            if len(seg) >= 2 and not (seg[0] == seg[-1] and len(seg) < 4): E.append([seg[0], seg[-1], [pos[n] for n in seg], c, fl, lanes, nid, layer if not (layer < 0 and c in (9, 10)) else 0, w["id"]])
            s = i
print("edges", len(E), "names", len(names), f"{time.time() - t0:.0f}s")

# collapse degree-2 nodes between identical road pieces -> long smooth polylines
inc = defaultdict(list)
for i, e in enumerate(E): inc[e[0]].append(i); inc[e[1]].append(i)
alive = [True] * len(E); merged = 0
for n in list(inc):
    L = [i for i in inc[n] if alive[i]]
    if len(L) != 2 or L[0] == L[1]: continue
    i, j = L; a, b = E[i], E[j]
    if a[3] != b[3] or a[4] != b[4] or a[5] != b[5] or a[7] != b[7] or (a[6] != b[6] and a[6] and b[6]): continue
    ow = a[4] & ONEWAY
    if a[1] == n and b[0] == n: P, s, t = a[2] + b[2][1:], a[0], b[1]
    elif b[1] == n and a[0] == n: P, s, t = b[2] + a[2][1:], b[0], a[1]
    elif ow: continue
    elif a[1] == n and b[1] == n: P, s, t = a[2] + b[2][::-1][1:], a[0], b[0]
    else: P, s, t = a[2][::-1] + b[2][1:], a[1], b[1]
    if s == t: continue
    E[i] = [s, t, P, a[3], a[4], a[5], a[6] or b[6], a[7], a[8]]; alive[j] = False; merged += 1
    for m in (s, t):
        inc[m] = [i if q == j else q for q in inc[m]]
        if i not in inc[m]: inc[m].append(i)
E = [e for i, e in enumerate(E) if alive[i]]
print("merged", merged, "->", len(E), f"{time.time() - t0:.0f}s")

def smooth(P, it):
    P = np.array(P, float)
    for _ in range(it):
        if len(P) < 3: break
        o = [P[0]]
        for k in range(1, len(P) - 1):
            a, b, c = P[k - 1], P[k], P[k + 1]; u, v = a - b, c - b; lu, lv = np.hypot(*u), np.hypot(*v)
            if lu < 1e-6 or lv < 1e-6: continue
            cosang = np.dot(u, v) / lu / lv
            if cosang > -0.35 or cosang < -0.9995 or min(lu, lv) < 1.5: o.append(b); continue
            r = min(lu * .28, lv * .28, 9.0); o += [b + u / lu * r, b + v / lv * r]
        o.append(P[-1]); P = np.array(o)
    return P

def simplify(P, tol):
    return np.array(shapely.get_coordinates(shapely.simplify(shapely.linestrings(P), tol)))

geo = [simplify(smooth(e[2], 2 if e[3] <= 5 else 0) if len(e[2]) > 2 else np.array(e[2], float), .10) for e in E]
cls = np.array([e[3] for e in E]); flg = np.array([e[4] for e in E]); lanes = np.array([e[5] for e in E]); lay = np.array([e[7] for e in E])
lines = shapely.linestrings(np.concatenate(geo), indices=np.repeat(np.arange(len(geo)), [len(g) for g in geo]))
length = shapely.length(lines)
print("smoothed; total km", round(length.sum() / 1000), f"{time.time() - t0:.0f}s")

# ---- widths fitted to the real gap between buildings ------------------------------------------------
B = np.load(R / "blds.npz", allow_pickle=True); bg = shapely.from_wkb(B["wkb"]); tree = shapely.STRtree(bg)
nS = np.maximum(2, (length / 9).astype(int)); ei = np.repeat(np.arange(len(E)), nS)
fr = np.concatenate([(np.arange(n) + .5) / n for n in nS])
pts = shapely.line_interpolate_point(lines[ei], fr, normalized=True)
qi, dist = tree.query_nearest(pts, max_distance=16, return_distance=True, all_matches=False)
D = np.full(len(pts), 16.0); D[qi[0]] = dist
order = np.lexsort((D, ei)); st = np.concatenate([[0], np.cumsum(nS)[:-1]])
q20 = D[order][st + (nS * .2).astype(int)]; q50 = D[order][st + (nS * .5).astype(int)]
wid = np.zeros(len(E))
for i in range(len(E)):
    c, f = cls[i], flg[i]; ow = bool(f & ONEWAY); w = (W1 if ow else W2)[c]
    if f & LINK: w = 5.4 if c < 4 else 4.6
    if lanes[i] and c <= 4: w = min(16.5, max(w * .7, lanes[i] * 3.35 + .8))
    g = max(1.0, q20[i])
    if c == 5: w = float(np.clip(2 * (min(q50[i], 9) - 2.1), 3.6, 7.4)); w = min(w, max(3.4, 2 * g - .5))
    elif c == 6: w = float(np.clip(2 * q50[i] - .7, 1.8, 4.6))
    elif c in (7, 8): w = min(w, max(2.4, 2 * g - .5))
    elif c in (9, 10): w = min(w, max(1.4, 2 * g - .3))
    elif c <= 4: w = max(w * .72, min(w, 2 * g - .4))
    wid[i] = w
print("widths fitted", {int(c): round(float(np.median(wid[cls == c])), 1) for c in np.unique(cls)}, f"{time.time() - t0:.0f}s")

# ---- vertical profile: flyovers and underpasses -----------------------------------------------------
rail = [r for r in json.load(open(R / "osm_rail.json"))["elements"] if r.get("tags", {}).get("railway") in ("rail", "light_rail", "subway")]
rl = shapely.linestrings(np.concatenate([[to_world(g["lat"], g["lon"]) for g in r["geometry"]] for r in rail]), indices=np.repeat(np.arange(len(rail)), [len(r["geometry"]) for r in rail]))
rlay = np.array([int(float(r["tags"].get("layer", "1" if r["tags"].get("bridge", "no") != "no" else "0"))) for r in rail])
mot = cls <= 8; mi = np.where(mot | (cls == 12))[0]; mt = shapely.STRtree(lines[mi])
target = np.zeros(len(E)); is_br = (flg & BRIDGE) > 0; is_tn = ((flg & TUNNEL) > 0)
for i in np.where((is_br | is_tn | (lay != 0)) & (cls != 9) & (cls != 10))[0]:
    ln = lines[i]; below = above = railx = 0
    for j in mi[mt.query(ln, predicate="crosses")]:
        if j == i or {E[j][0], E[j][1]} & {E[i][0], E[i][1]}: continue
        if lay[j] < lay[i]: below += 1
        elif lay[j] > lay[i]: above += 1
    for j in np.where(shapely.crosses(rl, ln))[0]: railx += (rlay[j] < lay[i]); above += rlay[j] > lay[i] and lay[i] < 0
    if is_br[i] and lay[i] > 0: target[i] = 6.6 * lay[i] if (below or railx) else (6.6 if length[i] > 170 and lay[i] >= 1 else 0)
    elif lay[i] < 0 or is_tn[i]: target[i] = -5.6 if (above or is_tn[i] or length[i] > 12) else 0
# connected bridge pieces share the deck height
adj = defaultdict(list)
for i, e in enumerate(E): adj[e[0]].append(i); adj[e[1]].append(i)
for _ in range(6):
    for i in np.where(is_br & (target == 0) & (cls <= 8))[0]:
        nb = [target[j] for n in E[i][:2] for j in adj[n] if j != i and is_br[j]]
        if nb and max(nb) > 0 and lay[i] > 0: target[i] = max(nb)
for i in np.where(cls == 12)[0]:
    if is_br[i] and lay[i] > 0: target[i] = max(target[i], 6.6)
print("elevated edges", int((target > 0).sum()), "sunken", int((target < 0).sum()), f"{time.time() - t0:.0f}s")

def dens(P, step):
    o = [P[0]]
    for a, b in zip(P[:-1], P[1:]):
        n = max(1, math.ceil(np.hypot(*(b - a)) / step)); o += [a + (b - a) * k / n for k in range(1, n + 1)]
    return np.array(o)

def profile(sign):
    """max-propagate |height| along the network with a fixed ramp grade; returns node heights and seeds"""
    h = defaultdict(float); pq = []
    for i in np.where(target * sign > 0)[0]:
        for n in E[i][:2]:
            v = abs(target[i])
            if v > h[n]: h[n] = v; heapq.heappush(pq, (-v, n))
    while pq:
        v, n = heapq.heappop(pq); v = -v
        if v < h[n] - 1e-6: continue
        for j in adj[n]:
            if cls[j] in (9, 10) or target[j] * sign > 0: continue
            m = E[j][1] if E[j][0] == n else E[j][0]
            g = .052 if cls[j] <= 4 else .085
            nv = v - max(0, length[j] - 5) * g
            if nv > h[m] + 1e-3 and nv > .05: h[m] = nv; heapq.heappush(pq, (-nv, m))
    return h
up, dn = profile(1), profile(-1)
HMAX = 6.6
ease = lambda v, H: H * (lambda t: t * t * (3 - 2 * t))(min(1, v / H)) if v < H else v
prof = [None] * len(E); ngeo = [None] * len(E)
for i, e in enumerate(E):
    a, b, L = e[0], e[1], length[i]; P = geo[i]
    if target[i] != 0:
        P = dens(P, 14); ngeo[i] = P; s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        sg = 1 if target[i] > 0 else -1; src = up if sg > 0 else dn; ha, hb = src[a], src[b]
        prof[i] = sg * np.maximum(abs(target[i]), np.interp(s, [0, L], [ha, hb])) if abs(ha - hb) < .1 else sg * np.interp(s, [0, L], [ha, hb]); continue
    ua, ub, da, db = up.get(a, 0), up.get(b, 0), dn.get(a, 0), dn.get(b, 0)
    if max(ua, ub, da, db) < .06 or cls[i] in (9, 10): ngeo[i] = P; prof[i] = np.zeros(len(P)); continue
    P = dens(P, 7); ngeo[i] = P; s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))]); L = s[-1]
    g = .052 if cls[i] <= 4 else .085
    def ramp(x, y): return np.maximum(np.maximum(x - np.maximum(0, s - 2.5) * max(g, (x - y) / max(1, L)), y - np.maximum(0, L - s - 2.5) * max(g, (y - x) / max(1, L))), 0)
    u = np.array([ease(v, HMAX) for v in ramp(ua, ub)]); d = np.array([ease(v, 5.6) for v in ramp(da, db)])
    prof[i] = u - d
    # pin the ends to eased node heights so neighbouring edges meet exactly
    eu = lambda n: ease(up.get(n, 0), HMAX) - ease(dn.get(n, 0), 5.6)
    prof[i][0], prof[i][-1] = eu(a), eu(b)
geo = ngeo
nv = np.array([len(g) for g in geo])
lines = shapely.linestrings(np.concatenate(geo), indices=np.repeat(np.arange(len(geo)), nv)); length = shapely.length(lines)
print("profiles; verts", nv.sum(), f"{time.time() - t0:.0f}s")

# decks: surface roads running over an uncovered or covered cut
cut = np.array([p.min() < -.5 for p in prof]); ct = shapely.STRtree(lines[cut]) if cut.any() else None
for i in np.where(~cut & (cls <= 8))[0]:
    if ct is not None and len(ct.query(lines[i], predicate="crosses")): flg[i] |= DECK
# ---- medians: distance to the opposing carriageway on the driver's right ----------------------------
med = np.zeros(len(E)); ow = np.where(((flg & ONEWAY) > 0) & (cls <= 5) & ((flg & (LINK | ROUND)) == 0))[0]; ot = shapely.STRtree(lines[ow])
for i in ow:
    if length[i] < 8: continue
    g = geo[i]; s = length[i] / 2; p = shapely.line_interpolate_point(lines[i], s); q = shapely.line_interpolate_point(lines[i], s + .5)
    p, q = shapely.get_coordinates(p)[0], shapely.get_coordinates(q)[0]; d = (q - p) / max(1e-6, np.hypot(*(q - p))); rt = np.array([-d[1], d[0]])
    ray = shapely.linestrings([p + rt * .3, p + rt * 45]); best = 1e9
    for j in ow[ot.query(ray, predicate="intersects")]:
        if j == i: continue
        x = shapely.intersection(lines[j], ray)
        if shapely.is_empty(x): continue
        xp = shapely.get_coordinates(x)[0]; k = shapely.line_locate_point(lines[j], shapely.points(xp)); r2 = shapely.get_coordinates(shapely.line_interpolate_point(lines[j], [max(0, k - .5), k + .5]))
        if np.dot(r2[1] - r2[0], d) < 0: best = min(best, np.hypot(*(xp - p)) - wid[i] / 2 - wid[j] / 2)
    if best < 45: med[i] = max(.6, best)
print("dual carriageway edges", int((med > 0).sum()), f"{time.time() - t0:.0f}s")

# ---- nodes, signals ---------------------------------------------------------------------------------
nid = {}; NP = []
for i, e in enumerate(E):
    for n, k in ((e[0], 0), (e[1], -1)):
        if n not in nid: nid[n] = len(NP); NP.append(geo[i][k])
ea = np.array([nid[e[0]] for e in E]); eb = np.array([nid[e[1]] for e in E]); NP = np.array(NP)
sig = np.zeros(len(NP), np.uint8)
for x in json.load(open(R / "osm_nodes_misc.json"))["elements"]:
    if x["tags"].get("highway") == "traffic_signals" and x["id"] in nid: sig[nid[x["id"]]] = 1
npf = np.zeros(len(NP));
for i in range(len(E)): npf[ea[i]] = prof[i][0]; npf[eb[i]] = prof[i][-1]
np.savez(R / "roads.npz", a=ea, b=eb, cls=cls, flags=flg, lanes=lanes, name=np.array([e[6] for e in E]), layer=lay, width=wid.astype(np.float32), med=med.astype(np.float32),
         length=length.astype(np.float32), nv=nv, xy=np.concatenate(geo).astype(np.float64), h=np.concatenate(prof).astype(np.float32), nodes=NP, sig=sig, nh=npf.astype(np.float32))
json.dump(names, open(R / "road_names.json", "w"), ensure_ascii=False)
print("DONE edges", len(E), "nodes", len(NP), "verts", nv.sum(), f"{time.time() - t0:.0f}s")

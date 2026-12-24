"""Bake everything the game streams: road graph, 1 km city chunks, rasters, search index, landmark plans."""
import json, math, multiprocessing as mp, re, struct, sys, time
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np, shapely
from PIL import Image
from scipy.ndimage import uniform_filter, gaussian_filter, map_coordinates
from region import *

R, OUT = Path(sys.argv[1]), Path(sys.argv[2]); (OUT / "chunks").mkdir(parents=True, exist_ok=True); t0 = time.time()
CH, X0, Z0, NX, NZ = 1024, -12288, -11264, 24, 22
log = lambda *a: print(*a, f"[{time.time() - t0:.0f}s]", flush=True)
J = lambda n: json.load(open(R / f"osm_{n}.json"))["elements"]

def pack(path, meta, arrays):
    """[u32 header length][json header][aligned typed arrays]"""
    off, secs, blobs = 0, {}, []
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); b = a.tobytes(); pad = -len(b) % 8
        secs[k] = [a.dtype.str[1:], off, a.size]; blobs.append(b + b"\0" * pad); off += len(b) + pad
    h = json.dumps({**meta, "_": secs}, ensure_ascii=False, separators=(",", ":")).encode(); h += b" " * (-(len(h) + 4) % 8)
    path.write_bytes(struct.pack("<I", len(h)) + h + b"".join(blobs))

# ---------------------------------------------------------------- rasters
x0, z0 = to_world(NORTH, WEST); nir = np.load(R / "s2_nir.npy")[0].astype(np.float32); red = np.load(R / "s2_red.npy")[0].astype(np.float32)
ndvi = (nir - red) / (nir + red + 1); green = uniform_filter(ndvi, 17)
def ras(a, x, z): return map_coordinates(a, [(np.asarray(z) - z0) / 10 - .5, (np.asarray(x) - x0) / 10 - .5], order=1, mode="nearest")
vis = np.load(R / "s2_visual.npy").transpose(1, 2, 0)
Image.fromarray(vis).save(OUT / "sat.jpg", quality=88)
Image.fromarray((np.clip(ndvi, 0, 1) * 255).astype(np.uint8)).save(OUT / "veg.png")
D = np.load(R / "dem_mosaic.npz"); M, n = D["M"], 2 ** int(D["Z"]); g = 64
gx, gz = np.arange(X0 - 512, X0 + NX * CH + 513, g), np.arange(Z0 - 512, Z0 + NZ * CH + 513, g); GX, GZ = np.meshgrid(gx, gz)
la, lo = ORIGIN_LAT - GZ / M_PER_LAT, ORIGIN_LON + GX / M_PER_LON
px = ((lo + 180) / 360 * n - D["X0"]) * 256; py = ((1 - np.arcsinh(np.tan(np.radians(la))) / np.pi) / 2 * n - D["Y0"]) * 256
Ms = gaussian_filter(M, 9)  # DSM noise from roofs is removed, the walled-city mound survives
dem = map_coordinates(Ms, [py, px], order=1, mode="nearest"); base = float(np.median(dem)); dem = np.clip(dem - base, -14, 16)
log("dem", dem.shape, "range", dem.min().round(1), dem.max().round(1))

# ---------------------------------------------------------------- roads
Rd = dict(np.load(R / "roads.npz")); names = json.load(open(R / "road_names.json")); nv = Rd["nv"]; vo = np.concatenate([[0], np.cumsum(nv)]); xy = Rd["xy"]
rl = shapely.linestrings(xy, indices=np.repeat(np.arange(len(nv)), nv)); cls = Rd["cls"]; wid = Rd["width"]; hv = Rd["h"]
pack(OUT / "graph.bin", dict(names=names, dem=dict(x0=int(gx[0]), z0=int(gz[0]), step=g, w=len(gx), h=len(gz)), base=base), dict(
    a=Rd["a"].astype("<u4"), b=Rd["b"].astype("<u4"), cls=cls.astype("u1"), flags=Rd["flags"].astype("u1"), lanes=Rd["lanes"].astype("u1"), layer=Rd["layer"].astype("i1"),
    name=Rd["name"].astype("<u2"), width=np.clip(wid * 10, 0, 255).astype("u1"), med=np.clip(Rd["med"] * 5, 0, 255).astype("u1"), vo=vo.astype("<u4"),
    xy=(xy * 50).round().astype("<i4").ravel(), h=(hv * 100).round().astype("<i2"), nodes=(Rd["nodes"] * 50).round().astype("<i4").ravel(), nh=(Rd["nh"] * 100).round().astype("<i2"), sig=Rd["sig"].astype("u1"), dem=(dem * 100).round().astype("<i2").ravel()))
log("graph.bin", (OUT / "graph.bin").stat().st_size >> 10, "KB")

# ---------------------------------------------------------------- areas
def rings(e):
    if e["type"] == "way":
        g = e.get("geometry") or []; return [[to_world(p["lat"], p["lon"]) for p in g if p]]
    seg = [[to_world(p["lat"], p["lon"]) for p in m["geometry"] if p] for m in e.get("members", []) if m.get("role") != "inner" and m.get("geometry")]
    out = []
    while seg:
        c = seg.pop()
        ch = True
        while ch and c[0] != c[-1]:
            ch = False
            for k, s in enumerate(seg):
                if s[0] == c[-1]: c = c + s[1:]
                elif s[-1] == c[-1]: c = c + s[::-1][1:]
                elif s[-1] == c[0]: c = s + c[1:]
                elif s[0] == c[0]: c = s[::-1] + c[1:]
                else: continue
                seg.pop(k); ch = True; break
        out.append(c)
    return out
AR = []  # (type, polygon)
def add(t, p, tol=.35):
    p = shapely.make_valid(p)
    for q in shapely.get_parts(p):
        if shapely.get_type_id(q) == 3 and shapely.area(q) > 6: AR.append((t, shapely.simplify(q, tol)))
def kind(t):
    l, le, na, am, ae = (t.get(k, "") for k in ("landuse", "leisure", "natural", "amenity", "aeroway"))
    if na == "water" or l in ("reservoir", "basin"): return 9
    if ae in ("runway", "taxiway", "apron"): return 12
    if l in ("greenery", "flowerbed", "plant_nursery"): return 2
    if l in ("grass", "recreation_ground", "village_green", "meadow") or le in ("golf_course",) or na in ("grassland",): return 1
    if le == "pitch" or le == "stadium": return 10
    if le in ("park", "garden", "playground"): return 16
    if na in ("wood", "scrub", "heath") or l in ("forest", "orchard"): return 4
    if l in ("farmland", "farmyard", "vineyard"): return 3
    if l == "cemetery" or am == "grave_yard": return 5
    if na in ("sand", "bare_rock", "beach", "mud", "wetland") or l in ("construction", "brownfield", "greenfield", "landfill"): return 6
    if am == "parking": return 8
    if am == "marketplace": return 7
    if l == "railway": return 11
    return 0
lanes_px = []; inst, indus, comm = [], [], []
for e in J("landuse") + J("water"):
    t = e.get("tags", {}); k = kind(t); rs = rings(e)
    if e["type"] == "way" and k == 12 and t.get("aeroway") != "apron" and rs[0][0] != rs[0][-1]:
        add(12, shapely.buffer(shapely.linestrings(rs[0]), (46 if t["aeroway"] == "runway" else 18) / 2, cap_style="flat")); continue
    for r in rs:
        if len(r) < 4 or r[0] != r[-1]: continue
        try: p = shapely.polygons(r)
        except Exception: continue
        if k: add(k, p)
        l, am = t.get("landuse", ""), t.get("amenity", "")
        if l == "industrial": indus.append(p)
        elif l in ("retail", "commercial") or am == "marketplace": comm.append(p)
        elif am in ("university", "school", "college", "hospital") or l in ("education", "institutional", "military"): inst.append(p)
for e in json.load(open(R / "osm_paths.json"))["elements"] + json.load(open(R / "osm_roads_minor.json"))["elements"]:
    t = e.get("tags", {})
    if t.get("area") == "yes" and t.get("highway") in ("pedestrian", "footway") and e["geometry"][0] == e["geometry"][-1] and len(e["geometry"]) > 3: add(7, shapely.polygons(rings(e)[0]))
# the Lahore Branch Canal: a real 18 m wide channel between the two Canal Bank Roads
canal = []; oneline = [e for e in J("water") if e.get("tags", {}).get("waterway") == "canal" and ("Lahore Branch" in str(e["tags"]) or "Canal Road" in str(e["tags"]))]
major = shapely.union_all(shapely.buffer(rl[(cls <= 3) & (hv[vo[:-1]] < .3) & ((Rd["flags"] & 4) == 0)], wid[(cls <= 3) & (hv[vo[:-1]] < .3) & ((Rd["flags"] & 4) == 0)] / 2 + 2.2))
for e in oneline:
    ln = shapely.linestrings(rings(e)[0]); canal.append(ln)
cw = shapely.difference(shapely.buffer(shapely.line_merge(shapely.union_all(canal)), 8.6, cap_style="flat"), major) if canal else None
for q in shapely.get_parts(cw): add(9, q, .4)
canal_poly = cw
drains = [(shapely.linestrings(rings(e)[0]), 2.2 if e["tags"]["waterway"] in ("ditch", "stream") else 4.0) for e in J("water") if e.get("tags", {}).get("waterway") in ("drain", "stream", "ditch") and e["type"] == "way" and len(e["geometry"]) > 1 and e["tags"].get("tunnel", "no") == "no"]
for ln, w in drains: add(17, shapely.buffer(ln, w / 2, cap_style="flat"))
rv = [e for e in J("water") if e.get("tags", {}).get("waterway") == "river"]
log("areas", len(AR), Counter(a[0] for a in AR).most_common())
# underpass trenches: ground is removed where the road dips and nothing covers it
tn = (Rd["flags"] & 8) > 0
for i in np.where([hv[vo[i]:vo[i + 1]].min() < -.35 for i in range(len(nv))])[0]:
    if tn[i] or cls[i] in (9, 10): continue
    P, h = xy[vo[i]:vo[i + 1]], hv[vo[i]:vo[i + 1]]; run = []
    for k in range(len(P)):
        if h[k] < -.35: run.append(P[k])
        if (h[k] >= -.35 or k == len(P) - 1) and len(run) > 1: AR.append((13, shapely.buffer(shapely.linestrings(run), wid[i] / 2 + .45, cap_style="flat"))); run = []
        elif h[k] >= -.35: run = []

# ---------------------------------------------------------------- landmarks
LM = dict(minar="w232401426", badshahi="r12271286", alamgiri="w605803675", hazuri="w475247487", roshnai="w604159939", samadhi="w105841052", sheesh="w605420150", naulakha="w604416172",
          darbar="r8430689", station="w234077335", assembly="w230990310", wapda="w230990311", museum="w792447292", gpo="w290912172", tollinton="w316864409", townhall="w610632549",
          emporium="w620739083", packages="w778472693", arfa="w841016571", wazirkhan="r8420214", delhigate="w468148454", akbari="w604481265", library="w316867818", sacredheart="w618633379",
          cathedral="w611953501", liberty="w799762859", pace="w291831345", shahburj="w605805877", picturewall="w605420151", historymuseum="w800044451", governor="w377448204", nasser="w1530878641")
want = {v: k for k, v in LM.items()}; plans = {}
for f in ("buildings", "landuse", "barriers"):
    for e in J(f):
        k = want.get(e["type"][0] + str(e["id"]))
        if k and k not in plans:
            r = max(rings(e), key=lambda c: abs(shapely.area(shapely.polygons(c))) if len(c) > 3 and c[0] == c[-1] else 0)
            t = e.get("tags", {}); p = np.array(r); xs = shapely.polygons(r) if r[0] == r[-1] else shapely.linestrings(r).buffer(1)
            o = shapely.get_coordinates(shapely.oriented_envelope(xs)); a, b = o[1] - o[0], o[2] - o[1]
            if np.hypot(*b) > np.hypot(*a): a, b = b, a
            c = shapely.get_coordinates(shapely.centroid(shapely.oriented_envelope(xs)))[0]
            plans[k] = dict(c=[round(float(v), 2) for v in c], len=round(float(np.hypot(*a)), 2), wid=round(float(np.hypot(*b)), 2), ang=round(math.atan2(a[1], a[0]), 4), ring=[[round(float(u), 2), round(float(v), 2)] for u, v in r], name=t.get("name:en") or t.get("name"))
walls = [dict(name=e["tags"].get("name:en") or e["tags"].get("name") or "", kind=e["tags"].get("historic") or e["tags"]["barrier"], pts=[[round(v, 2) for v in to_world(p["lat"], p["lon"])] for p in e["geometry"]]) for e in J("barriers")
         if e["tags"].get("barrier") == "city_wall" or e["tags"].get("historic") or (-3700 < to_world(e["geometry"][0]["lat"], e["geometry"][0]["lon"])[0] < -2500 and to_world(e["geometry"][0]["lat"], e["geometry"][0]["lon"])[1] < -6900)]
json.dump(dict(plans=plans, walls=walls), open(OUT / "landmarks.json", "w"), ensure_ascii=False, separators=(",", ":"))
log("landmarks", len(plans), "missing", set(LM) - set(plans), "walls", len(walls))
CUSTOM = [k for k in ("minar", "badshahi", "alamgiri", "hazuri", "roshnai", "samadhi", "naulakha", "darbar", "station", "assembly", "wapda", "museum", "gpo", "tollinton", "townhall", "emporium", "packages", "arfa", "wazirkhan", "delhigate", "akbari", "library", "sacredheart", "cathedral", "liberty", "sheesh", "shahburj", "historymuseum") if k in plans]
clear = shapely.union_all([shapely.buffer(shapely.polygons(plans[k]["ring"]) if plans[k]["ring"][0] == plans[k]["ring"][-1] else shapely.linestrings(plans[k]["ring"]), 2.5) for k in CUSTOM])

# ---------------------------------------------------------------- buildings
B = np.load(R / "blds.npz", allow_pickle=True); G = shapely.from_wkb(B["wkb"]); H, BC, BN, BA = B["h"], B["cls"], B["name"], B["area"]; C = B["c"].astype(float)
if (R / "infill.npz").exists():  # lots generated where the height raster shows buildings but no outline exists
    I = np.load(R / "infill.npz"); G2 = shapely.polygons(I["p"].astype(float)); G2 = shapely.orient_polygons(G2) if hasattr(shapely, "orient_polygons") else G2; n2 = len(G2); G = np.concatenate([G, G2]); H = np.concatenate([H, np.clip(I["h"] * 1.04, 2.8, 40).astype(H.dtype)])
    BC = np.concatenate([BC, np.full(n2, "", object)]); BN = np.concatenate([BN, np.full(n2, "", object)]); BA = np.concatenate([BA, shapely.area(G2)]); C = np.concatenate([C, shapely.get_coordinates(shapely.centroid(G2))]); log("infill lots", n2)
ok = shapely.is_valid(G) & np.isfinite(C).all(1) & (BA > 9); shapely.prepare(clear)
ok &= ~shapely.intersects(clear, shapely.points(np.nan_to_num(C)))
mot = np.where(cls <= 8)[0]
corr = shapely.buffer(rl[mot], wid[mot] / 2 + np.where(cls[mot] <= 4, .7, .15), cap_style="flat", quad_segs=2)
low = np.array([hv[vo[i]:vo[i + 1]].max() < 3 and not (Rd["flags"][i] & (8 | 32)) for i in mot]); corr = corr[low]; ctree = shapely.STRtree(corr)
gi, ci = ctree.query(G, predicate="intersects"); hit = np.unique(gi); log("buildings touching a road corridor", len(hit))
grp = defaultdict(list)
for a, b in zip(gi, ci): grp[a].append(b)
for a in hit:
    if not ok[a]: continue
    d = shapely.difference(G[a], shapely.union_all(corr[grp[a]])); ps = shapely.get_parts(d); ps = ps[shapely.get_type_id(ps) == 3]
    if not len(ps): ok[a] = False; continue
    p = ps[np.argmax(shapely.area(ps))]; ar = shapely.area(p)
    if ar < 14 or ar < .35 * BA[a]: ok[a] = False; continue
    o = shapely.oriented_envelope(p); G[a] = shapely.simplify(p, .5) if ar / max(1, shapely.area(o)) < .9 else o if not len(ctree.query(o, predicate="intersects")) else shapely.simplify(p, .4)
G, H, BC, BN = G[ok], H[ok], BC[ok], BN[ok]; G = shapely.polygons(shapely.get_exterior_ring(G)); BA = shapely.area(G); C = shapely.get_coordinates(shapely.centroid(G))
log("buildings kept", len(G))

wl = np.array([to_world(a, b) for a, b in [(31.5858, 74.3062), (31.5905, 74.3105), (31.5925, 74.3165), (31.5915, 74.3225), (31.5872, 74.3275), (31.5822, 74.3268), (31.5778, 74.3235), (31.5752, 74.3170), (31.5762, 74.3110), (31.5795, 74.3068)]])
walled = shapely.polygons(wl); P = shapely.points(C); shapely.prepare(walled); in_w = shapely.contains(walled, P)
def inside(L):
    if not L: return np.zeros(len(P), bool)
    u = shapely.STRtree(L); a, _ = u.query(P, predicate="intersects"); m = np.zeros(len(P), bool); m[a] = True; return m
in_ind, in_com, in_ins = inside(indus), inside(comm), inside(inst)
mj = np.where(cls <= 4)[0]; mtree = shapely.STRtree(rl[mj]); qi, di = mtree.query_nearest(G, max_distance=32, return_distance=True, all_matches=False)
dm = np.full(len(G), 99.0); cm = np.full(len(G), 9); dm[qi[0]] = di - wid[mj][qi[1]] / 2; cm[qi[0]] = cls[mj][qi[1]]
gr = ras(green, C[:, 0], C[:, 1]); cen = np.array(to_world(31.5700, 74.3140)); dc = np.hypot(*(C - cen).T)
rng = np.random.default_rng(11); r1, r2 = rng.random(len(G)), rng.random(len(G))
S = np.where(r1 < np.clip((dc - 3500) / 9000, .06, .5), 7, 0)
S[(gr > .165) & (BA > 95) & (r2 < .93)] = 3
S[(gr > .3) & (BA < 34)] = 11
S[in_w | ((dc < 1500) & (gr < .2))] = 1
S[in_ins & (BA > 90)] = 6
S[((dm < 13) & (cm <= 4) & (S != 6) & (S != 3)) | (in_com & (BA < 900))] = 2
S[(dm < 24) & (cm <= 3) & (S == 3) & ((H > 8.5) | (r2 < .45))] = 4
S[((S == 2) | (S == 4)) & (BA > 330) & (H > 8)] = 4
S[(H > 17) & (BA > 160)] = 4
S[(in_ind & (BA > 160)) | ((BA > 1100) & (H < 11) & ~in_w & (S != 6) & (S != 4))] = 5
S[np.isin(BC, ["school", "university", "college", "hospital", "library", "government", "civic", "public", "post_office"])] = 6
S[np.isin(BC, ["industrial", "warehouse", "hangar"])] = 5; S[BC == "apartments"] = 10
fort = shapely.polygons([to_world(a, b) for a, b in [(31.5868, 74.3125), (31.5903, 74.3128), (31.5907, 74.3176), (31.5872, 74.3181)]]); S[shapely.contains(fort, P)] = 12
colon = re.compile(r"cathedral|church|high court|museum|library|governor|town hall|college|gymkhana|lawrence|montgomery|railway", re.I); S[[bool(n and colon.search(n)) for n in BN]] = 8
is_m = (BC == "mosque") | np.array([bool(n and re.search(r"masjid|mosque|مسجد|jamia\b", n, re.I)) for n in BN]); S[is_m] = 9
import duckdb
con = duckdb.connect(); con.execute("LOAD spatial")
PL = con.execute(f"SELECT name, cat, alt, confidence, status, ST_X(geometry) lon, ST_Y(geometry) lat FROM '{R}/overture_places.parquet' WHERE name IS NOT NULL").fetchall()
bt = shapely.STRtree(G); mosq = [to_world(p[6], p[5]) for p in PL if p[1] and ("mosque" in p[1] or "muslim" in p[1])]
for e in J("pois"):
    if e["tags"].get("amenity") == "place_of_worship" and e["tags"].get("religion", "muslim") == "muslim": mosq.append(to_world(e["lat"], e["lon"]))
for e in J("landuse"):
    if e.get("tags", {}).get("amenity") == "place_of_worship" and e["tags"].get("religion", "muslim") == "muslim" and e["type"] == "way": mosq.append(tuple(np.mean(rings(e)[0], 0)))
q = bt.query(shapely.buffer(shapely.points(mosq), 16), predicate="intersects"); best = {}
for a, b in zip(*q):
    if 60 < BA[b] < 2600 and (a not in best or BA[b] > BA[best[a]]): best[a] = b
S[list(best.values())] = 9
H = np.where(in_w & (S != 12), np.clip(H * 1.42 + 1.2, 6.2, 19), H); H = np.where(S == 2, np.maximum(H * 1.12, 6.4), H); H = np.where((S == 9), np.clip(H, 6, 12), H); H = np.where((S == 4), np.maximum(H, 10.2), H)
log("styles", sorted(Counter(S.tolist()).items()))

# ---------------------------------------------------------------- trees from the vegetation raster
step = 6.6; tx, tz = np.meshgrid(np.arange(X0 + 512, X0 + NX * CH - 420, step), np.arange(Z0 + 760, Z0 + NZ * CH - 740, step)); tx, tz = tx.ravel(), tz.ravel()
jx, jz = tx + rng.uniform(-3, 3, tx.size), tz + rng.uniform(-3, 3, tx.size); v = ras(ndvi, jx, jz); g3 = ras(uniform_filter(ndvi, 5), jx, jz)
keep = rng.random(tx.size) < np.clip((v - .24) / .42, 0, 1) ** 1.3 * .62; jx, jz, v, g3 = jx[keep], jz[keep], v[keep], g3[keep]; T = shapely.points(jx, jz); log("tree candidates", len(T))
def hits(polys, pts): a, _ = shapely.STRtree(polys).query(pts, predicate="intersects"); m = np.zeros(len(pts), bool); m[a] = True; return m
bad = hits(shapely.buffer(G, .9, quad_segs=1), T); rb = np.where(cls <= 10)[0]; rc = shapely.buffer(rl[rb], wid[rb] / 2 + np.where(cls[rb] <= 4, 1.1, .55), quad_segs=2); bad |= hits(rc, T)
byk = defaultdict(list); [byk[t].append(p) for t, p in AR]
for k in (8, 9, 10, 12, 13, 17, 11): bad |= hits(byk[k], T) if byk[k] else False
bad |= hits([shapely.buffer(clear, 1)], T)
r = rng.random(len(T)); farm = hits(byk[3], T) if byk[3] else np.zeros(len(T), bool); crop = (g3 > .55) & (ras(uniform_filter((ndvi > .5).astype(np.float32), 25), jx, jz) > .55) & (np.hypot(jx + 1000, jz) > 8200)
lawn = hits(byk[1], T) if byk[1] else np.zeros(len(T), bool); bad |= (farm | crop) & (r > .07); bad |= lawn & (r > .42)
jx, jz, v, g3 = jx[~bad], jz[~bad], v[~bad], g3[~bad]; T = shapely.points(jx, jz); n_t = len(T); r = rng.random(n_t)
near_canal = hits([shapely.buffer(canal_poly, 34)], T) if canal else np.zeros(n_t, bool)
tk = np.where(r < .5, 0, np.where(r < .68, 1, np.where(r < .78, 2, np.where(r < .86, 3, 4)))); tk = np.where(near_canal & (r > .45), np.where(r > .8, 2, 1), tk); tk = np.where((v > .62) & (tk == 4), 0, tk)
sz = np.clip(rng.normal(.95, .2, n_t) * (.78 + .5 * np.clip(v, 0, .8)) * np.where(near_canal, 1.22, 1), .5, 1.6)
extra = [(*to_world(e["lat"], e["lon"]), 0) for e in J("nodes_misc") if e["tags"].get("natural") == "tree"]
for e in J("landuse"):
    if e.get("tags", {}).get("natural") == "tree_row" and e["type"] == "way":
        ln = shapely.linestrings(rings(e)[0]) if len(e["geometry"]) > 1 else None
        if ln is not None: extra += [(*shapely.get_coordinates(shapely.line_interpolate_point(ln, s))[0], 0) for s in np.arange(2, shapely.length(ln), 7.5)]
ex = np.array(extra); eb = hits(rc, shapely.points(ex[:, :2])); ex = ex[~eb]
jx, jz = np.concatenate([jx, ex[:, 0]]), np.concatenate([jz, ex[:, 1]]); tk = np.concatenate([tk, rng.integers(0, 3, len(ex))]); sz = np.concatenate([sz, rng.uniform(.75, 1.15, len(ex))])
log("trees", len(jx), Counter(tk.tolist()))

# ---------------------------------------------------------------- places + search index
GROUP = [("food", r"restaurant|food|cafe|coffee|bakery|pizza|ice_cream|tea|juice|sweet|diner|barbecue|burger|bar\b|bistro|eat"), ("shop", r"store|shop|market|boutique|mall|jewel|retail|supermarket|florist|tailor|dealer"),
         ("worship", r"mosque|muslim|church|temple|worship|shrine|religious"), ("health", r"hospital|clinic|doctor|pharmacy|dent|health|medical"), ("school", r"school|college|university|education|academy|library|campus"),
         ("sight", r"historic|museum|landmark|monument|park|tourist|attraction|garden|zoo|gallery|theat|stadium|cinema|fort"), ("stay", r"hotel|hostel|lodg|guest"), ("fuel", r"gas_station|fuel|petrol|automotive|car_"), ("transit", r"bus_st|train|transport|metro|airport|railway"), ("bank", r"bank|atm|finan|money"), ("office", r"")]
GI = [(re.compile(p, re.I)) for _, p in GROUP]
def grp_of(s): return next(i for i, p in enumerate(GI) if p.search(s or ""))
places, seen = [], set()
def addp(name, x, z, g, w):
    k = (name.lower()[:28], round(x / 90), round(z / 90))
    if k in seen or len(name) < 3 or len(name) > 64: return
    seen.add(k); places.append([name, round(x), round(z), g, w])
for e in J("pois") + J("landuse") + J("buildings"):
    t = e.get("tags", {}); nm = t.get("name:en") or t.get("name")
    if not nm or not (nm.isascii() or re.search("[A-Za-z]", nm)): continue
    if "lat" in e: x, z = to_world(e["lat"], e["lon"])
    else:
        rr = rings(e)
        if not rr or not rr[0]: continue
        x, z = np.mean(np.array(rr[0]), 0)
    s = " ".join(str(t.get(k, "")) for k in ("amenity", "shop", "tourism", "historic", "leisure", "railway", "public_transport", "office", "landuse", "building"));
    if t.get("place"): continue
    g = grp_of(s); addp(nm, x, z, g, 3 if t.get("historic") or t.get("tourism") or t.get("leisure") in ("park", "stadium") else 2)
for n_, c_, a_, cf, st, lon, lat in PL:
    if (cf or 0) < .55 or st == "closed" or st == "permanently_closed" or not re.search("[A-Za-z]", n_): continue
    x, z = to_world(lat, lon); addp(n_, x, z, grp_of(f"{c_} {a_}"), 1)
hoods = []
for e in J("pois"):
    t = e["tags"]; nm = t.get("name:en") or t.get("name")
    if t.get("place") and nm and re.search("[A-Za-z]", nm): x, z = to_world(e["lat"], e["lon"]); hoods.append([nm, round(x), round(z), t["place"]])
json.dump(dict(groups=[g for g, _ in GROUP], places=places, hoods=hoods), open(OUT / "places.json", "w"), ensure_ascii=False, separators=(",", ":"))
log("places", len(places), "hoods", len(hoods), (OUT / "places.json").stat().st_size >> 10, "KB")

# ---------------------------------------------------------------- rail
rails = []
for e in J("rail"):
    t = e.get("tags", {})
    if t.get("railway") in ("rail", "light_rail", "subway") and e["type"] == "way":
        br = t.get("bridge", "no") != "no"; k = 1 if t["railway"] != "rail" else 0; tn_ = t.get("tunnel", "no") != "no" or int(float(t.get("layer", 0) or 0)) < 0
        rails.append(dict(k=k, br=int(br), tn=int(tn_), name=t.get("name:en") or t.get("name") or "", pts=[[round(v, 1) for v in to_world(p["lat"], p["lon"])] for p in e["geometry"]]))
json.dump(rails, open(OUT / "rail.json", "w"), ensure_ascii=False, separators=(",", ":"))

# ---------------------------------------------------------------- chunks
ccx, ccz = ((C[:, 0] - X0) // CH).astype(int), ((C[:, 1] - Z0) // CH).astype(int); tcx, tcz = ((jx - X0) // CH).astype(int), ((jz - Z0) // CH).astype(int)
bo = np.lexsort((ccx, ccz)); bkey = (ccz * NX + ccx)[bo]; to = np.lexsort((tcx, tcz)); tkey = (tcz * NX + tcx)[to]
atree = shapely.STRtree([p for _, p in AR]); rt = shapely.STRtree(rl); AT = np.array([t for t, _ in AR]); AP = np.array([p for _, p in AR], dtype=object)
G = shapely.orient_polygons(G) if hasattr(shapely, "orient_polygons") else G
def one(k):
    cx, cz = k % NX, k // NX; ox, oz = X0 + cx * CH + CH / 2, Z0 + cz * CH + CH / 2; bx = shapely.box(ox - 514, oz - 514, ox + 514, oz + 514)
    b = bo[np.searchsorted(bkey, k):np.searchsorted(bkey, k, "right")]; t = to[np.searchsorted(tkey, k):np.searchsorted(tkey, k, "right")]
    V, NV = [], []
    for i in b:
        c = shapely.get_coordinates(G[i])[:-1]
        if (np.dot(c[:, 0], np.roll(c[:, 1], -1)) - np.dot(c[:, 1], np.roll(c[:, 0], -1))) < 0: c = c[::-1]
        c = c[:250]; V.append(c); NV.append(len(c))
    V = np.concatenate(V) - [ox, oz] if V else np.zeros((0, 2))
    av, an, at = [], [], []
    for i in atree.query(bx, predicate="intersects"):
        for p in shapely.get_parts(shapely.intersection(AP[i], bx)):
            if shapely.get_type_id(p) != 3 or shapely.area(p) < 3: continue
            for ri in range(1 + shapely.get_num_interior_rings(p)):
                c = shapely.get_coordinates(shapely.get_exterior_ring(p) if ri == 0 else shapely.get_interior_ring(p, ri - 1))[:-1]; av.append(c); an.append(len(c)); at.append(AT[i] | (128 if ri else 0))
    av = np.concatenate(av) - [ox, oz] if av else np.zeros((0, 2))
    e = np.sort(rt.query(bx)); nm = {int(j): BN[i] for j, i in enumerate(b) if BN[i] and re.search("[A-Za-z]", BN[i])}
    q = lambda a: np.clip((a * 20).round(), -32760, 32760).astype("<i2").ravel()
    pack(OUT / "chunks" / f"{cx}_{cz}.bin", dict(cx=int(cx), cz=int(cz), ox=ox, oz=oz, names=nm), dict(bv=q(V), bn=np.array(NV, "u1"), bh=np.clip(H[b] * 2, 5, 255).astype("u1"), bs=S[b].astype("u1"),
         av=q(av), an=np.array(an, "<u2"), at=np.array(at, "u1"), tv=q(np.column_stack([jx[t] - ox, jz[t] - oz])), tk=(tk[t] * 32 + np.clip((sz[t] - .4) * 25, 0, 31)).astype("u1"), e=e.astype("<u4")))
    return (OUT / "chunks" / f"{cx}_{cz}.bin").stat().st_size
with mp.get_context("fork").Pool(6) as pool: sizes = pool.map(one, range(NX * NZ), chunksize=8)
json.dump(dict(chunk=CH, x0=X0, z0=Z0, nx=NX, nz=NZ, lat0=ORIGIN_LAT, lon0=ORIGIN_LON, mLat=M_PER_LAT, mLon=M_PER_LON, bounds=[x0, z0, -x0, -z0], sat=dict(x0=x0, z0=z0, res=10, w=vis.shape[1], h=vis.shape[0]),
               counts=dict(buildings=len(G), trees=len(jx), edges=len(nv), roadKm=round(float(Rd["length"].sum()) / 1000), places=len(places))), open(OUT / "world.json", "w"), separators=(",", ":"))
log("chunks", len(sizes), "total MB", round(sum(sizes) / 2**20, 1), "max KB", max(sizes) >> 10)

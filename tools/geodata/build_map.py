"""Land-use polygons for the in-game map: parks, water, campuses, markets, industry. Same coordinates as the world.
usage: build_map.py RAW_DIR OUT_DIR"""
import json, struct, sys
from collections import Counter
from pathlib import Path
import numpy as np, shapely
from region import *
R, OUT = Path(sys.argv[1]), Path(sys.argv[2]); J = lambda n: json.load(open(R / f"osm_{n}.json"))["elements"]
def rings(e):
    if e["type"] == "way": return [[to_world(p["lat"], p["lon"]) for p in (e.get("geometry") or []) if p]]
    seg = [[to_world(p["lat"], p["lon"]) for p in m["geometry"] if p] for m in e.get("members", []) if m.get("role") != "inner" and m.get("geometry")]; out = []
    while seg:
        c = seg.pop(); ch = True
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
# 1 farm 2 green 3 park 4 wood 5 cemetery 6 campus 7 market 8 industry 9 water 10 pitch 11 airport 12 runway 13 military 14 homes
def kind(t):
    l, le, na, am, ae = (t.get(k, "") for k in ("landuse", "leisure", "natural", "amenity", "aeroway"))
    if na == "water" or l in ("reservoir", "basin"): return 9
    if ae in ("runway", "taxiway", "apron"): return 12
    if ae == "aerodrome": return 11
    if le in ("park", "garden", "playground", "nature_reserve"): return 3
    if le in ("pitch", "stadium"): return 10
    if l in ("grass", "recreation_ground", "village_green", "meadow", "greenery", "flowerbed", "plant_nursery") or le == "golf_course" or na == "grassland": return 2
    if na in ("wood", "scrub", "heath") or l in ("forest", "orchard"): return 4
    if l in ("farmland", "farmyard", "vineyard"): return 1
    if l == "cemetery" or am == "grave_yard": return 5
    if l == "military": return 13
    if l == "industrial" or l == "railway": return 8
    if l in ("retail", "commercial") or am == "marketplace": return 7
    if am in ("university", "school", "college", "hospital") or l in ("education", "institutional"): return 6
    if l == "residential": return 14
    return 0
A = []
def add(k, p, tol=2.2, least=420):
    p = shapely.make_valid(p)
    for q in shapely.get_parts(p):
        if shapely.get_type_id(q) == 3 and shapely.area(q) >= least: A.append((k, shapely.area(q), shapely.simplify(q, tol)))
for e in J("landuse") + J("water"):
    t = e.get("tags", {}); k = kind(t); rs = rings(e)
    if not k: continue
    if k == 12 and e["type"] == "way" and rs[0][0] != rs[0][-1]: add(12, shapely.buffer(shapely.linestrings(rs[0]), 23 if t["aeroway"] == "runway" else 9, cap_style="flat")); continue
    for r in rs:
        if len(r) < 4 or r[0] != r[-1]: continue
        try: add(k, shapely.polygons(r), least=9000 if k == 14 else 420)
        except Exception: pass
canal = [shapely.linestrings(rings(e)[0]) for e in J("water") if e.get("tags", {}).get("waterway") == "canal" and e["type"] == "way" and len(e.get("geometry", [])) > 1]
if canal: add(9, shapely.buffer(shapely.line_merge(shapely.union_all(canal)), 9, cap_style="flat"), 1.2)
drains = [shapely.linestrings(rings(e)[0]) for e in J("water") if e.get("tags", {}).get("waterway") in ("drain", "stream") and e["type"] == "way" and len(e.get("geometry", [])) > 1 and e["tags"].get("tunnel", "no") == "no"]
if drains: add(9, shapely.buffer(shapely.union_all(drains), 3, cap_style="flat"), 1.2, 900)
order = {14: 0, 13: 1, 11: 1, 8: 1, 7: 2, 6: 2, 1: 3, 2: 4, 4: 5, 3: 6, 5: 7, 10: 8, 12: 8, 9: 9}; A.sort(key=lambda a: (order[a[0]], -a[1])); n, v, k = [], [], []
for t, _, p in A:
    for i, r in enumerate([p.exterior, *p.interiors]):
        c = np.asarray(r.coords)[:-1]
        if len(c) < 3 or (i and shapely.area(shapely.polygons(c)) < 200): continue
        k.append(t | (128 if i else 0)); n.append(len(c)); v.append(c)
arr = dict(k=np.array(k, "u1"), n=np.array(n, "<u2"), v=(np.concatenate(v) * 2).round().astype("<i2").ravel()); off, secs, blobs = 0, {}, []
for q, a in arr.items(): b = a.tobytes(); pad = -len(b) % 8; secs[q] = [a.dtype.str[1:], off, a.size]; blobs.append(b + b"\0" * pad); off += len(b) + pad
h = json.dumps({"_": secs}, separators=(",", ":")).encode(); h += b" " * (-(len(h) + 4) % 8); (OUT / "mapareas.bin").write_bytes(struct.pack("<I", len(h)) + h + b"".join(blobs))
print(len(n), "rings", sum(n), "points", (OUT / "mapareas.bin").stat().st_size >> 10, "KB", Counter(q & 127 for q in k).most_common())

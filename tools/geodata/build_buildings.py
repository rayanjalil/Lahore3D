"""Footprints -> clean, regularised building polygons with measured heights (world metres)."""
import glob, sys, time
from pathlib import Path
import duckdb, numpy as np, shapely
from rasterio.warp import transform as rtransform
from region import *

R = Path(sys.argv[1]); t0 = time.time()
con = duckdb.connect(); con.execute("LOAD spatial")
q = con.execute(f"SELECT ST_AsWKB(geometry) g, height, num_floors, class, name FROM '{R}/overture_buildings.parquet'").fetchnumpy()
G = shapely.from_wkb(np.array([bytes(b) for b in q["g"]], dtype=object))
fl = np.ma.filled(q["num_floors"].astype(float), np.nan); hh = np.ma.filled(q["height"].astype(float), np.nan)
cls = np.array([c if isinstance(c, str) else "" for c in np.ma.filled(q["class"], "")], dtype=object)
nam = np.array([c if isinstance(c, str) else "" for c in np.ma.filled(q["name"], "")], dtype=object)
G = shapely.transform(G, lambda a: np.column_stack([(a[:, 0] - ORIGIN_LON) * M_PER_LON, -(a[:, 1] - ORIGIN_LAT) * M_PER_LAT]))
parts, idx = shapely.get_parts(G, return_index=True)
parts = shapely.polygons(shapely.get_exterior_ring(parts))
A = shapely.area(parts); keep = A > 9
parts, idx, A = parts[keep], idx[keep], A[keep]
print("polygons", len(parts), f"{time.time() - t0:.0f}s")

# regularise: machine-learned outlines are wobbly, real Lahore houses are rectangular
obb = shapely.oriented_envelope(parts); oa = np.maximum(shapely.area(obb), 1e-3); ratio = A / oa
simp = shapely.simplify(parts, 0.75)
rect = (ratio > 0.80) & ((A < 1500) | (ratio > 0.93))
c = shapely.get_coordinates(shapely.centroid(obb))
oc = shapely.get_coordinates(obb).reshape(-1, 5, 2)
s = np.sqrt(np.clip(ratio, 0, 1))[:, None, None]
out = simp.copy()
out[rect] = shapely.polygons(((oc - c[:, None]) * s + c[:, None])[rect])
out = shapely.orient_polygons(shapely.make_valid(out)) if hasattr(shapely, "orient_polygons") else out
bad = shapely.get_type_id(out) != 3
out[bad] = obb[bad]
nv = shapely.get_num_coordinates(out)
big = nv > 41
out[big] = shapely.simplify(out[big], 2.0)
print("rectangles", int(rect.sum()), "verts/bld", shapely.get_num_coordinates(out).mean().round(2), f"{time.time() - t0:.0f}s")

# height raster sampling: 5x5 grid inside every oriented box
gx, gz = np.meshgrid(np.linspace(WEST, EAST, 24), np.linspace(SOUTH, NORTH, 24))
E, N = rtransform("EPSG:4326", "EPSG:32643", gx.ravel().tolist(), gz.ravel().tolist())
X, Z = to_world(gz.ravel(), gx.ravel())
def basis(x, z): x, z = x / 1e4, z / 1e4; return np.column_stack([np.ones_like(x), x, z, x * x, x * z, z * z, x**3, x * x * z, x * z * z, z**3])
B = basis(X, Z); cE, *_ = np.linalg.lstsq(B, np.array(E), rcond=None); cN, *_ = np.linalg.lstsq(B, np.array(N), rcond=None)
print("utm fit err m", np.abs(B @ cE - E).max().round(3), np.abs(B @ cN - N).max().round(3))
u = np.linspace(-.38, .38, 5); UU, VV = np.meshgrid(u, u); UU, VV = UU.ravel(), VV.ravel()
a = oc[:, 1] - oc[:, 0]; b = oc[:, 3] - oc[:, 0]
P = c[:, None, :] + UU[None, :, None] * a[:, None, :] + VV[None, :, None] * b[:, None, :]
px, pz = P[..., 0].ravel(), P[..., 1].ravel()
H = np.zeros(px.shape, np.float32); Q = np.zeros(px.shape, np.float32)
for k in range(0, len(px), 2_000_000):
    sl = slice(k, k + 2_000_000); bb = basis(px[sl], pz[sl]); e = bb @ cE; n = bb @ cN
    if k == 0: rasters = [np.load(f) for f in glob.glob(str(R / "h_*.npz"))]; rasters = [(r["a"], float(r["E0"]), float(r["N0"])) for r in rasters]
    for r, E0, N0 in rasters:
        ci = ((e - E0) / 2).astype(int); ri = ((N0 - n) / 2).astype(int)
        m = (ci >= 0) & (ri >= 0) & (ci < r.shape[2]) & (ri < r.shape[1])
        hs = H[sl]; qs = Q[sl]; hs[m] = r[0, ri[m], ci[m]] / 2; qs[m] = r[1, ri[m], ci[m]] / 255
H = H.reshape(-1, 25); Q = Q.reshape(-1, 25)
Hm = np.where(Q > .25, H, np.nan)
with np.errstate(all="ignore"): h75 = np.nanpercentile(Hm, 78, axis=1)
have = np.isfinite(h75) & (h75 > 1.5)
rng = np.random.default_rng(7)
hgt = np.where(have, h75 * 1.04, rng.choice([3.6, 6.6, 6.8, 10.0], len(h75), p=[.3, .35, .25, .1]))
hgt = np.where(np.isfinite(hh[idx]), hh[idx], np.where(np.isfinite(fl[idx]) & (fl[idx] > 0), np.maximum(fl[idx] * 3.3 + .6, np.where(have, hgt * .8, 0)), hgt))
hgt = np.clip(hgt, 2.8, 125)
pc = shapely.get_coordinates(shapely.centroid(out))
print("height from raster for", f"{have.mean():.1%}", "percentiles", np.percentile(hgt, [5, 25, 50, 75, 95, 99, 99.9]).round(1), f"{time.time() - t0:.0f}s")
np.savez(R / "blds.npz", wkb=np.array(shapely.to_wkb(out), dtype=object), h=hgt.astype(np.float32), cls=cls[idx], name=nam[idx], area=shapely.area(out).astype(np.float32), c=pc.astype(np.float32), allow_pickle=True)
print("saved", len(out), f"{time.time() - t0:.0f}s")

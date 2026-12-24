"""Sentinel-2 true colour + NDVI (Copernicus open licence) and elevation (AWS Terrain Tiles), warped onto the game grid."""
import io, json, math, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
from region import *

OUT = Path(sys.argv[1]); what = sys.argv[2]; SCENE = "S2B_43RDQ_20261018_0_L2A"
x0, z0 = to_world(NORTH, WEST); x1, z1 = to_world(SOUTH, EAST)
RES = 10.0
W, H = int((x1 - x0) / RES), int((z1 - z0) / RES)
t0 = time.time()

if what in ("visual", "nir", "red"):
    import rasterio
    from rasterio.warp import transform
    from rasterio.windows import Window
    from scipy.ndimage import map_coordinates
    feats = json.load(open(OUT / "stac.json"))["features"]
    href = next(f for f in feats if f["id"] == SCENE)["assets"][what]["href"]
    xs = x0 + (np.arange(W) + .5) * RES; zs = z0 + (np.arange(H) + .5) * RES
    X, Z = np.meshgrid(xs, zs)
    lat = ORIGIN_LAT - Z / M_PER_LAT; lon = ORIGIN_LON + X / M_PER_LON
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIPLEX="YES"), rasterio.open(href) as ds:
        E, N = transform("EPSG:4326", ds.crs, lon.ravel().tolist(), lat.ravel().tolist())
        E, N = np.array(E), np.array(N)
        inv = ~ds.transform
        c = inv.a * E + inv.c; r = inv.e * N + inv.f
        c0, r0 = int(c.min()) - 2, int(r.min()) - 2
        win = Window(c0, r0, int(c.max()) - c0 + 4, int(r.max()) - r0 + 4)
        a = ds.read(window=win).astype(np.float32)
    co = np.vstack([r - r0 - .5, c - c0 - .5])
    out = np.stack([map_coordinates(b, co, order=1, mode="nearest").reshape(H, W) for b in a])
    np.save(OUT / f"s2_{what}.npy", out.astype(np.uint16 if what != "visual" else np.uint8))
    print(what, out.shape, out.min(), out.max(), f"{time.time() - t0:.0f}s")
else:
    Zm = 13; n = 2 ** Zm
    tx = lambda lon: (lon + 180) / 360 * n
    ty = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    X0, X1, Y0, Y1 = int(tx(WEST)), int(tx(EAST)), int(ty(NORTH)), int(ty(SOUTH))
    def get(k):
        u = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Zm}/{k[0]}/{k[1]}.png"
        a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=60).read())).convert("RGB")).astype(np.float32)
        return k, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    M = np.zeros(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256), np.float32)
    with ThreadPoolExecutor(12) as ex:
        for (x, y), a in ex.map(get, [(x, y) for x in range(X0, X1 + 1) for y in range(Y0, Y1 + 1)]):
            M[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = a
    np.savez_compressed(OUT / "dem_mosaic.npz", M=M, X0=X0, Y0=Y0, Z=Zm)
    print("dem", M.shape, M.min(), M.max(), f"{time.time() - t0:.0f}s")

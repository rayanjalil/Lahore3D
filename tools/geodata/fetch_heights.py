"""Building heights: Google Open Buildings 2.5D Temporal (CC BY 4.0), 2023 epoch, read at 2 m through COG overviews."""
import sys, time
from pathlib import Path
import numpy as np, rasterio
from rasterio.warp import transform_bounds
from rasterio.windows import from_bounds, Window
from region import *

OUT = Path(sys.argv[1]); T = sys.argv[2]; t0 = time.time()
U = f"/vsicurl/https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/39194_2023_06_30/tile_{T}.tif"
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIPLEX="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", GDAL_NUM_THREADS="2", CPL_VSIL_CURL_CACHE_SIZE="120000000"), rasterio.open(U) as ds:
    b = transform_bounds("EPSG:4326", ds.crs, WEST, SOUTH, EAST, NORTH, densify_pts=21)
    l, bt, r, tp = max(b[0], ds.bounds.left), max(b[1], ds.bounds.bottom), min(b[2], ds.bounds.right), min(b[3], ds.bounds.top)
    w = from_bounds(l, bt, r, tp, ds.transform).round_offsets().round_lengths()
    c0, r0 = int(w.col_off) // 4 * 4, int(w.row_off) // 4 * 4
    W, H = int(w.width) // 4 * 4, int(w.height) // 4 * 4
    out = np.zeros((2, H // 4, W // 4), np.uint8)
    step = 4096
    for y in range(0, H, step):
        h = min(step, H - y)
        a = ds.read([2, 3], window=Window(c0, r0 + y, W, h), out_shape=(2, h // 4, W // 4))
        out[0, y // 4:(y + h) // 4] = np.clip(np.nan_to_num(np.where(a[0] < 0, 0, a[0])) * 2, 0, 255)
        out[1, y // 4:(y + h) // 4] = np.clip(np.nan_to_num(np.where(a[1] < 0, 0, a[1])) * 255, 0, 255)
    E0, N0 = ds.transform * (c0, r0)
np.savez_compressed(OUT / f"h_{T}.npz", a=out, E0=E0, N0=N0, res=2.0)
v = out[0][out[1] > 120] / 2
print(T, out.shape, "median h", np.median(v) if v.size else None, "p99", np.percentile(v, 99) if v.size else None, f"{time.time() - t0:.0f}s", flush=True)

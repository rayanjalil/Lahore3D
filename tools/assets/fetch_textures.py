"""CC0 PBR materials (Poly Haven, ambientCG) -> compact pairs: <name>_a.jpg (albedo) + <name>_n.jpg (normal.xy, roughness)."""
import io, json, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True); UA = {"User-Agent": "lahore-openworld-build/1.0"}
PH = dict(plaster="plastered_wall", oldplaster="rough_plaster_brick_04", brokenplaster="damaged_plaster", rawbrick="brick_wall_006", mughalbrick="medieval_red_brick", redbrick="red_brick",
          concrete="concrete_wall_008", stone="marble_01", shutter="painted_metal_shutter", corrugated="corrugated_iron_02", tile="long_white_tiles", peeled="rough_plaster_broken", granite="granite_tile",
          asphalt="asphalt_04", asphaltold="asphalt_02", dirt="dirt_floor", soil="dirt", paversq="concrete_pavers_02", tuffred="brick_pavement", tuffgrey="brick_pavement_03", floorconc="concrete_floor_worn_001",
          chequer="floor_pavement", brickfloor="brick_floor_003", gravel="gravel_stones", wood="dark_wooden_planks", woodfine="wood_table_001", bark="bark_brown_02", fabric="denim_fabric", sandstone="large_sandstone_blocks_01", mud="brown_mud_leaves_01")
ACG = dict(grass="Grass001", grassdry="Grass004", marble="Marble012")
def get(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except Exception as e: err = e
    raise err
img = lambda b: Image.open(io.BytesIO(b))
def save(name, a, n, r):
    a = a.convert("RGB").resize((1024, 1024), Image.LANCZOS); n = np.asarray(n.convert("RGB").resize((1024, 1024), Image.LANCZOS)); r = np.asarray(r.convert("L").resize((1024, 1024), Image.LANCZOS))
    a.save(OUT / f"{name}_a.jpg", quality=84); Image.fromarray(np.dstack([n[..., 0], n[..., 1], r])).save(OUT / f"{name}_n.jpg", quality=82, subsampling=0)
    return f"{name}: mean {np.asarray(a).reshape(-1, 3).mean(0).round().tolist()} rough {r.mean():.0f}  {((OUT / f'{name}_a.jpg').stat().st_size + (OUT / f'{name}_n.jpg').stat().st_size) >> 10} KB"
def ph(it):
    name, i = it; f = json.loads(get(f"https://api.polyhaven.com/files/{i}")); k = {x.lower(): x for x in f}
    pick = lambda *c: next((f[k[x]]["1k"]["jpg"]["url"] for x in c if x in k and "1k" in f[k[x]] and "jpg" in f[k[x]]["1k"]), None)
    d, n, r = pick("diffuse", "diff", "col_1", "col", "coll1", "color"), pick("nor_gl"), pick("rough")
    if not r: arm = pick("arm"); R = img(get(arm)).split()[1]
    else: R = img(get(r))
    return save(name, img(get(d)), img(get(n)), R)
def acg(it):
    name, i = it; z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={i}_1K-JPG.zip"))); g = lambda s: img(z.read(next(x for x in z.namelist() if x.endswith(s + ".jpg"))))
    return save(name, g("_Color"), g("_NormalGL"), g("_Roughness"))
with ThreadPoolExecutor(12) as ex:
    fs = [(n, ex.submit(ph, (n, i))) for n, i in PH.items()] + [(n, ex.submit(acg, (n, i))) for n, i in ACG.items()]
    for n, f in fs:
        try: print(f.result(), flush=True)
        except Exception as e: print("FAIL", n, repr(e)[:160], flush=True)

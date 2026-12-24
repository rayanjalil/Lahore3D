"""CC0 Poly Haven props (glTF 1k) -> raw/ph/<id>/ for conversion in the model lab."""
import json, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
OUT = Path(sys.argv[1]); UA = {"User-Agent": "lahore-openworld-build/1.0"}
IDS = sys.argv[2].split(",")
def get(u):
    for k in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read()
        except Exception as e: err = e
    raise err
def go(i):
    f = json.loads(get(f"https://api.polyhaven.com/files/{i}")); g = f["gltf"]["1k"]["gltf"]; d = OUT / i; n = 0
    for rel, u in [(i + ".gltf", g["url"])] + [(k, v["url"]) for k, v in g["include"].items()]:
        p = (d / rel).resolve()
        if not str(p).startswith(str(d.resolve())): continue
        p.parent.mkdir(parents=True, exist_ok=True); b = get(u); p.write_bytes(b); n += len(b)
    return f"{i} {n >> 10} KB"
with ThreadPoolExecutor(10) as ex:
    for i, f in [(i, ex.submit(go, i)) for i in IDS]:
        try: print(f.result(), flush=True)
        except Exception as e: print("FAIL", i, repr(e)[:120], flush=True)

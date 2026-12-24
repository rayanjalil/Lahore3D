"""Clip Overture Maps layers (buildings / places) to Lahore with remote parquet range reads."""
import sys, time
from pathlib import Path
import duckdb
from region import SOUTH, WEST, NORTH, EAST

REL = "2026-12-16.0"
OUT = Path(sys.argv[1]); layer = sys.argv[2]
BASE = f"s3://overturemaps-us-west-2/release/{REL}"
WHERE = f"bbox.xmin > {WEST} AND bbox.xmax < {EAST} AND bbox.ymin > {SOUTH} AND bbox.ymax < {NORTH}"
SQL = {
    "buildings": f"""SELECT id, geometry, height, num_floors, class, subtype, names.primary AS name,
        list_transform(sources, lambda s: s.dataset) AS src FROM read_parquet('{BASE}/theme=buildings/type=building/*') WHERE {WHERE}""",
    "places": f"""SELECT id, geometry, names.primary AS name, taxonomy.primary AS cat, basic_category AS alt, operating_status AS status,
        confidence, addresses[1].freeform AS addr FROM read_parquet('{BASE}/theme=places/type=place/*') WHERE {WHERE}""",
}
t = time.time()
con = duckdb.connect()
con.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'; SET threads=32; SET memory_limit='4GB';")
dst = OUT / f"overture_{layer}.parquet"
con.execute(f"COPY ({SQL[layer]}) TO '{dst}' (FORMAT parquet, COMPRESSION zstd)")
n = con.execute(f"SELECT count(*) FROM '{dst}'").fetchone()[0]
print(f"{layer}: {n} rows, {dst.stat().st_size >> 20} MB, {time.time() - t:.0f}s")

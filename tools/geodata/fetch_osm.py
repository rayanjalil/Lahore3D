"""Download OpenStreetMap layers for Lahore through the Overpass API (ODbL)."""
import json, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from region import SOUTH, WEST, NORTH, EAST

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
BBOX = f"{SOUTH},{WEST},{NORTH},{EAST}"
HOSTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
Q = {
    "roads_major": 'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|busway)$"]',
    "roads_minor": 'way["highway"~"^(residential|unclassified|living_street|service|pedestrian|road)$"]',
    "paths": 'way["highway"~"^(footway|path|steps|track|cycleway|corridor)$"]',
    "rail": 'way["railway"~"^(rail|light_rail|subway|platform|station)$"]',
    "water": '(way["waterway"];way["natural"="water"];relation["natural"="water"];way["water"];)',
    "landuse": '(way["landuse"];way["leisure"];way["natural"];way["amenity"~"^(parking|marketplace|university|school|college|hospital|grave_yard|bus_station|place_of_worship)$"];way["tourism"];way["historic"];way["aeroway"];relation["landuse"];relation["leisure"];)',
    "buildings": '(way["building"];relation["building"];)',
    "barriers": 'way["barrier"~"^(wall|fence|city_wall|retaining_wall)$"]',
    "pois": '(node["name"]["amenity"];node["name"]["shop"];node["name"]["tourism"];node["name"]["historic"];node["name"]["leisure"];node["name"]["office"];node["name"]["railway"];node["name"]["public_transport"];node["name"]["place"];)',
    "nodes_misc": '(node["highway"~"^(traffic_signals|crossing|bus_stop|street_lamp)$"];node["natural"="tree"];node["barrier"="gate"];node["man_made"];)',
}


def fetch(name):
    dst = OUT / f"osm_{name}.json"
    if dst.exists() and dst.stat().st_size > 200:
        return f"{name}: cached {dst.stat().st_size >> 10} KB"
    body = f"[out:json][timeout:170][bbox:{BBOX}];{Q[name]};out geom qt;"
    if name in ("pois", "nodes_misc"):
        body = body.replace("out geom qt", "out qt")
    data = urllib.parse.urlencode({"data": body}).encode()
    err = None
    for attempt in range(5):
        host = HOSTS[0] if attempt != 3 else HOSTS[1]
        try:
            req = urllib.request.Request(host, data, {"User-Agent": "lahore-openworld-build/1.0"})
            raw = urllib.request.urlopen(req, timeout=180).read()
            n = len(json.loads(raw)["elements"])
            dst.write_bytes(raw)
            return f"{name}: {n} elements, {len(raw) >> 10} KB"
        except Exception as e:  # rate limits / gateway timeouts are routine here
            err = e; time.sleep(4 + attempt * 6)
    return f"{name}: FAILED {err}"


with ThreadPoolExecutor(4) as ex:
    for line in ex.map(fetch, Q):
        print(line, flush=True)

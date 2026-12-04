#!/usr/bin/env python3
"""Build a tiled, attributed Greater Mumbai OpenStreetMap dataset for Mumbai 3D.

Usage:
  python -m pip install requests
  python scripts/mumbai-data/build_mumbai.py

The script caches every Overpass response and throttles requests. For a large
production extract, prefer a regional OSM PBF and process it locally.
"""
from __future__ import annotations
import argparse, gzip, hashlib, json, math, random, time
from pathlib import Path
from typing import Any
import requests

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "mumbai-3d" / "data"
TILES = OUT / "tiles"
BOUNDS = (72.70, 18.86, 73.08, 19.36)
SERVERS = [
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "Mumbai3D-OpenDataBuilder/1.0 (project repository)", "Accept": "application/json"})

def tile_bounds(ix: int, iy: int, size: float, bbox):
    west, south, east, north = bbox
    w, s = west + ix * size, south + iy * size
    return (w, s, min(east, w + size), min(north, s + size))

def query_for(b):
    w, s, e, n = b
    box = f"({s:.6f},{w:.6f},{n:.6f},{e:.6f})"
    selectors = [
        f'way["building"]{box};', f'relation["type"="multipolygon"]["building"]{box};',
        f'way["highway"]{box};', f'way["railway"]{box};',
        f'way["waterway"]{box};', f'way["natural"~"water|coastline"]{box};',
        f'relation["type"="multipolygon"]["natural"="water"]{box};',
        f'way["leisure"~"park|garden"]{box};',
        f'relation["type"="multipolygon"]["leisure"~"park|garden"]{box};',
        f'way["landuse"~"grass|forest|recreation_ground|reservoir"]{box};',
        f'node["amenity"]{box};', f'node["tourism"]{box};', f'node["historic"]{box};',
        f'node["public_transport"="station"]{box};',
    ]
    return "[out:json][timeout:120];(" + "".join(selectors) + ");out body geom;"

def request_overpass(query: str, cache: Path, retries: int = 5):
    digest = hashlib.sha256(query.encode()).hexdigest()
    path = cache / (digest + ".json.gz")
    if path.exists():
        with gzip.open(path, "rt", encoding="utf-8") as f:
            return json.load(f)
    last_error = None
    for attempt in range(retries):
        server = SERVERS[attempt % len(SERVERS)]
        try:
            response = SESSION.post(server, data={"data": query}, timeout=(15, 180))
            if response.status_code in (429, 502, 503, 504):
                wait = max(float(response.headers.get("Retry-After", 0) or 0), 8 * (attempt + 1))
                time.sleep(wait)
                continue
            response.raise_for_status()
            payload = response.json()
            if payload.get("remark"):
                raise RuntimeError(payload["remark"])
            with gzip.open(path, "wt", encoding="utf-8", compresslevel=6) as f:
                json.dump(payload, f, separators=(",", ":"))
            return payload
        except Exception as exc:
            last_error = exc
            time.sleep(min(60, 4 * (attempt + 1)) + random.random())
    raise RuntimeError(f"Overpass request failed after {retries} attempts: {last_error}")

def coords_of(element):
    if element.get("type") == "node":
        return [element["lon"], element["lat"]]
    return [[p["lon"], p["lat"]] for p in element.get("geometry", []) if "lon" in p and "lat" in p]

def classify(tags: dict[str, Any], kind: str):
    if kind == "node":
        return "poi" if any(k in tags for k in ("amenity", "tourism", "historic", "public_transport")) else None
    if "building" in tags: return "building"
    if "highway" in tags: return "road"
    if "railway" in tags: return "rail"
    if "waterway" in tags or tags.get("natural") in ("water", "coastline") or tags.get("landuse") == "reservoir": return "water"
    if tags.get("leisure") in ("park", "garden") or tags.get("landuse") in ("grass", "forest", "recreation_ground"): return "green"
    return None

def relation_geometry(members):
    outers, inners = [], []
    for member in members or []:
        if member.get("type") != "way": continue
        pts = coords_of(member)
        if len(pts) < 4 or pts[0] != pts[-1]: continue
        (inners if member.get("role") == "inner" else outers).append(pts)
    if not outers: return None
    if len(outers) == 1:
        return {"type": "Polygon", "coordinates": [outers[0]] + inners}
    return {"type": "MultiPolygon", "coordinates": [[[ring]] for ring in outers]}

def to_feature(el):
    kind, tags = el.get("type", ""), el.get("tags") or {}
    category = classify(tags, kind)
    if not category: return None
    if kind == "node":
        xy = coords_of(el)
        if not xy: return None
        geometry = {"type": "Point", "coordinates": xy}
    elif kind == "relation":
        geometry = relation_geometry(el.get("members"))
        if not geometry: return None
    else:
        coords = coords_of(el)
        if len(coords) < 2: return None
        closed = coords[0] == coords[-1] and len(coords) >= 4
        geometry = {"type": "Polygon", "coordinates": [coords]} if category in ("building", "green", "water") and closed else {"type": "LineString", "coordinates": coords}
    props = dict(tags)
    props.update({"_osm_type": kind, "_osm_id": int(el.get("id", 0)), "_category": category, "_source": "OpenStreetMap", "_confidence": "source-tagged"})
    return {"type": "Feature", "id": f"{kind}/{el.get('id')}", "properties": props, "geometry": geometry}

def centroid(feature):
    coords, points = feature["geometry"]["coordinates"], []
    def walk(value):
        if isinstance(value, list) and len(value) >= 2 and isinstance(value[0], (int, float)) and isinstance(value[1], (int, float)):
            points.append(value)
        elif isinstance(value, list):
            for item in value: walk(item)
    walk(coords)
    if not points: return None
    return (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--tile-degrees", type=float, default=0.08)
    p.add_argument("--min-delay", type=float, default=2.5)
    p.add_argument("--max-tiles", type=int, default=0, help="Cap for a test run; 0 builds all tiles.")
    p.add_argument("--bbox", type=float, nargs=4, default=BOUNDS, metavar=("WEST","SOUTH","EAST","NORTH"))
    args = p.parse_args()
    bbox = tuple(args.bbox)
    if bbox[0] >= bbox[2] or bbox[1] >= bbox[3]: raise SystemExit("Invalid bbox")
    if not 0.03 <= args.tile_degrees <= 0.15: raise SystemExit("tile-degrees must be between 0.03 and 0.15")
    TILES.mkdir(parents=True, exist_ok=True)
    cache = OUT / ".overpass-cache"; cache.mkdir(parents=True, exist_ok=True)
    size = args.tile_degrees
    nx, ny = math.ceil((bbox[2]-bbox[0])/size), math.ceil((bbox[3]-bbox[1])/size)
    index = {"schema":"mumbai3d-tiles-v1","city":"Mumbai, Maharashtra, India","source_crs":"EPSG:4326","render_crs":"EPSG:32643","bbox":bbox,"tile_degrees":size,"attribution":"© OpenStreetMap contributors — https://www.openstreetmap.org/copyright (ODbL 1.0)","generated_at":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"tiles":[],"counts":{}}
    seen, total, last_request = set(), 0, 0.0
    for iy in range(ny):
        for ix in range(nx):
            b = tile_bounds(ix, iy, size, bbox)
            name = f"tile_{ix}_{iy}"
            out = TILES / (name + ".json")
            if out.exists():
                try:
                    feats = json.loads(out.read_text(encoding="utf-8")).get("features", [])
                    index["tiles"].append({"id":name,"path":"tiles/"+out.name,"bounds":b,"count":len(feats)})
                    total += len(feats)
                    for feat in feats:
                        seen.add(feat.get("id"))
                        c = feat.get("properties",{}).get("_category","other")
                        index["counts"][c] = index["counts"].get(c,0)+1
                    continue
                except Exception: out.unlink(missing_ok=True)
            wait = args.min_delay - (time.time()-last_request)
            if wait > 0: time.sleep(wait)
            payload = request_overpass(query_for(b), cache)
            last_request = time.time()
            features = []
            for el in payload.get("elements", []):
                feat = to_feature(el)
                if not feat or feat["id"] in seen: continue
                center = centroid(feat)
                if center is None or not (bbox[0] <= center[0] <= bbox[2] and bbox[1] <= center[1] <= bbox[3]): continue
                tx = min(nx-1,max(0,int((center[0]-bbox[0])/size)))
                ty = min(ny-1,max(0,int((center[1]-bbox[1])/size)))
                if tx != ix or ty != iy: continue
                seen.add(feat["id"]);features.append(feat)
                c = feat["properties"]["_category"]
                index["counts"][c] = index["counts"].get(c,0)+1
            out.write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")),encoding="utf-8")
            index["tiles"].append({"id":name,"path":"tiles/"+out.name,"bounds":b,"count":len(features)})
            total += len(features)
            print(f"[{iy*nx+ix+1:03}/{nx*ny:03}] {name}: {len(features):,} features")
            if args.max_tiles and len(index["tiles"]) >= args.max_tiles: break
        if args.max_tiles and len(index["tiles"]) >= args.max_tiles: break
    index["feature_count"] = total
    index["data_state"] = "osm-imported"
    (TILES/"index.json").write_text(json.dumps(index,indent=2),encoding="utf-8")
    (OUT/"import-report.json").write_text(json.dumps(index,indent=2),encoding="utf-8")
    print(f"Done: {total:,} OSM features across {len(index['tiles'])} tiles")
    print("© OpenStreetMap contributors — https://www.openstreetmap.org/copyright (ODbL 1.0)")

if __name__ == "__main__": main()

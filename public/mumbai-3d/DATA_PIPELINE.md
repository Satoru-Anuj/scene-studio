# Mumbai 3D — geographic data pipeline

The browser scene reads actual OpenStreetMap geometries from spatial tiles. The repository initially contains a landmark reference catalogue; run the importer to create building, road, railway, water, green-space and amenity tiles.

Requirements: Python 3.10+ and the requests package.

Install and build:

    python -m pip install requests
    python scripts/mumbai-data/build_mumbai.py

Connectivity test:

    python scripts/mumbai-data/build_mumbai.py --max-tiles 1

Change extent or tile size:

    python scripts/mumbai-data/build_mumbai.py --bbox 72.70 18.86 73.08 19.36 --tile-degrees 0.08

The importer queries public Overpass instances, caches every response, waits between requests, retries temporary failures and writes GeoJSON feature tiles under public/mumbai-3d/data/tiles/.

## Data and accuracy policy

- OpenStreetMap geometry is attributed to © OpenStreetMap contributors and is subject to ODbL 1.0: https://www.openstreetmap.org/copyright
- OSM coverage and tags vary by neighbourhood. Missing building heights are not silently presented as surveyed values.
- Initial POI coordinates are reference positions for camera navigation; they are not survey control points.
- Building heights are taken from tagged height or building:levels values when available. Untagged heights are estimates and remain identified as estimates.
- Complex multipolygon relations may need additional validation. Inspect import-report.json and compare selected locations against suitable local references.
- Input coordinates are WGS84 and rendering uses EPSG:32643 (UTM zone 43N).
- Public Overpass instances are shared community services. The importer caches responses and throttles queries. For large production updates, use a regional OSM PBF and process it locally rather than repeatedly querying public servers.

## Attribution

© OpenStreetMap contributors — https://www.openstreetmap.org/copyright (ODbL 1.0). Include attribution in the application UI and preserve applicable ODbL notices when redistributing the derived database.

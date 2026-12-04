# Mumbai 3D — Virtual City Experience

A browser-based, geographically grounded Mumbai exploration project built with Three.js, WebGL and open geospatial data.

## Open the experience

After the Vite site is deployed, open:

    /mumbai-3d/

Local development from the repository root:

    npm install
    npm run dev

Then visit the Vite URL followed by /mumbai-3d/.

## Current capabilities

- WGS84 source coordinates projected into local metric space using EPSG:32643 (UTM Zone 43N).
- A curated reference catalogue of Mumbai landmarks and neighbourhood destinations.
- Browser-side South Mumbai OpenStreetMap preview request when local tiles are unavailable.
- Local, tiled OpenStreetMap data loading for building footprints, roads, railways, water, green spaces and points of interest.
- Extruded building footprints, road ribbons, railway geometry and water/green polygons.
- Individually modelled landmark silhouettes for Gateway of India, Taj Mahal Palace, CSMT, Rajabai Clock Tower, Haji Ali, Antilia, Siddhivinayak, Mahalaxmi Racecourse, Bandra Fort, Jio World Centre, BKC, Airport Terminal 2 and a bridge inspection model for the Sea Link.
- First-person walking with pointer lock, movement, jumping and footprint-based building collision.
- A graph-based taxi route prototype using loaded road geometry.
- A mapped railway ride prototype, minimap, place search, layer toggles, day/sunset/night presets and rain visual.

## Build the full local Mumbai data pack

The repository intentionally does not pretend that a hand-drawn base city is a complete surveyed twin. The initial POI positions are reference positions; real building/road coverage requires the local OSM data import.

Windows (from the repository root):

    scripts\mumbai-data\build_mumbai.bat

Manual install and run:

    python -m pip install -r scripts/mumbai-data/requirements.txt
    python scripts/mumbai-data/build_mumbai.py

Connectivity test (one geographic tile):

    python scripts/mumbai-data/build_mumbai.py --max-tiles 1

Default full extent:

    python scripts/mumbai-data/build_mumbai.py --bbox 72.70 18.86 73.08 19.36 --tile-degrees 0.08

The importer uses public Overpass servers, caches responses under the repository .cache directory, throttles requests and exports GeoJSON feature tiles to public/mumbai-3d/data/tiles/. Shared Overpass servers may be busy or rate-limited; for recurring large extracts, use a regional OSM PBF and process it locally.

After running the import, restart Vite or deploy the generated tile data. The browser automatically reads data/tiles/index.json when it exists.

## Accuracy policy

- OSM footprints and tags are real source features, but coverage and tag completeness vary by neighbourhood.
- Building heights are tagged, derived from floor counts, or estimated. The selected building panel identifies the confidence level.
- Reference POI coordinates are useful for navigation, not survey control.
- Individually modelled landmark geometry is a visual reconstruction, not an official as-built model.
- DEM terrain, photogrammetric meshes, licensed street panoramas, detailed human crowds, recorded location-specific audio and verified train schedules are not yet present in this build.
- The browser live preview depends on public Overpass availability and browser CORS; it is a convenience preview, not a reliable substitute for the local data pack.

## Data attribution

OpenStreetMap data: © OpenStreetMap contributors — https://www.openstreetmap.org/copyright, ODbL 1.0. Retain this attribution in the application and review ODbL obligations before redistributing a derived database.

No paid API key or external account is required for the code or OSM import pipeline. Three.js and proj4 are loaded through public CDNs in the current static browser entry point.

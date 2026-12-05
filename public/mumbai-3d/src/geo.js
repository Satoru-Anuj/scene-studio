import proj4 from 'proj4';

export const CRS_SOURCE = 'EPSG:4326';
export const CRS_CITY = 'EPSG:32643';

// Proj4js does not ship every EPSG definition. Register WGS84 / UTM zone 43N
// explicitly so the browser never tries to resolve EPSG:32643 remotely.
proj4.defs(CRS_CITY, '+proj=utm +zone=43 +datum=WGS84 +units=m +no_defs +type=crs');

export const CITY_ORIGIN = Object.freeze({ lon: 72.8777, lat: 19.0750 });
export const CITY_BOUNDS = Object.freeze({ west: 72.70, south: 18.86, east: 73.08, north: 19.36 });
const origin = proj4(CRS_SOURCE, CRS_CITY, [CITY_ORIGIN.lon, CITY_ORIGIN.lat]);

export function project(lon, lat) {
  const p = proj4(CRS_SOURCE, CRS_CITY, [Number(lon), Number(lat)]);
  return { x: p[0] - origin[0], z: origin[1] - p[1] };
}
export function unproject(x, z) {
  const p = proj4(CRS_CITY, CRS_SOURCE, [Number(x) + origin[0], origin[1] - Number(z)]);
  return { lon: p[0], lat: p[1] };
}
export function featurePoints(feature) {
  const g = feature?.geometry;
  if (!g) return [];
  const flatten = c => {
    if (!Array.isArray(c)) return [];
    if (typeof c[0] === 'number') return [c];
    return c.flatMap(flatten);
  };
  return flatten(g.coordinates).map(c => project(c[0], c[1]));
}
export function roadWidth(tags = {}) {
  const highway = tags.highway || tags._category;
  const lanes = Math.max(1, Number.parseFloat(tags.lanes) || 1);
  const base = {
    motorway: 15, motorway_link: 8, trunk: 12, trunk_link: 7,
    primary: 10, primary_link: 6, secondary: 7.5, secondary_link: 5,
    tertiary: 6, tertiary_link: 4.5, residential: 4.6, living_street: 4,
    unclassified: 4, service: 3.2, track: 2.5, pedestrian: 3,
    footway: 1.5, path: 1.2, cycleway: 1.8, steps: 1.2
  };
  return Math.max(base[highway] || 3.2, Math.min(18, lanes * 3.1));
}
export function buildingHeight(tags = {}) {
  const raw = String(tags.height || tags['building:height'] || '').match(/[\\d.]+/);
  if (raw) return { value: Math.max(2.5, Math.min(260, Number(raw[0]))), confidence: 'tagged' };
  const levels = Number.parseFloat(tags['building:levels'] || tags.levels);
  if (Number.isFinite(levels) && levels > 0) return { value: Math.max(3, Math.min(260, levels * 3.15)), confidence: 'derived-from-levels' };
  return { value: tags.building === 'garage' || tags.building === 'shed' ? 3 : 8.5, confidence: 'estimated-default' };
}
export function parseMeters(value, fallback) {
  const m = String(value ?? '').match(/[\\d.]+/);
  return m ? Number(m[0]) : fallback;
}
export function tileKey(x, y) { return String(x) + '_' + String(y); }
export function distance2(a, b) { const dx = a.x - b.x, dz = a.z - b.z; return dx*dx + dz*dz; }

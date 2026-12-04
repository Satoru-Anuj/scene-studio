/* Real places: geocoding + real elevation (AWS open Terrain Tiles, Terrarium encoding). */
const cache = new Map();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export async function geocode(q) {
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q));
    const j = await r.json();
    if (j && j[0]) return { lat: +j[0].lat, lon: +j[0].lon, name: j[0].name || j[0].display_name.split(',')[0], label: j[0].display_name.split(',').slice(0, 3).join(',') };
  } catch (e) { /* fall through to the second geocoder */ }
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(q));
    const j = await r.json(), p = j.results && j.results[0];
    if (p) return { lat: p.latitude, lon: p.longitude, name: p.name, label: [p.name, p.admin1, p.country].filter(Boolean).join(', ') };
  } catch (e) { /* ignore */ }
  throw new Error('place not found');
}

export function placeName(prompt) {
  const s = prompt.replace(/^(show me|take me to|fly to|visit|real place:?|place:?)\s+/i, '')
    .replace(/\s+(at|during|in the|in a|under|with|after|before|on a|on an|in light|in heavy|in thick|in fog|in foggy|in rain|in snow|in mist|\d{1,2}(:\d\d)?\s?(am|pm)|sunrise|sunset|dawn|dusk|midnight|night|storm|cinematic)\b.*$/i, '').trim();
  return s || prompt;
}

export function placeRecipe(g) {
  const a = Math.abs(g.lat), trop = a < 23, bor = a > 55;
  const palette = trop ? { sand: '#eadfb4', grass: '#5aa44a', forest: '#2f8a3e', rock: '#8a8478', snow: '#f2f2f2' }
    : bor ? { sand: '#cfc7b0', grass: '#6f8f5a', forest: '#3d5f45', rock: '#7a7d80', snow: '#f4f8ff' }
    : { sand: '#dccf9d', grass: '#6a9a46', forest: '#3a6e36', rock: '#827d75', snow: '#f4f8ff' };
  return { name: g.name, tagline: g.label, place: { name: g.name, lat: g.lat, lon: g.lon, radius: 20, mpu: 8, exg: 1.4 }, terrain: { palette },
    veg: { type: trop ? 'round' : 'pine', density: 0.8, color: trop ? '#3a8f3a' : '#2f6a35' }, water: { deep: '#0a3f55', shallow: '#3bbfb0' }, sky: { fog: 0.0012 } };
}

/* Downloads and stitches the elevation tiles around a place into one height grid (metres). */
export async function fetchGrid(pl, onProgress) {
  const key = [pl.lat.toFixed(3), pl.lon.toFixed(3), pl.radius, pl.mpu, pl.exg].join('|');
  if (cache.has(key)) return cache.get(key);
  const cosl = Math.cos(pl.lat * Math.PI / 180), R = pl.radius * 1000;
  const z = clamp(Math.round(Math.log2(156543.034 * cosl / Math.max(R / 500, 12))), 5, 13);
  const n = 256 * Math.pow(2, z), mpp = 156543.034 * cosl / Math.pow(2, z), half = R / mpp, latr = pl.lat * Math.PI / 180, maxT = Math.pow(2, z) - 1;
  const cx = (pl.lon + 180) / 360 * n, cy = (1 - Math.log(Math.tan(latr) + 1 / Math.cos(latr)) / Math.PI) / 2 * n;
  const tx0 = clamp(Math.floor((cx - half) / 256), 0, maxT), tx1 = clamp(Math.floor((cx + half) / 256), 0, maxT);
  const ty0 = clamp(Math.floor((cy - half) / 256), 0, maxT), ty1 = clamp(Math.floor((cy + half) / 256), 0, maxT);
  const W = (tx1 - tx0 + 1) * 256, Hh = (ty1 - ty0 + 1) * 256, data = new Float32Array(W * Hh), jobs = [];
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push([tx, ty]);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d', { willReadFrequently: true });
  let next = 0, done = 0, ok = 0;
  const run = async () => {
    while (next < jobs.length) {
      const [tx, ty] = jobs[next++], url = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + z + '/' + tx + '/' + ty + '.png';
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
          const bmp = await createImageBitmap(await r.blob());
          g.clearRect(0, 0, 256, 256); g.drawImage(bmp, 0, 0); const d = g.getImageData(0, 0, 256, 256).data, ox = (tx - tx0) * 256, oy = (ty - ty0) * 256;
          for (let i = 0; i < 65536; i++) data[(oy + (i >> 8)) * W + ox + (i & 255)] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
          ok++; break;
        } catch (e) { /* retry once, then leave this tile as sea level */ }
      }
      done++; if (onProgress) onProgress(Math.round(done / jobs.length * 100));
    }
  };
  await Promise.all([run(), run(), run(), run(), run(), run()]);
  if (!ok) throw new Error('elevation server unreachable');
  const grid = { data, w: W, h: Hh, ccx: cx - tx0 * 256, ccy: cy - ty0 * 256, sx: mpp / pl.mpu };
  cache.set(key, grid); return grid;
}
/* World recipe: defaults, presets, validation, offline interpreter, AI system prompt */
import { LIB } from './lib.js';
export const PROP_TYPES = ['cabin', 'tower', 'lighthouse', 'crystal', 'rock', 'ruin', 'lantern'];
export const VEG_TYPES = ['pine', 'spruce', 'round', 'palm', 'cactus', 'none'];
const SHAPES = ['box', 'sphere', 'cylinder', 'cone', 'pyramid', 'torus'];

export const DEFAULT = {
  name: 'Pine Island', tagline: 'A quiet island at golden hour', seed: 7, style: 'smooth', atmosphere: 1,
  terrain: { amp: 95, freq: 0.011, island: 1, base: -7, rough: 1, ridged: 0, terrace: 0, craters: 0, craterSize: 1, treeLine: 14, snowLine: 30,
    palette: { sand: '#d9c690', grass: '#4d8a38', forest: '#2f6a2c', rock: '#7b7871', snow: '#f3f6f8' } },
  water: { level: 0, deep: '#06303f', shallow: '#1f8d98' },
  veg: { type: 'pine', density: 0.8, color: '#3d7a35' },
  props: [{ type: 'cabin', count: 2 }, { type: 'lantern', count: 6 }],
  builds: [], space: { earth: false, stars: 1 },
  sky: { time: 15.5, auto: true, storm: 0, cloud: 0.45, fog: 0.003, wind: 1, rain: 1 },
  post: { bloom: 0.35, vignette: 0.35, grain: 0.03, aberration: 0.0015, saturation: 1.12, contrast: 1.06, exposure: 0.55 },
};

export const PRESETS = {
  'Matterhorn': { name: 'Matterhorn', tagline: 'The Swiss Alps at first light', seed: 11, place: { name: 'Matterhorn, Switzerland', lat: 45.9763, lon: 7.6586, radius: 14, mpu: 6, exg: 1.3, treeM: 2200, snowM: 3000 },
    terrain: { rough: 1.2, palette: { sand: '#bdb5a2', grass: '#6f9a4a', forest: '#2f5f3a', rock: '#86827a', snow: '#f6f9ff' } }, water: { deep: '#14465a', shallow: '#4fb5b0' },
    veg: { type: 'pine', density: 0.9, color: '#2b5e37' }, sky: { time: 7.4, auto: false, storm: 0, cloud: 0.35, fog: 0.0013, wind: 0.6 }, post: { bloom: 0.45, vignette: 0.35, saturation: 1.15, contrast: 1.1, exposure: 0.62 } },
  'Mount Fuji': { name: 'Mount Fuji', tagline: 'A perfect cone above the Japanese forests', seed: 23, place: { name: 'Mount Fuji, Japan', lat: 35.3606, lon: 138.7274, radius: 24, mpu: 9, exg: 1.5, treeM: 2400, snowM: 3100 },
    terrain: { palette: { sand: '#8a8576', grass: '#5f8f43', forest: '#2f5f38', rock: '#5b5650', snow: '#f4f6fb' } }, water: { deep: '#0b3d5a', shallow: '#3da6b4' },
    veg: { type: 'pine', density: 0.9, color: '#2a5a35' }, sky: { time: 17.3, auto: false, storm: 0, cloud: 0.4, fog: 0.0013, wind: 0.5 }, post: { bloom: 0.55, vignette: 0.4, saturation: 1.2, contrast: 1.1, exposure: 0.6 } },
  'Grand Canyon': { name: 'Grand Canyon', tagline: 'Two billion years of rock in the evening sun', seed: 31, place: { name: 'Grand Canyon, USA', lat: 36.1069, lon: -112.1129, radius: 24, mpu: 9, exg: 1.5, treeM: 2300, snowM: 9000 },
    terrain: { palette: { sand: '#d9b583', grass: '#b79b62', forest: '#7f8a4c', rock: '#b0643b', snow: '#e9dcc8' } }, water: { deep: '#3a6a60', shallow: '#6fb8a8' },
    veg: { type: 'round', density: 0.25, color: '#7d8a4a' }, sky: { time: 17.6, auto: false, storm: 0, cloud: 0.15, fog: 0.001, wind: 0.4 }, post: { bloom: 0.5, saturation: 1.25, contrast: 1.12, exposure: 0.6 } },
  'Lofoten': { name: 'Lofoten', tagline: 'Arctic peaks straight out of the sea', seed: 47, place: { name: 'Lofoten, Norway', lat: 68.2, lon: 13.6, radius: 28, mpu: 9, exg: 1.5, treeM: 300, snowM: 900 },
    terrain: { palette: { sand: '#cfc7b0', grass: '#6d8a55', forest: '#3e5e44', rock: '#6f7478', snow: '#f2f6fa' } }, water: { deep: '#0a3550', shallow: '#3aa8b0' },
    veg: { type: 'round', density: 0.3, color: '#5a8a4a' }, sky: { time: 20, auto: false, storm: 0, cloud: 0.5, fog: 0.0016, wind: 1 }, post: { bloom: 0.5, vignette: 0.4, saturation: 1.05, contrast: 1.1, exposure: 0.62 } },
  'Santorini': { name: 'Santorini', tagline: 'A drowned volcano above the Aegean', seed: 53, place: { name: 'Santorini, Greece', lat: 36.4, lon: 25.43, radius: 14, mpu: 5, exg: 1.6, treeM: 600, snowM: 9000 },
    terrain: { palette: { sand: '#eadfc0', grass: '#b3a972', forest: '#8d9a5a', rock: '#8f8576', snow: '#eeeeee' } }, water: { deep: '#0a4a73', shallow: '#27b7c9' },
    veg: { type: 'round', density: 0.1, color: '#7a8f4a' }, sky: { time: 18, auto: false, storm: 0, cloud: 0.2, fog: 0.0011, wind: 0.6 }, post: { bloom: 0.5, saturation: 1.25, contrast: 1.1, exposure: 0.62 } },
  'Yosemite': { name: 'Yosemite', tagline: 'Granite walls over a pine valley', seed: 61, place: { name: 'Yosemite Valley, USA', lat: 37.7456, lon: -119.5936, radius: 18, mpu: 7, exg: 1.4, treeM: 3200, snowM: 3700 },
    terrain: { palette: { sand: '#d2c79b', grass: '#6a9a46', forest: '#2f5f36', rock: '#9a958c', snow: '#f4f8ff' } }, water: { deep: '#14506a', shallow: '#4fb8b0' },
    veg: { type: 'pine', density: 1, color: '#2a5c34' }, sky: { time: 8.2, auto: false, storm: 0, cloud: 0.3, fog: 0.0013, wind: 0.5 }, post: { bloom: 0.45, saturation: 1.15, contrast: 1.1, exposure: 0.62 } },
  'Dolomites': { name: 'Dolomites', tagline: 'Pale limestone towers over green meadows', seed: 67, place: { name: 'Dolomites, Italy', lat: 46.4102, lon: 11.844, radius: 18, mpu: 7, exg: 1.4, treeM: 2200, snowM: 3200 },
    terrain: { palette: { sand: '#cfc6b0', grass: '#78a24c', forest: '#35633a', rock: '#b8aea0', snow: '#f6f9ff' } }, water: { deep: '#14465a', shallow: '#4fb5b0' },
    veg: { type: 'pine', density: 0.9, color: '#2d6038' }, sky: { time: 7.2, auto: false, storm: 0, cloud: 0.35, fog: 0.0014, wind: 0.5 }, post: { bloom: 0.5, saturation: 1.2, contrast: 1.1, exposure: 0.62 } },
  'Mount Everest': { name: 'Mount Everest', tagline: 'The roof of the world at dawn', seed: 71, place: { name: 'Mount Everest, Nepal', lat: 27.9881, lon: 86.925, radius: 26, mpu: 14, exg: 1.2, treeM: 3800, snowM: 5200 },
    terrain: { palette: { sand: '#a89f8c', grass: '#8c8a64', forest: '#5d6b44', rock: '#6e6a64', snow: '#ffffff' } }, water: { deep: '#14465a', shallow: '#4fb5b0' },
    veg: { type: 'pine', density: 0.2, color: '#3a5f3a' }, sky: { time: 6.8, auto: false, storm: 0, cloud: 0.25, fog: 0.0011, wind: 0.8 }, post: { bloom: 0.55, vignette: 0.4, saturation: 1.1, contrast: 1.12, exposure: 0.65 } },
  'Sailing ship': { name: 'Voyage at 3:30', tagline: 'A galleon crosses turquoise shallows toward a distant island', seed: 17, builds: [{ lib: 'ship' }],
    terrain: { amp: 110, ridged: 0.45, treeLine: 15, snowLine: 34 }, water: { deep: '#0a4f66', shallow: '#2bd9c9' }, veg: { type: 'pine', density: 0.75 },
    props: [{ type: 'cabin', count: 2 }, { type: 'lantern', count: 6 }],
    sky: { time: 15.5, auto: false, storm: 0.3, cloud: 0.5, fog: 0.005, wind: 1.2, rain: 0.6 }, post: { bloom: 0.55, vignette: 0.4, saturation: 1.2, contrast: 1.1, exposure: 0.6 } },
  'Minecraft island': { name: 'Spruce Island', tagline: 'Afternoon rain over a blocky mountain island', seed: 42, style: 'blocky',
    terrain: { amp: 100, freq: 0.012, base: -8, rough: 0.7, ridged: 0.35, treeLine: 16, snowLine: 34, palette: { sand: '#e0cf8f', grass: '#5fa83a', forest: '#3f8a2e', rock: '#808080', snow: '#f4f8ff' } },
    water: { deep: '#0a4f66', shallow: '#2bd9c9' }, veg: { type: 'spruce', density: 0.8, color: '#2d6a35' },
    props: [{ type: 'cabin', count: 2 }, { type: 'lantern', count: 6 }],
    sky: { time: 15.5, auto: false, storm: 0.35, cloud: 0.65, fog: 0.0045, wind: 0.8, rain: 0.7 },
    post: { bloom: 0.5, vignette: 0.4, grain: 0.015, aberration: 0.0008, saturation: 1.2, contrast: 1.1, exposure: 0.6 } },
  'The Moon': { name: 'The Moon', tagline: 'Silence, craters and a blue Earth overhead', seed: 3, atmosphere: 0,
    terrain: { amp: 22, freq: 0.006, island: 0, base: 2, rough: 0.8, craters: 55, craterSize: 1.2, treeLine: 60, snowLine: 150,
      palette: { sand: '#9a9a9a', grass: '#8c8c8c', forest: '#7e7e7e', rock: '#707070', snow: '#b8b8b8' } },
    water: { level: -20 }, veg: { type: 'none' }, props: [{ type: 'rock', count: 14 }],
    builds: [
      { name: 'Lunar lander', at: [30, -20], scale: 1, parts: [
        { s: 'box', p: [0, 4, 0], z: [4, 2.6, 4], c: '#d9b24a' }, { s: 'box', p: [0, 6, 0], z: [3, 1.4, 3], c: '#bfbfbf' },
        { s: 'cylinder', p: [-2.6, 1.7, -2.6], r: [0, 0, 18], z: [0.35, 4, 0.35], c: '#9a9a9a' }, { s: 'cylinder', p: [2.6, 1.7, -2.6], r: [0, 0, -18], z: [0.35, 4, 0.35], c: '#9a9a9a' },
        { s: 'cylinder', p: [-2.6, 1.7, 2.6], r: [0, 0, 18], z: [0.35, 4, 0.35], c: '#9a9a9a' }, { s: 'cylinder', p: [2.6, 1.7, 2.6], r: [0, 0, -18], z: [0.35, 4, 0.35], c: '#9a9a9a' },
        { s: 'cylinder', p: [0, 0.8, 0], z: [1.6, 1.2, 1.6], c: '#555555' }, { s: 'box', p: [0, 4.2, 2.05], z: [1.2, 0.8, 0.1], c: '#9fe8ff', e: 1 }] },
      { name: 'Flag', at: [24, -24], parts: [{ s: 'cylinder', p: [0, 3, 0], z: [0.15, 6, 0.15], c: '#cccccc' }, { s: 'box', p: [1.2, 5, 0], z: [2.4, 1.5, 0.1], c: '#e8e8e8' }] }],
    space: { earth: true, stars: 1 }, sky: { time: 10, auto: false, storm: 0, cloud: 0, fog: 0, wind: 0 },
    post: { bloom: 0.5, vignette: 0.45, grain: 0.04, aberration: 0.002, saturation: 0.9, contrast: 1.25, exposure: 0.55 } },
  'Tropical paradise': { name: 'Tropical Paradise', tagline: 'Turquoise water, white sand, one lonely lighthouse', seed: 21,
    terrain: { amp: 45, base: -6, treeLine: 9, snowLine: 80, palette: { sand: '#f2e2b0', grass: '#58b04a', forest: '#2f8f3d', rock: '#8a8478', snow: '#f0f0f0' } },
    water: { deep: '#04506a', shallow: '#2fd3c9' }, veg: { type: 'palm', density: 0.6, color: '#46a83c' },
    props: [{ type: 'cabin', count: 3 }, { type: 'lighthouse', count: 1 }, { type: 'lantern', count: 4 }],
    sky: { time: 14, cloud: 0.25, fog: 0.002 }, post: { bloom: 0.4, saturation: 1.3 } },
  'Arctic peaks': { name: 'Arctic Peaks', tagline: 'Frozen ridges under a pale sun', seed: 33,
    terrain: { amp: 115, ridged: 0.6, treeLine: 10, snowLine: 14, palette: { sand: '#cfe3ef', grass: '#dfe9f0', forest: '#b8ccd8', rock: '#7d8794', snow: '#ffffff' } },
    water: { deep: '#0a2a44', shallow: '#5fa8c8' }, veg: { type: 'pine', density: 0.5, color: '#2c5a54' },
    props: [{ type: 'cabin', count: 2 }, { type: 'lantern', count: 6 }], sky: { time: 10, cloud: 0.6, fog: 0.006 }, post: { saturation: 0.9, exposure: 0.6 } },
  'Desert dunes': { name: 'Desert Dunes', tagline: 'Ruins half-buried in a hot wind', seed: 5,
    terrain: { amp: 50, freq: 0.008, island: 0.3, base: -3, rough: 0.6, treeLine: 40, snowLine: 120, palette: { sand: '#e3b46a', grass: '#d9a05a', forest: '#c78b4a', rock: '#9b6a45', snow: '#e8c890' } },
    water: { level: -1.5, deep: '#0b5560', shallow: '#3cc7b5' }, veg: { type: 'cactus', density: 0.12, color: '#4f8a4a' },
    props: [{ type: 'ruin', count: 2 }, { type: 'rock', count: 12 }], sky: { time: 17.5, cloud: 0.1, fog: 0.004 }, post: { bloom: 0.45, saturation: 1.2, contrast: 1.1 } },
  'Alien crystals': { name: 'Alien Crystal Coast', tagline: 'Something down here is glowing', seed: 88,
    terrain: { amp: 85, ridged: 0.8, terrace: 4, treeLine: 12, snowLine: 40, palette: { sand: '#2a1b4d', grass: '#4a2a8a', forest: '#2b1a6a', rock: '#1a1233', snow: '#ff7ad9' } },
    water: { deep: '#12043a', shallow: '#7a2cff' }, veg: { type: 'round', density: 0.3, color: '#19e6c6' },
    props: [{ type: 'crystal', count: 14 }, { type: 'rock', count: 6 }], sky: { time: 23, auto: false, cloud: 0.3, fog: 0.005 },
    post: { bloom: 1.1, aberration: 0.004, saturation: 1.4, exposure: 0.8 } },
  'Storm coast': { name: 'Storm Coast', tagline: 'The lighthouse is the only thing holding on', seed: 14,
    terrain: { amp: 70, island: 0.8, rough: 1.3 }, veg: { type: 'pine', density: 0.5 },
    props: [{ type: 'lighthouse', count: 1 }, { type: 'cabin', count: 2 }, { type: 'lantern', count: 4 }],
    sky: { time: 17, auto: false, storm: 1, cloud: 0.9, fog: 0.005, wind: 2.2, rain: 1 }, post: { vignette: 0.5, saturation: 0.85 } },
  'Autumn valley': { name: 'Autumn Valley', tagline: 'First light on a village that smells of woodsmoke', seed: 61,
    terrain: { amp: 60, palette: { grass: '#b07a2a', forest: '#8a4a1c', sand: '#cdb27a' } }, veg: { type: 'round', density: 1, color: '#d9822b' },
    props: [{ type: 'cabin', count: 3 }, { type: 'tower', count: 1 }, { type: 'lantern', count: 6 }],
    sky: { time: 7.2, auto: false, cloud: 0.4, fog: 0.007 }, post: { bloom: 0.5, saturation: 1.2 } },
};

const PROMPTS = ['a Minecraft island with spruce cabins in light rain at 3:30 PM', 'the Moon with craters and a blue Earth in the sky', 'a lonely lighthouse on a stormy cliff at dusk',
  'a glowing crystal canyon on an alien moon', 'a snowy pine valley with cabins at night', 'ancient desert ruins under a blood-red sunset',
  'a cyberpunk neon island under heavy rain', 'a blocky Minecraft desert with a pyramid at sunset'];
export const randomPrompt = () => PROMPTS[Math.floor(Math.random() * PROMPTS.length)];

export function deep(a, b) {
  if (Array.isArray(b)) return b.map(x => x);
  if (b && typeof b === 'object') { const o = { ...(a && typeof a === 'object' && !Array.isArray(a) ? a : {}) }; for (const k in b) o[k] = deep(o[k], b[k]); return o; }
  return b === undefined ? a : b;
}
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const vec = (a, d, lo, hi) => [0, 1, 2].map(i => num(Array.isArray(a) ? a[i] : undefined, lo, hi, d[i]));

export function sanitize(raw) { return withPlace(raw, sanitizeBase(raw)); }
function sanitizeBase(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, t = r.terrain || {}, p = t.palette || {}, w = r.water || {}, v = r.veg || {}, s = r.sky || {}, o = r.post || {}, sc = r.space || {};
  const D = DEFAULT, DT = D.terrain, DP = DT.palette;
  let total = 0;
  const props = (Array.isArray(r.props) ? r.props : D.props).filter(x => x && PROP_TYPES.includes(x.type)).slice(0, 8).map(x => {
    const c = Math.min(Math.round(num(x.count, 1, 12, 2)), Math.max(0, 40 - total)); total += c; return { type: x.type, count: c, color: hex(x.color, '') };
  }).filter(x => x.count > 0);
  const builds = (Array.isArray(r.builds) ? r.builds : []).slice(0, 6).map(b0 => { const lb = b0 && LIB[b0.lib] ? LIB[b0.lib]() : null; return lb ? { ...lb, ...b0, parts: lb.parts } : b0; }).map(b => ({
    name: String((b && b.name) || 'build').slice(0, 30),
    at: b && Array.isArray(b.at) && b.at.length >= 2 ? [num(b.at[0], -220, 220, 0), num(b.at[1], -220, 220, 0)] : null,
    scale: num(b && b.scale, 0.2, 6, 1), float: !!(b && (b.float || /ship|boat|galleon|schooner|yacht|canoe|raft/i.test(String(b.name || '')))), rot: num(b && b.rot, -360, 360, 0),
    parts: (b && Array.isArray(b.parts) ? b.parts : []).slice(0, 80).filter(Boolean).map(q => ({
      s: SHAPES.includes(q.s) ? q.s : 'box', p: vec(q.p, [0, 0, 0], -200, 200), r: vec(q.r, [0, 0, 0], -360, 360), z: vec(q.z, [1, 1, 1], 0.05, 120), c: hex(q.c, '#b0b0b0'), e: num(q.e, 0, 4, 0) })),
  })).filter(b => b.parts.length);
  const treeLine = num(t.treeLine, 3, 60, DT.treeLine);
  return {
    name: String(r.name || 'Untitled World').slice(0, 48), tagline: String(r.tagline || '').slice(0, 90),
    seed: Math.round(num(r.seed, 1, 99999, D.seed)), style: r.style === 'blocky' ? 'blocky' : 'smooth', atmosphere: num(r.atmosphere, 0, 1, 1),
    terrain: { amp: num(t.amp, 5, 160, DT.amp), freq: num(t.freq, 0.004, 0.03, DT.freq), island: num(t.island, 0, 1, DT.island), base: num(t.base, -30, 15, DT.base),
      rough: num(t.rough, 0, 2.5, DT.rough), ridged: num(t.ridged, 0, 1, 0), terrace: num(t.terrace, 0, 12, 0), craters: Math.round(num(t.craters, 0, 80, 0)), craterSize: num(t.craterSize, 0.3, 3, 1),
      treeLine, snowLine: Math.max(num(t.snowLine, 5, 150, DT.snowLine), treeLine + 4),
      palette: { sand: hex(p.sand, DP.sand), grass: hex(p.grass, DP.grass), forest: hex(p.forest, DP.forest), rock: hex(p.rock, DP.rock), snow: hex(p.snow, DP.snow) } },
    water: { level: num(w.level, -20, 6, 0), deep: hex(w.deep, D.water.deep), shallow: hex(w.shallow, D.water.shallow) },
    veg: { type: VEG_TYPES.includes(v.type) ? v.type : 'pine', density: num(v.density, 0, 1, 0.6), color: hex(v.color, D.veg.color) },
    props, builds, space: { earth: !!sc.earth, stars: num(sc.stars, 0, 1, 1) },
    sky: { time: num(s.time, 0, 24, 15.5), auto: !!s.auto, storm: num(s.storm, 0, 1, 0), cloud: num(s.cloud, 0, 1, 0.4), fog: num(s.fog, 0, 0.02, 0.003), wind: num(s.wind, 0, 3, 1), rain: num(s.rain, 0, 1, 1) },
    post: { bloom: num(o.bloom, 0, 2, 0.35), vignette: num(o.vignette, 0, 1, 0.35), grain: num(o.grain, 0, 0.2, 0.03), aberration: num(o.aberration, 0, 0.01, 0.0015),
      saturation: num(o.saturation, 0, 2, 1.1), contrast: num(o.contrast, 0.5, 1.5, 1.05), exposure: num(o.exposure, 0.1, 2, 0.55) },
  };
}

/* ---------- offline interpreter (no API key needed) ---------- */
export function localInterpret(prompt) {
  const p = prompt.toLowerCase(), has = (...w) => w.some(x => p.includes(x));
  let key = '';
  if (has('moon', 'lunar')) key = 'The Moon';
  else if (has('snow', 'arctic', 'ice', 'frozen', 'winter', 'glacier')) key = 'Arctic peaks';
  else if (has('desert', 'dune', 'sahara', 'canyon', 'mars', 'ruin')) key = 'Desert dunes';
  else if (has('alien', 'crystal', 'neon', 'cyber', 'fantasy', 'magic', 'glow')) key = 'Alien crystals';
  else if (has('tropical', 'beach', 'palm', 'paradise', 'lagoon')) key = 'Tropical paradise';
  else if (has('autumn', 'fall ', 'valley', 'harvest', 'village')) key = 'Autumn valley';
  else if (has('minecraft', 'blocky', 'voxel', 'spruce')) key = 'Minecraft island';
  else if (has('storm', 'thunder')) key = 'Storm coast';
  const sp = deep(DEFAULT, PRESETS[key] || {});
  let h = 0; for (const ch of prompt) h = (h * 31 + ch.charCodeAt(0)) % 99991;
  sp.seed = h || 7; sp.name = prompt.trim().slice(0, 40).replace(/^./, c => c.toUpperCase()); sp.tagline = key ? 'Built from the "' + key + '" template' : 'Built by the offline engine';
  if (has('minecraft', 'blocky', 'voxel', 'pixel')) { sp.style = 'blocky'; if (sp.veg.type === 'pine') sp.veg.type = 'spruce'; }
  if (has('mars')) { sp.terrain.palette = { sand: '#c1663a', grass: '#b25a30', forest: '#9a4a28', rock: '#7a3b22', snow: '#d9a58a' }; sp.sky.fog = 0.006; }
  const setT = t => { sp.sky.time = t; sp.sky.auto = false; };
  if (has('midnight', 'night')) setT(23); else if (has('dusk', 'sunset', 'evening')) setT(18.2); else if (has('dawn', 'sunrise', 'morning')) setT(6.8); else if (has('noon', 'midday')) setT(12);
  if (has('3:30', '3.30', 'afternoon')) setT(15.5);
  const tm = p.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/); if (tm) { const hr = (+tm[1]) % 12 + (tm[3] === 'pm' ? 12 : 0); setT(hr + (+tm[2] || 0) / 60); }
  if (has('partly cloudy')) sp.sky.cloud = 0.5; else if (has('clear sky', 'cloudless')) sp.sky.cloud = 0.1; else if (has('overcast')) sp.sky.cloud = 0.9;
  const addB = (lib, o) => { sp.builds = [...(sp.builds || []), { lib, ...o }]; };
  if (has('ship', 'sailing', 'galleon', 'boat', 'pirate', 'schooner')) addB('ship');
  if (has('rocket', 'spaceship', 'shuttle')) addB('rocket', { at: [20, -30] });
  if (has('windmill')) addB('windmill'); if (has('castle', 'fortress')) addB('castle');
  if (/(gentle|light|soft|misty|drizzle|mist)[a-z, ]{0,12}rain|drizzle/.test(p)) { sp.sky.storm = 0.35; sp.sky.cloud = 0.6; sp.sky.rain = 0.7; sp.sky.fog = Math.max(sp.sky.fog, 0.0045); }
  else if (has('storm', 'rain', 'thunder', 'lightning')) { sp.sky.storm = 1; sp.sky.cloud = 0.9; sp.sky.rain = 1; sp.sky.wind = 2; }
  if (has('fog', 'mist', 'haze')) sp.sky.fog = 0.009;
  if (has('mountain', 'alps', 'peak')) { sp.terrain.amp = 125; sp.terrain.ridged = 0.5; }
  if (has('flat', 'plain', 'meadow')) sp.terrain.amp = 30;
  const add = (type, count) => { if (!sp.props.some(x => x.type === type)) sp.props.push({ type, count }); };
  if (has('lighthouse')) add('lighthouse', 1); if (has('castle', 'tower')) add('tower', 1); if (has('ruin', 'temple')) add('ruin', 2);
  if (has('village', 'town', 'cabin', 'house')) add('cabin', 4); if (has('crystal')) add('crystal', 10);
  if (has('cinematic', 'film', 'movie')) { sp.post.bloom = 0.6; sp.post.vignette = 0.5; sp.post.grain = 0.05; }
  return sp;
}

/* ---------- AI system prompt ---------- */
export const SYS = `You are the world designer for a real-time 3D engine that can build ANY scene: islands, forests, deserts, cities, planets, the Moon, fantasy lands. Reply with ONLY one JSON object (no markdown). Make palette, lighting, props and structures match the described mood and look.
Schema (all fields optional, fill many):
{"name":"short title","tagline":"one evocative line","seed":1-99999,
"style":"smooth|blocky" (blocky = Minecraft-style cube terrain, use it whenever the user mentions Minecraft, blocks, voxels or pixels),
"atmosphere":0-1 (1 = normal sky; 0 = AIRLESS world such as the Moon or an asteroid: black sky, no fog, no clouds, hard shadows),
"terrain":{"amp":5-160 height,"freq":0.004-0.03 (lower = broader),"island":0-1 (1 = island surrounded by sea, 0 = continuous land),"base":-30..15 (-7 typical),"rough":0-2.5,"ridged":0-1,"terrace":0-12,"craters":0-80,"craterSize":0.3-3,"treeLine":3-60,"snowLine":5-150 (> treeLine+4),
 "palette":{"sand":"#hex","grass":"#hex","forest":"#hex","rock":"#hex","snow":"#hex"}},
"water":{"level":-20..6 (-20 removes water),"deep":"#hex","shallow":"#hex"},
"veg":{"type":"pine|spruce|round|palm|cactus|none","density":0-1,"color":"#hex"},
"props":[{"type":"cabin|tower|lighthouse|crystal|rock|ruin|lantern","count":1-12,"color":"#hex (crystal only)"}],
"builds":[{"name":"...","at":[x,z] optional within +-200,"scale":0.2-6,"parts":[{"s":"box|sphere|cylinder|cone|pyramid|torus","p":[x,y,z] meters from the build base (y up, 0 = ground),"r":[degX,degY,degZ],"z":[sizeX,sizeY,sizeZ] meters (cylinder/cone/sphere: X and Z are diameters),"c":"#hex","e":0-4 glow strength, optional}]}],
"space":{"earth":true shows planet Earth in the sky,"stars":0-1},
"place":{"name":"Matterhorn, Switzerland","lat":45.9763,"lon":7.6586,"radius":4-60 (km half-width, default 20),"mpu":2-40 (meters per world unit, default 8),"exg":0.5-3 (height exaggeration, default 1.4),"treeM":optional tree line in meters,"snowM":optional snow line in meters},
REAL PLACES: if the description names a real-world location (city, mountain, canyon, coast, island, national park), include "place" with accurate latitude and longitude of its most recognizable point. The engine then downloads real elevation data for that area, so choose palette, veg (type and color), water colors and weather to fit that region's real climate and season. Omit builds and props for real places.
Extra build fields: "lib":"ship|rocket|windmill|castle" uses a detailed ready-made model (ALWAYS prefer lib for ships, boats, rockets, windmills and castles; you may still set "at","scale","rot"). "float":true places a build on the water surface and makes it bob (ships, boats). "rot":yaw degrees.
"sky":{"time":0-24 (6 sunrise, 12 noon, 15.5 = 3:30 PM, 18 sunset, 23 night),"auto":false freezes time,"storm":0-1 (0.2-0.4 light rain, 0.6+ thunderstorm with lightning),"cloud":0-1,"fog":0-0.02,"wind":0-3,"rain":0-1},
"post":{"bloom":0-2,"vignette":0-1,"grain":0-0.2,"aberration":0-0.01,"saturation":0-2,"contrast":0.5-1.5,"exposure":0.3-1.2}}
Rules: hex colors only. Use "builds" for anything that is not a standard prop (rocket, castle, spaceship, bridge, pyramid, windmill, statue, houses, city blocks, ships). Compose recognizable structures from 10-60 parts, up to 6 builds. A cabin is about 5 m wide, a person about 1.8 m. Water level 0 with base near -7 makes an island. Night scenes: time 22-24, auto false, add lanterns, cabins, crystals or glowing parts (e) for light. For the Moon: atmosphere 0, island 0, base 2, grey palette, craters 40-70, water level -20, veg none, space.earth true, sky.cloud 0 and fog 0. Keep total prop count under 30. For any ship, boat or sailing vessel use a build with "lib":"ship" (it floats, has sails and rigging lanterns). Ship scenes usually need: island 1, shallow water "#2bd9c9", deep water "#0a4f66", cabins and lanterns as props when requested, light rain storm 0.3, cloud 0.5, time 15.5 for 3:30 PM.`;
/* Real-place recipes: coordinates + climate-derived tree and snow lines. */
function withPlace(raw, o) {
  const p = raw && raw.place; if (!p || typeof p !== 'object') return o;
  const lat = num(p.lat, -85, 85, NaN), lon = num(p.lon, -180, 180, NaN); if (!Number.isFinite(lat) || !Number.isFinite(lon)) return o;
  const mpu = num(p.mpu, 2, 40, 8), exg = num(p.exg, 0.5, 3, 1.4), k = exg / mpu, a = Math.abs(lat);
  const treeM = num(p.treeM, 100, 6000, Math.max(250, 4100 - 3700 * Math.pow(Math.min(a, 70) / 70, 1.3))), snowM = num(p.snowM, 200, 9000, treeM + 800);
  o.place = { name: String(p.name || o.name).slice(0, 60), lat, lon, radius: num(p.radius, 4, 60, 20), mpu, exg, treeM, snowM };
  o.style = 'smooth'; o.water.level = 0; o.atmosphere = 1;
  o.terrain.treeLine = Math.min(4000, Math.max(3, treeM * k)); o.terrain.snowLine = Math.min(5000, Math.max(o.terrain.treeLine + 4, snowM * k));
  if (!(raw.sky && raw.sky.fog != null)) o.sky.fog = 0.0012;
  return o;
}
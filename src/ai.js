/* World recipe: defaults, presets, validation, offline interpreter, Gemini call */
export const PROP_TYPES = ['cabin', 'tower', 'lighthouse', 'crystal', 'rock', 'ruin', 'lantern'];
export const VEG_TYPES = ['pine', 'round', 'palm', 'cactus', 'none'];

export const DEFAULT = {
  name: 'Pine Island', tagline: 'A quiet island at golden hour', seed: 7,
  terrain: { amp: 95, freq: 0.011, island: 1, base: -7, rough: 1, ridged: 0, terrace: 0, treeLine: 14, snowLine: 30,
    palette: { sand: '#d9c690', grass: '#4d8a38', forest: '#2f6a2c', rock: '#7b7871', snow: '#f3f6f8' } },
  water: { level: 0, deep: '#06303f', shallow: '#1f8d98' },
  veg: { type: 'pine', density: 0.8, color: '#3d7a35' },
  props: [{ type: 'cabin', count: 2 }, { type: 'lantern', count: 6 }],
  sky: { time: 15.5, auto: true, storm: 0, cloud: 0.45, fog: 0.003, wind: 1, rain: 1 },
  post: { bloom: 0.35, vignette: 0.35, grain: 0.03, aberration: 0.0015, saturation: 1.12, contrast: 1.06, exposure: 0.55 },
};

export const PRESETS = {
  'Tropical paradise': { name: 'Tropical Paradise', tagline: 'Turquoise water, white sand, one lonely lighthouse', seed: 21,
    terrain: { amp: 45, base: -6, treeLine: 9, snowLine: 80, palette: { sand: '#f2e2b0', grass: '#58b04a', forest: '#2f8f3d', rock: '#8a8478', snow: '#f0f0f0' } },
    water: { deep: '#04506a', shallow: '#2fd3c9' }, veg: { type: 'palm', density: 0.6, color: '#46a83c' },
    props: [{ type: 'cabin', count: 3 }, { type: 'lighthouse', count: 1 }, { type: 'lantern', count: 4 }],
    sky: { time: 14, cloud: 0.25, fog: 0.002 }, post: { bloom: 0.4, saturation: 1.3 } },
  'Arctic peaks': { name: 'Arctic Peaks', tagline: 'Frozen ridges under a pale sun', seed: 33,
    terrain: { amp: 115, ridged: 0.6, treeLine: 10, snowLine: 12, palette: { sand: '#cfe3ef', grass: '#dfe9f0', forest: '#b8ccd8', rock: '#7d8794', snow: '#ffffff' } },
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

const PROMPTS = ['a lonely lighthouse on a stormy cliff at dusk', 'a glowing crystal canyon on an alien moon', 'a snowy pine valley with cabins at night',
  'a tropical lagoon with palm trees at sunrise', 'ancient desert ruins under a blood-red sunset', 'a foggy autumn village in the mountains',
  'a cyberpunk neon island under heavy rain', 'a calm golden-hour archipelago with tall peaks'];
export const randomPrompt = () => PROMPTS[Math.floor(Math.random() * PROMPTS.length)];

export function deep(a, b) {
  if (Array.isArray(b)) return b.map(x => x);
  if (b && typeof b === 'object') { const o = { ...(a && typeof a === 'object' && !Array.isArray(a) ? a : {}) }; for (const k in b) o[k] = deep(o[k], b[k]); return o; }
  return b === undefined ? a : b;
}
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);

export function sanitize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, t = r.terrain || {}, p = t.palette || {}, w = r.water || {}, v = r.veg || {}, s = r.sky || {}, o = r.post || {};
  const D = DEFAULT, DT = D.terrain, DP = DT.palette;
  let total = 0;
  const props = (Array.isArray(r.props) ? r.props : D.props).filter(x => x && PROP_TYPES.includes(x.type)).slice(0, 8).map(x => {
    const c = Math.min(Math.round(num(x.count, 1, 12, 2)), Math.max(0, 40 - total)); total += c; return { type: x.type, count: c, color: hex(x.color, '') };
  }).filter(x => x.count > 0);
  const treeLine = num(t.treeLine, 3, 60, DT.treeLine);
  return {
    name: String(r.name || 'Untitled World').slice(0, 48), tagline: String(r.tagline || '').slice(0, 90),
    seed: Math.round(num(r.seed, 1, 99999, D.seed)),
    terrain: { amp: num(t.amp, 10, 160, DT.amp), freq: num(t.freq, 0.004, 0.03, DT.freq), island: num(t.island, 0, 1, DT.island), base: num(t.base, -30, 15, DT.base),
      rough: num(t.rough, 0, 2.5, DT.rough), ridged: num(t.ridged, 0, 1, 0), terrace: num(t.terrace, 0, 12, 0), treeLine,
      snowLine: Math.max(num(t.snowLine, 5, 150, DT.snowLine), treeLine + 4),
      palette: { sand: hex(p.sand, DP.sand), grass: hex(p.grass, DP.grass), forest: hex(p.forest, DP.forest), rock: hex(p.rock, DP.rock), snow: hex(p.snow, DP.snow) } },
    water: { level: num(w.level, -20, 6, 0), deep: hex(w.deep, D.water.deep), shallow: hex(w.shallow, D.water.shallow) },
    veg: { type: VEG_TYPES.includes(v.type) ? v.type : 'pine', density: num(v.density, 0, 1, 0.6), color: hex(v.color, D.veg.color) },
    props,
    sky: { time: num(s.time, 0, 24, 15.5), auto: !!s.auto, storm: num(s.storm, 0, 1, 0), cloud: num(s.cloud, 0, 1, 0.4), fog: num(s.fog, 0, 0.02, 0.003), wind: num(s.wind, 0, 3, 1), rain: num(s.rain, 0, 1, 1) },
    post: { bloom: num(o.bloom, 0, 2, 0.35), vignette: num(o.vignette, 0, 1, 0.35), grain: num(o.grain, 0, 0.2, 0.03), aberration: num(o.aberration, 0, 0.01, 0.0015),
      saturation: num(o.saturation, 0, 2, 1.1), contrast: num(o.contrast, 0.5, 1.5, 1.05), exposure: num(o.exposure, 0.1, 2, 0.55) },
  };
}

/* ---------- offline interpreter (works with no API key) ---------- */
export function localInterpret(prompt) {
  const p = prompt.toLowerCase(), has = (...w) => w.some(x => p.includes(x));
  let key = '';
  if (has('snow', 'arctic', 'ice', 'frozen', 'winter', 'glacier')) key = 'Arctic peaks';
  else if (has('desert', 'dune', 'sahara', 'canyon', 'mars', 'ruin')) key = 'Desert dunes';
  else if (has('alien', 'crystal', 'neon', 'cyber', 'fantasy', 'magic', 'glow')) key = 'Alien crystals';
  else if (has('tropical', 'beach', 'palm', 'paradise', 'lagoon')) key = 'Tropical paradise';
  else if (has('autumn', 'fall ', 'valley', 'harvest', 'village')) key = 'Autumn valley';
  else if (has('storm', 'thunder', 'cliff')) key = 'Storm coast';
  const sp = deep(DEFAULT, PRESETS[key] || {});
  let h = 0; for (const ch of prompt) h = (h * 31 + ch.charCodeAt(0)) % 99991;
  sp.seed = h || 7; sp.name = prompt.trim().slice(0, 40).replace(/^./, c => c.toUpperCase()); sp.tagline = key ? 'Built from the "' + key + '" template' : 'Built by the offline engine';
  const setT = t => { sp.sky.time = t; sp.sky.auto = false; };
  if (has('midnight', 'night')) setT(23); else if (has('dusk', 'sunset', 'evening')) setT(18.2); else if (has('dawn', 'sunrise', 'morning')) setT(6.8); else if (has('noon', 'midday')) setT(12);
  if (has('storm', 'rain', 'thunder', 'lightning')) { sp.sky.storm = 1; sp.sky.cloud = 0.9; sp.sky.rain = 1; sp.sky.wind = 2; }
  if (has('fog', 'mist', 'haze')) sp.sky.fog = 0.009;
  if (has('mountain', 'alps', 'peak')) { sp.terrain.amp = 125; sp.terrain.ridged = 0.5; }
  if (has('flat', 'plain', 'meadow')) sp.terrain.amp = 30;
  const add = (type, count) => { if (!sp.props.some(x => x.type === type)) sp.props.push({ type, count }); };
  if (has('lighthouse')) add('lighthouse', 1); if (has('castle', 'tower')) add('tower', 1); if (has('ruin', 'temple')) add('ruin', 2);
  if (has('village', 'town', 'cabin', 'house')) add('cabin', 4); if (has('crystal')) add('crystal', 10);
  if (has('cinematic', 'film', 'movie')) { sp.post.bloom = 0.6; sp.post.vignette = 0.5; sp.post.grain = 0.05; }
  return sp;
}

/* ---------- Gemini ---------- */
const SYS = `You are the world designer for a real-time 3D scenery engine. Given a short description, reply with ONLY one JSON object (no markdown) describing the world. Be creative and make the palette, lighting and props match the description's mood.
Schema (all fields optional but fill as many as sensible):
{"name":"short title","tagline":"one evocative line","seed":1-99999,
"terrain":{"amp":10-160 mountain height,"freq":0.004-0.03 (lower = broader shapes),"island":0-1 (1 = island with sea around, 0 = continuous land),"base":-30..15 (sea-floor offset, -7 typical),"rough":0-2.5,"ridged":0-1 (sharp ridges),"terrace":0-12 (stepped mesas, 0 = off),"treeLine":3-60 height where grass ends,"snowLine":5-150 (> treeLine+4),
 "palette":{"sand":"#hex","grass":"#hex","forest":"#hex","rock":"#hex","snow":"#hex"}},
"water":{"level":-20..6,"deep":"#hex","shallow":"#hex"},
"veg":{"type":"pine|round|palm|cactus|none","density":0-1,"color":"#hex"},
"props":[{"type":"cabin|tower|lighthouse|crystal|rock|ruin|lantern","count":1-12,"color":"#hex (crystal only)"}],
"sky":{"time":0-24 (6 sunrise, 12 noon, 18 sunset, 23 night),"auto":false to freeze time,"storm":0-1,"cloud":0-1,"fog":0-0.02 (0.003 clear, 0.009 foggy),"wind":0-3,"rain":0-1},
"post":{"bloom":0-2,"vignette":0-1,"grain":0-0.2,"aberration":0-0.01,"saturation":0-2,"contrast":0.5-1.5,"exposure":0.3-1.2}}
Rules: use hex colors only. Water level 0 with base about -7 makes an island. Night scenes: time 22-24 and auto false, and add lanterns, cabins, crystals or a lighthouse for light. Storms: storm 1, cloud 0.9, fog 0.005+. Strong neon or alien scenes: bloom above 0.9. Keep total prop count under 30.`;

export async function askGemini(prompt, key, model) {
  const call = async m => {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYS }] }, contents: [{ role: 'user', parts: [{ text: 'World description: ' + prompt }] }], generationConfig: { temperature: 0.95, responseMimeType: 'application/json' } }),
    });
    const j = await r.json().catch(() => ({})); return { r, j };
  };
  let { r, j } = await call(model || 'gemini-3.7-flash');
  if (r.status === 404) ({ r, j } = await call('gemini-flash-latest'));
  if (!r.ok) throw new Error(r.status === 429 ? 'rate limit reached, wait a minute' : r.status === 400 || r.status === 403 ? 'key rejected: ' + ((j.error && j.error.message) || r.status) : (j.error && j.error.message) || 'HTTP ' + r.status);
  const txt = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(x => x.text || '').join('');
  if (!txt) throw new Error('empty AI reply');
  return JSON.parse(txt.replace(/```json|```/g, '').trim());
}
/* ---------- multi-provider support (OpenAI, Claude, OpenRouter, Gemini, custom) ---------- */
export function detectProvider(key) {
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('AIza')) return 'gemini';
  return 'openai';
}
const MODELS = { openai: 'gpt-5.2', anthropic: 'claude-haiku-5-5', openrouter: 'openrouter/auto', custom: '' };
const BASES = { openai: 'https://api.openai.com/v1', openrouter: 'https://openrouter.ai/api/v1' };
const errMsg = (r, j) => {
  const e = j && j.error ? (j.error.message || (typeof j.error === 'string' ? j.error : JSON.stringify(j.error))) : '';
  if (r.status === 401 || r.status === 403) return 'key rejected' + (e ? ' (' + e + ')' : '');
  if (r.status === 429) return 'rate limit reached or no credit left';
  return e || 'HTTP ' + r.status;
};
function pickJSON(txt) {
  txt = String(txt || '').replace(/```json|```/g, '').trim();
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('the AI did not return JSON');
  return JSON.parse(txt.slice(a, b + 1));
}
async function findModel(base, headers) {
  try {
    const r = await fetch(base + '/models', { headers }), j = await r.json();
    const ids = (j.data || []).map(m => m.id).filter(id => /gpt|chat|llama|deepseek|qwen|mistral|glm|claude|gemini/i.test(id) && !/embed|whisper|tts|audio|image|realtime|transcribe|moderation|search|dall|codex/i.test(id)).sort();
    const small = ids.filter(i => /mini|flash|haiku|small/i.test(i));
    return (small.length ? small : ids).slice(-1)[0] || '';
  } catch (e) { return ''; }
}
async function askClaude(prompt, key, model) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: model || MODELS.anthropic, max_tokens: 4096, system: SYS, messages: [{ role: 'user', content: 'World description: ' + prompt }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(errMsg(r, j));
  return pickJSON((j.content || []).map(x => x.text || '').join(''));
}
async function askOpenAI(prompt, key, prov, opt) {
  const base = (opt.base || BASES[prov] || BASES.openai).replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key };
  const call = async (m, json) => {
    const body = { model: m, messages: [{ role: 'system', content: SYS }, { role: 'user', content: 'World description: ' + prompt }] };
    if (json) body.response_format = { type: 'json_object' };
    const r = await fetch(base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(body) });
    return { r, j: await r.json().catch(() => ({})) };
  };
  const model = opt.model || MODELS[prov] || '';
  let { r, j } = await call(model, true);
  if (!r.ok && r.status === 400) ({ r, j } = await call(model, false));
  if (!r.ok && (r.status === 404 || r.status === 400)) {
    const alt = await findModel(base, headers);
    if (alt && alt !== model) { ({ r, j } = await call(alt, true)); if (!r.ok) ({ r, j } = await call(alt, false)); }
  }
  if (!r.ok) throw new Error(errMsg(r, j));
  return pickJSON((((j.choices || [])[0] || {}).message || {}).content);
}
export async function askAI(prompt, key, opt = {}) {
  const prov = opt.provider && opt.provider !== 'auto' ? opt.provider : detectProvider(key);
  try {
    if (prov === 'gemini') return await askGemini(prompt, key, opt.model);
    if (prov === 'anthropic') return await askClaude(prompt, key, opt.model);
    return await askOpenAI(prompt, key, prov, opt);
  } catch (e) {
    if (e instanceof TypeError) throw new Error('the request was blocked (network or CORS). Check the provider and base URL');
    throw e;
  }
}
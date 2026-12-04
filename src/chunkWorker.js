/* Generates chunk data off the main thread: heights, normals, colours and tree positions. */
import { makeInfHeight, makeRealHeight, hash } from './terrain.js';
let H = null, SP = null, PAL = null;
const CS = 64;
const s2l = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const rgb = hex => [1, 3, 5].map(i => s2l(parseInt(hex.slice(i, i + 2), 16) / 255));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function colorAt(h, slope, x, z, w, T, tint) {
  const r = h - w, n = hash(x * 3.1, z * 3.1); let c;
  if (r < 1.2) c = PAL.sand;
  else if (h < T.treeLine) c = mix(PAL.grass, PAL.forest, cl((r - 3) / 8, 0, 1));
  else if (h < T.snowLine) c = mix(PAL.rock, PAL.grass, cl((T.snowLine - 4 - h) / 8, 0, 0.6));
  else c = mix(PAL.snow, PAL.rock, cl((T.snowLine + 4 - h) / 4, 0, 1));
  if (slope > 0.22 && r >= 1.2) c = mix(c, PAL.rock, cl((slope - 0.22) * 5, 0, 1));
  let m = 0.9 + n * 0.2; if (tint && r >= 1.2 && h < T.treeLine) m *= 0.9;
  return [c[0] * m, c[1] * m, c[2] * m];
}

function chunk(m) {
  const { cx, cz, seg, trees, tf } = m, x0 = cx * CS, z0 = cz * CS, step = CS / seg, n = seg + 1, mw = seg + 3, T = SP.terrain, w = SP.water.level, V = SP.veg;
  const hs = new Float32Array(mw * mw);
  for (let j = 0; j < mw; j++) for (let i = 0; i < mw; i++) hs[j * mw + i] = H(x0 + (i - 1) * step, z0 + (j - 1) * step);
  const pos = new Float32Array(n * n * 3), nrm = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
  const tint = V.type !== 'none' && V.density > 0 && seg <= 10;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, c = (j + 1) * mw + (i + 1), h = hs[c], x = x0 + i * step, z = z0 + j * step;
    const dx = (hs[c - 1] - hs[c + 1]) / (2 * step), dz = (hs[c - mw] - hs[c + mw]) / (2 * step), il = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; nrm[k * 3] = dx * il; nrm[k * 3 + 1] = il; nrm[k * 3 + 2] = dz * il;
    col.set(colorAt(h, 1 - il, x, z, w, T, tint), k * 3);
  }
  let tr = new Float32Array(0);
  if (trees && V.type !== 'none' && V.density > 0) {
    const rnd = mulberry((cx * 73856093) ^ (cz * 19349663) ^ (SP.seed * 83492791)), target = Math.round((SP.place ? 150 : 64) * V.density * (tf || 1)), out = [];
    const lo = V.type === 'palm' ? w + 1 : w + 1.6, hi = V.type === 'palm' ? w + 6 : V.type === 'cactus' ? T.treeLine + 10 : T.treeLine + 1;
    for (let tries = 0; tries < target * 8 && out.length < target * 6; tries++) {
      const x = x0 + rnd() * CS, z = z0 + rnd() * CS, h = H(x, z);
      if (h < lo || h > hi || Math.abs(H(x + 1.5, z) - h) > 1.6 || Math.abs(H(x, z + 1.5) - h) > 1.6) continue;
      out.push(x, h, z, (0.8 + rnd() * 0.9) * (SP.place ? Math.min(1, Math.max(0.3, 26 / (SP.place.mpu * 9))) : 1), rnd() * 6.283, 0.75 + rnd() * 0.45);
      if (out.length >= target * 6) break;
    }
    tr = new Float32Array(out);
  }
  self.postMessage({ type: 'chunk', gen: m.gen, key: m.key, lod: m.lod, seg, pos, nrm, col, trees: tr }, [pos.buffer, nrm.buffer, col.buffer, tr.buffer]);
}

function hm(m) {
  const { cx, cz, half, res } = m, d = new Float32Array(res * res);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) d[j * res + i] = H(cx + (i / (res - 1) - 0.5) * 2 * half, cz + (j / (res - 1) - 0.5) * 2 * half);
  self.postMessage({ type: 'hmap', gen: m.gen, cx, cz, data: d }, [d.buffer]);
}

self.onmessage = e => {
  const m = e.data;
  if (m.type === 'init') { SP = m.spec; H = m.grid ? makeRealHeight(m.grid, SP) : makeInfHeight(SP); const p = SP.terrain.palette; PAL = { sand: rgb(p.sand), grass: rgb(p.grass), forest: rgb(p.forest), rock: rgb(p.rock), snow: rgb(p.snow) }; }
  else if (!H) return;
  else if (m.type === 'chunk') chunk(m);
  else if (m.type === 'hmap') hm(m);
};
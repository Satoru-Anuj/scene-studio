/* Shared by the main thread and the chunk worker: noise + infinite-world height function. */
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export function fbm(x, y) { let a = 0.5, s = 0, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
export function makeInfHeight(sp) {
  const T = sp.terrain, w = sp.water.level, off = sp.seed * 13.37;
  return (x, z) => {
    const c = fbm(x * 0.0034 + off, z * 0.0034 + off * 0.6);          // continents: where land and sea are
    const land = sm(0.40, 0.58, c);
    let e = fbm(x * T.freq + off, z * T.freq + off * 0.7);
    if (T.ridged > 0) e = lerp(e, 1 - Math.abs(2 * e - 1), T.ridged);
    const mount = e * e * T.amp * (0.35 + 0.65 * sm(0.5, 0.75, c));
    let h = lerp(w - 9, w + 3, land) + land * mount + fbm(x * 0.09 + off, z * 0.09) * 2.2 * T.rough;
    if (T.terrace > 0) h = lerp(h, Math.round(h / T.terrace) * T.terrace, 0.85);
    return h;
  };
}
/* Height function from a real elevation grid (metres) -> world units. */
export function makeRealHeight(g, sp) {
  const { data, w, h, ccx, ccy, sx } = g, k = (sp.place.exg || 1.4) / sp.place.mpu, off = sp.seed * 13.37, rough = sp.terrain.rough;
  const at = (i, j) => data[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))];
  return (x, z) => {
    const fx = x / sx + ccx, fz = z / sx + ccy, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const e = lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
    let hh = e * k;
    if (e > 1) hh += (fbm(x * 0.07 + off, z * 0.07) - 0.5) * 3.0 * rough + (fbm(x * 0.3 + off, z * 0.3) - 0.5) * 0.7;
    return hh;
  };
}
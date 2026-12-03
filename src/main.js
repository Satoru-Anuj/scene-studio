import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { initEffects } from './effects.js';
import { initExtras } from './extras.js';
import { DEFAULT, PRESETS, deep, sanitize, localInterpret, askGemini, askAI, randomPrompt } from './ai.js';

const $ = id => document.getElementById(id);
const B = THREE, lerp = B.MathUtils.lerp, clamp = B.MathUtils.clamp;

/* ---------- renderer / scene / camera ---------- */
const renderer = new B.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = B.PCFSoftShadowMap;
renderer.toneMapping = B.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new B.Scene();
scene.fog = new B.FogExp2(0xa8c8e8, 0.0035);
const camera = new B.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 6000);
camera.position.set(110, 45, 140);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 8, 0); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495; controls.maxDistance = 520; controls.autoRotateSpeed = 0.7;

/* ---------- sky, sun, stars ---------- */
const sky = new Sky(); sky.scale.setScalar(5000); scene.add(sky);
const sun = new B.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 1, far: 600 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
const hemi = new B.HemisphereLight(0xbcd8ff, 0x445533, 0.6); scene.add(hemi);
const sp0 = new Float32Array(2500 * 3);
for (let i = 0; i < 2500; i++) { const v = new B.Vector3().randomDirection(); v.y = Math.abs(v.y); sp0.set(v.multiplyScalar(3500).toArray(), i * 3); }
const starGeo = new B.BufferGeometry(); starGeo.setAttribute('position', new B.BufferAttribute(sp0, 3));
const stars = new B.Points(starGeo, new B.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
scene.add(stars);

/* ---------- noise + recipe-driven height function ---------- */
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v); }
function fbm(x, y) { let a = 0.5, s = 0, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
function makeHeight(sp) {
  const T = sp.terrain, off = sp.seed * 13.37;
  return (x, z) => {
    const d = Math.hypot(x, z) / 190, fall = lerp(1, clamp(1 - d * d, 0, 1), T.island);
    let e = fbm(x * T.freq + off, z * T.freq + off * 0.7);
    if (T.ridged > 0) e = lerp(e, 1 - Math.abs(2 * e - 1), T.ridged);
    let h = e * e * T.amp * fall + T.base + fbm(x * 0.09 + off, z * 0.09) * 2.2 * T.rough;
    if (T.terrace > 0) h = lerp(h, Math.round(h / T.terrace) * T.terrace, 0.85);
    const edge = clamp((1 - Math.max(Math.abs(x), Math.abs(z)) / 280) * 8, 0, 1);
    return lerp(T.base, h, edge);
  };
}
let SP = DEFAULT, heightFn = makeHeight(DEFAULT), booting = true;
const heightAt = (x, z) => (booting ? -100 : heightFn(x, z));
const SIZE = 560, SEG = 300;

/* ---------- terrain mesh (geometry swapped per world) ---------- */
const terrain = new B.Mesh(new B.BufferGeometry(), new B.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
terrain.receiveShadow = terrain.castShadow = true; scene.add(terrain);
const worldG = new B.Group(); scene.add(worldG);
const ctx = { lights: [], beams: [], lampMat: null, budget: 10 };

/* ---------- water shader ---------- */
const waterU = { uTime: { value: 0 }, uSunDir: { value: new B.Vector3(0, 1, 0) }, uSunColor: { value: new B.Color(1, 1, 1) }, uSky: { value: new B.Color(0x88b8ee) },
  uDeep: { value: new B.Color(0x06303f) }, uShallow: { value: new B.Color(0x1f8d98) }, uFog: { value: new B.Color(0xa8c8e8) }, uFogDensity: { value: 0.0035 } };
const water = new B.Mesh(new B.PlaneGeometry(2400, 2400, 220, 220).rotateX(-Math.PI / 2), new B.ShaderMaterial({
  uniforms: waterU, transparent: true,
  vertexShader: `uniform float uTime; varying vec3 vW;
    float wave(vec2 p){ return sin(p.x*.18+uTime*.9)*.35 + sin(p.y*.23-uTime*1.1)*.3 + sin((p.x+p.y)*.5+uTime*1.7)*.12; }
    void main(){ vec3 p = position; p.y += wave(p.xz); vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uTime, uFogDensity; uniform vec3 uSunDir,uSunColor,uSky,uDeep,uShallow,uFog; varying vec3 vW;
    void main(){
      vec2 p = vW.xz;
      vec3 n = normalize(vec3(-(cos(p.x*.18+uTime*.9)*.063+cos((p.x+p.y)*.5+uTime*1.7)*.06+cos(p.x*1.9+uTime*2.3)*.095), 1.,
                              -(cos(p.y*.23-uTime*1.1)*.069+cos((p.x+p.y)*.5+uTime*1.7)*.06+cos(p.y*2.4-uTime*2.8)*.12)));
      vec3 v = normalize(cameraPosition - vW);
      float f = pow(1. - max(dot(n,v),0.), 4.);
      vec3 col = mix(mix(uShallow, uDeep, clamp(length(vW.xz)/240.,0.,1.)), uSky, f*.85);
      vec3 r = reflect(-uSunDir, n);
      col += uSunColor * pow(max(dot(r,v),0.), 260.) * 4. * step(0., uSunDir.y);
      float d = length(cameraPosition - vW);
      col = mix(col, uFog, 1. - exp(-uFogDensity*uFogDensity*d*d));
      gl_FragColor = vec4(col, .88);
    }`,
}));
scene.add(water);

/* ---------- post-processing ---------- */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new B.Vector2(innerWidth, innerHeight), 0.35, 0.6, 0.85); composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAber: { value: 0.0015 }, uVig: { value: 0.35 }, uGrain: { value: 0.03 }, uSat: { value: 1.12 }, uCon: { value: 1.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uAber,uVig,uGrain,uSat,uCon; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 d = (vUv-.5); float r2 = dot(d,d);
      vec3 c = vec3(texture2D(tDiffuse, vUv + d*uAber*r2*8.).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d*uAber*r2*8.).b);
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(vec3(l), c, uSat); c = (c-.5)*uCon+.5;
      c = mix(c*vec3(1.04,1.0,.94), c*vec3(.92,.98,1.06), smoothstep(.2,.8,l));
      c *= 1. - uVig*smoothstep(.15,.8,r2*2.);
      c += (rnd(vUv*vec2(1920.,1080.)+uTime)-.5)*uGrain;
      gl_FragColor = vec4(max(c,0.), 1.);
    }`,
});
composer.addPass(grade); composer.addPass(new OutputPass());

/* ---------- time of day, weather ---------- */
const S = { time: 15.5, auto: true, speed: 0.25, storm: false, exposure: 0.55, fog: 0.003 };
let stormK = 0, flash = 0, nextBolt = 3, dayK = 1;
const tmp = new B.Color(), cNight = new B.Color(0x070b18), cDay = new B.Color(0xa8c8e8), cDusk = new B.Color(0xe08a5a), cStorm = new B.Color(0x4b5560);
function applyTime(dt) {
  if (S.auto) S.time = (S.time + dt * S.speed) % 24;
  stormK += ((S.storm ? 1 : 0) - stormK) * Math.min(dt * 0.6, 1);
  const ang = ((S.time - 6) / 12) * Math.PI, elev = Math.sin(ang);
  const dir = new B.Vector3(Math.cos(ang) * 0.85, elev, 0.45).normalize();
  const day = clamp(elev * 3 + 0.2, 0, 1), dusk = clamp(1 - Math.abs(elev) * 4, 0, 1); dayK = day;
  sun.position.copy(dir).multiplyScalar(300).add(controls.target); sun.target.position.copy(controls.target);
  const sunCol = new B.Color(0xfff2e0).lerp(new B.Color(0xff8a40), dusk); sun.color.copy(sunCol);
  sun.intensity = 3.2 * day * (1 - 0.8 * stormK);
  hemi.intensity = (0.08 + 0.7 * day) * (1 - 0.35 * stormK) + flash * 6;
  hemi.color.set(0xbcd8ff).lerp(new B.Color(0xff9a60), dusk * 0.5);
  const U = sky.material.uniforms; U.sunPosition.value.copy(dir);
  U.turbidity.value = lerp(4, 22, stormK); U.rayleigh.value = lerp(1.6, 0.4, stormK) + dusk * 1.2; U.mieCoefficient.value = 0.005; U.mieDirectionalG.value = 0.8;
  tmp.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * 0.7).lerp(cStorm, stormK * 0.8 * Math.max(day, 0.15));
  scene.fog.color.copy(tmp); scene.fog.density = S.fog * (1 + 1.2 * stormK);
  waterU.uFog.value.copy(tmp); waterU.uFogDensity.value = scene.fog.density;
  waterU.uSky.value.copy(tmp).multiplyScalar(0.9).lerp(new B.Color(0x3a6fb0), 0.3 * day * (1 - stormK));
  waterU.uSunDir.value.copy(dir); waterU.uSunColor.value.copy(sunCol).multiplyScalar(day * (1 - stormK));
  stars.material.opacity = clamp(-elev * 4, 0, 1) * (1 - stormK);
  renderer.toneMappingExposure = S.exposure + flash * 1.2;
  if (S.storm) { nextBolt -= dt; if (nextBolt < 0) { flash = 1; nextBolt = 2 + Math.random() * 7; fx.strike(); } }
  flash = Math.min(Math.max(0, flash - dt * (flash > 0.5 ? 6 : 3)) * (Math.random() > 0.9 ? 1.6 : 1), 1);
}

/* ---------- advanced GUI + effects (clouds, rain, lightning, thunder) ---------- */
const gui = new GUI({ title: 'Advanced' });
const gT = gui.addFolder('Time & weather');
gT.add(S, 'time', 0, 24, 0.01).name('Time of day').listen(); gT.add(S, 'auto').name('Auto cycle').listen(); gT.add(S, 'speed', 0, 2, 0.01).name('Cycle speed');
gT.add(S, 'storm').name('Storm + lightning').listen(); gT.add(S, 'fog', 0, 0.02, 0.0005).name('Fog').listen();
const gP = gui.addFolder('Post-processing');
gP.add(S, 'exposure', 0.1, 2, 0.01).name('Exposure').listen(); gP.add(bloom, 'strength', 0, 2, 0.01).name('Bloom').listen(); gP.add(bloom, 'radius', 0, 1, 0.01).name('Bloom radius');
gP.add(grade.uniforms.uAber, 'value', 0, 0.01, 0.0001).name('Chromatic aberration'); gP.add(grade.uniforms.uVig, 'value', 0, 1, 0.01).name('Vignette');
gP.add(grade.uniforms.uGrain, 'value', 0, 0.2, 0.001).name('Film grain'); gP.add(grade.uniforms.uSat, 'value', 0, 2, 0.01).name('Saturation'); gP.add(grade.uniforms.uCon, 'value', 0.5, 1.5, 0.01).name('Contrast');
const fx = initEffects({ scene, camera, controls, terrain, heightAt, gui, S, sun, getStorm: () => stormK });
booting = false;
const setCtl = (prop, v) => { const c = gui.controllersRecursive().find(c => c.property === prop); if (c) c.setValue(v); };
gui.close();

/* ---------- world builder ---------- */
const M = (c, o = {}) => new B.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new B.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
function addLight(g, x, y, z, color, base, dist, always) {
  if (ctx.budget <= 0) return; ctx.budget--;
  const l = new B.PointLight(color, 0, dist, 2); l.position.set(x, y, z); g.add(l); ctx.lights.push({ l, base, always });
}
const PROPS = {
  cabin(g) { const roof = mesh(new B.ConeGeometry(3.9, 2.2, 4), M('#7a3b2e'), 0, 3.7, 0); roof.rotation.y = Math.PI / 4;
    g.add(mesh(new B.BoxGeometry(5, 2.6, 4), M('#a0714a'), 0, 1.3, 0), roof, mesh(new B.BoxGeometry(0.9, 1.6, 0.1), M('#4a2f1d'), -1, 0.8, 2.03), mesh(new B.BoxGeometry(1, 0.9, 0.1), ctx.lampMat, 1.1, 1.5, 2.03));
    addLight(g, 1.1, 1.6, 3, 0xffa860, 160, 24, false); },
  tower(g) { g.add(mesh(new B.CylinderGeometry(1.7, 2.1, 9, 10), M('#8a8780'), 0, 4.5, 0), mesh(new B.CylinderGeometry(2.4, 2.2, 0.9, 10), M('#77746d'), 0, 9.4, 0),
    mesh(new B.ConeGeometry(2.6, 3.2, 10), M('#6a3a4a'), 0, 11.5, 0), mesh(new B.BoxGeometry(0.7, 1.2, 0.1), ctx.lampMat, 0, 6, 1.9)); addLight(g, 0, 6, 2.8, 0xffa860, 180, 26, false); },
  lighthouse(g) { for (let i = 0; i < 4; i++) g.add(mesh(new B.CylinderGeometry(1.5 - i * 0.12, 1.65 - i * 0.12, 3, 12), M(i % 2 ? '#c33333' : '#f2f2f2'), 0, 1.5 + i * 3, 0));
    g.add(mesh(new B.CylinderGeometry(1.1, 1.1, 1.6, 12), ctx.lampMat, 0, 13.3, 0), mesh(new B.ConeGeometry(1.6, 1.5, 12), M('#333333'), 0, 14.9, 0));
    addLight(g, 0, 13.3, 0, 0xffe8a0, 500, 60, false);
    const pivot = new B.Group(); pivot.position.y = 13.3;
    const bm = new B.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, blending: B.AdditiveBlending, depthWrite: false, fog: false });
    pivot.add(new B.Mesh(new B.BoxGeometry(0.9, 0.9, 80).translate(0, 0, 40), bm)); g.add(pivot); ctx.beams.push({ pivot, mat: bm, phase: Math.random() * 6 }); },
  crystal(g, col) { const cols = col ? [col] : ['#40e0ff', '#ff40d0', '#a070ff', '#60ffa0'], c = cols[Math.floor(Math.random() * cols.length)];
    const mat = new B.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8, roughness: 0.2, metalness: 0.2, flatShading: true });
    for (let i = 0, n = 5 + Math.floor(Math.random() * 3); i < n; i++) { const h = 2 + Math.random() * 5, m = mesh(new B.ConeGeometry(0.5 + Math.random() * 0.5, h, 5), mat, (Math.random() - 0.5) * 3, h / 2 - 0.3, (Math.random() - 0.5) * 3);
      m.rotation.z = (Math.random() - 0.5) * 0.5; m.rotation.x = (Math.random() - 0.5) * 0.5; g.add(m); }
    addLight(g, 0, 3, 0, c, 120, 26, true); },
  rock(g) { const m = mesh(new B.DodecahedronGeometry(1, 0), M('#6f6d68', { flatShading: true }), 0, 0.6, 0), s = 1 + Math.random() * 2.2; m.scale.set(s, s * 0.7, s * (0.8 + Math.random() * 0.5)); g.add(m); },
  ruin(g) { const st = M('#b9a98a'); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, h = 2 + Math.random() * 5, m = mesh(new B.CylinderGeometry(0.6, 0.7, h, 8), st, Math.cos(a) * 4, h / 2, Math.sin(a) * 4);
      m.rotation.z = (Math.random() - 0.5) * 0.18; g.add(m); } g.add(mesh(new B.BoxGeometry(3, 0.4, 3), st, 0, 0.2, 0)); },
  lantern(g) { g.add(mesh(new B.CylinderGeometry(0.08, 0.1, 3.2, 6), M('#3a2a1a'), 0, 1.6, 0), mesh(new B.SphereGeometry(0.28, 12, 8), ctx.lampMat, 0, 3.4, 0)); addLight(g, 0, 3.4, 0, 0xffb060, 260, 30, false); },
};
const VEG = {
  pine: [[() => new B.CylinderGeometry(0.22, 0.34, 2.2, 6), 1.1, 0], [() => new B.ConeGeometry(1.9, 4.2, 8), 4.1, 1], [() => new B.ConeGeometry(1.4, 3.6, 8), 6.4, 1]],
  round: [[() => new B.CylinderGeometry(0.25, 0.4, 3, 6), 1.5, 0], [() => new B.IcosahedronGeometry(2.3, 1), 4.4, 1], [() => new B.IcosahedronGeometry(1.5, 1).translate(0.9, 1.2, 0.3), 5.2, 1]],
  palm: [[() => new B.CylinderGeometry(0.14, 0.28, 5, 6).translate(0.4, 0, 0), 2.5, 0], [() => new B.SphereGeometry(2, 10, 6).scale(1, 0.3, 1).translate(0.8, 0, 0), 5.2, 1]],
  cactus: [[() => new B.CylinderGeometry(0.4, 0.45, 3.2, 8), 1.6, 1], [() => new B.CylinderGeometry(0.22, 0.22, 1.3, 6).translate(0.6, 0, 0), 2.4, 1]],
};
function disposeObj(o) { o.traverse(n => { if (n.geometry) n.geometry.dispose(); if (n.material) [].concat(n.material).forEach(m => m.dispose()); }); }

function buildWorld(sp) {
  SP = sp; heightFn = makeHeight(sp);
  while (worldG.children.length) { const c = worldG.children[0]; worldG.remove(c); disposeObj(c); }
  ctx.lights.length = 0; ctx.beams.length = 0; ctx.budget = 10;
  ctx.lampMat = new B.MeshStandardMaterial({ color: 0x2a1a0a, emissive: 0xffa040, emissiveIntensity: 0 });
  const T = sp.terrain, w = sp.water.level;
  // terrain
  const g = new B.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightFn(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(pos.count * 3), c = new B.Color();
  const pal = Object.fromEntries(Object.entries(T.palette).map(([k, v]) => [k, new B.Color(v)]));
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i), slope = 1 - nrm.getY(i), n = hash(pos.getX(i) * 3.1, pos.getZ(i) * 3.1), r = h - w;
    if (r < 1.2) c.copy(pal.sand);
    else if (h < T.treeLine) c.copy(pal.grass).lerp(pal.forest, clamp((r - 3) / 8, 0, 1));
    else if (h < T.snowLine) c.copy(pal.rock).lerp(pal.grass, clamp((T.snowLine - 4 - h) / 8, 0, 0.6));
    else c.copy(pal.snow).lerp(pal.rock, clamp((T.snowLine + 4 - h) / 4, 0, 1));
    if (slope > 0.22 && r >= 1.2) c.lerp(pal.rock, clamp((slope - 0.22) * 5, 0, 1));
    c.multiplyScalar(0.9 + n * 0.2); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new B.BufferAttribute(col, 3));
  terrain.geometry.dispose(); terrain.geometry = g;
  // vegetation
  const V = sp.veg;
  if (V.type !== 'none' && V.density > 0) {
    const N = Math.round(2000 * V.density), parts = VEG[V.type], leafMat = new B.MeshStandardMaterial({ roughness: 0.9 }), trunkMat = new B.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1 });
    const ims = parts.map(([gf, oy, kind]) => ({ m: new B.InstancedMesh(gf(), kind ? leafMat : trunkMat, N), oy, kind }));
    const hsl = {}; new B.Color(V.color).getHSL(hsl);
    const m4 = new B.Matrix4(), q = new B.Quaternion(), P = new B.Vector3(), Sc = new B.Vector3(), up = new B.Vector3(0, 1, 0), cc = new B.Color();
    const lo = V.type === 'palm' ? w + 1 : w + 1.6, hi = V.type === 'palm' ? w + 6 : V.type === 'cactus' ? T.treeLine + 10 : T.treeLine + 1;
    let placed = 0;
    for (let tries = 0; tries < N * 8 && placed < N; tries++) {
      const x = (Math.random() - 0.5) * 500, z = (Math.random() - 0.5) * 500, h = heightFn(x, z);
      if (h < lo || h > hi || Math.abs(heightFn(x + 1.5, z) - h) > 1.6 || Math.abs(heightFn(x, z + 1.5) - h) > 1.6) continue;
      const s = 0.8 + Math.random() * 0.9; q.setFromAxisAngle(up, Math.random() * 6.28); Sc.setScalar(s);
      cc.setHSL(hsl.h + (Math.random() - 0.5) * 0.05, hsl.s, clamp(hsl.l * (0.75 + Math.random() * 0.5), 0, 1));
      ims.forEach(({ m, oy, kind }) => { m4.compose(P.set(x, h + oy * s - 0.2, z), q, Sc); m.setMatrixAt(placed, m4); if (kind) m.setColorAt(placed, cc); });
      placed++;
    }
    ims.forEach(({ m }) => { m.count = placed; m.castShadow = m.receiveShadow = true; worldG.add(m); });
  }
  // props
  const rng = { cabin: [w + 2, T.treeLine + 3], tower: [w + 2, T.treeLine + 6], lighthouse: [w + 1.4, w + 4.5], crystal: [w + 1.5, T.snowLine], rock: [w + 1, T.snowLine + 10], ruin: [w + 2, T.treeLine + 6], lantern: [w + 2.2, w + 8] };
  sp.props.forEach(pr => {
    for (let i = 0; i < pr.count; i++) {
      const [lo, hi] = rng[pr.type]; let spot = null;
      for (let k = 0; k < 300 && !spot; k++) { const x = (Math.random() - 0.5) * 400, z = (Math.random() - 0.5) * 400, h = heightFn(x, z);
        if (h >= lo && h <= hi && Math.abs(heightFn(x + 2, z) - h) < 1.2 && Math.abs(heightFn(x, z + 2) - h) < 1.2) spot = [x, h, z]; }
      if (!spot) continue;
      const grp = new B.Group(); PROPS[pr.type](grp, pr.color || null); grp.position.set(spot[0], spot[1] - 0.1, spot[2]); grp.rotation.y = Math.random() * 6.28; worldG.add(grp);
    }
  });
}

function applySpec(sp) {
  S.time = sp.sky.time; S.auto = sp.sky.auto; S.storm = sp.sky.storm > 0.5; S.fog = sp.sky.fog; S.exposure = sp.post.exposure;
  bloom.strength = sp.post.bloom; const u = grade.uniforms;
  u.uVig.value = sp.post.vignette; u.uGrain.value = sp.post.grain; u.uAber.value = sp.post.aberration; u.uSat.value = sp.post.saturation; u.uCon.value = sp.post.contrast;
  waterU.uDeep.value.set(sp.water.deep); waterU.uShallow.value.set(sp.water.shallow); water.position.y = sp.water.level;
  setCtl('cover', sp.sky.cloud); setCtl('wind', sp.sky.wind); setCtl('rain', sp.sky.rain);
  gui.controllersRecursive().forEach(c => c.updateDisplay());
  camera.position.set(110, 45, 140); controls.target.set(0, 8, 0);
}

/* ---------- UI wiring ---------- */
const status = t => { $('status').textContent = t; };
const busy = (on, t) => { $('busy').classList.toggle('on', on); if (t) $('busytxt').textContent = t; };
const tick = () => new Promise(r => setTimeout(r, 60));
const enc = sp => btoa(unescape(encodeURIComponent(JSON.stringify(sp))));
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s))));
let hist = []; try { hist = JSON.parse(localStorage.getItem('sf-hist') || '[]'); } catch (e) {}
function renderHist() {
  const h = $('hist'); h.textContent = '';
  hist.forEach(it => { const b = document.createElement('button'); b.textContent = it.prompt; b.title = it.prompt; b.onclick = () => { $('prompt').value = it.prompt; load(sanitize(it.spec)); status('Loaded from history.'); }; h.appendChild(b); });
}
function saveHist(prompt, spec) { hist = [{ prompt, spec }, ...hist.filter(x => x.prompt !== prompt)].slice(0, 8); try { localStorage.setItem('sf-hist', JSON.stringify(hist)); } catch (e) {} renderHist(); }
function load(sp) {
  buildWorld(sp); applySpec(sp); extras.rebuild();
  $('wname').textContent = sp.name; $('wtag').textContent = sp.tagline; const t = $('title'); t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
  try { history.replaceState(null, '', '#s=' + enc(sp)); } catch (e) {}
}
async function generate(prompt, refine) {
  prompt = prompt.trim(); if (!prompt) return status('Type a description first.');
  const ask = refine ? 'Current world JSON: ' + JSON.stringify(SP) + '\nChange request: ' + prompt + '\nReturn the complete updated world JSON.' : prompt;
  busy(true, 'Dreaming up your world...'); await tick();
  let sp, src, key = '', model = '', provider = 'auto', base = ''; try { key = localStorage.getItem('sf-key') || ''; model = localStorage.getItem('sf-model') || ''; provider = localStorage.getItem('sf-prov') || 'auto'; base = localStorage.getItem('sf-base') || ''; } catch (e) {}
  try {
    if (key) { sp = sanitize(await askAI(ask, key, { provider, model, base })); src = 'the AI'; }
    else { sp = sanitize(localInterpret(prompt)); src = 'the offline engine (add an API key for full AI)'; }
  } catch (e) { sp = sanitize(localInterpret(prompt)); src = 'the offline engine (AI error: ' + e.message + ')'; }
  busy(true, 'Building terrain, forests and lighting...'); await tick();
  load(sp); saveHist(prompt, sp); status('Built by ' + src + '.'); busy(false);
}
$('gen').onclick = () => generate($('prompt').value);
$('refine').onclick = () => generate($('prompt').value, true);
$('prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate($('prompt').value); });
$('dice').onclick = () => { const p = randomPrompt(); $('prompt').value = p; generate(p); };
Object.keys(PRESETS).forEach(k => { const b = document.createElement('button'); b.textContent = k; b.onclick = async () => { busy(true, 'Building ' + k + '...'); await tick(); $('prompt').value = k; load(sanitize(deep(DEFAULT, PRESETS[k]))); busy(false); status('Preset loaded.'); }; $('presets').appendChild(b); });
$('shot').onclick = () => { composer.render(); const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = (SP.name || 'world') + '.png'; a.click(); };
$('cine').onclick = () => { controls.autoRotate = !controls.autoRotate; $('cine').classList.toggle('on', controls.autoRotate); };
$('vary').onclick = async () => { busy(true, 'New variation...'); await tick(); const sp = { ...SP, seed: 1 + Math.floor(Math.random() * 99998) }; load(sanitize(sp)); busy(false); };
$('exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(SP, null, 1)], { type: 'application/json' })); a.download = 'world.json'; a.click(); };
$('imp').onclick = () => { const t = prompt('Paste world JSON:'); if (!t) return; try { load(sanitize(JSON.parse(t))); status('Imported.'); } catch (e) { status('That JSON could not be read.'); } };
$('link').onclick = async () => { try { await navigator.clipboard.writeText(location.href); status('Share link copied.'); } catch (e) { status('Copy the address bar to share this world.'); } };
$('set').onclick = () => { try { $('key').value = localStorage.getItem('sf-key') || ''; $('model').value = localStorage.getItem('sf-model') || ''; $('prov').value = localStorage.getItem('sf-prov') || 'auto'; $('base').value = localStorage.getItem('sf-base') || ''; } catch (e) {} $('modal').classList.add('on'); };
$('kclose').onclick = () => $('modal').classList.remove('on');
$('ksave').onclick = () => { try { localStorage.setItem('sf-key', $('key').value.trim()); localStorage.setItem('sf-model', $('model').value.trim()); localStorage.setItem('sf-prov', $('prov').value); localStorage.setItem('sf-base', $('base').value.trim()); } catch (e) {} $('modal').classList.remove('on'); status($('key').value.trim() ? 'Key saved. AI is on.' : 'Key cleared. Offline engine is on.'); };
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'h' && !/TEXTAREA|INPUT/.test(document.activeElement.tagName)) document.body.classList.toggle('hide'); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const extras = initExtras({ scene, camera, controls, renderer, gui, getHeight: () => heightFn, getSpec: () => SP, getStorm: () => stormK, getDay: () => dayK });

/* ---------- start ---------- */
renderHist();
let first = DEFAULT;
try { if (location.hash.startsWith('#s=')) first = sanitize(dec(location.hash.slice(3))); } catch (e) {}
load(first);

/* ---------- loop ---------- */
const clock = new B.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  waterU.uTime.value = t; grade.uniforms.uTime.value = t % 100;
  applyTime(dt); fx.update(dt, t); extras.update(dt, t);
  const night = clamp(1 - dayK * 1.4, 0, 1);
  if (ctx.lampMat) ctx.lampMat.emissiveIntensity = night * 5;
  ctx.lights.forEach((o, i) => { o.l.intensity = (o.always ? 1 : night) * o.base * (0.9 + 0.1 * Math.sin(t * 11 + i * 3) * Math.sin(t * 7.3 + i)); });
  ctx.beams.forEach(b => { b.pivot.rotation.y = t * 0.8 + b.phase; b.mat.opacity = night * 0.28; });
  if (!extras.walking) controls.update(); composer.render();
});
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { initEffects } from './effects.js';
import { initExtras } from './extras.js';
import { createStream } from './stream.js';
import { geocode, placeRecipe, placeName, fetchGrid } from './places.js';
import { DEFAULT, PRESETS, deep, sanitize, localInterpret, randomPrompt } from './recipe.js';
import { askAI } from './ai.js';

const $ = id => document.getElementById(id);
const B = THREE, lerp = B.MathUtils.lerp, clamp = B.MathUtils.clamp;
const SIZE = 560, S2 = SIZE / 2;

/* ---------- quality presets (auto-adapting resolution on top) ---------- */
const Q = { Ultra: { dpr: 2, shadow: 4096, res: 300, god: 1 }, High: { dpr: 1.5, shadow: 2048, res: 240, god: 1 }, Medium: { dpr: 1, shadow: 1024, res: 180, god: 1 }, Low: { dpr: 0.75, shadow: 512, res: 128, god: 0 } };
let qName = 'High'; try { qName = localStorage.getItem('sf-q') || 'High'; } catch (e) {} if (!Q[qName]) qName = 'High';
let dprNow = Math.min(Q[qName].dpr, devicePixelRatio || 1);

/* ---------- renderer / scene / camera ---------- */
const renderer = new B.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(dprNow); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true; renderer.shadowMap.type = B.PCFSoftShadowMap;
renderer.toneMapping = B.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new B.Scene(); scene.fog = new B.FogExp2(0xa8c8e8, 0.0035);
const camera = new B.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 8000); camera.position.set(110, 45, 140);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 8, 0); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495; controls.maxDistance = 520; controls.autoRotateSpeed = 0.7;

/* ---------- sky, sun, stars, environment ---------- */
const sky = new Sky(); sky.scale.setScalar(5000); scene.add(sky);
const sun = new B.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(Q[qName].shadow, Q[qName].shadow);
Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 1, far: 600 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
const hemi = new B.HemisphereLight(0xbcd8ff, 0x445533, 0.6); scene.add(hemi);
const spa = new Float32Array(2500 * 3);
for (let i = 0; i < 2500; i++) { const v = new B.Vector3().randomDirection(); v.y = Math.abs(v.y); spa.set(v.multiplyScalar(3500).toArray(), i * 3); }
const starGeo = new B.BufferGeometry(); starGeo.setAttribute('position', new B.BufferAttribute(spa, 3));
const stars = new B.Points(starGeo, new B.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); scene.add(stars);
const pmrem = new B.PMREMGenerator(renderer); let envRT = null, envKey = -1;
function updateEnv(force) {
  if (S.atm < 0.5) { scene.environment = null; envKey = -1; return; }
  const k = Math.round(S.time * 1.33) + (stormK > 0.5 ? 100 : 0); if (!force && k === envKey) return; envKey = k;
  const e = new B.Scene(); scene.remove(sky); e.add(sky); const rt = pmrem.fromScene(e); e.remove(sky); scene.add(sky);
  if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture;
}

/* ---------- Earth in the sky (airless worlds) ---------- */
const earth = new B.Mesh(new B.SphereGeometry(160, 48, 32), new B.ShaderMaterial({
  uniforms: { uSun: { value: new B.Vector3(0, 1, 0) }, uT: { value: 0 } }, fog: false,
  vertexShader: 'varying vec3 vN,vO; void main(){ vO=normal; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform vec3 uSun; uniform float uT; varying vec3 vN,vO;
    float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
    float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float fb(vec3 p){ return .5*n3(p)+.25*n3(p*2.1)+.125*n3(p*4.3); }
    void main(){
      vec3 o=normalize(vO); float a=uT*.02; o=vec3(o.x*cos(a)-o.z*sin(a),o.y,o.x*sin(a)+o.z*cos(a));
      float land=smoothstep(.5,.55,fb(o*2.2));
      vec3 c=mix(vec3(.03,.2,.5),mix(vec3(.15,.4,.12),vec3(.6,.5,.3),smoothstep(.55,.75,fb(o*4.))),land);
      c=mix(c,vec3(1.),smoothstep(.55,.8,fb(o*3.+uT*.01+7.))*.85);
      float l=max(dot(normalize(vN),uSun),0.);
      gl_FragColor=vec4(c*(.04+1.2*l),1.);
    }` }));
earth.visible = false; scene.add(earth);

/* ---------- noise + recipe-driven height ---------- */
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v); }
function fbm(x, y) { let a = 0.5, s = 0, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
function makeHeight(sp) {
  const T = sp.terrain, off = sp.seed * 13.37;
  let st = (sp.seed * 977) | 0; const rnd = () => { st = (st + 0x6D2B79F5) | 0; let t = Math.imul(st ^ (st >>> 15), 1 | st); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const cr = []; for (let i = 0; i < T.craters; i++) cr.push({ x: (rnd() - 0.5) * 520, z: (rnd() - 0.5) * 520, r: (6 + rnd() * rnd() * 40) * T.craterSize });
  return (x, z) => {
    const d = Math.hypot(x, z) / 190, fall = lerp(1, clamp(1 - d * d, 0, 1), T.island);
    let e = fbm(x * T.freq + off, z * T.freq + off * 0.7);
    if (T.ridged > 0) e = lerp(e, 1 - Math.abs(2 * e - 1), T.ridged);
    let h = e * e * T.amp * fall + T.base + fbm(x * 0.09 + off, z * 0.09) * 2.2 * T.rough;
    if (T.terrace > 0) h = lerp(h, Math.round(h / T.terrace) * T.terrace, 0.85);
    for (let i = 0; i < cr.length; i++) { const c = cr[i], dx = x - c.x, dz = z - c.z, dd = Math.sqrt(dx * dx + dz * dz); if (dd > c.r * 1.5) continue;
      const k = dd / c.r; h += (k < 1 ? -0.22 * c.r * (1 - k * k) : 0) + 0.07 * c.r * Math.exp(-Math.pow((k - 1.05) * 5, 2)); }
    const edge = clamp((1 - Math.max(Math.abs(x), Math.abs(z)) / 280) * 8, 0, 1);
    return lerp(T.base, h, edge);
  };
}
let SP = DEFAULT, heightFn = makeHeight(DEFAULT), ghFn = heightFn, booting = true, BLK = false;
const heightAt = (x, z) => (booting ? -100 : heightFn(x, z));

/* ---------- terrain material (block texture, caustics, wetness) ---------- */
const tile = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const v = 205 + Math.floor(Math.random() * 50); g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(i, j, 1, 1); }
  const t = new B.CanvasTexture(c); t.wrapS = t.wrapT = B.RepeatWrapping; t.magFilter = B.NearestFilter; t.minFilter = B.LinearMipmapLinearFilter; t.colorSpace = B.SRGBColorSpace; return t; })();
const tu = { uTime: { value: 0 }, uWater: { value: 0 }, uCaus: { value: 1 }, uWet: { value: 0 } };
const tmat = new B.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
tmat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, tu);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vWP; uniform float uTime,uWater,uCaus,uWet;
    float caus(vec2 p){ vec2 i=p; float c=1.; float inten=.005;
      for(int n=0;n<3;n++){ float t=uTime*.5*(1.-3.5/float(n+1)); i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));
        c+=1./length(vec2(p.x/(sin(i.x+t)/inten),p.y/(cos(i.y+t)/inten))); }
      c/=3.; c=1.17-pow(c,1.4); return pow(abs(c),8.); }
    float gh2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh2(i),gh2(i+vec2(1.,0.)),f.x),mix(gh2(i+vec2(0.,1.)),gh2(i+vec2(1.,1.)),f.x),f.y); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    { float d=uWater-vWP.y;
      if(d>0.){ float c=caus(mod(vWP.xz*.35,6.2831853)-250.)+.6*caus(mod(vWP.xz*.6+3.,6.2831853)-250.);
        diffuseColor.rgb*=1.+c*uCaus*exp(-d*.1); diffuseColor.rgb*=mix(1.,.5,clamp(d*.07,0.,1.)); }
      diffuseColor.rgb*=1.-uWet*.3;
      { vec2 q=vWP.xz; float nn=gn(q*.35)*.5+gn(q*1.7)*.3+gn(q*7.)*.2; diffuseColor.rgb*=.82+.36*nn; } }`);
};
const terrain = new B.Mesh(new B.BufferGeometry(), tmat); terrain.receiveShadow = terrain.castShadow = true; scene.add(terrain);
const skirt = new B.Mesh(new B.CircleGeometry(3000, 48).rotateX(-Math.PI / 2), new B.MeshStandardMaterial({ roughness: 1 })); skirt.receiveShadow = true; scene.add(skirt);
const worldG = new B.Group(); scene.add(worldG);
const ctx = { lights: [], beams: [], lampMat: null, budget: 10 };

/* ---------- water (depth from a height texture: shallows, foam, ripples) ---------- */
const HR = 256, hmap = new B.DataTexture(new Float32Array(HR * HR), HR, HR, B.RedFormat, B.FloatType);
hmap.wrapS = hmap.wrapT = B.ClampToEdgeWrapping; hmap.magFilter = hmap.minFilter = renderer.extensions.has('OES_texture_float_linear') ? B.LinearFilter : B.NearestFilter;
const waterU = { uTime: { value: 0 }, uSunDir: { value: new B.Vector3(0, 1, 0) }, uSunColor: { value: new B.Color(1, 1, 1) }, uSky: { value: new B.Color(0x88b8ee) },
  uDeep: { value: new B.Color(0x06303f) }, uShallow: { value: new B.Color(0x1f8d98) }, uFog: { value: new B.Color(0xa8c8e8) }, uFogDensity: { value: 0.0035 },
  uH: { value: hmap }, uCen: { value: new B.Vector2(0, 0) }, uLevel: { value: 0 }, uRain: { value: 0 }, uBl: { value: 0 }, uHalf: { value: S2 } };
const water = new B.Mesh(new B.PlaneGeometry(2400, 2400, 200, 200).rotateX(-Math.PI / 2), new B.ShaderMaterial({
  uniforms: waterU, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime; varying vec3 vW;
    float wave(vec2 p){ return sin(p.x*.18+uTime*.9)*.35 + sin(p.y*.23-uTime*1.1)*.3 + sin((p.x+p.y)*.5+uTime*1.7)*.12; }
    void main(){ vec3 p = position; p.y += wave(p.xz); vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform float uTime,uFogDensity,uLevel,uRain,uBl,uHalf; uniform vec3 uSunDir,uSunColor,uSky,uDeep,uShallow,uFog; uniform sampler2D uH; uniform vec2 uCen; varying vec3 vW;
    float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 p = vW.xz;
      float gh = texture2D(uH, clamp((p-uCen)/(2.*uHalf)+.5, 0., 1.)).r;
      float depth = max(uLevel - gh, 0.);
      vec3 n = vec3(-(cos(p.x*.18+uTime*.9)*.063+cos((p.x+p.y)*.5+uTime*1.7)*.06+cos(p.x*1.9+uTime*2.3)*.095), 1.,
                    -(cos(p.y*.23-uTime*1.1)*.069+cos((p.x+p.y)*.5+uTime*1.7)*.06+cos(p.y*2.4-uTime*2.8)*.12));
      n.xz *= mix(1., .45, uBl); n = normalize(n);
      vec3 v = normalize(cameraPosition - vW);
      float f = pow(1. - max(dot(n,v),0.), 4.);
      vec3 base = mix(uShallow, uDeep, smoothstep(0., 16., depth));
      vec3 col = mix(base, uSky, f*.85);
      vec3 r = reflect(-uSunDir, n);
      col += uSunColor * pow(max(dot(r,v),0.), 260.) * 4. * step(0., uSunDir.y);
      float foam = smoothstep(1.7, 0., depth) * (.55 + .45*sin(depth*7. - uTime*1.8 + p.x*.3 + p.y*.2));
      col = mix(col, vec3(1.), clamp(foam,0.,1.)*.55);
      vec2 g = p*.55; vec2 id = floor(g); vec2 fr = fract(g) - .5; float ph = fract(uTime*.7 + hs(id));
      float d = length(fr - (vec2(hs(id+1.), hs(id+2.)) - .5)*.5); col += smoothstep(.04, 0., abs(d - ph*.42)) * (1. - ph) * uRain * .6;
      float dist = length(cameraPosition - vW);
      col = mix(col, uFog, 1. - exp(-uFogDensity*uFogDensity*dist*dist));
      gl_FragColor = vec4(col, max(mix(.5, .94, smoothstep(0., 7., depth)), foam*.9));
    }` }));
scene.add(water);

/* ---------- post-processing: god rays, bloom, grade ---------- */
const composer = new EffectComposer(renderer); composer.setPixelRatio(dprNow); composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const grPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uSun: { value: new B.Vector2(0.5, 0.5) }, uInt: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uInt; varying vec2 vUv;
    void main(){ vec4 base = texture2D(tDiffuse, vUv); vec2 dl = (vUv - uSun)/20.*.9; vec2 uv = vUv; float ill = 1.; vec3 acc = vec3(0.);
      for(int i=0;i<20;i++){ uv -= dl; vec3 s = texture2D(tDiffuse, uv).rgb; float l = dot(s, vec3(.299,.587,.114)); acc += s*smoothstep(.75,1.6,l)*ill; ill *= .94; }
      gl_FragColor = vec4(base.rgb + acc/20.*uInt*vec3(1.,.9,.7), 1.); }` });
composer.addPass(grPass);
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
    }` });
composer.addPass(grade); composer.addPass(new OutputPass());

/* ---------- time of day, weather, vacuum worlds ---------- */
const S = { time: 15.5, auto: true, speed: 0.25, storm: false, level: 1, exposure: 0.55, fog: 0.003, atm: 1, stars: 1, god: 0.9, caus: 1.2 };
let stormK = 0, flash = 0, nextBolt = 3, dayK = 1, clouds = null; const extraClouds = [], sunDir = new B.Vector3(0, 1, 0);
const tmp = new B.Color(), cNight = new B.Color(0x070b18), cDay = new B.Color(0xa8c8e8), cDusk = new B.Color(0xe08a5a), cStorm = new B.Color(0x4b5560);
function applyTime(dt) {
  if (S.auto) S.time = (S.time + dt * S.speed) % 24;
  stormK += ((S.storm ? S.level : 0) - stormK) * Math.min(dt * 0.6, 1);
  const ang = ((S.time - 6) / 12) * Math.PI, elev = Math.sin(ang), vac = S.atm < 0.5;
  sunDir.set(Math.cos(ang) * 0.85, elev, 0.45).normalize();
  const day = vac ? clamp(elev * 6 + 0.3, 0, 1) : clamp(elev * 3 + 0.2, 0, 1), dusk = vac ? 0 : clamp(1 - Math.abs(elev) * 4, 0, 1); dayK = day;
  sun.position.copy(sunDir).multiplyScalar(300).add(controls.target); sun.target.position.copy(controls.target);
  const sunCol = new B.Color(0xfff2e0).lerp(new B.Color(0xff8a40), dusk); sun.color.copy(sunCol);
  sun.intensity = vac ? 4.5 * day : 3.2 * day * (1 - 0.8 * stormK);
  hemi.intensity = vac ? 0.04 + flash : (0.08 + 0.7 * day) * (1 - 0.35 * stormK) + flash * 6;
  hemi.color.set(0xbcd8ff).lerp(new B.Color(0xff9a60), dusk * 0.5);
  sky.visible = !vac;
  const U = sky.material.uniforms; U.sunPosition.value.copy(sunDir);
  U.turbidity.value = lerp(4, 22, stormK); U.rayleigh.value = lerp(1.6, 0.4, stormK) + dusk * 1.2; U.mieCoefficient.value = 0.005; U.mieDirectionalG.value = 0.8;
  tmp.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * 0.7).lerp(cStorm, stormK * 0.8 * Math.max(day, 0.15));
  scene.fog.color.copy(tmp); scene.fog.density = S.fog * S.atm * (1 + 1.2 * stormK);
  waterU.uFog.value.copy(tmp); waterU.uFogDensity.value = scene.fog.density;
  waterU.uSky.value.copy(tmp).multiplyScalar(0.9).lerp(new B.Color(0x3a6fb0), 0.3 * day * (1 - stormK));
  waterU.uSunDir.value.copy(sunDir); waterU.uSunColor.value.copy(sunCol).multiplyScalar(day * (1 - stormK));
  stars.material.opacity = (vac ? 1 : clamp(-elev * 4, 0, 1) * (1 - stormK)) * S.stars;
  scene.environmentIntensity = vac ? 0 : 0.15 + 0.4 * day * (1 - 0.5 * stormK);
  if (clouds) { const v = !vac; clouds.visible = v; extraClouds.forEach(c => { c.visible = v; }); }
  renderer.toneMappingExposure = S.exposure + flash * 1.2;
  if (S.storm && S.level > 0.6) { nextBolt -= dt; if (nextBolt < 0) { flash = 1; nextBolt = 2 + Math.random() * 7; fx.strike(); } }
  flash = Math.min(Math.max(0, flash - dt * (flash > 0.5 ? 6 : 3)) * (Math.random() > 0.9 ? 1.6 : 1), 1);
}

/* ---------- GUI + effects (clouds, rain, lightning, thunder) ---------- */
const gui = new GUI({ title: 'Advanced' });
const gT = gui.addFolder('Time & weather');
gT.add(S, 'time', 0, 24, 0.01).name('Time of day').listen(); gT.add(S, 'auto').name('Auto cycle').listen(); gT.add(S, 'speed', 0, 2, 0.01).name('Cycle speed');
gT.add(S, 'storm').name('Rain / storm on').listen(); gT.add(S, 'level', 0, 1, 0.01).name('Rain / storm level').listen(); gT.add(S, 'fog', 0, 0.02, 0.0005).name('Fog').listen();
const gP = gui.addFolder('Post-processing');
gP.add(S, 'exposure', 0.1, 2, 0.01).name('Exposure').listen(); gP.add(bloom, 'strength', 0, 2, 0.01).name('Bloom').listen(); gP.add(bloom, 'radius', 0, 1, 0.01).name('Bloom radius');
gP.add(grade.uniforms.uAber, 'value', 0, 0.01, 0.0001).name('Chromatic aberration'); gP.add(grade.uniforms.uVig, 'value', 0, 1, 0.01).name('Vignette');
gP.add(grade.uniforms.uGrain, 'value', 0, 0.2, 0.001).name('Film grain'); gP.add(grade.uniforms.uSat, 'value', 0, 2, 0.01).name('Saturation'); gP.add(grade.uniforms.uCon, 'value', 0.5, 1.5, 0.01).name('Contrast');
const gQ = gui.addFolder('Quality'); gQ.add({ q: qName }, 'q', Object.keys(Q)).name('Preset').onChange(v => setQuality(v)); gQ.add(S, 'god', 0, 2, 0.01).name('God rays'); gQ.add(S, 'caus', 0, 3, 0.01).name('Water caustics');
const fx = initEffects({ scene, camera, controls, terrain, heightAt, gui, S, sun, getStorm: () => stormK });
booting = false;
scene.traverse(o => { if (o.material && o.material.uniforms && o.material.uniforms.uCover) clouds = o; });
if (clouds) [420, 470].forEach(y => { const c = clouds.clone(); c.position.y = y; scene.add(c); extraClouds.push(c); });
const setCtl = (prop, v) => { const c = gui.controllersRecursive().find(c => c.property === prop); if (c) c.setValue(v); };
gui.close();

/* ---------- block / prop / vegetation builders ---------- */
const M = (c, o = {}) => new B.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new B.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };
function addLight(g, x, y, z, color, base, dist, always) { if (ctx.budget <= 0) return; ctx.budget--; const l = new B.PointLight(color, 0, dist, 2); l.position.set(x, y, z); g.add(l); ctx.lights.push({ l, base, always }); }
const PROPS = {
  cabin(g) { const rc = M('#7a3b2e');
    if (BLK) g.add(mesh(new B.BoxGeometry(5.4, 0.9, 4.4), rc, 0, 3.05, 0), mesh(new B.BoxGeometry(3.8, 0.9, 3.4), rc, 0, 3.95, 0), mesh(new B.BoxGeometry(2, 0.9, 2.4), rc, 0, 4.85, 0));
    else { const roof = mesh(new B.ConeGeometry(3.9, 2.2, 4), rc, 0, 3.7, 0); roof.rotation.y = Math.PI / 4; g.add(roof); }
    g.add(mesh(new B.BoxGeometry(5, 2.6, 4), M('#a0714a'), 0, 1.3, 0), mesh(new B.BoxGeometry(0.9, 1.6, 0.1), M('#4a2f1d'), -1, 0.8, 2.03), mesh(new B.BoxGeometry(1, 0.9, 0.1), ctx.lampMat, 1.1, 1.5, 2.03),
      mesh(new B.CylinderGeometry(0.08, 0.1, 2.6, 6), M('#3a2a1a'), 2.7, 1.3, 2.7), mesh(new B.SphereGeometry(0.3, 10, 8), ctx.lampMat, 2.7, 2.8, 2.7));
    addLight(g, 2.7, 2.8, 2.7, 0xffb060, 220, 28, false); addLight(g, 1.1, 1.6, 3, 0xffa860, 120, 22, false); },
  tower(g) { g.add(mesh(new B.CylinderGeometry(1.7, 2.1, 9, 10), M('#8a8780'), 0, 4.5, 0), mesh(new B.CylinderGeometry(2.4, 2.2, 0.9, 10), M('#77746d'), 0, 9.4, 0),
    mesh(new B.ConeGeometry(2.6, 3.2, 10), M('#6a3a4a'), 0, 11.5, 0), mesh(new B.BoxGeometry(0.7, 1.2, 0.1), ctx.lampMat, 0, 6, 1.9)); addLight(g, 0, 6, 2.8, 0xffa860, 180, 26, false); },
  lighthouse(g) { for (let i = 0; i < 4; i++) g.add(mesh(new B.CylinderGeometry(1.5 - i * 0.12, 1.65 - i * 0.12, 3, 12), M(i % 2 ? '#c33333' : '#f2f2f2'), 0, 1.5 + i * 3, 0));
    g.add(mesh(new B.CylinderGeometry(1.1, 1.1, 1.6, 12), ctx.lampMat, 0, 13.3, 0), mesh(new B.ConeGeometry(1.6, 1.5, 12), M('#333333'), 0, 14.9, 0)); addLight(g, 0, 13.3, 0, 0xffe8a0, 500, 60, false);
    const pivot = new B.Group(); pivot.position.y = 13.3; const bm = new B.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, blending: B.AdditiveBlending, depthWrite: false, fog: false });
    pivot.add(new B.Mesh(new B.BoxGeometry(0.9, 0.9, 80).translate(0, 0, 40), bm)); g.add(pivot); ctx.beams.push({ pivot, mat: bm, phase: Math.random() * 6 }); },
  crystal(g, col) { const cols = col ? [col] : ['#40e0ff', '#ff40d0', '#a070ff', '#60ffa0'], c = cols[Math.floor(Math.random() * cols.length)];
    const mat = new B.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.8, roughness: 0.2, metalness: 0.2, flatShading: true });
    for (let i = 0, n = 5 + Math.floor(Math.random() * 3); i < n; i++) { const h = 2 + Math.random() * 5, m = mesh(new B.ConeGeometry(0.5 + Math.random() * 0.5, h, 5), mat, (Math.random() - 0.5) * 3, h / 2 - 0.3, (Math.random() - 0.5) * 3);
      m.rotation.z = (Math.random() - 0.5) * 0.5; m.rotation.x = (Math.random() - 0.5) * 0.5; g.add(m); } addLight(g, 0, 3, 0, c, 120, 26, true); },
  rock(g) { const m = mesh(new B.DodecahedronGeometry(1, 0), M('#6f6d68', { flatShading: true }), 0, 0.6, 0), s = 1 + Math.random() * 2.2; m.scale.set(s, s * 0.7, s * (0.8 + Math.random() * 0.5)); g.add(m); },
  ruin(g) { const st = M('#b9a98a'); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, h = 2 + Math.random() * 5, m = mesh(new B.CylinderGeometry(0.6, 0.7, h, 8), st, Math.cos(a) * 4, h / 2, Math.sin(a) * 4);
      m.rotation.z = (Math.random() - 0.5) * 0.18; g.add(m); } g.add(mesh(new B.BoxGeometry(3, 0.4, 3), st, 0, 0.2, 0)); },
  lantern(g) { g.add(mesh(new B.CylinderGeometry(0.08, 0.1, 3.2, 6), M('#3a2a1a'), 0, 1.6, 0), mesh(new B.SphereGeometry(0.28, 12, 8), ctx.lampMat, 0, 3.4, 0)); addLight(g, 0, 3.4, 0, 0xffb060, 260, 30, false); },
};
const VEG = {
  pine: [[() => new B.CylinderGeometry(0.22, 0.34, 2.2, 6), 1.1, 0], [() => new B.ConeGeometry(1.9, 4.2, 8), 4.1, 1], [() => new B.ConeGeometry(1.4, 3.6, 8), 6.4, 1]],
  spruce: [[() => new B.BoxGeometry(1, 8, 1), 4, 0], [() => new B.BoxGeometry(5, 1, 5), 3, 1], [() => new B.BoxGeometry(3, 1, 3), 4, 1], [() => new B.BoxGeometry(5, 1, 5), 5, 1],
    [() => new B.BoxGeometry(3, 1, 3), 6, 1], [() => new B.BoxGeometry(3, 1, 3), 7, 1], [() => new B.BoxGeometry(1, 2, 1), 8.5, 1]],
  round: [[() => new B.CylinderGeometry(0.25, 0.4, 3, 6), 1.5, 0], [() => new B.IcosahedronGeometry(2.3, 1), 4.4, 1], [() => new B.IcosahedronGeometry(1.5, 1).translate(0.9, 1.2, 0.3), 5.2, 1]],
  palm: [[() => new B.CylinderGeometry(0.14, 0.28, 5, 6).translate(0.4, 0, 0), 2.5, 0], [() => new B.SphereGeometry(2, 10, 6).scale(1, 0.3, 1).translate(0.8, 0, 0), 5.2, 1]],
  cactus: [[() => new B.CylinderGeometry(0.4, 0.45, 3.2, 8), 1.6, 1], [() => new B.CylinderGeometry(0.22, 0.22, 1.3, 6).translate(0.6, 0, 0), 2.4, 1]],
};
const SHAPE = { box: () => new B.BoxGeometry(1, 1, 1), sphere: () => new B.SphereGeometry(0.5, 16, 12), cylinder: () => new B.CylinderGeometry(0.5, 0.5, 1, 16), cone: () => new B.ConeGeometry(0.5, 1, 16),
  pyramid: () => new B.ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4), torus: () => new B.TorusGeometry(0.4, 0.12, 10, 24) };
function makeBuild(b) {
  const solid = [], glow = [], e = new B.Euler(), q = new B.Quaternion(), m = new B.Matrix4();
  b.parts.forEach(p => {
    const g = SHAPE[p.s](); e.set(p.r[0] * Math.PI / 180, p.r[1] * Math.PI / 180, p.r[2] * Math.PI / 180); q.setFromEuler(e);
    g.applyMatrix4(m.compose(new B.Vector3(p.p[0], p.p[1], p.p[2]), q, new B.Vector3(p.z[0], p.z[1], p.z[2])));
    const c = new B.Color(p.c), k = p.e > 0 ? 1 + p.e : 1, n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r * k, c.g * k, c.b * k], i * 3);
    g.setAttribute('color', new B.BufferAttribute(arr, 3)); (p.e > 0 ? glow : solid).push(g);
  });
  const grp = new B.Group();
  if (solid.length) { const s = new B.Mesh(mergeGeometries(solid), new B.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); s.castShadow = s.receiveShadow = true; grp.add(s); }
  if (glow.length) { grp.add(new B.Mesh(mergeGeometries(glow), new B.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))); addLight(grp, b.parts.find(p => p.e > 0).p[0], b.parts.find(p => p.e > 0).p[1] + 1, b.parts.find(p => p.e > 0).p[2], 0xbfe8ff, 200, 40, true); }
  grp.scale.setScalar(b.scale); return grp;
}
function disposeObj(o) { o.traverse(n => { if (n.geometry) n.geometry.dispose(); if (n.material) [].concat(n.material).forEach(m => m.dispose()); }); }

/* blocky terrain: top faces + only the exposed side faces, with per-corner ambient occlusion */
function blockyGeo(H, N, CS, pal, w, T) {
  const P = [], Nn = [], C = [], U = [], I = [], dirt = new B.Color('#76563a'), stone = pal.rock, half = N * CS / 2;
  const cols = [new B.Color(), new B.Color(), new B.Color(), new B.Color()], base = new B.Color(), wc = new B.Color(); let vi = 0;
  const get = (i, j, d) => (i < 0 || j < 0 || i >= N || j >= N ? d : H[i * N + j]);
  const quad = (v, n, uv) => { for (let k = 0; k < 4; k++) { P.push(v[k][0], v[k][1], v[k][2]); Nn.push(n[0], n[1], n[2]); C.push(cols[k].r, cols[k].g, cols[k].b); U.push(uv[k][0], uv[k][1]); } I.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4; };
  for (let ix = 0; ix < N; ix++) for (let iz = 0; iz < N; iz++) {
    const h = H[ix * N + iz], x0 = ix * CS - half, x1 = x0 + CS, z0 = iz * CS - half, z1 = z0 + CS, r = h - w, n = hash(ix * 1.7, iz * 2.3);
    const hx1 = get(ix + 1, iz, h), hx0 = get(ix - 1, iz, h), hz1 = get(ix, iz + 1, h), hz0 = get(ix, iz - 1, h);
    const steep = Math.max(Math.abs(h - hx1), Math.abs(h - hx0), Math.abs(h - hz1), Math.abs(h - hz0)) >= 2 * CS, grassy = r >= 1.2 && h < T.treeLine;
    if (r < 1.2) base.copy(pal.sand); else if (h < T.treeLine) base.copy(pal.grass).lerp(pal.forest, clamp((r - 3) / 8, 0, 1));
    else if (h < T.snowLine) base.copy(pal.rock).lerp(pal.grass, clamp((T.snowLine - 4 - h) / 8, 0, 0.6)); else base.copy(pal.snow).lerp(pal.rock, clamp((T.snowLine + 4 - h) / 4, 0, 1));
    if (steep && r >= 1.2) base.lerp(pal.rock, 0.7); base.multiplyScalar(0.88 + n * 0.24);
    [[-1, -1], [-1, 1], [1, 1], [1, -1]].forEach(([sx, sz], k) => { const a = get(ix + sx, iz, h) > h, b = get(ix, iz + sz, h) > h, d = get(ix + sx, iz + sz, h) > h;
      cols[k].copy(base).multiplyScalar(1 - (a && b ? 3 : (a ? 1 : 0) + (b ? 1 : 0) + (d ? 1 : 0)) * 0.11); });
    quad([[x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]], [0, 1, 0], [[0, 0], [0, 1], [1, 1], [1, 0]]);
    const wall = (nh, A, Bp, nrm) => { if (nh >= h) return; const dh = h - nh;
      wc.copy(dh >= 3 * CS ? stone : (grassy ? dirt : base)).multiplyScalar(0.85 + n * 0.15);
      cols[0].copy(wc).multiplyScalar(0.8); cols[1].copy(cols[0]); cols[2].copy(wc); cols[3].copy(wc);
      quad([[A[0], nh, A[1]], [Bp[0], nh, Bp[1]], [Bp[0], h, Bp[1]], [A[0], h, A[1]]], nrm, [[0, 0], [1, 0], [1, dh / CS], [0, dh / CS]]); };
    wall(hx1, [x1, z1], [x1, z0], [1, 0, 0]); wall(hx0, [x0, z0], [x0, z1], [-1, 0, 0]); wall(hz1, [x0, z1], [x1, z1], [0, 0, 1]); wall(hz0, [x1, z0], [x0, z0], [0, 0, -1]);
  }
  const g = new B.BufferGeometry();
  g.setAttribute('position', new B.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new B.Float32BufferAttribute(Nn, 3));
  g.setAttribute('color', new B.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new B.Float32BufferAttribute(U, 2)); g.setIndex(new B.BufferAttribute(new Uint32Array(I), 1)); return g;
}

const floaters = [], sprays = [];
const wave = (x, z, t) => Math.sin(x * 0.18 + t * 0.9) * 0.35 + Math.sin(z * 0.23 - t * 1.1) * 0.3 + Math.sin((x + z) * 0.5 + t * 1.7) * 0.12;
function seaSpot(b, w, gh) {
  const ok = (x, z) => [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([dx, dz]) => w - gh(x + dx, z + dz) > 3);
  if (b.at && ok(b.at[0], b.at[1])) return [b.at[0], w, b.at[1]];
  let best = null, bd = 1e9;
  for (let i = 0; i < 700; i++) { const a = 0.9 + (Math.random() - 0.5) * 2.4, r = 40 + Math.random() * 215, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) > 250 || Math.abs(z) > 250) continue; if (ok(x, z) && r < bd) { bd = r; best = [x, w, z]; } }
  return best;
}
function makeSpray(outer, sc) {
  const n = 110, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n); for (let i = 0; i < n; i++) life[i] = Math.random() * 1.2;
  const g = new B.BufferGeometry(); g.setAttribute('position', new B.BufferAttribute(pos, 3));
  const pts = new B.Points(g, new B.PointsMaterial({ color: 0xffffff, size: 0.55, transparent: true, opacity: 0.5, depthWrite: false, blending: B.AdditiveBlending }));
  pts.frustumCulled = false; worldG.add(pts); return { pts, pos, vel, life, n, outer, sc };
}
function updateFloaters(t) {
  floaters.forEach(f => { const e = 2.5, a = Math.cos(f.yaw), c = -Math.sin(f.yaw), d = Math.sin(f.yaw), h = Math.cos(f.yaw);
    const dwf = (wave(f.x + a * e, f.z + c * e, t) - wave(f.x - a * e, f.z - c * e, t)) / (2 * e), dws = (wave(f.x + d * e, f.z + h * e, t) - wave(f.x - d * e, f.z - h * e, t)) / (2 * e);
    f.outer.position.y = SP.water.level + wave(f.x, f.z, t) * 0.9 - 0.7 * f.sc; f.inner.rotation.z = Math.atan(dwf) * 0.8; f.inner.rotation.x = -Math.atan(dws) * 0.8; });
}
function updateSprays(dt) {
  sprays.forEach(s => { const o = s.outer, c = Math.cos(o.rotation.y), sn = Math.sin(o.rotation.y), P = s.pos, V = s.vel;
    for (let i = 0; i < s.n; i++) {
      if ((s.life[i] -= dt) <= 0) { const lx = (Math.random() * 17 - 7.5) * s.sc, lz = (Math.random() < 0.5 ? -1 : 1) * 2.1 * s.sc;
        P[i * 3] = o.position.x + lx * c + lz * sn; P[i * 3 + 1] = o.position.y + 0.4 * s.sc; P[i * 3 + 2] = o.position.z - lx * sn + lz * c;
        V[i * 3] = (Math.random() - 0.5) * 1.6; V[i * 3 + 1] = 1.5 + Math.random() * 2.5; V[i * 3 + 2] = (Math.random() - 0.5) * 1.6; s.life[i] = 0.6 + Math.random() * 0.8; }
      V[i * 3 + 1] -= 6 * dt; P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
    } s.pts.geometry.attributes.position.needsUpdate = true; });
}
function frameShip() {
  const f = floaters[0]; if (!f) return; const L = Math.hypot(f.x, f.z) || 1, ox = f.x / L, oz = f.z / L, d = 26 * f.sc;
  camera.position.set(f.x + ox * d - oz * 8, SP.water.level + 7 + f.sc * 2, f.z + oz * d + ox * 8); controls.target.set(f.x, SP.water.level + 5 * f.sc, f.z);
}
function buildWorld(sp) {
  SP = sp; heightFn = makeHeight(sp);
  const blocky = sp.style === 'blocky'; BLK = blocky;
  const qn = Q[qName], T = sp.terrain, w = sp.water.level, N = blocky ? Math.round(qn.res * 0.75) : qn.res, CS = SIZE / N;
  while (worldG.children.length) { const c = worldG.children[0]; worldG.remove(c); disposeObj(c); }
  ctx.lights.length = 0; ctx.beams.length = 0; ctx.budget = 10;
  ctx.lampMat = new B.MeshStandardMaterial({ color: 0x2a1a0a, emissive: 0xffa040, emissiveIntensity: 0 });
  const pal = Object.fromEntries(Object.entries(T.palette).map(([k, v]) => [k, new B.Color(v)]));
  let H = null, geo;
  if (blocky) {
    H = new Float32Array(N * N); const fl = Math.round((w - 12) / CS) * CS;
    for (let ix = 0; ix < N; ix++) for (let iz = 0; iz < N; iz++) { let h = Math.round(heightFn((ix + 0.5) * CS - S2, (iz + 0.5) * CS - S2) / CS) * CS; if (h < fl) h = fl; H[ix * N + iz] = h; }
    geo = blockyGeo(H, N, CS, pal, w, T);
  } else {
    geo = new B.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2); const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightFn(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals(); const nrm = geo.attributes.normal, col = new Float32Array(pos.count * 3), c = new B.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i), slope = 1 - nrm.getY(i), n = hash(pos.getX(i) * 3.1, pos.getZ(i) * 3.1), r = h - w;
      if (r < 1.2) c.copy(pal.sand); else if (h < T.treeLine) c.copy(pal.grass).lerp(pal.forest, clamp((r - 3) / 8, 0, 1));
      else if (h < T.snowLine) c.copy(pal.rock).lerp(pal.grass, clamp((T.snowLine - 4 - h) / 8, 0, 0.6)); else c.copy(pal.snow).lerp(pal.rock, clamp((T.snowLine + 4 - h) / 4, 0, 1));
      if (slope > 0.22 && r >= 1.2) c.lerp(pal.rock, clamp((slope - 0.22) * 5, 0, 1)); c.multiplyScalar(0.9 + n * 0.2); col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new B.BufferAttribute(col, 3));
  }
  terrain.geometry.dispose(); terrain.geometry = geo; tmat.map = blocky ? tile : null; tmat.needsUpdate = true;
  skirt.position.y = T.base - 0.05; skirt.material.color.set(sp.atmosphere < 0.5 ? T.palette.grass : T.palette.sand);
  const gh = blocky ? (x, z) => H[clamp(Math.floor((x + S2) / CS), 0, N - 1) * N + clamp(Math.floor((z + S2) / CS), 0, N - 1)] : heightFn;
  const snap = blocky ? v => (Math.floor((v + S2) / CS) + 0.5) * CS - S2 : v => v; ghFn = gh;
  // water depth texture
  const hd = hmap.image.data;
  for (let j = 0; j < HR; j++) for (let i = 0; i < HR; i++) { const x = (i / (HR - 1) - 0.5) * SIZE, z = (j / (HR - 1) - 0.5) * SIZE; hd[j * HR + i] = blocky ? gh(x, z) : heightFn(x, z); }
  hmap.needsUpdate = true; waterU.uLevel.value = w; waterU.uBl.value = blocky ? 1 : 0; tu.uWater.value = w; water.position.y = w; water.visible = w > -19;
  // vegetation
  const V = sp.veg;
  if (V.type !== 'none' && V.density > 0) {
    const cnt = Math.round(1800 * V.density * Math.min(1, qn.res / 240)), parts = VEG[V.type], leafMat = new B.MeshStandardMaterial({ roughness: 0.9 }), trunkMat = new B.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1 });
    const ims = parts.map(([gf, oy, kind]) => ({ m: new B.InstancedMesh(gf(), kind ? leafMat : trunkMat, cnt), oy, kind })), hsl = {}; new B.Color(V.color).getHSL(hsl);
    const m4 = new B.Matrix4(), q = new B.Quaternion(), P = new B.Vector3(), Sc = new B.Vector3(), up = new B.Vector3(0, 1, 0), cc = new B.Color(), vs = V.type === 'spruce' ? CS * 0.7 : 1;
    const lo = V.type === 'palm' ? w + 1 : w + 1.6, hi = V.type === 'palm' ? w + 6 : V.type === 'cactus' ? T.treeLine + 10 : T.treeLine + 1; let placed = 0;
    for (let tries = 0; tries < cnt * 8 && placed < cnt; tries++) {
      const x = snap((Math.random() - 0.5) * 500), z = snap((Math.random() - 0.5) * 500), h = gh(x, z);
      if (h < lo || h > hi || Math.abs(gh(x + 1.5 * CS, z) - h) > 1.6 * CS || Math.abs(gh(x, z + 1.5 * CS) - h) > 1.6 * CS) continue;
      const s = (0.85 + Math.random() * 0.5) * vs; q.setFromAxisAngle(up, blocky ? 0 : Math.random() * 6.28); Sc.setScalar(s);
      cc.setHSL(hsl.h + (Math.random() - 0.5) * 0.05, hsl.s, clamp(hsl.l * (0.75 + Math.random() * 0.5), 0, 1));
      ims.forEach(({ m, oy, kind }) => { m4.compose(P.set(x, h + oy * s - (blocky ? 0 : 0.2), z), q, Sc); m.setMatrixAt(placed, m4); if (kind) m.setColorAt(placed, cc); }); placed++;
    }
    ims.forEach(({ m }) => { m.count = placed; m.castShadow = m.receiveShadow = true; worldG.add(m); });
  }
  // props
  const rng = { cabin: [w + 2, T.treeLine + 3], tower: [w + 2, T.treeLine + 6], lighthouse: [w + 1.4, w + 4.5], crystal: [w + 1.5, T.snowLine], rock: [w + 1, T.snowLine + 10], ruin: [w + 2, T.treeLine + 6], lantern: [w + 2.2, w + 8] };
  const spot = (lo, hi) => { for (let k = 0; k < 300; k++) { const x = snap((Math.random() - 0.5) * 400), z = snap((Math.random() - 0.5) * 400), h = gh(x, z);
    if (h >= lo && h <= hi && Math.abs(gh(x + 2, z) - h) < 1.2 * CS && Math.abs(gh(x, z + 2) - h) < 1.2 * CS) return [x, h, z]; } return null; };
  sp.props.forEach(pr => { for (let i = 0; i < pr.count; i++) { const s = spot(...rng[pr.type]); if (!s) continue;
    const g = new B.Group(); PROPS[pr.type](g, pr.color || null); g.position.set(s[0], s[1] - 0.1, s[2]); g.rotation.y = blocky ? Math.round(Math.random() * 4) * Math.PI / 2 : Math.random() * 6.28; worldG.add(g); } });
  // free-form builds (anything the AI designs from primitives)
  floaters.length = 0; sprays.length = 0;
  sp.builds.forEach(b => { let s = null; if (b.float) { s = seaSpot(b, w, gh); if (!s) return; const phi = Math.atan2(s[2], s[0]), yaw = b.rot ? b.rot * Math.PI / 180 : Math.atan2(-Math.cos(phi), -Math.sin(phi)), outer = new B.Group(), inner = makeBuild(b);
      outer.add(inner); outer.position.set(s[0], w, s[2]); outer.rotation.y = yaw; worldG.add(outer); floaters.push({ outer, inner, x: s[0], z: s[2], yaw, sc: b.scale }); sprays.push(makeSpray(outer, b.scale)); return; }
    if (b.at) { const x = snap(b.at[0]), z = snap(b.at[1]); s = [x, gh(x, z), z]; } else s = spot(w + 2, T.treeLine + 6);
    if (!s) return; const g = makeBuild(b); g.position.set(s[0], s[1] - 0.2, s[2]); worldG.add(g); });
  renderer.shadowMap.needsUpdate = true;
}

function setQuality(name) {
  qName = name; try { localStorage.setItem('sf-q', name); } catch (e) {}
  const q = Q[name]; dprNow = Math.min(q.dpr, devicePixelRatio || 1);
  renderer.setPixelRatio(dprNow); composer.setPixelRatio(dprNow); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  sun.shadow.mapSize.set(q.shadow, q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  grPass.enabled = !!q.god; if ($('qual')) $('qual').textContent = 'Quality: ' + name; if (INF) stream.rebuildAll(); else buildWorld(SP);
}

function applySpec(sp) {
  S.time = sp.sky.time; S.auto = sp.sky.auto; S.level = Math.max(sp.sky.storm, 0.01); S.storm = sp.sky.storm > 0.05; S.fog = sp.sky.fog; S.exposure = sp.post.exposure; S.atm = sp.atmosphere; S.stars = sp.space.stars;
  bloom.strength = sp.post.bloom; const u = grade.uniforms;
  u.uVig.value = sp.post.vignette; u.uGrain.value = sp.post.grain; u.uAber.value = sp.post.aberration; u.uSat.value = sp.post.saturation; u.uCon.value = sp.post.contrast;
  waterU.uDeep.value.set(sp.water.deep); waterU.uShallow.value.set(sp.water.shallow);
  earth.visible = sp.atmosphere < 0.5 && sp.space.earth;
  setCtl('cover', sp.sky.cloud); setCtl('wind', sp.sky.wind); setCtl('rain', sp.sky.rain);
  gui.controllersRecursive().forEach(c => c.updateDisplay()); camera.position.set(110, 45, 140); controls.target.set(0, 8, 0); envKey = -1;
}

const extras = initExtras({ scene, camera, controls, renderer, gui, getHeight: () => ghFn, getSpec: () => SP, getStorm: () => stormK, getDay: () => dayK });

/* ---------- infinite streaming world ---------- */
let INF = false, GRID = null, realMode = false; globalThis.__SF_INF = false;
const stream = createStream({ scene, camera, controls, material: tmat, hmap, waterU, getQuality: () => qName, isWalking: () => extras.walking });
function setInfinite(on) {
  INF = on; globalThis.__SF_INF = on; $('inf').classList.toggle('on', on);
  if (on) {
    terrain.visible = false; skirt.visible = false; worldG.visible = false; tmat.map = null; tmat.needsUpdate = true;
    waterU.uHalf.value = 512; waterU.uBl.value = 0; waterU.uLevel.value = SP.water.level; tu.uWater.value = SP.water.level; water.position.y = SP.water.level; water.visible = SP.water.level > -19;
    controls.maxDistance = 900; stream.enable(SP, GRID); ghFn = stream.height; extras.rebuild();
    status('Infinite world on. W A S D flies, Q and E change height, Shift is faster, F walks. Chunks stream in around you.');
  } else {
    stream.disable(); terrain.visible = true; skirt.visible = true; worldG.visible = true;
    waterU.uHalf.value = S2; waterU.uCen.value.set(0, 0); water.position.x = 0; water.position.z = 0; controls.maxDistance = 520;
    if (clouds) { clouds.position.x = 0; clouds.position.z = 0; extraClouds.forEach(c => { c.position.x = 0; c.position.z = 0; }); }
    load(sanitize({ ...SP, place: null })); status('Island mode.');
  }
}
function infTick(dt) {
  sky.position.copy(camera.position); stars.position.copy(camera.position);
  if (!INF) return;
  stream.update(dt);
  water.position.x = Math.round(camera.position.x / 12) * 12; water.position.z = Math.round(camera.position.z / 12) * 12;
  if (clouds) { clouds.position.x = camera.position.x; clouds.position.z = camera.position.z; extraClouds.forEach(c => { c.position.x = camera.position.x; c.position.z = camera.position.z; }); }
}
$('inf').onclick = () => setInfinite(!INF);
const DEFPH = $('prompt').placeholder;
$('real').onclick = () => { realMode = !realMode; $('real').classList.toggle('on', realMode); $('prompt').placeholder = realMode ? 'Type a real place: Mount Fuji, Banff National Park, Cape Town...' : DEFPH; status(realMode ? 'Real places on. Type a place name and press Generate.' : 'Real places off.'); };

/* ---------- UI wiring ---------- */
const status = t => { $('status').textContent = t; };
const busy = (on, t) => { $('busy').classList.toggle('on', on); if (t) $('busytxt').textContent = t; };
const tick = () => new Promise(r => setTimeout(r, 60));
const enc = sp => btoa(unescape(encodeURIComponent(JSON.stringify(sp))));
const dec = s => JSON.parse(decodeURIComponent(escape(atob(s))));
let hist = []; try { hist = JSON.parse(localStorage.getItem('sf-hist') || '[]'); } catch (e) {}
function renderHist() { const h = $('hist'); h.textContent = '';
  hist.forEach(it => { const b = document.createElement('button'); b.textContent = it.prompt; b.title = it.prompt; b.onclick = () => { $('prompt').value = it.prompt; load(sanitize(it.spec)); status('Loaded from history.'); }; h.appendChild(b); }); }
function saveHist(prompt, spec) { hist = [{ prompt, spec }, ...hist.filter(x => x.prompt !== prompt)].slice(0, 8); try { localStorage.setItem('sf-hist', JSON.stringify(hist)); } catch (e) {} renderHist(); }
async function loadPlace(sp) {
  busy(true, 'Downloading real elevation for ' + sp.place.name + '...'); await tick();
  try { const grid = await fetchGrid(sp.place, p => { $('busytxt').textContent = 'Downloading real elevation... ' + p + '%'; }); busy(true, 'Building the landscape...'); await tick(); busy(false); load(sp, grid); }
  catch (e) { busy(false); status('Could not download elevation data (' + e.message + '). Check your connection and try again.'); }
}
function load(sp, grid) {
  if (sp.place && !grid) return loadPlace(sp);
  GRID = grid || null;
  if (sp.place && !INF) { SP = sp; applySpec(sp); setInfinite(true); }
  if (INF) { SP = sp; applySpec(sp); water.position.y = sp.water.level; water.visible = sp.water.level > -19; waterU.uLevel.value = sp.water.level; tu.uWater.value = sp.water.level; stream.setSpec(sp, GRID); extras.rebuild(); updateEnv(true); }
  else { buildWorld(sp); applySpec(sp); extras.rebuild(); updateEnv(true); frameShip(); }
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
    else { sp = sanitize(localInterpret(prompt)); src = 'the OFFLINE engine - no API key saved, so it only understands keywords. Click Key at the top to turn on full AI'; }
  } catch (e) { sp = sanitize(localInterpret(prompt)); src = 'the offline engine (AI error: ' + e.message + ')'; }
  if (realMode && !sp.place) { try { busy(true, 'Finding the place...'); const g = await geocode(placeName(prompt)); sp = sanitize(deep(sp, placeRecipe(g))); } catch (e) { status('Could not find "' + placeName(prompt) + '". Try a more specific name, like "Mount Fuji, Japan".'); busy(false); return; } }
  busy(true, 'Building terrain, forests and lighting...'); await tick();
  await load(sp); saveHist(prompt, sp); status('Built by ' + src + '. ' + (sp.place ? 'Real terrain of ' + sp.place.name + '. W A S D flies, Shift is faster, F walks. ' : '') + sp.builds.length + ' structure(s), ' + (sp.style === 'blocky' ? 'blocky' : 'smooth') + ' style.'); busy(false);
}
$('gen').onclick = () => generate($('prompt').value);
$('refine').onclick = () => generate($('prompt').value, true);
$('prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate($('prompt').value); });
$('dice').onclick = () => { const p = randomPrompt(); $('prompt').value = p; generate(p); };
Object.keys(PRESETS).forEach(k => { const b = document.createElement('button'); b.textContent = k; b.onclick = async () => { busy(true, 'Building ' + k + '...'); await tick(); $('prompt').value = k; await load(sanitize(deep(DEFAULT, PRESETS[k]))); busy(false); status('Preset loaded.'); }; $('presets').appendChild(b); });
$('shot').onclick = () => { composer.render(); const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = (SP.name || 'world') + '.png'; a.click(); };
$('cine').onclick = () => { controls.autoRotate = !controls.autoRotate; $('cine').classList.toggle('on', controls.autoRotate); document.body.classList.toggle('cinema', controls.autoRotate); };
$('vary').onclick = async () => { busy(true, 'New variation...'); await tick(); load(sanitize({ ...SP, seed: 1 + Math.floor(Math.random() * 99998) })); busy(false); };
$('exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(SP, null, 1)], { type: 'application/json' })); a.download = 'world.json'; a.click(); };
$('imp').onclick = () => { const t = prompt('Paste world JSON:'); if (!t) return; try { load(sanitize(JSON.parse(t))); status('Imported.'); } catch (e) { status('That JSON could not be read.'); } };
$('link').onclick = async () => { try { await navigator.clipboard.writeText(location.href); status('Share link copied.'); } catch (e) { status('Copy the address bar to share this world.'); } };
$('set').onclick = () => { try { $('key').value = localStorage.getItem('sf-key') || ''; $('model').value = localStorage.getItem('sf-model') || ''; $('prov').value = localStorage.getItem('sf-prov') || 'auto'; $('base').value = localStorage.getItem('sf-base') || ''; } catch (e) {} $('modal').classList.add('on'); };
$('kclose').onclick = () => $('modal').classList.remove('on');
$('ksave').onclick = () => { try { localStorage.setItem('sf-key', $('key').value.trim()); localStorage.setItem('sf-model', $('model').value.trim()); localStorage.setItem('sf-prov', $('prov').value); localStorage.setItem('sf-base', $('base').value.trim()); } catch (e) {} $('modal').classList.remove('on'); status($('key').value.trim() ? 'Key saved. AI is on.' : 'Key cleared. Offline engine is on.'); };
if ($('qual')) { $('qual').textContent = 'Quality: ' + qName; $('qual').onclick = () => { const k = Object.keys(Q); setQuality(k[(k.indexOf(qName) + 1) % k.length]); status('Quality: ' + qName + ' (resolution also auto-adjusts to keep the frame rate smooth).'); }; }
addEventListener('keydown', e => { if (e.key.toLowerCase() === 'h' && !/TEXTAREA|INPUT/.test(document.activeElement.tagName)) document.body.classList.toggle('hide'); });
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

/* ---------- interface: time scrubber + conditions chips ---------- */
const fmtT = h => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60); return (hh % 12 || 12) + ':' + String(mm).padStart(2, '0') + ' ' + (hh >= 12 ? 'PM' : 'AM'); };
let uiN = 0, todDrag = false;
$('tod').addEventListener('pointerdown', () => { todDrag = true; });
addEventListener('pointerup', () => { todDrag = false; });
$('tod').addEventListener('input', () => { S.auto = false; S.time = +$('tod').value; gui.controllersRecursive().forEach(c => c.updateDisplay()); });
function uiTick() {
  if (++uiN % 8) return;
  $('clk').textContent = fmtT(S.time); if (!todDrag) $('tod').value = S.time;
  const w = S.atm < 0.5 ? 'No atmosphere' : stormK > 0.6 ? 'Thunderstorm' : stormK > 0.15 ? 'Light rain' : SP.sky.cloud > 0.6 ? 'Overcast' : SP.sky.cloud > 0.3 ? 'Partly cloudy' : 'Clear';
  $('cond').textContent = w + (S.fog * S.atm > 0.006 ? ', foggy' : '');
}

/* ---------- start ---------- */
renderHist(); grPass.enabled = !!Q[qName].god;
let first = sanitize(deep(DEFAULT, PRESETS['Minecraft island']));
try { if (location.hash.startsWith('#s=')) first = sanitize(dec(location.hash.slice(3))); } catch (e) {}
load(first);

/* ---------- loop (with adaptive resolution) ---------- */
const clock = new B.Clock(), sunS = new B.Vector3(), camDir = new B.Vector3(); let frame = 0, accT = 0, accF = 0;
function adapt(dt) {
  accT += dt; accF++; if (accF < 45) return;
  const ms = accT / accF * 1000, cap = Math.min(Q[qName].dpr, devicePixelRatio || 1); accT = 0; accF = 0; let n = dprNow;
  if (ms > 23) n = Math.max(0.6, dprNow - 0.15); else if (ms < 13) n = Math.min(cap, dprNow + 0.1);
  if (Math.abs(n - dprNow) > 0.01) { dprNow = n; renderer.setPixelRatio(n); composer.setPixelRatio(n); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); }
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime; frame++;
  waterU.uTime.value = t; tu.uTime.value = t; grade.uniforms.uTime.value = t % 100;
  applyTime(dt); fx.update(dt, t); extras.update(dt, t); updateEnv(false); updateFloaters(t); updateSprays(dt); infTick(dt);
  const night = clamp(1 - dayK * 1.4, 0, 1), wet = clamp((0.95 - terrain.material.roughness) / 0.5, 0, 1);
  tu.uWet.value = wet; tu.uCaus.value = S.caus * dayK * (1 - stormK * 0.6); waterU.uRain.value = stormK * SP.sky.rain;
  if (ctx.lampMat) ctx.lampMat.emissiveIntensity = night * 5;
  ctx.lights.forEach((o, i) => { o.l.intensity = (o.always ? 1 : night) * o.base * (0.9 + 0.1 * Math.sin(t * 11 + i * 3) * Math.sin(t * 7.3 + i)); });
  ctx.beams.forEach(b => { b.pivot.rotation.y = t * 0.8 + b.phase; b.mat.opacity = night * 0.28; });
  sunS.copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera); camera.getWorldDirection(camDir);
  const facing = sunDir.dot(camDir); grPass.uniforms.uSun.value.set(sunS.x * 0.5 + 0.5, sunS.y * 0.5 + 0.5);
  grPass.uniforms.uInt.value = facing > 0 && S.atm > 0.5 ? facing * S.god * dayK * (1 - 0.4 * stormK) : 0;
  if (earth.visible) { earth.position.copy(camera.position).add(new B.Vector3(-0.45, 0.33, -0.83).normalize().multiplyScalar(2600)); earth.material.uniforms.uSun.value.copy(sunDir); earth.material.uniforms.uT.value = t; }
  if (frame % 5 === 0) renderer.shadowMap.needsUpdate = true;
  uiTick(); if (!extras.walking) controls.update();
  composer.render(); if (t > 3) adapt(dt);
});
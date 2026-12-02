import { initEffects } from './effects.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';

/* ---------- renderer / scene / camera ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xa8c8e8, 0.0035);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.5, 6000);
camera.position.set(110, 45, 140);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 8, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.maxDistance = 450;

/* ---------- sky, sun, stars, lights ---------- */
const sky = new Sky();
sky.scale.setScalar(5000);
scene.add(sky);

const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 1, far: 600 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbcd8ff, 0x445533, 0.6);
scene.add(hemi);

const starGeo = new THREE.BufferGeometry();
const sp = new Float32Array(2500 * 3);
for (let i = 0; i < 2500; i++) {
  const v = new THREE.Vector3().randomDirection();
  v.y = Math.abs(v.y);
  sp.set(v.multiplyScalar(3500).toArray(), i * 3);
}
starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
scene.add(stars);

/* ---------- terrain (procedural heightfield) ---------- */
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
function fbm(x, y) { let a = 0.5, s = 0, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; } return s; }
function heightAt(x, z) {
  const d = Math.hypot(x, z) / 190;
  const fall = clamp(1 - d * d, 0, 1);
  const e = fbm(x * 0.011 + 10, z * 0.011);
  return e * e * 95 * fall - 7 + fbm(x * 0.09, z * 0.09) * 2.2;
}

const SIZE = 420, SEG = 280;
const tGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
const pos = tGeo.attributes.position;
for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
tGeo.computeVertexNormals();
const col = new Float32Array(pos.count * 3), nrm = tGeo.attributes.normal, c = new THREE.Color();
const SAND = new THREE.Color('#d9c690'), GRASS = new THREE.Color('#4d8a38'), FOREST = new THREE.Color('#2f6a2c'),
      ROCK = new THREE.Color('#7b7871'), SNOW = new THREE.Color('#f3f6f8');
for (let i = 0; i < pos.count; i++) {
  const h = pos.getY(i), slope = 1 - nrm.getY(i), n = hash(pos.getX(i) * 3.1, pos.getZ(i) * 3.1);
  if (h < 1.2) c.copy(SAND);
  else if (h < 14) c.copy(GRASS).lerp(FOREST, clamp((h - 3) / 8, 0, 1));
  else if (h < 30) c.copy(ROCK).lerp(GRASS, clamp((22 - h) / 8, 0, 0.6));
  else c.copy(SNOW).lerp(ROCK, clamp((34 - h) / 4, 0, 1));
  if (slope > 0.22 && h > 1.2) c.lerp(ROCK, clamp((slope - 0.22) * 5, 0, 1));
  c.multiplyScalar(0.9 + n * 0.2);
  col.set([c.r, c.g, c.b], i * 3);
}
tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
terrain.receiveShadow = terrain.castShadow = true;
scene.add(terrain);

/* ---------- forest (instanced) ---------- */
const TREES = 1600;
const trunkI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 1 }), TREES);
const leafLo = new THREE.InstancedMesh(new THREE.ConeGeometry(1.9, 4.2, 8), new THREE.MeshStandardMaterial({ roughness: 0.9 }), TREES);
const leafHi = new THREE.InstancedMesh(new THREE.ConeGeometry(1.4, 3.6, 8), leafLo.material, TREES);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
let placed = 0;
for (let tries = 0; tries < 12000 && placed < TREES; tries++) {
  const x = (Math.random() - 0.5) * 340, z = (Math.random() - 0.5) * 340, h = heightAt(x, z);
  if (h < 1.6 || h > 15 || Math.abs(heightAt(x + 1.5, z) - h) > 1.6 || Math.abs(heightAt(x, z + 1.5) - h) > 1.6) continue;
  const s = 0.8 + Math.random() * 0.9;
  q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
  Sc.setScalar(s);
  [[trunkI, 1.1], [leafLo, 4.1], [leafHi, 6.4]].forEach(([mesh, oy]) => {
    m4.compose(P.set(x, h + oy * s - 0.2, z), q, Sc);
    mesh.setMatrixAt(placed, m4);
  });
  c.setHSL(0.28 + Math.random() * 0.08, 0.5, 0.18 + Math.random() * 0.1);
  leafLo.setColorAt(placed, c); leafHi.setColorAt(placed, c);
  placed++;
}
[trunkI, leafLo, leafHi].forEach(m => { m.count = placed; m.castShadow = m.receiveShadow = true; scene.add(m); });

/* ---------- water (custom shader: waves, fresnel, sun glint) ---------- */
const waterU = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
  uSky: { value: new THREE.Color(0x88b8ee) }, uDeep: { value: new THREE.Color(0x06303f) },
  uShallow: { value: new THREE.Color(0x1f8d98) }, uFog: { value: new THREE.Color(0xa8c8e8) }, uFogDensity: { value: 0.0035 },
};
const water = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400, 220, 220).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: waterU, transparent: true,
  vertexShader: /* glsl */`
    uniform float uTime; varying vec3 vW;
    float wave(vec2 p){ return sin(p.x*.18+uTime*.9)*.35 + sin(p.y*.23-uTime*1.1)*.3 + sin((p.x+p.y)*.5+uTime*1.7)*.12; }
    void main(){ vec3 p = position; p.y += wave(p.xz); vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: /* glsl */`
    uniform float uTime, uFogDensity; uniform vec3 uSunDir,uSunColor,uSky,uDeep,uShallow,uFog; varying vec3 vW;
    void main(){
      vec2 p = vW.xz;
      vec3 n = normalize(vec3(-(cos(p.x*.18+uTime*.9)*.063+cos((p.x+p.y)*.5+uTime*1.7)*.06+cos(p.x*1.9+uTime*2.3)*.095),
                              1.,
                              -(cos(p.y*.23-uTime*1.1)*.069+cos((p.x+p.y)*.5+uTime*1.7)*.06+cos(p.y*2.4-uTime*2.8)*.12)));
      vec3 v = normalize(cameraPosition - vW);
      float f = pow(1. - max(dot(n,v),0.), 4.);
      vec3 base = mix(uShallow, uDeep, clamp(length(vW.xz)/240.,0.,1.));
      vec3 col = mix(base, uSky, f*.85);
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
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.6, 0.85);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAber: { value: 0.0015 }, uVig: { value: 0.35 }, uGrain: { value: 0.03 }, uSat: { value: 1.12 }, uCon: { value: 1.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime,uAber,uVig,uGrain,uSat,uCon; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 d = (vUv-.5); float r2 = dot(d,d);
      vec3 c = vec3(texture2D(tDiffuse, vUv + d*uAber*r2*8.).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d*uAber*r2*8.).b);
      float l = dot(c, vec3(.299,.587,.114));
      c = mix(vec3(l), c, uSat);
      c = (c-.5)*uCon+.5;
      c = mix(c*vec3(1.04,1.0,.94), c*vec3(.92,.98,1.06), smoothstep(.2,.8,l));
      c *= 1. - uVig*smoothstep(.15,.8,r2*2.);
      c += (rnd(vUv*vec2(1920.,1080.)+uTime)-.5)*uGrain;
      gl_FragColor = vec4(max(c,0.), 1.);
    }`,
});
composer.addPass(grade);
composer.addPass(new OutputPass());

/* ---------- time of day, weather, lightning ---------- */
const S = { time: 15.5, auto: true, speed: 0.25, storm: false, exposure: 0.55 };
let stormK = 0, flash = 0, nextBolt = 3;
const tmp = new THREE.Color(), cNight = new THREE.Color(0x070b18), cDay = new THREE.Color(0xa8c8e8), cDusk = new THREE.Color(0xe08a5a), cStorm = new THREE.Color(0x4b5560);
function applyTime(dt) {
  if (S.auto) S.time = (S.time + dt * S.speed) % 24;
  stormK += ((S.storm ? 1 : 0) - stormK) * Math.min(dt * 0.6, 1);
  const ang = ((S.time - 6) / 12) * Math.PI, elev = Math.sin(ang);
  const dir = new THREE.Vector3(Math.cos(ang) * 0.85, elev, 0.45).normalize();
  const day = clamp(elev * 3 + 0.2, 0, 1), dusk = clamp(1 - Math.abs(elev) * 4, 0, 1);
  sun.position.copy(dir).multiplyScalar(300).add(controls.target);
  sun.target.position.copy(controls.target);
  const sunCol = new THREE.Color(0xfff2e0).lerp(new THREE.Color(0xff8a40), dusk);
  sun.color.copy(sunCol);
  sun.intensity = 3.2 * day * (1 - 0.8 * stormK);
  hemi.intensity = (0.08 + 0.7 * day) * (1 - 0.35 * stormK) + flash * 6;
  hemi.color.set(0xbcd8ff).lerp(new THREE.Color(0xff9a60), dusk * 0.5);
  const U = sky.material.uniforms;
  U.sunPosition.value.copy(dir);
  U.turbidity.value = lerp(4, 22, stormK); U.rayleigh.value = lerp(1.6, 0.4, stormK) + dusk * 1.2;
  U.mieCoefficient.value = 0.005; U.mieDirectionalG.value = 0.8;
  tmp.copy(cNight).lerp(cDay, day).lerp(cDusk, dusk * 0.7).lerp(cStorm, stormK * 0.8 * Math.max(day, 0.15));
  scene.fog.color.copy(tmp); scene.fog.density = 0.0030 + 0.0035 * stormK;
  waterU.uFog.value.copy(tmp); waterU.uFogDensity.value = scene.fog.density;
  waterU.uSky.value.copy(tmp).multiplyScalar(0.9).lerp(new THREE.Color(0x3a6fb0), 0.3 * day * (1 - stormK));
  waterU.uSunDir.value.copy(dir); waterU.uSunColor.value.copy(sunCol).multiplyScalar(day * (1 - stormK));
  stars.material.opacity = clamp(-elev * 4, 0, 1) * (1 - stormK);
  renderer.toneMappingExposure = S.exposure + flash * 1.2;
  if (S.storm) { nextBolt -= dt; if (nextBolt < 0) { flash = 1; nextBolt = 2 + Math.random() * 7; fx.strike(); } }
  flash = Math.max(0, flash - dt * (flash > 0.5 ? 6 : 3)) * (Math.random() > 0.9 ? 1.6 : 1);
  flash = Math.min(flash, 1);
}

/* ---------- GUI ---------- */
const gui = new GUI({ title: 'Scene Studio' });
const gT = gui.addFolder('Time & weather');
gT.add(S, 'time', 0, 24, 0.01).name('Time of day').listen();
gT.add(S, 'auto').name('Auto cycle'); gT.add(S, 'speed', 0, 2, 0.01).name('Cycle speed');
gT.add(S, 'storm').name('Storm + lightning');
const gP = gui.addFolder('Post-processing');
gP.add(S, 'exposure', 0.1, 2, 0.01).name('Exposure');
gP.add(bloom, 'strength', 0, 2, 0.01).name('Bloom');
gP.add(bloom, 'radius', 0, 1, 0.01).name('Bloom radius');
gP.add(bloom, 'threshold', 0, 1.5, 0.01).name('Bloom threshold');
gP.add(grade.uniforms.uAber, 'value', 0, 0.01, 0.0001).name('Chromatic aberration');
gP.add(grade.uniforms.uVig, 'value', 0, 1, 0.01).name('Vignette');
gP.add(grade.uniforms.uGrain, 'value', 0, 0.2, 0.001).name('Film grain');
gP.add(grade.uniforms.uSat, 'value', 0, 2, 0.01).name('Saturation');
gP.add(grade.uniforms.uCon, 'value', 0.5, 1.5, 0.01).name('Contrast');

const fx = initEffects({ scene, camera, controls, terrain, heightAt, gui, S, sun, getStorm: () => stormK });

/* ---------- loop ---------- */
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  waterU.uTime.value = t; grade.uniforms.uTime.value = t % 100;
  applyTime(dt); fx.update(dt, t); controls.update(); composer.render();
});
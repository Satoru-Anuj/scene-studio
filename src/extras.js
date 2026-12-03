import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const B = THREE, clamp = B.MathUtils.clamp;

export function initExtras({ scene, camera, controls, renderer, gui, getHeight, getSpec, getStorm, getDay }) {
  const $ = id => document.getElementById(id);
  const cfg = { aurora: 0.8, fireflies: 1, volume: 0.7 };
  const gf = gui.addFolder('Extras');
  gf.add(cfg, 'aurora', 0, 1.5, 0.01).name('Aurora');
  gf.add(cfg, 'fireflies', 0, 1, 0.01).name('Fireflies');
  gf.add(cfg, 'volume', 0, 1, 0.01).name('Sound volume');

  /* ---------- fireflies ---------- */
  const FN = 500, fpos = new Float32Array(FN * 3), fseed = new Float32Array(FN);
  for (let i = 0; i < FN; i++) fseed[i] = Math.random();
  const fg = new B.BufferGeometry();
  fg.setAttribute('position', new B.BufferAttribute(fpos, 3));
  fg.setAttribute('aSeed', new B.BufferAttribute(fseed, 1));
  const fu = { uTime: { value: 0 }, uNight: { value: 0 } };
  const flies = new B.Points(fg, new B.ShaderMaterial({
    uniforms: fu, transparent: true, depthWrite: false, blending: B.AdditiveBlending,
    vertexShader: `attribute float aSeed; uniform float uTime; varying float vF;
      void main(){
        vec3 p = position;
        p.x += sin(uTime*.6 + aSeed*40.)*1.4; p.y += sin(uTime*.9 + aSeed*25.)*.7; p.z += cos(uTime*.5 + aSeed*31.)*1.4;
        vec4 mv = modelViewMatrix*vec4(p,1.);
        vF = .5 + .5*sin(uTime*2. + aSeed*60.);
        gl_PointSize = clamp((3. + 3.*vF)*(220./-mv.z), 1., 14.);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader: `uniform float uNight; varying float vF;
      void main(){
        float d = length(gl_PointCoord - .5)*2.;
        float a = smoothstep(1., 0., d); a *= a;
        gl_FragColor = vec4(vec3(1., .9, .35)*2., a*uNight*(.35 + .65*vF));
      }`,
  }));
  flies.frustumCulled = false; scene.add(flies);
  function rebuild() {
    const w = getSpec().water.level, h = getHeight();
    for (let i = 0; i < FN; i++) {
      let x = 0, z = 0, y = 0;
      for (let k = 0; k < 12; k++) { x = (Math.random() - 0.5) * 260; z = (Math.random() - 0.5) * 260; y = h(x, z); if (y > w + 1.5) break; }
      fpos.set([x, Math.max(y, w) + 0.8 + Math.random() * 3, z], i * 3);
    }
    fg.attributes.position.needsUpdate = true;
  }

  /* ---------- aurora ---------- */
  const au = { uTime: { value: 0 }, uInt: { value: 0 } };
  const aurora = new B.Mesh(
    new B.CylinderGeometry(1800, 1800, 600, 96, 1, true, Math.PI - 1.2, 2.4),
    new B.ShaderMaterial({
      uniforms: au, transparent: true, depthWrite: false, side: B.DoubleSide, blending: B.AdditiveBlending, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float uTime, uInt; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h(i), h(i+vec2(1.,0.)), f.x), mix(h(i+vec2(0.,1.)), h(i+vec2(1.,1.)), f.x), f.y); }
        void main(){
          float x = vUv.x*6.;
          float w = n(vec2(x*1.5 + uTime*.05, uTime*.1));
          float curtain = smoothstep(.0, .22, vUv.y)*pow(1. - vUv.y, 1.5);
          float rays = pow(n(vec2(x*8. + w*3., uTime*.2)), 2.)*2.2;
          vec3 col = mix(vec3(.1, 1., .5), vec3(.6, .2, 1.), smoothstep(.3, .95, vUv.y + w*.3));
          float a = curtain*rays*uInt;
          gl_FragColor = vec4(col*a*2., a);
        }`,
    })
  );
  aurora.frustumCulled = false; aurora.visible = false; scene.add(aurora);

  /* ---------- ambient sound (procedural) ---------- */
  let ac = null, master = null; const A = { on: false };
  function startAudio() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const chain = (type, f, q) => {
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(master); s.start(); return g;
    };
    A.wind = chain('bandpass', 450, 0.5); A.waves = chain('lowpass', 380, 0.7); A.rain = chain('highpass', 1500, 0.7);
    const o = ac.createOscillator(); o.frequency.value = 4300;
    A.cg = ac.createGain(); A.cg.gain.value = 0;
    const lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 13;
    A.lg = ac.createGain(); A.lg.gain.value = 0; lfo.connect(A.lg); A.lg.connect(A.cg.gain);
    o.connect(A.cg); A.cg.connect(master); o.start(); lfo.start();
  }
  $('snd').onclick = () => {
    startAudio(); if (ac.state === 'suspended') ac.resume();
    A.on = !A.on; $('snd').classList.toggle('on', A.on);
    master.gain.setTargetAtTime(A.on ? 1 : 0, ac.currentTime, 0.2);
  };

  /* ---------- first-person walk mode ---------- */
  const pl = new PointerLockControls(camera, renderer.domElement);
  const keys = {}; let walking = false, saved = null;
  addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyF' && !/TEXTAREA|INPUT/.test(document.activeElement.tagName)) toggleWalk(); });
  addEventListener('keyup', e => { keys[e.code] = false; });
  $('walk').onclick = () => toggleWalk();
  function toggleWalk() { if (walking) exitWalk(); else enterWalk(); }
  function enterWalk() {
    saved = { p: camera.position.clone(), t: controls.target.clone() };
    const w = getSpec().water.level, h = getHeight(); let sx = 0, sz = 0;
    for (let r = 0; r < 200; r += 4) {
      let ok = false;
      for (let a = 0; a < 12 && !ok; a++) { const x = Math.cos(a * 0.52) * r, z = Math.sin(a * 0.52) * r; if (h(x, z) > w + 2.2) { sx = x; sz = z; ok = true; } }
      if (ok) break;
    }
    camera.position.set(sx, h(sx, sz) + 1.8, sz); camera.rotation.set(0, 0.8, 0);
    controls.enabled = false; controls.autoRotate = false; walking = true;
    document.body.classList.add('hide'); gui.domElement.style.display = 'none';
    pl.lock();
  }
  function exitWalk() {
    walking = false; document.body.classList.remove('hide'); gui.domElement.style.display = '';
    controls.enabled = true; camera.position.copy(saved.p); controls.target.copy(saved.t); camera.lookAt(controls.target);
    try { pl.unlock(); } catch (e) {}
  }
  pl.addEventListener('unlock', () => { if (walking) exitWalk(); });

  /* ---------- video recording ---------- */
  let rec = null, chunks = [];
  $('rec').onclick = () => {
    if (rec) { rec.stop(); return; }
    if (!window.MediaRecorder) { alert('Recording is not supported in this browser.'); return; }
    const stream = renderer.domElement.captureStream(60);
    const mime = ['video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12000000 }); chunks = [];
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })); a.download = 'scene.webm'; a.click();
      rec = null; $('rec').classList.remove('on'); $('rec').innerHTML = '&#9210; Record';
    };
    rec.start(); $('rec').classList.add('on'); $('rec').textContent = 'Stop';
  };

  /* ---------- voice prompt ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $('mic');
  if (mic) {
    if (!SR) mic.style.display = 'none';
    else mic.onclick = () => {
      const r = new SR(); r.lang = 'en-US'; r.interimResults = false;
      r.onresult = e => { $('prompt').value = e.results[0][0].transcript; $('gen').click(); };
      r.onerror = () => {}; r.onend = () => mic.classList.remove('on');
      mic.classList.add('on'); r.start();
    };
  }

  /* ---------- per-frame update ---------- */
  function update(dt, t) {
    const night = clamp(1 - getDay() * 1.4, 0, 1), storm = getStorm(), s = getSpec();
    fu.uTime.value = t; fu.uNight.value = night * cfg.fireflies * (1 - storm * 0.8);
    au.uTime.value = t; au.uInt.value = night * (1 - storm) * cfg.aurora;
    aurora.visible = au.uInt.value > 0.01; aurora.position.set(camera.position.x, 300, camera.position.z);
    if (A.on && ac) {
      const v = cfg.volume, tc = ac.currentTime, wind = (s.sky.wind / 3) * 0.5 + storm * 0.6;
      A.wind.gain.setTargetAtTime((0.02 + 0.14 * wind) * (0.8 + 0.2 * Math.sin(t * 0.3)) * v, tc, 0.3);
      A.waves.gain.setTargetAtTime((0.05 + 0.06 * (0.5 + 0.5 * Math.sin(t * 0.22))) * (1 - storm * 0.3) * v, tc, 0.3);
      A.rain.gain.setTargetAtTime(storm * s.sky.rain * 0.14 * v, tc, 0.3);
      const cr = night * (1 - storm) * 0.012 * v;
      A.cg.gain.setTargetAtTime(cr, tc, 0.5); A.lg.gain.setTargetAtTime(cr * 0.5, tc, 0.5);
    }
    if (walking) {
      const w = s.water.level, h = getHeight(), ox = camera.position.x, oz = camera.position.z;
      const wade = h(ox, oz) < w + 0.4, sp = (keys.ShiftLeft ? 15 : 7) * (wade ? 0.55 : 1) * dt;
      const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      if (f) pl.moveForward(f * sp); if (r) pl.moveRight(r * sp);
      const LIM = globalThis.__SF_INF ? 1e9 : 250; camera.position.x = clamp(camera.position.x, -LIM, LIM); camera.position.z = clamp(camera.position.z, -LIM, LIM);
      if (h(camera.position.x, camera.position.z) < w - 1.2) { camera.position.x = ox; camera.position.z = oz; }
      const gh = Math.max(h(camera.position.x, camera.position.z), w);
      camera.position.y += (gh + 1.8 - camera.position.y) * Math.min(dt * 10, 1);
      controls.target.set(camera.position.x, 8, camera.position.z);
    }
  }
  return { update, rebuild, get walking() { return walking; } };
}
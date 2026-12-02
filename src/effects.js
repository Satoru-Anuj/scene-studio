import * as THREE from 'three';

export function initEffects({ scene, camera, controls, terrain, heightAt, gui, S, sun, getStorm }) {
  const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
  const cfg = { cover: 0.45, wind: 1, rain: 1, lanterns: 1, thunder: true, volume: 0.8 };
  let flash = 0;

  /* ---------- cloud shader ---------- */
  const cu = {
    uCover: { value: 0.45 }, uFlash: { value: 0 }, uStorm: { value: 0 },
    uWind: { value: new THREE.Vector2(0, 0) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color(1, 1, 1) }, uAmbient: { value: new THREE.Color(0x88a0c0) },
  };
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: cu, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
      uniform float uCover,uFlash,uStorm; uniform vec2 uWind; uniform vec3 uSunDir,uSunColor,uAmbient; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return s; }
      void main(){
        vec2 p = vW.xz*.0011 + uWind;
        float d0 = fbm(p), d1 = fbm(p + uSunDir.xz*.05);
        float t0 = mix(.78,.30,uCover);
        float dens = smoothstep(t0,t0+.2,d0);
        float lit = clamp((d0-d1)*4.+.55,0.,1.);
        vec3 shade = mix(uAmbient*.9, vec3(.14,.16,.2), uStorm*.8);
        vec3 col = mix(shade, uSunColor, lit*(1.-uStorm*.7));
        col += vec3(.55,.65,1.)*uFlash*(.4+d0)*2.;
        float fade = 1.-smoothstep(1400.,3200.,length(vW.xz-cameraPosition.xz));
        gl_FragColor = vec4(col, dens*fade*.96);
      }`,
  }));
  clouds.position.y = 380;
  scene.add(clouds);

  /* ---------- rain (animated entirely on the GPU) ---------- */
  const RN = 7000, rp = new Float32Array(RN * 6), re = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) {
    const x = Math.random() * 60, y = Math.random() * 60, z = Math.random() * 60;
    rp.set([x, y, z, x, y, z], i * 6); re[i * 2 + 1] = 1;
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rg.setAttribute('aEnd', new THREE.BufferAttribute(re, 1));
  const ru = { uTime: { value: 0 }, uRain: { value: 0 }, uWind: { value: 1 } };
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
    uniforms: ru, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      attribute float aEnd; uniform float uTime,uWind; varying float vA;
      void main(){
        vec3 s = position;
        float y = mod(s.y - uTime*48., 60.);
        vec2 xz = mod(s.xz - cameraPosition.xz, 60.) - 30.;
        vec3 p = vec3(cameraPosition.x+xz.x, cameraPosition.y-30.+y, cameraPosition.z+xz.y);
        p += aEnd*vec3(uWind*.5, 1.6, 0.);
        vA = 1. - clamp(length(p-cameraPosition)/30., 0., 1.);
        gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: 'varying float vA; uniform float uRain; void main(){ gl_FragColor = vec4(.75,.85,1., vA*uRain*.35); }',
  }));
  rain.frustumCulled = false; rain.visible = false;
  scene.add(rain);

  /* ---------- lightning bolts + thunder ---------- */
  const boltLight = new THREE.PointLight(0xaec8ff, 0, 0, 2);   // one permanent light (no shader recompiles)
  scene.add(boltLight);
  const bolts = [];
  let ac = null;
  addEventListener('pointerdown', () => {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (ac && ac.state === 'suspended') ac.resume();
  }, { passive: true });

  function thunder(delay, vol) {
    if (!ac || !cfg.thunder) return;
    const len = Math.floor(ac.sampleRate * 4), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len; last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03;
      d[i] = last * 6 * Math.exp(-t * 2.6) * (0.6 + 0.4 * Math.sin(t * 38 + Math.sin(t * 9) * 3));
    }
    const src = ac.createBufferSource(); src.buffer = buf;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, ac.currentTime + delay);
    lp.frequency.exponentialRampToValueAtTime(70, ac.currentTime + delay + 3.5);
    const g = ac.createGain(); g.gain.value = vol * cfg.volume * 1.5;
    src.connect(lp); lp.connect(g); g.connect(ac.destination); src.start(ac.currentTime + delay);
  }

  function strike() {
    let x = 0, z = 0, gy = 0;
    for (let k = 0; k < 10; k++) { x = (Math.random() - 0.5) * 340; z = (Math.random() - 0.5) * 340; gy = heightAt(x, z); if (gy > 1) break; }
    gy = Math.max(gy, 0);
    const pts = [];
    const seg = (a, b, amp, depth) => {
      const N = Math.max(6, Math.round(a.distanceTo(b) / 14)); let prev = a.clone();
      for (let i = 1; i <= N; i++) {
        const p = a.clone().lerp(b, i / N);
        if (i < N) p.add(new THREE.Vector3((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp * 0.3, (Math.random() - 0.5) * amp));
        pts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        if (depth < 2 && i < N && Math.random() < 0.14)
          seg(p, p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 110, -40 - Math.random() * 110, (Math.random() - 0.5) * 110)), amp * 0.6, depth + 1);
        prev = p;
      }
    };
    seg(new THREE.Vector3(x + (Math.random() - 0.5) * 90, 370, z + (Math.random() - 0.5) * 90), new THREE.Vector3(x, gy, z), 16, 0);
    const all = [];
    [[0, 0], [0.45, 0], [0, 0.45]].forEach(([ox, oz]) => { for (let i = 0; i < pts.length; i += 3) all.push(pts[i] + ox, pts[i + 1], pts[i + 2] + oz); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(all, 3));
    const m = new THREE.LineBasicMaterial({ color: new THREE.Color(4, 4.5, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const line = new THREE.LineSegments(g, m); line.frustumCulled = false; scene.add(line);
    bolts.push({ line, age: 0 });
    boltLight.position.set(x, gy + 35, z);
    flash = 1;
    const dist = camera.position.distanceTo(new THREE.Vector3(x, gy, z));
    thunder(clamp(dist / 340, 0.25, 5), clamp(1 - dist / 700, 0.25, 1));
  }

  /* ---------- night lanterns (real point lights + emissive glow) ---------- */
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a1a0a, emissive: 0xffa040, emissiveIntensity: 0 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 1 });
  const lanterns = [];
  for (let k = 0, tries = 0; k < 8 && tries < 400; tries++) {
    const a = Math.random() * 6.283, r = 40 + Math.random() * 110, x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z);
    if (h < 2.2 || h > 6 || Math.abs(heightAt(x + 1, z) - h) > 0.8 || Math.abs(heightAt(x, z + 1) - h) > 0.8) continue;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 6), poleMat); pole.position.set(x, h + 1.6, z);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), lampMat); lamp.position.set(x, h + 3.4, z);
    const light = new THREE.PointLight(0xffb060, 0, 30, 2); light.position.copy(lamp.position);
    scene.add(pole, lamp, light); lanterns.push(light); k++;
  }

  /* ---------- GUI ---------- */
  const f = gui.addFolder('Clouds, rain & lights');
  f.add(cfg, 'cover', 0, 1, 0.01).name('Cloud cover');
  f.add(cfg, 'wind', 0, 3, 0.01).name('Wind');
  f.add(cfg, 'rain', 0, 1, 0.01).name('Rain amount (storm)');
  f.add(cfg, 'lanterns', 0, 2, 0.01).name('Lantern glow');
  f.add(cfg, 'thunder').name('Thunder sound');
  f.add(cfg, 'volume', 0, 1, 0.01).name('Thunder volume');
  f.add({ strike }, 'strike').name('Strike lightning now');

  return {
    strike,
    update(dt, t) {
      const storm = getStorm();
      const dir = sun.position.clone().sub(controls.target).normalize();
      const day = clamp(dir.y * 3 + 0.2, 0, 1);
      // bolts: flicker, fade, clean up
      let glow = 0;
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i]; b.age += dt;
        const a = b.age < 0.07 ? 1 : b.age < 0.12 ? 0.08 : b.age < 0.32 ? 1 : 1 - (b.age - 0.32) / 0.25;
        if (a <= 0) { scene.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose(); bolts.splice(i, 1); continue; }
        b.line.material.opacity = a; glow = Math.max(glow, a);
      }
      boltLight.intensity = 1e5 * glow;
      flash = Math.max(0, flash - dt * 2.5);
      // clouds
      cu.uCover.value = Math.min(1, cfg.cover + storm * 0.6); cu.uStorm.value = storm;
      cu.uFlash.value = Math.max(flash * 0.5, glow);
      cu.uWind.value.x += 0.006 * cfg.wind * dt; cu.uWind.value.y += 0.002 * cfg.wind * dt;
      cu.uSunDir.value.copy(dir); cu.uSunColor.value.copy(sun.color).multiplyScalar(day * 2.4);
      cu.uAmbient.value.copy(scene.fog.color);
      // rain + wet ground
      ru.uTime.value = t; ru.uRain.value = storm * cfg.rain; ru.uWind.value = cfg.wind * 1.5;
      rain.visible = ru.uRain.value > 0.02;
      terrain.material.roughness = lerp(0.95, 0.45, ru.uRain.value);
      // lanterns
      const night = clamp(1 - day * 1.4, 0, 1);
      lampMat.emissiveIntensity = night * cfg.lanterns * 5;
      lanterns.forEach((l, i) => { l.intensity = night * cfg.lanterns * 260 * (0.9 + 0.1 * Math.sin(t * 11 + i * 3) * Math.sin(t * 7.3 + i)); });
    },
  };
}
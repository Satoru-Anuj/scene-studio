/* Chunk streaming: near / middle / far rings around the viewer, built in a worker, unloaded behind you. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeInfHeight, makeRealHeight } from './terrain.js';

const B = THREE, CS = 64;
const QS = {
  Ultra: { near: 3.4, mid: 6.2, far: 10.5, sn: 40, sm: 10, sf: 5, tf: 1 },
  High: { near: 2.6, mid: 5.5, far: 9.5, sn: 32, sm: 8, sf: 4, tf: 1 },
  Medium: { near: 2.1, mid: 4.6, far: 7.6, sn: 24, sm: 6, sf: 3, tf: 0.7 },
  Low: { near: 1.6, mid: 3.6, far: 6, sn: 16, sm: 4, sf: 3, tf: 0.4 },
};
const TREEP = {
  pine: [[() => new B.CylinderGeometry(0.22, 0.34, 2.2, 6), 1.1, 0], [() => new B.ConeGeometry(1.9, 4.2, 8), 4.1, 1], [() => new B.ConeGeometry(1.4, 3.6, 8), 6.4, 1]],
  spruce: [[() => new B.BoxGeometry(1, 8, 1), 4, 0], [() => new B.BoxGeometry(5, 1, 5), 3, 1], [() => new B.BoxGeometry(3, 1, 3), 4, 1], [() => new B.BoxGeometry(5, 1, 5), 5, 1],
    [() => new B.BoxGeometry(3, 1, 3), 6, 1], [() => new B.BoxGeometry(3, 1, 3), 7, 1], [() => new B.BoxGeometry(1, 2, 1), 8.5, 1]],
  round: [[() => new B.CylinderGeometry(0.25, 0.4, 3, 6), 1.5, 0], [() => new B.IcosahedronGeometry(2.3, 1), 4.4, 1], [() => new B.IcosahedronGeometry(1.5, 1).translate(0.9, 1.2, 0.3), 5.2, 1]],
  palm: [[() => new B.CylinderGeometry(0.14, 0.28, 5, 6).translate(0.4, 0, 0), 2.5, 0], [() => new B.SphereGeometry(2, 10, 6).scale(1, 0.3, 1).translate(0.8, 0, 0), 5.2, 1]],
  cactus: [[() => new B.CylinderGeometry(0.4, 0.45, 3.2, 8), 1.6, 1], [() => new B.CylinderGeometry(0.22, 0.22, 1.3, 6).translate(0.6, 0, 0), 2.4, 1]],
};
function makeTreeGeo(type, color) {
  const parts = TREEP[type]; if (!parts) return null;
  const leaf = new B.Color(color), trunk = new B.Color(0x5a3a22);
  const gs = parts.map(([f, oy, k]) => {
    let g = f().translate(0, oy, 0); if (g.index) g = g.toNonIndexed();
    const c = k ? leaf : trunk, n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new B.BufferAttribute(arr, 3)); return g;
  });
  return mergeGeometries(gs);
}

export function createStream({ scene, camera, controls, material, hmap, waterU, getQuality, isWalking }) {
  const group = new B.Group(); group.visible = false; scene.add(group);
  const chunks = new Map(), results = [], queue = [], topoCache = {}, keys = {};
  let worker = null, gen = 0, spec = null, hfn = null, on = false, treeGeo = null, treeMat = null, curGrid = null;
  let inflight = 0, hCen = [1e9, 1e9], hPending = false, lastKey = '', tick = 0;
  const fw = new B.Vector3(), dir = new B.Vector3(), right = new B.Vector3(), mv = new B.Vector3();
  const m4 = new B.Matrix4(), qt = new B.Quaternion(), P = new B.Vector3(), Sc = new B.Vector3(), up = new B.Vector3(0, 1, 0), cc = new B.Color();

  addEventListener('keydown', e => { if (!/TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName)) keys[e.code] = true; });
  addEventListener('keyup', e => { keys[e.code] = false; });

  function topo(seg) {
    if (topoCache[seg]) return topoCache[seg];
    const n = seg + 1, idx = [], bl = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
    for (let i = 0; i < seg; i++) bl.push(i);
    for (let j = 0; j < seg; j++) bl.push(j * n + seg);
    for (let i = seg; i > 0; i--) bl.push(seg * n + i);
    for (let j = seg; j > 0; j--) bl.push(j * n);
    const L = bl.length, V = n * n;
    for (let k = 0; k < L; k++) { const p = bl[k], q = bl[(k + 1) % L], sp = V + k, sq = V + (k + 1) % L; idx.push(p, q, sq, p, sq, sp, p, sq, q, p, sp, sq); }
    return (topoCache[seg] = { idx: new Uint16Array(idx), bl, L, n });
  }
  function makeGeo(seg, d) {
    const t = topo(seg), V = t.n * t.n, tot = V + t.L, Pp = new Float32Array(tot * 3), N = new Float32Array(tot * 3), C = new Float32Array(tot * 3);
    Pp.set(d.pos); N.set(d.nrm); C.set(d.col);
    const drop = seg <= 5 ? 24 : seg <= 10 ? 12 : 4;
    for (let k = 0; k < t.L; k++) { const s = t.bl[k], o = (V + k) * 3;
      Pp[o] = Pp[s * 3]; Pp[o + 1] = Pp[s * 3 + 1] - drop; Pp[o + 2] = Pp[s * 3 + 2];
      N[o] = N[s * 3]; N[o + 1] = N[s * 3 + 1]; N[o + 2] = N[s * 3 + 2]; C[o] = C[s * 3]; C[o + 1] = C[s * 3 + 1]; C[o + 2] = C[s * 3 + 2]; }
    const g = new B.BufferGeometry();
    g.setAttribute('position', new B.BufferAttribute(Pp, 3)); g.setAttribute('normal', new B.BufferAttribute(N, 3)); g.setAttribute('color', new B.BufferAttribute(C, 3));
    g.setIndex(new B.BufferAttribute(t.idx, 1)); g.computeBoundingSphere(); return g;
  }

  function drop(k) {
    const ch = chunks.get(k); if (!ch) return;
    if (ch.mesh) { group.remove(ch.mesh); ch.mesh.geometry.dispose(); }
    if (ch.trees) { group.remove(ch.trees); ch.trees.dispose(); }
    chunks.delete(k);
  }
  const clearAll = () => { [...chunks.keys()].forEach(drop); queue.length = 0; results.length = 0; };

  function apply(m) {
    const ch = chunks.get(m.key); if (!ch) return;
    const mesh = new B.Mesh(makeGeo(m.seg, m), material); mesh.castShadow = m.lod === 0; mesh.receiveShadow = m.lod <= 1; group.add(mesh);
    if (ch.mesh) { group.remove(ch.mesh); ch.mesh.geometry.dispose(); } ch.mesh = mesh;
    if (ch.trees) { group.remove(ch.trees); ch.trees.dispose(); ch.trees = null; }
    if (m.trees && m.trees.length && treeGeo) {
      const cnt = m.trees.length / 6, im = new B.InstancedMesh(treeGeo, treeMat, cnt), t = m.trees;
      for (let i = 0; i < cnt; i++) {
        const o = i * 6; qt.setFromAxisAngle(up, t[o + 4]); Sc.setScalar(t[o + 3]); m4.compose(P.set(t[o], t[o + 1] - 0.2, t[o + 2]), qt, Sc);
        im.setMatrixAt(i, m4); im.setColorAt(i, cc.setScalar(t[o + 5]));
      }
      im.castShadow = im.receiveShadow = true; group.add(im); ch.trees = im;
    }
    ch.lod = m.lod; if (ch.pending === m.lod) { ch.pending = null; ch.sent = false; }
  }

  function pick(d, q, prev) {
    const h = 0.5;
    if (prev === 0 && d <= q.near + h) return 0;
    if (prev === 1 && d > q.near - h && d <= q.mid + h) return 1;
    if (prev === 2 && d > q.mid - h) return 2;
    return d <= q.near ? 0 : d <= q.mid ? 1 : 2;
  }
  function plan(q, ox, oz, ccx, ccz) {
    camera.getWorldDirection(fw); fw.y = 0; if (fw.lengthSq() > 1e-4) fw.normalize();
    chunks.forEach((ch, k) => { if (Math.hypot((ch.cx + 0.5) * CS - ox, (ch.cz + 0.5) * CS - oz) / CS > q.far + 1.5) drop(k); });
    const R = Math.ceil(q.far) + 1, need = [];
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const cx = ccx + dx, cz = ccz + dz, k = cx + ',' + cz, ex = (cx + 0.5) * CS - ox, ez = (cz + 0.5) * CS - oz, d = Math.hypot(ex, ez) / CS;
      if (d > q.far) continue;
      let ch = chunks.get(k); const prev = ch ? (ch.pending != null ? ch.pending : ch.lod) : -1, lod = pick(d, q, prev);
      if (ch && ((ch.pending == null && ch.lod === lod) || (ch.pending === lod && ch.sent))) continue;
      const seg = lod === 0 ? q.sn : lod === 1 ? q.sm : q.sf, pr = d - 1.6 * Math.max(0, (fw.x * ex + fw.z * ez) / (d * CS + 1e-3));
      if (!ch) { ch = { cx, cz, lod: -1, pending: lod, sent: false, mesh: null, trees: null }; chunks.set(k, ch); } else { ch.pending = lod; ch.sent = false; }
      need.push({ key: k, lod, seg, pr });
    }
    need.sort((a, b) => a.pr - b.pr); queue.length = 0; queue.push(...need);
  }

  function fly(dt) {
    if (isWalking()) return;
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), u = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
    if (!f && !r && !u) return;
    camera.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize(); right.set(-dir.z, 0, dir.x);
    const sp = (keys.ShiftLeft || keys.ShiftRight ? 260 : 90) * dt * (spec.place ? 3 : 1);
    mv.set(0, 0, 0).addScaledVector(dir, f * sp).addScaledVector(right, r * sp); mv.y = u * sp * 0.6;
    camera.position.add(mv); controls.target.add(mv);
    const g = Math.max(hfn(camera.position.x, camera.position.z), spec.water.level) + 4;
    if (camera.position.y < g) { const dy = g - camera.position.y; camera.position.y += dy; controls.target.y += dy; }
  }

  function spawn() {
    if (curGrid) { const ch = hfn(0, 0), dist = Math.min(1900, Math.max(320, 320 + ch * 1.6)), ty = Math.max(ch * 0.8, 6); controls.target.set(0, ty, 0); camera.position.set(dist * 0.55, ty + dist * 0.38, dist * 0.85); return; }
    const w = spec.water.level; let sx = 0, sz = 0, found = false;
    for (let r = 0; r < 1400 && !found; r += 30) for (let a = 0; a < 14 && !found; a++) {
      const x = Math.cos(a * 0.449) * r, z = Math.sin(a * 0.449) * r, h = hfn(x, z);
      if (h > w + 4 && h < w + 26 && Math.abs(hfn(x + 8, z) - h) < 4 && Math.abs(hfn(x, z + 8) - h) < 4) { sx = x; sz = z; found = true; }
    }
    const gy = Math.max(hfn(sx, sz), w); controls.target.set(sx, gy + 8, sz); camera.position.set(sx + 110, gy + 55, sz + 140);
  }

  function setSpec(sp, grid) {
    spec = sp; curGrid = grid || null; hfn = curGrid ? makeRealHeight(curGrid, sp) : makeInfHeight(sp); gen++; clearAll(); inflight = 0; hCen = [1e9, 1e9]; hPending = false; lastKey = '';
    if (treeGeo) { treeGeo.dispose(); treeGeo = null; }
    treeGeo = sp.veg.type === 'none' || sp.veg.density <= 0 ? null : makeTreeGeo(sp.veg.type, sp.veg.color);
    if (!treeMat) treeMat = new B.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    if (worker) worker.postMessage({ type: 'init', spec: sp, grid: curGrid });
    spawn();
  }
  function enable(sp, grid) {
    if (!worker) {
      worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = e => {
        const m = e.data; if (m.gen !== gen) return;
        if (m.type === 'hmap') { hmap.image.data.set(m.data); hmap.needsUpdate = true; waterU.uCen.value.set(m.cx, m.cz); hCen = [m.cx, m.cz]; hPending = false; return; }
        inflight = Math.max(0, inflight - 1); results.push(m);
      };
    }
    on = true; group.visible = true; setSpec(sp, grid);
  }
  function disable() { on = false; group.visible = false; clearAll(); if (worker) { worker.terminate(); worker = null; } }
  function rebuildAll() { if (!on) return; gen++; clearAll(); inflight = 0; lastKey = ''; hCen = [1e9, 1e9]; hPending = false; }

  function update(dt) {
    if (!on || !worker || !hfn) return;
    const q0 = QS[getQuality()] || QS.High, walking = isWalking(), q = spec.place ? { ...q0, mid: q0.mid * 1.25, far: q0.far * 1.45 } : q0;
    fly(dt);
    const ox = walking ? camera.position.x : controls.target.x, oz = walking ? camera.position.z : controls.target.z;
    const ccx = Math.floor(ox / CS), ccz = Math.floor(oz / CS), key = ccx + ',' + ccz + ',' + getQuality();
    if (key !== lastKey || ++tick % 20 === 0) { lastKey = key; plan(q, ox, oz, ccx, ccz); }
    while (inflight < 3 && queue.length) {
      const r = queue.shift(), ch = chunks.get(r.key); if (!ch || ch.pending !== r.lod) continue;
      ch.sent = true; inflight++;
      worker.postMessage({ type: 'chunk', gen, key: r.key, cx: ch.cx, cz: ch.cz, seg: r.seg, lod: r.lod, trees: r.lod === 0, tf: q.tf });
    }
    for (let n = 0; n < 2 && results.length; n++) apply(results.shift());
    const dx = ox - hCen[0], dz = oz - hCen[1];
    if (!hPending && dx * dx + dz * dz > 128 * 128) { hPending = true; worker.postMessage({ type: 'hmap', gen, cx: Math.round(ox / 32) * 32, cz: Math.round(oz / 32) * 32, half: 512, res: 256 }); }
  }
  return { enable, disable, setSpec, rebuildAll, update, height: (x, z) => (hfn ? hfn(x, z) : 0), get active() { return on; } };
}
// World: terrain (shared height function), runway 18/36, lights, PAPI, buildings, trees, clouds, sky.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RWY, WIND } from './flight.js';

// ---------- terrain height (also used by physics) ----------
function hash(x, y) { let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) + hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v;
}
function fbm(x, y) { let a = 0.5, s = 0, f = 1; for (let i = 0; i < 5; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function heightAt(x, z) {
  const d = Math.hypot(x, z);
  let mask = smooth(2600, 7000, d);
  if (z > 0) mask *= smooth(900, 3600, Math.abs(x)) * 0.85 + 0.15 * smooth(9000, 14000, z); // keep the final-approach corridor open
  const base = (fbm(x / 6000 + 11, z / 6000 + 3) - 0.35) * 900;
  const ridge = (fbm(x / 1800 + 40, z / 1800) - 0.4) * 200;
  return Math.max(-12, (base + ridge) * mask) * (mask > 0.001 ? 1 : 0);
}

export function isPaved(x, z) {
  const ax = Math.abs(x);
  if (ax < 24 && z < RWY.thrZ + 30 && z > RWY.endZ - 30) return true;                           // runway (+ overrun)
  if (Math.abs(x - 70) < 11 && z < 960 && z > -960) return true;                                   // parallel taxiway
  if (x > 22 && x < 70 && (Math.abs(z - 930) < 11 || Math.abs(z + 930) < 11 || Math.abs(z - 40) < 11)) return true; // connectors
  if (x > 100 && x < 260 && z > -120 && z < 260) return true;                                      // apron
  return false;
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}

export function buildWorld(scene) {
  const world = { updaters: [] };

  // ---- sky & light ----
  const sky = new Sky(); sky.scale.setScalar(40000); scene.add(sky);
  const sun = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(62), THREE.MathUtils.degToRad(215));
  const u = sky.material.uniforms;
  u.turbidity.value = 4; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(sun);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x8a8a70, 1.6); scene.add(hemi); scene.add(new THREE.AmbientLight(0xffffff, 0.9));
  const dir = new THREE.DirectionalLight(0xfff2dd, 2.4); dir.position.copy(sun).multiplyScalar(1000); scene.add(dir);
  scene.fog = new THREE.Fog(0xbcd2e6, 6000, 32000);
  world.sunDir = sun;

  // ---- terrain ----
  const SIZE = 48000, SEG = 240;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), uv = geo.attributes.uv;
  const cA = new THREE.Color(0x5d8a3c), cB = new THREE.Color(0x8aa04a), cC = new THREE.Color(0x4d7330), cD = new THREE.Color(0x7a6a4a), cE = new THREE.Color(0xd8dde2), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z); pos.setY(i, h);
    const field = Math.floor(vnoise(x / 700 + 5, z / 700) * 5) / 5;           // patchwork fields
    tmp.copy(cA).lerp(cB, field).lerp(cC, vnoise(x / 150, z / 150) * 0.4);
    tmp.lerp(cD, smooth(180, 420, h)); tmp.lerp(cE, smooth(520, 700, h));
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    uv.setXY(i, x / 40, z / 40);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const grassTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b9b9b9'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 150 + Math.random() * 105; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 3); }
  }, true);
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: grassTex }));
  scene.add(terrain);

  // ---- asphalt ----
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a4a4d'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { const v = 55 + Math.random() * 45; g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }, true);
  const pave = (w, l, x, z, rep = 20) => {
    const t = asphalt.clone(); t.needsUpdate = true; t.repeat.set(w / rep, l / rep);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshLambertMaterial({ map: t, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.01, z); scene.add(m); return m;
  };
  pave(48, RWY.len + 80, 0, 0);                 // runway
  pave(22, 1920, 70, 0);                        // taxiway
  for (const z of [930, -930, 40]) pave(48, 22, 46, z);
  pave(160, 380, 180, 70, 30);                  // apron

  // ---- markings ----
  const white = new THREE.MeshBasicMaterial({ color: 0xe9e9e4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const yellow = new THREE.MeshBasicMaterial({ color: 0xe0b400, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const unit = new THREE.PlaneGeometry(1, 1); unit.rotateX(-Math.PI / 2);
  const mk = [];
  const add = (mat, x, z, w, l) => mk.push({ mat, x, z, w, l });
  // threshold bars for both ends (placed inside the pavement)
  for (let z = RWY.thrZ - 150; z > RWY.endZ + 150; z -= 50) add(white, 0, z, 0.9, 30);
  add(white, -22.4, 0, 0.5, RWY.len - 20); add(white, 22.4, 0, 0.5, RWY.len - 20);
  for (const end of [1, -1]) {
    const z0 = end * (RWY.thrZ - 12);
    for (let i = 0; i < 12; i++) { const x = (i - 5.5) * 3.4; if (Math.abs(x) < 1.2) continue; add(white, x, z0, 1.5, 30); }
    for (const dz of [450, 600, 750]) for (const sx of [-1, 1]) add(white, sx * 9, end * (RWY.thrZ - dz), 1.8, 22); // touchdown zone bars
    for (const sx of [-1, 1]) add(white, sx * 7.5, end * (RWY.thrZ - 300 + 0), 3, 45); // aiming point
  }
  add(yellow, 70, 0, 0.35, 1900);        // taxi centreline
  for (let i = 0; i < 24; i++) add(yellow, 70, -900 + i * 80, 0.6, 3);
  const inst = (mat, list) => { const im = new THREE.InstancedMesh(unit, mat, list.length); const m4 = new THREE.Matrix4();
    list.forEach((o, i) => { m4.makeScale(o.w, 1, o.l).setPosition(o.x, 0.03, o.z); im.setMatrixAt(i, m4); }); scene.add(im); };
  inst(white, mk.filter((o) => o.mat === white)); inst(yellow, mk.filter((o) => o.mat === yellow));
  // runway numbers (36 at +z end reads when approaching toward -z; 18 at the far end)
  const numTex = (txt) => canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#e9e9e4'; g.font = 'bold 200px Arial Narrow, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 8); });
  for (const [txt, z, rot] of [['36', RWY.thrZ - 60, 0], ['18', RWY.endZ + 60, Math.PI]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: numTex(txt), transparent: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }));
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(0, 0.04, z); scene.add(m);
  }

  // ---- lights ----
  const lg = new THREE.SphereGeometry(0.35, 6, 4);
  const lightsMesh = (list, color, size = 1) => { const im = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color, fog: false }), list.length); const m4 = new THREE.Matrix4();
    list.forEach((p, i) => { m4.makeScale(size, size, size).setPosition(p[0], p[1], p[2]); im.setMatrixAt(i, m4); }); scene.add(im); return im; };
  const edge = [], app = [], thrG = [], thrR = [], taxi = [];
  for (let z = RWY.thrZ; z >= RWY.endZ; z -= 60) { edge.push([-23.5, 0.3, z], [23.5, 0.3, z]); }
  for (let i = 0; i < 10; i++) { const x = (i - 4.5) * 4.6; thrG.push([x, 0.3, RWY.thrZ + 1]); thrR.push([x, 0.3, RWY.endZ - 1]); }
  for (let d = 30; d <= 900; d += 30) { app.push([0, 3 + d * 0.0015, RWY.thrZ + d]); if (d % 150 === 0) for (const dx of [-12, -8, -4, 4, 8, 12]) app.push([dx, 3 + d * 0.0015, RWY.thrZ + d]); }
  for (let z = -900; z <= 900; z += 45) { taxi.push([59.5, 0.3, z], [80.5, 0.3, z]); }
  lightsMesh(edge, 0xfff3d0, 1.1); lightsMesh(thrG, 0x30ff60, 1.4); lightsMesh(thrR, 0xff2020, 1.4); lightsMesh(app, 0xffffff, 1.8); lightsMesh(taxi, 0x3070ff, 0.9);

  // ---- PAPI (4 units, left of the runway at the touchdown zone) ----
  const papi = [];
  const papiAng = [2.5, 2.83, 3.17, 3.5];
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 2.6), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    m.position.set(-32 - i * 9, 1.2, RWY.tdzZ); scene.add(m); papi.push(m);
  }
  world.updaters.push((flight) => {
    for (let i = 0; i < 4; i++) {
      const dx = flight.pos.x - papi[i].position.x, dz = flight.pos.z - papi[i].position.z, hh = flight.pos.y - 1.2;
      const ang = Math.atan2(hh, Math.hypot(dx, dz)) * 180 / Math.PI;
      papi[i].material.color.set(ang > papiAng[i] ? 0xffffff : 0xff2010);
    }
  });

  // ---- localizer / glideslope antennas (visual only) ----
  const mast = (x, z, h) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.5), new THREE.MeshLambertMaterial({ color: 0xbbbbbb })); m.position.set(x, h / 2, z); scene.add(m); };
  mast(0, RWY.locZ, 6); mast(40, RWY.tdzZ, 12);

  // ---- buildings ----
  const box = (w, h, d, x, z, color, y = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, y + h / 2, z); scene.add(m); return m; };
  for (let i = 0; i < 4; i++) { box(30, 9, 24, 150 + (i % 2) * 60, 40 + Math.floor(i / 2) * 50, 0xb9bcc0); const r = box(31, 1, 25, 150 + (i % 2) * 60, 40 + Math.floor(i / 2) * 50, 0x7b3b2e, 9); }
  box(24, 10, 24, 230, 190, 0xd6d2c4); box(8, 22, 8, 230, 190, 0xd9d6cc, 10);
  const cab = box(12, 5, 12, 230, 190, 0x9ec6e8, 32);
  // windsock
  box(0.3, 8, 0.3, -35, RWY.thrZ - 150, 0xdddddd);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0xff6a1a, side: THREE.DoubleSide }));
  sock.geometry.rotateZ(Math.PI / 2); sock.geometry.translate(2, 0, 0);
  const sockG = new THREE.Group(); sockG.position.set(-35, 8, RWY.thrZ - 150); sockG.add(sock); scene.add(sockG);
  sockG.rotation.y = Math.atan2(-WIND.z, WIND.x);

  // ---- trees (instanced) ----
  const trees = []; let tries = 0;
  while (trees.length < 1400 && tries++ < 20000) {
    const a = Math.random() * Math.PI * 2, r = 400 + Math.random() * 9000, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (isPaved(x, z) || Math.abs(x) < 120 && Math.abs(z) < 1150) continue;
    if (vnoise(x / 500, z / 500) < 0.5) continue;
    const h = heightAt(x, z); if (h > 450) continue; trees.push([x, h, z, 6 + Math.random() * 9]);
  }
  const tc = new THREE.ConeGeometry(2.6, 1, 7); tc.translate(0, 0.5, 0);
  const im = new THREE.InstancedMesh(tc, new THREE.MeshLambertMaterial({ color: 0x2f5a2a }), trees.length); const m4 = new THREE.Matrix4();
  trees.forEach((t, i) => { m4.makeScale(1 + t[3] * 0.05, t[3], 1 + t[3] * 0.05).setPosition(t[0], t[1] + 1.2, t[2]); im.setMatrixAt(i, m4); }); scene.add(im);

  // ---- clouds ----
  const cloudTex = canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
  for (let k = 0; k < 28; k++) {
    const cx = (Math.random() - 0.5) * 24000, cz = (Math.random() - 0.5) * 24000, cy = 1100 + Math.random() * 700;
    if (Math.hypot(cx, cz) < 1500) continue;
    for (let j = 0; j < 9; j++) { const s = new THREE.Sprite(cloudMat); const sc = 500 + Math.random() * 700; s.scale.set(sc, sc * 0.55, 1); s.position.set(cx + (Math.random() - 0.5) * 1200, cy + (Math.random() - 0.5) * 120, cz + (Math.random() - 0.5) * 1200); scene.add(s); }
  }

  world.update = (flight) => world.updaters.forEach((f) => f(flight));
  return world;
}

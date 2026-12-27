// Procedural single-engine light aircraft (Cessna-172 class): exterior + cockpit + animated controls + hands.
// Aircraft-local axes: x right, y up, z back (nose = -z). Origin = centre of gravity.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const EYE = new THREE.Vector3(-0.35, 0.42, -0.1);
export const STICK = { pivot: new THREE.Vector3(-0.35, -0.62, -0.45), len: 0.56, maxAng: 0.30, range: 0.14 };
export const THROTTLE = { x: 0.02, y: -0.36, zIdle: -0.40, zFull: -0.58 };
export const FLAPS = { pivot: new THREE.Vector3(0.17, -0.42, -0.2), len: 0.26, angUp: 0.45, angStep: 0.30 };
export const PANEL_Z = -0.78;

export function stickGrip(roll, pitch, out = new THREE.Vector3()) {
  return out.set(0, STICK.len, 0).applyEuler(new THREE.Euler(pitch * STICK.maxAng, 0, -roll * STICK.maxAng, 'ZXY')).add(STICK.pivot);
}
export function throttleGrip(t, out = new THREE.Vector3()) { return out.set(THROTTLE.x, THROTTLE.y, THREE.MathUtils.lerp(THROTTLE.zIdle, THROTTLE.zFull, t)); }
export function flapsGrip(notch, out = new THREE.Vector3()) {
  const th = FLAPS.angUp - FLAPS.angStep * notch;
  return out.set(0, FLAPS.len * Math.cos(th), FLAPS.len * Math.sin(th)).add(FLAPS.pivot);
}

const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, mat, x = 0, y = 0, z = 0, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent?.add(m); return m; };
const cyl = (r1, r2, h, mat, parent, seg = 14) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); parent?.add(m); return m; };

function taperedWing(span, chord, thick, tip) { // half-wing, root at x=0, tip at x=span, trailing edge at +z
  const g = new THREE.BoxGeometry(span, thick, chord); g.translate(span / 2, 0, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const f = p.getX(i) / span; const k = 1 - (1 - tip) * f; p.setZ(i, p.getZ(i) * k + (1 - k) * chord * 0.25); }
  g.computeVertexNormals(); return g;
}

export function buildAircraft() {
  const root = new THREE.Group();
  const ext = new THREE.Group(), cockpit = new THREE.Group(), rig = new THREE.Group();
  root.add(ext, cockpit, rig);
  const white = M(0xf2f2ee), red = M(0xb3202a), navy = M(0x1c3358), dark = M(0x222428), grey = M(0x6c7077), glass = M(0x9fc4e0, { transparent: true, opacity: 0.4 });
  const parts = {};

  // ================= EXTERIOR =================
  { const m = new THREE.Mesh(new RoundedBoxGeometry(1.3, 1.25, 2.3, 4, 0.14), white); m.position.set(0, 0.05, 0.2); ext.add(m); }                                    // cabin
  { const m = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.95, 1.5, 4, 0.2), white); m.position.set(0, -0.25, -1.55); ext.add(m); }                                // cowl
  const tail = cyl(0.2, 0.6, 3.4, white, ext); tail.rotation.x = Math.PI / 2; tail.position.set(0, 0.1, 3.05);
  for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.12), M(0xb3202a)); w.rotation.y = sd * Math.PI / 2; w.position.set(sd * 0.652, -0.3, 0.2); ext.add(w); }
  const winMat = new THREE.MeshLambertMaterial({ color: 0x1b2a3a });                // window decals: single-sided so they vanish from inside
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), winMat); w.rotation.y = s * Math.PI / 2; w.position.set(s * 0.662, 0.35, 0.0); ext.add(w); }
  { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), winMat); w.rotation.y = Math.PI; w.position.set(0, 0.35, -0.802); ext.add(w); }
  const strut = (a, b) => { const d = b.clone().sub(a), m = cyl(0.03, 0.03, d.length(), grey, ext); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  // wings
  const wingMat = white;
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(taperedWing(5.4, 1.6, 0.14, 0.7), wingMat); w.position.set(s * 0.1, 0.82, -0.1); if (s < 0) w.scale.x = -1; ext.add(w);
    const tipc = box(0.06, 0.12, 0.6, s > 0 ? M(0x20d040) : M(0xe02020), s * 5.5, 0.82, -0.05, ext);
    // flap + aileron pivot at trailing edge
    const fl = new THREE.Group(); fl.position.set(s * 1.6, 0.8, 0.62); box(1.5, 0.05, 0.38, white, 0, 0, 0.19, fl); ext.add(fl); parts['flap' + (s > 0 ? 'R' : 'L')] = fl;
    const ai = new THREE.Group(); ai.position.set(s * 3.9, 0.8, 0.5); box(2.0, 0.05, 0.3, white, 0, 0, 0.15, ai); ext.add(ai); parts['ail' + (s > 0 ? 'R' : 'L')] = ai;
    strut(new THREE.Vector3(s * 0.66, -0.35, 0.0), new THREE.Vector3(s * 2.4, 0.78, -0.1));
  }
  // tail surfaces
  const fin = box(0.08, 1.15, 1.2, white, 0, 0.9, 4.0, ext); fin.rotation.x = -0.25;
  const rud = new THREE.Group(); rud.position.set(0, 0.95, 4.65); box(0.05, 1.0, 0.45, red, 0, 0, 0.22, rud); ext.add(rud); parts.rudder = rud;
  box(3.4, 0.07, 0.9, white, 0, 0.2, 4.15, ext);
  const elev = new THREE.Group(); elev.position.set(0, 0.2, 4.6); box(3.3, 0.05, 0.42, white, 0, 0, 0.21, elev); ext.add(elev); parts.elevator = elev;
  // landing gear + wheels
  const wheelGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 16); wheelGeo.rotateZ(Math.PI / 2);
  const mkWheel = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(new THREE.Mesh(wheelGeo, dark)); ext.add(g); return g; };
  parts.wheelN = mkWheel(0, -0.95, -1.0); parts.wheelL = mkWheel(-1.15, -0.95, 0.25); parts.wheelR = mkWheel(1.15, -0.95, 0.25);
  const nstrut = box(0.07, 0.8, 0.07, grey, 0, -0.62, -1.0, ext);
  for (const s of [-1, 1]) { const l = box(0.06, 0.07, 1.0, grey, s * 0.9, -0.62, 0.25, ext); l.rotation.z = s * 0.35; l.position.x = s * 0.95; l.position.y = -0.55; }
  // propeller
  const prop = new THREE.Group(); prop.position.set(0, -0.18, -2.35); ext.add(prop); parts.prop = prop;
  const spin = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.35, 14), M(0xd0d0d0)); spin.rotation.x = -Math.PI / 2; spin.position.z = -0.1; prop.add(spin);
  const blades = new THREE.Group(); prop.add(blades); parts.blades = blades;
  box(0.1, 1.9, 0.025, dark, 0, 0, 0, blades);
  const blur = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.MeshBasicMaterial({ color: 0x555555, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  prop.add(blur); parts.blur = blur;
  // lights
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); strobe.position.set(0, 1.55, 4.3); ext.add(strobe); parts.strobe = strobe;
  const landing = new THREE.SpotLight(0xfff4dd, 0, 700, 0.22, 0.6, 1.0); landing.position.set(0, -0.3, -2); landing.target.position.set(0, -4, -80); ext.add(landing, landing.target); parts.landing = landing;
  // simple exterior-only pilot (visible in chase view)
  parts.extPilot = box(0.35, 0.6, 0.3, M(0x39414f), EYE.x, 0.1, 0.1, ext);

  // ================= COCKPIT =================
  const trim = M(0x4a4e56), trimL = M(0x5d626b), seatM = M(0x3a3836), liner = M(0x8a8f98), carpet = M(0x2e3238), chrome = new THREE.MeshLambertMaterial({ color: 0xb8bcc4 }), black = M(0x111214), redM = M(0xe02020);
  const rbox = (w, h, d, r, mat, x, y, z, parent = cockpit) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const placard = (text, w, h, x, y, z, ry = 0, rx = 0, fs = 44) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * h / w); const g = cv.getContext('2d');
    g.fillStyle = '#16181c'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#e8e8e8'; g.font = `bold ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cv.width / 2, cv.height / 2);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); cockpit.add(m); return m; };

  // floor, walls, roof
  box(1.34, 0.04, 2.5, carpet, 0, -0.745, 0.0, cockpit);
  for (const s of [-1, 1]) {
    rbox(0.05, 0.76, 1.8, 0.02, liner, s * 0.675, -0.37, 0.2);                         // door panel
    rbox(0.07, 0.07, 1.8, 0.03, trimL, s * 0.67, 0.0, 0.2);                           // window sill
    rbox(0.06, 0.12, 1.8, 0.03, liner, s * 0.675, 0.74, 0.2);                         // upper rail
    rbox(0.09, 0.2, 0.5, 0.04, trim, s * 0.64, -0.12, 0.45);                          // armrest
    const ap = rbox(0.06, 0.82, 0.07, 0.025, liner, s * 0.655, 0.37, -0.72); ap.rotation.x = 0.28;   // raked A-pillar
    rbox(0.06, 0.8, 0.12, 0.03, liner, s * 0.675, 0.38, 1.08);                        // B-pillar
    const hd = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.09, 4, 8), chrome); hd.rotation.x = Math.PI / 2; hd.position.set(s * 0.64, -0.2, 0.0); cockpit.add(hd);   // door handle
  }
  rbox(1.38, 0.05, 1.9, 0.02, liner, 0, 0.785, 0.3);                                   // headliner
  rbox(1.38, 0.8, 0.05, 0.02, liner, 0, 0.0, 1.2);                                     // rear bulkhead
  rbox(1.36, 0.05, 0.06, 0.02, liner, 0, 0.745, -0.78);                                // windshield top bar
  // seats (pilot + co-pilot): cushion, back, headrest, seat-belt strap
  for (const x of [-0.38, 0.47]) {
    rbox(0.4, 0.1, 0.46, 0.04, seatM, x, -0.55, 0.45); rbox(0.4, 0.58, 0.1, 0.045, seatM, x, -0.24, 0.72).rotation.x = -0.1; rbox(0.2, 0.14, 0.08, 0.04, seatM, x, 0.12, 0.76);
    rbox(0.06, 0.4, 0.015, 0.006, M(0x1a1a1a), x + 0.12, -0.2, 0.668).rotation.z = -0.4;
  }
  // instrument panel: slab, lower fascia, glareshield, compass
  rbox(1.38, 0.69, 0.06, 0.02, trimL, 0, 0.045, -0.82);
  rbox(1.38, 0.45, 0.23, 0.03, trim, 0, -0.525, -0.735);
  rbox(1.34, 0.03, 0.07, 0.014, black, 0, 0.403, -0.835);
  { const c = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0x222222)); c.position.set(-0.35, 0.41, -0.8); cockpit.add(c); const b = cyl(0.04, 0.04, 0.012, chrome, cockpit, 18); b.position.set(-0.35, 0.405, -0.8); }
  rbox(0.07, 0.7, 0.02, 0.01, black, -0.62, 0.045, -0.783).visible = false;
  // centre pedestal (clear of the dash so nothing intersects)
  rbox(0.4, 0.33, 0.92, 0.05, trim, 0.06, -0.585, -0.16);
  box(0.4, 0.006, 0.92, black, 0.06, -0.419, -0.16, cockpit).visible = false;
  // --- stick ---
  const stick = new THREE.Group(); stick.position.copy(STICK.pivot); stick.rotation.order = 'ZXY'; cockpit.add(stick);
  cyl(0.014, 0.014, STICK.len, black, stick).position.y = STICK.len / 2;
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.09, 6, 12), black); grip.position.y = STICK.len + 0.015; stick.add(grip);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), redM); hat.position.set(0, STICK.len + 0.075, -0.015); stick.add(hat);
  const trig = rbox(0.012, 0.03, 0.012, 0.004, chrome, 0, STICK.len + 0.0, -0.028, stick);
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.075, 0.11, 18), M(0x1a1c1f)); boot.position.set(STICK.pivot.x, -0.67, STICK.pivot.z); cockpit.add(boot);
  const boot2 = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.015, 18), M(0x1a1c1f)); boot2.position.set(STICK.pivot.x, -0.722, STICK.pivot.z); cockpit.add(boot2);
  parts.stick = stick;
  // --- throttle: push-pull knob coming out of the lower fascia ---
  const FASCIA_Z = -0.62;
  const thr = new THREE.Group(); cockpit.add(thr); parts.throttle = thr;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 10), chrome); shaft.rotation.x = Math.PI / 2; thr.add(shaft); parts.thrShaft = shaft;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), black); knob.scale.set(1, 1, 0.8); thr.add(knob);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 8, 24), redM); ring.position.z = 0.0; thr.add(ring);
  { const bz = cyl(0.026, 0.026, 0.012, chrome, cockpit, 16); bz.rotation.x = Math.PI / 2; bz.position.set(THROTTLE.x, THROTTLE.y, FASCIA_Z + 0.004); }
  placard('THROTTLE', 0.1, 0.028, THROTTLE.x, THROTTLE.y + 0.07, FASCIA_Z + 0.002, 0, 0, 40);
  // --- flap lever on the pedestal with its slot + angle scale ---
  const fl = new THREE.Group(); fl.position.copy(FLAPS.pivot); cockpit.add(fl); parts.flapLever = fl;
  const lev = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, FLAPS.len, 10), redM); lev.position.y = FLAPS.len / 2; fl.add(lev);
  const handle = rbox(0.045, 0.05, 0.05, 0.02, redM, 0, FLAPS.len + 0.02, 0, fl);
  const slotLen = 2 * FLAPS.len * Math.sin(FLAPS.angUp) + 0.05;
  rbox(0.05, 0.012, slotLen + 0.04, 0.005, black, FLAPS.pivot.x, FLAPS.pivot.y - 0.004, FLAPS.pivot.z, cockpit);           // slotted gate
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.025, 14), chrome); hub.position.set(FLAPS.pivot.x, FLAPS.pivot.y + 0.002, FLAPS.pivot.z); cockpit.add(hub);
  // angle scale lying on the pedestal, left of the slot, graduations aligned with the lever tip at each notch
  const plateCv = document.createElement('canvas'); plateCv.width = 160; plateCv.height = 512; const plateTex = new THREE.CanvasTexture(plateCv); plateTex.colorSpace = THREE.SRGBColorSpace;
  const PLATE_LEN = 0.34, tipZ = (n) => FLAPS.len * Math.sin(FLAPS.angUp - FLAPS.angStep * n);
  parts.drawPlate = (sel) => {
    const g = plateCv.getContext('2d'); g.fillStyle = '#14171b'; g.fillRect(0, 0, 160, 512); g.strokeStyle = '#555'; g.lineWidth = 4; g.strokeRect(2, 2, 156, 508);
    g.fillStyle = '#ddd'; g.font = 'bold 28px system-ui, sans-serif'; g.textAlign = 'center'; g.save(); g.translate(26, 256); g.rotate(-Math.PI / 2); g.fillText('FLAPS', 0, 0); g.restore();
    ['UP', '10°', '20°', '30°'].forEach((t, n) => { const v = 256 + tipZ(n) / PLATE_LEN * 512; const on = n === sel;
      g.fillStyle = on ? '#ffd23a' : '#cfd3da'; g.fillRect(74, v - 2, 40, on ? 6 : 3); g.font = `bold ${on ? 38 : 32}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 130, v); });
    plateTex.needsUpdate = true; };
  parts.drawPlate(0); parts.plateSel = 0;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.1, PLATE_LEN), new THREE.MeshBasicMaterial({ map: plateTex })); plate.rotation.x = -Math.PI / 2;
  plate.position.set(FLAPS.pivot.x - 0.085, FLAPS.pivot.y + 0.001, FLAPS.pivot.z); cockpit.add(plate);
  // --- trim wheel on the pedestal's pilot-side face ---
  const tw = new THREE.Group(); tw.position.set(-0.14, -0.5, 0.0); cockpit.add(tw); parts.trimWheel = tw;
  { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 24), black); w.rotation.z = Math.PI / 2; tw.add(w);
    for (let i = 0; i < 8; i++) { const nub = box(0.034, 0.012, 0.012, chrome, 0, 0, 0, tw); nub.position.set(0, Math.cos(i * Math.PI / 4) * 0.055, Math.sin(i * Math.PI / 4) * 0.055); nub.rotation.x = i * Math.PI / 4; } box(0.034, 0.008, 0.045, redM, 0, 0.0, 0.0, tw); }
  placard('TRIM', 0.07, 0.025, -0.1405, -0.425, 0.0, -Math.PI / 2, 0, 40);
  // --- rudder pedals ---
  parts.pedals = [];
  for (const x of [-0.5, -0.22]) { const p = new THREE.Group(); p.position.set(x, -0.69, -0.52); cockpit.add(p); const pl = rbox(0.1, 0.13, 0.02, 0.01, chrome, 0, 0.0, 0, p); pl.rotation.x = -0.5; const arm = cyl(0.01, 0.01, 0.2, grey, p); arm.rotation.x = 1.0; arm.position.set(0, -0.05, 0.08); parts.pedals.push(p); }
  // --- small switch row + placards under the buttons ---
  for (let i = 0; i < 8; i++) { const sw = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.012, 3, 6), chrome); sw.position.set(-0.52 + i * 0.155, -0.01, -0.775); sw.rotation.x = 0.3; cockpit.add(sw); }
  rbox(1.3, 0.085, 0.012, 0.005, black, 0, 0.055, -0.787);       // recessed button strip
  // panel group for instruments (filled by instruments.js)
  const panel = new THREE.Group(); panel.position.z = PANEL_Z; cockpit.add(panel);

  // ================= HANDS =================
  const skin = M(0x1b1c1f), cuff = M(0x3a3d44);
  function makeHand(left) {
    const h = new THREE.Group(); const inner = new THREE.Group(); h.add(inner);
    const palm = rbox(0.085, 0.034, 0.09, 0.014, skin, 0, 0, 0, inner); const wrist = rbox(0.06, 0.04, 0.05, 0.015, cuff, 0, 0, 0.07, inner);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group(); f.position.set(-0.03 + i * 0.02, 0, -0.045);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 3, 8), skin); a.rotation.x = Math.PI / 2; a.position.z = -0.02; f.add(a);
      const f2 = new THREE.Group(); f2.position.z = -0.04; f.add(f2);
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.024, 3, 8), skin); b.rotation.x = Math.PI / 2; b.position.z = -0.017; f2.add(b);
      inner.add(f); fingers.push([f, f2]);
    }
    const th = new THREE.Group(); th.position.set(0.045, 0, -0.01);
    const tb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.035, 3, 8), skin); tb.rotation.x = Math.PI / 2; tb.position.z = -0.025; th.add(tb); inner.add(th);
    inner.scale.x = left ? -1 : 1; h.userData = { fingers, th, inner };
    h.userData.curl = (c, thumbC = c) => { for (const [a, b] of fingers) { a.rotation.x = -c * 1.2; b.rotation.x = -c * 1.1; } th.rotation.y = -thumbC * 0.7 * (left ? -1 : 1); th.rotation.x = -thumbC * 0.3; };
    h.userData.curl(0.15);
    cockpit.add(h); return h;
  }
  const hands = { left: makeHand(true), right: makeHand(false) };

  // ================= ANIMATION =================
  function animate(flight, ctl, view, t, dt) {
    const c = flight.ctl;
    stick.rotation.set(ctl.stickPitch * STICK.maxAng, 0, -ctl.stickRoll * STICK.maxAng);
    throttleGrip(c.thr, thr.position);
    { const L = thr.position.z - FASCIA_Z; shaft.scale.y = Math.max(0.001, L); shaft.position.z = -L / 2; }
    fl.rotation.x = FLAPS.angUp - FLAPS.angStep * ctl.flapLever;
    if (parts.plateSel !== c.flaps) { parts.plateSel = c.flaps; parts.drawPlate(c.flaps); }
    tw.rotation.x = c.trim * 3;
    parts.pedals[1].position.z = -0.52 - c.rud * 0.04; parts.pedals[0].position.z = -0.52 + c.rud * 0.04;
    parts.elevator.rotation.x = -ctl.stickPitch * 0.4 - c.trim * 0.12;
    parts.ailR.rotation.x = ctl.stickRoll * 0.4; parts.ailL.rotation.x = -ctl.stickRoll * 0.4;
    const fa = THREE.MathUtils.degToRad(flight.flapDeg); parts.flapL.rotation.x = parts.flapR.rotation.x = fa;
    parts.rudder.rotation.y = -c.rud * 0.4;
    const rpm = flight.rpm; parts.blades.rotation.z += rpm * 0.10472 * dt * (rpm > 900 ? 0.04 : 1);
    parts.blur.material.opacity = THREE.MathUtils.clamp((rpm - 1100) / 1500, 0, 0.07);
    parts.blades.visible = rpm < 1500;
    parts.strobe.visible = (t % 1.4) < 0.1;
    parts.landing.intensity = ctl.lights ? 600 : 0;
    parts.extPilot.visible = view === 'chase';
  }
  return { root, ext, cockpit, rig, parts, panel, hands, animate };
}

// Procedural single-engine light aircraft (Cessna-172 class): exterior + cockpit + animated controls + hands.
// Aircraft-local axes: x right, y up, z back (nose = -z). Origin = centre of gravity.
import * as THREE from 'three';

export const EYE = new THREE.Vector3(-0.35, 0.42, -0.1);
export const STICK = { pivot: new THREE.Vector3(-0.35, -0.62, -0.45), len: 0.56, maxAng: 0.30, range: 0.14 };
export const THROTTLE = { x: 0.02, y: -0.22, zIdle: -0.44, zFull: -0.62 };
export const FLAPS = { pivot: new THREE.Vector3(0.17, -0.5, -0.35), len: 0.30, angUp: 0.45, angStep: 0.30 };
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
  box(1.3, 1.25, 2.3, white, 0, 0.05, 0.2, ext);                                    // cabin
  box(1.05, 0.95, 1.5, white, 0, -0.25, -1.55, ext);                                // cowl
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
  const trim = M(0x4a4e56), trimL = M(0x5d626b), seat = M(0x3c3a38), liner = M(0x8a8f98);
  box(1.4, 0.05, 2.5, trim, 0, -0.75, 0.0, cockpit);                      // floor
  for (const s of [-1, 1]) {
    box(0.05, 0.78, 1.8, liner, s * 0.68, -0.36, 0.2, cockpit);           // lower door panel
    box(0.05, 0.1, 1.8, liner, s * 0.68, 0.74, 0.2, cockpit);             // upper rail
    box(0.05, 0.75, 0.07, liner, s * 0.68, 0.38, -0.7, cockpit).rotation.x = 0.0; // A-pillar
    box(0.05, 0.75, 0.1, liner, s * 0.68, 0.38, 1.05, cockpit);           // B-pillar
  }
  box(1.4, 0.05, 1.9, liner, 0, 0.78, 0.3, cockpit);                      // roof liner
  box(1.4, 0.83, 0.05, liner, 0, 0.0, 1.2, cockpit);                      // rear bulkhead
  box(1.4, 0.04, 0.05, liner, 0, 0.74, -0.74, cockpit);                   // windshield top
  for (const x of [-0.35, 0.4]) { box(0.5, 0.1, 0.5, seat, x, -0.52, 0.45, cockpit); box(0.5, 0.65, 0.1, seat, x, -0.15, 0.78, cockpit); } // seats
  // instrument panel + glareshield + console
  const pan = box(1.38, 0.72, 0.06, trimL, 0, 0.02, -0.82, cockpit);
  box(1.38, 0.03, 0.12, trim, 0, 0.385, -0.85, cockpit);
  box(1.38, 0.5, 0.5, trim, 0, -0.5, -0.57, cockpit);                      // lower dash
  box(0.55, 0.45, 0.9, trim, 0.1, -0.55, -0.1, cockpit);                   // centre console
  

  // stick
  const stick = new THREE.Group(); stick.position.copy(STICK.pivot); stick.rotation.order = 'ZXY'; cockpit.add(stick);
  cyl(0.013, 0.013, STICK.len, dark, stick).position.y = STICK.len / 2;
  const grip = box(0.04, 0.13, 0.05, dark, 0, STICK.len + 0.0, 0, stick); const top = box(0.02, 0.02, 0.02, red, 0, STICK.len + 0.07, 0.0, stick);
  const boot = cyl(0.015, 0.07, 0.1, dark, cockpit); boot.position.copy(STICK.pivot).add(new THREE.Vector3(0, 0.02, 0));
  parts.stick = stick;
  // throttle knob + shaft
  const thr = new THREE.Group(); cockpit.add(thr); parts.throttle = thr;
  const shaft = cyl(0.008, 0.008, 0.5, grey, thr); shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.25;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), dark); thr.add(knob);
  const knobTip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), red); knobTip.position.z = -0.03; thr.add(knobTip);
  // mixture (decorative, full rich)
  const mix = new THREE.Group(); mix.position.set(0.1, -0.22, -0.56); cockpit.add(mix);
  const ms = cyl(0.007, 0.007, 0.3, grey, mix); ms.rotation.x = Math.PI / 2; ms.position.z = -0.1; const mk = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), M(0xc0392b)); mk.position.z = -0.01; mix.add(mk);
  // flap lever + gate plate
  const fl = new THREE.Group(); fl.position.copy(FLAPS.pivot); cockpit.add(fl); parts.flapLever = fl;
  cyl(0.01, 0.01, FLAPS.len, grey, fl).position.y = FLAPS.len / 2;
  box(0.05, 0.05, 0.05, dark, 0, FLAPS.len, 0, fl);
  const plate = box(0.012, 0.3, 0.3, trim, FLAPS.pivot.x + 0.04, FLAPS.pivot.y + 0.16, FLAPS.pivot.z, cockpit);
  const plateTex = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 128, height: 128 }));
  { const g = plateTex.image.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
    for (let i = 0; i < 4; i++) g.fillText(['UP', '10', '20', '30'][i], 64, 28 + i * 25 + 0); plateTex.needsUpdate = true; }
  const plateFace = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: plateTex })); plateFace.rotation.y = Math.PI / 2; plateFace.position.set(FLAPS.pivot.x + 0.0465, FLAPS.pivot.y + 0.16, FLAPS.pivot.z); cockpit.add(plateFace);
  plateFace.scale.set(0.6, 0.6, 1); plateFace.position.z -= 0.0; plateFace.position.y = FLAPS.pivot.y + 0.17;
  // trim wheel (decorative, rotates)
  const tw = new THREE.Group(); tw.position.set(0.3, -0.38, -0.3); cockpit.add(tw); parts.trimWheel = tw;
  const twm = cyl(0.06, 0.06, 0.03, dark, tw); twm.rotation.z = Math.PI / 2; box(0.034, 0.012, 0.08, red, 0, 0.05, 0, tw);
  // panel group for instruments (filled by instruments.js)
  const panel = new THREE.Group(); panel.position.z = PANEL_Z; cockpit.add(panel);

  // ================= HANDS =================
  const skin = M(0x1c1d20);
  function makeHand(left) {
    const h = new THREE.Group(); const inner = new THREE.Group(); h.add(inner);
    box(0.085, 0.03, 0.095, skin, 0, 0, 0, inner);                                      // palm
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group(); f.position.set(-0.03 + i * 0.02, 0, -0.045);
      const a = box(0.017, 0.02, 0.04, skin, 0, 0, -0.02, f);
      const f2 = new THREE.Group(); f2.position.z = -0.04; f.add(f2); box(0.016, 0.018, 0.035, skin, 0, 0, -0.017, f2);
      inner.add(f); fingers.push([f, f2]);
    }
    const th = new THREE.Group(); th.position.set(0.045, 0, -0.01); box(0.02, 0.02, 0.05, skin, 0, 0, -0.025, th); inner.add(th);
    inner.scale.x = left ? -1 : 1; h.userData = { fingers, th, inner };
    h.userData.curl = (c, thumbC = c) => { for (const [a, b] of fingers) { a.rotation.x = -c * 1.2; b.rotation.x = -c * 1.1; } th.rotation.y = -thumbC * 0.7 * (left ? -1 : 1); th.rotation.x = -thumbC * 0.3; };
    h.userData.curl(0.15);
    cockpit.add(h); return h;
  }
  const hands = { left: makeHand(true), right: makeHand(false) };

  // ================= ANIMATION =================
  const _e = new THREE.Euler();
  function animate(flight, ctl, view, t, dt) {
    const c = flight.ctl;
    stick.rotation.set(ctl.stickPitch * STICK.maxAng, 0, -ctl.stickRoll * STICK.maxAng);
    throttleGrip(c.thr, thr.position);
    fl.rotation.x = FLAPS.angUp - FLAPS.angStep * ctl.flapLever;
    tw.rotation.x = c.trim * 3;
    parts.elevator.rotation.x = -ctl.stickPitch * 0.4 - c.trim * 0.12 * 1.0;
    parts.ailR.rotation.x = ctl.stickRoll * 0.4; parts.ailL.rotation.x = -ctl.stickRoll * 0.4;
    const fa = THREE.MathUtils.degToRad(flight.flapDeg); parts.flapL.rotation.x = parts.flapR.rotation.x = fa;
    parts.rudder.rotation.y = -c.rud * 0.4;
    const rpm = flight.rpm; parts.blades.rotation.z += rpm * 0.10472 * dt * (rpm > 900 ? 0.04 : 1); // slow-mo above ~900 rpm to avoid strobing look
    parts.blur.material.opacity = THREE.MathUtils.clamp((rpm - 1100) / 1500, 0, 0.07);
    parts.blades.visible = rpm < 1500;
    parts.strobe.visible = (t % 1.4) < 0.1;
    parts.landing.intensity = ctl.lights ? 600 : 0;
    // wheel compression visual
    parts.extPilot.visible = view === 'chase';
  }
  return { root, ext, cockpit, rig, parts, panel, hands, animate };
}

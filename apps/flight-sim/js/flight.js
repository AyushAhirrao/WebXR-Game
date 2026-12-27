// Flight dynamics: a 6-DoF rigid body with a Cessna-172-class aerodynamic model,
// a spring/damper landing gear with tyre friction, a simple piston engine and ILS maths.
// World frame = three.js (x east, y up, z south). Aircraft body frame = x right, y up, z back (nose is -z).
import * as THREE from 'three';

export const KT = 1.943844, FT = 3.28084, G = 9.80665;
export const FIELD_ELEV = 150;                 // metres above sea level at y = 0
export const FLAP_DEG = [0, 10, 20, 30];
export const WIND = new THREE.Vector3(0.8, 0, 3.0); // m/s, blowing toward +z => light headwind on runway 36

// Runway 36 geometry (threshold at +z, flying toward -z)
export const RWY = { len: 2000, width: 45, thrZ: 1000, endZ: -1000, tdzZ: 700, locZ: -1060, gsAngle: 3 };

const A = {
  m: 1100, S: 16.2, b: 10.9, c: 1.49,
  Ipitch: 1825, Iyaw: 2667, Iroll: 1285,
  CL0: 0.31, CLa: 4.6, CD0: 0.032, K: 0.054,
  Cm0: 0.02, Cma: -0.89, Cmq: -12.4, Cmde: -1.28,
  Clb: -0.11, Clp: -0.47, Clr: 0.096, Clda: 0.178,
  Cnb: 0.07, Cnr: -0.099, Cndr: 0.0657, Cnda: -0.053,
  CYb: -0.31, Pmax: 119000, etaProp: 0.8,
};

// Landing gear contact points in body coordinates (wheel bottoms).
const GEAR = [
  { name: 'nose',  p: new THREE.Vector3(0, -1.25, -1.0),   k: 70000, d: 3800, steer: true,  brake: false },
  { name: 'mainL', p: new THREE.Vector3(-1.15, -1.25, 0.25), k: 95000, d: 5800, steer: false, brake: 'L' },
  { name: 'tail', p: new THREE.Vector3(0, -0.05, 4.4), k: 45000, d: 4500, steer: false, brake: false, skid: true },
  { name: 'mainR', p: new THREE.Vector3(1.15, -1.25, 0.25),  k: 95000, d: 5800, steer: false, brake: 'R' },
];
// Points that must not touch the ground
const HARD = [
  new THREE.Vector3(0, -0.1, -2.0),
  new THREE.Vector3(-5.4, 0.75, 0.0), new THREE.Vector3(5.4, 0.75, 0.0), new THREE.Vector3(0, -0.95, 0.3),
];

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const T = { qi: new THREE.Quaternion(), vAir: new THREE.Vector3(), vb: new THREE.Vector3(), F: new THREE.Vector3(),
  tq: new THREE.Vector3(), tmp: new THREE.Vector3(), r: new THREE.Vector3(), pw: new THREE.Vector3(), vc: new THREE.Vector3(),
  f: new THREE.Vector3(), l: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), right: new THREE.Vector3(), fwd: new THREE.Vector3(),
  lift: new THREE.Vector3(), vh: new THREE.Vector3(), ww: new THREE.Vector3(), dq: new THREE.Quaternion(), ax: new THREE.Vector3(),
  Iw: new THREE.Vector3(), gy: new THREE.Vector3(), tb: new THREE.Vector3(), fg: new THREE.Vector3() };

export class Flight {
  constructor(heightAt, isPaved) {
    this.heightAt = heightAt; this.isPaved = isPaved;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.q = new THREE.Quaternion(); this.om = new THREE.Vector3();
    this.ctl = { ail: 0, elev: 0, rud: 0, thr: 0, flaps: 0, trim: 0, brakeL: 0, brakeR: 0, park: true };
    this.tel = {}; this.events = [];
    this.reset('runway');
  }

  pushEvent(e) { this.events.push(e); }

  reset(mode) {
    const c = this.ctl;
    this.crashed = false; this.crashReason = ''; this.t = 0; this.fuel = 150; // litres (usable ~ 4h)
    this.om.set(0, 0, 0); this.q.identity(); this.onGround = true; this.touchdownTimer = 0; this.shake = 0;
    this.flapDeg = 0; this.rpm = 0; this.running = false; this.starting = 0; this.lastN = 1;
    c.ail = c.elev = c.rud = 0; c.brakeL = c.brakeR = 0;
    if (mode === 'final') {
      const spd = 34, gam = THREE.MathUtils.degToRad(-RWY.gsAngle);
      const d = 6000, z = RWY.tdzZ + d, h = d * Math.tan(THREE.MathUtils.degToRad(RWY.gsAngle)) + 8;
      this.pos.set(3, h, z);
      this.vel.set(0, Math.sin(gam) * spd, -Math.cos(gam) * spd).add(WIND);
      this.q.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(1.5), 0, 0));
      c.thr = 0.32; c.flaps = 1; this.flapDeg = 10; c.park = false; this.running = true; this.rpm = 1900;
      this.autoTrim(spd);
    } else {
      this.pos.set(0, 1.215, RWY.thrZ - 25);
      this.vel.set(0, 0, 0); c.thr = 0; c.flaps = 0; c.park = true; c.trim = 0.05;
      this.running = true; this.rpm = 720;
    }
    this.update();
  }

  autoTrim(V) {
    const rho = 1.225 * Math.pow(1 - 2.25577e-5 * (this.pos.y + FIELD_ELEV), 4.25588);
    const qb = 0.5 * rho * V * V, f = this.flapDeg;
    const CL = this.mass() * G / (qb * A.S), alpha = (CL - A.CL0 - 0.0183 * f) / A.CLa;
    const need = -(A.Cm0 + A.Cma * alpha + this.cmFlap(f)) / A.Cmde; // elevator deflection (rad, +TE down)
    this.ctl.trim = clamp(-need / 0.12, -1, 1);
  }
  cmFlap(f) { return -0.0012 * f; }
  mass() { return A.m + this.fuel * 0.72 - 108; }

  start() { if (!this.running && this.fuel > 0 && !this.crashed) this.starting = 2.2; }

  step(dt) {
    if (this.crashed) return;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n && !this.crashed; i++) this.sub(h);
    this.update();
  }

  sub(h) {
    const c = this.ctl, q = this.q, om = this.om, m = this.mass();
    this.t += h;
    // flap actuator (5 deg/s)
    const ft = FLAP_DEG[c.flaps]; this.flapDeg += clamp(ft - this.flapDeg, -5 * h, 5 * h);
    const f = this.flapDeg;
    // atmosphere
    const altM = this.pos.y + FIELD_ELEV;
    const rho = 1.225 * Math.pow(Math.max(0.3, 1 - 2.25577e-5 * altM), 4.25588);
    T.qi.copy(q).invert();
    T.vAir.copy(this.vel).sub(WIND);
    T.vb.copy(T.vAir).applyQuaternion(T.qi);
    const V = Math.max(T.vb.length(), 0.5);
    const alpha = Math.atan2(-T.vb.y, -T.vb.z);
    const beta = Math.asin(clamp(T.vb.x / V, -1, 1));
    const qb = 0.5 * rho * V * V, k2V = 1 / (2 * V);
    const p = -om.z, qq = om.x, r = -om.y;

    // engine
    if (this.starting > 0) { this.starting -= h; this.rpm += (260 - this.rpm) * Math.min(1, h * 3); if (this.starting <= 0) { this.running = true; this.rpm = 700; } }
    if (this.running && this.fuel <= 0) this.running = false;
    const thr = clamp(c.thr, 0, 1);
    const target = this.running ? 700 + 1750 * thr + 5 * V * (0.25 + 0.75 * thr) : Math.max(0, V * 6 * 0.5);
    if (this.starting <= 0) this.rpm += (Math.min(2750, target) - this.rpm) * Math.min(1, h * 2.2);
    const Pf = this.running ? 0.06 + 0.94 * Math.pow(thr, 1.1) : 0;
    const Pav = A.Pmax * Pf * Math.pow(rho / 1.225, 0.85);
    const thrust = Pav * A.etaProp / Math.sqrt(V * V + 34 * 34);
    if (this.running) this.fuel -= (0.9 + 36 * Pf) / 3600 * h; // litres

    // aerodynamics
    const de = -clamp(c.elev, -1, 1) * 0.40 - c.trim * 0.12, da = clamp(c.ail, -1, 1) * 0.25, dr = clamp(c.rud, -1, 1) * 0.35;
    const alS = 0.28 + f * 0.0006;
    const sigma = 1 / (1 + Math.exp(-(Math.abs(alpha) - alS) * 45));
    const CLlin = A.CL0 + A.CLa * alpha + 0.0183 * f;
    const CL = (1 - sigma) * CLlin + sigma * 1.05 * Math.sin(2 * alpha);
    const hw = Math.max(0.5, this.pos.y - this.heightAt(this.pos.x, this.pos.z) + 0.65);
    const gp = Math.pow(16 * hw / A.b, 2), phi = gp / (1 + gp);
    const CD = A.CD0 + A.K * phi * (1 - sigma) * CLlin * CLlin + 0.0022 * f + sigma * 1.1 * Math.sin(alpha) ** 2 + 0.25 * beta * beta;
    const Lf = qb * A.S * CL, Df = qb * A.S * CD, Yf = qb * A.S * A.CYb * beta;

    T.right.set(1, 0, 0).applyQuaternion(q); T.fwd.set(0, 0, -1).applyQuaternion(q);
    T.vh.copy(T.vAir).divideScalar(V);
    T.lift.crossVectors(T.right, T.vh); if (T.lift.lengthSq() < 0.01) T.lift.set(0, 1, 0); T.lift.normalize();
    T.F.set(0, 0, 0).addScaledVector(T.lift, Lf).addScaledVector(T.vh, -Df).addScaledVector(T.right, Yf).addScaledVector(T.fwd, thrust);
    const Fnograv = T.tmp.copy(T.F);                       // for g-meter
    T.tq.set(0, 0, 0);

    const aeroRef = alpha > 0.6 ? 0.6 : alpha < -0.6 ? -0.6 : alpha;
    const Cm = A.Cm0 + A.Cma * aeroRef + A.Cmq * qq * A.c * k2V + A.Cmde * de + this.cmFlap(f);
    const Cl = A.Clb * beta + A.Clp * p * A.b * k2V + A.Clr * r * A.b * k2V + A.Clda * da;
    const Cn = A.Cnb * beta + A.Cnr * r * A.b * k2V + A.Cndr * dr + A.Cnda * da;
    const buffet = sigma * (Math.sin(this.t * 37) * 0.6 + Math.sin(this.t * 23.3)) * 0.02;
    const M = qb * A.S * A.c * (Cm + buffet);
    const N = qb * A.S * A.b * Cn - thrust * 0.003 * (1 - 0.8 * Math.min(1, V / 40));
    const L = qb * A.S * A.b * (Cl + buffet * 1.5) - Pav / (Math.max(this.rpm, 700) * 0.10472) * 0.008;
    const tb = T.tb.set(M, -N, -L);
    this.shake = sigma * Math.min(1, V / 25);
    this.aero = { alpha, beta, V, rho, CL, qb, sigma };

    // gravity
    T.F.y -= m * G;

    // ground contacts
    let contact = false, maxN = 0, anyComp = 0;
    const gnd = this.heightAt(this.pos.x, this.pos.z);
    for (const g of GEAR) {
      T.r.copy(g.p).applyQuaternion(q);
      T.pw.copy(T.r).add(this.pos);
      const gh = this.heightAt(T.pw.x, T.pw.z);
      const comp = gh - T.pw.y;
      if (comp <= 0) continue;
      contact = true;
      T.ww.copy(om).applyQuaternion(q);
      T.vc.crossVectors(T.ww, T.r).add(this.vel);
      let Nf = g.k * comp - g.d * T.vc.y; if (Nf < 0) Nf = 0; if (Nf > 80000) Nf = 80000;
      if (comp > 0.4) { this.crash('Landing gear collapsed'); return; }
      anyComp = Math.max(anyComp, comp); if (Nf > maxN) maxN = Nf;
      // wheel axes (horizontal)
      T.f.set(0, 0, -1).applyQuaternion(q); T.f.y = 0; if (T.f.lengthSq() < 1e-4) T.f.set(0, 0, -1); T.f.normalize();
      if (g.steer) { const sa = clamp(c.rud, -1, 1) * 0.5 * (1 / (1 + Math.abs(T.vc.length()) / 25)); T.f.applyAxisAngle(T.up, -sa); }
      T.l.crossVectors(T.f, T.up);
      const vlong = T.vc.dot(T.f), vlat = T.vc.dot(T.l);
      const paved = this.isPaved(T.pw.x, T.pw.z);
      let brake = 0; if (g.brake) brake = c.park ? 1 : (g.brake === 'L' ? c.brakeL : c.brakeR);
      const mu = (paved ? 0.022 : 0.07) + brake * 0.65 + (g.skid ? 0.35 : 0);
      const Fx = -Nf * mu * clamp(vlong / 0.4, -1, 1);
      const Fy = -Nf * (paved ? 0.95 : 0.7) * clamp(vlat / 0.5, -1, 1);
      T.fg.set(0, Nf, 0).addScaledVector(T.f, Fx).addScaledVector(T.l, Fy);
      T.F.add(T.fg);
      T.ww.crossVectors(T.r, T.fg);               // torque (world)
      T.tq.add(T.ww);
    }
    // touchdown detection (for haptics / hard-landing)
    if (contact && !this.onGround) {
      const vs = this.vel.y;
      this.pushEvent({ type: 'touchdown', vs });
      if (vs < -6.5) { this.crash('Hard landing (' + Math.round(-vs * 196.85) + ' fpm)'); return; }
    }
    this.onGround = contact;
    // structure strikes
    for (const p of HARD) {
      T.pw.copy(p).applyQuaternion(q).add(this.pos);
      if (T.pw.y < this.heightAt(T.pw.x, T.pw.z) - 0.02) { this.crash(p.y > 0.5 ? 'Wing struck the ground' : p.z < -1 ? 'Nose / propeller strike' : p.z > 4 ? 'Tail strike' : 'Belly landing'); return; }
    }

    // integrate linear
    this.vel.addScaledVector(T.F, h / m);
    this.pos.addScaledVector(this.vel, h);
    // integrate angular (body frame, Euler's equations)
    T.tq.applyQuaternion(T.qi); tb.add(T.tq);
    T.Iw.set(A.Ipitch * om.x, A.Iyaw * om.y, A.Iroll * om.z);
    T.gy.crossVectors(om, T.Iw);
    om.x += (tb.x - T.gy.x) / A.Ipitch * h; om.y += (tb.y - T.gy.y) / A.Iyaw * h; om.z += (tb.z - T.gy.z) / A.Iroll * h;
    const wl = om.length();
    if (wl > 1e-6) { T.dq.setFromAxisAngle(T.ax.copy(om).divideScalar(wl), wl * h); q.multiply(T.dq).normalize(); }
    // load factor (non-gravity force along body up)
    T.ww.set(0, 1, 0).applyQuaternion(q);
    // include ground reaction in g meter for feel: recompute F without gravity
    const gF = T.fg; gF.copy(T.F); gF.y += m * G;
    this.lastN = gF.dot(T.ww) / (m * G);
    this.slipAcc = gF.dot(T.right) / (m * G);
  }

  crash(reason) { this.crashed = true; this.crashReason = reason; this.pushEvent({ type: 'crash', reason }); this.vel.multiplyScalar(0); this.om.set(0, 0, 0); }

  // ---- derived telemetry ----
  update() {
    const t = this.tel, q = this.q;
    const fw = T.fwd.set(0, 0, -1).applyQuaternion(q);
    let hdg = Math.atan2(fw.x, -fw.z) * 180 / Math.PI; if (hdg < 0) hdg += 360;
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    const a = this.aero || { alpha: 0, V: 0, rho: 1.225, sigma: 0 };
    const vAir = T.vAir.copy(this.vel).sub(WIND).length();
    t.ias = vAir * Math.sqrt(a.rho / 1.225 || 1) * KT;
    t.gs = Math.hypot(this.vel.x, this.vel.z) * KT;
    t.altFt = (this.pos.y + FIELD_ELEV) * FT;
    t.vsFpm = this.vel.y * FT * 60;
    t.hdg = hdg; t.pitch = THREE.MathUtils.radToDeg(e.x);
    // bank: angle of body-right axis out of horizontal
    T.right.set(1, 0, 0).applyQuaternion(q);
    t.bank = THREE.MathUtils.radToDeg(Math.asin(clamp(-T.right.y, -1, 1)));
    const up = T.ww.set(0, 1, 0).applyQuaternion(q);
    if (up.y < 0) t.bank = t.bank >= 0 ? 180 - t.bank : -180 - t.bank;
    t.alpha = THREE.MathUtils.radToDeg(a.alpha); t.g = this.lastN ?? 1; t.slip = this.slipAcc ?? 0;
    t.turnRate = -this.om.clone().applyQuaternion(q).y * 180 / Math.PI;   // deg/s, +right
    t.agl = this.pos.y - 1.25 - this.heightAt(this.pos.x, this.pos.z);
    t.rpm = this.rpm; t.fuel = this.fuel; t.thr = this.ctl.thr; t.flapDeg = this.flapDeg; t.trim = this.ctl.trim;
    t.stall = a.sigma > 0.3 && !this.onGround; t.stallWarn = (a.alpha > 0.22 && !this.onGround) ;
    t.onGround = this.onGround;
    // ILS (runway 36, localizer beyond far end, glideslope at touchdown zone)
    const dz = this.pos.z - RWY.locZ;
    const locAng = THREE.MathUtils.radToDeg(Math.atan2(this.pos.x, Math.max(1, dz)));
    const dg = this.pos.z - RWY.tdzZ;
    const gsAng = THREE.MathUtils.radToDeg(Math.atan2(this.pos.y - 1.25 + 0, Math.max(1, dg)));
    t.ilsValid = dz > 0 && dg > 30 && Math.abs(locAng) < 25 && dz < 37000 && gsAng < 12 && gsAng > 0;
    t.loc = clamp(-locAng / 2.5, -1.2, 1.2);          // needle position (+ = right)
    t.gs_dev = clamp(-(gsAng - RWY.gsAngle) / 0.7, -1.2, 1.2); // + = needle up (fly up)
    t.dme = Math.hypot(this.pos.x, this.pos.y, this.pos.z - RWY.thrZ) / 1852;
    t.locDeg = locAng; t.gsDeg = gsAng;
    t.crashed = this.crashed;
    return t;
  }
}

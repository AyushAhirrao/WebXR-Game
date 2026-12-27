// Input: VR controllers grab the real cockpit controls (stick / throttle / flap lever), poke panel buttons,
// thumbsticks for rudder + trim, triggers for toe brakes, haptics everywhere. Keyboard fallback for desktop.
import * as THREE from 'three';
import { STICK, THROTTLE, FLAPS, EYE, stickGrip, throttleGrip, flapsGrip } from './aircraft.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const expo = (x, dz = 0.03) => { const a = Math.abs(x); if (a < dz) return 0; const v = (a - dz) / (1 - dz); return Math.sign(x) * (0.55 * v + 0.45 * v * v * v); };
const GRAB_REACH = 0.36, POKE_R = 0.05;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();

export class Input {
  constructor({ renderer, camera, ac, flight, instruments, onAction }) {
    Object.assign(this, { renderer, camera, ac, flight, instruments, onAction });
    this.st = { stickRoll: 0, stickPitch: 0, flapLever: 0, lights: false, rudder: 0, held: { stick: null, throttle: null, flaps: null } };
    this.hands = {};              // 'left' | 'right' -> hand state
    this.keys = new Set(); this.kb = { roll: 0, pitch: 0, rud: 0 };
    this.vrActive = false; this.pulseT = 0;
    for (let i = 0; i < 2; i++) {
      const ctrl = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i);
      ac.rig.add(ctrl, grip);
      ctrl.addEventListener('connected', (e) => {
        const gp = e.data.gamepad; let side = e.data.handedness;
        if (!gp) return;
        if (side !== 'left' && side !== 'right') side = this.hands.left ? 'right' : 'left';
        if (this.hands[side] && this.hands[side].ctrl !== ctrl) side = side === 'left' ? 'right' : 'left';
        this.hands[side] = { side, ctrl, grip, gp, src: e.data, held: null, gripDown: false, btn: {}, poke: null, startHand: new THREE.Vector3(), start: {}, lastPulse: 0, notch: 0, thrTick: 0, mesh: ac.hands[side], pos: new THREE.Vector3(), tip: new THREE.Vector3(), quat: new THREE.Quaternion() };
      });
      ctrl.addEventListener('disconnected', () => { for (const k of Object.keys(this.hands)) if (this.hands[k].ctrl === ctrl) { this.release(this.hands[k]); delete this.hands[k]; } });
    }
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false));
  }

  // ---------- helpers ----------
  pulse(h, intensity, ms) {
    const gp = h?.gp; if (!gp) return;
    const a = gp.hapticActuators && gp.hapticActuators[0];
    try { if (a && a.pulse) a.pulse(clamp(intensity, 0, 1), ms); else if (gp.vibrationActuator) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(intensity, 0, 1), weakMagnitude: clamp(intensity, 0, 1) }); } catch (e) { /* ignore */ }
  }
  pulseAll(i, ms) { for (const k in this.hands) this.pulse(this.hands[k], i, ms); }
  localOf(obj, out) { _m.multiplyMatrices(this.ac.rig.matrix, obj.matrix); _m.decompose(out, _q, _s); return out; }

  recenter() {   // put the pilot's head at the seat eye-point, facing forward
    const cam = this.camera; _e.setFromQuaternion(cam.quaternion, 'YXZ');
    const rig = this.ac.rig; rig.rotation.set(0, -_e.y, 0);
    _p.copy(cam.position).applyEuler(rig.rotation); rig.position.copy(EYE).sub(_p); rig.updateMatrix();
  }
  setChase() { const r = this.ac.rig; r.rotation.set(0, 0, 0); r.position.set(0, 2.4, 13); r.updateMatrix(); }
  setCockpitDesktop() { const r = this.ac.rig; r.rotation.set(0, 0, 0); r.position.copy(EYE); r.updateMatrix(); }

  key(e, down) {
    if (e.repeat && down) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (down) this.keys.add(k); else this.keys.delete(k);
    if (!down) return;
    const c = this.flight.ctl;
    if (k === 'f') c.flaps = Math.min(3, c.flaps + 1); if (k === 'v') c.flaps = Math.max(0, c.flaps - 1);
    if (k === 'p') c.park = !c.park; if (k === 'l') this.st.lights = !this.st.lights;
    if (k === 'r') this.onAction('rwy'); if (k === 't') this.onAction('final'); if (k === 'c') this.onAction('view');
    if (k === 'i') this.onAction('start'); if (k === 'm') this.onAction('range');
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) e.preventDefault();
  }

  // ---------- grabbing ----------
  gripPoint(id, out) {
    const s = this.st, c = this.flight.ctl;
    if (id === 'stick') return stickGrip(s.stickRoll, s.stickPitch, out);
    if (id === 'throttle') return throttleGrip(c.thr, out);
    return flapsGrip(s.flapLever, out);
  }
  tryGrab(h) {
    let best = null, bd = 1.2;
    for (const id of ['stick', 'throttle', 'flaps']) {
      if (this.st.held[id]) continue;
      const d = this.gripPoint(id, _p).distanceTo(h.pos); if (d < bd) { bd = d; best = id; }
    }
    if (!best) { this.pulse(h, 0.08, 20); return; }
    if (bd > GRAB_REACH) this.pulse(h, 0.2, 25);
    h.held = best; this.st.held[best] = h; h.startHand.copy(h.pos);
    h.start = { roll: this.st.stickRoll, pitch: this.st.stickPitch, thr: this.flight.ctl.thr, flap: this.st.flapLever };
    h.thrTick = Math.round(this.flight.ctl.thr * 10); h.notch = Math.round(this.st.flapLever);
    this.pulse(h, 0.6, 40);
  }
  release(h) { if (h.held) { this.st.held[h.held] = null; if (h.held === 'flaps') this.st.flapLever = Math.round(this.st.flapLever); h.held = null; } }

  // ---------- per frame ----------
  update(dt, t, view) {
    const st = this.st, c = this.flight.ctl, f = this.flight;
    const vr = this.renderer.xr.isPresenting; this.vrActive = vr;
    let thumbRud = 0, brakeL = 0, brakeR = 0;

    for (const side in this.hands) {
      const h = this.hands[side]; const gp = (h.src && h.src.gamepad) || h.gp; h.gp = gp; if (!gp) continue;
      this.localOf(h.grip, h.pos); h.quat.copy(_q);
      this.localOf(h.ctrl, h.tip);
      const b = gp.buttons, ax = gp.axes;
      const grip = !!b[1] && (b[1].value > 0.5 || b[1].pressed), trig = b[0] ? b[0].value : 0;
      const edge = (i) => { const v = !!(b[i] && b[i].pressed); const r = v && !h.btn[i]; h.btn[i] = v; return r; };
      if (grip && !h.gripDown) this.tryGrab(h);
      if (!grip && h.gripDown) this.release(h);
      h.gripDown = grip;
      const dzs = (v) => (Math.abs(v) < 0.18 ? 0 : Math.sign(v) * (Math.abs(v) - 0.18) / 0.82);
      const sx = dzs(ax[2] || 0), sy = dzs(ax[3] || 0);
      h.dbg = `${side[0].toUpperCase()} grip ${(b[1] ? b[1].value : -1).toFixed(2)} trg ${trig.toFixed(2)} ${h.held || '-'}`;
      if (f.crashed && trig > 0.8 && !h.trigDown) this.onAction('rwy'); h.trigDown = trig > 0.8;
      // buttons
      const a = edge(4), bb = edge(5), sc = edge(3);
      if (side === 'right') {
        if (a) { if (f.crashed) this.onAction('rwy'); else { c.park = !c.park; this.pulse(h, 0.4, 30); } }
        if (bb) this.onAction('view');
        if (sc) this.onAction('start');
        if (sy !== 0 && !(h.held === 'stick')) { c.trim = clamp(c.trim - sy * 0.3 * dt, -1, 1); if (Math.floor(c.trim * 20) !== h.trimTick) { h.trimTick = Math.floor(c.trim * 20); this.pulse(h, 0.25, 15); } }
        brakeR = trig;
      } else {
        if (a) { if (f.crashed) this.onAction('rwy'); else { st.lights = !st.lights; this.pulse(h, 0.3, 30); } }
        if (bb) this.onAction('center');
        thumbRud = sx;
        if (sy !== 0 && h.held !== 'throttle') c.thr = clamp(c.thr - sy * 0.35 * dt, 0, 1);
        brakeL = trig;
      }
      // held control
      if (h.held) {
        const dx = h.pos.x - h.startHand.x, dz = h.pos.z - h.startHand.z;
        if (h.held === 'stick') {
          const r = clamp(h.start.roll + dx / STICK.range, -1, 1), p = clamp(h.start.pitch + dz / STICK.range, -1, 1);
          if ((Math.abs(r) >= 1 && Math.abs(st.stickRoll) < 1) || (Math.abs(p) >= 1 && Math.abs(st.stickPitch) < 1)) this.pulse(h, 0.7, 40);   // hard stop
          if (Math.sign(r) !== Math.sign(st.stickRoll) && Math.abs(r) < 0.04 || Math.sign(p) !== Math.sign(st.stickPitch) && Math.abs(p) < 0.04) this.pulse(h, 0.18, 12);  // centre detent
          st.stickRoll = r; st.stickPitch = p;
        } else if (h.held === 'throttle') {
          c.thr = clamp(h.start.thr + (-dz) / (THROTTLE.zIdle - THROTTLE.zFull), 0, 1);
          const k = Math.round(c.thr * 10); if (k !== h.thrTick) { h.thrTick = k; this.pulse(h, k === 0 || k === 10 ? 0.7 : 0.22, 20); }
        } else {
          const per = 0.075; let fl = clamp(h.start.flap + (-dz) / per, 0, 3);
          const n = Math.round(fl); st.flapLever = n + (fl - n) * 0.35;      // magnetic detents
          if (n !== h.notch) { h.notch = n; c.flaps = n; this.pulse(h, 0.75, 35); }
        }
        // continuous mechanical feedback: engine vibration, ground rumble, stall buffet
        h.lastPulse += dt;
        if (h.lastPulse > 0.085) {
          h.lastPulse = 0;
          const tel = f.tel; let v = (tel.rpm / 2700) * 0.10 + (tel.onGround ? Math.min(1, tel.gs / 50) * 0.22 * (0.6 + Math.random() * 0.4) : 0) + f.shake * (0.35 + Math.random() * 0.4);
          if (h.held === 'stick') { const m = Math.max(Math.abs(st.stickRoll), Math.abs(st.stickPitch)); if (m > 0.9) v += 0.25; }
          if (v > 0.04) this.pulse(h, v, 95);
        }
      }
      // visual hand: real orientation, position snapped to the control being held (hand positioner)
      const m = h.mesh; m.visible = true;
      if (h.held) { this.gripPoint(h.held, m.position); if (h.held === 'stick') m.position.y += 0.01; m.userData.curl(0.95, 0.8); } else { m.position.copy(h.pos); m.userData.curl(grip ? 0.9 : 0.15 + trig * 0.5, 0.1); }
      m.quaternion.copy(h.quat);
      // poke buttons
      let near = null; for (const bt of this.instruments.buttons) if (bt.pos.distanceTo(h.tip) < POKE_R) near = bt;
      if (near && h.poke !== near) { h.poke = near; near.hot = 0.25; this.pulse(h, 0.5, 30); this.onAction(near.id); } else if (!near && h.poke && h.poke.pos.distanceTo(h.tip) > POKE_R * 1.6) h.poke = null;
    }
    for (const side of ['left', 'right']) if (!this.hands[side]) this.ac.hands[side].visible = false;

    // desktop / keyboard
    const K = this.keys, kb = this.kb;
    const key = (a, b) => (K.has(a) ? 1 : 0) - (K.has(b) ? 1 : 0);
    const tgtRoll = key('ArrowRight', 'ArrowLeft'), tgtPitch = key('ArrowDown', 'ArrowUp'), tgtRud = key('d', 'a');
    const sm = (cur, tgt, r) => cur + clamp(tgt - cur, -r * dt, r * dt);
    kb.roll = sm(kb.roll, tgtRoll, tgtRoll ? 2.2 : 5); kb.pitch = sm(kb.pitch, tgtPitch, tgtPitch ? 2.0 : 5); kb.rud = sm(kb.rud, tgtRud, tgtRud ? 3 : 6);
    if (K.has('w')) c.thr = clamp(c.thr + 0.35 * dt, 0, 1); if (K.has('s')) c.thr = clamp(c.thr - 0.35 * dt, 0, 1);
    if (K.has('[')) c.trim = clamp(c.trim - 0.25 * dt, -1, 1); if (K.has(']')) c.trim = clamp(c.trim + 0.25 * dt, -1, 1);
    const kbBrake = K.has('b') ? 1 : 0;

    if (!st.held.stick) {           // spring-centre when no hand is on the stick
      const tr = Math.abs(kb.roll) > 0.001 || Math.abs(kb.pitch) > 0.001;
      if (tr) { st.stickRoll = kb.roll; st.stickPitch = kb.pitch; }
      else { const k = Math.exp(-9 * dt); st.stickRoll *= k; st.stickPitch *= k; if (Math.abs(st.stickRoll) < 0.002) st.stickRoll = 0; if (Math.abs(st.stickPitch) < 0.002) st.stickPitch = 0; }
    }
    if (!st.held.flaps) st.flapLever += (c.flaps - st.flapLever) * Math.min(1, dt * 12);
    st.rudder = Math.abs(kb.rud) > 0.001 ? kb.rud : thumbRud;

    // apply to aircraft
    c.ail = expo(st.stickRoll); c.elev = expo(st.stickPitch); c.rud = expo(st.rudder, 0.02);
    const bk = Math.max(brakeL, brakeR, kbBrake); c.brakeL = c.brakeR = bk;
    if (c.brakeL > 0.05 || c.brakeR > 0.05) c.park = false;

    this.debugText = ['left', 'right'].map((k) => (this.hands[k] ? this.hands[k].dbg || (k[0].toUpperCase() + ' ?') : k[0].toUpperCase() + ' not connected')).join('   |   ');
    // one-shot flight events -> haptics
    for (const e of f.events) {
      if (e.type === 'touchdown') this.pulseAll(clamp(-e.vs / 4, 0.25, 1), 160);
      if (e.type === 'crash') this.pulseAll(1, 700);
    }
    f.events.length = 0;
  }
}

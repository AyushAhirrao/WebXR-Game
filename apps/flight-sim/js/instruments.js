// Cockpit instruments drawn on canvas textures: six-pack, ILS/NAV, tach, terrain radar, telemetry, buttons.
import * as THREE from 'three';
import { RWY, FLAP_DEG } from './flight.js';

const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const FONT = 'system-ui, Arial, sans-serif';

function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function base(g, S = 256) {
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#050607'; g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.fill();
  g.strokeStyle = '#8b8f96'; g.lineWidth = 6; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 3, 0, 7); g.stroke();
}
// deg measured clockwise from top
const pt = (cx, cy, r, deg) => [cx + r * Math.sin(deg * D2R), cy - r * Math.cos(deg * D2R)];
function tick(g, deg, r0, r1, w = 2, col = '#fff') { const a = pt(128, 128, r0, deg), b = pt(128, 128, r1, deg); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
function label(g, txt, deg, r, size = 22, col = '#fff') { const p = pt(128, 128, r, deg); g.fillStyle = col; g.font = `bold ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, p[0], p[1]); }
function arc(g, d0, d1, r, w, col) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(128, 128, r, (d0 - 90) * D2R, (d1 - 90) * D2R); g.stroke(); }
function hand(g, deg, len, w, col = '#fff', tail = 18) { const a = pt(128, 128, -tail, deg), b = pt(128, 128, len, deg); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.lineCap = 'butt'; }
function hub(g, r = 8) { g.fillStyle = '#222'; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); g.strokeStyle = '#999'; g.lineWidth = 2; g.stroke(); }
const txt = (g, s, x, y, size, col = '#fff', align = 'center') => { g.fillStyle = col; g.font = `bold ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };

// ---------- individual dials ----------
function drawASI(g, t) {
  base(g);
  const a = (v) => -135 + 270 * clamp(v, 0, 180) / 180;
  arc(g, a(48), a(129), 108, 8, '#2fbf4a'); arc(g, a(40), a(85), 100, 5, '#fff'); arc(g, a(129), a(163), 108, 8, '#e8c020'); tick(g, a(163), 90, 118, 5, '#e03030');
  for (let v = 0; v <= 180; v += 10) tick(g, a(v), 112, v % 20 === 0 ? 92 : 100, v % 20 === 0 ? 3 : 2);
  for (let v = 20; v <= 160; v += 20) label(g, '' + v, a(v), 76, 20);
  txt(g, 'AIRSPEED', 128, 160, 14, '#ccc'); txt(g, 'KNOTS', 128, 176, 14, '#ccc');
  hand(g, a(t.ias), 100, 5, '#fff'); hub(g);
}
function drawAI(g, t) {
  base(g);
  g.save(); g.beginPath(); g.arc(128, 128, 118, 0, 7); g.clip();
  g.translate(128, 128); g.rotate(-t.bank * D2R);
  const ppd = 4.2, y = t.pitch * ppd;
  g.fillStyle = '#3a82d6'; g.fillRect(-200, -400 + y, 400, 400);
  g.fillStyle = '#8a5a2b'; g.fillRect(-200, y, 400, 400);
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(-200, y); g.lineTo(200, y); g.stroke();
  g.lineWidth = 2; g.font = `bold 13px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let p = -30; p <= 30; p += 5) { if (!p) continue; const yy = y - p * ppd, w = p % 10 === 0 ? 34 : 18; g.beginPath(); g.moveTo(-w, yy); g.lineTo(w, yy); g.stroke(); if (p % 10 === 0) { g.fillText(Math.abs(p), -w - 14, yy); g.fillText(Math.abs(p), w + 14, yy); } }
  g.restore();
  // roll scale
  g.save(); g.translate(128, 128); g.rotate(-t.bank * D2R);
  g.strokeStyle = '#fff'; g.lineWidth = 3;
  for (const d of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { const r1 = 118, r0 = (d % 30 === 0 ? 102 : 108); g.beginPath(); g.moveTo(r0 * Math.sin(d * D2R), -r0 * Math.cos(d * D2R)); g.lineTo(r1 * Math.sin(d * D2R), -r1 * Math.cos(d * D2R)); g.stroke(); }
  g.restore();
  g.fillStyle = '#ffc800'; g.beginPath(); g.moveTo(128, 12); g.lineTo(118, 34); g.lineTo(138, 34); g.fill(); // fixed pointer
  g.strokeStyle = '#ffc800'; g.lineWidth = 6; g.beginPath(); g.moveTo(52, 130); g.lineTo(100, 130); g.lineTo(100, 142); g.moveTo(204, 130); g.lineTo(156, 130); g.lineTo(156, 142); g.stroke();
  g.fillStyle = '#ffc800'; g.fillRect(124, 126, 8, 8);
}
function drawALT(g, t) {
  base(g);
  for (let i = 0; i < 50; i++) tick(g, i * 7.2, 112, i % 5 === 0 ? 96 : 104, i % 5 === 0 ? 3 : 2);
  for (let i = 0; i < 10; i++) label(g, '' + i, i * 36, 80, 26);
  txt(g, 'ALT', 128, 168, 15, '#ccc'); txt(g, '100 FT', 128, 184, 12, '#ccc');
  g.fillStyle = '#111'; g.fillRect(168, 112, 48, 22); g.strokeStyle = '#999'; g.lineWidth = 1; g.strokeRect(168, 112, 48, 22); txt(g, '29.92', 192, 123, 14, '#fd0');
  const f = t.altFt;
  hand(g, (f % 100000) / 100000 * 360, 52, 7, '#fff', 0);
  hand(g, (f % 10000) / 10000 * 360, 72, 8, '#ddd', 0);
  hand(g, (f % 1000) / 1000 * 360, 106, 4, '#fff', 14);
  hub(g);
}
function drawTC(g, t) {
  base(g);
  const rate = clamp(t.turnRate, -9, 9), tilt = clamp(rate / 3 * 15, -25, 25);
  g.save(); g.translate(128, 108); g.rotate(tilt * D2R);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(-70, 6); g.lineTo(70, 6); g.stroke();
  g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 30); g.lineWidth = 6; g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(-18, 26); g.lineTo(18, 26); g.stroke();
  g.beginPath(); g.arc(0, 6, 10, 0, 7); g.fill(); g.restore();
  for (const s of [-1, 1]) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(128 + s * 100, 108 - 0); g.lineTo(128 + s * 116, 108 - 2 * 0); g.stroke(); g.beginPath(); g.moveTo(128 + s * 98, 108 + 26 * 0.0); g.stroke(); }
  txt(g, 'L', 24, 100, 18); txt(g, 'R', 232, 100, 18); txt(g, '2 MIN', 128, 60, 12, '#ccc');
  // inclinometer
  g.fillStyle = '#111'; g.strokeStyle = '#aaa'; g.lineWidth = 2; g.beginPath(); g.roundRect(48, 172, 160, 34, 17); g.fill(); g.stroke();
  const bx = 128 + clamp(-t.slip * 420, -62, 62);
  g.fillStyle = '#ddd'; g.beginPath(); g.arc(bx, 189, 11, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(114, 172); g.lineTo(114, 206); g.moveTo(142, 172); g.lineTo(142, 206); g.stroke();
  txt(g, 'TURN COORDINATOR', 128, 226, 10, '#999');
}
function drawDG(g, t) {
  base(g);
  g.save(); g.translate(128, 128); g.rotate(-t.hdg * D2R);
  for (let d = 0; d < 360; d += 5) { const big = d % 10 === 0; g.strokeStyle = '#fff'; g.lineWidth = big ? 3 : 2; g.beginPath(); g.moveTo(0, -112); g.lineTo(0, big ? -96 : -102); g.stroke();
    if (d % 30 === 0) { g.save(); g.translate(0, -78); g.fillStyle = '#fff'; g.font = `bold 22px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d % 90 === 0 ? 'NESW'[d / 90] : '' + d / 10, 0, 0); g.restore(); }
    g.rotate(5 * D2R); }
  g.restore();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 20); g.lineTo(120, 4); g.lineTo(136, 4); g.fill();
  g.fillStyle = '#ddd'; g.beginPath(); g.moveTo(128, 100); g.lineTo(134, 130); g.lineTo(158, 144); g.lineTo(158, 150); g.lineTo(130, 142); g.lineTo(130, 162); g.lineTo(142, 170); g.lineTo(142, 175); g.lineTo(128, 171); g.lineTo(114, 175); g.lineTo(114, 170); g.lineTo(126, 162); g.lineTo(126, 142); g.lineTo(98, 150); g.lineTo(98, 144); g.lineTo(122, 130); g.fill();
  g.fillStyle = '#000'; g.fillRect(100, 192, 56, 24); g.strokeStyle = '#999'; g.lineWidth = 1; g.strokeRect(100, 192, 56, 24);
  txt(g, String(Math.round(t.hdg) % 360).padStart(3, '0') + '°', 128, 204, 18, '#0f0');
}
function drawVSI(g, t) {
  base(g);
  const a = (v) => -90 + clamp(v, -2000, 2000) / 2000 * 165 * (Math.abs(v) < 500 ? 1 : 1);
  for (let v = -2000; v <= 2000; v += 100) tick(g, a(v), 112, v % 500 === 0 ? 94 : 103, v % 500 === 0 ? 3 : 2);
  for (const v of [-2000, -1500, -1000, -500, 0, 500, 1000, 1500, 2000]) if (v) label(g, '' + Math.abs(v) / 100, a(v), 80, 18); else label(g, '0', -90, 80, 18);
  txt(g, 'UP', 128, 60, 14, '#ccc'); txt(g, 'DN', 128, 200, 14, '#ccc'); txt(g, 'VERT SPEED', 190, 150, 10, '#999'); txt(g, '100 FPM', 190, 162, 10, '#999');
  hand(g, a(t.vsFpm), 100, 5, '#fff', 0); hub(g);
}
function drawNAV(g, t) {
  base(g);
  txt(g, 'ILS 110.30', 128, 28, 18, '#6cf'); txt(g, 'RWY 36', 128, 48, 14, '#ccc');
  for (const i of [-2, -1, 1, 2]) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(128 + i * 34, 128, 6, 0, 7); g.stroke(); g.beginPath(); g.arc(128, 128 - i * 34, 6, 0, 7); g.stroke(); }
  g.strokeStyle = '#666'; g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 14, 0, 7); g.stroke();
  const ok = t.ilsValid;
  if (ok) {
    g.strokeStyle = '#ff3fd0'; g.lineWidth = 6;
    const lx = 128 + t.loc * 68; g.beginPath(); g.moveTo(lx, 62); g.lineTo(lx, 194); g.stroke();
    const gy = 128 - t.gs_dev * 68; g.beginPath(); g.moveTo(64, gy); g.lineTo(192, gy); g.stroke();
  } else { txt(g, 'NAV', 66, 112, 14, '#e33'); txt(g, 'GS', 66, 144, 14, '#e33'); g.fillStyle = '#e33'; g.fillRect(52, 120, 28, 4); }
  txt(g, 'DME ' + (t.dme < 99 ? t.dme.toFixed(1) : '--') + ' NM', 128, 214, 16, '#0f0');
  txt(g, 'LOC', 195, 106, 10, '#999'); txt(g, 'G/S', 195, 150, 10, '#999');
}
function drawENG(g, t) {
  base(g);
  const a = (r) => -130 + 260 * clamp(r, 0, 3000) / 3000;
  arc(g, a(500), a(2100), 106, 8, '#2fbf4a'); arc(g, a(2100), a(2700), 106, 8, '#2fbf4a'); arc(g, a(2700), a(3000), 106, 8, '#d33'); tick(g, a(2700), 90, 118, 5, '#e03030');
  for (let r = 0; r <= 3000; r += 100) tick(g, a(r), 112, r % 500 === 0 ? 94 : 103, r % 500 === 0 ? 3 : 2);
  for (let r = 0; r <= 3000; r += 500) label(g, '' + r / 100, a(r), 74, 20);
  txt(g, 'RPM', 128, 160, 16, '#ccc'); txt(g, t.rpm.toFixed(0), 128, 184, 18, '#0f0');
  g.fillStyle = '#ccc'; g.font = `bold 12px ${FONT}`; g.textAlign = 'center';
  txt(g, 'FUEL ' + t.fuel.toFixed(0) + ' L', 128, 206, 14, t.fuel < 20 ? '#f55' : '#ccc');
  hand(g, a(t.rpm), 100, 5, '#fff'); hub(g);
}

// ---------- terrain radar / moving map ----------
function drawRadar(g, t, st, w, h) {
  const { heightAt, flight } = st;
  g.fillStyle = '#030a06'; g.fillRect(0, 0, w, h);
  const range = st.radarRange * 1000, cx = w / 2, cy = h * 0.72, pxm = (h * 0.68) / range;
  const hd = t.hdg * D2R, sin = Math.sin(hd), cos = Math.cos(hd);
  const N = 34, cell = w / N;
  const acAlt = Math.max(flight.pos.y, heightAt(flight.pos.x, flight.pos.z) + 130);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const sx = (i + 0.5) * cell - cx, sy = cy - (j + 0.5) * cell;       // screen offsets (px), up = forward
    const fwd = sy / pxm, rgt = sx / pxm;                              // metres in aircraft frame
    const wx = flight.pos.x + fwd * sin + rgt * cos, wz = flight.pos.z - fwd * cos + rgt * sin;
    const th = heightAt(wx, wz), rel = th - acAlt;
    let col;
    if (rel > -30) col = '#d22'; else if (rel > -100) col = '#d9a400'; else if (th < 5) col = '#1a5a3a'; else { const v = clamp(th / 700, 0, 1); col = `rgb(${30 + v * 120},${110 - v * 20},${40 + v * 40})`; }
    g.fillStyle = col; g.fillRect(i * cell, j * cell, cell + 0.5, cell + 0.5);
  }
  const toScr = (x, z) => { const dx = x - flight.pos.x, dz = z - flight.pos.z; const fwd = dx * sin - dz * cos, rgt = dx * cos + dz * sin; return [cx + rgt * pxm, cy - fwd * pxm]; };
  // extended centreline (ILS course)
  g.strokeStyle = '#4de'; g.lineWidth = 2; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(...toScr(0, RWY.thrZ)); g.lineTo(...toScr(0, RWY.thrZ + 40000)); g.stroke(); g.setLineDash([]);
  // runway
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(...toScr(0, RWY.thrZ)); g.lineTo(...toScr(0, RWY.endZ)); g.stroke();
  // range rings
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1.5; g.fillStyle = '#fff'; g.font = `12px ${FONT}`; g.textAlign = 'left';
  for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc(cx, cy, range * k / 3 * pxm * 0.999, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); g.fillText((st.radarRange * k / 3).toFixed(st.radarRange < 5 ? 1 : 0), cx + 4, cy - range * k / 3 * pxm + 12); }
  // own ship
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(cx, cy - 12); g.lineTo(cx + 8, cy + 9); g.lineTo(cx, cy + 4); g.lineTo(cx - 8, cy + 9); g.closePath(); g.fill();
  // header
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, w, 24); txt(g, 'TERRAIN RADAR', 6, 12, 14, '#9f9', 'left'); txt(g, 'RNG ' + st.radarRange + ' km', w - 6, 12, 14, '#9f9', 'right');
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, h - 22, w, 22);
  txt(g, 'RADAR ALT ' + Math.max(0, t.agl).toFixed(0) + ' m', 6, h - 11, 14, '#fff', 'left');
  txt(g, 'HDG ' + String(Math.round(t.hdg) % 360).padStart(3, '0'), w - 6, h - 11, 14, '#fff', 'right');
}

// ---------- telemetry readout ----------
function drawTelemetry(g, t, st, w, h) {
  g.fillStyle = '#05080c'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#334'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  txt(g, 'TELEMETRY', w / 2, 18, 16, '#7ab');
  const rows = [
    ['IAS', t.ias.toFixed(0), 'kt'], ['GS', t.gs.toFixed(0), 'kt'], ['ALT', t.altFt.toFixed(0), 'ft'], ['AGL', Math.max(0, t.agl * 3.28).toFixed(0), 'ft'],
    ['V/S', t.vsFpm.toFixed(0), 'fpm'], ['PITCH', t.pitch.toFixed(1), '°'], ['BANK', t.bank.toFixed(1), '°'], ['AoA', t.alpha.toFixed(1), '°'],
    ['G', t.g.toFixed(2), 'g'], ['THR', (t.thr * 100).toFixed(0), '%'], ['FLAPS', FLAP_DEG[st.flaps], '°'], ['TRIM', (t.trim * 100).toFixed(0), '%'],
  ];
  rows.forEach((r, i) => { const y = 44 + i * 21; txt(g, r[0], 10, y, 14, '#8aa', 'left'); txt(g, r[1], w - 44, y, 16, '#cfe', 'right'); txt(g, r[2], w - 8, y, 11, '#789', 'right'); });
  const y0 = 44 + rows.length * 21 + 6;
  const warn = (s, col, on, i) => { g.fillStyle = on ? col : '#1a1d22'; g.fillRect(8 + (i % 2) * ((w - 24) / 2 + 8), y0 + Math.floor(i / 2) * 26, (w - 24) / 2, 22); txt(g, s, 8 + (i % 2) * ((w - 24) / 2 + 8) + (w - 24) / 4, y0 + Math.floor(i / 2) * 26 + 11, 13, on ? '#000' : '#445'); };
  const blink = Math.floor(st.time * 4) % 2 === 0;
  warn('STALL', '#f33', t.stallWarn && blink, 0); warn('PULL UP', '#f33', t.agl < 60 && t.vsFpm < -1400 && !t.onGround && blink, 1);
  warn('PARK BRK', '#fb0', st.park, 2); warn('LOW FUEL', '#fb0', t.fuel < 20, 3); warn('LAND LT', '#8cf', st.lights, 4); warn(t.onGround ? 'ON GROUND' : 'AIRBORNE', '#6c6', true, 5);
}

function drawButton(g, label, on, hot, w, h) {
  g.fillStyle = hot ? '#fff' : on ? '#3a7a3a' : '#1c2026'; g.fillRect(0, 0, w, h);
  g.strokeStyle = on ? '#9f9' : '#667'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  const parts = label.split(' '); const fs = parts.length > 1 ? 22 : 28;
  parts.forEach((p, i) => txt(g, p, w / 2, h / 2 + (i - (parts.length - 1) / 2) * (fs + 2), fs, hot ? '#000' : '#ddd'));
}

// ---------- assembly ----------
export function buildInstruments(panelGroup, heightAt) {
  const BEZEL = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }), BACK = new THREE.MeshBasicMaterial({ color: 0x050607 });
  const items = []; const buttons = [];
  const mk = (x, y, wm, hm, cw, ch, fn, hz = 12) => {
    const cv = newCanvas(cw, ch), g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(x, y, 0.001); panelGroup.add(m);
    if (cw === 256) { const r = new THREE.Mesh(new THREE.TorusGeometry(wm / 2 + 0.003, 0.0045, 8, 48), BEZEL); r.position.set(x, y, 0.003); panelGroup.add(r); const bk = new THREE.Mesh(new THREE.CircleGeometry(wm / 2 + 0.006, 40), BACK); bk.position.set(x, y, -0.0005); panelGroup.add(bk); }
    else { const bk = new THREE.Mesh(new THREE.BoxGeometry(wm + 0.012, hm + 0.012, 0.006), BEZEL); bk.position.set(x, y, -0.003); panelGroup.add(bk); }
    items.push({ g, tex, fn, cw, ch, period: 1 / hz, acc: Math.random() * 0.1 }); return m;
  };
  const D = 0.125, cols = [-0.50, -0.35, -0.20], rows = [0.315, 0.18];
  mk(cols[0], rows[0], D, D, 256, 256, drawASI, 20); mk(cols[1], rows[0], D, D, 256, 256, drawAI, 30); mk(cols[2], rows[0], D, D, 256, 256, drawALT, 20);
  mk(cols[0], rows[1], D, D, 256, 256, drawTC, 20); mk(cols[1], rows[1], D, D, 256, 256, drawDG, 20); mk(cols[2], rows[1], D, D, 256, 256, drawVSI, 15);
  mk(-0.03, rows[0], D, D, 256, 256, drawNAV, 15); mk(-0.03, rows[1], D, D, 256, 256, drawENG, 15);
  mk(0.20, 0.255, 0.26, 0.26, 320, 320, (g, t, st) => drawRadar(g, t, st, 320, 320), 4);
  mk(0.45, 0.255, 0.17, 0.26, 224, 336, (g, t, st) => drawTelemetry(g, t, st, 224, 336), 8);
  // buttons
  const defs = [['start', 'START'], ['park', 'PARK BRAKE'], ['lights', 'LAND LIGHT'], ['range', 'RADAR RANGE'], ['rwy', 'RESET RUNWAY'], ['final', 'RESET FINAL'], ['view', 'VIEW'], ['center', 'RE-CENTER']];
  defs.forEach(([id, lab], i) => {
    const x = -0.52 + i * 0.155, y = 0.055;
    const cv = newCanvas(128, 64), g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.055), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(x, y, 0.001); panelGroup.add(m);
    const b = { id, label: lab, g, tex, on: false, hot: 0, pos: new THREE.Vector3(x, y, panelGroup.position.z + 0.02) }; buttons.push(b); drawButton(g, lab, false, false, 128, 64); tex.needsUpdate = true;
  });
  const update = (t, st, dt) => {
    for (const it of items) { it.acc += dt; if (it.acc >= it.period) { it.acc = 0; it.fn(it.g, t, st); it.tex.needsUpdate = true; } }
    for (const b of buttons) {
      const on = b.id === 'park' ? st.park : b.id === 'lights' ? st.lights : b.id === 'start' ? (st.starting || st.running) : b.id === 'view' ? st.view === 'chase' : false;
      const hot = b.hot > 0; b.hot = Math.max(0, b.hot - dt);
      if (on !== b.on || hot !== b.drawnHot) { b.on = on; b.drawnHot = hot; drawButton(b.g, b.label, on, hot, 128, 64); b.tex.needsUpdate = true; }
    }
  };
  return { items, buttons, update };
}

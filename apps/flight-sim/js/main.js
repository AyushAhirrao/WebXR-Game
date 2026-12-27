import * as THREE from 'three';
import { Flight } from './flight.js';
import { buildWorld, heightAt, isPaved } from './world.js';
import { buildAircraft, EYE } from './aircraft.js';
import { buildInstruments } from './instruments.js';
import { Input } from './input.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const msgEl = $('msg');

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local'); renderer.xr.setFoveation(1);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.04, 60000);
const world = buildWorld(scene);
const ac = buildAircraft(); scene.add(ac.root);
ac.rig.add(camera);
const flight = new Flight(heightAt, isPaved);
const instruments = buildInstruments(ac.panel, heightAt);
const sound = new Sound();

// live controller readout inside the headset (helps diagnose input problems)
const dcv = document.createElement('canvas'); dcv.width = 1024; dcv.height = 96; const dg = dcv.getContext('2d'), dtex = new THREE.CanvasTexture(dcv);
const dmesh = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.06), new THREE.MeshBasicMaterial({ map: dtex, transparent: true, depthTest: false })); dmesh.position.set(0, -0.3, -0.9); dmesh.renderOrder = 998; dmesh.visible = false; camera.add(dmesh);
let dbgLast = '', dbgT = 0;
// ---------- sim state ----------
const S = { view: 'cockpit', radarRange: 8, time: 0, lastAction: {}, bannerT: 0, look: { yaw: 0, pitch: 0 } };
const instState = { time: 0, park: true, lights: false, flaps: 0, starting: false, running: true, view: 'cockpit', radarRange: 8, heightAt, flight };

// in-cockpit banner (visible in VR): a plane parented to the camera
const bcv = document.createElement('canvas'); bcv.width = 1024; bcv.height = 256; const bg = bcv.getContext('2d'), btex = new THREE.CanvasTexture(bcv);
const bmesh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), new THREE.MeshBasicMaterial({ map: btex, transparent: true, depthTest: false })); bmesh.position.set(0, -0.12, -0.9); bmesh.renderOrder = 999; bmesh.visible = false; camera.add(bmesh);
function banner(text, color = '#fff', secs = 4) {
  msgEl.textContent = text; msgEl.style.color = color; msgEl.style.opacity = 1; S.bannerT = secs;
  bg.clearRect(0, 0, 1024, 256); bg.fillStyle = 'rgba(0,0,0,0.65)'; bg.fillRect(0, 0, 1024, 256); bg.fillStyle = color; bg.font = 'bold 40px system-ui, sans-serif'; bg.textAlign = 'center'; bg.textBaseline = 'middle';
  const words = text.split(' '), lines = []; let cur = ''; for (const w of words) { if ((cur + ' ' + w).length > 40) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } lines.push(cur);
  lines.slice(0, 4).forEach((l, i, a) => bg.fillText(l, 512, 128 + (i - (a.length - 1) / 2) * 52)); btex.needsUpdate = true; bmesh.visible = true;
}

const input = new Input({
  renderer, camera, ac, flight, instruments,
  onAction: (id) => {
    const now = performance.now(); if (S.lastAction[id] && now - S.lastAction[id] < 450) return; S.lastAction[id] = now;
    const c = flight.ctl;
    if (id === 'rwy') { flight.reset('runway'); S.bannerT = 0.01; input.st.lights = false; banner('Runway 36 — ready for takeoff. Full throttle, release brakes, rotate at ~55 kt.', '#9cf', 6); }
    if (id === 'final') { flight.reset('final'); S.bannerT = 0.01; input.st.lights = false; banner('On final, 6 km out. Follow the ILS needles / PAPI. Flare at ~10 ft.', '#9cf', 6); }
    if (id === 'view') { S.view = S.view === 'cockpit' ? 'chase' : 'cockpit'; applyView(); }
    if (id === 'center') { input.recenter(); }
    if (id === 'start') { flight.start(); if (flight.running) banner('Engine already running', '#ccc', 1.5); else banner('Starting engine…', '#9f9', 2.5); }
    if (id === 'park') c.park = !c.park;
    if (id === 'lights') input.st.lights = !input.st.lights;
    if (id === 'range') { const R = [3, 8, 20]; S.radarRange = R[(R.indexOf(S.radarRange) + 1) % R.length]; }
  },
});
function applyView() {
  if (S.view === 'chase') input.setChase();
  else if (renderer.xr.isPresenting) input.recenter(); else input.setCockpitDesktop();
  ac.parts.extPilot.visible = S.view === 'chase';
}
input.setCockpitDesktop();

// desktop mouse look
let drag = false;
renderer.domElement.addEventListener('pointerdown', () => { drag = true; });
addEventListener('pointerup', () => { drag = false; });
addEventListener('pointermove', (e) => { if (!drag || renderer.xr.isPresenting) return; S.look.yaw -= e.movementX * 0.004; S.look.pitch = Math.max(-1.2, Math.min(1.2, S.look.pitch - e.movementY * 0.004)); });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- XR session ----------
const btnVR = $('btnVR');
async function setupXR() {
  if (!navigator.xr) { btnVR.textContent = 'VR not supported'; return; }
  const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!ok) { btnVR.textContent = 'VR not available (desktop mode)'; return; }
  btnVR.disabled = false;
  btnVR.onclick = async () => {
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      await renderer.xr.setSession(session); sound.start();
      $('ui').style.display = 'none'; S.recenterIn = 20;
      session.addEventListener('end', () => { $('ui').style.display = ''; input.setCockpitDesktop(); });
    } catch (e) { banner('Could not start VR: ' + e.message, '#f88', 6); }
  };
}
setupXR();
$('btnDesktop').onclick = () => { sound.start(); $('ui').style.display = 'none'; };
addEventListener('pointerdown', () => sound.start(), { once: true });
addEventListener('keydown', () => sound.start(), { once: true });

// ---------- main loop ----------
const clock = new THREE.Clock(); let lastCrash = false;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); S.time += dt;
  const xr = renderer.xr.isPresenting;

  flight.step(dt);
  // touchdown / crash banners (events are consumed by Input for haptics, so read before it)
  for (const e of flight.events) {
    if (e.type === 'touchdown') { const fpm = -e.vs * 196.85; banner(`Touchdown ${fpm.toFixed(0)} fpm — ${fpm < 150 ? 'greaser!' : fpm < 350 ? 'good landing' : fpm < 600 ? 'firm' : 'HARD'}`, fpm < 350 ? '#9f9' : fpm < 600 ? '#fd0' : '#f84', 4); }
    if (e.type === 'crash') { banner('CRASHED — ' + e.reason + '. Press A / X (or trigger, or R) to restart on the runway.', '#f55', 600); }
  }
  input.update(dt, S.time, S.view);

  ac.root.position.copy(flight.pos); ac.root.quaternion.copy(flight.q);
  input.st.stickRoll; // visual state lives in input.st
  ac.animate(flight, { stickRoll: input.st.stickRoll, stickPitch: input.st.stickPitch, flapLever: input.st.flapLever, lights: input.st.lights }, S.view, S.time, dt);
  world.update(flight);

  Object.assign(instState, { time: S.time, park: flight.ctl.park, lights: input.st.lights, flaps: flight.ctl.flaps, starting: flight.starting > 0, running: flight.running, view: S.view, radarRange: S.radarRange });
  instruments.update(flight.tel, instState, dt);
  sound.update(flight.tel, flight.running, S.time);

  if (!xr) {
    if (S.view === 'cockpit') { camera.rotation.set(S.look.pitch, S.look.yaw, 0, 'YXZ'); } else { camera.rotation.set(-0.12 + S.look.pitch * 0.5, S.look.yaw * 0.5, 0, 'YXZ'); }
    $('hud').textContent = hudText();
  } else {
    if (S.recenterIn > 0 && --S.recenterIn === 0) input.recenter();
    dmesh.visible = true; dbgT += dt;
    if (dbgT > 0.15 && input.debugText !== dbgLast) { dbgT = 0; dbgLast = input.debugText; dg.fillStyle = 'rgba(0,0,0,0.6)'; dg.fillRect(0, 0, 1024, 96); dg.fillStyle = '#8f8'; dg.font = 'bold 40px monospace'; dg.textAlign = 'center'; dg.textBaseline = 'middle'; dg.fillText(dbgLast, 512, 48); dtex.needsUpdate = true; }
  }

  if (S.bannerT > 0) { S.bannerT -= dt; if (S.bannerT <= 0) { msgEl.style.opacity = 0; bmesh.visible = false; } }
  renderer.render(scene, camera);
});

function hudText() {
  const t = flight.tel;
  return `IAS ${t.ias.toFixed(0)} kt  ALT ${t.altFt.toFixed(0)} ft  VS ${t.vsFpm.toFixed(0)} fpm  HDG ${t.hdg.toFixed(0)}°  THR ${(t.thr * 100).toFixed(0)}%  FLAPS ${[0, 10, 20, 30][flight.ctl.flaps]}°  ` +
    (flight.ctl.park ? 'PARK-BRAKE ' : '') + (t.stallWarn ? 'STALL ' : '') + (t.ilsValid ? `LOC ${t.loc.toFixed(2)} GS ${t.gs_dev.toFixed(2)}` : '');
}
window.__sim = { S, flight, input, instruments, ac, scene, camera, renderer };

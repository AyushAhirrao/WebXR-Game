// Synthesised cockpit audio: engine (pitch follows RPM), wind, tyre rumble, stall horn. No asset files.
export class Sound {
  constructor() { this.ctx = null; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination); this.master = master;
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, freq, q = 0.7) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(master); s.start(); return { f, g }; };
    // engine: two detuned saws through a lowpass + a sub square
    this.eng = ctx.createGain(); this.eng.gain.value = 0; this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 500;
    this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = ctx.createOscillator(); this.o2.type = 'sawtooth'; this.o3 = ctx.createOscillator(); this.o3.type = 'square';
    for (const o of [this.o1, this.o2, this.o3]) { const g = ctx.createGain(); g.gain.value = o === this.o3 ? 0.25 : 0.5; o.connect(g); g.connect(this.engF); o.start(); }
    this.engF.connect(this.eng); this.eng.connect(master);
    this.prop = noise('bandpass', 250, 0.8); this.wind = noise('bandpass', 900, 0.5); this.roll = noise('lowpass', 160, 0.5);
    // stall horn
    this.horn = ctx.createOscillator(); this.horn.type = 'square'; this.horn.frequency.value = 720; this.hornG = ctx.createGain(); this.hornG.gain.value = 0; this.horn.connect(this.hornG); this.hornG.connect(master); this.horn.start();
  }
  update(tel, running, time) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.06);
    const rpm = tel.rpm, hz = Math.max(8, rpm / 60 * 2);
    set(this.o1.frequency, hz); set(this.o2.frequency, hz * 1.007); set(this.o3.frequency, hz * 0.5);
    set(this.engF.frequency, 300 + rpm * 0.35); set(this.eng.gain, rpm > 150 ? 0.16 + 0.34 * tel.thr * (running ? 1 : 0.3) : 0);
    set(this.prop.g.gain, rpm > 300 ? 0.05 + 0.18 * tel.thr : 0); set(this.prop.f.frequency, 150 + rpm * 0.2);
    const v = tel.ias / 100; set(this.wind.g.gain, Math.min(0.45, v * v * 0.25)); set(this.wind.f.frequency, 500 + tel.ias * 14);
    set(this.roll.g.gain, tel.onGround ? Math.min(0.45, tel.gs / 70 * 0.45) : 0);
    set(this.hornG.gain, tel.stallWarn && Math.floor(time * 6) % 3 !== 0 ? 0.12 : 0);
  }
}

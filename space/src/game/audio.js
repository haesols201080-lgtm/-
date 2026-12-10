// Procedural audio: wind, engines, pulse drive, tool beam, footsteps, UI blips and a slow
// generative ambient score. Everything is synthesised with WebAudio (no sound files).
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = 0.8;
    this.musicVol = 0.5;
  }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    let C;
    try { C = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.enabled = false; return; }
    this.ctx = C;
    const out = C.createGain(); out.gain.value = this.master; out.connect(C.destination);
    this.out = out;
    // reverb
    this.verb = C.createConvolver(); this.verb.buffer = this.impulse(3.5, 2.2);
    const verbGain = C.createGain(); verbGain.gain.value = 0.35; this.verb.connect(verbGain); verbGain.connect(out);
    this.noiseBuf = this.makeNoise(4);

    // wind: noise -> bandpass, modulated
    this.wind = this.loop(this.noiseBuf);
    this.windF = C.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.7;
    this.windG = C.createGain(); this.windG.gain.value = 0;
    this.wind.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(out); this.windG.connect(this.verb);

    // engine: detuned saws + noise through lowpass
    this.engG = C.createGain(); this.engG.gain.value = 0;
    this.engF = C.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 400; this.engF.Q.value = 2;
    this.engF.connect(this.engG); this.engG.connect(out);
    this.engO = [55, 55.7, 110.4].map((f) => { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = C.createGain(); g.gain.value = 0.2; o.connect(g); g.connect(this.engF); o.start(); return o; });
    this.engN = this.loop(this.noiseBuf); const eng2 = C.createGain(); eng2.gain.value = 0.5; this.engN.connect(eng2); eng2.connect(this.engF);

    // pulse whine
    this.pulseO = C.createOscillator(); this.pulseO.type = 'sine'; this.pulseO.frequency.value = 180;
    this.pulseG = C.createGain(); this.pulseG.gain.value = 0;
    this.pulseO.connect(this.pulseG); this.pulseG.connect(out); this.pulseG.connect(this.verb); this.pulseO.start();

    // beam
    this.beamO = C.createOscillator(); this.beamO.type = 'square'; this.beamO.frequency.value = 330;
    this.beamLfo = C.createOscillator(); this.beamLfo.frequency.value = 23; const lg = C.createGain(); lg.gain.value = 40; this.beamLfo.connect(lg); lg.connect(this.beamO.frequency);
    this.beamF = C.createBiquadFilter(); this.beamF.type = 'bandpass'; this.beamF.frequency.value = 1400; this.beamF.Q.value = 3;
    this.beamG = C.createGain(); this.beamG.gain.value = 0;
    this.beamO.connect(this.beamF); this.beamF.connect(this.beamG); this.beamG.connect(out);
    this.beamO.start(); this.beamLfo.start();

    // jetpack hiss
    this.jetN = this.loop(this.noiseBuf);
    this.jetF = C.createBiquadFilter(); this.jetF.type = 'highpass'; this.jetF.frequency.value = 1200;
    this.jetG = C.createGain(); this.jetG.gain.value = 0;
    this.jetN.connect(this.jetF); this.jetF.connect(this.jetG); this.jetG.connect(out);

    this.musicG = C.createGain(); this.musicG.gain.value = 0.16 * this.musicVol;
    this.musicG.connect(out); this.musicG.connect(this.verb);
    this.nextChord = C.currentTime + 1;
    this.chordIdx = 0;
  }
  makeNoise(sec) {
    const C = this.ctx, n = C.sampleRate * sec;
    const b = C.createBuffer(1, n, C.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 + w * 0.15; }
    return b;
  }
  impulse(sec, decay) {
    const C = this.ctx, n = C.sampleRate * sec;
    const b = C.createBuffer(2, n, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  loop(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
  set(param, v, t = 0.08) { if (this.ctx) param.setTargetAtTime(v, this.ctx.currentTime, t); }

  // continuous state per frame
  update(st) {
    if (!this.ctx || !this.enabled) return;
    const C = this.ctx;
    this.set(this.windG.gain, Math.min(0.5, st.wind * 0.35), 0.3);
    this.set(this.windF.frequency, 300 + st.wind * 900 + Math.sin(C.currentTime * 0.7) * 120, 0.4);
    this.set(this.engG.gain, st.engine * 0.22, 0.15);
    this.set(this.engF.frequency, 200 + st.engine * 1600 + (st.boost ? 900 : 0), 0.2);
    this.engO.forEach((o, i) => this.set(o.frequency, (i === 2 ? 110 : 55) * (1 + st.engine * 0.8 + (st.boost ? 0.3 : 0)) + i * 0.6, 0.2));
    this.set(this.pulseG.gain, st.pulse * 0.07, 0.3);
    this.set(this.pulseO.frequency, 160 + st.pulse * 260, 0.5);
    this.set(this.beamG.gain, st.beam ? 0.05 : 0, 0.03);
    this.set(this.jetG.gain, st.jet ? 0.07 : 0, 0.05);
    // ambient score: slow chords from a suspended minor scale
    if (st.music && C.currentTime > this.nextChord) {
      const roots = [0, -4, -7, -2, 3, -5];
      const r = roots[this.chordIdx++ % roots.length];
      const base = 110 * Math.pow(2, r / 12);
      const intervals = [0, 7, 14, 15 + (this.chordIdx % 2 ? 2 : 0), 19];
      for (const iv of intervals) this.pad(base * Math.pow(2, iv / 12), 9, 0.08 / intervals.length * 3);
      if (Math.random() < 0.6) this.pad(base * 4 * Math.pow(2, [0, 3, 7, 10, 14][(Math.random() * 5) | 0] / 12), 3, 0.03, 'sine', 0.05);
      this.nextChord = C.currentTime + 7 + Math.random() * 4;
    }
    this.set(this.musicG.gain, st.music ? 0.16 * this.musicVol : 0, 1.5);
  }
  pad(freq, dur, vol, type = 'triangle', attack = 2.5) {
    const C = this.ctx, t = C.currentTime;
    const o = C.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = (Math.random() - 0.5) * 12;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = C.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f); f.connect(g); g.connect(this.musicG);
    o.start(t); o.stop(t + dur + 0.1);
  }
  blip(freq = 880, dur = 0.08, vol = 0.08, type = 'sine', slide = 0) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); g.connect(this.verb);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noiseHit(dur = 0.12, vol = 0.12, freq = 900, q = 1) {
    if (!this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const s = C.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 1;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = C.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out);
    s.start(t, Math.random() * 3); s.stop(t + dur + 0.02);
  }
  step(sprint) { this.noiseHit(0.09, sprint ? 0.09 : 0.06, 300 + Math.random() * 200, 1.4); }
  scan() { this.blip(420, 1.2, 0.09, 'sine', 900); setTimeout(() => this.blip(1320, 0.5, 0.04), 260); }
  pickup() { this.blip(990, 0.09, 0.06); setTimeout(() => this.blip(1480, 0.12, 0.05), 70); }
  warp() { this.blip(80, 4, 0.2, 'sawtooth', 900); this.noiseHit(4, 0.25, 600, 0.4); }
  thud() { this.noiseHit(0.35, 0.3, 120, 0.8); }
  ui() { this.blip(1200, 0.05, 0.035); }
}

// Audio: every sound is designed by hand as a small WebAudio patch
// (oscillators, filtered noise, envelopes).  No sample files are needed,
// which keeps the single-file game small enough for phones.
'use strict';
G.audio = (function () {
  var A = { ctx: null, ready: false, vol: { master: 0.9, sfx: 0.9, amb: 0.8, music: 0.6, voice: 0.85 } };
  var ctx, master, bus = {}, noiseBuf, brownBuf, amb = {}, voiceState = null;

  A.unlock = function () {
    if (A.ready) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = A.ctx = new AC();
    master = ctx.createGain();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    ['sfx', 'amb', 'music', 'voice'].forEach(function (k) { bus[k] = ctx.createGain(); bus[k].connect(master); });
    // white & brown noise buffers (2 s) — raw material for wind, paper, steps
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    brownBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), b = brownBuf.getChannelData(0), last = 0, seed = 1234567;
    for (var i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      var w = seed / 0x3fffffff - 1;
      d[i] = w;
      last = (last + 0.02 * w) / 1.02; b[i] = last * 3.5;
    }
    A.ready = true;
    A.applyVolumes();
    if (A._pendingAmb) { var p = A._pendingAmb; A._pendingAmb = null; A.ambience(p); }
  };
  A.applyVolumes = function () {
    if (!A.ready) return;
    master.gain.value = A.vol.master;
    bus.sfx.gain.value = A.vol.sfx; bus.amb.gain.value = A.vol.amb;
    bus.music.gain.value = A.vol.music; bus.voice.gain.value = A.vol.voice;
  };
  A.now = function () { return ctx ? ctx.currentTime : 0; };

  // ------------------------------------------------------------ primitives
  function noise(t, dur, brown) {
    var s = ctx.createBufferSource();
    s.buffer = brown ? brownBuf : noiseBuf; s.loop = true;
    s.loopStart = 0; s.loopEnd = 2;
    s.start(t, (t * 7.3) % 1.9); s.stop(t + dur + 0.05);
    return s;
  }
  function osc(type, f, t, dur) {
    var o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    o.start(t); o.stop(t + dur + 0.05); return o;
  }
  function filt(type, f, q) { var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q !== undefined) n.Q.value = q; return n; }
  function gain(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  // attack-decay envelope on a gain node
  function env(g, t, a, peak, d, sustainLvl, rel) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (sustainLvl !== undefined) {
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainLvl), t + a + d);
      if (rel) g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + rel);
    } else g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function chain() { for (var i = 0; i < arguments.length - 1; i++) arguments[i].connect(arguments[i + 1]); return arguments[arguments.length - 1]; }
  function out(k) { return bus[k || 'sfx']; }

  // ------------------------------------------------------------ sound designs
  var S = {};
  // footsteps per floor material
  var STEP = { pave: [900, 1.2, 0.05, 0.22], tile: [1600, 2.2, 0.035, 0.18], wood: [380, 1.4, 0.06, 0.26],
    stair: [520, 1.1, 0.07, 0.3], lino: [1100, 1.6, 0.03, 0.14], concrete: [700, 1.3, 0.05, 0.2], rubble: [1300, 0.8, 0.07, 0.24] };
  S.step = function (t, o) {
    var p = STEP[o.surface] || STEP.pave, pitch = o.alt ? 1.08 : 0.94;
    var n = noise(t, 0.15), f = filt('bandpass', p[0] * pitch, p[1]), g = gain(0);
    env(g, t, 0.004, p[3] * (o.v || 1), p[2] * 2.2);
    chain(n, f, g, out());
    var th = osc('sine', 90 * pitch, t, 0.08), tg = gain(0); env(tg, t, 0.002, 0.18 * (o.v || 1), 0.05);
    chain(th, tg, out());
  };
  S.clock = function (t, o) { // church clock bell, one stroke
    var base = o.f || 196;
    [[1, 0.5, 3.6], [2.0, 0.28, 2.6], [2.4, 0.2, 2.2], [3.0, 0.14, 1.8], [4.2, 0.09, 1.3], [5.4, 0.06, 1.0], [0.5, 0.22, 4.2]].forEach(function (h) {
      var o2 = osc('sine', base * h[0], t, h[2]), g = gain(0); env(g, t, 0.006, h[1] * (o.v || 0.5), h[2]);
      chain(o2, g, out(o.bus || 'amb'));
    });
    var n = noise(t, 0.05), f = filt('bandpass', 2400, 1), g2 = gain(0); env(g2, t, 0.001, 0.1, 0.04); chain(n, f, g2, out(o.bus || 'amb'));
  };
  S.doorGlass = function (t) {
    var n = noise(t, 0.4), f = filt('lowpass', 600), g = gain(0); env(g, t, 0.01, 0.4, 0.25); chain(n, f, g, out());
    [2630, 3170, 4020].forEach(function (fr, i) {
      var o = osc('sine', fr, t + 0.02 + i * 0.015, 0.4), gg = gain(0); env(gg, t + 0.02 + i * 0.015, 0.002, 0.05, 0.35); chain(o, gg, out());
    });
  };
  S.creak = function (t, o) {
    var dur = o.dur || 0.6, s = osc('sawtooth', o.f || 140, t, dur);
    s.frequency.setValueAtTime(o.f || 140, t);
    s.frequency.linearRampToValueAtTime((o.f || 140) * (o.up ? 1.6 : 0.7), t + dur);
    var f = filt('bandpass', 1200, 6), g = gain(0); env(g, t, 0.05, 0.1 * (o.v || 1), dur, 0.05, 0.1);
    chain(s, f, g, out());
  };
  S.thud = function (t, o) {
    var s = osc('sine', o.f || 70, t, 0.3); s.frequency.exponentialRampToValueAtTime((o.f || 70) * 0.5, t + 0.25);
    var g = gain(0); env(g, t, 0.003, 0.6 * (o.v || 1), 0.25); chain(s, g, out());
    var n = noise(t, 0.12), f = filt('lowpass', o.lp || 900), g2 = gain(0); env(g2, t, 0.002, 0.35 * (o.v || 1), 0.08); chain(n, f, g2, out());
  };
  S.knock = function (t, o) {
    for (var i = 0; i < (o.n || 3); i++) {
      var tt = t + i * (o.gap || 0.24);
      S.thud(tt, { f: 110, v: 0.9, lp: 1400 });
      var n = noise(tt, 0.06), f = filt('bandpass', 700, 3), g = gain(0); env(g, tt, 0.001, 0.5, 0.06); chain(n, f, g, out());
    }
  };
  S.click = function (t, o) {
    var n = noise(t, 0.03), f = filt('highpass', o.f || 2500), g = gain(0); env(g, t, 0.001, o.v || 0.25, 0.025); chain(n, f, g, out());
  };
  S.clunk = function (t) { S.thud(t, { f: 55, v: 0.7, lp: 400 }); S.click(t + 0.01, { f: 1200, v: 0.3 }); };
  S.drawer = function (t, o) { // wooden drawer sliding
    var dur = 0.32, n = noise(t, dur), f = filt('bandpass', o.close ? 500 : 650, 1.2), g = gain(0);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.05); g.gain.linearRampToValueAtTime(0.18, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    chain(n, f, g, out());
    if (o.close) S.thud(t + dur - 0.02, { f: 90, v: 0.5, lp: 700 }); else S.click(t + dur - 0.03, { f: 900, v: 0.2 });
  };
  S.cupboard = function (t, o) { S.creak(t, { f: o.close ? 180 : 120, dur: 0.45, up: !o.close, v: 0.8 }); if (o.close) S.thud(t + 0.4, { f: 100, v: 0.4 }); };
  S.clink = function (t, o) {
    [o.f || 2100, (o.f || 2100) * 1.51, (o.f || 2100) * 2.3].forEach(function (fr, i) {
      var s = osc('sine', fr, t, 0.5), g = gain(0); env(g, t, 0.001, [0.12, 0.06, 0.03][i] * (o.v || 1), 0.4); chain(s, g, out());
    });
  };
  S.pour = function (t, o) {
    var dur = o.dur || 1.2, n = noise(t, dur), f = filt('bandpass', 900, 8), g = gain(0);
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.1); g.gain.setValueAtTime(0.35, t + dur - 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var lfo = osc('sine', 9, t, dur), lg = gain(300); chain(lfo, lg); lg.connect(f.frequency);
    chain(n, f, g, out());
  };
  S.gulp = function (t) {
    for (var i = 0; i < 3; i++) {
      var tt = t + i * 0.32, s = osc('sine', 160, tt, 0.15); s.frequency.exponentialRampToValueAtTime(80, tt + 0.12);
      var g = gain(0); env(g, tt, 0.01, 0.4, 0.12); chain(s, g, out());
    }
  };
  S.cough = function (t, o) {
    for (var i = 0; i < (o.n || 2); i++) {
      var tt = t + i * 0.28, n = noise(tt, 0.25), f = filt('bandpass', 700, 1.4), g = gain(0); env(g, tt, 0.01, 0.4, 0.2); chain(n, f, g, out());
      var v = osc('sawtooth', 120, tt, 0.15), vf = filt('lowpass', 500), vg = gain(0); env(vg, tt, 0.01, 0.12, 0.12); chain(v, vf, vg, out());
    }
  };
  S.match = function (t) {
    var n = noise(t, 0.15), f = filt('highpass', 2000), g = gain(0); env(g, t, 0.002, 0.4, 0.12); chain(n, f, g, out());
    var n2 = noise(t + 0.08, 0.8), f2 = filt('bandpass', 1400, 0.8), g2 = gain(0); env(g2, t + 0.08, 0.05, 0.12, 0.7); chain(n2, f2, g2, out());
  };
  S.patter = function (t) { for (var i = 0; i < 6; i++) S.click(t + i * 0.035 + (i % 2) * 0.01, { f: 3000, v: 0.08 }); };
  S.paper = function (t, o) {
    var dur = o.dur || 0.35, n = noise(t, dur), f = filt('highpass', 1800), f2 = filt('peaking', 4000), g = gain(0);
    f2.gain.value = 6; env(g, t, 0.02, 0.22 * (o.v || 1), dur);
    chain(n, f, f2, g, out());
  };
  S.page = function (t) { S.paper(t, { dur: 0.25, v: 0.8 }); S.paper(t + 0.15, { dur: 0.2, v: 0.5 }); };
  S.pen = function (t, o) { // nib on paper: short scratchy bursts
    var n = noise(t, 0.08), f = filt('bandpass', o.f || 5200, 4), g = gain(0); env(g, t, 0.003, 0.06 * (o.v || 1), 0.05); chain(n, f, g, out());
  };
  S.dip = function (t) { S.clink(t, { f: 2600, v: 0.5 }); var s = osc('sine', 900, t + 0.18, 0.08); s.frequency.exponentialRampToValueAtTime(1600, t + 0.24); var g = gain(0); env(g, t + 0.18, 0.003, 0.08, 0.07); chain(s, g, out()); };
  S.cork = function (t) { var s = osc('sine', 500, t, 0.08); s.frequency.exponentialRampToValueAtTime(220, t + 0.06); var g = gain(0); env(g, t, 0.001, 0.4, 0.06); chain(s, g, out()); };
  S.ui = function (t, o) {
    var f0 = { move: 1300, ok: 900, back: 600, open: 700, close: 500, deny: 220 }[o.k || 'move'];
    var s = osc(o.k === 'deny' ? 'square' : 'triangle', f0, t, 0.1), g = gain(0), lp = filt('lowpass', 2500);
    if (o.k === 'ok' || o.k === 'open') s.frequency.linearRampToValueAtTime(f0 * 1.5, t + 0.05);
    env(g, t, 0.003, o.k === 'move' ? 0.05 : 0.09, 0.07); chain(s, lp, g, out());
  };
  S.blip = function (t, o) { var s = osc('triangle', o.f || 520, t, 0.04), g = gain(0); env(g, t, 0.002, 0.025, 0.03); chain(s, g, out()); };
  S.switch = function (t) { S.click(t, { f: 1500, v: 0.4 }); S.thud(t, { f: 160, v: 0.25, lp: 1500 }); };
  S.heart = function (t, o) { [0, 0.18].forEach(function (d, i) { var s = osc('sine', 52, t + d, 0.2), g = gain(0); env(g, t + d, 0.01, (i ? 0.35 : 0.5) * (o.v || 1), 0.16); chain(s, g, out()); }); };
  S.chair = function (t, o) { // chair dragged over a floor
    var dur = o.dur || 0.5, n = noise(t, dur), f = filt('bandpass', 380, 3), g = gain(0);
    var s = osc('sawtooth', 70, t, dur); s.frequency.linearRampToValueAtTime(95, t + dur);
    var sf = filt('bandpass', 300, 5), sg = gain(0);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * (o.v || 1), t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    sg.gain.setValueAtTime(0.0001, t); sg.gain.linearRampToValueAtTime(0.05 * (o.v || 1), t + 0.05); sg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    chain(n, f, g, out()); chain(s, sf, sg, out());
  };
  S.tube = function (t) { // pneumatic tube: whoosh then clunk
    var n = noise(t, 0.7), f = filt('bandpass', 400, 1.5), g = gain(0);
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    chain(n, f, g, out()); S.thud(t + 0.6, { f: 140, v: 0.35, lp: 1200 });
  };
  S.dictionary = function (t) { S.thud(t, { f: 90, v: 0.8, lp: 2000 }); S.paper(t + 0.01, { dur: 0.2, v: 0.6 }); };
  S.sheep = function (t, o) { // bleating voice, Goldstein's voice dissolving
    var dur = o.dur || 1.0, s = osc('sawtooth', 330, t, dur), vib = osc('sine', 7, t, dur), vg = gain(30);
    chain(vib, vg); vg.connect(s.frequency);
    var f1 = filt('bandpass', 700, 6), f2 = filt('bandpass', 1500, 8), g = gain(0);
    env(g, t, 0.05, 0.18 * (o.v || 1), dur, 0.1, 0.2);
    s.connect(f1); s.connect(f2); f1.connect(g); f2.connect(g); g.connect(out(o.bus || 'voice'));
  };
  S.gun = function (t, o) {
    for (var i = 0; i < (o.n || 6); i++) {
      var tt = t + i * 0.09, n = noise(tt, 0.1), f = filt('lowpass', 2200), g = gain(0); env(g, tt, 0.001, 0.4, 0.08); chain(n, f, g, out('voice'));
      S.thud(tt, { f: 60, v: 0.4, lp: 300 });
    }
  };
  S.grind = function (t, o) { // the Hate's opening: a machine running without oil
    var dur = o.dur || 3;
    [97, 103.5, 151, 211].forEach(function (fr, i) {
      var s = osc('sawtooth', fr, t, dur), lfo = osc('square', 5 + i * 1.7, t, dur), lg = gain(fr * 0.18);
      chain(lfo, lg); lg.connect(s.frequency);
      var f = filt('bandpass', 900 + i * 600, 7), g = gain(0);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.3); g.gain.setValueAtTime(0.12, t + dur - 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      chain(s, f, g, out('voice'));
    });
    var n = noise(t, dur), nf = filt('bandpass', 3200, 10), ng = gain(0);
    ng.gain.setValueAtTime(0.0001, t); ng.gain.linearRampToValueAtTime(0.25, t + 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    chain(n, nf, ng, out('voice'));
  };
  S.roar = function (t, o) { // a room full of people shouting
    var dur = o.dur || 2;
    [[350, 2], [700, 3], [1300, 4]].forEach(function (b, i) {
      var n = noise(t, dur, i === 0), f = filt('bandpass', b[0], b[1]), g = gain(0);
      var lfo = osc('sine', 3 + i * 1.3, t, dur), lg = gain(0.06); chain(lfo, lg); lg.connect(g.gain);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18 * (o.v || 1), t + (o.a || 0.4)); g.gain.setValueAtTime(0.18 * (o.v || 1), t + dur - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      chain(n, f, g, out());
    });
  };
  S.chant = function (t, o) { // one deep 'B..B' from many throats
    var v = o.v || 1;
    [0, 0.62].forEach(function (d) {
      [82, 87, 98, 110, 123, 73].forEach(function (fr, i) {
        var tt = t + d + i * 0.012, s = osc('sawtooth', fr, tt, 0.5);
        var f1 = filt('bandpass', 280, 4), f2 = filt('bandpass', 2300, 9), g = gain(0);
        env(g, tt, 0.04, 0.07 * v, 0.42);
        s.connect(f1); s.connect(f2); f1.connect(g); f2.connect(g); g.connect(out());
      });
      var n = noise(t + d, 0.06), nf = filt('lowpass', 500), ng = gain(0); env(ng, t + d, 0.002, 0.3 * v, 0.05); chain(n, nf, ng, out());
    });
  };
  S.shout = function (t, o) { // single angry syllable ("Swine!")
    var s = osc('sawtooth', o.f || 210, t, 0.4); s.frequency.linearRampToValueAtTime((o.f || 210) * 0.8, t + 0.35);
    var f1 = filt('bandpass', o.f1 || 750, 5), f2 = filt('bandpass', o.f2 || 1800, 7), g = gain(0);
    env(g, t, 0.02, 0.14 * (o.v || 1), 0.3);
    s.connect(f1); s.connect(f2); f1.connect(g); f2.connect(g); g.connect(out());
    var n = noise(t, 0.08), nf = filt('highpass', 3000), ng = gain(0); env(ng, t, 0.002, 0.12, 0.06); chain(n, nf, ng, out());
  };
  S.helicopter = function (t, o) { // a police patrol skimming between the roofs
    var dur = o.dur || 7, n = noise(t, dur, true), f = filt('lowpass', 500), g = gain(0), chop = gain(0);
    var lfo = osc('square', 13, t, dur), lg = gain(0.5); chain(lfo, lg); lg.connect(chop.gain);
    chop.gain.value = 0.5;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5 * (o.v || 1), t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    chain(n, f, chop, g, out('amb'));
  };
  S.static = function (t, o) { var n = noise(t, o.dur || 0.3), f = filt('highpass', 1500), g = gain(0); env(g, t, 0.005, 0.12 * (o.v || 1), o.dur || 0.3); chain(n, f, g, out('voice')); };
  S.pipe = function (t) { [0, 0.3, 0.42].forEach(function (d) { S.thud(t + d, { f: 230, v: 0.12, lp: 2500 }); S.clink(t + d, { f: 900, v: 0.15 }); }); };
  S.wind = function (t, o) { var dur = o.dur || 2.5, n = noise(t, dur), f = filt('bandpass', 500, 2), g = gain(0); f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + dur * 0.5); f.frequency.linearRampToValueAtTime(400, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.25 * (o.v || 1), t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); chain(n, f, g, out('amb')); };
  // creatures [보충]: a pigeon's coo, wings clattering up, a hen, a duck
  S.coo = function (t, o) {
    [0, 0.32].forEach(function (d, i) {
      var s = osc('sine', 300, t + d, 0.34); s.frequency.setValueAtTime(290, t + d); s.frequency.linearRampToValueAtTime(i ? 250 : 330, t + d + 0.14); s.frequency.linearRampToValueAtTime(270, t + d + 0.3);
      var trem = osc('sine', 28, t + d, 0.34), tg = gain(0.5), g = gain(0); chain(trem, tg); tg.connect(g.gain);
      env(g, t + d, 0.04, 0.16 * (o.v || 1), 0.28); var f = filt('lowpass', 900); chain(s, f, g, out('amb'));
    });
  };
  S.flap = function (t, o) {
    for (var i = 0; i < 9; i++) {
      var tt = t + i * 0.055 + (i % 3) * 0.01, n = noise(tt, 0.05), f = filt('bandpass', 1100 + (i % 4) * 250, 1.2), g = gain(0);
      env(g, tt, 0.003, 0.22 * (o.v || 1) * (1 - i / 12), 0.045); chain(n, f, g, out('amb'));
    }
  };
  S.cluck = function (t, o) {
    [0, 0.13, 0.24].forEach(function (d) {
      var s = osc('square', 520, t + d, 0.08); s.frequency.exponentialRampToValueAtTime(380, t + d + 0.07);
      var f = filt('bandpass', 1300, 3), g = gain(0); env(g, t + d, 0.004, 0.08 * (o.v || 1), 0.07); chain(s, f, g, out('amb'));
    });
  };
  S.quack = function (t, o) {
    [0, 0.2].forEach(function (d) {
      var s = osc('sawtooth', 420, t + d, 0.15); s.frequency.linearRampToValueAtTime(340, t + d + 0.13);
      var f = filt('bandpass', 1000, 4), g = gain(0); env(g, t + d, 0.01, 0.1 * (o.v || 1), 0.13); chain(s, f, g, out('amb'));
    });
  };
  S.splash = function (t, o) { var n = noise(t, 0.2), f = filt('bandpass', 1800, 1.4), g = gain(0); env(g, t, 0.005, 0.25 * (o.v || 1), 0.16); chain(n, f, g, out('amb')); };
  // a baby crying behind a door: a wavering wail through the wood
  S.cry = function (t, o) {
    var dur = o.dur || 1.1, s = osc('sawtooth', 430, t, dur), g = gain(0), f1 = filt('bandpass', 1100, 3), lp = filt('lowpass', o.lp || 900);
    s.frequency.setValueAtTime(400, t); s.frequency.linearRampToValueAtTime(520, t + dur * 0.3); s.frequency.linearRampToValueAtTime(380, t + dur);
    var vib = osc('sine', 7, t, dur), vg = gain(18); vib.connect(vg); vg.connect(s.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12 * (o.v || 1), t + 0.08); g.gain.linearRampToValueAtTime(0.09 * (o.v || 1), t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    chain(s, f1, lp, g, out('amb'));
  };
  // a stiff broom drawn across paving stones
  S.sweep = function (t, o) {
    var n = noise(t, 0.35), f = filt('bandpass', 2600, 0.8), g = gain(0);
    f.frequency.setValueAtTime(3200, t); f.frequency.linearRampToValueAtTime(1600, t + 0.3);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * (o.v || 1), t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    chain(n, f, g, out('amb'));
  };
  S.flap = function (t) { for (var i = 0; i < 4; i++) S.paper(t + i * 0.09, { dur: 0.08, v: 0.5 }); };

  A.play = function (name, o) {
    if (!A.ready || !S[name]) return;
    o = o || {};
    try { S[name](ctx.currentTime + (o.delay || 0), o); } catch (e) { console.warn(e); }
  };

  // ------------------------------------------------------------ ambience beds
  // Continuous beds are hand-mixed per place; they cross-fade on map change.
  var BEDS = {
    street: [{ n: 1, type: 'bandpass', f: 480, q: 0.9, v: 0.16, lfo: 0.13, lfoD: 0.12, sweep: 260 }, { n: 1, brown: 1, type: 'lowpass', f: 140, v: 0.22 }],
    hall: [{ n: 1, brown: 1, type: 'lowpass', f: 180, v: 0.15 }, { n: 1, type: 'bandpass', f: 380, q: 1.5, v: 0.03, lfo: 0.09, lfoD: 0.03 }],
    stairs: [{ n: 1, brown: 1, type: 'lowpass', f: 160, v: 0.14 }, { n: 1, type: 'bandpass', f: 420, q: 1.2, v: 0.035, lfo: 0.07, lfoD: 0.03 }],
    flat: [{ n: 1, brown: 1, type: 'lowpass', f: 120, v: 0.12 }, { n: 1, type: 'bandpass', f: 600, q: 1.4, v: 0.025, lfo: 0.11, lfoD: 0.02, sweep: 120 }],
    records: [{ n: 1, brown: 1, type: 'lowpass', f: 220, v: 0.14 }, { n: 1, type: 'bandpass', f: 1100, q: 0.7, v: 0.035, lfo: 0.4, lfoD: 0.02 }],
    silence: [],
  };
  A.ambience = function (name) {
    if (!A.ready) { A._pendingAmb = name; return; }
    if (amb.name === name) return;
    var t = ctx.currentTime;
    if (amb.nodes) {
      var old = amb.nodes;
      old.forEach(function (n) { n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(n.g.gain.value, t); n.g.gain.linearRampToValueAtTime(0.0001, t + 1.2); n.src.stop(t + 1.3); if (n.lfo) n.lfo.stop(t + 1.3); });
    }
    amb.name = name;
    amb.nodes = (BEDS[name] || []).map(function (L) {
      var src = ctx.createBufferSource(); src.buffer = L.brown ? brownBuf : noiseBuf; src.loop = true; src.start(t, (L.f % 1.7));
      var f = filt(L.type, L.f, L.q), g = gain(0); g.gain.linearRampToValueAtTime(L.v, t + 1.5);
      var node = { src: src, g: g, f: f };
      if (L.lfo) {
        var lfo = ctx.createOscillator(); lfo.frequency.value = L.lfo; var lg = gain(L.lfoD); lfo.connect(lg); lg.connect(g.gain); lfo.start(t); node.lfo = lfo;
        if (L.sweep) { var lg2 = gain(L.sweep); lfo.connect(lg2); lg2.connect(f.frequency); }
      }
      chain(src, f, g, bus.amb);
      return node;
    });
  };

  // ------------------------------------------------------------ telescreen voice
  // A tinny announcer whose babble follows the vowels of the Korean subtitle
  // actually on screen: each Hangul syllable becomes one voiced syllable with
  // formants chosen from its medial vowel.
  var VOWEL_F = [[800, 1200], [700, 1800], [650, 1300], [600, 1900], [500, 1000], [480, 1850], [450, 1100], [420, 1950],
    [400, 800], [600, 1300], [650, 1800], [450, 1900], [380, 850], [300, 900], [500, 1300], [400, 1900], [330, 2000], [300, 750],
    [350, 1500], [330, 1700], [280, 2300]];
  A.speak = function (text, o) {
    if (!A.ready) return 0;
    o = o || {};
    var t = ctx.currentTime + 0.05, base = o.pitch || 118, rate = o.rate || 0.105, vol = o.v || 1;
    var dest = gain(1);
    var hp = filt('highpass', o.hp || 320), lp = filt('lowpass', o.lp || 3200), shp = ctx.createWaveShaper();
    var curve = new Float32Array(256); for (var i = 0; i < 256; i++) { var x = i / 128 - 1; curve[i] = Math.tanh(x * 2.2); } shp.curve = curve;
    chain(dest, shp, hp, lp, out('voice'));
    var T = t, syll = 0;
    for (var k = 0; k < text.length; k++) {
      var ch = text.charCodeAt(k);
      if (ch === 32) { T += rate * 0.9; continue; }
      if (ch === 44 || ch === 46 || ch === 8212 || ch === 8230) { T += rate * 3; continue; }
      var fr;
      if (ch >= 0xAC00 && ch <= 0xD7A3) { var v = Math.floor(((ch - 0xAC00) % 588) / 28); fr = VOWEL_F[v]; }
      else if (ch >= 48 && ch <= 57) fr = VOWEL_F[(ch - 48) * 2 % 21];
      else continue;
      var d = rate * (o.slow ? 1.3 : 1);
      var s = osc(o.wave || 'sawtooth', base, T, d + 0.04);
      var into = (syll % 7 === 0) ? 1.12 : (syll % 3 === 0 ? 0.96 : 1.03);
      s.frequency.setValueAtTime(base * into, T); s.frequency.linearRampToValueAtTime(base * into * 0.94, T + d);
      var f1 = filt('bandpass', fr[0], 5), f2 = filt('bandpass', fr[1], 8), g = gain(0);
      env(g, T, 0.012, 0.22 * vol, d, 0.05, 0.03);
      s.connect(f1); s.connect(f2); f1.connect(g); f2.connect(g); g.connect(dest);
      T += d; syll++;
    }
    return T - t;
  };

  // ------------------------------------------------------------ music
  // Short hand-composed cues.  Notes: [semitone from A4, beats], null = rest.
  var SONGS = {
    // the strident military march the telescreen switches to
    march: { bpm: 112, wave: 'square', lp: 1600, v: 0.06, drum: true, loop: true,
      notes: [[-2, .5], [-2, .25], [-2, .25], [3, 1], [3, .5], [5, .5], [7, 1], [3, 1], [5, .5], [3, .5], [2, .5], [0, .5], [-2, 1.5], [null, .5],
        [-2, .5], [-2, .25], [-2, .25], [3, 1], [5, .5], [7, .5], [8, 1], [7, .5], [5, .5], [3, 1], [2, .5], [3, .5], [5, 1.5], [null, .5],
        [7, .5], [7, .25], [7, .25], [8, 1], [7, .5], [5, .5], [3, 1], [2, 1], [0, .5], [2, .5], [3, .5], [-2, .5], [3, 2]] },
    // brass fanfare when the face of Big Brother fills the screen
    fanfare: { bpm: 72, wave: 'sawtooth', lp: 1300, v: 0.07, loop: false,
      notes: [[-9, 1], [-2, 1], [3, 2], [3, .5], [5, .5], [7, 1], [8, 1], [7, 2], [3, 3]] },
  };
  var musicNodes = null;
  A.music = function (name) {
    A.stopMusic();
    if (!A.ready || !SONGS[name]) return;
    var song = SONGS[name], t0 = ctx.currentTime + 0.1, beat = 60 / song.bpm;
    var g = gain(1), lp = filt('lowpass', song.lp); chain(lp, g, bus.music);
    musicNodes = { g: g, stopAt: 0, name: name };
    function schedule(start) {
      var t = start;
      song.notes.forEach(function (n, i) {
        var d = n[1] * beat;
        if (n[0] !== null) {
          var f = 440 * Math.pow(2, n[0] / 12);
          [1, 0.5, 1.005].forEach(function (mul, j) {
            var o = osc(song.wave, f * mul, t, d), ng = gain(0);
            env(ng, t, 0.02, song.v * [1, 0.6, 0.5][j], d * 0.9, song.v * 0.5, 0.05);
            chain(o, ng, lp);
          });
        }
        if (song.drum && i % 2 === 0) {
          var n2 = noise(t, 0.12), nf = filt('bandpass', 1800, 0.8), g2 = gain(0); env(g2, t, 0.002, 0.08, 0.1); chain(n2, nf, g2, lp);
          var k = osc('sine', 90, t, 0.15); k.frequency.exponentialRampToValueAtTime(45, t + 0.12); var kg = gain(0); env(kg, t, 0.002, 0.2, 0.12); chain(k, kg, g);
        }
        t += d;
      });
      return t;
    }
    var end = schedule(t0);
    if (song.loop) {
      musicNodes.timer = setInterval(function () {
        if (!musicNodes) return;
        if (ctx.currentTime > end - 2) end = schedule(end);
      }, 500);
    }
  };
  A.stopMusic = function (fade) {
    if (!musicNodes) return;
    var m = musicNodes; musicNodes = null;
    if (m.timer) clearInterval(m.timer);
    var t = ctx.currentTime;
    m.g.gain.setValueAtTime(m.g.gain.value, t);
    m.g.gain.linearRampToValueAtTime(0.0001, t + (fade || 0.4));
    setTimeout(function () { try { m.g.disconnect(); } catch (e) {} }, (fade || 0.4) * 1000 + 200);
  };
  A.musicVolume = function (v, fade) { if (musicNodes) { var t = ctx.currentTime; musicNodes.g.gain.setValueAtTime(musicNodes.g.gain.value, t); musicNodes.g.gain.linearRampToValueAtTime(v, t + (fade || 0.3)); } };
  A.voiceBus = function (v, fade) { if (!A.ready) return; var t = ctx.currentTime; bus.voice.gain.setValueAtTime(bus.voice.gain.value, t); bus.voice.gain.linearRampToValueAtTime(v * A.vol.voice, t + (fade || 0.2)); };
  A.ambVolume = function (v, fade) { if (!A.ready) return; var t = ctx.currentTime; bus.amb.gain.setValueAtTime(bus.amb.gain.value, t); bus.amb.gain.linearRampToValueAtTime(v * A.vol.amb, t + (fade || 0.5)); };
  return A;
})();

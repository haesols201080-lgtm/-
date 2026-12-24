/* 배경음악: 곡마다 직접 쓴 가락을 브라우저가 그 자리에서 연주함 (음원 파일 없음) */
(function () {
  'use strict';
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10], HAR = [0, 2, 3, 5, 7, 8, 11], DOR = [0, 2, 3, 5, 7, 9, 10], PHD = [0, 1, 4, 5, 7, 8, 10];
  // mel: '음계 번호:길이(8분음표)' · 마디마다 | · - 는 쉼표
  const SONG = {
    town: { bpm: 106, root: 60, sc: MAJ, ch: [0, 5, 3, 4, 0, 5, 3, 0], lead: 'pluck', arp: 'pizz', pad: 0.5, drum: 'folk', bass: 'walk',
      mel: '4:2 2:1 4:1 7:2 4:2|5:2 4:1 2:1 4:4|3:2 5:1 7:1 5:2 3:2|4:3 1:1 4:4|4:2 2:1 4:1 7:2 8:2|9:2 7:1 5:1 7:4|8:1 7:1 5:2 4:1 3:1 1:2|0:6 -:2' },
    wild: { bpm: 78, root: 55, sc: MAJ, ch: [0, 3, 0, 3, 5, 4, 3, 0], lead: 'flute', arp: 'harp', pad: 0.9, drum: '', bass: 'long', up: 12,
      mel: '4:4 2:4|5:6 -:2|4:3 7:1 4:4|3:6 -:2|5:4 7:4|8:3 7:1 4:4|5:2 3:2 5:4|4:6 -:2' },
    forest: { bpm: 88, root: 55, sc: MAJ, ch: [0, 3, 0, 4, 5, 3, 4, 0], lead: 'flute', arp: 'harp', pad: 0.8, drum: 'shaker', bass: 'long', up: 12,
      mel: '2:3 4:1 7:4|5:3 4:1 3:4|2:3 4:1 8:3 7:1|4:6 -:2|5:3 7:1 9:4|8:3 7:1 5:4|4:2 3:2 1:2 4:2|0:6 -:2' },
    desert: { bpm: 98, root: 52, sc: PHD, ch: [0, 1, 0, 6, 0, 1, 6, 0], lead: 'oud', arp: '', pad: 0.45, drum: 'frame', bass: 'drone', up: 12,
      mel: '4:2 5:1 4:1 3:1 2:1 1:2|2:3 1:1 0:4|4:1 5:1 7:2 5:1 4:1 3:2|2:1 3:1 2:1 1:1 0:4|7:2 8:1 7:1 5:2 4:2|5:1 4:1 3:1 2:1 3:4|1:1 2:1 3:1 1:1 2:1 1:1 -1:2|0:6 -:2' },
    snow: { bpm: 70, root: 57, sc: MIN, ch: [0, 5, 2, 6, 0, 5, 3, 4], lead: 'bell', arp: 'harp', pad: 1, drum: '', bass: 'long', up: 12,
      mel: '4:4 7:2 6:2|5:6 4:2|2:4 4:2 6:2|5:4 4:4|4:4 7:2 9:2|8:3 7:1 5:4|3:2 4:2 5:2 7:2|4:8' },
    lab: { bpm: 112, root: 50, sc: DOR, ch: [0, 0, 3, 3, 0, 0, 6, 3], lead: 'synth', arp: 'seq', pad: 0.7, drum: 'tick', bass: 'pulse', up: 12,
      mel: '0:3 4:3 2:2|-:4 3:2 4:2|3:3 7:3 5:2|-:8|0:3 4:3 6:2|7:4 4:4|6:3 4:3 3:2|1:6 -:2' },
    beach: { bpm: 104, root: 53, sc: MAJ, ch: [0, 4, 5, 3, 0, 4, 3, 4], lead: 'mar', arp: 'uke', pad: 0.35, drum: 'beach', bass: 'walk', up: 12,
      mel: '4:1 5:1 4:1 2:1 -:1 2:1 4:2|1:3 2:1 4:4|5:1 7:1 5:1 4:1 -:1 4:1 5:2|3:6 -:2|4:1 5:1 4:1 2:1 -:1 4:1 7:2|8:3 7:1 4:4|5:2 4:1 3:1 5:2 4:1 3:1|1:4 4:4' },
    swamp: { bpm: 84, root: 48, sc: HAR, ch: [0, 0, 3, 0, 5, 4, 0, 4], lead: 'reed', arp: 'pizz', pad: 0.6, drum: 'swamp', bass: 'walk', up: 12,
      mel: '0:2 2:1 1:1 0:2 -1:2|0:6 -:2|3:2 5:1 4:1 3:2 2:2|0:6 -:2|5:2 4:1 5:1 7:4|6:2 4:2 1:4|0:1 1:1 2:1 3:1 4:2 2:2|4:6 -:2' },
    city: { bpm: 114, root: 57, sc: MIN, ch: [5, 6, 0, 0, 5, 6, 2, 4], lead: 'synth', arp: 'seq', pad: 0.8, drum: 'house', bass: 'pulse', up: 12,
      mel: '7:3 6:1 4:4|8:3 7:1 6:4|4:2 7:2 9:3 8:1|7:6 -:2|9:3 7:1 5:4|8:3 6:1 4:4|6:2 4:2 2:2 4:2|8:3 6:1 4:4' },
    station: { bpm: 84, root: 51, sc: MAJ, ch: [0, 4, 5, 2, 3, 0, 3, 4], lead: 'ep', arp: 'harp', pad: 0.7, drum: 'brush', bass: 'long', up: 12,
      mel: '4:2 2:2 7:3 6:1|4:6 -:2|5:2 4:2 7:3 5:1|4:6 -:2|3:2 4:1 5:1 7:2 9:2|7:3 4:1 2:4|3:2 5:2 4:2 1:2|4:4 -:4' },
    park: { bpm: 132, root: 60, sc: MAJ, ch: [0, 4, 0, 4, 3, 0, 4, 0], lead: 'reed', arp: 'pizz', pad: 0.4, drum: 'folk', bass: 'walk', up: 12,
      mel: '4:1 5:1 4:1 2:1 4:2 7:2|6:1 7:1 6:1 4:1 6:2 8:2|4:1 5:1 4:1 2:1 4:2 7:2|8:2 6:2 4:4|5:1 7:1 5:1 3:1 5:2 8:2|7:1 5:1 4:1 2:1 4:4|6:2 4:1 6:1 8:2 6:2|7:4 -:4' },
    dance: { bpm: 128, root: 57, sc: MIN, ch: [0, 5, 2, 6, 0, 5, 3, 4], lead: 'synth', arp: 'seq', pad: 0.5, drum: 'house', bass: 'pulse', up: 12,
      mel: '0:1 0:1 4:2 3:1 2:1 0:2|5:1 5:1 7:2 5:1 4:1 2:2|2:1 2:1 6:2 4:1 3:1 2:2|1:2 3:2 6:4|0:1 0:1 4:2 3:1 2:1 4:2|7:3 5:1 4:2 2:2|3:1 3:1 5:2 7:2 5:2|6:4 4:4' },
    boss: { bpm: 152, root: 50, sc: HAR, ch: [0, 0, 5, 4, 0, 0, 3, 4], lead: 'brass', arp: 'chug', pad: 0.8, drum: 'battle', bass: 'gallop', up: 12,
      mel: '0:1 0:1 4:1 0:1 7:2 6:1 4:1|5:1 4:1 3:1 2:1 4:4|5:1 5:1 7:1 5:1 9:2 8:1 7:1|6:2 4:2 6:4|0:1 0:1 4:1 0:1 7:2 8:1 9:1|11:2 9:1 7:1 9:4|10:1 9:1 8:1 7:1 8:2 5:2|6:2 8:2 4:4' },
    match: { bpm: 140, root: 45, sc: MIN, ch: [0, 0, 5, 6, 0, 3, 5, 6], lead: 'brass', arp: 'chug', pad: 0.6, drum: 'battle', bass: 'gallop', up: 12,
      mel: '0:1 -:1 0:1 2:1 4:2 2:2|0:1 -:1 0:1 4:1 7:4|5:1 -:1 5:1 7:1 9:2 7:2|6:2 4:2 8:4|7:1 -:1 7:1 9:1 11:2 9:2|10:1 9:1 7:1 5:1 7:4|9:1 -:1 7:1 5:1 7:2 5:2|6:2 8:2 11:4' },
    final: { bpm: 166, root: 52, sc: HAR, ch: [0, 5, 3, 4, 0, 5, 3, 4], lead: 'brass', arp: 'chug', pad: 1, drum: 'battle', bass: 'gallop', up: 0,
      mel: '7:2 4:1 7:1 9:2 8:2|7:1 5:1 4:1 5:1 7:4|10:2 7:1 10:1 12:2 11:2|8:2 6:2 4:4|7:1 7:1 9:1 7:1 11:2 9:2|12:2 11:1 9:1 7:4|10:1 9:1 8:1 7:1 8:1 7:1 5:1 3:1|4:2 6:2 8:4' },
  };
  SONG.title = Object.assign({}, SONG.town, { bpm: 80, lead: 'ep', arp: 'harp', pad: 1, drum: '', bass: 'long' });
  SONG.ending = Object.assign({}, SONG.town, { bpm: 92, lead: 'bell', arp: 'harp', pad: 1, drum: 'brush', bass: 'long' });
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function engine(ctx, dest) {
    const bus = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter(), rev = ctx.createConvolver(), comp = ctx.createDynamicsCompressor();
    const sr = ctx.sampleRate, N = Math.floor(sr * 2.1), ir = ctx.createBuffer(2, N, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < N; i++) { const k = i / N; y += ((Math.random() * 2 - 1) - y) * (0.75 - 0.6 * k); d[i] = y * Math.pow(1 - k, 2.6); } }
    rev.buffer = ir; lp.type = 'lowpass'; lp.frequency.value = 9000; comp.threshold.value = -16; comp.ratio.value = 3; wet.gain.value = 0.5;
    dry.connect(lp); wet.connect(rev); rev.connect(lp); lp.connect(comp); comp.connect(bus); bus.connect(dest);
    const nb = ctx.createBuffer(1, sr, sr); { const d = nb.getChannelData(0); for (let i = 0; i < sr; i++) d[i] = Math.random() * 2 - 1; }
    const out = (send, pan) => { const g = ctx.createGain(); let e = g; if (pan && ctx.createStereoPanner) { e = ctx.createStereoPanner(); e.pan.value = pan; g.connect(e); } e.connect(dry); if (send) { const s = ctx.createGain(); s.gain.value = send; e.connect(s); s.connect(wet); } return g; };
    const osc = (type, f, t, d, to, det) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; o.connect(to); o.start(t); o.stop(t + d); return o; };
    const dec = (g, t, v, d, a = 0.004) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d); };
    const hold = (g, t, v, d, a, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, Math.max(t + a, t + d - r)); g.gain.linearRampToValueAtTime(0.0001, t + d + r * 0.4); };
    const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const fm = (f, ratio, idx, t, d, v, send, pan, a) => { const g = out(send, pan), o = osc('sine', f, t, d + 0.05, g), mg = ctx.createGain(); osc('sine', f * ratio, t, d + 0.05, mg); mg.gain.setValueAtTime(f * idx, t); mg.gain.exponentialRampToValueAtTime(f * 0.02, t + d * 0.6); mg.connect(o.frequency); dec(g, t, v, d, a); };
    const I = {
      pluck(f, t, d, v) { const g = out(0.35, 0.12), b = filt('lowpass', 3800, 1.2, g); b.frequency.setValueAtTime(Math.min(9000, f * 9), t); b.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.35); const L = Math.max(0.5, d * 1.2); osc('triangle', f, t, L, b); osc('sawtooth', f, t, L, b, 6).detune.value = 6; dec(g, t, v * 0.62, L); },
      pizz(f, t, d, v) { const g = out(0.3, -0.25), b = filt('lowpass', f * 3.2, 0.8, g); osc('triangle', f, t, 0.3, b); osc('square', f, t, 0.3, b).detune.value = 4; dec(g, t, v * 0.42, 0.26); },
      harp(f, t, d, v) { fm(f, 2, 0.6, t, 1.5, v * 0.5, 0.6, -0.3); },
      flute(f, t, d, v) { const g = out(0.7, 0.1), o = osc('sine', f, t, d + 0.2, g), h = ctx.createGain(); h.gain.value = 0.16; h.connect(g); osc('triangle', f * 2, t, d + 0.2, h); const l = ctx.createGain(); l.gain.setValueAtTime(0, t); l.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(0.5, d)); osc('sine', 5.2, t, d + 0.2, l); l.connect(o.frequency); hold(g, t, v * 0.75, d, 0.07, 0.14);
        const n = ctx.createBufferSource(), ng = out(0.4), nf = filt('bandpass', f * 2, 2, ng); n.buffer = nb; n.connect(nf); dec(ng, t, v * 0.12, 0.14, 0.02); n.start(t, Math.random() * 0.5); n.stop(t + 0.2); },
      bell(f, t, d, v) { fm(f, 3.5, 1.1, t, 2.4, v * 0.6, 0.9, 0.2); fm(f * 2, 1.4, 0.3, t, 1.1, v * 0.14, 0.8, -0.3); },
      mar(f, t, d, v) { fm(f, 4, 0.7, t, 0.55, v * 0.95, 0.35, 0.15); },
      ep(f, t, d, v) { fm(f, 1, 0.9, t, Math.max(1.2, d * 1.4), v * 0.62, 0.5, 0.1); fm(f, 14, 0.16, t, 0.35, v * 0.2, 0.4, 0.1); },
      oud(f, t, d, v) { const g = out(0.35, 0.1), b = filt('lowpass', f * 6, 2.5, g); b.frequency.setValueAtTime(f * 8, t); b.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.22); const L = Math.max(0.4, d); osc('sawtooth', f, t, L, b); osc('sawtooth', f, t, L, b, 9); dec(g, t, v * 0.5, L, 0.002); },
      reed(f, t, d, v) { const g = out(0.45, 0.1), b = filt('lowpass', f * 3.4, 3, g); osc('square', f, t, d + 0.1, b); hold(g, t, v * 0.36, d * 0.92, 0.03, 0.07); },
      synth(f, t, d, v) { const g = out(0.55, 0.1), b = filt('lowpass', 1200, 4, g); b.frequency.setValueAtTime(f * 2, t); b.frequency.linearRampToValueAtTime(f * 6, t + 0.12); b.frequency.exponentialRampToValueAtTime(f * 2.4, t + d); osc('sawtooth', f, t, d + 0.2, b, -7); osc('square', f, t, d + 0.2, b, 7); hold(g, t, v * 0.32, d, 0.015, 0.12); },
      brass(f, t, d, v) { const g = out(0.4, 0.05), b = filt('lowpass', 900, 1.5, g); b.frequency.setValueAtTime(f * 1.5, t); b.frequency.linearRampToValueAtTime(f * 7, t + 0.05); b.frequency.exponentialRampToValueAtTime(f * 3, t + d); for (const x of [-9, 0, 9]) osc('sawtooth', f, t, d + 0.1, b, x); hold(g, t, v * 0.33, d * 0.9, 0.02, 0.05); },
      uke(f, t, d, v) { const g = out(0.25, -0.3), b = filt('lowpass', f * 5, 1, g); osc('triangle', f, t, 0.35, b); osc('sawtooth', f, t, 0.35, b, 5); dec(g, t, v * 0.36, 0.3, 0.002); },
      seq(f, t, d, v) { const g = out(0.35, -0.3), b = filt('lowpass', f * 4, 6, g); osc('square', f, t, 0.16, b); dec(g, t, v * 0.22, 0.14); },
      chug(f, t, d, v) { const g = out(0.1, -0.25), b = filt('lowpass', f * 5, 1.5, g); osc('sawtooth', f, t, 0.13, b, -8); osc('sawtooth', f * 1.5, t, 0.13, b, 8); dec(g, t, v * 0.42, 0.12, 0.003); },
      pad(f, t, d, v) { const g = out(0.7, 0), b = filt('lowpass', 720, 0.6, g); osc('sawtooth', f, t, d + 0.6, b, -8); osc('sawtooth', f, t, d + 0.6, b, 8); hold(g, t, v * 0.12, d + 0.35, Math.min(0.7, d * 0.4), 0.5); },
      bass(f, t, d, v) { const g = out(0, 0), b = filt('lowpass', 420, 1, g); osc('triangle', f, t, d + 0.05, b); osc('sawtooth', f, t, d + 0.05, b, 3); hold(g, t, v, d, 0.012, 0.06); },
    };
    const noise = (t, d, type, f, q, v, send, pan) => { const g = out(send, pan), n = ctx.createBufferSource(); n.buffer = nb; n.connect(filt(type, f, q, g)); dec(g, t, v, d, 0.002); n.start(t, Math.random() * 0.6); n.stop(t + d + 0.02); };
    const drop = (t, f0, f1, d, v, send = 0) => { const g = out(send), o = osc('sine', f0, t, d + 0.02, g); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.6); dec(g, t, v, d, 0.002); };
    const D = {
      k: (t, v) => { drop(t, 150, 44, 0.26, 0.85 * v); noise(t, 0.02, 'lowpass', 2500, 0.5, 0.2 * v); },
      s: (t, v) => { drop(t, 240, 150, 0.12, 0.28 * v, 0.2); noise(t, 0.17, 'bandpass', 2100, 0.7, 0.5 * v, 0.3); },
      h: (t, v) => noise(t, 0.045, 'highpass', 7500, 0.7, 0.16 * v, 0, 0.25), o: (t, v) => noise(t, 0.2, 'highpass', 6500, 0.7, 0.12 * v, 0.1, 0.25),
      c: (t, v) => noise(t, 1.4, 'highpass', 4200, 0.5, 0.26 * v, 0.4, -0.2), x: (t, v) => noise(t, 0.09, 'bandpass', 5200, 1.2, 0.11 * v, 0.1, -0.3),
      t: (t, v) => drop(t, 170, 88, 0.26, 0.5 * v, 0.3), d: (t, v) => { drop(t, 110, 70, 0.3, 0.6 * v, 0.3); noise(t, 0.04, 'bandpass', 900, 1, 0.2 * v); }, w: (t, v) => { fm(1150, 1.5, 0.3, t, 0.07, 0.22 * v, 0.3, 0.3); }, b: (t, v) => noise(t, 0.16, 'bandpass', 3200, 0.4, 0.13 * v, 0.25, 0.1),
    };
    // 16칸 북 악보 (대문자는 세게)
    const P = {
      folk: ['k.....k.K.......', '....s.......s...', 'x.x.x.x.x.x.x.x.'], shaker: ['x..xx..xx..xx..x', 't.........t.....'], frame: ['D..d..d.D.d.d...', '....w.....w...w.', 'x.x.x.x.x.x.x.x.'], tick: ['k.......k.....k.', '....w.......w...', 'h.h.h.h.h.h.h.hh'],
      beach: ['k.....k.k.......', '....s.......s..s', 'x.xxx.xxx.xxx.xx'], swamp: ['d.....d...d.....', '....w......w....', '..x...x...x...x.'], house: ['K...K...K...K...', '....s.......s...', '..o...o...o...o.', 'h.h.h.h.h.h.h.h.'], brush: ['k.........k.....', '....b.......b...', 'b..bb..bb..bb..b'],
      battle: ['K..k..K...k.K...', '....S.......S..s', 'h.h.h.h.h.h.h.h.', '..............tt'],
    };
    function bar(s, i, t0) {
      const e8 = 30 / s.bpm, B = e8 * 8, n = s.ch.length, b = i % n, ch = s.ch[b], rep = Math.floor(i / n), v = 0.2;
      const note = (deg, base) => { const o = Math.floor(deg / 7); return base + s.sc[deg - o * 7] + o * 12; };
      // 두 번째 돌 때부터 가락, 네 바퀴에 한 번은 쉬어 감
      if (rep % 4 !== 3) { let k = 0; for (const tok of s.mel.split('|')[b].trim().split(/\s+/)) { const c = tok.lastIndexOf(':'), a = tok.slice(0, c), L = +tok.slice(c + 1); if (a !== '-') I[s.lead](hz(note(+a, s.root + (s.up || 0))), t0 + k * e8, L * e8 * 0.96, v); k += L; } }
      if (s.pad) for (const q of [0, 2, 4]) I.pad(hz(note(ch + q, s.root)), t0, B, s.pad * 0.55);
      const br = note(ch, s.root) - (note(ch, s.root) > 52 ? 24 : 12);
      if (s.bass === 'long') I.bass(hz(br), t0, B * 0.9, 0.24); else if (s.bass === 'drone') { I.bass(hz(s.root - 12), t0, B * 0.95, 0.2); I.bass(hz(br), t0 + e8 * 4, e8 * 2, 0.1); }
      else if (s.bass === 'walk') { [[0, 0, 2], [3, 4, 1], [4, 2, 2], [6, 4, 2]].forEach(([p, q, L]) => I.bass(hz(q ? note(ch + q, s.root) - (note(ch, s.root) > 52 ? 24 : 12) : br), t0 + p * e8, L * e8 * 0.8, 0.26)); }
      else if (s.bass === 'pulse') for (let k = 0; k < 8; k++) I.bass(hz(br + (k % 4 === 3 ? 12 : 0)), t0 + k * e8, e8 * 0.7, 0.24);
      else if (s.bass === 'gallop') for (const p of [0, 1, 1.5, 2, 3, 3.5, 4, 5, 5.5, 6, 7, 7.5]) I.bass(hz(br), t0 + p * e8, e8 * 0.42, 0.28);
      const A = s.arp, C = [0, 2, 4, 7, 9, 7, 4, 2];
      if (A === 'harp') C.forEach((q, k) => I.harp(hz(note(ch + q, s.root)), t0 + k * e8, e8, 0.13)); else if (A === 'pizz') [0, 4, 2, 4, 0, 4, 2, 4].forEach((q, k) => k % 2 && I.pizz(hz(note(ch + q, s.root)), t0 + k * e8, e8, 0.3));
      else if (A === 'seq') for (let k = 0; k < 16; k++) I.seq(hz(note(ch + [0, 4, 7, 4, 2, 7, 4, 9][k % 8], s.root + 12)), t0 + k * e8 / 2, e8 / 2, 0.24);
      else if (A === 'uke') [0, 1.5, 2, 3, 4, 5.5, 6, 7].forEach((p, k) => [0, 2, 4, 7].forEach((q, j) => I.uke(hz(note(ch + q, s.root + 12)), t0 + p * e8 + (k % 2 ? 3 - j : j) * 0.011, e8, k % 2 ? 0.1 : 0.15)));
      else if (A === 'chug') for (let k = 0; k < 16; k++) if (![3, 7, 11].includes(k)) I.chug(hz(note(ch, s.root) - 12), t0 + k * e8 / 2, 0, k % 4 ? 0.2 : 0.3);
      if (s.drum && !api.night) for (const row of P[s.drum]) for (let k = 0; k < 16; k++) { const q = row[k]; if (q !== '.') { const l = q.toLowerCase(); D[l](t0 + k * e8 / 2 + (k % 2 && s.drum === 'folk' ? e8 * 0.12 : 0), (q === l ? 0.62 : 1) * (l === 'x' || l === 'h' ? (k % 4 ? 0.7 : 1) : 1) * 0.6); } }
      if (s.drum === 'battle' && b === 0) D.c(t0, 0.7);
      return B;
    }
    return { bar, bus, lp };
  }

  let E = null, id = null, bi = 0, next = 0, tm = null, want = null, swapAt = 0;
  const api = window.BGM = {
    on: true, night: false, vol: 0.34, get id() { return id; }, get ctx() { return E && E.ctx; }, SONG,
    play(k) { if (!SONG[k]) k = 'wild'; if (want === k) return; want = k; if (E && id) { E.bus.gain.cancelScheduledValues(E.ctx.currentTime); E.bus.gain.setTargetAtTime(0.0001, E.ctx.currentTime, 0.35); swapAt = E.ctx.currentTime + 1.1; } },
    start(ctx) { if (!ctx || tm) return; if (!E) { E = engine(ctx, ctx.destination); E.ctx = ctx; E.bus.gain.value = 0.0001; } tm = setInterval(tick, 120); },
    setOn(v) { api.on = v; if (E) E.bus.gain.setTargetAtTime(v ? api.vol : 0.0001, E.ctx.currentTime, 0.2); },
    // 소리 없이 만들어서 크기를 재 봄 (시험용)
    async measure(k, sec = 10) { const o = new OfflineAudioContext(2, 22050 * sec, 22050), e = engine(o, o.destination); let t = 0.05, i = 0; while (t < sec) t += e.bar(SONG[k], i++, t); const b = await o.startRendering(), d = b.getChannelData(0); let pk = 0, sq = 0, nan = 0; for (const x of d) { if (!(x === x)) nan++; pk = Math.max(pk, Math.abs(x)); sq += x * x; } return { k, pk: +pk.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(3), nan }; },
  };
  function tick() {
    if (!E || E.ctx.state !== 'running') return;
    const now = E.ctx.currentTime;
    if (want !== id) { if (id && now < swapAt) return; id = want; bi = 0; next = now + 0.15; E.bus.gain.cancelScheduledValues(now); E.bus.gain.setValueAtTime(0.0001, now); E.bus.gain.setTargetAtTime(api.on ? api.vol : 0.0001, now + 0.1, 0.25); }
    if (!id || !api.on) { next = Math.max(next, now + 0.1); return; }
    E.lp.frequency.setTargetAtTime(api.night ? 2600 : 9000, now, 1.5);
    if (next < now - 0.5) next = now + 0.1;
    if (next - now < 0.45) next += E.bar(SONG[id], bi++, next);
  }
})();

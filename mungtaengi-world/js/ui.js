'use strict';
// =====================================================================
//  화면 요소: 방송 채팅 · 도네 · 대화창 · 컷인 · 리액션 · 광고 · 모달 · 소리
// =====================================================================
const UI = (() => {
  const $ = s => document.querySelector(s);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const st = { dialog: null, modal: null, ad: false, tts: true, sound: true };

  // ---------- 소리 ----------
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type = 'square', vol = 0.05, slide = 0, delay = 0) {
    if (!st.sound) return;
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  // 잡음 소리: 바람 가르는 소리 · 타격 · 발소리
  let nbuf = null;
  function noise(dur, f0, f1, vol, q = 0.8, delay = 0, type = 'bandpass', att = 0.004) {
    if (!st.sound) return; const a = audio(); if (!a) return;
    if (!nbuf) { nbuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t0 = a.currentTime + delay, n = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain();
    n.buffer = nbuf; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t0); b.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + att); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    n.connect(b); b.connect(g); g.connect(a.destination); n.start(t0, Math.random() * 0.4); n.stop(t0 + dur + 0.03);
  }
  const SFX = {
    swing: () => noise(0.17, 700, 2600, 0.12, 1.3, 0, 'bandpass', 0.05), swing2: () => { noise(0.26, 420, 1900, 0.17, 1.1, 0, 'bandpass', 0.08); },
    hit: () => { tone(170, 0.13, 'sine', 0.2, 0.32); noise(0.07, 2400, 700, 0.16, 0.7); noise(0.03, 5200, 3000, 0.08, 0.7); },
    crit: () => { tone(190, 0.22, 'sine', 0.26, 0.24); noise(0.14, 3000, 500, 0.24, 0.6); tone(1760, 0.18, 'triangle', 0.05, 0.96, 0.02); },
    hurt: () => { tone(140, 0.22, 'sine', 0.22, 0.4); noise(0.12, 900, 260, 0.18, 0.8); },
    step: () => noise(0.075, 520 + Math.random() * 260, 240, 0.045, 0.9), step2: () => noise(0.05, 1500 + Math.random() * 500, 700, 0.035, 1.4),
    coin: () => { tone(988, 0.05, 'square', 0.03); tone(1319, 0.09, 'square', 0.03, 1, 0.05); },
    dash: () => { noise(0.24, 500, 3200, 0.15, 0.9, 0, 'bandpass', 0.04); },
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, 'square', 0.05, 1, i * 0.08)),
    puung: () => { tone(300, 0.5, 'sawtooth', 0.09, 0.28); tone(150, 0.55, 'square', 0.05, 0.4, 0.02); noise(0.5, 700, 160, 0.16, 1.2); },
    beat: () => tone(880, 0.05, 'square', 0.03, 1.4), beatOk: () => { tone(1175, 0.09, 'square', 0.05); tone(1568, 0.1, 'square', 0.04, 1, 0.05); },
    dona: () => { tone(880, 0.16, 'sine', 0.08); tone(1175, 0.28, 'sine', 0.08, 1, 0.16); },
    boss: () => [196, 185, 175, 165].forEach((f, i) => tone(f, 0.26, 'sawtooth', 0.05, 1, i * 0.2)),
    skill: () => tone(300, 0.3, 'sawtooth', 0.05, 3),
    laser: () => tone(1300, 0.7, 'sawtooth', 0.035, 0.3),
    piece: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, 1, i * 0.1)),
    ko: () => { tone(320, 0.12, 'square', 0.06, 0.6); tone(210, 0.2, 'square', 0.06, 0.6, 0.11); },
    ok: () => [659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'square', 0.05, 1, i * 0.09)),
    no: () => tone(180, 0.32, 'square', 0.05, 0.7),
    blip: () => tone(760, 0.025, 'square', 0.015),
    soul: () => [523, 587, 659, 784, 659, 587, 523, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.05, 1, i * 0.17)),
    boom: () => { tone(105, 0.55, 'sine', 0.32, 0.3); noise(0.5, 1400, 90, 0.26, 0.5, 0, 'lowpass'); },
    shoot: () => tone(520, 0.06, 'square', 0.025, 0.6),
    quest: () => [523, 698, 880].forEach((f, i) => tone(f, 0.28, 'triangle', 0.06, 1, i * 0.11)),
    fall: () => { tone(900, 1.3, 'triangle', 0.09, 0.12); tone(300, 0.5, 'square', 0.03, 0.4); },
    bus: () => { tone(70, 1.6, 'sawtooth', 0.05, 1.3); tone(415, 0.3, 'square', 0.04, 1, 0.7); tone(415, 0.45, 'square', 0.04, 1, 1.1); },
    mach: () => tone(200, 0.35, 'sawtooth', 0.06, 9),
    fly: () => { tone(110, 3.2, 'sawtooth', 0.05, 5); [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 'triangle', 0.05, 1, 0.8 + i * 0.25)); },
    jump: () => tone(420, 0.12, 'triangle', 0.035, 1.8),
    land: () => { noise(0.1, 700, 200, 0.09, 0.8); tone(110, 0.09, 'sine', 0.08, 0.6); },
    water: k => { noise(1.1, 700, 620, 0.05 * k, 0.5, 0, 'bandpass', 0.4); noise(1.1, 2600, 2300, 0.022 * k, 0.6, 0, 'bandpass', 0.4); },
    door: () => { noise(0.07, 700, 180, 0.2, 0.7, 0, 'lowpass'); tone(120, 0.1, 'sine', 0.12, 0.6); },
    parry: () => { tone(1480, 0.16, 'square', 0.06, 1.5); tone(2217, 0.3, 'triangle', 0.07, 0.98, 0.02); noise(0.05, 6000, 3200, 0.16, 0.8); }, guard: () => { noise(0.09, 900, 300, 0.18, 0.9); tone(220, 0.1, 'square', 0.05, 0.6); },
    bell: () => { for (let k = 0; k < 3; k++) { tone(1244, 0.9, 'triangle', 0.12, 0.995, k * 0.26); tone(2960, 0.4, 'sine', 0.05, 0.99, k * 0.26); noise(0.03, 5000, 2600, 0.12, 0.8, k * 0.26); } }, bell1: () => { tone(1244, 1.1, 'triangle', 0.12, 0.995); tone(2960, 0.5, 'sine', 0.05, 0.99); noise(0.03, 5000, 2600, 0.12, 0.8); },
    crowd: () => { noise(1.9, 520, 900, 0.16, 0.6, 0, 'bandpass', 0.35); noise(1.5, 1300, 1700, 0.07, 0.7, 0.1, 'bandpass', 0.3); }, boo: () => { noise(1.3, 380, 240, 0.16, 0.8, 0, 'bandpass', 0.25); },
    mat: () => { tone(96, 0.24, 'sine', 0.34, 0.45); noise(0.1, 900, 160, 0.26, 0.6, 0, 'lowpass'); }, spit: () => { noise(0.5, 2400, 5200, 0.2, 0.7, 0, 'bandpass', 0.02); noise(0.8, 900, 400, 0.08, 0.5, 0.1); },
    drip: () => { tone(900 + Math.random() * 500, 0.09, 'sine', 0.05, 1.9); }, splash: () => { noise(0.4, 1800, 500, 0.2, 0.6, 0, 'bandpass', 0.01); tone(300, 0.14, 'sine', 0.06, 2.2); }, plug: () => { tone(260, 0.12, 'square', 0.05, 1.7); noise(0.12, 1400, 300, 0.14, 0.7); },
    reel: () => tone(520 + Math.random() * 60, 0.03, 'square', 0.02), reelStop: () => { tone(220, 0.07, 'square', 0.05, 0.7); noise(0.04, 2400, 900, 0.09, 0.8); }, jackpot: () => { [659, 784, 988, 1319, 1568].forEach((f, i) => { tone(f, 0.12, 'square', 0.045, 1, i * 0.07); tone(f * 2, 0.1, 'triangle', 0.03, 1, i * 0.07 + 0.35); }); }, glitch: () => { for (let k = 0; k < 9; k++) tone(120 + Math.random() * 1700, 0.05, 'square', 0.04, 0.4 + Math.random() * 2, k * 0.055); },
    horn: () => { tone(392, 0.32, 'sawtooth', 0.05); tone(494, 0.32, 'sawtooth', 0.05); }, skid: () => noise(0.22, 1700, 1300, 0.06, 2.4), ding: () => { tone(1568, 0.5, 'triangle', 0.09, 0.99); }, bong: () => { tone(196, 2.4, 'sine', 0.24, 0.995); tone(392, 1.7, 'triangle', 0.09, 0.995); tone(587, 1.1, 'sine', 0.05, 0.99); }, spin: () => { for (let k = 0; k < 7; k++) tone(500 + k * 60, 0.07, 'triangle', 0.04, 1.2, k * 0.07); }, fire: () => { noise(0.5, 300, 1100, 0.2, 0.5, 0, 'bandpass', 0.04); }, bird: () => { tone(1900, 0.07, 'triangle', 0.07, 1.35); tone(1900, 0.09, 'triangle', 0.07, 1.35, 0.13); },
    slam: () => { tone(120, 0.45, 'sine', 0.34, 0.27); noise(0.38, 2200, 110, 0.28, 0.5, 0, 'lowpass'); },
  };
  const sfx = (n, a) => { try { SFX[n] && SFX[n](a); } catch (_) { } };

  // ---------- 엔진 소리 (k: 0~1 회전수, null 이면 시동 끔) ----------
  let eng = null; function engine(k) {
    if (k == null) { if (eng) { const e = eng; eng = null; try { e.g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.1); e.o.forEach(q => q.stop(ac.currentTime + 0.6)); } catch (_) { } } return; }
    const a = audio(); if (!a || !st.sound) { if (eng) engine(null); return; }
    if (!eng) { const g = a.createGain(), f = a.createBiquadFilter(), o = ['sawtooth', 'square', 'triangle'].map(t => { const q = a.createOscillator(); q.type = t; q.connect(f); q.start(); return q; }); g.gain.value = 0.0001; f.type = 'lowpass'; f.Q.value = 2; f.connect(g); g.connect(a.destination); eng = { g, f, o }; }
    const t = a.currentTime, w = 38 + k * 88; eng.o[0].frequency.setTargetAtTime(w, t, 0.08); eng.o[1].frequency.setTargetAtTime(w * 0.5, t, 0.08); eng.o[2].frequency.setTargetAtTime(w * 2.01, t, 0.08); eng.f.frequency.setTargetAtTime(210 + k * 900, t, 0.1); eng.g.gain.setTargetAtTime(0.02 + k * 0.022, t, 0.1);
  }

  // ---------- TTS (도네 읽어주기) ----------
  function say(text, o = {}) {
    if (!st.tts || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(String(text).replace(/ㅋ{3,}/g, 'ㅋㅋ').slice(0, 90));
      u.lang = 'ko-KR'; u.rate = o.rate || 1.12; u.pitch = o.pitch || 1; u.volume = 0.75;
      if (!o.queue) speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (_) { }
  }

  // ---------- 채팅 ----------
  let chatEl = null;
  function colorOf(nick) {
    let h = 0; for (const c of nick) h = (h * 31 + c.charCodeAt(0)) | 0;
    return DATA.nickColors[Math.abs(h) % DATA.nickColors.length];
  }
  function randNick(ko) {
    const n = pick(ko ? DATA.koNicks : DATA.nicks);
    return Math.random() < 0.5 ? n + Math.floor(Math.random() * 999) : n;
  }
  let hukN = 0;
  function chat(nick, text, o = {}) {
    if (!chatEl) return;
    if (typeof text === 'string' && text.includes('헉')) hukN++;
    const d = document.createElement('div');
    d.className = 'msg' + (o.cls ? ' ' + o.cls : '');
    if (o.badge) { const b = document.createElement('span'); b.className = 'badge'; b.textContent = o.badge; d.appendChild(b); }
    const n = document.createElement('span'); n.className = 'nick'; n.textContent = nick; n.style.color = o.color || colorOf(nick);
    const t = document.createElement('span'); t.className = 'txt'; t.textContent = text;
    d.appendChild(n); d.appendChild(t);
    chatEl.appendChild(d);
    while (chatEl.children.length > 70) chatEl.firstChild.remove();
    chatEl.scrollTop = chatEl.scrollHeight;
  }
  function burst(kind, n = 3, spread = 1400) {
    const arr = Array.isArray(kind) ? kind : (DATA.chatEvent[kind] || DATA.chatIdle);
    for (let i = 0; i < n; i++) setTimeout(() => chat(randNick(), pick(arr)), Math.random() * spread);
  }
  const kane = (text, delay = 0) => setTimeout(() => chat('케인', text, { cls: 'kane', badge: '방장', color: '#ffd43b' }), delay);
  const sys = text => chat('', text, { cls: 'sys' });

  // ---------- 토스트 · 배너 · 리액션 ----------
  function toast(text, ms = 1800) {
    const el = $('#toast');
    el.textContent = text;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), ms);
  }
  function banner(title, sub) {
    const el = $('#banner');
    el.innerHTML = '<b></b><small></small>';
    el.querySelector('b').textContent = title;
    el.querySelector('small').textContent = sub || '';
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(banner.t); banner.t = setTimeout(() => el.classList.add('hidden'), 2600);
  }
  function react(key, text, ms = 2300) {
    const box = $('#react');
    const el = document.createElement('div');
    el.className = 'react';
    el.appendChild(ZZAL.imgEl(key));
    const s = document.createElement('div'); s.className = 'bubble'; s.textContent = text;
    el.appendChild(s);
    box.appendChild(el);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms);
  }
  function cutin(key, title, sub, color = '#ff3b3b', ms = 1700) {
    const c = $('#cutin');
    c.innerHTML = '';
    c.style.setProperty('--c', color);
    const band = document.createElement('div'); band.className = 'band';
    band.appendChild(ZZAL.imgEl(key, 'cut-img'));
    const t = document.createElement('div'); t.className = 'cut-text';
    t.innerHTML = '<b></b><small></small>';
    t.querySelector('b').textContent = title;
    t.querySelector('small').textContent = sub || '';
    band.appendChild(t);
    c.appendChild(band);
    c.classList.remove('hidden', 'play'); void c.offsetWidth; c.classList.add('play');
    clearTimeout(cutin.t); cutin.t = setTimeout(() => c.classList.add('hidden'), ms);
  }

  // ---------- 연출 화면: 자막 · 검은 화면 글 · 보스 이름 · 보상 · 속보 · 도움말 ----------
  function scene(on, next, skip) { st.scene = on ? { next, skip } : null; document.body.classList.toggle('cine', !!on); if (!on) card(null); }
  const skipScene = () => st.scene && st.scene.skip();
  function sub(name, text, ms, color) {
    const el = $('#sub'); clearTimeout(sub.t);
    if (!name && !text) { el.classList.add('hidden'); return; }
    el.innerHTML = '<b></b><span></span>'; el.firstChild.textContent = name || ''; el.firstChild.style.color = color || ''; el.lastChild.textContent = text;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show');
    if (ms) sub.t = setTimeout(() => el.classList.add('hidden'), ms);
  }
  function card(lines, o = {}) {
    const el = $('#card');
    if (!lines) { el.classList.add('out'); clearTimeout(card.t); card.t = setTimeout(() => el.classList.add('hidden'), 700); return; }
    clearTimeout(card.t); el.className = o.cls || ''; el.innerHTML = '';
    for (const [t, c] of lines) { const d = document.createElement('div'); d.className = c || ''; d.textContent = t; el.appendChild(d); }
    return el;
  }
  function bossTitle(key, name, sub2, ms = 3200) {
    const el = $('#bosstitle'); if (!name) { clearTimeout(bossTitle.t); el.classList.add('hidden'); return; } el.innerHTML = '<div class="bt-pic"></div><div class="bt-t"><small></small><b></b></div>';
    if (key) el.querySelector('.bt-pic').appendChild(ZZAL.imgEl(key)); el.querySelector('b').textContent = name; el.querySelector('small').textContent = sub2 || '';
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show'); clearTimeout(bossTitle.t); bossTitle.t = setTimeout(() => el.classList.add('hidden'), ms);
  }
  function reward(key, title, text, ms = 4200) {
    const el = $('#reward'); el.innerHTML = '<div class="rw-pic"></div><div><small>새 능력</small><b></b><p></p></div>';
    el.querySelector('.rw-pic').appendChild(ZZAL.imgEl(key)); el.querySelector('b').textContent = title; el.querySelector('p').textContent = text;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show'); sfx('level'); clearTimeout(reward.t); reward.t = setTimeout(() => el.classList.add('hidden'), ms);
  }
  function news(text, ms = 6500) {
    const el = $('#news'); el.innerHTML = '<b>뭉탱일보 속보</b><span></span>'; el.lastChild.textContent = text;
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show'); clearTimeout(news.t); news.t = setTimeout(() => el.classList.add('hidden'), ms);
  }
  function hint(keysArr, text, ms = 6500) {
    const el = $('#hint'); el.innerHTML = ''; for (const k of keysArr) { const b = document.createElement('kbd'); b.textContent = k; el.appendChild(b); }
    const s = document.createElement('span'); s.textContent = text; el.appendChild(s);
    el.classList.remove('hidden', 'show'); void el.offsetWidth; el.classList.add('show'); clearTimeout(hint.t); hint.t = setTimeout(() => el.classList.add('hidden'), ms);
  }

  // ---------- 대화창 ----------
  function dialog(lines) {
    return new Promise(resolve => {
      st.dialog = { lines, i: 0, resolve, typing: false, shown: 0, timer: null };
      $('#dialog').classList.remove('hidden');
      showLine();
    });
  }
  function showLine() {
    const d = st.dialog; if (!d) return;
    const L = d.lines[d.i];
    const box = $('#dialog');
    const por = box.querySelector('.portrait');
    por.innerHTML = '';
    if (L.key) por.appendChild(ZZAL.imgEl(L.key));
    por.style.display = L.key ? '' : 'none';
    box.querySelector('.name').textContent = L.name || (L.key ? ZZAL.label(L.key) : '');
    const tx = box.querySelector('.text');
    const ch = box.querySelector('.choices');
    ch.innerHTML = '';
    box.querySelector('.next').style.visibility = 'hidden';
    d.typing = true; d.shown = 0;
    clearInterval(d.timer);
    const full = L.text;
    d.timer = setInterval(() => {
      d.shown += 2;
      tx.textContent = full.slice(0, d.shown);
      if (d.shown % 6 === 0) sfx('blip');
      if (d.shown >= full.length) finishTyping();
    }, 28);
  }
  function finishTyping() {
    const d = st.dialog; if (!d) return;
    clearInterval(d.timer);
    d.typing = false;
    const L = d.lines[d.i];
    const box = $('#dialog');
    box.querySelector('.text').textContent = L.text;
    if (L.choices) {
      const ch = box.querySelector('.choices');
      L.choices.forEach((c, k) => {
        const b = document.createElement('button');
        b.className = 'btn';
        b.textContent = (k + 1) + '. ' + c;
        b.onclick = ev => { ev.stopPropagation(); choose(k); };
        ch.appendChild(b);
      });
    } else box.querySelector('.next').style.visibility = 'visible';
  }
  function choose(k) {
    const d = st.dialog; if (!d) return;
    const L = d.lines[d.i];
    if (!L.choices || d.typing || k >= L.choices.length) return;
    closeDialog(k);
  }
  function advance() {
    const d = st.dialog; if (!d) { if (st.scene) st.scene.next(); return; }
    if (d.typing) { finishTyping(); return; }
    if (d.lines[d.i].choices) return;
    if (d.i < d.lines.length - 1) { d.i++; showLine(); }
    else closeDialog(undefined);
  }
  function closeDialog(v) {
    const d = st.dialog; if (!d) return;
    clearInterval(d.timer);
    st.dialog = null;
    $('#dialog').classList.add('hidden');
    d.resolve(v);
  }

  // ---------- 모달 ----------
  function modal(build, o = {}) {
    const m = $('#modal');
    if (st.modal) st.modal.close(true);
    m.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'modal-box ' + (o.cls || '');
    m.appendChild(box);
    m.classList.remove('hidden');
    const h = { close(silent) {
      if (st.modal !== h) return;
      st.modal = null;
      m.classList.add('hidden'); m.innerHTML = '';
      if (!silent && o.onClose) o.onClose();
    } };
    st.modal = h;
    build(box, () => h.close());
    return h;
  }
  const closeModal = () => st.modal && st.modal.close();

  // ---------- 도네 ----------
  const donaQ = [];
  let donaBusy = false;
  function donation(d) { donaQ.push(d); if (!donaBusy) nextDona(); }
  function nextDona() {
    const d = donaQ.shift();
    const el = $('#dona');
    if (!d) { donaBusy = false; return; }
    donaBusy = true;
    if (d.curve) { curveball(d); return; }
    el.className = 'dona ' + (d.cls || '');
    el.innerHTML = '';
    const img = ZZAL.imgEl(d.key || 'smile');
    el.appendChild(img);
    const body = document.createElement('div');
    body.className = 'dona-body';
    body.innerHTML = '<div class="dona-top"><b class="who"></b>님이 <b class="amt"></b> 후원!</div><div class="dona-msg"></div><div class="dona-kane"></div>';
    body.querySelector('.who').textContent = d.nick;
    body.querySelector('.amt').textContent = d.amount.toLocaleString('ko-KR') + '원';
    body.querySelector('.dona-msg').textContent = d.msg;
    body.querySelector('.dona-kane').textContent = d.kane ? '케인: ' + d.kane : '';
    el.appendChild(body);
    el.classList.remove('hidden');
    sfx('dona');
    say(d.msg);
    setTimeout(() => { el.classList.add('hidden'); setTimeout(nextDona, 500); }, d.ms || 5600);
  }

  // 변화구 도네: 글자가 한 자씩 나오고, 꺾이기 전에 막아야 함
  let curve = null;
  function curveball(d) {
    const el = $('#dona'); el.className = 'dona curveball'; el.innerHTML = ''; el.appendChild(ZZAL.imgEl(d.key || 'mungtaengi'));
    const body = document.createElement('div'); body.className = 'dona-body';
    body.innerHTML = '<div class="dona-top"><b class="who"></b>님이 <b class="amt"></b> 후원!<em>변화구?</em></div><div class="dona-msg"><span></span><b></b></div><div class="cv-bar"><i></i></div><button class="cv-btn"></button>';
    body.querySelector('.who').textContent = d.nick; body.querySelector('.amt').textContent = d.amount.toLocaleString('ko-KR') + '원';
    const btn = body.querySelector('.cv-btn'), sp = body.querySelector('.dona-msg span'), tl = body.querySelector('.dona-msg b'), bar = body.querySelector('.cv-bar i'); btn.innerHTML = '<kbd>X</kbd> 변화구 차단';
    btn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); curveKey(); }); el.appendChild(body); el.classList.remove('hidden'); sfx('dona'); say(d.head);
    const T1 = 0.5 + d.head.length * 0.062, WAIT = 0.55, WIN = d.win || 1.15, t0 = performance.now(); let tail = false; const me = curve = { d, done: false };
    const finish = r => {
      if (me.done) return; me.done = true; curve = null; el.classList.add(r === 'block' ? (d.real ? 'bad' : 'good') : d.real ? 'good' : 'bad'); btn.remove(); sp.textContent = d.head; tl.textContent = ' ' + d.tail; bar.style.width = '0%';
      const k = document.createElement('div'); k.className = 'dona-kane'; const s = d.end(r); k.textContent = s || ''; body.appendChild(k); setTimeout(() => { el.classList.add('hidden'); setTimeout(nextDona, 500); }, 2600);
    };
    me.finish = finish;
    const step = () => {
      if (me.done) return; const t = (performance.now() - t0) / 1000; sp.textContent = d.head.slice(0, Math.floor(Math.max(0, t - 0.3) / 0.062)); const cut = T1 + WAIT;
      if (t > cut) { if (!tail) { tail = true; say(d.tail); el.classList.add('turn'); sfx('step2'); } tl.textContent = ' ' + d.tail.slice(0, Math.ceil((t - cut) / 0.11)); } bar.style.width = Math.max(0, 100 - t / (cut + WIN) * 100) + '%';
      if (t > cut + WIN) finish('pass'); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function curveKey() { if (curve && !curve.done) { curve.finish('block'); return true; } return false; }

  // ---------- 광고 ----------
  const AD_COPY = ['뭉탱이 보험 — 코 하나당 3000원 보장', '케숙이네 가게 — 코코닭 치킨 오늘만 1+1', 'RVELO 신상 — 입으면 무빙맨 됨',
    '무카이 뽑기 — 한판마안~ (확률은 비밀)', '은평구 부동산 — 용이 지켜주는 집', '한탕이 인형 — 지금 사면 헉 서비스', '여관 「잤어...」 — 1박 무료, 아침은 없음'];
  function ad(onDone) {
    st.ad = true;
    const el = $('#ad');
    el.innerHTML = '';
    const box = document.createElement('div'); box.className = 'ad-box';
    box.innerHTML = '<div class="ad-tag">광고 뿅</div>';
    box.appendChild(ZZAL.imgEl('ad', 'ad-img'));
    const cp = document.createElement('div'); cp.className = 'ad-copy'; cp.textContent = pick(AD_COPY);
    box.appendChild(cp);
    const btn = document.createElement('button'); btn.className = 'btn ad-skip'; btn.disabled = true;
    box.appendChild(btn);
    el.appendChild(box);
    el.classList.remove('hidden');
    let n = 3;
    btn.textContent = n + '초 후 스킵';
    const t = setInterval(() => {
      n--;
      if (n > 0) btn.textContent = n + '초 후 스킵';
      else { clearInterval(t); btn.disabled = false; btn.textContent = '꺼져! 스킵이야!'; }
    }, 1000);
    btn.onclick = () => { if (btn.disabled) return; close(); };
    function close() {
      clearInterval(t);
      st.ad = false;
      el.classList.add('hidden'); el.innerHTML = '';
      kane('꺼져! 스킵이야!');
      onDone && onDone();
    }
    st.adSkip = () => { if (!btn.disabled) close(); };
  }

  function init() {
    chatEl = $('#chatlog');
    $('#dialog').addEventListener('click', advance);
    $('#skip').addEventListener('click', e => { e.stopPropagation(); skipScene(); });
  }

  return {
    st, init, sfx, water: k => sfx('water', k), engine, say, chat, burst, kane, sys, randNick, toast, banner, react, cutin, curveKey, get curving() { return !!curve; },
    dialog, advance, choose, get dialogOpen() { return !!st.dialog || !!st.scene; }, scene, skipScene, sub, card, bossTitle, reward, news, hint, modal, closeModal,
    get modalOpen() { return !!st.modal; }, donation, ad, get adOpen() { return st.ad; },
    adSkip: () => st.adSkip && st.adSkip(), pick, audio, get hukCount() { return hukN; },
  };
})();

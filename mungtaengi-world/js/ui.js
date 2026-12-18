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
  const SFX = {
    hit: () => tone(220, 0.08, 'square', 0.04, 0.5),
    crit: () => { tone(660, 0.08, 'square', 0.05); tone(990, 0.12, 'square', 0.05, 1, 0.06); },
    hurt: () => tone(150, 0.18, 'sawtooth', 0.05, 0.5),
    coin: () => { tone(988, 0.05, 'square', 0.03); tone(1319, 0.09, 'square', 0.03, 1, 0.05); },
    dash: () => tone(380, 0.1, 'triangle', 0.04, 2),
    level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, 'square', 0.05, 1, i * 0.08)),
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
    boom: () => tone(90, 0.4, 'sawtooth', 0.07, 0.4),
    shoot: () => tone(520, 0.06, 'square', 0.025, 0.6),
    jump: () => tone(420, 0.12, 'triangle', 0.035, 1.8),
    land: () => tone(140, 0.08, 'triangle', 0.04, 0.6),
    slam: () => { tone(110, 0.35, 'sawtooth', 0.07, 0.35); tone(70, 0.4, 'square', 0.04, 0.5, 0.03); },
  };
  const sfx = n => { try { SFX[n] && SFX[n](); } catch (_) { } };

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
    const d = st.dialog; if (!d) return;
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
  }

  return {
    st, init, sfx, say, chat, burst, kane, sys, randNick, toast, banner, react, cutin,
    dialog, advance, choose, get dialogOpen() { return !!st.dialog; }, modal, closeModal,
    get modalOpen() { return !!st.modal; }, donation, ad, get adOpen() { return st.ad; },
    adSkip: () => st.adSkip && st.adSkip(), pick, audio, get hukCount() { return hukN; },
  };
})();

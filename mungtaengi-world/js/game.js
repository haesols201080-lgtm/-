'use strict';
// =====================================================================
//  뭉탱이 월드 3D — 메인 게임
//  3인칭 카메라 · 점프/대시 · 자동 조준 근접 공격 · NPC · 보스 · 방송 채팅/도네
// =====================================================================
(() => {
  const $ = s => document.querySelector(s);
  const rnd = Math.random;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const won = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('ko-KR') + '원';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  const DAY = 240;
  const U = 1 / 22;              // 예전 2D 픽셀 값 → 미터
  const isTouch = () => window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const hAt = (x, z) => World3D.heightAt(x, z);
  const gAt = (x, z) => World3D.groundAt(x, z); // 낮은 단 위까지 포함한 발 높이
  const CL = typeof Climb3D !== 'undefined' ? Climb3D : null;
  const footAt = () => { const g = gAt(p.x, p.z); return CL && CL.ready ? CL.floor(p.x, p.z, p.y, g) : g; }; // 점프킹 탑 발판까지 포함

  // ---------- 렌더러 ----------
  const cv = $('#game'), ov = $('#ov'), og = ov.getContext('2d');
  let renderer = null, scene = null, camera = null, ready = false, mobile = false;
  let SW = 1, SH = 1, odpr = 1, pr = 1, maxPR = 1, RT = 0;
  const focus = { x: 0, z: 0 };
  function initGL() {
    mobile = isTouch() || Math.min(window.innerWidth, window.innerHeight) < 560;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: mobile, powerPreference: 'high-performance' });
    } catch (e) { console.error(e); return false; }
    if (!renderer || !renderer.getContext()) return false;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // sRGB 출력 + 영화 같은 톤 (밝은 곳이 하얗게 날아가지 않음)
    renderer.outputEncoding = THREE.sRGBEncoding;
    // ACES 는 색이 살짝 바래서 채도를 조금 되살림
    THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
      'vec3 CustomToneMapping( vec3 color ) { vec3 c = ACESFilmicToneMapping( color ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), c, 1.2 ), 0.0, 1.0 ); }');
    renderer.toneMapping = THREE.CustomToneMapping;
    renderer.toneMappingExposure = 1.0;
    maxPR = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    pr = maxPR;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(55, 1, 0.2, 700); // near 를 너무 작게 하면 먼 곳 깊이 정밀도가 떨어져 Z파이팅이 생김
    return true;
  }
  function resize() {
    const r = cv.getBoundingClientRect();
    SW = Math.max(1, r.width); SH = Math.max(1, r.height);
    odpr = Math.min(2, window.devicePixelRatio || 1);
    ov.width = Math.round(SW * odpr); ov.height = Math.round(SH * odpr);
    if (!renderer) return;
    renderer.setPixelRatio(pr);
    renderer.setSize(SW, SH, false);
    camera.aspect = SW / SH;
    camera.fov = SW < SH ? 68 : 55;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  // 느리면 해상도를 낮춤
  const perf = { t: 0, n: 0, sum: 0, slow: 0 };
  function perfTick(dt) {
    perf.sum += dt; perf.n++;
    if (perf.sum < 2) return;
    const avg = perf.sum / perf.n;
    perf.sum = 0; perf.n = 0;
    if (GFX.locked || avg < 1 / 38) return;
    // 선명도 1배까지 낮춤 → 후처리 단계 낮춤 → 그래도 느리면 더 낮춤
    if (pr > 1) { pr = Math.max(1, pr - 0.25); resize(); } else if (GFX.level > 1) GFX.lower(); else if (pr > 0.75) { pr = Math.max(0.75, pr - 0.25); resize(); } else GFX.lower();
  }

  // ---------- 상태 ----------
  let S = null, p = null, pa = null;
  function freshState() {
    return {
      mode: 'title', time: 0, clock: DAY * 0.05, mons: [], npcs: [], shots: [], picks: [], texts: [], teles: [], hazards: [], waves: [], timers: [], dying: [],
      boss: null, region: null, pieces: 0, bossesDown: {}, items: { chicken: 2, calm: 0, soul: 1, jar: 0 }, pet: null, hasPet: false,
      skills: { 2: false, 3: false }, seen: {}, mission: null, pendingThanks: 0, viewers: 11000 + Math.floor(rnd() * 4000),
      stats: { kills: 0, ko: 0, dona: 0, deaths: 0, playTime: 0 }, reversed: false, shake: 0, hitstop: 0, won: false,
      spawnT: 1, donaT: 22, adT: 150 + rnd() * 80, chatT: 1, viewT: 1, saveT: 20, night: false, soulDay: -1, sorryCd: 0,
      hudT: 0, mapT: 0, lastCoinSfx: 0, seenToastT: 0, petT: 15, aura: null, laser: null,
      kaneT: 30 + rnd() * 30, blessT: 0, machCd: 0, barkT: 2, noinLoss: 0, skibiya: false,
      chests: [], stickBroke: false, tennisOk: false, hukGift: false, tempCd: 0, ugCd: 0, ruleCd: 0, whiffCd: 0, idleT: 0, wadeCd: 0,
      subT: 60 + rnd() * 40, seatT: 75 + rnd() * 45, title: '',
      deathAt: [], muteT: 0, muteBreak: 0, campLoot: false, campCd: 0, stressCd: 0, jinuCd: 0, jinuIdle: 0, jinuEat: 0, jinuWait: 0, gaeheon: 0, ringCd: 0,
      stockCd: 0, martCd: 0, orchCd: 0, pred: null,
      mx: {}, met: {}, perks: {}, hints: {}, hq: 0, ended: false, lastBoss: null, stamps: {}, skyN: 0, pads: { town: 1 }, curveRow: 0, danceT: 0, danceCd: 150 + rnd() * 80, locked: false, busIn: false, busWave: false, hidePlayer: false, pose: null, q: null,
    };
  }
  function newPlayer() {
    const [x, z] = World3D.spots.spawn;
    return { x, z, y: hAt(x, z), vy: 0, grounded: true, r: 0.55, cr: 0.42, dir: { x: 0, z: -1 }, ang: Math.PI, scale: 1,
      hp: 100, maxHp: 100, mp: 60, maxMp: 60, lv: 1, exp: 0, gold: 10000, atk: 12,
      atkCd: 0, swing: -1, dashT: 0, dashCd: 0, dashDir: { x: 0, z: -1 }, inv: 0, hurtT: 0, combo: 0, comboT: 0, step: 0, stepT: 0, kind: 0,
      redT: 0, redTick: 0, bigT: 0, smallT: 0, omegaT: 0, beamDir: { x: 0, z: -1 }, beamTick: 0, bow: 0, bowT: 0,
      moving: false, speed: 0, lowWarned: false, calmHint: false, critT: 0, quiet: 0, slam: false, kofT: 0, dakT: 0, jukT: 0, ringT: 0 };
  }

  // ---------- 저장 ----------
  const SAVE = 'mungtaengi-world-save';
  function save() {
    if (!S || !p || S.mode === 'title') return;
    const d = { v: 3, p: { x: p.x, z: p.z, hp: p.hp, maxHp: p.maxHp, mp: p.mp, maxMp: p.maxMp, lv: p.lv, exp: p.exp, gold: p.gold, atk: p.atk },
      pieces: S.pieces, bossesDown: S.bossesDown, items: S.items, hasPet: S.hasPet, skills: S.skills, seen: S.seen, clock: S.clock,
      stats: S.stats, won: S.won, soulDay: S.soulDay, noinLoss: S.noinLoss, skibiya: S.skibiya,
      chests: S.chests, stickBroke: S.stickBroke, tennisOk: S.tennisOk, hukGift: S.hukGift, campLoot: S.campLoot, gaeheon: S.gaeheon, pred: S.pred,
      met: S.met, perks: S.perks, hints: S.hints, hq: S.hq, ended: S.ended, stamps: S.stamps, looked: S.looked, jk: S.jk, pads: S.pads, curveRow: S.curveRow, mx: S.mx };
    { const q = More.savePos(); if (q) { d.p.x = q[0]; d.p.z = q[1]; } }
    if (ride) { d.p.x = ride.r.exit[0]; d.p.z = ride.r.exit[1]; } else if (fly) { d.p.x = fly.x1; d.p.z = fly.z1; } else if (dance) { d.p.x = dance.st.x; d.p.z = dance.st.z + 4.4; }
    try { localStorage.setItem(SAVE, JSON.stringify(d)); } catch (_) { }
  }
  function loadSave() {
    try { return JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (_) { return null; }
  }

  // ---------- 도감 ----------
  function see(key) {
    if (!key || S.seen[key] || !ZZAL.has(key)) return;
    S.seen[key] = 1;
    if (S.time - S.seenToastT > 1.2) { UI.toast('도감 등록: ' + ZZAL.picName(key)); S.seenToastT = S.time; }
  }
  const atkBonus = () => Math.floor(Object.keys(S.seen).length / 6);
  const ringAtk = () => (p.ringT > 0 ? 5 : 0);

  // ---------- 입력 ----------
  const keys = {};
  let quickModal = null;
  const joy = { x: 0, y: 0, id: null };
  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  function blocking() { return UI.dialogOpen || UI.modalOpen || UI.adOpen; }
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
    if (UI.adOpen) { if (k === 'enter' || k === ' ' || k === 'escape') UI.adSkip(); return; }
    if (UI.dialogOpen) {
      if (k === 'escape' && UI.st.scene) UI.skipScene();
      else if (['e', ' ', 'enter', 'j', 'f'].includes(k)) { if (!e.repeat) UI.advance(); }
      if (['1', '2', '3', '4'].includes(k)) UI.choose(+k - 1);
      return;
    }
    if (UI.modalOpen) { if (k === 'escape' || (quickModal && quickModal.h === UI.st.modal && ((k === 'm' && quickModal.kind === 'map') || (k === 'g' && quickModal.kind === 'gallery')))) UI.closeModal(); return; }
    if (!S || S.mode !== 'play' || S.locked) return;
    if (More.key(k, true, e.repeat)) { keys[k] = true; return; }
    if (k === 'x' && !e.repeat && UI.curveKey()) return;
    if (dance) { const i = [['a', 'arrowleft'], ['s', 'arrowdown'], ['w', 'arrowup'], ['d', 'arrowright']].findIndex(q => q.includes(k)); if (i >= 0 && !e.repeat) danceHit(i); if (k === 'escape') danceEnd(true); return; }
    if (ride) { if (!e.repeat && ride.t > 0.6 && ['e', ' ', 'escape', 'enter', 'f'].includes(k)) endRide(true); return; }
    if (fly) return;
    if (e.repeat && !MOVE_KEYS.includes(k)) return;
    keys[k] = true;
    switch (k) {
      case 'j': case 'z': attack(); break;
      case ' ': jumpKey(true); break;
      case 'k': case 'shift': case 'l': dash(); break;
      case '1': case '2': case '3': skill(+k); break;
      case '4': useItem('chicken'); break;
      case '5': useItem('calm'); break;
      case '6': useItem('soul'); break;
      case '7': useItem('jar'); break;
      case 'e': case 'f': interact(); break;
      case 'm': openMap(); break;
      case 'g': openGallery(); break;
      case 'c': CAM.yaw = behindYaw(); break;
      case 'escape': case 'p': openMenu(); break;
    }
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; if (S && S.mode === 'play') More.key(e.key.toLowerCase(), false); if (e.key === ' ') jumpKey(false); });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // 마우스 · 터치 카메라
  const CAM = { yaw: 0, pitch: 0.34, dist: 9.5, tDist: 9.5, occ: 99, lastDrag: -9, tx: 0, ty: 0, tz: 0, talk: null, talkSide: 1, init: false };
  let drag = null, mouse = null;
  let ray = null, _v2 = null, _v3 = null, _plane = null, _cp = null, _cl = null, _pv = null;
  cv.addEventListener('pointerdown', e => {
    UI.audio();
    if (!S || S.mode === 'title' || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, type: e.pointerType, btn: e.button };
    try { cv.setPointerCapture(e.pointerId); } catch (_) { }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 5 && !blocking()) {
      const sens = drag.type === 'touch' ? 0.0085 : 0.0062;
      CAM.yaw -= dx * sens;
      CAM.pitch = clamp(CAM.pitch + dy * sens * 0.7, 0.05, 1.2);
      CAM.lastDrag = performance.now() / 1000;
    }
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (UI.st.scene && d.moved <= 8) { UI.advance(); return; }
    if (ride) { if (d.moved <= 8 && ride.t > 0.6 && d.type !== 'mouse') endRide(true); return; } if (fly || dance) return;
    if (d.type === 'mouse' && d.moved <= 5 && d.btn === 0 && S && S.mode === 'play' && !S.locked && !blocking() && More.key('j', true)) { More.key('j', false); return; }
    if (d.type === 'mouse' && d.moved <= 5 && d.btn === 0 && S && S.mode === 'play' && !S.locked && !blocking()) attack(aimAt(e.clientX, e.clientY));
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') mouse = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); CAM.tDist = clamp(CAM.tDist * (1 + Math.sign(e.deltaY) * 0.1), 4.5, 18); }, { passive: false });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  function aimAt(cx, cy) {
    if (!camera) return null;
    const r = cv.getBoundingClientRect();
    _v2.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(_v2, camera);
    _plane.constant = -(p.y + 0.9);
    if (!ray.ray.intersectPlane(_plane, _v3)) return null;
    const dx = _v3.x - p.x, dz = _v3.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.4 || d > 40) return null;
    return { x: dx / d, z: dz / d };
  }
  // 터치 조이스틱 · 버튼
  function setupTouch() {
    const jz = $('#joyzone'), knob = $('#joyknob'), base = $('#joybase');
    let cx = 0, cy = 0;
    jz.addEventListener('pointerdown', e => {
      UI.audio();
      joy.id = e.pointerId; jz.setPointerCapture(e.pointerId);
      const r = jz.getBoundingClientRect();
      cx = e.clientX; cy = e.clientY;
      base.style.left = (cx - r.left) + 'px'; base.style.top = (cy - r.top) + 'px';
      base.classList.add('on');
      knob.style.transform = 'translate(-50%,-50%)';
    });
    jz.addEventListener('pointermove', e => {
      if (e.pointerId !== joy.id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy), m = 46;
      if (d > m) { dx = dx / d * m; dy = dy / d * m; }
      joy.x = dx / m; joy.y = dy / m;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; base.classList.remove('on'); };
    jz.addEventListener('pointerup', end); jz.addEventListener('pointercancel', end);
    document.querySelectorAll('#tbtns [data-k]').forEach(b => {
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); UI.audio();
        if (UI.adOpen) { UI.adSkip(); return; }
        if (UI.dialogOpen) { UI.advance(); return; }
        if (!S || S.mode !== 'play' || blocking() || S.locked) return; if (ride) { if (ride.t > 0.6) endRide(true); return; } if (fly || dance) return;
        const k = b.dataset.k, mk = { atk: 'j', dash: 'k', jump: ' ', e: 'e', q: 'q', menu: 'escape' }[k]; if (mk && More.key(mk, true)) { keys[mk] = true; const up = () => { keys[mk] = false; More.key(mk, false); b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', up); b.removeEventListener('pointerleave', up); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); return; }
        if (More.mode) return;
        if (k === 'atk') attack(); else if (k === 'dash') dash(); else if (k === 'jump') jumpKey(true); else if (k === 'e') interact();
        else if (k === 'item') useItem(S.items.chicken > 0 ? 'chicken' : S.items.soul > 0 ? 'soul' : 'calm');
        else if (k === 'jar') useItem('jar'); else if (k === 'menu') openMenu(); else skill(+k);
      });
      if (b.dataset.k === 'jump') for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => jumpKey(false));
    });
  }

  $('#dance .db').addEventListener('pointerdown', e => { const b = e.target.closest('[data-d]'); if (b) { e.preventDefault(); e.stopPropagation(); UI.audio(); danceHit(+b.dataset.d); } });

  // ---------- 떠다니는 글자 ----------
  function floater(x, y, z, text, color = '#fff', size = 15, max = 1.1) { S.texts.push({ x, y, z, text, color, size, t: 0, max }); }
  function headOf(e) {
    if (e === p) return p.y + (pa.headY + pa.headR) * p.scale + 0.25;
    if (!e.actor) return (e.y || 0) + 2;
    return e.actor.root.position.y + (e.actor.headY + e.actor.headR) * e.actor.root.scale.x + 0.25;
  }
  const pf = (text, color, size, max) => floater(p.x, headOf(p) + 0.3, p.z, text, color, size, max);

  // ---------- 돈 ----------
  function addGold(n, label) {
    if (!Number.isFinite(n)) return;
    const before = p.gold;
    p.gold = Math.round(p.gold + n);
    if (label !== false) pf((n >= 0 ? '+' : '') + won(n) + (label ? ' ' + label : ''), n >= 0 ? '#ffe066' : '#ff6b6b', 14);
    if (before >= 0 && p.gold < 0) {
      UI.react('bankrupt', '파산! 너 빚 많아!');
      UI.burst('debt', 4);
      see('bankrupt');
    }
  }
  const koP = () => (S.perks.kogoemul ? 1500 : 3000);
  function koPenalty(count) {
    if (S.blessT > 0) { pf('뭉신의 가호! 코 면제', '#f783ac', 15); return; }
    S.stats.ko += count; S.stats.koWon = (S.stats.koWon != null ? S.stats.koWon : (S.stats.ko - count) * 3000) + koP() * count;
    addGold(-koP() * count, '코 ' + count + '개');
    UI.sfx('ko');
    UI.burst('ko', 2);
  }

  // ---------- NPC ----------
  const NPCS = [
    ['ketki', 'ketki', '케트키', { top: 'suit', shirt: '#25335c', accent: '#1d2849', pants: '#5b6270', tie: '#b02a37', trim: '#d8b25a', acc: ['bag'] }],
    ['kehwang', 'kehwang', '케황', { top: 'robe', shirt: '#a51f2d', pants: '#3b1016', trim: '#e2b84a', inner: '#f4efe4', belt: '#7a5a1c', shoe: '#5b3a1a', acc: ['crown', 'cape', 'ermine'] }],
    ['kesuk', 'kesuk', '케숙이', { top: 'dress', slim: true, shirt: '#2f3a63', apron: '#f6d9e2', pants: '#22263a', shoe: '#7a2a4a' }],
    ['inn', 'sleep', '여관 주인', { top: 'long', shirt: '#7fb2e0', stripes: '#a9cdee', pants: '#6d9fce', shoe: '#e8d9c0', acc: ['nightcap'] }],
    ['vankane', 'vankane', '반 케인', { top: 'long', shirt: '#eee9dd', apron: '#b9a27c', splat: true, pants: '#5c4a3a', shoe: '#5b4030', acc: ['beret', 'palette', 'brush'] }],
    ['mukai', 'mukai', '무카이', { top: 'hoodie', shirt: '#26272e', accent: '#26272e', pants: '#3a3d48', print: '10%', printC: '#e03131' }],
    ['heumman', 'heumman', '흐음맨', { top: 'long', shirt: '#1f6f9f', pants: '#2b2f3a', print: '흐음', printC: '#eaf4ff' }],
    ['kehyeop', 'kehyeop', '케협', { top: 'suit', shirt: '#4a3a86', accent: '#3b2e6e', tie: '#e0a800', pants: '#2b2350', acc: ['board'] }],
    ['hantang', 'hantang', '한탕이', { top: 'suit', shirt: '#1d1d22', accent: '#141418', tie: '#141418', pants: '#1a1a1e', shoe: '#111114', scale: 0.72, headScale: 1.5 }],
    ['sorry', 'sorry', '사과맨', { top: 'suit', shirt: '#1f2127', accent: '#17181d', tie: '#1b1b20', pants: '#1c1e24', shoe: '#0f0f12' }],
    ['soul', 'soul', '쏘울 케인', { top: 'tee', shirt: '#c5dc9a', jeans: true, pants: '#3b5578', acc: ['guitar'] }],
    ['oldkane', 'oldkane', '과거의 케인', { top: 'tee', shirt: '#eef1f4', jeans: true, pants: '#35507a', shoe: '#e9ecef', acc: ['phones'] }],
    ['bankrupt', 'bankrupt', '파산 케인', { top: 'track', shirt: '#7d8288', trim: '#c9ccd0', patch: true, pants: '#5d6167', shoe: '#6b5a48' }],
  ];
  const TALK = {
    ketki: () => talkKetki(), kehwang: () => talkKehwang(), kesuk: () => openShop(), inn: () => talkInn(), vankane: () => openGallery(true),
    mukai: () => openGacha(), heumman: () => openQuiz(), kehyeop: () => talkKehyeop(), hantang: () => talkHantang(), sorry: () => talkSorry(),
    soul: () => talkSoul(), oldkane: () => talkOldkane(), bankrupt: () => talkBankrupt(),
  };
  const npcActors = {}, tankActors = [];
  let standeeObj = null;
  function npcBase(id) {
    const [x, z] = World3D.spots[id];
    const ang0 = id === 'oldkane' ? Math.PI / 2 : id === 'bankrupt' ? Math.PI : Math.atan2(0 - x, 6 - z);
    return { x, z, y: gAt(x, z), ang0 };
  }
  function placeNPCActors() {
    for (const [id, key, , look] of NPCS) {
      if (!World3D.spots[id] || npcActors[id]) continue;
      const b = npcBase(id);
      const a = Actors.make(Object.assign({ key }, look));
      a.root.position.set(b.x, b.y, b.z);
      a.root.rotation.y = b.ang0;
      npcActors[id] = a;
    }
    // 연구소 수조 속 실험체
    if (!tankActors.length) for (const t of World3D.tanks) {
      const a = Actors.make({ key: t.key, top: 'tee', shirt: '#dfe9e4', pants: '#c9d6cf', shoe: '#dfe9e4', scale: 0.98 });
      a.root.position.set(t.x, hAt(t.x, t.z) + 0.95, t.z); a.root.rotation.y = Math.PI * 0.05 * (t.k - 1.5); tankActors.push(a);
    }
  }
  function setupNPCs() {
    S.npcs = [];
    for (const [id, key, name] of NPCS) {
      if (!npcActors[id]) continue;
      const b = npcBase(id);
      S.npcs.push({ id, key, name, x: b.x, z: b.z, y: b.y, ang0: b.ang0, ang: b.ang0, actor: npcActors[id], talk: TALK[id] });
    }
    const bs = World3D.spots.busstop;
    S.npcs.push({ id: 'busstop', key: null, name: '동인천역 버스정류장', x: bs[0], z: bs[1], y: hAt(bs[0], bs[1]), rr: 1.6, talk: talkBusstop, invisible: true });
    // 밈 소품 (분수 · 노래방 · 오락기 ...)
    for (const t of World3D.talkSpots || []) {
      const tk = propTalk(t.id) || (t.lines ? () => lookAt(t) : null); if (!tk) continue;
      if (t.chest) t.chest.want = t.chest.open = S.chests.includes(t.n) ? 1 : 0;
      if (t.chris) t.chris.want = 0.55;
      if (t.id === 'predict' && t.board) { t.board.bet = S.pred ? (S.pred.win ? '케저씨 승리' : '케저씨 패배') : null; t.board.msg = ''; t.board.dirty = true; }
      S.npcs.push({ id: t.id, key: null, name: t.name, x: t.x, z: t.z, y: hAt(t.x, t.z), rr: t.rr || 1, talk: tk, invisible: true, prop: true, h: t.h || 2.4, ref: t });
    }
    queueActors.forEach((q, i) => S.npcs.push({ id: 'queue', key: null, name: '정류장 사람', x: q.x, z: q.z, y: gAt(q.x, q.z), actor2: q, hide: () => !q.on, invisible: true, quiet: true, h: 2.0, talk: () => UI.dialog([{ name: '정류장 사람', text: pick(DATA.story.queue) }]) }));
    if (standeeObj) standeeObj.visible = !!S.won;
    if (S.won) addStandee();
  }
  function addStandee() {
    const [x, z] = World3D.spots.standee;
    if (!standeeObj) standeeObj = World3D.addStandee(x, z);
    standeeObj.visible = true;
    if (S.npcs.some(n => n.id === 'standee')) return;
    S.npcs.push({ id: 'standee', key: 'ending', name: '케인 등신대', x, z, y: hAt(x, z), rr: 0.8, invisible: true,
      talk: () => UI.dialog([{ key: 'ending', name: '케인 등신대', text: '오늘 방송 끝! ' + won(S.stats.dona) + ' 했네~ 끝.' }]) });
  }
  function nearestNPC(range = 3.2) {
    let best = null, bd = range;
    if (busy()) return null;
    for (const n of S.npcs) {
      if (n.hide && n.hide()) continue;
      if (n.y != null && p.y - n.y > 5 && climbH() > 2) continue;
      const d = Math.hypot(n.x - p.x, n.z - p.z) - (n.rr || 0) + (n.quiet ? 0.6 : 0);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function interact() {
    const n = nearestNPC();
    if (!n) return;
    if (n.key) see(n.key);
    // 대화 카메라
    const dx = p.x - n.x, dz = p.z - n.z, d = Math.hypot(dx, dz) || 1;
    if (!n.invisible) { p.dir = { x: -dx / d, z: -dz / d }; }
    const sx = -dz / d, sz = dx / d;
    CAM.talkSide = ((camera.position.x - p.x) * sx + (camera.position.z - p.z) * sz) >= 0 ? 1 : -1;
    CAM.talk = n;
    n.talk(n);
  }
  const say = (key, text, name) => ({ key, text, name });

  // ---------- 밈 소품 (Decor3D · World3D 가 talkSpots 로 알려 줌) ----------
  const pu = (k, d = 'mungtaengi') => ZZAL.poolUse(k)[0] || d;
  const PROP_TALK = {
    fountain: () => talkFountain(), karaoke: () => talkKaraoke(), noin: () => talkNoin(), shrine: () => talkShrine(),
    pear: () => talkPear(), news: () => talkNews(), salon: () => talkSalon(), skibiya: () => talkSkibiya(),
    booth: n => talkBooth(n), huk: () => talkHuk(), tennis: () => talkTennis(), temp: () => talkTemp(), chest: n => talkChest(n),
    camp: () => talkCamp(), stress: n => talkStress(n), jinu: n => talkJinu(n), ring: n => talkRing(n),
    stock: n => talkStock(n), predict: n => talkPredict(n), mart: () => talkMart(), radio: n => talkRadio(n), vend: () => talkVend(), orch: n => talkOrch(n),
  };
  const propTalk = id => { const f = PROP_TALK[id] || PARK_TALK[id] || More.talk[id]; return f && More.wrap(id, f); };
  function pay(n, label) {
    if (p.gold < n) { UI.toast('돈이 부족해!'); UI.burst(['돈 없음 ㅋㅋ', '파산 ㅋㅋ'], 2); return false; }
    addGold(-n, label);
    return true;
  }
  async function talkFountain() {
    const c = await UI.dialog([{ name: '도네 분수', text: '소원 대신 도네를 던지는 분수다. 바닥에 동전이 수북하다.', choices: ['1,000원 던진다', '10,000원 던진다', '안 던진다'] }]);
    const amt = [1000, 10000][c];
    if (!amt || !pay(amt, '분수')) return;
    UI.sfx('coin');
    UI.kane(amt === 1000 ? pick(DATA.kaneThanksCheon) : DATA.kaneThanksWang, 400);
    UI.burst('fountain', 3);
    const r = rnd();
    if (r < 0.1) {
      addGold(amt * 5, '분수의 보답');
      UI.cutin('smile', '분수 잭팟!', '던진 돈이 다섯 배로 돌아왔다', '#ffd43b', 1700);
      UI.burst(['ㄷㄷㄷ', '잭팟 ㄷㄷ', '근본 분수'], 3);
    } else if (r < 0.45) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (amt === 1000 ? 0.2 : 0.6));
      pf('분수의 가호 (HP 회복)', '#74c0fc', 15);
    } else pf('끝.', '#dee2e6', 16);
  }
  async function talkKaraoke() {
    const kk = pu('kegyeongho');
    const c = await UI.dialog([{ key: kk, name: '왕코노래방', text: '왕코노래방에 오신 걸 환영합니다~ 한 곡에 2,000원! 뭐 부를래?',
      choices: ['나를 슬프게 하는 사람들 (케경호 ver.)', '유스핀미', '뭉탱이월드', '안 부른다'] }]);
    if (c == null || c > 2 || !pay(2000, '노래방')) return;
    const song = [
      { who: kk, lines: ['니 니게~ 니 니게~', '(박자가 엇나간다)', '(고음에서 염소 소리가 난다)'], score: () => Math.floor(rnd() * 30) },
      { who: 'soul', lines: ['유 스핀 미 롸운 롸운~', '(춤까지 춘다)', '(유스핀미 시절 생각이 난다)'], score: () => 55 + Math.floor(rnd() * 46) },
      { who: 'mungtaengi', lines: ['뭉탱이 월드~', '뭉탱이로 있다가 유링게숭~ 아이그냥~', '두두두두두담취랓! 슈슉 슈슉!'], score: () => 35 + Math.floor(rnd() * 66) },
    ][c];
    see(song.who);
    UI.sfx('soul');
    UI.burst('karaoke', 6, 2600);
    await UI.dialog(song.lines.map(t => say(song.who, t, '케저씨 (노래 중)')));
    const sc = song.score();
    UI.cutin(song.who, `점수 ${sc}점`, sc < 30 ? '케경호 인증 · 염소 소리' : sc >= 90 ? '왕코노래방 명예의 전당!' : '앵콜!', sc < 30 ? '#ff6b6b' : '#ffd43b', 1900);
    if (sc >= 90) addGold(10000, '노래방 상금');
    S.viewers += 1500 + Math.floor(rnd() * 2500);
    S.donaT = Math.min(S.donaT, 2.5);
    UI.kane(sc < 30 ? '내가 더 잘 부를 수 있다니까!' : '오옹 쏘울이야 쏘울~', 1400);
  }
  async function talkNoin() {
    const ak = pu('arcade');
    const c = await UI.dialog([{ key: ak, name: '킹오브 오락기', text: '옆자리에 "노인"이 앉아 있다... 한 판 1,000원.' + (S.noinLoss ? ` (지금 ${S.noinLoss}연패 중)` : ''),
      choices: ['노인한테 한판 해요', '구경만 한다'].concat(S.noinLoss >= 2 ? ['개헌한다 (지난 판은 무효!)'] : []) }]);
    if (c === 2) {
      // 개헌: 판수를 늘리고 지난 패배를 무효로 (11수)
      const was = S.noinLoss; S.noinLoss = 0; S.gaeheon++;
      UI.cutin(ak, '개헌!', `${was}연패는 무효! 이제부터 ${S.gaeheon > 1 ? '또 ' : ''}새 판이다`, '#f59f00', 1800);
      UI.kane(pick(['지난 판은 연습이에요~ 이제부터 진짜!', '이번 판부터 본게임이에요~', '5판 3선승... 아니 7판 4선승!']), 1200);
      UI.burst(['개헌 ㅋㅋㅋ', '또 개헌함', '11수 ㄷㄷ', '헌법 바뀜', '노인 표정 봐라'], 5, 1600);
      save(); return;
    }
    if (c !== 0 || !pay(1000, '오락기')) return;
    UI.sfx('hit');
    UI.burst('noin', 5, 1800);
    await sleep(800);
    if (rnd() < 0.14 + Math.min(0.2, S.noinLoss * 0.02)) {
      const was = S.noinLoss; S.noinLoss = 0;
      addGold(9000, '노인전 승리');
      UI.cutin(ak, '노인전 승리!', was ? `${was}연패 끝 · 노인 탈주` : '노인 탈주', '#40c057', 1900);
      UI.burst('noinWin', 5);
      UI.kane('봤냐맨이야!', 1200);
    } else {
      S.noinLoss++;
      await UI.dialog([
        { name: '노인', text: '니 하는 플레이 보이 예전에 하더놈 같은데, 이제 얼굴까고 하는 갑지.' },
        { name: '노인', text: '돈 좀 버냐? 개노잼 놀아라.' },
        say('player', `아이고난!!! (${S.noinLoss}연패)`, '케저씨'),
      ]);
      UI.chat(UI.randNick(), pick(['케인인님 한판 해요', '나니 TV', '히카리가 TV', '죽었어(내가)']));
      if (rnd() < 0.5) UI.kane('그래, 너 잘났어!', 900);
      if (S.noinLoss === 5) UI.burst(['5꽉러 ㄷㄷ', '5꽉 ㅋㅋㅋ', '5판 다 졌네', '개헌 각'], 4, 1800);
      if (S.noinLoss === 9) { UI.toast('전설의 9연패 재현...'); UI.burst(['9연패 ㄷㄷ', '노인전 재현', '근본'], 4); }
    }
    save();
  }
  async function talkShrine() {
    const c = await UI.dialog([{ key: 'mungtaengi', name: '뭉탱교 성소', text: '분홍 우비를 입은 뭉신상이 서 있다. 헌금함에 "그에게 돈과 제물을 바치노라"라고 써 있다.',
      choices: ['헌금한다 (3,000원)', '그냥 간다'] }]);
    if (c !== 0 || !pay(3000, '헌금')) return;
    S.blessT = 90;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
    UI.cutin('mungtaengi', '모두 뭉탱신에게 뭉-멘', '뭉신의 가호 · 90초 동안 코 도네 면제', '#f783ac', 2100);
    UI.burst('shrine', 6);
    UI.sfx('soul');
  }
  async function talkPear() {
    const c = await UI.dialog([{ name: '겨울배 노점', text: '얘! 겨울배가 맛있단다. 하나에 1,500원. (가을게는 품절)', choices: ['겨울배 산다 (1,500원)', '안 산다'] }]);
    if (c !== 0 || !pay(1500, '겨울배')) return;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.45);
    pf('겨울배 냠 (HP +45%)', '#d8f5a2', 15);
    UI.burst('pear', 4);
    UI.kane('배가 달아...', 900);
    UI.sfx('coin');
  }
  function headlines() {
    const st = S.stats, L = [
      `[속보] 뭉탱이 월드 코 도네 누적 ${st.ko}건... 케저씨 "너 빚 많아!"`,
      '[단독] 한탕이 "계약서 깠다구!"... 확인해 보니 진짜 읽었음',
      '[사회] 무빙맨, 동인천역 앞을 마하 9로 통과... 목격자 "뭉탱이로 있었다"',
      '[연예] 케경호 왕코노래방 출몰... "니 니게~" 박자 실종',
      `[스포츠] 노인전 ${S.noinLoss}연패 중인 케저씨 "아이고난"`,
      '[날씨] 오늘 밤 달밤 주의보... 피에 미친 케인 출몰 예상',
      `[경제] 케저씨 잔고 ${won(p.gold)}... 전문가 "${p.gold < 0 ? '파산' : '절세'}"`,
      '[국제] 스키비야 공화국 "코가 큰 사람이 미인" 공식 입장',
      '[교육] 케인능력고사 오답 속출... 흐음맨 "정답하고 관련이 없기만 해봐"',
      '[문화] 뭉탱교 신도 급증... "모두 뭉탱신에게 뭉-멘"',
      '[생활] 겨울배 노점 인기... 상인 "얘! 겨울배가 맛있단다"',
      '[스포츠] 케저씨, 타지리리님 매니저로 링 입장... 관중 일제히 "뭉탱이!"',
      '[경제] 새벽 비밀경제 방송... 뭉탱지수 빨간불 · 파란불 반복',
      '[생활] 편의점 1+1 행사... 시민들 "당연히 누려야 할 권리"',
      '[문화] 인천 기타 오케스트라 공연... 단원은 0명, 관객은 만석',
    ];
    if (S.pieces) L.push(`[정치] 뭉탱이 조각 ${S.pieces}/5 모여... 케황 "근본이로다"`);
    if (st.kills) L.push(`[사건] 야생의 케인 ${st.kills}마리 쓰러져... 케협 "미션 도네 받습니다"`);
    if (S.skibiya) L.push('[국제] 케저씨, 스키비야 공화국 시민권 취득... "스키비야!"');
    return L;
  }
  async function talkNews() {
    const L = headlines(), out = [];
    while (out.length < 3 && L.length) out.push(L.splice(Math.floor(rnd() * L.length), 1)[0]);
    await UI.dialog(out.map(t => ({ name: '뭉탱일보 가판대', text: t })));
    UI.burst('news', 3);
  }
  async function talkSalon() {
    const cuts = ['케인인님 한판 해요 컷', '왕 불쌍맨 컷', '이걸 왜 해 ㅋㅋ 컷', '투블럭 컷', '위기의식과 경각심 컷'];
    const c = await UI.dialog([{ name: '케인 헤어살롱', text: '어서 오세요~ 케인인님 머리 변천사 그대로 잘라 드립니다. 한 번에 5,000원!', choices: ['오늘의 컷 (메뉴판에서 아무거나)', '위기의식과 경각심 컷', '염색', '안 자른다'] }]);
    if (c == null || c > 2 || !pay(5000, '미용실')) return;
    if (c === 2) {
      await UI.dialog([{ name: '케인 헤어살롱', text: '염색 끝! ...근데 손님 머리가 좀 곰팡이 같은데요?' }, say('player', '염색약이라구우우!!', '케저씨')]);
      UI.burst(['곰팡이 ㅋㅋㅋ', '곰팡팡님', '염색약이라구우우!!'], 4);
      return;
    }
    const cut = c === 1 ? cuts[4] : pick(cuts);
    UI.cutin('smile', cut + ' 완성!', '머리빨 · 시청자 수 증가', '#74c0fc', 1700);
    S.viewers += 2000 + Math.floor(rnd() * 2000);
    UI.burst(['머리 근본', 'ㄷㄷ', '잘생겼다맨이야', cut === cuts[4] ? '위기의식과 경각심' : '케인인님 한판 해요'], 4);
  }
  async function talkSkibiya() {
    const n = '스키비야 공화국 대사관';
    const lines = [{ name: n, text: '스키비야 공화국에 오신 것을 환영합니다. 공용어는 코언어, 코가 큰 사람이 미인입니다.' }];
    let grant = false;
    if (S.skibiya) lines.push({ name: n, text: '이미 우리 시민이시군요. 스키비야!' });
    else if (S.stats.ko >= 10) {
      lines.push({ name: n, text: `입국 심사: 코 도네 ${S.stats.ko}개 확인. 코가 충분히 크시군요!` }, { name: n, text: '시민권을 드립니다. 정착 지원금 20,000원도 받으세요. 스키비야!' });
      S.skibiya = grant = true;
    } else lines.push({ name: n, text: `입국 심사: 코 도네 ${S.stats.ko}개. 시민권은 코 10개부터입니다. 코를 더 모아 오세요.` });
    await UI.dialog(lines);
    if (grant) { addGold(20000, '정착 지원금'); UI.burst(['스키비야!', '스키비야 공화국 만세', 'ㄷㄷ'], 4); save(); }
  }
  // 방음부스: 스틱틱님 · 의자자님 · 크리스스님 · 곰팡팡님 · 지하실 · 누수
  async function talkBooth(n) {
    const ak = pu('arcade');
    const c = await UI.dialog([
      { name: '방음부스', text: '케저씨의 방음부스. 천장에선 물이 똑똑 새고(누수), 책상엔 곰팡팡님이 피어 있다. 방음은... 잘 모르겠다.' },
      { name: '방음부스', text: S.stickBroke ? '구석에 부러진 前 스틱틱님이 누워 있다... 뭘 할까?' : '스틱틱님, 의자자님, 구부러진 크리스스님이 보인다. 뭘 할까?',
        choices: [S.stickBroke ? '새 스틱틱님 들이기 (5,000원)' : '스틱틱님으로 킹오브 연습', '의자자님에게 대리방송을 맡긴다', '크리스스님을 펴 준다', '지하실 문을 연다'] }]);
    if (c == null) return;
    UI.burst('booth', 2);
    if (c === 0) {
      if (S.stickBroke) {
        if (!pay(5000, '스틱틱님')) return;
        S.stickBroke = false;
        UI.cutin(ak, '現 스틱틱님 입주!', '前 스틱틱님은 벽에 걸어 두었다', '#4dabf7', 1700);
        UI.burst(['現 스틱틱님 ㅊㅊ', '前 스틱틱님 ㅠㅠ', '스틱틱님 근본'], 3);
        save(); return;
      }
      UI.sfx('hit');
      await UI.dialog([say(ak, '투랴 투랴 아~ 소랴! 진시구다!', '케저씨 (연습 중)'), say(ak, '(동인천 룰: 같은 콤보는 3번까지)', '킹오브 협회 기술표')]);
      if (rnd() < 0.3) {
        S.stickBroke = true;
        UI.cutin(ak, '스틱틱님이 前 스틱틱님이 되었다', '너무 세게 눌렀다... 얼마나 쓸쓸해요', '#868e96', 2000);
        UI.burst(['前 스틱틱님 ㅠㅠ', '스틱틱님 사망', 'ㅋㅋㅋㅋㅋ', '얼마나 쓸쓸해요', '지뢰진 ㄷㄷ', '스틱 팔치녀', '은평구 대지진'], 5);
        S.shake = Math.max(S.shake, 10);
        UI.kane('내가 알아서 한다구우우우우웃!', 1500);
      } else {
        p.kofT = 60;
        UI.cutin(ak, '킹오브 감 잡음!', '60초 동안 치명타 확률 업 · 콤보에 기술명', '#f59f00', 1800);
        UI.burst(['진시구다', '센세', '케적수 급의 실력', '동인천 역가드'], 4);
      }
      save();
    } else if (c === 1) {
      $('#fade').classList.add('on');
      await sleep(600);
      S.clock += DAY * 0.04;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35); p.mp = Math.min(p.maxMp, p.mp + p.maxMp * 0.35);
      S.viewers += 1500 + Math.floor(rnd() * 2000);
      await sleep(400);
      $('#fade').classList.remove('on');
      UI.cutin('player', '의자자님 대리방송 37분', '시청자가 더 늘었다 · HP·MP 회복', '#adb5bd', 1900);
      UI.burst(['의자자님 방송 근본', '케저씨보다 재밌음', '37분 ㄷㄷ', '의자자님 ㅊㅊ', '올해 안 해'], 5, 2000);
      UI.kane('방송의 기준이 무너졌다...', 2000);
    } else if (c === 2) {
      const ch = n && n.ref && n.ref.chris;
      if (ch) { ch.want = 0; setTimeout(() => { ch.want = 0.55; }, 2600); }
      await UI.dialog([{ name: '크리스스님', text: '(허리를 쭉 펴 줬다... 판지가 삐걱거린다)' }]);
      UI.burst(['크리스스님ㅠㅠ', '크리스스님ㅠㅠ', '다시 꺾인다 ㅋㅋ', '판지 ㅠㅠ'], 4);
      if (S.time - (S.chrisT || -99) > 60) { S.chrisT = S.time; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.2); pf('크리스스님의 가호 (HP 회복)', '#ffa8a8', 15); }
    } else if (c === 3 && rnd() < 0.8) { await More.talk.cellar(n); } else {
      const r = rnd();
      if (r < 0.4) {
        await UI.dialog([{ name: '지하실', text: '바닥이 축축하다... 누수 웅덩이에서 젖은 만원짜리를 주웠다!' }]);
        addGold(10000, '지하실'); UI.burst(['누수 ㅋㅋㅋ', '어~ 오태식이~', '젖은 돈도 돈'], 3);
      } else if (r < 0.75) {
        await UI.dialog([{ name: '지하실', text: '곰팡팡님이 지하실 가득 번식해 있다...' }, say('player', '징그러!', '케저씨')]);
        UI.burst(['징그러!', '곰팡팡님 ㄷㄷ', 'ㅋㅋㅋㅋ'], 4);
      } else {
        await UI.dialog([{ name: '지하실', text: '(출입 금지) 라고 써 있다. 문이 안 열린다.' }, say('player', '금지 금지~', '케저씨')]);
      }
    }
  }
  async function talkHuk() {
    const n = UI.hukCount || 0;
    const c = await UI.dialog([{ key: 'hantangdoll', name: '「헉」 기념비', text: `2024·2025 올해의 채팅 1위 「헉」. 오늘 채팅창에서 「헉」이 ${n}번 나왔다.`,
      choices: ['같이 「헉」 한다', '뭐가 헉이냐구!', '그냥 간다'] }]);
    if (c === 0) {
      UI.burst('huk', 14, 1500);
      pf('헉', '#ffd43b', 22, 1.4);
      UI.kane('뭐가 헉이냐구!', 1700);
    } else if (c === 1) {
      UI.kane('뭐가 헉이냐구!', 200);
      UI.burst(['헉', '모과헉', '헉', '헉헉', '헉'], 6, 1400);
    } else return;
    see('hantangdoll');
    if (!S.hukGift && n >= 100) {
      S.hukGift = true;
      setTimeout(() => { addGold(20000, '헉 100번 달성'); UI.cutin('hantangdoll', '헉 100회 달성!', '올해의 채팅 기념 상금 20,000원', '#ffd43b', 1900); }, 1200);
      save();
    } else if (!S.hukGift) setTimeout(() => UI.toast(`채팅 「헉」 ${n}/100 · 100번 모이면 기념 상금`, 2400), 900);
  }
  async function talkTennis() {
    const c = await UI.dialog([{ name: '거대 테니스공', text: '표지판: "이 공은 연두색입니다 (노란색 아님)". 그래서 이 공은 무슨 색일까?', choices: ['노란색', '연두색'] }]);
    if (c == null) return;
    if (c === 0) {
      UI.burst(['노란색인데?', '난고?', 'ㅋㅋㅋㅋ', '노란색 맞잖아'], 4);
      await UI.dialog([say('player', '연두색이라구우우우우웃!', '케저씨'), say('player', '눈 있어 없어?!', '케저씨')]);
      S.shake = Math.max(S.shake, 6);
    } else {
      UI.kane('그래요~', 300);
      UI.burst(['연두색 맞음 ㅇㅇ', '형광 연두', '그래요~'], 3);
      if (!S.tennisOk) { S.tennisOk = true; addGold(5000, '연두색 인정'); save(); }
      else pf('연두색 인정', '#c0eb75', 15);
    }
  }
  async function talkTemp() {
    const c = await UI.dialog([{ name: '수온 측정판', text: '오늘의 수온: 적당함. 그 아래에 누가 적어 놨다. "수온은 적당한가?"', choices: ['수온은 적당한가?', '발만 담가 본다', '그냥 간다'] }]);
    if (c == null || c > 1) return;
    UI.burst('temp', 4);
    if (S.tempCd > 0) { pf('수온: 아까랑 똑같이 적당함', '#a5d8ff', 14); return; }
    S.tempCd = 60;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (c === 0 ? 0.3 : 0.2));
    pf(c === 0 ? '수온은 적당했다 (HP 회복)' : '발이 시원하다 (HP 회복)', '#74c0fc', 15);
    if (c === 0) UI.kane('수온은 적당한가~', 600);
  }
  // 비밀경제 전광판: 새벽 주식 얘기 방송 제목 [케인] 비밀경제
  async function talkStock(n) {
    const bd = n.ref && n.ref.board;
    const c = await UI.dialog([{ name: '비밀경제 전광판', text: '새벽에만 켜진다는 [케인] 비밀경제 전광판. 뭉탱지수가 깜빡인다. (빨강은 오름, 파랑은 내림)',
      choices: ['뭉탱지수에 넣는다 (10,000원)', '차트만 본다', '그냥 간다'] }]);
    const clear = () => setTimeout(() => { if (S.title === '[케인] 비밀경제' && !UI.modalOpen) setTitle(''); }, 30000);
    if (c === 1) { setTitle('[케인] 비밀경제'); UI.burst(['비밀경제 ㄷㄷ', '새벽 방송 각', '차트 보는 케저씨'], 3); clear(); return; }
    if (c !== 0) return;
    if (S.stockCd > 0) { pf(`장 마감... (${Math.ceil(S.stockCd)}초 뒤 개장)`, '#adb5bd', 14); return; }
    if (!pay(10000, '비밀경제')) return;
    S.stockCd = 45;
    setTitle('[케인] 비밀경제');
    pf('매수 완료... 두근두근', '#ffe066', 15);
    await sleep(1800);
    const r = rnd();
    if (r < 0.3) { if (bd) bd.kick = 3; addGold(25000, '떡상'); UI.cutin('smile', '떡상!', '10,000원 → 25,000원', '#e03131', 1700); UI.burst('stockUp', 5); UI.kane('봤냐맨이야!', 600); }
    else if (r < 0.75) { if (bd) bd.kick = -2; addGold(5000, '반토막'); UI.burst('stockDown', 4); UI.kane('아이고난!', 500); }
    else { if (bd) bd.kick = -4; UI.cutin('sorry', '상장폐지...', '10,000원 → 0원', '#1c7ed6', 1700); UI.burst('stockZero', 5); }
    clear();
  }
  // 승부예측: 다음 보스전 결과를 맞히면 "예측 성공"
  async function talkPredict(n) {
    const bd = n.ref && n.ref.board;
    if (S.pred) { await UI.dialog([{ name: '승부예측 게시판', text: `이미 예측했다: "${S.pred.win ? '케저씨 승리' : '케저씨 패배'}". 다음 보스전 결과를 기다리는 중...` }]); return; }
    const c = await UI.dialog([{ name: '승부예측 게시판', text: '다음 보스전, 케저씨는 이길까? 5,000원 걸고 맞히면 12,000원.', choices: ['케저씨 승리에 건다', '케저씨 패배에 건다', '그냥 간다'] }]);
    if (c !== 0 && c !== 1) return;
    if (!pay(5000, '승부예측')) return;
    S.pred = { win: c === 0 };
    if (bd) { bd.bet = c === 0 ? '케저씨 승리' : '케저씨 패배'; bd.msg = ''; bd.win = Math.max(0.2, Math.min(0.85, bd.win + (c === 0 ? 0.05 : -0.05))); bd.dirty = true; }
    UI.burst(c === 0 ? ['승리 ㄱㄱ', '믿습니다', '케저씨 이긴다'] : ['패배에 걸었대 ㅋㅋ', '배신자 ㅋㅋ', '현실적이네'], 3);
    if (c === 1) UI.kane('뒤넘스럽다!', 500);
    save();
  }
  function resolvePred(won) {
    if (!S.pred) return;
    const ok = S.pred.win === won; S.pred = null;
    const t = (World3D.talkSpots || []).find(s => s.id === 'predict'), bd = t && t.board;
    if (bd) { bd.bet = null; bd.msg = ok ? '예측 성공' : '예측 실패'; bd.win = Math.max(0.2, Math.min(0.85, bd.win + (won ? 0.04 : -0.04))); bd.dirty = true; }
    setTimeout(() => {
      if (ok) { addGold(12000, '예측 성공'); UI.burst('predOk', 5, 1600); UI.toast('승부예측 성공! +12,000원'); }
      else { UI.burst('predNo', 3); UI.toast('승부예측 실패... 5,000원 증발'); }
    }, 1500);
  }
  // 편의점 1+1: 당누 (1+1은 당연히 누려야 할 권리)
  async function talkMart() {
    const c = await UI.dialog([{ name: '뭉탱 편의점', text: '오늘의 행사: 전 품목 1+1. 매대에 "1+1은 당연히 누려야 할 권리"라고 써 있다.' + (S.martCd > 0 ? ` (재고 입고까지 ${Math.ceil(S.martCd)}초)` : ''),
      choices: ['코코닭 치킨 1+1 (3,000원)', '쏘울 드링크 1+1 (4,000원)', '그냥 간다'] }]);
    const it = ['chicken', 'soul'][c];
    if (!it) return;
    if (S.martCd > 0) { pf('1+1 재고 소진... 곧 입고', '#adb5bd', 14); UI.burst(['재고 없음 ㅋㅋ', '당누 실패'], 2); return; }
    if (!pay([3000, 4000][c], '1+1')) return;
    S.martCd = 60;
    S.items[it] += 2;
    pf(`${c ? '쏘울 드링크' : '코코닭 치킨'} ×2 (1+1)`, '#69db7c', 16, 1.3);
    UI.burst('mart', 4);
    UI.sfx('coin');
  }
  // 고장 난 라디오: 같은 말을 또 함
  async function talkRadio(n) {
    const r = n.ref && n.ref.radio, y0 = hAt(n.x, n.z);
    const c = await UI.dialog([{ name: '고장 난 라디오', text: '벤치 위 낡은 라디오. 지지직... 같은 말을 자꾸 또 한다.', choices: ['듣는다', '탁 친다', '그냥 간다'] }]);
    if (c === 0) {
      const l = pick(DATA.kaneIdle).replace('뭉탱이들아', '****들아');
      if (r) r.talk = 6;
      for (let k = 0; k < 3; k++) setTimeout(() => floater(n.x, y0 + 1.4 + k * 0.5, n.z, `"${l}"`, '#ffe8a3', 14, 1.6), k * 900);
      await sleep(2800);
      UI.burst('radio', 4);
    } else if (c === 1) {
      S.shake = Math.max(S.shake, 3); UI.sfx('hit');
      if (rnd() < 0.35) { floater(n.x, y0 + 1.5, n.z, '♪ You Spin Me Round', '#f783ac', 16, 2); UI.burst(['유스핀미 ㄷㄷ', '유스핀미 나왔다', '라디오 고쳐짐?'], 3); }
      else { floater(n.x, y0 + 1.5, n.z, '지지직... (조용)', '#adb5bd', 14, 1.4); UI.burst(['때리니까 고쳐짐 ㅋㅋ', '아날로그 수리'], 2); }
    }
  }
  // 자판기: 쏘울 드링크 · 겨울배 주스 (가끔 덤 · 가끔 돈만 먹음)
  async function talkVend() {
    const c = await UI.dialog([{ name: '자판기', text: '쏘울 드링크 · 겨울배 주스 자판기. 버튼 옆에 "돈 먹으면 발로 차지 마세요"라고 써 있다.', choices: ['쏘울 드링크 (3,000원)', '겨울배 주스 (1,000원)', '그냥 간다'] }]);
    if (c !== 0 && c !== 1) return;
    if (!pay([3000, 1000][c], '자판기')) return;
    UI.sfx('blip');
    await sleep(600);
    const r = rnd();
    if (r < 0.12) { pf('덜컹... 아무것도 안 나왔다', '#adb5bd', 15); UI.burst('vendFail', 3); return; }
    const two = r > 0.9;
    if (c === 0) { S.items.soul += two ? 2 : 1; pf(two ? '쏘울 드링크 ×2 (덤!)' : '쏘울 드링크 +1', '#ffd43b', 15); }
    else { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (two ? 0.5 : 0.25)); pf(two ? '겨울배 주스 ×2 (HP +50%)' : '겨울배 주스 (HP +25%)', '#d8f5a2', 15); }
    UI.burst(two ? ['덤 ㄷㄷ', '자판기 혜자', '당누'] : 'vend', 2);
    UI.sfx('coin');
  }
  // 인천 기타 오케스트라: TTS가 잘못 읽은 이름 그대로
  async function talkOrch(n) {
    const o = n.ref && n.ref.orch;
    const c = await UI.dialog([{ name: '인천 기타 오케스트라', text: 'TTS가 읽어 준 이름 그대로 생겨 버린 오케스트라. 기타만 의자에 앉아 있고 단원은 0명이다.', choices: ['연주를 청한다 (1,000원)', '그냥 간다'] }]);
    if (c !== 0 || !pay(1000, '오케스트라')) return;
    if (o) o.play = 8;
    UI.sfx('soul');
    UI.burst('orch', 5, 1800);
    if (S.orchCd <= 0) { S.orchCd = 90; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3); p.mp = Math.min(p.maxMp, p.mp + p.maxMp * 0.3); pf('기타 선율에 힐링 (HP · MP +30%)', '#ffc9c9', 15, 1.5); }
    else pf('♪ 앵콜!', '#ffc9c9', 15);
  }
  // 레슬링 링: 2023 타지리 내한 경기 때 케인이 매니저로 링에 섬 · 2024엔 링에 난입
  async function talkRing(n) {
    const c = await UI.dialog([{ name: '뭉탱이 월드 레슬링 링', text: '타이탄트론에 "뭉탱이월드 (뭉탱이와 타지리 Remix)"가 걸려 있다. 타지리리님 내한 경기 때 케인이 매니저로 링에 올랐던 날을 기념한 링이다.',
      choices: ['매니저로 입장한다', '링에 난입한다', '"타지리리님 한판 해요!" (경기 시작)', '그냥 간다'] }]);
    if (c == null || c === 3) return;
    if (c === 0) {
      await UI.dialog([{ name: '링 아나운서', text: '청코너~ 오늘의 매니저... 뭉탱이 월드~ 케이이인!' }]);
      UI.burst('ring', 8, 1800);
      UI.sfx('boss');
      if (S.ringCd > 0) { pf('관중: 뭉탱이! 뭉탱이!', '#ffd43b', 16); return; }
      S.ringCd = 75; p.ringT = 45;
      S.viewers += 2000 + Math.floor(rnd() * 2000);
      UI.cutin('mungtaengi', '매니저 입장!', '관중: "뭉탱이!" · 45초 동안 공격력 +5', '#1c7ed6', 1900);
    } else if (c === 1) {
      const g = hAt(n.x, n.z);
      S.shake = Math.max(S.shake, 12); UI.sfx('slam');
      Actors.shock(n.x, g + 0.9, n.z, 5, 0.6, '#ffe066');
      Actors.burst(n.x, g + 1.4, n.z, '#ffe066', 24, 7, 0.25);
      pf('케인 난입!', '#ff922b', 20, 1.4);
      UI.burst('ringIn', 6, 1500);
    } else if (c === 2) {
      UI.kane('타지리리님 한판 해요~', 300);
      UI.burst('ringTj', 4, 1400); await sleep(500); await Match.menu();
    }
  }
  async function talkCamp() {
    const c = await UI.dialog([{ name: '선발대 캠프', text: '늪 한가운데 선발대 캠프. 모닥불이 타닥타닥 타고, 깃발엔 "선발대에게 영광을!"이라고 써 있다.',
      choices: ['선발대에게 영광을!', '모닥불 앞에서 쉰다', S.campLoot ? '보급품 상자 (텅 빔)' : '선발대 보급품을 연다', '그냥 간다'] }]);
    if (c == null || c === 3) return;
    if (c === 0) {
      UI.burst('camp', 6, 1600);
      UI.kane('선발대에게 영광을!', 500);
      pf('선발대에게 영광을!', '#ffe066', 18, 1.4);
      S.viewers += 500 + Math.floor(rnd() * 800);
    } else if (c === 1) {
      if (S.campCd > 0) { pf(`불씨가 약하다... (${Math.ceil(S.campCd)}초 뒤)`, '#ffc078', 14); return; }
      S.campCd = 90;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5); p.mp = Math.min(p.maxMp, p.mp + p.maxMp * 0.5);
      pf('모닥불 휴식 (HP · MP +50%)', '#ffa94d', 16, 1.6);
      UI.kane(pick(['피곤이 피곤이다~', '어~ 따뜻하다~', '자~ 잠시 쉬어 갑니다~']), 600);
      UI.burst(['불멍 ㄷㄷ', '선발대 휴식', '캠프 근본', '고구마 구워'], 3);
      UI.sfx('soul');
    } else if (c === 2) {
      if (S.campLoot) { await UI.dialog([{ name: '선발대 보급품', text: '이미 다 꺼냈다. 상자엔 "선발대 보급품"이라는 글씨만 남았다... 갔어...' }]); return; }
      S.campLoot = true;
      S.items.calm += 2; S.items.soul += 1;
      UI.cutin('mungtaengi', '선발대 보급품!', '진정제 ×2 · 쏘울 드링크 ×1', '#4dabf7', 1700);
      UI.kane('어~ 오태식이~', 600);
      UI.burst(['어~ 오태식이~', '보급 ㄷㄷ', '선발대에게 영광을!', '당누'], 4);
      UI.sfx('piece');
      save();
    }
  }
  async function talkStress(n) {
    const m = n && n.ref && n.ref.meter;
    const st = S.stats;
    const v = Math.max(0.05, Math.min(1, 0.12 + st.deaths * 0.09 + st.ko * 0.012 + (p.gold < 0 ? 0.25 : 0) + S.noinLoss * 0.05 + (p.hp < p.maxHp * 0.3 ? 0.15 : 0) + (S.boss ? 0.1 : 0)));
    if (m) { m.want = v; m.hold = 9; }
    UI.sfx('laser');
    pf('측정 중... 삐빅', '#ced4da', 14);
    await sleep(1100);
    const pc = Math.round(v * 100);
    const why = [st.deaths ? `사망 ${st.deaths}번` : '', st.ko ? `코 ${st.ko}개` : '', p.gold < 0 ? '빚' : '', S.noinLoss ? `노인전 ${S.noinLoss}연패` : ''].filter(Boolean).join(' · ') || '딱히 없음';
    const tier = v < 0.45 ? ['평온', '평온하다. 재미쓰세요~', '#51cf66'] : v < 0.75 ? ['화병', '...화병 날 것 같아요~', '#fcc419'] : ['장염', '그 스트레스가... 장염이 된다!', '#ff6b6b'];
    floater(n.x, hAt(n.x, n.z) + 3.9, n.z, `스트레스 ${pc}% · ${tier[0]}`, tier[2], 18, 2);
    const c = await UI.dialog([{ name: '스트레스 측정기', text: `측정 결과: ${pc}% (${tier[0]}). 원인: ${why}. — ${tier[1]}`,
      choices: ['진정제를 하나 받는다', '그냥 간다'] }]);
    if (v >= 0.75) { UI.burst('stress', 4); UI.kane('그 스트레스가... 장염이 된다', 500); }
    else if (v >= 0.45) UI.burst(['화병 ㄷㄷ', '화병 날 것 같아요', '진정제 먹어'], 2);
    else UI.burst(['평온 ㄷㄷ', '도인이네', '재미쓰세요~'], 2);
    if (c !== 0) return;
    if (S.stressCd > 0) { pf(`진정제 통이 비었다 (${Math.ceil(S.stressCd)}초 뒤 채워짐)`, '#a5d8ff', 14); return; }
    S.stressCd = 120;
    S.items.calm++;
    pf('진정제 +1', '#74c0fc', 17, 1.2);
    UI.sfx('ok');
  }
  // 지누텔라 (지누 + 누텔라): 자리 비우면 채팅에 "지누텔라 생성 중..."
  function jinuChat(n = 5, over = 2400) { UI.burst(DATA.chatEvent.jinu, n, over); }
  function jinuDona(away) {
    const nick = UI.randNick(), amount = (1 + Math.floor(rnd() * 3)) * 1000, line = pick(DATA.kaneJinu), msg = '지누텔라 생성 중...'; S.stats.dona += amount; see('jangyeom');
    UI.chat(nick, `${won(amount)} 후원: ${msg}`, { cls: 'dona' }); UI.donation({ nick, amount, msg, kane: away ? '' : line, key: 'jangyeom', cls: 'curve', ms: 4600 }); addGold(amount, '도네'); if (!away) UI.kane(line, 1700);
  }
  async function talkJinu(n) {
    const st = n.ref && n.ref.jinu, S0 = S; if (!st || st.busy) return;
    if (S.boss) { UI.toast('지금은 급한 일이 따로 있어'); return; }
    const c = await UI.dialog([{ key: 'jangyeom', name: '지누텔라 생성소', text: '지누 + 누텔라. 장염 늪에 딱 하나 있는 화장실인데, 굵은 관이 옆에 있는 큰 병으로 이어져 있다. ...왜 이어져 있지?', choices: ['들어간다', '못 본 걸로 한다'] }]);
    if (c !== 0 || S !== S0 || S.mode !== 'play' || S.locked) return;
    if (S.jinuCd > 0) { pf(`지누텔라 재고 없음 (${Math.ceil(S.jinuCd)}초 뒤)`, '#d8b08a', 15, 1.4); return; }
    S.locked = true; for (const k in keys) keys[k] = false; joy.x = joy.y = 0; p.moving = false; st.open = 1; UI.sfx('blip'); p.x = st.at[0]; p.z = st.at[1]; p.y = gAt(p.x, p.z); p.dir = { x: -st.f[0], z: -st.f[1] }; CAM.yaw = Math.atan2(st.f[0], st.f[1]) + 0.42; CAM.fix = st; await sleep(650); p.inv = 9; S.hidePlayer = true; st.open = 0; await sleep(350);
    if (S === S0) { st.k = 0; st.busy = true; S.idleT = 0.01; setTitle('[케인] 쉼'); jinuChat(8, 4200); setTimeout(() => { if (S === S0) jinuDona(true); }, 900); UI.sfx('laser'); }
    await sleep(4700); st.busy = false; st.open = 1; setTimeout(() => { if (CAM.fix === st) CAM.fix = null; }, 1100); const ok = S === S0; if (ok) { S.hidePlayer = false; S.locked = false; S.idleT = 0; p.inv = 0.6; } setTimeout(() => { st.open = 0; }, 900); if (!ok || S.mode !== 'play') return;
    S.jinuCd = 60; S.items.jar = (S.items.jar || 0) + 3; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.6); p.mp = Math.min(p.maxMp, p.mp + p.maxMp * 0.3);
    UI.sfx('quest'); UI.cutin('jangyeom', '지누텔라 ×3', `지누 + 누텔라 · ${isTouch() ? '병 버튼' : '7번 키'}으로 던지면 다들 도망감 · 속 편해짐 (HP +60%)`, '#a4622f', 2300);
    UI.burst(DATA.chatEvent.jinuBack, 5, 2400); UI.kane(pick(DATA.kaneJinu), 1500); setTitle(''); save();
  }
  function throwJar() {
    let dir = (mouse && aimAt(mouse.x, mouse.y)) || p.dir; dir = autoAim(dir, 14); let D = 8, bd = 15;
    for (const m of S.mons) { const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz) || 0.01; if (d < bd && (dx * dir.x + dz * dir.z) / d > 0.93) { bd = d; D = d; } }
    D = clamp(D, 2.5, 14); const T = 0.32 + D / 17, h0 = 1.5; p.dir = { x: dir.x, z: dir.z }; p.swing = 0; S.items.jar--;
    shoot(p.x, p.z, Math.atan2(dir.z, dir.x), D / T / U, { kind: 'jar', from: 'p', life: 5, h: h0, vh: 11 * T - h0 / T, dmg: 0 }); UI.sfx('swing');
  }
  function splatJar(x, z) {
    const y = Math.max(hAt(x, z), 0); let n = 0; Actors.burst(x, y + 0.3, z, '#5a3218', 26, 6, 0.24); Actors.shock(x, y + 0.1, z, 4.2, 0.4, '#a4622f'); UI.sfx('puung'); S.hazards.push({ x, z, r: 2.4, life: 5, dps: 0, tick: 9e9, obj: Actors.hazard(x, y, z, 2.4, '#4a2611', '#1c0d04') });
    for (const m of S.mons.slice()) {
      const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz) || 1; if (d > 5.4 + m.rad) continue; n++;
      if (m.boss) { m.calmT = Math.max(m.calmT, 2.5); bossSay(m, '우웩', '#d8b08a', 24); } else m.ickT = 5; damageMon(m, p.atk * (m.boss ? 2.2 : 1.6), null, null, true);
    }
    UI.burst(DATA.chatEvent.jinuHit, n ? 4 : 2, 1800); if (n && rnd() < 0.5) UI.kane(pick(DATA.kaneJinu), 900);
  }
  async function talkChest(n) {
    const t = n.ref, id = t ? t.n : -1;
    if (S.chests.includes(id)) {
      await UI.dialog([{ name: '보물 상자', text: '이미 열린 상자다. 텅 비었다... 갔어...' }]);
      return;
    }
    S.chests.push(id);
    if (t && t.chest) t.chest.want = 1;
    UI.sfx('piece');
    UI.kane('어~ 오태식이~', 400);
    UI.burst('chest', 4);
    const g = 5000 + Math.floor(rnd() * 4) * 5000;
    spray(n.x, n.y + 1, n.z, g, 6);
    const it = pick(['chicken', 'soul', 'calm', 'chicken']);
    S.items[it] = (S.items[it] || 0) + 1;
    const nm = { chicken: '코코닭 치킨', soul: '쏘울 드링크', calm: '진정제' }[it];
    floater(n.x, n.y + 2.2, n.z, `${won(g)} + ${nm}`, '#ffd43b', 18, 1.8);
    const left = (World3D.talkSpots || []).filter(s => s.id === 'chest').length - S.chests.length;
    setTimeout(() => UI.toast(left > 0 ? `보물 상자 ${S.chests.length}개 열었다 · 남은 상자 ${left}개` : '보물 상자를 전부 열었다! 오태식이~', 2400), 900);
    if (left === 0) addGold(30000, '상자 전부 열기');
    save();
  }
  function setTitle(t) {
    if (S.title === t) return;
    S.title = t;
    const el = document.querySelector('.chat-head b');
    if (el) el.textContent = t || '케인 · 뭉탱이 월드';
  }

  // 소품 · NPC 틱: 마하9 측정기, NPC 혼잣말, 뭉신의 가호
  function propTick(dt) {
    if (S.blessT > 0) { S.blessT -= dt; if (S.blessT <= 0) UI.toast('뭉신의 가호가 끝났다'); }
    if (p.kofT > 0) { p.kofT -= dt; if (p.kofT <= 0) UI.toast('킹오브 감이 떨어졌다'); }
    if (p.dakT > 0) { p.dakT -= dt; if (p.dakT <= 0) UI.toast('닭도리탕 힘이 끝났다'); }
    if (p.jukT > 0) p.jukT -= dt;
    if (p.ringT > 0) { p.ringT -= dt; if (p.ringT <= 0) UI.toast('관중 함성이 잦아들었다'); }
    for (const q of Park3D.pads) if (!S.pads[q.id] && !fly && Math.hypot(q.x - p.x, q.z - p.z) < 4.5) padFound(q.id);
    flipTick(dt); if (S.danceT > 0) { S.danceT -= dt; if (rnd() < dt * 9) { const m = S.mons.length ? pick(S.mons) : p; floater(m.x + (rnd() - 0.5), (m === p ? headOf(p) : headOf(m)) + 0.3, m.z, pick(['♪', '♫', '♬']), pick(['#ffe066', '#ff9bd0', '#8ce9ff']), 24, 0.9); } }
    else if (!S.boss && !busy()) { S.danceCd -= dt; if (S.danceCd <= 0) { if (S.mons.filter(m => Math.hypot(m.x - p.x, m.z - p.z) < 26).length >= 2) { S.danceCd = 190 + rnd() * 120; danceEvent(); } else S.danceCd = 6; } }
    S.campCd -= dt; S.stressCd -= dt; S.jinuCd -= dt; S.jinuIdle -= dt; S.jinuEat -= dt; S.ringCd -= dt; S.stockCd -= dt; S.martCd -= dt; S.orchCd -= dt;
    // 숫말선언: "지금부터 말 안 하고 플레이합니다" → 금방 말함
    if (S.muteT > 0) {
      S.muteT -= dt; S.muteBreak -= dt;
      if (S.muteBreak <= 0 && S.muteBreak + dt > 0) {
        UI.kane(pick(['...아니 근데 이건 좀 아니지 않나?', '...아 이건 말해야 돼', '...한 마디만 할게요']), 500);
        UI.burst(['말 안 한다며 ㅋㅋ', '숫말선언 ㅋㅋ', '3초 컷', '말 안 한다며', 'ㅋㅋㅋㅋ'], 5, 1600);
      }
    }
    S.tempCd -= dt; S.ugCd -= dt; S.ruleCd -= dt; S.whiffCd -= dt; S.wadeCd -= dt;
    // 바다에 발 담그면: 수온은 적당한가
    if (S.wadeCd <= 0 && S.region === 'beach' && hAt(p.x, p.z) < -0.25) { S.wadeCd = 150; UI.chat(UI.randNick(), '수온은 적당한가'); UI.burst('temp', 2, 2000); }
    // 가만히 있으면: 37분
    if (p.moving || p.dashT > 0 || p.swing >= 0 || !p.grounded) S.idleT = 0;
    else { S.idleT += dt; if (S.idleT > 20 && S.idleT - dt <= 20 && S.jinuIdle <= 0 && !S.boss && !busy() && !blocking() && !S.locked) { S.jinuIdle = 90; S.jinuWait = 1; jinuDona(true); jinuChat(7, 5200); } if (S.idleT > 37 && S.idleT - dt <= 37) { UI.burst(['37분 ㄷㄷ', '자리 비움?', '또 37분이냐', '케저씨 어디감', '의자자님 방송 중'], 4, 2500); setTitle('[케인] 쉼'); } }
    if (S.idleT === 0 && S.jinuWait) { S.jinuWait = 0; UI.burst(DATA.chatEvent.jinuBack, 4, 2000); UI.kane(pick(DATA.kaneJinu), 900); }
    if (S.idleT === 0 && S.title === '[케인] 쉼') setTitle(S.boss ? '[케인] 할일함' : '');
    S.machCd -= dt;
    const mc = World3D.talkSpots && World3D.talkSpots.find(t => t.id === 'mach');
    if (mc && S.machCd <= 0 && Math.hypot(p.x - mc.x, p.z - mc.z) < 6) {
      if (p.dashT > 0) {
        S.machCd = 6;
        floater(mc.x, hAt(mc.x, mc.z) + 3.2, mc.z, '측정 결과: 마하 9', '#ff6b6b', 20, 1.8);
        UI.burst('mach', 4); UI.sfx('laser');
      } else if (p.moving) {
        S.machCd = 9;
        floater(mc.x, hAt(mc.x, mc.z) + 3.2, mc.z, '마하 0.02 (대시하면 마하 9)', '#ffe066', 14, 1.6);
      }
    }
    S.barkT -= dt;
    if (S.barkT <= 0) {
      S.barkT = 3.5 + rnd() * 3;
      const near = S.npcs.filter(n => n.actor && DATA.npcBarks[n.id] && !n.bark && CAM.talk !== n && Math.hypot(n.x - p.x, n.z - p.z) < 13);
      if (near.length) { const n = pick(near); n.bark = { text: rnd() < 0.4 && S.met.kehwang ? pick(S.won ? DATA.story.wonRumor : DATA.story.rumor[Math.min(5, S.pieces)]) : pick(DATA.npcBarks[n.id]), t: 0 }; }
    }
    for (const n of S.npcs) if (n.bark) { n.bark.t += dt; if (n.bark.t > 3.4) n.bark = null; }
  }

  async function talkKetki() {
    if (S.met.ketki) {
      const q = S.q || quest();
      await UI.dialog([say('ketki', S.won ? '44번 버스 타고 집에 간다며? 가기 전에 한판 더!' : `지금은 "${q.obj}"! 화면 오른쪽 위에 적혀 있어.`),
        say('ketki', '도네 닉네임이나 메시지에 "코"가 있으면 하나당 ' + koP().toLocaleString('ko-KR') + '원씩 빠지는 거 알지? 빚지면 케숙이네 가게에서 밴이야.')]);
      return;
    }
    await UI.dialog([
      say('ketki', '하늘에서 뿌웅 하고 떨어지길래 놀랐잖아! 난 전학생 케트키. 케인이랑 치트키를 합쳐서 케트키야.'),
      say('player', '아니 나 방송 중이었는데? 집에 가야 돼. 방음부스에 불도 안 끄고 왔어.', '케저씨'),
      say('ketki', '집에 가려면 동인천역에서 44번 버스를 타야 하는데... 요즘 그 버스가 안 서.'),
      say('player', '버스가 왜 안 서?', '케저씨'),
      say('ketki', '정류장에 뭉탱이가 없거든. 자세한 건 저기 북쪽 궁전의 케황한테 물어봐! 노란 표시만 따라가면 돼.'),
    ]);
    S.met.ketki = 1; UI.sfx('quest'); save();
  }
  const BOSS_WHERE = { chunjat: '북서쪽 춘잣의 숲', kogoemul: '북동쪽 코괴물 사막', halla: '북쪽 할아방탱이 설원',
    dragon: '남동쪽 은평구', jangyeom: '남서쪽 장염 늪' };
  async function talkKehwang() {
    if (S.won) {
      await UI.dialog([say('kehwang', '뭉탱이 월드에 평화가 찾아왔도다. 짐은 이만 자러 간다.'), say('sleep', '잤어....', '케황')]);
      return;
    }
    const left = DATA.pieceBosses.filter(b => !S.bossesDown[b]);
    if (S.pieces >= 5) {
      await UI.dialog([say('kehwang', '다섯 조각이 모두 모였구나!'), say('kehwang', '남쪽 동인천역 버스정류장으로 가라. 무빙맨이 기다린다.')]);
      return;
    }
    const lines = [];
    if (!S.met.kehwang) {
      lines.push(say('kehwang', '짐이 케황이니라. 이 왕관은... 신경 쓰지 마라.'));
      lines.push(say('kehwang', '동인천역 정류장은 본디 한 줄 서기가 아니었다. 다들 그냥 뭉탱이로 있다가, 44번 버스가 오면 눈치껏 탔느니라.'));
      lines.push(say('movingman', '그냥 뭉탱이로 있단 말이야.', '그날의 무빙맨'));
      lines.push(say('kehwang', '헌데 무빙맨이 지 혼자! 새치기를 했다. 그 바람에 뭉탱이가 다섯 조각으로 깨져 온 섬에 흩어졌고, 사람이 없으니 버스도 서지 않는다.'));
      lines.push(say('player', '그럼 저 집에 못 가요?', '케저씨'));
      lines.push(say('kehwang', '조각을 주운 놈들이 하나씩 끌어안고 내놓질 않느니라. 다섯 조각을 되찾으면 정류장에 다시 뭉탱이가 생길 것이다.'));
      lines.push(say('kehwang', '첫 조각은 북서쪽 춘잣의 숲에 있다. 가거라, 선발대에게 영광을!'));
    } else lines.push(say('kehwang', S.pieces ? `벌써 ${S.pieces}개나 모았구나! 근본이로다. 정류장에 사람이 ${S.pieces}명 돌아왔다더라.` : '아직 여기 있느냐? 북서쪽 숲이니라.'));
    if (S.met.kehwang) lines.push(say('kehwang', '남은 조각: ' + left.map(b => DATA.bosses[b].name + '(' + BOSS_WHERE[b] + ')').join(', ')));
    await UI.dialog(lines);
    if (!S.met.kehwang) { S.met.kehwang = S.met.ketki = 1; UI.sfx('quest'); UI.news(DATA.story.news[nextBoss()] || DATA.story.news.station); setTimeout(() => { if (S.mode === 'play') hint('map'); }, 1500); save(); }
  }
  async function talkInn() {
    const c = await UI.dialog([say('sleep', '어서 와... 한숨 자고 갈래? 숙박은 공짜야.', '여관 주인'),
      { key: 'sleep', name: '여관 주인', text: '자고 가면 아침이 되고 체력이 다 찬다.', choices: ['잔다', '안 잔다'] }]);
    if (c !== 0) return;
    $('#fade').classList.add('on');
    setTitle('[케인] 쉼');
    await sleep(700);
    S.clock = Math.ceil(S.clock / DAY) * DAY + DAY * 0.05;
    p.hp = p.maxHp; p.mp = p.maxMp;
    dropMons(m => !m.boss);
    await sleep(500);
    $('#fade').classList.remove('on');
    UI.react('sleep', '잤어....', 2600);
    UI.burst('sleep', 4);
    UI.kane('출근하니? 피곤하니? 잠 못잤니? 난 자고 싶으면 잔다!', 900);
    setTimeout(() => { if (S.title === '[케인] 쉼') setTitle('[케인] 코피한잔'); }, 2500);
    setTimeout(() => { if (S.title === '[케인] 코피한잔') setTitle(''); }, 40000);
    save();
  }
  async function talkSorry() {
    await UI.dialog([say('sorry', '죄송합니다...', '사과맨'), say('sorry', '뭘 잘못했는지는 모르겠지만 일단 죄송합니다.', '사과맨'),
      say('sorry', '(때리면 안 될 것 같은 기분이 든다)', '사과맨')]);
  }
  function hitSorry(npc) {
    if (S.sorryCd > 0) return;
    S.sorryCd = 3;
    see('ansorry');
    UI.react('ansorry', '안죄송하다!', 2200);
    UI.burst('sorry', 4);
    UI.sfx('boom');
    const dx = p.x - npc.x, dz = p.z - npc.z, d = Math.hypot(dx, dz) || 1;
    knockPlayer(dx / d * 2.7, dz / d * 2.7);
    p.vy = 6; p.grounded = false;
    floater(npc.x, headOf(npc) + 0.4, npc.z, '안죄송하다!', '#ff8787', 20);
  }
  async function talkSoul() {
    const day = Math.floor(S.clock / DAY);
    const lines = [say('soul', '오옹 쏘울이야 쏘울~', '쏘울 케인'), say('soul', '내 노래는 다 자작곡이야. 만나면 나쁜 친구~ 저작권 방송~', '쏘울 케인')];
    if (S.soulDay !== day) {
      lines.push(say('soul', '한 곡 들려줄게. MP가 다 찰 거야.', '쏘울 케인'));
      await UI.dialog(lines);
      S.soulDay = day;
      UI.sfx('soul');
      p.mp = p.maxMp;
      pf('쏘울 충전!', '#b197fc', 16);
      UI.burst(['오옹 쏘울이야 쏘울', '쏘울 ㄷㄷ', '근본'], 3);
    } else {
      lines.push(say('soul', '오늘 공연은 끝났어. 내일 또 와~', '쏘울 케인'));
      await UI.dialog(lines);
    }
  }
  async function talkOldkane() {
    if (!S.skills[2]) {
      await UI.dialog([say('oldkane', '과거의 나다... 뽀오.'), say('oldkane', '이 연구소에서 실험맨이 태어났지. 저 수조 안에 있는 것들은... 묻지 마라.'),
        say('oldkane', '너에게 실험맨의 힘을 주마. 2번을 눌러 봐. 뭐가 나올지는 나도 몰라.')]);
      S.skills[2] = true;
      see('experiment');
      UI.cutin('experiment', '실험맨 획득!', '스킬 2 · 무슨 일이 일어날지 모름', '#7a5cff', 2000);
      UI.burst('exp', 4);
      save();
    } else {
      await UI.dialog([say('oldkane', '실험은 언제나 사기야.'), say('answer', '정답! 사기!', '과거의 케인')]);
      see('answer');
    }
  }
  async function talkBankrupt() {
    if (p.gold < 0) {
      await UI.dialog([say('bankrupt', '너도 빚쟁이구나...'), say('bankrupt', '몬스터 잡아서 갚아. 빚 있으면 상점에서 밴이야.')]);
      return;
    }
    const c = await UI.dialog([say('bankrupt', '파산했어... 코 도네만 수십 개 받았거든.'),
      { key: 'bankrupt', text: '10,000원만 빌려줄래? 진정제 두 개 줄게.', choices: ['빌려준다 (-10,000원)', '안 빌려준다'] }]);
    if (c === 0) {
      if (p.gold < 10000) { UI.toast('돈이 부족해!'); return; }
      addGold(-10000);
      S.items.calm += 2;
      UI.toast('진정제 2개를 받았다');
      UI.burst(['착하다', '근본', '사기 아님?'], 3);
    } else UI.burst(['ㅋㅋㅋㅋ', '냉정 ㄷㄷ'], 2);
  }
  async function talkHantang() {
    if (S.hq === 0 || S.hq === 2) { await hantangQuest(); return; }
    const c = await UI.dialog([say('hantang', '안녕! 나는 한탕이야. ALTI에서 왔어!', '한탕이'),
      { key: 'hantang', name: '한탕이', text: '무슨 얘기 할래?', choices: ['한탕이 귀엽다', '너 NFT로 한탕 했다며?', '한탕이 인형 어디서 팔아?'] }]);
    if (c === 0) {
      UI.burst(['한탕이 귀엽다', '한탕이 근본', 'ㅁㅌㅇ', '헉'], 4);
      await UI.dialog([say('hantang', '헤헤. 2024 밈 월드컵 우승자다구!', '한탕이')]);
    } else if (c === 1) {
      UI.burst('hantang', 16, 1800);
      UI.kane('뭐가 헉이야!', 1300);
      await sleep(1700);
      see('contract');
      UI.cutin('contract', '계약서 깠다구!!', '코인 같은 거 없었다니까!', '#ff8a00', 2300);
      UI.sfx('boom');
      S.shake = 12;
      await sleep(2100);
      await UI.dialog([say('hantang', '한탕은 무슨 한탕이야! 계약서 다 공개했다구!', '한탕이'),
        say('player', '(억울함이 느껴진다...)', '케저씨')]);
      UI.burst(['ㅋㅋㅋㅋ', '계약서 깠다구', '억울 ㅋㅋ', '헉', 'ㅋㅋㅋㅋㅋ'], 5);
    } else if (c === 2) {
      await UI.dialog([say('hantangdoll', '케숙이네 가게에서 55,900원에 팔아! 펫이 돼서 돈도 주워준다구. 헉.', '한탕이')]);
      see('hantangdoll');
    }
  }
  async function talkBusstop() {
    const nm = '동인천역 버스정류장';
    if (S.boss && S.boss.d.final) return;
    if (S.won) {
      const c = await UI.dialog([{ name: '44번 버스', text: S.ended ? '44번 버스가 또 서 있다. 유리창에 손자국이 가득하다.' : '문이 열렸다. 이걸 타면 집에 갈 수 있다.' }, { key: 'player', name: '케저씨', text: S.ended ? '한 번 더 탈까?' : '이제 집에 가자. 방음부스 불도 꺼야 되고.', choices: ['탄다', '아직 더 놀래'] }]);
      if (c === 0) rideHome();
      return;
    }
    if (S.pieces < 5) {
      await UI.dialog([{ name: nm, text: S.pieces ? `뭉탱이로 서 있는 사람이 ${S.pieces}명. 버스가 서려면 다섯 명은 있어야 할 것 같다.` : '아무도 없다. 44번 버스가 그냥 지나가 버린다...' },
        S.pieces ? { name: '정류장 사람', text: pick(DATA.story.queue) } : say('movingman', '그냥 뭉탱이로 있단 말이야.', '어디선가 들리는 목소리')]);
      return;
    }
    const c = await UI.dialog([{ name: nm, text: '다섯 명이 모였다. 이제 누가 봐도 뭉탱이다. 멀리서 버스 소리가 들린다...', choices: ['버스를 기다린다', '아직은...'] }]);
    if (c !== 0) return;
    if (S.bossesDown.movingman) { if (S.met.bus) { parkBus(); finalFight('gatpa'); } else busArrives(); } else meetMovingman();
  }
  async function talkKehyeop() {
    if (S.mission) {
      const m = S.mission;
      await UI.dialog([say('kehyeop', `진행 중인 미션: ${m.label} ${m.got}/${m.need} · 남은 시간 ${Math.ceil(m.time)}초 · 성공 시 ${won(m.reward)}`, '케협')]);
      return;
    }
    const m = makeMission();
    const c = await UI.dialog([say('kehyeop', '케인TV 협회, 케협이다. 미션 도네가 들어왔어.', '케협'),
      { key: 'kehyeop', name: '케협', text: `미션: ${m.label} ${m.need}마리 처치 (${m.time}초). 성공하면 ${won(m.reward)}, 실패하면 10% 차감.`, choices: ['수락', '거절'] }]);
    if (c === 0) startMission(m, '케협');
  }

  // ---------- 미션 ----------
  function makeMission() {
    const regs = ['wild', 'forest', 'desert', 'snow', 'lab', 'beach', 'swamp', 'city'];
    const r = pick(regs);
    const type = pick(DATA.spawnTable[r])[0];
    const d = DATA.monsters[type];
    const label = type === 'wild' ? '야생의 케인' : d.name;
    return { type, label, need: 4 + Math.floor(rnd() * 4), got: 0, time: 120, reward: (2 + Math.floor(rnd() * 5)) * 10000, region: r };
  }
  function startMission(m, nick) {
    S.mission = m;
    UI.toast('새로운 미션 도착!', 1600);
    UI.burst('mission', 2);
    UI.chat(nick, `미션: ${m.label} ${m.need}마리 처치 (${m.time}초) · 성공 시 ${won(m.reward)}`, { cls: 'dona' });
    UI.kane('미션 받았습니다~ 갑니다~', 600);
  }
  function missionKill(m) {
    const ms = S.mission; if (!ms) return;
    if (ms.type === m.type) {
      ms.got++;
      if (ms.got >= ms.need) {
        const res = pick(['양심 성공', '괘씸 성공', '일괄 성공']);
        addGold(ms.reward, '미션');
        UI.cutin('answer', '미션 성공!', res + ' · ' + won(ms.reward), '#40c057', 1800);
        UI.kane(`미션 성공! ${res}~ ${won(ms.reward)} 감사합니다`, 500);
        UI.burst(['ㅊㅊ', '미션 성공 ㄷㄷ', '근본'], 4);
        S.mission = null;
      }
    }
  }

  // ---------- 상점 ----------
  function iconKey(k) { return k.startsWith('pool:') ? (ZZAL.poolUse(k.slice(5))[0] || 'smile') : k; }
  function openShop() {
    see('kesuk');
    if (p.gold < 0) {
      see('bankrupt');
      UI.react('bankrupt', '너 빚 많아! 그때까지는 밴이야!', 2600);
      UI.burst('debt', 4);
      UI.dialog([say('kesuk', '너 빚 많아! 그때까지는 밴이야!', '케숙이'), say('bankrupt', `(현재 빚: ${won(-p.gold)})`, '케저씨')]);
      return;
    }
    UI.modal((box, close) => {
      const draw = () => {
        box.innerHTML = '';
        const head = document.createElement('div'); head.className = 'm-head';
        head.appendChild(ZZAL.imgEl('kesuk', 'm-por'));
        head.insertAdjacentHTML('beforeend', '<div><h2>케숙이네 가게</h2><p>어서오세요~ 케숙이네 가게예요~</p><p class="gold"></p></div>');
        head.querySelector('.gold').textContent = '가진 돈: ' + won(p.gold);
        box.appendChild(head);
        const list = document.createElement('div'); list.className = 'shop-list';
        for (const it of DATA.shop) {
          const row = document.createElement('div'); row.className = 'shop-row';
          const c = document.createElement('canvas'); c.width = c.height = 64;
          ZZAL.drawHead(c.getContext('2d'), iconKey(it.icon), 32, 32, 29);
          row.appendChild(c);
          const info = document.createElement('div'); info.className = 'info';
          info.innerHTML = '<b></b><small></small><span class="own"></span>';
          info.querySelector('b').textContent = it.name + ' · ' + won(it.price);
          info.querySelector('small').textContent = it.desc;
          info.querySelector('.own').textContent = it.once ? (S.hasPet ? '보유 중' : '') : it.eat ? '그 자리에서 먹음' : '보유: ' + (S.items[it.id] || 0);
          row.appendChild(info);
          const b = document.createElement('button'); b.className = 'btn';
          b.textContent = it.once && S.hasPet ? '구매 완료' : '사기';
          b.disabled = !!(it.once && S.hasPet);
          b.onclick = () => buy(it, draw);
          row.appendChild(b);
          list.appendChild(row);
        }
        box.appendChild(list);
        const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
        box.appendChild(cl);
      };
      draw();
    }, { cls: 'shop' });
  }
  function buy(it, redraw) {
    if (p.gold < it.price) { UI.toast('돈이 부족해!'); UI.sfx('no'); return; }
    p.gold -= it.price;
    UI.sfx('coin');
    if (it.id === 'doll') {
      S.hasPet = true; makePet();
      see('hantangdoll');
      UI.closeModal();
      UI.cutin('hantangdoll', '한탕이 인형 획득!', '55,900원 · 이제 돈을 주워준다', '#2b8a3e', 2000);
      UI.burst('hantang', 10, 1600);
      UI.kane('뭐가 헉이야!', 1500);
    } else if (it.eat) {
      UI.closeModal();
      p.hp = p.maxHp; p.mp = p.maxMp; p.dakT = 30;
      pf('닭도리탕! (닭볶음탕 아님) · 30초 공격력 업', '#ff8787', 17, 1.6);
      Actors.burst(p.x, p.y + 1.2, p.z, '#ff8787', 12, 3, 0.14);
      UI.burst(['쩝쩝맨', '닭도리탕 근본', '닭볶음탕 아님 ㅋㅋ', '먹방 ㄷㄷ'], 3);
      UI.kane('닭도리탕이라구! 닭볶음탕 아니야!', 1200); jinuAtMeal();
    } else {
      S.items[it.id] = (S.items[it.id] || 0) + 1;
      if (it.id === 'chicken') see(iconKey(it.icon));
      redraw();
    }
    save();
  }

  // ---------- 뽑기 (무카이) ----------
  function openGacha() {
    see('mukai');
    const prevTitle = S.title;
    setTitle('[케인] 비밀경제');
    UI.modal((box, close) => {
      box.innerHTML = '';
      const head = document.createElement('div'); head.className = 'm-head';
      head.appendChild(ZZAL.imgEl('mukai', 'm-por'));
      head.insertAdjacentHTML('beforeend', '<div><h2>무카이 뽑기</h2><p>한판마안~ 10,000원! 안 본 짤이 나오면 도감에 등록돼.</p><p class="gold"></p></div>');
      box.appendChild(head);
      const res = document.createElement('div'); res.className = 'gacha-res';
      res.innerHTML = '<div class="gacha-empty">?</div>';
      box.appendChild(res);
      const row = document.createElement('div'); row.className = 'row';
      const b = document.createElement('button'); b.className = 'btn big'; b.textContent = '한판마안~ (10,000원)';
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
      row.appendChild(b); row.appendChild(cl); box.appendChild(row);
      const upd = () => { head.querySelector('.gold').textContent = '가진 돈: ' + won(p.gold); };
      upd();
      b.onclick = () => {
        if (p.gold < 10000) { UI.toast('돈이 부족해! 파산각'); UI.sfx('no'); return; }
        p.gold -= 10000;
        const all = ZZAL.allKeys().filter(ZZAL.has);
        const unseen = all.filter(k => !S.seen[k]);
        const key = unseen.length && rnd() < 0.7 ? pick(unseen) : pick(all);
        const r = rnd();
        const rar = r < 0.03 ? ['근본', 'ur'] : r < 0.15 ? ['SR', 'sr'] : r < 0.45 ? ['R', 'r'] : ['N', 'n'];
        const isNew = !S.seen[key];
        S.seen[key] = 1;
        res.innerHTML = '';
        const card = document.createElement('div'); card.className = 'gcard ' + rar[1];
        card.appendChild(ZZAL.imgEl(key));
        const cap = document.createElement('div'); cap.className = 'cap';
        cap.textContent = `[${rar[0]}] ${ZZAL.picName(key)}` + (isNew ? '  NEW!' : '  (중복 · 2,000원 환급)');
        card.appendChild(cap);
        res.appendChild(card);
        if (!isNew) p.gold += 2000;
        if (rar[1] === 'ur') { p.gold += 30000; UI.burst('gachaRare', 8, 1500); UI.kane('근본 떴다! 3만원 보너스~'); UI.sfx('piece'); }
        else { UI.burst('gacha', 2); UI.sfx(isNew ? 'ok' : 'coin'); }
        upd();
        save();
      };
    }, { cls: 'gacha', onClose: () => { if (S.title === '[케인] 비밀경제') setTitle(prevTitle === '[케인] 비밀경제' ? '' : prevTitle || ''); } });
  }

  // ---------- 퀴즈 (흐음맨) ----------
  function openQuiz() {
    see('heumman');
    // 사진에 이름이 분명히 보이는 짤만 (배역용 대역 얼굴은 퀴즈로 안 냄)
    const keys2 = ZZAL.quizKeys();
    if (keys2.length < 4) { UI.toast('짤이 부족해서 퀴즈를 못 내'); return; }
    let raf = 0;
    UI.modal((box, close) => {
      const ans = pick(keys2);
      const opts = [ans];
      while (opts.length < 4) { const k = pick(keys2); if (!opts.includes(k)) opts.push(k); }
      opts.sort(() => rnd() - 0.5);
      box.innerHTML = '';
      const head = document.createElement('div'); head.className = 'm-head';
      head.appendChild(ZZAL.imgEl('heumman', 'm-por'));
      head.insertAdjacentHTML('beforeend', '<div><h2>흐음맨의 짤 퀴즈</h2><p>흐음... 이 짤은 뭐게? 빨리 맞힐수록 상금이 커.</p></div>');
      box.appendChild(head);
      const c = document.createElement('canvas'); c.width = c.height = 280; c.className = 'quiz-cv';
      box.appendChild(c);
      const prize = document.createElement('p'); prize.className = 'gold'; box.appendChild(prize);
      const row = document.createElement('div'); row.className = 'quiz-opts';
      box.appendChild(row);
      const g = c.getContext('2d');
      const t0 = performance.now();
      let done = false;
      const reward = () => Math.max(1000, Math.round((8000 - (performance.now() - t0) / 1000 * 800) / 100) * 100);
      const tick = () => {
        if (done) return;
        const el = (performance.now() - t0) / 1000;
        ZZAL.drawPixel(g, ans, 280, 280, Math.max(5, 34 - el * 3.6));
        prize.textContent = '지금 맞히면 ' + won(reward());
        raf = requestAnimationFrame(tick);
      };
      tick();
      opts.forEach(k => {
        const b = document.createElement('button'); b.className = 'btn'; b.textContent = ZZAL.picName(k);
        b.onclick = () => {
          if (done) return;
          done = true; cancelAnimationFrame(raf);
          ZZAL.drawPixel(g, ans, 280, 280, 1);
          row.querySelectorAll('button').forEach(x => { x.disabled = true; if (x.textContent === ZZAL.picName(ans)) x.classList.add('good'); });
          see(ans);
          if (k === ans) {
            const r = reward();
            p.gold += r;
            prize.textContent = '정답! ' + won(r) + ' 획득';
            UI.react('answer', '정답! 사기!'); see('answer');
            UI.burst('quizOk', 4); UI.sfx('ok');
          } else {
            b.classList.add('bad');
            prize.textContent = '땡! 정답은 「' + ZZAL.picName(ans) + '」';
            UI.react('whatisthis', '이게 뭐냐구 이게!'); see('whatisthis');
            UI.burst('quizNo', 4); UI.sfx('no');
          }
          const more = document.createElement('div'); more.className = 'row';
          const again = document.createElement('button'); again.className = 'btn'; again.textContent = '한 문제 더';
          again.onclick = () => { openQuiz(); };
          const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
          more.appendChild(again); more.appendChild(cl); box.appendChild(more);
          save();
        };
        row.appendChild(b);
      });
    }, { cls: 'quiz', onClose: () => cancelAnimationFrame(raf) });
  }

  // ---------- 미술관 · 도감 ----------
  function openGallery(fromNpc) {
    if (fromNpc) {
      see('vankane');
      UI.burst('gallery', 3);
    }
    const gh = UI.modal((box, close) => {
      const all = ZZAL.allKeys().filter(ZZAL.has);
      const seenN = all.filter(k => S.seen[k]).length;
      box.innerHTML = '';
      const head = document.createElement('div'); head.className = 'm-head';
      head.appendChild(ZZAL.imgEl('vankane', 'm-por'));
      head.insertAdjacentHTML('beforeend', `<div><h2>뭉탱이 반 케인 미술관 · 도감</h2><p>모은 짤 ${seenN} / ${all.length} · 짤 6개마다 공격력 +1 (지금 +${atkBonus()})</p><p>몬스터를 잡거나, 대화하거나, 뽑기·퀴즈로 짤을 모아.</p></div>`);
      box.appendChild(head);
      const view = document.createElement('div'); view.className = 'gal-view hidden';
      box.appendChild(view);
      const grid = document.createElement('div'); grid.className = 'gal-grid';
      for (const k of all) {
        const cell = document.createElement('button'); cell.className = 'gal-cell' + (S.seen[k] ? '' : ' locked');
        if (S.seen[k]) {
          const c = document.createElement('canvas'); c.width = 120; c.height = 90;
          ZZAL.drawRect(c.getContext('2d'), k, 0, 0, 120, 90);
          cell.appendChild(c);
          const s = document.createElement('span'); s.textContent = ZZAL.picName(k); cell.appendChild(s);
          cell.onclick = () => {
            view.innerHTML = '';
            view.appendChild(ZZAL.imgEl(k, 'gal-big'));
            const cap = document.createElement('div'); cap.className = 'gal-cap';
            const slot = ZZAL.SLOTS[k];
            const role = slot && ZZAL.picName(k) !== slot.name ? `「${slot.name}」 역 · ${slot.where}` : slot ? slot.where : '랜덤 풀 (몬스터 · 광고판 · 뽑기)';
            cap.innerHTML = '<b></b><small></small><p class="kane-line"></p>';
            cap.querySelector('b').textContent = ZZAL.picName(k);
            cap.querySelector('small').textContent = '게임 속 자리: ' + role;
            const line = pick(DATA.galleryLines);
            cap.querySelector('.kane-line').textContent = '케인: ' + line;
            view.appendChild(cap);
            const x = document.createElement('button'); x.className = 'btn'; x.textContent = '목록으로';
            x.onclick = () => view.classList.add('hidden');
            view.appendChild(x);
            view.classList.remove('hidden');
            UI.kane(line);
          };
        } else {
          cell.innerHTML = '<div class="q">?</div><span>???</span>';
        }
        grid.appendChild(cell);
      }
      box.appendChild(grid);
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
      box.appendChild(cl);
    }, { cls: 'gallery' });
    quickModal = { kind: 'gallery', h: gh };
  }

  // ---------- 지도 ----------
  // ---------- 관광 안내도 ----------
  // 섬(뭉탱이 얼굴)을 옛날 보물 지도처럼 그림. 한 번 그려 두고 다시 씀
  let mapBase = null;
  function paintMap() {
    if (mapBase) return mapBase;
    const N = 1400, M = 90, H2 = World3D.HALF, sc = (N - M * 2) / (H2 * 2), X = v => M + (v + H2) * sc, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), F = '"Black Han Sans","Noto Sans KR",sans-serif';
    const TXL = []; let sd = 7; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; const cv2 = (w, h) => { const q = document.createElement('canvas'); q.width = w; q.height = h; return q; };
    // 종이 · 바다
    g.fillStyle = '#f3e3bd'; g.fillRect(0, 0, N, N); g.save(); g.beginPath(); g.roundRect(34, 34, N - 68, N - 68, 40); g.clip(); const sea = g.createRadialGradient(N / 2, N / 2, 300, N / 2, N / 2, 900); sea.addColorStop(0, '#8ed7dc'); sea.addColorStop(0.6, '#5fbccb'); sea.addColorStop(1, '#3f97b4'); g.fillStyle = sea; g.fillRect(0, 0, N, N);
    g.strokeStyle = 'rgba(255,255,255,.34)'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 210; i++) { const x = R() * N, y = R() * N, w = 9 + R() * 12; g.beginPath(); g.arc(x, y, w, Math.PI * 1.15, Math.PI * 1.85); g.arc(x + w * 1.7, y, w, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    // 섬: 땅 모양을 떠서 테두리(먹선 · 물거품)를 두름
    const mk = cv2(N, N), mg = mk.getContext('2d'), m0 = cv2(H2 * 2, H2 * 2), q0 = m0.getContext('2d'), im = q0.createImageData(H2 * 2, H2 * 2); for (let j = 0; j < H2 * 2; j++) for (let i = 0; i < H2 * 2; i++) { const h = World3D.heightAt(i - H2 + 0.5, j - H2 + 0.5); im.data[(j * H2 * 2 + i) * 4 + 3] = clamp((h + 0.15) * 2.2, 0, 1) * 255; } q0.putImageData(im, 0, 0); mg.imageSmoothingQuality = 'high'; mg.drawImage(m0, M, M, N - M * 2, N - M * 2);
    const tint = col => { const q = cv2(N, N), a = q.getContext('2d'); a.drawImage(mk, 0, 0); a.globalCompositeOperation = 'source-in'; a.fillStyle = col; a.fillRect(0, 0, N, N); return q; }, ring = (col, r, al) => { const q = tint(col); g.globalAlpha = al; for (let k = 0; k < 28; k++) g.drawImage(q, Math.cos(k / 28 * 6.2832) * r, Math.sin(k / 28 * 6.2832) * r); g.globalAlpha = 1; };
    ring('#c9f1ef', 34, 0.05); ring('#ffffff', 20, 0.08); g.save(); g.translate(10, 16); g.globalAlpha = 0.35; g.drawImage(tint('#14384a'), 0, 0); g.restore(); ring('#33211a', 7, 1); ring('#fff6dc', 2.2, 1);
    const land = cv2(N, N), lg = land.getContext('2d'); lg.imageSmoothingQuality = 'high'; const air = World3D.aerial(renderer, 1400); lg.filter = air ? 'saturate(1.18) contrast(1.06) brightness(1.08)' : 'none'; lg.drawImage(air || World3D.minimap, M, M, N - M * 2, N - M * 2); lg.filter = 'none'; lg.globalCompositeOperation = 'destination-in'; lg.drawImage(mk, 0, 0); lg.globalCompositeOperation = 'source-atop'; lg.fillStyle = 'rgba(255,224,150,.1)'; lg.fillRect(0, 0, N, N);
    for (const [bx, bz] of World3D.FACE.blush) { const q = lg.createRadialGradient(X(bx), X(bz), 6, X(bx), X(bz), 62); q.addColorStop(0, 'rgba(255,92,120,.55)'); q.addColorStop(0.6, 'rgba(255,92,120,.3)'); q.addColorStop(1, 'rgba(255,92,120,0)'); lg.fillStyle = q; lg.fillRect(0, 0, N, N); lg.strokeStyle = 'rgba(214,52,84,.6)'; lg.lineWidth = 6; lg.lineCap = 'round'; for (let k = -1; k < 2; k++) { lg.beginPath(); lg.moveTo(X(bx) + k * 20 + 7, X(bz) - 13); lg.lineTo(X(bx) + k * 20 - 7, X(bz) + 13); lg.stroke(); } }
    g.drawImage(land, 0, 0);
    // 눈은 크게 덧그림: 만화처럼
    for (const [ex, ez2] of World3D.FACE.eyes) { const x = X(ex), y = X(ez2); for (const [w, cl] of [[24, '#17131a'], [15, '#3a3340']]) { g.lineWidth = w; g.strokeStyle = cl; g.beginPath(); g.arc(x, y, 23 * sc, 0, 7); g.stroke(); } g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x, y, 23.6 * sc, -2.5, -1.7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, 20 * sc, 14.4 * sc, 0, 0, 7); g.fill(); const ir = g.createRadialGradient(x, y, 4, x, y, 12.6 * sc); ir.addColorStop(0, '#8fd0ff'); ir.addColorStop(0.7, '#2f7fd6'); ir.addColorStop(1, '#174a94'); g.fillStyle = ir; g.beginPath(); g.arc(x, y, 12.6 * sc, 0, 7); g.fill(); g.fillStyle = '#17131a'; g.beginPath(); g.arc(x, y, 5.4 * sc, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 4 * sc, y - 4.6 * sc, 2.8 * sc, 0, 7); g.fill(); g.beginPath(); g.arc(x + 3.4 * sc, y + 4.2 * sc, 1.4 * sc, 0, 7); g.fill(); }
    // 입: 웃는 입술
    { const x = X(0), y = X(82); for (const [w, cl] of [[17, '#5a0f1c'], [10, '#d8434f']]) { g.lineWidth = w; g.strokeStyle = cl; g.beginPath(); g.ellipse(x, y, 48 * sc, 28 * sc, 0, 0, 7); g.stroke(); } g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(x, y, 48.6 * sc, 28.6 * sc, 0, -2.6, -1.5); g.stroke(); g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = '#5a0f1c'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 53 * sc, y - 6 * sc, 9 * sc, s > 0 ? 0.1 : Math.PI - 0.1, s > 0 ? 1.5 : Math.PI - 1.5, s < 0); g.stroke(); } }
    // 점프킹 탑
    if (typeof Climb3D !== 'undefined' && Climb3D.ready) { const x = X(Climb3D.C.x), y = X(Climb3D.C.z); g.save(); g.translate(x, y); g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = '#33211a'; g.fillStyle = '#b9b2a6'; g.beginPath(); g.moveTo(-15, 26); g.lineTo(-11, -34); g.lineTo(11, -34); g.lineTo(15, 26); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#8d857a'; for (let k = 0; k < 4; k++) g.fillRect(-9 + (k % 2) * 7, -24 + k * 12, 10, 4); g.fillStyle = '#ffcf33'; g.beginPath(); g.moveTo(-17, -34); g.lineTo(-17, -54); g.lineTo(-8, -44); g.lineTo(0, -58); g.lineTo(8, -44); g.lineTo(17, -54); g.lineTo(17, -34); g.closePath(); g.stroke(); g.fill(); g.restore(); TXL.push(['점프킹 탑', x, y + 44, 26]); }
    // 종이 결
    g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(150,110,60,${R() * 0.07})`; g.fillRect(R() * N, R() * N, 2 + R() * 26, 1 + R() * 2); } g.globalCompositeOperation = 'source-over';
    const tx = (s, x, y, size, col = '#33211a', st = '#fff6dc', rot = 0, w = 0.2) => { g.save(); g.translate(x, y); g.rotate(rot); g.font = `400 ${size}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; if (st) { g.lineWidth = size * w; g.strokeStyle = st; g.strokeText(s, 0, 0); } g.fillStyle = col; g.fillText(s, 0, 0); g.restore(); };
    for (const q of TXL) tx(q[0], q[1], q[2], q[3], '#fff8e4', '#33211a', 0, 0.28);
    const face = (k, x, y, r, rot = 0, rim = '#fff') => { const t = World3D.faceTex(k, 256, true).image; g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 12; g.shadowOffsetY = 5; g.fillStyle = rim; g.beginPath(); g.arc(0, 0, r + 6, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); g.drawImage(t, -r, -r, r * 2, r * 2); g.restore(); };
    // 바다 낙서
    tx('뭉탱이호', 214, 1160, 42, '#0f4e63', 'rgba(255,255,255,.75)', -0.1); tx('44번 버스는 하늘로 다님', 226, 1204, 27, '#0f4e63', 'rgba(255,255,255,.7)', -0.1);
    const boat = (x, y, k) => { g.save(); g.translate(x, y); g.fillStyle = '#7a3b22'; g.strokeStyle = '#33211a'; g.lineWidth = 6; g.beginPath(); g.moveTo(-62, 0); g.quadraticCurveTo(0, 46, 62, 0); g.closePath(); g.fill(); g.stroke(); g.restore(); face(k, x, y - 34, 36, -0.08); }; boat(196, 1078, 'smile');
    face('gatpa', 1236, 300, 40, 0.2, '#ffd0d0'); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.ellipse(1236, 340, 62, 13, 0, 0, 7); g.stroke(); tx('ㄹㄹㄹㄹ', 1236, 236, 34, '#b02a37', '#fff', 0.08); tx('소래포구 방향 ↗', 1240, 386, 28, '#0f4e63', 'rgba(255,255,255,.7)');
    tx('수온: 적당함', 1268, 860, 26, '#0f4e63', 'rgba(255,255,255,.7)', 0.12); tx('여기서 떨어지면', 1210, 1128, 25, '#0f4e63', 'rgba(255,255,255,.7)', 0.06); tx('뭉탱이월드', 1210, 1162, 34, '#0f4e63', 'rgba(255,255,255,.75)', 0.06); tx('← 이미 떨어졌음', 1212, 1200, 25, '#0f4e63', 'rgba(255,255,255,.65)', 0.06);
    tx('헉', 154, 330, 74, 'rgba(255,255,255,.85)', 'rgba(15,78,99,.35)', -0.15); tx('ㅁㅌㅇ', 1250, 640, 46, 'rgba(255,255,255,.8)', 'rgba(15,78,99,.3)', 0.12);
    g.restore();
    // 나침반: 케인 얼굴
    { const x = 182, y = 570; g.save(); g.translate(x, y); g.fillStyle = '#fff6dc'; g.strokeStyle = '#33211a'; g.lineWidth = 5; for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * Math.PI / 4); g.beginPath(); g.moveTo(0, k % 2 ? -72 : -96); g.lineTo(17, -34); g.lineTo(-17, -34); g.closePath(); g.fillStyle = k === 0 ? '#d8434f' : k % 2 ? '#e8b93a' : '#fff6dc'; g.fill(); g.stroke(); g.restore(); } g.restore(); face('mungtaengi', x, y, 42, 0, '#33211a'); tx('북', x, y - 118, 32, '#d8434f'); tx('남', x, y + 118, 28); tx('서', x - 116, y, 28); tx('동', x + 116, y, 28); }
    // 테두리 · 제목 띠
    g.lineWidth = 12; g.strokeStyle = '#7a2130'; g.beginPath(); g.roundRect(28, 28, N - 56, N - 56, 44); g.stroke(); g.lineWidth = 4; g.strokeStyle = '#e8b93a'; g.beginPath(); g.roundRect(42, 42, N - 84, N - 84, 34); g.stroke();
    for (const [x, y] of [[62, 62], [N - 62, 62], [62, N - 62], [N - 62, N - 62]]) face('title', x, y, 34, 0, '#e8b93a');
    g.save(); g.translate(N / 2, 74); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 14; g.shadowOffsetY = 6; g.fillStyle = '#8f2432'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 300, -22); g.lineTo(s * 470, -14); g.lineTo(s * 430, 22); g.lineTo(s * 470, 58); g.lineTo(s * 300, 50); g.closePath(); g.fill(); } g.fillStyle = '#c8384a'; g.beginPath(); g.moveTo(-390, -46); g.quadraticCurveTo(0, -70, 390, -46); g.lineTo(390, 42); g.quadraticCurveTo(0, 18, -390, 42); g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 4; g.strokeStyle = '#e8b93a'; g.stroke(); g.restore(); tx('뭉탱이월드 전도', N / 2, 60, 70, '#ffe9ae', '#5a0f1c'); tx('섬이 왜 이렇게 생겼지? 헉', N / 2, 130, 30, '#33211a', '#fff6dc');
    return mapBase = { c, N, X, face: null, F };
  }
  const PART_AT = { snow: [0, -186], forest: [-120, -118], desert: [120, -118], lab: [-158, 44], beach: [158, 44], swamp: [-98, 150], city: [98, 150], station: [0, 181] };
  function openMap(padFrom) {
    const base = paintMap(), { N, X, F } = base, from = padFrom && padFrom.g ? padFrom : null; let sel = from ? null : (World3D.BY_ID[S.region] ? S.region : null), hov = null, alive = true;
    const bossOf = id => id === 'station' ? 'movingman' : Object.keys(DATA.bosses).find(b => DATA.bosses[b].region === id), isDown = id => id === 'station' ? S.won : !!S.bossesDown[bossOf(id)];
    const mh = UI.modal((box, close) => {
      box.innerHTML = '<div class="map-wrap"><canvas class="map-cv"></canvas></div><div class="map-side"><h2></h2><div class="map-info"></div><div class="map-quest"></div><div class="map-leg"></div></div>';
      box.querySelector('h2').textContent = from ? '어디로 뿌웅 날아갈까?' : '뭉탱이월드'; const wrap = box.querySelector('.map-wrap'), c = box.querySelector('canvas'), g = c.getContext('2d'), info = box.querySelector('.map-info');
      c.width = c.height = Math.min(1400, Math.round(Math.min(760, window.innerWidth - 40, window.innerHeight - 90) * Math.min(2, window.devicePixelRatio || 1) * 1.1)); const K0 = c.width / N;
      const qq = quest(); { const e = box.querySelector('.map-quest'); e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = qq.title; e.lastChild.textContent = qq.obj; } box.querySelector('.map-leg').innerHTML = from ? '<span>밝은 방석을 고르면 날아가</span>' : '<span><i class="l1"></i>목적지</span><span><i class="l2"></i>뿌웅 점프대</span><span><i class="l3"></i>나</span>';
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = from ? '그만두기' : '닫기 (M)'; cl.onclick = close; box.querySelector('.map-side').appendChild(cl);
      const pads = Park3D.pads, known = id => !!S.pads[id];
      const showInfo = () => {
        info.innerHTML = ''; const R = sel && World3D.BY_ID[sel], d = R && DATA.mapInfo[sel]; const add = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; e.textContent = txt; info.appendChild(e); return e; };
        if (!R) { add('p', 'mi-sub', from ? '아직 안 밟아 본 점프대는 물음표로 나와. 걸어서 한 번 찾아가면 열려.' : '지도에서 장소를 눌러 봐.'); return; }
        const pic = document.createElement('div'); pic.className = 'mi-pic'; pic.appendChild(ZZAL.imgEl(d.face)); info.appendChild(pic); add('b', 'mi-name', R.name); if (d.part) add('em', 'mi-part', '얼굴 부위: ' + d.part); add('p', 'mi-sub', R.sub); const b = bossOf(sel); if (b) add('p', 'mi-boss' + (isDown(sel) ? ' down' : ''), (isDown(sel) ? '격파 완료: ' : '보스: ') + DATA.bosses[b].name);
        const ul = document.createElement('ul'); for (const s of d.sights) { const li = document.createElement('li'); li.textContent = s; ul.appendChild(li); } info.appendChild(ul);
        if (from) { const ok = known(sel) && sel !== from.id, bt = document.createElement('button'); bt.className = 'btn big fly'; bt.disabled = !ok; bt.textContent = sel === from.id ? '지금 여기야' : ok ? '뿌웅! 날아가기' : '아직 안 가 본 점프대'; bt.onclick = () => { const to = padOf(sel); close(); launch(from, to); }; info.appendChild(bt); }
      };
      const tx = (s, x, y, size, col, st, w = 0.2) => { g.font = `400 ${size}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * w; g.strokeStyle = st; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
      const STK = { town: [0, 4, 29], park: [0, 80, 29], forest: [-100, -90, 31], desert: [100, -92, 31], snow: [0, -140, 31], lab: [-158, 4, 30], beach: [158, 4, 30], swamp: [-98, 104, 31], city: [98, 104, 31], station: [0, 146, 29] };
      const draw = t => {
        if (!alive || !c.isConnected) return; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(base.c, 0, 0, c.width, c.height); g.setTransform(K0, 0, 0, K0, 0, 0);
        for (const id in STK) {
          const [rx, rz, r0] = STK[id], x = X(rx), y = X(rz), d = DATA.mapInfo[id], on = sel === id || hov === id, r = r0 + (on ? 5 : 0), dn = bossOf(id) && isDown(id), wob = Math.sin(t / 600 + rx) * 0.05; g.save(); g.translate(x, y); g.rotate(wob); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = on ? 26 : 12; g.shadowOffsetY = 5; g.fillStyle = on ? '#ffe066' : '#fff'; g.beginPath(); g.arc(0, 0, r + 7, 0, 7); g.fill(); g.shadowColor = 'transparent'; g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); g.drawImage(World3D.faceTex(d.face, 256, true).image, -r, -r, r * 2, r * 2); if (dn) { g.fillStyle = 'rgba(30,30,40,.42)'; g.fillRect(-r, -r, r * 2, r * 2); } g.restore();
          if (dn) { g.rotate(-0.28); g.strokeStyle = '#d8434f'; g.lineWidth = 5; g.beginPath(); g.roundRect(-44, -19, 88, 38, 7); g.stroke(); g.font = `400 30px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#fff'; g.strokeText('격파', 0, 2); g.fillStyle = '#d8434f'; g.fillText('격파', 0, 2); } g.restore();
        }
        for (const id in PART_AT) { const [a, b] = PART_AT[id], q = DATA.mapInfo[id].part; tx('〈' + q + '〉', X(a), X(b), 27, '#7a2130', '#fff6dc'); }
        for (const q of pads) { const kn = known(q.id), x = X(q.x), y = X(q.z), pu = from && kn && q !== from ? 1 + 0.14 * Math.sin(t / 170) : 1; g.save(); g.translate(x, y); g.scale(pu, pu); g.fillStyle = '#33211a'; g.beginPath(); g.ellipse(0, 0, 21, 15, 0, 0, 7); g.fill(); g.fillStyle = kn ? '#ff6f86' : '#8d8a86'; g.beginPath(); g.ellipse(0, -3, 17, 11, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-5, -7, 6, 3, -0.3, 0, 7); g.fill(); g.font = `400 17px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.lineWidth = 4; g.strokeStyle = '#33211a'; const s = kn ? '뿌웅' : '?'; g.strokeText(s, 0, 20); g.fillText(s, 0, 20); g.restore(); }
        for (const id in STK) { const [rx, rz, r0] = STK[id]; tx(World3D.BY_ID[id].name, X(rx), X(rz) + r0 + (sel === id || hov === id ? 5 : 0) + 27, 34, sel === id ? '#ffe066' : '#fff8e4', '#33211a', 0.28); }
        if (qq.t) { const x = X(qq.t[0]), y = X(qq.t[1]) - 66 - Math.abs(Math.sin(t / 260)) * 12; flagPath(g, x, y, 27); g.fillStyle = '#ffcf33'; g.strokeStyle = '#2b2000'; g.lineWidth = 6; g.fill(); g.stroke(); g.font = `400 34px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2b2000'; g.fillText('!', x, y + 2); }
        // 나: 얼굴 핀
        { const x = X(p.x), y = X(p.z); g.save(); g.translate(x, y); g.save(); g.rotate(Math.atan2(p.dir.z, p.dir.x)); g.fillStyle = 'rgba(255,45,85,.9)'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(42, 0); g.lineTo(20, -15); g.lineTo(20, 15); g.closePath(); g.fill(); g.stroke(); g.restore(); g.fillStyle = '#ff2d55'; g.beginPath(); g.arc(0, 0, 27 + Math.sin(t / 200) * 1.5, 0, 7); g.fill(); g.beginPath(); g.arc(0, 0, 22, 0, 7); g.clip(); g.drawImage(World3D.faceTex('player', 256, true).image, -22, -22, 44, 44); g.restore(); }
        requestAnimationFrame(draw);
      };
      const hit = e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * N, y = (e.clientY - r.top) / r.height * N; let b = null, bd = 74; for (const id in STK) { const d = Math.hypot(X(STK[id][0]) - x, X(STK[id][1]) - y); if (d < bd) { bd = d; b = id; } } for (const q of pads) { const d = Math.hypot(X(q.x) - x, X(q.z) - y); if (d < 26 && d < bd) { bd = d; b = q.id; } } return b; };
      c.addEventListener('pointermove', e => { hov = hit(e); c.style.cursor = hov ? 'pointer' : ''; }); c.addEventListener('pointerdown', e => { const h = hit(e); if (h) { sel = h; UI.sfx('beat'); showInfo(); } }); void wrap; showInfo(); requestAnimationFrame(draw);
    }, { cls: 'map', onClose: () => { alive = false; } });
    quickModal = { kind: 'map', h: mh };
  }

  // ---------- 메뉴 ----------
  function openMenu() {
    UI.modal((box, close) => {
      box.innerHTML = '<h2>메뉴</h2>';
      const items = [
        ['계속하기', close],
        ['도감 · 미술관 (G)', () => openGallery()],
        ['지도 (M)', () => openMap()],
        ['짤 관리 (짤 바꾸기·추가)', () => openZzalManager()],
        ['소리: ' + (UI.st.sound ? '켜짐' : '꺼짐'), () => { UI.st.sound = !UI.st.sound; prefsSave(); openMenu(); }],
        ['음악: ' + (BGM.on ? '켜짐' : '꺼짐'), () => { BGM.setOn(!BGM.on); prefsSave(); openMenu(); }],
        ['도네 읽어주기(TTS): ' + (UI.st.tts ? '켜짐' : '꺼짐'), () => { UI.st.tts = !UI.st.tts; if (!UI.st.tts && window.speechSynthesis) speechSynthesis.cancel(); prefsSave(); openMenu(); }],
        ['그래픽: ' + (pr >= maxPR - 0.01 ? '고화질' : '가볍게'), () => { pr = pr >= maxPR - 0.01 ? Math.max(0.75, maxPR * 0.6) : maxPR; resize(); openMenu(); }],
        ['조작법', () => openHelp()],
        ['저장하기', () => { save(); UI.toast('저장했어'); close(); }],
        ['타이틀로', () => { save(); close(); toTitle(); }],
      ];
      const list = document.createElement('div'); list.className = 'menu-list';
      for (const [t, f] of items) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = t; b.onclick = f; list.appendChild(b); }
      box.appendChild(list);
    }, { cls: 'menu' });
  }
  function openHelp() {
    UI.modal((box, close) => {
      box.innerHTML = `<h2>조작법</h2>
      <table class="help"><tr><td>이동</td><td>WASD / 방향키 / 왼쪽 조이스틱 (카메라 기준)</td></tr>
      <tr><td>시점</td><td>마우스로 화면 끌기 · 휠 줌 · C 등 뒤로 / 터치는 화면 빈 곳 끌기</td></tr>
      <tr><td>공격</td><td>J / Z / 클릭 (근처 적 자동 조준)</td></tr>
      <tr><td>점프</td><td>스페이스 (낮게 날아오는 탄 · 충격파 피하기)</td></tr>
      <tr><td>내려찍기</td><td>점프 중에 공격</td></tr>
      <tr><td>대시</td><td>Shift / K (무적)</td></tr>
      <tr><td>막기</td><td>Q (맞기 직전에 누르면 "막았다구!")</td></tr>
      <tr><td>운전</td><td>WASD · Space 드리프트 · F 경적 · R 되돌리기 · E 내리기</td></tr>
      <tr><td>대화</td><td>E / F</td></tr><tr><td>스킬</td><td>1 빨개맨 · 2 실험맨 · 3 오메가 케인</td></tr>
      <tr><td>아이템</td><td>4 코코닭 치킨 · 5 진정제 · 6 쏘울 드링크</td></tr>
      <tr><td>지도 · 도감 · 메뉴</td><td>M · G · Esc</td></tr></table>
      <p>도네: 닉네임과 메시지의 "코" 하나당 -3000원 (왕코는 두 배). 마이너스면 "안감사". 3만원 이상은 각도기 인사.
      보스전 중 도네는 "인게임 중에는 반응 못 해줌" → 보스 잡으면 한꺼번에 들어와.</p>`;
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
      box.appendChild(cl);
    }, { cls: 'help-box' });
  }
  function openZzalManager() {
    UI.modal((box, close) => ZZAL.buildManager(box, close), { cls: 'zm' });
  }
  function prefsSave() { try { localStorage.setItem('mungtaengi-world-prefs', JSON.stringify({ sound: UI.st.sound, tts: UI.st.tts, bgm: BGM.on })); } catch (_) { } }
  // 지금 있는 곳에 맞는 음악
  let musicT = 0;
  function music(dt) {
    if ((musicT -= dt) > 0) return; musicT = 0.4;
    const play = S && S.mode !== 'title'; BGM.night = !!(play && S.night && !S.boss && !cine);
    BGM.play(!play ? 'title' : More.song ? More.song : dance || (S.danceT > 0 && !S.boss) ? 'dance' : ride ? 'park' : S.riding || (S.credits && UI.modalOpen) ? 'ending' : S.boss ? (S.boss.d.final ? 'final' : 'boss') : cine && !S.met.intro ? 'title' : World3D.BY_ID[S.region] ? S.region : 'wild');
  }
  const wake = () => { const a = UI.audio(); if (a) BGM.start(a); };
  window.addEventListener('pointerdown', wake, true); window.addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', () => { const a = BGM.ctx; if (a) document.hidden ? a.suspend() : a.resume(); });
  function prefsLoad() {
    try { const d = JSON.parse(localStorage.getItem('mungtaengi-world-prefs') || 'null'); if (d) { UI.st.sound = d.sound !== false; UI.st.tts = d.tts !== false; BGM.on = d.bgm !== false; } } catch (_) { }
  }

  // ---------- 몬스터 ----------
  const MON_LOOK = {
    mung: { top: 'long', shirt: '#dfe3e8', pants: '#39404d', print: '뭉탱', printC: '#2b2f3a' },
    kearga: { top: 'tee', shirt: '#ffd5da', pants: '#f3f0ea', short: true, headScale: 1.45, shoe: '#f3f0ea' },
    yellow: { top: 'hoodie', shirt: '#e8c52e', accent: '#d9b41f', pants: '#8a6a12' },
    raccoon: { top: 'long', shirt: '#6b7078', stripes: '#43474f', pants: '#3a3d44', acc: ['rtail', 'rears', 'sack'] },
    coker: { top: 'track', shirt: '#a3202c', trim: '#f1f3f5', pants: '#221f26', acc: ['gun'] },
    kodrip: { top: 'suit', shirt: '#2a5c3c', accent: '#1f4a2f', tie: '#d8b25a', pants: '#1b3324', acc: ['money'] },
    experiment: { top: 'coat', shirt: '#eef1f3', accent: '#e2e6ea', inner: '#3a7ca5', pants: '#3a3f4a', acc: ['aura'], auraColor: '#a78bfa' },
    bloodmoon: { top: 'long', shirt: '#23242c', stripes: '#7a1020', pants: '#1a0a10', acc: ['aura'], auraColor: '#ff2b2b' },
  };
  const WILD_LOOKS = [{ top: 'tee', shirt: '#8f86d9', pants: '#23242b', print: '뭉탱', printC: '#e9e6ff' }, { top: 'hoodie', shirt: '#3a4a78', accent: '#32416b', pants: '#2b2f3a' }, { top: 'long', shirt: '#20222a', stripes: '#e9ecef', pants: '#2b2f3a' }, { top: 'track', shirt: '#1f6b4a', trim: '#f1f3f5', pants: '#1d4f3a' },
    { top: 'tee', shirt: '#f1f3f5', jeans: true, pants: '#3f5f8c', print: '케인', printC: '#c92a2a' }, { top: 'hoodie', shirt: '#9a9da3', accent: '#8c8f96', jeans: true, pants: '#31486b' }, { top: 'long', shirt: '#7c2f3c', pants: '#3a352f' }, { top: 'suit', shirt: '#3a3f4a', accent: '#2f343e', tie: '#1c5c9c', pants: '#2f333c' }];
  function makeMon(type, x, z, regionId) {
    const d = DATA.monsters[type];
    const tier = DATA.regionTier[regionId] != null ? DATA.regionTier[regionId] : 1;
    const mul = 1 + 0.45 * tier;
    let face = d.face, name = d.name, tint = null;
    if (face === 'pool') { const arr = ZZAL.poolUse('monster'); face = arr.length ? pick(arr) : 'mungtaengi'; name = pick(DATA.wildNames); }
    if (regionId === 'swamp') { tint = '#c9f29b'; name = '장염 ' + name; }
    if (regionId === 'snow' && type !== 'kearga') { tint = '#cfe6ff'; name = '꽁꽁 ' + name; }
    const scale = d.r / 15;
    const look = MON_LOOK[type] || pick(WILD_LOOKS);
    const m = { type, x, z, y: hAt(x, z), hy: 0, hvy: 0, rad: d.r * U * 1.05, cr: d.r * U * 0.8, scale,
      hp: d.hp * mul, maxHp: d.hp * mul, spd: d.spd * U * (1 + tier * 0.05), dmg: d.dmg * (1 + 0.3 * tier),
      exp: Math.round(d.exp * (1 + 0.4 * tier)), gold: d.gold.map(v => v * (1 + 0.3 * tier)), ai: d.ai, face, name, d,
      t: rnd() * 10, cd: 1 + rnd() * 2, hitT: 0, wx: 0, wz: 0, wt: 0, noTown: true, stolen: 0, fleeT: 0, dashT: 0, aggro: false,
      ang: rnd() * 6, fa: 0, born: 0, swing: -1, moving: false };
    m.fa = m.ang;
    m.actor = Actors.make(Object.assign({ key: face, scale }, look));
    if (tint) m.actor.tint.set(tint);
    m.actor.root.position.set(x, m.y, z);
    m.actor.root.scale.setScalar(0.01);
    return m;
  }
  function dropMons(pred) {
    S.mons = S.mons.filter(m => {
      if (!pred(m)) return true;
      Actors.dispose(m.actor);
      if (m === S.boss) endBossUI();
      return false;
    });
  }
  function spawnTick(dt) {
    S.spawnT -= dt;
    if (S.spawnT > 0) return;
    S.spawnT = 0.6;
    dropMons(m => !m.boss && !m.minion && Math.hypot(m.x - p.x, m.z - p.z) > 68);
    const here = World3D.regionAt(p.x, p.z).id;
    if (here === 'town' || here === 'park') return;
    const near = S.mons.filter(m => !m.boss && Math.hypot(m.x - p.x, m.z - p.z) < 43).length;
    const cap = 6 + Math.round((DATA.regionTier[here] || 1) * 1.2) + (S.night ? 2 : 0);
    if (near >= cap) return;
    const pt = World3D.randomPoint(null, rnd, { x: p.x, z: p.z, min: 21, max: 35 });
    if (!pt) return;
    const rid = World3D.regionAt(pt[0], pt[1]).id;
    if (rid === 'town' || rid === 'park') return;
    if (S.night && rnd() < 0.14) { addMon(makeMon('bloodmoon', pt[0], pt[1], rid)); return; }
    const tbl = DATA.spawnTable[rid] || DATA.spawnTable.wild;
    if (!tbl.length) return;
    const tot = tbl.reduce((a, b) => a + b[1], 0);
    let r = rnd() * tot, type = tbl[0][0];
    for (const [k, w] of tbl) { r -= w; if (r <= 0) { type = k; break; } }
    const n = DATA.monsters[type].pack || 1;
    if (n > 1 && S.ugCd <= 0 && rnd() < 0.5) { S.ugCd = 120; UI.kane(`${DATA.monsters[type].name}${josa(DATA.monsters[type].name, '이', '가')} 우글우글!`, 400); }
    for (let i = 0; i < n; i++) {
      const x = pt[0] + (i ? (rnd() - 0.5) * 3.2 : 0), z = pt[1] + (i ? (rnd() - 0.5) * 3.2 : 0);
      if (!World3D.blocked(x, z, 0.55) && World3D.regionAt(x, z).id !== 'town') addMon(makeMon(type, x, z, rid));
    }
  }
  function addMon(m) {
    S.mons.push(m);
    Actors.burst(m.x, m.y + 0.5, m.z, '#ffffff', 8, 3, 0.18, { grav: 2 });
    return m;
  }
  function moveEnt(e, dx, dz, ignoreProps) {
    const r = e.cr;
    let hit = false;
    // 이미 무언가에 끼어 있으면 빠져나올 수 있게 이번엔 막지 않음
    if (e === p && !ignoreProps && World3D.blocked(e.x, e.z, r) && !World3D.blocked(e.x, e.z, r, true)) ignoreProps = true;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.35));
    const sx = dx / n, sz = dz / n;
    for (let i = 0; i < n; i++) {
      const nx = e.x + sx;
      if (!World3D.blocked(nx, e.z, r, ignoreProps) && !busHit(nx, e.z, r) && !(e.noTown && World3D.regionAt(nx, e.z).id === 'town')) e.x = nx; else hit = true;
      const nz = e.z + sz;
      if (!World3D.blocked(e.x, nz, r, ignoreProps) && !busHit(e.x, nz, r) && !(e.noTown && World3D.regionAt(e.x, nz).id === 'town')) e.z = nz; else hit = true;
    }
    return hit;
  }
  const SHOT_H = { bullet: 1.0, money: 1.1, nose: 1.15, snow: 0.45, fire: 1.2, pout: 1.0, poop: 0.95, note: 1.0, orb: 1.05 };
  function shoot(x, z, ang, spdPx, o) {
    const kind = o.kind || 'orb';
    const s = Object.assign({ x, z, vx: Math.cos(ang) * spdPx * U, vz: Math.sin(ang) * spdPx * U, dmg: 8, life: 3.2, kind, from: 'mon', t: 0, h: SHOT_H[kind] }, o);
    s.r = (o.r || 7) * U * 1.15;
    s.y = Math.max(hAt(x, z), 0) + s.h;
    s.obj = Actors.shot(kind);
    s.obj.position.set(s.x, s.y, s.z);
    S.shots.push(s);
    return s;
  }
  function dropShots(pred) {
    S.shots = S.shots.filter(s => { if (pred && !pred(s)) return true; Actors.remove(s.obj); return false; });
  }
  function updMon(m, dt) {
    m.t += dt; m.cd -= dt; m.hitT -= dt; m.born += dt;
    if (m.swing >= 0) { m.swing += dt / 0.28; if (m.swing > 1) m.swing = -1; }
    if (m.boss) { updBoss(m, dt); return; }
    if (m.stunT > 0) { m.stunT -= dt; m.moving = false; m.curSpd = 0; m.dashT = 0; m.swing = -1; m.y = hAt(m.x, m.z) + (m.hy || 0); m.ang += Math.sin(m.t * 14) * dt * 2.2; return; }
    if (S.danceT > 0) { m.moving = false; m.curSpd = 0; m.dashT = 0; m.y = hAt(m.x, m.z) + (m.hy || 0); m.ang += Math.sin(m.t * 3) * dt * 1.5; return; }
    const dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz) || 1;
    if (d < 15) m.aggro = true; else if (d > 32) m.aggro = false;
    let vx = 0, vz = 0, spd = m.spd; const ick = m.ickT > 0; if (ick) { m.ickT -= dt; m.dashT = 0; }
    const wander = () => {
      m.wt -= dt;
      if (m.wt <= 0) { m.wt = 1 + rnd() * 2; const a = rnd() * 7; const go = rnd() < 0.6; m.wx = go ? Math.cos(a) : 0; m.wz = go ? Math.sin(a) : 0; }
      vx = m.wx; vz = m.wz; spd *= 0.4;
    };
    switch (ick ? 'ick' : m.ai) {
      case 'ick': vx = -dx / d; vz = -dz / d; spd *= 1.15; break; // 지누텔라 맞음: 더러워서 도망
      case 'chase': case 'night':
        if (m.aggro) { vx = dx / d; vz = dz / d; } else wander();
        break;
      case 'baby':
        if (m.aggro) { vx = dx / d + Math.sin(m.t * 5) * 0.6; vz = dz / d + Math.cos(m.t * 4) * 0.6; spd *= 0.8; } else wander();
        if (m.aggro && m.hy === 0 && rnd() < dt * 1.5) m.hvy = 4.5;
        break;
      case 'dash':
        if (m.dashT > 0) { m.dashT -= dt; vx = m.dvx; vz = m.dvz; spd *= 3.4; if (rnd() < 0.5) Actors.burst(m.x, m.y + 0.1, m.z, '#e9dcc0', 1, 1, 0.15, { grav: 0, life: 0.4 }); }
        else if (m.aggro) {
          vx = dx / d * 0.6; vz = dz / d * 0.6;
          if (m.cd <= 0 && d < 12.7) { m.dashT = 0.4; m.dvx = dx / d; m.dvz = dz / d; m.cd = 2.3; floater(m.x, headOf(m) + 0.3, m.z, '!', '#ffd43b', 22, 0.5); }
        } else wander();
        break;
      case 'thief':
        if (m.fleeT > 0) { m.fleeT -= dt; vx = -dx / d; vz = -dz / d; spd *= 1.25; }
        else if (m.aggro) { vx = dx / d; vz = dz / d; } else wander();
        break;
      case 'shooter':
        if (m.aggro) {
          if (d > 10.5) { vx = dx / d; vz = dz / d; } else if (d < 6.8) { vx = -dx / d; vz = -dz / d; } else { vx = -dz / d * 0.6; vz = dx / d * 0.6; }
          if (m.cd <= 0 && d < 18) {
            m.cd = 1.7 + rnd() * 0.6;
            const a = Math.atan2(dz, dx);
            m.swing = 0;
            if (m.d.shot === 'money') { for (const o of [-0.2, 0, 0.2]) shoot(m.x, m.z, a + o, 190, { kind: 'money', dmg: m.dmg * 0.6, r: 8 }); }
            else { shoot(m.x, m.z, a, 260, { kind: 'bullet', dmg: m.dmg, r: 5 }); if (rnd() < 0.25 && m.d.line) floater(m.x, headOf(m) + 0.4, m.z, m.d.line, '#ff8787', 13); }
            UI.sfx('shoot');
          }
        } else wander();
        break;
      case 'blink':
        if (m.aggro) {
          vx = dx / d * 0.5; vz = dz / d * 0.5;
          if (m.cd <= 0) {
            m.cd = 2.6 + rnd();
            const a = rnd() * 7, rr = 4 + rnd() * 2.7, nx = p.x + Math.cos(a) * rr, nz = p.z + Math.sin(a) * rr;
            if (!World3D.blocked(nx, nz, 0.55) && World3D.regionAt(nx, nz).id !== 'town') {
              Actors.burst(m.x, m.y + 1, m.z, '#a78bfa', 14, 5, 0.2); Actors.flash(m.x, m.y + 1, m.z, '#a78bfa', 2.4);
              m.x = nx; m.z = nz;
              Actors.burst(m.x, hAt(nx, nz) + 1, m.z, '#a78bfa', 14, 5, 0.2);
            }
          }
        } else wander();
        break;
    }
    if (m.slowT > 0) { m.slowT -= dt; spd *= 0.5; }
    const len = Math.hypot(vx, vz);
    m.moving = len > 0.01;
    m.curSpd = m.moving ? spd * Math.min(1, len) : 0;
    if (m.moving) { moveEnt(m, vx / len * m.curSpd * dt, vz / len * m.curSpd * dt); m.fa = Math.atan2(vx, vz); }
    if (m.aggro && d < 9 && m.fleeT <= 0 && !ick) m.fa = Math.atan2(dx, dz);
    m.ang += angDiff(m.fa, m.ang) * Math.min(1, dt * 10);
    m.hvy -= 22 * dt; m.hy = Math.max(0, m.hy + m.hvy * dt); if (m.hy === 0 && m.hvy < 0) m.hvy = 0;
    m.y = gAt(m.x, m.z) + m.hy;
    // 몸통 박치기
    if (d < m.rad + p.r && p.y - m.y < 1.1 * m.scale && m.born > 0.4) {
      if (m.ai === 'thief' && m.fleeT <= 0) {
        const steal = p.gold > 0 ? Math.min(p.gold, Math.round(1000 + rnd() * 2500)) : 0;
        if (steal > 0) { m.stolen += steal; addGold(-steal, '라쿤!'); UI.burst('raccoon', 3); see('raccoon'); }
        m.fleeT = 4;
        if (hurtPlayer(m.dmg, m)) m.swing = 0;
      } else if (hurtPlayer(m.dmg, m)) m.swing = 0;
    }
  }

  // ---------- 보스 ----------
  const BOSS_LOOK = {
    chunjat: { top: 'robe', shirt: '#3f7a35', robe: '#35692f', trim: '#8a6a3a', inner: '#d9cfae', belt: '#6b4a2a', pants: '#4a3522', shoe: '#5b3f26', acc: ['leaves'] },
    kogoemul: { top: 'long', bulk: 1.12, shirt: '#e0ab88', pants: '#8d5a3b', skin: '#e3ab88', shoe: '#6b4030', acc: ['nose'] },
    halla: { top: 'robe', shirt: '#f1efe9', robe: '#ece9e2', trim: '#9fb6c9', inner: '#ffffff', belt: '#5f7f9a', pants: '#c9cdd2', shoe: '#e9e6df', acc: ['beard', 'hat'], hatColor: '#c4202c' },
    dragon: { top: 'long', bulk: 1.1, shirt: '#20222a', stripes: '#f1f3f5', pants: '#22312b', shoe: '#2b3a34', acc: ['horns', 'wings', 'tail'], tailColor: '#2f7a55' },
    jangyeom: { top: 'robe', shirt: '#a9c46a', robe: '#9bb95c', trim: '#f1f6d8', inner: '#f7f9ec', belt: '#6f8a34', pants: '#5c7a2a', shoe: '#e9eed2', acc: ['cloud', 'beard'], hover: 0.8 },
    movingman: { top: 'tee', shirt: '#8f9ae8', pants: '#22242b', print: '무빙', printC: '#eef0ff', acc: ['aura'], auraColor: '#74c0fc' },
    gatpa: { top: 'suit', shirt: '#e0b020', accent: '#c9971a', tie: '#7a1020', trim: '#fff3bf', pants: '#c79a1c', shoe: '#5b430c', acc: ['halo', 'aura'], auraColor: '#ffd43b' },
  };
  const BOSS_MOVES = {
    chunjat: ['charge', 'spread', 'summon', 'leap'],
    kogoemul: ['nose', 'slam', 'leap', 'nose'],
    halla: ['ring', 'leap', 'summonBaby', 'ring'],
    dragon: ['charge', 'breath', 'leap', 'breath'],
    jangyeom: ['puddle', 'spread', 'puddle'],
    movingman: ['dance', 'wave', 'leap', 'summon'],
    gatpa: ['spiral', 'beam', 'leap', 'charge'],
  };
  function bossHome(id) {
    const R = World3D.BY_ID[DATA.bosses[id].region];
    return [R.x, R.z];
  }
  let lagHp = 1;
  function spawnBoss(id, at, quiet) {
    const b = DATA.bosses[id];
    const [hx, hz] = at || bossHome(id);
    const look = BOSS_LOOK[id] || {};
    const scale = b.r / 22;
    const m = { boss: true, id, x: hx, z: hz, hx, hz, y: hAt(hx, hz), rad: b.r * U * 0.95, cr: 0.9, scale, hover: look.hover || 0, air: 22,
      hp: b.hp, maxHp: b.hp, spd: b.spd * U, dmg: b.dmg, face: b.face, name: b.name, exp: b.exp, gold: [b.gold, b.gold], d: b,
      moves: BOSS_MOVES[id] || b.moves, cd: 3.0, st: 'enter', stT: 0.9, mi: 0, rage: false, calmT: 0, t: 0, hitT: 0, born: 1,
      ang: Math.atan2(p.x - hx, p.z - hz), fa: 0, swing: -1, castT: 0, moving: false };
    m.actor = Actors.make(Object.assign({ key: b.face, scale, headScale: 1.12 }, look));
    m.actor.root.position.set(hx, m.y + 22, hz);
    S.mons.push(m);
    S.boss = m;
    see(b.face);
    if (!quiet) UI.cutin(b.face, b.name, b.intro, '#ff3b3b', 2000);
    UI.kane(`자! ${b.name}${josa(b.name, '을', '를')}! 할 거예요`, 1300);
    setTitle('[케인] 할일함');
    if (!quiet) UI.sfx('boss');
    UI.burst('boss', 10, 1600);
    S.viewers += 3000 + Math.floor(rnd() * 3000);
    if (!quiet) $('#bossbar').classList.remove('hidden');
    $('#bossbar .bn').textContent = b.name; lagHp = 1;
    if (id === 'gatpa' && !quiet) {
      S.reversed = true;
      setTimeout(() => UI.toast('조작이 반대로! (갓파게슝의 영도)', 2600), 800);
    }
    return m;
  }
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? a : b; };
  function endBossUI() {
    if (S.title === '[케인] 할일함') setTitle('');
    S.boss = null;
    $('#bossbar').classList.add('hidden');
  }
  function bossCheck() {
    if (S.boss) {
      const b = S.boss;
      if (!S.mons.includes(b)) { endBossUI(); return; }
      if (Math.hypot(p.x - b.hx, p.z - b.hz) > 44) {
        dropMons(m => m === b || m.minion);
        endBossUI();
        S.reversed = false;
        dropShots(s => s.from === 'mon'); dropTeles(); dropHazards();
        UI.toast(b.name + '이(가) 원래 자리로 돌아갔다');
        giveThanks();
      }
      return;
    }
    for (const id of DATA.pieceBosses) {
      if (S.bossesDown[id]) continue;
      const [hx, hz] = bossHome(id);
      if (Math.hypot(p.x - hx, p.z - hz) < (id === 'dragon' ? 7 : 17.5)) { if (S.met[id]) spawnBoss(id); else meetBoss(id); return; }
    }
  }
  function after(sec, fn) { S.timers.push({ t: sec, fn }); }
  function telegraph(x, z, r, time, onEnd, color = '#ff3b3b') {
    const vis = Actors.tele(x, hAt(x, z), z, r, color);
    S.teles.push({ kind: 'circle', x, z, r, t: 0, max: time, onEnd, vis });
  }
  function beamTele(x, z, ang, len, time, dmg) {
    const vis = Actors.beamTele(x, hAt(x, z), z, ang, len, 2.2);
    S.teles.push({ kind: 'beam', x, z, ang, len, t: 0, max: time, dmg, vis });
  }
  function dropTeles() {
    for (const t of S.teles) { if (t.kind === 'circle') Actors.remove(t.vis.g); else Actors.remove(t.vis.o); }
    S.teles.length = 0;
  }
  function dropHazards() { for (const h of S.hazards) Actors.remove(h.obj); S.hazards.length = 0; S.waves.length = 0; }
  const bossSay = (b, text, color, size = 20) => floater(b.x, headOf(b) + 0.8, b.z, text, color, size);
  const pGrounded = (lim = 0.45) => p.y - gAt(p.x, p.z) < lim;
  function bossMove(b, mv) {
    const dx = p.x - b.x, dz = p.z - b.z, a = Math.atan2(dz, dx);
    const rage = b.rage;
    const sh = 1.0 + b.scale * 0.2;
    switch (mv) {
      case 'charge':
        b.st = 'windup'; b.stT = rage ? 0.4 : 0.6; b.ca = a;
        bossSay(b, '!', '#ff4d4d', 34);
        break;
      case 'spread': {
        const n = rage ? 18 : 12;
        for (let i = 0; i < n; i++) shoot(b.x, b.z, i / n * Math.PI * 2 + b.t, 170, { kind: b.id === 'jangyeom' ? 'poop' : 'pout', dmg: b.dmg * 0.7, r: 9, h: sh });
        bossSay(b, b.id === 'chunjat' ? '지 혼자!' : '그 스트레스가...', '#ffa8a8');
        b.castT = 0.5;
        UI.sfx('shoot');
        break;
      }
      case 'summon': {
        const n = rage ? 4 : 3;
        const mins = S.mons.filter(m => m.minion).length;
        for (let i = 0; i < n && mins + i < 8; i++) {
          const ang = rnd() * 7, x = b.x + Math.cos(ang) * 4, z = b.z + Math.sin(ang) * 4;
          if (World3D.blocked(x, z, 0.5, true)) continue;
          let mm;
          if (b.id === 'chunjat') { mm = makeMon('wild', x, z, 'forest'); mm.face = 'chunjat'; mm.name = '춘잣 분신'; Actors.setFace(mm.actor, 'chunjat'); }
          else mm = makeMon('mung', x, z, b.d.region);
          mm.minion = true; mm.aggro = true; mm.noTown = true;
          addMon(mm);
        }
        bossSay(b, b.id === 'chunjat' ? '지 혼자!' : '뭉탱이로!', '#ffe066');
        b.castT = 0.6;
        break;
      }
      case 'summonBaby': {
        for (let i = 0; i < (rage ? 4 : 3); i++) {
          const ang = rnd() * 7, mm = makeMon('kearga', b.x + Math.cos(ang) * 3.6, b.z + Math.sin(ang) * 3.6, 'snow');
          mm.minion = true; mm.aggro = true; addMon(mm);
        }
        bossSay(b, '아가들아 모여라!', '#ffe066');
        b.castT = 0.6;
        break;
      }
      case 'nose': {
        let k = 0;
        const fire = () => {
          if (!S.mons.includes(b)) return;
          const aa = Math.atan2(p.z - b.z, p.x - b.x);
          for (const o of [-0.25, 0, 0.25]) shoot(b.x, b.z, aa + o, 240, { kind: 'nose', dmg: b.dmg * 0.6, r: 10, ko: true, h: sh });
          UI.sfx('shoot');
          b.swing = 0;
          if (++k < (rage ? 4 : 3)) after(0.26, fire);
        };
        fire();
        bossSay(b, '코! 코! 코!', '#ffc9a8');
        break;
      }
      case 'slam':
        for (let i = 0; i < (rage ? 3 : 1); i++) {
          const tx = p.x + (i ? (rnd() - 0.5) * 10 : 0), tz = p.z + (i ? (rnd() - 0.5) * 10 : 0);
          telegraph(tx, tz, 3.9, 0.95, () => {
            S.shake = Math.max(S.shake, 10); UI.sfx('boom');
            const g = hAt(tx, tz);
            Actors.burst(tx, g + 0.3, tz, '#e8b796', 24, 8, 0.3, { up: 0.8 });
            Actors.ring(tx, g, tz, 4.2, '#ffd8a8', 0.4);
            if (Math.hypot(p.x - tx, p.z - tz) < 3.9 + p.r && pGrounded(1.0)) hurtPlayer(b.dmg * 1.4, b);
          });
        }
        b.castT = 0.5;
        break;
      case 'ring': {
        const n = rage ? 22 : 16;
        for (const off of [0, 0.5]) after(off * 1.8, () => {
          if (!S.mons.includes(b)) return;
          for (let i = 0; i < n; i++) shoot(b.x, b.z, (i + off) / n * Math.PI * 2, 150, { kind: 'snow', dmg: b.dmg * 0.7, r: 9 });
          UI.sfx('shoot');
        });
        bossSay(b, '할아뭉탱이!', '#d0ebff');
        b.castT = 0.6;
        break;
      }
      case 'breath':
        b.st = 'breath'; b.stT = rage ? 1.5 : 1.1; b.ba = a; b.bt = 0;
        bossSay(b, '은평구의 용!', '#ff922b');
        break;
      case 'puddle':
        for (let i = 0; i < (rage ? 4 : 3); i++) {
          const tx = p.x + (i ? (rnd() - 0.5) * 12 : 0), tz = p.z + (i ? (rnd() - 0.5) * 12 : 0);
          telegraph(tx, tz, 2.6, 1.0, () => {
            const obj = Actors.hazard(tx, hAt(tx, tz), tz, 2.6);
            S.hazards.push({ x: tx, z: tz, r: 2.6, life: 6, dps: b.dmg * 0.9, tick: 0, obj });
            Actors.burst(tx, hAt(tx, tz) + 0.2, tz, '#8fd13c', 12, 4, 0.2);
          }, '#8fd13c');
        }
        bossSay(b, '배가... 배가 아프다!', '#b2f2bb');
        b.castT = 0.6;
        break;
      case 'dance':
        b.st = 'dance'; b.stT = rage ? 3 : 2.4; b.bt = 0;
        bossSay(b, '무빙!', '#74c0fc', 22);
        if (rnd() < 0.6) UI.burst(['이지두댄스', '이지두댄스 ㅋㅋ', '무빙 ㄷㄷ'], 2, 1200);
        break;
      case 'wave': {
        for (let w = 0; w < (rage ? 3 : 2); w++) after(w * 0.75, () => {
          if (!S.mons.includes(b)) return;
          const n = 28, gap = Math.floor(rnd() * n);
          for (let i = 0; i < n; i++) { if (Math.abs(i - gap) <= 2) continue; shoot(b.x, b.z, i / n * Math.PI * 2, 165, { kind: 'note', dmg: b.dmg * 0.7, r: 9, h: 0.55 }); }
          UI.sfx('shoot');
        });
        bossSay(b, '뭉탱이로 있단 말이야!', '#a5d8ff');
        b.castT = 0.8;
        break;
      }
      case 'spiral':
        b.st = 'spiral'; b.stT = rage ? 3 : 2.4; b.bt = 0; b.sa = rnd() * 7;
        bossSay(b, '유링게슝!', '#e599f7', 22);
        break;
      case 'beam': {
        const n = rage ? 5 : 3;
        for (let i = 0; i < n; i++) beamTele(b.x, b.z, a + (i - (n - 1) / 2) * 0.35, 41, 0.9, b.dmg * 1.5);
        bossSay(b, '이전 영도를 보셨군요!', '#ffd8a8');
        b.castT = 0.9;
        break;
      }
      case 'leap': {
        // 플레이어 쪽으로 뛰어올라 내려찍고 충격파 (점프로 피함)
        let tx = p.x, tz = p.z;
        if (Math.hypot(tx - b.hx, tz - b.hz) > 30) { tx = b.x + (tx - b.x) * 0.5; tz = b.z + (tz - b.z) * 0.5; }
        b.st = 'leap'; b.lt = 0; b.ldur = rage ? 0.85 : 1.05; b.lx0 = b.x; b.lz0 = b.z; b.lx1 = tx; b.lz1 = tz;
        b.lr = 1.8 + b.scale * 0.8;
        b.ltele = Actors.tele(tx, hAt(tx, tz), tz, b.lr, '#ff3b3b');
        bossSay(b, pick(['점프!', '뭉탱이 프레스!', '헉']), '#ffc078', 22);
        break;
      }
    }
  }
  function landFx(b, hurt) {
    const g = hAt(b.x, b.z);
    S.shake = Math.max(S.shake, hurt ? 14 : 11);
    UI.sfx('slam');
    Actors.burst(b.x, g + 0.3, b.z, '#d9c6a5', 34, 10, 0.34, { up: 0.6 });
    Actors.shock(b.x, g, b.z, 16, 1.1);
    if (hurt) {
      if (Math.hypot(p.x - b.x, p.z - b.z) < b.lr + p.r && pGrounded(1.5)) hurtPlayer(b.dmg * 1.5, b);
      S.waves.push({ x: b.x, z: b.z, t: 0, life: 1.1, maxR: 16, dmg: b.dmg * 0.8, hit: false });
    }
  }
  function updBoss(b, dt) {
    b.cd -= dt; b.stT -= dt; b.calmT -= dt; b.castT -= dt;
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
    if (!b.rage && b.hp < b.maxHp * 0.35 && b.calmT <= 0) {
      b.rage = true;
      UI.cutin(b.face, b.name + ' 분노!', b.d.rageLine, '#c92a2a', 1700);
      UI.burst('rage', 12, 1800);
      bossSay(b, '헉', '#ff6b6b', 38);
      S.shake = 12;
      Actors.flash(b.x, b.y + 2, b.z, '#ff3b3b', 9, 0.5);
      if (!p.calmHint && S.items.calm > 0) { p.calmHint = true; setTimeout(() => UI.toast('진정제(5)를 쓰면 분노가 풀려!', 2400), 1800); }
    }
    const mul = (b.rage ? 1.3 : 1) * (b.calmT > 0 ? 0.5 : 1);
    let vx = 0, vz = 0, spd = b.spd * mul;
    b.fa = Math.atan2(dx, dz);
    switch (b.st) {
      case 'enter':
        b.air = 22 * Math.pow(Math.max(0, b.stT) / 0.9, 2);
        if (b.stT <= 0) { b.air = 0; b.st = 'idle'; landFx(b, false); }
        break;
      case 'windup':
        b.fa = Math.atan2(Math.cos(b.ca), Math.sin(b.ca));
        if (b.stT <= 0) { b.st = 'charge'; b.stT = 0.75; }
        break;
      case 'charge':
        vx = Math.cos(b.ca); vz = Math.sin(b.ca); spd = 21 * mul;
        b.fa = Math.atan2(vx, vz);
        if (rnd() < 0.6) Actors.burst(b.x, b.y + 0.2, b.z, '#d9c6a5', 2, 3, 0.3, { up: 0.4 });
        if (b.stT <= 0) b.st = 'idle';
        break;
      case 'breath':
        b.bt -= dt;
        if (b.bt <= 0) {
          b.bt = 0.07;
          const mx = b.x + Math.cos(b.ba) * 1.2 * b.scale, mz = b.z + Math.sin(b.ba) * 1.2 * b.scale;
          shoot(mx, mz, b.ba + (rnd() - 0.5) * 0.7, 260, { kind: 'fire', dmg: b.dmg * 0.5, r: 10, life: 1.4, h: 1.0 + b.scale * 0.5 });
        }
        b.ba += Math.sign(Math.sin(Math.atan2(dz, dx) - b.ba)) * dt * 0.9;
        b.fa = Math.atan2(Math.cos(b.ba), Math.sin(b.ba));
        if (b.stT <= 0) b.st = 'idle';
        break;
      case 'dance': {
        const ang = Math.atan2(dz, dx) + Math.PI / 2, sg = Math.sign(Math.sin(b.t * 3)) || 1;
        vx = Math.cos(ang) * sg + dx / d * 0.4; vz = Math.sin(ang) * sg + dz / d * 0.4;
        spd = 13.6 * mul;
        b.bt -= dt;
        if (b.bt <= 0) { b.bt = 0.22; shoot(b.x, b.z, Math.atan2(dz, dx) + (rnd() - 0.5) * 0.4, 120, { kind: 'note', dmg: b.dmg * 0.6, r: 9 }); }
        if (b.stT <= 0) b.st = 'idle';
        break;
      }
      case 'spiral':
        b.bt -= dt;
        if (b.bt <= 0) {
          b.bt = b.rage ? 0.05 : 0.07; b.sa += 0.42;
          for (const o of [0, Math.PI]) shoot(b.x, b.z, b.sa + o, 175, { kind: 'orb', dmg: b.dmg * 0.6, r: 8 });
        }
        b.fa = b.ang + dt * 8;
        if (b.stT <= 0) b.st = 'idle';
        break;
      case 'leap': {
        b.lt += dt;
        const k = Math.min(1, b.lt / b.ldur);
        b.x = lerp(b.lx0, b.lx1, k); b.z = lerp(b.lz0, b.lz1, k);
        b.air = Math.sin(k * Math.PI) * (5 + b.scale * 1.5);
        if (b.ltele) b.ltele.set(k);
        b.fa = Math.atan2(b.lx1 - b.lx0, b.lz1 - b.lz0);
        if (k >= 1) { b.air = 0; b.st = 'idle'; if (b.ltele) Actors.remove(b.ltele.g); b.ltele = null; landFx(b, true); }
        break;
      }
      default:
        if (d > 7.3) { vx = dx / d; vz = dz / d; } else { vx = -dz / d * 0.7; vz = dx / d * 0.7; }
        if (b.cd <= 0) {
          const mv = b.rage ? pick(b.moves) : b.moves[b.mi++ % b.moves.length];
          b.cd = (b.rage ? 1.6 : 2.4) + rnd() * 0.8;
          bossMove(b, mv);
        }
    }
    const len = Math.hypot(vx, vz);
    b.moving = len > 0.01;
    b.curSpd = b.moving ? spd : 0;
    if (b.moving) {
      const hit = moveEnt(b, vx / len * spd * dt, vz / len * spd * dt, true);
      if (hit && b.st === 'charge') { b.st = 'idle'; S.shake = 8; }
    }
    b.ang += angDiff(b.fa, b.ang) * Math.min(1, dt * (b.st === 'spiral' ? 30 : 6));
    b.y = hAt(b.x, b.z) + (b.air || 0);
    if (d < b.rad + p.r && (b.air || 0) < 1 && p.y - b.y < 1.6 * b.scale) hurtPlayer(b.st === 'charge' ? b.dmg * 1.4 : b.dmg * 0.8, b);
  }
  function giveThanks() {
    if (S.pendingThanks === 0) return;
    const v = S.pendingThanks;
    S.pendingThanks = 0;
    addGold(v, '밀린 도네');
    UI.kane(`아까 도네 ${won(v)} 감사합니다! 나중에 더 감사하다고 할게요!`, 800);
  }
  function bossDown(b) {
    S.bossesDown[b.id] = true;
    resolvePred(true);
    endBossUI();
    dropMons(m => m.minion);
    dropShots(s => s.from === 'mon');
    dropTeles(); dropHazards();
    if (b.ltele) { Actors.remove(b.ltele.g); b.ltele = null; }
    UI.burst('bossdown', 8, 1500);
    UI.kane(p.hp > p.maxHp * 0.7 ? pick(['나의 케저씨를 알까?', '나의 투랴 투랴를 알까?']) : pick(['고생이 이만저만이 아니야', '봤냐맨이야!', '뽕~!']), 2400);
    S.shake = 14;
    const g = hAt(b.x, b.z);
    Actors.burst(b.x, g + 2, b.z, '#ffe066', 60, 12, 0.35);
    Actors.flash(b.x, g + 2, b.z, '#fff3bf', 14, 0.6);
    Actors.shock(b.x, g, b.z, 12, 0.8, '#ffe066');
    giveThanks();
    if (DATA.pieceBosses.includes(b.id)) {
      addPick('piece', b.x, g, b.z, 1); S.lastBoss = b.id;
      UI.sub(b.name, DATA.story.boss[b.id][3], 3600, '#ff9d9d');
      UI.cutin(b.face, b.name + ' 격파!', '뭉탱이 조각이 떨어졌다', '#f59f00', 1800);
    } else if (b.id === 'movingman') {
      UI.cutin('movingman', '무빙맨 격파!', '유링게숭 아이그냥', '#7048e8', 1800);
      UI.sub('무빙맨', '유링게숭... 아이그냥... 줄 설게요...', 3000, '#ff9d9d');
      const S0 = S; setTimeout(() => { if (S === S0 && S.mode === 'play' && !S.boss && !S.won) busArrives(); }, 3000);
    } else if (b.id === 'gatpa') {
      S.reversed = false;
      S.won = true; parkBus();
      UI.cutin('gatpa', '갓파게슝 격파!', '유리창 다 닦아 놓고 가!', '#f59f00', 1900);
      const S0 = S; setTimeout(() => { if (S === S0) { UI.sub('정류장 사람들', '44번 출발합니다! 얼른 타세요!', 4500); setupNPCs(); } }, 2300);
    }
    save();
  }
  function getPiece() {
    S.pieces++;
    see('mungtaengi');
    UI.sfx('piece');
    UI.cutin('mungtaengi', `뭉탱이 조각 ${S.pieces}/5`, S.pieces >= 5 ? '이제 누가 봐도 뭉탱이다' : `동인천역 정류장에 사람이 ${S.pieces}명 돌아왔다`, '#f59f00', 2000);
    UI.burst('piece', 5);
    Actors.flash(p.x, p.y + 1.2, p.z, '#ffd43b', 6, 0.6);
    if (S.pieces === 3 && !S.skills[3]) {
      S.skills[3] = true;
      setTimeout(() => {
        see('omega');
        UI.cutin('omega', '오메가 케인 각성!', '스킬 3 · 눈에서 레이저', '#2b8a3e', 2200);
        UI.burst('omega', 6);
        UI.sfx('laser');
      }, 2300);
    }
    afterPiece();
    save();
  }
  function showEnding() {
    addStandee(); S.credits = true;
    UI.burst(['ㅊㅊㅊㅊㅊ', '엔딩 ㄷㄷ', '근본', 'ㅁㅌㅇ', '봤냐맨이야', '헉', '오늘 방송 근본'], 14, 2500);
    UI.kane(`오늘 방송 끝! ${won(S.stats.dona)} 했네~ 끝.`, 1500);
    UI.kane('오늘 장사 끝! 300명 빼고 다 나가!', 4200);
    setTimeout(() => UI.burst(['♪ 작별의 노래 ♪', '청소기 색소폰 ㄷㄷ', '작별의 노래 ㅠㅠ', '300명 남음'], 6, 2000), 5000);
    UI.modal((box, close) => {
      box.innerHTML = '';
      box.appendChild(ZZAL.imgEl('ending', 'end-img'));
      const t = document.createElement('div'); t.className = 'end-text';
      const mins = Math.round(S.stats.playTime / 60);
      t.innerHTML = `<h2>다녀왔습니다~</h2>
        <p>44번 버스는 동인천을 지나 방음부스 앞에 섰다. 방송은 켜져 있었고, 채팅창에는 아직 뭉탱이가 있었다.</p>
        <ul><li>레벨 ${p.lv} · 잡은 몬스터 ${S.stats.kills}마리 · 쓰러진 횟수 ${S.stats.deaths}번</li>
        <li>받은 도네 ${won(S.stats.dona)} · 코 ${S.stats.ko}개 (-${won(S.stats.koWon != null ? S.stats.koWon : S.stats.ko * 3000)})</li>
        <li>모은 짤 ${Object.keys(S.seen).length}개 · 플레이 ${mins}분</li></ul>
        <p class="kane-line">케인: 오늘 방송 끝! ${won(S.stats.dona)} 했네~ 끝.</p>
        <p>♪ 작별의 노래 (청소기 색소폰 ver.) ♪ · 오늘 장사 끝! 300명 빼고 다 나가!</p>`;
      box.appendChild(t);
      const b = document.createElement('button'); b.className = 'btn big'; b.textContent = '계속 돌아다니기';
      b.onclick = close;
      box.appendChild(b);
    }, { cls: 'ending' });
  }

  // =====================================================================
  //  이야기: 컷신 · 퀘스트 · 보스 보상 · 44번 버스
  // =====================================================================
  let cine = null, bus = null;
  const queueActors = [];
  const ez = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function playCine(beats, end) {
    for (const k in keys) keys[k] = false;
    joy.x = joy.y = 0;
    cine = { beats, i: -1, t: 0, end };
    UI.scene(true, nextBeat, () => { let n = 0; while (cine && n++ < 40) nextBeat(true); });
    nextBeat();
  }
  function nextBeat(skip) {
    const c = cine; if (!c) return;
    const old = c.beats[c.i]; if (old && old.off) old.off(skip === true);
    c.i++; c.t = 0;
    const b = c.beats[c.i];
    if (!b) { cine = null; UI.scene(false); UI.sub(null); CAM.blend = 0.9; S.pose = null; c.end && c.end(); return; }
    UI.sub(null);
    b.on && b.on(skip === true);
    if (b.sub && skip !== true) UI.sub(b.sub[0], b.sub[1], 0, b.sub[2]);
  }
  function tickCine(dt) {
    const c = cine; if (!c) return;
    c.t += dt;
    const b = c.beats[c.i], k = Math.min(1, c.t / b.d);
    b.tick && b.tick(k, dt, c.t);
    if (cine === c && c.t >= b.d) nextBeat();
  }
  function cineCam(dt) {
    const c = cine, b = c.beats[c.i]; if (!b) return;
    if (b.cam) { const k = Math.min(1, c.t / b.d); b.cam(k, CAM.pos, CAM.look); const g = Math.max(hAt(CAM.pos.x, CAM.pos.z), 0) + 0.35; if (CAM.pos.y < g) CAM.pos.y = g; }
    camera.position.copy(CAM.pos);
    if (S.shake > 0) { const s = S.shake * 0.014; camera.position.x += (rnd() - 0.5) * s; camera.position.y += (rnd() - 0.5) * s; S.shake = Math.max(0, S.shake - dt * 30); }
    camera.lookAt(CAM.look);
    CAM.tx = p.x; CAM.tz = p.z; CAM.ty = p.y + 1.45; CAM.init = true;
  }
  // 두 사람을 비스듬히 잡는 카메라: e 를 중심으로 ang 방향에서 dist 만큼 · 높이 h, 시선은 머리 높이 hy
  const shot = (ex, ey, ez2, ang, dist, h, hy) => (k, P, L) => { P.set(ex + Math.sin(ang) * dist, ey + h, ez2 + Math.cos(ang) * dist); L.set(ex, ey + hy, ez2); };

  // ---------- 프롤로그 ----------
  function prologue() {
    const [sx, sz] = World3D.spots.spawn, g = gAt(sx, sz), L = DATA.story.curve11;
    let n = 0, cardEl = null;
    p.x = sx; p.z = sz; p.ang = 0; p.dir = { x: 0, z: 1 }; p.grounded = false;
    const ground = () => { p.y = g; p.vy = 0; p.grounded = true; };
    playCine([
      { d: 2.9, on: () => { UI.card([['2021년 9월 21일, 추석', 'big'], ['케저씨는 점프킹을 하고 있었다.', '']]); p.y = g + 90; } },
      { d: 2.4, on: () => { UI.card([['거의 다 올라왔다.', 'big'], ['그런데 도네가 왔다.', '']]); } },
      { d: 6.2, on: s => { if (!s) cardEl = UI.card([['변화구 1연속', 'cnt'], [L[0], 'dona']]); }, tick: k => {
        const want = Math.min(11, 1 + Math.floor(Math.pow(k * 1.04, 1.5) * 10.9));
        while (n < want) { n++; if (cardEl && cardEl.children[1]) { cardEl.children[0].textContent = `변화구 ${n}연속`; cardEl.children[1].textContent = L[n - 1]; cardEl.children[1].className = 'dona pop' + (n % 2); } UI.sfx(n === 11 ? 'boom' : 'dona'); UI.chat(UI.randNick(), L[n - 1], { cls: 'dona' }); S.shake = 6; }
      } },
      { d: 1.5, on: s => { if (s) return; UI.card([['뿌웅~', 'huge']]); UI.sfx('fall'); } },
      { d: 4.6, on: s => { UI.card(null); if (!s) { UI.banner('뭉탱이 월드', '웰컴 투 더 뭉탱이월드!'); } p.y = g + 90; S.pose = { fall: 1 }; },
        tick: (k, dt) => { p.y = g + 90 - 76 * Math.pow(k, 1.5); p.ang += dt * 1.6; },
        cam: (k, P, T) => { const a = 0.5 + k * 1.1, d = lerp(5.4, 7.5, k); P.set(sx + Math.sin(a) * d, p.y + lerp(4.2, 6.2, k), sz + Math.cos(a) * d); T.set(sx - Math.sin(a) * 2, p.y - lerp(1.5, 5, k), sz - Math.cos(a) * 2); } },
      { d: 1.5, on: () => { S.pose = { fall: 1 }; }, tick: (k, dt) => { if (k < 0.32) { p.y = g + 14 * (1 - k / 0.32); p.ang += dt * 3; } else if (!p.grounded) { ground(); p.ang = Math.PI * 0.08; S.pose = { crash: 1 }; UI.sfx('slam'); S.shake = 18; Actors.shock(sx, g, sz, 6, 0.6, '#ffffff'); Actors.burst(sx, g + 0.2, sz, '#e9dcc0', 46, 9, 0.24, { up: 0.6 }); UI.burst(['헉', '떨어졌다 ㅋㅋㅋ', '점프킹 끝났네', '뭉탱이월드 ㅋㅋㅋ', '헉'], 6, 1200); } },
        cam: (k, P, T) => { P.set(sx + 1.6, g + 1.0, sz + 5.4); T.set(sx, Math.min(p.y, g + 5) + 0.6, sz); } },
      { d: 3.2, sub: ['케저씨', '아이고난... 분명 점프킹 하고 있었는데. 여긴 또 어디야?'], on: () => { ground(); p.ang = Math.PI * 0.08; S.pose = { crash: 1 }; }, tick: k => { S.pose = { crash: 1 - ez((k - 0.15) / 0.5) }; },
        cam: (k, P, T) => { P.set(sx + lerp(1.6, 1.2, ez(k)), g + lerp(1.0, 1.75, ez(k)), sz + lerp(5.0, 3.1, ez(k))); T.set(sx, g + lerp(0.7, 1.42, ez(k)), sz); } },
      { d: 3.6, sub: ['???', '뭉탱이 월드에 온 걸 환영해! 이쪽이야, 이쪽!', '#ffe066'], on: () => { S.pose = null; },
        cam: (k, P, T) => { const e = ez(k); P.set(sx + lerp(1.0, 2.6, e), g + lerp(2.0, 3.1, e), sz + lerp(3.6, 6.6, e)); T.set(lerp(sx, -1.4, e), g + lerp(1.4, 3.6, e), lerp(sz, -14, e)); } },
    ], () => {
      ground(); p.ang = Math.PI; p.dir = { x: 0, z: -1 }; CAM.yaw = 0; CAM.pitch = 0.3;
      S.met.intro = 1; UI.sfx('quest'); save();
      setTimeout(() => { if (S.mode === 'play') hint('move'); }, 900);
    });
  }

  // ---------- 도움말 (처음 필요할 때 한 번씩) ----------
  const HINTS = {
    move: [['W', 'A', 'S', 'D'], '이동 · 마우스로 끌면 시점 회전', '왼쪽을 끌면 이동 · 빈 곳을 끌면 시점 회전'],
    fight: [['클릭', 'J'], '공격 · Shift 로 대시하면 안 맞아', '공격 버튼으로 때리고, 대시하면 안 맞아'],
    guard: [['Q'], '맞기 직전에 누르면 "막았다구!"', '맞기 직전에 막기 버튼을 누르면 "막았다구!"'],
    slam: [['Space', '클릭'], '점프 중에 공격하면 내려찍기', '점프 중에 공격하면 내려찍기'],
    jump: [['Space'], '바닥을 스치는 공격은 점프로 넘어', '바닥을 스치는 공격은 점프로 넘어'],
    skill: [['1'], '빨개맨 · 몸이 빨개지면서 주변을 태워', '1번 버튼은 빨개맨 · 주변을 태워'],
    pad: [['E'], '점프대에서 다른 점프대로 뿌웅 날아갈 수 있어', '점프대에서 다른 점프대로 뿌웅 날아갈 수 있어'],
    climb: [['Space'], '꾹 눌렀다 떼면 높이 뛰어 · 누르는 동안 방향 잡기', '점프 버튼을 꾹 눌렀다 떼면 높이 뛰어'],
    curve: [['X'], '도네가 이상하게 꺾이기 시작하면 차단', '도네가 이상하게 꺾이기 시작하면 「변화구 차단」'],
    map: [['M'], '지도 · 노란 깃발이 다음 목적지', '메뉴에서 지도를 볼 수 있어'],
  };
  function hint(id) {
    if (S.hints[id]) return; S.hints[id] = 1;
    const h = HINTS[id]; UI.hint(isTouch() ? [] : h[0], isTouch() ? h[2] : h[1]);
  }

  // ---------- 퀘스트 ----------
  const nextBoss = () => { const l = DATA.pieceBosses.filter(b => !S.bossesDown[b]); return l.find(b => DATA.bosses[b].region === S.region) || l[0] || null; };
  function quest() {
    const q = (title, obj, t) => ({ title, obj, t });
    if (S.won) return S.ended ? q('뭉탱이 월드', '자유롭게 돌아다니기', null) : q('집으로', '44번 버스에 타기', World3D.spots.busstop);
    if (S.boss) return q(S.boss.d.final ? '44번 버스' : `흩어진 뭉탱이 ${S.pieces}/5`, `${S.boss.name} 쓰러뜨리기`, null);
    const pk = S.picks.find(k => k.kind === 'piece'); if (pk) return q(`흩어진 뭉탱이 ${S.pieces}/5`, '떨어진 뭉탱이 조각 줍기', [pk.x, pk.z]);
    if (S.pieces >= 5) return q('44번 버스', '동인천역 버스정류장으로 가기', World3D.spots.busstop);
    if (!S.met.ketki) return q('여긴 어디?', '손 흔드는 케트키와 이야기하기', World3D.spots.ketki);
    if (!S.met.kehwang) return q('여긴 어디?', '북쪽 궁전의 케황 만나기', World3D.spots.kehwang);
    const id = nextBoss(); if (!id) return q('44번 버스', '동인천역으로 가기', World3D.spots.busstop);
    return q(`흩어진 뭉탱이 ${S.pieces}/5`, `${BOSS_WHERE[id]}에서 ${DATA.bosses[id].name} 쓰러뜨리기`, bossHome(id));
  }
  function sideQuests() {
    const o = [];
    if (S.hq === 1) o.push('한탕이의 오해: 은평구의 용에게서 계약서 되찾기');
    if (S.hq === 2) o.push('한탕이의 오해: 한탕이에게 계약서 갖다주기');
    const sn = Object.keys(PARK).filter(k => S.stamps[k]).length; if (sn < 6 && (sn || S.region === 'park')) o.push(`뭉탱이월드 도장 ${sn}/6: ` + Object.keys(PARK).filter(k => !S.stamps[k]).map(k => PARK[k]).join(', '));
    return o;
  }
  let questKey = '';
  function questTick() {
    const q = S.q = quest(), key = q.title + q.obj;
    if (key !== questKey) {
      questKey = key; const e = $('#quest'); e.querySelector('.qt').textContent = q.title; e.querySelector('.qo').textContent = q.obj;
      e.classList.remove('new'); void e.offsetWidth; e.classList.add('new');
    }
    const d = q.t ? Math.round(Math.hypot(q.t[0] - p.x, q.t[1] - p.z)) : 0, ds = q.t && d > 4 ? d + 'm' : '';
    const de = $('#quest .qd'); if (de._v !== ds) { de._v = ds; de.textContent = ds; }
    const sd = sideQuests().join('\n'), se = $('#side'); if (se._v !== sd) { se._v = sd; se.innerHTML = ''; for (const t of sideQuests()) { const x = document.createElement('div'); x.textContent = t; se.appendChild(x); } }
  }

  // ---------- 보스 만남 · 보상 ----------
  function meetBoss(id, at) {
    const st = DATA.story.boss[id], m = spawnBoss(id, at, true), dx = p.x - m.x, dz = p.z - m.z, a = Math.atan2(dx, dz), sc = m.scale;
    const g = hAt(m.x, m.z); let landed = false; m.air = 26; m.y = g + 26; m.ang = a; p.dir = { x: -dx / (Math.hypot(dx, dz) || 1), z: -dz / (Math.hypot(dx, dz) || 1) }; p.ang = Math.atan2(p.dir.x, p.dir.z); p.moving = false; p.speed = 0;
    const land = () => { if (landed) return; landed = true; m.air = 0; m.y = g; m.st = 'idle'; m.stT = 0; landFx(m, false); };
    const pa2 = a + Math.PI, bx = p.x, bz = p.z;
    playCine([
      { d: 1.45, on: () => UI.sfx('boss'), tick: k => { const f = Math.max(0, 1 - Math.max(0, k - 0.12) / 0.56); if (!landed) { m.air = 26 * f * f; m.y = g + m.air; if (f <= 0) land(); } },
        cam: (k, P, L) => { P.set(bx + Math.sin(a + 0.35) * 4.2, p.y + 1.5, bz + Math.cos(a + 0.35) * 4.2); L.set(m.x, g + 1.2 * sc + Math.min(m.air, 7) * 0.7, m.z); } },
      { d: 3.4, sub: [m.name, st[1], '#ff9d9d'], on: s => { land(); m.castT = 1.1; if (!s) UI.bossTitle(m.face, m.name, st[0], 60000); UI.burst('boss', 8, 1400); }, off: () => UI.bossTitle(null),
        cam: (k, P, L) => { const e = ez(k), an = a + lerp(0.62, 0.28, e), d = lerp(4.6, 3.7, e) * sc; P.set(m.x + Math.sin(an) * d, g + (m.hover || 0) + lerp(0.75, 1.25, e) * sc, m.z + Math.cos(an) * d); L.set(m.x - Math.cos(an) * 0.55 * sc, g + (m.hover || 0) + 1.32 * sc, m.z + Math.sin(an) * 0.55 * sc); } },
      { d: 2.6, sub: ['케저씨', st[2]], cam: (k, P, L) => { const an = pa2 - 0.5 + k * 0.12; P.set(bx + Math.sin(an) * 2.7, p.y + 1.62, bz + Math.cos(an) * 2.7); L.set(bx, p.y + 1.42, bz); } },
    ], () => {
      land(); S.met[id] = 1; m.cd = 1.4; m.castT = 0; $('#bossbar').classList.remove('hidden'); CAM.yaw = Math.atan2(p.x - m.x, p.z - m.z); CAM.pitch = 0.3;
      if (id === 'chunjat') setTimeout(() => S.boss && hint('fight'), 400);
      if (id === 'halla') setTimeout(() => S.boss && hint('jump'), 400);
      if (id === 'gatpa') startReverse();
    });
    return m;
  }
  function startReverse() { S.reversed = true; setTimeout(() => UI.toast('조작이 반대로! (갓파게슝의 영도)', 2600), 500); }
  function grantPerk(id, quiet) {
    const k = DATA.story.perk[id]; if (!k || S.perks[id]) return;
    S.perks[id] = 1;
    if (id === 'halla') { p.maxHp += 40; p.hp = p.maxHp; }
    if (id === 'dragon') { p.atk += 5; S.hq = Math.max(S.hq, 2); see('contract'); }
    if (!quiet) UI.reward(id === 'dragon' ? 'contract' : id === 'halla' ? pu('pear', 'halla') : id, k[0], k[1]);
  }
  // 조각을 주운 뒤: 능력 → 정류장에 한 명 돌아옴 → 다음 단서
  function afterPiece() { const S1 = S; setTimeout(() => { if (S !== S1 || S.mode !== 'play') return; if (busy() || S.boss) { S.skyN = S.pieces; afterPiece2(); } else pieceCine(afterPiece2); }, S.pieces === 3 ? 4600 : 2100); }
  function afterPiece2() {
    const S0 = S, miss = DATA.pieceBosses.filter(b => S.bossesDown[b] && !S.perks[b]), id = miss.includes(S.lastBoss) ? S.lastBoss : miss[0]; S.lastBoss = null;
    const ok = f => () => { if (S === S0 && S.mode === 'play') f(); };
    if (id) setTimeout(ok(() => grantPerk(id)), 500);
    setTimeout(ok(() => {
      const nb = nextBoss(); UI.news(DATA.story.news[S.pieces >= 5 ? 'station' : nb] || DATA.story.news.station); UI.sfx('quest');
      UI.burst(S.pieces >= 5 ? ['44번 온다 ㄷㄷ', '집에 가자', '동인천역 ㄱㄱ', '헉'] : ['뭉탱일보 ㅋㅋ', '다음 거기네 ㄱㄱ', `정류장에 ${S.pieces}명 됐대`], 3, 1800);
      hint('map');
    }), 5000);
    if (id && S.pieces === 1) setTimeout(ok(() => UI.sub('케저씨', '춘잣... 아, 이거 움직이기 전에 자꾸 입에 붙네.', 3800)), 5800);
  }

  // ---------- 정류장: 뭉탱이로 서 있는 사람들 · 44번 버스 ----------
  const QPOS = [[-2.9, 0.5, 0.2], [-1.9, -0.25, -0.3], [2.5, 0.35, 0.1], [3.3, -0.35, 0.5], [-3.5, -0.75, -0.1]];
  function placeQueue() {
    if (queueActors.length) return;
    const [bx, bz] = World3D.spots.busstop, keys2 = [3, 11, 19, 33, 41];
    QPOS.forEach(([ox, oz, da], i) => {
      const x = bx + ox, z = bz + oz, a = Actors.make(Object.assign({ key: 'pool:' + keys2[i] }, WILD_LOOKS[(i * 3 + 1) % WILD_LOOKS.length]));
      a.root.position.set(x, gAt(x, z), z); a.root.rotation.y = Math.PI + da; a.root.visible = false;
      queueActors.push({ a, x, z, ang0: Math.PI + da, hop: 0 });
    });
  }
  function syncQueue(dt) {
    const n = S.won ? 5 : S.pieces, wave = S.busWave;
    queueActors.forEach((q, i) => {
      const on = i < n; q.on = on; if (!on) { q.a.root.visible = false; return; }
      q.a.root.visible = true;
      const d = Math.hypot(p.x - q.x, p.z - q.z), want = d < 5 && !cine ? Math.atan2(p.x - q.x, p.z - q.z) : q.ang0; q.a.root.rotation.y += angDiff(want, q.a.root.rotation.y) * Math.min(1, dt * 4);
      Actors.pose(q.a, dt, { t: RT, cheer: wave });
    });
  }
  // 길을 따라 들어와서 정류장 앞(동쪽 보고)에 섬
  let busPath = null;
  function busAt(k) {
    if (!busPath) {
      const R = World3D.BY_ID.station, m = R.mid, l = Math.hypot(R.x - m[0], R.z - m[1]), ux = (R.x - m[0]) / l, uz = (R.z - m[1]) / l, [bx, bz] = World3D.spots.busstop;
      const c = (d) => V(R.x - ux * d, 0, R.z - uz * d);
      busPath = new THREE.CatmullRomCurve3([c(62), c(48), c(34), c(23).add(V(-0.5, 0, 0)), V(bx - 5.4, 0, bz - 3.5), V(bx, 0, bz - 2.6)], false, 'centripetal');
    }
    const q = busPath.getPointAt(clamp(k, 0, 1)), t = busPath.getTangentAt(clamp(k, 0, 1)); return { x: q.x, z: q.z, ang: Math.atan2(t.x, t.z) };
  }
  function putBus(x, y, z, ang, pitch = 0, roll = 0) { bus.g.visible = true; bus.g.position.set(x, y, z); bus.g.rotation.set(pitch, ang, roll, 'YXZ'); }
  function busGround(b) {
    const f = 3.15, r = -2.75, s = Math.sin(b.ang), c = Math.cos(b.ang), hf = hAt(b.x + s * f, b.z + c * f), hr = hAt(b.x + s * r, b.z + c * r);
    putBus(b.x, (hf * -r + hr * f) / (f - r), b.z, b.ang, -Math.atan2(hf - hr, f - r));
  }
  function parkBus() { if (!bus) return; busGround(Object.assign(busAt(1), { ang: Math.PI / 2 })); S.busIn = true; }
  const busHit = (x, z, r) => { if (!S || !S.busIn || !bus) return false; const [bx, bz] = [bus.g.position.x, bus.g.position.z]; return Math.abs(x - bx) < 5.25 + r && Math.abs(z - bz) < 1.24 + r; };
  // 무빙맨 → 버스 도착 → 갓파게슝이 유리창에
  function busArrives() {
    const st = { a: null }, [bx, bz] = World3D.spots.busstop;
    p.x = bx + 1.5; p.z = bz + 0.4; p.y = gAt(p.x, p.z); p.vy = 0; p.grounded = true; p.dir = { x: -0.6, z: -0.8 }; p.ang = Math.atan2(-0.6, -0.8); p.moving = false; p.speed = 0;
    const look = Object.assign({ key: 'gatpa', scale: 1.25 }, BOSS_LOOK.gatpa, { acc: ['halo'] }); const g = () => { if (!st.a) st.a = Actors.make(look); return st.a; };
    const cling = dt => { const a = g(), s = Math.sin(bus.g.rotation.y), c = Math.cos(bus.g.rotation.y), ox = 1.55, oz = 1.2; a.root.position.set(bus.g.position.x + c * ox + s * oz, bus.g.position.y + 0.62, bus.g.position.z - s * ox + c * oz); a.root.rotation.y = bus.g.rotation.y - Math.PI / 2 + Math.PI; Actors.pose(a, dt, { t: RT, mill: 1 }); };
    playCine([
      { d: 2.6, sub: ['정류장 사람들', '어? 저거 44번 버스 아니야?'], on: () => { UI.burst(['44번 ㄷㄷ', '버스 온다', '헉', '집에 가자'], 6, 1800); UI.sfx('bus'); S.busWave = true; }, tick: (k, dt) => { const b = busAt(0.24 + k * 0.36); busGround(b); bus.wheels.forEach(w => w.rotation.x += dt * 16); cling(dt); },
        cam: (k, P, L) => { P.set(bx - lerp(6.6, 6.0, k), gAt(bx, bz) + 1.95, bz + 2.0); L.copy(bus.g.position).lerp(V(bx, gAt(bx, bz) + 1.3, bz), 0.42); L.y = gAt(bx, bz) + 1.75; } },
      { d: 3.4, tick: (k, dt) => { const e = 0.6 + 0.4 * (1 - Math.pow(1 - k, 2)); busGround(busAt(e)); bus.wheels.forEach(w => w.rotation.x += dt * 14 * (1 - k)); cling(dt); }, sub: ['???', 'ㄹㄹㄹㄹ! 어딜 그냥 가! 차 세워 차!', '#ff9d9d'],
        cam: (k, P, L) => { const q = bus.g.position, r = bus.g.rotation.y - 0.55 * (1 - k * 0.5); P.set(q.x + Math.cos(r) * 6.4 + Math.sin(r) * 2.4, q.y + 2.0, q.z - Math.sin(r) * 6.4 + Math.cos(r) * 2.4); L.copy(q); L.y += 1.55; } },
      { d: 2.8, sub: ['케저씨', '차 지나가는데 유리에 달라붙어서 팔을 저러고 있어! 이거 소래포구 그 사람이잖아!'], on: () => { parkBus(); UI.burst('boss', 8, 1400); }, tick: (k, dt) => cling(dt),
        cam: (k, P, L) => { P.set(bx + lerp(3.8, 3.0, k), gAt(bx, bz) + 2.3, bz - 7.4); L.set(bx + 1.0, gAt(bx, bz) + 1.9, bz - 3.6); } },
    ], () => { parkBus(); S.busWave = false; if (st.a) Actors.dispose(st.a); S.met.bus = 1; save(); finalFight('gatpa'); });
  }
  // 마지막 싸움터: 버스와 정류장이 옆으로 보이는 광장 서쪽
  function finalFight(id) { const [bx, bz] = World3D.spots.busstop; p.x = bx - 14.5; p.z = bz + 3.2; p.y = gAt(p.x, p.z); p.vy = 0; meetBoss(id, [bx - 13.5, bz - 7.8]); }
  function meetMovingman() {
    const [bx, bz] = World3D.spots.busstop;
    playCine([
      { d: 2.8, sub: ['정류장 사람들', '다섯 명이면 이제 뭉탱이지! 44번 곧 온대!'], on: () => { S.busWave = true; p.x = bx; p.z = bz - 2.4; p.y = gAt(p.x, p.z); p.ang = Math.PI; p.dir = { x: 0, z: -1 }; UI.sfx('quest'); }, cam: (k, P, L) => { P.set(bx + lerp(5.5, 4.2, k), gAt(bx, bz) + 2.1, bz - lerp(6.4, 5.6, k)); L.set(bx - 0.4, gAt(bx, bz) + 1.1, bz); } },
      { d: 2.6, sub: ['???', '지 혼자!', '#ff9d9d'], on: () => { S.busWave = false; UI.sfx('mach'); S.shake = 10; Actors.burst(bx, gAt(bx, bz) + 0.6, bz - 3, '#ffffff', 40, 10, 0.2, { flat: true }); UI.burst(['헉', '새치기 ㄷㄷ', '마하9 ㄷㄷ', '지 혼자!'], 6, 900); }, cam: (k, P, L) => { P.set(bx + 4.2, gAt(bx, bz) + 2.1, bz - 5.6); L.set(bx - 0.4 - k * 2, gAt(bx, bz) + 1.1, bz - k * 4); } },
    ], () => finalFight('movingman'));
  }
  // 엔딩: 버스가 떠오르고, 갓파게슝은 아직 유리창에
  function rideHome() {
    const st = { a: null }, [bx, bz] = World3D.spots.busstop, y0 = gAt(bx, bz); parkBus(); const b0 = busAt(1), clock0 = S.clock;
    S.clock = Math.floor(S.clock / DAY) * DAY + DAY * 0.545;
    const cling = dt => { if (!st.a) st.a = Actors.make(Object.assign({ key: 'gatpa', scale: 1.0 }, BOSS_LOOK.gatpa, { acc: ['halo'] })); const a = st.a, q = bus.g, m = V(1.5, 0.75, -1.4).applyEuler(q.rotation).add(q.position); a.root.position.copy(m); a.root.rotation.y = q.rotation.y + Math.PI / 2; Actors.pose(a, dt, { t: RT, mill: 1 }); };
    playCine([
      { d: 3.2, sub: ['케저씨', '자, 줄 서시고~ 한 분씩! ...그냥 뭉탱이로 타!'], on: () => { p.x = bx; p.z = bz + 0.2; p.y = y0; p.dir = { x: 0, z: -1 }; p.ang = Math.PI; UI.burst(['ㅊㅊㅊㅊㅊ', '집에 간다 ㄷㄷ', '44번 근본', '헉'], 8, 2000); S.busWave = true; }, cam: (k, P, L) => { P.set(bx - lerp(5.8, 4.6, ez(k)), y0 + 1.8, bz + 3.4); L.set(bx + 0.4, y0 + 1.3, bz - 0.6); } },
      { d: 3.0, on: () => { S.hidePlayer = true; S.riding = true; UI.sfx('bus'); }, tick: (k, dt) => { const x = b0.x + 9 * k * k; busGround({ x, z: b0.z, ang: Math.PI / 2 }); bus.wheels.forEach(w => w.rotation.x += dt * 26 * k); cling(dt); }, sub: ['갓파게슝', 'ㄹㄹㄹㄹ! 다음에 또 오시면 게슝 두 마리!', '#ff9d9d'],
        cam: (k, P, L) => { P.set(bx + 4.5, y0 + 2.2, bz - 9.5); L.set(b0.x + 9 * k * k + 1, y0 + 1.6, b0.z); } },
      { d: 6.0, on: () => { UI.sfx('fly'); if (!cine) return; UI.kane('오늘 방송 끝!', 2500); }, tick: (k, dt) => { const e = k * k; putBus(b0.x + 9 + 46 * e, y0 + 44 * Math.pow(e, 0.8), b0.z - 78 * e * e, Math.PI / 2 + 1.15 * k * k, -0.5 * Math.sin(Math.min(1, k * 2) * Math.PI / 2), -0.16 * k + Math.sin(RT * 2) * 0.05); bus.wheels.forEach(w => w.rotation.x += dt * 30); cling(dt); if (rnd() < 0.7) Actors.burst(bus.g.position.x - 4, bus.g.position.y + 0.5, bus.g.position.z, '#ffd8a8', 2, 2, 0.35, { grav: 0, life: 0.9 }); },
        cam: (k, P, L) => { P.set(bx + 1, y0 + lerp(2.4, 3.6, k), bz - 6.5); L.copy(bus.g.position); L.y += 1.2; } },
      { d: 3.4, on: s => { if (!s) UI.card([['그날 이후 44번 버스는', ''], ['뭉탱이로 기다리는 사람들 앞에 꼭 선다.', 'big']], { cls: 'white' }); } },
    ], () => {
      UI.card(null); if (st.a) Actors.dispose(st.a); S.busWave = false; S.hidePlayer = false; S.riding = false; S.clock = clock0; S.ended = true; parkBus();
      const [x, z] = World3D.spots.spawn; p.x = x; p.z = z; p.y = gAt(x, z); CAM.init = false; CAM.blend = 0; CAM.yaw = 0; save(); showEnding();
    });
  }


  // =====================================================================
  //  뭉탱이월드: 탈것 · 뿌웅 점프대 · 변화구 막기 · 땐스 타임
  // =====================================================================
  let ride = null, fly = null, dance = null;
  const busy = () => !!(More.mode || ride || fly || dance || cine);
  const PARK = { wheel: '물레방아', drop: '나락의 탑', carousel: '강강술래', coaster: '마하 광차', stage: '땐스 타임', photo: '초상화' };
  function stamp(id) {
    S.stamps = S.stamps || {}; if (S.stamps[id]) return; S.stamps[id] = 1; const n = Object.keys(PARK).filter(k => S.stamps[k]).length, N = Object.keys(PARK).length;
    UI.sfx('quest'); UI.toast(`뭉탱이월드 도장: ${PARK[id]} (${n}/${N})`, 2600);
    if (n === N) setTimeout(() => { if (S.mode !== 'play') return; p.maxHp += 30; p.hp = p.maxHp; addGold(30000, '뭉탱이월드 주민증'); UI.reward('title', '뭉탱이월드 주민증', '도장 여섯 개 완성 · 최대 HP +30'); UI.burst(['주민증 나왔다 ㄷㄷ', '근본', '뭉탱이월드 정복', 'ㅊㅊㅊ'], 6); save(); }, 1800); else save();
  }
  function rideBar(on, name) { const b = $('#ridebar'); document.body.classList.toggle('riding', !!on); b.classList.toggle('hidden', !on || !name); if (on && name) { b.querySelector('b').textContent = name; b.querySelector('span').textContent = isTouch() ? '화면을 누르면 내리기' : 'E 내리기'; } }
  const RIDE_SAY = {
    wheel: [[0.06, '케저씨', '와, 올라간다. 바구니 위에 이거 내 머리 아니야?'], [0.33, '케저씨', '오~ 여기서 보니까 섬이 다 보이네. 근데 모양이 좀...'], [0.5, '케저씨', '섬이 사람 얼굴이잖아! 저 호수가 눈이고, 여기가 입이고!', 'aha'], [0.8, '케저씨', '턱에 동인천역이 있네. 버스 타려면 턱까지 가야 되는 거였어.']],
    drop: [[0.03, '안내 방송', '올라갑니다. 떨어질 땐 뭉탱이로 떨어집니다.'], [0.34, '케저씨', '아니 너무 높은데? 어디까지 올라가?']],
    carousel: [[0.05, '케저씨', '뭐야, 다들 손잡고 어디 가? 나 왜 머리 위에 있어?'], [0.55, '케저씨', '송편은 드셨나요~ 근데 이거 왜 재밌지...']],
    coaster: [[0.02, '안내 방송', '마하 광차, 출발합니다. 손잡이는 마하 9부터 잡아 주세요.'], [0.3, '케저씨', '무빙맨이 이거 타고 다닌 거였어!'], [0.7, '케저씨', '아이고난!!! 세워! 스킵이야!']],
  };
  async function startRide(id) {
    const r = Park3D.rides[id]; if (!r || !r.start || busy() || S.boss) return;
    $('#fade').classList.add('on'); S.locked = true; await sleep(320); if (S.mode !== 'play') { S.locked = false; $('#fade').classList.remove('on'); return; }
    S.locked = false; r.ev = null; r.start(); ride = { id, r, t: 0, said: 0, cam: false }; for (const k in keys) keys[k] = false; p.vy = 0; p.moving = false; p.speed = 0; p.swing = -1;
    if (r.hideCar) r.hideCar(true); if (id === 'drop') r.ev = ph => dropEvent(ph); rideBar(true, r.name); UI.sfx('quest'); if (id === 'coaster') setTimeout(() => ride && UI.sfx('mach'), 1200);
    $('#fade').classList.remove('on');
  }
  function dropEvent(ph) {
    if (!ride || ride.id !== 'drop') return;
    if (ph === 'hold') { UI.sub('케저씨', '잠깐만, 여기서 떨어지면 뭉탱이월...', 2400); UI.burst(['ㄷㄷㄷ', '나락 가즈아', '헉'], 3, 900); }
    if (ph === 'fall') { UI.sub(null); UI.sfx('puung'); UI.sfx('fall'); ride.wasFall = true; UI.burst(['나락 ㅋㅋㅋㅋ', '뿌웅~', 'ㅋㅋㅋㅋㅋ', '나락 갔다'], 6, 1300); }
    if (ph === 'bounce') { UI.sfx('boom'); S.shake = 22; UI.cutin('halla', '나락', '떨어졌습니다', '#ff4d5e', 1500); }
  }
  // 막힌 자리면 가장 가까운 빈자리로
  function freeSpot(x, z, r = 0.42, far = 7) {
    if (!World3D.blocked(x, z, r)) return [x, z];
    for (let d = 0.5; d <= far; d += 0.5) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; if (!World3D.blocked(X, Z, r) && hAt(X, Z) > 0.2) return [X, Z]; }
    return null;
  }
  function endRide(early) {
    const q = ride; if (!q || q.ending) return; q.ending = true; $('#fade').classList.add('on');
    setTimeout(() => {
      if (ride !== q) { $('#fade').classList.remove('on'); return; } ride = null; q.r.stop(); if (q.r.hideCar) q.r.hideCar(false); S.pose = null; pa.root.rotation.x = 0; rideBar(false); UI.sub(null);
      const [x, z] = freeSpot(...q.r.exit) || q.r.exit; p.x = x; p.z = z; p.y = gAt(x, z); p.vy = 0; p.grounded = true; CAM.init = false; CAM.yaw = Math.PI; p.dir = { x: 0, z: -1 }; $('#fade').classList.remove('on');
      if (!early || q.t > 7) { stamp(q.id); UI.kane({ wheel: '오~ 근본 물레방아네', drop: '봤냐맨이야! 안 무서웠다고!', carousel: '한 번만 더 탈까?', coaster: '마하 9 별거 아니네~' }[q.id], 500); }
    }, 320);
  }
  function rideTick(dt) {
    const q = ride; q.t += dt; const o = q.r.pos({}); p.x = o.x; p.y = o.y; p.z = o.z; p.ang = o.ang; p.dir = { x: Math.sin(o.ang), z: Math.cos(o.ang) }; p.grounded = true; p.moving = false; p.speed = 0; p.inv = 0; p.dashT = 0; q.pitch = o.pitch || 0; S.shake = Math.max(0, S.shake - dt * 30);
    const k = q.r.k(), L = RIDE_SAY[q.id]; S.pose = q.id === 'drop' ? { sit: 1, cheer: q.r.phase === 'fall' ? 1 : 0, noLook: 1 } : q.id === 'wheel' ? { wave: k > 0.02 && k < 0.12 ? 1 : 0 } : { sit: 1, cheer: q.id === 'coaster' && q.r.v > 13 ? 1 : 0, noLook: q.id === 'coaster' };
    if (L[q.said] && k >= L[q.said][0]) { const l = L[q.said++]; UI.sub(l[1], l[2], 4200); if (l[3] === 'aha') { UI.sfx('piece'); UI.burst(['헉', '섬이 뭉탱이였네 ㄷㄷ', '얼굴이 섬만 하네 ㅋㅋ', '근본 섬', '소름'], 7, 2000); see('mungtaengi'); } }
    if (q.id === 'coaster' && q.r.v > 8) { q.wind = (q.wind || 0) - dt; if (q.wind <= 0) { q.wind = 0.32; UI.sfx('swing'); } }
    $('#ridebar u').style.width = (k * 100) + '%'; if (q.r.done()) endRide(false);
  }
  function rideCam(dt) { ride.r.cam(_cp, _cl, RT); const f = ride.cam ? 1 - Math.exp(-dt * (ride.id === 'coaster' ? 9 : 7)) : 1; ride.cam = true; CAM.pos.lerp(_cp, f); CAM.look.lerp(_cl, f); camera.position.copy(CAM.pos); if (S.shake > 0) { const s = S.shake * 0.014; camera.position.x += (rnd() - 0.5) * s; camera.position.y += (rnd() - 0.5) * s; } camera.lookAt(CAM.look); CAM.tx = p.x; CAM.tz = p.z; CAM.ty = p.y + 1.45; }

  // ---------- 뿌웅 점프대 ----------
  const padOf = id => Park3D.pads.find(q => q.id === id);
  function padFound(id) { S.pads = S.pads || {}; if (S.pads[id]) return; S.pads[id] = 1; const q = padOf(id); if (!q) return; UI.toast(`뿌웅 점프대 발견: ${q.name}`, 2400); UI.sfx('quest'); if (!S.hints.pad) hint('pad'); save(); }
  async function talkPad(n) {
    padFound(n.ref.pad.id); if (Object.keys(S.pads).length < 2) { await UI.dialog([{ name: '뿌웅 점프대', text: '밟으면 뿌웅 하고 날아가는 방석이다. 다른 점프대를 하나 더 찾으면 그리로 날아갈 수 있다.' }]); return; }
    if (S.boss) { UI.toast('싸우는 중에는 못 날아가!'); return; } openMap(n.ref.pad);
  }
  function launch(from, to) {
    if (busy() || !to) return; const y0 = gAt(from.x, from.z) + 0.6, d = Math.hypot(to.x - from.x, to.z - from.z); fly = { x0: from.x, z0: from.z, y0, x1: to.x, z1: to.z, y1: gAt(to.x, to.z) + 0.6, t: -0.55, T: 1.5 + d / 62, h: 15 + d * 0.17, from, to, a: Math.atan2(to.x - from.x, to.z - from.z) };
    for (const k in keys) keys[k] = false; p.x = from.x; p.z = from.z; p.y = y0; p.moving = false; p.swing = -1; p.ang = fly.a; from.sv = -9; rideBar(true); dropMons(m => !m.boss);
  }
  function flyTick(dt) {
    const f = fly, b = f.t; f.t += dt; p.moving = false; p.speed = 0; p.inv = 0; S.shake = Math.max(0, S.shake - dt * 30);
    if (f.t < 0) { p.y = f.y0 - 0.25 * Math.sin(clamp((f.t + 0.55) / 0.5, 0, 1) * Math.PI); S.pose = { slump: 1 }; return; }
    if (b < 0) { UI.sfx('puung'); f.from.sv = 16; floater(p.x, p.y + 1.6, p.z, '뿌웅!', '#ff8fa3', 40, 1.3); Actors.shock(p.x, p.y - 0.4, p.z, 5, 0.5, '#ffb3c1'); Actors.burst(p.x, p.y, p.z, '#ffffff', 26, 7, 0.25, { flat: true, grav: 0, life: 0.6 }); S.shake = 12; UI.burst(['뿌웅 ㅋㅋㅋ', '날아간다 ㄷㄷ', '뿌웅~', '웰컴 투 더 뭉탱이월드'], 3, 900); S.stats.puung = (S.stats.puung || 0) + 1; }
    const k = Math.min(1, f.t / f.T); p.x = lerp(f.x0, f.x1, k); p.z = lerp(f.z0, f.z1, k); p.y = lerp(f.y0, f.y1, k) + 4 * f.h * k * (1 - k); p.dir = { x: Math.sin(f.a), z: Math.cos(f.a) }; p.ang = f.a + (k < 0.12 ? (0.12 - k) * 50 : k > 0.9 ? 0 : Math.sin(f.t * 2) * 0.3); p.grounded = false; S.pose = { fall: 1 };
    if (rnd() < 0.6) Actors.burst(p.x, p.y + 0.3, p.z, '#ffffff', 1, 0.6, 0.3, { grav: 0, life: 0.8 });
    if (f.T > 2.4 && !f.said && k > 0.42) { f.said = true; if (!S.hints.face) { S.hints.face = 1; UI.sub('케저씨', '어? 섬이... 뭉탱이 얼굴이야?!', 2200); UI.burst(['헉', '섬이 얼굴이네 ㄷㄷ', '눈 파란 거 봐', 'ㅁㅌㅇ'], 5, 1200); } else if (rnd() < 0.4) UI.sub('케저씨', pick(['내려줘!!!', '집에 이렇게 가면 안 되나?', '아이고난~~~', '이거 착지는 어떻게 해?!']), 1800); }
    if (k >= 1) { fly = null; S.pose = null; p.y = gAt(p.x, p.z); p.vy = 0; p.grounded = true; f.to.sv = -10; UI.sfx('slam'); S.shake = 14; Actors.shock(p.x, p.y + 0.1, p.z, 4, 0.5, '#ffffff'); Actors.burst(p.x, p.y + 0.1, p.z, '#e9dcc0', 18, 6, 0.22, { flat: true, grav: 0, life: 0.5 }); rideBar(false); CAM.yaw = f.a + Math.PI; CAM.blend = 0.9; CAM.tx = p.x; CAM.tz = p.z; CAM.ty = p.y + 1.45; camGround.y = p.y; save(); }
  }
  function flyCam(dt) {
    const f = fly, k = clamp(f.t / f.T, 0, 1), up = Math.sin(k * Math.PI), sx = Math.sin(f.a), sz = Math.cos(f.a), d = lerp(8, 12, up); _cp.set(p.x - sx * d + sz * 2.2 * up, p.y + 2.6 + up * 5.5, p.z - sz * d - sx * 2.2 * up); _cl.set(p.x + sx * 5 * up, p.y + 0.9 - up * 3.2, p.z + sz * 5 * up);
    const e = f.cam ? 1 - Math.exp(-dt * 8) : 1; f.cam = true; const g = Math.max(hAt(_cp.x, _cp.z), 0) + 1; if (_cp.y < g) _cp.y = g; CAM.pos.lerp(_cp, e); CAM.look.lerp(_cl, e); camera.position.copy(CAM.pos); camera.lookAt(CAM.look);
  }

  // ---------- 변화구 막기 ----------
  function throwCurve(nick, force) {
    const real = !force && rnd() < 0.38, [head, tail] = pick(real ? DATA.curveReal : DATA.curvePair), amount = (1 + Math.floor(rnd() * 5)) * (real ? 3000 : 1000), S0 = S;
    UI.chat(nick, `${won(amount)} 후원`, { cls: 'dona' }); if (!S.hints.curve) hint('curve');
    UI.donation({ curve: true, real, nick, amount, head, tail, key: real ? 'smile' : pick(['mungtaengi', 'title', 'whatisthis']), end: r => {
      if (S !== S0 || S.mode !== 'play') return ''; S.stats.dona += amount; const bd = Park3D.rides.board;
      if (!real && r === 'block') { S.curveRow = 0; S.stats.curveOk = (S.stats.curveOk || 0) + 1; addGold(amount * 2, '변화구 차단'); p.mp = p.maxMp; UI.sfx('beatOk'); S.viewers += 800; UI.burst(['막았다 ㄷㄷ', '방어부스터 ㅋㅋ', '봤냐맨이야', '반응속도 ㄷㄷ'], 4); const l = pick(DATA.kaneBlock); UI.kane(l, 600); return l + ' (돈은 두 배로 챙김)'; }
      if (!real) {
        S.curveRow = (S.curveRow || 0) + 1; S.stats.curve = (S.stats.curve || 0) + 1; if (bd) { bd.n = S.stats.curve; bd.dirty = true; } addGold(amount, '도네'); const l = pick(DATA.kaneCurve); UI.kane(l, 1500); if (!busy()) { const up = climbH() > 2.2; puungUp(up ? 7 : S.curveRow >= 11 ? 34 : 15); if (up) { const dx = p.x - CL.C.x, dz = p.z - CL.C.z, l = Math.hypot(dx, dz) || 1; p.dashDir = { x: dx / l, z: dz / l }; p.dashT = 0.24; p.charge = 0; } } if (!S.boss) { S.danceT = Math.max(S.danceT, 9); flipWorld(9); }
        if (S.curveRow >= 11) { UI.cutin('mungtaengi', '변화구 11연속', '전설의 점프킹 재현 · 웰컴 투 더 뭉탱이월드', '#ffd43b', 2600); addGold(110000, '11연속 기념'); S.curveRow = 0; } else UI.burst(['뿌웅 ㅋㅋㅋ', '변화구 ㅋㅋㅋ', '웰컴 투 더 뭉탱이월드', `${S.curveRow}연속 ㄷㄷ`], 5, 1200); return `뿌웅~ (변화구 ${S.curveRow}연속)`;
      }
      if (r === 'block') { UI.sfx('hurt'); UI.burst(['진짜 응원인데 ㅋㅋㅋ', '아이고난', '시청자 울겠다', '사과해라'], 4); UI.kane('아 미안합니다... 변화구인 줄 알았어요.', 900); p.bow = 60; p.bowT = 2; return '진짜 응원이었는데... 죄송합니다. (도네 취소)'; }
      addGold(amount, '도네'); UI.kane(`${nick}님 ${amount.toLocaleString('ko-KR')}원 감사합니다~`, 700); UI.burst(['훈훈', '의외로 정상', '이걸 안 꺾네 ㄷㄷ'], 2); return '오옹 진짜 응원이었네! 감사합니다~';
    } });
  }
  function puungUp(v) { p.vy = v; p.grounded = false; p.puung = 1; p.slam = false; UI.sfx('puung'); floater(p.x, p.y + 1.9, p.z, '뿌웅!', '#ff8fa3', 38, 1.4); Actors.shock(p.x, p.y + 0.1, p.z, 3.6, 0.45, '#ffb3c1'); Actors.burst(p.x, p.y + 0.2, p.z, '#ffffff', 18, 6, 0.22, { flat: true, grav: 0, life: 0.5 }); S.shake = Math.max(S.shake, 10); }

  // ---------- 땐스 타임 ----------
  function danceEvent() {
    S.danceT = 12; flipWorld(12); UI.banner('땐스 타임', '♪ 다 같이 춤추는 시간 · 때리면 두 배로 아픔'); UI.sfx('quest'); UI.burst(['땐스 타임 ㄷㄷ', '♪♪♪', '몬스터도 춘다 ㅋㅋㅋ', '땐스 땐스', '춤 근본'], 7, 2200); S.viewers += 2200;
  }
  const DN = 30, BEAT = 60 / 128;
  async function danceGame() {
    if (busy() || S.boss) return; const st = Park3D.rides.stage; $('#fade').classList.add('on'); S.locked = true; await sleep(300); S.locked = false; if (S.mode !== 'play') { $('#fade').classList.remove('on'); return; }
    const notes = []; let b = 4, last = -1; for (let i = 0; i < DN; i++) { let k; do k = Math.floor(rnd() * 4); while (k === last && rnd() < 0.7); last = k; notes.push({ t: b * BEAT, k, st: 0 }); b += i > 8 && rnd() < 0.3 ? 0.5 : i < 8 || rnd() < 0.5 ? 1 : 1.5; if (b % 1 && rnd() < 0.7) b += 0.5; }
    dance = { t: 0, notes, score: 0, combo: 0, best: 0, hit: 0, miss: 0, txt: '', tt: 0, key: [0, 0, 0, 0], end: b * BEAT + 1.2, st }; for (const k in keys) keys[k] = false; p.x = st.x; p.z = st.z - 0.2; p.y = st.y; p.ang = 0; p.dir = { x: 0, z: 1 }; p.moving = false; p.vy = 0; p.grounded = true; st.beat.hot = true; rideBar(true); $('#dance').classList.remove('hidden'); $('#fade').classList.remove('on'); UI.burst(['땐스 타임!!!', '♪♪♪', 'ㄷㄷㄷ'], 4, 1200);
  }
  function danceHit(k) {
    const d = dance; if (!d) return; d.key[k] = 0.14; let b = null, bd = 0.24; for (const n of d.notes) if (!n.st && n.k === k) { const e = Math.abs(n.t - d.t); if (e < bd) { bd = e; b = n; } }
    if (!b) return; b.st = 1; d.hit++; d.combo++; d.best = Math.max(d.best, d.combo); const pf2 = bd < 0.1; d.score += pf2 ? 100 : 60; d.txt = pf2 ? '근본!' : '오옹'; d.tc = pf2 ? '#ffe066' : '#8ce99a'; d.tt = 0.5; UI.sfx('beatOk'); if (d.combo % 10 === 0) UI.burst([`${d.combo}콤보 ㄷㄷ`, '춤신춤왕', '근본 댄스'], 3, 700);
  }
  const DCOL = ['#ff5da2', '#5dd6ff', '#ffe25d', '#8cff7a'], DARR = ['←', '↓', '↑', '→'];
  function danceTick(dt) {
    const d = dance; d.t += dt; p.speed = 0; S.pose = { dance: 1, cheer: d.combo >= 10 && Math.floor(d.t / BEAT) % 8 > 5 ? 1 : 0 }; p.ang = Math.sin(d.t * Math.PI / BEAT / 4) * 0.35; S.shake = Math.max(0, S.shake - dt * 30);
    for (const n of d.notes) if (!n.st && d.t > n.t + 0.24) { n.st = 2; d.miss++; d.combo = 0; d.txt = '뿌웅'; d.tc = '#ff8fa3'; d.tt = 0.5; UI.sfx('step2'); } d.tt -= dt; for (let i = 0; i < 4; i++) d.key[i] -= dt;
    const c = $('#dance canvas'), g = c.getContext('2d'), W = c.width, H = c.height, lw = W / 4, jy = H - 92; g.clearRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { g.fillStyle = d.key[i] > 0 ? DCOL[i] + '55' : 'rgba(12,10,22,.62)'; g.fillRect(i * lw + 4, 0, lw - 8, H); g.strokeStyle = DCOL[i]; g.lineWidth = 5; g.beginPath(); g.arc((i + 0.5) * lw, jy, 50, 0, 7); g.stroke(); g.globalAlpha = 0.45; g.fillStyle = DCOL[i]; g.font = '900 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(DARR[i], (i + 0.5) * lw, jy + 3); g.globalAlpha = 1; }
    for (const n of d.notes) { const y = jy - (n.t - d.t) * 330; if (n.st || y < -60 || y > H + 60) continue; const x = (n.k + 0.5) * lw; g.save(); g.translate(x, y); const im = noteFace(n.k); g.beginPath(); g.arc(0, 0, 46, 0, 7); g.fillStyle = DCOL[n.k]; g.fill(); g.save(); g.beginPath(); g.arc(0, 0, 39, 0, 7); g.clip(); if (im) g.drawImage(im, -39, -39, 78, 78); g.restore(); g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#14101f'; g.fillStyle = '#fff'; g.font = '900 46px sans-serif'; g.strokeText(DARR[n.k], 0, 4); g.fillText(DARR[n.k], 0, 4); g.restore(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; if (d.tt > 0) { g.font = '400 84px "Black Han Sans",sans-serif'; g.lineWidth = 16; g.strokeStyle = '#14101f'; g.strokeText(d.txt, W / 2, H * 0.42); g.fillStyle = d.tc; g.fillText(d.txt, W / 2, H * 0.42); } if (d.combo > 2) { g.font = '400 46px "Black Han Sans",sans-serif'; g.lineWidth = 11; g.strokeStyle = '#14101f'; g.strokeText(d.combo + '콤보', W / 2, H * 0.55); g.fillStyle = '#fff'; g.fillText(d.combo + '콤보', W / 2, H * 0.55); }
    if (d.t > d.end) danceEnd();
  }
  const noteFace = k => { const t = World3D.faceTex(['cry', 'soul', 'smile', 'halla'][k], 128, true); return t && t.image; };
  function danceEnd(quit) {
    const d = dance; if (!d) return; dance = null; S.pose = null; d.st.beat.hot = false; $('#dance').classList.add('hidden'); rideBar(false); p.x = d.st.x; p.z = d.st.z + 4.4; p.y = gAt(p.x, p.z); p.ang = Math.PI; p.dir = { x: 0, z: -1 }; CAM.init = false; CAM.yaw = 0; if (quit) return;
    const r = d.score / (DN * 100), n = r > 0.85 ? ['근본 댄서', '#ffd43b', 20000] : r > 0.6 ? ['오옹 쏘울이야', '#8ce99a', 9000] : r > 0.3 ? ['뭉탱이 댄스', '#74c0fc', 3000] : ['나락 댄스', '#ff6b6b', 500];
    UI.cutin(r > 0.6 ? 'soul' : 'cry', n[0], `${d.score}점 · 최고 ${d.best}콤보`, n[1], 2300); addGold(n[2], '땐스 타임'); S.viewers += Math.round(r * 5000); UI.burst(r > 0.6 ? ['춤신춤왕 ㄷㄷ', '근본', '앵콜', 'ㅊㅊㅊ'] : ['나락 ㅋㅋㅋ', '몸치 ㅋㅋ', '뿌웅'], 6); stamp('stage');
  }
  function danceCam(dt) { const d = dance, a = Math.sin(d.t * 0.35) * 0.4, k = 1 - Math.exp(-dt * 5); _cp.set(d.st.x + Math.sin(a) * 6 + 0.2, d.st.y + 1.9 + Math.sin(d.t * 0.5) * 0.3, d.st.z + Math.cos(a) * 6); _cl.set(d.st.x + (isTouch() || SW < SH ? 0 : 1.4), d.st.y + 1.5, d.st.z - 1); if (!d.cam) { d.cam = 1; CAM.pos.copy(_cp); CAM.look.copy(_cl); } CAM.pos.lerp(_cp, k); CAM.look.lerp(_cl, k); camera.position.copy(CAM.pos); camera.lookAt(CAM.look); }

  // 하늘의 뭉탱이가 한 조각 맞춰지는 장면
  function pieceCine(end) {
    const n = S.pieces, K0 = Park3D.sky, x = K0.x, y = K0.y, z = K0.z;
    playCine([{ d: 3.6, sub: ['', n >= 5 ? '하늘의 뭉탱이가 다시 하나가 됐다!' : `하늘의 뭉탱이가 한 조각 맞춰졌다 (${n}/5)`, '#ffe066'], on: () => { S.skyN = Math.min(5, n); UI.sfx('fly'); setTimeout(() => { UI.sfx('piece'); }, 1700); if (n >= 5) UI.burst(['ㅁㅌㅇ', '헉', '완전체 ㄷㄷ', '뭉탱이다 ㄷㄷ'], 8, 1800); },
      cam: (k, P, L) => { const s = (n - 0.5) / 5 * Math.PI * 2 + RT * 0.06, a = s + 0.5 - k * 0.35, d = lerp(34, 27, ez(k)); P.set(x + Math.sin(a) * d, y - 9 + k * 5, z + Math.cos(a) * d); L.set(x, y - 1, z); } }], end);
  }
  // 구경거리: 가까이 가서 읽기만 해도 되는 밈 (처음 보면 도감에 기록)
  const looks = () => (World3D.talkSpots || []).filter(t => t.lines);
  async function lookAt(t) {
    await UI.dialog(t.lines.map(text => ({ key: t.key || null, name: t.name, text })));
    S.looked = S.looked || {}; if (S.looked[t.name]) return; S.looked[t.name] = 1; const n = Object.keys(S.looked).length, N = new Set(looks().map(q => q.name)).size;
    gainExp(12 + p.lv * 2); if (t.gift) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35); Actors.burst(p.x, p.y + 1.2, p.z, '#b197fc', 16, 4, 0.16); } UI.sfx('coin'); UI.toast(`밈 구경 ${n}/${N} · ${t.name}${t.gift ? ' · HP +35%' : ''}`);
    if (n % 10 === 0) addGold(5000, `밈 구경 ${n}개`); if (n === N) { UI.cutin('smile', '밈 구경 끝!', '뭉탱이월드에 있는 밈을 전부 봤다', '#7048e8', 2200); addGold(100000, '전부 구경함'); } save();
  }
  // ---------- 뭉탱이월드로 뒤집힘: 하늘이 바뀌고 뭉탱이가 우글우글 ----------
  const flip = { k: 0, n: 0, calm: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) };
  const flipHead = new Image(); flipHead.src = 'tex/mt_head.webp';
  function flipWorld(T) {
    if (!S || S.boss) return; const on = S.flipT > 0; S.flipT = Math.max(S.flipT || 0, T); if (on) return; flip.n = 0; const el = $('#flipw'), c = el.firstElementChild, g = c.getContext('2d'); g.clearRect(0, 0, 640, 640); if (flipHead.complete && flipHead.naturalWidth) g.drawImage(flipHead, 20, 20, 600, 600); else ZZAL.drawHead(g, 'mungtaengi', 320, 320, 250); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1950);
    UI.burst(['뭉탱이가 우글우글!', '하늘 색 뭐야 ㄷㄷ', '웰컴 투 더 뭉탱이월드', '뭉탱이 줍자 ㅋㅋㅋ', '여기는 뭉탱이월드'], 6, 2200);
  }
  function flipTick(dt) {
    const on = S.flipT > 0; if (on) { S.flipT -= dt; if (S.flipT <= 0 && flip.n) UI.toast(`뭉탱이월드에서 돌아왔다 · 뭉탱이 ${flip.n}개 주움`); } flip.k += ((on ? 1 : 0) - flip.k) * Math.min(1, dt * (on ? 2.6 : 1.8)); if (flip.k < 0.003) flip.k = 0;
    const F = GFX.FX; F.flip = flip.k; F.beat = flip.calm ? 0.5 : Math.pow(0.5 + 0.5 * Math.cos(RT * 128 / 60 * Math.PI * 2), 2); const M = Park3D.mob; M.py = p.y; if (!M.got) M.got = m => { flip.n++; addGold(500, '뭉탱이'); UI.sfx('coin'); Actors.burst(m.x, m.y, m.z, '#ffe066', 12, 5, 0.16); if (flip.n % 5 === 0) UI.burst(['뭉탱이 줍는 중 ㅋㅋ', '우글우글', '지 혼자 다 줍네'], 2); }; Park3D.mobTick(dt, p.x, p.z, on);
  }
  // ---------- 점프킹 탑 ----------
  const climbH = () => CL && CL.ready && CL.zone(p.x, p.z, 7.6) ? p.y - CL.C.y : 0;
  const JK_FALL = ['나락 ㅋㅋㅋㅋ', '점프킹 근본 낙법', '웰컴 투 더 뭉탱이월드', '아이고난', 'ㅋㅋㅋㅋㅋㅋㅋ', '다시 올라가자', '이거 보러 왔다'];
  function climbTick(g, dt) {
    p.y0 = gAt(p.x, p.z); if (!CL || !CL.ready) return; const near = CL.zone(p.x, p.z, 9.5), c = S.clb || (S.clb = { n: 0, max: 0, cv: 0, say: 0 }); if (!near) { if (c.max > 2 && p.grounded) climbFall(c); c.n = c.max = 0; c.cv = 0; return; }
    if (!S.hints.climb) hint('climb'); if (!p.grounded || Math.abs(p.y - g) > 0.05) return; const n = g > p.y0 + 0.5 ? CL.step(p.x, p.z, p.y) : 0; if (n === c.n) return;
    if (n < c.n - 1 || (n === 0 && c.n > 1)) climbFall(c, n); else if (n > c.n && n > c.max) {
      c.max = n; S.jk = S.jk || {}; if (n > (S.jk.best || 0)) S.jk.best = n; const N = CL.plats.length; UI.sfx('beatOk');
      if (n >= N) climbTop(); else { pf(`점프킹 ${Math.round(p.y - CL.C.y)}m`, '#ffd43b', 18, 1.1); if (n === 3 || n === 6 || n === 9) UI.burst([['올라간다 ㄷㄷ', '집중하세요', '여기서 떨어지면...'], ['반 왔다 ㄷㄷ', '변화구 각', '조용히 하세요'], ['거의 다 왔다', '떨어지면 나락 ㅋㅋ', '설마 또 있겠어?']][n / 3 - 1], 3);
        if ((n === 5 || n === 9) && !(c.cv & (1 << n)) && !busy()) { c.cv |= 1 << n; setTimeout(() => { if (S.mode === 'play' && climbH() > 3) throwCurve(pick(DATA.nicks), true); }, 500); } }
    }
    c.n = n;
  }
  function climbFall(c, n = 0) { const h = c.n; c.max = n; if (h < 3) return; UI.sfx('fall'); S.shake = Math.max(S.shake, 9); S.jk = S.jk || {}; S.jk.fall = (S.jk.fall || 0) + 1; UI.burst(JK_FALL, 5, 1500); UI.kane(pick(['아이고난!!!', '이게 뭐야 이게 인마', '아이고난... 다시 올라가면 되지!']), 400); if (S.jk.fall % 11 === 0) { UI.cutin('mungtaengi', `${S.jk.fall}번째 나락`, '웰컴 투 더 뭉탱이월드', '#ff6b6b', 1900); addGold(11000, '나락 기념'); } }
  function climbTop() {
    S.jk = S.jk || {}; const first = !S.jk.top; S.jk.top = (S.jk.top || 0) + 1; UI.sfx('fly'); UI.cutin('title', '점프킹!', first ? '변화구를 버티고 끝까지 올라왔다' : `${S.jk.top}번째 정상`, '#ffd43b', 2400); UI.burst(['점프킹 ㄷㄷㄷ', '드디어 깼다', '추석에 못 깬 거 지금 깸', '근본', '봤냐맨이야', 'ㅊㅊㅊ'], 8, 2600); Actors.burst(p.x, p.y + 1.5, p.z, '#ffd43b', 50, 8, 0.2); S.viewers += 5000;
    if (first) { p.maxHp += 40; p.hp = p.maxHp; addGold(110000, '점프킹 완등'); setTimeout(() => { if (S.mode === 'play') UI.reward('title', '점프킹', '추석에 못 깬 탑을 깼다 · 최대 HP +40'); }, 2700); } else addGold(11000, '점프킹 완등'); save();
  }
  function drawClimb() {
    const h = climbH(), near = CL && CL.ready && CL.zone(p.x, p.z); if (!near || busy()) return;
    if (h > 1.5 || p.charge > 0) { const n = S.clb ? S.clb.n : 0, N = CL.plats.length; og.textAlign = 'center'; label(SW / 2, SH * 0.2, `점프킹 ${Math.max(0, Math.round(h))}m · ${n}/${N}`, '#ffd43b', 20); }
    if (p.charge > 0) { const q = proj(p.x, headOf(p) + 0.45, p.z); if (!q) return; const k = Math.min(1, p.charge), w = 92, x = q[0] - w / 2, y = q[1] - 10; og.globalAlpha = 1; og.fillStyle = 'rgba(16,14,20,.78)'; og.beginPath(); og.roundRect ? og.roundRect(x - 3, y - 3, w + 6, 16, 8) : og.rect(x - 3, y - 3, w + 6, 16); og.fill(); og.fillStyle = k >= 1 ? '#ff6b6b' : k > 0.6 ? '#ffd43b' : '#8ce99a'; og.beginPath(); og.roundRect ? og.roundRect(x, y, Math.max(8, w * k), 10, 5) : og.rect(x, y, w * k, 10); og.fill(); }
  }
  const PARK_TALK = {
    c44: async () => { await UI.dialog([{ key: 'mungtaengi', name: '44번 기다리는 뭉탱이들', text: '줄은 안 선다. 다들 한 뭉탱이로 있다가 44번이 오면 눈치껏 탄다.' }, { key: 'smile', name: '맨 앞 뭉탱이', text: S.won ? '버스 왔는데 아무도 안 내린대. 여기가 더 좋대.' : '얘! 44번은 하늘로 다녀. 위를 보고 기다려야 돼.' }]); UI.burst(['44번 ㅋㅋ', '뭉탱이로 타네', '줄 좀 서라'], 3); },
    ctteok: async () => {
      const c = await UI.dialog([{ name: '떡볶이 포장마차', text: '라디오에서 "떡볶이 내놔"가 무한 반복으로 흘러나온다. 떡이 한 뭉탱이로 붙어 있다.', choices: ['떡볶이 내놔 (3,000원)', '어묵 국물만 홀짝', '그냥 간다'] }]);
      if (c === 1) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.1); pf('국물 (공짜)', '#ffd8a8', 14); UI.burst(['국물도둑 ㅋㅋ', '떡볶이 내놔', '공짜 좋아하네'], 3); return; }
      if (c !== 0 || !pay(3000, '떡볶이')) return; UI.sfx('coin'); p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.55); pf('떡볶이 받았다! HP 회복', '#ff8787', 16); UI.burst(['떡볶이 내놔', '떡볶이 내놔!', '내놔 내놔', '맵찔이 ㅋㅋ'], 5);
    },
    cpyeong: async () => {
      const c = await UI.dialog([{ key: 'oldkane', name: '할아방탱이', text: '노인전 한 판 할래? 지면 천 원이야. 3판 2선... 아니, 내가 이길 때까지.', choices: ['한판마안~ (1,000원)', '훈수만 둔다', '도망간다'] }]);
      if (c === 1) { UI.burst(['훈수충 ㅋㅋ', '거기 아니야!', '차 뜬다', '훈수 금지'], 4); await UI.dialog([say('oldkane', '훈수 두지 마! 나 지금 다 보고 있었어!', '할아방탱이')]); return; }
      if (c !== 0 || !pay(1000, '노인전')) return; let w = 0; const lines = []; for (let k = 0; k < 3; k++) { const win = rnd() < 0.55; if (win) w++; lines.push({ key: win ? 'cry' : 'oldkane', name: '노인전 ' + (k + 1) + '판', text: win ? pick(['장군! ...할아방탱이가 말없이 판을 노려본다.', '상대 왕이 도망갈 데가 없다. 이겼다.', '할아방탱이: "아니 이건 내가 봐준 거지."']) : pick(['형편없이 졌어요.', '또 졌어...', '차도 포도 다 떼였다. 졌다.']) }); }
      await UI.dialog(lines);
      if (w >= 2) { await UI.dialog([{ key: 'oldkane', name: '할아방탱이', text: '이건 연습이고! 엑스트라 판 하자, 엑스트라 판! 이게 진짜야!' }, { key: 'smile', name: '엑스트라 판', text: '할아방탱이가 이겼다. "봐! 마지막에 이기면 이긴 거야!" 기분이 좋아져서 용돈을 준다.' }]); addGold(4000, '할아방탱이 용돈'); UI.burst(['정신승리 ㅋㅋㅋ', '엑스트라 판 ㅋㅋ', '3:1인데요', '근본 할아방탱이'], 5); }
      else { UI.sfx('hit'); UI.burst(['형편없이 졌어요', '또 졌어 ㅋㅋ', '할아방탱이 근황'], 4); }
    },
    cmungu: async () => {
      const c = await UI.dialog([{ key: 'smile', name: '케초딩', text: '(오락기 앞에 쪼그려 앉아 남이 하는 걸 뒤에서 구경하고 있다) 형 그거 말고! 아 그거 말고!', choices: ['한 판 한다 (1,000원)', '뒤에 서서 같이 구경', '간다'] }]);
      if (c === 1) { p.mp = Math.min(p.maxMp || 60, p.mp + 20); UI.burst(['케초딩 ㅋㅋㅋ', '문방구 앞 초딩', '저 자세 뭔데'], 4); pf('구경만 해도 배부름 (MP +20)', '#74c0fc', 14); return; }
      if (c !== 0 || !pay(1000, '오락기')) return; const win = rnd() < 0.45; await UI.dialog([{ name: '꼬마 오락기', text: win ? '나는! 나는! 장풍을 했다! ...이겼다! 상품으로 동전이 쏟아진다.' : '장풍이 안 나간다. 형편없이 졌어요.' }]); if (win) { addGold(3500, '오락기'); UI.burst(['장풍을 했다!', 'ㄷㄷㄷ', '케초딩 환호'], 4); } else UI.burst(['또 졌어', '형편없이 졌어요', '케초딩: 아 그거 말고!'], 4);
    },
    jking: async () => { const b = (S.jk && S.jk.best) || 0, N = CL.plats.length; await UI.dialog([{ name: '점프킹 탑', text: '2021년 추석, 누가 이 탑을 오르다가 변화구를 열한 번 맞고 뭉탱이월드로 떨어졌다고 한다.' }, say('player', '...그거 나잖아.', '케저씨'), { name: '점프킹 탑', text: `${isTouch() ? '점프 버튼' : '스페이스'}을 꾹 눌렀다 떼면 높이 뛴다. 누르는 동안 방향을 잡을 것. 도네 조심.${b ? ` 최고 기록 ${b}/${N}.` : ''}` }]); if (!S.jk) S.jk = {}; },
    pwheel: () => parkRide('wheel', '뭉탱이 물레방아', '두레박마다 뭉탱이가 하나씩 달려 있다. 꼭대기에 올라가면 섬 모양이 보인다고 한다.'),
    pdrop: () => parkRide('drop', '나락의 탑', '"올라가면 떨어집니다"라고 써 있다. 꼭대기에서 누가 비명을 지르고 있다.'),
    pcarousel: () => parkRide('carousel', '뭉탱이 강강술래', '추석 보름달 아래서 뭉탱이들이 손잡고 뱅뱅 돈다. 하나가 머리 위에 자리를 비워 준다.'),
    pcoaster: () => parkRide('coaster', '마하 광차', '무빙맨이 연습하던 곳이라고 한다. 최고 속도 마하 9.'),
    pstage: async () => { const c = await UI.dialog([{ name: '땐스 타임 무대', text: isTouch() ? '내려오는 뭉탱이가 동그라미에 닿을 때 아래 화살표를 누르면 된다.' : '내려오는 뭉탱이가 동그라미에 닿을 때 방향키(WASD)를 누르면 된다.', choices: ['땐스 타임!', '구경만 한다'] }]); if (c === 0) danceGame(); },
    pcastle: async () => { see('title'); await UI.dialog([{ key: 'title', name: '뭉탱이 캐슬', text: '여기는 뭉탱이월드~' }, { key: 'title', name: '뭉탱이 캐슬', text: S.pieces >= 5 || S.won ? '하늘 봐라! 뭉탱이가 다시 하나가 됐다!' : `하늘에 떠 있는 뭉탱이 보이지? 조각 다섯 개가 다 모이면 원래대로 돌아온다. 지금은 ${S.pieces}개.` }, { key: 'title', name: '뭉탱이 캐슬', text: '추억소환~ 다들 어서 와!' }]); UI.burst(['여기는 뭉탱이월드', '추억소환 ㄷㄷ', '성이 말을 해 ㅋㅋ'], 4); },
    pticket: async () => { const n = Object.keys(PARK).filter(k => (S.stamps || {})[k]).length; await UI.dialog([{ key: 'hantang', name: '문지기 한탕이', text: n >= 6 ? '이제 여기 주민이네? 헉... 근본이다!' : '웰컴 투 더 뭉탱이월드! 들어오는 건 공짜야. 헉!' }].concat(n >= 6 ? [] : [{ key: 'hantang', name: '문지기 한탕이', text: `물레방아, 나락의 탑, 강강술래, 마하 광차, 땐스 타임, 초상화. 여섯 군데 도장을 다 받으면 뭉탱이월드 주민증을 준다! 지금 ${n}개야.` }])); S.parkTalk = 1; },
    ptteok: async () => { const c = await UI.dialog([{ name: '떡볶이 포차', text: '매콤한 냄새가 난다. 1인분 4,500원.', choices: ['떡볶이 시킨다 (4,500원)', '안 먹는다'] }]); if (c !== 0) return; await UI.dialog([say('player', '떡볶이는 왜 이렇게 안 와 또!', '케저씨'), { name: '떡볶이 포차', text: '손님, 결제가 아직 안 됐네요?' }, say('player', '...결제가 아직 안 됐네?', '케저씨')]); if (!pay(4500, '떡볶이')) return; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.6); pf('떡볶이 냠 (HP +60%)', '#ff8787', 16); UI.burst(['결제 안 했네 ㅋㅋㅋ', '떡볶이 근본', 'ㅋㅋㅋㅋ'], 4); UI.sfx('coin'); },
    pballoon: async () => { const c = await UI.dialog([{ name: '뭉탱이가 열리는 나무', text: '가지마다 뭉탱이가 주렁주렁 열렸다. 하나 따는 데 1,000원.', choices: ['하나 딴다 (1,000원)', '그냥 본다'] }]); if (c !== 0 || !pay(1000, '뭉탱이 열매')) return; UI.kane('어, 어, 이거 왜 떠? 뿌웅?!', 200); setTimeout(() => { if (S.mode === 'play' && !busy()) puungUp(20); }, 500); UI.burst(['뭉탱이로 열렸네 ㅋㅋㅋ', '떠오른다 ㄷㄷ', '뿌웅'], 3); },
    pcurve: async () => { await UI.dialog([{ name: '변화구 전광판', text: `지금까지 맞은 변화구 ${S.stats.curve || 0}번, 막은 변화구 ${S.stats.curveOk || 0}번.` }, { name: '변화구 전광판', text: '역대 기록은 점프킹 방송의 11연속. 착하게 시작하는 도네를 조심하자.' }]); },
    pphoto: async () => { const c = await UI.dialog([{ name: '뭉탱이 초상화', text: '얼굴 자리만 뚫려 있는 그림이다. 얼굴을 넣으면 완성!', choices: ['얼굴을 넣는다', '그냥 간다'] }]); if (c === 0) photo(); },
    puung: n => talkPad(n),
  };
  async function parkRide(id, name, text) { const c = await UI.dialog([{ name, text, choices: ['탄다', '안 탄다'] }]); if (c === 0) startRide(id); }
  async function photo() {
    const q = Park3D.rides.photo; p.x = q.x; p.z = q.z; p.y = gAt(p.x, p.z) - 0.02; p.ang = q.ang; p.dir = { x: Math.sin(q.ang), z: Math.cos(q.ang) }; const sx = Math.sin(q.ang), sz = Math.cos(q.ang);
    playCine([{ d: 1.8, sub: ['사진사', '자, 찍습니다~ 하나, 둘, 뭉탱!'], cam: (k, P, L) => { const d = lerp(4.6, 3.6, ez(k)); P.set(q.x + sx * d, p.y + 1.75, q.z + sz * d); L.set(q.x, p.y + 1.6, q.z); } },
      { d: 1.7, on: () => { UI.sfx('beatOk'); $('#fade').classList.add('flash'); setTimeout(() => $('#fade').classList.remove('flash'), 220); UI.burst(['ㅋㅋㅋㅋㅋ', '사진 근본', '이건 도감 간다', '박제 ㄷㄷ'], 5, 900); }, cam: (k, P, L) => { P.set(q.x + sx * 3.6, p.y + 1.75, q.z + sz * 3.6); L.set(q.x, p.y + 1.6, q.z); } }],
      () => { p.x = q.x + sx * 2.2; p.z = q.z + sz * 2.2; p.y = gAt(p.x, p.z); CAM.init = false; stamp('photo'); });
  }

  // ---------- 한탕이의 오해 ----------
  async function hantangQuest() {
    if (S.hq === 0) {
      await UI.dialog([say('hantang', '코인으로 한탕 했다는 소문... 그거 오해야! 헉...', '한탕이'), say('hantang', '계약서만 깐다면 이 오해를 전부 풀 수 있어!', '한탕이'),
        say('hantangdoll', '한탕아, 난 널 믿어. 할 수 있다고.', '두탕이'), say('hantang', '근데 그 계약서를 은평구의 용이 깔고 앉아서 안 내놔... 네가 좀 찾아와 줄래?', '한탕이')]);
      S.hq = 1; UI.toast('부탁을 받았다: 한탕이의 오해', 2400); UI.sfx('quest'); save(); return true;
    }
    if (S.hq === 2) {
      await UI.dialog([say('player', '이거 맞지? 용이 방석으로 쓰고 있더라.', '케저씨'), say('hantang', '헉! 헉헉! 이거야!!', '한탕이')]);
      see('contract'); UI.cutin('contract', '계약서 깠다구!!', '코인 같은 거 없었다니까!', '#ff8a00', 2300); UI.sfx('boom'); S.shake = 12; UI.burst('hantang', 14, 1800); await sleep(2100);
      S.hq = 3;
      if (!S.hasPet) {
        await UI.dialog([say('hantang', '여기 봐, 계약서에 한탕이라고 안 써 있잖아! 이제 떳떳하게 살 수 있어.', '한탕이'), say('hantangdoll', '내가 뭐랬어. 할 수 있다고 했지?', '두탕이'), say('hantang', '고마우니까 55,900원짜리 한탕이 인형 그냥 줄게. 원래 2분 만에 다 팔린 거야!', '한탕이')]);
        S.hasPet = true; makePet(); UI.reward('hantangdoll', '한탕이 인형', '따라다니면서 돈을 주워 준다 · 헉');
      } else {
        await UI.dialog([say('hantang', '인형은 벌써 있네? 그럼 인형값 55,900원 돌려줄게!', '한탕이')]); addGold(55900, '한탕이');
      }
      UI.burst(['계약서 깠다구 ㅋㅋㅋ', '오해 풀렸다', '한탕이 근본', 'ㅊㅊㅊ'], 6); save(); return true;
    }
    return false;
  }

  // ---------- 줍는 것 ----------
  function addPick(kind, x, y, z, v, vx = 0, vy = 0, vz = 0) {
    const obj = kind === 'gold' ? Actors.coin() : kind === 'piece' ? Actors.piece() : Actors.chicken();
    const k = { kind, x, y, z, v, vx, vy, vz, t: 0, obj };
    obj.position.set(x, y, z);
    S.picks.push(k);
    return k;
  }
  function spray(x, y, z, total, n) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 7, s = 2.5 + rnd() * 4;
      addPick('gold', x, y, z, Math.round(total / n / 10) * 10, Math.cos(a) * s, 5 + rnd() * 4, Math.sin(a) * s);
    }
  }

  // ---------- 플레이어 행동 ----------
  function autoAim(dir, maxD = 6) {
    let best = null, bs = 1e9;
    for (const m of S.mons) {
      const dx = m.x - p.x, dz = m.z - p.z, d0 = Math.hypot(dx, dz) || 0.01, d = d0 - m.rad;
      if (d > maxD) continue;
      const c = (dx * dir.x + dz * dir.z) / d0;
      if (c < 0.25 && d > 1.2) continue;
      const sc = d - c * 2.5;
      if (sc < bs) { bs = sc; best = m; }
    }
    if (!best) return dir;
    const dx = best.x - p.x, dz = best.z - p.z, d = Math.hypot(dx, dz) || 1;
    return { x: dx / d, z: dz / d };
  }
  function attack(aimDir) {
    if (!S || S.mode !== 'play') return;
    if (p.atkCd > 0 || p.dashT > 0) return;
    // 공중이면 내려찍기
    if (!p.grounded && p.y - footAt() > 0.6) {
      if (!p.slam) { p.slam = true; p.vy = -22; p.swing = 0; p.atkCd = 0.35; UI.sfx('dash'); }
      return;
    }
    p.kind = p.stepT > 0 ? (p.kind + 1) % 3 : 0; p.stepT = 0.75;
    const fin = p.kind === 2; p.atkCd = fin ? 0.44 : 0.27; p.swing = 0; p.swDur = fin ? 0.32 : 0.23;
    let dir = aimDir || p.dir;
    if (!aimDir && (keys.w || keys.a || keys.s || keys.d || keys.arrowup || keys.arrowdown || keys.arrowleft || keys.arrowright || joy.x || joy.y)) dir = p.dir;
    dir = autoAim(dir);
    p.dir = { x: dir.x, z: dir.z };
    p.ang = Math.atan2(dir.x, dir.z); More.onSwing(dir);
    const range = (fin ? 3.7 : 3.0) * (p.bigT > 0 ? 1.4 : 1) * (p.smallT > 0 ? 0.85 : 1);
    let any = false;
    for (const m of S.mons.slice()) {
      const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz);
      if (d > range + m.rad) continue;
      if (Math.abs(m.y - p.y) > 2.2 + (m.boss ? m.scale * 1.5 : 0)) continue;
      if (d > m.rad + 0.5 && (dx * dir.x + dz * dir.z) / d < Math.cos(1.2)) continue;
      damageMon(m, (p.atk + atkBonus() + ringAtk()) * (fin ? 1.6 : 1), dx / (d || 1) * (fin ? 2.4 : 1), dz / (d || 1) * (fin ? 2.4 : 1));
      any = true;
    }
    if (fin) { S.shake = Math.max(S.shake, any ? 7 : 3); Actors.shock(p.x + dir.x * 1.6, p.y, p.z + dir.z * 1.6, range * 0.7, 0.28, '#ffffff'); }
    if (!p.moving) moveEnt(p, dir.x * (fin ? 0.7 : 0.35), dir.z * (fin ? 0.7 : 0.35));
    const sorry = S.npcs.find(n => n.id === 'sorry');
    if (sorry && Math.hypot(sorry.x - p.x, sorry.z - p.z) < range + 0.5) hitSorry(sorry);
    Actors.swing(p.x, p.y + 1.05 * p.scale, p.z, Math.atan2(dir.z, dir.x), range, p.kind); UI.sfx(fin ? 'swing2' : 'swing');
    if (any) S.hitstop = Math.max(S.hitstop, fin ? 0.09 : 0.05);
    else if (S.whiffCd <= 0 && S.mons.some(m => Math.hypot(m.x - p.x, m.z - p.z) < range + m.rad + 2.5)) {
      // 바로 옆에 적이 있는데 헛스윙
      S.whiffCd = 14;
      pf('얼마나 쓸쓸해요', '#adb5bd', 14, 1);
    }
    UI.sfx(any ? 'hit' : 'dash');
  }
  function damageMon(m, base, kx, kz, noCrit) {
    let dmg = base * (p.bigT > 0 ? 2 : 1) * (p.dakT > 0 ? 1.3 : 1) * (0.85 + rnd() * 0.3);
    const crit = !noCrit && rnd() < (p.kofT > 0 ? 0.27 : 0.15);
    const hy = headOf(m);
    if (crit) {
      dmg *= 2;
      p.critT = 0.8;
      floater(m.x, hy + 0.6, m.z, rnd() < 0.3 ? '왕 진시구다~' : '오옹 나이스', '#ffe066', 17, 0.9);
      if (rnd() < 0.35) UI.burst('crit', 1);
      UI.sfx('crit');
    }
    m.hp -= dmg;
    m.hitT = 0.14;
    m.aggro = true;
    floater(m.x + (rnd() - 0.5) * 0.8, hy, m.z + (rnd() - 0.5) * 0.8, Math.round(dmg) + '', crit ? '#ffd43b' : '#fff', crit ? 20 : 15, 0.7);
    if (!m.boss && kx != null) { moveEnt(m, kx * 0.7, kz * 0.7); m.hvy = Math.max(m.hvy, 3.2); }
    Actors.burst(m.x - (kx || 0) * m.rad * 0.6, m.y + 0.9 * m.scale, m.z - (kz || 0) * m.rad * 0.6, crit ? '#ffe066' : '#ffffff', crit ? 10 : 5, 5, 0.14);
    if (!noCrit) {
      p.combo++; p.comboT = 1.6;
      if (p.combo % 8 === 0) { pf('봤냐맨이야', '#74c0fc', 18); UI.burst('combo', 2); }
      else if (p.combo === 3 || (p.kofT > 0 && p.combo > 1 && p.combo < 8)) {
        // 킹오브 기술명 (케인식 발음)
        floater(m.x, hy + 1.0, m.z, KOF[(p.combo + (S.stats.kills % 3)) % KOF.length], '#ff922b', 16, 0.9);
      }
      if (p.combo === 4 && S.ruleCd <= 0) { S.ruleCd = 50; UI.burst(['동인천 룰 위반 ㅋㅋ', '콤보 3번까지라며', '동인천 룰 지켜'], 1); }
      if (p.combo === 5 && p.jukT <= 0 && rnd() < 0.5) { pf('죽었어!', '#ff8787', 18, 0.9); p.jukT = 4; }
    }
    if (m.boss && rnd() < 0.12) floater(m.x, hy + 1.2, m.z, pick(DATA.hitLines), '#ffa8a8', 15);
    if (m.boss && !m.phenom && m.hp > 0 && m.hp < m.maxHp * 0.3) {
      m.phenom = true;
      UI.kane('이렇게 되면 무슨 현상 발생?', 500);
      UI.burst(['무슨 현상 발생?', '현상 발생 ㄷㄷ', '역전각', '나의 케저씨를 알까?'], 3);
    }
    if (m.hp <= 0) kill(m);
  }
  const KOF = ['진시구다', '송냥탄', '쇼당', '투랴 투랴 아~ 소랴', '홀라홀라', '아스메기리', '옷싸', '낑기마시', '야끼방구', '띠비야!', '호볼랄라지나', '모닝카와루', '가까라이모노'];
  function kill(m) {
    const i = S.mons.indexOf(m);
    if (i < 0) return;
    S.mons.splice(i, 1);
    S.stats.kills++;
    see(m.face);
    gainExp(m.exp);
    const total = m.gold[0] + rnd() * (m.gold[1] - m.gold[0]) + (m.stolen || 0) * 1.5;
    spray(m.x, m.y + 1, m.z, total, m.boss ? 12 : 1 + Math.floor(rnd() * 3));
    if (!m.boss && rnd() < 0.04) addPick('chicken', m.x, m.y + 1, m.z, 1, 0, 5, 0);
    Actors.burst(m.x, m.y + 0.8 * m.scale, m.z, '#ffd8a8', 14, 6, 0.2);
    floater(m.x, headOf(m), m.z, m.stolen ? '돈 돌려줘!' : pick(DATA.deathLines), '#dee2e6', 14);
    m.actor.root.rotation.order = 'YXZ';
    S.dying.push({ a: m.actor, t: 0, boss: !!m.boss });
    missionKill(m);
    if (m.boss) bossDown(m);
  }
  function gainExp(n) {
    p.exp += n;
    const need = lv => Math.round(25 * Math.pow(lv, 1.45));
    while (p.exp >= need(p.lv)) {
      p.exp -= need(p.lv);
      p.lv++;
      p.maxHp += 12; p.maxMp += 5; p.atk += 2.5;
      p.hp = p.maxHp; p.mp = p.maxMp;
      UI.sfx('level');
      pf(`LEVEL ${p.lv}! 오옹 나이스`, '#8ce99a', 19, 1.6);
      Actors.flash(p.x, p.y + 1, p.z, '#8ce99a', 5, 0.6);
      Actors.ring(p.x, p.y, p.z, 3, '#8ce99a', 0.6);
      p.critT = 1.2;
      UI.burst('level', 4);
    }
  }
  function dash() {
    if (!S || S.mode !== 'play' || p.dashCd > 0) return;
    const d = p.moving ? p.dir : { x: p.dir.x, z: p.dir.z };
    p.dashT = S.perks.chunjat ? 0.24 : 0.17; p.dashMax = p.dashCd = S.perks.chunjat ? 0.42 : 0.75; if (S.perks.chunjat && rnd() < 0.3) pf('춘잣!', '#8ce99a', 14, 0.6); p.dashDir = { x: d.x, z: d.z };
    UI.sfx('dash');
    Actors.burst(p.x, p.y + 0.3, p.z, '#ffffff', 8, 3, 0.16, { grav: 0, life: 0.35 });
  }
  // 점프킹 탑 근처에서는 꾹 눌렀다 떼서 뛴다
  function jumpKey(down) {
    if (!S) return; if (down) { if (S.mode === 'play' && p.grounded && CL && CL.zone(p.x, p.z)) { p.charge = 0.001; p.moving = false; } else jump(); return; }
    if (p.charge > 0) { const k = Math.min(1, p.charge); p.charge = 0; if (S.mode === 'play' && p.grounded && !busy()) jump(lerp(8.6, 16.6, k)); }
  }
  function jump(v = 8.6) {
    if (!S || S.mode !== 'play' || !p.grounded) return;
    p.vy = v; p.grounded = false;
    UI.sfx('jump');
    Actors.burst(p.x, p.y + 0.1, p.z, '#ffffff', 6, 2.5, 0.13, { flat: true, grav: 0, life: 0.35 });
  }
  function slamLand() {
    p.slam = false;
    const R = 3.4 * p.scale;
    S.shake = Math.max(S.shake, 7);
    UI.sfx('slam');
    Actors.shock(p.x, p.y, p.z, R, 0.35, '#ffffff');
    Actors.burst(p.x, p.y + 0.2, p.z, '#e9dcc0', 18, 7, 0.2, { up: 0.5 });
    let any = false;
    for (const m of S.mons.slice()) {
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d < R + m.rad && Math.abs(m.y - p.y) < 2.5) {
        damageMon(m, (p.atk + atkBonus() + ringAtk()) * 1.5, (m.x - p.x) / (d || 1), (m.z - p.z) / (d || 1));
        if (!m.boss) m.hvy = 6;
        any = true;
      }
    }
    if (any) { S.hitstop = Math.max(S.hitstop, 0.07); if (rnd() < 0.35) pf(pick(['아스메기리!', '옷싸!', '은평구 대지진!']), '#ff922b', 17, 0.9); }
  }
  function hurtPlayer(dmg, src) {
    if (p.inv > 0 || p.dashT > 0 || S.mode !== 'play' || climbH() > 2.2 || (More.mode && !More.mode.hurt)) return false;
    if (More.guard(dmg, src)) return false;
    dmg = Math.round(dmg);
    p.hp -= dmg; p.inv = 0.7; p.hurtT = 0.7; p.quiet = 0;
    S.shake = Math.max(S.shake, 6);
    UI.sfx('hurt');
    pf('-' + dmg, '#ff6b6b', 17, 0.8);
    Actors.burst(p.x, p.y + 1.1, p.z, '#ff6b6b', 6, 4, 0.13);
    if (rnd() < 0.18) UI.burst('hurt', 1);
    if (p.jukT > 0) { p.jukT = 0; UI.burst(['죽었어(내가) ㅋㅋ', '죽었어(내가)', '누가 죽은 거임'], 2, 900); }
    if (src && src.x != null) { const dx = p.x - src.x, dz = p.z - src.z, d = Math.hypot(dx, dz) || 1; knockPlayer(dx / d * 0.85, dz / d * 0.85); }
    if (p.hp <= 0) { p.hp = 0; die(); return true; }
    if (p.hp < p.maxHp * 0.25 && !p.lowWarned) { p.lowWarned = true; UI.burst('lowhp', 3); if (S.items.chicken > 0) UI.toast('체력이 낮아! 치킨(4) 먹어!'); }
    return true;
  }
  function knockPlayer(dx, dz) { moveEnt(p, dx, dz); }
  function die() {
    S.mode = 'dead';
    S.stats.deaths++;
    const lost = p.gold > 0 ? Math.floor(p.gold * 0.1) : 0;
    p.gold -= lost;
    UI.burst('death', 8, 1500);
    UI.kane(S.boss ? '그래, 너 잘났어!' : '자~ 사망하는 현상이 발생했어요~', 1100);
    S.deathAt = (S.deathAt || []).filter(t => S.time - t < 300).concat(S.time);
    if (S.boss) {
      const b = S.boss;
      if (b.hp < b.maxHp * 0.2) setTimeout(() => UI.burst(['아쉬우시다 으미엠', '아쉬우시다 으미엠', '거의 다 잡았는데', '아쉽다 ㅠ'], 4, 1500), 900);
      if (b.phenom) setTimeout(() => UI.chat(UI.randNick(), '무슨 현상 발생 ㅋㅋ'), 1600);
      resolvePred(false);
      dropMons(m => m === b || m.minion);
      endBossUI();
      giveThanks();
    }
    S.reversed = false;
    dropShots(); dropTeles(); dropHazards();
    S.timers.length = 0;
    setTitle('[케인] 아...');
    see('sorry');
    UI.modal((box) => {
      box.innerHTML = '';
      box.appendChild(ZZAL.imgEl('sorry', 'end-img'));
      const t = document.createElement('div'); t.className = 'end-text';
      t.innerHTML = '<h2>죄송합니다...</h2><p class="sub"></p><p class="lost"></p>';
      t.querySelector('.sub').textContent = pick(['불쌍맨이 된 나', '구석이 좋은 나', '인생 뭉탱 됐다', '갔어...']);
      t.querySelector('.lost').textContent = lost ? `쓰러졌다. ${won(lost)}을 잃었다.` : '쓰러졌다. (잃을 돈도 없다...)';
      box.appendChild(t);
      const b = document.createElement('button'); b.className = 'btn big'; b.textContent = '마을에서 다시 시작';
      b.onclick = () => { UI.closeModal(); };
      box.appendChild(b);
    }, { cls: 'death', onClose: respawn });
  }
  function respawn() {
    More.onDeath();
    const [x, z] = World3D.spots.spawn;
    p.x = x; p.z = z; p.y = gAt(x, z); p.vy = 0; p.grounded = true; p.slam = false;
    p.hp = p.maxHp; p.mp = p.maxMp; p.inv = 1.5; p.lowWarned = false;
    p.redT = p.bigT = p.smallT = p.omegaT = 0;
    dropMons(m => Math.hypot(m.x - x, m.z - z) < 40);
    S.mode = 'play';
    CAM.yaw = 0; CAM.init = false;
    if (S.deathAt.length >= 2 && S.muteT <= 0) {
      S.muteT = 60; S.muteBreak = 7 + rnd() * 6;
      UI.kane('지금부터 말 안 하고 플레이합니다.', 300);
      UI.burst(['숫말선언 ㄷㄷ', '진짜?', 'ㅋㅋㅋ 몇 초 감', '아무 말 안 한대'], 3, 1500);
    } else UI.kane('자 조용~ 다시 갑니다~', 300);
    setTimeout(() => { if (S.title === '[케인] 아...') setTitle(''); }, 30000);
    save();
  }
  function skill(n) {
    if (!S || S.mode !== 'play') return;
    if (n === 1) {
      if (p.mp < 30) { UI.toast('MP 부족 (쏘울 드링크: 6)'); return; }
      p.mp -= 30; p.redT = 6;
      see('red');
      UI.cutin('red', '빨개맨!', '몸이 빨개졌다 · 주변 피해 + 이동속도 증가', '#e03131', 1300);
      UI.burst('red', 3); UI.sfx('skill');
      Actors.flash(p.x, p.y + 1, p.z, '#ff3b3b', 6, 0.4);
    } else if (n === 2) {
      if (!S.skills[2]) { UI.toast('서쪽 오메가 연구소의 과거의 케인을 만나 봐'); return; }
      if (p.mp < 25) { UI.toast('MP 부족 (쏘울 드링크: 6)'); return; }
      p.mp -= 25;
      const e = pick(DATA.experiments);
      see('experiment');
      UI.cutin('experiment', '실험맨!', e.name + ' — ' + e.desc, '#7048e8', 1400);
      UI.burst('exp', 2); UI.sfx('skill');
      Actors.flash(p.x, p.y + 1, p.z, '#b197fc', 5, 0.4);
      doExperiment(e.id);
    } else if (n === 3) {
      if (!S.skills[3]) { UI.toast('뭉탱이 조각 3개를 모으면 깨어나'); return; }
      if (p.mp < 55) { UI.toast('MP 부족 (쏘울 드링크: 6)'); return; }
      if (p.omegaT > 0) return;
      p.mp -= 55; p.omegaT = 1.2;
      let dir = (mouse && aimAt(mouse.x, mouse.y)) || p.dir;
      dir = autoAim(dir, 18);
      p.beamDir = { x: dir.x, z: dir.z };
      p.dir = { x: dir.x, z: dir.z };
      see('omega');
      UI.cutin('omega', '오메가 케인!', '눈에서 레이저', '#2f9e44', 1200);
      UI.burst('omega', 3); UI.sfx('laser');
      pf('지이이잉~', '#69db7c', 18, 1.1);
      S.shake = 8;
    }
  }
  function doExperiment(id) {
    switch (id) {
      case 'big': p.bigT = 7; break;
      case 'small': p.smallT = 7; break;
      case 'heal': p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5); pf('+HP', '#8ce99a', 18); break;
      case 'gold':
        for (let i = 0; i < 12; i++) { const a = rnd() * 7, s = 2 + rnd() * 4; addPick('gold', p.x, p.y + 2, p.z, 300 + Math.floor(rnd() * 8) * 100, Math.cos(a) * s, 6 + rnd() * 4, Math.sin(a) * s); }
        break;
      case 'tp': {
        const pt = World3D.randomPoint(null, rnd, { x: p.x, z: p.z, min: 14, max: 30 });
        if (pt) {
          Actors.burst(p.x, p.y + 1, p.z, '#b197fc', 20, 6, 0.2);
          p.x = pt[0]; p.z = pt[1]; p.y = hAt(p.x, p.z) + 2; p.vy = 0; p.grounded = false;
          Actors.burst(p.x, p.y + 1, p.z, '#b197fc', 20, 6, 0.2);
          CAM.init = false;
        }
        break;
      }
      case 'boom':
        S.shake = 12; UI.sfx('boom');
        Actors.burst(p.x, p.y + 1, p.z, '#ff922b', 50, 12, 0.3);
        Actors.flash(p.x, p.y + 1, p.z, '#ffa94d', 12, 0.45);
        Actors.shock(p.x, p.y, p.z, 7, 0.4, '#ff922b');
        for (const m of S.mons.slice()) if (Math.hypot(m.x - p.x, m.z - p.z) < 6.8 + m.rad) damageMon(m, p.atk * 3, null, null, true);
        break;
      case 'ko': see('kodrip'); koPenalty(1); UI.react('kodrip', '코 실험 실패... -3000원'); break;
    }
  }
  // 밥 먹는데 지누텔라 도네
  function jinuAtMeal() { if (S.jinuEat > 0 || S.boss || rnd() > 0.5) return; S.jinuEat = 150; const S0 = S; setTimeout(() => { if (S !== S0 || S.mode !== 'play' || S.boss) return; jinuDona(false); UI.burst(DATA.chatEvent.jinuEat, 4, 2200); }, 1500); }
  function useItem(id) {
    if (!S || S.mode !== 'play' || (id === 'jar' && (busy() || climbH() > 2.2))) return;
    if (!S.items[id]) { UI.toast({ chicken: '코코닭 치킨이 없어 (케숙이네 가게)', calm: '진정제가 없어 (케숙이네 가게)', soul: '쏘울 드링크가 없어 (케숙이네 가게)', jar: '지누텔라가 없어 (장염 늪 지누텔라 생성소)' }[id]); return; }
    if (id === 'chicken') {
      if (p.hp >= p.maxHp) { UI.toast('이미 배불러'); return; }
      S.items.chicken--; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5);
      pf('코코닭 치킨! +HP', '#ffa94d', 16); UI.burst(['치킨 ㄷㄷ', '코코닭 근본', '먹방'], 2);
      see(iconKey('pool:chicken'));
      Actors.burst(p.x, p.y + 1.2, p.z, '#ffa94d', 10, 3, 0.14); jinuAtMeal();
    } else if (id === 'jar') { throwJar(); return;
    } else if (id === 'calm') {
      S.items.calm--; p.hp = Math.min(p.maxHp, p.hp + 25);
      let calmed = false;
      for (const m of S.mons) if (m.boss && Math.hypot(m.x - p.x, m.z - p.z) < 41) { m.rage = false; m.calmT = 8; calmed = true; bossSay(m, '진정...', '#a5d8ff', 24); }
      UI.burst(calmed ? ['진정제 ㅋㅋㅋ', '자 조용~', '진정됨'] : ['진정제 왜 먹음 ㅋㅋ'], 3);
      pf('진정제', '#a5d8ff', 16);
      if (calmed) UI.kane('자 조용~');
    } else if (id === 'soul') {
      S.items.soul--; p.mp = p.maxMp;
      pf('쏘울 충전!', '#b197fc', 16); UI.burst(['오옹 쏘울이야 쏘울'], 1);
      Actors.burst(p.x, p.y + 1.2, p.z, '#b197fc', 10, 3, 0.14);
    }
    UI.sfx('coin');
  }
  function makePet() {
    if (S.pet) return;
    const a = Actors.make({ key: 'hantangdoll', scale: 0.48, headScale: 1.6, top: 'suit', shirt: '#26262b', accent: '#1c1c20', tie: '#1c1c20', pants: '#222226', shoe: '#17171a' });
    S.pet = { x: p.x - 1.4, z: p.z + 0.5, y: p.y, ang: 0, moving: false, actor: a };
    a.root.position.set(S.pet.x, S.pet.y, S.pet.z);
  }

  // ---------- 도네 ----------
  function makeDonation() {
    const r = rnd();
    const inBoss = !!S.boss;
    let nick = UI.randNick(rnd() < 0.3), msg, amount, kind = 'normal', key = null;
    if (r < 0.24) { kind = 'ko'; msg = pick(DATA.donaMsgs) + ' ' + pick(['코', '코코', '왕코', '코코볼', '코 코 코']); amount = (1 + Math.floor(rnd() * 10)) * 1000; }
    else if (r < 0.46 && !inBoss && !busy()) { throwCurve(nick); return; }
    else if (r < 0.36) { kind = 'curve'; msg = pick(DATA.curveMsgs); amount = (1 + Math.floor(rnd() * 5)) * 1000; }
    else if (r < 0.57 && !S.mission && !inBoss) { kind = 'mission'; amount = 0; }
    else if (r < 0.67) { kind = 'big'; msg = pick(DATA.donaMsgs); amount = (30 + Math.floor(rnd() * 7) * 10) * 1000; }
    else { msg = pick(DATA.donaMsgs); amount = (1 + Math.floor(rnd() * 20)) * 1000; }
    if (kind === 'mission') {
      const m = makeMission();
      startMission(m, nick);
      UI.donation({ nick, amount: m.reward, msg: `미션: ${m.label} ${m.need}마리 처치 (${m.time}초)`, kane: '미션 받았습니다~', key: 'kehyeop', cls: 'mission' });
      see('kehyeop');
      return;
    }
    const text = nick + ' ' + msg;
    const ko0 = (text.match(/코/g) || []).length + (text.match(/왕코/g) || []).length;
    const ko = S.blessT > 0 ? 0 : ko0;
    if (ko0 && !ko) UI.burst(['뭉신의 가호 ㄷㄷ', '코 면제 ㅋㅋ', '뭉-멘'], 2);
    const net = amount - ko * koP();
    let kaneLine;
    const fill = s => s.replace('{nick}', nick).replace('{amt}', amount.toLocaleString('ko-KR')).replace('{ko}', ko)
      .replace('{minus}', (ko * koP()).toLocaleString('ko-KR')).replace('{net}', Math.max(0, net).toLocaleString('ko-KR')).replace('{neg}', Math.abs(net).toLocaleString('ko-KR'));
    if (inBoss) kaneLine = fill(DATA.kaneIngame);
    else if (kind === 'curve') kaneLine = pick(DATA.kaneCurve);
    else if (ko > 0 && net < 0) kaneLine = fill(pick(DATA.kaneKoNeg));
    else if (ko > 0) kaneLine = fill(pick(DATA.kaneKo));
    else if (amount === 10000) kaneLine = DATA.kaneThanksWang;
    else if (amount === 1000 && kind !== 'curve') kaneLine = pick(DATA.kaneThanksCheon);
    else if (kind === 'big' && rnd() < 0.5) kaneLine = fill(pick(DATA.kaneThanksBig));
    else kaneLine = fill(pick(DATA.kaneThanks));
    const moe = !inBoss && msg.includes('모에모에');
    if (moe) kaneLine = DATA.kaneMoe;
    key = ko > 0 ? 'kodrip' : kind === 'curve' ? 'whatisthis' : kind === 'big' ? 'smile' : (pick(ZZAL.poolUse('monster')) || 'smile');
    if (inBoss) key = 'player';
    S.stats.dona += Math.max(0, amount);
    UI.chat(nick, `${won(amount)} 후원: ${msg}`, { cls: 'dona' });
    UI.donation({ nick, amount, msg, kane: kaneLine, key, cls: kind + (net < 0 ? ' neg' : ''), ms: kind === 'curve' ? 4200 : 5600 });
    see(key);
    if (kind === 'curve' && window.speechSynthesis) setTimeout(() => { try { speechSynthesis.cancel(); } catch (_) { } }, 2600);
    UI.kane(kaneLine, 1800);
    if (moe) { UI.burst(['모에모에 뀽 ㄷㄷ', '뀽', '방송의 기준이 무너졌다', 'ㅋㅋㅋㅋㅋㅋ', '클립 땄다'], 5, 2200); p.bow = 30; p.bowT = 1.6; }
    if (inBoss) { S.pendingThanks += net; return; }
    if (ko > 0) { S.stats.koWon = (S.stats.koWon != null ? S.stats.koWon : S.stats.ko * 3000) + koP() * ko; S.stats.ko += ko; UI.sfx('ko'); UI.burst('ko', 3); }
    addGold(net, ko ? '(코 ' + ko + '개)' : '도네');
    if (kind === 'big' && net >= 30000) {
      p.bow = Math.min(90, Math.floor(net / 1000)); p.bowT = 2.6;
      pf(`각도기 ${p.bow}° 인사`, '#ffd43b', 19, 2);
      UI.burst(['각도기 ㄷㄷ', '인사 각도 봐라', '각도기 꺼내'], 3);
    }
  }

  // ---------- 업데이트 ----------
  function update(dt) {
    S.time += dt;
    // 채팅 · 시청자 (언제나)
    S.chatT -= dt;
    if (S.chatT <= 0) {
      S.chatT = 0.5 + rnd() * 1.8;
      const reg = S.region || 'wild';
      const arr = rnd() < 0.22 && DATA.chatEvent.region[reg] ? DATA.chatEvent.region[reg] : DATA.chatIdle;
      UI.chat(UI.randNick(rnd() < 0.15), pick(arr));
    }
    S.kaneT -= dt;
    if (S.kaneT <= 0) {
      S.kaneT = 40 + rnd() * 45;
      if (S.mode === 'play' && !S.boss && S.muteT <= 0) {
        const l = pick(DATA.kaneIdle);
        if (l.includes('뭉탱이들아')) { UI.kane('안녕, ****들아'); UI.sys('클린봇이 부적절한 표현을 가렸습니다. (뭉탱이)'); UI.burst(['클린봇 ㅋㅋㅋ', '뭉탱이가 욕이었냐', '****들아 ㅋㅋ'], 3); }
        else UI.kane(l);
      }
    }
    if (S.mode === 'play') {
      // 구독 알림 · 훈수
      S.subT -= dt;
      if (S.subT <= 0) {
        S.subT = 80 + rnd() * 70;
        const nk = UI.randNick();
        UI.sys(`${nk}님이 구독했습니다!`);
        UI.kane(`${nk}님 구독 감사합니다. 구독 뽕뽕.`, 900);
        UI.burst('subs', 1, 2200);
        S.viewers += 30;
      }
      S.seatT -= dt;
      if (S.seatT <= 0 && !S.boss) {
        S.seatT = 90 + rnd() * 70;
        UI.chat(UI.randNick(), pick(DATA.chatEvent.backseat));
        UI.kane(pick(DATA.kaneBackseat), 1100);
      }
    }
    S.viewT -= dt;
    if (S.viewT <= 0) { S.viewT = 2; S.viewers = Math.max(3000, Math.round(S.viewers + (rnd() - 0.48) * 600 - (S.viewers - 13000) * 0.05)); $('#viewers').textContent = S.viewers.toLocaleString('ko-KR'); }
    if (S.mode !== 'play' || blocking()) return;
    S.stats.playTime += dt;
    S.clock += dt;
    S.sorryCd -= dt;
    // 낮밤
    const ph = (S.clock % DAY) / DAY;
    const night = ph > 0.62 && ph < 0.95;
    if (night !== S.night) {
      S.night = night;
      if (night) { UI.burst('night', 4); UI.toast('달이 떴다... 달밤에 피에 미친 케인 주의'); see('bloodmoon'); }
      else UI.burst('morning', 3);
    }
    // 예약된 일
    for (const t of S.timers) { t.t -= dt; if (t.t <= 0 && !t.done) { t.done = true; t.fn(); } }
    S.timers = S.timers.filter(t => !t.done);
    if (More.mode) More.modeTick(dt); else if (ride) rideTick(dt); else if (fly) flyTick(dt); else if (dance) danceTick(dt); else updatePlayer(dt);
    if (!World3D.room) propTick(dt); More.tick(dt);
    // 지역
    const reg = World3D.regionAt(p.x, p.z);
    if (reg.id !== S.region) {
      S.region = reg.id;
      UI.banner(reg.name, reg.sub);
      if (DATA.chatEvent.region[reg.id]) UI.burst(DATA.chatEvent.region[reg.id], 2);
    }
    // 몬스터
    if (!World3D.room && !More.rush && (!busy() || (More.mode && More.mode.cls === 'driving' && !Drive.race))) spawnTick(dt);
    if (!S.hints.fight && S.mons.some(m => !m.boss && Math.hypot(m.x - p.x, m.z - p.z) < 11)) hint('fight');
    else if (!S.hints.guard && S.stats.kills >= 3) hint('guard'); else if (!S.hints.slam && S.stats.kills >= 6) hint('slam'); else if (!S.hints.skill && S.stats.kills >= 10) hint('skill');
    if (!busy() && !World3D.room && !More.rush) bossCheck();
    for (const m of S.mons.slice()) updMon(m, dt);
    // 펫
    if (S.pet) {
      const pt = S.pet;
      const tx = p.x - p.dir.x * 1.6 + p.dir.z * 0.9, tz = p.z - p.dir.z * 1.6 - p.dir.x * 0.9;
      const dx = tx - pt.x, dz = tz - pt.z, d = Math.hypot(dx, dz);
      pt.moving = d > 0.3;
      if (d > 25) { pt.x = tx; pt.z = tz; }
      else if (pt.moving) { const s = Math.min(d, Math.max(4, d * 3) * dt); pt.x += dx / d * s; pt.z += dz / d * s; pt.ang += angDiff(Math.atan2(dx, dz), pt.ang) * Math.min(1, dt * 8); }
      pt.y = hAt(pt.x, pt.z);
      S.petT -= dt;
      if (S.petT <= 0) { S.petT = 20 + rnd() * 20; floater(pt.x, headOf(pt) + 0.2, pt.z, '헉', '#8ce99a', 17); UI.burst('hantang', 3, 800); }
    }
    // 투사체
    const pTop = p.y + 1.6 * p.scale;
    for (const s of S.shots) {
      s.t += dt; s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt; if (s.vh != null) { s.vh -= 22 * dt; s.h += s.vh * dt; if (s.h <= 0.1) { s.h = 0.1; s.life = 0; splatJar(s.x, s.z); } }
      s.y = Math.max(hAt(s.x, s.z), 0) + s.h;
      if (s.from === 'mon' && Math.hypot(s.x - p.x, s.z - p.z) < s.r + p.r * p.scale && s.y + s.r > p.y + 0.08 && s.y - s.r < pTop) {
        s.life = 0;
        if (p.inv > 0 || p.dashT > 0) continue;
        hurtPlayer(s.dmg, null);
        if (s.ko) { koPenalty(1); see('kogoemul'); }
        if (s.kind === 'money') addGold(300, '돈 맞음');
      }
      if (s.life <= 0) Actors.burst(s.x, s.y, s.z, s.kind === 'fire' ? '#ff922b' : '#ffffff', 3, 2, 0.12, { life: 0.3 });
    }
    dropShots(s => s.life <= 0);
    // 예고 공격
    for (const t of S.teles) {
      t.t += dt;
      if (!t.done) t.vis.set(Math.min(1, t.t / t.max));
      if (t.t >= t.max && !t.done) {
        t.done = true;
        if (t.kind === 'circle') { Actors.remove(t.vis.g); t.onEnd && t.onEnd(); }
        else {
          t.vis.fire();
          const ex = Math.cos(t.ang), ez = Math.sin(t.ang);
          const rx = p.x - t.x, rz = p.z - t.z;
          const tt = clamp(rx * ex + rz * ez, 0, t.len);
          if (Math.hypot(rx - ex * tt, rz - ez * tt) < 1.1 + p.r * 0.5) hurtPlayer(t.dmg, null);
          t.flash = 0.3;
          S.shake = Math.max(S.shake, 6);
          UI.sfx('laser');
        }
      }
      if (t.flash != null) { t.flash -= dt; t.vis.m.opacity = 0.95 * Math.max(0, t.flash / 0.3); }
    }
    S.teles = S.teles.filter(t => {
      const keep = !t.done || (t.flash != null && t.flash > 0);
      if (!keep && t.kind === 'beam') Actors.remove(t.vis.o);
      return keep;
    });
    // 독 웅덩이
    for (const h of S.hazards) {
      h.life -= dt; h.tick -= dt;
      h.obj.material.opacity = 0.6 * clamp(h.life, 0, 1);
      if (h.tick <= 0 && Math.hypot(p.x - h.x, p.z - h.z) < h.r && pGrounded(0.3)) {
        h.tick = 0.5; const inv = p.inv; p.inv = 0; hurtPlayer(h.dps * 0.5, null); p.inv = Math.max(p.inv * 0.4, inv);
        Actors.burst(p.x, p.y + 0.2, p.z, '#8fd13c', 5, 2, 0.12);
      }
    }
    S.hazards = S.hazards.filter(h => { if (h.life > 0) return true; Actors.remove(h.obj); return false; });
    // 충격파 (점프로 피함)
    for (const w of S.waves) {
      w.t += dt;
      const R = 0.3 + (w.t / w.life) * w.maxR, d = Math.hypot(p.x - w.x, p.z - w.z);
      if (!w.hit && Math.abs(d - R) < 0.8 && pGrounded(0.5) && p.inv <= 0 && p.dashT <= 0) { w.hit = true; hurtPlayer(w.dmg, null); }
    }
    S.waves = S.waves.filter(w => w.t < w.life);
    // 줍기
    const mag = S.pet || S.perks.kogoemul ? 10.5 : 3.4;
    for (const k of S.picks) {
      k.t += dt;
      const g = hAt(k.x, k.z);
      if (k.kind !== 'piece') {
        k.vy -= 22 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
        const floor = Math.max(g, 0) + (k.kind === 'gold' ? 0.26 : 0.02);
        if (k.y < floor) { k.y = floor; k.vy = k.vy < -2.5 ? -k.vy * 0.4 : 0; k.vx *= 0.6; k.vz *= 0.6; }
      } else k.y = g;
      const dx = p.x - k.x, dz = p.z - k.z, d = Math.hypot(dx, dz);
      if (k.kind !== 'piece' && k.t > 0.45 && d < mag) {
        const s = Math.min(1, 24 * dt / Math.max(d, 0.01));
        k.x += dx * s; k.z += dz * s; k.y = lerp(k.y, p.y + 0.8, s); k.vx = k.vz = 0; k.vy = 0;
      }
      if (k.t > 0.45 && d < (k.kind === 'piece' ? 1.6 : 1.0) && Math.abs(k.y - (p.y + 0.6)) < 2.2) {
        k.got = true;
        if (k.kind === 'gold') { addGold(k.v, false); if (S.time - S.lastCoinSfx > 0.06) { UI.sfx('coin'); S.lastCoinSfx = S.time; } Actors.burst(k.x, k.y, k.z, '#ffd43b', 3, 2, 0.1, { life: 0.3 }); }
        else if (k.kind === 'piece') getPiece();
        else if (k.kind === 'chicken') { S.items.chicken++; UI.toast('코코닭 치킨을 주웠다!'); UI.sfx('coin'); }
      }
      if (k.kind === 'gold' && k.t > 40) k.got = true;
    }
    S.picks = S.picks.filter(k => { if (!k.got) return true; Actors.remove(k.obj); return false; });
    // 떠다니는 글자
    for (const f of S.texts) f.t += dt;
    S.texts = S.texts.filter(f => f.t < f.max);
    // 미션 시간
    if (S.mission) {
      S.mission.time -= dt;
      if (S.mission.time <= 0) {
        const lost = Math.round(S.mission.reward * 0.1);
        addGold(-lost, '미션 실패');
        UI.react('cry', '미션 실패... 10% 차감');
        UI.kane(`미션 실패... ${won(lost)} 차감합니다`, 300);
        UI.burst(['ㅋㅋㅋㅋ', '미션 실패 ㅋㅋ', '파산'], 3);
        S.mission = null;
      }
    }
    // 도네 · 광고
    S.donaT -= dt;
    if (S.donaT <= 0 && !dance) { S.donaT = 38 + rnd() * 40; makeDonation(); }
    S.adT -= dt;
    if (S.adT <= 0 && !S.boss && !busy()) {
      S.adT = 170 + rnd() * 120;
      see('ad');
      UI.burst('ad', 3);
      UI.ad(() => { });
    }
    S.saveT -= dt;
    if (S.saveT <= 0) { S.saveT = 20; save(); }
  }
  function updatePlayer(dt) {
    let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    if (joy.x || joy.y) { mx = joy.x; my = joy.y; }
    if (S.reversed) { mx = -mx; my = -my; }
    let ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; ml = 1; }
    // 카메라 기준
    const fx = -Math.sin(CAM.yaw), fz = -Math.cos(CAM.yaw), rx = Math.cos(CAM.yaw), rz = -Math.sin(CAM.yaw);
    const wx = rx * mx - fx * my, wz = rz * mx - fz * my;
    p.moving = ml > 0.15;
    if (p.charge > 0) { p.charge = Math.min(1, p.charge + dt / 0.8); if (!p.grounded || !CL.zone(p.x, p.z)) p.charge = 0; }
    if (p.moving) { const l = Math.hypot(wx, wz) || 1; p.dir = { x: wx / l, z: wz / l }; }
    const spd = 7.5 * (p.redT > 0 ? 1.35 : 1) * (p.smallT > 0 ? 1.5 : 1) * (p.bigT > 0 ? 0.9 : 1);
    p.speed = 0;
    if (p.dashT > 0) {
      p.dashT -= dt; moveEnt(p, p.dashDir.x * 24.5 * dt, p.dashDir.z * 24.5 * dt);
      if (rnd() < 0.7) Actors.burst(p.x, p.y + 0.15, p.z, '#ffffff', 1, 1, 0.14, { grav: 0, life: 0.3 });
    } else if (p.moving && !(p.charge > 0)) { moveEnt(p, p.dir.x * spd * ml * dt, p.dir.z * spd * ml * dt); p.speed = spd * ml; if (p.grounded && (p.stepAcc = (p.stepAcc || 0) + spd * ml * dt) > 2.1) { p.stepAcc = 0; UI.sfx(['city', 'station', 'lab', 'town'].includes(S.region) ? 'step2' : 'step'); } }
    // 몸 돌리기
    const want = Math.atan2(p.dir.x, p.dir.z);
    p.ang += angDiff(want, p.ang) * Math.min(1, dt * 14);
    // 점프 · 중력
    const g = footAt(); climbTick(g, dt);
    if (p.grounded) {
      // 단 오르내릴 땐 살짝 부드럽게
      if (p.y - g > 0.6) { p.grounded = false; p.vy = 0; } else { const dy = g - p.y; p.y = Math.abs(dy) < 0.1 ? g : p.y + dy * Math.min(1, dt * 22); }
    }
    if (!p.grounded) {
      if (p.puung) S.pose = p.slam ? null : { fall: 1 };
      p.vy -= (p.slam ? 40 : 24) * dt;
      p.y += p.vy * dt;
      if (p.y <= g && (p.vy <= 0 || g < p.y0 + 0.02)) {
        p.y = g; p.grounded = true; if (p.puung) { p.puung = 0; S.pose = null; UI.sfx('land'); S.shake = 8; Actors.burst(p.x, p.y + 0.1, p.z, '#ffffff', 10, 5, 0.18, { flat: true, grav: 0, life: 0.4 }); }
        if (p.slam) slamLand();
        else if (p.vy < -6) { UI.sfx('land'); Actors.burst(p.x, p.y + 0.1, p.z, '#ffffff', 4, 2, 0.12, { flat: true, grav: 0, life: 0.3 }); }
        p.vy = 0;
      }
    }
    if (p.swing >= 0) { p.swing += dt / (p.swDur || 0.23); if (p.swing > 1) p.swing = -1; }
    p.atkCd -= dt; p.stepT -= dt; p.dashCd -= dt; p.inv -= dt; p.hurtT -= dt; p.critT -= dt; p.bowT -= dt;
    p.redT -= dt; p.bigT -= dt; p.smallT -= dt;
    p.comboT -= dt; if (p.comboT <= 0) p.combo = 0;
    p.mp = Math.min(p.maxMp, p.mp + dt * 4);
    p.quiet += dt;
    if (S.perks.jangyeom) p.hp = Math.min(p.maxHp, p.hp + dt * 1.1);
    if (p.quiet > 5) p.hp = Math.min(p.maxHp, p.hp + dt * 1.5);
    if (p.hp > p.maxHp * 0.5) p.lowWarned = false;
    p.scale = lerp(p.scale, p.bigT > 0 ? 1.5 : p.smallT > 0 ? 0.65 : 1, Math.min(1, dt * 8));
    // 빨개맨 오라
    if (p.redT > 0) {
      p.redTick -= dt;
      if (p.redTick <= 0) { p.redTick = 0.25; for (const m of S.mons.slice()) if (Math.hypot(m.x - p.x, m.z - p.z) < 3.9 + m.rad) damageMon(m, p.atk * 0.45, null, null, true); }
    }
    // 오메가 레이저
    if (p.omegaT > 0) {
      p.omegaT -= dt; p.beamTick -= dt;
      if (p.beamTick <= 0) {
        p.beamTick = 0.08;
        const L = 19.5;
        for (const m of S.mons.slice()) {
          const rx2 = m.x - p.x, rz2 = m.z - p.z;
          const tt = clamp(rx2 * p.beamDir.x + rz2 * p.beamDir.z, 0, L);
          if (Math.hypot(rx2 - p.beamDir.x * tt, rz2 - p.beamDir.z * tt) < m.rad + 0.75) damageMon(m, p.atk * 1.1, null, null, true);
        }
      }
    }
    S.shake = Math.max(0, S.shake - dt * 30);
  }

  // ---------- 화면 동기화 (3D 모델) ----------
  function playerFace() {
    if (p.omegaT > 0) return 'omega';
    if (p.redT > 0) return 'red';
    if (p.hurtT > 0) return 'cry';
    if (p.critT > 0) return 'smile';
    return 'player';
  }
  const _redC = new THREE.Color('#ff8f8f'), _white = new THREE.Color('#ffffff');
  function syncActors(dt) {
    // 케저씨
    const root = pa.root;
    root.position.set(p.x, p.y, p.z);
    root.rotation.order = 'YXZ'; root.rotation.y = p.ang; root.rotation.x = ride ? ride.pitch || 0 : 0;
    root.scale.setScalar(p.scale);
    root.visible = !S.hidePlayer && !(p.inv > 0 && p.dashT <= 0 && S.mode === 'play' && Math.floor(RT * 20) % 2 === 0);
    Actors.setFace(pa, playerFace());
    pa.shirt.color.copy(p.redT > 0 ? _redC : _white);
    const bowK = p.bowT > 0 ? Math.min(1, p.bowT, (2.6 - p.bowT) * 3) : 0;
    Actors.pose(pa, dt, Object.assign({ t: RT, moving: p.moving && p.grounded && p.dashT <= 0 && !blocking(), speed: p.speed / 7.5, swing: p.swing, kind: p.kind, jump: p.grounded ? 0 : 1,
      bow: bowK * p.bow * Math.PI / 180, lean: p.dashT > 0 ? 0.5 : 0, crouch: p.charge > 0 ? Math.min(1, p.charge * 1.6 + 0.25) : 0, hit: p.hurtT > 0.5 ? 1 : 0, hurt: Math.max(0, p.hurtT) }, S.pose));
    syncQueue(dt); More.sync(dt);
    // 빨개맨 오라
    if (p.redT > 0) {
      if (!S.aura) S.aura = Actors.aura('#ff3b3b', 3.9);
      S.aura.position.set(p.x, p.y, p.z);
      S.aura.rotation.y += dt * 2;
      const s = 1 + Math.sin(RT * 10) * 0.04; S.aura.scale.set(s, 1, s);
    } else if (S.aura) { Actors.remove(S.aura); S.aura = null; }
    // 오메가 레이저
    if (p.omegaT > 0) {
      if (!S.laser) S.laser = Actors.laser();
      const hy = p.y + (pa.headY) * p.scale + 0.05;
      S.laser.set(p.x + p.beamDir.x * 0.4, hy, p.z + p.beamDir.z * 0.4, Math.atan2(p.beamDir.z, p.beamDir.x), 19.5, RT);
    } else if (S.laser) { Actors.remove(S.laser.g); S.laser = null; }
    // 몬스터 · 보스
    for (const m of S.mons) {
      const a = m.actor;
      a.root.position.set(m.x, m.y + (m.hover || 0), m.z);
      a.root.rotation.y = m.ang;
      const pop = m.boss ? 1 : Math.min(1, m.born / 0.3);
      a.root.scale.setScalar(pop < 1 ? 0.2 + 0.8 * (1 - Math.pow(1 - pop, 3)) * (1 + Math.sin(pop * Math.PI) * 0.2) : 1);
      const o = { t: RT, moving: m.moving, speed: (m.curSpd || 0) / (3.2 * m.scale), swing: m.swing, hit: m.hitT > 0 ? 1 : 0 };
      if (m.boss) {
        o.lean = m.st === 'charge' ? 0.4 : m.st === 'windup' ? -0.25 : m.st === 'breath' ? 0.25 : 0;
        o.jump = m.st === 'leap' || m.st === 'enter' ? 1 : 0;
        o.dance = m.st === 'dance';
        o.cheer = m.st === 'spiral' || m.castT > 0;
        if (m.st === 'breath') { o.swing = 0.95; }
        if (m.rage) a.tint.setRGB(1, 0.7, 0.7); else if (m.calmT > 0) a.tint.setRGB(0.8, 0.9, 1); else a.tint.setRGB(1, 1, 1);
      } else if (S.danceT > 0) o.dance = 1;
      else if (m.dashT > 0) o.lean = 0.45;
      else if (m.fleeT > 0) o.lean = 0.3;
      Actors.pose(a, dt, o);
    }
    // 쓰러지는 몬스터
    for (const dd of S.dying) {
      dd.t += dt;
      const a = dd.a, k = Math.min(1, dd.t / 0.3);
      a.root.rotation.x = -k * 1.45;
      if (dd.t > 0.45) a.root.position.y -= dt * (dd.boss ? 1.4 : 2.4);
      Actors.pose(a, dt, { t: RT, hit: 1 });
    }
    S.dying = S.dying.filter(dd => { if (dd.t > (dd.boss ? 2.0 : 0.95)) { Actors.dispose(dd.a); return false; } return true; });
    // NPC
    for (const n of S.npcs) {
      if (!n.actor) continue;
      const a = n.actor;
      const d = Math.hypot(p.x - n.x, p.z - n.z);
      const want = (d < 6 || CAM.talk === n || (cine && n.id === 'ketki')) ? Math.atan2(p.x - n.x, p.z - n.z) : n.ang0;
      n.ang += angDiff(want, n.ang) * Math.min(1, dt * 5);
      a.root.rotation.y = n.ang;
      const o = { t: RT };
      if (n.id === 'sorry') o.bow = 0.5 + Math.sin(RT * 1.6) * 0.45;
      else if (n.id === 'soul') o.play = true;
      else if (n.id === 'bankrupt') o.slump = true;
      else if (n.id === 'inn') o.bow = 0.12 + Math.sin(RT * 0.8) * 0.06;
      else if (n.id === 'hantang' && CAM.talk === n) o.cheer = true;
      else if (n.id === 'ketki' && !S.met.ketki && CAM.talk !== n) o.wave = 1;
      Actors.pose(a, dt, o);
    }
    for (const a of tankActors) Actors.pose(a, dt, { t: RT, float: 1 });
    // 펫
    if (S.pet) {
      const pt = S.pet, a = pt.actor;
      a.root.position.set(pt.x, pt.y, pt.z);
      a.root.rotation.y = pt.ang;
      Actors.pose(a, dt, { t: RT, moving: pt.moving, speed: 1.2 });
    }
    // 투사체
    for (const s of S.shots) {
      s.obj.position.set(s.x, s.y, s.z);
      if (s.obj.userData.spin) { s.obj.userData.spin.rotation.y += dt * 9; s.obj.userData.spin.rotation.z += dt * 5; }
    }
    // 줍는 것
    for (const k of S.picks) {
      k.obj.position.set(k.x, k.y, k.z);
      if (k.kind === 'gold') k.obj.rotation.y += dt * 5;
      else if (k.kind === 'chicken') { k.obj.rotation.y += dt * 2; k.obj.position.y += 0.15 + Math.sin(RT * 3) * 0.08; }
      else if (k.kind === 'piece') { k.obj.userData.bob.position.y = 1.3 + Math.sin(RT * 2.4) * 0.2; k.obj.userData.bob.rotation.y = RT * 1.3; }
    }
  }

  // ---------- 카메라 ----------
  function behindYaw() { return Math.atan2(-p.dir.x, -p.dir.z); }
  const camGround = { y: 0 };
  function occlusion(tx, ty, tz, ux, uy, uz, dist) {
    const fp = World3D.footprints;
    for (let i = 2; i <= 12; i++) {
      const d = dist * i / 12;
      const x = tx + ux * d, z = tz + uz * d, y = ty + uy * d;
      // 언덕이 카메라와 캐릭터 사이를 가리면 카메라를 앞으로 당김
      if (y < hAt(x, z) + 0.45) return Math.max(2.4, d - 0.9);
      for (const f of fp) {
        if (f.w < 1.2 || f.d < 1.2) continue;
        if (Math.abs(x - f.x) < f.w / 2 + 0.3 && Math.abs(z - f.z) < f.d / 2 + 0.3 && y - hAt(f.x, f.z) < (f.tower ? 40 : 7.5)) return Math.max(2.4, d - 0.8);
      }
    }
    return 99;
  }
  // 방 안: 벽에 안 박히는 거리까지만
  function roomOcc(rm, x, z, ux, uz, D) { for (let d = 0.2; d < D; d += 0.15) if (rm.blocked(x + ux * d, z + uz * d, 0.2)) return Math.max(0.7, d - 0.15); return D; }
  function updateCamera(dt) {
    if (cine) { cineCam(dt); return; }
    if (More.cam(dt)) return;
    if (ride) { rideCam(dt); return; } if (fly) { flyCam(dt); return; } if (dance) { danceCam(dt); return; }
    if (CAM.fix) { // 고정 컷 (지누텔라 생성소): 문 · 전광판 · 병이 한 화면에
      const f = CAM.fix, k = 1 - Math.exp(-dt * 5), narrow = Math.max(1, 1.25 / camera.aspect), c = f.cam, l = f.look; _cp.set(l[0] + (c[0] - l[0]) * narrow, c[2], l[1] + (c[1] - l[1]) * narrow); _cp.y = Math.max(_cp.y, gAt(_cp.x, _cp.z) + 1); camera.position.lerp(_cp, k); _cl.set(l[0], l[2], l[1]); camera.lookAt(_cl); CAM.init = false; return;
    }
    const talkN = CAM.talk && blocking() ? CAM.talk : null;
    if (!talkN) CAM.talk = null;
    const pos = _cp, look = _cl;
    const kt = 1 - Math.exp(-dt * 14);
    if (!CAM.init) { CAM.tx = p.x; CAM.tz = p.z; CAM.ty = p.y + 1.45; }
    CAM.tx = lerp(CAM.tx, p.x, kt); CAM.tz = lerp(CAM.tz, p.z, kt);
    if (p.grounded) camGround.y = p.y;
    const clb = CL && CL.ready && CL.zone(p.x, p.z, 9.5) && (climbH() > 1.6 || p.charge > 0), ty = (clb ? p.y + 0.7 : Math.min(p.y, camGround.y + 1.2)) + 1.45 * p.scale;
    CAM.ty = CAM.init ? lerp(CAM.ty, ty, 1 - Math.exp(-dt * 7)) : ty;
    const bossNear = S.boss && Math.hypot(S.boss.x - p.x, S.boss.z - p.z) < 32;
    const want = CAM.tDist * (bossNear ? 1.4 : clb ? 1.35 : 1) * (0.8 + 0.2 * p.scale);
    CAM.dist = lerp(CAM.dist, want, 1 - Math.exp(-dt * 3));
    // 느슨한 자동 회전 (옆으로 걸으면 천천히 등 뒤로)
    const now = performance.now() / 1000;
    if (clb && !talkN && now - CAM.lastDrag > 1.5 && !drag) { CAM.yaw += angDiff(Math.atan2(p.x - CL.C.x, p.z - CL.C.z), CAM.yaw) * Math.min(1, dt * 2.6); CAM.pitch = lerp(CAM.pitch, 0.1, Math.min(1, dt * 2)); }
    else if (!talkN && p.moving && S.mode === 'play' && now - CAM.lastDrag > 1.2 && !drag) {
      const fwX = -Math.sin(CAM.yaw), fwZ = -Math.cos(CAM.yaw);
      const lat = Math.abs(fwX * p.dir.z - fwZ * p.dir.x);
      const back = fwX * p.dir.x + fwZ * p.dir.z;
      if (back > -0.35) CAM.yaw += angDiff(behindYaw(), CAM.yaw) * Math.min(1, dt * 1.5 * lat);
    }
    if (talkN) {
      const n = talkN;
      let dx = p.x - n.x, dz = p.z - n.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const sx = -dz * CAM.talkSide, sz = dx * CAM.talkSide;
      const hy = n.invisible ? n.y + 1.5 : headOf(n) - 0.45;
      pos.set(p.x + dx * 3.2 + sx * 2.1, Math.max(p.y + 2.25, hy + 0.5), p.z + dz * 3.2 + sz * 2.1);
      look.set(lerp(n.x, p.x, 0.3), hy - 0.25, lerp(n.z, p.z, 0.3));
    } else {
      const cp = Math.cos(CAM.pitch), sp = Math.sin(CAM.pitch);
      const ux = Math.sin(CAM.yaw) * cp, uz = Math.cos(CAM.yaw) * cp;
      const rm = World3D.room, occ = rm ? roomOcc(rm, CAM.tx, CAM.tz, ux, uz, Math.min(CAM.dist, rm.camDist || 99)) : occlusion(CAM.tx, CAM.ty, CAM.tz, ux, sp, uz, CAM.dist);
      CAM.occ = occ < CAM.occ ? occ : lerp(CAM.occ, occ, 1 - Math.exp(-dt * 1.5));
      const dist = Math.min(CAM.dist, CAM.occ);
      pos.set(CAM.tx + ux * dist, CAM.ty + sp * dist, CAM.tz + uz * dist);
      const g = rm ? hAt(pos.x, pos.z) : Math.max(hAt(pos.x, pos.z), 0);
      if (pos.y < g + 0.8) pos.y = g + 0.8; if (rm && rm.ceil && pos.y > rm.ceil - 0.3) pos.y = rm.ceil - 0.3;
      look.set(CAM.tx, CAM.ty, CAM.tz);
    }
    if (!CAM.init) { CAM.pos.copy(pos); CAM.look.copy(look); CAM.init = true; }
    if (CAM.blend > 0) CAM.blend -= dt;
    const kk = talkN ? 1 - Math.exp(-dt * 4) : 1 - Math.exp(-dt * (CAM.blend > 0 ? lerp(22, 4, CAM.blend / 0.9) : 22));
    CAM.pos.lerp(pos, kk); CAM.look.lerp(look, kk);
    camera.position.copy(CAM.pos);
    if (S.shake > 0) { const s = S.shake * 0.014; camera.position.x += (rnd() - 0.5) * s; camera.position.y += (rnd() - 0.5) * s; camera.position.z += (rnd() - 0.5) * s; }
    camera.lookAt(CAM.look);
  }
  let titleT = 0;
  function titleCam(dt) {
    titleT += dt;
    const a = titleT * 0.045 + 0.3;
    camera.position.set(Math.sin(a) * 44, 17 + Math.sin(titleT * 0.13) * 3, Math.cos(a) * 44 + 2);
    camera.lookAt(0, 3.5, -6);
    focus.x = 0; focus.z = 0;
    const day = World3D.setDay((0.12 + titleT / 150) % 1);
    Actors.setLight(1 - day.n * 0.45);
    for (const a of tankActors) Actors.pose(a, dt, { t: RT, float: 1 });
    for (const id in npcActors) Actors.pose(npcActors[id], dt, { t: RT, bow: id === 'sorry' ? 0.5 + Math.sin(RT * 1.6) * 0.45 : 0, play: id === 'soul', slump: id === 'bankrupt' });
  }

  // ---------- 화면 위 글자 ----------
  function proj(x, y, z) {
    _pv.set(x, y, z).project(camera);
    if (_pv.z > 1 || _pv.z < -1 || _pv.x < -1.2 || _pv.x > 1.2 || _pv.y < -1.2 || _pv.y > 1.2) return null;
    return [(_pv.x + 1) / 2 * SW, (1 - _pv.y) / 2 * SH];
  }
  function label(x, y, text, color = '#fff', size = 12, alpha = 1) {
    if (alpha <= 0.01) return;
    og.globalAlpha = alpha;
    og.font = `800 ${Math.round(size)}px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
    og.lineWidth = Math.max(3, size / 4); og.strokeStyle = 'rgba(0,0,0,.78)';
    og.strokeText(text, x, y); og.fillStyle = color; og.fillText(text, x, y);
    og.globalAlpha = 1;
  }
  function bubble(x, y, text, a) {
    if (a <= 0.01) return;
    og.globalAlpha = a;
    og.font = '700 13px "Noto Sans KR",sans-serif';
    const w = Math.min(260, og.measureText(text).width + 20), h = 26;
    og.fillStyle = 'rgba(255,255,255,.94)';
    og.beginPath(); og.roundRect ? og.roundRect(x - w / 2, y - h, w, h, 12) : og.rect(x - w / 2, y - h, w, h);
    og.moveTo(x - 6, y - 1); og.lineTo(x, y + 7); og.lineTo(x + 6, y - 1); og.fill();
    og.fillStyle = '#1b1c22'; og.textAlign = 'center'; og.fillText(text, x, y - 8, w - 12);
    og.globalAlpha = 1;
  }
  function drawOverlay() {
    og.setTransform(odpr, 0, 0, odpr, 0, 0);
    og.clearRect(0, 0, SW, SH);
    if (!S || S.mode === 'title') return;
    if (More.overlay(og, proj, label, SW, SH)) return;
    og.textAlign = 'center'; og.textBaseline = 'alphabetic'; og.lineJoin = 'round'; drawClimb(); og.textAlign = 'center';
    const cx = camera.position.x, cz = camera.position.z;
    const talk = blocking();
    if (!talk) for (const n of S.npcs) {
      if (n.invisible) continue;
      const d = Math.hypot(n.x - cx, n.z - cz);
      if (d > 26) continue;
      const q = proj(n.x, headOf(n) + 0.1, n.z);
      if (q) label(q[0], q[1], n.name, '#ffe9b0', clamp(130 / d, 10, 15), clamp((26 - d) / 6, 0, 1));
      if (q && ((n.id === 'hantang' && (S.hq === 0 || S.hq === 2) && S.met.kehwang) || (n.id === 'ketki' && !S.met.ketki) || (n.id === 'kehwang' && S.met.ketki && !S.met.kehwang))) label(q[0], q[1] - 20, n.id === 'hantang' && S.hq === 2 ? '?' : '!', '#ffcf33', clamp(330 / d, 20, 34), 1);
      if (q && n.bark && d < 20) bubble(q[0], q[1] - 22, n.bark.text, clamp(Math.min(n.bark.t * 6, (3.4 - n.bark.t) * 3), 0, 1));
    }
    for (const m of S.mons) {
      if (m.boss) {
        if (m.rage || m.calmT > 0) { const q = proj(m.x, headOf(m) + 0.5, m.z); if (q) label(q[0], q[1], m.calmT > 0 ? '진정...' : '분노', m.calmT > 0 ? '#a5d8ff' : '#ff6b6b', 17); }
        continue;
      }
      if (!(m.hp < m.maxHp || m.type === 'bloodmoon' || m.fleeT > 0)) continue;
      const d = Math.hypot(m.x - cx, m.z - cz); if (d > 42) continue;
      const q = proj(m.x, headOf(m), m.z); if (!q) continue;
      const bw = 40;
      og.fillStyle = 'rgba(0,0,0,.6)'; og.fillRect(q[0] - bw / 2 - 1, q[1] - 5, bw + 2, 7);
      og.fillStyle = m.type === 'bloodmoon' ? '#ff2b2b' : '#fa5252'; og.fillRect(q[0] - bw / 2, q[1] - 4, bw * clamp(m.hp / m.maxHp, 0, 1), 5);
      label(q[0], q[1] - 9, m.name, m.type === 'bloodmoon' ? '#ff8787' : '#e9ecef', 11);
      if (m.ickT > 0) label(q[0], q[1] - 23, '아 더러워', '#e0b48a', 11); else if (m.fleeT > 0) label(q[0], q[1] - 23, '돈 들고 튐', '#ffe066', 11);
    }
    const n = !talk && S.mode === 'play' && !S.locked && nearestNPC();
    if (n) {
      const q = proj(n.x, n.invisible ? n.y + (n.h || 2.4) : headOf(n) + 0.7, n.z);
      if (q) {
        const t = (isTouch() ? '[대화] ' : '[E] ') + (n.invisible ? n.name : '대화');
        og.font = '800 14px "Noto Sans KR",sans-serif';
        const w = og.measureText(t).width + 18;
        og.fillStyle = 'rgba(10,11,16,.78)';
        og.beginPath(); og.roundRect ? og.roundRect(q[0] - w / 2, q[1] - 18, w, 26, 13) : og.rect(q[0] - w / 2, q[1] - 18, w, 26); og.fill();
        label(q[0], q[1], t, '#fff', 14);
      }
    }
    for (const f of S.texts) {
      const q = proj(f.x, f.y, f.z); if (!q) continue;
      const a = Math.min(1, (1 - f.t / f.max) * 2.2);
      const pop = f.t < 0.12 ? 1 + (0.12 - f.t) * 3 : 1;
      label(q[0], q[1] - f.t * 46, f.text, f.color, f.size * pop, a);
    }
    if (!talk && !World3D.room && !More.rush && !More.mode) drawQuestMark();
    // 맞았을 때 · 피 없을 때 붉은 가장자리
    const low = p.hp < p.maxHp * 0.25 ? 0.25 + Math.sin(RT * 6) * 0.12 : 0;
    const hit = p.hurtT > 0.35 ? (p.hurtT - 0.35) / 0.35 * 0.5 : 0;
    const v = Math.max(low, hit);
    if (v > 0.01) {
      const gr = og.createRadialGradient(SW / 2, SH / 2, Math.min(SW, SH) * 0.35, SW / 2, SH / 2, Math.max(SW, SH) * 0.75);
      gr.addColorStop(0, 'rgba(255,0,0,0)'); gr.addColorStop(1, `rgba(200,0,20,${v})`);
      og.fillStyle = gr; og.fillRect(0, 0, SW, SH);
    }
  }

  // ---------- HUD ----------
  const hudCv = $('#hudface'), hudG = hudCv.getContext('2d');
  const mm = $('#minimap'), mmG = mm.getContext('2d');
  let lastFace = '', slotsOk = false, lagT = 0;
  const SLOT = { 1: { icon: 'red', mp: 30 }, 2: { icon: 'experiment', mp: 25 }, 3: { icon: 'omega', mp: 55 }, dash: { icon: 'movingman' }, 4: { item: 'chicken' }, 5: { item: 'calm' }, 6: { item: 'soul' }, 7: { item: 'jar' } };
  function drawJar(g) { // 지누텔라 병 아이콘
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.fill(); }; g.fillStyle = '#e7c79a'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#4a2611'; rr(20, 28, 56, 58, 13); g.fillStyle = 'rgba(255,255,255,.22)'; rr(25, 34, 6, 44, 3); g.fillStyle = '#fbfaf4'; rr(25, 12, 46, 18, 5); g.fillStyle = '#d9d4c4'; for (let k = 0; k < 7; k++) g.fillRect(30 + k * 6, 15, 2, 12); g.fillStyle = '#fbf6e9'; g.fillRect(20, 44, 56, 26);
    g.fillStyle = '#c0301f'; g.font = '900 15px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('지누텔라', 48, 58, 52);
  }
  function drawSlots() {
    slotsOk = true;
    for (const e of document.querySelectorAll('#skills .slot')) {
      const o = SLOT[e.dataset.s], g = e.querySelector('canvas').getContext('2d'); g.clearRect(0, 0, 96, 96);
      if (o.item === 'jar') { drawJar(g); continue; } const key = o.icon || iconKey(DATA.shop.find(i => i.id === o.item).icon); ZZAL.drawHead(g, key, 48, 48, 46, { hi: true, ring: 'transparent' });
    }
    for (const e of document.querySelectorAll('#tbtns .ic')) { const k = e.dataset.k, g = e.querySelector('canvas').getContext('2d'); g.clearRect(0, 0, 96, 96); if (k === 'jar') { drawJar(g); continue; } ZZAL.drawHead(g, k === 'item' ? iconKey(DATA.shop.find(i => i.id === 'chicken').icon) : SLOT[k].icon, 48, 48, 46, { hi: true, ring: 'transparent' }); }
  }
  function hud() {
    const set = (sel, v) => { const e = $(sel); if (e && e._v !== v) { e._v = v; e.textContent = v; } };
    const bar = (sel, f) => { const e = $(sel); const v = Math.round(clamp(f, 0, 1) * 1000) / 10 + '%'; if (e._v !== v) { e._v = v; e.style.width = v; } };
    const need = Math.round(25 * Math.pow(p.lv, 1.45));
    bar('#hpbar i', p.hp / p.maxHp); bar('#hpbar u', p.hp / p.maxHp); bar('#mpbar i', p.mp / p.maxMp); bar('#expbar i', p.exp / need);
    set('#hpbar span', `${Math.ceil(p.hp)} / ${p.maxHp}`);
    set('#mpbar span', `${Math.floor(p.mp)} / ${p.maxMp}`);
    set('#lv', p.lv);
    set('#gold', won(p.gold));
    $('#gold').classList.toggle('neg', p.gold < 0);
    set('#pieces', `${S.pieces}/5`);
    document.querySelectorAll('.pieces .pc').forEach((e, i) => e.classList.toggle('on', i < S.pieces));
    set('#it4', S.items.chicken); set('#it5', S.items.calm); set('#it6', S.items.soul); set('#it7', S.items.jar || 0); $('#skills [data-s="7"]').classList.toggle('none', !S.items.jar);
    if (!slotsOk) drawSlots();
    for (const e of document.querySelectorAll('#skills .slot')) {
      const k = e.dataset.s, o = SLOT[k], lock = (k === '2' && !S.skills[2]) || (k === '3' && !S.skills[3]);
      e.classList.toggle('locked', lock); e.classList.toggle('off', o.mp ? !lock && p.mp < o.mp : o.item ? !S.items[o.item] : false); e.classList.toggle('active', k === '1' && p.redT > 0);
      if (k === 'dash') { const c = clamp(p.dashCd / (p.dashMax || 0.75), 0, 1), v = Math.round(c * 100) + '%'; const i = e.querySelector('i'); if (i._v !== v) { i._v = v; i.style.height = v; } }
      else if (o.mp) { const c = lock ? 0 : clamp(1 - p.mp / o.mp, 0, 1), v = Math.round(c * 100) + '%'; const i = e.querySelector('i'); if (i._v !== v) { i._v = v; i.style.height = v; } }
    }
    if (isTouch()) { set('#itT', S.items.chicken); set('#itJ', S.items.jar || 0); $('#tbtns [data-k="jar"]').classList.toggle('none', !S.items.jar); for (const e of document.querySelectorAll('#tbtns .ic')) { const o = SLOT[e.dataset.k]; if (o) { const lock = (e.dataset.k === '2' && !S.skills[2]) || (e.dataset.k === '3' && !S.skills[3]); e.classList.toggle('locked', lock); const v = Math.round((lock ? 0 : clamp(1 - p.mp / o.mp, 0, 1)) * 100) + '%', i = e.querySelector('i'); if (i._v !== v) { i._v = v; i.style.height = v; } } } }
    set('#clock', S.night ? '밤' : '낮'); set('#place', (World3D.BY_ID[S.region] || {}).name || '들판');
    set('#title2', S.title ? S.title.replace('[케인] ', '') : '');
    set('#rev', S.reversed ? '조작 반전!' : '');
    const f = playerFace();
    if (f !== lastFace) { lastFace = f; hudG.clearRect(0, 0, 128, 128); ZZAL.drawHead(hudG, f, 64, 64, 60, { hi: true, ring: 'transparent' }); }
    if (S.boss) { const v = S.boss.hp / S.boss.maxHp; bar('#bossbar i', v); bar('#bossbar u', v); $('#bossbar').classList.toggle('rage', !!S.boss.rage); }
    const cb = $('#combo'), ct = p.combo >= 3 ? p.combo : 0; if (cb._v !== ct) { cb._v = ct; cb.innerHTML = ct ? `<b>${ct}</b><span>${ct >= 20 ? '컴까기 장인' : ct >= 12 ? '왕 진시구다~' : ct >= 8 ? '봤냐맨이야' : ct >= 5 ? '오옹 나이스' : '연타'}</span>` : ''; if (ct) { cb.classList.remove('hit'); void cb.offsetWidth; cb.classList.add('hit'); } }
    questTick();
    const mi = $('#mission');
    if (S.mission) {
      mi.classList.remove('hidden');
      set('#mission', `미션 · ${S.mission.label} ${S.mission.got}/${S.mission.need} · ${Math.ceil(S.mission.time)}초 · ${won(S.mission.reward)}`);
    } else mi.classList.add('hidden');
  }
  const flagPath = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.8, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.8, y); g.closePath(); };
  // 화면 위 목적지 표시: 화면 밖이면 가장자리에 화살표
  function drawQuestMark() {
    const q = S.q; if (!q || !q.t || cine) return;
    const [x, z] = q.t, d = Math.hypot(x - p.x, z - p.z); if (d < 5) return;
    _pv.set(x, Math.max(hAt(x, z), 0) + (d < 40 ? 3.6 : 6), z).applyMatrix4(camera.matrixWorldInverse); const behind = _pv.z > -0.3; _pv.applyMatrix4(camera.projectionMatrix);
    let sx = _pv.x, sy = _pv.y; if (behind) { sx = -sx; sy = -Math.abs(sy) - 0.3; const l = Math.max(Math.abs(sx), Math.abs(sy), 0.001); if (l < 1) { sx /= l; sy /= l; } }
    const mx = 1 - 70 / SW * 2, myT = 1 - 120 / SH * 2, myB = 1 - 150 / SH * 2; let off = behind; if (Math.abs(sx) > mx || sy > myT || sy < -myB) { const k = Math.min(mx / Math.max(Math.abs(sx), 1e-4), (sy > 0 ? myT : myB) / Math.max(Math.abs(sy), 1e-4)); if (k < 1) { sx *= k; sy *= k; off = true; } }
    const X = (sx + 1) / 2 * SW, Y = (1 - sy) / 2 * SH + Math.sin(RT * 3) * 2;
    og.save(); og.globalAlpha = 0.95; og.shadowColor = 'rgba(0,0,0,.6)'; og.shadowBlur = 6; flagPath(og, X, Y, 11); og.fillStyle = '#ffcf33'; og.fill(); og.shadowBlur = 0; og.lineWidth = 2; og.strokeStyle = '#3a2a00'; og.stroke(); flagPath(og, X, Y, 4.5); og.fillStyle = '#3a2a00'; og.fill();
    if (off) { const a = Math.atan2(Y - SH / 2, X - SW / 2); og.translate(X + Math.cos(a) * 20, Y + Math.sin(a) * 20); og.rotate(a); og.beginPath(); og.moveTo(8, 0); og.lineTo(-4, -6); og.lineTo(-4, 6); og.closePath(); og.fillStyle = '#ffcf33'; og.fill(); }
    og.restore(); label(X, Y + 27, Math.round(d) + 'm', '#fff3c4', 12);
  }
  function drawMinimap() {
    const w = mm.width, span = 90, s = w / span, H2 = World3D.HALF;
    mmG.setTransform(1, 0, 0, 1, 0, 0);
    mmG.fillStyle = '#2a5f86'; mmG.fillRect(0, 0, w, w);
    mmG.save();
    mmG.translate(w / 2, w / 2);
    mmG.rotate(CAM.yaw);
    const big = span * 1.5;
    { const am = World3D.aerialMap, src = am || World3D.minimap, k = am ? am.width / (H2 * 2) : 1; mmG.drawImage(src, (p.x + H2 - big / 2) * k, (p.z + H2 - big / 2) * k, big * k, big * k, -big / 2 * s, -big / 2 * s, big * s, big * s); }
    const lim = w / 2 - 12;
    const mark = (x, z, col, r, edge) => {
      let mx = (x - p.x) * s, mz = (z - p.z) * s;
      const d = Math.hypot(mx, mz);
      if (d > lim) { if (!edge) return; mx = mx / d * lim; mz = mz / d * lim; }
      mmG.fillStyle = col; mmG.strokeStyle = '#fff'; mmG.lineWidth = 2;
      mmG.beginPath(); mmG.arc(mx, mz, r, 0, 7); mmG.fill(); if (edge) mmG.stroke();
    };
    for (const m of S.mons) if (!m.boss) mark(m.x, m.z, m.type === 'bloodmoon' ? '#ff2b2b' : '#ff8787', 3.5, false);
    for (const n of S.npcs) if (!n.invisible) mark(n.x, n.z, '#ffe066', 3.5, false);
    for (const id of DATA.pieceBosses) {
      if (S.bossesDown[id]) continue;
      const [hx, hz] = bossHome(id);
      mark(hx, hz, 'rgba(255,45,85,.85)', 5.5, true);
    }
    if (S.boss) mark(S.boss.x, S.boss.z, '#ff2d55', 9, true);
    if (S.q && S.q.t) { let mx = (S.q.t[0] - p.x) * s, mz = (S.q.t[1] - p.z) * s; const d = Math.hypot(mx, mz); if (d > lim - 4) { mx = mx / d * (lim - 4); mz = mz / d * (lim - 4); } mmG.save(); mmG.translate(mx, mz); mmG.rotate(-CAM.yaw); flagPath(mmG, 0, 0, 13); mmG.fillStyle = '#ffcf33'; mmG.strokeStyle = '#2b2000'; mmG.lineWidth = 3; mmG.fill(); mmG.stroke(); mmG.restore(); }
    // 북쪽 표시
    mmG.save(); mmG.translate(0, -lim + 2); mmG.rotate(-CAM.yaw);
    mmG.font = '900 22px sans-serif'; mmG.textAlign = 'center'; mmG.textBaseline = 'middle';
    mmG.lineWidth = 4; mmG.strokeStyle = '#000'; mmG.strokeText('N', 0, 0); mmG.fillStyle = '#ff6b6b'; mmG.fillText('N', 0, 0);
    mmG.restore();
    // 케저씨
    mmG.rotate(Math.atan2(p.dir.z, p.dir.x));
    mmG.fillStyle = '#fff'; mmG.strokeStyle = '#000'; mmG.lineWidth = 3;
    mmG.beginPath(); mmG.moveTo(15, 0); mmG.lineTo(-10, -10); mmG.lineTo(-5, 0); mmG.lineTo(-10, 10); mmG.closePath(); mmG.stroke(); mmG.fill();
    mmG.restore();
  }

  // ---------- 루프 ----------
  let last = performance.now();
  const _sf = new THREE.Vector3();
  function loop(now) {
    const rdt = Math.min(0.05, (now - last) / 1000);
    last = now;
    RT += rdt;
    if (ready) {
      if (S && p && S.mode !== 'title') {
        let dt = rdt;
        if (S.hitstop > 0) { S.hitstop -= rdt; dt *= 0.1; }
        try { update(dt); } catch (err) { console.error(err); }
        const day = World3D.setDay((S.clock % DAY) / DAY);
        Actors.setLight(1 - day.n * 0.45);
        try { tickCine(rdt); syncActors(rdt); updateCamera(rdt); } catch (err) { console.error(err); }
        focus.x = p.x; focus.z = p.z;
        _sf.set(p.x, p.y + 0.95 * p.scale, p.z);
        World3D.setSeeThrough(camera.position, _sf, !CAM.talk && !cine);
      } else { titleCam(rdt); World3D.setSeeThrough(camera.position, camera.position, false); }
      music(rdt);
      { const L = Park3D.look, on = !!(S && p && S.mode !== 'title'); L.on = on; L.x = on ? p.x : 0; L.z = on ? p.z : 0; Park3D.sky.have = on ? S.won ? 5 : S.skyN : 5; const nb = on && S.met.kehwang && !S.won && !S.boss ? S.pieces >= 5 ? 'station' : (nextBoss() && DATA.bosses[nextBoss()].region) : null; for (const k in Park3D.sky.beams) Park3D.sky.beams[k].on = k === nb; }
      World3D.update(rdt, RT, camera, focus);
      Actors.update(rdt);
      GFX.render(renderer, scene, camera, RT);
      drawOverlay();
      if (S && p && S.mode !== 'title') {
        S.hudT -= rdt;
        if (S.hudT <= 0) { S.hudT = 0.1; hud(); }
        S.mapT -= rdt;
        if (S.mapT <= 0) { S.mapT = 0.1; drawMinimap(); }
      }
      perfTick(rdt);
    }
    requestAnimationFrame(loop);
  }

  // ---------- 시작 · 타이틀 ----------
  function clearRun() {
    More.reset();
    if (ride) { ride.r.stop(); if (ride.r.hideCar) ride.r.hideCar(false); } ride = fly = null; if (dance) { dance.st.beat.hot = false; dance = null; $('#dance').classList.add('hidden'); } rideBar(false);
    if (cine) { cine = null; UI.scene(false); UI.sub(null); }
    if (!S) return;
    dropMons(() => true);
    dropShots(); dropTeles(); dropHazards();
    for (const k of S.picks) Actors.remove(k.obj);
    for (const dd of S.dying) Actors.dispose(dd.a);
    if (S.pet) Actors.dispose(S.pet.actor);
    if (S.aura) Actors.remove(S.aura);
    if (S.laser) Actors.remove(S.laser.g);
    endBossUI();
  }
  const NOINTRO = /[?&]nointro/.test(location.search);
  function startGame(cont) {
    const sv = cont ? loadSave() : null;
    clearRun();
    S = freshState();
    p = newPlayer();
    if (!pa) pa = Actors.make({ key: 'player', top: 'long', shirt: '#eef0f3', stripes: '#23304f', accent: '#eef0f3', pants: '#2a2d36', shoe: '#30343f', acc: ['mic', 'phones'] });
    pa.root.visible = true;
    if (sv) {
      const sp = sv.p || {};
      ['hp', 'maxHp', 'mp', 'maxMp', 'lv', 'exp', 'gold', 'atk'].forEach(k => { if (Number.isFinite(sp[k])) p[k] = sp[k]; });
      if (sv.v === 3 && Number.isFinite(sp.x) && Number.isFinite(sp.z)) { const f = freeSpot(sp.x, sp.z, 0.5, 14); if (f) { [p.x, p.z] = f; p.y = gAt(p.x, p.z); } }
      S.pieces = sv.pieces || 0; S.bossesDown = sv.bossesDown || {}; S.pieces = Math.max(S.pieces, DATA.pieceBosses.filter(b => S.bossesDown[b]).length); /* 조각을 못 줍고 꺼도 잃지 않게 */ S.items = Object.assign(S.items, sv.items || {});
      S.hasPet = !!sv.hasPet; S.skills = Object.assign(S.skills, sv.skills || {}); S.seen = sv.seen || {};
      S.clock = sv.clock || S.clock; S.stats = Object.assign(S.stats, sv.stats || {}); S.won = !!sv.won; S.soulDay = sv.soulDay != null ? sv.soulDay : -1;
      S.noinLoss = sv.noinLoss || 0; S.skibiya = !!sv.skibiya; S.mx = sv.mx || {};
      S.chests = Array.isArray(sv.chests) ? sv.chests : []; S.stickBroke = !!sv.stickBroke; S.tennisOk = !!sv.tennisOk; S.hukGift = !!sv.hukGift;
      S.campLoot = !!sv.campLoot; S.gaeheon = sv.gaeheon || 0; S.pred = sv.pred && typeof sv.pred.win === 'boolean' ? { win: sv.pred.win } : null;
      S.met = sv.met || (S.pieces || Object.keys(S.bossesDown).length ? { intro: 1, ketki: 1, kehwang: 1 } : { intro: 1 }); S.met.intro = 1; S.perks = sv.perks || {}; S.hints = sv.hints || {}; S.hq = sv.hq || 0; S.stamps = sv.stamps || {}; S.looked = sv.looked || {}; S.jk = sv.jk || {}; S.pads = Object.assign({ town: 1 }, sv.pads || {}); S.curveRow = sv.curveRow || 0; S.skyN = S.pieces; S.ended = sv.ended != null ? !!sv.ended : S.won;
      for (const id of DATA.pieceBosses) if (S.bossesDown[id] && S.pieces) grantPerk(id, true);
    } else {
      try { localStorage.removeItem(SAVE); } catch (_) { }
    }
    if (S.hasPet) makePet();
    setupNPCs();
    S.title = null; setTitle('');
    S.mode = 'play';
    CAM.yaw = 0; CAM.pitch = 0.34; CAM.tDist = 9.5; CAM.dist = 9.5; CAM.init = false; CAM.talk = null; CAM.occ = 99;
    camGround.y = p.y;
    $('#title').classList.add('hidden');
    document.body.classList.add('playing');
    resize();
    see('title'); see('player');
    UI.burst('start', 6, 2000);
    UI.kane(cont ? '자 조용~ 이어서 갑니다~' : '자 조용~ 뭉탱이 월드 시작합니다~', 600);
    questKey = ''; bus.g.visible = false; if (S.won) parkBus();
    if (!cont && !NOINTRO) prologue();
    save();
  }
  function toTitle() {
    if (S) S.mode = 'title';
    document.body.classList.remove('playing');
    $('#bossbar').classList.add('hidden');
    $('#title').classList.remove('hidden');
    $('#continue').disabled = !loadSave();
  }
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const all = Promise.all([document.fonts.load('64px "Black Han Sans"', '뭉탱이'), document.fonts.load('500 20px "Noto Sans KR"', '뭉탱이'), document.fonts.load('800 20px "Noto Sans KR"', '뭉탱이'), document.fonts.load('900 20px "Noto Sans KR"', '뭉탱이')]).catch(() => { });
    return Promise.race([all, sleep(6000)]);
  }
  async function boot() {
    UI.init();
    prefsLoad();
    setupTouch();
    resize();
    const bar = $('#loadbar i'), txt = $('#loadtxt');
    await ZZAL.init((d, n) => { bar.style.width = (d / n * 90) + '%'; txt.textContent = `짤 불러오는 중... ${d}/${n}`; });
    txt.textContent = '3D 월드 만드는 중...';
    await fontsReady();
    await GFX.load(isTouch() || Math.min(window.innerWidth, window.innerHeight) < 560, k => { bar.style.width = (90 + k * 6) + '%'; });
    await sleep(30);
    if (!initGL()) { txt.textContent = '이 브라우저에서는 3D(WebGL)를 켤 수 없어. 크롬이나 사파리 최신 버전으로 열어 줘.'; return; }
    ray = new THREE.Raycaster(); _v2 = new THREE.Vector2(); _v3 = new THREE.Vector3(); _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    _cp = new THREE.Vector3(); _cl = new THREE.Vector3(); _pv = new THREE.Vector3();
    CAM.pos = new THREE.Vector3(); CAM.look = new THREE.Vector3();
    try {
      Human.preload([...new Set(NPCS.map(n => n[1]).concat(Object.values(DATA.bosses).map(b => b.face), ['player', 'smile', 'cry', 'red', 'omega', 'mungtaengi', 'kearga', 'yellow', 'raccoon', 'coker', 'kodrip', 'experiment']))]);
      World3D.build(scene, { mobile, seed: 20240601, renderer });
      Actors.init(scene, mobile);
      Actors.setView(camera);
      placeNPCActors(); placeQueue(); bus = Decor3D.makeBus();
    } catch (e) { console.error(e); txt.textContent = '월드를 만들다가 문제가 생겼어: ' + e.message; return; }
    resize();
    ready = true;
    bar.style.width = '100%';
    txt.textContent = '준비 완료!';
    $('#loading').classList.add('hidden');
    document.body.classList.add('ready');
    const ti = $('#titleimg');
    ti.innerHTML = '';
    ti.appendChild(ZZAL.imgEl('title'));
    $('#continue').disabled = !loadSave();
    $('#newgame').onclick = () => {
      if (!loadSave()) return startGame(false);
      UI.modal((box, close) => {
        box.innerHTML = '<h2>새로 시작?</h2><p>저장된 게임이 있어. 새로 시작하면 지워지는데 괜찮아?</p>';
        const row = document.createElement('div'); row.className = 'btnrow';
        const ok = document.createElement('button'); ok.className = 'btn'; ok.textContent = '새로 시작';
        ok.onclick = () => { UI.closeModal(true); startGame(false); };
        const no = document.createElement('button'); no.className = 'btn close'; no.textContent = '취소'; no.onclick = close;
        row.append(ok, no); box.appendChild(row);
      }, { cls: 'help-box' });
    };
    $('#continue').onclick = () => startGame(true);
    $('#zzalbtn').onclick = () => openZzalManager();
    $('#helpbtn').onclick = () => openHelp();
    ZZAL.onChange(() => { const t2 = $('#titleimg'); if (t2) { t2.innerHTML = ''; t2.appendChild(ZZAL.imgEl('title')); } lastFace = ''; slotsOk = false; });
    window.__MTW = { LOOKS: { NPCS, MON_LOOK, BOSS_LOOK, WILD_LOOKS },
      get S() { return S; }, get p() { return p; }, get CAM() { return CAM; }, get camera() { return camera; }, get renderer() { return renderer; }, get scene() { return scene; },
      get pr() { return pr; }, startGame, spawnBoss, makeDonation, openGallery, openShop, openQuiz, openGacha, openMap, World3D, Actors, skill, attack, jump, dash, interact, moveEnt, save,
      kill: m => kill(m), meetBoss, busArrives, rideHome, prologue, get bus() { return bus; }, get cine() { return cine; }, quest, getPiece, startRide, launch, nearest: () => nearestNPC(), danceGame, danceEvent, throwCurve, padOf, get ride() { return ride; }, get fly() { return fly; }, get dance() { return dance; }, tp: (x, z) => { p.x = x; p.z = z; p.y = gAt(x, z); p.vy = 0; p.grounded = true; CAM.init = false; },
      tick: (dt, n = 1) => { for (let i = 0; i < n; i++) { RT += dt; update(dt); tickCine(dt); syncActors(dt); updateCamera(dt); focus.x = p.x; focus.z = p.z; World3D.update(dt, RT, camera, focus); Actors.update(dt); } }, draw: () => { GFX.render(renderer, scene, camera, RT); drawOverlay(); hud(); }, climbH: () => climbH(),
      setClock: ph => { S.clock = Math.floor(S.clock / DAY) * DAY + ph * DAY; },
    };
  }
  // 채팅은 타이틀에서도 흐름
  const idle = () => { if (!S || S.mode === 'title') UI.chat(UI.randNick(), pick(DATA.chatEvent.start.concat(DATA.chatIdle))); setTimeout(idle, 900 + rnd() * 1600); };
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  More.init({ get S() { return S; }, get p() { return p; }, get camera() { return camera; }, get scene() { return scene; }, get pa() { return pa; }, get mobile() { return mobile; }, get RT() { return RT; }, get cine() { return cine; }, get riding() { return !!(ride || fly || dance); }, get npcActors() { return npcActors; },
    $, CAM, keys, joy, isTouch, hAt, gAt, footAt, moveEnt, freeSpot, makeMon, addMon, dropMons, dropShots, damageMon, kill, hurtPlayer, pf, floater, addGold, pay, won, spray, gainExp, save, see, sleep, rnd, pick, clamp, lerp, angDiff, rideBar, say, pu, playCine, setTitle, headOf, blocking, DAY, proj, playerFace, startGame });
  boot().then(() => idle());
  requestAnimationFrame(loop);
})();

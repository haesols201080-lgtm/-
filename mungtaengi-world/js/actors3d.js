'use strict';
// =====================================================================
//  캐릭터 (3D 몸 + 짤 얼굴) · 효과 (투사체 · 파티클 · 예고 · 레이저)
// =====================================================================
const Actors = (() => {
  let scene = null;
  const faces = {};
  let light = 1, small = false;
  const lerp = (a, b, t) => a + (b - a) * t;
  const MC = {};
  const mat = (c, o) => {
    const k = c + (o ? JSON.stringify(o) : '');
    return MC[k] || (MC[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.78, metalness: 0.02 }, o || {})));
  };
  const face = key => faces[key] || (faces[key] = World3D.faceTex(key, 256));
  // 한 번 쓰고 버리는 자원은 TMP에 기록해 두었다가 지울 때 해제
  const TMP = new Set();
  const tmp = x => { TMP.add(x); return x; };
  function release(root) {
    root.traverse(o => {
      if (o.geometry && TMP.has(o.geometry)) { o.geometry.dispose(); TMP.delete(o.geometry); }
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) {
        if (!TMP.has(m)) continue;
        if (m.map && TMP.has(m.map)) { m.map.dispose(); TMP.delete(m.map); }
        m.dispose(); TMP.delete(m);
      }
    });
  }
  const BC = {};
  const bmat = c => BC[c] || (BC[c] = new THREE.MeshBasicMaterial({ color: c }));
  const GC = {};
  const gcache = (k, f) => GC[k] || (GC[k] = f());
  let view = null;
  let GE = null, glowTex = null;
  function initGeo() {
    GE = { sph: new THREE.SphereGeometry(1, 18, 12), cone: new THREE.ConeGeometry(1, 1, 14), cyl: new THREE.CylinderGeometry(1, 1, 1, 16), box: new THREE.BoxGeometry(1, 1, 1) };
    glowTex = World3D.glowTexture();
  }
  function mesh(geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    return o;
  }

  // ---------- 캐릭터 만들기 ----------
  const HM = Human, clamp = HM.clamp, sm = HM.sm;
  const goldMat = () => gcache('crownMat', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.26, envMapIntensity: 1.4, emissive: '#7a5200', emissiveIntensity: 0.12 }));
  const plainMat = () => gcache('leafM', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
  const NOHAIR = new Set(['nose']);
  function make(o = {}) {
    if (!GE) initGeo();
    const s = o.scale || 1, acc = (o.acc || []).slice(), key = HM.faceKey(o.key || 'player'), HS = o.headScale || 1, nose = acc.includes('nose');
    const root = new THREE.Group(); root.userData.actor = true;
    const body = new THREE.Group(); body.scale.setScalar(s); root.add(body);
    const grip = (acc.some(k => k === 'mic' || k === 'gun' || k === 'brush') ? 'R' : '') + (acc.some(k => k === 'money') ? 'L' : '');
    const look = Object.assign({ top: 'long', skin: HM.skinOf(key), grip }, o);
    const mat0 = HM.bodyMat(HM.outfitTex(look, small)), [B, sk] = HM.skeleton();
    const mb = new THREE.SkinnedMesh(HM.bodyGeo(look), mat0); mb.add(B[0]); mb.bind(sk, new THREE.Matrix4()); mb.castShadow = true; mb.receiveShadow = true; body.add(mb);
    const gi = look.top === 'gi' ? new THREE.SkinnedMesh(HM.giGeo(), HM.giMat()) : null; if (gi) { gi.bind(sk, new THREE.Matrix4()); gi.castShadow = gi.receiveShadow = true; gi.frustumCulled = false; mb.add(gi); }
    const bone = n => B[HM.BI[n]];
    const head = new THREE.Group(); head.scale.setScalar(HS); bone('head').add(head);
    const hm = HM.headMat(HM.faceTex(key)), fm = new THREE.Mesh(HM.headGeo(key), hm); fm.castShadow = true; fm.receiveShadow = true; head.add(fm);
    const hair = new THREE.Mesh(HM.hairGeo(HM.hairStyle(key), true), HM.hairMat(HM.hairColor(key))), cap = new THREE.Mesh(HM.capGeo(HM.hairStyle(key)), hair.material); cap.castShadow = true; hair.receiveShadow = true; const spec = new THREE.Mesh(HM.glassGeo ? (typeof FACES !== 'undefined' ? HM.glassGeo(true) : new THREE.BufferGeometry()) : undefined, HM.glassMat()); spec.visible = HM.isMung(key); head.add(hair, cap, spec);
    const a = { root, body, mb, bone, B, sk, head, fm, hm, hair, cap, spec, shirt: mat0, key: o.key || 'player', fkey: key, s, phase: Math.random() * 6, mv: 0, jp: 0, sp: 0, seed: Math.random() * 10, lite: true, ry: 0, look: 0, lookX: 0,
      tint: new THREE.Color(1, 1, 1), acc: {}, headY: (HM.D.neck + 8.4 * HM.HK * HS) * s, headR: 0.2 * HS * s };
    if (gi) { a.gi = gi; hm.roughness = 0.42; mat0.roughness = 0.6; }
    if (HM.kindOf(key) === 'doll') addDoll(a);
    if (nose) { fm.visible = hair.visible = cap.visible = spec.visible = false; }
    if (acc.includes('hat') || acc.includes('nightcap') || acc.includes('beret')) hair.visible = false; // 모자 속 머리는 두피만
    for (const k of acc) addAcc(a, k, look);
    scene.add(root);
    return a;
  }
  function addDoll(a) { if (a.acc.spec) return; const m = new THREE.Mesh(HM.specGeo(), HM.partMat()); m.castShadow = true; a.head.add(m); a.acc.spec = m; }
  function addAcc(a, k, o) {
    const put = (bn, geo, m, x = 0, y = 0, z = 0) => { const e = new THREE.Mesh(geo, m); e.position.set(x, y, z); e.castShadow = true; e.receiveShadow = true; (bn === 'head' ? a.head : a.bone(bn)).add(e); return e; };
    switch (k) {
      case 'wings': a.acc.wings = [1, -1].map(sg => { const g = new THREE.Group(); g.position.set(sg * 0.07, 0.24, -0.12); g.scale.set(sg, 1, 1); const w = new THREE.Mesh(HM.wingGeo(), HM.partMat()); w.castShadow = true; g.add(w); a.bone('chest').add(g); return g; }); break;
      case 'beard': a.acc.beard = put('head', HM.beardGeo(), HM.hairMat('#e9e7e1')); break;
      case 'cloud': { const c = put('hips', HM.cloudGeo(), HM.partMat(), 0, -0.95, 0); a.acc.cloud = c; break; }
      case 'halo': { const h = new THREE.Mesh(gcache('halo', () => new THREE.TorusGeometry(0.17, 0.016, 10, 40)), bmat('#ffe066')); h.rotation.x = Math.PI / 2; h.position.y = 0.5; a.head.add(h); const g = glow('#ffd43b', 0.9, 0.35); g.position.y = 0.5; a.head.add(g); a.acc.halo = h; break; }
      case 'aura': {
        const ac = o.auraColor || '#ffd43b', m = gcache('auraM' + ac, () => new THREE.MeshBasicMaterial({ color: ac, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const r = new THREE.Mesh(gcache('auraRing', () => new THREE.RingGeometry(0.6, 0.9, 32)), m); r.rotation.x = -Math.PI / 2; r.position.y = 0.05; a.body.add(r); a.acc.aura = r; break;
      }
      case 'nose': { const n = new THREE.Mesh(gcache('noseAcc', () => World3D.noseGeo('#e3ab88', '#5a2e22', 0.42)), World3D.AMAT); n.position.set(0, -0.14, 0.02); n.castShadow = true; a.head.add(n); a.acc.nose = n; break; }
      default: { const [bn, geo, kind] = HM.accOf(k, o); if (!bn) break; a.acc[k] = put(bn, geo, kind === 'gold' ? goldMat() : kind === 'hairy' ? HM.hairMat(HM.hairColor(a.fkey)) : kind === 'leaf' ? plainMat() : HM.partMat()); }
    }
  }
  function setFace(a, key) {
    if (a.key === key) return;
    a.key = key; key = HM.faceKey(key); if (a.fkey === key) return; a.fkey = key;
    a.fm.geometry = HM.headGeo(key); a.hm.map = a.hm.emissiveMap = HM.faceTex(key);
    if (a.spec) a.spec.visible = HM.isMung(key); const st = HM.hairStyle(key); a.hair.geometry = HM.hairGeo(st, a.lite); a.cap.geometry = HM.capGeo(st, a.lite); a.hair.material = a.cap.material = HM.hairMat(HM.hairColor(key));
  }
  function setLight(l) { light = l; }
  const ease = k => 1 - Math.pow(1 - k, 3), damp = (v, t, r, dt) => v + (t - v) * (1 - Math.exp(-r * dt)), wrap = v => { v = (v + Math.PI) % (Math.PI * 2); return (v < 0 ? v + Math.PI * 2 : v) - Math.PI; };
  // 자세: 뼈마다 (x, y, z) 회전을 더해 가며 만든 뒤 한 번에 적용
  const Q = Array.from({ length: 15 }, () => [0, 0, 0]);
  function pose(a, dt, o) {
    const t = o.t || 0, I = HM.BI, D = HM.D; for (const q of Q) q[0] = q[1] = q[2] = 0;
    const add = (n, x = 0, y = 0, z = 0) => { const q = Q[I[n]]; q[0] += x; q[1] += y; q[2] += z; };
    a.mv = damp(a.mv, o.moving ? 1 : 0, 11, dt); a.sp = damp(a.sp, o.moving ? clamp(o.speed || 0, 0.25, 1.5) : 0, 8, dt); a.jp = damp(a.jp, o.jump > 0.05 ? 1 : 0, 14, dt);
    a.phase += dt * (3.6 + a.sp * 8.4) * (o.moving ? 1 : 0.0);
    const m = a.mv, run = sm(0.45, 0.95, a.sp), ph = a.phase, sL = Math.sin(ph), sR = -sL, cL = Math.cos(ph), idle = 1 - m, br = Math.sin(t * 1.9 + a.seed);
    // 다리: 앞으로 뻗고 → 디디고 → 뒤로 밀고 → 무릎 접어 당겨 옴
    const A = lerp(0.5, 0.95, run) * m, kn = lerp(0.75, 1.55, run) * m;
    for (const [T, N, F, sn, cs] of [['thighL', 'shinL', 'footL', sL, cL], ['thighR', 'shinR', 'footR', sR, -cL]]) {
      const lift = Math.max(0, cs), pull = Math.max(0, cs * 0.8 - sn * 0.45);
      add(T, -sn * A - 0.12 * run * m - lift * 0.12 * m); add(N, 0.08 * m + pull * kn); add(F, -sn * 0.18 * m + Math.max(0, -sn) * 0.45 * m);
    }
    const aw = lerp(0.42, 0.95, run) * m, el = lerp(0.25, 1.35, run) * m;
    add('armL', sL * aw, 0, 0.1 + 0.05 * run * m); add('armR', sR * aw, 0, -0.1 - 0.05 * run * m); add('foreL', -el - Math.max(0, -sL) * 0.25 * m); add('foreR', -el - Math.max(0, -sR) * 0.25 * m);
    add('hips', 0.05 * m, sL * -0.12 * m, cL * 0.03 * m); add('chest', 0.05 * m + 0.13 * run * m, sL * 0.24 * m, 0);
    let hy = Math.abs(cL) * lerp(0.025, 0.06, run) * m - 0.03 * run * m, hx = 0, hz = 0;
    // 가만히: 숨쉬기 · 체중 옮기기
    const ws = Math.sin(t * 0.55 + a.seed * 3) * idle; add('chest', br * 0.012 * idle); add('armL', 0.03 * br * idle, 0, 0.03 * idle + 0.012 * br); add('armR', 0.03 * br * idle, 0, -0.03 * idle - 0.012 * br); add('foreL', -0.2 * idle); add('foreR', -0.2 * idle);
    hx += ws * 0.018; add('hips', 0, 0, -ws * 0.03); add('thighL', 0, 0, ws * 0.03 + 0.035); add('thighR', 0, 0, ws * 0.03 - 0.035); add('chest', 0, 0, ws * 0.035);
    if (a.acc.mic && !(o.swing >= 0)) { const k = 1 - 0.55 * m; add('armR', -0.25 * k, 0, -0.08 * k); add('foreR', -1.35 * k, 0.35 * k, 0); }
    if (a.acc.board || a.acc.palette || a.acc.money) { add('armL', -0.35, 0, 0.05); add('foreL', -1.0, -0.2, 0); }
    if (a.acc.brush) { add('armR', -0.35, 0, -0.1); add('foreR', -1.05 + Math.sin(t * 1.4) * 0.12, 0.2, 0); }
    if (a.acc.gun) { add('armR', -0.95, 0, 0.05); add('foreR', -0.4); }
    add('hips', (o.bow || 0) * 0.55); add('chest', (o.bow || 0) * 0.55 + (o.lean || 0) * 0.7); add('hips', (o.lean || 0) * 0.35); if (o.bow) { add('thighL', -(o.bow) * 0.55); add('thighR', -(o.bow) * 0.55); hz -= o.bow * 0.09; add('armL', o.bow * 0.25); add('armR', o.bow * 0.25); }
    // 공중
    if (a.jp > 0.01) { const j = a.jp; add('thighL', -0.95 * j); add('shinL', 1.15 * j); add('thighR', 0.1 * j); add('shinR', 0.65 * j); add('armL', -0.5 * j, 0, 0.75 * j); add('foreL', -0.5 * j); if (!(o.swing >= 0)) { add('armR', -0.5 * j, 0, -0.75 * j); } add('footL', 0.35 * j); add('footR', 0.45 * j); }
    // 휘두르기: 뒤로 젖혔다가 몸통을 돌리며 내려침
    if (o.swing != null && o.swing >= 0) {
      const k = clamp(o.swing, 0, 1), w = sm(0, 0.18, k) * (1 - sm(0.2, 0.42, k)), h = ease(clamp((k - 0.18) / 0.45, 0, 1)), e = 1 - sm(0.72, 1, k);
      const qa = Q[I.armR], qf = Q[I.foreR], kd = o.kind || 0; void w;
      // 세 번 이어 치기: 0 대각선 내려치기 · 1 되받아 휘두르기 · 2 두 손으로 크게 내려찍기
      const W = [[-2.75, -0.45, -1.1, -0.18, -0.62], [-1.25, 0.75, -1.2, 0.05, 0.72], [-3.25, -0.12, -0.9, -0.36, -0.12]][kd], Z = [[-0.55, 0.42, -0.18, 0.3, 0.68], [-1.35, -1.3, -0.12, 0.05, -0.66], [-0.35, 0.12, -0.1, 0.62, 0.05]][kd];
      qa[0] = lerp(qa[0], lerp(W[0], Z[0], h), e); qa[2] = lerp(qa[2], lerp(W[1], Z[1], h), e); qa[1] = lerp(qa[1], 0, e); qf[0] = lerp(qf[0], lerp(W[2], Z[2], h), e); qf[1] = lerp(qf[1], 0, e);
      add('chest', lerp(W[3], Z[3], h) * e, lerp(W[4], Z[4], h) * e); add('hips', 0, lerp(W[4], Z[4], h) * 0.38 * e);
      if (kd === 2) { const la = Q[I.armL], lf = Q[I.foreL]; la[0] = lerp(la[0], lerp(-3.2, -0.45, h), e); la[2] = lerp(la[2], lerp(0.1, -0.25, h), e); lf[0] = lerp(lf[0], lerp(-0.9, -0.35, h), e); hy += Math.sin(clamp(k / 0.45, 0, 1) * Math.PI) * 0.22; hy -= 0.12 * h * e; add('thighL', -0.75 * h * e); add('shinL', 0.8 * h * e); add('thighR', 0.45 * h * e); add('shinR', 0.35 * h * e); }
      else { add('armL', 0.35 * h * e, 0, 0.35 * e); add('foreL', -0.7 * e); add('thighL', -0.5 * h * e * (1 - m)); add('shinL', 0.42 * h * e * (1 - m)); add('thighR', 0.35 * h * e * (1 - m)); hy -= 0.05 * h * e; }
      hz += 0.06 * h * e;
    }
    if (o.crouch) { const q = o.crouch; hy -= 0.3 * q; add('thighL', -1.25 * q, 0, 0.12 * q); add('thighR', -1.25 * q, 0, -0.12 * q); add('shinL', 1.95 * q); add('shinR', 1.95 * q); add('hips', 0.3 * q); add('chest', 0.3 * q); add('head', -0.45 * q); add('armL', 0.85 * q, 0, 0.2 * q); add('armR', 0.85 * q, 0, -0.2 * q); }
    // 떨어지는 중 · 바닥에 엎어짐(1 → 0 으로 일어남) · 팔 빙빙(갓파) · 손 흔들기
    if (o.fall) { const q = Math.sin(t * 9 + a.seed), c = Math.cos(t * 7.3); add('hips', 1.15 + 0.12 * c, 0, 0.12 * q); add('chest', -0.25); add('head', -0.55); add('armL', -0.2 + 0.35 * q, 0, 1.75 + 0.35 * c); add('armR', -0.2 - 0.35 * c, 0, -1.75 + 0.35 * q); add('foreL', -0.5 + 0.3 * c); add('foreR', -0.5 - 0.3 * q); add('thighL', 0.25 + 0.3 * q, 0, 0.35); add('thighR', 0.25 - 0.3 * q, 0, -0.35); add('shinL', 0.7 + 0.3 * c); add('shinR', 0.7 - 0.3 * c); }
    if (o.crash > 0.001) { const q = o.crash, up = 4 * q * (1 - q); hy -= (D.hip - 0.15) * q + 0.1 * up; add('hips', 1.5 * q + 0.25 * up); add('chest', 0.05 * q + 0.3 * up); add('head', -0.1 * q, 0.75 * q); add('armL', -0.35 * q - 1.3 * up, 0, 1.55 * q); add('armR', -0.35 * q - 1.3 * up, 0, -1.55 * q); add('foreL', -0.9 * q); add('foreR', -0.9 * q); add('thighL', 0.02 - 1.55 * up, 0, 0.28 * q); add('thighR', 0.02 - 0.4 * up, 0, -0.28 * q); add('shinL', 0.1 + 1.6 * up); add('shinR', 0.1 + 1.1 * up); add('footL', 0.7 * q); add('footR', 0.7 * q); }
    if (o.mill) { const w2 = t * 13; Q[I.armL].splice(0, 3, w2 % 6.2832, 0, 0.5); Q[I.armR].splice(0, 3, (w2 + Math.PI) % 6.2832, 0, -0.5); Q[I.foreL][0] = -0.5; Q[I.foreR][0] = -0.5; add('chest', 0.12 + Math.sin(w2) * 0.06, Math.sin(w2) * 0.2); add('thighL', -1.0, 0, 0.35); add('thighR', -0.8, 0, -0.35); add('shinL', 1.35); add('shinR', 1.2); add('head', 0, 0, Math.sin(w2 * 0.5) * 0.15); }
    if (o.wave) { const q = Math.sin(t * 8); Q[I.armR].splice(0, 3, -0.15, 0, -2.45); Q[I.foreR].splice(0, 3, -0.35, 0, -0.35 + q * 0.42); add('chest', 0, 0, 0.06); add('head', 0, 0, -0.08); }
    if (o.dance) { const b = t * 7.5, q = Math.sin(b), c = Math.sin(b * 0.5); hx += q * 0.07; hy += -0.05 + Math.abs(Math.cos(b)) * 0.05; add('hips', 0, c * 0.35, q * 0.16); add('chest', 0, -c * 0.3, -q * 0.24); add('armL', -0.4 - 0.5 * Math.max(0, q), 0, 1.5 + q * 0.9); add('armR', -0.4 - 0.5 * Math.max(0, -q), 0, -1.5 + q * 0.9); add('foreL', -1.2 + q * 0.5); add('foreR', -1.2 - q * 0.5); add('thighL', -0.35 - 0.35 * q, 0, 0.12); add('shinL', 0.65 + 0.55 * q); add('thighR', -0.35 + 0.35 * q, 0, -0.12); add('shinR', 0.65 - 0.55 * q); add('head', 0, 0, q * 0.2); }
    if (o.cheer) { const q = Math.sin(t * 10) * 0.12; add('armL', -0.25, 0, 2.55 + q); add('armR', -0.25, 0, -2.55 - q); add('foreL', -0.35); add('foreR', -0.35); add('chest', -0.1); hy += Math.abs(Math.sin(t * 5)) * 0.04; }
    if (o.slump) { add('chest', 0.42); add('hips', 0.08); add('head', 0.35); add('armL', -0.28); add('armR', -0.28); hy -= 0.02; }
    if (o.play) { add('armL', -0.62, 0, 0.5); add('foreL', -1.25, 0.3, 0); add('armR', -0.3, 0, -0.42); add('foreR', -1.25 + Math.sin(t * 12) * 0.2, 0.75, 0); add('chest', 0.05, 0, Math.sin(t * 2.4) * 0.05); add('head', 0.06, 0, Math.sin(t * 2.4 + 0.6) * 0.08); }
    if (o.float) { const q = Math.sin(t * 0.9 + a.seed); hy += q * 0.14; add('hips', 0.1 + q * 0.05, 0, Math.sin(t * 0.6 + a.seed) * 0.12); add('thighL', -0.35 + q * 0.12); add('thighR', -0.12 - q * 0.1); add('shinL', 0.6); add('shinR', 0.35 + q * 0.1); add('footL', 0.6); add('footR', 0.6); add('armL', -0.2, 0, 0.75 + q * 0.12); add('armR', -0.2, 0, -0.75 - q * 0.12); add('foreL', -0.35); add('foreR', -0.35); add('head', 0.18); }
    if (o.sit) { hy -= 0.42 * o.sit; add('thighL', -1.5 * o.sit); add('thighR', -1.5 * o.sit); add('shinL', 1.5 * o.sit); add('shinR', 1.5 * o.sit); }
    if (a.acc.cloud) { hy += Math.sin(t * 1.6 + a.seed) * 0.05; const q = Q[I.thighL], r = Q[I.thighR]; q[0] = -1.45; r[0] = -1.35; q[2] = 0.35; r[2] = -0.35; Q[I.shinL][0] = 1.7; Q[I.shinR][0] = 1.6; hy -= 0.08; }
    if (o.hit > 0) { add('chest', -0.32); add('head', -0.25); add('armL', 0, 0, 0.35); add('armR', 0, 0, -0.35); }
    // 시선: 카메라 쪽을 봄 (목이 돌아가는 만큼만)
    if (view) {
      const dx = view.position.x - a.root.position.x, dz = view.position.z - a.root.position.z, dl = Math.hypot(dx, dz), yaw = wrap(Math.atan2(dx, dz) - a.root.rotation.y), lim = o.noLook ? 0 : 1.05;
      const want = Math.abs(yaw) < 2.3 && !o.bow ? clamp(yaw, -lim, lim) * (o.moving ? 0.6 : 0.85) : 0; a.look = damp(a.look, want, 6, dt);
      const el2 = Math.atan2(view.position.y - (a.root.position.y + a.headY * a.root.scale.y), dl); a.lookX = damp(a.lookX, want ? clamp(-el2, -0.45, 0.35) * 0.6 : 0, 6, dt);
      add('head', a.lookX - Q[I.chest][0] * 0.6 - Q[I.hips][0] * 0.5, a.look - Q[I.chest][1] * 0.8, 0);
      const lite = small || dl > 9 + a.s * 9; if (lite !== a.lite) { a.lite = lite; a.hair.geometry = HM.hairGeo(HM.hairStyle(a.fkey), lite); }
      a.body.visible = dl < 130;
    }
    add('head', br * 0.01, 0, o.tilt || 0);
    for (let i = 0; i < 15; i++) a.B[i].rotation.set(Q[i][0], Q[i][1], Q[i][2]);
    a.B[0].position.set(hx, D.hip + hy, hz);
    // 색: 맞으면 붉게 · 상태별 물들이기
    const pulse = o.hurt > 0 ? 0.35 * Math.max(0, Math.sin(o.hurt * 40)) : 0, hit = o.hit > 0 ? 1 : pulse;
    a.hm.color.copy(a.tint); a.hm.emissive.setRGB(1 + hit * 5, 1 - hit * 0.5, 1 - hit * 0.5); a.hm.emissiveIntensity = 0.2 + hit * 0.12;
    if (!a.keepShirt) { if (hit > 0) a.shirt.emissive.setRGB(0.5 * hit, 0.03 * hit, 0.03 * hit); else a.shirt.emissive.setRGB(0, 0, 0); }
    if (o.alpha != null) { a.hm.opacity = a.shirt.opacity = o.alpha; a.hm.transparent = a.shirt.transparent = o.alpha < 1; }
    if (a.acc.wings) a.acc.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (0.55 + Math.sin(t * 3.4) * 0.35); w.rotation.z = (i ? -1 : 1) * Math.sin(t * 3.4 + 0.6) * 0.18; });
    if (a.acc.tail) { a.acc.tail.rotation.y = Math.sin(t * 2.2 + a.seed) * 0.35; a.acc.tail.rotation.x = 0.1 + Math.sin(t * 1.6) * 0.06; }
    if (a.acc.rtail) a.acc.rtail.rotation.y = Math.sin(t * 5 + a.seed) * 0.35;
    if (a.acc.cape) { a.acc.cape.rotation.x = 0.06 + 0.35 * m * a.sp + 0.5 * a.jp + Math.sin(t * 2.3) * 0.02 - Q[I.chest][0] * 0.6; }
    if (a.acc.cloud) a.acc.cloud.rotation.y = t * 0.5;
    if (a.acc.aura) { a.acc.aura.rotation.z = t; const sc = 1 + Math.sin(t * 4) * 0.12; a.acc.aura.scale.set(sc * 1.6, sc * 1.6, 1); }
    if (a.acc.halo) a.acc.halo.position.y = 0.5 + Math.sin(t * 2) * 0.012;
  }
  function dispose(a) {
    scene.remove(a.root);
    a.hm.dispose(); a.shirt.dispose(); a.sk.dispose(); if (a.gi) a.gi.material.dispose();
    release(a.root);
  }
  function setView(cam) { view = cam; }

  // ---------- 효과 ----------
  const P_MAX = 900;
  let pMesh = null;
  const parts = [];
  const fxList = [];
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  const glowMat = {};
  function glow(color, size, op = 0.9) {
    const k = color + op;
    const m = glowMat[k] || (glowMat[k] = new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op }));
    const s = new THREE.Sprite(m); s.scale.set(size, size, 1);
    return s;
  }
  function initFx(sc, mobile) {
    scene = sc; small = !!mobile;
    if (!GE) initGeo();
    const pg = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); pg.index = q.index; pg.setAttribute('position', q.attributes.position); pg.setAttribute('uv', q.attributes.uv);
    for (const n of ['iP', 'iC', 'iK', 'iV']) { const at = new THREE.InstancedBufferAttribute(new Float32Array(P_MAX * 4), 4); at.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(n, at); }
    pg.instanceCount = 0;
    pMesh = new THREE.Mesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uL: { value: 1 } },
      vertexShader: `attribute vec4 iP, iC, iK, iV; varying vec2 vU; varying vec4 vC; varying vec2 vK;
        void main(){ vU = uv - 0.5; vC = iC; vK = iK.yz; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); vec2 q = position.xy; float c = cos(iK.x), s = sin(iK.x);
          if (iK.y > 0.5) { vec2 v = (viewMatrix * vec4(iV.xyz, 0.0)).xy; float l = length(v); vec2 d = l > 0.01 ? v / l : vec2(0.0, 1.0); q = d * q.y * (1.0 + l * 0.22) + vec2(-d.y, d.x) * q.x * 0.5; }
          else q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); mv.xy += q * iP.w; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uL; varying vec2 vU; varying vec4 vC; varying vec2 vK;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.7, 78.2))) * 43758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float d = length(vU) * 2.0; if (d > 1.0) discard; vec3 c; float a;
          if (vK.x > 0.5) { float k = exp(-d * d * 5.0) + exp(-d * d * 28.0) * 1.6; c = vC.rgb * k * 3.2 * vC.a; a = 0.0; }
          else { float n = ns(vU * 4.0 + vK.y) * 0.6 + ns(vU * 9.0 + vK.y * 2.0) * 0.4; a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.7) * vC.a * 0.75; c = vC.rgb * uL * (0.65 + 0.5 * (vU.y + 0.5) + 0.25 * n) * a; }
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }` }));
    pMesh.frustumCulled = false; pMesh.renderOrder = 6; pMesh.userData.noCol = pMesh.userData.keep = true;
    scene.add(pMesh);
  }
  const DUST = new Set(['#d9c6a5', '#e9dcc0', '#8fd13c']);
  function burst(x, y, z, color, n = 10, spd = 5, size = 0.16, o = {}) {
    _c.set(color); const dust = o.dust != null ? o.dust : o.grav === 0 || o.flat || DUST.has(color);
    for (let i = 0; i < n && parts.length < P_MAX; i++) {
      const a = Math.random() * Math.PI * 2, el = (o.flat ? 0.1 : 0.2 + Math.random() * 0.9), sp = spd * (0.4 + Math.random() * 0.8);
      parts.push({ x, y, z, vx: Math.cos(a) * sp * Math.cos(el), vy: Math.sin(el) * sp * (o.up || 1), vz: Math.sin(a) * sp * Math.cos(el), t: 0, max: (o.life || 0.5) * (0.6 + Math.random() * 0.8),
        kind: dust ? 0 : 1, size: size * (dust ? 3.6 : 1.5) * (0.6 + Math.random() * 0.8), r: _c.r, g: _c.g, b: _c.b, grav: o.grav != null ? o.grav : 9, rot: Math.random() * 6 });
    }
  }
  function add(obj, life, upd) { scene.add(obj); const f = { obj, t: 0, life, upd }; fxList.push(f); return f; }
  function ring(x, y, z, r, color, life = 0.45) {
    const m = tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const o = new THREE.Mesh(gcache('ring', () => new THREE.RingGeometry(0.85, 1, 40)), m);
    o.rotation.x = -Math.PI / 2; o.position.set(x, y + 0.08, z);
    add(o, life, (f, k) => { const s = 0.3 + k * r; o.scale.set(s, s, 1); m.opacity = 0.8 * (1 - k); });
  }
  function shock(x, y, z, r, life, color = '#ffe8cc') {
    const g = new THREE.Group();
    const m1 = tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const m2 = tmp(m1.clone()); m2.opacity = 0.35;
    const flat = new THREE.Mesh(gcache('shockRing', () => new THREE.RingGeometry(0.93, 1, 64)), m1); flat.rotation.x = -Math.PI / 2; flat.position.y = 0.1;
    const wall = new THREE.Mesh(gcache('shockWall', () => new THREE.CylinderGeometry(1, 1, 0.7, 64, 1, true)), m2); wall.position.y = 0.35;
    g.add(flat, wall); g.position.set(x, y, z);
    add(g, life, (f, k) => { const s = 0.3 + k * r; flat.scale.set(s, s, 1); wall.scale.set(s, 1, s); m1.opacity = 0.85 * (1 - k * 0.7); m2.opacity = 0.35 * (1 - k); });
  }
  const arcGeo = () => gcache('arc', () => {
    const N = 40, P = [], C = [], I = []; for (let i = 0; i <= N; i++) { const u = i / N, a = -1.45 + u * 2.6, w = Math.pow(u, 0.8) * (1 - Math.pow(u, 14)); for (let j = 0; j < 4; j++) { const r = [1 - 0.42 * w, 1 - 0.16 * w, 1 - 0.02 * w, 1 + 0.03 * w][j], v = [0, 0.55, 1, 0][j] * Math.pow(u, 1.6); P.push(Math.cos(a) * r, Math.sin(a) * r, 0); C.push(v, v, v); } if (i < N) for (let j = 0; j < 3; j++) { const b = i * 4 + j; I.push(b, b + 1, b + 4, b + 1, b + 5, b + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  });
  // kind: 0 오른쪽 위 → 왼쪽 아래, 1 되돌려 치기, 2 위에서 아래로
  function swing(x, y, z, ang, reach, kind = 0) {
    const m = tmp(new THREE.MeshBasicMaterial({ color: kind === 2 ? '#ffe9b0' : '#e8f4ff', vertexColors: true, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const o = new THREE.Mesh(arcGeo(), m), g = new THREE.Group(); g.add(o); g.position.set(x, y, z); g.rotation.order = 'YXZ';
    g.rotation.y = -ang; const t = new THREE.Group(); g.add(t); t.add(o);
    if (kind === 2) { t.rotation.x = 0; o.rotation.z = 0; t.scale.y = -1; } else { t.rotation.set(-Math.PI / 2 + (kind ? 0.12 : -0.3), 0, 0); if (kind) t.scale.y = -1; }
    add(g, kind === 2 ? 0.3 : 0.24, (f, k) => { const e = 1 - Math.pow(1 - k, 2.2); o.rotation.z = lerp(-0.9, 0.55, e); m.opacity = 1.15 * (1 - k) * (1 - k); g.scale.setScalar(reach * (0.82 + e * 0.2)); });
  }
  function flash(x, y, z, color, size = 3, life = 0.25) {
    const s = glow(color, size, 1);
    s.material = tmp(s.material.clone());
    s.position.set(x, y, z);
    add(s, life, (f, k) => { s.material.opacity = 1 - k; const q = size * (1 + k); s.scale.set(q, q, 1); });
  }
  function update(dt) {
    let n = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t >= p.max) { parts.splice(i, 1); continue; }
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vx *= 0.97; p.vz *= 0.97;
    }
    const at = pMesh.geometry.attributes, A = at.iP.array, C = at.iC.array, K = at.iK.array, Ve = at.iV.array;
    for (const p of parts) {
      const u = p.t / p.max, o = n * 4, d = p.kind === 0;
      A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = d ? p.size * (0.55 + u * 0.9) : p.size * (1 - u * 0.75);
      C[o] = p.r; C[o + 1] = p.g; C[o + 2] = p.b; C[o + 3] = d ? Math.min(1, u * 8) * (1 - u) * (1 - u * 0.3) : 1 - u * u;
      K[o] = p.rot + p.t * 0.8; K[o + 1] = p.kind; K[o + 2] = p.rot * 5; Ve[o] = p.vx; Ve[o + 1] = p.vy; Ve[o + 2] = p.vz;
      n++;
    }
    pMesh.geometry.instanceCount = n; pMesh.visible = n > 0;
    if (n) for (const q in at) if (at[q].isInstancedBufferAttribute) { at[q].updateRange.count = n * 4; at[q].needsUpdate = true; }
    pMesh.material.uniforms.uL.value = 0.25 + 1.6 * Math.max(0, light - 0.45);
    for (let i = fxList.length - 1; i >= 0; i--) {
      const f = fxList[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.life);
      if (f.upd) f.upd(f, k, dt);
      if (f.t >= f.life) { scene.remove(f.obj); release(f.obj); fxList.splice(i, 1); }
    }
  }

  // 투사체
  const SH = {};
  function noteTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.font = '700 52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = '#1c3d6b'; g.strokeText('♪', 32, 34); g.fillStyle = '#a5d8ff'; g.fillText('♪', 32, 34);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }
  function wonTex() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 32;
    const g = c.getContext('2d'); g.fillStyle = '#69db7c'; g.fillRect(0, 0, 64, 32); g.strokeStyle = '#2b8a3e'; g.lineWidth = 3; g.strokeRect(2, 2, 60, 28);
    g.fillStyle = '#2b8a3e'; g.font = '900 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('₩', 32, 17);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }
  function shot(kind) {
    if (!SH.ready) {
      SH.ready = true;
      SH.note = new THREE.SpriteMaterial({ map: noteTex(), transparent: true });
      SH.money = new THREE.MeshStandardMaterial({ map: wonTex(), roughness: 0.7 });
      SH.nose = World3D.noseGeo('#f0b494', '#5a2e22', 0.2);
    }
    const g = new THREE.Group();
    switch (kind) {
      case 'bullet': g.add(mesh(GE.sph, bmat('#ffe066'), 0, 0, 0, 0.13, 0.13, 0.13)); g.add(glow('#ffb703', 0.9)); break;
      case 'money': { const m = mesh(GE.box, SH.money, 0, 0, 0, 0.55, 0.03, 0.28); g.add(m); g.userData.spin = m; break; }
      case 'nose': { const m = new THREE.Mesh(SH.nose, World3D.AMAT); m.position.y = -0.3; m.castShadow = true; g.add(m); g.userData.spin = m; break; }
      case 'snow': g.add(mesh(GE.sph, mat('#ffffff', { emissive: '#bfe3ff', emissiveIntensity: 0.4 }), 0, 0, 0, 0.32, 0.32, 0.32)); break;
      case 'fire': g.add(mesh(GE.sph, bmat('#ffe8a3'), 0, 0, 0, 0.18, 0.18, 0.18)); g.add(glow('#ff7b1c', 1.4)); break;
      case 'pout': g.add(mesh(GE.sph, mat('#f783ac', { emissive: '#a61e4d', emissiveIntensity: 0.3 }), 0, 0, 0, 0.38, 0.2, 0.28)); g.add(mesh(GE.box, mat('#c2255c'), 0, 0, 0.2, 0.5, 0.03, 0.03)); break;
      case 'poop': g.add(mesh(GE.sph, mat('#8d6e3f'), 0, 0, 0, 0.32, 0.2, 0.32)); g.add(mesh(GE.sph, mat('#9c7b49'), 0, 0.15, 0, 0.22, 0.15, 0.22)); g.add(mesh(GE.cone, mat('#8d6e3f'), 0, 0.32, 0, 0.12, 0.2, 0.12)); break;
      case 'jar': { // 지누텔라 병
        const o = new THREE.Group(), L = P => new THREE.LatheGeometry(P.map(q => new THREE.Vector2(q[0], q[1])), 20);
        o.add(mesh(gcache('jarB', () => L([[0.001, -0.2], [0.15, -0.2], [0.185, -0.15], [0.185, 0.1], [0.14, 0.18], [0.001, 0.18]])), mat('#4a2611', { roughness: 0.3 }), 0, 0, 0, 1, 1, 1));
        o.add(mesh(gcache('jarC', () => L([[0.001, 0.17], [0.16, 0.17], [0.16, 0.25], [0.15, 0.27], [0.001, 0.27]])), mat('#f7f5ee'), 0, 0, 0, 1, 1, 1)); o.add(mesh(gcache('jarL', () => new THREE.CylinderGeometry(0.189, 0.189, 0.15, 20, 1, true)), mat('#fbf6e9'), 0, -0.03, 0, 1, 1, 1)); o.add(mesh(gcache('jarT', () => new THREE.CylinderGeometry(0.191, 0.191, 0.05, 20, 1, true)), mat('#c0301f'), 0, -0.03, 0, 1, 1, 1));
        g.add(o); g.userData.spin = o; break; }
      case 'note': { const s = new THREE.Sprite(SH.note); s.scale.set(0.8, 0.8, 1); g.add(s); g.add(glow('#74c0fc', 1.0, 0.6)); break; }
      default: g.add(mesh(GE.sph, bmat('#f3d9fa'), 0, 0, 0, 0.15, 0.15, 0.15)); g.add(glow('#cc5de8', 1.2)); break;
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    scene.add(g);
    return g;
  }
  function remove(o) { if (o) { scene.remove(o); release(o); } }

  // 바닥 예고
  const discGeo = new THREE.CircleGeometry(1, 48);
  function tele(x, y, z, r, color) {
    const g = new THREE.Group();
    const m1 = tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const m2 = tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    const base = new THREE.Mesh(discGeo, m1); base.rotation.x = -Math.PI / 2; base.scale.set(r, r, 1);
    const fill = new THREE.Mesh(discGeo, m2); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.01;
    const edge = new THREE.Mesh(tmp(new THREE.RingGeometry(r * 0.95, r, 48)), tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })));
    edge.rotation.x = -Math.PI / 2; edge.position.y = 0.02;
    g.add(base, fill, edge);
    g.position.set(x, y + 0.08, z);
    scene.add(g);
    return { g, set(k) { const s = Math.max(0.01, r * k); fill.scale.set(s, s, 1); m1.opacity = 0.18 + k * 0.15; } };
  }
  function beamTele(x, y, z, ang, len, w) {
    const m = tmp(new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
    const o = new THREE.Mesh(gcache('plane', () => new THREE.PlaneGeometry(1, 1)), m);
    o.rotation.order = 'YXZ'; o.rotation.set(-Math.PI / 2, -ang, 0); o.scale.set(len, w, 1);
    o.position.set(x + Math.cos(ang) * len / 2, y + 0.1, z + Math.sin(ang) * len / 2);
    scene.add(o);
    return { o, m, set(k) { m.opacity = 0.12 + k * 0.3; }, fire() {
      m.color.set('#fff3bf'); m.opacity = 0.95; m.blending = THREE.AdditiveBlending;
      const col = new THREE.Mesh(GE.box, tmp(new THREE.MeshBasicMaterial({ color: '#ffd8a8', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })));
      col.rotation.y = -ang; col.position.set(o.position.x, y + 0.9, o.position.z); col.scale.set(len, 1.6, w * 0.7);
      add(col, 0.3, (f, k) => { col.material.opacity = 0.7 * (1 - k); col.scale.y = 1.6 * (1 + k); });
    } };
  }
  function hazard(x, y, z, r, col, emi) {
    const m = tmp(new THREE.MeshStandardMaterial({ color: col || '#8fd13c', transparent: true, opacity: 0.6, roughness: 0.2, emissive: emi || '#4c8a10', emissiveIntensity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    const o = new THREE.Mesh(discGeo, m); o.rotation.x = -Math.PI / 2; o.scale.set(r, r, 1); o.position.set(x, y + 0.07, z);
    scene.add(o);
    return o;
  }
  // 레이저 · 오라
  function laser() {
    const g = new THREE.Group();
    const core = new THREE.Mesh(gcache('lzCore', () => new THREE.CylinderGeometry(0.18, 0.18, 1, 10, 1, true)), tmp(new THREE.MeshBasicMaterial({ color: '#f4fff4', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })));
    const outer = new THREE.Mesh(gcache('lzOuter', () => new THREE.CylinderGeometry(0.55, 0.55, 1, 12, 1, true)), tmp(new THREE.MeshBasicMaterial({ color: '#51ff7a', transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    core.rotation.x = outer.rotation.x = Math.PI / 2;
    g.add(core, outer);
    const tip = glow('#7dff9a', 2.6, 1); g.add(tip);
    scene.add(g);
    return { g, set(x, y, z, ang, L, t) {
      g.position.set(x, y, z); g.rotation.y = -ang + Math.PI / 2;
      core.scale.set(1 + Math.sin(t * 60) * 0.2, L, 1 + Math.sin(t * 60) * 0.2); core.position.z = L / 2;
      outer.scale.set(1 + Math.sin(t * 40) * 0.15, L, 1 + Math.sin(t * 40) * 0.15); outer.position.z = L / 2;
      tip.position.z = 0.2;
    } };
  }
  function aura(color, r) {
    const g = new THREE.Group();
    const wall = new THREE.Mesh(gcache('auWall', () => new THREE.CylinderGeometry(1, 1, 1.8, 40, 1, true)), tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    wall.position.y = 0.9; wall.scale.set(r, 1, r);
    const floor = new THREE.Mesh(gcache('auFloor', () => new THREE.RingGeometry(0.15, 1, 40)), tmp(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.08; floor.scale.set(r, r, 1);
    g.add(wall, floor);
    scene.add(g);
    return g;
  }
  // 줍는 것
  function coin() {
    const g = new THREE.Group();
    const m = mesh(gcache('coin', () => new THREE.CylinderGeometry(0.24, 0.24, 0.07, 22)), mat('#ffd23f', { metalness: 0.18, roughness: 0.35, emissive: '#c98a00', emissiveIntensity: 0.55 }), 0, 0, 0, 1, 1, 1, Math.PI / 2, 0, 0);
    g.add(m); g.userData.spin = m;
    g.add(glow('#ffd43b', 0.9, 0.45));
    scene.add(g); return g;
  }
  function piece() {
    const g = new THREE.Group();
    const s = Park3D.chunk(1); s.scale.setScalar(0.62); s.position.y = 1.3; g.add(s);
    g.add(glow('#ffd43b', 3.2, 0.8)).position.y = 1.3;
    const beam = new THREE.Mesh(gcache('pieceB', () => new THREE.CylinderGeometry(0.5, 0.7, 16, 16, 1, true)), gcache('pieceBM', () => new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    beam.position.y = 8; g.add(beam);
    g.userData.bob = s;
    scene.add(g); return g;
  }
  function chicken() {
    const g = new THREE.Group();
    g.add(mesh(GE.sph, mat('#c46a2b'), 0, 0.35, 0, 0.3, 0.24, 0.24, 0, 0, 0.5));
    g.add(mesh(GE.cyl, mat('#fff4e6'), 0.3, 0.2, 0, 0.05, 0.3, 0.05, 0, 0, 1.0));
    g.add(mesh(GE.sph, mat('#fff4e6'), 0.45, 0.1, 0.05, 0.07, 0.07, 0.07));
    g.add(mesh(GE.sph, mat('#fff4e6'), 0.45, 0.1, -0.05, 0.07, 0.07, 0.07));
    g.add(glow('#ffa94d', 1.6, 0.5)).position.y = 0.35;
    scene.add(g); return g;
  }

  return {
    init: initFx, wear: (a, k) => addAcc(a, k, { top: 'long' }), make, setFace, pose, dispose, setLight, setView, burst, ring, shock, swing, flash, update, shot, remove, tele, beamTele, hazard, laser, aura, coin, piece, chicken, glow,
    get light() { return light; },
  };
})();

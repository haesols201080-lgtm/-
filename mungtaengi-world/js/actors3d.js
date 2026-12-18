'use strict';
// =====================================================================
//  캐릭터 (3D 몸 + 짤 얼굴) · 효과 (투사체 · 파티클 · 예고 · 레이저)
// =====================================================================
const Actors = (() => {
  let scene = null;
  const faces = {};
  const heads = new Set();
  let light = 1;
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
  let view = null, backTex = null;
  // 뒤통수 (카메라가 등 뒤에 있으면 짤 대신 머리카락이 보임)
  function makeBackTex() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), r = S / 2 - 6, cx = S / 2, cy = S / 2;
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
    g.fillStyle = '#f1c7a5'; g.fillRect(0, 0, S, S);
    const gr = g.createRadialGradient(cx, cy * 0.7, 6, cx, cy, r * 1.1);
    gr.addColorStop(0, '#4a372c'); gr.addColorStop(0.6, '#2e221c'); gr.addColorStop(1, '#1a1310');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(cx - r, cy + r * 0.45);
    g.quadraticCurveTo(cx - r * 0.5, cy + r * 0.78, cx, cy + r * 0.7); g.quadraticCurveTo(cx + r * 0.5, cy + r * 0.78, cx + r, cy + r * 0.45);
    g.lineTo(cx + r, cy - r); g.lineTo(cx - r, cy - r); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3;
    const wx = cx + 8, wy = cy - r * 0.38;
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2;
      g.beginPath(); g.moveTo(wx + Math.cos(a) * 6, wy + Math.sin(a) * 6);
      g.quadraticCurveTo(wx + Math.cos(a + 0.5) * r * 0.55, wy + Math.sin(a + 0.5) * r * 0.55, wx + Math.cos(a + 0.9) * r * 1.1, wy + Math.sin(a + 0.9) * r * 1.1);
      g.stroke();
    }
    g.fillStyle = '#e8b896';
    for (const sg of [-1, 1]) { g.beginPath(); g.ellipse(cx + sg * r * 0.97, cy + r * 0.12, r * 0.13, r * 0.2, 0, 0, 7); g.fill(); }
    g.restore();
    g.lineWidth = S * 0.035; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding;
    return t;
  }
  let GE = null, shadowOnly = null, glowTex = null;
  // 회전체: [반지름, 높이] 점들 → 매끈한 몸 부위. uv.y 는 높이 비례라 줄무늬가 고르게 감김
  function lathe(pts, seg, sz = 1) {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const p = g.attributes.position, uv = g.attributes.uv;
    let y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < p.count; i++) { y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); }
    for (let i = 0; i < p.count; i++) { uv.setY(i, (p.getY(i) - y0) / (y1 - y0)); p.setZ(i, p.getZ(i) * sz); }
    g.computeVertexNormals();
    return g;
  }
  // 둥근 끝 (반구 모양으로 닫음)
  const cap = (r, y, dir, n = 5) => Array.from({ length: n }, (_, k) => { const a = (k + 1) / (n + 1) * Math.PI / 2; return [Math.cos(a) * r, y + dir * Math.sin(a) * r * 0.8]; });
  function initGeo() {
    const t = (g, x, y, z) => { g.translate(x, y, z); return g; };
    const P = { ao: false, zfix: false, jitter: false, crease: 60 };
    const sph = new THREE.SphereGeometry(1, 12, 9);
    GE = {
      // 바지: 엉덩이는 둥글게, 무릎에서 살짝 좁아지고 밑단이 약간 벌어짐
      leg: lathe([[0, -0.47], [0.098, -0.47], [0.101, -0.44], [0.093, -0.4], [0.095, -0.27], [0.104, -0.12], [0.11, -0.02], ...cap(0.11, -0.02, 1), [0, 0.068]], 16),
      // 운동화: 둥근 발등 + 밝은 밑창 + 끈 (색은 꼭짓점 색으로, 신발 색마다 따로 만듦)
      shoe: null,
      // 몸통: 밑단 테두리, 가슴, 둥근 어깨, 목깃
      torso: lathe([[0, 0], [0.292, 0], [0.305, 0.025], [0.296, 0.06], [0.284, 0.16], [0.288, 0.3], [0.284, 0.4], [0.272, 0.47], [0.25, 0.525], [0.21, 0.568], [0.155, 0.6], [0.12, 0.616], [0.124, 0.632], [0.104, 0.646]], 26, 0.86),
      belly: t(new THREE.SphereGeometry(0.3, 22, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, 0.02, 0),
      // 팔: 어깨는 둥글게, 손목 쪽 소매 끝단
      arm: lathe([[0, -0.42], [0.07, -0.42], [0.074, -0.405], [0.07, -0.39], [0.066, -0.3], [0.072, -0.16], [0.079, -0.04], [0.08, 0], ...cap(0.08, 0, 1), [0, 0.065]], 14),
      handL: null, handR: null,
      neck: t(new THREE.CylinderGeometry(0.09, 0.1, 0.14, 12), 0, 0.64, 0),
      headSh: new THREE.SphereGeometry(0.45, 20, 14),
      sph: new THREE.SphereGeometry(1, 18, 12), cone: new THREE.ConeGeometry(1, 1, 14), cyl: new THREE.CylinderGeometry(1, 1, 1, 16), box: new THREE.BoxGeometry(1, 1, 1),
    };
    // 벙어리장갑 모양 손 + 엄지
    for (const [k, sg] of [['handL', -1], ['handR', 1]]) {
      GE[k] = World3D.B(P).add(sph, '#ffffff', 0, -0.465, 0, 0, 0, 0, 0.078, 0.098, 0.068)
        .add(sph, '#ffffff', -sg * 0.055, -0.44, 0.03, 0, 0, sg * 0.5, 0.032, 0.05, 0.032).geo();
    }
    GE.shoeFor = c => gcache('shoe' + c, () => World3D.B(P)
      .add(sph, c, 0, -0.505, 0.045, 0, 0, 0, 0.098, 0.075, 0.165)
      .add(sph, c, 0, -0.49, -0.035, 0, 0, 0, 0.09, 0.07, 0.1)
      .add(new THREE.CylinderGeometry(1, 1, 1, 14), '#eef0f2', 0, -0.548, 0.045, 0, 0, 0, 0.104, 0.04, 0.172)
      .add(new THREE.BoxGeometry(1, 1, 1), '#f8f9fa', 0, -0.445, 0.085, -0.55, 0, 0, 0.07, 0.014, 0.08).geo());
    shadowOnly = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    glowTex = World3D.glowTexture();
  }
  function stripeMat(base, stripe) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 16, 64);
    g.fillStyle = stripe; for (let k = 0; k < 4; k++) g.fillRect(0, k * 16 + 4, 16, 6);
    const t = tmp(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding;
    return tmp(new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
  }
  function mesh(geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    return o;
  }

  // ---------- 캐릭터 만들기 ----------
  function make(o = {}) {
    if (!GE) initGeo();
    const s = o.scale || 1;
    const root = new THREE.Group(); root.userData.actor = true;
    const body = new THREE.Group(); body.scale.setScalar(s); root.add(body);
    const shirt = o.stripes ? stripeMat(o.shirt || '#f8f9fa', o.stripes) : (o.ownShirt ? tmp(new THREE.MeshStandardMaterial({ color: o.shirt || '#f8f9fa', roughness: 0.8 })) : mat(o.shirt || '#f8f9fa'));
    const pants = mat(o.pants || '#2b2f3a'), skin = mat(o.skin || '#f1c7a5');
    const shoeMat = gcache('shoeMat', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02 }));
    const leg = x => {
      const g = new THREE.Group(); g.position.set(x, 0.55, 0);
      g.add(mesh(GE.leg, pants)); g.add(mesh(GE.shoeFor(o.shoe || '#1f1f24'), shoeMat));
      body.add(g); return g;
    };
    const legL = leg(-0.12), legR = leg(0.12);
    const upper = new THREE.Group(); upper.position.y = 0.55; body.add(upper);
    upper.add(mesh(GE.torso, shirt));
    upper.add(mesh(GE.belly, pants, 0, 0.02, 0, 1, 0.35, 0.88));
    upper.add(mesh(GE.neck, skin));
    const arm = x => {
      const g = new THREE.Group(); g.position.set(x, 0.52, 0); g.rotation.z = x < 0 ? -0.1 : 0.1;
      g.add(mesh(GE.arm, shirt)); g.add(mesh(x < 0 ? GE.handL : GE.handR, skin));
      upper.add(g); return g;
    };
    const armL = arm(-0.36), armR = arm(0.36);
    const hm = new THREE.SpriteMaterial({ map: face(o.key || 'player'), transparent: true, alphaTest: 0.25 });
    const head = new THREE.Sprite(hm);
    const HS = o.headScale || 1;
    head.position.set(0, 1.08 + (HS - 1) * 0.35, 0); head.scale.set(1.0 * HS, 1.0 * HS, 1);
    upper.add(head);
    heads.add(hm);
    if (!backTex) backTex = makeBackTex();
    const bm = new THREE.SpriteMaterial({ map: backTex, transparent: true, alphaTest: 0.25 });
    const back = new THREE.Sprite(bm);
    back.position.copy(head.position); back.scale.copy(head.scale); back.visible = false;
    upper.add(back);
    const hs = new THREE.Mesh(GE.headSh, shadowOnly); hs.position.copy(head.position); hs.scale.setScalar(HS); hs.castShadow = true; upper.add(hs);
    const a = { root, body, upper, legL, legR, armL, armR, head, hm, back, bm, shirt, key: o.key || 'player', s, phase: Math.random() * 6, mv: 0, seed: Math.random() * 10,
      tint: new THREE.Color(1, 1, 1), acc: {}, headY: (1.08 + (HS - 1) * 0.35 + 0.55) * s, headR: 0.5 * HS * s };
    (o.acc || []).forEach(k => addAcc(a, k, o));
    scene.add(root);
    return a;
  }
  function addAcc(a, k, o) {
    const U = a.upper, hy = a.head.position.y, hr = a.head.scale.x * 0.5;
    const gold = mat('#ffcf3a', { metalness: 0.6, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.3 });
    switch (k) {
      case 'mic': {
        const g = new THREE.Group(); g.position.set(0, -0.46, 0);
        g.add(mesh(GE.cyl, mat('#222'), 0, -0.2, 0, 0.035, 0.38, 0.035));
        g.add(mesh(GE.cyl, mat('#c92a2a'), 0, -0.05, 0, 0.045, 0.05, 0.045));
        g.add(mesh(GE.sph, mat('#c9ccd2', { metalness: 0.7, roughness: 0.3 }), 0, -0.44, 0, 0.1, 0.11, 0.1));
        a.armR.add(g); a.acc.mic = g; break;
      }
      case 'crown': {
        const cg = gcache('crown' + hr.toFixed(3), () => World3D.crownGeo(hr * 0.62));
        const c = new THREE.Mesh(cg, gcache('crownMat', () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.32, emissive: '#7a5200', emissiveIntensity: 0.35 })));
        c.position.set(0, hy + hr * 0.78, 0); c.castShadow = true; U.add(c); a.acc.crown = c; break;
      }
      case 'cape': U.add(mesh(GE.box, mat('#c92a2a'), 0, 0.12, -0.3, 0.7, 0.95, 0.04, 0.18, 0, 0)); U.add(mesh(GE.box, mat('#f8f0d8'), 0, 0.6, -0.26, 0.74, 0.1, 0.06)); break;
      case 'horns':
        for (const sg of [-1, 1]) U.add(mesh(GE.cone, mat('#f1ead8'), sg * hr * 0.55, hy + hr * 0.95, 0, 0.09, 0.42, 0.09, 0, 0, -sg * 0.4));
        break;
      case 'wings': {
        a.acc.wings = [];
        for (const sg of [-1, 1]) {
          const w = new THREE.Group(); w.position.set(sg * 0.15, 0.45, -0.28);
          w.add(mesh(GE.box, mat('#3b1f1f'), sg * 0.55, 0.1, 0, 1.1, 0.7, 0.03, 0, 0, sg * 0.25));
          w.add(mesh(GE.box, mat('#5a2a2a'), sg * 0.95, -0.15, 0, 0.5, 0.5, 0.035, 0, 0, sg * 0.6));
          U.add(w); a.acc.wings.push(w);
        }
        break;
      }
      case 'tail': {
        const g = new THREE.Group(); g.position.set(0, 0.05, -0.25);
        for (let i = 0; i < 4; i++) g.add(mesh(GE.cone, mat(o.tailColor || '#2b2f3a'), 0, 0, -0.25 - i * 0.28, 0.13 - i * 0.025, 0.34, 0.13 - i * 0.025, -Math.PI / 2 - i * 0.15, 0, 0));
        U.add(g); a.acc.tail = g; break;
      }
      case 'rtail': {
        const g = new THREE.Group(); g.position.set(0, 0.0, -0.28);
        for (let i = 0; i < 5; i++) g.add(mesh(GE.sph, mat(i % 2 ? '#3b3f46' : '#adb5bd'), 0, -0.05 - i * 0.02, -0.1 - i * 0.16, 0.13, 0.13, 0.11));
        U.add(g); a.acc.tail = g; break;
      }
      case 'beard': U.add(mesh(GE.cone, mat('#f8f9fa'), 0, hy - hr * 0.95, 0.16, 0.3, 0.6, 0.2, Math.PI, 0, 0)); break;
      case 'hat': U.add(mesh(GE.cone, mat(o.hatColor || '#c92a2a'), 0, hy + hr * 1.05, 0, hr * 0.6, 0.6, hr * 0.6, 0, 0, 0.15)); U.add(mesh(GE.sph, mat('#fff'), 0.06, hy + hr * 1.38, 0, 0.08, 0.08, 0.08)); break;
      case 'beret': U.add(mesh(GE.cyl, mat('#7b2d3b'), 0.05, hy + hr * 0.92, 0, hr * 0.75, 0.08, hr * 0.75, 0, 0, 0.2)); break;
      case 'robe': U.add(mesh(gcache('robe', () => new THREE.CylinderGeometry(0.3, 0.55, 1.0, 22, 1, true)), mat(o.robe || '#e9ecef', { side: THREE.DoubleSide }), 0, -0.2, 0)); break;
      case 'coat': U.add(mesh(gcache('coat', () => new THREE.CylinderGeometry(0.32, 0.42, 0.9, 22, 1, true)), mat('#f8f9fa', { side: THREE.DoubleSide }), 0, 0.05, 0)); break;
      case 'tie': U.add(mesh(GE.box, mat('#c92a2a'), 0, 0.32, 0.27, 0.08, 0.35, 0.03, 0.08, 0, 0)); break;
      case 'apron': U.add(mesh(GE.box, mat('#ff8fab'), 0, 0.12, 0.29, 0.42, 0.55, 0.03, 0.1, 0, 0)); break;
      case 'leaves': {
        for (let i = 0; i < 8; i++) { const an = i / 8 * Math.PI * 2; U.add(mesh(GE.cone, mat(i % 2 ? '#2f9e44' : '#51cf66'), Math.cos(an) * hr * 0.75, hy + hr * 0.85, Math.sin(an) * hr * 0.45, 0.1, 0.38, 0.1, Math.sin(an) * 0.4, 0, -Math.cos(an) * 0.4)); }
        break;
      }
      case 'cloud': {
        const g = new THREE.Group();
        for (let i = 0; i < 7; i++) { const an = i / 7 * Math.PI * 2; g.add(mesh(GE.sph, mat(i % 2 ? '#d3f9b6' : '#f4fce3'), Math.cos(an) * 0.45, 0.25 + (i % 3) * 0.05, Math.sin(an) * 0.45, 0.32, 0.22, 0.32)); }
        g.add(mesh(GE.sph, mat('#e9fac8'), 0, 0.3, 0, 0.45, 0.25, 0.45));
        a.body.add(g); a.acc.cloud = g; a.legL.visible = a.legR.visible = false; break;
      }
      case 'halo': {
        const h = new THREE.Mesh(gcache('halo' + hr.toFixed(3), () => new THREE.TorusGeometry(hr * 0.7, 0.05, 8, 24)), bmat('#ffe066'));
        h.rotation.x = Math.PI / 2; h.position.y = hy + hr * 1.25; U.add(h); a.acc.halo = h; break;
      }
      case 'aura': {
        const ac = o.auraColor || '#ffd43b';
        const m = gcache('auraM' + ac, () => new THREE.MeshBasicMaterial({ color: ac, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const r = new THREE.Mesh(gcache('auraRing', () => new THREE.RingGeometry(0.6, 0.9, 32)), m); r.rotation.x = -Math.PI / 2; r.position.y = 0.05; a.body.add(r); a.acc.aura = r; break;
      }
      case 'nose': {
        const n = new THREE.Mesh(gcache('noseAcc', () => World3D.noseGeo('#e8b796', '#5a2e22', 0.33)), World3D.AMAT);
        n.position.set(0, 0.0, 0.25); n.castShadow = true; U.add(n); a.acc.nose = n; break;
      }
      case 'guitar': {
        const g = new THREE.Group(); g.position.set(0.05, 0.25, 0.32); g.rotation.set(0, 0, -0.9);
        g.add(mesh(GE.sph, mat('#c77d3a'), 0, -0.15, 0, 0.22, 0.28, 0.08)); g.add(mesh(GE.box, mat('#5c3b1e'), 0, 0.25, 0, 0.06, 0.55, 0.04));
        U.add(g); break;
      }
      case 'gun': a.armR.add(mesh(GE.box, mat('#343a40'), 0, -0.5, 0.15, 0.08, 0.12, 0.38)); break;
      case 'bag': U.add(mesh(GE.sph, mat('#c9a36b'), 0, 0.3, -0.35, 0.25, 0.3, 0.22)); break;
      case 'money': for (let i = 0; i < 3; i++) U.add(mesh(GE.box, mat('#69db7c'), 0.0, 0.62 + i * 0.05, -0.28, 0.36, 0.04, 0.2, 0, i * 0.4, 0)); break;
      case 'board': a.armL.add(mesh(GE.box, mat('#a8794a'), 0, -0.45, 0.12, 0.32, 0.4, 0.03, -0.4, 0, 0)); break;
      case 'palette': a.armL.add(mesh(GE.cyl, mat('#e9c46a'), 0, -0.46, 0.1, 0.18, 0.02, 0.14, Math.PI / 2, 0, 0)); break;
      case 'nightcap': U.add(mesh(GE.cone, mat('#4dabf7'), 0.08, hy + hr * 0.95, 0, hr * 0.62, 0.7, hr * 0.62, 0, 0, -0.5)); break;
    }
  }
  function setFace(a, key) {
    if (a.key === key) return;
    a.key = key;
    a.hm.map = face(key);
  }
  function setLight(l) { light = l; }
  const ease = k => 1 - Math.pow(1 - k, 3);
  function pose(a, dt, o) {
    const t = o.t || 0;
    a.mv = lerp(a.mv, o.moving ? 1 : 0, Math.min(1, dt * 10));
    a.phase += dt * (o.moving ? 2.2 + (o.speed || 0) * 1.25 : 0.6);
    const sw = Math.sin(a.phase) * a.mv;
    a.legL.rotation.x = sw * 0.8; a.legR.rotation.x = -sw * 0.8;
    a.armL.rotation.x = -sw * 0.7; a.armR.rotation.x = sw * 0.7;
    a.armL.rotation.z = -0.1; a.armR.rotation.z = 0.1;
    a.upper.position.y = 0.55 + Math.abs(Math.cos(a.phase)) * 0.05 * a.mv + Math.sin(t * 2.2 + a.seed) * 0.01;
    a.upper.rotation.set((o.bow || 0) + (o.lean || 0) + a.mv * 0.07, 0, 0);
    if (o.swing != null && o.swing >= 0) {
      const k = ease(Math.min(1, o.swing));
      a.armR.rotation.x = lerp(2.6, -1.1, k); a.armR.rotation.z = lerp(0.5, -0.2, k);
      a.upper.rotation.y = lerp(0.5, -0.45, k);
    }
    if (o.jump > 0.05) { a.legL.rotation.x = -0.9; a.legR.rotation.x = 0.4; a.armL.rotation.x = -0.4; a.armL.rotation.z = -0.9; if (!(o.swing >= 0)) { a.armR.rotation.z = 0.9; a.armR.rotation.x = -0.4; } }
    if (o.dance) {
      a.upper.rotation.z = Math.sin(t * 9) * 0.25;
      a.armL.rotation.z = -2.3 + Math.sin(t * 12) * 0.5; a.armR.rotation.z = 2.3 + Math.sin(t * 12 + 1) * 0.5;
      a.legL.rotation.x = Math.sin(t * 12) * 0.6; a.legR.rotation.x = -Math.sin(t * 12) * 0.6;
    }
    if (o.cheer) { a.armL.rotation.z = -2.6; a.armR.rotation.z = 2.6; }
    if (o.slump) { a.upper.rotation.x += 0.35; a.armL.rotation.x = 0.1; a.armR.rotation.x = 0.1; }
    if (o.play) { a.armR.rotation.x = -0.9 + Math.sin(t * 14) * 0.15; a.armL.rotation.x = -1.1; a.armL.rotation.z = 0.5; }
    const pulse = o.hurt > 0 ? 1 + Math.sin(o.hurt * 40) * 0.08 : 1;
    const hsz = (a.head.userData.base || (a.head.userData.base = a.head.scale.x)) * pulse;
    // 고개 돌리기: 카메라 쪽을 보면 짤, 등을 보이면 뒤통수 (경계에서 얇아졌다가 넘어감)
    let k = 1;
    if (view && !o.alwaysFace) {
      const ry = a.root.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry);
      const dx = view.position.x - a.root.position.x, dz = view.position.z - a.root.position.z, dl = Math.hypot(dx, dz) || 1;
      k = (fx * dx + fz * dz) / dl;
    }
    const TH = -0.3;
    const showFace = k > TH;
    const u = showFace ? (k - TH) / (1 - TH) : (TH - k) / (1 + TH);
    const w = 0.22 + 0.78 * Math.min(1, u * 2.2);
    a.head.visible = showFace; a.back.visible = !showFace;
    a.head.scale.set(hsz * (showFace ? w : 1), hsz, 1);
    a.back.scale.set(hsz * (showFace ? 1 : w), hsz, 1);
    a.hm.rotation = o.tilt || 0;
    const c = a.hm.color;
    if (o.hit > 0) c.setRGB(1, 0.45, 0.45); else c.copy(a.tint);
    c.multiplyScalar(light);
    a.bm.color.setScalar(light);
    if (o.hit > 0) a.bm.color.setRGB(light, light * 0.5, light * 0.5);
    if (o.alpha != null) { a.hm.opacity = o.alpha; } else a.hm.opacity = 1;
    if (a.acc.wings) a.acc.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.35 + Math.sin(t * 7) * 0.45); });
    if (a.acc.tail) a.acc.tail.rotation.y = Math.sin(t * 3 + a.seed) * 0.4;
    if (a.acc.cloud) { a.acc.cloud.rotation.y = t * 0.8; }
    if (a.acc.aura) { a.acc.aura.rotation.z = t; const sc = 1 + Math.sin(t * 4) * 0.12; a.acc.aura.scale.set(sc * 1.6, sc * 1.6, 1); }
    if (a.acc.halo) a.acc.halo.rotation.z = t * 2;
  }
  function dispose(a) {
    scene.remove(a.root);
    heads.delete(a.hm);
    a.hm.dispose(); a.bm.dispose();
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
  function initFx(sc) {
    scene = sc;
    if (!GE) initGeo();
    pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), P_MAX);
    pMesh.count = 0; pMesh.frustumCulled = false;
    pMesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(pMesh);
  }
  function burst(x, y, z, color, n = 10, spd = 5, size = 0.16, o = {}) {
    _c.set(color);
    for (let i = 0; i < n && parts.length < P_MAX; i++) {
      const a = Math.random() * Math.PI * 2, el = (o.flat ? 0.1 : 0.2 + Math.random() * 0.9), sp = spd * (0.4 + Math.random() * 0.8);
      parts.push({ x, y, z, vx: Math.cos(a) * sp * Math.cos(el), vy: Math.sin(el) * sp * (o.up || 1), vz: Math.sin(a) * sp * Math.cos(el), t: 0, max: (o.life || 0.5) * (0.6 + Math.random() * 0.8),
        size: size * (0.6 + Math.random() * 0.8), r: _c.r, g: _c.g, b: _c.b, grav: o.grav != null ? o.grav : 9, rot: Math.random() * 6 });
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
  function swing(x, y, z, ang, reach) {
    const m = tmp(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const o = new THREE.Mesh(gcache('swing', () => new THREE.RingGeometry(0.35, 1, 24, 1, -1.1, 2.2)), m);
    o.rotation.order = 'YXZ';
    o.rotation.set(-Math.PI / 2, -ang, 0);
    o.position.set(x, y, z);
    add(o, 0.18, (f, k) => { m.opacity = 0.75 * (1 - k); o.scale.setScalar(reach * (0.85 + k * 0.25)); });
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
    for (const p of parts) {
      const k = 1 - p.t / p.max, s = p.size * k;
      _q.setFromAxisAngle(_v.set(0.3, 1, 0.2).normalize(), p.rot + p.t * 6);
      _m4.compose(_v.set(p.x, p.y, p.z), _q, _s.set(s, s, s));
      pMesh.setMatrixAt(n, _m4);
      pMesh.setColorAt(n, _c.setRGB(p.r, p.g, p.b));
      n++;
    }
    pMesh.count = n;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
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
  function hazard(x, y, z, r) {
    const m = tmp(new THREE.MeshStandardMaterial({ color: '#8fd13c', transparent: true, opacity: 0.6, roughness: 0.2, emissive: '#4c8a10', emissiveIntensity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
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
    const s = new THREE.Sprite(gcache('pieceM', () => new THREE.SpriteMaterial({ map: face('mungtaengi'), transparent: true })));
    s.scale.set(1.3, 1.3, 1); s.position.y = 1.3; g.add(s);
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
    init: initFx, make, setFace, pose, dispose, setLight, setView, burst, ring, shock, swing, flash, update, shot, remove, tele, beamTele, hazard, laser, aura, coin, piece, chicken, glow,
    get light() { return light; },
  };
})();

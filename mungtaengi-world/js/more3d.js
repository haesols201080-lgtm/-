'use strict';
// =====================================================================
//  뭉탱이 월드 3D: 케인 밈으로 만든 새 랜드마크
//  케인TV 4대 시계탑 · 은평구의 폭포 · 수능 케인 영역 시험장 · 두쫀쿠 공방 · 디진다돈까스 · 방음부스(지하실 입구)
//  치레동 포뮬러 그랑프리(출발 문 · 경매 전광판 · 주차장) · 오이이아캣 · 숫노루 · 두더놈 · 미미
// =====================================================================
const More3D = (() => {
  const PI = Math.PI, PI2 = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let K, THREE, G, spot0;
  const made = [], ref = {};
  const B = o => K.B(Object.assign({ crease: 40 }, o)), V = (x, y, z) => new THREE.Vector3(x, y, z), M4 = (...a) => K.mat4(...a);

  // ---------- 모양 도구 ----------
  const lathe = (P, n = 24) => new THREE.LatheGeometry(P.map(q => new THREE.Vector2(q[0], q[1])), n);
  // 네모 기둥용 몰딩: [반폭, 높이] 를 따라 네 면이 돌아감
  const sqL = P => { const g = new THREE.LatheGeometry(P.map(q => new THREE.Vector2(q[0] * Math.SQRT2, q[1])), 4); g.rotateY(PI / 4); return g; };
  function rrect(w, h, r) { const s = new THREE.Shape(), a = w / 2, e = h / 2; r = Math.min(r, a - 1e-3, e - 1e-3); s.moveTo(-a + r, -e); s.lineTo(a - r, -e); s.quadraticCurveTo(a, -e, a, -e + r); s.lineTo(a, e - r); s.quadraticCurveTo(a, e, a - r, e); s.lineTo(-a + r, e); s.quadraticCurveTo(-a, e, -a, e - r); s.lineTo(-a, -e + r); s.quadraticCurveTo(-a, -e, -a + r, -e); return s; }
  const _rb = {};
  // 모서리가 둥근 상자 (가운데가 원점)
  function rbox(w, h, d, r = 0.04, bv = Math.min(r, 0.03)) {
    const id = [w, h, d, r, bv].join(); if (_rb[id]) return _rb[id];
    const g = new THREE.ExtrudeGeometry(rrect(w - bv * 2, h - bv * 2, r), { depth: Math.max(0.001, d - bv * 2), bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, -(d - bv * 2) / 2); return _rb[id] = g;
  }
  // 아치 모양 판 · 아치 테두리 (밑변 가운데가 원점)
  function archShape(w, h) { const s = new THREE.Shape(), a = w / 2; s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - a); s.absarc(0, h - a, a, 0, PI, false); s.lineTo(-a, 0); return s; }
  function archFrame(w, h, t, d) { const o = archShape(w + t * 2, h + t), q = archShape(w, h); o.holes.push(new THREE.Path(q.getPoints(14))); return new THREE.ExtrudeGeometry(o, { depth: d, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 14 }); }
  const archPlate = (w, h, d) => new THREE.ExtrudeGeometry(archShape(w, h), { depth: d, bevelEnabled: false, curveSegments: 16 });
  const curve = (P, n) => new THREE.CatmullRomCurve3(P.map(q => V(...q))).getPoints(n);
  const tube = (P, r, n = 10) => K.tube(P.map(q => q.isVector3 ? q : V(...q)), typeof r === 'function' ? P.map((_, i) => r(i / (P.length - 1))) : P.map(() => r), n);
  function tex(w, h, f) { const c = K.canvas(w, h); f(c.getContext('2d'), w, h); return K.texOf(c); }
  const SANS = '"Noto Sans KR", sans-serif';
  function txt(g, s, x, y, size, col, o = {}) { g.font = `${o.w || 900} ${size}px ${o.big ? K.FONT : SANS}`; g.textAlign = o.a || 'center'; g.textBaseline = 'middle'; g.fillStyle = col; if (o.st) { g.lineWidth = o.lw || size * 0.16; g.lineJoin = 'round'; g.strokeStyle = o.st; g.strokeText(s, x, y, o.max); } g.fillText(s, x, y, o.max); }
  const DEC = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 };
  function plate(t, w, h, o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial(Object.assign({ map: t, roughness: 0.7, transparent: !!o.alpha, alphaTest: o.alpha ? 0.05 : 0, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.glow != null ? o.glow : 0.14 }, DEC))); m.receiveShadow = true; return m; }
  function lit(t, w, h) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial(Object.assign({ map: t, toneMapped: false }, DEC))); }
  const local = (x, z, ry, lx, lz) => [x + Math.cos(ry) * lx + Math.sin(ry) * lz, z - Math.sin(ry) * lx + Math.cos(ry) * lz];
  function put(g, x, z, ry, r, far, y) { K.place(g, x, z, ry, y != null ? y : K.heightAt(x, z)); K.reserve(x, z, r); K.cull(g, far || 200); return g; }
  function talk(id, name, x, z, o = {}) { K.talkSpots.push(Object.assign({ id, name, x, z, rr: 1.2, h: 2.6 }, o)); }
  function glow(g, px, py, pz, s, x, z, ry) { const sp = new THREE.Sprite(K.glowMat); sp.scale.set(s, s, 1); sp.position.set(px, py, pz); g.add(sp); const [wx, wz] = local(x, z, ry, px, pz); K.lamps.push({ x: wx, z: wz, glow: sp }); }
  const cone3 = (r, h) => new THREE.ConeGeometry(r, h, 20);
  const nightMat = (o, day, night) => { const m = new THREE.MeshStandardMaterial(o); K.anims.push(() => { m.emissiveIntensity = lerp(day, night, K.day.n); }); return m; };

  // =====================================================================
  //  케인TV 4대 시계탑: 역재생에서 나온 말이라 바늘이 전부 거꾸로 돔
  // =====================================================================
  const CLOCKS = [
    { name: '올인시계', draw(g, S) { const c = S / 2; g.fillStyle = '#b3202a'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); g.fillStyle = '#fbf4e2'; for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, (k - 0.22) / 12 * PI2, (k + 0.22) / 12 * PI2); g.fill(); } g.fillStyle = '#8a1720'; g.beginPath(); g.arc(c, c, c * 0.8, 0, 7); g.fill(); g.fillStyle = '#fdf6e3'; g.beginPath(); g.arc(c, c, c * 0.77, 0, 7); g.fill(); ['♠', '♥', '♣', '♦'].forEach((s, k) => { const a = k * PI / 2 - PI / 2; txt(g, s, c + Math.cos(a) * c * 0.6, c + Math.sin(a) * c * 0.6, S * 0.12, k % 2 ? '#c92a2a' : '#1a1a1e', { w: 400 }); }); for (let k = 0; k < 12; k++) if (k % 3) { const a = k * PI / 6; g.fillStyle = '#c9a03a'; g.beginPath(); g.arc(c + Math.cos(a) * c * 0.62, c + Math.sin(a) * c * 0.62, S * 0.014, 0, 7); g.fill(); } txt(g, '올인', c, c * 1.32, S * 0.085, '#8a1720', { big: 1, w: 400 }); }, hand: '#1d1a1a' },
    { name: '미오림시계', draw(g, S) { const c = S / 2; g.fillStyle = '#2d5a34'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); for (let k = 0; k < 36; k++) { const a = k / 36 * PI2; g.save(); g.translate(c + Math.cos(a) * c * 0.89, c + Math.sin(a) * c * 0.89); g.rotate(a + (k % 2 ? 0.9 : 2.2)); g.fillStyle = ['#7fb24a', '#a3cc5c', '#5c9440'][k % 3]; g.beginPath(); g.ellipse(0, 0, S * 0.055, S * 0.021, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#f3f3df'; g.beginPath(); g.arc(c, c, c * 0.77, 0, 7); g.fill(); g.strokeStyle = '#b9c58a'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, c * 0.72, 0, 7); g.stroke(); for (let k = 0; k < 12; k++) { const a = k * PI / 6 - PI / 2, L = k % 3 ? 0.06 : 0.12; g.strokeStyle = '#2d5a34'; g.lineWidth = k % 3 ? 5 : 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.66, c + Math.sin(a) * c * 0.66); g.lineTo(c + Math.cos(a) * c * (0.66 - L), c + Math.sin(a) * c * (0.66 - L)); g.stroke(); } txt(g, '미오림', c, c * 1.34, S * 0.08, '#2d5a34', { big: 1, w: 400 }); }, hand: '#2b2418' },
    { name: '마름모시계', dia: true, draw(g, S) { const c = S / 2, D = q => { g.beginPath(); g.moveTo(c, c - q); g.lineTo(c + q, c); g.lineTo(c, c + q); g.lineTo(c - q, c); g.closePath(); }; g.fillStyle = '#4a3a86'; g.fillRect(0, 0, S, S); g.fillStyle = '#d9b44a'; D(c * 0.95); g.fill(); g.fillStyle = '#f4f0ff'; D(c * 0.86); g.fill(); g.strokeStyle = '#8f7bd8'; g.lineWidth = 5; D(c * 0.77); g.stroke(); for (let k = 0; k < 12; k++) { const a = k * PI / 6 - PI / 2, r = c * 0.66 / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))), q = k % 3 ? 11 : 20; g.save(); g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r); g.rotate(PI / 4); g.fillStyle = k % 3 ? '#8f7bd8' : '#4a3a86'; g.fillRect(-q / 2, -q / 2, q, q); g.restore(); } txt(g, '마름모', c, c * 1.3, S * 0.07, '#4a3a86', { big: 1, w: 400 }); }, hand: '#241d45' },
    { name: '가람이시계', draw(g, S) { const c = S / 2; g.fillStyle = '#1e4f86'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(c, c, c * 0.97, 0, 7); g.clip(); for (let r = 0; r < 14; r++) { g.strokeStyle = ['#5fb0e0', '#3b86c4', '#a8dcf4'][r % 3]; g.lineWidth = 8; g.beginPath(); for (let i = 0; i <= 60; i++) { const x = i / 60 * S, y = r * S / 13 + Math.sin(i * 0.5 + r * 1.3) * 9; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } g.restore(); g.fillStyle = '#eef8fd'; g.beginPath(); g.arc(c, c, c * 0.77, 0, 7); g.fill(); for (let k = 0; k < 12; k++) { const a = k * PI / 6 - PI / 2; g.fillStyle = k % 3 ? '#6bb1dc' : '#1e4f86'; g.beginPath(); const X = c + Math.cos(a) * c * 0.62, Y = c + Math.sin(a) * c * 0.62, q = k % 3 ? 7 : 13; g.moveTo(X, Y - q * 1.7); g.quadraticCurveTo(X + q * 1.5, Y + q * 0.6, X, Y + q); g.quadraticCurveTo(X - q * 1.5, Y + q * 0.6, X, Y - q * 1.7); g.fill(); } txt(g, '가람이', c, c * 1.34, S * 0.08, '#1e4f86', { big: 1, w: 400 }); }, hand: '#12304f' },
  ];
  function clockTower(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), b = B(), st = ref.clock = { spin: 0, ring: 0, lever: 0 }; K.pad(x, z, 3.3, 3.3, ry, y0, 3);
    const cs = '#cbbfa8', cs2 = '#b7a98f', br = (X, Y, Z) => K.hash(Math.floor(Y * 3.1), Math.floor((X + Z) * 1.3), 5) > 0.5 ? '#a85f45' : '#9a543c';
    b.mat('stone').addM(sqL([[2.72, -0.7], [2.72, 0.2], [2.64, 0.28], [2.42, 0.28], [2.42, 0.52], [2.34, 0.6], [2.12, 0.6], [2.12, 0.98], [2.02, 1.08], [1.9, 1.1], [1.78, 1.2], [1.4, 1.2]]), cs, M4(0, 0, 0, 0, 0, 0, 1, 1, 1));
    b.mat('brick').add(new THREE.BoxGeometry(3.0, 6.1, 3.0, 4, 12, 4), br, 0, 4.15, 0);
    b.mat('stone'); for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let k = 0; k < 12; k++) { const L = k % 2; b.add(rbox(L ? 0.66 : 0.4, 0.46, L ? 0.4 : 0.66, 0.05, 0.02), k % 3 ? cs : cs2, sx * (1.55 - (L ? 0.33 : 0.2)), 1.45 + k * 0.495, sz * (1.55 - (L ? 0.2 : 0.33))); }
    b.addM(sqL([[1.4, 0], [1.6, 0], [1.68, 0.06], [1.68, 0.16], [1.58, 0.24], [1.4, 0.24]]), cs, M4(0, 4.35, 0, 0, 0, 0, 1, 1, 1));
    const corn = sqL([[1.4, 0], [1.58, 0], [1.6, 0.08], [1.7, 0.12], [1.76, 0.26], [1.92, 0.34], [2.0, 0.36], [2.0, 0.5], [1.94, 0.56], [1.5, 0.6]]);
    b.addM(corn, cs, M4(0, 7.0, 0, 0, 0, 0, 1, 1, 1)); for (let k = 0; k < 4; k++) { const a = k * PI / 2; for (let i = -4; i <= 4; i++) b.addM(rbox(0.16, 0.2, 0.2, 0.03, 0.015), cs2, M4(0, 0, 0, 0, a, 0, 1, 1, 1).multiply(M4(i * 0.37, 7.24, 1.74, 0, 0, 0, 1, 1, 1))); }
    // 시계 방
    b.mat('plaster').add(new THREE.BoxGeometry(3.2, 3.0, 3.2, 3, 3, 3), '#e9dcc0', 0, 9.05, 0); b.mat('wood'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(rbox(0.3, 3.0, 0.3, 0.04, 0.02), '#5a3b25', sx * 1.55, 9.05, sz * 1.55);
    for (let k = 0; k < 4; k++) { const Rm = M4(0, 0, 0, 0, k * PI / 2, 0, 1, 1, 1); for (const e of [-1, 1]) { b.addM(rbox(0.12, 1.5, 0.12, 0.02, 0.012), '#5a3b25', Rm.clone().multiply(M4(e * 1.2, 7.98, 1.6, 0, 0, e * 0.86, 1, 0.62, 1))).addM(rbox(0.12, 1.5, 0.12, 0.02, 0.012), '#5a3b25', Rm.clone().multiply(M4(e * 1.2, 10.12, 1.6, 0, 0, -e * 0.86, 1, 0.62, 1))); } }
    b.mat('stone').addM(corn, cs, M4(0, 10.5, 0, 0, 0, 0, 1, 1, 1));
    // 종루: 네 기둥 + 아치
    b.mat('stone').addM(sqL([[1.0, 0], [1.62, 0], [1.62, 0.16], [1.5, 0.24], [0.4, 0.24]]), cs2, M4(0, 11.08, 0, 0, 0, 0, 1, 1, 1));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(rbox(0.42, 1.7, 0.42, 0.05, 0.03), cs, sx * 1.26, 12.12, sz * 1.26).add(rbox(0.54, 0.14, 0.54, 0.04, 0.03), cs2, sx * 1.26, 12.4, sz * 1.26);
    { const s = new THREE.Shape(); s.moveTo(-1.48, 0); s.lineTo(-1.05, 0); s.absarc(0, 0, 1.05, PI, 0, true); s.lineTo(1.48, 0); s.lineTo(1.48, 1.3); s.lineTo(-1.48, 1.3); s.closePath(); const ag = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false, curveSegments: 18 }); for (let k = 0; k < 4; k++) b.addM(ag, cs, M4(0, 0, 0, 0, k * PI / 2, 0, 1, 1, 1).multiply(M4(0, 12.46, 1.12, 0, 0, 0, 1, 1, 1))); }
    b.mat('stone').addM(sqL([[1.2, 0], [1.56, 0], [1.66, 0.1], [1.84, 0.2], [1.84, 0.32], [1.4, 0.36]]), cs, M4(0, 13.72, 0, 0, 0, 0, 1, 1, 1));
    const rf = [[0.02, -0.06], [2.12, -0.06], [2.14, 0.02], [1.82, 0.22], [1.42, 0.72], [1.06, 1.42], [0.72, 2.3], [0.4, 3.3], [0.13, 4.15], [0.001, 4.2]]; b.mat('slate').addM(sqL(rf), '#4c5f73', M4(0, 14.06, 0, 0, 0, 0, 1, 1, 1));
    b.mat('metal'); for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.addM(tube(rf.slice(2, 9).map(q => V(q[0] * sx, 14.08 + q[1], q[0] * sz)), 0.055, 8), '#8a6f3a', M4(0, 0, 0, 0, 0, 0, 1, 1, 1));
    for (let k = 0; k < 4; k++) { const Rm = M4(0, 0, 0, 0, k * PI / 2, 0, 1, 1, 1); b.mat('wood').addM(rbox(0.6, 0.62, 0.4, 0.04, 0.02), '#5a3b25', Rm.clone().multiply(M4(0, 14.82, 1.28, 0, 0, 0, 1, 1, 1))); b.mat('slate').addM(K.prism(0.78, 0.78, 0.34), '#435466', Rm.clone().multiply(M4(0, 15.13, 1.26, 0, 0, 0, 1, 1, 1))); b.mat('none').addM(rbox(0.36, 0.4, 0.02, 0.05, 0.005), '#1c232b', Rm.clone().multiply(M4(0, 14.82, 1.49, 0, 0, 0, 1, 1, 1))); }
    b.mat('metal').addM(lathe([[0.001, 0], [0.12, 0], [0.2, 0.12], [0.1, 0.24], [0.07, 0.3], [0.17, 0.44], [0.19, 0.55], [0.12, 0.68], [0.04, 0.74], [0.03, 1.5], [0.001, 1.52]], 18), '#d9b44a', M4(0, 18.2, 0, 0, 0, 0, 1, 1, 1));
    // 창 · 문
    for (let k = 0; k < 4; k++) { const Rm = M4(0, 0, 0, 0, k * PI / 2, 0, 1, 1, 1); b.mat('stone').addM(archFrame(0.56, 1.35, 0.14, 0.12), cs, Rm.clone().multiply(M4(0, 5.0, 1.5, 0, 0, 0, 1, 1, 1))).addM(rbox(0.98, 0.12, 0.3, 0.03, 0.02), cs2, Rm.clone().multiply(M4(0, 4.96, 1.58, 0, 0, 0, 1, 1, 1))); b.mat('metal').addM(G.box, '#2b2f36', Rm.clone().multiply(M4(0, 5.62, 1.535, 0, 0, 0, 0.03, 1.26, 0.03))).addM(G.box, '#2b2f36', Rm.clone().multiply(M4(0, 5.5, 1.535, 0, 0, 0, 0.56, 0.03, 0.03))); }
    b.mat('stone').addM(archFrame(1.12, 2.1, 0.24, 0.3), cs, M4(0, 1.2, 1.42, 0, 0, 0, 1, 1, 1)).add(rbox(0.3, 0.46, 0.4, 0.04, 0.03), cs2, 0, 3.42, 1.6).add(rbox(1.9, 0.24, 0.6, 0.04, 0.03), cs, 0, 1.08, 2.1).add(rbox(1.9, 0.3, 0.6, 0.04, 0.03), cs2, 0, 0.74, 2.55).add(rbox(1.9, 0.34, 0.6, 0.04, 0.03), cs, 0, 0.36, 2.95).add(rbox(1.9, 0.3, 0.6, 0.04, 0.03), cs2, 0, 0.06, 3.3);
    b.mat('planks').addM(archPlate(1.12, 2.1, 0.07), '#6d4526', M4(0, 1.2, 1.5, 0, 0, 0, 1, 1, 1)); b.mat('metal'); for (const y of [1.7, 2.6]) b.add(G.box, '#2b2f36', 0, y, 1.585, 0, 0, 0, 1.04, 0.09, 0.03); for (let k = 0; k < 10; k++) b.add(G.sph, '#d9b44a', -0.45 + (k % 5) * 0.225, k < 5 ? 1.7 : 2.6, 1.605, 0, 0, 0, 0.022, 0.022, 0.016); b.add(G.torus, '#d9b44a', 0.36, 2.1, 1.62, 0, 0, 0, 0.07, 0.07, 0.07);
    // 역재생 손잡이 받침 · 벽등
    b.mat('metal').add(rbox(0.5, 0.95, 0.36, 0.05), '#3a4048', 1.3, 1.62, 1.82).add(rbox(0.4, 0.06, 0.26, 0.02, 0.01), '#d9b44a', 1.3, 2.1, 1.82); b.mat('stone').add(rbox(0.7, 1.2, 0.56, 0.05, 0.03), cs2, 1.3, 0.62, 1.86);
    g.add(b.mesh());
    const wm = K.winMat, wg = B({ ao: false, zfix: false }); wg.mat('none'); for (let k = 0; k < 4; k++) wg.addM(archPlate(0.56, 1.35, 0.02), '#ffffff', M4(0, 0, 0, 0, k * PI / 2, 0, 1, 1, 1).multiply(M4(0, 5.0, 1.505, 0, 0, 0, 1, 1, 1))); g.add(new THREE.Mesh(wg.geo(), wm));
    // 시계 네 개
    const hands = [];
    CLOCKS.forEach((C, k) => {
      const q = new THREE.Group(); q.rotation.y = k * PI / 2; g.add(q); const f = new THREE.Group(); f.position.set(0, 9.06, 1.6); q.add(f);
      const t = tex(512, 512, C.draw), dm = nightMat({ map: t, emissive: '#ffffff', emissiveMap: t, roughness: 0.45 }, 0.1, 0.85), fr = B({ crease: 50 }); fr.mat('metal');
      if (C.dia) { const d = new THREE.CircleGeometry(1.46, 4), uv = d.attributes.uv; void uv; const m = new THREE.Mesh(d, dm); m.position.z = 0.09; f.add(m); const s = new THREE.Shape(), h = new THREE.Path(); [[0, 1.62], [1.62, 0], [0, -1.62], [-1.62, 0]].forEach(([a, e], i) => i ? s.lineTo(a, e) : s.moveTo(a, e)); s.closePath(); [[0, 1.4], [-1.4, 0], [0, -1.4], [1.4, 0]].forEach(([a, e], i) => i ? h.lineTo(a, e) : h.moveTo(a, e)); h.closePath(); s.holes.push(h); fr.addM(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 3 }), '#d9b44a', M4(0, 0, 0, 0, 0, 0, 1, 1, 1)); }
      else { const m = new THREE.Mesh(new THREE.CircleGeometry(1.2, 48), dm); m.position.z = 0.09; f.add(m); const ring = new THREE.LatheGeometry([[1.14, 0], [1.14, 0.13], [1.2, 0.2], [1.3, 0.2], [1.36, 0.12], [1.38, 0], [1.38, -0.04]].map(a => new THREE.Vector2(...a)).reverse(), 48); ring.rotateX(PI / 2); fr.addM(ring, '#d9b44a', M4(0, 0, 0, 0, 0, 0, 1, 1, 1)); for (let i = 0; i < 12; i++) { const a = i * PI / 6; fr.add(G.sph, '#f0d98a', Math.cos(a) * 1.26, Math.sin(a) * 1.26, 0.2, 0, 0, 0, 0.035, 0.035, 0.03); } }
      f.add(fr.mesh()); const pl = K.textPlane(C.name, 1.5, { bg: 'rgba(43,29,17,1)', fg: '#ffe9b8', size: 60, glow: 0.3, border: '#c9a03a' }); pl.position.set(0, -2.17, 0.44); pl.scale.setScalar(0.86); f.add(pl); { const sb = B(); sb.mat('wood').add(rbox(1.42, 0.34, 0.06, 0.05, 0.02), '#3b2716', 0, -2.17, 0.4).add(G.box, '#3b2716', -0.5, -2.17, 0.3, 0, 0, 0, 0.06, 0.1, 0.3).add(G.box, '#3b2716', 0.5, -2.17, 0.3, 0, 0, 0, 0.06, 0.1, 0.3); f.add(sb.mesh()); }
      const hm = new THREE.MeshStandardMaterial({ color: C.hand, roughness: 0.4, metalness: 0.4 }), mk = (L, w) => { const s = new THREE.Shape(); s.moveTo(-w * 0.6, -L * 0.2); s.lineTo(w * 0.6, -L * 0.2); s.lineTo(w * 0.45, L * 0.55); s.quadraticCurveTo(w * 1.7, L * 0.7, 0, L); s.quadraticCurveTo(-w * 1.7, L * 0.7, -w * 0.45, L * 0.55); s.closePath(); const h = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }), hm); h.castShadow = true; return h; };
      const hr = mk(0.55, 0.075), mn = mk(0.84, 0.055); hr.position.z = 0.12; mn.position.z = 0.16; f.add(hr, mn); const cap = new THREE.Mesh(G.sph, new THREE.MeshStandardMaterial({ color: '#d9b44a', metalness: 0.7, roughness: 0.3 })); cap.scale.set(0.09, 0.09, 0.06); cap.position.z = 0.19; f.add(cap); hands.push([hr, mn, k * 2.35]);
    });
    // 종 · 풍향계 · 손잡이
    const bell = new THREE.Group(), bb = B({ crease: 60 }); bb.mat('metal').addM(lathe([[0.62, 0], [0.66, 0.03], [0.6, 0.12], [0.5, 0.3], [0.44, 0.58], [0.38, 0.82], [0.24, 0.98], [0.1, 1.02], [0.1, 1.14], [0.001, 1.16]], 30), '#c99a3a', M4(0, -1.2, 0, 0, 0, 0, 1, 1, 1)).add(G.sph, '#5a4018', 0, -1.2, 0, 0, 0, 0, 0.13, 0.13, 0.13).add(G.cyl8, '#5a4018', 0, -0.7, 0, 0, 0, 0, 0.025, 1.0, 0.025); bell.add(bb.mesh()); bell.position.set(0, 13.25, 0); g.add(bell);
    const bx = B(); bx.mat('wood').add(G.box, '#4a3020', 0, 13.32, 0, 0, 0, 0, 2.5, 0.2, 0.22); g.add(bx.mesh());
    const vane = new THREE.Group(), vb = B(); vb.mat('metal').add(G.box, '#d9b44a', 0, 0, 0, 0, 0, 0, 1.3, 0.05, 0.03).add(cone3(0.12, 0.28), '#d9b44a', 0.76, 0, 0, 0, 0, -PI / 2, 1, 1, 0.3).add(rbox(0.34, 0.3, 0.03, 0.05, 0.01), '#d9b44a', -0.62, 0, 0); vane.add(vb.mesh()); vane.position.y = 19.5; g.add(vane);
    const lev = new THREE.Group(), lb = B(); lb.mat('metal').add(G.cyl12, '#c9cdd3', 0, 0.28, 0, 0, 0, 0, 0.03, 0.56, 0.03).add(G.sph, '#e03131', 0, 0.6, 0, 0, 0, 0, 0.085, 0.085, 0.085).add(G.cyl20, '#565d66', 0, 0, 0, PI / 2, 0, 0, 0.12, 0.18, 0.12); lev.add(lb.mesh()); lev.position.set(1.3, 2.12, 1.82); g.add(lev);
    const s1 = K.textPlane('케인TV 4대 시계', 2.5, { bg: 'rgba(35,24,14,1)', fg: '#ffe9b8', size: 70, glow: 0.35, border: '#c9a03a' }); s1.position.set(0, 4.05, 1.72); g.add(s1); const s2 = K.textPlane('◀◀ 역재생', 0.44, { bg: 'rgba(224,49,49,1)', fg: '#ffffff', size: 60, glow: 0.4 }); s2.position.set(1.3, 1.78, 2.005); g.add(s2);
    K.anims.push((dt, t) => {
      st.spin = Math.max(0, st.spin - dt); st.ring = Math.max(0, st.ring - dt); const fast = st.spin > 0 ? 9 : 0; st.t = (st.t || 0) + dt * (1 + fast); if (!g.visible) return;
      for (const [h, m, o] of hands) { m.rotation.z = st.t * 0.42 + o * 5; h.rotation.z = st.t * 0.035 + o; }
      bell.rotation.x = st.ring > 0 ? Math.sin(t * 4.2) * 0.5 * Math.min(1, st.ring) : Math.sin(t * 0.8) * 0.02; vane.rotation.y = Math.sin(t * 0.21) * 1.2 + Math.sin(t * 0.9) * 0.12; lev.rotation.z += ((st.spin > 0 ? 0.95 : -0.6) - lev.rotation.z) * Math.min(1, dt * 8);
    });
    put(g, x, z, ry, 3.6, 330, y0); K.obox(x, z, 4.3, 4.3, ry); { const [sx, sz] = local(x, z, ry, 0, 2.6); K.footprints.push({ x, z, w: 3.4, d: 3.4, tower: true }); talk('clock', '케인TV 4대 시계탑', sx, sz, { rr: 1.9, h: 3.6, st }); }
    glow(g, 0, 9.0, 2.6, 4.5, x, z, ry);
    return true;
  }

  // =====================================================================
  //  은평구의 폭포
  // =====================================================================
  const rockC = (lo, hi, mo, wetY) => { const a = new THREE.Color(lo), b = new THREE.Color(hi), m = new THREE.Color(mo), c = new THREE.Color(); return (x, y, z) => { c.copy(a).lerp(b, K.vnoise(x * 0.8 + 3, z * 0.8 + y * 0.9, 4)).lerp(m, 0.85 * sm(0.52, 0.74, K.vnoise(x * 0.55 + 9, z * 0.55 - y * 0.35, 8))); const w = wetY ? wetY(x, y, z) : 0; return c.multiplyScalar(1 - 0.5 * w); }; };
  function fallMat(o) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.35 });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = GFX.U.uTime; sh.uniforms.tNoise = GFX.U.tNoise;
      sh.vertexShader = 'varying vec2 vF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = uv;');
      sh.fragmentShader = 'varying vec2 vF; uniform float uTime; uniform sampler2D tNoise;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float v = vF.y * ${o.len.toFixed(2)}, t = uTime * ${o.sp.toFixed(2)}; float w = vF.x * ${o.wide.toFixed(2)};
          float a1 = texture2D(tNoise, vec2(w * 0.23, v * 0.045 - t * 0.11)).r, a2 = texture2D(tNoise, vec2(w * 0.61 + 0.3, v * 0.07 - t * 0.19)).b, a3 = texture2D(tNoise, vec2(w * 1.4, v * 0.12 - t * 0.27)).g;
          float s = a1 * 0.45 + a2 * 0.35 + a3 * 0.3; float foam = smoothstep(0.46, 0.7, s + 0.2 * vF.y * vF.y - 0.06); foam = max(foam, smoothstep(0.62, 0.8, a3) * 0.7);
          float e = min(vF.x, 1.0 - vF.x) * 2.0; float edge = smoothstep(0.0, 0.16 + 0.2 * a2, e);
          vec3 c = mix(vec3(0.07, 0.25, 0.32), vec3(0.62, 0.72, 0.76), foam);
          diffuseColor.rgb = c; diffuseColor.a = edge * mix(0.6, 0.96, foam) * smoothstep(0.0, 0.05, vF.y) * ${o.fade ? 'smoothstep(1.0, 0.72, vF.y + a1 * 0.2)' : '1.0'}; }`);
    };
    m.customProgramCacheKey = () => 'fall' + JSON.stringify(o); return m;
  }
  // 물줄기: 길을 따라 폭이 변하는 띠
  function ribbon(P, W, n = 10, bulge = 0.18) {
    const C = new THREE.CatmullRomCurve3(P.map(q => V(...q))).getPoints(34), pos = [], uv = [], I = []; C.forEach((c, i) => { const v = i / (C.length - 1), w = W(v); for (let j = 0; j <= n; j++) { const u = j / n, e = (u - 0.5) * 2; pos.push(c.x + e * w, c.y - Math.abs(e) * 0.03, c.z + (1 - e * e) * bulge + Math.sin(u * 19 + v * 5) * 0.04 * v); uv.push(u, v); } });
    for (let i = 0; i < C.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, d = a + n + 1; I.push(a, d, a + 1, a + 1, d, d + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  function poolMat(R0, hit) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, roughness: 0.08, depthWrite: false });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = GFX.U.uTime; sh.uniforms.tNoise = GFX.U.tNoise;
      sh.vertexShader = 'varying vec2 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = vec2(position.x, -position.y);');
      sh.fragmentShader = 'varying vec2 vP; uniform float uTime; uniform sampler2D tNoise;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float r = length(vP) / ${R0.toFixed(2)}, d = length(vP - vec2(${hit[0].toFixed(2)}, ${hit[1].toFixed(2)})); float n = texture2D(tNoise, vP * 0.13 + vec2(uTime * 0.03, uTime * 0.05)).r, n2 = texture2D(tNoise, vP * 0.4 - vec2(uTime * 0.05, -uTime * 0.09)).b;
          float ring = smoothstep(0.62, 1.0, sin(d * 5.2 - uTime * 5.0 + n * 3.0) * 0.5 + 0.5) * smoothstep(4.6, 0.8, d); float foam = clamp(smoothstep(2.6, 0.6, d + (n2 - 0.5) * 1.6) + ring * 0.55 + smoothstep(0.86, 0.99, r + (n2 - 0.5) * 0.1) * 0.6, 0.0, 1.0);
          diffuseColor.rgb = mix(mix(vec3(0.08, 0.32, 0.38), vec3(0.2, 0.55, 0.56), smoothstep(0.35, 1.0, r)), vec3(0.7, 0.78, 0.8), foam * (0.5 + 0.6 * n2)) * diffuse; diffuseColor.a = mix(0.82, 0.95, foam) * opacity; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 0.12; vec2 q = vP; float sp = smoothstep(4.6, 0.6, length(vP - vec2(${hit[0].toFixed(2)}, ${hit[1].toFixed(2)})));
          #define PH(p) (texture2D(tNoise, (p) * 0.16 + vec2(uTime * 0.04, uTime * 0.06)).a + texture2D(tNoise, (p) * 0.37 - vec2(uTime * 0.07, uTime * 0.03)).g * 0.6)
          float h0 = PH(q); vec3 rn = vec3((h0 - PH(q + vec2(e, 0.0))) / e, 0.0, (h0 - PH(q + vec2(0.0, e))) / e) * (0.12 + 0.35 * sp); normal = normalize(normal + (viewMatrix * vec4(rn, 0.0)).xyz); }`);
    };
    m.customProgramCacheKey = () => 'pool' + R0 + hit; return m;
  }
  function waterfall(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), R = K.rng(77), b = B({ crease: 32 }), H = 8.2; K.pad(x, z, 6.4, 6.0, ry, y0, 4);
    { const [px, pz] = local(x, z, ry, 0, 1.7); K.pad(px, pz, 2.0, null, 0, y0 - 0.85, 2.6); }
    const wet = (X, Y, Z) => sm(2.3, 1.2, Math.abs(X)) * sm(-4.5, -2.2, Z) * 0.75 + sm(1.0, 0.1, Y) * 0.5, col = rockC('#7b7468', '#a59c8b', '#6d8446', (X, Y, Z) => clamp(wet(X, Y, Z), 0, 1)); b.mat('rock');
    // 절벽: 반달 모양으로 세 단을 쌓고 가운데를 터 줌
    const rk = (px, py, pz, sx, sy, sz, s) => b.add(K.chisel(s, 3, 9, 0.05), col, px, py, pz, (R() - 0.5) * 0.25, R() * 6.3, (R() - 0.5) * 0.25, sx, sy, sz);
    for (let k = 0; k < 11; k++) { const a = lerp(-0.12, PI + 0.12, k / 10), r = 5.6; rk(Math.cos(a) * r * 1.12, 1.0 + R() * 0.4, -0.4 - Math.sin(a) * r * 0.86, 1.7 + R() * 0.5, 2.3 + R() * 0.6, 1.6 + R() * 0.4, k + 1); }
    for (let k = 0; k < 9; k++) { const a = lerp(0.18, PI - 0.18, k / 8), r = 5.3, m = Math.abs(k - 4); rk(Math.cos(a) * r * 1.05, 3.7 + (m < 4 ? 0.5 : -0.5) + R() * 0.4, -0.9 - Math.sin(a) * r * 0.86, 1.8 + R() * 0.4, 2.1 + R() * 0.5, 1.6 + R() * 0.3, k + 21); }
    for (let k = 0; k < 7; k++) { const a = lerp(0.42, PI - 0.42, k / 6), r = 5.4, m = Math.abs(k - 3); if (m === 0) continue; rk(Math.cos(a) * r * 1.0, 6.4 + (m === 1 ? 0.7 : m === 2 ? 0.1 : -0.9) + R() * 0.3, -1.4 - Math.sin(a) * r * 0.82, 1.8 + R() * 0.3, 1.9 + R() * 0.4, 1.7 + R() * 0.3, k + 41); }
    rk(0, 5.4, -5.9, 2.6, 2.65, 1.7, 61); rk(-2.35, 8.0, -5.4, 1.15, 1.35, 1.2, 62); rk(2.45, 7.85, -5.3, 1.2, 1.25, 1.15, 63); rk(0, 2.6, -5.3, 2.7, 2.6, 1.4, 64); rk(0, 3.5, -7.4, 5.0, 4.6, 2.1, 65); rk(-4.2, 2.2, -5.4, 3.0, 3.6, 2.2, 66); rk(4.2, 2.2, -5.4, 3.0, 3.4, 2.2, 67);
    // 물속 · 둘레 돌
    for (let k = 0; k < 20; k++) { const a = lerp(-0.55, PI + 0.55, k / 19) + PI, r = 4.35 + R() * 0.35, s = 0.42 + R() * 0.38; if (Math.abs(Math.sin(a) + 1) < 0.02) continue; const px = Math.cos(a) * r, pz = 1.5 - Math.sin(a) * r * 0.92; if (pz > 5.2 && Math.abs(px) < 1.1) continue; rk(px, 0.05 + s * 0.25, pz, s * 1.2, s * 0.8, s, k + 80); }
    rk(-1.5, -0.25, -0.9, 0.8, 0.6, 0.7, 101); rk(1.7, -0.35, -0.5, 0.65, 0.55, 0.6, 102); rk(1.2, -0.45, 3.0, 0.5, 0.45, 0.45, 103);
    g.add(b.mesh());
    // 물
    const hit = [0, -1.0], main = new THREE.Mesh(ribbon([[0, H - 0.05, -6.2], [0, H, -5.2], [0, H - 0.18, -4.3], [0, H - 1.3, -3.55], [0, H * 0.55, -2.75], [0, H * 0.22, -2.2], [0, -0.3, -1.75]], v => 1.15 + 0.35 * sm(0.3, 1, v), 14), fallMat({ len: 9, sp: 1.25, wide: 2.8 })); main.renderOrder = 4; g.add(main);
    const back = new THREE.Mesh(ribbon([[0, H - 0.1, -5.4], [0, H - 0.35, -4.45], [0, H * 0.5, -3.3], [0, -0.3, -2.5]], v => 1.3 + 0.2 * v, 10), fallMat({ len: 9, sp: 1.0, wide: 3.4 })); back.renderOrder = 3; g.add(back);
    [[-3.25, 5.2, -3.7, 0.26], [3.6, 4.6, -3.4, 0.2]].forEach(([px, py, pz, w]) => { const q = new THREE.Mesh(ribbon([[px, py, pz - 0.5], [px, py - 0.05, pz + 0.35], [px, py * 0.55, pz + 0.95], [px, -0.2, pz + 1.3]], v => w * (1 + v * 0.7), 5, 0.06), fallMat({ len: 6, sp: 1.1, wide: 0.8, fade: 0 })); q.renderOrder = 3; g.add(q); });
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.55, 48), poolMat(4.55, [0, -2.9])); pool.rotation.x = -PI / 2; pool.scale.y = 0.94; pool.position.set(0, -0.06, 1.5); pool.receiveShadow = true; pool.renderOrder = 2; pool.userData.noCol = true; g.add(pool); for (const m of [main, back]) m.userData.noCol = true;
    // 물안개 · 물방울 · 무지개
    const mist = []; for (let k = 0; k < 9; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.smokeTex(), color: '#f4fbff', transparent: true, opacity: 0, depthWrite: false })); s.userData.noCol = true; g.add(s); mist.push([s, R() * 9, R()]); }
    const N = 70, dp = new Float32Array(N * 3), ds = []; for (let k = 0; k < N; k++) ds.push([(R() - 0.5) * 2.6, R(), R() * 6.3, 0.6 + R() * 1.7]); const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); const drops = new THREE.Points(dg, new THREE.PointsMaterial({ map: K.glowTexture(), color: '#eaf8ff', size: 0.11, transparent: true, opacity: 0.8, depthWrite: false })); drops.frustumCulled = false; g.add(drops);
    const bow = new THREE.Mesh(new THREE.RingGeometry(3.3, 3.95, 60, 1, 0.12, PI - 0.24), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexColors: true, map: tex(8, 64, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h);['#ff000000', '#ff5a4a', '#ffb14a', '#fff35a', '#5ae06a', '#4aa8ff', '#9a5aff', '#9a5aff00'].forEach((q, i) => gr.addColorStop(i / 7, q)); c.fillStyle = gr; c.fillRect(0, 0, w, h); }) }));
    { const p = bow.geometry.attributes.position, uv = bow.geometry.attributes.uv, cl = []; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, 0.5, clamp((r - 3.3) / 0.65, 0, 1)); const a = Math.atan2(p.getY(i), p.getX(i)), f = sm(0.1, 0.8, a) * sm(PI - 0.1, PI - 0.8, a); cl.push(f, f, f); } bow.geometry.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); } bow.position.set(0.4, 0.1, 0.4); bow.userData.noCol = true; bow.renderOrder = 6; g.add(bow);
    K.anims.push((dt, t) => { if (!g.visible) return; for (const [s, o, q] of mist) { const u = (t * 0.32 + o) % 1; s.position.set(Math.sin(o * 7) * 1.7 * (0.6 + u), 0.1 + u * 2.6, -1.4 + u * 1.9 + q * 0.6); s.scale.setScalar(1.2 + u * 2.6); s.material.opacity = Math.sin(u * PI) * 0.3 * (1 - K.day.n * 0.55); } for (let k = 0; k < N; k++) { const [a, o, c, v] = ds[k], u = (t * 0.9 + o) % 1; dp[k * 3] = a + Math.cos(c) * v * u * 0.8; dp[k * 3 + 1] = 0.05 + (v * 2.1 * u - 3.4 * u * u) * 1.1; dp[k * 3 + 2] = -1.7 + Math.abs(Math.sin(c)) * v * u * 1.2; } dg.attributes.position.needsUpdate = true; bow.material.opacity = 0.2 * (1 - K.day.n) * (0.75 + 0.25 * Math.sin(t * 0.4)); });
    // 이름 돌 · 옆 나무 · 풀
    const sb = B({ crease: 34 }); sb.mat('rock').add(K.chisel(7, 4, 6, 0.03), rockC('#8d8577', '#b3aa98', '#74893f'), 0, 0.75, 0, 0, 0.2, 0.03, 1.75, 1.15, 0.5); const sg = new THREE.Group(); sg.add(sb.mesh()); const nm = K.textPlane('은평구의 폭포', 2.35, { fg: '#fdf8ea', stroke: '#2f2a22', size: 90, glow: 0.12 }); nm.position.set(0, 0.95, 0.6); nm.rotation.x = -0.1; sg.add(nm); sg.position.set(5.2, 0, 5.9); sg.rotation.y = -0.2; g.add(sg);
    const pl = (t, lx, lz, s, dy) => { const [px, pz] = local(x, z, ry, lx, lz); K.plant(t, px, pz, R() * 6, s, 1, dy != null ? y0 + dy : null); };
    pl('pine', -3.4, -6.4, 0.9, 7.6); pl('pine', 3.7, -6.7, 1.05, 7.2); pl('bush', -1.9, -6.6, 1.0, 8.5); pl('bush', 2.6, -6.5, 1.1, 8.4); for (const [a, c, s] of [[-5.6, 3.4, 1.2], [5.9, 2.6, 1.1], [-6.4, 0.8, 1.4], [-4.7, 5.0, 0.9], [6.5, 4.4, 1.2]]) pl('fern', a, c, s); for (const [a, c] of [[-4.4, 1.4], [4.5, 0.6], [-4.1, 3.4]]) pl('broad', a, c, 1.1);
    put(g, x, z, ry, 8, 300, y0); K.obox(...local(x, z, ry, 0, -5.8), 12.5, 4.6, ry); for (const [a, c, r] of [[-5.6, -2.6, 1.7], [5.6, -2.6, 1.7], [4.6, 5.6, 1.1]]) K.circle(...local(x, z, ry, a, c), r);
    const [tx, tz] = local(x, z, ry, 0, 4.4); talk('fall', '은평구의 폭포', tx, tz, { rr: 1.6, h: 2.2 }); ref.fall = { x, z, ry, pool: local(x, z, ry, 0, 1.5) }; return true;
  }

  // =====================================================================
  //  수능 케인 영역 시험장
  // =====================================================================
  function examHall(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), b = B(), W = 6.4; K.pad(x, z, 4.8, 4.4, ry, y0, 3);
    // 교문
    const gz = 4.0; b.mat('brick'); for (const e of [-1, 1]) { b.add(new THREE.BoxGeometry(0.86, 2.7, 0.86, 1, 5, 1), '#a4593f', e * 2.55, 1.35, gz); b.mat('stone').add(rbox(1.06, 0.26, 1.06, 0.05, 0.03), '#cfc6b4', e * 2.55, 0.12, gz).add(rbox(1.08, 0.18, 1.08, 0.05, 0.03), '#cfc6b4', e * 2.55, 2.78, gz).addM(sqL([[0.42, 0], [0.42, 0.06], [0.2, 0.26], [0.001, 0.3]]), '#cfc6b4', M4(e * 2.55, 2.87, gz, 0, 0, 0, 1, 1, 1)).mat('brick'); }
    b.mat('metal'); for (const e of [-1, 1]) { const Rm = M4(e * 2.1, 0, gz, 0, e * -1.95, 0, 1, 1, 1); for (let k = 0; k < 8; k++) b.addM(G.cyl8, '#2f3a34', Rm.clone().multiply(M4(-e * (0.14 + k * 0.22), 0.98, 0, 0, 0, 0, 0.022, 1.7 + Math.sin(k / 7 * PI) * 0.22, 0.022))).addM(cone3(0.045, 0.14), '#c9a03a', Rm.clone().multiply(M4(-e * (0.14 + k * 0.22), 1.9 + Math.sin(k / 7 * PI) * 0.11, 0, 0, 0, 0, 1, 1, 1))); for (const y of [0.3, 0.95, 1.6]) b.addM(G.box, '#2f3a34', Rm.clone().multiply(M4(-e * 0.92, y, 0, 0, 0, 0, 1.72, 0.05, 0.04))); }
    b.mat('metal'); for (const e of [-1, 1]) b.add(G.cyl8, '#4b535b', e * 2.55, 3.65, gz, 0, 0, 0, 0.035, 1.3, 0.035);
    // 바닥 보도블록 · 칠판 · 책상
    b.mat('stone'); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 2; j++) b.add(rbox(0.94, 0.12, 0.94, 0.03, 0.02), ['#b9ae9a', '#aca08b', '#c4baa7'][(i * 5 + j * 3 + 40) % 3], i * 0.98, 0.0, j * 0.98 + 0.1);
    const T = 0.06; b.mat('wood').add(rbox(4.2, 1.72, 0.1, 0.04, 0.02), '#8a5f37', 0, T + 1.62, -3.35); b.mat('metal'); for (const e of [-1, 1]) b.add(G.cyl8, '#5b646d', e * 1.9, T + 1.25, -3.42, 0, 0, 0, 0.035, 2.5, 0.035).add(rbox(0.09, 0.07, 0.9, 0.02, 0.01), '#5b646d', e * 1.9, T + 0.09, -3.42); b.mat('wood').add(rbox(3.9, 0.06, 0.16, 0.02, 0.01), '#8a5f37', 0, T + 0.78, -3.24).mat('none'); for (let k = 0; k < 5; k++) b.add(G.cyl8, ['#ffffff', '#ffd43b', '#ff8787', '#ffffff', '#74c0fc'][k], -0.9 + k * 0.17, T + 0.83, -3.22, 0, 0, PI / 2, 0.012, 0.09, 0.012); b.mat('wood').add(rbox(0.24, 0.07, 0.1, 0.02, 0.01), '#5a3b25', 0.8, T + 0.84, -3.23);
    const seats = [], top = rbox(0.92, 0.045, 0.56, 0.03, 0.012); // rbox 는 xy 가 넓은 면이라 눕혀 씀
    void top; const dt = new THREE.ExtrudeGeometry(rrect(0.92, 0.56, 0.05), { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 5 }); dt.rotateX(-PI / 2); const st0 = new THREE.ExtrudeGeometry(rrect(0.42, 0.4, 0.07), { depth: 0.025, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 5 }); st0.rotateX(-PI / 2); const bk0 = new THREE.ExtrudeGeometry(rrect(0.42, 0.24, 0.07), { depth: 0.022, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 5 });
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) {
      const X = (i - 1) * 1.75 + Math.sin(i * 3 + j) * 0.05, Z = -0.95 + j * 1.75, a = Math.sin(i * 7 + j * 3) * 0.05, Q = M4(X, T, Z, 0, a, 0, 1, 1, 1), A = (geo, c, m) => b.addM(geo, c, Q.clone().multiply(m));
      b.mat('wood'); A(dt, '#c99b61', M4(0, 0.7, 0, 0, 0, 0, 1, 1, 1)); A(rbox(0.8, 0.12, 0.42, 0.02, 0.01), '#a97d49', M4(0, 0.62, 0, 0, 0, 0, 1, 1, 1)); b.mat('metal'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) A(G.cyl8, '#7b858e', M4(sx * 0.39, 0.33, sz * 0.21, 0, 0, 0, 0.016, 0.66, 0.016)); for (const sx of [-1, 1]) A(G.box, '#7b858e', M4(sx * 0.39, 0.12, 0, 0, 0, 0, 0.022, 0.022, 0.42));
      b.mat('wood'); A(st0, '#b98a52', M4(0, 0.42, 0.62, 0, 0, 0, 1, 1, 1)); A(bk0, '#b98a52', M4(0, 0.78, 0.82, -0.1, 0, 0, 1, 1, 1)); b.mat('metal'); for (const sx of [-1, 1]) { A(G.cyl8, '#7b858e', M4(sx * 0.17, 0.21, 0.47, 0, 0, 0, 0.014, 0.43, 0.014)); A(G.cyl8, '#7b858e', M4(sx * 0.17, 0.43, 0.81, -0.04, 0, 0, 0.014, 0.88, 0.014)); }
      seats.push([X, Z, a]);
    }
    // 응원 상자: 엿 · 보온 도시락
    b.mat('planks').add(rbox(1.1, 0.62, 0.6, 0.03), '#a07a4e', 3.35, T + 0.31, 0.4); b.mat('metal').add(G.cyl20, '#c92a2a', 3.1, T + 0.8, 0.4, 0, 0, 0, 0.13, 0.34, 0.13).add(G.cyl20, '#ced4da', 3.1, T + 1.01, 0.4, 0, 0, 0, 0.1, 0.1, 0.1).add(G.cyl20, '#1c7ed6', 3.42, T + 0.77, 0.45, 0, 0, 0, 0.13, 0.28, 0.13).add(G.cyl20, '#ced4da', 3.42, T + 0.95, 0.45, 0, 0, 0, 0.1, 0.1, 0.1); b.mat('skin'); for (let k = 0; k < 9; k++) b.add(rbox(0.05, 0.03, 0.22, 0.012, 0.008), '#e8b96a', 3.72 + (k % 3) * 0.06 - 0.05, T + 0.64 + Math.floor(k / 3) * 0.032, 0.32 + (k % 2) * 0.04, 0, k * 0.4, 0);
    g.add(b.mesh());
    const paper = tex(256, 340, (c, w, h) => { c.fillStyle = '#fbf9f2'; c.fillRect(0, 0, w, h); c.fillStyle = '#222'; txt(c, '2027학년도 대학수학능력시험', w / 2, 20, 15, '#222', { w: 700 }); txt(c, '케인 영역', w / 2, 48, 30, '#111'); c.fillRect(12, 70, w - 24, 2); c.strokeStyle = '#999'; c.lineWidth = 1; for (let q = 0; q < 2; q++) for (let k = 0; k < 13; k++) { c.fillStyle = '#777'; const X = 16 + q * 120; c.fillRect(X, 84 + k * 19, k % 4 ? 96 - (k * 13 + q * 7) % 34 : 60, k % 4 ? 3 : 5); } c.beginPath(); c.moveTo(w / 2, 76); c.lineTo(w / 2, h - 12); c.stroke(); });
    const pg = new THREE.PlaneGeometry(0.24, 0.32), pm = new THREE.MeshStandardMaterial(Object.assign({ map: paper, roughness: 0.9, emissive: '#fff', emissiveMap: paper, emissiveIntensity: 0.06 }, DEC)), pb = B(); pb.mat('none');
    seats.forEach(([X, Z, a], k) => { const m = new THREE.Mesh(pg, pm); m.rotation.set(-PI / 2, 0, a + (k % 2 ? 0.12 : -0.08)); m.position.set(X - 0.08, T + 0.752, Z + 0.02); m.receiveShadow = true; g.add(m); pb.add(G.cyl6, ['#f59f00', '#1c7ed6', '#2f9e44'][k % 3], X + 0.2, T + 0.753, Z + 0.05, PI / 2, 0, 0.5 + k, 0.007, 0.17, 0.007).add(rbox(0.05, 0.022, 0.03, 0.006, 0.004), '#f1f3f5', X + 0.3, T + 0.755, Z - 0.1, 0, k, 0); }); g.add(pb.mesh());
    const bd = tex(1024, 400, (c, w, h) => { c.fillStyle = '#23483b'; c.fillRect(0, 0, w, h); for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(255,255,255,${0.012 + (k % 5) * 0.006})`; c.fillRect((k * 173) % w, (k * 97) % h, 160, 26); } txt(c, '1교시 케인 영역', w / 2, 74, 74, '#f8f9fa', { w: 800 }); txt(c, '20문항 · 시험 시간: 자 조용~ 하는 동안', w / 2, 158, 40, '#ffec99', { w: 700 }); txt(c, '※ 20번 문제에 약간의 오류가 있음', w / 2, 226, 40, '#ffa8a8', { w: 700 }); txt(c, '듣기 평가: 몬더그린', w * 0.27, 316, 38, '#d0ebff', { w: 700 }); txt(c, '부정행위 → 법회', w * 0.73, 316, 38, '#d8f5a2', { w: 700 }); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4; c.strokeRect(40, 276, w * 0.45, 80); c.strokeRect(w * 0.53, 276, w * 0.42, 80); });
    const bp = plate(bd, 4.0, 1.55, { glow: 0.1 }); bp.position.set(0, T + 1.64, -3.293); g.add(bp);
    const bn = tex(1600, 210, (c, w, h) => { c.fillStyle = '#fbfbf8'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c4fa0'; c.fillRect(0, 0, w, 16); c.fillRect(0, h - 16, w, 16); txt(c, '2027학년도 대학수학능력시험', w / 2, 66, 58, '#1c4fa0'); txt(c, '케인 영역 시험장', w / 2, 144, 84, '#c92a2a'); });
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 0.66, 20, 2), new THREE.MeshStandardMaterial({ map: bn, roughness: 0.9, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: bn, emissiveIntensity: 0.12 })); cl.castShadow = true; cl.position.set(0, 3.85, gz); const bz = cl.geometry.attributes.position; g.add(cl); K.anims.push((d, t) => { if (!g.visible) return; for (let i = 0; i < bz.count; i++) { const u = bz.getX(i) / 2.5; bz.setZ(i, (1 - u * u) * 0.13 * Math.sin(t * 1.7 + u * 3) + 0.02); } bz.needsUpdate = true; });
    const sn = K.textPlane('케인 영역 시험장', 0.9, { bg: 'rgba(30,60,48,1)', fg: '#fff3bf', size: 44, glow: 0.2 }); sn.scale.set(0.76, 0.9, 1); sn.position.set(-2.55, 1.7, gz + 0.445); g.add(sn); const s3 = K.textPlane('케트키 가동!', 0.7, { bg: 'rgba(201,42,42,1)', fg: '#fff', size: 44, glow: 0.2 }); s3.position.set(2.55, 1.7, gz + 0.445); g.add(s3); const s4 = K.textPlane('수험생 엿', 0.8, { bg: 'rgba(255,244,214,1)', fg: '#7a4a1c', size: 48, glow: 0.12 }); s4.position.set(3.35, T + 0.32, 0.712); g.add(s4);
    put(g, x, z, ry, 5.6, 170, y0); void W; const [sx, sz] = local(x, z, ry, seats[4][0], seats[4][1] + 0.95), seat = local(x, z, ry, seats[4][0], seats[4][1] + 0.6);
    talk('exam', '수능 케인 영역 시험장', sx, sz, { rr: 1.6, h: 2.2, seat, sy: y0 + T, face: ry + PI, cam: [...local(x, z, ry, 1.9, -2.6), y0 + 2.0], look: [...local(x, z, ry, 0, 1.0), y0 + 1.0] }); return true;
  }

  // =====================================================================
  //  두쫀쿠 공방 (버터 대신 마가린, 너무 큰 마시멜로)
  // =====================================================================
  const COCOA = (lo, hi) => { const a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color(); return (x, y, z) => c.copy(a).lerp(b, sm(0.3, 0.75, K.vnoise(x * 26 + 2, z * 26 + y * 21, 6))); };
  function dubai(b, px, py, pz, s, cut, seed) { // 코코아 가루 묻은 쫀득한 공 (cut: 반 갈라 속이 보임)
    b.mat('skin'); const cc = COCOA('#6a4125', '#a87145'); if (!cut) { b.add(K.blob(seed % 6, 3, 0.05), cc, px, py + s * 0.84, pz, 0, seed, 0, s, s * 0.88, s); return; }
    const Q = M4(px, py + s * 0.84, pz, 0, cut, 0, s, s * 0.88, s), h = new THREE.SphereGeometry(1, 28, 18, 0, PI); b.addM(h, cc, Q.clone().multiply(M4(0, 0, 0, 0, PI, 0, 1, 1, 1))); b.addM(new THREE.RingGeometry(0.8, 1.0, 40), '#5a3520', Q.clone().multiply(M4(0, 0, 0.0, 0, 0, 0, 1, 1, 1))); b.addM(new THREE.CircleGeometry(0.8, 36), '#8fa63c', Q.clone().multiply(M4(0, 0, -0.01, 0, 0, 0, 1, 1, 1))); const R = K.rng(seed * 7 + 3);
    for (let k = 0; k < 46; k++) { const a = R() * 6.3, r = Math.sqrt(R()) * 0.7; b.addM(G.cyl5, ['#c9b04c', '#a9b84a', '#dcc77a', '#7f9634'][k % 4], Q.clone().multiply(M4(Math.cos(a) * r, Math.sin(a) * r, 0.02, R() * 3, R() * 3, R() * 3, 0.018, 0.2 + R() * 0.14, 0.018))); }
  }
  function awning(b, w, d, y, z0, cols, n = 9) { // 줄무늬 차양 (앞쪽 끝이 물결)
    for (let k = 0; k < n; k++) { const u0 = -w / 2 + w * k / n, u1 = u0 + w / n, P = [], I = [], N = 8; for (let i = 0; i <= N; i++) { const t = i / N, zz = z0 + d * t, yy = y - 0.34 * t - 0.12 * Math.sin(t * PI); P.push(u0, yy, zz, u1, yy, zz, u0, yy - 0.03, zz, u1, yy - 0.03, zz); } for (let i = 0; i < N; i++) { const a = i * 4; I.push(a, a + 4, a + 1, a + 1, a + 4, a + 5, a + 2, a + 3, a + 6, a + 3, a + 7, a + 6); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setIndex(I); b.mat('fabric').addM(q, cols[k % cols.length], M4(0, 0, 0, 0, 0, 0, 1, 1, 1)); const s = new THREE.Shape(); s.moveTo(u0, 0); s.lineTo(u1, 0); s.lineTo(u1, -0.12); s.quadraticCurveTo((u0 + u1) / 2, -0.32, u0, -0.12); s.closePath(); b.addM(new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false, curveSegments: 8 }), cols[k % cols.length], M4(0, y - 0.34, z0 + d - 0.01, 0, 0, 0, 1, 1, 1)); }
  }
  function bakery(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), b = B(), R = K.rng(18); K.pad(x, z, 2.8, 2.2, ry, y0, 3);
    b.mat('planks'); for (let k = 0; k < 11; k++) b.add(G.box, ['#9a754a', '#8b683f', '#a98253'][k % 3], -2.5 + k * 0.5, 0.05, 0, 0, Math.sin(k * 5) * 0.008, 0, 0.485, 0.1, 3.7);
    const F = 0.1; b.mat('wood'); for (const sx of [-1, 1]) { b.add(rbox(0.13, 2.95, 0.13, 0.02), '#6a4527', sx * 2.35, F + 1.47, -1.45).add(rbox(0.13, 2.55, 0.13, 0.02), '#6a4527', sx * 2.35, F + 1.27, 0.75).add(rbox(0.1, 0.12, 2.3, 0.02), '#6a4527', sx * 2.35, F + 2.7, -0.4, 0.17, 0, 0); } b.add(rbox(4.9, 0.14, 0.12, 0.02), '#6a4527', 0, F + 2.92, -1.45).add(rbox(4.9, 0.14, 0.12, 0.02), '#6a4527', 0, F + 2.52, 0.75);
    b.mat('planks').add(new THREE.BoxGeometry(4.6, 2.5, 0.08), '#c9a876', 0, F + 1.35, -1.47); awning(b, 5.1, 2.75, F + 3.06, -1.55, ['#2f9e6b', '#fff6e2'], 11);
    // 계산대: 유리 진열장 + 쟁반 위 아홉 개
    b.mat('wood').add(rbox(3.1, 0.92, 0.78, 0.05), '#7a4f2d', -0.55, F + 0.46, 0.55).mat('planks'); for (let k = 0; k < 6; k++) b.add(rbox(0.44, 0.7, 0.04, 0.03, 0.012), '#8d6038', -1.8 + k * 0.5, F + 0.46, 0.95); b.mat('stone').add(rbox(3.3, 0.07, 0.94, 0.02, 0.02), '#e9e2d2', -0.55, F + 0.955, 0.55); b.mat('metal').add(rbox(1.3, 0.035, 0.76, 0.03, 0.012), '#c9ced3', -1.15, F + 1.005, 0.585);
    for (let k = 0; k < 9; k++) dubai(b, -1.52 + (k % 3) * 0.37, F + 1.03, 0.36 + Math.floor(k / 3) * 0.225, 0.108, 0, k + 1); dubai(b, 0.05, F + 1.0, 0.68, 0.17, -0.25, 3); dubai(b, 0.42, F + 1.0, 0.6, 0.17, 0.35, 5);
    // 재료: 마가린 통 · 너무 큰 마시멜로 · 카다이프
    b.mat('metal').add(rbox(0.36, 0.2, 0.26, 0.06), '#f6d743', 0.75, F + 1.09, 0.42, 0, -0.2, 0).add(rbox(0.39, 0.05, 0.29, 0.06, 0.02), '#fff6cf', 0.75, F + 1.21, 0.42, 0, -0.2, 0); b.mat('skin'); for (let k = 0; k < 5; k++) b.add(rbox(0.3, 0.27, 0.27, 0.1, 0.06), ['#fffdf8', '#ffeef0'][k % 2], 1.45 + (k % 3) * 0.33, F + 0.16 + Math.floor(k / 3) * 0.29, 0.9 + (k % 2) * 0.05, R() * 0.2, R() * 2, R() * 0.2);
    // 오븐: 둥근 화덕 문 안이 달아오름
    b.mat('metal').add(rbox(1.25, 1.75, 0.95, 0.07), '#50565e', 1.55, F + 0.87, -0.85).add(rbox(1.1, 0.12, 0.08, 0.03), '#2f343a', 1.55, F + 1.58, -0.36); for (let k = 0; k < 4; k++) b.add(G.cyl20, '#e9ecef', 1.15 + k * 0.27, F + 1.58, -0.31, PI / 2, 0, 0, 0.05, 0.05, 0.05).add(G.box, '#c92a2a', 1.15 + k * 0.27, F + 1.605, -0.28, 0, 0, 0, 0.012, 0.04, 0.01); b.add(rbox(1.02, 0.86, 0.06, 0.06), '#3a4047', 1.55, F + 0.94, -0.37).add(G.cyl12, '#dee2e6', 1.55, F + 1.42, -0.27, 0, 0, PI / 2, 0.022, 0.8, 0.022).add(rbox(1.02, 0.3, 0.05, 0.04), '#3a4047', 1.55, F + 0.28, -0.37); b.addM(tube(curve([[1.55, F + 1.7, -1.05], [1.55, F + 2.4, -1.05], [1.55, F + 2.75, -1.3], [1.55, F + 2.8, -1.75], [1.55, F + 3.6, -1.85]], 24), 0.1, 14), '#6c757d', M4(0, 0, 0, 0, 0, 0, 1, 1, 1)).add(cone3(0.2, 0.16), '#495057', 1.55, F + 3.72, -1.85);
    // 뒤 선반
    b.mat('wood'); for (const y of [1.45, 2.0]) b.add(rbox(2.6, 0.05, 0.3, 0.015, 0.01), '#7a4f2d', -0.75, F + y, -1.27); for (let k = 0; k < 7; k++) { const X = -1.85 + k * 0.36; b.mat('metal').add(G.cyl20, ['#5b8f3a', '#7b4d2d', '#e8c66a', '#a9b84a', '#5b8f3a', '#fff3bf', '#7b4d2d'][k], X, F + 1.62, -1.27, 0, 0, 0, 0.1, 0.27, 0.1).add(G.cyl20, '#d9b44a', X, F + 1.78, -1.27, 0, 0, 0, 0.105, 0.05, 0.105); } b.mat('fabric'); for (let k = 0; k < 4; k++) b.add(rbox(0.42, 0.3, 0.22, 0.09, 0.05), '#efe2c4', -1.7 + k * 0.52, F + 2.17, -1.27, 0, k * 0.15 - 0.2, 0);
    // 간판: 반 갈린 거대 두쫀쿠
    const gb = B({ crease: 44 }); dubai(gb, 0, 0, 0, 0.78, 0.0001, 11); const gm = gb.mesh(); gm.position.set(-0.9, F + 2.98, -0.2); gm.rotation.y = -0.1; g.add(gm); g.add(b.mesh()); b.mat('wood');
    const om = new THREE.MeshStandardMaterial({ color: '#2a1208', emissive: '#ff7a1f', emissiveIntensity: 0.9, roughness: 0.4 }), ov = new THREE.Mesh(rbox(0.8, 0.56, 0.02, 0.05, 0.005), om); ov.position.set(1.55, F + 0.9, -0.334); g.add(ov); K.anims.push((d, t) => { om.emissiveIntensity = 0.75 + Math.sin(t * 7) * 0.12 + Math.sin(t * 2.3) * 0.15; });
    const s1 = K.textPlane('두쫀쿠 공방', 1.9, { fg: '#fff3d0', stroke: '#3b2414', size: 96, glow: 0.4 }); s1.position.set(1.05, F + 3.24, 0.2); g.add(s1); const s2 = K.textPlane('마가린 (버터 아님)', 0.44, { bg: 'rgba(255,246,207,1)', fg: '#c92a2a', size: 44, glow: 0.15 }); s2.position.set(0.782, F + 1.09, 0.553); s2.rotation.y = -0.2; s2.scale.setScalar(0.76); g.add(s2); const s4 = K.textPlane('마시멜로 (너무 큼)', 1.0, { bg: 'rgba(255,255,255,.95)', fg: '#d6336c', size: 44, glow: 0.12 }); s4.position.set(1.78, F + 0.75, 1.12); g.add(s4); const s5 = K.textPlane('이게 왜 유행인지 모르겠다', 2.2, { bg: 'rgba(60,36,20,1)', fg: '#ffe8cc', size: 56, glow: 0.2 }); s5.position.set(-0.55, F + 0.5, 0.985); g.add(s5);
    K.smokes.push({ bx: 0, by: 0, bz: 0, ph: 0, puffs: [] }); const puffs = [0, 1, 2, 3].map(k => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.smokeTex(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); g.add(s); return s; }); K.anims.push((d, t) => { if (!g.visible) return; puffs.forEach((s, k) => { const u = (t * 0.25 + k / 4) % 1; s.position.set(1.55 + Math.sin(t + k) * 0.12 + u * 0.4, F + 3.85 + u * 1.7, -1.85); s.scale.setScalar(0.35 + u * 1.1); s.material.opacity = Math.sin(u * PI) * 0.4; }); });
    put(g, x, z, ry, 3.2, 170, y0); K.obox(...local(x, z, ry, -0.55, 0.55), 3.3, 0.95, ry); K.obox(...local(x, z, ry, 0, -1.45), 4.8, 0.2, ry); K.obox(...local(x, z, ry, 1.55, -0.85), 1.3, 1.0, ry); K.circle(...local(x, z, ry, 1.75, 0.92), 0.55);
    glow(g, 0, F + 2.4, 0.4, 3.2, x, z, ry); talk('dubai', '두쫀쿠 공방', ...local(x, z, ry, -0.55, 1.7), { rr: 1.2, h: 2.6 }); ref.bakery = { x, z, ry }; return true;
  }

  // =====================================================================
  //  디진다돈까스 + 우유
  // =====================================================================
  function donkatsu(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), b = B(), R = K.rng(5);
    b.mat('metal').addM(lathe([[0.001, 0], [0.62, 0], [0.66, 0.04], [0.6, 0.1], [0.13, 0.16], [0.1, 0.24], [0.1, 0.86], [0.2, 0.92], [0.001, 0.92]], 28), '#4b535b', M4(0, 0, 0, 0, 0, 0, 1, 1, 1)); b.mat('wood').addM(lathe([[0.001, 0.9], [1.05, 0.9], [1.1, 0.93], [1.1, 0.98], [1.05, 1.01], [0.001, 1.01]], 40), '#a8723f', M4(0, 0, 0, 0, 0, 0, 1, 1, 1));
    // 접시 · 돈까스 · 디지게 매운 소스
    b.mat('skin').addM(lathe([[0.001, 0], [0.42, 0], [0.62, 0.05], [0.66, 0.08], [0.6, 0.075], [0.4, 0.035], [0.001, 0.035]], 40), '#f8f5ee', M4(-0.18, 1.015, 0.12, 0, 0, 0, 1, 1, 1));
    const s = new THREE.Shape(); for (let k = 0; k <= 24; k++) { const a = k / 24 * PI2, r = 0.38 * (1 + 0.1 * Math.sin(a * 2 + 0.5) + 0.06 * Math.sin(a * 3)); const X = Math.cos(a) * r * 1.18, Y = Math.sin(a) * r * 0.82; if (k) s.lineTo(X, Y); else s.moveTo(X, Y); } const cg = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.025, bevelSegments: 3 }); cg.rotateX(-PI / 2); b.mat('bark').addM(cg, COCOA('#b8702a', '#dd9d4a'), M4(-0.18, 1.075, 0.12, 0, 0.3, 0, 1, 1, 1));
    b.mat('none'); for (let k = 0; k < 7; k++) b.addM(K.blob(k % 6, 2, 0.12), k % 2 ? '#c21807' : '#d92614', M4(-0.42 + k * 0.08, 1.15, 0.12 + Math.sin(k * 1.7) * 0.1, 0, k, 0, 0.12, 0.03, 0.11)); for (let k = 0; k < 7; k++) b.add(G.sph, '#8fbf4a', 0.22 + R() * 0.14, 1.1, 0.3 + R() * 0.16, 0, 0, 0, 0.022, 0.02, 0.022); for (let k = 0; k < 16; k++) b.add(G.box, k % 3 ? '#cfe3a0' : '#e9f2cf', -0.42 + R() * 0.2, 1.08 + R() * 0.05, 0.42 + R() * 0.12, R(), R() * 6, R(), 0.09, 0.006, 0.006);
    // 우유 대접 (씻어 먹는 용)
    b.mat('skin').addM(lathe([[0.001, 0], [0.12, 0], [0.24, 0.1], [0.28, 0.2], [0.25, 0.2], [0.2, 0.1], [0.001, 0.04]], 32), '#d0ebff', M4(0.62, 1.015, 0.2, 0, 0, 0, 1, 1, 1)); b.mat('none').add(G.cyl20, '#fffef9', 0.62, 1.185, 0.2, 0, 0, 0, 0.255, 0.012, 0.255); b.mat('metal').add(rbox(0.26, 0.5, 0.26, 0.02), '#f8f9fa', 0.52, 1.27, -0.38, 0, 0.3, 0).addM(K.prism(0.26, 0.26, 0.16), '#f8f9fa', M4(0.52, 1.52, -0.38, 0, 0.3, 0, 1, 1, 1)).add(rbox(0.265, 0.12, 0.265, 0.02, 0.01), '#4dabf7', 0.52, 1.12, -0.38, 0, 0.3, 0);
    // 대왕 고추 간판 (꼭지가 위, 끝이 돈까스를 가리킴)
    const cp = curve([[-0.62, 2.72, -0.6], [-0.66, 2.35, -0.6], [-0.74, 1.95, -0.58], [-0.72, 1.6, -0.5], [-0.52, 1.34, -0.36]], 34), cr = t => t > 0.985 ? 0.006 : 0.215 * Math.pow(Math.cos(Math.pow(t, 1.35) * PI / 2), 0.62) * (0.8 + 0.2 * sm(0, 0.12, t)) * (1 + 0.035 * Math.sin(t * 21)); b.mat('none').addM(tube(cp, cr, 26), (X, Y) => Y > 2.6 ? '#b81a0c' : '#dd2413', M4(0, 0, 0, 0, 0, 0, 1, 1, 1));
    b.addM(lathe([[0.225, -0.1], [0.2, -0.02], [0.13, 0.05], [0.05, 0.09], [0.001, 0.1]], 20), '#4d8a2c', M4(-0.62, 2.73, -0.6, 0, 0, 0, 1, 1, 1)).addM(tube(curve([[-0.62, 2.78, -0.6], [-0.6, 2.95, -0.6], [-0.48, 3.08, -0.6]], 10), t => 0.05 - t * 0.012, 10), '#5b9a35', M4(0, 0, 0, 0, 0, 0, 1, 1, 1)); b.mat('metal').add(G.cyl8, '#4b535b', -0.62, 1.75, -0.86, 0, 0, 0, 0.028, 1.75, 0.028).add(G.cyl8, '#4b535b', -0.62, 2.45, -0.75, PI / 2, 0, 0, 0.022, 0.28, 0.022);
    // 의자 둘
    for (const [a, r] of [[0.5, 1.75], [2.5, 1.75]]) { const X = Math.cos(a) * r, Z = Math.sin(a) * r; b.mat('metal').addM(lathe([[0.001, 0], [0.24, 0], [0.24, 0.03], [0.05, 0.06], [0.04, 0.44], [0.001, 0.44]], 18), '#4b535b', M4(X, 0, Z, 0, 0, 0, 1, 1, 1)); b.mat('fabric').addM(lathe([[0.001, 0.43], [0.24, 0.43], [0.27, 0.48], [0.24, 0.54], [0.001, 0.55]], 24), '#c92a2a', M4(X, 0, Z, 0, 0, 0, 1, 1, 1)); }
    g.add(b.mesh()); const s1 = K.textPlane('디진다돈까스', 1.5, { fg: '#fff3bf', stroke: '#8c1007', size: 90, glow: 0.45 }); s1.position.set(0.42, 2.35, -0.6); g.add(s1); const s2 = K.textPlane('우유 (씻어 먹는 용)', 0.62, { bg: 'rgba(255,255,255,.95)', fg: '#1864ab', size: 44, glow: 0.15 }); s2.position.set(0.62, 1.36, 0.22); s2.rotation.x = -0.15; g.add(s2);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#ff5a1f', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.3, depthWrite: false })); fl.position.set(-0.18, 1.3, 0.12); fl.scale.set(1.1, 0.8, 1); g.add(fl); const pf = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.smokeTex(), color: '#ffd9cc', transparent: true, opacity: 0, depthWrite: false })); g.add(s); return s; }); K.anims.push((d, t) => { if (!g.visible) return; fl.material.opacity = 0.22 + Math.sin(t * 6) * 0.06; pf.forEach((s, k) => { const u = (t * 0.45 + k / 3) % 1; s.position.set(-0.18 + Math.sin(t * 2 + k * 2) * 0.08, 1.18 + u * 0.9, 0.12); s.scale.setScalar(0.2 + u * 0.5); s.material.opacity = Math.sin(u * PI) * 0.35; }); });
    put(g, x, z, ry, 2.2, 140, y0); K.circle(x, z, 1.0); talk('donkatsu', '디진다돈까스', ...local(x, z, ry, 0, 1.5), { rr: 1.0, h: 2.8 }); return true;
  }

  // =====================================================================
  //  방음부스 (바닥에 지하실 문)
  // =====================================================================
  function booth(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), b = B(); K.pad(x, z, 2.9, 2.6, ry, y0, 3); const st = ref.booth = { open: 0 };
    const W = 4.2, D = 3.6, H = 2.75, F = 0.22; b.mat('concrete').add(rbox(W + 0.7, 0.4, D + 1.3, 0.06), '#8f8f92', 0, F - 0.2, 0.35); b.mat('fabric').add(G.box, '#3c3530', 0, F + 0.012, -0.1, 0, 0, 0, W - 0.3, 0.02, D - 0.3);
    const wall = '#5d6272', edge = '#2b2e37'; b.mat('fabric'); b.add(rbox(W, H, 0.24, 0.03), wall, 0, F + H / 2, -D / 2).add(rbox(0.24, H, D, 0.03), wall, -W / 2, F + H / 2, 0).add(rbox(0.24, H, D, 0.03), wall, W / 2, F + H / 2, 0); b.add(rbox(1.35, H, 0.24, 0.03), wall, -W / 2 + 0.68, F + H / 2, D / 2).add(rbox(1.35, 0.95, 0.24, 0.03), wall, W / 2 - 0.68, F + 0.48, D / 2).add(rbox(1.35, 0.5, 0.24, 0.03), wall, W / 2 - 0.68, F + H - 0.25, D / 2).add(rbox(1.6, 0.42, 0.24, 0.03), wall, 0, F + H - 0.21, D / 2);
    b.mat('metal'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(rbox(0.3, H + 0.06, 0.3, 0.04), edge, sx * W / 2, F + H / 2, sz * D / 2); b.mat('fabric').add(rbox(W + 0.5, 0.24, D + 0.5, 0.05), '#363944', 0, F + H + 0.12, 0); for (const sx of [-1, 1]) b.mat('metal').add(rbox(0.1, 2.3, 0.3, 0.03), edge, sx * 0.74, F + 1.15, D / 2); b.add(rbox(1.6, 0.1, 0.3, 0.03), edge, 0, F + 2.34, D / 2);
    // 안쪽 흡음 스펀지 (피라미드 무늬)
    const py = new THREE.ConeGeometry(0.16, 0.14, 4); py.rotateY(PI / 4); b.mat('fabric'); for (let i = 0; i < 14; i++) for (let j = 0; j < 8; j++) b.addM(py, (i + j) % 2 ? '#9d78b8' : '#83609c', M4(-1.52 + i * 0.234, F + 0.78 + j * 0.234, -D / 2 + 0.19, PI / 2, 0, 0, 1, 1, 1)); for (const e of [-1, 1]) for (let i = 0; i < 11; i++) for (let j = 0; j < 8; j++) b.addM(py, (i + j) % 2 ? '#9d78b8' : '#83609c', M4(e * (W / 2 - 0.19), F + 0.78 + j * 0.234, -1.2 + i * 0.234, 0, 0, e * PI / 2, 1, 1, 1));
    // 에어컨 (물 샘) · 곰팡이 · 책상
    b.mat('metal').add(rbox(1.3, 0.36, 0.3, 0.08), '#f1f3f5', 0.9, F + 2.36, -D / 2 + 0.3).add(rbox(1.16, 0.05, 0.1, 0.02), '#ced4da', 0.9, F + 2.2, -D / 2 + 0.42); b.mat('wood').add(rbox(1.7, 0.07, 0.62, 0.02), '#6d4a30', -1.05, F + 0.76, -1.25); for (const sx of [-1.82, -0.28]) b.add(rbox(0.07, 0.72, 0.5, 0.02), '#5a3b25', sx, F + 0.36, -1.25); b.mat('metal').add(rbox(0.78, 0.48, 0.05, 0.03), '#1b1e24', -1.05, F + 1.16, -1.36).add(rbox(0.3, 0.03, 0.2, 0.02, 0.01), '#1b1e24', -1.05, F + 0.81, -1.32).add(rbox(0.52, 0.03, 0.18, 0.02, 0.01), '#2b2e37', -1.05, F + 0.81, -1.04);
    b.add(G.cyl12, '#2b2e37', -0.45, F + 1.0, -1.12, 0.3, 0, 0.35, 0.014, 0.5, 0.014).add(G.sph, '#3a3f49', -0.36, F + 1.24, -1.05, 0, 0, 0, 0.055, 0.075, 0.055);
    // 바닥 문 자리 (계단이 내려감)
    const hx = 0.35, hz = 0.45; b.mat('metal').add(rbox(1.5, 0.05, 1.6, 0.04, 0.015), '#6b5a44', hx, F + 0.03, hz); b.mat('none').add(G.box, '#070708', hx, F + 0.06, hz, 0, 0, 0, 1.24, 0.012, 1.34); b.mat('concrete'); for (let k = 0; k < 4; k++) b.add(G.box, ['#5d5c60', '#47464a', '#323135', '#1f1e22'][k], hx, F + 0.069 - k * 0.0012, hz + 0.52 - k * 0.32, 0, 0, 0, 1.16, 0.008, 0.26 - k * 0.02);
    // 말려 있는 카펫
    const roll = []; for (let k = 0; k <= 40; k++) { const a = k / 40 * PI2 * 2.2, r = 0.05 + k / 40 * 0.13; roll.push([Math.cos(a) * r, Math.sin(a) * r]); } b.mat('fabric').addM(tube([V(-0.75, 0, 0), V(0.75, 0, 0)], 0.18, 22), '#8c2f39', M4(hx, F + 0.2, hz + 1.02, 0, 0, 0, 1, 1, 1)); void roll;
    // 앞 계단 · 우체통 표지
    b.mat('concrete').add(rbox(1.7, 0.18, 0.55, 0.04), '#9c9ca0', 0, 0.02, D / 2 + 1.15); g.add(b.mesh());
    // 유리창 · 문짝(열려 있음) · 바닥 문짝
    const wg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.05), K.winMat); wg.position.set(W / 2 - 0.68, F + 1.6, D / 2); g.add(wg); const dr = new THREE.Group(), db = B(); db.mat('fabric').add(rbox(1.36, 2.2, 0.14, 0.03), '#40444f', 0.68, 1.12, 0).mat('metal').add(G.cyl12, '#ced4da', 1.18, 1.05, 0.12, 0, 0, 0, 0.018, 0.3, 0.018).add(rbox(0.42, 0.5, 0.16, 0.04), '#1b2a36', 0.68, 1.6, 0); dr.add(db.mesh()); dr.position.set(-0.68, F + 0.03, D / 2 + 0.1); dr.rotation.y = -1.95; g.add(dr);
    const hd = new THREE.Group(), hb = B(); hb.mat('planks').add(rbox(1.3, 0.08, 1.4, 0.03, 0.02), '#7a5230', 0, 0, 0.7).mat('metal').add(rbox(1.2, 0.03, 0.09, 0.02, 0.01), '#33383f', 0, 0.055, 0.25).add(rbox(1.2, 0.03, 0.09, 0.02, 0.01), '#33383f', 0, 0.055, 1.15).add(G.torus, '#c9ced3', 0, 0.09, 1.22, PI / 2, 0, 0, 0.075, 0.075, 0.09); hd.add(hb.mesh()); hd.position.set(hx, F + 0.09, hz - 0.7); g.add(hd);
    { const cl = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#ffe9c4', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.32, depthWrite: false })); cl.position.set(-0.2, F + 2.0, -0.7); cl.scale.set(3.4, 2.6, 1); g.add(cl); const lb = new THREE.Mesh(G.sph, new THREE.MeshBasicMaterial({ color: '#fff2d6' })); lb.scale.setScalar(0.09); lb.position.set(-0.3, F + 2.45, -0.3); g.add(lb); }
    const under = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#ffd27a', blending: THREE.AdditiveBlending, transparent: true, opacity: 0.35, depthWrite: false })); under.position.set(hx, F + 0.35, hz); under.scale.set(1.8, 1.3, 1); g.add(under);
    // 물 떨어지는 에어컨 · 웅덩이 · 화면 · 표지
    const pud = new THREE.Mesh(new THREE.CircleGeometry(0.62, 30), new THREE.MeshStandardMaterial(Object.assign({ color: '#4b86ad', transparent: true, opacity: 0.55, roughness: 0.04, metalness: 0.2 }, DEC))); pud.rotation.x = -PI / 2; pud.scale.y = 0.6; pud.position.set(1.15, F + 0.03, -1.2); g.add(pud); const dm = new THREE.MeshStandardMaterial({ color: '#a5d8ff', roughness: 0.05, transparent: true, opacity: 0.85 }), dp = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(G.sph, dm); m.scale.set(0.02, 0.034, 0.02); g.add(m); return m; });
    const mold = tex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); const R = K.rng(9); for (let k = 0; k < 90; k++) { const a = R() * 6.3, r = Math.pow(R(), 0.7) * 100, q = 3 + R() * 12; c.fillStyle = `rgba(${28 + R() * 30},${38 + R() * 34},${26 + R() * 18},${0.18 + R() * 0.34})`; c.beginPath(); c.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r * 0.8, q, 0, 7); c.fill(); } }), mp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2), new THREE.MeshStandardMaterial(Object.assign({ map: mold, transparent: true, roughness: 1 }, DEC))); mp.position.set(1.3, F + 0.72, D / 2 + 0.128); g.add(mp);
    const scr = tex(512, 320, (c, w, h) => { c.fillStyle = '#10131a'; c.fillRect(0, 0, w, h); txt(c, '망했음(방음부스 썩음)', w / 2, 74, 44, '#ffe066', { st: '#000' }); txt(c, '에어컨물샘 바닥축축,벽축축', w / 2, 160, 34, '#ffe066', { st: '#000', max: 480 }); txt(c, '나무썩음 (당분간 방송x)', w / 2, 236, 34, '#ffe066', { st: '#000', max: 480 }); }), sp = lit(scr, 0.72, 0.43); sp.position.set(-1.05, F + 1.17, -1.318); g.add(sp);
    const n1 = K.textPlane('방음부스', 1.9, { fg: '#fff', stroke: '#1c1c22', size: 90, glow: 0.4 }); n1.position.set(-1.05, F + H + 0.62, D / 2 + 0.2); g.add(n1); const n2 = K.textPlane('지하실 (출입 금지)', 1.7, { bg: 'rgba(255,212,59,1)', fg: '#201a08', size: 56, glow: 0.3, border: '#201a08' }); n2.position.set(1.08, F + H + 0.56, D / 2 + 0.2); n2.rotation.z = -0.03; g.add(n2); const pb = B(); pb.mat('metal'); for (const X of [-1.7, -0.4, 0.5, 1.7]) pb.add(G.cyl8, '#5b646d', X, F + H + 0.36, D / 2 + 0.15, 0, 0, 0, 0.025, 0.36, 0.025); g.add(pb.mesh());
    K.anims.push((d, t) => { st.k = lerp(st.k || 0, st.open, Math.min(1, d * 4)); if (!g.visible) return; hd.rotation.x = -(0.16 + Math.max(0, Math.sin(t * 9) * Math.sin(t * 0.7) * Math.sin(t * 1.9)) * 0.05) - st.k * 1.6; under.material.opacity = 0.22 + 0.16 * Math.abs(Math.sin(t * 1.3)) + st.k * 0.3; dp.forEach((m, k) => { const u = (t * 0.8 + k / 4) % 1; m.position.set(0.72 + k * 0.17, F + 2.16 - u * u * 2.1, -1.36); }); });
    put(g, x, z, ry, 3.4, 170, y0); for (const [a, c, w, d] of [[0, -D / 2, W, 0.3], [-W / 2, 0, 0.3, D], [W / 2, 0, 0.3, D], [-W / 2 + 0.62, D / 2, 1.25, 0.3], [W / 2 - 0.62, D / 2, 1.25, 0.3]]) K.obox(...local(x, z, ry, a, c), w, d, ry); K.footprints.push({ x, z, w: 4, d: 4 });
    talk('cellar', '방음부스 지하실', ...local(x, z, ry, 0.35, 1.9), { rr: 1.7, h: 1.6, st, out: local(x, z, ry, 0, 4.0), oface: ry }); glow(g, 0, F + 2.2, 0.6, 3, x, z, ry); return true;
  }
  return {
    ref, made, tools: { lathe, sqL, rbox, rrect, archFrame, archPlate, archShape, curve, tube, tex, txt, plate, lit, local, V, M4, fallMat, poolMat, rockC, ribbon, sm, lerp, clamp, SANS },
    setup(kit, findSpot) { K = kit; THREE = K.THREE; G = K.G; spot0 = findSpot; made.length = 0; }, get K() { return K; }, get G() { return G; }, B: o => B(o), put: (...a) => put(...a), talk: (...a) => talk(...a), glow: (...a) => glow(...a), nightMat: (...a) => nightMat(...a),
    parts: { clockTower, waterfall, examHall, bakery, donkatsu, booth },
    build(kit, findSpot) {
      this.setup(kit, findSpot); const P = this.parts, sc = K.scene;
      const at = (n, x, z, r, o, face) => { const n0 = sc.children.length; let ok = 0; try { const p = o && o.fix ? [x, z] : spot0(x, z, r, Object.assign({ slope: 1.8 }, o)); if (p) { ok = 1; P[n](p[0], p[1], face != null ? (Array.isArray(face) ? Math.atan2(face[0] - p[0], face[1] - p[1]) : face) : 0); made.push([n, +p[0].toFixed(1), +p[1].toFixed(1)]); } } catch (e) { console.error('more', n, e); } if (!ok) made.push([n, null]); for (let i = n0; i < sc.children.length; i++) { const u = sc.children[i].userData; if (!u.src) u.src = 'more:' + n; } };
      this.at = at; this.plan(at);
    },
    plan(at) {
      at('clockTower', 34, 38, 4.0, { inTown: true }, 0.38);
      at('waterfall', 109, 55, 7.0, { slope: 2.2 }, [98, 100]);
      at('booth', -48, -4, 3.6, {}, [-40, 6]);
      at('examHall', -60, 26, 5.6, { slope: 1.6 }, [-48, 6]);
      at('bakery', 17, 49, 3.6, {}, [0, 44]);
      at('donkatsu', 91, 112, 2.0, { region: 'city', road: true, arena: true, slope: 0.8 }, [98, 104]);
    },
  };
})();

'use strict';
// =====================================================================
//  뭉탱이 마을: 초가집들이 뭉탱이로 붙어 있는 골목
//  멀리서 보면 시골집, 가까이서 보면 뭉탱이 얼굴 (바가지 머리 지붕 · 안경 창 · 코 차양 · 입 문)
// =====================================================================
const Village3D = (() => {
  const PI = Math.PI, PI2 = PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let K, THREE, G;
  const B = o => K.B(o), houses = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // 고리들을 이어 만든 겉면. f(i, a) → [x, y, z], uv 는 미터 단위
  function loft(ni, seg, f, capTop) {
    const P = [], UV = [], I = [];
    for (let i = 0; i <= ni; i++) { let len = 0, lx = 0, lz = 0; for (let j = 0; j <= seg; j++) { const p = f(i, j / seg * PI2); if (j) len += Math.hypot(p[0] - lx, p[2] - lz); lx = p[0]; lz = p[2]; P.push(p[0], p[1], p[2]); UV.push(j / seg * 20, p[1] + i * 0.2); } void len; }
    for (let i = 0; i < ni; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; I.push(a, c, b, b, c, d); }
    if (capTop) { const n = P.length / 3, p = capTop; P.push(p[0], p[1], p[2]); UV.push(0, p[1]); for (let j = 0; j < seg; j++) { const a = ni * (seg + 1) + j; I.push(a, n, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.userData.uvm = true; return g;
  }
  const se = (a, n) => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), -1 / n); return [c * k, s * k]; };
  const ID = () => K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1);

  // ---------- 바가지 머리 초가지붕 ----------
  // hw, hd: 처마 반폭 · h: 벽 높이 · rh: 지붕 높이
  function thatch(b, hw, hd, h, rh, col, o = {}) {
    const seed = o.seed || 1, seg = K.quality.mobile ? 60 : 108, N = 13, bang = o.bang != null ? o.bang : 0.42, side = o.side != null ? o.side : 1.35;
    const strand = a => K.hash(Math.round(a * 34), seed, 71), dark = new THREE.Color(col), lite = dark.clone().lerp(new THREE.Color(o.tip || '#b89a6a'), o.mix != null ? o.mix : 0.3), c = new THREE.Color();
    const eave = a => { const s = Math.sin(a), front = sm(0.5, 0.82, s); return h - lerp(side, bang, front) + (strand(a) - 0.5) * 0.2 + Math.sin(a * 5 + seed) * 0.05 - (front > 0 ? 0.12 * Math.abs(Math.cos(a)) * front : 0); };
    const f = (i, a) => {
      const ye = eave(a), gv = 1 + 0.02 * Math.sin(a * 38 + seed) + 0.016 * Math.sin(a * 71 + seed * 3) + 0.018 * (strand(a) - 0.5);
      if (i < 3) { const k = [0.84, 0.95, 1.0][i], [x, z] = se(a, 4.2); return [x * hw * k, ye + [0.5, -0.02, 0.1][i], z * hd * k]; }
      const t = (i - 2) / (N - 2), [x, z] = se(a, lerp(4.2, 2.1, Math.min(1, t * 1.4))), r = Math.pow(Math.cos(t * PI / 2), 0.62) * (1 + 0.05 * Math.sin(t * PI)) * lerp(gv, 1, t * t), top = h + rh;
      return [x * hw * r * (1 + 0), lerp(ye + 0.1, top, Math.pow(Math.sin(t * PI / 2), 1.05)) + 0.05 * Math.sin(a * 23 + t * 9 + seed) * (1 - t), z * hd * r];
    };
    const geo = loft(N, seg, f);
    const colf = (x, y, z) => { const a = Math.atan2(z / hd, x / hw), k = K.hash(Math.round(a * 30), Math.round(y * 1.3), seed), lay = 0.5 + 0.5 * Math.sin(y * 7.5 + K.hash(Math.round(a * 14), 3, seed) * 3); return c.copy(dark).lerp(lite, clamp(0.15 + 0.6 * k + 0.25 * sm(h, h + rh, y), 0, 1)).multiplyScalar(0.72 + 0.34 * lay); };
    b.mat('bark').addM(geo, colf, ID(), null, 50);
    // 정수리 뻗친 머리
    for (let k = 0; k < 4; k++) { const a = k * 1.7 + seed; b.add(G.cone8, lite, Math.cos(a) * 0.14, h + rh + 0.1, Math.sin(a) * 0.14, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7, 0.07, 0.62, 0.07); }
  }

  // ---------- 얼굴 집 ----------
  const nameCache = {};
  function faceHouse(x, z, ry, o) {
    const w = o.w || 6.6, d = o.d || 5.8, h = o.h || 3.7, rh = o.rh || 2.6, seed = o.seed || 1, W2 = w / 2, D2 = d / 2, R = K.rng(seed * 131 + 7), g = new THREE.Group(), b = B({ crease: 40 }), gl = [];
    const c = Math.cos(ry), s = Math.sin(ry), L2 = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    let y0 = 1e9; for (const [a, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const [px, pz] = L2(a * W2, q * D2); y0 = Math.min(y0, K.heightAt(px, pz)); }
    K.pad(x, z, W2 + 1.0, D2 + 1.5, ry, y0, 2.6);
    const wall = o.wall || '#e6c9a2', wc = new THREE.Color(wall), wd = wc.clone().multiplyScalar(0.62).lerp(new THREE.Color('#6d6a48'), 0.35), t = new THREE.Color();
    // 벽: 모서리가 둥글고 밑이 조금 퍼진 회벽 (밑동은 때 타고 이끼 낌)
    b.mat('plaster').addM(loft(6, 48, (i, a) => { const [px, pz] = se(a, 5), k = 1 + 0.05 * Math.pow(1 - i / 6, 2) + 0.008 * Math.sin(a * 5 + i * 2 + seed); return [px * W2 * k, (h + 0.5) * i / 6 - 0.1, pz * D2 * k]; }), (px, py, pz) => t.copy(wd).lerp(wc, sm(0.1, 1.5 + 0.5 * Math.sin(px * 2 + pz * 3 + seed), py)), ID(), null, 60);
    // 돌 주춧단: 돌을 하나씩 두름
    b.mat('stone'); for (let k = 0; k < 30; k++) { const a = (k + 0.5) / 30 * PI2, [px, pz] = se(a, 5), q = R(); if (pz > 0.9 && Math.abs(px * W2) < 0.95) continue; b.add(K.blob(seed % 7 + k % 5, 1, 0.12), ['#a79e8e', '#968d7d', '#b5ab99'][k % 3], px * (W2 + 0.1), 0.12 + q * 0.12, pz * (D2 + 0.1), 0, -a + q, 0, 0.46, 0.34 + q * 0.12, 0.3); }
    b.add(G.box, '#8d8477', 0, -0.55, 0, 0, 0, 0, w + 0.1, 0.9, d + 0.1);
    thatch(b, W2 + 0.55, D2 + 0.6, h, rh, o.hair || '#2d2119', { seed, tip: o.tip, mix: o.mix, bang: o.bang });
    const zf = D2 + 0.02, ex = o.ex || w * 0.215, ey = 2.35, er = o.er || 0.6, dk = o.rim || '#211f22';
    // 안경 창 (둥근 유리 + 테 + 살)
    for (const q of [-1, 1]) {
      const X = q * ex, rr = er * (q > 0 && o.wink ? 0.98 : 1);
      b.mat('metal').add(new THREE.TorusGeometry(rr + 0.07, 0.075, 10, 36), dk, X, ey, zf + 0.1);
      b.mat('wood').add(new THREE.TorusGeometry(rr - 0.02, 0.05, 8, 32), '#5a4028', X, ey, zf + 0.05).add(G.box, '#5a4028', X, ey, zf + 0.05, 0, 0, 0, 0.05, rr * 2, 0.05).add(G.box, '#5a4028', X, ey + rr * 0.1, zf + 0.05, 0, 0, 0, rr * 2, 0.05, 0.05);
      gl.push([new THREE.CircleGeometry(rr, 32), K.mat4(X, ey, zf + 0.035, 0, 0, 0, 1, 1, 1)]);
      if (o.iris) b.mat('none').add(G.cyl20, '#3c83c4', X, ey - 0.02, zf + 0.045, PI / 2, 0, 0, rr * 0.46, 0.02, rr * 0.46).add(G.cyl20, '#15151a', X, ey - 0.02, zf + 0.058, PI / 2, 0, 0, rr * 0.2, 0.02, rr * 0.2);
      if (o.wink && q > 0) b.mat('planks').add(G.box, wc.clone().multiplyScalar(0.8), X, ey + rr * 0.42, zf + 0.09, 0, 0, 0, rr * 1.7, rr * 0.9, 0.05);
      // 안경다리는 옆벽까지
      b.mat('metal').add(G.box, dk, q * (ex + rr + 0.07 + (W2 - ex - rr - 0.2) / 2), ey + 0.12, zf + 0.06, 0, 0, 0, Math.max(0.1, W2 - ex - rr - 0.16), 0.075, 0.06).add(G.box, dk, q * (W2 + 0.03), ey + 0.12, D2 - 1.2, 0, 0, 0, 0.06, 0.075, 1.9);
      // 눈썹 들보
      b.mat('wood').add(G.box, o.hair || '#2d2119', X, ey + rr + 0.3, zf + 0.1, 0, 0, q * (o.brow || 0), rr * 1.9, 0.15, 0.16);
      // 볼터치 꽃상자
      b.mat('planks').add(G.box, '#7a5331', X + q * 0.12, ey - rr - 0.3, zf + 0.22, 0, 0, 0, 1.15, 0.24, 0.32); b.mat('none');
      for (let k = 0; k < 15; k++) { const fx = X + q * 0.12 - 0.5 + (k % 8) * 0.143 + R() * 0.05, fy = ey - rr - 0.13 + R() * 0.14, fz = zf + 0.16 + R() * 0.2; b.add(K.blob(k % 4, 1, 0.2), k % 3 === 2 ? '#4f7a34' : ['#ef7d95', '#f4a3b3', '#e35f7c', '#fbd3da'][k % 4], fx, fy, fz, R(), R() * 3, 0, 0.075, 0.065, 0.075); }
      for (let k = 0; k < 5; k++) b.add(K.blob(k, 1, 0.25), '#5b8a3c', X + q * 0.12 - 0.45 + k * 0.22, ey - rr - 0.36 - R() * 0.12, zf + 0.38, 0, k, 0, 0.09, 0.13, 0.05);
      // 귀: 벽에 붙은 둥근 등받이 + 매달린 등
      b.mat('plaster').add(G.sph16, wc, q * (W2 + 0.03), 1.95, 0.25, 0, 0, 0, 0.24, 0.42, 0.34).add(G.sph16, wd, q * (W2 + 0.2), 1.95, 0.28, 0, 0, 0, 0.1, 0.25, 0.2);
    }
    b.mat('metal').add(new THREE.TorusGeometry(ex - er - 0.05, 0.06, 8, 18, PI), dk, 0, ey + 0.08, zf + 0.1);
    // 코 차양
    b.mat('plaster').addM(K.noseGeo(wall, '#6d4a36', 0.42), (px, py) => t.copy(wc).lerp(new THREE.Color('#d98f73'), 0.3 * sm(2.3, 1.9, py)), K.mat4(0, 1.6, zf - 0.08, 0, 0, 0, o.nose || 1, 1, o.nose || 1), null, 80);
    // 입 문
    const lip = o.lip || '#b45a4d', dc = o.door || '#6b4427';
    if (o.mouth === 'o') { // 헉: 동그란 문
      b.mat('planks').add(G.cyl20, dc, 0, 0.86, zf + 0.02, PI / 2, 0, 0, 0.78, 0.1, 0.78); b.mat('brick'); for (let k = 0; k < 22; k++) { const a = k / 22 * PI2; b.add(G.box, k % 2 ? lip : '#c9705f', Math.cos(a) * 0.88, 0.86 + Math.sin(a) * 0.88, zf + 0.08, 0, 0, a, 0.24, 0.235, 0.2); }
      b.mat('metal').add(G.sph, '#c8a24a', 0.35, 0.86, zf + 0.12, 0, 0, 0, 0.07, 0.07, 0.07); for (const q of [-0.35, 0.35]) b.add(G.box, '#2c2a2b', -0.15, 0.86 + q, zf + 0.09, 0, 0, 0, 0.95, 0.07, 0.03);
    } else {
      const mw = o.mouth === 'wide' ? 1.15 : 0.78, mh = o.mouth === 'wide' ? 1.15 : 1.1; const sh = new THREE.Shape(); sh.moveTo(-mw, 0); sh.lineTo(-mw, mh); for (let k = 0; k <= 14; k++) { const a = PI - k / 14 * PI; sh.lineTo(Math.cos(a) * mw, mh + Math.sin(a) * (o.mouth === 'wide' ? 0.42 : 0.55)); } sh.lineTo(mw, 0);
      const dg = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }); b.mat('planks').addM(dg, dc, K.mat4(0, 0.02, zf - 0.03, 0, 0, 0, 1, 1, 1)); const ah = o.mouth === 'wide' ? 0.42 : 0.55;
      b.mat('brick'); for (let k = 0; k < 13; k++) { const a = (k + 0.5) / 13 * PI; b.add(G.box, k % 2 ? lip : '#c9705f', Math.cos(a) * (mw + 0.1), mh + Math.sin(a) * (ah + 0.1), zf + 0.07, 0, 0, a, 0.24, 0.27, 0.22); } for (const q of [-1, 1]) for (let k = 0; k < 4; k++) b.add(G.box, (k + (q > 0)) % 2 ? lip : '#c9705f', q * (mw + 0.11), 0.16 + k * 0.28, zf + 0.07, 0, 0, 0, 0.26, 0.26, 0.22);
      b.mat('metal').add(G.torus, '#c8a24a', mw * 0.55, 0.95, zf + 0.12, 0, 0, 0, 0.08, 0.08, 0.1); for (const q of [0.45, 1.05]) b.add(G.box, '#2c2a2b', -mw * 0.3, q, zf + 0.09, 0, 0, 0, mw * 1.2, 0.07, 0.03);
    }
    b.mat('stone').add(K.blob(3, 1, 0.08), '#aaa08f', 0, 0.02, zf + 0.75, 0, 0.2, 0, 0.95, 0.16, 0.5).add(K.blob(5, 1, 0.08), '#9d9382', 0.15, -0.02, zf + 1.45, 0, 0.7, 0, 0.62, 0.12, 0.42);
    // 옆 · 뒤 창
    for (const [px, pz, r] of [[-W2 - 0.01, -0.95, -PI / 2], [W2 + 0.01, -0.95, PI / 2], [-w * 0.24, -D2 - 0.01, PI], [w * 0.24, -D2 - 0.01, PI]]) {
      const M = K.mat4(px, 1.62, pz, 0, r, 0, 1, 1, 1), A = (col, ax, ay, az, sx, sy, sz) => b.addM(G.box, col, M.clone().multiply(K.mat4(ax, ay, az, 0, 0, 0, sx, sy, sz)));
      b.mat('wood'); A('#5a4028', 0, 0.5, 0.05, 1.1, 0.13, 0.18); A('#5a4028', 0, -0.5, 0.08, 1.2, 0.13, 0.26); for (const q of [-1, 1]) A('#5a4028', q * 0.46, 0, 0.05, 0.11, 0.9, 0.16); A('#5a4028', 0, 0, 0.04, 0.05, 0.9, 0.05); A('#5a4028', 0, 0, 0.04, 0.9, 0.05, 0.05);
      b.mat('planks'); for (const q of [-1, 1]) A(o.shut || '#6f7f5a', q * 0.78, 0, 0.06, 0.42, 0.95, 0.05); gl.push([G.box, M.clone().multiply(K.mat4(0, 0, 0.02, 0, 0, 0, 0.86, 0.9, 0.03))]);
    }
    if (o.chimney) { const cx = W2 * 0.5, cz = -D2 * 0.35, cy = h + rh * 0.55; for (let k = 0; k < 7; k++) b.mat('brick').add(G.box, k % 2 ? '#93604a' : '#a36d53', cx + Math.sin(k * 0.8) * 0.03, cy - 0.5 + k * 0.32, cz, 0, k * 0.05, 0, 0.74, 0.33, 0.74); b.mat('stone').add(G.box, '#a2988a', cx, cy + 1.75, cz, 0, 0.2, 0, 0.96, 0.18, 0.96); smoke(g, cx, cy + 2.0, cz, seed); }
    yard(b, g, W2, D2, seed, o, R);
    g.add(b.mesh()); const wb = B({ ao: false, jitter: false, mat: 'none', zfix: false }); for (const [gg, M] of gl) wb.addM(gg, '#ffffff', M); g.add(new THREE.Mesh(wb.geo(), K.winMat));
    // 귀걸이 등
    const lm = new THREE.InstancedMesh(G.sph, K.lampMat, 2); [-1, 1].forEach((q, i) => lm.setMatrixAt(i, K.mat4(q * (W2 + 0.26), 1.36, 0.3, 0, 0, 0, 0.11, 0.15, 0.11))); g.add(lm);
    const gs = new THREE.Sprite(K.glowMat); gs.scale.set(2.2, 2.2, 1); gs.position.set(W2 + 0.4, 1.4, 0.5); g.add(gs); const [lx, lz] = L2(W2 + 0.4, 0.5); K.lamps.push({ x: lx, z: lz, glow: gs });
    // 돌출 간판
    if (o.sign) {
      const bb = B().mat('metal').add(G.box, '#2c2a2b', W2 * 0.86, 3.0, D2 + 0.6, 0, 0, 0, 0.06, 0.06, 1.2).add(G.torus, '#2c2a2b', W2 * 0.86, 2.82, D2 + 0.5, 0, PI / 2, 0, 0.16, 0.16, 0.12).mat('planks').add(G.box, '#7a5331', W2 * 0.86, 2.48, D2 + 0.68, 0, 0, 0, 0.07, 0.62, 1.12).mat('wood').add(G.box, '#4a301c', W2 * 0.86, 2.82, D2 + 0.68, 0, 0, 0, 0.1, 0.07, 1.2).add(G.box, '#4a301c', W2 * 0.86, 2.15, D2 + 0.68, 0, 0, 0, 0.1, 0.07, 1.2);
      g.add(bb.mesh()); for (const q of [-1, 1]) { const tp = K.textPlane(o.sign, 1.0, { fg: '#ffeec2', stroke: '#2c1a0c', size: 72, glow: 0.25 }), hh = tp.geometry.parameters.height / tp.geometry.parameters.width; if (hh > 0.5) tp.scale.setScalar(0.5 / hh); tp.position.set(W2 * 0.86 + q * 0.04, 2.48, D2 + 0.68); tp.rotation.y = q * PI / 2; g.add(tp); }
    }
    K.place(g, x, z, ry, y0); K.obox(x, z, w, d, ry); K.reserve(x, z, Math.max(W2, D2) + 1.1); K.cull(g, 260); houses.push({ x, z, ry, w, d, y: y0, g, L2 });
    return g;
  }
  let smk = null;
  function smoke(g, x, y, z, seed) { if (!K.smokes) return; const puffs = []; for (let k = 0; k < 4; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.smokeTex(), color: '#e9ecef', transparent: true, depthWrite: false, opacity: 0 })); sp.position.set(x, y, z); g.add(sp); puffs.push(sp); } K.smokes.push({ puffs, bx: x, by: y, bz: z, ph: seed % 4 }); void smk; }

  // ---------- 집 둘레 살림 ----------
  const pearCol = ['#d8b468', '#cfa558', '#e0c07c'];
  const IT = {
    barrel(b, x, z, R, s = 1) { b.mat('planks').add(barrelG(), '#8a5f3a', x, 0.42 * s, z, 0, R() * 3, 0, 0.34 * s, 0.84 * s, 0.34 * s).mat('metal'); for (const y of [0.16, 0.42, 0.68]) b.add(G.torus, '#4a4744', x, y * s, z, PI / 2, 0, 0, (y === 0.42 ? 0.345 : 0.315) * s, (y === 0.42 ? 0.345 : 0.315) * s, 0.4); b.mat('planks').add(G.cyl12, '#6f4c2e', x, 0.82 * s, z, 0, 0, 0, 0.29 * s, 0.03, 0.29 * s); },
    crate(b, x, z, R, ry = 0, fill = 'pear') { const w = 0.86, d = 0.6; b.mat('planks'); const M = K.mat4(x, 0, z, 0, ry, 0, 1, 1, 1), A = (c, ...m) => b.addM(G.box, c, M.clone().multiply(K.mat4(...m))); for (const y of [0.1, 0.28, 0.46]) { for (const q of [-1, 1]) { A('#b18452', 0, y, q * d / 2, 0, 0, 0, w, 0.15, 0.035); A('#a87b4a', q * w / 2, y, 0, 0, 0, 0, 0.035, 0.15, d); } } A('#8d6338', 0, 0.05, 0, 0, 0, 0, w, 0.04, d);
      b.mat('skin'); for (let k = 0; k < 14; k++) b.addM(K.blob(k % 4, 1, 0.05), fill === 'pear' ? pearCol[k % 3] : fill === 'nut' ? ['#7a4a26', '#8d5a30'][k % 2] : ['#c94f3a', '#dd6b45'][k % 2], M.clone().multiply(K.mat4(-0.33 + (k % 5) * 0.165, 0.5 + (k > 9 ? 0.1 : 0) + R() * 0.03, -0.18 + Math.floor(k / 5) * 0.18, R(), R() * 3, 0, 0.1, 0.095, 0.1))); },
    wood(b, x, z, R, ry = 0) { const M = K.mat4(x, 0, z, 0, ry, 0, 1, 1, 1); for (let r = 0; r < 5; r++) for (let k = 0; k < 7 - (r % 2); k++) { b.mat('bark').addM(G.cyl8, ['#7a5a3c', '#6b4d33', '#8a6845'][(k + r) % 3], M.clone().multiply(K.mat4(-0.72 + (r % 2) * 0.115 + k * 0.235, 0.12 + r * 0.2, (R() - 0.5) * 0.08, PI / 2, 0, 0, 0.115, 0.72, 0.115))); b.mat('wood').addM(G.cyl8, '#d3ab74', M.clone().multiply(K.mat4(-0.72 + (r % 2) * 0.115 + k * 0.235, 0.12 + r * 0.2, 0.37, PI / 2, 0, 0, 0.095, 0.02, 0.095))); } b.mat('planks'); for (const q of [-1, 1]) b.addM(G.box, '#5d4229', M.clone().multiply(K.mat4(q * 0.9, 0.55, 0, 0, 0, 0, 0.09, 1.15, 0.6))); },
    jars(b, x, z, R) { b.mat('stone').add(G.box, '#a59b8b', x, 0.06, z, 0, 0.1, 0, 1.9, 0.14, 1.2); [[-0.55, -0.2, 0.42], [0.1, -0.25, 0.5], [0.62, -0.1, 0.34], [-0.25, 0.32, 0.3], [0.32, 0.34, 0.26]].forEach(([dx, dz, s], k) => { b.mat('metal').add(jarG(), k % 2 ? '#4e3022' : '#5d3a28', x + dx, 0.12, z + dz, 0, k, 0, s, s, s).add(G.cyl12, '#432a1e', x + dx, 0.13 + s * 1.62, z + dz, 0, 0, 0, s * 0.62, s * 0.12, s * 0.62).add(G.sph, '#432a1e', x + dx, 0.13 + s * 1.72, z + dz, 0, 0, 0, s * 0.13, s * 0.1, s * 0.13); }); },
    pots(b, x, z, R) { for (let k = 0; k < 4; k++) { const px = x + (k % 2) * 0.42 - 0.2 + R() * 0.1, pz = z + Math.floor(k / 2) * 0.4 - 0.2, s = 0.8 + R() * 0.5; b.mat('tile').add(potG(), k % 2 ? '#b8694a' : '#c47a58', px, 0, pz, 0, 0, 0, 0.2 * s, 0.3 * s, 0.2 * s).mat('none'); for (let q = 0; q < 6; q++) b.add(K.blob(q % 4, 1, 0.25), q % 3 ? '#5c8c3d' : ['#ef7d95', '#f2c53b', '#ffffff', '#b197fc'][k], px + (R() - 0.5) * 0.22 * s, 0.34 * s + R() * 0.2, pz + (R() - 0.5) * 0.22 * s, 0, R() * 3, 0, 0.1, 0.1, 0.1); } },
    patch(b, x, z, R, ry = 0) { const M = K.mat4(x, 0, z, 0, ry, 0, 1, 1, 1); b.mat('bark'); for (let r = 0; r < 3; r++) { b.addM(K.blob(r, 1, 0.1), '#5d432c', M.clone().multiply(K.mat4(0, 0.02, -0.6 + r * 0.6, 0, 0, 0, 1.3, 0.14, 0.24))); } b.mat('none'); for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { const px = -1.05 + k * 0.42, pz = -0.6 + r * 0.6; for (let q = 0; q < 6; q++) { const a = q / 6 * PI2 + k; b.addM(leafG(), r === 1 ? '#8fb64f' : '#5f8f3f', M.clone().multiply(K.mat4(px, 0.12, pz, 0, a, 0, 1, 1, 1)).multiply(K.mat4(0, 0, 0.04, -0.5 - (q % 2) * 0.35, 0, 0, 0.75, 0.75, 0.75))); } } },
    bench(b, x, z, R, ry = 0) { const M = K.mat4(x, 0, z, 0, ry, 0, 1, 1, 1); b.mat('wood'); b.addM(G.box, '#8a6238', M.clone().multiply(K.mat4(0, 0.42, 0, 0, 0, 0.01, 1.7, 0.09, 0.42))); for (const q of [-1, 1]) b.addM(G.cyl8, '#6d4a2a', M.clone().multiply(K.mat4(q * 0.62, 0.2, 0, 0, 0, q * 0.1, 0.1, 0.42, 0.1))); },
    cart(b, x, z, R, ry = 0) { const M = K.mat4(x, 0, z, 0, ry, 0, 1, 1, 1), A = (gg, c, ...m) => b.addM(gg, c, M.clone().multiply(K.mat4(...m))); b.mat('planks'); A(G.box, '#8a6238', 0, 0.72, 0, -0.08, 0, 0, 1.2, 0.08, 1.9); for (const q of [-1, 1]) { A(G.box, '#7a5331', q * 0.62, 0.92, 0, -0.08, 0, 0, 0.06, 0.36, 1.9); A(G.box, '#6d4a2a', q * 0.45, 0.62, 1.5, 0.12, 0, 0, 0.08, 0.08, 1.4); b.mat('wood'); A(new THREE.TorusGeometry(0.52, 0.055, 8, 24), '#5a3d24', q * 0.74, 0.54, -0.15, 0, PI / 2, 0, 1, 1, 1); for (let k = 0; k < 4; k++) A(G.box, '#6d4a2a', q * 0.74, 0.54, -0.15, k * PI / 4, 0, 0, 0.05, 1.02, 0.05); b.mat('planks'); } b.mat('fabric'); for (let k = 0; k < 9; k++) A(K.blob(k % 5, 1, 0.14), '#d8b75e', (k % 3 - 1) * 0.36, 0.95 + Math.floor(k / 6) * 0.2, -0.6 + (k % 4) * 0.4, 0, k, 0, 0.34, 0.24, 0.34); },
  };
  const _g = {};
  const lathe = (id, pts, n = 18) => _g[id] || (_g[id] = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n));
  const barrelG = () => lathe('barrel', [[0.001, -0.5], [0.86, -0.5], [0.95, -0.25], [1, 0], [0.95, 0.25], [0.86, 0.5], [0.8, 0.5], [0.001, 0.47]]);
  const jarG = () => lathe('jar', [[0.001, 0], [0.4, 0], [0.62, 0.3], [0.78, 0.75], [0.74, 1.15], [0.52, 1.45], [0.55, 1.6], [0.48, 1.6], [0.001, 1.5]]);
  const potG = () => lathe('pot', [[0.001, 0], [0.7, 0], [0.95, 0.85], [1.05, 0.88], [1.05, 1.02], [0.88, 1.02], [0.001, 0.9]], 14);
  function leafG() { if (_g.leaf) return _g.leaf; const P = [], I = [], n = 4; for (let i = 0; i <= n; i++) { const t = i / n, w = 0.09 * Math.sin(PI * Math.min(1, t * 0.9 + 0.08)), y = t * 0.42 - t * t * 0.1, z = t * 0.1 + t * t * 0.12; P.push(-w, y, z, 0, y - 0.02, z + 0.015, w, y, z); } for (let i = 0; i < n; i++) for (const q of [0, 1]) { const a = i * 3 + q, b = a + 1, c = a + 3, d = a + 4; I.push(a, b, c, b, d, c, a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); return _g.leaf = g; }
  function yard(b, g, W2, D2, seed, o, R) {
    const L = ['barrel', 'crate', 'wood', 'jars', 'pots', 'bench', 'patch', 'cart'], p = k => L[Math.floor(K.hash(seed, k, 41) * L.length)];
    const S = [[-W2 + 0.75, D2 + 0.7, 'front'], [W2 - 0.75, D2 + 0.65, 'front'], [-W2 - 0.75, -0.3, 'left'], [W2 + 0.75, 0.9, 'right'], [0, -D2 - 0.75, 'back']];
    S.forEach(([x, z, sd], k) => {
      let t = p(k); if (sd === 'front') t = ['barrel', 'pots', 'crate', 'bench'][Math.floor(K.hash(seed, k, 43) * 4)]; if (o.sign && k === 1) t = 'pots';
      const ry = sd === 'left' ? -PI / 2 : sd === 'right' ? PI / 2 : sd === 'back' ? PI : 0; if (t === 'patch' && sd !== 'back') t = 'wood'; if (t === 'cart' && sd === 'front') t = 'barrel';
      if (t === 'barrel') { IT.barrel(b, x, z, R); if (R() < 0.7) IT.barrel(b, x + (sd === 'front' ? (x < 0 ? 0.72 : -0.72) : 0), z + (sd === 'front' ? 0.05 : 0.75), R, 0.8); } else if (t === 'crate') { IT.crate(b, x, z, R, ry + (R() - 0.5) * 0.4, ['pear', 'nut', 'etc'][seed % 3]); if (sd !== 'front') IT.crate(b, x, z + 0.8, R, ry + 0.3, 'pear'); } else IT[t](b, x, z, R, ry);
    });
    // 빨랫줄: 뭉탱이 티셔츠
    if (o.wash) {
      const x0 = -W2 - 0.1, x1 = -W2 - 3.4, zz = -D2 * 0.2, yy = 2.0; b.mat('wood').add(G.cyl8, '#6d4a2a', x1, 1.05, zz, 0, 0, 0.04, 0.06, 2.3, 0.06).add(G.box, '#6d4a2a', x1, 2.05, zz, 0, 0, 0, 0.08, 0.08, 0.7); b.mat('none').add(G.box, '#e9e4d8', (x0 + x1) / 2, yy, zz, 0, 0, 0, x0 - x1, 0.018, 0.018);
      for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(teeG(), teeM(k + seed)); m.position.set(x0 - 0.45 - k * 0.78, yy - 0.4, zz); m.castShadow = true; m.rotation.x = 0.04; g.add(m); K.anims.push((dt, t) => { if (g.visible) m.rotation.x = 0.06 + Math.sin(t * 1.7 + k * 0.9 + seed) * 0.13; }); }
    }
  }
  function teeG() { if (_g.tee) return _g.tee; const s = new THREE.Shape(); [[-0.1, 0.4], [-0.32, 0.36], [-0.46, 0.1], [-0.3, 0.02], [-0.25, 0.12], [-0.26, -0.42], [0.26, -0.42], [0.25, 0.12], [0.3, 0.02], [0.46, 0.1], [0.32, 0.36], [0.1, 0.4]].forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.quadraticCurveTo(0, 0.28, -0.1, 0.4); const g = new THREE.ShapeGeometry(s), P = g.attributes.position, u = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { u[i * 2] = P.getX(i) + 0.5; u[i * 2 + 1] = P.getY(i) + 0.5; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return _g.tee = g; }
  const TEE = [['#f3f1ea', '뭉탱이', '#2b2f3a'], ['#23262e', 'ㅁㅌㅇ', '#f3f1ea'], ['#c94552', '헉', '#fff7df'], ['#3b6ea5', '유링게숭', '#fff7df'], ['#e8c04a', '춘잣', '#2b2f3a'], ['#5d8a55', '쏘울', '#fff7df']], TM = {};
  function teeM(k) { k %= TEE.length; if (TM[k]) return TM[k]; const [bg, t, fg] = TEE[k], c = K.canvas(256, 256), q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, 256, 256); q.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 7; i++) q.fillRect(30 + i * 32 + (i % 3) * 5, 0, 7, 256); let fs = 84; q.font = `400 ${fs}px ${K.FONT}`; while (q.measureText(t).width > 118) { fs -= 4; q.font = `400 ${fs}px ${K.FONT}`; } q.fillStyle = fg; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 128, 118); return TM[k] = new THREE.MeshStandardMaterial({ map: K.texOf(c), side: THREE.DoubleSide, roughness: 0.95 }); }

  // ---------- 우물 · 노점 · 돌담 · 마을 문 ----------
  function well(x, z, ry) {
    const g = new THREE.Group(), b = B(), R = K.rng(5); b.mat('stone'); for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) { const a = (k + (r % 2) * 0.5) / 14 * PI2; b.add(K.blob((k + r) % 6, 1, 0.1), ['#a79e8e', '#8f8676', '#b9af9e'][(k * 3 + r) % 3], Math.cos(a) * 0.92, 0.12 + r * 0.22, Math.sin(a) * 0.92, 0, -a, 0, 0.17, 0.14, 0.24); }
    b.mat('none').add(G.cyl20, '#1a2a30', 0, 0.5, 0, 0, 0, 0, 0.8, 0.02, 0.8); b.mat('wood'); for (const q of [-1, 1]) b.add(G.box, '#5d4229', q * 0.98, 1.25, 0, 0, 0, -q * 0.05, 0.14, 2.3, 0.16); b.add(G.cyl12, '#7a5331', 0, 1.75, 0, 0, 0, PI / 2, 0.09, 1.9, 0.09).mat('fabric').add(G.cyl12, '#c9a877', 0, 1.75, 0, 0, 0, PI / 2, 0.13, 0.5, 0.13).mat('none').add(G.cyl6, '#c9a877', 0.1, 1.35, 0, 0, 0, 0, 0.018, 0.8, 0.018).mat('planks').add(potG(), '#8a5f3a', 0.1, 0.72, 0, 0, 0, 0, 0.17, 0.28, 0.17);
    const t = new THREE.Group(); thatch(b, 1.45, 1.1, 2.55, 0.95, '#a8874e', { seed: 9, tip: '#dcbf7c', mix: 0.6, bang: 0.1, side: 0.1 }); void t; void R; g.add(b.mesh()); K.place(g, x, z, ry); K.circle(x, z, 1.15); K.reserve(x, z, 1.8); K.cull(g, 150);
  }
  function stall(x, z, ry, o) {
    const g = new THREE.Group(), b = B(), R = K.rng(o.seed || 3), W = 2.7; for (const [px, pz, hh] of [[-1, 0.62, 2.3], [1, 0.62, 2.3], [-1, -0.62, 2.7], [1, -0.62, 2.7]]) b.mat('wood').add(G.cyl8, '#6d4a2a', px * W / 2, hh / 2, pz, 0, 0, 0, 0.065, hh, 0.065);
    b.mat('planks').add(G.box, '#8a6238', 0, 0.82, 0.25, 0, 0, 0, W + 0.2, 0.08, 1.05).add(G.box, '#7a5331', 0, 0.42, 0.72, 0, 0, 0, W + 0.1, 0.74, 0.06); b.mat('fabric'); const n = 9; for (let k = 0; k < n; k++) for (let q = 0; q < 5; q++) { const t = q / 5, px = -W / 2 - 0.15 + (k + 0.5) * (W + 0.3) / n; b.add(G.box, k % 2 ? '#f3ead6' : o.cloth, px, 2.72 - t * 0.52 - Math.sin(t * PI) * 0.09, -0.75 + t * 1.75, 0.29 + (t - 0.4) * 0.3, 0, 0, (W + 0.3) / n + 0.005, 0.035, 0.4); } for (let k = 0; k < n; k++) b.add(G.cyl8, k % 2 ? '#f3ead6' : o.cloth, -W / 2 - 0.15 + (k + 0.5) * (W + 0.3) / n, 2.1, 1.0, PI / 2, 0, 0, (W + 0.3) / n / 2, 0.035, 0.17);
    o.fill(b, R); g.add(b.mesh()); const tp = K.textPlane(o.name, 2.2, { fg: '#ffeec2', stroke: '#2c1a0c', size: 72, glow: 0.2 }); tp.position.set(0, 0.45, 0.76); g.add(tp); K.place(g, x, z, ry); K.obox(x, z, W + 0.2, 1.5, ry); K.reserve(x, z, 2.0); K.cull(g, 150);
  }
  const heap = (b, R, x, z, n, r, cols, y = 0.88, sx = 0.3) => { b.mat('skin'); for (let k = 0; k < n; k++) { const lv = k < n * 0.55 ? 0 : k < n * 0.85 ? 1 : 2; b.add(K.blob(k % 5, 1, 0.05), cols[k % cols.length], x + (R() - 0.5) * 2 * sx * (1 - lv * 0.3), y + r * 0.8 + lv * r * 1.25, z + (R() - 0.5) * 0.5 * (1 - lv * 0.3), R() * 3, R() * 3, 0, r, r * 0.94, r); } };
  // 낮은 돌담: 점들을 따라 쌓음
  function dryWall(P, h = 0.75) {
    const x0 = P[0][0], z0 = P[0][1], g = new THREE.Group(), y0 = K.heightAt(x0, z0), b = B(), R = K.rng(Math.abs(x0 * 13 + z0 * 7) | 0); b.mat('stone');
    for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax), n = Math.max(1, Math.round(L / 0.42)); for (let k = 0; k < n; k++) for (let r = 0; r < 3; r++) { const t = (k + 0.5 + (r % 2) * 0.4) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = K.heightAt(x, z) - y0, q = R(); if (r === 2 && q < 0.12) continue; b.add(K.blob(Math.floor(q * 6), 1, 0.13), ['#a79e8e', '#8f8676', '#b9af9e', '#9c9a82'][Math.floor(R() * 4)], x - x0, y + 0.1 + r * h / 3.1, z - z0, 0, ry + (q - 0.5) * 0.3, 0, 0.27, h / 5.2, 0.2 - r * 0.02); } }
    g.add(b.mesh()); K.place(g, x0, z0, 0, y0); K.cull(g, 170); return g;
  }

  // ---------- 배치 ----------
  const SIGN = ['코코닭', '한판마안~ 오락실', '죄송합니다 세탁소', '민초 찻집', '경각심 철물점', '춘잣 잣죽', '겨울배 청과', '쏘울 음반', '두두두 대장간', '마하 구 역마차', '헉 사진관', '으악 이발소', '유링게숭 책방', '봤냐맨 안경점', '구독 뽕뽕 우체국', '닭도리탕집', '위기의식 약초방', '묶음 배송', '오옹 떡방앗간', '근본 도장'];
  const HAIR = [['#2b2019', '#7d6040', 0.32], ['#3a281c', '#8f6c45', 0.32], ['#231d1b', '#6b5844', 0.28], ['#a08048', '#e0c484', 0.6], ['#8a6c3c', '#d3b574', 0.55], ['#6e6a66', '#c9c6bf', 0.5], ['#4a3322', '#a07a4c', 0.4]];
  const WALL = ['#e9caa4', '#e3bd94', '#efd6b6', '#dcb48c', '#e6c7ae', '#edd2a8'], SHUT = ['#6f7f5a', '#7d5a4a', '#5a7383', '#8a6f45', '#6d5a7d'];
  function layout() {
    const R = K.rng(2021), done = [], dirs = []; for (const s of K.roads) if (s.length === 4 && !s.ring && s[0] === 0 && s[1] === 0) { const L = Math.hypot(s[2], s[3]); dirs.push([s[2] / L, s[3] / L]); }
    const fit = (x, z, ry, w, d) => {
      if (Math.hypot(x, z) < 19.5 || Math.hypot(x, z) > 50 || K.nearRes(x, z, 3.2)) return false; const c = Math.cos(ry), s = Math.sin(ry); let lo = 1e9, hi = -1e9;
      for (let a = -1; a <= 1; a += 0.5) for (let q = -1; q <= 1; q += 0.5) { const lx = a * (w / 2 + 0.4), lz = q * (d / 2 + 0.5), px = x + lx * c + lz * s, pz = z - lx * s + lz * c, h = K.heightAt(px, pz); if (K.roadAt(px, pz) > 0.12 || h < 0.8 || Math.hypot(Math.abs(px) - 52, pz + 44) < 26.5 || K.blocked(px, pz, 0.3)) return false; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (hi - lo > 2.4) return false; for (const h of done) { const dd = Math.hypot(h[0] - x, h[1] - z); if (dd < (h[3] + w) / 2 + 0.5) return false; } return true;
    };
    let n = 0; const MAXN = K.quality.mobile ? 13 : 23;
    const add = (x, z, ry) => { const w = 5.7 + R() * 1.7, d = 5.0 + R() * 1.0, r2 = ry + (R() - 0.5) * 0.16; if (n >= MAXN || !fit(x, z, r2, w, d)) return false; done.push([x, z, r2, w, d]); n++; return true; };
    for (const d of [23.5, 30.6, 37.8, 45]) for (const [ux, uz] of dirs) { if (uz < -0.96) continue; for (const q of [-1, 1]) { const vx = -uz * q, vz = ux * q; for (const off of [6.6, 7.4, 8.4]) { const x = ux * (d + R() * 0.8) + vx * off, z = uz * (d + R() * 0.8) + vz * off; if (add(x, z, Math.atan2(-vx, -vz))) break; } } }
    for (let k = 0; k < 260 && n < MAXN; k++) { const a = R() * PI2, d = 21 + R() * 24, x = Math.cos(a) * d, z = Math.sin(a) * d; add(x, z, Math.atan2(-x, -z) + (R() - 0.5) * 0.5); }
    done.forEach(([x, z, ry, w, d], i) => { const [hair, tip, mix] = HAIR[i % 7], sd = i + 3; faceHouse(x, z, ry, { w, d, h: 3.55 + K.hash(i, 1, 9) * 0.35, rh: 2.2 + K.hash(i, 2, 9) * 0.8, seed: sd, hair, tip, mix, wall: WALL[i % 6], shut: SHUT[i % 5], brow: [0, 0.16, -0.18, 0.08, -0.1][i % 5], mouth: ['', 'o', 'wide'][i % 3], iris: i % 4 === 1, wink: i % 6 === 4, chimney: i % 3 !== 1, wash: i % 4 === 2, sign: SIGN[i % SIGN.length], nose: 0.9 + K.hash(i, 5, 9) * 0.5 }); });
    return done;
  }
  function build(kit, findSpot) {
    K = kit; THREE = K.THREE; G = K.G; houses.length = 0;
    const tag = (n, f) => { const n0 = K.scene.children.length; try { f(); } catch (e) { console.error('village', n, e); } for (let i = n0; i < K.scene.children.length; i++) { const u = K.scene.children[i].userData; if (!u.src) u.src = 'village:' + n; } };
    tag('houses', layout);
    const spot = (x, z, r, o) => findSpot(x, z, r, Object.assign({ inTown: true, slope: 0.9 }, o)), face = (x, z) => Math.atan2(-x, -z);
    tag('stalls', () => {
      const S = [
        { name: '겨울배 1개 천 원', cloth: '#5f8a4a', seed: 4, at: [-11, 14], fill: (b, R) => { for (const x of [-0.85, 0, 0.85]) heap(b, R, x, 0.25, 26, 0.115, pearCol); } },
        { name: '추석 송편', cloth: '#c9566b', seed: 5, at: [13, 9.5], fill: (b, R) => { for (const [x, c] of [[-0.85, ['#f3efe2', '#ece6d4']], [0, ['#9dbf7a', '#8bb068']], [0.85, ['#eab3b9', '#e39fa8']]]) { b.mat('wood').add(G.cyl12, '#a87b4a', x, 0.9, 0.25, 0, 0, 0, 0.42, 0.07, 0.42); heap(b, R, x, 0.25, 24, 0.085, c, 0.93); } } },
        { name: '춘잣 잣 한 되', cloth: '#4d7a5a', seed: 6, at: [12, -14], fill: (b, R) => { for (const x of [-0.8, 0.1, 0.95]) { b.mat('fabric').add(potG(), '#c9a877', x, 0.86, 0.25, 0, 0, 0, 0.32, 0.3, 0.32); heap(b, R, x, 0.25, 22, 0.07, ['#e8cfa0', '#d9b980', '#f0dcb4'], 1.12, 0.17); } } },
      ];
      for (const s of S) { const q = spot(s.at[0], s.at[1], 1.9); if (q) stall(q[0], q[1], face(q[0], q[1]), s); }
      const w = spot(-15, -15, 1.7); if (w) well(w[0], w[1], 0.4);
    });
    tag('walls', () => { // 집과 집 사이 뒤편을 돌담으로 이음
      let n = 0; for (let i = 0; i < houses.length && n < 16; i++) for (let j = i + 1; j < houses.length && n < 16; j++) { const a = houses[i], c = houses[j], L = Math.hypot(a.x - c.x, a.z - c.z); if (L > 11.5 || L < 7) continue; const p = a.L2(a.x === c.x ? 0 : 0, -a.d / 2 + 0.6), q = c.L2(0, -c.d / 2 + 0.6), P = []; let ok = true; for (let k = 0; k <= 8; k++) { const t = 0.3 + k / 8 * 0.4, x = lerp(p[0], q[0], t), z = lerp(p[1], q[1], t); if (K.roadAt(x, z) > 0.05 || K.nearRes(x, z, -1.1)) ok = false; P.push([x, z]); } if (ok) { dryWall(P); n++; } }
    });
  }
  return { build, houses, faceHouse, thatch, loft, IT, heap, dryWall };
})();

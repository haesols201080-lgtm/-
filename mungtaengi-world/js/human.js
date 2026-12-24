'use strict';
// =====================================================================
//  사람 모델: 짤 얼굴을 입힌 입체 머리 · 머리카락 · 관절이 있는 몸 · 옷
// =====================================================================
const Human = (() => {
  const PI = Math.PI, PI2 = PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rnd = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const col = c => new THREE.Color(c);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- 몸 치수 (미터) ----------
  const D = { hip: 0.9, thigh: 0.87, knee: 0.48, ankle: 0.09, legX: 0.1, chest: 1.04, shoulder: 1.345, armX: 0.2, elbow: 1.09, wrist: 0.855, neck: 1.475, top: 1.88 };
  const HK = 0.0222, HO = [0, 6.6, 2.2]; // 얼굴 좌표(cm) → 목 관절 기준 미터
  const hp = (x, y, z) => [(x + HO[0]) * HK, (y + HO[1]) * HK, (z + HO[2]) * HK];
  const BONES = [['hips', -1, 0, D.hip, 0], ['chest', 0, 0, D.chest, 0], ['head', 1, 0, D.neck, 0],
    ['armL', 1, D.armX, D.shoulder, 0], ['foreL', 3, D.armX, D.elbow, 0], ['handL', 4, D.armX, D.wrist, 0],
    ['armR', 1, -D.armX, D.shoulder, 0], ['foreR', 6, -D.armX, D.elbow, 0], ['handR', 7, -D.armX, D.wrist, 0],
    ['thighL', 0, D.legX, D.thigh, 0], ['shinL', 9, D.legX, D.knee, 0], ['footL', 10, D.legX, D.ankle, 0],
    ['thighR', 0, -D.legX, D.thigh, 0], ['shinR', 12, -D.legX, D.knee, 0], ['footR', 13, -D.legX, D.ankle, 0]];
  const BI = {}; BONES.forEach((b, i) => { BI[b[0]] = i; });

  // ---------- 얼굴 ----------
  const b64 = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  const SK = { C: [0, 3, -2.5], rx: 7.9, rt: 9.1, rb: 8, rz: 9.7 };   // 머리통
  const DOLL = { C: [0, 3.6, -0.5], rx: 11.6, rt: 10.4, rb: 10.4, rz: 10.4 }; // 한탕이 인형 머리
  let X0 = null, TRI = null;
  // 뭉탱이: 좌우가 똑같은 그 얼굴. 버섯처럼 부푼 바가지 머리 · 가운데로 모이는 톱니 앞머리 · 얇은 은테 안경
  const MUNG = { title: 'smile', smile: 'smile', mungtaengi: 'mungtaengi', movingman: 'mungtaengi', omega: 'omega' };
  const isMung = key => !!MUNG[key] && kindOf(key) === 'mesh';
  const facesOk = () => typeof FACES !== 'undefined';
  function base() {
    if (X0) return;
    if (facesOk()) { X0 = Float32Array.from(b64(FACES.base, Int16Array), v => v / 1000); TRI = b64(FACES.tri, Uint16Array); }
  }
  const E = (S, x, y, z) => 1 / Math.sqrt((x / S.rx) ** 2 + (y / (y > 0 ? S.rt : S.rb)) ** 2 + (z / S.rz) ** 2);
  const GEO = {}, TEXC = {};
  const gc = (k, f) => GEO[k] || (GEO[k] = f());
  const uvOf = (x, y, z) => { const h = Math.max(1e-6, Math.hypot(x, y)), r = 0.42 * Math.atan2(h, z + 6) / 1.2217; return [clamp(0.5 + r * x / h, 0.02, 0.98), clamp(0.5 + 1.5 * r * y / h, 0.02, 0.98)]; };
  function finish(P, UV, C, I) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const isDoll = key => /^hantang/.test(key) || key === 'pool:25' || key === 'pool:26' || key === 'pool:27' || key === 'pool:28';
  // 얼굴이 없는 짤(전신·글자)은 다른 짤 얼굴로
  const alt = {};
  function faceKey(key) {
    if (!facesOk() || FACES.k[key] || isDoll(key) || !/^pool:/.test(key) || userFace(key)) return key;
    if (!alt[key]) { const L = Object.keys(FACES.k).filter(k => /^pool:/.test(k)); alt[key] = L[(+key.slice(5) * 7) % L.length]; }
    return alt[key];
  }
  const userFace = key => !!(ZZAL.isUser && ZZAL.isUser(key));
  const kindOf = key => key === 'tajiri' && facesOk() ? 'paint' : userFace(key) || !facesOk() ? 'flat' : isDoll(key) ? 'doll' : FACES.k[key] ? 'mesh' : 'flat';
  function headGeo(key) {
    const kind = kindOf(key);
    if (kind === 'doll') return gc('doll', dollGeo);
    return gc(kind === 'flat' ? 'flat' : 'f' + key, () => {
      base();
      const P = [], UV = [], C = [], I = Array.from(TRI || []), n = 468, d = kind === 'mesh' ? b64(FACES.k[key].g, Int8Array) : null, pt = kind === 'paint';
      if (!X0) { const g = new THREE.SphereGeometry(9 * HK, 24, 16); g.translate(...hp(0, 0, 0)); return g; }
      const put = (x, y, z, u, v, c) => { const q = hp(x, y, z); P.push(q[0], q[1], q[2]); UV.push(u, v); C.push(c, c, c); return P.length / 3 - 1; };
      for (let i = 0; i < n; i++) {
        let x = X0[i * 3] + (d ? d[i * 3] / 20 : 0), y = X0[i * 3 + 1] + (d ? d[i * 3 + 1] / 20 : 0), z = X0[i * 3 + 2] + (d ? d[i * 3 + 2] / 20 : 0); if (pt) [x, y, z] = tjMorph(x, y, z);
        const uv = d || pt ? uvOf(x, y, z) : [0.5 + x * 0.037, 0.5 + (y + 0.4) * 0.037]; put(x, y, z, uv[0], uv[1], 1);
      }
      // 뒤통수: 얼굴 테두리에서 뒤쪽 한 점으로 모이는 고리들
      const big = isMung(key), S = SK, pole = V(0, -0.12, -1).normalize(), N = 9, m = OVAL.length; let prev = OVAL.slice();
      const dirs = OVAL.map(i => { const v = V(P[i * 3] / HK - HO[0] - S.C[0], P[i * 3 + 1] / HK - HO[1] - S.C[1], P[i * 3 + 2] / HK - HO[2] - S.C[2]); return [v.clone().normalize(), v.length(), UV[i * 2], UV[i * 2 + 1]]; });
      for (let r = 1; r <= N; r++) {
        const t = r / (N + 0.6), cur = [];
        for (let k = 0; k < m; k++) {
          const [d0, len, u0, v0] = dirs[k], an = d0.angleTo(pole), s0 = Math.sin((1 - t) * an) / Math.sin(an), s1 = Math.sin(t * an) / Math.sin(an), v = d0.clone().multiplyScalar(s0).addScaledVector(pole, s1);
          const q = sm(0, 0.42, t), R = lerp(len, E(S, v.x, v.y, v.z), q), o = Math.min(1, t * 3);
          cur.push(put(S.C[0] + v.x * R, S.C[1] + v.y * R, S.C[2] + v.z * R, lerp(u0, 0.5 + (u0 - 0.5) * 1.1, o), lerp(v0, clamp(0.5 + (v0 - 0.5) * 1.1, 0.03, 0.97), o), 0.74 - 0.14 * q));
        }
        for (let k = 0; k < m; k++) { const a = prev[k], b = prev[(k + 1) % m], c = cur[k], e = cur[(k + 1) % m]; I.push(a, b, c, b, e, c); }
        prev = cur;
      }
      const cp = put(S.C[0] + pole.x * 9.6, S.C[1] + pole.y * 9.6, S.C[2] + pole.z * 9.6, 0.5, 0.05, 0.8); for (let k = 0; k < m; k++) I.push(prev[k], prev[(k + 1) % m], cp);
      for (const i of OVAL) for (let q = 0; q < 3; q++) C[i * 3 + q] = 0.8;
      // 귀: 바깥 테두리(귓바퀴) · 안쪽 테두리 · 움푹한 귓구멍 자리 · 귓불. 앞쪽은 뺨에 붙고 뒤쪽이 벌어짐
      for (const sg of [-1, 1]) {
        const M = 20, rows = [], EX = big ? 7.5 : 7.3, EY = big ? -0.2 : 0.35, EZ = big ? -2.5 : -2.9, SZ = big ? 1.22 : 1.02;
        // [반지름 비율, 바깥으로 나온 정도, 밝기]
        const R = [[0.02, -0.35, 0.52], [0.22, -0.3, 0.56], [0.42, 0.02, 0.7], [0.56, 0.42, 0.88], [0.68, 0.3, 0.76], [0.82, 0.38, 0.8], [0.93, 0.72, 1], [1.0, 0.6, 0.98], [0.97, 0.3, 0.86], [0.78, -0.25, 0.7], [0.6, -0.9, 0.62]];
        for (const [rr, out, sh] of R) { const row = []; for (let j = 0; j < M; j++) {
          const a = j / M * PI2, sy = Math.sin(a), cz = Math.cos(a), low = sm(0.15, -0.9, sy), top = sm(-0.2, 0.9, sy), yy = sy * (sy > 0 ? 2.75 : 2.95) * rr, zz = cz * lerp(1.75, 0.95, low) * (cz < 0 ? 1.12 : 0.86) * rr - yy * 0.16;
          const lobe = low * 0.35 * (rr > 0.3 && rr < 0.95 ? 1 : 0.2), fl = (cz < 0 ? -cz : -cz * 0.35) * rr * 0.95 + top * rr * 0.35;
          row.push(put(sg * (EX + (out * (1 - low * 0.55) + lobe + fl) * SZ), EY + yy * SZ, EZ + zz * SZ, 0.05, 0.05, sh)); } rows.push(row); }
        for (let r = 0; r < R.length - 1; r++) for (let j = 0; j < M; j++) { const a = rows[r][j], b = rows[r][(j + 1) % M], c = rows[r + 1][j], e = rows[r + 1][(j + 1) % M]; if (sg < 0) I.push(a, c, b, b, c, e); else I.push(a, b, c, b, e, c); }
      }
      const g = finish(P, UV, C, I), N2 = g.attributes.normal.array, v = V(0, 0, 0); for (let i = 0; i < n; i++) { v.set(P[i * 3] / HK - HO[0], (P[i * 3 + 1] / HK - HO[1] - 0.5) * 0.7, P[i * 3 + 2] / HK - HO[2] + 5).normalize(); const k = 0.55; v.multiplyScalar(k).add(V(N2[i * 3], N2[i * 3 + 1], N2[i * 3 + 2]).multiplyScalar(1 - k)).normalize(); N2[i * 3] = v.x; N2[i * 3 + 1] = v.y; N2[i * 3 + 2] = v.z; }
      return g;
    });
  }
  function dollGeo() {
    const P = [], UV = [], C = [], I = [], S = DOLL, W = 36, H = 24;
    for (let i = 0; i <= H; i++) for (let j = 0; j <= W; j++) {
      const a = i / H * PI, b = j / W * PI2, x = Math.sin(a) * Math.sin(b), y = Math.cos(a), z = Math.sin(a) * Math.cos(b), cheek = 1 + 0.07 * sm(0.1, -0.5, y);
      P.push(...hp(S.C[0] + x * S.rx * cheek, S.C[1] + y * S.rt, S.C[2] + z * S.rz)); UV.push(z > -0.05 ? 0.5 + x * 0.47 : 0.02, z > -0.05 ? 0.5 + y * 0.47 : 0.02); C.push(1, 1, 1);
    }
    for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
    return finish(P, UV, C, I);
  }
  const tex = c => { const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // 한탕이 얼굴 (그림 짤을 보고 새로 그림: 큰 눈, 짧은 눈썹, 발그레한 볼)
  function dollFace(gray) {
    const c = cv(512, 512), g = c.getContext('2d'), G = (a, b) => gray ? b : a;
    g.fillStyle = G('#fbe3d8', '#e9e6e4'); g.fillRect(0, 0, 512, 512); g.translate(256, 256);
    for (const s of [-1, 1]) {
      const bl = g.createRadialGradient(s * 128, 88, 4, s * 128, 88, 52); bl.addColorStop(0, G('rgba(246,132,132,.75)', 'rgba(170,165,165,.6)')); bl.addColorStop(1, 'rgba(246,150,150,0)'); g.fillStyle = bl; g.fillRect(s * 128 - 60, 30, 120, 120);
      g.save(); g.translate(s * 82, 18); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, 46, 56, 0, 0, 7); g.fill();
      const ir = g.createRadialGradient(0, 10, 6, 0, 0, 46); ir.addColorStop(0, '#5d5a64'); ir.addColorStop(0.6, '#2c2a33'); ir.addColorStop(1, '#121117'); g.fillStyle = ir; g.beginPath(); g.ellipse(-s * 4, 4, 36, 46, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(150,146,165,.55)'; g.beginPath(); g.ellipse(-s * 4, 30, 22, 13, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-14, -14, 11, 14, 0, 0, 7); g.fill(); g.beginPath(); g.arc(12, 20, 6, 0, 7); g.fill();
      g.strokeStyle = '#17151b'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.ellipse(0, 0, 47, 56, 0, PI * 1.12, PI * 1.88); g.stroke(); g.beginPath(); g.moveTo(s * 44, -18); g.lineTo(s * 58, -26); g.stroke();
      g.lineWidth = 15; g.beginPath(); g.moveTo(-s * 26, -70); g.quadraticCurveTo(s * 4, -86, s * 34, -72); g.stroke(); g.restore();
    }
    g.strokeStyle = G('#8a3b34', '#3a3636'); g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.arc(0, 98, 20, 0.25, PI - 0.25); g.stroke();
    g.strokeStyle = G('rgba(214,140,120,.8)', 'rgba(120,116,116,.7)'); g.lineWidth = 5; g.beginPath(); g.arc(0, 70, 7, 0.4, PI - 0.4); g.stroke();
    return tex(c);
  }
  // ---------- 타지리리님: 새로 빚은 얼굴 (넓고 살집 있는 볼 · 홑꺼풀 · 낮은 콧대 · 짧은 수염). 사진은 쓰지 않음 ----------
  const TJS = '#d9a481', gs = (a, b) => Math.exp(-(a * a) / (b * b));
  function tjMorph(x, y, z) {
    const s = Math.sign(x), a0 = Math.abs(x); let ax = a0, k;
    ax *= 1 + 0.06 * sm(4, -1, y); ax += 0.62 * sm(-2.5, -6, y) * sm(1.8, 5, a0) + 0.3 * gs(y + 3.4, 2.2) * gs(a0 - 5.6, 1.5) - 0.12 * gs(a0 - 1.86, 0.8) * gs(y - 2.6, 1); // 볼 · 턱 폭
    z += 0.55 * gs(a0 - 4.3, 1.8) * gs(y + 1.3, 2.3) + 0.3 * gs(a0 - 3.6, 1.6) * gs(y + 5.6, 1.5);                      // 통통한 볼 · 턱살
    z -= 0.72 * gs(a0, 1.25) * gs(y - 2.4, 1.7) + 0.85 * gs(a0, 1.6) * gs(y + 0.5, 1.2); ax += 0.36 * gs(a0 - 1.4, 0.7) * gs(y + 1.35, 0.95); // 낮은 콧대 · 둥근 콧방울
    z += 0.42 * gs(a0 - 3.15, 1.7) * gs(y - 2.75, 1.1) + 0.2 * gs(a0 - 3.3, 1.7) * gs(y - 3.55, 0.6);                   // 도톰한 눈두덩
    k = 0.42 * gs(a0 - 3.15, 1.5) * gs(y - 2.62, 0.75); y = lerp(y, 2.58 + 0.05 * (a0 - 3.15), k);                      // 가느다란 눈
    k = 0.34 * gs(a0, 2.6) * gs(y + 4.3, 1.1); y = lerp(y, -4.2, k); z -= 0.5 * gs(a0, 2.2) * gs(y + 4.4, 1.3);          // 입
    z += 0.55 * gs(a0, 2.4) * gs(y + 8, 1.5); y -= 0.2 * sm(-6.5, -9, y);
    return [s * ax, y, z];
  }
  // (x, y) 자리에서 얼굴 겉면의 z
  let tjP = null;
  function tjZ(x, y) {
    if (!tjP) { base(); tjP = []; for (let i = 0; i < 468; i++) tjP.push(tjMorph(X0[i * 3], X0[i * 3 + 1], X0[i * 3 + 2])); }
    let b = -99; for (let i = 0; i < TRI.length; i += 3) { const A = tjP[TRI[i]], B = tjP[TRI[i + 1]], C = tjP[TRI[i + 2]], d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(d) < 1e-6) continue; const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / d, v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / d; if (u < -0.01 || v < -0.01 || u + v > 1.01) continue; b = Math.max(b, A[2] * u + B[2] * v + C[2] * (1 - u - v)); }
    return b > -90 ? b : 3.2 - Math.abs(x) * 0.3;
  }
  const tjTex = [];
  function tjFace(mist) {
    if (tjTex[+mist]) return tjTex[+mist];
    tjZ(0, 0); const W = 1024, c = cv(W, W), g = c.getContext('2d'), R = rnd(77), px = q => { const u = uvOf(...q); return [u[0] * W, (1 - u[1]) * W]; }, L = i => px(tjP[i]), pj = (x, y) => px([x, y, tjZ(x, y)]);
    const poly = (P, grow = 0) => { const cx = P.reduce((a, q) => a + q[0], 0) / P.length, cy = P.reduce((a, q) => a + q[1], 0) / P.length, Q = P.map(([x, y]) => [x + (x - cx) * grow, y + (y - cy) * grow]), n = Q.length, md = k => [(Q[k % n][0] + Q[(k + 1) % n][0]) / 2, (Q[k % n][1] + Q[(k + 1) % n][1]) / 2]; g.beginPath(); g.moveTo(...md(0)); for (let k = 1; k <= n; k++) g.quadraticCurveTo(...Q[k % n], ...md(k)); g.closePath(); return [cx, cy]; };
    const blob = (x, y, rx, ry, col2, a, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${col2},${a})`); q.addColorStop(0.5, `rgba(${col2},${a * 0.55})`); q.addColorStop(1, `rgba(${col2},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
    const ln = (w, col2, ...p) => { g.lineCap = 'round'; g.strokeStyle = col2; g.lineWidth = w; g.beginPath(); g.moveTo(...p[0]); if (p.length === 2) g.lineTo(...p[1]); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], ...(i === p.length - 2 ? p[i + 1] : [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2])); g.stroke(); };
    g.fillStyle = TJS; g.fillRect(0, 0, W, W); for (let i = 0; i < 3200; i++) { const v = R(); g.fillStyle = v < 0.45 ? 'rgba(168,92,66,.05)' : v < 0.7 ? 'rgba(214,120,100,.045)' : 'rgba(255,228,200,.055)'; g.beginPath(); g.arc(R() * W, R() * W, 1 + R() * 6, 0, 7); g.fill(); }
    const DK = '112,56,36', WM = '214,104,84', LT = '255,232,206';
    for (const s of [-1, 1]) {
      let P = pj(s * 4.6, -0.4); blob(P[0], P[1], 82, 62, WM, 0.26); P = pj(s * 4.4, 0.8); blob(P[0], P[1], 66, 32, LT, 0.26, s * 0.25); P = pj(s * 6.4, 5); blob(P[0], P[1], 60, 110, DK, 0.2); P = pj(s * 1.35, 2.6); blob(P[0], P[1], 26, 50, DK, 0.16); P = pj(s * 1.75, -1.35); blob(P[0], P[1], 24, 26, DK, 0.32); P = pj(s * 6.6, -4.6); blob(P[0], P[1], 90, 120, DK, 0.26); P = pj(s * 3.3, -3.7); blob(P[0], P[1], 26, 34, DK, 0.16);
      // 팔자 주름 · 눈밑 살
      for (const w of [14, 7, 3]) ln(w, `rgba(${DK},.12)`, pj(s * 1.95, -1.3), pj(s * 2.9, -2.5), pj(s * 3.45, -4.1)); for (const w of [9, 4]) ln(w, `rgba(${DK},.13)`, pj(s * 1.8, 1.75), pj(s * 3.1, 1.2), pj(s * 4.5, 1.75)); P = pj(s * 3.1, 1.75); blob(P[0], P[1], 52, 13, LT, 0.28);
    }
    { let P = pj(0, 7); blob(P[0], P[1], 170, 80, LT, 0.24); P = pj(0, 1.6); blob(P[0], P[1], 20, 70, LT, 0.24); P = pj(0, -0.6); blob(P[0], P[1], 30, 24, LT, 0.4); P = pj(0, -0.9); blob(P[0], P[1], 60, 40, WM, 0.18); P = pj(0, -9); blob(P[0], P[1], 170, 50, DK, 0.3); P = pj(0, -5.95); blob(P[0], P[1], 46, 12, DK, 0.24); }
    for (const [y, a] of [[6.5, 0.1], [7.3, 0.08]]) for (const w of [7, 3]) ln(w, `rgba(${DK},${a})`, pj(-3.2, y - 0.1), pj(-1.4, y + 0.15), pj(0, y), pj(1.4, y + 0.15), pj(3.2, y - 0.1));
    for (const s of [-1, 1]) for (const w of [6, 3]) ln(w, `rgba(${DK},.14)`, pj(s * 0.5, 4.3), pj(s * 0.55, 3.8), pj(s * 0.45, 3.3));
    // 홑꺼풀 눈: 가늘고 옆으로 길며 눈꼬리가 살짝 올라감
    const EY = [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]];
    EY.forEach((E0, k) => { const s = k ? 1 : -1, up = E0.slice(0, 9).map(L), lo = E0.slice(8).concat(E0[0]).map(L); g.save(); const [cx, cy] = poly(E0.map(L), 0.02); g.fillStyle = '#ece1d6'; g.fill(); g.clip(); blob(cx - s * 36, cy, 24, 22, '206,104,88', 0.5); blob(cx + s * 40, cy, 24, 22, '180,110,90', 0.35); const ix = cx - s * 2, iy = cy - 4; g.fillStyle = '#170d09'; g.beginPath(); g.arc(ix, iy, 21, 0, 7); g.fill(); const ig = g.createRadialGradient(ix, iy + 8, 2, ix, iy, 19); ig.addColorStop(0, '#5e3820'); ig.addColorStop(0.7, '#2e190d'); ig.addColorStop(1, '#170d09'); g.fillStyle = ig; g.beginPath(); g.arc(ix, iy, 18.5, 0, 7); g.fill(); g.fillStyle = '#060404'; g.beginPath(); g.arc(ix, iy, 8.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(ix + 7, iy - 2, 4, 0, 7); g.fill(); g.restore();
      ln(8, 'rgba(58,28,20,.55)', ...up); ln(5, '#1a0f0b', ...up); ln(3, `rgba(${DK},.55)`, ...lo); const o = up[0]; ln(4, 'rgba(26,15,11,.8)', o, [o[0] + s * 9, o[1] - 3]); for (const w of [10, 5]) ln(w, `rgba(${DK},.1)`, ...up.slice(1, 8).map(([x, y]) => [x, y - 24])); });
    // 눈썹 · 수염 결
    const hairs = (P, Q, n, len, ang, w, al = 1) => { for (let i = 0; i < n; i++) { const f = R(), h = R(), k = f * (P.length - 1), a = Math.min(P.length - 2, Math.floor(k)), u = k - a, x = lerp(lerp(P[a][0], P[a + 1][0], u), lerp(Q[a][0], Q[a + 1][0], u), h), y = lerp(lerp(P[a][1], P[a + 1][1], u), lerp(Q[a][1], Q[a + 1][1], u), h), an = ang(f, h) + (R() - 0.5) * 0.45, l = len * (0.6 + R() * 0.7); g.strokeStyle = `rgba(${20 + R() * 18 | 0},${13 + R() * 9 | 0},11,${(0.4 + R() * 0.45) * al})`; g.lineWidth = w * (0.6 + R() * 0.7); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); } };
    for (const s of [-1, 1]) hairs([pj(s * 1.55, 4.42), pj(s * 2.8, 4.78), pj(s * 4.2, 4.82), pj(s * 5.7, 4.12)], [pj(s * 1.5, 3.86), pj(s * 2.8, 4.18), pj(s * 4.2, 4.4), pj(s * 5.8, 3.95)], 240, 20, f => s > 0 ? -0.45 + f * 0.9 : PI + 0.45 - f * 0.9, 2.5, 0.85);
    // 콧구멍 · 입술
    for (const s of [-1, 1]) { const q = pj(s * 0.78, -1.72); g.fillStyle = 'rgba(70,28,20,.8)'; g.beginPath(); g.ellipse(q[0], q[1], 13, 6, s * 0.3, 0, 7); g.fill(); ln(5, `rgba(${DK},.35)`, pj(s * 1.75, -0.4), pj(s * 2.1, -1.1), pj(s * 1.65, -1.75)); }
    poly([61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185].map(L), 0); g.fillStyle = 'rgba(178,98,82,.5)'; g.fill(); { const a = L(17); blob(a[0], a[1] - 10, 40, 11, '255,206,190', 0.4); } ln(5, 'rgba(76,28,22,.85)', L(61), L(80), L(13), L(310), L(291)); ln(9, `rgba(${DK},.2)`, L(61), L(91), L(17), L(321), L(291));
    // 짧은 수염: 콧수염은 가늘게 양쪽으로, 입꼬리에서 가늘게 내려와 턱 끝에 모임
    for (let i = 0; i < 5200; i++) { const a = (R() * 2 - 1) * 6.4, y = -2.6 - R() * 7; if (Math.abs(a) < 2.4 && y > -5.5 && y < -3.2) continue; const q = pj(a, y); g.fillStyle = `rgba(40,28,26,${0.05 + R() * 0.11})`; g.fillRect(q[0], q[1], 1.6, 2.4); }
    for (const s of [-1, 1]) { hairs([pj(s * 0.3, -2.62), pj(s * 1.2, -2.72), pj(s * 2.2, -3.2), pj(s * 2.95, -4.0)], [pj(s * 0.3, -2.98), pj(s * 1.2, -3.12), pj(s * 2.3, -3.62), pj(s * 3.15, -4.25)], 260, 13, f => s > 0 ? 0.75 : PI - 0.75, 1.9, 0.72); hairs([pj(s * 2.95, -4.1), pj(s * 3.1, -5.3), pj(s * 2.7, -6.8)], [pj(s * 3.4, -4.2), pj(s * 3.6, -5.5), pj(s * 3.3, -7.3)], 60, 13, () => PI / 2, 1.8, 0.4); }
    hairs([pj(-3.0, -7.5), pj(-1.4, -6.95), pj(0, -6.75), pj(1.4, -6.95), pj(3.0, -7.5)], [pj(-3.3, -9.2), pj(-1.3, -9.75), pj(0, -9.8), pj(1.3, -9.75), pj(3.3, -9.2)], 620, 15, () => PI / 2, 2, 0.6); hairs([pj(-0.45, -5.6), pj(0.45, -5.6)], [pj(-0.5, -6.3), pj(0.5, -6.3)], 36, 10, () => PI / 2, 1.8, 0.55);
    if (mist) { // 그린 미스트를 뿜은 뒤: 입가에서 턱으로 흐른 초록 물감
      const q = pj(0, -4.4); blob(q[0], q[1] + 14, 140, 108, '58,190,40', 0.95); blob(q[0], q[1] + 60, 100, 120, '30,150,24', 0.8); for (let i = 0; i < 190; i++) { const a = R() * 6.3, d = Math.pow(R(), 0.6) * 180, x = q[0] + Math.cos(a) * d, y = q[1] + 12 + Math.sin(a) * d * 0.8; g.fillStyle = `rgba(${50 + R() * 60 | 0},${180 + R() * 50 | 0},40,${0.75 - d / 330})`; g.beginPath(); g.arc(x, y, 2 + R() * 7, 0, 7); g.fill(); } for (let i = 0; i < 9; i++) { const x = q[0] + (R() - 0.5) * 140; ln(6 + R() * 7, 'rgba(50,175,34,.75)', [x, q[1] + 10], [x + 3, q[1] + 60], [x - 2, q[1] + 90 + R() * 80]); } }
    return tjTex[+mist] = tex(c);
  }
  let blank = null;
  function faceTex(key) {
    if (MUNG[key] && kindOf(key) === 'mesh') key = MUNG[key];
    const kind = kindOf(key), id = kind + key;
    if (TEXC[id]) return TEXC[id];
    if (kind === 'paint') return TEXC[id] = tjFace(false);
    if (kind === 'doll') { const gr = key === 'hantangdoll', k = 'doll' + gr; return TEXC[id] = TEXC[k] || (TEXC[k] = dollFace(gr)); }
    if (kind === 'flat') return TEXC[id] = World3D.faceTex(key, 256, true);
    const t = new THREE.Texture(); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    const im = new Image(); im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; }; im.src = 'tex/face/' + key.replace(':', '') + '.webp';
    if (!blank) { blank = cv(4, 4); }
    const c = cv(4, 4), g = c.getContext('2d'); g.fillStyle = FACES.k[key].s; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true;
    return TEXC[id] = t;
  }
  const skinOf = key => kindOf(key) === 'paint' ? TJS : kindOf(key) === 'mesh' ? FACES.k[key].s : kindOf(key) === 'doll' ? (key === 'hantangdoll' ? '#d9d6d4' : '#f7d9cb') : '#e8bea0';
  // 게임이 시작할 때 자주 나오는 얼굴부터 받아 둠
  function preload(keys, prog) {
    let n = 0; if (!facesOk()) return Promise.resolve();
    return Promise.all(keys.filter(k => kindOf(k) === 'mesh').map((k, i, L) => new Promise(ok => {
      const im = new Image(), t = faceTex(k); im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; ok(); if (prog) prog(++n / L.length); }; im.onerror = () => ok(); im.src = 'tex/face/' + (MUNG[k] || k).replace(':', '') + '.webp';
    })));
  }

  // ---------- 머리카락: 가마에서 끝까지 한 번에 떨어지는 생머리 다발 ----------
  // 가닥 하나: 점들을 따라가는 볼록한 띠 (수염 · 잎 등에 씀)
  function ribbon(out, pts, nrm, wid, thick, o = {}) {
    const n = pts.length, A = o.arch || [[-1, 0], [-0.6, 0.72], [0, 1], [0.6, 0.72], [1, 0]], m = A.length, b0 = out.P.length / 3, T = V(0, 0, 0), S = V(0, 0, 0), q = V(0, 0, 0), u0 = o.u || 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); S.crossVectors(T, nrm[i]).normalize();
      const w = wid(i / (n - 1)), h = thick * Math.min(1, w / (o.w0 || 1) + 0.1), c = o.shade ? o.shade(i / (n - 1)) : 1;
      for (let j = 0; j < m; j++) {
        q.copy(pts[i]).addScaledVector(S, A[j][0] * w).addScaledVector(nrm[i], A[j][1] * h); const r = o.raw ? [q.x, q.y, q.z] : hp(q.x, q.y, q.z);
        out.P.push(r[0], r[1], r[2]); out.UV.push(u0 + (A[j][0] + 1) * 0.12, i / (n - 1)); out.T.push(T.x, T.y, T.z); const e = c * (0.8 + 0.4 * A[j][1]); if (o.col) out.C.push(o.col.r * e, o.col.g * e, o.col.b * e); else out.C.push(e, e, e);
        const k = 0.45; q.copy(nrm[i]).addScaledVector(S, A[j][0] * k).normalize(); out.N.push(q.x, q.y, q.z);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = b0 + i * m + j, b = a + m; out.I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const strandGeo = out => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.C, 3)); if (out.T && out.T.length === out.P.length) g.setAttribute('aT', new THREE.Float32BufferAttribute(out.T, 3)); g.setIndex(out.I); return g; };
  const newOut = () => ({ P: [], N: [], UV: [], C: [], I: [], T: [] });
  const curve = (x, L) => { if (x <= L[0][0]) return L[0][1]; for (let i = 0; i < L.length - 1; i++) if (x <= L[i + 1][0]) return lerp(L[i][1], L[i + 1][1], sm(L[i][0], L[i + 1][0], x)); return L[L.length - 1][1]; };
  // line: 방향(도, 왼쪽이 -) → 머리끝 높이. 없는 쪽은 좌우 대칭. tuck: 이 높이부터 머리통 쪽으로 말려 들어감
  const HV = { C: [0, 3.2, -2.3], rx: 9.15, rt: 10.7, rb: 9.2, rz: 10.1 };
  const BOWL = { C: [0, 3.1, -2.1], rx: 10.0, rt: 10.9, rb: 9.4, rz: 10.2 };
  const SIDE = [[56, 2.9], [66, 0.6], [74, -0.7], [81, 0.4], [88, 2.7], [104, 3.2], [118, 2.0], [136, -2.0], [180, -4.2]];
  const mir = L => L.slice().reverse().map(([a, y]) => [-a, y]).concat(L);
  const STY = {
    // 평소 케인: 눈썹까지 내려온 앞머리, 살짝 갈라진 틈
    bangs: { S: HV, w: [-0.06, 0.95, -0.36], line: mir([[2, 4.5], [30, 4.1], [44, 3.5]].concat(SIDE)), swirl: 0.12, sweep: 0.16, gap: [[-13, 5, 1.5], [17, 4, 0.9]], n: 46, tuck: [5.6, -1], jit: 0.45, over: 0.9 },
    // 가르마: 이마가 보이고 앞머리가 양옆으로 넘어감
    part: { S: HV, w: [-0.05, 0.93, -0.4], line: mir([[2, 4.6], [30, 3.6], [44, 2.9]].concat(SIDE)), swirl: 0.08, sweep: 0.05, part: { x: -2.2, k: 0.85, y: [10.6, 7.6] }, n: 46, tuck: [5.6, -1], jit: 0.4, over: 0.9 },
    // 옛날 케인 · 할아방탱이: 이마가 드러난 짧은 머리
    short: { S: { C: [0, 3.1, -2.4], rx: 8.6, rt: 10.1, rb: 8.9, rz: 9.7 }, w: [0.05, 0.93, -0.36], line: mir([[2, 7.4], [24, 7.2], [44, 6.2], [58, 4.2], [68, 1.8], [75, 0.4], [82, 1.4], [89, 3.0], [104, 3.4], [118, 2.4], [138, -1.4], [180, -3.4]]), swirl: 0.3, sweep: 0.4, n: 46, tuck: [6, 0], jit: 0.5, over: 0.75, flat: 0.25 },
    // 타지리리님: 젖어서 이마로 흐트러진 곱슬 머리
    wet: { S: { C: [0, 3.2, -2.3], rx: 9.0, rt: 10.5, rb: 9.1, rz: 10.0 }, w: [0.08, 0.94, -0.34], line: mir([[2, 5.6], [16, 5.0], [30, 5.2], [44, 4.1], [56, 3.2], [66, 1.4], [74, 0.4], [81, 1.0], [88, 2.8], [104, 2.9], [118, 1.4], [136, -2.6], [180, -5.6]]), swirl: 0.26, sweep: 0.22, gap: [[-24, 7, 2.6], [4, 6, 2.2], [30, 5, 1.8]], n: 72, tuck: [5.4, -1], jit: 1.35, over: 2.0, wave: 0.85 },
    // 뭉탱이: 좌우가 똑같은 바가지 머리. 짧고 삐죽한 앞머리, 관자놀이에서 귀 앞까지 내려옴
    mung: { S: BOWL, mirror: true, w: [0, 0.98, -0.2], line: mir([[0, 5.9], [9, 6.2], [20, 5.9], [32, 5.8], [44, 4.4], [54, 2.7], [63, 0.5], [71, -1.2], [77, -0.6], [84, 1.8], [94, 2.3], [108, 1.8], [124, -2.0], [180, -4.2]]), swirl: 0, sweep: 0, n: 48, tuck: [4.6, 0.2], jit: 0.35, over: 0.5, peak: 1 },
mungroof: { S: { C: [0, 2.9, -2.1], rx: 11.3, rt: 11.5, rb: 9.6, rz: 11.1 }, mirror: true, w: [0, 0.98, -0.1], line: mir([[0, 8.6], [20, 8.4], [34, 6.4], [50, 4.9], [70, 4.1], [90, 4.3], [130, 4.0], [180, 4.2]]), swirl: 0, sweep: 0, n: 48, tuck: [-20, -30], jit: 0.35, over: 0.5 },
    // 케숙이 가발: 옆가르마에 허리까지 구불구불
    long: { S: HV, w: [-0.04, 0.96, -0.1], line: mir([[2, 4.6], [28, 4.2], [40, 0.5], [50, -13], [100, -16.5], [180, -18]]), swirl: 0, sweep: 0.05, part: { x: -2.4, k: 1.0, y: [10.6, 7.6] }, n: 48, tuck: [-90, -99], jit: 1.4, over: 1.5, long: true, wide: 1.1 },
    // 한탕이 인형: 도톰한 바가지 머리
    bowl: { S: { C: DOLL.C, rx: 12.5, rt: 11.9, rb: 11, rz: 11.4 }, w: [0.05, 0.97, -0.2], line: mir([[0, 7.4], [30, 6.9], [52, 4.2], [70, -1.5], [100, -3.5], [180, -5.5]]), swirl: 0.1, sweep: 0.12, n: 34, tuck: [0, -8], jit: 0.7, over: 0.9, inner: DOLL },
  };
  // 머리 표면까지의 거리: 위는 부푼 모양, tuck 아래는 머리통에 붙음
  function hairR(st, d, y) {
    const R = E(st.S, d.x, d.y, d.z), I0 = st.inner || SK, bk = st.long ? 0 : 2.6 * sm(-0.1, -0.7, d.z), k = sm(st.tuck[0] + bk, st.tuck[1] + bk, y); if (k <= 0) return R;
    // 부푼 겉면과 머리통 겉면은 중심이 달라서 머리통 쪽 거리를 다시 구함
    const ox = st.S.C[0] - I0.C[0], oy = st.S.C[1] - I0.C[1], oz = st.S.C[2] - I0.C[2], b = d.y > 0 ? I0.rt : I0.rb, A = (d.x / I0.rx) ** 2 + (d.y / b) ** 2 + (d.z / I0.rz) ** 2, B2 = ox * d.x / I0.rx ** 2 + oy * d.y / b ** 2 + oz * d.z / I0.rz ** 2, C2 = (ox / I0.rx) ** 2 + (oy / b) ** 2 + (oz / I0.rz) ** 2 - 1, r = (-B2 + Math.sqrt(Math.max(0, B2 * B2 - A * C2))) / A + 0.45;
    return lerp(R, Math.min(R, r), k);
  }
  // 가마에서 az 방향으로 떨어지는 길. cap: 두피용 (가르마 · 앞머리 없이 이마 선까지)
  function hairPath(st, az, rj, cap) {
    const S = st.S, w0 = V(...st.w).normalize(), ax = V(0, 0, 1).addScaledVector(w0, -w0.z).normalize(), ay = V(0, 0, 0).crossVectors(w0, ax), t0 = ax.multiplyScalar(Math.cos(az)).addScaledVector(ay, Math.sin(az));
    const d = w0.clone().multiplyScalar(Math.cos(0.05)).addScaledVector(t0, Math.sin(0.05)), P = [], N = [], t = V(0, 0, 0), cr = V(0, 0, 0), step = 0.5; let fall = null, y = 12;
    const pt = st.part && !cap ? st.part : null; let side = 0;
    for (let i = 0; i < 130; i++) {
      if (!fall) {
        const R = hairR(st, d, y), q = V(S.C[0] + d.x * R, S.C[1] + d.y * R, S.C[2] + d.z * R), n = V(d.x / S.rx ** 2, d.y / S.rt ** 2, d.z / S.rz ** 2).normalize(); y = q.y; const tk = sm(st.tuck[0], st.tuck[1], y); if (tk > 0) { n.y -= tk * 0.35; n.normalize(); }
        P.push(q); N.push(n);
        const phi = Math.atan2(q.x, q.z + 1) * 57.3; let end = curve(phi, st.line) + rj; if (st.gap && !cap) for (const [g0, gw, gh] of st.gap) end += gh * Math.exp(-(((phi - g0) / gw) ** 2)); if (cap) { const a = Math.abs(phi); end = Math.max(end + 0.6, lerp(10.4, -99, sm(46, 62, a))); }
        if (q.y < end && i > 3) break;
        if (st.long && q.y < S.C[1] - 0.5) { fall = { x: q.x, z: q.z, y: q.y }; continue; }
        t.copy(w0).addScaledVector(d, -d.dot(w0)).negate().normalize(); cr.crossVectors(d, t);
        t.addScaledVector(cr, st.swirl * sm(0.98, 0.7, d.dot(w0))); if (st.sweep && !cap && d.z > 0) t.x += st.sweep * d.z * 1.6;
        if (pt && d.z > -0.2) { const dx = q.x - pt.x; if (!side) side = dx < 0 ? -1 : 1; t.x += side * pt.k * sm(-0.2, 0.5, d.z) * sm(9, 0, Math.abs(dx)) * sm(pt.y[0], pt.y[1], q.y); }
        if (d.y < 0) t.y -= 0.6; t.addScaledVector(d, -t.dot(d)).normalize(); d.addScaledVector(t, step / R).normalize();
      } else {
        const phi = Math.atan2(fall.x, fall.z + 2.5) * 57.3; if (fall.y < curve(phi, st.line) + rj) break;
        fall.y -= step; const k = sm(2, -14, fall.y); // 어깨 위로 살짝 벌어짐
        P.push(V(fall.x * (1 + 0.1 * k) + Math.sin(fall.y * 0.62 + az) * 0.7 * k, fall.y, fall.z * (1 + 0.12 * k) - (fall.z < 0 ? k * 1.2 : 0) + Math.cos(fall.y * 0.62 + az) * 0.6 * k)); N.push(V(fall.x, 0, fall.z + 2.5).normalize());
      }
    }
    return [P, N];
  }
  const at = (L, f) => { const x = clamp(f, 0, 1) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(x)); return L[i].clone().lerp(L[i + 1], x - i); };
  // 다발 하나: 왼쪽 길 a, 오른쪽 길 b 사이를 채우고 끝에서 한 점으로 모임
  function lock(out, a, b, o) {
    const K = o.K, M = o.M, b0 = out.P.length / 3, T = V(0, 0, 0), T2 = V(0, 0, 0), q = V(0, 0, 0), n = V(0, 0, 0), S = V(0, 0, 0), u0 = o.u, F = i => 1 - Math.pow(1 - i / K, 1.25), row = [];
    for (let i = 0; i <= K; i++) { const f = lerp(o.f0 || 0, o.f1, F(i)); row.push([at(a[0], f), at(b[0], f), at(a[1], f).add(at(b[1], f)).normalize()]); }
    const wmax = Math.max(...row.map(r => r[0].distanceTo(r[1]))) || 1;
    for (let i = 0; i <= K; i++) {
      const [A, B, N0] = row[i], u = F(i), p1 = row[Math.max(0, i - 1)], p2 = row[Math.min(K, i + 1)]; T.copy(p2[0]).add(p2[1]).sub(p1[0]).sub(p1[1]).normalize(); T2.copy(T); S.subVectors(B, A); const w = S.length(); S.divideScalar(w || 1);
      const con = 1 - Math.pow(sm(o.tip, 1, u), 1.35) * o.conv, lean = o.lean * Math.pow(sm(0.5, 1, u), 2), lift = o.lift + o.thick * 0.5 * u, cu = o.curl * Math.pow(sm(0.72, 1, u), 2);
      for (let j = 0; j < M; j++) {
        const c = j / (M - 1) * 2 - 1, x = c * con * 0.5 * o.fat, arch = (1 - c * c) * o.thick * (0.25 + 0.75 * u);
        q.copy(A).add(B).multiplyScalar(0.5).addScaledVector(S, x * w + lean + (o.wave ? Math.sin(o.ph + u * o.wf * PI2) * o.wave * sm(0.12, 0.7, u) : 0)).addScaledVector(N0, lift + arch - cu + (o.wave ? Math.cos(o.ph + u * o.wf * PI2) * o.wave * 0.4 * sm(0.2, 0.8, u) : 0)); const r = hp(q.x, q.y, q.z); out.P.push(r[0], r[1], r[2]);
        n.copy(N0).addScaledVector(S, c * lerp(0.1, 0.42, u)).normalize(); out.N.push(n.x, n.y, n.z); out.T.push(T2.x + S.x * -c * 0.2 * u, T2.y, T2.z + S.z * -c * 0.2 * u); out.UV.push(u0 + (c + 1) * 0.5 * Math.min(0.3, wmax * 0.085), u * o.vl);
        const e = o.shade * (0.86 + 0.14 * (1 - c * c)) * lerp(0.92, 1.04, sm(0, 0.35, u)) * lerp(1, o.dark, sm(0.7, 1, u)); out.C.push(e, e, e);
      }
    }
    for (let i = 0; i < K; i++) for (let j = 0; j < M - 1; j++) { const p = b0 + i * M + j, r = p + M; out.I.push(p, r, p + 1, p + 1, r, r + 1); }
  }
  // 두 길이 서로 반대쪽으로 갈라지면 (가르마) 그 자리에서 다발을 둘로 나눔
  function split(st, z0, z1) {
    const e = z => { const [P] = hairPath(st, z, 0); return P[P.length - 1]; }, A = e(z0), B = e(z1); if (A.distanceTo(B) < 5.5) return [[z0, z1]];
    let a = z0, b = z1; for (let i = 0; i < 12; i++) { const m = (a + b) / 2, Q = e(m); if (Q.distanceTo(A) < Q.distanceTo(B)) a = m; else b = m; } return [[z0, a], [b, z1]];
  }
  function hairGeo(style, lite) {
    return gc('h' + style + (lite ? 'l' : ''), () => {
      const st = STY[style], R = rnd(style.length * 97 + 5), out = newOut(), half = !!st.mirror, span = half ? PI : PI2, wide = st.wide || 1, K = lite ? 7 : 14, M = lite ? 3 : 5, Z = [], n = Math.round((lite ? st.n * 0.5 : st.n) * (half ? 0.5 : 1));
      // 다발 너비를 들쭉날쭉하게
      const w = []; for (let i = 0; i < n; i++) w.push(0.55 + R() * 0.9); const sum = w.reduce((x, y) => x + y, 0); let z = 0;
      for (const v of w) { const e = z + v / sum * span; for (const s of split(st, z, e)) Z.push(s); z = e; }
      const add = (z0, z1, o) => { const j = (R() - 0.5) * 2 * st.jit * (o.jit != null ? o.jit : 1) + (o.dy || 0), a = hairPath(st, z0, j), b = hairPath(st, z1, j); if (a[0].length < 5 || b[0].length < 5) return; const fr = Math.max(0, at(a[1], 1).z), bk = sm(-0.2, -0.8, at(a[1], 1).z); lock(out, a, b, Object.assign({ K, M, f1: 1, tip: 0.66 + 0.12 * bk, conv: 0.93 - 0.4 * bk, fat: 1.28 + 0.2 * bk, thick: 0.42 * wide, lift: 0.3, lean: (R() - 0.5) * 0.7 * (half ? 0.5 : 1), curl: 0.25 + 0.75 * fr * (half ? 0.6 : 1) * (R() * 0.8 + 0.2), u: R(), vl: 1, shade: 0.9 + R() * 0.2, dark: 0.72 }, st.wave ? { wave: st.wave * (0.5 + R() * 0.9), ph: R() * 6.3, wf: 1.5 + R() * 1.3, tip: 0.5, conv: 0.95, thick: 0.6, fat: 1.12 } : null, o)); };
      Z.forEach(([a, b], i) => add(a, b, { lift: 0.28 + (i % 2) * 0.13 }));
      if (!lite) {
        // 위에 덮이는 층: 끝이 조금 짧아서 층이 짐
        Z.forEach(([a, b], i) => { const k = b - a, s = (R() - 0.5) * 0.4 * k; if (R() < 0.75) add(a + k * 0.5 + s - k * 0.42, a + k * 0.5 + s + k * 0.42, { lift: 0.52 + R() * 0.12, dy: 0.4 + R() * st.over * 1.5, tip: 0.55, fat: 1.1, thick: 0.34 * wide, shade: 0.98 + R() * 0.16 }); });
        // 삐져나온 가는 가닥
        for (let i = 0; i < (half ? 22 : 46); i++) { const c = R() * span, h = 0.012 + R() * 0.022; if (half && (c < 0.75 || c > span - 0.06)) continue; if (split(st, c - h, c + h).length > 1) continue; if (!st.long && R() < 0.8 * sm(1.7, 2.3, half ? c : Math.min(c, PI2 - c))) continue; add(c - h, c + h, { K: 12, M: 3, lift: 0.5 + R() * 0.3, dy: -0.75 * R() * R() * (st.long ? 2 : 1), tip: 0.3, fat: 1.5, thick: 0.12, lean: (R() - 0.5) * (half ? 0.7 : 1.7), shade: 0.95 + R() * 0.25 }); }
        if (st.peak) for (let i = 0; i < 6; i++) { const c = 0.06 + i * 0.118, h = 0.054; add(c - h, c + h, { K: 14, lift: 0.6, dy: -0.35 - 0.75 * (i % 2 ? 0.2 : 1), jit: 0.15, tip: 0.7, fat: 1.25, lean: -0.1, curl: 0.9 }); }
      }
      if (half) { // 오른쪽 반을 그대로 왼쪽에 비춤
        const n0 = out.P.length / 3, m = out.I.length; for (let i = 0; i < n0; i++) { for (const k of ['P', 'N', 'T']) out[k].push(-out[k][i * 3], out[k][i * 3 + 1], out[k][i * 3 + 2]); out.UV.push(out.UV[i * 2], out.UV[i * 2 + 1]); out.C.push(out.C[i * 3], out.C[i * 3 + 1], out.C[i * 3 + 2]); }
        for (let i = 0; i < m; i += 3) out.I.push(out.I[i] + n0, out.I[i + 2] + n0, out.I[i + 1] + n0);
      }
      return strandGeo(out);
    });
  }
  // 두피를 덮는 안쪽 머리 (다발 사이로 살이 안 보이게)
  function capGeo(style, lite) {
    return gc('c' + style + (lite ? 'l' : ''), () => {
      const st = STY[style], P = [], N = [], UV = [], C = [], T = [], I = [], W = lite ? 30 : 64, H0 = lite ? 7 : 12, HX = 2, H = H0 + HX, I0 = st.inner || SK;
      for (let j = 0; j <= W; j++) {
        const [p, n] = hairPath(st, j / W * PI2, 0.35, true);
        for (let i = 0; i <= H; i++) {
          const f = Math.min(1, i / H0), q = at(p, f), m = at(n, f).normalize(), t = at(p, Math.min(1, f + 0.08)).sub(at(p, Math.max(0, f - 0.08))).normalize(); q.addScaledVector(m, 0.16);
          if (i > H0) { const u = (i - H0) / HX, vx = q.x - I0.C[0], vy = q.y - I0.C[1], vz = q.z - I0.C[2], L = Math.hypot(vx, vy, vz), e = E(I0, vx / L, vy / L, vz / L) * 0.93 / L; q.set(I0.C[0] + vx * lerp(1, e, u), I0.C[1] + vy * lerp(1, e, u) + u * 0.7, I0.C[2] + vz * lerp(1, e, u)); m.set(0, -1, 0).addScaledVector(n[n.length - 1], 0.4 * (1 - u)).normalize(); }
          P.push(...hp(q.x, q.y, q.z)); N.push(m.x, m.y, m.z); T.push(t.x, t.y, t.z); UV.push(j / W * 5, f); const c = i > H0 ? 0.5 : lerp(0.86, 0.66, f); C.push(c, c, c);
        }
      }
      for (let j = 0; j < W; j++) for (let i = 0; i < H; i++) { const a = j * (H + 1) + i, b = a + H + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      return strandGeo({ P, N, UV, C, I, T });
    });
  }
  // 은테 안경 (원본 짤에서 잰 모양)
  let glM = null;
  const glassMat = () => glM || (glM = new THREE.MeshStandardMaterial({ color: '#6f6c6a', metalness: 0.85, roughness: 0.32 }));
  function glassGeo(lite) {
    return gc('glass' + (lite ? 'l' : ''), () => {
      const Q = FACES.glass, zf = x => 5.75 - 0.03 * x * x, r = 0.15, sg = lite ? 5 : 8, L = [], tube = (P, closed, n, rr = r) => { const c = new THREE.CatmullRomCurve3(P.map(p => V(...hp(p[0], p[1], p[2]))), !!closed); L.push(new THREE.TubeGeometry(c, n, rr * HK, sg, !!closed)); };
      for (const s of [-1, 1]) {
        tube(Q.lens.map(([x, y]) => [-s * x, y, zf(x)]), true, lite ? 26 : 64);
        tube([[-s * -1.33, 2.93, zf(1.33)], [s * 0.9, 3.12, 6.1], [0, 3.22, 6.2]].map(([x, y, z]) => [x, y, z]), false, 8);
        tube([[s * 6.32, 2.06, zf(6.32)], [s * 6.9, 1.98, 3.9], [s * 7.7, 2.1, 1.8], [s * 8.3, 2.3, -0.6], [s * 8.5, 2.0, -3]], false, lite ? 8 : 20);
        if (!lite) tube([[s * 1.3, 1.9, zf(1.3)], [s * 1.25, 1.5, 5.2], [s * 1.2, 1.1, 5.3]], false, 6, 0.22);
      }
      let n = 0, ni = 0; for (const g of L) { n += g.attributes.position.count; ni += g.index.count; } const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = []; let o = 0; for (const g of L) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (const i of g.index.array) I.push(i + o); o += g.attributes.position.count; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(I); return g;
    });
  }
  const ST = {};
  const strandTex = light => {
    if (ST[!!light]) return ST[!!light]; let strandT;
    const c = cv(512, 256), g = c.getContext('2d'), R = rnd(9); g.fillStyle = light ? '#efefef' : '#d2d2d2'; g.fillRect(0, 0, 512, 256);
    // 가는 머리카락 한 올씩: 길이도 다르고 살짝 휨
    for (let i = 0; i < 2600; i++) { const v = light ? 175 + R() * 80 : R() < 0.55 ? 70 + R() * 80 : 210 + R() * 45, x = R() * 512, y0 = R() * 260 - 60, L = 60 + R() * 260, b = (R() - 0.5) * 5; g.strokeStyle = `rgba(${v},${v},${v},${0.1 + R() * 0.34})`; g.lineWidth = 0.6 + R() * 1.3; for (const o of [0, x < 8 ? 512 : x > 504 ? -512 : 0]) { g.beginPath(); g.moveTo(x + o, y0); g.quadraticCurveTo(x + o + b, y0 + L / 2, x + o + b * 0.4, y0 + L); g.stroke(); } }
    strandT = tex(c); strandT.wrapS = strandT.wrapT = THREE.RepeatWrapping; return ST[!!light] = strandT;
  };
  function hairColor(key) {
    const k = facesOk() && FACES.k[key]; if (key === 'tajiri') return '#1b1717'; if (kindOf(key) === 'doll' || !k) return '#2b282e'; if (isMung(key)) return '#2b2320';
    if (key === 'kesuk') return '#48526c'; if (key === 'halla') return '#85868c';
    // 사진 조명 때문에 푸르거나 보랏빛으로 찍힌 머리도 실제 머리색(검정 ~ 짙은 갈색)으로
    const c = col(k.h), h = {}; c.getHSL(h, THREE.SRGBColorSpace);
    return '#' + c.setHSL(0.045, 0.14, clamp(0.115 + h.l * 0.24, 0.13, 0.19), THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);
  }
  const STYLE = { kesuk: 'long', oldkane: 'short', halla: 'short', 'pool:7': 'part', 'pool:14': 'part', 'pool:16': 'part', 'pool:19': 'part', 'pool:5': 'part' }; for (const k of ['answer', 'soul', 'ansorry', 'cry', 'coker', 'ending', 'raccoon', 'ketki', 'contract', 'ad', 'kodrip', 'pool:9', 'pool:30', 'pool:21']) STYLE[k] = 'part';
  const hairStyle = key => key === 'tajiri' ? 'wet' : isMung(key) ? 'mung' : kindOf(key) === 'doll' ? 'bowl' : STYLE[key] || 'bangs';

  // ---------- 몸: 단면을 이어 붙인 살 + 뼈 가중치 ----------
  class Skin {
    constructor() { this.P = []; this.C = []; this.UV = []; this.D = []; this.SI = []; this.SW = []; this.I = []; this.weld = []; }
    get n() { return this.P.length / 3; }
    vert(x, y, z, u, v, c, d, w) { this.P.push(x, y, z); this.UV.push(u, v); this.C.push(c.r, c.g, c.b); this.D.push(d[0], d[1], d[2]); this.SI.push(w[0], w[1] || 0, w[3] || 0, 0); const b = w[2] || 0, e = w[4] || 0; this.SW.push(1 - b - e, b, e, 0); return this.n - 1; }
    // rings: { c:[x,y,z], rx, rz, w:[뼈1, 뼈2, 비율], v } · 옆 방향은 X/Z 평면. o: { seg, uv:[x0,x1], col, mat, a0, a1, pow, bump(ang, i) }
    loft(rings, o) {
      const seg = o.seg || 16, a0 = o.a0 != null ? o.a0 : -PI, a1 = o.a1 != null ? o.a1 : PI, open = o.a0 != null, AX = rings[0].ax === 'z' ? 2 : rings[0].ax === 'x' ? 0 : 1, dirU = rings[rings.length - 1].c[AX] > rings[0].c[AX], flip = AX === 2 ? !dirU : dirU, pw = 2 / (o.pow || 2), M = GFX.MATS[o.mat || 'fabric'], tl = M.tile || 1, c0 = o.col || WHITE, rows = [];
      let len = 0, per = 0; for (const r of rings) per = Math.max(per, (r.rx + r.rz) * PI * (a1 - a0) / PI2);
      rings.forEach((r, i) => {
        if (i) len += Math.hypot(r.c[0] - rings[i - 1].c[0], r.c[1] - rings[i - 1].c[1], r.c[2] - rings[i - 1].c[2]);
        const row = [], pu = []; if (o.uv) { let L = 0, px = 0, pz = 0; for (let j = 0; j <= seg; j++) { const an = lerp(a0, a1, j / seg), s = Math.sin(an), co = Math.cos(an), x = Math.sign(s) * Math.pow(Math.abs(s), pw) * r.rx, z = Math.sign(co) * Math.pow(Math.abs(co), pw) * r.rz; if (j) L += Math.hypot(x - px, z - pz); px = x; pz = z; pu.push(L); } }
        for (let j = 0; j <= seg; j++) {
          const f = j / seg, an = lerp(a0, a1, f), s = Math.sin(an), co = Math.cos(an), k = 1 + (o.bump ? o.bump(an, i, r) : 0), ax = Math.sign(s) * Math.pow(Math.abs(s), pw) * r.rx * k, az = Math.sign(co) * Math.pow(Math.abs(co), pw) * r.rz * k;
          let x = r.c[0], y = r.c[1], z = r.c[2]; if (r.ax === 'z') { x += ax; y += az; } else if (r.ax === 'x') { z += ax; y += az; } else { x += ax; z += az; y += r.tilt ? r.tilt(an) : 0; }
          const uv = o.uv ? [lerp(o.uv[0], o.uv[1], pu[seg] ? pu[j] / pu[seg] : f), r.v] : WUV; const c = r.col || (o.colf ? o.colf(an, i, y) : c0);
          row.push(this.vert(x, y, z, uv[0], uv[1], c, [f * Math.max(1, Math.round(per / tl)), len / tl, M.id], o.wf ? o.wf(x, y, z, r) : r.w));
        }
        if (!open) this.weld.push([row[0], row[seg]]);
        rows.push(row);
      });
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], d = rows[i + 1][j + 1]; if (flip) this.I.push(a, b, c, b, d, c); else this.I.push(a, c, b, b, c, d); }
      for (const [e, R] of [[o.cap0, 0], [o.cap1, rows.length - 1]]) if (e) { const r = rings[R], row = rows[R], i0 = this.P.length / 3, cc = r.col || c0; const m = this.vert(r.c[0], r.c[1] + (r.ax ? 0 : e), r.c[2] + (r.ax === 'z' ? e : 0), ...(o.uv ? [(o.uv[0] + o.uv[1]) / 2, r.v] : WUV), cc, [0, 0, M.id], r.w); for (let j = 0; j < seg; j++) if ((R === 0) !== flip) this.I.push(row[j], row[j + 1], m); else this.I.push(row[j + 1], row[j], m); void i0; }
      return rows;
    }
    // 곧거나 굽은 관 (손가락 · 끈 · 깃)
    tube(pts, rad, o) {
      const n = pts.length, seg = o.seg || 6, T = V(0, 0, 0), A = V(0, 0, 0), B = V(0, 0, 0), up = o.up || V(0, 0, 1), M = GFX.MATS[o.mat || 'none'], rows = [], c = o.col || WHITE;
      for (let i = 0; i < n; i++) {
        T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); A.crossVectors(T, up); if (A.lengthSq() < 0.01) A.crossVectors(T, V(1, 0, 0)); A.normalize(); B.crossVectors(A, T); const row = [];
        for (let j = 0; j <= seg; j++) { const a = j / seg * PI2, r = rad[i], f = o.flat || 1; row.push(this.vert(pts[i].x + (A.x * Math.cos(a) + B.x * Math.sin(a) * f) * r, pts[i].y + (A.y * Math.cos(a) + B.y * Math.sin(a) * f) * r, pts[i].z + (A.z * Math.cos(a) + B.z * Math.sin(a) * f) * r, WUV[0], WUV[1], c, [j / seg, i * 0.2, M.id], o.w)); }
        this.weld.push([row[0], row[seg]]); rows.push(row);
      }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = rows[i][j], b = rows[i][j + 1], c2 = rows[i + 1][j], d = rows[i + 1][j + 1]; this.I.push(a, b, c2, b, d, c2); }
      const e = this.vert(...pts[n - 1].clone().addScaledVector(T, rad[n - 1] * 0.6).toArray(), WUV[0], WUV[1], c, [0, 0, M.id], o.w); for (let j = 0; j < seg; j++) this.I.push(rows[n - 1][j], rows[n - 1][j + 1], e);
    }
    ball(c, rx, ry, rz, cl, mat, seg = 14) { const n = Math.max(6, seg >> 1), R = []; for (let i = 1; i < n; i++) { const a = i / n * PI; R.push({ c: [c[0], c[1] + Math.cos(a) * ry, c[2]], rx: Math.sin(a) * rx, rz: Math.sin(a) * rz, w: [0], v: 0 }); } const e = ry * (1 - Math.cos(PI / n)); this.loft(R, { seg, col: col(cl), mat: mat || 'none', cap0: e, cap1: -e }); return this; }
    box(c, sx, sy, sz, cl, mat, bev = 0.12, rot = 0) {
      const b = Math.min(sx, sy, sz) * bev, n0 = this.n, h = sy / 2; this.loft([[-h, 1 - b * 2 / Math.min(sx, sz)], [-h + b, 1], [h - b, 1], [h, 1 - b * 2 / Math.min(sx, sz)]].reverse().map(([y, k]) => ({ c: [c[0], c[1] + y, c[2]], rx: sx / 2 * k, rz: sz / 2 * k, w: [0], v: 0 })), { seg: 24, pow: 9, col: col(cl), mat: mat || 'none', cap0: 0.0005, cap1: -0.0005 });
      if (rot) for (let i = n0; i < this.n; i++) { const x = this.P[i * 3] - c[0], y = this.P[i * 3 + 1] - c[1]; this.P[i * 3] = c[0] + x * Math.cos(rot) - y * Math.sin(rot); this.P[i * 3 + 1] = c[1] + x * Math.sin(rot) + y * Math.cos(rot); } return this;
    }
    geo() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.UV, 2)); g.setAttribute('duv', new THREE.Float32BufferAttribute(this.D, 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4)); g.setIndex(this.I); g.computeVertexNormals();
      const N = g.attributes.normal.array; for (const [a, b] of this.weld) { let x = N[a * 3] + N[b * 3], y = N[a * 3 + 1] + N[b * 3 + 1], z = N[a * 3 + 2] + N[b * 3 + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; for (const i of [a, b]) { N[i * 3] = x; N[i * 3 + 1] = y; N[i * 3 + 2] = z; } }
      g.computeBoundingSphere(); g.boundingSphere.radius *= 1.5; return g;
    }
  }
  const WHITE = col('#ffffff');
  // 옷 그림판: 512 × 768. 몸통(0~310) · 소매(320~490) · 바지(320~590) · 치마·자락(600~735) · 흰 칸(740~)
  const AW = 512, AH = 768, WUV = [0.75, 1 - 754 / AH], vv = y => 1 - y / AH;
  const REG = { torso: [0, 1, 4, 306], arm: [0.008, 0.492, 324, 486], leg: [0.508, 0.992, 324, 586], skirt: [0, 1, 604, 732] };
  // 옷 종류 → 몸 모양. top: tee | long | hoodie | suit | coat | robe | dress | track
  function bodyGeo(o) {
    const top = o.top || 'long', bulk = o.bulk || 1, key = 'b' + [top, bulk, o.skin, o.shoe, o.accent || '', o.short ? 1 : 0, o.slim ? 1 : 0, o.grip || ''].join('|');
    return gc(key, () => {
      const S = new Skin(), sk = col(o.skin || '#e8bea0'), skD = sk.clone().multiplyScalar(0.86), jacket = top === 'suit' || top === 'coat' || top === 'hoodie' || top === 'track', th = (jacket ? 1.07 : 1.0) * bulk, hemY = top === 'suit' ? 0.8 : top === 'dress' || top === 'robe' ? 0.98 : top === 'gi' ? 0.96 : jacket ? 0.84 : 0.85, gi = top === 'gi';
      const rT = REG.torso, rA = REG.arm, rL = REG.leg, gi0 = gi;
      // 몸통
      const prof = gi0 ? [[0.96, 0.163, 0.117], [0.99, 0.161, 0.115], [1.02, 0.159, 0.113], [1.05, 0.16, 0.114], [1.08, 0.163, 0.115], [1.11, 0.167, 0.118], [1.14, 0.171, 0.121], [1.165, 0.175, 0.123], [1.19, 0.179, 0.125], [1.215, 0.182, 0.126], [1.24, 0.185, 0.126], [1.27, 0.188, 0.125], [1.3, 0.19, 0.121], [1.33, 0.188, 0.116], [1.355, 0.184, 0.111], [1.38, 0.17, 0.102], [1.405, 0.143, 0.092], [1.428, 0.108, 0.081], [1.446, 0.083, 0.074]] : [[0.8, 0.176, 0.13], [0.84, 0.172, 0.126], [0.9, 0.17, 0.123], [0.96, 0.163, 0.117], [1.02, 0.159, 0.113], [1.08, 0.163, 0.115], [1.14, 0.171, 0.121], [1.2, 0.18, 0.126], [1.26, 0.187, 0.126], [1.31, 0.19, 0.12], [1.35, 0.186, 0.112], [1.38, 0.17, 0.102], [1.405, 0.143, 0.092], [1.428, 0.108, 0.081], [1.446, 0.083, 0.074]];
      if (gi) for (const p of prof) { const y = p[0]; p[1] *= y > 1.37 ? 1.1 : lerp(1.08, 1.2, sm(1.0, 1.26, y)); p[2] *= y > 1.37 ? 1.08 : lerp(1.16, 1.22, sm(1.0, 1.24, y)); }
      if (o.slim) for (const p of prof) { const k = p[0] > 1.2 ? 0.92 : p[0] > 1 ? 0.88 : 0.94; p[1] *= k; p[2] *= k; }
      const ty = y => vv(lerp(rT[3], rT[2], clamp((y - 0.8) / 0.65, 0, 1))), rows = prof.filter(p => p[0] >= hemY - 0.001);
      S.loft(rows.map(([y, a, b], i) => ({ c: [0, y, y > 1.3 ? -0.008 : 0], rx: a * th * (i === 0 && jacket ? (top === 'hoodie' || top === 'track' ? 0.95 : 1.03) : 1), rz: b * th * (i === 0 && (top === 'hoodie' || top === 'track') ? 0.95 : 1), v: ty(y), w: [BI.hips, BI.chest, sm(0.95, 1.13, y)] })), { seg: gi ? 56 : 32, uv: [0, 1], pow: gi ? 2.2 : 2.35, mat: gi ? 'skin' : 'fabric',
        bump: gi ? (a, i, r) => { const y = r.c[1], e = Math.abs(a), G2 = (v, w) => Math.exp(-(v * v) / (w * w)); // 가슴 · 복근 · 등 근육
          return 0.08 * G2(e - 0.52, 0.38) * G2(y - 1.24, 0.066) - 0.035 * G2(a, 0.12) * sm(1.08, 1.18, y) - 0.034 * G2(e - 0.48, 0.42) * G2(y - 1.158, 0.024) + 0.012 * G2(e - 0.22, 0.15) * (0.4 + 0.6 * Math.abs(Math.cos((y - 1.0) * 46))) * sm(1.17, 1.1, y) + 0.035 * G2(a, 0.7) * G2(y - 1.04, 0.06) + 0.05 * G2(e - 1.75, 0.45) * G2(y - 1.2, 0.09) - 0.06 * G2(e - PI, 0.16) * sm(1.4, 1.3, y) + 0.05 * G2(e - 2.55, 0.32) * G2(y - 1.28, 0.08); }
        : (a, i, r) => { const y = r.c[1], side = Math.pow(Math.abs(Math.sin(a)), 4); return 0.022 * Math.sin(y * 74 + Math.sin(a * 2) * 2.2) * side * sm(1.24, 1.0, y) + 0.014 * Math.sin(a * 5 + y * 30) * sm(1.1, 0.88, y) + (Math.abs(a) > 2.2 ? 0.02 * sm(1.1, 1.3, y) : 0); } });
      // 목
      S.loft([[1.40, 0.066], [1.43, 0.058], [1.46, 0.054], [1.5, 0.055], [1.54, 0.056]].map(([y, r]) => ({ c: [0, y, 0.004 - (y - 1.4) * 0.05], rx: r * (gi ? 1.24 : 1), rz: r * (gi ? 1.2 : 1.04), w: [BI.chest, BI.head, sm(1.42, 1.5, y)], v: 0 })), { seg: gi ? 24 : 14, col: gi ? sk : skD, mat: 'skin' });
      // 옷깃
      const ring = (y, rx, rz, z, tilt, a0 = -PI, a1 = PI, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return V(Math.sin(a) * rx, y - Math.cos(a) * tilt, z + Math.cos(a) * rz); });
      const ac = col(o.accent || '#ffffff'), chestW = [BI.chest];
      if (top === 'hoodie') { S.tube(ring(1.436, 0.098, 0.09, -0.006, 0.026), new Array(23).fill(0).map((_, i) => 0.022 + 0.018 * Math.abs(i / 22 - 0.5) * -2 + 0.018), { seg: 8, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) });
        const H = []; for (let i = 0; i <= 8; i++) { const a = lerp(-1, 1, i / 8); H.push(V(a * 0.115, 1.41 - a * a * 0.02, -0.105 + a * a * 0.05)); } S.tube(H, [0.02, 0.045, 0.062, 0.07, 0.073, 0.07, 0.062, 0.045, 0.02], { seg: 10, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) });
        for (const q of [-1, 1]) S.tube([V(q * 0.035, 1.405, 0.092), V(q * 0.04, 1.36, 0.118), V(q * 0.038, 1.27, 0.137)], [0.005, 0.005, 0.0065], { seg: 6, w: chestW, col: WHITE }); }
      else if (top === 'suit' || top === 'coat') { S.tube(ring(1.437, 0.09, 0.082, -0.006, 0.03, 0.55, PI2 - 0.55), new Array(23).fill(0.017), { seg: 6, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) }); S.tube(ring(1.452, 0.07, 0.066, 0, 0.012), new Array(23).fill(0.0095), { seg: 6, w: chestW, col: WHITE, up: V(0, 1, 0) }); }
      else if (gi) { // 승모근 · 검은 띠와 매듭
        for (const q of [-1, 1]) S.tube([V(q * 0.03, 1.45, -0.014), V(q * 0.045, 1.448, -0.014), V(q * 0.09, 1.424, -0.018), V(q * 0.15, 1.396, -0.016)], [0.001, 0.022, 0.033, 0.03], { seg: 16, w: chestW, mat: 'skin', col: sk });
        S.box([0.006, 0.985, 0.147], 0.045, 0.036, 0.026, '#c9ccd2', 'fabric', 0.3); for (const [q, y1, cl] of [[-1, 0.5, '#c9ccd2'], [1, 0.56, '#23242a']]) S.tube([V(0.006 + q * 0.01, 0.98, 0.15), V(0.006 + q * 0.024, 0.88, 0.168), V(0.006 + q * 0.032, 0.72, 0.172), V(0.006 + q * 0.036, y1, 0.168)], [0.015, 0.018, 0.019, 0.019], { seg: 8, w: [BI.hips], mat: 'fabric', col: col(cl), flat: 0.25 }); }
      else S.tube(ring(1.441, 0.083, 0.077, -0.004, top === 'track' ? 0.004 : 0.014), new Array(23).fill(top === 'track' ? 0.018 : 0.0115), { seg: 7, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) });
      // 팔 · 손
      const shortS = top === 'tee' || top === 'dress', sleeve = top === 'robe' ? 1.5 : jacket ? 1.12 : 1;
      for (const q of [1, -1]) {
        const A = q > 0 ? BI.armL : BI.armR, F = A + 1, H = A + 2, X = q * D.armX, wA = y => y > 1.335 ? [BI.chest, A, sm(1.412, 1.345, y)] : [A, F, sm(1.15, 1.03, y)];
        const ay = y => vv(lerp(rA[2], rA[3], clamp((1.43 - y) / 0.6, 0, 1)));
        const sl = gi ? [[1.41, 0.014], [1.404, 0.034], [1.39, 0.05], [1.368, 0.062], [1.338, 0.07], [1.3, 0.071], [1.26, 0.066], [1.215, 0.063], [1.17, 0.059], [1.13, 0.052], [1.095, 0.047], [1.06, 0.05], [1.02, 0.051], [0.98, 0.046], [0.94, 0.039], [0.9, 0.034], [0.865, 0.0325]] : shortS ? [[1.408, 0.014], [1.402, 0.03], [1.389, 0.043], [1.368, 0.054], [1.338, 0.0625], [1.3, 0.066], [1.25, 0.066], [1.19, 0.066], [1.15, 0.067], [1.148, 0.062]]
          : [[1.408, 0.014], [1.402, 0.03], [1.389, 0.043], [1.368, 0.0535], [1.338, 0.0612], [1.3, 0.0642], [1.25, 0.0625], [1.19, 0.06], [1.14, 0.057], [1.11, 0.0565], [1.08, 0.056], [1.05, 0.055], [1.0, 0.053], [0.95, 0.05], [0.91, 0.05], [0.89, 0.048], [0.865, 0.044]];
        const flare = y => top === 'robe' ? lerp(1, sleeve, sm(1.3, 0.87, y)) : 1;
        S.loft(sl.map(([y, r]) => ({ c: [X - q * 0.07 * Math.pow(clamp((y - 1.29) / 0.118, 0, 1), 1.7), y, -0.006 * sm(1.3, 1.4, y)], rx: r * (jacket ? 1.1 : 1) * flare(y) * Math.sqrt(bulk), rz: r * (jacket ? 1.12 : 1.04) * flare(y) * Math.sqrt(bulk), v: ay(y), w: wA(y) })), { seg: gi ? 22 : 14, mat: gi ? 'skin' : 'fabric', uv: q > 0 ? [rA[0], rA[1]] : [rA[1], rA[0]], cap0: 0.003, cap1: shortS ? 0 : 0.004,
          bump: gi ? (a, i, r) => { const y = r.c[1], z = Math.cos(a), x = Math.sin(a) * q; return 0.13 * Math.max(0, z) * Math.exp(-(((y - 1.2) / 0.05) ** 2)) + 0.1 * Math.max(0, -z) * Math.exp(-(((y - 1.22) / 0.06) ** 2)) + 0.12 * Math.max(0, x) * Math.exp(-(((y - 1.335) / 0.045) ** 2)) - 0.07 * Math.exp(-(((y - 1.268) / 0.016) ** 2)) * Math.max(0, x) + 0.1 * Math.max(0, x) * Math.exp(-(((y - 1.03) / 0.045) ** 2)) + (y < 0.93 ? 0.03 * Math.sin(y * 420) : 0); } : (a, i, r) => { const y = r.c[1], m = Math.max(sm(1.0, 1.07, y) * sm(1.16, 1.1, y), 0.8 * sm(0.97, 0.9, y) * sm(0.868, 0.885, y)); return 0.075 * m * Math.sin(y * 190 + Math.sin(a) * 1.6); } });
        if (gi) { const rb = y => 1 + 0.02 * Math.sin(y * 260); S.loft([[1.178, 0.058], [1.174, 0.0665], [1.14, 0.0605], [1.1, 0.0565], [1.06, 0.0585], [1.025, 0.0585], [1.021, 0.05]].map(([y, r]) => ({ c: [X, y, 0], rx: r, rz: r * 1.06, w: wA(y), v: 0 })), { seg: 24, col: col('#16171b'), mat: 'fabric', bump: (a, i, r) => 0.02 * Math.sin(r.c[1] * 210 + Math.sin(a) * 1.5) });
          S.loft([[0.985, 0.046], [0.982, 0.0505], [0.96, 0.0485], [0.94, 0.0455], [0.92, 0.0425], [0.9, 0.0395], [0.88, 0.0375], [0.862, 0.0368], [0.845, 0.038], [0.842, 0.033]].map(([y, r]) => ({ c: [X, y, 0], rx: r * rb(y), rz: r * 1.06, w: y < 0.87 ? [F, H, 0.5] : wA(y), v: 0 })), { seg: 24, col: col('#f2efe8'), mat: 'fabric', bump: (a, i, r) => 0.022 * Math.sin(r.c[1] * 330 + a * 0.8) }); }
        if (shortS || top === 'dress') S.loft([[1.2, 0.05], [1.14, 0.046], [1.09, 0.043], [1.04, 0.043], [0.97, 0.038], [0.9, 0.031], [0.855, 0.029]].map(([y, r]) => ({ c: [X, y, 0], rx: r, rz: r * 1.08, w: wA(y), v: 0 })), { seg: 12, col: sk, mat: 'skin' });
        // 손: 손바닥 + 손가락 넷 + 엄지 (살짝 오므림)
        const hw = [H], k = 1.2, hy = D.wrist;
        S.loft([[0.015, 0.027, 0.03], [-0.01, 0.024, 0.033], [-0.04, 0.0235, 0.041], [-0.07, 0.022, 0.043], [-0.088, 0.017, 0.039]].map(([y, a, b]) => ({ c: [X, hy + y * k, 0.002], rx: a * k, rz: b * k, w: y > 0 ? [F, H, 0.5] : hw, v: 0 })), { seg: 12, col: sk, mat: 'skin', cap1: -0.006, pow: 2.3 });
        for (let f = 0; f < 4; f++) { const z = (0.031 - f * 0.0205) * k, L = [0.052, 0.06, 0.056, 0.044][f] * k; const y0 = hy - 0.084 * k; if (o.grip && (q > 0 ? /L/ : /R/).test(o.grip)) { S.tube([V(X + q * 0.004, y0 + 0.012, z), V(X - q * 0.004, y0 - 0.016, z), V(X - q * 0.03, y0 - 0.03, z * 0.98), V(X - q * 0.054, y0 - 0.014, z * 0.96), V(X - q * 0.052, y0 + 0.012, z * 0.95)], [0.0118 * k, 0.0125 * k, 0.012 * k, 0.0112 * k, 0.009 * k], { seg: 7, col: sk, mat: 'skin', w: hw }); continue; } S.tube([V(X, y0 + 0.012, z), V(X - q * 0.004, y0 - L * 0.36, z * 1.02), V(X - q * 0.018, y0 - L * 0.74, z), V(X - q * 0.036, y0 - L * 0.96, z * 0.97)], [0.0118 * k, 0.0115 * k, 0.0105 * k, 0.0085 * k], { seg: 7, col: sk, mat: 'skin', w: hw }); }
        S.tube([V(X - q * 0.004, hy - 0.022 * k, 0.03 * k), V(X - q * 0.012, hy - 0.05 * k, 0.052 * k), V(X - q * 0.022, hy - 0.076 * k, 0.057 * k), V(X - q * 0.03, hy - 0.096 * k, 0.052 * k)], [0.0145 * k, 0.0135 * k, 0.0118 * k, 0.0095 * k], { seg: 7, col: sk, mat: 'skin', w: hw });
      }
      // 바지 · 다리 · 신발
      const ly = y => vv(lerp(rL[2], rL[3], clamp((0.98 - y) / 0.93, 0, 1))), short = !!o.short;
      if (!gi) S.loft([[1.0, 0.15, 0.106], [0.95, 0.156, 0.112], [0.9, 0.161, 0.118], [0.86, 0.157, 0.116], [0.82, 0.138, 0.106], [0.795, 0.105, 0.09]].map(([y, a, b]) => ({ c: [0, y, 0], rx: a, rz: b, v: ly(y), w: [BI.hips] })), { seg: 24, uv: [rL[0], rL[1]], pow: 2.3, cap1: -0.012 });
      for (const q of [1, -1]) {
        const T = q > 0 ? BI.thighL : BI.thighR, N = T + 1, Ft = T + 2, X = q * D.legX, wl = y => y > 0.7 ? [BI.hips, T, sm(0.93, 0.8, y)] : [T, N, sm(0.55, 0.42, y)];
        const L = [[0.92, 0.076], [0.88, 0.092], [0.82, 0.097], [0.75, 0.094], [0.66, 0.086], [0.58, 0.079], [0.53, 0.073], [0.49, 0.0715], [0.45, 0.07], [0.4, 0.0685], [0.33, 0.066], [0.26, 0.0635], [0.19, 0.062], [0.15, 0.062], [0.115, 0.063], [0.085, 0.065], [0.066, 0.063]].filter(p => !short || p[0] >= 0.53);
        if (gi) S.loft([[0.4, 0.05], [0.39, 0.06], [0.33, 0.063], [0.26, 0.059], [0.2, 0.053], [0.14, 0.05], [0.09, 0.052], [0.07, 0.05]].map(([y, r]) => ({ c: [X, y, y < 0.16 ? 0.004 : -0.004], rx: r, rz: r * 1.08, w: wl(y), v: 0 })), { seg: 18, mat: 'skin', col: col('#17181c'), bump: (a, i, r) => 0.02 * Math.sin(r.c[1] * 150 + a) });
        else S.loft(L.map(([y, r]) => ({ c: [X + (0.8 - Math.min(0.8, y)) * -0.012 * q, y, y < 0.5 ? -0.004 : 0], rx: r * (short ? 1.06 : 1), rz: r * 1.06, v: ly(y), w: wl(y) })), { seg: 16, uv: q > 0 ? [rL[0], rL[1]] : [rL[1], rL[0]], cap1: 0.01,
          bump: (a, i, r) => { const y = r.c[1], m = Math.max(sm(0.4, 0.47, y) * sm(0.56, 0.5, y) * 0.8, sm(0.24, 0.12, y)); return 0.05 * m * Math.sin(y * 150 + Math.sin(a + q) * 1.8); } });
        if (short) S.loft([[0.6, 0.06], [0.5, 0.054], [0.44, 0.052], [0.36, 0.055], [0.26, 0.048], [0.16, 0.036], [0.08, 0.035]].map(([y, r]) => ({ c: [X, y, y < 0.4 ? -0.006 : 0], rx: r, rz: r * 1.06, w: wl(y), v: 0, col: y < 0.17 ? WHITE : sk })), { seg: 12, mat: 'skin' });
        const sc = col(o.shoe || '#26272c'), sole = col(gi ? '#0c0c0e' : '#e9e8e4'), toe = sc.clone().lerp(WHITE, gi ? 0.04 : 0.25);
        const Z = [[-0.082, 0.03, 0.06], [-0.078, 0.043, 0.088], [-0.05, 0.05, 0.108], [-0.01, 0.051, 0.112], [0.03, 0.053, 0.1], [0.07, 0.0555, 0.08], [0.11, 0.056, 0.066], [0.145, 0.05, 0.056], [0.168, 0.036, 0.045], [0.176, 0.02, 0.034]];
        S.loft(Z.map(([z, w, h]) => ({ ax: 'z', c: [X, h / 2 + 0.002, z], rx: w, rz: h / 2, w: [Ft], v: 0 })), { seg: 16, pow: 2.7, mat: 'none', cap0: -0.004, cap1: 0.004, colf: (a, i, y) => y < 0.026 ? sole : i > 6 ? toe : sc });
        for (let k = 0; k < 3; k++) S.tube([V(X - 0.026, 0.1 - k * 0.0125, 0.032 + k * 0.022), V(X, 0.112 - k * 0.0135, 0.034 + k * 0.022), V(X + 0.026, 0.1 - k * 0.0125, 0.032 + k * 0.022)], [0.0045, 0.0045, 0.0045], { seg: 5, w: [Ft], col: WHITE });
      }
      // 자락: 로브 · 원피스 · 가운 · 정장 옷자락
      const skirt = top === 'robe' ? [0.2, 1.02, 1.25] : top === 'dress' ? [0.5, 1.02, 1.05] : top === 'coat' ? [0.42, 0.98, 1.0] : null;
      if (skirt) {
        const [y1, y0, fl] = skirt, n = 10, rk = REG.skirt, open = top === 'coat', rr = [];
        for (let i = 0; i <= n; i++) { const f = i / n, y = lerp(y0, y1, f), r = lerp(0.165, 0.2 * fl + 0.08, Math.pow(f, 0.8)) * (top === 'coat' ? 1.04 : 1); rr.push({ c: [0, y, 0], rx: r, rz: r * 0.82, v: vv(lerp(rk[2], rk[3], f)), f }); }
        S.loft(rr, { seg: 40, uv: [0, 1], a0: open ? 0.32 : null, a1: open ? PI2 - 0.32 : null, bump: (a, i, r) => 0.055 * r.f * Math.sin(a * 9) + 0.03 * r.f * Math.sin(a * 4 + 1),
          wf: (x, y, z, r) => { const k = 0.62 * Math.pow(r.f, 0.7), s = sm(-0.09, 0.09, x); return [BI.hips, BI.thighL, k * s, BI.thighR, k * (1 - s)]; } });
      }
      return S.geo();
    });
  }

  // ---------- 타지리리님 바지: 번들거리는 검은 에나멜 · 은빛 용 · 불꽃 ----------
  const giGeo = () => gc('gi', () => {
    const S = new Skin(), Y1 = 1.02, Y0 = 0.19, v = y => clamp((y - Y0) / (Y1 - Y0), 0.002, 0.998), gm = (a, b, c0) => Math.exp(-(((a - b) / c0) ** 2));
    S.loft([[1.012, 0.176, 0.133], [1.018, 0.184, 0.142], [0.985, 0.186, 0.144], [0.96, 0.181, 0.14], [0.93, 0.186, 0.142], [0.89, 0.192, 0.145], [0.85, 0.194, 0.144], [0.81, 0.182, 0.136], [0.785, 0.15, 0.118]].map(([y, a, b]) => ({ c: [0, y, 0], rx: a, rz: b, v: v(y), w: [BI.hips] })), { seg: 56, uv: [0, 1], pow: 2.3, mat: 'none', cap1: -0.012, bump: (a, i, r) => 0.022 * Math.sin(a * 9 + r.c[1] * 26) * gm(r.c[1], 0.9, 0.07) + (r.c[1] > 0.965 && r.c[1] < 1.0 ? 0.012 * Math.sin(a * 46) : 0) });
    for (const q of [1, -1]) {
      const T = q > 0 ? BI.thighL : BI.thighR, N = T + 1, X = q * D.legX, wl = y => y > 0.7 ? [BI.hips, T, sm(0.93, 0.8, y)] : [T, N, sm(0.56, 0.4, y)];
      const R0 = [[0.93, 0.08, 0.1], [0.89, 0.102, 0.122], [0.84, 0.113, 0.13], [0.78, 0.118, 0.13], [0.72, 0.118, 0.128], [0.66, 0.117, 0.126], [0.6, 0.117, 0.126], [0.55, 0.118, 0.127], [0.5, 0.121, 0.13], [0.45, 0.125, 0.134], [0.4, 0.129, 0.138], [0.35, 0.134, 0.143], [0.3, 0.139, 0.148], [0.25, 0.145, 0.154], [0.205, 0.15, 0.159], [0.192, 0.15, 0.159], [0.196, 0.143, 0.152], [0.26, 0.128, 0.137]];
      S.loft(R0.map(([y, a, b], i) => ({ c: [X + q * 0.055 * sm(0.85, 0.2, y), y, 0.004], rx: a, rz: b, v: i > 15 ? 0.004 : v(y), w: wl(y), k: sm(0.8, 0.25, y) })), { seg: 64, mat: 'none', uv: q > 0 ? [0.5, 1] : [0, 0.5], bump: (a, i, r) => { const y = r.c[1]; return r.k * (0.085 * Math.sin(a * 4 + q + y * 4) + 0.045 * Math.sin(a * 7 + 1.3 - y * 9) + 0.02 * Math.sin(a * 13 + y * 14)) + 0.03 * Math.sin(y * 38 + Math.sin(a * 2 + q) * 2.6) * gm(y, 0.52, 0.12) + 0.025 * Math.sin(y * 52 + a * 3) * gm(y, 0.8, 0.09); } });
    }
    return S.geo();
  });
  let giM = null;
  function giMat() {
    if (giM) return giM.clone();
    const W = 2048, H = 1024, c = cv(W, H), g = c.getContext('2d'), R = rnd(5); g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    // 다리 하나 = 폭 1024, 옷감에서는 가로가 1.0 : 세로 1.1 쯤이라 거의 그대로
    const path = P => { const L = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c1 = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 14; k++) { const t = k / 14, t2 = t * t, t3 = t2 * t, f = (w, x, y, z) => 0.5 * (2 * x + (y - w) * t + (2 * w - 5 * x + 4 * y - z) * t2 + (3 * x - w - 3 * y + z) * t3); L.push([f(a[0], b[0], c1[0], d[0]), f(a[1], b[1], c1[1], d[1])]); } } L.push(P[P.length - 1].slice(0, 2)); return L; };
    const strip = (L, wf, cl) => { const A = [], B2 = []; L.forEach((q, i) => { const p1 = L[Math.max(0, i - 1)], p2 = L[Math.min(L.length - 1, i + 1)], l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1, nx = -(p2[1] - p1[1]) / l, ny = (p2[0] - p1[0]) / l, w = wf(i / (L.length - 1)); A.push([q[0] + nx * w, q[1] + ny * w]); B2.push([q[0] - nx * w, q[1] - ny * w]); }); g.fillStyle = cl; g.beginPath(); A.concat(B2.reverse()).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
    // 불꽃: 갈고리처럼 휘는 혀
    const flame = (x, y, s, rot, c1, c2, fl = 1) => { const P = [[0, 120], [-60, 60], [-46, -20], [30, -60], [66, -10], [28, 34]].map(([a, b]) => { const X = a * fl * s * 0.66, Y2 = b * s * 0.8; return [x + X * Math.cos(rot) - Y2 * Math.sin(rot), y + X * Math.sin(rot) + Y2 * Math.cos(rot)]; }), L = path(P), w = u => s * 14.5 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.07)), 0.7); strip(L, u => w(u) + 5, c2); strip(L, w, c1); };
    const RD = '#d8252b', OR = '#f2652a', YL = '#f6c22b', YO = '#f4a51c';
    // 오른다리: 빨강 · 주황 · 노랑 불꽃
    for (const [x, y, s, r, a, b, f] of [[300, 250, 1.15, 0.5, OR, '#7a1712', 1], [560, 190, 1.0, -0.5, YL, '#8a5a08', -1], [760, 330, 1.1, 0.25, RD, '#5c0d10', 1], [470, 430, 1.3, 0.3, RD, '#5c0d10', -1], [230, 520, 1.1, -0.2, YL, '#8a5a08', 1], [680, 560, 1.25, -0.3, OR, '#7a1712', 1], [400, 700, 1.35, 0.15, RD, '#5c0d10', 1], [860, 720, 1.2, 0.4, RD, '#5c0d10', -1], [600, 860, 1.5, 0, RD, '#5c0d10', 1], [180, 800, 1.3, 0.2, OR, '#7a1712', -1], [100, 300, 1.1, 0.4, RD, '#5c0d10', 1], [940, 480, 1.1, -0.2, YL, '#8a5a08', 1]]) flame(x, y, s, r, a, b, f);
    for (let i = 0; i < 17; i++) { const x = i * 64 - 10, h = 34 + (i * 37 % 40); g.fillStyle = i % 2 ? RD : '#a3161d'; g.beginPath(); g.moveTo(x - 40, H); g.quadraticCurveTo(x - 26, H - h * 0.6, x + 8, H - h); g.quadraticCurveTo(x + 2, H - h * 0.4, x + 44, H); g.fill(); }
    // 왼다리: 은빛 용 (금색 테두리 · 비늘 · 갈기 · 발톱)
    const DP = path([[1700, 150], [1560, 190], [1420, 300], [1500, 430], [1690, 470], [1780, 590], [1660, 710], [1450, 720], [1330, 820], [1420, 930], [1560, 960]]), dw = u => 58 * Math.min(1, 0.72 + u * 2) * Math.pow(1 - u * 0.86, 0.75) + 5;
    for (const [i0, sd] of [[34, 1], [62, -1], [96, 1]]) { const q = DP[i0], q2 = DP[i0 + 4], a = Math.atan2(q2[1] - q[1], q2[0] - q[0]) + sd * 1.35, E2 = [q[0] + Math.cos(a) * 118, q[1] + Math.sin(a) * 118], K2 = [q[0] + Math.cos(a - sd * 0.5) * 74, q[1] + Math.sin(a - sd * 0.5) * 74], L = path([q, K2, E2]); strip(L, u => 25 - u * 9 + 7, YL); strip(L, u => 25 - u * 9, '#c3c8cf'); for (const t of [-0.85, -0.3, 0.3, 0.85]) { const Lc = path([E2, [E2[0] + Math.cos(a + t) * 30, E2[1] + Math.sin(a + t) * 30], [E2[0] + Math.cos(a + t + sd * 0.35) * 56, E2[1] + Math.sin(a + t + sd * 0.35) * 56]]); strip(Lc, u => 13 * (1 - u) + 5, YL); strip(Lc, u => 9 * (1 - u) + 1, '#e4e7eb'); } }
    for (let i = 4; i < DP.length - 6; i += 4) { const a = DP[i], b = DP[i + 3], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, u = i / DP.length, w = dw(u); g.fillStyle = YL; g.strokeStyle = YO; g.lineWidth = 3; g.beginPath(); g.moveTo(a[0] - nx * (w - 4), a[1] - ny * (w - 4)); g.quadraticCurveTo(a[0] - nx * (w + 24), a[1] - ny * (w + 24), b[0] - nx * (w + 40 * (1 - u * 0.6)) + (b[0] - a[0]) * 0.7, b[1] - ny * (w + 40 * (1 - u * 0.6)) + (b[1] - a[1]) * 0.7); g.lineTo(b[0] - nx * (w - 4), b[1] - ny * (w - 4)); g.fill(); g.stroke(); }
    strip(DP, u => dw(u) + 8, YL); strip(DP, dw, '#b4bac2'); for (let i = 0; i < DP.length - 2; i += 1) { const a = DP[i], b = DP[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, w = dw(i / DP.length), an = Math.atan2(b[1] - a[1], b[0] - a[0]); g.strokeStyle = 'rgba(70,76,86,.75)'; g.lineWidth = 2.4; for (let k = -3; k <= 1; k++) { const o = (k + (i % 2) * 0.5) * w / 4; g.beginPath(); g.arc(a[0] + nx * o, a[1] + ny * o, w / 7.5, an - 1.4, an + 1.4); g.stroke(); } g.strokeStyle = '#eef0f3'; g.lineWidth = 6; g.beginPath(); g.moveTo(a[0] + nx * w * 0.5, a[1] + ny * w * 0.5); g.lineTo(a[0] + nx * w * 0.95, a[1] + ny * w * 0.95); g.stroke(); }
    { g.save(); g.translate(1716, 152); g.rotate(-0.25); g.scale(1.25, 1.25); for (const [L, w] of [[[[-20, -20], [30, -90], [100, -120]], 12], [[[10, -20], [70, -66], [140, -72]], 11]]) { strip(path(L), u => w * (1 - u) + 5, YL); strip(path(L), u => w * (1 - u) + 1, '#e4e7eb'); } for (let k = 0; k < 7; k++) strip(path([[-34, -30 + k * 15], [-84, -46 + k * 22], [-120, -30 + k * 26]]), u => 12 * (1 - u) + 1, k % 2 ? OR : YL); g.fillStyle = '#c9ced5'; g.strokeStyle = YL; g.lineWidth = 7; g.beginPath(); g.moveTo(-48, -34); g.quadraticCurveTo(0, -64, 48, -40); g.quadraticCurveTo(92, -34, 122, -6); g.quadraticCurveTo(130, 12, 108, 16); g.lineTo(48, 18); g.lineTo(104, 44); g.quadraticCurveTo(96, 62, 56, 58); g.quadraticCurveTo(-10, 62, -48, 34); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#b3131d'; g.beginPath(); g.moveTo(106, 18); g.lineTo(46, 19); g.lineTo(98, 40); g.fill(); g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(58 + k * 13, 17); g.lineTo(64 + k * 13, 29); g.lineTo(70 + k * 13, 17); g.fill(); } g.fillStyle = YL; g.beginPath(); g.ellipse(34, -16, 15, 10, 0.2, 0, 7); g.fill(); g.fillStyle = '#c4141d'; g.beginPath(); g.arc(37, -15, 6.5, 0, 7); g.fill(); g.strokeStyle = '#3a4049'; g.lineWidth = 5; g.beginPath(); g.moveTo(14, -30); g.quadraticCurveTo(36, -36, 58, -22); g.stroke(); g.fillStyle = '#2a2f36'; g.beginPath(); g.ellipse(108, -6, 5, 3.4, 0.5, 0, 7); g.fill(); g.restore(); }
    for (const [x, y, s, r, a, b, f] of [[1160, 260, 1.15, 0.2, OR, '#7a1712', 1], [1240, 520, 1.1, -0.3, YL, '#8a5a08', -1], [1560, 580, 0.85, 0.5, RD, '#5c0d10', 1], [1900, 380, 1.1, 0.1, RD, '#5c0d10', -1], [1920, 740, 1.2, 0.3, YL, '#8a5a08', 1], [1130, 780, 1.2, 0.1, RD, '#5c0d10', 1], [1700, 880, 1.1, -0.2, OR, '#7a1712', -1]]) flame(x, y, s, r, a, b, f);
    for (let i = 0; i < 17; i++) { const x = 1024 + i * 64, h = 44 + (i * 29 % 40); g.fillStyle = i % 2 ? YL : OR; g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + 8, H - h * 0.6, x + 34, H - h); g.quadraticCurveTo(x + 30, H - h * 0.4, x + 62, H); g.fill(); }
    // 허리춤 일장기 천조각
    g.save(); g.translate(1152, 66); g.rotate(-0.06); g.fillStyle = '#f7f6f2'; g.fillRect(-60, -34, 120, 68); g.fillStyle = '#c8102e'; g.beginPath(); g.ellipse(0, 0, 22, 21, 0, 0, 7); g.fill(); g.restore(); F2(0, 58); F2(1024, 58); function F2(x, y) { g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2; for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(x, y - 30 + k * 34 + 150); g.stroke(); } }
    // 구김
    const bc = cv(1024, 512), b = bc.getContext('2d'); b.fillStyle = '#808080'; b.fillRect(0, 0, 1024, 512); b.lineCap = 'round'; for (let i = 0; i < 300; i++) { const x = R() * 1024, y = R() * 512, l = 26 + R() * 90, a = (R() - 0.5) * 1.1 + (y > 220 ? 1.35 : 0.2), up2 = R() < 0.5; for (const [w, al] of [[15, 0.05], [9, 0.08], [4, 0.13]]) { b.strokeStyle = up2 ? `rgba(255,255,255,${al})` : `rgba(0,0,0,${al})`; b.lineWidth = w; b.beginPath(); b.moveTo(x, y); b.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 9, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); b.stroke(); } }
    const bt = new THREE.CanvasTexture(bc), t = tex(c); t.anisotropy = 8; giM = new THREE.MeshStandardMaterial({ map: t, bumpMap: bt, bumpScale: 0.02, roughness: 0.13, metalness: 0.32, envMapIntensity: 3.2, side: THREE.DoubleSide }); return giM.clone();
  }

  // ---------- 옷 그림 ----------
  const TXC = {};
  function outfitTex(o, small) {
    const key = JSON.stringify([o.top, o.shirt, o.stripes, o.pants, o.accent, o.print, o.tie, o.trim, o.jeans, o.apron, o.robe, o.short, o.patch, o.skin && o.top === 'gi' ? o.skin : 0]);
    if (TXC[key]) return TXC[key];
    const c = cv(AW, AH), g = c.getContext('2d'), top = o.top || 'long', R = rnd(key.length * 7 + 3), F = (cl, x, y, w, h) => { g.fillStyle = cl; g.fillRect(x, y, w, h); };
    const shirt = top === 'gi' ? o.skin || TJS : o.shirt || '#f1f3f5', pants = o.pants || '#2b2f3a', dark = 'rgba(0,0,0,.34)';
    F(shirt, 0, 0, AW, 316); F(shirt, 0, 316, 252, 176); F(pants, 256, 316, 256, 276); F(o.robe || shirt, 0, 596, AW, 140); F('#fff', 256, 740, 256, 28);
    const line = (cl, w, ...p) => { g.strokeStyle = cl; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    const Y = y => lerp(306, 4, (y - 0.8) / 0.65), X = m => 256 + m / 0.97 * 512; // 몸통: 앞 가운데 기준 (m)
    if (o.stripes) { const st = 26; for (let y = 0; y < 316; y += st) F(o.stripes, 0, y + 6, AW, st * 0.5); for (let y = 330; y < 492; y += st) F(o.stripes, 0, y, 252, st * 0.5); }
    // 주름 그림자
    const fold = (x0, y0, w, h, n, vert) => { for (let i = 0; i < n; i++) { const x = x0 + R() * w, y = y0 + R() * h, L = 18 + R() * 46, a = vert ? PI / 2 + (R() - 0.5) * 0.7 : (R() - 0.5) * 0.9; const q = [x, y, x + Math.cos(a) * L * 0.5 + 3, y + Math.sin(a) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L]; line('rgba(0,0,0,.028)', 13, ...q); line('rgba(0,0,0,.032)', 8, ...q); line('rgba(0,0,0,.04)', 4, ...q); line('rgba(255,255,255,.07)', 4, q[0] + 3, q[1] - 4, q[2] + 3, q[3] - 4, q[4] + 3, q[5] - 4); } };
    if (top !== 'gi') { fold(0, 90, 512, 200, 34); fold(0, 330, 250, 150, 22); } fold(262, 340, 240, 240, 30);
    if (top === 'gi') { // 근육 음영 · 손목 테이프 · 초록 안개가 피어오르는 바지
      const soft = (x, y, rx, ry, c1, a, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${c1},${a})`); q.addColorStop(1, `rgba(${c1},0)`); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }, D1 = '120,60,38', L1 = '255,230,204';
      for (const s of [-1, 1]) { soft(256 + s * 44, Y(1.25), 46, 32, L1, 0.24); for (const w of [14, 8]) line(`rgba(${D1},.075)`, w, 256 + s * 8, Y(1.172), 256 + s * 38, Y(1.153), 256 + s * 70, Y(1.176), 256 + s * 88, Y(1.23)); soft(256 + s * 58, Y(1.04), 26, 56, D1, 0.13); soft(256 + s * 20, Y(1.07), 26, 44, L1, 0.14); for (const w of [9, 5]) line(`rgba(${D1},.09)`, w, 256 + s * 8, Y(1.385), 256 + s * 54, Y(1.362)); soft(256 + s * 200, Y(1.27), 34, 44, D1, 0.14, s * 0.3); }
      for (const w of [12, 6]) line(`rgba(${D1},.07)`, w, 256, Y(1.33), 256, Y(1.06)); g.fillStyle = `rgba(${D1},.55)`; g.beginPath(); g.ellipse(256, Y(1.012), 3, 5, 0, 0, 7); g.fill(); for (const x of [2, 510]) for (const w of [14, 6]) line(`rgba(${D1},.16)`, w, x, Y(1.38), x, Y(0.98));
      for (const x of [64, 190]) { soft(x, 376, 26, 34, L1, 0.22); soft(x + 30, 392, 20, 40, D1, 0.2); } 
    }
    if (top === 'suit' || top === 'coat') {
      // 셔츠 V · 넥타이 · 라펠 · 단추
      const vY = top === 'coat' ? Y(0.8) : Y(1.12), vw = top === 'coat' ? 34 : 40, sh = o.inner || '#f6f7f9';
      g.fillStyle = sh; g.beginPath(); g.moveTo(256 - vw, 0); g.lineTo(256 + vw, 0); g.lineTo(256 + (top === 'coat' ? 26 : 2), vY); g.lineTo(256 - (top === 'coat' ? 26 : 2), vY); g.fill();
      if (top === 'suit') { for (let k = 0; k < 4; k++) F('rgba(0,0,0,.2)', 255, 16 + k * 26, 2, 2); }
      if (o.tie) { g.fillStyle = o.tie; g.beginPath(); g.moveTo(247, 8); g.lineTo(265, 8); g.lineTo(261, 24); g.lineTo(269, vY - 14); g.lineTo(256, vY); g.lineTo(243, vY - 14); g.lineTo(251, 24); g.fill(); line('rgba(0,0,0,.3)', 2, 250, 24, 262, 24); for (let k = 0; k < 5; k++) line('rgba(255,255,255,.35)', 2, 246, 44 + k * 18, 266, 36 + k * 18); }
      const lp = o.accent || shirt; for (const s of [-1, 1]) { g.fillStyle = lp; g.beginPath(); g.moveTo(256 + s * vw, 0); g.lineTo(256 + s * (vw + 38), 0); g.lineTo(256 + s * (vw + 30), 62); g.lineTo(256 + s * (vw + 44), 70); g.lineTo(256 + s * 6, vY + 4); g.closePath(); g.fill(); g.strokeStyle = dark; g.lineWidth = 2; g.stroke(); }
      if (top === 'suit') { line(dark, 2.5, 257, vY, 262, 312); for (const y of [vY + 14, vY + 52]) { g.fillStyle = o.trim || '#111'; g.beginPath(); g.arc(250, y, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(248.5, y - 1.5, 1.6, 0, 7); g.fill(); } }
      for (const s of [-1, 1]) { F(dark, 256 + s * 88 - 30, Y(0.93), 60, 3); F('rgba(255,255,255,.08)', 256 + s * 88 - 30, Y(0.93) + 3, 60, 8); }
      F(dark, 256 + 52, Y(1.25), 34, 3); if (top === 'suit') F('#fff', 256 + 56, Y(1.25) - 8, 22, 8);
      line(dark, 2, 0, 20, 0, 312); if (o.trim) { for (const s of [-1, 1]) line(o.trim, 4, 256 + s * vw, 0, 256 + s * 4, vY + 4, 256 + s * 4, 312); F(o.trim, 0, 300, AW, 6); F(o.trim, 0, 474, 252, 8); }
    }
    if (top === 'hoodie') { g.strokeStyle = dark; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X(-0.07), Y(1.02)); g.lineTo(X(0.07), Y(1.02)); g.lineTo(X(0.115), Y(0.93)); g.lineTo(X(0.115), Y(0.86)); g.lineTo(X(-0.115), Y(0.86)); g.lineTo(X(-0.115), Y(0.93)); g.closePath(); g.stroke(); g.fillStyle = 'rgba(0,0,0,.05)'; g.fill(); }
    if (top === 'track') { line('rgba(230,230,235,.9)', 4, 256, 0, 256, 312); line(dark, 1.5, 252, 0, 252, 312); line(dark, 1.5, 260, 0, 260, 312); for (const s of [0, 1]) { F(o.trim || '#fff', s ? 498 : 0, 0, 0, 0); } for (const x of [118, 130, 142]) F(o.trim || '#fff', x, 322, 6, 166); for (const x of [376, 388, 400]) F(o.trim || '#fff', x, 330, 5, 256); }
    if (top === 'hoodie' || top === 'track') for (const [x, y, w, h] of [[0, 292, AW, 18], [0, 470, 252, 18]]) { F('rgba(0,0,0,.12)', x, y, w, h); for (let i = x; i < x + w; i += 5) F('rgba(0,0,0,.14)', i, y, 1.6, h); }
    if (top === 'tee' || top === 'long' || top === 'dress') { for (const y of [300, 304]) F('rgba(0,0,0,.13)', 0, y, AW, 1.4); F('rgba(0,0,0,.13)', 0, top === 'tee' ? 393 : 478, 252, 1.6); }
    if (top === 'robe') { const t = o.trim || '#d8b25a'; g.fillStyle = t; g.beginPath(); g.moveTo(222, 0); g.lineTo(200, 0); g.lineTo(247, 122); g.lineTo(258, 96); g.fill(); g.beginPath(); g.moveTo(290, 0); g.lineTo(314, 0); g.lineTo(222, 230); g.lineTo(200, 230); g.fill(); g.strokeStyle = dark; g.lineWidth = 2; g.beginPath(); g.moveTo(314, 0); g.lineTo(222, 230); g.stroke(); g.fillStyle = o.inner || '#fff'; g.beginPath(); g.moveTo(222, 0); g.lineTo(290, 0); g.lineTo(256, 92); g.fill(); F(o.belt || t, 0, 214, AW, 26); F('rgba(0,0,0,.2)', 0, 238, AW, 3); F(t, 0, 716, AW, 16); F(t, 0, 470, 252, 14); fold(0, 610, 512, 90, 26, true); }
    if (top === 'dress') { fold(0, 610, 512, 90, 22, true); F('rgba(0,0,0,.15)', 0, 722, AW, 2); }
    if (o.apron) { g.fillStyle = o.apron; const a = [X(-0.1), X(0.1)]; g.fillRect(a[0], Y(1.3), a[1] - a[0], 312 - Y(1.3)); g.fillRect(170, 600, 172, 108); F(o.apron, 0, 214, AW, 10); line(o.apron, 9, a[0] + 6, Y(1.3), a[0] + 18, 0); line(o.apron, 9, a[1] - 6, Y(1.3), a[1] - 18, 0); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; g.strokeRect(a[0] + 5, Y(1.3) + 5, a[1] - a[0] - 10, 300 - Y(1.3)); g.strokeRect(210, 628, 92, 46); }
    if (o.splat) { const S = ['#e03131', '#1c7ed6', '#f08c00', '#2f9e44', '#ae3ec9']; for (let i = 0; i < 26; i++) { g.fillStyle = S[i % 5]; g.beginPath(); g.arc(150 + R() * 212, 90 + R() * 210, 2 + R() * 8, 0, 7); g.fill(); } }
    if (o.patch) for (const [x, y, cl] of [[190, 210, '#8a7f70'], [330, 120, '#7c8792'], [340, 420, '#5b5148'], [440, 500, '#6d6458']]) { g.save(); g.translate(x, y); g.rotate(0.2); F(cl, -18, -16, 36, 32); g.setLineDash([4, 4]); g.strokeStyle = '#e8e2d6'; g.lineWidth = 2; g.strokeRect(-15, -13, 30, 26); g.setLineDash([]); g.restore(); }
    if (o.print) { g.save(); g.translate(256, Y(1.19)); g.scale(1.14, 1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.printC || '#fff'; let fs = 46; g.font = `900 ${fs}px "Black Han Sans","Do Hyeon","Noto Sans KR",sans-serif`; const w = g.measureText(o.print).width; if (w > 132) { fs *= 132 / w; g.font = `900 ${fs}px "Black Han Sans","Do Hyeon","Noto Sans KR",sans-serif`; } g.fillText(o.print, 0, 0); g.restore(); }
    // 바지: 옆선 · 앞 여밈 · 주머니 · 청바지 빛바램
    if (o.jeans) { for (const x of [384]) { const gr = g.createRadialGradient(x, 440, 8, x, 440, 70); gr.addColorStop(0, 'rgba(210,225,245,.35)'); gr.addColorStop(1, 'rgba(210,225,245,0)'); g.fillStyle = gr; g.fillRect(x - 70, 360, 140, 160); } }
    line(dark, 1.6, 320, 330, 320, 586); line(dark, 1.6, 448, 330, 448, 586); F('rgba(0,0,0,.22)', 256, 583, 256, 3); if (top !== 'gi') { F('#1a1614', 256, 326, 256, 9); F(o.trim || '#c9a44a', 377, 325, 14, 11); }
    // 겨드랑이 · 옆구리 · 가랑이 그늘
    for (const x of [128, 384]) { const gr = g.createLinearGradient(x - 64, 0, x + 64, 0); gr.addColorStop(0, 'rgba(10,8,20,0)'); gr.addColorStop(0.5, 'rgba(10,8,20,.3)'); gr.addColorStop(1, 'rgba(10,8,20,0)'); g.fillStyle = gr; g.fillRect(x - 64, 30, 128, 280); }
    let gr = g.createLinearGradient(0, 330, 0, 420); gr.addColorStop(0, 'rgba(10,8,20,.24)'); gr.addColorStop(1, 'rgba(10,8,20,0)'); g.fillStyle = gr; g.fillRect(256, 330, 256, 90);
    gr = g.createLinearGradient(0, 0, 0, 40); gr.addColorStop(0, 'rgba(10,8,20,.3)'); gr.addColorStop(1, 'rgba(10,8,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, AW, 40);
    F('#fff', 256, 740, 256, 28);
    let cc = c; if (small) { cc = cv(AW / 2, AH / 2); cc.getContext('2d').drawImage(c, 0, 0, AW / 2, AH / 2); }
    return TXC[key] = tex(cc);
  }

  // ---------- 재질 ----------
  const bodyMat = map => { const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.8 }); m.onBeforeCompile = GFX.detail; m.customProgramCacheKey = () => 'hbody'; return m; };
  const headMat = map => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6, metalness: 0, envMapIntensity: 0.55, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.2 });
  const HM = {};
const HSH = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aT;\nvarying vec3 vHT;').replace('#include <project_vertex>', '#include <project_vertex>\n vec3 hT = aT;\n#ifdef USE_INSTANCING\n hT = mat3(instanceMatrix) * hT;\n#endif\n vHT = (modelViewMatrix * vec4(hT, 0.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHT;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 geometryNormal = normal;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
      if (dot(vHT, vHT) > 1e-7) {
        float hn = texture2D(map, vUv * vec2(1.0, 0.35)).g - 0.62; vec3 hL = directionalLights[0].direction, hV = normalize(vViewPosition), hH = normalize(hL + hV), hN = normal;
        vec3 t1 = normalize(normalize(vHT) + hN * (hn * 0.75 - 0.05)), t2 = normalize(normalize(vHT) + hN * (hn * 1.1 + 0.22));
        float d1 = dot(t1, hH), d2 = dot(t2, hH), nl = dot(hN, hL), s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), 130.0), s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), 34.0);
        float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.0)) / (dot(diffuseColor.rgb, vec3(1.0)) * dot(directionalLights[0].color, vec3(0.3333)) * 0.318 * max(nl, 0.12) + 1e-4), 0.0, 1.0) * smoothstep(-0.05, 0.45, nl);
        reflectedLight.directSpecular *= 0.25; reflectedLight.directSpecular += directionalLights[0].color * lit * (s1 * 0.02 + s2 * 0.05 * (diffuseColor.rgb * 3.0 + vec3(0.03, 0.015, 0.008)));
      }
#endif`);
  };
  const hairMat = c => { if (HM[c]) return HM[c]; const q = {}, lt = col(c).getHSL(q, THREE.SRGBColorSpace).l > 0.6; const m = HM[c] = new THREE.MeshStandardMaterial({ color: c, map: strandTex(lt), vertexColors: true, roughness: 0.62, metalness: 0, envMapIntensity: 1.0, side: THREE.DoubleSide }); m.onBeforeCompile = HSH; m.customProgramCacheKey = () => 'hhair'; return m; };

  // 뼈대
  function skeleton() {
    const L = BONES.map(([n, p, x, y, z]) => { const b = new THREE.Bone(); b.name = n; if (p < 0) b.position.set(x, y, z); else b.position.set(x - BONES[p][2], y - BONES[p][3], z - BONES[p][4]); return b; });
    BONES.forEach(([, p], i) => { if (p >= 0) L[p].add(L[i]); });
    const inv = BONES.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
    return [L, new THREE.Skeleton(L, inv)];
  }
  // ---------- 소품 ----------
  const part = f => { const S = new Skin(); f(S); const g = S.geo(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g; };
  let pm = null;
  const partMat = () => pm || (pm = (() => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide }); m.onBeforeCompile = GFX.detail; m.customProgramCacheKey = () => 'hpart'; return m; })());
  let mm = null;
  const metalMat = () => mm || (mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75, envMapIntensity: 1.3 }));
  const h3 = (x, y, z) => V(...hp(x, y, z)), W0 = [0];
  const ringPts = (y, rx, rz, z, tilt, n = 28, a0 = -PI, a1 = PI) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return V(Math.sin(a) * rx, y - Math.cos(a) * tilt, z + Math.cos(a) * rz); });
  const fill = (n, v) => new Array(n).fill(v), YUP = V(0, 1, 0);
  // 이름 → [붙는 뼈, 모양, (쇠붙이면 'metal')]. 뼈 기준 좌표
  const ACC = {
    mic: () => ['handR', part(S => { S.tube([V(0.032, -0.082, -0.09), V(0.032, -0.082, 0.05), V(0.032, -0.082, 0.1)], [0.0135, 0.016, 0.02], { seg: 14, w: W0, col: col('#1c1d21') }); S.tube([V(0.032, -0.082, 0.098), V(0.032, -0.082, 0.11)], [0.031, 0.031], { seg: 16, w: W0, col: col('#c92a2a') }); S.ball([0.032, -0.082, 0.142], 0.037, 0.037, 0.037, '#aeb3ba', 'metal', 16); })],
    crown: () => ['head', (() => { const g = World3D.crownGeo(6.4 * HK); g.translate(...hp(0, 11.6, -2)); return g; })(), 'gold'],
    ermine: () => ['chest', part(S => { const y = 1.4 - D.chest, R = rnd(4); S.tube(ringPts(y, 0.17, 0.125, -0.012, 0.035, 34), fill(35, 0).map((_, i) => 0.043 + 0.006 * Math.sin(i * 2.7)), { seg: 10, w: W0, mat: 'fabric', col: col('#f4efe4'), up: YUP }); for (let i = 0; i < 22; i++) { const a = R() * PI2, q = 0.6 + R() * 1.5; S.ball([Math.sin(a) * (0.17 + Math.cos(q) * 0.043), y + Math.sin(q) * 0.043 - Math.cos(a) * 0.035, -0.012 + Math.cos(a) * (0.125 + Math.cos(q) * 0.043)], 0.006, 0.01, 0.006, '#1d1a18', 'none', 6); } S.ball([0, y - 0.05, 0.158], 0.026, 0.026, 0.014, '#e8b93a', 'metal', 12); S.ball([0, y - 0.05, 0.168], 0.013, 0.013, 0.01, '#c4183a', 'none', 10); })],
    horns: () => ['head', part(S => { for (const s of [-1, 1]) { const P = [], R = []; for (let i = 0; i <= 9; i++) { const u = i / 9; P.push(h3(s * (4.6 + u * 5.5 + Math.sin(u * 2.4) * 2), 9.6 + Math.sin(u * 1.9) * 8.5, -1.5 - u * 6)); R.push((2.1 * Math.pow(1 - u, 0.75) + 0.15 + 0.12 * Math.sin(i * 3)) * HK); } S.tube(P, R, { seg: 10, w: W0, mat: 'bark', col: col('#d9c9a3') }); } })],
    tail: o => ['hips', part(S => { const P = [], R = [], c = col(o.tailColor || '#2f8f5b'); for (let i = 0; i <= 12; i++) { const u = i / 12; P.push(V(Math.sin(u * 3) * 0.12, 0.02 - Math.sin(u * PI * 0.9) * 0.28 + u * u * 0.18, -0.1 - u * 0.95)); R.push(0.105 * Math.pow(1 - u, 0.8) + 0.006); } S.tube(P, R, { seg: 12, w: W0, mat: 'rock', col: c, up: V(1, 0, 0) }); for (let i = 1; i < 11; i++) { const p = P[i], r = R[i]; S.tube([V(p.x, p.y + r * 0.6, p.z + 0.03), V(p.x, p.y + r + 0.07 * (1 - i / 13), p.z - 0.05)], [0.022 * (1 - i / 16), 0.004], { seg: 6, w: W0, col: col('#e2b04a'), mat: 'bark' }); } })],
    rtail: () => ['hips', part(S => { const P = [], n = 10, L = ['#8b8f96', '#3a3d44']; for (let i = 0; i <= n; i++) { const u = i / n; P.push(V(0, -0.02 + Math.sin(u * 2.4) * 0.12 - u * 0.1, -0.1 - u * 0.5)); } for (let k = 0; k < 5; k++) S.tube([P[k * 2], P[k * 2 + 1], P[k * 2 + 2]], [0.06 + 0.03 * Math.sin(k * 0.75 + 0.3), 0.075 + 0.028 * Math.sin(k * 0.75 + 0.6), 0.06 + 0.03 * Math.sin(k * 0.75 + 1)], { seg: 12, w: W0, mat: 'fabric', col: col(L[k % 2]), up: V(1, 0, 0) }); })],
    rears: () => ['head', part(S => { for (const s of [-1, 1]) { S.tube([h3(s * 6, 9.4, -2.6), h3(s * 7.3, 12.6, -2.8), h3(s * 7.9, 14, -2.9)], [2.7 * HK, 2.1 * HK, 0.8 * HK], { seg: 12, w: W0, mat: 'fabric', col: col('#5a5e66'), flat: 0.45 }); S.tube([h3(s * 6.2, 9.8, -1.6), h3(s * 7.2, 12.4, -1.8), h3(s * 7.6, 13.2, -1.9)], [1.7 * HK, 1.3 * HK, 0.4 * HK], { seg: 10, w: W0, mat: 'fabric', col: col('#d6c9c0'), flat: 0.4 }); } })],
    hat: o => ['head', part(S => { const c = col(o.hatColor || '#c4202c'), P = [], R = []; for (let i = 0; i <= 10; i++) { const u = i / 10; P.push(h3(u * u * 7, 8.2 + Math.sin(u * 2.1) * 9.5, -2.6 - u * u * 7)); R.push((9.4 * Math.pow(1 - u, 0.72) + 0.7) * HK); } S.tube(P, R, { seg: 22, w: W0, mat: 'fabric', col: c, up: V(0, 0, 1) }); S.tube(Array.from({ length: 29 }, (_, i) => { const a = i / 28 * PI2; return h3(Math.sin(a) * 9.3, 7.9 - Math.cos(a) * -0.5, -2.6 + Math.cos(a) * 10.6); }), fill(29, 0).map((_, i) => (1.75 + 0.2 * Math.sin(i * 2.9)) * HK), { seg: 9, w: W0, mat: 'fabric', col: col('#f5f3ee'), up: YUP }); const e = P[10]; S.ball([e.x, e.y, e.z], 2.5 * HK, 2.5 * HK, 2.5 * HK, '#f5f3ee', 'fabric', 14); })],
    nightcap: () => ['head', part(S => { const n = 14, P = [], R = []; for (let i = 0; i <= n; i++) { const u = i / n; P.push(h3(u * u * 13, 8.4 + Math.sin(u * 2.9) * 8 - u * u * 3, -3 - u * 5)); R.push((9.3 * Math.pow(1 - u, 0.6) + 0.8) * HK); } for (let i = 0; i < n; i += 2) S.tube(P.slice(i, i + 3), R.slice(i, i + 3), { seg: 20, w: W0, mat: 'fabric', col: col(i % 4 ? '#e9eef5' : '#4d8fd1'), up: V(0, 0, 1) }); S.tube(Array.from({ length: 29 }, (_, i) => { const a = i / 28 * PI2; return h3(Math.sin(a) * 9.2, 8 + Math.cos(a) * 0.5, -2.7 + Math.cos(a) * 10.4); }), fill(29, 1.4 * HK), { seg: 8, w: W0, mat: 'fabric', col: col('#e9eef5'), up: YUP }); const e = P[n]; S.ball([e.x, e.y, e.z], 2.1 * HK, 2.1 * HK, 2.1 * HK, '#ffd966', 'fabric', 12); })],
    beret: () => ['head', part(S => { const q = [[6.2, 8.8, 9.4], [7.6, 10.2, 10.9], [9.4, 12.2, 12.4], [11, 11.2, 11.4], [12.2, 7.6, 7.8], [12.8, 3, 3.1]]; S.loft(q.reverse().map(([y, a, b]) => ({ c: hp((y - 7) * 0.35, y, -2.6), rx: a * HK, rz: b * HK, w: W0, v: 0 })), { seg: 28, mat: 'fabric', col: col('#8c2436'), cap0: 0.004 }); S.tube([h3(2, 12.8, -2.6), h3(2.4, 14.4, -2.8)], [0.5 * HK, 0.35 * HK], { seg: 6, w: W0, col: col('#6f1a29') }); })],
    leaves: () => ['head', (() => { const out = newOut(), R = rnd(12), C = ['#3f8f2f', '#5cae3a', '#2f7a34', '#86c33f']; for (let l = 0; l < 3; l++) for (let i = 0; i < 18; i++) { const a = (i + l * 0.33 + R() * 0.3) / 18 * PI2, L = 7 + R() * 4 - l, up = 0.35 + l * 0.42 + R() * 0.25, P = [], N = [], x = Math.sin(a) * 8.6, z = -2.5 + Math.cos(a) * 9.8; for (let k = 0; k <= 5; k++) { const u = k / 5, d = u * L; P.push(V(x + Math.sin(a) * d * Math.cos(up), 8 + l * 0.8 + d * Math.sin(up) - u * u * 1.6, z + Math.cos(a) * d * Math.cos(up))); N.push(V(-Math.sin(a) * Math.sin(up), Math.cos(up) + 0.2, -Math.cos(a) * Math.sin(up)).normalize()); } ribbon(out, P, N, u => 1.9 * Math.sin(Math.min(1, u * 0.92 + 0.08) * PI) + 0.08, -0.5, { w0: 1.9, col: col(C[(R() * 4) | 0]).multiplyScalar(0.8 + R() * 0.5) }); } return strandGeo(out); })(), 'leaf'],
    cape: o => ['chest', part(S => { const n = 14, c = col(o.capeColor || '#a11626'), rr = []; for (let i = 0; i <= n; i++) { const u = i / n; rr.push({ c: [0, 0.355 - u * 1.2, -0.035 - u * 0.12], rx: 0.185 + u * 0.24, rz: 0.12 + u * 0.12, w: W0, v: 0, u }); } S.loft(rr, { seg: 34, a0: 1.35, a1: PI2 - 1.35, mat: 'fabric', col: c, bump: (a, i, r) => r.u * 0.09 * Math.sin(a * 11), colf: (a, i) => i > n - 1 ? col('#e2b84a') : c }); })],
    wings: () => null,
    tie: () => null, apron: () => null, robe: () => null, coat: () => null,
    guitar: () => ['chest', part(S => { const y = 1.12 - D.chest, z = 0.17, an = 0.42, P = (u, v) => [u * Math.cos(an) - v * Math.sin(an), y + u * Math.sin(an) + v * Math.cos(an)], ring = (w, k) => ({ w, k });
      const body = []; for (let i = 0; i <= 14; i++) { const u = i / 14, w = 0.115 * Math.sqrt(Math.max(0.001, 1 - Math.pow(u * 2 - 1, 6))) * (1 - 0.32 * Math.exp(-Math.pow((u - 0.58) / 0.13, 2))) * (u > 0.6 ? 0.84 : 1); body.push([u, w]); }
      for (const dz of [0]) { const n0 = S.n; S.loft(body.map(([u, w]) => ({ c: [0, u * 0.34, 0], rx: w, rz: 0.038, w: W0, v: 0 })).reverse(), { seg: 28, pow: 5, mat: 'wood', col: col('#c98a43'), cap0: 0.001, cap1: -0.001 }); S.tube([V(0, 0.33, 0.03), V(0, 0.72, 0.03)], [0.02, 0.016], { seg: 8, w: W0, mat: 'wood', col: col('#4a2f1c'), flat: 0.6 }); S.box([0, 0.77, 0.028], 0.062, 0.11, 0.022, '#3b2516', 'wood'); S.ball([0, 0.2, 0.0372], 0.036, 0.036, 0.004, '#1a100a', 'none', 18); S.box([0, 0.09, 0.044], 0.1, 0.014, 0.012, '#3b2516'); for (let k = 0; k < 6; k++) S.tube([V(-0.0125 + k * 0.005, 0.09, 0.051), V(-0.01 + k * 0.004, 0.74, 0.046)], [0.0011, 0.0011], { seg: 4, w: W0, col: col('#e8e4d8') }); for (let k = 0; k < 6; k++) S.ball([(k % 2 ? 1 : -1) * 0.04, 0.735 + (k >> 1) * 0.032, 0.028], 0.009, 0.009, 0.009, '#d8d8dc', 'metal', 6);
        for (let i = n0; i < S.n; i++) { const x = S.P[i * 3], yy = S.P[i * 3 + 1] - 0.2; const r = -PI / 2 + an; S.P[i * 3] = -0.03 + (x * Math.cos(r) - yy * Math.sin(r)); S.P[i * 3 + 1] = y + (x * Math.sin(r) + yy * Math.cos(r)); S.P[i * 3 + 2] += z; } void dz; }
      S.tube(ringPts(1.27 - D.chest, 0.2, 0.155, 0, -0.11, 24), fill(25, 0.012), { seg: 5, w: W0, mat: 'fabric', col: col('#4b2f22'), up: YUP, flat: 0.4 }); void P; void ring; })],
    gun: () => ['handR', part(S => { S.box([0.032, -0.19, 0.045], 0.03, 0.2, 0.038, '#2c2f36', 'metal'); S.box([0.032, -0.085, 0.0], 0.028, 0.05, 0.1, '#44362c', 'wood'); S.tube([V(0.032, -0.28, 0.045), V(0.032, -0.32, 0.045)], [0.012, 0.012], { seg: 10, w: W0, col: col('#e8590c') }); })],
    bag: () => ['chest', part(S => { const y = 1.2 - D.chest; S.box([0, y, -0.2], 0.27, 0.36, 0.15, '#3a4a6b', 'fabric', 0.5); S.box([0, y - 0.07, -0.285], 0.2, 0.17, 0.045, '#334160', 'fabric', 0.5); S.box([0, y - 0.0, -0.309], 0.16, 0.008, 0.006, '#c9ccd2', 'metal'); for (const s of [-1, 1]) S.tube([V(s * 0.09, y + 0.15, -0.14), V(s * 0.115, y + 0.24, -0.05), V(s * 0.115, y + 0.2, 0.1), V(s * 0.12, y + 0.02, 0.135), V(s * 0.15, y - 0.1, 0.02), V(s * 0.1, y - 0.13, -0.13)], fill(6, 0.02), { seg: 6, w: W0, mat: 'fabric', col: col('#2c3954'), flat: 0.35 }); })],
    sack: () => ['chest', part(S => { const y = 1.16 - D.chest; S.loft([[0.24, 0.03], [0.2, 0.05], [0.16, 0.035], [0.12, 0.1], [0.04, 0.17], [-0.06, 0.19], [-0.14, 0.15], [-0.18, 0.07]].map(([a, r]) => ({ c: [0.05, y + a, -0.26], rx: r, rz: r * 0.92, w: W0, v: 0 })), { seg: 18, mat: 'fabric', col: col('#a98a58'), cap0: 0.01, cap1: -0.01, bump: a => 0.05 * Math.sin(a * 7) }); S.tube(ringPts(y + 0.16, 0.037, 0.037, 0, 0, 14).map(p => V(p.x + 0.05, p.y, p.z - 0.26)), fill(15, 0.008), { seg: 5, w: W0, col: col('#6b4a2a'), up: YUP }); })],
    money: () => ['handL', part(S => { for (let i = 0; i < 6; i++) S.box([-0.035, -0.1 - i * 0.004, 0.02], 0.004 + i * 0.001, 0.075, 0.16, i % 2 ? '#7cb98a' : '#d9b36a', 'none', 0.02, (i - 2.5) * 0.09); })],
    board: () => ['handL', part(S => { S.box([-0.05, -0.05, 0.05], 0.012, 0.3, 0.22, '#8a5a34', 'wood', 0.1); S.box([-0.058, -0.06, 0.05], 0.004, 0.26, 0.19, '#f6f4ee', 'none', 0.1); S.box([-0.062, 0.085, 0.05], 0.014, 0.026, 0.08, '#b8bcc2', 'metal'); for (let k = 0; k < 6; k++) S.box([-0.0608, 0.045 - k * 0.032, 0.05 - (k % 3) * 0.012], 0.002, 0.007, 0.13 - (k % 3) * 0.024, '#4a4d55'); })],
    palette: () => ['handL', part(S => { S.loft([0.004, -0.004].map(y => ({ c: [-0.06, -0.09, 0.06], ax: 'x', rx: 0.13, rz: 0.1, w: W0, v: 0, y })).map((r, i) => ({ c: [-0.06 + i * 0.012, -0.09, 0.06], ax: 'x', rx: 0.105, rz: 0.14, w: W0, v: 0 })), { seg: 26, mat: 'wood', col: col('#d9b27a'), cap0: 0.0005, cap1: 0.0005 }); ['#e03131', '#f59f00', '#ffe066', '#37b24d', '#1c7ed6', '#7048e8', '#ffffff'].forEach((c, i) => { const a = i / 7 * PI2 * 0.8 + 0.6; S.ball([-0.066, -0.09 + Math.cos(a) * 0.068, 0.06 + Math.sin(a) * 0.095], 0.009, 0.019, 0.019, c, 'none', 8); }); })],
    brush: () => ['handR', part(S => { S.tube([V(0.03, -0.082, -0.1), V(0.03, -0.082, 0.14)], [0.006, 0.008], { seg: 7, w: W0, mat: 'wood', col: col('#c79a5a') }); S.tube([V(0.03, -0.082, 0.14), V(0.03, -0.082, 0.17)], [0.01, 0.01], { seg: 8, w: W0, col: col('#b9bdc4') }); S.tube([V(0.03, -0.082, 0.17), V(0.03, -0.082, 0.2), V(0.03, -0.084, 0.225)], [0.011, 0.013, 0.002], { seg: 8, w: W0, col: col('#c92a2a') }); })],
    phones: () => ['chest', part(S => { const y = 1.405 - D.chest; S.tube(ringPts(y, 0.112, 0.112, -0.01, 0.035, 20, 0.75, PI2 - 0.75), fill(21, 0.0125), { seg: 7, w: W0, col: col('#202127'), up: YUP }); for (const s of [-1, 1]) { const P = V(s * 0.082, y - 0.03, 0.085); S.ball([P.x, P.y, P.z], 0.036, 0.046, 0.026, '#202127', 'none', 14); S.ball([P.x + s * 0.004, P.y, P.z + 0.02], 0.024, 0.032, 0.012, '#c92a2a', 'none', 12); } })],
    pouch: () => ['hips', part(S => { S.box([0.13, -0.05, 0.1], 0.1, 0.11, 0.06, '#7a5230', 'fabric', 0.4); })],
    goatee: () => ['head', goateeGeo(), 'hairy'],
    champ: () => ['hips', beltGeo(), 'gold'],
    medal: () => ['chest', part(S => { S.tube([V(-0.06, 0.34, 0.07), V(0, 0.12, 0.145), V(0.06, 0.34, 0.07)], fill(3, 0.01), { seg: 6, w: W0, col: col('#1c4f9c'), flat: 0.5 }); S.ball([0, 0.1, 0.15], 0.034, 0.034, 0.01, '#e8b93a', 'metal', 16); })],
  };
  const accOf = (k, o) => gc('acc' + k + (o.hatColor || '') + (o.tailColor || '') + (o.capeColor || ''), () => ACC[k](o) || [null]);
  // 용 날개 한쪽: 뼈대 + 물갈퀴 막
  const wingGeo = () => gc('wing', () => part(S => {
    const J = [V(0, 0, 0), V(0.42, 0.34, -0.06), V(0.95, 0.42, -0.1)], tips = [V(1.42, 0.18, -0.06), V(1.12, -0.28, -0.02), V(0.68, -0.5, 0), V(0.2, -0.46, 0)], mem = col('#7d2531'), bone = col('#2c3a34');
    S.tube([J[0], V(0.2, 0.2, -0.04), J[1]], [0.05, 0.042, 0.036], { seg: 9, w: W0, mat: 'rock', col: bone }); S.tube([J[1], J[2]], [0.036, 0.028], { seg: 9, w: W0, mat: 'rock', col: bone });
    tips.forEach((t, i) => { const a = i < 2 ? J[2] : J[1]; S.tube([a, a.clone().lerp(t, 0.5).add(V(0.03, 0.04, -0.02)), t], [0.022, 0.015, 0.005], { seg: 7, w: W0, mat: 'rock', col: bone }); });
    const fan = [[J[2], tips[0], tips[1]], [J[2], tips[1], tips[2], J[1]], [J[1], tips[2], tips[3]], [J[1], tips[3], J[0]]];
    for (const f of fan) { const a = f[0], c2 = f.length > 3 ? f[3] : a, n = 8, m = 6, id = []; for (let i = 0; i <= n; i++) { const u = i / n, p0 = a.clone().lerp(c2, u), p1 = f[1].clone().lerp(f[2], u); p1.lerp(p0, 0.2 * Math.sin(u * PI)); const row = []; for (let j = 0; j <= m; j++) { const v = j / m, p = p0.clone().lerp(p1, v); p.z += 0.07 * Math.sin(u * PI) * v; const k = 0.6 + 0.5 * Math.sin(u * PI) * v; row.push(S.vert(p.x, p.y, p.z, WUV[0], WUV[1], mem.clone().multiplyScalar(k), [u, v, GFX.MATS.fabric.id], W0)); } id.push(row); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) S.I.push(id[i][j], id[i + 1][j], id[i][j + 1], id[i][j + 1], id[i + 1][j], id[i + 1][j + 1]); }
  }));
  const cloudGeo = () => gc('cloud', () => part(S => { const R = rnd(8); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 0.1 + 0.52 * Math.sqrt(i / 46), s = (0.2 - 0.09 * i / 46) * (0.8 + R() * 0.5); S.ball([Math.cos(a) * r, 0.5 + R() * 0.12 - r * 0.15, Math.sin(a) * r], s * 1.1, s * 0.85, s * 1.1, ['#e6f2c4', '#d2e8a4', '#f3f8df'][i % 3], 'plaster', 16); } }));
  // 한탕이 안경 (동그란 뿔테)
  const specGeo = () => gc('spec', () => part(S => { const c = col('#17161a'), Z = (x, y) => DOLL.C[2] + DOLL.rz * Math.sqrt(Math.max(0, 1 - (x / DOLL.rx) ** 2 - ((y - DOLL.C[1]) / DOLL.rt) ** 2)) + 0.75; for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 26; i++) { const a = i / 26 * PI2, x = s * 4.0 + Math.cos(a) * 3.5, y = 2.9 + Math.sin(a) * 3.5; P.push(h3(x, y, Z(x, y))); } S.tube(P, fill(27, 0.3 * HK), { seg: 7, w: W0, col: c }); S.tube([h3(s * 7.4, 3.4, Z(7.4, 3.4)), h3(s * 10.4, 3.6, 4), h3(s * 12.2, 3.8, -1)], fill(3, 0.28 * HK), { seg: 6, w: W0, col: c }); } S.tube([h3(-0.6, 3.6, Z(0, 3.6)), h3(0, 4, Z(0, 4) + 0.2), h3(0.6, 3.6, Z(0, 3.6))], fill(3, 0.28 * HK), { seg: 6, w: W0, col: c }); }));
  // 흰 수염: 턱선에서 내려오는 가닥
  function beardGeo() {
    return gc('beard', () => {
      const out = newOut(), R = rnd(31);
      for (let l = 0; l < 3; l++) for (let i = 0; i < 20; i++) {
        const f = (i + 0.5 * (l % 2)) / 19 * 2 - 1, a = f * 1.25, x = Math.sin(a) * (7.4 - l * 0.9), z = Math.cos(a) * 6.2 - 0.4 + (l === 2 ? 1 : 0), y0 = -3.2 - (1 - Math.abs(f)) * (3.4 - l * 0.6), L = (6 + (1 - Math.abs(f)) * 9) * (0.85 + R() * 0.3) * (1 - l * 0.18), pts = [], nr = [], n = V(Math.sin(a), 0.1, Math.cos(a)).normalize();
        for (let k = 0; k <= 6; k++) { const u = k / 6; pts.push(V(x * (1 - u * 0.45) + Math.sin(u * 5 + i) * 0.3, y0 - u * L, z + 1.2 + Math.sin(u * PI) * 1.1 - u * 0.6 + l * 0.25)); nr.push(n); }
        ribbon(out, pts, nr, u => 1.5 * Math.min(1, 0.6 + u * 2) * Math.pow(1 - u, 0.6) + 0.05, 0.7, { w0: 1.5, u: R() * 0.76 });
      }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const pts = [], nr = []; for (let k = 0; k <= 5; k++) { const u = k / 5; pts.push(V(s * (0.4 + u * 5.2), -3.0 - i * 0.35 - u * u * 3.4, 7.7 - u * 2.4 + i * 0.12)); nr.push(V(s * u * 0.5, 0.2, 1).normalize()); } ribbon(out, pts, nr, u => 0.9 * Math.pow(1 - u, 0.6) + 0.05, 0.6, { w0: 0.9, u: R() * 0.76 }); }
      return strandGeo(out);
    });
  }
  // 타지리리님 짧은 턱수염 가닥 (얼굴 겉면을 따라 심음)
  const goateeGeo = () => gc('goatee', () => { const out = newOut(), R = rnd(9);
    for (let l = 0; l < 5; l++) for (let i = 0; i < 24; i++) { const a = (i + 0.5 * (l % 2)) / 23.5 * 2 - 1, y0 = -7.3 - l * 0.38 - a * a * 0.4 - R() * 0.35, x0 = a * (2.7 - l * 0.05) + (R() - 0.5) * 0.12, L = (0.3 + (1 - a * a) * 0.28) * (0.6 + R() * 0.7), P = [], N = []; for (let k = 0; k <= 4; k++) { const u = k / 4, x = x0 * (1 - u * 0.1) + (R() - 0.5) * 0.06, y = y0 - u * L; P.push(V(x, y, tjZ(x, Math.max(y, -9.3)) + 0.02 + u * 0.12 - Math.max(0, -9.3 - y) * 0.45)); N.push(V(a * 0.5, -0.25, 1).normalize()); } ribbon(out, P, N, u => 0.1 * Math.pow(1 - u, 0.5) + 0.015, 0.5, { w0: 0.1, u: R() * 0.76 }); }
    return strandGeo(out); });
  // 챔피언 벨트 (허리에 두름)
  const beltGeo = () => gc('champ', () => part(S => { const k = 1.09, y0 = 0.075; S.loft([[-0.045, 1.02], [-0.04, 1.05], [0.04, 1.05], [0.045, 1.02]].map(([y, q]) => ({ c: [0, y + y0, 0], rx: 0.166 * k * q, rz: 0.121 * k * q, w: W0, v: 0 })), { seg: 40, pow: 2.3, col: col('#1a1a1d'), mat: 'fabric' }); const pl = (x, z, ry, rx2, ry2, c1, c2) => { const n0 = S.n; S.loft([[0, 1], [0.012, 1], [0.017, 0.9], [0.019, 0.6], [0.026, 0.5], [0.026, 0.001]].map(([d, q]) => ({ ax: 'z', c: [0, 0, d], rx: rx2 * q, rz: ry2 * q, w: W0, v: 0, col: col(q > 0.55 ? c1 : c2) })), { seg: 40, bump: (a, i) => i < 3 ? 0.04 * Math.cos(a * 16) : 0 }); for (let i = n0; i < S.n; i++) { const X = S.P[i * 3], Z = S.P[i * 3 + 2]; S.P[i * 3] = x + X * Math.cos(ry) + Z * Math.sin(ry); S.P[i * 3 + 1] += y0; S.P[i * 3 + 2] = z - X * Math.sin(ry) + Z * Math.cos(ry); } }; pl(0, 0.132, 0, 0.098, 0.072, '#f0b929', '#c9281e'); for (const s of [-1, 1]) { pl(s * 0.128, 0.098, s * 0.75, 0.04, 0.042, '#f0b929', '#f7e08a'); pl(s * 0.182, 0.026, s * 1.35, 0.032, 0.036, '#f0b929', '#f7e08a'); } }));
  return { Skin, giGeo, giMat, tjFace, goateeGeo, beltGeo, D, HK, HO, hp, BI, BONES, isMung, mungOf: k => MUNG[k], glassGeo, glassMat, headGeo, faceTex, faceKey, kindOf, skinOf, preload, hairGeo, capGeo, hairMat, hairColor, hairStyle, bodyGeo, outfitTex, bodyMat, headMat, skeleton, beardGeo, accOf, partMat, metalMat, wingGeo, cloudGeo, specGeo, ribbon, newOut, strandGeo, gc, V, sm, lerp, clamp, rnd, SK, DOLL, tex, cv };
})();

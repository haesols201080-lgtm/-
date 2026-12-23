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
  const BOWL = { C: [0, 2.9, -2.1], rx: 10.5, rt: 11.3, rb: 9.6, rz: 10.3 };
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
  const kindOf = key => userFace(key) || !facesOk() ? 'flat' : isDoll(key) ? 'doll' : FACES.k[key] ? 'mesh' : 'flat';
  function headGeo(key) {
    const kind = kindOf(key);
    if (kind === 'doll') return gc('doll', dollGeo);
    return gc(kind === 'flat' ? 'flat' : 'f' + key, () => {
      base();
      const P = [], UV = [], C = [], I = Array.from(TRI || []), n = 468, d = kind === 'mesh' ? b64(FACES.k[key].g, Int8Array) : null;
      if (!X0) { const g = new THREE.SphereGeometry(9 * HK, 24, 16); g.translate(...hp(0, 0, 0)); return g; }
      const put = (x, y, z, u, v, c) => { const q = hp(x, y, z); P.push(q[0], q[1], q[2]); UV.push(u, v); C.push(c, c, c); return P.length / 3 - 1; };
      for (let i = 0; i < n; i++) {
        const x = X0[i * 3] + (d ? d[i * 3] / 20 : 0), y = X0[i * 3 + 1] + (d ? d[i * 3 + 1] / 20 : 0), z = X0[i * 3 + 2] + (d ? d[i * 3 + 2] / 20 : 0);
        const uv = d ? uvOf(x, y, z) : [0.5 + x * 0.037, 0.5 + (y + 0.4) * 0.037]; put(x, y, z, uv[0], uv[1], 1);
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
        for (let k = 0; k < m; k++) { const a = prev[k], b = prev[(k + 1) % m], c = cur[k], e = cur[(k + 1) % m]; I.push(a, c, b, b, c, e); }
        prev = cur;
      }
      const cp = put(S.C[0] + pole.x * 9.6, S.C[1] + pole.y * 9.6, S.C[2] + pole.z * 9.6, 0.5, 0.05, 0.8); for (let k = 0; k < m; k++) I.push(prev[k], cp, prev[(k + 1) % m]);
      for (const i of OVAL) for (let q = 0; q < 3; q++) C[i * 3 + q] = 0.8;
      // 귀: 바깥 테두리가 도톰하고 안쪽이 파인 모양
      for (const sg of [-1, 1]) {
        const R = [[0.2, 0.0, 0.7], [0.55, 0.05, 0.72], [0.8, 0.75, 0.86], [1.0, 0.95, 1], [1.02, 0.55, 0.9], [0.72, 0.1, 0.8]], M = 14, rows = [];
        for (const [rr, out, sh] of R) { const row = []; for (let j = 0; j < M; j++) { const a = j / M * PI2, lobe = Math.sin(a) < 0 ? 0.78 : 1, yy = Math.sin(a) * 2.9 * rr, zz = Math.cos(a) * 1.75 * rr * lobe; row.push(big ? put(sg * (7.2 + out * 1.75 + (zz < 0 ? -zz * 0.62 : 0) + yy * 0.1), -0.1 + yy * 1.28, -2.7 + zz * 1.3 + yy * 0.2, 0.05, 0.05, sh) : put(sg * (7.55 + out * 1.0 + (zz < 0 ? -zz * 0.35 : 0)), 0.9 + yy, -3.3 + zz - yy * -0.18, 0.05, 0.05, sh)); } rows.push(row); }
        for (let r = 0; r < R.length - 1; r++) for (let j = 0; j < M; j++) { const a = rows[r][j], b = rows[r][(j + 1) % M], c = rows[r + 1][j], e = rows[r + 1][(j + 1) % M]; if (sg > 0) I.push(a, c, b, b, c, e); else I.push(a, b, c, b, e, c); }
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
  let blank = null;
  function faceTex(key) {
    if (MUNG[key] && kindOf(key) === 'mesh') key = MUNG[key];
    const kind = kindOf(key), id = kind + key;
    if (TEXC[id]) return TEXC[id];
    if (kind === 'doll') { const gr = key === 'hantangdoll', k = 'doll' + gr; return TEXC[id] = TEXC[k] || (TEXC[k] = dollFace(gr)); }
    if (kind === 'flat') return TEXC[id] = World3D.faceTex(key, 256, true);
    const t = new THREE.Texture(); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    const im = new Image(); im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; }; im.src = 'tex/face/' + key.replace(':', '') + '.webp';
    if (!blank) { blank = cv(4, 4); }
    const c = cv(4, 4), g = c.getContext('2d'); g.fillStyle = FACES.k[key].s; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true;
    return TEXC[id] = t;
  }
  const skinOf = key => kindOf(key) === 'mesh' ? FACES.k[key].s : kindOf(key) === 'doll' ? (key === 'hantangdoll' ? '#d9d6d4' : '#f7d9cb') : '#e8bea0';
  // 게임이 시작할 때 자주 나오는 얼굴부터 받아 둠
  function preload(keys, prog) {
    let n = 0; if (!facesOk()) return Promise.resolve();
    return Promise.all(keys.filter(k => kindOf(k) === 'mesh').map((k, i, L) => new Promise(ok => {
      const im = new Image(), t = faceTex(k); im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; ok(); if (prog) prog(++n / L.length); }; im.onerror = () => ok(); im.src = 'tex/face/' + (MUNG[k] || k).replace(':', '') + '.webp';
    })));
  }

  // ---------- 머리카락: 정수리에서 흘러내리는 머리 다발 ----------
  // 가닥 하나: 점들을 따라가는 볼록한 띠 (가운데가 솟고 끝이 뾰족)
  function ribbon(out, pts, nrm, wid, thick, o = {}) {
    const n = pts.length, A = o.arch || [[-1, 0], [-0.6, 0.72], [0, 1], [0.6, 0.72], [1, 0]], m = A.length, b0 = out.P.length / 3, T = V(0, 0, 0), S = V(0, 0, 0), q = V(0, 0, 0), u0 = o.u || 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); S.crossVectors(T, nrm[i]).normalize();
      const w = wid(i / (n - 1)), h = thick * Math.min(1, w / (o.w0 || 1) + 0.1), c = o.shade ? o.shade(i / (n - 1)) : 1;
      for (let j = 0; j < m; j++) {
        q.copy(pts[i]).addScaledVector(S, A[j][0] * w).addScaledVector(nrm[i], A[j][1] * h); const r = o.raw ? [q.x, q.y, q.z] : hp(q.x, q.y, q.z);
        out.P.push(r[0], r[1], r[2]); out.UV.push(u0 + (A[j][0] + 1) * 0.12, i / (n - 1)); const e = c * (0.8 + 0.4 * A[j][1]); if (o.col) out.C.push(o.col.r * e, o.col.g * e, o.col.b * e); else out.C.push(e, e, e);
        const k = 0.45; q.copy(nrm[i]).addScaledVector(S, A[j][0] * k).normalize(); out.N.push(q.x, q.y, q.z);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) { const a = b0 + i * m + j, b = a + m; out.I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const strandGeo = out => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.C, 3)); g.setIndex(out.I); return g; };
  const newOut = () => ({ P: [], N: [], UV: [], C: [], I: [] });
  const curve = (x, L) => { for (let i = 0; i < L.length - 1; i++) if (x <= L[i + 1][0]) return lerp(L[i][1], L[i + 1][1], sm(L[i][0], L[i + 1][0], x)); return L[L.length - 1][1]; };
  const tip = phi => phi > 46 ? 0 : 1.7 * Math.pow(Math.abs(Math.sin(phi / 15.4 * PI)), 0.8) * sm(46, 36, phi);
  const STY = {
    mungroof: { S: BOWL, mirror: true, zig: tip, w: [0, 0.98, -0.1], line: [[0, 6.3], [30, 6.2], [46, 5.6], [70, 4.6], [90, 4.9], [130, 4.4], [180, 4.6]], jit: 0.25, bias: 0, lift: 0.15, len: 0.62, wide: 1.25 },
    mung: { S: BOWL, mirror: true, zig: tip, w: [0, 0.98, -0.2], line: [[0, 6.5], [30, 6.2], [46, 5.2], [58, 2.6], [70, -0.4], [79, 0.2], [90, 1.9], [106, 0.6], [124, -4.4], [180, -5.6]], jit: 0.35, bias: 0, lift: 0.15, len: 0.62, wide: 1.25 },
    bangs: { S: SK, w: [0.12, 0.93, -0.35], line: [[0, 5.5], [34, 5.3], [56, 2.6], [74, -0.4], [92, 0.8], [104, 2.6], [122, 2.2], [142, -4.6], [180, -5.8]], jit: 0.8, bias: 0.16, lift: 0.7, len: 0.55 },
    short: { S: SK, w: [0.1, 0.94, -0.33], line: [[0, 8.3], [36, 7.9], [58, 5.4], [74, 2.6], [92, 2.4], [104, 3.8], [122, 3.2], [142, -2.6], [180, -3.8]], jit: 0.5, bias: 0.3, lift: 0.45, len: 0.42 },
    long: { S: SK, w: [0.02, 0.97, 0.22], line: [[0, 7.6], [22, 6.4], [36, -9], [52, -15], [100, -16.5], [180, -18]], jit: 1.4, bias: 0, part: 1.5, lift: 0.5, len: 0.8, long: true },
    spiky: { S: SK, w: [0.05, 0.9, -0.4], line: [[0, 7.2], [40, 6.6], [60, 3.5], [92, 2.0], [122, 1.8], [142, -4], [180, -5]], jit: 1.2, bias: 0.1, lift: 3.2, len: 0.5 },
    bowl: { S: DOLL, w: [0.1, 0.96, -0.25], line: [[0, 8.4], [30, 7.6], [52, 4.2], [70, -1.5], [100, -3.5], [180, -5.5]], jit: 0.9, bias: 0.12, lift: 0.5, len: 0.6, wide: 1.5 },
  };
  function hairPath(st, az, rj) {
    const S = st.S, w0 = V(...st.w).normalize(), ax = V(0, 0, 1).addScaledVector(w0, -w0.z).normalize(), ay = V(0, 0, 0).crossVectors(w0, ax), t0 = ax.multiplyScalar(Math.cos(az)).addScaledVector(ay, Math.sin(az));
    const d = w0.clone().multiplyScalar(Math.cos(0.1)).addScaledVector(t0, Math.sin(0.1)), P = [], N = [], t = V(0, 0, 0), cr = V(0, 0, 0), step = 0.75; let fall = null;
    for (let i = 0; i < 70; i++) {
      if (!fall) {
        const R = E(S, d.x, d.y, d.z), q = V(S.C[0] + d.x * R, S.C[1] + d.y * R, S.C[2] + d.z * R); P.push(q); N.push(V(d.x / S.rx ** 2, d.y / S.rt ** 2, d.z / S.rz ** 2).normalize());
        const phi = Math.abs(Math.atan2(d.x, d.z)) * 57.3; if (q.y < curve(phi, st.line) + rj + (st.zig ? st.zig(phi) : 0)) break;
        if (st.long && q.y < S.C[1] - 0.5) { fall = { x: q.x, z: q.z, y: q.y }; continue; }
        t.copy(w0).addScaledVector(d, -d.dot(w0)).negate().normalize(); cr.crossVectors(d, t);
        t.addScaledVector(cr, st.bias); if (st.part) t.x += Math.sign(d.x || 1) * st.part * sm(0.9, 0, Math.abs(d.x)) * sm(-0.2, 0.6, d.z);
        if (d.y < 0) t.y -= 0.6; t.addScaledVector(d, -t.dot(d)).normalize(); d.addScaledVector(t, step / R).normalize();
      } else {
        const phi = Math.abs(Math.atan2(fall.x, fall.z + 2.5)) * 57.3; if (fall.y < curve(phi, st.line) + rj) break;
        fall.y -= step; const k = sm(2, -14, fall.y); // 어깨 위로 살짝 벌어짐
        P.push(V(fall.x * (1 + 0.1 * k) + Math.sin(fall.y * 0.55 + az * 3) * 0.3, fall.y, fall.z * (1 + 0.12 * k) - (fall.z < 0 ? k * 1.2 : 0) + Math.cos(fall.y * 0.5 + az * 5) * 0.25)); N.push(V(fall.x, 0, fall.z + 2.5).normalize());
      }
    }
    return [P, N];
  }
  const at = (L, f) => { const x = clamp(f, 0, 1) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(x)); return L[i].clone().lerp(L[i + 1], x - i); };
  function hairGeo(style, lite) {
    return gc('h' + style + (lite ? 'l' : ''), () => {
      const st = STY[style], R = rnd(style.length * 97 + 5), out = newOut(), wide = st.wide || 1, LAY = st.mirror ? (lite ? [13, 10, 7] : [30, 26, 22, 16, 10]) : lite ? [18, 13, 9] : [38, 32, 26, 18], K = lite ? 5 : 8, arch = lite ? [[-1, 0], [0, 1], [1, 0]] : null;
      LAY.forEach((n, j) => {
        for (let i = 0; i < n; i++) {
          const az = st.mirror ? (i + 0.5 + (R() - 0.5) * 0.5) / n * PI : (i + (j % 2) * 0.5 + (R() - 0.5) * 0.5) / n * PI2, [P, N] = hairPath(st, az, (R() - 0.5) * 2 * st.jit); if (P.length < 4) continue;
          const f1 = 1 - j * (lite ? 0.3 : st.mirror ? 0.17 : 0.23) + (R() - 0.5) * 0.05, f0 = Math.max(0, f1 - st.len - (st.long ? 0.15 : 0)), pts = [], nr = [], base0 = 0.45 + j * 0.34, sh = 0.88 + R() * 0.24, curl = (R() - 0.5) * 1.1;
          for (let k = 0; k <= K; k++) { const u = k / K, q = at(P, lerp(f0, f1, u)), m = at(N, lerp(f0, f1, u)).normalize(); const lift = base0 + st.lift * Math.pow(u, 2.2) * (0.6 + R() * 0.05) + 0.5 * Math.sin(u * PI); q.addScaledVector(m, lift); if (style === 'spiky') q.y += u * u * 2.4; q.x += curl * u * u * Math.abs(m.z); pts.push(q); nr.push(m); }
          const W = (lite ? 2.5 : 1.45) * wide * (0.85 + R() * 0.3) * (st.long ? 1.15 : 1);
          ribbon(out, pts, nr, u => W * Math.min(1, 0.5 + u * 2.2) * Math.pow(1 - u, 0.55) + 0.05, 0.62 * wide, { w0: W, u: R() * 0.76, arch, shade: u => sh * (0.7 + 0.55 * Math.sin(Math.min(1, u * 1.25) * PI * 0.62)) });
        }
      });
      if (st.mirror) { // 오른쪽 반을 그대로 왼쪽에 비춤
        const n = out.P.length / 3, m = out.I.length; for (let i = 0; i < n; i++) { out.P.push(-out.P[i * 3], out.P[i * 3 + 1], out.P[i * 3 + 2]); out.N.push(-out.N[i * 3], out.N[i * 3 + 1], out.N[i * 3 + 2]); out.UV.push(out.UV[i * 2], out.UV[i * 2 + 1]); out.C.push(out.C[i * 3], out.C[i * 3 + 1], out.C[i * 3 + 2]); }
        for (let i = 0; i < m; i += 3) out.I.push(out.I[i] + n, out.I[i + 2] + n, out.I[i + 1] + n);
      }
      return strandGeo(out);
    });
  }
  // 두피를 덮는 안쪽 머리 (다발 사이로 살이 안 보이게)
  function capGeo(style, lite) {
    return gc('c' + style + (lite ? 'l' : ''), () => {
      const st = STY[style], P = [], N = [], UV = [], C = [], I = [], W = lite ? 26 : st.mirror ? 72 : 40, H0 = lite ? 6 : 12, HX = lite ? 1 : 3, H = st.mirror ? H0 + HX : H0;
      for (let j = 0; j <= W; j++) { const [p, n] = hairPath(st, j / W * PI2, 0.5); for (let i = 0; i <= H; i++) { const f = Math.min(1, i / H0), q = at(p, f), m = at(n, f).normalize(); q.addScaledVector(m, 0.55 * (1 - sm(0.86, 1, f)) + 0.12); if (i > H0) { const u = (i - H0) / HX, vx = q.x - SK.C[0], vy = q.y - SK.C[1], vz = q.z - SK.C[2], L = Math.hypot(vx, vy, vz), e = E(SK, vx / L, vy / L, vz / L) * 0.9 / L; q.set(SK.C[0] + vx * lerp(1, e, u), SK.C[1] + vy * lerp(1, e, u) + u * 0.8, SK.C[2] + vz * lerp(1, e, u)); m.set(0, -1, 0).addScaledVector(n[n.length - 1], 0.4 * (1 - u)).normalize(); } P.push(...hp(q.x, q.y, q.z)); N.push(m.x, m.y, m.z); UV.push(j / W * 6, f); const c = i > H0 ? 0.3 : st.mirror ? 0.62 : 0.5; C.push(c, c, c); } }
      for (let j = 0; j < W; j++) for (let i = 0; i < H; i++) { const a = j * (H + 1) + i, b = a + H + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      return strandGeo({ P, N, UV, C, I });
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
  let strandT = null;
  const strandTex = () => {
    if (strandT) return strandT;
    const c = cv(256, 64), g = c.getContext('2d'), R = rnd(9); g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 420; i++) { const v = R() < 0.5 ? 95 + R() * 60 : 215 + R() * 40; g.fillStyle = `rgba(${v},${v},${v},${0.12 + R() * 0.3})`; g.fillRect(R() * 256, 0, 0.6 + R() * 1.6, 64); }
    strandT = tex(c); strandT.wrapS = strandT.wrapT = THREE.RepeatWrapping; return strandT;
  };
  function hairColor(key) {
    const k = facesOk() && FACES.k[key]; if (kindOf(key) === 'doll' || !k) return '#2b282e'; if (isMung(key)) return '#2a232b';
    const c = col(k.h), h = {}; c.getHSL(h, THREE.SRGBColorSpace); if (key === 'kesuk') return '#5f7db8';
    return '#' + c.setHSL(h.h, Math.min(h.s, 0.28), clamp(h.l * 1.25 + 0.03, 0.15, 0.4), THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace);
  }
  const STYLE = { kesuk: 'long', oldkane: 'short', halla: 'short', contract: 'spiky', dragon: 'spiky', red: 'spiky' };
  const hairStyle = key => isMung(key) ? 'mung' : kindOf(key) === 'doll' ? 'bowl' : STYLE[key] || 'bangs';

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
      const S = new Skin(), sk = col(o.skin || '#e8bea0'), skD = sk.clone().multiplyScalar(0.86), jacket = top === 'suit' || top === 'coat' || top === 'hoodie' || top === 'track', th = (jacket ? 1.07 : 1.0) * bulk, hemY = top === 'suit' ? 0.8 : top === 'dress' || top === 'robe' ? 0.98 : jacket ? 0.84 : 0.85;
      const rT = REG.torso, rA = REG.arm, rL = REG.leg;
      // 몸통
      const prof = [[0.8, 0.176, 0.13], [0.84, 0.172, 0.126], [0.9, 0.17, 0.123], [0.96, 0.163, 0.117], [1.02, 0.159, 0.113], [1.08, 0.163, 0.115], [1.14, 0.171, 0.121], [1.2, 0.18, 0.126], [1.26, 0.187, 0.126], [1.31, 0.19, 0.12], [1.35, 0.186, 0.112], [1.38, 0.17, 0.102], [1.405, 0.143, 0.092], [1.428, 0.108, 0.081], [1.446, 0.083, 0.074]];
      if (o.slim) for (const p of prof) { const k = p[0] > 1.2 ? 0.92 : p[0] > 1 ? 0.88 : 0.94; p[1] *= k; p[2] *= k; }
      const ty = y => vv(lerp(rT[3], rT[2], clamp((y - 0.8) / 0.65, 0, 1))), rows = prof.filter(p => p[0] >= hemY - 0.001);
      S.loft(rows.map(([y, a, b], i) => ({ c: [0, y, y > 1.3 ? -0.008 : 0], rx: a * th * (i === 0 && jacket ? (top === 'hoodie' || top === 'track' ? 0.95 : 1.03) : 1), rz: b * th * (i === 0 && (top === 'hoodie' || top === 'track') ? 0.95 : 1), v: ty(y), w: [BI.hips, BI.chest, sm(0.95, 1.13, y)] })), { seg: 32, uv: [0, 1], pow: 2.35,
        bump: (a, i, r) => { const y = r.c[1], side = Math.pow(Math.abs(Math.sin(a)), 4); return 0.022 * Math.sin(y * 74 + Math.sin(a * 2) * 2.2) * side * sm(1.24, 1.0, y) + 0.014 * Math.sin(a * 5 + y * 30) * sm(1.1, 0.88, y) + (Math.abs(a) > 2.2 ? 0.02 * sm(1.1, 1.3, y) : 0); } });
      // 목
      S.loft([[1.40, 0.066], [1.43, 0.058], [1.46, 0.054], [1.5, 0.055], [1.54, 0.056]].map(([y, r]) => ({ c: [0, y, 0.004 - (y - 1.4) * 0.05], rx: r, rz: r * 1.04, w: [BI.chest, BI.head, sm(1.42, 1.5, y)], v: 0 })), { seg: 14, col: skD, mat: 'skin' });
      // 옷깃
      const ring = (y, rx, rz, z, tilt, a0 = -PI, a1 = PI, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return V(Math.sin(a) * rx, y - Math.cos(a) * tilt, z + Math.cos(a) * rz); });
      const ac = col(o.accent || '#ffffff'), chestW = [BI.chest];
      if (top === 'hoodie') { S.tube(ring(1.436, 0.098, 0.09, -0.006, 0.026), new Array(23).fill(0).map((_, i) => 0.022 + 0.018 * Math.abs(i / 22 - 0.5) * -2 + 0.018), { seg: 8, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) });
        const H = []; for (let i = 0; i <= 8; i++) { const a = lerp(-1, 1, i / 8); H.push(V(a * 0.115, 1.41 - a * a * 0.02, -0.105 + a * a * 0.05)); } S.tube(H, [0.02, 0.045, 0.062, 0.07, 0.073, 0.07, 0.062, 0.045, 0.02], { seg: 10, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) });
        for (const q of [-1, 1]) S.tube([V(q * 0.035, 1.405, 0.092), V(q * 0.04, 1.36, 0.118), V(q * 0.038, 1.27, 0.137)], [0.005, 0.005, 0.0065], { seg: 6, w: chestW, col: WHITE }); }
      else if (top === 'suit' || top === 'coat') { S.tube(ring(1.437, 0.09, 0.082, -0.006, 0.03, 0.55, PI2 - 0.55), new Array(23).fill(0.017), { seg: 6, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) }); S.tube(ring(1.452, 0.07, 0.066, 0, 0.012), new Array(23).fill(0.0095), { seg: 6, w: chestW, col: WHITE, up: V(0, 1, 0) }); }
      else S.tube(ring(1.441, 0.083, 0.077, -0.004, top === 'track' ? 0.004 : 0.014), new Array(23).fill(top === 'track' ? 0.018 : 0.0115), { seg: 7, w: chestW, mat: 'fabric', col: ac, up: V(0, 1, 0) });
      // 팔 · 손
      const shortS = top === 'tee' || top === 'dress', sleeve = top === 'robe' ? 1.5 : jacket ? 1.12 : 1;
      for (const q of [1, -1]) {
        const A = q > 0 ? BI.armL : BI.armR, F = A + 1, H = A + 2, X = q * D.armX, wA = y => [A, F, sm(1.15, 1.03, y)];
        const ay = y => vv(lerp(rA[2], rA[3], clamp((1.43 - y) / 0.6, 0, 1)));
        const sl = shortS ? [[1.402, 0.016], [1.396, 0.034], [1.38, 0.051], [1.35, 0.063], [1.31, 0.066], [1.25, 0.066], [1.19, 0.066], [1.15, 0.067], [1.148, 0.062]]
          : [[1.402, 0.016], [1.396, 0.034], [1.38, 0.051], [1.35, 0.062], [1.31, 0.0645], [1.25, 0.0625], [1.19, 0.06], [1.14, 0.057], [1.11, 0.0565], [1.08, 0.056], [1.05, 0.055], [1.0, 0.053], [0.95, 0.05], [0.91, 0.05], [0.89, 0.048], [0.865, 0.044]];
        const flare = y => top === 'robe' ? lerp(1, sleeve, sm(1.3, 0.87, y)) : 1;
        S.loft(sl.map(([y, r]) => ({ c: [X - q * 0.026 * sm(1.3, 1.4, y), y, 0], rx: r * (jacket ? 1.1 : 1) * flare(y) * Math.sqrt(bulk), rz: r * (jacket ? 1.12 : 1.04) * flare(y) * Math.sqrt(bulk), v: ay(y), w: wA(y) })), { seg: 14, uv: q > 0 ? [rA[0], rA[1]] : [rA[1], rA[0]], cap0: 0.003, cap1: shortS ? 0 : 0.004,
          bump: (a, i, r) => { const y = r.c[1], m = Math.max(sm(1.0, 1.07, y) * sm(1.16, 1.1, y), 0.8 * sm(0.97, 0.9, y) * sm(0.868, 0.885, y)); return 0.075 * m * Math.sin(y * 190 + Math.sin(a) * 1.6); } });
        if (shortS || top === 'dress') S.loft([[1.2, 0.05], [1.14, 0.046], [1.09, 0.043], [1.04, 0.043], [0.97, 0.038], [0.9, 0.031], [0.855, 0.029]].map(([y, r]) => ({ c: [X, y, 0], rx: r, rz: r * 1.08, w: wA(y), v: 0 })), { seg: 12, col: sk, mat: 'skin' });
        // 손: 손바닥 + 손가락 넷 + 엄지 (살짝 오므림)
        const hw = [H], k = 1.2, hy = D.wrist;
        S.loft([[0.015, 0.027, 0.03], [-0.01, 0.024, 0.033], [-0.04, 0.0235, 0.041], [-0.07, 0.022, 0.043], [-0.088, 0.017, 0.039]].map(([y, a, b]) => ({ c: [X, hy + y * k, 0.002], rx: a * k, rz: b * k, w: y > 0 ? [F, H, 0.5] : hw, v: 0 })), { seg: 12, col: sk, mat: 'skin', cap1: -0.006, pow: 2.3 });
        for (let f = 0; f < 4; f++) { const z = (0.031 - f * 0.0205) * k, L = [0.052, 0.06, 0.056, 0.044][f] * k; const y0 = hy - 0.084 * k; if (o.grip && (q > 0 ? /L/ : /R/).test(o.grip)) { S.tube([V(X + q * 0.004, y0 + 0.012, z), V(X - q * 0.004, y0 - 0.016, z), V(X - q * 0.03, y0 - 0.03, z * 0.98), V(X - q * 0.054, y0 - 0.014, z * 0.96), V(X - q * 0.052, y0 + 0.012, z * 0.95)], [0.0118 * k, 0.0125 * k, 0.012 * k, 0.0112 * k, 0.009 * k], { seg: 7, col: sk, mat: 'skin', w: hw }); continue; } S.tube([V(X, y0 + 0.012, z), V(X - q * 0.004, y0 - L * 0.36, z * 1.02), V(X - q * 0.018, y0 - L * 0.74, z), V(X - q * 0.036, y0 - L * 0.96, z * 0.97)], [0.0118 * k, 0.0115 * k, 0.0105 * k, 0.0085 * k], { seg: 7, col: sk, mat: 'skin', w: hw }); }
        S.tube([V(X - q * 0.004, hy - 0.022 * k, 0.03 * k), V(X - q * 0.012, hy - 0.05 * k, 0.052 * k), V(X - q * 0.022, hy - 0.076 * k, 0.057 * k), V(X - q * 0.03, hy - 0.096 * k, 0.052 * k)], [0.0145 * k, 0.0135 * k, 0.0118 * k, 0.0095 * k], { seg: 7, col: sk, mat: 'skin', w: hw });
      }
      // 바지 · 다리 · 신발
      const ly = y => vv(lerp(rL[2], rL[3], clamp((0.98 - y) / 0.93, 0, 1))), short = !!o.short;
      S.loft([[1.0, 0.15, 0.106], [0.95, 0.156, 0.112], [0.9, 0.161, 0.118], [0.86, 0.157, 0.116], [0.82, 0.138, 0.106], [0.795, 0.105, 0.09]].map(([y, a, b]) => ({ c: [0, y, 0], rx: a, rz: b, v: ly(y), w: [BI.hips] })), { seg: 24, uv: [rL[0], rL[1]], pow: 2.3, cap1: -0.012 });
      for (const q of [1, -1]) {
        const T = q > 0 ? BI.thighL : BI.thighR, N = T + 1, Ft = T + 2, X = q * D.legX, wl = y => y > 0.7 ? [BI.hips, T, sm(0.93, 0.8, y)] : [T, N, sm(0.55, 0.42, y)];
        const L = [[0.92, 0.076], [0.88, 0.092], [0.82, 0.097], [0.75, 0.094], [0.66, 0.086], [0.58, 0.079], [0.53, 0.073], [0.49, 0.0715], [0.45, 0.07], [0.4, 0.0685], [0.33, 0.066], [0.26, 0.0635], [0.19, 0.062], [0.15, 0.062], [0.115, 0.063], [0.085, 0.065], [0.066, 0.063]].filter(p => !short || p[0] >= 0.53);
        S.loft(L.map(([y, r]) => ({ c: [X + (0.8 - Math.min(0.8, y)) * -0.012 * q, y, y < 0.5 ? -0.004 : 0], rx: r * (short ? 1.06 : 1), rz: r * 1.06, v: ly(y), w: wl(y) })), { seg: 16, uv: q > 0 ? [rL[0], rL[1]] : [rL[1], rL[0]], cap1: 0.01,
          bump: (a, i, r) => { const y = r.c[1], m = Math.max(sm(0.4, 0.47, y) * sm(0.56, 0.5, y) * 0.8, sm(0.24, 0.12, y)); return 0.05 * m * Math.sin(y * 150 + Math.sin(a + q) * 1.8); } });
        if (short) S.loft([[0.6, 0.06], [0.5, 0.054], [0.44, 0.052], [0.36, 0.055], [0.26, 0.048], [0.16, 0.036], [0.08, 0.035]].map(([y, r]) => ({ c: [X, y, y < 0.4 ? -0.006 : 0], rx: r, rz: r * 1.06, w: wl(y), v: 0, col: y < 0.17 ? WHITE : sk })), { seg: 12, mat: 'skin' });
        const sc = col(o.shoe || '#26272c'), sole = col('#e9e8e4'), toe = sc.clone().lerp(WHITE, 0.25);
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

  // ---------- 옷 그림 ----------
  const TXC = {};
  function outfitTex(o, small) {
    const key = JSON.stringify([o.top, o.shirt, o.stripes, o.pants, o.accent, o.print, o.tie, o.trim, o.jeans, o.apron, o.robe, o.short, o.patch]);
    if (TXC[key]) return TXC[key];
    const c = cv(AW, AH), g = c.getContext('2d'), top = o.top || 'long', R = rnd(key.length * 7 + 3), F = (cl, x, y, w, h) => { g.fillStyle = cl; g.fillRect(x, y, w, h); };
    const shirt = o.shirt || '#f1f3f5', pants = o.pants || '#2b2f3a', dark = 'rgba(0,0,0,.34)';
    F(shirt, 0, 0, AW, 316); F(shirt, 0, 316, 252, 176); F(pants, 256, 316, 256, 276); F(o.robe || shirt, 0, 596, AW, 140); F('#fff', 256, 740, 256, 28);
    const line = (cl, w, ...p) => { g.strokeStyle = cl; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    const Y = y => lerp(306, 4, (y - 0.8) / 0.65), X = m => 256 + m / 0.97 * 512; // 몸통: 앞 가운데 기준 (m)
    if (o.stripes) { const st = 26; for (let y = 0; y < 316; y += st) F(o.stripes, 0, y + 6, AW, st * 0.5); for (let y = 330; y < 492; y += st) F(o.stripes, 0, y, 252, st * 0.5); }
    // 주름 그림자
    const fold = (x0, y0, w, h, n, vert) => { for (let i = 0; i < n; i++) { const x = x0 + R() * w, y = y0 + R() * h, L = 18 + R() * 46, a = vert ? PI / 2 + (R() - 0.5) * 0.7 : (R() - 0.5) * 0.9; const q = [x, y, x + Math.cos(a) * L * 0.5 + 3, y + Math.sin(a) * L * 0.5, x + Math.cos(a) * L, y + Math.sin(a) * L]; line('rgba(0,0,0,.028)', 13, ...q); line('rgba(0,0,0,.032)', 8, ...q); line('rgba(0,0,0,.04)', 4, ...q); line('rgba(255,255,255,.07)', 4, q[0] + 3, q[1] - 4, q[2] + 3, q[3] - 4, q[4] + 3, q[5] - 4); } };
    fold(0, 90, 512, 200, 34); fold(0, 330, 250, 150, 22); fold(262, 340, 240, 240, 30);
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
    line(dark, 1.6, 320, 330, 320, 586); line(dark, 1.6, 448, 330, 448, 586); F('rgba(0,0,0,.22)', 256, 583, 256, 3); F('#1a1614', 256, 326, 256, 9); F(o.trim || '#c9a44a', 377, 325, 14, 11);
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
  const hairMat = c => HM[c] || (HM[c] = new THREE.MeshStandardMaterial({ color: c, map: strandTex(), vertexColors: true, roughness: 0.5, metalness: 0, envMapIntensity: 0.45, side: THREE.DoubleSide }));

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
  return { D, HK, HO, hp, BI, BONES, isMung, mungOf: k => MUNG[k], glassGeo, glassMat, headGeo, faceTex, faceKey, kindOf, skinOf, preload, hairGeo, capGeo, hairMat, hairColor, hairStyle, bodyGeo, outfitTex, bodyMat, headMat, skeleton, beardGeo, accOf, partMat, metalMat, wingGeo, cloudGeo, specGeo, ribbon, newOut, strandGeo, gc, V, sm, lerp, clamp, rnd, SK, DOLL, tex, cv };
})();

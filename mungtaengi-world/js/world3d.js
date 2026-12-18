'use strict';
// =====================================================================
//  뭉탱이 월드 3D 지도
//  섬 지형 · 바다 · 하늘 · 낮밤 · 소품 · 짤 간판 · 충돌 · 미니맵
//  단위: 미터. x = 동쪽, z = 남쪽, y = 위
// =====================================================================
// 색은 선형 공간에서 계산하고 화면엔 sRGB 로 내보냄 (조명이 자연스럽게 섞임)
THREE.ColorManagement.legacyMode = false;
const World3D = (() => {
  const PI2 = Math.PI * 2;
  const HALF = 200, STEP = 2, GN = HALF * 2 / STEP + 1;
  const WALK_MIN = 0.32;
  const AO0 = 0.5; // 바닥 쪽 어둡기 (선형 값이라 화면에선 약 0.73)
  const REGIONS = [
    { id: 'town', name: '뭉탱이 마을', sub: '케황이 다스리는 평화로운 마을', x: 0, z: 0, r: 34, color: '#f5d06f' },
    { id: 'forest', name: '춘잣의 숲', sub: '지 혼자!', x: -108, z: -99, r: 54, color: '#2f7a34' },
    { id: 'desert', name: '코괴물 사막', sub: '코 하나에 3000원', x: 108, z: -103, r: 54, color: '#e3c46a' },
    { id: 'snow', name: '할아방탱이 설원', sub: '할아뭉탱이의 땅', x: 0, z: -142, r: 38, color: '#e8f1fb' },
    { id: 'lab', name: '오메가 연구소', sub: '실험맨이 태어난 곳', x: -133, z: 9, r: 34, color: '#9aa8b5' },
    { id: 'beach', name: '라쿤 해변', sub: '지갑 조심', x: 133, z: 13, r: 36, color: '#f0dc9a' },
    { id: 'swamp', name: '장염 늪', sub: '그 스트레스가...', x: -106, z: 110, r: 50, color: '#5c6b3a' },
    { id: 'city', name: '은평구', sub: '은평구의 용이 지키는 도시', x: 106, z: 110, r: 50, color: '#6b6d76' },
    { id: 'station', name: '동인천역', sub: '그냥 뭉탱이로 있단 말이야.', x: 0, z: 148, r: 25, color: '#8a8c95' },
  ];
  const BY_ID = Object.fromEntries(REGIONS.map(r => [r.id, r]));
  const WILD = { id: 'wild', name: '야생의 들판', sub: '야생의 케인이 나타났다!', color: '#74c254' };
  const ARENA_H = { forest: 2.6, desert: 2.2, snow: 3.2, lab: 2.2, beach: 1.5, swamp: 1.0, city: 1.8, station: 1.8 };

  // ---------- 수학 · 노이즈 ----------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(x, y, s) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, oct = 4) {
    let t = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2; }
    return t / n;
  }
  const hex = h => new THREE.Color(h);

  // ---------- 상태 ----------
  const Hh = new Float32Array(GN * GN);
  const RG = new Uint8Array(GN * GN);
  const RW = new Float32Array(GN * GN);
  const CL = new Float32Array(GN * GN * 3);
  const gi = (i, j) => j * GN + i;
  const roads = [];
  const spots = {};
  const talkSpots = [];  // 말 걸 수 있는 소품 (game.js 가 보이지 않는 NPC로 씀)
  const CELL = 16, NCELL = Math.ceil(HALF * 2 / CELL);
  const cgrid = Array.from({ length: NCELL * NCELL }, () => []);
  const reserved = [];
  const redraws = [];
  const chunks = [];
  const anims = [];
  const footprints = [];
  let scene = null, quality = { mobile: false };
  let minimap = null;
  const env = {};

  // ---------- 높이 ----------
  function heightAt(x, z) {
    const fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
    if (fx < 0 || fz < 0 || fx >= GN - 1 || fz >= GN - 1) return -8;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const h00 = Hh[gi(i, j)], h10 = Hh[gi(i + 1, j)], h01 = Hh[gi(i, j + 1)], h11 = Hh[gi(i + 1, j + 1)];
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }
  function nearestIdx(x, z) {
    const i = clamp(Math.round((x + HALF) / STEP), 0, GN - 1), j = clamp(Math.round((z + HALF) / STEP), 0, GN - 1);
    return gi(i, j);
  }
  function regionAt(x, z) {
    if (Math.abs(x) >= HALF || Math.abs(z) >= HALF) return WILD;
    const r = RG[nearestIdx(x, z)];
    return r ? REGIONS[r - 1] : WILD;
  }
  const roadAt = (x, z) => RW[nearestIdx(x, z)];
  // 땅 고르기: 건물·소품 밑을 평평하게 깎거나 돋움 (경사면에 파묻히거나 뜨지 않게)
  // hd 가 없으면 반지름 hw 인 원. mode: 0 = 깎고 돋움, -1 = 깎기만, 1 = 돋우기만
  function pad(x, z, hw, hd, ry, y, blend = 3.5, mode = 0) {
    const circ = hd == null, c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    const R = (circ ? hw : Math.hypot(hw, hd)) + blend + STEP;
    const i0 = clamp(Math.floor((x - R + HALF) / STEP), 0, GN - 1), i1 = clamp(Math.ceil((x + R + HALF) / STEP), 0, GN - 1);
    const j0 = clamp(Math.floor((z - R + HALF) / STEP), 0, GN - 1), j1 = clamp(Math.ceil((z + R + HALF) / STEP), 0, GN - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = -HALF + i * STEP - x, dz = -HALF + j * STEP - z;
      let e;
      if (circ) e = Math.max(0, Math.hypot(dx, dz) - hw);
      else { const lx = dx * c - dz * s, lz = dx * s + dz * c; e = Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(lz) - hd)); }
      // 가장자리 칸까지 확실히 평평하게: 한 칸 여유
      const w = smooth(blend, 0, Math.max(0, e - STEP * 0.6));
      if (w <= 0) continue;
      const k = gi(i, j), h = Hh[k];
      const t = mode < 0 ? Math.min(h, y) : mode > 0 ? Math.max(h, y) : y;
      Hh[k] = lerp(h, t, w);
    }
  }

  function biomeH(id, x, z, hills, det) {
    switch (id) {
      case 'town': return 1.7 + det * 0.5;
      case 'forest': return 1.4 + hills * 6.5 + det * 1.6;
      case 'desert': {
        const r = 1 - Math.abs(2 * vnoise(x * 0.035 + z * 0.012, z * 0.03, 41) - 1);
        return 1.3 + r * r * 3.4 + hills * 3;
      }
      case 'snow': {
        const R = BY_ID.snow, d = Math.hypot(x - R.x, z - R.z);
        const m = Math.pow(fbm(x * 0.028, z * 0.028, 21, 4), 1.5) * 28 * smooth(12, 34, d);
        return 2.6 + hills * 5 + m;
      }
      case 'lab': return 2.0 + det * 0.4;
      case 'beach': return 1.5 + det * 0.6 - Math.max(0, (x - 124) / 34) * 5.5;
      case 'swamp': {
        const pool = fbm(x * 0.045, z * 0.045, 31, 3);
        return 0.55 + det * 0.9 - smooth(0.5, 0.64, pool) * 1.8;
      }
      case 'city': case 'station': return 1.8;
      default: {
        let h = 1.2 + hills * 7.5 + det * 1.3;
        const lk = fbm(x * 0.011 + 3.1, z * 0.011, 11, 3);
        h -= smooth(0.6, 0.7, lk) * (h + 1.6);
        return h;
      }
    }
  }
  const C = {};
  const cc = (k, h) => (C[k] || (C[k] = hex(h)));
  function biomeCol(id, x, z, det, h, out) {
    let a, b, t = det;
    switch (id) {
      case 'town': a = cc('tg1', '#86c95f'); b = cc('tg2', '#6db64e'); break;
      case 'forest': a = cc('fg1', '#3f8f3d'); b = cc('fg2', '#2d7431'); break;
      case 'desert': a = cc('dg1', '#efd697'); b = cc('dg2', '#dcbd76'); t = clamp(det * 1.4 - 0.2 + (h - 2) * 0.12, 0, 1); break;
      case 'snow': {
        const ice = fbm(x * 0.05, z * 0.05, 61, 2) > 0.62;
        a = ice ? cc('ice', '#cfe6f6') : cc('sn1', '#f5f8fc'); b = ice ? cc('ice2', '#bcdcf0') : cc('sn2', '#e3eaf3'); break;
      }
      case 'lab': {
        const R = BY_ID.lab, d = Math.hypot(x - R.x, z - R.z);
        if (d < R.r * 0.6) { a = cc('lb1', '#b9c3cc'); b = cc('lb2', '#a7b2bc'); t = ((Math.floor(x / 4) + Math.floor(z / 4)) & 1) ? 0.2 : 0.8; }
        else { a = cc('dt1', '#b08d60'); b = cc('dt2', '#9c7a50'); }
        break;
      }
      case 'beach': a = cc('bs1', '#f3e1a6'); b = cc('bs2', '#e6d08f'); break;
      case 'swamp': {
        // 이끼 낀 땅 + 군데군데 진흙
        const mud = fbm(x * 0.07, z * 0.07, 73, 2);
        if (mud > 0.58) { a = cc('sm1', '#5e5134'); b = cc('sm2', '#4b402a'); t = clamp((mud - 0.58) * 4, 0, 1); }
        else { a = cc('sw1', '#5f6a37'); b = cc('sw2', '#48522c'); }
        break;
      }
      case 'city': {
        const R = BY_ID.city;
        const gx = ((x - R.x) % 20 + 20) % 20, gz = ((z - R.z) % 20 + 20) % 20;
        const road = gx < 6 || gz < 6;
        a = road ? cc('as1', '#4d4e56') : cc('wk1', '#a5a6ad'); b = road ? cc('as2', '#45464e') : cc('wk2', '#97989f');
        break;
      }
      case 'station': a = cc('st1', '#7b7c84'); b = cc('st2', '#6e6f77'); break;
      default: a = cc('wg1', '#7fc55b'); b = cc('wg2', '#63ad47');
    }
    out.r = lerp(a.r, b.r, t); out.g = lerp(a.g, b.g, t); out.b = lerp(a.b, b.b, t);
  }

  // ---------- 지형 생성 ----------
  function segDist(px, pz, s) {
    const [ax, az, bx, bz] = s;
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
    return Math.hypot(px - ax - dx * t, pz - az - dz * t);
  }
  function genTerrain(seed) {
    const R = rng(seed);
    roads.length = 0;
    for (const Rg of REGIONS) {
      if (Rg.id === 'town') continue;
      const L = Math.hypot(Rg.x, Rg.z), off = (R() - 0.5) * 36;
      const m = [Rg.x / 2 - Rg.z / L * off, Rg.z / 2 + Rg.x / L * off];
      Rg.mid = m;
      roads.push([0, 0, m[0], m[1]], [m[0], m[1], Rg.x, Rg.z]);
    }
    const w = new Float32Array(REGIONS.length);
    const DET = new Float32Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + i * STEP, z = -HALF + j * STEP, k = gi(i, j);
      const hills = fbm(x * 0.012, z * 0.012, 3, 4), det = fbm(x * 0.05, z * 0.05, 5, 3);
      DET[k] = det;
      let best = 0, bv = 1e9, sw = 0, h = 0;
      for (let r = 0; r < REGIONS.length; r++) {
        const Rg = REGIONS[r], d = Math.hypot(x - Rg.x, z - Rg.z);
        if (d > Rg.r * 1.5) { w[r] = 0; continue; }
        const v = d / Rg.r - (fbm(x * 0.035, z * 0.035, 7 + r, 2) - 0.5) * 0.55;
        w[r] = smooth(1.05, 0.8, v);
        if (v < 1 && v < bv) { bv = v; best = r + 1; }
        if (w[r] > 0) { h += w[r] * biomeH(Rg.id, x, z, hills, det); sw += w[r]; }
      }
      const ww = Math.max(0, 1 - sw);
      h = (h + ww * biomeH('wild', x, z, hills, det)) / (sw + ww);
      for (const Rg of REGIONS) {
        const d = Math.hypot(x - Rg.x, z - Rg.z);
        if (Rg.id === 'town') h = lerp(h, 1.8, smooth(25, 17, d));
        else h = lerp(h, ARENA_H[Rg.id], smooth(21, 14, d));
      }
      RG[k] = best;
      Hh[k] = h;
      // 색은 나중에 섞어서
      let cr = 0, cg = 0, cb = 0;
      const tmp = { r: 0, g: 0, b: 0 };
      let tw = 0;
      for (let r = 0; r < REGIONS.length; r++) if (w[r] > 0) { biomeCol(REGIONS[r].id, x, z, det, h, tmp); cr += tmp.r * w[r]; cg += tmp.g * w[r]; cb += tmp.b * w[r]; tw += w[r]; }
      if (ww > 0) { biomeCol('wild', x, z, det, h, tmp); cr += tmp.r * ww; cg += tmp.g * ww; cb += tmp.b * ww; tw += ww; }
      CL[k * 3] = cr / tw; CL[k * 3 + 1] = cg / tw; CL[k * 3 + 2] = cb / tw;
    }
    // 길
    const H0 = Hh.slice();
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + i * STEP, z = -HALF + j * STEP, k = gi(i, j);
      let dmin = 1e9;
      for (const s of roads) dmin = Math.min(dmin, segDist(x, z, s));
      const wr = smooth(4.6, 2.4, dmin);
      RW[k] = wr;
      if (wr <= 0) continue;
      let sum = 0, n = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        const ii = clamp(i + a, 0, GN - 1), jj = clamp(j + b, 0, GN - 1);
        sum += H0[gi(ii, jj)]; n++;
      }
      Hh[k] = lerp(H0[k], Math.max(0.9, sum / n), wr);
    }
    // 섬 모양
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + i * STEP, z = -HALF + j * STEP, k = gi(i, j);
      const p = 2.6, rr = Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(z), p), 1 / p);
      const ang = Math.atan2(z, x);
      const Cst = 181 + (fbm(Math.cos(ang) * 1.7 + 9, Math.sin(ang) * 1.7 + 9, 51, 3) - 0.5) * 22;
      let mask = smooth(Cst + 5, Cst - 11, rr);
      if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 6) mask = 0;
      Hh[k] = lerp(-7, Hh[k], mask);
      RW[k] *= smooth(0.35, 0.8, mask);
      if (mask < 0.5) RG[k] = 0;
    }
    // 최종 색: 물가 · 경사 · 길 · 광장
    const shore = hex('#dcc890'), deep = hex('#a8996c'), rock = hex('#8a8c90'), dirt = hex('#c9a874'), plank = hex('#9e6d3e'),
      asph = hex('#46474f'), plaza = hex('#d9cfbc'), plaza2 = hex('#c9bea9'), snowc = hex('#f7f9fc');
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + i * STEP, z = -HALF + j * STEP, k = gi(i, j), h = Hh[k];
      let r = CL[k * 3], g = CL[k * 3 + 1], b = CL[k * 3 + 2];
      const hl = Hh[gi(Math.max(0, i - 1), j)], hr = Hh[gi(Math.min(GN - 1, i + 1), j)];
      const hu = Hh[gi(i, Math.max(0, j - 1))], hd = Hh[gi(i, Math.min(GN - 1, j + 1))];
      const slope = Math.hypot(hr - hl, hd - hu) / (2 * STEP);
      const rid = RG[k] ? REGIONS[RG[k] - 1].id : 'wild';
      if (slope > 0.55) {
        const t = smooth(0.55, 0.95, slope) * 0.85;
        const tgt = rid === 'snow' && h > 9 ? snowc : rock;
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      if (rid === 'snow' && h > 15) { const t = smooth(15, 19, h); r = lerp(r, snowc.r, t); g = lerp(g, snowc.g, t); b = lerp(b, snowc.b, t); }
      const wr = RW[k];
      if (wr > 0) {
        const tgt = H0[k] < 0.4 ? plank : (rid === 'city' || rid === 'station') ? asph : dirt;
        const t = wr * 0.92;
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      const dt = Math.hypot(x, z);
      if (dt < 18.5) {
        const tgt = (Math.floor(dt / 2.6) + Math.floor((Math.atan2(z, x) + 4) * 4)) & 1 ? plaza : plaza2;
        const t = smooth(18.5, 17, dt);
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      if (h < 0.5) {
        const t = smooth(0.5, 0.15, h), tgt = h < -1.5 ? deep : shore;
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      CL[k * 3] = r; CL[k * 3 + 1] = g; CL[k * 3 + 2] = b;
    }
    void DET;
  }
  function buildTerrainMesh() {
    // 꼭짓점을 같이 쓰는 격자: 매끈한 음영 + 색이 꼭짓점 사이로 부드럽게 번짐
    const nV = GN * GN, pos = new Float32Array(nV * 3), col = new Float32Array(nV * 3);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const k = gi(i, j);
      pos[k * 3] = -HALF + i * STEP; pos[k * 3 + 1] = Hh[k]; pos[k * 3 + 2] = -HALF + j * STEP;
      const jit = 0.965 + hash(i, j, 91) * 0.07;
      col[k * 3] = CL[k * 3] * jit; col[k * 3 + 1] = CL[k * 3 + 1] * jit; col[k * 3 + 2] = CL[k * 3 + 2] * jit;
    }
    // heightAt 과 같은 대각선으로 나눔
    const idx = new (nV > 65535 ? Uint32Array : Uint16Array)((GN - 1) * (GN - 1) * 6);
    let o = 0;
    for (let j = 0; j < GN - 1; j++) for (let i = 0; i < GN - 1; i++) {
      const a = gi(i, j), b = gi(i, j + 1), c = gi(i + 1, j), d = gi(i + 1, j + 1);
      idx[o++] = a; idx[o++] = b; idx[o++] = c;
      idx[o++] = c; idx[o++] = b; idx[o++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    m.receiveShadow = true;
    return m;
  }

  // ---------- 충돌 ----------
  function addCollider(c) {
    let x0 = c.box ? c.x0 : c.x - c.r, x1 = c.box ? c.x1 : c.x + c.r, z0 = c.box ? c.z0 : c.z - c.r, z1 = c.box ? c.z1 : c.z + c.r;
    if (c.obb) { const ex = Math.abs(c.c) * c.hw + Math.abs(c.s) * c.hd, ez = Math.abs(c.s) * c.hw + Math.abs(c.c) * c.hd; x0 = c.x - ex; x1 = c.x + ex; z0 = c.z - ez; z1 = c.z + ez; }
    const i0 = clamp(Math.floor((x0 + HALF) / CELL), 0, NCELL - 1), i1 = clamp(Math.floor((x1 + HALF) / CELL), 0, NCELL - 1);
    const j0 = clamp(Math.floor((z0 + HALF) / CELL), 0, NCELL - 1), j1 = clamp(Math.floor((z1 + HALF) / CELL), 0, NCELL - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cgrid[j * NCELL + i].push(c);
    return c;
  }
  const circle = (x, z, r) => addCollider({ x, z, r });
  function box(cx, cz, w, d) {
    footprints.push({ x: cx, z: cz, w, d });
    return addCollider({ box: true, x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
  }
  // 돌아간 상자 충돌 (ry: 물체 회전과 같은 값, w = 로컬 x 폭, d = 로컬 z 깊이)
  function obox(cx, cz, w, d, ry, foot = true) {
    const c = Math.cos(ry), s = Math.sin(ry);
    if (foot) footprints.push({ x: cx, z: cz, w: Math.abs(c) * w + Math.abs(s) * d, d: Math.abs(s) * w + Math.abs(c) * d });
    return addCollider({ obb: true, x: cx, z: cz, hw: w / 2, hd: d / 2, c, s });
  }
  function blocked(x, z, r, ignoreProps) {
    if (Math.abs(x) > HALF - 5 || Math.abs(z) > HALF - 5) return true;
    if (heightAt(x, z) < WALK_MIN) return true;
    if (heightAt(x + r * 0.7, z) < WALK_MIN || heightAt(x - r * 0.7, z) < WALK_MIN || heightAt(x, z + r * 0.7) < WALK_MIN || heightAt(x, z - r * 0.7) < WALK_MIN) return true;
    if (ignoreProps) return false;
    const i = clamp(Math.floor((x + HALF) / CELL), 0, NCELL - 1), j = clamp(Math.floor((z + HALF) / CELL), 0, NCELL - 1);
    for (const c of cgrid[j * NCELL + i]) {
      if (c.box) {
        const qx = clamp(x, c.x0, c.x1), qz = clamp(z, c.z0, c.z1);
        if ((x - qx) * (x - qx) + (z - qz) * (z - qz) < r * r) return true;
      } else if (c.obb) {
        const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
        const qx = lx - clamp(lx, -c.hw, c.hw), qz = lz - clamp(lz, -c.hd, c.hd);
        if (qx * qx + qz * qz < r * r) return true;
      } else if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < (r + c.r) * (r + c.r)) return true;
    }
    if (solid) {
      // 몸 높이에 실제 물체 면이 있는 칸
      const i0 = Math.max(0, Math.floor((x - r + HALF) / SR)), i1 = Math.min(SN - 1, Math.floor((x + r + HALF) / SR));
      const j0 = Math.max(0, Math.floor((z - r + HALF) / SR)), j1 = Math.min(SN - 1, Math.floor((z + r + HALF) / SR));
      for (let j = j0; j <= j1; j++) {
        const z0 = -HALF + j * SR, qz = (z < z0 ? z0 : z > z0 + SR ? z0 + SR : z) - z, row = j * SN;
        for (let i = i0; i <= i1; i++) {
          if (!solid[row + i]) continue;
          const x0 = -HALF + i * SR, qx = (x < x0 ? x0 : x > x0 + SR ? x0 + SR : x) - x;
          if (qx * qx + qz * qz < r * r) return true;
        }
      }
    }
    return false;
  }
  // 발 디딜 높이: 땅 또는 낮은 단(계단·무대·깔개) 윗면
  function groundAt(x, z) {
    const g = heightAt(x, z);
    if (!floorY) return g;
    const i = Math.floor((x + HALF) / SR), j = Math.floor((z + HALF) / SR);
    if (i < 0 || j < 0 || i >= SN || j >= SN) return g;
    const f = floorY[j * SN + i];
    return f > g ? f : g;
  }

  // ---------- 보이는 모양대로 막기 ----------
  // 몸 높이(SOLID_LO~SOLID_HI)에 면이 있는 칸은 막고, 그보다 낮은 윗면은 올라설 수 있는 단으로 기록
  const SR = 0.25, SN = Math.round(HALF * 2 / SR);
  const SOLID_LO = 0.45, SOLID_HI = 1.7, FLOOR_MIN = 0.03;
  let solid = null, floorY = null, bakeInfo = null;
  function eachTri(geo, mw, f) {
    const pos = geo.attributes.position, idx = geo.index, n = idx ? idx.count : pos.count;
    const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], v = new THREE.Vector3();
    const get = (k, o) => { v.fromBufferAttribute(pos, idx ? idx.getX(k) : k); if (mw) v.applyMatrix4(mw); o[0] = v.x; o[1] = v.y; o[2] = v.z; };
    for (let t = 0; t + 2 < n; t += 3) { get(t, a); get(t + 1, b); get(t + 2, c); f(a, b, c); }
  }
  // 삼각형 안을 step 간격으로 훑기 (가장 긴 변을 따라 줄 단위)
  function sampleTri(a, b, c, step, cb) {
    const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    let A = a, Bv = b, C = c;
    const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a);
    if (bc >= ab && bc >= ca) { A = b; Bv = c; C = a; } else if (ca >= ab && ca >= bc) { A = c; Bv = a; C = b; }
    const L = Math.sqrt(d2(A, Bv)); if (L < 1e-6) { cb(A[0], A[1], A[2]); return; }
    const ux = (Bv[0] - A[0]) / L, uy = (Bv[1] - A[1]) / L, uz = (Bv[2] - A[2]) / L;
    const t = (C[0] - A[0]) * ux + (C[1] - A[1]) * uy + (C[2] - A[2]) * uz;
    const hC = Math.sqrt(Math.max(0, d2(C, A) - t * t));
    const nv = Math.max(1, Math.ceil(hC / step));
    for (let i = 0; i <= nv; i++) {
      const v = i / nv;
      const p0x = A[0] + (C[0] - A[0]) * v, p0y = A[1] + (C[1] - A[1]) * v, p0z = A[2] + (C[2] - A[2]) * v;
      const p1x = Bv[0] + (C[0] - Bv[0]) * v, p1y = Bv[1] + (C[1] - Bv[1]) * v, p1z = Bv[2] + (C[2] - Bv[2]) * v;
      const nu = Math.max(1, Math.ceil((1 - v) * L / step));
      for (let k = 0; k <= nu; k++) { const u = k / nu; cb(p0x + (p1x - p0x) * u, p0y + (p1y - p0y) * u, p0z + (p1z - p0z) * u); }
    }
  }
  // 삼각형을 y 범위로 자르기 (높은 벽·지붕에서 쓸데없이 훑지 않게)
  function clipY(poly, lo, hi) {
    const cut = (P, y, keepAbove) => {
      const out = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length], ip = keepAbove ? p[1] >= y : p[1] <= y, iq = keepAbove ? q[1] >= y : q[1] <= y;
        if (ip) out.push(p);
        if (ip !== iq) { const t = (y - p[1]) / (q[1] - p[1]); out.push([p[0] + (q[0] - p[0]) * t, y, p[2] + (q[2] - p[2]) * t]); }
      }
      return out;
    };
    let P = cut(poly, lo, true); if (P.length < 3) return P;
    return cut(P, hi, false);
  }
  function bakeSolid() {
    const t0 = performance.now();
    solid = null; floorY = null;
    const S = new Uint8Array(SN * SN), F = new Float32Array(SN * SN).fill(-1e4);
    scene.updateMatrixWorld(true);
    const skip = o => { for (let x = o; x; x = x.parent) { const u = x.userData; if (u.actor || u.noCol || u.src === 'terrain') return true; } return false; };
    let tris = 0;
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.colorWrite === false || m.blending === THREE.AdditiveBlending || m.visible === false) return;
      if (skip(o)) return;
      eachTri(o.geometry, o.matrixWorld, (a, b, c) => {
        const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]);
        const y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]);
        if (x1 < -HALF || x0 > HALF || z1 < -HALF || z0 > HALF) return;
        // 삼각형 아래 땅 높이 범위
        let gmin = 1e9, gmax = -1e9;
        const sx = Math.max(1, Math.ceil((x1 - x0) / 2)), sz = Math.max(1, Math.ceil((z1 - z0) / 2));
        for (let i = 0; i <= sx; i++) for (let j = 0; j <= sz; j++) { const g = heightAt(x0 + (x1 - x0) * i / sx, z0 + (z1 - z0) * j / sz); if (g < gmin) gmin = g; if (g > gmax) gmax = g; }
        if (y0 > gmax + SOLID_HI || y1 < gmin + FLOOR_MIN) return;
        // 위를 보는 면인지
        const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
        const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-9) return;
        const up = ny / nl > 0.7;
        const P = clipY([a.slice(), b.slice(), c.slice()], gmin + FLOOR_MIN, gmax + SOLID_HI);
        if (P.length < 3) return;
        tris++;
        for (let k = 1; k + 1 < P.length; k++) sampleTri(P[0], P[k], P[k + 1], 0.12, (x, y, z) => {
          const i = Math.floor((x + HALF) / SR), j = Math.floor((z + HALF) / SR);
          if (i < 0 || j < 0 || i >= SN || j >= SN) return;
          const h = y - heightAt(x, z), cc = j * SN + i;
          if (h >= SOLID_LO && h <= SOLID_HI) S[cc] = 1;
          else if (up && h >= FLOOR_MIN && h < SOLID_LO && y > F[cc]) F[cc] = y;
        });
      });
    });
    solid = S; floorY = F;
    bakeInfo = { ms: Math.round(performance.now() - t0), tris };
  }
  function randomPoint(regionId, rnd, near) {
    for (let tries = 0; tries < 60; tries++) {
      let x, z;
      if (near) {
        const a = rnd() * Math.PI * 2, d = near.min + rnd() * (near.max - near.min);
        x = near.x + Math.cos(a) * d; z = near.z + Math.sin(a) * d;
      } else {
        const Rg = BY_ID[regionId], a = rnd() * Math.PI * 2, d = rnd() * Rg.r;
        x = Rg.x + Math.cos(a) * d; z = Rg.z + Math.sin(a) * d;
      }
      if (blocked(x, z, 0.7)) continue;
      if (regionId && !near && regionAt(x, z).id !== regionId) continue;
      return [x, z];
    }
    return null;
  }

  // ---------- 지오메트리 합치기 ----------
  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  function mat4(x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  }
  // ---------- Z파이팅 없애기 ----------
  // 한 덩어리 안에서 같은 평면에 겹친 면을 찾아, 나중에 붙인 조각의 그 면을 바깥으로 조금 밀어냄
  // (먼저 놓은 몸통 위에 나중에 붙인 띠·장식이 보이게)
  const ZF = { eps: 0.008, near: 0.012, q: 0.004, cs: 4 };
  function triOverlap(a, oa, b, ob, nx, ny, nz) {
    // 두 삼각형을 평면에 투영해서 겹친 넓이 (볼록 다각형 자르기)
    const ax = Math.abs(nx) < 0.9 ? 1 : 0, ay = ax ? 0 : 1;
    let ux = ny * 0 - nz * ay, uy = nz * ax - nx * 0, uz = nx * ay - ny * ax;
    const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const P = (arr, o) => [0, 3, 6].map(k => [arr[o + k] * ux + arr[o + k + 1] * uy + arr[o + k + 2] * uz, arr[o + k] * vx + arr[o + k + 1] * vy + arr[o + k + 2] * vz]);
    const area = Q => { let s2 = 0; for (let i = 0; i < Q.length; i++) { const p0 = Q[i], p1 = Q[(i + 1) % Q.length]; s2 += p0[0] * p1[1] - p1[0] * p0[1]; } return s2 / 2; };
    let S = P(a, oa), C = P(b, ob);
    if (area(C) < 0) C = C.reverse();
    for (let i = 0; i < 3 && S.length; i++) {
      const A = C[i], Bq = C[(i + 1) % 3], inp = S; S = [];
      const side = q => (Bq[0] - A[0]) * (q[1] - A[1]) - (Bq[1] - A[1]) * (q[0] - A[0]);
      for (let j = 0; j < inp.length; j++) {
        const p0 = inp[j], p1 = inp[(j + 1) % inp.length], s0 = side(p0), s1 = side(p1);
        if (s0 >= 0) S.push(p0);
        if ((s0 >= 0) !== (s1 >= 0)) { const t = s0 / (s0 - s1); S.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]); }
      }
    }
    return S.length >= 3 ? Math.abs(area(S)) : 0;
  }
  function zResolve(gs) {
    if (gs.length < 2) return;
    const cells = new Map(), info = [];
    for (let pi = 0; pi < gs.length; pi++) {
      const a = gs[pi].attributes.position.array, nt = (a.length / 9) | 0, inf = new Float32Array(nt * 4);
      info.push(inf);
      for (let t = 0; t < nt; t++) {
        const o = t * 9;
        const ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const L = Math.hypot(nx, ny, nz);
        if (L < 1e-5) { inf[t * 4 + 3] = NaN; continue; }
        nx /= L; ny /= L; nz /= L;
        const d = nx * a[o] + ny * a[o + 1] + nz * a[o + 2];
        inf[t * 4] = nx; inf[t * 4 + 1] = ny; inf[t * 4 + 2] = nz; inf[t * 4 + 3] = d;
        const nk = Math.round(nx * 40) * 6561 + Math.round(ny * 40) * 81 + Math.round(nz * 40), db = Math.floor(d / ZF.q);
        const x0 = Math.floor(Math.min(a[o], a[o + 3], a[o + 6]) / ZF.cs), x1 = Math.floor(Math.max(a[o], a[o + 3], a[o + 6]) / ZF.cs);
        const y0 = Math.floor(Math.min(a[o + 1], a[o + 4], a[o + 7]) / ZF.cs), y1 = Math.floor(Math.max(a[o + 1], a[o + 4], a[o + 7]) / ZF.cs);
        const z0 = Math.floor(Math.min(a[o + 2], a[o + 5], a[o + 8]) / ZF.cs), z1 = Math.floor(Math.max(a[o + 2], a[o + 5], a[o + 8]) / ZF.cs);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 300) continue;
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
          const k = nk + '|' + db + '|' + x + ',' + y + ',' + z;
          let arr = cells.get(k); if (!arr) cells.set(k, arr = []);
          arr.push(pi, t);
        }
      }
    }
    const conf = new Map(), seen = new Set();
    const test = (A, Bl) => {
      for (let i = 0; i < A.length; i += 2) for (let j = A === Bl ? i + 2 : 0; j < Bl.length; j += 2) {
        const pa = A[i], pb = Bl[j];
        if (pa === pb) continue;
        const ta = A[i + 1], tb = Bl[j + 1];
        const key = pa < pb ? pa + ':' + ta + ':' + pb + ':' + tb : pb + ':' + tb + ':' + pa + ':' + ta;
        if (seen.has(key)) continue; seen.add(key);
        const ia = info[pa], ib = info[pb];
        const nx = ia[ta * 4], ny = ia[ta * 4 + 1], nz = ia[ta * 4 + 2];
        if (nx * ib[tb * 4] + ny * ib[tb * 4 + 1] + nz * ib[tb * 4 + 2] < 0.999) continue;
        if (Math.abs(ia[ta * 4 + 3] - ib[tb * 4 + 3]) > 0.3) continue;
        // 실제 떨어진 거리: 한쪽 꼭짓점들이 다른 쪽 평면에서 얼마나 떨어졌나 (살짝 기운 면은 원점 거리만으로는 틀림)
        const hi = Math.max(pa, pb), lo = Math.min(pa, pb), th = hi === pa ? ta : tb, tl = hi === pa ? tb : ta;
        const ah = gs[hi].attributes.position.array, al = gs[lo].attributes.position.array, il = info[lo], ih = info[hi];
        let gmin = 1e9, gmax = -1e9, g2 = 0;
        for (let k = 0; k < 3; k++) {
          const o = th * 9 + k * 3, dist = il[tl * 4] * ah[o] + il[tl * 4 + 1] * ah[o + 1] + il[tl * 4 + 2] * ah[o + 2] - il[tl * 4 + 3];
          gmin = Math.min(gmin, dist); gmax = Math.max(gmax, dist);
          const o2 = tl * 9 + k * 3; g2 = Math.max(g2, Math.abs(ih[th * 4] * al[o2] + ih[th * 4 + 1] * al[o2 + 1] + ih[th * 4 + 2] * al[o2 + 2] - ih[th * 4 + 3]));
        }
        if (Math.max(Math.abs(gmin), Math.abs(gmax), g2) > ZF.near) continue;
        if (triOverlap(gs[pa].attributes.position.array, ta * 9, gs[pb].attributes.position.array, tb * 9, nx, ny, nz) < 4e-4) continue;
        let c = conf.get(hi); if (!c) conf.set(hi, c = []);
        c.push([lo, nx, ny, nz, 0, (gmin + gmax) / 2]);
      }
    };
    for (const [k, A] of cells) {
      test(A, A);
      const sp = k.split('|');
      for (const dbn of [+sp[1] + 1, +sp[1] + 2, +sp[1] + 3]) { const nb = cells.get(sp[0] + '|' + dbn + '|' + sp[2]); if (nb) test(A, nb); }
    }
    if (!conf.size) return 0;
    // 나중 조각부터 순서대로: 거의 같은 면이면 나중 것이 앞으로, 뒤에 있으려던 것은 확실히 뒤로
    const pushes = new Map();
    const along = (pi, nx, ny, nz) => { let s2 = 0; for (const q of pushes.get(pi) || []) if (q[0] * nx + q[1] * ny + q[2] * nz > 0.99) s2 += q[3]; return s2; };
    [...conf.keys()].sort((p0, p1) => p0 - p1).forEach(pi => {
      const want = [];
      for (const [lo, nx, ny, nz, dlo, dhi] of conf.get(pi)) {
        const gap = dhi + along(pi, nx, ny, nz) - (dlo + along(lo, nx, ny, nz));
        let amt;
        if (gap >= ZF.eps || gap <= -ZF.eps) continue;
        amt = gap < -0.002 ? -(ZF.eps + gap) : ZF.eps - gap;
        const w = want.find(q => q[0] * nx + q[1] * ny + q[2] * nz > 0.99);
        if (!w) want.push([nx, ny, nz, amt]);
        else if (amt > 0 ? amt > w[3] || w[3] < 0 : w[3] < 0 && amt < w[3]) w[3] = amt;
      }
      if (!want.length) return;
      const a = gs[pi].attributes.position.array, cnt = a.length / 3;
      let cx = 0, cy = 0, cz = 0;
      for (let v = 0; v < cnt; v++) { cx += a[v * 3]; cy += a[v * 3 + 1]; cz += a[v * 3 + 2]; }
      cx /= cnt; cy /= cnt; cz /= cnt;
      for (const [nx, ny, nz, amt] of want) {
        for (let v = 0; v < cnt; v++) {
          const o = v * 3;
          // 앞으로: 그 면 쪽 꼭짓점만 밀어 늘림 (틈 없음) / 뒤로: 조각 전체를 살짝 물림
          if (amt < 0 || (a[o] - cx) * nx + (a[o + 1] - cy) * ny + (a[o + 2] - cz) * nz >= -1e-4) { a[o] += nx * amt; a[o + 1] += ny * amt; a[o + 2] += nz * amt; }
        }
      }
      pushes.set(pi, (pushes.get(pi) || []).concat(want));
    });
    return conf.size;
  }
  // 노멀: 같은 자리 꼭짓점끼리 면 각도가 crease 보다 작을 때만 나눠서 둥근 건 매끈하게, 모서리는 각지게
  function creaseNormals(a, out, off, cnt, cosT) {
    const nf = (cnt / 3) | 0, fu = new Float32Array(nf * 3), fw = new Float32Array(nf * 3);
    for (let f = 0; f < nf; f++) {
      const i = f * 9;
      const ex = a[i + 3] - a[i], ey = a[i + 4] - a[i + 1], ez = a[i + 5] - a[i + 2], gx = a[i + 6] - a[i], gy = a[i + 7] - a[i + 1], gz = a[i + 8] - a[i + 2];
      const nx = ey * gz - ez * gy, ny = ez * gx - ex * gz, nz = ex * gy - ey * gx, l = Math.hypot(nx, ny, nz) || 1e-12;
      fw[f * 3] = nx; fw[f * 3 + 1] = ny; fw[f * 3 + 2] = nz;
      fu[f * 3] = nx / l; fu[f * 3 + 1] = ny / l; fu[f * 3 + 2] = nz / l;
    }
    if (cosT >= 1) { for (let v = 0; v < nf * 3; v++) { const f = (v / 3) | 0, o = (off + v) * 3; out[o] = fu[f * 3]; out[o + 1] = fu[f * 3 + 1]; out[o + 2] = fu[f * 3 + 2]; } return; }
    const map = new Map(), keys = new Int32Array(nf * 3);
    for (let v = 0; v < nf * 3; v++) {
      const k = (Math.round(a[v * 3] * 2048) * 73856093) ^ (Math.round(a[v * 3 + 1] * 2048) * 19349663) ^ (Math.round(a[v * 3 + 2] * 2048) * 83492791);
      keys[v] = k; const l = map.get(k); if (l) l.push(v); else map.set(k, [v]);
    }
    for (let v = 0; v < nf * 3; v++) {
      const f = (v / 3) | 0, list = map.get(keys[v]);
      let nx = 0, ny = 0, nz = 0;
      for (let q = 0; q < list.length; q++) {
        const u = list[q], g = (u / 3) | 0;
        if (Math.abs(a[u * 3] - a[v * 3]) + Math.abs(a[u * 3 + 1] - a[v * 3 + 1]) + Math.abs(a[u * 3 + 2] - a[v * 3 + 2]) > 1e-3) continue;
        if (fu[f * 3] * fu[g * 3] + fu[f * 3 + 1] * fu[g * 3 + 1] + fu[f * 3 + 2] * fu[g * 3 + 2] < cosT) continue;
        nx += fw[g * 3]; ny += fw[g * 3 + 1]; nz += fw[g * 3 + 2];
      }
      let l = Math.hypot(nx, ny, nz);
      if (l < 1e-12) { nx = fu[f * 3]; ny = fu[f * 3 + 1]; nz = fu[f * 3 + 2]; l = 1; }
      const o = (off + v) * 3; out[o] = nx / l; out[o + 1] = ny / l; out[o + 2] = nz / l;
    }
  }
  function merge(parts, withUV, opt) {
    const ao = !opt || opt.ao !== false, jit = !opt || opt.jitter !== false;
    const cosT = Math.cos(((opt && opt.crease != null) ? opt.crease : 38) * Math.PI / 180);
    const gs = [];
    let n = 0;
    for (const pt of parts) {
      const g = pt.geo.index ? pt.geo.toNonIndexed() : pt.geo.clone();
      g.applyMatrix4(pt.m);
      gs.push(g); n += g.attributes.position.count;
    }
    if (!opt || opt.zfix !== false) { if (zResolve(gs)) zResolve(gs); }
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = withUV ? new Float32Array(n * 2) : null;
    let o = 0;
    gs.forEach((g, idx) => {
      const a = g.attributes.position.array, cnt = a.length / 3, c = parts[idx].color;
      pos.set(a, o * 3);
      creaseNormals(a, nrm, o, cnt, parts[idx].crease != null ? Math.cos(parts[idx].crease * Math.PI / 180) : cosT);
      // 칠은 꼭짓점마다 (면마다 하면 얼룩덜룩 각져 보임)
      if (typeof c === 'function') {
        for (let v = 0; v < cnt; v++) { _c.set(c(a[v * 3], a[v * 3 + 1], a[v * 3 + 2])); col[(o + v) * 3] = _c.r; col[(o + v) * 3 + 1] = _c.g; col[(o + v) * 3 + 2] = _c.b; }
      } else {
        _c.set(c);
        for (let v = 0; v < cnt; v++) { col[(o + v) * 3] = _c.r; col[(o + v) * 3 + 1] = _c.g; col[(o + v) * 3 + 2] = _c.b; }
      }
      // 바닥 쪽은 어둡게 (접지 그림자 느낌) + 부품·자리마다 아주 살짝 다른 톤 (같은 자리 꼭짓점은 같은 값이라 부드럽게 번짐)
      if (ao || jit) {
        const jp = jit ? 0.95 + hash(idx, n, 17) * 0.1 : 1;
        for (let v = 0; v < cnt; v++) {
          const x = a[v * 3], y = a[v * 3 + 1], z = a[v * 3 + 2];
          const j = jit ? jp * (1 + 0.05 * snz(x * 0.9 + idx * 0.37, y, z)) : 1;
          const f = j * (ao ? AO0 + (1 - AO0) * smooth(-0.1, 0.9, y) : 1);
          const vi = (o + v) * 3;
          col[vi] *= f; col[vi + 1] *= f; col[vi + 2] *= f;
        }
      }
      if (uv) {
        const su = parts[idx].uv;
        if (g.attributes.uv && su) { const ua = g.attributes.uv.array; for (let v = 0; v < cnt; v++) { uv[(o + v) * 2] = ua[v * 2] * su[0]; uv[(o + v) * 2 + 1] = ua[v * 2 + 1] * su[1]; } }
        else for (let v = 0; v < cnt; v++) { uv[(o + v) * 2] = 0.03; uv[(o + v) * 2 + 1] = 0.03; }
      }
      o += cnt;
      g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    return geo;
  }
  function B(opt) {
    const parts = [];
    const api = {
      add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { parts.push({ geo: lodGeo(geo, Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz))), color, m: mat4(x, y, z, rx, ry, rz, sx, sy, sz) }); return api; },
      addM(geo, color, m, uv, crease) { parts.push({ geo: lodGeo(geo, m), color, m, uv, crease }); return api; },
      get n() { return parts.length; },
      geo(withUV) { return merge(parts, withUV, opt); },
      mesh(material) { const m = new THREE.Mesh(merge(parts, false, opt), material || MAT); m.castShadow = true; m.receiveShadow = true; return m; },
    };
    return api;
  }
  let MAT, AMAT, G, VMAT_T, VMAT_G;
  const GLOD = new Map();
  function lodGeo(geo, size) {
    const l = GLOD.get(geo); if (!l) return geo;
    if (typeof size !== 'number') { const e = size.elements; size = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); }
    return size < 0.12 ? l[0] : size < 0.4 ? l[1] : geo;
  }
  // 시야 터널: 카메라와 플레이어 사이에 낀 나무·건물을 점묘 투명 처리 (그림자는 그대로)
  const SEE = { uCamPos: { value: new THREE.Vector3() }, uFocus: { value: new THREE.Vector3() }, uSee: { value: 0 } };
  // sway: [세기, 기준 높이] — 바람에 흔들리는 나무·풀 (인스턴스 위치마다 위상이 다름)
  function seeThrough(m, sway) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, SEE);
      if (sway) {
        sh.uniforms.uTime = waterU.uTime;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          float swPh = 0.0;
          #ifdef USE_INSTANCING
            swPh = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
          #endif
          float swK = clamp(transformed.y / ${sway[1].toFixed(2)}, 0.0, 1.5); swK *= swK;
          float swW = sin(uTime * 1.7 + swPh) * 0.7 + sin(uTime * 2.9 + swPh * 1.7) * 0.3;
          transformed.x += swW * ${sway[0].toFixed(3)} * swK;
          transformed.z += cos(uTime * 1.3 + swPh * 1.3) * ${(sway[0] * 0.55).toFixed(3)} * swK;`);
      }
      sh.vertexShader = 'varying vec3 vStW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 stW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stW = instanceMatrix * stW;
        #endif
        vStW = (modelMatrix * stW).xyz;`);
      sh.fragmentShader = 'varying vec3 vStW;\nuniform vec3 uCamPos;\nuniform vec3 uFocus;\nuniform float uSee;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (uSee > 0.0) {
          vec3 sd = uFocus - uCamPos; float sL = length(sd); vec3 sn = sd / max(sL, 0.0001);
          float st = dot(vStW - uCamPos, sn);
          float k = 0.0;
          if (st > 0.0 && st < sL - 0.75 && vStW.y > uFocus.y - 0.75) {
            float dd = length(vStW - (uCamPos + sn * st));
            float rr = mix(2.7, 1.6, clamp(st / sL, 0.0, 1.0));
            k = smoothstep(rr, rr * 0.55, dd) * smoothstep(0.0, 0.9, sL - 0.75 - st);
          }
          k = max(k, smoothstep(3.4, 1.8, length(vStW - uCamPos)));
          float nz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (nz < k * uSee * 0.88) discard;
        }`);
    };
    m.customProgramCacheKey = () => 'see' + (m.map ? 'M' : '') + (sway ? sway.join('_') : '');
    return m;
  }
  function setSeeThrough(cam, focus, on) {
    SEE.uCamPos.value.copy(cam); SEE.uFocus.value.copy(focus);
    SEE.uSee.value += ((on ? 1 : 0) - SEE.uSee.value) * 0.2;
    if (SEE.uSee.value < 0.01) SEE.uSee.value = 0;
  }
  function initShared() {
    MAT = seeThrough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 }));
    AMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
    VMAT_T = seeThrough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 }), [0.16, 6]);
    VMAT_G = seeThrough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), [0.12, 0.6]);
    // 둥근 것들은 면을 넉넉히 (휴대폰은 조금 덜)
    const S = (hi, lo) => quality.mobile ? lo : hi;
    G = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cyl5: new THREE.CylinderGeometry(1, 1, 1, S(10, 7)), cyl6: new THREE.CylinderGeometry(1, 1, 1, S(12, 8)), cyl8: new THREE.CylinderGeometry(1, 1, 1, S(16, 10)),
      cyl12: new THREE.CylinderGeometry(1, 1, 1, S(20, 14)), cyl20: new THREE.CylinderGeometry(1, 1, 1, S(28, 20)),
      cone4: new THREE.ConeGeometry(1, 1, 4), cone6: new THREE.ConeGeometry(1, 1, S(12, 8)), cone8: new THREE.ConeGeometry(1, 1, S(16, 10)), cone12: new THREE.ConeGeometry(1, 1, S(20, 14)),
      sph: new THREE.SphereGeometry(1, S(20, 14), S(14, 10)), sph16: new THREE.SphereGeometry(1, S(28, 20), S(18, 13)), hemi: new THREE.SphereGeometry(1, S(28, 20), S(10, 7), 0, Math.PI * 2, 0, Math.PI / 2),
      ico: new THREE.IcosahedronGeometry(1, 1), ico1: new THREE.IcosahedronGeometry(1, S(2, 1)), dode: new THREE.DodecahedronGeometry(1, 0), oct: new THREE.OctahedronGeometry(1, 0),
      torus: new THREE.TorusGeometry(1, 0.12, S(10, 7), S(32, 24)), plane: new THREE.PlaneGeometry(1, 1),
    };
    // 작은 부품은 면을 적게: [아주 작을 때(<0.12), 작을 때(<0.4)]
    GLOD.clear();
    const lod = (g, tiny, small) => GLOD.set(g, [tiny, small]);
    lod(G.cyl5, new THREE.CylinderGeometry(1, 1, 1, 5), new THREE.CylinderGeometry(1, 1, 1, 7));
    lod(G.cyl6, new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.CylinderGeometry(1, 1, 1, 8));
    lod(G.cyl8, new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.CylinderGeometry(1, 1, 1, 10));
    lod(G.cyl12, new THREE.CylinderGeometry(1, 1, 1, 8), new THREE.CylinderGeometry(1, 1, 1, 12));
    lod(G.cyl20, new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.CylinderGeometry(1, 1, 1, 16));
    lod(G.cone6, new THREE.ConeGeometry(1, 1, 6), new THREE.ConeGeometry(1, 1, 8));
    lod(G.cone8, new THREE.ConeGeometry(1, 1, 6), new THREE.ConeGeometry(1, 1, 10));
    lod(G.cone12, new THREE.ConeGeometry(1, 1, 8), new THREE.ConeGeometry(1, 1, 12));
    lod(G.sph, new THREE.SphereGeometry(1, 8, 6), new THREE.SphereGeometry(1, 12, 8));
    lod(G.sph16, new THREE.SphereGeometry(1, 10, 7), new THREE.SphereGeometry(1, 16, 10));
    lod(G.hemi, new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2));
    lod(G.ico1, new THREE.IcosahedronGeometry(1, 1), new THREE.IcosahedronGeometry(1, 1));
    lod(G.torus, new THREE.TorusGeometry(1, 0.12, 5, 12), new THREE.TorusGeometry(1, 0.12, 6, 18));
  }
  function prism(len, depth, height) {
    // 지붕: x 방향 용마루, 단면은 삼각형
    const L = len / 2, D = depth / 2, H = height;
    const v = [
      -L, 0, D, L, 0, D, L, H, 0, -L, 0, D, L, H, 0, -L, H, 0,
      L, 0, -D, -L, 0, -D, -L, H, 0, L, 0, -D, -L, H, 0, L, H, 0,
      -L, 0, -D, -L, 0, D, -L, H, 0,
      L, 0, D, L, 0, -D, L, H, 0,
      -L, 0, -D, L, 0, -D, L, 0, D, -L, 0, -D, L, 0, D, -L, 0, D,
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    return g;
  }
  // 울퉁불퉁한 덩어리: 같은 자리 꼭짓점은 같은 만큼 밀어서 틈이 안 생김
  // 방향에 따라 부드럽게 출렁이는 값 (같은 자리 꼭짓점은 같은 값이라 틈이 안 생김)
  function blobNoise(seed, x, y, z) {
    const l = Math.hypot(x, y, z) || 1, a = x / l, b = y / l, c = z / l;
    const p0 = hash(seed, 1, 3) * 6.28, p1 = hash(seed, 2, 3) * 6.28, p2 = hash(seed, 3, 3) * 6.28, p3 = hash(seed, 4, 3) * 6.28;
    return Math.sin(a * 2.3 + b * 1.4 + p0) * 0.45 + Math.sin(b * 2.9 - c * 2.1 + p1) * 0.32 + Math.sin(c * 3.7 + a * 2.6 + p2) * 0.23 + Math.sin((a - b + c) * 5.3 + p3) * 0.12;
  }
  function blob(seed, detail = 1, amp = 0.16, base) {
    const g = base ? base.clone() : new THREE.IcosahedronGeometry(1, Math.max(1, detail));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + blobNoise(seed, x, y, z) * amp * 1.15;
      p.setXYZ(i, x * k, y * k, z * k);
    }
    return g;
  }
  // 높이 따라 바뀌는 칠 (아래는 그늘, 위는 햇빛) + 면마다 살짝 얼룩
  const _gc = new THREE.Color();
  // 부드러운 얼룩 (-1~1): 꼭짓점마다 따로 뽑으면 삼각형 모양 얼룩이 생겨서 공간에 따라 천천히 바뀌게
  const snz = (x, y, z) => Math.sin(x * 1.9 + y * 0.7 + 1.3) * Math.sin(z * 1.7 - y * 1.1 + 0.4) * 0.6 + Math.sin(x * 4.3 - z * 3.1 + y * 2.3) * 0.4;
  function grad(lo, hi, y0, y1, n = 0.07) {
    const A = hex(lo), Z = hex(hi);
    return (x, y, z) => _gc.copy(A).lerp(Z, smooth(y0, y1, y + x * 0.12 - z * 0.08)).multiplyScalar(1 + n * 1.4 * snz(x, y, z));
  }

  // ---------- 텍스처 ----------
  const FONT = '"Black Han Sans","Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // 벽·판에 붙이는 평면은 깊이를 살짝 앞으로 당겨서 Z파이팅이 안 나게
  const DECAL = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
  function texOf(c) { const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.encoding = THREE.sRGBEncoding; return t; }
  function textCanvas(text, o = {}) {
    const size = o.size || 72, pad = o.pad != null ? o.pad : size * 0.4;
    const font = `${o.weight || 400} ${size}px ${o.family || FONT}`;
    const m = canvas(8, 8).getContext('2d'); m.font = font;
    const w = Math.ceil(Math.max(o.minW || 0, m.measureText(text).width + pad * 2)), h = Math.ceil(size * 1.3 + pad * 0.7);
    const c = canvas(w, h), g = c.getContext('2d');
    if (o.bg) { g.fillStyle = o.bg; rr(g, 0, 0, w, h, o.radius != null ? o.radius : size * 0.22); g.fill(); }
    if (o.border) { g.lineWidth = size * 0.08; g.strokeStyle = o.border; rr(g, size * 0.04, size * 0.04, w - size * 0.08, h - size * 0.08, o.radius != null ? o.radius : size * 0.2); g.stroke(); }
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.stroke) { g.lineWidth = size * 0.14; g.strokeStyle = o.stroke; g.lineJoin = 'round'; g.strokeText(text, w / 2, h / 2 + size * 0.04); }
    g.fillStyle = o.fg || '#fff'; g.fillText(text, w / 2, h / 2 + size * 0.04);
    return c;
  }
  function textPlane(text, width, o = {}) {
    const c = textCanvas(text, o), t = texOf(c);
    const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.05, roughness: 0.8,
      emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.glow != null ? o.glow : 0.18, side: o.double ? THREE.DoubleSide : THREE.FrontSide, ...DECAL });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * c.height / c.width), mat);
    return m;
  }
  function poolKey(i) { const k = 'pool:' + i; return ZZAL.has(k) ? k : (ZZAL.poolKeys()[i % Math.max(1, ZZAL.poolKeys().length)] || 'mungtaengi'); }
  function resolveKey(key, seed) {
    if (!key || !key.startsWith('pool:') || /^pool:\d+$/.test(key)) return key;
    const arr = ZZAL.poolUse(key.slice(5));
    return arr.length ? arr[Math.floor(hash(seed | 0, 7, 99) * arr.length)] : 'mungtaengi';
  }
  function zzalTex(key, w, h, seed) {
    const px = quality.mobile ? 320 : 512;
    const cw = w >= h ? px : Math.round(px * w / h), ch = w >= h ? Math.round(px * h / w) : px;
    const c = canvas(cw, ch), t = texOf(c);
    const draw = () => {
      const g = c.getContext('2d');
      g.clearRect(0, 0, cw, ch);
      ZZAL.drawRect(g, typeof key === 'function' ? key() : resolveKey(key, seed), 0, 0, cw, ch, true);
      t.needsUpdate = true;
    };
    draw(); redraws.push(draw);
    return t;
  }
  function zzalPlane(key, w, h, o = {}) {
    const t = zzalTex(key, w, h, o.seed || 0);
    const mat = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: o.glow != null ? o.glow : 0.32, roughness: 0.55,
      side: o.double ? THREE.DoubleSide : THREE.FrontSide, ...DECAL });
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  }
  function faceTex(key, size = 256) {
    const c = canvas(size, size), t = texOf(c);
    const draw = () => {
      const g = c.getContext('2d');
      g.clearRect(0, 0, size, size);
      ZZAL.drawHead(g, key, size / 2, size / 2, size / 2 - 6, { hi: true, border: size * 0.035, ring: '#ffffff', noCrown: true });
      t.needsUpdate = true;
    };
    draw(); redraws.push(draw);
    return t;
  }
  function glowTexture() {
    const c = canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return texOf(c);
  }

  // ---------- 소품 정의 (인스턴싱) ----------
  const PD = {};
  function defineProps() {
    // lv: 0 = 휴대폰, 1 = 보통, 2 = 가까이 있을 때 (LOD)
    const LV = quality.mobile ? 0 : 1;
    const cylL = (lv) => (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, Math.round(s * [1.4, 2, 3][lv]));
    const cyl = cylL(LV);
    const DL = lv => [1, 2, 3][lv], DS = lv => [1, 1, 2][lv];
    // 활엽수: 뿌리 쪽이 퍼진 줄기 + 가지 + 울퉁불퉁한 잎 덩어리 (아래는 짙고 위는 연둣빛)
    const bark = grad('#3f2a1b', '#7a5233', 0, 2.6, 0.05);
    const leafA = grad('#24602a', '#86cf5e', 2.3, 5.4), leafB = grad('#1c5225', '#62ad4a', 3.0, 7.6);
    const treeA = lv => { const cyl = cylL(lv); return B().add(cyl(0.16, 0.3, 2.7, 7), bark, 0, 1.35, 0).add(cyl(0.3, 0.52, 0.4, 7), '#4a3121', 0, 0.2, 0)
      .add(cyl(0.05, 0.1, 1.3, 5), '#6b4628', 0.45, 2.45, 0.1, 0.2, 0, -0.85).add(cyl(0.05, 0.09, 1.1, 5), '#6b4628', -0.42, 2.6, -0.15, -0.2, 0, 0.9)
      .addM(blob(1, DL(lv), 0.13), leafA, mat4(0, 3.55, 0, 0, 0, 0, 1.75, 1.42, 1.75))
      .addM(blob(2, DS(lv), 0.15), leafA, mat4(0.98, 3.35, 0.38, 0.4, 0.3, 0, 1.08, 0.95, 1.08))
      .addM(blob(3, DS(lv), 0.15), leafA, mat4(-0.88, 3.55, -0.42, 0, 0.5, 0.2, 1.12, 0.98, 1.08))
      .addM(blob(4, DS(lv), 0.2), leafA, mat4(0.15, 4.65, -0.12, 0.3, 0, 0, 1.05, 0.85, 1.0)).geo(); };
    PD.tree = { geo: treeA(LV), hi: quality.mobile ? null : () => treeA(2), col: 0.42, shadow: true, h: 5.5, sway: true };
    const treeB = lv => { const cyl = cylL(lv); return B().add(cyl(0.2, 0.4, 3.6, 7), bark, 0, 1.8, 0).add(cyl(0.4, 0.66, 0.5, 7), '#43301f', 0, 0.25, 0)
      .add(cyl(0.07, 0.13, 1.6, 5), '#5e3f24', 0.6, 3.3, 0.2, 0.25, 0, -0.9).add(cyl(0.06, 0.12, 1.5, 5), '#5e3f24', -0.55, 3.5, -0.25, -0.3, 0, 0.95)
      .addM(blob(5, DL(lv), 0.13), leafB, mat4(0, 4.6, 0, 0.3, 0, 0, 2.25, 1.95, 2.25))
      .addM(blob(6, DS(lv), 0.15), leafB, mat4(1.15, 5.3, 0.45, 0, 0.6, 0, 1.45, 1.3, 1.45))
      .addM(blob(7, DS(lv), 0.15), leafB, mat4(-1.05, 5.05, -0.55, 0.5, 0, 0, 1.45, 1.25, 1.4))
      .addM(blob(8, DS(lv), 0.2), leafB, mat4(0.1, 6.35, -0.2, 0, 0.2, 0.3, 1.25, 1.05, 1.2)).geo(); };
    PD.tree2 = { geo: treeB(LV), hi: quality.mobile ? null : () => treeB(2), col: 0.5, shadow: true, h: 7.5, sway: true };
    // 침엽수: 아래로 처진 층층 잎 (층마다 살짝 비틀림)
    const pine = (snow, lv = LV) => {
      const cyl = cylL(lv), cs = [12, 18, 28][lv], ch = [3, 3, 5][lv];
      const b = B().add(cyl(0.12, 0.24, 1.6, 6), bark, 0, 0.8, 0);
      const needle = grad('#183f2e', '#4d9466', 0.8, 4.8);
      [[1.75, 1.7, 1.45], [1.42, 1.55, 2.35], [1.08, 1.4, 3.2], [0.7, 1.2, 4.0]].forEach(([r, h, y], k) => {
        b.addM(blob(20 + k + (snow ? 9 : 0), 0, 0.1, new THREE.ConeGeometry(1, 1, cs, ch)), needle, mat4(0, y, 0, 0, k * 0.45, 0, r, h, r));
        if (snow) b.addM(blob(40 + k, 0, 0.12, new THREE.ConeGeometry(1, 1, cs, ch)), '#f4f8fc', mat4(0, y + h * 0.2, 0, 0, k * 0.45 + 0.17, 0, r * 0.66, h * 0.6, r * 0.66));
      });
      return b.geo();
    };
    PD.pine = { geo: pine(false), hi: quality.mobile ? null : () => pine(false, 2), col: 0.38, shadow: true, h: 5, sway: true };
    PD.snowpine = { geo: pine(true), hi: quality.mobile ? null : () => pine(true, 2), col: 0.38, shadow: true, h: 5, sway: true };
    // ---- 해변 · 사막 · 늪 식물 ----
    const UPV = new THREE.Vector3(0, 1, 0), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    // p0 → p1 마디 (가지 · 굽은 줄기)
    const seg = (b, col, p0, p1, r0, r1, sg = 7) => {
      const d = new THREE.Vector3().subVectors(p1, p0), L = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(UPV, d.multiplyScalar(1 / L));
      b.addM(new THREE.CylinderGeometry(r1, r0, 1, sg, 1), col, new THREE.Matrix4().compose(p0.clone().add(p1).multiplyScalar(0.5), q, V3(1, L, 1)));
    };
    // 양면 잎 조각: 위 겹은 위를 보고 아래 겹은 아래를 봄 (얇게 띄움)
    const twoSided = (tris, gap) => {
      const P = [];
      for (const [a, b, c] of tris) {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const up = (uz * vx - ux * vz) >= 0;
        const T = up ? [a, b, c] : [a, c, b];
        for (const v of T) P.push(v[0], v[1], v[2]);
        for (const v of [T[0], T[2], T[1]]) P.push(v[0], v[1] - gap, v[2]);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); return g;
    };
    // 야자 잎: 가운데 잎맥 양쪽으로 처지고 가장자리는 톱니 (잎끝으로 갈수록 휘어 내려감)
    const frondGeo = (len, wid, n, seed) => {
      const ring = [], tris = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = t * len, y = len * (0.3 * t - 0.66 * t * t);
        let w = t < 0.13 ? wid * 0.06 : wid * Math.sin(Math.PI * Math.min(1, (t - 0.08) / 0.92));
        if (i % 2 && t > 0.15 && t < 0.97) w *= 0.42 + hash(i, seed, 5) * 0.12;
        const dr = w * (0.45 + t * 0.55), tw = Math.sin(t * 3 + seed) * 0.04 * t;
        ring.push([[x, y - dr, -w + tw], [x, y + 0.025, tw], [x, y - dr, w + tw]]);
      }
      for (let i = 0; i < n; i++) {
        const A = ring[i], Z = ring[i + 1];
        tris.push([A[1], A[0], Z[0]], [A[1], Z[0], Z[1]], [A[1], Z[2], A[2]], [A[1], Z[1], Z[2]]);
      }
      return twoSided(tris, 0.022);
    };
    const palmG = lv => {
      const b = B({ zfix: false }), H = 6.3, bend = 1.3, N = [7, 10, 13][lv], sg = [7, 10, 14][lv];
      const P = t => V3(bend * t * t, t * H, 0);
      for (let k = 0; k < N; k++) {
        const t0 = k / N, t1 = (k + 1) / N, r = 0.25 - 0.1 * t0;
        seg(b, k % 2 ? '#8a6942' : '#a37d50', P(t0), P(Math.min(1, t1 + 0.015)), r * 0.84, r, sg);
      }
      b.add(cylL(lv)(0.27, 0.42, 0.4, 8), '#7a5a38', 0, 0.14, 0);
      const top = P(1);
      b.add(G.sph, '#6f8a3a', top.x, top.y - 0.08, 0, 0, 0, 0, 0.3, 0.26, 0.3);
      [[0.24, -0.26, 0.1], [-0.12, -0.32, 0.2], [0.06, -0.3, -0.25], [-0.22, -0.24, -0.1]].forEach(([dx, dy, dz], k) =>
        b.add(G.sph, k % 2 ? '#5b3d22' : '#7d8a2e', top.x + dx, top.y + dy, dz, 0, 0, 0, 0.17, 0.19, 0.17));
      const LA = hex('#2a7a3c'), LB = hex('#9bd06a'), fn = [8, 12, 16][lv];
      const leaf = (x, y, z) => _gc.copy(LA).lerp(LB, smooth(0.2, 3.6, Math.hypot(x - top.x, z) + (y - top.y) * 0.3)).multiplyScalar(1 + 0.08 * snz(x * 2, y, z * 2));
      for (let k = 0; k < 11; k++) {
        const a = k / 11 * Math.PI * 2 + hash(k, 7, 3) * 0.35, up = k % 2 ? 0.62 : 0.15, L = 2.8 + hash(k, 3, 9) * 1.0;
        b.addM(frondGeo(L, 0.46, fn, k), leaf, mat4(top.x, top.y + 0.04, 0, 0, a, up, 1, 1, 1), null, 55);
      }
      for (let k = 0; k < 3; k++) b.addM(frondGeo(2.1, 0.32, fn, k + 20), grad('#6e5a32', '#a8935a', top.y - 2, top.y), mat4(top.x, top.y - 0.12, 0, 0, k * 2.1 + 0.5, -1.15, 1, 1, 1), null, 55);
      return b.geo();
    };
    PD.palm = { geo: palmG(LV), hi: quality.mobile ? null : () => palmG(2), col: 0.32, shadow: true, h: 7, sway: true };
    // 선인장: 세로 골이 진 기둥 (꼭대기 · 밑동은 둥글게)
    const ribLathe = (r, h, ribs, depth, rs, hs, round0) => {
      const pts = [], cn = 5, y0 = round0 ? r : 0;
      if (round0) for (let k = 0; k <= cn; k++) { const a = -Math.PI / 2 + k / cn * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * r), r + Math.sin(a) * r)); }
      else pts.push(new THREE.Vector2(r * 1.05, -0.05));
      for (let k = 1; k <= hs; k++) pts.push(new THREE.Vector2(r, y0 + (h - r - y0) * k / hs));
      for (let k = 1; k <= cn; k++) { const a = k / cn * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * r), h - r + Math.sin(a) * r)); }
      const g = new THREE.LatheGeometry(pts, rs), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), f = 1 + depth * Math.cos(Math.atan2(x, z) * ribs); p.setX(i, x * f); p.setZ(i, z * f); }
      return g;
    };
    const cactusCol = grad('#2b6a33', '#5fae55', 0, 3.2, 0.06);
    const cactusG = lv => {
      const rs = [24, 36, 48][lv], ra = [18, 27, 36][lv], hs = [3, 5, 7][lv];
      const b = B().addM(ribLathe(0.34, 3.4, 12, 0.075, rs, hs), cactusCol, mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
      const arm = (side, y, len, up, rot) => {
        b.addM(ribLathe(0.17, len + 0.34, 9, 0.07, ra, 2, true), cactusCol, mat4(side * 0.16, y, 0, rot, 0, -side * Math.PI / 2, 1, 1, 1));
        const ex = side * (0.16 + len + 0.17);
        b.addM(ribLathe(0.2, up, 9, 0.07, ra, hs, true), cactusCol, mat4(ex, y - 0.2, -Math.sin(rot) * (len + 0.17), 0, 0, 0, 1, 1, 1));
      };
      arm(1, 1.3, 0.5, 1.55, 0); arm(-1, 1.85, 0.42, 1.2, 0.35);
      [[0, 3.38, 0.08, '#ff8fb1'], [0.13, 3.31, -0.06, '#ffe3ec'], [-0.1, 3.33, -0.07, '#ffd43b']].forEach(([x, y, z, c]) => b.add(G.sph, c, x, y, z, 0, 0, 0, 0.07, 0.05, 0.07));
      return b.geo();
    };
    PD.cactus = { geo: cactusG(LV), hi: quality.mobile ? null : () => cactusG(2), col: 0.4, shadow: true, h: 3.5 };
    // 통 선인장: 둥근 통에 골이 깊고 꼭대기에 꽃
    const barrelG = lv => {
      const rs = [24, 36, 48][lv], pts = [];
      pts.push(new THREE.Vector2(0.002, -0.12), new THREE.Vector2(0.4, -0.12));
      for (let k = 0; k <= 10; k++) { const a = -0.3 + k / 10 * (Math.PI / 2 + 0.3); pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * 0.48), (Math.sin(a) + 0.12) * 0.64)); }
      const g = new THREE.LatheGeometry(pts, rs), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), f = 1 + 0.11 * Math.cos(Math.atan2(x, z) * 14); p.setX(i, x * f); p.setZ(i, z * f); }
      const b = B().addM(g, grad('#2f6e3a', '#6cb35e', 0, 0.8, 0.05), mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; b.add(G.sph, k % 2 ? '#ffd43b' : '#ff922b', Math.cos(a) * 0.13, 0.76, Math.sin(a) * 0.13, 0, 0, 0, 0.07, 0.05, 0.07); }
      return b.add(G.sph, '#e8590c', 0, 0.79, 0, 0, 0, 0, 0.06, 0.04, 0.06).geo();
    };
    PD.cactus2 = { geo: barrelG(LV), col: 0.45, shadow: true, h: 1 };
    // 부채 선인장: 납작한 잎 판이 겹겹이 + 빨간 열매
    const opuntiaG = () => {
      const b = B(), pad = (x, y, z, rz, s) => b.addM(blob(60 + Math.round(x * 10), 1, 0.06), cactusCol, mat4(x, y, z, 0, 0.2 * s, rz, 0.34 * s, 0.44 * s, 0.09 * s));
      pad(0, 0.42, 0, 0, 1.1); pad(-0.32, 1.05, 0.02, 0.45, 0.95); pad(0.3, 1.0, -0.03, -0.4, 0.95); pad(-0.5, 1.6, 0.0, 0.2, 0.8); pad(0.42, 1.55, 0.04, -0.1, 0.75);
      [[-0.52, 2.0, 0], [-0.62, 1.94, 0.04], [0.45, 1.92, 0.05], [0.3, 1.38, 0.08]].forEach(([x, y, z]) => b.add(G.sph, '#c2255c', x, y, z, 0, 0, 0, 0.07, 0.09, 0.07));
      return b.geo();
    };
    PD.opuntia = { geo: opuntiaG(), col: 0.45, shadow: true, h: 2.2 };
    // 늪 고목: 굽은 줄기 · 갈라진 가지 · 드러난 뿌리 · 축 늘어진 이끼
    const deadG = lv => {
      const b = B({ zfix: false }), sg = [6, 8, 11][lv];
      const bk = grad('#352a20', '#5e4b38', 0, 4.2, 0.1), moss = grad('#55603f', '#93a273', 1.5, 3.6, 0.08);
      const T = [V3(0, -0.1, 0), V3(0.16, 1.3, 0.05), V3(-0.1, 2.4, 0.14), V3(0.14, 3.35, -0.04), V3(0.02, 4.1, 0.12)], R = [0.38, 0.27, 0.2, 0.13, 0.05];
      for (let k = 0; k < 4; k++) { seg(b, bk, T[k], T[k + 1], R[k], R[k + 1], sg); if (k) b.add(G.sph, bk, T[k].x, T[k].y, T[k].z, 0, 0, 0, R[k] * 1.02, R[k] * 1.02, R[k] * 1.02); }
      for (let k = 0; k < 5; k++) { const a = k * 1.27 + 0.3; seg(b, bk, V3(Math.cos(a) * 0.1, 0.5, Math.sin(a) * 0.1), V3(Math.cos(a) * 0.85, -0.12, Math.sin(a) * 0.85), 0.16, 0.05, sg); }
      const tips = [];
      const limb = (p0, dir, len, r0, depth) => {
        const p1 = p0.clone().add(dir.clone().normalize().multiplyScalar(len));
        seg(b, bk, p0, p1, r0, r0 * 0.5, Math.max(5, sg - 2));
        if (depth > 0) {
          const side = V3(-dir.z, 0, dir.x).normalize();
          limb(p1, dir.clone().normalize().add(side.clone().multiplyScalar(0.7)).add(V3(0, 0.35, 0)), len * 0.6, r0 * 0.5, depth - 1);
          limb(p1, dir.clone().normalize().add(side.multiplyScalar(-0.6)).add(V3(0, -0.15, 0)), len * 0.55, r0 * 0.45, depth - 1);
        } else tips.push(p1);
        return p1;
      };
      limb(V3(0.05, 2.0, 0.1), V3(-1, 0.75, 0.2), 1.3, 0.11, 1);
      limb(V3(0.1, 2.85, 0.0), V3(0.9, 0.6, -0.35), 1.1, 0.09, 1);
      limb(V3(0.06, 3.5, 0.0), V3(-0.2, 0.7, -1), 0.9, 0.07, 1);
      // 가지 끝마다 가늘게 늘어진 이끼 가닥 3~4개
      tips.forEach((p, k) => { for (let j = 0; j < 4; j++) { const L = 0.55 + hash(k, j, 7) * 0.75, a = j * 1.9 + k, o = 0.06 + j * 0.03;
        b.addM(new THREE.ConeGeometry(0.045, L, 5, 3), moss, mat4(p.x + Math.cos(a) * o, p.y - L / 2 + 0.02, p.z + Math.sin(a) * o, Math.PI, a, 0, 1, 1, 1)); } });
      return b.geo();
    };
    PD.deadtree = { geo: deadG(LV), hi: quality.mobile ? null : () => deadG(2), col: 0.35, shadow: true, h: 4.4, sway: true };
    // 갈대 · 부들: 물가에 무더기로
    const reedG = () => {
      const b = B({ ao: false, zfix: false }), Rr = rng(77);
      for (let k = 0; k < 10; k++) {
        const a = Rr() * 6.28, d = Rr() * 0.32, h = 1.0 + Rr() * 0.9, lx = (Rr() - 0.5) * 0.35, lz = (Rr() - 0.5) * 0.35;
        b.add(G.cone4, k % 2 ? '#5f8f3a' : '#86ad52', Math.cos(a) * d, h / 2, Math.sin(a) * d, lx, a, lz, 0.05, h, 0.016);
      }
      for (let k = 0; k < 4; k++) {
        const a = k * 1.6 + 0.4, d = 0.18, h = 1.5 + k * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d;
        b.add(G.cyl5, '#6d7f3a', x, h / 2, z, 0, 0, 0, 0.014, h, 0.014).add(G.cyl8, '#6b4324', x, h - 0.12, z, 0, 0, 0, 0.05, 0.3, 0.05).add(G.cyl5, '#8a7a4a', x, h + 0.08, z, 0, 0, 0, 0.008, 0.16, 0.008);
      }
      return b.geo();
    };
    PD.reed = { geo: reedG(), shadow: false, h: 2, far: 120, sway: 'grass' };
    // 해변 조개 · 불가사리
    const shellG = () => {
      const b = B({ ao: false });
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; b.add(G.cone6, '#f08c5a', Math.cos(a) * 0.12, 0.03, Math.sin(a) * 0.12, 0, -a, -Math.PI / 2, 0.06, 0.24, 0.035); }
      b.add(G.sph, '#e8794a', 0, 0.03, 0, 0, 0, 0, 0.08, 0.035, 0.08);
      b.add(G.hemi, '#f6e6d4', 0.45, 0, 0.2, 0, 0.6, 0, 0.13, 0.06, 0.11).add(G.hemi, '#efd2c0', -0.3, 0, -0.35, 0, 2.1, 0, 0.1, 0.05, 0.09)
        .add(G.cone8, '#e9d3b4', 0.1, 0.05, -0.5, Math.PI / 2, 0.4, 0, 0.06, 0.16, 0.06);
      return b.geo();
    };
    PD.shell = { geo: shellG(), shadow: false, h: 0.2, far: 70 };
    // 떠밀려 온 나무: 하얗게 바랜 통나무
    const driftG = () => {
      const b = B({ zfix: false }), c = grad('#9c8a70', '#d8cbb2', 0, 0.6, 0.1);
      seg(b, c, V3(-1.3, 0.2, 0), V3(0.2, 0.26, 0.1), 0.2, 0.17, 9); seg(b, c, V3(0.2, 0.26, 0.1), V3(1.3, 0.18, -0.08), 0.17, 0.1, 9);
      seg(b, c, V3(-0.4, 0.3, 0.05), V3(-0.1, 0.7, 0.4), 0.08, 0.03, 6); seg(b, c, V3(0.5, 0.26, 0.05), V3(0.9, 0.48, -0.4), 0.07, 0.03, 6);
      b.add(G.sph, '#8a785e', -1.3, 0.2, 0, 0, 0, Math.PI / 2, 0.2, 0.06, 0.2);
      return b.geo();
    };
    PD.drift = { geo: driftG(), col: 0.3, shadow: true, h: 0.8 };
    // 바위: 깎인 면 + 윗면 이끼
    const MOSS = hex('#738f4c');
    const stone = (lo, hi, top) => { const gfn = grad(lo, hi, 0, top, 0.1); return (x, y, z) => { const c = gfn(x, y, z); return y > top * 0.6 ? c.lerp(MOSS, smooth(top * 0.6, top * 0.95, y + (snz(x * 1.5, 0, z * 1.5) * 0.5 + 0.5) * 0.25) * 0.65) : c; }; };
    const rockG = lv => B().addM(blob(30, DL(lv), 0.22), stone('#62656c', '#a6a9b0', 0.75), mat4(0, 0.3, 0, 0.3, 0.2, 0, 1.15, 0.62, 1.0))
      .addM(blob(31, DS(lv), 0.25), stone('#6a6d74', '#a9acb3', 0.5), mat4(0.78, 0.2, 0.38, 0, 0.7, 0.4, 0.5, 0.38, 0.5)).geo();
    PD.rock = { geo: rockG(LV), hi: quality.mobile ? null : () => rockG(2), col: 1.05, shadow: true, h: 1.5 };
    const boulderG = lv => B().addM(blob(32, DL(lv), 0.2), stone('#5b5e65', '#9a9da4', 2.2), mat4(0, 0.85, 0, 0.2, 0.5, 0.1, 2.0, 1.45, 1.8))
      .addM(blob(33, DS(lv), 0.22), stone('#63666d', '#a0a3aa', 1.0), mat4(1.5, 0.35, 0.9, 0.3, 0, 0, 0.8, 0.6, 0.75)).geo();
    PD.boulder = { geo: boulderG(LV), hi: quality.mobile ? null : () => boulderG(2), col: 1.9, shadow: true, h: 2.5 };
    const bushC = grad('#2a6e2a', '#7cc45a', 0.05, 1.1);
    const bushG = lv => { const bush = B().addM(blob(11, DL(lv), 0.18), bushC, mat4(0, 0.5, 0, 0, 0, 0, 0.98, 0.72, 0.98)).addM(blob(12, DS(lv), 0.2), bushC, mat4(0.62, 0.38, 0.26, 0.4, 0, 0, 0.64, 0.52, 0.64))
      .addM(blob(13, DS(lv), 0.22), bushC, mat4(-0.55, 0.34, -0.3, 0, 0.3, 0, 0.56, 0.46, 0.56));
    [[0.3, 0.95, 0.5], [-0.45, 0.8, 0.35], [0.75, 0.7, -0.15], [-0.1, 0.75, -0.7], [0.5, 0.55, 0.75]].forEach(([bx, by, bz]) => bush.add(G.sph, '#e8434f', bx, by, bz, 0, 0, 0, 0.07, 0.07, 0.07));
    return bush.geo(); };
    PD.bush = { geo: bushG(LV), hi: quality.mobile ? null : () => bushG(2), shadow: true, h: 1.2, sway: true };
    const mush = B().add(cyl(0.2, 0.26, 1.2, 8), '#f3ead8', 0, 0.6, 0).add(G.hemi, '#e03131', 0, 1.1, 0, 0, 0, 0, 0.85, 0.6, 0.85);
    for (let k = 0; k < 6; k++) { const a = k * 1.1; mush.add(G.sph, '#ffffff', Math.cos(a) * 0.5, 1.45 + (k % 2) * 0.05, Math.sin(a) * 0.5, 0, 0, 0, 0.1, 0.06, 0.1); }
    PD.mushroom = { geo: mush.geo(), col: 0.4, shadow: true, h: 2 };
    PD.snowman = { geo: B().add(G.sph, '#ffffff', 0, 0.72, 0, 0, 0, 0, 0.75, 0.72, 0.75).add(G.sph, '#ffffff', 0, 1.68, 0, 0, 0, 0, 0.5, 0.5, 0.5)
      .add(G.cone6, '#ff8c2b', 0, 1.7, 0.6, Math.PI / 2, 0, 0, 0.09, 0.45, 0.09).add(G.sph, '#222', 0.17, 1.85, 0.42, 0, 0, 0, 0.06, 0.06, 0.06)
      .add(G.sph, '#222', -0.17, 1.85, 0.42, 0, 0, 0, 0.06, 0.06, 0.06).add(G.cyl12, '#222', 0, 2.25, 0, 0, 0, 0.1, 0.34, 0.42, 0.34)
      .add(G.cyl12, '#222', 0, 2.05, 0, 0, 0, 0.1, 0.5, 0.05, 0.5).add(G.box, '#c92a2a', 0, 1.3, 0, 0, 0, 0, 0.9, 0.14, 0.9).geo(), col: 0.6, shadow: true, h: 2.6 };
    PD.noserock = { geo: noseGeo('#e2ad8b', '#5a2e22', 1), col: 1.2, shadow: true, h: 3 };
    // 풀 무더기: 살짝 휘어서 끝이 뾰족한 잎 6장 (앞뒤 양면)
    const tuftG = () => {
      const tris = [], Rt = rng(31), GA = hex('#3f8a35'), GB = hex('#8fd166');
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2 + Rt() * 0.6, d = 0.04 + Rt() * 0.07, h = 0.34 + Rt() * 0.3, w = 0.035 + Rt() * 0.02, bend = 0.12 + Rt() * 0.14;
        const ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca;
        const P = (t, side) => { const r = d + bend * t * t, ww = w * (1 - t) * side; return [ca * r + px * ww, h * t * (1 - 0.15 * t), sa * r + pz * ww]; };
        const b0 = P(0, -1), b1 = P(0, 1), m0 = P(0.5, -1), m1 = P(0.5, 1), tp = P(1, 0);
        tris.push([b0, b1, m1], [b0, m1, m0], [m0, m1, tp]);
      }
      const P = [];
      for (const [a, b, c] of tris) { for (const v of [a, b, c, a, c, b]) P.push(v[0], v[1], v[2]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
      return B({ ao: false, zfix: false, jitter: false }).addM(g, (x, y, z) => _gc.copy(GA).lerp(GB, smooth(0, 0.55, y)), mat4(0, 0, 0, 0, 0, 0, 1, 1, 1)).geo();
    };
    PD.tuft = { geo: tuftG(), shadow: false, h: 0.6, far: 90, sway: 'grass' };
    PD.flower = { geo: B({ ao: false }).add(G.cyl5, '#4f9a3a', 0, 0.2, 0, 0, 0, 0, 0.02, 0.4, 0.02).add(G.ico, '#ffffff', 0, 0.44, 0, 0, 0, 0, 0.13, 0.09, 0.13)
      .add(G.ico, '#ffe066', 0, 0.48, 0, 0, 0, 0, 0.05, 0.05, 0.05).geo(), shadow: false, h: 0.6, far: 110, sway: 'grass' };
    PD.lily = { geo: B({ ao: false }).add(G.cyl12, '#4f8a2f', 0, 0, 0, 0, 0, 0, 0.6, 0.04, 0.6).add(G.sph, '#f7a8c8', 0.2, 0.08, 0.1, 0, 0, 0, 0.12, 0.08, 0.12).geo(), shadow: false, h: 0.3, far: 140 };
    PD.crystal = { geo: B().add(G.oct, '#bfe6ff', 0, 0.9, 0, 0, 0.3, 0.1, 0.38, 1.1, 0.38).add(G.oct, '#d6f0ff', 0.4, 0.5, 0.2, 0, 0, -0.4, 0.22, 0.6, 0.22).geo(), col: 0.4, shadow: true, h: 2 };
    PD.dune = { geo: B({ ao: false }).add(G.sph, '#d9bc78', 0, -0.2, 0, 0, 0, 0, 1.4, 0.5, 0.9).geo(), shadow: false, h: 0.5 };
    // 충돌 반지름을 몸 높이 단면에 맞춤 (잎·가지는 살짝 스쳐도 되게 조금 작게)
    for (const d of Object.values(PD)) {
      if (!d.col) continue;
      let rr = 0;
      eachTri(d.geo, null, (a, b, c) => sampleTri(a, b, c, 0.1, (x, y, z) => { if (y > SOLID_LO && y < SOLID_HI) rr = Math.max(rr, Math.hypot(x, z)); }));
      d.col = Math.max(d.col, rr * (d.sway ? 0.78 : 0.9));
    }
  }
  function noseGeo(skin, dark, s) {
    return B().add(new THREE.CylinderGeometry(0.42 * s, 0.95 * s, 2.2 * s, 10), skin, 0, 1.25 * s, -0.25 * s, 0.32, 0, 0)
      .add(G.sph16, skin, 0, 0.75 * s, 0.45 * s, 0, 0, 0, 0.95 * s, 0.8 * s, 0.9 * s)
      .add(G.sph16, skin, 0.75 * s, 0.55 * s, 0.15 * s, 0, 0, 0, 0.6 * s, 0.55 * s, 0.6 * s)
      .add(G.sph16, skin, -0.75 * s, 0.55 * s, 0.15 * s, 0, 0, 0, 0.6 * s, 0.55 * s, 0.6 * s)
      .add(G.sph, dark, 0.38 * s, 0.32 * s, 0.85 * s, 0.4, 0, 0, 0.26 * s, 0.14 * s, 0.2 * s)
      .add(G.sph, dark, -0.38 * s, 0.32 * s, 0.85 * s, 0.4, 0, 0, 0.26 * s, 0.14 * s, 0.2 * s).geo();
  }
  const INST = {};
  function plant(type, x, z, ry = 0, s = 1, tint = 1, y = null) {
    (INST[type] || (INST[type] = [])).push([x, y != null ? y : heightAt(x, z) - 0.05, z, ry, s, tint]);
    const d = PD[type];
    if (d && d.col) circle(x, z, d.col * s);
  }
  // 가까운 나무·바위는 면이 많은 모델로 바꿔 그림 (먼 건 가벼운 모델 그대로)
  const LODS = [], ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
  const LOD_CFG = { tree: [46, 40], tree2: [46, 36], pine: [44, 30], snowpine: [44, 24], bush: [30, 30], rock: [34, 24], boulder: [40, 16], palm: [50, 16], cactus: [40, 16], deadtree: [44, 24] };
  function buildInstances() {
    const tc = new THREE.Color();
    for (const [type, list] of Object.entries(INST)) {
      const def = PD[type];
      const L = def.hi && LOD_CFG[type] ? { recs: [], cur: [], curSet: new Set(), r: LOD_CFG[type][0], cap: LOD_CFG[type][1], hi: null } : null;
      const buckets = new Map();
      for (const it of list) {
        const k = Math.floor((it[0] + HALF) / 64) + ',' + Math.floor((it[2] + HALF) / 64);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(it);
      }
      for (const items of buckets.values()) {
        const geo = def.geo.clone();
        const mesh = new THREE.InstancedMesh(geo, def.sway === 'grass' ? VMAT_G : def.sway ? VMAT_T : MAT, items.length);
        let cx = 0, cy = 0, cz = 0;
        items.forEach((it, i) => {
          mesh.setMatrixAt(i, mat4(it[0], it[1], it[2], 0, it[3], 0, it[4], it[4], it[4]));
          const t = it[5];
          if (typeof t === 'number') tc.setRGB(t * (0.96 + (i % 3) * 0.02), t, t * (0.94 + (i % 4) * 0.02)); else tc.set(t);
          mesh.setColorAt(i, tc);
          if (L) { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); L.recs.push({ mesh, i, x: it[0], z: it[2], m, c: tc.clone() }); }
          cx += it[0]; cy += it[1]; cz += it[2];
        });
        cx /= items.length; cy /= items.length; cz /= items.length;
        let r = 0;
        for (const it of items) r = Math.max(r, Math.hypot(it[0] - cx, it[1] - cy, it[2] - cz) + (def.h || 3) * it[4]);
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), r + 2);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.castShadow = !!def.shadow; mesh.receiveShadow = true;
        mesh.userData.ptype = type;
        scene.add(mesh);
        chunks.push({ mesh, x: cx, z: cz, far: (def.far || 250) + r });
      }
      if (L && L.recs.length) {
        L.cap = Math.min(L.cap, L.recs.length);
        const hi = new THREE.InstancedMesh(def.hi(), def.sway === 'grass' ? VMAT_G : def.sway ? VMAT_T : MAT, L.cap);
        for (let k = 0; k < L.cap; k++) hi.setColorAt(k, tc.set('#ffffff'));
        hi.count = 0; hi.frustumCulled = false;
        hi.castShadow = !!def.shadow; hi.receiveShadow = true;
        hi.userData.ptype = type; hi.userData.lodHi = true;
        scene.add(hi); L.hi = hi; LODS.push(L);
      }
    }
  }
  let lodT = 0;
  function updateLOD(dt, cx, cz) {
    lodT -= dt; if (lodT > 0) return; lodT = 0.25;
    for (const L of LODS) {
      const R2 = L.r * L.r, near = [];
      for (const r of L.recs) { const d = (r.x - cx) * (r.x - cx) + (r.z - cz) * (r.z - cz); if (d < R2) near.push([d, r]); }
      near.sort((a, b) => a[0] - b[0]); if (near.length > L.cap) near.length = L.cap;
      const want = new Set(near.map(n => n[1])), dirty = new Set();
      for (const r of L.cur) if (!want.has(r)) { r.mesh.setMatrixAt(r.i, r.m); dirty.add(r.mesh); }
      for (const r of want) if (!L.curSet.has(r)) { r.mesh.setMatrixAt(r.i, ZERO_M); dirty.add(r.mesh); }
      for (const m of dirty) m.instanceMatrix.needsUpdate = true;
      near.forEach(([, r], k) => { L.hi.setMatrixAt(k, r.m); L.hi.setColorAt(k, r.c); });
      L.hi.count = near.length; L.hi.instanceMatrix.needsUpdate = true; L.hi.instanceColor.needsUpdate = true;
      L.cur = [...want]; L.curSet = want;
    }
  }

  // ---------- 건물 ----------
  let winMat, glassMat, lampMat, glowMat, towerMat, neonMats = [];
  const WIN = []; // 창문 조각 (밤에 켜짐)
  const lamps = [];
  function place(obj, x, z, ry = 0, y = null) {
    obj.position.set(x, y != null ? y : heightAt(x, z), z);
    obj.rotation.y = ry;
    scene.add(obj);
    return obj;
  }
  function reserve(x, z, r) { reserved.push([x, z, r]); }
  // 집: 앞면이 +z (ry로 회전)
  const smokes = [];
  function house(x, z, ry, o) {
    const w = o.w || 9, d = o.d || 7, h = o.h || 4.4, rh = o.rh || 3;
    const g = new THREE.Group();
    const y0 = Math.min(heightAt(x - w / 2, z - d / 2), heightAt(x + w / 2, z - d / 2), heightAt(x - w / 2, z + d / 2), heightAt(x + w / 2, z + d / 2), heightAt(x, z));
    pad(x, z + 0, w / 2 + 1.2, d / 2 + 2.4, ry, y0, 4);
    const trim = o.trim || '#7a5838', roofC = hex(o.roof || '#c0504d'), tile = roofC.clone().multiplyScalar(0.78), ridge = roofC.clone().multiplyScalar(0.62);
    const shutter = o.shutter || roofC.clone().lerp(hex('#ffffff'), 0.15);
    const b = B();
    b.add(G.box, '#8f8577', 0, -0.4, 0, 0, 0, 0, w + 0.6, 1.2, d + 0.6);
    b.add(G.box, o.wall || '#f4e3c3', 0, h / 2, 0, 0, 0, 0, w, h, d);
    b.add(G.box, '#a2988a', 0, 0.3, 0, 0, 0, 0, w + 0.12, 0.6, d + 0.12);                       // 돌 밑단
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(G.box, trim, cx * (w / 2 - 0.08), h / 2, cz * (d / 2 - 0.08), 0, 0, 0, 0.3, h, 0.3); // 모서리 기둥
    b.add(G.box, trim, 0, h * 0.52, 0, 0, 0, 0, w + 0.08, 0.16, d + 0.08);                       // 가운데 띠
    // 지붕: 기와 줄 + 용마루
    const D = (d + 1) / 2, sa = Math.atan2(rh, D), sl = Math.hypot(rh, D);
    b.addM(prism(w + 0.9, d + 1.0, rh), roofC, mat4(0, h, 0, 0, 0, 0, 1, 1, 1));
    for (let k = 0; k < 5; k++) {
      const t = 0.1 + k * 0.19;
      b.add(G.box, tile, 0, h + rh * t + 0.05, D * (1 - t), sa, 0, 0, w + 1.0, 0.09, sl * 0.15);
      b.add(G.box, tile, 0, h + rh * t + 0.05, -D * (1 - t), -sa, 0, 0, w + 1.0, 0.09, sl * 0.15);
    }
    b.add(G.box, ridge, 0, h + rh + 0.04, 0, 0, 0, 0, w + 1.05, 0.22, 0.42);
    b.add(G.box, trim, 0, h, 0, 0, 0, 0, w + 0.2, 0.25, d + 0.2);
    // 박공 둥근 창
    for (const sx of [-1, 1]) b.add(G.cyl12, '#5b3a1c', sx * (w / 2 + 0.47), h + rh * 0.38, 0, 0, 0, Math.PI / 2, 0.42, 0.08, 0.42);
    // 문 · 문틀 · 차양 · 계단
    b.add(G.box, trim, 0, 1.25, d / 2 + 0.02, 0, 0, 0, 1.75, 2.6, 0.1);
    b.add(G.box, '#6b4226', 0, 1.15, d / 2 + 0.06, 0, 0, 0, 1.4, 2.3, 0.12);
    b.add(G.box, '#5a361e', -0.35, 1.15, d / 2 + 0.13, 0, 0, 0, 0.06, 2.1, 0.04).add(G.box, '#5a361e', 0.35, 1.15, d / 2 + 0.13, 0, 0, 0, 0.06, 2.1, 0.04);
    b.add(G.box, '#e7c06a', 0.45, 1.1, d / 2 + 0.15, 0, 0, 0, 0.12, 0.12, 0.06);
    b.add(G.box, tile, 0, 2.78, d / 2 + 0.5, 0.32, 0, 0, 2.2, 0.1, 1.05);
    b.add(G.box, trim, -0.95, 2.4, d / 2 + 0.38, -0.56, 0, 0, 0.08, 0.08, 0.88).add(G.box, trim, 0.95, 2.4, d / 2 + 0.38, -0.56, 0, 0, 0.08, 0.08, 0.88);
    b.add(G.box, '#bba68a', 0, 0.08, d / 2 + 0.75, 0, 0, 0, 2.2, 0.16, 1.2).add(G.box, '#c9b598', 0, 0.22, d / 2 + 0.42, 0, 0, 0, 1.9, 0.14, 0.6);
    // 창: 창살 · 덧문 · 앞창 화분
    const wins = [[-w * 0.3, 2.3, d / 2 + 0.03, 0, 1], [w * 0.3, 2.3, d / 2 + 0.03, 0, 1], [-w / 2 - 0.03, 2.3, 0, Math.PI / 2, 0], [w / 2 + 0.03, 2.3, 0, Math.PI / 2, 0],
      [-w * 0.25, 2.3, -d / 2 - 0.03, 0, 0], [w * 0.25, 2.3, -d / 2 - 0.03, 0, 0]];
    const fcol = ['#ff6b8a', '#ffd43b', '#ffffff', '#b197fc', '#ff922b'];
    wins.forEach(([wx, wy, wz, wr, front], k) => {
      const ox = wr ? Math.sign(wx) * 0.07 : 0, oz = wr ? 0 : Math.sign(wz) * 0.07;
      b.add(G.box, '#5b3a1c', wx + ox, wy, wz + oz, 0, wr, 0, 0.06, 1.1, 0.05).add(G.box, '#5b3a1c', wx + ox, wy, wz + oz, 0, wr, 0, 1.3, 0.06, 0.05);
      b.add(G.box, trim, wx + ox * 0.5, wy + 0.62, wz + oz * 0.5, 0, wr, 0, 1.55, 0.12, 0.12);
      b.add(G.box, '#6b4a2b', wx, wy - 0.62, wz + (wr ? 0 : 0.06 * Math.sign(wz)), 0, wr, 0, 1.5, 0.12, 0.2);
      if (front) {
        for (const sd of [-1, 1]) b.add(G.box, shutter, wx + sd * 0.95, wy, wz + 0.06, 0, 0, sd * 0.02, 0.5, 1.2, 0.06);
        b.add(G.box, '#7a4a2a', wx, wy - 0.82, wz + 0.22, 0, 0, 0, 1.35, 0.3, 0.34);
        for (let f = 0; f < 5; f++) b.add(G.ico, fcol[(f + k) % 5], wx - 0.5 + f * 0.25, wy - 0.6, wz + 0.24 + (f % 2) * 0.06, f, f, 0, 0.13, 0.11, 0.13);
      }
    });
    if (o.chimney) {
      b.add(G.box, '#8a6f5a', w * 0.28, h + rh * 0.7, -d * 0.15, 0, 0, 0, 0.7, 1.8, 0.7).add(G.box, '#6e584a', w * 0.28, h + rh * 0.7 + 0.95, -d * 0.15, 0, 0, 0, 0.86, 0.16, 0.86);
    }
    g.add(b.mesh());
    const wb = B({ ao: false, jitter: false });
    for (const [wx, wy, wz, wr] of wins) wb.add(G.box, '#ffffff', wx, wy, wz, 0, wr, 0, 1.3, 1.1, 0.08);
    g.add(new THREE.Mesh(wb.geo(), winMat));
    // 문 옆 벽등 (밤에 켜짐)
    for (const sd of [-1, 1]) {
      const sc = new THREE.Mesh(G.box, lampMat); sc.scale.set(0.2, 0.3, 0.2); sc.position.set(sd * 1.15, 2.1, d / 2 + 0.16); g.add(sc);
      const gl = new THREE.Sprite(glowMat); gl.scale.set(1.5, 1.5, 1); gl.position.set(sd * 1.15, 2.1, d / 2 + 0.3); g.add(gl);
      lamps.push({ x, z, glow: gl });
    }
    // 굴뚝 연기
    if (o.chimney) {
      const puffs = [];
      for (let k = 0; k < 4; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: '#e9ecef', transparent: true, depthWrite: false, opacity: 0 }));
        sp.position.set(w * 0.28, h + rh * 0.7 + 1.1, -d * 0.15); g.add(sp); puffs.push(sp);
      }
      smokes.push({ puffs, bx: w * 0.28, by: h + rh * 0.7 + 1.1, bz: -d * 0.15, ph: hash(x | 0, z | 0, 3) * 4 });
    }
    // 간판
    if (o.key) {
      const sz = o.signSize || [2.6, 2];
      const fr = B().add(G.box, '#5b3a1c', 0, 0, 0, 0, 0, 0, sz[0] + 0.3, sz[1] + 0.3, 0.15).add(G.box, '#c59a3e', 0, 0, 0.02, 0, 0, 0, sz[0] + 0.14, sz[1] + 0.14, 0.14).mesh();
      fr.position.set(0, h - 0.2 + (o.signY || 0), d / 2 + 0.12);
      g.add(fr);
      const zp = zzalPlane(o.key, sz[0], sz[1], { seed: x * 7 + z });
      zp.position.set(0, h - 0.2 + (o.signY || 0), d / 2 + 0.21);
      g.add(zp);
    }
    if (o.text) {
      const tp = textPlane(o.text, Math.min(w * 0.9, 1.0 + o.text.length * 0.75), { bg: o.textBg || 'rgba(40,26,14,.9)', fg: '#fff3d6', size: 80, glow: 0.35, border: '#e9c46a' });
      tp.position.set(0, h + rh * 0.42, d / 2 + 0.55);
      tp.rotation.x = -0.12;
      g.add(tp);
    }
    place(g, x, z, ry, y0);
    // 충돌 (90도 단위 회전만)
    const rot = Math.round(ry / (Math.PI / 2)) % 2 !== 0;
    box(x, z, rot ? d : w, rot ? w : d);
    reserve(x, z, Math.max(w, d) * 0.75 + 2);
    return g;
  }
  let _smokeTex = null;
  function smokeTex() {
    if (_smokeTex) return _smokeTex;
    const c = canvas(64, 64), gx = c.getContext('2d');
    for (let k = 0; k < 7; k++) {
      const px = 20 + hash(k, 1, 4) * 24, py = 20 + hash(k, 2, 4) * 24, r = 10 + hash(k, 3, 4) * 12;
      const gr = gx.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    }
    return (_smokeTex = texOf(c));
  }
  // 가로등: 받침 · 가는 기둥 · 금색 고리 · 유리 등롱
  function lamp(x, z, h = 3.6) {
    const c = '#2b2f38', gold = '#c9a23a';
    const b = B().add(G.cyl8, '#3a3f4a', 0, 0.18, 0, 0, 0, 0, 0.3, 0.36, 0.3).add(G.cyl8, c, 0, 0.45, 0, 0, 0, 0, 0.19, 0.22, 0.19)
      .add(new THREE.CylinderGeometry(0.055, 0.095, 1, 8), c, 0, (h - 0.55) / 2 + 0.55, 0, 0, 0, 0, 1, h - 0.55, 1)
      .add(G.cyl8, gold, 0, h * 0.5, 0, 0, 0, 0, 0.12, 0.1, 0.12).add(G.cyl8, gold, 0, h * 0.85, 0, 0, 0, 0, 0.1, 0.08, 0.1)
      .add(G.cyl8, c, 0, h - 0.05, 0, 0, 0, 0, 0.16, 0.12, 0.16)
      .add(G.box, c, 0, h + 0.04, 0, 0, 0, 0, 0.5, 0.06, 0.5);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(G.box, c, px * 0.21, h + 0.33, pz * 0.21, 0, 0, 0, 0.045, 0.56, 0.045);
    b.add(G.cone4, c, 0, h + 0.76, 0, 0, Math.PI / 4, 0, 0.42, 0.32, 0.42).add(G.sph, gold, 0, h + 0.97, 0, 0, 0, 0, 0.07, 0.07, 0.07);
    const g = b.mesh();
    const bulb = new THREE.Mesh(G.box, lampMat);
    bulb.scale.set(0.36, 0.48, 0.36); bulb.position.set(0, h + 0.33, 0);
    g.add(bulb);
    const glow = new THREE.Sprite(glowMat); glow.scale.set(3.2, 3.2, 1); glow.position.set(0, h + 0.33, 0);
    g.add(glow);
    place(g, x, z);
    lamps.push({ x, z, glow });
    circle(x, z, 0.25);
    return g;
  }
  function frame(key, w, h, o = {}) {
    const g = new THREE.Group();
    const fr = B().add(G.box, o.frame || '#c59a3e', 0, 0, -0.06, 0, 0, 0, w + 0.24, h + 0.24, 0.1).mesh();
    g.add(fr);
    const zp = zzalPlane(key, w, h, { seed: o.seed || 0, glow: o.glow });
    zp.position.z = 0.01;
    g.add(zp);
    return g;
  }
  function billboard(key, x, z, ry, w, h, o = {}) {
    const g = new THREE.Group();
    const legH = o.legH != null ? o.legH : 2.2;
    const b = B().add(G.box, '#3b404a', -w / 2 + 0.5, legH / 2, 0, 0, 0, 0, 0.25, legH + 0.4, 0.25).add(G.box, '#3b404a', w / 2 - 0.5, legH / 2, 0, 0, 0, 0, 0.25, legH + 0.4, 0.25)
      .add(G.box, '#23262d', 0, legH + h / 2, -0.12, 0, 0, 0, w + 0.4, h + 0.4, 0.2);
    g.add(b.mesh());
    const zp = zzalPlane(key, w, h, { seed: o.seed != null ? o.seed : x * 13 + z, glow: 0.4 });
    zp.position.set(0, legH + h / 2, 0.0);
    g.add(zp);
    const back = zzalPlane(key, w, h, { seed: o.seed != null ? o.seed : x * 13 + z, glow: 0.4 });
    back.position.set(0, legH + h / 2, -0.24); back.rotation.y = Math.PI;
    g.add(back);
    if (o.text) {
      const tp = textPlane(o.text, Math.min(w, 1 + o.text.length * 0.6), { bg: o.textBg || 'rgba(15,15,20,.88)', size: 70, glow: 0.5, fg: o.textFg || '#fff' });
      tp.position.set(0, legH + h + 0.55, 0.02);
      g.add(tp);
    }
    place(g, x, z, ry);
    // 판이 머리 위에 있으면 다리만 막고 그 밑으로 지나가게
    if (legH - 0.2 > 1.9) for (const sd of [-1, 1]) { const lx = sd * (w / 2 - 0.5); circle(x + Math.cos(ry) * lx, z - Math.sin(ry) * lx, 0.28); }
    else obox(x, z, w + 0.4, 0.6, ry, false);
    reserve(x, z, w / 2 + 1);
    return g;
  }
  function signpost(text, x, z, ry) {
    const g = new THREE.Group();
    g.add(B().add(G.box, '#7a5230', 0, 1.3, 0, 0, 0, 0, 0.2, 2.6, 0.2).add(G.box, '#a8794a', 0, 2.35, 0, 0, 0, 0, Math.min(5, 1 + text.length * 0.5), 0.9, 0.12).mesh());
    const tp = textPlane(text, Math.min(4.6, 0.8 + text.length * 0.46), { size: 64, fg: '#fff6dc', stroke: '#4a2f14', glow: 0.2 });
    tp.position.set(0, 2.35, 0.07); g.add(tp);
    const tp2 = tp.clone(); tp2.position.z = -0.07; tp2.rotation.y = Math.PI; g.add(tp2);
    place(g, x, z, ry);
    circle(x, z, 0.2); reserve(x, z, 2.2);
  }
  function statueDisc(key, r) {
    const t = faceTex(key, 512);
    const m = new THREE.MeshStandardMaterial({ map: t, color: '#ffe8b0', roughness: 0.45, metalness: 0.25, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12, transparent: true, alphaTest: 0.2 });
    const g = new THREE.Group();
    const f = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m); f.position.z = 0.09; g.add(f);
    const bk = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m); bk.position.z = -0.09; bk.rotation.y = Math.PI; g.add(bk);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.08, 0.16, 8, 40), new THREE.MeshStandardMaterial({ color: '#d4a62a', metalness: 0.7, roughness: 0.3 }));
    ring.castShadow = true; g.add(ring);
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.16, 40), new THREE.MeshStandardMaterial({ color: '#b98d22', metalness: 0.6, roughness: 0.35 }));
    fill.rotation.x = Math.PI / 2; fill.castShadow = true; g.add(fill);
    return g;
  }
  function crownGeo(s) {
    const b = B().add(G.cyl20, '#ffcf3a', 0, 0.35 * s, 0, 0, 0, 0, 1.0 * s, 0.7 * s, 1.0 * s);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2;
      b.add(G.cone4, '#ffcf3a', Math.cos(a) * 0.82 * s, 1.0 * s, Math.sin(a) * 0.82 * s, 0, a, 0, 0.3 * s, 0.75 * s, 0.3 * s);
      b.add(G.sph, '#ffe680', Math.cos(a) * 0.82 * s, 1.45 * s, Math.sin(a) * 0.82 * s, 0, 0, 0, 0.12 * s, 0.12 * s, 0.12 * s);
      b.add(G.sph, k % 2 ? '#e8354a' : '#3b8fe8', Math.cos(a) * 1.0 * s, 0.38 * s, Math.sin(a) * 1.0 * s, 0, 0, 0, 0.14 * s, 0.14 * s, 0.1 * s);
    }
    return b.geo();
  }

  // ---------- 마을 ----------
  // 광장 바닥: 동그랗게 깐 돌 + 벽돌 띠 + 밈 글귀 띠
  const PLAZA_R = 16.6;
  function buildPlaza() {
    const px = quality.mobile ? 512 : 1024, S = px / (PLAZA_R * 2), c = canvas(px, px), g = c.getContext('2d'), m = px / 2;
    g.fillStyle = '#8f846f'; g.beginPath(); g.arc(m, m, m, 0, Math.PI * 2); g.fill();
    const R = rng(404);
    const stones = ['#cbbfa8', '#bfb29a', '#d6cab4', '#c4b7a0', '#b6a98f'];
    const bricks = ['#a8573f', '#b5634a', '#9a4c37'];
    for (let r = 4.6; r < PLAZA_R - 0.2; r += 0.56) {
      const brick = r > 7.0 && r < 8.2, band = r > 13.3 && r < 15.1;
      if (band) continue;
      const n = Math.max(8, Math.floor(Math.PI * 2 * r / (brick ? 0.45 : 0.62))), off = R() * 6;
      for (let k = 0; k < n; k++) {
        const a0 = off + k / n * Math.PI * 2, a1 = off + (k + 0.86) / n * Math.PI * 2;
        g.fillStyle = (brick ? bricks : stones)[Math.floor(R() * (brick ? 3 : 5))];
        g.beginPath(); g.arc(m, m, (r + 0.25) * S, a0, a1); g.arc(m, m, (r - 0.24) * S, a1, a0, true); g.closePath(); g.fill();
      }
    }
    // 글귀 띠 (보라 바탕 + 금색 글씨)
    g.fillStyle = '#4b3577'; g.beginPath(); g.arc(m, m, 15.05 * S, 0, Math.PI * 2); g.arc(m, m, 13.35 * S, 0, Math.PI * 2, true); g.fill();
    g.strokeStyle = '#e9c46a'; g.lineWidth = S * 0.1;
    for (const rr2 of [13.45, 14.95]) { g.beginPath(); g.arc(m, m, rr2 * S, 0, Math.PI * 2); g.stroke(); }
    const msg = '뭉탱이 월드에 오신 것을 환영합니다 ★ 뭉탱이로 있다가 유링게슝 ★ 위기의식과 경각심 ★ 민초는 문화다 ★ 케인인님 한판 해요 ★ 도배 금지 ★ ';
    const fs = S * 0.95, rt = 14.2 * S;
    g.font = `400 ${fs}px ${FONT}`; g.fillStyle = '#ffe9a8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = g.measureText(msg).width, circ = Math.PI * 2 * rt, sc = circ / tw;
    let acc = 0;
    for (const ch of msg) {
      const cw = g.measureText(ch).width * sc;
      const a = Math.PI / 2 - (acc + cw / 2) / rt;
      g.save(); g.translate(m + Math.cos(a) * rt, m + Math.sin(a) * rt); g.rotate(a - Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
      acc += cw;
    }
    // 분수 둘레 별 무늬
    g.fillStyle = '#e9c46a';
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, rx = m + Math.cos(a) * 5.6 * S, rz = m + Math.sin(a) * 5.6 * S;
      g.beginPath();
      for (let q = 0; q < 10; q++) { const ra = (q % 2 ? 0.22 : 0.5) * S, aa = a + q / 10 * Math.PI * 2; g.lineTo(rx + Math.cos(aa) * ra, rz + Math.sin(aa) * ra); }
      g.closePath(); g.fill();
    }
    const t = texOf(c);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(PLAZA_R, 72), mat);
    disc.rotation.x = -Math.PI / 2; disc.receiveShadow = true;
    disc.position.set(0, 1.8 + 0.03, 0);
    pad(0, 0, PLAZA_R + 0.5, null, 0, 1.76, 2.5, -1);
    scene.add(disc);
    // 케황궁 가는 빨간 융단 (땅 높이를 따라감)
    const cc2 = canvas(64, 256), cg = cc2.getContext('2d');
    cg.fillStyle = '#a3182a'; cg.fillRect(0, 0, 64, 256);
    cg.fillStyle = '#e9c46a'; cg.fillRect(3, 0, 5, 256); cg.fillRect(56, 0, 5, 256);
    cg.fillStyle = 'rgba(255,220,140,.25)'; for (let y = 0; y < 256; y += 32) { cg.beginPath(); cg.moveTo(32, y + 6); cg.lineTo(44, y + 16); cg.lineTo(32, y + 26); cg.lineTo(20, y + 16); cg.fill(); }
    const ct = texOf(cc2); ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(1, 6);
    const z0 = -11.9, z1 = -25.5, L = z0 - z1;
    const cgeo = new THREE.PlaneGeometry(2.6, L, 1, 24); cgeo.rotateX(-Math.PI / 2);
    const cp = cgeo.attributes.position;
    for (let i = 0; i < cp.count; i++) { const wz = (z0 + z1) / 2 + cp.getZ(i); cp.setY(i, Math.max(heightAt(cp.getX(i), wz) + 0.06, Math.hypot(cp.getX(i), wz) < PLAZA_R + 0.4 ? 1.8 + 0.08 : -9)); cp.setZ(i, wz); }
    cgeo.computeVertexNormals();
    const carpet = new THREE.Mesh(cgeo, new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    carpet.receiveShadow = true;
    scene.add(carpet);
  }
  function buildTown() {
    // 케황궁 터를 먼저 고름 (융단·광장 소품이 고른 땅 높이를 따라가게)
    const castleZ = -34, castleY = Math.min(heightAt(-9, castleZ + 5), heightAt(9, castleZ + 5), heightAt(0, castleZ - 5));
    pad(0, castleZ, 14, 8, 0, castleY, 5);
    buildPlaza();
    // 분수 (도네 분수): 팔각 수반 · 두 단 그릇 · 꼭대기 왕관 · 바닥 동전
    const fy = heightAt(0, 0);
    const stone = grad('#bdb4a3', '#e6dfd2', 0, 1.2, 0.05);
    const fb = B();
    fb.add(new THREE.CylinderGeometry(5.0, 5.15, 0.5, 8), '#b8af9e', 0, 0.1, 0, 0, Math.PI / 8, 0);
    fb.add(new THREE.CylinderGeometry(4.1, 4.1, 0.06, 8), '#5f8796', 0, 0.37, 0, 0, Math.PI / 8, 0);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      fb.add(G.box, stone, c * 4.25, 0.55, sn * 4.25, 0, -a - Math.PI / 2, 0, 3.55, 0.95, 0.45);
      fb.add(G.box, '#e2dacb', c * 4.25, 1.06, sn * 4.25, 0, -a - Math.PI / 2, 0, 3.65, 0.16, 0.62);
      const ca = a + Math.PI / 8;
      fb.add(G.box, '#cfc7b8', Math.cos(ca) * 4.6, 0.62, Math.sin(ca) * 4.6, 0, -ca, 0, 0.55, 1.15, 0.55);
      fb.add(G.sph, '#e4dccd', Math.cos(ca) * 4.6, 1.3, Math.sin(ca) * 4.6, 0, 0, 0, 0.22, 0.18, 0.22);
    }
    // 기둥 + 아래 그릇
    fb.add(new THREE.CylinderGeometry(0.42, 0.7, 1.7, 12), '#d8d1c3', 0, 1.05, 0);
    fb.add(G.torus, '#c9a64a', 0, 1.35, 0, Math.PI / 2, 0, 0, 0.5, 0.5, 0.9);
    const bowl = (r, h) => new THREE.LatheGeometry([[0.05, 0], [r * 0.35, 0.04], [r * 0.8, h * 0.45], [r, h], [r * 0.93, h * 1.06], [r * 0.3, h * 0.35]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
    fb.add(bowl(1.75, 0.55), '#ddd6c8', 0, 1.9, 0);
    fb.add(new THREE.CylinderGeometry(0.24, 0.36, 1.1, 10), '#d8d1c3', 0, 2.8, 0);
    fb.add(bowl(0.8, 0.32), '#ddd6c8', 0, 3.3, 0);
    // 아래 그릇의 물뿜는 머리 (4개)
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      fb.add(G.sph, '#c9a64a', Math.cos(a) * 1.72, 2.45, Math.sin(a) * 1.72, 0, 0, 0, 0.16, 0.16, 0.16);
    }
    place(fb.mesh(), 0, 0);
    const fcrown = new THREE.Mesh(crownGeo(0.34), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.25 }));
    place(fcrown, 0, 0, 0, fy + 3.62);
    // 물: 잔물결 무늬가 흐르는 수면
    const wtex = (() => {
      const c = canvas(128, 128), g = c.getContext('2d');
      g.fillStyle = '#4fa8dc'; g.fillRect(0, 0, 128, 128);
      const R = rng(31);
      for (let i = 0; i < 70; i++) {
        g.strokeStyle = `rgba(220,245,255,${0.12 + R() * 0.28})`; g.lineWidth = 1 + R() * 2;
        g.beginPath(); const x = R() * 128, y = R() * 128, r = 4 + R() * 14; g.arc(x, y, r, R() * 6, R() * 6 + 1.6); g.stroke();
      }
      const t = texOf(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t;
    })();
    const wmat = new THREE.MeshStandardMaterial({ map: wtex, color: '#bfe6ff', roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.72, emissive: '#1a5f8f', emissiveIntensity: 0.22, depthWrite: false });
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.3, 0.06, 8), wmat);
    place(fw, 0, 0, Math.PI / 8, fy + 0.72);
    const fw2 = new THREE.Mesh(new THREE.CircleGeometry(1.62, 20), wmat); fw2.rotation.x = -Math.PI / 2;
    place(fw2, 0, 0, 0, fy + 2.4);
    anims.push((dt, t) => { wtex.offset.set(t * 0.03, t * 0.021); });
    // 바닥에 던진 동전
    const coin = B({ ao: false });
    const RC = rng(77);
    for (let i = 0; i < 46; i++) {
      const a = RC() * Math.PI * 2, r = 1.0 + RC() * 2.8;
      coin.add(G.cyl12, RC() < 0.2 ? '#c0c4c8' : '#e8b931', Math.cos(a) * r, 0.41 + RC() * 0.03, Math.sin(a) * r, (RC() - 0.5) * 0.4, 0, (RC() - 0.5) * 0.4, 0.13, 0.025, 0.13);
    }
    place(coin.mesh(), 0, 0);
    // 앞 명판
    const fp = textPlane('도네 분수 · 소원 대신 도네', 3.0, { bg: 'rgba(60,44,12,.92)', fg: '#ffe8a3', size: 54, glow: 0.3, border: '#c9a64a' });
    const fpg = new THREE.Group(); fp.position.set(0, 0.62, 4.49); fpg.add(fp);
    place(fpg, 0, 0);
    circle(0, 0, 4.8);
    talkSpots.push({ id: 'fountain', name: '도네 분수', x: 0, z: 0, rr: 4.75, h: 4.6 });
    // 물줄기: 꼭대기 + 아래 그릇 머리 4개
    const N1 = 110, N2 = 4 * 36, N = N1 + N2, dp = new Float32Array(N * 3);
    const seeds = Array.from({ length: N }, (_, i) => [Math.random(), i < N1 ? (i / N1) * Math.PI * 2 : ((i - N1) % 4) / 4 * Math.PI * 2 + Math.PI / 4]);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const drops = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#d8f2ff', size: 0.15, transparent: true, opacity: 0.85, depthWrite: false }));
    drops.frustumCulled = false;
    scene.add(drops);
    anims.push((dt, t) => {
      for (let i = 0; i < N; i++) {
        const [ph, a] = seeds[i];
        const u = (t * 0.75 + ph) % 1;
        let rr2, y;
        if (i < N1) { rr2 = 0.25 + u * 1.3; y = fy + 4.05 + u * 1.5 - u * u * 3.1; }
        else { rr2 = 1.85 + u * 1.15; y = fy + 2.45 + u * 0.35 - u * u * 2.0; }
        dp[i * 3] = Math.cos(a) * rr2; dp[i * 3 + 1] = y; dp[i * 3 + 2] = Math.sin(a) * rr2;
      }
      dg.attributes.position.needsUpdate = true;
    });
    // 뭉탱이 동상
    const ped = B().add(G.box, '#a59e91', 0, 0.8, 0, 0, 0, 0, 3.2, 1.6, 3.2).add(G.box, '#b8b1a3', 0, 1.75, 0, 0, 0, 0, 2.6, 0.3, 2.6)
      .add(G.box, '#a59e91', 0, 2.1, 0, 0, 0, 0, 1.0, 0.5, 0.6);
    const st = new THREE.Group();
    st.add(ped.mesh());
    const disc = statueDisc('mungtaengi', 1.55);
    disc.position.set(0, 3.9, 0);
    st.add(disc);
    const pl = textPlane('뭉탱이 동상', 2.4, { bg: 'rgba(70,50,10,.92)', fg: '#fff3c4', size: 60, glow: 0.3 });
    pl.position.set(0, 0.9, 1.62); st.add(pl);
    place(st, 0, -10);
    box(0, -10, 3.4, 3.4);
    anims.push((dt, t) => { disc.rotation.y = Math.sin(t * 0.35) * 0.5; });
    // 케황궁: 성가퀴 · 탑 총안 · 아치 성문 · 펄럭이는 깃발 · 횃불
    const cz = -34;
    const castle = new THREE.Group();
    const cb = B();
    const wallC = grad('#cfc6b6', '#ebe4d8', 0, 10, 0.04);
    cb.add(G.box, '#9c9384', 0, -0.4, 0, 0, 0, 0, 26, 1.4, 14);
    cb.add(G.box, wallC, 0, 5, 0, 0, 0, 0, 18, 10, 10);
    cb.add(G.box, '#b3aa9a', 0, 0.75, 0, 0, 0, 0, 18.3, 1.5, 10.3);
    cb.add(G.box, '#d6cfc2', 0, 9.75, 0, 0, 0, 0, 18.5, 0.5, 10.5);
    cb.add(G.box, '#c9c1b2', 0, 4.4, 0, 0, 0, 0, 18.15, 0.25, 10.15);
    // 성가퀴 (네 변)
    for (let k = -4; k <= 4; k++) for (const sz of [5.05, -5.05]) cb.add(G.box, '#d6cfc2', k * 2, 10.45, sz, 0, 0, 0, 1.1, 0.9, 0.55);
    for (let k = -2; k <= 2; k++) for (const sx of [9.05, -9.05]) cb.add(G.box, '#d6cfc2', sx, 10.45, k * 2, 0, 0, 0, 0.55, 0.9, 1.1);
    cb.addM(prism(18.6, 10.6, 5.5), '#5b6ea8', mat4(0, 10, 0, 0, 0, 0, 1, 1, 1));
    // 지붕 기와 줄무늬
    const rsa = Math.atan2(5.5, 5.3);
    for (let r = 0; r < 5; r++) for (const sd of [1, -1]) {
      const u = (r + 0.5) / 5, yy = 10 + 5.5 * u, zz = sd * 5.3 * (1 - u);
      cb.add(G.box, r % 2 ? '#4f6299' : '#6578b4', 0, yy + 0.05, zz, sd * rsa, 0, 0, 18.7, 0.12, 0.5);
    }
    cb.add(G.cyl8, '#c9a64a', 0, 15.55, 0, 0, 0, Math.PI / 2, 0.16, 18.8, 0.16);
    for (const [tx, tz] of [[-10.5, 5], [10.5, 5], [-10.5, -5], [10.5, -5]]) {
      cb.add(G.cyl12, '#b9b0a0', tx, 0.6, tz, 0, 0, 0, 2.55, 1.6, 2.55);
      cb.add(G.cyl12, grad('#cfc6b6', '#e6dfd2', 0, 13, 0.035), tx, 6.8, tz, 0, 0, 0, 2.3, 13.6, 2.3);
      cb.add(G.cyl12, '#c8c0b2', tx, 13.75, tz, 0, 0, 0, 2.75, 0.7, 2.75);
      for (let m = 0; m < 10; m++) { const a = m / 10 * Math.PI * 2; cb.add(G.box, '#d6cfc2', tx + Math.cos(a) * 2.45, 14.45, tz + Math.sin(a) * 2.45, 0, -a, 0, 0.5, 0.8, 0.75); }
      cb.add(G.cone12, '#4b5e9a', tx, 16.6, tz, 0, 0, 0, 2.5, 4.2, 2.5);
      cb.add(G.sph, '#c9a64a', tx, 18.75, tz, 0, 0, 0, 0.2, 0.2, 0.2);
      cb.add(G.cyl6, '#8a8f98', tx, 19.6, tz, 0, 0, 0, 0.05, 1.7, 0.05);
      // 총안
      const out = tz > 0 ? 1 : -1;
      for (const sy of [4.2, 8.2, 11.6]) cb.add(G.box, '#2e3138', tx + (tx > 0 ? 1 : -1) * 0.8, sy, tz + out * 2.05, 0, (tx > 0 ? -1 : 1) * out * 0.4, 0, 0.22, 0.95, 0.12);
    }
    // 성문: 아치 + 금테 + 쇠창살
    cb.add(G.box, '#5a3b22', 0, 2.3, 5.05, 0, 0, 0, 3.4, 4.6, 0.2);
    cb.add(G.cyl20, '#5a3b22', 0, 4.6, 5.05, Math.PI / 2, 0, 0, 1.7, 0.2, 1.7);
    for (const sx of [-2.1, 2.1]) cb.add(G.box, '#bdb4a5', sx, 2.6, 5.25, 0, 0, 0, 0.7, 5.2, 0.5);
    cb.add(new THREE.TorusGeometry(2.1, 0.32, 6, 20, Math.PI), '#bdb4a5', 0, 4.9, 5.25);
    cb.add(new THREE.TorusGeometry(1.75, 0.08, 6, 20, Math.PI), '#c9a64a', 0, 4.65, 5.2);
    for (let k = -3; k <= 3; k++) cb.add(G.box, '#2f2f33', k * 0.45, 5.4, 5.18, 0, 0, 0, 0.07, 1.6, 0.06);
    cb.add(G.box, '#2f2f33', 0, 4.9, 5.18, 0, 0, 0, 2.9, 0.07, 0.06);
    for (const dx of [-0.75, 0.75]) cb.add(G.sph, '#c9a64a', dx, 2.2, 5.18, 0, 0, 0, 0.12, 0.12, 0.08);
    for (let k = 0; k < 4; k++) cb.add(G.box, '#bdb4a5', 0, 0.15, 6.2 + k * 0.7, 0, 0, 0, 6 - k * 0.4, 0.3 + (3 - k) * 0.25, 0.7);
    // 창틀 (아치)
    for (const wx of [-6.5, -3.5, 3.5, 6.5]) {
      cb.add(G.box, '#bfb6a6', wx, 5.45, 5.09, 0, 0, 0, 1.55, 0.18, 0.16);
      for (const sx of [-0.7, 0.7]) cb.add(G.box, '#bfb6a6', wx + sx, 6.6, 5.09, 0, 0, 0, 0.16, 2.3, 0.14);
      cb.add(new THREE.TorusGeometry(0.62, 0.09, 4, 12, Math.PI), '#bfb6a6', wx, 7.55, 5.09);
    }
    for (const sx of [-9.05, 9.05]) for (const wz of [-2.5, 2.5]) cb.add(G.box, '#bfb6a6', sx, 6.3, wz, 0, 0, 0, 0.14, 2.4, 1.5);
    castle.add(cb.mesh());
    const cw = B({ ao: false, jitter: false });
    for (const wx of [-6.5, -3.5, 3.5, 6.5]) { cw.add(G.box, '#fff', wx, 6.5, 5.04, 0, 0, 0, 1.2, 2.0, 0.08); cw.add(G.cyl12, '#fff', wx, 7.5, 5.04, Math.PI / 2, 0, 0, 0.6, 0.08, 0.6); }
    for (const sx of [-9.02, 9.02]) for (const wz of [-2.5, 2.5]) cw.add(G.box, '#fff', sx, 6.3, wz, 0, 0, 0, 0.1, 2.1, 1.2);
    for (const [tx, tz] of [[-10.5, 5], [10.5, 5]]) cw.add(G.box, '#fff', tx, 11.6, tz + 2.28, 0, 0, 0, 0.5, 0.9, 0.06);
    castle.add(new THREE.Mesh(cw.geo(), winMat));
    // 성문 횃불 (밤에 켜짐)
    for (const sd of [-1, 1]) {
      castle.add(B().add(G.box, '#3a3a40', sd * 2.75, 3.3, 5.45, 0, 0, 0, 0.12, 0.5, 0.35).add(G.cone8, '#3a3a40', sd * 2.75, 3.75, 5.62, Math.PI, 0, 0, 0.2, 0.3, 0.2).mesh());
      const fl = new THREE.Mesh(G.sph, lampMat); fl.scale.set(0.16, 0.24, 0.16); fl.position.set(sd * 2.75, 3.95, 5.62); castle.add(fl);
      const gl = new THREE.Sprite(glowMat); gl.scale.set(2.4, 2.4, 1); gl.position.set(sd * 2.75, 4.0, 5.8); castle.add(gl);
      lamps.push({ x: sd * 2.75, z: cz + 5.8, glow: gl });
    }
    const crown = new THREE.Mesh(crownGeo(2.1), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.25 }));
    crown.position.set(0, 17.2, 0); crown.castShadow = true;
    castle.add(crown);
    anims.push((dt, t) => { crown.rotation.y = t * 0.3; crown.position.y = 17.6 + Math.sin(t * 1.3) * 0.25; });
    // 깃발 (탑 꼭대기, 펄럭임)
    const flagTex = (() => {
      const c = canvas(128, 80), g = c.getContext('2d');
      g.fillStyle = '#4b2a8c'; g.fillRect(0, 0, 128, 80);
      g.fillStyle = '#ffd43b'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 73, 128, 7);
      g.font = `900 46px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('케황', 64, 42);
      return texOf(c);
    })();
    const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 });
    const flags = [];
    for (const [tx, tz] of [[-10.5, 5], [10.5, 5], [-10.5, -5], [10.5, -5]]) {
      const fg = new THREE.PlaneGeometry(1.8, 1.1, 10, 1); fg.translate(0.9, 0, 0);
      const f = new THREE.Mesh(fg, flagMat); f.position.set(tx, 20.0, tz); f.rotation.y = tx > 0 ? Math.PI : 0;
      castle.add(f); flags.push({ f, base: Float32Array.from(fg.attributes.position.array), ph: tx * 0.3 + tz });
    }
    anims.push((dt, t) => {
      for (const fl of flags) {
        const pa = fl.f.geometry.attributes.position;
        for (let i = 0; i < pa.count; i++) { const x = fl.base[i * 3]; pa.array[i * 3 + 2] = Math.sin(x * 3.2 - t * 5.5 + fl.ph) * 0.16 * (x / 1.8); pa.array[i * 3 + 1] = fl.base[i * 3 + 1] - x * x * 0.03; }
        pa.needsUpdate = true;
      }
    });
    for (const bx of [-6.3, 6.3]) {
      const ban = zzalPlane('kehwang', 2.2, 3.4, { glow: 0.3 });
      ban.position.set(bx * 1.0, 6.6, 5.12);
      castle.add(ban);
      const rod = B().add(G.cyl6, '#c89b2b', bx, 8.4, 5.2, 0, 0, Math.PI / 2, 0.06, 2.6, 0.06).mesh();
      castle.add(rod);
    }
    const ct = textPlane('케황궁', 4.2, { bg: 'rgba(40,30,80,.92)', fg: '#ffe066', size: 90, glow: 0.45, border: '#ffd43b' });
    ct.position.set(0, 8.75, 5.12); castle.add(ct);
    const cm = textPlane('케황 만세 · 짐이 케황이니라', 5.4, { bg: 'rgba(90,20,30,.9)', fg: '#ffe8a3', size: 54, glow: 0.3 });
    cm.position.set(0, 9.75, 5.32); cm.scale.setScalar(0.75); castle.add(cm);
    place(castle, 0, cz, 0, castleY);
    box(0, cz, 19, 11); circle(-10.5, cz + 5, 2.4); circle(10.5, cz + 5, 2.4); circle(-10.5, cz - 5, 2.4); circle(10.5, cz - 5, 2.4);
    reserve(0, cz, 16);
    // 집들
    house(-25, -12, Math.PI / 2, { w: 10, d: 7.5, wall: '#fbe3ec', roof: '#d6537a', key: 'kesuk', text: '케숙이네 가게', chimney: true });
    house(25, -12, -Math.PI / 2, { w: 10, d: 7.5, wall: '#e8eefb', roof: '#4d7cc0', key: 'pool:inn', text: '여관 「잤어...」', chimney: true });
    house(-27, 15, Math.PI / 2, { w: 12, d: 8.5, h: 5, wall: '#f1eafb', roof: '#8b5cc0', key: 'vankane', text: '뭉탱이 반 케인 미술관', signSize: [3, 2.2] });
    // 야외 미술관 (짤 액자들)
    const gal = [0, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 16];
    gal.forEach((pi, k) => {
      const side = k < 6 ? -1 : 1, idx = k % 6;
      const ang = side * (0.2 + idx * 0.24);
      const x = -24 + Math.cos(ang) * 11, z = 15 + Math.sin(ang) * 11;
      const g = new THREE.Group();
      const easel = B().add(G.box, '#8a5a34', -0.55, 1.1, -0.15, 0.12, 0, 0.08, 0.09, 2.3, 0.09).add(G.box, '#8a5a34', 0.55, 1.1, -0.15, 0.12, 0, -0.08, 0.09, 2.3, 0.09)
        .add(G.box, '#8a5a34', 0, 1.05, -0.55, -0.35, 0, 0, 0.08, 2.2, 0.08).add(G.box, '#8a5a34', 0, 0.75, 0.02, 0, 0, 0, 1.5, 0.08, 0.2).mesh();
      g.add(easel);
      const fr = frame(poolKey(pi), 2.0, 1.5, { seed: k });
      fr.position.set(0, 1.65, 0.08); fr.rotation.x = -0.12;
      g.add(fr);
      const cap = textPlane(ZZAL.label(poolKey(pi)), 1.6, { bg: 'rgba(250,245,230,.95)', fg: '#3a2a1a', size: 44, family: '"Noto Sans KR",sans-serif', weight: 700, glow: 0.2 });
      cap.position.set(0, 0.55, 0.12); cap.scale.setScalar(0.8);
      g.add(cap);
      place(g, x, z, Math.atan2(Math.cos(ang), Math.sin(ang)));
      circle(x, z, 0.7);
    });
    // 무카이 뽑기
    const gacha = new THREE.Group();
    const gb = B().add(G.box, '#e0413a', 0, 0.75, 0, 0, 0, 0, 1.6, 1.5, 1.3).add(G.box, '#b8322c', 0, 1.55, 0, 0, 0, 0, 1.7, 0.12, 1.4)
      .add(G.box, '#222', 0, 0.55, 0.66, 0, 0, 0, 0.5, 0.35, 0.06).add(G.cyl12, '#ffd43b', 0.45, 1.05, 0.68, Math.PI / 2, 0, 0, 0.16, 0.08, 0.16)
      .add(G.cyl20, '#b8322c', 0, 2.95, 0, 0, 0, 0, 0.7, 0.18, 0.7);
    const cols = ['#ffd43b', '#4dabf7', '#ff8787', '#69db7c', '#da77f2', '#ffa94d'];
    for (let k = 0; k < 16; k++) { const a = k * 2.4, rr2 = 0.2 + (k % 3) * 0.2; gb.add(G.sph, cols[k % 6], Math.cos(a) * rr2, 1.85 + Math.floor(k / 6) * 0.22, Math.sin(a) * rr2, 0, 0, 0, 0.17, 0.17, 0.17); }
    gacha.add(gb.mesh());
    const dome = new THREE.Mesh(G.sph16, glassMat); dome.scale.setScalar(0.95); dome.position.y = 2.2; gacha.add(dome);
    const gs = textPlane('무카이 뽑기', 2.4, { bg: 'rgba(20,20,26,.9)', fg: '#ffe066', size: 64, glow: 0.5 });
    gs.position.set(0, 3.6, 0); gacha.add(gs);
    const mk = frame('mukai', 1.2, 1.2, { frame: '#e0413a' }); mk.position.set(0, 4.7, 0); gacha.add(mk);
    place(gacha, 22, 16, -0.6);
    circle(22, 16, 1.2); reserve(22, 16, 3);
    // 케협 미션 게시판
    const bd = new THREE.Group();
    bd.add(B().add(G.box, '#7a5230', -1.5, 1.2, 0, 0, 0, 0, 0.18, 2.4, 0.18).add(G.box, '#7a5230', 1.5, 1.2, 0, 0, 0, 0, 0.18, 2.4, 0.18)
      .add(G.box, '#a8794a', 0, 1.9, 0, 0, 0, 0, 3.4, 2.0, 0.12).add(G.box, '#6b4226', 0, 3.0, 0, 0, 0, 0, 3.7, 0.18, 0.4)
      .add(G.box, '#fff9db', 1.05, 1.55, 0.07, 0, 0, 0.1, 0.7, 0.8, 0.02).add(G.box, '#ffec99', -1.15, 2.25, 0.07, 0, 0, -0.08, 0.6, 0.7, 0.02)
      .add(G.box, '#e7f5ff', 1.1, 2.4, 0.07, 0, 0, -0.05, 0.6, 0.5, 0.02).mesh());
    const poster = zzalPlane('pool:mungsign', 1.6, 1.25, { glow: 0.3 }); poster.position.set(-0.05, 1.85, 0.08); bd.add(poster);
    const bt = textPlane('케협 미션 게시판', 3.0, { bg: 'rgba(35,20,60,.92)', fg: '#e5dbff', size: 60, glow: 0.4 }); bt.position.set(0, 3.45, 0); bd.add(bt);
    place(bd, 12, 24, -0.35);
    box(12, 24, 3.6, 0.6); reserve(12, 24, 3);
    // ALTI 한탕이 부스
    const bo = new THREE.Group();
    const bb = B().add(G.box, '#f3f3f3', 0, 0.55, 0.6, 0, 0, 0, 3.6, 1.1, 0.9).add(G.box, '#2b8a3e', 0, 1.12, 0.6, 0, 0, 0, 3.7, 0.08, 1.0)
      .add(G.box, '#ddd', -1.75, 1.5, -0.6, 0, 0, 0, 0.12, 3.0, 0.12).add(G.box, '#ddd', 1.75, 1.5, -0.6, 0, 0, 0, 0.12, 3.0, 0.12)
      .add(G.box, '#ddd', -1.75, 1.5, 1.0, 0, 0, 0, 0.12, 3.0, 0.12).add(G.box, '#ddd', 1.75, 1.5, 1.0, 0, 0, 0, 0.12, 3.0, 0.12)
      .add(G.box, '#9fd38b', 0, 1.9, -0.65, 0, 0, 0, 3.4, 2.2, 0.08);
    for (let k = 0; k < 6; k++) bb.add(G.box, k % 2 ? '#ffffff' : '#2fb36b', -1.55 + k * 0.62, 3.05, 0.2, -0.32, 0, 0, 0.62, 0.08, 2.0);
    bo.add(bb.mesh());
    const alti = ZZAL.poolUse('alti');
    for (let k = 0; k < 3; k++) {
      const pk = alti.length ? alti[k % alti.length] : 'hantang';
      const zp = zzalPlane(pk, 0.95, 1.2, { glow: 0.3 }); zp.position.set(-1.1 + k * 1.1, 1.95, -0.6); bo.add(zp);
    }
    const at = textPlane('ALTI 한탕이 부스', 3.0, { bg: 'rgba(20,90,50,.92)', fg: '#fff', size: 60, glow: 0.4 }); at.position.set(0, 3.65, 1.2); bo.add(at);
    place(bo, 31, 4, -Math.PI / 2 + 0.2);
    box(31, 4, 2.6, 4.0); reserve(31, 4, 4);
    // 가로등 · 벤치 · 화단
    for (let k = 0; k < 10; k++) { let a = k / 10 * Math.PI * 2 + 0.31; if (Math.abs(Math.cos(a)) < 0.2 && Math.sin(a) > 0) a += 0.34; lamp(Math.cos(a) * 15.5, Math.sin(a) * 15.5); }
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 7.5, z = Math.sin(a) * 7.5;
      const bn = B().add(G.box, '#8a5a34', 0, 0.48, 0, 0, 0, 0, 2.0, 0.1, 0.55).add(G.box, '#8a5a34', 0, 0.85, -0.25, 0.25, 0, 0, 2.0, 0.5, 0.08)
        .add(G.box, '#333', -0.85, 0.24, 0, 0, 0, 0, 0.1, 0.48, 0.5).add(G.box, '#333', 0.85, 0.24, 0, 0, 0, 0, 0.1, 0.48, 0.5).mesh();
      place(bn, x, z, -a - Math.PI / 2);
      circle(x, z, 0.6);
    }
  }
  function buildTownGreen() {
    // 마을 둘레 나무 · 꽃
    const R = rng(77);
    for (let k = 0; k < 46; k++) {
      const a = R() * Math.PI * 2, d = 21 + R() * 11, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (roadAt(x, z) > 0.02 || nearRes(x, z, 1.5)) continue;
      plant(R() < 0.8 ? 'tree' : 'bush', x, z, R() * 6, 0.8 + R() * 0.4, 0.95 + R() * 0.12);
    }
    const fcols = ['#ff8fab', '#ffd43b', '#ffffff', '#b197fc', '#ff6b6b', '#74c0fc'];
    for (let k = 0; k < 420; k++) {
      const a = R() * Math.PI * 2, d = 18.2 + R() * 14, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (roadAt(x, z) > 0.02 || nearRes(x, z, 0.5)) continue;
      INST.flower = INST.flower || [];
      INST.flower.push([x, heightAt(x, z) - 0.02, z, R() * 6, 0.8 + R() * 0.6, fcols[k % fcols.length]]);
    }
  }
  function nearRes(x, z, pad = 0) {
    for (const [rx, rz, r] of reserved) if ((x - rx) * (x - rx) + (z - rz) * (z - rz) < (r + pad) * (r + pad)) return true;
    for (const k in spots) { const [sx, sz] = spots[k]; if ((x - sx) * (x - sx) + (z - sz) * (z - sz) < (3 + pad) * (3 + pad)) return true; }
    return false;
  }

  // ---------- 연구소 ----------
  const tanks = [];
  function buildLab() {
    const L = BY_ID.lab, lx = L.x, lz = L.z - 5;
    const g = new THREE.Group();
    const b = B().add(G.box, '#8f99a3', 0, -0.4, 0, 0, 0, 0, 22, 1.2, 13).add(G.box, '#d4dde6', 0, 3.5, 0, 0, 0, 0, 20, 7, 11)
      .add(G.box, '#56616d', 0, 7.1, 0, 0, 0, 0, 20.6, 0.3, 11.6).add(G.box, '#3c4650', 0, 1.6, 5.53, 0, 0, 0, 3.0, 3.2, 0.1)
      .add(G.box, '#7f8b96', -7, 8.4, -2, 0, 0, 0, 1.2, 2.6, 1.2).add(G.cyl8, '#9aa6b1', 6, 9.5, -2, 0, 0, 0, 0.08, 4.8, 0.08)
      .add(G.sph, '#ff6b6b', 6, 12, -2, 0, 0, 0, 0.18, 0.18, 0.18);
    for (let k = -2; k <= 2; k++) b.add(G.box, '#2b8a3e', k * 3.8, 6.4, 5.535, 0, 0, 0, 2.6, 0.25, 0.05);
    // 경고 줄무늬 · 배관 · 환풍기 · 접시 안테나
    for (let k = 0; k < 26; k++) b.add(G.box, k % 2 ? '#1b1c22' : '#ffd43b', -9.75 + k * 0.78, 0.35, 5.56, 0, 0, 0.6, 0.42, 0.9, 0.04);
    b.add(G.cyl12, '#9aa6b1', 0, 5.75, 5.75, 0, 0, PI2 / 4, 0.18, 19.4, 0.18).add(G.cyl12, '#2b8a3e', 0, 5.3, 5.72, 0, 0, PI2 / 4, 0.1, 19.4, 0.1);
    for (const px of [-9.5, 9.5]) b.add(G.cyl12, '#9aa6b1', px, 3.0, 5.75, 0, 0, 0, 0.18, 5.6, 0.18).add(G.cyl12, '#7f8b96', px, 0.4, 5.75, 0, 0, 0, 0.26, 0.3, 0.26);
    for (const px of [-8.4, -4.8, 4.6, 8.2]) b.add(G.cyl12, '#7f8b96', px, 5.75, 5.75, 0, 0, PI2 / 4, 0.24, 0.3, 0.24);
    for (const [vx, vz] of [[-4, -3], [-1.5, -3.5], [7.5, 3]]) b.add(G.box, '#8a959f', vx, 7.6, vz, 0, 0, 0, 1.2, 0.7, 1.2).add(G.cyl12, '#5c6670', vx, 8.05, vz, 0, 0, 0, 0.45, 0.2, 0.45);
    b.add(G.cyl6, '#7f8b96', -7, 10.2, 2.8, 0, 0, 0, 0.1, 1.2, 0.1).addM(new THREE.SphereGeometry(1, 14, 6, 0, PI2, 0, 0.9), '#e9ecef', mat4(-7, 10.9, 3.2, -1.0, 0.4, 0, 1.0, 0.45, 1.0))
      .add(G.cyl6, '#7f8b96', -7, 11.0, 3.8, -1.0, 0.4, 0, 0.03, 0.9, 0.03);
    b.add(G.box, '#2b3138', 0, 3.4, 5.56, 0, 0, 0, 3.4, 0.2, 0.08).add(G.box, '#2b3138', -1.6, 1.7, 5.56, 0, 0, 0, 0.2, 3.4, 0.08).add(G.box, '#2b3138', 1.6, 1.7, 5.56, 0, 0, 0, 0.2, 3.4, 0.08);
    g.add(b.mesh());
    const doorLight = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color: '#40c057', ...DECAL })); doorLight.scale.set(1.2, 0.12, 0.1); doorLight.position.set(0, 3.65, 5.63); g.add(doorLight);
    anims.push((dt, tm) => { doorLight.material.color.setHSL(0.36, 0.8, 0.35 + 0.25 * (Math.sin(tm * 3) > 0 ? 1 : 0), THREE.SRGBColorSpace); });
    const dome = new THREE.Mesh(G.hemi, new THREE.MeshStandardMaterial({ color: '#a9d8f5', roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.6 }));
    dome.scale.set(4.2, 3.2, 4.2); dome.position.set(1, 7.25, 0); g.add(dome);
    const wb = B();
    for (const wx of [-7, -4, 4, 7]) wb.add(G.box, '#fff', wx, 3.6, 5.53, 0, 0, 0, 1.8, 1.4, 0.06);
    g.add(new THREE.Mesh(wb.geo(), winMat));
    const om = frame('omega', 3.6, 2.6, { frame: '#2b3138', glow: 0.45 }); om.position.set(0, 4.9, 5.6); g.add(om);
    const tt = textPlane('오메가 연구소', 4.6, { bg: 'rgba(16,40,24,.95)', fg: '#8ce99a', size: 72, glow: 0.6, border: '#40c057' });
    tt.position.set(0, 7.8, 5.6); g.add(tt);
    place(g, lx, lz, 0, heightAt(lx, lz));
    box(lx, lz, 20.5, 11.5); reserve(lx, lz, 13);
    // 수조
    const tankKeys = ZZAL.poolUse('monster');
    [[-7, 8], [-3.5, 10], [3.5, 10], [7, 8]].forEach(([dx, dz], k) => {
      const x = lx + dx, z = L.z + dz;
      const t = new THREE.Group();
      t.add(B().add(G.cyl12, '#5c6670', 0, 0.25, 0, 0, 0, 0, 1.1, 0.5, 1.1).add(G.cyl12, '#5c6670', 0, 3.65, 0, 0, 0, 0, 1.1, 0.3, 1.1)
        .add(G.cyl6, '#3a424a', 0.9, 4.4, 0, 0, 0, 0.3, 0.07, 1.4, 0.07).mesh());
      const liquid = new THREE.Mesh(G.cyl20, new THREE.MeshStandardMaterial({ color: '#57f59a', transparent: true, opacity: 0.32, roughness: 0.1, emissive: '#1fbf5f', emissiveIntensity: 0.5, depthWrite: false }));
      liquid.scale.set(1.0, 3.0, 1.0); liquid.position.y = 2.0; t.add(liquid);
      const key = tankKeys.length ? tankKeys[(k * 5 + 3) % tankKeys.length] : 'experiment';
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: faceTex(key), color: '#b8ffd0' }));
      sp.scale.set(1.25, 1.25, 1); sp.position.y = 2.0; t.add(sp);
      tanks.push({ sp, k });
      place(t, x, z);
      circle(x, z, 1.15); footprints.push({ x, z, w: 2.4, d: 2.4 });
    });
    anims.push((dt, tm) => { for (const tk of tanks) { tk.sp.position.y = 2.0 + Math.sin(tm * 1.6 + tk.k) * 0.25; tk.sp.material.rotation = Math.sin(tm + tk.k) * 0.2; } });
    // 모니터
    [['pool:twitch', -2.2, '과거 영상'], ['experiment', 2.2, '실험 기록']].forEach(([key, dx, label]) => {
      const x = lx + dx, z = L.z + 4.5;
      const m = new THREE.Group();
      m.add(B().add(G.box, '#8a8f98', 0, 0.45, 0, 0, 0, 0, 2.4, 0.9, 1.0).add(G.box, '#2a2d33', 0, 1.6, -0.1, 0, 0, 0, 2.0, 1.4, 0.15)
        .add(G.box, '#2a2d33', 0, 1.0, -0.1, 0, 0, 0, 0.15, 0.4, 0.15).mesh());
      const scr = zzalPlane(key, 1.8, 1.2, { glow: 0.85 }); scr.position.set(0, 1.6, -0.02); m.add(scr);
      const lb = textPlane(label, 1.4, { bg: 'rgba(0,0,0,.75)', size: 44, glow: 0.4, family: '"Noto Sans KR",sans-serif', weight: 700 }); lb.position.set(0, 2.55, -0.05); m.add(lb);
      place(m, x, z, 0);
      box(x, z, 2.4, 1.0);
    });
    spots.oldkane = [lx, L.z + 1.5];
  }

  // ---------- 은평구 (도시) ----------
  function buildCity() {
    const Rg = BY_ID.city;
    const wc = canvas(256, 256), wg = wc.getContext('2d');
    const ec = canvas(256, 256), eg = ec.getContext('2d');
    wg.fillStyle = '#ffffff'; wg.fillRect(0, 0, 256, 256);
    eg.fillStyle = '#000'; eg.fillRect(0, 0, 256, 256);
    const R = rng(55);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = i * 64 + 14, y = j * 64 + 12;
      wg.fillStyle = '#6f8fa8'; wg.fillRect(x, y, 36, 34);
      wg.fillStyle = '#9fc3dd'; wg.fillRect(x + 3, y + 3, 30, 12);
      if (R() < 0.55) { eg.fillStyle = R() < 0.5 ? '#ffd88a' : '#fff1c4'; eg.fillRect(x, y, 36, 34); }
    }
    const wt = texOf(wc), et = texOf(ec);
    wt.wrapS = wt.wrapT = et.wrapS = et.wrapT = THREE.RepeatWrapping;
    towerMat = seeThrough(new THREE.MeshStandardMaterial({ map: wt, vertexColors: true, roughness: 0.7, metalness: 0.1, emissive: '#ffffff', emissiveMap: et, emissiveIntensity: 0 }));
    const tb = B();
    const boards = [];
    // 가게·광고판 자리는 빌딩이 먹지 않게 비워 둠 (x0, x1, z0, z1)
    const keepOut = [[Rg.x - 14 - 6.5, Rg.x - 14 + 6.5, Rg.z - 22 - 5, Rg.z - 22 + 5.5], [Rg.x + 22 - 5, Rg.x + 22 + 5.5, Rg.z - 13 - 6.5, Rg.z - 13 + 6.5], [Rg.x - 21 - 3.5, Rg.x - 21 + 3.5, Rg.z + 14 - 3.5, Rg.z + 14 + 3.5]];
    for (let bz = -3; bz <= 3; bz++) for (let bx = -3; bx <= 3; bx++) {
      let cx = Rg.x + bx * 20 + 13, cz = Rg.z + bz * 20 + 13;
      const d = Math.hypot(cx - Rg.x, cz - Rg.z);
      if (d < 19 || d > Rg.r - 4) continue;
      if (heightAt(cx, cz) < 1) continue;
      let w = 10 + hash(bx, bz, 3) * 3, dd = 10 + hash(bx, bz, 4) * 3;
      const h = 12 + hash(bx, bz, 5) * 24;
      // 가게 자리와 겹치면 그쪽 면을 깎아서 1.5m 띄움
      let skip = false;
      for (const [x0, x1, z0, z1] of keepOut) {
        let ax0 = cx - w / 2, ax1 = cx + w / 2, az0 = cz - dd / 2, az1 = cz + dd / 2;
        if (ax1 + 1.5 <= x0 || ax0 - 1.5 >= x1 || az1 + 1.5 <= z0 || az0 - 1.5 >= z1) continue;
        // 덜 겹치는 방향으로 깎기
        const cuts = [[x0 - 1.5 - ax0, 'x1'], [ax1 - (x1 + 1.5), 'x0'], [z0 - 1.5 - az0, 'z1'], [az1 - (z1 + 1.5), 'z0']].filter(c => c[0] >= 7).sort((a, b) => b[0] - a[0]);
        if (!cuts.length) { skip = true; break; }
        const [len, side] = cuts[0];
        if (side === 'x1') ax1 = ax0 + len; else if (side === 'x0') ax0 = ax1 - len; else if (side === 'z1') az1 = az0 + len; else az0 = az1 - len;
        cx = (ax0 + ax1) / 2; cz = (az0 + az1) / 2; w = ax1 - ax0; dd = az1 - az0;
      }
      if (skip) continue;
      const hue = hash(bx, bz, 9);
      const tint = new THREE.Color().setHSL(hue, 0.18, 0.72 + hash(bx, bz, 2) * 0.12, THREE.SRGBColorSpace);
      const y0 = Math.min(heightAt(cx - w / 2, cz - dd / 2), heightAt(cx + w / 2, cz + dd / 2)) - 1;
      const geo = new THREE.BoxGeometry(w, h + 1, dd);
      // 면마다 UV 스케일
      const uv = geo.attributes.uv, nrm = geo.attributes.normal;
      for (let v = 0; v < uv.count; v++) {
        const nx = Math.abs(nrm.getX(v)), ny = Math.abs(nrm.getY(v));
        if (ny > 0.5) uv.setXY(v, 0.03, 0.03);
        else uv.setXY(v, uv.getX(v) * (nx > 0.5 ? dd : w) / 4.2, uv.getY(v) * h / 3.6);
      }
      tb.addM(geo, tint, mat4(cx, y0 + (h + 1) / 2, cz, 0, 0, 0, 1, 1, 1), [1, 1]);
      tb.addM(new THREE.BoxGeometry(w + 0.4, 0.5, dd + 0.4), '#7d8088', mat4(cx, y0 + h + 1.2, cz, 0, 0, 0, 1, 1, 1), null);
      box(cx, cz, w, dd);
      reserve(cx, cz, Math.max(w, dd) * 0.72);
      footprints.push({ x: cx, z: cz, w, d: dd, tower: true });
      boards.push({ cx, cz, w, dd, h, y0, bx, bz });
    }
    const tm = new THREE.Mesh(tb.geo(true), towerMat);
    tm.castShadow = true; tm.receiveShadow = true;
    scene.add(tm);
    // 옥상 전광판 (짤)
    const pools = [1, 7, 15, 17, 18, 19, 20, 21, 23, 31, 32, 33, 35, 36];
    boards.forEach((b, k) => {
      if (k % 2) return;
      const key = poolKey(pools[(k / 2) % pools.length]);
      const facing = Math.atan2(Rg.x - b.cx, Rg.z - b.cz);
      const sx = Math.round(Math.sin(facing)), sz = Math.round(Math.cos(facing));
      const g = new THREE.Group();
      const bw = 6.5, bh = 4.4;
      g.add(B().add(G.box, '#23262d', 0, 0, -0.15, 0, 0, 0, bw + 0.5, bh + 0.5, 0.25).add(G.box, '#3b404a', -bw / 3, -bh / 2 - 1, -0.3, 0, 0, 0, 0.25, 2, 0.25)
        .add(G.box, '#3b404a', bw / 3, -bh / 2 - 1, -0.3, 0, 0, 0, 0.25, 2, 0.25).mesh());
      const zp = zzalPlane(key, bw, bh, { glow: 0.55 }); g.add(zp);
      const ox = sx * (b.w / 2 - 1.2), oz = sz * (b.dd / 2 - 1.2);
      g.position.set(b.cx + ox * 0.6, b.y0 + b.h + 1.5 + bh / 2 + 1.2, b.cz + oz * 0.6);
      g.rotation.y = Math.atan2(sx, sz);
      scene.add(g);
    });
    // 큰 가게들
    const shop = (x, z, ry, key, text, color, w = 11, h = 6) => {
      const g = new THREE.Group();
      g.add(B().add(G.box, color, 0, h / 2, 0, 0, 0, 0, w, h, 8).add(G.box, '#2a2d33', 0, 1.4, 4.03, 0, 0, 0, w * 0.7, 2.8, 0.1)
        .add(G.box, '#d9d9d9', 0, h + 0.2, 0, 0, 0, 0, w + 0.4, 0.4, 8.4).mesh());
      const zp = zzalPlane(key, w * 0.62, 3.2, { glow: 0.6 }); zp.position.set(0, h + 2.3, 0.3); g.add(zp);
      g.add(B().add(G.box, '#23262d', 0, h + 2.3, 0.15, 0, 0, 0, w * 0.62 + 0.4, 3.6, 0.2).mesh());
      const tp = textPlane(text, Math.min(w * 0.9, 1.5 + text.length * 0.75), { bg: 'rgba(15,15,20,.92)', fg: '#ffe066', size: 72, glow: 0.8, border: '#ff6b6b' });
      tp.position.set(0, 3.6, 4.08); g.add(tp);
      const neon = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: '#ff4fa3' }));
      neon.position.set(0, 2.85, 4.1); g.add(neon); neonMats.push(neon.material);
      place(g, x, z, ry, heightAt(x, z) - 0.2);
      const rot = Math.abs(Math.sin(ry)) > 0.7;
      box(x, z, rot ? 8 : w, rot ? w : 8); reserve(x, z, w * 0.7);
    };
    shop(Rg.x - 14, Rg.z - 22, 0, 'pool:chicken', '코코닭 치킨 은평구점', '#ffcf8a');
    shop(Rg.x + 22, Rg.z - 13, -Math.PI / 2, 'pool:arcade', '은평 오락실', '#8f7be0');
    billboard('pool:rvelo', Rg.x - 21, Rg.z + 14, Math.PI / 2 + 0.3, 6, 4.4, { text: 'RVELO', legH: 3 });
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = Rg.x + Math.cos(a) * 17, z = Rg.z + Math.sin(a) * 17;
      if (!nearRes(x, z, 0.5) && heightAt(x, z) > 1) lamp(x, z, 4.4);
    }
    spots.bankrupt = [Rg.x - 3, Rg.z - 16.5];
  }

  // ---------- 동인천역 ----------
  function buildStation() {
    const S = BY_ID.station;
    const sx = S.x, sz = S.z + 15;
    const yS = heightAt(sx, sz);
    // 선로 끝: 바닷가 앞에서 멈춤
    let tL = 0, tR = 0;
    while (tL > -60 && heightAt(sx + tL - 1.6, sz + 9) > 0.9) tL -= 1.6;
    while (tR < 60 && heightAt(sx + tR + 1.6, sz + 9) > 0.9) tR += 1.6;
    tL = Math.min(tL, -22); tR = Math.max(tR, 22);
    pad(sx, sz + 3.5, 17.5, 10.5, 0, yS, 5);
    pad(sx + (tL + tR) / 2, sz + 9, (tR - tL) / 2, 2.3, 0, yS, 5);
    const g = new THREE.Group();
    g.add(B().add(G.box, '#8f8577', 0, -0.4, 0, 0, 0, 0, 34, 1.4, 11).add(G.box, '#e9e2d6', 0, 4, 0, 0, 0, 0, 30, 8, 9)
      .add(G.box, '#c7462f', 0, 8.3, 0, 0, 0, 0, 31, 0.6, 10).addM(prism(30, 9.5, 3), '#8c2f22', mat4(0, 8.6, 0, 0, 0, 0, 1, 1, 1))
      .add(G.box, '#3c4650', 0, 1.8, 4.53, 0, 0, 0, 6, 3.6, 0.1).add(G.box, '#f2c14e', 0, 6.4, 4.6, 0, 0, 0, 14, 2.4, 0.2)
      .add(G.box, '#5e6b7a', 0, 11.4, -1, 0, 0, 0, 3.6, 3.2, 3.6).add(G.cyl20, '#fff', 0, 11.6, 0.82, Math.PI / 2, 0, 0, 1.2, 0.1, 1.2)
      .add(G.box, '#222', 0, 11.9, 0.9, 0, 0, 0, 0.1, 0.8, 0.05).add(G.box, '#222', 0.25, 11.6, 0.9, 0, 0, -1.2, 0.08, 0.55, 0.05).mesh());
    const wb = B();
    for (const wx of [-12, -8.5, 8.5, 12]) wb.add(G.box, '#fff', wx, 3.4, 4.53, 0, 0, 0, 2.2, 2.2, 0.06);
    g.add(new THREE.Mesh(wb.geo(), winMat));
    const tp = textPlane('동인천역', 9, { fg: '#1e3a8a', size: 110, pad: 30, glow: 0.4 });
    tp.position.set(0, 6.4, 4.72); g.add(tp);
    place(g, sx, sz, 0, yS);
    box(sx, sz, 30.5, 9.5); reserve(sx, sz, 17);
    // 선로
    const tr = B();
    const ty = 0.05;
    for (let x = tL; x <= tR + 0.01; x += 1.6) tr.add(G.box, '#6b4a2b', x, ty, 0, 0, 0, 0, 0.35, 0.16, 2.6);
    const tm = (tL + tR) / 2, tl = tR - tL + 1.2;
    tr.add(G.box, '#9aa0a6', tm, ty + 0.15, -0.75, 0, 0, 0, tl, 0.14, 0.12).add(G.box, '#9aa0a6', tm, ty + 0.15, 0.75, 0, 0, 0, tl, 0.14, 0.12);
    // 선로 끝 차막이
    for (const ex of [tL - 0.9, tR + 0.9]) tr.add(G.box, '#c92a2a', ex, 0.55, 0, 0, 0, 0, 0.3, 0.9, 2.4).add(G.box, '#f8f9fa', ex, 0.75, 0, 0, 0, 0, 0.32, 0.18, 2.42);
    const trm = tr.mesh(); trm.castShadow = false;
    place(trm, sx, sz + 9, 0, yS);
    for (const ex of [tL - 0.9, tR + 0.9]) box(sx + ex, sz + 9, 0.6, 2.4);
    // 승강장 · 지붕 · 의자 · 1호선 표지
    const pl = B();
    pl.add(G.box, '#b5ada0', 0, 0.35, 0, 0, 0, 0, 28, 0.7, 2.6).add(G.box, '#ffd43b', 0, 0.71, 1.15, 0, 0, 0, 28, 0.02, 0.22);
    for (let k = -3; k <= 3; k++) pl.add(G.cyl8, '#5c6670', k * 4, 2.1, -0.6, 0, 0, 0, 0.1, 2.8, 0.1);
    pl.add(G.box, '#1e5bc6', 0, 3.55, -0.05, -0.08, 0, 0, 28.6, 0.12, 2.3).add(G.box, '#173f8a', 0, 3.45, 1.08, 0, 0, 0, 28.6, 0.25, 0.08);
    for (const bx of [-10, -2, 6]) pl.add(G.box, '#6b4a2b', bx, 1.15, -0.5, 0, 0, 0, 2.0, 0.08, 0.5).add(G.box, '#6b4a2b', bx, 1.45, -0.74, 0.2, 0, 0, 2.0, 0.45, 0.06)
      .add(G.box, '#3a3a40', bx - 0.85, 0.92, -0.5, 0, 0, 0, 0.08, 0.42, 0.45).add(G.box, '#3a3a40', bx + 0.85, 0.92, -0.5, 0, 0, 0, 0.08, 0.42, 0.45);
    const plm = pl.mesh();
    place(plm, sx, sz + 6.2, 0, yS);
    box(sx, sz + 6.2, 28, 2.4);
    const ln = textPlane('1  동인천 ↔ 뭉탱이월드  (마하 9 급행)', 7, { bg: '#1e5bc6', fg: '#fff', size: 56, glow: 0.4 });
    ln.position.set(sx, yS + 3.0, sz + 7.5);
    scene.add(ln);
    // 버스 정류장
    const bs = new THREE.Group();
    bs.add(B().add(G.box, '#2f3542', 0, 2.8, 0, 0, 0, 0, 5.2, 0.2, 2.2).add(G.box, '#2f3542', -2.4, 1.4, -0.8, 0, 0, 0, 0.14, 2.8, 0.14)
      .add(G.box, '#2f3542', 2.4, 1.4, -0.8, 0, 0, 0, 0.14, 2.8, 0.14).add(G.box, '#6b4a2b', 0, 0.55, -0.6, 0, 0, 0, 3.8, 0.12, 0.6)
      .add(G.box, '#1e5bc6', 3.4, 2.4, 0.4, 0, 0, 0, 1.2, 0.9, 0.1).add(G.cyl6, '#ccc', 3.4, 1.0, 0.4, 0, 0, 0, 0.05, 2, 0.05).mesh());
    const glass = new THREE.Mesh(G.box, glassMat); glass.scale.set(4.8, 2.3, 0.05); glass.position.set(0, 1.55, -0.95); bs.add(glass);
    const bt = textPlane('동인천역', 2.6, { bg: '#1e5bc6', fg: '#fff', size: 60, glow: 0.5 }); bt.position.set(0, 3.25, 1.12); bs.add(bt);
    const bsx = S.x + 6, bsz = S.z - 8;
    place(bs, bsx, bsz, Math.PI);
    box(bsx, bsz + 0.6, 5.2, 0.6); reserve(bsx, bsz, 3.5);
    spots.busstop = [bsx, bsz - 2.2];
    spots.standee = [bsx + 5, bsz - 2.2];
    billboard('pool:kanetv', S.x - 12, S.z - 10, Math.PI + 0.25, 6, 4, { text: '케인TV' });
    for (const lx of [-14, -6, 14]) lamp(S.x + lx, S.z + 6, 4);
  }

  // ---------- 사막 · 해변 · 늪 · 설원 · 숲 ----------
  function buildDesert() {
    const D = BY_ID.desert;
    const pyr = (x, z, s) => {
      const y0 = heightAt(x, z) - 1;
      const g = new THREE.Group();
      g.add(B().add(G.cone4, '#dcbc7d', 0, s * 0.5, 0, 0, Math.PI / 4, 0, s * 0.72, s, s * 0.72).mesh());
      const n = new THREE.Mesh(noseGeo('#e2ad8b', '#5a2e22', s / 9), MAT);
      n.position.set(0, s * 0.18, s * 0.33); n.rotation.x = 0.35; n.castShadow = true; g.add(n);
      g.position.set(x, y0, z); g.rotation.y = Math.atan2(D.x - x, D.z - z);
      scene.add(g);
      // 몸 높이에서의 피라미드 단면 (옆면은 실제 모양 충돌이 막음)
      const hs = s * 0.509 * (1 - 1.5 / s);
      obox(x, z, hs * 2, hs * 2, g.rotation.y, false); reserve(x, z, s * 0.85);
    };
    pyr(D.x + 18, D.z - 18, 15);
    pyr(D.x + 26, D.z + 8, 9);
    billboard('pool:robot', D.x - 15, D.z + 16, Math.PI * 0.75, 5, 6.5, { text: '마징가 코', legH: 1.4 });
  }
  function buildBeach() {
    const Bc = BY_ID.beach;
    const R = rng(88);
    for (let k = 0; k < 7; k++) {
      const x = Bc.x - 8 + R() * 20, z = Bc.z - 22 + R() * 44;
      if (heightAt(x, z) < 0.6 || Math.hypot(x - Bc.x, z - Bc.z) < 15 || nearRes(x, z, 1)) continue;
      const col = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c'][k % 4];
      const u = B().add(G.cyl6, '#ddd', 0, 1.2, 0, 0.1, 0, 0, 0.05, 2.4, 0.05)
        .addM(G.cone12, (cx, cy, cz) => ((Math.floor((Math.atan2(cz, cx) + Math.PI) / (Math.PI / 6))) % 2 ? '#ffffff' : col), mat4(0, 2.45, 0.12, 0.1, 0, 0, 1.5, 0.6, 1.5))
        .add(G.box, '#ffffff', 1.0, 0.3, 0.8, 0, 0.4, 0, 0.8, 0.12, 1.8).add(G.box, col, 1.0, 0.5, 0.0, -0.6, 0.4, 0, 0.8, 0.1, 0.6);
      place(u.mesh(), x, z, R() * 6);
      circle(x, z, 0.3); reserve(x, z, 2);
    }
    billboard('pool:rvelo', Bc.x - 12, Bc.z - 12, -Math.PI / 2 - 0.4, 5.5, 4.2, { text: 'RVELO 여름 컬렉션' });
    const ball = new THREE.Mesh(G.sph16, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
    ball.scale.setScalar(0.35); place(ball, Bc.x + 4, Bc.z + 18, 0, heightAt(Bc.x + 4, Bc.z + 18) + 0.35);
  }
  function buildSwamp() {
    const W = BY_ID.swamp;
    const x = W.x + 20, z = W.z - 17;
    const g = new THREE.Group();
    g.add(B().add(G.box, '#7d7466', 0, -0.4, 0, 0, 0, 0, 8, 1.2, 11).add(G.box, '#d8d2c4', 0, 2.5, 0, 0, 0, 0, 7, 5, 10)
      .addM(prism(7.6, 10.6, 3.2), '#5d4a3a', mat4(0, 5, 0, 0, Math.PI / 2, 0, 1, 1, 1)).add(G.box, '#d8d2c4', 0, 6.5, 4.2, 0, 0, 0, 2.2, 3.5, 2.2)
      .add(G.cone4, '#5d4a3a', 0, 9.3, 4.2, 0, Math.PI / 4, 0, 1.8, 2.2, 1.8).add(G.box, '#f1f3f5', 0, 11.3, 4.2, 0, 0, 0, 0.18, 1.6, 0.18)
      .add(G.box, '#f1f3f5', 0, 11.6, 4.2, 0, 0, 0, 0.9, 0.18, 0.18).add(G.box, '#4a3523', 0, 1.3, 5.03, 0, 0, 0, 1.6, 2.6, 0.1)
      .add(G.cyl12, '#c9a64a', 0, 7.4, 4.2, 0, 0, 0, 0.45, 0.6, 0.45).add(G.cone12, '#c9a64a', 0, 7.85, 4.2, 0, 0, 0, 0.35, 0.3, 0.35)
      .add(G.box, '#7d7466', 0, 0.2, 5.6, 0, 0, 0, 2.4, 0.3, 1.0).mesh());
    const swb = B({ ao: false, jitter: false });
    for (const sxw of [-3.52, 3.52]) for (const wz of [-3, 0, 3]) swb.add(G.box, '#fff', sxw, 2.8, wz, 0, 0, 0, 0.08, 1.8, 0.9);
    g.add(new THREE.Mesh(swb.geo(), winMat));
    const cs = zzalPlane('pool:cross', 2.0, 2.4, { glow: 0.35 }); cs.position.set(0, 6.6, 5.32); g.add(cs);
    const tp = textPlane('장염 퇴치 기도원', 4.4, { bg: 'rgba(40,52,20,.92)', fg: '#d8f5a2', size: 64, glow: 0.4 }); tp.position.set(0, 4.4, 5.1); g.add(tp);
    const wry = Math.atan2(W.x - x, W.z - z), wy = Math.max(0.6, heightAt(x, z));
    pad(x, z, 4.6, 6.6, wry, wy, 4);
    place(g, x, z, wry, wy);
    obox(x, z, 7.3, 10.3, wry); reserve(x, z, 8);
    // 독 거품
    const N = 40, bp = new Float32Array(N * 3), bs = [];
    const R = rng(66);
    for (let k = 0; k < N; k++) {
      let px = 0, pz = 0;
      for (let t = 0; t < 30; t++) { px = W.x + (R() - 0.5) * 80; pz = W.z + (R() - 0.5) * 80; if (heightAt(px, pz) < -0.2 && regionAt(px, pz).id === 'swamp') break; }
      bs.push([px, pz, R()]);
    }
    const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    const bub = new THREE.Points(bgeo, new THREE.PointsMaterial({ color: '#b6f06a', size: 0.45, transparent: true, opacity: 0.85 }));
    bub.frustumCulled = false; scene.add(bub);
    anims.push((dt, t) => {
      for (let k = 0; k < N; k++) { const [px, pz, ph] = bs[k]; const u = (t * 0.5 + ph) % 1; bp[k * 3] = px + Math.sin(t + k) * 0.2; bp[k * 3 + 1] = u * 0.9; bp[k * 3 + 2] = pz; }
      bgeo.attributes.position.needsUpdate = true;
    });
  }
  function buildSnow() {
    const Sn = BY_ID.snow;
    const x = Sn.x + 16, z = Sn.z + 12;
    const g = new THREE.Group();
    g.add(B().add(G.hemi, '#f5f9ff', 0, 0, 0, 0, 0, 0, 3.6, 3.0, 3.6).add(G.cyl12, '#f5f9ff', 0, 0.9, 3.2, Math.PI / 2, 0, 0, 1.1, 1.8, 1.1)
      .add(G.cyl12, '#2b2f38', 0, 0.85, 4.12, Math.PI / 2, 0, 0, 0.78, 0.05, 0.78)
      .add(G.torus, '#d6e4f5', 0, 0.9, 0, Math.PI / 2, 0, 0, 3.52, 3.52, 0.5).add(G.torus, '#d6e4f5', 0, 1.8, 0, Math.PI / 2, 0, 0, 3.08, 3.08, 0.5)
      .add(G.torus, '#d6e4f5', 0, 2.5, 0, Math.PI / 2, 0, 0, 2.1, 2.1, 0.5).add(G.torus, '#d6e4f5', 0, 0.9, 3.2, 0, 0, 0, 1.12, 1.12, 0.6)
      .addM(blob(17, 1, 0.12), '#eef5ff', mat4(-3.6, 0.1, 2.4, 0, 0, 0, 1.4, 0.6, 1.2)).addM(blob(18, 1, 0.12), '#eef5ff', mat4(3.4, 0.1, 2.0, 0, 0, 0, 1.1, 0.5, 1.0))
      .add(G.cyl6, '#5a3a1a', 1.6, 1.0, 4.2, 0, 0, 0, 0.05, 2.0, 0.05).mesh());
    const igl = new THREE.Mesh(G.box, lampMat); igl.scale.set(0.2, 0.28, 0.2); igl.position.set(1.6, 2.1, 4.2); g.add(igl);
    const igg = new THREE.Sprite(glowMat); igg.scale.set(2, 2, 1); igg.position.set(1.6, 2.1, 4.35); g.add(igg); lamps.push({ x, z, glow: igg });
    const tp = textPlane('할아방탱이 집', 3.2, { bg: 'rgba(30,60,110,.92)', fg: '#e7f5ff', size: 60, glow: 0.35 }); tp.position.set(0, 3.6, 2.2); g.add(tp);
    const iry = Math.atan2(Sn.x - x, Sn.z - z), iy = heightAt(x, z);
    pad(x, z + 0, 4.6, 5.6, iry, iy, 5);
    place(g, x, z, iry, iy - 0.2);
    circle(x, z, 3.6); reserve(x, z, 6);
  }
  function buildForest() {
    const F = BY_ID.forest;
    const x = F.x - 20, z = F.z - 16;
    const g = new THREE.Group();
    const b = B().add(new THREE.CylinderGeometry(1.4, 2.4, 9, 8), '#5e3f22', 0, 4.5, 0);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; b.add(new THREE.CylinderGeometry(0.3, 0.7, 4, 6), '#5e3f22', Math.cos(a) * 2, 0.6, Math.sin(a) * 2, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
    [[0, 11, 0, 6], [4, 10, 1, 4], [-4, 10.5, -1, 4.2], [1, 13.5, -2, 4], [-2, 12, 3.5, 3.6], [2.5, 9.5, -3.5, 3.4]].forEach(([cx, cy, cz2, s], k) =>
      b.add(G.ico, k % 2 ? '#2e7d32' : '#3a8f3c', cx, cy, cz2, k, k * 0.7, 0, s, s * 0.8, s));
    g.add(b.mesh());
    const tp = textPlane('춘잣 나무', 3, { bg: 'rgba(30,70,30,.92)', fg: '#d3f9d8', size: 60, glow: 0.35 }); tp.position.set(0, 2.6, 2.6); g.add(tp);
    place(g, x, z, Math.atan2(F.x - x, F.z - z), heightAt(x, z) - 0.3);
    circle(x, z, 2.6); reserve(x, z, 8);
  }
  function buildSigns() {
    for (const Rg of REGIONS) {
      if (Rg.id === 'town' || !Rg.mid) continue;
      const dx = Rg.mid[0] - Rg.x, dz = Rg.mid[1] - Rg.z, L = Math.hypot(dx, dz);
      const ux = dx / L, uz = dz / L;
      const x = Rg.x + ux * (Rg.r * 0.92) + uz * 4.5, z = Rg.z + uz * (Rg.r * 0.92) - ux * 4.5;
      if (heightAt(x, z) < 0.6) continue;
      signpost(Rg.name, x, z, Math.atan2(ux, uz));
    }
    signpost('뭉탱이 마을', 6, 30, 0);
  }

  // ---------- 흩뿌리기 ----------
  function scatter(seed) {
    const R = rng(seed + 5);
    for (let gz = -HALF + 6; gz < HALF - 6; gz += 3) for (let gx = -HALF + 6; gx < HALF - 6; gx += 3) {
      const x = gx + R() * 3, z = gz + R() * 3, r = R(), ry = R() * 6.28, s = 0.8 + R() * 0.45, tint = 0.9 + R() * 0.18;
      const h = heightAt(x, z), reg = regionAt(x, z).id;
      if (h < 0.5) {
        if (reg === 'swamp' && h > -1.3 && h < 0.1 && r < 0.12) plant('lily', x, z, ry, 0.7 + R() * 0.6, 1, 0.2);
        // 물가 갈대 (늪 · 들판 연못)
        else if (h >= 0.05 && (reg === 'swamp' ? r < 0.3 : reg === 'wild' || reg === 'forest' ? r < 0.12 : false)) plant('reed', x, z, ry, 0.8 + hash(gx, gz, 3) * 0.5, 0.9 + hash(gx, gz, 4) * 0.2);
        continue;
      }
      if (roadAt(x, z) > 0.03) continue;
      // 보스 결투장은 넓게 비워 두고, 가장자리는 나무를 성기게
      let ad = 999;
      for (const Rg of REGIONS) if (Rg.id !== 'town') ad = Math.min(ad, Math.hypot(x - Rg.x, z - Rg.z));
      if (ad < 20 || Math.hypot(x, z) < 21 || nearRes(x, z, 0.8)) continue;
      const thin = ad < 29 && R() < 0.65 - (ad - 20) * 0.05;
      switch (reg) {
        case 'forest':
          if (thin && r < 0.35) plant('bush', x, z, ry, s * 0.8, tint);
          else if (r < 0.2) plant('tree2', x, z, ry, s, tint);
          else if (r < 0.3) plant('tree', x, z, ry, s, tint);
          else if (r < 0.35) plant('pine', x, z, ry, s, tint);
          else if (r < 0.38) plant('mushroom', x, z, ry, 0.7 + R() * 0.9, 1);
          else if (r < 0.45) plant('bush', x, z, ry, s, tint);
          else if (r < 0.46) plant('rock', x, z, ry, s, 1);
          break;
        case 'desert':
          if (r < 0.03) { const q = hash(gx, gz, 11); plant(q < 0.45 ? 'cactus' : q < 0.75 ? 'opuntia' : 'cactus2', x, z, ry, q < 0.45 ? s : s * 1.1, 1); }
          else if (r < 0.038) plant('noserock', x, z, ry, 0.8 + R() * 0.7, 1);
          else if (r < 0.05) plant('rock', x, z, ry, s, 1.05);
          else if (r < 0.06) plant('boulder', x, z, ry, s, 1.1);
          break;
        case 'snow':
          if (thin && r < 0.11) { if (r < 0.03) plant('rock', x, z, ry, s, 1.1); }
          else if (r < 0.11) plant('snowpine', x, z, ry, s, 1);
          else if (r < 0.116) plant('snowman', x, z, ry, 0.9, 1);
          else if (r < 0.13) plant('crystal', x, z, ry, s, 1);
          else if (r < 0.14) plant('rock', x, z, ry, s, 1.1);
          break;
        case 'beach':
          if (r < 0.03) plant('palm', x, z, ry, s, 1);
          else if (r < 0.034) plant('rock', x, z, ry, s * 0.7, 1);
          else if (r < 0.045) plant('drift', x, z, ry, s, 1);
          else if (r < 0.1) plant('shell', x, z, ry, 0.8 + hash(gx, gz, 6) * 0.6, 1);
          break;
        case 'swamp':
          if (r < 0.06) plant('deadtree', x, z, ry, s, 1);
          else if (r < 0.08) plant('bush', x, z, ry, s, 0.7);
          else if (r < 0.09) plant('mushroom', x, z, ry, 0.6, 0.85);
          else if (r < 0.16 && h < 1.4) plant('reed', x, z, ry, 0.8 + hash(gx, gz, 3) * 0.5, 0.85 + hash(gx, gz, 4) * 0.2);
          break;
        case 'lab':
          if (r < 0.012) plant('rock', x, z, ry, s, 1);
          break;
        case 'town':
          if (r < 0.03) plant('tree', x, z, ry, s, tint);
          break;
        case 'city': case 'station':
          break;
        default:
          if (r < 0.03) plant('tree', x, z, ry, s, tint);
          else if (r < 0.04) plant('pine', x, z, ry, s, tint);
          else if (r < 0.055) plant('bush', x, z, ry, s, tint);
          else if (r < 0.065) plant('rock', x, z, ry, s, 1);
          else if (r < 0.068) plant('boulder', x, z, ry, s, 1);
          else if (r < 0.1) {
            INST.flower = INST.flower || [];
            INST.flower.push([x, h - 0.02, z, ry, 0.8 + R() * 0.5, ['#ff8fab', '#ffd43b', '#ffffff', '#b197fc'][Math.floor(R() * 4)]]);
          }
      }
    }
    // 풀
    const tuftStep = quality.mobile ? 3.2 : 2.2;
    for (let gz = -HALF + 6; gz < HALF - 6; gz += tuftStep) for (let gx = -HALF + 6; gx < HALF - 6; gx += tuftStep) {
      const x = gx + R() * tuftStep, z = gz + R() * tuftStep;
      const reg = regionAt(x, z).id;
      if (!(reg === 'wild' || reg === 'forest' || reg === 'town')) continue;
      const h = heightAt(x, z);
      if (h < 0.6 || roadAt(x, z) > 0.02 || Math.hypot(x, z) < 18.5 || R() > 0.4 || nearRes(x, z, 0)) continue;
      INST.tuft = INST.tuft || [];
      INST.tuft.push([x, h - 0.03, z, R() * 6, 0.8 + R() * 0.7, 0.85 + R() * 0.3]);
    }
  }

  // ---------- 하늘 · 바다 · 빛 ----------
  const waterU = { uTime: { value: 0 } };
  function buildEnv(renderer) {
    // 하늘
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunCol: { value: new THREE.Color() }, sunVis: { value: 1 }, moon: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunVis; uniform float moon; varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir); float y = d.y; vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y,0.0,1.0), 0.55)) : mix(hor, bot, clamp(-y*4.0,0.0,1.0));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        float disc = mix(smoothstep(0.9985, 0.9992, s), smoothstep(0.9993, 0.9996, s), moon);
        c += sunCol * (disc * 1.6 + pow(s, 14.0) * 0.28 * (1.0 - moon*0.7)) * sunVis;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        }`,
    });
    env.sky = new THREE.Mesh(new THREE.SphereGeometry(470, 32, 16), skyMat);
    env.sky.frustumCulled = false; env.sky.renderOrder = -10;
    scene.add(env.sky);
    // 별
    const sp = [], R = rng(9);
    for (let i = 0; i < 900; i++) { const a = R() * Math.PI * 2, y = 0.05 + R() * 0.95, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 440, y * 440, Math.sin(a) * r * 440); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    env.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    env.stars.frustumCulled = false; scene.add(env.stars);
    // 구름
    env.clouds = [];
    const cmat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25, transparent: true, opacity: 0.94 });
    for (let k = 0; k < 16; k++) {
      const b = B();
      const n = 4 + Math.floor(R() * 4);
      for (let i = 0; i < n; i++) b.add(G.ico1, '#ffffff', (i - n / 2) * 4.5 + R() * 2, R() * 2, (R() - 0.5) * 6, R(), R(), 0, 4 + R() * 3, 2.6 + R() * 1.5, 3.5 + R() * 2);
      const m = new THREE.Mesh(b.geo(), cmat);
      m.position.set((R() - 0.5) * 520, 70 + R() * 30, (R() - 0.5) * 520);
      m.rotation.y = R() * 6;
      scene.add(m); env.clouds.push(m);
    }
    env.cloudMat = cmat;
    // 바다
    const wg = new THREE.PlaneGeometry(900, 900, quality.mobile ? 120 : 220, quality.mobile ? 120 : 220);
    wg.rotateX(-Math.PI / 2);
    const wm = new THREE.MeshStandardMaterial({ color: '#2f8fd6', transparent: true, opacity: 0.86, roughness: 0.16, metalness: 0.1 });
    wm.onBeforeCompile = sh => {
      sh.uniforms.uTime = waterU.uTime;
      // 물결 높이와 그 기울기(노멀)를 같은 식에서 계산 → 매끈하게 반짝이는 물
      sh.vertexShader = 'uniform float uTime;\nvarying vec3 vWp;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', `
        float wx = position.x, wz = position.z;
        float dX = cos(wx*0.17 + uTime*1.2)*0.0187 + cos((wx+wz)*0.08 + uTime*0.6)*0.0104;
        float dZ = -sin(wz*0.21 + uTime*1.0)*0.0189 + cos((wx+wz)*0.08 + uTime*0.6)*0.0104;
        vec3 objectNormal = normalize(vec3(-dX, 1.0, -dZ));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3( tangent.xyz );
        #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += sin(wx*0.17 + uTime*1.2)*0.11 + cos(wz*0.21 + uTime*1.0)*0.09 + sin((wx+wz)*0.08 + uTime*0.6)*0.13;
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      // 잔물결: 픽셀마다 노멀을 살짝 흔들어 햇빛이 자글자글 반사
      const SW = BY_ID.swamp;
      sh.fragmentShader = 'uniform float uTime;\nvarying vec3 vWp;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        {
          // 늪 물: 탁한 녹갈색 + 개구리밥 점
          float sw = 1.0 - smoothstep(${(SW.r * 0.72).toFixed(1)}, ${(SW.r * 1.15).toFixed(1)}, distance(vWp.xz, vec2(${SW.x.toFixed(1)}, ${SW.z.toFixed(1)})));
          vec2 cell = floor(vWp.xz * 2.2);
          float dw = step(0.78, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453));
          float blob = smoothstep(0.35, 0.75, sin(vWp.x * 0.31 + sin(vWp.z * 0.23) * 2.0) * 0.5 + 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.1, 0.03), sw * 0.88);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.3, 0.04), sw * dw * blob * 0.85);
          diffuseColor.a = mix(diffuseColor.a, 0.95, sw);
        }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 q = vWp.xz;
          float rx = sin(q.x*0.9 + q.y*0.35 + uTime*2.1)*0.5 + sin(q.x*2.3 - q.y*1.1 + uTime*3.3)*0.3 + sin(q.y*3.1 + uTime*2.7)*0.2;
          float rz = sin(q.y*1.1 - q.x*0.4 + uTime*1.8)*0.5 + sin(q.y*2.7 + q.x*1.3 - uTime*2.9)*0.3 + sin(q.x*3.4 - uTime*2.4)*0.2;
          vec3 rn = normalize(vec3(rx*0.09, 1.0, rz*0.09));
          normal = normalize(normal + (viewMatrix * vec4(rn - vec3(0.0, 1.0, 0.0), 0.0)).xyz);
        }`);
    };
    env.water = new THREE.Mesh(wg, wm);
    env.water.receiveShadow = true;
    env.water.frustumCulled = false;
    scene.add(env.water);
    env.waterMat = wm;
    // 빛
    env.hemi = new THREE.HemisphereLight('#e4f2ff', '#6b7a4a', 0.68);
    scene.add(env.hemi);
    env.sun = new THREE.DirectionalLight('#fff1d2', 0.95);
    env.sun.castShadow = true;
    const ss = quality.mobile ? 1024 : 2048;
    env.sun.shadow.mapSize.set(ss, ss);
    const sc = env.sun.shadow.camera;
    sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 220;
    env.sun.shadow.bias = -0.0006;
    env.sun.shadow.normalBias = 0.14; // 매끈한 면에서 삼각형 모양 그림자 얼룩(그림자 경계 문제)이 안 생기게
    scene.add(env.sun); scene.add(env.sun.target);
    env.lantern = new THREE.PointLight('#ffd08a', 0, 16, 1.6);
    scene.add(env.lantern);
    scene.fog = new THREE.Fog('#c9e3fb', 70, 260);
    // 눈 · 반딧불
    const sn = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) { sn[i * 3] = (R() - 0.5) * 60; sn[i * 3 + 1] = R() * 30; sn[i * 3 + 2] = (R() - 0.5) * 60; }
    const sng = new THREE.BufferGeometry(); sng.setAttribute('position', new THREE.BufferAttribute(sn, 3));
    env.snow = new THREE.Points(sng, new THREE.PointsMaterial({ color: '#ffffff', size: 0.18, transparent: true, opacity: 0 }));
    env.snow.frustumCulled = false; scene.add(env.snow);
    const ff = new Float32Array(90 * 3), ffs = [];
    for (let i = 0; i < 90; i++) ffs.push([(R() - 0.5) * 50, 0.5 + R() * 3, (R() - 0.5) * 50, R() * 7]);
    const ffg = new THREE.BufferGeometry(); ffg.setAttribute('position', new THREE.BufferAttribute(ff, 3));
    env.flies = new THREE.Points(ffg, new THREE.PointsMaterial({ color: '#d8ff7a', size: 0.22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    env.flies.frustumCulled = false; scene.add(env.flies);
    env.fliesSeed = ffs;
    void renderer;
  }
  const PAL = {
    day: { top: '#3f86d8', hor: '#c4e2ff', bot: '#8aa7c4', fog: '#cfe5fa', hemiS: '#e4f2ff', hemiG: '#6b7a4a', hemiI: 0.5, sunC: '#fff1d2', sunI: 1.4, water: '#2f8fd6' },
    dusk: { top: '#2f3f86', hor: '#ffa26e', bot: '#5c4a66', fog: '#e3a587', hemiS: '#ffd2b0', hemiG: '#4a3f3a', hemiI: 0.42, sunC: '#ffad6b', sunI: 1.1, water: '#3d6fa8' },
    night: { top: '#050817', hor: '#1b2552', bot: '#0b0f22', fog: '#141a3a', hemiS: '#5468b8', hemiG: '#141726', hemiI: 0.34, sunC: '#b4c6ff', sunI: 0.42, water: '#16305a' },
  };
  const _A = new THREE.Color(), _Bc = new THREE.Color(), _Cc = new THREE.Color();
  function mix3(k, kd, n) {
    _A.set(PAL.day[k]).lerp(_Bc.set(PAL.dusk[k]), kd);
    return _A.lerp(_Cc.set(PAL.night[k]), n);
  }
  const day = { n: 0, kd: 0, dir: new THREE.Vector3(0, 1, 0), lightI: 1, local: { fogNear: 70, fogFar: 260, tint: new THREE.Color('#ffffff'), tintK: 0 } };
  function setDay(ph) {
    let elev, az, moon = 0;
    if (ph >= 0.95 || ph < 0.62) {
      const u = ((ph - 0.95 + 1) % 1) / 0.67;
      const s = Math.sin(u * Math.PI);
      day.n = 1 - smooth(0.0, 0.22, s);
      day.kd = 1 - smooth(0.12, 0.45, s);
      elev = s * 1.1; az = Math.PI * (1 - u);
      day.lightI = smooth(0, 0.2, s);
    } else {
      const v = (ph - 0.62) / 0.33, s = Math.sin(v * Math.PI);
      day.n = 1; day.kd = 0; moon = 1;
      elev = 0.35 + s * 0.8; az = Math.PI * (1 - v);
      day.lightI = smooth(0, 0.25, s) * 0.9 + 0.1;
    }
    day.dir.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), 0.4 * Math.cos(elev)).normalize();
    day.moon = moon;
    return day;
  }
  function applyEnv(cam, focus) {
    const n = day.n, kd = day.kd;
    const u = env.sky.material.uniforms;
    u.top.value.copy(mix3('top', kd, n)); u.hor.value.copy(mix3('hor', kd, n)); u.bot.value.copy(mix3('bot', kd, n));
    u.sunDir.value.copy(day.dir); u.sunCol.value.copy(mix3('sunC', kd, n)); u.sunVis.value = day.moon ? 0.9 : 1 - n * 0.9; u.moon.value = day.moon;
    env.sky.position.copy(cam.position);
    env.stars.position.copy(cam.position);
    env.stars.material.opacity = n * 0.95;
    const fog = mix3('fog', kd, n).clone();
    const L = day.local;
    fog.lerp(L.tint, L.tintK * (1 - n * 0.5));
    scene.fog.color.copy(fog);
    scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
    u.hor.value.lerp(fog, 0.5);
    env.hemi.color.copy(mix3('hemiS', kd, n)); env.hemi.groundColor.copy(mix3('hemiG', kd, n));
    env.hemi.intensity = lerp(PAL.day.hemiI, PAL.night.hemiI, n) * (1 - kd * 0.15);
    env.sun.color.copy(mix3('sunC', kd, n));
    env.sun.intensity = (day.moon ? PAL.night.sunI : lerp(PAL.day.sunI, PAL.dusk.sunI, kd)) * day.lightI;
    // 그림자 카메라를 플레이어 쪽으로 (텍셀 스냅)
    const snap = 84 / env.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap, fy = heightAt(focus.x, focus.z);
    env.sun.target.position.set(fx, fy, fz);
    env.sun.position.set(fx + day.dir.x * 110, fy + day.dir.y * 110, fz + day.dir.z * 110);
    env.waterMat.color.copy(mix3('water', kd, n));
    env.cloudMat.color.copy(mix3('hemiS', kd, n)).lerp(_Cc.set('#ffffff'), 0.4 * (1 - n));
    env.cloudMat.emissiveIntensity = 0.25 * (1 - n) + 0.04;
    // 밤 불빛
    winMat.emissiveIntensity = n * 0.95;
    lampMat.emissiveIntensity = 0.2 + n * 1.4;
    glowMat.opacity = n * 0.85;
    if (towerMat) towerMat.emissiveIntensity = n * 1.1;
    for (const m of neonMats) m.color.setHSL((performance.now() / 4000) % 1, 0.9, 0.6, THREE.SRGBColorSpace);
    env.lantern.position.set(focus.x, fy + 3, focus.z);
    env.lantern.intensity = n * 0.9;
  }

  // ---------- 미니맵 ----------
  function buildMinimap() {
    const S = 400;
    minimap = canvas(S, S);
    const g = minimap.getContext('2d'), im = g.createImageData(S, S);
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const x = -HALF + px + 0.5, z = -HALF + py + 0.5, h = heightAt(x, z);
      const o = (py * S + px) * 4;
      if (h < 0.05) {
        const d = clamp(-h / 6, 0, 1);
        im.data[o] = lerp(88, 30, d); im.data[o + 1] = lerp(170, 90, d); im.data[o + 2] = lerp(225, 170, d);
      } else {
        const k = nearestIdx(x, z), sh = clamp(1 + (heightAt(x - 1, z - 1) - h) * 0.35, 0.7, 1.25);
        for (let ch = 0; ch < 3; ch++) { const v = CL[k * 3 + ch]; im.data[o + ch] = clamp((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255 * sh, 0, 255); }
      }
      im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.fillStyle = 'rgba(70,50,40,.85)';
    for (const f of footprints) g.fillRect(f.x + HALF - f.w / 2, f.z + HALF - f.d / 2, f.w, f.d);
    for (const [type, list] of Object.entries(INST)) {
      if (!['tree', 'tree2', 'pine', 'snowpine', 'palm', 'deadtree'].includes(type)) continue;
      g.fillStyle = type === 'snowpine' ? 'rgba(40,90,70,.6)' : type === 'palm' ? 'rgba(40,140,70,.65)' : 'rgba(20,80,30,.55)';
      for (const it of list) { g.beginPath(); g.arc(it[0] + HALF, it[2] + HALF, 1.5, 0, 7); g.fill(); }
    }
  }

  // ---------- 빌드 ----------
  const culls = [];
  function cull(obj, far = 160) { culls.push({ o: obj, x: obj.position.x, z: obj.position.z, far }); return obj; }
  function kit() {
    return {
      THREE, scene, B, G, MAT, hex, mat4, prism, blob, grad, heightAt, regionAt, roadAt, nearRes, blocked, reserve, circle, box, obox, pad, place, lamp, house,
      billboard, signpost, frame, textPlane, textCanvas, zzalPlane, faceTex, statueDisc, noseGeo, crownGeo, poolKey, anims, lamps, glowMat, lampMat,
      winMat, glassMat, neonMats, footprints, REGIONS, BY_ID, roads, rng, hash, smooth, clamp, lerp, spots, quality, plant, canvas, texOf, FONT,
      seeThrough, waterU, smokeTex, glowTexture, cull, day, talkSpots,
    };
  }
  let built = false;
  function build(sc, opts = {}) {
    scene = sc; quality = Object.assign(quality, opts);
    initShared();
    winMat = new THREE.MeshStandardMaterial({ color: '#9fd0f0', roughness: 0.25, metalness: 0.1, emissive: '#ffc766', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    glassMat = new THREE.MeshStandardMaterial({ color: '#cdeeff', transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.2, depthWrite: false });
    lampMat = seeThrough(new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd36b', emissiveIntensity: 0.2 }));
    glowMat = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffcf70', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
    genTerrain(opts.seed || 20240601);
    defineProps();
    // 마을 NPC 자리
    Object.assign(spots, {
      spawn: [0, 9], ketki: [-3, 7.5], kehwang: [0, -24.5], kesuk: [-18.5, -12], inn: [18.5, -12], vankane: [-17, 15],
      mukai: [19.5, 17.5], heumman: [-7, 21], kehyeop: [10.5, 21.5], hantang: [27.5, 5.5], sorry: [-30, 1], soul: [7.5, 8.5],
    });
    // 어떤 단계에서 만든 물체인지 표시 (겹침·충돌 점검용)
    const tag = (name, f) => { const n0 = scene.children.length; f(); for (let i = n0; i < scene.children.length; i++) { const u = scene.children[i].userData; if (!u.src) u.src = name; } };
    tag('town', buildTown); tag('lab', buildLab); tag('city', buildCity); tag('station', buildStation); tag('desert', buildDesert);
    tag('beach', buildBeach); tag('swamp', buildSwamp); tag('snow', buildSnow); tag('forest', buildForest); tag('signs', buildSigns);
    // 밈 소품 (decor3d.js)
    if (typeof Decor3D !== 'undefined') { try { Decor3D.build(kit()); } catch (e) { console.error('decor', e); } }
    tag('green', buildTownGreen);
    scatter(opts.seed || 20240601);
    // 지형 메시는 건물 밑 땅 고르기(pad)가 다 끝난 뒤에 만듦
    const terr = buildTerrainMesh(); terr.userData.src = 'terrain'; scene.add(terr);
    buildInstances();
    bakeSolid();
    buildEnv();
    buildMinimap();
    ZZAL.onChange(() => { for (const f of redraws) f(); });
    built = true;
  }
  let snowT = 0;
  function update(dt, t, cam, focus) {
    if (!built) return;
    waterU.uTime.value = t;
    for (const a of anims) a(dt, t);
    for (const c of env.clouds) { c.position.x += dt * 1.6; if (c.position.x > 300) c.position.x = -300; }
    const cx = cam.position.x, cz = cam.position.z;
    for (const ch of chunks) ch.mesh.visible = Math.hypot(ch.x - cx, ch.z - cz) < ch.far;
    for (const c of culls) c.o.visible = Math.hypot(c.x - cx, c.z - cz) < c.far;
    updateLOD(dt, cx, cz);
    for (const l of lamps) l.glow.visible = day.n > 0.05;
    for (const sm of smokes) sm.puffs.forEach((p, k) => {
      const u = (t * 0.22 + k / sm.puffs.length + sm.ph) % 1;
      p.position.set(sm.bx + Math.sin(t * 0.8 + k) * 0.25 + u * 0.9, sm.by + u * 3.2, sm.bz + u * 0.3);
      p.scale.setScalar(0.5 + u * 1.9); p.material.opacity = Math.sin(u * Math.PI) * 0.5;
    });
    // 지역 분위기
    const reg = regionAt(focus.x, focus.z).id;
    const L = day.local;
    const tgt = reg === 'snow' ? ['#eef4fb', 0.75, 28, 150] : reg === 'swamp' ? ['#7d8c55', 0.55, 22, 130] : reg === 'desert' ? ['#f2dcae', 0.35, 60, 230] : ['#ffffff', 0, 70, 260];
    _Cc.set(tgt[0]);
    L.tint.lerp(_Cc, Math.min(1, dt * 1.5));
    L.tintK = lerp(L.tintK, tgt[1], Math.min(1, dt * 1.5));
    L.fogNear = lerp(L.fogNear, tgt[2], Math.min(1, dt * 1.5));
    L.fogFar = lerp(L.fogFar, tgt[3], Math.min(1, dt * 1.5));
    applyEnv(cam, focus);
    // 눈
    const sm = env.snow.material;
    sm.opacity = lerp(sm.opacity, reg === 'snow' ? 0.9 : 0, Math.min(1, dt * 2));
    env.snow.visible = sm.opacity > 0.02;
    if (env.snow.visible) {
      snowT += dt;
      const a = env.snow.geometry.attributes.position, arr = a.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * (1.6 + (i % 7) * 0.12); arr[i] += Math.sin(snowT + i) * dt * 0.4;
        if (arr[i + 1] < -2) arr[i + 1] += 30;
      }
      a.needsUpdate = true;
      env.snow.position.set(Math.floor(focus.x / 60) * 60, heightAt(focus.x, focus.z) - 2, Math.floor(focus.z / 60) * 60);
      // 플레이어 주변으로 감싸기
      for (let i = 0; i < arr.length; i += 3) {
        const wx = arr[i] + env.snow.position.x, wz = arr[i + 2] + env.snow.position.z;
        if (wx - focus.x > 30) arr[i] -= 60; else if (wx - focus.x < -30) arr[i] += 60;
        if (wz - focus.z > 30) arr[i + 2] -= 60; else if (wz - focus.z < -30) arr[i + 2] += 60;
      }
    }
    // 반딧불 (숲·늪 밤)
    const fm = env.flies.material;
    fm.opacity = lerp(fm.opacity, (reg === 'forest' || reg === 'swamp' || reg === 'wild') ? day.n * 0.95 : 0, Math.min(1, dt * 2));
    env.flies.visible = fm.opacity > 0.02;
    if (env.flies.visible) {
      const arr = env.flies.geometry.attributes.position.array;
      env.fliesSeed.forEach(([x, y, z, ph], i) => { arr[i * 3] = x + Math.sin(t * 0.7 + ph) * 2; arr[i * 3 + 1] = y + Math.sin(t * 1.3 + ph * 2) * 0.6; arr[i * 3 + 2] = z + Math.cos(t * 0.6 + ph) * 2; });
      env.flies.geometry.attributes.position.needsUpdate = true;
      env.flies.position.set(focus.x, heightAt(focus.x, focus.z), focus.z);
    }
  }
  function addStandee(x, z) {
    const g = new THREE.Group();
    g.add(B().add(G.box, '#6b4a2b', 0, 0.06, -0.2, 0, 0, 0, 1.2, 0.12, 0.9).add(G.box, '#6b4a2b', 0, 0.8, -0.35, -0.35, 0, 0, 0.12, 1.6, 0.06).mesh());
    const zp = zzalPlane('ending', 1.3, 2.4, { glow: 0.3, double: true });
    zp.position.y = 1.25; g.add(zp);
    place(g, x, z, Math.PI);
    circle(x, z, 0.5);
    return g;
  }

  return {
    HALF, REGIONS, BY_ID, WILD, build, update, setDay, heightAt, groundAt, regionAt, roadAt, blocked, randomPoint, spots, addStandee, talkSpots,
    hash, rng, faceTex, textCanvas, glowTexture, crownGeo, noseGeo: (a, b, s) => noseGeo(a, b, s), B: o => B(o), get G() { return G; }, get MAT() { return MAT; }, get AMAT() { return AMAT; }, setSeeThrough,
    get minimap() { return minimap; }, get day() { return day; }, get env() { return env; }, footprints,
    colDebug: { get info() { return bakeInfo; }, get solid() { return solid; }, get floor() { return floorY; }, SR, SN, set(S, F) { solid = S; floorY = F; },
      near(x, z, r) { const i = clamp(Math.floor((x + HALF) / CELL), 0, NCELL - 1), j = clamp(Math.floor((z + HALF) / CELL), 0, NCELL - 1); return cgrid[j * NCELL + i].filter(c => c.box ? x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r : Math.hypot(x - c.x, z - c.z) < (c.r || Math.max(c.hw, c.hd) * 1.5) + r); } },
  };
})();

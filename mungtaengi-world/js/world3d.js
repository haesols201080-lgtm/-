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
  const HALF = 224, STEP = 2, GN = HALF * 2 / STEP + 1;
  const WALK_MIN = 0.32;
  const AO0 = 0.5; // 바닥 쪽 어둡기 (선형 값이라 화면에선 약 0.73)
  const REGIONS = [
    { id: 'town', name: '뭉탱이 마을', sub: '케황이 다스리는 평화로운 마을', x: 0, z: 0, r: 34, color: '#f5d06f' },
    { id: 'forest', name: '춘잣의 숲', sub: '지 혼자!', x: -100, z: -94, r: 54, color: '#2f7a34' },
    { id: 'desert', name: '코괴물 사막', sub: '코 하나에 3000원', x: 100, z: -97, r: 54, color: '#e3c46a' },
    { id: 'snow', name: '할아방탱이 설원', sub: '할아뭉탱이의 땅', x: 0, z: -142, r: 38, color: '#e8f1fb' },
    { id: 'lab', name: '오메가 연구소', sub: '실험맨이 태어난 곳', x: -158, z: 8, r: 34, color: '#9aa8b5' },
    { id: 'beach', name: '라쿤 해변', sub: '지갑 조심', x: 158, z: 8, r: 36, color: '#f0dc9a' },
    { id: 'swamp', name: '장염 늪', sub: '그 스트레스가...', x: -98, z: 108, r: 50, color: '#5c6b3a' },
    { id: 'city', name: '은평구', sub: '은평구의 용이 지키는 도시', x: 98, z: 108, r: 50, color: '#6b6d76' },
    { id: 'station', name: '동인천역', sub: '그냥 뭉탱이로 있단 말이야.', x: 0, z: 148, r: 25, color: '#8a8c95' },
    { id: 'park', name: '뭉탱이 성터', sub: '여기는 뭉탱이월드~', x: 0, z: 82, r: 27, color: '#d9566b' },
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

  // ---------- 섬 = 뭉탱이 얼굴 ----------
  // 위에서 보면 얼굴: 숲·설원·사막 = 머리, 두 호수 = 파란 눈, 둘레길 = 안경테, 마을 = 코, 뭉탱이 성터 = 입, 연구소·해변 = 귀, 동인천역 = 턱
  const FACE = { eyes: [[-52, -44], [52, -44]], lens: 23, iris: 11.5, pupil: 4.4, W: 151, T: 191, Bt: 188, ear: [158, 7, 41], blush: [[-84, 44], [84, 44]] };
  // 0 = 한가운데, 1 = 얼굴 가장자리
  const headR = (x, z) => z < 0 ? Math.pow(Math.pow(Math.abs(x) / FACE.W, 2.7) + Math.pow(-z / FACE.T, 2.7), 1 / 2.7) : Math.pow(Math.pow(Math.abs(x) / FACE.W, 3.1) + Math.pow(z / FACE.Bt, 3.1), 1 / 3.1);
  const eyeD = (x, z) => Math.hypot(Math.abs(x) - FACE.eyes[1][0], z - FACE.eyes[1][1]);
  // 머리카락: 바가지 머리 (북쪽 해안을 따라 두껍게, 귀 앞까지 내려옴) + 눈썹
  function hairAt(x, z) {
    const hr = headR(x, z), jag = (vnoise(Math.atan2(z, x) * 11 + 40, 0.5, 91) - 0.5) * 0.1, top = smooth(-30, -52, z);
    const h = top * smooth(0.865 + jag, 0.9 + jag, hr) * smooth(1.06, 1.0, hr);
    const ex = Math.abs(x) - FACE.eyes[1][0], ez = z - FACE.eyes[1][1] + 2, a = Math.atan2(ex, -ez), br = Math.hypot(ex, ez) - 33.5 + a * a * 1.4;
    const b = smooth(0.95, 0.72, Math.abs(a + 0.06)) * smooth(4.2, 2.8, Math.abs(br));
    return Math.max(h, b);
  }
  // 톱니 앞머리: 이마를 가로지르는 검은 머리카락 풀밭 (좌우 대칭)
  function fringeAt(x, z) {
    if (z > -26) return 0; const ax = Math.abs(x), hr = headR(x, z); if (hr > 1.02) return 0;
    const t = ax / 17 + 0.5, tri = Math.abs((t - Math.floor(t)) * 2 - 1), base = lerp(-80, -44, smooth(66, 132, ax)), e = base + 15 * (1 - tri) * (0.75 + 0.5 * vnoise(ax * 0.06, 3.3, 17)), in_ = smooth(e + 0.9, e - 0.9, z); if (in_ <= 0) return 0;
    const band = smooth(base - 17, base - 11, z), sn = Math.hypot(x, z + 142), ds = Math.hypot(ax - 100, z + 97), fo = Math.hypot(x + 100, z + 94);
    const fill = smooth(31, 36, sn) * (x > 0 ? smooth(47, 52, ds) : lerp(0.72, 1, smooth(50, 58, fo)) * smooth(17, 23, fo));
    return in_ * Math.max(band * smooth(30, 38, sn), fill);
  }
  const lakeAt = (x, z) => eyeD(x, z) < FACE.iris + 2.5;
  // 지역까지의 거리 (뭉탱이 성터는 입술 모양으로 옆으로 넓음)
  const regD = (Rg, x, z) => Rg.id === 'park' ? Math.hypot((x - Rg.x) / 1.75, z - Rg.z) : Math.hypot(x - Rg.x, z - Rg.z);

  // ---------- 상태 ----------
  const WS = REGIONS.length + 1;
  const Hh = new Float32Array(GN * GN);
  const RG = new Uint8Array(GN * GN);
  const RW = new Float32Array(GN * GN);
  const CL = new Float32Array(GN * GN * 3);
  const WR = new Float32Array(GN * GN * (REGIONS.length + 1)); // 지역별 비중 (마지막 칸은 들판)
  let CLB = null, HB = null; // 길·비탈 칠하기 전 땅 색, 길 내기 전 높이
  let MAP = null;            // 땅 재질 지도 텍스처들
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
  let room = null, hid = [];
  function heightAt(x, z) {
    if (room && room.has(x, z)) return room.height(x, z);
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
    if (room && room.has(x, z)) return room.region(x, z);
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
      case 'beach': return 1.5 + det * 0.6 - Math.max(0, (x - BY_ID.beach.x - 20) / 34) * 5.5;
      case 'swamp': {
        const pool = fbm(x * 0.045, z * 0.045, 31, 3);
        return 0.55 + det * 0.9 - smooth(0.5, 0.64, pool) * 1.8;
      }
      case 'city': case 'station': case 'park': return 1.8;
      default: {
        let h = 1.2 + hills * 7.5 + det * 1.3;
        return h;
      }
    }
  }
  const C = {};
  const cc = (k, h) => (C[k] || (C[k] = hex(h)));
  function biomeCol(id, x, z, det, h, out) {
    let a, b, t = det;
    switch (id) {
      case 'town': a = cc('tg1', '#7a8a55'); b = cc('tg2', '#667a48'); break;
      case 'forest': a = cc('fg1', '#667b38'); b = cc('fg2', '#566b2e'); break;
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
        else { a = cc('sw1', '#6b7040'); b = cc('sw2', '#4e5630'); }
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
      case 'park': a = cc('pk1', '#7a8a55'); b = cc('pk2', '#687c49'); break;
      default: a = cc('wg1', '#7a8c52'); b = cc('wg2', '#637a44');
    }
    out.r = lerp(a.r, b.r, t); out.g = lerp(a.g, b.g, t); out.b = lerp(a.b, b.b, t);
  }

  // ---------- 지형 생성 ----------
  function segDist(px, pz, s) {
    if (s.ring) return Math.abs(Math.hypot(px - s[0], pz - s[1]) - s[2]);
    const [ax, az, bx, bz] = s;
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
    if (s.glass) return Math.hypot(px - ax - dx * t, pz - az - dz * t);
    const L = Math.sqrt(L2), al = t * L, k = Math.min(1, Math.max(0, al - 12) / 16, Math.max(0, L - al - 3) / 16), ph = ax * 0.31 + bz * 0.17 + bx * 0.09, off = k * (Math.sin(al * 0.115 + ph) * 1.9 + Math.sin(al * 0.27 + ph * 2.3) * 0.7);
    return Math.hypot(px - ax - dx * t + dz / L * off, pz - az - dz * t - dx / L * off) + (s.lane ? 1.45 * smooth(66, 52, Math.hypot(px, pz)) : 0);
  }
  function genTerrain(seed) {
    const R = rng(seed);
    roads.length = 0;
    for (const Rg of REGIONS) {
      if (Rg.id === 'town' || Rg.id === 'park') continue;
      const L = Math.hypot(Rg.x, Rg.z), off = Rg.id === 'station' || Rg.id === 'snow' ? 0 : Math.sign(Rg.x * Rg.z || 1) * 7;
      const eye = FACE.eyes.find(e => Rg.z < -20 && Rg.x && e[0] * Rg.x > 0);
      if (eye) { // 숲 · 사막 길은 안경테를 돌아서 감
        const l0 = Math.hypot(eye[0], eye[1]), dx = Rg.x - eye[0], dz = Rg.z - eye[1], l1 = Math.hypot(dx, dz), n = [eye[0] * (1 - FACE.lens / l0), eye[1] * (1 - FACE.lens / l0)], f = [eye[0] + dx / l1 * FACE.lens, eye[1] + dz / l1 * FACE.lens];
        const ring = [eye[0], eye[1], FACE.lens]; ring.ring = true; ring.glass = true; Rg.mid = f; Rg.near = n;
        const ln = [0, 0, n[0], n[1]]; ln.lane = true; roads.push(ln, ring, [f[0], f[1], Rg.x, Rg.z]); continue;
      }
      const m = [Rg.x / 2 - Rg.z / L * off, Rg.z / 2 + Rg.x / L * off];
      Rg.mid = m;
      const ln = [0, 0, m[0], m[1]]; ln.lane = Rg.id !== 'station' && Rg.id !== 'snow'; roads.push(ln, [m[0], m[1], Rg.x, Rg.z]);
    }
    // 안경: 코다리 · 안경다리(귀까지)
    const glass = (...P) => { for (let i = 0; i + 1 < P.length; i++) { const q = [P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]]; q.glass = true; roads.push(q); } };
    glass([-30.6, -52.5], [-16, -57.5], [0, -59], [16, -57.5], [30.6, -52.5]);
    for (const q of [-1, 1]) glass([q * 74.6, -40], [q * 112, -26], [q * 138, -9], [q * 158, 8]);
    const w = new Float32Array(REGIONS.length);
    const DET = new Float32Array(GN * GN);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const x = -HALF + i * STEP, z = -HALF + j * STEP, k = gi(i, j);
      const hills = fbm(x * 0.012, z * 0.012, 3, 4), det = fbm(x * 0.05, z * 0.05, 5, 3);
      DET[k] = det;
      let best = 0, bv = 1e9, sw = 0, h = 0;
      for (let r = 0; r < REGIONS.length; r++) {
        const Rg = REGIONS[r], d = regD(Rg, x, z), pk = Rg.id === 'park';
        if (d > Rg.r * 1.5) { w[r] = 0; continue; }
        const v = pk ? d / Rg.r : d / Rg.r - (fbm(x * 0.035, z * 0.035, 7 + r, 2) - 0.5) * 0.55;
        w[r] = pk ? smooth(1.04, 0.96, v) : smooth(1.05, 0.8, v);
        if (v < 1 && v < bv) { bv = v; best = r + 1; }
        if (w[r] > 0) { h += w[r] * biomeH(Rg.id, x, z, hills, det); sw += w[r]; }
      }
      const ww = Math.max(0, 1 - sw);
      h = (h + ww * biomeH('wild', x, z, hills, det)) / (sw + ww);
      for (const Rg of REGIONS) {
        const d = regD(Rg, x, z);
        if (Rg.id === 'town') h = lerp(lerp(h, 1.9 + (h - 1.9) * 0.3, smooth(64, 50, d)), 1.8, smooth(34, 18, d));
        else if (Rg.id === 'park') h = lerp(h, 1.8, smooth(43, 27.8, d));
        else h = lerp(h, ARENA_H[Rg.id], smooth(21, 14, d));
      }
      // 눈: 안경알 안은 평평 · 파란 호수 · 가운데 눈동자 섬
      const ed = eyeD(x, z);
      h = lerp(h, 1.7, smooth(33, 26, ed)); h = lerp(h, -2.4, smooth(FACE.iris + 1.8, FACE.iris - 2.2, ed)); h = lerp(h, 1.5, smooth(FACE.pupil + 1.6, FACE.pupil - 0.4, ed));
      h += hairAt(x, z) * (1.6 + 1.6 * vnoise(x * 0.09, z * 0.09, 93));
      RG[k] = best;
      Hh[k] = h;
      // 색은 나중에 섞어서
      let cr = 0, cg = 0, cb = 0;
      const tmp = { r: 0, g: 0, b: 0 };
      let tw = 0;
      for (let r = 0; r < REGIONS.length; r++) if (w[r] > 0) { biomeCol(REGIONS[r].id, x, z, det, h, tmp); cr += tmp.r * w[r]; cg += tmp.g * w[r]; cb += tmp.b * w[r]; tw += w[r]; }
      for (let r = 0; r < REGIONS.length; r++) WR[k * WS + r] = w[r] / (sw + ww);
      WR[k * WS + WS - 1] = ww / (sw + ww);
      if (ww > 0) { biomeCol('wild', x, z, det, h, tmp); cr += tmp.r * ww; cg += tmp.g * ww; cb += tmp.b * ww; tw += ww; }
      CL[k * 3] = cr / tw; CL[k * 3 + 1] = cg / tw; CL[k * 3 + 2] = cb / tw;
    }
    // 길
    const H0 = HB = Hh.slice(); CLB = CL.slice();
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
      const wob = (fbm(x * 0.03 + 9, z * 0.03 + 9, 51, 3) - 0.5) * 9, hr = headR(x, z);
      // 얼굴 · 귀 두 개를 부드럽게 이어 붙임 (바깥이면 +)
      const dh = (hr - 1) * (160 / Math.max(0.6, hr)) + wob, de = Math.hypot((Math.abs(x) - FACE.ear[0]) * 1.0, (z - FACE.ear[1]) * 0.94) - FACE.ear[2] + wob * 0.5, kk = 7, q0 = clamp(0.5 + 0.5 * (de - dh) / kk, 0, 1), df = lerp(de, dh, q0) - kk * q0 * (1 - q0);
      let mask = smooth(4, -11, df);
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
      const hk = hairAt(x, z) * (rid === 'snow' ? 0.15 : 1), ed = eyeD(x, z); r = lerp(r, 0.021, hk); g = lerp(g, 0.017, hk); b = lerp(b, 0.016, hk); { const fk = fringeAt(x, z) * 0.95, q = 0.7 + 0.7 * vnoise(x * 0.5, z * 0.12, 33); r = lerp(r, 0.03 * q, fk); g = lerp(g, 0.022 * q, fk); b = lerp(b, 0.019 * q, fk); }
      if (ed < FACE.lens && h > 0.2) { const ew = smooth(1.06, 0.96, Math.hypot((Math.abs(x) - FACE.eyes[1][0]) / 20.5, (z - FACE.eyes[1][1]) / 14.5)), c = ed < FACE.pupil + 1.4 ? 0.02 : 0.9; r = lerp(r, c, ew); g = lerp(g, c, ew); b = lerp(b, c, ew); }
      const wr = RW[k] * (rid === 'park' ? 0 : 1), gl = wr > 0 && roads.some(q => q.glass && segDist(x, z, q) < 4.6);
      if (wr > 0) {
        const tgt = gl ? asph : H0[k] < 0.4 ? plank : (rid === 'city' || rid === 'station' || rid === 'park') ? asph : dirt;
        const t = wr * 0.92;
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      const dt = Math.hypot(x, z);
      if (dt < 18.5) {
        const tgt = (Math.floor(dt / 2.6) + Math.floor((Math.atan2(z, x) + 4) * 4)) & 1 ? plaza : plaza2;
        const t = smooth(18.5, 17, dt);
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      if (h < 0.5 && ed > FACE.lens) {
        const t = smooth(0.5, 0.15, h), tgt = h < -1.5 ? deep : shore;
        r = lerp(r, tgt.r, t); g = lerp(g, tgt.g, t); b = lerp(b, tgt.b, t);
      }
      CL[k * 3] = r; CL[k * 3 + 1] = g; CL[k * 3 + 2] = b;
    }
    void DET;
  }
  // 땅 재질 지도: 1m 칸마다 어떤 재질(풀·흙길·모래·바위·보도블록…)인지 + 땅 색 + 높이
  function buildMaps() {
    const N = HALF * 2, NR = REGIONS.length, S = [0, 1, 2].map(() => new Uint8Array(N * N * 4)), tint = new Uint8Array(N * N * 4), hl = new Uint16Array(N * N);
    const w = new Float32Array(12), rw = new Float32Array(NR + 1), L = GFX.GL, H = N / 2;
    const s8 = v => Math.round(clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055, 0, 1) * 255);
    const shore = hex('#d6c496'), deep = hex('#8f8a68'), lab = BY_ID.lab, cty = BY_ID.city, rd = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -HALF + i + 0.5, z = -HALF + j + 0.5, o = j * N + i, fx = (x + HALF) / STEP, fz = (z + HALF) / STEP;
      const gx = Math.min(GN - 2, fx | 0), gz = Math.min(GN - 2, fz | 0), u = fx - gx, v = fz - gz;
      const k0 = gi(gx, gz), k1 = k0 + 1, k2 = k0 + GN, k3 = k2 + 1, a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v;
      const at = (A, m, q) => A[k0 * m + q] * a + A[k1 * m + q] * b + A[k2 * m + q] * c + A[k3 * m + q] * d;
      for (let r = 0; r <= NR; r++) rw[r] = at(WR, WS, r);
      const h = heightAt(x, z), sl = Math.hypot(heightAt(x + 1.5, z) - heightAt(x - 1.5, z), heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) / 3;
      hl[o] = THREE.DataUtils.toHalfFloat(h);
      const n1 = fbm(x * 0.06, z * 0.06, 141, 3), n2 = fbm(x * 0.11, z * 0.11, 151, 2);
      w.fill(0);
      for (let r = 0; r <= NR; r++) {
        const q = rw[r]; if (q < 0.004) continue;
        const id = r < NR ? REGIONS[r].id : 'wild';
        if (id === 'wild' || id === 'town') { const f = smooth(0.56, 0.68, n1) * (id === 'town' ? 0.35 : 0.8), dr = id === 'town' ? 0 : smooth(0.7, 0.78, n2) * 0.45 * (1 - f); w[L.forest] += q * f; w[L.dirt] += q * dr; w[L.grass] += q * (1 - f - dr); }
        else if (id === 'forest') { const f = smooth(0.4, 0.6, n1) * 0.85 + 0.1; w[L.forest] += q * f; w[L.grass] += q * (1 - f); }
        else if (id === 'desert') { const f = smooth(0.62, 0.72, n1) * 0.7; w[L.rock] += q * f * 0.6; w[L.sand] += q * (1 - f * 0.6); }
        else if (id === 'snow') { w[L.snow] += q; }
        else if (id === 'lab') { const f = smooth(lab.r * 0.6 + 0.6, lab.r * 0.6 - 0.2, Math.hypot(x - lab.x, z - lab.z)); w[L.concrete] += q * f; w[L.dirt] += q * (1 - f) * 0.65; w[L.grass] += q * (1 - f) * 0.35; }
        else if (id === 'beach') { w[L.sand] += q; }
        else if (id === 'swamp') { const m = smooth(0.52, 0.6, fbm(x * 0.07, z * 0.07, 73, 2)); w[L.mud] += q * m; w[L.forest] += q * (1 - m) * 0.45; w[L.grass] += q * (1 - m) * 0.55; }
        else if (id === 'city') { const g0 = ((x - cty.x) % 20 + 20) % 20, g1 = ((z - cty.z) % 20 + 20) % 20, e = Math.min(Math.abs(g0 - 3), Math.abs(g1 - 3)), f = smooth(3.45, 2.75, e) * smooth(14.6, 15.2, Math.hypot(x - cty.x, z - cty.z)); w[L.asphalt] += q * f; w[L.paver] += q * (1 - f); }
        else if (id === 'station') { w[L.paver] += q; }
        else if (id === 'park') { const dx = Math.abs(x), dz = z - 82, e = Math.hypot(x / 47.2, dz / 27), rr = Math.hypot(x, dz - 1.5), f = Math.max(smooth(4.6, 3.2, dx + (n2 - 0.5) * 2), smooth(9.6, 8.2, rr), smooth(0.7, 0.76, e) * smooth(1.04, 0.99, e), smooth(0.52, 0.62, n1) * 0.55, smooth(6.2, 4.6, Math.hypot(x + 14.5, dz + 11.5)), smooth(5.6, 4.2, Math.hypot(x - 29.5, dz - 3)), smooth(6.4, 5.2, Math.hypot(x - 15, (dz + 10) * 1.2))); w[L.paver] += q * f * 0.75; w[L.dirt] += q * f * 0.25; w[L.grass] += q * (1 - f); }
      }
      // 눈 흰자(흰 모래) · 머리카락(검은 풀)
      const ed = eyeD(x, z), ew = smooth(1.06, 0.96, Math.hypot((Math.abs(x) - FACE.eyes[1][0]) / 20.5, (z - FACE.eyes[1][1]) / 14.5)), hk = Math.max(hairAt(x, z) * (1 - rw[3] * 0.85), fringeAt(x, z));
      if (ew > 0) { for (let q = 0; q < 12; q++) w[q] *= 1 - ew; if (ed < FACE.pupil + 1.4) w[L.rock] += ew; else w[L.snow] += ew; }
      if (hk > 0) { for (let q = 0; q < 12; q++) w[q] *= 1 - hk; w[L.grass] += hk; }
      // 비탈은 바위
      const rk = smooth(0.5, 0.85, sl) * (h > 0.4 ? 1 : 0.4), snowy = w[L.snow] > 0.5 ? smooth(9, 14, h) * 0.6 : 0;
      if (rk > 0) { for (let q = 0; q < 12; q++) w[q] *= 1 - rk * (1 - snowy); w[L.rock] += rk * (1 - snowy); }
      // 물가는 모래
      const sh = smooth(0.62, 0.3, h) * (w[L.snow] > 0.5 ? 0.3 : 1) * (1 - rw[6] * 0.75) * (1 - ew);
      if (sh > 0) { for (let q = 0; q < 12; q++) w[q] *= 1 - sh; w[L.sand] += sh; }
      // 길
      let dmin = 1e9, gmin = 1e9; for (const s of roads) { const d = segDist(x, z, s); if (d < dmin) dmin = d; if (s.glass && d < gmin) gmin = d; }
      rd[o] = dmin;
      const paved = rw[7] + rw[8] + rw[9] > 0.5 || gmin <= dmin + 0.6, wr = (1 - smooth(0.35, 0.7, rw[7])) * (1 - smooth(0.3, 0.6, rw[9])) * smooth(paved ? 3.4 : 3.6, paved ? 2.8 : 2.5, dmin) * smooth(0.02, 0.3, at(RW, 1, 0));
      if (wr > 0) { const br = at(HB, 1, 0) < 0.4, t = br ? L.plank : paved ? L.asphalt : L.dirt; let sn = 0, sa = 0, sw = 0, lb = 0; for (let r = 0; r < NR; r++) { const id = REGIONS[r].id; if (id === 'snow') sn = rw[r]; else if (id === 'desert' || id === 'beach') sa += rw[r]; else if (id === 'swamp') sw = rw[r]; else if (id === 'lab') lb = rw[r]; }
        const k = br || paved ? wr : wr * (1 - 0.52 * sn - 0.55 * sa - 0.9 * smooth(0.6, 0.95, lb)) * (0.86 + 0.28 * (n2 - 0.5)); for (let q = 0; q < 12; q++) w[q] *= 1 - k; const cob = t === L.dirt ? smooth(44, 35, Math.hypot(x, z) + (n1 - 0.5) * 14) : 0; w[L.paver] += k * cob; w[t] += k * (1 - cob) * (1 - (br ? 0 : sw * 0.85)); w[L.mud] += k * (br ? 0 : sw * 0.85); }
      const dt = Math.hypot(x, z), rp = 14.4 + (n2 - 0.5) * 7 + (fbm(x * 0.3, z * 0.3, 77, 2) - 0.5) * 3, pz = Math.max(smooth(rp + 0.9, rp - 0.7, dt), smooth(4.2, 3.2, Math.abs(x) + (n2 - 0.5) * 2) * smooth(-29, -27, z) * smooth(-9, -11, z));
      if (pz > 0) { const gr = 0.55 * smooth(0.6, 0.72, fbm(x * 0.28, z * 0.28, 79, 2)) * smooth(8, 12, dt); for (let q = 0; q < 12; q++) w[q] *= 1 - pz; w[L.paver] += pz * (1 - gr); w[L.grass] += pz * gr; }
      let sum = 0; for (let q = 0; q < 12; q++) sum += w[q];
      for (let q = 0; q < 12; q++) S[q >> 2][o * 4 + (q & 3)] = Math.round(w[q] / sum * 255);
      const t = smooth(0.7, 0.25, h), tg = h < -1.2 ? deep : shore, hn = 0.75 + 0.5 * n2;
      tint[o * 4] = s8(lerp(lerp(at(CLB, 3, 0), 0.021 * hn, hk), tg.r, t)); tint[o * 4 + 1] = s8(lerp(lerp(at(CLB, 3, 1), 0.017 * hn, hk), tg.g, t)); tint[o * 4 + 2] = s8(lerp(lerp(at(CLB, 3, 2), 0.016 * hn, hk), tg.b, t)); tint[o * 4 + 3] = 255;
    }
    const tex = (d, n, f, ty, o) => { const q = new THREE.DataTexture(d, n, n, f || THREE.RGBAFormat, ty || THREE.UnsignedByteType); q.magFilter = q.minFilter = THREE.LinearFilter; Object.assign(q, o || {}); q.needsUpdate = true; return q; };
    MAP = { half: HALF, step: STEP, gn: GN, s: S.map(d => tex(d, N)), tint: tex(tint, N, null, null, { encoding: THREE.sRGBEncoding }), heightL: tex(hl, N, THREE.RedFormat, THREE.HalfFloatType),
      height: tex(Hh.slice(), GN, THREE.RedFormat, THREE.FloatType, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }), N, S, rd };
  }
  // 풀이 자랄 자리: 풀·숲 바닥 재질이면서 건물·소품·단이 없는 곳. g = 풀 길이
  function buildGrassMask() {
    const M = HALF * 4, N = MAP.N, S0 = MAP.S[0], out = new Uint8Array(M * M * 4), q = SN / M;
    const raw = new Uint8Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      let bad = 0;
      for (let b = 0; b < q && !bad; b++) for (let a = 0; a < q; a++) { const k = (j * q + b) * SN + i * q + a; if (solid[k] || floorY[k] > -1e3) { bad = 1; break; } }
      raw[j * M + i] = bad;
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const o = j * M + i, x = -HALF + (i + 0.5) / 2, z = -HALF + (j + 0.5) / 2;
      const k = Math.min(N - 1, Math.floor(j / 2)) * N + Math.min(N - 1, Math.floor(i / 2));
      let g = (S0[k * 4] + S0[k * 4 + 1] * 0.62) / 255;
      if (raw[o] || (i && raw[o - 1]) || (i < M - 1 && raw[o + 1]) || (j && raw[o - M]) || (j < M - 1 && raw[o + M])) g = 0;
      const rid = RG[nearestIdx(x, z)], id = rid ? REGIONS[rid - 1].id : 'wild';
      const long = id === 'town' ? 0.3 : id === 'forest' ? 0.75 : id === 'swamp' ? 0.95 : id === 'lab' ? 0.4 : 0.55 + 0.45 * smooth(0.45, 0.7, fbm(x * 0.03, z * 0.03, 171, 2));
      out[o * 4] = clamp(g, 0, 1) * 255; out[o * 4 + 1] = lerp(long * smooth(2.6, 7, MAP.rd[k]), 1, Math.max(hairAt(x, z), fringeAt(x, z) * smooth(1.6, 4, MAP.rd[k]) * 0.8)) * 255; out[o * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(out, M, M); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; MAP.mask = t;
  }
  function buildTerrainMesh() {
    const nV = GN * GN, pos = new Float32Array(nV * 3);
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const k = gi(i, j); pos[k * 3] = -HALF + i * STEP; pos[k * 3 + 1] = Hh[k]; pos[k * 3 + 2] = -HALF + j * STEP; }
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
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, GFX.terrainMat(MAP, BY_ID.city));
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
    if (room && room.has(x, z)) return room.blocked(x, z, r);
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
  // ---------- 땅에 앉히기: 비탈에서 밑면이 떠 있으면 밑동을 땅속까지 내려 줌 ----------
  function settle() {
    const inv = new THREE.Matrix4(), v = V3(0, 0, 0), log = settle.log = [];
    scene.updateMatrixWorld(true);
    for (const top of scene.children.slice()) {
      const u = top.userData; if (u.actor || u.noGround || u.src === 'terrain' || top.isLight) continue;
      const ms = []; let any = false, low = 1e9;
      top.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || !o.geometry.attributes.position || o.material.transparent || Array.isArray(o.material)) return; ms.push(o); });
      if (!ms.length || top.isInstancedMesh) continue;
      const comps = [];
      for (const o of ms) {
        const pa = o.geometry.attributes.position, e = o.matrixWorld.elements, n = pa.count, A = pa.array; if (n > 260000 || pa.isInterleavedBufferAttribute) continue;
        const P = new Float32Array(n * 3), gp = new Float32Array(n); let hit = false;
        for (let i = 0; i < n; i++) { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2], wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14]; P[i * 3] = wx; P[i * 3 + 1] = wy; P[i * 3 + 2] = wz; const g = gp[i] = wy - heightAt(wx, wz); if (g < low) low = g; if (g > 0.07 && g < 1.5) hit = true; }
        if (hit) any = true; comps.push([o, P, gp, n]);
      }
      if (!any) continue;
      if (low > 0.03 && low < 0.16 && !u.src.startsWith('wild:sea')) { top.position.y -= low + 0.03; top.updateMatrixWorld(true); for (const c of comps) for (let i = 0; i < c[3]; i++) { c[1][i * 3 + 1] -= low + 0.03; c[2][i] -= low + 0.03; } log.push([u.src, 'down', +low.toFixed(2)]); }
      if (low > 1.5) continue;
      // 이어진 덩어리로 나눔
      const all = [];
      for (const [o, P, gp, n] of comps) {
        const par = new Int32Array(n), key = new Map(), find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
        for (let i = 0; i < n; i++) { const k = (Math.round(P[i * 3] * 250) & 0xffff) + (Math.round(P[i * 3 + 1] * 250) & 0xffff) * 65536 + (Math.round(P[i * 3 + 2] * 250) & 0xffff) * 4294967296, q = key.get(k); if (q !== undefined) par[i] = find(q); else { par[i] = i; key.set(k, i); } }
        const ix = o.geometry.index ? o.geometry.index.array : null, m = ix ? ix.length : n; for (let t = 0; t + 2 < m; t += 3) { const a = find(ix ? ix[t] : t), b = find(ix ? ix[t + 1] : t + 1), c = find(ix ? ix[t + 2] : t + 2); par[b] = a; par[find(c)] = find(a); }
        const C = new Map(); for (let i = 0; i < n; i++) { const r = find(i), y = P[i * 3 + 1]; let c = C.get(r); if (!c) C.set(r, c = { o, P, gp, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9, id: [] }); const x = P[i * 3], z = P[i * 3 + 2]; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y; if (z < c.z0) c.z0 = z; if (z > c.z1) c.z1 = z; c.id.push(i); }
        for (const c of C.values()) all.push(c);
      }
      const ch = new Map();
      for (const c of all) {
        const h = c.y1 - c.y0, w = Math.max(c.x1 - c.x0, c.z1 - c.z0); if (h < 0.03 || w < 0.3) continue; const tol = Math.min(0.06, h * 0.4), bot = []; let mn = 1e9, mx = -1e9, wet = false;
        for (const i of c.id) { if (c.P[i * 3 + 1] - c.y0 > tol) continue; const g = c.gp[i]; bot.push(i); if (g < mn) mn = g; if (g > mx) mx = g; if (c.P[i * 3 + 1] - g < -0.15) wet = true; }
        if (wet || mn > 0.1 || mx < 0.05 || mx > 1.5) continue;
        for (const i of bot) { const g = c.gp[i]; if (g < 0.02) continue; const x = c.P[i * 3], y = c.P[i * 3 + 1], z = c.P[i * 3 + 2]; let on = false; for (const q of all) if (q !== c && q.y0 < y - 0.02 && q.y1 > y - 0.05 && q.x0 - 0.03 <= x && q.x1 + 0.03 >= x && q.z0 - 0.03 <= z && q.z1 + 0.03 >= z) { on = true; break; } if (on) continue; let l = ch.get(c.o); if (!l) ch.set(c.o, l = []); l.push(i, y - g - 0.08); }
      }
      for (const [o, l] of ch) { const g = o.geometry = o.geometry.clone(), pa = g.attributes.position; inv.copy(o.matrixWorld).invert(); const P = comps.find(c => c[0] === o)[1]; for (let k = 0; k < l.length; k += 2) { const i = l[k]; v.set(P[i * 3], l[k + 1], P[i * 3 + 2]).applyMatrix4(inv); pa.setXYZ(i, v.x, v.y, v.z); } pa.needsUpdate = true; g.computeBoundingSphere(); g.computeBoundingBox(); log.push([u.src, 'foot', l.length / 2]); }
    }
  }
  function bakeSolid() {
    const t0 = performance.now();
    solid = null; floorY = null;
    const S = new Uint8Array(SN * SN), F = new Float32Array(SN * SN).fill(-1e4);
    scene.updateMatrixWorld(true);
    const skip = o => { for (let x = o; x; x = x.parent) { const u = x.userData; if (u.actor || u.noCol || u.src === 'terrain') return true; } return false; };
    let tris = 0;
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.geometry.isInstancedBufferGeometry || !o.geometry || !o.geometry.attributes.position) return;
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
    // 삼각형마다 번호를 붙이고, 칸 열쇠는 숫자 하나로 (문자열보다 훨씬 빠름. 칸이 겹쳐도 아래에서 정확히 다시 잼)
    const base = new Int32Array(gs.length + 1); for (let pi = 0; pi < gs.length; pi++) base[pi + 1] = base[pi] + ((gs[pi].attributes.position.array.length / 9) | 0);
    const NT = base[gs.length], inf = new Float32Array(NT * 4), bb = new Float32Array(NT * 6), own = new Int32Array(NT), cells = new Map(), HX = 32768;
    for (let pi = 0; pi < gs.length; pi++) {
      const a = gs[pi].attributes.position.array, nt = base[pi + 1] - base[pi];
      for (let t = 0; t < nt; t++) {
        const o = t * 9, g = base[pi] + t; own[g] = pi;
        const ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const L = Math.hypot(nx, ny, nz);
        if (L < 1e-5) { inf[g * 4 + 3] = NaN; continue; }
        nx /= L; ny /= L; nz /= L;
        const d = nx * a[o] + ny * a[o + 1] + nz * a[o + 2];
        inf[g * 4] = nx; inf[g * 4 + 1] = ny; inf[g * 4 + 2] = nz; inf[g * 4 + 3] = d;
        const X0 = Math.min(a[o], a[o + 3], a[o + 6]), X1 = Math.max(a[o], a[o + 3], a[o + 6]), Y0 = Math.min(a[o + 1], a[o + 4], a[o + 7]), Y1 = Math.max(a[o + 1], a[o + 4], a[o + 7]), Z0 = Math.min(a[o + 2], a[o + 5], a[o + 8]), Z1 = Math.max(a[o + 2], a[o + 5], a[o + 8]);
        bb[g * 6] = X0 - 0.014; bb[g * 6 + 1] = X1 + 0.014; bb[g * 6 + 2] = Y0 - 0.014; bb[g * 6 + 3] = Y1 + 0.014; bb[g * 6 + 4] = Z0 - 0.014; bb[g * 6 + 5] = Z1 + 0.014;
        const nk = (Math.round(nx * 40) + 40) * 6561 + (Math.round(ny * 40) + 40) * 81 + Math.round(nz * 40) + 40, k0 = (nk * 262144 + (Math.floor(d / ZF.q) & 262143)) * HX;
        const x0 = Math.floor(X0 / ZF.cs), x1 = Math.floor(X1 / ZF.cs), y0 = Math.floor(Y0 / ZF.cs), y1 = Math.floor(Y1 / ZF.cs), z0 = Math.floor(Z0 / ZF.cs), z1 = Math.floor(Z1 / ZF.cs);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 300) continue;
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
          const k = k0 + ((x * 73 + y * 1621 + z * 9973) & 32767), arr = cells.get(k);
          if (arr) arr.push(g); else cells.set(k, [g]);
        }
      }
    }
    const conf = new Map(), seen = new Set();
    const test = (A, Bl) => {
      const same = A === Bl;
      for (let i = 0; i < A.length; i++) { const ga = A[i], pa = own[ga], a4 = ga * 4, a6 = ga * 6, nx = inf[a4], ny = inf[a4 + 1], nz = inf[a4 + 2], da = inf[a4 + 3], ax0 = bb[a6], ax1 = bb[a6 + 1], ay0 = bb[a6 + 2], ay1 = bb[a6 + 3], az0 = bb[a6 + 4], az1 = bb[a6 + 5];
        for (let j = same ? i + 1 : 0; j < Bl.length; j++) {
          const gb = Bl[j], pb = own[gb], b6 = gb * 6;
          if (pa === pb || bb[b6] > ax1 || bb[b6 + 1] < ax0 || bb[b6 + 2] > ay1 || bb[b6 + 3] < ay0 || bb[b6 + 4] > az1 || bb[b6 + 5] < az0) continue;
          const b4 = gb * 4;
          if (nx * inf[b4] + ny * inf[b4 + 1] + nz * inf[b4 + 2] < 0.999) continue;
          if (Math.abs(da - inf[b4 + 3]) > 0.3) continue;
          const key = ga < gb ? ga * NT + gb : gb * NT + ga;
          if (seen.has(key)) continue; seen.add(key);
          // 실제 떨어진 거리: 한쪽 꼭짓점들이 다른 쪽 평면에서 얼마나 떨어졌나 (살짝 기운 면은 원점 거리만으로는 틀림)
          const hi = Math.max(pa, pb), lo = Math.min(pa, pb), h4 = (hi === pa ? ga : gb) * 4, l4 = (hi === pa ? gb : ga) * 4, th = h4 / 4 - base[hi], tl = l4 / 4 - base[lo];
          const ah = gs[hi].attributes.position.array, al = gs[lo].attributes.position.array;
          let gmin = 1e9, gmax = -1e9, g2 = 0;
          for (let k = 0; k < 3; k++) {
            const o = th * 9 + k * 3, dist = inf[l4] * ah[o] + inf[l4 + 1] * ah[o + 1] + inf[l4 + 2] * ah[o + 2] - inf[l4 + 3];
            gmin = Math.min(gmin, dist); gmax = Math.max(gmax, dist);
            const o2 = tl * 9 + k * 3; g2 = Math.max(g2, Math.abs(inf[h4] * al[o2] + inf[h4 + 1] * al[o2 + 1] + inf[h4 + 2] * al[o2 + 2] - inf[h4 + 3]));
          }
          if (Math.max(Math.abs(gmin), Math.abs(gmax), g2) > ZF.near) continue;
          if (triOverlap(gs[pa].attributes.position.array, (ga - base[pa]) * 9, gs[pb].attributes.position.array, (gb - base[pb]) * 9, nx, ny, nz) < 4e-4) continue;
          let c = conf.get(hi); if (!c) conf.set(hi, c = []);
          c.push([lo, nx, ny, nz, 0, (gmin + gmax) / 2]);
        }
      }
    };
    for (const [k, A] of cells) {
      if (A.length > 1) test(A, A);
      for (let q = 1; q <= 3; q++) { const nb = cells.get(k + q * HX); if (nb) test(A, nb); }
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
  // 색을 보고 재질 짐작 (갈색 = 나무, 회색 = 콘크리트·쇠, 크림색 큰 면 = 회벽 …)
  const _gh = {};
  function guessMat(c, size) {
    c.getHSL(_gh, THREE.SRGBColorSpace);
    const h = _gh.h * 360, sat = _gh.s, l = _gh.l;
    if (sat < 0.14) return l > 0.84 ? (size > 1.3 ? 'plaster' : 'metal') : l > 0.4 ? (size > 0.9 ? 'concrete' : 'metal') : 'metal';
    if (h > 10 && h < 36 && sat > 0.34 && l > 0.63 && l < 0.86) return 'skin';
    if (h > 13 && h < 47 && sat < 0.78 && l > 0.1 && l < 0.64) return 'wood';
    if (h > 25 && h < 65 && l > 0.7 && sat < 0.75) return size > 1.3 ? 'plaster' : 'metal';
    return 'metal';
  }
  // 조각마다 자기 결을 따라 재질 좌표를 만듦: 원통은 둘레를 감고, 나머지는 면이 보는 쪽으로 펴 바름
  const _dv = new THREE.Vector3(), _ds = [1, 1, 1], _dc = new THREE.Color();
  function detailUV(src, g, m, mat, seed, out, off) {
    const M = GFX.MATS[mat]; if (!M || M.layer == null) return;
    const e = m.elements, p = g.attributes.position.array, cnt = p.length / 3, k = 1 / M.tile;
    _ds[0] = Math.hypot(e[0], e[1], e[2]); _ds[1] = Math.hypot(e[4], e[5], e[6]); _ds[2] = Math.hypot(e[8], e[9], e[10]);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let v = 0; v < cnt; v++) for (let a = 0; a < 3; a++) { const q = p[v * 3 + a] * _ds[a]; if (q < lo[a]) lo[a] = q; if (q > hi[a]) hi[a] = q; }
    const dim = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], ou = hash(seed, 3, 5), ov = hash(seed, 9, 5);
    const uvA = g.attributes.uv ? g.attributes.uv.array : null, ty = src.type, round = uvA && (ty === 'CylinderGeometry' || ty === 'ConeGeometry' || ty === 'LatheGeometry' || ty === 'TorusGeometry');
    const long = dim[0] >= dim[1] && dim[0] >= dim[2] ? 0 : dim[1] >= dim[2] ? 1 : 2;
    if (uvA && src.userData.uvm) { for (let v = 0; v < cnt; v++) { const o = (off + v) * 3, a = uvA[v * 2] * k, b = uvA[v * 2 + 1] * k; out[o] = (M.grain ? b : a) + ou; out[o + 1] = (M.grain ? a : b) + ov; out[o + 2] = M.id; } return; }
    let cu = 1, cv = 1;
    if (round) {
      const P = src.parameters;
      if (ty === 'TorusGeometry') { cu = Math.PI * 2 * P.radius * _ds[0]; cv = Math.PI * 2 * P.tube * _ds[0]; }
      else { cu = Math.PI * Math.max(dim[0], dim[2]); cv = dim[1]; }
      cu = Math.max(1, Math.round(cu * k)); cv = Math.max(cv * k, 0.15);
    }
    for (let f = 0; f < cnt; f += 3) {
      const i = f * 3, ax = p[i] * _ds[0], ay = p[i + 1] * _ds[1], az = p[i + 2] * _ds[2];
      const bx = p[i + 3] * _ds[0] - ax, by = p[i + 4] * _ds[1] - ay, bz = p[i + 5] * _ds[2] - az, cx = p[i + 6] * _ds[0] - ax, cy = p[i + 7] * _ds[1] - ay, cz = p[i + 8] * _ds[2] - az;
      const nx = Math.abs(by * cz - bz * cy), ny = Math.abs(bz * cx - bx * cz), nz = Math.abs(bx * cy - by * cx);
      const n = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
      for (let v = 0; v < 3; v++) {
        const o = (off + f + v) * 3, q = (f + v) * 3; let a, b;
        if (round && (ty !== 'CylinderGeometry' && ty !== 'ConeGeometry' || n !== 1 || ny < (nx + nz) * 2)) { a = uvA[(f + v) * 2] * cu; b = uvA[(f + v) * 2 + 1] * cv; if (M.grain) { const t = a; a = b; b = t; } out[o] = a + ou; out[o + 1] = b + ov; out[o + 2] = M.id; continue; }
        const X = p[q] * _ds[0], Y = p[q + 1] * _ds[1], Z = p[q + 2] * _ds[2];
        if (n === 0) { a = Z; b = Y; } else if (n === 1) { a = X; b = Z; } else { a = X; b = Y; }
        // 나뭇결은 긴 쪽을 따라 (텍스처 가로가 결 방향)
        if (M.grain) { const la = n === 0 ? 2 : 0, lb = n === 1 ? 2 : 1; if (lb === long || (la !== long && dim[lb] > dim[la])) { const t = a; a = b; b = t; } }
        out[o] = a * k + ou; out[o + 1] = -b * k + ov; out[o + 2] = M.id;
      }
    }
  }
  function merge(parts, withUV, opt) {
    const ao = !opt || opt.ao !== false, jit = !opt || opt.jitter !== false;
    const cosT = Math.cos(((opt && opt.crease != null) ? opt.crease : 38) * Math.PI / 180);
    const gs = [];
    let n = 0;
    for (const pt of parts) n += (pt.geo.index || pt.geo.attributes.position).count;
    const duv = new Float32Array(n * 3); n = 0;
    for (const pt of parts) {
      const g = pt.geo.index ? pt.geo.toNonIndexed() : pt.geo.clone();
      let mt = pt.mat || (opt && opt.mat);
      if (!mt) {
        if (!g.boundingBox) g.computeBoundingBox();
        const e = pt.m.elements, b = g.boundingBox; _dv.subVectors(b.max, b.min);
        const sz = Math.max(_dv.x * Math.hypot(e[0], e[1], e[2]), _dv.y * Math.hypot(e[4], e[5], e[6]), _dv.z * Math.hypot(e[8], e[9], e[10]));
        if (typeof pt.color === 'function') { _dv.addVectors(b.max, b.min).multiplyScalar(0.5).applyMatrix4(pt.m); _dc.set(pt.color(_dv.x, _dv.y, _dv.z)); } else _dc.set(pt.color);
        mt = guessMat(_dc, sz);
      }
      if (mt !== 'none') detailUV(pt.geo, g, pt.m, mt, gs.length + n, duv, n);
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
    geo.setAttribute('duv', new THREE.BufferAttribute(duv, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    return geo;
  }
  function B(opt) {
    const parts = [];
    let cur = null;
    const api = {
      mat(name) { cur = name || null; return api; }, // 이 뒤로 붙이는 조각의 재질 (비우면 색 보고 짐작)
      add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { parts.push({ geo: lodGeo(geo, Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz))), color, m: mat4(x, y, z, rx, ry, rz, sx, sy, sz), mat: cur }); return api; },
      addM(geo, color, m, uv, crease) { parts.push({ geo: lodGeo(geo, m), color, m, uv, crease, mat: cur }); return api; },
      get n() { return parts.length; },
      geo(withUV) { return merge(parts, withUV, opt); },
      mesh(material) { const m = new THREE.Mesh(merge(parts, false, opt), material || MAT); m.castShadow = true; m.receiveShadow = true; return m; },
    };
    return api;
  }
  let MAT, AMAT, G, VMAT_T, VMAT_G, LMAT;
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
      if (m.userData.det) GFX.detail(sh);
      if (m.userData.patch) m.userData.patch(sh);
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
          k = max(k, smoothstep(4.2, 2.6, length(vStW - uCamPos)));
          float nz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (nz < k * uSee * 0.95) discard;
        }`);
    };
    m.customProgramCacheKey = () => 'see' + (m.map ? 'M' : '') + (m.userData.det ? 'D' : '') + (m.userData.key || '') + (sway ? sway.join('_') : '');
    return m;
  }
  function setSeeThrough(cam, focus, on) {
    SEE.uCamPos.value.copy(cam); SEE.uFocus.value.copy(focus);
    SEE.uSee.value += ((on ? 1 : 0) - SEE.uSee.value) * 0.2;
    if (SEE.uSee.value < 0.01) SEE.uSee.value = 0;
  }
  function initShared() {
    const std = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.72, metalness: 0.02 }, o)); m.userData.det = true; return m; };
    MAT = seeThrough(std());
    AMAT = std(); AMAT.onBeforeCompile = sh => GFX.detail(sh); AMAT.customProgramCacheKey = () => 'actD';
    VMAT_T = seeThrough(std(), [0.16, 6]);
    VMAT_G = seeThrough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), [0.12, 0.6]);
    LMAT = GFX.leafMat(seeThrough);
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
  function faceTex(key, size = 256, flat = false) {
    const c = canvas(size, size), t = texOf(c);
    const draw = () => {
      const g = c.getContext('2d');
      g.clearRect(0, 0, size, size);
      if (flat) { g.fillStyle = '#e2b699'; g.fillRect(0, 0, size, size); ZZAL.drawHead(g, key, size / 2, size / 2, size / 2, { hi: true, border: 0.01, ring: 'rgba(0,0,0,0)', noCrown: true }); t.needsUpdate = true; return; }
      ZZAL.drawHead(g, key, size / 2, size / 2, size / 2 - 6, { hi: true, border: size * 0.035, ring: '#ffffff', noCrown: true });
      t.needsUpdate = true;
    };
    draw(); redraws.push(draw);
    return t;
  }
  // 눈송이 · 물방울 · 반딧불: 동그란 점
  let _dot = null;
  function dotTex() { if (_dot) return _dot; const c = canvas(32, 32), g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return _dot = texOf(c); }
  function glowTexture() {
    const c = canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return texOf(c);
  }

  // ---------- 식물 · 바위 만들기 ----------
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  // 굽은 가지: 점들을 잇는 끝이 가늘어지는 관. bump 로 옹이·골을 줌
  function tube(pts, radii, sides, bump = 0, seed = 1) {
    const n = pts.length, P = [], UV = [], I = [], up = V3(0, 0, 1), T = V3(0, 0, 0), N = V3(0, 0, 0), Bn = V3(0, 0, 0); let len = 0;
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      N.crossVectors(T, up); if (N.lengthSq() < 0.01) N.crossVectors(T, V3(1, 0, 0)); N.normalize(); Bn.crossVectors(N, T);
      if (i) len += pts[i].distanceTo(pts[i - 1]);
      for (let j = 0; j <= sides; j++) {
        const a = j / sides * Math.PI * 2, jj = j % sides, r = radii[i] * (1 + bump * (Math.sin(jj / sides * 6.283 * 3 + seed) * 0.6 + (hash(jj, i >> 1, seed) - 0.5)));
        const c = Math.cos(a) * r, q = Math.sin(a) * r;
        P.push(pts[i].x + N.x * c + Bn.x * q, pts[i].y + N.y * c + Bn.y * q, pts[i].z + N.z * c + Bn.z * q); UV.push(a * Math.max(radii[0], 0.08), len);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.userData.uvm = true;
    return g;
  }
  // 잎 카드 모음. 노멀은 덩어리 바깥쪽이라 카드가 겹쳐도 하나의 둥근 수풀처럼 빛을 받음
  const LQ = [[0, 0.5], [0.5, 0.5], [0, 0], [0.5, 0]];
  function Leaves() {
    const P = [], N = [], U2 = [], C3 = [], LF = [], I = [];
    const api = {
      // c 중심, u/v 는 카드의 반 폭·반 높이 벡터, n0..: 노멀 함수, q: 아틀라스 칸
      card(c, u, v, nf, q, col, ao, ph) {
        const o = P.length / 3, Q = LQ[q], e = 0.004;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
          const x = c.x + u.x * a + v.x * b, y = c.y + u.y * a + v.y * b, z = c.z + u.z * a + v.z * b, n = nf(x, y, z);
          P.push(x, y, z); N.push(n.x, n.y, n.z); U2.push(Q[0] + e + (a + 1) / 2 * (0.5 - 2 * e), Q[1] + e + (b + 1) / 2 * (0.5 - 2 * e)); C3.push(col.r, col.g, col.b); LF.push(ph, typeof ao === 'function' ? ao(x, y, z) : ao);
        });
        I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      },
      geo() {
        const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
        F('position', P, 3); F('normal', N, 3); F('uv', U2, 2); F('color', C3, 3); F('lf', LF, 2); g.setIndex(I); return g;
      },
    };
    return api;
  }
  const leafCol = (h, q) => { const c = hex(h), m = GFX.LEAF_MEAN[q]; return { r: c.r / (m[0] * 3.4), g: c.g / (m[1] * 3.4), b: c.b / (m[2] * 3.4) }; };
  // 덩어리들(clumps: [x,y,z,r])을 잎 카드로 덮음
  function foliage(L, clumps, o) {
    const R = rng(o.seed), cen = V3(...o.center), nv = V3(0, 0, 0), A = leafCol(o.lo, o.q), Z = leafCol(o.hi, o.q);
    for (const [cx, cy, cz, r, ry = 0.82] of clumps) {
      const cc = V3(cx, cy, cz), n = Math.max(4, Math.round(o.n * r * r));
      const nf = (x, y, z) => nv.set((x - cx) * 0.75 + (x - cen.x) * 0.5, (y - cy) * 0.9 + (y - cen.y) * 0.45 + r * 0.22, (z - cz) * 0.75 + (z - cen.z) * 0.5).normalize();
      for (let k = 0; k < n; k++) {
        // 고르게 퍼진 방향
        const y = 1 - (k + 0.5) / n * 1.75, a = k * 2.39996 + R() * 0.8, h = Math.sqrt(Math.max(0, 1 - y * y));
        const d = V3(Math.cos(a) * h, y, Math.sin(a) * h), rr = r * (0.62 + 0.4 * Math.sqrt(R()));
        const c = V3(cx + d.x * rr, cy + d.y * rr * ry, cz + d.z * rr);
        const f = d.clone().add(V3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(R() < 0.3 ? 3.2 : 1.3)).normalize();
        const u = V3(0, 1, 0).cross(f); if (u.lengthSq() < 0.02) u.set(1, 0, 0); u.normalize(); const v = f.clone().cross(u), t = R() * 6.28, s = o.size * (0.75 + R() * 0.5);
        const ct = Math.cos(t) * s, st = Math.sin(t) * s, u2 = u.clone().multiplyScalar(ct).addScaledVector(v, st), v2 = v.clone().multiplyScalar(ct).addScaledVector(u, -st);
        const top = clamp((c.y - o.y0) / (o.y1 - o.y0), 0, 1), mixK = clamp(top * 0.85 + (R() - 0.5) * 0.35, 0, 1), br = 0.86 + R() * 0.28;
        const col = { r: lerp(A.r, Z.r, mixK) * br, g: lerp(A.g, Z.g, mixK) * br, b: lerp(A.b, Z.b, mixK) * br };
        L.card(c, u2, v2, nf, o.q, col, (x, yy, z) => clamp(0.32 + 0.75 * Math.hypot(x - cx, (yy - cy) / ry, z - cz) / r * (0.55 + 0.45 * smooth(-0.7, 0.4, (yy - cy) / r)), 0.4, 1) * (0.8 + 0.2 * top), R());
      }
    }
  }
  // 깎인 바위: 공을 평면 여러 장으로 잘라 면과 모서리를 만듦
  function chisel(seed, detail, cuts, rough = 0.05) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, R = rng(seed * 97 + 5), pl = [];
    for (let k = 0; k < cuts; k++) { const y = 1 - (k + 0.5) / cuts * 1.7 + (R() - 0.5) * 0.3, a = k * 2.4 + R() * 1.6, h = Math.sqrt(Math.max(0, 1 - y * y)); pl.push([Math.cos(a) * h, y, Math.sin(a) * h, 0.62 + R() * 0.26]); }
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      for (let q = 0; q < 2; q++) for (const [a, b, c, d] of pl) { const t = x * a + y * b + z * c - d; if (t > 0) { x -= a * t; y -= b * t; z -= c * t; } }
      const n = 1 + rough * (Math.sin(x * 9 + seed) * Math.sin(y * 8 + seed * 2) * Math.sin(z * 9.5) + blobNoise(seed, x, y, z) * 0.7);
      p.setXYZ(i, x * n, y * n, z * n);
    }
    return g;
  }

  // ---------- 소품 정의 (인스턴싱) ----------
  const PD = {};
  function defineProps() {
    // lv: 0 = 휴대폰, 1 = 보통, 2 = 가까이 있을 때 (LOD)
    const LV = quality.mobile ? 0 : 1;
    const cylL = (lv) => (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, Math.round(s * [1.4, 2, 3][lv]));
    const cyl = cylL(LV);
    const DL = lv => [1, 2, 3][lv], DS = lv => [1, 1, 2][lv];
    const bark = grad('#4a3a2c', '#8a7058', 0, 3.2, 0.1);
    // 활엽수: 뿌리에서 퍼져 올라가 갈라지는 줄기 + 가지 끝마다 잎 덩어리
    const broad = (o) => lv => {
      const b = B({ mat: 'bark', zfix: false, crease: 70 }), R = rng(o.seed), sd = [7, 9, 14][lv], H = o.trunk, clumps = [];
      const tp = [V3(0, -0.15, 0)], tr = [o.r * 1.75];
      for (let k = 1; k <= 6; k++) { const t = k / 6; tp.push(V3(Math.sin(t * 2.2 + o.seed) * o.bend * t, t * H, Math.cos(t * 1.7 + o.seed) * o.bend * t)); tr.push(o.r * (k === 1 ? 1.12 : 1 - t * 0.42)); }
      b.addM(tube(tp, tr, sd, 0.14, o.seed), bark, mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
      const nr = lv ? 5 : 3; // 드러난 뿌리
      for (let k = 0; k < nr; k++) { const a = k / nr * 6.283 + R(); b.addM(tube([V3(Math.cos(a) * o.r * 0.5, 0.5, Math.sin(a) * o.r * 0.5), V3(Math.cos(a) * o.r * 1.6, 0.14, Math.sin(a) * o.r * 1.6), V3(Math.cos(a) * o.r * 3.2, -0.12, Math.sin(a) * o.r * 3.2)], [o.r * 0.55, o.r * 0.36, o.r * 0.12], Math.max(5, sd - 4), 0.1, k), bark, mat4(0, 0, 0, 0, 0, 0, 1, 1, 1)); }
      const top = tp[6];
      for (let k = 0; k < o.limbs; k++) {
        const a = k / o.limbs * 6.283 + R() * 0.7, el = 0.35 + R() * 0.55, L = o.reach * (0.8 + R() * 0.35), p0 = tp[4 + (k % 3)], dir = V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
        const m = p0.clone().addScaledVector(dir, L * 0.5).add(V3(0, 0.12, 0)), e = p0.clone().addScaledVector(dir, L).add(V3(0, 0.35, 0));
        b.addM(tube([p0, m, e], [o.r * 0.46, o.r * 0.28, o.r * 0.1], Math.max(5, sd - 3), 0.08, k), bark, mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
        clumps.push([e.x, e.y, e.z, o.cl * (0.85 + R() * 0.3)]);
      }
      b.addM(tube([top, top.clone().add(V3(0.1, o.reach * 0.45, 0)), top.clone().add(V3(-0.05, o.reach * 0.95, 0.1))], [o.r * 0.55, o.r * 0.3, o.r * 0.08], Math.max(5, sd - 3), 0.08, 9), bark, mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
      clumps.push([top.x, top.y + o.reach * 0.95, top.z, o.cl * 1.08], [top.x * 0.5, top.y + o.reach * 0.35, top.z, o.cl * 1.12]);
      const L = Leaves(); foliage(L, clumps, { seed: o.seed + 3, center: [0, top.y + o.reach * 0.3, 0], q: o.q, lo: o.lo, hi: o.hi, size: o.size * [1.55, 1.3, 1][lv], n: o.n * [0.42, 0.62, 1.15][lv], y0: H - 0.3, y1: H + o.reach * 1.7 });
      return { geo: b.geo(), leaf: L.geo() };
    };
    const two = (f, d) => { const lo = f(LV); let hi = null; const H = () => hi || (hi = f(2)); return Object.assign({ geo: lo.geo, leaf: lo.leaf, hi: quality.mobile ? null : () => H().geo, hiLeaf: quality.mobile ? null : () => H().leaf }, d); };
    PD.tree = two(broad({ seed: 11, trunk: 2.5, r: 0.17, bend: 0.22, limbs: 6, reach: 1.45, cl: 1.12, q: 0, lo: '#4b682b', hi: '#93b04e', size: 0.62, n: 15 }), { col: 0.42, shadow: true, h: 5.8, sway: true });
    PD.tree2 = two(broad({ seed: 23, trunk: 3.7, r: 0.25, bend: 0.35, limbs: 8, reach: 2.0, cl: 1.4, q: 1, lo: '#456126', hi: '#86a544', size: 0.74, n: 12.5 }), { col: 0.5, shadow: true, h: 8, sway: true });
    // 침엽수: 층층이 처진 바늘잎 가지
    const conifer = (snow, seed) => lv => {
      const b = B({ mat: 'bark', zfix: false, crease: 70 }), R = rng(seed), H = 5.6;
      b.addM(tube([V3(0, -0.15, 0), V3(0, 0.4, 0), V3(0.04, 2.4, 0.02), V3(0, H - 0.2, 0)], [0.27, 0.17, 0.12, 0.02], [6, 7, 10][lv], 0.12, seed), bark, mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
      const L = Leaves(), lays = [7, 9, 12][lv], per = [5, 6, 8][lv], lo = leafCol(snow ? '#23413a' : '#22402a', 2), hi = leafCol(snow ? '#466a5c' : '#4a7446', 2), nv = V3(0, 0, 0);
      for (let k = 0; k < lays; k++) {
        const t = k / (lays - 1), y = 0.75 + t * (H - 1.25), rad = (1 - t) * 1.72 + 0.32, n = Math.max(3, Math.round(per * (1 - t * 0.45)));
        for (let j = 0; j < n; j++) {
          const a = j / n * 6.283 + k * 0.9 + R() * 0.4, dr = 0.34 - t * 0.55 + R() * 0.12, ca = Math.cos(a), sa = Math.sin(a), rr = rad * (0.86 + R() * 0.28);
          const dir = V3(ca * Math.cos(dr), -Math.sin(dr), sa * Math.cos(dr)), side = V3(-sa, 0, ca), w = rr * 0.52 + 0.1, tw = (R() - 0.5) * 0.7;
          const up = side.clone().cross(dir).normalize(); const u = side.clone().multiplyScalar(Math.cos(tw) * w).addScaledVector(up, Math.sin(tw) * w), v = dir.clone().multiplyScalar(rr * 0.56);
          const c = V3(0, y, 0).addScaledVector(dir, rr * 0.54), m = clamp(t * 0.6 + R() * 0.4, 0, 1), br = 0.85 + R() * 0.3;
          const col = { r: lerp(lo.r, hi.r, m) * br, g: lerp(lo.g, hi.g, m) * br, b: lerp(lo.b, hi.b, m) * br };
          L.card(c, u, v, (x, yy, z) => nv.set(x, 0.55 + (yy - y) * 0.6, z).normalize(), 2, col, (x, yy, z) => clamp(0.3 + Math.hypot(x, z) / rad * 0.72, 0.3, 1) * (0.7 + 0.3 * t), R() * 0.9 + (snow ? 2 : 0));
        }
      }
      for (let j = 0; j < 3; j++) { const a = j * 1.05; L.card(V3(0, H - 0.25, 0), V3(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3), V3(0, 0.55, 0), (x, yy, z) => nv.set(x, 0.5, z).normalize(), 2, hi, 1, 0.5 + (snow ? 2 : 0)); }
      return { geo: b.geo(), leaf: L.geo() };
    };
    PD.pine = two(conifer(false, 41), { col: 0.38, shadow: true, h: 5.8, sway: true });
    PD.snowpine = two(conifer(true, 43), { col: 0.38, shadow: true, h: 5.8, sway: true });
    // ---- 해변 · 사막 · 늪 식물 ----
    const UPV = new THREE.Vector3(0, 1, 0);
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
    const CD = lv => [2, 3, 5][lv], RB = () => B({ mat: 'rock', crease: 34 });
    const rockG = lv => RB().addM(chisel(30, CD(lv), 13), stone('#6d6a64', '#aaa69c', 0.8), mat4(0, 0.28, 0, 0.3, 0.2, 0, 1.3, 0.78, 1.1))
      .addM(chisel(31, CD(Math.max(0, lv - 1)), 11), stone('#74716b', '#aeaaa0', 0.5), mat4(0.86, 0.16, 0.42, 0, 0.7, 0.4, 0.56, 0.46, 0.56)).addM(chisel(35, CD(Math.max(0, lv - 1)), 9), stone('#74716b', '#a8a49a', 0.4), mat4(-0.85, 0.08, -0.5, 0.4, 1.7, 0.1, 0.36, 0.28, 0.4)).geo();
    PD.rock = { geo: rockG(LV), hi: quality.mobile ? null : () => rockG(2), col: 1.05, shadow: true, h: 1.5 };
    const boulderG = lv => RB().addM(chisel(32, CD(lv), 17), stone('#66635d', '#a29e94', 2.3), mat4(0, 0.85, 0, 0.2, 0.5, 0.1, 2.3, 1.75, 2.05))
      .addM(chisel(33, CD(lv), 13), stone('#6b6862', '#a8a49a', 1.0), mat4(1.7, 0.35, 0.95, 0.3, 0, 0, 0.95, 0.8, 0.9)).addM(chisel(34, CD(Math.max(0, lv - 1)), 11), stone('#6b6862', '#a8a49a', 0.7), mat4(-1.75, 0.15, 0.8, 0.2, 1.1, 0.3, 0.7, 0.5, 0.6)).geo();
    PD.boulder = { geo: boulderG(LV), hi: quality.mobile ? null : () => boulderG(2), col: 1.9, shadow: true, h: 2.7 };
    // 덤불: 잎 덩어리 + 열매
    const bushG = lv => {
      const L = Leaves(); foliage(L, [[0, 0.42, 0, 0.72, 0.85], [0.58, 0.32, 0.24, 0.5, 0.85], [-0.52, 0.3, -0.28, 0.48, 0.85], [0.1, 0.28, -0.55, 0.42, 0.85]], { seed: 51, center: [0, 0, 0], q: 3, lo: '#47642a', hi: '#8fae4c', size: 0.34 * [1.5, 1.25, 1][lv], n: [16, 26, 46][lv], y0: 0, y1: 1.1 });
      const b = B({ mat: 'bark', zfix: false }); for (let k = 0; k < 5; k++) { const a = k * 1.26; b.addM(tube([V3(0, -0.05, 0), V3(Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3)], [0.03, 0.012], 5), '#5d4630', mat4(0, 0, 0, 0, 0, 0, 1, 1, 1)); }
      b.mat('none'); [[0.3, 0.98, 0.5], [-0.45, 0.82, 0.35], [0.82, 0.66, -0.1], [-0.1, 0.8, -0.62], [0.55, 0.6, 0.66], [0.05, 1.05, 0.1], [-0.85, 0.5, -0.4]].forEach(([x, y, z]) => b.add(G.sph, '#d0323c', x, y, z, 0, 0, 0, 0.05, 0.05, 0.05));
      return { geo: b.geo(), leaf: L.geo() };
    };
    PD.bush = two(bushG, { shadow: true, h: 1.2, sway: true });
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
    PD.flower = { geo: (() => { const b = B({ ao: false, jitter: false, zfix: false, mat: 'none' }), pet = new THREE.SphereGeometry(1, 5, 2); for (const [fx, fz, fh, fs, ta] of [[0, 0, 0.3, 1, 0.2], [0.13, 0.08, 0.2, 0.8, 1.4], [-0.1, 0.12, 0.24, 0.85, 3.1]]) { b.add(G.cyl5, '#7fa257', fx * 0.8, fh / 2, fz * 0.8, 0, 0, 0, 0.007, fh, 0.007); for (let k = 0; k < 5; k++) { const a = k / 5 * PI2 + ta; b.add(pet, '#ffffff', fx + Math.cos(a) * 0.042 * fs, fh + 0.008, fz + Math.sin(a) * 0.042 * fs, 0, -a, 0.32, 0.036 * fs, 0.007, 0.024 * fs); } b.add(pet, '#ffd75e', fx, fh + 0.012, fz, 0, 0, 0, 0.018 * fs, 0.014, 0.018 * fs); for (const q of [0.6, 3.4]) b.add(pet, '#6f9a48', fx + Math.cos(q + ta) * 0.05, fh * 0.35, fz + Math.sin(q + ta) * 0.05, 0, -q - ta, 0.6, 0.06, 0.006, 0.018); } return b.geo(); })(), shadow: false, h: 0.5, far: 70, sway: 'grass' };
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
  // 코: 콧대 · 코끝 · 콧방울을 부드럽게 녹여 붙인 한 덩어리 (바닥은 y=0 근처, 콧구멍은 아래 앞쪽)
  const _ng = {};
  function noseGeo(skin, dark, s) {
    const id = skin + dark + (s < 0.6 ? 'l' : 'h'); let base = _ng[id];
    if (!base) {
      const W = s < 0.6 ? 36 : 64, H = s < 0.6 ? 26 : 46, smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };
      const el = (x, y, z, c, r) => { const qx = (x - c[0]) / r[0], qy = (y - c[1]) / r[1], qz = (z - c[2]) / r[2]; return (Math.hypot(qx, qy, qz) - 1) * Math.min(r[0], r[1], r[2]); };
      const cap = (x, y, z, a, b, r1, r2) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz))); return Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (r1 + (r2 - r1) * t); };
      const C = [0, 0.78, 0.1], P = [], col = [], I = [], cs = hex(skin), cd = hex(dark), red = cs.clone().lerp(hex('#d4725c'), 0.45), c = new THREE.Color();
      const f = (x, y, z) => {
        const ax = Math.abs(x); let d = cap(x, y, z, [0, 2.75, -0.62], [0, 1.1, 0.28], 0.3, 0.56); d = smin(d, el(x, y, z, [0, 0.82, 0.62], [0.66, 0.6, 0.62]), 0.34); d = smin(d, el(ax, y, z, [0.72, 0.62, 0.16], [0.5, 0.5, 0.56]), 0.2); d = smin(d, el(x, y, z, [0, 1.0, -0.72], [1.12, 1.5, 0.42]), 0.4);
        const n = el(ax, y, z, [0.4, 0.2, 0.42], [0.2, 0.34, 0.28]); return Math.max(d, -n);
      };
      for (let i = 0; i <= H; i++) for (let j = 0; j <= W; j++) {
        const a = i / H * Math.PI, b = j / W * Math.PI * 2, dx = Math.sin(a) * Math.sin(b), dy = Math.cos(a), dz = Math.sin(a) * Math.cos(b); let t = 0.2, k = 0;
        // 안쪽에서 바깥으로 나가며 겉면 찾기 (콧대까지는 멀리)
        for (; k < 60; k++) { const d = f(C[0] + dx * t, C[1] + dy * t, C[2] + dz * t); if (d > -0.004) break; t += Math.max(0.02, -d * 0.7); }
        const x = C[0] + dx * t, y = C[1] + dy * t, z = C[2] + dz * t; P.push(x, y, z);
        const nd = el(Math.abs(x), y, z, [0.4, 0.2, 0.42], [0.2, 0.34, 0.28]); c.copy(cs).lerp(red, smooth(0.7, 0.1, Math.hypot(x, y - 0.8, z - 1.1)) * 0.7 + smooth(0.5, 0.2, Math.abs(Math.abs(x) - 0.95)) * 0.25).lerp(cd, smooth(0.09, 0.0, nd)); col.push(c.r, c.g, c.b);
      }
      for (let i = 0; i < H; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
      base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); base.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); base.setIndex(I); base.computeVertexNormals();
      const N = base.attributes.normal.array; for (let i = 0; i <= H; i++) { const p = i * (W + 1) * 3, q = p + W * 3; for (let k = 0; k < 3; k++) N[p + k] = N[q + k] = (N[p + k] + N[q + k]) / 2; }
      const n = P.length / 3, D = new Float32Array(n * 3); for (let v = 0; v < n; v++) { D[v * 3] = P[v * 3] * 0.8 + P[v * 3 + 2] * 0.4; D[v * 3 + 1] = P[v * 3 + 1] * 0.8; D[v * 3 + 2] = GFX.MATS.skin.id; } base.setAttribute('duv', new THREE.BufferAttribute(D, 3)); _ng[id] = base;
    }
    const g = base.clone(); g.scale(s, s, s); return g;
  }
  const INST = {};
  function plant(type, x, z, ry = 0, s = 1, tint = 1, y = null) {
    if (y == null && (type === 'barrel2' || type === 'cone2' || type === 'snowman')) { const h = heightAt(x, z); for (let k = 0; k < 4; k++) if (Math.abs(heightAt(x + Math.cos(k * 1.571) * 0.5, z + Math.sin(k * 1.571) * 0.5) - h) > 0.2) return; } // 비탈에는 안 세움
    (INST[type] || (INST[type] = [])).push([x, y != null ? y : heightAt(x, z) - 0.05, z, ry, s, tint, y == null]);
    const d = PD[type];
    if (d && d.col) circle(x, z, d.col * s);
  }
  // 가까운 나무·바위는 면이 많은 모델로 바꿔 그림 (먼 건 가벼운 모델 그대로)
  const LODS = [], ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
  const LOD_CFG = { tree: [46, 40], tree2: [46, 36], pine: [44, 30], snowpine: [44, 24], bush: [30, 30], rock: [34, 24], boulder: [40, 16], palm: [50, 16], cactus: [40, 16], deadtree: [44, 24] };
  // 작은 것일수록 가까이서만 그림 (m)
  const FARS = { log: 85, stump: 65, mushroom: 85, nosecactus: 130, cactus: 150, cactus2: 120, opuntia: 110, agave: 65, fern: 55, broad: 50, root: 140, boulder: 150, rock: 120, barrel2: 80, bush: 130, lily: 70, crystal: 150, noserock: 140, drift: 80 };
  function buildInstances() {
    for (const k in FARS) if (PD[k]) PD[k].far = Math.min(PD[k].far || 300, FARS[k]);
    const tc = new THREE.Color();
    for (const [type, list] of Object.entries(INST)) {
      const def = PD[type];
      // 땅 고르기가 다 끝난 높이로 다시 앉힘. 밑동이 넓은 건 비탈의 낮은 쪽에 맞춤
      let foot = def.foot; if (foot == null) { const a = def.geo.attributes.position; def.geo.computeBoundingBox(); const bb = def.geo.boundingBox, hh = bb.max.y - bb.min.y, lim = bb.min.y + hh * 0.12; let r2 = 0; for (let v = 0; v < a.count; v++) if (a.getY(v) < lim) r2 = Math.max(r2, a.getX(v) ** 2 + a.getZ(v) ** 2); foot = def.foot = Math.min(1.6, Math.sqrt(r2) * 0.8); def.sinkMax = Math.min(1.1, hh * 0.35); }
      if (type !== 'lily') for (const it of list) { if (!it[6]) continue; const h = heightAt(it[0], it[2]), r = foot * it[4]; let lo = h; if (r > 0.12) for (let k = 0; k < 6; k++) lo = Math.min(lo, heightAt(it[0] + Math.cos(k * 1.047) * r, it[2] + Math.sin(k * 1.047) * r)); it[1] = Math.max(lo, h - def.sinkMax * it[4]) - (type === 'flower' ? 0.02 : 0.05); }
      const layers = [{ geo: def.geo, hi: def.hi, mat: def.sway === 'grass' ? VMAT_G : def.sway ? VMAT_T : MAT }];
      if (def.leaf) layers.push({ geo: def.leaf, hi: def.hiLeaf, mat: LMAT, leaf: true });
      const L = def.hi && LOD_CFG[type] ? { recs: [], curSet: new Set(), cur: [], r: LOD_CFG[type][0], cap: LOD_CFG[type][1], hi: [] } : null;
      const buckets = new Map(), CS = (def.far || 300) <= 100 && list.length > 60 ? 32 : 64;
      for (const it of list) {
        const k = Math.floor((it[0] + HALF) / CS) + ',' + Math.floor((it[2] + HALF) / CS);
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(it);
      }
      for (const items of buckets.values()) {
        let cx = 0, cy = 0, cz = 0;
        for (const it of items) { cx += it[0]; cy += it[1]; cz += it[2]; }
        cx /= items.length; cy /= items.length; cz /= items.length;
        let r = 0;
        for (const it of items) r = Math.max(r, Math.hypot(it[0] - cx, it[1] - cy, it[2] - cz) + (def.h || 3) * it[4]);
        const ms = layers.map(ly => {
          const geo = ly.geo.clone(), mesh = new THREE.InstancedMesh(geo, ly.mat, items.length);
          geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), r + 2);
          mesh.castShadow = !!def.shadow; mesh.receiveShadow = true;
          mesh.userData.ptype = type; if (ly.leaf) { mesh.userData.leaf = true; mesh.userData.noCol = true; }
          scene.add(mesh);
          chunks.push({ mesh, x: cx, z: cz, far: (def.far || 300) + r });
          return mesh;
        });
        items.forEach((it, i) => {
          const m = mat4(it[0], it[1], it[2], 0, it[3], 0, it[4], it[4], it[4]), cs = [];
          ms.forEach((mesh, q) => {
            mesh.setMatrixAt(i, m);
            const t = it[5];
            // 색을 준 나무(단풍 등)는 잎에만 물들임
            if (Array.isArray(t)) { if (ms.length > 1 && !q) tc.setRGB(1, 1, 1); else tc.setRGB(t[0], t[1], t[2]); } else if (typeof t === 'number') tc.setRGB(t * (0.94 + (i % 5) * 0.03), t, t * (0.94 + (i % 4) * 0.03)); else if (ms.length > 1 && !q) tc.setRGB(1, 1, 1); else tc.set(t);
            mesh.setColorAt(i, tc); cs.push(tc.clone());
          });
          if (L) L.recs.push({ ms, i, x: it[0], z: it[2], m, cs });
        });
        for (const mesh of ms) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
      }
      if (L && L.recs.length) {
        L.cap = Math.min(L.cap, L.recs.length);
        for (const ly of layers) {
          const hi = new THREE.InstancedMesh(ly.hi(), ly.mat, L.cap);
          for (let k = 0; k < L.cap; k++) hi.setColorAt(k, tc.set('#ffffff'));
          hi.count = 0; hi.frustumCulled = false;
          hi.castShadow = !!def.shadow; hi.receiveShadow = true;
          hi.userData.ptype = type; hi.userData.lodHi = true; if (ly.leaf) { hi.userData.leaf = true; hi.userData.noCol = true; }
          scene.add(hi); L.hi.push(hi);
        }
        LODS.push(L);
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
      for (const r of L.cur) if (!want.has(r)) for (const m of r.ms) { m.setMatrixAt(r.i, r.m); dirty.add(m); }
      for (const r of want) if (!L.curSet.has(r)) for (const m of r.ms) { m.setMatrixAt(r.i, ZERO_M); dirty.add(m); }
      for (const m of dirty) m.instanceMatrix.needsUpdate = true;
      L.hi.forEach((hi, q) => {
        near.forEach(([, r], k) => { hi.setMatrixAt(k, r.m); hi.setColorAt(k, r.cs[q]); });
        hi.count = near.length; hi.instanceMatrix.needsUpdate = true; hi.instanceColor.needsUpdate = true;
      });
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
  // 두께 있는 맞배지붕: 처마 쪽이 살짝 들리고, 기와 무늬가 경사를 따라 흐름 (uv 는 미터)
  function roofGeo(len, D, rh, sag = 0.18, th = 0.16) {
    const NX = Math.max(2, Math.round(len / 1.6)), NY = 6, P = [], UV = [], I = [], sl = Math.hypot(D, rh);
    const pt = (sd, i, t, lift) => { const x = -len / 2 + len * i / NX; const y = rh * (1 - t) - Math.sin(Math.min(1, t) * Math.PI) * sag + (t > 0.86 ? (t - 0.86) * 0.5 : 0) + lift + Math.sin(i * 1.7 + t * 3) * 0.012; return [x, y, sd * D * t]; };
    for (const sd of [1, -1]) for (const lift of [th, 0]) {
      const o = P.length / 3;
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { P.push(...pt(sd, i, j / NY, lift)); UV.push(len * i / NX * sd, sl * j / NY); }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = o + j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; if ((sd > 0) === (lift > 0)) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
      if (lift) { // 처마 끝과 박공 옆면
        const st = (A, B2, nrmFlip) => { const q = P.length / 3; for (const [p, h] of [[A, 0], [B2, 0], [A, -th], [B2, -th]]) { P.push(p[0], p[1] + h, p[2]); UV.push(p[0], p[2] + h); } if (nrmFlip) I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); };
        for (let i = 0; i < NX; i++) st(pt(sd, i, 1, th), pt(sd, i + 1, 1, th), sd < 0);
        for (let j = 0; j < NY; j++) { st(pt(sd, NX, j / NY, th), pt(sd, NX, (j + 1) / NY, th), sd > 0); st(pt(sd, 0, j / NY, th), pt(sd, 0, (j + 1) / NY, th), sd < 0); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.userData.uvm = true; return g;
  }
  // 두 점을 잇는 각재
  function beam(b, col, x0, y0, z0, x1, y1, z1, w, d) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz), q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), V3(dx / L, dy / L, dz / L));
    b.addM(G.box, col, new THREE.Matrix4().compose(V3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), q, V3(w, L, d)));
  }
  // 모서리를 엇갈려 쌓은 돌
  function quoins(b, x, z, y0, y1, sx, sz, col, sz0 = 0.62) {
    let k = 0; const c = hex(col);
    for (let y = y0; y < y1 - 0.12; y += 0.42, k++) { const a = k % 2 ? sz0 : sz0 * 0.62, d = k % 2 ? sz0 * 0.62 : sz0; b.add(G.box, c.clone().multiplyScalar(0.88 + hash(k, x * 9 | 0, z * 7 | 0) * 0.24), x - sx * (a / 2 - 0.07), y + 0.2, z - sz * (d / 2 - 0.07), 0, 0, 0, a, 0.39, d); }
  }
  // 집: 앞면이 +z (ry로 회전)
  const smokes = [];
  function house(x, z, ry, o) {
    const w = o.w || 9, d = o.d || 7, h = o.h || 4.4, rh = o.rh || 3;
    const g = new THREE.Group();
    const y0 = Math.min(heightAt(x - w / 2, z - d / 2), heightAt(x + w / 2, z - d / 2), heightAt(x - w / 2, z + d / 2), heightAt(x + w / 2, z + d / 2), heightAt(x, z));
    pad(x, z + 0, w / 2 + 1.2, d / 2 + 2.4, ry, y0, 4);
    const trim = o.trim || '#5e4128', roofC = hex(o.roof || '#c0504d').lerp(hex('#6b4a3e'), 0.62), shutter = hex(o.shutter || o.roof || '#7a5838').lerp(hex('#5a4636'), 0.45), wall = hex(o.wall || '#f0e2c6').lerp(hex('#dcc7a2'), 0.45);
    const h1 = Math.min(2.72, h * 0.6), ov = 0.32, sR = rng(Math.abs(x * 31 + z * 7) | 0), W2 = w / 2, D2 = d / 2, U2 = D2 + ov, UW = W2 + ov * 0.6;
    const b = B();
    // 1층: 돌담 · 2층: 회벽에 나무 뼈대가 앞뒤로 튀어나옴
    b.mat('stone').add(G.box, '#8d8477', 0, -0.5, 0, 0, 0, 0, w + 0.7, 1.2, d + 0.7);
    b.add(G.box, '#a89e8e', 0, h1 / 2, 0, 0, 0, 0, w, h1, d);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) quoins(b, sx * W2, sz * D2, 0.05, h1, sx, sz, '#c2b8a6');
    b.mat('plaster').add(G.box, wall, 0, (h1 + h) / 2, 0, 0, 0, 0, UW * 2, h - h1, U2 * 2);
    b.addM(prism(UW * 2 - 0.05, U2 * 2, rh - 0.05), wall, mat4(0, h, 0, 0, 0, 0, 1, 1, 1));
    b.mat('wood');
    for (const sz of [-1, 1]) {
      b.add(G.box, trim, 0, h1 + 0.02, sz * (U2 - 0.06), 0, 0, 0, UW * 2 + 0.16, 0.26, 0.3);
      b.add(G.box, trim, 0, h - 0.1, sz * (U2 + 0.01), 0, 0, 0, UW * 2 + 0.1, 0.22, 0.14);
      for (let k = 0; k <= Math.round(w / 0.9); k++) b.add(G.box, trim, -W2 + k * w / Math.round(w / 0.9), h1 - 0.15, sz * (D2 + ov * 0.45), 0, 0, 0, 0.15, 0.16, ov + 0.36); // 바닥보 끝
      const n = Math.max(3, Math.round(w / 2.1));
      for (let k = 0; k <= n; k++) { const px = -UW + 0.09 + (UW * 2 - 0.18) * k / n; b.add(G.box, trim, px, (h1 + h) / 2, sz * (U2 + 0.01), 0, 0, 0, 0.2, h - h1, 0.13);
        if (k < n && (k === 0 || k === n - 1)) { const p2 = -UW + 0.09 + (UW * 2 - 0.18) * (k + 1) / n, m = k === 0; beam(b, trim, m ? px : p2, h1 + 0.15, sz * (U2 + 0.005), m ? p2 : px, h - 0.2, sz * (U2 + 0.005), 0.15, 0.1); } }
    }
    for (const sx of [-1, 1]) {
      b.add(G.box, trim, sx * (UW + 0.01), h1 + 0.02, 0, 0, 0, 0, 0.14, 0.26, U2 * 2 + 0.1).add(G.box, trim, sx * (UW + 0.01), h - 0.1, 0, 0, 0, 0, 0.14, 0.22, U2 * 2);
      for (const pz of [-1, -0.36, 0.36, 1]) b.add(G.box, trim, sx * (UW + 0.01), (h1 + h) / 2, pz * (U2 - 0.09), 0, 0, 0, 0.13, h - h1, 0.2);
      // 박공 뼈대
      b.add(G.box, trim, sx * (UW + 0.0), h + rh * 0.42, 0, 0, 0, 0, 0.12, rh * 0.84, 0.2).add(G.box, trim, sx * (UW + 0.0), h + rh * 0.34, 0, 0, 0, 0, 0.12, 0.17, U2 * 1.28);
      for (const sz of [-1, 1]) beam(b, trim, sx * UW, h + 0.05, sz * U2 * 0.62, sx * UW, h + rh * 0.36, sz * U2 * 0.08, 0.11, 0.15);
    }
    // 지붕 + 박공널 + 서까래 끝 + 용마루 기와
    const D = U2 + 0.62, RL = UW * 2 + 1.1, sl = Math.hypot(D, rh), sa = Math.atan2(rh, D), rh2 = rh * D / U2;
    b.mat('tile').addM(roofGeo(RL, D, rh2, 0.16), roofC, mat4(0, h - rh * 0.62 / U2 + 0.06, 0, 0, 0, 0, 1, 1, 1), null, 40);
    const rTop = h - rh * 0.62 / U2 + 0.06 + rh2;
    const rc = Math.round(RL / 0.42); for (let k = 0; k < rc; k++) b.addM(new THREE.CylinderGeometry(0.17, 0.2, 0.45, 8, 1, false, 0, Math.PI), roofC.clone().multiplyScalar(0.72 + hash(k, 5, 9) * 0.2), mat4(-RL / 2 + (k + 0.5) * RL / rc, rTop + 0.1, 0, 0, 0, Math.PI / 2, 1, 1, 1));
    b.mat('wood');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(b, trim, sx * (RL / 2 - 0.02), rTop - rh2 + 0.02, sz * D, sx * (RL / 2 - 0.02), rTop - 0.02, 0, 0.12, 0.3);
    for (let k = 0; k <= Math.round(w / 0.8); k++) for (const sz of [-1, 1]) b.add(G.box, trim, -UW + 0.1 + (UW * 2 - 0.2) * k / Math.round(w / 0.8), rTop - rh2 + 0.12, sz * (D - 0.36), sz * sa, 0, 0, 0.12, 0.14, 0.72);
    // 문: 돌 아치 문틀 · 널문 · 쇠 경첩 · 돌계단 · 나무 차양
    b.mat('stone'); for (const sd of [-1, 1]) for (let k = 0; k < 5; k++) b.add(G.box, k % 2 ? '#c9bfad' : '#b8ae9c', sd * (0.92 - (k % 2) * 0.05), 0.25 + k * 0.42, D2 + 0.04, 0, 0, 0, 0.34 + (k % 2) * 0.1, 0.4, 0.22);
    for (let k = 0; k < 9; k++) { const a = Math.PI * (k + 0.5) / 9; b.add(G.box, k % 2 ? '#c9bfad' : '#b8ae9c', Math.cos(a) * 0.93, 1.9 + Math.sin(a) * 0.62, D2 + 0.04, 0, 0, a - Math.PI / 2, 0.36, 0.3, k === 4 ? 0.3 : 0.22); }
    b.mat('planks').add(G.box, '#6d4527', 0, 1.0, D2 + 0.02, 0, 0, 0, 1.52, 2.0, 0.12).addM(G.cyl20, '#6d4527', mat4(0, 1.93, D2 + 0.02, Math.PI / 2, 0, 0, 0.76, 0.12, 0.5));
    b.mat('metal'); for (const dy of [0.55, 1.65]) b.add(G.box, '#2c2a2b', -0.2, dy, D2 + 0.1, 0, 0, 0, 1.0, 0.09, 0.04); b.add(G.torus, '#c8a24a', 0.5, 1.12, D2 + 0.12, 0, 0, 0, 0.09, 0.09, 0.12);
    b.mat('stone').add(G.box, '#a59b8b', 0, 0.02, D2 + 0.85, 0, 0, 0, 2.5, 0.16, 1.1).add(G.box, '#b5ab9a', 0, 0.14, D2 + 0.55, 0, 0, 0, 2.0, 0.16, 0.7);
    // 창: 깊은 나무 창틀 · 돌 창대 · 널 덧문 · 꽃 상자
    const y1 = Math.min(1.55, h1 * 0.58), y2 = (h1 + h) / 2 + 0.02, H2 = Math.min(1.15, h - h1 - 0.5);
    const wins = [[-w * 0.31, y1, D2, 0, 1.15, 1.05, 1], [w * 0.31, y1, D2, 0, 1.15, 1.05, 1], [-W2, y1, 0, -1, 1.1, 1.0, 0], [W2, y1, 0, 1, 1.1, 1.0, 0], [-w * 0.27, y1, -D2, 2, 1.1, 1.0, 0], [w * 0.27, y1, -D2, 2, 1.1, 1.0, 0]];
    if (H2 > 0.7) { for (const px of o.key ? [-w * 0.36, w * 0.36] : [-w * 0.3, 0, w * 0.3]) wins.push([px, y2, U2, 0, 1.0, H2, 0]); for (const px of [-w * 0.27, w * 0.27]) wins.push([px, y2, -U2, 2, 1.0, H2, 0]); }
    wins.push([-UW, h + rh * 0.2, 0, -1, 0.62, 0.62, 0], [UW, h + rh * 0.2, 0, 1, 0.62, 0.62, 0]);
    const fcol = ['#e0506e', '#f2c53b', '#f4f1ea', '#9a7be0', '#e8792c'], glass = [];
    wins.forEach(([wx, wy, wz, sd, ww, wh, front], k) => {
      const wr = sd === 2 ? Math.PI : sd * Math.PI / 2, M = mat4(wx, wy, wz, 0, wr, 0, 1, 1, 1), A = (col, px, py, pz, sx, sy, szz, rz = 0) => b.addM(G.box, col, M.clone().multiply(mat4(px, py, pz, 0, 0, rz, sx, sy, szz)));
      b.mat('wood'); A(trim, 0, wh / 2 + 0.09, 0.09, ww + 0.36, 0.18, 0.24); for (const q of [-1, 1]) A(trim, q * (ww / 2 + 0.08), 0, 0.08, 0.16, wh, 0.2);
      A('#4a3422', 0, 0, 0.06, 0.055, wh, 0.07); A('#4a3422', 0, wh * 0.12, 0.06, ww, 0.05, 0.07);
      b.mat(wy < h1 ? 'stone' : 'wood'); A(wy < h1 ? '#c9bfad' : trim, 0, -wh / 2 - 0.08, 0.12, ww + 0.42, 0.16, 0.32);
      if (front || (wy > h1 && ww > 0.8 && sd === 0)) for (const q of [-1, 1]) { b.mat('planks'); A(shutter, q * (ww / 2 + 0.44), 0, 0.1, 0.5, wh + 0.12, 0.06, q * 0.015); b.mat('wood'); for (const dy of [-0.3, 0.3]) A(shutter.clone().multiplyScalar(0.7), q * (ww / 2 + 0.44), dy * wh, 0.15, 0.48, 0.08, 0.04); }
      if (front) { b.mat('wood'); A('#6a4527', 0, -wh / 2 - 0.3, 0.3, ww + 0.2, 0.26, 0.3); b.mat('none'); for (let f = 0; f < 9; f++) { const fx = -ww / 2 + f * ww / 8; b.addM(G.sph, f % 3 === 1 ? '#4f7a34' : fcol[(f + k) % 5], M.clone().multiply(mat4(fx, -wh / 2 - 0.1 + (f % 2) * 0.05, 0.3 + (f % 3 - 1) * 0.07, 0, 0, 0, 0.085, 0.075, 0.085))); } }
      glass.push(M.clone().multiply(mat4(0, 0, 0.03, 0, 0, 0, ww, wh, 0.04)));
    });
    if (o.chimney) {
      const cx = w * 0.28, cy = rTop - rh * 0.25; b.mat('brick').add(G.box, '#8f6a55', cx, cy, -d * 0.15, 0, 0, 0, 0.82, 2.3, 0.82); b.mat('stone').add(G.box, '#9d9283', cx, cy + 1.2, -d * 0.15, 0, 0, 0, 1.04, 0.2, 1.04);
      b.mat('tile'); for (const q of [-0.19, 0.19]) b.add(G.cyl12, '#a8573c', cx + q, cy + 1.48, -d * 0.15, 0, 0, 0, 0.13, 0.42, 0.13);
    }
    // 벽을 타고 오른 담쟁이
    if (!quality.mobile) { const L = Leaves(), cl = []; for (let k = 0; k < 9; k++) { const t = k / 8; cl.push([W2 + 0.02 - sR() * 0.5, 0.3 + t * (h - 0.6), D2 - 0.9 + (sR() - 0.5) * 1.1 * (1 - t * 0.5) + t * ov * 0.4, 0.42 - t * 0.14, 1.0]); } foliage(L, cl.map(c => [W2 + 0.06, c[1], c[2] - 0.6, c[3]]), { seed: (Math.abs(x) * 13 | 0) + 3, center: [0, 1, 0], q: 3, lo: '#3f5c26', hi: '#7f9f45', size: 0.2, n: 95, y0: 0, y1: h }); const iv = new THREE.Mesh(L.geo(), LMAT); iv.castShadow = true; iv.receiveShadow = true; iv.userData.noCol = true; g.add(iv); }
    g.add(b.mesh());
    const wb = B({ ao: false, jitter: false, mat: 'none' });
    for (const M of glass) wb.addM(G.box, '#ffffff', M);
    g.add(new THREE.Mesh(wb.geo(), winMat));
    // 문 옆 벽등 (밤에 켜짐)
    for (const sd of [-1, 1]) {
      const sc = new THREE.Mesh(G.box, lampMat); sc.scale.set(0.2, 0.3, 0.2); sc.position.set(sd * 1.5, 2.05, d / 2 + 0.16); g.add(sc);
      const gl = new THREE.Sprite(glowMat); gl.scale.set(1.5, 1.5, 1); gl.position.set(sd * 1.5, 2.05, d / 2 + 0.3); g.add(gl);
      lamps.push({ x, z, glow: gl });
    }
    // 굴뚝 연기
    if (o.chimney) {
      const puffs = [];
      for (let k = 0; k < 4; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color: '#e9ecef', transparent: true, depthWrite: false, opacity: 0 }));
        sp.position.set(w * 0.28, h + rh + 1.5, -d * 0.15); g.add(sp); puffs.push(sp);
      }
      smokes.push({ puffs, bx: w * 0.28, by: h + rh + 1.6, bz: -d * 0.15, ph: hash(x | 0, z | 0, 3) * 4 });
    }
    // 간판: 2층 벽에 쇠사슬로 건 액자 + 지붕 위 나무 간판
    if (o.key) {
      const k = Math.min(1, (h - h1 + 0.35) / ((o.signSize || [2.6, 2])[1] + 0.34)), sz = (o.signSize || [2.6, 2]).map(v => v * k), sy = (h1 + h) / 2 - 0.12;
      const fr = B().mat('wood').add(G.box, '#4a301c', 0, 0, 0, 0, 0, 0, sz[0] + 0.34, sz[1] + 0.34, 0.14).mat('metal').add(G.box, '#b8903c', 0, 0, 0.03, 0, 0, 0, sz[0] + 0.12, sz[1] + 0.12, 0.13).mesh();
      fr.position.set(0, sy, U2 + 0.16); g.add(fr);
      const zp = zzalPlane(o.key, sz[0], sz[1], { seed: x * 7 + z }); zp.position.set(0, sy, U2 + 0.27); g.add(zp);
    }
    if (o.text) {
      const tw = Math.min(w * 0.92, 1.0 + o.text.length * 0.72), tp = textPlane(o.text, tw, { fg: '#ffeec2', stroke: '#2c1a0c', size: 80, glow: 0.4 }), th = tw * tp.geometry.parameters.height / tp.geometry.parameters.width, ty = h + rh * 0.62;
      const bd = B().mat('planks').add(G.box, '#6a4527', 0, 0, 0, 0, 0, 0, tw + 0.3, th + 0.1, 0.14).mat('wood').add(G.box, '#4a301c', 0, th / 2 + 0.08, 0, 0, 0, 0, tw + 0.5, 0.14, 0.24).add(G.box, '#4a301c', 0, -th / 2 - 0.08, 0, 0, 0, 0, tw + 0.5, 0.14, 0.24);
      for (const q of [-1, 1]) bd.add(G.box, '#4a301c', q * (tw / 2 + 0.16), -0.5, -0.05, 0, 0, 0, 0.16, th + 1.3, 0.16);
      const sg = bd.mesh(); tp.position.z = 0.085; sg.add(tp); sg.position.set(0, ty, D * 0.72); sg.rotation.x = -0.06; g.add(sg);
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
    const W = Math.min(5, 1 + text.length * 0.5), sb = B({ crease: 45 });
    for (const q of [-1, 1]) { sb.mat('bark').add(G.cyl8, '#6b4a30', q * (W / 2 + 0.1), 1.42, 0, 0, q, q * 0.015, 0.13, 2.95, 0.13).add(G.cone8, '#5b3e28', q * (W / 2 + 0.1), 2.98, 0, 0, 0, 0, 0.15, 0.2, 0.15); for (let k = 0; k < 4; k++) sb.mat('rock').add(blob(k, 1, 0.1), k % 2 ? '#9d9586' : '#857e70', q * (W / 2 + 0.1) + Math.cos(k * 1.7) * 0.22, 0.06, Math.sin(k * 1.7) * 0.22, 0, k, 0, 0.17, 0.13, 0.16); }
    for (let k = 0; k < 3; k++) sb.mat('planks').add(G.box, ['#9a6f43', '#a87b4a', '#94683d'][k], 0, 2.05 + k * 0.31, 0, 0, 0, (k - 1) * 0.004, W + 0.1 + (k % 2) * 0.12, 0.295, 0.09);
    for (const q of [-1, 1]) for (const y of [2.12, 2.6]) sb.mat('metal').add(G.sph, '#2c2a2b', q * (W / 2 - 0.12), y, 0.05, 0, 0, 0, 0.035, 0.035, 0.03).add(G.sph, '#2c2a2b', q * (W / 2 - 0.12), y, -0.05, 0, 0, 0, 0.035, 0.035, 0.03);
    g.add(sb.mesh());
    const tp = textPlane(text, Math.min(4.6, 0.8 + text.length * 0.46), { size: 64, fg: '#fff6dc', stroke: '#4a2f14', glow: 0.2 });
    tp.position.set(0, 2.36, 0.06); g.add(tp);
    const tp2 = tp.clone(); tp2.position.z = -0.06; tp2.rotation.y = Math.PI; g.add(tp2);
    place(g, x, z, ry);
    for (const q of [-1, 1]) circle(x + Math.cos(ry) * q * (W / 2 + 0.1), z - Math.sin(ry) * q * (W / 2 + 0.1), 0.2); reserve(x, z, 2.2);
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
    pad(0, 0, PLAZA_R + 0.5, null, 0, 1.8, 2.5, -1);
    // 분수 둘레에 글을 새긴 돌판 (닳은 돌)
    const px = quality.mobile ? 512 : 1024, r0 = 5.35, r1 = 6.95, S = px / (r1 * 2), c = canvas(px, px), g = c.getContext('2d'), m = px / 2, R = rng(404), n = 30;
    for (let k = 0; k < n; k++) { const a0 = (k + 0.035) / n * PI2, a1 = (k + 0.965) / n * PI2, v = 150 + R() * 26; g.fillStyle = `rgb(${v},${v * 0.955 | 0},${v * 0.87 | 0})`; g.beginPath(); g.arc(m, m, (r1 - 0.04 - R() * 0.06) * S, a0, a1); g.arc(m, m, (r0 + 0.04 + R() * 0.05) * S, a1, a0, true); g.closePath(); g.fill(); }
    const msg = '뭉탱이 월드에 오신 것을 환영합니다 · 근심 걱정 모두 떨쳐버리고 뭉탱이 · ', fs = S * 0.86, rt = 6.12 * S; g.font = `400 ${fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const sc = PI2 * rt / g.measureText(msg).width; let acc = 0;
    for (const ch of msg) { const cw = g.measureText(ch).width * sc, a = Math.PI / 2 - (acc + cw / 2) / rt; g.save(); g.translate(m + Math.cos(a) * rt, m + Math.sin(a) * rt); g.rotate(a - Math.PI / 2); g.fillStyle = 'rgba(235,226,205,.55)'; g.fillText(ch, 1.4, 1.8); g.fillStyle = 'rgba(58,48,38,.82)'; g.fillText(ch, 0, 0); g.restore(); acc += cw; }
    g.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 2600; k++) { const w2 = R() * 7 * px / 1024; g.fillStyle = R() < 0.5 ? `rgba(60,58,38,${R() * 0.16})` : `rgba(240,232,214,${R() * 0.12})`; g.beginPath(); g.arc(R() * px, R() * px, w2, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over';
    const disc = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96, 1), new THREE.MeshStandardMaterial({ map: texOf(c), transparent: true, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.receiveShadow = true; disc.position.set(0, 1.8 + 0.03, 0); disc.userData.noCol = true; scene.add(disc);
    // 케황궁 가는 빨간 융단 (땅 높이를 따라감)
    const cc2 = canvas(64, 256), cg = cc2.getContext('2d');
    cg.fillStyle = '#a3182a'; cg.fillRect(0, 0, 64, 256);
    cg.fillStyle = '#e9c46a'; cg.fillRect(3, 0, 5, 256); cg.fillRect(56, 0, 5, 256);
    cg.fillStyle = 'rgba(255,220,140,.25)'; for (let y = 0; y < 256; y += 32) { cg.beginPath(); cg.moveTo(32, y + 6); cg.lineTo(44, y + 16); cg.lineTo(32, y + 26); cg.lineTo(20, y + 16); cg.fill(); }
    const ct = texOf(cc2); ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(1, 6);
    const z0 = -11.9, z1 = -25.5, L = z0 - z1;
    const cgeo = new THREE.PlaneGeometry(2.6, L, 1, 24); cgeo.rotateX(-Math.PI / 2);
    const cp = cgeo.attributes.position;
    for (let i = 0; i < cp.count; i++) { const wz = (z0 + z1) / 2 + cp.getZ(i); cp.setY(i, Math.max(heightAt(cp.getX(i), wz) + 0.06, Math.hypot(cp.getX(i), wz) < PLAZA_R + 0.4 ? 1.8 + 0.06 : -9)); cp.setZ(i, wz); }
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
    const drops = new THREE.Points(dg, new THREE.PointsMaterial({ map: dotTex(), color: '#d8f2ff', size: 0.15, transparent: true, opacity: 0.85, depthWrite: false }));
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
    const cb = B(), wallC = grad('#b9b0a0', '#d9d1c2', 0, 10, 0.05), trimC = '#d8d0c0', dk = '#9b9181', roofB = '#4a5f9c';
    cb.mat('stone').add(G.box, dk, 0, -0.5, 0, 0, 0, 0, 26, 1.4, 14);
    cb.add(G.box, wallC, 0, 5, 0, 0, 0, 0, 18, 10, 10);
    // 밑단 경사 · 띠돌 · 벽기둥
    for (const sz of [-1, 1]) { cb.add(G.box, dk, 0, 0.7, sz * 5.0, 0, 0, 0, 18.4, 1.6, 0.5).add(G.box, trimC, 0, 4.35, sz * 5.0, 0, 0, 0, 18.3, 0.3, 0.34).add(G.box, trimC, 0, 9.7, sz * 5.05, 0, 0, 0, 18.6, 0.5, 0.6);
      for (const px of [-8.4, -5.0, -2.95, 2.95, 5.0, 8.4]) { cb.add(G.box, '#c4bbab', px, 4.8, sz * 5.02, 0, 0, 0, 0.62, 9.6, 0.5); cb.add(G.box, trimC, px, 9.1, sz * 5.08, 0, 0, 0, 0.86, 0.4, 0.7).add(G.box, dk, px, 0.8, sz * 5.1, 0, 0, 0, 0.9, 1.6, 0.7); }
      for (let k = 0; k < 24; k++) cb.add(G.box, '#c4bbab', -8.8 + k * 0.765, 9.3, sz * 5.2, 0, 0, 0, 0.3, 0.34, 0.4); } // 까치발
    for (const sx of [-1, 1]) cb.add(G.box, dk, sx * 9.0, 0.7, 0, 0, 0, 0, 0.5, 1.6, 10.2).add(G.box, trimC, sx * 9.0, 4.35, 0, 0, 0, 0, 0.34, 0.3, 10).add(G.box, trimC, sx * 9.05, 9.7, 0, 0, 0, 0, 0.6, 0.5, 10.4);
    // 성가퀴 (갓돌 얹은 톱니)
    const merlon = (x, z, a, w = 1.1) => cb.add(G.box, '#c9c0b0', x, 10.5, z, 0, a, 0, w, 1.1, 0.55).add(G.box, trimC, x, 11.1, z, 0, a, 0, w + 0.16, 0.16, 0.72);
    for (let k = -4; k <= 4; k++) for (const sz of [5.1, -5.1]) merlon(k * 2, sz, 0);
    for (let k = -2; k <= 2; k++) for (const sx of [9.1, -9.1]) merlon(sx, k * 2, Math.PI / 2);
    cb.add(G.box, '#a79d8c', 0, 10.02, 0, 0, 0, 0, 18, 0.1, 10);
    // 본채 지붕: 푸른 슬레이트 + 지붕창 + 금빛 용마루
    cb.mat('slate').addM(roofGeo(17.0, 4.7, 5.4, 0.35, 0.2), roofB, mat4(0, 10.1, 0, 0, 0, 0, 1, 1, 1), null, 40);
    cb.mat('stone').addM(prism(16.4, 9.0, 5.2), '#c4bbab', mat4(0, 10.05, 0, 0, 0, 0, 1, 1, 1));
    cb.mat('metal').add(G.cyl8, '#c9a64a', 0, 15.72, 0, 0, 0, Math.PI / 2, 0.15, 17.2, 0.15); for (let k = -8; k <= 8; k++) cb.add(G.cone8, '#c9a64a', k, 16.0, 0, 0, 0, 0, 0.09, 0.5, 0.09);
    for (const px of [-5.4, 5.4]) { cb.mat('stone').add(G.box, '#cfc6b6', px, 11.7, 3.0, 0, 0, 0, 1.7, 2.2, 1.8); cb.mat('slate').addM(roofGeo(2.2, 1.15, 1.0, 0.05, 0.12), roofB, mat4(px, 12.75, 3.0, 0, Math.PI / 2, 0, 1, 1, 1), null, 40); cb.mat('stone').addM(prism(1.8, 1.7, 0.85), '#cfc6b6', mat4(px, 12.75, 3.0, 0, Math.PI / 2, 0, 1, 1, 1)); }
    const cone = (r, h2) => { const p = []; for (let k = 0; k <= 9; k++) { const t = k / 9; p.push(new THREE.Vector2(Math.max(0.01, r * (1 - t) * (1 - 0.22 * Math.sin(t * Math.PI)) + (t < 0.12 ? (0.12 - t) * r * 0.9 : 0)), t * h2)); } return new THREE.LatheGeometry(p, 24); };
    for (const [tx, tz] of [[-10.5, 5], [10.5, 5], [-10.5, -5], [10.5, -5]]) {
      cb.mat('stone').add(new THREE.CylinderGeometry(2.42, 2.85, 1.9, 24), dk, tx, 0.55, tz);
      cb.add(new THREE.CylinderGeometry(2.18, 2.36, 13.0, 24), grad('#b9b0a0', '#d6cebf', 0, 13, 0.05), tx, 7.0, tz);
      for (const yy of [4.35, 9.7]) cb.add(new THREE.CylinderGeometry(2.42, 2.42, 0.3, 24), trimC, tx, yy, tz);
      // 돌출부를 받치는 까치발 + 난간
      for (let m = 0; m < 16; m++) { const a = m / 16 * PI2; cb.add(G.box, '#c4bbab', tx + Math.cos(a) * 2.4, 13.05, tz + Math.sin(a) * 2.4, 0, -a, 0, 0.55, 0.6, 0.26); }
      cb.add(new THREE.CylinderGeometry(2.78, 2.78, 0.75, 24), '#c9c0b0', tx, 13.7, tz).add(new THREE.CylinderGeometry(2.86, 2.86, 0.14, 24), trimC, tx, 14.12, tz);
      for (let m = 0; m < 12; m++) { const a = m / 12 * PI2; cb.add(G.box, '#c9c0b0', tx + Math.cos(a) * 2.55, 14.6, tz + Math.sin(a) * 2.55, 0, -a, 0, 0.42, 0.95, 0.72).add(G.box, trimC, tx + Math.cos(a) * 2.55, 15.12, tz + Math.sin(a) * 2.55, 0, -a, 0, 0.56, 0.12, 0.86); }
      cb.add(new THREE.CylinderGeometry(1.75, 1.75, 1.6, 20), '#c4bbab', tx, 14.8, tz);
      cb.mat('slate').add(cone(2.3, 4.8), roofB, tx, 15.45, tz);
      cb.mat('metal').add(G.sph, '#c9a64a', tx, 20.2, tz, 0, 0, 0, 0.2, 0.2, 0.2).add(G.cyl6, '#8a8f98', tx, 21.0, tz, 0, 0, 0, 0.05, 1.7, 0.05);
      const out = tz > 0 ? 1 : -1, sg = tx > 0 ? 1 : -1;
      for (const sy of [3.2, 7.4, 11.4]) { const a = Math.atan2(out * 0.9, sg * 0.45), ex = tx + Math.cos(a) * 2.24, ez = tz + Math.sin(a) * 2.24; cb.mat('none').add(G.box, '#15171b', ex, sy, ez, 0, -a + Math.PI / 2, 0, 0.2, 1.0, 0.12); cb.mat('stone'); for (const q of [-0.62, 0.62]) cb.add(G.box, trimC, ex, sy + q, ez, 0, -a + Math.PI / 2, 0, 0.6, 0.2, 0.24); for (const q of [-0.22, 0.22]) cb.add(G.box, trimC, ex - Math.sin(a) * q, sy, ez + Math.cos(a) * q, 0, -a + Math.PI / 2, 0, 0.16, 1.1, 0.22); }
    }
    // 성문: 홍예돌을 두른 깊은 아치 + 널문 + 쇠창살문
    cb.mat('stone').add(G.box, '#c4bbab', 0, 3.8, 5.2, 0, 0, 0, 5.6, 7.6, 0.8).add(G.box, trimC, 0, 7.7, 5.25, 0, 0, 0, 6.0, 0.36, 1.1);
    cb.mat('none').add(G.box, '#17140f', 0, 2.3, 5.56, 0, 0, 0, 3.3, 4.6, 0.1).add(G.cyl20, '#17140f', 0, 4.6, 5.56, Math.PI / 2, 0, 0, 1.65, 0.1, 1.65);
    cb.mat('planks'); for (const q of [-1, 1]) cb.add(G.box, '#6d4829', q * 0.8, 2.3, 5.6, 0, 0, 0, 1.52, 4.5, 0.12);
    cb.mat('metal'); for (const q of [-1, 1]) { for (const yy of [0.7, 2.2, 3.7]) cb.add(G.box, '#2c2a2b', q * 0.8, yy, 5.68, 0, 0, 0, 1.45, 0.14, 0.05); for (let m = 0; m < 9; m++) cb.add(G.sph, '#3a3838', q * 0.8 + ((m % 3) - 1) * 0.5, 0.7 + ((m / 3) | 0) * 1.5, 5.72, 0, 0, 0, 0.055, 0.055, 0.04); cb.add(G.torus, '#c9a64a', q * 0.28, 2.3, 5.74, 0, 0, 0, 0.17, 0.17, 0.2); }
    for (let k = -3; k <= 3; k++) { cb.add(G.box, '#2f2f33', k * 0.45, 5.35, 5.68, 0, 0, 0, 0.08, 1.7, 0.08).add(G.cone4, '#2f2f33', k * 0.45, 4.42, 5.68, Math.PI, 0, 0, 0.07, 0.22, 0.07); } for (const yy of [4.9, 5.5, 6.0]) cb.add(G.box, '#2f2f33', 0, yy, 5.68, 0, 0, 0, 3.0, 0.07, 0.07);
    cb.mat('stone'); for (let k = 0; k < 13; k++) { const a = Math.PI * (k + 0.5) / 13; cb.add(G.box, k % 2 ? '#d8d0c0' : '#b9b0a0', Math.cos(a) * 1.98, 4.6 + Math.sin(a) * 1.98, 5.62, 0, 0, a - Math.PI / 2, 0.5, 0.66, k === 6 ? 0.56 : 0.4); }
    for (const sx of [-1, 1]) for (let k = 0; k < 9; k++) cb.add(G.box, k % 2 ? '#d8d0c0' : '#b9b0a0', sx * (1.98 + (k % 2) * 0.06), 0.27 + k * 0.52, 5.62, 0, 0, 0, 0.6 + (k % 2) * 0.12, 0.49, 0.4);
    for (let k = 0; k < 4; k++) cb.add(G.box, k % 2 ? '#a99f8f' : '#b5ab9a', 0, 0.02 + (3 - k) * 0.08, 6.3 + k * 0.7, 0, 0, 0, 6.6 - k * 0.3, 0.3 + (3 - k) * 0.16, 0.72);
    // 창: 뾰족 아치 돌틀
    const cgl = [];
    const cwin = (M, w2, h2) => { const A = (g2, c, m) => cb.addM(g2, c, M.clone().multiply(m)); cb.mat('stone');
      for (const q of [-1, 1]) A(G.box, trimC, mat4(q * (w2 / 2 + 0.1), 0, 0.06, 0, 0, 0, 0.22, h2, 0.32)); A(G.box, trimC, mat4(0, -h2 / 2 - 0.12, 0.12, 0, 0, 0, w2 + 0.7, 0.24, 0.5));
      for (let k = 0; k < 7; k++) { const a = Math.PI * (k + 0.5) / 7; A(G.box, k === 3 ? '#e6dfd0' : trimC, mat4(Math.cos(a) * (w2 / 2 + 0.1), h2 / 2 + Math.sin(a) * (w2 / 2 + 0.1), 0.06, 0, 0, a - Math.PI / 2, 0.34, 0.24, k === 3 ? 0.42 : 0.32)); }
      cb.mat('metal'); A(G.box, '#3a3632', mat4(0, 0.2, 0.05, 0, 0, 0, 0.06, h2 + 0.5, 0.05)); for (const q of [-0.3, 0.1, 0.5]) A(G.box, '#3a3632', mat4(0, h2 * q, 0.05, 0, 0, 0, w2, 0.05, 0.05));
      cgl.push([G.box, M.clone().multiply(mat4(0, 0, 0.02, 0, 0, 0, w2, h2, 0.04))], [G.cyl12, M.clone().multiply(mat4(0, h2 / 2, 0.02, Math.PI / 2, 0, 0, w2 / 2, 0.04, w2 / 2))]); };
    for (const wx of [-3.95, 3.95]) cwin(mat4(wx, 6.5, 5.02, 0, 0, 0, 1, 1, 1), 1.05, 2.0);
    for (const wx of [-6.7, -3.95, 3.95, 6.7]) { cwin(mat4(wx, 2.6, 5.02, 0, 0, 0, 1, 1, 1), 0.85, 1.3); cwin(mat4(wx, 6.5, -5.02, 0, Math.PI, 0, 1, 1, 1), 1.05, 2.0); }
    for (const sd of [-1, 1]) for (const wz of [-2.5, 0, 2.5]) cwin(mat4(sd * 9.02, 6.5, wz, 0, sd * Math.PI / 2, 0, 1, 1, 1), 1.05, 2.0);
    for (const px of [-5.4, 5.4]) cwin(mat4(px, 11.75, 3.92, 0, 0, 0, 1, 1, 1), 0.7, 0.9);
    castle.add(cb.mesh());
    const cw = B({ ao: false, jitter: false, mat: 'none' }); for (const [gg, M] of cgl) cw.addM(gg, '#fff', M);
    castle.add(new THREE.Mesh(cw.geo(), winMat));
    // 성문 횃불 (밤에 켜짐)
    for (const sd of [-1, 1]) {
      castle.add(B().add(G.box, '#3a3a40', sd * 3.4, 3.3, 5.45, 0, 0, 0, 0.12, 0.5, 0.45).add(G.cone8, '#3a3a40', sd * 3.4, 3.75, 5.72, Math.PI, 0, 0, 0.2, 0.3, 0.2).mesh());
      const fl = new THREE.Mesh(G.sph, lampMat); fl.scale.set(0.16, 0.24, 0.16); fl.position.set(sd * 3.4, 3.95, 5.72); castle.add(fl);
      const gl = new THREE.Sprite(glowMat); gl.scale.set(2.4, 2.4, 1); gl.position.set(sd * 3.4, 4.0, 5.9); castle.add(gl);
      lamps.push({ x: sd * 3.4, z: cz + 5.8, glow: gl });
    }
    const crown = new THREE.Mesh(crownGeo(2.1), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.25 }));
    crown.position.set(0, 18.4, 0); crown.castShadow = true;
    castle.add(crown);
    anims.push((dt, t) => { crown.rotation.y = t * 0.3; crown.position.y = 18.6 + Math.sin(t * 1.3) * 0.25; });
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
      const f = new THREE.Mesh(fg, flagMat); f.position.set(tx, 21.4, tz); f.rotation.y = tx > 0 ? Math.PI : 0;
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
      ban.position.set(bx * 1.063, 6.7, 5.3);
      castle.add(ban);
      const rod = B().add(G.cyl6, '#c89b2b', bx * 1.063, 8.45, 5.36, 0, 0, Math.PI / 2, 0.06, 2.6, 0.06).mesh();
      castle.add(rod);
    }
    const ct = textPlane('케황궁', 4.2, { bg: 'rgba(40,30,80,.92)', fg: '#ffe066', size: 90, glow: 0.45, border: '#ffd43b' });
    ct.position.set(0, 8.75, 5.72); castle.add(ct);
    const cm = textPlane('케황 만세 · 짐이 케황이니라', 5.4, { bg: 'rgba(90,20,30,.9)', fg: '#ffe8a3', size: 54, glow: 0.3 });
    cm.position.set(0, 9.75, 5.72); cm.scale.setScalar(0.75); castle.add(cm);
    place(castle, 0, cz, 0, castleY);
    box(0, cz, 19, 11); circle(-10.5, cz + 5, 2.4); circle(10.5, cz + 5, 2.4); circle(-10.5, cz - 5, 2.4); circle(10.5, cz - 5, 2.4);
    reserve(0, cz, 16);
    // 집들
    if (typeof Village3D === 'undefined') {
    house(-25, -12, Math.PI / 2, { w: 10, d: 7.5, wall: '#fbe3ec', roof: '#d6537a', key: 'kesuk', text: '케숙이네 가게', chimney: true });
    house(25, -12, -Math.PI / 2, { w: 10, d: 7.5, wall: '#e8eefb', roof: '#4d7cc0', key: 'pool:inn', text: '여관 「잤어...」', chimney: true });
    house(-27, 15, Math.PI / 2, { w: 12, d: 8.5, h: 5, wall: '#f1eafb', roof: '#8b5cc0', key: 'vankane', text: '뭉탱이 반 케인 미술관', signSize: [3, 2.2] });
    }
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
    const b = B(); b.mat('concrete').add(G.box, '#8d9196', 0, -0.4, 0, 0, 0, 0, 22, 1.2, 13).add(G.box, '#c3c9ce', 0, 3.4, 0, 0, 0, 0, 20, 6.8, 11).add(G.box, '#6b7279', 0, 0.6, 0, 0, 0, 0, 20.24, 0.9, 11.24);
    // 외벽 판 이음매 · 세로 기둥 · 처마 · 옥상 난간
    for (const q of [-1, 1]) {
      for (let k = 0; k <= 8; k++) b.mat('metal').add(G.box, k % 2 ? '#aab1b7' : '#5a636c', -10 + k * 2.5, 3.6, q * 5.56, 0, 0, 0, k % 2 ? 0.07 : 0.34, 6.4, k % 2 ? 0.06 : 0.22);
      for (let k = 0; k <= 4; k++) b.add(G.box, k % 2 ? '#aab1b7' : '#5a636c', q * 10.06, 3.6, -5.5 + k * 2.75, 0, 0, 0, k % 2 ? 0.06 : 0.22, 6.4, k % 2 ? 0.07 : 0.34);
      b.mat('concrete').add(G.box, '#7d848b', 0, 7.35, q * 5.62, 0, 0, 0, 21, 0.9, 0.4).add(G.box, '#7d848b', q * 10.3, 7.35, 0, 0, 0, 0, 0.4, 0.9, 11).mat('metal').add(G.box, '#4b545d', 0, 7.84, q * 5.62, 0, 0, 0, 21.2, 0.12, 0.6).add(G.box, '#4b545d', q * 10.3, 7.84, 0, 0, 0, 0, 0.6, 0.12, 11.2);
    }
    b.mat('concrete').add(G.box, '#666d74', 0, 6.95, 0, 0, 0, 0, 20.2, 0.3, 11);
    // 문: 두 쪽 철문과 문틀
    b.mat('metal').add(G.box, '#2b3138', 0, 1.7, 5.6, 0, 0, 0, 3.7, 3.7, 0.24).add(G.box, '#79838c', -0.76, 1.55, 5.72, 0, 0, 0, 1.44, 3.0, 0.1).add(G.box, '#79838c', 0.76, 1.55, 5.72, 0, 0, 0, 1.44, 3.0, 0.1); for (const q of [-1, 1]) b.add(G.box, '#1d242a', q * 0.76, 2.2, 5.78, 0, 0, 0, 0.8, 0.6, 0.04).add(G.box, '#e0b020', q * 0.76, 0.6, 5.78, 0, 0, 0, 1.3, 0.3, 0.03).add(G.box, '#d9dde0', q * 0.16, 1.4, 5.82, 0, 0, 0, 0.06, 0.7, 0.06);
    // 창틀
    for (const wx of [-7, -4, 4, 7]) { b.add(G.box, '#48515a', wx, 4.4, 5.6, 0, 0, 0, 2.1, 0.14, 0.24).add(G.box, '#48515a', wx, 2.8, 5.62, 0, 0, 0, 2.2, 0.16, 0.34); for (const q of [-1, 0, 1]) b.add(G.box, '#48515a', wx + q * 0.96, 3.6, 5.6, 0, 0, 0, q ? 0.14 : 0.07, 1.6, 0.2); }
    b.add(G.box, '#7f8b96', -7, 8.4, -2, 0, 0, 0, 1.2, 2.6, 1.2).add(G.cyl8, '#9aa6b1', 6, 9.5, -2, 0, 0, 0, 0.08, 4.8, 0.08).add(G.sph, '#ff6b6b', 6, 12, -2, 0, 0, 0, 0.18, 0.18, 0.18);
    // 옆면 큰 환풍구 · 저장 탱크
    for (const q of [-1, 1]) { for (let k = 0; k < 9; k++) b.add(G.box, '#3b444c', q * 10.16, 2.2 + k * 0.26, -2.2, 0, 0, q * 0.5, 0.05, 0.2, 2.6); }
    for (let k = 0; k < 10; k++) b.mat('none').add(G.box, k % 2 ? '#1b1c22' : '#e8b92a', -9.6 + k * 0.62, 0.62, 5.66, 0, 0, 0.6, 0.3, 0.72, 0.03).add(G.box, k % 2 ? '#1b1c22' : '#e8b92a', 4.0 + k * 0.62, 0.62, 5.66, 0, 0, 0.6, 0.3, 0.72, 0.03);
    b.mat('metal');
    for (const q of [-1, 1]) b.add(G.cyl12, '#9aa6b1', q * 5.9, 5.75, 5.9, 0, 0, PI2 / 4, 0.18, 7.4, 0.18).add(G.cyl12, '#2f7f45', q * 5.9, 5.3, 5.86, 0, 0, PI2 / 4, 0.1, 7.4, 0.1);
    for (const px of [-9.5, 9.5]) b.add(G.cyl12, '#9aa6b1', px, 3.0, 5.9, 0, 0, 0, 0.18, 5.6, 0.18).add(G.cyl12, '#7f8b96', px, 0.4, 5.9, 0, 0, 0, 0.26, 0.3, 0.26);
    for (const px of [-8.4, -4.8, 4.6, 8.2]) b.add(G.cyl12, '#7f8b96', px, 5.75, 5.9, 0, 0, PI2 / 4, 0.24, 0.3, 0.24);
    for (const [vx, vz] of [[-4, -3], [-1.5, -3.5], [7.5, 3]]) b.add(G.box, '#8a959f', vx, 7.6, vz, 0, 0, 0, 1.2, 0.7, 1.2).add(G.cyl12, '#5c6670', vx, 8.05, vz, 0, 0, 0, 0.45, 0.2, 0.45);
    { // 옥상 접시 안테나: 받침 · 기둥 · 두께 있는 접시 · 수신기 다리
      const px = -6.6, pz = 2.4, py = 7.2, M = mat4(px, py + 2.1, pz, 0.75, 0.5, 0, 1, 1, 1), ds = new THREE.LatheGeometry([[0.02, 0], [0.6, 0.07], [1.1, 0.24], [1.5, 0.5], [1.56, 0.5], [1.14, 0.17], [0.6, 0], [0.02, -0.07]].map(q => new THREE.Vector2(q[0], q[1])), 32);
      b.mat('metal').add(G.box, '#5c6670', px, py + 0.15, pz, 0, 0, 0, 1.3, 0.3, 1.3).add(G.cyl12, '#7f8b96', px, py + 1.05, pz, 0, 0, 0, 0.13, 1.9, 0.13).add(G.sph, '#5c6670', px, py + 2.0, pz, 0, 0, 0, 0.24, 0.24, 0.24).mat('none').addM(ds, '#e4e8ea', M).mat('metal'); for (let k = 0; k < 3; k++) { const t = k * PI2 / 3, u = new THREE.Vector3(Math.cos(t) * 1.3, 0.38, Math.sin(t) * 1.3).applyMatrix4(M), v = new THREE.Vector3(0, 1.5, 0).applyMatrix4(M); beam(b, '#8a949c', u.x, u.y, u.z, v.x, v.y, v.z, 0.045, 0.045); } b.addM(G.cyl12, '#c0392b', M.clone().multiply(mat4(0, 1.45, 0, 0, 0, 0, 0.13, 0.3, 0.13)));
    }
    g.add(b.mesh());
    const doorLight = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color: '#40c057', ...DECAL })); doorLight.scale.set(1.2, 0.12, 0.1); doorLight.position.set(0, 3.42, 5.78); g.add(doorLight);
    anims.push((dt, tm) => { doorLight.material.color.setHSL(0.36, 0.8, 0.35 + 0.25 * (Math.sin(tm * 3) > 0 ? 1 : 0), THREE.SRGBColorSpace); });
    const dome = new THREE.Mesh(G.hemi, new THREE.MeshStandardMaterial({ color: '#a9d8f5', roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.6 }));
    dome.scale.set(4.2, 3.2, 4.2); dome.position.set(1, 7.25, 0); g.add(dome);
    const wb = B();
    for (const wx of [-7, -4, 4, 7]) wb.add(G.box, '#fff', wx, 3.6, 5.52, 0, 0, 0, 1.86, 1.5, 0.06);
    g.add(new THREE.Mesh(wb.geo(), winMat));
    const om = frame('omega', 3.6, 2.6, { frame: '#2b3138', glow: 0.45 }); om.position.set(0, 4.98, 5.72); g.add(om);
    const tt = textPlane('오메가 연구소', 4.6, { bg: 'rgba(16,40,24,.95)', fg: '#8ce99a', size: 72, glow: 0.6, border: '#40c057' });
    tt.position.set(0, 8.55, 5.7); g.add(tt);
    place(g, lx, lz, 0, heightAt(lx, lz));
    box(lx, lz, 20.5, 11.5); reserve(lx, lz, 13);
    // 수조
    const tankKeys = ZZAL.poolUse('monster');
    [[-7, 8], [-3.5, 10], [3.5, 10], [7, 8]].forEach(([dx, dz], k) => {
      const x = lx + dx, z = L.z + dz;
      const t = new THREE.Group();
      { const tb = B().mat('metal').add(G.cyl20, '#5c6670', 0, 0.2, 0, 0, 0, 0, 1.3, 0.4, 1.3).add(G.cyl20, '#7b858e', 0, 0.5, 0, 0, 0, 0, 1.12, 0.26, 1.12).add(G.cyl20, '#7b858e', 0, 3.5, 0, 0, 0, 0, 1.12, 0.26, 1.12).add(G.cyl20, '#4a535b', 0, 3.75, 0, 0, 0, 0, 0.95, 0.3, 0.95).add(G.cyl12, '#4a535b', 0, 4.05, 0, 0, 0, 0, 0.35, 0.5, 0.35); for (let q = 0; q < 8; q++) { const a = q * PI2 / 8 + 0.2; tb.add(G.sph, '#aeb6bd', Math.sin(a) * 1.18, 0.42, Math.cos(a) * 1.18, 0, 0, 0, 0.06, 0.06, 0.06); } for (const a of [0.8, 2.4, 4.0, 5.5]) tb.add(G.cyl8, '#8a949c', Math.sin(a) * 1.06, 2.0, Math.cos(a) * 1.06, 0, 0, 0, 0.045, 2.9, 0.045); tb.add(G.box, '#2b3138', 0, 0.75, 1.24, -0.5, 0, 0, 0.7, 0.4, 0.12).add(G.box, '#40c057', 0, 0.79, 1.31, -0.5, 0, 0, 0.5, 0.2, 0.06); const pp = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 4.2, 0), V3(0.2, 4.9, -0.4), V3(0.9, 4.7, -1.2), V3(1.25, 2.4, -1.5), V3(1.3, 0.1, -1.6)]), 18, 0.09, 8); tb.addM(pp, '#3a424a', mat4(0, 0, 0, 0, 0, 0, 1, 1, 1)); t.add(tb.mesh()); }
      const liquid = new THREE.Mesh(G.cyl20, new THREE.MeshStandardMaterial({ color: '#57f59a', transparent: true, opacity: 0.32, roughness: 0.1, emissive: '#1fbf5f', emissiveIntensity: 0.5, depthWrite: false }));
      liquid.scale.set(1.0, 2.8, 1.0); liquid.position.y = 2.0; t.add(liquid);
      const key = tankKeys.length ? tankKeys[(k * 5 + 3) % tankKeys.length] : 'experiment';
      tanks.push({ x, z, k, key });
      place(t, x, z);
      circle(x, z, 1.15); footprints.push({ x, z, w: 2.4, d: 2.4 });
    });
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
    // 창 한 칸씩: 유리 안쪽 (커튼 · 블라인드 · 사무실 불빛)
    wg.fillStyle = '#26323b'; wg.fillRect(0, 0, 256, 256);
    eg.fillStyle = '#000'; eg.fillRect(0, 0, 256, 256);
    const R = rng(55);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = i * 64, y = j * 64, gr = wg.createLinearGradient(x, y, x + 40, y + 64), q = R();
      gr.addColorStop(0, '#4c6474'); gr.addColorStop(0.5, '#2c3b46'); gr.addColorStop(1, '#1b252d'); wg.fillStyle = gr; wg.fillRect(x, y, 64, 64);
      if (q < 0.3) { wg.fillStyle = 'rgba(214,205,188,.75)'; wg.fillRect(x + 6, y + 8, 15, 50); wg.fillRect(x + 43, y + 8, 15, 50); }
      else if (q < 0.55) { wg.fillStyle = 'rgba(200,202,204,.7)'; for (let k = 0; k < 8 + R() * 8; k++) wg.fillRect(x + 5, y + 8 + k * 3, 54, 1.8); }
      if (R() < 0.55) { eg.fillStyle = R() < 0.55 ? '#ffce7a' : '#fff0c8'; eg.fillRect(x + 4, y + 6, 56, 54); eg.fillStyle = 'rgba(0,0,0,.45)'; eg.fillRect(x + 4, y + 40 + R() * 10, 20 + R() * 20, 20); }
      wg.fillStyle = '#c9ced2'; wg.fillRect(x + 30, y, 4, 64); wg.fillRect(x, y + 44, 64, 3); wg.fillRect(x, y, 3, 64); wg.fillRect(x + 61, y, 3, 64); wg.fillRect(x, y, 64, 3); wg.fillRect(x, y + 61, 64, 3);
    }
    const wt = texOf(wc), et = texOf(ec);
    wt.wrapS = wt.wrapT = et.wrapS = et.wrapT = THREE.RepeatWrapping;
    towerMat = seeThrough(new THREE.MeshStandardMaterial({ map: wt, vertexColors: true, roughness: 0.12, metalness: 0.25, envMapIntensity: 1.3, emissive: '#ffffff', emissiveMap: et, emissiveIntensity: 0 }));
    const tb = B({ ao: false, jitter: false, mat: 'none' }), fr = B({ jitter: false, zfix: false });
    const boards = [], signs = ['은평 PC방', '코인노래방', '은평 부동산', '24시 편의점', '은평 당구장', '분식천국', '은평 세탁소', '문구 · 완구'];
    let sgn = 0;
    // 빌딩: 유리 상자를 안쪽에 두고, 기둥과 층 띠를 바깥에 세워 창이 실제로 들어가 보이게
    const tower = (cx, cz, w, dd, h, y0, st, tint) => {
      const nf = Math.max(1, Math.round((h - 3.8) / 3.1)), gh = 3.8, fh = (h - gh) / nf, IN = 0.38, wx = Math.max(2, Math.round(w / 3.0)), wz = Math.max(2, Math.round(dd / 3.0)), yb = y0 + 1;
      const geo = new THREE.BoxGeometry(w - IN * 2, h - gh, dd - IN * 2), uv = geo.attributes.uv, nr = geo.attributes.normal;
      for (let v = 0; v < uv.count; v++) { if (Math.abs(nr.getY(v)) > 0.5) uv.setXY(v, 0.01, 0.01); else uv.setXY(v, (uv.getX(v) * (Math.abs(nr.getX(v)) > 0.5 ? wz : wx) + (cx | 0)) / 4, (uv.getY(v) * nf + (cz | 0)) / 4); }
      tb.addM(geo, '#ffffff', mat4(cx, yb + gh + (h - gh) / 2, cz, 0, 0, 0, 1, 1, 1), [1, 1]);
      const wall = st === 1 ? 'brick' : st === 2 ? 'plaster' : 'concrete', pw = st === 1 ? 1.5 : st === 2 ? 1.1 : 0.55, sh = st === 1 ? 1.5 : st === 2 ? 1.2 : 0.95, dark = tint.clone().multiplyScalar(0.72);
      fr.mat('none').add(G.box, '#22292e', cx, yb + gh / 2, cz, 0, 0, 0, w - 0.9, gh, dd - 0.9);
      const side = (n, len, dep, f) => { // f(로컬 가로, y, 앞으로 나온 정도, 폭, 높이, 두께, 색)
        const p = len / n; fr.mat(wall);
        for (let k = 0; k <= n; k++) { const e = k === 0 || k === n, ww = e ? pw / 2 + IN : pw; f(-len / 2 + k * p + (k === 0 ? ww / 2 : k === n ? -ww / 2 : 0), gh + (h - gh) / 2, -0.2, ww, h - gh, 0.4, tint); f(-len / 2 + k * p + (k === 0 ? 0.3 : k === n ? -0.3 : 0), gh / 2, -0.24, 0.6, gh, 0.48, dark); }
        for (let j = 0; j <= nf; j++) f(0, gh + j * fh + (j === nf ? -sh / 4 : j ? 0 : sh / 4), -0.22 + (st === 0 ? 0.06 : 0), len - 0.05, j === 0 || j === nf ? sh / 2 : sh, 0.38, st === 1 ? tint : tint.clone().multiplyScalar(0.94));
        if (st === 1) { fr.mat('concrete'); for (let j = 0; j < nf; j++) for (let k = 0; k < n; k++) f(-len / 2 + (k + 0.5) * p, gh + j * fh + sh / 2 + 0.03, 0.04, p - pw + 0.2, 0.12, 0.3, '#c9c3b8'); }
        // 1층 가게: 진열창 창살 · 간판 띠 · 차양
        fr.mat('metal'); f(0, 0.25, -0.35, len, 0.5, 0.3, '#5d6166'); for (let k = 0; k < n; k++) { f(-len / 2 + (k + 0.5) * p, gh / 2, -0.4, 0.07, gh, 0.1, '#8d9298'); }
      };
      for (const q of [-1, 1]) {
        side(wx, w - 0.12, dd, (lx, y, o, sx, sy, sz, c) => fr.add(G.box, c, cx + lx, yb + y, cz + q * (dd / 2 + o), 0, 0, 0, sx, sy, sz));
        side(wz, dd - 0.12, w, (lx, y, o, sx, sy, sz, c) => fr.add(G.box, c, cx + q * (w / 2 + o), yb + y, cz + lx, 0, 0, 0, sz, sy, sx));
        if (st === 2) for (let j = 1; j < nf; j++) { // 아파트 베란다
          fr.mat('concrete').add(G.box, '#d5d3cd', cx, yb + gh + j * fh - 0.06, cz + q * (dd / 2 + 0.4), 0, 0, 0, w - 1.4, 0.16, 0.95); fr.mat('metal').add(G.box, '#6e7a86', cx, yb + gh + j * fh + 0.98, cz + q * (dd / 2 + 0.84), 0, 0, 0, w - 1.4, 0.06, 0.06);
          for (let k = 0; k <= wx * 3; k++) fr.add(G.box, '#6e7a86', cx - (w - 1.4) / 2 + (w - 1.4) * k / (wx * 3), yb + gh + j * fh + 0.5, cz + q * (dd / 2 + 0.84), 0, 0, 0, 0.04, 0.96, 0.04);
        }
      }
      // 옥상: 난간벽 · 초록 방수 바닥 · 물탱크 · 실외기 · 계단실
      const ty = yb + h; fr.mat('concrete').add(G.box, '#3f7d5c', cx, ty + 0.03, cz, 0, 0, 0, w - 0.2, 0.1, dd - 0.2);
      for (const q of [-1, 1]) fr.mat(wall).add(G.box, tint, cx, ty + 0.5, cz + q * (dd / 2 - 0.12), 0, 0, 0, w, 1.0, 0.26).add(G.box, tint, cx + q * (w / 2 - 0.12), ty + 0.5, cz, 0, 0, 0, 0.26, 1.0, dd - 0.5).mat('concrete').add(G.box, '#c4c2bd', cx, ty + 1.04, cz + q * (dd / 2 - 0.12), 0, 0, 0, w + 0.14, 0.1, 0.42).add(G.box, '#c4c2bd', cx + q * (w / 2 - 0.12), ty + 1.04, cz, 0, 0, 0, 0.42, 0.1, dd - 0.6);
      fr.mat('concrete').add(G.box, '#bdbab3', cx - w * 0.22, ty + 1.3, cz - dd * 0.2, 0, 0, 0, 3.0, 2.6, 2.8).add(G.box, '#a9a6a0', cx - w * 0.22, ty + 2.7, cz - dd * 0.2, 0, 0, 0, 3.3, 0.2, 3.1).mat('metal').add(G.box, '#5d6a72', cx - w * 0.22, ty + 1.05, cz - dd * 0.2 + 1.42, 0, 0, 0, 0.9, 2.0, 0.08);
      fr.add(new THREE.CylinderGeometry(1, 1, 1, 18), hash(cx | 0, cz | 0, 3) < 0.5 ? '#e2b93a' : '#4a86b8', cx + w * 0.25, ty + 1.3, cz - dd * 0.22, 0, 0, 0, 1.0, 1.7, 1.0).add(new THREE.CylinderGeometry(0.3, 1.02, 0.4, 18), '#d8dce0', cx + w * 0.25, ty + 2.3, cz - dd * 0.22);
      for (let k = 0; k < 3; k++) fr.add(G.box, '#d5d8da', cx - w * 0.3 + k * 1.5, ty + 0.5, cz + dd * 0.3, 0, 0, 0, 1.0, 0.85, 0.5).add(G.cyl12, '#4a4f55', cx - w * 0.3 + k * 1.5 - 0.15, ty + 0.5, cz + dd * 0.3 + 0.26, Math.PI / 2, 0, 0, 0.3, 0.05, 0.3);
      fr.add(G.cyl6, '#6f757b', cx + w * 0.05, ty + 2.4, cz - dd * 0.3, 0, 0, 0, 0.05, 4.6, 0.05); for (const q of [3.4, 4.0, 4.5]) fr.add(G.box, '#6f757b', cx + w * 0.05, ty + q, cz - dd * 0.3, 0, 0, 0, 1.3, 0.05, 0.05);
      if (typeof City3D !== 'undefined') return; // 간판은 city3d.js 가 붙임
      // 가게 간판: 광장 쪽 면
      const fa = Math.atan2(Rg.x - cx, Rg.z - cz), sx = Math.abs(Math.sin(fa)) > 0.72 ? Math.sign(Math.sin(fa)) : 0, sz = sx ? 0 : Math.sign(Math.cos(fa)), L = sx ? dd : w, g = new THREE.Group();
      const sc = ['#1f5fa8', '#c0392b', '#1e7f4f', '#d08a1c', '#6b3fa0', '#2b2f36'];
      for (let k = 0; k < 2; k++) { const c = sc[(sgn * 5 + k * 3) % 6], ww = L / 2 - 0.9, lx = (k - 0.5) * (L / 2 + 0.05);
        const sb = B({ ao: false }).mat('metal').add(G.box, c, lx, 3.35, 0.3, 0, 0, 0, ww, 0.85, 0.3).add(G.box, '#dfe3e6', lx, 3.8, 0.3, 0, 0, 0, ww + 0.1, 0.07, 0.36).mat('fabric'); for (let q = 0; q < 8; q++) sb.add(G.box, q % 2 ? '#f1ede4' : c, lx - ww / 2 + (q + 0.5) * ww / 8, 2.72, 0.65, 0.42, 0, 0, ww / 8, 0.05, 1.15);
        g.add(sb.mesh()); const tp = textPlane(signs[sgn++ % signs.length], Math.min(ww * 0.9, 3.4), { fg: '#fff', size: 64, glow: 0.45, pad: 8 }); tp.position.set(lx, 3.36, 0.47); g.add(tp); }
      g.position.set(cx + sx * w / 2, yb, cz + sz * dd / 2); g.rotation.y = Math.atan2(sx, sz); g.userData.noCol = true; scene.add(g); cull(g, 130);
    };
    const C3 = typeof City3D !== 'undefined', lots = [];
    // 가게·광고판 자리는 빌딩이 먹지 않게 비워 둠 (x0, x1, z0, z1)
    const keepOut = [[Rg.x - 14 - 6.5, Rg.x - 14 + 6.5, Rg.z - 22 - 5, Rg.z - 22 + 5.5], [Rg.x + 22 - 5, Rg.x + 22 + 5.5, Rg.z - 13 - 6.5, Rg.z - 13 + 6.5], [Rg.x - 21 - 3.5, Rg.x - 21 + 3.5, Rg.z + 14 - 3.5, Rg.z + 14 + 3.5]];
    for (let bz = -3; bz <= 3; bz++) for (let bx = -3; bx <= 3; bx++) {
      let cx = Rg.x + bx * 20 + 13, cz = Rg.z + bz * 20 + 13;
      const d = Math.hypot(cx - Rg.x, cz - Rg.z);
      if (d < 19 || d > Rg.r - 4) continue;
      if (heightAt(cx, cz) < 1) continue;
      let w = 11.8, dd = 11.8;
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
      // 한 블록에 두 채씩 나란히 (한 곳만 통째로 뭉탱이 타워)
      const full = bx === 1 && bz === -2, parts = [], cutX = w >= dd - 0.5 ? hash(bx, bz, 8) < 0.5 || dd < 10 : false, L0 = cutX ? w : dd;
      if (full || L0 < 10) parts.push([cx, cz, w, dd, -1]); else { const k = 0.44 + hash(bx, bz, 9) * 0.12, a = L0 * k - 0.15, c = L0 * (1 - k) - 0.15; if (cutX) parts.push([cx - w / 2 + a / 2, cz, a, dd, 2], [cx + w / 2 - c / 2, cz, c, dd, 3]); else parts.push([cx, cz - dd / 2 + a / 2, w, a, 0], [cx, cz + dd / 2 - c / 2, w, c, 1]); }
      // 한 블록은 같은 높이로 터를 고름 (비탈이면 가운데 높이에 맞춰 깎고 메움)
      let by0 = 0; for (const p of [-1, 0, 1]) for (const q of [-1, 0, 1]) by0 += heightAt(cx + p * w / 2, cz + q * dd / 2) / 9; pad(cx, cz, w / 2 + 0.9, dd / 2 + 0.9, 0, by0, 3.2);
      parts.forEach(([x, z, ww, d2, shut], k) => {
        const y0 = by0 - 1;
        const s = bx * 7 + k * 3, fl = full ? 9 : 1 + Math.floor(hash(s, bz, 5) * 3.2), h = 3.8 + fl * 3.05, st = full ? 0 : Math.floor(hash(s, bz, 21) * 3), pal = [['#b9bcbf', '#a7b0b8', '#c9b9a0', '#9db0a8'], ['#a8604a', '#8f5442', '#b87a58', '#96503c'], ['#e4d9c0', '#d9c0a8', '#c5d5d8', '#e3c9b8']][st];
        tower(x, z, ww, d2, h, y0, st, hex(full ? '#c9c2b4' : pal[Math.floor(hash(s, bz, 22) * 4)]));
        box(x, z, ww, d2); footprints.push({ x, z, w: ww, d: d2, tower: true }); boards.push({ cx: x, cz: z, w: ww, dd: d2, h, y0, bx, bz, full }); lots.push({ cx: x, cz: z, w: ww, dd: d2, h, y0, nf: Math.max(1, Math.round((h - 3.8) / 3.1)), fh: 3.05, st, shut, full });
        const n = Math.max(1, Math.round(Math.max(ww, d2) / Math.min(ww, d2))); for (let q = 0; q < n; q++) { const e = ((q + 0.5) / n - 0.5); reserve(x + (ww > d2 ? ww * e : 0), z + (ww > d2 ? 0 : d2 * e), Math.min(ww, d2) * 0.72 + 0.3); }
      });
    }
    const tm = new THREE.Mesh(tb.geo(true), towerMat);
    tm.castShadow = false; tm.receiveShadow = true;
    scene.add(tm);
    scene.add(fr.mesh());
    // 옥상 전광판 (짤)
    const pools = [1, 7, 15, 17, 18, 19, 20, 21, 23, 31, 32, 33, 35, 36];
    boards.forEach((b, k) => {
      if (k % 3 || b.full) return;
      const key = poolKey(pools[(k / 3) % pools.length]);
      const facing = Math.atan2(Rg.x - b.cx, Rg.z - b.cz);
      const sx = Math.round(Math.sin(facing)), sz = Math.round(Math.cos(facing));
      const g = new THREE.Group();
      const bw = Math.min(b.w, b.dd, 5.6), bh = bw * 0.68;
      g.add(B().add(G.box, '#23262d', 0, 0, -0.15, 0, 0, 0, bw + 0.5, bh + 0.5, 0.25).add(G.box, '#3b404a', -bw / 3, -bh / 2 - 1, -0.3, 0, 0, 0, 0.25, 2, 0.25)
        .add(G.box, '#3b404a', bw / 3, -bh / 2 - 1, -0.3, 0, 0, 0, 0.25, 2, 0.25).mesh());
      const zp = zzalPlane(key, bw, bh, { glow: 0.55 }); g.add(zp);
      const ox = sx * (b.w / 2 - 1.2), oz = sz * (b.dd / 2 - 1.2);
      g.position.set(b.cx + ox * 0.6, b.y0 + b.h + 2.4 + bh / 2 + 1.0, b.cz + oz * 0.6);
      g.rotation.y = Math.atan2(sx, sz);
      scene.add(g);
    });
    // 큰 가게들
    const shop = (x, z, ry, key, text, color, w = 11, h = 6, mural = 'smile') => {
      const g = new THREE.Group();
      const c0 = hex(color), sb = B();
      sb.mat('concrete').add(G.box, '#8d8f92', 0, 0.1, 0, 0, 0, 0, w + 0.3, 0.6, 8.3).mat('brick').add(G.box, c0.clone().lerp(hex('#a8604a'), 0.55), 0, h / 2, -0.35, 0, 0, 0, w, h, 7.3);
      for (const q of [-1, 0, 1]) sb.mat('brick').add(G.box, '#96543f', q * (w / 2 - 0.3), h / 2, 3.6, 0, 0, 0, 0.6, h, 0.8); // 앞 기둥
      sb.mat('concrete').add(G.box, '#cfcbc2', 0, h + 0.2, -0.3, 0, 0, 0, w + 0.4, 0.4, 7.9).add(G.box, '#b9b5ac', 0, h - 0.4, 3.5, 0, 0, 0, w, 0.7, 0.9);
      sb.mat('metal'); for (const q of [-1, 1]) { sb.add(G.box, '#2a2d33', q * (w / 4 - 0.02), 0.45, 3.42, 0, 0, 0, w / 2 - 0.7, 0.5, 0.18); for (let k = 0; k <= 3; k++) sb.add(G.box, '#c3c8cc', q * (w / 4) + (k / 3 - 0.5) * (w / 2 - 0.8), 1.65, 3.42, 0, 0, 0, 0.08, 2.4, 0.12); sb.add(G.box, '#c3c8cc', q * (w / 4), 2.8, 3.42, 0, 0, 0, w / 2 - 0.7, 0.1, 0.14); }
      sb.mat('fabric'); for (let k = 0; k < 12; k++) sb.add(G.box, k % 2 ? '#f3eee2' : c0.clone().multiplyScalar(0.62), -w / 2 + 0.3 + (k + 0.5) * (w - 0.6) / 12, 2.86, 4.25, 0.34, 0, 0, (w - 0.6) / 12, 0.05, 1.5);
      g.add(sb.mesh());
      const gb = B({ ao: false, mat: 'none' }); for (const q of [-1, 1]) gb.add(G.box, '#fff', q * (w / 4), 1.65, 3.34, 0, 0, 0, w / 2 - 0.7, 2.4, 0.06); for (const q of [-1, 1]) gb.add(G.box, '#fff', q * w * 0.26, h * 0.78, 3.31, 0, 0, 0, w * 0.3, 1.1, 0.06); g.add(new THREE.Mesh(gb.geo(), winMat));
      const zp = zzalPlane(key, w * 0.62, 3.2, { glow: 0.6 }); zp.position.set(0, h + 2.3, 0.3); g.add(zp); { const q = new THREE.Mesh(zp.geometry, zp.material); q.position.set(0, h + 2.3, 0.0); q.rotation.y = Math.PI; g.add(q); }
      { // 뒷벽 · 옆벽: 짤 벽화 · 뒷문 · 환풍기 · 실외기
        const wb = B(), mu = zzalPlane(mural, 5.2, 3.6, { glow: 0.06 }); mu.position.set(-w * 0.16, 2.7, -4.02); mu.rotation.y = Math.PI; g.add(mu); wb.mat('wood').add(G.box, '#6d4a2a', -w * 0.16, 2.7, -4.0, 0, 0, 0, 5.5, 3.9, 0.06).mat('metal').add(G.box, '#5d6a72', w * 0.34, 1.35, -4.02, 0, 0, 0, 1.15, 2.3, 0.1).add(G.box, '#c3c8cc', w * 0.34 - 0.4, 1.3, -4.1, 0, 0, 0, 0.06, 0.3, 0.06).add(G.box, '#8d949b', w * 0.34, 2.8, -4.3, 0.3, 0, 0, 1.6, 0.06, 0.8);
        for (const q of [-1, 1]) { const sd = zzalPlane(q < 0 ? 'title' : key, 3.6, 2.6, { glow: 0.06 }); sd.position.set(q * (w / 2 + 0.05), 2.9, -1.6); sd.rotation.y = q * Math.PI / 2; g.add(sd); wb.mat('wood').add(G.box, '#6d4a2a', q * (w / 2 + 0.01), 2.9, -1.6, 0, 0, 0, 0.06, 2.8, 3.8).mat('metal').add(G.box, '#d9dcde', q * (w / 2 + 0.24), 4.9, 1.6, 0, 0, 0, 0.4, 0.7, 1.0).add(G.cyl12, '#565c63', q * (w / 2 + 0.45), 4.9, 1.5, 0, 0, Math.PI / 2, 0.27, 0.03, 0.27).add(G.cyl8, '#8a9197', q * (w / 2 + 0.08), h / 2, 3.0, 0, 0, 0, 0.06, h, 0.06); }
        for (let k = 0; k < 3; k++) wb.mat('metal').add(G.cyl12, '#b9bfc5', -w / 3 + k * w / 3, h + 0.75, -2.6, 0, 0, 0, 0.28, 0.8, 0.28).add(G.sph, '#c9ced2', -w / 3 + k * w / 3, h + 1.2, -2.6, 0, 0, 0, 0.42, 0.24, 0.42); g.add(wb.mesh());
      }
      g.add(B().add(G.box, '#23262d', 0, h + 2.3, 0.15, 0, 0, 0, w * 0.62 + 0.4, 3.6, 0.2).mesh());
      const tp = textPlane(text, Math.min(w * 0.9, 1.5 + text.length * 0.75), { bg: 'rgba(15,15,20,.92)', fg: '#ffe066', size: 72, glow: 0.8, border: '#ff6b6b' });
      tp.position.set(0, 3.85, 4.12); g.add(tp);
      const neon = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: '#ff4fa3' }));
      neon.position.set(0, 3.32, 4.12); g.add(neon); neonMats.push(neon.material);
      place(g, x, z, ry, heightAt(x, z) - 0.2);
      const rot = Math.abs(Math.sin(ry)) > 0.7;
      box(x, z, rot ? 8 : w, rot ? w : 8); reserve(x, z, w * 0.7);
    };
    shop(Rg.x - 14, Rg.z - 22, 0, 'pool:chicken', '코코닭 치킨 은평구점', '#ffcf8a');
    shop(Rg.x + 22, Rg.z - 13, -Math.PI / 2, 'pool:arcade', '은평 오락실', '#8f7be0', 11, 6, 'answer');
    billboard('pool:rvelo', Rg.x - 21, Rg.z + 14, Math.PI / 2 + 0.3, 6, 4.4, { text: 'RVELO', legH: 3 });
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = Rg.x + Math.cos(a) * 17, z = Rg.z + Math.sin(a) * 17;
      if (!nearRes(x, z, 0.5) && heightAt(x, z) > 1) lamp(x, z, 4.4);
    }
    spots.bankrupt = [Rg.x - 3, Rg.z - 16.5];
    if (C3) { try { City3D.build(kit(), lots); } catch (e) { console.error('city', e); } }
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
    const st = B(), sgl = [];
    st.mat('concrete').add(G.box, '#a39d92', 0, -0.4, 0, 0, 0, 0, 34, 1.4, 11); st.mat('brick').add(G.box, '#a35a44', 0, 4, 0, 0, 0, 0, 30, 8, 9);
    for (const q of [-1, 1]) {
      st.mat('stone').add(G.box, '#b9b0a2', 0, 0.75, q * 4.5, 0, 0, 0, 30.3, 1.0, 0.3).add(G.box, '#d8d2c6', 0, 7.7, q * 4.55, 0, 0, 0, 30.6, 0.6, 0.5).add(G.box, '#d8d2c6', 0, 4.85, q * 4.5, 0, 0, 0, 30.2, 0.26, 0.26);
      for (const px of [-14.7, -10.3, -5.4, 5.4, 10.3, 14.7]) st.add(G.box, '#d1cabd', px, 4.0, q * 4.52, 0, 0, 0, 0.7, 7.4, 0.34);
      for (let k = 0; k < 38; k++) st.add(G.box, '#c9c2b5', -14.8 + k * 0.8, 7.28, q * 4.66, 0, 0, 0, 0.34, 0.3, 0.42);
      for (const px of [-12.5, -7.85, 7.85, 12.5]) for (const [py, hh] of [[2.75, 2.6], [6.05, 1.5]]) {
        st.mat('stone'); for (const e of [-1, 1]) st.add(G.box, '#ddd6c9', px + e * 1.15, py, q * 4.56, 0, 0, 0, 0.3, hh, 0.26); st.add(G.box, '#ddd6c9', px, py - hh / 2 - 0.1, q * 4.6, 0, 0, 0, 2.9, 0.2, 0.42);
        for (let k = 0; k < 7; k++) st.add(G.box, k === 3 ? '#eae4d8' : '#ddd6c9', px + (k - 3) * 0.38, py + hh / 2 + 0.17 + (k === 3 ? 0.05 : 0), q * 4.58, 0, 0, (3 - k) * 0.07, 0.36, 0.42, 0.28);
        st.mat('metal').add(G.box, '#3c4a44', px, py, q * 4.56, 0, 0, 0, 0.08, hh, 0.08); for (const e of [-0.5, 0.5]) st.add(G.box, '#3c4a44', px + e * 1.02, py, q * 4.55, 0, 0, 0, 0.05, hh, 0.06); for (let k = 1; k < 4; k++) st.add(G.box, '#3c4a44', px, py - hh / 2 + k * hh / 4, q * 4.55, 0, 0, 0, 2.0, 0.05, 0.06);
        sgl.push([px, py, q * 4.53, 2.0, hh]);
      }
    }
    // 정면 출입구: 돌 문틀 · 유리문 · 캐노피 / 간판벽
    st.mat('stone').add(G.box, '#cfc8bb', 0, 3.9, 4.75, 0, 0, 0, 8.6, 7.8, 0.7).add(G.box, '#e2dccf', 0, 7.95, 4.85, 0, 0, 0, 9.4, 0.5, 1.1).add(G.box, '#ddd6c9', 0, 9.0, 4.7, 0, 0, 0, 4.4, 1.7, 0.6).addM(prism(1.0, 5.2, 1.0), '#ddd6c9', mat4(0, 9.8, 4.7, 0, Math.PI / 2, 0, 1, 1, 1));
    st.mat('metal').add(G.box, '#1f2b33', 0, 1.8, 5.12, 0, 0, 0, 6.0, 3.6, 0.08); for (let k = 0; k <= 4; k++) st.add(G.box, '#9aa3a8', -3 + k * 1.5, 1.8, 5.18, 0, 0, 0, 0.1, 3.6, 0.1); st.add(G.box, '#9aa3a8', 0, 2.75, 5.18, 0, 0, 0, 6.0, 0.1, 0.1);
    st.add(G.box, '#33506b', 0, 4.0, 6.1, 0.06, 0, 0, 8.2, 0.16, 2.3).add(G.box, '#1e3d5c', 0, 3.98, 7.2, 0, 0, 0, 8.3, 0.34, 0.1); for (const e of [-3.8, 3.8]) st.add(G.cyl8, '#5c6670', e, 1.9, 7.0, 0, 0, 0, 0.1, 4.2, 0.1);
    st.add(G.box, '#eef0ee', 0, 6.4, 5.14, 0, 0, 0, 8.2, 2.1, 0.12);
    st.mat('tile').addM(roofGeo(31.6, 5.5, 3.3, 0.22, 0.2), '#7d3a2c', mat4(0, 8.0, 0, 0, 0, 0, 1, 1, 1), null, 40); st.mat('brick').addM(prism(29.8, 8.8, 2.9), '#a35a44', mat4(0, 8.0, 0, 0, 0, 0, 1, 1, 1)); st.mat('metal').add(G.cyl8, '#6b5a4a', 0, 11.45, 0, 0, 0, Math.PI / 2, 0.16, 31.6, 0.16);
    // 시계탑
    st.mat('brick').add(G.box, '#a35a44', 0, 11.6, 0.6, 0, 0, 0, 3.4, 5.2, 3.4); st.mat('stone').add(G.box, '#d8d2c6', 0, 14.2, 0.6, 0, 0, 0, 3.9, 0.4, 3.9).add(G.box, '#d8d2c6', 0, 10.6, 0.6, 0, 0, 0, 3.7, 0.3, 3.7); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) st.add(G.box, '#d1cabd', a * 1.65, 12.4, 0.6 + c * 1.65, 0, 0, 0, 0.4, 3.6, 0.4);
    st.mat('slate').add(G.cone4, '#4f5a5c', 0, 15.7, 0.6, 0, Math.PI / 4, 0, 2.7, 2.7, 2.7); st.mat('metal').add(G.cyl20, '#2c3338', 0, 12.6, 2.36, Math.PI / 2, 0, 0, 1.3, 0.12, 1.3).mat('none').add(G.cyl20, '#f7f4ea', 0, 12.6, 2.4, Math.PI / 2, 0, 0, 1.15, 0.12, 1.15); for (let k = 0; k < 12; k++) st.add(G.box, '#222', Math.sin(k * PI2 / 12) * 0.95, 12.6 + Math.cos(k * PI2 / 12) * 0.95, 2.47, 0, 0, -k * PI2 / 12, 0.06, 0.18, 0.02);
    st.add(G.box, '#222', 0, 12.95, 2.48, 0, 0, 0, 0.08, 0.75, 0.03).add(G.box, '#222', 0.25, 12.6, 2.48, 0, 0, -1.2, 0.08, 0.55, 0.03);
    g.add(st.mesh());
    const wb = B({ ao: false, mat: 'none' }); for (const [px, py, pz, ww, hh] of sgl) wb.add(G.box, '#fff', px, py, pz, 0, 0, 0, ww, hh, 0.06); wb.add(G.box, '#fff', 0, 1.8, 5.15, 0, 0, 0, 5.9, 3.5, 0.06);
    g.add(new THREE.Mesh(wb.geo(), winMat));
    const tp = textPlane('동인천역', 9, { fg: '#1e3a8a', size: 110, pad: 30, glow: 0.4 });
    tp.position.set(0, 6.4, 5.23); tp.scale.setScalar(0.86); g.add(tp);
    // 승강장 쪽 문
    { const bk = B().mat('stone').add(G.box, '#cfc8bb', 0, 2.1, -4.72, 0, 0, 0, 4.6, 4.2, 0.4).mat('metal').add(G.box, '#1f2b33', 0, 1.7, -4.94, 0, 0, 0, 3.4, 3.3, 0.08); for (let k = 0; k <= 2; k++) bk.add(G.box, '#9aa3a8', -1.7 + k * 1.7, 1.7, -5.0, 0, 0, 0, 0.1, 3.3, 0.1); g.add(bk.mesh()); const e = textPlane('타는 곳 1', 2.6, { bg: '#1e5bc6', fg: '#fff', size: 60, glow: 0.4 }); e.position.set(0, 3.8, -4.96); e.rotation.y = Math.PI; g.add(e); }
    place(g, sx, sz, Math.PI, yS);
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
      // 비탈이라 먼저 터를 고르고, 밑단은 모래 속까지 내림
      const face = Math.atan2(D.x - x, D.z - z), fc = Math.cos(face), fs = Math.sin(face); let sum = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) sum += heightAt(x + (a * fc + b * fs) * s * 0.5, z + (b * fc - a * fs) * s * 0.5);
      const gy = Math.max(1.2, sum / 9); pad(x, z, s * 0.51 + 1.6, s * 0.51 + 1.6, face, gy, 7); const y0 = gy - 1;
      const g = new THREE.Group();
      { // 돌을 한 장씩 쌓음: 줄마다 크기가 조금씩 다르고, 모서리 몇 장은 떨어져 나감
        const pb = B({ zfix: false }).mat('stone'), n = Math.round(s * 1.15), W = s * 1.02, H = s / n, R = rng(Math.round(x * 3 + z)), C = ['#c9ab74', '#bf9f67', '#d3b880', '#b99762', '#cdb07b'];
        pb.add(G.box, '#a98a58', 0, -0.9, 0, 0, 0, 0, W + 0.5, 2.2, W + 0.5);
        for (let k = 0; k < n; k++) {
          const w = W * (1 - k / n) + 0.12, y = (k + 0.5) * H, m = Math.max(1, Math.round(w / 1.35)), bw = w / m; if (w < 1.6) { pb.add(G.box, C[k % 5], 0, y, 0, 0, 0, 0, w, H + 0.02, w); continue; }
          pb.add(G.box, '#a98a58', 0, y - 0.01, 0, 0, 0, 0, w - 0.7, H, w - 0.7);
          for (let q = 0; q < 4; q++) for (let j = 0; j < m; j++) { if ((j === 0 || j === m - 1) && k > 2 && R() < 0.1) continue; const a = q * Math.PI / 2, lx = -w / 2 + (j + 0.5) * bw, o = w / 2 - 0.4 + (R() - 0.35) * 0.09, dx = Math.cos(a), dz = Math.sin(a); if (j === m - 1) continue; pb.add(G.box, C[Math.floor(R() * 5)], dx * (lx) + dz * o, y, -dz * (lx) + dx * o, (R() - 0.5) * 0.012, a, (R() - 0.5) * 0.012, bw - 0.035, H - 0.015 - R() * 0.03, 0.82); }
          for (let q = 0; q < 4; q++) { if (k > 2 && R() < 0.12) continue; const a = q * Math.PI / 2 + Math.PI / 4, r = (w / 2 - bw * 0.5) * Math.SQRT2; pb.add(G.box, C[Math.floor(R() * 5)], Math.sin(a) * r, y, Math.cos(a) * r, 0, 0, 0, bw - 0.02, H - 0.01, bw - 0.02); }
        }
        g.add(pb.mesh());
      }
      const n = new THREE.Mesh(noseGeo('#e2ad8b', '#5a2e22', s / 9), MAT);
      n.position.set(0, s * 0.18, s * 0.33); n.rotation.x = 0.35; n.castShadow = true; g.add(n);
      g.position.set(x, y0, z); g.rotation.y = face;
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
      for (const a of [-0.32, 0.32]) for (const b of [-0.78, 0.78]) u.add(G.cyl8, '#c9cdd2', 1.0 + Math.cos(0.4) * a + Math.sin(0.4) * b, 0.12, 0.8 - Math.sin(0.4) * a + Math.cos(0.4) * b, 0, 0, 0, 0.035, 0.34, 0.035); // 의자 다리
      place(u.mesh(), x, z, R() * 6);
      circle(x, z, 0.3); reserve(x, z, 2);
    }
    billboard('pool:rvelo', Bc.x - 12, Bc.z - 12, -Math.PI / 2 - 0.4, 5.5, 4.2, { text: 'RVELO 여름 컬렉션' });
    const ball = new THREE.Mesh(G.sph16, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }));
    ball.scale.setScalar(0.35); place(ball, Bc.x + 4, Bc.z + 18, 0, heightAt(Bc.x + 4, Bc.z + 18) + 0.35);
  }
  function buildSwamp() {
    const W = BY_ID.swamp; // 기도원 건물은 village3d.js outskirts()
    // 독 거품
    const N = 40, bp = new Float32Array(N * 3), bs = [];
    const R = rng(66);
    for (let k = 0; k < N; k++) {
      let px = 0, pz = 0;
      for (let t = 0; t < 30; t++) { px = W.x + (R() - 0.5) * 80; pz = W.z + (R() - 0.5) * 80; if (heightAt(px, pz) < -0.2 && regionAt(px, pz).id === 'swamp') break; }
      bs.push([px, pz, R()]);
    }
    const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    const bub = new THREE.Points(bgeo, new THREE.PointsMaterial({ map: dotTex(), color: '#b6f06a', size: 0.45, transparent: true, opacity: 0.85, depthWrite: false }));
    bub.frustumCulled = false; scene.add(bub);
    anims.push((dt, t) => {
      for (let k = 0; k < N; k++) { const [px, pz, ph] = bs[k]; const u = (t * 0.5 + ph) % 1; bp[k * 3] = px + Math.sin(t + k) * 0.2; bp[k * 3 + 1] = u * 0.9; bp[k * 3 + 2] = pz; }
      bgeo.attributes.position.needsUpdate = true;
    });
  }
  function buildForest() {
    const F = BY_ID.forest;
    const x = F.x - 20, z = F.z - 16;
    const g = new THREE.Group();
    // 숲의 어른 나무: 뒤틀린 줄기 · 땅을 움켜쥔 뿌리 · 겹겹의 잎
    const b = B({ mat: 'bark', zfix: false, crease: 70 }), bk = grad('#43352a', '#80664c', 0, 12, 0.1), I4 = mat4(0, 0, 0, 0, 0, 0, 1, 1, 1), Rf = rng(808), cl = [];
    b.addM(tube([V3(0, -0.6, 0), V3(0, 0.8, 0), V3(0.35, 3.2, 0.2), V3(0.1, 6.2, 0.35), V3(-0.3, 9.5, 0)], [3.3, 2.1, 1.55, 1.3, 0.8], 18, 0.2, 3), bk, I4);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI2 + 0.2, L = 3.6 + Rf() * 1.6; b.addM(tube([V3(Math.cos(a) * 1.1, 1.7, Math.sin(a) * 1.1), V3(Math.cos(a) * 2.3, 0.75, Math.sin(a) * 2.3), V3(Math.cos(a + 0.2) * L, -0.35, Math.sin(a + 0.2) * L)], [0.85, 0.55, 0.12], 10, 0.14, k), bk, I4); }
    for (let k = 0; k < 9; k++) { const a = k / 9 * PI2 + Rf() * 0.4, y = 5.4 + (k % 3) * 1.6, L = 4.2 + Rf() * 1.6, up = 1.3 + Rf() * 1.8, m = V3(Math.cos(a) * L * 0.5, y + up * 0.35, Math.sin(a) * L * 0.5), e = V3(Math.cos(a) * L, y + up, Math.sin(a) * L); b.addM(tube([V3(0, y - 0.4, 0), m, e], [0.62, 0.4, 0.12], 9, 0.1, k), bk, I4); cl.push([e.x, e.y + 0.4, e.z, 2.5 + Rf() * 0.6]); }
    cl.push([0, 13.2, 0, 3.2], [1.8, 11.2, 1.4, 2.8], [-1.8, 11.4, -1.2, 2.8]);
    g.add(b.mesh());
    const bl = Leaves(); foliage(bl, cl, { seed: 77, center: [0, 9.5, 0], q: 1, lo: '#3a5522', hi: '#7f9f42', size: 1.0, n: quality.mobile ? 5 : 9.5, y0: 6.5, y1: 15.5 });
    const bm = new THREE.Mesh(bl.geo(), LMAT); bm.castShadow = bm.receiveShadow = true; bm.userData.noCol = true; g.add(bm);
    const tp = textPlane('춘잣 나무', 3, { bg: 'rgba(30,70,30,.92)', fg: '#d3f9d8', size: 60, glow: 0.35 }); tp.position.set(0, 2.6, 2.6); g.add(tp);
    place(g, x, z, Math.atan2(F.x - x, F.z - z), heightAt(x, z) - 0.3);
    circle(x, z, 2.6); reserve(x, z, 8);
  }
  function buildSigns() {
    for (const Rg of REGIONS) {
      if (Rg.id === 'town' || Rg.id === 'park' || !Rg.mid) continue;
      const dx = Rg.mid[0] - Rg.x, dz = Rg.mid[1] - Rg.z, L = Math.hypot(dx, dz);
      const ux = dx / L, uz = dz / L;
      const sr = Rg.near ? L - 6 : Rg.r * 0.92; let so = 4.4, x = 0, z = 0; do { x = Rg.x + ux * sr + uz * so; z = Rg.z + uz * sr - ux * so; so += 0.5; } while (so < 9 && roadAt(x, z) > 0.05);
      if (heightAt(x, z) < 0.6) continue;
      signpost(Rg.name, x, z, Math.atan2(ux, uz));
    }
    signpost('뭉탱이 마을', 6, 30, 0);
    // 앞머리 풀밭 들머리마다 (이발소는 마을에)
    for (const [t, ax, az] of [['뭉탱이 앞머리', 4, -70], ['앞머리 자르지 마시오', 62, -58], ['여기는 앞머리', -62, -58]]) {
      let bs = null, bd = 1e9; for (let dx = -26; dx <= 26; dx += 2) for (let dz = -18; dz <= 26; dz += 2) { const x = ax + dx, z = az + dz, d = dx * dx + dz * dz; if (d < bd && fringeAt(x, z) > 0.7 && fringeAt(x, z + 6) < 0.3 && roadAt(x, z) < 0.03 && !nearRes(x, z, 3.2) && !blocked(x, z, 2.4)) { bd = d; bs = [x, z]; } }
      if (bs) signpost(t, bs[0], bs[1], Math.atan2(-bs[0] * 0.4, -bs[1]));
    }
  }

  // ---------- 흩뿌리기 ----------
  function scatter(seed) {
    const R = rng(seed + 5);
    for (let gz = -HALF + 6; gz < HALF - 6; gz += 3) for (let gx = -HALF + 6; gx < HALF - 6; gx += 3) {
      const x = gx + R() * 3, z = gz + R() * 3, r = R(), ry = R() * 6.28, s = 0.78 + R() * 0.55, tn = 0.9 + R() * 0.2;
      // 추석 무렵이라 군데군데 단풍. 숲과 들판은 나무가 모여 있는 곳과 트인 곳을 나눔
      const au = hash(gx | 0, gz | 0, 61), gv = fbm(x * 0.022, z * 0.022, 181, 2), grove = smooth(0.5, 0.62, gv);
      const tint = au < 0.05 + grove * 0.08 ? (au < 0.03 ? [2.1, 0.62, 0.5] : au < 0.07 ? [2.1, 0.98, 0.5] : [1.75, 1.25, 0.5]) : [tn * (0.95 + au * 0.14), tn, tn * 0.95];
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
      for (const Rg of REGIONS) if (Rg.id !== 'town') ad = Math.min(ad, Rg.id === 'park' ? regD(Rg, x, z) - 9 : Math.hypot(x - Rg.x, z - Rg.z));
      if (eyeD(x, z) < 27 || reg === 'park') { if (r < 0.1 && eyeD(x, z) > 19 && eyeD(x, z) < 21) plant('bush', x, z, ry, s * 0.6, tint); continue; }
      const hk = hairAt(x, z); if (hk > 0.4) { if (r < 0.018) plant('rock', x, z, ry, s, 0.35); continue; }
      const bl = Math.min(Math.hypot(x - FACE.blush[0][0], z - FACE.blush[0][1]), Math.hypot(x - FACE.blush[1][0], z - FACE.blush[1][1]));
      if (bl < 15 && (reg === 'wild' || reg === 'swamp')) { INST.flower = INST.flower || []; for (let q = 0; q < 3; q++) { const fx = x + R() * 3 - 1.5, fz = z + R() * 3 - 1.5; INST.flower.push([fx, heightAt(fx, fz) - 0.02, fz, R() * 6, 0.9 + R() * 0.6, ['#ff8fab', '#ff6b93', '#ffb3c6'][Math.floor(R() * 3)]]); } continue; }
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
          if (r < 0.006 + grove * 0.075) plant(r < 0.004 + grove * 0.05 ? 'tree' : 'tree2', x, z, ry, s, tint);
          else if (r < 0.01 + grove * 0.09) plant('pine', x, z, ry, s, tn);
          else if (r < 0.025 + grove * 0.12) plant('bush', x, z, ry, s, tint);
          else if (r < 0.035 + grove * 0.12) plant('rock', x, z, ry, s, 1);
          else if (r < 0.038 + grove * 0.12) plant('boulder', x, z, ry, s, 1);
          else if (r < 0.075 + grove * 0.12) {
            INST.flower = INST.flower || [];
            INST.flower.push([x, h - 0.02, z, ry, 0.8 + R() * 0.5, ['#ff8fab', '#ffd43b', '#ffffff', '#b197fc'][Math.floor(R() * 4)]]);
          }
      }
    }
  }

  // ---------- 하늘 · 바다 · 빛 ----------
  const waterU = GFX.U, SHR = 50; // SHR: 그림자 반경(m)
  function buildEnv(renderer) {
    // 하늘 + 구름 (한 장짜리 셰이더)
    env.sky = new THREE.Mesh(new THREE.SphereGeometry(470, 32, 16), GFX.skyMat(false));
    env.sky.frustumCulled = false; env.sky.renderOrder = -10;
    scene.add(env.sky);
    // 별
    const sp = [], R = rng(9);
    for (let i = 0; i < 900; i++) { const a = R() * Math.PI * 2, y = 0.05 + R() * 0.95, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 440, y * 440, Math.sin(a) * r * 440); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    env.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    env.stars.frustumCulled = false; scene.add(env.stars);
    // 바다: 깊이 따라 색·투명도, 물가 거품, 하늘 반사
    const wg = new THREE.PlaneGeometry(900, 900, quality.mobile ? 120 : 220, quality.mobile ? 120 : 220);
    wg.rotateX(-Math.PI / 2);
    env.waterMat = GFX.waterMat(MAP, BY_ID.swamp);
    env.water = new THREE.Mesh(wg, env.waterMat);
    env.water.receiveShadow = true;
    env.water.frustumCulled = false;
    scene.add(env.water);
    // 빛
    env.hemi = new THREE.HemisphereLight('#e4f2ff', '#6b7a4a', 0.2);
    scene.add(env.hemi);
    env.sun = new THREE.DirectionalLight('#fff1d2', 0.95);
    env.sun.castShadow = true;
    const ss = quality.mobile ? 1024 : 3072;
    env.sun.shadow.mapSize.set(ss, ss);
    const sc = env.sun.shadow.camera;
    sc.left = -SHR; sc.right = SHR; sc.top = SHR; sc.bottom = -SHR; sc.near = 1; sc.far = 260;
    env.sun.shadow.bias = -0.0006;
    env.sun.shadow.normalBias = 0.09; // 매끈한 면에서 삼각형 모양 그림자 얼룩(그림자 경계 문제)이 안 생기게
    scene.add(env.sun); scene.add(env.sun.target);
    env.lantern = new THREE.PointLight('#ffd08a', 0, 16, 1.6);
    scene.add(env.lantern);
    scene.fog = new THREE.Fog('#c9e3fb', 70, 260);
    // 눈 · 반딧불
    const sn = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) { sn[i * 3] = (R() - 0.5) * 60; sn[i * 3 + 1] = R() * 30; sn[i * 3 + 2] = (R() - 0.5) * 60; }
    const sng = new THREE.BufferGeometry(); sng.setAttribute('position', new THREE.BufferAttribute(sn, 3));
    env.snow = new THREE.Points(sng, new THREE.PointsMaterial({ map: dotTex(), color: '#ffffff', size: 0.15, transparent: true, opacity: 0, depthWrite: false }));
    env.snow.frustumCulled = false; scene.add(env.snow);
    const ff = new Float32Array(90 * 3), ffs = [];
    for (let i = 0; i < 90; i++) ffs.push([(R() - 0.5) * 50, 0.5 + R() * 3, (R() - 0.5) * 50, R() * 7]);
    const ffg = new THREE.BufferGeometry(); ffg.setAttribute('position', new THREE.BufferAttribute(ff, 3));
    env.flies = new THREE.Points(ffg, new THREE.PointsMaterial({ map: dotTex(), color: '#d8ff7a', size: 0.22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    env.flies.frustumCulled = false; scene.add(env.flies);
    env.fliesSeed = ffs;
    void renderer;
  }
  const PAL = {
    day: { top: '#2f6fc4', hor: '#b7d3ea', bot: '#8a9aa6', fog: '#b9d0e4', hemiS: '#dcebff', hemiG: '#6b6a48', hemiI: 0.16, sunC: '#ffeccb', sunI: 3.0, deep: '#0c4a70', shal: '#35a3a8', cc: '#ffffff', cs: '#8fa3bd' },
    dusk: { top: '#34467f', hor: '#f0a070', bot: '#5c4a55', fog: '#cf9f88', hemiS: '#ffd2b0', hemiG: '#4a3f3a', hemiI: 0.14, sunC: '#ff9f5a', sunI: 2.5, deep: '#123b5c', shal: '#3f8488', cc: '#ffcfa8', cs: '#7d6c8c' },
    night: { top: '#040817', hor: '#15204a', bot: '#080c1c', fog: '#0f1630', hemiS: '#5468b8', hemiG: '#141726', hemiI: 0.22, sunC: '#a9bfff', sunI: 0.62, deep: '#06182c', shal: '#123a4c', cc: '#46568a', cs: '#111a38' },
  };
  const _A = new THREE.Color(), _Bc = new THREE.Color(), _Cc = new THREE.Color();
  function mix3(k, kd, n) {
    _A.set(PAL.day[k]).lerp(_Bc.set(PAL.dusk[k]), kd);
    return _A.lerp(_Cc.set(PAL.night[k]), n);
  }
  const day = { n: 0, kd: 0, dir: new THREE.Vector3(0, 1, 0), lightI: 1, local: { fogNear: 45, fogFar: 330, tint: new THREE.Color('#ffffff'), tintK: 0 } };
  function setDay(ph) { day.lastK = ph;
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
  const GRC = { snow: '#d8e2ee', desert: '#c9a86c', beach: '#cdb98a', swamp: '#4a4d2c', city: '#77767a', station: '#77767a', lab: '#8f9499' };
  const _fog = new THREE.Color(), _gr = new THREE.Color(), FLIP_C = { top: new THREE.Color('#6a49d8'), hor: new THREE.Color('#ff9cc6'), fog: new THREE.Color('#ffc0d6'), cc: new THREE.Color('#fff0b0'), cs: new THREE.Color('#ff93b9') };
  function applyEnv(cam, focus, dt, reg) {
    const n = day.n, kd = day.kd;
    const u = GFX.SKY_U, FX = GFX.FX;
    u.top.value.copy(mix3('top', kd, n)); u.hor.value.copy(mix3('hor', kd, n)); u.bot.value.copy(mix3('bot', kd, n));
    u.cloudC.value.copy(mix3('cc', kd, n)); u.cloudS.value.copy(mix3('cs', kd, n));
    u.sunDir.value.copy(day.dir); u.sunCol.value.copy(mix3('sunC', kd, n)); u.sunVis.value = day.moon ? 0.9 : 1 - n * 0.9; u.moon.value = day.moon;
    u.cover.value = reg === 'snow' ? 0.36 : reg === 'swamp' ? 0.4 : reg === 'desert' ? 0.62 : 0.5;
    env.sky.position.copy(cam.position);
    env.stars.position.copy(cam.position);
    env.stars.material.opacity = n * 0.95;
    const fog = _fog.copy(mix3('fog', kd, n));
    const L = day.local;
    fog.lerp(L.tint, L.tintK * (1 - n * 0.5));
    if (n > 0.01) fog.multiplyScalar(1 - n * L.tintK * 0.55);
    scene.fog.color.copy(fog);
    scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
    const fk = FX.flip; if (fk > 0.001) { const q = FLIP_C; fog.lerp(q.fog, fk * 0.55 * (1 - n * 0.6)); u.top.value.lerp(q.top, fk * 0.85); u.cloudC.value.lerp(q.cc, fk * 0.9); u.cloudS.value.lerp(q.cs, fk * 0.9); u.cover.value -= fk * 0.08; }
    u.hor.value.lerp(fog, 0.6); if (fk > 0.001) u.hor.value.lerp(FLIP_C.hor, fk * 0.8);
    env.hemi.color.copy(mix3('hemiS', kd, n)); env.hemi.groundColor.copy(mix3('hemiG', kd, n));
    env.hemi.intensity = lerp(PAL.day.hemiI, PAL.night.hemiI, n);
    env.sun.color.copy(mix3('sunC', kd, n));
    const si = (day.moon ? PAL.night.sunI : lerp(PAL.day.sunI, PAL.dusk.sunI, kd)) * day.lightI;
    env.sun.intensity = si;
    GFX.U.uSunCol.value.copy(env.sun.color).multiplyScalar(si * 0.33);
    { const w = reg === 'snow' ? 0.5 : reg === 'desert' ? 0.68 : reg === 'beach' ? 0.7 : reg === 'lab' ? 0.88 : reg === 'forest' ? 1.12 : 1; env.exR = env.exR == null ? w : lerp(env.exR, w, Math.min(1, dt * 0.8)); }
    FX.exposure = lerp(lerp(0.56, 0.62, kd) * env.exR, 1.05 * lerp(1, env.exR, 0.4), n); FX.bloom = lerp(0.45, 0.85, n); FX.ray = (1 - n) * (0.16 + 0.3 * kd); FX.sat = 1.14;
    // 그림자 카메라를 플레이어 쪽으로 (텍셀 스냅)
    const snap = SHR * 2 / env.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap, fy = heightAt(focus.x, focus.z);
    env.sun.target.position.set(fx, fy, fz);
    env.sun.position.set(fx + day.dir.x * 120, fy + day.dir.y * 120, fz + day.dir.z * 120);
    env.waterMat.userData.deep.value.copy(mix3('deep', kd, n)); env.waterMat.userData.shal.value.copy(mix3('shal', kd, n));
    // 하늘빛 환경광 (시간이 바뀌면 몇 초마다 새로 구움)
    if (env.renderer) {
      _gr.set(GRC[reg] || '#6f7d4a').multiplyScalar(0.16 + si * 0.22);
      const key = [Math.round(n * 12), Math.round(kd * 10), Math.round(day.dir.y * 8), day.moon, reg].join();
      GFX.refreshEnv(env.renderer, scene, _gr, key, dt);
    }
    // 밤 불빛
    winMat.emissiveIntensity = n * 0.95;
    lampMat.emissiveIntensity = 0.2 + n * 4.2;
    glowMat.opacity = n * 0.5;
    if (towerMat) towerMat.emissiveIntensity = n * 0.8;
    for (const m of neonMats) m.color.setHSL((performance.now() / 4000) % 1, 0.9, 0.6, THREE.SRGBColorSpace);
    env.lantern.position.set(focus.x, fy + 3, focus.z);
    env.lantern.intensity = n * 1.5;
  }

  // ---------- 미니맵 ----------
  function buildMinimap() {
    const S = HALF * 2;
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

  // 하늘에서 내려다본 실제 섬 (지도 밑그림). 화면에 그려서 캔버스로 옮겨 담음. 셰이더를 새로 만들지 않게 평소 그리기 경로를 그대로 씀
  let aerialC = null;
  function aerial(r, N) {
    if (aerialC || !r) return aerialC;
    const saved = [], sc = env.sun.shadow.camera, f = scene.fog, f0 = [f.near, f.far, f.color.clone()], FX = GFX.FX, F0 = Object.assign({}, FX), d0 = day.lastK, sb = [sc.left, sc.right, sc.top, sc.bottom, sc.near, sc.far], au = r.shadowMap.autoUpdate, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); let out = null;
    try {
      setDay(0.33); const cam = new THREE.PerspectiveCamera(2 * Math.atan(HALF / 1500) * 180 / Math.PI, 1, 1380, 1560); cam.position.set(0, 1500, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      update(0.001, 20, cam, { x: 0, z: 0 });
      for (const o of scene.children) { saved.push([o, o.visible]); o.visible = !!o.isLight || !(o === env.sky || o === env.stars || o === env.snow || o === env.flies || o.position.y > 60 || o.userData.actor); }
      if (typeof Park3D !== 'undefined' && Park3D.sky.g) Park3D.sky.g.visible = false;
      f.near = 1e5; f.far = 2e5; FX.exposure = 0.6; FX.bloom = 0; FX.ray = 0; FX.flip = 0; FX.hurt = 0; FX.noAo = true;
      env.sun.target.position.set(0, 0, 0); env.sun.position.copy(day.dir).multiplyScalar(420); env.sun.target.updateMatrixWorld(); env.sun.updateMatrixWorld(); sc.left = sc.bottom = -HALF; sc.right = sc.top = HALF; sc.near = 1; sc.far = 900; sc.updateProjectionMatrix(); r.shadowMap.autoUpdate = true; r.shadowMap.needsUpdate = true;
      out = canvas(N, N); const g = out.getContext('2d'), cv = r.domElement, W = cv.width, H = cv.height;
      for (let y = 0; y < N; y += H) for (let x = 0; x < N; x += W) { cam.setViewOffset(N, N, x, y, W, H); GFX.render(r, scene, cam, 20); g.drawImage(cv, x, y); r.shadowMap.autoUpdate = false; }
    } catch (e) { console.warn('aerial', e); out = null; }
    for (const [o, v] of saved) o.visible = v;
    f.near = f0[0]; f.far = f0[1]; f.color.copy(f0[2]); Object.assign(FX, F0); FX.noAo = false; [sc.left, sc.right, sc.top, sc.bottom, sc.near, sc.far] = sb; sc.updateProjectionMatrix(); r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = true; r.setClearColor(cc, ca); if (d0 != null) setDay(d0);
    return aerialC = out;
  }

  // ---------- 빌드 ----------
  const culls = [];
  function cull(obj, far = 160) { culls.push({ o: obj, x: obj.position.x, z: obj.position.z, far }); return obj; }
  function kit() {
    return {
      HALF, THREE, scene, B, G, MAT, hex, mat4, prism, blob, grad, heightAt, regionAt, roadAt, nearRes, blocked, reserve, circle, box, obox, pad, place, lamp, house,
      billboard, signpost, frame, textPlane, textCanvas, zzalPlane, faceTex, statueDisc, noseGeo, crownGeo, poolKey, anims, lamps, glowMat, lampMat,
      winMat, glassMat, neonMats, footprints, REGIONS, BY_ID, roads, rng, hash, smooth, clamp, lerp, spots, quality, plant, canvas, texOf, FONT,
      seeThrough, waterU, smokeTex, glowTexture, cull, day, talkSpots, settle, FACE, regD, smokes, LMAT, PD, redraws, Leaves, foliage, tube, chisel, roofGeo, beam, vnoise, fbm, eyeD, hairAt, headR, heightRaw: (x, z) => Hh[nearestIdx(x, z)],
    };
  }
  let built = false;
  function build(sc, opts = {}) {
    scene = sc; quality = Object.assign(quality, opts);
    initShared();
    winMat = new THREE.MeshStandardMaterial({ color: '#31424c', roughness: 0.07, metalness: 0.35, envMapIntensity: 1.5, emissive: '#ffc766', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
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
    tag('beach', buildBeach); tag('swamp', buildSwamp); tag('forest', buildForest); tag('signs', buildSigns);
    if (typeof Village3D !== 'undefined') { try { Village3D.build(kit()); } catch (e) { console.error('village', e); } }
    // 밈 소품 (decor3d.js)
    if (typeof Decor3D !== 'undefined') { try { Decor3D.build(kit()); } catch (e) { console.error('decor', e); } }
    if (typeof Park3D !== 'undefined') { try { Park3D.build(kit(), Decor3D.findSpot); } catch (e) { console.error('park', e); } }
    if (typeof Village3D !== 'undefined') { try { Village3D.dress(Decor3D.findSpot); } catch (e) { console.error('village', e); } }
    if (typeof City3D !== 'undefined' && City3D.ready) { try { City3D.late(kit(), Decor3D.findSpot); } catch (e) { console.error('city', e); } }
    if (typeof Climb3D !== 'undefined') { try { Climb3D.build(kit(), Decor3D.findSpot); } catch (e) { console.error('climb', e); } }
    if (typeof Wild3D !== 'undefined') { try { Wild3D.build(kit(), Decor3D.findSpot); } catch (e) { console.error('wild', e); } }
    if (typeof More3D !== 'undefined') { try { More3D.build(kit(), Decor3D.findSpot); } catch (e) { console.error('more', e); } }
    tag('green', buildTownGreen);
    scatter(opts.seed || 20240601);
    settle();
    // 지형 메시는 건물 밑 땅 고르기(pad)가 다 끝난 뒤에 만듦
    buildMaps();
    const terr = buildTerrainMesh(); terr.userData.src = 'terrain'; scene.add(terr);
    buildInstances();
    bakeSolid();
    buildGrassMask();
    for (const m of GFX.buildGrass(MAP)) scene.add(m);
    env.renderer = opts.renderer || null;
    buildEnv();
    buildMinimap();
    ZZAL.onChange(() => { for (const f of redraws) f(); });
    built = true;
  }
  let snowT = 0;
  // 섬 밖에 따로 있는 방 (경기장 · 지하실)으로 드나들기: 방에 있는 동안 섬은 숨김
  function setRoom(r) {
    if (r === room) return;
    if (room) { room.built.visible = false; for (const o of hid) o.visible = true; hid = []; if (room.leave) room.leave(); }
    room = r;
    if (r) { const g = r.build(); for (const o of scene.children) if (o.visible && o !== g && !o.isLight && !o.userData.actor && !o.userData.keep) { o.visible = false; hid.push(o); } g.visible = true; if (env.renderer) GFX.roomEnv(env.renderer, scene, r.env); }
    else if (env.renderer) GFX.roomEnv(env.renderer, scene, null);
  }
  function roomTick(dt, t, cam, focus) {
    const L = room.light, FX = GFX.FX, fx = Math.round(focus.x * 4) / 4, fz = Math.round(focus.z * 4) / 4, fy = room.height(focus.x, focus.z);
    scene.fog.color.set(L.fog[0]); scene.fog.near = L.fog[1]; scene.fog.far = L.fog[2]; env.hemi.color.set(L.hemi[0]); env.hemi.groundColor.set(L.hemi[1]); env.hemi.intensity = L.hemi[2];
    env.sun.color.set(L.sun[0]); env.sun.intensity = L.sun[1]; env.sun.target.position.set(fx, fy, fz); env.sun.position.set(fx + L.dir[0] * 120, fy + L.dir[1] * 120, fz + L.dir[2] * 120); env.lantern.intensity = 0; GFX.U.uSunCol.value.copy(env.sun.color).multiplyScalar(L.sun[1] * 0.33);
    FX.exposure = L.exp; FX.bloom = L.bloom; FX.ray = 0; FX.sat = 1.14; waterU.uTime.value = t; room.update(dt, t, cam, focus);
  }
  function update(dt, t, cam, focus) {
    if (!built) return;
    if (room) { roomTick(dt, t, cam, focus); return; }
    waterU.uTime.value = t;
    waterU.uPl.value.set(focus.x, 0, focus.z, 1);
    for (const a of anims) a(dt, t);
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
    const tgt = reg === 'snow' ? ['#cfdbe8', 0.6, 26, 190] : reg === 'swamp' ? ['#7b8560', 0.55, 16, 150] : reg === 'desert' ? ['#dcc191', 0.45, 45, 280] : ['#ffffff', 0, 45, 330];
    _Cc.set(tgt[0]);
    L.tint.lerp(_Cc, Math.min(1, dt * 1.5));
    L.tintK = lerp(L.tintK, tgt[1], Math.min(1, dt * 1.5));
    L.fogNear = lerp(L.fogNear, tgt[2], Math.min(1, dt * 1.5));
    L.fogFar = lerp(L.fogFar, tgt[3], Math.min(1, dt * 1.5));
    applyEnv(cam, focus, dt, reg);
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
    setRoom, get room() { return room; }, HALF, REGIONS, BY_ID, WILD, FACE, build, settle, update, setDay, heightAt, groundAt, regionAt, roadAt, blocked, randomPoint, spots, tanks, addStandee, talkSpots,
    hash, rng, faceTex, textCanvas, glowTexture, crownGeo, noseGeo: (a, b, s) => noseGeo(a, b, s), B: o => B(o), get G() { return G; }, get MAT() { return MAT; }, get AMAT() { return AMAT; }, setSeeThrough,
    get minimap() { return minimap; }, aerial, get aerialMap() { return aerialC; }, get day() { return day; }, get env() { return env; }, footprints,
    colDebug: { get info() { return bakeInfo; }, get solid() { return solid; }, get floor() { return floorY; }, SR, SN, set(S, F) { solid = S; floorY = F; },
      near(x, z, r) { const i = clamp(Math.floor((x + HALF) / CELL), 0, NCELL - 1), j = clamp(Math.floor((z + HALF) / CELL), 0, NCELL - 1); return cgrid[j * NCELL + i].filter(c => c.box ? x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r : Math.hypot(x - c.x, z - c.z) < (c.r || Math.max(c.hw, c.hd) * 1.5) + r); } },
  };
})();

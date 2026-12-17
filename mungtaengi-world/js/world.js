'use strict';
// =====================================================================
//  뭉탱이 월드 지도: 지역 · 지형 · 길 · 소품 · 충돌 · 미니맵
// =====================================================================
const World = (() => {
  const T = 32, N = 160, CS = 16, NC = N / CS;
  const G = { GRASS: 0, GRASS2: 1, SAND: 2, WATER: 3, SNOW: 4, ROAD: 5, ASPHALT: 6, SWAMP: 7, LAB: 8, DIRT: 9, DEEP: 10,
    BRIDGE: 11, PLAZA: 12, FOREST: 13, ICE: 14, WALK: 15 };
  const COL = ['#74c254', '#67b54a', '#ecd796', '#3f93d8', '#f1f5fa', '#cdb88e', '#55565e', '#5f6e3b', '#bcc6cf', '#ab885c',
    '#2b6eb9', '#9e6d3e', '#dcd3c3', '#3f8a3c', '#c6e7f7', '#9a9ba2'];
  const isWater = t => t === G.WATER || t === G.DEEP;

  const REGIONS = [
    { id: 'town', name: '뭉탱이 마을', sub: '케황이 다스리는 평화로운 마을', x: 80, y: 80, r: 15, color: '#f5d06f' },
    { id: 'forest', name: '춘잣의 숲', sub: '지 혼자!', x: 32, y: 36, r: 24, color: '#2f7a34' },
    { id: 'desert', name: '코괴물 사막', sub: '코 하나에 3000원', x: 128, y: 34, r: 24, color: '#e3c46a' },
    { id: 'snow', name: '할아방탱이 설원', sub: '할아뭉탱이의 땅', x: 80, y: 17, r: 17, color: '#e8f1fb' },
    { id: 'lab', name: '오메가 연구소', sub: '실험맨이 태어난 곳', x: 21, y: 84, r: 15, color: '#9aa8b5' },
    { id: 'beach', name: '라쿤 해변', sub: '지갑 조심', x: 139, y: 86, r: 16, color: '#f0dc9a' },
    { id: 'swamp', name: '장염 늪', sub: '그 스트레스가...', x: 33, y: 129, r: 22, color: '#5c6b3a' },
    { id: 'city', name: '은평구', sub: '은평구의 용이 지키는 도시', x: 127, y: 129, r: 22, color: '#6b6d76' },
    { id: 'station', name: '동인천역', sub: '그냥 뭉탱이로 있단 말이야.', x: 80, y: 146, r: 11, color: '#8a8c95' },
  ];
  const BY_ID = Object.fromEntries(REGIONS.map(r => [r.id, r]));
  const WILD = { id: 'wild', name: '야생의 들판', sub: '야생의 케인이 나타났다!', color: '#74c254' };

  // ---------- 난수 · 노이즈 ----------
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
  function fbm(x, y, s) {
    let t = 0, a = 0.5, f = 1;
    for (let i = 0; i < 4; i++) { t += a * vnoise(x * f, y * f, s + i * 17); a *= 0.5; f *= 2; }
    return t / 0.9375;
  }

  const tiles = new Uint8Array(N * N);
  const reg = new Uint8Array(N * N);
  const props = [];
  const solidBy = Array.from({ length: NC * NC }, () => []);
  const drawBy = Array.from({ length: NC * NC }, () => []);
  const spots = {};
  const chunkCache = new Map();
  let minimap = null;
  let seed = 1;

  const idx = (x, y) => y * N + x;
  const tileAt = (tx, ty) => (tx < 0 || ty < 0 || tx >= N || ty >= N) ? G.DEEP : tiles[idx(tx, ty)];
  function regionAt(px, py) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T);
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) return WILD;
    const r = reg[idx(tx, ty)];
    return r ? REGIONS[r - 1] : WILD;
  }

  // ---------- 생성 ----------
  function gen(s) {
    seed = s || 1;
    const R = rng(seed);
    props.length = 0;
    solidBy.forEach(a => (a.length = 0));
    drawBy.forEach(a => (a.length = 0));
    chunkCache.clear();
    for (const k in spots) delete spots[k];

    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let best = 0, bv = 1e9;
      REGIONS.forEach((Rg, i) => {
        const d = Math.hypot(x - Rg.x, y - Rg.y);
        const wob = (fbm(x * 0.08, y * 0.08, 7 + i) - 0.5) * 0.55;
        const v = d / Rg.r - wob;
        if (v < 1 && v < bv) { bv = v; best = i + 1; }
      });
      reg[idx(x, y)] = best;
      const Rg = best ? REGIONS[best - 1] : null;
      const id = Rg ? Rg.id : 'wild';
      const n = fbm(x * 0.12, y * 0.12, 3);
      let t;
      switch (id) {
        case 'town': t = Math.hypot(x - 80, y - 80) < 7.5 ? G.PLAZA : (n > 0.56 ? G.GRASS2 : G.GRASS); break;
        case 'forest': t = n > 0.47 ? G.FOREST : G.GRASS2; break;
        case 'desert': t = G.SAND; break;
        case 'snow': t = n > 0.66 ? G.ICE : G.SNOW; break;
        case 'lab': t = Math.hypot(x - Rg.x, y - Rg.y) < Rg.r * 0.62 ? G.LAB : G.DIRT; break;
        case 'beach': {
          const shore = 148 + (fbm(0, y * 0.09, 9) - 0.5) * 5;
          t = x > shore + 3 ? G.DEEP : x > shore ? G.WATER : G.SAND; break;
        }
        case 'swamp': t = n > 0.64 ? G.WATER : G.SWAMP; break;
        case 'city': {
          const gx = ((x - Rg.x) % 9 + 9) % 9, gy = ((y - Rg.y) % 9 + 9) % 9;
          t = (gx < 2 || gy < 2) ? G.ASPHALT : G.WALK; break;
        }
        case 'station': t = G.ASPHALT; break;
        default:
          t = n > 0.58 ? G.GRASS2 : G.GRASS;
          if (fbm(x * 0.055, y * 0.055, 11) > 0.69) t = G.WATER;
      }
      if (x < 3 || y < 3 || x >= N - 3 || y >= N - 3) t = G.DEEP;
      else if ((x < 5 || y < 5 || x >= N - 5 || y >= N - 5) && id !== 'beach') t = G.WATER;
      tiles[idx(x, y)] = t;
    }
    // 보스 자리·지역 중심은 땅으로
    for (const Rg of REGIONS) {
      const base = { town: G.PLAZA, forest: G.GRASS2, desert: G.SAND, snow: G.SNOW, lab: G.LAB, beach: G.SAND, swamp: G.SWAMP,
        city: G.ASPHALT, station: G.ASPHALT }[Rg.id];
      const rr = Rg.id === 'town' ? 0 : 7;
      for (let y = Rg.y - rr; y <= Rg.y + rr; y++) for (let x = Rg.x - rr; x <= Rg.x + rr; x++) {
        if (Math.hypot(x - Rg.x, y - Rg.y) <= rr && x > 5 && y > 5 && x < N - 5 && y < N - 5) tiles[idx(x, y)] = base;
      }
    }
    // 길: 마을에서 각 지역으로
    const road = new Uint8Array(N * N);
    for (const Rg of REGIONS) {
      if (Rg.id === 'town') continue;
      const mx = (80 + Rg.x) / 2, my = (80 + Rg.y) / 2;
      const dx = Rg.x - 80, dy = Rg.y - 80, L = Math.hypot(dx, dy);
      const off = (R() - 0.5) * 16;
      const pts = [[80, 80], [mx - dy / L * off, my + dx / L * off], [Rg.x, Rg.y]];
      for (let s2 = 0; s2 < pts.length - 1; s2++) {
        const [ax, ay] = pts[s2], [bx, by] = pts[s2 + 1];
        const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
        for (let k = 0; k <= steps; k++) {
          const px = ax + (bx - ax) * k / steps, py = ay + (by - ay) * k / steps;
          for (let yy = Math.floor(py - 2); yy <= py + 2; yy++) for (let xx = Math.floor(px - 2); xx <= px + 2; xx++) {
            if (xx < 5 || yy < 5 || xx >= N - 5 || yy >= N - 5) continue;
            if (Math.hypot(xx + 0.5 - px, yy + 0.5 - py) > 1.6) continue;
            road[idx(xx, yy)] = 1;
          }
        }
      }
      Rg.roadFrom = pts[1];
    }
    for (let i = 0; i < N * N; i++) {
      if (!road[i]) continue;
      const t = tiles[i];
      if (t === G.PLAZA || t === G.DEEP) continue;
      if (t === G.WATER) tiles[i] = G.BRIDGE;
      else if (t !== G.ASPHALT && t !== G.LAB) tiles[i] = G.ROAD;
    }
    placeFixed();
    scatter(R);
    buildMinimap();
  }

  // ---------- 소품 ----------
  function addProp(p) {
    props.push(p);
    const cx = Math.max(0, Math.min(NC - 1, Math.floor(p.x / (T * CS))));
    const cy = Math.max(0, Math.min(NC - 1, Math.floor(p.y / (T * CS))));
    drawBy[cy * NC + cx].push(p);
    if (p.solid) {
      const s = p.solid;
      const c0 = Math.max(0, Math.floor(s.x / (T * CS))), c1 = Math.min(NC - 1, Math.floor((s.x + s.w) / (T * CS)));
      const r0 = Math.max(0, Math.floor(s.y / (T * CS))), r1 = Math.min(NC - 1, Math.floor((s.y + s.h) / (T * CS)));
      for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) solidBy[j * NC + i].push(p);
    }
    return p;
  }
  const P = (tx, ty) => [tx * T + T / 2, ty * T + T / 2];
  function solidBox(x, y, w, h) { return { x: x - w / 2, y: y - h, w, h }; }
  function building(type, tx, ty, w, h, extra = {}) {
    const [x] = P(tx, ty); const y = (ty + 1) * T;
    return addProp(Object.assign({ type, x, y, w, h, solid: solidBox(x, y - 2, w - 8, h * 0.55) }, extra));
  }
  function billboard(tx, ty, key, text, w = 96, h = 64) {
    const [x, y] = P(tx, ty);
    return addProp({ type: 'billboard', x, y, w, h, key, text, solid: { x: x - w / 2, y: y - 8, w, h: 10 } });
  }
  function spot(name, tx, ty) { spots[name] = P(tx, ty); }

  function placeFixed() {
    // --- 뭉탱이 마을 ---
    addProp({ type: 'fountain', x: 80 * T + 16, y: 80 * T + 30, solid: { x: 80 * T - 34, y: 80 * T - 12, w: 100, h: 54 } });
    addProp({ type: 'statue', x: 80 * T + 16, y: 76 * T + 20, key: 'mungtaengi', text: '뭉탱이 동상', solid: { x: 80 * T - 8, y: 76 * T, w: 48, h: 24 } });
    building('castle', 80, 69, 240, 170, { text: '케황궁', key: 'kehwang' });
    building('house', 70, 74, 150, 120, { text: '케숙이네 가게', roof: '#d6537a', wall: '#fbe3ec', key: 'kesuk' });
    building('house', 90, 74, 150, 120, { text: '여관 「잤어...」', roof: '#4d7cc0', wall: '#e8eefb', key: 'pool:inn' });
    building('house', 67, 86, 160, 120, { text: '뭉탱이 반 케인 미술관', roof: '#8b5cc0', wall: '#f1eafb', key: 'vankane', gallery: 1 });
    addProp({ type: 'gacha', x: 93 * T + 16, y: 87 * T + 20, text: '무카이 뽑기', solid: { x: 93 * T - 6, y: 87 * T + 2, w: 44, h: 20 } });
    addProp({ type: 'board', x: 86 * T + 16, y: 91 * T + 24, key: 'pool:mungsign', text: '케협 미션 게시판', solid: { x: 86 * T - 14, y: 91 * T + 14, w: 60, h: 12 } });
    addProp({ type: 'booth', x: 97 * T + 16, y: 80 * T + 24, key: 'pool:alti', text: 'ALTI 한탕이 부스', solid: { x: 97 * T - 22, y: 80 * T + 6, w: 76, h: 20 } });
    addProp({ type: 'tree', x: 75 * T + 16, y: 92 * T + 10, solid: { x: 75 * T + 8, y: 92 * T, w: 16, h: 10 }, tone: 0 });
    for (const [lx, ly] of [[74, 79], [86, 79], [74, 83], [86, 83]]) addProp({ type: 'lamp', x: lx * T + 16, y: ly * T + 28, solid: { x: lx * T + 12, y: ly * T + 22, w: 8, h: 8 } });
    spot('spawn', 80, 84);
    spot('ketki', 78, 84); spot('kehwang', 80, 72); spot('kesuk', 70, 76); spot('inn', 90, 76);
    spot('vankane', 67, 88); spot('mukai', 93, 89); spot('heumman', 76, 92); spot('kehyeop', 88, 92);
    spot('hantang', 97, 82); spot('sorry', 63, 80); spot('soul', 84, 86);
    // --- 연구소 ---
    const L = BY_ID.lab;
    building('lab', L.x, L.y - 4, 220, 130, { text: '오메가 연구소', key: 'omega' });
    for (const [dx, dy] of [[-6, 2], [-3, 3], [3, 3], [6, 2]]) addProp({ type: 'tank', x: (L.x + dx) * T + 16, y: (L.y + dy) * T + 28, key: 'pool:monster', solid: { x: (L.x + dx) * T + 2, y: (L.y + dy) * T + 14, w: 28, h: 14 } });
    addProp({ type: 'monitor', x: (L.x - 1) * T, y: (L.y + 5) * T + 28, key: 'pool:twitch', text: '과거 영상', solid: { x: (L.x - 1) * T - 24, y: (L.y + 5) * T + 18, w: 48, h: 10 } });
    addProp({ type: 'monitor', x: (L.x + 2) * T, y: (L.y + 5) * T + 28, key: 'experiment', text: '실험 기록', solid: { x: (L.x + 2) * T - 24, y: (L.y + 5) * T + 18, w: 48, h: 10 } });
    spot('oldkane', L.x, L.y + 1);
    // --- 은평구 ---
    const C = BY_ID.city;
    billboard(C.x - 5, C.y - 6, 'pool:chicken', '코코닭 치킨 은평구점', 104, 104);
    billboard(C.x + 6, C.y - 6, 'pool:arcade', '은평 오락실', 128, 72);
    billboard(C.x - 6, C.y + 6, 'pool:rvelo', 'RVELO', 96, 80);
    for (let by = -2; by <= 2; by++) for (let bx = -2; bx <= 2; bx++) {
      if (Math.abs(bx) < 1 && Math.abs(by) < 1) continue;
      const tx = C.x + bx * 9 + 5, ty = C.y + by * 9 + 6;
      if (Math.hypot(tx - C.x, ty - C.y) > C.r - 3) continue;
      if (Math.abs(tx - C.x) < 8 && Math.abs(ty - C.y) < 8) continue;
      const hgt = 110 + hash(tx, ty, 5) * 90;
      building('tower', tx, ty, 150, hgt, { hue: Math.floor(hash(tx, ty, 9) * 360) });
    }
    spot('bankrupt', C.x - 2, C.y - 8);
    // --- 동인천역 ---
    const S = BY_ID.station;
    addProp({ type: 'busstop', x: S.x * T + 16, y: (S.y - 3) * T + 30, text: '동인천역', solid: { x: S.x * T - 40, y: (S.y - 3) * T + 18, w: 112, h: 14 } });
    billboard(S.x - 6, S.y - 4, 'pool:kanetv', '케인TV', 96, 64);
    spot('busstop', S.x, S.y - 2);
    spot('standee', S.x + 3, S.y - 2);
    // --- 사막: 코 신전 ---
    const D = BY_ID.desert;
    billboard(D.x - 7, D.y + 7, 'pool:robot', '마징가 코', 72, 96);
    // --- 해변 ---
    const B = BY_ID.beach;
    billboard(B.x - 6, B.y - 6, 'pool:rvelo', 'RVELO 여름 컬렉션', 96, 80);
    // --- 늪 ---
    const W = BY_ID.swamp;
    billboard(W.x + 7, W.y - 6, 'pool:cross', '장염 퇴치 기도원', 72, 80);
    // --- 지역 표지판 ---
    for (const Rg of REGIONS) {
      if (Rg.id === 'town' || !Rg.roadFrom) continue;
      const dx = 80 - Rg.x, dy = 80 - Rg.y, L2 = Math.hypot(dx, dy);
      let tx = Math.round(Rg.x + dx / L2 * (Rg.r + 1) + dy / L2 * 3), ty = Math.round(Rg.y + dy / L2 * (Rg.r + 1) - dx / L2 * 3);
      if (isWater(tileAt(tx, ty))) continue;
      const [x, y] = P(tx, ty);
      addProp({ type: 'sign', x, y: y + 10, text: Rg.name, solid: { x: x - 4, y: y + 2, w: 8, h: 8 } });
    }
  }

  function clearAround(tx, ty) {
    for (const Rg of REGIONS) {
      const d = Math.hypot(tx - Rg.x, ty - Rg.y);
      if (d < (Rg.id === 'town' ? Rg.r + 2 : 8)) return false;
    }
    for (const k in spots) {
      const [sx, sy] = spots[k];
      if (Math.hypot(tx * T - sx, ty * T - sy) < 3 * T) return false;
    }
    return true;
  }
  function scatter(R) {
    for (let ty = 5; ty < N - 5; ty++) for (let tx = 5; tx < N - 5; tx++) {
      const t = tiles[idx(tx, ty)];
      if (t === G.ROAD || t === G.BRIDGE || isWater(t) || t === G.PLAZA || t === G.ASPHALT || t === G.WALK || t === G.LAB) continue;
      // 길 바로 옆도 비움
      let nearRoad = false;
      for (let j = -1; j <= 1 && !nearRoad; j++) for (let i = -1; i <= 1; i++) { const n2 = tileAt(tx + i, ty + j); if (n2 === G.ROAD || n2 === G.BRIDGE) { nearRoad = true; break; } }
      if (nearRoad) continue;
      if (!clearAround(tx, ty)) continue;
      const r = hash(tx, ty, seed + 31);
      const id = (reg[idx(tx, ty)] ? REGIONS[reg[idx(tx, ty)] - 1].id : 'wild');
      const x = tx * T + 16 + (hash(tx, ty, 3) - 0.5) * 14, y = ty * T + 24 + (hash(tx, ty, 4) - 0.5) * 10;
      const base = (w, h) => ({ x: x - w / 2, y: y - h, w, h });
      let p = null;
      if (id === 'forest') {
        if (r < 0.15) p = { type: 'tree', tone: hash(tx, ty, 8) < 0.5 ? 1 : 2, solid: base(16, 10) };
        else if (r < 0.165) p = { type: 'rock', solid: base(22, 12) };
      } else if (id === 'desert') {
        if (r < 0.022) p = { type: 'cactus', solid: base(12, 10) };
        else if (r < 0.03) p = { type: 'noserock', solid: base(40, 18) };
        else if (r < 0.036) p = { type: 'rock', solid: base(22, 12) };
      } else if (id === 'snow') {
        if (r < 0.06) p = { type: 'pine', solid: base(16, 10) };
        else if (r < 0.066) p = { type: 'snowman', solid: base(18, 10) };
      } else if (id === 'beach') {
        if (r < 0.025) p = { type: 'palm', solid: base(12, 10) };
      } else if (id === 'swamp') {
        if (r < 0.04) p = { type: 'deadtree', solid: base(14, 10) };
      } else if (id === 'lab') {
        if (r < 0.03) p = { type: 'rock', solid: base(22, 12) };
      } else if (id === 'town') {
        if (r < 0.03) p = { type: 'tree', tone: 0, solid: base(16, 10) };
      } else if (id === 'station') {
        if (r < 0.02) p = { type: 'lamp', solid: base(8, 8) };
      } else {
        if (r < 0.026) p = { type: 'tree', tone: 0, solid: base(16, 10) };
        else if (r < 0.032) p = { type: 'rock', solid: base(22, 12) };
        else if (r < 0.034) p = { type: 'pine', solid: base(16, 10) };
      }
      if (p) { p.x = x; p.y = y; addProp(p); }
    }
    void R;
  }

  // ---------- 충돌 ----------
  function blocked(px, py, r, ignoreProps) {
    const pts = [[px - r, py], [px + r, py], [px, py - r * 0.6], [px, py + r * 0.6]];
    for (const [x, y] of pts) {
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (tx < 0 || ty < 0 || tx >= N || ty >= N) return true;
      if (isWater(tiles[idx(tx, ty)])) return true;
    }
    if (ignoreProps) return false;
    const cx = Math.floor(px / (T * CS)), cy = Math.floor(py / (T * CS));
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      if (i < 0 || j < 0 || i >= NC || j >= NC) continue;
      for (const p of solidBy[j * NC + i]) {
        const s = p.solid;
        if (px + r > s.x && px - r < s.x + s.w && py + r * 0.6 > s.y && py - r * 0.6 < s.y + s.h) return true;
      }
    }
    return false;
  }
  function propsIn(x0, y0, x1, y1) {
    const out = [];
    const c0 = Math.max(0, Math.floor(x0 / (T * CS)) - 1), c1 = Math.min(NC - 1, Math.floor(x1 / (T * CS)) + 1);
    const r0 = Math.max(0, Math.floor(y0 / (T * CS)) - 1), r1 = Math.min(NC - 1, Math.floor(y1 / (T * CS)) + 1);
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) for (const p of drawBy[j * NC + i]) {
      if (p.x > x0 - 200 && p.x < x1 + 200 && p.y > y0 - 40 && p.y < y1 + 260) out.push(p);
    }
    return out;
  }
  function randomPoint(regionId, rnd, near) {
    for (let tries = 0; tries < 60; tries++) {
      let tx, ty;
      if (near) {
        const a = rnd() * Math.PI * 2, d = near.min + rnd() * (near.max - near.min);
        tx = Math.floor((near.x + Math.cos(a) * d) / T); ty = Math.floor((near.y + Math.sin(a) * d) / T);
      } else {
        const Rg = BY_ID[regionId];
        const a = rnd() * Math.PI * 2, d = rnd() * Rg.r;
        tx = Math.round(Rg.x + Math.cos(a) * d); ty = Math.round(Rg.y + Math.sin(a) * d);
      }
      const px = tx * T + 16, py = ty * T + 16;
      if (tx < 6 || ty < 6 || tx >= N - 6 || ty >= N - 6) continue;
      if (blocked(px, py, 14)) continue;
      if (regionId && !near && regionAt(px, py).id !== regionId) continue;
      return [px, py];
    }
    return null;
  }

  // ---------- 바닥 그리기 (청크 캐시) ----------
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.max(0, ((n >> 16) & 255) * f)), g = Math.min(255, Math.max(0, ((n >> 8) & 255) * f)), b = Math.min(255, Math.max(0, (n & 255) * f));
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }
  function renderChunk(ci, cj) {
    const c = document.createElement('canvas');
    c.width = c.height = T * CS;
    const g = c.getContext('2d');
    for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
      const tx = ci * CS + i, ty = cj * CS + j;
      const t = tiles[idx(tx, ty)];
      const x = i * T, y = j * T;
      const h = hash(tx, ty, 77);
      g.fillStyle = shade(COL[t], 0.95 + h * 0.1);
      g.fillRect(x, y, T, T);
      switch (t) {
        case G.GRASS: case G.GRASS2: case G.FOREST:
          g.strokeStyle = shade(COL[t], 0.8); g.lineWidth = 1.5;
          for (let k = 0; k < 3; k++) {
            const gx = x + hash(tx, ty, k * 5 + 1) * 28 + 2, gy = y + hash(tx, ty, k * 5 + 2) * 26 + 4;
            g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx - 2, gy - 5); g.moveTo(gx, gy); g.lineTo(gx + 2, gy - 5); g.stroke();
          }
          if (t !== G.FOREST && h > 0.9) {
            g.fillStyle = ['#fff4a3', '#ff9fb3', '#ffffff', '#b8a4ff'][Math.floor(hash(tx, ty, 13) * 4)];
            for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + 8 + hash(tx, ty, 20 + k) * 16, y + 8 + hash(tx, ty, 30 + k) * 16, 2.5, 0, 7); g.fill(); }
          }
          break;
        case G.SAND:
          g.fillStyle = shade(COL[t], 0.85);
          for (let k = 0; k < 4; k++) g.fillRect(x + hash(tx, ty, k + 40) * 30, y + hash(tx, ty, k + 50) * 30, 2, 2);
          break;
        case G.SNOW: case G.ICE:
          g.fillStyle = t === G.ICE ? 'rgba(255,255,255,.7)' : 'rgba(170,190,215,.6)';
          for (let k = 0; k < 3; k++) g.fillRect(x + hash(tx, ty, k + 40) * 30, y + hash(tx, ty, k + 50) * 30, 2, 2);
          break;
        case G.WATER: case G.DEEP:
          g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.5;
          g.beginPath(); const wy = y + 8 + h * 16; g.moveTo(x + 4, wy); g.quadraticCurveTo(x + 10, wy - 4, x + 16, wy); g.quadraticCurveTo(x + 22, wy + 4, x + 28, wy); g.stroke();
          break;
        case G.ROAD:
          g.fillStyle = shade(COL[t], 0.88);
          for (let k = 0; k < 3; k++) g.fillRect(x + hash(tx, ty, k + 60) * 28, y + hash(tx, ty, k + 70) * 28, 3, 3);
          break;
        case G.ASPHALT:
          g.fillStyle = 'rgba(255,255,255,.06)';
          for (let k = 0; k < 4; k++) g.fillRect(x + hash(tx, ty, k + 60) * 30, y + hash(tx, ty, k + 70) * 30, 2, 2);
          break;
        case G.WALK:
          g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
          break;
        case G.SWAMP:
          if (h > 0.75) { g.fillStyle = 'rgba(160,200,80,.5)'; g.beginPath(); g.arc(x + 16, y + 16, 3 + h * 3, 0, 7); g.fill(); }
          break;
        case G.LAB:
          g.strokeStyle = 'rgba(80,95,110,.35)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
          if (h > 0.93) { g.fillStyle = 'rgba(80,255,120,.35)'; g.fillRect(x + 6, y + 6, 20, 20); }
          break;
        case G.PLAZA:
          g.strokeStyle = 'rgba(120,100,80,.35)'; g.lineWidth = 1;
          g.strokeRect(x + 0.5, y + 0.5, 16, 16); g.strokeRect(x + 16.5, y + 16.5, 15, 15);
          g.strokeRect(x + 16.5, y + 0.5, 15, 16); g.strokeRect(x + 0.5, y + 16.5, 16, 15);
          break;
        case G.BRIDGE:
          g.strokeStyle = 'rgba(60,35,15,.5)'; g.lineWidth = 1.5;
          for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(x, y + k * 8 + 4); g.lineTo(x + T, y + k * 8 + 4); g.stroke(); }
          break;
        case G.DIRT:
          g.fillStyle = shade(COL[t], 0.85);
          for (let k = 0; k < 3; k++) g.fillRect(x + hash(tx, ty, k + 60) * 28, y + hash(tx, ty, k + 70) * 28, 3, 2);
          break;
      }
      // 물가 테두리
      if (!isWater(t)) {
        g.fillStyle = 'rgba(255,255,255,.35)';
        if (isWater(tileAt(tx, ty - 1))) g.fillRect(x, y, T, 3);
        if (isWater(tileAt(tx, ty + 1))) g.fillRect(x, y + T - 3, T, 3);
        if (isWater(tileAt(tx - 1, ty))) g.fillRect(x, y, 3, T);
        if (isWater(tileAt(tx + 1, ty))) g.fillRect(x + T - 3, y, 3, T);
      }
    }
    return c;
  }
  function drawGround(ctx, x0, y0, x1, y1) {
    const c0 = Math.max(0, Math.floor(x0 / (T * CS))), c1 = Math.min(NC - 1, Math.floor(x1 / (T * CS)));
    const r0 = Math.max(0, Math.floor(y0 / (T * CS))), r1 = Math.min(NC - 1, Math.floor(y1 / (T * CS)));
    ctx.fillStyle = COL[G.DEEP];
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) {
      const k = j * NC + i;
      let c = chunkCache.get(k);
      if (!c) { c = renderChunk(i, j); chunkCache.set(k, c); }
      ctx.drawImage(c, i * T * CS, j * T * CS);
    }
  }

  // ---------- 소품 그리기 ----------
  function text(ctx, s, x, y, size = 12, fg = '#fff', bg = 'rgba(0,0,0,.55)') {
    ctx.font = `700 ${size}px "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
    const w = ctx.measureText(s).width;
    ctx.fillStyle = bg;
    ctx.fillRect(x - w / 2 - 5, y - size + 1, w + 10, size + 6);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.fillText(s, x, y + 2);
    ctx.textAlign = 'left';
  }
  function zkey(key) {
    // 'pool:xxx' 별칭을 실제 풀 짤 키로 (위치마다 고정)
    if (!key || !key.startsWith('pool:') || /^pool:\d+$/.test(key)) return key;
    const arr = ZZAL.poolUse(key.slice(5));
    return arr.length ? arr[0] : 'mungtaengi';
  }
  function zkeyAt(key, x, y) {
    if (!key || !key.startsWith('pool:') || /^pool:\d+$/.test(key)) return key;
    const arr = ZZAL.poolUse(key.slice(5));
    return arr.length ? arr[Math.floor(hash(x | 0, y | 0, 99) * arr.length)] : 'mungtaengi';
  }
  function drawProp(ctx, p, time) {
    const x = p.x, y = p.y;
    switch (p.type) {
      case 'tree': {
        const leaf = ['#3f9b3c', '#2e7d32', '#357a38'][p.tone || 0], dark = ['#2f7a2d', '#1f5e24', '#255c28'][p.tone || 0];
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y, 18, 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 4, y - 22, 8, 22);
        ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(x, y - 34, 22, 0, 7); ctx.fill();
        ctx.fillStyle = leaf; ctx.beginPath(); ctx.arc(x - 8, y - 40, 15, 0, 7); ctx.arc(x + 9, y - 38, 14, 0, 7); ctx.arc(x, y - 50, 14, 0, 7); ctx.fill();
        break;
      }
      case 'pine': {
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y, 15, 5, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 3, y - 14, 6, 14);
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = k % 2 ? '#2f6f4f' : '#3a805a';
          ctx.beginPath(); ctx.moveTo(x, y - 62 + k * 14); ctx.lineTo(x - 20 + k * 2, y - 24 + k * 6); ctx.lineTo(x + 20 - k * 2, y - 24 + k * 6); ctx.fill();
        }
        if (BY_ID.snow && regionAt(x, y).id === 'snow') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x, y - 62); ctx.lineTo(x - 7, y - 48); ctx.lineTo(x + 7, y - 48); ctx.fill(); }
        break;
      }
      case 'palm': {
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y, 14, 5, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#9b7444'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8, y - 30, x + 2, y - 56); ctx.stroke();
        ctx.fillStyle = '#3aa35a';
        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; ctx.beginPath(); ctx.ellipse(x + 2 + Math.cos(a) * 14, y - 58 + Math.sin(a) * 7, 16, 5, a, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#6b4a2b'; ctx.beginPath(); ctx.arc(x, y - 54, 4, 0, 7); ctx.arc(x + 6, y - 53, 4, 0, 7); ctx.fill();
        break;
      }
      case 'deadtree': {
        ctx.strokeStyle = '#4b3b2a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 34); ctx.moveTo(x, y - 22); ctx.lineTo(x - 12, y - 36); ctx.moveTo(x, y - 30); ctx.lineTo(x + 12, y - 44); ctx.stroke();
        ctx.lineCap = 'butt';
        break;
      }
      case 'cactus': {
        ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(x, y, 10, 4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#4c9a4a';
        ctx.fillRect(x - 5, y - 36, 10, 36); ctx.fillRect(x - 14, y - 26, 6, 14); ctx.fillRect(x - 14, y - 16, 12, 5); ctx.fillRect(x + 8, y - 30, 6, 12); ctx.fillRect(x + 4, y - 22, 10, 5);
        break;
      }
      case 'rock': {
        ctx.fillStyle = '#8d8f96'; ctx.beginPath(); ctx.ellipse(x, y - 8, 14, 10, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#a7a9b0'; ctx.beginPath(); ctx.ellipse(x - 3, y - 11, 8, 5, 0, 0, 7); ctx.fill();
        break;
      }
      case 'noserock': { // 코 바위
        ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y, 26, 7, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#e8b796';
        ctx.beginPath(); ctx.moveTo(x - 6, y - 46); ctx.quadraticCurveTo(x - 10, y - 20, x - 24, y - 12); ctx.quadraticCurveTo(x - 26, y, x - 8, y - 2);
        ctx.lineTo(x + 8, y - 2); ctx.quadraticCurveTo(x + 26, y, x + 24, y - 12); ctx.quadraticCurveTo(x + 10, y - 20, x + 6, y - 46); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5a2e22'; ctx.beginPath(); ctx.ellipse(x - 8, y - 7, 5, 3, 0, 0, 7); ctx.ellipse(x + 8, y - 7, 5, 3, 0, 0, 7); ctx.fill();
        break;
      }
      case 'snowman': {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c7d3e0'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y - 10, 11, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y - 27, 8, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff8c2b'; ctx.beginPath(); ctx.moveTo(x, y - 28); ctx.lineTo(x + 10, y - 26); ctx.lineTo(x, y - 25); ctx.fill();
        ctx.fillStyle = '#222'; ctx.fillRect(x - 4, y - 31, 2, 2); ctx.fillRect(x + 2, y - 31, 2, 2);
        break;
      }
      case 'lamp': {
        ctx.fillStyle = '#3b3f4a'; ctx.fillRect(x - 2, y - 44, 4, 44);
        ctx.fillStyle = '#ffe9a6'; ctx.beginPath(); ctx.arc(x, y - 46, 6, 0, 7); ctx.fill();
        break;
      }
      case 'fountain': {
        ctx.fillStyle = '#b7b0a3'; ctx.beginPath(); ctx.ellipse(x, y - 16, 50, 24, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#5fb2e8'; ctx.beginPath(); ctx.ellipse(x, y - 18, 42, 18, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        for (let k = 0; k < 6; k++) { const a = time * 2 + k; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 20, y - 18 + Math.sin(a) * 8, 2, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#c9c2b5'; ctx.fillRect(x - 5, y - 40, 10, 22);
        break;
      }
      case 'statue': {
        ctx.fillStyle = '#9d978c'; ctx.fillRect(x - 22, y - 26, 44, 26);
        ctx.fillStyle = '#b4ad9f'; ctx.fillRect(x - 26, y - 30, 52, 8);
        ZZAL.drawHead(ctx, zkey(p.key), x, y - 62, 30, { tint: 'rgba(255,205,60,.28)', ring: '#c89b2b', border: 4 });
        text(ctx, p.text, x, y - 6, 11, '#fff8d8', 'rgba(70,50,10,.7)');
        break;
      }
      case 'house': case 'castle': case 'lab': {
        const w = p.w, h = p.h, x0 = x - w / 2, y0 = y - h;
        const wall = p.type === 'castle' ? '#d9d4cc' : p.type === 'lab' ? '#d4dde6' : (p.wall || '#f4e3c3');
        const roof = p.type === 'castle' ? '#5b6ea8' : p.type === 'lab' ? '#56616d' : (p.roof || '#c0504d');
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x0 + 6, y - 6, w, 10);
        ctx.fillStyle = wall; ctx.fillRect(x0, y0 + h * 0.36, w, h * 0.64);
        ctx.fillStyle = roof;
        ctx.beginPath(); ctx.moveTo(x0 - 10, y0 + h * 0.4); ctx.lineTo(x0 + w * 0.12, y0); ctx.lineTo(x0 + w * 0.88, y0); ctx.lineTo(x0 + w + 10, y0 + h * 0.4); ctx.closePath(); ctx.fill();
        if (p.type === 'castle') {
          for (const tx of [x0 - 6, x0 + w - 30]) {
            ctx.fillStyle = '#cbc5bb'; ctx.fillRect(tx, y0 - 30, 36, h + 30 - 2);
            ctx.fillStyle = '#5b6ea8'; ctx.beginPath(); ctx.moveTo(tx - 4, y0 - 28); ctx.lineTo(tx + 18, y0 - 62); ctx.lineTo(tx + 40, y0 - 28); ctx.fill();
          }
          ZZAL.drawCrown(ctx, x, y0 - 12, 30);
        }
        // 창문
        ctx.fillStyle = '#8fd3ff';
        ctx.fillRect(x0 + 16, y0 + h * 0.5, 22, 18); ctx.fillRect(x0 + w - 38, y0 + h * 0.5, 22, 18);
        // 문
        ctx.fillStyle = '#6b4226'; ctx.fillRect(x - 13, y - 36, 26, 36);
        ctx.fillStyle = '#e7c06a'; ctx.beginPath(); ctx.arc(x + 7, y - 18, 2, 0, 7); ctx.fill();
        // 간판 짤
        if (p.key) {
          const k = zkey(p.key);
          const fw = p.type === 'castle' ? 60 : 44, fh = p.type === 'castle' ? 46 : 36;
          const fx = p.type === 'castle' ? x - fw / 2 : x - w / 2 + w * 0.5 - fw / 2, fy = y0 + h * 0.36 + 4;
          ctx.fillStyle = '#5b3a1c'; ctx.fillRect(fx - 4, fy - 4, fw + 8, fh + 8);
          ZZAL.drawRect(ctx, k, fx, fy, fw, fh);
        }
        if (p.gallery) {
          for (let k = 0; k < 2; k++) {
            const gx = k ? x0 + w - 38 : x0 + 16, gy = y0 + h * 0.5;
            ctx.fillStyle = '#c59a3e'; ctx.fillRect(gx - 2, gy - 2, 26, 22);
            ZZAL.drawRect(ctx, zkeyAt('pool:monster', gx + k * 7, gy), gx, gy, 22, 18);
          }
        }
        text(ctx, p.text, x, y0 + h * 0.36 - 6, 12, '#fff', 'rgba(30,20,10,.75)');
        break;
      }
      case 'tower': {
        const w = p.w, h = p.h, x0 = x - w / 2, y0 = y - h;
        ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x0 + 8, y - 6, w, 10);
        ctx.fillStyle = `hsl(${p.hue},12%,62%)`; ctx.fillRect(x0, y0, w, h);
        ctx.fillStyle = `hsl(${p.hue},14%,48%)`; ctx.fillRect(x0, y0, w, 8);
        ctx.fillStyle = 'rgba(190,230,255,.85)';
        for (let wy = y0 + 16; wy < y - 30; wy += 22) for (let wx = x0 + 12; wx < x0 + w - 20; wx += 26) ctx.fillRect(wx, wy, 16, 12);
        ctx.fillStyle = '#444'; ctx.fillRect(x - 14, y - 30, 28, 30);
        break;
      }
      case 'billboard': {
        const w = p.w, h = p.h, top = y - 26 - h;
        ctx.fillStyle = '#4a4f59'; ctx.fillRect(x - w / 2 + 10, top + h, 5, 26); ctx.fillRect(x + w / 2 - 15, top + h, 5, 26);
        ctx.fillStyle = '#222'; ctx.fillRect(x - w / 2 - 4, top - 4, w + 8, h + 8);
        ZZAL.drawRect(ctx, zkeyAt(p.key, x, y), x - w / 2, top, w, h);
        if (p.text) text(ctx, p.text, x, y - 6, 11);
        break;
      }
      case 'monitor': {
        ctx.fillStyle = '#2a2d33'; ctx.fillRect(x - 28, y - 58, 56, 42); ctx.fillRect(x - 4, y - 16, 8, 14); ctx.fillRect(x - 16, y - 4, 32, 4);
        ZZAL.drawRect(ctx, zkey(p.key), x - 24, y - 54, 48, 34);
        ctx.fillStyle = 'rgba(120,255,160,.08)'; ctx.fillRect(x - 24, y - 54 + ((time * 30) % 34), 48, 3);
        if (p.text) text(ctx, p.text, x, y + 12, 10);
        break;
      }
      case 'tank': {
        ctx.fillStyle = '#5c6670'; ctx.fillRect(x - 16, y - 8, 32, 10); ctx.fillRect(x - 16, y - 66, 32, 8);
        ctx.fillStyle = 'rgba(90,255,150,.35)'; ctx.fillRect(x - 14, y - 58, 28, 50);
        const k = zkeyAt(p.key, x, y);
        ZZAL.drawHead(ctx, k, x, y - 34 + Math.sin(time * 2 + x) * 3, 11, { tint: 'rgba(60,255,120,.25)' });
        ctx.fillStyle = 'rgba(255,255,255,.5)';
        for (let b = 0; b < 3; b++) { ctx.beginPath(); ctx.arc(x - 6 + b * 6, y - 12 - ((time * 20 + b * 13) % 44), 2, 0, 7); ctx.fill(); }
        break;
      }
      case 'gacha': { // 무카이 뽑기 기계
        ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y, 24, 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#e0413a'; ctx.fillRect(x - 18, y - 34, 36, 34);
        ctx.fillStyle = 'rgba(220,240,255,.75)'; ctx.beginPath(); ctx.arc(x, y - 50, 20, 0, 7); ctx.fill();
        const cols = ['#ffd43b', '#4dabf7', '#ff8787', '#69db7c', '#da77f2'];
        for (let k = 0; k < 9; k++) { ctx.fillStyle = cols[k % 5]; ctx.beginPath(); ctx.arc(x - 12 + (k % 3) * 12, y - 58 + Math.floor(k / 3) * 9, 5, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#222'; ctx.fillRect(x - 6, y - 20, 12, 8);
        text(ctx, p.text, x, y + 14, 11);
        break;
      }
      case 'board': {
        ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 26, y - 10, 5, 12); ctx.fillRect(x + 21, y - 10, 5, 12);
        ctx.fillStyle = '#a8794a'; ctx.fillRect(x - 32, y - 66, 64, 58);
        ZZAL.drawRect(ctx, zkey(p.key), x - 26, y - 60, 52, 46);
        text(ctx, p.text, x, y + 14, 11);
        break;
      }
      case 'booth': {
        ctx.fillStyle = '#9fd38b'; ctx.fillRect(x - 40, y - 76, 80, 50);
        const arr = ZZAL.poolUse('alti');
        for (let k = 0; k < Math.min(2, arr.length); k++) ZZAL.drawRect(ctx, arr[(k + Math.floor(time / 4)) % arr.length], x - 36 + k * 38, y - 72, 34, 42);
        ctx.fillStyle = '#f3f3f3'; ctx.fillRect(x - 44, y - 26, 88, 22);
        ctx.fillStyle = '#2b8a3e'; ctx.fillRect(x - 44, y - 26, 88, 5);
        text(ctx, p.text, x, y + 12, 11);
        break;
      }
      case 'busstop': {
        ctx.fillStyle = '#2f3542'; ctx.fillRect(x - 52, y - 70, 104, 8);
        ctx.fillStyle = 'rgba(170,210,240,.5)'; ctx.fillRect(x - 48, y - 62, 96, 40);
        ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 36, y - 22, 72, 8);
        ctx.fillStyle = '#1e5bc6'; ctx.fillRect(x + 56, y - 74, 30, 22); ctx.fillStyle = '#ccc'; ctx.fillRect(x + 69, y - 52, 4, 52);
        text(ctx, p.text, x, y - 76, 13, '#fff', '#1e5bc6');
        break;
      }
      case 'sign': {
        ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 3, y - 30, 6, 30);
        text(ctx, p.text, x, y - 32, 12, '#fff', 'rgba(90,60,30,.92)');
        break;
      }
      case 'standee': {
        ZZAL.drawRect(ctx, 'ending', x - 22, y - 96, 44, 96);
        break;
      }
    }
  }

  // ---------- 미니맵 ----------
  function buildMinimap() {
    minimap = document.createElement('canvas');
    minimap.width = minimap.height = N;
    const g = minimap.getContext('2d');
    const im = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const n = parseInt(COL[tiles[i]].slice(1), 16);
      im.data[i * 4] = (n >> 16) & 255; im.data[i * 4 + 1] = (n >> 8) & 255; im.data[i * 4 + 2] = n & 255; im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.fillStyle = 'rgba(60,40,30,.7)';
    for (const p of props) if (p.type === 'house' || p.type === 'castle' || p.type === 'tower' || p.type === 'lab') g.fillRect(Math.floor(p.x / T) - 2, Math.floor(p.y / T) - 3, 4, 3);
  }

  return {
    T, N, G, REGIONS, BY_ID, WILD, gen, tileAt, regionAt, blocked, propsIn, drawGround, drawProp, addProp,
    randomPoint, spots, hash, rng, text, get minimap() { return minimap; }, get props() { return props; },
  };
})();

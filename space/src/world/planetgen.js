// Planet descriptions and the terrain height function.
// Everything here is plain data + math so the terrain workers can run the exact same code
// the main thread uses for collision and placement.
import { Noise3, mulberry32, hash3 } from '../core/noise.js';

// ---------- cube-sphere mapping ----------
// Each face: n = outward normal, r = right, u = up; r x u = n so grid triangles wind CCW from outside.
export const FACES = [
  { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0] },
  { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0] },
  { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1] },
  { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1] },
  { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0] },
  { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0] },
];

// face (u,v in [-1,1]) -> unit sphere direction, written into out[0..2]
export function cubeToSphere(face, u, v, out) {
  const F = FACES[face];
  const x = F.n[0] + u * F.r[0] + v * F.u[0];
  const y = F.n[1] + u * F.r[1] + v * F.u[1];
  const z = F.n[2] + u * F.r[2] + v * F.u[2];
  const x2 = x * x, y2 = y * y, z2 = z * z;
  const sx = x * Math.sqrt(Math.max(0, 1 - y2 / 2 - z2 / 2 + (y2 * z2) / 3));
  const sy = y * Math.sqrt(Math.max(0, 1 - z2 / 2 - x2 / 2 + (z2 * x2) / 3));
  const sz = z * Math.sqrt(Math.max(0, 1 - x2 / 2 - y2 / 2 + (x2 * y2) / 3));
  const l = Math.hypot(sx, sy, sz);
  out[0] = sx / l; out[1] = sy / l; out[2] = sz / l;
  return out;
}

// ---------- colour helpers ----------
function s2l(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function hexLin(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  return [s2l((v >> 16) & 255), s2l((v >> 8) & 255), s2l(v & 255)];
}
function jitterCol(c, rnd, amt) {
  const k = 1 + (rnd() - 0.5) * amt;
  return [c[0] * (k + (rnd() - 0.5) * amt * 0.5), c[1] * k, c[2] * (k + (rnd() - 0.5) * amt * 0.5)];
}
function mixCol(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// ---------- planet archetypes ----------
export const TYPE_INFO = {
  temperate: { label: '온대 행성', desc: '바다와 숲, 눈 덮인 산맥이 있는 온화한 세계' },
  lush: { label: '밀림 행성', desc: '덥고 습한 공기, 섬마다 빽빽한 숲' },
  arid: { label: '사막 행성', desc: '붉은 사암 협곡과 끝없는 모래 언덕' },
  frozen: { label: '빙결 행성', desc: '얼어붙은 바다와 날카로운 빙하 봉우리' },
  volcanic: { label: '화산 행성', desc: '현무암 평원 사이로 용암이 흐르는 세계' },
  barren: { label: '불모 위성', desc: '대기가 없는 크레이터 투성이 암석 천체' },
  toxic: { label: '유독 행성', desc: '황록색 하늘 아래 낯선 생태계와 산성 바다' },
};

const EARTH_BR = [5.802e-6, 13.558e-6, 33.1e-6];
const EARTH_O3 = [0.65e-6, 1.881e-6, 0.085e-6];

const ARCH = {
  temperate: {
    radius: [165e3, 215e3], temp: 25, gravity: 1,
    pal: { rockA: '#6d655c', rockB: '#8f877c', soil: '#4e3d2c', grassDry: '#7f7a3c', grassLush: '#3b5221', sand: '#bfae86', snow: '#eef2f6', leaf: '#3a5420', leaf2: '#56702a', bark: '#4a3b2e', waterDeep: '#06202c', waterShallow: '#1b6866', flower: '#d8d0c0' },
    atmo: { r: 1, m: 4.5e-6, mAbs: [0.4e-6, 0.4e-6, 0.4e-6], g: 0.78, ozone: 1 },
    clouds: { cov: 0.5, dens: 1, col: '#ffffff' },
    sea: 'water',
    t: { contAmp: 1700, contScale: 75e3, contBias: 0.08, mtnAmp: 3000, mtnScale: 15e3, mtnMask: 0.05, hillAmp: 200, hillScale: 2600, detailAmp: 14, erosion: 1.2 },
    veg: { tree: 1, grass: 1, bush: 1, treeKinds: ['broad', 'conifer'] },
  },
  lush: {
    radius: [150e3, 200e3], temp: 33, gravity: 1,
    pal: { rockA: '#56504a', rockB: '#6d665c', soil: '#3c2c1f', grassDry: '#5f7a2c', grassLush: '#2b5a1a', sand: '#dccca2', snow: '#eef2f6', leaf: '#2a5218', leaf2: '#3f6d1f', bark: '#3d3127', waterDeep: '#03222a', waterShallow: '#178a80', flower: '#e05a7a' },
    atmo: { r: 1, m: 9e-6, mAbs: [0.6e-6, 0.6e-6, 0.6e-6], g: 0.76, ozone: 1 },
    clouds: { cov: 0.6, dens: 1.15, col: '#ffffff' },
    sea: 'water',
    t: { contAmp: 1300, contScale: 45e3, contBias: -0.12, mtnAmp: 1700, mtnScale: 9e3, mtnMask: 0.2, hillAmp: 260, hillScale: 2200, detailAmp: 10, erosion: 1.5, spireAmp: 0 },
    veg: { tree: 1.4, grass: 1.2, bush: 1.4, treeKinds: ['broad', 'palm'] },
  },
  arid: {
    radius: [140e3, 200e3], temp: 46, gravity: 0.95,
    pal: { rockA: '#8a4f33', rockB: '#b27a52', soil: '#9b6440', grassDry: '#8e7a48', grassLush: '#6b6a38', sand: '#cf9560', snow: '#f2e8de', leaf: '#5d6a30', leaf2: '#7a7a3a', bark: '#5a4632', waterDeep: '#000000', waterShallow: '#000000', flower: '#e0b040' },
    atmo: { r: 0.45, m: 14e-6, mAbs: [1.2e-6, 4.5e-6, 11e-6], g: 0.7, ozone: 0 },
    clouds: { cov: 0.06, dens: 0.6, col: '#f2dcc4' },
    sea: null,
    t: { contAmp: 700, contScale: 60e3, contBias: 0, mtnAmp: 1100, mtnScale: 11e3, mtnMask: 0.25, hillAmp: 120, hillScale: 3000, detailAmp: 8, erosion: 2.2, duneAmp: 24, duneScale: 260, terraceAmp: 900, terraceScale: 9e3, terraceStep: 90, canyonAmp: 380, canyonScale: 26e3 },
    veg: { tree: 0.06, grass: 0.12, bush: 0.35, treeKinds: ['dead'] },
  },
  frozen: {
    radius: [130e3, 190e3], temp: -38, gravity: 1,
    pal: { rockA: '#4a535c', rockB: '#6c7580', soil: '#565b62', grassDry: '#6a6c60', grassLush: '#4f5a4a', sand: '#b9c2ca', snow: '#eaf0f7', leaf: '#3b4a3e', leaf2: '#4b5a4b', bark: '#3a3a3a', waterDeep: '#0a2233', waterShallow: '#89b8cf', flower: '#c0d8f0' },
    atmo: { r: 0.75, m: 2.5e-6, mAbs: [0.2e-6, 0.2e-6, 0.2e-6], g: 0.8, ozone: 0.6 },
    clouds: { cov: 0.4, dens: 0.8, col: '#ffffff' },
    sea: 'ice',
    t: { contAmp: 1400, contScale: 70e3, contBias: 0.05, mtnAmp: 3600, mtnScale: 13e3, mtnMask: -0.05, hillAmp: 140, hillScale: 3000, detailAmp: 9, erosion: 0.8, craterAmp: 0 },
    veg: { tree: 0.18, grass: 0, bush: 0.15, treeKinds: ['conifer'] },
  },
  volcanic: {
    radius: [120e3, 175e3], temp: 68, gravity: 1.05,
    pal: { rockA: '#262220', rockB: '#3d3633', soil: '#332b27', grassDry: '#4a4038', grassLush: '#3b352f', sand: '#4b4440', snow: '#8a8480', leaf: '#3a2a22', leaf2: '#4a3a30', bark: '#241e1a', waterDeep: '#ff3a00', waterShallow: '#ffb050', flower: '#ff7a30' },
    atmo: { r: 0.6, m: 22e-6, mAbs: [3e-6, 7e-6, 14e-6], g: 0.72, ozone: 0 },
    clouds: { cov: 0.35, dens: 0.9, col: '#6d625a' },
    sea: 'lava',
    t: { contAmp: 900, contScale: 40e3, contBias: 0.12, mtnAmp: 2600, mtnScale: 10e3, mtnMask: 0, hillAmp: 180, hillScale: 2000, detailAmp: 22, erosion: 0.6, craterAmp: 0.35 },
    veg: { tree: 0, grass: 0, bush: 0.05, treeKinds: [] },
  },
  barren: {
    radius: [70e3, 120e3], temp: -25, gravity: 0.55,
    pal: { rockA: '#5e5a56', rockB: '#7d7873', soil: '#6c6863', grassDry: '#6c6863', grassLush: '#6c6863', sand: '#8a857e', snow: '#c8c4c0', leaf: '#555', leaf2: '#666', bark: '#444', waterDeep: '#000000', waterShallow: '#000000', flower: '#888' },
    atmo: null,
    clouds: null,
    sea: null,
    t: { contAmp: 900, contScale: 35e3, contBias: 0, mtnAmp: 900, mtnScale: 9e3, mtnMask: 0.3, hillAmp: 90, hillScale: 2400, detailAmp: 6, erosion: 0.5, craterAmp: 1 },
    veg: { tree: 0, grass: 0, bush: 0, treeKinds: [] },
  },
  toxic: {
    radius: [150e3, 205e3], temp: 24, gravity: 0.9,
    pal: { rockA: '#4d5546', rockB: '#6b7258', soil: '#3d3a26', grassDry: '#8a8a2a', grassLush: '#5a6e1e', sand: '#a8a070', snow: '#e0e6d0', leaf: '#245e5a', leaf2: '#7a2f62', bark: '#2c2a2e', waterDeep: '#1e2a06', waterShallow: '#6d8a14', flower: '#e040c0' },
    atmo: { r: 0.9, m: 11e-6, mAbs: [0.5e-6, 0.8e-6, 4.5e-6], g: 0.75, ozone: 0, tint: [1.35, 1.12, 0.38] },
    clouds: { cov: 0.42, dens: 0.9, col: '#e8eab8' },
    sea: 'water',
    t: { contAmp: 1500, contScale: 60e3, contBias: 0.1, mtnAmp: 2200, mtnScale: 12e3, mtnMask: 0.1, hillAmp: 220, hillScale: 2500, detailAmp: 13, erosion: 1.3, spireAmp: 420, spireScale: 1400 },
    veg: { tree: 0.9, grass: 0.8, bush: 1.1, treeKinds: ['alien', 'broad'] },
  },
};

// Build a full, serialisable planet description.
export function makePlanetParams(seed, type, opts = {}) {
  const A = ARCH[type];
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const radius = opts.radius || A.radius[0] + (A.radius[1] - A.radius[0]) * rnd();
  const k = (radius / 200e3);
  const pal = {};
  for (const key in A.pal) pal[key] = jitterCol(hexLin(A.pal[key]), rnd, key === 'waterDeep' || key === 'waterShallow' ? 0.08 : 0.16);
  // Alien hue shift for a little variety between worlds of the same type
  if (type === 'toxic' && rnd() < 0.5) { pal.leaf = hexLin('#6b2a72'); pal.grassLush = hexLin('#4d3a66'); pal.grassDry = hexLin('#7a5a6a'); }
  if (type === 'lush' && rnd() < 0.3) { pal.leaf = mixCol(pal.leaf, hexLin('#5a6a12'), 0.5); }

  const t = {};
  for (const key in A.t) {
    const v = A.t[key];
    t[key] = typeof v === 'number' && !/Scale$/.test(key) ? v * (0.8 + rnd() * 0.4) : (typeof v === 'number' ? v * (0.85 + rnd() * 0.3) : v);
  }
  t.contBias = A.t.contBias + (rnd() - 0.5) * 0.12;
  t.mtnMask = (A.t.mtnMask || 0) + (rnd() - 0.5) * 0.2;
  t.windDir = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];

  let atmo = null;
  if (A.atmo) {
    const Hr = radius * 0.019, Hm = radius * 0.0048;
    const kr = 8000 / Hr, km = 1200 / Hm;
    const tint = A.atmo.tint || [1, 1, 1];
    const density = 0.75 + rnd() * 0.5;
    atmo = {
      height: radius * 0.1,
      Hr, Hm,
      betaR: EARTH_BR.map((b, i) => b * kr * A.atmo.r * tint[i] * density),
      betaM: [A.atmo.m * km * density, A.atmo.m * km * density, A.atmo.m * km * density],
      mieAbs: A.atmo.mAbs.map(b => b * km * density),
      betaO: EARTH_O3.map(b => b * kr * A.atmo.ozone * density),
      mieG: A.atmo.g,
      density,
    };
  }
  let clouds = null;
  if (A.clouds) {
    clouds = {
      coverage: Math.min(0.8, A.clouds.cov * (0.75 + rnd() * 0.5)),
      density: A.clouds.dens,
      color: hexLin(A.clouds.col),
      base: radius * 0.012,
      thick: radius * 0.011,
      scale: 1, windSpeed: 4 + rnd() * 8,
    };
  }
  const veg = { ...A.veg, tree: A.veg.tree * (0.7 + rnd() * 0.6), bush: A.veg.bush * (0.7 + rnd() * 0.6) };
  return {
    seed, type, radius,
    gravity: 9.81 * A.gravity * Math.sqrt(k) * (0.9 + rnd() * 0.2),
    temp: A.temp + (rnd() - 0.5) * 14,
    sea: A.sea, seaLevel: 0,
    pal, t, atmo, clouds, veg,
    resources: resourceTable(type),
  };
}

function resourceTable(type) {
  // relative abundance of mineable scatter by type
  switch (type) {
    case 'arid': return { iron: 1.4, crystal: 0.5 };
    case 'frozen': return { iron: 0.6, crystal: 1.6 };
    case 'volcanic': return { iron: 1.8, crystal: 0.9 };
    case 'barren': return { iron: 1.2, crystal: 1.2 };
    case 'toxic': return { iron: 0.8, crystal: 1.0 };
    default: return { iron: 0.8, crystal: 0.6 };
  }
}

// ---------- height sampler ----------
const ROT = [ // fixed per-octave rotation to break lattice alignment
  0.00, 0.80, 0.60,
  -0.80, 0.36, -0.48,
  -0.60, -0.48, 0.64,
];

export function createHeightSampler(P) {
  const s = P.seed >>> 0;
  const nWarp = new Noise3(s + 11), nCont = new Noise3(s + 23), nMtn = new Noise3(s + 37), nMask = new Noise3(s + 41);
  const nHill = new Noise3(s + 53), nDet = new Noise3(s + 67), nMoist = new Noise3(s + 79), nDune = new Noise3(s + 83);
  const nTer = new Noise3(s + 97), nCan = new Noise3(s + 101), nSpire = new Noise3(s + 113);
  const T = P.t;
  const R = P.radius;
  const D = [0, 0, 0];
  const wd = T.windDir || [1, 0, 0];
  const wl = Math.hypot(wd[0], wd[1], wd[2]) || 1;
  const wdx = wd[0] / wl, wdy = wd[1] / wl, wdz = wd[2] / wl;

  // fbm over coordinates already divided by base scale; maxF limits octaves for coarse meshes
  function fbm(n, x, y, z, oct, maxF) {
    let sum = 0, a = 0.5, f = 1;
    for (let o = 0; o < oct; o++) {
      if (f > maxF * 2) break;
      const w = f > maxF ? 2 - f / maxF : 1;
      sum += a * w * n.noise(x * f + o * 17.13, y * f - o * 9.71, z * f + o * 3.37);
      a *= 0.5; f *= 2.03;
      const nx = ROT[0] * x + ROT[1] * y + ROT[2] * z;
      const ny = ROT[3] * x + ROT[4] * y + ROT[5] * z;
      const nz = ROT[6] * x + ROT[7] * y + ROT[8] * z;
      x = nx; y = ny; z = nz;
    }
    return sum;
  }

  // IQ-style derivative-damped fbm: gives eroded-looking ridges and valleys
  function eroded(n, x, y, z, ux, uy, uz, oct, maxF, k) {
    let a = 0, b = 0.5, f = 1, gx = 0, gy = 0, gz = 0;
    for (let o = 0; o < oct; o++) {
      if (f > maxF * 2) break;
      const w = f > maxF ? 2 - f / maxF : 1;
      const v = n.noise(x * f + o * 7.1, y * f + o * 3.3, z * f - o * 5.9, D);
      const dd = D[0] * ux + D[1] * uy + D[2] * uz;
      gx += D[0] - dd * ux; gy += D[1] - dd * uy; gz += D[2] - dd * uz;
      a += w * b * v / (1 + k * (gx * gx + gy * gy + gz * gz));
      b *= 0.5; f *= 2.03;
    }
    return a;
  }

  function ridged(n, x, y, z, oct, maxF) {
    let sum = 0, a = 0.5, f = 1, prev = 1;
    for (let o = 0; o < oct; o++) {
      if (f > maxF * 2) break;
      const w = f > maxF ? 2 - f / maxF : 1;
      let v = 1 - Math.abs(n.noise(x * f, y * f, z * f));
      v *= v;
      sum += v * a * prev * w;
      prev = Math.min(1, v * 1.6);
      a *= 0.5; f *= 2.03;
    }
    return sum;
  }

  function craters(x, y, z, scale, amp) {
    // x,y,z in metres. Worley-style search for crater centres in 3D cells.
    const qx = x / scale, qy = y / scale, qz = z / scale;
    const cx = Math.floor(qx), cy = Math.floor(qy), cz = Math.floor(qz);
    let h = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const X = cx + i, Y = cy + j, Z = cz + k;
      const r0 = hash3(X, Y, Z, s);
      if (r0 > 0.55) continue;
      const px = X + hash3(X, Y, Z, s + 1), py = Y + hash3(X, Y, Z, s + 2), pz = Z + hash3(X, Y, Z, s + 3);
      const rad = 0.12 + 0.3 * hash3(X, Y, Z, s + 4);
      const dx = qx - px, dy = qy - py, dz = qz - pz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / rad;
      if (d > 2.2) continue;
      // bowl + raised rim + soft ejecta falloff
      const bowl = d < 1 ? (d * d - 1) * 0.9 : 0;
      const rim = d < 1 ? Math.pow(d, 6) * 0.35 : 0.35 * Math.exp(-(d - 1) * (d - 1) * 6);
      h += (bowl + rim) * rad * amp;
    }
    return h;
  }

  const sampler = {
    moist: 0, temp: 0,
    // dir must be a unit vector. minWL: smallest wavelength (m) worth evaluating.
    height(dx, dy, dz, minWL = 1) {
      const px = dx * R, py = dy * R, pz = dz * R;
      // domain warp (km scale)
      const ws = 1 / 22000;
      const w1 = nWarp.noise(px * ws, py * ws, pz * ws, D);
      const wx = D[0], wy = D[1], wz = D[2];
      const warpAmp = 2600;
      const qx = px + wx * warpAmp + w1 * 300, qy = py + wy * warpAmp, qz = pz + wz * warpAmp;

      // continents
      const cs = 1 / T.contScale;
      const cont = fbm(nCont, qx * cs, qy * cs, qz * cs, 6, T.contScale / (2 * minWL)) * 1.6 + T.contBias;
      let h = cont * T.contAmp;
      const land = P.sea ? smooth(-0.04, 0.22, cont) : 1;

      // mountain ranges (masked)
      if (T.mtnAmp) {
        const ms = 1 / (T.mtnScale * 3.2);
        const mask = smooth(T.mtnMask, T.mtnMask + 0.5, fbm(nMask, qx * ms, qy * ms, qz * ms, 3, 1e9) * 1.5) * land;
        if (mask > 0.002) {
          const s2 = 1 / T.mtnScale;
          const maxF = T.mtnScale / (2 * minWL);
          const e = eroded(nMtn, qx * s2, qy * s2, qz * s2, dx, dy, dz, 11, maxF, T.erosion || 1);
          const r = ridged(nMtn, qx * s2 * 0.7 + 3.1, qy * s2 * 0.7, qz * s2 * 0.7, 6, maxF * 0.7);
          let m = Math.max(0, e * 0.9 + 0.35) * 0.65 + r * 0.55;
          m = m * m;
          h += mask * m * T.mtnAmp;
        }
      }
      // hills
      const hs = 1 / T.hillScale;
      h += fbm(nHill, qx * hs, qy * hs, qz * hs, 5, T.hillScale / (2 * minWL)) * T.hillAmp * (0.35 + 0.65 * land);

      // mesas / terraces
      if (T.terraceAmp) {
        const ts = 1 / T.terraceScale;
        let tv = fbm(nTer, px * ts, py * ts, pz * ts, 4, 1e9);
        tv = Math.max(0, tv + 0.1) * T.terraceAmp;
        const st = T.terraceStep;
        const k = tv / st, fl = Math.floor(k), fr = k - fl;
        h += (fl + smooth(0.78, 0.98, fr)) * st * 0.9 + tv * 0.1;
      }
      // canyons
      if (T.canyonAmp) {
        const cs2 = 1 / T.canyonScale;
        const c = 1 - Math.abs(fbm(nCan, qx * cs2, qy * cs2, qz * cs2, 4, T.canyonScale / (2 * minWL)));
        h -= smooth(0.86, 0.975, c) * T.canyonAmp;
      }
      // dunes: asymmetric ridges perpendicular to the prevailing wind
      if (T.duneAmp) {
        const dsc = T.duneScale;
        const field = smooth(-0.1, 0.4, fbm(nDune, px / 18000, py / 18000, pz / 18000, 3, 1e9));
        if (field > 0.01 && minWL < dsc * 0.5) {
          const along = (px * wdx + py * wdy + pz * wdz) / dsc + fbm(nDune, px / (dsc * 7), py / (dsc * 7), pz / (dsc * 7), 3, 1e9) * 2.2;
          const fr = along - Math.floor(along);
          let dv = fr < 0.72 ? fr / 0.72 : (1 - fr) / 0.28;
          dv = dv * dv * (3 - 2 * dv);
          const cross = 0.6 + 0.4 * nDune.noise(px / (dsc * 2.3), py / (dsc * 2.3), pz / (dsc * 2.3));
          h += dv * cross * field * T.duneAmp;
        }
      }
      // alien spires
      if (T.spireAmp) {
        const ss = 1 / T.spireScale;
        const sv = fbm(nSpire, px * ss, py * ss, pz * ss, 3, T.spireScale / (2 * minWL));
        if (sv > 0.28) { const k = (sv - 0.28) / 0.3; h += Math.pow(Math.min(k, 1.4), 1.6) * T.spireAmp * land; }
      }
      // craters
      if (T.craterAmp) {
        h += craters(px, py, pz, 14000, 2400 * T.craterAmp);
        if (minWL < 600) h += craters(px + 999, py, pz, 3600, 1300 * T.craterAmp);
        if (minWL < 150) h += craters(px, py + 777, pz, 900, 700 * T.craterAmp);
      }
      // fine detail
      const ds = 1 / 240;
      h += fbm(nDet, px * ds, py * ds, pz * ds, 7, 240 / (2 * minWL)) * T.detailAmp * (0.5 + 0.5 * land);

      // frozen seas become flat ice sheets
      if (P.sea === 'ice' && h < 0) h = -1.2 + h * 0.004;

      // climate
      const ms2 = 1 / 26000;
      const lat = Math.abs(dy);
      this.moist = clamp01(0.55 + 0.55 * fbm(nMoist, px * ms2, py * ms2, pz * ms2, 4, 1e9) - lat * 0.25);
      this.temp = P.temp - 36 * Math.pow(lat, 1.7) - Math.max(0, h) * 0.0068;
      return h;
    },
  };
  return sampler;
}

export function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

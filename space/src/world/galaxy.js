// Galaxy and star-system generation. Stars live in a deterministic, sector-hashed volume
// (units: light years). A system expands into a star plus planets/moons in metres.
import * as THREE from 'three';
import { mulberry32, hashInts } from '../core/noise.js';
import { makePlanetParams } from './planetgen.js';

export const GALAXY_SEED = 0x5eed;
const SECTOR = 16; // ly

const SYL_A = ['Ka', 'Ve', 'Or', 'Ithe', 'Sa', 'Lu', 'Mi', 'Do', 'Tha', 'Ae', 'Ny', 'Ze', 'Qua', 'Ru', 'Pel', 'So', 'Ha', 'Xe', 'Ul', 'Eo'];
const SYL_B = ['ran', 'los', 'thir', 'mae', 'du', 'vin', 'kar', 'sel', 'nor', 'quil', 'te', 'ros', 'phe', 'lan', 'dra', 'mis', 'cor', 'bel'];
const SYL_C = ['is', 'a', 'on', 'ae', 'us', 'ix', 'or', 'en', 'ia', 'um', ''];
function makeName(r) {
  let n = SYL_A[(r() * SYL_A.length) | 0] + SYL_B[(r() * SYL_B.length) | 0];
  if (r() < 0.6) n += SYL_C[(r() * SYL_C.length) | 0];
  return n;
}
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

// spectral classes: [label, temperature K, probability weight, radius factor, korean]
const CLASSES = [
  ['M', 3300, 0.32, 0.6, '적색 왜성'],
  ['K', 4500, 0.26, 0.85, '주황색 왜성'],
  ['G', 5800, 0.22, 1.0, '황색 왜성'],
  ['F', 6800, 0.12, 1.2, '황백색 항성'],
  ['A', 8800, 0.06, 1.6, '백색 항성'],
  ['B', 15000, 0.02, 2.4, '청백색 거성'],
];

// approximate black-body colour (linear sRGB, normalised to max 1)
export function blackbody(T) {
  const t = T / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); b = 255; }
  const c = [r, g, b].map((v) => Math.min(255, Math.max(0, v)) / 255).map((c) => Math.pow(c, 2.2));
  const m = Math.max(...c);
  return c.map((v) => v / m);
}

function starAt(sx, sy, sz, i) {
  const h = hashInts(GALAXY_SEED, sx, sy, sz, i);
  const r = mulberry32(h);
  const pos = new THREE.Vector3((sx + r()) * SECTOR, (sy + r()) * SECTOR * 0.35, (sz + r()) * SECTOR);
  let w = r(), cls = CLASSES[0];
  for (const c of CLASSES) { if (w < c[2]) { cls = c; break; } w -= c[2]; }
  return { id: `${sx},${sy},${sz},${i}`, seed: h, pos, cls: cls[0], temp: cls[1] * (0.9 + r() * 0.2), rf: cls[3], clsName: cls[4], name: makeName(r) };
}

export function starsNear(center, radius) {
  const out = [];
  const s0 = center.clone().multiplyScalar(1 / SECTOR);
  const rs = Math.ceil(radius / SECTOR);
  for (let x = Math.floor(s0.x) - rs; x <= Math.floor(s0.x) + rs; x++)
    for (let y = Math.floor(s0.y / 0.35) - 1; y <= Math.floor(s0.y / 0.35) + 1; y++)
      for (let z = Math.floor(s0.z) - rs; z <= Math.floor(s0.z) + rs; z++) {
        const n = (hashInts(GALAXY_SEED, x, y, z) % 4) + 1;
        for (let i = 0; i < n; i++) {
          const s = starAt(x, y, z, i);
          if (s.pos.distanceTo(center) <= radius) out.push(s);
        }
      }
  return out;
}

export function starById(id) {
  const [x, y, z, i] = id.split(',').map(Number);
  return starAt(x, y, z, i);
}

export const HOME_STAR = { id: 'home', seed: 0x51ab1e, pos: new THREE.Vector3(8, 0.5, 8), cls: 'G', temp: 5750, rf: 1, clsName: '황색 왜성', name: 'Selvaran' };

// Build a full system description (positions in metres, star at origin)
export function buildSystem(star) {
  const r = mulberry32(star.seed ^ 0xa5a5a5);
  const isHome = star.id === 'home';
  const color = blackbody(star.temp);
  const sys = {
    star: { ...star, color, radius: 4.5e5 * star.rf * (0.9 + r() * 0.2) },
    planets: [],
  };
  let count = isHome ? 4 : 2 + Math.floor(r() * 4);
  let orbit = 2.4e7 + r() * 1.2e7;
  const order = [];
  for (let i = 0; i < count; i++) {
    const zone = (i + 0.5) / count; // 0 inner .. 1 outer
    let type;
    const x = r();
    if (zone < 0.3) type = x < 0.45 ? 'volcanic' : x < 0.8 ? 'arid' : 'barren';
    else if (zone < 0.7) type = x < 0.38 ? 'temperate' : x < 0.58 ? 'lush' : x < 0.78 ? 'toxic' : x < 0.9 ? 'arid' : 'barren';
    else type = x < 0.6 ? 'frozen' : x < 0.85 ? 'barren' : 'toxic';
    order.push(type);
  }
  if (isHome) { order[0] = 'arid'; order[1] = 'temperate'; order[2] = 'frozen'; order[3] = 'toxic'; }
  for (let i = 0; i < count; i++) {
    const type = order[i];
    const seed = hashInts(star.seed, i, 77);
    const params = makePlanetParams(seed, type);
    const ang = r() * Math.PI * 2;
    const pos = new THREE.Vector3(Math.cos(ang) * orbit, (r() - 0.5) * orbit * 0.04, Math.sin(ang) * orbit);
    const axis = new THREE.Vector3((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5).normalize();
    const desc = {
      id: `${star.id}#${i}`, name: `${star.name} ${ROMAN[i]}`, params, pos, axis,
      period: (16 + r() * 22) * 60, phase: r() * Math.PI * 2, index: i,
    };
    sys.planets.push(desc);
    // occasional moon
    if (r() < (isHome && i === 1 ? 1 : 0.35)) {
      const mseed = hashInts(star.seed, i, 99);
      const mt = isHome ? 'barren' : (r() < 0.7 ? 'barren' : 'frozen');
      const mp = makePlanetParams(mseed, mt, { radius: 55e3 + r() * 35e3 });
      const md = params.radius * (6 + r() * 4);
      const ma = r() * Math.PI * 2;
      const mpos = pos.clone().add(new THREE.Vector3(Math.cos(ma) * md, (r() - 0.5) * md * 0.2, Math.sin(ma) * md));
      sys.planets.push({ id: `${star.id}#${i}m`, name: `${star.name} ${ROMAN[i]}-a`, params: mp, pos: mpos, axis: new THREE.Vector3(0, 1, 0.2).normalize(), period: (20 + r() * 30) * 60, phase: r() * 6, index: i, moonOf: desc.id });
    }
    orbit *= 1.55 + r() * 0.5;
  }
  if (isHome) {
    // pick a pleasant start: temperate world
    sys.start = sys.planets.find((p) => p.params.type === 'temperate').id;
  }
  return sys;
}

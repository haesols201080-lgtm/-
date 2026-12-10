// Instanced flora, rocks, minerals and grass. Placements come from the terrain workers per
// quadtree node; this module turns them into LOD'd InstancedMeshes anchored near the camera
// (for float precision), answers mining ray casts and provides collision circles.
import * as THREE from 'three';
import { Noise3, mulberry32 } from '../core/noise.js';
import { patchLit } from '../render/materials.js';

export const ST = { BROAD: 0, CONIFER: 1, PALM: 2, ALIEN: 3, DEAD: 4, BOULDER: 5, IRON: 6, CRYSTAL: 7, BUSH: 8, PEBBLE: 9, PLANT: 10, GRASS: 11 };

// gameplay info per type
export const KINDS = {
  [ST.BROAD]: { name: '활엽수', res: 'carbon', amt: [18, 30], hp: 2.2, hitR: 0.9, hitH: 7, col: 0.32 },
  [ST.CONIFER]: { name: '침엽수', res: 'carbon', amt: [18, 30], hp: 2.4, hitR: 0.8, hitH: 9, col: 0.3 },
  [ST.PALM]: { name: '야자수', res: 'carbon', amt: [14, 24], hp: 2, hitR: 0.6, hitH: 8, col: 0.25 },
  [ST.ALIEN]: { name: '구근수', res: 'carbon', amt: [20, 34], hp: 2.4, hitR: 0.8, hitH: 7, col: 0.32 },
  [ST.DEAD]: { name: '고사목', res: 'carbon', amt: [8, 16], hp: 1.4, hitR: 0.6, hitH: 5, col: 0.25 },
  [ST.BOULDER]: { name: '암석', res: 'silicon', amt: [20, 40], hp: 3, hitR: 1.05, hitH: 0, col: 0.95 },
  [ST.IRON]: { name: '철광맥', res: 'iron', amt: [35, 60], hp: 3.4, hitR: 1.25, hitH: 0, col: 1.1 },
  [ST.CRYSTAL]: { name: '중수소 결정', res: 'deut', amt: [22, 40], hp: 2.6, hitR: 1.1, hitH: 0, col: 0.7 },
  [ST.BUSH]: { name: '덤불', res: 'carbon', amt: [5, 10], hp: 0.7, hitR: 0.8, hitH: 0, col: 0 },
  [ST.PEBBLE]: { name: '돌', res: 'silicon', amt: [3, 7], hp: 0.5, hitR: 0.9, hitH: 0, col: 0 },
  [ST.PLANT]: { name: '양치식물', res: 'carbon', amt: [4, 8], hp: 0.5, hitR: 0.7, hitH: 0, col: 0 },
};

// ---------------- geometry helpers ----------------
class GB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; this.c = []; this.r = []; }
  get vc() { return this.p.length / 3; }
  v(p, n, u, v, c = 1, rv = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c); this.r.push(rv); }
  tri(a, b, c) { this.i.push(a, b, c); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aShade', new THREE.Float32BufferAttribute(this.c, 1));
    g.setAttribute('aVar', new THREE.Float32BufferAttribute(this.r, 1));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();

// tapered tube along a polyline
function tube(gb, pts, radii, seg, vScale = 1) {
  const base = gb.vc;
  let T = new THREE.Vector3(), N = new THREE.Vector3(), Bn = new THREE.Vector3();
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t = (i < pts.length - 1 ? _v.subVectors(pts[i + 1], p) : _v.subVectors(p, pts[i - 1])).normalize().clone();
    if (i === 0) { N.set(1, 0, 0); if (Math.abs(t.x) > 0.9) N.set(0, 0, 1); N.sub(_w.copy(t).multiplyScalar(N.dot(t))).normalize(); }
    else { N.sub(_w.copy(t).multiplyScalar(N.dot(t))).normalize(); }
    T = t; Bn.crossVectors(T, N);
    if (i > 0) len += p.distanceTo(pts[i - 1]);
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const nx = N.x * Math.cos(a) + Bn.x * Math.sin(a), ny = N.y * Math.cos(a) + Bn.y * Math.sin(a), nz = N.z * Math.cos(a) + Bn.z * Math.sin(a);
      _q.set(nx, ny, nz);
      gb.v(_w.set(p.x + nx * radii[i], p.y + ny * radii[i], p.z + nz * radii[i]), _q, s / seg * Math.max(1, Math.round(radii[0] * 8)), len * vScale / Math.max(0.15, radii[0] * 6.28), 1);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < seg; s++) {
    const a = base + i * (seg + 1) + s, b = a + seg + 1;
    gb.tri(a, b, a + 1); gb.tri(a + 1, b, b + 1);
  }
}

// a leaf card centred at c spanning axes a (half width) and b (half height); normal n for lighting
function card(gb, c, a, b, n, shade = 1, uv = [0, 0, 1, 1]) {
  const k = gb.vc;
  gb.v(_w.set(c.x - a.x - b.x, c.y - a.y - b.y, c.z - a.z - b.z), n, uv[0], uv[1], shade);
  gb.v(_w.set(c.x + a.x - b.x, c.y + a.y - b.y, c.z + a.z - b.z), n, uv[2], uv[1], shade);
  gb.v(_w.set(c.x + a.x + b.x, c.y + a.y + b.y, c.z + a.z + b.z), n, uv[2], uv[3], shade);
  gb.v(_w.set(c.x - a.x + b.x, c.y - a.y + b.y, c.z - a.z + b.z), n, uv[0], uv[3], shade);
  gb.tri(k, k + 1, k + 2); gb.tri(k, k + 2, k + 3);
}

// leaf card whose corner normals bend toward `out` (soft, volumetric crown shading) with a per-corner AO
function crownCard(gb, c, a, b, centre, radii, r, uv = [0, 0, 1, 1]) {
  const k = gb.vc;
  const corners = [[-1, -1, uv[0], uv[1]], [1, -1, uv[2], uv[1]], [1, 1, uv[2], uv[3]], [-1, 1, uv[0], uv[3]]];
  const fn = new THREE.Vector3().crossVectors(a, b).normalize();
  for (const [sa, sb, u, v] of corners) {
    const p = new THREE.Vector3(c.x + a.x * sa + b.x * sb, c.y + a.y * sa + b.y * sb, c.z + a.z * sa + b.z * sb);
    const q = new THREE.Vector3((p.x - centre.x) / radii.x, (p.y - centre.y) / radii.y, (p.z - centre.z) / radii.z);
    const depth = Math.min(1.2, q.length());
    const out = q.clone().normalize();
    if (fn.dot(out) < 0) fn.negate();
    const n = out.multiplyScalar(0.75).addScaledVector(fn, 0.25).normalize();
    n.y += 0.15; n.normalize();
    // inner leaves and the underside of the crown are darker (sky and sun are blocked)
    const ao = Math.min(1.15, 0.28 + 0.8 * Math.pow(depth, 1.6)) * (0.78 + 0.22 * Math.max(0, q.y * 0.5 + 0.5)) * (0.9 + r() * 0.2);
    gb.v(p, n, u, v, ao);
  }
  gb.tri(k, k + 1, k + 2); gb.tri(k, k + 2, k + 3);
}

function randUnit(r) { const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(a) * s, z, Math.sin(a) * s); }

function branchPath(start, dir, length, steps, droop, r, wob = 0.15) {
  const pts = [start.clone()];
  const d = dir.clone().normalize();
  const p = start.clone();
  for (let i = 1; i <= steps; i++) {
    d.y -= droop / steps;
    d.x += (r() - 0.5) * wob; d.z += (r() - 0.5) * wob; d.normalize();
    p.addScaledVector(d, length / steps);
    pts.push(p.clone());
  }
  return pts;
}

function buildBroad(seed) {
  const r = mulberry32(seed);
  const bark = new GB(), leaves = new GB();
  const H = 7.5 + r() * 3;                        // overall height to the crown top
  const crownC = new THREE.Vector3((r() - 0.5) * 0.6, H * 0.64, (r() - 0.5) * 0.6);
  const crownR = new THREE.Vector3(3.3 + r() * 1.2, 2.9 + r() * 0.8, 3.3 + r() * 1.2);
  const trunkTop = H * (0.42 + r() * 0.1);
  const trunk = branchPath(new THREE.Vector3(0, -0.7, 0), new THREE.Vector3((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1), trunkTop + 0.7, 9, 0, r, 0.06);
  tube(bark, trunk, trunk.map((_, i) => 0.36 * (1 - i / trunk.length * 0.45) + (i === 0 ? 0.22 : i === 1 ? 0.07 : 0)), 12);
  const tips = [];
  const grow = (start, dir, len, rad, depth) => {
    const pts = branchPath(start, dir, len, depth === 0 ? 6 : 4, depth === 0 ? -0.15 : 0.12, r, 0.22);
    tube(bark, pts, pts.map((_, i) => rad * (1 - i / pts.length * 0.75)), depth === 0 ? 8 : 5);
    if (depth >= 2) { tips.push(pts[pts.length - 1], pts[Math.floor(pts.length / 2)]); return; }
    const nChild = depth === 0 ? 4 : 3;
    for (let c = 0; c < nChild; c++) {
      const sp = pts[1 + Math.floor((c + 0.5) / nChild * (pts.length - 2)) + (r() < 0.5 ? 0 : 0)];
      const d0 = _v.subVectors(pts[pts.length - 1], pts[0]).normalize();
      const sd = d0.clone().add(randUnit(r).multiplyScalar(0.85)); sd.y = Math.abs(sd.y) * 0.8 + 0.2; sd.normalize();
      grow(sp, sd, len * (0.55 + r() * 0.2), rad * 0.55, depth + 1);
    }
    tips.push(pts[pts.length - 1]);
  };
  const nLimb = 5 + Math.floor(r() * 3);
  for (let i = 0; i < nLimb; i++) {
    const y = trunkTop * (0.75 + 0.25 * i / nLimb);
    const start = trunk[Math.min(trunk.length - 1, Math.floor(((y + 0.7) / (trunkTop + 0.7)) * (trunk.length - 1)))].clone();
    const ang = i * 2.39996 + r() * 0.5;
    const dir = new THREE.Vector3(Math.cos(ang), 0.9 + r() * 0.7, Math.sin(ang));
    grow(start, dir, crownR.x * (0.75 + r() * 0.3), 0.19, 0);
  }
  grow(trunk[trunk.length - 1], new THREE.Vector3(0, 1, 0), crownR.y * 1.1, 0.2, 0);
  // leaf clusters on the branch tips, then fill the crown shell so the silhouette is full and lumpy
  const lump = new Noise3(seed + 5);
  const inCrown = (p) => { const q = new THREE.Vector3((p.x - crownC.x) / crownR.x, (p.y - crownC.y) / crownR.y, (p.z - crownC.z) / crownR.z); return q.length() * (1 + lump.noise(q.x * 1.7, q.y * 1.7, q.z * 1.7) * 0.22); };
  const cluster = (c, n, size) => {
    for (let k = 0; k < n; k++) {
      const p = c.clone().add(randUnit(r).multiplyScalar(0.35 + r() * 0.55));
      if (inCrown(p) > 1.1) continue;
      const ax = randUnit(r), bx = randUnit(r).cross(ax).normalize();
      const sz = size * (0.8 + r() * 0.45);
      crownCard(leaves, p, ax.multiplyScalar(sz), bx.multiplyScalar(sz), crownC, crownR, r);
    }
  };
  for (const tp of tips) cluster(tp, 3, 0.75);
  for (let k = 0; k < 120; k++) {
    const d = randUnit(r); if (d.y < -0.55) d.y *= 0.4;
    const rr = 0.62 + Math.pow(r(), 0.5) * 0.38;
    const p = new THREE.Vector3(crownC.x + d.x * crownR.x * rr, crownC.y + d.y * crownR.y * rr, crownC.z + d.z * crownR.z * rr);
    if (inCrown(p) > 1.02) continue;
    cluster(p, 2, 0.8);
  }
  return { bark: bark.build(), leaves: leaves.build(), height: crownC.y + crownR.y + 0.6 };
}

function buildConifer(seed) {
  const r = mulberry32(seed);
  const bark = new GB(), leaves = new GB();
  const H = 15 + r() * 7;
  const trunk = branchPath(new THREE.Vector3(0, -0.6, 0), new THREE.Vector3(0, 1, 0), H + 0.6, 12, 0, r, 0.025);
  tube(bark, trunk, trunk.map((_, i) => 0.36 * Math.pow(1 - i / (trunk.length - 1), 0.9) + 0.025 + (i === 0 ? 0.12 : 0)), 10);
  const up = new THREE.Vector3(0, 1, 0);
  const base = 1.6 + r() * 1.5;
  const maxL = 3.6 + r() * 1.2;
  const centre = new THREE.Vector3(0, H * 0.45, 0);
  for (let y = base; y < H - 0.25; y += 0.42 + r() * 0.16) {
    const t = (y - base) / (H - base);
    const L = Math.max(0.35, maxL * Math.pow(1 - t, 1.05)) * (0.82 + r() * 0.3);
    const n = 5 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + y * 2.3 + r() * 0.5;
      const droop = 0.12 + (1 - t) * 0.25 + r() * 0.1;
      const out = new THREE.Vector3(Math.cos(a), -droop, Math.sin(a)).normalize();
      const side = new THREE.Vector3().crossVectors(up, out).normalize();
      // the branch: a slight downward arc with an upturned tip, carried by two crossing needle cards
      const p0 = new THREE.Vector3(0, y, 0), p1 = p0.clone().addScaledVector(out, L * 0.55), p2 = p1.clone().addScaledVector(out, L * 0.45); p2.y += L * 0.08;
      tube(bark, [p0, p1, p2], [0.05 * (1 - t * 0.6), 0.03, 0.01], 4);
      for (const seg of [[p0, p1, 0, 0.55], [p1, p2, 0.55, 1]]) {
        const c = seg[0].clone().add(seg[1]).multiplyScalar(0.5);
        const half = seg[0].clone().sub(seg[1]).length() * 0.5;
        const dir = seg[1].clone().sub(seg[0]).normalize();
        const flat = new THREE.Vector3().crossVectors(dir, up).normalize();
        const tilt = new THREE.Vector3().crossVectors(flat, dir).normalize();
        const wid = L * 0.32 * (1 - seg[2] * 0.5);
        const uv = [seg[2], 0, seg[3], 1];
        crownCardDir(leaves, c, dir.clone().multiplyScalar(half), flat.clone().multiplyScalar(wid), centre, out, y, H, t, r, uv);
        crownCardDir(leaves, c, dir.clone().multiplyScalar(half), flat.clone().multiplyScalar(wid * 0.75).addScaledVector(tilt, wid * 0.55), centre, out, y, H, t, r, uv);
      }
    }
  }
  // leader
  const top = new THREE.Vector3(0, H - 0.3, 0);
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI;
    crownCardDir(leaves, top, up.clone().multiplyScalar(0.6), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.35), centre, up, H, H, 1, r, [0, 0, 1, 1]);
  }
  return { bark: bark.build(), leaves: leaves.build(), height: H };
}

// conifer needle card: normals lean outward from the trunk and up; inner and lower foliage darker
function crownCardDir(gb, c, a, b, centre, out, y, H, t, r, uv) {
  const k = gb.vc;
  const corners = [[-1, -1, uv[0], uv[1]], [1, -1, uv[2], uv[1]], [1, 1, uv[2], uv[3]], [-1, 1, uv[0], uv[3]]];
  for (const [sa, sb, u, v] of corners) {
    const p = new THREE.Vector3(c.x + a.x * sa + b.x * sb, c.y + a.y * sa + b.y * sb, c.z + a.z * sa + b.z * sb);
    const radial = Math.hypot(p.x, p.z);
    const n = new THREE.Vector3(p.x, 0, p.z).normalize().multiplyScalar(0.8).add(new THREE.Vector3(0, 0.75, 0)).normalize();
    const maxR = 0.2 + 4.2 * (1 - t);
    const ao = Math.min(1.1, 0.3 + 0.75 * Math.min(1, radial / maxR)) * (0.62 + 0.38 * Math.min(1, y / H + 0.25)) * (0.9 + r() * 0.2);
    gb.v(p, n, u, v, ao);
  }
  gb.tri(k, k + 1, k + 2); gb.tri(k, k + 2, k + 3);
}

function buildPalm(seed) {
  const r = mulberry32(seed);
  const bark = new GB(), leaves = new GB();
  const H = 8 + r() * 4;
  const lean = new THREE.Vector3(r() - 0.5, 0, r() - 0.5).normalize().multiplyScalar(0.35);
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(lean.x * t * t * H, -0.5 + t * H, lean.z * t * t * H)); }
  tube(bark, pts, pts.map((_, i) => 0.3 - i * 0.008 + (i % 2) * 0.02), 8);
  const top = pts[pts.length - 1];
  const nF = 10 + Math.floor(r() * 4);
  for (let f = 0; f < nF; f++) {
    const a = (f / nF) * Math.PI * 2 + r() * 0.3;
    const dir = new THREE.Vector3(Math.cos(a), 0.5 + r() * 0.4, Math.sin(a));
    const path = branchPath(top, dir, 4.5 + r() * 1.5, 6, 1.4, r, 0.02);
    for (let i = 0; i < path.length - 1; i++) {
      const p0 = path[i], p1 = path[i + 1];
      const along = _v.subVectors(p1, p0);
      const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize();
      const c = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
      const nrm = new THREE.Vector3(0, 1, 0).addScaledVector(dir, 0.3).normalize();
      const w = 0.9 * Math.sin(Math.PI * (0.2 + 0.8 * (i + 0.5) / (path.length - 1)));
      card(leaves, c, side.multiplyScalar(w), along.clone().multiplyScalar(0.5), nrm, 0.8 + r() * 0.3, [0, i / (path.length - 1), 1, (i + 1) / (path.length - 1)]);
    }
  }
  return { bark: bark.build(), leaves: leaves.build(), height: H + 2 };
}

function buildAlien(seed) {
  const r = mulberry32(seed);
  const bark = new GB(), leaves = new GB();
  const H = 7 + r() * 4;
  const pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector3(Math.sin(t * 5 + seed) * 0.5 * t, -0.5 + t * H, Math.cos(t * 4 + seed) * 0.5 * t)); }
  tube(bark, pts, pts.map((_, i) => 0.36 * (1 - i / 16) + 0.05 * Math.sin(i * 1.7)), 8);
  const top = pts[pts.length - 1];
  // umbrella canopy of bulb cards
  for (let k = 0; k < 46; k++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 4.2;
    const c = new THREE.Vector3(top.x + Math.cos(a) * d, top.y - d * d * 0.09 + (r() - 0.5) * 0.6, top.z + Math.sin(a) * d);
    const n = new THREE.Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize();
    const ax = randUnit(r), bx = randUnit(r).cross(ax).normalize();
    card(leaves, c, ax.multiplyScalar(1.3), bx.multiplyScalar(1.3), n, 0.8 + r() * 0.4);
  }
  // drooping tendrils
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2;
    const p = branchPath(top, new THREE.Vector3(Math.cos(a), 0.2, Math.sin(a)), 3.5, 5, 1.6, r);
    tube(bark, p, p.map((_, i) => 0.09 * (1 - i / 6)), 5);
  }
  return { bark: bark.build(), leaves: leaves.build(), height: H + 1 };
}

function buildDead(seed) {
  const r = mulberry32(seed);
  const bark = new GB();
  const H = 4.5 + r() * 2.5;
  const trunk = branchPath(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, 1, 0), H, 7, 0, r, 0.25);
  tube(bark, trunk, trunk.map((_, i) => 0.3 * (1 - i / trunk.length * 0.75)), 7);
  for (let b = 0; b < 6; b++) {
    const start = trunk[2 + Math.floor(r() * (trunk.length - 3))];
    const a = r() * Math.PI * 2;
    const pts = branchPath(start, new THREE.Vector3(Math.cos(a), 0.5 + r(), Math.sin(a)), 1.5 + r() * 2.2, 4, -0.1, r, 0.5);
    tube(bark, pts, pts.map((_, i) => 0.1 * (1 - i / pts.length * 0.85)), 5);
  }
  return { bark: bark.build(), leaves: null, height: H };
}

function buildRock(seed, detail, flatten = 0.35, rough = 0.38) {
  const n = new Noise3(seed);
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i).normalize();
    let d = 1 + n.noise(_v.x * 1.3, _v.y * 1.3, _v.z * 1.3) * rough + n.noise(_v.x * 3.1, _v.y * 3.1, _v.z * 3.1) * rough * 0.4 + n.noise(_v.x * 7, _v.y * 7, _v.z * 7) * rough * 0.12;
    // a couple of planar cuts make it look fractured instead of blobby
    const cut = Math.max(0, _v.dot(_w.set(0.7, 0.3, 0.6).normalize()) - 0.55) * 0.6 + Math.max(0, _v.dot(_w.set(-0.5, 0.2, 0.8).normalize()) - 0.6) * 0.5;
    d -= cut;
    let y = _v.y * d;
    if (y < -flatten) y = -flatten + (y + flatten) * 0.15;
    pos.setXYZ(i, _v.x * d * 1.15, y * 0.8, _v.z * d);
  }
  g.computeVertexNormals();
  const gg = g.toNonIndexed ? g : g;
  gg.setAttribute('aShade', new THREE.Float32BufferAttribute(new Float32Array(pos.count).fill(1), 1));
  gg.computeBoundingSphere();
  return gg;
}

function buildCrystal(seed) {
  const r = mulberry32(seed);
  const parts = [];
  const n = 6 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const h = 0.6 + r() * 1.8, rad = 0.1 + r() * 0.18;
    const g = new THREE.CylinderGeometry(rad * 0.25, rad, h, 6, 1);
    g.translate(0, h / 2, 0);
    const tip = new THREE.ConeGeometry(rad * 0.25, rad * 0.9, 6, 1);
    tip.translate(0, h + rad * 0.45, 0);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 1.1, r() * 6, (r() - 0.5) * 1.1));
    m.setPosition((r() - 0.5) * 0.6, -0.1, (r() - 0.5) * 0.6);
    g.applyMatrix4(m); tip.applyMatrix4(m);
    parts.push(g.toNonIndexed(), tip.toNonIndexed());
  }
  const g = mergeGeos(parts);
  g.computeVertexNormals();
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
  return g;
}

function mergeGeos(list) {
  let count = 0;
  for (const g of list) count += g.attributes.position.count;
  const p = new Float32Array(count * 3), nn = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  let o = 0;
  for (const g of list) {
    p.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nn.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

function buildBush(seed) {
  const r = mulberry32(seed);
  const gb = new GB();
  const C = new THREE.Vector3(0, 0.45, 0), Rr = new THREE.Vector3(0.95, 0.7, 0.95);
  // many smaller sprays read as a dense shrub rather than a few oversized leaves
  for (let k = 0; k < 72; k++) {
    const d = randUnit(r); d.y = Math.abs(d.y) * 0.9 - 0.1;
    const rr = Math.pow(r(), 0.6);
    const c = new THREE.Vector3(C.x + d.x * Rr.x * (0.25 + rr * 0.8), C.y + d.y * Rr.y * (0.25 + rr * 0.8), C.z + d.z * Rr.z * (0.25 + rr * 0.8));
    const ax = randUnit(r), bx = randUnit(r).cross(ax).normalize();
    const s = 0.26 + r() * 0.14;
    crownCard(gb, c, ax.multiplyScalar(s), bx.multiplyScalar(s), C, Rr, r);
  }
  return gb.build();
}
function buildFern(seed) {
  const r = mulberry32(seed);
  const gb = new GB();
  const nF = 7 + Math.floor(r() * 3);
  for (let k = 0; k < nF; k++) {
    const a = k / nF * Math.PI * 2 + r() * 0.4;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const L = 0.8 + r() * 0.5, rise = 0.55 + r() * 0.35;
    // two segments: rising then arching over
    const p0 = new THREE.Vector3(0, 0, 0), p1 = dir.clone().multiplyScalar(L * 0.45).add(new THREE.Vector3(0, rise * L * 0.8, 0)), p2 = dir.clone().multiplyScalar(L).add(new THREE.Vector3(0, rise * L * 0.55, 0));
    const w = 0.22 + r() * 0.08;
    const base = gb.vc;
    const pts = [p0, p1, p2], vs = [0, 0.5, 1];
    for (let i = 0; i < 3; i++) {
      const n = new THREE.Vector3(0, 1, 0).addScaledVector(dir, 0.3).normalize();
      const ww = w * (i === 1 ? 1 : i === 0 ? 0.6 : 0.5);
      const ao = 0.55 + 0.5 * vs[i];
      gb.v(pts[i].clone().addScaledVector(side, -ww), n, 0, vs[i], ao);
      gb.v(pts[i].clone().addScaledVector(side, ww), n, 1, vs[i], ao);
    }
    for (let i = 0; i < 2; i++) { const q = base + i * 2; gb.tri(q, q + 1, q + 3); gb.tri(q, q + 3, q + 2); }
  }
  return gb.build();
}
function buildGrass(seed) {
  const r = mulberry32(seed);
  const gb = new GB();
  const blades = 30;
  for (let b = 0; b < blades; b++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.42;
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const h = (0.28 + r() * 0.5) * (1.1 - d), w = 0.011 + r() * 0.012;
    const lean = a + (r() - 0.5) * 1.2, leanAmt = 0.18 + r() * 0.45;
    const lx = Math.cos(lean), lz = Math.sin(lean);
    const twist = (r() - 0.5) * 1.2;
    const k0 = gb.vc;
    const segs = 3;
    const rv = r();
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = h * (t - leanAmt * 0.35 * t * t), off = leanAmt * h * t * t;
      const ww = w * (1 - t * 0.85);
      const ta = lean + Math.PI / 2 + twist * t;
      const sx = Math.cos(ta), sz = Math.sin(ta);
      const nrm = _q.set(lx * 0.4, 1, lz * 0.4).normalize();
      gb.v(_w.set(bx + lx * off - sx * ww, y, bz + lz * off - sz * ww), nrm, 0, t, t, rv);
      gb.v(_w.set(bx + lx * off + sx * ww, y, bz + lz * off + sz * ww), nrm, 1, t, t, rv);
    }
    for (let s = 0; s < segs; s++) { const a0 = k0 + s * 2; gb.tri(a0, a0 + 1, a0 + 3); gb.tri(a0, a0 + 3, a0 + 2); }
  }
  return gb.build();
}

// ---------------- materials ----------------
function foliageMaterial(U, map, tintU, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0, envMapIntensity: 0.8 });
  m.alphaToCoverage = true;
  patchLit(m, U, {
    key: 'foliage' + (opts.key || ''),
    uniforms: { uTint: tintU, uGlow: { value: opts.glow || 0 } },
    vertexPars: 'attribute float aShade; varying float vShade; varying float vInst; uniform float uTime;',
    vertexBegin: /* glsl */`
      vShade = aShade;
      #ifdef USE_INSTANCING
      vec3 ip = instanceMatrix[3].xyz;
      #else
      vec3 ip = vec3(0.);
      #endif
      vInst = fract(sin(dot(floor(ip*.7), vec3(12.9898, 78.233, 37.719)))*43758.5453);
      float ph = dot(ip, vec3(.37, .21, .29));
      float hgt = max(position.y, 0.);
      float sw = sin(uTime*1.1 + ph) * .5 + sin(uTime*2.3 + ph*1.7) * .25;
      transformed.x += sw * .012 * hgt * hgt * ${opts.sway || '1.'};
      transformed.z += cos(uTime*1.3 + ph) * .008 * hgt * hgt * ${opts.sway || '1.'};
      transformed += normal * sin(uTime*4. + ph + position.x*3.) * .025 * smoothstep(1., 4., hgt);
    `,
    fragmentPars: 'uniform vec3 uTint; uniform float uGlow; varying float vShade; varying float vInst;',
    fragmentColor: /* glsl */`
      vec4 tc = texture2D(map, vMapUv);
      // keep alpha-tested cards from thinning out in the smaller mips
      vec2 tsz = vMapUv * 1024.;
      float lod = .5*log2(max(dot(dFdx(tsz), dFdx(tsz)), dot(dFdy(tsz), dFdy(tsz))));
      tc.a *= 1. + max(lod, 0.)*.28;
      diffuseColor *= tc;
      vec3 tint = uTint * mix(vec3(.86, .92, .9), vec3(1.12, 1.06, .86), vInst);
      diffuseColor.rgb *= tint * vShade;
    `,
    fragmentEmissive: 'totalEmissiveRadiance += diffuseColor.rgb * uGlow * (1. - plDayK(vWPos)*.8);',
    onShader: (sh) => {
      // cheap translucency: light passing through leaves when the sun is behind them
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 L = directionalLights[0].direction;
          float back = pow(max(dot(-geometryViewDir, L), 0.), 4.) * .7 + .2*max(dot(-geometryNormal, L), 0.);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., 1.05, .6) * directionalLights[0].color * plT * back * .45 * vShade;
        }
        #endif`);
    },
  });
  return m;
}

function barkMaterial(U, tex, colU) {
  const m = new THREE.MeshStandardMaterial({ map: tex.bark, normalMap: tex.barkN, roughness: 0.92, metalness: 0, envMapIntensity: 0.7 });
  m.normalScale.set(1.2, 1.2);
  patchLit(m, U, {
    key: 'bark',
    uniforms: { uBarkCol: colU },
    vertexPars: 'uniform float uTime;',
    vertexBegin: /* glsl */`
      #ifdef USE_INSTANCING
      vec3 ip = instanceMatrix[3].xyz;
      #else
      vec3 ip = vec3(0.);
      #endif
      float ph = dot(ip, vec3(.37, .21, .29));
      float hgt = max(position.y, 0.);
      transformed.x += (sin(uTime*1.1 + ph) * .5 + sin(uTime*2.3 + ph*1.7) * .25) * .012 * hgt * hgt;
      transformed.z += cos(uTime*1.3 + ph) * .008 * hgt * hgt;
    `,
    fragmentPars: 'uniform vec3 uBarkCol;',
    fragmentColor: 'diffuseColor.rgb = uBarkCol * (.45 + texture2D(map, vMapUv).r * 1.1);',
  });
  return m;
}

function rockMaterial(U, tex, kind, uni) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, envMapIntensity: 0.9 });
  patchLit(m, U, {
    key: 'rock' + kind,
    uniforms: { tRock: { value: tex.rock }, tRockN: { value: tex.rockN }, ...uni },
    vertexPars: 'varying vec3 vOP; varying vec3 vON;',
    vertexBegin: 'vOP = position; vON = normal;',
    fragmentPars: /* glsl */`
      uniform sampler2D tRock, tRockN; uniform vec3 uRockA, uRockB, uTopCol; uniform float uTopAmt, uIron;
      varying vec3 vOP; varying vec3 vON;
      vec3 rN; float rRough; float rMetal;
    `,
    fragmentColor: /* glsl */`
      {
        vec3 n = normalize(vON);
        vec3 w = pow(abs(n), vec3(4.)); w /= (w.x+w.y+w.z);
        vec3 p = vOP * .45;
        vec4 a = texture2D(tRock, p.zy)*w.x + texture2D(tRock, p.xz)*w.y + texture2D(tRock, p.xy)*w.z;
        vec4 b = texture2D(tRock, p.zy*.3)*w.x + texture2D(tRock, p.xz*.3)*w.y + texture2D(tRock, p.xy*.3)*w.z;
        vec3 col = mix(uRockA, uRockB, clamp(b.g*1.3-.15, 0., 1.)) * (.45 + a.r*1.05) * mix(.6, 1., a.b);
        float top = smoothstep(.45, .85, n.y + (a.a - .5)*.4) * uTopAmt;
        col = mix(col, uTopCol * (.7 + a.r*.6), top);
        rRough = mix(.82, .95, top); rMetal = 0.;
        if(uIron > .5){
          float vein = smoothstep(.55, .75, b.a + a.g*.35);
          col = mix(col*.55, vec3(.42, .2, .1)*(.6 + a.r), smoothstep(.3, .6, a.g)*.6);
          col = mix(col, vec3(.56, .52, .5), vein);
          rMetal = vein; rRough = mix(.7, .32, vein);
        }
        diffuseColor.rgb = col;
        vec2 nX = texture2D(tRockN, p.zy).rg*2.-1., nY = texture2D(tRockN, p.xz).rg*2.-1., nZ = texture2D(tRockN, p.xy).rg*2.-1.;
        vec3 tX = vec3(nX + n.zy, n.x), tY = vec3(nY + n.xz, n.y), tZ = vec3(nZ + n.xy, n.z);
        rN = normalize(tX.zyx*w.x + tY.xzy*w.y + tZ.xyz*w.z);
      }
    `,
    fragmentRough: 'roughnessFactor = rRough;',
    fragmentMetal: 'metalnessFactor = rMetal;',
    fragmentNormal: 'normal = normalize(normalMatrix * (vInstM * rN));',
    onShader: (sh) => {
      sh.vertexShader = sh.vertexShader.replace('varying vec3 vOP;', 'varying vec3 vOP; varying mat3 vInstM;').replace('vOP = position;', 'vOP = position;\n#ifdef USE_INSTANCING\nvInstM = mat3(instanceMatrix);\n#else\nvInstM = mat3(1.);\n#endif\n');
      sh.fragmentShader = 'uniform mat3 normalMatrix;\nvarying mat3 vInstM;\n' + sh.fragmentShader;
    },
  });
  return m;
}

function crystalMaterial(U, colU) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.1, envMapIntensity: 1.6, flatShading: true });
  patchLit(m, U, {
    key: 'crystal',
    uniforms: { uCry: colU },
    vertexPars: 'varying vec3 vOP2;',
    vertexBegin: 'vOP2 = position;',
    fragmentPars: 'uniform vec3 uCry; varying vec3 vOP2;',
    fragmentColor: 'diffuseColor.rgb = uCry * .25;',
    fragmentEmissive: /* glsl */`
      {
        float fres = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
        float pulse = .75 + .25*sin(uTime*1.7 + vOP2.y*3.);
        totalEmissiveRadiance += uCry * (.35 + fres*1.6) * pulse * smoothstep(-.2, 1.6, vOP2.y);
      }`,
  });
  return m;
}

function grassMaterial(U, colsU) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  const fadeU = { value: 55 };
  m.userData.fadeU = fadeU;
  patchLit(m, U, {
    key: 'grass',
    uniforms: { uG0: colsU.g0, uG1: colsU.g1, uFade: fadeU },
    vertexPars: 'attribute float aShade; attribute float aVar; varying float vT; varying float vVar; varying float vClump; uniform float uTime; uniform float uFade;',
    vertexBegin: /* glsl */`
      vT = aShade; vVar = aVar;
      vec3 ip = instanceMatrix[3].xyz;
      vClump = fract(sin(dot(floor(ip*.31), vec3(12.9898, 78.233, 37.719)))*43758.5453);
      float dist = length((modelMatrix * vec4(ip, 1.)).xyz);
      float fade = 1. - smoothstep(uFade*.6, uFade, dist);
      transformed *= fade;
      float ph = dot(ip, vec3(.31, .17, .23));
      float gust = sin(uTime*.6 + ph*.2) * .5 + .5;
      float sw = (sin(uTime*2.1 + ph) * .6 + sin(uTime*3.7 + ph*2.3)*.3) * (.4 + gust*.8);
      transformed.x += sw * .14 * vT * vT;
      transformed.z += cos(uTime*1.7 + ph) * .1 * vT * vT * (.4 + gust*.8);
    `,
    vertexNormal: 'objectNormal = normalize(mix(objectNormal, vec3(0.,1.,0.), .55));',
    fragmentPars: 'uniform vec3 uG0, uG1; varying float vT; varying float vVar; varying float vClump;',
    fragmentColor: /* glsl */`
      vec3 tipC = mix(uG1, uG1*vec3(1.3, 1.1, .6), smoothstep(.74, 1., vVar)*.75 + vClump*.12);
      diffuseColor.rgb = mix(uG0*.32, tipC, smoothstep(0., .9, vT)) * (.78 + vVar*.38) * (.85 + vClump*.3);
      #ifdef USE_INSTANCING_COLOR
      #endif
    `,
    onShader: (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        {
          vec3 L = directionalLights[0].direction;
          float back = pow(max(dot(-geometryViewDir, L), 0.), 4.);
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * plT * (back*.7 + .12) * vT;
        }
        #endif`);
    },
  });
  return m;
}

// ---------------- impostors for distant trees ----------------
function bakeImpostor(renderer, parts, height) {
  const size = 256;
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  const scene = new THREE.Scene();
  for (const p of parts) scene.add(new THREE.Mesh(p.geo, p.mat));
  const half = height * 0.62;
  const cam = new THREE.OrthographicCamera(-half, half, height * 1.02 + 0.6, -0.6, -50, 50);
  cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0);
  const prev = renderer.getRenderTarget();
  const pc = new THREE.Color(); renderer.getClearColor(pc); const pa = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  renderer.setRenderTarget(prev);
  renderer.setClearColor(pc, pa);
  return { tex: rt.texture, half, top: height * 1.02 + 0.6, bottom: -0.6 };
}

function impostorGeo(info) {
  const gb = new GB();
  const up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const ax = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const c = new THREE.Vector3(0, (info.top + info.bottom) / 2, 0);
    const n = new THREE.Vector3(Math.sin(a), 0.6, -Math.cos(a)).normalize();
    card(gb, c, ax.multiplyScalar(info.half), up.clone().multiplyScalar((info.top - info.bottom) / 2), n, 1);
  }
  return gb.build();
}

// ---------------- the system ----------------
const HI = { tree: 150, boulder: 140, ore: 400, bush: 150, pebble: 110, plant: 110, grass: 60 };

export class ScatterSystem {
  constructor(renderer, tex, foliage, U) {
    this.renderer = renderer;
    this.tex = tex; this.fol = foliage; this.U = U;
    this.group = new THREE.Group();
    this.group.name = 'scatter';
    this.nodes = new Map(); // key -> {center, data, mats, cols, kindCount}
    this.removed = new Set();
    this.clearings = []; // [{p: planet-local Vector3, r}] kept free of trees and bushes (e.g. around the landed ship)
    this.anchor = new THREE.Vector3(1e30, 0, 0);
    this.lastBuild = -1;
    this.dirty = true;
    this.planet = null;
    this.quality = { treeDist: 2600, grassDist: 55, density: 1 };
    // colour uniforms (per planet)
    this.colU = {
      leaf: { value: new THREE.Vector3() }, leaf2: { value: new THREE.Vector3() }, conifer: { value: new THREE.Vector3() }, bark: { value: new THREE.Vector3() },
      rockA: { value: new THREE.Vector3() }, rockB: { value: new THREE.Vector3() }, top: { value: new THREE.Vector3() }, topAmt: { value: 0 },
      g0: { value: new THREE.Vector3() }, g1: { value: new THREE.Vector3() }, cry: { value: new THREE.Vector3(0.25, 0.7, 1.6) },
      bush: { value: new THREE.Vector3() }, fern: { value: new THREE.Vector3() },
    };
    this._buildAssets();
  }

  _buildAssets() {
    const U = this.U, tex = this.tex, fol = this.fol, C = this.colU;
    const bark = barkMaterial(U, tex, C.bark);
    this.mats = {
      bark,
      broad: foliageMaterial(U, fol.broad, C.leaf, { key: 'b' }),
      conifer: foliageMaterial(U, fol.conifer, C.conifer, { key: 'c', sway: '.5' }),
      palm: foliageMaterial(U, fol.palm, C.leaf2, { key: 'p', sway: '.7' }),
      alien: foliageMaterial(U, fol.alien, C.leaf, { key: 'a', glow: 0.6 }),
      bush: foliageMaterial(U, fol.broad, C.bush, { key: 'bu', sway: '3.' }),
      fern: foliageMaterial(U, fol.fern, C.fern, { key: 'f', sway: '4.' }),
      rock: rockMaterial(U, tex, 'r', { uRockA: C.rockA, uRockB: C.rockB, uTopCol: C.top, uTopAmt: C.topAmt, uIron: { value: 0 } }),
      iron: rockMaterial(U, tex, 'i', { uRockA: C.rockA, uRockB: C.rockB, uTopCol: C.top, uTopAmt: { value: 0 }, uIron: { value: 1 } }),
      crystal: crystalMaterial(U, C.cry),
      grass: grassMaterial(U, C),
    };
    const T = {};
    const tree = (id, build, leafMat) => {
      const b = build(1000 + id * 31);
      T[id] = { parts: [{ geo: b.bark, mat: this.mats.bark }], height: b.height, leafMat };
      if (b.leaves) T[id].parts.push({ geo: b.leaves, mat: leafMat });
    };
    tree(ST.BROAD, buildBroad, this.mats.broad);
    tree(ST.CONIFER, buildConifer, this.mats.conifer);
    tree(ST.PALM, buildPalm, this.mats.palm);
    tree(ST.ALIEN, buildAlien, this.mats.alien);
    tree(ST.DEAD, buildDead, null);
    T[ST.BOULDER] = { parts: [{ geo: buildRock(77, 4), mat: this.mats.rock }], lo: [{ geo: buildRock(77, 1), mat: this.mats.rock }] };
    T[ST.IRON] = { parts: [{ geo: buildRock(91, 3, 0.25, 0.3), mat: this.mats.iron }] };
    T[ST.CRYSTAL] = { parts: [{ geo: buildCrystal(5), mat: this.mats.crystal }, { geo: buildRock(13, 2, 0.1, 0.25), mat: this.mats.rock }] };
    T[ST.BUSH] = { parts: [{ geo: buildBush(3), mat: this.mats.bush }] };
    T[ST.PEBBLE] = { parts: [{ geo: buildRock(55, 1, 0.2, 0.3), mat: this.mats.rock }] };
    T[ST.PLANT] = { parts: [{ geo: buildFern(9), mat: this.mats.fern }] };
    T[ST.GRASS] = { parts: [{ geo: buildGrass(21), mat: this.mats.grass }] };
    // scale offsets for the rock under crystals
    const g = T[ST.CRYSTAL].parts[1].geo; g.scale(0.55, 0.4, 0.55);
    this.T = T;
    this.meshes = {}; // type -> {hi: [InstancedMesh], lo: [InstancedMesh], cap, loCap}
  }

  _ensure(type, needHi, needLo) {
    let M = this.meshes[type];
    const T = this.T[type];
    const mk = (parts, cap) => {
      const list = [];
      let attr = null;
      for (const p of parts) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, cap);
        im.count = 0;
        im.frustumCulled = false;
        im.castShadow = type !== ST.GRASS && type !== ST.PEBBLE;
        im.receiveShadow = true;
        if (attr) im.instanceMatrix = attr; else { attr = im.instanceMatrix; attr.setUsage(THREE.DynamicDrawUsage); }
        this.group.add(im);
        list.push(im);
      }
      return list;
    };
    if (!M) { M = this.meshes[type] = { hi: null, lo: null, cap: 0, loCap: 0 }; }
    if (needHi > M.cap) {
      if (M.hi) for (const m of M.hi) { this.group.remove(m); m.dispose(); }
      M.cap = Math.ceil(needHi * 1.5 / 256) * 256;
      M.hi = mk(T.parts, M.cap);
    }
    if (needLo > M.loCap) {
      if (M.lo) for (const m of M.lo) { this.group.remove(m); m.dispose(); }
      M.loCap = Math.ceil(needLo * 1.5 / 512) * 512;
      if (T.lo) M.lo = mk(T.lo, M.loCap);
      else if (T.imp) M.lo = mk([{ geo: T.imp.geo, mat: T.imp.mat }], M.loCap);
      if (M.lo) for (const m of M.lo) m.castShadow = false;
    }
    return M;
  }

  setPlanet(planet) {
    this.clear();
    this.planet = planet;
    const P = planet.params;
    const pal = P.pal, C = this.colU;
    const set = (u, c, k = 1) => u.value.set(c[0] * k, c[1] * k, c[2] * k);
    set(C.leaf, pal.leaf, 2.3); set(C.leaf2, pal.leaf2, 2.3);
    set(C.conifer, pal.leaf.map((c, i) => c * [0.78, 0.92, 1.25][i]), 1.55); set(C.bark, pal.bark, 1.4);
    set(C.rockA, pal.rockA); set(C.rockB, pal.rockB);
    set(C.bush, pal.leaf.map((c, i) => c * 0.6 + pal.leaf2[i] * 0.4), 2.1); set(C.fern, pal.grassLush, 2.6);
    set(C.g0, pal.grassLush, 1.0); set(C.g1, pal.grassLush.map((c, i) => c * 0.8 + pal.grassDry[i] * 0.2), 1.35);
    if (P.type === 'frozen') { set(C.top, pal.snow); C.topAmt.value = 1; }
    else if (P.type === 'arid' || P.type === 'barren') { set(C.top, pal.sand); C.topAmt.value = 0.6; }
    else if (P.type === 'volcanic') { set(C.top, [0.05, 0.045, 0.04]); C.topAmt.value = 0.5; }
    else { set(C.top, pal.grassLush, 0.9); C.topAmt.value = 0.55; }
    if (P.type === 'toxic') C.cry.value.set(1.4, 0.35, 1.2);
    else if (P.type === 'volcanic') C.cry.value.set(1.6, 0.6, 0.2);
    else C.cry.value.set(0.25, 0.75, 1.7);
    // impostors baked with this planet's colours
    for (const id of [ST.BROAD, ST.CONIFER, ST.PALM, ST.ALIEN, ST.DEAD]) {
      const T = this.T[id];
      if (T.imp) { T.imp.mat.map.dispose(); T.imp.mat.dispose(); }
      const lc = id === ST.PALM ? C.leaf2.value : id === ST.CONIFER ? C.conifer.value : C.leaf.value;
      // unlit albedo (with the baked crown AO): the impostor is lit in the scene like everything else
      const bakeParts = T.parts.map((p) => {
        const isBark = p.mat === this.mats.bark;
        const col = isBark ? new THREE.Vector3(C.bark.value.x * 0.55, C.bark.value.y * 0.55, C.bark.value.z * 0.55) : new THREE.Vector3(lc.x, lc.y, lc.z);
        return { geo: p.geo, mat: new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { map: { value: isBark ? null : p.mat.map }, uCol: { value: col }, uHas: { value: isBark ? 0 : 1 } },
          vertexShader: 'attribute float aShade; varying float vS; varying vec2 vUv; void main(){ vS = aShade; vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'uniform sampler2D map; uniform vec3 uCol; uniform float uHas; varying float vS; varying vec2 vUv; void main(){ vec4 t = uHas > .5 ? texture2D(map, vUv) : vec4(1.); if(t.a < .42) discard; vec3 c = t.rgb * uCol * (uHas > .5 ? vS : 1.); gl_FragColor = vec4(c, 1.); }',
        }) };
      });
      const info = bakeImpostor(this.renderer, bakeParts, T.height);
      for (const bp of bakeParts) bp.mat.dispose();
      const mat = new THREE.MeshStandardMaterial({ map: info.tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.6 });
      mat.alphaToCoverage = true;
      patchLit(mat, this.U, { key: 'imp' });
      T.imp = { geo: impostorGeo(info), mat };
      const M = this.meshes[id];
      if (M && M.lo) { for (const m of M.lo) { this.group.remove(m); m.dispose(); } M.lo = null; M.loCap = 0; }
    }
    this.dirty = true;
  }

  clear() {
    this.nodes.clear();
    for (const t in this.meshes) { const M = this.meshes[t]; for (const m of [...(M.hi || []), ...(M.lo || [])]) m.count = 0; }
    this.dirty = true;
  }

  addNode(key, center, data) {
    // precompute per-instance basis (rotation*scale) in planet space
    const n = data.length / 8;
    const basis = new Float32Array(n * 9);
    const q = new THREE.Quaternion(), m = new THREE.Matrix4(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), qy = new THREE.Quaternion();
    const s3 = new THREE.Vector3();
    const kinds = new Uint16Array(16);
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      const t = data[o];
      kinds[t]++;
      up.set(center.x + data[o + 1], center.y + data[o + 2], center.z + data[o + 3]).normalize();
      q.setFromUnitVectors(Y, up);
      qy.setFromAxisAngle(Y, data[o + 5]);
      q.multiply(qy);
      // slight random tilt for rocks
      if (t === ST.BOULDER || t === ST.PEBBLE || t === ST.IRON) {
        const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (data[o + 6] - 0.5) * 0.5);
        q.multiply(tq);
      }
      const sc = data[o + 4];
      if (t === ST.BOULDER) s3.set(sc * (0.8 + data[o + 6] * 0.6), sc * (0.6 + data[o + 6] * 0.5), sc);
      else s3.set(sc, sc, sc);
      // sink objects slightly into the ground
      m.compose(new THREE.Vector3(), q, s3);
      const e = m.elements;
      basis[i * 9] = e[0]; basis[i * 9 + 1] = e[1]; basis[i * 9 + 2] = e[2];
      basis[i * 9 + 3] = e[4]; basis[i * 9 + 4] = e[5]; basis[i * 9 + 5] = e[6];
      basis[i * 9 + 6] = e[8]; basis[i * 9 + 7] = e[9]; basis[i * 9 + 8] = e[10];
      const sink = t <= ST.DEAD ? 0.25 : t === ST.BOULDER ? 0.25 * sc : t === ST.GRASS ? 0.03 : 0.05;
      data[o + 1] -= up.x * sink; data[o + 2] -= up.y * sink; data[o + 3] -= up.z * sink;
    }
    this.nodes.set(key, { key, center: center.clone(), data, basis, n, kinds });
    this.dirty = true;
  }
  removeNode(key) { if (this.nodes.delete(key)) this.dirty = true; }

  // camLocal: camera position in planet space (doubles)
  update(camLocal, force) {
    if (!this.planet) return;
    const moved = this.anchor.distanceToSquared(camLocal);
    const now = performance.now();
    if (!this.lastCam) this.lastCam = new THREE.Vector3(1e30, 0, 0);
    const step = this.lastCam.distanceToSquared(camLocal);
    if (!force && !this.dirty && step < 5 * 5 && now - this.lastBuild < 700) return;
    if (!force && now - this.lastBuild < 150) return;
    this.lastBuild = now;
    this.lastCam.copy(camLocal);
    this.dirty = false;
    if (moved > 200 * 200) {
      this.anchor.set(Math.round(camLocal.x / 64) * 64, Math.round(camLocal.y / 64) * 64, Math.round(camLocal.z / 64) * 64);
    }
    this.group.position.copy(this.anchor);
    const cx = camLocal.x - this.anchor.x, cy = camLocal.y - this.anchor.y, cz = camLocal.z - this.anchor.z;
    const Q = this.quality;
    // count first
    const hiCount = new Int32Array(16), loCount = new Int32Array(16);
    const plan = [];
    for (const nd of this.nodes.values()) {
      const ox = nd.center.x - this.anchor.x, oy = nd.center.y - this.anchor.y, oz = nd.center.z - this.anchor.z;
      const dn = Math.hypot(ox - cx, oy - cy, oz - cz);
      plan.push([nd, ox, oy, oz, dn]);
    }
    const decisions = [];
    const cl = this.clearings.map((c) => [c.p.x - this.anchor.x, c.p.y - this.anchor.y, c.p.z - this.anchor.z, c.r]);
    for (const [nd, ox, oy, oz, dn] of plan) {
      const d = nd.data, n = nd.n;
      const dec = new Uint8Array(n); // 0 skip, 1 hi, 2 lo
      const near = cl.filter((c) => Math.hypot(ox - c[0], oy - c[1], oz - c[2]) < c[3] + 700);
      for (let i = 0; i < n; i++) {
        const o = i * 8, t = d[o];
        if (this.removed.size && this.removed.has(nd.key + ':' + i)) continue;
        if (near.length && t !== ST.PEBBLE) {
          let blocked = false;
          for (const c of near) {
            const r = t === ST.GRASS || t === ST.PLANT ? c[3] * 0.45 : t <= ST.DEAD ? c[3] + 3 : c[3];
            const ex = ox + d[o + 1] - c[0], ey = oy + d[o + 2] - c[1], ez = oz + d[o + 3] - c[2];
            if (ex * ex + ey * ey + ez * ez < r * r) { blocked = true; break; }
          }
          if (blocked) continue;
        }
        const x = ox + d[o + 1] - cx, y = oy + d[o + 2] - cy, z = oz + d[o + 3] - cz;
        const dist = Math.sqrt(x * x + y * y + z * z);
        let v = 0;
        if (t <= ST.DEAD) {
          if (dist < HI.tree) v = 1;
          else if (dist < Q.treeDist && (dist < 1100 || d[o + 6] > (dist - 1100) / (Q.treeDist - 1100))) v = 2;
        } else if (t === ST.BOULDER) v = dist < HI.boulder ? 1 : dist < 1400 ? 2 : 0;
        else if (t === ST.IRON || t === ST.CRYSTAL) v = dist < 1200 ? 1 : 0;
        else if (t === ST.BUSH) v = dist < HI.bush ? 1 : 0;
        else if (t === ST.PEBBLE) v = dist < HI.pebble ? 1 : 0;
        else if (t === ST.PLANT) v = dist < HI.plant ? 1 : 0;
        else if (t === ST.GRASS) v = dist < Q.grassDist && d[o + 6] < Q.density * (1.15 - dist / Q.grassDist * 0.5) ? 1 : 0;
        if (v === 1) hiCount[t]++; else if (v === 2) loCount[t]++;
        dec[i] = v;
      }
      decisions.push(dec);
    }
    // allocate
    const W = {};
    for (let t = 0; t < 12; t++) {
      if (!hiCount[t] && !loCount[t]) { const M = this.meshes[t]; if (M) { for (const m of [...(M.hi || []), ...(M.lo || [])]) m.count = 0; } continue; }
      const M = this._ensure(t, hiCount[t], loCount[t]);
      W[t] = { M, hi: 0, lo: 0 };
    }
    let k = 0;
    for (const [nd, ox, oy, oz] of plan) {
      const dec = decisions[k++];
      const d = nd.data, b = nd.basis;
      for (let i = 0; i < nd.n; i++) {
        const v = dec[i];
        if (!v) continue;
        const o = i * 8, t = d[o];
        const w = W[t];
        const arr = v === 1 ? w.M.hi[0].instanceMatrix.array : w.M.lo[0].instanceMatrix.array;
        const j = (v === 1 ? w.hi++ : w.lo++) * 16;
        const bi = i * 9;
        arr[j] = b[bi]; arr[j + 1] = b[bi + 1]; arr[j + 2] = b[bi + 2]; arr[j + 3] = 0;
        arr[j + 4] = b[bi + 3]; arr[j + 5] = b[bi + 4]; arr[j + 6] = b[bi + 5]; arr[j + 7] = 0;
        arr[j + 8] = b[bi + 6]; arr[j + 9] = b[bi + 7]; arr[j + 10] = b[bi + 8]; arr[j + 11] = 0;
        arr[j + 12] = ox + d[o + 1]; arr[j + 13] = oy + d[o + 2]; arr[j + 14] = oz + d[o + 3]; arr[j + 15] = 1;
      }
    }
    for (const t in W) {
      const w = W[t];
      if (w.M.hi) { for (const m of w.M.hi) m.count = w.hi; w.M.hi[0].instanceMatrix.needsUpdate = true; w.M.hi[0].instanceMatrix.clearUpdateRanges?.(); }
      if (w.M.lo) { for (const m of w.M.lo) m.count = w.lo; w.M.lo[0].instanceMatrix.needsUpdate = true; }
    }
  }

  // ray in planet space. returns nearest mineable hit
  raycast(o, dir, maxDist) {
    let best = null;
    for (const nd of this.nodes.values()) {
      const dx = nd.center.x - o.x, dy = nd.center.y - o.y, dz = nd.center.z - o.z;
      if (dx * dx + dy * dy + dz * dz > (maxDist + 700) ** 2) continue;
      const d = nd.data;
      for (let i = 0; i < nd.n; i++) {
        const k = i * 8, t = d[k];
        if (t === ST.GRASS) continue;
        const K = KINDS[t];
        const px = nd.center.x + d[k + 1], py = nd.center.y + d[k + 2], pz = nd.center.z + d[k + 3];
        const sc = d[k + 4];
        // test a sphere at the object's "body" (trunk at chest height for trees)
        const up = 1 / Math.hypot(px, py, pz);
        const lift = t <= ST.DEAD ? 1.4 : t === ST.CRYSTAL ? 0.8 * sc : t === ST.BOULDER ? 0.45 * sc : t === ST.IRON ? 0.4 * sc : 0.3 * sc;
        const cx = px + px * up * lift - o.x, cy = py + py * up * lift - o.y, cz = pz + pz * up * lift - o.z;
        const tca = cx * dir.x + cy * dir.y + cz * dir.z;
        if (tca < 0 || tca > maxDist + 3) continue;
        const d2 = cx * cx + cy * cy + cz * cz - tca * tca;
        const rr = K.hitR * (t <= ST.DEAD ? Math.max(0.8, sc) : sc);
        if (d2 > rr * rr) continue;
        const thc = Math.sqrt(rr * rr - d2);
        const th = tca - thc;
        if (th > maxDist) continue;
        if (this.removed.has(nd.key + ':' + i)) continue;
        if (this.clearings.length && this.inClearing(px, py, pz, t)) continue;
        if (!best || th < best.dist) best = { key: nd.key, index: i, type: t, dist: Math.max(0, th), pos: new THREE.Vector3(px, py, pz), scale: sc, lift };
      }
    }
    return best;
  }

  remove(hit) { this.removed.add(hit.key + ':' + hit.index); this.dirty = true; }
  inClearing(x, y, z, t) {
    for (const c of this.clearings) {
      const r = t === ST.GRASS || t === ST.PLANT ? c.r * 0.45 : t <= ST.DEAD ? c.r + 3 : c.r;
      if ((x - c.p.x) ** 2 + (y - c.p.y) ** 2 + (z - c.p.z) ** 2 < r * r) return true;
    }
    return false;
  }

  // collision circles near a planet-space position
  colliders(p, radius, out) {
    out.length = 0;
    for (const nd of this.nodes.values()) {
      const dx = nd.center.x - p.x, dy = nd.center.y - p.y, dz = nd.center.z - p.z;
      if (dx * dx + dy * dy + dz * dz > (radius + 700) ** 2) continue;
      const d = nd.data;
      for (let i = 0; i < nd.n; i++) {
        const k = i * 8, t = d[k];
        const K = KINDS[t];
        if (!K || !K.col) continue;
        const x = nd.center.x + d[k + 1], y = nd.center.y + d[k + 2], z = nd.center.z + d[k + 3];
        const ex = x - p.x, ey = y - p.y, ez = z - p.z;
        const r = K.col * (t <= ST.DEAD ? Math.max(0.8, d[k + 4]) : d[k + 4]);
        if (ex * ex + ey * ey + ez * ez > (radius + r) ** 2) continue;
        if (this.removed.has(nd.key + ':' + i)) continue;
        if (this.clearings.length && this.inClearing(x, y, z, t)) continue;
        out.push({ x, y, z, r, h: t <= ST.DEAD ? 20 : r * 1.4 });
      }
    }
    return out;
  }

  // nearby resource locations for the scanner
  scan(p, radius) {
    const found = [];
    for (const nd of this.nodes.values()) {
      const dx = nd.center.x - p.x, dy = nd.center.y - p.y, dz = nd.center.z - p.z;
      if (dx * dx + dy * dy + dz * dz > (radius + 700) ** 2) continue;
      const d = nd.data;
      for (let i = 0; i < nd.n; i++) {
        const k = i * 8, t = d[k];
        if (t !== ST.IRON && t !== ST.CRYSTAL) continue;
        const x = nd.center.x + d[k + 1], y = nd.center.y + d[k + 2], z = nd.center.z + d[k + 3];
        const e = Math.hypot(x - p.x, y - p.y, z - p.z);
        if (e > radius || this.removed.has(nd.key + ':' + i)) continue;
        if (this.clearings.length && this.inClearing(x, y, z, t)) continue;
        found.push({ type: t, pos: new THREE.Vector3(x, y, z), dist: e });
      }
    }
    return found;
  }
}

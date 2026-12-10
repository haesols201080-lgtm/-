// Terrain chunk builder. Runs inside Web Workers (bundled into a blob by the build).
// Produces mesh buffers for one quadtree node of a cube-sphere planet, an ocean/lava
// surface where needed, and scattered object placements (trees, rocks, grass...).
import { createHeightSampler, cubeToSphere, smooth } from './planetgen.js';
import { mulberry32, hashInts } from '../core/noise.js';

const planets = new Map();
const dir = [0, 0, 0];

// Scatter type ids (keep in sync with world/scatter.js)
export const ST = { BROAD: 0, CONIFER: 1, PALM: 2, ALIEN: 3, DEAD: 4, BOULDER: 5, IRON: 6, CRYSTAL: 7, BUSH: 8, PEBBLE: 9, PLANT: 10, GRASS: 11 };

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'planet') {
    planets.set(m.id, { P: m.params, S: createHeightSampler(m.params) });
    return;
  }
  if (m.type === 'drop') { planets.delete(m.id); return; }
  if (m.type === 'chunk') {
    const pl = planets.get(m.pid);
    if (!pl) { self.postMessage({ type: 'chunk', jobId: m.jobId, failed: true }); return; }
    const out = buildChunk(pl, m);
    self.postMessage(out, out.transfer);
    delete out.transfer;
  }
};

function buildChunk(pl, job) {
  const { P, S } = pl;
  const R = P.radius;
  const res = job.res;
  const N = res + 1, B = res + 3;
  const minWL = job.minWL;
  // heights + positions on a grid with a 1-vertex border (for seamless normals)
  const gp = new Float64Array(B * B * 3);
  const gh = new Float64Array(B * B);
  const gm = new Float32Array(B * B);
  const gt = new Float32Array(B * B);
  const gd = new Float64Array(B * B * 3);
  let minH = 1e9, maxH = -1e9;
  for (let j = 0; j < B; j++) {
    const v = job.y0 + ((j - 1) / res) * job.size;
    for (let i = 0; i < B; i++) {
      const u = job.x0 + ((i - 1) / res) * job.size;
      cubeToSphere(job.face, u, v, dir);
      const h = S.height(dir[0], dir[1], dir[2], minWL);
      const k = j * B + i;
      gh[k] = h; gm[k] = S.moist; gt[k] = S.temp;
      const r = R + h;
      gp[k * 3] = dir[0] * r; gp[k * 3 + 1] = dir[1] * r; gp[k * 3 + 2] = dir[2] * r;
      gd[k * 3] = dir[0]; gd[k * 3 + 1] = dir[1]; gd[k * 3 + 2] = dir[2];
      if (i > 0 && j > 0 && i < B - 1 && j < B - 1) { if (h < minH) minH = h; if (h > maxH) maxH = h; }
    }
  }
  // centre of the node (double precision) and texture anchor
  const ci = ((N - 1) >> 1) + 1;
  const ck = ci * B + ci;
  const cx = gp[ck * 3], cy = gp[ck * 3 + 1], cz = gp[ck * 3 + 2];
  const ax = Math.round(cx / 1024) * 1024, ay = Math.round(cy / 1024) * 1024, az = Math.round(cz / 1024) * 1024;

  const L = 4 * res; // skirt loop length
  const V = N * N + L;
  const pos = new Float32Array(V * 3), nrm = new Float32Array(V * 3), data = new Float32Array(V * 4), tex = new Float32Array(V * 3);
  const gn = new Float32Array(B * B * 3); // normals for interior grid (only N*N used)
  let br = 0;
  for (let j = 1; j <= N; j++) {
    for (let i = 1; i <= N; i++) {
      const k = j * B + i;
      const kl = k - 1, kr = k + 1, kd = k - B, ku = k + B;
      const ex = gp[kr * 3] - gp[kl * 3], ey = gp[kr * 3 + 1] - gp[kl * 3 + 1], ez = gp[kr * 3 + 2] - gp[kl * 3 + 2];
      const fx = gp[ku * 3] - gp[kd * 3], fy = gp[ku * 3 + 1] - gp[kd * 3 + 1], fz = gp[ku * 3 + 2] - gp[kd * 3 + 2];
      let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const ux = gd[k * 3], uy = gd[k * 3 + 1], uz = gd[k * 3 + 2];
      let slope = nx * ux + ny * uy + nz * uz;
      if (slope < 0) { nx = -nx; ny = -ny; nz = -nz; slope = -slope; }
      gn[k * 3] = nx; gn[k * 3 + 1] = ny; gn[k * 3 + 2] = nz;
      const o = (j - 1) * N + (i - 1);
      const px = gp[k * 3] - cx, py = gp[k * 3 + 1] - cy, pz = gp[k * 3 + 2] - cz;
      pos[o * 3] = px; pos[o * 3 + 1] = py; pos[o * 3 + 2] = pz;
      const d2 = px * px + py * py + pz * pz; if (d2 > br) br = d2;
      nrm[o * 3] = nx; nrm[o * 3 + 1] = ny; nrm[o * 3 + 2] = nz;
      data[o * 4] = gh[k]; data[o * 4 + 1] = gm[k]; data[o * 4 + 2] = slope; data[o * 4 + 3] = gt[k];
      tex[o * 3] = gp[k * 3] - ax; tex[o * 3 + 1] = gp[k * 3 + 1] - ay; tex[o * 3 + 2] = gp[k * 3 + 2] - az;
    }
  }
  // skirts: walk the boundary CCW (seen from outside) and drop each vertex inward
  const loop = boundaryLoop(res);
  const skirt = job.sizeM * 0.03 + 4;
  for (let s = 0; s < L; s++) {
    const g = loop[s];
    const gi = (g % N) + 1, gj = ((g / N) | 0) + 1;
    const k = gj * B + gi;
    const o = N * N + s;
    const r = R + gh[k] - skirt;
    const X = gd[k * 3] * r, Y = gd[k * 3 + 1] * r, Z = gd[k * 3 + 2] * r;
    pos[o * 3] = X - cx; pos[o * 3 + 1] = Y - cy; pos[o * 3 + 2] = Z - cz;
    nrm[o * 3] = gn[k * 3]; nrm[o * 3 + 1] = gn[k * 3 + 1]; nrm[o * 3 + 2] = gn[k * 3 + 2];
    data[o * 4] = gh[k]; data[o * 4 + 1] = gm[k]; data[o * 4 + 2] = data[g * 4 + 2]; data[o * 4 + 3] = gt[k];
    tex[o * 3] = X - ax; tex[o * 3 + 1] = Y - ay; tex[o * 3 + 2] = Z - az;
  }

  const out = {
    type: 'chunk', jobId: job.jobId, key: job.key, pid: job.pid,
    center: [cx, cy, cz], anchor: [ax, ay, az], minH, maxH, radius: Math.sqrt(br) + skirt,
    pos, nrm, data, tex, transfer: [pos.buffer, nrm.buffer, data.buffer, tex.buffer],
  };

  // liquid surface (water / lava / nothing for ice which is part of terrain)
  if ((P.sea === 'water' || P.sea === 'lava') && minH < P.seaLevel + 2) {
    const wpos = new Float32Array(V * 3), wdep = new Float32Array(V), wtex = new Float32Array(V * 3), wn = new Float32Array(V * 3);
    const rs = R + P.seaLevel;
    for (let j = 1; j <= N; j++) for (let i = 1; i <= N; i++) {
      const k = j * B + i, o = (j - 1) * N + (i - 1);
      const X = gd[k * 3] * rs, Y = gd[k * 3 + 1] * rs, Z = gd[k * 3 + 2] * rs;
      wpos[o * 3] = X - cx; wpos[o * 3 + 1] = Y - cy; wpos[o * 3 + 2] = Z - cz;
      wn[o * 3] = gd[k * 3]; wn[o * 3 + 1] = gd[k * 3 + 1]; wn[o * 3 + 2] = gd[k * 3 + 2];
      wdep[o] = P.seaLevel - gh[k];
      wtex[o * 3] = X - ax; wtex[o * 3 + 1] = Y - ay; wtex[o * 3 + 2] = Z - az;
    }
    const wsk = job.sizeM * 0.0005 + 0.4;
    for (let s = 0; s < L; s++) {
      const g = loop[s];
      const gi = (g % N) + 1, gj = ((g / N) | 0) + 1;
      const k = gj * B + gi, o = N * N + s;
      const r = rs - wsk;
      const X = gd[k * 3] * r, Y = gd[k * 3 + 1] * r, Z = gd[k * 3 + 2] * r;
      wpos[o * 3] = X - cx; wpos[o * 3 + 1] = Y - cy; wpos[o * 3 + 2] = Z - cz;
      wn[o * 3] = gd[k * 3]; wn[o * 3 + 1] = gd[k * 3 + 1]; wn[o * 3 + 2] = gd[k * 3 + 2];
      wdep[o] = P.seaLevel - gh[k];
      wtex[o * 3] = X - ax; wtex[o * 3 + 1] = Y - ay; wtex[o * 3 + 2] = Z - az;
    }
    out.water = { pos: wpos, depth: wdep, tex: wtex, nrm: wn };
    out.transfer.push(wpos.buffer, wdep.buffer, wtex.buffer, wn.buffer);
  }

  if (job.scatter) {
    const sc = scatter(P, S, job, gp, gn, gh, gm, gt, B, N, res, cx, cy, cz);
    if (sc) { out.scatter = sc; out.transfer.push(sc.buffer); }
  }
  return out;
}

function boundaryLoop(res) {
  const N = res + 1, loop = [];
  for (let i = 0; i < res; i++) loop.push(i);                 // bottom, left -> right
  for (let j = 0; j < res; j++) loop.push(j * N + res);       // right, bottom -> top
  for (let i = res; i > 0; i--) loop.push(res * N + i);       // top, right -> left
  for (let j = res; j > 0; j--) loop.push(j * N);             // left, top -> bottom
  return loop;
}

// ---------- object scattering ----------
const STRIDE = 8; // type, x, y, z, scale, yaw, rand, extra
function scatter(P, S, job, gp, gn, gh, gm, gt, B, N, res, cx, cy, cz) {
  const kind = job.scatter;
  const rnd = mulberry32(hashInts(P.seed, job.face, job.level, Math.round(job.x0 * 1e6), Math.round(job.y0 * 1e6), kind.charCodeAt(0)));
  const area = job.sizeM * job.sizeM;
  const R = P.radius;
  const sea = P.sea === 'water' || P.sea === 'lava' || P.sea === 'ice';
  const veg = P.veg;
  const list = [];
  const push = (t, x, y, z, sc, extra = 0) => { list.push(t, x - cx, y - cy, z - cz, sc, rnd() * Math.PI * 2, rnd(), extra); };

  // bilinear grid lookup at local (fu,fv) in [0,1]
  const grid = (fu, fv) => {
    const x = fu * res, y = fv * res;
    const i = Math.min(res - 1, Math.floor(x)), j = Math.min(res - 1, Math.floor(y));
    const tx = x - i, ty = y - j;
    const k00 = (j + 1) * B + (i + 1), k10 = k00 + 1, k01 = k00 + B, k11 = k01 + 1;
    const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    G.x = gp[k00 * 3] * w00 + gp[k10 * 3] * w10 + gp[k01 * 3] * w01 + gp[k11 * 3] * w11;
    G.y = gp[k00 * 3 + 1] * w00 + gp[k10 * 3 + 1] * w10 + gp[k01 * 3 + 1] * w01 + gp[k11 * 3 + 1] * w11;
    G.z = gp[k00 * 3 + 2] * w00 + gp[k10 * 3 + 2] * w10 + gp[k01 * 3 + 2] * w01 + gp[k11 * 3 + 2] * w11;
    G.h = gh[k00] * w00 + gh[k10] * w10 + gh[k01] * w01 + gh[k11] * w11;
    G.m = gm[k00] * w00 + gm[k10] * w10 + gm[k01] * w01 + gm[k11] * w11;
    G.t = gt[k00] * w00 + gt[k10] * w10 + gt[k01] * w01 + gt[k11] * w11;
    const nx = gn[k00 * 3] * w00 + gn[k10 * 3] * w10 + gn[k01 * 3] * w01 + gn[k11 * 3] * w11;
    const ny = gn[k00 * 3 + 1] * w00 + gn[k10 * 3 + 1] * w10 + gn[k01 * 3 + 1] * w01 + gn[k11 * 3 + 1] * w11;
    const nz = gn[k00 * 3 + 2] * w00 + gn[k10 * 3 + 2] * w10 + gn[k01 * 3 + 2] * w01 + gn[k11 * 3 + 2] * w11;
    const l = Math.hypot(G.x, G.y, G.z);
    G.slope = (nx * G.x + ny * G.y + nz * G.z) / (l * (Math.hypot(nx, ny, nz) || 1));
    G.ux = G.x / l; G.uy = G.y / l; G.uz = G.z / l;
  };
  // exact surface at (fu,fv) using the full-detail height function
  const exact = (fu, fv) => {
    grid(fu, fv);
    cubeToSphere(job.face, job.x0 + fu * job.size, job.y0 + fv * job.size, dir);
    const h = S.height(dir[0], dir[1], dir[2], 0.8);
    G.h = h; G.m = S.moist; G.t = S.temp;
    G.x = dir[0] * (R + h); G.y = dir[1] * (R + h); G.z = dir[2] * (R + h);
  };
  const dry = () => !sea || G.h > P.seaLevel + 0.6;

  if (kind === 'L') {
    const nTree = Math.floor((area / 160) * Math.min(1.6, veg.tree));
    for (let n = 0; n < nTree; n++) {
      const fu = rnd(), fv = rnd();
      grid(fu, fv);
      if (G.slope < 0.86 || (sea && G.h < P.seaLevel + 1.5)) continue;
      const wet = smooth(0.28, 0.72, G.m), warm = smooth(-10, 4, G.t);
      // forest clumping via a cheap hash field on the moisture
      if (rnd() > wet * warm * Math.min(1, veg.tree)) continue;
      exact(fu, fv);
      if (!dry()) continue;
      const kinds = veg.treeKinds;
      if (!kinds.length) continue;
      let t;
      if (kinds.includes('palm') && G.h < 60 && rnd() < 0.7) t = ST.PALM;
      else if (kinds.includes('conifer') && (G.t < 6 || rnd() < 0.18)) t = ST.CONIFER;
      else if (kinds.includes('alien') && rnd() < 0.75) t = ST.ALIEN;
      else if (kinds.includes('dead')) t = ST.DEAD;
      else if (kinds.includes('broad')) t = ST.BROAD;
      else t = kinds.includes('conifer') ? ST.CONIFER : ST.BROAD;
      push(t, G.x, G.y, G.z, 0.75 + rnd() * 0.6);
    }
    const nBoulder = Math.floor(area / 3500);
    for (let n = 0; n < nBoulder; n++) {
      const fu = rnd(), fv = rnd();
      grid(fu, fv);
      if (rnd() > 0.25 + (1 - G.slope) * 2.5) continue;
      exact(fu, fv);
      if (!dry()) continue;
      push(ST.BOULDER, G.x, G.y, G.z, 1.2 + Math.pow(rnd(), 3) * 5);
    }
    const res2 = P.resources;
    const nIron = Math.floor((area / 22000) * res2.iron + rnd());
    for (let n = 0; n < nIron; n++) {
      const fu = rnd(), fv = rnd();
      exact(fu, fv);
      if (!dry() || G.slope < 0.75) continue;
      push(ST.IRON, G.x, G.y, G.z, 1 + rnd() * 0.8);
    }
    const nCry = Math.floor((area / 30000) * res2.crystal + rnd());
    for (let n = 0; n < nCry; n++) {
      const fu = rnd(), fv = rnd();
      exact(fu, fv);
      if (!dry() || G.slope < 0.7) continue;
      push(ST.CRYSTAL, G.x, G.y, G.z, 0.8 + rnd() * 0.7);
    }
  } else if (kind === 'M') {
    const nBush = Math.floor((area / 45) * Math.min(1.6, veg.bush));
    for (let n = 0; n < nBush; n++) {
      const fu = rnd(), fv = rnd();
      grid(fu, fv);
      if (G.slope < 0.8 || (sea && G.h < P.seaLevel + 0.8)) continue;
      const wet = smooth(0.15, 0.65, G.m), warm = smooth(-14, 2, G.t);
      if (rnd() > wet * warm * Math.min(1, veg.bush)) continue;
      exact(fu, fv);
      if (!dry()) continue;
      push(rnd() < 0.55 ? ST.BUSH : ST.PLANT, G.x, G.y, G.z, 0.6 + rnd() * 0.8);
    }
    const nPeb = Math.floor(area / 70);
    for (let n = 0; n < nPeb; n++) {
      const fu = rnd(), fv = rnd();
      grid(fu, fv);
      if (rnd() > 0.35 + (1 - G.slope) * 3) continue;
      exact(fu, fv);
      if (!dry()) continue;
      push(ST.PEBBLE, G.x, G.y, G.z, 0.25 + Math.pow(rnd(), 2) * 0.9);
    }
  } else if (kind === 'G') {
    const dens = veg.grass;
    if (dens > 0.01) {
      const nG = Math.floor((area / 0.9) * Math.min(1.3, dens));
      for (let n = 0; n < nG; n++) {
        const fu = rnd(), fv = rnd();
        grid(fu, fv);
        if (G.slope < 0.82 || (sea && G.h < P.seaLevel + 0.4)) continue;
        const wet = smooth(0.18, 0.55, G.m) * smooth(-6, 3, G.t);
        if (rnd() > wet * Math.min(1, dens) * 1.15) continue;
        push(ST.GRASS, G.x, G.y, G.z, 0.7 + rnd() * 0.6, G.m);
      }
    }
  }
  if (!list.length) return null;
  return new Float32Array(list);
}
const G = { x: 0, y: 0, z: 0, h: 0, m: 0, t: 0, slope: 1, ux: 0, uy: 0, uz: 0 };

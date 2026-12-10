// Seeded 3D simplex noise with analytic derivatives, plus small RNG/hash helpers.
// Shared by the main thread and the terrain workers, so it must stay dependency-free.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashInts(...vals) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < vals.length; i++) {
    let v = vals[i] | 0;
    h ^= v & 0xff; h = Math.imul(h, 16777619);
    h ^= (v >>> 8) & 0xff; h = Math.imul(h, 16777619);
    h ^= (v >>> 16) & 0xff; h = Math.imul(h, 16777619);
    h ^= (v >>> 24) & 0xff; h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}

export function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Fast 3D integer hash -> [0,1)
export function hash3(x, y, z, seed) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) + Math.imul(seed | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const GRAD = new Float64Array([
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
]);
const F3 = 1 / 3, G3 = 1 / 6;

export class Noise3 {
  constructor(seed) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.perm = new Uint8Array(512);
    this.g = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { this.perm[i] = p[i & 255]; this.g[i] = (this.perm[i] % 12) * 3; }
  }

  // Returns noise in ~[-1,1]. If d (array of 3) is given, writes the gradient into it.
  noise(x, y, z, d) {
    const perm = this.perm, gi = this.g;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const x0 = x - (i - t), y0 = y - (j - t), z0 = z - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    const g0 = gi[ii + perm[jj + perm[kk]]];
    const g1 = gi[ii + i1 + perm[jj + j1 + perm[kk + k1]]];
    const g2 = gi[ii + i2 + perm[jj + j2 + perm[kk + k2]]];
    const g3 = gi[ii + 1 + perm[jj + 1 + perm[kk + 1]]];
    let n = 0, dx = 0, dy = 0, dz = 0;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 > 0) {
      const gx = GRAD[g0], gy = GRAD[g0 + 1], gz = GRAD[g0 + 2];
      const gd = gx * x0 + gy * y0 + gz * z0;
      const t2 = t0 * t0, t4 = t2 * t2;
      n += t4 * gd;
      if (d) { const c = -8 * t2 * t0 * gd; dx += c * x0 + t4 * gx; dy += c * y0 + t4 * gy; dz += c * z0 + t4 * gz; }
    }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 > 0) {
      const gx = GRAD[g1], gy = GRAD[g1 + 1], gz = GRAD[g1 + 2];
      const gd = gx * x1 + gy * y1 + gz * z1;
      const t2 = t1 * t1, t4 = t2 * t2;
      n += t4 * gd;
      if (d) { const c = -8 * t2 * t1 * gd; dx += c * x1 + t4 * gx; dy += c * y1 + t4 * gy; dz += c * z1 + t4 * gz; }
    }
    let tt2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (tt2 > 0) {
      const gx = GRAD[g2], gy = GRAD[g2 + 1], gz = GRAD[g2 + 2];
      const gd = gx * x2 + gy * y2 + gz * z2;
      const t2 = tt2 * tt2, t4 = t2 * t2;
      n += t4 * gd;
      if (d) { const c = -8 * t2 * tt2 * gd; dx += c * x2 + t4 * gx; dy += c * y2 + t4 * gy; dz += c * z2 + t4 * gz; }
    }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 > 0) {
      const gx = GRAD[g3], gy = GRAD[g3 + 1], gz = GRAD[g3 + 2];
      const gd = gx * x3 + gy * y3 + gz * z3;
      const t2 = t3 * t3, t4 = t2 * t2;
      n += t4 * gd;
      if (d) { const c = -8 * t2 * t3 * gd; dx += c * x3 + t4 * gx; dy += c * y3 + t4 * gy; dz += c * z3 + t4 * gz; }
    }
    if (d) { d[0] = dx * 32; d[1] = dy * 32; d[2] = dz * 32; }
    return n * 32;
  }
}

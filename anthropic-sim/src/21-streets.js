// ===================== streets: raised sidewalks, asphalt, curbs, gutters, lane markings, crosswalks =====================
// Ground plan comes from tools/ground.mjs (union of OSM streets with curbs placed from the mapped sidewalks).
const SWY = .15; // curb height: sidewalks are 15 cm above the roadway
const PAINT = { cov: new Set(typeof SFL !== 'undefined' ? SFL.cov : []) };
function shapeFromPoly(p) {
  const toV = a => { const v = []; for (let i = 0; i < a.length; i += 2) v.push(new THREE.Vector2(a[i], -a[i + 1])); return v; };
  const s = new THREE.Shape(toV(p.o)); for (const h of p.h) s.holes.push(new THREE.Path(toV(h))); return s;
}
function polyGeo(list, y) { const g = new THREE.ShapeGeometry(list.map(shapeFromPoly)); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); g.computeVertexNormals(); return g; }
function offsetLine(pts, off) {
  if (!off) return pts;
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; let mit = 1;
    if (i > 0 && i < pts.length - 1) { const d1x = p[0] - a[0], d1z = p[1] - a[1], l1 = Math.hypot(d1x, d1z) || 1; mit = 1 / Math.max(.5, (-tz) * (-d1z / l1) + tx * (d1x / l1)); }
    return [p[0] + (-tz) * off * mit, p[1] + tx * off * mit];
  });
}
// 0.5 m raster of the roadway (anti-aliased, sampled bilinearly) for fast "is this asphalt?" queries
function buildRoadMask() {
  const R = SFG.R + 5, res = .5, N = Math.ceil(2 * R / res);
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(1 / res, 0, 0, 1 / res, R / res, R / res); g.fillStyle = '#fff'; g.beginPath();
  const ring = a => { g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); };
  for (const p of SFG.road) { ring(p.o); for (const h of p.h) ring(h); }
  g.fill('evenodd');
  const d = g.getImageData(0, 0, N, N).data, m = new Uint8Array(N * N); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
  CITY.mask = { m, N, R, res };
}
function roadCover(x, z) {
  const M = CITY.mask; if (!M) return 0; const fx = (x + M.R) / M.res - .5, fz = (z + M.R) / M.res - .5;
  const i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= M.N - 1 || j >= M.N - 1) return 0;
  const u = fx - i, v = fz - j, m = M.m, N = M.N;
  return ((m[j * N + i] * (1 - u) + m[j * N + i + 1] * u) * (1 - v) + (m[(j + 1) * N + i] * (1 - u) + m[(j + 1) * N + i + 1] * u) * v) / 255;
}
const onRoad = (x, z) => roadCover(x, z) > .5;

// lane layout across a street, offsets measured to the right of the way direction (+ = right)
function roadSection(r) {
  const hw = r.hw, out = { lanes: [], park: [], bike: [], buffers: [], center: null };
  let right = hw, left = -hw;
  const cy = r.cyl || [0, 0], pk = r.pk || 0;
  const side = (s) => { // s = 1 right, -1 left
    const hasB = s > 0 ? cy[1] : cy[0], hasP = pk & (s > 0 ? 2 : 1);
    let e = s > 0 ? right : left;
    if (hasB) { const bw = hasB === 2 ? 2.0 : 1.6; out.bike.push({ o0: e - s * bw, o1: e, s }); e -= s * bw; if (hasP) { out.buffers.push({ o0: e - s * .9, o1: e, s }); e -= s * .9; } }
    if (hasP) { out.park.push({ o0: e - s * 2.3, o1: e, s }); e -= s * 2.3; }
    if (s > 0) right = e; else left = e;
  };
  side(1); side(-1);
  const nl = r.l || ({ primary: 4, secondary: 3, tertiary: 2, residential: 2 }[r.k] || 2);
  let W = right - left; if (W < nl * 2.7 && out.park.length) { // not enough room: drop parking
    for (const p of out.park) { if (p.s > 0) right = Math.max(right, p.o1); else left = Math.min(left, p.o0); } out.park = []; W = right - left;
  }
  const lw = W / nl;
  const dirOf = k => r.ow ? r.ow : ((left + lw * (k + .5)) > (left + right) / 2 ? 1 : -1);
  for (let k = 0; k < nl; k++) out.lanes.push({ o0: left + lw * k, o1: left + lw * (k + 1), dir: dirOf(k) });
  if (!r.ow) out.center = (left + right) / 2;
  if (r.bus && nl >= (r.ow ? 2 : 4)) { // curb-side red transit lane(s)
    if (r.ow) { const L = r.ow > 0 ? out.lanes[out.lanes.length - 1] : out.lanes[0]; if (L) L.bus = 1; }
    else { out.lanes[0].bus = 1; out.lanes[out.lanes.length - 1].bus = 1; }
  }
  out.left = left; out.right = right; out.lw = lw;
  return out;
}

function decalTex(draw, w = 256, h = 512) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

function buildStreets(S) {
  const sc = S.scene; buildRoadMask();
  S.groundY = (x, z) => (Math.hypot(x, z) < SFG.R - 2 && onRoad(x, z)) ? 0 : SWY;
  // ---- land, roadway, far ground, water ----
  const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = !!o.cast; sc.add(m); return m; };
  add(polyGeo(SFG.land, SWY), G('sidewalk'));
  add(polyGeo(SFG.outer, SWY), G('sidewalk'));
  add(polyGeo(SFG.road, 0), G('asphalt'));
  if (SFG.shore) {
    const sh = SFG.shore; CITY.shore = sh;
    const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), std({ color: 0x2f4652, roughness: .08, metalness: .3, envI: 1.3 }));
    water.rotation.x = -Math.PI / 2; water.position.set(sh.x + sh.nx * 4502, -1.4, sh.z + sh.nz * 4502); water.receiveShadow = true; sc.add(water);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(6000, 1.6, 1.2), M('concrete')); wall.position.set(sh.x + sh.nx * .6, SWY - .8, sh.z + sh.nz * .6); wall.rotation.y = Math.atan2(sh.nx, sh.nz); sc.add(wall);
  }
  // ---- curbs (vertical face + top) and concrete gutters along every curb line ----
  const face = new GeoBuf(), top = new GeoBuf(), gut = new GeoBuf();
  for (const p of SFG.road) for (const ring of [p.o, ...p.h]) {
    const pts = flatPts(ring), n = pts.length; if (n < 3) continue;
    let vote = 0;
    for (let k = 0; k < n; k++) { const a = pts[k], b = pts[(k + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; vote += roadCover(mx - tz * .8, mz + tx * .8) - roadCover(mx + tz * .8, mz - tx * .8); }
    const sg = vote >= 0 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const a = pts[k], b = pts[(k + 1) % n]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .01) continue;
      if (Math.hypot(a[0], a[1]) > SFG.R - 1.5 && Math.hypot(b[0], b[1]) > SFG.R - 1.5) continue;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz * sg, nz = tx * sg; // n points into the roadway
      quadOut(face, [a[0], -.02, a[1]], [b[0], -.02, b[1]], [b[0], SWY, b[1]], [a[0], SWY, a[1]], [nx, 0, nz], [0, 0], [L, 0], [L, .17], [0, .17]);
      const w = .16, y = SWY + .002;
      quadOut(top, [a[0], y, a[1]], [b[0], y, b[1]], [b[0] - nx * w, y, b[1] - nz * w], [a[0] - nx * w, y, a[1] - nz * w], [0, 1, 0], [0, 0], [L, 0], [L, w], [0, w]);
      const gw = .46, gy = .003;
      quadOut(gut, [a[0], gy, a[1]], [b[0], gy, b[1]], [b[0] + nx * gw, gy, b[1] + nz * gw], [a[0] + nx * gw, gy, a[1] + nz * gw], [0, 1, 0], [0, 0], [L, 0], [L, gw], [0, gw]);
    }
  }
  const curbMat = groundMat('concrete', { tint: [.42, .41, .39], poly: 1 });
  add(face.geo(), std({ t: T('plaster'), color: 0x7d7a74, roughness: .9, ns: .6 })); add(top.geo(), curbMat); add(gut.geo(), groundMat('concrete', { tint: [.25, .245, .235], poly: 1, mamt: .16, macro: 3, key: 'gut' }));

  // ---- elevated decks (bus ramp, freeway links) ----
  const deckB = new Batch();
  for (const r of CITY.R) {
    if (!r.br || !VEH_K.includes(r.k)) continue;
    const y = 6 + r.br * 3.2; const gb = new GeoBuf(); ribbon(gb, r.pts, r.w, y + .55, 8);
    deckB.add(G('asphalt'), gb.geo());
    for (const s of samplePoly(r.pts, 1.5)) deckB.box(M('concrete'), s.x, y, s.z, 1.6, 1.1, r.w + .6, Math.atan2(-s.tz, s.tx) + Math.PI / 2);
    for (const s of samplePoly(r.pts, 28)) { if (!buildingAt(s.x, s.z)) { deckB.box(M('concrete'), s.x, y / 2, s.z, 1.4, y, 1.4); S.col.box(s.x, s.z, 1.4, 1.4, 0, -1, y); } }
  }
  deckB.build(sc);

  // ---- markings ----
  const mW = new GeoBuf(), mY = new GeoBuf(), mG = new GeoBuf(), mR = new GeoBuf();
  const dec = { bike: [], bus: [], arrow: [] };
  S.parkSlots = [];
  const MY = .006;
  const run = (gb, r, ss, o, w, dash, skipNear = 2) => { // paint a line at lateral offset o along samples ss
    let pts = []; const flush = () => { if (pts.length > 1) ribbon(gb, pts, w, MY, 4); pts = []; };
    for (const s of ss) {
      const x = s.x + (-s.tz) * o, z = s.z + s.tx * o;
      const on = !dash || (s.d % dash[1]) < dash[0];
      if (!on || insideOtherRoad(x, z, r, -skipNear, true) || !onRoad(x, z)) { flush(); continue; }
      pts.push([x, z]);
    }
    flush();
  };
  const nearX = (s, r, d) => !!insideOtherRoad(s.x + s.tx * d, s.z + s.tz * d, r, -1, true) || !!insideOtherRoad(s.x - s.tx * d, s.z - s.tz * d, r, -1, true);
  for (const r of CITY.R) {
    if (r.br || !['primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(r.k) || r.pts.length < 2) continue;
    const sec = roadSection(r); r.sec = sec;
    const ss = samplePoly(r.pts, .5);
    const meas = PAINT.cov.has(r.i); // lane paint of this street was measured on the 2025 aerial photo
    if (!meas && ['primary', 'secondary', 'tertiary'].includes(r.k)) {
      // lane separators (same direction): 3 m dash, 9 m gap — solid near intersections
      for (let k = 1; k < sec.lanes.length; k++) { const A = sec.lanes[k - 1], B = sec.lanes[k]; if (A.dir !== B.dir) continue; run(mW, r, ss, A.o1, .1, [3, 12]); }
      if (sec.center != null) { run(mY, r, ss, sec.center - .11, .1, null); run(mY, r, ss, sec.center + .11, .1, null); }
      // red transit-only lanes
      for (const L of sec.lanes) if (L.bus) { run(mR, r, ss, (L.o0 + L.o1) / 2, (L.o1 - L.o0) - .2, null, 0); for (const s of samplePoly(r.pts, 70)) { if (nearX(s, r, 12)) continue; const o = (L.o0 + L.o1) / 2; dec.bus.push({ x: s.x - s.tz * o, z: s.z + s.tx * o, yaw: Math.atan2(s.tx * L.dir, s.tz * L.dir) }); } }
    }
    // bikeways: edge line, buffer hatching, green conflict zones near intersections, bike symbols
    for (const b of sec.bike) {
      const inner = b.s > 0 ? b.o0 : b.o1; if (!meas) run(mW, r, ss, inner, .12, null);
      const dir = r.ow || b.s;
      let gp = []; const fl = () => { if (gp.length > 1) ribbon(mG, gp, Math.abs(b.o1 - b.o0) - .15, MY - .001, 4); gp = []; };
      const ng = typeof SFN !== 'undefined' && SFN.green[r.i], allG = ng && ng[b.s > 0 ? 1 : 0] > .35; // green along the whole block where the aerial photo shows it
      if (!meas) { for (const s of ss) { const o = (b.o0 + b.o1) / 2, x = s.x - s.tz * o, z = s.z + s.tx * o; if ((allG || nearX(s, r, 14)) && !insideOtherRoad(x, z, r, -1, true) && onRoad(x, z)) gp.push([x, z]); else fl(); } fl(); }
      for (const s of samplePoly(r.pts, 45)) { if (nearX(s, r, 16)) continue; const o = (b.o0 + b.o1) / 2; dec.bike.push({ x: s.x - s.tz * o, z: s.z + s.tx * o, yaw: Math.atan2(s.tx * dir, s.tz * dir) }); }
    }
    for (const bf of sec.buffers) {
      if (meas) continue;
      run(mW, r, ss, bf.s > 0 ? bf.o0 : bf.o1, .1, null);
      for (const s of samplePoly(r.pts, 3)) { if (nearX(s, r, 4)) continue; const o = (bf.o0 + bf.o1) / 2, x = s.x - s.tz * o, z = s.z + s.tx * o; if (!onRoad(x, z)) continue; const a = Math.PI / 4; const dx = Math.cos(a) * s.tx - Math.sin(a) * (-s.tz), dz = Math.cos(a) * s.tz - Math.sin(a) * s.tx; ribbon(mW, [[x - dx * .55, z - dz * .55], [x + dx * .55, z + dz * .55]], .1, MY, 1); }
    }
    // parking spaces → parked cars later
    for (const p of sec.park) {
      const o = (p.o0 + p.o1) / 2; let s0 = null;
      for (const s of samplePoly(r.pts, 6.4)) {
        const x = s.x - s.tz * o, z = s.z + s.tx * o;
        if (nearX(s, r, 9) || !onRoad(x, z)) continue;
        const dir = r.ow || (p.s > 0 ? 1 : -1);
        S.parkSlots.push({ x, z, yaw: Math.atan2(s.tx * dir, s.tz * dir), r });
      }
    }
  }
  // ---- paint measured on the NOAA 2025 aerial photo (tools/ortho-lanes.py, tools/ortho-crossings.py) ----
  const subPoly = (P, d0, d1) => { // the part of polyline P between distances d0 and d1
    const out = []; let acc = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
      const t0 = clamp((d0 - acc) / L, 0, 1), t1 = clamp((d1 - acc) / L, 0, 1);
      if (t1 > t0) { const A = [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0], B = [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1]; if (!out.length) out.push(A); out.push(B); }
      acc += L; if (acc >= d1) break;
    }
    return out;
  };
  const clipRoad = (gb, P, w) => { // paint only where there is roadway under it
    let cur = []; const fl = () => { if (cur.length > 1) ribbon(gb, cur, w, MY, 4); cur = []; };
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .5));
      for (let k = (i ? 1 : 0); k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; if (onRoad(x, z)) cur.push([x, z]); else fl(); }
    }
    fl();
  };
  if (typeof SFL !== 'undefined') {
    for (const L of SFL.lines) {
      const gb = L.c === 'y' ? mY : mW;
      const parts = L.dashes ? L.dashes.map(([d0, d1]) => subPoly(L.p, d0, d1)) : [L.p];
      for (const P of parts) {
        if (P.length < 2) continue;
        if (L.c === 'y') { ribbon(mY, P, .1, MY, 4, -.1); ribbon(mY, P, .1, MY, 4, .1); } else clipRoad(gb, P, .11);
      }
    }
    for (const B of SFL.bands) clipRoad(B.c === 'g' ? mG : mR, B.p, Math.max(.5, B.o1 - B.o0 - .1));
  }
  if (typeof SFX !== 'undefined') {
    for (const c of SFX) {
      const [cx, cz] = c.c, [ux, uz] = c.u, wx = -uz, wz = ux, [w0, w1] = c.w; let [u0, u1] = c.b;
      const at = (w, u) => [cx + wx * w + ux * u, cz + wz * w + uz * u];
      // bars: square to the street, all the same length, on the measured spacing and phase
      let k = Math.ceil((w0 + .25 + c.bw / 2 - c.ph) / c.per);
      for (; ; k++) {
        const wc = c.ph + k * c.per; if (wc + c.bw / 2 > w1 - .25) break;
        let a0 = u0, a1 = u1; // pull bar ends off a bulb-out or a corner
        while (a1 - a0 > 1.5 && !(onRoad(...at(wc - c.bw / 2, a0)) && onRoad(...at(wc + c.bw / 2, a0)))) a0 += .1;
        while (a1 - a0 > 1.5 && !(onRoad(...at(wc - c.bw / 2, a1)) && onRoad(...at(wc + c.bw / 2, a1)))) a1 -= .1;
        if (a1 - a0 < 1.5) continue;
        const A = at(wc - c.bw / 2, a0), B = at(wc + c.bw / 2, a0), C = at(wc + c.bw / 2, a1), D = at(wc - c.bw / 2, a1);
        quadOut(mW, [A[0], MY, A[1]], [B[0], MY, B[1]], [C[0], MY, C[1]], [D[0], MY, D[1]], [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
      for (const su of c.stop || []) clipRoad(mW, [at(w0 + .2, su), at(w1 - .2, su)], .3);
    }
  } else {
  for (const c of SF.crossings) {
    const pts = flatPts(c);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3 || L > 60) continue;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, px = -tz, pz = tx; // t: walking direction, p: along the street
      let any = false;
      for (let t = .3; t < L; t += 1.2) {
        const x = a[0] + tx * t, z = a[1] + tz * t; if (!onRoad(x, z)) continue;
        let e0 = 0, e1 = 0; while (e0 < 1.6 && onRoad(x - px * (e0 + .2), z - pz * (e0 + .2))) e0 += .2; while (e1 < 1.6 && onRoad(x + px * (e1 + .2), z + pz * (e1 + .2))) e1 += .2;
        if (e0 + e1 < .8) continue; any = true;
        quadOut(mW, [x - tx * .3 - px * e0, MY, z - tz * .3 - pz * e0], [x + tx * .3 - px * e0, MY, z + tz * .3 - pz * e0], [x + tx * .3 + px * e1, MY, z + tz * .3 + pz * e1], [x - tx * .3 + px * e1, MY, z - tz * .3 + pz * e1], [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
      if (!any) continue;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, nr = nearestRoad(mx, mz, 30); if (!nr || !nr.r.sec) continue;
      const r = nr.r; const rtx = nr.b[0] - nr.a[0], rtz = nr.b[1] - nr.a[1], rl = Math.hypot(rtx, rtz) || 1; const ux = rtx / rl, uz = rtz / rl;
      if (Math.abs(ux * tx + uz * tz) > .5) continue; // crossing must cut across the street
      const [d0, tt] = distSeg(mx, mz, nr.a[0], nr.a[1], nr.b[0], nr.b[1]); const cx0 = nr.a[0] + rtx * tt, cz0 = nr.a[1] + rtz * tt; // crossing point on the centerline
      for (const dir of r.ow ? [r.ow] : [1, -1]) {
        const back = 1.6 + 1.3; const sx = cx0 - ux * dir * back, sz = cz0 - uz * dir * back;
        if (insideOtherRoad(sx, sz, r, 0, true) || !onRoad(sx, sz)) continue;
        const sec = r.sec; let o0 = sec.left, o1 = sec.right; if (!r.ow) { if (dir > 0) o0 = sec.center; else o1 = sec.center; }
        // lateral offsets are to the right of the way direction
        const q = o => [sx + (-uz) * o, sz + ux * o];
        const A = q(o0 + .2), B = q(o1 - .2);
        ribbon(mW, [A, B], .3, MY, 1);
        // lane arrows a little further back
        for (const Ln of sec.lanes) if (Ln.dir === dir && !Ln.bus) { const o = (Ln.o0 + Ln.o1) / 2, ax = sx - ux * dir * 9 + (-uz) * o, az = sz - uz * dir * 9 + ux * o; if (onRoad(ax, az) && !insideOtherRoad(ax, az, r, 0, true)) dec.arrow.push({ x: ax, z: az, yaw: Math.atan2(ux * dir, uz * dir) }); }
      }
    }
  }
  }
  const paintW = groundMat('paint', { poly: 2, key: 'w' }), paintY = groundMat('paint', { poly: 2, tint: [.42, .26, .05], key: 'y' });
  add(mW.geo(), paintW); add(mY.geo(), paintY);
  if (!mG.empty) add(mG.geo(), groundMat('paint', { poly: 2, tint: [.04, .17, .075], key: 'g' }));
  if (!mR.empty) add(mR.geo(), groundMat('paint', { poly: 2, tint: [.21, .045, .03], key: 'r' }));
  // stencil decals (bike symbol, BUS ONLY, lane arrows)
  const decal = (list, tex, w, l) => { if (!list.length) return; const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, std({ map: tex, transparent: true, depthWrite: false, roughness: .75, poly: 3 }), list.length); m.material.opacity = .92; list.forEach((d, i) => m.setMatrixAt(i, mtx(d.x, MY + .002, d.z, d.yaw + Math.PI))); m.receiveShadow = true; sc.add(m); };
  decal(dec.bike, decalTex((g, w, h) => { g.strokeStyle = g.fillStyle = '#efece4'; g.lineWidth = 16; g.beginPath(); g.arc(w * .5, h * .78, 52, 0, 7); g.stroke(); g.beginPath(); g.arc(w * .5, h * .32, 52, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w * .5, h * .78); g.lineTo(w * .62, h * .5); g.lineTo(w * .5, h * .32); g.moveTo(w * .62, h * .5); g.lineTo(w * .38, h * .45); g.stroke(); g.beginPath(); g.arc(w * .3, h * .5, 14, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * .5, h * .02); g.lineTo(w * .78, h * .16); g.lineTo(w * .22, h * .16); g.fill(); }), 1.1, 2.2);
  decal(dec.bus, decalTex((g, w, h) => { g.fillStyle = '#efece4'; g.font = '700 150px sans-serif'; g.textAlign = 'center'; g.save(); g.translate(w / 2, h * .25); g.scale(1, 1.9); g.fillText('ONLY', 0, 40); g.restore(); g.save(); g.translate(w / 2, h * .75); g.scale(1, 1.9); g.fillText('BUS', 0, 40); g.restore(); }, 512, 1024), 2.6, 5.2);
  decal(dec.arrow, decalTex((g, w, h) => { g.fillStyle = '#efece4'; g.beginPath(); g.moveTo(w * .5, h * .02); g.lineTo(w * .9, h * .3); g.lineTo(w * .62, h * .3); g.lineTo(w * .62, h * .98); g.lineTo(w * .38, h * .98); g.lineTo(w * .38, h * .3); g.lineTo(w * .1, h * .3); g.fill(); }, 128, 512), .8, 4.6);
}
const VEH_K = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'busway', 'motorway', 'motorway_link', 'secondary_link', 'tertiary_link', 'living_street'];

// ===================== mapped ground areas: plazas, parking lots, lawns, gardens, water, planters (OSM) =====================
function shrubGeo(seed, n = 34) { // leaf-card cluster in a unit hemisphere
  const R = rng(seed), pos = [], nrm = [], uv = [], idx = [];
  for (let k = 0; k < n; k++) {
    const a = R() * 6.283, e = Math.acos(R()) * .95, r = .55 + R() * .4; const c = new V3(Math.cos(a) * Math.sin(e) * r, Math.cos(e) * r * .8 + .1, Math.sin(a) * Math.sin(e) * r);
    const s = .28 + R() * .18, ax = new V3(R() - .5, R() - .5, R() - .5).normalize(); let up = new V3(R() - .5, R() - .5, R() - .5).normalize(); const right = new V3().crossVectors(up, ax).normalize(); up = new V3().crossVectors(ax, right).normalize();
    const b = pos.length / 3;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(right, u * s).addScaledVector(up, v * s); pos.push(p.x, Math.max(0, p.y), p.z); const on = p.clone().normalize(); nrm.push(on.x, on.y, on.z); uv.push((u + 1) / 2, (v + 1) / 2); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function buildAreas(S, placeY) {
  const sc = S.scene, stc = S.stcRoof, by = { plaza: [], parking: [], grass: [], dirt: [], water: [], turf: [], rubber: [] };
  const lines = new GeoBuf(), bat = new Batch(), shrubs = [], R = rng(808);
  const onSTC = (x, z) => stc && pip(x, z, stc.pts);
  const fillShrubs = (pts, y, density, avoid) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const n = Math.min(900, Math.floor((x1 - x0) * (z1 - z0) * density)); for (let k = 0; k < n; k++) { const x = lerp(x0, x1, R()), z = lerp(z0, z1, R()); if (!pip(x, z, pts) || (avoid && avoid(x, z)) || (y < 1 && onRoad(x, z))) continue; const s = .5 + R() * .9; shrubs.push(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), R() * 6.28), new V3(s * (1 + R() * .4), s * (.7 + R() * .5), s))); } };
  const inPoly = (list, x, z) => list.some(p => pip(x, z, p));
  const lawns = [], pathsOnRoof = [];
  for (const a of SF.areas) {
    const pts = flatPts(a.p); if (pts.length < 3) continue; const [cx, cz] = centroid(pts);
    if (Math.hypot(cx, cz) > SFG.R) continue;
    const roof = onSTC(cx, cz); const y0 = roof ? stc.h : SWY;
    if (!roof && buildingAt(cx, cz) && a.k !== 'plaza') continue; // rooftop gardens of other buildings are skipped
    const poly = { o: a.p, h: [] };
    if (!roof) { // nothing ground-level that is mapped across the roadway (squares, gardens, lawns spilling over the kerb)
      let n = 0, rd = 0; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const st = Math.max(1, Math.sqrt((x1 - x0) * (z1 - z0) / 400));
      for (let x = x0; x < x1; x += st) for (let z = z0; z < z1; z += st) if (pip(x, z, pts)) { n++; if (onRoad(x, z)) rd++; }
      if (n && rd / n >= .08) continue;
    }
    if (a.k === 'plaza') {
      by.plaza.push([poly, y0 + .012]);
    }
    else if (a.k === 'parking') {
      by.parking.push([poly, y0 + .004]);
      // stalls along the longest edge direction
      let best = 0, ux = 1, uz = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ux = (q[0] - p[0]) / L; uz = (q[1] - p[1]) / L; } }
      const vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of pts) { const u = x * ux + z * uz, v = x * vx + z * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const rows = []; for (let v = v0 + .6; v + 5.2 < v1; ) { rows.push([v, 1]); v += 5.3; if (v + 5.2 < v1) { rows.push([v, -1]); v += 5.3; } v += 6.8; }
      for (const [v, side] of rows) for (let u = u0 + 1; u + 2.6 < u1; u += 2.6) {
        const P = (uu, vv) => [ux * uu + vx * vv, uz * uu + vz * vv]; const a1 = P(u, v), a2 = P(u, v + 5.2), m = P(u + 1.3, v + 2.6);
        if (!pip(a1[0], a1[1], pts) || !pip(a2[0], a2[1], pts) || buildingAt(m[0], m[1])) continue;
        ribbon(lines, [a1, a2], .1, y0 + .012, 1);
        const mc = P(u + 1.3, v + 2.6); if (pip(mc[0], mc[1], pts) && R() < .72) S.parkSlots.push({ x: mc[0], z: mc[1], y: y0 + .004, yaw: Math.atan2(vx * side, vz * side), lot: 1 });
      }
    }
    else if (a.k === 'grass' || (a.k === 'park' && !roof && polyArea(pts) < 2500)) { by.grass.push([poly, y0 + .01]); if (roof) lawns.push(pts); }
    else if (a.k === 'garden' || a.k === 'shrub' || a.k === 'forest') { by.dirt.push([poly, y0 + .008]); fillShrubs(pts, y0, roof ? .45 : .3); }
    else if (a.k === 'water') { by.water.push([poly, y0 - .05]); }
    else if (a.k === 'pitch') by.turf.push([poly, y0 + .01]);
    else if (a.k === 'playground') by.rubber.push([poly, y0 + .01]);
    else if (a.k === 'planter') { // raised concrete planter with shrubs
      for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < .3) continue; bat.box(M('concrete'), (p[0] + q[0]) / 2, y0 + .25, (p[1] + q[1]) / 2, L + .3, .5, .3, -Math.atan2(q[1] - p[1], q[0] - p[0])); }
      by.dirt.push([poly, y0 + .45]); fillShrubs(pts, y0 + .45, .8);
    }
    else if (a.k === 'seating' && !roof) { let n = 0; for (let k = 0; k < 40 && n < 8; k++) { const [x0, z0] = pts[0]; const x = cx + (R() - .5) * 8, z = cz + (R() - .5) * 8; if (!pip(x, z, pts) || buildingAt(x, z)) continue; n++; bat.add(M('metalDark'), new THREE.CylinderGeometry(.38, .38, .03, 16), mtx(x, y0 + .74, z)); bat.add(M('metalDark'), new THREE.CylinderGeometry(.03, .05, .74, 8), mtx(x, y0 + .37, z)); for (const c of [-1, 1]) bat.box(M('metalDark'), x + c * .62, y0 + .45, z, .42, .04, .42); } }
  }
  // Salesforce Park: paths (OSM footways on the roof) and planted beds everywhere else
  if (stc) {
    const pg = new GeoBuf();
    for (const p of SF.paths) { const pts = flatPts(p.p); if (!pts.some(([x, z]) => onSTC(x, z))) continue; const w = p.w || (p.k === 'footway' ? 3.2 : 2.4); ribbon(pg, pts, w, stc.h + .02, 3); pathsOnRoof.push({ pts, w }); }
    if (!pg.empty) { const m = new THREE.Mesh(pg.geo(), groundMat('concrete', { tint: [.42, .4, .37], poly: 2 })); m.receiveShadow = true; sc.add(m); }
    const nearPath = (x, z) => pathsOnRoof.some(({ pts, w }) => { for (let i = 1; i < pts.length; i++) if (distSeg(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])[0] < w / 2 + .6) return true; return false; });
    fillShrubs(stc.pts, stc.h, .3, (x, z) => nearPath(x, z) || inPoly(lawns, x, z));
  }
  const kinds = { plaza: G('plaza'), parking: G('asphaltOld'), grass: G('grass'), dirt: G('dirt'), water: std({ color: 0x1d2a30, roughness: .04, metalness: .2, envI: 1.6 }), turf: groundMat('grass', { tint: [.05, .14, .05], contrast: .5 }), rubber: groundMat('concrete', { tint: [.32, .12, .08] }) };
  for (const [k, arr] of Object.entries(by)) {
    if (!arr.length) continue; const ys = new Map(); for (const [p, y] of arr) { const key = y.toFixed(3); if (!ys.has(key)) ys.set(key, []); ys.get(key).push(p); }
    for (const [y, list] of ys) { const m = new THREE.Mesh(polyGeo(list, +y), kinds[k]); m.receiveShadow = true; sc.add(m); if (k !== 'water') { m.material.polygonOffset = true; m.material.polygonOffsetFactor = -1; m.material.polygonOffsetUnits = -1; } }
  }
  if (!lines.empty) { const m = new THREE.Mesh(lines.geo(), std({ color: 0xd8d5cc, roughness: .75, poly: 3 })); m.receiveShadow = true; sc.add(m); }
  bat.build(sc);
  if (shrubs.length) {
    const g = shrubGeo(3), leafT = leafAtlas();
    const mat = swayMat(std({ map: leafT, alphaTest: .45, side: THREE.DoubleSide, roughness: .8, color: 0xffffff }));
    const m = new THREE.InstancedMesh(g, mat, shrubs.length); shrubs.forEach((x, i) => { m.setMatrixAt(i, x); const c = new THREE.Color().setHSL(.2 + R() * .12, .2 + R() * .2, .45 + R() * .2); m.setColorAt(i, c); });
    m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafT, alphaTest: .45 }); sc.add(m);
  }
}

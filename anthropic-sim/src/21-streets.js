// ===================== streets: raised sidewalks, asphalt, curbs, gutters, lane markings, crosswalks =====================
// Ground plan comes from tools/ground.mjs (union of OSM streets with curbs placed from the mapped sidewalks).
const SWY = .15; // curb height: sidewalks are 15 cm above the roadway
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
  if (r.bus) { // curb-side red transit lane(s)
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
  add(face.geo(), std({ color: 0xa9a59d, roughness: .85 })); add(top.geo(), curbMat); add(gut.geo(), groundMat('concrete', { tint: [.36, .355, .34], poly: 1 }));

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
    if (['primary', 'secondary', 'tertiary'].includes(r.k)) {
      // lane separators (same direction): 3 m dash, 9 m gap — solid near intersections
      for (let k = 1; k < sec.lanes.length; k++) { const A = sec.lanes[k - 1], B = sec.lanes[k]; if (A.dir !== B.dir) continue; run(mW, r, ss, A.o1, .1, [3, 12]); }
      if (sec.center != null) { run(mY, r, ss, sec.center - .11, .1, null); run(mY, r, ss, sec.center + .11, .1, null); }
      // red transit-only lanes
      for (const L of sec.lanes) if (L.bus) { run(mR, r, ss, (L.o0 + L.o1) / 2, (L.o1 - L.o0) - .2, null, 0); for (const s of samplePoly(r.pts, 70)) { if (nearX(s, r, 12)) continue; const o = (L.o0 + L.o1) / 2; dec.bus.push({ x: s.x - s.tz * o, z: s.z + s.tx * o, yaw: Math.atan2(s.tx * L.dir, s.tz * L.dir) }); } }
    }
    // bikeways: edge line, buffer hatching, green conflict zones near intersections, bike symbols
    for (const b of sec.bike) {
      const inner = b.s > 0 ? b.o0 : b.o1; run(mW, r, ss, inner, .12, null);
      const dir = r.ow || b.s;
      let gp = []; const fl = () => { if (gp.length > 1) ribbon(mG, gp, Math.abs(b.o1 - b.o0) - .15, MY - .001, 4); gp = []; };
      for (const s of ss) { const o = (b.o0 + b.o1) / 2, x = s.x - s.tz * o, z = s.z + s.tx * o; if (nearX(s, r, 14) && !insideOtherRoad(x, z, r, -1, true) && onRoad(x, z)) gp.push([x, z]); else fl(); } fl();
      for (const s of samplePoly(r.pts, 45)) { if (nearX(s, r, 16)) continue; const o = (b.o0 + b.o1) / 2; dec.bike.push({ x: s.x - s.tz * o, z: s.z + s.tx * o, yaw: Math.atan2(s.tx * dir, s.tz * dir) }); }
    }
    for (const bf of sec.buffers) {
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
  // crosswalks (continental bars, clipped to the roadway) and stop bars on the approach side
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
  const paintW = std({ color: 0xdedbd2, roughness: .75, poly: 2 }), paintY = std({ color: 0xc99a2e, roughness: .75, poly: 2 });
  add(mW.geo(), paintW); add(mY.geo(), paintY);
  if (!mG.empty) add(mG.geo(), std({ color: 0x2f7d4c, roughness: .8, poly: 2 }));
  if (!mR.empty) add(mR.geo(), std({ color: 0x8e2f27, roughness: .82, poly: 2 }));
  // stencil decals (bike symbol, BUS ONLY, lane arrows)
  const decal = (list, tex, w, l) => { if (!list.length) return; const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, std({ map: tex, transparent: true, depthWrite: false, roughness: .75, poly: 3 }), list.length); m.material.opacity = .92; list.forEach((d, i) => m.setMatrixAt(i, mtx(d.x, MY + .002, d.z, d.yaw + Math.PI))); m.receiveShadow = true; sc.add(m); };
  decal(dec.bike, decalTex((g, w, h) => { g.strokeStyle = g.fillStyle = '#efece4'; g.lineWidth = 16; g.beginPath(); g.arc(w * .5, h * .78, 52, 0, 7); g.stroke(); g.beginPath(); g.arc(w * .5, h * .32, 52, 0, 7); g.stroke(); g.beginPath(); g.moveTo(w * .5, h * .78); g.lineTo(w * .62, h * .5); g.lineTo(w * .5, h * .32); g.moveTo(w * .62, h * .5); g.lineTo(w * .38, h * .45); g.stroke(); g.beginPath(); g.arc(w * .3, h * .5, 14, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * .5, h * .02); g.lineTo(w * .78, h * .16); g.lineTo(w * .22, h * .16); g.fill(); }), 1.1, 2.2);
  decal(dec.bus, decalTex((g, w, h) => { g.fillStyle = '#efece4'; g.font = '700 150px sans-serif'; g.textAlign = 'center'; g.save(); g.translate(w / 2, h * .25); g.scale(1, 1.9); g.fillText('ONLY', 0, 40); g.restore(); g.save(); g.translate(w / 2, h * .75); g.scale(1, 1.9); g.fillText('BUS', 0, 40); g.restore(); }, 512, 1024), 2.6, 5.2);
  decal(dec.arrow, decalTex((g, w, h) => { g.fillStyle = '#efece4'; g.beginPath(); g.moveTo(w * .5, h * .02); g.lineTo(w * .9, h * .3); g.lineTo(w * .62, h * .3); g.lineTo(w * .62, h * .98); g.lineTo(w * .38, h * .98); g.lineTo(w * .38, h * .3); g.lineTo(w * .1, h * .3); g.fill(); }, 128, 512), .8, 4.6);
}
const VEH_K = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'busway', 'motorway', 'motorway_link', 'secondary_link', 'tertiary_link', 'living_street'];

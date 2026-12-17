// ===================== buildings: OSM footprints + building:parts massing, satellite roof colours, parapets, rooftop plant =====================
function roofColor(hex, i) {
  if (!hex) { const v = .2 + hashN(i, 9.1) * .22; return [v, v * .99, v * .97]; }
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255, k = .62; // NAIP brightness → albedo, calibrated on asphalt (photo ≈0.2 linear vs ≈0.12 albedo)
  return [srgbToLin(r) * k, srgbToLin(g) * k, srgbToLin(b) * k];
}
function insetPoly(pts, d, tried = false) { // move every edge inward by d (mitred), orientation-independent
  const sgn = polyArea(pts) > 0 ? 1 : -1, n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], p = pts[i], b = pts[(i + 1) % n];
    let e1x = p[0] - a[0], e1z = p[1] - a[1], l1 = Math.hypot(e1x, e1z) || 1; e1x /= l1; e1z /= l1;
    let e2x = b[0] - p[0], e2z = b[1] - p[1], l2 = Math.hypot(e2x, e2z) || 1; e2x /= l2; e2z /= l2;
    const n1x = -e1z * sgn, n1z = e1x * sgn, n2x = -e2z * sgn, n2z = e2x * sgn;
    let mx = n1x + n2x, mz = n1z + n2z; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = d / Math.max(.35, mx * n1x + mz * n1z);
    out.push([p[0] + mx * k, p[1] + mz * k]);
  }
  if (!tried && Math.abs(polyArea(out)) > Math.abs(polyArea(pts))) return insetPoly(pts, -d, true); // went outward: flip
  return out;
}
// façade quads along a closed footprint (u: metres along the perimeter / 6, v: height / vs); only(i) picks edges
// v carries no texture coordinate (the façade shader works in world metres): it tells the shader where a street door is
// on that edge (-1: none · store glazing: bit mask of 6 m bays · other walls: metres along the façade of the door's centre)
// occ = { bay, f(x, z) → roof height of whatever stands just in front }: where a lower block or a neighbour stands against the
// wall, its windows start a metre above that roof (whole bays, so no window is cut in half)
function facadeWall(gb, pts, y0, y1, uoff, voff, vs = 8, taper = null, cx = 0, cz = 0, only = null, dv = null, occ = null) {
  let per = 0;
  const levels = taper ? Array.from({ length: 21 }, (_, i) => y0 + (y1 - y0) * i / 20) : [y0, y1];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], c = pts[(i + 1) % pts.length]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .05) continue;
    if (only && !only(i)) { per += L; continue; }
    const ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L; let nx = ez, nz = -ex;
    if (pip((a[0] + c[0]) / 2 + nx * .05, (a[1] + c[1]) / 2 + nz * .05, pts)) { nx = -nx; nz = -nz; }
    const segs = [[0, L, y0]];
    if (occ && !taper) {
      segs.length = 0;
      for (let k = Math.floor((per + uoff) / occ.bay); k * occ.bay < per + L + uoff; k++) {
        const s0 = Math.max(0, k * occ.bay - per - uoff), s1 = Math.min(L, (k + 1) * occ.bay - per - uoff); if (s1 - s0 < 1e-3) continue;
        const sm = (s0 + s1) / 2, top = occ.f(a[0] + ex * sm + nx * .8, a[1] + ez * sm + nz * .8), yb = top > 0 ? Math.max(y0, top + 1) : y0;
        const last = segs[segs.length - 1];
        if (last && Math.abs(last[2] - yb) < .01) last[1] = s1; else segs.push([s0, s1, yb]);
      }
    }
    const dd = dv ? dv(i) : null, v0 = dd != null ? dd : -1, v1 = v0;
    for (const [sa, sb, wb] of segs) {
      gb.col = [y1, wb, 1]; // the wall's top and the lowest a window may start: the shader drops windows that would not fit (see facadeMesh)
      const A = [a[0] + ex * sa, a[1] + ez * sa], C = [a[0] + ex * sb, a[1] + ez * sb], u0 = (per + sa + uoff) / 6, u1 = (per + sb + uoff) / 6;
      for (let l = 0; l < levels.length - 1; l++) {
        const ya = levels[l], yb = levels[l + 1], s0 = taper ? taper(ya) : 1, s1 = taper ? taper(yb) : 1;
        const P = (p, s, y) => [cx + (p[0] - cx) * s, y, cz + (p[1] - cz) * s];
        quadOut(gb, P(A, s0, ya), P(C, s0, ya), P(C, s1, yb), P(A, s1, yb), [nx, 0, nz], [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
      }
    }
    per += L;
  }
}
// façade mesh: the per-vertex wall extent travels as aWall (top, bottom, 1) rather than as a vertex colour
function facadeMesh(gb, mat) {
  const g = gb.geo(); gb.col = null;
  if (g.attributes.color) { g.setAttribute('aWall', g.attributes.color); g.deleteAttribute('color'); }
  return new THREE.Mesh(g, mat);
}
function buildBuildings(S) {
  const sc = S.scene, groups = new Map(), gbFor = mat => { let g = groups.get(mat); if (!g) groups.set(mat, g = new GeoBuf()); return g; };
  const roofGB = new GeoBuf(), plant = new Batch(), R0 = rng(77), doorC = [];
  const parMat = M('concrete'), plantMats = [std({ color: 0xcfd1cf, roughness: .55, metalness: .3 }), std({ color: 0xb4b8bb, roughness: .4, metalness: .7 }), std({ color: 0xe6e4df, roughness: .7 }), std({ color: 0x8d9195, roughness: .5, metalness: .6 })];
  const phMat = std({ color: 0x9a9c99, roughness: .8 }); // penthouse: painted metal panel / stucco
  const fanMat = std({ color: 0x2a2c2e, roughness: .6, metalness: .5 });
  // building:part → owning building
  const partsOf = new Map();
  SF.parts.forEach((p, pi) => {
    const pts = flatPts(p.p); if (pts.length < 3) return; const [cx, cz] = centroid(pts); const b = buildingAt(cx, cz); if (!b) return;
    if (!partsOf.has(b)) partsOf.set(b, []); partsOf.get(b).push({ pts, h: p.h, mh: p.mh || 0, rs: p.rs, col: SFR.p[pi], pi });
  });
  const remOf = new Map(); (SFG.rem || []).forEach((r, ri) => { if (!remOf.has(r[0])) remOf.set(r[0], []); remOf.get(r[0]).push([ri, r]); });
  const wall = facadeWall;
  const roofPoly = (pts, y, col, s = 1, cx = 0, cz = 0) => {
    roofGB.col = col;
    const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const t of tris) { const q = t.map(k => [cx + (pts[k][0] - cx) * s, y, cz + (pts[k][1] - cz) * s]); triOut(roofGB, q[0], q[1], q[2], [0, 1, 0], [0, 0], [0, 0], [0, 0]); }
    roofGB.col = null;
  };
  const parapet = (pts, y, hgt) => {
    for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .4) continue; plant.box(parMat, (a[0] + c[0]) / 2, y + hgt / 2, (a[1] + c[1]) / 2, L + .25, hgt, .25, -Math.atan2(c[1] - a[1], c[0] - a[0])); }
  };
  // rooftop plant: mechanical penthouse + packaged HVAC units with fans + ducts, kept inside the roof outline
  const rooftop = (pts, y, area, seed) => {
    const R = rng(seed); const [cx, cz] = centroid(pts);
    let best = 0, ux = 1, uz = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ux = (q[0] - p[0]) / L; uz = (q[1] - p[1]) / L; } }
    const ry = -Math.atan2(uz, ux), inside = (x, z, w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([sx, sz]) => pip(x + ux * sx * w / 2 - uz * sz * d / 2, z + uz * sx * w / 2 + ux * sz * d / 2, pts)) && pip(x, z, pts);
    if (area > 600) { // penthouse
      const w = Math.sqrt(area) * (.3 + R() * .15), d = w * (.5 + R() * .4), hh = 3.5 + R() * 2;
      const ox = (R() - .5) * Math.sqrt(area) * .2, oz = (R() - .5) * Math.sqrt(area) * .2, x = cx + ox, z = cz + oz;
      if (inside(x, z, w, d)) { plant.box(phMat, x, y + hh / 2, z, w, hh, d, ry); roofGB.col = [.2, .2, .195]; const hw = w / 2 - .3, hd = d / 2 - .3; const c = (sx, sz) => [x + ux * sx * hw - uz * sz * hd, y + hh + .02, z + uz * sx * hw + ux * sz * hd]; quadOut(roofGB, c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), [0, 1, 0], [0, 0], [0, 0], [0, 0], [0, 0]); roofGB.col = null; }
    }
    const n = Math.min(14, Math.floor(area / 160));
    for (let k = 0; k < n; k++) {
      const w = 1.6 + R() * 2.6, d = 1.1 + R() * 1.4, hh = 1 + R() * 1.1;
      const x = cx + (R() - .5) * Math.sqrt(area) * .7, z = cz + (R() - .5) * Math.sqrt(area) * .7;
      if (!inside(x, z, w + 1, d + 1)) continue;
      plant.box(plantMats[Math.floor(R() * 2)], x, y + hh / 2, z, w, hh, d, ry);
      if (R() < .7) { const f = new THREE.CylinderGeometry(Math.min(w, d) * .32, Math.min(w, d) * .32, .08, 16); plant.add(fanMat, f, mtx(x + ux * w * .2, y + hh + .04, z + uz * w * .2)); }
      if (R() < .35) plant.box(plantMats[3], x - uz * (d / 2 + 1.5), y + .35, z + ux * (d / 2 + 1.5), .6, .6, 3, ry + Math.PI / 2);
    }
  };
  for (const b of CITY.B) {
    if (b.n === 'Foundry Square IV' && S.skipFS4) continue; // 500 Howard can be replaced by the detailed model
    let pts = b.pts.slice(); if (pts.length < 3) continue; if (polyArea(pts) < 0) pts.reverse();
    const r = hashN(b.i, 4.2); let kind = facadeKind(b, r), skin = b;
    if (b.mh > 0 && Math.abs(polyArea(pts)) < 600) { // overhangs / bridges read as part of the neighbouring building
      let best = null; for (const o of CITY.B) { if (o === b || o.mh > 0) continue; if (o.x0 > b.x1 + 1 || o.x1 < b.x0 - 1 || o.z0 > b.z1 + 1 || o.z1 < b.z0 - 1) continue; if (!best || (o.x1 - o.x0) * (o.z1 - o.z0) > (best.x1 - best.x0) * (best.z1 - best.z0)) best = o; }
      if (best) { kind = facadeKind(best, hashN(best.i, 4.2)); skin = best; }
    }
    const isTower = /Salesforce Tower/.test(b.n || ''), isSTC = /Transit Center/.test(b.n || '');
    let h = b.h; const base = b.mh;
    if (/^Foundry Square (I|II)$/.test(b.n || '')) h = 46; if (b.n === 'Foundry Square III') h = 44;
    if (isSTC) { buildTransitCenter(S, b, pts); continue; }
    if (h - base < .5) continue;
    const fmat = facadeMat2(isTower ? 'tower' : kind, skin.i % 3), gb = gbFor(fmat);
    const uoff = hashN(b.i, 1) * 6, voff = Math.floor(hashN(b.i, 2) * 4) * 2;
    const area = Math.abs(polyArea(pts)), [cx, cz] = centroid(pts);
    const store = !isTower && base === 0 && h > 7, sgb = store ? gbFor(facadeMat2('store', b.i % 3)) : null;
    const roofC = roofColor(SFR.b[b.i], b.i);
    if (isTower) {
      const taper = y => 1 - .12 * Math.pow(y / h, 1.3);
      wall(gb, pts, 0, h, uoff, voff, 8, taper, cx, cz); roofPoly(pts, h, [.3, .3, .3], taper(h), cx, cz);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(19.5, 21.5, 22, 24, 1, true), std({ color: 0xd8dcdf, roughness: .4, metalness: .6, transparent: true, opacity: .55, side: THREE.DoubleSide }));
      crown.position.set(cx, h - 11, cz); sc.add(crown); S.col.poly(pts, -1, h); continue;
    }
    // massing: building parts when they describe most of the footprint, else outline (+ taller parts)
    const parts = (partsOf.get(b) || []).filter(p => p.h != null);
    const pa = parts.reduce((s, p) => s + Math.abs(polyArea(p.pts)), 0);
    const masses = [];
    if (parts.length && pa > area * .55) {
      for (const p of parts) masses.push({ pts: polyArea(p.pts) < 0 ? p.pts.slice().reverse() : p.pts, y0: p.mh, y1: Math.max(p.mh + .5, p.h), col: p.col ? roofColor(p.col, p.pi) : roofC, rs: p.rs });
      for (const [ri, r] of (remOf.get(b.i) || [])) { const rp = flatPts(r.slice(2)); masses.push({ pts: polyArea(rp) < 0 ? rp.slice().reverse() : rp, y0: base, y1: r[1], col: SFR.r && SFR.r[ri] ? roofColor(SFR.r[ri], ri + 9000) : roofC }); }
    }
    else { masses.push({ pts, y0: base, y1: h, col: roofC }); for (const p of parts) if (p.h > h + 1) masses.push({ pts: polyArea(p.pts) < 0 ? p.pts.slice().reverse() : p.pts, y0: h, y1: p.h, col: p.col ? roofColor(p.col, p.pi) : roofC, rs: p.rs }); }
    if (masses.length > 1) { // parts that share a façade plane would flicker: pull lower parts in by a few cm
      const order = masses.map((m, k) => k).sort((a, b) => masses[b].y1 - masses[a].y1);
      order.forEach((k, rank) => { if (rank) masses[k].pts = insetPoly(masses[k].pts, Math.min(.16, .04 * rank)); });
    }
    let top = null;
    for (const m of masses) {
      let dv = null;
      // what stands right in front of a stretch of wall: a lower block of this building (windows start a metre above its roof), or
      // another building — then it is a lot-line wall, which by fire code has no openings at all, above the neighbour's roof included
      const occ = { bay: (FACADE_KINDS[kind] || FACADE_KINDS.punched).bay, f: (x, z) => {
        for (const ob of CITY.bg.at(x, z)) if (ob !== b && !(ob.mh > 1) && x >= ob.x0 && x <= ob.x1 && z >= ob.z0 && z <= ob.z1 && pip(x, z, ob.pts)) return 1e4;
        let top = 0;
        for (const o of masses) if (o !== m && o.y0 < 1 && o.y1 < m.y1 - .5 && pip(x, z, o.pts)) top = Math.max(top, o.y1);
        return top;
      } };
      if (m.y0 < .5) { const c = { pts: m.pts, uoff, store: store && m.y1 > 7, i: b.i, kind }; c.doors = planStreetDoors(c); doorC.push(c); dv = doorMask(c); }
      if (store && m.y0 < .5 && m.y1 > 7) { wall(sgb, m.pts, 0, 4.5, uoff, 0, 4.5, null, 0, 0, null, dv); wall(gb, m.pts, 4.5, m.y1, uoff, voff, 8, null, 0, 0, null, null, occ); }
      else wall(gb, m.pts, m.y0, m.y1, uoff, voff, 8, null, 0, 0, null, dv, occ);
      const ma = Math.abs(polyArea(m.pts));
      if (m.rs === 'dome') { const [mx, mz] = centroid(m.pts); const rr = Math.sqrt(ma / Math.PI); const d = new THREE.SphereGeometry(rr, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); d.scale(1, .5, 1); plant.add(plantMats[2], d, mtx(mx, m.y1, mz)); }
      roofPoly(m.pts, m.y1, m.col);
      if (m.y0 > .5) { const tris = THREE.ShapeUtils.triangulateShape(m.pts.map(p => new THREE.Vector2(p[0], p[1])), []); for (const t of tris) { const q = t.map(k => [m.pts[k][0], m.y0, m.pts[k][1]]); triOut(gb, q[0], q[1], q[2], [0, -1, 0], [0, 0], [0, 0], [0, 0]); } }
      if (ma > 25 && m.y1 > 6) parapet(m.pts, m.y1, ma > 400 ? 1.1 : .8);
      if (!top || m.y1 > top.y1) top = { ...m, area: ma };
    }
    if (top && top.area > 120 && top.y1 > 8 && !top.rs) rooftop(top.pts, top.y1, top.area, b.i * 13 + 5);
    if (base === 0) S.col.poly(pts, -1, h);
  }
  for (const [mat, gb] of groups) { const m = facadeMesh(gb, mat); m.castShadow = true; m.receiveShadow = true; sc.add(m); }
  const rm = new THREE.Mesh(roofGB.geo(), groundMat('roof', { vertexColors: true })); rm.receiveShadow = true; rm.castShadow = true; sc.add(rm);
  plant.build(sc);
  buildStreetDoors(S, doorC);
}

// ---- doors on the street: shop doors in the storefront bays, entry doors on smaller buildings ----
// Planned before the walls are built, so the façade shader can leave out the ground-floor window a door takes the place of
// and keep the storefront mullion out of the door's glass.
function planStreetDoors(c) {
  const P = c.pts, out = [], K = FACADE_KINDS[c.kind] || FACADE_KINDS.punched, glassy = /^curtain/.test(c.kind); let per = 0, made = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], e = P[(i + 1) % P.length], L = Math.hypot(e[0] - a[0], e[1] - a[1]); if (L < .05) continue;
    const ex = (e[0] - a[0]) / L, ez = (e[1] - a[1]) / L; let nx = ez, nz = -ex;
    if (pip((a[0] + e[0]) / 2 + nx * .05, (a[1] + e[1]) / 2 + nz * .05, P)) { nx = -nx; nz = -nz; }
    const at = s => [a[0] + ex * s, a[1] + ez * s];
    // only façades that open onto a street: the sidewalk in front, a roadway a few metres out (and only near the playable area)
    const ok = s => { const [x, z] = at(s); if (Math.abs(x) > 380 || Math.abs(z) > 380) return false; return !onRoad(x + nx * 1.2, z + nz * 1.2) && (onRoad(x + nx * 5, z + nz * 5) || onRoad(x + nx * 8, z + nz * 8)) && !buildingAt(x + nx * 1.5, z + nz * 1.5); };
    const E = { i, a, ex, ez, nx, nz };
    if (c.store && L > 4.5) {
      // doors sit in the middle of storefront bays (bays are 6 m along the perimeter, like the glazing)
      for (let k = Math.ceil((per + c.uoff) / 6) - 1; (k + .5) * 6 - per - c.uoff < L; k++) {
        const s = (k + .5) * 6 - per - c.uoff; if (s < 1.6 || s > L - 1.6 || made > 3) continue;
        if (hashN(c.i * 31 + k, 2.7) > .5 || !ok(s)) continue;
        out.push({ ...E, s, k, type: 'store', dbl: hashN(c.i + k, 5.1) < .3 }); made++;
      }
    } else if (!c.store && L > 3 && made === 0) {
      // one entry door per small building, in a window column near the middle of the first street side
      const f0 = Math.floor((per + c.uoff + L / 2) / K.bay);
      for (const dk of [0, -1, 1, -2, 2]) {
        const s = glassy ? L / 2 : (f0 + dk + .5) * K.bay - per - c.uoff; if (s < 1.3 || s > L - 1.3 || !ok(s)) continue;
        out.push({ ...E, s, fs: s + per + c.uoff, type: glassy ? 'glass' : 'entry', dbl: false }); made++; break;
      }
    }
    per += L;
  }
  return out;
}
function doorMask(c) {
  const m = new Map();
  for (const d of c.doors) {
    if (d.type === 'store') m.set(d.i, (m.get(d.i) || 0) + Math.pow(2, d.k % 20));
    else if (d.type === 'entry') m.set(d.i, d.fs);
  }
  return m.size ? (i => m.has(i) ? m.get(i) : null) : null;
}
function buildStreetDoors(S, cands) {
  const B = new Batch();
  const alu = std({ color: 0x2b2926, roughness: .35, metalness: .8 }), aluL = std({ color: 0x8b8d8f, roughness: .3, metalness: .9 });
  const dglass = std({ color: 0x1c2427, roughness: .04, envI: 1.3, transparent: true, opacity: .42 }), steel = std({ color: 0xb8b9b7, roughness: .25, metalness: 1 });
  const brass = std({ color: 0xb08a4a, roughness: .28, metalness: 1 }), conc = std({ t: T('plaster'), color: 0x8e8a83, roughness: .95, ns: .5 });
  const white = std({ color: 0xd9d6cf, roughness: .55 }), black = std({ color: 0x141414, roughness: .5 }), lampG = std({ color: 0xfff3dc, emissive: 0xffd9a0, ei: .6, roughness: .3 });
  const PC = [0x1e2b24, 0x2a1b14, 0x161718, 0x4d1d1a, 0x223047, 0x5b5f61], shadeOf = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const paint = PC.map(c => std({ t: T('plaster'), color: c, roughness: .38, ns: .15 }));
  const paintHi = PC.map(c => std({ color: shadeOf(c, 1.35), roughness: .3 })), paintLo = PC.map(c => std({ color: shadeOf(c, .3), roughness: .8 }));
  const sticker = std({ color: 0xece9e2, roughness: .6 }), steelPaint = std({ color: 0x5d6064, roughness: .45, metalness: .6 }), vision = std({ color: 0x0c0f11, roughness: .05 });
  let n = 0;
  // aluminium shopfront door: frame, threshold, glass leaves with stiles and rails, pull bars
  const glassDoor = (Q, box, W, H, dbl, seed) => {
    box(alu, -W / 2 - .04, H / 2, .06, .08, H, .12); box(alu, W / 2 + .04, H / 2, .06, .08, H, .12); box(alu, 0, H + .05, .06, W + .16, .1, .12); // frame
    box(aluL, 0, .01, .12, W + .2, .02, .3); // threshold
    const leaves = dbl ? [[-W / 4, W / 2], [W / 4, W / 2]] : [[0, W]];
    leaves.forEach(([cx, lw], li) => {
      box(dglass, cx, H / 2, .045, lw - .02, H - .02, .015);
      box(alu, cx - lw / 2 + .055, H / 2, .055, .09, H - .02, .045); box(alu, cx + lw / 2 - .055, H / 2, .055, .09, H - .02, .045); // stiles
      box(alu, cx, .14, .055, lw - .02, .26, .045); box(alu, cx, H - .06, .055, lw - .02, .1, .045); // rails
      const hx = dbl ? cx + (li ? -1 : 1) * (lw / 2 - .16) : cx + lw / 2 - .17;
      const [px, py, pz] = Q(hx, 1.05, .14); B.add(steel, new THREE.CylinderGeometry(.016, .016, .85, 10), mtx(px, py, pz));
      for (const yy of [.66, 1.44]) box(steel, hx, yy, .1, .025, .025, .07);
    });
    if (hashN(seed, 8.8) < .6) box(sticker, dbl ? -W / 4 : 0, 1.52, .056, .18, .12, .004); // opening hours
  };
  for (const c of cands) for (const d of c.doors || []) {
    const { a, ex, ez, nx, nz, s } = d, x = a[0] + ex * s, z = a[1] + ez * s, ry = Math.atan2(nx, nz), y = gy(x + nx * .8, z + nz * .8);
    (CITY.doorPts = CITY.doorPts || []).push([+x.toFixed(1), +z.toFixed(1), +ry.toFixed(2), d.type[0]]); n++;
    const Q = (lx, ly, lz) => [x + ex * lx + nx * lz, y + ly, z + ez * lx + nz * lz];
    const box = (m, lx, ly, lz, w, h, dd, r = 0) => { const [bx, by, bz] = Q(lx, ly, lz); B.box(m, bx, by, bz, w, h, dd, ry, r); };
    if (d.type === 'store') { glassDoor(Q, box, d.dbl ? 1.8 : 1.0, 2.4, d.dbl, c.i + d.k); continue; }
    if (d.type === 'glass') { glassDoor(Q, box, 1.0, 2.3, false, c.i); continue; }
    // panelled entry door on a step, with casing, brass (or steel) hardware, a number plate and a lamp
    const W = .95, H = 2.15, steelDoor = c.kind === 'concrete', pi = Math.floor(hashN(c.i, 3.3) * paint.length), door = steelDoor ? steelPaint : paint[pi];
    box(conc, 0, .08, .32, W + .7, .16, .55); // stoop
    const casing = c.kind === 'brick' ? white : black;
    box(casing, -W / 2 - .06, .16 + H / 2, .04, .12, H + .02, .08); box(casing, W / 2 + .06, .16 + H / 2, .04, .12, H + .02, .08); box(casing, 0, .16 + H + .07, .04, W + .26, .14, .08);
    box(door, 0, .16 + H / 2, .02, W, H, .045);
    if (!steelDoor) for (const [px, py, pw, ph] of [[-.2, .55, .3, .62], [.2, .55, .3, .62], [-.2, 1.45, .3, .9], [.2, 1.45, .3, .9]]) {
      box(paintLo[pi], px, .16 + py, .044, pw + .04, ph + .04, .005);       // the shadowed groove around the panel
      box(paintHi[pi], px, .16 + py, .05, pw, ph, .02, .008);               // raised field with rounded edges that catch the light
    }
    else box(vision, 0, .16 + 1.6, .046, .25, .35, .01);
    const [kx, ky, kz] = Q(W / 2 - .12, .16 + 1.02, .07); B.add(steelDoor ? steel : brass, new THREE.SphereGeometry(.03, 12, 8), mtx(kx, ky, kz));
    box(steelDoor ? steel : brass, W / 2 - .12, .16 + 1.12, .05, .05, .09, .015); // lock
    box(steelDoor ? steel : brass, 0, .16 + .2, .046, W - .06, .25, .004); // kick plate
    if (!steelDoor) box(brass, 0, .16 + .95, .05, .28, .05, .01); // mail slot
    box(white, -W / 2 - .3, .16 + 1.55, .03, .11, .3, .02); // house number plate
    box(black, W / 2 + .5, .16 + 2.0, .06, .14, .24, .12); box(lampG, W / 2 + .5, .16 + 1.98, .125, .1, .16, .01); // wall lamp
  }
  B.build(S.scene, { cast: true, receive: true });
  CITY.doors = n;
}

// ===================== street furniture: Muni overhead wires, hydrants, meters, street-name blades, manholes, inlets =====================
function nameBladeAtlas(names) {
  const W = 1024, rowH = 64, rows = Math.max(1, names.length), c = document.createElement('canvas'); c.width = W; c.height = Math.min(4096, rows * rowH);
  const g = c.getContext('2d'); const uv = [];
  names.forEach((n, i) => {
    const y = i * rowH; g.fillStyle = '#0d5a3a'; g.fillRect(0, y, W, rowH); g.strokeStyle = '#e8efe9'; g.lineWidth = 3; g.strokeRect(4, y + 4, W - 8, rowH - 8);
    const m = n.match(/^(.*?)\s+(Street|Avenue|Way|Alley|Place|Lane|Boulevard)$/); const main = (m ? m[1] : n).toUpperCase(), suf = m ? ({ Street: 'ST', Avenue: 'AVE', Way: 'WAY', Alley: 'ALY', Place: 'PL', Lane: 'LN', Boulevard: 'BLVD' })[m[2]] : '';
    g.fillStyle = '#f2f5f2'; g.font = '700 44px "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle';
    const wMain = g.measureText(main).width; g.font = '700 26px Arial'; const wS = g.measureText(suf).width;
    const x0 = (W - wMain - wS - 10) / 2; g.font = '700 44px "Helvetica Neue", Arial, sans-serif'; g.fillText(main, x0, y + rowH / 2 + 2); g.font = '700 26px Arial'; g.fillText(suf, x0 + wMain + 10, y + rowH / 2 - 6);
    uv.push([0, 1 - (y + rowH) / c.height, 1, 1 - y / c.height]);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, uv };
}
function buildFurniture(S) {
  const sc = S.scene, R = rng(2027), bat = new Batch();
  const steel = std({ color: 0x5d6266, roughness: .45, metalness: .85 }), green = std({ color: 0x2f4a3c, roughness: .55, metalness: .5 });
  // ---- Muni overhead contact system: two wires per direction, span wires between curbside poles ----
  const wirePts = [], poleMs = [], poleG = makeGrid(10);
  const nearPole = (x, z, d) => { for (const dx of [-d, 0, d]) for (const dz of [-d, 0, d]) if (poleG.at(x + dx, z + dz).some(q => Math.hypot(q[0] - x, q[1] - z) < d)) return true; return false; };
  for (const r of CITY.R) {
    if (!r.tw || r.br || !r.sec || !r.pts.some(p => Math.hypot(p[0], p[1]) < 520)) continue;
    const dirs = r.ow ? [r.ow] : [1, -1];
    for (const dir of dirs) { // wires above the lane next to the right-most travel lane (where trolleybuses run)
      const ls = r.sec.lanes.filter(l => l.dir === dir); if (!ls.length) continue; const L = dir > 0 ? ls[ls.length - 1] : ls[0]; const o = (L.o0 + L.o1) / 2;
      for (const w of [-.3, .3]) { let prev = null; for (const s of samplePoly(r.pts, 6)) { const x = s.x - s.tz * (o + w), z = s.z + s.tx * (o + w); const p = new V3(x, 6.1, z); if (prev) wirePts.push(prev, p); prev = p; } }
    }
    for (const s of samplePoly(r.pts, 34)) { // span wires and poles
      if (insideOtherRoad(s.x, s.z, r, -3, true)) continue;
      const pl = [], pr = []; const ox = -s.tz, oz = s.tx;
      const A = new V3(s.x + ox * (-r.hw - .5), 0, s.z + oz * (-r.hw - .5)), B = new V3(s.x + ox * (r.hw + .5), 0, s.z + oz * (r.hw + .5));
      for (const P of [A, B]) { if (buildingAt(P.x, P.z) || onRoad(P.x, P.z) || nearPole(P.x, P.z, 9)) continue; poleG.add(P.x, P.z, P.x, P.z, [P.x, P.z]); poleMs.push(mtx(P.x, SWY, P.z)); S.col.box(P.x, P.z, .35, .35, 0, -1, 9); }
      wirePts.push(new V3(A.x, 6.6, A.z), new V3(B.x, 6.6, B.z));
    }
  }
  if (wirePts.length) { const g = new THREE.BufferGeometry().setFromPoints(wirePts); sc.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x202224, transparent: true, opacity: .85 }))); }
  if (poleMs.length) { const pg = new THREE.CylinderGeometry(.11, .16, 9, 10); pg.translate(0, 4.5, 0); addInstanced(sc, pg, std({ color: 0x7f8486, roughness: .55, metalness: .55 }), poleMs); }
  // ---- hydrants (white SF high-pressure / low-pressure), meters by parking spaces, manholes & drain inlets ----
  const hyd = [], met = [], man = [], inlet = [];
  for (const r of CITY.R) {
    if (r.br || !r.sec || !['primary', 'secondary', 'tertiary', 'residential'].includes(r.k) || !r.pts.some(p => Math.hypot(p[0], p[1]) < 480)) continue;
    const ss = samplePoly(r.pts, 2);
    let wasX = true;
    for (const s of ss) { // near the start of each block: a hydrant on one side, a storm-drain inlet at the curb
      const isX = !!insideOtherRoad(s.x, s.z, r, -2, true);
      if (wasX && !isX) for (const sd of [-1, 1]) {
        const off = sd * (r.hw + .55), x = s.x - s.tz * off, z = s.z + s.tx * off;
        if (!buildingAt(x, z) && !onRoad(x, z) && R() < .55) { hyd.push(mtx(x, SWY, z, R() * 6)); S.col.box(x, z, .4, .4, 0, -1, 1); }
        const ix = s.x - s.tz * sd * (r.hw - .35), iz = s.z + s.tx * sd * (r.hw - .35); if (onRoad(ix, iz)) inlet.push(mtx(ix, .004, iz, Math.atan2(s.tx, s.tz)));
      }
      wasX = isX;
    }
    for (const s of samplePoly(r.pts, 37)) { const o = (R() - .5) * r.hw, x = s.x - s.tz * o, z = s.z + s.tx * o; if (onRoad(x, z) && !insideOtherRoad(x, z, r, 0, true)) man.push(mtx(x, .005, z, R() * 6)); }
  }
  for (const p of (S.parkSlots || [])) { if (p.lot || Math.hypot(p.x, p.z) > 450 || R() < .25) continue; const nr = p.r; if (!nr) continue; // meter at the curb beside the stall
    const c = nearestRoad(p.x, p.z, 20); if (!c) continue; const tx = c.b[0] - c.a[0], tz = c.b[1] - c.a[1], L = Math.hypot(tx, tz) || 1; let nx = -tz / L, nz = tx / L;
    const [d, t] = distSeg(p.x, p.z, c.a[0], c.a[1], c.b[0], c.b[1]); const cx = c.a[0] + tx * t, cz = c.a[1] + tz * t; if ((p.x - cx) * nx + (p.z - cz) * nz < 0) { nx = -nx; nz = -nz; }
    const x = cx + nx * (c.r.hw + .45), z = cz + nz * (c.r.hw + .45); if (onRoad(x, z) || buildingAt(x, z)) continue; met.push(mtx(x, SWY, z, Math.atan2(-nx, -nz))); }
  {
    const body = new THREE.CylinderGeometry(.13, .15, .55, 14); body.translate(0, .32, 0); const cap = new THREE.SphereGeometry(.15, 14, 6, 0, 6.3, 0, 1.6); cap.translate(0, .59, 0);
    const noz = new THREE.CylinderGeometry(.05, .05, .36, 10); noz.rotateZ(Math.PI / 2); noz.translate(0, .42, 0); const base = new THREE.CylinderGeometry(.19, .21, .06, 14); base.translate(0, .03, 0);
    if (hyd.length) addInstanced(sc, mergeGeometries([body, cap, noz, base].map(cleanGeo)), std({ color: 0xe9e6df, roughness: .5, metalness: .2 }), hyd);
    const mp = new THREE.CylinderGeometry(.03, .035, 1.05, 8); mp.translate(0, .52, 0); const mh = new RoundedBoxGeometry(.2, .32, .16, 2, .03); mh.translate(0, 1.2, 0);
    if (met.length) { addInstanced(sc, cleanGeo(mp), steel, met); addInstanced(sc, cleanGeo(mh), std({ color: 0x3a3d40, roughness: .4, metalness: .6 }), met); }
    const disk = new THREE.CircleGeometry(.38, 20); disk.rotateX(-Math.PI / 2); if (man.length) addInstanced(sc, disk, std({ color: 0x3b3936, roughness: .55, metalness: .6, poly: 3 }), man, { cast: false });
    const grate = new THREE.PlaneGeometry(.9, .45); grate.rotateX(-Math.PI / 2); if (inlet.length) addInstanced(sc, grate, std({ color: 0x232322, roughness: .6, metalness: .6, poly: 3 }), inlet, { cast: false });
  }
  // ---- green street-name blades on signal poles at intersections ----
  {
    const items = [];
    for (let i = 0; i < SF.signals.length; i += 2) {
      const x = SF.signals[i], z = SF.signals[i + 1]; if (Math.hypot(x, z) > 480) continue;
      const near = []; for (const [r, k] of CITY.rg.at(x, z)) { if (r.br || !r.n || near.some(q => q.r.n === r.n)) continue; const a = r.pts[k], b = r.pts[k + 1]; const [d] = distSeg(x, z, a[0], a[1], b[0], b[1]); if (d < r.hw + 6) near.push({ r, a, b }); }
      if (near.length < 2) continue;
      // put the blades on the corner pole: offset to the nearest corner diagonal
      const A = near[0], B = near[1]; const ax = A.b[0] - A.a[0], az = A.b[1] - A.a[1], la = Math.hypot(ax, az) || 1, bx = B.b[0] - B.a[0], bz = B.b[1] - B.a[1], lb = Math.hypot(bx, bz) || 1;
      for (const [sa, sb] of [[1, 1], [-1, -1]]) {
        const px = x + (-az / la) * (A.r.hw + 1.3) * sa + (-bz / lb) * (B.r.hw + 1.3) * sb, pz = z + (ax / la) * (A.r.hw + 1.3) * sa + (bx / lb) * (B.r.hw + 1.3) * sb;
        if (buildingAt(px, pz) || onRoad(px, pz)) continue;
        items.push({ x: px, z: pz, a: A.r.n, ay: Math.atan2(ax, az), b: B.r.n, by: Math.atan2(bx, bz) });
      }
    }
    const names = [...new Set(items.flatMap(it => [it.a, it.b]))].slice(0, 60); const A = nameBladeAtlas(names); const gb = new GeoBuf(); const poles = [];
    for (const it of items) {
      poles.push(mtx(it.x, SWY, it.z));
      for (const [n, yaw, y] of [[it.a, it.ay, 3.55], [it.b, it.by, 3.33]]) {
        const k = names.indexOf(n); if (k < 0) continue; const [u0, v0, u1, v1] = A.uv[k]; const ex = Math.sin(yaw), ez = Math.cos(yaw), hw = .55, hh = .1, nx = ez, nz = -ex;
        for (const s of [1, -1]) { const o = .012 * s; const P = (u, v) => [it.x + ex * u + nx * o, y + v, it.z + ez * u + nz * o]; if (s < 0) quadOut(gb, P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh), [-nx, 0, -nz], [u0, v0], [u1, v0], [u1, v1], [u0, v1]); else quadOut(gb, P(hw, -hh), P(-hw, -hh), P(-hw, hh), P(hw, hh), [nx, 0, nz], [u0, v0], [u1, v0], [u1, v1], [u0, v1]); }
      }
    }
    if (!gb.empty) { const m = new THREE.Mesh(gb.geo(), std({ map: A.t, roughness: .45, metalness: .1 })); m.material.side = THREE.DoubleSide; sc.add(m); }
    if (poles.length) { const pg = new THREE.CylinderGeometry(.05, .06, 3.7, 8); pg.translate(0, 1.85, 0); addInstanced(sc, pg, green, poles); }
  }
  bat.build(sc);
}

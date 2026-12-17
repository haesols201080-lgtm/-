// ===================== street trees: species-based procedural trees (DataSF Street Tree List) =====================
// February in San Francisco: London planes, ginkgos, pears and maples are bare (twigs + plane seed balls);
// laurel figs, Brisbane box, magnolias, NZ Christmas trees, Victorian box and palms stay green.
const TREE_SP = [
  /*0 plane  */ { decid: 1, H: [7, 17], crown: .42, trunk: .55, lv: 4, kids: 3, ang: .62, up: .35, bark: [.78, .76, .7], twig: 1 },
  /*1 fig    */ { H: [5, 11], crown: .5, trunk: .35, lv: 3, kids: 3, ang: .7, up: .45, bark: [.55, .52, .48], leaf: [.11, .2, .07], dense: 1.25, shape: 'round' },
  /*2 brisb. */ { H: [6, 14], crown: .34, trunk: .45, lv: 3, kids: 3, ang: .5, up: .6, bark: [.6, .5, .42], leaf: [.15, .23, .1], dense: 1, shape: 'oval' },
  /*3 magnol.*/ { H: [5, 12], crown: .36, trunk: .3, lv: 3, kids: 3, ang: .6, up: .5, bark: [.5, .48, .45], leaf: [.08, .14, .06], dense: 1.15, shape: 'cone' },
  /*4 pear   */ { decid: 1, H: [5, 10], crown: .34, trunk: .4, lv: 4, kids: 3, ang: .45, up: .65, bark: [.45, .42, .4], twig: 1 },
  /*5 ginkgo */ { decid: 1, H: [5, 12], crown: .3, trunk: .5, lv: 4, kids: 2, ang: .55, up: .55, bark: [.55, .52, .48], twig: 1 },
  /*6 decid. */ { decid: 1, H: [5, 13], crown: .4, trunk: .4, lv: 4, kids: 3, ang: .6, up: .45, bark: [.5, .47, .44], twig: 1 },
  /*7 nzxmas */ { H: [4, 9], crown: .55, trunk: .25, lv: 3, kids: 3, ang: .8, up: .3, bark: [.5, .45, .4], leaf: [.13, .17, .1], dense: 1.3, shape: 'round' },
  /*8 vicbox */ { H: [4, 9], crown: .48, trunk: .3, lv: 3, kids: 3, ang: .7, up: .4, bark: [.5, .48, .45], leaf: [.1, .17, .07], dense: 1.2, shape: 'round' },
  /*9 palm   */ { palm: 1, H: [6, 13] },
  /*10 gum   */ { H: [8, 18], crown: .36, trunk: .45, lv: 3, kids: 3, ang: .55, up: .55, bark: [.72, .7, .66], leaf: [.14, .17, .12], dense: .7, shape: 'oval' },
  /*11 everg.*/ { H: [5, 12], crown: .44, trunk: .4, lv: 3, kids: 3, ang: .65, up: .45, bark: [.52, .48, .44], leaf: [.11, .18, .08], dense: 1, shape: 'round' },
];
function leafAtlas() {
  return decalTex((g, w, h) => {
    const R = rng(31); g.clearRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * w * .46, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r;
      const l = 10 + R() * 12, s = .3 + R() * .5, rot = R() * 6.28, k = .75 + R() * .5;
      g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = `rgb(${(62 + R() * 30) * k | 0},${(92 + R() * 38) * k | 0},${(38 + R() * 22) * k | 0})`;
      g.beginPath(); g.ellipse(0, 0, l, l * s, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,60,20,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore();
    }
  }, 256, 256);
}
function twigAtlas() { // fine winter twigs with a few plane-tree seed balls
  return decalTex((g, w, h) => {
    const R = rng(77); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    const br = (x, y, a, l, wd, d) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.strokeStyle = `rgba(${128 + R() * 30 | 0},${116 + R() * 24 | 0},${100 + R() * 20 | 0},1)`; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (R() - .5) * l * .3, (y + y2) / 2 + (R() - .5) * l * .3, x2, y2); g.stroke();
      if (d > 0) for (let k = 0; k < 3; k++) br(x2 - Math.cos(a) * l * k * .25, y2 - Math.sin(a) * l * k * .25, a + (R() - .5) * 1.3, l * (.55 + R() * .2), Math.max(.8, wd * .62), d - 1);
      else if (R() < .12) { g.fillStyle = '#7a6547'; g.beginPath(); g.arc(x2, y2 + 6, 4.5, 0, 7); g.fill(); g.strokeStyle = '#4a3c2a'; g.lineWidth = .8; g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2, y2 + 3); g.stroke(); } };
    for (let i = 0; i < 4; i++) br(w / 2 + (R() - .5) * 20, h - 4, -Math.PI / 2 + (R() - .5) * .9, h * .34, 3.2, 4);
  }, 256, 256);
}
// grow a branch skeleton → bark geometry + foliage/twig anchor points (unit tree: height 1)
function growTree(sp0, seed, o = {}) {
  const sp = { ...sp0, trunk: o.trunk ?? sp0.trunk, lv: Math.max(2, sp0.lv - (o.lvDrop || 0)), kids: Math.max(2, sp0.kids - (o.kidsDrop || 0)) };
  const R = rng(seed), segs = [], tips = [], r0 = o.r0 ?? .045, rk = r0 / .045;
  const H = 1, trunkH = sp.trunk * H;
  const pushSeg = (a, b, r0, r1, lvl) => segs.push({ a, b, r0, r1, lvl });
  const branch = (p, d, len, rad, lvl) => {
    const n = 2; let cur = p.clone(), dir = d.clone();
    for (let i = 0; i < n; i++) { const nd = dir.clone().add(new V3((R() - .5) * .25, sp.up * .15 * (1 - i), (R() - .5) * .25)).normalize(); const nxt = cur.clone().addScaledVector(nd, len / n); pushSeg(cur, nxt, rad * (1 - i * .3), rad * (1 - (i + 1) * .3), lvl); cur = nxt; dir = nd; }
    if (lvl >= sp.lv) { tips.push({ p: cur, d: dir, s: len }); return; }
    const k = sp.kids + (R() < .4 ? 1 : 0);
    for (let i = 0; i < k; i++) {
      const t = .45 + .55 * (i + R() * .6) / k; const at = p.clone().lerp(cur, t);
      const az = R() * 6.283 + i * 2.1, el = sp.ang * (.7 + R() * .6);
      const side = new V3(Math.cos(az), 0, Math.sin(az)); const nd = dir.clone().multiplyScalar(Math.cos(el)).addScaledVector(side, Math.sin(el)); nd.y += sp.up * .4; nd.normalize();
      branch(at, nd, len * (.62 + R() * .15), rad * .62, lvl + 1);
    }
    if (lvl >= 2) tips.push({ p: cur, d: dir, s: len });
  };
  // trunk then scaffold limbs
  const top = new V3((R() - .5) * .04, trunkH, (R() - .5) * .04); pushSeg(new V3(0, 0, 0), top, r0, r0 * .72, 0);
  const crownH = H - trunkH, limbs = sp.kids + 1;
  for (let i = 0; i < limbs; i++) { const az = i / limbs * 6.283 + R() * .8, el = sp.ang * (.8 + R() * .4); const d = new V3(Math.cos(az) * Math.sin(el), Math.cos(el), Math.sin(az) * Math.sin(el)).normalize(); branch(top.clone(), d, crownH * .5, .028 * rk, 1); }
  if (sp.up > .5) branch(top.clone(), new V3(0, 1, 0), crownH * .55, .026 * rk, 1); // central leader
  // bark geometry: tapered open cylinders
  const geos = [];
  for (const s of segs) {
    const L = s.a.distanceTo(s.b); if (L < 1e-4) continue; const rs = s.lvl === 0 ? 7 : s.lvl < 3 ? 5 : 4;
    const c = new THREE.CylinderGeometry(s.r1, s.r0, L, rs, 1, true); c.translate(0, L / 2, 0);
    const uv = c.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(.3, s.r0 * 25), uv.getY(i) * L * 6);
    const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), s.b.clone().sub(s.a).normalize()); c.applyQuaternion(q); c.translate(s.a.x, s.a.y, s.a.z); geos.push(c);
  }
  let W = 0; for (const t of tips) W = Math.max(W, Math.hypot(t.p.x, t.p.z)); // crown half-width of the unit tree
  return { wood: mergeGeometries(geos), tips, trunkH, W: W + .1 };
}
function foliageGeo(sp, tips, seed, kind) {
  const R = rng(seed + 9), pos = [], nrm = [], uv = [], idx = [];
  const cy = sp.trunk + (1 - sp.trunk) * .5;
  const dense = kind === 'twig' ? 1 : (sp.dense || 1);
  for (const t of tips) {
    const n = Math.round((kind === 'twig' ? 1.4 : 2.2) * dense + R());
    for (let k = 0; k < n; k++) {
      const s = (kind === 'twig' ? .16 : .13) * (.8 + R() * .5);
      const c = t.p.clone().add(new V3((R() - .5) * .08, (R() - .3) * .06, (R() - .5) * .08));
      // random orientation; twig cards stand up roughly along the branch
      const ax = new V3(R() - .5, R() - .5, R() - .5).normalize(); let up = kind === 'twig' ? t.d.clone().add(new V3((R() - .5) * .6, .3, (R() - .5) * .6)).normalize() : new V3(R() - .5, R() - .5, R() - .5).normalize();
      const right = new V3().crossVectors(up, ax).normalize(); up = new V3().crossVectors(ax, right).normalize();
      const b = pos.length / 3; const corners = kind === 'twig' ? [[-1, 0], [1, 0], [1, 2], [-1, 2]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [u, v] of corners) {
        const p = c.clone().addScaledVector(right, u * s).addScaledVector(up, v * s); pos.push(p.x, p.y, p.z);
        const on = kind === 'twig' ? ax : p.clone().sub(new V3(0, cy, 0)).normalize(); nrm.push(on.x, on.y, on.z);
        uv.push((u + 1) / 2, kind === 'twig' ? v / 2 : (v + 1) / 2);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function palmGeos(seed) {
  const R = rng(seed), geos = [], fr = [];
  const trunk = new THREE.CylinderGeometry(.055, .065, .72, 10, 8, true); const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + .06 * Math.sin(y * 90) ; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  trunk.translate(0, .36, 0); const uv = trunk.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 8); geos.push(trunk);
  const crown = new THREE.SphereGeometry(.085, 10, 8); crown.translate(0, .74, 0); geos.push(crown);
  for (let i = 0; i < 46; i++) { // arched fronds as bent strips
    const az = i * 2.4 + R() * .3, el = .2 + R() * 1.1, len = .34 + R() * .12, segs = 6, pts = [];
    for (let k = 0; k <= segs; k++) { const t = k / segs; const r = len * t; const droop = t * t * (.5 + el * .2) * len; pts.push(new V3(Math.cos(az) * r * Math.cos(el * .6), .76 + Math.sin(el) * r * .6 - droop, Math.sin(az) * r * Math.cos(el * .6))); }
    const b = fr.length; fr.push({ pts, az });
  }
  const pos = [], nrm = [], uvs = [], idx = [];
  for (const f of fr) { const side = new V3(-Math.sin(f.az), 0, Math.cos(f.az)); for (let k = 0; k < f.pts.length; k++) { const t = k / (f.pts.length - 1), w = .05 * Math.sin(Math.PI * Math.min(1, t * 1.2 + .1)); const q = f.pts[k]; const b0 = pos.length / 3; pos.push(q.x - side.x * w, q.y, q.z - side.z * w, q.x + side.x * w, q.y, q.z + side.z * w); nrm.push(0, 1, 0, 0, 1, 0); uvs.push(0, t, 1, t); if (k) idx.push(b0 - 2, b0 - 1, b0 + 1, b0 - 2, b0 + 1, b0); } }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); fg.setIndex(idx);
  return { wood: mergeGeometries(geos), fronds: fg };
}
function frondTex() { return decalTex((g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#6f7a3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); for (let y = 4; y < h; y += 5) { const l = w * .48 * (.6 + .4 * Math.sin(y / h * Math.PI)); g.strokeStyle = `rgb(${60 + (y * 7) % 30},${95 + (y * 13) % 40},${40 + (y * 5) % 20})`; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 - l, y + 9); g.moveTo(w / 2, y); g.lineTo(w / 2 + l, y + 9); g.stroke(); } }, 64, 512); }

function swayMat(m) { // gentle wind for foliage (vertex shader, phase from instance position)
  m.onBeforeCompile = sh => { sh.uniforms.uT = ENG.timeU || (ENG.timeU = { value: 0 }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      float ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
      #else
      float ph = 0.;
      #endif
      float hgt = max(0., position.y - .3);
      transformed.x += sin(uT * 1.3 + ph + position.y * 3.) * .006 * hgt; transformed.z += cos(uT * 1.1 + ph * 1.7) * .005 * hgt;`); };
  return m;
}
const LEAFC = sp => (() => { const c = new THREE.Color(...sp.leaf).multiplyScalar(1 / .14).multiplyScalar(.78); const l = (c.r + c.g + c.b) / 3; return c.lerp(new THREE.Color(l, l, l), .25); })();
function buildTrees(S, placeY) {
  const sc = S.scene; const list = [];
  // DataSF street trees
  for (let i = 0; i < SF.stree.length; i += 4) { const x = SF.stree[i], z = SF.stree[i + 1], g = SF.stree[i + 2], dbh = SF.stree[i + 3]; list.push({ x, z, g, dbh, street: 1 }); }
  // OSM trees that are not street trees (plazas, courtyards, Salesforce Park)
  const sg = makeGrid(6); for (const t of list) sg.add(t.x, t.z, t.x, t.z, t);
  for (let i = 0; i < SF.trees.length; i += 2) { const x = SF.trees[i], z = SF.trees[i + 1]; if (sg.at(x, z).some(t => Math.hypot(t.x - x, t.z - z) < 2.5)) continue; list.push({ x, z, g: hashN(x, z) < .2 ? 1 : 11, dbh: 6 + hashN(z, x) * 8 }); }
  // crowns read from aerial photos that neither DataSF nor OSM list (plazas, courtyards, Salesforce Park):
  // NAIP 2022 (summer) and NOAA 2025 (February). Green in February -> evergreen species; bare -> deciduous.
  const naip = typeof SFN !== 'undefined' ? SFN.trees : [], ST = typeof SFN !== 'undefined' && SFN.stride || 4;
  const EVER = [11, 2, 1, 7, 8, 3, 11, 2], DECI = [0, 6, 4, 5, 6, 0];
  for (let i = 0; i < naip.length; i += ST) {
    const x = naip[i], z = naip[i + 1], r = naip[i + 2], roof = naip[i + 3], ev = ST > 4 ? naip[i + 4] : 1;
    const h = hashN(x, z);
    const g = roof ? [10, 2, 11, 10, 9, 2, 11, 8][Math.floor(h * 8)] : (ev ? EVER : DECI)[Math.floor(h * (ev ? EVER : DECI).length)];
    list.push({ x, z, g, cw: 2 * r, y: roof && S.stcRoof ? S.stcRoof.h : undefined });
  }
  if (S.stcRoof && !naip.some((v, i) => i % ST === 3 && v)) { const { pts, h } = S.stcRoof; const R2 = rng(44); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let k = 0; k < 140; k++) { const x = x0 + R2() * (x1 - x0), z = z0 + R2() * (z1 - z0); if (pip(x, z, pts)) list.push({ x, z, g: [10, 2, 11, 9][k % 4], dbh: 8 + R2() * 10, y: h }); } }
  // size from trunk diameter (DBH, inches; SF street-tree inventories): height, crown width and trunk are separate,
  // so a 2-inch sapling is a 4 m stick with a narrow crown, not a scaled-down copy of a mature tree
  const AL = [ // [height factor, crown-width factor] per species
    [1.1, 1.1], [.85, 1.3], [1, .9], [.8, .85], [.75, .7], [.9, .6], [.9, 1], [.7, 1.2], [.7, 1.1], [1, 1], [1.2, .9], [.85, 1]];
  const sizeOf = t => {
    const sp = TREE_SP[t.g] || TREE_SP[11], [fH, fW] = AL[t.g] || AL[11];
    let dbh = t.dbh;
    if (dbh == null) dbh = clamp((t.cw / fW - .9) / .33, 2, 40); // aerial crown -> trunk
    if (!dbh) dbh = 8;
    const H = clamp((1.5 + 1.9 * Math.pow(dbh, .62)) * fH, 2.6, sp.H[1] * 1.1) * (.92 + hashN(t.x, 3) * .16);
    const cw = clamp(t.cw ?? (.9 + .33 * dbh) * fW, 1, 18) * (.9 + hashN(t.z, 7) * .2);
    return { dbh, H, cw, cls: dbh < 4 ? 0 : dbh < 10 ? 1 : 2 };
  };
  const leafT = leafAtlas(), twigT = twigAtlas(), barkP = PHOTO.tex.bark_platanus;
  const VAR = 3, inst = new Map();
  const slot = k => { let a = inst.get(k); if (!a) inst.set(k, a = []); return a; };
  const wells = [], pots = [], stakes = [];
  for (const t of list) {
    let y = t.y ?? placeY(t.x, t.z); if (y == null) continue;
    if (y < 1 && onRoad(t.x, t.z)) { // no trunk in the roadway: step back onto the sidewalk (basins sit ~0.7 m from the curb); aerial crowns overhang the street
      const nr = nearestRoad(t.x, t.z, 25); if (!nr) continue;
      const ex = nr.b[0] - nr.a[0], ez = nr.b[1] - nr.a[1], el = Math.hypot(ex, ez) || 1; let nx = -ez / el, nz = ex / el;
      if ((t.x - nr.a[0]) * nx + (t.z - nr.a[1]) * nz < 0) { nx = -nx; nz = -nz; }
      const kMax = t.street ? 3.5 : 2.6; let k = 0; while (k < kMax && onRoad(t.x + nx * k, t.z + nz * k)) k += .2;
      if (k >= kMax) continue; t.x += nx * (k + .75); t.z += nz * (k + .75); y = placeY(t.x, t.z); if (y == null) continue;
    }
    if (y < 1 && onRoad(t.x, t.z)) continue;
    const sp = TREE_SP[t.g] || TREE_SP[11]; const z = sizeOf(t);
    if (sp.palm) z.cls = 2;
    const v = Math.floor(hashN(t.x * 1.3, t.z) * VAR);
    slot(t.g * 100 + z.cls * 10 + v).push({ x: t.x, y, z: t.z, H: sp.palm ? clamp(3 + z.dbh * .5, 4, 13) : z.H, cw: z.cw, dbh: z.dbh, rot: hashN(t.z, t.x) * 6.28 });
    if (t.street && y < 1) {
      const nr = nearestRoad(t.x, t.z, 20); const ry = nr ? Math.atan2(nr.b[0] - nr.a[0], nr.b[1] - nr.a[1]) : 0;
      (z.dbh > 30 ? pots : wells).push(mtx(t.x, y, t.z, ry)); S.col.box(t.x, t.z, .45, .45, 0, -1, 3);
      if (z.dbh <= 3.5 && !sp.palm) stakes.push(mtx(t.x, y, t.z, ry)); // newly planted: two lodgepole stakes and ties
    }
  }
  const barkMat = sp => { const bm = barkP?.mean ? (barkP.mean.x + barkP.mean.y + barkP.mean.z) / 3 : .5; const m = std({ color: new THREE.Color(...sp.bark).multiplyScalar(Math.min(2.2, .32 / bm)), roughness: .95 }); if (barkP) { m.map = barkP.map; m.normalMap = barkP.normal; m.normalScale.set(.8, .8); } return m; };
  const mkI = (geo, mat, ms, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = cast; m.receiveShadow = true; sc.add(m); return m; };
  const depthFor = tex => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .45 });
  const BM = new Map(), barkOf = g => { if (!BM.has(g)) BM.set(g, barkMat(TREE_SP[g])); return BM.get(g); };
  const med = a => { const b = [...a].sort((p, q) => p - q); return b[b.length >> 1]; };
  for (const [k, ts] of inst) {
    const g = Math.floor(k / 100), cls = Math.floor(k / 10) % 10, v = k % 10, sp = TREE_SP[g];
    if (sp.palm) {
      const ms = ts.map(t => new THREE.Matrix4().compose(new V3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), t.rot), new V3(t.H, t.H, t.H)));
      const P = palmGeos(500 + v); mkI(P.wood, std({ color: 0x8a7a62, roughness: .95, map: barkP?.map }), ms); const f = mkI(P.fronds, swayMat(std({ map: frondTex(), alphaTest: .4, side: THREE.DoubleSide, roughness: .8, color: 0xb8c4a0 })), ms); f.customDepthMaterial = depthFor(frondTex()); continue;
    }
    // one shared shape per (species, growth class, variant), sized per tree; trunk thickness set for the class's median tree
    const Hm = med(ts.map(t => t.H)), cwm = med(ts.map(t => t.cw)), dbhm = med(ts.map(t => t.dbh));
    const clear = cls === 0 ? 1.7 : cls === 1 ? 2.3 : Math.max(2.6, sp.trunk * Hm * .8); // street trees are pruned clear of heads and trucks
    const o = { trunk: clamp(clear / Hm, .22, .62), lvDrop: cls === 0 ? 2 : cls === 1 ? 1 : 0, kidsDrop: cls === 0 ? 1 : 0 };
    const seed = 100 + g * 17 + v * 5 + cls * 31;
    const T0 = growTree(sp, seed, o), sxm = cwm / 2 / T0.W;
    o.r0 = clamp(dbhm * .0127 / sxm, .004, .08);
    const T = growTree(sp, seed, o);
    const ms = ts.map(t => { const sx = t.cw / 2 / T.W; return new THREE.Matrix4().compose(new V3(t.x, t.y, t.z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), t.rot), new V3(sx, t.H, sx)); });
    mkI(T.wood, barkOf(g), ms);
    if (sp.twig) { const fg = foliageGeo(sp, T.tips, g * 7 + v + cls * 3, 'twig'); const m = mkI(fg, swayMat(std({ map: twigT, alphaTest: .4, side: THREE.DoubleSide, roughness: .9, color: 0xe2d9cc })), ms); m.customDepthMaterial = depthFor(twigT); }
    else { const fg = foliageGeo({ ...sp, trunk: o.trunk }, T.tips, g * 7 + v + cls * 3, 'leaf'); const m = mkI(fg, swayMat(std({ map: leafT, alphaTest: .45, side: THREE.DoubleSide, roughness: .75, color: LEAFC(sp) })), ms); m.customDepthMaterial = depthFor(leafT); }
  }
  if (stakes.length) { // two 5 cm lodgepole stakes either side of the sapling, black rubber ties
    const gs = [], tie = [];
    for (const sx of [-.32, .32]) { const c = new THREE.CylinderGeometry(.028, .03, 2.1, 7); c.translate(sx, 1.05, 0); gs.push(c); const b = new THREE.BoxGeometry(.3, .035, .02); b.translate(sx / 2, 1.35, 0); tie.push(b); }
    mkI(mergeGeometries(gs), std({ color: 0x9a8466, roughness: .9 }), stakes); mkI(mergeGeometries(tie), std({ color: 0x1c1c1c, roughness: .7 }), stakes, false);
  }
  // tree basins: soil cut-outs with a thin steel edge; large trees in concrete planters
  if (wells.length) {
    const soil = new THREE.BoxGeometry(1.1, .04, 1.1); soil.translate(0, -.015, 0); mkI(soil, G('dirt'), wells, false);
    const rim = new THREE.BoxGeometry(1.18, .02, 1.18); rim.translate(0, -.005, 0); mkI(rim, std({ color: 0x575a5c, roughness: .6, metalness: .6, poly: 1 }), wells, false);
  }
  if (pots.length) { const pot = new THREE.CylinderGeometry(.75, .65, .7, 20); pot.translate(0, .35, 0); mkI(pot, M('concrete'), pots); }
  S.upd.push(() => { if (ENG.timeU) ENG.timeU.value = ENG.t; });
}

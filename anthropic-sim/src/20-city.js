// ============================================================
//  San Francisco SoMa, built from OpenStreetMap data (SF const)
//  Origin = 1st St & Howard St. Howard runs along +X (toward the Bay).
// ============================================================
const CITY = {};
const gy = (x, z) => (CITY.mask && onRoad(x, z)) ? 0 : SWY;
const flatPts = f => { const a = []; for (let i = 0; i < f.length; i += 2) a.push([f[i], f[i + 1]]); return a; };
function pip(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (((a[1] > z) !== (b[1] > z)) && (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])) c = !c; } return c; }
function polyArea(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
function centroid(p) { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; }
function quadOut(gb, a, b, c, d, n, ua, ub, uc, ud) { // auto-fix winding so the face points along n
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
  if (fx * n[0] + fy * n[1] + fz * n[2] >= 0) gb.quad(a, b, c, d, n, ua, ub, uc, ud); else gb.quad(a, d, c, b, n, ua, ud, uc, ub);
}
function triOut(gb, a, b, c, n, ua, ub, uc) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const fy = uz * vx - ux * vz; if (fy * n[1] >= 0) gb.tri(a, b, c, n, ua, ub, uc); else gb.tri(a, c, b, n, ua, uc, ub);
}
// polyline ribbon on the ground (miter joins). off = lateral offset of the centerline
function ribbon(gb, pts, w, y, uScale = 8, off = 0, vScale = null) {
  if (pts.length < 2) return;
  const L = [], R = []; let dist = [0];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    let mit = 1;
    if (i > 0 && i < pts.length - 1) { const d1 = [p[0] - a[0], p[1] - a[1]], l1 = Math.hypot(...d1) || 1; const nx1 = -d1[1] / l1, nz1 = d1[0] / l1; mit = 1 / Math.max(.5, (-tz) * nx1 + tx * nz1); }
    const nx = -tz, nz = tx;
    L.push([p[0] + nx * (off + w / 2) * mit, p[1] + nz * (off + w / 2) * mit]); R.push([p[0] + nx * (off - w / 2) * mit, p[1] + nz * (off - w / 2) * mit]);
    if (i > 0) dist.push(dist[i - 1] + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]));
  }
  const up = [0, 1, 0], vs = vScale || w;
  for (let i = 0; i < pts.length - 1; i++) {
    const u0 = dist[i] / uScale, u1 = dist[i + 1] / uScale;
    quadOut(gb, [L[i][0], y, L[i][1]], [R[i][0], y, R[i][1]], [R[i + 1][0], y, R[i + 1][1]], [L[i + 1][0], y, L[i + 1][1]], up, [u0, 0], [u0, w / vs], [u1, w / vs], [u1, 0]);
  }
}
// sample a polyline at fixed spacing → [{x,z,tx,tz,d}]
function samplePoly(pts, step) {
  const out = []; let carry = 0, total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1e-4) continue;
    let t = carry; while (t <= L) { out.push({ x: a[0] + dx * t / L, z: a[1] + dz * t / L, tx: dx / L, tz: dz / L, d: total + t }); t += step; }
    carry = t - L; total += L;
  }
  return out;
}
// ---- spatial helpers ----
function makeGrid(cell) { const g = new Map(); return { cell, g, add(x0, z0, x1, z1, v) { for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = i * 100003 + j; let a = g.get(k); if (!a) g.set(k, a = []); a.push(v); } }, at(x, z) { return g.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell)) || []; } }; }
function distSeg(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9; const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1); return [Math.hypot(px - ax - dx * t, pz - az - dz * t), t]; }

function indexCity() {
  if (CITY.B) return;
  CITY.B = SF.buildings.map((b, i) => { const pts = flatPts(b.p); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { ...b, i, pts, x0, x1, z0, z1, mh: b.mh || 0 }; });
  CITY.bg = makeGrid(25); for (const b of CITY.B) CITY.bg.add(b.x0, b.z0, b.x1, b.z1, b);
  CITY.R = SF.roads.map((r, i) => { let pts = flatPts(r.p), hw = r.w / 2; if (r.el != null) { pts = offsetLine(pts, (r.er - r.el) / 2); hw = (r.el + r.er) / 2; } return { ...r, i, pts, hw, w: hw * 2 }; });
  CITY.rg = makeGrid(20);
  for (const r of CITY.R) for (let k = 0; k < r.pts.length - 1; k++) { const a = r.pts[k], b = r.pts[k + 1]; CITY.rg.add(Math.min(a[0], b[0]) - r.hw, Math.min(a[1], b[1]) - r.hw, Math.max(a[0], b[0]) + r.hw, Math.max(a[1], b[1]) + r.hw, [r, k]); }
}
function buildingAt(x, z) { for (const b of CITY.bg.at(x, z)) if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && pip(x, z, b.pts)) return b; return null; }
function insideOtherRoad(x, z, self, margin, skipMinor) {
  for (const [r, k] of CITY.rg.at(x, z)) {
    if (r === self || r.br || (self && r.n && r.n === self.n)) continue;
    if (skipMinor && (r.k === 'service' || r.k === 'busway' || r.k === 'pedestrian')) continue;
    const a = r.pts[k], b = r.pts[k + 1]; if (distSeg(x, z, a[0], a[1], b[0], b[1])[0] < r.hw - margin) return r;
  }
  return null;
}
function nearestRoad(x, z, maxD = 40) {
  let best = null, bd = maxD;
  for (const [r, k] of CITY.rg.at(x, z)) { if (r.br || r.k === 'pedestrian') continue; const a = r.pts[k], b = r.pts[k + 1]; const [d] = distSeg(x, z, a[0], a[1], b[0], b[1]); if (d < bd) { bd = d; best = { r, a, b, d }; } }
  return best;
}

// ---- facade materials ----
const FACADE = {};
function facadeMat(kind, v) {
  const key = kind + v; if (FACADE[key]) return FACADE[key];
  const t = facadeTex(kind, v * 7 + 3, true);
  const m = std({ t, roughness: 1, metalness: 1, metalMap: true, emis: 0xffdcae, ei: 0, ns: .6, envI: kind.startsWith('curtain') || kind === 'tower' ? 1.25 : 1 });
  m.userData.facade = true; return FACADE[key] = m;
}
function storefrontMat(v) {
  const key = 'store' + v; if (FACADE[key]) return FACADE[key];
  const n = makeVN(300 + v);
  const t = pixMaps(512, 256, (u, vv) => {
    const bu = (u * 2) % 1, y = 1 - vv; // y: 0 bottom → 1 top (4.5m)
    const band = y > .8, frame = bu < .02 || bu > .98 || y < .06 || Math.abs(y - .8) < .015 || Math.abs(bu - .5) < .008, door = v % 2 === 0 && bu > .55 && bu < .78 && y < .62;
    if (band) { const f = fbm(n, u, vv, 4, 3); return [...mul3(v % 3 === 0 ? [44, 44, 46] : v % 3 === 1 ? [196, 190, 180] : [120, 92, 70], .9 + f * .15), .6, .6, .2, 0]; }
    if (frame) return [58, 60, 62, .35, .9, .9, 0];
    const inside = fbm(n, u * 2, vv * 2, 3, 3);
    const c = mul3([40, 44, 48], .7 + inside * .6 + (door ? .2 : 0) + y * .15);
    return [...c, .05, .3, .85, .25 + inside * .3];
  }, { normal: 1.5, metal: true, emis: true });
  const m = std({ t, roughness: 1, metalness: 1, metalMap: true, emis: 0xfff0dc, ei: .35, envI: 1.3 });
  return FACADE[key] = m;
}
function setNight(k) { // 0 day .. 1 night: window lights
  for (const m of Object.values(FACADE)) { if (m.userData.facade) m.emissiveIntensity = k * 1.6; else m.emissiveIntensity = .35 + k * 1.2; }
  if (CITY.lampMat) CITY.lampMat.emissiveIntensity = .2 + k * 6;
  setFacadeNight(k, 1 - k);
}

function facadeKind(b, r) {
  const n = b.n || '', m = (b.m || '').toLowerCase();
  if (/^Foundry Square/.test(n)) return 'curtainG';
  if (m.includes('glass')) return r < .6 ? 'curtain' : 'curtainG';
  if (m.includes('brick')) return 'brick';
  if (m.includes('concrete')) return 'concrete';
  if (m.includes('stone')) return 'stone';
  if (b.h > 70) return r < .5 ? 'curtain' : r < .7 ? 'curtainG' : r < .88 ? 'punched' : 'stone';
  if (b.h > 30) return r < .32 ? 'curtain' : r < .58 ? 'punched' : r < .74 ? 'stone' : r < .88 ? 'concrete' : 'curtainG';
  return r < .5 ? 'brick' : r < .75 ? 'punched' : r < .9 ? 'concrete' : 'stone';
}

// ---- tree / prop geometry ----
function treeGeos() {
  if (CITY.tg) return CITY.tg;
  const R = rng(5), blobs = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.IcosahedronGeometry(1, 2); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const s = 1 + (hashN(x * 3 + i, y * 3, z * 3) - .5) * .45; p.setXYZ(k, x * s, y * s, z * s); }
    g.computeVertexNormals();
    const a = R() * Math.PI * 2, rr = i === 0 ? 0 : .9 + R() * .5; const sc = i === 0 ? 1.7 : 1.05 + R() * .5;
    g.scale(sc, sc * .85, sc); g.translate(Math.cos(a) * rr, (i === 0 ? 0 : (R() - .3) * 1.2), Math.sin(a) * rr); blobs.push(cleanGeo(g));
  }
  const canopy = mergeGeometries(blobs); canopy.translate(0, 5.2, 0);
  const trunk = cleanGeo(new THREE.CylinderGeometry(.11, .16, 4.4, 8)); trunk.translate(0, 2.2, 0);
  const b1 = cleanGeo(new THREE.CylinderGeometry(.05, .08, 1.6, 6)); b1.rotateZ(.6); b1.translate(.45, 3.9, 0);
  const b2 = cleanGeo(new THREE.CylinderGeometry(.05, .08, 1.5, 6)); b2.rotateZ(-.7); b2.rotateY(1.8); b2.translate(-.3, 3.8, .3);
  const grate = cleanGeo(new THREE.BoxGeometry(1.4, .03, 1.4)); grate.translate(0, .015, 0);
  return CITY.tg = { canopy, trunk: mergeGeometries([trunk, b1, b2]), grate };
}
function addInstanced(scene, geo, mat, mats, o = {}) {
  if (!mats.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((m, i) => im.setMatrixAt(i, m));
  if (o.colors) { mats.forEach((_, i) => im.setColorAt(i, o.colors[i])); }
  im.castShadow = o.cast ?? true; im.receiveShadow = o.receive ?? true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
  scene.add(im); return im;
}
const mtx = (x, y, z, ry = 0, s = 1) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), typeof s === 'number' ? new V3(s, s, s) : s);

// ---- shop sign atlas ----
function signAtlas(names) {
  const cols = 4, rows = Math.ceil(names.length / cols), cw = 512, ch = 96;
  const c = canv(cw * cols, Math.max(ch, ch * rows)); const g = c.getContext('2d');
  const uv = [];
  names.forEach((nm, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; const st = hashN(i, 9);
    g.fillStyle = st < .33 ? '#1c1c1d' : st < .66 ? '#efe9de' : '#2d4b3f'; g.fillRect(x, y, cw, ch);
    g.fillStyle = st < .33 ? '#f2ede4' : st < .66 ? '#2a2622' : '#f3efe6';
    let fs = 52; g.font = `600 ${fs}px Pretendard, Helvetica, Arial, sans-serif`;
    while (g.measureText(nm).width > cw - 40 && fs > 20) { fs -= 2; g.font = `600 ${fs}px Pretendard, Helvetica, Arial, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, x + cw / 2, y + ch / 2 + 2);
    uv.push([(i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, ((i % cols) + 1) / cols, 1 - Math.floor(i / cols) / rows]);
  });
  const t = texFromCanvas(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return { t, uv, rows };
}
// text texture helper (single sign / label)
function textTex(lines, o = {}) {
  const w = o.w || 1024, h = o.h || 256, c = canv(w, h), g = c.getContext('2d');
  g.fillStyle = o.bg || '#111'; g.fillRect(0, 0, w, h);
  g.fillStyle = o.fg || '#fff'; g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((ln, i) => { const s = typeof ln === 'string' ? { t: ln } : ln; g.font = `${s.wt || 500} ${s.fs || o.fs || 90}px ${s.ff || o.ff || 'Pretendard, Helvetica, Arial, sans-serif'}`; g.fillStyle = s.c || o.fg || '#fff'; g.fillText(s.t, o.align === 'left' ? (o.pad || 40) : w / 2, (h / (L.length + 1)) * (i + 1) + (s.dy || 0)); });
  const t = texFromCanvas(c, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// ============================================================
function buildSF(progress) {
  indexCity();
  const S = { name: 'sf', scene: new THREE.Scene(), col: new Collider(), items: [], upd: [], exposure: .92, lat: 37.7885, lon: -122.396 };
  const sc = S.scene; CITY.S = S;
  const north = SF.meta.north, east = [-north[1], north[0]]; S.north = north; S.east = east;

  // ---------- sky, sun, fog ----------
  const sky = new Sky(); sky.scale.setScalar(6000); const su = sky.material.uniforms;
  su.turbidity.value = 3.2; su.rayleigh.value = 1.1; su.mieCoefficient.value = .006; su.mieDirectionalG.value = .82; sc.add(sky); S.sky = sky;
  const skyScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(6000); skyScene.add(sky2); S.sky2 = sky2;
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(5000, 32), new THREE.MeshBasicMaterial({ color: 0x4a453f })); envGround.rotation.x = -Math.PI / 2; envGround.position.y = -30; skyScene.add(envGround);
  // city skyline ring for reflections and ambient light: glass and paint reflect façades near the horizon, not open sky
  const skyline = (() => {
    const tex = decalTex((g, w, h) => {
      const R = rng(808); g.clearRect(0, 0, w, h); let x = 0;
      while (x < w) {
        const bw = 18 + R() * 70, top = h * (.12 + R() * .7), k = R();
        const base = k < .35 ? [96 + R() * 40, 104 + R() * 40, 112 + R() * 40] : k < .7 ? [150 + R() * 50, 142 + R() * 45, 128 + R() * 40] : [70 + R() * 30, 84 + R() * 30, 92 + R() * 30];
        g.fillStyle = `rgb(${base.map(v => v | 0)})`; g.fillRect(x, top, bw, h - top);
        const ww = 3 + R() * 3, wh = 4 + R() * 3, gx = ww + 2 + R() * 3, gy = wh + 3 + R() * 3;
        g.fillStyle = `rgba(30,38,46,${.35 + R() * .35})`;
        for (let yy = top + 4; yy < h - 4; yy += gy) for (let xx = x + 3; xx < x + bw - ww - 2; xx += gx) g.fillRect(xx, yy, ww, wh);
        x += bw + (R() < .2 ? R() * 12 : 0);
      }
    }, 2048, 512);
    tex.wrapS = THREE.RepeatWrapping;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(60, 60, 58, 96, 1, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: .5, side: THREE.BackSide, fog: false }));
    m.position.y = -1; skyScene.add(m); return m;
  })();
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.0); sun.castShadow = true;
  sun.shadow.mapSize.set(ENG.Q.shadow, ENG.Q.shadow); const sh = sun.shadow.camera; sh.left = -70; sh.right = 70; sh.top = 70; sh.bottom = -70; sh.near = 10; sh.far = 900;
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .04; S.sun = sun;
  // cascaded shadow maps: sharp shadows at the player's feet and building shadows out to ~900 m on the same sun
  let csm = null;
  if (!CITY.noCSM) {
    csm = new CSM({ camera: ENG.camera, parent: sc, cascades: ENG.Q.shadow >= 4096 ? 4 : 3, maxFar: 900, mode: 'practical', shadowMapSize: Math.min(ENG.Q.shadow, 2048), shadowBias: -.00025, lightDirection: new V3(0, -1, 0), lightIntensity: 3, lightNear: 1, lightFar: 3000, lightMargin: 400 });
    // three r170's CSM chunk (injected globally) calls getPointShadow without the shadowIntensity argument; any scene with a shadowed point light then fails to compile
    THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('pointLightShadow.shadowMapSize, pointLightShadow.shadowBias', 'pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias');
    csm.fade = true;
    for (const l of csm.lights) { l.shadow.normalBias = .05; l.color.setHex(0xfff1dc); }
    S.csm = csm;
  } else { sc.add(sun); sc.add(sun.target); }
  const hemi = new THREE.HemisphereLight(0xdde4ea, 0x9a8f80, .3); sc.add(hemi); S.hemi = hemi;
  sc.fog = new THREE.FogExp2(0xc9d2d8, .0011);
  S.setTime = ms => {
    const sp = solarPos(ms, 37.7885, -122.396); S.solar = sp;
    const ce = Math.cos(sp.el), dir = new V3(north[0] * Math.cos(sp.az) * ce + east[0] * Math.sin(sp.az) * ce, Math.sin(sp.el), north[1] * Math.cos(sp.az) * ce + east[1] * Math.sin(sp.az) * ce);
    S.sunDir = dir; FACADE_SUN.value.copy(dir);
    const elv = Math.max(dir.y, -.2);
    su.sunPosition.value.copy(dir); sky2.material.uniforms.sunPosition.value.copy(dir);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) sky2.material.uniforms[k].value = su[k].value;
    sky2.material.uniforms.rayleigh.value = su.rayleigh.value * .55; sky2.material.uniforms.turbidity.value = 6;
    const day = smooth(clamp((elv + .05) / .25, 0, 1)), low = 1 - smooth(clamp(elv / .35, 0, 1));
    envGround.material.color.setRGB(.3, .28, .25).multiplyScalar(.04 + .96 * day);
    sun.intensity = 4.2 * day; sun.color.setRGB(1, lerp(.97, .78, low), lerp(.92, .6, low));
    FACADE_SUNC.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);
    if (csm) { csm.lightDirection.copy(dir).multiplyScalar(-1); for (const l of csm.lights) { l.intensity = sun.intensity; l.color.copy(sun.color); } }
    hemi.intensity = .12 + .22 * day; hemi.color.setRGB(lerp(.35, .86, day), lerp(.4, .88, day), lerp(.55, .9, day));
    const fogC = new THREE.Color().setRGB(lerp(.09, .79, day), lerp(.1, .82, day), lerp(.14, .85, day)); sc.fog.color.copy(fogC);
    sc.fog.density = S.fogBase ?? .0011;
    S.night = 1 - day; setNight(S.night); if (S.fleet) S.fleet.night(S.night);
    S.exposure = lerp(1.25, .92, day); if (ENG.active === S) ENG.renderer.toneMappingExposure = S.exposure * ENG.exK; skyline.material.color.setScalar(.03 + 1.9 * day);
    if (!S.envAt || Math.abs(S.envAt - ms) > 20 * 60000) { S.envAt = ms; if (S.envRT) S.envRT.dispose(); S.envRT = ENG.pmrem.fromScene(skyScene, .02); sc.environment = S.envRT.texture; sc.environmentIntensity = .2 + .38 * day; S.cityEnvDirty = true; }
    if (S.cityEnvDirty && S.captureCity) S.captureCity();
  };
  // street-canyon environment: the sky probe sees open sky in every direction, so glass only ever reflected sky and
  // shaded streets were lit as if in an open field. Capture the real surroundings once (and again when the light changes)
  // from the middle of 1st & Howard and use that for reflections and ambient light.
  S.captureCity = () => {
    S.cityEnvDirty = false;
    if (!S.cubeRT) { S.cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType }); S.cubeCam = new THREE.CubeCamera(.5, 2500, S.cubeRT); S.cubeCam.position.set(-6, 9, -4); }
    const r = ENG.renderer, ex = r.toneMapping; sc.environment = S.envRT.texture;
    S.cubeCam.update(r, sc);
    if (S.cityEnv) S.cityEnv.dispose(); S.cityEnv = ENG.pmrem.fromCubemap(S.cubeRT.texture);
    sc.environment = S.cityEnv.texture;
  };
  S.followSun = () => {
    const p = PLAYER.pos, d = S.sunDir || new V3(0, 1, 0); const tx = Math.round(p.x / 2) * 2, tz = Math.round(p.z / 2) * 2;
    sun.target.position.set(tx, PLAYER.floor, tz); sun.position.set(tx + d.x * 400, PLAYER.floor + Math.max(d.y, .05) * 400, tz + d.z * 400); sun.target.updateMatrixWorld();
  };
  progress(.1);

  buildStreets(S);
  progress(.35);

  const addGB = (gb, mat, cast = false) => { if (gb.empty) return; const m = new THREE.Mesh(gb.geo(), mat); m.receiveShadow = true; m.castShadow = cast; sc.add(m); return m; };
  // ---------- buildings ----------
  S.skipFS4 = typeof buildHQ === 'function'; // 500 Howard is built in detail (shell, lobby, 8th floor)
  buildBuildings(S);
  if (S.skipFS4) buildHQ(S);
  S.groundY = (x, z) => gy(x, z);
  progress(.55);

  // ---------- filler skyline beyond the mapped radius ----------
  {
    const fb = new Batch(), RF = rng(901); const mats = [facadeMat('punched', 0), facadeMat('concrete', 0), facadeMat('curtain', 1), facadeMat('brick', 1), facadeMat('stone', 0)];
    for (let i = -32; i <= 32; i++) for (let j = -32; j <= 32; j++) {
      const x = i * 46 + RF() * 10, z = j * 46 + RF() * 10, d = Math.hypot(x, z); if (d < 760 || d > 1900) continue;
      if (CITY.shore && (x - CITY.shore.x) * CITY.shore.nx + (z - CITY.shore.z) * CITY.shore.nz > -10) continue;
      const fidi = (x * north[0] + z * north[1]) > 450; const h = fidi ? 30 + RF() * RF() * 170 : 10 + RF() * RF() * 45;
      const w = 18 + RF() * 18, dd = 18 + RF() * 18;
      const g = new THREE.BoxGeometry(w, h, dd); const uv = g.attributes.uv, pos = g.attributes.position, nrm = g.attributes.normal;
      for (let k = 0; k < uv.count; k++) { const nx = nrm.getX(k), nz = nrm.getZ(k); if (Math.abs(nrm.getY(k)) > .5) { uv.setXY(k, 0, 0); continue; } const along = Math.abs(nx) > .5 ? pos.getZ(k) : pos.getX(k); uv.setXY(k, along / 6 + RF() * 0, -(pos.getY(k) + h / 2) / 8); }
      fb.add(mats[Math.floor(RF() * mats.length)], g, mtx(x, h / 2, z, 0));
    }
    fb.build(sc, { cast: false });
  }
  buildBayBridge(S);
  buildFoundryPlaza(S);
  progress(.65);

  // ---------- street trees, lamps, signals, furniture ----------
  const placeY = (x, z) => { const b = buildingAt(x, z); if (!b) return gy(x, z); if (/Transit Center/.test(b.n || '')) return 22; return null; };
  buildTrees(S, placeY);
  buildAreas(S, placeY);
  // lamps (SF cobra-head)
  {
    const pole = cleanGeo(new THREE.CylinderGeometry(.07, .12, 8.5, 8)); pole.translate(0, 4.25, 0);
    const arm = cleanGeo(new THREE.CylinderGeometry(.045, .05, 2.4, 6)); arm.rotateX(Math.PI / 2 - .12); arm.translate(0, 8.4, 1.15);
    const head = cleanGeo(new RoundedBoxGeometry(.45, .16, .8, 2, .06)); head.translate(0, 8.45, 2.45);
    const lens = cleanGeo(new THREE.BoxGeometry(.32, .02, .6)); lens.translate(0, 8.36, 2.45);
    CITY.lampMat = std({ color: 0xfff6e8, emissive: 0xffe6c4, ei: .2 });
    const ms = [];
    for (let i = 0; i < SF.lamps.length; i += 2) { const x = SF.lamps[i], z = SF.lamps[i + 1]; if (buildingAt(x, z)) continue; const nr = nearestRoad(x, z, 25); let ry = 0; if (nr) { const [d, t] = distSeg(x, z, nr.a[0], nr.a[1], nr.b[0], nr.b[1]); const px = nr.a[0] + (nr.b[0] - nr.a[0]) * t, pz = nr.a[1] + (nr.b[1] - nr.a[1]) * t; ry = Math.atan2(px - x, pz - z); } ms.push(mtx(x, gy(x, z), z, ry)); S.col.box(x, z, .3, .3, 0, -1, 8); }
    addInstanced(sc, mergeGeometries([pole, arm, head]), M('steel'), ms); addInstanced(sc, lens, CITY.lampMat, ms, { cast: false });
  }
  // traffic signals
  {
    const pole = cleanGeo(new THREE.CylinderGeometry(.08, .1, 4.2, 8)); pole.translate(0, 2.1, 0);
    const box = cleanGeo(new RoundedBoxGeometry(.36, 1.0, .3, 2, .05)); box.translate(0, 3.5, .22);
    const ms = []; for (let i = 0; i < SF.signals.length; i += 2) { const x = SF.signals[i], z = SF.signals[i + 1]; const nr = nearestRoad(x, z, 30); if (!nr) continue; const tx = nr.b[0] - nr.a[0], tz = nr.b[1] - nr.a[1], L = Math.hypot(tx, tz) || 1; for (const sd of [-1, 1]) { const px = x + (-tz / L) * (nr.r.hw + 1.2) * sd, pz = z + (tx / L) * (nr.r.hw + 1.2) * sd; if (buildingAt(px, pz)) continue; ms.push(mtx(px, gy(px, pz), pz, Math.atan2(tx * -sd, tz * -sd))); } }
    addInstanced(sc, mergeGeometries([pole, box]), std({ color: 0x3b4a3a, roughness: .6, metalness: .5 }), ms);
    const lights = []; const red = std({ color: 0x220000, emissive: 0xff2a1a, ei: 3 }), grn = std({ color: 0x002200, emissive: 0x30ff7a, ei: 3 });
    const lg = cleanGeo(new THREE.CircleGeometry(.1, 12)); const lr = lg.clone(); lr.translate(0, 3.82, .375); const lgn = lg.clone(); lgn.translate(0, 3.18, .375);
    S.sigR = addInstanced(sc, lr, red, ms, { cast: false }); S.sigG = addInstanced(sc, lgn, grn, ms, { cast: false });
    S.upd.push(dt => { const ph = (ENG.t % 30) < 15; red.emissiveIntensity = ph ? 3 : .05; grn.emissiveIntensity = ph ? .05 : 3; });
  }
  // benches, bins, bike racks, bus shelters
  {
    const bench = cleanGeo(new RoundedBoxGeometry(1.8, .45, .55, 2, .05)); bench.translate(0, .45, 0);
    const bin = cleanGeo(new THREE.CylinderGeometry(.3, .28, .95, 14)); bin.translate(0, .48, 0);
    const rack = cleanGeo(new THREE.TorusGeometry(.38, .03, 6, 16, Math.PI)); rack.translate(0, .45, 0);
    const bm = [], nm = [], rm = [];
    for (let i = 0; i < SF.benches.length; i += 2) { const x = SF.benches[i], z = SF.benches[i + 1], y = placeY(x, z); if (y == null) continue; bm.push(mtx(x, y, z, hashN(x, z) * 6)); }
    for (let i = 0; i < SF.bins.length; i += 2) { const x = SF.bins[i], z = SF.bins[i + 1]; if (buildingAt(x, z)) continue; nm.push(mtx(x, gy(x, z), z)); }
    for (let i = 0; i < SF.bikes.length; i += 2) { const x = SF.bikes[i], z = SF.bikes[i + 1]; if (buildingAt(x, z) || (CITY.mask && [[0, 0], [.9, 0], [-.9, 0], [0, .9], [0, -.9]].some(([a, b]) => onRoad(x + a, z + b)))) continue; const nr = nearestRoad(x, z, 20); const ry = nr ? Math.atan2(nr.b[0] - nr.a[0], nr.b[1] - nr.a[1]) : 0; rm.push(mtx(x, gy(x, z), z, ry)); }
    addInstanced(sc, bench, M('walnut'), bm); addInstanced(sc, bin, std({ color: 0x3e4a3f, roughness: .6, metalness: .4 }), nm); addInstanced(sc, rack, M('steel'), rm);
    // Muni shelters
    const roof = cleanGeo(new THREE.BoxGeometry(4.2, .12, 1.6)); roof.translate(0, 2.5, 0);
    const back = cleanGeo(new THREE.BoxGeometry(4.0, 2.1, .04)); back.translate(0, 1.35, -.7);
    const posts = []; for (const sx of [-2, 2]) { const p = cleanGeo(new THREE.BoxGeometry(.08, 2.5, .08)); p.translate(sx, 1.25, -.7); posts.push(p); }
    const sm = []; for (const b of SF.bus) { const [x, z] = b; if (buildingAt(x, z)) continue; const nr = nearestRoad(x, z, 25); if (!nr) continue; const tx = nr.b[0] - nr.a[0], tz = nr.b[1] - nr.a[1]; const [d, t] = distSeg(x, z, nr.a[0], nr.a[1], nr.b[0], nr.b[1]); const px = nr.a[0] + tx * t, pz = nr.a[1] + tz * t; let ry = Math.atan2(tx, tz) + Math.PI / 2; const toRoad = Math.atan2(px - x, pz - z); if (Math.cos(ry - toRoad) < 0) ry += Math.PI; sm.push(mtx(x, gy(x, z), z, ry + Math.PI)); }
    addInstanced(sc, mergeGeometries([roof, ...posts]), M('steel'), sm); addInstanced(sc, back, M('glass'), sm, { cast: false });
  }
  // shop signs (atlas) on the nearest façade
  {
    const near = SF.shops.filter(s => Math.hypot(s[0], s[1]) < 360);
    const names = near.map(s => s[2]).slice(0, 96); const A = signAtlas(names); const gb = new GeoBuf();
    near.slice(0, 96).forEach((s, i) => {
      let best = null, bd = 18;
      for (const b of CITY.bg.at(s[0], s[1])) for (let k = 0; k < b.pts.length; k++) { const a = b.pts[k], c = b.pts[(k + 1) % b.pts.length]; const [d, t] = distSeg(s[0], s[1], a[0], a[1], c[0], c[1]); if (d < bd && Math.hypot(c[0] - a[0], c[1] - a[1]) > 4) { bd = d; best = { b, a, c, t }; } }
      if (!best || best.b.n === 'Foundry Square IV') return;
      const { a, c } = best; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); const ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L; let nx = ez, nz = -ex;
      const t = clamp(best.t, 2.4 / L, 1 - 2.4 / L); let px = a[0] + (c[0] - a[0]) * t, pz = a[1] + (c[1] - a[1]) * t; if (pip(px + nx * .1, pz + nz * .1, best.b.pts)) { nx = -nx; nz = -nz; }
      px += nx * .06; pz += nz * .06; const hw = 1.9, y0 = 3.75, y1 = 4.35; let [u0, v0, u1, v1] = A.uv[i];
      if (ex * nz - ez * nx < 0) [u0, u1] = [u1, u0]; // text runs left→right for someone facing the shopfront
      quadOut(gb, [px - ex * hw, y0, pz - ez * hw], [px + ex * hw, y0, pz + ez * hw], [px + ex * hw, y1, pz + ez * hw], [px - ex * hw, y1, pz - ez * hw], [nx, 0, nz], [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
    });
    if (!gb.empty) { const m = new THREE.Mesh(gb.geo(), std({ map: null, roughness: .5, emissive: 0xffffff, ei: .08 })); m.material.map = A.t; m.material.emissiveMap = A.t; sc.add(m); CITY.signMesh = m; }
  }
  // BART / Muni Metro entrances on Market Street
  {
    const eb = new Batch(); const signT = textTex([{ t: 'BART · Muni', fs: 120, wt: 700 }], { w: 512, h: 160, bg: '#1d2c45', fg: '#fff' });
    for (const s of SF.subway) { const [x, z] = s; if (buildingAt(x, z)) continue; const nr = nearestRoad(x, z, 30); const ry = nr ? Math.atan2(nr.b[0] - nr.a[0], nr.b[1] - nr.a[1]) : 0; eb.box(M('steel'), x, .55, z, 2.6, 1.1, .08, ry); eb.box(M('steel'), x, .55, z, .08, 1.1, 5, ry); eb.box(M('metalDark'), x, -1, z, 2.5, 2, 5, ry); const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .44), std({ roughness: .5 })); sg.material.map = signT; sg.position.set(x, 2.6, z); sg.rotation.y = ry; sc.add(sg); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.6), M('steel')); pole.position.set(x, 1.3, z); sc.add(pole); }
    eb.build(sc);
  }
  progress(.75);

  // ---------- traffic ----------
  buildCars(S);
  buildFurniture(S);
  buildWalkers(S);
  progress(.85);

  S.surface = () => 'hard';
  S.update = dt => { for (const f of S.upd) f(dt); if (csm) csm.update(); else S.followSun(); };
  if (csm) { // every lit material in the city gets the cascade lookup; keep each material's own shader patch
    const done = new Set();
    sc.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) {
      if (done.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) continue; done.add(m);
      const own = m.onBeforeCompile, key = m.customProgramCacheKey(); csm.setupMaterial(m); const theirs = m.onBeforeCompile; m.customProgramCacheKey = () => key + '|csm';
      m.onBeforeCompile = (sh, r) => { if (own) own.call(m, sh, r); theirs.call(m, sh, r); }; m.needsUpdate = true;
    } });
    S.onResize = () => csm.updateFrustums();
  }
  return S;
}

// ---------- pedestrians ----------
function buildWalkers(S) {
  const sc = S.scene; const R = rng(4321);
  const paths = [];
  for (const r of CITY.R) {
    if (!['primary', 'secondary', 'tertiary', 'residential'].includes(r.k) || r.br) continue;
    if (!r.pts.some(p => Math.hypot(p[0], p[1]) < 330)) continue;
    for (const sd of [-1, 1]) {
      const off = sd * (r.hw + 2.3); const ss = samplePoly(r.pts, 2); let run = [];
      const flush = () => { if (run.length > 6) paths.push(run); run = []; };
      for (const s of ss) { const x = s.x + (-s.tz) * off, z = s.z + s.tx * off; if (buildingAt(x, z) || insideOtherRoad(x, z, r, -.5, false) || onRoad(x, z)) flush(); else run.push([x, z]); }
      flush();
    }
  }
  if (!paths.length) return;
  const N = 120, crowd = makeCrowd(sc, N), walkers = [];
  for (let i = 0; i < N; i++) { const p = paths[Math.floor(R() * paths.length)]; walkers.push({ p, i: R() * (p.length - 1), dir: R() < .5 ? 1 : -1, v: 1.15 + R() * .45, ph: R() * 6.28, h: .97 + R() * .06, lat: (R() - .5) * 2.2 }); }
  S.walkers = walkers;
  S.upd.push(dt => {
    walkers.forEach((w, i) => {
      const n = w.p.length; w.i += w.dir * w.v * dt / 2; if (w.i <= 0) { w.i = 0; w.dir = 1; } if (w.i >= n - 1.001) { w.i = n - 1.001; w.dir = -1; }
      const k = Math.floor(w.i), t = w.i - k, a = w.p[k], b = w.p[k + 1];
      const x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); const yaw = Math.atan2((b[0] - a[0]) * w.dir, (b[1] - a[1]) * w.dir);
      w.ph += dt * w.v * 5.2;
      const lat = w.lat * (w.dir > 0 ? 1 : -1) * .5 + (w.dir > 0 ? .45 : -.45); // keep to the right like real pedestrians
      const px = x + Math.cos(yaw) * lat, pz = z - Math.sin(yaw) * lat;
      w.x = px; w.z = pz;
      crowd.pose(i, px, SWY, pz, yaw, w.ph, .42, w.h);
    });
    crowd.flush();
  });
}

// ---------- Salesforce Transit Center: elevated white skin, glass ground floor, rooftop park ----------
function buildTransitCenter(S, b, pts) {
  const sc = S.scene, H = 22, LIFT = 7.5, gb = new GeoBuf(), glass = new GeoBuf(), cb = new Batch();
  const [cx, cz] = centroid(pts); let per = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], c = pts[(i + 1) % pts.length]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .05) continue;
    const ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L; let nx = ez, nz = -ex; if (pip((a[0] + c[0]) / 2 + nx * .05, (a[1] + c[1]) / 2 + nz * .05, pts)) { nx = -nx; nz = -nz; }
    const u0 = per / 6, u1 = (per + L) / 6;
    quadOut(gb, [a[0], LIFT, a[1]], [c[0], LIFT, c[1]], [c[0], H, c[1]], [a[0], H, a[1]], [nx, 0, nz], [u0, 0], [u1, 0], [u1, -(H - LIFT) / 6], [u0, -(H - LIFT) / 6]);
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, overRoad = nearestRoad(mx, mz, 40);
    const onRoad = overRoad && overRoad.d < overRoad.r.hw + 1.5 && !['service', 'pedestrian'].includes(overRoad.r.k);
    if (!onRoad) { const ia = [a[0] - nx * 1.2, a[1] - nz * 1.2], ic = [c[0] - nx * 1.2, c[1] - nz * 1.2]; quadOut(glass, [ia[0], 0, ia[1]], [ic[0], 0, ic[1]], [ic[0], LIFT, ic[1]], [ia[0], LIFT, ia[1]], [nx, 0, nz], [0, 0], [1, 0], [1, 1], [0, 1]); S.col.seg(ia[0], ia[1], ic[0], ic[1], -1, LIFT); }
    for (const s of samplePoly([a, c], 14)) { const px = s.x - nx * 1.2, pz = s.z - nz * 1.2; if (!(onRoad && overRoad.d < overRoad.r.hw)) { cb.add(M('whitePlastic'), new THREE.CylinderGeometry(.45, .55, LIFT, 12), mtx(px, LIFT / 2, pz)); S.col.box(px, pz, 1, 1, 0, -1, LIFT); } }
    per += L;
  }
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []), roof = new GeoBuf(), under = new GeoBuf();
  for (const t of tris) { const q = t.map(k => [pts[k][0], H, pts[k][1]]); triOut(roof, q[0], q[1], q[2], [0, 1, 0], [q[0][0] / 6, q[0][2] / 6], [q[1][0] / 6, q[1][2] / 6], [q[2][0] / 6, q[2][2] / 6]); const w = t.map(k => [pts[k][0], LIFT, pts[k][1]]); triOut(under, w[0], w[1], w[2], [0, -1, 0], [0, 0], [0, 0], [0, 0]); }
  const add = (g, m) => { const me = new THREE.Mesh(g.geo(), m); me.castShadow = true; me.receiveShadow = true; sc.add(me); };
  add(gb, M('perforated')); add(roof, G('dirt')); add(under, M('whitePlastic')); add(glass, M('glass')); cb.build(sc);
  // park paths and railing
  const rail = new Batch(); for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1) continue; rail.box(M('glass'), (a[0] + c[0]) / 2, H + .55, (a[1] + c[1]) / 2, L, 1.1, .05, -Math.atan2(c[1] - a[1], c[0] - a[0])); }
  rail.build(sc, { cast: false });
  S.stcRoof = { pts, h: H };
}
// ---------- Bay Bridge west span, placed from real bearings (towers ~1.0 km @75°, ~1.6 km @61° from 500 Howard) ----------
function buildBayBridge(S) {
  const sc = S.scene, n = S.north, e = S.east, c0 = [-46, -37];
  const dir = (deg, d) => { const r = deg * Math.PI / 180; return [c0[0] + (n[0] * Math.cos(r) + e[0] * Math.sin(r)) * d, c0[1] + (n[1] * Math.cos(r) + e[1] * Math.sin(r)) * d]; };
  const T1 = dir(75, 1000), T2 = dir(61, 1600); let ax = T2[0] - T1[0], az = T2[1] - T1[1]; const span = Math.hypot(ax, az); ax /= span; az /= span;
  const at = s => [T1[0] + ax * s, T1[1] + az * s], ang = Math.atan2(ax, az);
  const steel = std({ color: 0x9da6ab, roughness: .5, metalness: .7 }), bb = new Batch();
  const deckY = 58, towersS = [0, span, span * 2 + 60, span * 3 + 60], anch = span * 1.5 + 30, ends = [-span * .55, span * 3.6 + 60];
  for (let s = -span * 1.2; s < ends[1]; s += 40) { const [x, z] = at(s + 20); const y = s < ends[0] ? lerp(20, deckY, clamp((s + span * 1.2) / (span * .65), 0, 1)) : deckY; bb.add(steel, new THREE.BoxGeometry(27, 7, 40), new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ang, 0)), new V3(1, 1, 1))); if (s % 120 === 0 && y < deckY) bb.box(M('concrete'), x, y / 2, z, 8, y, 8, ang); }
  for (const s of towersS) { const [x, z] = at(s); for (const o of [-13, 13]) bb.box(steel, x + Math.cos(ang) * o, 82, z - Math.sin(ang) * o, 4.5, 164, 6, ang); for (const hh of [64, 105, 150, 162]) bb.box(steel, x, hh, z, 30, 4, 4, ang); }
  { const [x, z] = at(anch); bb.box(M('concrete'), x, 52, z, 34, 104, 44, ang); }
  const cable = (a, t1, t2, b2) => { for (const o of [-13, 13]) { const pts = []; const arc = (u0, u1, y0, y1, sag) => { for (let i = 0; i <= 18; i++) { const f = i / 18, s = lerp(u0, u1, f); const [x, z] = at(s); pts.push(new V3(x + Math.cos(ang) * o, lerp(y0, y1, f) - sag * 4 * f * (1 - f), z - Math.sin(ang) * o)); } }; arc(a, t1, deckY + 5, 164, 20); arc(t1, t2, 164, 164, 98); arc(t2, b2, 164, deckY + 5, 20); bb.add(steel, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, .9, 5)); } };
  cable(ends[0], towersS[0], towersS[1], anch); cable(anch, towersS[2], towersS[3], ends[1]);
  bb.build(sc, { cast: false });
}
// ---------- Foundry Square plaza: bosque trees, big pots, café seating, "Time Signature" ----------
function buildFoundryPlaza(S) {
  const sc = S.scene, fb = new Batch();
  // café tables in the 405 Howard courtyard (SE corner of the intersection in game space: +x,+z)
  for (let k = 0; k < 6; k++) { const x = 16 + (k % 3) * 3.2, z = 15 + Math.floor(k / 3) * 3.4; fb.add(M('metalDark'), new THREE.CylinderGeometry(.4, .4, .04, 16), mtx(x, SWY + .74, z)); fb.add(M('metalDark'), new THREE.CylinderGeometry(.04, .04, .74, 8), mtx(x, SWY + .37, z)); for (let c = 0; c < 2; c++) fb.box(M('metalDark'), x + (c ? .7 : -.7), SWY + .45, z, .42, .05, .42); }
  fb.build(sc);
  // Richard Deutsch, "Time Signature" (2008): five tall curved stainless-steel vessels in front of 400 Howard
  const ss = std({ color: 0xd9dde0, roughness: .12, metalness: 1, envI: 1.5 });
  for (let k = 0; k < 5; k++) {
    const hgt = 13.5 + (k % 3) * 1.1, prof = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; prof.push(new THREE.Vector2(.25 + Math.sin(t * Math.PI) * (.9 + k * .08) + t * .15, t * hgt)); }
    const g = new THREE.LatheGeometry(prof, 28); g.scale(1, 1, .35); const m = new THREE.Mesh(g, ss);
    m.position.set(16 + k * 2.6, SWY, -18 - (k % 2) * 2.2); m.rotation.y = .5 + k * .35; m.rotation.z = (k - 2) * .03; m.castShadow = true; m.receiveShadow = true; sc.add(m);
    S.col.box(m.position.x, m.position.z, 1.6, 1.6, 0, -1, 15);
  }
}

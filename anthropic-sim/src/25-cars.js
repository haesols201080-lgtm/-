// ===================== cars: side-profile models (sedan / SUV / hatch / van / Waymo I-PACE), traffic & parked =====================
const CAR_T = {
  //        length width height belt  hood  deck  wheelbase wheel-r  cabin: rearBase roofRear roofFront windshieldBase (x from centre, + = front)
  sedan: { L: 4.85, W: 1.84, H: 1.44, yb: .93, hh: .9, dh: .98, wb: 2.85, wr: .335, xb: -1.25, xr0: -.75, xr1: .45, xw: 1.05, k: .8 },
  suv:   { L: 4.75, W: 1.9, H: 1.72, yb: 1.05, hh: 1.04, dh: 1.06, wb: 2.8, wr: .37, xb: -2.25, xr0: -2.1, xr1: .55, xw: 1.15, k: .84 },
  hatch: { L: 4.25, W: 1.79, H: 1.48, yb: .95, hh: .92, dh: .98, wb: 2.65, wr: .32, xb: -2.0, xr0: -1.72, xr1: .35, xw: 1.0, k: .8 },
  van:   { L: 5.3, W: 2.0, H: 2.05, yb: 1.12, hh: 1.1, dh: 1.15, wb: 3.3, wr: .36, xb: -2.62, xr0: -2.6, xr1: 1.45, xw: 1.95, k: .92 },
  waymo: { L: 4.68, W: 1.9, H: 1.56, yb: .98, hh: .95, dh: 1.02, wb: 2.99, wr: .36, xb: -2.15, xr0: -1.85, xr1: .45, xw: 1.12, k: .8, waymo: 1 },
};
function carGeos(t) {
  const { L, W, H, yb, hh, dh, wb, wr } = t, gc = .17, h2 = L / 2, ar = wr + .07;
  // lower body side profile (x = length, y = height), with wheel arches
  const s = new THREE.Shape();
  s.moveTo(-h2 + .12, gc + .08);
  const arch = (cx, dirSign) => { // arc over the wheel, traversed from rear to front
    s.lineTo(cx - ar, gc + .08); s.absarc(cx, gc + .08, ar, Math.PI, 0, true);
  };
  arch(-wb / 2); arch(wb / 2);
  s.lineTo(h2 - .2, gc + .08); s.quadraticCurveTo(h2 + .02, gc + .12, h2, .45);
  s.quadraticCurveTo(h2 + .02, hh - .2, h2 - .22, hh - .06);
  s.quadraticCurveTo(t.xw + .7, hh + .02, t.xw + .05, yb + .01);
  s.lineTo(t.xb - .02, yb + .01);
  if (t.xb > -h2 + .6) { s.quadraticCurveTo(t.xb - .25, dh, -h2 + .3, dh); s.quadraticCurveTo(-h2 + .02, dh - .02, -h2, dh - .18); }
  else { s.quadraticCurveTo(-h2 + .05, yb, -h2 + .01, yb - .15); }
  s.lineTo(-h2, .5); s.quadraticCurveTo(-h2 - .01, gc + .12, -h2 + .12, gc + .08);
  // greenhouse (glass) profile
  const g = new THREE.Shape();
  g.moveTo(t.xb, yb); g.quadraticCurveTo(t.xb + (t.xr0 - t.xb) * .25, H - .02, t.xr0 + .12, H - .03);
  g.lineTo(t.xr1 - .1, H - .03); g.quadraticCurveTo(t.xr1 + .15, H - .04, t.xw, yb); g.lineTo(t.xb, yb);
  const ext = (shape, depth, bev) => { const e = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 10 }); e.translate(0, 0, -depth / 2); e.rotateY(-Math.PI / 2); return e; };
  const body = ext(s, W - .2, .1), glass = ext(g, W * t.k - .06, .03);
  // tumblehome & rounded corners in plan
  const shapeIt = (geo, sideK) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const e = Math.max(0, Math.abs(z) - (h2 - .55)) / .55; x *= 1 - .1 * e * e; if (y > yb - .05) x *= 1 - sideK * Math.min(1, (y - yb + .05) / (H - yb)); p.setXYZ(i, x, y, z); } geo.computeVertexNormals(); };
  shapeIt(body, .08); shapeIt(glass, .1);
  const roof = new RoundedBoxGeometry(W * t.k - .14, .06, t.xr1 - t.xr0 + .05, 2, .03); roof.translate(0, H - .02, (t.xr0 + t.xr1) / 2);
  const bodyG = mergeGeometries([cleanGeo(body), cleanGeo(roof)]);
  // wheels: tyre + rim
  const wheelPos = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [sx * (W / 2 - .2), wr, sz * wb / 2]);
  const tyre = mergeGeometries(wheelPos.map(([x, y, z]) => { const c = cleanGeo(new THREE.CylinderGeometry(wr, wr, .23, 22)); c.rotateZ(Math.PI / 2); c.translate(x, y, z); return c; }));
  const rim = mergeGeometries(wheelPos.map(([x, y, z]) => { const c = cleanGeo(new THREE.CylinderGeometry(wr * .64, wr * .64, .02, 18)); c.rotateZ(Math.PI / 2); c.translate(x + Math.sign(x) * .113, y, z); return c; }));
  // lights, plates, mirrors, dark trim
  const lamp = (x, y, z, w, h, d) => { const b = cleanGeo(new THREE.BoxGeometry(w, h, d)); b.translate(x, y, z); return b; };
  const head = mergeGeometries([-1, 1].map(sx => lamp(sx * (W / 2 - .3), hh - .16, h2 - .17, .42, .09, .22)));
  const tail = mergeGeometries([-1, 1].map(sx => lamp(sx * (W / 2 - .28), (t.xb > -h2 + .6 ? dh : yb) - .17, -h2 + .06, .46, .11, .14)));
  const trimParts = [lamp(0, .38, h2 + .01, .52, .12, .02), lamp(0, .52, -h2 - .005, .52, .12, .02), // plates
    ...[-1, 1].map(sx => lamp(sx * (W / 2 + .05), yb + .1, t.xw - .15, .14, .12, .22)), // mirrors
    lamp(0, gc + .12, 0, W - .3, .12, L - .5)]; // underbody shadow block
  const trim = mergeGeometries(trimParts.map(cleanGeo));
  const extra = [];
  if (t.waymo) { // roof sensor dome + side & rear sensor pods
    const base = cleanGeo(new THREE.CylinderGeometry(.33, .4, .14, 24)); base.translate(0, H + .06, -.25); extra.push(base);
    const dome = cleanGeo(new THREE.CylinderGeometry(.27, .29, .3, 24)); dome.translate(0, H + .28, -.25); extra.push(dome);
    const cap = cleanGeo(new THREE.SphereGeometry(.27, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)); cap.scale(1, .35, 1); cap.translate(0, H + .43, -.25); extra.push(cap);
    for (const sx of [-1, 1]) { const pod = cleanGeo(new RoundedBoxGeometry(.12, .16, .2, 2, .04)); pod.translate(sx * (W / 2 + .02), hh + .05, h2 - .75); extra.push(pod); }
    const rear = cleanGeo(new RoundedBoxGeometry(.25, .1, .1, 2, .03)); rear.translate(0, dh + .05, -h2 + .12); extra.push(rear);
  }
  return { body: bodyG, glass: cleanGeo(glass), tyre, rim, head, tail, trim, extra: extra.length ? mergeGeometries(extra) : null };
}
let CARMAT = null;
function carMats() {
  if (CARMAT) return CARMAT;
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: .55, roughness: .34, clearcoat: 1, clearcoatRoughness: .07, envMapIntensity: 1.1 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d1116, metalness: .3, roughness: .05, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.5 });
  return CARMAT = {
    paint, glass,
    tyre: std({ color: 0x1b1b1c, roughness: .9 }), rim: std({ color: 0xa9adb1, roughness: .28, metalness: 1 }),
    head: std({ color: 0xdfe6ea, roughness: .08, metalness: .4, emissive: 0xfff2dc, ei: 0 }), tail: std({ color: 0x6a0b0b, roughness: .2, emissive: 0xff1810, ei: .15 }),
    trim: std({ color: 0x141516, roughness: .6 }), sensor: std({ color: 0xe9eaea, roughness: .35, metalness: .1 }),
  };
}
// contact shadow under each car
function contactTex() {
  return decalTex((g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.78)'); gr.addColorStop(.55, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.save(); g.scale(1, h / w); g.beginPath(); g.arc(w / 2, w / 2, w / 2, 0, 7); g.fill(); g.restore(); }, 128, 256);
}
// a fleet = instanced meshes per car type; handles carry (type, index)
function makeFleet(S, counts) {
  const sc = S.scene, F = { types: {}, list: [] }; const Mt = carMats(); const shadowGeo = new THREE.PlaneGeometry(1, 1); shadowGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({ map: contactTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const [k, n] of Object.entries(counts)) {
    if (!n) continue; const t = CAR_T[k], g = carGeos(t), parts = [];
    const mk = (geo, mat, cast = true) => { if (!geo) return null; const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; sc.add(m); parts.push(m); return m; };
    const T = { t, n, used: 0, body: mk(g.body, Mt.paint), glass: mk(g.glass, Mt.glass, false), tyre: mk(g.tyre, Mt.tyre), rim: mk(g.rim, Mt.rim, false), head: mk(g.head, Mt.head, false), tail: mk(g.tail, Mt.tail, false), trim: mk(g.trim, Mt.trim, false), extra: mk(g.extra, Mt.sensor), parts };
    const shG = shadowGeo.clone(); shG.scale(t.W + .5, 1, t.L + .7); T.shadow = mk(shG, shMat, false); T.shadow.receiveShadow = false;
    F.types[k] = T;
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new V3(1, 1, 1), pv = new V3();
  F.add = (k, color) => { const T = F.types[k]; if (!T || T.used >= T.n) return null; const i = T.used++; for (const p of T.parts) p.count = T.used; T.body.setColorAt(i, new THREE.Color(color)); if (T.body.instanceColor) T.body.instanceColor.needsUpdate = true; const h = { k, i, T }; F.list.push(h); return h; };
  F.pose = (h, x, y, z, yaw) => { e.set(0, yaw, 0); q.setFromEuler(e); pv.set(x, y, z); m4.compose(pv, q, one); for (const p of h.T.parts) p.setMatrixAt(h.i, m4); h.T.dirty = true; };
  F.flush = () => { for (const T of Object.values(F.types)) if (T.dirty) { for (const p of T.parts) p.instanceMatrix.needsUpdate = true; T.dirty = false; } };
  F.night = k => { Mt.head.emissiveIntensity = k * 2.5; Mt.tail.emissiveIntensity = .15 + k * 1.6; };
  return F;
}
// SF-ish colour mix (lots of white, black, grey, silver)
const CAR_COLORS = [0xf3f3f1, 0xf3f3f1, 0xeeeeec, 0x111214, 0x151618, 0x1c1d20, 0x8b9096, 0x9a9fa4, 0xb9bdc0, 0x5a5f66, 0x3d4249, 0x23324f, 0x6d1a1a, 0x8f8a80, 0x2e4536, 0x45505c];
function pickCar(R) { const r = R(); return r < .42 ? 'sedan' : r < .78 ? 'suv' : r < .93 ? 'hatch' : 'van'; }

function buildCars(S) {
  const R = rng(1234), NM = 70, slots = (S.parkSlots || []).filter(p => Math.hypot(p.x, p.z) < 420 && R() < .8);
  const want = { sedan: 0, suv: 0, hatch: 0, van: 0, waymo: 0 };
  const parked = slots.map(p => { const k = pickCar(R); want[k]++; return { ...p, k }; });
  const movers = []; for (let i = 0; i < NM; i++) { const k = i < NM * .22 ? 'waymo' : pickCar(R); want[k]++; movers.push(k); }
  const F = makeFleet(S, want); S.fleet = F;
  for (const p of parked) { const h = F.add(p.k, CAR_COLORS[Math.floor(R() * CAR_COLORS.length)]); if (h) { F.pose(h, p.x, p.y || 0, p.z, p.yaw); S.col.box(p.x, p.z, 1.9, 1.9, 0, -1, 1.5); } }
  // moving traffic along street centrelines, in real lanes
  const roads = CITY.R.filter(r => ['primary', 'secondary', 'tertiary'].includes(r.k) && !r.br && r.pts.length > 1 && r.sec);
  const key = p => Math.round(p[0]) + ',' + Math.round(p[1]);
  const ends = new Map(); const addEnd = (k, v) => { let a = ends.get(k); if (!a) ends.set(k, a = []); a.push(v); };
  for (const r of roads) { r.len = 0; r.cum = [0]; for (let i = 1; i < r.pts.length; i++) { r.len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); r.cum.push(r.len); } addEnd(key(r.pts[0]), { r, at: 0 }); addEnd(key(r.pts[r.pts.length - 1]), { r, at: 1 }); }
  const at = (r, s) => { s = clamp(s, 0, r.len); let i = 1; while (i < r.cum.length - 1 && r.cum[i] < s) i++; const a = r.pts[i - 1], b = r.pts[i], L = r.cum[i] - r.cum[i - 1] || 1, t = (s - r.cum[i - 1]) / L; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L }; };
  const laneFor = (r, dir) => { const ls = r.sec.lanes.filter(l => l.dir === dir && !l.bus); const l = ls.length ? ls[Math.floor(R() * ls.length)] : r.sec.lanes[0]; return (l.o0 + l.o1) / 2; };
  const near = roads.filter(r => r.pts.some(p => Math.hypot(p[0], p[1]) < 450));
  const cars = [];
  const spawn = c => { const r = near[Math.floor(R() * near.length)]; c.r = r; c.dir = r.ow ? r.ow : (R() < .5 ? 1 : -1); c.s = R() * r.len; c.o = laneFor(r, c.dir); c.v = 8 + R() * 4; };
  movers.forEach(k => { const h = F.add(k, k === 'waymo' ? 0xf5f5f3 : CAR_COLORS[Math.floor(R() * CAR_COLORS.length)]); if (!h) return; const c = { h }; spawn(c); cars.push(c); });
  S.cars = cars;
  S.upd.push(dt => {
    const P = PLAYER.pos;
    for (const c of cars) {
      const p0 = at(c.r, c.s), hx = p0.tx * c.dir, hz = p0.tz * c.dir;
      const cx = p0.x - p0.tz * c.o, cz = p0.z + p0.tx * c.o;
      const dxp = P.x - cx, dzp = P.z - cz, ahead = dxp * hx + dzp * hz, side = Math.abs(dxp * -hz + dzp * hx);
      let vt = c.v; if (PLAYER.floor < 1 && ahead > 0 && ahead < 14 && side < 1.7) vt = 0;
      for (const o of cars) { if (o === c || o.r !== c.r || o.dir !== c.dir || Math.abs(o.o - c.o) > 1) continue; const g = (o.s - c.s) * c.dir; if (g > 0 && g < 9) vt = Math.min(vt, Math.max(0, (g - 6) * 2)); }
      c.cv = lerp(c.cv ?? c.v, vt, 1 - Math.pow(.05, dt)); c.s += c.cv * dt * c.dir;
      if (c.s < 0 || c.s > c.r.len) {
        const endP = c.s > c.r.len ? c.r.pts[c.r.pts.length - 1] : c.r.pts[0];
        const opts = (ends.get(key(endP)) || []).filter(o => o.r !== c.r && (!o.r.ow || (o.r.ow === 1 && o.at === 0) || (o.r.ow === -1 && o.at === 1)));
        if (opts.length) { const o = opts[Math.floor(R() * opts.length)]; c.r = o.r; c.dir = o.at === 0 ? 1 : -1; c.s = o.at === 0 ? 0 : o.r.len; c.o = laneFor(o.r, c.dir); } else spawn(c);
      }
      const p = at(c.r, c.s); const x = p.x - p.tz * c.o, z = p.z + p.tx * c.o, yaw = Math.atan2(p.tx * c.dir, p.tz * c.dir);
      c.yaw = c.yaw == null ? yaw : c.yaw + Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * Math.min(1, dt * 6);
      c.x = x; c.z = z; F.pose(c.h, x, 0, z, c.yaw);
      const dp = Math.hypot(P.x - x, P.z - z); if (dp < 9 && !c.heard && PLAYER.floor < 1) { c.heard = true; AUDIO.car(clamp(((x - P.x) * Math.cos(PLAYER.yaw) - (z - P.z) * Math.sin(PLAYER.yaw)) / 9, -1, 1)); } if (dp > 20) c.heard = false;
    }
    F.flush();
  });
}

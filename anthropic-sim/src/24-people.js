// ===================== people: procedural pedestrians with skin, hair, layered winter clothing, shoes =====================
// One merged, vertex-coloured mesh per body segment; segments are posed per frame (legs and arms swing).
const PEOPLE = { kits: null, mat: null };
const SKIN = [0xf1d2bd, 0xe6bc98, 0xd9a47e, 0xc68863, 0xa86a47, 0x8a5536, 0x6b3f28, 0x4f2e1d];
const HAIR = [0x16120f, 0x16120f, 0x2b1d14, 0x3d2a1c, 0x5a4029, 0x8a6a45, 0xb8975f, 0x8f8a84, 0xc9c5be];
// February in SoMa: jackets, puffers, fleece vests, hoodies, wool coats — mostly dark and muted
const TOPS = [0x1f2430, 0x23272b, 0x2f3b4c, 0x3a4237, 0x5b5f63, 0x6d6152, 0x8a7a64, 0x26303f, 0x4a2f33, 0x7b8a93, 0x2a2a2c, 0xb9b2a6, 0x5d6b4f, 0x384a5e];
const BOTTOMS = [0x1d2129, 0x23262c, 0x2e3542, 0x3b3f45, 0x52555a, 0x6a5f50, 0x2c3a52, 0x8a8172];
const SHOES = [0x15161a, 0x2a2622, 0xe8e6e1, 0x4a3a2c, 0x1c1c1e, 0xd9d7d2];
function colGeo(g, hex) {
  g = cleanGeo(g); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const xform = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz))); return g; };
// lathe through (radius, y) pairs, squashed front-to-back
function body(prof, sz, seg = 18) { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(1, 1, sz); return g; }
function limb(r0, r1, len, seg = 10) { const g = new THREE.CylinderGeometry(r0, r1, len, seg, 1); g.translate(0, -len / 2, 0); return g; }
// o.indoor: office clothes (sweaters, fleece vests, hoodies; no coats, bags or hats); o.guard: black suit
const TOPS_IN = [0x2b3340, 0x4a5560, 0x7d8a8f, 0xb5ada0, 0xd8d2c6, 0x6b5a4a, 0x2f4a3f, 0x8c6f5a, 0x1f2124, 0x5a6b7d, 0xa3b0b8, 0x7a4f45];
function personKit(seed, o = {}) {
  const R = rng(seed), pick = a => a[Math.floor(R() * a.length)];
  const fem = R() < .45, skin = pick(SKIN), hair = pick(HAIR); let top = pick(o.indoor ? TOPS_IN : TOPS), bot = pick(BOTTOMS), shoe = pick(SHOES);
  const style = R(); // 0..: jacket, puffer, coat, vest+shirt, hoodie
  let kind = style < .3 ? 'jacket' : style < .5 ? 'puffer' : style < .65 ? 'coat' : style < .82 ? 'vest' : 'hoodie';
  if (o.indoor && (kind === 'puffer' || kind === 'coat')) kind = style < .58 ? 'jacket' : 'hoodie';
  if (o.guard) { kind = 'jacket'; top = 0x16171a; bot = 0x141518; shoe = 0x0e0e10; }
  const noAcc = o.indoor || o.guard;
  const sh = fem ? .165 : .19, hip = fem ? .165 : .155, puff = kind === 'puffer' ? 1.12 : 1;
  const P = [];
  // torso (outer layer), shoulders to hips; coats run to the knee
  const hem = kind === 'coat' ? .52 : kind === 'puffer' || kind === 'jacket' ? .86 : .9;
  const prof = [[.001, hem - .001], [hip * (kind === 'coat' ? 1.18 : 1.02) * puff, hem], [hip * puff, .98], [(fem ? .13 : .145) * puff, 1.12], [(fem ? .15 : .16) * puff, 1.27], [sh * puff, 1.4], [sh * .82 * puff, 1.455], [.07, 1.49], [.001, 1.49]];
  if (kind === 'coat') prof.splice(2, 0, [hip * 1.08, .72]);
  P.push(colGeo(body(prof, .62), top));
  if (kind === 'vest') P.push(colGeo(xform(body([[.001, 1.0], [.14, 1.01], [.15, 1.25], [.17, 1.4], [.12, 1.45], [.001, 1.45]], .6), 0, 0, -.004, 0, 0, 0, .98, 1, .99), pick([0x8a8f96, 0xe2ddd3, 0x6c7a8c, 0xbfb6a6])));
  if (kind === 'hoodie') P.push(colGeo(xform(new THREE.TorusGeometry(.085, .035, 6, 14), 0, 1.47, -.06, -1.25, 0, 0, 1.15, 1, 1), top)); // hood folded at the neck
  // neck, head (jaw slightly narrower), ears, nose
  P.push(colGeo(xform(new THREE.CylinderGeometry(.048, .055, .1, 10), 0, 1.53, 0), skin));
  const head = new THREE.SphereGeometry(.1, 20, 16); const hp = head.attributes.position;
  for (let i = 0; i < hp.count; i++) { const y = hp.getY(i), k = y < 0 ? 1 + y * 1.4 : 1; hp.setX(i, hp.getX(i) * .9 * k); hp.setZ(i, hp.getZ(i) * (y < 0 ? .98 : 1.04)); hp.setY(i, y * 1.15); }
  P.push(colGeo(xform(head, 0, 1.665, .005), skin));
  P.push(colGeo(xform(new THREE.SphereGeometry(.018, 6, 6), 0, 1.655, .098, 0, 0, 0, .8, 1.3, 1), skin));
  for (const s of [-1, 1]) P.push(colGeo(xform(new THREE.SphereGeometry(.022, 6, 6), s * .09, 1.665, 0, 0, 0, 0, .5, 1.2, 1), skin));
  // hair: cap over the crown and back of the head; longer hair falls to the shoulders for some
  const bald = !fem && R() < .12;
  if (!bald) {
    const cap = new THREE.SphereGeometry(.106, 18, 12, 0, Math.PI * 2, 0, Math.PI * (fem ? .62 : .5)); cap.rotateX(-.35);
    P.push(colGeo(xform(cap, 0, 1.69, -.008, 0, 0, 0, .95, 1.12, 1.07), hair));
    if (fem && R() < .7) P.push(colGeo(xform(body([[.001, 1.43], [.085, 1.45], [.1, 1.58], [.1, 1.7], [.001, 1.76]], .75, 14), 0, 0, -.035), hair));
  }
  if (R() < .18 && !noAcc) P.push(colGeo(xform(new THREE.SphereGeometry(.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * .45), 0, 1.7, -.01, -.2, 0, 0, .98, 1.05, 1.06), pick([0x1c1c1e, 0x6a6e73, 0x7a2f2a, 0x2f3d55]))); // beanie
  if (o.guard) { P.push(colGeo(xform(new THREE.BoxGeometry(.09, .2, .02), 0, 1.36, .118, -.08), 0xeeeeea)); P.push(colGeo(xform(new THREE.BoxGeometry(.035, .18, .022), 0, 1.33, .124, -.08), 0x1a1d24)); } // shirt and tie
  if (R() < .3 && !noAcc) P.push(colGeo(xform(new RoundedBoxGeometry(.26, .36, .13, 2, .04), 0, 1.22, -.16), pick([0x1b1c1f, 0x2a2d33, 0x3d4a3a, 0x50473c]))); // backpack
  const upper = mergeGeometries(P);
  // arm: shoulder pivot; sleeve, hand; forearm bent slightly
  const arm = mergeGeometries([colGeo(limb(.05 * puff, .045 * puff, .3), top), colGeo(xform(limb(.044 * puff, .037, .26), 0, -.29, .02, -.12), top), colGeo(xform(new THREE.SphereGeometry(.04, 8, 8), 0, -.58, .05, 0, 0, 0, .7, 1.25, .9), skin)]);
  // leg: hip pivot; trousers (or coat-covered thigh), shoe
  const leg = mergeGeometries([colGeo(limb(.075, .055, .46), bot), colGeo(xform(limb(.056, .045, .42), 0, -.46, 0), bot), colGeo(xform(new RoundedBoxGeometry(.1, .075, .27, 2, .03), 0, -.9, .055), shoe)]);
  return { upper, arm, leg, sh: sh * puff, h: fem ? .94 + R() * .07 : 1 + R() * .07 };
}
function peopleKits(n = 14) {
  if (!PEOPLE.kits) { PEOPLE.kits = Array.from({ length: n }, (_, i) => personKit(9001 + i * 37)); PEOPLE.mat = std({ color: 0xffffff, roughness: .82, vertexColors: true }); }
  return PEOPLE.kits;
}
// static person into a Batch: stand or sit (on a seat at height y)
function addPerson(batch, x, y, z, ry, pose = 'stand', kit = 0) {
  const K = typeof kit === 'object' ? kit : peopleKits()[kit % peopleKits().length]; peopleKits(); const mat = PEOPLE.mat;
  const base = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new V3(K.h, K.h, K.h));
  const seat = pose === 'sit';
  const B = seat ? base.clone().multiply(new THREE.Matrix4().makeTranslation(0, -.47, -.05)) : base;
  batch.add(mat, K.upper, B);
  for (const s of [-1, 1]) {
    batch.add(mat, K.arm, B.clone().multiply(new THREE.Matrix4().compose(new V3(s * (K.sh + .04), 1.42, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(seat ? -.7 : .05, 0, s * .06)), new V3(1, 1, 1))));
    batch.add(mat, K.leg, B.clone().multiply(new THREE.Matrix4().compose(new V3(s * .09, .92, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(seat ? -1.5 : 0, 0, 0)), new V3(1, 1, 1))));
  }
}
// animated crowd: per kit one InstancedMesh for torso, left/right arm, left/right leg
function makeCrowd(sc, count) {
  const kits = peopleKits(), V = kits.length, per = kits.map(() => 0), slots = [];
  for (let i = 0; i < count; i++) { const k = i % V; slots.push([k, per[k]++]); }
  const meshes = kits.map((K, k) => { const mk = g => { const m = new THREE.InstancedMesh(g, PEOPLE.mat, Math.max(1, per[k])); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; sc.add(m); return m; }; return { up: mk(K.upper), aL: mk(K.arm), aR: mk(K.arm), lL: mk(K.leg), lR: mk(K.leg), K }; });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), loc = new THREE.Matrix4(), lq = new THREE.Quaternion(), le = new THREE.Euler(), one = new V3(1, 1, 1), lp = new V3();
  return {
    // phase: gait phase (rad); swing: stride amplitude
    pose(i, x, y, z, yaw, phase, swing = .42, scale = 1) {
      const [k, j] = slots[i], M = meshes[k], s = M.K.h * scale;
      e.set(0, yaw, 0); q.setFromEuler(e); m4.compose(lp.set(x, y + Math.abs(Math.cos(phase)) * .025 * swing / .42, z), q, new V3(s, s, s));
      M.up.setMatrixAt(j, m4);
      const sw = Math.sin(phase) * swing;
      for (const [mesh, side, a] of [[M.lL, -1, sw], [M.lR, 1, -sw]]) { le.set(a, 0, 0); lq.setFromEuler(le); loc.compose(lp.set(side * .09, .92, 0), lq, one); mesh.setMatrixAt(j, m4.clone().multiply(loc)); }
      for (const [mesh, side, a] of [[M.aL, -1, -sw * .7], [M.aR, 1, sw * .7]]) { le.set(a, 0, side * .06); lq.setFromEuler(le); loc.compose(lp.set(side * (M.K.sh + .04), 1.42, 0), lq, one); mesh.setMatrixAt(j, m4.clone().multiply(loc)); }
    },
    flush() { for (const M of meshes) for (const m of [M.up, M.aL, M.aR, M.lL, M.lR]) m.instanceMatrix.needsUpdate = true; },
  };
}

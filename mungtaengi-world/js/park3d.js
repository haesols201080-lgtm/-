'use strict';
// =====================================================================
//  뭉탱이월드 한복판: 뭉탱이 성터 (섬 얼굴의 입 자리) · 뿌웅 점프대 · 하늘의 뭉탱이
//  "여기는 뭉탱이월드" 짤: 청록 뾰족탑 성 위로 솟은 케인 얼굴 · 뒤에 자이로드롭
// =====================================================================
const Park3D = (() => {
  const PI = Math.PI, PI2 = PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let K, THREE, G, CX = 0, CZ = 82, Y0 = 1.8;
  const B = o => K.B(o), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const rides = {}, pads = [], look = { x: 0, y: 0, z: 0, on: false };
  const CREAM = '#d9cfba', TEAL = '#4d8a83', RED = '#a8474a', GOLD = '#b48d3c', WHITE = '#d9cfba', STEEL = '#8d857a', OAK = '#7a5434', OAK2 = '#8f6640', IRON = '#3b3a3d', STONE = '#a69d8c';

  // ---------- 짤 머리 ----------
  // 원점 = 머리 한가운데, 크기 s 배 (s=1 이면 높이 약 0.42m)
  const headParts = (key, lite) => { const st = Human.hairStyle(key), hm = Human.hairMat(Human.hairColor(key)); return [[Human.headGeo(key), Human.headMat(Human.faceTex(key))], [Human.hairGeo(st, lite), hm], [Human.capGeo(st, lite), hm]].concat(Human.isMung(key) ? [[Human.glassGeo(lite), Human.glassMat()]] : []); };
  function head(key, s, o = {}) {
    const g = new THREE.Group(), q = new THREE.Group(); q.position.set(0, -0.225, 0.02);
    headParts(key, o.lite).forEach(([geo, mat], i) => { const m = new THREE.Mesh(geo, mat); m.castShadow = i !== 1 && o.shadow !== false; m.receiveShadow = !o.big; q.add(m); if (o.big && i === 0) mat.emissiveIntensity = 0.3; });
    g.add(q); g.scale.setScalar(s); g.userData.noCol = true; return g;
  }
  // 같은 얼굴 여러 개 (인스턴스)
  const _o = { m: null };
  function heads(key, list, o = {}) {
    const g = new THREE.Group(), off = new THREE.Matrix4().makeTranslation(0, -0.225, 0.02); g.userData.noCol = true;
    const im = headParts(key, true).map(([geo, mat], i) => { const m = new THREE.InstancedMesh(geo, mat, list.length); m.castShadow = i !== 1 && o.shadow !== false; m.frustumCulled = false; g.add(m); return m; });
    const set = (i, x, y, z, rx, ry, rz, s) => { const M = K.mat4(x, y, z, rx, ry, rz, s, s, s).multiply(off); for (const m of im) m.setMatrixAt(i, M); };
    list.forEach((a, i) => set(i, ...a)); const flush = () => { for (const m of im) m.instanceMatrix.needsUpdate = true; }; flush();
    return { g, set, flush, n: list.length, im };
  }
  void _o;
  function label(text, width, o = {}) { return K.textPlane(text, width, Object.assign({ bg: 'rgba(176,40,60,.96)', fg: '#fff7df', size: 64, glow: 0.45, border: '#ffd86b' }, o)); }
  function ctex(w, h, draw) { const c = K.canvas(w, h); draw(c.getContext('2d'), w, h); return K.texOf(c); }
  // ---------- 꼬마전구 (번갈아 반짝) ----------
  let bulbM = null;
  function bulbs(parent, pts, r = 0.09) {
    if (!bulbs.on) return; // 꼬마전구는 쓰지 않음 (성터 분위기)
    if (!bulbM) {
      bulbM = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#ffe9a8' })); const C = [new THREE.Color('#fff0b8'), new THREE.Color('#8a6420')], C2 = new THREE.Color(); let ph = 0;
      K.anims.push(dt => { ph += dt; const k = Math.floor(ph * 2.6) % 2; bulbM.forEach((m, i) => m.color.lerp(C2.copy(C[(i + k) % 2]).multiplyScalar(0.8 + K.day.n * 1.6), Math.min(1, dt * 14))); });
    }
    for (const e of [0, 1]) {
      const L = pts.filter((_, i) => i % 2 === e); if (!L.length) continue;
      const im = new THREE.InstancedMesh(G.sph, bulbM[e], L.length); L.forEach((p, i) => im.setMatrixAt(i, K.mat4(p[0], p[1], p[2], 0, 0, 0, r, r, r))); im.frustumCulled = false; parent.add(im);
    }
  }
  // 종이등 하나 (밤에 켜짐)
  let lanM = null;
  function lantern(parent, x, y, z, s = 1) {
    if (!lanM) { const t = ctex(256, 128, (q, w, h) => { q.fillStyle = '#f1dfb8'; q.fillRect(0, 0, w, h); q.fillStyle = '#b8454b'; q.fillRect(0, 0, w, 22); q.fillRect(0, h - 22, w, 22); q.strokeStyle = 'rgba(90,60,30,.25)'; for (let k = 0; k < 7; k++) { q.beginPath(); q.moveTo(0, 26 + k * 13); q.lineTo(w, 26 + k * 13); q.stroke(); } q.font = `400 58px ${K.FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#3a2417'; q.fillText('뭉', 64, 66); q.fillText('탱', 192, 66); }); lanM = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffc878', emissiveIntensity: 0.12, roughness: 0.85 }); K.anims.push(() => { lanM.emissiveIntensity = 0.12 + K.day.n * 1.5; }); }
    const m = new THREE.Mesh(lantern.g || (lantern.g = new THREE.LatheGeometry([[0.001, -1], [0.55, -1], [0.86, -0.62], [1, 0], [0.86, 0.62], [0.55, 1], [0.001, 1]].map(p => new THREE.Vector2(p[0], p[1])), 16)), lanM); m.scale.set(0.2 * s, 0.24 * s, 0.2 * s); m.position.set(x, y, z); m.userData.noCol = true; parent.add(m); return m;
  }
  // 담쟁이 덩굴: [x, y, z, 반지름] 목록
  function ivy(parent, cl, seed, size = 0.34) { if (K.quality.mobile || !K.Leaves) return; const L = K.Leaves(); K.foliage(L, cl, { seed, center: [0, 1, 0], q: 3, lo: '#3f5c26', hi: '#7a9a42', size, n: 34, y0: 0, y1: 12 }); const m = new THREE.Mesh(L.geo(), K.LMAT); m.castShadow = m.receiveShadow = true; m.userData.noCol = true; parent.add(m); }
  // 나무 푯말: 통나무 둘에 판자 (글씨는 앞쪽만)
  function post(text, w, dx, dz, ry, o = {}) { const g = new THREE.Group(), b = B({ crease: 45 }), H = 2.45; for (const q of [-1, 1]) { b.mat('bark').add(G.cyl8, OAK, q * (w / 2 + 0.12), 1.35, 0, 0, q, q * 0.02, 0.1, 2.8, 0.1); for (let k = 0; k < 3; k++) b.mat('rock').add(K.blob(k, 1, 0.1), '#938b7c', q * (w / 2 + 0.12) + Math.cos(k * 2.1) * 0.17, 0.05, Math.sin(k * 2.1) * 0.17, 0, k, 0, 0.13, 0.1, 0.13); } for (let k = 0; k < 2; k++) b.mat('planks').add(G.box, k ? OAK2 : '#83593a', 0, H - 0.34 + k * 0.36, 0, 0, 0, (k - 0.5) * 0.01, w + 0.26, 0.34, 0.08); if (o.sub) b.add(G.box, '#8a6440', 0, H - 0.83, 0, 0, 0, -0.012, w * 0.9, 0.36, 0.07); g.add(b.mesh()); const t = K.textPlane(text, w, { fg: '#ffeec2', stroke: '#2c1a0c', size: 84, glow: 0.2 }); t.position.set(0, H - 0.16, 0.05); g.add(t); if (o.sub) { const u = K.textPlane(o.sub, w * 0.82, { fg: '#ffd9a0', stroke: '#2c1a0c', size: 60, glow: 0.18 }); u.position.set(0, H - 0.83, 0.045); g.add(u); } put(g, dx, dz, ry, 0.6, 120); return g; }
  function glow(parent, x, y, z, s) { const g = new THREE.Sprite(K.glowMat); g.scale.set(s, s, 1); g.position.set(x, y, z); parent.add(g); return g; }
  const at = (dx, dz) => [CX + dx, CZ + dz];
  function put(obj, dx, dz, ry = 0, r = 3, far = 260, y = null) { const [x, z] = at(dx, dz); K.place(obj, x, z, ry, y != null ? y : Y0); K.reserve(x, z, r); K.cull(obj, far); return obj; }
  function talk(id, name, dx, dz, rr, h, o = {}) { const [x, z] = at(dx, dz), t = Object.assign({ id, name, x, z, rr, h }, o); K.talkSpots.push(t); return t; }
  const flag = (b, x, y, z, c, h = 1.6) => { b.mat('metal').add(G.cyl6, '#d9b04a', x, y + h / 2, z, 0, 0, 0, 0.045, h, 0.045).add(G.sph, GOLD, x, y + h, z, 0, 0, 0, 0.1, 0.1, 0.1); b.mat('fabric').add(G.cone4, c, x + 0.5, y + h - 0.32, z, 0, 0, -PI / 2, 0.3, 0.95, 0.03); };

  // ---------- 성: 뭉탱이 캐슬 ----------
  function castle() {
    const g = new THREE.Group(), b = B({ zfix: false });
    const wall = (x0, x1, h, z0, d, c) => b.mat('stone').add(G.box, c, (x0 + x1) / 2, h / 2, z0, 0, 0, 0, Math.abs(x1 - x0), h, d);
    // 가운데 아치문이 뚫린 정면
    const sh = new THREE.Shape(); sh.moveTo(-5.4, 0); sh.lineTo(-5.4, 8.2); sh.lineTo(5.4, 8.2); sh.lineTo(5.4, 0); sh.lineTo(2.9, 0); sh.lineTo(2.9, 2.6); sh.absarc(0, 2.6, 2.9, 0, PI, false); sh.lineTo(-2.9, 0); sh.closePath();
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 5.4, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 2, curveSegments: 20 }); eg.translate(0, 0, -2.7);
    b.mat('stone').addM(eg, K.grad('#8f8776', '#c9c0ae', 0, 4), K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1), null, 35);
    for (const q of [-1, 1]) {
      wall(q * 5.2, q * 11, 6.4, 0.2, 4.4, K.grad('#8a8272', '#c4bba9', 0, 4));
      b.mat('stone').add(G.box, '#6f7d5a', q * 8.2, 6.52, 0.2, 0, 0, 0, 6.2, 0.26, 4.8);
      for (let k = 0; k < 5; k++) for (const zz of [-1, 1]) b.mat('stone').add(G.box, '#c4bba9', q * (5.9 + k * 1.15), 7.0, 0.2 + zz * 2.15, 0, 0, 0, 0.62, 0.8, 0.42);
      // 앞 부벽 · 창
      for (const x of [6.4, 9.6]) b.mat('stone').add(G.box, '#a89f8d', q * x, 2.4, -2.15, 0, 0, 0, 0.6, 4.8, 0.5).add(G.box, '#8f8776', q * x, 0.35, -2.2, 0, 0, 0, 0.8, 0.7, 0.7);
    }
    // 아치 테두리 돌 · 금색 띠
    for (let k = 0; k <= 12; k++) { const a = k / 12 * PI; for (const zz of [-1, 1]) b.mat('stone').add(G.box, k % 2 ? '#8d8371' : '#c9bfab', Math.cos(a) * 3.12, 2.6 + Math.sin(a) * 3.12, zz * 2.84, 0, 0, a, 0.52, 0.78, 0.2); }
    for (const zz of [-1, 1]) b.mat('none').add(G.box, GOLD, 0, 6.5, zz * 2.86, 0, 0, 0, 10.9, 0.18, 0.14).add(G.box, GOLD, 0, 8.3, zz * 2.8, 0, 0, 0, 11.1, 0.22, 0.24);
    for (let k = 0; k < 7; k++) for (const zz of [-1, 1]) if (Math.abs(k - 3) > 1 || zz > 0) b.mat('stone').add(G.box, '#c4bba9', -4.8 + k * 1.6, 8.75, zz * 2.5, 0, 0, 0, 0.8, 0.8, 0.45);
    // 탑: [x, z, 반지름, 높이, 지붕 높이]
    const T = [[-11, -1.4, 1.75, 9.6, 5.2], [11, -1.4, 1.75, 9.6, 5.2], [-11, 2.2, 1.4, 11.6, 5], [11, 2.2, 1.4, 11.6, 5], [-5.6, 1.6, 1.5, 14.6, 6.4], [5.6, 1.6, 1.5, 14.6, 6.4], [-3.2, 3.3, 1.1, 18.4, 6.2], [3.2, 3.3, 1.1, 18.4, 6.2], [0, 3.6, 1.35, 20.4, 8]];
    T.forEach(([x, z, r, h, rh], i) => {
      b.mat('stone').add(G.cyl20, K.grad('#8c8474', '#cdc4b2', 0, h * 0.7), x, h / 2, z, 0, 0, 0, r, h, r).mat('stone').add(G.cyl20, '#8f8776', x, 0.45, z, 0, 0, 0, r * 1.12, 0.9, r * 1.12).mat('stone').add(G.cyl20, '#b0a694', x, h - 0.2, z, 0, 0, 0, r * 1.18, 0.5, r * 1.18).add(G.cyl20, GOLD, x, h * 0.62, z, 0, 0, 0, r * 1.05, 0.16, r * 1.05);
      const cg = new THREE.LatheGeometry([[r * 1.42, 0], [r * 1.36, 0.12], [r * 0.86, rh * 0.32], [r * 0.4, rh * 0.68], [0.05, rh]].map(p => new THREE.Vector2(p[0], p[1])), 24);
      b.mat('slate').add(cg, i % 3 === 2 ? '#5b8796' : TEAL, x, h + 0.02, z).mat('none').add(G.cyl20, '#33544f', x, h + 0.06, z, 0, 0, 0, r * 1.44, 0.14, r * 1.44);
      flag(b, x, h + rh - 0.1, z, i % 2 ? RED : '#f2c230', 1.5);
      for (let q = 0; q < 2; q++) if (h > 12 || !q) { const a = -PI / 2 + (x < 0 ? -0.35 : x > 0 ? 0.35 : 0) + 0; const wy = h - 1.7 - q * 3.6; b.mat('none').add(G.box, '#a9895a', x + Math.cos(a) * r, wy, z + Math.sin(a) * r, 0, -a + PI / 2, 0, 0.66, 1.3, 0.14); }
    });
    // 머리 받침: 금색 목깃
    b.mat('none').add(G.torus, GOLD, 0, 8.55, -0.6, PI / 2, 0, 0, 2.5, 2.2, 1.7).add(G.cyl20, '#b9303f', 0, 8.5, -0.6, 0, 0, 0, 2.6, 0.4, 2.2);
    g.add(b.mesh());
    // 불 켜지는 창
    const win = (x, y, z, ry, w, h) => { const m = new THREE.Mesh(G.plane, K.winMat); m.scale.set(w, h, 1); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };
    T.forEach(([x, z, r, h]) => { for (let q = 0; q < 2; q++) if (h > 12 || !q) { const a = -PI / 2 + (x < 0 ? -0.35 : x > 0 ? 0.35 : 0); win(x + Math.cos(a) * (r + 0.1), h - 1.7 - q * 3.6, z + Math.sin(a) * (r + 0.1), PI / 2 - a, 0.46, 1.08); } });
    for (const q of [-1, 1]) for (const x of [8]) win(q * x, 4.5, -2.03, PI, 1.0, 1.6);
    // 정면 짤 현수막
    [['mungtaengi', -8], ['smile', 8]].forEach(([k, x]) => { const p = K.zzalPlane(k, 2.0, 2.3, { glow: 0.3 }); p.position.set(x, 2.15, -2.06); p.rotation.y = PI; g.add(p); });
    // 짤 그대로: "여기는 뭉탱이월드"
    for (const zz of [-1, 1]) { const t = label('여기는 뭉탱이월드', 7.6, { size: 84, bg: 'rgba(78,50,28,.98)', border: '#b48d3c', glow: 0.3 }); t.position.set(0, 7.35, zz * 2.96); if (zz < 0) t.rotation.y = PI; g.add(t); }
    const bp = []; for (let k = 0; k <= 26; k++) { const a = k / 26 * PI; bp.push([Math.cos(a) * 3.62, 2.6 + Math.sin(a) * 3.62, -2.9]); } for (let k = 0; k < 18; k++) bp.push([-5.3 + k * 10.6 / 17, 8.45, -2.95]); bulbs(g, bp, 0.1);
    // 거대한 케인 얼굴 (지나가는 사람을 쳐다봄)
    const hd = head('title', 19, { big: true }); hd.position.set(0, 12.5, -0.7); hd.rotation.y = PI; g.add(hd);
    { const cl = []; for (const [x, z, r, h] of [[-11, -1.4, 1.8, 7], [11, -1.4, 1.8, 5], [5.6, 1.6, 1.5, 11], [-5.5, -2.7, 0.2, 7.4], [-8.2, -2.1, 0.2, 5.6], [9.9, -2.1, 0.2, 5.2]]) for (let k = 0; k < 13; k++) { const t = k / 12, a = -PI / 2 + Math.sin(k * 1.9 + x) * 0.5; cl.push([x + Math.cos(a) * r + Math.sin(k * 2.7) * 0.35, 0.4 + t * h, z + Math.sin(a) * r - 0.05, 0.75 - t * 0.35]); } ivy(g, cl, 41); }
    for (const q of [-1, 1]) for (const [x, y] of [[3.75, 3.6], [6.4, 5.2]]) lantern(g, q * x, y, -3.05, 1.7);
    let ry = PI, rx = 0;
    K.anims.push(dt => {
      if (!look.on) return; const [x, z] = at(0, 19); const dx = look.x - x, dz = look.z - (z - 0.7), d = Math.hypot(dx, dz); if (d > 90) return;
      let a = Math.atan2(dx, dz) - PI; while (a < -PI) a += PI2; while (a > PI) a -= PI2; const k = Math.min(1, dt * 1.6); ry += (PI + clamp(a, -0.75, 0.75) - ry) * k; rx += (clamp(Math.atan2(12, Math.max(4, d)) * 0.6, 0, 0.5) - rx) * k; hd.rotation.set(rx, ry, 0, 'YXZ');
    });
    put(g, 0, 19, 0, 0.1, 420);
    for (const [x, z, r] of T.slice(0, 4)) K.circle(CX + x, CZ + 19 + z, r + 0.1);
    for (const q of [-1, 1]) K.box(CX + q * 7, CZ + 19, 8.2, 5.4);
    for (const q of [-1, 1]) K.reserve(CX + q * 8, CZ + 19, 6);
    talk('pcastle', '뭉탱이 캐슬', 0, 14.2, 0.9, 3.0);
  }

  // ---------- 정문 ----------
  function gate() {
    const g = new THREE.Group(), b = B({ zfix: false });
    const cl = [];
    for (const q of [-1, 1]) {
      b.mat('stone').add(G.box, '#968d7c', q * 6, 0.45, 0, 0, 0.03 * q, 0, 2.3, 1.1, 2.3); b.mat('rock'); for (let k = 0; k < 8; k++) b.add(K.blob(k % 6, 2, 0.06), ['#a39a88', '#8d8473', '#b0a795'][k % 3], q * 6 + Math.sin(k * 2.3) * 0.05, 1.3 + k * 0.62, Math.cos(k * 1.7) * 0.05, 0, k * 1.1, 0, 0.98 - k * 0.018, 0.42, 0.98 - k * 0.018);
      b.mat('stone').add(G.cyl20, '#b0a694', q * 6, 6.2, 0, 0, 0, 0, 1.1, 0.3, 1.1);
      for (let k = 0; k < 9; k++) cl.push([q * 6 + Math.sin(k * 1.3) * 0.75, 0.6 + k * 0.6, -0.85, 0.5 - k * 0.025]);
      const hd = head(q < 0 ? 'mungtaengi' : 'smile', 4.6); hd.position.set(q * 6, 7.25, 0); hd.rotation.y = PI; g.add(hd);
    }
    ivy(g, cl, 43, 0.3); for (const q of [-1, 1]) lantern(g, q * 4.3, 4.35, -0.5, 1.9);
    // 휘어진 간판
    const sh = new THREE.Shape(), a0 = 0.62, R = 9.6, cy = -2.2, n = 28; const pt = (a, r) => [Math.sin(a) * r, cy + Math.cos(a) * r];
    for (let k = 0; k <= n; k++) { const p = pt(lerp(-a0, a0, k / n), R); k ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]); } for (let k = n; k >= 0; k--) { const p = pt(lerp(-a0, a0, k / n), R - 1.7); sh.lineTo(p[0], p[1]); }
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }); eg.translate(0, 0, -0.2);
    b.mat('planks').addM(eg, '#7a5434', K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1), null, 40);
    g.add(b.mesh());
    const tx = ctex(1536, 384, (c, w, h) => {
      c.textAlign = 'center'; c.textBaseline = 'middle'; const s = '웰컴 투 더 뭉탱이월드!', rr = w / (2 * Math.sin(a0) * R) * (R - 0.85), oy = 60 + rr; c.font = `400 118px ${K.FONT}`; const W = c.measureText(s).width; let a = -W / 2 / rr;
      for (const ch of s) { const cw = c.measureText(ch).width; a += cw / 2 / rr; c.save(); c.translate(w / 2 + Math.sin(a) * rr, oy - Math.cos(a) * rr + 58); c.rotate(a); c.lineWidth = 16; c.lineJoin = 'round'; c.strokeStyle = '#26160a'; c.strokeText(ch, 0, 0); c.fillStyle = '#ffe9b0'; c.fillText(ch, 0, 0); c.restore(); a += cw / 2 / rr; }
    });
    const pw = 2 * Math.sin(a0) * R; for (const zz of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw / 4), new THREE.MeshStandardMaterial({ map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: 0.25, transparent: true, alphaTest: 0.05, roughness: 0.6 })); const u = pw / 1536; m.position.set(0, cy + R - 0.85 + (118 - 192) * u, zz * 0.3); if (zz < 0) m.rotation.y = PI; g.add(m); }
    const bp = []; for (let k = 0; k <= 34; k++) for (const [r, zz] of [[R + 0.02, -0.3], [R - 1.72, -0.3]]) { const p = pt(lerp(-a0, a0, k / 34), r); bp.push([p[0], p[1], zz]); } bulbs(g, bp, 0.085);
    put(g, 0, -23.6, 0, 0.1, 300);
    for (const q of [-1, 1]) K.obox(CX + q * 6, CZ - 23.6, 2.3, 2.3, 0);
    // 문지기 한탕이네 초막
    const t = new THREE.Group(), tb = B();
    tb.mat('planks').add(G.box, OAK2, 0, 0.55, 0, 0, 0, 0, 2.4, 1.1, 2.0).mat('wood').add(G.box, OAK, 0, 1.14, 0.9, 0, 0, 0, 2.7, 0.1, 0.62).mat('bark'); for (const [x, z] of [[-1.1, -0.9], [1.1, -0.9], [-1.1, 0.9], [1.1, 0.9]]) tb.add(G.cyl8, OAK, x, 1.45, z, 0, x, 0, 0.09, 2.7, 0.09);
    tb.mat('planks').add(G.box, '#6d4a2a', 0, 1.8, -0.92, 0, 0, 0, 2.2, 1.4, 0.08); for (let k = 0; k < 3; k++) tb.mat('thatch').add(new THREE.CylinderGeometry(0.18 + k * 0.62, 0.95 + k * 0.62, 0.62, 18, 1), ['#cfae68', '#c4a05a', '#b8934e'][k], 0, 4.1 - k * 0.42, 0);
    t.add(tb.mesh()); const hd = head('hantang', 2.6); hd.position.set(0, 1.72, 0.1); t.add(hd); const l1 = label('문지기', 1.4, { size: 60, bg: 'rgba(78,50,28,.98)' }); l1.position.set(0, 2.52, 1.02); t.add(l1); lantern(t, 1.5, 2.45, 1.0, 1); const l2 = label('300명 빼고 다 입장', 2.2, { bg: 'rgba(255,247,223,.98)', fg: '#8f2432', border: '', size: 46 }); l2.position.set(0, 0.62, 1.02); t.add(l2);
    put(t, 9.6, -19.4, PI, 1.8, 130); K.obox(CX + 9.6, CZ - 19.4, 2.5, 2.1, 0); talk('pticket', '문지기 한탕이', 9.6, -20.6, 0.6, 3.4);
  }

  // ---------- 뭉탱이 관람차 ----------
  const WK = ['mungtaengi', 'smile', 'kehwang', 'cry', 'halla', 'soul', 'kesuk', 'title', 'heumman', 'ketki', 'experiment', 'kearga'];
  function wheel() {
    const x0 = -29, z0 = 3, R = 10.6, N = 12, H = R + 4.6, g = new THREE.Group(), st = B({ zfix: false }), rot = new THREE.Group();
    // 다리
    for (const q of [-1, 1]) {
      for (const s of [-1, 1]) { const L = Math.hypot(H, 5.6); st.mat('wood').add(G.cyl12, OAK2, s * 2.8, H / 2, q * 2.1, 0, 0, s * Math.atan2(5.6, H), 0.36, L, 0.36); st.mat('stone').add(G.box, '#958c7b', s * 5.6, 0.2, q * 2.1, 0, 0, 0, 1.6, 0.5, 1.4); }
      st.mat('wood').add(G.box, OAK2, 0, H * 0.42, q * 2.1, 0, 0, 0, 6.6, 0.26, 0.2).add(G.cyl20, '#6b4a30', 0, H, q * 2.0, PI / 2, 0, 0, 0.95, 0.7, 0.95);
    }
    st.mat('wood').add(G.cyl12, '#8d949c', 0, H, 0, PI / 2, 0, 0, 0.42, 5, 0.42); g.add(st.mesh());
    // 바퀴
    const w = B({ ao: false, zfix: false });
    for (const q of [-1, 1]) {
      for (let k = 0; k < 36; k++) { const a = (k + 0.5) / 36 * PI2, cl = ['#7a5434', '#86603d', '#6d4a2c'][k % 3]; w.mat('planks').add(G.box, cl, Math.sin(a) * R, -Math.cos(a) * R, q * 1.24, 0, 0, a, PI2 * (R + 0.26) / 36, 0.56, 0.15).add(G.box, '#5f4127', Math.sin(a + PI / 36) * (R + 0.02), -Math.cos(a + PI / 36) * (R + 0.02), q * 1.52, 0, 0, a + PI / 36, 0.09, 0.95, 0.46); if (k % 3 === 0) w.mat('metal').add(G.sph, '#4b4a4c', Math.sin(a) * R, -Math.cos(a) * R, q * 1.33, 0, 0, 0, 0.08, 0.08, 0.05); }
      for (let k = 0; k < 24; k++) { const a = (k + 0.5) / 24 * PI2; w.mat('planks').add(G.box, k % 2 ? '#6d4a2c' : '#7a5434', Math.sin(a) * R * 0.62, -Math.cos(a) * R * 0.62, q * 1.24, 0, 0, a, PI2 * R * 0.64 / 24, 0.34, 0.12); }
      w.mat('wood').add(G.cyl20, OAK2, 0, 0, q * 1.2, PI / 2, 0, 0, 1.5, 0.24, 1.5);
      for (let k = 0; k < N; k++) { const a = k / N * PI2; w.add(G.cyl6, k % 2 ? OAK2 : OAK, Math.sin(a) * R / 2, -Math.cos(a) * R / 2, q * 1.2, 0, 0, a, 0.12, R, 0.1); const a2 = a + PI / N, m = R * 0.83; w.add(G.cyl6, '#6d5136', Math.sin(a + PI / N / 2) * m, -Math.cos(a + PI / N / 2) * m, q * 1.2, 0, 0, a + 0.75, 0.04, 4.6, 0.04); void a2; }
    }
    for (let k = 0; k < N; k++) { const a = k / N * PI2; w.add(G.cyl8, '#6b4a30', Math.sin(a) * R, -Math.cos(a) * R, 0, PI / 2, 0, 0, 0.09, 2.7, 0.09); }
    const wm = w.mesh(); wm.userData.noCol = true; rot.add(wm);
    for (const q of [-1, 1]) { const m = K.statueDisc ? new THREE.Mesh(new THREE.CircleGeometry(1.36, 40), new THREE.MeshStandardMaterial({ map: K.faceTex('mungtaengi', 256, true), roughness: 0.5, emissive: '#ffffff', emissiveMap: K.faceTex('mungtaengi', 256, true), emissiveIntensity: 0.25 })) : null; if (m) { m.position.z = q * 1.36; if (q < 0) m.rotation.y = PI; rot.add(m); } }
    const bp = []; for (let k = 0; k < 72; k++) { const a = k / 72 * PI2; for (const q of [-1, 1]) bp.push([Math.sin(a) * (R + 0.02), -Math.cos(a) * (R + 0.02), q * 1.4]); } for (let k = 0; k < N; k++) for (let j = 2; j < 9; j++) { const a = k / N * PI2; bp.push([Math.sin(a) * j * 1.15, -Math.cos(a) * j * 1.15, 1.3], [Math.sin(a) * j * 1.15, -Math.cos(a) * j * 1.15, -1.3]); } bulbs(rot, bp, 0.085);
    rot.position.set(0, H, 0); rot.userData.noCol = true; g.add(rot);
    // 곤돌라 = 짤 머리 + 바구니
    const cols = ['#8a5f3a', '#7d5535', '#946a42', '#6f4b2e', '#86603d', '#9a7048'], gs = [];
    for (let k = 0; k < N; k++) {
      const c = new THREE.Group(), cb = B({ ao: false, zfix: false }), col = cols[k % 6];
      cb.mat('planks').add(new THREE.CylinderGeometry(1.0, 0.78, 0.95, 24, 1, true), col, 0, -3.35, 0).add(new THREE.CylinderGeometry(0.94, 0.74, 0.92, 24, 1, true), OAK2, 0, -3.35, 0).add(G.cyl20, '#6b4b3a', 0, -3.8, 0, 0, 0, 0, 0.8, 0.1, 0.8).add(G.torus, '#6b4a30', 0, -2.88, 0, PI / 2, 0, 0, 0.97, 0.97, 0.6);
      for (let j = 0; j < 4; j++) { const a = j / 4 * PI2 + PI / 4; cb.mat('wood').add(G.cyl6, '#6d5136', Math.cos(a) * 0.9, -2.1, Math.sin(a) * 0.9, 0, 0, 0, 0.035, 1.7, 0.035); }
      cb.add(G.cyl8, '#6d5136', 0, -0.1, 0, 0, 0, 0, 0.06, 0.4, 0.06); const cm = cb.mesh(); cm.material.side; c.add(cm);
      const h = head(WK[k % WK.length], 4.7, { lite: true }); h.position.y = -1.05; h.rotation.y = k % 2 ? 0 : PI; c.add(h); c.userData.noCol = true; g.add(c); gs.push(c);
    }
    const w0 = put(g, x0, z0, 0, 7, 420); void w0;
    for (const s of [-1, 1]) for (const q of [-1, 1]) K.circle(CX + x0 + s * 5.4, CZ + z0 + q * 2.1, 0.8);
    // 물레가 도는 연못: 돌 둑 + 물
    { const pg = new THREE.Group(), pb = B({ crease: 45 }), n = 46; pb.mat('rock'); for (let k = 0; k < n; k++) { const a = k / n * PI2; pb.add(K.blob(k % 6, 1, 0.12), ['#a39a88', '#8d8473', '#b0a795'][k % 3], Math.cos(a) * 9.1, 0.12, 1.2 + Math.sin(a) * 3.3, 0, k, 0, 0.72, 0.34, 0.55); } pg.add(pb.mesh()); const wm = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#3d7f88', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.86, envMapIntensity: 1.3 })); wm.rotation.x = -PI / 2; wm.scale.set(8.9, 3.2, 1); wm.position.set(0, 0.16, 1.2); wm.receiveShadow = true; wm.userData.noCol = true; pg.add(wm);
      const dm = new THREE.MeshBasicMaterial({ color: '#dff3fb', transparent: true, opacity: 0.55, depthWrite: false }), dr = new THREE.InstancedMesh(G.oct, dm, 40), M = new THREE.Matrix4(); dr.frustumCulled = false; dr.userData.noCol = true; pg.add(dr); let tm = 0; K.anims.push(dt => { if (!pg.visible) return; tm += dt; for (let k = 0; k < 40; k++) { const q = (tm * (0.55 + (k % 5) * 0.07) + k * 0.37) % 1, x = ((k * 7) % 40) / 40 * 13 - 6.5; M.makeScale(0.035, 0.09, 0.035).setPosition(x, 0.3 + (1 - q * q) * (2.2 + (k % 4)), ((k * 11) % 7) / 7 * 1.6 - 0.8); dr.setMatrixAt(k, M); } dr.instanceMatrix.needsUpdate = true; }); put(pg, x0, z0, 0, 0.1, 220); for (let k = 0; k < 14; k++) { const a = k * 2.4; K.plant('reed', CX + x0 + Math.cos(a) * 8.4, CZ + z0 + 1.2 + Math.abs(Math.sin(a)) * 2.9, k, 0.7 + (k % 3) * 0.2, 0.95, Y0); } }
    // 타는 곳
    const pf = B(); pf.mat('planks').add(G.box, '#b08a5e', 0, 0.12, 0, 0, 0, 0, 3.6, 0.24, 2.4).mat('planks').add(G.box, OAK, 0, 0.13, -1.2, 0, 0, 0, 3.7, 0.28, 0.12); const pg = new THREE.Group(); pg.add(pf.mesh()); put(pg, x0, z0 - 3.6, 0, 1.5, 120);
    post('뭉탱이 물레방아', 3.4, x0 + 5.4, z0 - 5.4, PI);
    const r = rides.wheel = { id: 'wheel', name: '뭉탱이 물레방아', a: 0, v: 0.075, seat: -1, goal: 0 };
    const place = () => { rot.rotation.z = r.a; for (let k = 0; k < N; k++) { const t = r.a + k / N * PI2; gs[k].position.set(Math.sin(t) * R, H - Math.cos(t) * R, 0); gs[k].rotation.z = Math.sin(r.a * 6 + k) * 0.03; } };
    place();
    K.anims.push(dt => { const fast = r.seat >= 0; const v = fast ? 0.24 * sm(0, 0.12, r.goal - r.a) + 0.02 : 0.075; r.v = lerp(r.v, v, Math.min(1, dt * 1.5)); r.a += r.v * dt; if (g.visible) place(); });
    r.start = () => { let best = 0, bd = 9; for (let k = 0; k < N; k++) { let t = (r.a + k / N * PI2) % PI2; const d = Math.min(t, PI2 - t); if (d < bd) { bd = d; best = k; } } let t = (r.a + best / N * PI2) % PI2; if (t > PI) t -= PI2; r.a -= t; r.seat = best; r.goal = r.a + PI2; place(); };
    r.stop = () => { r.seat = -1; };
    r.done = () => r.a >= r.goal - 0.01;
    r.k = () => clamp(1 - (r.goal - r.a) / PI2, 0, 1);
    r.pos = o => { const c = gs[r.seat].position; o.x = CX + x0 + c.x; o.y = Y0 + c.y - 3.74; o.z = CZ + z0; o.ang = PI; return o; };
    r.cam = (P, L, t) => { const c = gs[r.seat].position, s = Math.sin(t * 0.13) * 0.9; P.set(CX + x0 + c.x + Math.sin(PI + s) * 6.8, Y0 + c.y - 1.5, CZ + z0 + Math.cos(PI + s) * 6.8); L.set(CX + x0 + c.x, Y0 + c.y - 2.3, CZ + z0); };
    r.exit = at(x0, z0 - 6);
    talk('pwheel', '뭉탱이 물레방아', x0, z0 - 4.6, 1.2, 2.6);
  }

  // ---------- 나락 드롭 ----------
  function drop() {
    const x0 = 29.5, z0 = 3, H = 27, g = new THREE.Group(), b = B({ zfix: false });
    b.mat('stone').add(G.cyl20, '#8f8776', 0, 0.2, 0, 0, 0, 0, 3.2, 0.5, 3.2).add(G.cyl20, '#a69d8c', 0, 0.5, 0, 0, 0, 0, 2.7, 0.16, 2.7);
    const R0 = K.rng(66), tc = ['#a39a88', '#8d8473', '#b0a795', '#978e7c']; for (let k = 0; k * 0.62 < H; k++) { const y = 0.6 + k * 0.62, rr = 1.12 + (R0() - 0.5) * 0.1; for (let q = 0; q < 7; q++) { const a = (q + (k % 2) * 0.5) / 7 * PI2; b.mat('rock').add(K.blob((k + q) % 6, 1, 0.05), tc[(k * 3 + q) % 4], Math.sin(a) * rr * 0.72, y, Math.cos(a) * rr * 0.72, 0, a, 0, 0.56, 0.36, 0.42); } }
    b.mat('wood'); for (let q = 0; q < 4; q++) { const a = q * PI / 2 + PI / 4; b.add(G.box, OAK, Math.sin(a) * 1.28, H / 2, Math.cos(a) * 1.28, 0, a, 0, 0.16, H, 0.14); }
    b.mat('stone').add(G.cyl20, '#a69d8c', 0, H + 0.2, 0, 0, 0, 0, 2.3, 0.7, 2.3); for (let k = 0; k < 10; k++) { const a = k / 10 * PI2; b.add(G.box, k % 2 ? '#b0a795' : '#978e7c', Math.sin(a) * 2.1, H + 0.85, Math.cos(a) * 2.1, 0, a, 0, 0.7, 0.7, 0.4); } g.add(b.mesh());
    { const cl = []; for (let k = 0; k < 30; k++) cl.push([Math.sin(k * 0.62) * 1.15, 0.8 + k * 0.5, Math.cos(k * 0.62) * 1.15, 0.52 - k * 0.008]); ivy(g, cl, 45, 0.3); }
    // 꼭대기: 비명 지르는 얼굴
    const hd = head('halla', 9, { big: true }); hd.position.set(0, H + 2.6, 0); hd.rotation.y = PI; g.add(hd);
    for (let q = 0; q < 2; q++) { const t = label('나락', 2.3, { bg: 'rgba(58,36,20,.98)', fg: '#ffb39a', size: 96, border: '#7a5434' }); t.position.set(0, H - 1.6, q ? 1.5 : -1.5); if (!q) t.rotation.y = PI; g.add(t); }
    const rl = new THREE.Group(), rf = []; for (const q of [-1, 1]) { const f = glow(rl, q * 2.0, H + 1.8, 0, 2.2); rf.push(f); const m = new THREE.Mesh(G.cone8, new THREE.MeshBasicMaterial({ color: '#ffb14a' })); m.scale.set(0.16, 0.5, 0.16); m.position.set(q * 2.0, H + 1.55, 0); rl.add(m); rf.push(m); } g.add(rl);
    // 의자 고리
    const car = new THREE.Group(), cb = B({ ao: false, zfix: false }); cb.mat('wood').add(new THREE.TorusGeometry(1.75, 0.26, 10, 32), OAK2, 0, 0.2, 0, PI / 2, 0, 0).mat('fabric').add(new THREE.TorusGeometry(1.75, 0.12, 8, 40), '#c9b283', 0, 0.62, 0, PI / 2, 0, 0);
    const N = 8; for (let k = 0; k < N; k++) { const a = k / N * PI2, s = Math.sin(a), c = Math.cos(a); cb.mat('planks').add(G.box, k % 2 ? '#8a5f3a' : '#9a7048', s * 2.25, 0.05, c * 2.25, 0, a, 0, 0.72, 0.16, 0.6).add(G.box, k % 2 ? '#7a5232' : '#86603d', s * 1.98, 0.6, c * 1.98, 0, a, 0, 0.72, 1.1, 0.16).mat('wood').add(G.box, '#5d4229', s * 2.42, 0.45, c * 2.42, 0, a, 0, 0.5, 0.09, 0.12); }
    car.add(cb.mesh()); const ps = []; for (let k = 1; k < N; k += 2) { const a = k / N * PI2; ps.push([Math.sin(a) * 2.2, 0.72, Math.cos(a) * 2.2, 0, a, 0, 2.3]); }
    ['cry', 'heumman'].forEach((k, i) => car.add(heads(k, ps.filter((_, j) => j % 2 === i)).g)); car.userData.noCol = true; g.add(car);
    put(g, x0, z0, 0, 3.4, 420); K.circle(CX + x0, CZ + z0, 2.9);
    post('나락의 탑', 2.8, x0 - 4.6, z0 - 5.4, PI, { sub: '올라가면 떨어집니다' });
    const r = rides.drop = { id: 'drop', name: '나락의 탑', t: 0, y: 0.75, ride: false, ev: null, phase: '' };
    const lo = 0.75, hi = H - 3.6, SEQ = [['wait', 4], ['up', 7], ['hold', 2.4], ['fall', 1.35], ['bounce', 1.6]];
    K.anims.push(dt => {
      r.t += dt; let t = r.t, i = 0; while (i < SEQ.length && t > SEQ[i][1]) { t -= SEQ[i][1]; i++; } if (i >= SEQ.length) { r.t = 0; i = 0; t = 0; if (r.ride) { r.ride = false; } }
      const [n, D] = SEQ[i], k = t / D; if (n !== r.phase) { r.phase = n; r.ev && r.ev(n); }
      r.y = n === 'wait' ? lo : n === 'up' ? lerp(lo, hi, k * k * (3 - 2 * k) * 0.35 + k * 0.65) : n === 'hold' ? hi + Math.sin(t * 9) * 0.03 : n === 'fall' ? (k < 0.82 ? lerp(hi, lo + 2.4, Math.pow(k / 0.82, 2)) : lerp(lo + 2.4, lo, 1 - Math.pow(1 - (k - 0.82) / 0.18, 2))) : lo + Math.abs(Math.sin(t * 5.5)) * 0.35 * Math.exp(-t * 2.6);
      car.position.y = r.y; car.rotation.y = 0; for (let q = 1; q < rf.length; q += 2) rf[q].scale.y = (n === 'hold' ? 0.8 : 0.5) + Math.sin(r.t * 17 + q) * 0.09;
    });
    r.start = () => { r.t = 3.2; r.ride = true; r.phase = 'wait'; };
    r.stop = () => { r.ride = false; r.ev = null; };
    r.done = () => !r.ride || (r.phase === 'bounce' && r.t > SEQ[0][1] + SEQ[1][1] + SEQ[2][1] + SEQ[3][1] + 1.2);
    r.k = () => clamp((r.t - 3.2) / 13, 0, 1);
    r.pos = o => { o.x = CX + x0; o.y = Y0 + r.y - 0.42; o.z = CZ + z0 - 2.25; o.ang = PI; return o; };
    r.cam = (P, L, t) => { const s = 0.55 + Math.sin(t * 0.4) * 0.2, d = r.phase === 'fall' ? 5.2 : 6.6; P.set(CX + x0 + Math.sin(PI + s) * d, Y0 + r.y + (r.phase === 'fall' ? -1.2 : 1.6), CZ + z0 - 1.2 + Math.cos(PI + s) * d); L.set(CX + x0, Y0 + r.y + 0.5, CZ + z0 - 1.8); };
    r.exit = at(x0, z0 - 5.4);
    talk('pdrop', '나락의 탑', x0, z0 - 3.4, 0.9, 2.6);
  }

  // ---------- 회전목마 (목마 대신 뭉탱이) ----------
  function carousel() {
    const x0 = -14.5, z0 = -11.5, R = 4.6, g = new THREE.Group(), b = B({ zfix: false }), rot = new THREE.Group();
    // 다져진 마당 + 둘레 돌
    b.mat('thatch').add(G.cyl20, '#b89a62', 0, 0.03, 0, 0, 0, 0, R + 0.1, 0.1, R + 0.1).mat('rock'); for (let k = 0; k < 34; k++) { const a = k / 34 * PI2; b.add(K.blob(k % 6, 1, 0.12), ['#a39a88', '#8d8473', '#b0a795'][k % 3], Math.sin(a) * (R + 0.35), 0.06, Math.cos(a) * (R + 0.35), 0, k, 0, 0.42, 0.2, 0.3); }
    // 한가운데: 돌 받침 위의 보름달 (뭉탱이 얼굴이 비침)
    b.mat('stone').add(G.cyl20, '#8f8776', 0, 0.3, 0, 0, 0, 0, 1.3, 0.6, 1.3).add(G.cyl20, '#a69d8c', 0, 0.72, 0, 0, 0, 0, 0.95, 0.3, 0.95).add(new THREE.CylinderGeometry(0.42, 0.7, 1.0, 14), '#978e7c', 0, 1.35, 0).add(G.cyl20, '#b0a795', 0, 1.9, 0, 0, 0, 0, 0.72, 0.16, 0.72); g.add(b.mesh());
    const mc = K.canvas(1024, 512), mq = mc.getContext('2d'), mt = K.texOf(mc), RM = K.rng(5); { const gr = mq.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#fff3cf'); gr.addColorStop(1, '#f2d490'); mq.fillStyle = gr; mq.fillRect(0, 0, 1024, 512); for (let k = 0; k < 70; k++) { mq.fillStyle = `rgba(190,150,80,${0.05 + RM() * 0.12})`; mq.beginPath(); mq.arc(RM() * 1024, 60 + RM() * 392, 6 + RM() * 34, 0, 7); mq.fill(); } mt.needsUpdate = true;
      const im = new Image(); im.onload = () => { const c2 = K.canvas(300, 300), q2 = c2.getContext('2d'); q2.drawImage(im, im.width * 0.1, im.height * 0.1, im.width * 0.8, im.height * 0.8, 0, 0, 300, 300); q2.globalCompositeOperation = 'saturation'; q2.fillStyle = '#808080'; q2.fillRect(0, 0, 300, 300); q2.globalCompositeOperation = 'screen'; q2.fillStyle = '#6b6b6b'; q2.fillRect(0, 0, 300, 300); q2.globalCompositeOperation = 'destination-in'; const rg = q2.createRadialGradient(150, 150, 70, 150, 150, 146); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); q2.fillStyle = rg; q2.fillRect(0, 0, 300, 300); mq.globalCompositeOperation = 'multiply'; for (const x of [256, 768]) mq.drawImage(c2, x - 170, 86, 340, 340); mq.globalCompositeOperation = 'source-over'; mt.needsUpdate = true; }; im.src = 'tex/face/smile.webp'; }
    const mm = new THREE.MeshStandardMaterial({ map: mt, emissiveMap: mt, emissive: '#ffe2a0', emissiveIntensity: 0.35, roughness: 0.9 }), moon = new THREE.Mesh(new THREE.SphereGeometry(1.3, 40, 28), mm); moon.position.set(0, 3.25, 0); moon.castShadow = true; g.add(moon); K.anims.push(dt => { mm.emissiveIntensity = 0.35 + K.day.n * 0.75; moon.rotation.y += dt * 0.12; });
    // 손에 손 잡고 도는 뭉탱이들 (한복)
    const KEYS = ['hantang', 'raccoon', 'dragon', 'movingman', 'yellow', 'gatpa', 'chunjat', 'kodrip'], M = [], HB = [['#c8474f', '#f2d06b'], ['#3b6ea5', '#f3efe2'], ['#3f8f6a', '#f0b8c0'], ['#8a5aa8', '#ffe6a0'], ['#d98a35', '#cfe3f2'], ['#2f7f8a', '#ffd3b8'], ['#b84a78', '#d9efc8'], ['#5a6fb8', '#ffe9b0']];
    const skirt = new THREE.LatheGeometry([[0.001, 0], [0.86, 0], [0.88, 0.06], [0.74, 0.42], [0.5, 0.78], [0.3, 0.92], [0.001, 0.94]].map(p => new THREE.Vector2(p[0], p[1])), 22);
    KEYS.forEach((k, i) => {
      const a = i / 8 * PI2, m = new THREE.Group(), q = new THREE.Group(), h = head(k, 3.0, { lite: true }); q.add(h); const sb = B({ ao: false, zfix: false }), [c1, c2] = HB[i]; sb.mat('fabric').add(skirt, c1, 0, -1.62, 0).add(G.sph, c2, 0, -0.78, 0, 0, 0, 0, 0.42, 0.3, 0.36).add(G.box, c1, 0.06, -0.72, 0.35, 0, 0, 0.25, 0.09, 0.34, 0.03); for (const s of [-1, 1]) { sb.mat('fabric').add(G.cyl8, c2, 0, -0.66, s * 0.68, s * (PI / 2 + 0.12), 0, 0, 0.13, 0.85, 0.13).mat('skin').add(G.sph, '#efc6a4', 0, -0.72, s * 1.16, 0, 0, 0, 0.11, 0.11, 0.11); sb.mat('none').add(G.sph, '#f3efe2', s * 0.22, -1.6, 0.1, 0, 0, 0, 0.12, 0.09, 0.2); } q.add(sb.mesh());
      m.add(q); m.position.set(Math.sin(a) * 3.35, 0.06, Math.cos(a) * 3.35); m.rotation.y = a + PI / 2; rot.add(m); M.push(q);
    });
    rot.userData.noCol = true; g.add(rot); put(g, x0, z0, 0, R + 0.8, 300); K.circle(CX + x0, CZ + z0, R - 0.3);
    glow(g, 0, 3.4, 0, 7);
    post('뭉탱이 강강술래', 3.2, x0 + 5.4, z0 + 5.0, 0.6);
    const r = rides.carousel = { id: 'carousel', name: '뭉탱이 강강술래', a: 0, v: 0.35, ride: false, t: 0, seat: 0 };
    K.anims.push(dt => { r.v = lerp(r.v, r.ride ? 0.95 : 0.35, Math.min(1, dt)); r.a += r.v * dt; r.t += dt; if (!g.visible) return; rot.rotation.y = r.a; M.forEach((q, i) => { q.position.y = 1.62 + Math.abs(Math.sin(r.a * 5 + i * 0.4)) * 0.3; q.rotation.z = Math.sin(r.a * 5 + i * 0.4) * 0.07; }); });
    r.start = () => { r.ride = true; r.t = 0; }; r.stop = () => { r.ride = false; }; r.done = () => r.t > 16; r.k = () => clamp(r.t / 16, 0, 1);
    r.pos = o => { const a = r.a; o.x = CX + x0 + Math.sin(a) * 3.35; o.z = CZ + z0 + Math.cos(a) * 3.35; o.y = Y0 + 0.06 + M[0].position.y + 0.5; o.ang = a + PI / 2; o.sit = true; return o; };
    r.cam = (P, L) => { const a = r.a - 0.55; P.set(CX + x0 + Math.sin(a) * 8.6, Y0 + 2.7, CZ + z0 + Math.cos(a) * 8.6); L.set(CX + x0 + Math.sin(r.a) * 2.9, Y0 + 2.0, CZ + z0 + Math.cos(r.a) * 2.9); };
    r.exit = at(x0 + 3.4, z0 + 6.2);
    talk('pcarousel', '뭉탱이 강강술래', x0 + 2.8, z0 + 4.8, 0.7, 2.8);
  }

  // ---------- 마하 코스터 ----------
  const TRACK = [[0, -21, 8.6], [14, -20.2, 9.6], [27, -16.5, 12.5], [38, -9.5, 14], [44, 1.5, 9], [41.5, 12.5, 3.6], [32.5, 19, 1.05], [22, 23, 1.6], [13, 27, 6.2], [0, 28.5, 8], [-15, 27, 6], [-30, 21.5, 9.6], [-41, 13.5, 11.5], [-45, 2, 5.6], [-39.5, -9, 3.6], [-28, -16.5, 6], [-14, -20.2, 7.6]];
  function coaster() {
    const curve = new THREE.CatmullRomCurve3(TRACK.map(([x, z, y]) => V(x, y, z)), true, 'centripetal'), LEN = curve.getLength(), n = 300, g = new THREE.Group(); curve.arcLengthDivisions = 1200; curve.updateArcLengths();
    const F = []; for (let i = 0; i <= n; i++) {
      const u = (i % n) / n, P = curve.getPointAt(u), T = curve.getTangentAt(u), T2 = curve.getTangentAt((u + 0.012) % 1), turn = clamp((T.x * T2.z - T.z * T2.x) * 7, -0.75, 0.75), S = V(-T.z, 0, T.x).normalize(), U = V(0, 0, 0).crossVectors(S, T).normalize(); if (U.y < 0) U.negate();
      const c = Math.cos(turn), s = Math.sin(turn), S1 = S.clone().multiplyScalar(c).addScaledVector(U, -s), U1 = U.clone().multiplyScalar(c).addScaledVector(S, s); F.push({ P, T, S: S1, U: U1 });
    }
    // 관 하나: 궤도를 따라 옆 · 위로 비켜 그림
    const tube = (sx, uy, r, col, seg = 6) => { const Pp = [], I = [], N = []; for (let i = 0; i <= n; i++) { const f = F[i], C = f.P.clone().addScaledVector(f.S, sx).addScaledVector(f.U, uy); for (let j = 0; j < seg; j++) { const a = j / seg * PI2, d = f.S.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.U, Math.sin(a)); N.push(d.x, d.y, d.z); Pp.push(C.x + d.x * r, C.y + d.y * r, C.z + d.z * r); } } for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b2 = i * seg + (j + 1) % seg, c2 = a + seg, d2 = b2 + seg; I.push(a, b2, c2, b2, d2, c2); } const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); ge.setIndex(I); const m = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ color: col, roughness: col === IRON ? 0.45 : 0.9, metalness: col === IRON ? 0.6 : 0, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; return m; };
    g.add(tube(-0.55, 0, 0.07, IRON), tube(0.55, 0, 0.07, IRON), tube(-0.42, -0.36, 0.13, OAK, 5), tube(0.42, -0.36, 0.13, OAK, 5));
    const nt = Math.round(LEN / 1.15), tie = new THREE.InstancedMesh(G.box, new THREE.MeshStandardMaterial({ color: '#8a6845', roughness: 0.95 }), nt * 2), M = new THREE.Matrix4();
    for (let i = 0; i < nt; i++) { const f = F[Math.floor(i / nt * n)], X = f.S, Y = f.U, Z = f.T; M.makeBasis(X.clone().multiplyScalar(1.55), Y.clone().multiplyScalar(0.12), Z.clone().multiplyScalar(0.24)).setPosition(f.P.clone().addScaledVector(Y, -0.09)); tie.setMatrixAt(i * 2, M); M.makeBasis(X.clone().multiplyScalar(0.95), Y.clone().multiplyScalar(0.1), Z.clone().multiplyScalar(0.1)).setPosition(f.P.clone().addScaledVector(Y, -0.24)); tie.setMatrixAt(i * 2 + 1, M); }
    tie.castShadow = true; tie.frustumCulled = false; g.add(tie);
    // 기둥
    const sb = B({ zfix: false }), col = [], N0 = Math.round(LEN / 9);
    for (let i = 0; i < N0; i++) { const f = F[Math.round(i / N0 * n)], x = f.P.x, z = f.P.z, y1 = f.P.y - 0.5, gy = K.heightAt(CX + x, CZ + z) - Y0; if (y1 - gy < 1.4 || Math.abs(x) < 7.5 || K.roadAt(CX + x, CZ + z) > 0.02) continue; const H = y1 - gy + 0.4; { const sx = f.S.x, sz = f.S.z, L0 = Math.hypot(sx, sz) || 1, ux = sx / L0, uz = sz / L0, fw = 0.55 + H * 0.07; sb.mat('bark'); for (const q of [-1, 1]) K.beam(sb, q > 0 ? OAK : '#6d4a2e', x + ux * q * fw, gy - 0.4, z + uz * q * fw, x + ux * q * 0.42, y1 + 0.2, z + uz * q * 0.42, 0.24, 0.24); for (let y = gy + 0.9, k = 0; y < y1 - 0.8; y += 2.1, k++) { const w1 = lerp(fw, 0.42, (y - gy) / H), w2 = lerp(fw, 0.42, Math.min(1, (y + 1.8 - gy) / H)); K.beam(sb, '#7c5c3b', x - ux * w1, y, z - uz * w1, x + ux * w1, y, z + uz * w1, 0.13, 0.13); if (y + 1.8 < y1) K.beam(sb, '#86643f', x - ux * w1 * (k % 2 ? -1 : 1), y, z - uz * w1 * (k % 2 ? -1 : 1), x + ux * w2 * (k % 2 ? -1 : 1), y + 1.8, z + uz * w2 * (k % 2 ? -1 : 1), 0.1, 0.1); } sb.mat('rock'); for (const q of [-1, 1]) sb.add(K.blob(i % 6, 1, 0.1), '#938b7c', x + ux * q * fw, gy + 0.05, z + uz * q * fw, 0, i, 0, 0.36, 0.24, 0.36); } col.push([x, z]); }
    g.add(sb.mesh()); g.position.set(CX, Y0, CZ); K.scene.add(g); K.cull(g, 460); for (const [x, z] of col) { K.circle(CX + x, CZ + z, 0.35); K.reserve(CX + x, CZ + z, 0.6); }
    // 열차: 앞은 케인 얼굴, 칸마다 짤 승객
    const cars = [], CK = [['title', 4.2], ['smile', 2.4], ['cry', 2.4], ['halla', 2.4], ['soul', 2.4]];
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Group(), b = B({ ao: false, zfix: false }); const sh = new THREE.Shape(); sh.moveTo(-1.05, 0); sh.lineTo(-1.05, 0.95); sh.lineTo(-0.75, 1.0); sh.lineTo(-0.5, 0.5); sh.lineTo(0.75, 0.5); sh.quadraticCurveTo(1.05, 0.5, 1.12, 0); sh.closePath(); const eg = new THREE.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3 }); eg.translate(0, 0, -0.55); eg.rotateY(-PI / 2);
      b.mat('planks').addM(eg, i % 2 ? '#8f6640' : '#7a5232', K.mat4(0, 0.12, 0, 0, 0, 0, 1, 1, 1), null, 30).mat('metal').add(G.box, IRON, 0, 0.36, 0, 0, 0, 0, 1.3, 0.1, 2.0).add(G.box, '#23262d', 0, 0.68, -0.25, 0, 0, 0, 0.96, 0.12, 0.8).mat('metal').add(G.cyl8, '#6b6660', 0, 1.0, 0.2, 0, 0, PI / 2, 0.045, 1.0, 0.045); for (const q of [-1, 1]) for (const w of [-0.7, 0.7]) b.add(G.cyl12, '#2a2d33', q * 0.55, 0.06, w, 0, 0, PI / 2, 0.16, 0.12, 0.16);
      c.add(b.mesh()); const h = head(CK[i][0], CK[i][1], { lite: i > 0 }); if (i === 0) h.position.set(0, 0.92, 1.0); else h.position.set(0, 1.18, -0.2); c.add(h); c.userData.noCol = true; g.add(c); cars.push(c);
    }
    const r = rides.coaster = { id: 'coaster', name: '마하 광차', s: 0, v: 8, ride: false, gone: 0, wait: 0 }, SB = 0.4; // 타는 곳 (트랙 위 비율)
    let sbU = 0; { let bd = 1e9; for (let i = 0; i < n; i++) { const d = Math.hypot(F[i].P.x - 32.5, F[i].P.z - 19); if (d < bd) { bd = d; sbU = i / n; } } } void SB; r.s = sbU;
    const frame = u => { const q = ((u % 1) + 1) % 1 * n, i = Math.floor(q), t = q - i, a = F[i], b = F[i + 1]; return { P: a.P.clone().lerp(b.P, t), T: a.T.clone().lerp(b.T, t).normalize(), S: a.S.clone().lerp(b.S, t).normalize(), U: a.U.clone().lerp(b.U, t).normalize() }; };
    const yMax = Math.max(...F.map(f => f.P.y));
    const place = () => cars.forEach((c, i) => { const f = frame(r.s - i * 2.5 / LEN); c.matrixAutoUpdate = false; c.matrix.makeBasis(f.S.clone().negate(), f.U, f.T).setPosition(f.P.clone().addScaledVector(f.U, 0.14)); if (c.matrix.determinant() < 0) c.matrix.makeBasis(f.S, f.U, f.T).setPosition(f.P.clone().addScaledVector(f.U, 0.14)); c.matrixWorldNeedsUpdate = true; });
    place();
    K.anims.push(dt => {
      if (r.wait > 0) { r.wait -= dt; r.v = 0; } else {
        const y = frame(r.s).P.y, climb = frame(r.s + 0.02).P.y - y, d = ((sbU - r.s) % 1 + 1) % 1, want = Math.max(climb > 0.25 ? 6.5 : 7, Math.sqrt(2 * 9.8 * (yMax - y) + 40) * 0.95);
        r.v = lerp(r.v, d < 0.05 && r.gone > 0.5 ? Math.max(2.4, want * d / 0.05) : want, Math.min(1, dt * 2.2)); const ds = r.v * dt / LEN; r.gone += ds; if (r.gone > 0.5 && (d < ds + 0.0005 || r.gone >= 1)) { r.s = sbU; if (r.ride) r.end = true; r.gone = 0; r.wait = r.ride ? 3 : 7; r.v = 0; } else r.s = (r.s + ds) % 1;
      }
      if (g.visible) place();
    });
    r.start = () => { r.s = sbU; r.gone = 0; r.wait = 1.1; r.v = 0; r.ride = true; r.end = false; }; r.stop = () => { r.ride = false; }; r.done = () => r.end; r.k = () => clamp(r.gone, 0, 1);
    const q0 = () => frame(r.s - 2.5 / LEN);
    r.pos = o => { const f = q0(); o.x = CX + f.P.x - f.T.x * 0.25; o.y = Y0 + f.P.y + 0.42 - f.T.y * 0.25; o.z = CZ + f.P.z - f.T.z * 0.25; o.ang = Math.atan2(f.T.x, f.T.z); o.pitch = -Math.asin(clamp(f.T.y, -1, 1)); o.sit = true; o.hide = 1; return o; };
    r.cam = (P, L) => { const f = q0(), e = frame(r.s + 3 / LEN); P.copy(f.P).addScaledVector(f.T, -4.4).addScaledVector(f.U, 2.75); P.x += CX; P.y += Y0; P.z += CZ; L.copy(e.P).addScaledVector(e.U, 0.9); L.x += CX; L.y += Y0; L.z += CZ; };
    r.hideCar = v => { cars[1].children[1].visible = !v; };
    r.exit = at(29, 14.6);
    // 승강장
    const pg = new THREE.Group(), pb = B(); pb.mat('planks').add(G.box, '#b08a5e', 0, 0.2, 0, 0, 0, 0, 7, 0.4, 2.4).mat('wood').add(G.box, '#8a7046', 0, 0.22, 1.14, 0, 0, 0, 7.06, 0.42, 0.14); for (const x of [-3.2, 3.2]) pb.mat('bark').add(G.cyl8, OAK, x, 1.9, -1, 0, 0, 0, 0.09, 3.6, 0.09).add(G.cyl8, OAK, x, 1.9, 1, 0, 0, 0, 0.09, 3.6, 0.09); for (const q of [-1, 1]) pb.mat('thatch').add(G.box, q > 0 ? '#c9a75c' : '#b8934e', 0, 4.05, q * 0.85, q * 0.42, 0, 0, 7.6, 0.34, 2.1); pg.add(pb.mesh());
    const t = label('마하 광차 (마하 9)', 4.2, { bg: 'rgba(78,50,28,.98)', border: '#b48d3c', glow: 0.25 }); t.position.set(0, 3.1, -1.12); t.rotation.y = PI; pg.add(t); const T0 = F[Math.round(sbU * n)], pa = Math.atan2(T0.S.x, T0.S.z), sgn = (T0.S.x * -T0.P.x + T0.S.z * -T0.P.z) > 0 ? 1 : -1; const px = T0.P.x + T0.S.x * sgn * 2.15, pz = T0.P.z + T0.S.z * sgn * 2.15; put(pg, px, pz, sgn > 0 ? pa + PI : pa, 2.2, 160); r.exit = at(T0.P.x + T0.S.x * sgn * 4.6, T0.P.z + T0.S.z * sgn * 4.6);
    talk('pcoaster', '마하 광차', T0.P.x + T0.S.x * sgn * 3.2, T0.P.z + T0.S.z * sgn * 3.2, 1.4, 3.4);
  }

  // ---------- 땐스 타임 무대 ----------
  function stage() {
    const x0 = 15, z0 = -11, g = new THREE.Group(), b = B({ zfix: false }), W = 8, D = 5.6;
    b.mat('planks').add(G.box, '#6d4a2e', 0, 0.16, 0, 0, 0, 0, W + 0.5, 0.32, D + 0.5).add(G.box, GOLD, 0, 0.3, 0, 0, 0, 0, W + 0.56, 0.06, D + 0.56);
    for (const q of [-1, 1]) {
      { const x = q * (W / 2 - 0.75), z = -D / 2 + 0.75; b.mat('planks').add(Village3D.barrelG(), '#93403a', x, 1.35, z, PI / 2, 0, -q * 0.35, 0.82, 1.0, 0.82); for (const e of [-1, 1]) b.mat('fabric').add(G.cyl20, '#efe0bd', x + q * Math.sin(-0.35) * e * 0.5, 1.35, z + Math.cos(0.35) * e * 0.5, PI / 2, 0, -q * 0.35, 0.7, 0.04, 0.7); b.mat('metal'); for (let k = 0; k < 12; k++) { const a = k / 12 * PI2; b.add(G.sph, '#b48d3c', x + q * Math.sin(-0.35) * 0.47 + Math.cos(a) * 0.74, 1.35 + Math.sin(a) * 0.74, z + 0.46, 0, 0, 0, 0.045, 0.045, 0.045); } b.mat('wood'); for (const e of [-1, 1]) b.add(G.box, OAK, x + e * 0.5, 0.62, z, 0, 0, e * 0.35, 0.14, 0.9, 0.8); }
      b.mat('bark').add(G.cyl8, OAK, q * (W / 2 + 0.1), 2.7, -D / 2 - 0.1, 0, 0, 0, 0.17, 5.4, 0.17);
    }
    b.mat('wood').add(G.box, OAK2, 0, 5.3, -D / 2 - 0.1, 0, 0, 0, W + 0.5, 0.24, 0.24).add(G.cyl6, '#777f88', 0, 5.0, 0.2 - D / 2 + 1.4, 0, 0, 0, 0.03, 0.7, 0.03).add(G.box, OAK, 0, 5.3, -D / 2 + 0.8, 0, 0, 0, 0.18, 0.18, 1.8);
    b.mat('planks').add(G.box, '#4a3422', 0, 3.4, -D / 2 - 0.12, 0, 0, 0, 5.4, 3.2, 0.16); g.add(b.mesh());
    // 바닥 불빛 · 뒤 화면
    const fc = K.canvas(16, 11), fg = fc.getContext('2d'), ft = K.texOf(fc); ft.magFilter = THREE.NearestFilter; ft.generateMipmaps = false; ft.minFilter = THREE.LinearFilter;
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: ft, emissiveMap: ft, emissive: '#ffffff', emissiveIntensity: 0.75, roughness: 0.25 })); fm.rotation.x = -PI / 2; fm.position.y = 0.345; fm.receiveShadow = true; g.add(fm);
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: ctex(512, 352, (c, w, h) => { c.strokeStyle = 'rgba(10,8,18,.75)'; c.lineWidth = 3; for (let i = 0; i <= 16; i++) { c.beginPath(); c.moveTo(i * w / 16, 0); c.lineTo(i * w / 16, h); c.stroke(); } for (let i = 0; i <= 11; i++) { c.beginPath(); c.moveTo(0, i * h / 11); c.lineTo(w, i * h / 11); c.stroke(); } }), transparent: true, depthWrite: false })); grid.rotation.x = -PI / 2; grid.position.y = 0.355; g.add(grid);
    const sc = K.canvas(512, 288), sg = sc.getContext('2d'), stt = K.texOf(sc), HUE = [0, 45, 95, 190, 265, 320];
    const beat = { p: 0, n: -1, hot: false };
    const draw = () => {
      for (let j = 0; j < 11; j++) for (let i = 0; i < 16; i++) { const d = beat.n % 4 < 2 ? Math.abs(i - 7.5) + Math.abs(j - 5) : i + j; const h = HUE[(Math.floor(d / 1.5) + beat.n) % 6], on = (i + j + beat.n) % 2; fg.fillStyle = `hsl(${h} ${beat.hot ? 85 : 42}% ${on ? 58 : 34}%)`; fg.fillRect(i, j, 1, 1); } ft.needsUpdate = true;
      const w = 512, h = 288; sg.fillStyle = '#0c0a14'; sg.fillRect(0, 0, w, h); for (let k = 0; k < 20; k++) { const v = 0.2 + 0.8 * Math.abs(Math.sin(beat.n * 1.7 + k * 2.3)); sg.fillStyle = `hsl(${(k * 17 + beat.n * 30) % 360} 90% 58%)`; sg.fillRect(8 + k * 25, 280 - v * 120, 19, v * 120); }
      sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.font = `400 ${beat.n % 2 ? 92 : 84}px ${K.FONT}`; sg.lineWidth = 12; sg.strokeStyle = '#2b0b3a'; sg.strokeText('땐스 타임', w / 2, 92); sg.fillStyle = beat.n % 2 ? '#ffe066' : '#ff9bd0'; sg.fillText('땐스 타임', w / 2, 92); stt.needsUpdate = true;
    };
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.95), new THREE.MeshStandardMaterial({ map: stt, emissiveMap: stt, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.4 })); sp.position.set(0, 3.4, -D / 2 - 0.02); g.add(sp);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshStandardMaterial({ color: '#f1f5ff', metalness: 0.95, roughness: 0.12, flatShading: true, envMapIntensity: 1.8 })); ball.position.set(0, 4.45, -D / 2 + 1.6); g.add(ball);
    const beams = [0, 1, 2, 3].map(k => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.75, 5.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: ['#ff5da2', '#5dd6ff', '#ffe25d', '#8cff7a'][k], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.geometry = m.geometry.clone().translate(0, -2.5, 0); m.position.set(-3 + k * 2, 5.2, -D / 2 + 0.2); g.add(m); return m; });
    K.anims.push(dt => { if (!g.visible) return; beat.p += dt * (beat.hot ? 2.1 : 1.6); const n = Math.floor(beat.p); if (n !== beat.n) { beat.n = n; draw(); } ball.rotation.y += dt * 0.8; fm.material.emissiveIntensity = beat.hot ? 0.85 : 0.12 + K.day.n * 0.6; const kk = 0.05 + K.day.n * 0.22 + (beat.hot ? 0.1 : 0); beams.forEach((m, k) => { m.material.opacity = kk; m.rotation.set(-0.45 + Math.sin(beat.p * 1.1 + k) * 0.25, 0, Math.sin(beat.p * 0.9 + k * 2) * 0.4); }); });
    { const p = K.zzalPlane('soul', 2.6, 2.6, { glow: 0.3 }); p.position.set(-1.3, 3.4, -D / 2 - 0.21); p.rotation.y = PI; g.add(p); const l = label('땐스 타임', 2.5, { size: 80, bg: 'rgba(78,50,28,.98)' }); l.position.set(1.35, 3.9, -D / 2 - 0.21); l.rotation.y = PI; g.add(l); const l2 = label('케저씨도 춥니다', 2.4, { bg: 'rgba(255,247,223,.98)', fg: '#8f2432', border: '', size: 48 }); l2.position.set(1.35, 2.9, -D / 2 - 0.21); l2.rotation.y = PI; g.add(l2); }
    for (let k = 0; k < 5; k++) lantern(g, -3.6 + k * 1.8, 5.0 - Math.abs(k - 2) * 0.05, -D / 2 + 0.3, 1.2);
    put(g, x0, z0, 0, 5.4, 220); rides.stage = { beat, x: CX + x0, z: CZ + z0 + 0.6, y: Y0 + 0.34 }; glow(g, 0, 2.6, 0, 8);
    talk('pstage', '땐스 타임 무대', x0, z0 + 3.2, 1.0, 2.4);
  }

  // ---------- 꽃으로 그린 케인 얼굴 ----------
  function flowerFace() {
    const x0 = 0, z0 = 1.5, R = 4.6, tilt = 0.62, g = new THREE.Group(), b = B({ zfix: false });
    const yOf = (x, z) => 0.5 + (z + R) * Math.sin(tilt) * 0.95;
    // 흙 언덕 + 돌 테두리
    const P = [], I = [], C = [], n = 40, m = 8, c0 = new THREE.Color('#4d7a2c'); for (let i = 0; i <= m; i++) for (let j = 0; j < n; j++) { const r = R * i / m, a = j / n * PI2, x = Math.sin(a) * r, z = Math.cos(a) * r; P.push(x, yOf(x, z) - 0.05, z); C.push(c0.r, c0.g, c0.b); } const base = P.length / 3; for (let j = 0; j < n; j++) { const a = j / n * PI2; P.push(Math.sin(a) * R, -0.2, Math.cos(a) * R); C.push(0.2, 0.13, 0.07); }
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * n + j, a1 = i * n + (j + 1) % n, c1 = a + n, d = a1 + n; I.push(a, c1, a1, a1, c1, d); } for (let j = 0; j < n; j++) { const a = m * n + j, a1 = m * n + (j + 1) % n, c1 = base + j, d = base + (j + 1) % n; I.push(a, c1, a1, a1, c1, d); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); eg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); eg.setIndex(I); eg.computeVertexNormals(); const em = new THREE.Mesh(eg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); em.receiveShadow = true; g.add(em);
    for (let j = 0; j < 30; j++) { const a = j / 30 * PI2, x = Math.sin(a) * (R + 0.16), z = Math.cos(a) * (R + 0.16), h = yOf(x, z); b.mat('stone').add(G.box, j % 2 ? '#d9cfbd' : '#c4b8a3', x, h / 2, z, 0, a, 0, 0.98, h + 0.25, 0.42); } g.add(b.mesh());
    put(g, x0, z0, 0, R + 0.6, 170); K.circle(CX + x0, CZ + z0, R + 0.3);
    const t = label('꽃이 된 뭉탱이', 2.6, { bg: 'rgba(38,70,30,.95)', border: '#ffe27a', size: 54 }); t.position.set(0, 0.42, -R - 0.42); t.rotation.y = PI; g.add(t);
    // 짤을 격자로 읽어서 꽃 색으로
    const PAL = ['#2a1c1a', '#5a3524', '#9a5b3c', '#c98960', '#e8b48a', '#f6d6b4', '#fff4e4', '#3f6fd0', '#d8505a', '#7f8b93'].map(c => new THREE.Color(c)), NF = 58, GR = [], src = ZZAL.imgEl ? ZZAL.imgEl('smile') : null;
    // 꽃 한 송이: 가운데가 오목한 다섯 잎 (삼각형 20개)
    const fgeo = (() => { const Q = [0, 0.12, 0], X = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * PI2, r = k % 2 ? 0.62 : 1; Q.push(Math.sin(a) * r, k % 2 ? 0.2 : 0.34, Math.cos(a) * r); if (k) X.push(0, k, k + 1); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); q.setIndex(X); q.computeVertexNormals(); return q; })(), rx = -Math.atan(Math.sin(tilt) * 0.95);
    const fill = img => {
      let d = null; try { const c = K.canvas(NF, NF), q = c.getContext('2d'); if (img) { const f = [0, 0, 1, 1]; q.drawImage(img, img.naturalWidth * f[0], img.naturalHeight * f[1], img.naturalWidth * f[2], img.naturalHeight * f[3], 0, 0, NF, NF); d = q.getImageData(0, 0, NF, NF).data; } } catch (_) { d = null; }
      const L = [], cc = new THREE.Color(); for (let j = 0; j < NF; j++) for (let i = 0; i < NF; i++) {
        const u = (i + 0.5) / NF * 2 - 1, v = (j + 0.5) / NF * 2 - 1; if (Math.hypot(u, v) > 0.96) continue; const x = -u * R, z = -v * R; // 북쪽 정문에서 보면 똑바로
        if (d) { const o = (j * NF + i) * 4; cc.setRGB(d[o] / 255, d[o + 1] / 255, d[o + 2] / 255, THREE.SRGBColorSpace); } else cc.set(PAL[(i + j) % 6]);
        let best = PAL[0], bd = 9; const h = {}; cc.getHSL(h); const sky = false; for (const p of PAL) { const e = (p.r - cc.r) ** 2 + (p.g - cc.g) ** 2 + (p.b - cc.b) ** 2; if (e < bd) { bd = e; best = p; } } L.push([x, z, sky || Math.hypot(u, v) > 0.9 ? null : best.clone().lerp(cc, 0.7)]);
      }
      const im = new THREE.InstancedMesh(fgeo, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), L.length), g0 = [new THREE.Color('#ff8fb0'), new THREE.Color('#ffd84d')];
      L.forEach(([x, z, c], i) => { const s = R / NF * (1.15 + 0.25 * K.hash(i, 3, 5)); im.setMatrixAt(i, K.mat4(x + (K.hash(i, 1, 5) - 0.5) * 0.04, yOf(x, z) - 0.02, z, rx + (K.hash(i, 4, 5) - 0.5) * 0.3, 0, 0, s, s, s * 1.2)); im.setColorAt(i, c || g0[(i >> 1) % 2]); }); im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; g.add(im);
    };
    void GR; if (src && src.complete && src.naturalWidth) fill(src); else if (src) { src.onload = () => fill(src); src.onerror = () => fill(null); } else fill(null);
  }

  // ---------- 바닥: 하늘에서 보면 입술과 이빨 ----------
  function floor() {
    const A = 47.2, C2 = 27, W = K.quality.mobile ? 1024 : 2048, H = Math.round(W * C2 / A), u = W / (A * 2);
    const t = ctex(W, H, (c) => {
      const cx = W / 2, cy = H / 2, R = K.rng(8), P = (x, z) => [cx + x * u, cy + z * u];
      const ell = k => { c.beginPath(); c.ellipse(cx, cy, A * u * k, C2 * u * k, 0, 0, 7); };
      ell(0.985); ell(0.985); c.fillStyle = '#6f3b34'; c.fill(); c.save(); c.clip(); for (let k = 0; k < 5200; k++) { c.fillStyle = `rgba(${R() < 0.5 ? '52,24,20' : '176,108,92'},${0.12 + R() * 0.26})`; const x = R() * W, y = R() * H; c.fillRect(x, y, 0.55 * u, 0.24 * u); } c.restore();
      ell(0.865); c.fillStyle = '#4a3a2c'; c.fill(); c.globalCompositeOperation = 'destination-out'; ell(0.76); c.fill(); c.globalCompositeOperation = 'source-over';
      // 이빨 타일
      for (let k = 0; k < 44; k++) { const a0 = k / 44 * PI2 + 0.012, a1 = (k + 1) / 44 * PI2 - 0.012; c.beginPath(); for (let i = 0; i <= 5; i++) { const a = lerp(a0, a1, i / 5); c.lineTo(cx + Math.cos(a) * A * u * 0.855, cy + Math.sin(a) * C2 * u * 0.855); } for (let i = 5; i >= 0; i--) { const a = lerp(a0, a1, i / 5); c.lineTo(cx + Math.cos(a) * A * u * 0.775, cy + Math.sin(a) * C2 * u * 0.775); } c.closePath(); c.fillStyle = ['#b3ab9a', '#a59d8b', '#bbb3a2', '#9f9786'][k % 4]; c.fill(); }
      for (let k = 0; k < 900; k++) { const a = R() * PI2, e = 0.78 + R() * 0.07; c.fillStyle = `rgba(${R() < 0.6 ? '70,62,50' : '235,228,210'},${0.05 + R() * 0.16})`; c.beginPath(); c.ellipse(cx + Math.cos(a) * A * u * e, cy + Math.sin(a) * C2 * u * e, (0.1 + R() * 0.5) * u, (0.05 + R() * 0.2) * u, R() * 3, 0, 7); c.fill(); }
      // 큰길 (정문 → 성): 붉은 벽돌 + 크림 테두리, 꽃밭을 돌아서 감
      const road = (w, col) => { c.strokeStyle = col; c.lineWidth = w * u; c.lineCap = 'butt'; c.beginPath(); c.moveTo(...P(0, -27)); c.lineTo(...P(0, -5)); c.stroke(); c.beginPath(); c.moveTo(...P(0, 8)); c.lineTo(...P(0, 27)); c.stroke(); c.beginPath(); c.arc(...P(0, 1.5), 7.2 * u, 0, 7); c.stroke(); };
      road(5.6, '#7b7363'); road(4.9, '#6f5243'); const brick = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z += 0.5) for (let x = x0, q = Math.round(z * 2) % 2; x < x1; x += 1) { c.fillStyle = `rgba(${R() < 0.5 ? ['46,30,22', '110,62,48', '96,84,70'][Math.floor(R() * 3)] : '172,138,112'},${0.14 + R() * 0.3})`; c.fillRect(...P(x + q * 0.5, z), 0.94 * u, 0.44 * u); } }; brick(-2.45, -27, 2.45, -6); brick(-2.45, 9, 2.45, 27);
      // 풀이 비집고 나온 틈 · 떨어져 나간 자국
      c.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 1500; k++) { const a = R() * PI2, e = 0.74 + R() * 0.27, x = cx + Math.cos(a) * A * u * e, y = cy + Math.sin(a) * C2 * u * e; c.fillStyle = `rgba(0,0,0,${0.25 + R() * 0.6})`; c.beginPath(); c.ellipse(x, y, (0.12 + R() * 0.5) * u, (0.06 + R() * 0.2) * u, R() * 3, 0, 7); c.fill(); } for (let k = 0; k < 420; k++) { const s = R() < 0.5 ? -1 : 1, z = -27 + R() * 54; c.fillStyle = `rgba(0,0,0,${0.3 + R() * 0.6})`; c.beginPath(); c.ellipse(...P(s * (2.3 + R() * 0.7), z), (0.1 + R() * 0.34) * u, (0.1 + R() * 0.3) * u, 0, 0, 7); c.fill(); } c.globalCompositeOperation = 'source-over';
      // 바닥 글씨
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(...P(0, -15)); c.rotate(PI); c.font = `400 ${1.9 * u}px ${K.FONT}`; c.fillStyle = 'rgba(214,200,168,.6)'; c.fillText('ㅁㅌㅇ', 0, 0); c.restore();
      const no = c.getImageData ? null : null; void no; for (let k = 0; k < 2600; k++) { c.fillStyle = `rgba(40,30,30,${R() * 0.08})`; const x = R() * W, y = R() * H, r = R() * 0.5 * u; c.beginPath(); c.arc(x, y, r, 0, 7); c.globalCompositeOperation = 'source-atop'; c.fill(); }
    });
    t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, C2 * 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, depthWrite: false })); m.rotation.x = -PI / 2; m.receiveShadow = true; m.renderOrder = -2; m.userData.noCol = true; const g = new THREE.Group(); g.add(m); g.userData.noCol = true; K.place(g, CX, CZ, 0, Y0 + 0.03); K.cull(g, 420);
  }

  // ---------- 잔가지: 가로등 · 만국기 · 의자 · 노점 · 포토존 · 전광판 ----------
  function details() {
    for (const q of [-1, 1]) for (const z of [-17.5, -8.5, 9.5]) { const [x, zz] = at(q * 5.4, z); K.lamp(x, zz, 3.4); K.reserve(x, zz, 0.8); }
    // 만국기 (짤 얼굴 깃발)
    const FK = ['mungtaengi', 'smile', 'soul', 'cry', 'halla', 'kehwang'], ft = FK.map(k => K.faceTex(k, 128, true)), fgeo = new THREE.CircleGeometry(0.27, 20);
    const fm = ft.map(t => new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 }));
    [-17.5, -8.5, 9.5].forEach((z, r) => {
      const g = new THREE.Group(), b = B({ ao: false, zfix: false }), y = 3.5, n = 13, S = k => y - Math.sin(k / n * PI) * 0.75; for (let k = 0; k < n; k++) { const xa = -5.4 + k * 10.8 / n, xb = xa + 10.8 / n, ya = S(k), yb = S(k + 1); b.mat('none').add(G.cyl6, '#6b5b4a', (xa + xb) / 2, (ya + yb) / 2, 0, 0, 0, PI / 2 + Math.atan2(yb - ya, xb - xa), 0.012, Math.hypot(xb - xa, yb - ya), 0.012); }
      const T = new THREE.BufferGeometry(); void T; T.setAttribute('position', new THREE.Float32BufferAttribute([-0.24, 0, 0, 0.24, 0, 0, 0, -0.52, 0], 3)); T.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); T.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2)); const C = [RED, '#f2c230', '#2f86c9', '#3fa35b'];
      for (let k = 1; k < n; k++) { const x = -5.4 + k * 10.8 / n; if (k % 2) { const m = new THREE.Mesh(fgeo, fm[(k + r) % 6]); m.position.set(x, S(k) - 0.32, 0); m.rotation.y = PI; g.add(m); } else lantern(g, x, S(k) - 0.3, 0, 1); } const m = b.mesh(); g.add(m); g.userData.noCol = true; const [x, zz] = at(0, z); K.place(g, x, zz, 0, Y0 + 0.35); K.cull(g, 120);
    });
    // 등받이 의자
    const bench = (dx, dz, ry) => { const b = B(); for (const q of [-1, 1]) b.mat('metal').add(G.box, '#2c3038', q * 0.72, 0.24, 0, 0, 0, 0, 0.07, 0.48, 0.5).add(G.box, '#2c3038', q * 0.72, 0.72, -0.24, -0.2, 0, 0, 0.07, 0.6, 0.07); for (let k = 0; k < 4; k++) b.mat('wood').add(G.box, OAK2, 0, 0.5, -0.18 + k * 0.13, 0, 0, 0, 1.7, 0.05, 0.11); for (let k = 0; k < 3; k++) b.add(G.box, OAK2, 0, 0.68 + k * 0.16, -0.23 - k * 0.032, -0.2, 0, 0, 1.7, 0.12, 0.045); put(b.mesh(), dx, dz, ry, 1.1, 90); const [x, z] = at(dx, dz); K.obox(x, z, 1.7, 0.6, ry); };
    bench(-6.9, -5, PI / 2); bench(6.9, -4.2, -PI / 2); bench(-7.2, 6.5, PI / 2); bench(7.2, 6.8, -PI / 2);
    // 떡볶이 포차: "떡볶이는 왜 이렇게 안 와 또! / 결제가 아직 안 됐네?"
    {
      const g = new THREE.Group(), b = B(); b.mat('planks').add(G.box, OAK2, 0, 0.55, 0, 0, 0, 0, 3.2, 1.1, 1.5).mat('metal').add(G.box, '#cfd5da', 0, 1.13, 0, 0, 0, 0, 3.3, 0.08, 1.6); for (const [x, z] of [[-1.5, -0.7], [1.5, -0.7], [-1.5, 0.7], [1.5, 0.7]]) b.mat('bark').add(G.cyl8, OAK, x, 1.8, z, 0, 0, 0, 0.05, 1.4, 0.05); for (let k = 0; k < 8; k++) b.mat('fabric').add(G.box, k % 2 ? '#a8573f' : '#9c4d38', -1.4 + k * 0.4, 2.62, 0.1, 0.16, 0, 0, 0.4, 0.06, 2.1).add(G.box, k % 2 ? '#a8573f' : '#9c4d38', -1.4 + k * 0.4, 2.36, 1.12, 0, 0, 0, 0.4, 0.34, 0.04);
      b.mat('metal').add(G.box, '#5c6269', -0.6, 1.2, 0, 0, 0, 0, 1.5, 0.12, 1.0).mat('none').add(G.box, '#c22a18', -0.6, 1.27, 0, 0, 0, 0, 1.4, 0.04, 0.9); const R = K.rng(4); for (let k = 0; k < 26; k++) b.add(G.cyl8, k % 5 ? '#f0a183' : '#f3e2b8', -1.2 + R() * 1.2, 1.31, -0.36 + R() * 0.72, PI / 2, 0, R() * 3, 0.05, 0.26, 0.05); for (let k = 0; k < 5; k++) b.add(G.box, '#e7c98a', 0.55 + (k % 3) * 0.3, 1.26 + Math.floor(k / 3) * 0.1, -0.1 + Math.floor(k / 3) * 0.05, 0, 0.3, 0, 0.26, 0.1, 0.2); g.add(b.mesh());
      const l = label('떡볶이 포차', 2.2, { bg: 'rgba(150,34,20,.97)' }); l.position.set(0, 0.62, 0.77); g.add(l); const l2 = label('결제 먼저 확인!', 1.5, { bg: 'rgba(255,247,223,.98)', fg: '#8f2432', border: '', size: 44 }); l2.position.set(0.7, 0.22, 0.775); g.add(l2); const [x, z] = at(-8.6, 12.4); put(g, -8.6, 12.4, 0.9, 2.2, 130); K.obox(x, z, 3.3, 1.7, 0.9); talk('ptteok', '떡볶이 포차', -8.6 + Math.sin(0.9) * 1.3, 12.4 + Math.cos(0.9) * 1.3, 0.8, 2.9);
    }
    // 변화구 전광판
    {
      const g = new THREE.Group(), b = B(); for (const q of [-1, 1]) b.mat('bark').add(G.cyl12, OAK, q * 1.7, 2.2, 0, 0, 0, 0, 0.12, 4.4, 0.12); b.mat('planks').add(G.box, '#5d4029', 0, 3.4, 0, 0, 0, 0, 4.4, 2.5, 0.26).add(G.box, GOLD, 0, 4.72, 0, 0, 0, 0, 4.6, 0.12, 0.34); g.add(b.mesh());
      const c = K.canvas(512, 288), q = c.getContext('2d'), t = K.texOf(c), st = { n: 0, best: 11, dirty: true }; const draw = () => { q.fillStyle = '#0f1118'; q.fillRect(0, 0, 512, 288); q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#ffd43b'; q.font = `400 46px ${K.FONT}`; q.fillText('오늘 던진 변화구', 256, 44); q.fillStyle = '#ff5964'; q.font = `400 130px ${K.FONT}`; q.fillText(String(st.n), 256, 146); q.fillStyle = '#8ce99a'; q.font = `400 34px ${K.FONT}`; q.fillText('역대 기록: 11연속 (점프킹)', 256, 246); t.needsUpdate = true; st.dirty = false; }; draw(); K.anims.push(() => { if (st.dirty) draw(); });
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.3), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.8, roughness: 0.4 })); m.position.set(0, 3.4, s * 0.14); if (s < 0) m.rotation.y = PI; g.add(m); }
      put(g, 16.5, 5.5, -PI / 2 - 0.5, 2.0, 160); const [x, z] = at(16.5, 5.5), r = -PI / 2 - 0.5; for (const s of [-1, 1]) K.circle(x + Math.cos(r) * 1.7 * s, z - Math.sin(r) * 1.7 * s, 0.25); talk('pcurve', '변화구 전광판', 15.4, 4.6, 0.8, 3.0, { board: st }); rides.board = st;
    }
    // 포토존: 얼굴만 뚫린 판
    {
      const g = new THREE.Group(), w = 3.4, h = 2.6, t = ctex(680, 520, (c, W, H) => {
        const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#6fc3f2'); gr.addColorStop(1, '#d9f1fb'); c.fillStyle = gr; c.fillRect(0, 0, W, H); c.fillStyle = '#6fb352'; c.fillRect(0, H - 110, W, 110);
        for (const [x, hh] of [[60, 230], [130, 300], [560, 300], [630, 230]]) { c.fillStyle = '#efe6d3'; c.fillRect(x - 24, H - 100 - hh * 0.6, 48, hh * 0.6); c.fillStyle = '#4d8a83'; c.beginPath(); c.moveTo(x - 34, H - 100 - hh * 0.6); c.lineTo(x, H - 100 - hh); c.lineTo(x + 34, H - 100 - hh * 0.6); c.fill(); }
        c.fillStyle = '#7f8fa6'; c.beginPath(); c.moveTo(210, H); c.quadraticCurveTo(230, 330, 340, 322); c.quadraticCurveTo(450, 330, 470, H); c.fill(); c.fillStyle = '#efc6a4'; c.fillRect(312, 296, 56, 44);
        c.fillStyle = '#241d1c'; c.beginPath(); c.ellipse(340, 190, 128, 132, 0, 0, 7); c.fill(); c.textAlign = 'center'; c.font = `400 62px ${K.FONT}`; c.lineWidth = 12; c.strokeStyle = '#8f1f33'; c.strokeText('여기는 뭉탱이월드', 340, 484); c.fillStyle = '#ffe27a'; c.fillText('여기는 뭉탱이월드', 340, 484); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.ellipse(340, 208, 86, 98, 0, 0, 7); c.fill();
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 })); m.position.y = 1.72; m.castShadow = true; g.add(m); const b = B(); for (const q of [-1, 1]) b.mat('wood').add(G.box, '#8a5f3a', q * 1.3, 1.1, -0.1, 0, 0, 0, 0.1, 2.2, 0.1).add(G.box, '#8a5f3a', q * 1.3, 0.5, -0.45, 0.7, 0, 0, 0.1, 1.2, 0.08); g.add(b.mesh()); const l = label('뭉탱이 초상화', 1.7, { size: 54, bg: 'rgba(78,50,28,.98)' }); l.position.set(0, 3.25, 0); g.add(l); put(g, -9, -19.6, PI - 0.25, 1.8, 120); const [x, z] = at(-9, -19.6); K.obox(x, z, 3.4, 0.5, PI - 0.25); rides.photo = { x: x + Math.sin(PI - 0.25) * -0.42, z: z + Math.cos(PI - 0.25) * -0.42, ang: PI - 0.25 }; talk('pphoto', '뭉탱이 초상화', -9 + Math.sin(PI - 0.25) * 1.5, -19.6 + Math.cos(PI - 0.25) * 1.5, 0.8, 3.4);
    }
    // 뭉탱이가 열리는 나무
    {
      const g = new THREE.Group(), b = B({ mat: 'bark', zfix: false, crease: 70 }), I4 = K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1), bk = K.grad('#4b3a2d', '#80664c', 0, 5, 0.1), cl = [], R = K.rng(12), L = [];
      b.addM(K.tube([V(0, -0.4, 0), V(0.1, 0.7, 0), V(-0.1, 2.0, 0.1), V(0.15, 3.3, 0)], [1.0, 0.55, 0.42, 0.3], 14, 0.16, 3), bk, I4); for (let k = 0; k < 6; k++) { const a = k / 6 * PI2; b.addM(K.tube([V(Math.cos(a) * 0.35, 0.6, Math.sin(a) * 0.35), V(Math.cos(a) * 0.95, 0.15, Math.sin(a) * 0.95), V(Math.cos(a) * 1.6, -0.2, Math.sin(a) * 1.6)], [0.24, 0.16, 0.05], 8), bk, I4); }
      for (let k = 0; k < 7; k++) { const a = k / 7 * PI2 + 0.3, r = 2.1 + (k % 2) * 0.5, y = 3.6 + (k % 3) * 0.5; b.addM(K.tube([V(0, 2.4 + (k % 3) * 0.3, 0), V(Math.cos(a) * r * 0.5, y - 0.3, Math.sin(a) * r * 0.5), V(Math.cos(a) * r, y, Math.sin(a) * r)], [0.2, 0.13, 0.05], 8), bk, I4); cl.push([Math.cos(a) * r * 0.85, y + 0.5, Math.sin(a) * r * 0.85, 1.15]); for (let q = 0; q < 2; q++) { const aa = a + (q - 0.5) * 0.5, rr = r * (0.78 + q * 0.3); L.push([Math.cos(aa) * rr, y - 0.75 - q * 0.22, Math.sin(aa) * rr]); } }
      cl.push([0, 5.0, 0, 1.6]); for (const [x, y, z] of L) b.mat('bark').add(G.cyl5, '#5d4a34', x, y + 0.55, z, 0, 0, 0, 0.015, 0.6, 0.015); g.add(b.mesh()); if (K.Leaves) { const lv = K.Leaves(); K.foliage(lv, cl, { seed: 78, center: [0, 4.2, 0], q: 1, lo: '#5a5a1f', hi: '#c98a35', size: 0.72, n: K.quality.mobile ? 6 : 12, y0: 2.6, y1: 6.6 }); const m = new THREE.Mesh(lv.geo(), K.LMAT); m.castShadow = m.receiveShadow = true; m.userData.noCol = true; g.add(m); }
      FK.forEach((k, i) => { const l = L.filter((_, j) => j % 6 === i).map(([x, y, z], j) => [x, y, z, 0, Math.atan2(x, z) + (j - 0.5) * 0.4, 0, 1.25]); g.add(heads(k, l).g); }); put(g, 9.4, 12.4, 0, 2.6, 200); K.circle(CX + 9.4, CZ + 12.4, 0.75); talk('pballoon', '뭉탱이가 열리는 나무', 9.4, 11.0, 0.6, 2.6);
    }
    // 둘레
    // 울타리: 입술 테두리를 따라 (길 · 트랙 기둥은 비움)
    { const b = B({ ao: false, zfix: false }), S = []; for (let k = 0; k < 104; k++) { const a = k / 104 * PI2, x = Math.sin(a) * 47.6, z = Math.cos(a) * 27.4; S.push([x, z]); } let any = false; for (let k = 0; k < 104; k++) { const [x, z] = S[k], [x2, z2] = S[(k + 1) % 104]; if (Math.abs(x) < 7.4 && Math.abs(z) > 15) continue; if (K.roadAt(CX + x, CZ + z) > 0.02 || K.nearRes(CX + x, CZ + z, 0.4)) continue; const y = K.heightAt(CX + x, CZ + z) - Y0; b.mat('bark').add(G.cyl6, k % 2 ? OAK : '#86643f', x, y + 0.42, z, (K.hash(k, 1, 3) - 0.5) * 0.16, k, (K.hash(k, 2, 3) - 0.5) * 0.16, 0.085, 1.1, 0.085); const L = Math.hypot(x2 - x, z2 - z); if (!(Math.abs(x2) < 7.4 && Math.abs(z2) > 15)) { const y2 = K.heightAt(CX + x2, CZ + z2) - Y0; for (const e of [0.34, 0.72]) b.add(G.cyl6, '#7c5c3b', (x + x2) / 2, (y + y2) / 2 + e, (z + z2) / 2, PI / 2 + Math.atan2(y - y2, L), Math.atan2(x2 - x, z2 - z), 0, 0.035, L, 0.035); } any = true; } if (any) { const m = b.mesh(); const [x, z] = at(0, 0); K.place(m, x, z, 0, Y0); K.cull(m, 200); } }
  }

  // ---------- 뿌웅 점프대 (방귀 방석) ----------
  function pad(id, x, z, name) {
    const g = new THREE.Group(), b = B(); b.mat('stone').add(G.cyl20, '#978e7c', 0, 0.05, 0, 0, 0, 0, 1.75, 0.16, 1.75).mat('rock'); for (let k = 0; k < 14; k++) { const a = k / 14 * PI2; b.add(K.blob(k % 6, 1, 0.1), ['#a39a88', '#8d8473', '#b0a795'][k % 3], Math.sin(a) * 1.72, 0.08, Math.cos(a) * 1.72, 0, a, 0, 0.4, 0.17, 0.26); } g.add(b.mesh());
    const c = B({ ao: false, zfix: false }); const pr = [[0.02, 0.42], [0.5, 0.42], [1.0, 0.36], [1.32, 0.2], [1.42, 0.05], [1.36, -0.08], [1.1, -0.16], [0.02, -0.18]].map(p => new THREE.Vector2(p[0], p[1])).reverse();
    c.mat('none').add(new THREE.LatheGeometry(pr, 36), '#e8556a', 0, 0.3, 0).add(new THREE.TorusGeometry(1.4, 0.05, 8, 40), '#b5324a', 0, 0.36, 0, PI / 2, 0, 0).add(G.cone12, '#d8455c', 0, 0.3, 1.75, PI / 2, 0, 0, 0.34, 0.8, 0.14).add(G.cyl12, '#b5324a', 0, 0.3, 1.45, PI / 2, 0, 0, 0.2, 0.3, 0.13); const cush = new THREE.Group(); cush.add(c.mesh());
    const t = new THREE.Mesh(new THREE.CircleGeometry(1.0, 36), new THREE.MeshStandardMaterial({ map: ctex(256, 256, (q) => { q.fillStyle = '#e8556a'; q.fillRect(0, 0, 256, 256); q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `400 104px ${K.FONT}`; q.lineWidth = 16; q.lineJoin = 'round'; q.strokeStyle = '#7d1730'; q.strokeText('뿌웅', 128, 132); q.fillStyle = '#fff1c9'; q.fillText('뿌웅', 128, 132); }), roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); t.rotation.x = -PI / 2; t.position.y = 0.735; cush.add(t); g.add(cush); g.userData.noCol = true;
    const rg = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); rg.rotation.x = -PI / 2; g.add(rg); const ry = Math.atan2(-x, -z);
    K.place(g, x, z, ry); K.reserve(x, z, 2.6); K.cull(g, 130);
    const p = { id, name, x, z, sq: 0, sv: 0, g }; pads.push(p);
    K.anims.push((dt, tm) => { if (!g.visible) return; const k = (tm * 0.55 + x) % 1; rg.position.y = 0.4 + k * 1.5; rg.scale.setScalar(1 - k * 0.35); rg.material.opacity = 0.75 * (1 - k); p.sv += (-p.sq * 190 - p.sv * 9) * dt; p.sq += p.sv * dt; cush.scale.set(1 - p.sq * 0.25, 1 + p.sq, 1 - p.sq * 0.25); });
    K.talkSpots.push({ id: 'puung', name: '뿌웅 점프대', x, z, rr: 0.9, h: 1.9, pad: p });
  }
  function allPads(findSpot) {
    const S = { town: [-9, 43, '뭉탱이 마을'], park: [CX + 9.5, CZ - 14, '뭉탱이 성터'] };
    for (const id in S) { const [x, z, n] = S[id]; if (id === 'park') { pad(id, x, z, n); continue; } let q = null; for (const [a, c] of [[x, z], [9, 45], [-20, 44], [24, 44], [-42, 14], [44, 2]]) if (!q) q = findSpot(a, c, 1.9, { inTown: true, slope: 1.2 }); if (q) pad(id, q[0], q[1], n); }
    for (const R of K.REGIONS) { if (S[R.id]) continue; const m = R.mid || [0, 0], L = Math.hypot(m[0] - R.x, m[1] - R.z) || 1, ux = (m[0] - R.x) / L, uz = (m[1] - R.z) / L; let q = null; for (const d of [25, 28, 31, 22]) for (const s of [6, -6, 10, -10]) if (!q) q = findSpot(R.x + ux * d + uz * s, R.z + uz * d - ux * s, 2.1, { slope: 0.7, road: false, region: d < 28 ? R.id : undefined }); if (!q) for (let k = 0; k < 60 && !q; k++) { const a = k * 0.7, d = 22 + k * 0.25; q = findSpot(R.x + Math.cos(a) * d, R.z + Math.sin(a) * d, 2.1, { slope: 1.1, road: R.id === 'city' || R.id === 'station', arena: true }); } if (q) pad(R.id, q[0], q[1], R.name); else console.warn('pad', R.id); }
  }

  // ---------- 하늘: 뭉탱이 · 짤 구름 · 조각 빛기둥 ----------
  const sky = { have: 0, show: [0, 0, 0, 0, 0], g: null, x: 0, y: 64, z: -8, beams: {} };
  function buildSky() {
    const g = new THREE.Group(), KEYS = ['mungtaengi', 'smile', 'title', 'soul', 'cry'], N = 46, R = 8.2, parts = [], ghost = new THREE.MeshStandardMaterial({ color: '#9fc4ea', roughness: 0.5, emissive: '#5f8fc4', emissiveIntensity: 0.25, transparent: true, opacity: 0.3 });
    // 공 모양으로 뭉친 얼굴 60개를 다섯 조각으로 나눔
    for (let s = 0; s < 5; s++) {
      const L = [], c = V(0, 0, 0); for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, a = i * 2.39996, q = Math.sqrt(1 - y * y), az = ((a % PI2) + PI2) % PI2; if (Math.floor(az / PI2 * 5) !== s) continue; const r = R * (0.86 + 0.2 * K.hash(i, 5, 5)); L.push([Math.sin(a) * q * r, y * r * 0.92, Math.cos(a) * q * r, -Math.asin(y) * 0.8, a, (K.hash(i, 6, 5) - 0.5) * 0.9, 14.2 + 4 * K.hash(i, 7, 5)]); }
      const dir = V(Math.sin((s + 0.5) / 5 * PI2), 0.1, Math.cos((s + 0.5) / 5 * PI2)); c.copy(dir); const o = new THREE.Group(), hs = heads(KEYS[s], L, { shadow: false }); o.add(hs.g); const gh = new THREE.Group(); hs.im.forEach((m, i) => { if (i === 1) return; const q = new THREE.InstancedMesh(m.geometry, ghost, L.length); q.instanceMatrix = m.instanceMatrix; q.frustumCulled = false; gh.add(q); }); g.add(o, gh); parts.push({ o, gh, dir, hs });
    }
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#ffd98a', transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); gl.scale.setScalar(44); g.add(gl); g.userData.noCol = true; g.position.set(sky.x, sky.y, sky.z); K.scene.add(g); sky.g = g; sky.parts = parts;
    // 구름 글자
    const words = ['헉', 'ㅁㅌㅇ', '뿌웅', '유링게숭'], cl = []; words.forEach((w, i) => {
      const W = w.length > 1 ? 1024 : 512, H = 512, src = K.canvas(W, H), q = src.getContext('2d'); let fs = 400; q.font = `400 ${fs}px ${K.FONT}`; while (q.measureText(w).width > W * 0.8) { fs -= 10; q.font = `400 ${fs}px ${K.FONT}`; } q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#fff'; q.fillText(w, W / 2, H / 2); const d = q.getImageData(0, 0, W, H).data, out = K.canvas(W, H), c = out.getContext('2d'), R2 = K.rng(50 + i);
      for (const pass of [0, 1]) for (let k = 0; k < 2600; k++) { const x = R2() * W, y = R2() * H; if (!d[((y | 0) * W + (x | 0)) * 4 + 3]) continue; const r = 14 + R2() * 26, oy = pass ? -7 : 8, gr = c.createRadialGradient(x, y + oy, 0, x, y + oy, r), v = pass ? '255,255,255' : '176,192,214'; gr.addColorStop(0, `rgba(${v},.34)`); gr.addColorStop(1, `rgba(${v},0)`); c.fillStyle = gr; c.fillRect(x - r, y + oy - r, r * 2, r * 2); }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: K.texOf(out), transparent: true, opacity: 0.8, depthWrite: false, fog: false, side: THREE.DoubleSide })); m.scale.set(W / 512 * 78, 78, 1); m.renderOrder = -5; m.userData = { a: [0.35, 2.05, 3.7, 5.2][i], h: [112, 92, 124, 88][i], noCol: true }; K.scene.add(m); cl.push(m);
    });
    // 조각을 가진 보스 자리의 빛기둥
    const bg = new THREE.CylinderGeometry(1, 1.35, 1, 24, 1, true), bt = ctex(4, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    for (const R2 of K.REGIONS) { if (R2.id === 'town' || R2.id === 'park') continue; const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: bt, color: '#ffd35c', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.scale.set(1.5, 120, 1.5); m.position.set(R2.x, K.heightAt(R2.x, R2.z) + 59, R2.z); m.visible = false; m.userData.noCol = true; K.scene.add(m); sky.beams[R2.id] = { m, on: false }; }
    const day = new THREE.Color();
    K.anims.push((dt, t) => {
      g.rotation.y = t * 0.06; g.position.set(sky.x, sky.y + Math.sin(t * 0.5) * 0.8, sky.z);
      for (let s = 0; s < 5; s++) { const p = parts[s], w = s < sky.have ? 1 : 0; sky.show[s] += clamp(w - sky.show[s], -dt * 0.5, dt * 0.5); const k = sky.show[s], e = 1 - Math.pow(1 - k, 3); p.o.visible = k > 0.001; p.gh.visible = k < 0.999; const f = (1 - e) * 60 + 0.7 + Math.sin(t * 0.9 + s) * 0.35 * (sky.have < 5 ? 1 : 0.15) - (sky.have >= 5 ? 0.6 : 0); p.o.position.copy(p.dir).multiplyScalar(f); p.o.position.y -= (1 - e) * 46; p.gh.position.copy(p.dir).multiplyScalar(0.7); }
      ghost.opacity = 0.3 + 0.08 * Math.sin(t * 1.4); gl.material.opacity = (0.1 + sky.have * 0.03) * (0.6 + K.day.n);
      const n = K.day.n, kd = K.day.kd; day.setRGB(1, 1, 1).lerp(new THREE.Color('#ffb48a'), kd * 0.8).lerp(new THREE.Color('#2a3560'), n); for (const m of cl) { const a = m.userData.a + t * 0.0011; m.position.set(look.x * 0.6 + Math.sin(a) * 370, m.userData.h, look.z * 0.6 + Math.cos(a) * 370); m.lookAt(look.x, 12, look.z); m.material.color.copy(day); m.material.opacity = 0.82 - n * 0.35; }
      for (const id in sky.beams) { const b = sky.beams[id], d = Math.hypot(look.x - b.m.position.x, look.z - b.m.position.z), w = b.on ? sm(14, 40, d) * (0.22 + 0.06 * Math.sin(t * 2)) : 0; b.m.material.opacity += (w - b.m.material.opacity) * Math.min(1, dt * 3); b.m.visible = b.m.material.opacity > 0.004; const s = 1.1 + clamp(d / 90, 0, 2); b.m.scale.set(s, 120, s); }
    });
  }
  // 줍는 조각: 뭉친 얼굴 덩어리
  function chunk(n = 0) { const L = []; for (let i = 0; i < 7; i++) { const y = i === 6 ? 0 : 1 - (i + 0.5) / 6 * 2, a = i * 2.4, q = Math.sqrt(1 - y * y), r = i === 6 ? 0 : 0.42; L.push([Math.sin(a) * q * r, y * r, Math.cos(a) * q * r, 0, a, (i - 3) * 0.2, 1.35]); } return heads(['mungtaengi', 'smile', 'title', 'soul', 'cry'][n % 5], L).g; }

  function build(kit, findSpot) {
    K = kit; THREE = K.THREE; G = K.G; const R = K.BY_ID.park; CX = R.x; CZ = R.z; Y0 = K.heightAt(CX, CZ);
    const tag = (n, f) => { const n0 = K.scene.children.length; try { f(); } catch (e) { console.error('park', n, e); } for (let i = n0; i < K.scene.children.length; i++) { const u = K.scene.children[i].userData; if (!u.src) u.src = 'park:' + n; } };
    tag('floor', floor); tag('castle', castle); tag('gate', gate); tag('wheel', wheel); tag('drop', drop); tag('carousel', carousel); tag('coaster', coaster); tag('stage', stage); tag('flower', flowerFace); tag('pads', () => allPads(findSpot)); tag('details', details); tag('sky', buildSky);
  }
  // ---------- 뒤집힌 뭉탱이월드: 우글우글 튀어 다니는 뭉탱이 ----------
  const mob = { on: 0, k: 0, L: [], got: null };
  function mobTick(dt, px, pz, on) {
    if (!K) return; const N = K.quality.mobile ? 10 : 18; if (!mob.S) { if (!on) return; mob.S = ['mungtaengi', 'smile', 'title'].map((k, i) => { const n = Math.ceil((N - i) / 3), H = heads(k, Array.from({ length: n }, () => [0, -50, 0, 0, 0, 0, 0.001])); K.scene.add(H.g); return H; }); for (let i = 0; i < N; i++) mob.L.push({ x: 0, y: 0, z: 0, a: 0, v: 0, vy: 0, s: 0, r: 0, d: 0, live: 0 }); }
    mob.k += ((on ? 1 : 0) - mob.k) * Math.min(1, dt * 4); const vis = on || mob.k > 0.02; mob.S.forEach(h => { h.g.visible = vis; }); if (!vis) { mob.L.forEach(m => { m.live = 0; }); return; }
    mob.L.forEach((m, i) => {
      if (!m.live || Math.hypot(m.x - px, m.z - pz) > 27) { if (!on) return; const a = Math.random() * PI2, d = m.live ? 20 : 5 + Math.random() * 15; m.x = px + Math.cos(a) * d; m.z = pz + Math.sin(a) * d; m.a = Math.random() * PI2; m.v = 2.5 + Math.random() * 3; m.d = 2.4 + Math.random() * 2.6; m.y = Math.max(K.heightAt(m.x, m.z), 0) + 3 + Math.random() * 8; m.vy = 0; m.live = 1; m.s = 0.01; }
      m.s += (m.d - m.s) * Math.min(1, dt * 5); m.x += Math.sin(m.a) * m.v * dt; m.z += Math.cos(m.a) * m.v * dt; m.vy -= 17 * dt; m.y += m.vy * dt; m.r += m.v * dt * 0.9; const g = Math.max(K.heightAt(m.x, m.z), 0) + m.s * 0.25; if (m.y < g) { m.y = g; m.vy = 5.5 + (i % 4) * 0.9; if (K.blocked(m.x, m.z, 0.4)) m.a += PI; else m.a += (Math.random() - 0.5) * 0.9; }
      if (mob.got && m.s > 1 && Math.hypot(m.x - px, m.z - pz) < 1.5 && Math.abs(m.y - mob.py - 1) < 2.2) { mob.got(m); m.live = 0; m.s = 0.001; }
      const sq = m.y - g < 0.4 ? 0.86 + 0.35 * (m.y - g) : 1; void sq; mob.S[i % 3].set(Math.floor(i / 3), m.x, m.y, m.z, Math.sin(m.r) * 0.3, Math.atan2(px - m.x, pz - m.z) + Math.sin(m.r * 0.6) * 0.5, Math.cos(m.r * 0.8) * 0.4, m.s * mob.k + 0.001);
    }); mob.S.forEach(h => h.flush());
  }
  return { build, mob, mobTick, rides, pads, sky, look, head, heads, chunk, get center() { return [CX, CZ, Y0]; } };
})();

'use strict';
// =====================================================================
//  점프킹 탑: 2021년 추석, 케저씨가 오르다가 변화구 열한 번을 맞은 그 탑
//  벽마다 그날의 도네가 새겨져 있고, 발판은 송편 · 돌턱 · 널빤지 · 뭉탱이 머리
// =====================================================================
const Climb3D = (() => {
  const PI = Math.PI, PI2 = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  let K, THREE, G, ready = false;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), B = o => K.B(o);
  const plats = [], C = { x: 0, z: 0, y: 0, r: 3.0, top: 0, R: 8.6, sign: null };
  const RM = 4.55; // 발판 중심까지 거리
  const wallR = y => lerp(3.0, 2.55, clamp(y / 44, 0, 1));

  // 발판 위인지: 탑 중심에서 본 각도 · 거리로 계산
  function floor(x, z, y, g) {
    if (!ready) return g; const dx = x - C.x, dz = z - C.z, r = Math.hypot(dx, dz); if (r > 7.2 || r < 2.2) return g; const a = Math.atan2(dx, dz); let best = g;
    for (const p of plats) { if (p.y > y + 0.34 || p.y <= best) continue; if (r < p.r0 || r > p.r1) continue; let d = a - p.a; while (d > PI) d -= PI2; while (d < -PI) d += PI2; if (p.arc ? Math.abs(d) <= p.arc : Math.abs(d) * r <= p.w) best = p.y; }
    return best;
  }
  const zone = (x, z, R = C.R) => ready && Math.hypot(x - C.x, z - C.z) < R;
  // 지금 밟고 있는 발판 번호 (0 = 땅)
  function step(x, z, y) { let n = 0; if (!ready || Math.hypot(x - C.x, z - C.z) > 7.4) return 0; for (const p of plats) if (y > p.y - 0.4) n = Math.max(n, p.n); return n; }

  function plaque(n, text) {
    const w = 640, h = 330, c = K.canvas(w, h), t = K.texOf(c), q = c.getContext('2d'), draw = () => {
      q.clearRect(0, 0, w, h); q.fillStyle = '#6f4c2d'; q.fillRect(0, 0, w, h); const R = K.rng(n * 17); for (let k = 0; k < 150; k++) { q.fillStyle = `rgba(${R() < 0.5 ? '40,24,12' : '190,140,90'},${R() * 0.16})`; q.fillRect(0, R() * h, w, 1 + R() * 3); }
      q.strokeStyle = '#3d2715'; q.lineWidth = 14; q.strokeRect(7, 7, w - 14, h - 14); q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.font = `400 62px ${K.FONT}`; q.lineWidth = 9; q.strokeStyle = '#2a170a'; q.strokeText(`변화구 ${n}연속`, w / 2, 66); q.fillStyle = '#ffd25e'; q.fillText(`변화구 ${n}연속`, w / 2, 66);
      q.font = `400 47px ${K.FONT}`; const L = []; let s = ''; for (const wd of text.split(' ')) { if (q.measureText(s + ' ' + wd).width > w - 70) { L.push(s); s = wd; } else s = s ? s + ' ' + wd : wd; } L.push(s); L.forEach((l, i) => { const y = 200 + (i - (L.length - 1) / 2) * 58; q.lineWidth = 8; q.strokeText(l, w / 2, y); q.fillStyle = l.includes('뭉탱이월드') ? '#ffb3a6' : '#f7ead0'; q.fillText(l, w / 2, y); }); t.needsUpdate = true;
    }; draw(); K.redraws.push(draw); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.39), new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 })); m.receiveShadow = true; m.userData.noCol = true; return m;
  }

  function build(kit, findSpot) {
    K = kit; THREE = K.THREE; G = K.G; ready = false; plats.length = 0;
    let s = null; for (const [x, z] of [[24, -86], [-26, -88], [30, -74], [-30, -76]]) if (!s) s = findSpot(x, z, 8.4, { slope: 3.4, road: false }); if (!s) { console.warn('climb: no spot'); return; }
    const [x0, z0] = s; let y0 = 1e9, y1 = -1e9; for (let k = 0; k < 16; k++) for (const r of [3, 6]) { const h = K.heightAt(x0 + Math.cos(k) * r, z0 + Math.sin(k) * r); y0 = Math.min(y0, h); y1 = Math.max(y1, h); }
    Object.assign(C, { x: x0, z: z0, y: y1 }); const base = y1, dn = y0 - y1 - 0.6;
    const LN = (typeof DATA !== 'undefined' && DATA.story && DATA.story.curve11) || [], N = 11, aS = Math.atan2(-x0, -z0); // 마을 쪽에서 시작
    // ---- 몸통
    const g = new THREE.Group(), b = B({ zfix: false, crease: 44 }), R = K.rng(921), H = 47.2, stone = ['#a39a88', '#8d8473', '#b0a795', '#978e7c', '#9c9480'], cA = new THREE.Color('#7b7466'), cB = new THREE.Color('#b4ab98'), cM = new THREE.Color('#6b7d42'), cc = new THREE.Color();
    const col = (x, y, z) => cc.copy(cA).lerp(cB, clamp(0.25 + K.vnoise(x * 0.7 + 5, y * 0.45 + z * 0.7, 3) * 0.75, 0, 1)).lerp(cM, 0.75 * clamp(1 - y / 16, 0, 1) * K.vnoise(x * 0.9, y * 0.35 + z, 7));
    b.mat('stone').add(new THREE.CylinderGeometry(2.5, 3.0, H - dn, 32, 26), col, 0, (H + dn) / 2, 0);
    b.mat('rock'); for (let k = 0; k < 26; k++) { const a = k / 26 * PI2 + R() * 0.2, r = 3.15 + R() * 0.5, q = 0.35 + R() * 0.45; b.add(K.blob(k % 6, 2, 0.14), stone[k % 5], Math.sin(a) * r, dn * 0.4 + q * 0.2, Math.cos(a) * r, R(), R() * 6, 0, q, q * 0.7, q); }
    for (const y of [9.6, 20.6, 31.8, 42.4]) { b.mat('stone').add(new THREE.CylinderGeometry(wallR(y) + 0.2, wallR(y) + 0.12, 0.42, 32), '#b9b09d', 0, y, 0); for (let k = 0; k < 16; k++) { const a = k / 16 * PI2; b.add(G.box, k % 2 ? '#a69d8b' : '#948b79', Math.sin(a) * (wallR(y) + 0.1), y - 0.42, Math.cos(a) * (wallR(y) + 0.1), 0, a, 0, 0.42, 0.42, 0.3); } }
    // 튀어나온 돌 · 떨어져 나간 자리
    b.mat('rock'); for (let k = 0; k < 90; k++) { const y = 1 + R() * (H - 4), a = R() * PI2, r = wallR(y) - 0.02; b.add(K.blob(k % 6, 1, 0.08), stone[k % 5], Math.sin(a) * r, y, Math.cos(a) * r, 0, a, 0, 0.3 + R() * 0.32, 0.16 + R() * 0.12, 0.15 + R() * 0.08); }
    // ---- 발판 11개 + 꼭대기 고리
    const LOOK = ['song', 'slab', 'plank', 'head', 'song', 'slab', 'head', 'plank', 'song', 'slab', 'head'], SC = ['#f0ece0', '#c9dcae', '#ecc4c8', '#d9c7e6'], heads = []; let a = aS, y = 0;
    for (let n = 1; n <= N; n++) {
      if (n > 1) a += (n % 3 === 0 ? 1.12 : n % 3 === 1 ? 0.98 : 1.05) * (n >= 8 ? 1.06 : 1); y += n === 1 ? 2.7 : 3.1 + (n % 4) * 0.28 + n * 0.045;
      const sx = Math.sin(a), sz = Math.cos(a), kind = LOOK[n - 1], px = sx * RM, pz = sz * RM; let w = 1.5, r1 = 5.95;
      const M = (lx, ly, lz) => [px + Math.cos(a) * lx + sx * lz, y + ly, pz - sx * lx + sz * lz];
      if (kind === 'slab') {
        w = 1.62; b.mat('stone').add(G.box, col, ...M(0, -0.24, 0.02), 0, a, 0, 3.2, 0.46, 2.7); b.mat('rock'); for (let k = 0; k < 9; k++) b.add(K.blob(k % 6, 2, 0.12), stone[k % 5], ...M(-1.35 + (k % 5) * 0.68, -0.32 - (k > 4 ? 0.5 : 0), k > 4 ? 0.1 : 1.22), 0, a + k, 0, 0.5, 0.3, 0.46); for (const q of [-1, 1]) { b.mat('stone'); K.beam(b, '#8d8473', ...M(q * 0.95, -1.9, -1.75), ...M(q * 0.95, -0.35, 0.55), 0.42, 0.42); } b.mat('moss'); for (let k = 0; k < 4; k++) b.add(K.blob(k, 1, 0.1), '#6f8a3c', ...M(-1.2 + k * 0.8, -0.05, 1.05 - (k % 2) * 0.3), 0, k, 0, 0.42, 0.06, 0.24);
      } else if (kind === 'plank') {
        w = 1.7; for (let k = 0; k < 6; k++) b.mat('planks').add(G.box, ['#8a6440', '#7a5434', '#96704a'][k % 3], ...M(-1.42 + k * 0.57, -0.08 + (k % 2) * 0.015, 0.05 + (k % 3) * 0.05), 0.0, a, (k % 2 ? 1 : -1) * 0.012, 0.54, 0.13, 2.75); for (const q of [-1, 1]) { b.mat('bark').add(G.cyl8, '#5f4329', ...M(q * 1.15, -0.24, 0), PI / 2, 0, -a, 0.1, 2.9, 0.1); const p0 = M(q * 1.15, -2.1, -1.7), p1 = M(q * 1.15, -0.3, 0.75); K.beam(b, '#6b4a2e', ...p0, ...p1, 0.17, 0.17); b.mat('fabric').add(G.torus, '#d8c38f', ...M(q * 1.15, -0.24, 0.95), 0, a, 0, 0.14, 0.14, 0.5); }
      } else if (kind === 'song') {
        w = 1.62; const sg = typeof Village3D !== 'undefined' && Village3D.songG ? Village3D.songG() : G.sph; b.mat('skin').add(sg, SC[n % 4], ...M(0, -0.98, 0.05), 0, a, 0, 1.85, 1.08, 1.45); b.mat('stone'); for (const q of [-1, 1]) K.beam(b, '#8d8473', ...M(q * 0.5, -2.5, -1.75), ...M(q * 0.5, -1.25, 0.35), 0.44, 0.44); b.mat('fabric'); for (let k = 0; k < 9; k++) b.add(G.box, k % 2 ? '#4d6f2c' : '#5f8436', ...M(-1.5 + k * 0.38, -1.3, 0.2 + (k % 3) * 0.14), 0, a + k * 0.5, 0, 0.1, 0.03, 1.5); r1 = 5.75;
      } else { w = 1.5; r1 = 5.8; heads.push([a, y, n]); b.mat('stone'); for (const q of [-1, 1]) K.beam(b, '#8d8473', ...M(q * 0.4, -3.2, -1.75), ...M(q * 0.4, -2.2, -0.1), 0.42, 0.42); }
      plats.push({ n, a, y: base + y, r0: 2.6, r1, w });
      // 그날의 도네를 새긴 판자 (발판에 서면 바로 앞 벽)
      const pl = plaque(n, LN[n - 1] || '뭉탱이월드'), rr = wallR(y + 1.9) + 0.13; pl.position.set(sx * rr, y + 1.95, sz * rr); pl.rotation.y = a; g.add(pl); b.mat('wood').add(G.box, '#4a3120', sx * (rr - 0.09), y + 1.95, sz * (rr - 0.09), 0, a, 0, 2.86, 1.55, 0.14);
    }
    // 꼭대기: 뚫린 고리 바닥 (마지막 발판 위쪽이 비어 있음)
    a += 1.02; y += 3.9; const T0 = y, half = 2.36, cen = a + half; C.top = base + T0; // 고리의 가운데 각도
    plats.push({ n: N + 1, a: cen, y: base + T0, r0: 2.4, r1: 6.5, w: 99, arc: half });
    { const sh = new THREE.Shape(), r0 = 2.3, r1 = 6.5, n = 44; for (let k = 0; k <= n; k++) { const q = cen - half + k / n * half * 2, X = Math.sin(q) * r1, Z = -Math.cos(q) * r1; k ? sh.lineTo(X, Z) : sh.moveTo(X, Z); } for (let k = n; k >= 0; k--) { const q = cen - half + k / n * half * 2; sh.lineTo(Math.sin(q) * r0, -Math.cos(q) * r0); } const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.55, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 1 }); eg.rotateX(-PI / 2); b.mat('stone').addM(eg, col, K.mat4(0, T0 - 0.61, 0, 0, 0, 0, 1, 1, 1), null, 40);
      for (let k = 0; k <= 20; k++) { const q = cen - half + k / 20 * half * 2, sx = Math.sin(q), sz = Math.cos(q); b.mat('stone').add(G.box, k % 2 ? '#b0a795' : '#978e7c', sx * 6.35, T0 + (k % 2 ? 0.46 : 0.2), sz * 6.35, 0, q, 0, 1.3, k % 2 ? 0.92 : 0.4, 0.42); if (k % 2 === 0) K.beam(b, '#8d8473', sx * 2.4, T0 - 2.9, sz * 2.4, sx * 5.7, T0 - 0.5, sz * 5.7, 0.46, 0.5); } }
    b.mat('stone').add(G.cyl20, '#b0a795', 0, T0 + 0.7, 0, 0, 0, 0, 2.2, 1.5, 2.2).add(G.cyl20, '#978e7c', 0, T0 + 1.5, 0, 0, 0, 0, 2.45, 0.3, 2.45);
    // 깃발 · 꼭대기 표지
    g.add(b.mesh());
    // 뭉탱이 머리 발판 (진짜 버섯 머리를 밟음)
    heads.forEach(([ha, hy, n]) => { const h = Park3D.head(['mungtaengi', 'smile', 'mungtaengi'][n % 3], 5.6, { lite: true }); h.position.set(Math.sin(ha) * (RM + 0.05), hy - 1.62, Math.cos(ha) * (RM + 0.05)); h.rotation.y = ha; g.add(h); });
    // 왕관 쓴 뭉탱이
    const king = new THREE.Group(), kh = Park3D.head('title', 9.4, { big: true }); kh.position.y = 2.55; king.add(kh); if (K.crownGeo) { const cr = new THREE.Mesh(K.crownGeo(2.5), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.28, emissive: '#7a5200', emissiveIntensity: 0.25 })); cr.position.y = 5.0; cr.castShadow = true; king.add(cr); } king.position.set(0, T0 + 1.6, 0); king.rotation.y = aS; king.userData.noCol = true; g.add(king); K.anims.push((dt, t) => { if (g.visible) king.rotation.y = aS + Math.sin(t * 0.35) * 0.5; });
    // 창 불빛 · 담쟁이
    for (let k = 0; k < 9; k++) { const wy = 5 + k * 4.6, wa = aS + PI + k * 1.9, r = wallR(wy) + 0.03, m = new THREE.Mesh(G.plane, K.winMat); m.scale.set(0.5, 1.15, 1); m.position.set(Math.sin(wa) * r, wy, Math.cos(wa) * r); m.rotation.y = wa; m.userData.noCol = true; g.add(m); }
    if (!K.quality.mobile && K.Leaves) { const L = K.Leaves(), cl = []; for (let q = 0; q < 4; q++) for (let k = 0; k < 20; k++) { const yy = 0.3 + k * (0.7 + q * 0.16), aa = aS + 0.9 + q * 1.5 + Math.sin(k * 0.5 + q) * 0.22 + k * 0.03; cl.push([Math.sin(aa) * (wallR(yy) + 0.05), yy, Math.cos(aa) * (wallR(yy) + 0.05), 0.85 - k * 0.028]); } K.foliage(L, cl, { seed: 77, center: [0, 1, 0], q: 3, lo: '#3f5c26', hi: '#7a9a42', size: 0.36, n: 34, y0: 0, y1: 22 }); const m = new THREE.Mesh(L.geo(), K.LMAT); m.castShadow = m.receiveShadow = true; m.userData.noCol = true; g.add(m); }
    // 추석 보름달 등 (꼭대기 옆에 매달림)
    g.userData.noCol = true; K.place(g, x0, z0, 0, base); K.cull(g, 520); K.circle(x0, z0, 2.95); K.reserve(x0, z0, 8.2);
    // ---- 앞마당 표지판
    { const q = aS - 0.62, sx = x0 + Math.sin(q) * 7.4, sz = z0 + Math.cos(q) * 7.4, sg = new THREE.Group(), sb = B({ crease: 45 }); for (const e of [-1, 1]) sb.mat('bark').add(G.cyl8, '#6b4a2e', e * 1.6, 1.4, 0, 0, e, e * 0.03, 0.12, 3.0, 0.12); for (let k = 0; k < 3; k++) sb.mat('planks').add(G.box, ['#83593a', '#8f6640', '#7a5434'][k], 0, 1.35 + k * 0.46, 0, 0, 0, (k - 1) * 0.008, 3.5, 0.44, 0.1); sg.add(sb.mesh()); [['점프킹 탑', 2.9, 2.18, 92, '#ffe9a8'], ['꾹 눌렀다 떼면 높이 뛴다', 3.0, 1.74, 60, '#ffeec2'], ['떨어지면 나락', 2.0, 1.36, 58, '#ffb3a6']].forEach(([t, w, y, sz2, c]) => { const m = K.textPlane(t, w, { fg: c, stroke: '#2c1a0c', size: sz2, glow: 0.2 }); m.position.set(0, y, 0.058); sg.add(m); }); K.place(sg, sx, sz, aS, K.heightAt(sx, sz)); K.cull(sg, 130); K.obox(sx, sz, 3.5, 0.3, aS); C.sign = [sx, sz]; K.talkSpots.push({ id: 'jking', name: '점프킹 탑', x: sx + Math.sin(aS) * 0.6, z: sz + Math.cos(aS) * 0.6, rr: 1.0, h: 2.9 }); }
    ready = true;
  }
  return { build, floor, zone, step, plats, C, get ready() { return ready; } };
})();

'use strict';
// =====================================================================
//  뭉탱이 월드 3D — 케인 밈 배경 소품
//  (방송에서 나온 채팅·도네·짤을 마을과 각 지역 풍경으로 만든 것)
//  World3D.build() 안에서 Decor3D.build(kit) 로 불림
// =====================================================================
const Decor3D = (() => {
  let K, THREE, G;
  const placed = [];   // 놓인 자리 (확인용)
  const PI = Math.PI;
  const B = o => K.B(o);

  // ---------- 자리 찾기 ----------
  // 원하는 자리 근처를 나선으로 훑어서 길 · 건물 · 보스 결투장 · 비탈을 피함
  function fits(x, z, r, o = {}) {
    if (Math.abs(x) > K.HALF - 12 || Math.abs(z) > K.HALF - 12 || Math.hypot(Math.abs(x) - K.FACE.eyes[1][0], z - K.FACE.eyes[1][1]) < 27 + r || K.regionAt(x, z).id === 'park') return false;
    const h = K.heightAt(x, z);
    if (h < (o.minH != null ? o.minH : 0.6)) return false;
    let lo = h, hi = h;
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, ph = K.heightAt(px, pz);
      lo = Math.min(lo, ph); hi = Math.max(hi, ph);
      if (!o.road && K.roadAt(px, pz) > 0.02) return false;
    }
    if (hi - lo > (o.slope || 1.4)) return false;
    if (!o.road && K.roadAt(x, z) > 0.02) return false;
    if (K.nearRes(x, z, r)) return false;
    if (K.blocked(x, z, Math.min(r, 1.5))) return false;
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; if (K.blocked(x + Math.cos(a) * r * 0.75, z + Math.sin(a) * r * 0.75, r * 0.35)) return false; }
    if (!o.arena) for (const Rg of K.REGIONS) if (Rg.id !== 'town' && Rg.id !== 'park' && Math.hypot(x - Rg.x, z - Rg.z) < 21 + r) return false;
    if (o.region && K.regionAt(x, z).id !== o.region) return false;
    if (!o.inTown && Math.hypot(x, z) < 17 + r) return false;
    return true;
  }
  function findSpot(x, z, r, o = {}) {
    for (let k = 0; k < 90; k++) {
      const a = k * 2.399, d = k === 0 ? 0 : 1.2 + Math.sqrt(k) * 2.1;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (fits(px, pz, r, o)) return [px, pz];
    }
    return null;
  }
  const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  // 물체 로컬 x축을 따라 원 충돌체를 줄지어 놓음
  function wall(x, z, ry, len, r) {
    const n = Math.max(1, Math.round(len / (r * 1.6)));
    for (let k = 0; k <= n; k++) { const t = -len / 2 + len * k / n; K.circle(x + Math.cos(ry) * t, z - Math.sin(ry) * t, r); }
  }
  function put(obj, x, z, ry, r, far = 150, y = null) {
    K.place(obj, x, z, ry, y);
    K.reserve(x, z, r);
    K.cull(obj, far);
    return obj;
  }
  function label(text, width, o = {}) {
    return K.textPlane(text, width, Object.assign({ bg: 'rgba(30,22,14,.9)', fg: '#fff3d6', size: 60, glow: 0.35 }, o));
  }
  function canvasTex(w, h, draw) { const c = K.canvas(w, h); draw(c.getContext('2d'), w, h); return K.texOf(c); }
  function wrapText(g, text, maxW) {
    const words = text.split(' '), lines = [];
    let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    return lines;
  }

  // ---------- 마을: 케인 각도기 ----------
  // 3만원 이상 도네에 허리 숙여 인사하는 각도를 재는 거대 각도기
  function protractor(x, z, ry) {
    const g = new THREE.Group(), R = 3.1;
    g.add(B().add(G.box, '#a59e91', 0, 0.4, 0, 0, 0, 0, 7.4, 0.8, 1.7).add(G.box, '#c3bcae', 0, 0.86, 0, 0, 0, 0, 7.0, 0.12, 1.4)
      .add(G.box, '#8d8678', 0, 0.1, 0, 0, 0, 0, 7.8, 0.2, 2.1).mesh());
    const t = canvasTex(1024, 520, (c, W) => {
      const cx = 512, cy = 512, r = 500;
      c.fillStyle = 'rgba(214,240,255,.82)'; c.beginPath(); c.arc(cx, cy, r, PI, 0); c.closePath(); c.fill();
      c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(cx, cy, 120, PI, 0); c.closePath(); c.fill();
      c.strokeStyle = '#1b2a44'; c.lineWidth = 6; c.beginPath(); c.arc(cx, cy, r - 3, PI, 0); c.stroke();
      c.fillStyle = '#1b2a44'; c.font = `400 30px ${K.FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let d = 0; d <= 180; d++) {
        const a = PI + d / 180 * PI, L = d % 10 === 0 ? 46 : d % 5 === 0 ? 30 : 16;
        c.lineWidth = d % 10 === 0 ? 4 : 2;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); c.lineTo(cx + Math.cos(a) * (r - 6 - L), cy + Math.sin(a) * (r - 6 - L)); c.stroke();
        if (d % 10 === 0) {
          c.save(); c.translate(cx + Math.cos(a) * (r - 76), cy + Math.sin(a) * (r - 76)); c.rotate(a + PI / 2); c.fillText(String(d), 0, 0); c.restore();
          c.save(); c.translate(cx + Math.cos(a) * (r - 116), cy + Math.sin(a) * (r - 116)); c.rotate(a + PI / 2); c.font = `400 22px ${K.FONT}`; c.fillStyle = '#c92a2a'; c.fillText(String(180 - d), 0, 0); c.restore();
          c.fillStyle = '#1b2a44'; c.font = `400 30px ${K.FONT}`;
        }
      }
      c.fillStyle = '#c92a2a'; c.font = `400 64px ${K.FONT}`; c.fillText('케인 각도기', cx, cy - 250);
      c.fillStyle = '#1b2a44'; c.font = `400 30px ${K.FONT}`; c.fillText('3만원 이상 = 인사 각도 측정', cx, cy - 185);
      c.fillStyle = 'rgba(201,42,42,.25)'; c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, r - 130, PI * 1.5 - 0.06, PI * 1.5 + 0.06); c.closePath(); c.fill();
    });
    const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.04, roughness: 0.2, metalness: 0.05, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 });
    const H = R * 2 * 520 / 1024, y0 = 0.92;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, H), mat);
    plate.position.set(0, y0 + H / 2, 0); g.add(plate);
    const cyw = y0 + H * (8 / 520);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R * 500 / 512, 0.07, 6, 48, PI), new THREE.MeshStandardMaterial({ color: '#d9b44a', metalness: 0.6, roughness: 0.3 }));
    rim.position.set(0, cyw, 0); rim.castShadow = true; g.add(rim);
    // 바늘 (인사 각도를 오르내림)
    const pivot = new THREE.Group(); pivot.position.set(0, cyw, 0.06); g.add(pivot);
    const nd = B().add(G.box, '#c92a2a', R * 0.45, 0, 0, 0, 0, 0, R * 0.9, 0.09, 0.05).add(G.cone4, '#c92a2a', R * 0.93, 0, 0, 0, 0, -PI / 2, 0.12, 0.22, 0.05)
      .add(G.cyl12, '#2b2f38', 0, 0, 0, PI / 2, 0, 0, 0.16, 0.1, 0.16).mesh();
    pivot.add(nd);
    K.anims.push((dt, tm) => { pivot.rotation.z = PI / 2 + Math.sin(tm * 0.55) * 0.75 + Math.sin(tm * 1.7) * 0.05; });
    const lb = label('케인 각도기 · 큰 도네 인사 각도 측정소', 4.6, { size: 54 }); lb.position.set(0, 0.48, 0.87); g.add(lb);
    put(g, x, z, ry, 4.2);
    wall(x, z, ry, 7.0, 0.9);
  }

  // ---------- 마을: 민초는 문화다 아이스크림 수레 ----------
  function mintCart(x, z, ry) {
    const g = new THREE.Group();
    const b = B().add(G.box, '#9fe3c9', 0, 1.0, 0, 0, 0, 0, 2.4, 1.0, 1.3).add(G.box, '#5a3622', 0, 1.55, 0, 0, 0, 0, 2.5, 0.12, 1.4)
      .add(G.box, '#5a3622', 0, 0.75, 0.66, 0, 0, 0, 2.42, 0.14, 0.02).add(G.box, '#5a3622', 0, 1.2, 0.66, 0, 0, 0, 2.42, 0.08, 0.02);
    for (const sx of [-1, 1]) b.add(G.cyl20, '#2b2f38', sx * 0.85, 0.42, 0.7, PI / 2, 0, 0, 0.42, 0.12, 0.42).add(G.cyl12, '#c9cdd3', sx * 0.85, 0.42, 0.77, PI / 2, 0, 0, 0.12, 0.04, 0.12);
    b.add(G.box, '#c9cdd3', 1.45, 1.25, 0, 0, 0, 0.3, 0.6, 0.06, 0.06).add(G.cyl6, '#c9cdd3', -1.1, 1.6, -0.5, 0, 0, 0, 0.04, 2.6, 0.04)
      .add(G.box, '#5a3622', 0, 0.32, -0.4, 0, 0, 0, 0.12, 0.6, 0.12);
    // 줄무늬 파라솔
    const um = (cx, cy, cz) => (Math.floor((Math.atan2(cz + 0.5, cx + 1.1) + PI) / (PI / 5)) % 2 ? '#ffffff' : '#7ed9b8');
    b.addM(G.cone12, um, K.mat4(-1.1, 3.05, -0.5, 0, 0, 0, 1.7, 0.55, 1.7));
    // 거대 민초콘
    b.add(G.cone8, '#d7a25c', 0.45, 2.15, 0, PI, 0, 0, 0.42, 1.1, 0.42);
    for (let k = 0; k < 4; k++) b.add(G.box, '#b37f3e', 0.45, 2.0 + k * 0.18 - 0.2, 0, 0, k * 0.8, 0, 0.6 - k * 0.1, 0.03, 0.03);
    b.addM(K.blob(71, 1, 0.12), K.grad('#7fd7b5', '#c4f4e2', 2.6, 3.5), K.mat4(0.45, 3.0, 0, 0, 0, 0, 0.58, 0.52, 0.58));
    b.addM(K.blob(72, 1, 0.14), K.grad('#86dcbc', '#d2f8ea', 3.3, 3.9), K.mat4(0.45, 3.55, 0.02, 0, 0, 0, 0.42, 0.38, 0.42));
    for (let k = 0; k < 16; k++) {
      const a = k * 2.4, yy = 2.75 + (k % 6) * 0.15, rr = (yy > 3.3 ? 0.38 : 0.55) * Math.sqrt(1 - Math.pow((yy - (yy > 3.3 ? 3.55 : 3.0)) / 0.6, 2) * 0.6);
      b.add(G.box, '#3b2416', 0.45 + Math.cos(a) * rr, yy, Math.sin(a) * rr, k, k * 0.7, 0, 0.09, 0.05, 0.07);
    }
    g.add(b.mesh());
    const lb = label('민초는 문화다', 2.2, { bg: 'rgba(30,110,84,.94)', fg: '#ffffff', border: '#5a3622' }); lb.position.set(0, 1.0, 0.68); g.add(lb);
    for (const [sx, sz2] of [[1.9, 1.3], [-1.6, 1.5]]) {
      const st = B().add(G.cyl12, '#7ed9b8', 0, 0.62, 0, 0, 0, 0, 0.32, 0.1, 0.32).add(G.cyl6, '#c9cdd3', 0, 0.3, 0, 0, 0, 0, 0.05, 0.6, 0.05).add(G.cyl12, '#9aa3ab', 0, 0.03, 0, 0, 0, 0, 0.2, 0.05, 0.2).mesh();
      const [wx, wz] = local(x, z, ry, sx, sz2); st.position.set(sx, K.heightAt(wx, wz) - K.heightAt(x, z) - 0.02, sz2); g.add(st);
    }
    put(g, x, z, ry, 3.2);
    K.circle(x, z, 1.4);
  }

  // ---------- 마을: 케인TV 방송 세트 ----------
  function studio(x, z, ry) {
    const g = new THREE.Group();
    const b = B().add(G.box, '#2b2d36', 0, 0.15, 0, 0, 0, 0, 7.6, 0.3, 5.2).add(G.box, '#8b5cf6', 0, 0.31, 2.55, 0, 0, 0, 7.6, 0.06, 0.1)
      // 뒷벽
      .add(G.box, '#3b2f63', 0, 2.2, -2.4, 0, 0, 0, 7.4, 3.8, 0.2).add(G.box, '#2b2147', 0, 4.15, -2.4, 0, 0, 0, 7.6, 0.2, 0.3)
      // 책상
      .add(G.box, '#ece7de', 0, 1.12, -0.6, 0, 0, 0, 3.4, 0.08, 1.1).add(G.box, '#3a3d46', -1.6, 0.72, -0.6, 0, 0, 0, 0.08, 0.8, 1.0)
      .add(G.box, '#3a3d46', 1.6, 0.72, -0.6, 0, 0, 0, 0.08, 0.8, 1.0).add(G.box, '#3a3d46', 0, 0.9, -1.1, 0, 0, 0, 3.2, 0.4, 0.05)
      // 키보드 · 마우스 · 아케이드 스틱
      .add(G.box, '#1d1f25', -0.25, 1.19, -0.35, 0, 0, 0, 0.9, 0.05, 0.3).add(G.box, '#1d1f25', 0.5, 1.18, -0.35, 0, 0, 0, 0.12, 0.04, 0.18)
      .add(G.box, '#1d1f25', 1.15, 1.22, -0.45, 0, 0.2, 0, 0.6, 0.12, 0.35).add(G.cyl8, '#c9cdd3', 1.05, 1.36, -0.45, 0, 0, 0, 0.02, 0.2, 0.02)
      .add(G.sph, '#e03131', 1.05, 1.47, -0.45, 0, 0, 0, 0.07, 0.07, 0.07);
    for (let k = 0; k < 6; k++) b.add(G.cyl12, ['#e03131', '#ffd43b', '#4dabf7', '#69db7c', '#e03131', '#ffd43b'][k], 1.2 + (k % 3) * 0.1, 1.29, -0.52 + Math.floor(k / 3) * 0.12, 0, 0, 0, 0.035, 0.02, 0.035);
    // 모니터 3대 (받침)
    for (const mx of [-1.15, 0, 1.15]) b.add(G.box, '#1d1f25', mx, 1.95, -0.95, 0, mx * -0.25, 0, 1.12, 0.72, 0.06).add(G.box, '#1d1f25', mx, 1.42, -0.98, 0, 0, 0, 0.06, 0.4, 0.06)
      .add(G.box, '#1d1f25', mx, 1.18, -0.98, 0, 0, 0, 0.35, 0.03, 0.2);
    // 게이밍 의자
    b.add(G.box, '#1d1f25', 0, 0.85, 0.55, 0, 0, 0, 0.8, 0.14, 0.75).add(G.box, '#1d1f25', 0, 1.6, 0.95, -0.12, 0, 0, 0.78, 1.4, 0.14)
      .add(G.box, '#e03131', -0.27, 1.6, 1.03, -0.12, 0, 0, 0.12, 1.3, 0.02).add(G.box, '#e03131', 0.27, 1.6, 1.03, -0.12, 0, 0, 0.12, 1.3, 0.02)
      .add(G.box, '#1d1f25', 0, 2.42, 1.04, -0.12, 0, 0, 0.5, 0.3, 0.14).add(G.cyl8, '#55595f', 0, 0.55, 0.55, 0, 0, 0, 0.06, 0.5, 0.06);
    for (let k = 0; k < 5; k++) { const a = k / 5 * PI * 2; b.add(G.box, '#55595f', Math.cos(a) * 0.25, 0.35, 0.55 + Math.sin(a) * 0.25, 0, -a, 0, 0.5, 0.05, 0.06); }
    // 마이크 붐대
    b.add(G.cyl6, '#2b2f38', -1.5, 1.5, -0.9, 0, 0, 0, 0.03, 0.8, 0.03).add(G.cyl6, '#2b2f38', -1.2, 1.95, -0.6, 0.6, 0, -0.9, 0.025, 0.9, 0.025)
      .add(G.cyl12, '#3a3d46', -0.85, 1.85, -0.35, 0.4, 0, 0, 0.09, 0.28, 0.09);
    // 링라이트 스탠드
    b.add(G.cyl6, '#2b2f38', 2.6, 1.0, 0.7, 0, 0, 0, 0.04, 2.0, 0.04).add(G.cone4, '#2b2f38', 2.6, 0.12, 0.7, 0, 0, 0, 0.4, 0.24, 0.4);
    // 케인 등신대 자리 받침
    b.add(G.box, '#5a3622', -3.0, 0.36, 0.9, 0, 0, 0, 0.8, 0.12, 0.5);
    // 방음부스: 옆벽 + 흡음 스펀지 (피라미드 타일)
    for (const sx of [-1, 1]) {
      b.add(G.box, '#2b2147', sx * 3.72, 2.2, -1.1, 0, 0, 0, 0.16, 3.8, 2.7).add(G.box, '#3b2f63', sx * 3.72, 4.13, -1.1, 0, 0, 0, 0.24, 0.16, 2.8);
      for (let iz = 0; iz < 5; iz++) for (let iy = 0; iy < 7; iy++) {
        const tz = -2.15 + iz * 0.5, ty = 0.75 + iy * 0.48;
        b.add(G.box, '#26262e', sx * 3.62, ty, tz, 0, 0, 0, 0.04, 0.46, 0.48)
          .add(G.cone4, (iz + iy) % 2 ? '#30303a' : '#4b3a7a', sx * 3.52, ty, tz, 0, PI / 4, -sx * PI / 2, 0.3, 0.16, 0.3);
      }
    }
    // 뒷벽 위쪽 스펀지 띠
    for (let k = 0; k < 14; k++) b.add(G.cone4, k % 2 ? '#30303a' : '#4b3a7a', -3.25 + k * 0.5, 3.85, -2.24, PI / 2, PI / 4, 0, 0.3, 0.14, 0.3);
    // 누수: 에어컨 + 양동이 + 물웅덩이
    b.add(G.box, '#f1f3f5', 2.75, 3.38, -2.12, 0, 0, 0, 1.3, 0.42, 0.34).add(G.box, '#ced4da', 2.75, 3.2, -1.96, 0.35, 0, 0, 1.2, 0.05, 0.12);
    for (let k = 0; k < 4; k++) b.add(G.box, '#adb5bd', 2.75, 3.44 - k * 0.07, -1.945, 0, 0, 0, 1.1, 0.015, 0.01);
    b.add(G.cyl12, '#4dabf7', 2.75, 0.52, -1.75, 0, 0, 0, 0.26, 0.44, 0.26).add(G.cyl12, '#1c7ed6', 2.75, 0.75, -1.75, 0, 0, 0, 0.275, 0.03, 0.275)
      .add(G.torus, '#adb5bd', 2.75, 0.85, -1.75, 0, 0, 0, 0.2, 0.2, 0.4);
    // 지하실 뚜껑 (바닥)
    b.add(G.box, '#5c3b1e', -2.25, 0.315, 1.55, 0, 0, 0, 1.1, 0.03, 0.9).add(G.box, '#868e96', -2.25, 0.32, 1.55, 0, 0, 0, 1.16, 0.02, 0.06)
      .add(G.box, '#868e96', -2.25, 0.32, 1.2, 0, 0, 0, 1.16, 0.02, 0.06).add(G.box, '#868e96', -2.25, 0.32, 1.9, 0, 0, 0, 1.16, 0.02, 0.06)
      .add(G.torus, '#adb5bd', -1.95, 0.335, 1.55, PI / 2, 0, 0, 0.09, 0.09, 0.3);
    // 크리스스님: 맞아서 허리가 꺾인 등신대 (판지)
    const cg = new THREE.Group();
    cg.add(B().add(G.box, '#3b3f4a', -0.12, 0.45, 0, 0, 0, 0, 0.18, 0.9, 0.035).add(G.box, '#3b3f4a', 0.12, 0.45, 0, 0, 0, 0, 0.18, 0.9, 0.035)
      .add(G.box, '#8a6a44', 0, 0.45, -0.025, 0, 0, 0, 0.44, 0.92, 0.012).add(G.box, '#6b4a2b', 0, 0.02, 0.05, 0, 0, 0, 0.6, 0.04, 0.3).mesh());
    const up = new THREE.Group();
    up.add(B().add(G.box, '#c92a2a', 0, 0.38, 0, 0, 0, 0, 0.5, 0.75, 0.035).add(G.box, '#f1f3f5', 0, 0.5, 0.02, 0, 0, 0, 0.14, 0.5, 0.01)
      .add(G.box, '#c92a2a', -0.32, 0.4, 0, 0, 0, 0.25, 0.13, 0.62, 0.035).add(G.box, '#c92a2a', 0.32, 0.4, 0, 0, 0, -0.25, 0.13, 0.62, 0.035)
      .add(G.box, '#e8b98f', 0, 0.92, 0, 0, 0, 0, 0.26, 0.3, 0.035).add(G.box, '#dee2e6', 0, 1.1, 0, 0, 0, 0, 0.32, 0.14, 0.04)
      .add(G.box, '#8a6a44', 0, 0.55, -0.025, 0, 0, 0, 0.9, 1.15, 0.012).mesh());
    up.position.y = 0.9; up.rotation.x = 0.55; cg.add(up);
    cg.position.set(0.95, 0.3, 1.75); cg.rotation.y = 0.3; g.add(cg);
    const chris = { up, want: 0.55 };
    K.anims.push(dt => { up.rotation.x += (chris.want - up.rotation.x) * Math.min(1, dt * 6); });
    g.add(b.mesh());
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 8, 28), new THREE.MeshBasicMaterial({ color: '#fff6e0' }));
    ring.position.set(2.6, 2.1, 0.7); ring.rotation.y = 0.5; g.add(ring);
    // 모니터 화면: 짤 + 실시간 채팅창
    const scrKeys = ['pool:kegyeongho', 'gatpa', 'pool:mungmon'];
    [-1.15, 0, 1.15].forEach((mx, k) => {
      const zp = K.zzalPlane(scrKeys[k], 1.0, 0.6, { glow: 0.85, seed: k }); zp.position.set(mx, 1.95, -0.915); zp.rotation.y = mx * -0.25; g.add(zp);
    });
    const chat = chatPanel(); chat.position.set(2.0, 2.3, -2.28); g.add(chat);
    const back = K.zzalPlane('kehyeop', 2.6, 1.9, { glow: 0.45 }); back.position.set(-1.6, 2.45, -2.28); g.add(back);
    const onair = K.textPlane('ON AIR', 2.0, { bg: '#c92a2a', fg: '#fff', size: 80, glow: 1.0, border: '#ffc9c9' });
    onair.position.set(0, 4.75, -2.3); g.add(onair);
    K.anims.push((dt, tm) => { onair.material.emissiveIntensity = 0.65 + (Math.sin(tm * 3.1) > -0.2 ? 0.45 : 0); });
    const t2 = label('케인TV 방송 세트 · 오늘 방송 근본', 4.0, { bg: 'rgba(43,33,71,.95)', fg: '#e5dbff', size: 54 }); t2.position.set(0, 0.36, 2.62); t2.rotation.x = -0.9; g.add(t2);
    const st = K.zzalPlane('ending', 0.75, 1.5, { glow: 0.25, double: true }); st.position.set(-3.0, 1.2, 0.9); st.rotation.y = 0.4; g.add(st);
    // 이름표: 스틱틱님 · 의자자님 · 곰팡팡님 · 크리스스님 · 지하실 · 누수
    const tag = (text, w, px, py, pz, rx = 0, rot = 0, o = {}) => { const t = label(text, w, Object.assign({ bg: 'rgba(255,250,235,.96)', fg: '#3b2a14', size: 44, glow: 0.25 }, o)); t.position.set(px, py, pz); t.rotation.set(rx, rot, 0); g.add(t); return t; };
    tag('스틱틱님', 0.42, 1.15, 1.31, -0.24, -0.5);
    tag('의자자님', 0.5, 0, 2.0, 1.12, 0, 0, { bg: 'rgba(30,30,36,.95)', fg: '#ffd8a8' });
    tag('곰팡팡님', 0.42, -0.95, 1.2, -0.18, -0.7);
    tag('크리스스님ㅠㅠ', 0.62, 0.95, 0.75, 1.97, 0, 0.25);
    tag('지하실 (출입 금지)', 0.9, -2.25, 0.34, 1.55, -PI / 2, 0, { bg: 'rgba(40,30,20,.0)', fg: '#ffe8a3', size: 40 });
    tag('누수', 0.38, 2.75, 3.75, -1.94, 0, 0, { bg: 'rgba(25,113,194,.95)', fg: '#fff' });
    // 곰팡팡님: 책상 위 수상한 얼룩
    const stain = canvasTex(128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      for (let k = 0; k < 26; k++) { const a = k * 2.4, r = 6 + (k * 7) % 30; c.fillStyle = `rgba(${60 + k % 3 * 10},${78 + k % 5 * 6},${52},${0.18 + (k % 4) * 0.06})`; c.beginPath(); c.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.8, 10 + (k % 5) * 3, 0, 7); c.fill(); }
    });
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.5), new THREE.MeshStandardMaterial({ map: stain, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }));
    sm.rotation.x = -PI / 2; sm.position.set(-0.95, 1.165, -0.55); g.add(sm);
    // 누수: 물방울 + 웅덩이
    const pud = new THREE.Mesh(new THREE.CircleGeometry(0.75, 28), new THREE.MeshStandardMaterial({ color: '#5aa9e6', transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }));
    pud.rotation.x = -PI / 2; pud.scale.set(1.2, 0.8, 1); pud.position.set(2.6, 0.305, -1.4); g.add(pud);
    const drops = [0, 1, 2].map(k => { const d = new THREE.Mesh(G.sph, new THREE.MeshStandardMaterial({ color: '#a5d8ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 })); d.scale.set(0.035, 0.05, 0.035); g.add(d); return d; });
    K.anims.push((dt, tm) => drops.forEach((d, k) => { const u = ((tm * 0.55 + k / 3) % 1); d.position.set(2.75, 3.15 - u * u * 2.35, -1.75); }));
    put(g, x, z, ry, 5.0);
    wall(x, z, ry, 7.4, 0.5);
    const bx = x - Math.sin(ry) * 2.4, bz = z - Math.cos(ry) * 2.4;
    wall(bx, bz, ry, 7.2, 0.4);
    for (const sx of [-3.72, 3.72]) { const [wx, wz] = local(x, z, ry, sx, -1.1); wall(wx, wz, ry - PI / 2, 2.6, 0.3); }
    K.circle(x - Math.sin(ry) * 0.6, z - Math.cos(ry) * 0.6, 1.4);
    const [cx2, cz2] = local(x, z, ry, 0.95, 1.75); K.circle(cx2, cz2, 0.35);
    K.talkSpots.push({ id: 'booth', name: '방음부스', x, z, rr: 1.6, h: 4.4, chris });
  }
  function chatPanel() {
    const W = 256, H = 384, c = K.canvas(W, H), gx = c.getContext('2d'), t = K.texOf(c);
    const D = typeof DATA !== 'undefined' ? DATA : { nicks: ['뭉탱이러버'], chatIdle: ['ㅋㅋㅋㅋ'] };
    const cols = ['#ff8787', '#74c0fc', '#8ce99a', '#ffd43b', '#da77f2', '#ffa94d', '#63e6be'];
    const lines = [];
    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const push = () => lines.push([D.nicks[Math.floor(rnd() * D.nicks.length)], D.chatIdle[Math.floor(rnd() * D.chatIdle.length)], cols[Math.floor(rnd() * cols.length)]]);
    for (let k = 0; k < 11; k++) push();
    const draw = () => {
      gx.fillStyle = '#121218'; gx.fillRect(0, 0, W, H);
      gx.fillStyle = '#8b5cf6'; gx.fillRect(0, 0, W, 34);
      gx.fillStyle = '#fff'; gx.font = `400 20px ${K.FONT}`; gx.textBaseline = 'middle'; gx.fillText('채팅', 10, 18);
      gx.font = '700 17px "Noto Sans KR",sans-serif';
      let y = 54;
      for (const [n, m, cl] of lines.slice(-11)) {
        gx.fillStyle = cl; gx.fillText(n, 8, y);
        const nw = gx.measureText(n).width;
        gx.fillStyle = '#e9ecef'; gx.fillText(m.length > 12 ? m.slice(0, 12) + '…' : m, 14 + nw, y);
        y += 30;
      }
      t.needsUpdate = true;
    };
    draw();
    let acc = 0;
    K.anims.push(dt => { acc += dt; if (acc > 1.3) { acc = 0; push(); if (lines.length > 40) lines.splice(0, 20); draw(); } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.85), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.7, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    return m;
  }

  // ---------- 마을: ㅁㅌㅇ 정원 ----------
  function hedgeLetters(x, z, ry) {
    const hc = K.grad('#24642a', '#6fbf52', 0.2, 2.6, 0.09);
    const b = B().add(G.box, '#6b4a2b', 0, 0.12, 0, 0, 0, 0, 9.6, 0.24, 1.8).add(G.box, '#4a3121', 0, 0.26, 0, 0, 0, 0, 9.2, 0.06, 1.5);
    const bar = (cx, cy, w, h) => b.addM(K.blob(Math.round(cx * 31 + cy * 17) & 255, 0, 0.05, new THREE.BoxGeometry(1, 1, 1, 2, 2, 1)), hc, K.mat4(cx, cy, 0, 0, 0, 0, w, h, 0.75));
    const s = 0.55, H = 2.3, W = 2.1, y0 = 0.28;
    // ㅁ
    let ox = -3.0;
    bar(ox, y0 + H - s / 2, W, s); bar(ox, y0 + s / 2, W, s); bar(ox - W / 2 + s / 2, y0 + H / 2, s, H); bar(ox + W / 2 - s / 2, y0 + H / 2, s, H);
    // ㅌ
    ox = 0;
    bar(ox, y0 + H - s / 2, W, s); bar(ox + 0.1, y0 + H / 2, W - 0.2, s * 0.9); bar(ox, y0 + s / 2, W, s); bar(ox - W / 2 + s / 2, y0 + H / 2, s, H);
    // ㅇ
    b.addM(new THREE.TorusGeometry(0.85, 0.3, 8, 22), hc, K.mat4(3.0, y0 + H / 2, 0, 0, 0, 0, 1.08, 1.12, 1.25));
    const fc = ['#ff6b8a', '#ffd43b', '#ffffff', '#b197fc'];
    for (let k = 0; k < 26; k++) b.add(G.ico, fc[k % 4], -4.4 + k * 0.35, 0.36, (k % 2 ? 0.72 : -0.72), k, k, 0, 0.12, 0.1, 0.12);
    const g = new THREE.Group(); g.add(b.mesh());
    const lb = label('ㅁㅌㅇ 정원', 2.2, { bg: 'rgba(36,80,40,.94)', fg: '#ebfbee' }); lb.position.set(0, 0.55, 0.95); lb.rotation.x = -0.5; g.add(lb);
    put(g, x, z, ry, 5.2);
    wall(x, z, ry, 8.6, 0.7);
  }

  // ---------- 마을: 광장 가랜드 ----------
  function bunting() {
    const ring = K.lamps.filter(l => Math.abs(Math.hypot(l.x, l.z) - 15.5) < 0.4).sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
    if (ring.length < 3) return;
    const b = B({ ao: false });
    const top = K.heightAt(0, 0) + 3.55;
    let fi = 0; const lant = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const L = Math.hypot(c.x - a.x, c.z - a.z), sag = L * 0.09, N = 10;
      const P = t => [a.x + (c.x - a.x) * t, top - sag * 4 * t * (1 - t), a.z + (c.z - a.z) * t];
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      for (let k = 0; k < N; k++) {
        const p0 = P(k / N), p1 = P((k + 1) / N);
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], sl = Math.hypot(dx, dy, dz);
        b.addM(G.box, '#4a3b2e', new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(dx, dy, dz), new THREE.Vector3(0, 1, 0))
          .setPosition((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2).multiply(new THREE.Matrix4().makeScale(0.018, 0.018, sl)));
      }
      const nf = Math.max(2, Math.round(L / 1.9));
      for (let k = 0; k < nf; k++) { const p = P((k + 0.5) / nf); lant.push([p[0], p[1] - 0.36, p[2], fi++]); b.add(G.cyl6, '#3a2f28', p[0], p[1] - 0.08, p[2], 0, 0, 0, 0.012, 0.18, 0.012); }
    }
    // 추석 한지등 (밤에 켜짐)
    { const cv = K.canvas(256, 128), q = cv.getContext('2d'); q.fillStyle = '#f4e3bf'; q.fillRect(0, 0, 256, 128); q.fillStyle = '#c8474f'; q.fillRect(0, 0, 256, 30); q.fillStyle = '#3a5f9a'; q.fillRect(0, 98, 256, 30); q.strokeStyle = 'rgba(90,60,30,.22)'; q.lineWidth = 2; for (let y = 8; y < 128; y += 10) { q.beginPath(); q.moveTo(0, y); q.lineTo(256, y); q.stroke(); } q.fillStyle = '#2b211a'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `400 44px ${K.FONT}`; q.fillText('뭉', 64, 65); q.fillText('탱', 192, 65);
      const t = K.texOf(cv), lm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffcf8a', emissiveIntensity: 0.12, roughness: 0.85 }), g = new THREE.LatheGeometry([[0.001, -1], [0.55, -1], [0.86, -0.62], [1, 0], [0.86, 0.62], [0.55, 1], [0.001, 1]].map(v => new THREE.Vector2(v[0], v[1])), 16), im = new THREE.InstancedMesh(g, lm, lant.length); lant.forEach(([x, y, z, i], k) => im.setMatrixAt(k, K.mat4(x, y, z, 0, i * 1.3, 0, 0.17, 0.2, 0.17))); im.frustumCulled = false; im.userData.noCol = true; K.scene.add(im); K.anims.push(() => { lm.emissiveIntensity = 0.12 + K.day.n * 1.15; }); }
    const m = b.mesh(); m.castShadow = false;
    K.scene.add(m);
  }

  // ---------- 마을: 계약서 깠다구!! 두루마리 ----------
  function contractScroll(x, z, ry) {
    const g = new THREE.Group();
    const W = 2.4, H = 3.1, y0 = 0.9;
    g.add(B().add(G.box, '#7a5230', -W / 2 - 0.25, (y0 + H + 0.6) / 2, 0, 0, 0, 0, 0.16, y0 + H + 0.6, 0.16).add(G.box, '#7a5230', W / 2 + 0.25, (y0 + H + 0.6) / 2, 0, 0, 0, 0, 0.16, y0 + H + 0.6, 0.16)
      .add(G.cyl12, '#8a5a34', 0, y0 + H + 0.08, 0.05, 0, 0, PI / 2, 0.14, W + 0.4, 0.14).add(G.cyl12, '#8a5a34', 0, y0 - 0.08, 0.05, 0, 0, PI / 2, 0.14, W + 0.4, 0.14)
      .add(G.cyl12, '#d9b44a', -W / 2 - 0.22, y0 + H + 0.08, 0.05, 0, 0, PI / 2, 0.18, 0.08, 0.18).add(G.cyl12, '#d9b44a', W / 2 + 0.22, y0 + H + 0.08, 0.05, 0, 0, PI / 2, 0.18, 0.08, 0.18)
      .add(G.cyl12, '#d9b44a', -W / 2 - 0.22, y0 - 0.08, 0.05, 0, 0, PI / 2, 0.18, 0.08, 0.18).add(G.cyl12, '#d9b44a', W / 2 + 0.22, y0 - 0.08, 0.05, 0, 0, PI / 2, 0.18, 0.08, 0.18).mesh());
    const t = canvasTex(400, 520, (c, w, h) => {
      c.fillStyle = '#f6ecd2'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#b08a4a'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
      c.fillStyle = '#3a2a1a'; c.font = `400 54px ${K.FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('계 약 서', w / 2, 66);
      c.fillStyle = 'rgba(58,42,26,.55)';
      for (let k = 0; k < 9; k++) c.fillRect(44, 120 + k * 26, (k % 3 === 2 ? 180 : 312) - (k * 13 % 40), 9);
      c.font = '700 22px "Noto Sans KR",sans-serif'; c.fillStyle = '#3a2a1a'; c.textAlign = 'left';
      c.fillText('제1조  계약서는 꼼꼼히 읽는다', 44, 370); c.fillText('서명:  케인  (인)', 44, 410);
      c.save(); c.translate(282, 442); c.rotate(-0.18);
      c.strokeStyle = '#d6336c'; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 62, 0, PI * 2); c.stroke();
      c.fillStyle = '#d6336c'; c.font = `400 34px ${K.FONT}`; c.textAlign = 'center'; c.fillText('깠다구!!', 0, 4); c.restore();
    });
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    paper.position.set(0, y0 + H / 2, 0.05); g.add(paper);
    const lb = label('계약서 깠다구!! (진짜 읽었음)', 3.0, { bg: 'rgba(120,20,50,.92)', fg: '#fff0f6', size: 52 }); lb.position.set(0, y0 + H + 0.62, 0.12); g.add(lb);
    put(g, x, z, ry, 2.2);
    wall(x, z, ry, W + 0.6, 0.35);
  }

  // ---------- 마을: 여관 「잤어...」 위 Zzz ----------
  function innZzz() {
    const ix = 25, iz = -12, y = K.heightAt(ix, iz) + 8.2;
    const zs = [];
    for (let k = 0; k < 3; k++) {
      const c = K.textCanvas('Z', { size: 120, fg: '#e7f5ff', stroke: '#364fc7', pad: 10 });
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.texOf(c), transparent: true, depthWrite: false }));
      sp.position.set(ix, y, iz); K.scene.add(sp); zs.push(sp);
    }
    K.anims.push((dt, tm) => zs.forEach((s, k) => {
      const u = (tm * 0.25 + k / 3) % 1;
      s.position.set(ix + Math.sin(u * 6 + k) * 0.6 + u * 1.2, y + u * 3.2, iz - u * 0.8);
      s.scale.setScalar(0.5 + u * 1.1); s.material.opacity = Math.sin(u * PI);
    }));
  }

  // ---------- 길가 밈 표지판 ----------
  function signTex(type, text, gray) {
    return canvasTex(512, 512, (c, w, h) => {
      c.lineJoin = 'round';
      if (type === 'warn') {
        c.beginPath(); c.moveTo(256, 24); c.lineTo(490, 452); c.lineTo(22, 452); c.closePath();
        c.fillStyle = gray ? '#8d939b' : '#c92a2a'; c.fill();
        if (!gray) { c.beginPath(); c.moveTo(256, 92); c.lineTo(436, 420); c.lineTo(76, 420); c.closePath(); c.fillStyle = '#fff4c2'; c.fill(); }
      } else if (type === 'ban') {
        c.beginPath(); c.arc(256, 240, 222, 0, PI * 2); c.fillStyle = gray ? '#8d939b' : '#c92a2a'; c.fill();
        if (!gray) { c.beginPath(); c.arc(256, 240, 176, 0, PI * 2); c.fillStyle = '#ffffff'; c.fill(); }
      } else {
        c.fillStyle = gray ? '#8d939b' : '#1c5fb8'; c.beginPath(); c.moveTo(40, 120); c.lineTo(470, 120); c.lineTo(500, 256); c.lineTo(470, 392); c.lineTo(40, 392); c.closePath(); c.fill();
        if (!gray) { c.strokeStyle = '#fff'; c.lineWidth = 10; c.stroke(); }
      }
      if (gray) return;
      c.fillStyle = type === 'info' ? '#ffffff' : '#1b1b1f';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const fsz = type === 'info' ? 64 : 58;
      c.font = `400 ${fsz}px ${K.FONT}`;
      const lines = wrapText(c, text, type === 'warn' ? 250 : type === 'ban' ? 300 : 400);
      const cy = type === 'warn' ? 318 : type === 'ban' ? 240 : 256;
      lines.forEach((ln, k) => c.fillText(ln, 256, cy + (k - (lines.length - 1) / 2) * fsz * 1.08));
      if (type === 'ban') { c.strokeStyle = 'rgba(201,42,42,.85)'; c.lineWidth = 34; c.beginPath(); c.moveTo(256 - 128, 240 - 128); c.lineTo(256 + 128, 240 + 128); c.stroke(); }
    });
  }
  function roadSign(type, text, x, z, ry) {
    const g = new THREE.Group();
    const S = 1.7, top = 2.4;
    g.add(B().add(G.cyl8, '#9aa0a6', 0, (top + S / 2) / 2, -0.05, 0, 0, 0, 0.055, top + S / 2, 0.055).add(G.cyl8, '#6b7076', 0, 0.1, -0.05, 0, 0, 0, 0.14, 0.2, 0.14).mesh());
    const mk = (gray) => new THREE.MeshStandardMaterial({ map: signTex(type, text, gray), transparent: true, alphaTest: 0.3, roughness: 0.5, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 });
    const fm = mk(false); fm.emissiveMap = fm.map; fm.emissiveIntensity = 0.22;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(S, S), fm); f.position.set(0, top + S / 2, 0); g.add(f);
    const bk = new THREE.Mesh(new THREE.PlaneGeometry(S, S), mk(true)); bk.position.set(0, top + S / 2, -0.02); bk.rotation.y = PI; g.add(bk);
    K.place(g, x, z, ry); K.cull(g, 130);
    K.circle(x, z, 0.2); K.reserve(x, z, 1.2);
  }
  function roadSigns() {
    const plan = {
      forest: [['warn', '잣 낙하 주의'], ['ban', '도배 금지']],
      desert: [['warn', '코 주의 -3000원'], ['ban', '역사왜곡 금지']],
      snow: [['warn', '위기의식과 경각심'], ['info', '할아방탱이 집 →']],
      lab: [['warn', '실험맨 출몰'], ['ban', '컴까기 금지']],
      beach: [['warn', '라쿤 출몰 지갑 조심'], ['info', 'RVELO 여름 컬렉션 →']],
      swamp: [['warn', '장염 주의'], ['ban', '변화구 금지']],
      city: [['warn', '파산 주의'], ['info', '코코닭 은평구점 →']],
      station: [['warn', '무빙맨 출몰'], ['ban', '뭉탱이로 있지 마시오']],
    };
    for (const Rg of K.REGIONS) {
      const p = plan[Rg.id];
      if (!p || !Rg.mid) continue;
      const segs = [Rg.near ? [0, 0, Rg.near[0], Rg.near[1], 0.75] : [0, 0, Rg.mid[0], Rg.mid[1], 0.62], [Rg.mid[0], Rg.mid[1], Rg.x, Rg.z, 0.38]];
      segs.forEach(([ax, az, bx, bz, t], k) => {
        const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
        for (const side of [1, -1]) {
          let done = false;
          for (const tt of [t, t + 0.08, t - 0.08, t + 0.16]) {
            const x = ax + dx * tt + uz * 3.6 * side, z = az + dz * tt - ux * 3.6 * side;
            if (!fits(x, z, 0.6, { minH: 0.5 })) continue;
            roadSign(p[k][0], p[k][1], x, z, Math.atan2(-ux, -uz));
            done = true; break;
          }
          if (done) break;
        }
      });
    }
  }

  // ---------- 숲: 거대 잣송이 ----------
  function pinecones() {
    const F = K.BY_ID.forest, tx = F.x - 20, tz = F.z - 16;
    const b = B();
    const scale = K.grad('#4a2e17', '#b07a44', 0, 3.2, 0.1);
    const R = K.rng(321);
    let n = 0;
    for (let k = 0; k < 14 && n < 4; k++) {
      const a = R() * PI * 2, d = 6 + R() * 5, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
      if (!fits(x, z, 1.6, { region: 'forest' })) continue;
      const s = 0.9 + R() * 0.6, lying = n % 2 === 1;
      const y = K.heightAt(x, z);
      const base = new THREE.Matrix4().compose(new THREE.Vector3(x, y + (lying ? 0.75 * s : 0), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(lying ? PI / 2 - 0.2 : 0, R() * 6, lying ? 0.3 : 0)), new THREE.Vector3(s, s, s));
      const off = lying ? new THREE.Matrix4().makeTranslation(0, -1.5, 0) : new THREE.Matrix4();
      b.addM(new THREE.CylinderGeometry(0.35, 0.18, 3.0, 8), '#5a3a1e', base.clone().multiply(off).multiply(new THREE.Matrix4().makeTranslation(0, 1.5, 0)));
      for (let i = 0; i < 9; i++) {
        const yy = 0.15 + i * 0.33, rad = 0.95 * Math.pow(Math.sin(PI * (i + 0.6) / 9.6), 0.8) + 0.12;
        const m = 7 + (i % 2);
        for (let q = 0; q < m; q++) {
          const aa = q / m * PI * 2 + i * 0.4;
          b.addM(G.box, scale, base.clone().multiply(off).multiply(K.mat4(Math.cos(aa) * rad * 0.75, yy, Math.sin(aa) * rad * 0.75, 0, -aa, 0.55, rad * 0.62, 0.12, 0.42)));
        }
      }
      K.circle(x, z, 1.1 * s); K.reserve(x, z, 1.8 * s);
      n++;
    }
    if (!n) return;
    const m = b.mesh(); K.scene.add(m);
    const sg = new THREE.Group();
    const lb = label('춘잣 숲 명물: 거대 잣', 2.6, { bg: 'rgba(30,70,30,.92)', fg: '#d3f9d8', size: 54 });
    lb.position.y = 1.6; sg.add(lb);
    sg.add(B().add(G.box, '#7a5230', 0, 0.75, -0.05, 0, 0, 0, 0.14, 1.5, 0.1).mesh());
    const sp = findSpot(tx + 4, tz + 5, 0.8, { region: 'forest' });
    if (sp) put(sg, sp[0], sp[1], face(sp[0], sp[1], tx, tz) + PI, 1, 120);
  }

  // ---------- 사막: 마징가 코 로봇 석상 ----------
  function noseRobot(x, z, ry) {
    const g = new THREE.Group();
    const blue = '#3557a8', dark = '#262a3a', red = '#c92a2a', steel = '#b8bec8';
    const b = B().add(G.box, '#b9a27a', 0, 0.5, 0, 0, 0, 0, 5.2, 1.0, 4.2).add(G.box, '#a68f68', 0, 1.06, 0, 0, 0, 0, 4.8, 0.12, 3.8);
    for (const sx of [-1, 1]) {
      b.add(G.box, blue, sx * 0.85, 2.55, 0, 0, 0, 0, 0.95, 2.6, 1.05).add(G.box, steel, sx * 0.85, 2.7, 0.53, 0, 0, 0, 0.6, 0.6, 0.04)
        .add(G.box, blue, sx * 2.05, 6.0, 0, 0, 0, sx * -0.18, 0.75, 2.2, 0.8).add(G.sph, red, sx * 1.85, 7.25, 0, 0, 0, 0, 0.62, 0.55, 0.62);
    }
    b.add(G.box, red, 0, 4.1, 0, 0, 0, 0, 2.4, 0.6, 1.2).add(G.box, dark, 0, 5.6, 0, 0, 0, 0, 2.7, 2.5, 1.5)
      .add(G.box, '#ffd43b', 0, 4.55, 0.02, 0, 0, 0, 2.6, 0.3, 1.52)
      .add(G.box, red, -0.55, 6.15, 0.77, 0, 0, 0.55, 1.4, 0.38, 0.06).add(G.box, red, 0.55, 6.15, 0.77, 0, 0, -0.55, 1.4, 0.38, 0.06)
      .add(G.box, steel, 0, 7.1, 0, 0, 0, 0, 0.6, 0.5, 0.6);
    g.add(b.mesh());
    // 발 · 주먹 = 코
    const skin = '#e2ad8b', dk = '#5a2e22';
    for (const [px, py, pz, rx, s] of [[-0.85, 1.12, 0.2, 0, 0.5], [0.85, 1.12, 0.2, 0, 0.5], [-2.3, 4.75, -0.35, PI / 2, 0.42], [2.3, 4.75, -0.35, PI / 2, 0.42]]) {
      const n = new THREE.Mesh(K.noseGeo(skin, dk, s), K.MAT); n.position.set(px, py, pz); n.rotation.set(rx, 0, 0); n.castShadow = true; g.add(n);
    }
    // 머리 (천천히 두리번)
    const head = new THREE.Group(); head.position.set(0, 7.35, 0); g.add(head);
    head.add(B().add(G.box, steel, 0, 0.55, 0, 0, 0, 0, 1.3, 1.1, 1.1).add(G.box, dark, 0, 1.18, -0.05, 0, 0, 0, 1.4, 0.22, 1.2)
      .add(G.cone4, red, -0.82, 0.75, 0, 0, 0, 0.5, 0.18, 0.8, 0.3).add(G.cone4, red, 0.82, 0.75, 0, 0, 0, -0.5, 0.18, 0.8, 0.3)
      .add(G.box, '#ffd43b', 0, 1.42, 0.25, 0, 0, 0, 0.12, 0.35, 0.5).mesh());
    const fm = new THREE.MeshStandardMaterial({ map: K.faceTex('kodrip'), transparent: true, alphaTest: 0.2, roughness: 0.6, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 });
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), fm); fp.position.set(0, 0.55, 0.56); head.add(fp);
    K.anims.push((dt, tm) => { head.rotation.y = Math.sin(tm * 0.3) * 0.5; });
    const lb = label('마징가 코 · 은평구 수호 로봇', 3.6, { bg: 'rgba(60,40,20,.92)', fg: '#ffe8a3', size: 56 }); lb.position.set(0, 0.55, 2.13); g.add(lb);
    put(g, x, z, ry, 4.0);
    K.circle(x, z, 2.6);
  }

  // ---------- 설원: 얼음 조각상 + 썰매 ----------
  function iceSculpture(x, z, ry) {
    const g = new THREE.Group();
    const ice = new THREE.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.78, emissive: '#3b7bbf', emissiveIntensity: 0.15 });
    const ped = new THREE.Mesh(K.blob(81, 0, 0.06, new THREE.BoxGeometry(3.2, 1.4, 2.2, 2, 1, 2)), ice); ped.position.y = 0.7; ped.castShadow = true; g.add(ped);
    const t = K.faceTex('oldkane', 512);
    const fm = new THREE.MeshStandardMaterial({ map: t, color: '#bfe3ff', roughness: 0.1, metalness: 0.2, transparent: true, alphaTest: 0.2, opacity: 0.92, emissive: '#5fa8e8', emissiveIntensity: 0.25 });
    for (const side of [1, -1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(1.35, 40), fm); f.position.set(0, 2.95, side * 0.13); if (side < 0) f.rotation.y = PI; g.add(f); }
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.22, 40), ice); disc.rotation.x = PI / 2; disc.position.y = 2.95; g.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.12, 8, 40), ice); rim.position.y = 2.95; g.add(rim);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * PI * 2, cr = new THREE.Mesh(G.oct, ice);
      cr.position.set(Math.cos(a) * 1.55, 0.3, Math.sin(a) * 1.15); cr.scale.set(0.25, 0.6 + (k % 3) * 0.25, 0.25); cr.rotation.z = (k % 2 - 0.5) * 0.4; g.add(cr);
    }
    const lb = label('얼음 케인 조각상 (과거의 케인)', 3.4, { bg: 'rgba(30,60,110,.92)', fg: '#e7f5ff', size: 54 }); lb.position.set(0, 0.7, 1.13); g.add(lb);
    put(g, x, z, ry, 2.8);
    K.circle(x, z, 1.7);
  }
  function sleigh(x, z, ry) {
    const b = B();
    for (const sx of [-0.65, 0.65]) {
      b.add(G.box, '#c9a23a', sx, 0.08, 0, 0, 0, 0, 0.08, 0.08, 2.8).add(G.torus, '#c9a23a', sx, 0.38, 1.4, 0, PI / 2, 0, 0.3, 0.3, 0.6);
      for (const pz of [-0.9, 0, 0.9]) b.add(G.box, '#c9a23a', sx, 0.3, pz, 0, 0, 0, 0.06, 0.45, 0.06);
    }
    b.add(G.box, '#b02a37', 0, 0.75, -0.1, 0, 0, 0, 1.6, 0.6, 2.2).add(G.box, '#b02a37', 0, 1.25, -1.05, 0, 0, 0, 1.6, 1.0, 0.3)
      .add(G.box, '#ffd43b', 0, 1.08, -0.1, 0, 0, 0, 1.65, 0.08, 2.25).add(G.box, '#7a1d27', 0, 0.95, -0.55, 0, 0, 0, 1.4, 0.2, 0.7);
    const gifts = [['#4dabf7', '#ffd43b'], ['#69db7c', '#e03131'], ['#da77f2', '#ffffff'], ['#ffa94d', '#4dabf7']];
    gifts.forEach(([c1, c2], k) => {
      const gx = (k % 2 - 0.5) * 0.7, gz = 0.25 + Math.floor(k / 2) * 0.55, s = 0.42 + (k % 3) * 0.08, gy = 1.05 + s / 2;
      b.add(G.box, c1, gx, gy, gz, 0, k * 0.4, 0, s, s, s).add(G.box, c2, gx, gy, gz, 0, k * 0.4, 0, s + 0.02, s + 0.02, 0.08).add(G.box, c2, gx, gy, gz, 0, k * 0.4, 0, 0.08, s + 0.02, s + 0.02);
    });
    b.addM(K.blob(91, 1, 0.15), '#8a5a34', K.mat4(0.1, 1.55, -0.6, 0, 0, 0, 0.55, 0.62, 0.5));
    const g = new THREE.Group(); g.add(b.mesh());
    put(g, x, z, ry, 2.0);
    K.circle(x, z, 1.2);
  }

  // ---------- 연구소: 컴까기 실험장 ----------
  function compPile(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    const R = K.rng(505);
    const crt = (px, py, pz, rx, ryy, rz, s) => {
      b.addM(G.box, '#d8d2c4', K.mat4(px, py, pz, rx, ryy, rz, 1.0 * s, 0.8 * s, 0.9 * s));
      const m = K.mat4(px, py, pz, rx, ryy, rz, 1, 1, 1);
      b.addM(G.box, '#c9c2b2', m.clone().multiply(K.mat4(0, 0, -0.55 * s, 0, 0, 0, 0.7 * s, 0.6 * s, 0.4 * s)));
      b.addM(G.box, '#14161a', m.clone().multiply(K.mat4(0, 0.02 * s, 0.452 * s, 0, 0, 0, 0.8 * s, 0.6 * s, 0.02)));
      // 깨진 금
      for (let q = 0; q < 3; q++) b.addM(G.box, '#e9ecef', m.clone().multiply(K.mat4((R() - 0.5) * 0.3 * s, (R() - 0.5) * 0.25 * s, 0.465 * s, 0, 0, R() * PI, 0.5 * s, 0.015, 0.01)));
    };
    crt(0, 0.4, 0, 0, 0.2, 0, 1); crt(1.1, 0.38, 0.3, 0, -0.5, 0.08, 0.95); crt(-1.05, 0.36, 0.2, 0.1, 0.6, -0.1, 0.9);
    crt(0.4, 1.15, 0.1, 0.25, -0.2, 0.3, 0.85); crt(-0.5, 1.1, -0.1, -0.2, 0.4, -0.35, 0.8); crt(0.05, 1.8, 0, 0.6, 0.1, 0.15, 0.75);
    // 부서진 키보드 · 아케이드 스틱
    b.add(G.box, '#2b2f38', 1.6, 0.06, 1.2, 0, 0.5, 0, 1.0, 0.06, 0.35).add(G.box, '#2b2f38', 2.2, 0.1, 1.0, 0, 0.9, 0.3, 0.55, 0.06, 0.35);
    for (let k = 0; k < 7; k++) b.add(G.box, '#e9ecef', 1.3 + R() * 1.4, 0.04, 0.7 + R() * 1.1, 0, R() * 3, 0, 0.09, 0.05, 0.09);
    b.add(G.box, '#1d1f25', -1.7, 0.14, 1.2, 0, -0.4, 0, 0.8, 0.22, 0.45).add(G.cyl8, '#c9cdd3', -1.8, 0.4, 1.2, 0, 0, 0.5, 0.025, 0.4, 0.025)
      .add(G.sph, '#e03131', -1.9, 0.58, 1.2, 0, 0, 0, 0.09, 0.09, 0.09);
    g.add(b.mesh());
    const bd = new THREE.Group();
    bd.add(B().add(G.box, '#3a424a', -1.3, 1.2, 0, 0, 0, 0, 0.12, 2.4, 0.12).add(G.box, '#3a424a', 1.3, 1.2, 0, 0, 0, 0, 0.12, 2.4, 0.12)
      .add(G.box, '#23262d', 0, 2.0, -0.05, 0, 0, 0, 2.8, 1.7, 0.08).mesh());
    const zp = K.zzalPlane(K.poolKey(34), 2.5, 1.4, { glow: 0.5 }); zp.position.set(0, 2.0, 0.0); bd.add(zp);
    const lb = label('최고난이도 컴까기 실험장', 2.8, { bg: 'rgba(16,40,24,.95)', fg: '#8ce99a', size: 54 }); lb.position.set(0, 3.15, 0); bd.add(lb);
    bd.position.set(0, 0, -1.8); g.add(bd);
    g.scale.setScalar(1.5);
    put(g, x, z, ry, 4.0);
    K.circle(x, z, 1.8);
  }
  function teslaCoil(x, z) {
    const g = new THREE.Group();
    const b = B().add(G.cyl12, '#4a525a', 0, 0.25, 0, 0, 0, 0, 0.9, 0.5, 0.9).add(G.cyl12, '#2f363d', 0, 0.55, 0, 0, 0, 0, 0.7, 0.1, 0.7)
      .add(G.cyl12, '#b87333', 0, 2.0, 0, 0, 0, 0, 0.32, 2.8, 0.32);
    for (let k = 0; k < 12; k++) b.add(G.cyl12, '#d08c4a', 0, 0.75 + k * 0.22, 0, 0, 0, 0, 0.36, 0.05, 0.36);
    g.add(b.mesh());
    const tm = new THREE.MeshStandardMaterial({ color: '#c0c8d0', metalness: 0.8, roughness: 0.25, emissive: '#9b5de5', emissiveIntensity: 0.3 });
    const top = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.22, 10, 24), tm); top.rotation.x = PI / 2; top.position.y = 3.6; top.castShadow = true; g.add(top);
    // 번개 (지글지글)
    const N = 4, pts = new Float32Array(N * 8 * 6), lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const bolt = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#e5dbff', transparent: true, opacity: 0.95 }));
    bolt.frustumCulled = false; g.add(bolt);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#b197fc', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    glow.scale.set(3, 3, 1); glow.position.y = 3.6; g.add(glow);
    let acc = 0, s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    K.anims.push((dt, t) => {
      if (!g.visible) return;
      acc += dt; if (acc < 0.07) return; acc = 0;
      const on = rnd() < 0.7;
      bolt.visible = on; glow.material.opacity = on ? 0.9 : 0.35; tm.emissiveIntensity = on ? 0.9 : 0.25;
      if (!on) return;
      let o = 0;
      for (let n = 0; n < N; n++) {
        const a = rnd() * PI * 2, L = 1.2 + rnd() * 1.4;
        let px = Math.cos(a) * 0.9, py = 3.6, pz = Math.sin(a) * 0.9;
        for (let q = 0; q < 8; q++) {
          const nx = px + Math.cos(a) * L / 8 + (rnd() - 0.5) * 0.35, ny = py + (rnd() - 0.6) * 0.4, nz = pz + Math.sin(a) * L / 8 + (rnd() - 0.5) * 0.35;
          pts[o++] = px; pts[o++] = py; pts[o++] = pz; pts[o++] = nx; pts[o++] = ny; pts[o++] = nz;
          px = nx; py = ny; pz = nz;
        }
      }
      lg.attributes.position.needsUpdate = true;
    });
    put(g, x, z, 0, 1.6, 140);
    K.circle(x, z, 1.0);
  }

  // ---------- 해변: 라쿤 감시탑 · RVELO 옷걸이 ----------
  function lifeguard(x, z, ry) {
    const g = new THREE.Group();
    const wd = '#c8955a', wd2 = '#a8743f';
    const b = B();
    for (const [px, pz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) b.add(G.box, wd, px * 0.8, 1.6, pz * 0.8, pz * 0.12, 0, -px * 0.12, 0.16, 3.3, 0.16);
    b.add(G.box, wd2, 0, 3.2, 0, 0, 0, 0, 2.0, 0.14, 2.0).add(G.box, wd, 0, 3.75, -0.85, 0, 0, 0, 2.0, 1.0, 0.1).add(G.box, wd, -0.95, 3.6, 0, 0, 0, 0, 0.1, 0.7, 1.8)
      .add(G.box, wd, 0.95, 3.6, 0, 0, 0, 0, 0.1, 0.7, 1.8).add(G.box, '#e03131', 0, 3.75, 0.95, 0, 0, 0, 2.0, 0.5, 0.06);
    for (let k = 0; k < 6; k++) b.add(G.box, wd2, 0, 0.45 + k * 0.48, 1.25 + k * 0.05, -0.25, 0, 0, 0.9, 0.08, 0.3);
    b.add(G.box, wd2, -0.48, 1.6, 1.4, -0.25, 0, 0, 0.08, 3.4, 0.08).add(G.box, wd2, 0.48, 1.6, 1.4, -0.25, 0, 0, 0.08, 3.4, 0.08);
    b.add(G.cyl6, '#ddd', 0.8, 5.0, -0.8, 0, 0, 0, 0.04, 3.4, 0.04).add(G.box, '#e03131', 1.25, 6.3, -0.8, 0, 0, 0, 0.9, 0.6, 0.03)
      .add(G.box, '#ffffff', 1.25, 6.3, -0.78, 0, 0, 0, 0.5, 0.14, 0.03).add(G.box, '#ffffff', 1.25, 6.3, -0.78, 0, 0, 0, 0.14, 0.42, 0.03);
    const um = (cx, cy, cz) => (Math.floor((Math.atan2(cz, cx) + PI) / (PI / 4)) % 2 ? '#ffffff' : '#e03131');
    b.addM(G.cone8, um, K.mat4(0, 5.1, 0, 0, 0, 0, 1.6, 0.7, 1.6)).add(G.cyl6, '#ddd', 0, 4.4, 0, 0, 0, 0, 0.04, 1.4, 0.04);
    g.add(b.mesh());
    const fr = K.frame('raccoon', 1.0, 1.0, { frame: '#e03131' }); fr.position.set(0, 2.3, 0.85); g.add(fr);
    const lb = label('라쿤 감시탑 · 지갑 조심', 2.6, { bg: 'rgba(200,40,40,.92)', fg: '#fff', size: 54 }); lb.position.set(0, 4.35, 1.0); g.add(lb);
    put(g, x, z, ry, 2.4);
    K.circle(x, z, 1.3);
  }
  function rveloRack(x, z, ry) {
    const b = B();
    b.add(G.cyl8, '#c9cdd3', -1.6, 0.9, 0, 0, 0, 0, 0.04, 1.8, 0.04).add(G.cyl8, '#c9cdd3', 1.6, 0.9, 0, 0, 0, 0, 0.04, 1.8, 0.04)
      .add(G.cyl8, '#c9cdd3', 0, 1.8, 0, 0, 0, PI / 2, 0.035, 3.3, 0.035).add(G.box, '#c9cdd3', -1.6, 0.03, 0, 0, 0, 0, 0.1, 0.06, 0.8).add(G.box, '#c9cdd3', 1.6, 0.03, 0, 0, 0, 0, 0.1, 0.06, 0.8);
    const cols = ['#a9b8f0', '#b8c4f5', '#9aa9e8', '#ffffff', '#a9b8f0'];
    for (let k = 0; k < 5; k++) {
      const sx = -1.2 + k * 0.6, c = cols[k];
      b.add(G.box, c, sx, 1.25, 0, 0, 0.1 * (k % 2), 0, 0.5, 0.75, 0.1).add(G.box, c, sx - 0.3, 1.5, 0, 0, 0, 0.6, 0.18, 0.28, 0.1).add(G.box, c, sx + 0.3, 1.5, 0, 0, 0, -0.6, 0.18, 0.28, 0.1)
        .add(G.box, '#5c6bc0', sx, 1.32, 0.06, 0, 0.1 * (k % 2), 0, 0.34, 0.07, 0.01).add(G.torus, '#c9cdd3', sx, 1.75, 0, 0, 0, 0, 0.05, 0.05, 0.3);
    }
    const g = new THREE.Group(); g.add(b.mesh());
    const lb = label('RVELO 팝업 스토어 · 입으면 무빙맨 됨', 3.6, { bg: 'rgba(60,70,140,.92)', fg: '#ffffff', size: 50 }); lb.position.set(0, 2.35, 0); g.add(lb);
    const back = lb.clone(); back.rotation.y = PI; back.position.z = -0.01; g.add(back);
    put(g, x, z, ry, 2.2);
    wall(x, z, ry, 3.2, 0.3);
  }

  // ---------- 늪: 장염 대피소 ----------
  // 지누 + 누텔라: 화장실에서 굵은 관이 나와 대형 병으로 이어짐 (자리 비우면 채팅에 뜨는 "지누텔라 생성 중...")
  const JAR = [[0.001, 0], [0.8, 0], [0.92, 0.07], [0.97, 0.22], [0.97, 1.12], [0.93, 1.32], [0.8, 1.48], [0.72, 1.56], [0.72, 1.72]];
  const latheG = (P, n) => new THREE.LatheGeometry(P.map(q => new THREE.Vector2(q[0], q[1])), n);
  function jarLabel(w, h, small) {
    return canvasTex(w, h, (c, W, H) => {
      c.fillStyle = '#fbf6e9'; c.fillRect(0, 0, W, H); c.fillStyle = '#7a4a26'; c.fillRect(0, 0, W, H * 0.07); c.fillRect(0, H * 0.93, W, H * 0.07);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#c0301f'; c.font = `900 ${Math.round(H * (small ? 0.5 : 0.4))}px "Noto Sans KR", sans-serif`; c.fillText('지누텔라', W / 2, H * (small ? 0.5 : 0.4), W * 0.9);
      if (!small) { c.fillStyle = '#4c2c15'; c.font = `800 ${Math.round(H * 0.125)}px "Noto Sans KR", sans-serif`; c.fillText('장염 늪 직송 · 케저씨 자리 비움 산', W / 2, H * 0.74, W * 0.86); }
    });
  }
  function jinutella(x, z, ry) {
    const g = new THREE.Group(), y0 = K.heightAt(x, z), b = B({ crease: 42 }), V = (a, q, c) => new THREE.Vector3(a, q, c); K.pad(x, z, 3.5, 2.3, ry, y0, 3);
    const rr = (w, d, r) => { const s = new THREE.Shape(), a = w / 2, e = d / 2; s.moveTo(-a + r, -e); s.lineTo(a - r, -e); s.quadraticCurveTo(a, -e, a, -e + r); s.lineTo(a, e - r); s.quadraticCurveTo(a, e, a - r, e); s.lineTo(-a + r, e); s.quadraticCurveTo(-a, e, -a, e - r); s.lineTo(-a, -e + r); s.quadraticCurveTo(-a, -e, -a + r, -e); return s; };
    const slab = (w, d, h, r, bv = 0.03) => { const q = new THREE.ExtrudeGeometry(rr(w - bv * 2, d - bv * 2, r), { depth: h - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 3, curveSegments: 7 }); q.translate(0, 0, bv); q.rotateX(-PI / 2); return q; };
    // 늪 위에 깐 널빤지
    b.mat('wood'); for (const e of [-1.35, 1.35]) b.add(G.box, '#4d3825', 0, 0.02, e, 0, 0, 0, 6.3, 0.16, 0.18);
    b.mat('planks'); for (let k = 0; k < 13; k++) b.add(G.box, ['#7a5d40', '#6d5238', '#866748'][k % 3], -3.0 + k * 0.5, 0.14, Math.sin(k * 2.7) * 0.05, 0, Math.sin(k * 5.1) * 0.012, 0, 0.47, 0.09, 3.35);
    // 화장실
    const cx = -1.7, cz = -0.35, y1 = 0.19;
    b.mat('metal').add(slab(1.62, 1.62, 0.16, 0.1), '#565d66', cx, y1, cz).add(slab(1.42, 1.42, 2.2, 0.13), '#2f74c9', cx, y1 + 0.14, cz).add(slab(1.6, 1.6, 0.12, 0.15), '#f1efe6', cx, y1 + 2.32, cz).add(slab(1.3, 1.3, 0.14, 0.2, 0.06), '#e2dfd3', cx, y1 + 2.42, cz);
    for (const e of [-1, 1]) for (let k = 0; k < 5; k++) b.add(slab(0.05, 0.13, 1.75, 0.02, 0.01), '#2664b0', cx + e * 0.715, y1 + 0.32, cz - 0.46 + k * 0.23); // 옆면 골
    for (const e of [-1, 1]) { b.add(slab(0.08, 0.06, 2.06, 0.02, 0.012), '#24599c', cx + e * 0.53, y1 + 0.16, cz + 0.72); for (let k = 0; k < 4; k++) b.add(G.box, '#173a66', cx + e * 0.735, y1 + 2.18 - k * 0.055, cz, 0, 0, e * 0.4, 0.02, 0.025, 0.8); }
    b.add(G.box, '#24599c', cx, y1 + 2.2, cz + 0.72, 0, 0, 0, 1.14, 0.09, 0.08).mat('none').add(G.box, '#0d0b0c', cx, y1 + 1.18, cz + 0.706, 0, 0, 0, 0.98, 1.96, 0.012);
    b.add(latheG([[0.001, 0], [0.2, 0], [0.22, 0.05], [0.15, 0.2], [0.24, 0.38], [0.25, 0.43], [0.17, 0.43], [0.001, 0.36]], 22), '#e9ecef', cx, y1 + 0.2, cz + 0.72, 0, 0, 0, 1, 1, 0.12);
    // 관: 지붕 뒤로 나와 병 뚜껑으로
    const jx = 1.75, jz = -0.15, J = 1.12, top = y1 + 1.72 * J, P = new THREE.CatmullRomCurve3([V(cx + 0.35, y1 + 2.3, cz - 0.3), V(cx + 0.38, y1 + 2.95, cz - 0.3), V(cx + 0.95, y1 + 3.32, cz - 0.26), V(0.45, y1 + 3.3, -0.3), V(jx - 0.42, y1 + 3.2, jz - 0.04), V(jx, y1 + 2.78, jz), V(jx, top + 0.12, jz)]).getPoints(46);
    b.mat('metal').addM(K.tube(P, P.map(() => 0.17), 16), '#9aa3ab', K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
    for (const u of [2, 13, 25, 37, 45]) { const q = P[u], d = P[Math.min(46, u + 1)].clone().sub(P[u - 1]).normalize(), m = new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(0.225, 0.09, 0.225)); b.addM(G.cyl20, '#6c757d', m); for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; b.addM(G.cyl8, '#495057', new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(1, 1, 1)).multiply(K.mat4(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, 0, 0, 0, 0.018, 0.12, 0.018))); } }
    // 뚜껑 (세로 홈) · 받침
    b.mat('none').add(latheG([[0.7, 0], [0.79, 0], [0.83, 0.02], [0.83, 0.2], [0.8, 0.27], [0.7, 0.3], [0.001, 0.3]], 40), '#f7f5ee', jx, top - 0.12, jz, 0, 0, 0, J, 1, J); for (let k = 0; k < 40; k++) { const a = k / 40 * PI * 2; b.add(G.box, '#e3dfd2', jx + Math.sin(a) * 0.83 * J, top - 0.01, jz + Math.cos(a) * 0.83 * J, 0, a, 0, 0.05, 0.17, 0.03); }
    b.mat('metal').add(G.cyl20, '#565d66', jx, y1 + 0.02, jz, 0, 0, 0, 1.2, 0.1, 1.2);
    // 나온 병들 (나무 상자 위)
    const mini = latheG(JAR, 20), cap = latheG([[0.001, 0], [0.82, 0], [0.82, 0.2], [0.76, 0.26], [0.001, 0.26]], 20), J2 = [[-0.3, 0], [0.02, 0.05], [0.33, -0.02], [-0.14, 0.27], [0.19, 0.25]], kx = 0.1, kz = 1.0;
    b.mat('planks').add(G.box, '#a07a4e', kx, y1 + 0.24, kz, 0, 0.06, 0, 1.06, 0.4, 0.78); b.mat('wood'); for (const q of [0.1, 0.38]) b.add(G.box, '#7a5a38', kx + 0.024, y1 + q, kz + 0.395, 0, 0.06, 0, 1.1, 0.08, 0.04); for (const q of [-1, 1]) b.add(G.box, '#7a5a38', kx + q * 0.5, y1 + 0.24, kz + 0.4 - q * 0.03, 0, 0.06, 0, 0.09, 0.42, 0.045);
    J2.forEach(([dx, dz]) => b.mat('none').add(mini, '#5a3218', kx + dx, y1 + 0.44, kz - 0.12 + dz, 0, dx * 2, 0, 0.13, 0.15, 0.13).add(cap, '#f7f5ee', kx + dx, y1 + 0.44 + 0.24, kz - 0.12 + dz, 0, 0, 0, 0.13, 0.15, 0.13));
    g.add(b.mesh());
    const lt = jarLabel(256, 96, true), lm = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.7 }), lg = new THREE.CylinderGeometry(0.128, 0.128, 0.088, 14, 1, true, -1.15, 2.3); J2.forEach(([dx, dz]) => { const m = new THREE.Mesh(lg, lm); m.position.set(kx + dx, y1 + 0.55, kz - 0.12 + dz); m.rotation.y = dx * 0.4; g.add(m); });
    // 대형 병: 유리 + 차오르는 속
    const glass = new THREE.Mesh(latheG(JAR, 48), new THREE.MeshStandardMaterial({ color: '#e9dccb', transparent: true, opacity: 0.13, roughness: 0.16, metalness: 0, envMapIntensity: 0.5, depthWrite: false })); glass.scale.setScalar(J); glass.position.set(jx, y1 + 0.06, jz); glass.renderOrder = 3; g.add(glass);
    const cocoa = new THREE.MeshStandardMaterial({ color: '#4a2611', roughness: 0.32 }), body = latheG([[0.001, 0], [0.76, 0], [0.89, 0.07], [0.93, 0.22], [0.93, 1.0], [0.001, 1.0]], 44), sw = []; for (let k = 0; k <= 60; k++) { const a = k / 60 * PI * 2 * 2.6, r = 0.8 * (1 - k / 60) + 0.02; sw.push(V(Math.cos(a) * r, 0.02 + (k / 60) * 0.2, Math.sin(a) * r)); }
    const cg = K.tube(sw, sw.map((_, k) => 0.13 * (1 - k / 75)), 10); cg.computeVertexNormals(); const fill = new THREE.Mesh(body, cocoa), curl = new THREE.Mesh(cg, cocoa); fill.position.set(jx, y1 + 0.08, jz); fill.castShadow = true; g.add(fill, curl); curl.scale.set(J, J, J);
    const label2 = new THREE.Mesh(new THREE.CylinderGeometry(0.985 * J, 0.985 * J, 0.74, 40, 1, true, -1.2, 2.4), new THREE.MeshStandardMaterial({ map: jarLabel(1024, 330), roughness: 0.75 })); label2.position.set(jx, y1 + 0.82, jz); label2.castShadow = true; g.add(label2);
    const drop = []; for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(G.sph, cocoa); m.visible = false; g.add(m); drop.push(m); }
    // 문 (왼쪽 경첩) · 사용 중 표시
    const door = new THREE.Group(), db = B({ crease: 42 }), dg = new THREE.ExtrudeGeometry(rr(0.94, 1.9, 0.07), { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 5 }), dp = new THREE.ExtrudeGeometry(rr(0.7, 0.5, 0.06), { depth: 0.012, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 5 });
    db.mat('metal').add(dg, '#3a83dc', 0.48, 0.97, 0).add(dp, '#4a90e6', 0.48, 0.42, 0.045).add(G.box, '#e9ecef', 0.86, 0.98, 0.075, 0, 0, 0, 0.05, 0.2, 0.05); for (const q of [0.3, 0.97, 1.64]) db.add(G.cyl12, '#565d66', 0, q, 0.03, 0, 0, 0, 0.028, 0.14, 0.028);
    door.add(db.mesh()); const fr = K.frame('jangyeom', 0.56, 0.56, { frame: '#24599c', glow: 0.06 }); fr.position.set(0.48, 1.28, 0.115); fr.scale.setScalar(0.9); door.add(fr);
    const lk = new THREE.Mesh(G.cyl20, new THREE.MeshStandardMaterial({ color: '#40c057', emissive: '#40c057', emissiveIntensity: 0.7, roughness: 0.5 })); lk.rotation.x = PI / 2; lk.scale.set(0.045, 0.02, 0.045); lk.position.set(0.86, 1.16, 0.055); door.add(lk); door.position.set(cx - 0.48, y1 + 0.2, cz + 0.73); g.add(door);
    // 전광판
    const cv = K.canvas(768, 208), c2 = cv.getContext('2d'), tx = K.texOf(cv), st = { busy: false, k: 0, open: 0, fill: 0.62, sign: '', f: [Math.sin(ry), Math.cos(ry)], at: local(x, z, ry, cx, cz + 1.55), cam: [...local(x, z, ry, 2.5, 5.9), y0 + 2.5], look: [...local(x, z, ry, -0.15, 0), y0 + 1.75] };
    const draw = () => {
      const pc = Math.floor(st.k * 100), key = st.busy ? 'b' + pc : 'i'; if (key === st.sign) return; st.sign = key; c2.fillStyle = '#17120e'; c2.fillRect(0, 0, 768, 208); c2.strokeStyle = '#c08a4e'; c2.lineWidth = 8; c2.strokeRect(6, 6, 756, 196); c2.textAlign = 'center'; c2.textBaseline = 'middle';
      c2.fillStyle = st.busy ? '#ffd9a0' : '#ffe9c7'; c2.font = `900 78px "Noto Sans KR", sans-serif`; c2.fillText(st.busy ? '지누텔라 생성 중...' : '지누텔라 생성소', 384, 80, 700);
      if (st.busy) { c2.fillStyle = '#3a2a1c'; c2.fillRect(60, 138, 540, 34); c2.fillStyle = '#a4622f'; c2.fillRect(60, 138, 540 * st.k, 34); c2.fillStyle = '#ffd9a0'; c2.font = `900 40px ${K.FONT}`; c2.fillText(pc + '%', 668, 156); } else { c2.fillStyle = '#d8f5a2'; c2.font = `800 34px "Noto Sans KR", sans-serif`; c2.fillText('장염 대피소 · 그 스트레스가...', 384, 156, 690); }
      tx.needsUpdate = true;
    }; draw();
    const sb = B({ crease: 42 }); sb.mat('metal').add(G.box, '#3b3027', 0, 0, -0.05, 0, 0, 0, 2.12, 0.66, 0.08); for (const e of [-0.7, 0.7]) sb.add(G.box, '#565d66', e, -0.38, -0.05, 0, 0, 0, 0.07, 0.3, 0.06); const sg = new THREE.Group(); sg.add(sb.mesh()); const sp = basicPlane(tx, 2.04, 0.5525); sp.position.z = 0.002; sg.add(sp); sg.position.set(cx, y1 + 3.02, cz + 0.62); g.add(sg);
    K.anims.push((dt, t) => {
      if (st.busy) st.k = Math.min(0.99, st.k + dt / 4.4); const want = st.busy ? 0.62 + st.k * 0.33 : 0.62; st.fill += (want - st.fill) * Math.min(1, dt * 2); if (!g.visible) return; draw();
      door.rotation.y += (-st.open * 1.85 - door.rotation.y) * Math.min(1, dt * 7); lk.material.color.set(st.busy ? '#fa5252' : '#40c057'); lk.material.emissive.copy(lk.material.color);
      const H = 1.35 * st.fill; fill.scale.set(J, H * J, J); curl.position.set(jx, y1 + 0.08 + H * J - 0.03, jz); curl.rotation.y = st.busy ? t * 2.2 : 0.4;
      for (let k = 0; k < 3; k++) { const m = drop[k], u = (t * 1.5 + k / 3) % 1, y = lerpY(top - 0.05, y1 + 0.1 + H * J, u * u); m.visible = st.busy; m.position.set(jx, y, jz); m.scale.set(0.12, 0.17, 0.12); }
      const jig = st.busy ? Math.sin(t * 31) * 0.008 : 0; door.position.x = cx - 0.48 + jig; sg.rotation.z = jig * 1.5;
    });
    const [lx, lz] = local(x, z, ry, cx, cz + 1.5); glowAt(g, cx, y1 + 3.0, cz + 1.0, 2.2, lx, lz);
    put(g, x, z, ry, 3.2, 170, y0);
    for (const [ox, oz, r] of [[cx, cz, 0.86], [jx, jz, 1.18], [kx, kz, 0.56]]) { const [qx, qz] = local(x, z, ry, ox, oz); K.circle(qx, qz, r); }
    const [tx2, tz2] = local(x, z, ry, cx, cz + 1.0); K.talkSpots.push({ id: 'jinu', name: '지누텔라 생성소', x: tx2, z: tz2, rr: 0.7, h: 3.1, jinu: st });
  }
  const lerpY = (a, b, t) => a + (b - a) * t;

  // ---------- 은평구: 은평구의 용 · 코코닭 다리 · 자동차 ----------
  function jadeDragon(x, z, ry) {
    const g = new THREE.Group();
    const b = B().add(G.cyl20, '#9c9384', 0, 0.4, 0, 0, 0, 0, 2.6, 0.8, 2.6).add(G.cyl20, '#b8b1a3', 0, 0.86, 0, 0, 0, 0, 2.4, 0.12, 2.4)
      .add(G.cyl12, '#7d7466', 0, 2.6, 0, 0, 0, 0, 0.35, 3.6, 0.35);
    const jade = K.grad('#1f7a4d', '#8fe0b8', 1, 7, 0.08), N = 34;
    let last = null;
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = u * PI * 4.2, r = 1.35 - u * 0.35, y = 1.0 + u * 5.2;
      const p = [Math.cos(a) * r, y + Math.sin(u * 18) * 0.12, Math.sin(a) * r];
      const th = 0.16 + Math.sin(PI * Math.min(1, u * 1.25)) * 0.32 + (u > 0.9 ? 0.1 : 0);
      b.addM(G.sph, jade, K.mat4(p[0], p[1], p[2], 0, -a, 0, th, th, th));
      if (i % 3 === 0 && i > 2 && i < N - 2) b.add(G.cone4, '#e8c547', p[0], p[1] + th * 0.9, p[2], 0, -a, 0, 0.08, 0.28, 0.08);
      last = [p, a];
    }
    // 머리
    const [hp, ha] = last;
    const hm = K.mat4(hp[0], hp[1] + 0.2, hp[2], 0, -ha - PI / 2, 0, 1, 1, 1);
    const add = (geo, col, m) => b.addM(geo, col, hm.clone().multiply(m));
    add(G.box, '#2a9d64', K.mat4(0, 0, 0.35, 0, 0, 0, 0.62, 0.48, 1.0));
    add(G.box, '#53c08a', K.mat4(0, -0.18, 0.75, 0.15, 0, 0, 0.5, 0.2, 0.6));
    add(G.sph, '#e03131', K.mat4(0.22, 0.14, 0.62, 0, 0, 0, 0.07, 0.07, 0.07));
    add(G.sph, '#e03131', K.mat4(-0.22, 0.14, 0.62, 0, 0, 0, 0.07, 0.07, 0.07));
    add(G.cone4, '#e8c547', K.mat4(0.18, 0.45, 0.05, -0.6, 0, 0.2, 0.07, 0.6, 0.07));
    add(G.cone4, '#e8c547', K.mat4(-0.18, 0.45, 0.05, -0.6, 0, -0.2, 0.07, 0.6, 0.07));
    add(G.cyl5, '#e8c547', K.mat4(0.3, -0.1, 0.85, 0.3, 0, -1.1, 0.02, 0.9, 0.02));
    add(G.cyl5, '#e8c547', K.mat4(-0.3, -0.1, 0.85, 0.3, 0, 1.1, 0.02, 0.9, 0.02));
    add(G.sph, '#fff3bf', K.mat4(0, -0.05, 1.45, 0, 0, 0, 0.18, 0.18, 0.18));
    g.add(b.mesh());
    const lb = label('은평구의 용', 2.4, { bg: 'rgba(20,80,50,.94)', fg: '#d3f9d8', size: 62, border: '#e8c547' }); lb.position.set(0, 0.42, 2.62); g.add(lb);
    put(g, x, z, ry, 3.2);
    K.circle(x, z, 2.7);
  }
  function drumstick(x, z, ry) {
    const b = B().add(G.box, '#9c9384', 0, 0.5, 0, 0, 0, 0, 2.2, 1.0, 2.2).add(G.box, '#b8b1a3', 0, 1.05, 0, 0, 0, 0, 2.0, 0.1, 2.0)
      .add(G.cyl12, '#f3ead8', 0, 2.0, 0, 0, 0, -0.45, 0.2, 2.0, 0.2).add(G.sph, '#f3ead8', -0.5, 1.25, -0.08, 0, 0, 0, 0.22, 0.22, 0.22)
      .add(G.sph, '#f3ead8', -0.38, 1.3, 0.16, 0, 0, 0, 0.22, 0.22, 0.22);
    b.addM(K.blob(61, 1, 0.12), K.grad('#8a4a1c', '#e09a4a', 2.2, 4.2, 0.1), K.mat4(0.55, 3.25, 0, 0, 0, -0.45, 0.85, 1.35, 0.85));
    const g = new THREE.Group(); g.add(b.mesh());
    const lb = label('코코닭 치킨 원조 다리', 2.4, { bg: 'rgba(15,15,20,.92)', fg: '#ffe066', size: 54 }); lb.position.set(0, 0.55, 1.12); g.add(lb);
    put(g, x, z, ry, 2.0);
    K.circle(x, z, 1.3);
  }
  function parkedCars() {
    const C = K.BY_ID.city, R = K.rng(919);
    const b = B();
    const cols = ['#e03131', '#f8f9fa', '#343a40', '#4dabf7', '#ffd43b', '#868e96', '#1c7ed6'];
    let n = 0;
    for (let k = 0; k < 80 && n < 9; k++) {
      const x = C.x + (R() - 0.5) * 86, z = C.z + (R() - 0.5) * 86;
      if (!fits(x, z, 2.4, { road: true, region: 'city' })) continue;
      // 비탈에 세우면 차가 땅에 파묻힘: 네 바퀴 자리 높이가 거의 같은 곳만
      const hs = [[-1, -2.1], [1, -2.1], [-1, 2.1], [1, 2.1], [0, 0]].map(([a, b]) => K.heightAt(x + a, z + b));
      if (Math.max(...hs) - Math.min(...hs) > 0.12) continue;
      const ry = R() < 0.5 ? 0 : PI / 2, c = cols[n % cols.length], y = K.heightAt(x, z);
      City3D.car(b, K.mat4(x, y, z, 0, ry, 0, 1, 1, 1), c);
      const cx = Math.sin(ry), cz = Math.cos(ry);
      K.circle(x + cx * 1.2, z + cz * 1.2, 1.0); K.circle(x - cx * 1.2, z - cz * 1.2, 1.0); K.reserve(x, z, 2.6);
      n++;
    }
    if (n) K.scene.add(b.mesh());
  }

  // ---------- 동인천역: 1호선 전동차 · 묶음배송 상자 ----------
  function train() {
    const S = K.BY_ID.station, tz = S.z + 24, y = K.heightAt(S.x, S.z + 24) + 0.25;
    const g = new THREE.Group();
    const b = B();
    for (const cx of [-9.4, 9.4]) {
      b.add(G.box, '#dfe3e8', cx, 2.0, 0, 0, 0, 0, 18.4, 3.0, 2.9).add(G.box, '#1e5bc6', cx, 1.25, 0, 0, 0, 0, 18.45, 0.35, 2.95)
        .add(G.box, '#9aa0a6', cx, 3.55, 0, 0, 0, 0, 18.2, 0.12, 2.6).add(G.box, '#c9cdd3', cx - 4, 3.75, 0, 0, 0, 0, 2.4, 0.35, 1.6).add(G.box, '#c9cdd3', cx + 4, 3.75, 0, 0, 0, 0, 2.4, 0.35, 1.6);
      for (const bx of [-6.5, 6.5]) b.add(G.box, '#2b2f38', cx + bx, 0.55, 0, 0, 0, 0, 2.6, 0.5, 2.2);
      for (const dx of [-6, -2, 2, 6]) for (const sd of [-1, 1]) b.add(G.box, '#9aa0a6', cx + dx, 1.85, sd * 1.46, 0, 0, 0, 1.3, 2.3, 0.02);
    }
    b.add(G.box, '#2b2f38', 0, 2.0, 0, 0, 0, 0, 0.6, 2.4, 2.4);
    for (const ex of [-18.65, 18.65]) b.add(G.box, '#1e5bc6', ex, 2.0, 0, 0, 0, 0, 0.12, 3.0, 2.9).add(G.box, '#fff3bf', ex + Math.sign(ex) * 0.07, 1.0, 0.9, 0, 0, 0, 0.04, 0.25, 0.4)
      .add(G.box, '#fff3bf', ex + Math.sign(ex) * 0.07, 1.0, -0.9, 0, 0, 0, 0.04, 0.25, 0.4);
    g.add(b.mesh());
    const wb = B({ ao: false, jitter: false });
    for (const cx of [-9.4, 9.4]) for (const wx of [-8, -4, 0, 4, 8]) for (const sd of [-1, 1]) wb.add(G.box, '#ffffff', cx + wx, 2.35, sd * 1.46, 0, 0, 0, 1.9, 0.9, 0.04);
    for (const ex of [-18.7, 18.7]) wb.add(G.box, '#ffffff', ex, 2.5, 0, 0, 0, 0, 0.04, 0.9, 2.2);
    g.add(new THREE.Mesh(wb.geo(), K.winMat));
    for (const sd of [-1, 1]) {
      const tp = K.textPlane('1호선  동인천 ↔ 뭉탱이월드', 7.5, { fg: '#1e3a8a', bg: 'rgba(255,255,255,.95)', size: 60, glow: 0.3 });
      tp.position.set(-9.4, 3.05, sd * 1.48); if (sd < 0) tp.rotation.y = PI; g.add(tp);
    }
    g.position.set(S.x, y, tz);
    K.scene.add(g); K.cull(g, 180);
    for (let x = -18; x <= 18; x += 2.6) K.circle(S.x + x, tz, 1.5);
  }
  function parcelStack(x, z, ry) {
    const b = B();
    const R = K.rng(77);
    const stack = [[0, 0, 0, 1.0], [1.05, 0, 0.1, 0.9], [0.5, 0.95, 0.05, 0.85], [-0.9, 0, -0.2, 0.8], [-0.4, 0.8, -0.15, 0.7], [0.3, 1.7, 0, 0.6]];
    for (const [px, py, pz, s] of stack) {
      const y = py + s * 0.45, r = (R() - 0.5) * 0.3;
      b.add(G.box, '#c69c6d', px, y, pz, 0, r, 0, s, s * 0.9, s * 0.95).add(G.box, '#e9d8a6', px, y + s * 0.451, pz, 0, r, 0, s * 0.2, 0.005, s * 0.96)
        .add(G.box, '#e9d8a6', px, y, pz + s * 0.476 * Math.cos(r), 0, r, 0, s * 0.2, s * 0.9, 0.005);
    }
    const g = new THREE.Group(); g.add(b.mesh());
    const lb = label('묶음배송', 1.4, { bg: 'rgba(250,240,210,.95)', fg: '#5a3622', size: 60 }); lb.position.set(0, 0.5, 0.49); g.add(lb);
    put(g, x, z, ry, 1.8);
    K.circle(x, z, 1.2);
  }

  // ---------- 하늘: 광고 뿅 비행선 ----------
  function blimp() {
    const g = new THREE.Group();
    const b = B().add(G.sph16, '#e9ecef', 0, 0, 0, 0, 0, 0, 3.0, 3.0, 9.5).add(G.sph16, '#8b5cf6', 0, 0, 0, 0, 0, 0, 3.05, 0.5, 9.55)
      .add(G.box, '#2b2f38', 0, -3.2, 1.0, 0, 0, 0, 1.4, 0.9, 3.2).add(G.box, '#ffd43b', 0, -3.2, 1.0, 0, 0, 0, 1.45, 0.2, 3.25);
    for (const [rx, rz] of [[0, 0], [0, PI / 2], [0, PI], [0, -PI / 2]]) b.add(G.box, '#8b5cf6', Math.sin(rz) * 2.0, Math.cos(rz) * 2.0, -8.0, 0, 0, rz, 0.15, 2.4, 2.6);
    g.add(b.mesh());
    for (const sd of [-1, 1]) {
      const zp = K.zzalPlane('ad', 7.0, 4.2, { glow: 0.55 }); zp.position.set(sd * 3.1, 0.2, 0); zp.rotation.y = sd * PI / 2; g.add(zp);
      const tp = K.textPlane('광고 뿅!', 4.0, { bg: 'rgba(139,92,246,.95)', fg: '#ffffff', size: 80, glow: 0.6 }); tp.position.set(sd * 2.6, 2.9, 0); tp.rotation.y = sd * PI / 2; tp.rotation.x = 0; g.add(tp);
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = false; });
    K.scene.add(g);
    K.anims.push((dt, t) => {
      const a = t * 0.018, R = 135;
      g.position.set(Math.cos(a) * R, 58 + Math.sin(t * 0.3) * 1.5, Math.sin(a) * R);
      g.rotation.y = -a + PI;
    });
  }

  // ---------- 들판: 뭉탱이 건초 더미 ----------
  function hayBundles() {
    const R = K.rng(616);
    const b = B();
    const hay = K.grad('#b58b3a', '#e8c66e', 0, 2.2, 0.08);
    let n = 0;
    for (let k = 0; k < 200 && n < 6; k++) {
      const x = (R() - 0.5) * 330, z = (R() - 0.5) * 330;
      if (K.regionAt(x, z).id !== 'wild' || !fits(x, z, 3.0, { slope: 1.0 })) continue;
      const y = K.heightAt(x, z), ry = R() * PI;
      const m = K.mat4(x, y, z, 0, ry, 0, 1, 1, 1), add = (geo, col, mm) => b.addM(geo, col, m.clone().multiply(mm));
      const bales = [[-0.9, 0.75, 0], [0.9, 0.75, 0], [0, 2.05, 0], [0.2, 0.75, 1.8]];
      for (const [bx, by, bz] of bales.slice(0, 3 + (n % 2))) {
        add(G.cyl20, hay, K.mat4(bx, by, bz, 0, 0, PI / 2, 0.78, 1.25, 0.78));
        add(G.torus, '#8a6a2a', K.mat4(bx + 0.3, by, bz, 0, PI / 2, 0, 0.79, 0.79, 0.6));
        add(G.torus, '#8a6a2a', K.mat4(bx - 0.3, by, bz, 0, PI / 2, 0, 0.79, 0.79, 0.6));
      }
      K.obox(x, z, 3.0, 1.5, ry, false); if (n % 2) K.circle(x + Math.sin(ry) * 1.8 + Math.cos(ry) * 0.2, z + Math.cos(ry) * 1.8 - Math.sin(ry) * 0.2, 0.75);
      K.reserve(x, z, 3.4);
      const lb = label(n % 2 ? '뭉탱이로 있다가...' : '뭉탱이 (묶음)', 2.0, { size: 54 });
      const sg = new THREE.Group(); sg.add(lb); lb.position.y = 1.45;
      sg.add(B().add(G.box, '#7a5230', 0, 0.7, -0.05, 0, 0, 0, 0.12, 1.4, 0.1).mesh());
      const sx = x + Math.cos(ry) * 2.6, sz = z - Math.sin(ry) * 2.6;
      K.place(sg, sx + Math.sin(ry) * 1.6, sz + Math.cos(ry) * 1.6, ry); K.cull(sg, 110);
      n++;
    }
    if (n) K.scene.add(b.mesh());
  }

  // =====================================================================
  //  말 걸 수 있는 밈 소품 (K.talkSpots 에 자리를 알려 주면 game.js 가 E키 대화로 씀)
  // =====================================================================
  function talkAt(id, name, x, z, rr, h) { K.talkSpots.push({ id, name, x, z, rr, h }); }
  const local = (x, z, ry, lx, lz) => [x + Math.cos(ry) * lx + Math.sin(ry) * lz, z - Math.sin(ry) * lx + Math.cos(ry) * lz];
  function glowAt(g, px, py, pz, s, wx, wz) {
    const sp = new THREE.Sprite(K.glowMat); sp.scale.set(s, s, 1); sp.position.set(px, py, pz); g.add(sp);
    K.lamps.push({ x: wx, z: wz, glow: sp });
  }
  function basicPlane(tex, w, h) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })); }

  // ---------- 은평구: 왕코노래방 (케경호 무대) ----------
  function karaoke(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.add(G.box, '#241a3d', 0, 0.12, 0, 0, 0, 0, 5.4, 0.24, 4.4)
      .add(G.box, '#3d2a6b', 0, 1.95, -2.1, 0, 0, 0, 4.96, 3.7, 0.22)
      .add(G.box, '#3d2a6b', -2.6, 1.95, 0, 0, 0, 0, 0.22, 3.7, 4.4).add(G.box, '#3d2a6b', 2.6, 1.95, 0, 0, 0, 0, 0.22, 3.7, 4.4)
      .add(G.box, '#1e1533', 0, 3.92, 0, 0, 0, 0, 5.8, 0.26, 4.8).add(G.box, '#120c22', 0, 4.12, 0, 0, 0, 0, 5.4, 0.16, 4.4);
    // 체크 바닥 타일
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 1; j++) if ((i + j) & 1) b.add(G.box, '#3a2d5c', i * 1.0, 0.25, j * 1.0 + 0.3, 0, 0, 0, 0.98, 0.02, 0.98);
    // 소파 (양옆)
    for (const sx of [-1, 1]) {
      b.add(G.box, '#c92a6b', sx * 2.05, 0.5, -0.3, 0, 0, 0, 0.85, 0.5, 2.8).add(G.box, '#a61e55', sx * 2.4, 1.0, -0.3, 0, 0, 0, 0.2, 0.8, 2.8)
        .add(G.box, '#a61e55', sx * 2.05, 0.82, 1.15, 0, 0, 0, 0.85, 0.35, 0.2);
    }
    // 탁자 · 탬버린 · 노래책
    b.add(G.box, '#2b2b33', 0, 0.55, -0.2, 0, 0, 0, 1.4, 0.06, 0.9).add(G.cyl6, '#2b2b33', 0, 0.28, -0.2, 0, 0, 0, 0.07, 0.5, 0.07)
      .add(G.torus, '#ffd43b', 0.35, 0.62, -0.2, PI / 2, 0, 0, 0.2, 0.2, 0.8).add(G.box, '#e03131', -0.3, 0.6, -0.1, 0, 0.3, 0, 0.45, 0.06, 0.6);
    // 스피커
    for (const sx of [-1.95, 1.95]) b.add(G.box, '#15151a', sx, 1.0, -1.75, 0, 0, 0, 0.7, 1.6, 0.5).add(G.cyl12, '#3a3a44', sx, 0.75, -1.49, PI / 2, 0, 0, 0.24, 0.04, 0.24)
      .add(G.cyl12, '#3a3a44', sx, 1.4, -1.49, PI / 2, 0, 0, 0.13, 0.04, 0.13);
    // 마이크 스탠드
    b.add(G.cyl12, '#2b2b33', 0, 0.28, 1.2, 0, 0, 0, 0.3, 0.04, 0.3).add(G.cyl6, '#9aa0a6', 0, 0.95, 1.2, 0, 0, 0, 0.03, 1.35, 0.03)
      .add(G.cyl6, '#9aa0a6', 0, 1.65, 1.08, 0.7, 0, 0, 0.025, 0.3, 0.025).add(G.sph, '#3a3a44', 0, 1.78, 0.98, 0, 0, 0, 0.07, 0.09, 0.07);
    // 화면 틀
    b.add(G.box, '#0c0c10', 0, 2.35, -1.96, 0, 0, 0, 2.9, 1.95, 0.08);
    g.add(b.mesh());
    const scr = K.zzalPlane('pool:kegyeongho', 2.7, 1.55, { glow: 0.8 }); scr.position.set(0, 2.45, -1.9); g.add(scr);
    // 가사 자막: 글자가 왼쪽부터 색이 바뀜
    const lyr = (col) => canvasTex(512, 64, (c, w, h) => {
      c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, w, h);
      c.font = `900 40px ${K.FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 7; c.strokeStyle = '#000'; c.strokeText('♪ 니 니게~ 니 니게~ ♪', w / 2, h / 2); c.fillStyle = col; c.fillText('♪ 니 니게~ 니 니게~ ♪', w / 2, h / 2);
    });
    const ly0 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.33), new THREE.MeshBasicMaterial({ map: lyr('#ffffff'), transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }));
    ly0.position.set(0, 1.62, -1.88); g.add(ly0);
    const t1 = lyr('#4dd2ff');
    const lgeo = new THREE.PlaneGeometry(2.6, 0.33); lgeo.translate(1.3, 0, 0);
    const ly1 = new THREE.Mesh(lgeo, new THREE.MeshBasicMaterial({ map: t1, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12 })); ly1.position.set(-1.3, 1.62, -1.87); g.add(ly1);
    // 미러볼 · 조명
    const ball = new THREE.Mesh(G.sph16, new THREE.MeshStandardMaterial({ color: '#d0d4dc', metalness: 0.95, roughness: 0.2, flatShading: true }));
    ball.scale.setScalar(0.32); ball.position.set(0, 3.35, 0); g.add(ball);
    g.add(B({ ao: false }).add(G.cyl6, '#888', 0, 3.7, 0, 0, 0, 0, 0.02, 0.4, 0.02).mesh());
    const spots = ['#ff4fa3', '#4dd2ff', '#ffd43b', '#8ce99a'].map((c, k) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
      sp.scale.set(1.3, 1.3, 1); g.add(sp); return sp;
    });
    // 간판
    const sign = label('왕코노래방', 3.6, { bg: 'rgba(20,8,30,.95)', fg: '#ff8fd1', size: 84, glow: 0.9, border: '#ff4fa3' });
    sign.position.set(0, 4.55, 2.3); g.add(sign);
    const sub = label('케경호 · 유스핀미 · 뭉탱이월드  한 곡 2,000원', 4.4, { bg: 'rgba(20,8,30,.9)', fg: '#ffe066', size: 44, glow: 0.5 });
    sub.position.set(0, 3.55, 2.42); sub.scale.setScalar(0.8); g.add(sub);
    const neon = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: '#ff4fa3' }));
    neon.position.set(0, 3.76, 2.4); g.add(neon); K.neonMats.push(neon.material);
    K.anims.push((dt, t) => {
      ball.rotation.y = t * 1.2;
      spots.forEach((sp, k) => { const a = t * 1.4 + k * PI / 2; sp.position.set(Math.cos(a) * 1.7, 0.4 + (k % 2) * 1.6, Math.sin(a) * 1.3 - 0.2); });
      const u = (t * 0.35) % 1.2; ly1.scale.x = Math.max(0.001, Math.min(1, u)); t1.repeat.x = ly1.scale.x;
    });
    put(g, x, z, ry, 4.2);
    const [bx, bz] = local(x, z, ry, 0, -2.1); wall(bx, bz, ry, 5.2, 0.35);
    for (const sx of [-2.6, 2.6]) { const [wx, wz] = local(x, z, ry, sx, 0); wall(wx, wz, ry - PI / 2, 4.2, 0.35); }
    talkAt('karaoke', '왕코노래방', x, z, 0.6, 4.3);
  }

  // ---------- 은평구: 노인전 오락기 ----------
  function noinArcade(x, z, ry) {
    const g = new THREE.Group();
    const scrTex = canvasTex(256, 192, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#26164a'); gr.addColorStop(0.65, '#5a2a3a'); gr.addColorStop(1, '#2a1a10');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#3a2a1a'; c.fillRect(0, h * 0.78, w, h * 0.22);
      c.fillStyle = '#ffd43b'; c.fillRect(12, 12, 100, 12); c.fillStyle = '#ff6b6b'; c.fillRect(144, 12, 100, 12);
      c.fillStyle = '#300'; c.fillRect(12, 12, 86, 12);
      c.font = `900 13px ${K.FONT}`; c.fillStyle = '#fff'; c.fillText('케저씨', 14, 40); c.textAlign = 'right'; c.fillText('노인', 242, 40);
      c.fillStyle = '#ffe066'; c.beginPath(); c.arc(80, 130, 14, 0, 7); c.fill(); c.fillRect(70, 142, 20, 30);
      c.fillStyle = '#ced4da'; c.beginPath(); c.arc(176, 124, 14, 0, 7); c.fill(); c.fillRect(166, 136, 20, 36); c.fillRect(120, 140, 50, 8);
      c.textAlign = 'center'; c.font = `900 44px ${K.FONT}`; c.lineWidth = 6; c.strokeStyle = '#000'; c.strokeText('K.O.', w / 2, 92); c.fillStyle = '#ff3b3b'; c.fillText('K.O.', w / 2, 92);
      c.font = `900 18px ${K.FONT}`; c.strokeText('노인 WINS · 9연패', w / 2, 178); c.fillStyle = '#fff'; c.fillText('노인 WINS · 9연패', w / 2, 178);
    });
    const marq = canvasTex(256, 64, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#c92a2a'); gr.addColorStop(1, '#f08c00');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.font = `900 34px ${K.FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 6; c.strokeStyle = '#2b0a00'; c.strokeText('킹오브 노인전', w / 2, h / 2); c.fillStyle = '#fff3bf'; c.fillText('킹오브 노인전', w / 2, h / 2);
    });
    // 마주 보는 대전기 두 대 (한쪽은 노인 자리)
    for (const side of [1, -1]) {
      const cab = new THREE.Group();
      const b = B().add(G.box, '#1d1f2a', 0, 0.95, 0, 0, 0, 0, 1.1, 1.9, 0.9).add(G.box, '#7048e8', -0.57, 0.95, 0, 0, 0, 0, 0.04, 1.92, 0.92)
        .add(G.box, '#7048e8', 0.57, 0.95, 0, 0, 0, 0, 0.04, 1.92, 0.92).add(G.box, '#14151c', 0, 1.55, 0.42, -0.25, 0, 0, 0.98, 0.85, 0.12)
        .add(G.box, '#2b2d3a', 0, 1.05, 0.62, 0.45, 0, 0, 1.1, 0.08, 0.5).add(G.box, '#ffd43b', 0, 0.55, 0.46, 0, 0, 0, 0.18, 0.12, 0.02)
        .add(G.cyl6, '#9aa0a6', -0.28, 1.2, 0.62, 0, 0, 0, 0.02, 0.16, 0.02).add(G.sph, '#e03131', -0.28, 1.3, 0.62, 0, 0, 0, 0.06, 0.06, 0.06)
        .add(G.box, '#0c0c10', 0, 2.05, 0.2, 0, 0, 0, 1.1, 0.4, 0.5);
      ['#e03131', '#1971c2', '#2f9e44', '#f08c00', '#ae3ec9', '#ffd43b'].forEach((c, k) => b.add(G.cyl12, c, 0.02 + (k % 3) * 0.17, 1.15 + Math.floor(k / 3) * 0.06, 0.55 + Math.floor(k / 3) * 0.1, 0.45, 0, 0, 0.05, 0.03, 0.05));
      // 의자
      b.add(G.cyl12, '#c92a2a', 0, 0.62, 1.15, 0, 0, 0, 0.28, 0.1, 0.28).add(G.cyl6, '#9aa0a6', 0, 0.3, 1.15, 0, 0, 0, 0.04, 0.6, 0.04).add(G.cyl12, '#2b2b33', 0, 0.03, 1.15, 0, 0, 0, 0.25, 0.04, 0.25);
      cab.add(b.mesh());
      const s = basicPlane(scrTex, 0.86, 0.66); s.position.set(0, 1.56, 0.49); s.rotation.x = -0.25; cab.add(s);
      const m = basicPlane(marq, 1.05, 0.28); m.position.set(0, 2.05, 0.455); cab.add(m);
      const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#8a7bff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.45 }));
      sg.scale.set(1.8, 1.4, 1); sg.position.set(0, 1.6, 0.7); cab.add(sg);
      cab.position.set(0, 0, side * 0.5); cab.rotation.y = side > 0 ? 0 : PI;
      g.add(cab);
    }
    const nl = label('노인 자리 (KOF 고수)', 1.8, { bg: 'rgba(20,20,26,.92)', fg: '#ced4da', size: 44 }); nl.position.set(0, 2.55, -0.95); nl.rotation.y = PI; g.add(nl);
    const tl = label('노인전 기념 오락기 · 한 판 1,000원', 2.8, { bg: 'rgba(110,20,20,.94)', fg: '#ffe8a3', size: 48, glow: 0.4 }); tl.position.set(0, 2.6, 0.95); g.add(tl);
    // 킹오브 협회 기술표 (케저씨 귀에 들리는 대로)
    const mv = canvasTex(256, 300, (c, w, h) => {
      c.fillStyle = '#1b1c22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f08c00'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10);
      c.fillStyle = '#ffd43b'; c.font = `900 26px ${K.FONT}`; c.textAlign = 'center'; c.fillText('킹오브 협회 기술표', w / 2, 40);
      c.font = `700 19px ${K.FONT}`; c.fillStyle = '#fff';
      ['진시구다 (왕 진시구다~)', '송냥탄', '쇼당', '투랴 투랴 아~ 소랴', '홀라홀라', '지이이잉'].forEach((t, k) => c.fillText(t, w / 2, 82 + k * 32));
      c.fillStyle = '#ff8787'; c.font = `800 16px ${K.FONT}`; c.fillText('동인천 룰: 같은 콤보 3번까지', w / 2, 282);
    });
    const mb = new THREE.Group();
    mb.add(B().add(G.cyl6, '#3a3d46', 0, 0.7, 0, 0, 0, 0, 0.04, 1.4, 0.04).add(G.box, '#3a3d46', 0, 1.55, -0.03, 0, 0, 0, 0.98, 1.12, 0.05).mesh());
    const mp = basicPlane(mv, 0.9, 1.05); mp.position.set(0, 1.55, 0); mb.add(mp);
    mb.position.set(1.35, 0, 0.9); mb.rotation.y = -0.35; g.add(mb);
    put(g, x, z, ry, 2.4);
    K.circle(x, z, 1.0);
    { const [mx, mz] = local(x, z, ry, 1.35, 0.9); K.circle(mx, mz, 0.2); }
    talkAt('noin', '킹오브 오락기', x, z, 1.0, 3.2);
  }

  // ---------- 숲: 뭉탱교 성소 (분홍 우비 뭉신상) ----------
  function shrine(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.add(G.cyl8, '#a8a294', 0, 0.2, 0, 0, PI / 8, 0, 3.0, 0.4, 3.0).add(G.cyl8, '#bdb6a8', 0, 0.48, 0, 0, PI / 8, 0, 2.5, 0.18, 2.5)
      .add(G.box, '#bdb6a8', 0, 0.12, 3.1, 0, 0, 0, 1.6, 0.22, 0.7);
    for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + PI / 4; b.add(G.cyl8, '#f1f3f5', Math.cos(a) * 2.0, 2.1, Math.sin(a) * 2.0, 0, 0, 0, 0.14, 3.2, 0.14).add(G.cyl8, '#d6336c', Math.cos(a) * 2.0, 0.65, Math.sin(a) * 2.0, 0, 0, 0, 0.2, 0.3, 0.2); }
    b.add(G.cone4, '#e64980', 0, 4.35, 0, 0, PI / 4, 0, 3.4, 1.6, 3.4).add(G.box, '#c2255c', 0, 3.65, 0, 0, 0, 0, 3.1, 0.2, 3.1).add(G.sph, '#ffd43b', 0, 5.25, 0, 0, 0, 0, 0.2, 0.2, 0.2);
    // 뭉신상: 분홍 우비 + 후드
    b.add(G.cyl8, '#bdb6a8', 0, 0.85, 0, 0, 0, 0, 0.6, 0.6, 0.6);
    b.addM(K.blob(91, 0, 0.06, new THREE.ConeGeometry(0.72, 1.7, 12)), K.grad('#e8558f', '#ffa8c5', 1.1, 2.6), K.mat4(0, 1.98, 0, 0, 0, 0, 1, 1, 1));
    b.add(G.sph16, '#f783ac', 0, 3.0, -0.06, 0, 0, 0, 0.5, 0.52, 0.5).add(G.box, '#f06595', 0, 2.25, 0.42, 0.3, 0, 0, 0.12, 0.5, 0.06);
    for (const sx of [-1, 1]) b.add(G.cyl6, '#f783ac', sx * 0.55, 2.05, 0.15, 0.5, 0, sx * 0.5, 0.11, 0.65, 0.11);
    // 헌금함 · 촛대
    b.add(G.box, '#7a4a24', 0, 0.85, 1.55, 0, 0, 0, 0.9, 0.65, 0.55).add(G.box, '#c9a64a', 0, 1.19, 1.55, 0, 0, 0, 0.95, 0.04, 0.6).add(G.box, '#1a1a1a', 0, 1.215, 1.55, 0, 0, 0, 0.45, 0.02, 0.06);
    for (const sx of [-1.15, 1.15]) b.add(G.cyl8, '#c9a64a', sx, 0.85, 1.3, 0, 0, 0, 0.08, 0.7, 0.08).add(G.cyl8, '#fff9db', sx, 1.35, 1.3, 0, 0, 0, 0.07, 0.3, 0.07);
    g.add(b.mesh());
    const face = K.statueDisc('mungtaengi', 0.36); face.position.set(0, 3.0, 0.47); g.add(face);
    for (const sx of [-1.15, 1.15]) {
      const fl = new THREE.Mesh(G.sph, K.lampMat); fl.scale.set(0.05, 0.09, 0.05); fl.position.set(sx, 1.58, 1.3); g.add(fl);
      const [wx, wz] = local(x, z, ry, sx, 1.3); glowAt(g, sx, 1.6, 1.3, 0.9, wx, wz);
    }
    const t1 = label('뭉탱교 성소', 2.6, { bg: 'rgba(120,20,70,.94)', fg: '#ffe3ef', size: 70, glow: 0.5, border: '#ffd43b' }); t1.position.set(0, 3.95, 1.62); g.add(t1);
    const t2 = label('모두 뭉탱신에게 뭉-멘', 2.2, { bg: 'rgba(255,240,246,.95)', fg: '#a61e4d', size: 48 }); t2.position.set(0, 1.0, 1.84); t2.scale.setScalar(0.6); g.add(t2);
    const t3 = label('헌금함 · 그에게 돈과 제물을 바치노라', 2.4, { bg: 'rgba(60,30,10,.9)', fg: '#ffe8a3', size: 40 }); t3.position.set(0, 0.62, 3.47); t3.scale.setScalar(0.55); g.add(t3);
    put(g, x, z, ry, 3.6);
    K.circle(x, z, 2.2);
    talkAt('shrine', '뭉탱교 성소', x, z, 2.2, 3.6);
  }

  // ---------- 설원: 겨울배 노점 ----------
  function pearStand(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.add(G.box, '#8a5a34', 0, 0.95, 0, 0, 0, 0, 2.6, 0.9, 1.3).add(G.box, '#6b4226', 0, 1.42, 0, 0, 0, 0, 2.7, 0.1, 1.4)
      .add(G.box, '#a8794a', 0, 0.95, 0.66, 0, 0, 0, 2.62, 0.7, 0.02);
    for (const sx of [-1, 1]) b.add(G.cyl20, '#3a2a1a', sx * 0.9, 0.42, 0.72, PI / 2, 0, 0, 0.42, 0.1, 0.42).add(G.cyl6, '#6b4226', sx * 1.2, 2.2, -0.55, 0, 0, 0, 0.05, 2.0, 0.05).add(G.cyl6, '#6b4226', sx * 1.2, 2.2, 0.6, 0, 0, 0, 0.05, 2.0, 0.05);
    // 줄무늬 차양 + 눈
    for (let k = 0; k < 6; k++) b.add(G.box, k % 2 ? '#fff' : '#2f9e44', -1.1 + k * 0.44, 3.15, 0.05, -0.18, 0, 0, 0.44, 0.06, 1.7);
    b.add(G.box, '#f8fbff', 0, 3.27, -0.05, -0.18, 0, 0, 2.7, 0.08, 1.5);
    // 겨울배 더미 (상자 3개)
    const pear = (px, py, pz, s) => { b.add(G.sph, '#d8c36a', px, py, pz, 0, 0, 0, 0.17 * s, 0.17 * s, 0.17 * s).add(G.sph, '#d1bd5e', px, py + 0.15 * s, pz, 0, 0, 0, 0.11 * s, 0.13 * s, 0.11 * s).add(G.cyl5, '#5a3a1a', px, py + 0.29 * s, pz, 0.2, 0, 0, 0.015, 0.08, 0.015); };
    const R = K.rng(13);
    for (const cx of [-0.8, 0, 0.8]) {
      b.add(G.box, '#c08a4a', cx, 1.6, 0.1, 0, 0, 0, 0.7, 0.28, 0.9);
      for (let i = 0; i < 7; i++) pear(cx + (R() - 0.5) * 0.45, 1.86 + (i > 4 ? 0.16 : 0), 0.1 + (R() - 0.5) * 0.6, 0.95 + R() * 0.15);
    }
    g.add(b.mesh());
    const t1 = label('얘! 겨울배가 맛있단다', 2.6, { bg: 'rgba(30,80,40,.94)', fg: '#fff9db', size: 60, glow: 0.4, border: '#d8c36a' }); t1.position.set(0, 2.65, 0.78); g.add(t1);
    const t2 = label('겨울배 1,500원 · 가을게 품절', 2.2, { bg: 'rgba(255,250,235,.95)', fg: '#5c3b1e', size: 44 }); t2.position.set(0, 0.95, 0.69); t2.scale.setScalar(0.7); g.add(t2);
    const lan = new THREE.Mesh(G.box, K.lampMat); lan.scale.set(0.18, 0.26, 0.18); lan.position.set(1.2, 2.75, 0.75); g.add(lan);
    const [wx, wz] = local(x, z, ry, 1.2, 0.75); glowAt(g, 1.2, 2.75, 0.85, 1.8, wx, wz);
    put(g, x, z, ry, 2.6);
    wall(x, z, ry, 2.4, 0.6);
    talkAt('pear', '겨울배 노점', x, z, 1.2, 3.4);
  }

  // ---------- 마을: 뭉탱일보 가판대 ----------
  function newsStand(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.add(G.box, '#2b6f4e', 0, 1.1, 0, 0, 0, 0, 2.2, 2.2, 1.4).add(G.box, '#1f5039', 0, 2.3, 0.2, 0.12, 0, 0, 2.6, 0.12, 2.0)
      .add(G.box, '#ece7de', 0, 1.15, 0.71, 0, 0, 0, 1.4, 0.9, 0.02).add(G.box, '#a8794a', 0, 0.62, 0.95, 0, 0, 0, 2.0, 0.08, 0.5);
    for (let k = 0; k < 5; k++) b.add(G.box, ['#f1f3f5', '#fff3bf', '#e7f5ff', '#f1f3f5', '#ffe3e3'][k], -0.8 + k * 0.4, 0.7, 0.95, -0.25, 0, 0, 0.34, 0.03, 0.42);
    g.add(b.mesh());
    const page = canvasTex(256, 320, (c, w, h) => {
      c.fillStyle = '#f8f5ec'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#111'; c.font = `900 48px ${K.FONT}`; c.textAlign = 'center'; c.fillText('뭉탱일보', w / 2, 52);
      c.fillRect(14, 64, w - 28, 4);
      c.fillStyle = '#c92a2a'; c.font = `900 34px ${K.FONT}`; c.fillText('호외!!', w / 2, 108);
      c.fillStyle = '#111'; c.font = `800 24px ${K.FONT}`;
      ['무빙맨, 마하 9 돌파', '한탕이 "계약서 깠다구"', '왕코노래방 박자 실종', '노인전 9연패 재현?'].forEach((t, k) => c.fillText(t, w / 2, 150 + k * 40));
      c.fillStyle = '#868e96'; for (let k = 0; k < 4; k++) c.fillRect(20, 300 - k * 8, w - 40, 3);
    });
    for (const [px, rz] of [[-0.48, 0.05], [0.48, -0.05]]) { const pg = basicPlane(page, 0.62, 0.78); pg.position.set(px, 1.25, 0.73); pg.rotation.z = rz; g.add(pg); }
    const t = label('뭉탱일보 가판대', 2.2, { bg: 'rgba(20,50,35,.94)', fg: '#fff', size: 60, glow: 0.35 }); t.position.set(0, 2.75, 0.75); g.add(t);
    put(g, x, z, ry, 2.2);
    K.circle(x, z, 1.1);
    talkAt('news', '뭉탱일보 가판대', x, z, 1.1, 3.2);
  }

  // ---------- 은평구: 케인 헤어살롱 ----------
  function salon(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.add(G.box, '#f1ece4', 0, 0.1, 0, 0, 0, 0, 3.6, 0.2, 2.8).add(G.box, '#e7f5ff', 0, 1.8, -1.3, 0, 0, 0, 3.6, 3.4, 0.2)
      .add(G.box, '#d0ebff', -1.72, 1.8, 0, 0, 0, 0, 0.16, 3.4, 2.8).add(G.box, '#d0ebff', 1.72, 1.8, 0, 0, 0, 0, 0.16, 3.4, 2.8)
      .add(G.box, '#4dabf7', 0, 3.6, 0.05, 0, 0, 0, 3.9, 0.22, 3.1);
    for (let k = 0; k < 7; k++) b.add(G.box, k % 2 ? '#fff' : '#e03131', -1.65 + k * 0.55, 3.35, 1.7, -0.35, 0, 0, 0.55, 0.05, 0.9);
    // 의자 · 거울 · 선반
    b.add(G.cyl12, '#adb5bd', 0, 0.3, -0.3, 0, 0, 0, 0.35, 0.08, 0.35).add(G.cyl6, '#adb5bd', 0, 0.55, -0.3, 0, 0, 0, 0.07, 0.5, 0.07)
      .add(G.box, '#c92a2a', 0, 0.85, -0.3, 0, 0, 0, 0.7, 0.18, 0.65).add(G.box, '#c92a2a', 0, 1.3, -0.6, 0, 0, 0, 0.7, 0.85, 0.14)
      .add(G.box, '#ced4da', 0, 1.85, -1.18, 0, 0, 0, 1.6, 1.2, 0.04).add(G.box, '#868e96', 0, 1.1, -1.05, 0, 0, 0, 2.2, 0.08, 0.35);
    ['#e64980', '#4dabf7', '#ffd43b', '#69db7c', '#845ef7'].forEach((c, k) => b.add(G.cyl8, c, -0.85 + k * 0.42, 1.27, -1.05, 0, 0, 0, 0.06, 0.25, 0.06));
    g.add(b.mesh());
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshStandardMaterial({ color: '#dbeefc', metalness: 0.9, roughness: 0.08 }));
    mir.position.set(0, 1.85, -1.15); g.add(mir);
    // 돌아가는 이발소 기둥
    const pt = canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); for (let k = -4; k < 8; k++) { c.fillStyle = k % 2 ? '#e03131' : '#1971c2'; c.beginPath(); c.moveTo(0, k * 24); c.lineTo(w, k * 24 + 32); c.lineTo(w, k * 24 + 44); c.lineTo(0, k * 24 + 12); c.fill(); } });
    pt.wrapS = pt.wrapT = THREE.RepeatWrapping;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.1, 14), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.3, emissive: '#ffffff', emissiveMap: pt, emissiveIntensity: 0.25 }));
    pole.position.set(1.95, 2.0, 1.25); g.add(pole);
    g.add(B().add(G.sph, '#ced4da', 1.95, 2.6, 1.25, 0, 0, 0, 0.16, 0.16, 0.16).add(G.cyl12, '#ced4da', 1.95, 1.4, 1.25, 0, 0, 0, 0.16, 0.12, 0.16).add(G.box, '#9aa0a6', 1.84, 2.0, 1.25, 0, 0, 0, 0.08, 0.4, 0.08).mesh());
    K.anims.push((dt, t) => { pt.offset.y = -t * 0.5; });
    // 메뉴판 (케인인님 머리 변천사)
    const menu = canvasTex(256, 340, (c, w, h) => {
      c.fillStyle = '#1b1c22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd43b'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12);
      c.fillStyle = '#ffd43b'; c.font = `900 30px ${K.FONT}`; c.textAlign = 'center'; c.fillText('오늘의 컷', w / 2, 46);
      c.font = `700 19px ${K.FONT}`; c.fillStyle = '#fff';
      ['케인인님 한판 해요 컷', '왕 불쌍맨 컷', '이걸 왜 해 ㅋㅋ 컷', '투블럭 컷', '위기의식과 경각심 컷'].forEach((t, k) => c.fillText(t, w / 2, 92 + k * 42));
      c.fillStyle = '#ff8787'; c.font = `800 18px ${K.FONT}`; c.fillText('염색 (곰팡이 아님)', w / 2, 312);
    });
    const mb = new THREE.Group();
    mb.add(B().add(G.box, '#5c3b1e', 0, 0.8, -0.05, -0.12, 0, 0, 0.95, 1.4, 0.06).add(G.box, '#5c3b1e', 0, 0.45, -0.4, 0.4, 0, 0, 0.06, 1.0, 0.06).mesh());
    const mp = basicPlane(menu, 0.82, 1.1); mp.position.set(0, 0.85, -0.01); mp.rotation.x = -0.12; mb.add(mp);
    mb.position.set(-1.25, 0, 2.0); mb.rotation.y = 0.25; g.add(mb);
    const t = label('케인 헤어살롱', 2.8, { bg: 'rgba(15,40,80,.94)', fg: '#e7f5ff', size: 66, glow: 0.45, border: '#e03131' }); t.position.set(0, 3.95, 1.6); g.add(t);
    put(g, x, z, ry, 3.0);
    const [bx, bz] = local(x, z, ry, 0, -1.3); wall(bx, bz, ry, 3.4, 0.3);
    for (const sx of [-1.72, 1.72]) { const [wx, wz] = local(x, z, ry, sx, 0); wall(wx, wz, ry - PI / 2, 2.6, 0.3); }
    talkAt('salon', '케인 헤어살롱', x, z, 0.6, 4.2);
  }

  // ---------- 사막: 스키비야 공화국 대사관 ----------
  function skibiya(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    const sand = K.grad('#c9a36b', '#e8cf9c', 0, 3.4, 0.04);
    b.add(G.box, '#b8925a', 0, 0.2, 0, 0, 0, 0, 5.2, 0.4, 3.6).add(G.box, sand, 0, 1.8, -0.3, 0, 0, 0, 4.4, 3.0, 2.6)
      .add(G.box, '#a87a3e', 0, 3.4, -0.3, 0, 0, 0, 4.7, 0.25, 2.9).add(G.hemi, '#3bc9db', 0, 3.5, -0.3, 0, 0, 0, 1.3, 1.2, 1.3)
      .add(G.sph, '#ffd43b', 0, 4.8, -0.3, 0, 0, 0, 0.15, 0.15, 0.15)
      .add(G.box, '#5c3b1e', 0, 1.2, 1.02, 0, 0, 0, 1.1, 2.0, 0.08).add(G.cyl20, '#5c3b1e', 0, 2.2, 1.02, PI / 2, 0, 0, 0.55, 0.08, 0.55)
      .add(G.box, '#a87a3e', 0, 1.1, 1.6, 0, 0, 0, 2.6, 1.0, 0.5).add(G.box, '#e8cf9c', 0, 1.62, 1.6, 0, 0, 0, 2.7, 0.06, 0.6);
    for (const sx of [-2.4, 2.4]) b.add(G.cyl8, '#d0d4da', sx, 2.6, 1.3, 0, 0, 0, 0.05, 5.2, 0.05).add(G.sph, '#ffd43b', sx, 5.25, 1.3, 0, 0, 0, 0.1, 0.1, 0.1);
    g.add(b.mesh());
    // 큰 코 국장 깃발
    const flagT = canvasTex(160, 100, (c, w, h) => {
      c.fillStyle = '#2b8a3e'; c.fillRect(0, 0, w, h / 3); c.fillStyle = '#f8f9fa'; c.fillRect(0, h / 3, w, h / 3); c.fillStyle = '#c92a2a'; c.fillRect(0, h * 2 / 3, w, h / 3);
      c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(w / 2, h / 2, 30, 0, 7); c.fill();
      c.fillStyle = '#e8a87c'; c.beginPath(); c.moveTo(w / 2 - 6, h / 2 - 22); c.quadraticCurveTo(w / 2 + 20, h / 2 + 6, w / 2 + 14, h / 2 + 18); c.quadraticCurveTo(w / 2, h / 2 + 24, w / 2 - 14, h / 2 + 16); c.closePath(); c.fill();
      c.fillStyle = '#5a2e22'; c.beginPath(); c.arc(w / 2 - 4, h / 2 + 16, 3.5, 0, 7); c.arc(w / 2 + 7, h / 2 + 16, 3.5, 0, 7); c.fill();
    });
    const fm = new THREE.MeshStandardMaterial({ map: flagT, side: THREE.DoubleSide, roughness: 0.8 });
    const flags = [-2.4, 2.4].map((sx, k) => {
      const fg = new THREE.PlaneGeometry(1.6, 1.0, 8, 1); fg.translate(0.8, 0, 0);
      const f = new THREE.Mesh(fg, fm); f.position.set(sx, 4.6, 1.3); f.rotation.y = sx > 0 ? PI : 0; g.add(f);
      return { f, base: Float32Array.from(fg.attributes.position.array), ph: k * 1.7 };
    });
    K.anims.push((dt, t) => { for (const fl of flags) { const pa = fl.f.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const xx = fl.base[i * 3]; pa.array[i * 3 + 2] = Math.sin(xx * 3.4 - t * 5 + fl.ph) * 0.14 * (xx / 1.6); } pa.needsUpdate = true; } });
    const t1 = label('스키비야 공화국 대사관', 3.4, { bg: 'rgba(40,60,30,.94)', fg: '#fff3bf', size: 60, glow: 0.4, border: '#ffd43b' }); t1.position.set(0, 3.0, 1.05); g.add(t1);
    const t2 = label('공용어: 코언어 · 코가 큰 사람이 미인', 2.6, { bg: 'rgba(255,248,230,.95)', fg: '#5c3b1e', size: 44 }); t2.position.set(0, 1.1, 1.86); t2.scale.setScalar(0.7); g.add(t2);
    put(g, x, z, ry, 3.6);
    const [bx, bz] = local(x, z, ry, 0, -0.3); K.circle(bx, bz, 1.6); wall(bx, bz, ry, 4.0, 0.9);
    talkAt('skibiya', '스키비야 공화국 대사관', x, z, 1.9, 4.2);
  }

  // ---------- 동인천 가는 길: 마하 측정기 ----------
  function machCam(x, z, ry) {
    const g = new THREE.Group();
    g.add(B().add(G.cyl8, '#9aa0a6', 0, 1.7, 0, 0, 0, 0, 0.08, 3.4, 0.08).add(G.cyl8, '#6b7076', 0, 0.1, 0, 0, 0, 0, 0.2, 0.2, 0.2)
      .add(G.box, '#2b2d36', 0, 3.55, 0.1, 0, 0, 0, 1.9, 0.9, 0.18).add(G.box, '#f1f3f5', 0.7, 2.75, 0.25, 0, 0, 0, 0.42, 0.3, 0.42)
      .add(G.cyl12, '#1b1c22', 0.7, 2.75, 0.47, PI / 2, 0, 0, 0.12, 0.04, 0.12).mesh());
    const led = canvasTex(256, 112, (c, w, h) => {
      c.fillStyle = '#0b0b0e'; c.fillRect(0, 0, w, h);
      c.font = `900 22px ${K.FONT}`; c.textAlign = 'center'; c.fillStyle = '#ffe066'; c.fillText('집 갔다오기 결과', w / 2, 28);
      c.font = `900 56px ${K.FONT}`; c.fillStyle = '#ff3b3b'; c.shadowColor = '#ff3b3b'; c.shadowBlur = 12; c.fillText('마하 9', w / 2, 90);
    });
    const lp = basicPlane(led, 1.75, 0.76); lp.position.set(0, 3.55, 0.2); g.add(lp);
    const t = label('마하 측정기 · 대시로 통과', 2.2, { bg: 'rgba(25,25,30,.92)', fg: '#fff', size: 46 }); t.position.set(0, 2.25, 0.08); t.scale.setScalar(0.75); g.add(t);
    put(g, x, z, ry, 1.2, 130);
    K.circle(x, z, 0.25);
    K.talkSpots.push({ id: 'mach', name: '마하 측정기', x, z, rr: 0.3, h: 3 });
  }
  function machCamOnRoad() {
    const S = K.BY_ID.station;
    if (!S || !S.mid) return;
    const dx = S.mid[0], dz = S.mid[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    for (const t of [0.55, 0.5, 0.45, 0.4, 0.35, 0.3]) for (const off of [4.4, 5.2]) for (const side of [1, -1]) {
      const x = dx * t + uz * off * side, z = dz * t - ux * off * side;
      if (!fits(x, z, 0.6, { minH: 0.5 })) continue;
      machCam(x, z, Math.atan2(-ux, -uz) + side * 0.5);
      placed.push(['machCam', +x.toFixed(1), +z.toFixed(1), +(Math.atan2(-ux, -uz) + side * 0.5).toFixed(2)]);
      return;
    }
  }

  // ---------- 설원: 코 큰 눈사람 ----------
  function snowman(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.addM(K.blob(41, 1, 0.05), '#f5f9ff', K.mat4(0, 0.9, 0, 0, 0, 0, 1.0, 0.92, 1.0)).addM(K.blob(42, 1, 0.05), '#f8fbff', K.mat4(0, 2.2, 0, 0, 0, 0, 0.72, 0.68, 0.72))
      .addM(K.blob(43, 1, 0.05), '#ffffff', K.mat4(0, 3.2, 0, 0, 0, 0, 0.52, 0.5, 0.52))
      .add(G.cone8, '#f08c00', 0, 3.2, 0.95, PI / 2, 0, 0, 0.2, 1.0, 0.2)
      .add(G.sph, '#1b1c22', -0.18, 3.42, 0.44, 0, 0, 0, 0.06, 0.06, 0.06).add(G.sph, '#1b1c22', 0.18, 3.42, 0.44, 0, 0, 0, 0.06, 0.06, 0.06)
      .add(G.cyl12, '#2b2d36', 0, 3.75, 0, 0, 0, 0.1, 0.55, 0.06, 0.55).add(G.cyl12, '#2b2d36', 0.03, 4.05, 0, 0, 0, 0.1, 0.36, 0.6, 0.36)
      .add(G.box, '#c92a2a', 0, 2.75, 0, 0, 0, 0, 1.0, 0.16, 1.0).add(G.box, '#c92a2a', 0.3, 2.45, 0.5, 0.2, 0, 0, 0.2, 0.55, 0.08);
    for (const sy of [1.9, 2.25, 2.6]) b.add(G.sph, '#1b1c22', 0, sy - 0.15, 0.7, 0, 0, 0, 0.06, 0.06, 0.06);
    for (const sx of [-1, 1]) b.add(G.cyl5, '#5a3a1a', sx * 0.95, 2.4, 0, 0, 0, sx * 1.0, 0.04, 1.0, 0.04);
    g.add(b.mesh());
    const t = label('코 큰 눈사람 (스키비야 미남)', 2.4, { bg: 'rgba(30,60,110,.9)', fg: '#e7f5ff', size: 44 }); t.position.set(0, 0.5, 1.2); t.scale.setScalar(0.7); g.add(t);
    put(g, x, z, ry, 1.6);
    K.circle(x, z, 0.9);
  }

  // ---------- 마을: 올해의 채팅 1위 「헉」 기념비 ----------
  function hukMonument(x, z, ry) {
    const g = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({ color: '#f5c542', metalness: 0.3, roughness: 0.3, emissive: '#6b4a00', emissiveIntensity: 0.35 });
    // 받침: 대리석 2단 + 금 띠
    g.add(B().add(G.cyl20, '#e9e4da', 0, 0.25, 0, 0, 0, 0, 1.9, 0.5, 1.9).add(G.cyl20, '#d8d1c4', 0, 0.62, 0, 0, 0, 0, 1.45, 0.3, 1.45)
      .add(G.cyl20, '#c9a64a', 0, 0.79, 0, 0, 0, 0, 1.47, 0.05, 1.47).add(G.box, '#f1ece3', 0, 1.55, 0, 0, 0, 0, 2.3, 1.5, 0.7)
      .add(G.box, '#c9a64a', 0, 2.32, 0, 0, 0, 0, 2.4, 0.06, 0.78).add(G.box, '#c9a64a', 0, 0.83, 0, 0, 0, 0, 2.4, 0.06, 0.78).mesh());
    // 금 글자 「헉」 (상자 · 고리로 쌓음, 두께 0.28)
    const L = new THREE.Group(), D = 0.28;
    const bar = (cx, cy, w, h) => { const m = new THREE.Mesh(G.box, gold); m.scale.set(w, h, D); m.position.set(cx, cy, 0); m.castShadow = true; L.add(m); };
    bar(-0.42, 2.32, 0.13, 0.2); bar(-0.42, 2.14, 0.86, 0.13);
    const o = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.075, 12, 40), gold); o.scale.set(1.15, 1, 2.2); o.position.set(-0.42, 1.68, 0); o.castShadow = true; L.add(o);
    bar(0.55, 1.78, 0.15, 1.3); bar(0.3, 1.78, 0.4, 0.13);
    bar(-0.08, 0.98, 1.45, 0.14); bar(0.58, 0.68, 0.15, 0.6);
    L.position.set(0, 2.25, 0); L.scale.setScalar(1.05); g.add(L);
    // 반짝이 별
    const stars = [0, 1, 2, 3].map(k => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#fff3bf', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); sp.scale.set(0.5, 0.5, 1); g.add(sp); return sp; });
    K.anims.push((dt, t) => { L.rotation.y = Math.sin(t * 0.6) * 0.25; stars.forEach((sp, k) => { const u = (t * 0.7 + k * 0.25) % 1; sp.material.opacity = Math.sin(u * PI) * 0.9; sp.position.set(Math.cos(k * 1.7) * 0.9, 3.0 + Math.sin(k * 2.3) * 0.9, 0.3); }); });
    // 명판 + 오늘의 헉 카운터
    const plate = label('올해의 채팅 1위 「헉」 · 2024 · 2025', 2.2, { bg: 'rgba(60,40,10,.95)', fg: '#ffe8a3', size: 48, glow: 0.4, border: '#c9a64a' });
    plate.position.set(0, 1.75, 0.36); g.add(plate);
    const cnt = canvasTex(256, 64, () => {}), cc = cnt.image.getContext('2d');
    let last = -1;
    const drawCnt = n => { cc.fillStyle = '#121218'; cc.fillRect(0, 0, 256, 64); cc.font = `900 30px ${K.FONT}`; cc.textAlign = 'center'; cc.textBaseline = 'middle'; cc.fillStyle = '#ff6b6b'; cc.fillText(`오늘의 헉: ${n}`, 128, 34); cnt.needsUpdate = true; };
    drawCnt(0);
    const cp = basicPlane(cnt, 1.5, 0.375); cp.position.set(0, 1.22, 0.36); g.add(cp);
    K.anims.push(() => { const n = (typeof UI !== 'undefined' && UI.hukCount) || 0; if (n !== last) { last = n; drawCnt(n); } });
    const sub = label('뭐가 헉이냐구!  - 케저씨', 1.6, { bg: 'rgba(255,250,235,.95)', fg: '#5c3b1e', size: 40 }); sub.position.set(0, 0.62, 1.47); sub.scale.setScalar(0.8); g.add(sub);
    put(g, x, z, ry, 2.2);
    K.circle(x, z, 1.5);
    talkAt('huk', '「헉」 기념비', x, z, 1.5, 4.6);
  }

  // ---------- 들판: 연두색 테니스공 ----------
  function tennisBall(x, z, ry) {
    const g = new THREE.Group(), R = 1.35;
    // 작은 테니스장: 초록 코트 · 흰 줄 · 네트 · 심판 의자
    { const W = 8.2, D = 12.6, y0 = K.heightAt(x, z); K.pad(x, z, W / 2, D / 2, ry, y0 + 0.1, 1.2); const c = B().mat('concrete').add(G.box, '#3f7d5a', 0, -0.35, 0, 0, 0, 0, W, 0.9, D).add(G.box, '#356d4e', 0, 0.02, 0, 0, 0, 0, W + 0.5, 0.12, D + 0.5); c.mat('none');
      for (const q of [-1, 1]) c.add(G.box, '#eef2ee', q * 3.4, 0.105, 0, 0, 0, 0, 0.09, 0.016, 11.2).add(G.box, '#eef2ee', q * 2.55, 0.105, 0, 0, 0, 0, 0.09, 0.016, 11.2).add(G.box, '#eef2ee', 0, 0.105, q * 5.56, 0, 0, 0, 6.89, 0.016, 0.09).add(G.box, '#eef2ee', 0, 0.105, q * 3.1, 0, 0, 0, 5.0, 0.016, 0.09);
      c.mat('metal'); for (const q of [-1, 1]) c.add(G.cyl8, '#4a5560', q * 4.0, 0.6, 0, 0, 0, 0, 0.05, 1.1, 0.05); c.add(G.box, '#f4f6f4', 0, 1.06, 0, 0, 0, 0, 8.0, 0.09, 0.05); c.mat('none'); for (let k = 0; k <= 40; k++) c.add(G.box, '#2c3a34', -4 + k * 0.2, 0.62, 0, 0, 0, 0, 0.018, 0.84, 0.018); for (let k = 0; k < 5; k++) c.add(G.box, '#2c3a34', 0, 0.26 + k * 0.17, 0, 0, 0, 0, 8.0, 0.018, 0.018);
      c.mat('wood'); for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) c.add(G.box, '#7b5433', 4.75 + a, 0.9, b, 0, 0, 0, 0.07, 1.8, 0.07); c.add(G.box, '#8a6140', 4.75, 1.8, 0, 0, 0, 0, 0.75, 0.08, 0.75).add(G.box, '#8a6140', 5.08, 2.15, 0, 0, 0, 0, 0.07, 0.7, 0.75); for (let k = 0; k < 4; k++) c.add(G.box, '#6b4a2b', 4.45, 0.35 + k * 0.4, 0, 0, 0, 0, 0.06, 0.06, 0.66);
      const cm = c.mesh(); cm.castShadow = true; const cg = new THREE.Group(); cg.add(cm); cg.position.set(0, 0.0, -3.0); g.add(cg); wall(x + Math.sin(ry) * -3.0, z + Math.cos(ry) * -3.0, ry, 7.6, 0.22); }
    // 보풀 느낌: 결 텍스처
    const fuzz = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#c6e04a'; c.fillRect(0, 0, w, h); for (let k = 0; k < 2600; k++) { const v = 150 + (k * 37) % 70; c.fillStyle = `rgba(${v + 40},${v + 70},${60},0.35)`; c.fillRect((k * 53) % w, (k * 29) % h, 2, 2); } });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshStandardMaterial({ map: fuzz, roughness: 1, color: '#ffffff' }));
    ball.castShadow = ball.receiveShadow = true; ball.position.y = R + 0.12; g.add(ball);
    // 하얀 솔기: 공 위를 도는 곡선
    class Seam extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { const a = t * PI * 2, k = 0.42; const x0 = Math.cos(a) + k * Math.cos(3 * a), z0 = Math.sin(a) - k * Math.sin(3 * a), y0 = 2 * Math.sqrt(k) * Math.sin(2 * a); return v.set(x0, y0, z0).normalize().multiplyScalar(R * 1.004); } }
    const seam = new THREE.Mesh(new THREE.TubeGeometry(new Seam(), 220, 0.045, 8, true), new THREE.MeshStandardMaterial({ color: '#f8f9fa', roughness: 0.7 }));
    seam.position.y = R + 0.12; g.add(seam);
    g.add(B().add(G.cyl20, '#8a8f98', 0, 0.06, 0, 0, 0, 0, 0.75, 0.36, 0.75).add(G.torus, '#6c727c', 0, 0.24, 0, PI / 2, 0, 0, 0.72, 0.72, 0.6).mesh());
    const sign = label('이 공은 연두색입니다 (노란색 아님)', 2.2, { bg: 'rgba(80,110,20,.94)', fg: '#f4fce3', size: 46, glow: 0.3 });
    sign.position.set(0, 0.5, R + 0.25); g.add(sign);
    put(g, x, z, ry, 1.8);
    K.circle(x, z, R * 0.95);
    talkAt('tennis', '거대 테니스공', x, z, R, 3.2);
  }

  // ---------- 보물 상자 (어~ 오태식이~) ----------
  const chests = [];
  function chest(x, z, ry) {
    const g = new THREE.Group(), n = chests.length;
    const wood = K.grad('#6b4021', '#9a6334', 0, 0.8, 0.08);
    const b = B().add(G.box, wood, 0, 0.175, 0, 0, 0, 0, 1.1, 0.85, 0.72);
    for (const sx of [-0.4, 0.4]) b.add(G.box, '#c9a64a', sx, 0.18, 0, 0, 0, 0, 0.08, 0.86, 0.74);
    for (let k = 0; k < 3; k++) b.add(G.box, '#5a3519', 0, 0.2 + k * 0.15, 0.365, 0, 0, 0, 1.08, 0.015, 0.01);
    b.add(G.box, '#c9a64a', 0, 0.48, 0.375, 0, 0, 0, 0.16, 0.2, 0.04).add(G.cyl8, '#2b2b2b', 0, 0.46, 0.4, PI / 2, 0, 0, 0.025, 0.02, 0.025);
    g.add(b.mesh());
    // 뚜껑: 반원통 (뒤쪽 경첩 기준으로 열림)
    const lid = new THREE.Group();
    const lb = B().addM(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 24, 1, false, 0, PI), wood, K.mat4(0, 0, 0.36, 0, 0, PI / 2, 1, 1, 1));
    for (const sx of [-0.4, 0.4]) lb.addM(new THREE.CylinderGeometry(0.375, 0.375, 0.08, 24, 1, false, 0, PI), '#c9a64a', K.mat4(sx, 0, 0.36, 0, 0, PI / 2, 1, 1, 1));
    lid.add(lb.mesh()); lid.position.set(0, 0.6, -0.36); g.add(lid);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#ffd43b', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    glow.scale.set(2.2, 2.2, 1); glow.position.set(0, 0.9, 0); g.add(glow);
    const st = { lid, glow, open: 0, want: 0 };
    K.anims.push(dt => { st.open += (st.want - st.open) * Math.min(1, dt * 5); lid.rotation.x = -st.open * 1.9; glow.material.opacity = st.open * (0.55 + Math.sin(performance.now() / 300) * 0.15); });
    put(g, x, z, ry, 1.0, 120);
    K.circle(x, z, 0.6);
    chests.push(st);
    K.talkSpots.push({ id: 'chest', name: '보물 상자', x, z, rr: 0.7, h: 1.8, n, chest: st });
  }

  // ---------- 해변: 파라솔 · 선베드 · 모래성 · 수온 측정판 ----------
  function parasol(x, z, ry, col) {
    const g = new THREE.Group();
    const b = B().add(G.cyl8, '#f1f3f5', 0, 1.25, 0, 0, 0, 0, 0.035, 2.5, 0.035).add(G.hemi, '#e8d3a0', 0, -0.02, 0, 0, 0, 0, 0.3, 0.16, 0.3);
    // 줄무늬 천: 부채꼴 12조각, 끝이 물결
    for (let k = 0; k < 12; k++) {
      const a0 = k / 12 * PI * 2, cg = new THREE.ConeGeometry(1.55, 0.55, 4, 1, true, a0, PI * 2 / 12);
      b.addM(cg, k % 2 ? '#ffffff' : col, K.mat4(0, 2.45, 0, 0, 0, 0, 1, 1, 1), null, 20);
      b.add(G.sph, k % 2 ? '#ffffff' : col, Math.sin(a0 + PI / 12) * 1.5, 2.16, Math.cos(a0 + PI / 12) * 1.5, 0, -a0, 0, 0.2, 0.05, 0.14);
    }
    b.add(G.sph, col, 0, 2.75, 0, 0, 0, 0, 0.07, 0.07, 0.07);
    // 선베드 2개
    for (const sx of [-0.85, 0.85]) {
      b.add(G.box, '#f8f9fa', sx, 0.32, 0.15, 0, 0, 0, 0.62, 0.06, 1.5).add(G.box, '#f8f9fa', sx, 0.55, -0.65, -0.75, 0, 0, 0.62, 0.06, 0.6)
        .add(G.box, col, sx, 0.36, 0.25, 0, 0, 0, 0.56, 0.03, 1.2);
      for (const lx of [-0.26, 0.26]) for (const lz of [-0.5, 0.75]) b.add(G.cyl5, '#adb5bd', sx + lx, 0.1, lz, 0, 0, 0, 0.02, 0.44, 0.02);
    }
    // 아이스박스 · 수건
    b.add(G.box, '#339af0', 0, 0.14, 1.05, 0, 0.3, 0, 0.5, 0.48, 0.34).add(G.box, '#f8f9fa', 0, 0.4, 1.05, 0, 0.3, 0, 0.52, 0.06, 0.36);
    g.add(b.mesh());
    put(g, x, z, ry, 1.9, 140);
    K.circle(x, z, 0.12);
    for (const sx of [-0.85, 0.85]) { const [bx, bz] = local(x, z, ry, sx, 0); K.circle(bx, bz, 0.4); }
  }
  function sandCastle(x, z, ry) {
    const g = new THREE.Group(), sand = K.grad('#cfae6e', '#efd9a6', 0, 1.6, 0.08);
    const b = B().add(G.box, sand, 0, 0.2, 0, 0, 0, 0, 2.2, 0.8, 1.6);
    for (const [tx, tz] of [[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]]) {
      b.add(G.cyl12, sand, tx, 0.65, tz, 0, 0, 0, 0.3, 1.3, 0.3).add(G.cone12, '#e2c088', tx, 1.48, tz, 0, 0, 0, 0.34, 0.4, 0.34);
      for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; b.add(G.box, sand, tx + Math.cos(a) * 0.28, 1.33, tz + Math.sin(a) * 0.28, 0, -a, 0, 0.08, 0.1, 0.1); }
    }
    b.add(G.cyl12, sand, 0, 0.95, -0.2, 0, 0, 0, 0.45, 1.3, 0.45).add(G.hemi, '#e2c088', 0, 1.6, -0.2, 0, 0, 0, 0.47, 0.42, 0.47)
      .add(G.box, '#8a6a3a', 0, 0.38, 0.81, 0, 0, 0, 0.42, 0.5, 0.02).add(G.cyl8, '#f1f3f5', 0, 2.2, -0.2, 0, 0, 0, 0.012, 0.9, 0.012);
    for (let k = 0; k < 9; k++) b.add(G.box, sand, -1 + k * 0.25, 0.66, 0.8, 0, 0, 0, 0.12, 0.12, 0.08);
    // 조개 장식
    for (let k = 0; k < 6; k++) b.add(G.hemi, '#f6e6d4', -0.75 + k * 0.3, 0.42, 0.81, PI / 2, 0, 0, 0.07, 0.03, 0.06);
    g.add(b.mesh());
    const flag = K.textPlane('케황', 0.5, { bg: '#7048e8', fg: '#fff', size: 60, glow: 0.3, double: true });
    flag.position.set(0.26, 2.5, -0.2); g.add(flag);
    const t = label('모래성 케황궁 (밀물 주의)', 1.6, { bg: 'rgba(255,248,230,.95)', fg: '#5c3b1e', size: 42 }); t.position.set(0, 0.25, 1.0); t.rotation.x = -0.5; t.scale.setScalar(0.8); g.add(t);
    put(g, x, z, ry, 1.8, 140);
    K.circle(x, z, 1.2);
  }
  function waterTemp(x, z, ry) {
    const g = new THREE.Group();
    g.add(B().add(G.cyl8, '#ced4da', -0.55, 1.1, 0, 0, 0, 0, 0.05, 2.2, 0.05).add(G.cyl8, '#ced4da', 0.55, 1.1, 0, 0, 0, 0, 0.05, 2.2, 0.05)
      .add(G.box, '#1971c2', 0, 1.75, -0.02, 0, 0, 0, 1.35, 1.0, 0.06).mesh());
    const tex = canvasTex(256, 192, (c, w, h) => {
      c.fillStyle = '#e7f5ff'; c.fillRect(0, 0, w, h); c.fillStyle = '#1864ab'; c.font = `900 30px ${K.FONT}`; c.textAlign = 'center'; c.fillText('오늘의 수온', w / 2, 40);
      c.fillStyle = '#fff'; c.fillRect(30, 60, 26, 110); c.strokeStyle = '#1864ab'; c.lineWidth = 3; c.strokeRect(30, 60, 26, 110);
      c.fillStyle = '#fa5252'; c.fillRect(36, 100, 14, 66); c.beginPath(); c.arc(43, 170, 15, 0, 7); c.fill();
      c.fillStyle = '#1864ab'; c.font = `900 44px ${K.FONT}`; c.fillText('적당함', 160, 120); c.font = `700 22px ${K.FONT}`; c.fillText('수온은 적당한가?', 160, 160);
    });
    const pl = basicPlane(tex, 1.25, 0.94); pl.position.set(0, 1.75, 0.02); g.add(pl);
    put(g, x, z, ry, 1.0, 130);
    K.circle(x, z, 0.5);
    talkAt('temp', '수온 측정판', x, z, 0.5, 2.6);
  }

  // ---------- 은평구: 뭉탱이 월드 레슬링 링 (타지리리님 내한 경기 · 매니저 케인) ----------
  function wrestlingRing(x, z, ry) {
    const g = new THREE.Group(), SZ = 4.6, H = 0.9, hs = SZ / 2;
    const b = B();
    b.add(G.box, '#1d1f27', 0, H / 2, 0, 0, 0, 0, SZ + 0.3, H, SZ + 0.3).add(G.box, '#343a40', 0, H - 0.02, 0, 0, 0, 0, SZ + 0.36, 0.06, SZ + 0.36);
    // 코너 기둥 + 턴버클 (청코너 파랑 · 홍코너 빨강)
    const pads = ['#1c7ed6', '#f1f3f5', '#e03131', '#f1f3f5'];
    [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], k) => {
      b.add(G.cyl8, '#adb5bd', sx * hs, H + 0.75, sz * hs, 0, 0, 0, 0.08, 1.5, 0.08).add(G.sph, '#ced4da', sx * hs, H + 1.52, sz * hs, 0, 0, 0, 0.09, 0.06, 0.09)
        .add(G.box, pads[k], sx * (hs - 0.1), H + 0.8, sz * (hs - 0.1), 0, Math.atan2(sx, sz), 0, 0.22, 0.9, 0.16);
    });
    // 로프 3줄 (빨 · 흰 · 파)
    const RC = ['#e03131', '#f8f9fa', '#1c7ed6'];
    [0.45, 0.8, 1.15].forEach((hy, k) => {
      for (const s of [-1, 1]) {
        b.add(G.cyl6, RC[k], 0, H + hy, s * hs, 0, 0, PI / 2, 0.028, SZ, 0.028);
        b.add(G.cyl6, RC[k], s * hs, H + hy, 0, PI / 2, 0, 0, 0.028, SZ, 0.028);
      }
    });
    // 철제 계단 (오른쪽 앞 모서리)
    for (let k = 0; k < 3; k++) b.add(G.box, '#868e96', hs + 0.55, 0.15 + k * 0.28, hs + 0.55 - k * 0.0, 0, PI / 4, 0, 0.9 - k * 0.22, 0.3, 0.55);
    // 타이탄트론: 트러스 기둥 + 화면 틀
    const TZ = -hs - 1.5;
    for (const sx of [-2.25, 2.25]) b.add(G.cyl8, '#495057', sx, 2.25, TZ, 0, 0, 0, 0.09, 4.5, 0.09).add(G.cyl12, '#343a40', sx, 0.06, TZ, 0, 0, 0, 0.3, 0.12, 0.3);
    b.add(G.box, '#212529', 0, 3.25, TZ, 0, 0, 0, 4.3, 2.4, 0.18).add(G.box, '#495057', 0, 4.55, TZ, 0, 0, 0, 4.7, 0.14, 0.24);
    // 조명 2개
    for (const sx of [-1, 1]) b.add(G.cyl6, '#343a40', sx * (hs + 1.3), 1.7, -0.6, 0, 0, 0, 0.06, 3.4, 0.06).add(G.cyl12, '#212529', sx * (hs + 1.15), 3.35, -0.6, 0, 0, sx * 0.9, 0.17, 0.32, 0.17);
    g.add(b.mesh());
    // 매트
    const mat = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#e8ebee'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(120,130,140,${0.04 + (k % 5) * 0.01})`; c.fillRect((k * 61) % w, (k * 37) % h, 3, 3); }
      c.strokeStyle = '#adb5bd'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28);
      c.beginPath(); c.arc(w / 2, h / 2, 150, 0, PI * 2); c.fillStyle = '#5c940d'; c.fill();
      c.beginPath(); c.arc(w / 2, h / 2, 136, 0, PI * 2); c.fillStyle = '#82c91e'; c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
      c.font = `900 64px ${K.FONT}`; c.fillText('뭉탱이', w / 2, h / 2 - 30); c.font = `900 48px ${K.FONT}`; c.fillText('월드', w / 2, h / 2 + 34);
    });
    const mp = new THREE.Mesh(new THREE.PlaneGeometry(SZ + 0.3, SZ + 0.3), new THREE.MeshStandardMaterial({ map: mat, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
    mp.rotation.x = -PI / 2; mp.position.y = H; mp.receiveShadow = true; g.add(mp);
    // 에이프런 글씨
    const ap = label('뭉탱이!  뭉탱이!  뭉탱이!', 3.6, { bg: 'rgba(29,31,39,1)', fg: '#ffe066', size: 60, glow: 0.45 }); ap.position.set(0, H * 0.5, hs + 0.155); ap.scale.setScalar(0.9); g.add(ap);
    const ap2 = label('타지리리님 한판 해요!', 3.0, { bg: 'rgba(29,31,39,1)', fg: '#f8f9fa', size: 56, glow: 0.4 }); ap2.position.set(hs + 0.155, H * 0.5, 0); ap2.rotation.y = PI / 2; ap2.scale.setScalar(0.9); g.add(ap2);
    // 타이탄트론 화면: 입장곡 이퀄라이저
    const scr = canvasTex(512, 288, () => {}), sx2 = scr.image.getContext('2d');
    let acc = 0, ph = 0;
    const draw = t => {
      const w = 512, h = 288; sx2.fillStyle = '#0b0d14'; sx2.fillRect(0, 0, w, h);
      const gr = sx2.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(130,201,30,.35)'); gr.addColorStop(1, 'rgba(28,126,214,.35)'); sx2.fillStyle = gr; sx2.fillRect(0, 0, w, h);
      sx2.textAlign = 'center'; sx2.textBaseline = 'middle'; sx2.fillStyle = '#ffe066'; sx2.font = `900 46px ${K.FONT}`; sx2.fillText('뭉탱이 월드 케인', w / 2, 62);
      sx2.fillStyle = '#e9ecef'; sx2.font = `800 24px ${K.FONT}`; sx2.fillText('♪ 뭉탱이월드 (뭉탱이와 타지리 Remix)', w / 2, 112);
      for (let k = 0; k < 24; k++) { const v = 0.25 + 0.75 * Math.abs(Math.sin(t * (2.1 + (k % 5) * 0.7) + k * 1.7)); const bh = v * 110; sx2.fillStyle = k % 2 ? '#82c91e' : '#ffd43b'; sx2.fillRect(30 + k * 19.2, 262 - bh, 14, bh); }
      scr.needsUpdate = true;
    };
    draw(0);
    const sp = basicPlane(scr, 4.0, 2.25); sp.position.set(0, 3.25, TZ + 0.1); g.add(sp);
    K.anims.push(dt => { acc += dt; ph += dt; if (acc > 0.12) { acc = 0; draw(ph); } });
    for (const sx of [-1, 1]) { const [wx, wz] = local(x, z, ry, sx * (hs + 1.0), -0.6); glowAt(g, sx * (hs + 1.0), 3.25, -0.6, 2.2, wx, wz); }
    put(g, x, z, ry, 4.4);
    K.obox(x, z, SZ + 0.4, SZ + 0.4, ry);
    for (const [lx, lz, r] of [[-2.25, TZ, 0.2], [2.25, TZ, 0.2], [hs + 0.55, hs + 0.55, 0.5], [-(hs + 1.3), -0.6, 0.15], [hs + 1.3, -0.6, 0.15]]) { const [cx, cz] = local(x, z, ry, lx, lz); K.circle(cx, cz, r); }
    const [tx, tz] = local(x, z, ry, 0, hs + 0.2);
    K.talkSpots.push({ id: 'ring', name: '레슬링 링', x: tx, z: tz, rr: 0.4, h: 2.4 });
  }

  // ---------- 은평구: 비밀경제 전광판 (새벽 주식 얘기 방송 제목) ----------
  function stockBoard(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    for (const sx of [-1.95, 1.95]) b.add(G.cyl8, '#495057', sx, 2.1, 0, 0, 0, 0, 0.1, 4.2, 0.1).add(G.box, '#868e96', sx, 0.25, 0, 0, 0, 0, 0.7, 0.5, 0.7).add(G.box, '#5c940d', sx, 0.52, 0, 0, 0, 0, 0.6, 0.06, 0.6);
    b.add(G.box, '#212529', 0, 3.0, -0.02, 0, 0, 0, 4.3, 2.65, 0.26).add(G.box, '#343a40', 0, 4.38, -0.02, 0, 0, 0, 4.4, 0.12, 0.32);
    g.add(b.mesh());
    // 꽃 화분 (받침 위)
    const fb = B({ ao: false });
    for (const sx of [-1.95, 1.95]) for (let k = 0; k < 5; k++) { const a = k * 1.26; fb.add(G.ico, ['#ff6b6b', '#ffd43b', '#f783ac', '#ffffff', '#ff922b'][k], sx + Math.cos(a) * 0.17, 0.66, Math.sin(a) * 0.17, 0, 0, 0, 0.08, 0.06, 0.08); }
    g.add(fb.mesh());
    { const bk = K.zzalPlane('bankrupt', 4.2, 2.6, { glow: 0.15 }); bk.position.set(0, 3.0, -0.165); bk.rotation.y = PI; g.add(bk); }
    const W = 512, Hh = 320, tex = canvasTex(W, Hh, () => {}), c = tex.image.getContext('2d');
    const st = { vals: [], kick: 0, acc: 0, tick: 0 };
    let v = 100; for (let k = 0; k < 18; k++) { v += (Math.sin(k * 1.7) + Math.sin(k * 0.6)) * 2; st.vals.push([v, v + 2]); }
    const items = ['뭉탱지수 ▲', '코코닭 ▲', '겨울배 ▲', '가을게 ▼ 품절', '광고뿅 ▲', '前 스틱틱님 ▼', '왕코노래방 ▲', '한탕이 인형 ▲'];
    const draw = () => {
      c.fillStyle = '#0b0e16'; c.fillRect(0, 0, W, Hh);
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#ffe066'; c.font = `900 30px ${K.FONT}`; c.fillText('비밀경제 · 뭉탱지수', 16, 28);
      const last = st.vals[st.vals.length - 1][1], first = st.vals[0][0], up = last >= first;
      c.textAlign = 'right'; c.fillStyle = up ? '#ff6b6b' : '#4dabf7'; c.font = `900 28px ${K.FONT}`; c.fillText(`${last.toFixed(1)} ${up ? '▲' : '▼'}`, W - 16, 28);
      let lo = 1e9, hi = -1e9; for (const [o, cl] of st.vals) { lo = Math.min(lo, o, cl); hi = Math.max(hi, o, cl); }
      const pad = (hi - lo) * 0.15 + 2, y = vv => 256 - (vv - lo + pad) / (hi - lo + pad * 2) * 196;
      c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(16, 64 + k * 48); c.lineTo(W - 16, 64 + k * 48); c.stroke(); }
      st.vals.forEach(([o, cl], k) => {
        const cx = 30 + k * 26.5, rise = cl >= o; c.fillStyle = c.strokeStyle = rise ? '#ff6b6b' : '#4dabf7'; // 한국식: 오르면 빨강, 내리면 파랑
        c.lineWidth = 2; c.beginPath(); c.moveTo(cx, y(Math.max(o, cl)) - 6); c.lineTo(cx, y(Math.min(o, cl)) + 6); c.stroke();
        const y0 = y(Math.max(o, cl)), y1 = y(Math.min(o, cl)); c.fillRect(cx - 7, y0, 14, Math.max(2, y1 - y0));
      });
      c.fillStyle = '#1b2030'; c.fillRect(0, 276, W, 44);
      c.textAlign = 'left'; c.font = `800 22px ${K.FONT}`;
      const s = items.join('     '), wdt = c.measureText(s + '     ').width, off = -((st.tick * 6) % wdt);
      for (let k = 0; k < 3; k++) { let px = off + k * wdt; for (const it of items) { c.fillStyle = it.includes('▲') ? '#ff8787' : '#74c0fc'; c.fillText(it, px, 298); px += c.measureText(it + '     ').width; } }
      tex.needsUpdate = true;
    };
    draw();
    let rd = 0;
    K.anims.push(dt => {
      st.acc += dt; st.tick += dt * 8; rd += dt;
      if (st.acc >= 0.6) {
        st.acc = 0;
        const lastC = st.vals[st.vals.length - 1][1], bias = st.kick > 0 ? 6 : st.kick < 0 ? -6 : (Math.random() - 0.5) * 0.6;
        st.kick -= Math.sign(st.kick); st.vals.shift(); st.vals.push([lastC, lastC + (Math.random() - 0.5) * 5 + bias]);
      }
      if (rd >= 0.12) { rd = 0; draw(); }
    });
    const sp = basicPlane(tex, 4.0, 2.5); sp.position.set(0, 3.0, 0.115); g.add(sp);
    const sub = label('[케인] 비밀경제 · 새벽에만 열림', 1.9, { bg: 'rgba(33,37,41,.95)', fg: '#ffe066', size: 44 }); sub.position.set(0, 1.45, 0.06); g.add(sub);
    g.add(B().add(G.box, '#495057', 0, 1.45, 0, 0, 0, 0, 2.0, 0.34, 0.08).mesh());
    put(g, x, z, ry, 2.4);
    wall(x, z, ry, 4.3, 0.4);
    K.talkSpots.push({ id: 'stock', name: '비밀경제 전광판', x, z, rr: 0.5, h: 4.6, board: st });
  }

  // ---------- 마을: 승부예측 게시판 (예측 성공!) ----------
  function predictBoard(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    for (const sx of [-1.15, 1.15]) b.add(G.box, '#6b4a2b', sx, 1.2, 0, 0, 0, 0, 0.14, 2.4, 0.14);
    b.add(G.box, '#8a5a34', 0, 1.55, -0.02, 0, 0, 0, 2.2, 1.55, 0.1).add(G.box, '#5a3a1a', 0, 2.36, -0.02, 0, 0, 0, 2.3, 0.08, 0.16).add(G.box, '#5a3a1a', 0, 0.74, -0.02, 0, 0, 0, 2.3, 0.08, 0.16)
      .addM(K.prism(2.6, 0.7, 0.4), '#7a2e1d', K.mat4(0, 2.42, -0.02, 0, 0, 0, 1, 1, 1));
    g.add(b.mesh());
    const W = 448, Hh = 320, tex = canvasTex(W, Hh, () => {}), c = tex.image.getContext('2d');
    const st = { win: 0.6, bet: null, msg: '', dirty: true };
    const draw = () => {
      c.fillStyle = '#c99a63'; c.fillRect(0, 0, W, Hh);
      for (let k = 0; k < 700; k++) { c.fillStyle = `rgba(90,55,20,${0.08 + (k % 4) * 0.03})`; c.fillRect((k * 71) % W, (k * 43) % Hh, 2, 2); }
      c.fillStyle = '#fffdf6'; c.fillRect(20, 16, W - 40, Hh - 32);
      c.fillStyle = '#e03131'; c.beginPath(); c.arc(W / 2, 22, 7, 0, PI * 2); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#212529'; c.font = `900 32px ${K.FONT}`; c.fillText('승부예측 · 다음 보스전', W / 2, 54);
      const wp = Math.round(st.win * 100), bar = (y, col, txt, p) => { c.fillStyle = '#e9ecef'; c.fillRect(44, y, W - 88, 46); c.fillStyle = col; c.fillRect(44, y, (W - 88) * p / 100, 46); c.fillStyle = '#212529'; c.font = `800 24px ${K.FONT}`; c.textAlign = 'left'; c.fillText(txt, 56, y + 24); c.textAlign = 'right'; c.fillText(p + '%', W - 56, y + 24); };
      bar(92, '#74c0fc', '케저씨 승리', wp); bar(152, '#faa2c1', '케저씨 패배', 100 - wp);
      c.textAlign = 'center'; c.font = `800 22px ${K.FONT}`; c.fillStyle = '#495057';
      c.fillText(st.msg || (st.bet ? `내 예측: ${st.bet} (진행 중)` : '예측 참여 5,000원 · 맞히면 12,000원'), W / 2, 230);
      c.fillStyle = st.msg.includes('성공') ? '#2f9e44' : '#868e96'; c.font = `900 30px ${K.FONT}`; c.fillText(st.msg.includes('성공') ? '예측 성공!' : st.msg.includes('실패') ? '예측 실패...' : '', W / 2, 272);
      tex.needsUpdate = true; st.dirty = false;
    };
    K.anims.push(() => { if (st.dirty) draw(); });
    draw();
    const sp = basicPlane(tex, 2.0, 1.43); sp.position.set(0, 1.55, 0.04); g.add(sp);
    put(g, x, z, ry, 1.5);
    wall(x, z, ry, 2.3, 0.2);
    K.talkSpots.push({ id: 'predict', name: '승부예측 게시판', x, z, rr: 0.4, h: 3.0, board: st });
  }

  // ---------- 동인천 가는 길: 뭉탱 편의점 1+1 매대 (당누) ----------
  function martStand(x, z, ry) {
    const g = new THREE.Group();
    const b = B(), R = K.rng(51);
    // 매대 + 냉장고
    b.add(G.box, '#f1f3f5', -0.7, 0.5, 0, 0, 0, 0, 1.8, 1.0, 0.8).add(G.box, '#ced4da', -0.7, 1.02, 0, 0, 0, 0, 1.86, 0.05, 0.86)
      .add(G.box, '#2f9e44', -0.7, 0.5, 0.405, 0, 0, 0, 1.8, 0.16, 0.02);
    for (let k = 0; k < 3; k++) b.add(G.box, '#dee2e6', -0.7, 1.4 + k * 0.42, -0.25, 0, 0, 0, 1.8, 0.04, 0.42);
    b.add(G.box, '#adb5bd', -1.62, 1.85, -0.25, 0, 0, 0, 0.05, 1.7, 0.45).add(G.box, '#adb5bd', 0.22, 1.85, -0.25, 0, 0, 0, 0.05, 1.7, 0.45).add(G.box, '#ced4da', -0.7, 1.85, -0.46, 0, 0, 0, 1.86, 1.7, 0.04);
    for (let k = 0; k < 3; k++) for (let i = 0; i < 7; i++) {
      const cols = ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#f783ac', '#ff922b', '#b197fc'];
      if (R() < 0.5) b.add(G.box, cols[(i + k * 3) % 7], -1.45 + i * 0.25, 1.53 + k * 0.42, -0.25, 0, 0, 0, 0.18, 0.22, 0.24);
      else b.add(G.cyl12, cols[(i + k * 2) % 7], -1.45 + i * 0.25, 1.54 + k * 0.42, -0.25, 0, 0, 0, 0.065, 0.24, 0.065).add(G.cyl12, '#f1f3f5', -1.45 + i * 0.25, 1.68 + k * 0.42, -0.25, 0, 0, 0, 0.03, 0.05, 0.03);
    }
    // 아이스크림 냉장고 (유리 뚜껑)
    b.add(G.box, '#e7f5ff', 1.05, 0.42, 0.05, 0, 0, 0, 1.2, 0.84, 0.75).add(G.box, '#1c7ed6', 1.05, 0.42, 0.43, 0, 0, 0, 1.2, 0.22, 0.02);
    for (let i = 0; i < 8; i++) b.add(G.box, ['#69db7c', '#ffd8a8', '#f783ac', '#fff3bf'][i % 4], 0.6 + (i % 4) * 0.3, 0.86, -0.15 + (i >> 2) * 0.35, 0, R(), 0, 0.22, 0.05, 0.1);
    // 줄무늬 차양 + 기둥
    for (let k = 0; k < 8; k++) b.add(G.box, k % 2 ? '#ffffff' : '#2f9e44', -1.35 + k * 0.42, 2.95, 0.25, -0.22, 0, 0, 0.42, 0.05, 1.3);
    for (const sx of [-1.6, 1.55]) b.add(G.cyl6, '#868e96', sx, 1.45, 0.82, 0, 0, 0, 0.04, 2.9, 0.04);
    g.add(b.mesh());
    const glass = new THREE.Mesh(G.box, K.glassMat); glass.scale.set(1.12, 0.02, 0.66); glass.position.set(1.05, 0.915, 0.05); g.add(glass);
    const sign = label('뭉탱 편의점 · 1+1은 당연히 누려야 할 권리', 3.0, { bg: 'rgba(47,158,68,.96)', fg: '#ffffff', size: 48, glow: 0.4 }); sign.position.set(0, 3.25, 0.92); sign.rotation.x = -0.2; sign.scale.setScalar(0.85); g.add(sign);
    for (const [px, py] of [[-1.2, 1.36], [-0.3, 1.78], [-1.0, 2.2]]) { const t = label('1+1', 0.28, { bg: 'rgba(255,212,59,1)', fg: '#c92a2a', size: 44 }); t.position.set(px, py, -0.03); g.add(t); }
    const t2 = label('당누!', 0.6, { bg: 'rgba(255,212,59,1)', fg: '#c92a2a', size: 50 }); t2.position.set(-0.7, 0.5, 0.42); g.add(t2);
    put(g, x, z, ry, 2.0);
    wall(x, z, ry, 3.3, 0.45);
    const [tx, tz] = local(x, z, ry, -0.7, 0.4);
    K.talkSpots.push({ id: 'mart', name: '뭉탱 편의점', x: tx, z: tz, rr: 0.4, h: 2.3 });
  }

  // ---------- 들판: 고장 난 라디오 (같은 말을 또 함) ----------
  function brokenRadio(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    // 벤치
    for (let k = 0; k < 3; k++) b.add(G.box, '#a8794a', 0, 0.48, -0.18 + k * 0.17, 0, 0, 0, 1.8, 0.05, 0.14);
    for (let k = 0; k < 2; k++) b.add(G.box, '#a8794a', 0, 0.75 + k * 0.17, -0.31, -0.18, 0, 0, 1.8, 0.12, 0.04);
    for (const sx of [-0.78, 0.78]) b.add(G.box, '#3d3f46', sx, 0.24, 0, 0, 0, 0, 0.06, 0.48, 0.5).add(G.box, '#3d3f46', sx, 0.7, -0.33, -0.18, 0, 0, 0.06, 0.55, 0.05);
    // 라디오: 나무 몸통 · 손잡이 · 다이얼 · 안테나
    b.add(G.box, '#8a5a34', 0.35, 0.69, 0.02, 0, -0.15, 0, 0.62, 0.38, 0.24).add(G.cyl6, '#3d3f46', 0.35, 0.94, 0.02, 0, -0.15, PI / 2, 0.02, 0.42, 0.02)
      .add(G.cyl12, '#e9ecef', 0.53, 0.66, 0.155, PI / 2, 0, 0, 0.06, 0.03, 0.06).add(G.cyl12, '#e9ecef', 0.53, 0.78, 0.155, PI / 2, 0, 0, 0.04, 0.03, 0.04)
      .add(G.cyl5, '#ced4da', 0.15, 1.08, 0.0, 0, 0, 0.5, 0.008, 0.6, 0.008);
    g.add(b.mesh());
    const grill = canvasTex(128, 96, (c, w, h) => { c.fillStyle = '#d8c3a5'; c.fillRect(0, 0, w, h); c.fillStyle = '#6b4a2b'; for (let yy = 6; yy < h; yy += 8) for (let xx = 6; xx < w; xx += 8) { c.beginPath(); c.arc(xx, yy, 2.2, 0, PI * 2); c.fill(); } });
    const gp = basicPlane(grill, 0.3, 0.26); gp.position.set(0.25, 0.69, 0.137); gp.rotation.y = -0.15; g.add(gp);
    const led = new THREE.Mesh(G.sph, new THREE.MeshStandardMaterial({ color: '#ff6b6b', emissive: '#ff2d2d', emissiveIntensity: 1 })); led.scale.setScalar(0.018); led.position.set(0.53, 0.86, 0.155); g.add(led);
    const st = { talk: 0 };
    const notes = [0, 1, 2].map(k => { const sp = label('♪', 0.25, { bg: 'rgba(0,0,0,0)', fg: '#495057', size: 60, glow: 0.2 }); g.add(sp); return sp; });
    K.anims.push((dt, t) => { led.material.emissiveIntensity = Math.sin(t * 9) > 0.2 ? 1.6 : 0.1; notes.forEach((n, k) => { const u = (t * 0.45 + k / 3) % 1; n.position.set(0.35 + Math.sin(u * 6 + k) * 0.15, 1.0 + u * 0.8, 0.05); n.material.opacity = Math.sin(u * PI) * (st.talk > 0 ? 1 : 0.6); }); st.talk = Math.max(0, st.talk - dt); });
    const sg = label('고장 난 라디오 · 같은 말 또 함', 1.5, { bg: 'rgba(60,40,15,.95)', fg: '#ffe8a3', size: 44 }); sg.position.set(-0.4, 0.34, 0.27); sg.scale.setScalar(0.7); g.add(sg);
    put(g, x, z, ry, 1.3);
    wall(x, z, ry, 1.8, 0.3);
    const [tx, tz] = local(x, z, ry, 0.35, 0.05);
    K.talkSpots.push({ id: 'radio', name: '고장 난 라디오', x: tx, z: tz, rr: 0.35, h: 1.5, radio: st });
  }

  // ---------- 동인천 가는 길: 쏘울 드링크 자판기 ----------
  function vending(x, z, ry) {
    const g = new THREE.Group(); { const S = K.BY_ID.station; if (Math.hypot(x - S.x, z - S.z) < 24) { x = S.x + 9.4; z = S.z + 9.45; ry = PI; } }
    const b = B();
    const one = (ox, col, top) => {
      b.add(G.box, col, ox, 0.98, 0, 0, 0, 0, 0.95, 1.96, 0.78).add(G.box, '#212529', ox, 0.05, 0, 0, 0, 0, 0.97, 0.1, 0.8)
        .add(G.box, '#f1f3f5', ox - 0.1, 1.2, 0.405, 0, 0, 0, 0.62, 1.05, 0.02).add(G.box, '#212529', ox - 0.1, 0.28, 0.4, 0, 0, 0, 0.55, 0.18, 0.04)
        .add(G.box, '#ced4da', ox + 0.33, 1.05, 0.4, 0, 0, 0, 0.16, 0.55, 0.03).add(G.box, '#212529', ox - 0.1, 0.655, 0.47, 0, 0, 0, 0.72, 0.04, 0.16).add(G.box, '#212529', ox - 0.1, 1.745, 0.47, 0, 0, 0, 0.72, 0.04, 0.16)
        .add(G.box, '#212529', ox - 0.44, 1.2, 0.47, 0, 0, 0, 0.04, 1.13, 0.16).add(G.box, '#212529', ox + 0.24, 1.2, 0.47, 0, 0, 0, 0.04, 1.13, 0.16);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
        b.add(G.cyl12, top[(i + r) % top.length], ox - 0.33 + i * 0.15, 0.82 + r * 0.33, 0.47, 0, 0, 0, 0.05, 0.17, 0.05).add(G.box, '#dee2e6', ox - 0.1, 0.725 + r * 0.33, 0.47, 0, 0, 0, 0.64, 0.02, 0.12);
        b.add(G.box, '#ff6b6b', ox + 0.33, 0.85 + r * 0.14 + i * 0.03, 0.42, 0, 0, 0, 0.05, 0.03, 0.02);
      }
    };
    one(-0.5, '#c92a2a', ['#ffd43b', '#ff922b', '#f8f9fa']);
    one(0.5, '#1c7ed6', ['#69db7c', '#d8b468', '#f8f9fa']);
    g.add(b.mesh());
    for (const ox of [-0.6, 0.4]) { const gl = new THREE.Mesh(G.box, K.glassMat); gl.scale.set(0.63, 1.03, 0.02); gl.position.set(ox, 1.2, 0.575); g.add(gl); }
    const s1 = label('쏘울 드링크', 0.9, { bg: 'rgba(255,255,255,1)', fg: '#c92a2a', size: 52, glow: 0.7 }); s1.position.set(-0.5, 1.83, 0.395); g.add(s1);
    const s2 = label('겨울배 주스', 0.9, { bg: 'rgba(255,255,255,1)', fg: '#1c7ed6', size: 52, glow: 0.7 }); s2.position.set(0.5, 1.83, 0.395); g.add(s2);
    const [wx, wz] = local(x, z, ry, 0, 0.6); glowAt(g, 0, 1.4, 0.6, 2.0, wx, wz);
    put(g, x, z, ry, 1.3);
    wall(x, z, ry, 2.0, 0.42);
    const [tx, tz] = local(x, z, ry, -0.5, 0.4);
    K.talkSpots.push({ id: 'vend', name: '자판기', x: tx, z: tz, rr: 0.4, h: 2.3 });
  }

  // ---------- 동인천 가는 길: 인천 기타 오케스트라 (TTS가 읽어 준 그 이름) ----------
  function guitar(b, m) {
    b.addM(G.sph, '#c47a32', m.clone().multiply(K.mat4(0, 0.2, 0, 0, 0, 0, 0.17, 0.2, 0.06)))
      .addM(G.sph, '#c47a32', m.clone().multiply(K.mat4(0, 0.42, 0, 0, 0, 0, 0.13, 0.13, 0.055)))
      .addM(G.cyl12, '#2b2622', m.clone().multiply(K.mat4(0, 0.3, 0.05, PI / 2, 0, 0, 0.045, 0.02, 0.045)))
      .addM(G.box, '#5a3a1a', m.clone().multiply(K.mat4(0, 0.78, 0.02, 0, 0, 0, 0.05, 0.6, 0.03)))
      .addM(G.box, '#3d2c1e', m.clone().multiply(K.mat4(0, 1.12, 0.02, 0, 0, 0, 0.08, 0.13, 0.03)));
  }
  function orchestra(x, z, ry) {
    const g = new THREE.Group(), R0 = 2.7;
    const b = B();
    b.add(G.cyl20, '#e9ecef', 0, 0.2, 0, 0, 0, 0, R0, 0.4, R0).add(G.cyl20, '#ced4da', 0, 0.42, 0, 0, 0, 0, R0 + 0.05, 0.04, R0 + 0.05);
    for (let k = 0; k < 3; k++) b.add(G.box, '#dee2e6', 0, 0.065 + k * 0.13, R0 + 0.22 - k * 0.15, 0, 0, 0, 1.4, 0.13, 0.3);
    const roof = new THREE.ConeGeometry(1, 1, 8, 1);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2 + PI / 8; b.add(G.cyl8, '#f8f9fa', Math.sin(a) * (R0 - 0.2), 1.85, Math.cos(a) * (R0 - 0.2), 0, 0, 0, 0.08, 2.9, 0.08); }
    b.addM(roof, '#c92a2a', K.mat4(0, 3.75, 0, 0, PI / 8, 0, R0 + 0.35, 1.3, R0 + 0.35)).add(G.cyl12, '#f8f9fa', 0, 3.27, 0, 0, 0, 0, R0 + 0.1, 0.12, R0 + 0.1).add(G.sph, '#f5c542', 0, 4.45, 0, 0, 0, 0, 0.14, 0.14, 0.14);
    // 의자 5개 + 기대 놓은 기타 + 보면대
    for (let k = 0; k < 5; k++) {
      const a = -0.9 + k * 0.45, cx = Math.sin(a) * 1.6, cz = -Math.cos(a) * 1.6 + 0.5, fa = -a * 0.6;
      const m = new THREE.Matrix4().makeTranslation(cx, 0.44, cz).multiply(new THREE.Matrix4().makeRotationY(fa));
      b.addM(G.box, '#343a40', m.clone().multiply(K.mat4(0, 0.45, 0, 0, 0, 0, 0.42, 0.05, 0.42))).addM(G.box, '#343a40', m.clone().multiply(K.mat4(0, 0.75, -0.2, 0, 0, 0, 0.42, 0.5, 0.04)));
      for (const [lx, lz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) b.addM(G.cyl5, '#868e96', m.clone().multiply(K.mat4(lx, 0.22, lz, 0, 0, 0, 0.02, 0.44, 0.02)));
      guitar(b, m.clone().multiply(new THREE.Matrix4().makeTranslation(0.05, 0.47, 0.05)).multiply(new THREE.Matrix4().makeRotationX(-0.28)));
      const sm = new THREE.Matrix4().makeTranslation(cx + Math.sin(fa) * 0.7, 0.44, cz + Math.cos(fa) * 0.7).multiply(new THREE.Matrix4().makeRotationY(fa + PI));
      b.addM(G.cyl5, '#495057', sm.clone().multiply(K.mat4(0, 0.5, 0, 0, 0, 0, 0.015, 1.0, 0.015))).addM(G.box, '#212529', sm.clone().multiply(K.mat4(0, 1.05, 0, -0.5, 0, 0, 0.36, 0.26, 0.015)));
    }
    g.add(b.mesh());
    const sg = label('인천 기타 오케스트라', 2.2, { bg: 'rgba(201,42,42,.95)', fg: '#fff5f5', size: 60, glow: 0.4 }); sg.position.set(0, 2.98, R0 + 0.12); sg.scale.setScalar(0.8); g.add(sg);
    const sg2 = label('(TTS가 읽어 준 이름 그대로) 오늘의 단원: 0명', 2.0, { bg: 'rgba(255,250,235,.95)', fg: '#5c3b1e', size: 40 }); sg2.position.set(0, 0.2, R0 + 0.01); sg2.scale.setScalar(0.65); g.add(sg2);
    const notes = [0, 1, 2, 3].map(k => { const sp = label(k % 2 ? '♪' : '♫', 0.35, { bg: 'rgba(0,0,0,0)', fg: '#c92a2a', size: 60, glow: 0.5 }); g.add(sp); return sp; });
    const st = { play: 0 };
    K.anims.push((dt, t) => { st.play = Math.max(0, st.play - dt); notes.forEach((n, k) => { const u = (t * 0.35 + k / 4) % 1; n.visible = st.play > 0; n.position.set(Math.sin(k * 1.7 + u * 3) * 1.4, 1.2 + u * 1.8, Math.cos(k * 1.7) * 0.8 - 0.4); n.material.opacity = Math.sin(u * PI); }); });
    put(g, x, z, ry, 3.2);
    K.circle(x, z, R0 + 0.1);
    const [tx, tz] = local(x, z, ry, 0, R0 + 0.3);
    K.talkSpots.push({ id: 'orch', name: '인천 기타 오케스트라', x: tx, z: tz, rr: 0.5, h: 3.4, orch: st });
  }

  // ---------- 풍경 생물: 나비 · 갈매기 · 뭉탱이호 ----------
  function life() {
    const R = K.rng(808);
    // 나비: 왼쪽 · 오른쪽 날개를 각각 인스턴스로 (날갯짓 따로)
    const wingTex = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(28, 22, 26, 18, 0.3, 0, PI * 2); c.fill(); c.beginPath(); c.ellipse(24, 46, 18, 14, -0.3, 0, PI * 2); c.fill(); c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(36, 20, 5, 0, PI * 2); c.fill(); });
    const wg = new THREE.PlaneGeometry(0.16, 0.16); wg.translate(0.08, 0, 0); wg.rotateX(-PI / 2);
    const wm = new THREE.MeshStandardMaterial({ map: wingTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
    const N = 36, WL = new THREE.InstancedMesh(wg, wm, N), WR = new THREE.InstancedMesh(wg, wm, N);
    const bf = [], spots = [];
    for (const [ax, az] of [[-28, 28], [24, 36], [-42, -8], [46, -18], [4, 44], [-18, -42], [62, 30], [-60, 22], [30, -50], [-50, -46], [12, 28], [-30, 2]]) {
      const h = K.heightAt(ax, az); if (h < 0.8 || K.regionAt(ax, az).id === 'snow') continue; spots.push([ax, az]);
    }
    const cols = ['#ffffff', '#ffe066', '#ffa94d', '#a5d8ff', '#fcc2d7'];
    for (let i = 0; i < N; i++) { const s = spots[i % spots.length]; bf.push({ ax: s[0] + (R() - 0.5) * 6, az: s[1] + (R() - 0.5) * 6, p: R() * 10, sp: 0.6 + R() * 0.5, r: 1.5 + R() * 2.5 }); const c = new THREE.Color(cols[i % cols.length]); WL.setColorAt(i, c); WR.setColorAt(i, c); }
    for (const m of [WL, WR]) { m.frustumCulled = false; m.castShadow = false; K.scene.add(m); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
    K.anims.push((dt, t) => {
      const show = !K.day || K.day.n < 0.55; WL.visible = WR.visible = show; if (!show) return;
      for (let i = 0; i < N; i++) {
        const o = bf[i], u = t * o.sp + o.p;
        const x = o.ax + Math.sin(u) * o.r + Math.sin(u * 2.3) * 0.6, z = o.az + Math.cos(u * 0.8) * o.r;
        const dx = Math.cos(u) * o.r, dz = -Math.sin(u * 0.8) * o.r * 0.8, yaw = Math.atan2(dx, dz);
        P.set(x, K.heightAt(x, z) + 0.9 + Math.sin(u * 3.1) * 0.35, z);
        const flap = Math.sin(t * 22 + o.p * 7) * 0.9 + 0.2;
        E.set(0, yaw, flap); Q.setFromEuler(E); M.compose(P, Q, S1); WL.setMatrixAt(i, M);
        E.set(0, yaw + PI, flap); Q.setFromEuler(E); M.compose(P, Q, S1); WR.setMatrixAt(i, M);
      }
      WL.instanceMatrix.needsUpdate = WR.instanceMatrix.needsUpdate = true;
    });
    // 갈매기: 해변 위를 빙빙 돎
    const Bc = K.BY_ID.beach;
    const gullG = B({ ao: false }).add(G.sph, '#f8f9fa', 0, 0, 0, 0, 0, 0, 0.12, 0.11, 0.32).add(G.sph, '#f8f9fa', 0, 0.05, 0.28, 0, 0, 0, 0.08, 0.08, 0.09)
      .add(G.cone8, '#f59f00', 0, 0.04, 0.4, PI / 2, 0, 0, 0.025, 0.09, 0.025).add(G.box, '#dee2e6', 0, 0, -0.32, 0, 0, 0, 0.18, 0.02, 0.12).geo();
    const wingG = B({ ao: false }).add(G.box, '#e9ecef', 0.32, 0, 0, 0, 0, 0, 0.64, 0.02, 0.2).add(G.box, '#343a40', 0.7, 0, -0.02, 0, 0, 0, 0.14, 0.021, 0.17).geo();
    const gulls = [];
    for (let i = 0; i < 7; i++) {
      const gg = new THREE.Group(), body = new THREE.Mesh(gullG, K.MAT), wl = new THREE.Mesh(wingG, K.MAT), wr = new THREE.Mesh(wingG, K.MAT);
      wr.scale.x = -1; wl.position.y = wr.position.y = 0.03; gg.add(body, wl, wr); gg.scale.setScalar(1.3); K.scene.add(gg);
      gulls.push({ gg, wl, wr, r: 9 + R() * 14, h: 12 + R() * 7, sp: (0.18 + R() * 0.12) * (i % 2 ? 1 : -1), p: R() * 6.28, cx: Bc.x + (R() - 0.5) * 16, cz: Bc.z + (R() - 0.5) * 16 });
    }
    K.anims.push((dt, t) => {
      for (const o of gulls) {
        const a = t * o.sp + o.p; o.gg.position.set(o.cx + Math.cos(a) * o.r, o.h + Math.sin(t * 0.7 + o.p) * 1.2, o.cz + Math.sin(a) * o.r);
        o.gg.rotation.set(0, -a + (o.sp > 0 ? 0 : PI), (o.sp > 0 ? -0.35 : 0.35));
        const f = (Math.sin(t * 0.9 + o.p) > 0.4) ? Math.sin(t * 9 + o.p) * 0.6 : 0.08;
        o.wl.rotation.z = f; o.wr.rotation.z = -f;
      }
    });
    // 뭉탱이호: 해변 앞바다에 떠 있는 작은 배
    let bx = null, bz = null;
    for (let k = 0; k < 160 && bx == null; k++) { const a = k * 0.39, d = 22 + (k % 8) * 3, px = Bc.x + Math.cos(a) * d, pz = Bc.z + Math.sin(a) * d; if (Math.abs(px) < 186 && Math.abs(pz) < 186 && K.heightAt(px, pz) < -2.2 && K.heightAt(px + 2.6, pz) < -1.5 && K.heightAt(px - 2.6, pz) < -1.5 && K.heightAt(px, pz + 2.6) < -1.5 && K.heightAt(px, pz - 2.6) < -1.5) { bx = px; bz = pz; } }
    if (bx != null) {
      const boat = new THREE.Group(), hb = B();
      hb.add(G.box, '#1c7ed6', 0, 0.35, 0, 0, 0, 0, 1.6, 0.7, 3.6).addM(K.prism(0.7, 1.6, 1.0), '#1c7ed6', new THREE.Matrix4().makeTranslation(0, 0.35, 1.8).multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))))
        .add(G.box, '#f8f9fa', 0, 0.62, 0, 0, 0, 0, 1.64, 0.12, 3.62).add(G.box, '#8a5a34', 0, 0.71, 0.2, 0, 0, 0, 1.4, 0.04, 3.2)
        .add(G.box, '#f8f9fa', 0, 1.15, -0.8, 0, 0, 0, 1.1, 0.85, 1.1).add(G.box, '#c92a2a', 0, 1.62, -0.8, 0, 0, 0, 1.25, 0.1, 1.25)
        .add(G.cyl6, '#dee2e6', 0, 2.3, -0.8, 0, 0, 0, 0.03, 1.4, 0.03);
      for (const sx of [-1, 1]) hb.add(G.box, '#74c0fc', sx * 0.56, 1.25, -0.8, 0, 0, 0, 0.01, 0.3, 0.5);
      boat.add(hb.mesh());
      const nm = label('뭉탱이호', 1.0, { bg: 'rgba(255,255,255,1)', fg: '#1864ab', size: 54, glow: 0.2 }); nm.position.set(0.81, 0.42, 0.4); nm.rotation.y = PI / 2; boat.add(nm);
      const nm2 = label('뭉탱이호', 1.0, { bg: 'rgba(255,255,255,1)', fg: '#1864ab', size: 54, glow: 0.2 }); nm2.position.set(-0.81, 0.42, 0.4); nm2.rotation.y = -PI / 2; boat.add(nm2);
      const flag = label('ㅁㅌㅇ', 0.5, { bg: 'rgba(130,201,30,1)', fg: '#fff', size: 50, double: true }); flag.position.set(0.26, 2.85, -0.8); boat.add(flag);
      boat.position.set(bx, -0.2, bz); boat.rotation.y = 0.15; K.scene.add(boat); K.cull(boat, 260);
      const by = boat.rotation.y;
      K.anims.push((dt, t) => { boat.position.y = -0.25 + Math.sin(t * 0.9) * 0.12; boat.rotation.set(Math.sin(t * 0.7) * 0.05, by + Math.sin(t * 0.13) * 0.2, Math.sin(t * 0.8 + 1) * 0.06); });
      placed.push(['boat', +bx.toFixed(1), +bz.toFixed(1), 0]);
    }
  }

  // ---------- 늪: 선발대 캠프 (선발대에게 영광을!) ----------
  function campfireFx(g, fx, fz, wx, wz) {
    // 불꽃: 더하기 섞기 원뿔 3겹 + 빛 + 연기
    const fl = [['#ff6b1a', 0.34, 0.95], ['#ffb02e', 0.24, 0.75], ['#fff1a8', 0.12, 0.5]].map(([c, r, h], k) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.scale.set(r, h, r); m.position.set(fx, 0.42 + h / 2, fz); m.renderOrder = 3; g.add(m); return { m, r, h, k };
    });
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#ff922b', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
    halo.scale.set(2.6, 2.6, 1); halo.position.set(fx, 0.9, fz); g.add(halo);
    glowAt(g, fx, 1.0, fz, 2.2, wx, wz);
    const smoke = [0, 1, 2, 3, 4].map(k => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.smokeTex(), color: '#d7d9dc', transparent: true, depthWrite: false, opacity: 0 })); g.add(sp); return sp; });
    K.anims.push((dt, t) => {
      for (const f of fl) { const w = 1 + Math.sin(t * (9 + f.k * 3) + f.k) * 0.12 + Math.sin(t * 17 + f.k * 2) * 0.06; f.m.scale.set(f.r * (2 - w), f.h * w, f.r * (2 - w)); f.m.position.y = 0.42 + f.h * w / 2; f.m.rotation.y = t * (0.8 + f.k); }
      halo.material.opacity = 0.5 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23) * 0.05;
      smoke.forEach((sp, k) => { const u = (t * 0.22 + k / 5) % 1; sp.position.set(fx + Math.sin(u * 5 + k) * 0.25 * u, 1.3 + u * 3.4, fz + Math.cos(u * 4 + k) * 0.2 * u); const s = 0.5 + u * 1.6; sp.scale.set(s, s, 1); sp.material.opacity = Math.sin(u * PI) * 0.32; });
    });
  }
  function tent(b, lx, lz, rot, col, dark) {
    // 삼각 텐트: 용마루가 로컬 x 방향, 앞문은 +x 끝
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(lx, 0, lz);
    b.addM(K.prism(2.5, 2.3, 1.65), col, m.clone().multiply(K.mat4(0, 0.02, 0, 0, 0, 0, 1, 1, 1)));
    b.addM(K.prism(0.03, 1.15, 0.95), dark, m.clone().multiply(K.mat4(1.262, 0.02, 0, 0, 0, 0, 1, 1, 1)));
    b.addM(G.box, col, m.clone().multiply(K.mat4(1.27, 0.55, 0.62, 0, -0.55, 0, 0.02, 1.05, 0.72)));   // 걷어 올린 문 천
    for (const sx of [-1, 1]) {
      b.addM(G.cyl6, '#6b4a2b', m.clone().multiply(K.mat4(sx * 1.32, 0.86, 0, 0, 0, 0, 0.035, 1.72, 0.035)));
      for (const sz of [-1, 1]) b.addM(G.cyl5, '#cfc6b0', m.clone().multiply(K.mat4(sx * 1.32, 0.86, sz * 0.575, -sz * 0.59, 0, 0, 0.008, 2.07, 0.008)));
      for (const sz of [-1, 1]) b.addM(G.cyl5, '#8a6a3a', m.clone().multiply(K.mat4(sx * 1.32, 0.06, sz * 1.15, 0, 0, 0, 0.025, 0.18, 0.025)));
    }
  }
  function camp(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    tent(b, -1.9, -1.3, -0.8, '#5c7a3a', '#26301c');
    tent(b, 2.0, -1.4, PI + 0.8, '#d9480f', '#3a1a0c');
    // 모닥불: 돌 고리 + 장작
    const FX = 0, FZ = 0.7, R = K.rng(77);
    for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; b.addM(K.blob(80 + k, 1, 0.25), '#7a7d84', K.mat4(FX + Math.cos(a) * 0.62, 0.08, FZ + Math.sin(a) * 0.62, R(), R() * 3, 0, 0.17, 0.13, 0.2)); }
    b.add(G.cyl20, '#2b2622', FX, 0.03, FZ, 0, 0, 0, 0.55, 0.06, 0.55);
    for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + 0.4; b.add(G.cyl6, k % 2 ? '#5a3a1a' : '#6b4a2b', FX + Math.cos(a) * 0.2, 0.3, FZ + Math.sin(a) * 0.2, Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75, 0.055, 0.7, 0.055); }
    for (let k = 0; k < 6; k++) b.add(G.sph, '#ff5a1f', FX + (R() - 0.5) * 0.5, 0.08, FZ + (R() - 0.5) * 0.5, 0, 0, 0, 0.07, 0.04, 0.07);
    // 통나무 의자 2개
    for (const [lx, lz, r0] of [[-1.7, 1.6, 0.5], [1.6, 1.8, -0.4]]) {
      b.add(G.cyl12, '#6b4a2b', lx, 0.26, lz, 0, r0, PI / 2, 0.26, 1.5, 0.26);
      for (const s of [-1, 1]) b.add(G.cyl12, '#c79a63', lx + Math.cos(r0) * s * 0.752, 0.26, lz - Math.sin(r0) * s * 0.752, 0, r0, PI / 2, 0.23, 0.01, 0.23);
    }
    // 보급품 상자
    for (const [lx, ly, lz, ro] of [[2.9, 0.3, 1.0, 0.2], [3.55, 0.3, 0.3, -0.1], [3.15, 0.9, 0.7, 0.4]]) {
      b.add(G.box, '#8a6a3a', lx, ly, lz, 0, ro, 0, 0.62, 0.58, 0.62);
      for (const s of [-1, 1]) b.add(G.box, '#5a4220', lx + Math.cos(ro) * s * 0.22, ly, lz - Math.sin(ro) * s * 0.22, 0, ro, 0, 0.06, 0.6, 0.64);
    }
    // 깃대
    b.add(G.cyl6, '#c9cdd3', -3.2, 1.7, 0.9, 0, 0, 0, 0.04, 3.4, 0.04).add(G.sph, '#f5c542', -3.2, 3.43, 0.9, 0, 0, 0, 0.08, 0.08, 0.08)
      .add(G.cyl12, '#6b4a2b', -3.2, 0.08, 0.9, 0, 0, 0, 0.22, 0.16, 0.22);
    g.add(b.mesh());
    const flag = label('선발대에게 영광을!', 1.7, { bg: 'rgba(25,60,140,.96)', fg: '#ffe066', size: 56, glow: 0.35, border: '#ffe066', double: true });
    const fg = new THREE.Group(); flag.position.set(0.87, 0, 0); fg.add(flag); fg.position.set(-3.2, 2.95, 0.9); g.add(fg);
    K.anims.push((dt, t) => { fg.rotation.y = Math.sin(t * 1.3) * 0.35 + 0.2; flag.rotation.y = Math.sin(t * 2.6 + 1) * 0.12; });
    const crate = label('선발대 보급품', 0.56, { bg: 'rgba(60,40,15,.95)', fg: '#ffe8a3', size: 44 }); crate.position.set(2.9 + Math.sin(0.2) * 0.335, 0.36, 1.0 + Math.cos(0.2) * 0.335); crate.rotation.y = 0.2; g.add(crate);
    const sign = label('선발대 캠프 · 늪 전진기지', 2.1, { bg: 'rgba(40,55,25,.94)', fg: '#e9fac8', size: 48, glow: 0.3 });
    sign.position.set(0, 2.35, -1.55); sign.scale.setScalar(0.85); g.add(sign);
    g.add(B().add(G.cyl6, '#6b4a2b', -0.75, 1.15, -1.62, 0, 0, 0, 0.05, 2.3, 0.05).add(G.cyl6, '#6b4a2b', 0.75, 1.15, -1.62, 0, 0, 0, 0.05, 2.3, 0.05).mesh());
    const [wx, wz] = local(x, z, ry, FX, FZ);
    campfireFx(g, FX, FZ, wx, wz);
    put(g, x, z, ry, 4.0);
    for (const [lx, lz, r] of [[-1.9, -1.3, 1.05], [2.0, -1.4, 1.05], [FX, FZ, 0.55], [3.2, 0.7, 0.6], [-3.2, 0.9, 0.2]]) { const [cx, cz] = local(x, z, ry, lx, lz); K.circle(cx, cz, r); }
    K.talkSpots.push({ id: 'camp', name: '선발대 캠프', x: wx, z: wz, rr: 0.6, h: 2.2 });
  }

  // ---------- 늪: 스트레스 측정기 (그 스트레스가... 장염이 된다) ----------
  function stressMeter(x, z, ry) {
    const g = new THREE.Group();
    const b = B();
    b.add(G.box, '#dee2e6', 0, 2.2, 0, 0, 0, 0, 2.0, 1.9, 0.32).add(G.box, '#adb5bd', 0, 2.2, -0.02, 0, 0, 0, 2.1, 2.0, 0.28)
      .add(G.box, '#495057', 0, 1.18, 0, 0, 0, 0, 2.1, 0.12, 0.4).add(G.box, '#212529', 0, 2.86, 0.165, 0, 0, 0, 1.9, 0.42, 0.02)
      .add(G.box, '#7a5a3a', 0, 0.82, 0, 0, 0, 0, 1.6, 0.34, 0.05);
    for (const sx of [-0.8, 0.8]) b.add(G.cyl8, '#5c636a', sx, 0.6, 0, 0, 0, 0, 0.07, 1.2, 0.07).add(G.cyl12, '#343a40', sx, 0.04, 0, 0, 0, 0, 0.2, 0.08, 0.2);
    // 진정제 통
    b.add(G.cyl12, '#f8f9fa', 1.32, 1.42, 0.08, 0, 0, 0, 0.2, 0.42, 0.2).add(G.cyl12, '#4dabf7', 1.32, 1.66, 0.08, 0, 0, 0, 0.21, 0.08, 0.21).add(G.box, '#495057', 1.15, 1.42, 0.08, 0, 0, 0, 0.16, 0.08, 0.08);
    // 경고등
    b.add(G.cyl12, '#343a40', 0, 3.25, 0, 0, 0, 0, 0.16, 0.1, 0.16);
    g.add(b.mesh());
    const bulb = new THREE.Mesh(G.sph, new THREE.MeshStandardMaterial({ color: '#ff6b6b', emissive: '#ff2d2d', emissiveIntensity: 0.2, roughness: 0.3 }));
    bulb.scale.setScalar(0.15); bulb.position.set(0, 3.36, 0); g.add(bulb);
    // 눈금판: 평온 → 화병 → 장염
    const dial = canvasTex(512, 320, (c, w, h) => {
      c.fillStyle = '#fbfbf7'; c.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h - 40, R0 = 210;
      const zones = [['#51cf66', 0, 0.45], ['#fcc419', 0.45, 0.75], ['#ff6b6b', 0.75, 1]];
      for (const [col, a, z1] of zones) { c.beginPath(); c.arc(cx, cy, R0, PI + a * PI, PI + z1 * PI); c.arc(cx, cy, R0 - 46, PI + z1 * PI, PI + a * PI, true); c.closePath(); c.fillStyle = col; c.fill(); }
      c.strokeStyle = '#212529'; c.lineWidth = 4;
      for (let k = 0; k <= 10; k++) { const a = PI + k / 10 * PI; c.beginPath(); c.moveTo(cx + Math.cos(a) * (R0 - 50), cy + Math.sin(a) * (R0 - 50)); c.lineTo(cx + Math.cos(a) * (R0 - 70), cy + Math.sin(a) * (R0 - 70)); c.stroke(); }
      c.font = `900 30px ${K.FONT}`; c.fillStyle = '#212529'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('평온', cx - 150, cy - 70); c.fillText('화병', cx, cy - 135); c.fillText('장염', cx + 150, cy - 70);
      c.font = `800 22px ${K.FONT}`; c.fillStyle = '#868e96'; c.fillText('STRESS-O-METER', cx, cy - 10);
    });
    const dp = basicPlane(dial, 1.7, 1.06); dp.position.set(0, 2.0, 0.17); g.add(dp);
    const nd = new THREE.Group();
    const needle = new THREE.Mesh(G.box, new THREE.MeshStandardMaterial({ color: '#c92a2a', roughness: 0.5 })); needle.scale.set(0.035, 0.6, 0.02); needle.position.y = 0.3; nd.add(needle);
    const hub = new THREE.Mesh(G.cyl12, new THREE.MeshStandardMaterial({ color: '#212529', roughness: 0.4 })); hub.rotation.x = PI / 2; hub.scale.set(0.06, 0.03, 0.06); nd.add(hub);
    nd.position.set(0, 1.6, 0.2); g.add(nd);
    const st = { v: 0.3, want: 0.3, hold: 0 };
    K.anims.push((dt, t) => {
      st.hold -= dt; const target = st.hold > 0 ? st.want : 0.3 + Math.sin(t * 0.7) * 0.12 + Math.sin(t * 2.3) * 0.04;
      st.v += (target - st.v) * Math.min(1, dt * 3); nd.rotation.z = (0.5 - st.v) * PI * 0.94;
      bulb.material.emissiveIntensity = st.v > 0.74 ? (Math.sin(t * 12) > 0 ? 2.2 : 0.2) : 0.2;
    });
    const t1 = label('스트레스 측정기', 1.6, { bg: 'rgba(33,37,41,.95)', fg: '#ffe066', size: 56, glow: 0.4 }); t1.position.set(0, 2.86, 0.18); t1.scale.setScalar(0.8); g.add(t1);
    const t2 = label('그 스트레스가... 장염이 된다', 2.0, { bg: 'rgba(255,250,235,.95)', fg: '#5c3b1e', size: 44 }); t2.position.set(0, 0.82, 0.03); t2.scale.setScalar(0.75); g.add(t2);
    const t3 = label('진정제', 0.5, { bg: 'rgba(77,171,247,.95)', fg: '#fff', size: 40 }); t3.position.set(1.32, 1.42, 0.29); g.add(t3);
    put(g, x, z, ry, 1.8);
    wall(x, z, ry, 2.0, 0.3);
    K.talkSpots.push({ id: 'stress', name: '스트레스 측정기', x, z, rr: 0.6, h: 3.6, meter: st });
  }

  // ---------- 설원: 겨울배 과수원 ----------
  function pearOrchard(x, z, ry) {
    // 비탈 과수원: 나무마다 제 땅 높이에 심음 (울타리 대신 사다리 · 배 바구니)
    const g = new THREE.Group();
    const b = B({ crease: 60 }), R = K.rng(91);
    const h0g = K.heightAt(x, z), gy = (lx, lz) => { const [wx, wz] = local(x, z, ry, lx, lz); return K.heightAt(wx, wz) - h0g; };
    const taper = new THREE.CylinderGeometry(0.62, 1, 1, 9, 1);
    const bark = K.grad('#3d2c1e', '#6e5139', -2, 3.2, 0.06);
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const limb = (p0, dir, len, r, snow) => {
      q.setFromUnitVectors(up, dir);
      v.copy(dir).multiplyScalar(len / 2).add(p0);
      b.addM(taper, bark, new THREE.Matrix4().compose(v, q, sc.set(r, len, r)));
      if (snow && dir.y < 0.85) b.addM(G.sph, '#f6f9fd', new THREE.Matrix4().compose(v.clone().add(new THREE.Vector3(0, r * 0.9, 0)), q, sc.set(r * 1.15, len * 0.42, r * 1.15)));
      return p0.clone().addScaledVector(dir, len);
    };
    const pear = (px, py, pz) => {
      // 한국 배: 둥글고 누런 갈색
      b.add(G.cyl5, '#4a3020', px, py + 0.1, pz, 0, 0, 0, 0.012, 0.2, 0.012)
        .add(G.sph, '#d8b468', px, py - 0.1, pz, 0, 0, 0, 0.14, 0.125, 0.14).add(G.sph, '#c9a457', px, py - 0.005, pz, 0, 0, 0, 0.05, 0.03, 0.05);
    };
    const trees = [[-2.3, -1.2], [0.1, -2.1], [2.3, -1.0], [-1.1, 1.3]];
    trees.forEach(([tx, tz], ti) => {
      const ty = gy(tx, tz) - 0.08, h0 = 1.25 + R() * 0.35, base = new THREE.Vector3(tx, ty, tz);
      const top = limb(base, new THREE.Vector3((R() - 0.5) * 0.12, 1, (R() - 0.5) * 0.12).normalize(), h0, 0.14, false);
      const nb = 4 + Math.floor(R() * 2);
      for (let k = 0; k < nb; k++) {
        const a = k / nb * PI * 2 + R() * 0.8, tilt = 0.55 + R() * 0.35;
        const d1 = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)).normalize();
        const e1 = limb(top.clone().addScaledVector(up, -0.05 - R() * 0.25), d1, 0.85 + R() * 0.35, 0.065, true);
        const a2 = a + (R() - 0.5) * 1.2, d2 = new THREE.Vector3(Math.cos(a2) * 0.7, 0.75, Math.sin(a2) * 0.7).normalize();
        const e2 = limb(e1, d2, 0.5 + R() * 0.25, 0.04, true);
        if (R() < 0.85) pear(e1.x - Math.cos(a) * 0.12, e1.y - 0.2, e1.z - Math.sin(a) * 0.12);
        if (R() < 0.65) pear(e2.x, e2.y - 0.22, e2.z);
      }
    });
    // 첫 나무에 기댄 사다리
    { const [tx, tz] = trees[0], lx = tx + 0.75, lz = tz + 0.35, ly = gy(lx, lz), lean = 0.32;
      const m = new THREE.Matrix4().makeTranslation(lx, ly, lz).multiply(new THREE.Matrix4().makeRotationY(0.4)).multiply(new THREE.Matrix4().makeRotationZ(lean));
      for (const s of [-1, 1]) b.addM(G.box, '#a8794a', m.clone().multiply(K.mat4(s * 0.22, 1.0, 0, 0, 0, 0, 0.06, 2.0, 0.06)));
      for (let k = 0; k < 5; k++) b.addM(G.cyl5, '#c19a6b', m.clone().multiply(K.mat4(0, 0.3 + k * 0.38, 0, 0, 0, PI / 2, 0.025, 0.44, 0.025))); }
    // 배 바구니 2개
    for (const [bx, bz] of [[0.9, 1.4], [-0.1, 0.4]]) {
      const by = gy(bx, bz) - 0.04;
      b.add(G.cyl12, '#b08850', bx, by + 0.2, bz, 0, 0, 0, 0.36, 0.4, 0.36).add(G.torus, '#8a6a3a', bx, by + 0.4, bz, PI / 2, 0, 0, 0.36, 0.36, 0.5);
      for (let k = 0; k < 5; k++) { const a = k * 1.3; b.add(G.sph, '#d8b468', bx + Math.cos(a) * 0.17, by + 0.44 + (k > 2 ? 0.08 : 0), bz + Math.sin(a) * 0.17, 0, 0, 0, 0.13, 0.115, 0.13); }
    }
    // 팻말
    const sy = gy(-2.4, 2.2);
    b.add(G.box, '#6b4a2b', -2.4, sy + 0.62, 2.2, 0, 0, 0, 0.08, 1.4, 0.08).add(G.box, '#7a5a3a', -2.4, sy + 1.35, 2.18, 0, 0, 0, 1.9, 0.34, 0.05);
    g.add(b.mesh());
    const sign = label('겨울배 과수원 · 얘! 겨울배가 맛있단다', 2.4, { bg: 'rgba(30,80,40,.94)', fg: '#fff9db', size: 46, glow: 0.3, border: '#d8c36a' });
    sign.position.set(-2.4, sy + 1.35, 2.21); sign.scale.setScalar(0.75); g.add(sign);
    put(g, x, z, ry, 3.6);
    for (const [tx, tz] of trees) { const [cx, cz] = local(x, z, ry, tx, tz); K.circle(cx, cz, 0.25); }
  }

  // ---------- 설원: 얼음 결정 ----------
  let crystalMat = null;
  function iceCrystals(x, z, ry, seed = 1) {
    const g = new THREE.Group();
    crystalMat = crystalMat || new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.82, roughness: 0.06, metalness: 0.05, emissive: '#3b8fd6', emissiveIntensity: 0.22 });
    const b = B({ ao: false, crease: 30 }), R = K.rng(300 + seed);
    const hex6 = new THREE.CylinderGeometry(1, 1, 1, 6, 1), tip = new THREE.ConeGeometry(1, 1, 6, 1);
    const n = 5 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const a = R() * PI * 2, d = k === 0 ? 0 : 0.35 + R() * 0.55, h = k === 0 ? 2.2 + R() * 0.6 : 0.8 + R() * 1.1, r = k === 0 ? 0.28 : 0.12 + R() * 0.1;
      const tz = k === 0 ? 0 : (0.25 + R() * 0.35), rot = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ(-tz));
      const base = new THREE.Matrix4().makeTranslation(Math.cos(a) * d, -0.45, -Math.sin(a) * d).multiply(rot);
      const col = ['#d6f0ff', '#bfe6ff', '#e7f8ff', '#a8dcff'][k % 4];
      b.addM(hex6, col, base.clone().multiply(K.mat4(0, h / 2, 0, 0, 0, 0, r, h, r)));
      b.addM(tip, '#f1fbff', base.clone().multiply(K.mat4(0, h + r * 0.9, 0, 0, 0, 0, r, r * 1.8, r)));
    }
    const m = b.mesh(crystalMat); g.add(m);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowTexture(), color: '#a5d8ff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.25 }));
    sp.scale.set(2.4, 2.4, 1); sp.position.set(0, 1.2, 0); g.add(sp);
    K.anims.push((dt, t) => { sp.material.opacity = 0.16 + Math.sin(t * 1.4 + seed) * 0.08 + (K.day ? K.day.n * 0.2 : 0); });
    put(g, x, z, ry, 1.2, 140);
    K.circle(x, z, 0.65);
  }

  // ---------- 짤 광고판 ----------
  function memeBillboards() {
    const sp = findSpot(9, 41, 3.6);
    if (sp) K.billboard('pool:mungmon', sp[0], sp[1], face(sp[0], sp[1], 0, 0), 6.4, 3.6, { text: '뭉탱몬스터 · 커밍 쑨', legH: 2.4 });
  }

  // ---------- 전부 놓기 ----------
  function build(kit) {
    K = kit; THREE = K.THREE; G = K.G;
    const sc = K.scene;
    const tag = (name, f) => { const n0 = sc.children.length; f(); for (let i = n0; i < sc.children.length; i++) { const u = sc.children[i].userData; if (!u.src) u.src = 'decor:' + name; } };
    const at = (fn, x, z, r, o, tx = 0, tz = 0) => { const p = findSpot(x, z, r, o); const ry = p ? face(p[0], p[1], tx, tz) : 0; placed.push([fn.name, p ? +p[0].toFixed(1) : null, p ? +p[1].toFixed(1) : null, +ry.toFixed(2)]); if (p) tag(fn.name, () => fn(p[0], p[1], ry)); return p; };
    // 마을
    tag('bunting', bunting);
    at(protractor, -13, 24.5, 4.2, { inTown: true });
    at(mintCart, -12, -21, 2.4, { inTown: true });
    at(studio, 14, -22, 4.6, { inTown: true });
    at(hedgeLetters, 26.5, 22, 4.8, { inTown: true });
    at(contractScroll, 33.5, -4.5, 1.8, { inTown: true });
    tag('innZzz', innZzz);
    tag('memeBillboards', memeBillboards);
    tag('roadSigns', roadSigns);
    // 지역
    const F = K.BY_ID.forest, D = K.BY_ID.desert, Sn = K.BY_ID.snow, L = K.BY_ID.lab, Bc = K.BY_ID.beach, W = K.BY_ID.swamp, C = K.BY_ID.city, S = K.BY_ID.station;
    tag('pinecones', pinecones);
    at(noseRobot, D.x - 25, D.z - 12, 3.6, { region: 'desert' }, D.x, D.z);
    at(iceSculpture, Sn.x - 18, Sn.z + 12, 2.6, { region: 'snow' }, Sn.x, Sn.z);
    at(sleigh, Sn.x - 24, Sn.z + 4, 1.8, { region: 'snow' }, Sn.x, Sn.z);
    at(compPile, L.x + 14, L.z + 20, 3.8, { region: 'lab' }, L.x, L.z);
    const tc = findSpot(L.x - 15, L.z + 18, 1.4, { region: 'lab' }); if (tc) tag('teslaCoil', () => teslaCoil(tc[0], tc[1]));
    at(lifeguard, Bc.x - 2, Bc.z + 24, 2.2, { region: 'beach' }, Bc.x + 30, Bc.z);
    at(rveloRack, Bc.x - 24, Bc.z - 4, 2.0, { region: 'beach' }, Bc.x, Bc.z);
    at(jinutella, W.x + 14, W.z - 32, 3.4, { region: 'swamp', slope: 1.8 }, W.x + 14, W.z); // 길가, 앞이 트인 쪽을 봄
    at(jadeDragon, C.x - 24, C.z + 2, 3.0, { region: 'city', road: true }, C.x, C.z);
    at(drumstick, C.x - 26, C.z - 22, 1.8, { region: 'city', road: true }, C.x, C.z);
    tag('parkedCars', parkedCars);
    tag('train', train);
    at(parcelStack, S.x - 14, S.z - 16, 1.6, { road: true }, S.x, S.z);
    tag('hayBundles', hayBundles);
    tag('blimp', blimp);
    // 말 걸 수 있는 밈 소품
    at(newsStand, 9, 13.5, 1.6, { inTown: true });
    at(karaoke, C.x + 24, C.z + 20, 3.6, { region: 'city', road: true }, C.x, C.z);
    at(noinArcade, C.x + 26, C.z - 2, 1.8, { region: 'city', road: true }, C.x, C.z);
    at(salon, C.x - 6, C.z + 26, 2.8, { region: 'city', road: true }, C.x, C.z);
    at(shrine, F.x + 20, F.z + 16, 3.4, { region: 'forest' }, F.x, F.z);
    at(pearStand, Sn.x + 4, Sn.z + 24, 2.2, { region: 'snow' }, Sn.x, Sn.z);
    at(snowman, Sn.x + 9, Sn.z + 17, 1.4, { region: 'snow', slope: 0.8 }, Sn.x + 4, Sn.z + 30);
    at(skibiya, D.x + 4, D.z + 26, 3.4, { region: 'desert' }, D.x, D.z);
    tag('machCamOnRoad', machCamOnRoad);
    // 이번 판 추가: 헉 기념비 · 테니스공 · 해변 · 보물 상자
    at(hukMonument, -22, 6, 2.4, { inTown: true });
    at(tennisBall, 40, 30, 7.2, { slope: 1.0 });
    at(sandCastle, Bc.x + 8, Bc.z - 22, 1.9, { region: 'beach', slope: 0.5 }, Bc.x + 30, Bc.z);
    at(waterTemp, Bc.x + 1, Bc.z - 28, 1.0, { region: 'beach', minH: 0.3 }, Bc.x - 12, Bc.z - 22);
    for (const [px, pz, c] of [[Bc.x - 12, Bc.z - 20, '#e64980'], [Bc.x - 22, Bc.z + 10, '#1c7ed6'], [Bc.x + 4, Bc.z + 30, '#f59f00']]) at(function parasolSet(x, z, ry) { parasol(x, z, ry, c); }, px, pz, 2.0, { region: 'beach' }, Bc.x + 22, Bc.z + 4);
    const chestOk = {};
    for (const [px, pz, o] of [[F.x + 24, F.z - 18, { region: 'forest' }], [D.x + 22, D.z - 22, { region: 'desert' }], [Sn.x + 22, Sn.z - 12, { region: 'snow' }], [Sn.x - 22, Sn.z - 16, { region: 'snow', alt: 1 }], [Sn.x + 26, Sn.z + 16, { region: 'snow', alt: 1 }],
      [Bc.x - 12, Bc.z + 26, { region: 'beach' }], [W.x - 24, W.z + 18, { region: 'swamp' }], [L.x - 22, L.z - 12, { region: 'lab' }], [60, 44, {}], [-58, -30, {}]]) {
      // alt: 앞 후보가 실패했을 때만 쓰는 같은 지역 예비 자리
      if (o.alt && chestOk[o.region]) continue;
      if (at(chest, px, pz, 1.1, Object.assign({ slope: 0.5 }, o), 0, 0) && o.region) chestOk[o.region] = true;
    }
    at(wrestlingRing, C.x - 24, C.z - 14, 4.6, { region: 'city', road: true, slope: 0.6 }, C.x, C.z);
    // 비밀경제 · 승부예측 · 편의점 · 라디오 · 자판기 · 오케스트라 · 풍경 생물
    at(stockBoard, C.x + 2, C.z - 28, 2.6, { region: 'city', road: true }, C.x, C.z);
    at(predictBoard, -24, -16, 1.6, { inTown: true }, 0, 0);
    at(martStand, S.x - 19, S.z - 3, 2.2, { arena: true, road: true }, S.x, S.z - 4);
    at(vending, S.x + 9.5, S.z + 7.6, 1.2, { arena: true, road: true, wallSide: true }, S.x + 9.5, S.z - 20);
    at(orchestra, S.x + 19, S.z + 1, 3.2, { arena: true, road: true }, S.x, S.z - 4);
    at(brokenRadio, L.x + 6, L.z + 23, 1.3, { region: 'lab' }, L.x, L.z);
    tag('life', life);
    // 늪 · 설원 보강: 선발대 캠프 · 스트레스 측정기 · 겨울배 과수원 · 얼음 결정
    at(camp, W.x - 4, W.z - 35, 4.2, { region: 'swamp', slope: 0.7 }, W.x, W.z);
    at(stressMeter, W.x + 6, W.z + 26, 1.9, { region: 'swamp', slope: 0.8 }, W.x, W.z);
    at(pearOrchard, Sn.x - 10, Sn.z + 28, 3.4, { region: 'snow', slope: 2.6 }, Sn.x, Sn.z);
    [[Sn.x + 24, Sn.z - 2], [Sn.x - 28, Sn.z - 6], [Sn.x - 6, Sn.z - 28], [Sn.x + 14, Sn.z + 28], [Sn.x + 30, Sn.z + 22]].forEach(([px, pz], k) =>
      at(function crystals(x, z, ry) { iceCrystals(x, z, ry, k); }, px, pz, 1.3, { region: 'snow' }, Sn.x, Sn.z));
  }

  // ---------- 44번 버스 (앞은 +z, 문은 -x 쪽) ----------
  function makeBus() {
    const g = new THREE.Group(), body = '#2b66a6', PI2 = PI * 2;
    const sh = new THREE.Shape(), z0 = -5.15, z1 = 5.15, y0 = 0.46, y1 = 3.02, rr = 0.34, wz = [3.15, -2.75], ar = 0.6;
    sh.moveTo(z0 + 0.12, y0); for (const w of [wz[1], wz[0]]) { sh.lineTo(w - ar, y0); sh.absarc(w, 0.5, ar, PI, 0, true); } sh.lineTo(z1 - 0.12, y0); sh.quadraticCurveTo(z1, y0, z1, y0 + 0.16);
    sh.lineTo(z1, 1.25); sh.quadraticCurveTo(z1 - 0.03, 2.2, z1 - 0.2, y1 - rr); sh.quadraticCurveTo(z1 - 0.28, y1, z1 - 0.75, y1); sh.lineTo(z0 + rr, y1); sh.quadraticCurveTo(z0, y1, z0, y1 - rr); sh.lineTo(z0, y0 + 0.12); sh.quadraticCurveTo(z0, y0, z0 + 0.12, y0);
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 2.28, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 4, curveSegments: 14 }); eg.translate(0, 0, -1.14); eg.rotateY(-PI / 2);
    const b = B({ ao: false, zfix: false }).mat('none').addM(eg, body, K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1), null, 35), gl = B({ ao: false, mat: 'none', zfix: false });
    for (const q of [-1, 1]) {
      const X = q * 1.235; b.add(G.box, '#eef1f4', X, 1.36, -0.1, 0, 0, 0, 0.03, 0.2, 9.7).add(G.box, '#f2b134', X, 1.21, -0.1, 0, 0, 0, 0.032, 0.05, 9.7);
      gl.add(G.box, '#fff', X, 2.08, -0.35, 0, 0, 0, 0.04, 0.98, 9.0); for (let k = 0; k <= 6; k++) b.add(G.box, '#1d2a36', X * 1.006, 2.08, -4.75 + k * 1.48, 0, 0, 0, 0.05, 1.0, 0.09); b.add(G.box, '#1d2a36', X * 1.004, 2.6, -0.35, 0, 0, 0, 0.05, 0.08, 9.05).add(G.box, '#1d2a36', X * 1.004, 1.57, -0.35, 0, 0, 0, 0.05, 0.08, 9.05).add(G.box, '#1d2a36', X * 1.005, 2.36, -0.35, 0, 0, 0, 0.045, 0.035, 9.0);
      for (const w of wz) b.addM(new THREE.TorusGeometry(ar + 0.02, 0.05, 8, 24, PI), '#1b2026', K.mat4(X, 0.5, w, 0, PI / 2, 0, 1, 1, 1));
      b.add(G.box, '#20262c', q * 1.2, 0.5, 0.2, 0, 0, 0, 0.06, 0.14, 4.5).add(G.box, '#c92a2a', q * 0.95, 1.0, -5.23, 0, 0, 0, 0.26, 0.42, 0.05).add(G.box, '#ff9f1c', q * 0.95, 1.36, -5.23, 0, 0, 0, 0.26, 0.2, 0.05).add(G.cyl8, '#20262c', q * 1.33, 2.62, 5.2, 0, 0, q * 1.2, 0.03, 0.4, 0.03).add(G.box, '#20262c', q * 1.5, 2.25, 5.25, 0, 0, 0, 0.2, 0.52, 0.1);
      b.add(G.sph, '#dfe6ea', q * 0.86, 0.98, 5.17, 0, 0, 0, 0.21, 0.16, 0.1).add(G.sph, '#ffb03a', q * 1.1, 0.98, 5.12, 0, 0, 0, 0.09, 0.12, 0.1);
    }
    // 문 두 개 (앞 · 가운데)
    for (const z of [4.02, 0.38]) { b.add(G.box, '#16202a', -1.25, 1.5, z, 0, 0, 0, 0.05, 2.02, 1.16); for (const e of [-0.28, 0.28]) { b.add(G.box, '#a9b6c0', -1.268, 1.5, z + e, 0, 0, 0, 0.05, 1.96, 0.52); gl.add(G.box, '#fff', -1.287, 1.62, z + e, 0, 0, 0, 0.04, 1.6, 0.4); } b.add(G.box, '#f2b134', -1.27, 0.5, z, 0, 0, 0, 0.1, 0.06, 1.1); }
    gl.add(G.box, '#fff', 0, 1.98, 5.165, -0.1, 0, 0, 2.16, 1.3, 0.06).add(G.box, '#fff', 0, 2.1, -5.215, 0, 0, 0, 1.9, 0.86, 0.05);
    b.add(G.box, '#1b2026', 0, 0.56, 5.2, 0, 0, 0, 2.3, 0.26, 0.16).add(G.box, '#1b2026', 0, 0.56, -5.2, 0, 0, 0, 2.3, 0.26, 0.12).add(G.box, '#f4f5f6', 0, 0.8, 5.24, 0, 0, 0, 0.62, 0.2, 0.03).add(G.box, '#11161b', 0, 2.8, 5.0, -0.16, 0, 0, 2.0, 0.34, 0.12);
    for (const z of [-2.6, 1.4]) b.add(G.box, '#dfe4e8', 0, 3.2, z, 0, 0, 0, 1.6, 0.26, 1.9).add(G.box, '#59646d', 0, 3.34, z, 0, 0, 0, 1.2, 0.03, 1.4);
    for (const z of [-0.2]) b.add(G.box, '#20262c', 0, 0.62, z, 0, 0, 0, 2.1, 0.3, 9.6);
    g.add(b.mesh()); const gm = new THREE.Mesh(gl.geo(), K.winMat); g.add(gm);
    const T = (t, w, o, x, y, z, ry, rx = 0) => { const m = label(t, w, o); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); g.add(m); return m; };
    T('44  동인천역 ↔ 뭉탱이월드', 1.9, { bg: 'rgba(8,10,12,1)', fg: '#ffa31a', size: 64, glow: 0.95 }, 0, 2.8, 5.08, 0, -0.16); T('44', 0.72, { bg: 'rgba(8,10,12,1)', fg: '#ffa31a', size: 90, glow: 0.95 }, 0, 2.77, -5.23, PI);
    for (const q of [-1, 1]) { const ad = K.zzalPlane(q > 0 ? 'mungtaengi' : 'movingman', 2.1, 0.62, { glow: 0.12 }); ad.position.set(q * 1.265, 0.92, -0.95); ad.rotation.y = q * PI / 2; g.add(ad); T('44번', 0.9, { fg: '#ffffff', size: 90, glow: 0.2 }, q * 1.262, 0.94, -4.1, q * PI / 2); }
    T('뭉탱이로 타지 말고 한 줄 서기', 1.0, { bg: 'rgba(255,255,255,1)', fg: '#c92a2a', size: 46, glow: 0.2 }, 1.262, 0.9, 1.35, PI / 2);
    // 바퀴 (굴러감)
    const wheels = wz.map(z => { const w = B({ ao: false, zfix: false }).mat('none'); for (const q of [-1, 1]) { w.add(G.cyl20, '#17181b', q * 1.02, 0, 0, 0, 0, PI / 2, 0.49, 0.3, 0.49).add(G.cyl20, '#aab3ba', q * 1.165, 0, 0, 0, 0, PI / 2, 0.29, 0.03, 0.29).add(G.cyl12, '#6b757d', q * 1.185, 0, 0, 0, 0, PI / 2, 0.11, 0.04, 0.11); for (let k = 0; k < 8; k++) { const a = k / 8 * PI2; w.add(G.cyl6, '#5a646c', q * 1.185, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0, 0, PI / 2, 0.028, 0.03, 0.028); } } const m = w.mesh(); m.position.set(0, 0.5, z); g.add(m); return m; });
    const hl = new THREE.Mesh(G.box, new THREE.MeshBasicMaterial({ color: '#fff3cf' })); hl.visible = false; g.add(hl);
    g.userData.noCol = true; g.visible = false; K.scene.add(g);
    return { g, wheels };
  }
  return { build, placed, makeBus, findSpot };
})();

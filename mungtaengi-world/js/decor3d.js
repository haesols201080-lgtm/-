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
    if (Math.abs(x) > 186 || Math.abs(z) > 186) return false;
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
    for (const Rg of K.REGIONS) if (Rg.id !== 'town' && Math.hypot(x - Rg.x, z - Rg.z) < 21 + r) return false;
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
      const st = B().add(G.cyl12, '#7ed9b8', 0, 0.62, 0, 0, 0, 0, 0.32, 0.1, 0.32).add(G.cyl6, '#c9cdd3', 0, 0.3, 0, 0, 0, 0, 0.05, 0.6, 0.05).mesh();
      st.position.set(sx, 0, sz2); g.add(st);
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
    put(g, x, z, ry, 5.0);
    wall(x, z, ry, 7.4, 0.5);
    const bx = x - Math.sin(ry) * 2.4, bz = z - Math.cos(ry) * 2.4;
    wall(bx, bz, ry, 7.2, 0.4);
    K.circle(x - Math.sin(ry) * 0.6, z - Math.cos(ry) * 0.6, 1.4);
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
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.85), new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.7, roughness: 0.6 }));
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
    const cols = ['#ff6b6b', '#ffd43b', '#4dabf7', '#69db7c', '#da77f2', '#ffa94d'];
    const tri = new THREE.ConeGeometry(1, 1, 3);
    const top = K.heightAt(0, 0) + 3.55;
    let fi = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const L = Math.hypot(c.x - a.x, c.z - a.z), sag = L * 0.09, N = 10;
      const P = t => [a.x + (c.x - a.x) * t, top - sag * 4 * t * (1 - t), a.z + (c.z - a.z) * t];
      const yaw = Math.atan2(c.x - a.x, c.z - a.z);
      for (let k = 0; k < N; k++) {
        const p0 = P(k / N), p1 = P((k + 1) / N);
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], sl = Math.hypot(dx, dy, dz);
        b.addM(G.box, '#f8f9fa', new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), new THREE.Vector3(dx, dy, dz), new THREE.Vector3(0, 1, 0))
          .setPosition((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2).multiply(new THREE.Matrix4().makeScale(0.03, 0.03, sl)));
      }
      const nf = Math.max(3, Math.floor(L / 0.75));
      for (let k = 1; k < nf; k++) {
        const p = P(k / nf);
        b.addM(tri, cols[fi++ % cols.length], K.mat4(p[0], p[1] - 0.26, p[2], PI, PI / 2 - yaw, 0, 0.2, 0.48, 0.02));
      }
    }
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
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.12 }));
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
      const segs = [[0, 0, Rg.mid[0], Rg.mid[1], 0.62], [Rg.mid[0], Rg.mid[1], Rg.x, Rg.z, 0.38]];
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
    K.circle(x, z, 2.4);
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
  function portaPotty(x, z, ry) {
    const b = B().add(G.box, '#3b7dd8', 0, 1.25, 0, 0, 0, 0, 1.3, 2.5, 1.3).add(G.box, '#2f66b3', 0, 2.56, 0, 0, 0, 0, 1.45, 0.14, 1.45)
      .add(G.box, '#2f66b3', 0, 1.2, 0.66, 0, 0, 0, 1.0, 2.1, 0.04).add(G.box, '#ffd43b', 0.38, 1.2, 0.7, 0, 0, 0, 0.12, 0.18, 0.04)
      .add(G.box, '#d8f5a2', 0, 2.2, 0.69, 0, 0, 0, 0.5, 0.18, 0.02).add(G.cyl8, '#9aa0a6', 0.45, 2.9, -0.45, 0, 0, 0, 0.06, 0.8, 0.06)
      .add(G.box, '#9aa0a6', 0, 0.04, 0, 0, 0, 0, 1.5, 0.08, 1.5);
    const g = new THREE.Group(); g.add(b.mesh());
    const lb = label('장염 대피소 · 그 스트레스가...', 2.6, { bg: 'rgba(40,52,20,.92)', fg: '#d8f5a2', size: 52 }); lb.position.set(0, 3.1, 0.3); g.add(lb);
    const fr = K.frame('jangyeom', 0.7, 0.7, { frame: '#2f66b3' }); fr.position.set(0, 1.55, 0.72); g.add(fr);
    put(g, x, z, ry, 1.8);
    K.circle(x, z, 0.9);
  }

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
      const ry = R() < 0.5 ? 0 : PI / 2, c = cols[n % cols.length], y = K.heightAt(x, z);
      const m = K.mat4(x, y, z, 0, ry, 0, 1, 1, 1), add = (geo, col, mm) => b.addM(geo, col, m.clone().multiply(mm));
      add(G.box, c, K.mat4(0, 0.6, 0, 0, 0, 0, 1.8, 0.6, 4.0));
      add(G.box, c, K.mat4(0, 1.12, -0.2, 0, 0, 0, 1.6, 0.5, 2.1));
      add(G.box, '#26313d', K.mat4(0, 1.12, -0.2, 0, 0, 0, 1.64, 0.36, 1.9));
      add(G.box, '#fff3bf', K.mat4(0.6, 0.65, 2.01, 0, 0, 0, 0.35, 0.16, 0.02));
      add(G.box, '#fff3bf', K.mat4(-0.6, 0.65, 2.01, 0, 0, 0, 0.35, 0.16, 0.02));
      add(G.box, '#c92a2a', K.mat4(0.6, 0.68, -2.01, 0, 0, 0, 0.35, 0.12, 0.02));
      add(G.box, '#c92a2a', K.mat4(-0.6, 0.68, -2.01, 0, 0, 0, 0.35, 0.12, 0.02));
      for (const [wx, wz] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) add(G.cyl12, '#1d1f25', K.mat4(wx, 0.36, wz, 0, 0, PI / 2, 0.36, 0.26, 0.36));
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
      K.circle(x, z, 1.9); K.reserve(x, z, 3.4);
      const lb = label(n % 2 ? '뭉탱이로 있다가...' : '뭉탱이 (묶음)', 2.0, { size: 54 });
      const sg = new THREE.Group(); sg.add(lb); lb.position.y = 1.45;
      sg.add(B().add(G.box, '#7a5230', 0, 0.7, -0.05, 0, 0, 0, 0.12, 1.4, 0.1).mesh());
      const sx = x + Math.cos(ry) * 2.6, sz = z - Math.sin(ry) * 2.6;
      K.place(sg, sx + Math.sin(ry) * 1.6, sz + Math.cos(ry) * 1.6, ry); K.cull(sg, 110);
      n++;
    }
    if (n) K.scene.add(b.mesh());
  }

  // ---------- 짤 광고판 ----------
  function memeBillboards() {
    const sp = findSpot(9, 41, 3.6);
    if (sp) K.billboard('pool:mungmon', sp[0], sp[1], face(sp[0], sp[1], 0, 0), 6.4, 3.6, { text: '뭉탱몬스터 · 커밍 쑨', legH: 2.4 });
  }

  // ---------- 전부 놓기 ----------
  function build(kit) {
    K = kit; THREE = K.THREE; G = K.G;
    const at = (fn, x, z, r, o, tx = 0, tz = 0) => { const p = findSpot(x, z, r, o); const ry = p ? face(p[0], p[1], tx, tz) : 0; placed.push([fn.name, p ? +p[0].toFixed(1) : null, p ? +p[1].toFixed(1) : null, +ry.toFixed(2)]); if (p) fn(p[0], p[1], ry); return p; };
    // 마을
    bunting();
    at(protractor, -13, 24.5, 4.2, { inTown: true });
    at(mintCart, -12, -21, 2.4, { inTown: true });
    at(studio, 14, -22, 4.6, { inTown: true });
    at(hedgeLetters, 26.5, 22, 4.8, { inTown: true });
    at(contractScroll, 33.5, -4.5, 1.8, { inTown: true });
    innZzz();
    memeBillboards();
    roadSigns();
    // 지역
    const F = K.BY_ID.forest, D = K.BY_ID.desert, Sn = K.BY_ID.snow, L = K.BY_ID.lab, Bc = K.BY_ID.beach, W = K.BY_ID.swamp, C = K.BY_ID.city, S = K.BY_ID.station;
    pinecones();
    at(noseRobot, D.x - 25, D.z - 12, 3.6, { region: 'desert' }, D.x, D.z);
    at(iceSculpture, Sn.x - 18, Sn.z + 12, 2.6, { region: 'snow' }, Sn.x, Sn.z);
    at(sleigh, Sn.x - 24, Sn.z + 4, 1.8, { region: 'snow' }, Sn.x, Sn.z);
    at(compPile, L.x + 14, L.z + 20, 3.8, { region: 'lab' }, L.x, L.z);
    const tc = findSpot(L.x - 15, L.z + 18, 1.4, { region: 'lab' }); if (tc) teslaCoil(tc[0], tc[1]);
    at(lifeguard, Bc.x - 2, Bc.z + 24, 2.2, { region: 'beach' }, Bc.x + 30, Bc.z);
    at(rveloRack, Bc.x - 24, Bc.z - 4, 2.0, { region: 'beach' }, Bc.x, Bc.z);
    at(portaPotty, W.x + 28, W.z - 6, 1.6, { region: 'swamp' }, W.x, W.z);
    at(jadeDragon, C.x - 24, C.z + 2, 3.0, { region: 'city', road: true }, C.x, C.z);
    at(drumstick, C.x - 26, C.z - 22, 1.8, { region: 'city', road: true }, C.x, C.z);
    parkedCars();
    train();
    at(parcelStack, S.x - 14, S.z - 16, 1.6, { road: true }, S.x, S.z);
    hayBundles();
    blimp();
  }
  return { build, placed };
})();

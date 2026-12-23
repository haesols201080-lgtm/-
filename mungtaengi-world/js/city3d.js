'use strict';
// =====================================================================
//  은평구: 케인 밈 가게가 층층이 붙은 상가 골목
//  건물 뼈대는 world3d.js 의 tower() 가 세우고, 여기서 간판 · 진열창 · 벽보 · 전봇대 · 노점을 붙임
// =====================================================================
const City3D = (() => {
  const PI = Math.PI, PI2 = PI * 2;
  let K, THREE, G, C, bds = [];
  const B = o => K.B(o), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // [가게 이름, 작은 글씨, 바탕, 글자, 얼굴]
  const SIGNS = [
    ['영도 대여점', '누수 · 홍수 · 파도 · 워터파크 신작 입고', '#1f5fa8', '#fff', 'movingman'], ['케초딩 문방구', '오락기 앞에 서서 구경 환영', '#f2c230', '#2b2f36', 'smile'],
    ['엑스트라 오락실', '3연패 뒤 엑스트라 판 1회', '#b8323f', '#ffe9a8', 'pool:arcade'], ['장풍 도장', '나는! 나는! 장풍을 했다!', '#f4efe2', '#b8323f', 'red'],
    ['떡볶이 내놔', '분식 · 튀김 · 어묵', '#d8432f', '#fff', 'pool:chicken'], ['씨꾸다시 빨래방', '모든 걸 씻고 다시', '#2f9e8f', '#fff', 'raccoon'],
    ['흐음맨 미술학원', '캐치마인드 대비반 (강퇴 없음)', '#6b3fa0', '#fff', 'heumman'], ['세계 1위 트로피', '2위 · 3위 · 세 자릿수도 새겨 드림', '#23262d', '#f0c64a', 'kehwang'],
    ['하울링 음향', '마이크 · 스피커 · 아오오오', '#2b3a55', '#cfe6ff', 'gatpa'], ['나폴리탄 식당', '갓파게슝 대부님 지정석 있음', '#1e7f4f', '#fff3cf', 'gatpa'],
    ['코언어 학원', '코 알파벳부터 차근차근', '#e8772e', '#fff', 'kodrip'], ['형편없이 기원', '졌어요', '#e9e2cf', '#33302b', 'cry'],
    ['소플라 엘리베이터', '내림 sofla ↓  올림 alfos ↑', '#3b4148', '#ffe066', 'whatisthis'], ['똑똑똑 열쇠', '뭉탱입니다!', '#c98f1c', '#2b1d08', 'mungtaengi'],
    ['놀고자빠진 만화방', '세계정복 전권 보유', '#7a2f8f', '#fff', 'sleep'], ['뽈롱 추첨방', '오늘 대전 상대는 누구?', '#ff7fa5', '#5a1030', 'title'],
    ['은평 PC방', '케저씨 지정석 있음 · 진상 사절', '#14181f', '#7dfcc4', 'ad'], ['방음부스 시공', '할아방탱이 코 푸는 소리까지', '#5d6b52', '#fff', 'oldkane'],
    ['모니터 수리', '주먹질 금지', '#dfe5ea', '#b8323f', 'red'], ['밈 노래방', '아이고난 · 맛있는 겨울배 · 뭉탱이월드', '#c2255c', '#fff', 'pool:kegyeongho'],
    ['뭉탱이 부동산', '뭉탱이월드 급매 · 전세 없음', '#0f7a6c', '#fff', 'title'], ['카츄샤 카페', '모에모에 뀽 거꾸로', '#8f2432', '#ffe3ea', 'soul'],
    ['고장 난 전파사', '했던 말 또 함 · 했던 말 또 함', '#8a5a2b', '#fff3cf', 'whatisthis'], ['새벽 국밥', '연습하다 배달 오면 끔', '#efe3c4', '#8f2432', 'pool:inn'],
    ['할아방탱이 경로당', '노인전 대진표 접수', '#4a6b3a', '#fff', 'oldkane'], ['코꼬무 서점', '꼬리에 꼬리를 무는 코', '#25496b', '#fff', 'kogoemul'],
    ['스틱틱님 추모관', '前 스틱틱님들', '#2b2b30', '#d9d9de', 'cry'], ['뭉탱이 사진관', '좌우대칭으로 찍어 드림', '#f7c5d0', '#5a1030', 'mungtaengi'],
  ];
  const VERT = [['영도대여', '#1f5fa8', '#fff'], ['엑스트라판', '#b8323f', '#ffe9a8'], ['장풍도장', '#f4efe2', '#b8323f'], ['밈노래방', '#c2255c', '#fff'], ['뽈롱', '#ff7fa5', '#5a1030'], ['새벽국밥', '#efe3c4', '#8f2432'], ['떡볶이', '#d8432f', '#fff'], ['흐음맨', '#6b3fa0', '#fff'],
    ['코언어', '#e8772e', '#fff'], ['뭉탱이', '#23262d', '#f0c64a'], ['ㅁㅌㅇ', '#0f7a6c', '#fff'], ['나폴리탄', '#1e7f4f', '#fff3cf'], ['헉', '#f2c230', '#2b2f36'], ['하울링', '#2b3a55', '#cfe6ff'], ['씨꾸다시', '#2f9e8f', '#fff'], ['만화방', '#7a2f8f', '#fff']];
  const POST = [['kogoemul', '코 조심'], ['bankrupt', '파산 주의'], ['title', '뭉탱이월드'], ['chunjat', '춘~잣!'], ['ansorry', '안감사'], ['sorry', '죄송합니다'], ['hantang', '깠다구!!'], ['yellow', '노랑맨'], ['answer', '저요!'], ['soul', '쏘울'], ['ketki', '케트키'], ['mukai', '무카이']];
  const pk = k => k.startsWith('pool:') ? (ZZAL.poolUse(k.slice(5))[0] || 'mungtaengi') : k;

  // ---------- 그림판 (간판 전부 한 장, 벽보 전부 한 장) ----------
  const atlas = (w, h, draw, o = {}) => { const s = K.quality.mobile ? 0.5 : 1, c = K.canvas(w * s, h * s), t = K.texOf(c), g = c.getContext('2d'); const go = () => { g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, w, h); draw(g); t.needsUpdate = true; }; go(); if (o.pic) K.redraws.push(go); const m = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.1, roughness: o.r || 0.45, metalness: 0, side: o.dbl ? THREE.DoubleSide : THREE.FrontSide }); if (o.night) K.anims.push(() => { m.emissiveIntensity = 0.1 + K.day.n * o.night; }); return m; };
  const quads = () => ({ P: [], N: [], U: [], I: [] });
  // c: 가운데, r: 오른쪽 방향, n: 바깥 방향, uv: [u0, v0, u1, v1]
  const quad = (q, x, y, z, rx, rz, w, h, uv, tilt = 0) => { const nx = -rz, nz = rx, o = q.P.length / 3, ty = Math.cos(tilt), tn = Math.sin(tilt); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.P.push(x + rx * a * w / 2 - nx * b * h / 2 * tn, y + b * h / 2 * ty, z + rz * a * w / 2 - nz * b * h / 2 * tn); q.N.push(nx * ty, tn, nz * ty); q.U.push(a < 0 ? uv[0] : uv[2], b < 0 ? uv[1] : uv[3]); } q.I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const qmesh = (q, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.U, 2)); g.setIndex(q.I); const e = new THREE.Mesh(g, m); e.receiveShadow = true; e.userData.noCol = true; K.scene.add(e); return e; };
  const hCell = i => { i %= 28; const c = i % 2, r = i / 2 | 0; return [c / 2 + 0.002, 1 - (r + 0.98) / 14, (c + 1) / 2 - 0.002, 1 - (r + 0.02) / 14]; };
  const vCell = i => { i %= 16; const c = i % 8, r = i / 8 | 0; return [(c + 0.02) / 8, 1 - (r + 0.99) / 2, (c + 0.98) / 8, 1 - (r + 0.01) / 2]; };
  const pCell = i => { i %= 12; const c = i % 4, r = i / 4 | 0; return [(c + 0.01) / 4, 1 - (r + 0.99) / 3, (c + 0.99) / 4, 1 - (r + 0.01) / 3]; };
  const fCell = i => { i %= 4; const c = i % 2, r = i / 2 | 0; return [(c + 0.004) / 2, 1 - (r + 0.99) / 2, (c + 0.996) / 2, 1 - (r + 0.01) / 2]; };
  const fit = (g, s, px, w, wt = 400) => { do { g.font = `${wt} ${px}px ${K.FONT}`; if (g.measureText(s).width <= w) break; px -= 2; } while (px > 10); return px; };
  function mats() {
    const M = {};
    M.h = atlas(2048, 2048, g => { SIGNS.forEach(([t, s, bg, fg, f], i) => {
      const x = (i % 2) * 1024, y = (i / 2 | 0) * 2048 / 14, H = 2048 / 14; g.save(); g.beginPath(); g.rect(x, y, 1024, H); g.clip(); const gr = g.createLinearGradient(0, y, 0, y + H); gr.addColorStop(0, bg); gr.addColorStop(1, K.hex(bg).multiplyScalar(0.78).getStyle()); g.fillStyle = gr; g.fillRect(x, y, 1024, H); g.strokeStyle = fg; g.globalAlpha = 0.55; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, 1006, H - 18); g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 84, y + H / 2, 59, 0, 7); g.fill(); ZZAL.drawHead(g, pk(f), x + 84, y + H / 2, 54); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, t, 82, 820); g.fillText(t, x + 578, y + H * 0.4); fit(g, s, 31, 800, 800); g.globalAlpha = 0.92; g.fillText(s, x + 578, y + H * 0.81);
      // 때 · 햇빛 바램
      g.globalAlpha = 0.16; g.fillStyle = '#000'; for (let k = 0; k < 9; k++) g.fillRect(x + K.hash(i, k, 1) * 1024, y + 8, 2 + K.hash(i, k, 2) * 5, 14 + K.hash(i, k, 3) * 60); g.restore(); }); }, { pic: 1, night: 0.85 });
    M.v = atlas(1024, 1024, g => { VERT.forEach(([t, bg, fg], i) => { const x = (i % 8) * 128, y = (i / 8 | 0) * 512; g.fillStyle = bg; g.fillRect(x, y, 128, 512); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, 114, 498); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = t.length, px = Math.min(94, 440 / n); g.font = `400 ${px}px ${K.FONT}`; [...t].forEach((ch, k) => g.fillText(ch, x + 64, y + 256 + (k - (n - 1) / 2) * px * 1.1)); }); }, { night: 0.9 });
    M.p = atlas(1024, 1024, g => { POST.forEach(([k, t], i) => { const x = (i % 4) * 256, y = (i / 4 | 0) * 1024 / 3, H = 1024 / 3; g.fillStyle = ['#f6f1e2', '#ffe9a8', '#e9f0f4', '#fbd9dd'][i % 4]; g.fillRect(x, y, 256, H); ZZAL.drawRect(g, pk(k), x + 12, y + 12, 232, H - 88, true); g.fillStyle = i % 3 ? '#b8323f' : '#22252b'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, t, 54, 226); g.fillText(t, x + 128, y + H - 40); g.fillStyle = 'rgba(80,60,30,.12)'; g.fillRect(x + 127, y, 2, H); g.fillRect(x, y + H * 0.5, 256, 2); }); }, { pic: 1, r: 0.9, dbl: 1 });
    // 1층 진열창: 문방구 선반 · 오락실 · 식당 · 셔터
    M.f = atlas(2048, 1024, g => {
      const R = K.rng(77), cell = (i, f) => { g.save(); g.translate((i % 2) * 1024, (i / 2 | 0) * 512); g.beginPath(); g.rect(0, 0, 1024, 512); g.clip(); f(); g.restore(); }, inside = (a, b) => { const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, 1024, 512); };
      const door = x => { g.fillStyle = '#b9c0c6'; g.fillRect(x, 60, 190, 452); g.fillStyle = 'rgba(150,196,214,.85)'; g.fillRect(x + 14, 76, 162, 436); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x + 30, 500); g.lineTo(x + 110, 80); g.lineTo(x + 150, 80); g.lineTo(x + 70, 500); g.fill(); g.fillStyle = '#e8ecef'; g.fillRect(x + 150, 260, 12, 80); g.fillStyle = '#b8323f'; g.fillRect(x + 40, 150, 110, 44); g.fillStyle = '#fff'; g.font = `400 30px ${K.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('영업중', x + 95, 173); };
      cell(0, () => { inside('#ffe9b8', '#c9985a'); for (let r = 0; r < 4; r++) { const y = 110 + r * 108; g.fillStyle = '#6d4a2a'; g.fillRect(250, y, 774, 12); for (let x = 262; x < 1010;) { const w = 20 + R() * 46, h = 38 + R() * 48; g.fillStyle = ['#e03131', '#f2c230', '#1c7ed6', '#2f9e44', '#f8f9fa', '#e64980', '#ff922b', '#5c3d99'][R() * 8 | 0]; g.fillRect(x, y - h, w, h); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 4, y - h * 0.65, w - 8, h * 0.22); x += w + 5; } } door(30); });
      cell(1, () => { inside('#241a3d', '#120d20'); for (let k = 0; k < 6; k++) { const x = 250 + k * 128; g.fillStyle = ['#2b3a8f', '#8f2432', '#1e7f4f'][k % 3]; g.fillRect(x, 130, 104, 382); g.fillStyle = '#0b0d14'; g.fillRect(x + 8, 180, 88, 100); ZZAL.drawRect(g, ZZAL.poolUse('arcade')[k % Math.max(1, ZZAL.poolUse('arcade').length)] || 'title', x + 13, 185, 78, 90, true); g.fillStyle = '#ffe066'; g.fillRect(x + 8, 140, 88, 30); g.fillStyle = '#d9dde2'; g.fillRect(x + 4, 292, 96, 26); g.fillStyle = '#e03131'; g.beginPath(); g.arc(x + 28, 298, 10, 0, 7); g.fill(); } door(30); });
      cell(2, () => { inside('#fff0cf', '#d8a45e'); g.fillStyle = '#7a4a2a'; g.fillRect(240, 350, 784, 24); g.fillStyle = '#5d3a20'; g.fillRect(240, 374, 784, 138); for (let k = 0; k < 7; k++) { const x = 300 + k * 108; g.fillStyle = '#c93a2a'; g.beginPath(); g.arc(x, 110, 26, 0, 7); g.fill(); g.fillStyle = '#ffd98a'; g.fillRect(x - 8, 84, 16, 6); g.fillStyle = '#f3efe4'; g.beginPath(); g.ellipse(x, 346, 34, 12, 0, 0, 7); g.fill(); g.fillStyle = '#d8432f'; g.beginPath(); g.ellipse(x, 340, 26, 8, 0, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.fillRect(420, 170, 420, 110); g.fillStyle = '#b8323f'; g.font = `400 60px ${K.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('외상 안감사', 630, 228); door(30); });
      cell(3, () => { inside('#a9b1b7', '#8a9298'); for (let y = 0; y < 512; y += 17) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, y, 1024, 4); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, y + 5, 1024, 3); } g.save(); g.translate(430, 280); g.rotate(-0.06); g.font = `400 118px ${K.FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 16; g.strokeStyle = '#1c7ed6'; g.strokeText('뭉탱이', 0, 0); g.fillStyle = '#ffe066'; g.fillText('뭉탱이', 0, 0); g.fillStyle = '#b8323f'; g.font = `400 52px ${K.FONT}`; g.fillText('왔다 감', 120, 98); g.restore(); ZZAL.drawHead(g, 'mungtaengi', 850, 270, 112); });
    }, { pic: 1, night: 0.6, r: 0.25 });
    return M;
  }
  const SIDE = [[0, 1, 1, 0], [0, -1, -1, 0], [1, 0, 0, -1], [-1, 0, 0, 1]]; // [바깥 x, z, 오른쪽 x, z]
  // ---------- 건물에 붙는 것들 ----------
  function dress() {
    const M = mats(), qh = quads(), qv = quads(), qp = quads(), qf = quads(), b = B({ jitter: false }), R = K.rng(311); let ns = 0, nv = 0, np = 0, nf = 0;
    for (const d of bds) {
      const yb = d.y0 + 1, cap = Math.min(d.nf, 3);
      SIDE.forEach(([nx, nz, rx, rz], s) => {
        if (d.shut === s) return; const L = nx ? d.dd : d.w, D = (nx ? d.w : d.dd) / 2, X = (a, o) => d.cx + nx * (D + o) + rx * a, Z = (a, o) => d.cz + nz * (D + o) + rz * a, ry = Math.atan2(nx, nz), n = Math.max(1, Math.round(L / 5.8)), W = L / n;
        const front = nx * (C.x - d.cx) + nz * (C.z - d.cz) > 0, bx = (mt, c, a, y, o, w, h, t, geo) => b.mat(mt).add(geo || G.box, c, X(a, o), y, Z(a, o), 0, ry, 0, w, h, t);
        for (let k = 0; k < n; k++) {
          const a = (k - (n - 1) / 2) * W; quad(qf, X(a, -0.31), yb + 1.62, Z(a, -0.31), rx, rz, W - 0.25, 2.5, fCell(d.full ? nf++ % 3 : R() < 0.2 ? 3 : nf++ % 3));
          const sign = (j, y) => { const w = Math.min(W - 0.35, 6.4), h = Math.min(0.98, w / 6.2), si = ns++; bx('metal', '#3a3f46', a, y, 0.13, w + 0.12, h + 0.12, 0.26); quad(qh, X(a, 0.275), y, Z(a, 0.275), rx, rz, w, h, hCell(si * 5 + 3)); if (j === 0) for (const e of [-0.32, 0.32]) { bx('metal', '#2b2f36', a + w * e, y + h / 2 + 0.2, 0.4, 0.05, 0.05, 0.55); bx('metal', '#2b2f36', a + w * e, y + h / 2 + 0.15, 0.66, 0.34, 0.1, 0.16); } };
          sign(0, yb + 3.45); if (d.nf > 1 && R() < (front ? 0.9 : 0.55)) sign(1, yb + 3.8 + d.fh); if (cap > 2 && R() < (front ? 0.6 : 0.25)) sign(2, yb + 3.8 + d.fh * 2);
          // 차양
          const c0 = ['#b8323f', '#1f5fa8', '#2f7a4a', '#d08a1c', '#5d4a8a'][(ns * 3) % 5], m = Math.max(5, Math.round(W / 0.55)); for (let q = 0; q < m; q++) { const aa = a + (q + 0.5) / m * (W - 0.4) - (W - 0.4) / 2; b.mat('fabric').addM(G.box, q % 2 ? '#efe9da' : c0, K.mat4(X(aa, 0.62), yb + 2.74, Z(aa, 0.62), 0, ry, 0, 1, 1, 1).multiply(K.mat4(0, 0, 0, 0.36, 0, 0, (W - 0.4) / m, 0.05, 1.3))); b.add(G.box, q % 2 ? '#e4dcc8' : c0, X(aa, 1.2), yb + 2.42, Z(aa, 1.2), 0, ry, 0, (W - 0.4) / m, 0.2, 0.04); }
        }
        // 돌출 간판: 모서리에 세로로
        const nb = (front ? 1 : 0) + (R() < 0.7 ? 1 : 0); for (let e = 0; e < nb; e++) { const sg = e ? -1 : 1, a = sg * (L / 2 - 0.42), h = Math.min(2.9, d.h - 5), y = yb + 4.5 + h / 2; if (h < 1.4) continue; const w = h / 3.6; b.mat('metal').add(G.box, '#31363d', X(a, 0.3 + w / 2), y, Z(a, 0.3 + w / 2), 0, ry, 0, 0.24, h + 0.1, w + 0.08); for (const q of [-0.4, 0.4]) bx('metal', '#50565e', a, y + q * h, 0.16, 0.06, 0.06, 0.34); const vc = vCell(nv++ * 7 + 2); for (const f of [-1, 1]) quad(qv, X(a + f * 0.128, 0.3 + w / 2), y, Z(a + f * 0.128, 0.3 + w / 2), -nx * f, -nz * f, w, h, vc); }
        // 실외기 · 배관 · 벽보
        for (let j = 1; j <= d.nf; j++) for (let k = 0; k < Math.round(L / 3); k++) if (R() < 0.3) { const a = (k + 0.5) * 3 - L / 2 + 0.9, y = yb + 3.8 + (j - 1) * d.fh + 1.0; if (Math.abs(a) > L / 2 - 0.7) continue; bx('metal', '#d9dcde', a, y, 0.36, 0.86, 0.62, 0.38); b.mat('metal').addM(G.cyl12, '#565c63', K.mat4(X(a - 0.1, 0.56), y, Z(a - 0.1, 0.56), 0, ry, 0, 1, 1, 1).multiply(K.mat4(0, 0, 0, PI / 2, 0, 0, 0.24, 0.03, 0.24))); bx('metal', '#6c737a', a, y - 0.36, 0.3, 0.9, 0.05, 0.5); }
        b.mat('metal').add(G.cyl8, '#8a9197', X(L / 2 - 0.14, 0.1), yb + d.h / 2, Z(L / 2 - 0.14, 0.1), 0, 0, 0, 0.06, d.h, 0.06);
        for (let k = 0; k < 2; k++) if (R() < 0.75) { const a = (R() - 0.5) * (L - 1.4); quad(qp, X(a, 0.34), yb + 1.15 + R() * 0.3, Z(a, 0.34), rx, rz, 0.62, 0.82, pCell(np++)); bx('wood', '#6d4a2a', a, yb + 1.0, 0.27, 0.72, 1.5, 0.06); }
        // 가게 앞 잡동사니
        const N = Math.round(L / 2.2); for (let k = 0; k < N; k++) { if (R() < 0.35) continue; const a = (k + 0.5) / N * L - L / 2 + (R() - 0.5) * 0.4, x = X(a, 0.62), z = Z(a, 0.62), y = K.heightAt(x, z), t = R(); if (y < 0.6) continue; clutter(b, qp, x, y, z, ry, t, R, np++); }
      });
      // 빈 옆벽 대신 옥상 물건: 빨랫줄 · 화분 · 장독
      const ty = yb + d.h; for (let k = 0; k < 4; k++) { const x = d.cx + (R() - 0.5) * (d.w - 2), z = d.cz + (R() - 0.5) * (d.dd - 2); b.mat('fabric').add(G.cyl12, '#a8432f', x, ty + 0.3, z, 0, 0, 0, 0.3, 0.42, 0.3).mat('none').add(K.blob(k, 1, 0.3), '#5d8a3a', x, ty + 0.75, z, 0, R() * 3, 0, 0.42, 0.42, 0.42); }
    }
    qmesh(qh, M.h); qmesh(qv, M.v); qmesh(qp, M.p); qmesh(qf, M.f); const m = b.mesh(); m.userData.noCol = true; K.scene.add(m); City3D.mats = M;
  }
  function clutter(b, qp, x, y, z, ry, t, R, i) {
    if (t < 0.3) { const c = ['#a8432f', '#8a3a2a', '#c94b3a'][i % 3]; b.mat('fabric').add(G.cyl12, c, x, y + 0.2, z, 0, 0, 0, 0.3, 0.42, 0.3).add(G.cyl12, K.hex(c).multiplyScalar(0.8), x, y + 0.4, z, 0, 0, 0, 0.34, 0.06, 0.34).mat('none'); for (let k = 0; k < 6; k++) b.add(K.blob(k % 5, 1, 0.3), k % 3 ? '#4f7a34' : '#7da24a', x + Math.cos(k * 1.1) * 0.16, y + 0.62 + (k % 3) * 0.13, z + Math.sin(k * 1.1) * 0.16, 0, k, 0, 0.2, 0.2, 0.2); for (let k = 0; k < 4; k++) b.add(G.sph, ['#ff6b81', '#ffd43b'][k % 2], x + Math.cos(k * 1.7 + 1) * 0.2, y + 0.92, z + Math.sin(k * 1.7 + 1) * 0.2, 0, 0, 0, 0.05, 0.05, 0.05); } // 고무통 화분
    else if (t < 0.5) { const c = i % 2 ? '#c92a2a' : '#1c6fb5'; b.mat('none').add(G.cyl12, c, x, y + 0.44, z, 0, 0, 0, 0.17, 0.05, 0.17); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.8; K.beam(b, c, x + Math.cos(a) * 0.12, y + 0.43, z + Math.sin(a) * 0.12, x + Math.cos(a) * 0.19, y, z + Math.sin(a) * 0.19, 0.035, 0.035); } } // 플라스틱 의자
    else if (t < 0.68) { b.mat('skin'); for (let k = 0; k < 3; k++) b.add(K.blob(k, 1, 0.22), k === 1 ? '#e8e6df' : '#2f3238', x + (k - 1) * 0.3, y + 0.2, z + (k % 2) * 0.14, 0, k, 0, 0.27, 0.3, 0.27); } // 쓰레기 봉투
    else if (t < 0.84) { for (let k = 0; k < 3; k++) b.mat('planks').add(G.box, ['#b98d56', '#c9a068', '#a87c48'][k], x + (R() - 0.5) * 0.12, y + 0.17 + k * 0.33, z + (R() - 0.5) * 0.1, 0, ry + (R() - 0.5) * 0.5, 0, 0.56 - k * 0.06, 0.32, 0.44); } // 묶음배송 상자
    else { const c = Math.cos(ry), s = Math.sin(ry); for (const q of [-1, 1]) { b.mat('wood').add(G.box, '#5a3d24', x + s * q * 0.17, y + 0.48, z + c * q * 0.17, 0, ry, 0, 0.6, 0.96, 0.03); quad(qp, x + s * q * 0.19, y + 0.5, z + c * q * 0.19, c * q, -s * q, 0.52, 0.82, pCell(i)); } } // 입간판
    K.circle(x, z, 0.3, 1.2);
  }

  // ---------- 전봇대와 뭉탱이로 엉킨 전선 ----------
  function wires() {
    const P = {}, b = B({ jitter: false }), w = B({ ao: false, jitter: false, mat: 'none' }), q = quads(); let n = 0;
    for (let i = -3; i <= 2; i++) for (let j = -3; j <= 2; j++) { const x = C.x + i * 20 + 6.55, z = C.z + j * 20 + 6.55, d = Math.hypot(x - C.x, z - C.z); if (d < 17 || d > 47 || K.nearRes(x, z, 0.1) && d < 21) continue; const y = K.heightAt(x, z); if (y < 1) continue; P[i + ',' + j] = [x, y, z]; }
    for (const k in P) {
      const [x, y, z] = P[k]; b.mat('concrete').add(new THREE.CylinderGeometry(0.13, 0.2, 8.6, 12), '#b5b1a8', x, y + 4.3, z); for (let r = 0; r < 5; r++) b.mat('none').add(G.cyl12, r % 2 ? '#22252a' : '#f0c02f', x, y + 0.5 + r * 0.26, z, 0, 0, 0, 0.2, 0.26, 0.2);
      for (const [yy, l] of [[8.1, 1.9], [7.5, 1.5]]) { b.mat('metal').add(G.box, '#7c828a', x, y + yy, z, 0, PI / 4, 0, l, 0.1, 0.1); for (const e of [-0.9, 0, 0.9]) b.mat('none').add(G.cyl8, '#e9e4d8', x + Math.cos(PI / 4) * e * l / 2, y + yy + 0.13, z - Math.sin(PI / 4) * e * l / 2, 0, 0, 0, 0.05, 0.18, 0.05); }
      if (n % 2) b.mat('metal').add(G.cyl20, '#8f979d', x + 0.36, y + 6.6, z + 0.2, 0, 0, 0, 0.3, 0.95, 0.3).add(G.cyl12, '#6f777d', x + 0.36, y + 7.12, z + 0.2, 0, 0, 0, 0.12, 0.14, 0.12); // 변압기
      for (let r = 0; r < 9; r++) { const a = r * 0.9; w.add(new THREE.TorusGeometry(0.24 + (r % 3) * 0.07, 0.018, 4, 14), '#1b1d21', x + Math.cos(a) * 0.14, y + 6.1 + (r % 4) * 0.12, z + Math.sin(a) * 0.14, 0.5 + r, a, 0); } // 감아 둔 통신선 뭉탱이
      for (const [rx, rz, h] of [[1, 0, 1.75], [0, -1, 1.75]]) quad(q, x - rz * 0.215, y + h, z + rx * 0.215, rx, rz, 0.4, 0.54, pCell(n * 5 + (rx ? 0 : 3)));
      K.circle(x, z, 0.24); K.reserve(x, z, 0.5); n++;
      const [i, j] = k.split(',').map(Number);
      for (const [a, c] of [[i + 1, j], [i, j + 1]]) { const o = P[a + ',' + c]; if (!o) continue; for (let s = 0; s < 6; s++) { const e = (s % 3 - 1) * 0.6, yy = s < 3 ? 8.25 : 6.6 + (s - 3) * 0.22, sag = s < 3 ? 0.55 : 0.8 + (s % 2) * 0.35, pt = []; for (let u = 0; u <= 9; u++) { const t = u / 9; pt.push(V(x + (o[0] - x) * t + e * 0.7, y + (o[1] - y) * t + yy - Math.sin(t * PI) * sag, z + (o[2] - z) * t - e * 0.7)); } w.addM(K.tube(pt, pt.map(() => s < 3 ? 0.02 : 0.032), 4), '#17191d', K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1)); } }
    }
    const m = b.mesh(), wm = w.mesh(); wm.castShadow = false; m.userData.noCol = wm.userData.noCol = true; K.scene.add(m, wm); qmesh(q, City3D.mats.p);
  }
  // ---------- 보도 턱 ----------
  function curbs() {
    const b = B({ jitter: false, ao: false }); b.mat('concrete');
    for (let i = -3; i <= 2; i++) for (let j = -3; j <= 2; j++) { const x0 = C.x + i * 20 + 6, z0 = C.z + j * 20 + 6; for (const [ax, az, dx, dz] of [[0, 0, 1, 0], [0, 14, 1, 0], [0, 0, 0, 1], [14, 0, 0, 1]]) for (let k = 0; k < 7; k++) {
      const xa = x0 + ax + dx * k * 2, za = z0 + az + dz * k * 2, xb = xa + dx * 2, zb = za + dz * 2, mx = (xa + xb) / 2, mz = (za + zb) / 2, d = Math.hypot(mx - C.x, mz - C.z); if (d < 15.4 || d > 46.5) continue; const ya = K.heightAt(xa, za), yb = K.heightAt(xb, zb); if (Math.min(ya, yb) < 0.9 || Math.abs(ya - yb) > 0.7) continue;
      K.beam(b, (k + i + j) % 4 === 0 ? '#c9b04a' : '#a9a79f', xa, ya + 0.02, za, xb, yb + 0.02, zb, dx ? 0.2 : 0.24, dx ? 0.24 : 0.2); } }
    const m = b.mesh(); m.castShadow = false; m.userData.noCol = true; K.scene.add(m); K.cull(m, 1e9);
  }

  // ---------- 사람 (앉은 할아방탱이 · 쪼그린 케초딩) ----------
  function doll(g, key, o) {
    const b = B({ crease: 60 }), s = o.s || 1, sit = o.pose === 'sit', up = o.pose === 'stand', hy = sit ? 0.12 : up ? 0.78 : 0.34, L = (pts, r, c, mt = 'fabric') => b.mat(mt).addM(K.tube(pts.map(p => V(...p)), r, 10), c, K.mat4(0, 0, 0, 0, 0, 0, 1, 1, 1));
    b.mat('fabric').add(new THREE.LatheGeometry([[0.001, -0.02], [0.17, 0], [0.19, 0.12], [0.175, 0.3], [0.19, 0.44], [0.12, 0.53], [0.06, 0.56], [0.001, 0.57]].map(p => new THREE.Vector2(...p)), 20), o.top, 0, hy, 0, o.lean || 0.1, 0, 0, 1, 1, 0.78);
    for (const q of [-1, 1]) {
      if (sit) { L([[q * 0.1, hy + 0.07, 0.02], [q * 0.3, hy + 0.1, 0.22], [q * 0.12, hy + 0.05, 0.42]], [0.085, 0.075, 0.055], o.bot); b.mat('skin').add(G.sph, '#f0c9a8', q * 0.08, hy + 0.04, 0.46, 0, 0, 0, 0.055, 0.045, 0.09); }
      else if (up) { L([[q * 0.1, hy + 0.08, 0], [q * 0.105, 0.42, 0.02], [q * 0.11, 0.06, 0]], [0.09, 0.075, 0.06], o.bot); b.mat('skin').add(G.sph, '#2b2d33', q * 0.11, 0.045, 0.05, 0, 0, 0, 0.06, 0.05, 0.12); }
      else { L([[q * 0.1, hy + 0.05, 0.02], [q * 0.17, hy + 0.12, 0.34], [q * 0.13, 0.05, 0.2]], [0.085, 0.07, 0.05], o.bot); b.mat('skin').add(G.sph, '#f3f0ea', q * 0.13, 0.04, 0.26, 0, 0, 0, 0.055, 0.045, 0.11); }
      if (up && !(o.wave && q > 0)) { L([[q * 0.19, hy + 0.45, 0], [q * 0.26, hy + 0.24, 0.02], [q * 0.24, hy + 0.02, 0.08]], [0.055, 0.045, 0.036], o.top); b.mat('skin').add(G.sph, '#f0c9a8', q * 0.24, hy - 0.03, 0.09, 0, 0, 0, 0.042, 0.055, 0.04); }
      else if (up) { L([[q * 0.19, hy + 0.45, 0], [q * 0.34, hy + 0.56, 0.04], [q * 0.36, hy + 0.86, 0.06]], [0.055, 0.045, 0.036], o.top); b.mat('skin').add(G.sph, '#f0c9a8', q * 0.36, hy + 0.93, 0.06, 0, 0, 0, 0.042, 0.06, 0.03); }
      else { L([[q * 0.19, hy + 0.44, 0.04], [q * 0.27, hy + 0.25, 0.14], [q * 0.16, hy + 0.2, 0.36]], [0.055, 0.045, 0.036], o.top); b.mat('skin').add(G.sph, '#f0c9a8', q * 0.15, hy + 0.2, 0.4, 0, 0, 0, 0.045, 0.04, 0.05); }
    }
    const m = b.mesh(), t = new THREE.Group(); t.add(m); const h = Park3D.head(key, 0.95); h.position.set(0, hy + 0.79, 0.07); h.rotation.x = o.nod || 0; t.add(h); t.scale.setScalar(s); g.add(t); K.anims.push((dt, tt) => { if (g.visible) h.rotation.z = Math.sin(tt * 1.3 + s * 9) * 0.06; }); return t;
  }
  // ---------- 노점 · 평상 · 오락기 · 오토바이 · 신호등 · 현수막 ----------
  const talk = (id, name, x, z, rr, h) => K.talkSpots.push({ id, name, x, z, rr, h });
  function pojang(x, z, ry) { // 떡볶이 포장마차
    const g = new THREE.Group(), b = B({ crease: 40 }), W = 3.0, D = 1.9; for (const a of [-1, 1]) for (const c of [-1, 1]) b.mat('metal').add(G.cyl8, '#aeb4b9', a * W / 2, 1.2, c * D / 2, 0, 0, 0, 0.035, 2.4, 0.035);
    b.mat('fabric'); const n = 10; for (let k = 0; k < n; k++) { const a0 = PI * k / n, a1 = PI * (k + 1) / n, p = a => [Math.cos(a) * (D / 2 + 0.25), 2.05 + Math.sin(a) * 0.62], [z0, y0] = p(a0), [z1, y1] = p(a1), L = Math.hypot(z1 - z0, y1 - y0); b.add(G.box, k % 2 ? '#e8622c' : '#f0702f', 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(-(y1 - y0), z1 - z0) , 0, 0, W + 0.5, 0.05, L + 0.02); }
    for (const e of [-1, 1]) b.add(G.box, '#d9541f', e * (W / 2 + 0.05), 1.25, -0.25, 0, 0, 0, 0.04, 1.7, D - 0.6); b.add(G.box, '#d9541f', 0, 1.3, -D / 2, 0, 0, 0, W, 1.6, 0.04);
    for (let k = 0; k < 12; k++) b.add(G.box, k % 2 ? '#f5efe0' : '#e8622c', (k + 0.5) / 12 * (W + 0.4) - (W + 0.4) / 2, 1.96, D / 2 + 0.26, 0.1, 0, 0, (W + 0.4) / 12, 0.24, 0.03);
    b.mat('metal').add(G.box, '#c3c8cc', 0, 0.86, 0.3, 0, 0, 0, W - 0.1, 0.06, 1.1).mat('fabric').add(G.box, '#e8622c', 0, 0.44, 0.8, 0, 0, 0, W - 0.1, 0.8, 0.04);
    // 떡볶이 판 · 튀김 · 어묵 통
    b.mat('metal').add(G.box, '#7c838a', -0.75, 0.93, 0.35, 0, 0, 0, 1.15, 0.12, 0.8).mat('skin').add(G.box, '#c4281a', -0.75, 0.985, 0.35, 0, 0, 0, 1.07, 0.03, 0.72); const R = K.rng(8); for (let k = 0; k < 46; k++) b.add(G.cyl8, k % 4 ? '#e8502f' : '#f0d9b8', -0.75 + (R() - 0.5) * 0.95, 1.01 + R() * 0.03, 0.35 + (R() - 0.5) * 0.6, PI / 2, 0, R() * 3, 0.03, 0.2, 0.03);
    b.mat('metal').add(G.box, '#7c838a', 0.45, 0.96, 0.35, 0, 0, 0, 0.8, 0.2, 0.8).mat('none').add(G.box, '#c79a58', 0.45, 1.05, 0.35, 0, 0, 0, 0.72, 0.03, 0.72); for (let k = 0; k < 12; k++) b.mat('wood').add(G.cyl6, '#e0c48a', 0.2 + (k % 4) * 0.17, 1.2, 0.12 + (k / 4 | 0) * 0.22, 0.12, 0, (k % 3 - 1) * 0.1, 0.012, 0.42, 0.012).mat('skin').add(G.box, '#d8a868', 0.2 + (k % 4) * 0.17, 1.1, 0.12 + (k / 4 | 0) * 0.22, 0, 0, 0, 0.07, 0.12, 0.03); for (let k = 0; k < 14; k++) b.add(K.blob(k % 5, 1, 0.2), '#d99a3e', 1.15 + (R() - 0.5) * 0.4, 0.95 + R() * 0.12, 0.35 + (R() - 0.5) * 0.6, 0, R() * 3, 0, 0.12, 0.05, 0.07);
    for (const e of [-1, 0, 1]) { b.mat('none').add(G.cyl12, '#c92a2a', e * 0.95, 0.46, 1.55, 0, 0, 0, 0.18, 0.05, 0.18); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.8; K.beam(b, '#c92a2a', e * 0.95 + Math.cos(a) * 0.12, 0.45, 1.55 + Math.sin(a) * 0.12, e * 0.95 + Math.cos(a) * 0.2, 0, 1.55 + Math.sin(a) * 0.2, 0.035, 0.035); } }
    const bulb = B({ ao: false, mat: 'none' }); for (const e of [-1, 0, 1]) bulb.add(G.sph, '#fff', e * 0.9, 1.95, 0.3, 0, 0, 0, 0.07, 0.09, 0.07); g.add(new THREE.Mesh(bulb.geo(), K.lampMat)); g.add(b.mesh());
    const t = K.textPlane('떡볶이 내놔', 2.1, { fg: '#fff3cf', stroke: '#6b1a0c', size: 84, glow: 0.4 }); t.position.set(0, 0.46, 0.83); g.add(t); const gl = new THREE.Sprite(K.glowMat); gl.scale.set(3, 3, 1); gl.position.set(0, 1.9, 0.4); g.add(gl);
    K.place(g, x, z, ry); K.obox(x, z, W, 1.9, ry); K.reserve(x, z, 2.2); K.cull(g, 130); talk('ctteok', '떡볶이 포장마차', x + Math.sin(ry) * 0.9, z + Math.cos(ry) * 0.9, 0.9, 2.6);
  }
  function pyeong(x, z, ry) { // 평상에 앉은 할아방탱이
    const g = new THREE.Group(), b = B({ crease: 40 }); for (let k = 0; k < 9; k++) b.mat('planks').add(G.box, k % 2 ? '#a87a48' : '#b98a55', -1.12 + k * 0.28, 0.42, 0, 0, 0, 0, 0.265, 0.06, 1.7); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.mat('wood').add(G.box, '#7a5331', a * 1.05, 0.2, c * 0.7, 0, 0, 0, 0.12, 0.4, 0.12); b.mat('wood').add(G.box, '#7a5331', 0, 0.34, 0.8, 0, 0, 0, 2.4, 0.12, 0.08).add(G.box, '#7a5331', 0, 0.34, -0.8, 0, 0, 0, 2.4, 0.12, 0.08);
    b.mat('wood').add(G.box, '#c89a5a', 0.15, 0.52, 0.1, 0, 0.1, 0, 0.56, 0.14, 0.56); for (let k = 0; k < 9; k++) b.mat('none').add(G.cyl8, k % 2 ? '#2f7a4a' : '#b8323f', 0.15 + ((k * 5) % 7 - 3) * 0.075, 0.61, 0.1 + ((k * 3) % 7 - 3) * 0.075, 0, 0, 0, 0.032, 0.03, 0.032); // 장기판
    b.mat('metal').add(G.sph, '#d9b84a', 0.95, 0.52, -0.4, 0, 0, 0, 0.15, 0.13, 0.15).mat('skin').add(K.blob(1, 2, 0.05), '#e0c46a', 0.9, 0.55, 0.45, 0, 0, 0, 0.12, 0.13, 0.12).add(K.blob(2, 2, 0.05), '#d8b95c', 0.68, 0.55, 0.58, 0, 0, 0, 0.12, 0.13, 0.12); // 주전자 · 겨울배
    b.mat('metal').add(G.cyl8, '#d9dde0', -0.2, 1.6, -1.05, 0, 0, 0, 0.035, 3.2, 0.035); for (let k = 0; k < 10; k++) { const a = (k + 0.5) / 10 * PI2; b.mat('fabric').addM(new THREE.ConeGeometry(1.75, 0.62, 3, 1, true, a - PI / 10, PI / 5), k % 2 ? '#2f7a4a' : '#f0ead8', K.mat4(-0.2, 3.0, -1.05, 0, 0, 0, 1, 1, 1)); } // 파라솔
    g.add(b.mesh()); const a = new THREE.Group(), c = new THREE.Group(); doll(a, 'oldkane', { top: '#efeadd', bot: '#8a8f78', pose: 'sit', nod: 0.12 }); a.position.set(-0.62, 0.45, 0.1); a.rotation.y = 0.9; doll(c, 'mungtaengi', { top: '#7d8fa8', bot: '#4a4f58', pose: 'sit', nod: 0.2 }); c.position.set(0.85, 0.45, 0.1); c.rotation.y = -1.2; g.add(a, c);
    K.place(g, x, z, ry); K.obox(x, z, 2.5, 1.7, ry); K.reserve(x, z, 1.8); K.cull(g, 120); talk('cpyeong', '평상 할아방탱이', x + Math.sin(ry) * 0.9, z + Math.cos(ry) * 0.9, 0.7, 2.2);
  }
  function mungu(x, z, ry) { // 문방구 앞 꼬마 오락기 넷과 케초딩
    const g = new THREE.Group(), b = B({ crease: 40 }), q = quads(), KS = ZZAL.poolUse('arcade'); const col = ['#2b5fb8', '#b8323f', '#2f8a55', '#d08a1c'];
    for (let k = 0; k < 4; k++) { const cx = (k - 1.5) * 0.74, s = new THREE.Shape(); [[-0.34, 0], [0.3, 0], [0.3, 0.52], [0.4, 0.6], [0.12, 0.72], [-0.02, 1.16], [0.1, 1.26], [0.06, 1.38], [-0.34, 1.38]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const eg = new THREE.ExtrudeGeometry(s, { depth: 0.56, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 }); eg.translate(0, 0, -0.28); b.mat('metal').addM(eg, col[k], K.mat4(cx, 0, 0, 0, -PI / 2, 0, 1, 1, 1));
      b.mat('none').add(G.box, '#0d0f14', cx, 0.95, 0.075, -0.3, 0, 0, 0.5, 0.42, 0.03).add(G.sph, '#e03131', cx - 0.13, 0.76, 0.26, 0, 0, 0, 0.032, 0.032, 0.032).add(G.cyl6, '#c9ced2', cx - 0.13, 0.71, 0.26, 0, 0, 0, 0.01, 0.09, 0.01); for (let e = 0; e < 4; e++) b.add(G.cyl8, ['#ffd43b', '#4dabf7', '#51cf66', '#ff6b6b'][e], cx + 0.05 + (e % 2) * 0.08, 0.685 + (e < 2 ? 0.02 : 0), 0.22 + (e / 2 | 0) * 0.08, 0.35, 0, 0, 0.022, 0.03, 0.022);
      const m = K.zzalPlane(KS.length ? KS[k % KS.length] : 'title', 0.44, 0.36, { glow: 0.75, seed: k }); m.position.set(cx, 0.957, 0.095); m.rotation.x = -0.3; g.add(m); b.mat('none').add(G.cyl12, '#1c6fb5', cx, 0.24, 0.85, 0, 0, 0, 0.14, 0.04, 0.14).mat('metal').add(G.cyl8, '#8d949b', cx, 0.12, 0.85, 0, 0, 0, 0.03, 0.24, 0.03); }
    void q; g.add(b.mesh()); const a = new THREE.Group(), c = new THREE.Group(); doll(a, 'smile', { top: '#f2c230', bot: '#2b5fb8', pose: 'squat', s: 0.82, nod: 0.05, lean: 0.25 }); a.position.set(-0.37, 0.02, 1.02); a.rotation.y = PI; doll(c, 'mungtaengi', { top: '#e8e4da', bot: '#3a3f48', pose: 'squat', s: 0.86, nod: 0.05, lean: 0.25 }); c.position.set(1.1, 0.02, 1.08); c.rotation.y = PI + 0.25; g.add(a, c);
    const t = K.textPlane('케초딩 지정석', 1.7, { bg: 'rgba(242,194,48,.97)', fg: '#2b2f36', size: 60, glow: 0.25 }); t.position.set(0, 1.62, -0.05); g.add(t); K.place(g, x, z, ry); K.obox(x, z, 3.1, 0.9, ry); K.reserve(x, z, 2.1); K.cull(g, 110); talk('cmungu', '문방구 오락기', x + Math.sin(ry) * 1.1, z + Math.cos(ry) * 1.1, 0.8, 1.9);
  }
  function scooter(b, x, z, ry, c) { // 코코닭 배달 오토바이
    const y = K.heightAt(x, z), M = K.mat4(x, y, z, 0, ry, -0.12, 1, 1, 1), ad = (mt, geo, col, ...r) => b.mat(mt).addM(geo, col, M.clone().multiply(K.mat4(...r))), tb = (p, r, col, mt = 'metal') => ad(mt, K.tube(p.map(e => V(...e)), r, 8), col, 0, 0, 0, 0, 0, 0, 1, 1, 1);
    for (const q of [-0.62, 0.62]) { ad('none', new THREE.TorusGeometry(0.23, 0.065, 8, 20), '#1b1d21', 0, 0.29, q, 0, PI / 2, 0, 1, 1, 1); ad('metal', G.cyl12, '#b9bfc5', 0, 0.29, q, 0, 0, PI / 2, 0.13, 0.08, 0.13); }
    tb([[0, 0.3, 0.62], [0, 0.72, 0.48], [0, 1.02, 0.36]], [0.045, 0.06, 0.04], c); tb([[0, 0.68, 0.5], [0, 0.42, 0.28], [0, 0.4, -0.1], [0, 0.56, -0.5]], [0.13, 0.12, 0.15, 0.14], c, 'skin'); ad('fabric', G.sph, '#24262b', 0, 0.72, -0.3, 0, 0, 0, 0.15, 0.07, 0.36); ad('metal', G.box, '#c92a2a', 0, 1.0, -0.62, 0, 0, 0, 0.48, 0.46, 0.46); ad('metal', G.box, '#f5efe0', 0, 1.24, -0.62, 0, 0, 0, 0.5, 0.05, 0.48); tb([[-0.3, 1.05, 0.28], [0, 1.03, 0.36], [0.3, 1.05, 0.28]], [0.022, 0.025, 0.022], '#2b2f36'); ad('none', G.sph, '#fff3cf', 0, 0.92, 0.47, 0, 0, 0, 0.085, 0.085, 0.05); for (const q of [-1, 1]) ad('metal', G.sph, '#30343a', q * 0.3, 1.22, 0.28, 0, 0, 0, 0.06, 0.045, 0.015); K.circle(x + Math.sin(ry) * 0.35, z + Math.cos(ry) * 0.35, 0.38); K.circle(x - Math.sin(ry) * 0.35, z - Math.cos(ry) * 0.35, 0.38); K.reserve(x, z, 0.9);
  }
  // 차 한 대 (옆모습을 밀어낸 몸통 + 유리)
  function car(b, m, c) {
    const add = (mt, geo, col, mm) => b.mat(mt).addM(geo, col, m.clone().multiply(mm)), I = K.mat4(0, 0, 0, 0, -PI / 2, 0, 1, 1, 1), sh = P => { const s = new THREE.Shape(); P.forEach((p, i) => i ? (p.length > 2 ? s.quadraticCurveTo(...p) : s.lineTo(...p)) : s.moveTo(...p)); return s; }, ex = (s, w, bv) => { const g = new THREE.ExtrudeGeometry(s, { depth: w - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -(w - bv * 2) / 2); return g; };
    if (!car.g) car.g = [ex(sh([[-1.95, 0.34], [-1.98, 0.7], [-1.95, 0.84, -1.7, 0.88], [0.75, 0.92], [1.7, 0.8], [1.98, 0.74, 1.98, 0.55], [1.95, 0.32]]), 1.76, 0.09), ex(sh([[-1.72, 0.86], [-1.35, 1.32], [-1.2, 1.45, -0.95, 1.46], [0.1, 1.46], [0.35, 1.44, 0.5, 1.32], [1.0, 0.88]]), 1.5, 0.1), ex(sh([[-1.5, 0.9], [-1.2, 1.32], [-0.5, 1.36], [-0.5, 0.9]]), 1.56, 0.02), ex(sh([[-0.42, 0.9], [-0.42, 1.36], [0.12, 1.36], [0.4, 1.28], [0.78, 0.9]]), 1.56, 0.02)];
    add('metal', car.g[0], c, I); add('metal', car.g[1], c, I); for (const k of [2, 3]) add('none', car.g[k], '#1f2a33', I); add('none', G.box, '#1f2a33', K.mat4(0, 1.13, 0.77, -0.86, 0, 0, 1.3, 0.62, 0.03)); add('none', G.box, '#1f2a33', K.mat4(0, 1.12, -1.55, 0.68, 0, 0, 1.3, 0.5, 0.03));
    add('metal', G.box, '#2b2f36', K.mat4(0, 0.4, 0, 0, 0, 0, 1.8, 0.14, 3.7)); add('metal', G.box, '#3a3f46', K.mat4(0, 0.5, 2.06, 0, 0, 0, 0.9, 0.18, 0.04)); add('none', G.box, '#f3f0e4', K.mat4(0, 0.42, 2.09, 0, 0, 0, 0.5, 0.12, 0.02)); add('none', G.box, '#f3f0e4', K.mat4(0, 0.6, -2.075, 0, 0, 0, 0.5, 0.12, 0.02));
    for (const q of [-1, 1]) { add('none', G.sph, '#fff6d8', K.mat4(q * 0.66, 0.66, 1.99, 0, 0, 0, 0.2, 0.1, 0.12)); add('none', G.box, '#d8323f', K.mat4(q * 0.7, 0.72, -2.05, 0, 0, 0, 0.26, 0.13, 0.05)); add('metal', G.sph, c, K.mat4(q * 0.98, 0.98, 0.62, 0, 0, 0, 0.12, 0.08, 0.07)); for (const wz of [-1.22, 1.22]) { add('none', G.cyl20, '#17191d', K.mat4(q * 0.78, 0.33, wz, 0, 0, PI / 2, 0.33, 0.22, 0.33)); add('metal', G.cyl12, '#c3c8cc', K.mat4(q * 0.9, 0.33, wz, 0, 0, PI / 2, 0.2, 0.03, 0.2)); for (let k = 0; k < 5; k++) add('metal', G.box, '#8d949b', K.mat4(q * 0.915, 0.33 + Math.cos(k * PI2 / 5) * 0.1, wz + Math.sin(k * PI2 / 5) * 0.1, k * PI2 / 5, 0, 0, 0.02, 0.18, 0.045)); } }
  }
  function lights() { // 신호등: 빨개맨 · 노랑맨 · 초록 뭉탱이
    const KEY = ['red', 'yellow', 'mungtaengi'], COL = ['#ff3b30', '#ffc021', '#2fd36a'], M = KEY.map((k, i) => { const c = K.canvas(128, 128), t = K.texOf(c), g = c.getContext('2d'), go = () => { g.globalCompositeOperation = 'source-over'; g.fillStyle = COL[i]; g.fillRect(0, 0, 128, 128); ZZAL.drawHead(g, k, 64, 64, 60); g.globalCompositeOperation = 'color'; g.fillStyle = COL[i]; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'source-over'; t.needsUpdate = true; }; go(); K.redraws.push(go); return new THREE.MeshStandardMaterial({ map: t, emissive: COL[i], emissiveMap: t, emissiveIntensity: 0, color: '#3a3a3a', roughness: 0.3 }); });
    K.anims.push((dt, t) => { const u = t % 14, on = u < 6 ? 0 : u < 12 ? 2 : 1; M.forEach((m, i) => { const a = i === on ? 1 : 0; m.emissiveIntensity += (a * 1.7 - m.emissiveIntensity) * Math.min(1, dt * 12); }); });
    const b = B({ jitter: false }), L = new THREE.CircleGeometry(0.2, 24); let n = 0;
    for (const [dx, dz, ry] of [[-0.75, 26.6, 0], [6.75, -20.6, PI], [26.6, 6.75, PI / 2], [-20.6, -0.75, -PI / 2], [26.6, -20.7, PI / 2], [-20.7, 26.6, 0]]) {
      const x = C.x + dx, z = C.z + dz, y = K.heightAt(x, z); if (y < 0.9 || K.nearRes(x, z, 0.1)) continue; const c = Math.cos(ry), s = Math.sin(ry), sg = dx < 0 ? 1 : dx > 20 ? 0 : -1, ax = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], arm = sg || (dz > 0 ? 1 : -1);
      b.mat('metal').add(G.cyl12, '#5d646b', x, y + 2.7, z, 0, 0, 0, 0.09, 5.4, 0.09).add(G.cyl12, '#4a5057', x, y + 0.2, z, 0, 0, 0, 0.18, 0.4, 0.18); { const [ex, ez] = ax(arm * 2.7, 0); K.beam(b, '#5d646b', x, y + 5.2, z, ex, y + 5.5, ez, 0.09, 0.09); }
      const [hx, hz] = ax(arm * 2.2, 0.02); b.add(G.box, '#23262b', hx, y + 5.35, hz, 0, ry, 0, 1.62, 0.56, 0.24); for (let k = 0; k < 3; k++) { const [px, pz] = ax(arm * 2.2 + (k - 1) * 0.5, 0.15), m = new THREE.Mesh(L, M[k]); m.position.set(px, y + 5.35, pz); m.rotation.y = ry; m.userData.noCol = true; K.scene.add(m); K.cull(m, 130); { const [bx2, bz2] = ax(arm * 2.2 + (k - 1) * 0.5, -0.11), m2 = new THREE.Mesh(L, M[k]); m2.position.set(bx2, y + 5.35, bz2); m2.rotation.y = ry + PI; m2.userData.noCol = true; K.scene.add(m2); K.cull(m2, 130); } const [vx, vz] = ax(arm * 2.2 + (k - 1) * 0.5, 0.24); b.add(G.box, '#1b1d21', vx, y + 5.57, vz, 0, ry, 0, 0.44, 0.03, 0.26); }
      K.circle(x, z, 0.16); K.reserve(x, z, 0.4); n++;
    }
    if (n) { const m = b.mesh(); m.userData.noCol = true; K.scene.add(m); }
  }
  const HANG = [['경축 케인 용호의 권 세계 1위', '(...였던 것 · 현재 순위 세는 중)', '#1f5fa8', '#fff'], ['축 발전  뭉탱이월드 개장', '떨어진 김에 살자 번영회', '#b8323f', '#ffe9a8'], ['엑스트라 판은 없습니다', '은평 오락실 연합회', '#f4efe2', '#1e4d2f'], ['형편없이 졌어요', '은평구 노인전 결과 알림', '#2b2f36', '#ffd43b'],
    ['나는! 나는! 장풍을 했다!', '장풍 도장 신입 관원 모집', '#f2c230', '#2b1d08'], ['홍수 · 누수 · 워터파크 영도 자제', '방음부스 벽이 젖습니다', '#0f7a6c', '#fff'], ['맛있는 겨울배 직거래 장터', '여름배 없음', '#5f8a2f', '#fff'], ['도네는 1,000원부터 안감사까지', '절세 상담은 마을로', '#8f2432', '#fff']];
  function hang(x, z, ry, i0) { // 지정 현수막 게시대
    const g = new THREE.Group(), b = B(), W = 5.6, m = atlas(1024, 640, q => { for (let k = 0; k < 4; k++) { const [t, s, bg, fg] = HANG[(i0 + k) % HANG.length], y = k * 160; q.fillStyle = bg; q.fillRect(0, y, 1024, 152); q.fillStyle = fg; q.textAlign = 'center'; q.textBaseline = 'middle'; fit(q, t, 78, 960); q.fillText(t, 512, y + 62); fit(q, s, 32, 900, 800); q.fillText(s, 512, y + 124); } }, { r: 0.92, dbl: 1 }); m.emissiveIntensity = 0.06;
    for (const e of [-1, 1]) b.mat('metal').add(G.cyl12, '#8f979d', e * (W / 2 + 0.18), 2.4, 0, 0, 0, 0, 0.07, 4.8, 0.07).mat('concrete').add(G.box, '#a9a79f', e * (W / 2 + 0.18), 0.12, 0, 0, 0, 0, 0.5, 0.26, 0.5); b.mat('metal').add(G.box, '#4a6b8a', 0, 4.85, 0, 0, 0, 0, W + 0.9, 0.22, 0.4);
    const P = []; for (let k = 0; k < 4; k++) { const pg = new THREE.PlaneGeometry(W, 0.86, 14, 3), uv = pg.attributes.uv, y = 4.25 - k * 0.98; for (let v = 0; v < uv.count; v++) uv.setY(v, 1 - (k * 160 + 152 - uv.getY(v) * 152) / 640); const e = new THREE.Mesh(pg, m); e.position.set(0, y, 0.05); e.castShadow = true; g.add(e); P.push([e, pg.attributes.position.array.slice()]); for (const s of [-1, 1]) for (const q of [-0.38, 0.38]) K.beam(b, '#e8e4d8', s * W / 2, y + q, 0.05, s * (W / 2 + 0.16), y + q * 1.12, 0, 0.012, 0.012); }
    K.anims.push((dt, t) => { if (!g.visible) return; P.forEach(([e, o], k) => { const p = e.geometry.attributes.position; for (let v = 0; v < p.count; v++) { const u = o[v * 3] / W; p.setZ(v, Math.sin(u * 7 + t * 2.4 + k) * 0.07 * (1 - 4 * u * u)); } p.needsUpdate = true; }); });
    g.add(b.mesh()); K.place(g, x, z, ry); K.obox(x, z, W + 0.8, 0.5, ry); K.reserve(x, z, 2.6); K.cull(g, 150);
  }
  // 옥상에 앉은 거대 뭉탱이 · 벽면 짤 현수막
  function crown() {
    const t = bds.find(d => d.full); if (t) { const y = t.y0 + 1 + t.h, h = Park3D.head('mungtaengi', 26, { big: true }), b = B({ crease: 45 }); h.position.set(t.cx, y + 8.4, t.cz); h.rotation.y = Math.atan2(-t.cx, -t.cz) + 0.25; K.scene.add(h); K.anims.push((dt, tt) => { h.rotation.z = Math.sin(tt * 0.5) * 0.03; }); for (let k = 0; k < 16; k++) { const a = k / 16 * PI2; b.mat('metal').add(G.cyl8, '#c9a23a', t.cx + Math.cos(a) * 3.9, y + 1.0, t.cz + Math.sin(a) * 3.9, 0, 0, 0, 0.14, 2, 0.14); } b.add(G.cyl20, '#b8323f', t.cx, y + 0.5, t.cz, 0, 0, 0, 4.4, 0.9, 4.4).add(G.cyl20, '#c9a23a', t.cx, y + 1.0, t.cz, 0, 0, 0, 4.5, 0.14, 4.5); const m = b.mesh(); m.userData.noCol = true; K.scene.add(m);
      const s = K.textPlane('뭉탱이 타워', 7.4, { fg: '#ffe9a8', stroke: '#5a0f1c', size: 110, glow: 0.8, double: true }), f = Math.abs(C.x - t.cx) > Math.abs(C.z - t.cz) ? [Math.sign(C.x - t.cx), 0] : [0, Math.sign(C.z - t.cz)]; s.position.set(t.cx + f[0] * (t.w / 2 + 0.6), y - 1.4, t.cz + f[1] * (t.dd / 2 + 0.6)); s.rotation.y = Math.atan2(f[0], f[1]); K.scene.add(s); }
    // 짤 현수막: 건물 벽 하나씩
    const KEYS = ['title', 'pool:arcade', 'smile', 'chunjat', 'pool:inn', 'answer', 'yellow', 'hantang']; let n = 0;
    for (const d of bds) { if (d.nf < 3 || n > 7) continue; for (let s = 0; s < 4; s++) { const [nx, nz, rx, rz] = SIDE[s]; if (d.shut === s || nx * (C.x - d.cx) + nz * (C.z - d.cz) > 0) continue; const L = nx ? d.dd : d.w, D = (nx ? d.w : d.dd) / 2 + 0.42, w = Math.min(L - 1.4, 4.4), h = Math.min(d.fh * (d.nf - 1) - 0.3, w * 1.15), m = K.zzalPlane(KEYS[n % KEYS.length], w, h, { glow: 0.12, seed: n }), y = d.y0 + 1 + d.h - 0.5 - h / 2; m.position.set(d.cx + nx * D, y, d.cz + nz * D); m.rotation.y = Math.atan2(nx, nz); m.userData.noCol = true; m.castShadow = true; K.scene.add(m); K.cull(m, 200); n++; void rx; void rz; break; } }
  }
  function street(findSpot) {
    const at = (fn, dx, dz, r, o = {}) => { const p = findSpot(C.x + dx, C.z + dz, r, Object.assign({ region: 'city', road: true, slope: 0.5 }, o)); if (p) fn(p[0], p[1], Math.atan2(C.x - p[0], C.z - p[1])); return p; };
    at(pojang, -13, 11, 2.2); at(pyeong, 14, 13, 1.8); at(mungu, 12, -14, 2.1); at((x, z, r) => hang(x, z, r, 0), -17, -9, 2.8); at((x, z, r) => hang(x, z, r, 4), 5, 21, 2.8);
    const b = B(), R = K.rng(71); let n = 0; for (let k = 0; k < 5; k++) if (at((x, z) => { scooter(b, x, z, R() * PI2, ['#e8622c', '#f1ede4', '#2b5fb8'][k % 3]); n++; }, (R() - 0.5) * 60, (R() - 0.5) * 60, 0.9)) void 0; if (n) K.scene.add(b.mesh());
    for (let k = 0; k < 9; k++) { const a = (k + 0.5) / 9 * PI2, x = C.x + Math.cos(a) * 18.6, z = C.z + Math.sin(a) * 18.6; if (K.nearRes(x, z, 0.9) || K.heightAt(x, z) < 1) continue; K.plant('tree', x, z, a, 0.52, 1); K.reserve(x, z, 1); }
  }
  // ---------- 동인천역 광장: 44번 기다리는 뭉탱이 · 뭉탱 택시 · 화단 ----------
  function station(findSpot) {
    const S = K.BY_ID.station, at = (fn, dx, dz, r, o = {}) => { let p = null; for (let k = 0; k < 24 && !p; k++) { const a = Math.atan2(dx, dz) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.24, d = Math.hypot(dx, dz) + (k % 3) * 1.6, q = findSpot(S.x + Math.sin(a) * d, S.z + Math.cos(a) * d, r, Object.assign({ region: 'station', road: true, slope: 0.6, arena: true }, o)); if (q && Math.hypot(q[0] - S.x, q[1] - S.z) > 10.6 + r * 0.5 && Math.abs(q[0]) > 3.2 + r * 0.6) p = q; } if (p) fn(p[0], p[1], Math.atan2(S.x - p[0], S.z - p[1])); City3D.log.push([dx, dz, p && p.map(v => +v.toFixed(1))]); return p; };
    at((x, z, ry) => { // 줄은 안 섬. 다들 뭉탱이로
      const g = new THREE.Group(), b = B({ crease: 45 }), D = [[0, 0, 'mungtaengi', '#c94552', '#33363d'], [0.62, 0.2, 'smile', '#e8c04a', '#2b4a78'], [-0.6, 0.12, 'mungtaengi', '#4a7a55', '#4a4038'], [0.28, 0.72, 'oldkane', '#e9e2cf', '#5d6b52'], [-0.36, 0.76, 'mungtaengi', '#3b6ea5', '#22252b'], [0.95, 0.78, 'mungtaengi', '#efe9da', '#5a3d24'], [-0.95, 0.72, 'chunjat', '#7a2f8f', '#33363d']];
      D.forEach(([dx, dz, k, c1, c2], i) => { const a = new THREE.Group(); doll(a, k, { top: c1, bot: c2, pose: 'stand', wave: i === 1, s: 0.9 + K.hash(i, 3, 1) * 0.14, lean: 0.03 }); a.position.set(dx, 0, dz); a.rotation.y = (K.hash(i, 1, 2) - 0.5) * 0.9; g.add(a); K.anims.push((dt, t) => { if (g.visible) a.position.y = Math.max(0, Math.sin(t * 2.2 + i * 1.3)) * 0.04; }); });
      b.mat('fabric').add(G.box, '#b8323f', -1.35, 0.3, 0.1, 0, 0.4, 0, 0.42, 0.56, 0.26).add(G.box, '#2b5fb8', 1.4, 0.24, 0.35, 0, -0.3, 0, 0.36, 0.46, 0.24).mat('metal').add(G.cyl8, '#8f979d', 1.7, 1.3, -0.4, 0, 0, 0, 0.045, 2.6, 0.045).add(G.cyl20, '#1f5fa8', 1.7, 2.5, -0.4, PI / 2, 0, 0, 0.4, 0.05, 0.4); g.add(b.mesh());
      const t = K.textPlane('44', 0.56, { fg: '#fff', size: 120, glow: 0.5, double: true }); t.position.set(1.7, 2.5, -0.36); g.add(t); K.place(g, x, z, ry); K.circle(x, z, 1.5); K.reserve(x, z, 2); K.cull(g, 110); talk('c44', '44번 기다리는 뭉탱이', x + Math.sin(ry) * 1.2, z + Math.cos(ry) * 1.2, 0.7, 2.2);
    }, -13, -12, 2.1);
    const b = B(); let n = 0; for (let k = 0; k < 3; k++) at((x, z) => { const y = K.heightAt(x, z), m = K.mat4(x, y, z, 0, 0.25, 0, 1, 1, 1); car(b, m, ['#e8772e', '#e9e5da', '#e8772e'][k]); b.mat('none').addM(G.box, '#fff3cf', m.clone().multiply(K.mat4(0, 1.58, -0.4, 0, 0, 0, 0.62, 0.22, 0.24))); const t = K.textPlane('뭉탱 택시', 0.58, { fg: '#b8323f', size: 60, glow: 0.7 }); t.applyMatrix4(m.clone().multiply(K.mat4(0, 1.58, -0.27, 0, 0, 0, 1, 1, 1))); { const t2 = new THREE.Mesh(t.geometry, t.material); t2.applyMatrix4(m.clone().multiply(K.mat4(0, 1.58, -0.53, 0, PI, 0, 1, 1, 1))); K.scene.add(t2); K.cull(t2, 60); } K.scene.add(t); K.cull(t, 60); K.circle(x + Math.sin(0.25) * 1.2, z + Math.cos(0.25) * 1.2, 1); K.circle(x - Math.sin(0.25) * 1.2, z - Math.cos(0.25) * 1.2, 1); K.reserve(x, z, 1.5); n++; }, 11 + k * 3.2, -11, 2.0); if (n) K.scene.add(b.mesh());
    at((x, z, r) => hang(x, z, r, 2), -16, 2, 2.8);
    for (const q of [-1, 1]) at((x, z) => { // 뭉탱이 화단: 가운데 짤 머리, 둘레는 꽃
      const g = new THREE.Group(), e = B({ crease: 45 }), R = K.rng(q + 9); e.mat('stone'); for (let k = 0; k < 22; k++) { const a = k / 22 * PI2; e.add(K.blob(k % 6, 1, 0.08), k % 2 ? '#a79e8e' : '#8f8676', Math.cos(a) * 1.5, 0.2, Math.sin(a) * 1.5, 0, a, 0, 0.26, 0.24, 0.22); } e.mat('none').add(G.cyl20, '#4a3826', 0, 0.22, 0, 0, 0, 0, 1.45, 0.24, 1.45); for (let k = 0; k < 90; k++) { const a = R() * PI2, r = 0.55 + R() * 0.85, h = 0.42 + R() * 0.18; e.add(G.sph, ['#ff6b81', '#ffd43b', '#f8f9fa', '#e64980'][k % 4], Math.cos(a) * r, h, Math.sin(a) * r, 0, 0, 0, 0.075, 0.06, 0.075).add(K.blob(k % 5, 1, 0.3), '#4f7a34', Math.cos(a) * r, h - 0.12, Math.sin(a) * r, 0, k, 0, 0.12, 0.09, 0.12); }
      g.add(e.mesh()); const h = Park3D.head('mungtaengi', 2.6); h.position.set(0, 1.0, 0); g.add(h); K.place(g, x, z, PI); K.circle(x, z, 1.65); K.reserve(x, z, 2); K.cull(g, 130);
    }, q * 7, -11, 1.8);
  }
  const tag = (n, f) => { const n0 = K.scene.children.length; try { f(); } catch (e) { console.error('city', n, e); } for (let i = n0; i < K.scene.children.length; i++) { const u = K.scene.children[i].userData; if (!u.src) u.src = 'city:' + n; } };
  function build(kit, list) { K = kit; THREE = K.THREE; G = K.G; C = K.BY_ID.city; bds = list; tag('dress', dress); tag('wires', wires); tag('curbs', curbs); }
  function late(kit, findSpot) { K = kit; tag('crown', crown); tag('lights', lights); tag('street', () => street(findSpot)); tag('station', () => station(findSpot)); }
  return { build, late, car, doll, mats: null, log: [], get bds() { return bds; }, get ready() { return !!K; } };
})();

// ===================== 500 Howard St (Foundry Square IV): the office, built in place inside the city =====================
// The interior sits at its real position and height in the same scene as the streets, so the views out of the windows,
// the sun coming in and the street noise are the real ones. Only the elevator ride is a cut.
// Sources for what is shown (see docs/RESEARCH.md): the New Yorker (Feb 2026) on the lobby ("the personality, warmth, and
// candor of a Swiss bank", no exterior signage, guards in black, screens by the elevator banks, badge placard at the exit),
// Anthropic's Project Vend write-ups (the office shop fridge run by Claude, "Claudius"), Foundry Square floor heights.
const HQ = { G: 5.65, FL: 4.27, ROOF: 44.08 };
HQ.floorY = n => n <= 1 ? SWY : HQ.G + (n - 2) * HQ.FL;
HQ.F8 = HQ.floorY(8); HQ.CEIL8 = HQ.F8 + 2.95;
// plan (game metres): lobby in the corner facing 1st & Howard, elevator alcove west of it, core behind
HQ.lobby = { x0: -37.6, x1: -14.2, z0: -40.4, z1: -27.5, ceil: 5.4 };
HQ.alcove = { x0: -46, x1: -37.6, z0: -40.2, z1: -35.6 };
HQ.door = { x0: -22.6, x1: -19.4, z: -27.3 };
HQ.gateX = -36.6;

// ---------- small helpers ----------
// box whose UVs are world metres / tile on every face (no stretched textures on long walls)
function wbox(b, mat, x, y, z, w, h, d, ry = 0, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), px = p.getX(i) + x, py = p.getY(i) + y, pz = p.getZ(i) + z;
    const u = ay > .5 ? px : ax > .5 ? pz : px, v = ay > .5 ? pz : py; uv.setXY(i, u / tile, v / tile);
  }
  b.add(mat, g, mtx(x, y, z, ry));
}
// flat polygon (y up or down) with world-metre UVs
function polyFlat(gb, pts, y, up = true, tile = 1) {
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[1])), []);
  for (const t of tris) { const q = t.map(k => [pts[k][0], y, pts[k][1]]); const uv = t.map(k => [pts[k][0] / tile, pts[k][1] / tile]); triOut(gb, q[0], q[1], q[2], [0, up ? 1 : -1, 0], uv[0], uv[1], uv[2]); }
}
function meshOf(sc, gb, mat, cast = false, recv = true) { if (gb.empty) return null; const m = new THREE.Mesh(gb.geo(), mat); m.castShadow = cast; m.receiveShadow = recv; sc.add(m); return m; }
// canvas texture
// marker on a whiteboard: what the last meeting in each room left behind (fictional working notes)
function whiteboardTex(k) {
  return cTex(1024, 563, (g, w, h) => {
    g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, w, h);
    const R = rng(900 + k); g.globalAlpha = .07; g.strokeStyle = '#335'; g.lineWidth = 9; // ghosts of erased marker
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(R() * w, R() * h); g.bezierCurveTo(R() * w, R() * h, R() * w, R() * h, R() * w, R() * h); g.stroke(); }
    g.globalAlpha = 1; g.lineCap = 'round'; g.lineJoin = 'round';
    const pen = (c, lw = 4) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = lw; };
    const txt = (t, x, y, sz = 30, c = '#1a2c6e') => { pen(c); g.font = `${sz}px "Comic Sans MS", "Segoe Print", cursive, sans-serif`; g.save(); g.translate(x, y); g.rotate((R() - .5) * .03); g.fillText(t, 0, 0); g.restore(); };
    const box = (x, y, bw, bh, c = '#1a2c6e') => { pen(c, 4); g.beginPath(); g.moveTo(x + R() * 3, y); g.lineTo(x + bw, y + R() * 3); g.lineTo(x + bw - R() * 3, y + bh); g.lineTo(x, y + bh - R() * 3); g.closePath(); g.stroke(); };
    const arrow = (x0, y0, x1, y1, c = '#1a1a1a') => { pen(c, 4); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 14, x1, y1); g.stroke(); const a = Math.atan2(y1 - y0, x1 - x0); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - 18 * Math.cos(a - .45), y1 - 18 * Math.sin(a - .45)); g.moveTo(x1, y1); g.lineTo(x1 - 18 * Math.cos(a + .45), y1 - 18 * Math.sin(a + .45)); g.stroke(); };
    const sticky = (x, y, t, c) => { g.fillStyle = c; g.fillRect(x, y, 120, 92); g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x, y + 86, 120, 6); txt(t, x + 10, y + 50, 22, '#222'); };
    if (k === 0) { // onboarding
      txt('Onboarding — week of 2/1', 50, 70, 40); pen('#1a2c6e', 3); g.beginPath(); g.moveTo(50, 84); g.lineTo(520, 86); g.stroke();
      ['Day 1: how we work · values · RSP', 'Day 2: tools · Claude Code · CLAUDE.md', 'buddy ↔ new hire', 'notebook channel → weekly goals'].forEach((t, i) => txt('• ' + t, 60, 150 + i * 62, 30));
      txt('ask early!', 700, 420, 44, '#b3261e'); box(680, 370, 250, 72, '#b3261e');
    } else if (k === 1) { // the team's board
      ['TODO', 'DOING', 'REVIEW', 'DONE'].forEach((t, i) => { txt(t, 40 + i * 245, 60, 32, '#1a1a1a'); if (i) { pen('#1a1a1a', 3); g.beginPath(); g.moveTo(20 + i * 245, 30); g.lineTo(22 + i * 245, h - 30); g.stroke(); } });
      [['EVAL-482', 1, 0], ['seed fix', 2, 0], ['agent eval', 1, 1], ['docs', 0, 0], ['sampler', 3, 0], ['flaky CI', 0, 1], ['harness', 3, 1]].forEach(([t, c, r], i) => sticky(50 + c * 245 + (R() - .5) * 16, 100 + r * 120 + (R() - .5) * 10, t, ['#ffe680', '#ffd1dc', '#c6f1c9', '#bfe3ff'][i % 4]));
      txt('ship: Mon?', 60, 470, 34, '#b3261e');
    } else { // risk evaluation
      txt('agent eval — risky task success', 40, 64, 36); box(40, 110, 230, 80); txt('task suite', 66, 160, 30);
      arrow(280, 150, 400, 150); box(410, 110, 220, 80); txt('agent run', 440, 160, 30); arrow(640, 150, 760, 150); box(770, 110, 200, 80); txt('grader', 810, 160, 30);
      pen('#1a1a1a', 3); g.beginPath(); g.moveTo(80, 480); g.lineTo(80, 260); g.moveTo(80, 480); g.lineTo(560, 480); g.stroke();
      pen('#b3261e', 3); g.setLineDash([12, 10]); g.beginPath(); g.moveTo(80, 330); g.lineTo(560, 330); g.stroke(); g.setLineDash([]); txt('threshold .25', 400, 318, 24, '#b3261e');
      [.21, .19, .27, .22, .26].forEach((v, i) => { const y = 480 - (v - .1) / .2 * 230; pen(v > .25 ? '#b3261e' : '#1a2c6e'); g.beginPath(); g.arc(130 + i * 90, y, 9, 0, 7); g.fill(); });
      txt('n = 5 seeds → 20?', 640, 330, 34); txt('variance ≠ noise', 640, 400, 34, '#b3261e');
    }
  });
}
function cTex(w, h, draw, srgb = true) { const c = canv(w, h), g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ENG.aniso; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const CMAT = new Map();
const cm = (c, r = .5, m = 0) => { const k = c + ':' + r + ':' + m; if (!CMAT.has(k)) CMAT.set(k, std({ color: c, roughness: r, metalness: m, envI: .55 })); return CMAT.get(k); };
const UIF = 'Pretendard, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif';

// honed limestone (warm cream, soft clouding, fossil flecks, faint bedding), 2.4 m per repeat
function limeTex() {
  return cTex(512, 512, (g, w) => {
    g.fillStyle = '#d8ccb6'; g.fillRect(0, 0, w, w); const R = rng(14);
    for (let i = 0; i < 90; i++) { const x = R() * w, y = R() * w, r = 20 + R() * 60, d = R() < .5; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, d ? 'rgba(160,145,120,.045)' : 'rgba(240,232,215,.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(150,135,110,${.04 + R() * .05})`; g.lineWidth = 1 + R() * 2; g.beginPath(); const y = R() * w; g.moveTo(0, y); for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * .02 + i) * 3); g.stroke(); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() < .7 ? '110,98,80' : '235,228,212'},${.15 + R() * .35})`; const s = .6 + R() * 1.8; g.fillRect(R() * w, R() * w, s, s * (.5 + R())); }
  });
}
// ---------- screen contents (generic; no third-party product UI or logos) ----------
function screenTextures() {
  if (HQ.scr) return HQ.scr;
  const R = rng(808), out = [];
  const code = (dark) => cTex(512, 288, (g, w, h) => {
    g.fillStyle = dark ? '#1c1d21' : '#fbfaf7'; g.fillRect(0, 0, w, h);
    g.fillStyle = dark ? '#26272c' : '#efede8'; g.fillRect(0, 0, 88, h); g.fillRect(0, 0, w, 14);
    for (let i = 0; i < 18; i++) { g.fillStyle = dark ? '#3a3c44' : '#d9d6cf'; g.fillRect(8, 22 + i * 14, 50 + R() * 26, 6); }
    let y = 24; const cols = dark ? ['#c6a0f6', '#8bd5ca', '#eed49f', '#a6da95', '#cad3f5', '#f5a97f'] : ['#7c3aed', '#0f766e', '#b45309', '#15803d', '#334155', '#c2410c'];
    while (y < h - 8) { let x = 100 + Math.floor(R() * 4) * 16; const n = 1 + Math.floor(R() * 5); for (let k = 0; k < n && x < w - 20; k++) { const L = 16 + R() * 70; g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(x, y, L, 5); x += L + 8; } y += 12; }
  });
  const term = () => cTex(512, 288, (g, w, h) => {
    g.fillStyle = '#141414'; g.fillRect(0, 0, w, h); g.font = '11px Menlo, monospace';
    const L = ['> claude', '  Reading src/eval/harness.py', '  Running pytest -q ... 48 passed', '> fix flaky test in sampler', '  ● Updated 2 files', '  ⎿ tests/test_sampler.py', '> git diff --stat', '  3 files changed, 41 insertions(+), 12 deletions(-)', '> ', '  Thinking…'];
    L.forEach((t, i) => { g.fillStyle = t.startsWith('>') ? '#e8a87c' : i % 3 ? '#c8c8c8' : '#8fbf8f'; g.fillText(t, 10, 20 + i * 18 + R() * 2); });
  });
  const chat = () => cTex(512, 288, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = '#2d2a33'; g.fillRect(0, 0, 110, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = i === 3 ? '#5b5866' : '#46424f'; g.fillRect(10, 14 + i * 18, 70 + R() * 20, 8); }
    for (let i = 0; i < 8; i++) { const y = 18 + i * 33; g.fillStyle = ['#d97757', '#6a9bd8', '#8bb174', '#c9a24a'][i % 4]; g.fillRect(122, y, 20, 20); g.fillStyle = '#2b2b2b'; g.fillRect(150, y + 2, 60 + R() * 30, 6); g.fillStyle = '#7a7a7a'; for (let k = 0; k < 2; k++) g.fillRect(150, y + 12 + k * 8, 140 + R() * 200, 4); }
  });
  const doc = () => cTex(512, 288, (g, w, h) => {
    g.fillStyle = '#e9e7e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(80, 8, 352, h);
    g.fillStyle = '#222'; g.fillRect(110, 30, 180, 10); for (let i = 0; i < 20; i++) { g.fillStyle = '#9a9a9a'; g.fillRect(110, 54 + i * 11, i % 6 === 5 ? 120 : 280 + R() * 20, 4); }
  });
  for (let i = 0; i < 3; i++) out.push(code(true)); out.push(code(false), term(), term(), chat(), chat(), doc());
  return HQ.scr = out;
}
// a small top-down tile RPG being played by the model, as streamed (generic tiles and sprite; not any existing game's art)
function playsTexture() {
  return cTex(512, 320, (g, w, h) => {
    const R = rng(31), T = 16, cols = 20, rows = 13;
    g.fillStyle = '#0e0f12'; g.fillRect(0, 0, w, h);
    const ox = 16, oy = 20; g.save(); g.translate(ox, oy);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const path = (i === 9 || i === 10) || (j === 7 && i > 3), water = i > 15 && j > 8, tree = !path && !water && (i < 2 || j < 1 || (R() < .12));
      g.fillStyle = water ? '#4f7fb3' : path ? '#cdb58a' : '#7fb069'; g.fillRect(i * T, j * T, T, T);
      if (!path && !water && R() < .3) { g.fillStyle = '#6a9a58'; g.fillRect(i * T + 4, j * T + 6, 3, 3); g.fillRect(i * T + 10, j * T + 10, 2, 2); }
      if (tree) { g.fillStyle = '#2f6b3a'; g.beginPath(); g.arc(i * T + 8, j * T + 7, 7, 0, 7); g.fill(); g.fillStyle = '#5a3d23'; g.fillRect(i * T + 6, j * T + 11, 4, 5); }
    }
    // a small house and a sign
    g.fillStyle = '#b55a46'; g.fillRect(4 * T, 2 * T, 4 * T, 2 * T); g.fillStyle = '#e8e2d0'; g.fillRect(4 * T, 4 * T, 4 * T, 2 * T); g.fillStyle = '#5a3d23'; g.fillRect(5.5 * T, 5 * T, T, T);
    // the player sprite
    g.fillStyle = '#20232a'; g.fillRect(9.5 * T + 3, 8 * T + 1, 10, 6); g.fillStyle = '#f0c8a0'; g.fillRect(9.5 * T + 4, 8 * T + 6, 8, 5); g.fillStyle = '#d97757'; g.fillRect(9.5 * T + 3, 8 * T + 10, 10, 6);
    g.restore();
    // dialogue box
    g.fillStyle = '#f8f8f0'; g.fillRect(16, h - 76, w - 32, 60); g.strokeStyle = '#30343c'; g.lineWidth = 4; g.strokeRect(18, h - 74, w - 36, 56);
    g.fillStyle = '#20232a'; g.font = 'bold 15px monospace'; g.fillText('The door is locked. Maybe the key', 30, h - 50); g.fillText('is in the house to the north...', 30, h - 30);
    // stream overlay
    g.fillStyle = '#d93636'; g.fillRect(w - 86, 4, 64, 14); g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.fillText('● LIVE', w - 80, 15);
    g.fillStyle = '#c8c8c8'; g.font = '11px sans-serif'; g.fillText('Claude plays · step 41,208', 18, 14);
  });
}
function gatorTexture() {
  return cTex(512, 320, (g, w, h) => {
    const R = rng(77); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2b3a33'); gr.addColorStop(1, '#16211c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(150,180,160,${R() * .08})`; g.fillRect(R() * w, R() * h, 20 + R() * 60, 2); }
    g.fillStyle = '#6b6a5c'; g.beginPath(); g.ellipse(170, 250, 170, 50, 0, 0, 7); g.fill(); // rock shelf
    g.fillStyle = '#e9e4d8'; g.beginPath(); g.ellipse(250, 222, 120, 22, -.06, 0, 7); g.fill(); g.beginPath(); g.ellipse(380, 214, 56, 12, -.1, 0, 7); g.fill(); g.beginPath(); g.ellipse(140, 226, 50, 9, .05, 0, 7); g.fill();
    g.fillStyle = '#f3c6c0'; g.beginPath(); g.arc(412, 210, 3, 0, 7); g.fill();
    g.fillStyle = '#d93636'; g.fillRect(14, 12, 64, 16); g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.fillText('● LIVE', 20, 24);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '12px sans-serif'; g.fillText('swamp cam · albino alligator', 14, h - 12);
  });
}

// ---------- the building ----------
function buildHQ(S) {
  const sc = S.scene, b = CITY.B.find(q => q.n === 'Foundry Square IV'); if (!b) return;
  let P = b.pts.slice(); if (polyArea(P) < 0) P.reverse(); HQ.P = P;
  const R = rng(500);
  const B = new Batch(), Bin = new Batch(); // exterior (casts) / interior furniture
  // interior materials: lower environment light than outdoors (rooms are lit mostly by their own fixtures)
  const ph = PHOTO.tex;
  const IM = {
    wall: std({ t: T('plaster'), color: 0xf3f1ec, roughness: .93, ns: .25, envI: .55 }),
    wallWarm: std({ t: T('plaster'), color: 0xe9e3d8, roughness: .93, ns: .25, envI: .55 }),
    lime: std({ map: limeTex(), color: 0xffffff, roughness: .72, envI: .6 }),
    ceil: null, steel: std({ color: 0xb7babd, roughness: .32, metalness: 1, envI: .9 }), dark: std({ color: 0x232527, roughness: .5, metalness: .6, envI: .7 }),
    black: std({ color: 0x141516, roughness: .55, envI: .5 }), white: std({ color: 0xf1f0ec, roughness: .45, envI: .6 }),
    oak: std({ t: T('oak'), color: 0xf4e9d8, roughness: .8, ns: .3, envI: .55 }), walnut: std({ t: T('walnut'), roughness: .8, ns: .5, envI: .55 }),
    fabric: std({ t: T('fabric'), color: 0x3a3d42, roughness: 1, ns: .6, envI: .5 }), fabricL: std({ t: T('fabric'), color: 0xb8b1a5, roughness: 1, ns: .6, envI: .5 }),
    fabricG: std({ t: T('fabric'), color: 0x8f9a86, roughness: 1, ns: .6, envI: .5 }), fabricR: std({ t: T('fabric'), color: 0xc08a6c, roughness: 1, ns: .6, envI: .5 }),
    leather: std({ color: 0x2b2522, roughness: .55, envI: .6 }),
    glassIn: std({ color: 0x8fa9a7, roughness: .03, metalness: .1, transparent: true, opacity: .14, envI: 1.3, side: THREE.DoubleSide }),
    frost: std({ color: 0xf1f3f3, roughness: .6, transparent: true, opacity: .72, envI: .6, side: THREE.DoubleSide }),
    vision: std({ color: 0x6f9a96, roughness: .02, metalness: .15, transparent: true, opacity: .2, envI: 1.7, side: THREE.DoubleSide }),
    spandrel: std({ color: 0x14302f, roughness: .07, metalness: .5, envI: 1.5, side: THREE.DoubleSide }),
    mull: std({ color: 0x2c3133, roughness: .42, metalness: .75, envI: .9 }),
    led: std({ color: 0xffffff, emissive: 0xfff4e6, ei: 2.6 }), ledCool: std({ color: 0xffffff, emissive: 0xf4f7ff, ei: 2.2 }),
    tungsten: std({ color: 0x8b8e92, roughness: .28, metalness: 1, envI: 1 }), plant: std({ color: 0x3f6b3a, roughness: .9, envI: .5 }), plant2: std({ color: 0x55803f, roughness: .9, envI: .5 }),
    pot: std({ color: 0xe7e3dc, roughness: .7, envI: .5 }), quartz: std({ color: 0xf2f0ec, roughness: .25, envI: .7 }),
  };
  // acoustic ceiling: 0.6 m tiles with a fine fissured texture
  IM.ceil = (() => { const t = cTex(256, 256, (g, w) => { g.fillStyle = '#e9e8e4'; g.fillRect(0, 0, w, w); const r = rng(3); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(120,118,112,${.05 + r() * .12})`; g.fillRect(r() * w, r() * w, 1 + r() * 2, 1); } g.fillStyle = '#c9c7c1'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, w); g.fillRect(0, w / 2, w, 2); g.fillRect(w / 2, 0, 2, w); }); return std({ map: t, color: 0xffffff, roughness: .95, envI: .5 }); })();
  HQ.IM = IM;
  const col = S.col, F8 = HQ.F8, L = HQ.lobby, A = HQ.alcove;

  // ======== exterior shell ========
  // floors 2–7 and 9–10: the façade shader; ground floor: lobby glass on the two faces at the corner plaza, shopfront elsewhere
  const fgb = new GeoBuf(), sgb = new GeoBuf();
  const lobbyEdge = i => { const a = P[i], c = P[(i + 1) % P.length]; return (Math.abs(a[1] - -27.3) < .2 && Math.abs(c[1] - -27.3) < .2) || (Math.abs(a[0] - -14) < .2 && Math.abs(c[0] - -14) < .2 && Math.min(a[1], c[1]) < -27); };
  facadeWall(fgb, P, HQ.G, F8, 0, 0); facadeWall(fgb, P, F8 + HQ.FL, HQ.ROOF, 0, 0);
  facadeWall(sgb, P, 0, HQ.G, 0, 0, 4.5, null, 0, 0, i => !lobbyEdge(i));
  meshOf(sc, fgb, facadeMat2('foundry', 0), true); meshOf(sc, sgb, facadeMat2('store', 1), true);
  // curtain wall where we can see through: floor 8 (vision glass to the ceiling line, spandrel above) and the lobby
  const glazing = (edges, y0, yv, y1, bay = 1.52) => {
    const vis = new GeoBuf(), spd = new GeoBuf();
    for (const i of edges) {
      const a = P[i], c = P[(i + 1) % P.length], Ln = Math.hypot(c[0] - a[0], c[1] - a[1]); if (Ln < .3) continue;
      const ex = (c[0] - a[0]) / Ln, ez = (c[1] - a[1]) / Ln; let nx = ez, nz = -ex; if (pip((a[0] + c[0]) / 2 + nx * .05, (a[1] + c[1]) / 2 + nz * .05, P)) { nx = -nx; nz = -nz; }
      quadOut(vis, [a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], yv, c[1]], [a[0], yv, a[1]], [nx, 0, nz], [0, 0], [1, 0], [1, 1], [0, 1]);
      quadOut(spd, [a[0], yv, a[1]], [c[0], yv, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]], [nx, 0, nz], [0, 0], [1, 0], [1, 1], [0, 1]);
      const n = Math.max(1, Math.round(Ln / bay)), ry = -Math.atan2(ez, ex);
      for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t; B.box(IM.mull, x + nx * .03, (y0 + y1) / 2, z + nz * .03, .07, y1 - y0, .16, ry); }
      for (const y of [y0 + .04, yv]) B.box(IM.mull, (a[0] + c[0]) / 2 + nx * .03, y, (a[1] + c[1]) / 2 + nz * .03, Ln, .08, .16, ry);
    }
    meshOf(sc, vis, IM.vision, false, false); meshOf(sc, spd, IM.spandrel, true, true);
  };
  const allEdges = P.map((_, i) => i), lobbyEdges = allEdges.filter(lobbyEdge);
  glazing(allEdges, F8, F8 + 3.0, F8 + HQ.FL);
  glazing(lobbyEdges, SWY, L.ceil + .05, HQ.G, 1.52);
  // roof, parapet, mechanical penthouse over the core, a few packaged units
  { const rg = new GeoBuf(); polyFlat(rg, P, HQ.ROOF, true, 1); meshOf(sc, rg, G('roof'), true, true);
    for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], Ln = Math.hypot(c[0] - a[0], c[1] - a[1]); if (Ln < .3) continue; B.box(M('concrete'), (a[0] + c[0]) / 2, HQ.ROOF + .55, (a[1] + c[1]) / 2, Ln + .25, 1.1, .3, -Math.atan2(c[1] - a[1], c[0] - a[0])); }
    B.box(std({ color: 0x8d9496, roughness: .6, metalness: .4 }), -46, HQ.ROOF + 2.4, -39, 17, 4.8, 18);
    for (const [x, z] of [[-64, -50], [-62, -24], [-30, -52], [-26, -34]]) { B.box(std({ color: 0xc9ccca, roughness: .5, metalness: .3 }), x, HQ.ROOF + .7, z, 3.2, 1.4, 2); }
  }
  // slabs: the underside of each level we see into (blocks the sun from above, so light only comes through the windows)
  { const g1 = new GeoBuf(); polyFlat(g1, P, HQ.CEIL8, false, .6); const m = meshOf(sc, g1, IM.ceil, true, true);
    const g2 = new GeoBuf(); polyFlat(g2, P, F8, true, 1); meshOf(sc, g2, groundMat('carpet', { key: 'hq' }), false, true);
    const g3 = new GeoBuf(); polyFlat(g3, P, F8 - .02, false, 1); meshOf(sc, g3, M('concrete'), true, false);   // floor 8 slab underside (shades floor 7 / lobby)
    const g4 = new GeoBuf(); polyFlat(g4, P, HQ.G - .02, false, 1); meshOf(sc, g4, M('concrete'), true, false);
  }
  // collision: exterior walls at every level, with the lobby entrance left open
  for (let i = 0; i < P.length; i++) {
    const a = P[i], c = P[(i + 1) % P.length];
    if (lobbyEdges.includes(i) && Math.abs(a[1] - HQ.door.z) < .3) {
      const xs = [a[0], c[0]].sort((p, q) => p - q);
      col.seg(xs[0], HQ.door.z, HQ.door.x0, HQ.door.z, -1, 5.6); col.seg(HQ.door.x1, HQ.door.z, xs[1], HQ.door.z, -1, 5.6);
      HQ.doorSeg = col.seg(HQ.door.x0, HQ.door.z, HQ.door.x1, HQ.door.z, -1, 5.6);
      col.seg(a[0], a[1], c[0], c[1], 5.6, HQ.ROOF);
    } else col.seg(a[0], a[1], c[0], c[1], -1, HQ.ROOF);
  }

  buildLobby(S, B, Bin, IM, R);
  buildFloor8(S, B, Bin, IM, R);
  B.build(sc); Bin.build(sc, { cast: true, receive: true });
  hqRuntime(S);
}

// ======== lobby: double height, honed stone, limestone, nothing to look at ========
function buildLobby(S, B, Bin, IM, R) {
  const sc = S.scene, col = S.col, L = HQ.lobby, A = HQ.alcove, y0 = SWY, H = L.ceil;
  const fl = new GeoBuf(); polyFlat(fl, [[L.x0, L.z0], [L.x1, L.z0], [L.x1, L.z1], [L.x0, L.z1]], y0 + .002, true); polyFlat(fl, [[A.x0, A.z0], [A.x1, A.z0], [A.x1, A.z1], [A.x0, A.z1]], y0 + .002, true);
  meshOf(sc, fl, groundMat('stone', { key: 'lobby' }), false, true);
  // ceiling with linear light slots
  const cg = new GeoBuf(); polyFlat(cg, [[L.x0, L.z0], [L.x1, L.z0], [L.x1, L.z1], [L.x0, L.z1]], y0 + H, false, 2); meshOf(sc, cg, IM.wall, true, true);
  for (let z = L.z0 + 1.6; z < L.z1 - .8; z += 2.4) Bin.box(IM.led, (L.x0 + L.x1) / 2 + 1, y0 + H - .01, z, L.x1 - L.x0 - 5, .02, .07);
  const ac = new GeoBuf(); polyFlat(ac, [[A.x0, A.z0], [A.x1, A.z0], [A.x1, A.z1], [A.x0, A.z1]], y0 + 2.9, false, 2); meshOf(sc, ac, IM.wall, true, true);
  for (const x of [-44.7, -42.3, -39.9]) Bin.box(IM.led, x, y0 + 2.89, (A.z0 + A.z1) / 2, .5, .02, .5);
  // limestone walls (panelled: 1.2 m modules with reveals)
  const lw = (x, z, w, d, h = H) => { wbox(B, IM.lime, x, y0 + h / 2, z, w, h, d, 0, 2.4); };
  lw((L.x0 + -28) / 2, L.z1 - .1, -28 - L.x0, .2);                    // south wall west of the glass
  lw((L.x0 + L.x1) / 2, L.z0 - .1, L.x1 - L.x0, .2);                   // north wall
  lw(L.x0 - .1, (L.z1 + A.z1) / 2, .2, L.z1 - A.z1);                   // west wall south of the alcove
  lw(L.x0 - .1, (A.z0 + L.z0) / 2 - .05, .2, A.z0 - L.z0 + .3);
  wbox(B, IM.lime, L.x0 - .1, y0 + (2.9 + H) / 2, (A.z0 + A.z1) / 2, .2, H - 2.9, A.z1 - A.z0, 0, 2.4);   // wall above the alcove opening
  Bin.box(IM.steel, L.x0 + .01, y0 + 2.9, (A.z0 + A.z1) / 2, .04, .06, A.z1 - A.z0);
  for (let x = L.x0 + 1.2; x < -28; x += 1.2) Bin.box(IM.dark, x, y0 + H / 2, L.z1 - .205, .012, H, .01);
  for (let x = L.x0 + 1.2; x < L.x1; x += 1.2) Bin.box(IM.dark, x, y0 + H / 2, L.z0 + .005, .012, H, .01);
  col.seg(L.x0, L.z1, -28, L.z1, -1, 5.6); col.seg(L.x0, L.z0, L.x1, L.z0, -1, 5.6); col.seg(L.x0, A.z1, L.x0, L.z1, -1, 5.6); col.seg(L.x0, L.z0, L.x0, A.z0, -1, 5.6);
  // the alcove: steel elevator doors both sides, walls in limestone above
  for (const [z, s] of [[A.z0, 1], [A.z1, -1]]) {
    lw((A.x0 + A.x1) / 2, z - s * .1, A.x1 - A.x0, .2, 2.9);
    for (const x of [-44.7, -42.3, -39.9]) {
      Bin.box(IM.steel, x, y0 + 1.2, z + s * .02, 1.1, 2.4, .04); Bin.box(IM.dark, x, y0 + 1.2, z + s * .045, .006, 2.4, .01);
      Bin.box(IM.steel, x, y0 + 2.45, z + s * .03, 1.3, .1, .06); Bin.box(IM.black, x, y0 + 2.7, z + s * .02, .3, .12, .02);
      Bin.box(IM.steel, x + 1.2, y0 + 1.15, z + s * .02, .08, .2, .02);
    }
    col.seg(A.x0, z, A.x1, z, -1, 3);
  }
  lw(A.x0 - .1, (A.z0 + A.z1) / 2, .2, A.z1 - A.z0, 2.9); col.seg(A.x0, A.z0, A.x0, A.z1, -1, 3);
  // screens on the alcove's end wall: the alligator cam and the model playing a game
  const scr = (tex, x, z, w, h, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, emissive: 0xffffff, ei: .9, roughness: .3 })); m.material.emissiveMap = tex; m.position.set(x, y0 + 1.75, z); m.rotation.y = ry; sc.add(m); Bin.box(IM.black, x - Math.sin(ry) * .02, y0 + 1.75, z - Math.cos(ry) * .02, w + .04, h + .04, .03, ry); };
  scr(gatorTexture(), A.x0 + .06, -38.95, 1.0, .62, Math.PI / 2); scr(playsTexture(), A.x0 + .06, -36.85, 1.0, .62, Math.PI / 2);
  // speed gates: four stainless cabinets, three lanes, glass flaps
  HQ.gates = [];
  const gz = [-40.05, -38.6, -37.15, -35.75];
  for (const z of gz) { Bin.box(IM.steel, HQ.gateX, y0 + .5, z, 1.5, 1.0, .2, 0); Bin.box(IM.black, HQ.gateX + .55, y0 + 1.005, z, .22, .01, .14); col.box(HQ.gateX, z, 1.5, .22, 0, -1, 2); }
  for (let k = 0; k < 3; k++) {
    const za = gz[k] + .1, zb = gz[k + 1] - .1, zm = (za + zb) / 2, flaps = [];
    for (const [zz, s] of [[za, 1], [zb, -1]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.015, .9, (zb - za) / 2 - .02), IM.glassIn); m.position.set(HQ.gateX, y0 + .75, zz + s * ((zb - za) / 4)); sc.add(m); flaps.push({ m, z: zz, s }); }
    const seg = S.col.seg(HQ.gateX, za, HQ.gateX, zb, -1, 2);
    HQ.gates.push({ z: zm, flaps, seg, open: 0, t: 0 });
  }
  // security desk: one long stone block, two guards in black behind it, a visitor tablet on a post
  wbox(Bin, IM.lime, -31.5, y0 + .55, -33.2, 4.2, 1.1, .9, 0, 2.4); Bin.box(IM.quartz, -31.5, y0 + 1.115, -33.2, 4.3, .03, 1.0);
  Bin.box(IM.black, -32.6, y0 + 1.2, -33.4, .5, .3, .03); Bin.box(IM.black, -30.4, y0 + 1.2, -33.4, .5, .3, .03);
  col.box(-31.5, -33.2, 4.3, 1.0, 0, -1, 2);
  const guardA = personKit(5101, { guard: true }), guardB = personKit(5133, { guard: true });
  addPerson(Bin, -32.4, y0, -34.3, 0, 'stand', guardA); addPerson(Bin, -30.2, y0, -34.2, -.2, 'stand', guardB);
  Bin.box(IM.steel, -27.8, y0 + .55, -31.4, .06, 1.1, .06); Bin.box(IM.steel, -27.8, y0 + .02, -31.4, .4, .03, .4); Bin.box(IM.black, -27.8, y0 + 1.15, -31.42, .26, .19, .02, 0);
  // two benches facing the windows, no art, no logo
  for (const z of [-36.2, -32.6]) { Bin.box(IM.leather, -19.2, y0 + .42, z, 2.2, .14, .7, 0, .03); Bin.box(IM.steel, -20.1, y0 + .18, z, .06, .35, .6); Bin.box(IM.steel, -18.3, y0 + .18, z, .06, .35, .6); col.box(-19.2, z, 2.2, .7, 0, -1, 1); }
  // badge placard by the exit side of the gates
  const plT = textTex([{ t: 'Before you leave the building,', fs: 38, wt: 500 }, { t: 'please remove or conceal your badge.', fs: 38, wt: 500 }, { t: 'Thank you.', fs: 30, wt: 400, c: '#666' }], { w: 1024, h: 300, bg: '#f4f2ee', fg: '#222' });
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(.6, .18), std({ map: plT, roughness: .5 })); m.position.set(-34.9, y0 + 1.3, -34.5); m.rotation.y = 0; sc.add(m); Bin.box(IM.steel, -34.9, y0 + .65, -34.53, .04, 1.3, .04); Bin.box(IM.steel, -34.9, y0 + .01, -34.53, .35, .02, .35); }
  HQ.placard = new V3(-34.9, y0 + 1.3, -34.5);
  // entrance: two sliding glass leaves
  HQ.doorLeaves = [];
  const band = std({ color: 0xe8e8e4, roughness: .7, transparent: true, opacity: .55 }); // frosted safety bands so nobody walks into the glass
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.62, 2.7, .02), IM.glassIn); m.position.set((HQ.door.x0 + HQ.door.x1) / 2 + s * .8, y0 + 1.35, HQ.door.z - .08); sc.add(m);
    const part = (w, h, d, x, y, mat = IM.mull) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); b.position.set(x, y, 0); b.castShadow = true; m.add(b); };
    part(.05, 2.7, .05, -.785, 0); part(.05, 2.7, .05, .785, 0); part(1.62, .07, .05, 0, 1.315); part(1.62, .13, .05, 0, -1.285); // stiles and rails
    part(1.5, .05, .025, 0, .16, band); part(1.5, .05, .025, 0, -.35, band);
    HQ.doorLeaves.push({ m, s, x: m.position.x });
  }
  Bin.box(IM.mull, (HQ.door.x0 + HQ.door.x1) / 2, y0 + .005, HQ.door.z - .08, 3.4, .01, .09); // floor guide
  Bin.box(IM.dark, (HQ.door.x0 + HQ.door.x1) / 2, y0 + 2.67, HQ.door.z + .02, .2, .05, .06); Bin.box(std({ color: 0x220000, emissive: 0xff3020, ei: .8 }), (HQ.door.x0 + HQ.door.x1) / 2 + .06, y0 + 2.65, HQ.door.z + .052, .012, .012, .004); // motion sensor
  Bin.box(IM.dark, (HQ.door.x0 + HQ.door.x1) / 2, y0 + 2.8, HQ.door.z - .1, 3.6, .2, .2);
  // a mat at the door
  Bin.box(cm(0x3b3a37, 1), (HQ.door.x0 + HQ.door.x1) / 2, y0 + .006, HQ.door.z - 1.2, 3.0, .012, 2.0);
}

// ======== 8th floor: open plan around the core ========
function buildFloor8(S, B, Bin, IM, R) {
  const sc = S.scene, col = S.col, F = HQ.F8, CH = 2.95, A = HQ.alcove, P = HQ.P;
  const cy0 = F - .2, cy1 = F + 3;
  const wall = (x0, z0, x1, z1, mat = IM.wall, h = CH, t = .15) => { const w = Math.abs(x1 - x0) || t, d = Math.abs(z1 - z0) || t; wbox(Bin, mat, (x0 + x1) / 2, F + h / 2, (z0 + z1) / 2, w, h, d, 0, 2); col.seg(x0, z0, x1, z1, cy0, cy1); };
  // core: restrooms / shafts / stairs, painted; the elevator alcove opens east into a small lobby with glass doors
  const core = { x0: -54, x1: -37.6, z0: -48, z1: -30 };
  wall(core.x0, core.z0, core.x1, core.z0); wall(core.x0, core.z1, core.x1, core.z1); wall(core.x0, core.z0, core.x0, core.z1);
  wall(core.x1, core.z0, core.x1, A.z0); wall(core.x1, A.z1, core.x1, core.z1);
  wall(A.x0, A.z0, A.x1, A.z0, IM.wallWarm); wall(A.x0, A.z1, A.x1, A.z1, IM.wallWarm); wall(A.x0, A.z0, A.x0, A.z1, IM.wallWarm);
  for (const [z, s] of [[A.z0, 1], [A.z1, -1]]) for (const x of [-44.7, -42.3, -39.9]) { Bin.box(IM.steel, x, F + 1.2, z + s * .095, 1.1, 2.4, .04); Bin.box(IM.dark, x, F + 1.2, z + s * .12, .006, 2.4, .01); Bin.box(IM.steel, x + 1.2, F + 1.15, z + s * .09, .08, .2, .02); }
  { const g = new GeoBuf(); polyFlat(g, [[A.x0, A.z0], [A.x1, A.z0], [A.x1, A.z1], [A.x0, A.z1]], F + .003, true); meshOf(sc, g, groundMat('stone', { key: 'f8' }), false, true); }
  // restroom doors and signs on the core
  const signT = textTex([{ t: 'All-gender restroom', fs: 64, wt: 500 }], { w: 768, h: 160, bg: '#e9e7e2', fg: '#333' });
  for (const x of [-50.5, -47.5]) { Bin.box(IM.oak, x, F + 1.05, core.z1 + .085, .95, 2.1, .03); Bin.box(IM.steel, x + .35, F + 1.0, core.z1 + .11, .03, .2, .03); const m = new THREE.Mesh(new THREE.PlaneGeometry(.32, .07), std({ map: signT, roughness: .5 })); m.position.set(x + .62, F + 1.5, core.z1 + .08); sc.add(m); }
  // elevator lobby glass doors (badge reader beside)
  for (const z of [A.z0 + .2, A.z1 - .2]) Bin.box(IM.mull, A.x1 + 3.2, F + CH / 2, z, .06, CH, .06);
  { const gl = new THREE.Mesh(new THREE.BoxGeometry(.02, CH - .02, A.z1 - A.z0 - .5), IM.glassIn); gl.position.set(A.x1 + 3.2, F + CH / 2, (A.z0 + A.z1) / 2); sc.add(gl); }
  Bin.box(IM.black, A.x1 + 3.1, F + 1.2, A.z1 + .15, .02, .14, .09);
  wall(A.x1, A.z0, A.x1 + 3.2, A.z0, IM.wallWarm); wall(A.x1, A.z1, A.x1 + 3.2, A.z1, IM.wallWarm);
  HQ.e8door = S.col.seg(A.x1 + 3.2, A.z0 + .2, A.x1 + 3.2, A.z1 - .2, cy0, cy1); HQ.e8door.off = true; // stays open in the game for now
  // columns on the 30 ft grid
  const cols = [];
  for (let i = 1; i <= 6; i++) for (let j = 1; j <= 4; j++) { const x = -14 - 9.14 * i, z = -13.8 - 9.14 * j; if (!pip(x, z, P) || !pip(x + 1, z + 1, P) || !pip(x - 1, z - 1, P)) continue; if (x > core.x0 - .5 && x < core.x1 + .5 && z > core.z0 - .5 && z < core.z1 + .5) continue; cols.push([x, z]); wbox(Bin, IM.wall, x, F + CH / 2, z, .6, CH, .6, 0, 2); col.box(x, z, .6, .6, 0, cy0, cy1); }
  // ---- kitchen north-east of the alcove ----
  const K = { x0: -37.6, x1: -27.5, z0: -48, z1: -41.6 };
  { const g = new GeoBuf(); polyFlat(g, [[K.x0, K.z0 - 1], [K.x1, K.z0 - 1], [K.x1, K.z1 + 2.5], [K.x0, K.z1 + 2.5]], F + .004, true); meshOf(sc, g, groundMat('concrete', { tint: [.34, .33, .31], r0: .55, rough: .6, key: 'kit' }), false, true); }
  wall(K.x0, K.z0, K.x1, K.z0, IM.wallWarm);
  wbox(Bin, IM.oak, (K.x0 + K.x1) / 2, F + .45, K.z0 + .35, K.x1 - K.x0, .9, .65, 0, 1.2); Bin.box(IM.quartz, (K.x0 + K.x1) / 2, F + .915, K.z0 + .36, K.x1 - K.x0, .03, .68);
  wbox(Bin, IM.oak, (K.x0 + K.x1) / 2 + 1.5, F + 2.05, K.z0 + .2, K.x1 - K.x0 - 3, .75, .38, 0, 1.2);
  col.box((K.x0 + K.x1) / 2, K.z0 + .35, K.x1 - K.x0, .7, 0, cy0, cy1);
  for (let x = K.x0 + 1.5; x < K.x1 - 3.4; x += 1.1) Bin.box(IM.steel, x, F + .5, K.z0 + .68, .3, .015, .015); // drawer pulls
  // espresso machine, grinder, kettle, sink
  Bin.box(IM.steel, -30.5, F + 1.15, K.z0 + .35, .7, .45, .5); Bin.box(IM.black, -30.5, F + 1.38, K.z0 + .55, .66, .05, .1); Bin.box(IM.black, -29.8, F + 1.15, K.z0 + .35, .22, .45, .25);
  Bin.box(IM.steel, -33.5, F + .925, K.z0 + .4, .6, .02, .45); Bin.add(IM.steel, new THREE.TorusGeometry(.12, .015, 6, 12, Math.PI), mtx(-33.5, F + 1.05, K.z0 + .2, Math.PI / 2));
  // glass-door drinks fridge (free) and the small office shop fridge run by the model ("Claudius"), iPad on top, snacks above
  wbox(Bin, IM.dark, K.x1 - 1.9, F + 1.0, K.z0 + .4, .8, 2.0, .7); Bin.box(IM.glassIn, K.x1 - 1.9, F + 1.0, K.z0 + .76, .72, 1.85, .02);
  { const cans = [0xd94b3b, 0xf2c14e, 0x4d9de0, 0x2a9d5c, 0xffffff, 0xe76f51, 0x7b5ea7]; for (let sh = 0; sh < 5; sh++) for (let k = 0; k < 6; k++) Bin.add(cm(cans[(k + sh * 2) % cans.length], .35, .5), new THREE.CylinderGeometry(.033, .033, .12, 10), mtx(K.x1 - 2.18 + k * .11, F + .28 + sh * .34, K.z0 + .6)); }
  wbox(Bin, IM.white, K.x1 - .7, F + .43, K.z0 + .35, .5, .86, .55); Bin.box(IM.dark, K.x1 - .7, F + .43, K.z0 + .63, .46, .8, .01);
  Bin.box(IM.black, K.x1 - .75, F + .97, K.z0 + .3, .24, .17, .012, .1); Bin.box(std({ color: 0x0d0f12, emissive: 0x6fa7d8, ei: .35 }), K.x1 - .75, F + .97, K.z0 + .307, .21, .145, .001, .1);
  { const box = [0xc9472b, 0x2f5f8a, 0xe3c565, 0x5a3e2b, 0x8a2e4b]; for (let k = 0; k < 5; k++) Bin.box(cm(box[k], .6), K.x1 - .55 + (k % 2) * .12 - .1, F + .9 + .05 + Math.floor(k / 2) * .1, K.z0 + .45, .1, .09, .16); }
  Bin.box(IM.tungsten, K.x1 - .58, F + .875, K.z0 + .2, .0254, .0254, .0254, .3);
  HQ.claudius = new V3(K.x1 - .7, F + 1.0, K.z0 + .55);
  // fruit, cups
  Bin.add(IM.white, new THREE.CylinderGeometry(.16, .1, .08, 16), mtx(-35.5, F + .97, K.z0 + .4)); for (let k = 0; k < 6; k++) Bin.add(cm([0xd9442e, 0xe7b13a, 0x7fae3a][k % 3], .6), new THREE.SphereGeometry(.04, 8, 6), mtx(-35.5 + (R() - .5) * .16, F + 1.03, K.z0 + .4 + (R() - .5) * .12));
  // dining: two long tables with benches and stools
  for (const [x, z] of [[-33.5, -44.2], [-29.8, -44.2]]) { wbox(Bin, IM.oak, x, F + .74, z, 3.0, .04, 1.0, 0, 1.2); for (const s of [-1, 1]) { Bin.box(IM.dark, x + s * 1.3, F + .36, z, .06, .72, .8); Bin.box(IM.oak, x, F + .45, z + s * .78, 2.8, .05, .35); Bin.box(IM.dark, x, F + .22, z + s * .78, .05, .44, .3); } col.box(x, z, 3.0, 2.0, 0, cy0, cy1); }
  // ---- meeting rooms west of the core (glass fronts with a frosted band), phone booths north ----
  const rooms = [];
  for (const [z0, z1] of [[-48, -42], [-42, -36], [-36, -30]]) {
    const x0 = -61.5, x1 = core.x0; rooms.push({ x0, x1, z0, z1 });
    wall(x0, z0, x1, z0, IM.wall, CH, .1);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(.02, CH, z1 - z0), IM.glassIn); gl.position.set(x0, F + CH / 2, (z0 + z1) / 2); sc.add(gl);
    Bin.box(IM.frost, x0 + .012, F + 1.25, (z0 + z1) / 2, .005, .5, z1 - z0 - .1);
    Bin.box(IM.mull, x0, F + CH / 2, z0 + .03, .05, CH, .05); Bin.box(IM.mull, x0, F + 2.1, (z0 + z1) / 2, .05, .04, z1 - z0);
    col.seg(x0, z0, x0, z1 - 1.1, cy0, cy1); // door gap at the south end
    // table, chairs, screen on the core wall
    wbox(Bin, IM.oak, (x0 + x1) / 2, F + .74, (z0 + z1) / 2, 3.6, .04, 1.3, 0, 1.2); Bin.box(IM.dark, (x0 + x1) / 2, F + .37, (z0 + z1) / 2, .5, .72, .5);
    for (let k = 0; k < 3; k++) for (const s of [-1, 1]) chair(Bin, IM, (x0 + x1) / 2 - 1.2 + k * 1.2, F, (z0 + z1) / 2 + s * 1.0, s > 0 ? Math.PI : 0, R);
    Bin.box(IM.black, x1 - .08, F + 1.45, (z0 + z1) / 2, .05, .85, 1.5);
    col.box((x0 + x1) / 2, (z0 + z1) / 2, 3.8, 2.4, 0, cy0, cy1);
    // a whiteboard on the side wall, left over from the last meeting
    const wbx = (x0 + x1) / 2 + .3, wb = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.1), new THREE.MeshStandardMaterial({ map: whiteboardTex(rooms.length - 1), roughness: .32, envMapIntensity: .5 }));
    wb.position.set(wbx, F + 1.5, z1 - .062); wb.rotation.y = Math.PI; sc.add(wb);
    Bin.box(IM.mull, wbx, F + 1.5, z1 - .056, 2.04, 1.14, .01); Bin.box(IM.mull, wbx, F + .93, z1 - .1, 1.7, .025, .08);
    for (const [dx, c] of [[-.5, 0x1d3f8a], [-.42, 0x1a1a1a], [-.34, 0xb3261e]]) Bin.box(cm(c, .5), wbx - dx, F + .955, z1 - .1, .13, .018, .018);
  }
  HQ.rooms = rooms; HQ.core = core;
  wall(-61.5, -30, core.x0, -30, IM.wall, CH, .1);
  for (let k = 0; k < 5; k++) { const x = -53 + k * 1.6, z = -50.2; wbox(Bin, IM.fabricG, x, F + 1.1, z, 1.35, 2.2, 1.3, 0, 1); Bin.box(IM.glassIn, x, F + 1.1, z + .66, 1.1, 2.0, .02); col.box(x, z, 1.4, 1.35, 0, cy0, cy1); }
  // ---- desks: pods of four, everywhere the plan has room ----
  const keep = [[core.x0 - 1, core.z0 - 1, core.x1 + 4.5, core.z1 + 1], [K.x0 - .5, K.z0 - 1, K.x1 + 1.2, K.z1 + 1.8], [-62.5, -49, core.x0, -29], [-54.5, -52, -45, -48], [-74.5, -25.5, -65, -16.5]];
  const free = (x0, z0, x1, z1) => {
    for (const [a, b] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1]]) { if (!pip(a, b, P)) return false; }
    const inset = 1.3; if (![[x0 - inset, z0 - inset], [x1 + inset, z0 - inset], [x1 + inset, z1 + inset], [x0 - inset, z1 + inset]].every(([a, b]) => pip(a, b, P))) return false;
    for (const k of keep) if (x1 > k[0] && x0 < k[2] && z1 > k[1] && z0 < k[3]) return false;
    for (const [cx, cz] of cols) if (cx > x0 - .9 && cx < x1 + .9 && cz > z0 - 1.6 && cz < z1 + 1.6) return false;
    return true;
  };
  const scr = screenTextures(), scrMats = scr.map(t => { const m = std({ map: t, emissive: 0xffffff, ei: .75, roughness: .25, envI: .4 }); m.emissiveMap = t; return m; });
  const kits = Array.from({ length: 16 }, (_, i) => personKit(7000 + i * 53, { indoor: true }));
  const desks = []; let pid = 0;
  for (let z = -57.8; z < -15; z += 3.95) for (let x = -76.5; x < -15; x += 5.05) {
    const x0 = x, x1 = x + 3.2, z0 = z, z1 = z + 1.6; if (!free(x0, z0 - .9, x1, z1 + .9)) continue;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    Bin.box(cm(0x5d6166, 1), cx, F + .95, cz, 3.1, .42, .03); // felt divider
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { desks.push({ x: cx + sx * .8, z: cz + sz * .4, f: sz, id: pid++ }); }
    col.box(cx, cz, 3.3, 1.7, 0, cy0, cy1);
  }
  HQ.desks = desks;
  // the player's desk: the pod nearest the east windows south of the kitchen
  let mine = desks[0]; for (const d of desks) if (Math.hypot(d.x - -19.5, d.z - -36) < Math.hypot(mine.x - -19.5, mine.z - -36)) mine = d; HQ.myDesk = mine;
  for (const d of desks) {
    const { x, z, f } = d, top = F + .735;
    wbox(Bin, IM.oak, x, top, z, 1.56, .03, .78, 0, 1.2);
    for (const s of [-1, 1]) { Bin.box(IM.dark, x + s * .74, F + .36, z, .04, .72, .04); Bin.box(IM.dark, x + s * .74, F + .02, z, .05, .03, .7); }
    if (d === mine) { // empty but for a new laptop, a welcome card and a notebook
      Bin.box(cm(0xbfc2c5, .3, .9), x, top + .025, z + f * .1, .31, .014, .22); Bin.box(IM.white, x + .4, top + .02, z + f * .05, .18, .005, .12, .2);
      Bin.box(cm(0xd97757, .8), x - .42, top + .025, z + f * .1, .15, .02, .21, -.1);
      chair(Bin, IM, x, F, z + f * .75, f > 0 ? Math.PI : 0, R); continue;
    }
    const mz = z - f * .25; // monitor at the back edge, facing the sitter
    Bin.box(IM.black, x, top + .4, mz, .62, .37, .025); Bin.box(IM.dark, x, top + .1, mz - f * .03, .05, .2, .04); Bin.box(IM.dark, x, top + .02, mz - f * .03, .22, .01, .16);
    const sm = scrMats[Math.floor(R() * scrMats.length)]; const pl = new THREE.PlaneGeometry(.59, .34); Bin.add(sm, pl, new THREE.Matrix4().compose(new V3(x, top + .4, mz + f * .014), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f > 0 ? 0 : Math.PI, 0)), new V3(1, 1, 1)));
    Bin.box(IM.black, x, top + .01, z + f * .08, .36, .015, .12); Bin.box(IM.black, x + .3, top + .012, z + f * .1, .06, .02, .1);
    if (R() < .6) Bin.add(cm([0xf2efe8, 0x2b2f36, 0xd97757, 0x8fa3b0][Math.floor(R() * 4)], .5), new THREE.CylinderGeometry(.04, .036, .095, 14), mtx(x - .5, top + .048, z + f * .05 * R()));
    if (R() < .75) Bin.box(IM.tungsten, x + .55, top + .0127, z - f * .2, .0254, .0254, .0254, R() * 3); // the inch-cube on almost every desk
    if (R() < .3) { Bin.add(IM.pot, new THREE.CylinderGeometry(.06, .05, .1, 12), mtx(x - .62, top + .05, z - f * .25)); Bin.add(R() < .5 ? IM.plant : IM.plant2, new THREE.IcosahedronGeometry(.09, 1), mtx(x - .62, top + .16, z - f * .25)); }
    if (R() < .35) Bin.box(cm([0x2c2f36, 0x7a4a3a, 0x3b5b4a][Math.floor(R() * 3)], .8), x + .1, top + .01, z + f * .3, .21, .015, .28, R() - .5);
    if (R() < .3) Bin.box(cm(0xbfc2c5, .3, .9), x - .25, top + .012, z + f * .05, .31, .014, .22, R() * .4 - .2);
    const cz = z + f * .72;
    chair(Bin, IM, x, F, cz, f > 0 ? Math.PI : 0, R);
    if (R() < .42) addPerson(Bin, x, F, cz + f * .02, f > 0 ? Math.PI : 0, 'sit', kits[Math.floor(R() * kits.length)]);
  }
  // a few people standing and talking, two at the coffee machine
  for (const [x, z, ry] of [[-30.4, -46.4, Math.PI], [-31.2, -46.6, 2.6], [-24.2, -50.5, .6], [-23.4, -49.8, -2.4], [-66.5, -27.6, 1.2], [-65.6, -27.2, -1.9]]) addPerson(Bin, x, F, z, ry, 'stand', kits[Math.floor(R() * kits.length)]);
  // lounge by the south-west windows: sofa, low table, armchairs
  wbox(Bin, IM.fabricL, -70, F + .22, -20.2, 2.4, .44, .9, 0, 1); wbox(Bin, IM.fabricL, -70, F + .6, -20.6, 2.4, .4, .2, 0, 1);
  Bin.box(IM.walnut, -70, F + .38, -21.8, 1.2, .04, .6); for (const s of [-1, 1]) { wbox(Bin, IM.fabricR, -70 + s * 1.9, F + .25, -22.6, .8, .5, .8, 0, 1); }
  col.box(-70, -21.4, 4.6, 3.2, 0, cy0, cy1);
  // ceiling: linear LED fixtures in rows, avoiding the core
  for (let z = -58.5; z < -15; z += 2.4) for (let x = -77; x < -15; x += 3.2) { if (!pip(x - .1, z, P) || !pip(x + 2.5, z, P)) continue; if (x + 2.4 > core.x0 - .2 && x < core.x1 + .2 && z > core.z0 - .2 && z < core.z1 + .2) continue; Bin.box(IM.led, x + 1.2, HQ.CEIL8 - .012, z, 2.4, .02, .07); }
  // HVAC slot diffusers
  for (let z = -56; z < -16; z += 7.2) for (let x = -74; x < -16; x += 9) if (pip(x, z, P) && pip(x + 1.5, z, P) && !(x > core.x0 - 2 && x < core.x1 && z > core.z0 && z < core.z1)) Bin.box(IM.dark, x, HQ.CEIL8 - .004, z + 1.2, 1.5, .01, .05);
}
// office task chair: seat, back, gas lift, five-star base
function chair(b, IM, x, y, z, ry, R) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  b.box(IM.fabric, x, y + .47, z, .5, .07, .48, ry, .02);
  const [bx, bz] = at(0, -.26); b.box(IM.fabric, bx, y + .8, bz, .46, .55, .06, ry, .02);
  b.add(IM.dark, new THREE.CylinderGeometry(.025, .025, .36, 8), mtx(x, y + .25, z));
  for (let k = 0; k < 5; k++) { const a = ry + k * 1.2566; b.add(IM.dark, new THREE.BoxGeometry(.04, .03, .32), new THREE.Matrix4().compose(new V3(x + Math.sin(a) * .15, y + .07, z + Math.cos(a) * .15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new V3(1, 1, 1))); }
}

// ======== behaviour: doors, gates, elevators, light level ========
function hqRuntime(S) {
  const P = HQ.P, A = HQ.alcove;
  const inLobby = (x, z) => x > HQ.lobby.x0 - 9 && x < HQ.lobby.x1 + .2 && z > HQ.lobby.z0 - .2 && z < HQ.lobby.z1 + .2 && pip(x, z, P);
  HQ.where = () => { const p = PLAYER.pos; if (!pip(p.x, p.z, P)) return 'out'; return PLAYER.floor > HQ.F8 - 2 ? 'f8' : 'lobby'; };
  HQ.expMul = 1;
  S.upd.push(dt => {
    const p = PLAYER.pos, w = HQ.where();
    // auto doors open for anyone near them (the player or a walker)
    const near = Math.abs(p.z - HQ.door.z) < 3.2 && p.x > HQ.door.x0 - 1.5 && p.x < HQ.door.x1 + 1.5 && PLAYER.floor < 2;
    HQ.doorOpen = clamp((HQ.doorOpen || 0) + (near ? dt : -dt) * 1.6, 0, 1);
    for (const l of HQ.doorLeaves) l.m.position.x = l.x + l.s * smooth(HQ.doorOpen) * 1.55;
    HQ.doorSeg.off = HQ.doorOpen > .7;
    for (const g of HQ.gates) {
      if (g.t > 0) g.t -= dt; const tgt = g.t > 0 ? 1 : 0; g.open = clamp(g.open + (tgt ? dt : -dt) * 3, 0, 1); g.seg.off = g.open > .6;
      for (const f of g.flaps) { f.m.position.z = f.z + f.s * (1 - g.open) * (Math.abs(g.flaps[1].z - g.flaps[0].z) / 4); f.m.scale.z = Math.max(.02, 1 - g.open); }
    }
    // the eye adapts: rooms are far dimmer than the street, so exposure rises indoors (windows then read bright, as in a photo)
    const tgt = w === 'f8' ? 1.75 : w === 'lobby' ? 1.55 : 1;
    HQ.expMul = lerp(HQ.expMul, tgt, 1 - Math.exp(-dt * 1.5));
    if (ENG.active === S) ENG.renderer.toneMappingExposure = S.exposure * ENG.exK * HQ.expMul;
    const loc = w === 'f8' ? '500 Howard · 8층' : w === 'lobby' ? '500 Howard · 로비' : 'SoMa · 1st & Howard';
    if (HQ.loc !== loc) { HQ.loc = loc; const e = $('#hud-loc'); if (e) e.textContent = loc; AUDIO.setBed(w === 'out' ? 'city' : 'office'); }
  });
  const y0 = SWY;
  // badge readers on the gates
  HQ.gates.forEach((g, k) => S.items.push({ pos: new V3(HQ.gateX + .55, y0 + 1.05, g.z - .66), r: 2.0, label: '사원증 찍기', cond: () => PLAYER.floor < 2 && (!HQ.needBadge || HQ.needBadge()), use: () => { g.t = 3.2; AUDIO.ping(); } }));
  // elevators
  const ride = (to) => fadeTo(() => {
    if (to === 8) { PLAYER.pos.set(-38.6, 0, (A.z0 + A.z1) / 2); PLAYER.floor = HQ.F8; PLAYER.yaw = -Math.PI / 2; }
    else { PLAYER.pos.set(-38.6, 0, (A.z0 + A.z1) / 2); PLAYER.floor = SWY; PLAYER.yaw = -Math.PI / 2; }
    PLAYER.pitch = 0; AUDIO.ding(); if (HQ.onFloor) HQ.onFloor(to);
  });
  for (const z of [A.z0 + .25, A.z1 - .25]) {
    S.items.push({ pos: new V3(-41.1, y0 + 1.2, z), r: 2.2, label: '엘리베이터 · 8층', cond: () => PLAYER.floor < 2 && PLAYER.pos.x < HQ.gateX - .3, use: () => ride(8) });
    S.items.push({ pos: new V3(-41.1, HQ.F8 + 1.2, z), r: 2.2, label: '엘리베이터 · 로비', cond: () => PLAYER.floor > HQ.F8 - 2, use: () => ride(1) });
  }
  S.items.push({ pos: HQ.placard.clone(), r: 2.2, label: '안내문 읽기', cond: () => PLAYER.floor < 2, use: () => toast('출구 안내문', '“건물을 나가기 전에 사원증을 빼거나 가려 주세요.” 밖에서는 회사 사원증을 드러내지 않는 것이 이 회사의 규칙이다.', 'i') });
  S.items.push({ pos: HQ.claudius.clone(), r: 2.0, label: '사무실 매점 냉장고 (Claudius)', cond: () => PLAYER.floor > HQ.F8 - 2, use: () => HQ.onClaudius ? HQ.onClaudius() : toast('Claudius', '냉장고 위 아이패드: “안녕하세요! Slack으로 주문하시면 다음 입고 때 채워 둘게요. 오늘의 인기 품목: 텅스텐 큐브.” Anthropic의 실험 Project Vend에서 Claude가 운영한 사무실 매점이다.', 'C') });
  const d = HQ.myDesk;
  S.items.push({ pos: new V3(d.x, HQ.F8 + .8, d.z), r: 2.0, label: '내 자리', cond: () => PLAYER.floor > HQ.F8 - 2, use: () => { if (HQ.onDesk) HQ.onDesk(); else toast('내 자리', '새 노트북과 환영 카드가 놓여 있다. 카드: “Welcome! 첫 주 일정은 Slack #new-hires 채널을 보세요.”', '✓'); } });
}

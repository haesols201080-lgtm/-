// ===================== Act 1 stage: a one-room studio in Seoul, a rainy November night =====================
// Small separate scene with its own materials (the city's materials carry the cascaded-shadow shader patch).
function seoulNightTex() {
  return cTex(2048, 1024, (g, w, h) => {
    const R = rng(1129);
    const sky = g.createLinearGradient(0, 0, 0, h * .7); sky.addColorStop(0, '#0b1020'); sky.addColorStop(.7, '#1d2032'); sky.addColorStop(1, '#3a2c2e'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // a ridge with a lit tower on it, far away in the haze
    g.fillStyle = '#141826'; g.beginPath(); g.moveTo(0, h * .52); for (let x = 0; x <= w; x += 16) g.lineTo(x, h * .5 - Math.sin(x * .002) * 40 - Math.sin(x * .007 + 1) * 14 - (x > w * .55 && x < w * .8 ? Math.sin((x - w * .55) / (w * .25) * Math.PI) * 70 : 0)); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    const tx = w * .675, ty = h * .5 - 140; g.fillStyle = '#20263a'; g.fillRect(tx - 4, ty, 8, 70); g.fillStyle = '#ffd9a0'; g.fillRect(tx - 10, ty - 6, 20, 10); g.fillStyle = 'rgba(255,200,150,.25)'; g.beginPath(); g.arc(tx, ty, 26, 0, 7); g.fill(); g.fillStyle = '#ff4a4a'; g.fillRect(tx - 1, ty - 40, 3, 34);
    // apartment blocks: rows of tall slabs with lit windows (warm and cool), numbers painted on the side
    for (let layer = 0; layer < 3; layer++) {
      const base = h * (.62 + layer * .16), sc = 1 + layer * .9;
      for (let x = -40; x < w; x += (90 + R() * 90) * sc) {
        const bw = (70 + R() * 60) * sc, bh = (160 + R() * 220) * sc, top = base - bh;
        g.fillStyle = layer === 2 ? '#0d0f16' : layer === 1 ? '#121520' : '#171a26'; g.fillRect(x, top, bw, bh + h);
        const fl = 9 * sc, cols = Math.floor(bw / (10 * sc));
        for (let y = top + 8 * sc; y < h; y += fl) for (let c = 0; c < cols; c++) {
          if (R() < .42) { const warm = R() < .75; g.fillStyle = warm ? `rgba(255,${190 + R() * 40},${120 + R() * 50},${.55 + R() * .4})` : `rgba(${170 + R() * 40},${200 + R() * 30},255,${.4 + R() * .4})`; g.fillRect(x + 4 * sc + c * 10 * sc, y, 6 * sc, 4.5 * sc); }
        }
        if (layer === 1 && R() < .5) { g.fillStyle = 'rgba(200,210,230,.25)'; g.font = `bold ${30 * sc}px sans-serif`; g.fillText(String(100 + Math.floor(R() * 20)), x + bw * .2, top + 50 * sc); }
        if (R() < .35) { g.fillStyle = '#ff3b3b'; g.fillRect(x + bw / 2 - 2, top - 3, 4, 4); }
      }
    }
    // a lit church cross and a convenience-store glow down at street level, rain haze
    g.fillStyle = '#ff2d3a'; g.fillRect(w * .3, h * .55, 4, 26); g.fillRect(w * .3 - 9, h * .55 + 6, 22, 4);
    g.fillStyle = 'rgba(120,140,170,.12)'; g.fillRect(0, 0, w, h);
  });
}
function rainTex() {
  return cTex(512, 512, (g, w) => {
    g.clearRect(0, 0, w, w); const R = rng(4);
    for (let i = 0; i < 700; i++) { const x = R() * w, y = R() * w, r = .6 + R() * 2.2; g.fillStyle = `rgba(210,225,240,${.18 + R() * .25})`; g.beginPath(); g.ellipse(x, y, r, r * 1.25, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { const x = R() * w, y = R() * w, L = 20 + R() * 90; g.strokeStyle = `rgba(210,225,240,${.15 + R() * .2})`; g.lineWidth = 1 + R() * 1.5; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < L; k += 6) g.lineTo(x + Math.sin(k * .2 + i) * 1.5, y + k); g.stroke(); }
  });
}
function wallpaperTex() {
  return cTex(512, 512, (g, w, h) => {
    const R = rng(31); g.fillStyle = '#efeae1'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const x = R() * w, y = R() * h; g.fillStyle = R() < .5 ? 'rgba(255,255,255,.18)' : 'rgba(120,110,95,.07)'; g.fillRect(x, y, 1 + R() * 3, 1); } // linen weave
    for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(110,100,90,${.015 + R() * .02})`; g.fillRect(0, y, w, 1); }
    g.fillStyle = 'rgba(90,80,70,.10)'; g.fillRect(0, 0, 2, h); // the seam between paper widths
  });
}
function buildSeoul() {
  const S = { name: 'seoul', scene: new THREE.Scene(), col: new Collider(), items: [], upd: [], exposure: 1.15 };
  const sc = S.scene, B = new Batch(), W = 3.4, D = 4.6, H = 2.35;
  sc.background = new THREE.Color(0x05070c);
  const mat = {
    floor: std({ t: T('oak'), color: 0xc9a982, roughness: .55, ns: .4 }), wall: std({ map: wallpaperTex(), roughness: .92 }), ceil: std({ color: 0xf3f1ec, roughness: .95 }),
    white: std({ color: 0xf0eee9, roughness: .5 }), wood: std({ t: T('oak'), color: 0xe9dcc6, roughness: .7, ns: .3 }), dark: std({ color: 0x2a2b2e, roughness: .5, metalness: .3 }),
    duvet: std({ t: T('fabric'), color: 0xe9e6df, roughness: 1, ns: .8 }), grey: std({ t: T('fabric'), color: 0x6f747b, roughness: 1, ns: .7 }), steel: std({ color: 0xbcc0c4, roughness: .35, metalness: .9 }),
    tile: std({ color: 0x8d8a84, roughness: .6 }), black: std({ color: 0x151618, roughness: .5 }), cup: std({ color: 0xc8352c, roughness: .6 }), alu: std({ color: 0xc9ccd0, roughness: .3, metalness: .9 }),
    screen: std({ color: 0x111111, emissive: 0xdfe8ff, ei: .9, roughness: .3 }), lamp: std({ color: 0xffffff, emissive: 0xffd9a0, ei: 4 }),
  };
  // shell: floor, walls, ceiling; the window takes most of the north wall
  wbox(B, mat.floor, W / 2, -.01, D / 2, W, .02, D, 0, 1.2); wbox(B, mat.ceil, W / 2, H + .01, D / 2, W, .02, D, 0, 2);
  const wl = (x, z, w, d, y0 = 0, y1 = H) => wbox(B, mat.wall, x, (y0 + y1) / 2, z, w, y1 - y0, d, 0, 1.5);
  wl(-.05, D / 2, .1, D); wl(W + .05, D / 2, .1, D); wl(W / 2, D + .05, W, .1);
  const wx0 = .5, wx1 = 2.9, wy0 = .85, wy1 = 2.2;
  wl(wx0 / 2, -.05, wx0, .1); wl((W + wx1) / 2, -.05, W - wx1, .1); wl((wx0 + wx1) / 2, -.05, wx1 - wx0, .1, 0, wy0); wl((wx0 + wx1) / 2, -.05, wx1 - wx0, .1, wy1, H);
  S.col.poly([[0, 0], [W, 0], [W, D], [0, D]], -1, 3);
  // window: frame, sliding sashes, rain on the glass, the city beyond
  const rt = rainTex(); rt.repeat.set(1.4, 1);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), new THREE.MeshStandardMaterial({ map: rt, transparent: true, opacity: .9, roughness: .1, color: 0xffffff, depthWrite: false }));
  glass.position.set((wx0 + wx1) / 2, (wy0 + wy1) / 2, -.045); sc.add(glass);
  S.upd.push(dt => { rt.offset.y -= dt * .012; });
  const fly = new THREE.Mesh(new THREE.PlaneGeometry((wx1 - wx0) / 2, wy1 - wy0), new THREE.MeshStandardMaterial({ color: 0x1a1c1f, transparent: true, opacity: .38, roughness: .9, depthWrite: false }));
  fly.position.set((wx0 + wx1) * .5 + (wx1 - wx0) / 4, (wy0 + wy1) / 2, -.088); sc.add(fly); // 방충망: the insect screen on the outer track
  const view = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshBasicMaterial({ map: seoulNightTex(), fog: false })); view.position.set(W / 2, 1.2, -9); sc.add(view);
  // blackout curtain pushed to one side
  B.box(mat.grey, wx1 + .18, 1.35, .08, .32, 2.3, .08); B.box(mat.steel, W / 2, 2.27, .1, W - .2, .02, .02);
  // bed (east wall), duvet, pillow; wall AC unit above
  wbox(B, mat.wood, W - .5, .2, 3.3, .98, .4, 2.0, 0, 1); wbox(B, mat.duvet, W - .5, .47, 3.4, .96, .16, 1.85, 0, 1); B.box(mat.white, W - .5, .58, 2.48, .6, .12, .35, 0, .05);
  S.col.box(W - .5, 3.3, 1.0, 2.0, 0, -1, 3);
  B.box(mat.white, W - .12, 2.0, 3.4, .22, .28, .85, 0, .03); B.box(mat.dark, W - .23, 1.9, 3.4, .01, .03, .7);
  // desk under the window with the laptop, a lamp, a ramen cup, a phone, a notebook
  wbox(B, mat.wood, 1.25, .73, .4, 1.2, .03, .6, 0, 1); for (const sx of [-1, 1]) B.box(mat.dark, 1.25 + sx * .57, .36, .4, .03, .72, .55);
  S.col.box(1.25, .4, 1.2, .6, 0, -1, 3);
  B.box(mat.alu, 1.2, .755, .42, .32, .015, .22); // laptop base
  const lid = new THREE.Group(); lid.position.set(1.2, .76, .31); lid.rotation.x = -.28; sc.add(lid);
  const lb = new THREE.Mesh(new THREE.BoxGeometry(.32, .21, .008), mat.alu); lb.position.y = .105; lid.add(lb);
  const ls = new THREE.Mesh(new THREE.PlaneGeometry(.29, .18), mat.screen); ls.position.set(0, .107, .0045); lid.add(ls);
  S.screenMat = mat.screen;
  B.add(mat.dark, new THREE.CylinderGeometry(.06, .07, .02, 16), mtx(.75, .755, .3)); B.add(mat.dark, new THREE.CylinderGeometry(.008, .008, .42, 8), mtx(.75, .96, .3));
  B.add(mat.lamp, new THREE.CylinderGeometry(.05, .08, .1, 16, 1, true), mtx(.8, 1.15, .35)); B.add(mat.dark, new THREE.CylinderGeometry(.051, .081, .1, 16, 1, true), mtx(.8, 1.151, .35));
  B.add(mat.cup, new THREE.CylinderGeometry(.055, .045, .1, 16), mtx(1.68, .795, .55)); B.add(mat.white, new THREE.CylinderGeometry(.056, .056, .004, 16), mtx(1.68, .848, .55));
  B.box(mat.black, 1.6, .752, .32, .075, .008, .155, .3); B.box(std({ color: 0x334a6b, roughness: .8 }), .92, .752, .55, .15, .012, .21, -.2);
  // chair
  B.box(mat.grey, 1.25, .46, .95, .46, .07, .44, 0, .02); B.box(mat.grey, 1.25, .78, 1.16, .44, .5, .05, 0, .02); B.add(mat.dark, new THREE.CylinderGeometry(.025, .025, .36, 8), mtx(1.25, .24, .95));
  // wardrobe (west wall), kitchenette and fridge by the door (south), entrance tiles, drying rack with shirts
  wbox(B, mat.white, .32, 1.05, 2.2, .6, 2.1, 1.2, 0, 1); B.box(mat.dark, .63, 1.05, 2.2, .01, 2.05, .01);
  wbox(B, mat.white, .35, .45, 3.9, .6, .9, 1.1, 0, 1); B.box(mat.steel, .35, .91, 3.9, .62, .02, 1.12); B.box(mat.black, .35, .95, 3.75, .45, .02, .5);
  wbox(B, mat.white, .32, 1.27, 3.9, .5, .3, .45, 0, 1); B.box(mat.black, .58, 1.27, 3.9, .01, .2, .3);
  S.col.box(.32, 3.2, .65, 2.9, 0, -1, 3);
  B.box(mat.tile, 2.0, .005, 4.35, 1.4, .01, .5);
  // front door: a steel fire door with a wood-grain film inside, white casing, lever handle, a digital door lock, closer, peephole, stopper
  { const dx = 2.0, dz = D, leaf = std({ color: 0x9c8f80, roughness: .42 }), cas = std({ color: 0xece9e3, roughness: .5 }), groove = std({ color: 0x5a5148, roughness: .7 });
    const silver = std({ color: 0xc5c7c9, roughness: .25, metalness: 1 }), lockB = std({ color: 0x2c2e31, roughness: .35, metalness: .4 });
    B.box(cas, dx - .5, 1.05, dz - .03, .08, 2.1, .06); B.box(cas, dx + .5, 1.05, dz - .03, .08, 2.1, .06); B.box(cas, dx, 2.12, dz - .03, 1.08, .08, .06); // casing
    B.box(leaf, dx, 1.02, dz - .035, .9, 2.04, .04);
    for (const y of [.62, 1.42]) B.box(groove, dx, y, dz - .056, .78, .006, .003);
    B.box(groove, dx - .39, 1.02, dz - .056, .006, 1.9, .003); B.box(groove, dx + .39, 1.02, dz - .056, .006, 1.9, .003);
    const hx = dx - .34; // hinge on the right as you face the door from inside
    B.add(silver, new THREE.CylinderGeometry(.03, .03, .012, 20), mtx(hx, .98, dz - .06, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    B.box(silver, hx + .06, .98, dz - .085, .13, .022, .022); B.box(silver, hx, .98, dz - .07, .02, .02, .03);
    B.box(lockB, hx, 1.32, dz - .075, .08, .3, .045); B.box(std({ color: 0x0b0c0e, emissive: 0x3d7bd9, ei: .9 }), hx, 1.38, dz - .098, .045, .07, .002); B.box(silver, hx, 1.23, dz - .098, .05, .02, .004); // door lock, inside unit
    B.box(lockB, dx + .22, 2.0, dz - .07, .3, .06, .06); B.box(silver, dx + .05, 2.02, dz - .12, .3, .015, .02); // closer and its arm
    B.add(silver, new THREE.CylinderGeometry(.008, .008, .02, 10), mtx(dx, 1.55, dz - .06).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
    B.add(silver, new THREE.CylinderGeometry(.02, .02, .05, 12), mtx(dx + .35, .025, dz - .32)); }
  for (const x of [1.4, 2.4]) B.box(mat.steel, x, .7, 3.0, .02, 1.4, .02); B.box(mat.steel, 1.9, 1.38, 3.0, 1.0, .02, .02);
  for (const [x, c] of [[1.6, 0x2f4a6b], [1.85, 0xe8e4dc], [2.1, 0x5a5d62]]) B.box(std({ t: T('fabric'), color: c, roughness: 1 }), x, 1.12, 3.0, .2, .5, .03);
  // baseboards (걸레받이), a light switch by the door, outlets with a power strip and chargers, a slim double-glazed PVC frame
  const base = std({ color: 0x8d7a66, roughness: .6 });
  B.box(base, .012, .04, D / 2, .025, .08, D); B.box(base, W - .012, .04, D / 2, .025, .08, D); B.box(base, wx0 / 2, .04, .012, wx0, .08, .025); B.box(base, (W + wx1) / 2, .04, .012, W - wx1, .08, .025); B.box(base, (wx0 + wx1) / 2, .04, .012, wx1 - wx0, .08, .025);
  B.box(base, .8, .04, D - .012, 1.0, .08, .025); B.box(base, 3.0, .04, D - .012, .8, .08, .025);
  B.box(mat.white, 2.62, 1.2, D - .008, .08, .12, .012); B.box(std({ color: 0xdedbd4, roughness: .5 }), 2.62, 1.2, D - .016, .03, .05, .01);
  for (const [x, z, rot] of [[.006, .9, 1], [W - .006, 4.2, 1], [1.9, .006, 0]]) B.box(mat.white, x, .3, z, rot ? .012 : .08, .12, rot ? .08 : .012);
  B.box(mat.white, 1.55, .02, .12, .3, .035, .06, .2); B.box(mat.black, 1.42, .03, .25, .012, .012, .3, .6); B.box(mat.black, 1.3, .38, .52, .01, .008, .7, 1.2);
  const pvc = std({ color: 0xe9e8e4, roughness: .45 });
  // the PVC frame sits inside the opening (so none of its faces lie on the wall's), sashes on two tracks, a stone sill board inside
  const fw = .06, fy = (wy0 + wy1) / 2, fh = wy1 - wy0;
  B.box(pvc, (wx0 + wx1) / 2, wy0 + fw / 2, -.05, wx1 - wx0, fw, .1); B.box(pvc, (wx0 + wx1) / 2, wy1 - fw / 2, -.05, wx1 - wx0, fw, .1);
  B.box(pvc, wx0 + fw / 2, fy, -.05, fw, fh - 2 * fw, .1); B.box(pvc, wx1 - fw / 2, fy, -.05, fw, fh - 2 * fw, .1);
  const sw = (wx1 - wx0 - 2 * fw) / 2 + .04, sh = fh - 2 * fw, sb = .055; // two sashes overlapping at the middle
  for (const [cx, z] of [[wx0 + fw + sw / 2 - .02, -.03], [wx1 - fw - sw / 2 + .02, -.065]]) {
    B.box(pvc, cx - sw / 2 + sb / 2, fy, z, sb, sh, .035); B.box(pvc, cx + sw / 2 - sb / 2, fy, z, sb, sh, .035);
    B.box(pvc, cx, wy0 + fw + sb / 2, z, sw - 2 * sb, sb, .035); B.box(pvc, cx, wy1 - fw - sb / 2, z, sw - 2 * sb, sb, .035);
  }
  B.box(std({ color: 0xcfcac2, roughness: .3 }), (wx0 + wx1) / 2, wy0 - .015, .05, wx1 - wx0 + .1, .03, .12); // 창대: marble-look sill board
  B.box(mat.steel, (wx0 + wx1) / 2 + .015, 1.45, -.008, .02, .12, .02); // crescent latch where the sashes meet
  B.build(sc, { cast: true, receive: true });
  // light: the desk lamp (warm, shadows), the laptop glow, cold city light through the window, a little skylight bounce
  // the shade sends most of the lamp's light down onto the desk; a little leaks out of the top and bounces off the ceiling
  const lamp = new THREE.SpotLight(0xffcf96, 7, 6, 1.05, .75, 1.7); lamp.position.set(.8, 1.12, .36); lamp.target.position.set(1.0, .7, .5); sc.add(lamp.target);
  lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0015; lamp.shadow.radius = 4; sc.add(lamp);
  const glow = new THREE.PointLight(0xffd2a0, .55, 6, 1.4); glow.position.set(.8, 1.3, .4); sc.add(glow);
  B.add(mat.white, new THREE.CylinderGeometry(.16, .16, .015, 24), mtx(W / 2, H - .008, D / 2)); // ceiling light, switched off
  const scr = new THREE.PointLight(0xcfdcff, .35, 2.2, 2); scr.position.set(1.2, .9, .55); sc.add(scr);
  const win = new THREE.RectAreaLight(0x7f97c4, 1.4, wx1 - wx0, wy1 - wy0); win.position.set((wx0 + wx1) / 2, (wy0 + wy1) / 2, .02); win.lookAt((wx0 + wx1) / 2, (wy0 + wy1) / 2, 2); sc.add(win);
  sc.add(new THREE.HemisphereLight(0x3a4560, 0x1c1814, .35));
  S.lamp = lamp;
  S.items.push({ pos: new V3(1.2, .9, .42), r: 1.6, label: '노트북 열기', use: () => { if (S.onLaptop) S.onLaptop(); else openLaptop(); } });
  S.items.push({ pos: new V3(1.7, 1.5, .02), r: 2.0, label: '창밖 보기', use: () => toast('11월, 서울', '비가 그치지 않는다. 건너편 아파트에도 아직 불이 켜진 창이 많다.', '☂', '#4c6d9a') });
  S.surface = () => 'wood';
  S.groundY = () => 0;
  S.update = dt => { for (const f of S.upd) f(dt); };
  S.onEnter = () => { AUDIO.setBed('night'); const e = $('#hud-loc'); if (e) e.textContent = '서울 · 원룸'; if (typeof HQ !== 'undefined') HQ.loc = null; };
  return S;
}

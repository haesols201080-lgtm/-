// temporary test main
(async function () {
  initRenderer(); buildComposer(); initInput();
  const prog = v => { $('#loading .bar u').style.width = (v * 100) + '%'; };
  await loadPhotos(v => prog(v * .5));
  const S = buildSF(v => prog(.5 + v * .5)); ENG.scenes.sf = S; setActiveScene('sf');
  const q = new URLSearchParams(location.search);
  const hm = (q.get('t') || '16,42').split(',').map(Number);
  const t = Date.UTC(2027, 1, 1, hm[0], hm[1]); S.setTime(t);
  const v = (q.get('v') || '-20,-8,1.64,-30,0').split(',').map(Number);
  PLAYER.pos.set(v[0], 0, v[1]); PLAYER.floor = S.groundY ? S.groundY(v[0], v[1]) + v[2] - 1.64 : v[2] - 1.64; PLAYER.yaw = v[3] * Math.PI / 180; PLAYER.pitch = v[4] * Math.PI / 180;
  let top = null;
  if (q.get('top')) { // orthographic top-down for satellite comparison: cx,cz,size
    const [cx, cz, sz] = q.get('top').split(',').map(Number);
    top = new THREE.OrthographicCamera(-sz / 2, sz / 2, sz / 2, -sz / 2, 1, 2000);
    top.position.set(cx, 900, cz); top.up.set(0, 0, -1); top.lookAt(cx, 0, cz);
    PLAYER.pos.set(cx, 0, cz);
    const sh = S.sun.shadow; sh.mapSize.set(8192, 8192); sh.map?.dispose(); sh.map = null;
    Object.assign(sh.camera, { left: -sz * .75, right: sz * .75, top: sz * .75, bottom: -sz * .75, far: 2400 }); sh.camera.updateProjectionMatrix();
    S.followSun = () => { const d = S.sunDir; S.sun.position.set(cx + d.x * 900, d.y * 900, cz + d.z * 900); S.sun.target.position.set(cx, 0, cz); S.sun.target.updateMatrixWorld(); };
    ENG.scenes.sf.scene.fog = null; ENG.renderPass.camera = top;
    for (const p of ENG.composer.passes) if (p.camera) p.camera = top;
  }
  window.__dbg = { THREE, ENG, CITY, SF, S }; ENG.playing = true; $('#loading').classList.add('hidden');
  let last = performance.now();
  function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; ENG.t += dt; if (!top) updatePlayer(dt); S.update(dt); ENG.composer.render(); window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
})().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:0;left:0;color:red;z-index:999;background:#000">' + e.stack + '</pre>'); });

// temporary test main
(async function () {
  initRenderer(); buildComposer(); initInput();
  const prog = v => { $('#loading .bar u').style.width = (v * 100) + '%'; };
  await loadPhotos(v => prog(v * .5));
  CITY.noCSM = ['top', 'nocsm'].some(k => new URLSearchParams(location.search).has(k)); // top-down comparison uses one big orthographic shadow
  const S = buildSF(v => prog(.5 + v * .5)); ENG.scenes.sf = S; setActiveScene('sf');
  const q = new URLSearchParams(location.search);
  const hm = (q.get('t') || '16,42').split(',').map(Number);
  const dd = (q.get('d') || '2027,2,1').split(',').map(Number); const t = Date.UTC(dd[0], dd[1] - 1, dd[2], hm[0], hm[1]); S.setTime(t);
  const v = (q.get('v') || '-20,-8,1.64,-30,0').split(',').map(Number);
  PLAYER.pos.set(v[0], 0, v[1]); PLAYER.floor = S.groundY ? S.groundY(v[0], v[1]) + v[2] - 1.64 : v[2] - 1.64; PLAYER.yaw = v[3] * Math.PI / 180; PLAYER.pitch = v[4] * Math.PI / 180;
  if (q.get('tm') === 'agx') ENG.renderer.toneMapping = THREE.AgXToneMapping;
  if (q.get('tm') === 'neutral') ENG.renderer.toneMapping = THREE.NeutralToneMapping;
  if (q.get('ex')) S.exposure = ENG.renderer.toneMappingExposure = +q.get('ex');
  let top = null;
  if (q.get('top')) { // orthographic top-down for satellite comparison: cx,cz,size
    const [cx, cz, sz] = q.get('top').split(',').map(Number);
    top = new THREE.OrthographicCamera(-sz / 2, sz / 2, sz / 2, -sz / 2, 1, 2000);
    top.position.set(cx, 900, cz); top.up.set(0, 0, -1); top.lookAt(cx, 0, cz);
    PLAYER.pos.set(cx, 0, cz);
    const sh = S.sun.shadow; sh.mapSize.set(4096, 4096); sh.map?.dispose(); sh.map = null;
    Object.assign(sh.camera, { left: -sz * .75, right: sz * .75, top: sz * .75, bottom: -sz * .75, far: 2400 }); sh.camera.updateProjectionMatrix();
    S.followSun = () => { const d = S.sunDir; S.sun.position.set(cx + d.x * 900, d.y * 900, cz + d.z * 900); S.sun.target.position.set(cx, 0, cz); S.sun.target.updateMatrixWorld(); };
    if (ENG.grade) { ENG.grade.uniforms.uVig.value = 0; ENG.grade.uniforms.uGrain.value = 0; }
    ENG.scenes.sf.scene.fog = null; ENG.renderPass.camera = top;
    for (const p of ENG.composer.passes) if (p.camera) p.camera = top;
  }
  window.__dbg = { THREE, ENG, CITY, SF, S, onRoad, HQ: typeof HQ !== 'undefined' ? HQ : null, PLAYER }; ENG.playing = true; $('#loading').classList.add('hidden'); if (!top) $('#hud').classList.remove('hidden');
  let last = performance.now();
  function frame(now) { if (window.__stop) return; const dt = Math.min(.05, (now - last) / 1000); last = now; ENG.t += dt; if (ENG.grade) ENG.grade.uniforms.uTime.value = ENG.t; if (!top) { updatePlayer(dt); updateInteract(); updateWaypoint(); } S.update(dt); ENG.composer.render(); window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
})().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:0;left:0;color:red;z-index:999;background:#000">' + e.stack + '</pre>'); });

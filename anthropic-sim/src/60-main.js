// ===================== main: load, title screen, menus, the frame loop =====================
// Test params (kept): ?v=x,z,eye,yaw,pitch  ?t=h,m (UTC)  ?d=y,m,d  ?top=cx,cz,size  ?q=low|mid|high  ?stage=a1-apply…a2-day5
const SOURCES_HTML = `<h2>출처와 면책</h2>
<p><b>비공식 팬 게임입니다.</b> Anthropic과 관계가 없고, Anthropic이 만들거나 승인하지 않았습니다. 회사 로고는 쓰지 않았습니다.
다리오 아모데이의 대사는 모두 공개된 인터뷰·글·발언의 원문 인용(번역 병기)이며, 대사마다 출처를 달았습니다. 리크루터, 면접관, 동료는 모두 가상의 인물입니다.
사무실 층의 배치는 공개 자료로 확인할 수 없어 상상해서 만들었습니다(로비와 건물 외형은 공개 사진·자료 기준).</p>
<h3>회사·문화</h3><ul>
<li>anthropic.com/careers, 채용 공고(연봉 범위, 하이브리드 25%, 비자 후원), 지원자 AI 사용 가이드(2025-07)</li>
<li>Dwarkesh Patel 인터뷰(2026-02-13): DVQ, 문서, Slack 채널에 대한 다리오의 설명</li>
<li>OfficeChai(2026-10): “DVQ의 두 가지 규칙”</li>
<li>JPMorgan 대담(2026-11-13), Lex Fridman Podcast(2024): 채용과 인재 밀도</li>
<li>Machines of Loving Grace(2024), The Urgency of Interpretability(2025), The Adolescence of Technology(2026)</li>
<li>The New Yorker(2026-02): 500 Howard 로비, 사원증 규칙, 텅스텐 큐브, Claudius</li>
<li>Anthropic, Project Vend; “How AI is transforming work at Anthropic”(2025-12); S-1(2026)</li>
<li>Glassdoor·Blind·Interviewing.io의 공개 면접 후기(CodeSignal 4단계, 컬처 인터뷰 질문)</li>
</ul>
<h3>지도·데이터</h3><ul>
<li>건물 윤곽, 도로: © OpenStreetMap contributors, ODbL</li>
<li>건물 높이, 가로수, 횡단보도: DataSF (PDDL)</li>
<li>항공 사진: USDA NAIP (퍼블릭 도메인), NOAA NGS 2025 (CC0)</li>
<li>재질 사진: Poly Haven (CC0) · three.js (MIT)</li>
</ul>
<p>자세한 근거는 저장소의 docs/RESEARCH.md에 있습니다.</p>
<p><button class="pb" id="pclose">닫기</button></p>`;
function showPanel(html, after) {
  const P = $('#panel'), box = P.querySelector('.box'); box.innerHTML = html; P.classList.remove('hidden'); ENG.block++; releasePointer();
  const close = () => { P.classList.add('hidden'); ENG.block = Math.max(0, ENG.block - 1); if (after) after(); };
  box.querySelectorAll('[data-close],#pclose').forEach(b => b.onclick = close); P.onclick = e => { if (e.target === P) close(); };
  return { box, close };
}
function settingsHTML() {
  const q = new URLSearchParams(location.search).get('q') || 'auto';
  return `<h2>설정</h2><div class="row"><label>그래픽 품질</label>${['auto', 'low', 'mid', 'high'].map(k => `<button class="pb${q === k ? ' on' : ''}" data-q="${k}">${{ auto: '자동', low: '낮음', mid: '보통', high: '높음' }[k]}</button>`).join('')}</div>
  <div class="row"><label>마우스 감도</label>${[.0014, .0022, .0032].map((v, i) => `<button class="pb${Math.abs(LOOK.sens - v) < 1e-5 ? ' on' : ''}" data-s="${v}">${['낮게', '보통', '높게'][i]}</button>`).join('')}</div>
  <p style="opacity:.7">품질을 바꾸면 페이지를 다시 불러옵니다. 진행 상황은 장(章)마다 저장됩니다.</p><p><button class="pb" id="pclose">닫기</button></p>`;
}
function openSettings(after) {
  const { box } = showPanel(settingsHTML(), after);
  box.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const u = new URL(location.href); u.searchParams.set('q', b.dataset.q); location.href = u.toString(); });
  box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { LOOK.sens = +b.dataset.s; try { localStorage.setItem('antsim.sens', b.dataset.s); } catch (e) { } box.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); });
}
function openMenu() {
  if (GAME.stage === 'title' || !$('#panel').classList.contains('hidden')) return;
  const { box, close } = showPanel(`<h2>메뉴</h2><p><button class="pb" data-close>계속하기</button><button class="pb" id="msrc">출처와 면책</button><button class="pb" id="mset">설정</button><button class="pb" id="mtitle">타이틀로</button></p>
  <p style="opacity:.7">진행: ${esc(STAGE_NAMES[GAME.stage] || GAME.stage)} · 장이 시작될 때 자동 저장됩니다.</p>`);
  box.querySelector('#msrc').onclick = () => { close(); showPanel(SOURCES_HTML); };
  box.querySelector('#mset').onclick = () => { close(); openSettings(); };
  box.querySelector('#mtitle').onclick = () => { const u = new URL(location.href); u.searchParams.delete('stage'); location.href = u.toString(); };
}
const STAGE_NAMES = { 'a1-apply': '1막 · 지원', 'a1-mail': '1막 · 메일', 'a1-recruiter': '1막 · 리크루터 통화', 'a1-code': '1막 · 코딩 평가', 'a1-hm': '1막 · 하이어링 매니저', 'a1-onsite': '1막 · 온사이트', 'a1-offer': '1막 · 오퍼', 'a2-day1': '2막 · 첫날', 'a2-day2': '2막 · 화요일', 'a2-day3': '2막 · DVQ', 'a2-day4': '2막 · 출시 리뷰', 'a2-day5': '2막 · 금요일', end: '첫 주 끝' };
function showTitle(S) {
  GAME.stage = 'title'; $('#hud').classList.add('hidden');
  // the camera drifts slowly along Howard St toward 500 Howard at golden hour
  S.setTime(Date.UTC(2027, 1, 2, 0, 55)); PLAYER.floor = SWY; PLAYER.pos.set(-1, 0, -9); PLAYER.yaw = 64 * Math.PI / 180; PLAYER.pitch = .07;
  const save = loadGame(), T = $('#title');
  T.innerHTML = `<div class="k">UNOFFICIAL · 비공식 팬 게임</div><h1>Member of<br>Technical Staff</h1>
  <div class="sub">서울의 원룸에서 지원서를 쓰고, 면접을 보고, 2027년 2월 1일 샌프란시스코 500 Howard로 첫 출근한다. 입사부터 첫 주까지, 공개된 자료로 다시 만든 Anthropic.</div>
  <div class="btns"><button class="tbtn main" id="tnew">새로 시작</button>${save && save.stage && save.stage !== 'title' ? `<button class="tbtn" id="tcont">이어하기 · ${esc(STAGE_NAMES[save.stage] || save.stage)}</button>` : ''}<button class="tbtn" id="tsrc">출처와 면책</button><button class="tbtn" id="tset">설정</button></div>
  <div class="disc">Anthropic과 무관한 비공식 팬 게임입니다. 다리오 아모데이의 대사는 출처가 있는 공개 발언 원문만 썼고, 그 밖의 인물은 가상입니다. 지도 © OpenStreetMap contributors · DataSF · USDA NAIP · Poly Haven</div>`;
  T.classList.remove('hidden'); ENG.block++;
  const start = (stage, saved) => {
    T.classList.add('hidden'); ENG.block = Math.max(0, ENG.block - 1); AUDIO.init();
    if (saved) Object.assign(GAME, { flags: saved.flags || {}, score: saved.score || GAME.score, role: saved.role, notes: saved.notes || [], name: saved.name, me: saved.me });
    else { try { localStorage.removeItem('antsim.save'); } catch (e) { } }
    $('#hud').classList.remove('hidden'); runFrom(stage);
  };
  T.querySelector('#tnew').onclick = () => start('a1-apply');
  const c = T.querySelector('#tcont'); if (c) c.onclick = () => start(save.stage === 'end' ? 'a2-day5' : save.stage, save);
  T.querySelector('#tsrc').onclick = () => showPanel(SOURCES_HTML);
  T.querySelector('#tset').onclick = () => openSettings();
}
(async function () {
  initRenderer(); buildComposer(); initInput();
  try { const s = +localStorage.getItem('antsim.sens'); if (s) LOOK.sens = s; } catch (e) { }
  const q = new URLSearchParams(location.search);
  const prog = v => { $('#loading .bar u').style.width = (v * 100) + '%'; };
  await loadPhotos(v => prog(v * .5));
  CITY.noCSM = ['top', 'nocsm'].some(k => q.has(k)); // top-down comparison uses one big orthographic shadow
  const S = buildSF(v => prog(.5 + v * .45)); ENG.scenes.sf = S;
  ENG.scenes.seoul = buildSeoul(); prog(1);
  storyHooks(); setActiveScene('sf');
  const hm = (q.get('t') || '16,42').split(',').map(Number);
  const dd = (q.get('d') || '2027,2,1').split(',').map(Number); S.setTime(Date.UTC(dd[0], dd[1] - 1, dd[2], hm[0], hm[1]));
  const free = q.has('v') || q.has('top'); // free camera for screenshots and checks: no title, no story
  const v = (q.get('v') || '-20,-8,1.64,-30,0').split(',').map(Number);
  PLAYER.pos.set(v[0], 0, v[1]); PLAYER.floor = S.groundY ? S.groundY(v[0], v[1]) + v[2] - 1.64 : v[2] - 1.64; PLAYER.yaw = v[3] * Math.PI / 180; PLAYER.pitch = v[4] * Math.PI / 180;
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
    S.scene.fog = null; ENG.renderPass.camera = top;
    for (const p of ENG.composer.passes) if (p.camera) p.camera = top;
  }
  window.__dbg = { THREE, ENG, CITY, SF, S, onRoad, HQ: typeof HQ !== 'undefined' ? HQ : null, PLAYER, GAME, LAP, runFrom, DLG, OFFICE, WP, api: { openLaptop, closeLaptop, browse, lapGo, fire, mail, toSF, sitAtDesk, setActiveScene, onboardingSession, standup, launchReview, oneOnOne, lunch, timesDigest, initChat } };
  ENG.playing = true; $('#loading').classList.add('hidden');
  ENG.onKey = e => { if (e.code === 'Escape' && !e.lapEsc && !LAP.open && !DLG.open && !free) openMenu(); };
  if (q.get('stage')) { GAME.name = GAME.me = q.get('name') || '김지원'; GAME.role = q.get('role') || 'cc'; $('#hud').classList.remove('hidden'); runFrom(q.get('stage')); }
  else if (!free) showTitle(S);
  else if (!top) $('#hud').classList.remove('hidden');
  let last = performance.now();
  function frame(now) {
    if (window.__stop) return; const dt = Math.min(.05, (now - last) / 1000); last = now; ENG.t += dt; if (ENG.grade) ENG.grade.uniforms.uTime.value = ENG.t;
    if (GAME.stage === 'title' && !free) { PLAYER.pos.x -= dt * .35; PLAYER.pos.z -= dt * .12; PLAYER.yaw += dt * .004; ENG.camera.position.set(PLAYER.pos.x, PLAYER.floor + 1.64, PLAYER.pos.z); ENG.camera.rotation.set(PLAYER.pitch, PLAYER.yaw, 0); }
    else if (!top) { updatePlayer(dt); updateInteract(); updateWaypoint(); }
    if (GAME.stage !== 'title' && !free) GAME.clock += dt * 1000 * 6; // story time runs six times faster than real time
    ENG.active.update(dt);
    // the laptop covers most of the screen: redraw the 3D scene behind it only now and then
    ENG.fno = (ENG.fno || 0) + 1; if (!LAP.open || ENG.fno % 8 === 0) ENG.composer.render();
    window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})().catch(e => {
  console.error(e);
  if (/WebGL/i.test(String(e && e.message))) { // no 3D in this browser: say so plainly instead of a stack trace
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;z-index:999;display:grid;place-items:center;background:#0d0d0d;color:#eee;font:16px/1.7 Pretendard,system-ui,sans-serif;padding:24px;text-align:center"><div style="max-width:520px"><h2 style="font-size:24px;margin:0 0 12px">이 브라우저에서는 3D를 켤 수 없어요</h2><p style="margin:0;opacity:.75">이 게임은 WebGL로 그립니다. 브라우저 설정에서 하드웨어 가속을 켜거나, 최신 Chrome · Edge · Safari · Firefox로 열어 주세요.</p></div></div>');
    return;
  }
  document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:0;left:0;color:red;z-index:999;background:#000">' + String(e && e.stack || e).replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;') + '</pre>');
});

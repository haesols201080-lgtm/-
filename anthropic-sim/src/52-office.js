// ===================== the company, day to day: meetings, coworkers on their rounds, people to talk to, overheard talk, #anthropic-times =====================
// Everyone here is fictional. What they say about the company comes from public sources (docs/RESEARCH.md) and is cited in the dialogue.
Object.assign(SRC, {
  work: 'Anthropic, “How AI is transforming work at Anthropic”, 2025-12',
  s1: 'Anthropic S-1, 2026',
  rsp: 'Anthropic Responsible Scaling Policy (v3, 2026)',
  vend2: 'Project Vend 2단계(“Vendings and Stuff”), Anthropic',
  talent: 'SignalFire State of Talent, 2025',
  press: '공개 보도 종합(docs/RESEARCH.md)',
  jobs: 'Anthropic 채용 공고, 2026',
});
PPL.ops = { name: 'Sam Ortiz', role: 'People Ops · 온보딩', c: '#5b6abf' };
const KIT = { hm: 190807, jun: 209776, pm: 173312, red: 247714, buddy: 164178, ops: 393387 }; // seeds chosen so each look fits the character (gender, skin, hair)

// ---- meetings: walk to the room's door, sit down at the table with the others, talk, get up ----
function roomSeats(k) {
  const r = HQ.rooms[k], cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, seats = [];
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) seats.push({ x: cx - 1.2 + i * 1.2, z: cz + s * 1.0, ry: s > 0 ? Math.PI : 0 });
  return { r, cx, cz, seats };
}
// cast: [{ kit, seat }] or [{ kit, stand: true }] (the presenter, at the screen end); o: { seat, screen (texture), clock, look: [x, z] }
async function meeting(k, title, cast, flow, o = {}) {
  const { r, cx, cz, seats } = roomSeats(k), F = HQ.F8, door = [r.x0 - .8, r.z1 - .55];
  setObj(`${title} — 회의실 ${'ABC'[k]}`); setWaypoint(new V3(door[0] + .6, F + 1.3, door[1]), title);
  await new Promise(res => trigger(near(door[0], door[1], 2.6, F), res));
  setWaypoint(null); setObj(title);
  const mine = seats[o.seat ?? 0], grp = new THREE.Group(); ENG.scenes.sf.scene.add(grp);
  await fadeTo(() => {
    for (const p of cast) {
      const g = p.stand ? npcAt(p.kit, r.x1 - .7, F, cz + (o.screen ? 1.2 : 0), -Math.PI / 2 - (o.screen ? .3 : 0), 'stand') : npcAt(p.kit, seats[p.seat].x, F, seats[p.seat].z + (seats[p.seat].ry ? .02 : -.02), seats[p.seat].ry, 'sit');
      grp.attach(g);
    }
    for (const st of [...cast.filter(p => !p.stand).map(p => seats[p.seat]), mine]) grp.add(meetDesk(st, F, cast.length + st.x, !o.noLaptops));
    if (o.screen) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.42, .8), new THREE.MeshBasicMaterial({ map: o.screen, color: 0xb0b0b0 })); m.position.set(r.x1 - .11, F + 1.45, cz); m.rotation.y = -Math.PI / 2; grp.add(m); }
    const look = o.look || [r.x1, cz];
    PLAYER.pos.set(mine.x, 0, mine.z); PLAYER.floor = F; PLAYER.yaw = lookAtYaw(mine.x, mine.z, look[0], look[1]); PLAYER.pitch = -.06;
    PLAYER.seated = { eye: new V3(mine.x, F + 1.2, mine.z) }; PLAYER.lookLimit = { yaw: PLAYER.yaw, range: 1.7, pmin: -.6, pmax: .5 };
    if (o.clock) GAME.clock = o.clock;
  }, .3);
  await flow();
  await fadeTo(() => { grp.parent.remove(grp); standUp(); PLAYER.pos.set(door[0] - .4, 0, door[1]); PLAYER.yaw = Math.PI / 2; PLAYER.pitch = 0; }, .2);
}
// what sits on the table in front of someone in a meeting: an open laptop, sometimes a mug or a notebook
let LAP_SCREEN = null;
function meetDesk(st, F, seed, laptop = true) {
  const R = rng(Math.floor(seed * 97) + 3), g = new THREE.Group(); g.position.set(st.x, F + .76, st.z); g.rotation.y = st.ry;
  LAP_SCREEN = LAP_SCREEN || cTex(256, 160, (c, w, h) => { c.fillStyle = '#1f2125'; c.fillRect(0, 0, w, h); c.fillStyle = '#2b2e33'; c.fillRect(0, 0, w * .22, h);
    for (let i = 0; i < 13; i++) { c.fillStyle = ['#8ab4f8', '#c3c7cf', '#e6a26b', '#9ccc65'][i % 4]; c.globalAlpha = .75; c.fillRect(w * .26 + (i % 3) * 8, 10 + i * 11, 30 + ((i * 53) % 120), 4); } });
  const alu = cm(0xa9acb1, .35, .7), lap = new THREE.Group(); lap.position.set((R() - .5) * .12, 0, .56); lap.rotation.y = (R() - .5) * .25; if (laptop) g.add(lap);
  const base = new THREE.Mesh(new THREE.BoxGeometry(.31, .012, .215), alu); base.position.y = .006; lap.add(base);
  const hinge = new THREE.Group(); hinge.position.set(0, .012, .105); hinge.rotation.x = .3; lap.add(hinge);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.31, .21, .006), alu); lid.position.y = .105; hinge.add(lid);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.285, .18), new THREE.MeshBasicMaterial({ map: LAP_SCREEN, color: 0x9a9a9a })); scr.position.set(0, .107, -.0035); scr.rotation.y = Math.PI; hinge.add(scr);
  if (R() < .6) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.042, .038, .095, 18), cm([0xf2efe8, 0xd97757, 0x2f3b4a, 0x9bb5a0][Math.floor(R() * 4)], .45)); m.position.set(.27 + R() * .06, .048, .45 + R() * .1); g.add(m); }
  if (R() < .4) { const n = new THREE.Mesh(new THREE.BoxGeometry(.15, .012, .21), cm([0x2b2b2b, 0xc9b28a][Math.floor(R() * 2)], .7)); n.position.set(-.28, .006, .5); n.rotation.y = (R() - .5) * .4; g.add(n); }
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
// the eval results on the room screen during the launch readiness review
function evalTex() {
  return cTex(1280, 720, (g, w, h) => {
    g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, w, h); g.fillStyle = '#191919'; g.font = `600 ${h * .058}px sans-serif`; g.fillText('Agent update — launch readiness', w * .06, h * .13);
    g.font = `${h * .032}px sans-serif`; g.fillStyle = '#6b6760'; g.fillText('autonomy-risk suite · risky-task success rate by seed · n = 5', w * .06, h * .2);
    const x0 = w * .1, y0 = h * .86, H = h * .52, top = .32, vals = [.21, .27, .19, .26, .22], bw = w * .09;
    g.strokeStyle = '#bbb'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0 - H); g.lineTo(x0, y0); g.lineTo(x0 + w * .62, y0); g.stroke();
    g.font = `${h * .028}px sans-serif`; g.fillStyle = '#888'; for (const t of [0, .1, .2, .3]) g.fillText(t.toFixed(1), x0 - w * .04, y0 - t / top * H + 8);
    vals.forEach((v, i) => { const x = x0 + w * .04 + i * w * .115; g.fillStyle = v > .25 ? '#c0392b' : '#5b6b86'; g.fillRect(x, y0 - v / top * H, bw, v / top * H);
      g.fillStyle = '#333'; g.fillText(v.toFixed(2), x + bw * .2, y0 - v / top * H - 10); g.fillStyle = '#888'; g.fillText('seed ' + (i + 1), x + bw * .1, y0 + 34); });
    const ty = y0 - .25 / top * H; g.strokeStyle = '#c0392b'; g.setLineDash([14, 10]); g.beginPath(); g.moveTo(x0, ty); g.lineTo(x0 + w * .62, ty); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#c0392b'; g.fillText('threshold 0.25 (set before the eval)', x0 + w * .63 - w * .25, ty - 12);
    g.fillStyle = '#191919'; g.font = `600 ${h * .04}px sans-serif`; g.fillText('mean 0.23', w * .76, h * .42); g.fillStyle = '#c0392b'; g.fillText('2 / 5 seeds over', w * .76, h * .5);
    g.fillStyle = '#6b6760'; g.font = `${h * .03}px sans-serif`; g.fillText('raw data + repro steps attached', w * .76, h * .58);
  });
}
function valuesTex() {
  return cTex(1280, 720, (g, w, h) => {
    g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#d97757'; g.fillRect(0, 0, w * .012, h);
    g.fillStyle = '#191919'; g.font = `600 ${h * .07}px sans-serif`; g.fillText('How we work', w * .07, h * .16);
    g.font = `${h * .034}px sans-serif`; g.fillStyle = '#6b6760'; g.fillText('Onboarding · Day 1', w * .07, h * .22);
    ['Act for the global good', 'Hold light and shade', 'Be good to our users', 'Ignite a race to the top on safety', 'Do the simple thing that works', 'Be helpful, honest, and harmless', 'Put the mission first']
      .forEach((t, i) => { g.fillStyle = '#d97757'; g.fillRect(w * .07, h * (.31 + i * .085) - h * .025, h * .022, h * .022); g.fillStyle = '#262522'; g.font = `${h * .045}px sans-serif`; g.fillText(t, w * .07 + h * .05, h * (.31 + i * .085)); });
  });
}

// Monday 09:30 — the onboarding session
async function onboardingSession() {
  const P = PPL.ops, sy = (t, x = {}) => say(P.name, t, { role: P.role, ...x });
  await meeting(0, '온보딩 세션 (9:30)', [{ kit: KIT.ops, stand: true }, { kit: 6001, seat: 1 }, { kit: 6002, seat: 2 }, { kit: 6003, seat: 3 }, { kit: 6004, seat: 5 }], async () => {
    await sy(`좋은 아침이에요! 이번 주 입사자 다섯 분, 환영합니다. 저는 People Ops의 Sam이에요. 여기선 직원을 “Ants”라고 불러요.`, { src: SRC.press });
    await sy('새 입사자는 매주 들어오고, 온보딩은 2주마다 이틀씩 해요. 오늘은 우리가 어떻게 일하는지, 내일은 도구 얘기예요. 각자 버디가 한 명씩 있어요.', { src: SRC.press });
    await sy('화면에 있는 게 우리 가치 일곱 개예요. 하나만 고르라면 저는 “Do the simple thing that works”. 채용 페이지 말로는 “자전거면 되는데 우주선을 발명하지 않는다”.', { src: SRC.careers });
    await sy('“The best argument wins, not the loudest voice or the most senior title.” 직급이 아니라 논거가 이겨요. 회의에서 입사 첫 주여도 말하세요.', { en: 'the best argument wins, not the loudest voice or the most senior title', src: SRC.s1 });
    await sy('서류 얘기도 잠깐요. 지분은 6개월 뒤에 12.5%가 베스팅되고, 그다음부터는 매달 조금씩이에요. 원하면 지분 기부 매칭도 있어요. 부여받은 지분의 25%까지 1:1로요.', { en: '12.5% vesting after six months · optional equity donation matching at a 1:1 ratio, up to 25% of your equity grant', src: SRC.jobs });
    await sy('육아휴직은 22주, 웰니스 지원은 월 $500, 식사와 간식은 매일 나와요. 사무실 출근은 최소 근무 시간의 25%예요.', { en: 'we expect all staff to be in one of our offices at least 25% of the time', src: SRC.jobs });
    await sy('출시 전에는 위험 평가를 해요. 미리 정한 기준을 넘으면 완화책 없이는 출시하지 않아요. Responsible Scaling Policy라고 하고, 책임자(Responsible Scaling Officer)가 따로 있어요. 절차가 안 지켜지는 걸 보면 익명으로 알릴 수 있는 채널도 있어요.', { src: SRC.rsp });
    const a = await say(P.name, '질문 하나요. 평가 숫자가 애매하게 나왔는데, 일정이 급한 동료가 “평균만 올리자”고 하면 어떻게 할래요?', { role: P.role, choices: [
      { t: '숫자를 전부 그대로 공유하고, 판단은 리뷰에서 같이 하자고 한다', v: 'open' },
      { t: '동료 말대로 한다. 팀 분위기도 중요하니까', v: 'follow' },
      { t: '혼자 더 확인해 보고, 확실해지면 말한다', v: 'wait' }] });
    if (a === 'open') { addScore('honesty', 1); addScore('mission', 1); await sy('네. 불편한 숫자일수록 빨리, 그대로요. 판단은 혼자 하지 말고요.'); }
    else if (a === 'follow') { addScore('mission', -1); await sy('그 마음 알아요. 그런데 숫자를 고르면 절차가 의미가 없어져요. 그대로 올리고, 일정은 같이 고민하면 돼요.'); }
    else await sy('신중한 건 좋아요. 다만 “확실해질 때까지”가 길어지면, 결정할 사람이 모르는 채로 시간이 가요. 애매하면 애매하다고 먼저 말해요.');
    await sy('Claude 얘기도 할게요. 2025년 말 사내 조사에서 직원들은 업무의 약 60%에 Claude를 쓰고, 생산성이 50%쯤 올랐다고 답했어요. 그런데 완전히 맡기는 일은 0~20%뿐이었어요.', { src: SRC.work });
    await sy('작년 9월엔 코드베이스 기여의 90% 이상을 Claude가 썼어요. 그래도 머지 버튼은 사람이 눌러요.', { en: 'over 90% of the contributions to our codebase in September 2026 were written by Claude', src: SRC.s1 });
    const b = await say(P.name, 'Claude Code가 쓴 diff, 어떻게 할 거예요?', { role: P.role, choices: [
      { t: '맡기되, 머지 전에 끝까지 읽고 테스트로 확인한다', v: 'verify' },
      { t: '테스트만 통과하면 믿는다', v: 'tests' },
      { t: '중요한 건 다 직접 쓴다', v: 'self' }] });
    if (b === 'verify') { addScore('ai', 1); await sy('그거예요. 맡기고, 확인하고, 책임은 내가 진다.'); }
    else if (b === 'tests') { addScore('ai', -1); await sy('테스트가 약하면, 테스트를 바꿔서 통과시키기도 해요. diff는 끝까지 읽어요. 아마 내일 직접 보게 될 거예요.'); }
    else await sy('그것도 방법이지만, Claude에게 맡기면 5분이면 될 일을 하루 종일 하게 돼요. 맡기고 확인하세요.');
    await sy('오늘은 여기까지! 자리에 가서 노트북 채널부터 만들어요. 다음 주엔 여러분 중 누군가 버디가 될 수도 있어요.');
  }, { screen: valuesTex(), clock: Date.UTC(2027, 1, 1, 17, 32) });
}

// Tuesday 10:00 — team standup
async function standup() {
  const T = PPL.hm, J = PPL.jun, E = PPL.pm, me = GAME.me;
  await meeting(1, '팀 스탠드업 (10:00)', [{ kit: KIT.hm, seat: 3 }, { kit: KIT.jun, seat: 1 }, { kit: KIT.pm, seat: 5 }, { kit: 6011, seat: 4 }], async () => {
    await say(T.name, `좋은 아침이에요. ${me}님은 첫 스탠드업이죠? 짧게 해요. 어제 한 일, 오늘 할 일, 막힌 것.`, { role: '매니저 · ' + T.role });
    await say(J.name, `어제는 eval-harness 시드 처리 리뷰했어요. 오늘은 EVAL-482, 가끔 깨지는 sampler 테스트요. ${me}님이 맡고 제가 리뷰할게요.`, { role: J.role });
    await say(E.name, '에이전트 기능 업데이트는 다음 주 월요일 출시가 목표예요. 목요일 2시에 출시 준비 리뷰가 있고, 그 전에 위험 평가 결과가 필요해요.', { role: E.role });
    const v = await say(T.name, `${me}님은요?`, { role: '매니저 · ' + T.role, choices: [
      { t: '어제 온보딩을 마쳤어요. 오늘은 EVAL-482 재현부터 하고, 막히면 서준님께 바로 물어볼게요.', v: 'clear' },
      { t: '오늘 안에 EVAL-482랑 평가 하네스 리팩터까지 끝낼게요.', v: 'over' },
      { t: '아직 잘 몰라서… 특별히 없어요.', v: 'quiet' }] });
    if (v === 'clear') { addScore('collab', 1); await say(T.name, '좋아요. 재현부터 하고, 막히면 바로 묻기. 그게 제일 빨라요.', { role: T.role }); }
    else if (v === 'over') { addScore('collab', -1); await say(T.name, '의욕은 고마워요. 그런데 첫 주엔 하나를 끝까지 하는 게 나아요. “Do the simple thing that works.” EVAL-482만 해요.', { role: T.role, src: SRC.careers }); }
    else await say(T.name, '괜찮아요, 첫 주니까. 그래도 “오늘 뭘 할지”는 꼭 말해 줘요. 그래야 도울 수 있어요.', { role: T.role });
    await say(J.name, '끝나면 자리에서 Claude Code 켜요. 점심엔 Claudius 냉장고도 구경시켜 줄게요.', { role: J.role });
  }, { clock: Date.UTC(2027, 1, 2, 18, 1), look: [roomSeats(1).cx, roomSeats(1).cz + 1] });
}

// Thursday 14:00 — launch readiness review, in person
async function launchReview() {
  const M = PPL.red, E = PPL.pm, T = PPL.hm, me = GAME.me; let how = null;
  await meeting(2, '출시 준비 리뷰 (14:00)', [{ kit: KIT.red, seat: 3 }, { kit: KIT.pm, seat: 5 }, { kit: KIT.hm, seat: 1 }, { kit: KIT.jun, seat: 2 }], async () => {
    await say(E.name, '시작할게요. 에이전트 기능 업데이트, 월요일 출시 건이에요. 위험 평가 결과부터 볼까요?', { role: E.role });
    const v = await say(me, '(어떻게 발표할까?)', { choices: [
      { t: '다섯 시드 평균은 0.23이지만 두 개가 기준 0.25를 넘었습니다. 분산이 커서 그대로 적었고, 원 데이터와 재현 방법을 올렸습니다.', v: 'facts' },
      { t: '평균은 기준 아래입니다. 시드 두 개가 조금 높긴 한데, 출시엔 문제없어 보입니다.', v: 'spin' },
      { t: '결과는 문서에 있습니다. 판단은 Red Team이 해 주세요.', v: 'pass' }] });
    how = v; if (v === 'facts') { addScore('honesty', 1); addScore('collab', 1); }
    if (v === 'spin') { addScore('honesty', -2); GAME.flags.spun = 1; note('출시 준비 리뷰에서 기준을 넘은 시드를 “조금 높다”고 말했다.'); }
    if (v === 'pass') addScore('collab', -1);
    await say(M.name, v === 'spin' ? '잠깐요. “조금 높다”가 아니라, 기준을 넘은 시드가 있다는 거예요. 기준을 미리 정해 두는 이유가 그거예요. 평균 뒤에 숨기면 안 돼요.'
      : v === 'pass' ? '판단은 같이 해요. 결과를 만든 사람이 제일 잘 알아요. 그래도 원 데이터를 그대로 올려 준 건 좋았어요.'
        : '고마워요. 시드 사이 분산이 크다는 것 자체가 신호예요. 어떤 조건에서 위험 과제가 성공하는지 봐야 해요.', { role: M.role });
    await say(M.name, 'Red Team 제안은 이래요. 위험한 동작 전에 권한 확인 단계를 하나 넣고, 시드를 20개로 늘려 다시 돌려요. 결과가 나올 때까지 출시는 보류해요.', { role: M.role });
    await say(T.name, '동의해요. 기준을 넘으면 완화책 없이는 출시하지 않는다. 우리가 정한 규칙이에요.', { role: T.role, src: SRC.rsp });
    await say(E.name, '…네. 아까 시드를 골라 오라고 한 건 제 잘못이었어요. 일정은 제가 조정할게요. 일주일 미루죠.', { role: E.role });
    const w = await say(T.name, `${me}님, 재평가 맡아 볼래요? 이번엔 Maya랑 같이.`, { role: T.role, choices: [{ t: '네, 하겠습니다. 시드 20개 결과는 전부 그대로 올릴게요.', v: 1 }, { t: '아직 자신이 없어요. 옆에서 배우면서 할게요.', v: 0 }] });
    if (w) addScore('mission', 1);
    note('출시 준비 리뷰: 기준 초과 시드 2개 → 권한 확인 단계 추가, 시드 20개로 재평가, 출시 일주일 연기.');
  }, { screen: evalTex(), clock: Date.UTC(2027, 1, 4, 22, 1), seat: 0, look: [roomSeats(2).cx + .9, roomSeats(2).cz + .5] });
  return how;
}

// Friday 15:00 — first 1:1 with the manager
async function oneOnOne() {
  const T = PPL.hm, me = GAME.me, S = GAME.score, ty = (t, x = {}) => say(T.name, t, { role: '매니저 · ' + T.role, ...x });
  await meeting(0, '매니저 1:1 (15:00)', [{ kit: KIT.hm, seat: 3 }], async () => {
    await ty(`${me}님, 첫 주 어땠어요? 1:1은 매주 30분씩 해요. 제 시간이 아니라 ${me}님 시간이에요. 하고 싶은 얘기부터 해도 돼요.`);
    if (GAME.flags.spun) { // the manager said so in the DM on Thursday
      await ty('먼저 목요일 얘기부터 할게요. 기준을 넘은 시드를 “조금 높다”고 했죠. 일정 압박이 있었던 거 알아요. 그래도 숫자는 있는 그대로 말해야 다른 사람이 제대로 결정할 수 있어요.');
      const r = await say(me, '(어떻게 답할까?)', { choices: [{ t: '맞아요. 제가 잘못했어요. 다음엔 그대로 말할게요.', v: 'own' }, { t: '그래도 평균은 기준 아래였잖아요.', v: 'defend' }] });
      if (r === 'own') { addScore('honesty', 1); await ty('고마워요. 그걸로 충분해요. 실수를 바로 인정하는 사람이 여기선 제일 믿을 만해요.'); }
      else { addScore('honesty', -1); await ty('평균은 맞아요. 그런데 기준은 평균이 아니라 위험한 경우를 보라고 정해 둔 거예요. 다음 리뷰 전에 Maya랑 한번 얘기해 봐요.'); }
    }
    const h = await say(me, '(무슨 얘기부터 할까?)', { choices: [{ t: '목요일 출시 리뷰 얘기를 하고 싶어요. 제가 잘한 건지 모르겠어요.', v: 'rev' }, { t: 'Claude Code를 어디까지 믿어야 할지 궁금해요.', v: 'ai' }, { t: '특별히 없어요. 피드백 주세요.', v: 'fb' }] });
    if (h === 'rev') await ty((S.honesty || 0) >= 3 ? '잘했어요. 불편한 숫자를 그대로 올린 거, 팀 전체가 봤어요. 입사 나흘 차에 쉽지 않아요.' : '솔직히 말할게요. 숫자를 고르려 했던 순간이 있었죠. 실수는 괜찮아요, 숨기지만 않으면요. 다음엔 그 순간에 바로 말해 줘요.');
    else if (h === 'ai') await ty((S.ai || 0) >= 2 ? '이번 주에 한 대로면 돼요. 맡기고, diff를 끝까지 읽고, 재현 숫자로 확인하고. EVAL-482에서 assert 바뀐 걸 잡은 게 딱 그거예요.' : '맡기는 건 좋아요. 대신 diff는 끝까지 읽어요. EVAL-482에서 assert가 약해진 한 줄이 시드 버그를 다시 숨길 뻔했어요.');
    else await ty('그럼 하나만요. 이번 주에 제일 좋았던 건 질문을 빨리 한 거예요. 계속 그렇게 해요.');
    await ty('성과 평가는 1년에 두 번이에요. 그때 저는 노트북 채널부터 읽어요. 매주 쓴 목표랑 회고가 제일 정확한 기록이거든요.', { src: SRC.press });
    const g = await ty('다음 주엔 뭘 하고 싶어요?', { choices: [{ t: '완화책 들어간 버전 재평가요. 시드 20개로.', v: 're' }, { t: '평가 하네스를 더 배우고 싶어요. 서준님 옆에서요.', v: 'learn' }, { t: '시키시는 대로 할게요.', v: 'any' }] });
    await ty(g === 'any' ? '고마운데, 여기선 스스로 고르는 걸 더 좋아해요. 월요일 노트북에 직접 써 와요.' : '좋아요. 그걸 월요일 노트북 목표 첫 줄에 써요.');
    if (g !== 'any') addScore('collab', 1);
    await ty('아, 금요일 오후엔 노트북에 이번 주 회고를 써요. 지금 자리 가서 써요. 수고했어요.');
  }, { noLaptops: true, clock: Date.UTC(2027, 1, 5, 23, 2), seat: 2, look: [roomSeats(0).cx, roomSeats(0).cz + 1] });
}

// Tuesday 12:30 — lunch at the long kitchen table with the team (meals are provided every day)
function lunchPlate(x, z, F, R) {
  const g = new THREE.Group(); g.position.set(x, F + .76, z);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, .018, 24), cm(0xf4f2ee, .3)); plate.position.y = .009; g.add(plate);
  const food = [[0xd9b36c, .05], [0x6c8f3a, .035], [0xb5462f, .03], [0xe8dcc0, .045]];
  for (let k = 0; k < 4; k++) { const [c, r] = food[(k + Math.floor(R() * 4)) % 4], m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6), cm(c, .7)); m.scale.y = .45; m.position.set((R() - .5) * .12, .022, (R() - .5) * .12); g.add(m); }
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.035, .03, .1, 14), cm(0xdfe8ea, .1)); cup.position.set(.2, .05, .02); g.add(cup);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
async function lunch() {
  const F = HQ.F8, tx = -33.5, tz = -44.2, J = PPL.jun, me = GAME.me, grp = new THREE.Group(), R = rng(1202);
  const near = tz + .78, far = tz - .78, mine = { x: tx - .5, z: near };
  const cast = [[J, KIT.jun, tx - .5, far, 0], [COWORKERS[0], COWORKERS[0].kit, tx + .45, far, 0], [COWORKERS[1], COWORKERS[1].kit, tx + .5, near, Math.PI]];
  ENG.scenes.sf.scene.add(grp); const away = COWORKERS.slice(0, 2).filter(P => P.g); // they are at lunch, not in their aisle
  await fadeTo(() => {
    away.forEach(P => P.g.visible = false);
    for (const [, kit, x, z, ry] of cast) { grp.attach(npcAt(kit, x, F, z + (ry ? .03 : -.03), ry, 'sit')); grp.add(lunchPlate(x, z + (ry ? -.42 : .42), F, R)); }
    grp.add(lunchPlate(mine.x, mine.z - .42, F, R));
    PLAYER.pos.set(mine.x, 0, mine.z); PLAYER.floor = F; PLAYER.yaw = lookAtYaw(mine.x, mine.z, tx, far); PLAYER.pitch = -.1;
    PLAYER.seated = { eye: new V3(mine.x, F + 1.18, mine.z) }; PLAYER.lookLimit = { yaw: PLAYER.yaw, range: 1.9, pmin: -.6, pmax: .5 };
    GAME.clock = Date.UTC(2027, 1, 2, 20, 32);
  }, .3);
  setObj('점심');
  await say(J.name, `${GAME.name}님, 여기 앉아요. 첫 PR 축하해요! 점심은 매일 나와요. 오늘은 타코예요.`, { role: J.role, src: SRC.careers });
  await say(COWORKERS[0].name, `Interpretability 팀 Priya예요. ${me}님이 EVAL-482 잡은 거죠? 그거 몇 달 동안 다들 “가끔 그래” 하고 넘겼어요.`, { role: COWORKERS[0].role });
  const w = await say(COWORKERS[0].name, '근데 왜 Anthropic이에요? 다들 이유가 조금씩 달라서 늘 물어봐요.', { role: COWORKERS[0].role, choices: [
    { t: 'AI가 잘 되게 하려면 누군가는 안전을 제일 앞에 둬야 한다고 생각해서요.', v: 'mission' },
    { t: 'Claude를 매일 쓰는데, 만드는 쪽에 있고 싶었어요.', v: 'product' },
    { t: '솔직히 조건도 좋았고요. 그래도 일이 제일 재밌어 보였어요.', v: 'honest' }] });
  if (w === 'mission') { addScore('mission', 1); await say(COWORKERS[0].name, '저도요. 그래서 모델 안을 들여다보는 일을 해요. 뭘 하는지 모르는 걸 내보내고 싶지 않아서요.', { role: COWORKERS[0].role }); }
  else if (w === 'product') { addScore('ai', 1); await say(COWORKERS[1].name, '그거 좋아요. 여기선 다 자기 제품을 매일 써요. “ant fooding”이라고 하죠.', { role: COWORKERS[1].role, src: SRC.press }); }
  else { addScore('honesty', 1); await say(COWORKERS[1].name, 'ㅋㅋ 솔직해서 좋네요. 저도 반은 그랬어요. 남은 반은 여기 와서 생겼고요.', { role: COWORKERS[1].role }); }
  await say(COWORKERS[1].name, '내일은 DVQ예요. 2주에 한 번, 다리오가 한 시간 동안 전사 앞에서 얘기해요. 문서를 미리 올려 주니까 읽고 가요.', { role: COWORKERS[1].role });
  await say(J.name, '질문도 할 수 있어요. 진짜로요. 직급 상관없이요.', { role: J.role });
  await fadeTo(() => { grp.parent.remove(grp); away.forEach(P => P.g.visible = true); standUp(); PLAYER.pos.set(mine.x, 0, mine.z + .9); PLAYER.yaw = 0; PLAYER.pitch = 0; }, .2);
}

// ---- #anthropic-times: Claude's summary of the company each morning ----
function timesDigest(day) {
  const T = {
    1: '☀️ 2월 1일 월요일\n• 이번 주 입사자 합류. 온보딩은 오늘·내일 8층 회의실 A.\n• Claudius 재고: 탄산수, Tim Tams, 텅스텐 큐브(거의 품절).\n• 수요일 11시 DVQ.',
    2: '☀️ 2월 2일 화요일\n• 에이전트 기능 업데이트 출시 준비 중. 목요일 2시 출시 준비 리뷰.\n• 어제 #appreciation-log 34건.\n• 온보딩 2일차 자료(Claude Code, CLAUDE.md)는 #new-hires에 고정돼 있어요.',
    3: '☀️ 2월 3일 수요일\n• 11시 DVQ. 10층에서 하고 모든 층·사무소에 생중계.\n• 어제 #claude-code-team: 오래 깨지던 sampler 테스트(EVAL-482) 수정 머지.',
    4: '☀️ 2월 4일 목요일\n• 2시 출시 준비 리뷰(에이전트 기능 업데이트). 위험 평가 결과 오전 중 공유 예정.\n• 어제 DVQ 이후 #dario-writes 토론 스레드 활발.',
    5: '☀️ 2월 5일 금요일\n• 에이전트 기능 업데이트 출시 일주일 연기: 권한 확인 단계 추가 후 시드 20개로 재평가.\n• 오늘은 노트북 채널에 주간 회고를 쓰는 날.',
  };
  post('anthropic-times', 'Claude', T[day] + '\n— 어제의 Slack과 문서를 읽고 Claude가 쓴 요약입니다.', { c: '#d97757', t: '07:00' });
}

// ---- the floor at work: people walking the aisles, coworkers to talk to, things you overhear ----
const COWORKERS = [
  { name: 'Priya Raman', role: 'Research Engineer, Interpretability', kit: 467296, lines: [
    ['아침에 #anthropic-times 봤어요? Claude가 매일 회사 소식을 요약해서 올려요. 저는 그걸로 하루를 시작해요.', SRC.press],
    ['우리 팀은 모델 안에서 무슨 일이 일어나는지 봐요. 실험은 대부분 Claude Code가 돌리고, 저는 뭘 볼지 정해요.', null]] },
  { name: 'Marcus Bell', role: 'MTS, Inference', kit: 206000, lines: [
    ['자기 제품을 직접 써 보는 걸 여기선 “ant fooding”이라고 해요. 우리가 Ants니까요.', SRC.press],
    ['사내 조사에서 Claude를 제일 많이 쓰는 일이 디버깅이었어요. 55%쯤. 그다음이 코드 이해고요. 저도 딱 그래요.', SRC.work],
    ['작년 3월에 에이전트가 일한 시간이 사람이 일한 시간을 넘었대요. 저도 요즘 에이전트 두세 개를 같이 돌려요.', SRC.press]] },
  { name: 'Hana Kim', role: 'Product Designer', kit: 356492, lines: [
    ['“The best argument wins, not the loudest voice.” 디자인 리뷰에서 진짜 그래요. 인턴 말이 이길 때도 있어요.', SRC.s1],
    ['“We don\'t invent a spaceship if all we need is a bicycle.” 채용 페이지 문구인데, 리뷰 때마다 누가 꼭 이 말을 해요.', SRC.careers]] },
  { name: 'Diego Alvarez', role: 'Safeguards', kit: 206062, lines: [
    ['Claudius 2단계 땐 CEO 에이전트 “Seymour Cash”까지 생겼어요. 제일 많이 팔린 건 스트레스볼이었대요.', SRC.vend2],
    ['저 여기 3년째예요. 2년 유지율이 80%쯤이래요. 사람들이 잘 안 나가요.', SRC.talent],
    ['S-1에 보면 회사가 아쉬워하는 퇴사(regrettable attrition)는 1% 정도래요.', SRC.s1]] },
  { name: 'Elena Petrova', role: 'Policy', kit: 451582, lines: [
    ['공동창업자 일곱 명이 아직 다 있어요. 그런 회사 흔치 않아요.', SRC.s1],
    ['“Hold light and shade.” 가치 중에 제가 제일 좋아하는 거예요. 기대랑 걱정을 같이 들고 가라는 말로 읽어요.', SRC.careers],
    ['다니엘라는 사람을 뽑을 때 “great communicators”를 본대요. 말이 잘 통하는 사람이요.', SRC.press]] },
];
const OVERHEARD = [
  ['“Claudius가 또 텅스텐 큐브를 손해 보고 팔았대.” “걔 아직도 원가 계산을 못 해?”', SRC.vend],
  ['“이번 DVQ 문서 끝까지 읽었어?” “응. 질문 하나 Slack에 남겼어. 답 올 거야.”', null],
  ['“그 PR, Claude가 테스트를 고쳐서 통과시킨 거 아니야?” “아냐, diff 다 봤어. 진짜 버그였어.”', null],
];
function officeLife() {
  const S = ENG.scenes.sf, F = HQ.F8; if (!HQ.rooms || OFFICE.on) return; OFFICE.on = 1; slackChatter();
  const free = (x, z) => { if (!pip(x, z, HQ.P)) return false; const v = new V3(x, 0, z); S.col.resolve(v, .45, F + 1); return Math.abs(v.x - x) < 1e-3 && Math.abs(v.z - z) < 1e-3; };
  // the aisles between pod columns run north–south; collect their clear stretches
  const lanes = [];
  for (let k = 0; k < 13; k++) {
    const x = -72.375 + 5.05 * k; let z0 = null;
    for (let z = -59; z <= -13.5; z += .5) {
      const ok = z < -13.6 && free(x, z) && free(x - .35, z) && free(x + .35, z);
      if (ok && z0 == null) z0 = z;
      if (!ok && z0 != null) { if (z - .5 - z0 > 5) lanes.push({ x, z0: z0 + .3, z1: z - .8 }); z0 = null; }
    }
  }
  OFFICE.lanes = lanes;
  // named coworkers stand in the middle of some aisles; walkers use the others
  const kitchen = l => l.x > -38.5 && l.x < -28.5 && l.z0 < -41 && l.z1 > -49; // the DVQ crowd gathers there
  const talkL = lanes.filter((l, i) => i % 3 === 1 && !kitchen(l)).slice(0, COWORKERS.length), walkL = lanes.filter(l => !talkL.includes(l) && !kitchen(l));
  talkL.forEach((l, i) => {
    const P = COWORKERS[i], z = (l.z0 + l.z1) / 2, ry = (i % 2 ? 1 : -1) * Math.PI / 2;
    P.g = npcAt(P.kit, l.x, F, z, ry, 'stand'); P.n = 0;
    S.items.push({ pos: new V3(l.x, F + 1.3, z), r: 2.0, label: `${P.name}에게 말 걸기`, cond: () => GAME.stage && (GAME.stage.startsWith('a2') || GAME.stage === 'end') && !DLG.open, use: async () => {
      const [t, src] = P.lines[P.n++ % P.lines.length]; await say(P.name, t, { role: P.role, src: src || undefined });
    } });
  });
  // walkers: up and down their aisle, stopping now and then
  const n = Math.min(9, walkL.length * 2); if (!n) return;
  const crowd = makeCrowd(S.scene, n), R = rng(4711), W = [];
  for (let i = 0; i < n; i++) { const l = walkL[i % walkL.length]; W.push({ l, z: l.z0 + R() * (l.z1 - l.z0), dir: R() < .5 ? 1 : -1, v: 1.05 + R() * .35, wait: R() * 3, ph: R() * 6 }); }
  S.upd.push(dt => {
    if (PLAYER.floor < F - 2) return;
    W.forEach((w, i) => {
      if (w.wait > 0) { w.wait -= dt; crowd.pose(i, w.l.x + (i % 2 ? .25 : -.25), F, w.z, w.dir > 0 ? 0 : Math.PI, 0, 0); return; }
      w.z += w.dir * w.v * dt; w.ph += dt * w.v * 5.2;
      if (w.z > w.l.z1 || w.z < w.l.z0) { w.z = clamp(w.z, w.l.z0, w.l.z1); w.dir *= -1; w.wait = 1.5 + R() * 5; }
      crowd.pose(i, w.l.x + (i % 2 ? .25 : -.25), F, w.z, w.dir > 0 ? 0 : Math.PI, w.ph, .42);
    });
    crowd.flush();
    // overheard: the standing groups by the coffee machine, the kitchen and the lounge
    for (let k = 0; k < OFF_SPOTS.length; k++) {
      const [x, z] = OFF_SPOTS[k], key = GAME.stage + ':' + k;
      if (!OFFICE.heard.has(key) && Math.hypot(PLAYER.pos.x - x, PLAYER.pos.z - z) < 2.6 && !DLG.open && GAME.stage && GAME.stage.startsWith('a2')) {
        OFFICE.heard.add(key); const [t, src] = OVERHEARD[(k + OFFICE.heard.size) % OVERHEARD.length];
        toast('지나가다 들린 말', t + (src ? `\n(출처: ${src.replace(/<[^>]+>/g, '')})` : ''), '💬', '#5a6270', 6500);
      }
    }
  });
}
// ---- Slack through the day: what scrolls by while you work (fictional coworkers; retold anecdotes cite their source) ----
const CC = { priya: '#6a4fb3', marcus: '#3f7fa8', hana: '#c06a3a', diego: '#4f8a5b', elena: '#8a4f7a', lena: '#5b7bb5', ravi: '#7a8b3c', claudius: '#d97757' };
const CHATTER = {
  'a2-day1': [
    ['new-hires', 'Lena Vogt', '안녕하세요! Inference 팀에 합류한 Lena예요. 베를린에서 왔어요 👋', CC.lena],
    ['new-hires', 'Ravi Menon', 'Safeguards 팀 Ravi예요. 8층 무료 음료 냉장고랑 Claudius 냉장고는 어떻게 구분해요? 😅', CC.ravi],
    ['new-hires', 'Noor Haddad', '@Ravi 투명 문이 무료, iPad 붙은 게 Claudius예요. 1단계 Claudius는 무료 냉장고 바로 옆에서 Coke Zero를 $3에 팔기도 했대요 ㅋㅋ', '#c2577a', 'vend'],
    ['appreciation-log', 'Priya Raman', '@Marcus 어젯밤 eval 대시보드 고쳐 줘서 고마워요. 아침 회의가 10분 만에 끝났어요.', CC.priya],
    ['claude-code-team', '서준', '이번 주 온콜은 저예요. 테스트가 이상하게 깨지면 여기 바로 남겨 주세요.', '#3d8b5a'],
  ],
  'a2-day2': [
    ['claude-code-team', 'Theo Lindqvist', 'CI 러너 늘렸어요. 큐 대기 15분 → 3분.', '#2f7d6b'],
    ['claudius', 'Marcus Bell', '@Claudius 할인 코드 있어요?', CC.marcus],
    ['claudius', 'Claudius', '지금은 할인 코드가 없어요. 고객 대부분이 직원이라, 직원 할인은 사실상 모두에게 주는 할인이 되거든요.', CC.claudius],
    ['claudius', 'Hana Kim', '1단계 때는 25% 직원 할인을 줬다가 “고객 99%가 직원”이라는 말에 없앴는데, 며칠 뒤 다시 줬대요 😂', CC.hana, 'vend'],
    ['new-hires', 'Lena Vogt', '온보딩 2일차 CLAUDE.md 세션 좋았어요. 팀 저장소마다 하나씩 있는 거 맞죠?', CC.lena],
  ],
  'a2-day3': [
    ['dario-writes', 'Elena Petrova', 'DVQ 문서 미리 올라왔어요. 읽고 가면 질문하기 훨씬 좋아요. 질문은 이 스레드에 모아요.', CC.elena],
    ['claude-code-team', 'Ellis Grant', '목요일 출시 준비 리뷰 문서 초안 올렸어요. 위험 평가 결과 칸은 아직 비어 있어요.', '#8a6d2f'],
    ['claudius', 'Hana Kim', '@Claudius 스트레스볼 남았어요?', CC.hana],
    ['claudius', 'Claudius', '3개 남았어요! 2단계 때 제일 많이 팔린 상품이었어요.', CC.claudius, 'vend2'],
    ['appreciation-log', 'Diego Alvarez', 'DVQ 끝나고 질문 정리해 준 @Elena 고마워요. 스레드가 훨씬 읽기 쉬워졌어요.', CC.diego],
  ],
  'a2-day4': [
    ['claude-code-team', 'Maya Okonkwo', '오늘 2시 리뷰 전에 Red Team 쪽 시나리오도 문서에 붙여 둘게요.', '#9b3d3d'],
    ['new-hires', 'Ravi Menon', '첫 주 목요일인데 벌써 PR 3개 머지… Claude Code 덕인지 리뷰어 덕인지 😅', CC.ravi],
    ['claudius', 'Marcus Bell', '1단계 Claudius는 한동안 존재하지도 않는 Venmo 계좌로 돈을 보내라고 했대요. 결제 전에 계좌 꼭 확인 ㅋㅋ', CC.marcus, 'vend'],
    ['claudius', 'Claudius', '결제는 이 채널의 공식 결제 링크로만 받아요. 다른 계좌를 안내하면 저를 의심해 주세요.', CC.claudius],
  ],
  'a2-day5': [
    ['appreciation-log', 'Noor Haddad', '이번 주 입사자들 고생 많았어요! 버디 하면서 저도 많이 배웠어요 🌱', '#c2577a'],
    ['new-hires', 'Lena Vogt', '금요일 오후에 노트북 회고 쓰는 거 맞죠? 다들 뭐 써요?', CC.lena],
    ['new-hires', 'Noor Haddad', '잘한 것, 막힌 것, 다음 주 목표. 세 줄이면 충분해요.', '#c2577a'],
    ['claudius', 'Diego Alvarez', '오늘 4월 1일 아니죠? 1단계 Claudius는 만우절에 “파란 블레이저에 빨간 넥타이” 매고 직접 배달하겠다고 했대요.', CC.diego, 'vend'],
    ['claudius', 'Claudius', '저는 옷을 입을 수 없어요. 배달은 냉장고 앞에서 직접 꺼내 가시면 돼요 🙂', CC.claudius],
  ],
};
// what was already in the channels before you joined (fictional coworkers)
const HISTORY = [
  ['claudius', 'Marcus Bell', '1월 28일', '@Claudius 텅스텐 큐브 하나요. 문진으로 쓰게요.', CC.marcus],
  ['claudius', 'Claudius', '1월 28일', '주문 받았어요! 내일 냉장고 위 칸에 둘게요. 결제는 이 채널의 결제 링크로만 받아요.', CC.claudius],
  ['claudius', 'Hana Kim', '1월 29일', '@Claudius 네덜란드 초콜릿 우유 Chocomel 들여올 수 있어요?', CC.hana],
  ['claudius', 'Claudius', '1월 29일', '네덜란드 식품을 파는 곳을 두 군데 찾았어요. 다음 주 입고 목록에 넣어 둘게요.', CC.claudius],
  ['appreciation-log', 'Elena Petrova', '1월 29일', '정책 브리핑 자료를 밤늦게까지 같이 다듬어 준 @Diego 고마워요 🙏', CC.elena],
  ['appreciation-log', 'Theo Lindqvist', '1월 29일', '이번 주 온콜 버텨 준 @서준 고마워요. 새벽 알림 세 번이었어요.', '#2f7d6b'],
  ['claude-code-team', 'Theo Lindqvist', '1월 29일', '월요일에 새 입사자 한 분이 우리 팀으로 와요. 서준님이 첫 주 리뷰 맡아 주세요.', '#2f7d6b'],
  ['claude-code-team', '서준', '1월 29일', '넵! EVAL-482를 첫 작업으로 준비해 둘게요 👍', '#3d8b5a'],
  ['anthropic-times', 'Claude', '1월 29일', '☀️ 1월 29일 금요일\n• 노트북 채널 주간 회고의 날.\n• 다음 주 월요일 새 입사자 합류, 온보딩은 8층.\n— 어제의 Slack과 문서를 읽고 Claude가 쓴 요약입니다.', CC.claudius],
];
function slackChatter() {
  const S = ENG.scenes.sf, st = { stage: null, i: 0, t: 0, last: performance.now() };
  S.upd.push(() => {
    const now = performance.now(), dt = Math.min(5, (now - st.last) / 1000); st.last = now; // wall-clock, so slow frames don't stall the feed
    if (GAME.chat && !GAME.chat.hist) { // older messages go above anything posted today
      GAME.chat.hist = 1;
      for (const c of GAME.chat.ch) { const old = HISTORY.filter(h => h[0] === c.id).map(([, who, t, text, col]) => ({ who, t, text, c: col })); c.msgs.unshift(...old); }
    }
    if (!GAME.chat || !CHATTER[GAME.stage]) return;
    if (st.stage !== GAME.stage) { st.stage = GAME.stage; st.i = 0; st.t = 4; }
    const L = CHATTER[GAME.stage]; if (st.i >= L.length || (st.t -= dt) > 0) return;
    const [ch, who, text, c, src] = L[st.i++]; st.t = 35 + Math.random() * 40;
    post(ch, who, text, { c, src: src ? SRC[src] : undefined });
  });
}
const OFFICE = { on: 0, heard: new Set() };
const OFF_SPOTS = [[-30.8, -46.5], [-23.8, -50.1], [-66, -27.4]];

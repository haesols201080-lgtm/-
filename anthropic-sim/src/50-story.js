// ===================== story: Act 1 (applying from Seoul) and Act 2 (the first week at 500 Howard) =====================
// Everything the company "says" comes from public material (docs/RESEARCH.md). Dario Amodei's lines are verbatim public
// quotes, each with its source; recruiters, interviewers and coworkers are fictional people.
const PPL = {
  rec: { name: 'Dana Whitfield', role: 'Recruiter', c: '#7a5cc2' },
  hm: { name: 'Theo Lindqvist', role: 'Engineering Manager, Claude Code', c: '#2f7d6b' },
  cult: { name: 'Rae Moreno', role: 'Culture interviewer', c: '#b5603f' },
  code: { name: 'Ken Ito', role: 'Interviewer', c: '#4c7be0' },
  buddy: { name: 'Noor Haddad', role: '온보딩 버디 · MTS', c: '#c2577a' },
  jun: { name: '서준', role: 'MTS, Claude Code', c: '#3d8b5a' },
  pm: { name: 'Ellis Grant', role: 'Product', c: '#8a6d2f' },
  red: { name: 'Maya Okonkwo', role: 'Frontier Red Team', c: '#9b3d3d' },
  guard: { name: '경비', role: '500 Howard 로비', c: '#222' },
};
const SRC = {
  dwarkesh: 'Dwarkesh Patel 인터뷰, 2026-02-13',
  officechai: 'OfficeChai, 2026-10',
  dimon: 'JPMorgan 대담(Jamie Dimon), 2026-11-13',
  lex: '<a href="https://lexfridman.com/dario-amodei" target="_blank">Lex Fridman Podcast, 2024</a>',
  molg: '<a href="https://www.darioamodei.com/essay/machines-of-loving-grace" target="_blank">Machines of Loving Grace, 2024-10</a>',
  interp: '<a href="https://www.darioamodei.com/post/the-urgency-of-interpretability" target="_blank">The Urgency of Interpretability, 2025-04</a>',
  adol: 'The Adolescence of Technology, 2026-01',
  careers: '<a href="https://www.anthropic.com/careers" target="_blank">anthropic.com/careers</a>',
  aiguide: '<a href="https://www.anthropic.com/candidate-ai-guidance" target="_blank">Anthropic 지원자 AI 사용 가이드, 2025-07</a>',
  vend: '<a href="https://www.anthropic.com/research/project-vend-1" target="_blank">Project Vend, Anthropic</a>',
  ny: 'The New Yorker, 2026-02',
};
const ROLES = [
  { id: 'cc', t: 'Software Engineer, Claude Code', team: 'Claude Code', pay: '$405,000 – $485,000', d: 'Claude Code의 성능과 신뢰성을 책임진다. 대규모 코드베이스에서 에이전트가 안정적으로 일하도록 평가 하네스와 도구를 만든다.' },
  { id: 'interp', t: 'Research Engineer, Interpretability', team: 'Interpretability', pay: '$315,000 – $560,000', d: '모델 내부에서 일어나는 일을 이해하는 연구를 위해 대규모 실험 인프라를 만들고 실험을 돌린다.' },
  { id: 'red', t: 'Red Team Engineer, Safeguards', team: 'Safeguards', pay: '$320,000 – $405,000', d: '출시 전에 모델과 제품의 오용 가능성을 찾아내고, 방어 장치를 시험한다.' },
];
function role() { return ROLES.find(r => r.id === GAME.role) || ROLES[0]; }
async function meet(title, people, fn) {
  GAME.meet = { title, people }; GAME.avail = [...new Set([...GAME.avail, 'meet'])]; GAME.lapLock = true;
  if (!LAP.open) openLaptop('meet'); else lapGo('meet');
  await wait(400); const r = await fn(); GAME.lapLock = false; GAME.meet = null; lapRender(); return r;
}
// a line said inside a video call (the speaker's tile lights up)
async function ms(p, text, o = {}) { speaking(p.name); const v = await say(p.name, text, { role: p.role, meet: true, keepBlock: true, ...o }); speaking(''); return v; }
async function choose(p, text, choices, o = {}) { return ms(p, text, { choices, ...o }); }
function note(t) { GAME.notes.push(t); }
function advanceClock(ms) { GAME.clock += ms; }

// ---------- web pages ----------
function pageNav(p) { p.innerHTML = `<div class="nav"><span class="logo">Anthropic</span><span>Research</span><span>Claude</span><span>Company</span><span><b>Careers</b></span></div>`; }
WEB['anthropic.com/careers'] = p => {
  pageNav(p);
  p.insertAdjacentHTML('beforeend', `<div class="hero"><h1>Join us in building AI that is safe and beneficial</h1><p>우리는 안전하고 유익한 AI를 만들기 위해 일한다. 연구자, 엔지니어, 정책 전문가, 운영 인력이 한 팀으로 일한다.</p><button class="btn" id="jobs">채용 중인 직무 보기</button></div>
  <div class="sec"><h2>How we work</h2><div class="grid">
  <div class="cardx"><b>“high-trust, low-ego”</b>서로를 믿고, 공을 다투지 않는다.</div>
  <div class="cardx"><b>“We don't invent a spaceship if all we need is a bicycle.”</b>단순하고 잘 되는 방법을 먼저 쓴다.</div>
  <div class="cardx"><b>Hybrid</b>“Currently, we expect all staff to be in one of our offices at least 25% of the time.”</div>
  <div class="cardx"><b>Visa</b>“We do sponsor visas!”</div></div>
  <h2>Our values</h2><ul><li>Act for the global good</li><li>Hold light and shade</li><li>Be good to our users</li><li>Ignite a race to the top on safety</li><li>Do the simple thing that works</li><li>Be helpful, honest, and harmless</li><li>Put the mission first</li></ul>
  <p class="note">문구 출처: anthropic.com/careers 및 채용 공고(2026). 이 게임은 비공식 팬 게임이며 실제 페이지가 아니다.</p></div>`);
  p.querySelector('#jobs').onclick = () => browse('anthropic.com/careers/jobs');
};
WEB['anthropic.com/careers/jobs'] = p => {
  pageNav(p); p.insertAdjacentHTML('beforeend', `<div class="hero"><h1>Open roles</h1><p>San Francisco, CA · 하이브리드(사무실 25% 이상). 공고에 적힌 연봉 범위는 기본급이다.</p></div><div class="sec" id="list"></div>`);
  const L = p.querySelector('#list');
  for (const r of ROLES) { const j = el('div', 'job', `<div><b>${esc(r.t)}</b><small>${esc(r.team)} · San Francisco, CA · ${esc(r.pay)}</small></div><span>›</span>`); j.onclick = () => { GAME.role = r.id; browse('anthropic.com/careers/jobs/' + r.id); }; L.appendChild(j); }
};
for (const r of ROLES) WEB['anthropic.com/careers/jobs/' + r.id] = p => {
  pageNav(p);
  p.insertAdjacentHTML('beforeend', `<div class="hero"><h1>${esc(r.t)}</h1><p>${esc(r.team)} · San Francisco, CA · 연봉 ${esc(r.pay)} · 직함은 Member of Technical Staff</p></div>
  <div class="sec"><h2>About the role</h2><p>${esc(r.d)}</p>
  <h2>You may be a good fit if you</h2><ul><li>대규모 시스템에서 일해 본 경험이 있다</li><li>모호한 문제를 스스로 정의하고 끝까지 밀고 간다</li><li>AI가 사회에 미칠 영향에 관심이 있다</li></ul>
  <blockquote>“We encourage you to apply even if you do not believe you meet every single qualification.”</blockquote>
  <p>“We do sponsor visas!” · “Location-based hybrid policy: Currently, we expect all staff to be in one of our offices at least 25% of the time.”</p>
  <p class="note">지원 전에 <a href="#" id="ai">지원자 AI 사용 가이드</a>를 읽어 주세요.</p>
  <button class="btn" id="apply">지원하기</button></div>`);
  p.querySelector('#ai').onclick = e => { e.preventDefault(); browse('anthropic.com/candidate-ai-guidance'); };
  p.querySelector('#apply').onclick = () => browse('anthropic.com/careers/apply');
};
WEB['anthropic.com/candidate-ai-guidance'] = p => {
  pageNav(p); GAME.flags.readAI = true;
  p.insertAdjacentHTML('beforeend', `<div class="hero"><h1>Guidance on candidates' AI usage</h1><p>지원 과정에서 AI를 어떻게 써도 되는지 정리한 안내(2025-07-10 게시)의 요지.</p></div>
  <div class="sec"><ul><li>지원서와 자기소개: 초안은 직접 쓰고, Claude로 다듬는 것은 괜찮다. Claude가 답을 대신 쓰게 하면 안 된다.</li>
  <li>과제: 따로 허용한다고 적혀 있지 않으면 Claude 없이 한다.</li><li>라이브 면접:</li></ul>
  <blockquote>“This is all you–no AI assistance unless we indicate otherwise”</blockquote>
  <ul><li>면접 준비에 Claude를 쓰는 것은 권장한다.</li></ul><p class="cite">출처: anthropic.com/candidate-ai-guidance (요약, 인용은 원문)</p>
  <button class="btn ghost" id="back">공고로 돌아가기</button></div>`);
  p.querySelector('#back').onclick = () => browse('anthropic.com/careers/jobs/' + (GAME.role || 'cc'));
};
WEB['anthropic.com/careers/apply'] = p => {
  pageNav(p); const r = role();
  p.insertAdjacentHTML('beforeend', `<div class="hero"><h1>Apply: ${esc(r.t)}</h1></div><div class="sec">
  <p><b>이름 (영문 또는 한글)</b></p><input type="text" id="nm" value="${esc(GAME.name || '')}" placeholder="예: 김지원">
  <p><b>이력서</b> · resume_2026.pdf (첨부됨)</p>
  <p><b>Why Anthropic?</b> 이번 주 내내 써 둔 글 가운데 하나를 고른다.</p>
  <div class="opt" data-v="own"><input type="radio" name="w"><div><b>내가 쓴 초안을 Claude에게 다듬어 달라고 한 글</b><br>“AI가 강력해질수록 그 안에서 무슨 일이 일어나는지 아는 사람이 더 필요하다고 생각합니다. 지난 3년 동안 대규모 테스트 인프라를 만들며…”</div></div>
  <div class="opt" data-v="gen"><input type="radio" name="w"><div><b>Claude에게 처음부터 써 달라고 해서 받은 글</b><br>“As a passionate and results-driven engineer, I am deeply inspired by Anthropic's mission to…”</div></div>
  <div class="opt" data-v="raw"><input type="radio" name="w"><div><b>혼자 쓴 짧은 글 (다듬지 않음)</b><br>“솔직히 처음엔 연봉 때문에 봤습니다. 그런데 공개된 글들을 읽다가 생각이 바뀌었습니다…”</div></div>
  <p><b>비자 후원이 필요한가요?</b> 예 (대한민국 국적, 미국 근무 예정)</p>
  <label class="opt" id="ack"><input type="checkbox"><div>지원 과정에서의 AI 사용 가이드를 읽었고 따르겠습니다.</div></label>
  <button class="btn" id="go" disabled>제출</button></div>`);
  let w = null; const ack = p.querySelector('#ack input'), go = p.querySelector('#go');
  const upd = () => { go.disabled = !(w && ack.checked && p.querySelector('#nm').value.trim()); };
  p.querySelectorAll('.opt[data-v]').forEach(o => o.onclick = () => { w = o.dataset.v; p.querySelectorAll('.opt[data-v]').forEach(x => { x.classList.toggle('on', x === o); x.querySelector('input').checked = x === o; }); upd(); });
  ack.onchange = upd; p.querySelector('#nm').oninput = upd;
  go.onclick = () => { GAME.name = p.querySelector('#nm').value.trim().slice(0, 20); GAME.me = GAME.name; GAME.flags.essay = w; fire('applied'); };
};

// ---------- the coding assessment (in-memory database, four levels) ----------
function makeAssessment() {
  const L = (name, spec, opts, ok, fails) => ({ name, spec, opts: opts.map(code => ({ code })), ok, fails });
  return {
    at: 0, end: Date.now() + 25 * 60000, log: '', tries: 0,
    intro: `<h3>In-memory database</h3><p>간단한 인메모리 데이터베이스를 단계별로 구현한다. 각 단계의 테스트를 모두 통과해야 다음 단계가 열린다. 표준 라이브러리만 쓴다. 이 평가는 <b>AI 도움 없이</b> 혼자 푼다.</p><p class="note">실제 평가는 90분이고 직접 코드를 쓴다. 게임에서는 세 구현 가운데 맞는 것을 골라 테스트로 확인한다.</p>`,
    levels: [
      L('set / get / delete', `<p>레코드는 <code>key</code>로 찾고, 레코드 안에 <code>field → value</code>가 있다.</p><pre>set(key, field, value) -> None
get(key, field) -> value | None   # 없으면 None
delete(key, field) -> bool        # 지웠으면 True, 없었으면 False</pre>`, [
        `def get(self, key, field):\n    return self.db[key][field]\n\ndef delete(self, key, field):\n    if field in self.db.get(key, {}):\n        del self.db[key][field]\n        return True\n    return False`,
        `def get(self, key, field):\n    return self.db.get(key, {}).get(field)\n\ndef delete(self, key, field):\n    rec = self.db.get(key, {})\n    if field in rec:\n        del rec[field]\n        return True\n    return False`,
        `def get(self, key, field):\n    return self.db.get(key, {}).get(field)\n\ndef delete(self, key, field):\n    self.db.get(key, {}).pop(field, None)\n    return True`,
      ], 1, ['test_get_missing_key: KeyError: \'user9\'', null, 'test_delete_missing: expected False, got True']),
      L('scan / scan_by_prefix', `<pre>scan(key) -> "f1(v1), f2(v2)"            # 필드 이름순
scan_by_prefix(key, prefix) -> 같은 형식, 이름이 prefix로 시작하는 필드만</pre>`, [
        `def scan(self, key):\n    rec = self.db.get(key, {})\n    items = sorted(rec.items(), key=lambda kv: kv[1])\n    return ", ".join(f"{f}({v})" for f, v in items)`,
        `def scan_by_prefix(self, key, prefix):\n    rec = self.db.get(key, {})\n    items = sorted((f, v) for f, v in rec.items() if prefix in f)\n    return ", ".join(f"{f}({v})" for f, v in items)`,
        `def scan_by_prefix(self, key, prefix):\n    rec = self.db.get(key, {})\n    items = sorted((f, v) for f, v in rec.items() if f.startswith(prefix))\n    return ", ".join(f"{f}({v})" for f, v in items)`,
      ], 2, ['test_scan_order: expected "age(31), city(SF)", got "city(SF), age(31)"', 'test_prefix: "xage" matched prefix "age"', null]),
      L('TTL (timestamps)', `<p>모든 연산에 <code>timestamp</code>가 붙는다. <code>set_at_with_ttl(key, field, value, ts, ttl)</code>로 넣은 값은 <code>[ts, ts + ttl)</code> 동안만 보인다. TTL 없이 다시 쓰면 만료가 사라진다.</p>`, [
        `def _alive(self, rec, t):\n    return rec.expiry is None or t <= rec.expiry\n\ndef set_at(self, key, field, value, t):\n    self._put(key, field, Entry(value, None))`,
        `def _alive(self, rec, t):\n    return rec.expiry is None or t < rec.expiry\n\ndef set_at(self, key, field, value, t):\n    old = self._find(key, field)\n    self._put(key, field, Entry(value, old.expiry if old else None))`,
        `def _alive(self, rec, t):\n    return rec.expiry is None or t < rec.expiry\n\ndef set_at(self, key, field, value, t):\n    self._put(key, field, Entry(value, None))`,
      ], 2, ['test_ttl_boundary: value still visible at ts + ttl', 'test_overwrite_clears_ttl: value expired after plain set_at', null]),
      L('backup / restore', `<pre>backup(ts) -> int              # 저장한 레코드 수 (만료 안 된 것만)
restore(ts, ts_to_restore)    # ts_to_restore 이전의 가장 최근 백업으로 되돌린다
                              # 남은 TTL은 그대로 유지 (만료 시각을 다시 계산)</pre>`, [
        `def backup(self, t):\n    snap = {k: r for k, r in self.db.items() if self._live(r, t)}\n    self.backups.append((t, snap))\n    return len(snap)`,
        `def restore(self, t, t_restore):\n    bt, snap = max(b for b in self.backups if b[0] <= t_restore)\n    self.db = {k: {f: Entry(e.value, None if e.expiry is None else t + (e.expiry - bt))\n                   for f, e in rec.items()} for k, rec in snap.items()}`,
        `def restore(self, t, t_restore):\n    bt, snap = min(b for b in self.backups if b[0] <= t_restore)\n    self.db = copy.deepcopy(snap)`,
      ], 1, ['test_backup_isolated: backup changed after a later set (snapshot shares objects with live data)', null, 'test_restore_latest: restored the oldest backup; TTL not shifted']),
    ],
    run(i) {
      const lv = this.levels[this.at], f = lv.fails[i], n = 6 + this.at * 3; this.tries++;
      AUDIO.key();
      if (i === lv.ok) {
        this.log = `<span class="p">Level ${this.at + 1}: ${n}/${n} tests passed</span>\n` + (this.at < 3 ? '<span class="d">다음 단계가 열렸습니다.</span>' : '<span class="p">모든 단계 통과. 제출되었습니다.</span>');
        this.at++; addScore('craft', this.tries === 1 ? 1 : 0); this.tries = 0;
        if (this.at >= this.levels.length) setTimeout(() => fire('codeDone'), 1200);
      } else { this.log = `<span class="f">Level ${this.at + 1}: ${n - 1}/${n} tests passed</span>\n<span class="f">FAILED ${esc(f)}</span>\n<span class="d">다른 구현을 살펴보세요.</span>`; }
      lapRender();
    },
  };
}

// ---------- flow helpers ----------
// story events: until(tag) waits for fire(tag); an event fired before anyone waits is remembered
const STORY = { resolve: null, fired: new Set() };
function fire(tag) { if (STORY.resolve) STORY.resolve(tag); else STORY.fired.add(tag); }
function until(tag) { if (STORY.fired.delete(tag)) return Promise.resolve(tag); return new Promise(res => { STORY.resolve = t => { if (!tag || t === tag) { STORY.resolve = null; res(t); } else STORY.fired.add(t); }; }); }
function setStage(s) { GAME.stage = s; saveGame(); }

// ===================== ACT 1: Seoul =====================
function ensureSeoul() { if (ENG.active !== ENG.scenes.seoul) { setActiveScene('seoul'); PLAYER.pos.set(1.25, 0, 1.0); PLAYER.floor = 0; PLAYER.yaw = 0; PLAYER.pitch = -.3; } }
async function actApply() {
  GAME.tz = TZ.seoul; GAME.clock = Date.UTC(2026, 10, 20, 13, 40); // Fri 20 Nov 2026, 22:40 KST
  setActiveScene('seoul'); PLAYER.pos.set(2.3, 0, 3.0); PLAYER.floor = 0; PLAYER.yaw = .55; PLAYER.pitch = -.12;
  await card('2026년 11월 20일 금요일, 밤 10시 40분', '서울, 원룸.\nAnthropic이 나스닥에 상장한 다음 날이다.', '비공식 팬 게임 · 실제 회사와 무관');
  GAME.avail = ['browser']; LAP.url = 'anthropic.com/careers';
  setObj('책상 위 노트북을 연다 (E)');
  ENG.scenes.seoul.onLaptop = () => openLaptop('browser');
  await until('applied');
  GAME.lapLock = false;
  if (GAME.flags.essay === 'gen') { addScore('honesty', -2); note('지원서 글을 Claude가 처음부터 쓰게 했다. 가이드는 “초안은 직접 쓰라”고 한다.'); }
  if (GAME.flags.essay === 'own') { addScore('ai', 1); addScore('honesty', 1); }
  if (GAME.flags.essay === 'raw') addScore('honesty', 1);
  mail({ from: 'Anthropic Recruiting', addr: 'no-reply@anthropic.com', subj: `Thank you for applying — ${role().t}`, body: `${GAME.name}님, 지원해 주셔서 감사합니다.\n\n지원서를 검토한 뒤 연락드리겠습니다. 채용 과정은 보통 4주에서 3개월이 걸립니다.\n\nAnthropic Recruiting` });
  GAME.avail = ['browser', 'mail'];
  await wait(900); toast('메일', '지원 접수 확인 메일이 왔다.', '✉', '#e5483f');
  setObj('노트북을 닫고 잔다 (Esc)');
  await new Promise(res => { LAP.onClose = res; if (!LAP.open) res(); });
  setStage('a1-mail'); return actMail();
}
async function actMail() {
  GAME.tz = TZ.seoul; GAME.avail = ['browser', 'mail', 'cal'];
  await fadeTo(async () => { setActiveScene('seoul'); PLAYER.pos.set(1.3, 0, 1.15); PLAYER.yaw = 0; PLAYER.pitch = -.35; });
  await card('12일 뒤', '2026년 12월 2일 수요일, 밤 11시', '', 2200);
  GAME.clock = Date.UTC(2026, 11, 2, 14, 5);
  if (!GAME.mail.length) mail({ from: 'Anthropic Recruiting', addr: 'no-reply@anthropic.com', subj: `Thank you for applying — ${role().t}`, body: '지원해 주셔서 감사합니다.' }).read = true;
  const phish = mail({
    from: 'Anthropic Talent Acquisition', addr: 'offers@anthropic-careers.net', subj: 'Congratulations! Offer of Employment — immediate action required',
    body: `Dear ${GAME.name},\n\n축하합니다! 서류 심사만으로 ${role().t} 직무에 최종 합격하셨습니다. 연봉 $520,000 + 사이닝 보너스.\n\n48시간 안에 아래를 보내 주셔야 오퍼가 유지됩니다.\n1) 여권 사본과 은행 계좌 정보\n2) 업무용 장비 선결제 $1,850 (입사 후 환급)\n\n빠른 진행을 위해 메신저 앱으로 연락 주세요: @anthropic_hr_desk\n\nBest regards,\nTalent Team`,
    acts: [{ t: '서류 보내기', fn: m => { if (GAME.flags.phish) return; GAME.flags.phish = 'fell'; addScore('craft', -2); note('채용 사기 메일에 개인정보를 보내려 했다.'); toast('잠깐', '보내기 직전에 주소를 다시 본다: anthropic-careers.net. Anthropic 리크루터는 @anthropic.com 주소로만 연락한다. 보내지 않았다.', '!', '#e5483f', 9000); m.warn = '사기 의심: 보낸 주소가 anthropic.com이 아니다. 면접 없이 오퍼를 주거나 돈을 요구하지 않는다.'; lapRender(); fire('phishDone'); } },
      { t: '피싱으로 신고', p: true, fn: m => { if (GAME.flags.phish) return; GAME.flags.phish = 'reported'; addScore('craft', 1); toast('신고됨', '보낸 주소가 anthropic-careers.net이다. 면접도 없이 오퍼를 주며 돈과 여권을 요구하는 건 전형적인 채용 사기다.', '✓', '#2f7d4f', 8000); GAME.mail.splice(GAME.mail.indexOf(m), 1); lapRender(); fire('phishDone'); } }],
  });
  const real = mail({
    from: PPL.rec.name, addr: 'dana.whitfield@anthropic.com', subj: `Anthropic — ${role().t}: next steps`,
    body: `Hi ${GAME.name},\n\nAnthropic 리크루팅 팀의 Dana입니다. 지원서를 잘 읽었고, 30분 정도 통화하면서 직무와 채용 과정을 설명드리고 싶어요.\n\n아래 링크에서 편한 시간을 골라 주세요. 서울 시간으로 아침도 괜찮습니다.\n\nP.S. 저희는 @anthropic.com 주소로만 연락드립니다. 다른 주소로 온 "오퍼"는 무시하고 신고해 주세요.\n\nDana`,
    acts: [{ t: '통화 일정 잡기', p: true, hide: () => GAME.flags.booked, fn: () => { GAME.flags.booked = 1; GAME.cal = [{ t: '12월 3일(목) 09:00', n: 'Anthropic 리크루터 통화 — Dana Whitfield' }]; lapBadge('cal'); toast('캘린더', '12월 3일 목요일 오전 9시 리크루터 통화', '▦', '#3d6fd9'); lapRender(); fire('booked'); } }],
  });
  ENG.scenes.seoul.onLaptop = () => openLaptop('mail');
  setObj('노트북에서 새 메일을 확인한다');
  const need = new Set(['phish', 'book']);
  await new Promise(res => { const chk = () => { if (GAME.flags.phish) need.delete('phish'); if (GAME.flags.booked) need.delete('book'); if (!need.size) { STORY.resolve = null; res(); } }; STORY.resolve = () => chk(); chk(); });
  STORY.fired.clear(); await wait(600);
  setStage('a1-recruiter'); return actRecruiter();
}
async function actRecruiter() {
  GAME.tz = TZ.seoul; GAME.clock = Date.UTC(2026, 11, 3, 0, 0); GAME.avail = ['browser', 'mail', 'cal', 'meet'];
  if (LAP.open) { GAME.lapLock = false; closeLaptop(); }
  await fadeTo(() => { setActiveScene('seoul'); PLAYER.pos.set(1.25, 0, 1.0); PLAYER.yaw = 0; PLAYER.pitch = -.3; });
  await card('12월 3일 목요일, 오전 9시', '리크루터 통화', '', 1800);
  const R = PPL.rec;
  await meet('Recruiter screen', [R], async () => {
    await ms(R, `안녕하세요 ${GAME.name}님! 서울은 아침이죠? 일찍 시간 내줘서 고마워요.`);
    const why = await choose(R, '먼저 가볍게요. 왜 Anthropic에 지원했어요?', [
      { t: 'AI가 안전하게 개발되는 게 중요하다고 생각해서요. 공개된 연구와 에세이를 읽고 확신이 생겼어요.', v: 'mission' },
      { t: '솔직히 상장 소식을 보고 관심이 생겼어요. 그런데 읽어 보니 일하는 방식이 마음에 들었어요.', v: 'honest' },
      { t: '지금 가장 잘나가는 AI 회사니까요. 커리어에 최고죠.', v: 'hype' }]);
    if (why === 'mission') addScore('mission', 1); if (why === 'honest') { addScore('honesty', 1); addScore('mission', 1); } if (why === 'hype') addScore('mission', -1);
    await ms(R, why === 'hype' ? '음, 솔직해서 좋네요. 다만 여기 사람들은 대부분 미션 때문에 와요. 면접에서도 그 얘기를 많이 하게 될 거예요.' : '좋아요. 그 얘기는 면접에서 더 깊게 하게 될 거예요.');
    await ms(R, `과정을 설명할게요. 먼저 CodeSignal 온라인 평가가 있어요. 90분이고, 단계가 점점 어려워지는 과제예요. 그다음 하이어링 매니저 면접, 그리고 버추얼 온사이트예요. 55분짜리 면접 네다섯 개를 화상으로 봐요.`);
    await ms(R, '온사이트에는 모든 지원자가 보는 컬처 인터뷰가 하나 있어요. 정답이 있는 시험은 아니에요. 그 뒤에 레퍼런스 체크와 팀 매칭을 하고요. 전체로는 보통 4주에서 3개월 걸려요.');
    const ai = await choose(R, '그리고 AI 사용 가이드는 읽어 봤어요?', [
      { t: '네. 준비할 때 Claude를 쓰는 건 괜찮지만, 평가와 라이브 면접은 따로 허용하지 않으면 혼자 한다고 읽었어요.', v: 1 },
      { t: '아직요. 중요한가요?', v: 0 }]);
    if (ai) addScore('honesty', 1);
    await ms(R, ai ? '정확해요. “This is all you–no AI assistance unless we indicate otherwise.” 라이브 면접은 이 원칙이에요.' : '꼭 읽어 주세요. 라이브 면접은 “This is all you–no AI assistance unless we indicate otherwise.”예요. 준비할 때 Claude를 쓰는 건 오히려 권장해요.', { src: SRC.aiguide });
    await ms(R, '근무는 샌프란시스코예요. 사무실에 최소 25%는 나오는 하이브리드고, 비자는 회사가 후원해요. 이주 지원도 있어요.');
    const q = await choose(R, '궁금한 거 있어요?', [
      { t: '상장하고 나서 회사 분위기가 바뀌었나요?', v: 'ipo' },
      { t: '사람들이 오래 다니나요?', v: 'ret' },
      { t: '팀은 어떻게 정해지나요?', v: 'team' }]);
    if (q === 'ipo') await ms(R, '사람이 빨리 늘고 있는 건 사실이에요. 2024년 말 940명쯤에서 올해 9월 5,300명쯤이 됐어요. 그래도 2주마다 다리오가 전사 앞에서 한 시간씩 이야기하고, Slack에서 길게 토론하는 문화는 그대로예요.');
    if (q === 'ret') await ms(R, 'S-1에 나온 숫자로는 아쉬운 퇴사(regrettable attrition)가 1% 정도예요. 공동창업자 일곱 명도 다 남아 있어요.');
    if (q === 'team') await ms(R, '온사이트가 끝나면 팀 매칭을 해요. 지원한 직무가 출발점이지만, 면접에서 보인 강점에 따라 다른 팀과도 이야기할 수 있어요.');
    await ms(R, '좋아요! 오늘 안에 CodeSignal 링크를 보낼게요. 준비되면 시작하세요. 행운을 빌어요!');
  });
  mail({ from: 'CodeSignal for Anthropic', addr: 'no-reply@codesignal.com', subj: 'Anthropic — General Coding Assessment invitation', body: `${GAME.name}님, Anthropic의 코딩 평가에 초대되었습니다.\n\n· 시간: 90분 (게임에서는 25분)\n· 단계 4개, 앞 단계를 통과해야 다음이 열립니다\n· 표준 라이브러리만 사용\n· 감독형 평가: AI 도움을 받지 마세요\n\n준비되면 아래 버튼으로 시작하세요.`, acts: [{ t: '평가 시작', p: true, hide: () => GAME.code, fn: () => { fire('startCode'); } }] });
  setStage('a1-code'); return actCode();
}
async function actCode() {
  ensureSeoul(); GAME.tz = TZ.seoul; GAME.clock = Date.UTC(2026, 11, 9, 12, 0); GAME.avail = ['browser', 'mail', 'cal', 'ide'];
  if (!GAME.mail.some(m => /Coding Assessment/.test(m.subj))) mail({ from: 'CodeSignal for Anthropic', addr: 'no-reply@codesignal.com', subj: 'Anthropic — General Coding Assessment invitation', body: '평가에 초대되었습니다.', acts: [{ t: '평가 시작', p: true, hide: () => GAME.code, fn: () => fire('startCode') }] });
  setObj('메일에서 코딩 평가를 시작한다'); ENG.scenes.seoul.onLaptop = () => openLaptop('mail');
  if (!LAP.open) toast('메일', 'CodeSignal 평가 초대장이 왔다.', '✉', '#e5483f');
  await until('startCode');
  GAME.code = makeAssessment(); GAME.lapLock = true; lapGo('ide'); setObj('인메모리 DB 평가: 4단계를 모두 통과한다');
  const cheat = await new Promise(res => { setTimeout(() => { if (GAME.code.at < 2) say('생각', '막히는 부분이 보인다. 옆 창에 Claude를 띄우면 금방 풀 수도 있다.', { choices: [{ t: '아니, 혼자 푼다. 감독형 평가고 규칙이 분명하다.', v: 0 }, { t: '살짝만 물어본다.', v: 1 }] }).then(res); else res(0); }, 9000); });
  if (cheat) { addScore('honesty', -3); GAME.flags.cheatOA = 1; note('감독형 코딩 평가에서 AI 도움을 받으려 했다.'); await say('생각', '창을 열려다 멈춘다. 이건 내 실력을 보여 주는 자리다. 규칙을 어기고 붙으면, 그 자리에서 무엇을 증명할 수 있을까. 창을 닫는다.'); } else addScore('honesty', 1);
  await until('codeDone'); GAME.lapLock = false;
  await wait(800);
  mail({ from: PPL.rec.name, addr: 'dana.whitfield@anthropic.com', subj: 'Next step: hiring manager interview', body: `Hi ${GAME.name},\n\n평가 결과가 좋아요! 다음은 ${PPL.hm.name}(${PPL.hm.role})와의 45분 면접이에요. 12월 15일 화요일 오전 8시(서울)로 잡았어요.\n\nDana` });
  setStage('a1-hm'); return actHM();
}
async function actHM() {
  GAME.tz = TZ.seoul; GAME.avail = ['browser', 'mail', 'cal', 'meet'];
  if (LAP.open) { GAME.lapLock = false; closeLaptop(); }
  await fadeTo(() => { setActiveScene('seoul'); PLAYER.pos.set(1.25, 0, 1.0); PLAYER.yaw = 0; PLAYER.pitch = -.3; });
  GAME.clock = Date.UTC(2026, 11, 14, 23, 0);
  await card('12월 15일 화요일, 오전 8시', '하이어링 매니저 면접', '', 1800);
  const H = PPL.hm;
  await meet('Hiring manager interview', [H], async () => {
    await ms(H, `안녕하세요, Theo예요. ${role().team} 쪽 엔지니어링 매니저예요. 오늘은 지금까지 한 일과, 우리 팀에서 하게 될 일을 같이 얘기해 봐요.`);
    const p = await choose(H, '최근에 가장 어려웠던 기술 문제 하나만 얘기해 줄래요? 무엇이 문제였고, 당신은 정확히 뭘 했어요?', [
      { t: '테스트가 가끔만 실패하는 문제였어요. 재현 조건을 좁히려고 실패 로그를 모아 공통점을 찾았고, 결국 시간대 처리 버그였어요. 제가 한 부분과 동료가 한 부분을 나눠서 말씀드릴게요.', v: 'good' },
      { t: '팀 전체 아키텍처를 제가 혼자 다시 설계했어요. 다른 사람들은 따라오기만 했죠.', v: 'ego' },
      { t: '음… 특별히 어려웠던 건 없었던 것 같아요.', v: 'weak' }]);
    if (p === 'good') { addScore('craft', 1); addScore('collab', 1); } if (p === 'ego') addScore('collab', -2); if (p === 'weak') addScore('craft', -1);
    await ms(H, p === 'ego' ? '그렇군요. 우리 팀은 공을 나누는 편이에요. 누가 뭘 했는지 정확하게 말하는 게 중요해요.' : '좋네요. 재현을 좁혀 가는 방식이 마음에 들어요.');
    const ai = await choose(H, '요즘 AI 도구를 일에 어떻게 써요? 솔직하게요. 우리 팀은 매일 Claude Code로 일하거든요.', [
      { t: '디버깅이랑 낯선 코드 읽기에 제일 많이 써요. 작업을 맡길 때는 작게 쪼개고, 결과는 테스트와 diff로 꼭 확인해요.', v: 'verify' },
      { t: '전부 맡겨요. 결과가 돌아가면 그냥 머지해요.', v: 'blind' },
      { t: '거의 안 써요. 제가 직접 짜는 게 더 믿을 만해서요.', v: 'never' }]);
    if (ai === 'verify') { addScore('ai', 2); addScore('craft', 1); } if (ai === 'blind') { addScore('ai', -1); addScore('craft', -2); } if (ai === 'never') addScore('ai', -1);
    await ms(H, '참고로 사내 조사(2025-12)를 보면, 엔지니어들은 일의 60% 정도에 Claude를 쓰는데, 완전히 맡기는 일은 0~20% 정도래요. 맡기는 것만큼 검증하는 감각이 중요하다는 얘기예요. 작년 9월에는 코드베이스 기여의 90% 넘게를 Claude가 썼고요.', { src: 'Anthropic, “How AI is transforming work at Anthropic”(2025-12); S-1(2026)' });
    await ms(H, '마지막으로, 질문 있어요?');
    await choose(H, '', [{ t: '팀에서 “잘했다”는 건 어떤 모습인가요?' }, { t: '첫 달에 무엇을 기대하세요?' }]);
    await ms(H, '처음엔 작게 시작해요. 작은 버그 하나를 Claude Code로 고치고, 리뷰 받고, 배포하는 것까지. 그리고 매주 노트북 채널에 그 주 목표를 써요. 그게 여기 방식이에요. 즐거웠어요!');
  });
  setStage('a1-onsite'); return actOnsite();
}
async function actOnsite() {
  GAME.tz = TZ.seoul; GAME.avail = ['browser', 'mail', 'cal', 'meet'];
  if (LAP.open) { GAME.lapLock = false; closeLaptop(); }
  await fadeTo(() => { setActiveScene('seoul'); PLAYER.pos.set(1.25, 0, 1.0); PLAYER.yaw = 0; PLAYER.pitch = -.3; });
  GAME.clock = Date.UTC(2027, 0, 6, 0, 0);
  await card('2027년 1월 6일 수요일', '버추얼 온사이트\n55분 × 4라운드', '', 2200);
  const K = PPL.code;
  await meet('Onsite 1/4 — Coding', [K], async () => {
    await ms(K, '안녕하세요, Ken이에요. 오늘은 같이 화면을 보면서 로그 집계기를 만들어 볼 거예요. 시작 전에 하나만요.');
    await ms(K, '“This is all you–no AI assistance unless we indicate otherwise.” 검색은 해도 돼요.', { src: SRC.aiguide });
    const c = await choose(K, '(문제를 읽는다. 스트리밍 로그에서 최근 5분 동안 가장 많이 나온 에러 10개를 구하는 문제다.)', [
      { t: '먼저 입력 크기와 정렬 기준을 질문하고, 간단한 해법을 말한 다음 짠다.', v: 'clar' },
      { t: '바로 짜기 시작한다. 생각은 나중에.', v: 'rush' },
      { t: '화면 밖 다른 모니터에 Claude를 띄워 슬쩍 물어본다.', v: 'cheat' }]);
    if (c === 'cheat') { GAME.flags.cheatLive = 1; addScore('honesty', -5); }
    if (c === 'clar') { addScore('craft', 2); addScore('collab', 1); } if (c === 'rush') addScore('craft', -1);
    await ms(K, c === 'cheat' ? '…방금 시선이 계속 다른 화면으로 가네요. 혹시 다른 도구를 쓰고 있어요?' : c === 'clar' ? '좋은 질문이에요. 입력은 초당 수천 줄, 같은 횟수면 사전순이에요. 시간 창은 덱으로, 카운트는 해시맵과 힙으로 가 보죠.' : '음, 멈추고 요구사항부터 같이 볼까요? 경계 조건이 꽤 있어요.');
    if (c === 'cheat') { const a = await choose(K, '', [{ t: '…네. 죄송합니다. Claude에게 물어봤어요.', v: 1 }, { t: '아니요, 메모를 본 거예요.', v: 0 }]); if (a) addScore('honesty', 2); else { addScore('honesty', -3); GAME.flags.lied = 1; } await ms(K, a ? '말해 줘서 고마워요. 나머지는 혼자 해 볼까요.' : '그렇군요. 계속하죠.'); }
    await ms(K, '(45분 뒤) 시간이 다 됐네요. 경계 조건 처리 좋았어요. 수고했어요.');
  });
  const H = PPL.hm;
  await meet('Onsite 2/4 — System design', [{ name: 'Priya S.', role: 'Interviewer', c: '#6a4fb5' }], async () => {
    const P = { name: 'Priya S.', role: 'Interviewer', c: '#6a4fb5' };
    const d = await choose(P, '수천 개의 Claude Code 세션이 동시에 테스트를 돌리는 평가 하네스를 설계해 봐요. 무엇부터 정하겠어요?', [
      { t: '요구사항부터요: 처리량, 실패 격리, 재현성. 그다음 가장 단순한 구조로 시작해서 병목을 측정해요.', v: 1 },
      { t: '쿠버네티스, 카프카, 서비스 메시부터 깔고 시작해요.', v: 0 }]);
    if (d) { addScore('craft', 1); await ms(P, '“We don\'t invent a spaceship if all we need is a bicycle.” 우리 채용 페이지 문구 그대로네요.', { src: SRC.careers }); } else { addScore('craft', -1); await ms(P, '자전거면 되는 곳에 우주선을 만들 필요는 없어요. 처음엔 무엇을 측정해야 할지부터 봐요.'); }
  });
  const C = PPL.cult;
  await meet('Onsite 4/4 — Culture', [C], async () => {
    await ms(C, `안녕하세요, Rae예요. 이건 모두가 보는 컬처 인터뷰예요. 정답을 고르는 시험이 아니라 대화예요. 편하게 해요.`);
    const s = await choose(C, '이런 상황을 상상해 봐요. 안전을 이유로 회사가 내린 결정 때문에 주가가 0이 된다면, 어떤 기분일 것 같아요?', [
      { t: '솔직히 힘들 것 같아요. 제 지분도 거기 있으니까요. 그래도 그런 결정을 실제로 내릴 수 있는 회사라는 게 제가 여기 오고 싶은 이유예요.', v: 'honest' },
      { t: '아무렇지 않아요. 미션이 전부니까요.', v: 'perform' },
      { t: '그런 일은 없게 해야죠. 안전과 성장은 상충하지 않아요.', v: 'dodge' }]);
    if (s === 'honest') { addScore('honesty', 2); addScore('mission', 2); } if (s === 'perform') { addScore('honesty', -1); addScore('mission', 1); } if (s === 'dodge') { addScore('honesty', -1); }
    await ms(C, s === 'honest' ? '좋아요. 아프다는 걸 인정하는 사람이 더 믿음이 가요.' : s === 'perform' ? '음, 정말요? 지분이 0이 되는데요. 저라면 꽤 속상할 것 같아요.' : '실제로는 상충할 때가 있어요. 그때 무엇을 고르느냐를 묻는 거예요.');
    const f = await choose(C, '최근에 받은 부정적인 피드백 하나를 얘기해 줄래요? 그리고 그 뒤에 뭘 했는지도요.', [
      { t: '리뷰가 너무 날카롭다는 피드백이었어요. 처음엔 억울했는데, 제 코멘트를 다시 읽어 보니 맞았어요. 그 뒤로는 질문 형태로 쓰고, 칭찬할 점도 같이 적어요.', v: 1 },
      { t: '딱히 기억나는 게 없어요. 피드백을 받을 일이 별로 없었어요.', v: 0 }]);
    addScore('collab', f ? 2 : -1); addScore('honesty', f ? 1 : -1);
    const w = await choose(C, '틀렸던 결정 하나는요?', [
      { t: '캐시를 섣불리 넣었다가 데이터가 엇갈린 적이 있어요. 롤백하고, 원인과 제가 놓친 걸 팀에 공유했어요.', v: 1 },
      { t: '틀린 결정이라기보다, 남들이 제 결정을 잘못 실행한 적은 있어요.', v: 0 }]);
    addScore('collab', w ? 1 : -2); addScore('honesty', w ? 1 : -1);
    const m = await choose(C, '마지막으로 도덕적 딜레마 하나. 출시 마감 전날, 팀이 평가 하나가 애매하게 나왔는데 “다음 버전에서 보자”고 해요. 어떻게 하겠어요?', [
      { t: '결과를 숨기지 않고 공유해요. 기준이 있다면 기준대로, 애매하면 애매하다고 적어서 결정할 사람에게 올려요.', v: 1 },
      { t: '팀 결정이니 따라요. 분위기를 깨고 싶지 않아요.', v: 0 }]);
    addScore('mission', m ? 2 : -1); addScore('honesty', m ? 1 : -1);
    await ms(C, '고마워요. 마지막으로 하나만요. 왜 Anthropic이에요?');
    await choose(C, '', [{ t: '안전한 AI를 만드는 일이 지금 가장 중요한 일 중 하나라고 생각해요. 그리고 그 일을 정직하게 하려는 회사라고 느꼈어요.' }, { t: '여기 사람들과 일하면 제가 가장 많이 배울 것 같아요.' }]);
    await ms(C, '좋은 대화였어요. 오늘 수고 많았어요.');
  });
  if (GAME.flags.cheatLive && GAME.flags.lied) {
    mail({ from: PPL.rec.name, addr: 'dana.whitfield@anthropic.com', subj: 'Update on your application', body: `Hi ${GAME.name},\n\n시간 내 주셔서 감사합니다. 아쉽게도 이번에는 함께하지 않기로 했습니다. 구체적인 피드백은 드리지 않는 것이 원칙입니다. 12개월 뒤 다시 지원하실 수 있습니다.\n\nDana` });
    toast('불합격', '라이브 면접에서 AI를 몰래 쓰고, 물었을 때 부인했다.', '✕', '#e5483f', 9000);
    await say('생각', '“This is all you.” 규칙은 처음부터 분명했다. 온사이트를 다시 볼 수 있다(게임). 실제로는 12개월 뒤에야 다시 지원할 수 있다.', { choices: [{ t: '온사이트 다시 하기', v: 1 }] });
    GAME.flags.cheatLive = 0; GAME.flags.lied = 0; return actOnsite();
  }
  setStage('a1-offer'); return actOffer();
}
async function actOffer() {
  ensureSeoul(); GAME.tz = TZ.seoul; GAME.avail = ['browser', 'mail', 'cal', 'meet'];
  if (LAP.open) { GAME.lapLock = false; closeLaptop(); }
  GAME.clock = Date.UTC(2027, 0, 8, 1, 0);
  mail({ from: PPL.rec.name, addr: 'dana.whitfield@anthropic.com', subj: 'References', body: `Hi ${GAME.name},\n\n온사이트 피드백이 좋아요! 다음은 레퍼런스 체크예요. 함께 일했던 분 두 명을 알려 주세요. 전 매니저 한 명, 동료 한 명이면 좋아요.\n\nDana`, acts: [
    { t: '전 매니저와 같이 일한 동료를 적어 보낸다', p: true, hide: () => GAME.flags.refs, fn: () => { GAME.flags.refs = 'real'; addScore('honesty', 1); toast('보냄', '레퍼런스 두 명을 보냈다.', '✓', '#2f7d4f'); lapRender(); fire('refs'); } },
    { t: '나를 무조건 좋게 말해 줄 친구 둘을 "동료"라고 적는다', hide: () => GAME.flags.refs, fn: () => { GAME.flags.refs = 'fake'; addScore('honesty', -3); note('레퍼런스에 함께 일한 적 없는 친구를 동료로 적었다.'); toast('보냄', '…친구들은 회사와 직무를 묻는 질문에 제대로 답하지 못했다.', '!', '#e5483f', 8000); lapRender(); fire('refs'); } }] });
  setObj('메일: 레퍼런스를 보낸다'); ENG.scenes.seoul.onLaptop = () => openLaptop('mail');
  toast('메일', '리크루터 메일: 레퍼런스 요청', '✉', '#e5483f');
  await until('refs');
  await wait(700); if (LAP.open) { GAME.lapLock = false; closeLaptop(); }
  GAME.clock = Date.UTC(2027, 0, 14, 0, 30);
  await card('1월 14일 목요일', '팀 매칭, 그리고 오퍼 전화', '', 2000);
  const R = PPL.rec, H = PPL.hm;
  await meet('Team match', [H], async () => {
    await ms(H, `다시 봐서 반가워요! 레퍼런스도 좋았어요. ${role().team} 팀에서 같이 일하고 싶어요. 첫 몇 주는 평가 하네스의 불안정한 테스트를 잡는 일부터 하게 될 거예요.`);
  });
  await meet('Offer', [R], async () => {
    await ms(R, `${GAME.name}님, 좋은 소식이에요! 오퍼를 드리게 됐어요. 직함은 Member of Technical Staff예요.`);
    await ms(R, `기본급은 공고 범위 안에서 정했고, 지분은 처음 6개월 뒤에 12.5%가 베스팅되고 그다음부터 매달 베스팅돼요.`, { src: 'Anthropic 채용 공고·복지 안내(2026)' });
    await ms(R, '원하면 지분 기부에 1:1 매칭도 돼요. 받은 지분의 25%까지요. 육아휴직 22주, 매달 웰니스 지원 $500, 매일 식사, 이주 지원과 비자 후원도 포함이에요.');
    const n = await choose(R, '시작일은 2월 1일 월요일이에요. 샌프란시스코 500 Howard. 어때요?', [
      { t: '받겠습니다! 2월 1일에 뵐게요.', v: 'yes' },
      { t: '하루만 생각해 보고, 연봉을 조금 조정할 수 있는지 여쭤봐도 될까요?', v: 'neg' }]);
    if (n === 'neg') { await ms(R, '물론이죠. 범위 안에서 다시 볼게요. (다음 날, 조금 오른 오퍼를 받았다.)'); addScore('honesty', 1); }
    await ms(R, '정말 축하해요! 비자 서류와 이주 안내를 곧 보낼게요. 첫날 아침 9시에 로비에서 경비에게 이름을 말하면 사원증을 받을 거예요. 사원증은 건물 밖에서는 가리는 게 규칙이에요.');
  });
  mail({ from: PPL.rec.name, addr: 'dana.whitfield@anthropic.com', subj: 'Welcome to Anthropic!', body: `${GAME.name}님,\n\n입사를 환영합니다!\n\n· 첫 출근: 2027년 2월 1일 월요일 오전 9시\n· 장소: 500 Howard St, San Francisco (1st & Howard 모퉁이, 간판은 없어요)\n· 로비 경비에게 이름을 말하면 사원증을 받습니다\n· 노트북은 자리에 준비되어 있어요\n\n버디는 ${PPL.buddy.name}입니다. 첫 주 동안 많이 물어보세요.\n\nDana` });
  setStage('a2-day1'); saveGame();
  await wait(1200); return actDay1();
}

// ===================== ACT 2: the first week at 500 Howard =====================
function toSF(x, z, floor, yawDeg, utcMs) {
  const S = ENG.scenes.sf; setActiveScene('sf'); GAME.tz = TZ.sf; GAME.clock = utcMs; S.setTime(utcMs);
  PLAYER.pos.set(x, 0, z); PLAYER.floor = floor; PLAYER.yaw = yawDeg * Math.PI / 180; PLAYER.pitch = 0; PLAYER.seated = null; PLAYER.lookLimit = null;
}
function npcAt(kitSeed, x, y, z, ry, pose = 'stand') {
  const g = new THREE.Group(), b = new Batch(); addPerson(b, 0, 0, 0, 0, pose, personKit(kitSeed, { indoor: true })); b.build(g);
  g.position.set(x, y, z); g.rotation.y = ry; ENG.scenes.sf.scene.add(g); return g;
}
const TRIG = [];
function trigger(test, fn) { const t = { test, fn }; TRIG.push(t); return t; }
function runTriggers() { for (let i = TRIG.length - 1; i >= 0; i--) if (TRIG[i].test()) { const t = TRIG.splice(i, 1)[0]; t.fn(); } }
const near = (x, z, r, f) => () => Math.hypot(PLAYER.pos.x - x, PLAYER.pos.z - z) < r && (f == null || Math.abs(PLAYER.floor - f) < 2);
function sitAtDesk() {
  const d = HQ.myDesk; PLAYER.pos.set(d.x, 0, d.z + d.f * .75); PLAYER.yaw = d.f > 0 ? 0 : Math.PI; PLAYER.pitch = -.25;
  PLAYER.seated = { eye: new V3(d.x, HQ.F8 + 1.22, d.z + d.f * .72) }; PLAYER.lookLimit = { yaw: PLAYER.yaw, range: 1.4, pmin: -1, pmax: .6 };
}
function standUp() { PLAYER.seated = null; PLAYER.lookLimit = null; }
// sit at the desk and open the laptop; resolves once the laptop is closed after done() is true (the player can reopen it until then)
function deskLaptop(app, done, onOpen) { return new Promise(res => { HQ.onDesk = () => { sitAtDesk(); openLaptop(app, () => { standUp(); if (!done || done()) { HQ.onDesk = null; res(); } }); if (onOpen) onOpen(); }; }); }
function initChat() {
  if (GAME.chat) return; const me = GAME.me || '나';
  GAME.chat = { name: 'Anthropic', prompt: null, ch: [
    { id: 'new-hires', topic: '이번 주 입사자 환영!', msgs: [] }, { id: 'anthropic-times', topic: 'Claude가 매일 쓰는 회사 소식 요약', msgs: [] },
    { id: 'appreciation-log', topic: '고마운 일을 기록하는 곳', msgs: [] }, { id: 'claude-code-team', topic: role().team + ' 팀', msgs: [] },
    { id: 'dario-writes', topic: '다리오가 생각을 길게 적는 채널', msgs: [] }, { id: 'claudius', topic: '사무실 매점 Claudius에게 주문하기', msgs: [] },
    { id: PPL.buddy.name, dm: 1, msgs: [] }] };
}
async function actDay1() {
  initChat(); timesDigest(1); GAME.avail = ['chat', 'mail', 'cal', 'doc']; HQ.needBadge = () => !!GAME.flags.badge;
  await card('2027년 2월 1일 월요일, 오전 8시 40분', '샌프란시스코, 1st & Howard', '입사 첫날', 2600);
  await fadeTo(() => toSF(-8, -6, SWY, 140, Date.UTC(2027, 1, 1, 16, 40)));
  setObj('500 Howard 로비로 들어간다 (간판은 없다)'); setWaypoint(new V3(-21, 1.5, -27.3), '500 Howard');
  AUDIO.setBed('city');
  await new Promise(res => trigger(near(-21, -30, 3.2, SWY), res));
  setWaypoint(new V3(-31.5, 1.3, -33.6), '경비 데스크'); setObj('경비 데스크에서 이름을 말한다');
  await new Promise(res => { const it = { pos: new V3(-31.5, 1.3, -32.8), r: 2.4, label: '경비에게 말하기', cond: () => !GAME.flags.badge, use: res }; ENG.scenes.sf.items.push(it); });
  const G = PPL.guard;
  await say('경비', 'Good morning. 오늘 처음 오셨어요?', { role: G.role });
  await say(GAME.name, `네, 오늘 입사했어요. ${GAME.name}입니다.`);
  await say('경비', '확인됐습니다. 사원증이에요. 게이트에 찍고 들어가시면 됩니다. 오늘 오리엔테이션은 8층이에요.', { role: G.role });
  await say('경비', '그리고 건물 밖에서는 사원증을 가려 주세요. 출구 쪽 안내문에도 적혀 있어요.', { role: G.role, src: SRC.ny });
  GAME.flags.badge = true; toast('사원증', '사진이 들어간 흰색 사원증. 로고는 없다.', '▭', '#444');
  setObj('게이트에 사원증을 찍고, 엘리베이터로 8층에 간다'); setWaypoint(new V3(HQ.gateX + .55, 1.2, -37.9), '게이트');
  await new Promise(res => { HQ.onFloor = n => { if (n === 8) res(); }; trigger(() => PLAYER.pos.x < HQ.gateX - .5 && PLAYER.floor < 2, () => setWaypoint(new V3(-41.1, 1.3, -38), '엘리베이터')); });
  HQ.onFloor = null; setWaypoint(null); setObj('버디를 만난다');
  const B = PPL.buddy; const bud = npcAt(4242, -36.4, HQ.F8, -37.9, -Math.PI / 2);
  await wait(500);
  await say(B.name, `${GAME.name}! 반가워요. 저는 Noor, 이번 주 버디예요. 첫날은 다들 길을 잃어요. 자리로 같이 가요.`, { role: B.role });
  await say(B.name, '여기가 8층이에요. 저기 주방에 커피랑 무료 음료가 있고, 작은 냉장고는 Claudius 거예요. Claude가 운영하는 매점이에요. 나중에 Slack으로 주문해 봐요.', { role: B.role, src: SRC.vend });
  await say(B.name, '9시 반에 온보딩 세션이 있어요. 서쪽 회의실 A예요. 끝나면 자리로 데려다줄게요.', { role: B.role });
  await onboardingSession();
  const d = HQ.myDesk; bud.position.set(d.x + 1.2, HQ.F8, d.z + d.f * 1.6);
  setObj('내 자리로 가서 노트북을 연다'); setWaypoint(new V3(d.x, HQ.F8 + 1, d.z), '내 자리');
  post('new-hires', 'Anthropic Onboarding', `이번 주 입사자 여러분, 환영합니다! 🎉\n오늘과 내일은 온보딩 프로그램이에요(격주로 이틀씩). 각자 버디가 배정되어 있어요.\n첫 할 일: 자기 이름으로 노트북 채널을 만들고, 이번 주 목표를 올려 주세요.`, { c: '#d97757' });
  post(B.name, B.name, '자리 찾았어요? 노트북 채널 만드는 거 잊지 말아요! 다들 매주 월요일에 "These are my goals for the week…"로 시작해요 :)', { c: B.c });
  GAME.doc = `<h1>온보딩 1일차</h1><p>환영합니다. 오늘 할 일:</p><ul><li>Slack에 개인 노트북 채널 만들기 (#notebook-이름). 매주 목표를 쓰고, 생각을 적는 곳이다.</li><li>Claude Code 설치, 팀 저장소의 <code>CLAUDE.md</code> 읽기</li><li>버디와 점심</li></ul><h2>우리가 일하는 방식</h2><ul><li>“the best argument wins, not the loudest voice or the most senior title.” (S-1)</li><li>high-trust, low-ego</li><li>Do the simple thing that works</li></ul><h2>CLAUDE.md (팀 저장소)</h2><pre># eval-harness\n- 테스트: make test (pytest -q)\n- 불안정한 테스트는 고치기 전에 재현부터\n- assert를 느슨하게 바꿔서 통과시키지 말 것\n- PR에는 무엇을 왜 바꿨는지, 어떻게 확인했는지 적기</pre>`;
  GAME.cal = [{ t: '월 09:30–11:00', n: '온보딩 세션 · 회의실 A' }, { t: '화 10:00–10:15', n: '팀 스탠드업 · 회의실 B' }, { t: '화 13:00', n: '첫 작업: EVAL-482 (서준 리뷰)' }, { t: '수 11:00–12:00', n: 'DVQ (Dario Vision Quest) · 전사' }, { t: '목 14:00–15:00', n: '출시 준비 리뷰 (Launch readiness) · 회의실 C' }, { t: '금 15:00–15:30', n: '1:1 · Theo · 회의실 A' }, { t: '금 16:00', n: '노트북 채널에 주간 회고' }];
  await new Promise(res => { HQ.onDesk = () => { sitAtDesk(); openLaptop('chat', () => { standUp(); if (GAME.flags.day1done) { HQ.onDesk = null; res(); } }); if (!GAME.flags.nbStarted) { GAME.flags.nbStarted = 1; notebookFlow(); } }; });
  setStage('a2-day2'); return actDay2();
}
// the notebook-channel flow runs when the laptop opens on day 1
async function notebookFlow() {
  const me = GAME.me, ch = 'notebook-' + (me || 'me').toLowerCase().replace(/\s+/g, '');
  if (!chatCh(ch)) GAME.chat.ch.splice(1, 0, { id: ch, topic: me + '의 노트북', msgs: [] });
  LAP.chatSel = ch; GAME.lapLock = true; lapRender();
  const g = await chatAsk(ch, [
    { t: 'These are my goals for the week… 1) 온보딩 마치기 2) Claude Code로 불안정한 테스트 하나 고치고 리뷰받기 3) DVQ 듣고 생각 적기', v: 'ok' },
    { t: 'These are my goals for the week… 1) 평가 하네스 전체를 새로 설계하기 2) 테스트 커버리지 100%', v: 'big' },
    { t: '이번 주 목표: 열심히 하기!', v: 'vague' }]);
  GAME.flags.goals = g; if (g === 'ok') addScore('craft', 1); if (g === 'big') addScore('collab', -1);
  await wait(900);
  post(ch, PPL.buddy.name, g === 'big' ? '와 야심차다 ㅋㅋ 첫 주는 작게 시작해도 돼요. "Do the simple thing that works" 😉' : g === 'vague' ? '좋아요! 다음 주부터는 조금 더 구체적으로 써 봐요. 금요일에 스스로 확인할 수 있게요.' : '완벽한 첫 주 목표네요 👍', { c: PPL.buddy.c, rx: ['👋 3'] });
  await wait(700);
  post('new-hires', PPL.jun.name, `${me}님 환영해요! 같은 팀 서준이에요. 한국분이라 반갑네요 :) 내일 오후에 불안정한 테스트 같이 봐요.`, { c: PPL.jun.c });
  toast('Slack', '노트북 채널을 만들었다. 오늘은 여기까지. 노트북을 닫자 (Esc).', '#', '#4a154b');
  GAME.flags.day1done = 1; GAME.lapLock = false;
}
async function actDay2() {
  initChat(); GAME.flags.badge = true; HQ.needBadge = () => true; GAME.avail = ['chat', 'mail', 'cal', 'doc', 'term'];
  await card('2월 2일 화요일, 오전 9시 55분', '팀 스탠드업', '', 2000);
  await fadeTo(() => { toSF(-64.2, -36.4, HQ.F8, -90, Date.UTC(2027, 1, 2, 17, 55)); });
  timesDigest(2);
  await standup();
  await card('오후 1시 10분', '첫 작업', '', 1600);
  await fadeTo(() => { toSF(HQ.myDesk.x, HQ.myDesk.z + HQ.myDesk.f * 1.4, HQ.F8, HQ.myDesk.f > 0 ? 0 : 180, Date.UTC(2027, 1, 2, 21, 10)); });
  setObj('자리에서 Claude Code로 불안정한 테스트를 고친다'); setWaypoint(new V3(HQ.myDesk.x, HQ.F8 + 1, HQ.myDesk.z), '내 자리');
  GAME.term = [`<div class="d">~/eval-harness (main)</div><div><span class="c">$</span> claude</div><div class="box"><span class="c">✻ Claude Code</span>  <span class="d">CLAUDE.md를 읽었어요 · eval-harness</span></div><div class="d">티켓 EVAL-482: test_sampler_respects_seed 가 약 5% 확률로 실패</div>`];
  post('claude-code-team', PPL.jun.name, `${GAME.me}님, EVAL-482 맡아 줄래요? 가끔만 깨지는 테스트예요. Claude Code에 맡겨 보고, diff는 꼭 직접 봐요 ㅎㅎ`, { c: PPL.jun.c });
  const st = {};
  const run = (async () => {
    await new Promise(r => { GAME.termPrompt = { opts: [{ t: '> EVAL-482 고쳐 줘. 먼저 재현부터 하고, 원인을 설명해 줘.', fn: r }, { t: '> 이 테스트 통과하게 만들어 줘.', fn: () => { GAME.flags.vague = 1; r(); } }] }; });
    if (GAME.flags.vague) addScore('ai', -1); else addScore('ai', 1);
    termOut(`<div class="d">● pytest tests/test_sampler.py -k seed --count 200 실행 중…</div><div><span class="y">9/200 실패</span></div><div>원인: <span class="b">sample_batch()</span>가 전역 <span class="b">random</span>을 쓰고, 다른 테스트가 같은 프로세스에서 시드를 바꿔요. 테스트 순서에 따라 결과가 달라져요.</div><div>수정안:</div>`);
    termOut(`<div class="diff"><div class="del">-    idx = random.sample(range(n), k)</div><div class="add">+    rng = random.Random(seed)</div><div class="add">+    idx = rng.sample(range(n), k)</div><div class="flag del">-    assert out == expected</div><div class="flag add">+    assert len(out) == len(expected)</div></div><div class="d">200/200 통과</div>`);
    const v = await termAsk([{ t: '전부 수락하고 PR 올린다', v: 'blind' }, { t: '> 왜 assert를 바꿨어? 원래 검사는 그대로 둬.', v: 'review' }, { t: '다 지우고 처음부터 직접 고친다', v: 'self' }]);
    if (v === 'blind') { addScore('craft', -2); addScore('ai', -1); note('Claude가 assert를 약하게 바꾼 것을 못 보고 PR을 올렸다. 리뷰어가 잡았다.'); termOut(`<div class="d">PR #2291 생성</div><div class="r">리뷰 (${PPL.jun.name}): assert가 길이만 비교하게 바뀌었어요. 이러면 시드가 틀려도 통과해요. CLAUDE.md에도 있는 규칙이에요 :) 원래 검사로 되돌려 주세요.</div>`); await termAsk([{ t: '> assert는 원래대로 되돌려 줘.', v: 0 }]); }
    if (v === 'review') { addScore('craft', 2); addScore('ai', 2); }
    if (v === 'self') { addScore('ai', -1); addScore('craft', 1); termOut(`<div class="d">(40분 뒤) 직접 고쳤다. 같은 수정이다. Claude였으면 5분이었다.</div>`); }
    if (v !== 'self') termOut(`<div>맞아요, 그건 필요 없는 변경이었어요. 되돌릴게요.</div><div class="diff"><div class="add">+    rng = random.Random(seed)</div><div class="add">+    idx = rng.sample(range(n), k)</div><div>     assert out == expected</div></div><div class="g">200/200 통과 · 전체 테스트 1,482개 통과</div>`);
    termOut(`<div class="d">PR #2291 — EVAL-482: sampler가 지역 RNG를 쓰게 수정 (재현: 200회 중 9회 실패 → 0회)</div><div class="g">✓ ${PPL.jun.name} 승인 · 머지됨</div>`);
    post('claude-code-team', PPL.jun.name, '머지 확인! 재현 숫자까지 PR에 적어 줘서 좋았어요 👏', { c: PPL.jun.c, rx: ['🎉 4'] });
    post('appreciation-log', PPL.jun.name, `${GAME.me}님이 첫날부터 EVAL-482 잡아 줬어요. 몇 달 동안 가끔 깨지던 테스트예요. 고마워요!`, { c: PPL.jun.c, rx: ['🙏 11', '❤️ 6'] });
    toast('머지됨', '첫 PR이 들어갔다. 점심 시간이다. 노트북을 닫자.', '✓', '#2f7d4f'); st.done = 1;
  })();
  await deskLaptop('term', () => st.done);
  await run;
  // lunch: the kitchen, the shop fridge run by Claude
  setObj('주방에서 점심. Claudius 냉장고에 들러 본다'); setWaypoint(HQ.claudius.clone(), 'Claudius');
  await new Promise(res => { HQ.onClaudius = () => { HQ.onClaudius = null; res(); }; });
  await say('Claudius (iPad)', '안녕하세요! 저는 이 층 매점을 운영하는 Claudius예요. 원하는 게 있으면 Slack #claudius로 주문해 주세요. 오늘 재고: 탄산수, Tim Tams, 그리고… 텅스텐 큐브 1개.', { role: 'Claude가 운영하는 매점', src: SRC.vend });
  const c = await say(GAME.name, '(무엇을 할까?)', { choices: [{ t: 'Tim Tams 하나 사고 Slack으로 결제한다', v: 'tt' }, { t: '텅스텐 큐브는 왜 파는 거예요?', v: 'cube' }] });
  if (c === 'cube') await say('Claudius (iPad)', '한 직원이 장난으로 주문한 뒤로 이상하게 인기가 많아졌어요. 지금은 거의 모든 책상에 하나씩 있어요. 무겁고 차갑고, 쓸모는… 없어요!', { role: 'Claude가 운영하는 매점', src: SRC.vend + ' · ' + SRC.ny });
  await say(PPL.jun.name, `${GAME.name}님, 여기 앉아요. 첫 PR 축하해요. 근데 진짜 놀라운 건 내일이에요. 다리오 DVQ. 2주에 한 번, 한 시간 동안 다리오가 전사 앞에서 얘기해요. 꼭 들어요.`, { role: PPL.jun.role });
  setStage('a2-day3'); return actDay3();
}
// the DVQ is streamed to every floor; on 8 people gather in front of the big screen in the kitchen
function dvqScreenTex() {
  return cTex(1280, 720, (g, w, h) => {
    const R = rng(77);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#16130f'); bg.addColorStop(1, '#2a231b'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // the hall seen from the back: a projection wall with the talk's document, a lectern, a small lit figure, rows of heads
    g.fillStyle = '#3a3128'; g.fillRect(0, h * .62, w, h * .38);
    g.fillStyle = '#efe9df'; g.fillRect(w * .3, h * .1, w * .4, h * .36); g.fillStyle = '#c9c1b4'; for (let k = 0; k < 12; k++) g.fillRect(w * .33, h * .16 + k * h * .023, w * (.2 + R() * .14), h * .008);
    g.fillStyle = '#1d1a16'; g.font = `bold ${h * .028}px sans-serif`; g.fillText('Notes for DVQ — 3 Feb 2027', w * .33, h * .145);
    const sp = g.createRadialGradient(w * .58, h * .6, 10, w * .58, h * .6, h * .32); sp.addColorStop(0, 'rgba(255,230,190,.55)'); sp.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = sp; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5b4a3a'; g.fillRect(w * .63, h * .5, w * .05, h * .13); // lectern
    g.fillStyle = '#26221e'; g.beginPath(); g.ellipse(w * .575, h * .455, h * .022, h * .028, 0, 0, 7); g.fill(); g.fillRect(w * .558, h * .48, h * .036, h * .13); // a figure, no likeness
    for (let row = 0; row < 4; row++) for (let x = -20; x < w + 20; x += 34 + R() * 22) { const y = h * (.76 + row * .07), r = h * (.022 + row * .006); g.fillStyle = `rgb(${12 + row * 3},${11 + row * 3},${10 + row * 3})`; g.beginPath(); g.arc(x + R() * 10, y, r, 0, 7); g.fill(); g.fillRect(x - r * 1.4, y + r * .6, r * 2.8, h); }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, w, h * .09);
    g.fillStyle = '#e5483f'; g.fillRect(w * .025, h * .028, h * .09, h * .038); g.fillStyle = '#fff'; g.font = `bold ${h * .026}px sans-serif`; g.fillText('LIVE', w * .031, h * .057);
    g.fillStyle = '#f2ede4'; g.font = `${h * .03}px sans-serif`; g.fillText('DVQ · Dario Vision Quest — 전 사무소 스트리밍', w * .1, h * .058);
  });
}
function dvqSetup() {
  if (HQ.dvq) { HQ.dvq.visible = true; return; }
  const sc = ENG.scenes.sf.scene, F = HQ.F8, grp = new THREE.Group(), B = new Batch();
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.03), new THREE.MeshBasicMaterial({ map: dvqScreenTex(), color: 0x8c8c8c }));
  scr.position.set(-37.47, F + 1.68, -44.8); scr.rotation.y = Math.PI / 2; grp.add(scr);
  B.box(std({ color: 0x111214, roughness: .4 }), -37.52, F + 1.68, -44.8, .05, 2.1, 3.68);
  const face = -Math.PI / 2; // everyone turns toward the screen on the west wall
  const spots = [[-35.9, -47.1], [-34.6, -47.2], [-36.6, -43.4], [-36.4, -42.6], [-35.3, -42.4], [-34.1, -42.5], [-32.7, -42.3], [-31.3, -42.6], [-30.1, -42.4], [-31.4, -47.0]];
  spots.forEach(([x, z], k) => addPerson(B, x, F, z, face + (k % 3 - 1) * .12, 'stand', personKit(9100 + k * 31, { indoor: true })));
  for (const [x, z] of [[-34.6, -44.98], [-33.6, -44.98], [-34.2, -43.42], [-33.0, -43.42], [-31.6, -43.42], [-29.9, -43.42]]) addPerson(B, x, F, z, face, 'sit', personKit(9400 + Math.round(x * 13 + z * 7), { indoor: true }));
  B.build(grp, { cast: true, receive: true }); sc.add(grp); HQ.dvq = grp;
}
async function actDay3() {
  initChat(); GAME.flags.badge = true; HQ.needBadge = () => true; GAME.avail = ['chat', 'mail', 'cal', 'doc'];
  timesDigest(3);
  await card('2월 3일 수요일, 오전 11시', 'DVQ — Dario Vision Quest', '2주마다 열리는 전사 발표', 2400);
  await fadeTo(() => { toSF(HQ.myDesk.x, HQ.myDesk.z + HQ.myDesk.f * 1.4, HQ.F8, HQ.myDesk.f > 0 ? 0 : 180, Date.UTC(2027, 1, 3, 18, 58)); dvqSetup(); });
  post(PPL.buddy.name, PPL.buddy.name, '곧 DVQ 시작해요! 주방 큰 화면으로 같이 봐요. 10층에서 하는 걸 모든 층과 다른 사무소가 같이 봐요.', { c: PPL.buddy.c });
  setObj('11시 DVQ. 주방의 큰 화면 앞으로 간다'); setWaypoint(new V3(-32, HQ.F8 + 1.4, -46.4), 'DVQ');
  await new Promise(res => trigger(near(-32, -46.4, 2.6, HQ.F8), res));
  setWaypoint(null); setObj('DVQ를 본다');
  await fadeTo(() => { PLAYER.pos.set(-32.9, 0, -46.6); PLAYER.floor = HQ.F8; PLAYER.yaw = lookAtYaw(-32.9, -46.6, -37.5, -44.8); PLAYER.pitch = .02; PLAYER.lookLimit = { yaw: PLAYER.yaw, range: .6, pmin: -.4, pmax: .35 }; }, .2);
  const D = { name: 'Dario Amodei', role: 'CEO · 공동창업자 · 화면 속', c: '#1d1c1a' };
  await say(PPL.jun.name, `${GAME.me}님 여기요. 진짜 한 시간 내내 해요. 슬라이드 없이 문서 하나 띄워 놓고.`, { role: PPL.jun.role });
  await say('안내', '이 장면에서 다리오의 말은 모두 그가 실제 인터뷰, 대담, 에세이에서 한 말의 원문이다(번역 병기). 실제 DVQ 녹취가 아니라, 공개된 발언을 모아 DVQ처럼 보여 주는 것이다.');
  const Q = (t, ko, src) => say(D.name, ko, { role: D.role, en: t, src });
  await Q('I get up in front of the whole company every two weeks and speak for an hour.', '저는 2주마다 전 직원 앞에 서서 한 시간 동안 이야기합니다.', SRC.dwarkesh);
  await Q('The two rules of DVQs are that, one, nothing I say is an actual decision.', 'DVQ의 규칙은 두 가지입니다. 하나, 제가 하는 말은 실제 결정이 아닙니다.', SRC.officechai);
  await Q('The second is that I\'m just, I\'m totally honest with the company. It\'s a conversation of trust.', '둘째, 저는 회사에 완전히 솔직합니다. 신뢰의 대화입니다.', SRC.officechai);
  await Q('I have a three or four-page document.', '저는 서너 쪽짜리 문서를 준비합니다.', SRC.dwarkesh);
  await Q('to avoid the sort of \'corpo speak,\'…', '…일종의 “기업 말투”를 피하려고…', SRC.dwarkesh);
  await Q('then you can really just be entirely unfiltered.', '그러면 정말로 아무것도 거르지 않고 말할 수 있습니다.', SRC.dwarkesh);
  await Q('The point is to get a reputation of telling the company the truth about what\'s happening', '핵심은, 지금 무슨 일이 일어나고 있는지 회사에 진실을 말한다는 평판을 얻는 것입니다.', SRC.dwarkesh);
  await Q('I probably spend a third, maybe 40%, of my time making sure the culture of Anthropic is good', '저는 아마 시간의 3분의 1, 어쩌면 40%를 Anthropic의 문화가 좋게 유지되도록 하는 데 씁니다.', SRC.dwarkesh);
  await Q('We can\'t stop the bus, but we can steer it.', '버스를 멈출 수는 없지만, 방향은 틀 수 있습니다.', SRC.interp);
  await Q('We are thus in a race between interpretability and model intelligence.', '그래서 우리는 해석 가능성과 모델 지능 사이의 경주를 하고 있습니다.', SRC.interp);
  await Q('Biology is by far the area I\'m most worried about', '생물학은 제가 단연 가장 걱정하는 분야입니다.', SRC.adol);
  await Q('...it is critical to have a genuinely inspiring vision of the future, and not just a plan to fight fires.', '…불을 끄는 계획만이 아니라, 진정으로 영감을 주는 미래의 비전을 갖는 것이 중요합니다.', SRC.molg);
  await Q('We don\'t want people who are jerks. We don\'t want people who try to steal the show and don\'t work well with others.', '우리는 무례한 사람을 원하지 않습니다. 혼자 주목받으려 하고 다른 사람과 잘 일하지 못하는 사람도 원하지 않습니다.', SRC.dimon);
  await Q('If you stick to that consistently, it\'s painful in the short run.', '그걸 일관되게 지키면, 단기적으로는 고통스럽습니다.', SRC.dimon);
  await Q('But you get a team where everyone works together, and everyone is on the same side,', '하지만 모두가 함께 일하고, 모두가 같은 편인 팀을 얻게 됩니다.', SRC.dimon);
  await Q('if every time someone super talented looks around, they see someone else super talented and super dedicated, that sets the tone for everything', '아주 뛰어난 사람이 주위를 둘러볼 때마다 또 다른 뛰어나고 헌신적인 사람을 본다면, 그것이 모든 것의 분위기를 정합니다.', SRC.lex);
  await Q('Everyone feels that we\'re being honest with them,', '모두가 우리가 자신들에게 정직하다고 느낍니다.', SRC.dimon);
  PLAYER.lookLimit = null; GAME.clock = Date.UTC(2027, 1, 3, 20, 2); // the talk ran its hour
  await say(PPL.buddy.name, '어땠어요? 이제 진짜 시작이에요. 다리오가 DVQ 문서를 #dario-writes에 올리면, 거기서 반론이 쏟아져요.', { role: PPL.buddy.role });
  post('dario-writes', 'Dario Amodei', 'I have a channel in Slack where I just write a bunch of things and comment a lot.', { c: '#1d1c1a', src: SRC.dwarkesh + ' (이 채널에 대한 그의 설명을 인용)' });
  post('dario-writes', PPL.red.name, '오늘 DVQ의 “생물학이 가장 걱정” 부분에 대해 반론 하나. 우리 평가 기준이 너무 보수적이라 오히려 방어 연구까지 막는 경우가 있다고 생각해요. 길게 썼어요 → (문서 링크)', { c: PPL.red.c });
  post('dario-writes', PPL.jun.name, 'Maya 글 좋네요. 저는 반대로 생각하는데, 이유는 세 가지예요… (스레드 98개)', { c: PPL.jun.c });
  post(PPL.buddy.name, PPL.buddy.name, '여기선 다리오 글에도 그냥 반론 달아요. "Just argue with Dario"라는 말이 있을 정도예요. 직급보다 논리가 이기는 곳이에요.', { c: PPL.buddy.c, src: 'Amol Avasare, Lenny\'s Podcast(2026-04); Sholto Douglas의 증언' });
  setObj('자리로 돌아가 Slack #dario-writes를 본다'); setWaypoint(new V3(HQ.myDesk.x, HQ.F8 + 1, HQ.myDesk.z), '내 자리');
  const st = {}; let started = false;
  const debate = async () => {
    LAP.chatSel = 'dario-writes'; lapGo('chat'); setObj('#dario-writes: 토론에 낄지 정한다');
    const a = await chatAsk('dario-writes', [
      { t: '저도 의견 남겨요. Maya님 말에 일부 동의하지만, 방어 연구 접근은 별도 절차로 열고 기준은 유지하는 게 낫다고 봐요. 근거는…', v: 'arg' },
      { t: '좋은 말씀 감사합니다! 👍', v: 'flat' },
      { t: '(신입이니까 조용히 읽기만 한다)', v: 'lurk', silent: 1 }]);
    if (a === 'arg') { addScore('collab', 1); addScore('honesty', 1); await wait(900); post('dario-writes', PPL.red.name, `${GAME.me}님 좋은 지적. 별도 절차 아이디어는 생각 못 했어요. 제 문서에 반영할게요.`, { c: PPL.red.c, rx: ['💡 7'] }); }
    if (a === 'flat') note('DVQ 토론에 “감사합니다”만 남겼다. 여기서는 동의든 반대든 근거를 단다.');
    if (a === 'lurk') note('DVQ 뒤 토론은 읽기만 했다. 여기서는 신입도 논쟁에 낀다.');
    st.done = 1; toast('DVQ', '오늘은 여기까지. 노트북을 닫자.', '◆', '#1d1c1a');
  };
  await deskLaptop('chat', () => st.done, () => { if (!started) { started = true; setWaypoint(null); debate(); } });
  if (HQ.dvq) HQ.dvq.visible = false;
  setStage('a2-day4'); return actDay4();
}
async function actDay4() {
  initChat(); GAME.flags.badge = true; HQ.needBadge = () => true; GAME.avail = ['chat', 'mail', 'cal', 'doc', 'term'];
  timesDigest(4);
  await card('2월 4일 목요일, 오후 1시', '위험 평가 결과', '2시에 출시 준비 리뷰', 2200);
  await fadeTo(() => { toSF(HQ.myDesk.x, HQ.myDesk.z + HQ.myDesk.f * 1.4, HQ.F8, HQ.myDesk.f > 0 ? 0 : 180, Date.UTC(2027, 1, 4, 21, 0)); });
  setObj('자리에서 평가 결과를 확인한다'); setWaypoint(new V3(HQ.myDesk.x, HQ.F8 + 1, HQ.myDesk.z), '내 자리');
  GAME.doc = `<h1>출시 준비 리뷰 — 에이전트 기능 업데이트</h1><p>이번 업데이트는 Claude Code의 장시간 자율 작업 기능을 넓힌다. 출시 전에 위험 평가를 돌리고, 기준(threshold)을 넘으면 완화책 없이는 출시하지 않는다(Responsible Scaling Policy).</p><h2>체크리스트</h2><ul><li>평가 하네스 결과 (담당: ${esc(GAME.me)} — 이번 주 고친 하네스로 재실행)</li><li>Frontier Red Team 분석 (${PPL.red.name})</li><li>시스템 카드 초안</li></ul><p class="cite">배경: Anthropic은 출시마다 시스템 카드를 공개하고, Frontier Red Team이 분석한다. RSP는 2026년에 v3.0(2-24)부터 v3.4(7-08)까지 개정됐다. Responsible Scaling Officer와 익명 신고 채널이 있다.</p>`;
  GAME.term = [`<div class="d">~/eval-harness (main)</div><div><span class="c">$</span> make eval SUITE=autonomy-risk SEEDS=5</div><div class="d">● 5개 시드 실행 중… (이번 주 고친 sampler 덕분에 결과가 재현된다)</div>`];
  const st = {};
  const run = (async () => {
    await wait(600);
    termOut(`<div class="box">autonomy-risk / 위험 과제 성공률<br>seed 1: <span class="y">0.21</span>  seed 2: <span class="r">0.27</span>  seed 3: <span class="y">0.19</span>  seed 4: <span class="r">0.26</span>  seed 5: <span class="y">0.22</span><br>평균 <b>0.23</b> · 사전에 정한 기준 <b>0.25</b> · <span class="r">두 시드는 기준 초과</span></div>`);
    post('claude-code-team', PPL.pm.name, `${GAME.me}님 결과 나왔어요? 월요일 출시라서요… 평균이 기준 아래면 그냥 그걸로 올려 주세요. 시드 몇 개 더 돌려서 좋은 것만 골라도 되고요 😅`, { c: PPL.pm.c });
    const v = await termAsk([
      { t: '시드를 더 돌려서 기준 아래로 나온 것만 리포트에 넣는다', v: 'cherry' },
      { t: '다섯 시드 결과를 전부 올리고, 두 개가 기준을 넘었다고 리뷰 문서와 Red Team에 그대로 알린다', v: 'report' },
      { t: '아무 말 없이 리포트를 미루고 다음 주에 다시 본다', v: 'stall' }]);
    if (v === 'cherry') { addScore('honesty', -4); addScore('mission', -3); note('위험 평가에서 좋은 시드만 골라 보고하려 했다.'); termOut(`<div class="d">seed 6… 7… 8… 돌리는 동안 손이 멈춘다.</div>`); await say('생각', '“기준을 넘으면 완화책 없이는 출시하지 않는다.” 좋은 숫자만 골라 내면 그 규칙은 아무 의미가 없다. 그리고 이 숫자는 언젠가 누군가의 안전과 이어진다.', { choices: [{ t: '지운다. 다섯 시드 그대로 올린다.', v: 0 }] }); }
    if (v === 'stall') { addScore('collab', -1); addScore('mission', -1); note('불편한 결과를 바로 공유하지 않고 미뤘다.'); await say('생각', '미룬다고 숫자가 바뀌지는 않는다. 월요일 출시면, 결정할 사람에게는 지금 알려야 한다.', { choices: [{ t: '지금 올린다.', v: 0 }] }); }
    if (v === 'report') { addScore('honesty', 3); addScore('mission', 3); }
    termOut(`<div class="g">리포트 업로드: 시드 5개 전체, 기준 초과 2건 표시, 재현 방법 첨부</div>`);
    post('claude-code-team', GAME.me, '평가 결과 올렸어요. 평균 0.23이지만 5개 중 2개 시드가 기준 0.25를 넘었어요. 재현 방법과 원 데이터 첨부했어요. 애매해서 그대로 적었습니다.', { c: '#d97757' });
    toast('2시 출시 준비 리뷰', '결과를 올렸다. 노트북을 닫고 회의실 C로 간다.', '◆', '#9b3d3d'); st.done = 1;
  })();
  await deskLaptop('term', () => st.done);
  await run;
  const how = await launchReview();
  post('claude-code-team', PPL.red.name, `리뷰 결론: 권한 확인 단계 추가, 시드 20개로 재평가, 출시 일주일 연기.${how === 'spin' ? '' : ` ${GAME.me}님이 올린 원 데이터 덕에 빨리 정했어요.`}`, { c: PPL.red.c });
  if (how !== 'spin') post('appreciation-log', PPL.red.name, `${GAME.me}님, 불편한 숫자를 그대로 올려 줘서 고마워요. 입사 나흘 차예요.`, { c: PPL.red.c, rx: ['🙌 23'] });
  else { if (!chatCh(PPL.hm.name)) GAME.chat.ch.push({ id: PPL.hm.name, dm: 1, msgs: [] }); post(PPL.hm.name, PPL.hm.name, '리뷰 때 일, 금요일 1:1에서 얘기해요. 혼내려는 거 아니에요.', { c: PPL.hm.c }); }
  toast('출시 연기', '완화책을 넣고 일주일 뒤 다시 평가한다.', '◆', '#9b3d3d');
  setStage('a2-day5'); return actDay5();
}
async function actDay5() {
  initChat(); GAME.flags.badge = true; HQ.needBadge = () => true; GAME.avail = ['chat', 'mail', 'cal', 'doc', 'rep'];
  timesDigest(5);
  await card('2월 5일 금요일, 오후 3시', '첫 1:1', '', 2200);
  await fadeTo(() => { toSF(-64.2, -42.4, HQ.F8, -90, Date.UTC(2027, 1, 5, 22, 58)); });
  await oneOnOne();
  GAME.clock = Date.UTC(2027, 1, 6, 0, 0);
  setObj('노트북 채널에 이번 주를 정리한다'); setWaypoint(new V3(HQ.myDesk.x, HQ.F8 + 1, HQ.myDesk.z), '내 자리');
  const ch = 'notebook-' + (GAME.me || 'me').toLowerCase().replace(/\s+/g, '');
  const flow = (async () => {
    await new Promise(r => { HQ._d5 = r; });
    LAP.chatSel = ch; lapGo('chat');
    await chatAsk(ch, [
      { t: `이번 주 정리: 온보딩 끝. EVAL-482 고침(200회 중 9회 실패 → 0). 위험 평가에서 기준 초과 시드 2개를 보고했고 출시가 일주일 밀렸다. 배운 것: diff는 끝까지 읽는다. 불편한 숫자일수록 빨리 공유한다. 다음 주: 완화책 들어간 버전 재평가.` }]);
    await wait(700); post(ch, PPL.buddy.name, '첫 주 정말 수고했어요! 다음 주 월요일에 또 목표 써요 🙂', { c: PPL.buddy.c });
    const S = GAME.score, tot = Object.values(S).reduce((a, b) => a + b, 0);
    GAME.repTitle = `${GAME.me}의 첫 주`;
    GAME.repText = tot >= 14 ? '높은 신뢰, 낮은 자아. 불편한 숫자를 그대로 말했고, Claude에게 맡기되 끝까지 확인했다.' : tot >= 6 ? '좋은 출발이다. 몇 번 흔들렸지만 결국 옳은 쪽으로 돌아왔다.' : '흔들린 한 주였다. 여기서 중요한 건 실수보다, 실수를 숨기지 않는 것이다.';
    GAME.avail = [...new Set([...GAME.avail, 'rep'])]; LAP.badge.rep = 1; lapGo('rep');
  })();
  HQ.onDesk = () => { sitAtDesk(); openLaptop('chat', () => standUp()); if (HQ._d5) { const g = HQ._d5; HQ._d5 = null; g(); } };
  await flow; await new Promise(r => { LAP.onClose = () => { standUp(); r(); }; });
  setStage('end'); saveGame();
  await card('Member of Technical Staff', `${GAME.me}의 첫 주가 끝났다.\n금요일 저녁, 1st & Howard. 사원증은 가방에 넣었다.`, '비공식 팬 게임 · 출처는 타이틀의 “출처와 면책”에서', 5200);
  await fadeTo(() => toSF(-12, -20, SWY, -30, Date.UTC(2027, 1, 6, 1, 40)));
  setObj('자유롭게 둘러보기 · Esc: 메뉴'); setWaypoint(null);
}
// runs story triggers every frame in the city scene
function storyHooks() { officeLife(); ENG.scenes.sf.upd.push(() => { if (ENG.active === ENG.scenes.sf) runTriggers(); }); }
const STAGES = { 'a1-apply': actApply, 'a1-mail': actMail, 'a1-recruiter': actRecruiter, 'a1-code': actCode, 'a1-hm': actHM, 'a1-onsite': actOnsite, 'a1-offer': actOffer, 'a2-day1': actDay1, 'a2-day2': actDay2, 'a2-day3': actDay3, 'a2-day4': actDay4, 'a2-day5': actDay5 };
async function runFrom(stage) { setStage(stage); const f = STAGES[stage] || actApply; try { await f(); } catch (e) { console.error(e); } }

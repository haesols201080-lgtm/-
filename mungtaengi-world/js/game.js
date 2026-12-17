'use strict';
// =====================================================================
//  뭉탱이 월드 — 메인 게임
// =====================================================================
(() => {
  const T = World.T;
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const $ = s => document.querySelector(s);
  const rnd = Math.random;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const won = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('ko-KR') + '원';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const DAY = 240;
  const isTouch = () => window.matchMedia && matchMedia('(pointer: coarse)').matches;
  let W = 0, H = 0, DPR = 1, zoom = 1;

  // ---------- 상태 ----------
  let S = null, p = null;
  function freshState() {
    return {
      mode: 'title', time: 0, clock: DAY * 0.05, mons: [], npcs: [], shots: [], picks: [], parts: [], texts: [], teles: [], hazards: [],
      boss: null, region: null, pieces: 0, bossesDown: {}, items: { chicken: 2, calm: 0, soul: 1 }, pet: null, hasPet: false,
      skills: { 2: false, 3: false }, seen: {}, mission: null, pendingThanks: 0, viewers: 11000 + Math.floor(rnd() * 4000),
      stats: { kills: 0, ko: 0, dona: 0, deaths: 0, playTime: 0 }, reversed: false, cam: { x: 0, y: 0 }, shake: 0, won: false,
      spawnT: 1, donaT: 22, adT: 150 + rnd() * 80, chatT: 1, viewT: 1, saveT: 20, night: false, soulDay: -1, sorryCd: 0,
      hudT: 0, mapT: 0, mouse: null, lastCoinSfx: 0, seenToastT: 0, petT: 15,
    };
  }
  function newPlayer() {
    const [x, y] = World.spots.spawn;
    return { x, y, r: 13, dir: { x: 0, y: 1 }, flip: false, hp: 100, maxHp: 100, mp: 60, maxMp: 60, lv: 1, exp: 0, gold: 10000,
      atk: 12, atkCd: 0, swing: 0, swingDir: { x: 0, y: 1 }, dashT: 0, dashCd: 0, dashDir: { x: 0, y: 1 }, inv: 0, hurtT: 0, combo: 0,
      comboT: 0, redT: 0, redTick: 0, bigT: 0, smallT: 0, omegaT: 0, beamDir: { x: 0, y: 1 }, beamTick: 0, bow: 0, bowT: 0, walk: 0,
      moving: false, lowWarned: false, calmHint: false, critT: 0, quiet: 0 };
  }

  // ---------- 저장 ----------
  const SAVE = 'mungtaengi-world-save';
  function save() {
    if (!S || !p || S.mode === 'title') return;
    const d = { p: { x: p.x, y: p.y, hp: p.hp, maxHp: p.maxHp, mp: p.mp, maxMp: p.maxMp, lv: p.lv, exp: p.exp, gold: p.gold, atk: p.atk },
      pieces: S.pieces, bossesDown: S.bossesDown, items: S.items, hasPet: S.hasPet, skills: S.skills, seen: S.seen, clock: S.clock,
      stats: S.stats, won: S.won, soulDay: S.soulDay };
    try { localStorage.setItem(SAVE, JSON.stringify(d)); } catch (_) { }
  }
  function loadSave() {
    try { return JSON.parse(localStorage.getItem(SAVE) || 'null'); } catch (_) { return null; }
  }

  // ---------- 도감 ----------
  function see(key) {
    if (!key || S.seen[key] || !ZZAL.has(key)) return;
    S.seen[key] = 1;
    if (S.time - S.seenToastT > 1.2) { UI.toast('도감 등록: ' + ZZAL.label(key)); S.seenToastT = S.time; }
  }
  const atkBonus = () => Math.floor(Object.keys(S.seen).length / 6);

  // ---------- 화면 크기 ----------
  function resize() {
    const r = cv.getBoundingClientRect();
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    zoom = clamp(Math.min(W / (22 * T), H / (14 * T)), 0.62, 1.7);
  }
  window.addEventListener('resize', resize);

  // ---------- 입력 ----------
  const keys = {};
  let quickModal = null;
  const joy = { x: 0, y: 0, id: null };
  function blocking() { return UI.dialogOpen || UI.modalOpen || UI.adOpen; }
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(k)) e.preventDefault();
    if (UI.adOpen) { if (k === 'enter' || k === ' ' || k === 'escape') UI.adSkip(); return; }
    if (UI.dialogOpen) {
      if (['e', ' ', 'enter', 'j', 'f'].includes(k)) UI.advance();
      if (['1', '2', '3', '4'].includes(k)) UI.choose(+k - 1);
      return;
    }
    if (UI.modalOpen) { if (k === 'escape' || (quickModal && quickModal.h === UI.st.modal && ((k === 'm' && quickModal.kind === 'map') || (k === 'g' && quickModal.kind === 'gallery')))) UI.closeModal(); return; }
    if (!S || S.mode !== 'play') return;
    if (e.repeat && !['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
    keys[k] = true;
    switch (k) {
      case 'j': case 'z': attack(); break;
      case ' ': case 'k': case 'shift': dash(); break;
      case '1': case '2': case '3': skill(+k); break;
      case '4': useItem('chicken'); break;
      case '5': useItem('calm'); break;
      case '6': useItem('soul'); break;
      case 'e': case 'f': interact(); break;
      case 'm': openMap(); break;
      case 'g': openGallery(); break;
      case 'escape': case 'p': openMenu(); break;
    }
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  cv.addEventListener('pointerdown', e => {
    UI.audio();
    if (e.pointerType !== 'mouse' || !S || S.mode !== 'play' || blocking()) return;
    const w = screenToWorld(e.offsetX, e.offsetY);
    const dx = w.x - p.x, dy = w.y - p.y, d = Math.hypot(dx, dy) || 1;
    attack({ x: dx / d, y: dy / d });
  });
  cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') S && (S.mouse = { x: e.offsetX, y: e.offsetY }); });
  function screenToWorld(sx, sy) {
    return { x: S.cam.x - W / zoom / 2 + sx / zoom, y: S.cam.y - H / zoom / 2 + sy / zoom };
  }
  // 터치 조이스틱
  function setupTouch() {
    const jz = $('#joyzone'), knob = $('#joyknob'), base = $('#joybase');
    let cx = 0, cy = 0;
    jz.addEventListener('pointerdown', e => {
      UI.audio();
      joy.id = e.pointerId; jz.setPointerCapture(e.pointerId);
      const r = jz.getBoundingClientRect();
      cx = e.clientX; cy = e.clientY;
      base.style.left = (cx - r.left) + 'px'; base.style.top = (cy - r.top) + 'px';
      base.classList.add('on');
      knob.style.transform = 'translate(-50%,-50%)';
    });
    jz.addEventListener('pointermove', e => {
      if (e.pointerId !== joy.id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy), m = 46;
      if (d > m) { dx = dx / d * m; dy = dy / d * m; }
      joy.x = dx / m; joy.y = dy / m;
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    });
    const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; base.classList.remove('on'); };
    jz.addEventListener('pointerup', end); jz.addEventListener('pointercancel', end);
    document.querySelectorAll('#tbtns [data-k]').forEach(b => {
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); UI.audio();
        if (UI.adOpen) { UI.adSkip(); return; }
        if (UI.dialogOpen) { UI.advance(); return; }
        if (!S || S.mode !== 'play' || blocking()) return;
        const k = b.dataset.k;
        if (k === 'atk') attack(); else if (k === 'dash') dash(); else if (k === 'e') interact();
        else if (k === 'item') useItem(S.items.chicken > 0 ? 'chicken' : S.items.soul > 0 ? 'soul' : 'calm');
        else if (k === 'menu') openMenu(); else skill(+k);
      });
    });
  }

  // ---------- 떠다니는 글자 · 파티클 ----------
  function floater(x, y, text, color = '#fff', size = 15, max = 1.1) { S.texts.push({ x, y, text, color, size, t: 0, max }); }
  function burstParts(x, y, color, n = 10, spd = 160, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, s = spd * (0.4 + rnd() * 0.8);
      S.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, max: 0.35 + rnd() * 0.4, color, size });
    }
  }

  // ---------- 돈 ----------
  function addGold(n, x, y, label) {
    if (!Number.isFinite(n)) return;
    const before = p.gold;
    p.gold = Math.round(p.gold + n);
    if (x != null) floater(x, y - 30, (n >= 0 ? '+' : '') + won(n) + (label ? ' ' + label : ''), n >= 0 ? '#ffe066' : '#ff6b6b', 14);
    if (before >= 0 && p.gold < 0) {
      UI.react('bankrupt', '파산! 너 빚 많아!');
      UI.burst('debt', 4);
      see('bankrupt');
    }
  }
  function koPenalty(count, x, y) {
    const v = 3000 * count;
    S.stats.ko += count;
    addGold(-v, x, y, '코 ' + count + '개');
    UI.sfx('ko');
    UI.burst('ko', 2);
  }

  // ---------- NPC ----------
  function setupNPCs() {
    const sp = World.spots;
    const n = (id, key, name, talk) => ({ id, key, name, x: sp[id][0], y: sp[id][1], r: 14, talk, bob: rnd() * 6 });
    S.npcs = [
      n('ketki', 'ketki', '케트키', talkKetki),
      n('kehwang', 'kehwang', '케황', talkKehwang),
      n('kesuk', 'kesuk', '케숙이', openShop),
      n('inn', 'sleep', '여관 주인', talkInn),
      n('vankane', 'vankane', '반 케인', () => openGallery(true)),
      n('mukai', 'mukai', '무카이', openGacha),
      n('heumman', 'heumman', '흐음맨', openQuiz),
      n('kehyeop', 'kehyeop', '케협', talkKehyeop),
      n('hantang', 'hantang', '한탕이', talkHantang),
      n('sorry', 'sorry', '사과맨', talkSorry),
      n('soul', 'soul', '쏘울 케인', talkSoul),
      n('oldkane', 'oldkane', '과거의 케인', talkOldkane),
      n('bankrupt', 'bankrupt', '파산 케인', talkBankrupt),
    ];
    S.npcs.push({ id: 'busstop', key: null, name: '동인천역 버스정류장', x: sp.busstop[0], y: sp.busstop[1], r: 30, talk: talkBusstop, invisible: true });
    if (S.won) addStandee();
  }
  function addStandee() {
    if (S.standee) return;
    const [x, y] = World.spots.standee;
    S.standee = World.addProp({ type: 'standee', x, y: y + 10 });
    S.npcs.push({ id: 'standee', key: 'ending', name: '케인 등신대', x, y: y + 10, r: 20, invisible: true,
      talk: () => UI.dialog([{ key: 'ending', name: '케인 등신대', text: '오늘 방송 끝! ' + won(S.stats.dona) + ' 했네~ 끝.' }]) });
  }
  function nearestNPC(range = 58) {
    let best = null, bd = range;
    for (const n of S.npcs) {
      const d = Math.hypot(n.x - p.x, n.y - p.y) - (n.r - 14);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  function interact() {
    const n = nearestNPC();
    if (!n) return;
    if (n.key) see(n.key);
    n.talk(n);
  }
  const say = (key, text, name) => ({ key, text, name });

  async function talkKetki() {
    await UI.dialog([
      say('ketki', '안녕! 난 전학생 케트키야. 여긴 케인 짤로 만들어진 뭉탱이 월드야.'),
      say('ketki', '이동은 WASD나 방향키, 공격은 J나 마우스 클릭, 대시는 스페이스!'),
      say('ketki', 'E로 대화, 1·2·3은 스킬, 4·5·6은 아이템(치킨·진정제·쏘울 드링크), M은 지도, G는 도감, Esc는 메뉴야.'),
      say('ketki', '오른쪽은 방송 채팅창이야. 가끔 도네가 들어오는데... 닉네임이나 메시지에 "코"가 있으면 하나당 3000원씩 빠져.'),
      say('ketki', '돈이 마이너스가 되면 케숙이네 가게에서 밴당하니까 조심해! 먼저 북쪽 궁전의 케황한테 가봐.'),
    ]);
  }
  const BOSS_WHERE = { chunjat: '북서쪽 춘잣의 숲', kogoemul: '북동쪽 코괴물 사막', halla: '북쪽 할아방탱이 설원',
    dragon: '남동쪽 은평구', jangyeom: '남서쪽 장염 늪' };
  async function talkKehwang() {
    if (S.won) {
      await UI.dialog([say('kehwang', '뭉탱이 월드에 평화가 찾아왔도다. 짐은 이만 자러 간다.'), say('sleep', '잤어....', '케황')]);
      return;
    }
    const left = DATA.pieceBosses.filter(b => !S.bossesDown[b]);
    if (S.pieces >= 5) {
      await UI.dialog([say('kehwang', '다섯 조각이 모두 모였구나!'), say('kehwang', '남쪽 동인천역 버스정류장으로 가라. 무빙맨이 기다린다.')]);
      return;
    }
    const lines = [];
    if (S.pieces === 0) {
      lines.push(say('kehwang', '짐이 케황이니라. 이 왕관은... 신경 쓰지 마라.'));
      lines.push(say('kehwang', '남쪽 동인천역에 무빙맨이 나타나 세상을 뭉탱이로 만들려 하고 있다.'));
      lines.push(say('movingman', '그냥 뭉탱이로 있단 말이야.', '무빙맨'));
      lines.push(say('kehwang', '다섯 지역의 보스를 쓰러뜨리고 뭉탱이 조각 5개를 모아 오너라.'));
      lines.push(say('kehwang', '조각이 3개 모이면 오메가 케인의 힘이 깨어날 것이다. 서쪽 오메가 연구소에도 들러 보거라.'));
    } else lines.push(say('kehwang', `벌써 ${S.pieces}개나 모았구나! 근본이로다.`));
    lines.push(say('kehwang', '남은 보스: ' + left.map(b => DATA.bosses[b].name + '(' + BOSS_WHERE[b] + ')').join(', ')));
    await UI.dialog(lines);
  }
  async function talkInn() {
    const c = await UI.dialog([say('sleep', '어서 와... 한숨 자고 갈래? 숙박은 공짜야.', '여관 주인'),
      { key: 'sleep', name: '여관 주인', text: '자고 가면 아침이 되고 체력이 다 찬다.', choices: ['잔다', '안 잔다'] }]);
    if (c !== 0) return;
    $('#fade').classList.add('on');
    await sleep(700);
    S.clock = Math.ceil(S.clock / DAY) * DAY + DAY * 0.05;
    p.hp = p.maxHp; p.mp = p.maxMp;
    S.mons = S.mons.filter(m => m.boss);
    await sleep(500);
    $('#fade').classList.remove('on');
    UI.react('sleep', '잤어....', 2600);
    UI.burst('sleep', 4);
    UI.kane('출근하니? 피곤하니? 잠 못잤니? 난 자고 싶으면 잔다!', 900);
    save();
  }
  async function talkSorry(npc) {
    await UI.dialog([say('sorry', '죄송합니다...', '사과맨'), say('sorry', '뭘 잘못했는지는 모르겠지만 일단 죄송합니다.', '사과맨'),
      say('sorry', '(때리면 안 될 것 같은 기분이 든다)', '사과맨')]);
    void npc;
  }
  function hitSorry(npc) {
    if (S.sorryCd > 0) return;
    S.sorryCd = 3;
    see('ansorry');
    UI.react('ansorry', '안죄송하다!', 2200);
    UI.burst('sorry', 4);
    UI.sfx('boom');
    const dx = p.x - npc.x, dy = p.y - npc.y, d = Math.hypot(dx, dy) || 1;
    knockPlayer(dx / d * 60, dy / d * 60);
    floater(npc.x, npc.y - 60, '안죄송하다!', '#ff8787', 18);
  }
  async function talkSoul() {
    const day = Math.floor(S.clock / DAY);
    const lines = [say('soul', '오옹 쏘울이야 쏘울~', '쏘울 케인'), say('soul', '내 노래는 다 자작곡이야. 만나면 나쁜 친구~ 저작권 방송~', '쏘울 케인')];
    if (S.soulDay !== day) {
      lines.push(say('soul', '한 곡 들려줄게. MP가 다 찰 거야.', '쏘울 케인'));
      await UI.dialog(lines);
      S.soulDay = day;
      UI.sfx('soul');
      p.mp = p.maxMp;
      floater(p.x, p.y - 50, '쏘울 충전!', '#b197fc', 16);
      UI.burst(['오옹 쏘울이야 쏘울', '쏘울 ㄷㄷ', '근본'], 3);
    } else {
      lines.push(say('soul', '오늘 공연은 끝났어. 내일 또 와~', '쏘울 케인'));
      await UI.dialog(lines);
    }
  }
  async function talkOldkane() {
    if (!S.skills[2]) {
      await UI.dialog([say('oldkane', '과거의 나다... 뽀오.'), say('oldkane', '이 연구소에서 실험맨이 태어났지. 저 수조 안에 있는 것들은... 묻지 마라.'),
        say('oldkane', '너에게 실험맨의 힘을 주마. 2번을 눌러 봐. 뭐가 나올지는 나도 몰라.')]);
      S.skills[2] = true;
      see('experiment');
      UI.cutin('experiment', '실험맨 획득!', '스킬 2 · 무슨 일이 일어날지 모름', '#7a5cff', 2000);
      UI.burst('exp', 4);
      save();
    } else {
      await UI.dialog([say('oldkane', '실험은 언제나 사기야.'), say('answer', '정답! 사기!', '과거의 케인')]);
      see('answer');
    }
  }
  async function talkBankrupt() {
    if (p.gold < 0) {
      await UI.dialog([say('bankrupt', '너도 빚쟁이구나...'), say('bankrupt', '몬스터 잡아서 갚아. 빚 있으면 상점에서 밴이야.')]);
      return;
    }
    const c = await UI.dialog([say('bankrupt', '파산했어... 코 도네만 수십 개 받았거든.'),
      { key: 'bankrupt', text: '10,000원만 빌려줄래? 진정제 두 개 줄게.', choices: ['빌려준다 (-10,000원)', '안 빌려준다'] }]);
    if (c === 0) {
      if (p.gold < 10000) { UI.toast('돈이 부족해!'); return; }
      addGold(-10000, p.x, p.y);
      S.items.calm += 2;
      UI.toast('진정제 2개를 받았다');
      UI.burst(['착하다', '근본', '사기 아님?'], 3);
    } else UI.burst(['ㅋㅋㅋㅋ', '냉정 ㄷㄷ'], 2);
  }
  async function talkHantang() {
    const c = await UI.dialog([say('hantang', '안녕! 나는 한탕이야. ALTI에서 왔어!', '한탕이'),
      { key: 'hantang', name: '한탕이', text: '무슨 얘기 할래?', choices: ['한탕이 귀엽다', '너 NFT로 한탕 했다며?', '한탕이 인형 어디서 팔아?'] }]);
    if (c === 0) {
      UI.burst(['한탕이 귀엽다', '한탕이 근본', 'ㅁㅌㅇ', '헉'], 4);
      await UI.dialog([say('hantang', '헤헤. 2024 밈 월드컵 우승자다구!', '한탕이')]);
    } else if (c === 1) {
      UI.burst('hantang', 16, 1800);
      UI.kane('뭐가 헉이야!', 1300);
      await sleep(1700);
      see('contract');
      UI.cutin('contract', '계약서 깠다구!!', '코인 같은 거 없었다니까!', '#ff8a00', 2300);
      UI.sfx('boom');
      S.shake = 12;
      await sleep(2100);
      await UI.dialog([say('hantang', '한탕은 무슨 한탕이야! 계약서 다 공개했다구!', '한탕이'),
        say('player', '(억울함이 느껴진다...)', '케저씨')]);
      UI.burst(['ㅋㅋㅋㅋ', '계약서 깠다구', '억울 ㅋㅋ', '헉', 'ㅋㅋㅋㅋㅋ'], 5);
    } else if (c === 2) {
      await UI.dialog([say('hantangdoll', '케숙이네 가게에서 55,900원에 팔아! 펫이 돼서 돈도 주워준다구. 헉.', '한탕이')]);
      see('hantangdoll');
    }
  }
  async function talkBusstop() {
    if (S.won) { await UI.dialog([{ text: '버스가 떠났다. 오늘 방송은 끝났다.', name: '동인천역' }]); return; }
    if (S.boss && S.boss.d.final) return;
    if (S.pieces < 5) {
      await UI.dialog([{ name: '동인천역 버스정류장', text: `버스가 안 온다... 뭉탱이 조각이 모자라다. (${S.pieces}/5)` },
        say('movingman', '그냥 뭉탱이로 있단 말이야.', '어디선가 들리는 목소리')]);
      return;
    }
    const c = await UI.dialog([{ name: '동인천역 버스정류장', text: '뭉탱이 조각 5개가 빛나기 시작한다...' },
      { key: 'movingman', name: '무빙맨', text: '그냥 뭉탱이로 있단 말이야.', choices: ['싸운다', '아직은...'] }]);
    if (c === 0) spawnBoss('movingman');
  }
  async function talkKehyeop() {
    if (S.mission) {
      const m = S.mission;
      await UI.dialog([say('kehyeop', `진행 중인 미션: ${m.label} ${m.got}/${m.need} · 남은 시간 ${Math.ceil(m.time)}초 · 성공 시 ${won(m.reward)}`, '케협')]);
      return;
    }
    const m = makeMission();
    const c = await UI.dialog([say('kehyeop', '케인TV 협회, 케협이다. 미션 도네가 들어왔어.', '케협'),
      { key: 'kehyeop', name: '케협', text: `미션: ${m.label} ${m.need}마리 처치 (${m.time}초). 성공하면 ${won(m.reward)}, 실패하면 10% 차감.`, choices: ['수락', '거절'] }]);
    if (c === 0) startMission(m, '케협');
  }

  // ---------- 미션 ----------
  function makeMission() {
    const regs = ['wild', 'forest', 'desert', 'snow', 'lab', 'beach', 'swamp', 'city'];
    const r = pick(regs);
    const tbl = DATA.spawnTable[r];
    const type = pick(tbl)[0];
    const d = DATA.monsters[type];
    const label = type === 'wild' ? '야생의 케인' : d.name;
    return { type, label, need: 4 + Math.floor(rnd() * 4), got: 0, time: 120, reward: (2 + Math.floor(rnd() * 5)) * 10000, region: r };
  }
  function startMission(m, nick) {
    S.mission = m;
    UI.chat(nick, `미션: ${m.label} ${m.need}마리 처치 (${m.time}초) · 성공 시 ${won(m.reward)}`, { cls: 'dona' });
    UI.kane('미션 받았습니다~ 갑니다~', 600);
  }
  function missionKill(m) {
    const ms = S.mission; if (!ms) return;
    if (ms.type === m.type) {
      ms.got++;
      if (ms.got >= ms.need) {
        const res = pick(['양심 성공', '괘씸 성공', '일괄 성공']);
        addGold(ms.reward, p.x, p.y, '미션');
        UI.cutin('answer', '미션 성공!', res + ' · ' + won(ms.reward), '#40c057', 1800);
        UI.kane(`미션 성공! ${res}~ ${won(ms.reward)} 감사합니다`, 500);
        UI.burst(['ㅊㅊ', '미션 성공 ㄷㄷ', '근본'], 4);
        S.mission = null;
      }
    }
  }

  // ---------- 상점 ----------
  function iconKey(k) { return k.startsWith('pool:') ? (ZZAL.poolUse(k.slice(5))[0] || 'smile') : k; }
  function openShop() {
    see('kesuk');
    if (p.gold < 0) {
      see('bankrupt');
      UI.react('bankrupt', '너 빚 많아! 그때까지는 밴이야!', 2600);
      UI.burst('debt', 4);
      UI.dialog([say('kesuk', '너 빚 많아! 그때까지는 밴이야!', '케숙이'), say('bankrupt', `(현재 빚: ${won(-p.gold)})`, '케저씨')]);
      return;
    }
    UI.modal((box, close) => {
      const draw = () => {
        box.innerHTML = '';
        const head = document.createElement('div'); head.className = 'm-head';
        head.appendChild(ZZAL.imgEl('kesuk', 'm-por'));
        head.insertAdjacentHTML('beforeend', '<div><h2>케숙이네 가게</h2><p>어서오세요~ 케숙이네 가게예요~</p><p class="gold"></p></div>');
        head.querySelector('.gold').textContent = '가진 돈: ' + won(p.gold);
        box.appendChild(head);
        const list = document.createElement('div'); list.className = 'shop-list';
        for (const it of DATA.shop) {
          const row = document.createElement('div'); row.className = 'shop-row';
          const c = document.createElement('canvas'); c.width = c.height = 64;
          ZZAL.drawHead(c.getContext('2d'), iconKey(it.icon), 32, 32, 29);
          row.appendChild(c);
          const info = document.createElement('div'); info.className = 'info';
          info.innerHTML = '<b></b><small></small><span class="own"></span>';
          info.querySelector('b').textContent = it.name + ' · ' + won(it.price);
          info.querySelector('small').textContent = it.desc;
          info.querySelector('.own').textContent = it.once ? (S.hasPet ? '보유 중' : '') : '보유: ' + (S.items[it.id] || 0);
          row.appendChild(info);
          const b = document.createElement('button'); b.className = 'btn';
          b.textContent = it.once && S.hasPet ? '구매 완료' : '사기';
          b.disabled = !!(it.once && S.hasPet);
          b.onclick = () => buy(it, draw);
          row.appendChild(b);
          list.appendChild(row);
        }
        box.appendChild(list);
        const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
        box.appendChild(cl);
      };
      draw();
    }, { cls: 'shop' });
  }
  function buy(it, redraw) {
    if (p.gold < it.price) { UI.toast('돈이 부족해!'); UI.sfx('no'); return; }
    p.gold -= it.price;
    UI.sfx('coin');
    if (it.id === 'doll') {
      S.hasPet = true; makePet();
      see('hantangdoll');
      UI.closeModal();
      UI.cutin('hantangdoll', '한탕이 인형 획득!', '55,900원 · 이제 돈을 주워준다', '#2b8a3e', 2000);
      UI.burst('hantang', 10, 1600);
      UI.kane('뭐가 헉이야!', 1500);
    } else {
      S.items[it.id] = (S.items[it.id] || 0) + 1;
      if (it.id === 'chicken') see(iconKey(it.icon));
      redraw();
    }
    save();
  }

  // ---------- 뽑기 (무카이) ----------
  function openGacha() {
    see('mukai');
    UI.modal((box, close) => {
      box.innerHTML = '';
      const head = document.createElement('div'); head.className = 'm-head';
      head.appendChild(ZZAL.imgEl('mukai', 'm-por'));
      head.insertAdjacentHTML('beforeend', '<div><h2>무카이 뽑기</h2><p>한판마안~ 10,000원! 안 본 짤이 나오면 도감에 등록돼.</p><p class="gold"></p></div>');
      box.appendChild(head);
      const res = document.createElement('div'); res.className = 'gacha-res';
      res.innerHTML = '<div class="gacha-empty">?</div>';
      box.appendChild(res);
      const row = document.createElement('div'); row.className = 'row';
      const b = document.createElement('button'); b.className = 'btn big'; b.textContent = '한판마안~ (10,000원)';
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
      row.appendChild(b); row.appendChild(cl); box.appendChild(row);
      const upd = () => { head.querySelector('.gold').textContent = '가진 돈: ' + won(p.gold); };
      upd();
      b.onclick = () => {
        if (p.gold < 10000) { UI.toast('돈이 부족해! 파산각'); UI.sfx('no'); return; }
        p.gold -= 10000;
        const all = ZZAL.allKeys().filter(ZZAL.has);
        const unseen = all.filter(k => !S.seen[k]);
        const key = unseen.length && rnd() < 0.7 ? pick(unseen) : pick(all);
        const r = rnd();
        const rar = r < 0.03 ? ['근본', 'ur'] : r < 0.15 ? ['SR', 'sr'] : r < 0.45 ? ['R', 'r'] : ['N', 'n'];
        const isNew = !S.seen[key];
        S.seen[key] = 1;
        res.innerHTML = '';
        const card = document.createElement('div'); card.className = 'gcard ' + rar[1];
        card.appendChild(ZZAL.imgEl(key));
        const cap = document.createElement('div'); cap.className = 'cap';
        cap.textContent = `[${rar[0]}] ${ZZAL.label(key)}` + (isNew ? '  NEW!' : '  (중복 · 2,000원 환급)');
        card.appendChild(cap);
        res.appendChild(card);
        if (!isNew) p.gold += 2000;
        if (rar[1] === 'ur') { p.gold += 30000; UI.burst('gachaRare', 8, 1500); UI.kane('근본 떴다! 3만원 보너스~'); UI.sfx('piece'); }
        else { UI.burst('gacha', 2); UI.sfx(isNew ? 'ok' : 'coin'); }
        upd();
        save();
      };
    }, { cls: 'gacha' });
  }

  // ---------- 퀴즈 (흐음맨) ----------
  function openQuiz() {
    see('heumman');
    const keys2 = Object.keys(ZZAL.SLOTS).filter(k => ZZAL.has(k) && k !== 'title');
    if (keys2.length < 4) { UI.toast('짤이 부족해서 퀴즈를 못 내'); return; }
    let raf = 0;
    UI.modal((box, close) => {
      const ans = pick(keys2);
      const opts = [ans];
      while (opts.length < 4) { const k = pick(keys2); if (!opts.includes(k)) opts.push(k); }
      opts.sort(() => rnd() - 0.5);
      box.innerHTML = '';
      const head = document.createElement('div'); head.className = 'm-head';
      head.appendChild(ZZAL.imgEl('heumman', 'm-por'));
      head.insertAdjacentHTML('beforeend', '<div><h2>흐음맨의 짤 퀴즈</h2><p>흐음... 이 짤은 뭐게? 빨리 맞힐수록 상금이 커.</p></div>');
      box.appendChild(head);
      const c = document.createElement('canvas'); c.width = c.height = 280; c.className = 'quiz-cv';
      box.appendChild(c);
      const prize = document.createElement('p'); prize.className = 'gold'; box.appendChild(prize);
      const row = document.createElement('div'); row.className = 'quiz-opts';
      box.appendChild(row);
      const g = c.getContext('2d');
      const t0 = performance.now();
      let done = false;
      const reward = () => Math.max(1000, Math.round((8000 - (performance.now() - t0) / 1000 * 800) / 100) * 100);
      const tick = () => {
        if (done) return;
        const el = (performance.now() - t0) / 1000;
        ZZAL.drawPixel(g, ans, 280, 280, Math.max(5, 34 - el * 3.6));
        prize.textContent = '지금 맞히면 ' + won(reward());
        raf = requestAnimationFrame(tick);
      };
      tick();
      opts.forEach(k => {
        const b = document.createElement('button'); b.className = 'btn'; b.textContent = ZZAL.label(k);
        b.onclick = () => {
          if (done) return;
          done = true; cancelAnimationFrame(raf);
          ZZAL.drawPixel(g, ans, 280, 280, 1);
          row.querySelectorAll('button').forEach(x => { x.disabled = true; if (x.textContent === ZZAL.label(ans)) x.classList.add('good'); });
          see(ans);
          if (k === ans) {
            const r = reward();
            p.gold += r;
            prize.textContent = '정답! ' + won(r) + ' 획득';
            UI.react('answer', '정답! 사기!'); see('answer');
            UI.burst('quizOk', 4); UI.sfx('ok');
          } else {
            b.classList.add('bad');
            prize.textContent = '땡! 정답은 「' + ZZAL.label(ans) + '」';
            UI.react('whatisthis', '이게 뭐냐구 이게!'); see('whatisthis');
            UI.burst('quizNo', 4); UI.sfx('no');
          }
          const more = document.createElement('div'); more.className = 'row';
          const again = document.createElement('button'); again.className = 'btn'; again.textContent = '한 문제 더';
          again.onclick = () => { openQuiz(); };
          const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
          more.appendChild(again); more.appendChild(cl); box.appendChild(more);
          save();
        };
        row.appendChild(b);
      });
    }, { cls: 'quiz', onClose: () => cancelAnimationFrame(raf) });
  }

  // ---------- 미술관 · 도감 ----------
  function openGallery(fromNpc) {
    if (fromNpc) {
      see('vankane');
      UI.burst('gallery', 3);
    }
    const gh = UI.modal((box, close) => {
      const all = ZZAL.allKeys().filter(ZZAL.has);
      const seenN = all.filter(k => S.seen[k]).length;
      box.innerHTML = '';
      const head = document.createElement('div'); head.className = 'm-head';
      head.appendChild(ZZAL.imgEl('vankane', 'm-por'));
      head.insertAdjacentHTML('beforeend', `<div><h2>뭉탱이 반 케인 미술관 · 도감</h2><p>모은 짤 ${seenN} / ${all.length} · 짤 6개마다 공격력 +1 (지금 +${atkBonus()})</p><p>몬스터를 잡거나, 대화하거나, 뽑기·퀴즈로 짤을 모아.</p></div>`);
      box.appendChild(head);
      const view = document.createElement('div'); view.className = 'gal-view hidden';
      box.appendChild(view);
      const grid = document.createElement('div'); grid.className = 'gal-grid';
      for (const k of all) {
        const cell = document.createElement('button'); cell.className = 'gal-cell' + (S.seen[k] ? '' : ' locked');
        if (S.seen[k]) {
          const c = document.createElement('canvas'); c.width = 120; c.height = 90;
          ZZAL.drawRect(c.getContext('2d'), k, 0, 0, 120, 90);
          cell.appendChild(c);
          const s = document.createElement('span'); s.textContent = ZZAL.label(k); cell.appendChild(s);
          cell.onclick = () => {
            view.innerHTML = '';
            view.appendChild(ZZAL.imgEl(k, 'gal-big'));
            const cap = document.createElement('div'); cap.className = 'gal-cap';
            const where = ZZAL.SLOTS[k] ? ZZAL.SLOTS[k].where : '랜덤 풀 (몬스터 · 광고판 · 뽑기)';
            cap.innerHTML = '<b></b><small></small><p class="kane-line"></p>';
            cap.querySelector('b').textContent = ZZAL.label(k);
            cap.querySelector('small').textContent = '게임 속 자리: ' + where;
            const line = pick(DATA.galleryLines);
            cap.querySelector('.kane-line').textContent = '케인: ' + line;
            view.appendChild(cap);
            const x = document.createElement('button'); x.className = 'btn'; x.textContent = '목록으로';
            x.onclick = () => view.classList.add('hidden');
            view.appendChild(x);
            view.classList.remove('hidden');
            UI.kane(line);
          };
        } else {
          cell.innerHTML = '<div class="q">?</div><span>???</span>';
        }
        grid.appendChild(cell);
      }
      box.appendChild(grid);
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
      box.appendChild(cl);
    }, { cls: 'gallery' });
    quickModal = { kind: 'gallery', h: gh };
  }

  // ---------- 지도 ----------
  function openMap() {
    const mh = UI.modal((box, close) => {
      box.innerHTML = '<h2>뭉탱이 월드 지도</h2>';
      const size = Math.min(560, window.innerWidth - 60, window.innerHeight - 170);
      const c = document.createElement('canvas'); c.width = c.height = size * 2; c.style.width = c.style.height = size + 'px';
      c.className = 'map-cv';
      const g = c.getContext('2d');
      const s = size * 2 / World.N;
      g.imageSmoothingEnabled = false;
      g.drawImage(World.minimap, 0, 0, size * 2, size * 2);
      g.textAlign = 'center';
      for (const R of World.REGIONS) {
        const x = R.x * s, y = R.y * s;
        const bossId = R.id === 'station' ? 'movingman' : Object.keys(DATA.bosses).find(b => DATA.bosses[b].region === R.id);
        g.font = `700 ${Math.round(size / 26)}px sans-serif`;
        g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.7)'; g.fillStyle = '#fff';
        g.strokeText(R.name, x, y - 6); g.fillText(R.name, x, y - 6);
        if (bossId) {
          const down = R.id === 'station' ? S.won : S.bossesDown[bossId];
          g.font = `700 ${Math.round(size / 34)}px sans-serif`;
          const t = (down ? '격파 ✓ ' : '보스: ') + DATA.bosses[bossId].name;
          g.strokeText(t, x, y + size / 28); g.fillStyle = down ? '#8ce99a' : '#ff8787'; g.fillText(t, x, y + size / 28);
        }
      }
      g.fillStyle = '#ff2d55'; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.arc(p.x / T * s, p.y / T * s, 9, 0, 7); g.fill(); g.stroke();
      box.appendChild(c);
      const info = document.createElement('p');
      info.textContent = `뭉탱이 조각 ${S.pieces}/5 · 빨간 점이 케저씨`;
      box.appendChild(info);
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기 (M)'; cl.onclick = close;
      box.appendChild(cl);
    }, { cls: 'map' });
    quickModal = { kind: 'map', h: mh };
  }

  // ---------- 메뉴 ----------
  function openMenu() {
    UI.modal((box, close) => {
      box.innerHTML = '<h2>메뉴</h2>';
      const items = [
        ['계속하기', close],
        ['도감 · 미술관 (G)', () => openGallery()],
        ['지도 (M)', () => openMap()],
        ['짤 관리 (짤 바꾸기·추가)', () => openZzalManager()],
        ['소리: ' + (UI.st.sound ? '켜짐' : '꺼짐'), () => { UI.st.sound = !UI.st.sound; prefsSave(); openMenu(); }],
        ['도네 읽어주기(TTS): ' + (UI.st.tts ? '켜짐' : '꺼짐'), () => { UI.st.tts = !UI.st.tts; if (!UI.st.tts && window.speechSynthesis) speechSynthesis.cancel(); prefsSave(); openMenu(); }],
        ['조작법', () => openHelp()],
        ['저장하기', () => { save(); UI.toast('저장했어'); close(); }],
        ['타이틀로', () => { save(); close(); toTitle(); }],
      ];
      const list = document.createElement('div'); list.className = 'menu-list';
      for (const [t, f] of items) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = t; b.onclick = f; list.appendChild(b); }
      box.appendChild(list);
    }, { cls: 'menu' });
  }
  function openHelp() {
    UI.modal((box, close) => {
      box.innerHTML = `<h2>조작법</h2>
      <table class="help"><tr><td>이동</td><td>WASD / 방향키 / 왼쪽 조이스틱</td></tr>
      <tr><td>공격</td><td>J / Z / 마우스 클릭</td></tr><tr><td>대시</td><td>스페이스 / K / Shift</td></tr>
      <tr><td>대화</td><td>E / F</td></tr><tr><td>스킬</td><td>1 빨개맨 · 2 실험맨 · 3 오메가 케인</td></tr>
      <tr><td>아이템</td><td>4 코코닭 치킨 · 5 진정제 · 6 쏘울 드링크</td></tr>
      <tr><td>지도 · 도감 · 메뉴</td><td>M · G · Esc</td></tr></table>
      <p>도네: 닉네임과 메시지의 "코" 하나당 -3000원 (왕코는 두 배). 마이너스면 "안감사". 3만원 이상은 각도기 인사.
      보스전 중 도네는 "인게임 중에는 반응 못 해줌" → 보스 잡으면 한꺼번에 들어와.</p>`;
      const cl = document.createElement('button'); cl.className = 'btn close'; cl.textContent = '닫기'; cl.onclick = close;
      box.appendChild(cl);
    }, { cls: 'help-box' });
  }
  function openZzalManager() {
    UI.modal((box, close) => ZZAL.buildManager(box, close), { cls: 'zm' });
  }
  function prefsSave() { try { localStorage.setItem('mungtaengi-world-prefs', JSON.stringify({ sound: UI.st.sound, tts: UI.st.tts })); } catch (_) { } }
  function prefsLoad() {
    try { const d = JSON.parse(localStorage.getItem('mungtaengi-world-prefs') || 'null'); if (d) { UI.st.sound = d.sound !== false; UI.st.tts = d.tts !== false; } } catch (_) { }
  }

  // ---------- 몬스터 ----------
  function makeMon(type, x, y, regionId) {
    const d = DATA.monsters[type];
    const tier = DATA.regionTier[regionId] != null ? DATA.regionTier[regionId] : 1;
    const mul = 1 + 0.45 * tier;
    let face = d.face, name = d.name, tint = null;
    if (face === 'pool') { const arr = ZZAL.poolUse('monster'); face = arr.length ? pick(arr) : 'mungtaengi'; name = pick(DATA.wildNames); }
    if (regionId === 'swamp') { tint = 'rgba(120,200,40,.28)'; name = '장염 ' + name; }
    if (regionId === 'snow' && type !== 'kearga') { tint = 'rgba(150,200,255,.25)'; name = '꽁꽁 ' + name; }
    return { type, x, y, r: d.r, hp: d.hp * mul, maxHp: d.hp * mul, spd: d.spd * (1 + tier * 0.05), dmg: d.dmg * (1 + 0.3 * tier),
      exp: Math.round(d.exp * (1 + 0.4 * tier)), gold: d.gold.map(v => v * (1 + 0.3 * tier)), ai: d.ai, face, name, tint, d,
      t: rnd() * 10, cd: 1 + rnd() * 2, hitT: 0, wx: 0, wy: 0, wt: 0, noTown: true, stolen: 0, fleeT: 0, dashT: 0, walk: 0, aggro: false };
  }
  function spawnTick(dt) {
    S.spawnT -= dt;
    if (S.spawnT > 0) return;
    S.spawnT = 0.6;
    // 멀리 간 몬스터 정리
    S.mons = S.mons.filter(m => m.boss || m.minion || Math.hypot(m.x - p.x, m.y - p.y) < 1500);
    const here = World.regionAt(p.x, p.y).id;
    if (here === 'town') return;
    const near = S.mons.filter(m => !m.boss && Math.hypot(m.x - p.x, m.y - p.y) < 950).length;
    const cap = 6 + Math.round((DATA.regionTier[here] || 1) * 1.2) + (S.night ? 2 : 0);
    if (near >= cap) return;
    const pt = World.randomPoint(null, rnd, { x: p.x, y: p.y, min: 460, max: 760 });
    if (!pt) return;
    const rid = World.regionAt(pt[0], pt[1]).id;
    if (rid === 'town') return;
    if (S.night && rnd() < 0.14) { S.mons.push(makeMon('bloodmoon', pt[0], pt[1], rid)); return; }
    const tbl = DATA.spawnTable[rid] || DATA.spawnTable.wild;
    if (!tbl.length) return;
    const tot = tbl.reduce((a, b) => a + b[1], 0);
    let r = rnd() * tot, type = tbl[0][0];
    for (const [k, w] of tbl) { r -= w; if (r <= 0) { type = k; break; } }
    const n = DATA.monsters[type].pack || 1;
    for (let i = 0; i < n; i++) {
      const x = pt[0] + (i ? (rnd() - 0.5) * 70 : 0), y = pt[1] + (i ? (rnd() - 0.5) * 70 : 0);
      if (!World.blocked(x, y, 12)) S.mons.push(makeMon(type, x, y, rid));
    }
  }
  function moveEnt(e, dx, dy, ignoreProps) {
    const r = e.boss ? Math.min(20, e.r * 0.5) : e.r * 0.8;
    let hit = false;
    const nx = e.x + dx;
    if (!World.blocked(nx, e.y, r, ignoreProps) && !(e.noTown && World.regionAt(nx, e.y).id === 'town')) e.x = nx; else hit = true;
    const ny = e.y + dy;
    if (!World.blocked(e.x, ny, r, ignoreProps) && !(e.noTown && World.regionAt(e.x, ny).id === 'town')) e.y = ny; else hit = true;
    return hit;
  }
  function shoot(x, y, ang, spd, o) {
    S.shots.push(Object.assign({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 7, dmg: 8, life: 3, kind: 'orb', from: 'mon', t: 0 }, o));
  }
  function updMon(m, dt) {
    m.t += dt; m.cd -= dt; m.hitT -= dt;
    if (m.boss) { updBoss(m, dt); return; }
    const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
    if (d < 330) m.aggro = true; else if (d > 700) m.aggro = false;
    let vx = 0, vy = 0, spd = m.spd;
    const wander = () => {
      m.wt -= dt;
      if (m.wt <= 0) { m.wt = 1 + rnd() * 2; const a = rnd() * 7; const go = rnd() < 0.6; m.wx = go ? Math.cos(a) : 0; m.wy = go ? Math.sin(a) : 0; }
      vx = m.wx; vy = m.wy; spd *= 0.4;
    };
    switch (m.ai) {
      case 'chase': case 'night':
        if (m.aggro) { vx = dx / d; vy = dy / d; } else wander();
        break;
      case 'baby':
        if (m.aggro) { vx = dx / d + Math.sin(m.t * 5) * 0.6; vy = dy / d + Math.cos(m.t * 4) * 0.6; spd *= 0.8; } else wander();
        break;
      case 'dash':
        if (m.dashT > 0) { m.dashT -= dt; vx = m.dvx; vy = m.dvy; spd *= 3.4; }
        else if (m.aggro) {
          vx = dx / d * 0.6; vy = dy / d * 0.6;
          if (m.cd <= 0 && d < 280) { m.dashT = 0.4; m.dvx = dx / d; m.dvy = dy / d; m.cd = 2.3; floater(m.x, m.y - 40, '!', '#ffd43b', 18, 0.5); }
        } else wander();
        break;
      case 'thief':
        if (m.fleeT > 0) { m.fleeT -= dt; vx = -dx / d; vy = -dy / d; spd *= 1.25; }
        else if (m.aggro) { vx = dx / d; vy = dy / d; } else wander();
        break;
      case 'shooter':
        if (m.aggro) {
          if (d > 230) { vx = dx / d; vy = dy / d; } else if (d < 150) { vx = -dx / d; vy = -dy / d; } else { vx = -dy / d * 0.6; vy = dx / d * 0.6; }
          if (m.cd <= 0 && d < 400) {
            m.cd = 1.7 + rnd() * 0.6;
            const a = Math.atan2(dy, dx);
            if (m.d.shot === 'money') { for (const o of [-0.2, 0, 0.2]) shoot(m.x, m.y - 10, a + o, 190, { kind: 'money', dmg: m.dmg * 0.6, r: 8 }); }
            else { shoot(m.x, m.y - 10, a, 260, { kind: 'bullet', dmg: m.dmg, r: 5 }); if (rnd() < 0.25 && m.d.line) floater(m.x, m.y - 50, m.d.line, '#ff8787', 13); }
            UI.sfx('shoot');
          }
        } else wander();
        break;
      case 'blink':
        if (m.aggro) {
          vx = dx / d * 0.5; vy = dy / d * 0.5;
          if (m.cd <= 0) {
            m.cd = 2.6 + rnd();
            const a = rnd() * 7, rr = 90 + rnd() * 60, nx = p.x + Math.cos(a) * rr, ny = p.y + Math.sin(a) * rr;
            if (!World.blocked(nx, ny, 12) && World.regionAt(nx, ny).id !== 'town') { burstParts(m.x, m.y, '#a78bfa', 10); m.x = nx; m.y = ny; burstParts(m.x, m.y, '#a78bfa', 10); }
          }
        } else wander();
        break;
    }
    if (m.slowT > 0) { m.slowT -= dt; spd *= 0.5; }
    const len = Math.hypot(vx, vy);
    if (len > 0.01) { moveEnt(m, vx / len * spd * dt * Math.min(1, len), vy / len * spd * dt * Math.min(1, len)); m.walk += dt * 10; m.flip = vx < 0; }
    // 몸통 박치기
    if (d < m.r + p.r) {
      if (m.ai === 'thief' && m.fleeT <= 0) {
        const steal = p.gold > 0 ? Math.min(p.gold, Math.round(1000 + rnd() * 2500)) : 0;
        if (steal > 0) { m.stolen += steal; addGold(-steal, p.x, p.y, '라쿤!'); UI.burst('raccoon', 3); see('raccoon'); }
        m.fleeT = 4;
        hurtPlayer(m.dmg, m);
      } else hurtPlayer(m.dmg, m);
    }
  }

  // ---------- 보스 ----------
  function bossHome(id) {
    const R = World.BY_ID[DATA.bosses[id].region];
    return [R.x * T + 16, R.y * T + 16];
  }
  function spawnBoss(id, at) {
    const b = DATA.bosses[id];
    const [hx, hy] = at || bossHome(id);
    const m = { boss: true, id, x: hx, y: hy, hx, hy, r: b.r, hp: b.hp, maxHp: b.hp, spd: b.spd, dmg: b.dmg, face: b.face, name: b.name,
      exp: b.exp, gold: [b.gold, b.gold], d: b, cd: 2.2, st: 'idle', stT: 0, mi: 0, rage: false, calmT: 0, t: 0, hitT: 0, walk: 0, flip: false };
    S.mons.push(m);
    S.boss = m;
    see(b.face);
    UI.cutin(b.face, b.name, b.intro, '#ff3b3b', 2000);
    UI.sfx('boss');
    UI.burst('boss', 10, 1600);
    S.viewers += 3000 + Math.floor(rnd() * 3000);
    if (S.pendingThanks === 0) S.pendingThanks = 0;
    $('#bossbar').classList.remove('hidden');
    $('#bossbar .bn').textContent = b.name;
    if (id === 'gatpa') {
      S.reversed = true;
      setTimeout(() => UI.toast('조작이 반대로! (갓파게슝의 영도)', 2600), 800);
    }
    return m;
  }
  function bossCheck() {
    if (S.boss) {
      const b = S.boss;
      if (!S.mons.includes(b)) { S.boss = null; $('#bossbar').classList.add('hidden'); return; }
      if (Math.hypot(p.x - b.hx, p.y - b.hy) > 30 * T) {
        S.mons = S.mons.filter(m => m !== b && !m.minion);
        S.boss = null; S.reversed = false;
        $('#bossbar').classList.add('hidden');
        UI.toast(b.name + '이(가) 원래 자리로 돌아갔다');
        giveThanks();
      }
      return;
    }
    for (const id of DATA.pieceBosses) {
      if (S.bossesDown[id]) continue;
      const [hx, hy] = bossHome(id);
      if (Math.hypot(p.x - hx, p.y - hy) < 12 * T) { spawnBoss(id); return; }
    }
  }
  function telegraph(x, y, r, time, onEnd, color = 'rgba(255,40,40,') { S.teles.push({ kind: 'circle', x, y, r, t: 0, max: time, onEnd, color }); }
  function beamTele(x, y, ang, len, time, dmg) { S.teles.push({ kind: 'beam', x, y, ang, len, t: 0, max: time, dmg }); }
  function bossMove(b, mv) {
    const dx = p.x - b.x, dy = p.y - b.y, a = Math.atan2(dy, dx);
    const rage = b.rage;
    switch (mv) {
      case 'charge':
        b.st = 'windup'; b.stT = rage ? 0.4 : 0.6; b.ca = a;
        floater(b.x, b.y - b.r - 50, '!', '#ff4d4d', 30, 0.6);
        break;
      case 'spread': {
        const n = rage ? 18 : 12;
        for (let i = 0; i < n; i++) shoot(b.x, b.y - 20, i / n * Math.PI * 2 + b.t, 170, { kind: b.id === 'jangyeom' ? 'poop' : 'pout', dmg: b.dmg * 0.7, r: 9 });
        floater(b.x, b.y - b.r - 60, b.id === 'chunjat' ? '지 혼자!' : '그 스트레스가...', '#ffa8a8', 18);
        UI.sfx('shoot');
        break;
      }
      case 'summon': {
        const n = rage ? 4 : 3;
        const mins = S.mons.filter(m => m.minion).length;
        for (let i = 0; i < n && mins + i < 8; i++) {
          const ang = rnd() * 7, x = b.x + Math.cos(ang) * 90, y = b.y + Math.sin(ang) * 90;
          let mm;
          if (b.id === 'chunjat') { mm = makeMon('wild', x, y, 'forest'); mm.face = 'chunjat'; mm.name = '춘잣 분신'; }
          else mm = makeMon('mung', x, y, b.d.region);
          mm.minion = true; mm.aggro = true; mm.noTown = true;
          S.mons.push(mm);
        }
        floater(b.x, b.y - b.r - 60, b.id === 'chunjat' ? '지 혼자!' : '뭉탱이로!', '#ffe066', 18);
        break;
      }
      case 'summonBaby': {
        for (let i = 0; i < (rage ? 4 : 3); i++) {
          const ang = rnd() * 7, mm = makeMon('kearga', b.x + Math.cos(ang) * 80, b.y + Math.sin(ang) * 80, 'snow');
          mm.minion = true; mm.aggro = true; S.mons.push(mm);
        }
        floater(b.x, b.y - b.r - 60, '아가들아 모여라!', '#ffe066', 18);
        break;
      }
      case 'nose': {
        let k = 0;
        const fire = () => {
          if (!S.mons.includes(b)) return;
          const aa = Math.atan2(p.y - b.y, p.x - b.x);
          for (const o of [-0.25, 0, 0.25]) shoot(b.x, b.y - 10, aa + o, 240, { kind: 'nose', dmg: b.dmg * 0.6, r: 10, ko: true });
          UI.sfx('shoot');
          if (++k < (rage ? 4 : 3)) setTimeout(fire, 260);
        };
        fire();
        floater(b.x, b.y - b.r - 60, '코! 코! 코!', '#ffc9a8', 18);
        break;
      }
      case 'slam':
        for (let i = 0; i < (rage ? 3 : 1); i++) {
          const tx = p.x + (i ? (rnd() - 0.5) * 220 : 0), ty = p.y + (i ? (rnd() - 0.5) * 220 : 0);
          telegraph(tx, ty, 85, 0.95, () => {
            S.shake = 10; UI.sfx('boom'); burstParts(tx, ty, '#e8b796', 20, 220, 5);
            if (Math.hypot(p.x - tx, p.y - ty) < 85 + p.r) hurtPlayer(b.dmg * 1.4, b);
          });
        }
        break;
      case 'ring': {
        const n = rage ? 22 : 16;
        for (const off of [0, 0.5]) setTimeout(() => {
          if (!S.mons.includes(b)) return;
          for (let i = 0; i < n; i++) shoot(b.x, b.y - 20, (i + off) / n * Math.PI * 2, 150, { kind: 'snow', dmg: b.dmg * 0.7, r: 9 });
        }, off * 900);
        floater(b.x, b.y - b.r - 60, '할아뭉탱이!', '#d0ebff', 18);
        break;
      }
      case 'breath':
        b.st = 'breath'; b.stT = rage ? 1.5 : 1.1; b.ba = a; b.bt = 0;
        floater(b.x, b.y - b.r - 60, '은평구의 용!', '#ff922b', 18);
        break;
      case 'puddle':
        for (let i = 0; i < (rage ? 4 : 3); i++) {
          const tx = p.x + (i ? (rnd() - 0.5) * 260 : 0), ty = p.y + (i ? (rnd() - 0.5) * 260 : 0);
          telegraph(tx, ty, 58, 1.0, () => S.hazards.push({ x: tx, y: ty, r: 58, life: 6, dps: b.dmg * 0.9, tick: 0 }), 'rgba(140,200,40,');
        }
        floater(b.x, b.y - b.r - 60, '배가... 배가 아프다!', '#b2f2bb', 18);
        break;
      case 'dance':
        b.st = 'dance'; b.stT = rage ? 3 : 2.4; b.bt = 0;
        floater(b.x, b.y - b.r - 60, '무빙!', '#74c0fc', 20);
        break;
      case 'wave': {
        for (let w = 0; w < (rage ? 3 : 2); w++) setTimeout(() => {
          if (!S.mons.includes(b)) return;
          const n = 28, gap = Math.floor(rnd() * n);
          for (let i = 0; i < n; i++) { if (Math.abs(i - gap) <= 2) continue; shoot(b.x, b.y - 20, i / n * Math.PI * 2, 165, { kind: 'note', dmg: b.dmg * 0.7, r: 9 }); }
        }, w * 700);
        floater(b.x, b.y - b.r - 60, '뭉탱이로 있단 말이야!', '#a5d8ff', 18);
        break;
      }
      case 'spiral':
        b.st = 'spiral'; b.stT = rage ? 3 : 2.4; b.bt = 0; b.sa = rnd() * 7;
        floater(b.x, b.y - b.r - 60, '유링게슝!', '#e599f7', 20);
        break;
      case 'beam': {
        const n = rage ? 5 : 3;
        for (let i = 0; i < n; i++) beamTele(b.x, b.y - 30, a + (i - (n - 1) / 2) * 0.35, 900, 0.9, b.dmg * 1.5);
        floater(b.x, b.y - b.r - 60, '이전 영도를 보셨군요!', '#ffd8a8', 18);
        break;
      }
    }
  }
  function updBoss(b, dt) {
    b.cd -= dt; b.stT -= dt; b.calmT -= dt;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (!b.rage && b.hp < b.maxHp * 0.35 && b.calmT <= 0) {
      b.rage = true;
      UI.cutin(b.face, b.name + ' 분노!', b.d.rageLine, '#c92a2a', 1700);
      UI.burst('rage', 12, 1800);
      floater(b.x, b.y - b.r - 70, '헉', '#ff6b6b', 34);
      S.shake = 12;
      if (!p.calmHint && S.items.calm > 0) { p.calmHint = true; setTimeout(() => UI.toast('진정제(5)를 쓰면 분노가 풀려!', 2400), 1800); }
    }
    const mul = (b.rage ? 1.3 : 1) * (b.calmT > 0 ? 0.5 : 1);
    let vx = 0, vy = 0, spd = b.spd * mul;
    switch (b.st) {
      case 'windup':
        b.x += (rnd() - 0.5) * 4;
        if (b.stT <= 0) { b.st = 'charge'; b.stT = 0.75; }
        break;
      case 'charge':
        vx = Math.cos(b.ca); vy = Math.sin(b.ca); spd = 470 * mul;
        if (b.stT <= 0) b.st = 'idle';
        break;
      case 'breath':
        b.bt -= dt;
        if (b.bt <= 0) { b.bt = 0.07; shoot(b.x, b.y - 20, b.ba + (rnd() - 0.5) * 0.7, 260, { kind: 'fire', dmg: b.dmg * 0.5, r: 10, life: 1.4 }); }
        b.ba += Math.sign(Math.sin(Math.atan2(dy, dx) - b.ba)) * dt * 0.9;
        if (b.stT <= 0) b.st = 'idle';
        break;
      case 'dance': {
        const ang = Math.atan2(dy, dx) + Math.PI / 2;
        vx = Math.cos(ang) * Math.sign(Math.sin(b.t * 3)) + dx / d * 0.4; vy = Math.sin(ang) * Math.sign(Math.sin(b.t * 3)) + dy / d * 0.4;
        spd = 300 * mul;
        b.bt -= dt;
        if (b.bt <= 0) { b.bt = 0.22; shoot(b.x, b.y - 20, Math.atan2(dy, dx) + (rnd() - 0.5) * 0.4, 120, { kind: 'note', dmg: b.dmg * 0.6, r: 9 }); }
        if (b.stT <= 0) b.st = 'idle';
        break;
      }
      case 'spiral':
        b.bt -= dt;
        if (b.bt <= 0) {
          b.bt = b.rage ? 0.05 : 0.07; b.sa += 0.42;
          for (const o of [0, Math.PI]) shoot(b.x, b.y - 20, b.sa + o, 175, { kind: 'orb', dmg: b.dmg * 0.6, r: 8 });
        }
        if (b.stT <= 0) b.st = 'idle';
        break;
      default:
        if (d > 160) { vx = dx / d; vy = dy / d; } else { vx = -dy / d * 0.7; vy = dx / d * 0.7; }
        if (b.cd <= 0) {
          const mv = b.rage ? pick(b.d.moves) : b.d.moves[b.mi++ % b.d.moves.length];
          b.cd = (b.rage ? 1.6 : 2.4) + rnd() * 0.8;
          bossMove(b, mv);
        }
    }
    const len = Math.hypot(vx, vy);
    if (len > 0.01) {
      const hit = moveEnt(b, vx / len * spd * dt, vy / len * spd * dt, true);
      if (hit && b.st === 'charge') { b.st = 'idle'; S.shake = 8; }
      b.walk += dt * 8; b.flip = vx < 0;
    }
    if (d < b.r + p.r) hurtPlayer(b.st === 'charge' ? b.dmg * 1.4 : b.dmg * 0.8, b);
  }
  function giveThanks() {
    if (S.pendingThanks === 0) return;
    const v = S.pendingThanks;
    S.pendingThanks = 0;
    addGold(v, p.x, p.y, '밀린 도네');
    UI.kane(`아까 도네 ${won(v)} 감사합니다! 나중에 더 감사하다고 할게요!`, 800);
  }
  function bossDown(b) {
    S.bossesDown[b.id] = true;
    S.boss = null;
    $('#bossbar').classList.add('hidden');
    S.mons = S.mons.filter(m => !m.minion);
    S.shots = S.shots.filter(s => s.from !== 'mon');
    S.teles.length = 0; S.hazards.length = 0;
    UI.burst('bossdown', 8, 1500);
    S.shake = 14;
    burstParts(b.x, b.y, '#ffe066', 40, 320, 6);
    giveThanks();
    if (DATA.pieceBosses.includes(b.id)) {
      S.picks.push({ x: b.x, y: b.y, kind: 'piece', v: 1, vx: 0, vy: 0, t: 0 });
      UI.cutin(b.face, b.name + ' 격파!', '뭉탱이 조각이 떨어졌다', '#f59f00', 1800);
    } else if (b.id === 'movingman') {
      UI.cutin('movingman', '무빙맨 격파...?', '뭉탱이가... 유리게슝?!', '#7048e8', 1800);
      setTimeout(() => { if (S.mode === 'play') spawnBoss('gatpa', [b.x, b.y]); }, 2200);
    } else if (b.id === 'gatpa') {
      S.reversed = false;
      S.won = true;
      setTimeout(showEnding, 1800);
    }
    save();
  }
  function getPiece() {
    S.pieces++;
    see('mungtaengi');
    UI.sfx('piece');
    UI.cutin('mungtaengi', `뭉탱이 조각 ${S.pieces}/5`, S.pieces >= 5 ? '동인천역으로 가자!' : '그냥 뭉탱이로 있단 말이야.', '#f59f00', 2000);
    UI.burst('piece', 5);
    if (S.pieces === 3 && !S.skills[3]) {
      S.skills[3] = true;
      setTimeout(() => {
        see('omega');
        UI.cutin('omega', '오메가 케인 각성!', '스킬 3 · 눈에서 레이저', '#2b8a3e', 2200);
        UI.burst('omega', 6);
        UI.sfx('laser');
      }, 2300);
    }
    if (S.pieces >= 5) setTimeout(() => UI.toast('남쪽 동인천역 버스정류장으로 가자!', 3000), 2300);
    save();
  }
  function showEnding() {
    addStandee();
    UI.burst(['ㅊㅊㅊㅊㅊ', '엔딩 ㄷㄷ', '근본', 'ㅁㅌㅇ', '봤냐맨이야', '헉', '오늘 방송 근본'], 14, 2500);
    UI.kane(`오늘 방송 끝! ${won(S.stats.dona)} 했네~ 끝.`, 1500);
    UI.modal((box, close) => {
      box.innerHTML = '';
      box.appendChild(ZZAL.imgEl('ending', 'end-img'));
      const t = document.createElement('div'); t.className = 'end-text';
      const mins = Math.round(S.stats.playTime / 60);
      t.innerHTML = `<h2>뭉탱이 월드에 평화가 찾아왔다!</h2>
        <p>무빙맨과 갓파게슝을 물리쳤다. 이제 아무도 뭉탱이로 있지 않아도 된다.</p>
        <ul><li>레벨 ${p.lv} · 잡은 몬스터 ${S.stats.kills}마리 · 쓰러진 횟수 ${S.stats.deaths}번</li>
        <li>받은 도네 ${won(S.stats.dona)} · 코 ${S.stats.ko}개 (-${won(S.stats.ko * 3000)})</li>
        <li>모은 짤 ${Object.keys(S.seen).length}개 · 플레이 ${mins}분</li></ul>
        <p class="kane-line">케인: 오늘 방송 끝! ${won(S.stats.dona)} 했네~ 끝.</p>`;
      box.appendChild(t);
      const b = document.createElement('button'); b.className = 'btn big'; b.textContent = '계속 돌아다니기';
      b.onclick = close;
      box.appendChild(b);
    }, { cls: 'ending' });
  }

  // ---------- 플레이어 행동 ----------
  function attack(dirOverride) {
    if (p.atkCd > 0 || p.dashT > 0) return;
    p.atkCd = 0.3; p.swing = 0.16;
    const dir = dirOverride || p.dir;
    p.swingDir = { x: dir.x, y: dir.y };
    if (Math.abs(dir.x) > 0.2) p.flip = dir.x < 0;
    const range = 66 * (p.bigT > 0 ? 1.4 : 1);
    let any = false;
    for (const m of S.mons.slice()) {
      const dx = m.x - p.x, dy = (m.y - (m.boss ? 30 : 10)) - (p.y - 10), d = Math.hypot(dx, dy);
      if (d > range + m.r) continue;
      if (d > m.r + 8 && (dx * dir.x + dy * dir.y) / d < Math.cos(1.2)) continue;
      damageMon(m, p.atk + atkBonus(), dx / (d || 1), dy / (d || 1));
      any = true;
    }
    const sorry = S.npcs.find(n => n.id === 'sorry');
    if (sorry && Math.hypot(sorry.x - p.x, sorry.y - p.y) < range + 10) hitSorry(sorry);
    UI.sfx(any ? 'hit' : 'dash');
  }
  function damageMon(m, base, kx, ky, noCrit) {
    let dmg = base * (p.bigT > 0 ? 2 : 1) * (0.85 + rnd() * 0.3);
    const crit = !noCrit && rnd() < 0.15;
    if (crit) {
      dmg *= 2;
      p.critT = 0.8;
      floater(m.x, m.y - m.r - 44, '오옹 나이스', '#ffe066', 16, 0.9);
      if (rnd() < 0.35) UI.burst('crit', 1);
      UI.sfx('crit');
    }
    m.hp -= dmg;
    m.hitT = 0.12;
    m.aggro = true;
    floater(m.x + (rnd() - 0.5) * 20, m.y - m.r - 20, Math.round(dmg) + '', crit ? '#ffd43b' : '#fff', crit ? 18 : 14, 0.7);
    if (!m.boss && kx != null) moveEnt(m, kx * 14, ky * 14);
    burstParts(m.x, m.y - 16, '#fff', 4, 120, 3);
    if (!noCrit) {
      p.combo++; p.comboT = 1.6;
      if (p.combo % 8 === 0) { floater(p.x, p.y - 70, '봤냐맨이야', '#74c0fc', 18); UI.burst('combo', 2); }
    }
    if (m.boss && rnd() < 0.12) floater(m.x, m.y - m.r - 70, pick(DATA.hitLines), '#ffa8a8', 14);
    if (m.hp <= 0) kill(m);
  }
  function kill(m) {
    const i = S.mons.indexOf(m);
    if (i < 0) return;
    S.mons.splice(i, 1);
    S.stats.kills++;
    see(m.face);
    gainExp(m.exp);
    const total = m.gold[0] + rnd() * (m.gold[1] - m.gold[0]) + (m.stolen || 0) * 1.5;
    const n = m.boss ? 12 : 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 7, s = 60 + rnd() * 120;
      S.picks.push({ x: m.x, y: m.y - 6, kind: 'gold', v: Math.round(total / n / 10) * 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0 });
    }
    if (!m.boss && rnd() < 0.04) S.picks.push({ x: m.x, y: m.y, kind: 'chicken', v: 1, vx: 0, vy: 0, t: 0 });
    burstParts(m.x, m.y - 12, '#ffd8a8', 12, 180, 4);
    floater(m.x, m.y - m.r - 30, m.stolen ? '돈 돌려줘!' : pick(DATA.deathLines), '#dee2e6', 13);
    missionKill(m);
    if (m.boss) bossDown(m);
  }
  function gainExp(n) {
    p.exp += n;
    const need = lv => Math.round(25 * Math.pow(lv, 1.45));
    while (p.exp >= need(p.lv)) {
      p.exp -= need(p.lv);
      p.lv++;
      p.maxHp += 12; p.maxMp += 5; p.atk += 2.5;
      p.hp = p.maxHp; p.mp = p.maxMp;
      UI.sfx('level');
      floater(p.x, p.y - 80, `LEVEL ${p.lv}! 오옹 나이스`, '#8ce99a', 18, 1.6);
      p.critT = 1.2;
      UI.burst('level', 4);
    }
  }
  function dash() {
    if (p.dashCd > 0) return;
    let dx = p.dir.x, dy = p.dir.y;
    p.dashT = 0.17; p.dashCd = 0.75; p.dashDir = { x: dx, y: dy };
    UI.sfx('dash');
    burstParts(p.x, p.y, 'rgba(255,255,255,.8)', 6, 80, 3);
  }
  function hurtPlayer(dmg, src) {
    if (p.inv > 0 || p.dashT > 0 || S.mode !== 'play') return;
    dmg = Math.round(dmg);
    p.hp -= dmg; p.inv = 0.7; p.hurtT = 0.7; p.quiet = 0;
    S.shake = Math.max(S.shake, 5);
    UI.sfx('hurt');
    floater(p.x, p.y - 60, '-' + dmg, '#ff6b6b', 16, 0.8);
    if (rnd() < 0.18) UI.burst('hurt', 1);
    if (src && src.x != null) { const dx = p.x - src.x, dy = p.y - src.y, d = Math.hypot(dx, dy) || 1; knockPlayer(dx / d * 18, dy / d * 18); }
    if (p.hp <= 0) { p.hp = 0; die(); return; }
    if (p.hp < p.maxHp * 0.25 && !p.lowWarned) { p.lowWarned = true; UI.burst('lowhp', 3); if (S.items.chicken > 0) UI.toast('체력이 낮아! 치킨(4) 먹어!'); }
  }
  function knockPlayer(dx, dy) {
    const steps = 4;
    for (let i = 0; i < steps; i++) moveEnt(p, dx / steps, dy / steps);
  }
  function die() {
    S.mode = 'dead';
    S.stats.deaths++;
    const lost = p.gold > 0 ? Math.floor(p.gold * 0.1) : 0;
    p.gold -= lost;
    UI.burst('death', 8, 1500);
    if (S.boss) {
      const b = S.boss;
      S.mons = S.mons.filter(m => m !== b && !m.minion);
      S.boss = null;
      $('#bossbar').classList.add('hidden');
      giveThanks();
    }
    S.reversed = false;
    S.shots.length = 0; S.teles.length = 0; S.hazards.length = 0;
    see('sorry');
    UI.modal((box) => {
      box.innerHTML = '';
      box.appendChild(ZZAL.imgEl('sorry', 'end-img'));
      const t = document.createElement('div'); t.className = 'end-text';
      t.innerHTML = '<h2>죄송합니다...</h2><p></p>';
      t.querySelector('p').textContent = lost ? `쓰러졌다. ${won(lost)}을 잃었다.` : '쓰러졌다. (잃을 돈도 없다...)';
      box.appendChild(t);
      const b = document.createElement('button'); b.className = 'btn big'; b.textContent = '마을에서 다시 시작';
      b.onclick = () => { UI.closeModal(); };
      box.appendChild(b);
    }, { cls: 'death', onClose: respawn });
  }
  function respawn() {
    const [x, y] = World.spots.spawn;
    p.x = x; p.y = y; p.hp = p.maxHp; p.mp = p.maxMp; p.inv = 1.5; p.lowWarned = false;
    p.redT = p.bigT = p.smallT = p.omegaT = 0;
    S.mons = S.mons.filter(m => Math.hypot(m.x - x, m.y - y) > 900);
    S.mode = 'play';
    UI.kane('자 조용~ 다시 갑니다~', 300);
    save();
  }
  function skill(n) {
    if (n === 1) {
      if (p.mp < 30) { UI.toast('MP 부족 (쏘울 드링크: 6)'); return; }
      p.mp -= 30; p.redT = 6;
      see('red');
      UI.cutin('red', '빨개맨!', '몸이 빨개졌다 · 주변 피해 + 이동속도 증가', '#e03131', 1300);
      UI.burst('red', 3); UI.sfx('skill');
    } else if (n === 2) {
      if (!S.skills[2]) { UI.toast('서쪽 오메가 연구소의 과거의 케인을 만나 봐'); return; }
      if (p.mp < 25) { UI.toast('MP 부족 (쏘울 드링크: 6)'); return; }
      p.mp -= 25;
      const e = pick(DATA.experiments);
      see('experiment');
      UI.cutin('experiment', '실험맨!', e.name + ' — ' + e.desc, '#7048e8', 1400);
      UI.burst('exp', 2); UI.sfx('skill');
      doExperiment(e.id);
    } else if (n === 3) {
      if (!S.skills[3]) { UI.toast('뭉탱이 조각 3개를 모으면 깨어나'); return; }
      if (p.mp < 55) { UI.toast('MP 부족 (쏘울 드링크: 6)'); return; }
      if (p.omegaT > 0) return;
      p.mp -= 55; p.omegaT = 1.2;
      let dir = p.dir;
      if (S.mouse) { const w = screenToWorld(S.mouse.x, S.mouse.y); const dx = w.x - p.x, dy = w.y - p.y, d = Math.hypot(dx, dy); if (d > 30) dir = { x: dx / d, y: dy / d }; }
      p.beamDir = { x: dir.x, y: dir.y };
      see('omega');
      UI.cutin('omega', '오메가 케인!', '눈에서 레이저', '#2f9e44', 1200);
      UI.burst('omega', 3); UI.sfx('laser');
      S.shake = 8;
    }
  }
  function doExperiment(id) {
    switch (id) {
      case 'big': p.bigT = 7; break;
      case 'small': p.smallT = 7; break;
      case 'heal': p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5); floater(p.x, p.y - 60, '+HP', '#8ce99a', 18); break;
      case 'gold':
        for (let i = 0; i < 12; i++) { const a = rnd() * 7, s = 80 + rnd() * 160; S.picks.push({ x: p.x, y: p.y - 20, kind: 'gold', v: 300 + Math.floor(rnd() * 8) * 100, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0 }); }
        break;
      case 'tp': {
        const pt = World.randomPoint(null, rnd, { x: p.x, y: p.y, min: 300, max: 650 });
        if (pt) { burstParts(p.x, p.y, '#b197fc', 16); p.x = pt[0]; p.y = pt[1]; burstParts(p.x, p.y, '#b197fc', 16); }
        break;
      }
      case 'boom':
        S.shake = 12; UI.sfx('boom'); burstParts(p.x, p.y, '#ff922b', 40, 300, 6);
        for (const m of S.mons.slice()) if (Math.hypot(m.x - p.x, m.y - p.y) < 150 + m.r) damageMon(m, p.atk * 3, null, null, true);
        break;
      case 'ko': see('kodrip'); koPenalty(1, p.x, p.y); UI.react('kodrip', '코 실험 실패... -3000원'); break;
    }
  }
  function useItem(id) {
    if (!S.items[id]) { UI.toast({ chicken: '코코닭 치킨이 없어 (케숙이네 가게)', calm: '진정제가 없어 (케숙이네 가게)', soul: '쏘울 드링크가 없어 (케숙이네 가게)' }[id]); return; }
    if (id === 'chicken') {
      if (p.hp >= p.maxHp) { UI.toast('이미 배불러'); return; }
      S.items.chicken--; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.5);
      floater(p.x, p.y - 60, '코코닭 치킨! +HP', '#ffa94d', 16); UI.burst(['치킨 ㄷㄷ', '코코닭 근본', '먹방'], 2);
      see(iconKey('pool:chicken'));
    } else if (id === 'calm') {
      S.items.calm--; p.hp = Math.min(p.maxHp, p.hp + 25);
      let calmed = false;
      for (const m of S.mons) if (m.boss && Math.hypot(m.x - p.x, m.y - p.y) < 900) { m.rage = false; m.calmT = 8; calmed = true; floater(m.x, m.y - m.r - 60, '진정...', '#a5d8ff', 22); }
      UI.burst(calmed ? ['진정제 ㅋㅋㅋ', '자 조용~', '진정됨'] : ['진정제 왜 먹음 ㅋㅋ'], 3);
      floater(p.x, p.y - 60, '진정제', '#a5d8ff', 16);
      if (calmed) UI.kane('자 조용~');
    } else if (id === 'soul') {
      S.items.soul--; p.mp = p.maxMp;
      floater(p.x, p.y - 60, '쏘울 충전!', '#b197fc', 16); UI.burst(['오옹 쏘울이야 쏘울'], 1);
    }
    UI.sfx('coin');
  }
  function makePet() { S.pet = { x: p.x - 30, y: p.y + 10, walk: 0 }; }

  // ---------- 도네 ----------
  function makeDonation() {
    const r = rnd();
    const inBoss = !!S.boss;
    let nick = UI.randNick(rnd() < 0.3), msg, amount, kind = 'normal', key = null;
    if (r < 0.24) { kind = 'ko'; msg = pick(DATA.donaMsgs) + ' ' + pick(['코', '코코', '왕코', '코코볼', '코 코 코']); amount = (1 + Math.floor(rnd() * 10)) * 1000; }
    else if (r < 0.36) { kind = 'curve'; msg = pick(DATA.curveMsgs); amount = (1 + Math.floor(rnd() * 5)) * 1000; }
    else if (r < 0.47 && !S.mission && !inBoss) { kind = 'mission'; amount = 0; }
    else if (r < 0.57) { kind = 'big'; msg = pick(DATA.donaMsgs); amount = (30 + Math.floor(rnd() * 7) * 10) * 1000; }
    else { msg = pick(DATA.donaMsgs); amount = (1 + Math.floor(rnd() * 20)) * 1000; }
    if (kind === 'mission') {
      const m = makeMission();
      startMission(m, nick);
      UI.donation({ nick, amount: m.reward, msg: `미션: ${m.label} ${m.need}마리 처치 (${m.time}초)`, kane: '미션 받았습니다~', key: 'kehyeop', cls: 'mission' });
      see('kehyeop');
      return;
    }
    const text = nick + ' ' + msg;
    const ko = (text.match(/코/g) || []).length + (text.match(/왕코/g) || []).length;
    const net = amount - ko * 3000;
    let kaneLine;
    const fill = s => s.replace('{nick}', nick).replace('{amt}', amount.toLocaleString('ko-KR')).replace('{ko}', ko)
      .replace('{minus}', (ko * 3000).toLocaleString('ko-KR')).replace('{net}', Math.max(0, net).toLocaleString('ko-KR')).replace('{neg}', Math.abs(net).toLocaleString('ko-KR'));
    if (inBoss) kaneLine = fill(DATA.kaneIngame);
    else if (kind === 'curve') kaneLine = pick(DATA.kaneCurve);
    else if (ko > 0 && net < 0) kaneLine = fill(pick(DATA.kaneKoNeg));
    else if (ko > 0) kaneLine = fill(pick(DATA.kaneKo));
    else kaneLine = fill(pick(DATA.kaneThanks));
    key = ko > 0 ? 'kodrip' : kind === 'curve' ? 'whatisthis' : kind === 'big' ? 'smile' : (pick(ZZAL.poolUse('monster')) || 'smile');
    if (inBoss) key = 'player';
    S.stats.dona += Math.max(0, amount);
    UI.chat(nick, `${won(amount)} 후원: ${msg}`, { cls: 'dona' });
    UI.donation({ nick, amount, msg, kane: kaneLine, key, cls: kind + (net < 0 ? ' neg' : ''), ms: kind === 'curve' ? 4200 : 5600 });
    see(key);
    if (kind === 'curve' && window.speechSynthesis) setTimeout(() => { try { speechSynthesis.cancel(); } catch (_) { } }, 2600);
    UI.kane(kaneLine, 1800);
    if (inBoss) { S.pendingThanks += net; return; }
    if (ko > 0) { S.stats.ko += ko; UI.sfx('ko'); UI.burst('ko', 3); }
    addGold(net, p.x, p.y, ko ? '(코 ' + ko + '개)' : '도네');
    if (kind === 'big' && net >= 30000) {
      p.bow = Math.min(90, Math.floor(net / 1000)); p.bowT = 2.6;
      floater(p.x, p.y - 90, `각도기 ${p.bow}° 인사`, '#ffd43b', 18, 2);
      UI.burst(['각도기 ㄷㄷ', '인사 각도 봐라', '각도기 꺼내'], 3);
    }
  }

  // ---------- 업데이트 ----------
  function update(dt) {
    S.time += dt;
    // 채팅 · 시청자 (언제나)
    S.chatT -= dt;
    if (S.chatT <= 0) {
      S.chatT = 0.5 + rnd() * 1.8;
      const reg = S.region || 'wild';
      const arr = rnd() < 0.22 && DATA.chatEvent.region[reg] ? DATA.chatEvent.region[reg] : DATA.chatIdle;
      UI.chat(UI.randNick(rnd() < 0.15), pick(arr));
    }
    S.viewT -= dt;
    if (S.viewT <= 0) { S.viewT = 2; S.viewers = Math.max(3000, Math.round(S.viewers + (rnd() - 0.48) * 600 - (S.viewers - 13000) * 0.05)); $('#viewers').textContent = S.viewers.toLocaleString('ko-KR'); }
    if (S.mode !== 'play' || blocking()) return;
    S.stats.playTime += dt;
    S.clock += dt;
    S.sorryCd -= dt;
    // 낮밤
    const ph = (S.clock % DAY) / DAY;
    const night = ph > 0.62 && ph < 0.95;
    if (night !== S.night) {
      S.night = night;
      if (night) { UI.burst('night', 4); UI.toast('달이 떴다... 달밤에 피에 미친 케인 주의'); see('bloodmoon'); }
      else UI.burst('morning', 3);
    }
    // 이동
    let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    if (joy.x || joy.y) { mx = joy.x; my = joy.y; }
    if (S.reversed) { mx = -mx; my = -my; }
    let ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; ml = 1; }
    p.moving = ml > 0.15;
    if (p.moving) { p.dir = { x: mx / ml, y: my / ml }; if (Math.abs(mx) > 0.2) p.flip = mx < 0; p.walk += dt * 11; }
    const spd = 165 * (p.redT > 0 ? 1.35 : 1) * (p.smallT > 0 ? 1.5 : 1) * (p.bigT > 0 ? 0.9 : 1);
    if (p.dashT > 0) { p.dashT -= dt; moveEnt(p, p.dashDir.x * 540 * dt, p.dashDir.y * 540 * dt); }
    else if (p.moving) moveEnt(p, mx * spd * dt, my * spd * dt);
    p.atkCd -= dt; p.swing -= dt; p.dashCd -= dt; p.inv -= dt; p.hurtT -= dt; p.critT -= dt; p.bowT -= dt;
    p.redT -= dt; p.bigT -= dt; p.smallT -= dt;
    p.comboT -= dt; if (p.comboT <= 0) p.combo = 0;
    p.mp = Math.min(p.maxMp, p.mp + dt * 4);
    p.quiet += dt;
    if (p.quiet > 5) p.hp = Math.min(p.maxHp, p.hp + dt * 1.5);
    if (p.hp > p.maxHp * 0.5) p.lowWarned = false;
    // 빨개맨 오라
    if (p.redT > 0) {
      p.redTick -= dt;
      if (p.redTick <= 0) { p.redTick = 0.25; for (const m of S.mons.slice()) if (Math.hypot(m.x - p.x, m.y - p.y) < 85 + m.r) damageMon(m, p.atk * 0.45, null, null, true); }
    }
    // 오메가 레이저
    if (p.omegaT > 0) {
      p.omegaT -= dt; p.beamTick -= dt;
      if (p.beamTick <= 0) {
        p.beamTick = 0.08;
        const bx = p.x, by = p.y - 30, L = 430;
        for (const m of S.mons.slice()) {
          const rx = m.x - bx, ry = (m.y - 16) - by;
          const tt = clamp(rx * p.beamDir.x + ry * p.beamDir.y, 0, L);
          const cx = bx + p.beamDir.x * tt, cy = by + p.beamDir.y * tt;
          if (Math.hypot(m.x - cx, m.y - 16 - cy) < m.r + 16) damageMon(m, p.atk * 1.1, null, null, true);
        }
      }
    }
    // 지역
    const reg = World.regionAt(p.x, p.y);
    if (reg.id !== S.region) {
      S.region = reg.id;
      UI.banner(reg.name, reg.sub);
      if (DATA.chatEvent.region[reg.id]) UI.burst(DATA.chatEvent.region[reg.id], 2);
    }
    // 몬스터
    spawnTick(dt);
    bossCheck();
    for (const m of S.mons.slice()) updMon(m, dt);
    // 펫
    if (S.pet) {
      const pt = S.pet;
      const tx = p.x - p.dir.x * 34 - 18, ty = p.y - p.dir.y * 24 + 6;
      pt.x += (tx - pt.x) * Math.min(1, dt * 4); pt.y += (ty - pt.y) * Math.min(1, dt * 4);
      pt.walk += dt * 8;
      S.petT -= dt;
      if (S.petT <= 0) { S.petT = 20 + rnd() * 20; floater(pt.x, pt.y - 40, '헉', '#8ce99a', 16); UI.burst('hantang', 3, 800); }
    }
    // 투사체
    for (const s of S.shots) {
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.from === 'mon' && Math.hypot(s.x - p.x, s.y - (p.y - 16)) < s.r + p.r) {
        s.life = 0;
        if (p.inv > 0 || p.dashT > 0) continue;
        hurtPlayer(s.dmg, null);
        if (s.ko) { koPenalty(1, p.x, p.y); see('kogoemul'); }
        if (s.kind === 'money') { addGold(300, p.x, p.y, '돈 맞음'); }
      }
      if (World.tileAt(Math.floor(s.x / T), Math.floor(s.y / T)) === World.G.DEEP) s.life = 0;
    }
    S.shots = S.shots.filter(s => s.life > 0);
    // 예고 공격
    for (const t of S.teles) {
      t.t += dt;
      if (t.t >= t.max && !t.done) {
        t.done = true;
        if (t.kind === 'circle') t.onEnd && t.onEnd();
        else if (t.kind === 'beam') {
          const ex = Math.cos(t.ang), ey = Math.sin(t.ang);
          const rx = p.x - t.x, ry = (p.y - 16) - t.y;
          const tt = clamp(rx * ex + ry * ey, 0, t.len);
          if (Math.hypot(rx - ex * tt, ry - ey * tt) < 24) hurtPlayer(t.dmg, null);
          t.flash = 0.25;
          S.shake = Math.max(S.shake, 6);
        }
      }
    }
    for (const t of S.teles) if (t.flash != null) t.flash -= dt;
    S.teles = S.teles.filter(t => !t.done || (t.flash != null && t.flash > 0));
    for (const h of S.hazards) {
      h.life -= dt; h.tick -= dt;
      if (h.tick <= 0 && Math.hypot(p.x - h.x, p.y - h.y) < h.r) { h.tick = 0.5; const inv = p.inv; p.inv = 0; hurtPlayer(h.dps * 0.5, null); p.inv = Math.max(p.inv * 0.4, inv); }
    }
    S.hazards = S.hazards.filter(h => h.life > 0);
    // 줍기
    const mag = S.pet ? 230 : 75;
    for (const k of S.picks) {
      k.t += dt;
      k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.9; k.vy *= 0.9;
      const d = Math.hypot(p.x - k.x, p.y - 8 - k.y);
      if (k.t > 0.35 && d < mag) { const s = 520 * dt / Math.max(d, 1); k.x += (p.x - k.x) * Math.min(1, s); k.y += (p.y - 8 - k.y) * Math.min(1, s); }
      if (k.t > 0.35 && d < 22) {
        k.got = true;
        if (k.kind === 'gold') { addGold(k.v, p.x, p.y); if (S.time - S.lastCoinSfx > 0.06) { UI.sfx('coin'); S.lastCoinSfx = S.time; } }
        else if (k.kind === 'piece') getPiece();
        else if (k.kind === 'chicken') { S.items.chicken++; UI.toast('코코닭 치킨을 주웠다!'); UI.sfx('coin'); }
      }
      if (k.kind === 'gold' && k.t > 40) k.got = true;
    }
    S.picks = S.picks.filter(k => !k.got);
    // 파티클 · 글자
    for (const q of S.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92; }
    S.parts = S.parts.filter(q => q.t < q.max);
    for (const f of S.texts) f.t += dt;
    S.texts = S.texts.filter(f => f.t < f.max);
    // 미션 시간
    if (S.mission) {
      S.mission.time -= dt;
      if (S.mission.time <= 0) {
        const lost = Math.round(S.mission.reward * 0.1);
        addGold(-lost, p.x, p.y, '미션 실패');
        UI.react('cry', '미션 실패... 10% 차감');
        UI.kane(`미션 실패... ${won(lost)} 차감합니다`, 300);
        UI.burst(['ㅋㅋㅋㅋ', '미션 실패 ㅋㅋ', '파산'], 3);
        S.mission = null;
      }
    }
    // 도네 · 광고
    S.donaT -= dt;
    if (S.donaT <= 0) { S.donaT = 38 + rnd() * 40; makeDonation(); }
    S.adT -= dt;
    if (S.adT <= 0 && !S.boss) {
      S.adT = 170 + rnd() * 120;
      see('ad');
      UI.burst('ad', 3);
      UI.ad(() => { });
    }
    S.saveT -= dt;
    if (S.saveT <= 0) { S.saveT = 20; save(); }
    S.shake = Math.max(0, S.shake - dt * 30);
  }

  // ---------- 그리기 ----------
  function drawChar(x, y, key, o = {}) {
    const s = o.scale || 1, hr = (o.headR || 17) * s;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(x, y, 13 * s, 5 * s, 0, 0, 7); ctx.fill();
    const ph = o.moving ? Math.sin(o.walk || 0) : 0;
    ctx.fillStyle = o.pants || '#2b2f3a';
    ctx.fillRect(x - 7 * s, y - 12 * s + ph * 2 * s, 5 * s, 12 * s - ph * 2 * s);
    ctx.fillRect(x + 2 * s, y - 12 * s - ph * 2 * s, 5 * s, 12 * s + ph * 2 * s);
    ctx.fillStyle = o.shirt || '#f8f9fa';
    roundRect(x - 10 * s, y - 29 * s, 20 * s, 19 * s, 5 * s);
    if (o.stripes) {
      ctx.fillStyle = o.stripes;
      for (let k = 0; k < 4; k++) ctx.fillRect(x - 10 * s, y - 27 * s + k * 5 * s, 20 * s, 2 * s);
    }
    ctx.fillStyle = o.shirt || '#f8f9fa';
    ctx.fillRect(x - 14 * s, y - 27 * s + ph * 2 * s, 4 * s, 11 * s);
    ctx.fillRect(x + 10 * s, y - 27 * s - ph * 2 * s, 4 * s, 11 * s);
    const hx = x, hy = y - 29 * s - hr * 0.78;
    if (o.bow) {
      ctx.save();
      ctx.translate(x, y - 29 * s);
      ctx.rotate((o.flip ? -1 : 1) * o.bow * Math.PI / 180);
      ctx.translate(-x, -(y - 29 * s));
      ZZAL.drawHead(ctx, key, hx, hy, hr, { flip: o.flip, tint: o.tint, ring: o.ring });
      ctx.restore();
    } else ZZAL.drawHead(ctx, key, hx, hy, hr, { flip: o.flip, tint: o.tint, ring: o.ring });
    if (o.horns) {
      ctx.fillStyle = '#f1f3f5'; ctx.strokeStyle = '#495057'; ctx.lineWidth = 2;
      for (const sg of [-1, 1]) { ctx.beginPath(); ctx.moveTo(hx + sg * hr * 0.5, hy - hr * 0.8); ctx.lineTo(hx + sg * hr * 0.95, hy - hr * 1.5); ctx.lineTo(hx + sg * hr * 0.2, hy - hr * 0.95); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    }
    return hy;
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill();
  }
  function label(x, y, text, color = '#fff', size = 11) {
    ctx.font = `700 ${size}px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)';
    ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.textAlign = 'left';
  }
  function playerFace() {
    if (p.omegaT > 0) return 'omega';
    if (p.redT > 0) return 'red';
    if (p.hurtT > 0) return 'cry';
    if (p.critT > 0) return 'smile';
    return 'player';
  }
  function drawShot(s) {
    switch (s.kind) {
      case 'bullet': ctx.fillStyle = '#212529'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.45, 0, 7); ctx.fill(); break;
      case 'money':
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.t * 8);
        ctx.fillStyle = '#69db7c'; ctx.fillRect(-11, -6, 22, 12); ctx.fillStyle = '#2b8a3e'; ctx.font = '700 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('₩', 0, 4); ctx.textAlign = 'left';
        ctx.restore(); break;
      case 'nose':
        ctx.fillStyle = '#f0b494'; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.8, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a2e22'; ctx.beginPath(); ctx.arc(s.x - 3, s.y + 2, 2, 0, 7); ctx.arc(s.x + 3, s.y + 2, 2, 0, 7); ctx.fill(); break;
      case 'snow': ctx.fillStyle = '#fff'; ctx.strokeStyle = '#a5d8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); ctx.stroke(); break;
      case 'fire': {
        const g = ctx.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r * 1.6);
        g.addColorStop(0, '#fff3bf'); g.addColorStop(0.4, '#ff922b'); g.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 1.6, 0, 7); ctx.fill(); break;
      }
      case 'pout': ctx.fillStyle = '#f783ac'; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.6, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#c2255c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x - s.r * 0.7, s.y); ctx.lineTo(s.x + s.r * 0.7, s.y); ctx.stroke(); break;
      case 'poop': ctx.fillStyle = '#8d6e3f'; ctx.beginPath(); ctx.arc(s.x, s.y + 2, s.r, 0, 7); ctx.arc(s.x, s.y - 4, s.r * 0.7, 0, 7); ctx.fill(); break;
      case 'note': ctx.fillStyle = '#74c0fc'; ctx.font = '700 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♪', s.x, s.y + 7); ctx.textAlign = 'left'; break;
      default: ctx.fillStyle = '#da77f2'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.4, 0, 7); ctx.fill();
    }
  }
  let darkCv = null;
  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!S || !p || S.mode === 'title') return;
    S.cam.x += (p.x - S.cam.x) * 0.18; S.cam.y += (p.y - 20 - S.cam.y) * 0.18;
    const vw = W / zoom, vh = H / zoom;
    const sx = (rnd() - 0.5) * S.shake, sy = (rnd() - 0.5) * S.shake;
    const x0 = S.cam.x - vw / 2 + sx, y0 = S.cam.y - vh / 2 + sy;
    const k = DPR * zoom;
    ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    World.drawGround(ctx, x0, y0, x0 + vw, y0 + vh);
    // 바닥 효과
    for (const h of S.hazards) {
      ctx.fillStyle = 'rgba(130,190,40,.45)'; ctx.beginPath(); ctx.ellipse(h.x, h.y, h.r, h.r * 0.7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,255,120,.5)'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(h.x + Math.sin(S.time * 3 + i * 2) * h.r * 0.5, h.y + Math.cos(S.time * 2 + i) * h.r * 0.3, 4, 0, 7); ctx.fill(); }
    }
    for (const t of S.teles) {
      if (t.kind === 'circle') {
        const a = t.t / t.max;
        ctx.fillStyle = t.color + (0.15 + a * 0.2) + ')'; ctx.beginPath(); ctx.ellipse(t.x, t.y, t.r, t.r * 0.75, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = t.color + '0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(t.x, t.y, t.r * a, t.r * 0.75 * a, 0, 0, 7); ctx.stroke();
      } else if (t.kind === 'beam') {
        ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.ang);
        if (t.done) { ctx.fillStyle = 'rgba(255,230,150,.9)'; ctx.fillRect(0, -16, t.len, 32); }
        else { ctx.fillStyle = `rgba(255,60,60,${0.12 + t.t / t.max * 0.25})`; ctx.fillRect(0, -16, t.len, 32); }
        ctx.restore();
      }
    }
    for (const k2 of S.picks) {
      const bob = Math.sin(S.time * 5 + k2.x) * 3;
      if (k2.kind === 'gold') {
        ctx.fillStyle = '#f59f00'; ctx.beginPath(); ctx.arc(k2.x, k2.y + bob, 7, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(k2.x - 1, k2.y - 1 + bob, 5, 0, 7); ctx.fill();
        ctx.fillStyle = '#e67700'; ctx.font = '700 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('₩', k2.x - 1, k2.y + 2 + bob); ctx.textAlign = 'left';
      } else if (k2.kind === 'piece') {
        ctx.save(); ctx.shadowColor = '#ffd43b'; ctx.shadowBlur = 20;
        ZZAL.drawHead(ctx, 'mungtaengi', k2.x, k2.y - 20 + bob * 2, 18, { ring: '#ffd43b', border: 4 });
        ctx.restore();
        label(k2.x, k2.y + 14, '뭉탱이 조각', '#ffe066', 12);
      } else if (k2.kind === 'chicken') {
        ZZAL.drawHead(ctx, iconKey('pool:chicken'), k2.x, k2.y - 8 + bob, 11);
      }
    }
    // y 정렬 그리기
    const list = [];
    for (const pr of World.propsIn(x0, y0, x0 + vw, y0 + vh)) list.push({ y: pr.y, f: 0, o: pr });
    for (const m of S.mons) if (m.x > x0 - 120 && m.x < x0 + vw + 120 && m.y > y0 - 60 && m.y < y0 + vh + 200) list.push({ y: m.y, f: 1, o: m });
    for (const n of S.npcs) if (!n.invisible && n.x > x0 - 80 && n.x < x0 + vw + 80 && n.y > y0 - 40 && n.y < y0 + vh + 120) list.push({ y: n.y, f: 2, o: n });
    list.push({ y: p.y, f: 3, o: p });
    if (S.pet) list.push({ y: S.pet.y, f: 4, o: S.pet });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      const o = it.o;
      if (it.f === 0) World.drawProp(ctx, o, S.time);
      else if (it.f === 1) drawMon(o);
      else if (it.f === 2) {
        const hy = drawChar(o.x, o.y, o.key, { shirt: npcShirt(o.id), moving: false, flip: o.x > p.x });
        label(o.x, hy - 24 - (o.key === 'kehwang' ? 14 : 0), o.name, '#ffe066', 12);
      } else if (it.f === 3) drawPlayer();
      else if (it.f === 4) {
        drawChar(o.x, o.y, 'hantangdoll', { scale: 0.6, headR: 20, shirt: '#212529', moving: true, walk: o.walk });
      }
    }
    // 투사체 · 레이저
    for (const s of S.shots) drawShot(s);
    if (p.omegaT > 0) {
      const bx = p.x, by = p.y - 30 - 17, L = 430, w = 10 + Math.sin(S.time * 60) * 4;
      ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.atan2(p.beamDir.y, p.beamDir.x));
      const g = ctx.createLinearGradient(0, -w * 2, 0, w * 2);
      g.addColorStop(0, 'rgba(80,255,120,0)'); g.addColorStop(0.5, 'rgba(220,255,220,.95)'); g.addColorStop(1, 'rgba(80,255,120,0)');
      ctx.fillStyle = g; ctx.fillRect(0, -w * 2, L, w * 4);
      ctx.restore();
    }
    for (const q of S.parts) { ctx.globalAlpha = 1 - q.t / q.max; ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
    ctx.globalAlpha = 1;
    for (const f of S.texts) {
      ctx.globalAlpha = Math.min(1, (1 - f.t / f.max) * 2);
      label(f.x, f.y - f.t * 40, f.text, f.color, f.size);
    }
    ctx.globalAlpha = 1;
    // 대화 표시
    const n = !blocking() && nearestNPC();
    if (n) {
      const yy = n.invisible ? n.y - 100 : n.y - 92;
      label(n.x, yy, (isTouch() ? '[대화] ' : '[E] ') + (n.invisible ? n.name : '대화'), '#fff', 13);
    }
    // 밤
    const dk = darkness();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (dk > 0.01) {
      if (!darkCv) darkCv = document.createElement('canvas');
      if (darkCv.width !== cv.width || darkCv.height !== cv.height) { darkCv.width = cv.width; darkCv.height = cv.height; }
      const g = darkCv.getContext('2d');
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, darkCv.width, darkCv.height);
      g.fillStyle = `rgba(14,8,40,${dk})`;
      g.fillRect(0, 0, darkCv.width, darkCv.height);
      g.globalCompositeOperation = 'destination-out';
      const px = (p.x - x0) * k, py = (p.y - 20 - y0) * k, rr = 210 * k;
      const gr = g.createRadialGradient(px, py, rr * 0.2, px, py, rr);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(px, py, rr, 0, 7); g.fill();
      ctx.drawImage(darkCv, 0, 0);
      ctx.fillStyle = `rgba(120,0,30,${dk * 0.12})`; ctx.fillRect(0, 0, cv.width, cv.height);
    }
  }
  function darkness() {
    const ph = (S.clock % DAY) / DAY;
    if (ph < 0.55) return 0;
    if (ph < 0.65) return (ph - 0.55) / 0.1 * 0.6;
    if (ph < 0.92) return 0.6;
    return Math.max(0, (1 - ph) / 0.08 * 0.6);
  }
  function npcShirt(id) {
    return { ketki: '#364fc7', kehwang: '#c92a2a', kesuk: '#f783ac', inn: '#4dabf7', vankane: '#f8f9fa', mukai: '#212529',
      heumman: '#1971c2', kehyeop: '#7048e8', hantang: '#212529', sorry: '#212529', soul: '#ffe066', oldkane: '#1c7ed6', bankrupt: '#adb5bd' }[id] || '#dee2e6';
  }
  function drawPlayer() {
    const blink = p.inv > 0 && Math.floor(S.time * 20) % 2 === 0 && p.dashT <= 0;
    if (blink) ctx.globalAlpha = 0.5;
    if (p.redT > 0) {
      ctx.fillStyle = `rgba(255,40,40,${0.18 + Math.sin(S.time * 12) * 0.06})`;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 10, 85, 60, 0, 0, 7); ctx.fill();
    }
    const scale = p.bigT > 0 ? 1.5 : p.smallT > 0 ? 0.65 : 1;
    const bow = p.bowT > 0 ? p.bow * Math.min(1, p.bowT, (2.6 - p.bowT) * 3) : 0;
    drawChar(p.x, p.y, playerFace(), { scale, moving: p.moving, walk: p.walk, flip: p.flip, shirt: p.redT > 0 ? '#ff8787' : '#f8f9fa',
      stripes: p.redT > 0 ? '#c92a2a' : '#243b6b', bow });
    ctx.globalAlpha = 1;
    if (p.swing > 0) {
      const a = Math.atan2(p.swingDir.y, p.swingDir.x), prog = 1 - p.swing / 0.16;
      ctx.strokeStyle = `rgba(255,255,255,${0.9 - prog * 0.6})`; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(p.x, p.y - 14, 58 * scale, a - 1.1 + prog * 0.5, a + 1.1 * prog); ctx.stroke();
    }
  }
  function drawMon(m) {
    if (m.boss) {
      const s = m.r / 22;
      const hy = drawChar(m.x, m.y, m.face, { scale: s, headR: 22, moving: true, walk: m.walk, flip: m.flip,
        shirt: { chunjat: '#2b8a3e', kogoemul: '#e8b796', halla: '#f1f3f5', dragon: '#212529', jangyeom: '#94d82d', movingman: '#91a7ff', gatpa: '#ffd43b' }[m.id],
        stripes: m.id === 'dragon' ? '#f8f9fa' : null,
        tint: m.hitT > 0 ? 'rgba(255,255,255,.45)' : (m.rage ? 'rgba(255,0,0,.18)' : null), ring: m.rage ? '#ff2b2b' : '#15151c', horns: m.id === 'dragon' });
      if (m.rage) label(m.x, hy - 22 * s - 10, '분노', '#ff6b6b', 14);
      if (m.calmT > 0) label(m.x, hy - 22 * s - 10, '진정...', '#a5d8ff', 14);
      return;
    }
    const tint = m.hitT > 0 ? 'rgba(255,255,255,.5)' : m.tint;
    const hy = drawChar(m.x, m.y, m.face, { scale: m.r / 15, moving: true, walk: m.walk, flip: m.flip, tint,
      shirt: { yellow: '#ffe066', raccoon: '#868e96', coker: '#862e9c', kodrip: '#2b8a3e', experiment: '#e9ecef', bloodmoon: '#5c0011', kearga: '#ffc9c9' }[m.type] || '#495057' });
    if (m.hp < m.maxHp || m.type === 'bloodmoon') {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(m.x - 18, hy - m.r - 18, 36, 5);
      ctx.fillStyle = '#fa5252'; ctx.fillRect(m.x - 18, hy - m.r - 18, 36 * Math.max(0, m.hp / m.maxHp), 5);
      label(m.x, hy - m.r - 22, m.name, m.type === 'bloodmoon' ? '#ff8787' : '#e9ecef', 10);
    }
    if (m.fleeT > 0) label(m.x, hy - m.r - 34, '돈 들고 튐', '#ffe066', 10);
  }

  // ---------- HUD ----------
  const hudCv = $('#hudface'), hudG = hudCv.getContext('2d');
  const mm = $('#minimap'), mmG = mm.getContext('2d');
  function hud() {
    const set = (sel, v) => { const e = $(sel); if (e && e._v !== v) { e._v = v; e.textContent = v; } };
    const bar = (sel, f) => { const e = $(sel); const v = Math.round(clamp(f, 0, 1) * 1000) / 10 + '%'; if (e._v !== v) { e._v = v; e.style.width = v; } };
    const need = Math.round(25 * Math.pow(p.lv, 1.45));
    bar('#hpbar i', p.hp / p.maxHp); bar('#mpbar i', p.mp / p.maxMp); bar('#expbar i', p.exp / need);
    set('#hpbar span', `HP ${Math.ceil(p.hp)} / ${p.maxHp}`);
    set('#mpbar span', `MP ${Math.floor(p.mp)} / ${p.maxMp}`);
    set('#lv', 'Lv.' + p.lv);
    set('#gold', won(p.gold));
    $('#gold').classList.toggle('neg', p.gold < 0);
    set('#pieces', `${S.pieces}/5`);
    set('#it4', S.items.chicken); set('#it5', S.items.calm); set('#it6', S.items.soul);
    $('#sk2').classList.toggle('locked', !S.skills[2]);
    $('#sk3').classList.toggle('locked', !S.skills[3]);
    $('#sk1').classList.toggle('active', p.redT > 0);
    set('#clock', S.night ? '밤' : '낮');
    set('#rev', S.reversed ? '조작 반전!' : '');
    hudG.clearRect(0, 0, 64, 64);
    ZZAL.drawHead(hudG, playerFace(), 32, 32, 29);
    if (S.boss) bar('#bossbar i', S.boss.hp / S.boss.maxHp);
    const mi = $('#mission');
    if (S.mission) {
      mi.classList.remove('hidden');
      set('#mission', `미션: ${S.mission.label} ${S.mission.got}/${S.mission.need} · ${Math.ceil(S.mission.time)}초 · ${won(S.mission.reward)}`);
    } else mi.classList.add('hidden');
  }
  function drawMinimap() {
    const w = mm.width;
    mmG.imageSmoothingEnabled = false;
    const span = 70, s = w / span;
    const cx = p.x / T, cy = p.y / T;
    mmG.fillStyle = '#2b6eb9'; mmG.fillRect(0, 0, w, w);
    mmG.drawImage(World.minimap, cx - span / 2, cy - span / 2, span, span, 0, 0, w, w);
    for (const id of DATA.pieceBosses) {
      if (S.bossesDown[id]) continue;
      const [hx, hy] = bossHome(id);
      const x = clamp((hx / T - cx) * s + w / 2, 6, w - 6), y = clamp((hy / T - cy) * s + w / 2, 6, w - 6);
      mmG.fillStyle = '#ff2d55'; mmG.beginPath(); mmG.arc(x, y, 5, 0, 7); mmG.fill();
    }
    if (S.pieces >= 5 && !S.won) {
      const R = World.BY_ID.station;
      const x = clamp((R.x - cx) * s + w / 2, 6, w - 6), y = clamp((R.y - cy) * s + w / 2, 6, w - 6);
      mmG.fillStyle = '#ffd43b'; mmG.beginPath(); mmG.arc(x, y, 6, 0, 7); mmG.fill();
    }
    for (const m of S.mons) {
      const x = (m.x / T - cx) * s + w / 2, y = (m.y / T - cy) * s + w / 2;
      if (x < 0 || y < 0 || x > w || y > w) continue;
      mmG.fillStyle = m.boss ? '#ff2d55' : '#ff8787'; mmG.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    mmG.fillStyle = '#fff'; mmG.strokeStyle = '#000'; mmG.lineWidth = 2;
    mmG.beginPath(); mmG.arc(w / 2, w / 2, 4, 0, 7); mmG.fill(); mmG.stroke();
  }

  // ---------- 루프 ----------
  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (S && p && S.mode !== 'title') {
      try { update(dt); } catch (err) { console.error(err); }
      render();
      S.hudT -= dt;
      if (S.hudT <= 0) { S.hudT = 0.1; hud(); }
      S.mapT -= dt;
      if (S.mapT <= 0) { S.mapT = 0.25; drawMinimap(); }
    }
    requestAnimationFrame(loop);
  }

  // ---------- 시작 · 타이틀 ----------
  function startGame(cont) {
    const sv = cont ? loadSave() : null;
    S = freshState();
    World.gen(20240601);
    p = newPlayer();
    if (sv) {
      Object.assign(p, sv.p);
      S.pieces = sv.pieces || 0; S.bossesDown = sv.bossesDown || {}; S.items = Object.assign(S.items, sv.items || {});
      S.hasPet = !!sv.hasPet; S.skills = Object.assign(S.skills, sv.skills || {}); S.seen = sv.seen || {};
      S.clock = sv.clock || S.clock; S.stats = Object.assign(S.stats, sv.stats || {}); S.won = !!sv.won; S.soulDay = sv.soulDay != null ? sv.soulDay : -1;
      if (World.blocked(p.x, p.y, 10)) [p.x, p.y] = World.spots.spawn;
    } else {
      try { localStorage.removeItem(SAVE); } catch (_) { }
    }
    if (S.hasPet) makePet();
    setupNPCs();
    S.cam.x = p.x; S.cam.y = p.y;
    S.mode = 'play';
    $('#title').classList.add('hidden');
    document.body.classList.add('playing');
    resize();
    see('title'); see('player');
    UI.burst('start', 6, 2000);
    UI.kane(cont ? '자 조용~ 이어서 갑니다~' : '자 조용~ 뭉탱이 월드 시작합니다~', 600);
    if (!cont) setTimeout(() => UI.toast('옆에 있는 케트키한테 말 걸어봐 ' + (isTouch() ? '[대화]' : '(E)'), 3200), 1500);
    save();
  }
  function toTitle() {
    if (S) S.mode = 'title';
    document.body.classList.remove('playing');
    $('#bossbar').classList.add('hidden');
    $('#title').classList.remove('hidden');
    $('#continue').disabled = !loadSave();
  }
  async function boot() {
    UI.init();
    prefsLoad();
    setupTouch();
    resize();
    const bar = $('#loadbar i'), txt = $('#loadtxt');
    await ZZAL.init((d, n) => { bar.style.width = (d / n * 100) + '%'; txt.textContent = `짤 불러오는 중... ${d}/${n}`; });
    txt.textContent = '준비 완료!';
    $('#loading').classList.add('hidden');
    const ti = $('#titleimg');
    ti.innerHTML = '';
    ti.appendChild(ZZAL.imgEl('title'));
    $('#continue').disabled = !loadSave();
    $('#newgame').onclick = () => {
      if (!loadSave()) return startGame(false);
      UI.modal((box, close) => {
        box.innerHTML = '<h2>새로 시작?</h2><p>저장된 게임이 있어. 새로 시작하면 지워지는데 괜찮아?</p>';
        const row = document.createElement('div'); row.className = 'btnrow';
        const ok = document.createElement('button'); ok.className = 'btn'; ok.textContent = '새로 시작';
        ok.onclick = () => { UI.closeModal(true); startGame(false); };
        const no = document.createElement('button'); no.className = 'btn close'; no.textContent = '취소'; no.onclick = close;
        row.append(ok, no); box.appendChild(row);
      }, { cls: 'help-box' });
    };
    $('#continue').onclick = () => startGame(true);
    $('#zzalbtn').onclick = () => openZzalManager();
    $('#helpbtn').onclick = () => openHelp();
    // 채팅은 타이틀에서도 흐름
    const idle = () => { if (!S || S.mode === 'title') UI.chat(UI.randNick(), pick(DATA.chatEvent.start.concat(DATA.chatIdle))); setTimeout(idle, 900 + rnd() * 1600); };
    idle();
    ZZAL.onChange(() => { const t2 = $('#titleimg'); if (t2) { t2.innerHTML = ''; t2.appendChild(ZZAL.imgEl('title')); } });
    window.__MTW = { get S() { return S; }, get p() { return p; }, startGame, spawnBoss, makeDonation, openGallery, openShop, openQuiz, openGacha, World, skill, kill: m => kill(m) };
    requestAnimationFrame(loop);
  }
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  boot();
})();

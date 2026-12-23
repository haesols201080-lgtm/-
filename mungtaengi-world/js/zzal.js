'use strict';
// =====================================================================
//  짤 시스템
//  - 슬롯(자리)마다 어떤 짤이 어디에 쓰이는지 정의
//  - zzal/list.js(네이버에서 모은 기본 짤) + 사용자가 올린 짤(IndexedDB)
//  - 얼굴 원형 크롭(fx, fy = 얼굴 중심 비율, fz = 크롭 크기) 그리기
// =====================================================================
const ZZAL = (() => {
  const SLOTS = {
    title:       { name: '여기는 뭉탱이월드', where: '타이틀 화면', mood: 'smile', kw: ['뭉탱이월드', '타이틀', 'title'] },
    player:      { name: '케저씨', where: '주인공 얼굴', mood: 'normal', kw: ['케저씨', '플레이어', 'player'] },
    mungtaengi:  { name: '뭉탱이', where: '뭉탱이 조각 · 뭉탱이 몬스터', mood: 'normal', kw: ['뭉탱이', 'mungtaengi'] },
    smile:       { name: '웃는 케인', where: '치명타 · 레벨업 표정', mood: 'smile', kw: ['웃는', '웃음', 'smile'] },
    cry:         { name: '우는 케인', where: '맞았을 때 표정', mood: 'cry', kw: ['우는', '울음', 'cry'] },
    halla:       { name: '할아방탱이', where: '설원 보스', mood: 'angry', kw: ['할아방탱이', '할아뭉탱이', 'halla'] },
    movingman:   { name: '무빙맨', where: '최종 보스 1페이즈', mood: 'shock', kw: ['무빙맨', 'movingman'] },
    chunjat:     { name: '춘잣', where: '숲 보스', mood: 'shock', kw: ['춘잣', 'chunjat'] },
    gatpa:       { name: '갓파게슝', where: '최종 보스 2페이즈', mood: 'shock', kw: ['갓파게슝', '영도', 'gatpa'] },
    omega:       { name: '오메가 케인', where: '스킬 3 · 레이저', mood: 'angry', kw: ['오메가', 'omega'] },
    red:         { name: '빨개맨', where: '스킬 1', mood: 'angry', kw: ['빨개맨', 'red'] },
    yellow:      { name: '노랑맨', where: '빠른 몬스터', mood: 'normal', kw: ['노랑맨', 'yellow'] },
    experiment:  { name: '실험맨', where: '스킬 2 · 실험체 몬스터', mood: 'shock', kw: ['실험맨', '실험', 'experiment'] },
    bloodmoon:   { name: '달밤에 피에 미친 케인', where: '밤에만 나오는 몬스터', mood: 'angry', kw: ['달밤', '피에미친', '피에 미친', 'bloodmoon'] },
    raccoon:     { name: '라쿤', where: '돈 훔치는 몬스터', mood: 'normal', kw: ['라쿤', 'raccoon'] },
    coker:       { name: '코커', where: '총 쏘는 몬스터', mood: 'smile', kw: ['코커', 'koker', 'coker'] },
    kogoemul:    { name: '은평구 코괴물', where: '사막 보스', mood: 'shock', kw: ['코괴물', 'kogoemul'] },
    mukai:       { name: '무카이', where: '뽑기 NPC', mood: 'shock', kw: ['무카이', 'mukai'] },
    heumman:     { name: '흐음맨', where: '퀴즈 NPC', mood: 'normal', kw: ['흐음맨', '흐음', 'heumman'] },
    kehwang:     { name: '케황', where: '왕 NPC (왕관은 게임이 씌움)', mood: 'smile', kw: ['케황', 'kehwang'] },
    kesuk:       { name: '케숙이', where: '상점 NPC', mood: 'smile', kw: ['케숙이', '케숙', 'kesuk'] },
    kearga:      { name: '케아가', where: '아가 몬스터', mood: 'cry', kw: ['케아가', '아가', 'kearga'] },
    oldkane:     { name: '과거의 케인', where: '연구소 NPC', mood: 'smile', kw: ['과거', '옛날', 'oldkane'] },
    kehyeop:     { name: '케협', where: '미션 게시판 NPC', mood: 'normal', kw: ['케협', '케인tv', 'kehyeop'] },
    dragon:      { name: '은평구의 용', where: '도시 보스', mood: 'angry', kw: ['은평구의용', '은평구의 용', 'dragon'] },
    jangyeom:    { name: '장염신선', where: '늪 보스', mood: 'cry', kw: ['장염', '신선', 'jangyeom'] },
    vankane:     { name: '반 케인', where: '미술관 큐레이터', mood: 'normal', kw: ['반케인', '반 케인', '피자', 'vankane'] },
    ad:          { name: '광고 뿅', where: '광고 팝업', mood: 'smile', kw: ['광고', 'ad'] },
    bankrupt:    { name: '파산 케인', where: '빚쟁이 · 파산 화면', mood: 'cry', kw: ['파산', 'bankrupt'] },
    kodrip:      { name: '코드립', where: '코 도네 · 돈 뱉는 몬스터', mood: 'shock', kw: ['코드립', 'kodrip'] },
    ketki:       { name: '케트키', where: '튜토리얼 NPC', mood: 'normal', kw: ['케트키', 'ketki'] },
    soul:        { name: '쏘울 케인', where: '음유시인 NPC', mood: 'smile', kw: ['쏘울', 'soul'] },
    answer:      { name: '정답 케인', where: '퀴즈 정답', mood: 'smile', kw: ['정답', 'answer'] },
    whatisthis:  { name: '이게 뭐야 이게 인마', where: '퀴즈 오답 · 황당할 때', mood: 'shock', kw: ['이게뭐야', '이게 뭐야', 'whatisthis'] },
    sleep:       { name: '잤어...', where: '여관', mood: 'sleep', kw: ['잤어', '잠', 'sleep'] },
    ending:      { name: '케인 등신대', where: '엔딩', mood: 'smile', kw: ['엔딩', '등신대', 'ending'] },
    sorry:       { name: '죄송합니다', where: '사망 · 사과맨', mood: 'cry', kw: ['죄송', 'sorry'] },
    ansorry:     { name: '안죄송하다', where: '사과맨을 때렸을 때', mood: 'angry', kw: ['안죄송', 'ansorry'] },
    hantang:     { name: '한탕이', where: '한탕이 NPC', mood: 'cute', kw: ['한탕이', 'hantang', 'alti'] },
    hantangdoll: { name: '한탕이 인형', where: '상점 · 펫', mood: 'cute', kw: ['한탕이인형', '인형', 'doll'] },
    contract:    { name: '계약서 깠다구!!', where: '한탕이 해명 컷인', mood: 'angry', kw: ['계약서', '깠다구', 'contract'] },
  };

  // 기본 짤 풀(도감·몬스터·광고판 등에 섞어 쓰는 짤) 이름
  const POOL_NAMES = [
    '치킨 먹방 케인', '치킨 삼형제', '코코닭 치킨 은평구점', '마징가 코', '정장 케인', '따봉 이모지 케인',
    '아무데서나 하지말라고', '입 벌린 케인 (움짤)', '뭉탱이로...', '줄무늬 절규', '회색티 절규', '눈 감은 케인',
    '오열 케인', '한계임박', '방송 중 케인', '케인TV 아이고난', '데칼코마니 케인', '트위치 시절 케인',
    '케인코미어싱', '후원 점지', '뭉냥이', '초록 절규', '뭉탱이가... 유리게슝?!', '알벨로 산책',
    '무빙맨 (다른 컷)', '화난 한탕이', 'VIRTUAL BJ HANTANG', '한탕이 뮤직', '고양이 한탕이', '하트 알벨로',
    '십자가 케인', '흰자 케인', '정면 케인', '이질감 때문에!', '최고난이도 컴까기', '울버린 케인',
    '알벨로 토크', '꿀잠 케인', '뭉탱몬스터', '케경호', '눈 가린 케인',
  ];
  // 짤 맞추기 · 도감에 쓰는 '사진에 실제로 보이는 것' 이름.
  // 슬롯 이름은 게임 속 배역이라, 기본 짤이 그 밈 원본이 아닐 수 있음 (대역 얼굴).
  // [사진 이름, 퀴즈에 내도 되는지] — 캡션이 있거나 누가 봐도 그 밈인 짤만 퀴즈로 냄
  const PIC = {
    title: ['여기는 뭉탱이월드', 1], player: ['회색티 케인', 0], mungtaengi: ['정면 케인 클로즈업', 0],
    smile: ['활짝 웃는 케인', 0], cry: ['눈 감고 우는 케인', 0], halla: ['줄무늬티 절규 (코리안지니)', 0],
    movingman: ['무빙맨', 1], chunjat: ['흰자 뜨고 혀 내민 케인', 0], gatpa: ['이전 영도를 보셨군요!', 1],
    omega: ['눈에서 초록 빛 나는 케인', 0], red: ['빨갛게 물든 케인', 0], yellow: ['노랗게 물든 케인', 0],
    experiment: ['눈 까뒤집는 케인', 0], bloodmoon: ['줄무늬티 절규 (멀리서)', 0], raccoon: ['먹방하다 고개 돌린 케인', 0],
    coker: ['코커 오프닝 무대', 1], kogoemul: ['은평구 코괴물 사건', 1], mukai: ['두 팔 벌려 외치는 케인', 0],
    heumman: ['턱 만지는 케인', 0], kehwang: ['고개 젖힌 케인', 0], kesuk: ['케숙이', 1], kearga: ['울먹이는 케인', 0],
    oldkane: ['과거의 케인', 1], kehyeop: ['케인 TV', 1], dragon: ['이 악문 케인', 0],
    jangyeom: ['그 스트레스가', 1], vankane: ['피자 뭉탱이', 1], ad: ['즐겨봐 광고 케인', 1],
    bankrupt: ['입 벌리고 절규하는 케인', 0], kodrip: ['돈 뱉는 왕코 케인', 1], ketki: ['케트키 스페셜', 1],
    soul: ['젓가락 들고 웃는 케인', 0], answer: ['두 손 따봉 (RVELO)', 1], whatisthis: ['뭐야 이게 인마', 1],
    sleep: ['피곤한 케인', 0], ending: ['케인 등신대', 1], sorry: ['케인 죄송합니다', 1], ansorry: ['안죄송하다', 1],
    hantang: ['한탕이', 1], hantangdoll: ['한탕이 인형', 1], contract: ['계약서 깠다구!!', 1],
  };
  // 풀 짤 중 퀴즈로 내는 것 (비슷한 사진끼리 헷갈리는 건 뺌)
  const POOL_QUIZ = [0, 1, 2, 3, 5, 6, 8, 9, 13, 16, 18, 19, 20, 22, 25, 26, 27, 28, 29, 30, 31, 33, 34, 35, 37, 38, 39];
  // 풀 짤을 어디에 쓸지 (인덱스는 zzal/list.js 의 pool 순서)
  const POOL_USE = {
    monster: [0, 1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 30, 31, 32, 33, 34, 35, 36, 39, 40],
    chicken: 2, robot: 3, alti: [25, 26, 27, 28], rvelo: [23, 24, 29, 36], arcade: [33, 34],
    mungsign: 22, inn: 37, kanetv: 15, twitch: 17, cross: 30, mungmon: 38, kegyeongho: 39,
  };

  const LIST = window.ZZAL_LIST || {};
  const BASE_POOL = Array.isArray(LIST.pool) ? LIST.pool : [];
  const entries = {};          // key -> { src, fx, fy, fz, img, thumb, gif, user }
  let userPoolKeys = [];       // 사용자가 올린 '랜덤 풀' 짤
  const listeners = [];

  // ---------- IndexedDB ----------
  const DB = 'mungtaengi-world', STORE = 'zzal';
  function idb() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbTx(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, mode);
      const st = tx.objectStore(STORE);
      const out = fn(st);
      tx.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      tx.onerror = () => rej(tx.error);
    });
  }
  async function idbAll() {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readonly');
      const st = tx.objectStore(STORE);
      const out = {};
      const cur = st.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) { out[c.key] = c.value; c.continue(); } else res(out);
      };
      cur.onerror = () => rej(cur.error);
    });
  }

  // ---------- 로딩 ----------
  function baseOf(key) {
    if (key.startsWith('pool:')) return BASE_POOL[+key.slice(5)] || null;
    return LIST[key] || null;
  }
  function makeThumb(im) {
    const M = 256, s = Math.min(1, M / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * s));
    c.height = Math.max(1, Math.round(im.naturalHeight * s));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  function load(key, rec) {
    const base = baseOf(key);
    const prev = entries[key];
    if (prev && prev.objUrl) setTimeout(() => URL.revokeObjectURL(prev.objUrl), 4000);
    const e = entries[key] = { src: null, fx: 0.5, fy: 0.42, fz: 0.85, img: null, thumb: null, gif: false, user: false, name: null };
    if (rec && rec.blob) {
      e.src = e.objUrl = URL.createObjectURL(rec.blob);
      e.user = true; e.gif = rec.blob.type === 'image/gif'; e.name = rec.name || null;
      e.fx = 0.5; e.fy = 0.45; e.fz = 0.9;
    } else if (base) {
      e.src = base.src; e.gif = /\.gif$/i.test(base.src);
      if (base.fx != null) { e.fx = base.fx; e.fy = base.fy; e.fz = base.fz; }
    }
    if (!e.src) return Promise.resolve();
    return new Promise(res => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { e.img = im; try { e.thumb = makeThumb(im); } catch (_) { e.thumb = null; } res(); };
      im.onerror = () => { e.src = null; res(); };
      im.src = e.src;
    });
  }
  async function init(onProgress) {
    let user = {};
    try { user = await idbAll(); } catch (_) { user = {}; }
    userPoolKeys = Object.keys(user).filter(k => k.startsWith('upool:'));
    const keys = [...Object.keys(SLOTS), ...BASE_POOL.map((_, i) => 'pool:' + i), ...userPoolKeys];
    let done = 0;
    await Promise.all(keys.map(k => load(k, user[k]).then(() => { done++; onProgress && onProgress(done, keys.length); })));
  }

  // ---------- 조회 ----------
  const has = key => !!(entries[key] && entries[key].thumb);
  const url = key => (entries[key] && entries[key].src) || null;
  const isGif = key => !!(entries[key] && entries[key].gif);
  function label(key) {
    if (SLOTS[key]) return SLOTS[key].name;
    if (key.startsWith('pool:')) return POOL_NAMES[+key.slice(5)] || ('케인 짤 #' + (+key.slice(5) + 1));
    if (key.startsWith('upool:')) return (entries[key] && entries[key].name) || '내가 넣은 짤';
    return key;
  }
  // 사진에 실제로 보이는 것 (사용자가 직접 넣은 짤은 그 자리 이름 그대로)
  function picName(key) {
    const e = entries[key];
    if (e && e.user) return label(key);
    if (PIC[key]) return PIC[key][0];
    return label(key);
  }
  function quizKeys() {
    const out = [];
    for (const k of Object.keys(SLOTS)) {
      if (!has(k)) continue;
      if ((entries[k] && entries[k].user) || (PIC[k] && PIC[k][1])) out.push(k);
    }
    for (const i of POOL_QUIZ) if (has('pool:' + i)) out.push('pool:' + i);
    for (const k of userPoolKeys) if (has(k)) out.push(k);
    // 이름이 겹치면 하나만
    const seen = new Set();
    return out.filter(k => { const n = picName(k); if (seen.has(n)) return false; seen.add(n); return true; });
  }
  const poolKeys = () => [...BASE_POOL.map((_, i) => 'pool:' + i), ...userPoolKeys].filter(has);
  function poolUse(kind) {
    const v = POOL_USE[kind];
    const arr = (Array.isArray(v) ? v : [v]).map(i => 'pool:' + i).filter(has);
    if (kind === 'monster') arr.push(...userPoolKeys.filter(has));
    return arr;
  }
  const allKeys = () => [...Object.keys(SLOTS), ...poolKeys()];

  // ---------- 그리기 ----------
  function cropRect(e, w, h, zoom = 1) {
    let s = Math.min(w, h, e.fz * Math.min(w, h) / zoom);
    let sx = e.fx * w - s / 2, sy = e.fy * h - s / 2;
    sx = Math.max(0, Math.min(w - s, sx));
    sy = Math.max(0, Math.min(h - s, sy));
    return [sx, sy, s];
  }
  // 원형 얼굴
  function drawHead(ctx, key, x, y, r, o = {}) {
    const e = entries[key];
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (e && e.thumb) {
      ctx.save();
      ctx.clip();
      const t = (o.hi && e.img && e.img.naturalWidth) ? e.img : e.thumb;
      const tw = t.naturalWidth || t.width, th = t.naturalHeight || t.height;
      const [sx, sy, s] = cropRect(e, tw, th, o.zoom || 1);
      if (o.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
      ctx.drawImage(t, sx, sy, s, s, x - r, y - r, r * 2, r * 2);
      if (o.tint) { ctx.fillStyle = o.tint; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
      ctx.restore();
    } else {
      drawPlaceholder(ctx, (SLOTS[key] && SLOTS[key].mood) || 'normal', x, y, r);
      if (o.tint) { ctx.save(); ctx.clip(); ctx.fillStyle = o.tint; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = o.border != null ? o.border : Math.max(1.5, r * 0.09);
    ctx.strokeStyle = o.ring || '#15151c';
    ctx.stroke();
    ctx.restore();
    if ((key === 'kehwang' && !o.noCrown) || o.crown) drawCrown(ctx, x, y - r * 0.92, r * 0.9);
  }
  // 사각형(광고판·액자): 꽉 채우기
  function drawRect(ctx, key, x, y, w, h, hi) {
    const e = entries[key];
    if (!(e && e.thumb)) {
      ctx.fillStyle = '#e8e2d0'; ctx.fillRect(x, y, w, h);
      drawPlaceholder(ctx, (SLOTS[key] && SLOTS[key].mood) || 'normal', x + w / 2, y + h / 2, Math.min(w, h) * 0.38);
      return;
    }
    const t = (hi && e.img && e.img.naturalWidth) ? e.img : e.thumb;
    const tw = t.naturalWidth || t.width, th = t.naturalHeight || t.height;
    const sc = Math.max(w / tw, h / th);
    const cw = w / sc, chh = h / sc;
    let sx = e.fx * tw - cw / 2, sy = e.fy * th - chh / 2;
    sx = Math.max(0, Math.min(tw - cw, sx)); sy = Math.max(0, Math.min(th - chh, sy));
    ctx.drawImage(t, sx, sy, cw, chh, x, y, w, h);
  }
  // 픽셀화(흐음맨 퀴즈)
  function drawPixel(ctx, key, w, h, px) {
    const e = entries[key];
    ctx.clearRect(0, 0, w, h);
    if (!(e && e.thumb)) { drawPlaceholder(ctx, 'normal', w / 2, h / 2, Math.min(w, h) * 0.4); return; }
    const t = e.thumb;
    const sc = Math.min(w / t.width, h / t.height);
    const dw = t.width * sc, dh = t.height * sc;
    const sw = Math.max(2, Math.round(dw / px)), sh = Math.max(2, Math.round(dh / px));
    const tmp = drawPixel.tmp || (drawPixel.tmp = document.createElement('canvas'));
    tmp.width = sw; tmp.height = sh;
    const tc = tmp.getContext('2d');
    tc.imageSmoothingEnabled = true;
    tc.drawImage(t, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh);
    ctx.imageSmoothingEnabled = true;
  }
  function drawCrown(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#7a5200'; ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, s * 0.18);
    ctx.lineTo(-s * 0.6, -s * 0.32); ctx.lineTo(-s * 0.3, -s * 0.05);
    ctx.lineTo(0, -s * 0.45); ctx.lineTo(s * 0.3, -s * 0.05);
    ctx.lineTo(s * 0.6, -s * 0.32); ctx.lineTo(s * 0.55, s * 0.18);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e8354a';
    ctx.beginPath(); ctx.arc(0, -s * 0.02, s * 0.08, 0, 7); ctx.fill();
    ctx.restore();
  }
  // 짤이 없을 때: 케인 느낌의 만화 얼굴 (바가지 머리 + 동그란 안경)
  function drawPlaceholder(ctx, mood, x, y, r) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = mood === 'cute' ? '#ffe6d5' : '#f3cfae';
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = '#1d1a1f';
    ctx.beginPath(); ctx.ellipse(x, y - r * 0.55, r * 1.05, r * 0.62, 0, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - r * 1.05, y - r * 0.6, r * 2.1, r * 0.28);
    ctx.strokeStyle = '#333'; ctx.lineWidth = Math.max(1, r * 0.07);
    const ey = y - r * 0.05, ex = r * 0.38, er = r * 0.26;
    ctx.beginPath(); ctx.arc(x - ex, ey, er, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + ex, ey, er, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - ex + er, ey); ctx.lineTo(x + ex - er, ey); ctx.stroke();
    ctx.fillStyle = '#222';
    if (mood === 'sleep' || mood === 'smile') {
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath(); ctx.arc(x - ex, ey + er * 0.2, er * 0.45, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + ex, ey + er * 0.2, er * 0.45, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      const pr = mood === 'shock' ? er * 0.18 : er * 0.3;
      ctx.beginPath(); ctx.arc(x - ex, ey, pr, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x + ex, ey, pr, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#e0a58a';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.2, r * 0.13, r * 0.18, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5a2a2a'; ctx.fillStyle = '#5a2a2a'; ctx.lineWidth = Math.max(1, r * 0.07);
    const my = y + r * 0.55;
    ctx.beginPath();
    if (mood === 'smile' || mood === 'cute') { ctx.arc(x, my - r * 0.1, r * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    else if (mood === 'cry') { ctx.arc(x, my + r * 0.1, r * 0.22, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
      ctx.fillStyle = '#6cc4ff'; ctx.fillRect(x - ex - r * 0.05, ey + er, r * 0.1, r * 0.35); ctx.fillRect(x + ex - r * 0.05, ey + er, r * 0.1, r * 0.35); }
    else if (mood === 'shock' || mood === 'angry') { ctx.ellipse(x, my, r * 0.16, r * 0.2, 0, 0, 7); ctx.fill(); }
    else if (mood === 'sleep') { ctx.moveTo(x - r * 0.15, my); ctx.lineTo(x + r * 0.15, my); ctx.stroke(); }
    else { ctx.moveTo(x - r * 0.2, my); ctx.lineTo(x + r * 0.2, my); ctx.stroke(); }
    ctx.restore();
  }

  // DOM 이미지 (GIF 는 움직이게)
  function imgEl(key, cls) {
    const src = url(key);
    if (src) {
      const im = document.createElement('img');
      im.src = src; im.alt = label(key); im.draggable = false;
      if (cls) im.className = cls;
      return im;
    }
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    if (cls) c.className = cls;
    drawPlaceholder(c.getContext('2d'), (SLOTS[key] && SLOTS[key].mood) || 'normal', 80, 80, 78);
    return c;
  }

  // ---------- 업로드 ----------
  function guessSlot(filename) {
    const n = filename.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[_\-]+/g, ' ');
    const flat = n.replace(/\s+/g, '');
    let best = null, bestLen = 0;
    for (const [k, s] of Object.entries(SLOTS)) {
      for (const w of s.kw) {
        const ww = w.toLowerCase();
        if ((n.includes(ww) || flat.includes(ww.replace(/\s+/g, ''))) && ww.length > bestLen) { best = k; bestLen = ww.length; }
      }
    }
    return best;
  }
  async function setUser(key, blob, name) {
    const rec = { blob, name: name || null };
    try { await idbTx('readwrite', st => st.put(rec, key)); } catch (_) { /* 저장 실패해도 이번 판에는 쓰기 */ }
    if (key.startsWith('upool:') && !userPoolKeys.includes(key)) userPoolKeys.push(key);
    await load(key, rec);
    listeners.forEach(f => f(key));
  }
  async function resetUser(key) {
    try { await idbTx('readwrite', st => st.delete(key)); } catch (_) { }
    if (key.startsWith('upool:')) {
      userPoolKeys = userPoolKeys.filter(k => k !== key);
      delete entries[key];
    } else await load(key, null);
    listeners.forEach(f => f(key));
  }
  async function bulkUpload(files) {
    const report = [];
    let n = 0;
    for (const f of files) {
      if (!/^image\//.test(f.type)) continue;
      const slot = guessSlot(f.name);
      if (slot) { await setUser(slot, f, f.name); report.push([f.name, SLOTS[slot].name]); }
      else {
        const k = 'upool:' + Date.now().toString(36) + '-' + (n++);
        await setUser(k, f, f.name.replace(/\.[a-z0-9]+$/i, ''));
        report.push([f.name, '랜덤 풀']);
      }
    }
    return report;
  }

  // 짤 관리 화면 (모달 안에 그림)
  function buildManager(root, onClose) {
    root.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'zm-head';
    head.innerHTML = '<h2>짤 관리</h2><p>슬롯마다 기본으로 네이버에서 모은 케인 짤이 들어가 있어. 바꾸고 싶으면 그 칸에 올리면 되고, ' +
      '여러 장을 한 번에 올리면 파일 이름(예: <b>춘잣.gif</b>, <b>케숙이.png</b>)으로 자리를 찾아서 넣어줘. 자리를 못 찾은 짤은 몬스터·뽑기에 쓰는 랜덤 풀로 들어가.</p>';
    const bulk = document.createElement('label');
    bulk.className = 'btn';
    bulk.innerHTML = '여러 장 한번에 올리기<input type="file" accept="image/*" multiple hidden>';
    const rep = document.createElement('div');
    rep.className = 'zm-report';
    bulk.querySelector('input').onchange = async ev => {
      const r = await bulkUpload([...ev.target.files]);
      rep.textContent = r.length ? r.map(([f, s]) => f + ' → ' + s).join(' · ') : '이미지가 없어';
      draw();
    };
    head.appendChild(bulk); head.appendChild(rep);
    const close = document.createElement('button');
    close.className = 'btn close'; close.textContent = '닫기';
    close.onclick = onClose;
    head.appendChild(close);
    root.appendChild(head);
    const grid = document.createElement('div');
    grid.className = 'zm-grid';
    root.appendChild(grid);
    function cell(key, desc) {
      const d = document.createElement('div');
      d.className = 'zm-cell' + (entries[key] && entries[key].user ? ' user' : '');
      const c = document.createElement('canvas');
      c.width = c.height = 96;
      drawHead(c.getContext('2d'), key, 48, 48, 44);
      d.appendChild(c);
      const t = document.createElement('div');
      t.className = 'zm-name';
      t.innerHTML = '<b></b><small></small>';
      t.querySelector('b').textContent = label(key);
      t.querySelector('small').textContent = desc;
      d.appendChild(t);
      const up = document.createElement('label');
      up.className = 'mini';
      up.innerHTML = '바꾸기<input type="file" accept="image/*" hidden>';
      up.querySelector('input').onchange = async ev => {
        const f = ev.target.files[0];
        if (f) { await setUser(key, f, f.name); draw(); }
      };
      d.appendChild(up);
      if (entries[key] && entries[key].user) {
        const rs = document.createElement('button');
        rs.className = 'mini'; rs.textContent = key.startsWith('upool:') ? '삭제' : '기본으로';
        rs.onclick = async () => { await resetUser(key); draw(); };
        d.appendChild(rs);
      }
      return d;
    }
    function draw() {
      grid.innerHTML = '';
      for (const [k, s] of Object.entries(SLOTS)) grid.appendChild(cell(k, s.where));
      for (const k of userPoolKeys) grid.appendChild(cell(k, '랜덤 풀 (내가 넣음)'));
    }
    draw();
  }

  return {
    SLOTS, POOL_NAMES, init, has, url, isGif, label, picName, quizKeys, poolKeys, poolUse, allKeys,
    drawHead, drawRect, drawPixel, drawPlaceholder, drawCrown, imgEl,
    guessSlot, setUser, resetUser, bulkUpload, buildManager,
    isUser: k => !!(entries[k] && entries[k].user),
    onChange: f => listeners.push(f),
  };
})();

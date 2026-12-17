// ===================== UI: toasts, fades, dialogue, objective, the laptop OS (browser, mail, meet, IDE, chat, terminal, docs, calendar, report) =====================
function toast(title, body, ic = 'i', color = '#d97757', ms = 7000) {
  const box = $('#toasts'); if (!box) return;
  const t = el('div', 'toast', `<div class="ic" style="background:${color}">${esc(ic)}</div><div><b>${esc(title)}</b>${esc(body)}</div>`);
  box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.style.transition = 'opacity .5s'; t.style.opacity = 0; setTimeout(() => t.remove(), 600); }, ms);
}
// fade to black, run fn while the screen is dark, fade back in; input is blocked meanwhile
function fadeTo(fn, hold = .45) {
  return new Promise(res => {
    const f = $('#fade'); ENG.block++; f.style.opacity = 1;
    setTimeout(async () => { try { await fn(); } finally { setTimeout(() => { f.style.opacity = 0; ENG.block = Math.max(0, ENG.block - 1); res(); }, hold * 1000); } }, 650);
  });
}
// full-screen title card ("2027년 2월 1일 월요일 · 샌프란시스코")
function card(h, p = '', small = '', ms = 3200) {
  return new Promise(res => { const c = $('#card'); c.querySelector('h1').textContent = h; c.querySelector('p').textContent = p; c.querySelector('small').textContent = small; c.classList.add('on'); ENG.block++;
    setTimeout(() => { c.classList.remove('on'); ENG.block = Math.max(0, ENG.block - 1); setTimeout(res, 500); }, ms); });
}
function setObj(t) { const e = $('#hud-obj'); if (!e) return; if (!t) { e.classList.add('hidden'); return; } e.innerHTML = esc(t); e.classList.remove('hidden'); GAME.obj = t; }
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- game state & save ----------
const GAME = { stage: 'title', flags: {}, score: { mission: 0, honesty: 0, collab: 0, craft: 0, ai: 0 }, clock: Date.UTC(2026, 10, 20, 13, 40), mail: [], chat: null, avail: [], role: null, notes: [] };
function addScore(k, v) { GAME.score[k] = (GAME.score[k] || 0) + v; }
function saveGame() { try { localStorage.setItem('antsim.save', JSON.stringify({ stage: GAME.stage, flags: GAME.flags, score: GAME.score, role: GAME.role, notes: GAME.notes, name: GAME.name, me: GAME.me, saved: Date.now() })); } catch (e) { } }
function loadGame() { try { return JSON.parse(localStorage.getItem('antsim.save') || 'null'); } catch (e) { return null; } }
// clock shown on the laptop: the story sets it; it is local time where the player is
const TZ = { seoul: 'Asia/Seoul', sf: 'America/Los_Angeles' };
function clockStr(ms = GAME.clock, tz = GAME.tz || TZ.seoul, o = {}) {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: tz, month: o.date ? 'long' : undefined, day: o.date ? 'numeric' : undefined, weekday: o.date ? 'short' : undefined, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));
}

// ---------- dialogue ----------
// await say(who, text, { role, en, src, choices:[{t, v, tag}] }) → resolves with the chosen v (or true)
const DLG = { open: false, adv: null };
function say(who, text, o = {}) {
  return new Promise(res => {
    const d = $('#dlg'); DLG.open = true; if (!o.keepBlock) ENG.block++;
    const host = o.meet ? document.querySelector('#laptop .meet') : null;
    if (host) { host.appendChild(d); d.classList.add('inmeet'); } else if (d.parentElement !== document.body) { document.body.appendChild(d); d.classList.remove('inmeet'); }
    d.querySelector('.who').innerHTML = `${esc(who)}${o.role ? `<span>${esc(o.role)}</span>` : ''}`;
    const tx = d.querySelector('.txt'); tx.textContent = text;
    const en = d.querySelector('.en'); en.classList.toggle('hidden', !o.en); en.textContent = o.en || '';
    const sr = d.querySelector('.src'); sr.classList.toggle('hidden', !o.src); sr.innerHTML = o.src ? '출처: ' + o.src : '';
    const ch = d.querySelector('.choices'); ch.innerHTML = '';
    const done = v => { DLG.adv = null; DLG.open = false; d.classList.add('hidden'); if (!o.keepBlock) ENG.block = Math.max(0, ENG.block - 1); if (host) document.body.appendChild(d); d.classList.remove('inmeet'); AUDIO.click(); res(v); };
    if (o.choices) {
      releasePointer();
      o.choices.forEach((c, i) => { const b = el('button', '', `<em>${i + 1}</em>${esc(c.t)}`); b.onclick = e => { e.stopPropagation(); done(c.v ?? i); }; ch.appendChild(b); });
      DLG.adv = k => { const n = +k; if (n >= 1 && n <= o.choices.length) done(o.choices[n - 1].v ?? n - 1); };
      d.querySelector('.hint').textContent = '숫자 키 또는 클릭으로 선택';
    } else {
      DLG.adv = k => { if (k === 'next') done(true); };
      d.onclick = () => { if (DLG.adv && !o.choices) DLG.adv('next'); };
      d.querySelector('.hint').textContent = '클릭 · Space로 넘기기';
    }
    d.classList.remove('hidden');
  });
}
addEventListener('keydown', e => {
  if (!DLG.open || !DLG.adv) return;
  if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') { e.preventDefault(); DLG.adv('next'); }
  else if (/^Digit[1-9]$/.test(e.code)) DLG.adv(e.code.slice(5));
});
// a sequence of lines by one speaker
async function lines(who, arr, o = {}) { for (const t of arr) await say(who, t, o); }

// ---------- laptop OS ----------
const LAP = { open: false, app: null, onClose: null, url: null, mailSel: null, chatSel: null, badge: {} };
const APPS = {}; // name → { ic, color, title, render(body, win) }
function openLaptop(app, onClose) {
  LAP.open = true; LAP.onClose = onClose || null; ENG.block++; releasePointer();
  $('#laptop').classList.remove('hidden'); $('#hud').classList.add('dim');
  lapGo(app || LAP.app || GAME.avail[0]);
}
function closeLaptop() {
  if (!LAP.open || GAME.lapLock) return; LAP.open = false; $('#laptop').classList.add('hidden'); ENG.block = Math.max(0, ENG.block - 1); $('#hud').classList.remove('dim');
  const f = LAP.onClose; LAP.onClose = null; if (f) f();
}
function lapGo(app) { LAP.app = app; lapRender(); }
function lapRender() {
  if (!LAP.open) return;
  const L = $('#laptop'), scr = L.querySelector('.screen');
  L.querySelector('.menubar').innerHTML = `<b></b><span>${esc(APPS[LAP.app]?.title || '')}</span><span class="r"><span>${GAME.tz === TZ.sf ? 'SF' : '서울'}</span><span>${esc(clockStr(GAME.clock, GAME.tz, { date: 1 }))}</span></span>`;
  LAP.badge[LAP.app] = 0; const dock = L.querySelector('.dock'); dock.innerHTML = '';
  for (const k of Object.keys(APPS)) {
    const A = APPS[k], on = GAME.avail.includes(k); if (!on && !A.always) continue;
    const b = el('button', '', `${A.ic}<span class="tip">${esc(A.title)}</span>${LAP.badge[k] ? `<span class="badge">${LAP.badge[k]}</span>` : ''}`); b.style.background = A.color;
    b.onclick = () => { LAP.badge[k] = 0; lapGo(k); }; dock.appendChild(b);
  }
  const dl = $('#dlg'); let win = scr.querySelector('.win'); if (win) { if (win.contains(dl)) document.body.appendChild(dl); win.remove(); }
  const A = APPS[LAP.app]; if (!A) return;
  win = el('div', 'win', `<div class="tb"><div class="dots"><i></i><i></i><i></i></div><span>${esc(A.title)}</span></div><div class="body"></div>`);
  win.querySelector('.dots i').onclick = () => closeLaptop();
  scr.insertBefore(win, dock); A.render(win.querySelector('.body'), win);
  if (DLG.open && dl.classList.contains('inmeet')) { const m = win.querySelector('.meet'); if (m) m.appendChild(dl); }
}
function lapBadge(app, n = 1) { LAP.badge[app] = (LAP.badge[app] || 0) + n; if (LAP.open) lapRender(); }
addEventListener('keydown', e => { if (e.code === 'Escape' && LAP.open) { e.lapEsc = true; if (!DLG.open) closeLaptop(); } });
document.addEventListener('DOMContentLoaded', () => { const c = document.querySelector('#laptop .close'); if (c) c.onclick = () => closeLaptop(); });
setTimeout(() => { const c = document.querySelector('#laptop .close'); if (c) c.onclick = () => closeLaptop(); }, 0);

// browser: pages are functions keyed by url
const WEB = {};
APPS.browser = {
  ic: '◎', color: '#4c7be0', title: '브라우저',
  render(body, win) {
    const url = LAP.url || Object.keys(WEB)[0]; const pg = WEB[url];
    win.querySelector('.tb').insertAdjacentHTML('beforeend', `<div class="url">🔒 ${esc(url)}</div>`);
    body.innerHTML = ''; const p = el('div', 'page'); body.appendChild(p); if (pg) pg(p);
  },
};
function browse(url) { LAP.url = url; lapGo('browser'); }

// mail
function mail(m) { m.id = m.id || 'm' + GAME.mail.length; m.date = m.date || GAME.clock; m.read = false; GAME.mail.unshift(m); lapBadge('mail'); AUDIO.mail(); return m; }
APPS.mail = {
  ic: '✉', color: '#e5483f', title: '메일',
  render(body) {
    body.innerHTML = `<div class="mail"><div class="list"></div><div class="read"></div></div>`;
    const list = body.querySelector('.list'), read = body.querySelector('.read');
    const sel = GAME.mail.find(m => m.id === LAP.mailSel) || GAME.mail[0];
    for (const m of GAME.mail) {
      const it = el('div', 'it' + (m.read ? '' : ' unread') + (m === sel ? ' on' : ''), `<span class="dt">${esc(clockStr(m.date, GAME.tz, { date: 1 }).replace(/\s\d\d:\d\d$/, ''))}</span><b>${esc(m.from)}</b><small>${esc(m.subj)}</small>`);
      it.onclick = () => { LAP.mailSel = m.id; lapRender(); }; list.appendChild(it);
    }
    if (!sel) { read.innerHTML = '<p style="color:#888">받은 메일이 없습니다.</p>'; return; }
    sel.read = true; if (sel.onRead && !sel._r) { sel._r = 1; sel.onRead(); }
    read.innerHTML = `${sel.warn ? `<div class="warn">${esc(sel.warn)}</div>` : ''}<h2>${esc(sel.subj)}</h2><div class="hdr"><b>${esc(sel.from)}</b> &lt;${esc(sel.addr)}&gt;<br>받는 사람: 나<br>${esc(clockStr(sel.date, GAME.tz, { date: 1 }))}</div><div class="bd"></div><div class="acts"></div>`;
    read.querySelector('.bd').textContent = sel.body;
    for (const a of sel.acts || []) { if (a.hide && a.hide()) continue; const b = el('button', a.p ? 'p' : '', esc(a.t)); b.onclick = () => a.fn(sel); read.querySelector('.acts').appendChild(b); }
  },
};

// video call: tiles + dialogue overlaid inside the call
APPS.meet = {
  ic: '▶', color: '#1e8e3e', title: '화상 회의',
  render(body) {
    const M = GAME.meet; if (!M) { body.innerHTML = '<div class="meet"><div class="tiles" style="place-items:center;color:#aaa">예정된 통화가 없습니다.</div></div>'; return; }
    body.innerHTML = `<div class="meet"><div class="tiles"></div><div class="bar"><span class="clk"></span><i>🎙</i><i>📷</i><i class="end">✕</i></div></div>`;
    const tiles = body.querySelector('.tiles'); const n = M.people.length + 1; tiles.style.gridTemplateColumns = n > 2 ? 'repeat(2,1fr)' : '1fr 1fr';
    for (const p of [...M.people, { name: '나', c: '#5f6368', me: 1 }]) { const t = el('div', 'tile', `<div class="av" style="background:${p.c}">${esc(p.name.slice(0, 1))}</div><span class="nm">${esc(p.name)}${p.role ? ' · ' + esc(p.role) : ''}</span>`); t.dataset.n = p.name; tiles.appendChild(t); }
    body.querySelector('.clk').textContent = `${clockStr(GAME.clock, GAME.tz)} | ${M.title}`;
  },
};
function speaking(name) { document.querySelectorAll('#laptop .meet .tile').forEach(t => t.classList.toggle('speaking', t.dataset.n === name)); }

// coding assessment: problem, levels, timer, candidate implementations to choose from, tests run in place
APPS.ide = {
  ic: '{}', color: '#2b2d30', title: '코딩 평가',
  render(body) {
    const C = GAME.code; if (!C) { body.innerHTML = '<div class="ide"><div class="prob">진행 중인 평가가 없습니다.</div></div>'; return; }
    const lv = C.levels[C.at];
    body.innerHTML = `<div class="ide"><div class="prob"></div><div class="right"><div class="lv"></div><div class="choice"></div><div class="out"></div></div></div>`;
    body.querySelector('.prob').innerHTML = C.intro + (lv ? `<h3>Level ${C.at + 1}: ${esc(lv.name)}</h3>${lv.spec}` : '');
    const bar = body.querySelector('.lv'); C.levels.forEach((l, i) => bar.appendChild(el('span', i < C.at ? 'done' : i === C.at ? 'on' : '', 'Level ' + (i + 1))));
    const tm = el('span', 'timer', ''); bar.appendChild(tm); const tick = () => { if (!tm.isConnected) return; const left = Math.max(0, C.end - Date.now()); tm.textContent = `${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`; setTimeout(tick, 500); }; tick();
    const out = body.querySelector('.out'); out.innerHTML = C.log || '<span class="d">구현을 하나 고른 뒤 테스트를 실행하세요. 표준 라이브러리만 씁니다. 이 단계는 AI 도움 없이 혼자 푼다.</span>';
    const ch = body.querySelector('.choice');
    if (!lv) { ch.innerHTML = '<p style="color:#9aa0a6">모든 단계를 마쳤습니다. 제출되었습니다.</p>'; return; }
    lv.opts.forEach((o, i) => { const s = el('div', 'snip', `<b>구현 ${String.fromCharCode(65 + i)}</b><pre></pre>`); s.querySelector('pre').textContent = o.code; s.onclick = () => C.run(i); ch.appendChild(s); });
  },
};
// chat workspace (Slack-like): channels, messages, composer with reply options set by the story
APPS.chat = {
  ic: '#', color: '#4a154b', title: 'Slack',
  render(body) {
    const W = GAME.chat; if (!W) { body.innerHTML = '<div class="chat"><div class="main"><div class="top">로그인이 필요합니다</div></div></div>'; return; }
    const sel = W.ch.find(c => c.id === LAP.chatSel) || W.ch.find(c => c.unread) || W.ch[0]; LAP.chatSel = sel.id; sel.unread = 0;
    body.innerHTML = `<div class="chat"><div class="side"><div class="ws">${esc(W.name)}</div></div><div class="main"><div class="top"></div><div class="msgs"></div><div class="comp"></div></div></div>`;
    const side = body.querySelector('.side');
    for (const grp of ['채널', '다이렉트 메시지']) {
      side.appendChild(el('div', 'h', grp));
      for (const c of W.ch.filter(c => (grp === '채널') === !c.dm)) { const e = el('div', 'ch' + (c === sel ? ' on' : '') + (c.unread ? ' unread' : ''), `<span>${c.dm ? '● ' : '# '}${esc(c.id)}</span>${c.unread ? `<em>${c.unread}</em>` : ''}`); e.onclick = () => { LAP.chatSel = c.id; lapRender(); }; side.appendChild(e); }
    }
    body.querySelector('.top').innerHTML = `${sel.dm ? '' : '# '}${esc(sel.id)}<small>${esc(sel.topic || '')}</small>`;
    const msgs = body.querySelector('.msgs');
    for (const m of sel.msgs) {
      const e = el('div', 'm', `<div class="av" style="background:${m.c || '#888'}">${esc((m.who || '?').slice(0, 1))}</div><div><div class="n">${esc(m.who)}<span>${esc(m.t || '')}</span></div><div class="t"></div>${m.src ? `<div class="src">출처: ${m.src}</div>` : ''}${m.rx ? `<div class="rx">${m.rx.map(r => `<span>${esc(r)}</span>`).join('')}</div>` : ''}</div>`);
      e.querySelector('.t').textContent = m.text; msgs.appendChild(e);
    }
    msgs.scrollTop = 1e6;
    const comp = body.querySelector('.comp'), P = W.prompt && W.prompt.ch === sel.id ? W.prompt : null;
    if (!P) comp.innerHTML = `<span class="ph">#${esc(sel.id)}에 메시지 보내기</span>`;
    else P.opts.forEach(o => { const b = el('button', '', esc(o.t)); b.onclick = () => { W.prompt = null; if (!o.silent) post(sel.id, GAME.me, o.t, { c: '#d97757' }); else lapRender(); if (o.fn) o.fn(); }; comp.appendChild(b); });
  },
};
function chatCh(id) { return GAME.chat.ch.find(c => c.id === id); }
function post(ch, who, text, o = {}) {
  const c = chatCh(ch); if (!c) return; c.msgs.push({ who, text, t: clockStr(GAME.clock, GAME.tz), ...o });
  if (who !== GAME.me && (LAP.app !== 'chat' || LAP.chatSel !== ch || !LAP.open)) { c.unread = (c.unread || 0) + 1; lapBadge('chat'); AUDIO.mail(); } else lapRender();
}
function chatAsk(ch, opts) { return new Promise(res => { GAME.chat.prompt = { ch, opts: opts.map((o, i) => ({ t: o.t, silent: o.silent, fn: () => res(o.v ?? i) })) }; LAP.chatSel = ch; if (LAP.open && LAP.app === 'chat') lapRender(); }); }

// terminal with Claude Code: the story appends blocks; options at the end
APPS.term = {
  ic: '>_', color: '#1a1a1a', title: '터미널 — Claude Code',
  render(body) { body.innerHTML = '<div class="term"></div>'; const t = body.firstChild; t.innerHTML = (GAME.term || []).join(''); const P = GAME.termPrompt; if (P) { const o = el('div', 'opts'); P.opts.forEach((x, i) => { const b = el('button', '', esc(x.t)); b.onclick = () => { GAME.termPrompt = null; GAME.term.push(`<div><span class="c">›</span> ${esc(x.t)}</div>`); x.fn(); lapRender(); }; o.appendChild(b); }); t.appendChild(o); } t.scrollTop = 1e6; },
};
function termOut(html) { (GAME.term = GAME.term || []).push(html); if (LAP.open && LAP.app === 'term') lapRender(); }
function termAsk(opts) { return new Promise(res => { GAME.termPrompt = { opts: opts.map((o, i) => ({ t: o.t, fn: () => res(o.v ?? i) })) }; if (LAP.open && LAP.app === 'term') lapRender(); }); }

APPS.doc = { ic: '▤', color: '#7a6a55', title: '문서', render(body) { body.innerHTML = `<div class="doc">${GAME.doc || '<p>열린 문서가 없습니다.</p>'}</div>`; } };
APPS.cal = { ic: '▦', color: '#3d6fd9', title: '캘린더', render(body) { body.innerHTML = `<div class="cal">${(GAME.cal || []).map(e => `<div class="ev"><span class="t">${esc(e.t)}</span><span>${esc(e.n)}</span></div>`).join('') || '<p>일정이 없습니다.</p>'}</div>`; } };
APPS.rep = {
  ic: '✦', color: '#b5603f', title: '주간 회고',
  render(body) {
    const S = GAME.score, rows = [['미션 우선', 'mission'], ['정직함', 'honesty'], ['협업·낮은 자아', 'collab'], ['기술·검증', 'craft'], ['AI와 일하는 법', 'ai']];
    body.innerHTML = `<div class="rep"><h1>${esc(GAME.repTitle || '주간 회고')}</h1><p>${esc(GAME.repText || '')}</p><div class="bars">${rows.map(([n, k]) => `<span>${n}</span><i><u style="width:${clamp(50 + (S[k] || 0) * 10, 4, 100)}%"></u></i><span>${S[k] > 0 ? '+' : ''}${S[k] || 0}</span>`).join('')}</div><div>${(GAME.notes || []).map(n => `<p>• ${esc(n)}</p>`).join('')}</div></div>`;
  },
};

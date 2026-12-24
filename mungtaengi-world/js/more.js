'use strict';
// =====================================================================
//  추가 놀거리의 뼈대: 특별 모드(레슬링 · 운전 · 슬롯 · 시험 …), 몰아치기 이벤트, 방 드나들기, 막기
//  game.js 는 여기 있는 고리(talk / tick / key / cam …)만 부르고, 내용은 more2 · match · drive 가 채움
// =====================================================================
const More = (() => {
  let A = null, box = null, song = null; const talk = {}, ticks = [], syncs = [], marks = [], resets = []; let pend = 0;
  const M = { talk, ticks, syncs, marks, resets, mode: null, get A() { return A; }, set song(v) { song = v; }, get song() { return song || (M.mode && M.mode.song) || (World3D.room && World3D.room.song) || null; } };
  const $ = s => document.querySelector(s), el = (tag, cls, html, up) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (up) up.appendChild(e); return e; }; M.el = el; M.$ = $;
  M.hud = () => { if (!box) { box = el('div'); box.id = 'mx'; $('#stage').insertBefore(box, $('#dialog')); } return box; };
  M.init = a => { A = a; M.hud(); for (const f of M.inits) f(a); }; M.inits = [];
  // ---------- 모드 ----------
  M.enter = m => { M.leave(); M.mode = m; if (m.cls !== 'driving' && !World3D.room) { A.dropMons(() => true); A.dropShots(); } for (const k in A.keys) A.keys[k] = false; A.joy.x = A.joy.y = 0; const p = A.p; p.moving = false; p.speed = 0; p.swing = -1; document.body.classList.add('mode'); if (m.cls) document.body.classList.add(m.cls); };
  M.leave = () => { const m = M.mode; if (!m) return; M.mode = null; document.body.classList.remove('mode'); if (m.cls) document.body.classList.remove(m.cls); for (const k in A.keys) A.keys[k] = false; if (m.end) m.end(); A.CAM.blend = 0.9; };
  M.modeTick = dt => { const m = M.mode; if (m && m.tick) m.tick(dt); };
  M.key = (k, down, rep) => { const m = M.mode; if (m) { if (m.key) m.key(k, down, rep); return true; } if (k === 'q' && !A.riding && !A.cine) { if (!rep) M.guardKey(down); return true; } return false; };
  M.cam = dt => { const m = M.mode; return !!(m && m.cam && m.cam(dt)); };
  M.sync = dt => { guardPose(dt); for (const f of syncs) f(dt); if (M.mode && M.mode.sync) M.mode.sync(dt); };
  M.tick = dt => { M.pushFocus(); for (const f of ticks) f(dt); if (M.rush) M.rush.tick(dt); guardTick(dt); };
  M.pushFocus = () => { Crew3D.ref.focus = A.p; };
  M.overlay = (g, proj, label, W, H) => { if (M.mode && M.mode.overlay) return M.mode.overlay(g, proj, label, W, H) !== false; if (M.rush) M.rush.draw(g, proj, label, W, H); for (const f of marks) f(g, proj, label, W, H); return false; };
  M.reset = () => { pend++; if (M.rush) M.rush.end(null); if (M.mode) { const m = M.mode; M.mode = null; document.body.classList.remove('mode'); if (m.cls) document.body.classList.remove(m.cls); if (m.end) m.end(true); } if (World3D.room) M.outRoom(true); M.gd = null; song = null; for (const f of resets) f(); };
  M.alive = () => { const n = pend, s = A.S; return () => n === pend && A.S === s && s.mode !== 'title'; };
  // ---------- 화면 가렸다 열기 ----------
  // 보스가 와 있을 땐 못 하는 것들
  const CALM = new Set(['clover', 'nft', 'exam', 'cellar', 'lot', 'gp', 'contract', 'oiia', 'ring', 'juice', 'car', 'booth', 'dubai', 'donkatsu', 'deer']);
  M.wrap = (id, f) => CALM.has(id) ? n => { if (A.S.boss) { UI.toast('보스부터 잡고 하자!'); return; } if (M.rush) { UI.toast(M.rush.o.name + '부터 끝내자!'); return; } return f(n); } : f;
  M.fade = async f => { const ok = M.alive(); A.S.locked = true; $('#fade').classList.add('on'); await A.sleep(340); if (!ok()) { $('#fade').classList.remove('on'); return false; } f(); await A.sleep(130); A.S.locked = false; $('#fade').classList.remove('on'); return true; };
  // ---------- 방 (경기장 · 지하실) ----------
  let back = null; M.savePos = () => back && World3D.room ? [back.x, back.z] : null;
  M.intoRoom = (room, x, z, ang) => { const p = A.p, S = A.S; back = { x: p.x, z: p.z, ang: p.ang, yaw: A.CAM.yaw, clock: S.clock }; A.dropMons(() => true); World3D.setRoom(room); document.body.classList.add('room'); p.x = x; p.z = z; p.y = World3D.heightAt(x, z); p.vy = 0; p.grounded = true; p.ang = ang || 0; p.dir = { x: Math.sin(p.ang), z: Math.cos(p.ang) }; A.CAM.init = false; A.CAM.yaw = p.ang + Math.PI; };
  M.outRoom = quiet => { if (!World3D.room) return; World3D.setRoom(null); document.body.classList.remove('room'); const p = A.p; if (back) { p.x = back.x; p.z = back.z; p.ang = back.ang; p.dir = { x: Math.sin(p.ang), z: Math.cos(p.ang) }; A.CAM.yaw = back.yaw; } p.y = A.gAt(p.x, p.z); p.vy = 0; p.grounded = true; A.CAM.init = false; back = null; if (!quiet) A.save(); };
  M.onDeath = () => { if (M.rush) M.rush.end(null); for (const f of M.deaths) f(); if (World3D.room) M.outRoom(true); }; M.deaths = [];

  // ---------- 막기: 딱 맞추면 "막았다구!" ----------
  M.guardKey = down => { const p = A.p; if (down) { if (M.gd || M.gcd > 0 || p.dashT > 0 || p.puung) return; M.gd = { t: 0 }; p.swing = -1; UI.sfx('swing'); } else if (M.gd) { M.gd = null; M.gcd = 0.42; M.gx = 0.45; } };
  M.gcd = 0; M.gx = 0; M.gk = 0;
  function guardTick(dt) { M.gcd -= dt; M.gx -= dt; if (M.gd) { M.gd.t += dt; if (M.gd.t > 1.5 || A.riding || A.p.puung) { M.gd = null; M.gcd = 0.6; M.gx = 0.4; } } }
  function guardPose(dt) { M.gk += ((M.gd ? 1 : 0) - M.gk) * Math.min(1, dt * 22); const k = M.gk, pa = A.pa; if (k < 0.02 || !pa || M.mode) return; const I = Human.BI, set = (n, x, y, z) => { const r = pa.B[I[n]].rotation; r.x += (x - r.x) * k; r.y += (y - r.y) * k; r.z += (z - r.z) * k; }; set('armL', -1.25, 0, -0.32); set('armR', -1.15, 0, 0.36); set('foreL', -1.7, 0, 0); set('foreR', -1.75, 0, 0); pa.B[I.chest].rotation.x += 0.16 * k; }
  const stunW = ['뺄롱뺄롱', '땔롱땔롱', '띨롱땔롱']; M.stun = (m, t) => { if (m.boss) return; m.stunT = Math.max(m.stunT || 0, t); m.dashT = 0; m.swing = -1; A.floater(m.x, A.headOf(m) + 0.5, m.z, A.pick(stunW), '#ffe066', 14, 1.2); };
  M.guard = (dmg, src) => {
    const p = A.p, S = A.S, g = M.gd; if (!g) { if (M.gx > 0 && dmg > 0) { M.gx = 0; if (A.rnd() < 0.7) { UI.kane('막았다구!!', 60); UI.burst(['마가따구', '마가따구 ㅋㅋ', '안 막았는데?', '마가따구!!', 'ㅋㅋㅋㅋㅋ'], 3, 900); } } return false; }
    if (g.t < 0.32) { UI.sfx('parry'); p.inv = 0.5; S.shake = Math.max(S.shake, 5); A.pf('막았다구!', '#74c0fc', 22, 1.1); Actors.shock(p.x, p.y + 0.9, p.z, 3.4, 0.35, '#bfe4ff'); Actors.burst(p.x + Math.sin(p.ang) * 0.6, p.y + 1.2, p.z + Math.cos(p.ang) * 0.6, '#d0ebff', 14, 7, 0.14); for (const m of S.mons) if (Math.hypot(m.x - p.x, m.z - p.z) < 4.6) M.stun(m, 2.4); if (S.boss && src === S.boss) S.boss.cd = Math.max(S.boss.cd, 1.4); if (A.rnd() < 0.5) UI.burst(['막았다구!', '오옹 막았어', '뺄롱뺄롱', '땔롱땔롱', '이걸 막네'], 2, 900); p.mp = Math.min(p.maxMp, p.mp + 8); if (M.gd) { M.gd.t = 0.05; } S.mx.parry = (S.mx.parry || 0) + 1; return true; }
    const d = Math.max(1, Math.round(dmg * 0.35)); p.hp -= d; p.inv = 0.35; UI.sfx('guard'); A.pf('-' + d + ' (막음)', '#a5d8ff', 14, 0.7); S.shake = Math.max(S.shake, 3); if (p.hp <= 0) p.hp = 1; return true;
  };

  // ---------- 몰아치기 이벤트: 정해진 시간 안에 목표를 전부 ----------
  let rh = null; M.startRush = o => {
    if (M.rush) return null; A.dropMons(m => !m.boss); A.dropShots(); if (!rh) { rh = el('div', 'hidden', '<b></b><i><u></u></i><span></span>', M.hud()); rh.id = 'rush'; } const p = A.p, L = []; for (let k = 0; k < o.n; k++) { const t = o.make(k, L); if (t) L.push(t); } const N = L.length; if (N < 2) { L.forEach(t => t.dispose()); return null; }
    const R = M.rush = { o, L, N, t: o.time, got: 0, over: false, tick(dt) { if (this.over) { return; } this.t -= dt; for (const t of L.slice()) { if (t.tick) t.tick(dt, this); if (t.done) continue; const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < (t.r || o.r || 1.5) && Math.abs(t.y - p.y) < 3.5) { t.hold = (t.hold || 0) + dt; if (t.hold >= (o.hold || 0)) { t.done = true; this.got++; o.hit(t, this); } } else t.hold = 0; } rh.querySelector('b').textContent = `${o.name} ${this.got}/${N}`; rh.querySelector('u').style.width = Math.max(0, this.t / o.time * 100) + '%'; rh.querySelector('span').textContent = o.sub || ''; if (this.got >= N) this.end(true); else if (this.t <= 0) this.end(false); },
      draw(g, proj, label, W, H) { for (const t of L) { if (t.done) continue; const d = Math.hypot(t.x - p.x, t.z - p.z), q = proj(t.x, t.y + 1.9, t.z); if (q) label(q[0], q[1], `${o.mark || '▼'} ${Math.round(d)}m`, o.color || '#74c0fc', d < 8 ? 15 : 12, 0.95); else { const c = A.camera, dx = t.x - c.position.x, dz = t.z - c.position.z, e = c.matrixWorld.elements, rx = dx * e[0] + dz * e[2]; label(rx > 0 ? W - 40 : 40, H * 0.45, rx > 0 ? '▶' : '◀', o.color || '#74c0fc', 20, 0.35); } } },
      end(win) { if (this.over) return; this.over = true; M.rush = null; rh.classList.add('hidden'); for (const t of L) t.dispose(win); if (win === true) o.win(this); else if (win === false) o.lose(this); if (o.fin) o.fin(win); } };
    rh.classList.remove('hidden'); rh.style.setProperty('--c', o.color || '#74c0fc'); return R;
  };
  // 플레이어 둘레의 빈자리
  M.spotNear = (r0, r1, L = [], gap = 4, rr = 0.7) => { const p = A.p; for (let k = 0; k < 90; k++) { const a = A.rnd() * 6.283, d = A.lerp(r0, r1, Math.sqrt(A.rnd())), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, h = A.hAt(x, z); if (h < 0.35 || World3D.blocked(x, z, rr) || Math.abs(h - A.hAt(x + 1, z)) > 0.55 || Math.abs(h - A.hAt(x, z + 1)) > 0.55 || Math.abs(h - p.y) > 7) continue; if (L.some(t => Math.hypot(t.x - x, t.z - z) < gap)) continue; return [x, z, h]; } return null; };
  M.idleOk = () => { const S = A.S; return S && S.mode === 'play' && !S.boss && !M.mode && !M.rush && !World3D.room && !A.riding && !A.cine && !A.blocking() && !S.locked && S.danceT <= 0; };
  return M;
})();

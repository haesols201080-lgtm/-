// Menus: title, pause, save/load slots, settings, inventory, chapter cards.
'use strict';

// generic vertical menu helper used by several screens
G.Menu = function (o) {
  this.o = o; this.sel = o.sel || 0; this.modal = true;
};
G.Menu.prototype.items = function () { return typeof this.o.items === 'function' ? this.o.items() : this.o.items; };
G.Menu.prototype.rects = function () {
  var it = this.items(), o = this.o, S = G.screen;
  var w = o.w || 150, ih = o.ih || 18, h = it.length * ih + 16 + (o.title ? 18 : 0);
  var x = o.x !== undefined ? o.x : Math.floor((S.W - w) / 2), y = o.y !== undefined ? o.y : Math.floor((S.H - h) / 2);
  if (typeof x === 'function') x = x(w); if (typeof y === 'function') y = y(h);
  var top = y + 8 + (o.title ? 18 : 0);
  return { box: { x: x, y: y, w: w, h: h }, items: it.map(function (_, i) { return { x: x + 6, y: top + i * ih, w: w - 12, h: ih }; }) };
};
G.Menu.prototype.update = function () {
  var it = this.items(), R = this.rects(), n = it.length;
  var ok = function (i) { return !it[i].disabled; };
  if (G.hit('up')) { do { this.sel = (this.sel + n - 1) % n; } while (!ok(this.sel)); G.audio.play('ui', { k: 'move' }); }
  if (G.hit('down')) { do { this.sel = (this.sel + 1) % n; } while (!ok(this.sel)); G.audio.play('ui', { k: 'move' }); }
  if (it[this.sel].adjust) {
    if (G.hit('left')) it[this.sel].adjust(-1);
    if (G.hit('right')) it[this.sel].adjust(1);
  }
  for (var i = 0; i < n; i++) {
    var r = R.items[i];
    if (G.hover(r) && ok(i)) this.sel = i;
    if (G.tapIn(r) && ok(i)) {
      this.sel = i;
      if (it[i].adjust) { it[i].adjust(G.input.taps.length ? 1 : (G.input.mouse.x > r.x + r.w / 2 || G.input.touchMode ? 1 : -1)); continue; }
      return this.pick(i);
    }
  }
  if (G.hit('a')) { if (it[this.sel].adjust) it[this.sel].adjust(1); else this.pick(this.sel); }
  if (G.hit('b') && this.o.back !== false) { G.audio.play('ui', { k: 'back' }); if (this.o.onBack) this.o.onBack(); else G.ui.pop(this); }
};
G.Menu.prototype.pick = function (i) {
  var it = this.items()[i];
  if (it.disabled) { G.audio.play('ui', { k: 'deny' }); return; }
  G.audio.play('ui', { k: 'ok' });
  if (it.fn) it.fn(this);
};
G.Menu.prototype.draw = function (ctx) {
  var R = this.rects(), it = this.items(), o = this.o, self = this;
  if (o.dim !== false) { ctx.save(); ctx.globalAlpha = 0.55; G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#0d0c12'); ctx.restore(); }
  G.panel(ctx, o.frame || 'ui_box', R.box.x, R.box.y, R.box.w, R.box.h, 6);
  if (o.title) {
    G.text(ctx, o.title, R.box.x + R.box.w / 2, R.box.y + 7, '#e06a4a', 'g11b', '#0d0c12', 'center');
    G.draw(ctx, 'ui_rule', R.box.x + 8, R.box.y + 22); G.drawPart(ctx, 'ui_rule', 0, 0, 1, 1, R.box.x + 8, R.box.y + 22, R.box.w - 16, 1);
  }
  it.forEach(function (item, i) {
    var r = R.items[i], sel = i === self.sel;
    if (sel) G.panel(ctx, 'ui_sel', r.x, r.y, r.w, r.h, 4);
    var col = item.disabled ? '#555462' : sel ? '#ffd98a' : '#c9c4be';
    G.text(ctx, item.t, r.x + 8, r.y + 3, col, 'g11', '#0d0c12');
    if (item.v !== undefined) G.text(ctx, typeof item.v === 'function' ? item.v() : item.v, r.x + r.w - 8, r.y + 3, sel ? '#f6f3ea' : '#8c8a93', 'g11', '#0d0c12', 'right');
  });
};

// ------------------------------------------------------------------ title
G.Title = function () { this.modal = true; this.allowStick = false; this.hideHud = true; this.sel = 0; };
G.Title.prototype.options = function () {
  var has = G.save.list().some(function (s) { return s && !s.broken; });
  return [
    { t: '새 게임', fn: function () { G.newGame(); } },
    { t: '이어하기', disabled: !has, fn: function () { var l = G.save.last(); var ok = l && G.save.list()[l - 1]; if (ok) G.loadGame(l); else G.ui.push(G.slotScreen('load')); } },
    { t: '불러오기', disabled: !has, fn: function () { G.ui.push(G.slotScreen('load')); } },
    { t: '설정', fn: function () { G.ui.push(G.settingsScreen()); } },
  ];
};
G.Title.prototype.update = function (dt) {
  if (G.ui.top() !== this) return;
  var it = this.options(), R = this.rects(it), n = it.length;
  if (G.hit('up')) { do { this.sel = (this.sel + n - 1) % n; } while (it[this.sel].disabled); G.audio.play('ui', { k: 'move' }); }
  if (G.hit('down')) { do { this.sel = (this.sel + 1) % n; } while (it[this.sel].disabled); G.audio.play('ui', { k: 'move' }); }
  for (var i = 0; i < n; i++) {
    if (G.hover(R[i]) && !it[i].disabled) this.sel = i;
    if (G.tapIn(R[i])) { if (it[i].disabled) { G.audio.play('ui', { k: 'deny' }); continue; } this.sel = i; G.audio.play('ui', { k: 'ok' }); return it[i].fn(); }
  }
  if (G.hit('a') && !it[this.sel].disabled) { G.audio.play('ui', { k: 'ok' }); it[this.sel].fn(); }
};
G.Title.prototype.rects = function (it) {
  var S = G.screen, w = 104, x = Math.floor(S.W / 2 - w / 2), y0 = Math.floor(S.H * 0.58);
  return it.map(function (_, i) { return { x: x, y: y0 + i * 17, w: w, h: 16 }; });
};
G.Title.prototype.draw = function (ctx) {
  var S = G.screen;
  G.drawTitleScene(ctx, this.t);
  var lx = Math.floor(S.W / 2 - 120), ly = Math.floor(S.H * 0.13);
  var a = Math.min(1, this.t / 1.5);
  ctx.save(); ctx.globalAlpha = a;
  G.draw(ctx, 'title_logo', lx, ly);
  G.text(ctx, '조지 오웰 《1984》', S.W / 2, ly + 50, '#c9c4be', 'g9', '#0d0c12', 'center');
  ctx.restore();
  var it = this.options(), R = this.rects(it), self = this;
  if (this.t > 0.8) it.forEach(function (o, i) {
    var r = R[i], sel = i === self.sel;
    G.panel(ctx, sel ? 'ui_sel' : 'ui_btn', r.x, r.y, r.w, r.h, 4);
    G.text(ctx, o.t, r.x + r.w / 2, r.y + 2, o.disabled ? '#555462' : sel ? '#ffd98a' : '#c9c4be', 'g11', '#0d0c12', 'center');
  });
  G.text(ctx, 'v' + G.VERSION + ' · 원작 1949 · 제1부 제1장', S.W - 4, S.H - 12, '#555462', 'g9', null, 'right');
};

// ------------------------------------------------------------------ pause menu
G.pauseMenu = function () {
  return new G.Menu({
    title: '일시 정지', w: 150,
    items: [
      { t: '계속하기', fn: function (m) { G.ui.pop(m); } },
      { t: '소지품', fn: function () { G.ui.push(new G.InvScreen()); } },
      { t: '지도', fn: function () { G.ui.push(new G.MapScreen()); } },
      { t: '이 장의 기록', fn: function () { G.ui.push(new G.Journal()); } },
      { t: '저장하기', disabled: G.cutscene || !!G.flag('nosave'), fn: function () { G.ui.push(G.slotScreen('save')); } },
      { t: '불러오기', fn: function () { G.ui.push(G.slotScreen('load')); } },
      { t: '설정', fn: function () { G.ui.push(G.settingsScreen()); } },
      { t: '타이틀로', fn: function () {
        G.ui.push(new G.Menu({ title: '타이틀로 돌아갈까?', w: 170, items: [
          { t: '돌아간다 (저장하지 않음)', fn: function () { G.toTitle(); } },
          { t: '취소', fn: function (m) { G.ui.pop(m); } }] }));
      } },
    ],
  });
};

// ------------------------------------------------------------------ save slots
G.slotScreen = function (mode) {
  var scr = new G.Menu({
    title: mode === 'save' ? '저장할 곳' : '불러올 기록', w: Math.min(G.screen.W - 20, 300), ih: 34,
    items: function () {
      return G.save.list().map(function (m, i) {
        var slot = i + 1;
        var label = m ? (m.broken ? '손상된 기록' : (m.chapterName || '') + ' · ' + (m.place || '')) : '— 빈 칸 —';
        return { t: slot + '. ' + label, meta: m, disabled: mode === 'load' && (!m || m.broken), fn: function (menu) {
          if (mode === 'save') {
            var doSave = function () { var ok = G.save.write(slot); G.hud.note(ok ? '기록했다.' : '저장하지 못했다.'); G.ui.stack.slice().forEach(function (s) { if (s instanceof G.Menu) G.ui.pop(s); }); };
            if (m) G.ui.push(new G.Menu({ title: '덮어쓸까?', w: 140, items: [{ t: '덮어쓴다', fn: doSave }, { t: '취소', fn: function (x) { G.ui.pop(x); } }] }));
            else doSave();
          } else G.loadGame(slot);
        } };
      });
    },
  });
  var baseDraw = scr.draw;
  scr.draw = function (ctx) {
    baseDraw.call(this, ctx);
    var R = this.rects(), it = this.items();
    it.forEach(function (item, i) {
      var m = item.meta, r = R.items[i];
      if (m && !m.broken) {
        var pt = m.playTime || 0, h = Math.floor(pt / 3600), mi = Math.floor(pt / 60) % 60;
        var d = new Date(m.saved);
        var info = (m.day || '') + ' ' + (m.clock || '') + '  · 플레이 ' + (h ? h + '시간 ' : '') + mi + '분  · ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
        G.text(ctx, info, r.x + 18, r.y + 17, '#8c8a93', 'g9');
      }
    });
  };
  return scr;
};

// ------------------------------------------------------------------ settings
G.settingsScreen = function () {
  var V = G.settings.vol;
  var vol = function (k, label) {
    return { t: label, v: function () { return '■■■■■■■■■■'.slice(0, Math.round(V[k] * 10)) + '□□□□□□□□□□'.slice(0, 10 - Math.round(V[k] * 10)); },
      adjust: function (d) { V[k] = G.clamp(Math.round((V[k] + d * 0.1) * 10) / 10, 0, 1); G.saveSettings(); G.audio.play('ui', { k: 'move' }); } };
  };
  var cyc = function (label, key, opts, names) {
    return { t: label, v: function () { return names[opts.indexOf(G.settings[key])] || names[0]; },
      adjust: function (d) { var i = opts.indexOf(G.settings[key]); i = (i + d + opts.length) % opts.length; G.settings[key] = opts[i]; G.saveSettings(); if (key === 'zoom') G.resize(); G.audio.play('ui', { k: 'move' }); } };
  };
  return new G.Menu({
    title: '설정', w: Math.min(G.screen.W - 20, 250),
    items: [
      vol('master', '전체 음량'), vol('sfx', '효과음'), vol('amb', '환경음'), vol('voice', '텔레스크린'), vol('music', '음악'),
      cyc('글자 속도', 'textSpeed', [0.6, 1, 1.8], ['느리게', '보통', '빠르게']),
      cyc('화면 배율', 'zoom', ['auto', 'far', 'near'], ['자동', '넓게', '가깝게']),
      { t: '닫기', fn: function (m) { G.ui.pop(m); } },
    ],
  });
};

// ------------------------------------------------------------------ inventory
G.InvScreen = function () { this.modal = true; this.sel = G.S.sel; };
G.InvScreen.prototype.layout = function () {
  var S = G.screen, cols = 8, rows = 3, w = cols * 20 + 20 + 130, h = rows * 20 + 46;
  w = Math.min(w, S.W - 8);
  var x = Math.floor((S.W - w) / 2), y = Math.floor((S.H - h) / 2) - 10;
  return { x: x, y: y, w: w, h: h, cols: cols, rows: rows, gx: x + 10, gy: y + 26 };
};
G.InvScreen.prototype.update = function () {
  var L = this.layout(), n = L.cols * L.rows;
  if (G.hit('left')) { this.sel = (this.sel + n - 1) % n; G.audio.play('ui', { k: 'move' }); }
  if (G.hit('right')) { this.sel = (this.sel + 1) % n; G.audio.play('ui', { k: 'move' }); }
  if (G.hit('up')) { this.sel = (this.sel + n - L.cols) % n; G.audio.play('ui', { k: 'move' }); }
  if (G.hit('down')) { this.sel = (this.sel + L.cols) % n; G.audio.play('ui', { k: 'move' }); }
  for (var i = 0; i < n; i++) {
    var r = { x: L.gx + (i % L.cols) * 20, y: L.gy + Math.floor(i / L.cols) * 20, w: 19, h: 19 };
    if (G.tapIn(r)) { if (this.sel === i && i < G.HOTBAR) G.S.sel = i; this.sel = i; G.audio.play('ui', { k: 'move' }); }
  }
  if (G.hit('a')) { if (this.sel < G.HOTBAR) { G.S.sel = this.sel; G.audio.play('ui', { k: 'ok' }); } }
  if (G.hit('b') || G.hit('inv') || G.tapIn({ x: L.x + L.w - 16, y: L.y + 3, w: 14, h: 14 })) { G.audio.play('ui', { k: 'close' }); G.ui.pop(this); }
};
G.InvScreen.prototype.draw = function (ctx) {
  var L = this.layout(), self = this;
  ctx.save(); ctx.globalAlpha = 0.55; G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#0d0c12'); ctx.restore();
  G.panel(ctx, 'ui_box', L.x, L.y, L.w, L.h, 6);
  G.text(ctx, '소지품', L.x + 10, L.y + 7, '#e06a4a', 'g11b', '#0d0c12');
  G.draw(ctx, 'ui_x', L.x + L.w - 14, L.y + 5);
  for (var i = 0; i < L.cols * L.rows; i++) {
    var x = L.gx + (i % L.cols) * 20, y = L.gy + Math.floor(i / L.cols) * 20;
    G.draw(ctx, i === self.sel ? 'ui_slot_sel' : (i < G.HOTBAR ? 'ui_slot' : 'ui_slot_dim'), x, y);
    var it = G.S.inv[i];
    if (it) { G.draw(ctx, 'it_' + it.id, x + 1, y + 1); if (it.n > 1) G.text(ctx, String(it.n), x + 17, y + 8, '#f6f3ea', 'g9', '#0d0c12', 'right'); }
    if (i === G.S.sel) G.draw(ctx, 'ui_dot', x + 1, y + 1);
  }
  var dx = L.gx + L.cols * 20 + 6, dw = L.x + L.w - dx - 8;
  var cur = G.S.inv[this.sel];
  if (cur) {
    var I = G.ITEMS[cur.id];
    G.text(ctx, I.name, dx, L.gy, '#ffd98a', 'g11', '#0d0c12');
    G.wrap(I.desc, dw, 'g9').forEach(function (l, k) { G.text(ctx, l, dx, L.gy + 16 + k * 11, '#c9c4be', 'g9'); });
  } else G.text(ctx, '비어 있다.', dx, L.gy, '#555462', 'g11');
  G.text(ctx, '위 줄 열 칸은 손에 바로 쥘 수 있다.', L.x + 10, L.y + L.h - 14, '#6f6e7a', 'g9');
};

// ------------------------------------------------------------------ journal
// A plain record of what has happened so far in the chapter.
G.Journal = function () { this.modal = true; this.scroll = 0; };
G.Journal.prototype.update = function () {
  if (G.hit('down')) this.scroll++; if (G.hit('up')) this.scroll = Math.max(0, this.scroll - 1);
  if (G.hit('b') || G.hit('a') || G.anyTap()) { G.audio.play('paper', { dur: 0.2 }); G.ui.pop(this); }
};
G.Journal.prototype.draw = function (ctx) {
  var S = G.screen, w = Math.min(S.W - 30, 330), h = Math.min(S.H - 30, 190), x = Math.floor((S.W - w) / 2), y = Math.floor((S.H - h) / 2);
  ctx.save(); ctx.globalAlpha = 0.55; G.rect(ctx, 0, 0, S.W, S.H, '#0d0c12'); ctx.restore();
  G.panel(ctx, 'ui_paper', x, y, w, h, 6);
  var ch = G.CHAPTERS[G.S.chapter] || {};
  G.text(ctx, ch.title || '', x + w / 2, y + 8, '#66161b', 'g11b', null, 'center');
  var lines = [];
  G.S.log.forEach(function (l) { G.wrap('· ' + l, w - 24, 'g9').forEach(function (x2) { lines.push(x2); }); });
  if (!lines.length) lines.push('아직 기록할 것이 없다.');
  var per = Math.floor((h - 36) / 11);
  this.scroll = Math.min(this.scroll, Math.max(0, lines.length - per));
  lines.slice(this.scroll, this.scroll + per).forEach(function (l, i) { G.text(ctx, l, x + 12, y + 26 + i * 11, '#2b2a35', 'g9'); });
};
G.logLine = function (s) { if (G.S.log.indexOf(s) < 0) G.S.log.push(s); };

// ------------------------------------------------------------------ chapter card
G.ChapterCard = function (part, chap, title, dur) { this.modal = true; this.hideHud = true; this.part = part; this.chap = chap; this.title = title; this.dur = dur || 5; };
G.ChapterCard.prototype.update = function () {
  if (this.t > this.dur || (this.t > 1.2 && (G.hit('a') || G.anyTap()))) G.ui.pop(this);
};
G.ChapterCard.prototype.draw = function (ctx) {
  var S = G.screen, t = this.t, d = this.dur;
  var a = t < 0.8 ? t / 0.8 : t > d - 0.8 ? Math.max(0, (d - t) / 0.8) : 1;
  G.rect(ctx, 0, 0, S.W, S.H, '#0d0c12');
  ctx.save(); ctx.globalAlpha = a;
  G.draw(ctx, 'card_rule', Math.floor(S.W / 2 - 40), Math.floor(S.H / 2 - 26));
  G.text(ctx, this.part, S.W / 2, S.H / 2 - 20, '#8c8a93', 'g9', null, 'center');
  G.text(ctx, this.chap, S.W / 2, S.H / 2 - 7, '#e4ddd0', 'g11b', null, 'center');
  if (this.title) G.text(ctx, this.title, S.W / 2, S.H / 2 + 10, '#c9c4be', 'g9', null, 'center');
  G.draw(ctx, 'card_rule', Math.floor(S.W / 2 - 40), Math.floor(S.H / 2 + 26));
  ctx.restore();
};

// ------------------------------------------------------------------ map
// Winston's own sketch of his London: where he lives, where he works, and the
// three other Ministries he can see from the roof of Victory Mansions.  The
// places and the one distance (a kilometre to the Ministry of Truth) are the
// novel's; where the other three Ministries stand is not given, so they sit
// at the edges of the sheet, smaller and fainter.
G.MAP_PLACES = [
  { id: 'vm', spr: 'mp_vm', fx: 0.24, fy: 0.62, name: '승리 맨션', maps: ['street', 'hall', 'flat'],
    desc: '윈스턴의 집은 7층에 있다. 낮에는 전기가 끊겨 승강기가 서 있다. 현관홀에서는 삶은 양배추와 헌 깔개 냄새가 난다.' },
  { id: 'minitrue', spr: 'mp_pyr', fx: 0.62, fy: 0.40, name: '진리부', maps: ['records'],
    desc: '일하는 곳. 반짝이는 흰 콘크리트 피라미드가 테라스 위에 테라스를 겹쳐 3백 미터 높이로 솟아 있다. 윈스턴의 자리는 기록국에 있다.' },
  { id: 'ruin', spr: 'mp_ruin', fx: 0.32, fy: 0.88, name: '폭격 터',
    desc: '회반죽 먼지가 공중에 소용돌이치고, 잔해 더미 위로 분홍바늘꽃이 어지러이 자란다. 더 넓게 쓸린 자리에는 닭장 같은 판잣집이 들어섰다.' },
  { id: 'miniplenty', spr: 'mp_pyr', fx: 0.10, fy: 0.20, name: '풍요부', far: true,
    desc: '경제를 맡는다. 신어로는 풍부. 진리부와 겉모습도 크기도 비슷하다. 승리 맨션 옥상에서는 네 부처가 한꺼번에 보인다.' },
  { id: 'minipax', spr: 'mp_pyr', fx: 0.90, fy: 0.18, name: '평화부', far: true,
    desc: '전쟁을 맡는다. 신어로는 평부. 진리부와 겉모습도 크기도 비슷하다.' },
  { id: 'miniluv', spr: 'mp_pyr_blind', fx: 0.88, fy: 0.80, name: '애정부', far: true,
    desc: '법과 질서를 맡는다. 창문이 하나도 없다. 윈스턴은 그 안에 들어가 본 적도, 그 반 킬로미터 안까지 다가가 본 적도 없다.' },
];
// low houses and bomb sites between them: decoration only
G.MAP_DECO = [
  ['mp_houses', 0.12, 0.50], ['mp_houses', 0.40, 0.76], ['mp_houses', 0.10, 0.78], ['mp_houses', 0.46, 0.66],
  ['mp_houses', 0.76, 0.60], ['mp_houses', 0.30, 0.30], ['mp_houses', 0.70, 0.86], ['mp_houses', 0.52, 0.20],
  ['mp_ruin', 0.20, 0.90], ['mp_ruin', 0.56, 0.72], ['mp_ruin', 0.40, 0.14],
];
// streets: polylines in sheet fractions
G.MAP_ROADS = [
  [[0.00, 0.70], [0.24, 0.70], [0.50, 0.58], [1.00, 0.56]],
  [[0.24, 0.00], [0.24, 0.70], [0.30, 1.00]],
  [[0.62, 0.00], [0.62, 0.48], [0.58, 1.00]],
  [[0.00, 0.30], [0.44, 0.30], [0.62, 0.48]],
  [[0.80, 0.00], [0.86, 0.40], [0.88, 1.00]],
];
G.mapHere = function () {
  var id = G.S.map;
  for (var i = 0; i < G.MAP_PLACES.length; i++) if ((G.MAP_PLACES[i].maps || []).indexOf(id) >= 0) return G.MAP_PLACES[i];
  return null;
};
G.MapScreen = function () {
  this.modal = true;
  var h = G.mapHere();
  this.sel = h ? G.MAP_PLACES.indexOf(h) : 0;
  G.audio.play('paper', { dur: 0.25 });
};
G.MapScreen.prototype.box = function () {
  // on touch screens the sheet keeps clear of the A/B buttons on the right
  var S = G.screen, touch = G.showTouch(), w = Math.min(S.W - (touch ? 92 : 24), 380), h = Math.min(S.H - 16, 236);
  var x = touch ? 6 : Math.floor((S.W - w) / 2), y = Math.floor((S.H - h) / 2);
  return { x: x, y: y, w: w, h: h, map: { x: x + 10, y: y + 28, w: w - 20, h: h - 28 - 50 } };
};
G.MapScreen.prototype.at = function (p) {
  var M = this.box().map;
  return { x: Math.round(M.x + p.fx * M.w), y: Math.round(M.y + p.fy * M.h) };
};
G.MapScreen.prototype.hitRect = function (p) {
  var c = this.at(p), s = G.spr(p.spr), w = s ? s.w : 16, h = s ? s.h : 16;
  return { x: c.x - w / 2 - 4, y: c.y - h - 4, w: w + 8, h: h + 18 };
};
G.MapScreen.prototype.step = function (dx, dy) {
  // nearest place inside a 45-degree cone that way; failing that, anything that way
  var P = G.MAP_PLACES, cur = this.at(P[this.sel]), best = -1, bd = 1e9;
  for (var pass = 0; pass < 2 && best < 0; pass++) {
    for (var i = 0; i < P.length; i++) {
      if (i === this.sel) continue;
      var c = this.at(P[i]), vx = c.x - cur.x, vy = c.y - cur.y;
      var along = vx * dx + vy * dy, side = Math.abs(vx * dy - vy * dx);
      if (along <= 0 || (pass === 0 && side > along)) continue;
      var d = along + side * 2;
      if (d < bd) { bd = d; best = i; }
    }
  }
  if (best >= 0) { this.sel = best; G.audio.play('ui', { k: 'move' }); }
};
G.MapScreen.prototype.update = function () {
  if (G.hit('left')) this.step(-1, 0); else if (G.hit('right')) this.step(1, 0);
  else if (G.hit('up')) this.step(0, -1); else if (G.hit('down')) this.step(0, 1);
  var B = this.box(), close = { x: B.x + B.w - 18, y: B.y + 4, w: 14, h: 14 }, self = this;
  var T = G.input.taps, shut = false;
  for (var i = 0; i < T.length; i++) {
    var t = T[i]; if (t.moved) continue;
    if (G.pointIn(t.x, t.y, close) || !G.pointIn(t.x, t.y, B)) { shut = true; continue; }
    G.MAP_PLACES.forEach(function (p, k) {
      if (G.pointIn(t.x, t.y, self.hitRect(p)) && k !== self.sel) { self.sel = k; G.audio.play('ui', { k: 'move' }); }
    });
  }
  G.input.taps = [];
  if (shut || G.hit('b') || G.hit('a') || G.hit('map') || G.hit('menu')) { G.audio.play('paper', { dur: 0.2 }); G.ui.pop(this); }
};
// a pen line, one pixel at a time
G.inkLine = function (ctx, x0, y0, x1, y1, color, wpx, dash) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy, n = 0;
  ctx.fillStyle = color;
  for (;;) {
    if (!dash || (n % dash[0]) < dash[1]) ctx.fillRect(x0, y0, wpx, wpx);
    n++;
    if (x0 === x1 && y0 === y1) break;
    var e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
};
G.MapScreen.prototype.draw = function (ctx) {
  var S = G.screen, B = this.box(), M = B.map, self = this, P = G.MAP_PLACES;
  ctx.save(); ctx.globalAlpha = 0.6; G.rect(ctx, 0, 0, S.W, S.H, '#0d0c12'); ctx.restore();
  G.panel(ctx, 'ui_paper', B.x, B.y, B.w, B.h, 6);
  G.text(ctx, '런던 · 에어스트립 원', B.x + 12, B.y + 8, '#66161b', 'g11b');
  var here = G.mapHere(), mem = G.flag('memory');
  var where = G.world.map ? G.world.map.def.name : '';
  G.text(ctx, '지금: ' + where + (mem ? ' (회상)' : ''), B.x + B.w - 24, B.y + 11, '#5a5048', 'g9', null, 'right');
  G.draw(ctx, 'ui_x', B.x + B.w - 17, B.y + 5);
  // the sheet: a slightly darker wash and a ruled border
  ctx.save(); ctx.globalAlpha = 0.18; G.rect(ctx, M.x, M.y, M.w, M.h, '#8a7350'); ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(M.x, M.y, M.w, M.h); ctx.clip();
  // streets: a doubled pen line, the paper showing through between
  G.MAP_ROADS.forEach(function (R) {
    for (var i = 0; i < R.length - 1; i++) {
      var ax = M.x + R[i][0] * M.w, ay = M.y + R[i][1] * M.h, bx = M.x + R[i + 1][0] * M.w, by = M.y + R[i + 1][1] * M.h;
      G.inkLine(ctx, ax - 1, ay - 1, bx - 1, by - 1, '#a08a66', 3);
      G.inkLine(ctx, ax, ay, bx, by, '#e2d3b0', 1);
    }
  });
  G.MAP_DECO.forEach(function (d) {
    var s = G.spr(d[0]); if (!s) return;
    ctx.save(); ctx.globalAlpha = 0.55;
    G.draw(ctx, d[0], Math.round(M.x + d[1] * M.w - s.w / 2), Math.round(M.y + d[2] * M.h - s.h));
    ctx.restore();
  });
  // a kilometre, home to work
  var a = this.at(P[0]), b = this.at(P[1]);
  var l0 = [a.x + 9, a.y - 10], l1 = [b.x - 12, b.y - 6];
  G.inkLine(ctx, l0[0], l0[1], l1[0], l1[1], '#8a2a22', 1, [4, 2]);
  G.text(ctx, '1킬로미터', Math.round((l0[0] + l1[0]) / 2), Math.round((l0[1] + l1[1]) / 2) - 16, '#8a2a22', 'g9', null, 'center');
  // landmarks
  P.forEach(function (p, k) {
    var c = self.at(p), s = G.spr(p.spr), sel = k === self.sel;
    ctx.save(); if (p.far) ctx.globalAlpha = sel ? 0.95 : 0.7;
    G.draw(ctx, p.spr, Math.round(c.x - s.w / 2), c.y - s.h);
    ctx.restore();
    // names are written on a cleared patch of paper, as on a drawn map
    var tw = G.textWidth(p.name, 'g9');
    ctx.save(); ctx.globalAlpha = sel ? 0.9 : 0.7; G.rect(ctx, Math.round(c.x - tw / 2) - 2, c.y + 2, tw + 4, 10, '#ece0c0'); ctx.restore();
    if (sel) {
      var r = self.hitRect(p), cl = '#8a2a22';
      [[r.x, r.y, 1, 1], [r.x + r.w - 4, r.y, -1, 1], [r.x, r.y + r.h - 1, 1, -1], [r.x + r.w - 4, r.y + r.h - 1, -1, -1]].forEach(function (q) {
        G.rect(ctx, q[0], q[1], 4, 1, cl); G.rect(ctx, q[2] > 0 ? q[0] : q[0] + 3, q[3] > 0 ? q[1] : q[1] - 3, 1, 4, cl);
      });
    }
    G.text(ctx, p.name, c.x, c.y + 1, sel ? '#8a2a22' : '#3b3428', 'g9', null, 'center');
  });
  // you are here
  if (here) {
    var h = this.at(here), hs = G.spr(here.spr), bob = Math.round(Math.sin(G.t * 4) * 1.5);
    G.draw(ctx, 'mp_you', h.x - 3, h.y - hs.h - 17 + bob);
  }
  ctx.restore();
  // the selected place, written out underneath
  var p = P[this.sel], ty = M.y + M.h + 6;
  G.text(ctx, p.name + (here === p ? ' — 지금 있는 곳' : ''), B.x + 12, ty, '#66161b', 'g9');
  G.wrap(p.desc, B.w - 24, 'g9').slice(0, 2).forEach(function (l, i) { G.text(ctx, l, B.x + 12, ty + 12 + i * 11, '#2b2a35', 'g9'); });
};

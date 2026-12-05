// Common UI: screen stack, panels, dialogue & narration, HUD, touch controls.
'use strict';
G.ui = {
  stack: [],
  push: function (s) { s.done = false; s.t = 0; this.stack.push(s); if (s.open) s.open(); return s; },
  pop: function (s) {
    var i = this.stack.indexOf(s || this.top());
    if (i < 0) return;
    var x = this.stack.splice(i, 1)[0];
    x.done = true; if (x.close) x.close();
  },
  top: function () { return this.stack[this.stack.length - 1]; },
  blocking: function () { return this.stack.some(function (s) { return s.modal !== false; }); },
  update: function (dt) { var t = this.top(); if (t) { t.t += dt; if (t.update) t.update(dt); } this.stack.forEach(function (s) { if (s !== t && s.bg) s.bg(dt); }); },
  draw: function (ctx) { this.stack.forEach(function (s) { if (s.draw) s.draw(ctx); }); },
};

// nine-slice panel from a hand-drawn frame sprite (corner size c)
G.panel = function (ctx, name, x, y, w, h, c) {
  var s = G.spr(name); if (!s) return;
  c = c || 6; x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  var mw = s.w - c * 2, mh = s.h - c * 2;
  var P = function (sx, sy, sw, sh, dx, dy, dw, dh) { if (dw > 0 && dh > 0) ctx.drawImage(s.img, s.x + sx, s.y + sy, sw, sh, dx, dy, dw, dh); };
  P(0, 0, c, c, x, y, c, c); P(s.w - c, 0, c, c, x + w - c, y, c, c);
  P(0, s.h - c, c, c, x, y + h - c, c, c); P(s.w - c, s.h - c, c, c, x + w - c, y + h - c, c, c);
  P(c, 0, mw, c, x + c, y, w - 2 * c, c); P(c, s.h - c, mw, c, x + c, y + h - c, w - 2 * c, c);
  P(0, c, c, mh, x, y + c, c, h - 2 * c); P(s.w - c, c, c, mh, x + w - c, y + c, c, h - 2 * c);
  P(c, c, mw, mh, x + c, y + c, w - 2 * c, h - 2 * c);
};
G.tapIn = function (r) {
  var T = G.input.taps;
  for (var i = 0; i < T.length; i++) if (!T[i].moved && G.pointIn(T[i].x, T[i].y, r)) { T.splice(i, 1); return true; }
  return false;
};
G.anyTap = function () {
  // taps on things that stay live under a dialogue (G.tapGuard) are left alone
  var T = G.input.taps, keep = G.tapGuard ? T.filter(function (t) { return G.tapGuard(t); }) : [];
  if (T.length > keep.length) { G.input.taps = keep; return true; }
  return false;
};
G.hover = function (r) { var m = G.input.mouse; return !G.input.touchMode && G.pointIn(m.x, m.y, r); };

// ------------------------------------------------------------------ dialogue
// kinds: 'narr' (the novel's narration), 'think' (Winston's inner voice,
// with portrait), 'say' (spoken line, with portrait), 'read' (printed text).
G.PORTRAITS = { winston: '윈스턴', obrien: '오브라이언', julia: '검은 머리 아가씨', sandy: '모래색 머리 여자' };
G.Dialog = function (o) {
  this.o = o; this.kind = o.kind || 'narr'; this.modal = true; this.allowStick = false;
  this.pages = null; this.page = 0; this.shown = 0; this.result = null;
};
G.Dialog.prototype.layout = function () {
  var S = G.screen, k = this.kind;
  var w = Math.min(S.W - 16, k === 'narr' ? 400 : 440);
  var port = (k === 'think' || k === 'say') && this.o.who;
  var tw = w - 20 - (port ? 64 : 0);
  if (!this.pages) {
    var lines = G.wrap(this.o.text, tw, 'g11'), per = 4;
    this.pages = [];
    for (var i = 0; i < lines.length; i += per) this.pages.push(lines.slice(i, i + per));
    if (!this.pages.length) this.pages.push(['']);
  }
  var h = port ? 76 : Math.max(36, this.pages[0].length * 14 + 16);
  if (!port) h = Math.max(h, Math.max.apply(null, this.pages.map(function (p) { return p.length; })) * 14 + 16);
  var x = Math.floor((S.W - w) / 2), y = S.H - h - 8;
  if (this.o.pos === 'top') y = 8;
  if (this.o.pos === 'mid') y = Math.floor((S.H - h) / 2);
  return { x: x, y: y, w: w, h: h, tw: tw, port: port };
};
G.Dialog.prototype.update = function (dt) {
  var L = this.layout(), page = this.pages[this.page], total = page.join('').length;
  var cps = 38 * (G.settings.textSpeed || 1) * (this.o.slow ? 0.5 : 1);
  var before = Math.floor(this.shown);
  if (this.shown < total) this.shown = Math.min(total, this.shown + cps * dt);
  if (this.kind === 'say' && Math.floor(this.shown) !== before && Math.floor(this.shown) % 3 === 0) G.audio.play('blip', { f: this.o.blip || 480 });
  var adv = G.hit('a') || G.anyTap() || (G.hit('b') && !this.o.choices);
  if (this.o.auto && this.shown >= total) { this.autoT = (this.autoT || 0) + dt; if (this.autoT > this.o.auto) adv = true; }
  if (this.o.choices && this.shown >= total && this.page === this.pages.length - 1) return this.updateChoices(L);
  if (adv) {
    if (this.shown < total) this.shown = total;
    else if (this.page < this.pages.length - 1) { this.page++; this.shown = 0; this.autoT = 0; G.audio.play('paper', { dur: 0.1, v: 0.3 }); }
    else { G.ui.pop(this); }
  }
};
G.Dialog.prototype.updateChoices = function (L) {
  var C = this.o.choices; this.sel = this.sel || 0;
  if (G.hit('up')) { this.sel = (this.sel + C.length - 1) % C.length; G.audio.play('ui', { k: 'move' }); }
  if (G.hit('down')) { this.sel = (this.sel + 1) % C.length; G.audio.play('ui', { k: 'move' }); }
  var rs = this.choiceRects(L);
  for (var i = 0; i < rs.length; i++) if (G.tapIn(rs[i])) { this.sel = i; return this.choose(i); }
  for (i = 0; i < rs.length; i++) if (G.hover(rs[i])) this.sel = i;
  if (G.hit('a')) this.choose(this.sel);
};
G.Dialog.prototype.choose = function (i) { this.result = this.o.choices[i].v !== undefined ? this.o.choices[i].v : i; G.audio.play('ui', { k: 'ok' }); G.ui.pop(this); };
G.Dialog.prototype.choiceRects = function (L) {
  var C = this.o.choices, w = 0;
  C.forEach(function (c) { w = Math.max(w, G.textWidth(c.t) + 24); });
  var h = C.length * 15 + 8, x = L.x + L.w - w - (L.port ? 64 : 0), y = L.y - h - 4;
  return C.map(function (c, i) { return { x: x, y: y + 4 + i * 15, w: w, h: 15, px: x, py: y, pw: w, ph: h }; });
};
G.Dialog.prototype.draw = function (ctx) {
  var L = this.layout(), k = this.kind, page = this.pages[this.page];
  var frame = { narr: 'ui_narr', think: 'ui_box', say: 'ui_box', read: 'ui_paper', tele: 'ui_tele' }[k] || 'ui_box';
  G.panel(ctx, frame, L.x, L.y, L.w, L.h, 6);
  var col = { narr: '#e4ddd0', think: '#e4ddd0', say: '#f6f3ea', read: '#2b2a35', tele: '#c9dcd2' }[k];
  var shadow = k === 'read' ? null : '#0d0c12';
  var n = Math.floor(this.shown), ty = L.y + 9;
  if (L.port && L.h > page.length * 14 + 16) ty = L.y + Math.floor((L.h - page.length * 14) / 2) - 1;
  for (var i = 0; i < page.length; i++) {
    var line = page[i];
    var vis = line.slice(0, Math.max(0, n));
    n -= line.length;
    G.text(ctx, vis, L.x + 10, ty + i * 14, this.o.color || col, 'g11', shadow);
  }
  if (L.port) {
    var px = L.x + L.w - 60, py = L.y + 5;
    G.draw(ctx, 'ui_portrait', px, py);
    var pn = 'pt_' + this.o.who + '_' + (this.o.expr || 'n');
    if (!G.assets.sprites[pn]) pn = 'pt_' + this.o.who + '_n';
    G.draw(ctx, pn, px + 4, py + 4);
    var name = this.o.name || G.PORTRAITS[this.o.who] || '';
    G.text(ctx, name, px + 28, py + 57, '#c9c4be', 'g9', '#0d0c12', 'center');
  }
  var total = page.join('').length;
  if (this.shown >= total && !(this.o.choices && this.page === this.pages.length - 1) && !this.o.auto) {
    G.draw(ctx, k === 'read' ? 'ui_next_dark' : 'ui_next', L.x + L.w - (L.port ? 70 : 14), L.y + L.h - 10 + (Math.floor(G.t * 3) % 2));
  }
  if (this.o.choices && this.shown >= total && this.page === this.pages.length - 1) {
    var rs = this.choiceRects(L), r0 = rs[0];
    G.panel(ctx, 'ui_box', r0.px, r0.py, r0.pw, r0.ph, 6);
    var self = this;
    this.o.choices.forEach(function (c, i) {
      var r = rs[i];
      if (i === self.sel) G.draw(ctx, 'ui_cursor', r.x + 5, r.y + 4);
      G.text(ctx, c.t, r.x + 15, r.y + 1, i === self.sel ? '#ffd98a' : '#c9c4be', 'g11', '#0d0c12');
    });
  }
};
G.say = function (who, text, o) { o = o || {}; o.kind = 'say'; o.who = who; o.text = text; return G.ui.push(new G.Dialog(o)); };
G.think = function (text, expr, o) { o = o || {}; o.kind = 'think'; o.who = 'winston'; o.expr = expr || 'n'; o.text = text; return G.ui.push(new G.Dialog(o)); };
G.narr = function (text, o) { o = o || {}; o.kind = o.kind || 'narr'; o.text = text; return G.ui.push(new G.Dialog(o)); };
G.ask = function (text, choices, o) { o = o || {}; o.kind = o.kind || 'think'; if (o.kind === 'think') o.who = o.who || 'winston'; o.text = text; o.choices = choices; return G.ui.push(new G.Dialog(o)); };

// ------------------------------------------------------------------ running narration
// The novel's narration laid over a scene that keeps going.  A line types
// out in a low panel, stays long enough to be read and gives way to the
// next, while the people, the screen and the player's own controls carry on
// underneath.  A tap on the panel (or A while a cutscene holds the player)
// hurries a line along.  G.flow.line() returns a waitable: a script may
// yield it to wait until the line has been read.
G.flow = {
  q: [], cur: null, PER: 5,
  line: function (text, o) { var it = { text: text, o: o || {}, done: false }; this.q.push(it); return it; },
  // a line that goes in next, ahead of whatever is waiting
  soon: function (text, o) { var it = { text: text, o: o || {}, done: false }; this.q.unshift(it); return it; },
  busy: function () { return !!this.cur || this.q.length > 0; },
  clear: function () { this.q.forEach(function (it) { it.done = true; }); this.q = []; if (this.cur) this.cur.done = true; this.cur = null; },
  about: function () { return this.cur ? this.cur.o.about : null; },
  layout: function () {
    // on touch screens the panel keeps clear of the A/B buttons on the right
    var S = G.screen, touch = G.showTouch(), w = Math.min(S.W - (touch ? 100 : 16), 460), c = this.cur;
    if (c.pages && c.w !== w) c.pages = null;
    c.w = w;
    if (!c.pages) {
      var L = G.wrap(c.text, w - 20, 'g9'), per = this.PER;
      c.pages = [];
      for (var i = 0; i < L.length; i += per) c.pages.push(L.slice(i, i + per));
      c.page = 0; c.shown = 0; c.hold = 0;
    }
    var n = 0; c.pages.forEach(function (pg) { n = Math.max(n, pg.length); });
    var h = n * 11 + 14, x = touch ? 8 : Math.floor((S.W - w) / 2), y = S.H - h - 8;
    return { x: x, y: y, w: w, h: h };
  },
  update: function (dt) {
    if (!this.cur) { if (!this.q.length) return; this.cur = this.q.shift(); }
    var c = this.cur, L = this.layout();
    if (G.ui.blocking()) return;                       // waits under a modal screen
    var page = c.pages[c.page], total = page.join('').length, sp = G.settings.textSpeed || 1;
    // typed at 30 characters a second; then held so the whole page takes
    // about as long as it takes to read it (roughly nine characters a second)
    var hold = Math.max(1.3, total / (9 * sp) + 1.0 - total / (30 * sp));
    if (c.shown < total) c.shown = Math.min(total, c.shown + 30 * sp * dt); else c.hold += dt;
    var hurry = G.tapIn(L) || (G.cutscene && G.hit('a'));
    if (hurry && c.shown < total) { c.shown = total; hurry = false; }
    if (hurry || c.hold >= hold) {
      if (c.page < c.pages.length - 1) { c.page++; c.shown = 0; c.hold = 0; }
      else { c.done = true; this.cur = null; }
    }
    c.k = c.shown < total ? 0 : Math.min(1, c.hold / hold);
  },
  draw: function (ctx) {
    var c = this.cur;
    if (!c || G.ui.blocking()) return;
    var L = this.layout(), page = c.pages[c.page];
    ctx.save(); ctx.globalAlpha = 0.92;
    G.panel(ctx, 'ui_narr', L.x, L.y, L.w, L.h, 6);
    ctx.restore();
    var n = Math.floor(c.shown);
    for (var i = 0; i < page.length; i++) {
      var line = page[i];
      G.text(ctx, line.slice(0, Math.max(0, n)), L.x + 10, L.y + 7 + i * 11, '#e4ddd0', 'g9', '#0d0c12');
      n -= line.length;
    }
    // how long before it moves on, as a hairline along the bottom edge
    G.rect(ctx, L.x + 8, L.y + L.h - 4, Math.round((L.w - 16) * (c.k || 0)), 1, '#8c8a93');
  },
};

// ------------------------------------------------------------------ HUD
G.hud = {
  toasts: [], captions: [], hidden: false, objective: '', eye: null,
  gain: function (id, n) { var I = G.ITEMS[id]; if (!I) return; this.toasts.push({ id: id, n: n, t: 0, text: I.name + (n > 1 ? ' ×' + n : '') }); G.audio.play('ui', { k: 'ok' }); },
  note: function (text) { this.toasts.push({ id: null, t: 0, text: text }); },
  caption: function (text, dur, style) { this.captions = [{ text: text, t: 0, dur: dur || 4, style: style || 'tele' }]; },
  update: function (dt) {
    G.flow.update(dt);
    this.toasts.forEach(function (t) { t.t += dt; }); this.toasts = this.toasts.filter(function (t) { return t.t < 3; });
    this.captions.forEach(function (c) { c.t += dt; }); this.captions = this.captions.filter(function (c) { return c.t < c.dur; });
  },
  hotbarRect: function () {
    var S = G.screen, n = G.HOTBAR, w = n * 18 + 6;
    return { x: Math.floor((S.W - w) / 2), y: S.H - 25, w: w, h: 24 };
  },
  draw: function (ctx) {
    if (this.hidden) return;
    var S = G.screen, C = G.S.clock;
    // date & time plate (top-left): a Party-issue enamel plate
    var mem = G.flag('memory');
    G.panel(ctx, mem ? 'ui_plate_mem' : 'ui_plate', 4, 4, 92, 30, 5);
    var date = C.month + '월 ' + C.day + '일 ' + G.clock.WDAY[C.wday] + '요일';
    G.text(ctx, date, 50, 7, mem ? '#2b2a35' : '#c9c4be', 'g9', null, 'center');
    G.text(ctx, G.clock.hm(), 50, 18, mem ? '#3b3428' : '#f6f3ea', 'g11b', null, 'center');
    if (mem) G.text(ctx, '회상', 88, 19, '#66161b', 'g9', null, 'right');
    if (this.objective && !G.cutscene) {
      G.draw(ctx, 'ui_dot', 7, 39);
      G.text(ctx, this.objective, 14, 35, '#c9c4be', 'g9', '#0d0c12');
    }
    // telescreen line-of-sight indicator
    if (this.eye !== null) {
      var ex = 100, ey = 6;
      G.panel(ctx, 'ui_plate', ex, ey - 2, this.eye ? 74 : 62, 16, 5);
      G.draw(ctx, this.eye ? 'ico_eye_open' : 'ico_eye_shut', ex + 4, ey + 2);
      G.text(ctx, this.eye ? '시야 안' : '시야 밖', ex + 20, ey + 1, this.eye ? '#e06a4a' : '#8c8a93', 'g9');
      if (this.eye) G.text(ctx, '●', ex + 64, ey, Math.floor(G.t * 2) % 2 ? '#c23a2a' : '#5b2448', 'g9');
    }
    // hotbar
    var H = this.hotbarRect();
    G.panel(ctx, 'ui_bar', H.x, H.y, H.w, H.h, 5);
    for (var i = 0; i < G.HOTBAR; i++) {
      var sx = H.x + 3 + i * 18, sy = H.y + 3;
      G.draw(ctx, i === G.S.sel ? 'ui_slot_sel' : 'ui_slot', sx, sy);
      var it = G.S.inv[i];
      if (it) { G.draw(ctx, 'it_' + it.id, sx + 1, sy + 1); if (it.n > 1) G.text(ctx, String(it.n), sx + 17, sy + 8, '#f6f3ea', 'g9', '#0d0c12', 'right'); }
    }
    // toasts
    var ty = H.y - 18;
    this.toasts.forEach(function (t) {
      var a = t.t < 0.2 ? t.t / 0.2 : t.t > 2.6 ? (3 - t.t) / 0.4 : 1;
      var w = G.textWidth(t.text, 'g9') + (t.id ? 26 : 14);
      ctx.save(); ctx.globalAlpha = a;
      G.panel(ctx, 'ui_plate', Math.floor((S.W - w) / 2), ty, w, 16, 5);
      if (t.id) G.draw(ctx, 'it_' + t.id, Math.floor((S.W - w) / 2) + 3, ty);
      G.text(ctx, t.text, Math.floor((S.W - w) / 2) + (t.id ? 21 : 7), ty + 2, '#f6f3ea', 'g9');
      ctx.restore();
      ty -= 18;
    });
    G.flow.draw(ctx);
    // telescreen captions (subtitles of the broadcast)
    this.captions.forEach(function (c) {
      var lines = G.wrap(c.text, Math.min(320, S.W - 40), 'g9');
      var w = 0; lines.forEach(function (l) { w = Math.max(w, G.textWidth(l, 'g9')); });
      w += 24; var h = lines.length * 11 + 8, x = Math.floor((S.W - w) / 2), y = 40;
      // keep clear of the objective line under the clock plate
      var hud = G.hud, ow = hud.objective && !G.cutscene ? 18 + G.textWidth(hud.objective, 'g9') : 0;
      if (ow && x < ow) y = 49;
      var a = c.t < 0.15 ? c.t / 0.15 : c.t > c.dur - 0.4 ? Math.max(0, (c.dur - c.t) / 0.4) : 1;
      ctx.save(); ctx.globalAlpha = a;
      G.panel(ctx, c.style === 'tele' ? 'ui_tele' : 'ui_plate', x, y, w, h, 6);
      if (c.style === 'tele') G.draw(ctx, 'ico_tele', x + 4, y + 3);
      lines.forEach(function (l, i) { G.text(ctx, l, x + (c.style === 'tele' ? 16 : 12), y + 4 + i * 11, c.style === 'tele' ? '#c9dcd2' : '#e4ddd0', 'g9'); });
      ctx.restore();
    });
  },
  // touch hotbar taps & buttons
  handleTaps: function () {
    var H = this.hotbarRect(), T = G.input.taps;
    for (var i = 0; i < T.length; i++) {
      var t = T[i];
      if (!t.moved && G.pointIn(t.x, t.y, H)) {
        var k = Math.floor((t.x - H.x - 3) / 18);
        if (k >= 0 && k < G.HOTBAR) { G.S.sel = k; G.audio.play('ui', { k: 'move' }); var it = G.S.inv[k]; if (it) G.hud.note(G.ITEMS[it.id].name); }
        T.splice(i, 1); i--;
      }
    }
  },
};

G.drawTouch = function (ctx) {
  if (!G.showTouch()) return;
  var L = G.input.layout(), I = G.input;
  var inWorld = G.state === 'world' && !G.ui.blocking();
  if (I.stick.active) {
    G.draw(ctx, 'touch_base', Math.round(I.stick.ox) - 20, Math.round(I.stick.oy) - 20);
    var dx = I.stick.x - I.stick.ox, dy = I.stick.y - I.stick.oy, d = Math.sqrt(dx * dx + dy * dy), R = 14;
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    G.draw(ctx, 'touch_knob', Math.round(I.stick.ox + dx) - 8, Math.round(I.stick.oy + dy) - 8);
  } else if (inWorld && G.ui.stack.length === 0 && !G.cutscene) {
    ctx.save(); ctx.globalAlpha = 0.45;
    G.draw(ctx, 'touch_base', 34 - 20, G.screen.H - 44 - 20);
    G.draw(ctx, 'touch_knob', 34 - 8, G.screen.H - 44 - 8);
    ctx.restore();
  }
  ctx.save(); ctx.globalAlpha = 0.85;
  G.draw(ctx, I.held.a ? 'touch_a_dn' : 'touch_a', L.a.x - 17, L.a.y - 17);
  G.draw(ctx, I.held.b ? 'touch_b_dn' : 'touch_b', L.b.x - 13, L.b.y - 13);
  if (G.state === 'world' && !G.ui.blocking()) {
    G.draw(ctx, 'touch_small', L.inv.x - 11, L.inv.y - 11); G.draw(ctx, 'ico_bag', L.inv.x - 6, L.inv.y - 6);
    G.draw(ctx, 'touch_small', L.menu.x - 11, L.menu.y - 11); G.draw(ctx, 'ico_menu', L.menu.x - 6, L.menu.y - 6);
    G.draw(ctx, 'touch_small', L.map.x - 11, L.map.y - 11); G.draw(ctx, 'ico_map', L.map.x - 6, L.map.y - 6);
  }
  ctx.restore();
};

// Things in Winston's flat that open their own screens: the telescreen's
// dimming switch, the window, the kitchen shelf (gin), the cigarettes, the
// food safe, the drawer of the alcove table, the desk and the diary itself.
// Every screen is built from hand-drawn sprites; code only places them.
'use strict';

// ------------------------------------------------------------------ drawing helpers
G.drawScaled = function (ctx, name, x, y, k, alpha, flip) {
  var s = G.spr(name); if (!s) return;
  if (alpha !== undefined && alpha < 1) { ctx.save(); ctx.globalAlpha *= alpha; }
  if (flip) { ctx.save(); ctx.translate(Math.round(x) + s.w * k, Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w * k, s.h * k); ctx.restore(); }
  else ctx.drawImage(s.img, s.x, s.y, s.w, s.h, Math.round(x), Math.round(y), s.w * k, s.h * k);
  if (alpha !== undefined && alpha < 1) ctx.restore();
};
// text at an integer scale (large neat capitals in the diary)
G.textScaled = function (ctx, str, x, y, color, font, k) {
  var f = G.assets.fonts[font || 'g11']; if (!f) return;
  var img = G.fontTint(f, color), cx = Math.round(x);
  for (var i = 0; i < str.length; i++) {
    var m = f.m[str[i]]; if (!m) { cx += 6 * k; continue; }
    if (m[4] > 0) ctx.drawImage(img, m[0], m[1], m[4], f.lh, cx + m[3] * k, Math.round(y), m[4] * k, f.lh * k);
    cx += m[2] * k;
  }
};
G.tile = function (ctx, name, x, y, w, h) {
  var s = G.spr(name); if (!s) return;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (var yy = y; yy < y + h; yy += s.h) for (var xx = x; xx < x + w; xx += s.w) ctx.drawImage(s.img, s.x, s.y, s.w, s.h, xx, yy, s.w, s.h);
  ctx.restore();
};
G.dim = function (ctx, a, col) { ctx.save(); ctx.globalAlpha = a; G.rect(ctx, 0, 0, G.screen.W, G.screen.H, col || '#0d0c12'); ctx.restore(); };
G.pointerDown = function () {
  var P = G.input.pointers;
  for (var k in P) if (!P[k].btn && G.input.stick.id !== k) return true;
  return false;
};

// ------------------------------------------------------------------ full-screen effects
// (gin: the face burning scarlet, eyes swimming, the blow of a rubber club)
G.fx = { red: 0, swim: 0, dark: 0, warm: 0 };
G.postFx = function (ctx) {
  var F = G.fx, S = G.screen;
  if (F.swim > 0.01) {
    var c = G._fxCanvas || (G._fxCanvas = document.createElement('canvas'));
    if (c.width !== S.W || c.height !== S.H) { c.width = S.W; c.height = S.H; }
    var x = c.getContext('2d'); x.clearRect(0, 0, S.W, S.H); x.drawImage(S.buf, 0, 0);
    ctx.save(); ctx.globalAlpha = 0.45 * F.swim;
    ctx.drawImage(c, Math.round(Math.sin(G.t * 2.3) * 3 * F.swim), Math.round(Math.cos(G.t * 1.7) * 2 * F.swim));
    ctx.restore();
  }
  if (F.red > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = F.red; G.rect(ctx, 0, 0, S.W, S.H, '#e06a4a'); ctx.restore(); }
  if (F.warm > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = F.warm; G.rect(ctx, 0, 0, S.W, S.H, '#f2a84a'); ctx.restore(); }
  if (F.dark > 0.01) G.dim(ctx, F.dark);
};
G.fxTo = function (k, v, dur) {
  var from = G.fx[k], t0 = G.t;
  return G.task(function (done) {
    G.run(function* () {
      while (G.t - t0 < dur) { G.fx[k] = G.lerp(from, v, (G.t - t0) / dur); yield 0; }
      G.fx[k] = v; done();
    });
  });
};

// ------------------------------------------------------------------ the telescreen's broadcasts
G.tele = {
  PROGS: {
    pigiron: { img: 'tele_pigiron', lines: [
      '……이어서 제9차 3개년 계획의 선철 생산 실적을 알려 드립니다.',
      '4분기 선철 생산량은 계획 대비 백십칠 퍼센트를 기록하였습니다.',
      '중부 제철 지구의 열두 개 공장 가운데 아홉 곳이 할당량을 초과 달성하였습니다.',
      '다음은 지구별 수치입니다. 제1지구, 백사 퍼센트. 제2지구, 백십 퍼센트. 제3지구, 백이 퍼센트.',
      '제9차 3개년 계획은 예정보다 앞당겨 초과 달성될 것으로 보입니다.',
    ] },
    march: { img: 'tele_march', music: 'march' },
    static: { img: 'tele_static' },
  },
  prog: null, i: 0, next: 0, g: -1,
  set: function (p) {
    this.prog = p; this.i = 0; this.next = G.t + 1.2;
    if (G.S) G.S.flags.teleProg = p;
    var P = this.PROGS[p];
    if (P && P.music) G.audio.music(P.music); else G.audio.stopMusic(0.6);
    this.g = -1;
  },
  frame: function () { var P = this.PROGS[this.prog]; return P ? P.img : 'tele_static'; },
  // how loud the set sounds where Winston is (only in the flat)
  gain: function () {
    // the Records Department's own big screen speaks on the same bus
    if (G.world.map && G.world.map.id === 'records') return 1;
    if (!G.world.map || G.world.map.id !== 'flat') return 0;
    var dial = [1, 0.62, 0.38][G.S.flags.teleVol || 0];
    var x = G.player.x, room = x < 72 ? 0.55 : x > 272 && x < 320 ? 0.7 : 1;
    if (G.S.flags.memory) room = 0;
    return dial * room;
  },
  update: function () {
    if (!this.prog) return;
    var g = this.gain();
    if (Math.abs(g - this.g) > 0.01) {
      this.g = g; G.audio.voiceBus(g, 0.25);
      if (this.PROGS[this.prog].music) G.audio.musicVolume(g, 0.25);
    }
    var P = this.PROGS[this.prog];
    if (P.lines && g > 0 && G.world.map.id === 'flat' && G.t >= this.next) {
      var line = P.lines[this.i % P.lines.length]; this.i++;
      var dur = G.audio.speak(line, { pitch: 112, rate: 0.1 }) || line.length * 0.1;
      if (G.state === 'world' && !G.ui.stack.some(function (s) { return s.hideHud; })) G.hud.caption(line, Math.max(3, dur + 0.6), 'tele');
      this.next = G.t + dur + 2.5;
    }
  },
};
G.drawBroadcast = function (ctx, x, y, which) {
  if (which === 'small') return;
  G.draw(ctx, G.tele.frame(), x, y, false, 0.85 - (G.S && G.S.flags.teleVol ? G.S.flags.teleVol * 0.15 : 0));
};

// ------------------------------------------------------------------ a screen of things to touch
// o: { layout(S)->L, draw(ctx,L), spots(L)->[{x,y,w,h,label,fn}], update(dt), canClose(), onClose() }
G.Hot = function (o) { this.o = o || {}; this.modal = true; this.hideHud = true; this.sel = 0; this.lock = false; };
G.Hot.prototype.L = function () { return this.o.layout ? this.o.layout.call(this, G.screen) : { x: 0, y: 0, w: G.screen.W, h: G.screen.H }; };
G.Hot.prototype.spots = function () {
  var L = this.L();
  return (this.o.spots ? this.o.spots.call(this, L) : []).filter(function (s) { return s && !s.hidden; });
};
G.Hot.prototype.closable = function () { return !this.lock && (this.o.canClose ? this.o.canClose.call(this) : true); };
G.Hot.prototype.closeRect = function () { return { x: G.screen.W - 26, y: 4, w: 22, h: 22 }; };
G.nearestSpot = function (sp, cur, d) {
  var c = sp[cur] || sp[0], cx = c.x + c.w / 2, cy = c.y + c.h / 2, best = cur, bd = 1e9;
  sp.forEach(function (s, i) {
    if (i === cur) return;
    var dx = s.x + s.w / 2 - cx, dy = s.y + s.h / 2 - cy, along = dx * d[0] + dy * d[1];
    if (along <= 2) return;
    var across = Math.abs(dx * d[1]) + Math.abs(dy * d[0]), score = along + across * 2;
    if (score < bd) { bd = score; best = i; }
  });
  return best;
};
G.Hot.prototype.update = function (dt) {
  if (this.o.update) this.o.update.call(this, dt);
  if (this.lock) { G.input.taps = []; return; }
  var sp = this.spots(), i;
  if (this.sel >= sp.length) this.sel = 0;
  for (i = 0; i < sp.length; i++) if (G.hover(sp[i])) this.sel = i;
  if (this.closable() && G.tapIn(this.closeRect())) { G.audio.play('ui', { k: 'back' }); return this.close(); }
  for (i = 0; i < sp.length; i++) if (G.tapIn(sp[i])) { this.sel = i; return this.activate(sp[i]); }
  G.input.taps = [];
  var D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  for (var k in D) if (G.hit(k) && sp.length) { var n = G.nearestSpot(sp, this.sel, D[k]); if (n !== this.sel) { this.sel = n; G.audio.play('ui', { k: 'move' }); } }
  if (G.hit('a') && sp[this.sel]) return this.activate(sp[this.sel]);
  if ((G.hit('b') || G.hit('menu')) && this.closable()) { G.audio.play('ui', { k: 'back' }); return this.close(); }
};
G.Hot.prototype.activate = function (s) { if (s.fn) s.fn.call(this, s); };
G.Hot.prototype.close = function () { G.ui.pop(this); if (this.o.onClose) this.o.onClose.call(this); };
G.Hot.prototype.busy = function (gen) {   // run a little scene inside this screen
  var self = this; self.lock = true;
  return G.run(function* () { yield* gen(); self.lock = false; });
};
G.Hot.prototype.draw = function (ctx) {
  var L = this.L();
  if (this.o.draw) this.o.draw.call(this, ctx, L);
  if (this.lock || G.ui.top() !== this) return;
  var sp = this.spots(), s = sp[this.sel];
  if (s) {
    var b = Math.floor(G.t * 3) % 2, col = '#ffd98a';
    var x0 = s.x - 2 - b, y0 = s.y - 2 - b, x1 = s.x + s.w + 1 + b, y1 = s.y + s.h + 1 + b;
    [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(function (c) {
      G.rect(ctx, c[0] - (c[2] < 0 ? 3 : 0), c[1], 4, 1, col); G.rect(ctx, c[0], c[1] - (c[3] < 0 ? 3 : 0), 1, 4, col);
    });
    if (s.label) {
      var w = G.textWidth(s.label, 'g9') + 14, S = G.screen;
      G.panel(ctx, 'ui_plate', Math.floor((S.W - w) / 2), S.H - 20, w, 16, 5);
      G.text(ctx, s.label, Math.floor(S.W / 2), S.H - 18, '#f6f3ea', 'g9', null, 'center');
    }
  }
  if (this.closable()) G.draw(ctx, 'ui_x', this.closeRect().x + 4, this.closeRect().y + 4);
};

// ------------------------------------------------------------------ telescreen close-up
G.teleView = function () {
  return G.ui.push(new G.Hot({
    layout: function (S) { var w = 212, h = 138; return { x: Math.floor((S.W - w) / 2), y: Math.floor((S.H - h) / 2) - 10, w: w, h: h }; },
    draw: function (ctx, L) {
      G.tile(ctx, 'lr_wp_m', 0, 0, G.screen.W, G.screen.H); G.dim(ctx, 0.45);
      G.panel(ctx, 'tv_bezel', L.x, L.y, L.w, L.h, 8);
      var sx = L.x + 16, sy = L.y + 14, vol = G.S.flags.teleVol || 0;
      G.rect(ctx, sx - 6, sy - 5, 182, 110, '#1b1a23');
      G.drawScaled(ctx, G.tele.frame(), sx, sy, 5, 1 - vol * 0.18);
      ctx.save(); ctx.globalAlpha = 0.16;
      for (var y = 0; y < 100; y += 2) G.rect(ctx, sx, sy + y, 170, 1, '#0d0c12');
      ctx.restore();
      G.draw(ctx, 'tv_knob_' + vol, L.x + L.w - 32, L.y + L.h + 4);
      G.text(ctx, ['밝게', '중간', '어둡게'][vol], L.x + L.w - 21, L.y + L.h + 27, '#8c8a93', 'g9', '#0d0c12', 'center');
    },
    spots: function (L) {
      var self = this;
      return [
        { x: L.x + 12, y: L.y + 10, w: L.w - 24, h: L.h - 20, label: '화면', fn: function () {
          self.busy(function* () {
            yield G.narr('직사각형의 금속판. 흐린 거울 같은 그것이 오른쪽 벽면의 일부를 이루고 있었다. 목소리는 거기서 나왔다.');
            yield G.narr('텔레스크린은 송신과 수신을 동시에 했다. 아주 낮은 속삭임보다 큰 소리라면 윈스턴이 내는 어떤 소리든 잡아낼 것이다. 게다가 이 금속판의 시야 안에 있는 한, 그는 들리는 것만이 아니라 보이기도 했다.');
            yield G.narr('언제 감시당하고 있는지 알 길은 없었다. 사람은 자기가 내는 모든 소리가 엿들리고, 어둠 속이 아니라면 모든 움직임이 낱낱이 살펴진다는 가정 아래 살아야 했다. 아니, 실제로 그렇게 살았다. 본능이 되어 버린 습관에 따라.');
          });
        } },
        { x: L.x + L.w - 34, y: L.y + L.h + 2, w: 26, h: 26, label: '스위치', fn: function () {
          var F = G.S.flags;
          self.busy(function* () {
            if ((F.teleVol || 0) < 2) {
              F.teleVol = (F.teleVol || 0) + 1;
              G.audio.play('switch'); G.tele.g = -1;
              if (!F.teleDim) {
                F.teleDim = true;
                yield G.narr('윈스턴이 스위치를 돌리자 목소리가 조금 낮아졌다. 그래도 말소리는 여전히 알아들을 수 있었다.');
                if (G.chapterEvent) G.chapterEvent('teleDim');
              }
            } else {
              G.audio.play('click');
              yield G.narr('스위치는 더 돌아가지 않았다. 이 기계는 어둡게 할 수는 있어도 완전히 끌 방법은 없었다.');
            }
          });
        } },
      ];
    },
  }));
};

// ------------------------------------------------------------------ the window
// helicopter and dust follow hand-written paths [t, x, y]
G.HELI_PATH = [[0, 340, 40], [2.2, 262, 70], [3.6, 236, 86], [5.0, 232, 84], [5.6, 214, 74], [6.6, 160, 40], [7.6, 110, 14], [8.4, 70, -20], [14, 70, -20]];
G.EDDIES = [
  { path: [[0, 150, 168], [1.5, 176, 160], [3, 196, 166], [4.5, 226, 158], [6, 256, 164], [7, 280, 158]], off: 0 },
  { path: [[0, 240, 170], [1.2, 262, 162], [2.4, 286, 168], [3.6, 312, 160]], off: 2.6 },
];
G.pathAt = function (P, t) {
  if (t <= P[0][0]) return P[0];
  for (var i = 1; i < P.length; i++) if (t <= P[i][0]) { var a = P[i - 1], b = P[i], k = (t - a[0]) / (b[0] - a[0]); return [t, G.lerp(a[1], b[1], k), G.lerp(a[2], b[2], k)]; }
  return P[P.length - 1];
};
G.FLAP_T = [0.7, 0.25, 1.1, 0.35, 0.5, 0.2, 1.4, 0.3];
G.windowView = function () {
  var seen = G.S.flags.winSeen || (G.S.flags.winSeen = {});
  var t0 = G.t;
  return G.ui.push(new G.Hot({
    layout: function (S) { var w = 320, h = 176; return { x: Math.floor((S.W - w) / 2), y: Math.max(10, Math.floor((S.H - h) / 2) - 6), w: w, h: h }; },
    draw: function (ctx, L) {
      G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#43201e');
      G.tile(ctx, 'lr_wp_m', 0, 0, G.screen.W, G.screen.H); G.dim(ctx, 0.55);
      var x = L.x, y = L.y, t = G.t - t0;
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, L.w, L.h); ctx.clip();
      // a harsh blue sky, paler towards the haze
      G.rect(ctx, x, y, L.w, 64, '#3f7aa8'); G.rect(ctx, x, y + 64, L.w, 22, '#7fb1d6'); G.rect(ctx, x, y + 86, L.w, 30, '#c2dff0');
      G.draw(ctx, 'pan_far', x, y + 82); G.draw(ctx, 'pan_far', x + 160, y + 80);
      G.draw(ctx, 'pan_minitrue', x + 214, y + 22);
      G.draw(ctx, 'pan_houses', x + 112, y + 104); G.draw(ctx, 'pan_rubble', x + 208, y + 124); G.draw(ctx, 'pan_houses', x + 262, y + 106, true);
      var h = G.pathAt(G.HELI_PATH, t % 14);
      G.draw(ctx, 'heli_' + (Math.floor(G.t * 12) % 2), x + h[1], y + h[2]);
      // the street below and the hoarding with the torn poster
      G.rect(ctx, x + 104, y + 144, L.w - 104, 32, '#3e3d4a'); G.rect(ctx, x + 104, y + 144, L.w - 104, 2, '#2b2a35');
      G.draw(ctx, 'pan_hoard', x + 226, y + 152);
      G.text(ctx, '영사', x + 246, y + 153, '#c23a2a', 'g11b', null, 'center');
      var ft = (G.t * 1.0) % 4.0, acc = 0, fi = 0;
      for (var i = 0; i < G.FLAP_T.length; i++) { acc += G.FLAP_T[i]; if (ft < acc) { fi = i % 2; break; } }
      G.draw(ctx, 'pan_flap_' + fi, x + 235, y + 153);
      // the people down there, where their timetables put them [보충]
      var sw = G.LIFE && G.LIFE.people.find(function (q) { return q.id === 'sweeper'; });
      var swE = sw && G.LIFE.entryAt(sw, G.LIFE.now());
      if (swE && swE.map === 'street') G.draw(ctx, 'tiny_sw_' + (Math.floor(G.t * 1.6) % 2), x + 132 + Math.round(Math.sin(G.t * 0.05) * 14), y + 161);
      var wt = (t + 3) % 16;
      if (wt < 9) G.draw(ctx, 'tiny_walk_' + (Math.floor(G.t * 4) % 2), x + 318 - Math.round(wt * 24), y + 164);
      G.EDDIES.forEach(function (e) {
        var tt = (t + e.off) % (e.path[e.path.length - 1][0] + 1.5), p = G.pathAt(e.path, tt);
        if (tt <= e.path[e.path.length - 1][0]) G.draw(ctx, 'eddy_' + (Math.floor(G.t * 8) % 3), x + p[1], y + p[2]);
      });
      // the house front immediately opposite, with its poster
      G.tile(ctx, 'pan_brick', x, y + 58, 104, L.h - 58);
      G.rect(ctx, x, y + 54, 106, 4, '#8c8a93'); G.rect(ctx, x, y + 58, 106, 1, '#0d0c12'); G.rect(ctx, x + 104, y + 58, 2, L.h, '#2a1517');
      G.panel(ctx, 'poster_frame', x + 20, y + 66, 64, 100, 6);
      G.draw(ctx, 'bb_face', x + 32, y + 72);
      G.draw(ctx, 'bb_pupil', x + 32 + 14, y + 72 + 11); G.draw(ctx, 'bb_pupil', x + 32 + 24, y + 72 + 11);
      G.text(ctx, '빅 브라더가', x + 52, y + 124, '#2b2a35', 'g9', null, 'center');
      G.text(ctx, '당신을', x + 52, y + 135, '#2b2a35', 'g9', null, 'center');
      G.text(ctx, '지켜보고 있다', x + 52, y + 146, '#2b2a35', 'g9', null, 'center');
      ctx.restore();
      // sash window joinery
      G.panel(ctx, 'win_frame', L.x - 8, L.y - 8, L.w + 16, L.h + 16, 8);
      G.drawPart(ctx, 'win_bar_h', 0, 0, 8, 6, L.x, L.y + 84, L.w, 6);
      G.drawPart(ctx, 'win_bar_v', 0, 0, 6, 8, L.x + 104, L.y, 6, 84);
      G.drawPart(ctx, 'win_bar_v', 0, 0, 6, 8, L.x + 210, L.y, 6, 84);
      G.drawPart(ctx, 'win_bar_v', 0, 0, 6, 8, L.x + 157, L.y + 90, 6, L.h - 90);
    },
    spots: function (L) {
      var self = this, x = L.x, y = L.y, t = G.t - t0, h = G.pathAt(G.HELI_PATH, t % 14);
      function look(id, lines) {
        return function () {
          self.busy(function* () {
            for (var i = 0; i < lines.length; i++) {
              var l = lines[i];
              if (typeof l === 'function') yield l(); else yield G.narr(l);
            }
            seen[id] = true;
            if (G.chapterEvent) G.chapterEvent('window', id);
          });
        };
      }
      var S = [
        { x: x + 214, y: y + 22, w: 48, h: 72, label: '진리부', fn: look('minitrue', G.TEXT.minitrue) },
        { x: x + 20, y: y + 66, w: 64, h: 100, label: '맞은편 집의 포스터', fn: look('poster', G.TEXT.poster) },
        { x: x + 224, y: y + 148, w: 44, h: 22, label: '찢어진 포스터', fn: look('ingsoc', G.TEXT.ingsoc) },
        { x: x + 112, y: y + 104, w: 96, h: 40, label: '낡은 집들', fn: look('houses', G.TEXT.houses) },
        { x: x + 208, y: y + 118, w: 56, h: 26, label: '폭격 터', fn: look('rubble', G.TEXT.rubble) },
      ];
      if (h[2] > -10 && h[2] < 100) S.push({ x: x + h[1] - 4, y: y + h[2] - 4, w: 24, h: 16, label: '헬리콥터', fn: look('heli', G.TEXT.heli) });
      return S;
    },
    onClose: function () { if (G.chapterEvent) G.chapterEvent('windowClosed'); },
  }));
};

// ------------------------------------------------------------------ kitchen shelf: the gin
G.shelfView = function (prop) {
  var st = prop.state(), A = { lift: 0, pour: 0, cup: 0, drink: 0 };
  return G.ui.push(new G.Hot({
    layout: function (S) { return { x: Math.floor(S.W / 2) - 90, y: Math.floor(S.H / 2) - 40, w: 180, h: 10 }; },
    draw: function (ctx, L) {
      G.tile(ctx, 'kt_tiles', 0, 0, G.screen.W, G.screen.H); G.dim(ctx, 0.35);
      var by = L.y + 70;
      G.draw(ctx, 'sh_bracket', L.x + 10, by + 7); G.draw(ctx, 'sh_bracket', L.x + L.w - 20, by + 7, true);
      G.drawPart(ctx, 'sh_board', 0, 0, 16, 10, L.x, by, L.w, 10);
      // gin bottle (lifts and tilts over the cup while pouring)
      if (st.gin) {
        var gx = L.x + 20 + A.pour * 52, gy = by - 66 - A.lift * 14 - A.pour * 4;
        G.draw(ctx, 'big_gin', gx, gy);
        G.text(ctx, '승리', gx + 12, gy + 24, '#2b2a35', 'g9', null, 'center');
        G.text(ctx, '진', gx + 12, gy + 35, '#c23a2a', 'g9', null, 'center');
        if (A.pouring) G.rect(ctx, gx + 12, gy + 66, 1, by - 18 - (gy + 66) + 4, '#bcd2cf');
      }
      if (st.cup) {
        var cx = L.x + 74, cy = by - 22 - A.drink * 60;
        G.draw(ctx, 'big_cup', cx, cy);
        var lvl = Math.round(A.cup * 7);
        if (lvl > 0) G.rect(ctx, cx + 4, cy + 11 - lvl, 20, lvl, '#bcd2cf');
      }
      if (st.tin) G.draw(ctx, 'big_tin', L.x + 140, by - 30);
    },
    spots: function (L) {
      var self = this, by = L.y + 70, F = G.S.flags;
      return [
        st.gin ? { x: L.x + 20, y: by - 66, w: 26, h: 66, label: '병', fn: function () {
          if (F.gin) { self.busy(function* () { yield G.narr('승리 진. 병에는 아직 남아 있었다. 한 잔이면 충분했다.'); }); return; }
          if (G.chapterGate && !G.chapterGate('gin')) return;
          self.busy(function* () {
            yield G.narr('그는 선반에서 무색 액체가 든 병을 내렸다. 흰 상표에는 승리 진이라고만 찍혀 있었다. 중국 쌀술 같은, 들큼하고 기름진 냄새가 났다.');
            for (var k = 0; k <= 10; k++) { A.lift = k / 10; yield 0.02; }
            for (k = 0; k <= 10; k++) { A.pour = k / 10; yield 0.03; }
            A.pouring = true; G.audio.play('pour');
            for (k = 0; k <= 30; k++) { A.cup = k / 30; yield 0.04; }
            A.pouring = false;
            for (k = 10; k >= 0; k--) { A.pour = k / 10; A.lift = k / 10; yield 0.02; }
            st.ginLevel = Math.max(0, (st.ginLevel || 0.6) - 0.12);
            yield G.narr('그는 찻잔에 거의 한가득 따랐다. 그리고 충격에 대비해 마음을 다잡고, 약을 먹듯 단숨에 들이켰다.');
            for (k = 0; k <= 12; k++) { A.drink = k / 12; yield 0.02; }
            G.audio.play('gulp'); A.cup = 0;
            yield 0.2;
            G.fxTo('red', 0.55, 0.3); G.fxTo('swim', 1, 0.6);
            yield 0.4;
            G.audio.play('thud', { f: 60 }); G.world.shake = 3; G.fxTo('dark', 0.5, 0.08);
            yield 0.12; G.fxTo('dark', 0, 0.4);
            yield G.narr('곧바로 얼굴이 시뻘게지고 눈에서 눈물이 쏟아졌다. 그것은 질산 같았다. 게다가 삼키는 순간 고무 곤봉으로 뒤통수를 얻어맞는 느낌이었다.');
            A.drink = 0;
            G.fxTo('red', 0, 1.5); G.fxTo('swim', 0, 2); G.fxTo('warm', 0.35, 1.5);
            G.audio.play('cough');
            yield G.narr('그러나 다음 순간 뱃속의 화끈거림이 가라앉았고, 세상이 조금 더 밝아 보이기 시작했다.');
            G.fxTo('warm', 0.12, 3);
            F.gin = true; F.tipsy = true;
            self.lock = false;
            G.ui.pop(self);
            if (G.chapterEvent) G.chapterEvent('gin');
          });
        } } : null,
        st.cup ? { x: L.x + 74, y: by - 22, w: 30, h: 22, label: '찻잔', fn: function () {
          self.busy(function* () { yield G.narr('두꺼운 흰 사기 찻잔. 가장자리 한 군데가 이가 빠져 있다.'); });
        } } : null,
        st.tin ? { x: L.x + 140, y: by - 30, w: 24, h: 30, label: '깡통', fn: function () {
          self.busy(function* () { G.audio.play('clink'); yield G.narr('빈 깡통이다. 상표는 반쯤 떨어져 나갔다.'); });
        } } : null,
      ];
    },
  }));
};

// ------------------------------------------------------------------ a cigarette from the crumpled packet
G.cigView = function () {
  var A = { out: 0, tob: -1, lit: false, n: 0 };
  return G.ui.push(new G.Hot({
    layout: function (S) { return { x: Math.floor(S.W / 2) - 28, y: Math.floor(S.H / 2) - 10, w: 56, h: 40 }; },
    canClose: function () { return G.S.flags.smoked; },
    draw: function (ctx, L) {
      G.tile(ctx, 'fb_a', 0, 0, G.screen.W, G.screen.H); G.dim(ctx, 0.5);
      if (A.out > 0) {
        var cx = L.x + 24, cy = L.y - 44 * A.out + 6;
        if (A.tob >= 0) {   // tobacco tumbling out of the end held downwards
          for (var i = 0; i < 4; i++) {
            var f = Math.min(1, A.tob * 1.4 - i * 0.18);
            if (f > 0) G.draw(ctx, 'tobacco_' + (i % 3), cx - 2 + (i % 2 ? 4 : -3), cy + 40 + f * 70);
          }
        }
        G.draw(ctx, 'cig', cx, cy);
      }
      G.draw(ctx, 'cig_pack', L.x, L.y);
      G.text(ctx, '승리 담배', L.x + 26, L.y + 5, '#f6f3ea', 'g9', null, 'center');
    },
    spots: function (L) {
      var self = this, F = G.S.flags;
      if (F.smoked) return [];
      return [{ x: L.x, y: L.y, w: 56, h: 30, label: '담배를 꺼낸다', fn: function () {
        self.busy(function* () {
          G.audio.play('paper', { dur: 0.15, v: 0.4 });
          for (var k = 0; k <= 10; k++) { A.out = k / 10; yield 0.03; }
          if (!F.cigSpilled) {
            yield G.narr('그는 승리 담배라고 찍힌 구겨진 갑에서 담배 한 개비를 꺼냈다. 그리고 무심코 그것을 곧추세워 들었다.');
            G.audio.play('patter');
            for (k = 0; k <= 30; k++) { A.tob = k / 30; yield 0.03; }
            G.S.flags.spilled = true;   // "the tobacco fell out on to the floor" (I.1): it stays there
            F.cigSpilled = true; G.inv.take('cigarettes', 1);
            yield G.narr('담뱃잎이 바닥으로 쏟아져 나왔다.');
            A.out = 0; A.tob = -1;
            yield 0.3;
          } else {
            G.inv.take('cigarettes', 1);
            yield G.narr('다음 것은 좀 더 잘 되었다.');
            G.audio.play('match'); yield 0.6;
            F.smoked = true;
            G.player.setPose(['winston_act_1'], 1, true);
            self.lock = false; G.ui.pop(self);
            if (G.chapterEvent) G.chapterEvent('smoked');
          }
        });
      } }];
    },
  }));
};

// ------------------------------------------------------------------ the food safe
G.safeView = function () {
  return G.ui.push(new G.Hot({
    layout: function (S) { var w = 180, h = 110; return { x: Math.floor((S.W - w) / 2), y: Math.floor((S.H - h) / 2) - 6, w: w, h: h }; },
    draw: function (ctx, L) {
      G.tile(ctx, 'kt_tiles', 0, 0, G.screen.W, G.screen.H); G.dim(ctx, 0.5);
      G.panel(ctx, 'safe_in', L.x, L.y, L.w, L.h, 8);
      G.drawPart(ctx, 'sh_board', 0, 0, 16, 6, L.x + 8, L.y + 58, L.w - 16, 6);
      G.draw(ctx, 'big_bread', L.x + 30, L.y + 34);
      G.draw(ctx, 'big_jar', L.x + 120, L.y + 80);
      G.draw(ctx, 'safe_door', L.x + L.w - 4, L.y - 2);
    },
    spots: function (L) {
      var self = this;
      return [
        { x: L.x + 30, y: L.y + 34, w: 46, h: 24, label: '빵', fn: function () {
          self.busy(function* () {
            yield G.narr('부엌에는 거무스름한 빵 한 덩이 말고는 먹을 것이 없었다. 그것은 내일 아침 식사로 남겨 두어야 했다.');
            yield G.narr('이 시간에 부를 나서느라, 그는 구내식당의 점심을 포기한 터였다.');
            G.S.flags.sawBread = true;
          });
        } },
        { x: L.x + 120, y: L.y + 80, w: 20, h: 20, label: '병', fn: function () {
          self.busy(function* () { yield G.narr('빈 유리병. 바닥에 무언가 말라붙어 있다.'); });
        } },
      ];
    },
  }));
};

// ------------------------------------------------------------------ the drawer of the alcove table
G.drawerView = function (prop, onDone) {
  var st = prop.state(); st.out = st.out || [];
  var has = function (id) { return st.out.indexOf(id) < 0; };
  var POS = { diary: [10, 14], penholder: [76, 16], nib: [92, 34], ink: [130, 32], pencil: [76, 82] };
  return G.ui.push(new G.Hot({
    layout: function (S) { var w = 216, h = 116; return { x: Math.floor((S.W - w) / 2), y: Math.floor((S.H - h) / 2) - 8, w: w, h: h }; },
    canClose: function () { return !onDone; },   // in the story, everything comes out first
    draw: function (ctx, L) {
      G.tile(ctx, 'desk_wood', 0, 0, G.screen.W, G.screen.H); G.dim(ctx, 0.55);
      G.panel(ctx, 'drawer_in', L.x, L.y, L.w, L.h, 8);
      var x = L.x, y = L.y;
      if (has('diary')) G.drawDiaryCover(ctx, x + POS.diary[0], y + POS.diary[1]);
      if (has('penholder')) G.draw(ctx, 'dr_penholder', x + POS.penholder[0], y + POS.penholder[1]);
      if (has('nib')) G.draw(ctx, 'dr_nibs', x + POS.nib[0], y + POS.nib[1]);
      if (has('ink')) G.draw(ctx, 'dr_ink', x + POS.ink[0], y + POS.ink[1]);
      G.draw(ctx, 'dr_pencil', x + POS.pencil[0], y + POS.pencil[1]);
      G.drawPart(ctx, 'drawer_front', 0, 0, 64, 14, L.x - 4, L.y + L.h - 4, L.w + 8, 14);
    },
    spots: function (L) {
      var self = this, x = L.x, y = L.y;
      function take(id, lines, item) {
        return function () {
          self.busy(function* () {
            for (var i = 0; i < lines.length; i++) yield G.narr(lines[i]);
            G.audio.play(id === 'diary' ? 'page' : 'clink', { v: 0.5 });
            st.out.push(id);
            if (['diary', 'penholder', 'nib', 'ink'].every(function (k) { return st.out.indexOf(k) >= 0; })) {
              yield 0.3; self.lock = false; G.audio.play('drawer'); G.ui.pop(self); if (onDone) onDone();
            }
          });
        };
      }
      return [
        has('diary') ? { x: x + POS.diary[0], y: y + POS.diary[1], w: 54, h: 70, label: '공책', fn: take('diary', G.TEXT.diaryBook) } : null,
        has('penholder') ? { x: x + POS.penholder[0], y: y + POS.penholder[1] - 2, w: 64, h: 10, label: '펜대', fn: take('penholder', G.TEXT.penholder) } : null,
        has('nib') ? { x: x + POS.nib[0], y: y + POS.nib[1], w: 22, h: 16, label: '펜촉 상자', fn: take('nib', ['펜촉 상자에서 새 펜촉 하나를 꺼냈다.']) } : null,
        has('ink') ? { x: x + POS.ink[0], y: y + POS.ink[1], w: 20, h: 20, label: '잉크병', fn: take('ink', ['잉크 한 병.']) } : null,
        { x: x + POS.pencil[0], y: y + POS.pencil[1] - 2, w: 56, h: 10, label: '잉크 연필', fn: function () {
          self.busy(function* () { yield G.narr('잉크 연필. 이 아름다운 크림빛 종이를 그것으로 긁어 댈 수는 없었다.'); });
        } },
      ];
    },
  }));
};
G.drawDiaryCover = function (ctx, x, y) {
  var m = G.spr('marble'); if (!m) return;
  ctx.save(); ctx.beginPath(); ctx.rect(x + 16, y + 2, 36, 66); ctx.clip();
  for (var yy = 0; yy < 66; yy += 32) for (var xx = 0; xx < 36; xx += 32) G.draw(ctx, 'marble', x + 16 + xx, y + 2 + yy);
  ctx.restore();
  G.draw(ctx, 'dr_diary', x, y);
};

// ------------------------------------------------------------------ the desk: nib, ink, the book
G.deskView = function (onOpen) {
  var F = G.S.flags;
  var hot = new G.Hot({
    layout: function (S) { return { x: Math.floor(S.W / 2) - 110, y: Math.floor(S.H / 2) - 50, w: 220, h: 100 }; },
    canClose: function () { return false; },
    draw: function (ctx, L) {
      G.tile(ctx, 'desk_wood', 0, 0, G.screen.W, G.screen.H);
      ctx.save(); ctx.globalAlpha = 0.25; G.rect(ctx, 0, 0, G.screen.W, 10, '#0d0c12'); ctx.restore();
      var x = L.x, y = L.y;
      if (!F.bookOpen) G.drawDiaryCover(ctx, x + 6, y + 10);
      G.draw(ctx, F.inkOpen ? 'ink_open' : 'ink_bottle', x + 150, y + 16);
      if (!F.inkOpen) G.draw(ctx, 'cork', x + 157, y + 17); else G.draw(ctx, 'cork', x + 178, y + 40);
      G.draw(ctx, 'penholder_desk', x + 76, y + 70);
      if (!F.nibFitted) G.draw(ctx, 'loose_nib', x + 150, y + 74);
      else G.draw(ctx, 'loose_nib', x + 128, y + 71);
    },
    spots: function (L) {
      var self = this, x = L.x, y = L.y;
      return [
        !F.nibFitted ? { x: x + 146, y: y + 70, w: 18, h: 12, label: '펜촉', fn: function () {
          self.busy(function* () { G.audio.play('click', { v: 0.4 }); F.nibFitted = true; yield G.narr('윈스턴은 펜대에 펜촉을 끼웠다.'); });
        } } : null,
        { x: x + 74, y: y + 66, w: 66, h: 12, label: '펜대', fn: function () {
          self.busy(function* () {
            if (!F.nibFitted) { yield G.narr('펜대만으로는 쓸 수 없다. 펜촉을 끼워야 한다.'); return; }
            if (!F.nibSucked) {
              F.nibSucked = true; G.audio.play('pipe', { v: 0.2 });
              yield G.narr('그리고 기름기를 없애려고 펜촉을 빨았다.');
              yield G.narr('사실 그는 손으로 글씨를 쓰는 데 익숙하지 않았다. 아주 짧은 메모가 아니면 모든 것을 구술 기록기에 불러 주는 것이 보통이었는데, 지금 하려는 일에는 물론 그럴 수 없었다.');
            } else yield G.narr('펜은 준비되었다.');
          });
        } },
        { x: x + 148, y: y + 14, w: 22, h: 24, label: '잉크병', fn: function () {
          self.busy(function* () {
            if (!F.inkOpen) { F.inkOpen = true; G.audio.play('cork'); yield G.narr('잉크병 마개를 뽑았다.'); }
            else yield G.narr('검푸른 잉크가 병목까지 차 있다.');
          });
        } },
        !F.bookOpen ? { x: x + 6, y: y + 10, w: 54, h: 70, label: '공책을 편다', fn: function () {
          self.busy(function* () {
            if (!(F.nibFitted && F.nibSucked && F.inkOpen)) { yield G.narr('아직 펜과 잉크가 준비되지 않았다.'); return; }
            G.audio.play('page'); F.bookOpen = true;
            self.lock = false;
            if (onOpen) onOpen();
          });
        } } : null,
      ];
    },
  });
  return G.ui.push(hot);
};

// ------------------------------------------------------------------ the diary: an open book you write in
// entries: [{text, style}] kept in G.S.diary.entries; styles:
//   small  — small clumsy letters    flicks — the panicky entry, decaying
//   caps   — large neat capitals     scrawl — the hurried, untidy scrawl
G.DIARY_STYLE = {
  small: { font: 'g9', k: 1, lh: 12, color: '#1e2a44' },
  flicks: { font: 'g9', k: 1, lh: 11, color: '#1e2a44' },
  caps: { font: 'g11b', k: 2, lh: 26, color: '#141b2e', newPage: true },
  scrawl: { font: 'g9', k: 1, lh: 12, color: '#1e2a44', jitter: 1 },
};
G.BookView = function () {
  G.Hot.call(this, {});
  this.writing = null; this.hint = ''; this.pen = null; this.turn = 0; this.spread = 0; this.follow = true;
};
G.BookView.prototype = Object.create(G.Hot.prototype);
G.BookView.prototype.closable = function () { return false; };
G.BookView.prototype.L = function () {
  var S = G.screen, w = Math.min(S.W - 16, 360), h = Math.min(S.H - 34, 196);
  return { x: Math.floor((S.W - w) / 2), y: 8, w: w, h: h };
};
// lay all entries out into pages; returns [{lines:[{t,x,y,st,len,from}]}]
G.BookView.prototype.layout = function () {
  var L = this.L(), pw = Math.floor(L.w / 2) - 30, ph = L.h - 26;
  var pages = [{ lines: [] }], y = 0, E = G.S.diary.entries;
  for (var e = 0; e < E.length; e++) {
    var ent = E[e], st = G.DIARY_STYLE[ent.style] || G.DIARY_STYLE.small;
    if (st.newPage && y > 0) { pages.push({ lines: [] }); y = 0; }
    else if (y > 0) y += 4;
    var lines = G.wrap(ent.text, Math.floor(pw / st.k), st.font), from = 0;
    for (var i = 0; i < lines.length; i++) {
      if (y + st.lh > ph) { pages.push({ lines: [] }); y = 0; }
      pages[pages.length - 1].lines.push({ t: lines[i], y: y, st: st, e: e, from: from });
      from += lines[i].length; y += st.lh;
    }
  }
  return pages;
};
G.BookView.prototype.pageRect = function (side) {
  var L = this.L(), half = Math.floor(L.w / 2);
  return side === 0 ? { x: L.x + 14, y: L.y + 12, w: half - 30 } : { x: L.x + half + 12, y: L.y + 12, w: half - 30 };
};
G.BookView.prototype.update = function (dt) {
  var W = this.writing;
  if (W) {
    var press = G.held('a') || G.pointerDown();
    if (W.auto) press = true;
    if (press) {
      var ent = G.S.diary.entries[W.e];
      W.shown = Math.min(W.full.length, W.shown + W.cps * dt);
      var before = ent.text.length;
      ent.text = W.full.slice(0, Math.floor(W.shown));
      if (ent.text.length !== before && ent.text.length % 2 === 0) G.audio.play('pen', { v: 0.35 });
      if (W.shown >= W.full.length) { this.writing = null; W.task.done = true; }
    }
    W.pressing = press;
  }
  if (this.turn > 0) this.turn = Math.max(0, this.turn - dt * 3);
  G.input.taps = [];
};
G.BookView.prototype.write = function (text, style, cps, auto) {
  var E = G.S.diary.entries;
  E.push({ text: '', style: style });
  var task = { done: false };
  this.writing = { e: E.length - 1, full: text, shown: 0, cps: cps || 22, task: task, auto: !!auto };
  return task;
};
G.BookView.prototype.draw = function (ctx) {
  var L = this.L(), S = G.screen, pages = this.layout();
  G.tile(ctx, 'desk_wood', 0, 0, S.W, S.H);
  // which spread to show: the one holding the newest writing
  var last = pages.length - 1, sp = Math.floor(last / 2);
  if (sp !== this.spread) { this.spread = sp; this.turn = 1; G.audio.play('page', { v: 0.6 }); }
  var half = Math.floor(L.w / 2);
  G.panel(ctx, 'bk_page_l', L.x, L.y, half, L.h, 8);
  G.panel(ctx, 'bk_page_r', L.x + half, L.y, L.w - half, L.h, 8);
  G.drawPart(ctx, 'bk_gutter', 0, 0, 16, 4, L.x + half - 8, L.y, 16, 4);
  G.drawPart(ctx, 'bk_gutter', 0, 4, 16, 16, L.x + half - 8, L.y + 4, 16, L.h - 8);
  G.drawPart(ctx, 'bk_gutter', 0, 20, 16, 4, L.x + half - 8, L.y + L.h - 4, 16, 4);
  var penAt = null, W = this.writing;
  for (var side = 0; side < 2; side++) {
    var pg = pages[sp * 2 + side]; if (!pg) continue;
    var R = this.pageRect(side);
    pg.lines.forEach(function (ln, li) {
      var st = ln.st, jy = 0;
      if (st.jitter) {
        for (var c = 0; c < ln.t.length; c++) {
          var jx = Math.round((G.hash(ln.e * 977 + ln.from + c) - 0.5) * 2), jj = Math.round((G.hash(ln.e * 131 + ln.from + c * 7) - 0.5) * 2);
          G.text(ctx, ln.t[c], R.x + G.textWidth(ln.t.slice(0, c), st.font) + jx, R.y + ln.y + jj, st.color, st.font);
        }
      } else if (st.k > 1) G.textScaled(ctx, ln.t, R.x, R.y + ln.y, st.color, st.font, st.k);
      else G.text(ctx, ln.t, R.x, R.y + ln.y, st.color, st.font);
      if (W && ln.e === W.e) penAt = { x: R.x + G.textWidth(ln.t, st.font) * st.k, y: R.y + ln.y + st.lh * 0.6 };
    });
  }
  if (this.turn > 0) G.draw(ctx, 'bk_turn_' + (this.turn > 0.5 ? 0 : 1), L.x + L.w - 14, L.y + L.h - 14);
  // the hand with the pen
  if (W || this.showPen) {
    var p = penAt || this.penRest || { x: L.x + L.w - 60, y: L.y + L.h - 40 };
    G.draw(ctx, 'pen_hand_' + (W && W.pressing ? (Math.floor(G.t * 10) % 2) : 0), p.x - 1, p.y - 20 + (W && W.pressing ? 0 : -3));
  }
  if (W && !W.pressing && !W.auto) {
    var msg = G.input.touchMode ? '화면을 누르고 있으면 씁니다' : 'E 키(또는 마우스)를 누르고 있으면 씁니다';
    var w = G.textWidth(msg, 'g9') + 14;
    G.panel(ctx, 'ui_plate', Math.floor((S.W - w) / 2), S.H - 20, w, 16, 5);
    G.text(ctx, msg, Math.floor(S.W / 2), S.H - 18, '#ffd98a', 'g9', null, 'center');
  }
  if (this.extraDraw) this.extraDraw(ctx, L);
};
G.diaryView = function () { return G.ui.push(new G.BookView()); };

// ------------------------------------------------------------------ things on the alcove table, in the room
G.drawTableTop = function (ctx, x, y, st) {
  var F = G.S.flags, out = st.out || [];
  if (out.indexOf('diary') >= 0) G.draw(ctx, F.bookOpen ? (G.S.diary.entries.length ? 'tt_book_open' : 'tt_book_open0') : 'tt_book', x + (F.bookOpen ? 7 : 10), y + 8);
  if (out.indexOf('ink') >= 0) G.draw(ctx, 'tt_ink', x + 23, y + 6);
  if (out.indexOf('penholder') >= 0) G.draw(ctx, 'tt_pen', x + 4, y + 17);
};
G.drawShelfItems = function (ctx, x, y, st) {
  if (st.gin) G.draw(ctx, 'shelf_gin', x + 4, y - 4);
  if (st.cup) G.draw(ctx, 'shelf_cup', x + 13, y + 2);
  if (st.tin) G.draw(ctx, 'shelf_tin', x + 23, y);
};

// ------------------------------------------------------------------ what pressing E does to things in the flat
G.INTERACT.look = function (p) { G.run(function* () { yield G.narr(p.d.look); }); };
G.INTERACT.telescreen = function () { G.audio.play('ui', { k: 'open' }); G.teleView(); };
G.INTERACT.window = function () {
  if (G.chapterGate && !G.chapterGate('window')) return;
  G.audio.play('ui', { k: 'open' });
  G.run(function* () {
    if (!G.S.flags.winIntro) {
      G.S.flags.winIntro = true;
      for (var i = 0; i < G.TEXT.mirror.length; i++) yield G.narr(G.TEXT.mirror[i]);
      yield G.narr('윈스턴은 텔레스크린에 등을 돌린 채로 있었다. 그편이 더 안전했다. 물론 그도 잘 알고 있었다. 등조차 많은 것을 드러낼 수 있다는 것을.');
      yield G.narr('바깥은 닫힌 유리창 너머로 보아도 추워 보였다. 해가 비치고 하늘은 매섭도록 파랬지만, 포스터 말고는 어디에도 색이라고는 없는 듯했다.');
    }
    G.windowView();
  });
};
G.INTERACT.kitchen_shelf = function (p) { G.audio.play('cupboard'); G.shelfView(p); };
G.INTERACT.food_safe = function (p) { G.audio.play('cupboard'); G.safeView(p); };
G.INTERACT.sink = function () {
  G.run(function* () { G.audio.play('pipe'); yield G.narr('수도꼭지를 틀자 배관이 덜컹거리며 신음하더니, 찬물이 가늘게 흘러나왔다.'); });
};
G.INTERACT.chest = function () {
  G.run(function* () { G.audio.play('drawer'); yield G.narr('서랍 속에는 갈아입을 작업복 한 벌과 기운 양말 몇 켤레가 들어 있었다.'); });
};
G.INTERACT.alcove_chair = function () { if (G.chapterAlcove) G.chapterAlcove(); else G.INTERACT.look({ d: { look: '알코브 앞의 의자.' } }); };
G.INTERACT.alcove_table = G.INTERACT.alcove_chair;

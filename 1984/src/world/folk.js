// The people of a place who are not in the story's plot: they stand,
// gossip, wander, play and go in and out of doors, speak in bubbles over
// their heads, and notice Winston.  A map lists them in def.folk:
//   { id, base, x, y, dir, beh: 'gossip' | 'wander' | 'play' | 'pub' | 'watch',
//     lines: [...], partner, path: [[x, y], ...], area: [x0, y0, x1, y1], look }
// What they say is the novel's where the novel gives it (I.8); see the
// text file for which lines are [보충].
'use strict';
G.BUBBLES = [];
G.bubble = function (who, text, dur) {
  G.BUBBLES = G.BUBBLES.filter(function (b) { return b.who !== who; });
  if (text) G.BUBBLES.push({ who: who, text: text, t: G.t, dur: dur || 3.2 });
};
G.drawBubbles = function (ctx, cx, cy) {
  G.BUBBLES = G.BUBBLES.filter(function (b) { return G.t - b.t < b.dur && b.who.visible !== false; });
  var c = G.world.cam, W = G.screen.W, H = G.screen.H;
  G.BUBBLES.forEach(function (b) {
    var a = b.who; if (a.x < c.x - 60 || a.x > c.x + W + 60 || a.y < c.y || a.y > c.y + H + 60) return;
    var L = G.wrap(b.text, 120, 'g9'), w = 0;
    L.forEach(function (l) { w = Math.max(w, G.textWidth(l, 'g9')); });
    var h = L.length * 11 + 6, x = Math.round(a.x - cx - w / 2 - 5), y = Math.round(a.y - cy - (a.bubbleH || 38) - h);
    // keep it on the screen and clear of the clock plate and the objective
    x = Math.max(3, Math.min(W - w - 13, x)); y = Math.max(3, y);
    var hz = G.hud.hidden ? null : { x: 0, y: 0, w: Math.max(100, G.hud.objective ? 18 + G.textWidth(G.hud.objective, 'g9') : 0), h: 47 };
    if (hz && x < hz.w && y < hz.h) { if (a.y - cy - (a.bubbleH || 38) > hz.h + 8) y = hz.h; else x = hz.w + 2; }
    var k = Math.min(1, (G.t - b.t) * 6), fade = Math.min(1, (b.dur - (G.t - b.t)) * 3);
    ctx.save(); ctx.globalAlpha = Math.min(k, fade);
    G.rect(ctx, x, y, w + 10, h, '#e6dbbd'); G.rect(ctx, x, y, w + 10, 1, '#f3ebd6'); G.rect(ctx, x, y + h - 1, w + 10, 1, '#a69572');
    G.rect(ctx, x - 1, y + 1, 1, h - 2, '#2b2236'); G.rect(ctx, x + w + 10, y + 1, 1, h - 2, '#2b2236');
    G.rect(ctx, x, y - 1, w + 10, 1, '#2b2236'); G.rect(ctx, x, y + h, w + 10, 1, '#2b2236');
    var tx = Math.max(x + 2, Math.min(x + w + 3, Math.round(a.x - cx) - 2)); G.rect(ctx, tx, y + h, 5, 1, '#e6dbbd'); G.rect(ctx, tx + 1, y + h + 1, 3, 1, '#e6dbbd'); G.rect(ctx, tx + 2, y + h + 2, 1, 1, '#2b2236');
    L.forEach(function (l, i) { G.text(ctx, l, x + 5, y + 3 + i * 11, '#2b2236', 'g9'); });
    ctx.restore();
  });
};
G.FOLK = {
  list: [],
  enter: function (def) {
    var F = G.FOLK; F.list = []; G.BUBBLES = [];
    (def.folk || []).forEach(function (o, i) {
      if (o.beh === 'lotto') {
        var men = [0, 1, 2].map(function (k) { return { x: o.x + o.heads[k], y: o.y, visible: true, bubbleH: 36 }; });
        F.list.push({ folk: o, men: men, st: { t: 0, next: 1.5, k: 0, quiet: 0 } }); return;
      }
      var a = new G.Actor({ id: o.id, base: o.base, x: o.x, y: o.y, dir: o.dir || 'down', speed: o.speed || 30, name: o.name });
      a.folk = o; a.st = { t: 0, next: (o.delay || 0) + (i % 5) * 0.7, k: 0, quiet: 0, home: [o.x, o.y], wp: 0 };
      if (o.base === 'k1' || o.base === 'k2') a.bubbleH = 24; else a.bubbleH = 36;
      a.solidPose = true;
      if (o.look) a.talk = function () { G.FOLK.onTalk(a); };
      G.world.actors.push(a); F.list.push(a);
      if (o.beh === 'gossip') a.setPose([o.base + '_stand' + (o.dir === 'down' ? '' : 'r') + '_0'], 1, true, o.dir === 'left');
    });
  },
  walk: function (a, pts, dir, cb) {
    a.pose = null; a.path = pts.map(function (q) { return [q[0], q[1]]; });
    if (dir) a.path[a.path.length - 1][2] = dir; a.onArrive = cb || null;
  },
  // the patrol stops Winston: the questions of I.8, his papers, a look, and on
  stop: function (a, b) {
    var pl = G.player, F = G.FOLK, T = G.TEXT.patrol;
    a.st.stopping = true; if (b) b.st.stopping = true;
    G.cut(function* () {
      a.path = null; if (b) b.path = null;
      var faceTo = function (who) { var dx = pl.x - who.x, dy = pl.y - who.y; who.setPose(null); who.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'); };
      faceTo(a); if (b) faceTo(b);
      var dx = a.x - pl.x, dy = a.y - pl.y; pl.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      G.audio.play('step', { surface: 'pave', v: 0.6 });
      yield G.narr(T.halt);
      for (var i = 0; i < T.ask.length; i++) yield G.narr(T.ask[i]);
      var c = G.ask(T.answerQ, [{ t: '증명서를 내민다', v: 'p' }, { t: '집에 가는 길이라고 말한다', v: 'h' }]);
      yield c;
      yield G.narr(c.result === 'p' ? T.papers : T.home);
      for (i = 0; i < T.after.length; i++) yield G.narr(T.after[i]);
      a.st.stopping = false; if (b) b.st.stopping = false; a.st.next = 1; if (b) b.st.next = 1.4;
    }, 'patrol');
  },
  byId: function (id) { for (var i = 0; i < G.FOLK.list.length; i++) if (G.FOLK.list[i].id === id) return G.FOLK.list[i]; return null; },
  winstonNear: function (a, r) { var p = G.player; return p && Math.hypot(p.x - a.x, p.y - a.y) < r; },
  face: function (a) {
    // turn to watch Winston: the women have a standing frame with the head
    // turned; the others simply turn round where they stand
    var p = G.player, base = a.folk.base, left = p.x < a.x;
    if (G.assets.sprites[base + '_standr_0']) { a.setPose([base + '_standr_0'], 1, true, left); return; }
    a.setPose(null);
    var dx = p.x - a.x, dy = p.y - a.y;
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  },
  onTalk: function (a) {
    var o = a.folk;
    G.flow.clear();
    G.flow.line(G.pickLine ? G.pickLine(o.look, 'folk_' + o.id) : o.look);
    if (o.beh === 'gossip') { a.st.quiet = 4; var b = G.FOLK.byId(o.partner); if (b) b.st.quiet = 4; }
    if (o.beh === 'play') { a.st.flee = 2.5; }
  },
  update: function (dt) {
    var F = G.FOLK;
    F.list.forEach(function (a) {
      var o = a.folk, s = a.st;
      s.t += dt; s.next -= dt;
      if (o.beh === 'lotto') {
        // the lottery argument, the novel's lines in turn; it does not stop for
        // Winston: "Their faces were alive with an interest" he could not share
        if (s.next <= 0) {
          var who = o.order[s.k % o.order.length];
          G.bubble(a.men[who], o.lines[s.k % o.lines.length], 3.2); s.k++;
          s.next = s.k % o.lines.length === 0 ? 7 : 3.4;
        }
        return;
      }
      if (o.beh === 'gossip') {
        // they talk by turns; as Winston passes they fall silent and watch him
        var near = F.winstonNear(a, 60);
        if (near) s.quiet = Math.max(s.quiet, 1.6);
        if (s.quiet > 0) {
          s.quiet -= dt; G.bubble(a, null); F.face(a);
          if (s.quiet <= 0) a.setPose([o.base + '_stand' + (o.dir === 'down' ? '' : 'r') + '_0'], 1, true, o.dir === 'left');
          return;
        }
        if (s.next <= 0 && o.lines) {
          var mine = (Math.floor(s.t / 3.4) % 2) === (o.first ? 0 : 1);
          if (mine) {
            G.bubble(a, o.lines[s.k % o.lines.length], 3.0); s.k++;
            a.setPose([o.base + '_stand' + (o.dir === 'down' ? '' : 'r') + '_1', o.base + '_stand' + (o.dir === 'down' ? '' : 'r') + '_0'], 3, true, o.dir === 'left');
          } else a.setPose([o.base + '_stand' + (o.dir === 'down' ? '' : 'r') + '_0'], 1, true, o.dir === 'left');
          s.next = 3.4;
        }
      } else if (o.beh === 'wander') {
        if (!a.path && s.next <= 0) {
          var P = o.path; s.wp = (s.wp + 1) % P.length;
          F.walk(a, [P[s.wp]], null, function () { s.next = o.pause || 1.5; if (o.lines && s.wp % 2 === 0) G.bubble(a, o.lines[(s.k++) % o.lines.length], 2.6); });
        }
      } else if (o.beh === 'play') {
        // children: run from puddle to puddle, stamp in them; scatter home when called
        var A = o.area;
        if (s.flee > 0) {
          s.flee -= dt;
          if (!s.fled) { s.fled = true; a.setPose(null); a.speedMul = 2.2; F.walk(a, [o.home], 'up'); }
          if (s.flee <= 0) { s.fled = false; a.speedMul = 1; s.next = 1; a.visible = true; }
          return;
        }
        if (o.mother && s.t > (o.callAt || 40) && !s.called) {
          s.called = true; s.t = 0; var m = F.byId(o.mother);
          if (m && !m.st.quiet) G.bubble(m, G.TEXT.folk.mother[(s.k >> 1) % 2], 2.6);
          s.flee = 4; return;
        }
        if (o.mother && s.called && s.t > 2) s.called = false;
        if (!a.path && !a.pose && s.next <= 0) {
          s.k++;
          if (s.k % 3 === 0) { a.setPose([o.base + '_down_1', o.base + '_down_2'], 8, true); s.next = 1.6; s.splash = true; if (a.onScreen()) G.audio.play('splash', { v: 0.25 }); if (G.AMB) { G.AMB.ring(a.x, a.y, 2); G.AMB.ring(a.x + 3, a.y + 1, 1); } }
          else {
            var tx = A[0] + ((s.k * 97 + o.x) % (A[2] - A[0])), ty = A[1] + ((s.k * 53 + o.y) % (A[3] - A[1]));
            // most runs end in a puddle, to stamp in it
            var pd = G.AMB ? G.AMB.puddles.filter(function (q) { return q[0] > A[0] && q[0] < A[2] && q[1] > A[1] - 8 && q[1] < A[3] + 8; }) : [];
            if (pd.length && s.k % 3 === 2) { var q = pd[(s.k * 7 + (o.base === 'k2' ? 3 : 0)) % pd.length]; tx = q[0] + q[2] / 2; ty = q[1] + 1; }
            a.speedMul = 1.9; a.goTo(tx, ty, null, function () { s.next = 0.3 + (s.k % 3) * 0.4; }, true);
          }
        } else if (a.pose && s.next <= 0) { a.setPose(null); s.splash = false; }
      } else if (o.beh === 'pub') {
        // the old man: along the street, in at the pub's swing doors, out again later
        if (!a.path && s.next <= 0) {
          if (s.phase === 'in') {
            a.x = o.door[0]; a.y = o.door[1]; a.visible = true; s.phase = 'out'; if (a.onScreen()) G.audio.play('creak', { f: 200, dur: 0.3, v: 0.25 });
            F.walk(a, o.path.slice().reverse(), null, function () { s.next = 4; s.phase = 'back'; });
          } else if (s.phase === 'back' || !s.phase) {
            s.phase = 'going';
            F.walk(a, o.path.concat([o.door]), 'up', function () { a.visible = false; s.phase = 'in'; s.next = 20; if (a.onScreen()) G.audio.play('creak', { f: 200, dur: 0.3, v: 0.25 }); });
          }
        }
      } else if (o.beh === 'patrol') {
        // the patrol walks its round, the second man a pace behind the first;
        // in the poor streets it stops a Party member it does not know (I.8)
        if (s.stopping) return;
        if (o.behind) {
          // the second man keeps a pace behind the first, wherever he goes
          var Ld = F.byId(o.partner); if (!Ld) return;
          var bx = Ld.dir === 'left' ? 16 : Ld.dir === 'right' ? -16 : -10, by = Ld.dir === 'up' ? 14 : Ld.dir === 'down' ? -14 : 4;
          var tx2 = Ld.x + bx, ty2 = Ld.y + by;
          if (Math.hypot(tx2 - a.x, ty2 - a.y) > 6) { a.speedMul = Math.hypot(tx2 - a.x, ty2 - a.y) > 30 ? 1.6 : 1; F.walk(a, [[tx2, ty2]]); }
          else if (!Ld.path) { a.path = null; a.dir = Ld.dir; }
          return;
        }
        if (!a.path && s.next <= 0) {
          var R = o.path; s.wp = (s.wp + 1) % R.length;
          F.walk(a, [[R[s.wp][0], R[s.wp][1]]], null, function () { s.next = 0.6; });
        }
        if (!o.behind && !G.S.flags.stopped && !G.cutscene && !G.ui.top() && F.winstonNear(a, 44) && o.stopIn && o.stopIn(G.player.x, G.player.y)) {
          G.S.flags.stopped = true; F.stop(a, F.byId(o.partner));
        }
      } else if (o.beh === 'tail') {
        // somewhere behind him, never close; when he turns toward the man,
        // the man stops and reads his paper.  Whether he is Thought Police
        // there is no way of knowing.
        var pl = G.player, d = Math.hypot(pl.x - a.x, pl.y - a.y);
        if (s.hold > 0) { s.hold -= dt; return; }
        if (a.pose && d > 90) a.setPose(null);
        if (d < 64) { a.path = null; a.setPose([o.base + '_up_0'], 1, true); s.hold = 3 + (s.k++ % 3); return; }
        if (d > 170 && !a.path && s.next <= 0 && o.area && o.area(pl.x, pl.y)) {
          var tx = pl.x + (pl.x > a.x ? -120 : 120), ty = pl.y + 6;
          a.goTo(tx, ty, null, function () { s.next = 1.5; });
          s.next = 2;
        }
      } else if (o.beh === 'watch') {
        // stands about; eyes Winston "with a sort of guarded curiosity"
        if (F.winstonNear(a, 90)) F.face(a);
        else if (a.pose) a.setPose(null);
      }
    });
  },
};
G.events.on('enter', function () { if (G.world.map) G.FOLK.enter(G.world.map.def); });

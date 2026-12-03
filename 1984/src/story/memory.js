// The morning's memory: the Two Minutes Hate in the Records Department.
// Winston drags his chair out of his cubicle and takes his place in the
// middle row; the dark-haired girl and O'Brien come in; the Hate runs its
// course on the big telescreen; for a second or two his eyes meet O'Brien's.
// Every beat follows the novel's order; the player drags the chair, sits,
// chooses (to no avail) whether to shout, and wrenches the hatred away from
// the face on the screen.
'use strict';

G.CH1.OBJ.chair = '칸막이 방에서 자기 의자를 끌어낸다';
G.CH1.OBJ.chair2 = '의자를 끌고 홀 가운데 줄의 빈자리로 간다';

G.CH1.memory = function (resumed) {
  var S = G.S, F = S.flags;
  G.cut(function* () {
    if (!resumed) { yield G.fade(true, 1.4); F.clockSave = S.clock.min; }
    F.memory = true; F.dragging = false; F.wSeated = false; F.hateOn = false; F.dictDown = false;
    S.clock.min = 10 * 60 + 56;
    G.REC.reset();
    G.enterMap('records', 'cubicle');
    G.world.fade = 1; G.world.fadeTarget = 1;
    G.CH1.obj('chair');
    if (!resumed) G.checkpoint('memory', '그날 오전, 진리부 기록국.');
    yield G.ui.push(new G.ChapterCard('', '그날 오전', '진리부 기록국', 3.2));
    G.fadeIn(1.0);
    // chairs scraping out of the cubicles up and down the hall
    G.audio.play('chair', { dur: 0.6, v: 0.35 }); G.audio.play('chair', { dur: 0.5, v: 0.25, delay: 0.9 });
    yield 0.7;
    yield G.narr(G.TEXT.rec0);
  }, 'memory');
};

// he has brought his chair to the gap in the middle row
G.CH1.sitForHate = function () {
  var F = G.S.flags;
  if (F.wSeated || !F.dragging) return;
  G.cut(function* () {
    var p = G.player;
    yield G.walkTo(p, 260, 190, 'up');
    F.dragging = false; G.REC.drag = null;
    F.wSeated = true; G.REC.occ['1,2'] = true;
    G.audio.play('chair', { dur: 0.3, v: 0.6 });
    p.x = 260; p.y = 176; p.dir = 'up';
    p.setPose(['winston_hsit_0', 'winston_hsit_1'], 0.45, true);
    G.CH1.obj('');
    yield 0.4;
    yield G.narr(G.TEXT.recSeat);
    yield* G.CH1.hate();
  }, 'hate');
};

G.CH1.hate = function* () {
  var T = G.TEXT, R = G.REC, F = G.S.flags, W = G.world, p = G.player, i;
  // put the top edge of the view at world y = top (the dialog box covers
  // the bottom of the screen, so whoever acts is framed above it)
  var cam = function (x, top) { W.camOverride = { x: x, y: top + G.screen.H / 2 }; };
  var follow = function (a) { W.camOverride = null; W.focus = a; };
  var sandy = G.actor('sandy');
  var crowd = R.crowd();

  // ---- the two who come in by the far door
  var julia = new G.Actor({ id: 'julia', base: 'julia', x: 448, y: 84, dir: 'down', speed: 44, solid: false });
  var obrien = new G.Actor({ id: 'obrien', base: 'obrien', x: 448, y: 84, dir: 'down', speed: 40, solid: false });
  julia.visible = false; obrien.visible = false;
  W.actors.push(julia, obrien);
  cam(300, 40);
  yield G.narr(T.recTwo);
  G.audio.play('creak', { f: 170, dur: 0.5 });
  G.doorAnim['records:door_e'] = { t: G.t, open: true };
  yield 0.25;
  julia.visible = true; follow(julia);
  var jw = G.run(function* () {
    yield G.walkTo(julia, 448, 96, 'down', true);
    G.doorAnim['records:door_e'] = { t: G.t + 0.2, open: false, shut: ['thud', { f: 120, v: 0.35 }] };
    yield G.walkTo(julia, 400, 92, 'left', true);
    yield G.walkTo(julia, 260, 236, 'left');
    yield G.walkTo(julia, 260, 214, 'up', true);
    julia.y = 212; julia.kind = 'julia'; julia.row = 2; julia.seat = 2;
    R.occ['2,2'] = true; R.idle(julia);
    G.audio.play('chair', { dur: 0.25, v: 0.4 });
  });
  for (i = 0; i < T.girl.length; i++) {
    yield G.narr(T.girl[i]);
  }
  yield jw;
  // O'Brien: the black overalls of the Inner Party; a momentary hush
  follow(obrien);
  G.audio.play('creak', { f: 150, dur: 0.6 });
  G.doorAnim['records:door_e'] = { t: G.t, open: true };
  yield 0.3;
  obrien.visible = true;
  G.run(function* () { yield 0.9; G.doorAnim['records:door_e'] = { t: G.t, open: false, shut: ['thud', { f: 110, v: 0.4 }] }; });
  var ow = G.walkTo(obrien, 392, 116, 'down');
  yield G.narr(T.obrien[0]);
  G.audio.ambience('silence');
  yield G.narr(T.obrien[1]);
  yield ow;
  obrien.setPose(['obrien_spec_0', 'obrien_spec_1', 'obrien_spec_1', 'obrien_right_0'], 1.6, false);
  yield G.narr(T.obrien[2]);
  yield G.narr(T.obrien[3]);
  obrien.setPose(null); obrien.dir = 'down';
  G.audio.ambience('records');
  for (i = 4; i < T.obrien.length; i++) yield G.narr(T.obrien[i]);
  obrien.dir = 'right';
  yield 0.5;
  yield G.narr(T.watch);
  var ow2 = G.run(function* () {
    yield G.walkTo(obrien, 308, 190, 'left');
    yield G.walkTo(obrien, 308, 178, 'up', true);
    obrien.y = 176; obrien.kind = 'obrien'; obrien.row = 1; obrien.seat = 4;
    R.occ['1,4'] = true; R.idle(obrien);
    G.audio.play('chair', { dur: 0.25, v: 0.45 });
  });
  yield ow2;
  follow(p); cam(284, 90);
  yield G.narr(T.seats);
  // from here the player can turn his head
  R.lookOK = true; R.look('screen');
  G.hud.note(G.input.touchMode ? '오른쪽 위 단추로 시선을 옮길 수 있다' : '방향키로 시선을 옮길 수 있다');

  // ---- eleven hundred: the Hate
  G.S.clock.min = 11 * 60;
  F.hateOn = true;
  crowd.forEach(function (a) { if (a.standing) R.sitDown(a); });
  cam(272, 0);
  yield 0.6;
  G.audio.play('grind', { dur: 3.4 }); W.shake = 0.8;
  R.show('static', 0.15);
  yield G.narr(T.hate0);
  R.show('gold', 0.4); R.tv.talk = true;
  G.audio.play('static', { dur: 1.2, v: 0.35 });
  G.audio.play('shout', { f: 560, f1: 1500, f2: 2800, v: 0.7, delay: 0.6 });
  if (sandy) { R.shout(sandy, 3); G.run(function* () { yield 1.2; R.idle(sandy); }); }
  for (i = 0; i < T.gold.length; i++) yield G.narr(T.gold[i]);
  yield G.narr(T.goldFace);
  yield G.narr(T.goldSpeech);
  R.show('army', 1.4);
  yield G.narr(T.army);
  // within thirty seconds, half the people in the room
  crowd.forEach(function (a, n) { if (n % 2 === 0) R.shout(a, 3.5); });
  R.roarV = 0.45;
  yield G.narr(T.min1);
  for (i = 0; i < T.brotherhood.length; i++) yield G.narr(T.brotherhood[i]);
  // the second minute: frenzy
  crowd.forEach(function (a) { R.shout(a, 4.5); });
  R.roarV = 0.85; R.frenzy = true;
  yield G.narr(T.min2);
  if (sandy) R.shout(sandy, 5);
  cam(284, 96);
  yield G.narr(T.sandyPink);
  obrien.setPose(['obrien_hsit_0', 'obrien_hsit_1'], 2.6, true);
  yield G.narr(T.obrienFlush);
  // "Swine! Swine! Swine!" — and the dictionary
  cam(272, 30);
  R.shout(julia, 4);
  for (i = 0; i < 3; i++) G.audio.play('shout', { f: 330, f1: 900, f2: 2200, v: 1, delay: i * 0.45 });
  yield 1.4;
  julia.setPose(['julia_throw_0'], 1, true);
  yield 0.5;
  julia.setPose(['julia_throw_1'], 1, true);
  yield G.task(function (done) { G.CH1.throwDictionary(julia, done); });
  yield 0.3;
  R.shout(julia, 4);
  yield G.narr(T.swine);
  // in a lucid moment, he is shouting with the others
  // he tries to keep still; it is impossible to avoid joining in
  R.lookOK = false; R.look('screen');
  yield G.ui.push(new G.ResistUI());
  p.setPose(['winston_shout_0', 'winston_shout_1'], 4, true);
  R.kick = 0.01;
  yield G.narr(T.joining);
  yield G.narr(T.horrible);
  yield G.narr(T.ecstasy);
  yield G.narr(T.blowlamp);
  cam(272, 0);
  yield G.narr(T.gazeBB);
  yield G.narr(T.gazeScreen);
  yield G.narr(T.gazeScreen2);
  yield G.narr(T.voluntary);
  yield G.narr(T.wrench);
  // the effort of wrenching one's head away from the pillow in a nightmare
  R.kick = 0;
  p.setPose(['winston_hsit_0'], 1, true);
  var wr = new G.WrenchUI();
  wr.onP = function (k) { cam(272, G.lerp(0, 112, G.ease(k))); };
  yield G.ui.push(wr);
  cam(264, 112);
  yield G.narr(T.gazeGirl);
  yield G.narr(T.gazeGirl2);
  // the climax: the sheep, the soldier, Big Brother
  cam(272, 0);
  p.setPose(['winston_shout_0', 'winston_shout_1'], 4, true);
  R.show('sheep', 0.9);
  G.audio.play('sheep', { dur: 1.8, v: 1 });
  yield G.narr(T.climax);
  R.show('soldier', 0.7); R.tv.talk = false;
  G.audio.play('gun', { n: 8 }); W.shake = 1.2;
  crowd.forEach(function (a) { if (a.row === 0) { a.flinch = 0.9; G.REC.idle(a, 0.1); } });
  G.run(function* () { yield 0.4; G.audio.play('gun', { n: 6 }); W.shake = 0.8; });
  yield G.narr(T.soldier);
  // Big Brother: a deep sigh of relief from everybody
  R.show('bb', 1.3);
  R.roarV = 0; R.frenzy = false;
  crowd.forEach(function (a) { R.idle(a, 0.3); });
  if (sandy) R.idle(sandy, 0.3);
  R.idle(julia, 0.3); obrien.setPose(['obrien_hsit_0'], 1, true); p.setPose(['winston_hsit_0'], 1, true);
  R.lookOK = true; R.gaze = 'screen';
  G.audio.play('roar', { dur: 1.6, v: 0.3, a: 0.05 });
  yield G.narr(T.bb);
  yield G.narr(T.bbWords);
  R.show('slogans', 1.0); R.tv.ghost = 1;
  yield G.narr(T.slogansAfter);
  // the little sandy-haired woman
  cam(284, 96);
  if (sandy) sandy.setPose(['sandy_reach'], 1, true);
  G.audio.speak('나의 구세주여', { pitch: 230, rate: 0.16, v: 0.35, lp: 1800 });
  yield G.narr(T.saviour);
  if (sandy) sandy.setPose(['sandy_pray'], 1, true);
  yield G.narr(T.pray);
  // B-B! ... B-B!
  R.chant = 0.01; cam(272, 40);
  crowd.forEach(function (a) { a.setPose([a.kind + '_hsit_1', a.kind + '_hsit_0'], 1 / 1.1, true); a.poseT = 0; });
  R.idle(julia); julia.setPose(['julia_hsit_1', 'julia_hsit_0'], 1 / 1.1, true);
  yield G.narr(T.chant);
  yield G.narr(T.chantDread);
  p.setPose(['winston_hsit_1', 'winston_hsit_0'], 1 / 1.1, true);
  yield G.narr(T.chantJoin);
  yield G.narr(T.moment);
  // O'Brien had stood up; he was resettling his spectacles.  The player
  // has to turn and look for the eyes to meet (the moment waits a while)
  obrien.y = 180;
  obrien.setPose(['obrien_spec_0'], 1, true, true);
  R.occ['1,4'] = false;
  G.audio.play('chair', { dur: 0.3, v: 0.35 });
  if (R.gaze !== 'obrien') {
    G.hud.note(G.input.touchMode ? '오른쪽에서 의자 소리가 난다' : '오른쪽에서 의자 소리가 난다  (→)');
    var t0 = G.t;
    yield G.until(function () { return R.gaze === 'obrien' || G.t > t0 + 9; });
  }
  R.look('obrien'); cam(290, 96);
  yield G.narr(T.eyes[0]);
  obrien.setPose(['obrien_spec_1'], 1, true, true);
  yield 0.4;
  R.chantV = 0.4;
  for (i = 1; i < T.eyes.length; i++) yield G.narr(T.eyes[i]);
  yield G.narr(T.withYou, { pos: 'mid' });
  obrien.setPose(['obrien_down_0'], 1, true);
  yield G.narr(T.gone);
  // the Hate is over
  R.lookOK = false;
  R.chant = 0; R.chantV = 1;
  R.show('idle', 2.5);
  crowd.forEach(function (a) { R.idle(a); });
  if (sandy) R.idle(sandy);
  R.idle(julia);
  p.setPose(['winston_hsit_0', 'winston_hsit_1'], 0.45, true);
  yield 1.0;
  for (i = 0; i < 4; i++) yield G.narr(T.after[i]);
  // back to his cubicle, without looking at O'Brien again
  p.setPose(null); p.y = 190; p.dir = 'down';
  G.audio.play('chair', { dur: 0.3, v: 0.5 });
  follow(p);
  G.walkTo(p, 112, 236, 'left');
  yield G.narr(T.after[4]);
  yield G.narr(T.after[5]);
  yield G.fade(true, 1.4);
  G.CH1.afterMemory(false);
};

// the heavy Newspeak dictionary: thrown, hits the screen, falls
G.CH1.throwDictionary = function (from, done) {
  var x0 = from.x + 6, y0 = from.y - 30, x1 = 272, y1 = 44, x2 = 290, y2 = 98;
  G.audio.play('paper', { dur: 0.15, v: 0.5 });
  G.world.particles.push({ x: x0, y: y0, t: 0, life: 1.0,
    update: function (q) {
      if (q.t < 0.5) {
        var k = q.t / 0.5;
        q.x = G.lerp(x0, x1, k); q.y = G.lerp(y0, y1, k) - Math.sin(k * Math.PI) * 26;
      } else {
        if (!q.hit) { q.hit = true; G.REC.tv.hit = G.t; G.audio.play('dictionary'); G.world.shake = 0.5; }
        var k2 = Math.min(1, (q.t - 0.5) / 0.45);
        q.x = G.lerp(x1, x2, k2); q.y = G.lerp(y1, y2, k2 * k2);
        if (k2 >= 1 && !q.down) { q.down = true; G.S.flags.dictDown = true; G.audio.play('thud', { f: 120, v: 0.3 }); done(); }
      }
    },
    draw: function (ctx, q, cx, cy) {
      if (q.down) return;
      G.draw(ctx, 'dictionary_' + (Math.floor(q.t * 12) % 2), q.x - cx - 3, q.y - cy - 3);
    } });
};

// hold to wrench the hatred away from the face on the screen
G.WrenchUI = function () { this.modal = true; this.allowStick = false; this.p = 0; };
G.WrenchUI.prototype.update = function (dt) {
  var hold = G.held('a') || Object.keys(G.input.pointers).length > 0;
  this.p = G.clamp(this.p + dt * (hold ? 0.42 : -0.25), 0, 1);
  if (hold && Math.floor(G.t * 3) !== this.beat) { this.beat = Math.floor(G.t * 3); G.audio.play('heart', { v: 0.5 }); }
  if (this.onP) this.onP(this.p);
  G.input.taps = [];
  if (this.p >= 1) G.ui.pop(this);
};
G.WrenchUI.prototype.draw = function (ctx) {
  var S = G.screen, w = Math.min(S.W - 16, 236), h = 38, x = Math.floor((S.W - w) / 2), y = S.H - h - 8;
  G.panel(ctx, 'ui_box', x, y, w, h, 6);
  var how = G.input.touchMode ? '화면을 꾹 누르고 있는다' : 'E·스페이스를 꾹 누르고 있는다';
  G.text(ctx, '증오를 화면의 얼굴에서 떼어 낸다', S.W / 2, y + 6, '#e4ddd0', 'g9', null, 'center');
  G.text(ctx, how, S.W / 2, y + 17, '#a9a39a', 'g9', null, 'center');
  var bw = w - 28;
  G.rect(ctx, x + 14, y + 29, bw, 4, '#2b2a35');
  G.rect(ctx, x + 14, y + 29, Math.round(bw * this.p), 4, '#b3412e');
};

// keep still while everyone shouts: any movement at all and he is shouting
// with them; keep perfectly still and the roar takes him anyway
G.ResistUI = function () { this.modal = true; this.allowStick = false; this.p = 0; this.result = null; };
G.ResistUI.prototype.update = function (dt) {
  var I = G.input, moved = I.move.x || I.move.y || G.hit('a') || G.hit('b') || I.taps.length;
  I.taps = [];
  this.p = Math.min(1, this.p + dt / 5);
  var p = G.player;
  if (p.pose) p.bob = Math.random() < this.p * 0.25 ? -1 : 0;   // the body twitching to join
  if (Math.floor(G.t * (2 + this.p * 4)) !== this.beat) { this.beat = Math.floor(G.t * (2 + this.p * 4)); G.audio.play('heart', { v: 0.3 + this.p * 0.4 }); }
  if (moved) { this.result = 'moved'; p.bob = 0; G.ui.pop(this); }
  else if (this.p >= 1) { this.result = 'taken'; p.bob = 0; G.ui.pop(this); }
};
G.ResistUI.prototype.draw = function (ctx) {
  var S = G.screen, w = Math.min(S.W - 16, 236), h = 38, x = Math.floor((S.W - w) / 2), y = S.H - h - 8;
  G.panel(ctx, 'ui_box', x, y, w, h, 6);
  G.text(ctx, '방 안의 모두가 고함을 지르고 있다', S.W / 2, y + 6, '#e4ddd0', 'g9', null, 'center');
  G.text(ctx, '가만히 있으려면 아무것도 건드리지 않는다', S.W / 2, y + 17, '#a9a39a', 'g9', null, 'center');
  var bw = w - 28;
  G.rect(ctx, x + 14, y + 29, bw, 4, '#2b2a35');
  G.rect(ctx, x + 14, y + 29, Math.round(bw * this.p), 4, '#b3412e');
};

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

G.CH1.OBJ.desk = '자기 칸막이 방으로 돌아간다';

G.CH1.memory = function (resumed) {
  var S = G.S, F = S.flags;
  G.cut(function* () {
    if (!resumed) { yield G.fade(true, 1.4); F.clockSave = S.clock.min; }
    F.memory = true; F.dragging = false; F.wSeated = false; F.hateOn = false; F.dictDown = false;
    // the memory keeps its own time: the clock stands still in it and is
    // moved on only where the novel names the hour
    S.clock.min = 10 * 60 + 56; S.clock.run = false;
    G.REC.reset();
    G.flow.clear();
    G.enterMap('records', 'cubicle');
    G.world.fade = 1; G.world.fadeTarget = 1;
    G.CH1.obj('chair');
    if (!resumed) G.checkpoint('memory', '그날 오전, 진리부 기록국.');
    yield G.ui.push(new G.ChapterCard('', '그날 오전', '진리부 기록국', 3.2));
    G.fadeIn(1.0);
    // chairs scraping out of the cubicles up and down the hall
    G.audio.play('chair', { dur: 0.6, v: 0.35 }); G.audio.play('chair', { dur: 0.5, v: 0.25, delay: 0.9 });
    yield 0.7;
    // read while he goes for his own chair
    G.flow.line(G.TEXT.rec0);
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
    yield 0.3;
    yield* G.CH1.hate();
  }, 'hate');
};

// The Hate runs as one continuous scene.  The narration flows along the
// bottom of the screen and does not stop anything: people come in, sit,
// shout, leap; the programme on the screen changes; and all the while the
// player decides where Winston looks.  What the plot and the book's ideas
// rest on is read as the scene goes; what describes someone waits until he
// looks at them (G.REC.aside); what the picture shows is not read at all.
// Only what Winston himself must do stops the scene: keeping still,
// wrenching the hatred away, meeting O'Brien's eyes, and the one sentence
// O'Brien seems to say.
G.CH1.hate = function* () {
  var T = G.TEXT, R = G.REC, F = G.S.flags, W = G.world, p = G.player, i, last;
  var say = function (text, about) { return G.flow.line(text, { about: about }); };
  var lines = function (arr, about) { var l; arr.forEach(function (t) { l = say(t, about); }); return l; };
  var read = function () { return G.until(function () { return !G.flow.busy(); }); };
  var sandy = G.actor('sandy');
  var crowd = R.crowd();
  // from the moment he sits, he can turn his head
  R.lookOK = true; R.look('screen', true);
  G.hud.note(G.input.touchMode ? '오른쪽 위 단추로 고개를 돌릴 수 있다' : '방향키로 고개를 돌릴 수 있다');
  yield 0.8;

  // ---- the two who come in by the far door
  var julia = new G.Actor({ id: 'julia', base: 'julia', x: 448, y: 84, dir: 'down', speed: 44, solid: false });
  var obrien = new G.Actor({ id: 'obrien', base: 'obrien', x: 448, y: 84, dir: 'down', speed: 40, solid: false });
  julia.visible = false; obrien.visible = false;
  W.actors.push(julia, obrien);
  G.S.clock.min = 10 * 60 + 59;
  say(T.recTwo);
  yield 1.0;
  G.audio.play('creak', { f: 170, dur: 0.5 });
  G.doorAnim['records:door_e'] = { t: G.t, open: true };
  yield 0.25;
  julia.visible = true;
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
  R.aside('julia', T.girlLook);
  say(T.girl, 'julia');
  last = say(T.girlFear, 'julia');
  yield jw; yield last;

  // O'Brien: the black overalls of the Inner Party; a momentary hush
  G.audio.play('creak', { f: 150, dur: 0.6 });
  G.doorAnim['records:door_e'] = { t: G.t, open: true };
  yield 0.3;
  obrien.visible = true;
  G.run(function* () { yield 0.9; G.doorAnim['records:door_e'] = { t: G.t, open: false, shut: ['thud', { f: 110, v: 0.4 }] }; });
  var ow = G.walkTo(obrien, 392, 116, 'down');
  R.aside('obrien', T.obrienLook);
  say(T.obrien, 'obrien');
  G.audio.ambience('silence');
  yield say(T.hush);
  yield ow;
  // the trick of resettling his spectacles
  obrien.setPose(['obrien_spec_0', 'obrien_spec_1', 'obrien_spec_1', 'obrien_right_0'], 1.6, false);
  G.audio.ambience('records');
  yield say(T.obrienHope, 'obrien');
  if (!(R.asides && R.asides.obrien)) R.aside('obrien', T.obrienHopeLook);
  obrien.setPose(null); obrien.dir = 'down';
  var ow2 = G.run(function* () {
    yield G.walkTo(obrien, 308, 190, 'left');
    yield G.walkTo(obrien, 308, 178, 'up', true);
    obrien.y = 176; obrien.kind = 'obrien'; obrien.row = 1; obrien.seat = 4;
    R.occ['1,4'] = true; R.idle(obrien);
    G.audio.play('chair', { dur: 0.25, v: 0.45 });
  });
  last = say(T.seats, 'obrien');
  yield ow2; yield last;

  // ---- eleven hundred: the Hate.  The grinding noise turns every head.
  G.S.clock.min = 11 * 60;
  F.hateOn = true;
  R.clearAsides();
  crowd.forEach(function (a) { if (a.standing) R.sitDown(a); });
  R.look('screen', true);
  yield 0.4;
  G.audio.play('grind', { dur: 3.4 }); W.shake = 0.8;
  R.show('static', 0.15);
  yield say(T.hate0, 'screen');
  R.show('gold', 0.4); R.tv.talk = true;
  G.audio.play('static', { dur: 1.2, v: 0.35 });
  G.audio.play('shout', { f: 560, f1: 1500, f2: 2800, v: 0.7, delay: 0.6 });
  if (sandy) { R.shout(sandy, 3); G.run(function* () { yield 1.2; R.idle(sandy); }); }
  say(T.gold, 'screen');
  R.aside('screen', T.goldLook);
  say(T.goldWho, 'screen');
  yield say(T.goldSpeech, 'screen');
  R.show('army', 1.4);
  R.aside('screen', T.armyLook);
  // within thirty seconds, half the people in the room
  crowd.forEach(function (a, n) { if (n % 2 === 0) R.shout(a, 3.5); });
  R.roarV = 0.45;
  yield lines(T.brotherhood, 'screen');
  // the second minute: frenzy
  crowd.forEach(function (a) { R.shout(a, 4.5); });
  R.roarV = 0.85; R.frenzy = true;
  if (sandy) R.shout(sandy, 5);
  obrien.setPose(['obrien_hsit_0', 'obrien_hsit_1'], 2.6, true);
  R.aside('obrien', T.frenzyLook);
  yield say(T.min2);
  yield 2.5;
  // "Swine! Swine! Swine!" behind him — and the dictionary
  R.shout(julia, 4);
  for (i = 0; i < 3; i++) G.audio.play('shout', { f: 330, f1: 900, f2: 2200, v: 1, delay: i * 0.45 });
  yield 1.4;
  julia.setPose(['julia_throw_0'], 1, true);
  yield 0.5;
  julia.setPose(['julia_throw_1'], 1, true);
  yield G.task(function (done) { G.CH1.throwDictionary(julia, done); });
  yield 0.3;
  R.shout(julia, 4);
  yield say(T.swine, 'julia');

  // he tries to keep still; it is impossible to avoid joining in
  R.clearAsides();
  R.lookOK = false; R.look('screen', true);
  yield G.ui.push(new G.ResistUI());
  p.setPose(['winston_shout_0', 'winston_shout_1'], 4, true);
  R.kick = 0.01;
  R.lookOK = true;
  say(T.joining); say(T.horrible); say(T.ecstasy); say(T.blowlamp);
  say(T.gazeBB); say(T.gazeScreen, 'screen');
  yield say(T.voluntary);
  // the effort of wrenching one's head away from the pillow in a nightmare
  R.lookOK = false; R.look('screen', true);
  R.kick = 0;
  p.setPose(['winston_hsit_0'], 1, true);
  var wr = new G.WrenchUI(T.wrench);
  wr.onP = function (k) { W.camOverride = { x: G.lerp(272, 264, k), y: G.lerp(0, 112, G.ease(k)) + G.screen.H / 2 }; };
  yield G.ui.push(wr);
  R.look('julia', true); R.lookOK = true;
  say(T.gazeGirl, 'julia');
  yield say(T.gazeGirl2, 'julia');

  // the climax: the sheep, the soldier, Big Brother
  R.look('screen', true);
  p.setPose(['winston_shout_0', 'winston_shout_1'], 4, true);
  R.show('sheep', 0.9);
  G.audio.play('sheep', { dur: 1.8, v: 1 });
  yield say(T.climax, 'screen');
  // the soldier seems to leap out of the screen: the front row flinches
  R.show('soldier', 0.7); R.tv.talk = false;
  G.audio.play('gun', { n: 8 }); W.shake = 1.2;
  crowd.forEach(function (a) { if (a.row === 0) { a.flinch = 0.9; G.REC.idle(a, 0.1); } });
  G.run(function* () { yield 0.4; G.audio.play('gun', { n: 6 }); W.shake = 0.8; });
  yield 3.2;
  // Big Brother: a deep sigh of relief from everybody
  R.show('bb', 1.3);
  R.roarV = 0; R.frenzy = false;
  crowd.forEach(function (a) { R.idle(a, 0.3); });
  if (sandy) R.idle(sandy, 0.3);
  R.idle(julia, 0.3); obrien.setPose(['obrien_hsit_0'], 1, true); p.setPose(['winston_hsit_0'], 1, true);
  R.look(R.gaze, false);
  G.audio.play('roar', { dur: 1.6, v: 0.3, a: 0.05 });
  yield say(T.bb, 'screen');
  R.show('slogans', 1.0); R.tv.ghost = 1;
  yield 2.0;
  // the little sandy-haired woman
  if (sandy) sandy.setPose(['sandy_reach'], 1, true);
  G.audio.speak('나의 구세주여', { pitch: 230, rate: 0.16, v: 0.35, lp: 1800 });
  yield say(T.saviour, 'obrien');
  if (sandy) sandy.setPose(['sandy_pray'], 1, true);
  R.aside('obrien', T.prayLook);
  // B-B! ... B-B!
  R.chant = 0.01;
  crowd.forEach(function (a) { a.setPose([a.kind + '_hsit_1', a.kind + '_hsit_0'], 1 / 1.1, true); a.poseT = 0; });
  R.idle(julia); julia.setPose(['julia_hsit_1', 'julia_hsit_0'], 1 / 1.1, true);
  say(T.chant);
  yield say(T.chantDread);
  p.setPose(['winston_hsit_1', 'winston_hsit_0'], 1 / 1.1, true);
  say(T.chantJoin);
  yield say(T.moment);
  // O'Brien had stood up; he was resettling his spectacles.  The player
  // has to turn and look for the eyes to meet (the moment waits a while)
  R.clearAsides();
  obrien.y = 180;
  obrien.setPose(['obrien_spec_0'], 1, true, true);
  R.occ['1,4'] = false;
  G.audio.play('chair', { dur: 0.3, v: 0.35 });
  if (R.gaze !== 'obrien') {
    G.hud.note(G.input.touchMode ? '오른쪽에서 의자 소리가 난다' : '오른쪽에서 의자 소리가 난다  (→)');
    var t0 = G.t;
    yield G.until(function () { return R.gaze === 'obrien' || G.t > t0 + 9; });
  }
  R.lookOK = false; R.look('obrien', true);
  W.camOverride = { x: 290, y: 96 + G.screen.H / 2 };
  say(T.eyes[0], 'obrien');
  yield 1.2;
  obrien.setPose(['obrien_spec_1'], 1, true, true);
  R.chantV = 0.4;
  yield say(T.eyes[1]);
  yield G.narr(T.withYou, { pos: 'mid' });
  obrien.setPose(['obrien_down_0'], 1, true);
  yield say(T.gone, 'obrien');

  // the Hate is over
  G.S.clock.min = 11 * 60 + 2;
  R.chant = 0; R.chantV = 1;
  R.show('idle', 2.5);
  crowd.forEach(function (a) { R.idle(a); });
  if (sandy) R.idle(sandy);
  R.idle(julia);
  p.setPose(['winston_hsit_0', 'winston_hsit_1'], 0.45, true);
  yield 1.0;
  yield lines(T.after);
  // back to his cubicle, on his own feet, without looking at O'Brien again
  p.setPose(null); p.y = 192; p.dir = 'down';
  R.occ['1,2'] = false;
  G.audio.play('chair', { dur: 0.3, v: 0.5 });
  W.camOverride = null; W.focus = p; R.steer = false;
  G.CH1.obj('desk');
  say(T.backToDesk);
  G.run(function* () {
    yield G.until(function () { return Math.abs(p.x - 100) < 34 && Math.abs(p.y - 214) < 34; });
    G.CH1.obj('');
    yield read();
    yield say(T.afterLast);
    G.cut(function* () { yield G.fade(true, 1.4); G.flow.clear(); G.CH1.afterMemory(false); });
  });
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
G.WrenchUI = function (text) { this.modal = true; this.allowStick = false; this.p = 0; this.text = text || '증오를 화면의 얼굴에서 떼어 낸다'; };
G.WrenchUI.prototype.update = function (dt) {
  var hold = G.held('a') || Object.keys(G.input.pointers).length > 0;
  this.p = G.clamp(this.p + dt * (hold ? 0.42 : -0.25), 0, 1);
  if (hold && Math.floor(G.t * 3) !== this.beat) { this.beat = Math.floor(G.t * 3); G.audio.play('heart', { v: 0.5 }); }
  if (this.onP) this.onP(this.p);
  G.input.taps = [];
  if (this.p >= 1) G.ui.pop(this);
};
G.WrenchUI.prototype.draw = function (ctx) {
  var S = G.screen, w = Math.min(S.W - 16, 300);
  var L = G.wrap(this.text, w - 20, 'g9'), h = L.length * 11 + 30, x = Math.floor((S.W - w) / 2), y = S.H - h - 8;
  G.panel(ctx, 'ui_box', x, y, w, h, 6);
  var how = G.input.touchMode ? '화면을 꾹 누르고 있는다' : 'E·스페이스를 꾹 누르고 있는다';
  L.forEach(function (l, i) { G.text(ctx, l, x + 10, y + 6 + i * 11, '#e4ddd0', 'g9'); });
  G.text(ctx, how, S.W / 2, y + 6 + L.length * 11 + 1, '#a9a39a', 'g9', null, 'center');
  var bw = w - 28;
  G.rect(ctx, x + 14, y + h - 9, bw, 4, '#2b2a35');
  G.rect(ctx, x + 14, y + h - 9, Math.round(bw * this.p), 4, '#b3412e');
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

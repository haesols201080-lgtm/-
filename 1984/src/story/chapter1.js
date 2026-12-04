// Part One, Chapter 1 — from the glass doors of Victory Mansions at
// thirteen o'clock to the knock at the door.  The order of events follows
// the novel; the player walks, looks and handles things, and the story
// moves on only when Winston does what the book has him do next.
'use strict';

G.CH1 = {
  // objectives shown under the clock
  OBJ: {
    street: '승리 맨션 유리문으로 들어간다',
    hall: '계단으로 올라간다',
    stairs: '7층 집까지 올라간다',
    home: '집으로 들어간다',
    tele: '텔레스크린 소리를 줄인다',
    window: '창가로 가서 밖을 내다본다',
    minitrue: '창밖의 진리부를 바라본다',
    kitchen: '좁은 부엌으로 간다',
    alcove: '알코브의 탁자 앞에 앉는다',
    door: '문 쪽으로 걸어간다',
  },
  obj: function (k) { G.S.flags.obj = k; },
  canGoOut: function () { return false; },
  denyOut: function () { G.run(function* () { yield G.narr('집은 일곱 층 위였다.'); }); },
  denyLeaveFlat: function () {
    var F = G.S.flags;
    // at the end, going to the door is the point: whoever is knocking
    if (F.toDoor) { if (!F.ended && !G.cutscene) G.CH1.ending(false); return; }
    G.run(function* () { yield G.narr('지금은 나갈 일이 없다.'); });
  },
};

// ------------------------------------------------------------------ chapter entry
G.CHAPTERS.p1c1 = {
  title: '제1부 제1장',
  start: function () {
    var S = G.S;
    S.clock.min = 13 * 60;
    G.inv.add('latchkey', 1, true); G.inv.add('cigarettes', 4, true); G.inv.add('money', 3, true);
    G.inv.add('ration_book', 1, true); G.inv.add('handkerchief', 1, true);
    G.enterMap('street', 'start');
    G.CH1.obj('street');
    G.world.fade = 1; G.world.fadeTarget = 1;
    G.cut(function* () {
      yield G.ui.push(new G.ChapterCard('제1부', '제1장', '', 4.5));
      G.fadeIn(1.2);
      G.audio.play('clock', { v: 0.5 }); yield 0.9; G.audio.play('clock', { v: 0.45 }); yield 0.9;
      G.audio.play('wind', { dur: 3, v: 0.8 });
      yield G.narr(G.TEXT.open[0]);
      G.checkpoint('street', '4월의 맑고 쌀쌀한 날. 승리 맨션 앞.');
    }, 'p1c1-open');
  },
  resume: function () {
    var S = G.S, F = S.flags;
    if (S.beat === 'end') { G.enterMap('flat', 'door'); G.CH1.ending(true); return; }
    if (S.beat === 'memory' && G.CH1.memory) { G.CH1.memory(true); return; }
    if (S.beat === 'diary2') { G.CH1.afterMemory(true); return; }
    G.enterMap(S.map, [S.px, S.py, S.dir]);
    if (F.teleProg) G.tele.set(F.teleProg);
  },
};

// the road runs on past both ends of the street; not today
G.CH1.denyStreet = function () { G.run(function* () { yield G.narr(G.TEXT.streetEdge); }); };

// ------------------------------------------------------------------ map arrivals
G.events.on('enter', function (id) {
  if (!G.S || G.S.chapter !== 'p1c1') return;
  var F = G.S.flags;
  if (id === 'hall' && !F.hallSeen) {
    F.hallSeen = true; G.CH1.obj('hall');
    // a swirl of gritty dust comes in with him
    for (var i = 0; i < 3; i++) G.world.particles.push({ x: 232 + i * 6, y: G.SW.spawnY() - i * 4, t: 0, life: 1.6, k: i,
      update: function (q, dt) { q.y -= 26 * dt; q.x += Math.sin(q.t * 6 + q.k) * 18 * dt; },
      draw: function (ctx, q, cx, cy) { G.draw(ctx, 'eddy_' + (Math.floor(G.t * 8 + q.k) % 3), q.x - cx, q.y - cy, false, Math.max(0, 1 - q.t / 1.6)); } });
    G.run(function* () { yield 0.5; yield G.narr(G.TEXT.open[1]); yield G.narr(G.TEXT.hall[0]); });
  }
  if (id === 'flat') {
    G.player.speedMulBase = F.toDoor ? 0.55 : 1;
    if (!F.flatSeen) {
      F.flatSeen = true; G.CH1.obj('tele');
      G.tele.set('pigiron');
      G.checkpoint('flat', '7층 집. 텔레스크린이 선철 생산 수치를 읽고 있다.');
      G.run(function* () { yield 0.6; for (var i = 0; i < G.TEXT.flatIn.length; i++) yield G.narr(G.TEXT.flatIn[i]); });
    } else if (F.teleProg) G.tele.set(F.teleProg);
  }
});

// climbing: each landing a little slower; the first flight starts the climb
G.events.on('floor', function (f, dir) {
  if (!G.S || G.S.chapter !== 'p1c1') return;
  var F = G.S.flags;
  G.player.speedMulBase = f > 0 ? 1 - 0.06 * (f - 1) : 1;
  if (f === 1 && !F.stairsSeen) {
    F.stairsSeen = true; G.CH1.obj('stairs');
    G.run(function* () { yield 0.2; yield G.narr(G.TEXT.stairsStart); });
  }
  if (f === 7 && F.obj === 'stairs') G.CH1.obj('home');
});

// resting on the way up: the ulcer above the right ankle
G.onLanding = function (floor, dir) {
  var F = G.S.flags;
  if (!G.S || G.S.chapter !== 'p1c1' || dir < 0) return;
  var at = { 3: 0, 5: 1, 6: 2 }[floor];
  if (at === undefined || F['rest' + floor]) return;
  F['rest' + floor] = true;
  G.cut(function* () {
    yield 0.3;
    var p = G.player; p.dir = 'right';
    p.setPose(['winston_act_2'], 1, true);
    G.audio.play('heart', { v: 0.5 });
    yield G.narr(G.TEXT.rest[at]);
    yield 0.6;
    p.setPose(null); p.dir = 'up';
  }, 'rest');
};

// ------------------------------------------------------------------ the HUD line, the telescreen
G.chapterUpdate = function () {
  if (!G.S || G.S.chapter !== 'p1c1') return;
  G.tele.update();
  var k = G.S.flags.obj;
  G.hud.objective = (k && G.CH1.OBJ[k]) || '';
  // the door, at the end
  var F = G.S.flags, p = G.player;
  if (F.toDoor && !F.ended && G.world.map && G.world.map.id === 'flat' && p.x > 266 && p.x < 314 && p.y > 142 && !G.cutscene) {
    F.ended = true; G.CH1.ending(false);
  }
};
G.canLeaveFlat = function () { return !(G.S && G.S.chapter === 'p1c1'); };

// ------------------------------------------------------------------ order of things in the flat
G.chapterGate = function (what) {
  var F = G.S.flags;
  if (G.S.chapter !== 'p1c1') return true;
  if (what === 'window' && !F.teleDim) {
    G.run(function* () { yield G.narr('등 뒤에서 낭랑한 목소리가 쉬지 않고 수치를 읽어 대고 있었다.'); });
    return false;
  }
  if (what === 'gin' && !F.windowDone) {
    G.run(function* () { yield G.narr('승리 진 한 병.'); });
    return false;
  }
  return true;
};
G.chapterEvent = function (what, id) {
  var F = G.S.flags;
  if (G.S.chapter !== 'p1c1') return;
  if (what === 'teleDim') { if (F.obj === 'tele') G.CH1.obj('window'); }
  if (what === 'window' && id === 'minitrue' && F.obj === 'window') G.CH1.obj('minitrue');
  if (what === 'windowClosed') {
    if (F.winSeen && F.winSeen.minitrue && !F.windowDone) {
      F.windowDone = true; G.CH1.obj('kitchen');
      G.run(function* () {
        for (var i = 0; i < G.TEXT.turnRound.length; i++) yield G.narr(G.TEXT.turnRound[i]);
        G.checkpoint('kitchen', '창가에서 돌아섰다. 진리부.');
      });
    } else if (!F.windowDone) G.CH1.obj('minitrue');
  }
  if (what === 'gin') {
    G.run(function* () { yield 0.5; G.audio.play('paper', { dur: 0.15, v: 0.4 }); G.cigView(); });
  }
  if (what === 'smoked') {
    G.cut(function* () {
      yield 1.6;
      G.player.setPose(null);
      G.CH1.obj('alcove');
      G.checkpoint('alcove', '진 한 잔, 담배 한 개비.');
    });
  }
};

// ------------------------------------------------------------------ the alcove: drawer, desk, book
G.chapterAlcove = function () {
  var F = G.S.flags;
  if (G.S.chapter !== 'p1c1') return;
  if (F.seated) return;
  if (!F.smoked) {
    G.run(function* () { yield G.narr('텔레스크린 왼쪽, 벽이 얕게 움푹 들어간 자리에 작은 탁자와 의자가 있다.'); });
    return;
  }
  F.seated = true;
  G.cut(function* () {
    var p = G.player, tbl = G.prop('alcove_table');
    yield G.walkTo(p, 102, 90, 'up');
    G.audio.play('chair', { v: 0.45 });
    p.setPose(['winston_sit_0'], 1, true);
    G.hud.eye = false;
    yield G.narr(G.TEXT.sitDown);
    tbl.state().open = true; G.audio.play('drawer');
    yield G.task(function (done) { G.drawerView(tbl, done); });
    tbl.state().open = false; G.audio.play('drawer', { close: true });
    for (var i = 0; i < G.TEXT.alcove.length; i++) yield G.narr(G.TEXT.alcove[i]);
    var desk = null;
    yield G.task(function (done) { desk = G.deskView(done); });
    G.ui.pop(desk);
    p.setPose(['winston_write_0'], 1, true);
    yield* G.CH1.diaryFirst();
  }, 'alcove');
};

G.CH1.diaryFirst = function* () {
  var T = G.TEXT, book = G.diaryView();
  yield 0.5;
  yield G.narr(T.dip[0]); G.audio.play('dip'); yield 0.4;
  yield G.narr(T.dip[1]);
  yield book.write(T.date, 'small', 9);
  for (var i = 0; i < T.helpless.length; i++) yield G.narr(T.helpless[i]);
  G.tele.set('march');
  yield G.narr(T.march);
  for (i = 0; i < T.blank.length; i++) yield G.narr(T.blank[i]);
  var c = G.ask('발목 위가 견딜 수 없이 가렵다.', [{ t: '발목을 긁는다', v: 's' }, { t: '참는다', v: 'h' }]);
  yield c;
  yield G.narr(c.result === 's' ? T.scratchTry : T.scratchNo);
  yield G.narr(T.panic);
  yield book.write(T.flicks, 'flicks', 34);
  for (i = 0; i < T.cramp.length; i++) yield G.narr(T.cramp[i]);
  G.ui.pop(book);
  if (G.CH1.memory) G.CH1.memory(false);
  else G.CH1.afterMemory(false);
};

// back from the morning's memory, at the open book
G.CH1.afterMemory = function (resumed) {
  var S = G.S, F = S.flags;
  S.flags.memory = false; S.clock.run = true;
  if (F.clockSave) { S.clock.min = F.clockSave; F.clockSave = 0; }
  G.enterMap('flat', 'alcove');
  G.player.setPose(['winston_write_0'], 1, true);
  F.seated = true; F.bookOpen = true;
  var st = G.prop('alcove_table').state(); st.out = ['diary', 'penholder', 'nib', 'ink'];
  G.tele.set('march');
  G.CH1.obj('');
  if (!resumed) G.checkpoint('diary2', '아침의 기억에서 돌아왔다.');
  G.world.fade = 1; G.world.fadeTarget = 1;
  G.cut(function* () {
    var T = G.TEXT;
    G.fadeIn(0.8);
    var book = G.diaryView();
    yield 0.6;
    yield G.narr(T.back[0]);
    yield G.narr(T.back[1]);
    for (var i = 0; i < 5; i++) yield book.write(T.down, 'caps', 18, true);
    yield G.narr(T.panic2);
    var c = G.ask(T.tear, [{ t: '페이지를 찢어 낸다', v: 't' }, { t: '그대로 둔다', v: 'k' }]);
    yield c;
    if (c.result === 't') yield G.narr('그는 페이지 가장자리를 손가락으로 쥐었다.');
    for (i = 0; i < T.noTear.length; i++) yield G.narr(T.noTear[i]);
    yield book.write(T.scrawl, 'scrawl', 30);
    yield G.narr(T.laidDown);
    book.writing = null;
    yield 0.8;
    G.audio.play('knock'); G.world.shake = 1.2;
    yield 0.3;
    G.audio.play('heart', { v: 1 });
    yield G.narr(T.knock);
    yield G.think(T.already, 't');
    yield G.narr(T.mouse);
    for (i = 0; i < 3; i++) { G.audio.play('heart', { v: 0.9 }); yield 0.9; }
    G.audio.play('knock', { v: 1 }); G.world.shake = 1.4;
    yield 0.4;
    for (i = 0; i < T.again.length; i++) yield G.narr(T.again[i]);
    G.ui.pop(book);
    G.player.setPose(null);
    G.audio.play('chair', { v: 0.5 });
    G.player.dir = 'down';
    yield G.narr(T.getUp);
    F.toDoor = true; G.player.speedMulBase = 0.55;
    G.CH1.obj('door');
  }, 'diary2');
};

// ------------------------------------------------------------------ end of the chapter
G.CH1.ending = function (resumed) {
  var F = G.S.flags;
  F.ended = true;
  G.cut(function* () {
    var p = G.player;
    if (!resumed) { p.dir = 'down'; yield 0.6; }
    G.audio.play('knock', { v: 0.7 });
    yield G.fade(true, 1.2);
    G.audio.stopMusic(1);
    G.checkpoint('end', '제1부 제1장 끝.');
    yield G.ui.push(new G.ChapterCard('', G.TEXT.endCard, '', 4));
    yield G.narr('제1부 제2장은 이후 버전에서 이어집니다. 지금까지의 진행은 저장되었습니다.', { pos: 'mid' });
    G.toTitle();
  }, 'end');
};

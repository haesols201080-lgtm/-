// The street outside Victory Mansions, its hallway, and the stair landings.
'use strict';

// Big Brother's face on the wall, eyes following whoever walks past.
// (in-world posters show the head; the full poster with its caption is
// seen from Winston's window)
G.drawPosterSmall = function (ctx, x, y, wx) {
  G.panel(ctx, 'poster_frame', x, y, 44, 46, 6);
  G.drawPart(ctx, 'bb_face', 0, 2, 40, 34, x + 2, y + 2, 40, 34);
  var d = G.player ? G.player.x - (wx + 22) : 0, k = d < -28 ? 0 : d > 28 ? 2 : 1;
  G.draw(ctx, 'bb_pupil', x + 2 + 13 + k, y + 2 + 9); G.draw(ctx, 'bb_pupil', x + 2 + 23 + k, y + 2 + 9);
  // the caption band: BIG BROTHER IS WATCHING YOU, too small to read from here
  G.rect(ctx, x + 2, y + 36, 40, 8, '#93231f');
  var M = ['.###.#.####..##.###.#.###.##.#.##.', '.#.##.###.#.###..##.####.#.###.#..'];
  for (var r = 0; r < 2; r++) for (var i = 0; i < M[r].length; i++) if (M[r][i] === '#') G.rect(ctx, x + 5 + i, y + 38 + r * 3, 1, 1, '#e4ddd0');
};
function posterProp(id, x, y, look) {
  return { id: id, spr: null, x: x, y: y, w: 44, h: 46, layer: 'wall', vivid: true,
    draw: function (ctx, sx, sy) { G.drawPosterSmall(ctx, sx, sy, this.x); },
    act: { fn: 'look', at: [0, 20, 44, 36] }, look: look };
}

function wh(id, x, y, f) { return { id: id, spr: 'willow', x: x, y: y, flip: !!f, layer: 'sort', sort: 19 }; }

// ------------------------------------------------------------------ the hallway and the stairs
// One continuous stairwell: the hallway at the bottom, then seven landings
// stacked above it, each reached by a flight that rises through the wall
// from the landing below.  The flights switch back, so on every floor the
// climber crosses the landing, past the flat doors, the dead lift and the
// poster that hangs opposite it.  No fades between floors.
G.SW = {
  W: 30, BAND: 7, TOP: 7,              // seven landings of 7 rows each
  HALL: 49,                             // first row of the hallway band
  up: { 0: 'E', 1: 'W', 2: 'E', 3: 'W', 4: 'E', 5: 'W', 6: 'E' },
  doors: [7, 11, 22], HOME: 11,         // flat doors along each landing; Winston's is on 7
  spawnY: function () { return (G.SW.HALL + 8) * 16 + 6; },
  bandTop: function (f) { return f === 0 ? G.SW.HALL : (G.SW.TOP - f) * G.SW.BAND; },
  floorAt: function (y) {
    var ty = Math.floor(y / G.TILE);
    if (ty >= G.SW.HALL) return 0;
    return G.SW.TOP - Math.floor(ty / G.SW.BAND);
  },
};
(function () {
  var SW = G.SW, W = SW.W, walls = [], ground = [];
  function row(fill) { return ('#' + new Array(W - 1).join(fill) + '#').split(''); }
  function band(f) {
    var up = SW.up[f], sx = up === 'W' ? 3 : up === 'E' ? 25 : -1, wx = up === 'W' ? 1 : 28;
    var w0 = row('t'), w1 = row('m'), w2 = row('b'), g0 = row('.'), g1 = row('.'), g2 = row('.');
    [g0, g1, g2].forEach(function (g) { g[0] = '.'; g[W - 1] = '.'; });
    if (sx > 0) {                          // the flight up to the next landing
      [w0, w1, w2].forEach(function (w) { w[sx] = '.'; w[sx + 1] = '.'; });
      [g0, g1, g2].forEach(function (g) { g[sx] = 'S'; g[sx + 1] = 's'; });
    }
    var wins = f === 7 ? [1, 28] : [wx];
    wins.forEach(function (x) { w0[x] = 'Q'; w1[x] = 'q'; });
    w1[14] = 'L'; w1[15] = 'R'; w2[14] = 'l'; w2[15] = 'r';   // the lift gate
    if (f > 0) SW.doors.forEach(function (x) { w1[x] = 'D'; w2[x] = 'E'; });
    walls.push(w0.join(''), w1.join(''), w2.join(''));
    ground.push(g0.join(''), g1.join(''), g2.join(''));
    var n = f === 0 ? 6 : 4;
    for (var i = 0; i < n; i++) {
      var g = row('f');
      g[0] = '.'; g[W - 1] = '.';
      // worn paths: where people turn off the stairs and walk to their doors
      for (var x = 1; x < W - 1; x++) if ((x * 5 + i * 3 + f * 7) % 13 === 0) g[x] = 'F';
      walls.push('#' + new Array(W - 1).join('.') + '#');
      ground.push(g.join(''));
    }
  }
  for (var f = 7; f >= 0; f--) band(f);
  var bot = row('b'); bot[14] = 'c'; bot[15] = 'd';
  walls.push(bot.join('')); ground.push(row('.').join(''));
  SW.walls = walls; SW.ground = ground;
})();

function swProps() {
  var SW = G.SW, T = G.TILE, P = [];
  for (var f = 1; f <= 7; f++) {
    var R = SW.bandTop(f);
    var pp = posterProp('poster' + f, 17 * T + 2, R * T + 1, G.TEXT.landingPoster);
    P.push(pp);
    (function (f) {
      P.push({ id: 'plaque' + f, spr: null, x: (SW.up[f - 1] === 'E' ? 23 : 6) * T + 2, y: (R + 1) * T + 2, w: 14, h: 11, layer: 'wall',
        draw: function (ctx, x, y) { G.rect(ctx, x, y, 14, 11, '#2b2a35'); G.rect(ctx, x + 1, y + 1, 12, 9, '#8c8a93'); G.text(ctx, String(f), x + 7, y, '#1b1a23', 'g9', null, 'center'); } });
    })(f);
    SW.doors.forEach(function (x) {
      if (f === 7 && x === SW.HOME) return;
      P.push({ id: 'door' + f + '_' + x, spr: null, x: x * T, y: (R + 1) * T, w: 16, h: 32, act: { fn: 'aptDoor', at: [0, 20, 16, 16] } });
    });
    P.push({ id: 'lift' + f, spr: null, x: 14 * T, y: (R + 1) * T, w: 32, h: 32, act: { fn: 'lift', at: [0, 20, 32, 16] } });
    // what the tenants leave outside their doors, different on each floor
    var CL = { 1: [['bucket', 7, 0], ['damp', 25, -1]], 2: [['pram', 22, 1], ['damp', 4, -1]], 3: [['badchair', 11, 1]],
      4: [['bucket', 22, 0], ['damp', 9, -1]], 5: [['pram', 7, 1]], 6: [['badchair', 22, 1], ['bucket', 8, 0], ['damp', 19, -1]], 7: [['damp', 26, -1]] }[f] || [];
    CL.forEach(function (c, i) {
      var x = c[1] * T + (c[2] < 0 ? 0 : 18), y;
      if (c[2] < 0) P.push({ id: 'cl' + f + '_' + i, spr: c[0], x: x, y: R * T + 6, layer: 'wall' });
      else P.push({ id: 'cl' + f + '_' + i, spr: c[0], x: x, y: (R + 3) * T + 2 - (c[0] === 'bucket' ? 0 : 6), foot: { bucket: [1, 7, 8, 3], pram: [1, 14, 17, 5], badchair: [1, 14, 10, 5] }[c[0]],
        act: { fn: 'look' }, look: G.TEXT.landingThings[c[0]] });
    });
    if ([2, 3, 5, 7].indexOf(f) >= 0) P.push({ id: 'mat' + f, spr: 'rag_rug', x: [0, 0, 92, 164, 0, 340, 0, 172][f], y: (R + 4) * T + 4, layer: 'floor' });
  }
  var H = SW.HALL;
  var hp = posterProp('hallposter', 2 * T + 6, H * T + 1, null); hp.act = { fn: 'hallPoster', at: [0, 20, 44, 36] };
  P.push(hp);
  P.push(G.doorProp('vmdoor_in', 14 * T, (SW.walls.length - 1) * T, 'vmdi_'));
  P.push(G.doorProp('homedoor', SW.HOME * T, T, 'aptd_'));
  P.push({ id: 'lift0', spr: null, x: 14 * T, y: (H + 1) * T, w: 32, h: 32, act: { fn: 'lift', at: [0, 20, 32, 16] } });
  P.push({ id: 'notice', spr: 'notice', x: 16 * T + 4, y: (H + 1) * T + 2, layer: 'wall', notices: 'hallNotices', act: { fn: 'notice', at: [0, 0, 16, 20] } });
  P.push({ id: 'mat_a', spr: 'rag_rug', x: 14 * T - 4, y: (H + 7) * T + 2, layer: 'floor', act: { fn: 'look', at: [0, 0, 40, 14] }, look: G.TEXT.landingThings.mat });
  P.push({ id: 'mat_b', spr: 'rag_rug', x: 5 * T, y: (H + 4) * T, layer: 'floor' });
  return P;
}

G.defMap({
  id: 'hall', name: '승리 맨션', w: G.SW.W, h: G.SW.walls.length, amb: 'hall', floor: 'tile', void: '#0d0c12',
  tiles: {
    '#': 'wall_cap', 't': 'lbt@12x1', 'm': 'lbm@12x1', 'b': 'lbb@12x1', 'Q': 'lb_win_t', 'q': 'lb_win_m',
    'L': 'lift_tl', 'R': 'lift_tr', 'l': 'lift_bl', 'r': 'lift_br', 'c': 'vm_door_bl', 'd': 'vm_door_br',
    'D': 'apt_door_t', 'E': 'apt_door_b',
    'f': 'qtl@6x4', 'F': 'qtl@6x4', 'S': 'st_l', 's': 'st_r',
  },
  layers: { walls: G.SW.walls, ground: G.SW.ground },
  surface: G.SW.ground, surfaces: { S: 'stair', s: 'stair' },
  spawns: {
    entry: [15 * 16, (G.SW.HALL + 8) * 16 + 10, 'up'],
    flatdoor: [G.SW.HOME * 16 + 8, 3 * 16 + 14, 'down'],
  },
  warps: [
    { x: 14, y: G.SW.walls.length - 1, w: 2, h: 1, to: 'street', at: 'door', need: 'down', sfx: ['doorGlass'], door: 'vmdoor_in', destDoor: 'vmdoor', shut: ['doorGlass', { v: 0.6 }],
      when: function () { return G.CH1 ? G.CH1.canGoOut() : true; }, deny: function () { if (G.CH1) G.CH1.denyOut(); } },
    { x: G.SW.HOME, y: 3, w: 1, h: 1, to: 'flat', at: 'door', need: 'up', sfx: ['creak', { f: 150, dur: 0.5 }], door: 'homedoor', destDoor: 'flatdoor' },
  ],
  props: swProps(),
  light: function () {
    var SW = G.SW, T = G.TILE, L = [];
    for (var f = 0; f <= 7; f++) {
      var R = SW.bandTop(f), wins = f === 7 ? [1, 28] : [SW.up[f] === 'W' ? 1 : 28];
      wins.forEach(function (x) {
        L.push({ x: x * T + 8, y: R * T + 26, r: 34, color: 'rgba(235,240,240,0.8)' });
        L.push({ x: x * T + 8 + (x < 15 ? 30 : -30), y: (R + 4) * T, r: 70, color: 'rgba(200,205,210,0.45)' });
      });
    }
    L.push({ x: 15 * T, y: (SW.HALL + 9) * T, r: 90, color: 'rgba(235,230,215,0.75)' });
    return { ambient: '#4a4954', lights: L };
  },
  update: function () {
    // which landing are we on?  (the climb gets slower; the ulcer)
    var F = G.S.flags, f = G.SW.floorAt(G.player.y);
    if (f !== F.floor) {
      var was = F.floor || 0; F.floor = f;
      G.events.emit('floor', f, f > was ? 1 : -1);
      if (G.onLanding) G.onLanding(f, f > was ? 1 : -1);
    }
    G.SW.doorSounds();
  },
});

// Behind every other door the same broadcast murmurs on (a telescreen
// cannot be shut off); behind one a baby cries, behind another an old man
// coughs.  Heard only close to the door, through the wood.  [보충]
G.SW.LIVES = { '1_7': 'cry', '2_11': 'cough', '3_22': 'chair', '6_7': 'cough' };
G.SW.doorSounds = function () {
  if (!G.audio.ready) return;
  var SW = G.SW, T = G.TILE, p = G.player, now = G.t;
  SW._next = SW._next || {};
  for (var f = 1; f <= 7; f++) {
    var dy = (SW.bandTop(f) + 3) * T - p.y;
    if (Math.abs(dy) > 44) continue;
    SW.doors.forEach(function (x) {
      if (f === 7 && x === SW.HOME) return;
      var key = f + '_' + x, dx = x * T + 8 - p.x, d = Math.hypot(dx, dy);
      if (d > 70 || (SW._next[key] || 0) > now) return;
      var k = 1 - d / 70, kind = SW.LIVES[key] || 'tele';
      if (kind === 'cry') { G.audio.play('cry', { v: 0.7 * k, lp: 700 }); G.audio.play('cry', { v: 0.6 * k, lp: 700, delay: 1.3 }); SW._next[key] = now + 4 + (f % 3); }
      else if (kind === 'cough') { G.audio.play('cough', { v: 0.35 * k }); SW._next[key] = now + 6 + (x % 4); }
      else if (kind === 'chair') { G.audio.play('chair', { dur: 0.4, v: 0.25 * k }); G.audio.speak('……선철 생산 실적을……', { pitch: 165, rate: 0.09, v: 0.18 * k, lp: 520, hp: 220 }); SW._next[key] = now + 7; }
      else {
        var L = G.tele.PROGS.pigiron.lines, line = L[(f + x + Math.floor(now / 9)) % L.length];
        var dur = G.audio.speak(line, { pitch: 160 + (x % 3) * 6, rate: 0.09, v: 0.2 * k, lp: 480, hp: 220 });
        SW._next[key] = now + (dur || 3) + 1.5;
      }
    });
  }
};

G.INTERACT.lift = function () {
  G.run(function* () {
    G.audio.play('click', { v: 0.6 }); yield 0.5;
    if (!G.S.flags.liftTried) { G.S.flags.liftTried = true; for (var i = 0; i < G.TEXT.lift.length; i++) yield G.narr(G.TEXT.lift[i]); }
    else yield G.narr('단추를 눌러도 아무 소리도 나지 않는다.');
  });
};
G.INTERACT.hallPoster = function () { G.run(function* () { for (var i = 0; i < G.TEXT.hallPoster.length; i++) yield G.narr(G.TEXT.hallPoster[i]); }); };
G.INTERACT.aptDoor = function () {
  G.run(function* () { yield G.narr(G.S.flags.floor === 7 ? '이웃집 문이다.' : '남의 집 문이다. 문 너머에서 텔레스크린 소리가 희미하게 새어 나온다.'); });
};

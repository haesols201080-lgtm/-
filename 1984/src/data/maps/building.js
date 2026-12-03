// The street outside Victory Mansions, its hallway, and the stair landings.
'use strict';

// Big Brother's face on the wall, eyes following whoever walks past.
// (in-world posters show the head; the full poster with its caption is
// seen from Winston's window)
G.drawPosterSmall = function (ctx, x, y, wx) {
  G.panel(ctx, 'poster_frame', x, y, 44, 46, 6);
  G.drawPart(ctx, 'bb_face', 0, 0, 40, 41, x + 2, y + 3, 40, 41);
  var d = G.player ? G.player.x - (wx + 22) : 0, k = d < -28 ? 0 : d > 28 ? 2 : 1;
  G.draw(ctx, 'bb_pupil', x + 2 + 13 + k, y + 3 + 11); G.draw(ctx, 'bb_pupil', x + 2 + 23 + k, y + 3 + 11);
};
function posterProp(id, x, y, look) {
  return { id: id, spr: null, x: x, y: y, w: 44, h: 46, layer: 'wall',
    draw: function (ctx, sx, sy) { G.drawPosterSmall(ctx, sx, sy, this.x); },
    act: { fn: 'look', at: [0, 20, 44, 36] }, look: look };
}

// ------------------------------------------------------------------ the street
G.defMap({
  id: 'street', name: '승리 맨션 앞', w: 26, h: 16, amb: 'street', floor: 'pave', void: '#3e3d4a',
  tiles: {
    'T': 'vm_top', 'W': 'vm_wall', 'N': 'vm_win', 'K': 'vm_win_card', 'B': 'vm_base',
    'a': 'vm_door_tl', 'b': 'vm_door_tr', 'c': 'vm_door_bl', 'd': 'vm_door_br',
    'H': 'hs_top', 'h': 'hs_wall', '=': 'bwall_top', '/': 'bwall_gap',
    'p': 'pave_a', 'q': 'pave_b', 's': 'vm_step', 'n': 'kerb_n', 'u': 'kerb_s',
    'r': 'road_a', 'R': 'road_b', 'o': 'road_hole', 'x': 'rub_a', 'X': 'rub_b',
  },
  layers: {
    walls: [
      'HH' + 'TTTTTTTTTTTTTTTTTTTTTT' + 'HH',
      'hh' + 'WNWKWNWNWNWWNWNWKWNWNW' + 'hh',
      'hh' + 'WNWNWKWNWN' + 'ab' + 'NWNWNWKWNW' + 'hh',
      'hh' + 'BBBBBBBBBB' + 'cd' + 'BBBBBBBBBB' + 'hh',
      'h........................h',
      'h........................h',
      'h........................h',
      'h........................h',
      'h........................h',
      'h........................h',
      'h........................h',
      'h........................h',
      'h........................h',
      'h=================/======h',
      'h........................h',
      'h........................h',
    ],
    ground: [
      '..........................', '..........................', '..........................', '..........................',
      'pqppqpppqppp' + 'ss' + 'pppqppqpppqp',
      'ppqpppqppqpppqppqpppqppqpp',
      'qpppqppqpppqppqpppqppqpppq',
      'nnnnnnnnnnnnnnnnnnnnnnnnnn',
      'rrrRrrrrrrrRrrrrrorrrrRrrr',
      'rRrrrrrorrrrrrRrrrrrrrRrrr',
      'rrrrrRrrrrrrrrrrRrrrrrrrrr',
      'uuuuuuuuuuuuuuuuuuuuuuuuuu',
      'pqpppqppqpppqppqpppqppqppp',
      '..........................',
      'xXxxxXxxxXxxxxXxxxXxxxXxxx',
      'xxXxxxxXxxxXxxxxXxxxxXxxXx',
    ],
  },
  solid: [
    '..........................', '..........................', '..........................', '..........................',
    '..........................', '..........................', '..........................', '..........................',
    '..........................', '..........................', '..........................', '..........................',
    '..........................', '..........................',
    '##########################', '##########################',
  ],
  spawns: { start: [40, 104, 'right'], door: [208, 78, 'down'] },
  warps: [
    { x: 12, y: 3, w: 2, h: 1, to: 'hall', at: 'entry', need: 'up', sfx: ['doorGlass'] },
  ],
  props: [
    posterProp('poster_a', 252, 4, G.TEXT.streetPoster),
    posterProp('poster_b', 60, 4, G.TEXT.streetPoster),
    { id: 'lamp_a', spr: 'lamp', x: 100, y: 64, foot: [3, 42, 5, 4] },
    { id: 'lamp_b', spr: 'lamp', x: 324, y: 64, foot: [3, 42, 5, 4] },
    { id: 'hoarding', spr: 'pan_hoard', x: 88, y: 206, layer: 'wall', act: { fn: 'look', at: [0, 0, 40, 16] }, look: G.TEXT.ingsoc[0],
      overlay: function (ctx, x, y) {
        G.text(ctx, '영사', x + 20, y + 1, '#c23a2a', 'g11b', null, 'center');
        var ft = G.t % 4, acc = 0, fi = 0;
        for (var i = 0; i < G.FLAP_T.length; i++) { acc += G.FLAP_T[i]; if (ft < acc) { fi = i % 2; break; } }
        G.draw(ctx, 'pan_flap_' + fi, x + 9, y + 1);
      } },
    { id: 'rubble', spr: 'pan_rubble', x: 300, y: 218, layer: 'wall', act: { fn: 'look', at: [0, -8, 64, 20] }, look: G.TEXT.streetRubble[0] },
    { id: 'shores', spr: 'shores', x: 4, y: 160, foot: [0, 38, 28, 4], act: { fn: 'look', at: [0, 20, 28, 24] }, look: G.TEXT.streetShores },
  ],
  light: function () { return { ambient: '#e9e4da', lights: [] }; },
  enter: function () {},
  update: function () {
    // dust and torn paper whirled along the pavement by the wind
    var W = G.world;
    if (!this._t || G.t > this._t) {
      this._t = G.t + 2.2;
      var lane = [[0, 120], [0, 150], [0, 98]][Math.floor(G.t / 2.2) % 3];
      W.particles.push({ x: lane[0], y: lane[1], t: 0, life: 7, k: Math.floor(G.t) % 3,
        update: function (q, dt) { q.x += 70 * dt; q.y += Math.sin(q.t * 3) * 10 * dt; },
        draw: function (ctx, q, cx, cy) { G.draw(ctx, 'eddy_' + (Math.floor(G.t * 8 + q.k) % 3), q.x - cx, q.y - cy); } });
    }
  },
});

// ------------------------------------------------------------------ the hallway
G.defMap({
  id: 'hall', name: '승리 맨션 현관홀', w: 14, h: 10, amb: 'hall', floor: 'tile', void: '#0d0c12',
  tiles: {
    '#': 'wall_cap', 't': 'lb_wall_t', 'm': 'lb_wall_m', 'b': 'lb_wall_b', '|': 'st_rail',
    'L': 'lift_tl', 'R': 'lift_tr', 'l': 'lift_bl', 'r': 'lift_br', 'c': 'vm_door_bl', 'd': 'vm_door_br',
    'f': 'lb_floor', 'F': 'lb_floor_worn', 'U': 'st_up',
  },
  layers: {
    walls: [
      '#' + 'tttttttttt' + '..' + '#',
      '#' + 'mmmmmLRmm' + '|' + '..' + '#',
      '#' + 'bbbbblrbb' + '|' + '..' + '#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#............#',
      '#' + 'bbbbb' + 'cd' + 'bbbbb' + '#',
    ],
    ground: [
      '...........UU.', '...........UU.', '...........UU.',
      '.ffffffffffff.', '.fffffffffFff.', '.ffffFffffFff.', '.fffffFfffFff.', '.ffffffFFffff.', '.fffffFFFffff.',
      '..............',
    ],
  },
  spawns: { entry: [112, 140, 'up'], stairs: [192, 60, 'down'] },
  warps: [
    { x: 6, y: 9, w: 2, h: 1, to: 'street', at: 'door', need: 'down', sfx: ['doorGlass'],
      when: function () { return G.CH1 ? G.CH1.canGoOut() : true; }, deny: function () { if (G.CH1) G.CH1.denyOut(); } },
    { x: 11, y: 0, w: 2, h: 1, to: 'landing', at: 'fromBelow', need: 'up', before: function () { G.S.flags.floor = 1; } },
  ],
  props: [
    posterProp('poster', 20, 2, null),
    { id: 'lift', spr: null, x: 96, y: 16, w: 32, h: 32, act: { fn: 'lift', at: [0, 16, 32, 20] } },
    { id: 'notice', spr: 'notice', x: 134, y: 20, layer: 'wall', act: { fn: 'look', at: [0, 0, 14, 30] }, look: G.TEXT.liftNotice },
    { id: 'mat_a', spr: 'rag_rug', x: 92, y: 104, layer: 'floor' },
    { id: 'mat_b', spr: 'rag_rug', x: 26, y: 66, layer: 'floor' },
  ],
  light: function () {
    return { ambient: '#5a5862', lights: [
      { x: 112, y: 160, r: 80, color: 'rgba(235,230,215,0.75)' },
      { x: 192, y: 20, r: 50, color: 'rgba(200,200,205,0.45)' },
      { x: 60, y: 60, r: 60, color: 'rgba(140,138,140,0.4)' },
    ] };
  },
});
G.MAPS.hall.props[0].look = null;
G.MAPS.hall.props[0].act = { fn: 'hallPoster', at: [0, 20, 44, 36] };

// ------------------------------------------------------------------ the stair landings (floors 1–7)
G.defMap({
  id: 'landing', name: '승리 맨션 계단참', w: 12, h: 10, amb: 'stairs', floor: 'stone', void: '#0d0c12',
  tiles: {
    '#': 'wall_cap', 't': 'lb_wall_t', 'm': 'lb_wall_m', 'b': 'lb_wall_b', '|': 'st_rail',
    'D': 'apt_door_t', 'E': 'apt_door_b', 'l': 'lift_bl', 'r': 'lift_br',
    'f': 'lb_floor', 'F': 'lb_floor_worn', 'U': 'st_up', 'V': 'st_down',
  },
  layers: {
    walls: [
      '#' + '..' + 'tttttttt' + '#',
      '#' + '..' + '|' + 'mmmm' + 'D' + 'm' + 'D' + '#',
      '#' + '..' + '|' + 'bbbb' + 'E' + 'b' + 'E' + '#',
      '#..........#',
      '#..........#',
      '#..........#',
      '#..........#',
      '#' + '..' + '|' + '.......' + '#',
      '#' + '..' + '|' + '.......' + '#',
      '#' + '..' + 'bb' + 'lr' + 'bbbb' + '#',
    ],
    ground: [
      '.UU.........', '.UU.........', '.UU.........',
      '.ffffffffff.', '.fffFffffff.', '.ffffFfffFf.', '.fffffffFff.',
      '.VVfffffffff.'.slice(0, 12), '.VVffffffff.', '.VV.........',
    ],
  },
  spawns: { fromBelow: [32, 126, 'up'], fromAbove: [32, 58, 'down'], flatdoor: [168, 62, 'down'] },
  warps: [
    { x: 1, y: 0, w: 2, h: 1, need: 'up', go: function () { G.stairs(+1); } },
    { x: 1, y: 9, w: 2, h: 1, need: 'down', go: function () { G.stairs(-1); } },
    { x: 10, y: 2, w: 1, h: 1, to: 'flat', at: 'door', need: 'up', sfx: ['creak', { f: 150, dur: 0.5 }],
      when: function () { return G.S.flags.floor === 7; }, deny: function () {} },
  ],
  props: [
    posterProp('poster', 66, 2, G.TEXT.landingPoster),
    { id: 'plaque', spr: null, x: 52, y: 18, w: 12, h: 10, layer: 'wall',
      draw: function (ctx, x, y) { G.rect(ctx, x, y, 14, 11, '#2b2a35'); G.rect(ctx, x + 1, y + 1, 12, 9, '#8c8a93'); G.text(ctx, String(G.S.flags.floor || 1), x + 7, y, '#1b1a23', 'g9', null, 'center'); } },
    { id: 'door_a', spr: null, x: 128, y: 16, w: 16, h: 32, act: { fn: 'aptDoor', at: [0, 20, 16, 16] } },
    { id: 'door_b', spr: null, x: 160, y: 16, w: 16, h: 32, act: { fn: 'aptDoor', at: [0, 20, 16, 16] }, when: function () { return G.S.flags.floor !== 7; } },
    { id: 'lift', spr: null, x: 80, y: 144, w: 32, h: 16, act: { fn: 'lift', at: [0, -6, 32, 14] } },
    { id: 'mat', spr: 'rag_rug', x: 92, y: 72, layer: 'floor', when: function () { return [2, 3, 5].indexOf(G.S.flags.floor) >= 0; } },
  ],
  light: function () {
    return { ambient: '#55535e', lights: [
      { x: 32, y: 10, r: 60, color: 'rgba(225,225,230,0.65)' },
      { x: 110, y: 80, r: 80, color: 'rgba(150,148,150,0.45)' },
    ] };
  },
});

// one flight up or down; floor 1 leads down to the hallway.  Chapters may
// hook G.onLanding(floor, dir) to stage things on the way.
G.stairs = function (d) {
  var F = G.S.flags, f = (F.floor || 1) + d;
  if (f > 7) { if (!G._stairNote) { G._stairNote = true; G.run(function* () { yield G.narr('그의 집은 이 층이다.'); G._stairNote = false; }); } return; }
  if (f < 1) { G.warpTo('hall', 'stairs', {}); return; }
  G.warpTo('landing', d > 0 ? 'fromBelow' : 'fromAbove', {
    before: function () { F.floor = f; },
    after: function () { if (G.onLanding) G.onLanding(f, d); },
  });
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

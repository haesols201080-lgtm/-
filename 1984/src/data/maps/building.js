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
// One continuous stretch of street.  Victory Mansions stands among rotting
// nineteenth-century houses; a bombed gap held apart by flying shores; a
// cleared patch with wooden huts; across the road, a bomb site behind a
// hoarding.  The road runs on past both ends of the map.
function wh(id, x, y, f) { return { id: id, spr: 'willow', x: x, y: y, flip: !!f, layer: 'sort', sort: 19 }; }
G.defMap({
  id: 'street', name: '승리 맨션 앞', w: 60, h: 26, amb: 'street', floor: 'pave', void: '#3e3d4a',
  tiles: {
    'A': 'sb_wall_a', 'a': 'sb_wall_b', 'P': 'sb_plinth', 'w': 'sb_win_t', 'v': 'sb_win_b',
    'k': 'sb_winc_t', 'K': 'sb_winc_b', 'D': 'sb_door_t', 'd': 'sb_door_b', '|': 'sb_pipe',
    'R': 'rf_slate', 'r': 'rf_slate_b', 'I': 'rf_iron', 'E': 'rf_eave', 'e': 'rf_eave_iron',
    'W': 'vm_wall', 'N': 'vm_win', 'C': 'vm_win_card', 'B': 'vm_base',
    '1': 'vm_door_tl', '2': 'vm_door_tr', '3': 'vm_door_bl', '4': 'vm_door_br',
    'H': 'hd_top', 'h': 'hd_bot', 'j': 'hd_gap_t', 'J': 'hd_gap_b', 'g': 'gw_wall', 'G': 'gw_lean', 'x': 'gw_end',
    'c': 'bs_dirt_b', 'p': 'pave_a', 'q': 'pave_b', 'S': 'vm_step', 'n': 'kerb_n', 'u': 'kerb_s',
    'o': 'road_a', 'O': 'road_b', '0': 'road_hole', 'b': 'bs_dirt', 'y': 'rub_a', 'Y': 'rub_b',
  },
  layers: {
    //       House A   gap  House B Victory Mansions alley  huts patch  House D
    walls: [
      'RRRRrRRRRR' + '.....' + 'IRIII' + 'WNWNWCWNWNWNWCWN' + '...' + '............' + 'IIRRRRRII',
      'RRRRRRRRrR' + '.....' + 'IIIRI' + 'WWWWWWWWWWWWWWWW' + '...' + 'gGggggxgGggg' + 'IIRRrRRII',
      'EEEEEEEEEE' + '.....' + 'eeeee' + 'WNWNWNWNWNWCWNWN' + '...' + '............' + 'eeEEEEEee',
      'AwAAwAAwA|' + '.....' + 'AkAkA' + 'WWWWWWWWWWWWWWWW' + 'gGx' + '............' + 'AkAAwAAw|',
      'AvAAvAAvA|' + '.....' + 'AKAKA' + 'WCWNWNWNWNWNWNWN' + '...' + '............' + 'AKAAvAAv|',
      'AAaAwAAwA|' + '.....' + 'AAAwA' + 'WWWWWWWWWWWWWWWW' + '...' + '............' + 'AwAAAaAA|',
      'ADAAvAAvA|' + '.....' + 'ADAvA' + 'WNWNWNW12NWNWNWW' + '...' + '............' + 'AvAADAAw|',
      'PdPPPPPPPP' + '.....' + 'PdPPP' + 'BBBBBBB34BBBBBBB' + '...' + '............' + 'PPPPdPPv|',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      'HHHHHHHHHHHHHHjHHHHHHHjHHH' + 'gggGggx...gGgggggGgggx..ggGggggGgg',
      'hhhhhhhhhhhhhhJhhhhhhhJhhh' + '..................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
      '............................................................',
    ],
    ground: [
      'bbcbbbbbbb' + 'bbbbb' + 'bbbbb' + 'bcbbbbbbbbbbcbbb' + 'bbb' + 'bbbbcbbbbbbb' + 'cbbbbbbbb',
      'bbbbbbcbbb' + 'bbcbb' + 'bbbbb' + 'bbbbbcbbbbbbbbbb' + 'bcb' + 'bbbbbbbbcbbb' + 'bbbbcbbbb',
      'bbbbbbbbbb' + 'bbbbb' + 'bbcbb' + 'bbbbbbbbbcbbbbbb' + 'bbb' + 'bcbbbbbbbbbb' + 'bbbbbbbbc',
      'bbbcbbbbbb' + 'bbbbb' + 'bbbbb' + 'bbcbbbbbbbbbbcbb' + 'bbb' + 'bbbbbcbbbbbb' + 'bcbbbbbbb',
      'bbbbbbbcbb' + 'bbbcb' + 'bbbbb' + 'bbbbbbcbbbbbbbbb' + 'bbc' + 'bbbbbbbbbcbb' + 'bbbbbcbbb',
      'cbbbbbbbbb' + 'bbbbb' + 'bbbcb' + 'bbbbbbbbbbcbbbbb' + 'bbb' + 'bbcbbbbbbbbb' + 'bbbbbbbbb',
      'bbbbcbbbbb' + 'bbbbb' + 'bbbbb' + 'bbbcbbbbbbbbbbcb' + 'bbb' + 'bbbbbbcbbbbb' + 'bbcbbbbbb',
      'bbbbbbbbcb' + 'bbbbc' + 'cbbbb' + 'bbbbbbbcbbbbbbbb' + 'bbb' + 'bbbbbbbbbbbb' + 'bbbbbbcbb',
      'pqppqpppqp' + 'ppqpp' + 'qppqp' + 'pppqpppSSppqpppq' + 'ppq' + 'ppqpppqppqpp' + 'qppqpppqp',
      'ppqpppqppqpppqppqpppqppqppqpppqppqpppqppqpppqppqpppqppqpppqp',
      'qpppqppqpppqppqpppqppqpppqpppqppqpppqppqpppqppqpppqppqpppqpp',
      'nnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnn',
      'oooOooooooooOooooooooooo0oooooooOooooooooooooOooooooooooOooo',
      'oOooooooo0ooooooOoooooooooooooOooooooooooooOoooooo0ooooooooo',
      'ooooooOoooooooooooooOoooooooooooooooOoooooooooooooooooOooooo',
      'uuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuuu',
      'pqpppqppqpppqppqpppqppqpppqppqpppqppqpppqppqpppqppqpppqppqpp',
      'ppqpppqppqpppqppqpppqppqppqpppqppqpppqppqpppqppqpppqppqpppqp',
      'pppqppqpppqppqbppqppqpbpqppqpppqppqpppqppqpppqppqpppqppqpppq',
      'bcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbb',
      'bbbbbccbbbbbbbbbcbbbbbbbbbbbbbbbbbbbcbcbbbbbbbbbbcbbbbcbbbbb',
      'bbbbbbbbbbbbbbbbbbbbcbbbbbbbbbbbbbbbbbbbbbcbbbbbbbbbbcbbbbbb',
      'bbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbb',
      'bbbbbbcbbbbbbbbbbbbbbbbbcbbbcbbbbbbbbbbcbbcbbbbbbbcbbbbbbbbb',
      'bbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbb',
      'bbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbbbbbcbbbbbbcbbbcbbbbbbbbbbcb',
    ],
  },
  solid: [
    '##########' + '#####' + '#####' + '################' + '###' + '############' + '#########',
    '##########' + '#####' + '#####' + '################' + '###' + '############' + '#########',
    '##########' + '#####' + '#####' + '################' + '###' + '............' + '#########',
    '##########' + '#####' + '#####' + '################' + '###' + '............' + '#########',
    '##########' + '#####' + '#####' + '################' + '...' + '............' + '#########',
    '##########' + '#####' + '#####' + '################' + '...' + '............' + '#########',
    '##########' + '#####' + '#####' + '################' + '...' + '............' + '#########',
    '##########' + '#####' + '#####' + '#######oo#######' + '...' + '............' + '#########',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '............................................................',
    '############################################################',
    '############################################################',
    '############################################################',
    '############################################################',
    '############################################################',
    '############################################################',
    '############################################################',
    '############################################################',
  ],
  spawns: { start: [300, 152, 'right'], door: [440, 142, 'down'] },
  warps: [
    { x: 27, y: 7, w: 2, h: 1, to: 'hall', at: 'entry', need: 'up', sfx: ['doorGlass'] },
    { x: 0, y: 8, w: 1, h: 10, need: 'left', when: function () { return false; }, deny: function () { G.CH1 && G.CH1.denyStreet ? G.CH1.denyStreet() : null; } },
    { x: 59, y: 8, w: 1, h: 10, need: 'right', when: function () { return false; }, deny: function () { G.CH1 && G.CH1.denyStreet ? G.CH1.denyStreet() : null; } },
  ],
  props: [
    // chimneys and the posters "at every commanding corner"
    { id: 'chim_a', spr: 'chimney', x: 40, y: -3, layer: 'wall' },
    { id: 'chim_b', spr: 'chimney', x: 120, y: -1, layer: 'wall' },
    { id: 'chim_d', spr: 'chimney', x: 872, y: -2, layer: 'wall' },
    posterProp('poster_a', 346, 22, G.TEXT.streetPoster),
    posterProp('poster_b', 868, 50, G.TEXT.streetPoster),
    // the bombed gap between House A and House B
    { id: 'backwall', spr: 'bs_backwall', x: 160, y: 0, layer: 'wall', act: { fn: 'look', at: [8, 40, 64, 30] }, look: G.TEXT.streetRubble[0] },
    { id: 'gap_bed', spr: 'rb_bed', x: 196, y: 58, layer: 'sort' },
    { id: 'gap_heap', spr: 'rb_heap', x: 164, y: 70, layer: 'sort' },
    { id: 'gap_heap2', spr: 'rb_heap', x: 200, y: 96, flip: true, layer: 'sort' },
    { id: 'gap_stack', spr: 'rb_stack', x: 216, y: 74, layer: 'sort' },
    wh('w1', 168, 98), wh('w2', 226, 58, true), wh('w3', 186, 84),
    { id: 'shore', spr: 'flyshore', x: 160, y: 8, layer: 'sort', sort: 120, act: { fn: 'look', at: [10, 60, 60, 60] }, look: G.TEXT.streetShores },
    // the cleared patch: huts like chicken-houses
    { id: 'hut_a', spr: 'hut', x: 632, y: 34, foot: [2, 30, 44, 8], act: { fn: 'look', at: [8, 34, 32, 12] }, look: G.TEXT.streetHuts },
    { id: 'hut_b', spr: 'hut', x: 712, y: 56, flip: true, foot: [2, 30, 44, 8] },
    wh('w4', 690, 90), wh('w5', 778, 40, true), wh('w6', 600, 104),
    { id: 'patch_stack', spr: 'rb_stack', x: 760, y: 104, foot: [0, 4, 19, 8] },
    // old posters pasted at street level, peeling
    { id: 'wp_a', spr: 'wposter', x: 72, y: 94, layer: 'wall' },
    { id: 'wp_b', spr: 'wposter', x: 288, y: 92, layer: 'wall' },
    { id: 'wp_c', spr: 'wposter', x: 930, y: 96, layer: 'wall' },
    // street furniture
    { id: 'lamp_a', spr: 'lamp', x: 108, y: 98, foot: [3, 42, 5, 4] },
    { id: 'lamp_b', spr: 'lamp', x: 532, y: 98, foot: [3, 42, 5, 4] },
    { id: 'lamp_c', spr: 'lamp', x: 300, y: 222, foot: [3, 42, 5, 4] },
    { id: 'lamp_d', spr: 'lamp', x: 760, y: 222, foot: [3, 42, 5, 4] },
    // the hoarding round the bomb site, a poster torn at one corner
    { id: 'hoarding', spr: 'pan_hoard', x: 132, y: 294, layer: 'wall', act: { fn: 'look', at: [0, -12, 40, 16] }, look: G.TEXT.ingsoc[0],
      overlay: function (ctx, x, y) {
        G.text(ctx, '영사', x + 20, y + 1, '#c23a2a', 'g11b', null, 'center');
        var ft = G.t % 4, acc = 0, fi = 0;
        for (var i = 0; i < G.FLAP_T.length; i++) { acc += G.FLAP_T[i]; if (ft < acc) { fi = i % 2; break; } }
        G.draw(ctx, 'pan_flap_' + fi, x + 9, y + 1);
      } },
    // the bomb site behind it
    { id: 's_heap1', spr: 'rb_heap', x: 40, y: 330, layer: 'sort' },
    { id: 's_heap2', spr: 'rb_heap', x: 330, y: 340, flip: true, layer: 'sort' },
    { id: 's_heap3', spr: 'rb_heap', x: 610, y: 324, layer: 'sort' },
    { id: 's_heap4', spr: 'rb_heap', x: 840, y: 348, flip: true, layer: 'sort' },
    { id: 's_bed', spr: 'rb_bed', x: 470, y: 352, layer: 'sort' },
    { id: 's_stack', spr: 'rb_stack', x: 220, y: 356, layer: 'sort' },
    wh('w7', 20, 322), wh('w8', 92, 344, true), wh('w9', 300, 330), wh('w10', 420, 318, true),
    wh('w11', 560, 346), wh('w12', 700, 320, true), wh('w13', 900, 326), wh('w14', 470, 316),
  ],
  light: function () { return { ambient: '#e9e4da', lights: [] }; },
  enter: function () {},
  update: function () {
    // dust and torn paper whirled along the pavement by the wind
    var W = G.world;
    if (!this._t || G.t > this._t) {
      this._t = G.t + 1.6;
      var cx = W.cam.x, lane = [150, 176, 214, 266, 120][Math.floor(G.t / 1.6) % 5];
      W.particles.push({ x: cx - 20, y: lane, t: 0, life: 9, k: Math.floor(G.t) % 3,
        update: function (q, dt) { q.x += 70 * dt; q.y += Math.sin(q.t * 3) * 10 * dt; },
        draw: function (ctx, q, cx, cy) { G.draw(ctx, 'eddy_' + (Math.floor(G.t * 8 + q.k) % 3), q.x - cx, q.y - cy); } });
    }
    // smoke from the huts' stove-pipes
    if (!this._s || G.t > this._s) {
      this._s = G.t + 0.7;
      [[669, 36], [714, 58]].forEach(function (o, i) {
        W.particles.push({ x: o[0], y: o[1], t: 0, life: 2.6, k: i,
          update: function (q, dt) { q.y -= 9 * dt; q.x += 7 * dt; },
          draw: function (ctx, q, cx, cy) { var a = Math.max(0, 0.5 - q.t / 5.2); ctx.globalAlpha = a; G.rect(ctx, Math.round(q.x - cx), Math.round(q.y - cy), 2 + Math.floor(q.t), 2 + Math.floor(q.t), '#8c8a93'); ctx.globalAlpha = 1; } });
      });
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
    { x: 10, y: 3, w: 1, h: 1, to: 'flat', at: 'door', need: 'up', sfx: ['creak', { f: 150, dur: 0.5 }],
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

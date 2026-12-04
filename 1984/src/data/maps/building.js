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
    'c': 'bs_dirt_b', 'S': 'vm_step', 'b': 'bs_dirt', 'y': 'rub_a', 'Y': 'rub_b',
    // York stone flags in courses: cool grey and buff slabs (start, middle,
    // end, short), cracked and stained ones, coal-hole covers
    '[': 'yf_c_s', '=': 'yf_c_m', ']': 'yf_c_e', '#': 'yf_c_se', '%': 'yf_c_k', '~': 'yf_c_st', '*': 'yf_coal',
    '(': 'yf_w_s', '-': 'yf_w_m', ')': 'yf_w_e', '@': 'yf_w_se', '&': 'yf_w_k',
    // granite kerbs and setts gutters with drains; worn tarmac, tar patches,
    // sealed cracks, setts showing through, a manhole, potholes
    'n': 'kb_n', 'm': 'kb_n_drain', 'u': 'kb_s', 'U': 'kb_s_drain',
    'o': 'rd_a', 'O': 'rd_seam', 't': 'rd_patch', 'T': 'rd_setts', 'M': 'rd_mh', '0': 'road_hole',
    // house windows with the war's blast tape still on the glass
    'Q': 'sb_win_t_tape', 'L': 'sb_win_b_tape',
  },
  layers: {
    //       House A   gap  House B Victory Mansions alley  huts patch  House D
    walls: [
      'RRRRrRRRRR' + '.....' + 'IRIII' + 'WNWNWCWNWNWNWCWN' + '...' + '............' + 'IIRRRRRII',
      'RRRRRRRRrR' + '.....' + 'IIIRI' + 'WWWWWWWWWWWWWWWW' + '...' + 'gGggggxgGggg' + 'IIRRrRRII',
      'EEEEEEEEEE' + '.....' + 'eeeee' + 'WNWNWNWNWNWCWNWN' + '...' + '............' + 'eeEEEEEee',
      'AwAAQAAwA|' + '.....' + 'AkAkA' + 'WWWWWWWWWWWWWWWW' + 'gGx' + '............' + 'AkAAwAAQ|',
      'AvAALAAvA|' + '.....' + 'AKAKA' + 'WCWNWNWNWNWNWNWN' + '...' + '............' + 'AKAAvAAL|',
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
      '[=]*[]#[=](-)[][]*()[==](-)SS(-)[=]#[%](-)(--)[=]#@[]*[=]*[]',
      '=]#(-)[==](--)[]@[=]#(&)[==][%]#(-)[][=](-)[~]#(--)[][][=]()',
      '[=](--)[%]#(-)[=]@[==](-)[][~](--)#[=](&)[][==]@(-)[%]#(-)()',
      'nnnnnnmnnnnnnnnnnnnnnnnnnmnnnnnnnnnnnnnnnnnnnmnnnnnnnnnnnnnn',
      'oooOooooooootooooooooooooo0oooooMoooooooooooooOooooooooooToo',
      'oOoooooooo0ooooooOoooooTTooooooooooooooooooOoooooooo0oootooo',
      'ooooootooooooooooooooOooooooooooooooOoooooooooooooooooooOooo',
      'uuuuuuuuuuUuuuuuuuuuuuuuuuuuuuuuuUuuuuuuuuuuuuuuuuuuUuuuuuuu',
      '(-)[==]#(--)[][%](-)[=]@[==](-)#[][=](&)[==]#(-)[][=](--)[=]',
      '=](-)[=]#[~](--)[][=](-)#[==][%](-)[]@[=](--)[]#(-)[=][](-)#',
      '[=](-)[==](--)b[][=]()b#[==](-)[=](--)[][=]#(-)[][=]()(-)[=]',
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
    { x: 27, y: 7, w: 2, h: 1, to: 'hall', at: 'entry', need: 'up', sfx: ['doorGlass'], door: 'vmdoor', destDoor: 'vmdoor_in', shut: ['doorGlass', { v: 0.6 }] },
    { x: 0, y: 8, w: 1, h: 10, need: 'left', when: function () { return false; }, deny: function () { G.CH1 && G.CH1.denyStreet ? G.CH1.denyStreet() : null; } },
    { x: 59, y: 8, w: 1, h: 10, need: 'right', when: function () { return false; }, deny: function () { G.CH1 && G.CH1.denyStreet ? G.CH1.denyStreet() : null; } },
  ],
  props: [
    G.doorProp('vmdoor', 27 * 16, 6 * 16, 'vmd_'),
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
    { id: 'hut_a', spr: 'hut', x: 632, y: 34, foot: [2, 30, 44, 8], act: { fn: 'look', at: [8, 34, 32, 12] }, look: G.TEXT.streetHuts,
      overlay: function (ctx, x, y) { if (G.t - G.STREET.hutT < 1.1) { G.rect(ctx, x + 11, y + 20, 7, 16, '#1b1a23'); G.rect(ctx, x + 9, y + 20, 2, 16, '#714d2f'); } } },
    { id: 'hut_b', spr: 'hut', x: 712, y: 56, flip: true, foot: [2, 30, 44, 8] },
    wh('w4', 690, 90), wh('w5', 778, 40, true), wh('w6', 600, 104),
    { id: 'patch_stack', spr: 'rb_stack', x: 760, y: 104, foot: [0, 4, 19, 8] },
    // old posters pasted at street level, peeling
    { id: 'wp_a', spr: 'wposter', x: 72, y: 94, layer: 'wall' },
    { id: 'wp_b', spr: 'wposter', x: 288, y: 92, layer: 'wall' },
    { id: 'wp_c', spr: 'wposter', x: 930, y: 96, layer: 'wall' },
    // street furniture of the time [보충]: cast-iron gas lamps (the white
    // bands painted round their bases for the blackout never scrubbed off),
    // a pillar box at the kerb, the air-raid shelter board, litter
    { id: 'lamp_a', spr: 'gaslamp', x: 105, y: 92, foot: [4, 47, 8, 4], act: { fn: 'look', at: [2, 36, 12, 16] },
      look: '가스등. 기둥 밑동에 등화관제 때 칠한 흰 띠가 아직 남아 있다.' },
    { id: 'lamp_b', spr: 'gaslamp', x: 529, y: 92, foot: [4, 47, 8, 4] },
    { id: 'lamp_c', spr: 'gaslamp', x: 297, y: 216, foot: [4, 47, 8, 4] },
    { id: 'lamp_d', spr: 'gaslamp', x: 757, y: 216, foot: [4, 47, 8, 4] },
    { id: 'pillarbox', spr: 'pillarbox', x: 262, y: 148, foot: [1, 20, 10, 4], act: { fn: 'look', at: [0, 4, 12, 20] },
      look: '빨간 원통형 우체통. 페인트가 바래 벽돌색이 되었다. 수거 시각을 적은 판은 비어 있다.' },
    { id: 'shelter', spr: 'shelter_sign', x: 538, y: 112, layer: 'top', act: { fn: 'look', at: [-8, 20, 42, 30] },
      look: '가스등 기둥에 볼트로 박힌 공습 대피소 표지. 화살표는 길 동쪽 끝을 가리킨다.',
      overlay: function (ctx, x, y) { G.text(ctx, '대피소', x + 17, y, '#1b1a23', 'g9', null, 'center'); } },
    { id: 'litter1', spr: 'litter_paper', x: 150, y: 168, layer: 'floor' },
    { id: 'litter2', spr: 'litter_butt', x: 384, y: 172, layer: 'floor' },
    { id: 'litter3', spr: 'litter_paper', x: 566, y: 252, layer: 'floor', flip: true },
    { id: 'litter4', spr: 'litter_butt', x: 650, y: 166, layer: 'floor' },
    { id: 'litter5', spr: 'litter_paper', x: 470, y: 186, layer: 'floor' },
    // the proles' life by the huts: a costermonger's barrow left in the alley
    // mouth, washing on a line flapping in the wind
    { id: 'barrow', spr: 'barrow', x: 582, y: 104, foot: [4, 9, 26, 4], act: { fn: 'look', at: [0, 0, 32, 20] },
      look: '프롤 행상의 손수레. 양배추 몇 통과 감자 자루 하나가 실려 있다.' },
    { id: 'washline', spr: 'washline_0', x: 768, y: 26, layer: 'wall',
      frame: function () { return 'washline_' + (Math.floor(G.t * 2.2 + Math.sin(G.t * 0.7)) % 2 ? 1 : 0); } },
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
    // the patrol, on its minutes
    var m = G.S.clock.min;
    G.STREET.HELI.forEach(function (h, i) { if (m >= Math.floor(h) && m < h + 2 && !G.STREET.heliSeen[i] && (G.S.clock.min + (G.clock.acc || 0)) >= h) { G.STREET.heliSeen[i] = true; G.STREET.flyOver(); } });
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
      [[669, 36], [714, 58], [47, -2], [127, 0], [879, -1]].forEach(function (o, i) {
        W.particles.push({ x: o[0], y: o[1], t: 0, life: 2.6, k: i,
          update: function (q, dt) { q.y -= 9 * dt; q.x += 7 * dt; },
          draw: function (ctx, q, cx, cy) { var a = Math.max(0, 0.5 - q.t / 5.2); ctx.globalAlpha = a; G.rect(ctx, Math.round(q.x - cx), Math.round(q.y - cy), 2 + Math.floor(q.t), 2 + Math.floor(q.t), '#8c8a93'); ctx.globalAlpha = 1; } });
      });
    }
  },
});

// ------------------------------------------------------------------ street life [보충]
// The hut door opening for the woman who lives there, and the police
// patrol helicopter skimming over the roofs at set minutes of the afternoon
// (from the window Winston sees it "snooping into people's windows"; down
// in the street it passes overhead, its shadow running along the road).
G.STREET = {
  hutT: -9,
  hutDoor: function () { G.STREET.hutT = G.t; G.audio.play('creak', { f: 190, dur: 0.4, v: 0.45 }); },
  HELI: [13 * 60 + 0.7, 13 * 60 + 6, 13 * 60 + 13, 13 * 60 + 21, 13 * 60 + 30, 13 * 60 + 41, 13 * 60 + 52],
  heliSeen: {},
  flyOver: function () {
    var W = G.world, M = W.map, y0 = 214, x0 = M.pw + 60, x1 = -80, dur = 6.5;
    G.audio.play('helicopter', { dur: dur + 1, v: 0.9 });
    W.particles.push({ x: x0, y: y0, t: 0, life: dur,
      update: function (q) { q.x = G.lerp(x0, x1, q.t / dur); q.y = y0 - Math.sin(q.t / dur * Math.PI) * 10; },
      draw: function (ctx, q, cx, cy) {
        // the shadow runs along the road; the machine itself is up at roof height
        ctx.globalAlpha = 0.85; G.draw(ctx, 'heli_sh', Math.round(q.x - cx) - 12, Math.round(q.y - cy) + 8); ctx.globalAlpha = 1;
        G.draw(ctx, 'heli_s_' + (Math.floor(G.t * 18) % 2), Math.round(q.x - cx) - 16 - 40, Math.round(q.y - cy) - 196);
      } });
  },
};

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
      else P.push({ id: 'cl' + f + '_' + i, spr: c[0], x: x, y: (R + 3) * T + 2 - (c[0] === 'bucket' ? 0 : 6), foot: { bucket: [1, 7, 8, 3], pram: [1, 14, 17, 5], badchair: [1, 14, 10, 5] }[c[0]] });
    });
    if ([2, 3, 5, 7].indexOf(f) >= 0) P.push({ id: 'mat' + f, spr: 'rag_rug', x: [0, 0, 92, 164, 0, 340, 0, 172][f], y: (R + 4) * T + 4, layer: 'floor' });
  }
  var H = SW.HALL;
  var hp = posterProp('hallposter', 2 * T + 6, H * T + 1, null); hp.act = { fn: 'hallPoster', at: [0, 20, 44, 36] };
  P.push(hp);
  P.push(G.doorProp('vmdoor_in', 14 * T, (SW.walls.length - 1) * T, 'vmdi_'));
  P.push(G.doorProp('homedoor', SW.HOME * T, T, 'aptd_'));
  P.push({ id: 'lift0', spr: null, x: 14 * T, y: (H + 1) * T, w: 32, h: 32, act: { fn: 'lift', at: [0, 20, 32, 16] } });
  P.push({ id: 'notice', spr: 'notice', x: 16 * T + 4, y: (H + 1) * T + 2, layer: 'wall' });
  P.push({ id: 'mat_a', spr: 'rag_rug', x: 14 * T - 4, y: (H + 7) * T + 2, layer: 'floor' });
  P.push({ id: 'mat_b', spr: 'rag_rug', x: 5 * T, y: (H + 4) * T, layer: 'floor' });
  return P;
}

G.defMap({
  id: 'hall', name: '승리 맨션', w: G.SW.W, h: G.SW.walls.length, amb: 'hall', floor: 'tile', void: '#0d0c12',
  tiles: {
    '#': 'wall_cap', 't': 'lb_wall_t', 'm': 'lb_wall_m', 'b': 'lb_wall_b', 'Q': 'lb_win_t', 'q': 'lb_win_m',
    'L': 'lift_tl', 'R': 'lift_tr', 'l': 'lift_bl', 'r': 'lift_br', 'c': 'vm_door_bl', 'd': 'vm_door_br',
    'D': 'apt_door_t', 'E': 'apt_door_b',
    'f': 'lb_floor', 'F': 'lb_floor_worn', 'S': 'st_l', 's': 'st_r',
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

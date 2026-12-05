// Winston's flat — Victory Mansions, 7th floor.
// Plan (west→east): tiny kitchen | living room (alcove + chimney breast with
// the telescreen, window in the south wall) | hall with the front door |
// bedroom.  Entering from the hall and turning west into the living room,
// the telescreen is on the right-hand (north) wall, opposite the window,
// exactly as the novel places it; the alcove left of it is out of its sight.
'use strict';
G.defMap({
  id: 'flat', name: '승리 맨션 7층 · 윈스턴의 집', w: 27, h: 12, amb: 'flat', floor: 'wood',
  surfaces: { l: 'lino' },
  tiles: {
    '#': 'wall_cap', '_': 'wall_cap_s',
    '1': 'lrt@12x1', '2': 'lrm@12x1', '3': 'lrb@12x1', '4': 'lrm@12x1', '5': 'lrb@12x1',
    'a': 'kwt@12x1', 'b': 'kwm@12x1', 'c': 'kwb@12x1', 't': 'kt_tiles',
    'h': 'hwt@12x1', 'i': 'hwm@12x1', 'j': 'hwb@12x1',
    'p': 'bdt@12x1', 'q': 'bdm@12x1', 'r': 'bdb@12x1',
    '[': 'wnb_l', '=': 'wnb_m', ']': 'wnb_r', '(': 'door_bot_l', ')': 'door_bot_r',
    'f': 'fbx@6x4', 'g': 'fbx@6x4', 'w': 'fbx@6x4', 'L': 'lnx@4x4', 'M': 'lnx@4x4',
    'F': ['fbx@6x4', 'sh_n'], 'G': ['fbx@6x4', 'sh_n'], 'K': ['lnx@4x4', 'sh_n'], 'P': ['fbx@6x4', 'sh_w'],
    'S': ['fbx@6x4', 'sh_nw'], 'V': ['lnx@4x4', 'sh_w'], 'X': ['lnx@4x4', 'sh_nw'],
  },
  layers: {
    walls: [
      '#___#____########__#______#',
      '#aaa#1111########hh#pppppp#',
      '#ttb#2422_______#ii#qqqqqq#',
      '#ccc#33531111111#jj#rrrrrr#',
      '#...#....2222222#..#......#',
      '#...#....3335333#.........#',
      '#...#...........#.........#',
      '#...#..............#......#',
      '#..................#......#',
      '#...............#..#......#',
      '#...#...........#..#......#',
      '##########[=]####()###[]###',
    ],
    ground: [
      '...........................',
      '...........................',
      '...........................',
      '...........................',
      '.XKK.SFGF........SF.SFGFFG.',
      '.VLM.Pfgf........Pgffgfffg.',
      '.VML.PgfgFGFGFGF.Pffgfgffg.',
      '.VLL.Pfgwfgffgfgwwf.Pfgfgf.',
      '.VLMLwwfwwgwwfwwwwf.Pgfgfg.',
      '.VMLLPfgfgwfgfgf.Pg.Pfgfgf.',
      '.VLM.Pgfgfgfgfgf.Pf.Pgfgfg.',
      '...........................',
    ],
  },
  solid: [
    '...........................', '...........................', '...........................', '...........................',
    '...........................', '...........................', '...........................', '...........................',
    '...........................', '...........................', '...........................',
    '.................oo........',
  ],
  surface: [
    '', '', '', '', '.llll', '.llll', '.llll', '.llll', '.lllll', '.lllll', '.llll', '',
  ],
  spawns: {
    door: [18 * 16, 10 * 16 + 12, 'up'],
    alcove: [102, 90, 'up'],
  },
  warps: [
    { x: 17, y: 11, w: 2, h: 1, to: 'hall', at: 'flatdoor', need: 'down', sfx: ['creak', { f: 150, dur: 0.5 }], door: 'flatdoor', destDoor: 'homedoor',
      before: function () { G.S.flags.floor = 7; },
      when: function () { return G.canLeaveFlat ? G.canLeaveFlat() : true; },
      deny: function () { if (G.CH1) G.CH1.denyLeaveFlat(); } },
  ],
  props: [
    G.doorProp('flatdoor', 17 * 16, 11 * 16 - 10, 'fd_'),
    // ---- living room
    { id: 'telescreen', spr: 'telescreen', x: 176, y: 52, layer: 'wall',
      act: { fn: 'telescreen', at: [0, 0, 40, 50], my: -10 },
      overlay: function (ctx, x, y) { G.drawBroadcast(ctx, x + 3, y + 3, 'main'); } },
    { id: 'alcove_table', spr: 'alcove_table', x: 86, y: 54, shadow: ['sh_prop_l', -2, 21], foot: [1, 14, 28, 9],
      frame: function (st) { return st.open ? 'alcove_table_open' : 'alcove_table'; },
      overlay: function (ctx, x, y, st) { G.drawTableTop(ctx, x, y, st); },
      act: { fn: 'alcove_table', at: [0, 10, 30, 16] }, state: { open: false, items: ['penholder', 'nib', 'ink', 'diary'] } },
    { id: 'chair', spr: 'chair_back', x: 94, y: 68, shadow: ['sh_prop_s', 0, 21], foot: [3, 19, 10, 5], sort: 24,
      act: { fn: 'alcove_chair', at: [0, 10, 16, 16] } },
    { id: 'armchair', spr: 'armchair', x: 206, y: 112, shadow: ['sh_prop_m', -1, 20], foot: [1, 17, 22, 9], act: { fn: 'look', at: [0, 4, 24, 22] },
      look: '푹 꺼진 안락의자. 덧댄 자리를 다시 덧댔다. 앉아 본 지도 오래다.' },
    { id: 'rug', spr: 'rag_rug', x: 132, y: 118, layer: 'floor' },
    { id: 'side_table', spr: 'side_table', x: 233, y: 116, foot: [1, 10, 12, 7], shadow: ['sh_prop_s', -1, 13],
      act: { fn: 'look', at: [0, 0, 14, 16] }, look: '작은 곁탁자. 양철 재떨이에 꽁초 두 개가 눌려 있다.' },
    { id: 'papers', spr: 'papers', x: 186, y: 140, layer: 'floor', act: { fn: 'look', at: [0, 0, 16, 9] },
      look: '접힌 묵은 신문 더미. 빛이 바래 누렇다.' },
    { id: 'wastebasket', spr: 'wastebasket', x: 124, y: 70, foot: [1, 8, 8, 4], shadow: ['shadow_actor', -2, 8],
      act: { fn: 'look', at: [0, 0, 10, 12] }, look: '양철 휴지통. 구겨진 종이 몇 장이 들어 있다.' },
    { id: 'bulb', spr: 'bulb', x: 164, y: 88, layer: 'top' },
    { id: 'window', spr: null, x: 160, y: 176, w: 48, h: 16, act: { fn: 'window', at: [0, 0, 48, 16], my: -8 } },
    // ---- kitchen
    { id: 'sink', spr: 'sink', x: 17, y: 50, foot: [1, 15, 28, 8] },
    { id: 'gasring', spr: 'gasring', x: 46, y: 52, foot: [1, 12, 16, 9], act: { fn: 'look', at: [0, 2, 18, 20] },
      look: '가스풍로 두 구. 그 위 동전 계량기의 바늘은 거의 바닥에 붙어 있다. 끓일 것도 없다.' },
    { id: 'shelf', spr: 'wall_shelf', x: 16, y: 22, layer: 'wall',
      overlay: function (ctx, x, y, st) { G.drawShelfItems(ctx, x, y, st); },
      act: { fn: 'kitchen_shelf', at: [0, 4, 32, 40], pri: 40 }, state: { gin: 1, cup: 1, tin: 1, ginLevel: 0.62 } },
    { id: 'meter', spr: 'gas_meter', x: 49, y: 20, layer: 'wall' },
    { id: 'food_safe', spr: 'food_safe', x: 20, y: 138, foot: [0, 22, 18, 7], act: { fn: 'food_safe', at: [0, 10, 18, 20] },
      state: { open: false, items: ['bread'] } },
    // the tobacco that fell out of the first cigarette, left on the lino
    { id: 'spill', spr: null, x: 38, y: 104, w: 12, h: 5, layer: 'floor', when: function () { return !!G.S.flags.spilled; },
      draw: function (ctx, x, y) { [[0, 2], [2, 1], [3, 3], [5, 2], [6, 0], [8, 3], [9, 1], [11, 2], [4, 4]].forEach(function (p, i) { G.rect(ctx, x + p[0], y + p[1], 1, 1, i % 3 ? '#714f34' : '#3a281c'); }); } },
    { id: 'pail', spr: 'pail', x: 46, y: 152, foot: [1, 8, 10, 4], act: { fn: 'look' }, look: '물이 반쯤 찬 양동이. 수도는 자주 끊긴다.' },
    // ---- hall
    { id: 'hooks', spr: 'coat_hooks', x: 273, y: 24, layer: 'wall', act: { fn: 'look', at: [0, 0, 28, 50] },
      look: '못에 걸린 목도리와 낡은 모자. 겨울은 막 끝났다.' },
    { id: 'briefcase', spr: 'briefcase', x: 278, y: 66, foot: [1, 6, 16, 6], act: { fn: 'look', at: [0, 0, 18, 14] },
      look: '서류 가방. 그는 그 공책을 죄지은 사람처럼 이 가방에 넣어 집으로 가져왔다.' },
    { id: 'doormat', spr: 'doormat', x: 273, y: 160, layer: 'floor' },
    // the light switch by the front door: the current is off by day (I.1)
    { id: 'lightswitch', spr: null, x: 300, y: 40, w: 6, h: 9, layer: 'wall', act: { fn: 'lightswitch', at: [-6, 8, 18, 28] },
      draw: function (ctx, x, y) { G.rect(ctx, x, y, 6, 9, '#2b2a35'); G.rect(ctx, x + 1, y + 1, 4, 7, '#a8812f'); G.rect(ctx, x + 2, y + 3, 2, 3, '#3a281c'); } },
    // ---- bedroom
    { id: 'telescreen2', spr: 'telescreen_small', x: 374, y: 26, layer: 'wall',
      act: { fn: 'telescreen', at: [4, 0, 18, 54], my: -10 },
      overlay: function (ctx, x, y) { G.drawBroadcast(ctx, x + 3, y + 3, 'small'); } },
    { id: 'bed', spr: 'iron_bed', x: 321, y: 50, foot: [0, 10, 30, 31], act: { fn: 'look', at: [0, 10, 32, 34] },
      look: '쇠 침대. 회색 담요는 얇고, 매트리스 한가운데가 꺼져 있다.' },
    { id: 'drawers', spr: 'chest_drawers', x: 351, y: 52, foot: [1, 12, 26, 9], act: { fn: 'chest', at: [0, 4, 28, 20] } },
    { id: 'washstand', spr: 'washstand', x: 394, y: 50, foot: [1, 10, 20, 11], act: { fn: 'look', at: [0, 4, 22, 20] },
      look: '세면대. 대야에 거친 비누가 말라붙어 있다. 그 비누와 무딘 면도날이 그의 얼굴을 거칠게 만들었다.' },
  ],
  // telescreen sightlines: the living-room set cannot see behind the chimney
  // breast (the alcove); the bedroom set commands its whole room
  watchers: [
    { prop: 'telescreen', see: function (x, y) { return x >= 80 && x < 272 && y >= 97 && y < 176; } },
    { prop: 'telescreen2', see: function (x, y) { return x >= 320 && x < 416 && y >= 60 && y < 176; } },
  ],
  // Daylight indoors: the room keeps its own colours (a light grey-warm
  // ambient), the sun falls through the south windows in crisp shapes and
  // the telescreens throw a faint cold glow.  No broad fog of gradients.
  light: function (min) {
    var d = G.daylight(min);
    var amb = d > 0.5 ? '#c3bdb4' : '#4a4856';
    return {
      ambient: amb,
      lights: [
        { poly: [[160, 176], [208, 176], [220, 128], [172, 128]], color: 'rgba(255,226,170,0.42)', x: 190, y: 150, r: 60 },
        { poly: [[164, 176], [204, 176], [214, 138], [174, 138]], color: 'rgba(255,226,170,0.25)', x: 190, y: 160, r: 50 },
        { poly: [[352, 176], [384, 176], [394, 136], [362, 136]], color: 'rgba(255,226,170,0.38)', x: 370, y: 150, r: 50 },
        { x: 196, y: 96, r: 40, color: 'rgba(140,180,170,0.30)' },
        { x: 387, y: 54, r: 28, color: 'rgba(140,180,170,0.22)' },
      ],
      glows: [{ x: 196, y: 70, r: 22, color: 'rgba(160,210,190,0.14)' }],
    };
  },
  enter: function () {},
  update: function () {
    var p = G.player, W = this.watchers, seen = false;
    for (var i = 0; i < W.length; i++) if (W[i].see(p.x, p.y)) seen = true;
    G.hud.eye = seen;
    G.FLAT_LIFE.update();
  },
});

// The flat is not sealed off from the building [보충]: through the thin
// party walls the next flat's telescreen murmurs the same figures (kitchen
// and bedroom share walls with the neighbours), the old pipes knock now and
// then, and in the patch of sun under the window the dust turns slowly.
G.FLAT_LIFE = {
  next: { wall: 0, pipe: 0, dust: 0 },
  update: function () {
    var N = this.next, p = G.player, now = G.t, W = G.world;
    if (!N.pipe) { N.pipe = now + 25; N.wall = now + 6; }
    if (now > N.pipe) { G.audio.play('pipe'); N.pipe = now + 38 + (Math.floor(now) % 23); }
    var byWall = p.x < 72 || p.x > 330;
    if (byWall && now > N.wall && G.audio.ready) {
      var L = G.tele.PROGS.pigiron.lines, line = L[Math.floor(now / 7) % L.length];
      var d = G.audio.speak(line, { pitch: 150, rate: 0.095, v: 0.12, lp: 380, hp: 200 });
      N.wall = now + (d || 3) + 2.5;
    }
    // dust in the sunbeam (daytime only)
    if (G.daylight(G.S.clock.min) > 0.5 && now > N.dust) {
      N.dust = now + 0.45;
      var k = Math.floor(now * 3.7) % 7;
      W.particles.push({ x: 168 + k * 6, y: 140 + (k * 5) % 30, t: 0, life: 6, k: k,
        update: function (q, dt) { q.x += Math.sin(q.t * 0.9 + q.k) * 3 * dt; q.y += (Math.cos(q.t * 0.7 + q.k) * 2 - 1.2) * dt; },
        draw: function (ctx, q, cx, cy) { ctx.globalAlpha = Math.max(0, Math.sin(q.t / 6 * Math.PI)) * 0.8; G.rect(ctx, Math.round(q.x - cx), Math.round(q.y - cy), 1, 1, '#f6f3ea'); ctx.globalAlpha = 1; } });
    }
  },
};

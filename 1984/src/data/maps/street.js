// The district round Victory Mansions: the street, the houses either side,
// the bomb sites, a side street running south.  Laid out from the novel:
// Victory Mansions, "old flats, built in 1930 or thereabouts ... falling to
// pieces" (I.2), eight storeys with a flat roof from which "you could see all
// four [Ministries] simultaneously" (I.1); "vistas of rotting
// nineteenth-century houses, their sides shored up with baulks of timber,
// their windows patched with cardboard and their roofs with corrugated iron,
// their crazy garden walls sagging in all directions"; "the bombed sites
// where the plaster dust swirled in the air and the willow-herb straggled
// over the heaps of rubble"; "sordid colonies of wooden dwellings like
// chicken-houses"; the poster "on the house-front immediately opposite"
// (I.1); "city of a million dustbins" (I.7); the bus stop (I.8).  Houses
// across the road face Victory Mansions: from the street one sees their front
// gardens, their roofs and, beyond the ridge, their backs and yards.
// The layer strings were laid out tile by tile in tools-side planning; see
// docs/p1c1_notes.md for what is the novel's and what is [보충].
'use strict';

// ------------------------------------------------------------------ street life [보충]
G.STREET = {
  hutT: -9,
  hutDoor: function () { G.STREET.hutT = G.t; G.audio.play('creak', { f: 190, dur: 0.4, v: 0.45 }); },
  HELI: [13 * 60 + 0.7, 13 * 60 + 6, 13 * 60 + 13, 13 * 60 + 21, 13 * 60 + 30, 13 * 60 + 41, 13 * 60 + 52],
  heliSeen: {},
  // a rocket bomb somewhere far off: "a dull, reverberating roar" (I.3)
  ROCKET: [13 * 60 + 9, 13 * 60 + 33],
  rocketSeen: {},
  flyOver: function () {
    var W = G.world, M = W.map, y0 = 432, x0 = M.pw + 60, x1 = -80, dur = 7.5;
    G.audio.play('helicopter', { dur: dur + 1, v: 0.9 });
    W.particles.push({ x: x0, y: y0, t: 0, life: dur, heli: true,
      update: function (q) { q.x = G.lerp(x0, x1, q.t / dur); q.y = y0 - Math.sin(q.t / dur * Math.PI) * 14; },
      draw: function (ctx, q, cx, cy) {
        ctx.globalAlpha = 0.85; G.draw(ctx, 'heli_sh', Math.round(q.x - cx) - 12, Math.round(q.y - cy) + 8); ctx.globalAlpha = 1;
        G.draw(ctx, 'heli_s_' + (Math.floor(G.t * 18) % 2), Math.round(q.x - cx) - 56, Math.round(q.y - cy) - 300);
      } });
  },
};
function chimneyProp(id, x, y) { return { id: id, spr: 'chimney', x: x, y: y, layer: 'top' }; }
function binProp(id, x, y, full) { return { id: id, spr: full ? 'dustbin_full' : 'dustbin', x: x, y: y, foot: [1, 12, 10, 4] }; }

G.defMap({
  id: 'street', name: '승리 맨션 앞', w: 72, h: 50, amb: 'street', floor: 'pave', void: '#3e3d4a',
  tiles: {"a": "bk_base", "b": "bk_door_b", "c": "bk_door_t", "d": "bk_pipe", "e": "bk_wall", "f": "bk_win", "g": "bk_win_card", "h": "bs_dirt", "i": "bs_dirt_b", "j": "by_yard", "k": "fg_a", "l": "fg_b", "m": "fg_path", "n": "gw_end", "o": "gw_lean", "p": "gw_post_l", "q": "gw_post_r", "r": "gw_wall", "s": "hd_bot", "t": "hd_gap_b", "u": "hd_gap_t", "v": "hd_top", "w": "kb_c_bl", "x": "kb_c_br", "y": "kb_e", "z": "kb_n", "A": "kb_n_drain", "B": "kb_s", "C": "kb_s_drain", "D": "kb_w", "E": "rd_a", "F": "rd_mh", "G": "rd_patch", "H": "rd_seam", "I": "rd_setts", "J": "rf_eave", "K": "rf_eave_iron", "L": "rf_iron", "M": "rf_ridge", "N": "rf_slate", "O": "rf_slate_b", "P": "road_hole", "Q": "sb_door_b", "R": "sb_door_t", "S": "sb_gable", "T": "sb_gable_br", "U": "sb_pipe", "V": "sb_plinth", "W": "sb_wall_a", "X": "sb_wall_b", "Y": "sb_win_b", "Z": "sb_win_b_tape", "0": "sb_win_t", "1": "sb_win_t_tape", "2": "sb_winc_b", "3": "sb_winc_t", "4": "vm_base", "5": "vm_cornice", "6": "vm_door_bl", "7": "vm_door_br", "8": "vm_door_tl", "9": "vm_door_tr", "!": "vm_roof", "$": "vm_roof_e", "%": "vm_roof_n", "&": "vm_roof_ne", "(": "vm_roof_nw", ")": "vm_roof_w", "*": "vm_step", "+": "vm_wall", ",": "vm_wall_crack", "-": "vm_wall_damp", "/": "vm_win", ":": "vm_win_card", ";": "yf_c_e", "<": "yf_c_k", "=": "yf_c_m", ">": "yf_c_s", "?": "yf_c_se", "@": "yf_c_st", "[": "yf_coal", "]": "yf_w_e", "^": "yf_w_k", "_": "yf_w_m", "{": "yf_w_s", "|": "yf_w_se"},
  layers: {
    walls: [
      'NNNNNNNNNNNNNNNNNNNONN(%%%%%%%%%%%%%%%%&NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN',
      'NNNONNNNNNNNNNNNNNNNNN)!!!!!!!!!!!!!!!!$NNNJJJJJJJJJJJJJNNNNNNNNNNNLNNNN',
      'NNNNNNNNNNNNNNLLNNNNNN)!!!!!!!!!!!!!!!!$JJJefdfeefdgeeeeNNNNONNNNNNNNNNN',
      'NNNNNNNNNNNNNNNNNNNNNN555555555555555555edeecdfeecdfeefeNNNNNNNNNNNNNNNN',
      'MMMMMMMMMMMMMMMMMMMMMM+/+/+:+/++/+/+/+/+aaaabaaaabaaaaaaMMMMMMMMMMMMMMMM',
      'NNNNNNLLNNN.....NNNNNN++-++++++-++++++++................NNNNNNNNNNNNNNNN',
      'NONNNNNNNNN.....NNNNNN+/+/+/+/++/+/+/+/+................NNNNNNNLNNNNNNNN',
      'JJJJJJKKJJJ.....NNNNNN++++++++,+++++-+++................JJJJJJJJJJJJJJJJ',
      'W0W0WW3W3US.....JJJJJJ+/+:+/+/++/+/+/+/+................W0U0WW0W0WW1W0UW',
      'WYWYWW2W2US.....W0W0WS++++-+++++++++++++................WYUYWWYWYWWZWYUW',
      'WXWWWWXWWWT.....WYWYWS+/+/+/+/++/+/+/+/+................WXWWWWXWWWWXWWWW',
      'W3W1WW0W0WS.....WXWWWS++,++++++-++++++++................W0W0WW3W3WW0W0WW',
      'W2WZWWYWYWS.....U1W0WS+/+/+/+:++/+/+/+/+................WYWYWW2W2WWYWYWW',
      'W0WWWW0WWWT.....UZWYWS++++++++++++++++-+................W0WWWW3WWWW0WWWW',
      'WYWRWWYWRWS.....W0WWWS+/+/+/+/++/+/+/+/+................WYWRWWYWRWWYWRWW',
      'VVVQVVVVQVS.....WYWRWS+-++++++++++,+++++................VVVQVVVVQVVVVQVV',
      '................VVVQVS+/+/+/+/++/+/+/+/+................................',
      '.....................V++++++-+++++++++++................................',
      '......................+/+/+/+/89/+/+/+/+................................',
      'rop.qonp.q......rrp.qr444444446744444444...ron..rron..rorop.qorp.qrnp.qr',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      'vvvvvvvvvvvvvvvuvvvvvvrop.qonp.qrop.qrrp.qr..........rrp.qorp.qrop.qrrrr',
      'ssssssssssssssstssssss..................................................',
      '........................................................................',
      '......................MMMMMMMMMMMMMMMMMMMMM.........MMMMMMMMMMMMMMMMMMMM',
      '......................NONNNNNNNNNNNNNNNNNNN.........NNNNNNNNONNNNNNNNNNN',
      '......................NNNNNNNNNNNLLNNNNNNNN.........NNNNNNNNNNNNNNLNNNNN',
      '......................JJJJJJJJJJJJJJJJJJJJJ.........JJJJJJJJJJJJJJJJJJJJ',
      '......................efdfeegdfeefdfeefdfeS.........Sefdfeefdfeefdfeefef',
      '......................eeeeeeeeeeeeeeeeeeeeS.........Seeeeeeeeeeeeeeeeeee',
      '......................efdfeefdfeegdgeefdfeS.........Sefdfeefdfeefdfeefef',
      '......................eeeeeeeeeeeeeeeeeeeeS.........Seeeeeeeeeeeeeeeeeee',
      '......................ecdfeecdfeecdfeecdfeS.........Secdgeecdfeecdfeeeee',
      '......................abaaaabaaaabaaaabaaaS.........Sabaaaabaaaabaaaaaaa',
      '........................................................................',
      '........................................................................',
      '........................................................................',
      '........................................................................',
    ],
    ground: [
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhihhhhihhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhihihhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhihhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'klkmlklkmlhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhklkmlklkmlklkmlk',
      'klkmlklkmlhhhhhhklkmlhhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhklkmlklkmlklkmlk',
      'klkmlklkmlhhhhhhklkmllhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhklkmlklkmlklkmlk',
      'klkmlklkmlhhhhhhklkmlkhhhhhhhhhhhhhhhhhhjjjhhhhhhhhhhhhhklkmlklkmlklkmlk',
      '>=;[>;?{_][>;>=;{_]>;{__]>=;>;**{_]>;?>=;{_][>==;{_]>=;[>;{_][>;?>==;?>;',
      '=;?{_]>==;{__]>;|>=;?{^]>==;><;?{_]>;>=;{_]>@;?{__]>;>;>=;{]>==;{_]?>;>;',
      '>=;{__]><;?{_]>=;|>==;{_]>;>@;{__]?>=;{^]>;>==;|{_]><;?{_]{]>=;{__]>;>=;',
      '{_]>;>=;?{__]><;>;{_]>==;|>=;{_]>@;?>;{__]>=;{^]>;?>==;{_]>;>=;{_]?>;><;',
      'zzzzzzzzAzzzzzzzzzzzzzzzzzzAzzzzzzzzzzzzzzzzzzzzzzzzAzzzzzzzzzzzzzAzzzzz',
      'EEEHEEEEEEEEGEEEEEEEEEEEEEEEEEEPEEEEEEEEFEEEEEEEEEEEEEEEHEEEEEEEEEEEEEEE',
      'EHEEEEEEEEEEEEEEEEEPEEEEEEEIIEEEEEEEEEEEEEEEEEEEEEHEEEEEEEEEEEEEPEEEEEEE',
      'EEEEEEEGEEEEEEEEEEEEEEEHEEEEEEEEEEEEEEEEEEEEHEEEEEEEEEEEEEEEGEEEEEEEEEEE',
      'EEEEEEEEEEEEEEEHEEEEEEEEEEEEEEEEEEEEGEEEEEEEEEEEEEEEEIEEEEEEEEEEEEEEHEEE',
      'BBBBBBBBBBBBCBBBBBBBBBBBBBBBBBBBBBBBBBCBBBBBBwEEEExBBBBBBBBBBBCBBBBBBBBB',
      '{_]>==;?{__]>;><;{_]>=;|>==;{_]?>;>=;{^]>;>=;DEEEEy>=;{_]>;?>==;{__]>=;?',
      '=;{_]>=;?>@;{__]>;>=;{_]?>==;><;{_]>;|>;{_]>;DEEEEy{_]>;>=;{^]>;?>==;{_]',
      '>=;{_]>==;{__]>;>=;{]>;?>==;{_]>=;{__]>;?{_]?DEEEEy?>=;{__]>;>=;{_]><;>;',
      'hhhhhhhhhhhhhhhhhhhhhhlklmklklmklklmklklmkh>;DEEEEy{?lklmklklmklklmkhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhlklmklklmklklmklklmkk{]DEHEEy>?lklmklklmklklmkkkkk',
      'hhhhhhhhhhhhhhhhhhhhhhlklmklklmklklmklklmkk>;DEEEEy{?lklmklklmklklmkkkkk',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh{]DEEEEy>;hhhhhhhhhhhhhhhhhhh',
      'hhhihhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh>;DEEEEy{]hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh{]DEEEEy>;hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhihhhhhhhhhhhhhhhhhhhhhhh>;DEEGEy{]hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh{]DEEEEy>;hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhihhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh>;DEEEEy{]hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh{]DEEEEy>;hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh>;DEEEEy{]hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhihhhhhhhhhhhhhhhhhhhhhhhhhh{]DPEEEy>;hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh>;DEEEEy{]hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhjjjjjjjjjjjjjjjjjjjjj{]DEEEEy>jjjjjjjjjjjjjjjjjjjj',
      'hhhhhhihhhhhhhhhhhhhhhjjjjjjjjjjjjjjjjjjjjj>;DEEEHy{jjjjjjjjjjjjjjjjjjjj',
      'hhhhhhhhhhhhhhhhhhhhhhjjjjjjjjjjjjjjjjjjjjj{]DEEEEy>jjjjjjjjjjjjjjjjjjjj',
      'hhhhhhhhhhhhhhhhhhhhhhjjjjjjjjjjjjjjjjjjjjj>;DEEEEy{jjjjjjjjjjjjjjjjjjjj',
    ],
  },
  solid: [
    '########################################################################',
    '########################################################################',
    '########################################################################',
    '########################################################################',
    '########################################################################',
    '########################################................################',
    '########################################................################',
    '########################################................################',
    '########################################................################',
    '###########.....########################................################',
    '###########.....########################................################',
    '###########.....########################................################',
    '###########.....########################................################',
    '###########.....########################................################',
    '###########.....########################................################',
    '###o####o##.....########################................###o####o####o##',
    '................###o####################................................',
    '.....................###################................................',
    '......................##################................................',
    '###.####.#......###.##########oo########...###..####..#####.####.####.##',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '........................................................................',
    '#########################.####.####.####.##..........###.####.####.#####',
    '######################..................................................',
    '........................................................................',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
    '......................#####################.........####################',
  ],
  spawns: { start: [424, 346, 'right'], door: [496, 334, 'down'] },
  warps: [
    { x: 30, y: 19, w: 2, h: 1, to: 'hall', at: 'entry', need: 'up', sfx: ['doorGlass'], door: 'vmdoor', destDoor: 'vmdoor_in', shut: ['doorGlass', { v: 0.6 }] },
    { x: 0, y: 20, w: 1, h: 13, need: 'left', when: function () { return false; }, deny: function () { if (G.CH1 && G.CH1.denyStreet) G.CH1.denyStreet(); } },
    { x: 71, y: 20, w: 1, h: 13, need: 'right', when: function () { return false; }, deny: function () { if (G.CH1 && G.CH1.denyStreet) G.CH1.denyStreet(); } },
    { x: 43, y: 49, w: 10, h: 1, need: 'down', when: function () { return false; }, deny: function () { if (G.CH1 && G.CH1.denyStreet) G.CH1.denyStreet(); } },
  ],
  props: [
    G.doorProp('vmdoor', 30 * 16, 18 * 16, 'vmd_'),
    // Victory Mansions: the lift machine room and a water tank on the flat
    // roof, and the face on its front
    { id: 'vm_plant', spr: 'vm_plant', x: 24 * 16 + 8, y: 2, layer: 'wall' },
    { id: 'vm_tank', spr: 'vm_tank', x: 34 * 16, y: 0, layer: 'wall' },
    // (hung high on the fronts: looked at from the pavement or the garden below)
    Object.assign(posterProp('poster_vm', 35 * 16 + 4, 6 * 16 + 2, G.TEXT.streetPoster), { act: { fn: 'look', at: [0, 212, 44, 30] } }),
    Object.assign(posterProp('poster_t3', 61 * 16 + 18, 8 * 16 + 6, G.TEXT.streetPoster), { act: { fn: 'look', at: [0, 122, 44, 24] } }),
    // the house-front immediately opposite has its poster too: seen from the
    // flat's window; from here only the garden and the roof
    { id: 'opposite', spr: null, x: 27 * 16, y: 33 * 16, w: 80, h: 48, act: { fn: 'look', at: [0, 0, 80, 40] }, look: G.TEXT.poster[0] },
    // chimneys on every roof
    chimneyProp('ch1', 72, 66), chimneyProp('ch2', 152, 66), chimneyProp('ch3', 296, 82), chimneyProp('ch4', 968, 66), chimneyProp('ch5', 1048, 66), chimneyProp('ch6', 1124, 66),
    chimneyProp('ch7', 30, 22), chimneyProp('ch8', 190, 22), chimneyProp('ch9', 300, 14), chimneyProp('ch10', 928, 22), chimneyProp('ch11', 1030, 14), chimneyProp('ch12', 1100, 22),
    chimneyProp('ch13', 424, 562), chimneyProp('ch14', 504, 562), chimneyProp('ch15', 584, 562), chimneyProp('ch16', 662, 562),
    chimneyProp('ch17', 920, 562), chimneyProp('ch18', 1000, 562), chimneyProp('ch19', 1080, 562),
    chimneyProp('ch20', 696, -6), chimneyProp('ch21', 776, -6), chimneyProp('ch22', 860, -6),
    // the bombed gap between the houses: the back wall of the house that was,
    // the shores propping the side wall of the one left standing, rubble
    { id: 'backwall', spr: 'bs_backwall', x: 176, y: 80, layer: 'wall', act: { fn: 'look', at: [8, 40, 64, 30] }, look: G.TEXT.streetRubble[0] },
    { id: 'shore', spr: 'flyshore', x: 166, y: 96, layer: 'sort', sort: 120, act: { fn: 'look', at: [0, 60, 50, 50] }, look: G.TEXT.streetShores },
    { id: 'gap_bed', spr: 'rb_bed', x: 212, y: 178, layer: 'sort' },
    { id: 'gap_heap', spr: 'rb_heap', x: 186, y: 226, layer: 'sort' },
    { id: 'gap_heap2', spr: 'rb_heap', x: 206, y: 284, flip: true, layer: 'sort' },
    { id: 'gap_stack', spr: 'rb_stack', x: 234, y: 250, layer: 'sort' },
    wh('w1', 184, 262), wh('w2', 238, 186, true), wh('w3', 200, 210), wh('w3b', 222, 296),
    // the dead-end alley: dustbins, a costermonger's barrow left at its mouth
    binProp('bin1', 644, 82, true), binProp('bin2', 660, 86), binProp('bin3', 676, 80, true),
    { id: 'barrow', spr: 'barrow', x: 640, y: 262, foot: [4, 9, 26, 4], act: { fn: 'look', at: [0, 0, 32, 20] },
      look: '프롤 행상의 손수레. 양배추 몇 통과 감자 자루 하나가 실려 있다.' },
    // the cleared patch: huts like chicken-houses, washing, privies against
    // the backs of the next street
    { id: 'hut_a', spr: 'hut', x: 712, y: 150, foot: [2, 30, 44, 8], act: { fn: 'look', at: [8, 34, 32, 12] }, look: G.TEXT.streetHuts,
      overlay: function (ctx, x, y) { if (G.t - G.STREET.hutT < 1.1) { G.rect(ctx, x + 11, y + 20, 7, 16, '#1b1a23'); G.rect(ctx, x + 9, y + 20, 2, 16, '#714d2f'); } } },
    { id: 'hut_b', spr: 'hut', x: 800, y: 188, flip: true, foot: [2, 30, 44, 8] },
    { id: 'washline', spr: 'washline_0', x: 770, y: 122, layer: 'sort', sort: 30,
      frame: function () { return 'washline_' + (Math.floor(G.t * 2.2 + Math.sin(G.t * 0.7)) % 2 ? 1 : 0); } },
    { id: 'privy1', spr: 'privy', x: 816, y: 82, foot: [0, 18, 24, 6] },
    binProp('bin4', 760, 86, true),
    wh('w4', 746, 250), wh('w5', 860, 120, true), wh('w6', 700, 270), wh('w6b', 880, 250),
    { id: 'patch_stack', spr: 'rb_stack', x: 856, y: 230, foot: [0, 4, 19, 8] },
    // the terrace doors: other people's houses
    { id: 'door_t1', spr: null, x: 3 * 16, y: 14 * 16, w: 16, h: 32, act: { fn: 'look', at: [0, 16, 16, 20] }, look: '남의 집 현관. 문 앞 디딤돌이 닳아 움푹 패었다.' },
    { id: 'door_t2', spr: null, x: 8 * 16, y: 14 * 16, w: 16, h: 32, act: { fn: 'look', at: [0, 16, 16, 20] }, look: '남의 집 현관. 문틀에서 칠이 비늘처럼 일어나 있다.' },
    { id: 'door_t3', spr: null, x: 19 * 16, y: 15 * 16, w: 16, h: 32, act: { fn: 'look', at: [0, 16, 16, 20] }, look: '남의 집 현관. 우편함 구멍이 판자로 막혀 있다.' },
    { id: 'door_t4', spr: null, x: 59 * 16, y: 14 * 16, w: 16, h: 32, act: { fn: 'look', at: [0, 16, 16, 20] }, look: '남의 집 현관.' },
    { id: 'door_t5', spr: null, x: 64 * 16, y: 14 * 16, w: 16, h: 32, act: { fn: 'look', at: [0, 16, 16, 20] }, look: '남의 집 현관. 창문 두 개가 마분지로 막혀 있다.' },
    { id: 'door_t6', spr: null, x: 69 * 16, y: 14 * 16, w: 16, h: 32, act: { fn: 'look', at: [0, 16, 16, 20] }, look: '남의 집 현관.' },
    // front gardens: a dustbin by each door or two
    binProp('bin5', 4, 290), binProp('bin6', 84, 292, true), binProp('bin7', 260, 300), binProp('bin8', 900, 292, true), binProp('bin9', 1068, 294),
    binProp('bin10', 360, 548, true), binProp('bin11', 524, 550), binProp('bin12', 942, 548, true),
    // street furniture: cast-iron gas lamps, a pillar box, the bus stop, a
    // shelter sign bolted to a lamp column, litter  [보충 except the bus stop]
    { id: 'lamp_a', spr: 'gaslamp', x: 96, y: 329, foot: [4, 47, 8, 4], act: { fn: 'look', at: [2, 36, 12, 16] },
      look: '가스등. 기둥 밑동에 등화관제 때 칠한 흰 띠가 아직 남아 있다.' },
    { id: 'lamp_b', spr: 'gaslamp', x: 356, y: 329, foot: [4, 47, 8, 4] },
    { id: 'lamp_c', spr: 'gaslamp', x: 700, y: 329, foot: [4, 47, 8, 4] },
    { id: 'lamp_d', spr: 'gaslamp', x: 1004, y: 329, foot: [4, 47, 8, 4] },
    { id: 'lamp_e', spr: 'gaslamp', x: 200, y: 437, foot: [4, 47, 8, 4] },
    { id: 'lamp_f', spr: 'gaslamp', x: 860, y: 437, foot: [4, 47, 8, 4] },
    { id: 'shelter', spr: 'shelter_sign', x: 710, y: 350, layer: 'top', act: { fn: 'look', at: [-8, 20, 42, 30] },
      look: '가스등 기둥에 볼트로 박힌 공습 대피소 표지. 화살표는 지하철역 쪽을 가리킨다.',
      overlay: function (ctx, x, y) { G.text(ctx, '대피소', x + 17, y, '#1b1a23', 'g9', null, 'center'); } },
    { id: 'pillarbox', spr: 'pillarbox', x: 372, y: 352, foot: [1, 20, 10, 4], act: { fn: 'look', at: [0, 4, 12, 20] },
      look: '빨간 원통형 우체통. 페인트가 바래 벽돌색이 되었다.' },
    { id: 'busstop', spr: 'busstop', x: 604, y: 446, foot: [6, 40, 4, 3], act: { fn: 'look', at: [0, 0, 16, 44] },
      look: '버스 정류장. 시간표를 끼워 두는 틀은 비어 있다.',
      overlay: function (ctx, x, y) { G.text(ctx, '버스', x + 8, y + 1, '#1b1a23', 'g9', null, 'center'); } },
    { id: 'litter1', spr: 'litter_paper', x: 150, y: 368, layer: 'floor' },
    { id: 'litter2', spr: 'litter_butt', x: 384, y: 372, layer: 'floor' },
    { id: 'litter3', spr: 'litter_paper', x: 566, y: 486, layer: 'floor', flip: true },
    { id: 'litter4', spr: 'litter_butt', x: 650, y: 356, layer: 'floor' },
    { id: 'litter5', spr: 'litter_paper', x: 470, y: 392, layer: 'floor' },
    { id: 'litter6', spr: 'litter_paper', x: 1000, y: 500, layer: 'floor' },
    { id: 'litter7', spr: 'litter_butt', x: 760, y: 520, layer: 'floor' },
    // the hoarding round the bomb site across the road, the poster torn at
    // one corner flapping over the word INGSOC
    { id: 'hoarding', spr: 'pan_hoard', x: 132, y: 534, layer: 'wall', act: { fn: 'look', at: [0, -12, 40, 16] }, look: G.TEXT.ingsoc[0],
      overlay: function (ctx, x, y) {
        G.text(ctx, '영사', x + 20, y + 1, '#c23a2a', 'g11b', null, 'center');
        var ft = G.t % 4, acc = 0, fi = 0;
        for (var i = 0; i < G.FLAP_T.length; i++) { acc += G.FLAP_T[i]; if (ft < acc) { fi = i % 2; break; } }
        G.draw(ctx, 'pan_flap_' + fi, x + 9, y + 1);
      } },
    // the bomb site behind it
    { id: 's_heap1', spr: 'rb_heap', x: 40, y: 600, layer: 'sort' },
    { id: 's_heap2', spr: 'rb_heap', x: 200, y: 660, flip: true, layer: 'sort' },
    { id: 's_heap3', spr: 'rb_heap', x: 290, y: 600, layer: 'sort' },
    { id: 's_bed', spr: 'rb_bed', x: 120, y: 720, layer: 'sort' },
    { id: 's_stack', spr: 'rb_stack', x: 250, y: 750, layer: 'sort' },
    wh('w7', 20, 590), wh('w8', 92, 640, true), wh('w9', 300, 680), wh('w10', 160, 600, true),
    wh('w11', 60, 740), wh('w12', 220, 720, true), wh('w13', 320, 760), wh('w14', 140, 780),
    // the yards behind the houses across the road: privies, washing, bins
    { id: 'privy2', spr: 'privy', x: 372, y: 744, layer: 'sort' },
    { id: 'privy3', spr: 'privy', x: 532, y: 744, layer: 'sort' },
    { id: 'privy4', spr: 'privy', x: 612, y: 744, layer: 'sort' },
    { id: 'privy5', spr: 'privy', x: 956, y: 744, layer: 'sort' },
    { id: 'privy6', spr: 'privy', x: 1036, y: 744, layer: 'sort' },
    { id: 'wash2', spr: 'washline_0', x: 440, y: 752, layer: 'sort', frame: function () { return 'washline_' + (Math.floor(G.t * 2 + 1) % 2); } },
    { id: 'wash3', spr: 'washline_1', x: 1100, y: 756, layer: 'sort', frame: function () { return 'washline_' + (Math.floor(G.t * 2.4) % 2); } },
    binProp('bin13', 476, 768, true), binProp('bin14', 680, 770), binProp('bin15', 1000, 770, true),
  ],
  // At one o'clock in April the sun stands high in the south: the houses
  // across the road throw their front gardens and the south pavement into
  // shadow, the hoarding a shorter one; the north side of the street is in
  // sun.  Drawn over the ground, under everything standing on it.
  shade: [
    [0, 31 * 16, 22 * 16, 3 * 16, 0.26], [0, 30 * 16 + 8, 22 * 16, 8, 0.12],
    [22 * 16, 29 * 16 + 12, 21 * 16, 6 * 16 + 4, 0.3], [22 * 16, 29 * 16, 21 * 16, 12, 0.13],
    [53 * 16, 29 * 16 + 12, 19 * 16, 6 * 16 + 4, 0.3], [53 * 16, 29 * 16, 19 * 16, 12, 0.13],
    [43 * 16, 30 * 16, 2 * 16, 6 * 16, 0.2], [51 * 16, 30 * 16, 2 * 16, 6 * 16, 0.2],
    [11 * 16, 5 * 16, 2 * 16, 14 * 16, 0.18],
  ],
  light: function () { return { ambient: '#e9e4da', lights: [] }; },
  enter: function () {},
  update: function () {
    var m = G.S.clock.min + (G.clock.acc || 0);
    // the patrol, on its minutes
    G.STREET.HELI.forEach(function (h, i) { if (m >= h && m < h + 2 && !G.STREET.heliSeen[i]) { G.STREET.heliSeen[i] = true; G.STREET.flyOver(); } });
    // a rocket bomb far away
    G.STREET.ROCKET.forEach(function (h, i) { if (m >= h && m < h + 2 && !G.STREET.rocketSeen[i]) { G.STREET.rocketSeen[i] = true; G.audio.play('thud', { f: 45, v: 0.5, lp: 220 }); G.audio.play('thud', { f: 38, v: 0.35, lp: 160, delay: 0.35 }); G.world.shake = 0.3; } });
    // dust and torn paper whirled along the pavement by the wind
    var W = G.world;
    if (!this._t || G.t > this._t) {
      this._t = G.t + 1.6;
      var cx = W.cam.x, lane = [350, 372, 430, 500, 520][Math.floor(G.t / 1.6) % 5];
      W.particles.push({ x: cx - 20, y: lane, t: 0, life: 9, k: Math.floor(G.t) % 3,
        update: function (q, dt) { q.x += 70 * dt; q.y += Math.sin(q.t * 3) * 10 * dt; },
        draw: function (ctx, q, cx, cy) { G.draw(ctx, 'eddy_' + (Math.floor(G.t * 8 + q.k) % 3), q.x - cx, q.y - cy); } });
    }
    // smoke from the stove-pipes of the huts and from the chimneys
    if (!this._s || G.t > this._s) {
      this._s = G.t + 0.7;
      [[749, 152], [794, 190], [78, 64], [158, 64], [974, 64], [1054, 64], [430, 560], [590, 560], [1006, 560]].forEach(function (o, i) {
        W.particles.push({ x: o[0], y: o[1], t: 0, life: 2.6, k: i,
          update: function (q, dt) { q.y -= 9 * dt; q.x += 7 * dt; },
          draw: function (ctx, q, cx, cy) { var a = Math.max(0, 0.5 - q.t / 5.2); ctx.globalAlpha = a; G.rect(ctx, Math.round(q.x - cx), Math.round(q.y - cy), 2 + Math.floor(q.t), 2 + Math.floor(q.t), '#8c8a93'); ctx.globalAlpha = 1; } });
      });
    }
  },
});

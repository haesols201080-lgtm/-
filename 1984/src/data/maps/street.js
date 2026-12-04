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
  tiles: {"a": "bk_base", "b": "bk_door_b", "c": "bk_door_t", "d": "bk_pipe", "e": "bk_wall", "f": "bk_win", "g": "bk_win_card", "h": "bs_dirt", "i": "bs_dirt_b", "j": "by_yard", "k": "fg_a", "l": "fg_b", "m": "fg_path", "n": "gw_end", "o": "gw_lean", "p": "gw_post_l", "q": "gw_post_r", "r": "gw_wall", "s": "hd_bot", "t": "hd_gap_b", "u": "hd_gap_t", "v": "hd_top", "w": "kb_c_bl", "x": "kb_c_br", "y": "kb_e", "z": "kb_n", "A": "kb_n_drain", "B": "kb_s", "C": "kb_s_drain", "D": "kb_w", "E": "rd_a", "F": "rd_mh", "G": "rd_patch", "H": "rd_seam", "I": "rd_setts", "J": "rf_eave", "K": "rf_eave_iron", "L": "rf_iron", "M": "rf_ridge", "N": "rf_slate", "O": "rf_slate_b", "P": "road_hole", "Q": "sb_door_b", "R": "sb_door_t", "S": "sb_gable", "T": "sb_gable_br", "U": "sb_pipe", "V": "sb_plinth", "W": "sb_wall_a", "X": "sb_wall_b", "Y": "sb_win_b", "Z": "bs_rub1", "0": "sb_win_t", "1": "bs_rub2", "2": "sb_winc_b", "3": "sb_winc_t", "4": "vm_base", "5": "vm_cornice", "6": "vm_door_bl", "7": "vm_door_br", "8": "vm_door_tl", "9": "vm_door_tr", "!": "vm_roof", "$": "vm_roof_e", "%": "vm_roof_n", "&": "vm_roof_ne", "(": "vm_roof_nw", ")": "vm_roof_w", "*": "vm_step", "+": "vm_wall", ",": "vm_wall_crack", "-": "vm_wall_damp", "/": "vm_win", ":": "vm_win_card", ";": "yf_c_e", "<": "yf_c_k", "=": "yf_c_m", ">": "yf_c_s", "?": "yf_c_se", "@": "yf_c_st", "[": "yf_coal", "]": "yf_w_e", "^": "yf_w_k", "_": "yf_w_m", "{": "yf_w_s", "|": "yf_w_se", "~": "bs_weeds", "`": "bs_path", "#": "bs_rub3", "α": "vm_win_glow", "β": "vm_win_dark", "γ": "vm_win_open", "δ": "vm_pier", "ε": "vm_wall_b", "ζ": "vm_wall_c", "θ": "al_setts", "ι": "al_setts_b", "κ": "al_gutter", "λ": "al_weeds", "μ": "vm_tower_l", "ν": "vm_tower_r", "ξ": "vm_tower_lw", "π": "vm_tower_rw"},
  layers: {
    walls: [
      'NNNNNNNNNNNNNNNNNNNONN(%%%%%%%%%%%%%%%%&NNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNN',
      'NNNONNNNNNNNNNNNNNNNNN)!!!!!!!!!!!!!!!!$NNNJJJJJJJJJJJJJNNNNNNNNNNNLNNNN',
      'NNNNNNNNNNNNNNLLNNNNNN)!!!!!!!!!!!!!!!!$JJJefdfeefdgeeeeNNNNONNNNNNNNNNN',
      'NNNNNNNNNNNNNNNNNNNNNN555555555555555555edeecdfeecdfeefeNNNNNNNNNNNNNNNN',
      'MMMMMMMMMMMMMMMMMMMMMMδ/δβδ/δ:ξν/δαδ/δ/δaaaabaaaabaaaaaaMMMMMMMMMMMMMMMM',
      'NNNNNNLLNNN.....NNNNNN+ε+-+ζ++μπ++-+ζ+ε+................NNNNNNNNNNNNNNNN',
      'NONNNNNNNNN.....NNNNNNδαδ/δ/δβξν/δ/δ:δ/δ................NNNNNNNLNNNNNNNN',
      'JJJJJJKKJJJ.....NNNNNNζ+ε++-+εμπ+ε+++-+ε................JJJJJJJJJJJJJJJJ',
      'W0W0WW3W3US.....JJJJJJδ/δ/δαδ/ξνβδ/δ/δαδ................W0U0WW0W0WW3W0UW',
      'WYWYWW2W2US.....W0W0WS+ε+ζ+++-μπ+ζ+ε+-+ζ................WYUYWWYWYWW2WYUW',
      'WXWWWWXWWWT.....WYWYWSδβδ/δγδ/ξν/δαδ/δβδ................WXWWWWXWWWWXWWWW',
      'W3W3WW0W0WS.....WXWWWS+-+ε+ζ++μπε++ζ+ε+ε................W0W0WW3W3WW0W0WW',
      'W2W2WWYWYWS.....U3W0WSδ/δαδ/δ/ξν:δ/δβδ/δ................WYWYWW2W2WWYWYWW',
      'W0WWWW0WWWT.....U2WYWSε+ζ+ε++-μπ+ζ+-+ε+ζ................W0WWWW3WWWW0WWWW',
      'WYWRWWYWRWS.....W0WWWSδ/δ/δβδαξν/δ/δ/δγδ................WYWRWWYWRWWYWRWW',
      'VVVQVVVVQVS.....WYWRWS+ζ+-+ε++μπ,+ε+ζ+ε+................VVVQVVVVQVVVVQVV',
      '................VVVQVSδαδ/δ/δ/ξνβδ/δαδ/δ................................',
      '.....................V+ε+ζ+-+εμπζ+ε+-+ζ+................................',
      '......................δ/δβδ/δα89/δ/δ:δ/δ................................',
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
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκλhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhικθhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκλhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκθhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhικλhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκλhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκθhhhihhhhihhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhihihhhhhhhhhhhhhhhhhhhhhhhhhhθκθhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhικλhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκλhihhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhθκθhhhhhhhhhhhhhhhhhhhhhhhhhhhhh',
      'klkmlklkmlhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhικλhhhhhhhhhhhhhklkmlklkmlklkmlk',
      'klkmlklkmlhhhhhhklkmlhhhhhhhhhhhhhhhhhhhθκλhhhhhhhhhhhhhklkmlklkmlklkmlk',
      'klkmlklkmlhhhhhhklkmllhhhhhhhhhhhhhhhhhhθκθhhhhhhhhhhhhhklkmlklkmlklkmlk',
      'klkmlklkmlhhhhhhklkmlkhhhhhhhhhhhhhhhhhhικθhhhhhhhhhhhhhklkmlklkmlklkmlk',
      '>={_>=>={_>=;={_>=>={_>=>={_>=**{_>=>={_>=>=]_>=>={_>=>={_>=>={_>=>={_>=',
      '_{=>=;_{=>=>_{=>=>^{=>=>_{=>=>_{=;=>_{=>=>_{=>=]_{=>=>_{=>=>|{=>=>_{=>=>',
      '>=>={_>=>|{_>=>={_>=>={_>=<={_>=>={_>=>={?>=>={_>=>={_>=;={_>=>={_<=>={_',
      '=>_]=>=>_{=>=>|{=>=>_{=>=>_{=>=>_{=>=>_{=>=>_{=>=>_{^>=>_{=>=>_;=>=>_{=>',
      'zzzzzzzzAzzzzzzzzzzzzzzzzzzAzzzzzzzzzzzzzzzzzzzzzzzzAzzzzzzzzzzzzzAzzzzz',
      'EEEHEEEEEEEEGEEEEEEEEEEEEEEEEEEPEEEEEEEEFEEEEEEEEEEEEEEEHEEEEEEEEEEEEEEE',
      'EHEEEEEEEEEEEEEEEEEPEEEEEEEIIEEEEEEEEEEEEEEEEEEEEEHEEEEEEEEEEEEEPEEEEEEE',
      'EEEEEEEGEEEEEEEEEEEEEEEHEEEEEEEEEEEEEEEEEEEEHEEEEEEEEEEEEEEEGEEEEEEEEEEE',
      'EEEEEEEEEEEEEEEHEEEEEEEEEEEEEEEEEEEEGEEEEEEEEEEEEEEEEIEEEEEEEEEEEEEEHEEE',
      'BBBBBBBBBBBBCBBBBBBBBBBBBBBBBBBBBBBBBBCBBBBBBwEEEExBBBBBBBBBBBCBBBBBBBBB',
      '{_>=>={@>=>={_>=>={_<=>={_>=>={_>=>|{_>=>={_>DEEEEy=>={_>=]={_>=>={_>=>=',
      '=>?>_{=>=>_{=>=;_{=>=>_{=>=>_<=>=>_{=>=>_{=>=DEEEEy>_{=>=>_{=;=>_{=>=>_{',
      '>={_>=>={_>?>={_>=>={_>=;={_>=>={_>=>={^>=>={DEEEEy_>=>@{_>=>={_>=>=;_>=',
      'hhhhhhhhhhhhhhhhhhhhhhlklmklklmklklmklklmkh{=DEEEEy>=lklmklklmklklmkhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhlklmklklmklklmklklmkk=>DEHEEy={lklmklklmklklmkkkkk',
      '~hhhh~h#Z1h~hhhhh~hhh~lklmklklmklklmklklmkk>_DEEEEy{=lklmklklmklklmkkkkk',
      'hhh~hhZ1#Zhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh_>DEEEEy=>hhhhhhhhhhhhhhhhhhh',
      'h~hhhh~#1hhhhhhhh~hhhhhhhhhhhhhhhhhhhhhhhhh>=DEEEEy>_hhhhhhhhhhhhhhhhhhh',
      'hhhhhhhhhhh~hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh={DEEEEy_>hhhhhhhhhhhhhhhhhhh',
      'hh~hhhhhhhhhh1Z#1Zhhhhhhhhhhhhhhhhhhhhhhhhh{=DEEGEy>=hhhhhhhhhhhhhhhhhhh',
      'hhZ1hhh~hhhhZ#1Z#1Zh~hhhhhhhhhhhhhhhhhhhhhh=>DEEEEy={hhhhhhhhhhhhhhhhhhh',
      'hZ#1Zhhhhhhh1Z#1Z#1hhhhhhhhhhhhhhhhhhhhhhhh>_DEEEEy{=hhhhhhhhhhhhhhhhhhh',
      'h1Z#1h~hhhhhh1Z#1hhhhhhhhhhhhhhhhhhhhhhhhhh_>DEEEEy=>hhhhhhhhhhhhhhhhhhh',
      'hhZ1hhhhhh~hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh>=DEEEEy>_hhhhhhhhhhhhhhhhhhh',
      '~hhhhhhhhhhhhhh~hhhhhhhhhhhhhhhhhhhhhhhhhhh={DPEEEy_>hhhhhhhhhhhhhhhhhhh',
      'hhhhhh~hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh{=DEEEEy>=hhhhhhhhhhhhhhhhhhh',
      '~jjjj~jjjjjjjjj~jjjjjjjjjjjjjjjjjjjjjjjjjjj=>DEEEEy=jjjjjjjjjjjjjjjjjjjj',
      'jj~jjjjjjjjjjjjjjj~jjjjjjjjjjjjjjjjjjjjjjjj>_DEEEHy{jjjjjjjjjjjjjjjjjjjj',
      'jjjjjj~jjjjjjjj~jjjjjjjjjjjjjjjjjjjjjjjjjjj_>DEEEEy=jjjjjjjjjjjjjjjjjjjj',
      '~jjjjjjjjjjjjjjjjjjjj~jjjjjjjjjjjjjjjjjjjjj>=DEEEEy>jjjjjjjjjjjjjjjjjjjj',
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
    // the passage beside Victory Mansions, fenced off from the huts, a gap for a gate
    { id: 'fence0', spr: 'fence_ns', x: 683, y: 80, foot: [1, 2, 7, 30] },
    { id: 'fence1', spr: 'fence_ns', x: 683, y: 112, foot: [1, 2, 7, 30] },
    { id: 'fence2', spr: 'fence_ns', x: 683, y: 144, foot: [1, 2, 7, 30] },
    { id: 'fence3', spr: 'fence_ns', x: 683, y: 208, foot: [1, 2, 7, 30] },
    { id: 'fence4', spr: 'fence_ns', x: 683, y: 240, foot: [1, 2, 7, 30] },
    { id: 'fence5', spr: 'fence_ns', x: 683, y: 272, foot: [1, 2, 7, 30] },
    { id: 'fence6', spr: 'fence_ns', x: 683, y: 296, foot: [1, 2, 7, 30] },
    // the dead-end alley: dustbins, a costermonger's barrow left at its mouth
    binProp('bin1', 644, 82, true), binProp('bin2', 660, 86), binProp('bin3', 676, 80, true),
    { id: 'barrow', spr: 'barrow', x: 646, y: 150, foot: [4, 9, 26, 4], act: { fn: 'look', at: [0, 0, 32, 20] },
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
    // street furniture: old gas lamps, the bus stop, litter  [보충 except the bus stop]
    { id: 'lamp_a', spr: 'gaslamp', x: 96, y: 329, foot: [4, 47, 8, 4], act: { fn: 'look', at: [2, 36, 12, 16] },
      look: '오래된 가스등. 유리가 깨진 칸에 마분지를 대어 놓았다.' },
    { id: 'lamp_b', spr: 'gaslamp', x: 356, y: 329, foot: [4, 47, 8, 4] },
    { id: 'lamp_c', spr: 'gaslamp', x: 700, y: 329, foot: [4, 47, 8, 4] },
    { id: 'lamp_d', spr: 'gaslamp', x: 1004, y: 329, foot: [4, 47, 8, 4] },
    { id: 'lamp_e', spr: 'gaslamp', x: 200, y: 437, foot: [4, 47, 8, 4] },
    { id: 'lamp_f', spr: 'gaslamp', x: 860, y: 437, foot: [4, 47, 8, 4] },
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
    { id: 'hoarding', spr: 'pan_hoard', x: 132, y: 534, layer: 'wall', vivid: true, act: { fn: 'look', at: [0, -12, 40, 16] }, look: G.TEXT.ingsoc[0],
      overlay: function (ctx, x, y) {
        G.text(ctx, '영사', x + 20, y + 1, '#c23a2a', 'g11b', null, 'center');
        var ft = G.t % 4, acc = 0, fi = 0;
        for (var i = 0; i < G.FLAP_T.length; i++) { acc += G.FLAP_T[i]; if (ft < acc) { fi = i % 2; break; } }
        G.draw(ctx, 'pan_flap_' + fi, x + 9, y + 1);
      } },
    // the bomb site behind it
    // posters plastered along the hoarding and at the corners: Big Brother,
    // the three slogans, the scraps of older ones pasted over  [보충 in place]
    { id: 'hp1', spr: 'bb_small', x: 6, y: 530, layer: 'wall', vivid: true, act: { fn: 'look', at: [0, 20, 22, 16] }, look: G.TEXT.streetPoster },
    { id: 'hb1', spr: 'bill', x: 32, y: 535, layer: 'wall', vivid: true, act: { fn: 'look', at: [0, 10, 52, 16] }, look: '전쟁은 평화',
      overlay: function (ctx, x, y) { G.text(ctx, '전쟁은 평화', x + 26, y + 4, '#1b1a23', 'g9', null, 'center'); } },
    { id: 'hp2', spr: 'bb_small', x: 88, y: 530, layer: 'wall', vivid: true },
    { id: 'ht1', spr: 'bill_torn', x: 176, y: 536, layer: 'wall', vivid: true },
    { id: 'hp3', spr: 'bb_small', x: 200, y: 530, layer: 'wall', vivid: true },
    { id: 'ht2', spr: 'bill_torn', x: 224, y: 538, layer: 'wall', vivid: true, flip: true },
    { id: 'hb2', spr: 'bill', x: 258, y: 535, layer: 'wall', vivid: true, act: { fn: 'look', at: [0, 10, 52, 16] }, look: '자유는 예속',
      overlay: function (ctx, x, y) { G.text(ctx, '자유는 예속', x + 26, y + 4, '#1b1a23', 'g9', null, 'center'); } },
    { id: 'hp4', spr: 'bb_small', x: 314, y: 530, layer: 'wall', vivid: true },
    { id: 'cp1', spr: 'bb_small', x: 69, y: 162, layer: 'wall', vivid: true },
    { id: 'cb1', spr: 'bill', x: 904, y: 170, layer: 'wall', vivid: true,
      overlay: function (ctx, x, y) { G.text(ctx, '무지는 힘', x + 26, y + 4, '#1b1a23', 'g9', null, 'center'); } },
    // the bombed site: what is left of four houses of the terrace, on the
    // same five-tile plots as the houses still standing to the east  [보충]
    { id: 'bs_path0', spr: 'path_seg', x: 228, y: 560, layer: 'floor' },
    { id: 'bs_path1', spr: 'path_seg', x: 215, y: 584, layer: 'floor' },
    { id: 'bs_path2', spr: 'path_seg', x: 202, y: 608, layer: 'floor' },
    { id: 'bs_path3', spr: 'path_seg', x: 189, y: 632, layer: 'floor' },
    { id: 'bs_path4', spr: 'path_seg', x: 176, y: 656, layer: 'floor' },
    { id: 'bs_path5', spr: 'path_seg', x: 163, y: 680, layer: 'floor' },
    { id: 'bs_path6', spr: 'path_seg', x: 150, y: 704, layer: 'floor' },
    { id: 'bs_path7', spr: 'path_seg', x: 137, y: 728, layer: 'floor' },
    { id: 'bs_path8', spr: 'path_seg', x: 124, y: 752, layer: 'floor' },
    { id: 'bs_path9', spr: 'path_seg', x: 111, y: 776, layer: 'floor' },
    { id: 'bs_ye0', spr: 'yard_edge', x: 0, y: 731, layer: 'floor' },
    { id: 'bs_ye1', spr: 'yard_edge', x: 40, y: 731, layer: 'floor' },
    { id: 'bs_ye2', spr: 'yard_edge', x: 80, y: 731, layer: 'floor' },
    { id: 'bs_ye3', spr: 'yard_edge', x: 120, y: 731, layer: 'floor' },
    { id: 'bs_ye4', spr: 'yard_edge', x: 160, y: 731, layer: 'floor' },
    { id: 'bs_ye5', spr: 'yard_edge', x: 200, y: 731, layer: 'floor' },
    { id: 'bs_ye6', spr: 'yard_edge', x: 240, y: 731, layer: 'floor' },
    { id: 'bs_ye7', spr: 'yard_edge', x: 280, y: 731, layer: 'floor' },
    { id: 'bs_ye8', spr: 'yard_edge', x: 320, y: 731, layer: 'floor' },
    { id: 'bs_post', spr: 'hoard_post', x: 349, y: 527, layer: 'wall' },
    { id: 'bs_cellar', spr: 'cellar', x: 290, y: 584, layer: 'floor', foot: [0, 2, 47, 20], act: { fn: 'look', at: [0, 0, 47, 22] }, look: G.TEXT.bsCellar },
    { id: 'bs_shore1', spr: 'raking_shore', x: 290, y: 643, sort: 92, foot: [2, 89, 60, 4], act: { fn: 'look', at: [0, 60, 64, 34] }, look: G.TEXT.streetShores },
    { id: 'bs_shore2', spr: 'raking_shore', x: 290, y: 590, sort: 92, foot: [2, 89, 60, 4] },
    { id: 'bs_pw4', spr: 'stub_v', x: 109, y: 580, foot: [0, 0, 6, 40] },
    { id: 'bs_pw5', spr: 'stub_v', x: 109, y: 600, foot: [0, 0, 6, 40] }, { id: 'bs_pw6', spr: 'stub_v', x: 109, y: 690, foot: [0, 0, 6, 40] },
    { id: 'bs_pw9', spr: 'stub_v', x: 269, y: 680, foot: [0, 0, 6, 40] },
    { id: 'bs_fw1', spr: 'stub_h', x: 34, y: 572, foot: [0, 1, 31, 6] }, { id: 'bs_fw3', spr: 'stub_h', x: 204, y: 572, foot: [0, 1, 31, 6] },
    { id: 'bs_bw1', spr: 'stub_h', x: 44, y: 726, foot: [0, 1, 31, 6] }, { id: 'bs_bw2', spr: 'stub_h', x: 150, y: 726, foot: [0, 1, 31, 6] },
    { id: 'bs_bw3', spr: 'stub_h', x: 226, y: 726, foot: [0, 1, 31, 6] },
    { id: 'bs_yw1', spr: 'stub_v', x: 29, y: 748, foot: [0, 0, 6, 40] }, { id: 'bs_yw2', spr: 'stub_v', x: 109, y: 748, foot: [0, 0, 6, 40] },
    { id: 'bs_yw3', spr: 'stub_v', x: 189, y: 744, foot: [0, 0, 6, 40] }, { id: 'bs_yw4', spr: 'stub_v', x: 269, y: 752, foot: [0, 0, 6, 40] },
    { id: 'bs_heapM', spr: 'heap_m', x: 40, y: 666, foot: [3, 7, 28, 5] },
    { id: 'bs_heapS', spr: 'heap_s', x: 0, y: 628, foot: [2, 5, 20, 4] },
    { id: 'bs_heapS2', spr: 'heap_s', x: 150, y: 608, flip: true, foot: [2, 5, 20, 4] },
    { id: 'bs_heapS4', spr: 'heap_s', x: 62, y: 678, flip: true, foot: [2, 5, 20, 4] },
    { id: 'bs_h8', spr: 'herb_clump', x: 250, y: 646, sort: 14 }, { id: 'bs_h9', spr: 'herb_clump', x: 30, y: 664, sort: 14 },
    { id: 'bs_mound', spr: 'mound_big', x: 200, y: 626, foot: [6, 26, 84, 14], act: { fn: 'look', at: [10, 10, 76, 30] }, look: G.TEXT.streetRubble[0] },
    { id: 'bs_ruin', spr: 'ruin_wall', x: 116, y: 522, sort: 54, foot: [0, 50, 64, 4], act: { fn: 'look', at: [0, 30, 64, 30] }, look: G.TEXT.bsRuin },
    { id: 'bs_end', spr: 'torn_end', x: 348, y: 576, layer: 'wall' },
    { id: 'bs_joist', spr: 'joist', x: 212, y: 700, sort: 3, foot: [0, 0, 31, 4] },
    { id: 'bs_bath', spr: 'bath', x: 232, y: 598, foot: [1, 2, 25, 6], act: { fn: 'look', at: [0, 0, 27, 10] }, look: G.TEXT.bsBath },
    { id: 'bs_hall', spr: 'hallfloor', x: 124, y: 584, layer: 'floor', act: { fn: 'look', at: [0, 0, 20, 14] }, look: G.TEXT.bsHall },
    { id: 'bs_hearth', spr: 'hearth', x: 116, y: 660, layer: 'floor' },
    { id: 'bs_bed', spr: 'rb_bed', x: 70, y: 700, layer: 'sort' },
    { id: 'bs_bud', spr: 'buddleia', x: 50, y: 586, foot: [11, 13, 8, 3] },
    { id: 'bs_h1', spr: 'herb_clump', x: 226, y: 628, sort: 14 }, { id: 'bs_h2', spr: 'herb_clump', x: 66, y: 650, sort: 14 },
    { id: 'bs_h3', spr: 'herb_clump', x: 96, y: 700, sort: 14 }, { id: 'bs_h4', spr: 'herb_clump', x: 4, y: 598, sort: 14 },
    { id: 'bs_h5', spr: 'herb_clump', x: 172, y: 588, sort: 14 }, { id: 'bs_h6', spr: 'herb_clump', x: 246, y: 742, sort: 14 },
    { id: 'bs_h7', spr: 'herb_clump', x: 84, y: 744, sort: 14 },
    { id: 'bs_n1', spr: 'nettles', x: 114, y: 742, layer: 'sort', sort: 6 }, { id: 'bs_n2', spr: 'nettles', x: 34, y: 762, layer: 'sort', sort: 6 },
    { id: 'bs_n3', spr: 'nettles', x: 196, y: 772, layer: 'sort', sort: 6 }, { id: 'bs_n4', spr: 'nettles', x: 252, y: 708, layer: 'sort', sort: 6 },
    { id: 'bs_n5', spr: 'nettles', x: 274, y: 574, layer: 'sort', sort: 6 },
    { id: 'bs_t1', spr: 'tuft', x: 100, y: 640, layer: 'floor' }, { id: 'bs_t2', spr: 'tuft', x: 162, y: 690, layer: 'floor' },
    { id: 'bs_t3', spr: 'tuft', x: 230, y: 762, layer: 'floor' }, { id: 'bs_t4', spr: 'tuft', x: 20, y: 700, layer: 'floor' },
    { id: 'bs_t5', spr: 'tuft', x: 320, y: 756, layer: 'floor' }, { id: 'bs_t6', spr: 'tuft', x: 186, y: 580, layer: 'floor' },
    { id: 'bs_t7', spr: 'tuft', x: 60, y: 620, layer: 'floor' },
    { id: 'bs_p1', spr: 'puddle', x: 156, y: 676, layer: 'floor' }, { id: 'bs_p2', spr: 'puddle', x: 84, y: 772, layer: 'floor' },
    { id: 'bs_privy', spr: 'privy', x: 60, y: 742, foot: [0, 18, 20, 6] },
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
    [22 * 16, 20 * 16, 18 * 16, 5, 0.32], [22 * 16, 20 * 16 + 5, 18 * 16, 4, 0.16],
    [0, 20 * 16 + 14, 22 * 16, 4, 0.22], [40 * 16, 20 * 16 + 14, 32 * 16, 4, 0.22],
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

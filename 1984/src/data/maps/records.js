// The Records Department, Ministry of Truth — "the long, windowless hall,
// with its double row of cubicles".  The big telescreen is on the end wall;
// for the Two Minutes Hate the workers drag their chairs out of the
// cubicles and set them in rows in the middle of the hall, facing it.
//
// Layout (34 x 26 tiles): end wall rows 0-4 with the telescreen, the clock
// and two pairs of doors; down each side two columns of cubicles, bay
// after bay (a glass-topped back partition with the pneumatic tubes and the
// memory-hole slit, dividers between neighbours, the speakwrite desk
// against the back, a walkway in front); the middle of the floor left
// clear for the rows of chairs.
'use strict';

G.REC = {
  SEAT_X: [212, 236, 260, 284, 308, 332],
  ROW_Y: [140, 176, 212, 248],
  // who sits where: [row][seat] -> head kind (rig names in char_records.art)
  // W = Winston's place (no chair until he brings his), O / S / J = O'Brien,
  // the sandy-haired woman and the dark-haired girl.  '' = an empty chair,
  // null = no chair at all.
  PLAN: [
    ['k5', 'k6', 'k3', 'k1', 'k2', 'k4'],
    ['k2', 'k4', 'W', 'S', 'O', 'k6'],
    ['k1', 'k7', 'J', 'k5', 'k3', 'k2'],
    [null, 'k5', 'k6', '', 'k7', null],
  ],
  // and their builds: bl average, st heavy, nr narrow and bony, hn small and
  // hunched.  The same hair over a different back is a different person.
  BUILD: [
    ['hn', 'st', 'nr', 'bl', 'st', 'bl'],
    ['nr', 'bl', null, null, null, 'bl'],
    ['st', 'bl', null, 'nr', 'hn', 'bl'],
    [null, 'st', 'nr', null, 'hn', null],
  ],
  // still on their feet round the chairs when Winston arrives
  STANDING: { '0,5': 1, '2,1': 1, '1,5': 1 },
  // Winston's own cubicle (west side, second bay down) and his chair
  DESK: [76, 186],
  tv: { mode: 'idle', prev: null, k: 1, t: 0, talk: false, hit: -9, ghost: 0 },
};

G.REC.reset = function () {
  var T = G.REC.tv;
  T.mode = 'idle'; T.prev = null; T.k = 1; T.t = 0; T.talk = false; T.hit = -9; T.ghost = 0;
  G.REC.drag = null; G.REC.boots = 0; G.REC.voiceT = 0;
  G.REC.roarV = 0; G.REC.frenzy = false; G.REC.kick = 0; G.REC.chant = 0; G.REC.chantV = 1;
  G.REC.lookOK = false; G.REC.gaze = 'screen'; G.REC.steer = false; G.REC.asides = {};
};

// ---- where Winston looks while he sits through the Hate.  The player turns
// his head: up to the screen, right to O'Brien, down (over his shoulder) to
// the girl in the row behind.  The camera goes where he looks; while either
// of the two is still walking in, it follows them.  A line of narration that
// is about one of them marks that button, so the player may choose to look.
G.REC.GAZE = {
  screen: { cam: [272, 0], pose: ['winston_hsit_0'], flip: false, label: '화면' },
  obrien: { cam: [300, 96], pose: ['winston_hsit_r'], flip: false, label: '오브라이언', who: 'obrien' },
  julia: { cam: [264, 112], pose: ['winston_hsit_r'], flip: true, label: '뒷줄의 아가씨', who: 'julia' },
};
G.REC.canSee = function (g) {
  var d = G.REC.GAZE[g];
  if (!d) return false;
  if (!d.who) return true;
  var a = G.actor(d.who);
  return !!(a && a.visible);
};
// a walking figure is followed; a seated one is framed from the fixed spot
G.REC.gazeCam = function (g) {
  var d = G.REC.GAZE[g], a = d.who ? G.actor(d.who) : null;
  if (a && a.visible && !a.kind) return { x: G.clamp(a.x, 200, 340), y: a.y + 24 };
  return { x: d.cam[0], y: d.cam[1] + G.screen.H / 2 };
};
// What describes someone (or the screen) is not read out on its own: it
// waits until the player looks there, and is read at once if he already is.
// A newer aside for the same place replaces one that was never looked for.
G.REC.aside = function (g, lines) {
  var R = G.REC; R.asides = R.asides || {};
  if (R.gaze === g && R.lookOK) { R.playAside(g, lines); R.asides[g] = null; }
  else R.asides[g] = lines.slice();
};
G.REC.playAside = function (g, lines) {
  for (var i = lines.length - 1; i >= 0; i--) G.flow.soon(lines[i], { about: g, aside: true });
};
G.REC.clearAsides = function () { G.REC.asides = {}; };
G.REC.look = function (g, byPlayer) {
  var R = G.REC, d = R.GAZE[g], p = G.player;
  if (!d || !R.canSee(g)) return;
  var changed = R.gaze !== g;
  R.gaze = g; R.lookT = G.t;
  if (byPlayer) { R.steer = true; G.world.camOverride = R.gazeCam(g); }
  if (byPlayer && R.asides && R.asides[g]) { var L = R.asides[g]; R.asides[g] = null; R.playAside(g, L); }
  if (p.pose && /winston_hsit/.test(p.pose.frames[0])) p.setPose(d.pose, 1, true, d.flip);
  if (changed && byPlayer) G.audio.play('chair', { dur: 0.12, v: 0.15 });
};
G.REC.gazeButtons = function () {
  var S = G.screen, w = 84, h = 14, x = S.W - w - 6, y = G.showTouch() ? 42 : 30, out = {}, n = 0;
  ['screen', 'obrien', 'julia'].forEach(function (k) { if (G.REC.canSee(k)) out[k] = { x: x, y: y + (n++) * (h + 2), w: w, h: h }; });
  return out;
};
G.tapGuard = function (t) {
  if (!G.REC.lookOK || !G.world.map || G.world.map.id !== 'records') return false;
  var B = G.REC.gazeButtons();
  for (var k in B) if (G.pointIn(t.x, t.y, B[k])) return true;
  return false;
};
G.REC.updateGaze = function () {
  var R = G.REC;
  if (!R.lookOK) return;
  var g = null;
  if (G.hit('up')) g = 'screen';
  else if (G.hit('right')) g = 'obrien';
  else if (G.hit('down')) g = 'julia';
  else if (G.hit('left')) g = R.gaze === 'obrien' ? 'screen' : 'julia';
  var B = R.gazeButtons();
  for (var k in B) if (G.tapIn(B[k])) g = k;
  if (g && R.canSee(g)) R.look(g, true);
  // keep a walking figure in view
  if (R.steer && R.GAZE[R.gaze].who) G.world.camOverride = R.gazeCam(R.gaze);
};
G.REC.drawGaze = function (ctx) {
  var R = G.REC;
  if (!R.lookOK) return;
  var B = R.gazeButtons(), keys = { screen: '↑', obrien: '→', julia: '↓' }, about = G.flow.about();
  var first = B.screen;
  G.text(ctx, '시선', first.x + first.w / 2, first.y - 11, '#c9c4be', 'g9', '#0d0c12', 'center');
  for (var k in B) {
    var r = B[k], on = R.gaze === k;
    G.panel(ctx, on ? 'ui_plate' : 'ui_box', r.x, r.y, r.w, r.h, 5);
    G.text(ctx, (G.input.touchMode ? '' : keys[k] + ' ') + R.GAZE[k].label, r.x + 5, r.y + 2, on ? '#ffd98a' : '#a9a39a', 'g9');
    // the line being read is about what is over there
    var waiting = (about === k || (R.asides && R.asides[k])) && !on;
    if (waiting && Math.floor(G.t * 2.5) % 2 === 0) G.text(ctx, '●', r.x - 9, r.y + 1, '#e0a040', 'g9', '#0d0c12');
  }
};
// change the programme; the old picture melts into the new one
G.REC.show = function (mode, dur) {
  var T = G.REC.tv;
  if (T.mode === mode) return;
  T.prev = T.mode; T.mode = mode; T.k = 0; T.melt = dur || 0.7; T.t = 0;
};
G.REC.seatPos = function (r, k) { return [G.REC.SEAT_X[k], G.REC.ROW_Y[r]]; };

// --------------------------------------------------------------- the programme
// Everything on the screen is a hand-drawn picture from hate.art; the code
// only places them, cross-fades between them and lays scanlines over them.
G.REC.SLOGANS = ['전쟁은 평화다', '자유는 예속이다', '무지는 힘이다'];
G.drawHate = function (ctx, x, y) {
  var T = G.REC.tv, W = 102, H = 40;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, W, H); ctx.clip();
  G.rect(ctx, x, y, W, H, '#101828');
  if (T.prev && T.k < 1) {
    scene(T.prev, 1 - T.k);
    scene(T.mode, T.k);
  } else scene(T.mode, 1);
  // the hit of the dictionary: a white jolt
  var since = G.t - T.hit;
  if (since < 0.25) G.rect(ctx, x, y, W, H, 'rgba(230,240,255,' + (0.55 * (1 - since / 0.25)).toFixed(2) + ')');
  // scanlines and a slow rolling band
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (var j = 1; j < H; j += 2) ctx.fillRect(x, y + j, W, 1);
  var band = Math.floor((G.t * 14) % (H + 12)) - 6;
  ctx.fillStyle = 'rgba(190,220,255,0.06)';
  ctx.fillRect(x, y + band, W, 5);
  ctx.restore();

  function scene(m, a) {
    if (a <= 0) return;
    var talk = T.talk ? Math.floor(G.t * 5) % 2 : 0;
    if (m === 'idle') {
      G.text(ctx, '영사', x + W / 2, y + 13, 'rgba(127,177,214,' + (0.35 * a).toFixed(2) + ')', 'g11b', null, 'center');
    } else if (m === 'static') {
      // the grinding opening: the picture tears into bands
      ctx.save(); ctx.globalAlpha *= a;
      for (var i = 0; i < 8; i++) {
        var yy = (i * 5 + Math.floor(G.t * 40)) % H;
        G.rect(ctx, x, y + yy, W, 2, i % 2 ? '#3f7aa8' : '#24507a');
      }
      ctx.restore();
    } else if (m === 'gold') {
      G.draw(ctx, 'hs_gold_' + talk, x + 31, y, false, a);
    } else if (m === 'army') {
      // rows of soldiers swim up to the surface of the screen and vanish,
      // and are replaced by others exactly similar
      var s = G.t * 9;
      for (var r = 0; r < 4; r++) {
        var ry = y + H - ((s + r * 13) % 52);
        var fade = G.clamp((ry - y + 6) / 18, 0, 1);
        for (var c = 0; c < 9; c++) G.draw(ctx, 'hs_trooper', x - 4 + c * 13 + (r % 2) * 6, ry, false, a * fade * 0.9);
      }
      G.rect(ctx, x + 29, y, 44, H, 'rgba(16,24,40,' + (0.85 * a).toFixed(2) + ')');
      G.draw(ctx, 'hs_gold_' + talk, x + 31, y, false, a);
    } else if (m === 'sheep') {
      G.draw(ctx, 'hs_sheep_' + talk, x + 31, y, false, a);
    } else if (m === 'soldier') {
      G.draw(ctx, 'hs_soldier_' + (Math.floor(G.t * 9) % 2), x + 31, y, false, a);
    } else if (m === 'bb') {
      G.draw(ctx, 'hs_bb', x + 31, y, false, a);
    } else if (m === 'slogans') {
      // Big Brother's face seems to persist for several seconds on the screen
      if (T.ghost > 0) G.draw(ctx, 'hs_bb', x + 31, y, false, a * T.ghost * 0.5);
      var L = G.REC.SLOGANS;
      for (var n = 0; n < 3; n++) G.text(ctx, L[n], x + W / 2, y + 2 + n * 12, 'rgba(236,240,246,' + a.toFixed(2) + ')', 'g9', '#101828', 'center');
    }
  }
};

// --------------------------------------------------------------- map
(function () {
  // cubicle bays: each bay is a run of cubicle backs (64 wide) at y, the
  // desks against them, the chair row below, then a walkway (period 80)
  var W = 34, H = 26, BAYS = [96, 176, 256, 336], BLOCKS = [0, 416];
  var walls = [], ground = [];
  for (var y = 0; y < H; y++) {
    var wr = '', gr = '';
    for (var x = 0; x < W; x++) {
      wr += y === 0 ? '_' : y === 1 ? 't' : y < 4 ? 'm' : y === 4 ? 'b' : '.';
      gr += y < 5 ? '.' : String(1 + (x % 2) + 2 * ((y - 5) % 2));
    }
    walls.push(wr); ground.push(gr);
  }

  var props = [
    { id: 'bigscreen', spr: 'big_telescreen', x: 216, y: 18, layer: 'wall',
      overlay: function (ctx, x, y) { G.drawHate(ctx, x + 5, y + 5); },
      act: { fn: 'look', at: [0, 0, 112, 66], my: -6 },
      look: '홀 끝 벽의 큰 텔레스크린. 기록국 사람들은 이 앞에 모여 2분 증오를 치른다.' },
    { id: 'door_w', spr: 'rc_doors', x: 64, y: 16, layer: 'wall' },
    { id: 'door_e', spr: 'rc_doors', x: 432, y: 16, layer: 'wall',
      draw: function (ctx, x, y) { var f = G.doorFrame('records:door_e'); G.draw(ctx, f ? 'rcd_' + f : 'rc_doors', x, y); } },
    { id: 'clock', spr: 'rc_clock', x: 152, y: 26, layer: 'wall', act: { fn: 'look', at: [-4, 0, 24, 66] },
      look: '벽시계. 열한 시가 다 되어 간다.' },
  ];
  // the two rows of cubicles, west and east of the hall
  BLOCKS.forEach(function (bx) {
    BAYS.forEach(function (by, bi) {
      [0, 64].forEach(function (cx, ci) {
        var x = bx + cx, id = bx + '_' + bi + '_' + ci;
        props.push({ id: 'cb_' + id, spr: 'cb_back', x: x, y: by, foot: [0, 22, 64, 10],
          act: { fn: 'look', at: [6, 0, 52, 26], my: -8 },
          look: '칸막이 위로 기송관 두 개가 천장까지 올라가 있다. 큰 것은 신문, 작은 것은 쪽지. 구석에는 철망이 덮인 길쭉한 틈, 기억 구멍.' });
        props.push({ id: 'desk_' + id, spr: 'rc_desk', x: x + 12, y: by + 10, shadow: ['sh_prop_l', 3, 21], foot: [1, 15, 38, 10],
          act: { fn: 'rec_desk', at: [0, 8, 40, 18] } });
      });
      [0, 61, 122].forEach(function (dx) {
        props.push({ id: 'div_' + bx + '_' + bi + '_' + dx, spr: 'cb_div', x: bx + dx, y: by, foot: [0, 32, 6, 32] });
      });
    });
  });
  // a few chairs still pushed in at their desks (their owners are standing)
  [[416 + 24, 176 + 48], [480 + 24, 256 + 48], [0 + 24, 336 + 48]].forEach(function (c, i) {
    props.push({ id: 'cbchair_' + i, spr: 'rc_chair', x: c[0], y: c[1], shadow: ['sh_prop_s', 0, 9], foot: [0, 6, 16, 6] });
  });
  // the rows of chairs: under each seat its shadow; over whoever sits
  // there the chair's rail, posts and legs (or the whole empty chair)
  G.REC.PLAN.forEach(function (row, r) {
    row.forEach(function (who, k) {
      if (who === null) return;
      var fx = G.REC.SEAT_X[k], fy = G.REC.ROW_Y[r], key = r + ',' + k;
      var occupied = function () { return G.REC.occ && G.REC.occ[key]; };
      var shown = who === 'W' ? function () { return G.S.flags.wSeated; } : function () { return true; };
      props.push({ id: 'seatsh_' + key, spr: 'sh_prop_s', x: fx - 8, y: fy - 3, layer: 'floor', when: shown });
      props.push({ id: 'seat_' + key, x: fx - 8, y: fy - 11, w: 16, h: 12, sort: 12, foot: [0, 6, 16, 6],
        when: shown,
        draw: function (ctx, x, y) { G.draw(ctx, occupied() ? 'rc_chair_front' : 'rc_chair', x, y); } });
    });
  });
  // Winston's chair, still at his desk; he drags it out
  props.push({ id: 'w_chair', x: G.REC.DESK[0] + 12, y: G.REC.DESK[1] + 38, w: 16, h: 12, sort: 12, foot: [0, 6, 16, 6],
    when: function () { return !G.S.flags.wSeated; },
    ghost: function () { return G.S.flags.dragging; },
    draw: function (ctx, x, y) { G.draw(ctx, 'sh_prop_s', x, y + 9); G.draw(ctx, 'rc_chair', x, y); },
    act: { fn: 'rec_chair', at: [-2, -4, 20, 18], pri: 6 } });
  // the gap in the middle row where it goes
  props.push({ id: 'w_spot', x: 252, y: 165, w: 16, h: 12,
    when: function () { return G.S.flags.dragging; },
    draw: function () {},
    act: { fn: 'rec_place', at: [-6, -2, 28, 22], pri: 20 } });
  // the dictionary on the floor under the screen, after the girl threw it
  props.push({ id: 'dict_floor', spr: 'dictionary_1', x: 286, y: 94, layer: 'floor',
    when: function () { return G.S.flags.dictDown; } });

  G.defMap({
    id: 'records', name: '진리부 기록국', w: W, h: H, amb: 'records', floor: 'stone', void: '#2a2620',
    tiles: {
      '_': 'rc_cap_s', 't': 'rc_wall_t', 'm': 'rc_wall_m', 'b': 'rc_wall_b',
      '1': 'rc_fl_tl', '2': 'rc_fl_tr', '3': 'rc_fl_bl', '4': 'rc_fl_br',
    },
    layers: { walls: walls, ground: ground },
    spawns: {
      cubicle: [112, 236, 'left'],
      seat: [260, 176, 'up'],
    },
    warps: [],
    props: props,
    actors: function () { return G.REC.makeCrowd(); },
    // A windowless hall under electric light: an even, slightly dull
    // ambient, lamps over the cubicles and the floor, and the telescreen's
    // cold glow that grows and changes colour with the programme.
    light: function () {
      var T = G.REC.tv, on = T.mode !== 'idle';
      var tint = { idle: 'rgba(120,160,190,0.20)', static: 'rgba(150,190,230,0.40)', gold: 'rgba(120,170,220,0.42)',
        army: 'rgba(120,170,220,0.42)', sheep: 'rgba(150,190,230,0.45)', soldier: 'rgba(170,200,240,0.55)',
        bb: 'rgba(200,190,160,0.45)', slogans: 'rgba(170,190,210,0.38)' }[T.mode] || 'rgba(120,160,190,0.2)';
      var lights = [];
      [32, 96, 448, 512].forEach(function (lx) {
        BAYS.forEach(function (by) { lights.push({ x: lx, y: by + 44, r: 52, color: 'rgba(255,236,196,0.26)' }); });
      });
      [200, 272, 344].forEach(function (lx) {
        [136, 216, 296, 376].forEach(function (ly) { lights.push({ x: lx, y: ly, r: 64, color: 'rgba(255,236,196,0.18)' }); });
      });
      lights.push({ x: 272, y: 64, r: on ? 150 : 90, color: tint });
      return {
        ambient: on ? '#9a97a0' : '#b4b0aa',
        lights: lights,
        glows: [{ x: 272, y: 46, r: on ? 70 : 40, color: on ? 'rgba(150,200,240,0.16)' : 'rgba(150,200,240,0.07)' }],
      };
    },
    update: function (dt) { G.REC.update(dt); },
    drawFront: function (ctx) { G.REC.drawGaze(ctx); },
  });
})();

// --------------------------------------------------------------- the people
G.REC.makeCrowd = function () {
  var list = [], occ = G.REC.occ = {}, F = G.S.flags;
  G.REC.PLAN.forEach(function (row, r) {
    row.forEach(function (who, k) {
      var key = r + ',' + k, fx = G.REC.SEAT_X[k], fy = G.REC.ROW_Y[r];
      if (who === 'S') {                             // the sandy-haired woman, already in her place
        var s = new G.Actor({ id: 'sandy', x: fx, y: fy, dir: 'up', solid: false });
        s.kind = 'sandy'; s.row = r; s.seat = k; occ[key] = true; G.REC.idle(s);
        list.push(s); return;
      }
      if (!who || who.length !== 2) return;          // Winston, O'Brien and the girl are placed by the scene
      var a = new G.Actor({ id: 'c' + r + k, x: fx, y: fy, dir: 'up', solid: false });
      var build = G.REC.BUILD[r][k];
      a.kind = build && build !== 'bl' ? who + '_' + build : who; a.row = r; a.seat = k;
      if (G.REC.STANDING[key] && !F.hateOn) { a.y = fy + 7; a.standing = true; a.setPose([who + '_stand'], 1, true); }
      else { occ[key] = true; G.REC.idle(a); }
      list.push(a);
    });
  });
  return list;
};
// a seated person breathing, out of step with the rest
G.REC.idle = function (a, fps) {
  a.setPose([a.kind + '_hsit_0', a.kind + '_hsit_1'], fps || 0.45, true);
  a.poseT = ((a.row || 0) * 7 + (a.seat || 0) * 3) * 0.37;
};
G.REC.shout = function (a, fps) {
  a.setPose([a.kind + '_shout_0', a.kind + '_shout_1'], fps || 4, true);
  a.poseT = ((a.row || 0) * 5 + (a.seat || 0) * 3) * 0.11;
};
G.REC.crowd = function () { return G.world.actors.filter(function (a) { return a.kind && a.id[0] === 'c'; }); };
G.REC.sitDown = function (a) {
  var key = a.row + ',' + a.seat;
  a.y = G.REC.ROW_Y[a.row]; a.standing = false; G.REC.occ[key] = true; G.REC.idle(a);
};

// --------------------------------------------------------------- per-frame
G.REC.update = function (dt) {
  var T = G.REC.tv;
  T.t += dt;
  G.REC.updateGaze();
  if (T.k < 1) T.k = Math.min(1, T.k + dt / (T.melt || 0.7));
  if (T.mode === 'slogans' && T.ghost > 0) T.ghost = Math.max(0, T.ghost - dt / 5);
  // Goldstein's bleating voice under everything while he is on the screen
  if (T.talk) {
    G.REC.voiceT -= dt;
    if (G.REC.voiceT <= 0) {
      var line = G.REC.VOICE[G.REC.voiceN = ((G.REC.voiceN || 0) + 1) % G.REC.VOICE.length];
      G.REC.voiceT = G.audio.speak(line, { pitch: T.mode === 'sheep' ? 300 : 172, rate: 0.085, v: 0.55, hp: 600, lp: 2600 }) + 0.35;
      if (!G.audio.ready) G.REC.voiceT = 2;
    }
  }
  // the room shouting; people leaping up and down in their places
  var R = G.REC;
  if (R.roarV > 0) { R.roarT = (R.roarT || 0) - dt; if (R.roarT <= 0) { R.roarT = 1.7; G.audio.play('roar', { dur: 2.2, v: R.roarV, a: 0.3 }); } }
  G.world.actors.forEach(function (a) {
    if (!a.kind) return;
    if (a.flinch > 0) { a.flinch -= dt; a.bob = a.flinch > 0 ? 2 : 0; }
    else if (R.frenzy && a.id[0] === 'c') a.bob = -Math.round(Math.abs(Math.sin(G.t * 5.5 + a.seat * 1.7 + a.row)) * 2);
    else a.bob = 0;
  });
  // Winston's heels kicking the rung of his chair
  if (R.kick > 0) { R.kick -= dt; if (R.kick <= 0) { R.kick = 0.55; G.audio.play('thud', { f: 160, v: 0.25, lp: 900 }); } }
  // B-B! ... B-B!
  if (R.chant > 0) { R.chant -= dt; if (R.chant <= 0) { R.chant = 2.2; G.audio.play('chant', { v: R.chantV || 1 }); } }
  // the dull rhythmic tramp of the soldiers' boots
  if (T.mode === 'army' || (T.prev === 'army' && T.k < 1)) {
    G.REC.boots -= dt;
    if (G.REC.boots <= 0) { G.REC.boots = 0.46; G.audio.play('thud', { f: 70, v: 0.22, lp: 380 }); }
  }
  // Winston dragging his chair: it trails behind him, scraping
  var d = G.REC.drag;
  if (d) {
    var p = G.player, c = G.prop('w_chair');
    var off = { up: [0, 12], down: [0, -8], left: [14, 2], right: [-14, 2] }[p.dir] || [0, 12];
    var tx = p.x + off[0] - 8, ty = p.y + off[1] - 11;
    c.x = G.lerp(c.x, tx, Math.min(1, dt * 12)); c.y = G.lerp(c.y, ty, Math.min(1, dt * 12));
    d.scrape -= dt;
    if (p.moving && d.scrape <= 0) { d.scrape = 0.42; G.audio.play('chair', { dur: 0.4, v: 0.55 }); }
  }
};
// what the voice from the screen is heard to say (the subtitle-driven
// babble generator turns these into a bleating, tinny voice)
G.REC.VOICE = ['빅 브라더를 타도하라', '당의 독재를 끝내라', '유라시아와 즉시 평화를', '언론의 자유', '출판의 자유', '집회의 자유', '사상의 자유', '혁명은 배신당했다'];

// --------------------------------------------------------------- handlers
G.INTERACT.rec_desk = function (p) {
  var mine = Math.abs(p.x - (G.REC.DESK[0])) < 2 && Math.abs(p.y - G.REC.DESK[1]) < 2;
  G.run(function* () {
    yield G.narr(mine ? '그의 책상. 말하는 대로 받아 적는 스피크라이트, 오른쪽에 작은 기송관, 왼쪽에 신문이 오는 큰 기송관. 손 닿는 곳에 기억 구멍.'
      : '누군가의 책상. 스피크라이트와 철사 바구니. 의자는 벌써 홀 가운데로 끌려 나갔다.');
  });
};
G.INTERACT.rec_chair = function () {
  if (G.S.flags.dragging) return;
  G.S.flags.dragging = true;
  G.REC.drag = { scrape: 0 };
  G.audio.play('chair', { dur: 0.5, v: 0.7 });
  G.CH1.obj('chair2');
};
G.INTERACT.rec_place = function () { if (G.CH1.sitForHate) G.CH1.sitForHate(); };

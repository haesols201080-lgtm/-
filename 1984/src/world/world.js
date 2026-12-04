// World: hand-authored maps, props, actors, collision, depth sorting,
// camera, lighting and transitions.
'use strict';
G.MAPS = {};
G.defMap = function (def) { G.MAPS[def.id] = def; return def; };

G.world = {
  map: null, actors: [], props: [], cam: { x: 0, y: 0 }, solid: null,
  fade: 0, fadeTarget: 0, fadeSpeed: 3, tint: null, shake: 0, particles: [],
  focus: null,                                   // actor the camera follows
  camOverride: null,                             // {x,y} target in cutscenes
};

// ------------------------------------------------------------------ map building
G.RIM = { wall_cap: 1, wall_cap_s: 1 };
G.buildMap = function (def) {
  var W = def.w, H = def.h, T = G.TILE;
  var m = { def: def, id: def.id, w: W, h: H, pw: W * T, ph: H * T, layers: {}, solid: new Uint8Array(W * H), surface: null };
  ['ground', 'walls', 'over'].forEach(function (L) {
    var rows = def.layers[L];
    var grid = new Array(W * H);
    if (rows) {
      if (rows.length !== H) console.error(def.id + ': layer ' + L + ' has ' + rows.length + ' rows, expected ' + H);
      for (var y = 0; y < H; y++) {
        var r = rows[y] || '';
        if (r.length !== W) console.error(def.id + ': layer ' + L + ' row ' + y + ' width ' + r.length + ' != ' + W);
        for (var x = 0; x < W; x++) {
          var c = r[x];
          var t = (c === undefined || c === ' ' || c === '.') ? null : def.tiles[c];
          if (t === undefined) { console.error(def.id + ': unknown tile char ' + c + ' in ' + L); t = null; }
          grid[y * W + x] = t ? (Array.isArray(t) ? t : [t]) : null;
          if (L === 'walls' && t) {
            var pass = (Array.isArray(t) ? t : [t]).every(function (n) { var s = G.spr(n); return s && s.meta.pass; });
            if (!pass) m.solid[y * W + x] = 1;
          }
        }
      }
    }
    m.layers[L] = grid;
  });
  if (def.solid) for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var c = def.solid[y][x];
    if (c === '#') m.solid[y * W + x] = 1; else if (c === 'o') m.solid[y * W + x] = 0;
  }
  if (def.surface) {
    m.surface = def.surface;
  }
  return m;
};

// ------------------------------------------------------------------ props
G.Prop = function (map, d) {
  this.d = d; this.id = d.id; this.map = map;
  this.x = d.x !== undefined ? d.x : d.tx * G.TILE;
  this.y = d.y !== undefined ? d.y : d.ty * G.TILE;
  if (d.dx) this.x += d.dx; if (d.dy) this.y += d.dy;
  this.spr = d.spr; this.flip = !!d.flip;
  this.key = map + ':' + d.id;
  var s = (this.spr && G.spr(this.spr)) || { w: 16, h: 16 };
  this.w = d.w || s.w; this.h = d.h || s.h;
  this.layer = d.layer || 'sort';    // 'floor' | 'wall' | 'sort' | 'top'
  this.hidden = !!d.hidden;
};
G.Prop.prototype.state = function () {
  var S = G.S.objs;
  if (!S[this.key]) S[this.key] = G.copy(this.d.state || {});
  return S[this.key];
};
G.Prop.prototype.footRect = function () {
  var f = this.d.foot; if (!f || (this.d.ghost && this.d.ghost.call(this))) return null;
  return { x: this.x + f[0], y: this.y + f[1], w: f[2], h: f[3] };
};
G.Prop.prototype.actRect = function () {
  var a = this.d.act; if (!a) return null;
  var r = a.at || this.d.foot || [0, 0, this.w, this.h];
  return { x: this.x + r[0] - 3, y: this.y + r[1] - 3, w: r[2] + 6, h: r[3] + 6 };
};
G.Prop.prototype.sortY = function () {
  if (this.d.sort !== undefined) return this.y + this.d.sort;
  var f = this.d.foot; return f ? this.y + f[1] + f[3] : this.y + this.h;
};
G.Prop.prototype.frameName = function () {
  var d = this.d;
  if (d.frame) return d.frame.call(this, this.state());
  if (d.anim) { var a = d.anim; return a.frames[Math.floor(G.t * a.fps + (a.off || 0)) % a.frames.length]; }
  return this.spr;
};
G.Prop.prototype.visible = function () {
  if (this.hidden) return false;
  if (this.d.when && !this.d.when.call(this, this.state())) return false;
  return true;
};
G.Prop.prototype.draw = function (ctx, cx, cy) {
  var sh = this.d.shadow;   // [sprite, dx, dy]: a soft shadow on the floor
  if (sh) G.draw(ctx, sh[0], this.x - cx + sh[1], this.y - cy + sh[2]);
  if (this.d.draw) return this.d.draw.call(this, ctx, this.x - cx, this.y - cy, this.state());
  if (this.spr || this.d.frame || this.d.anim) G.draw(ctx, this.frameName(), this.x - cx, this.y - cy, this.flip);
  if (this.d.overlay) this.d.overlay.call(this, ctx, this.x - cx, this.y - cy, this.state());
};

// ------------------------------------------------------------------ actors
G.Actor = function (o) {
  this.id = o.id; this.base = o.base; this.x = o.x || 0; this.y = o.y || 0; this.dir = o.dir || 'down';
  this.speed = o.speed || 52; this.frame = 0; this.dist = 0; this.moving = false;
  this.pose = null; this.poseT = 0; this.visible = o.visible !== false; this.alpha = 1;
  this.path = null; this.onArrive = null; this.name = o.name; this.portrait = o.portrait;
  this.surfaceOverride = null; this.carry = null; this.emote = null; this.solid = o.solid !== false;
  this.talk = o.talk; this.schedule = o.schedule || null; this.schedIdx = -1;
  this.bob = 0; this.stepSfx = o.stepSfx !== false; this.lookAt = null; this.sitOn = null;
  this.shadow = o.shadow !== false;
};
G.Actor.prototype.box = function (x, y) {
  x = x === undefined ? this.x : x; y = y === undefined ? this.y : y;
  return { x: x - 5, y: y - 4, w: 10, h: 5 };
};
G.Actor.prototype.spriteName = function () {
  if (this.pose) {
    var p = this.pose;
    var f = p.frames[Math.min(p.frames.length - 1, Math.floor(this.poseT * (p.fps || 6))) % (p.loop === false ? 999 : p.frames.length)];
    if (p.loop === false) f = p.frames[Math.min(p.frames.length - 1, Math.floor(this.poseT * (p.fps || 6)))];
    return f;
  }
  var d = this.dir === 'left' ? 'right' : this.dir;
  var seq = [0, 1, 0, 2];
  var fr = this.moving ? seq[this.frame % 4] : 0;
  return this.base + '_' + d + '_' + fr;
};
G.Actor.prototype.setPose = function (frames, fps, loop, flip) {
  if (!frames) { this.pose = null; return; }
  this.pose = { frames: frames, fps: fps, loop: loop, flip: flip }; this.poseT = 0;
};
G.Actor.prototype.draw = function (ctx, cx, cy) {
  if (!this.visible) return;
  var n = this.spriteName(), s = G.spr(n);
  if (!s) return;
  var flip = this.pose ? !!this.pose.flip : this.dir === 'left';
  var ax = s.ax || 8; if (flip && s.ax) ax = s.w - s.ax;
  var x = Math.round(this.x - cx - ax), y = Math.round(this.y - cy - (s.ay || 31) + this.bob);
  if (this.shadow && !this.pose) G.draw(ctx, 'shadow_actor', Math.round(this.x - cx) - 7, Math.round(this.y - cy) - 3);
  if (this.carry && this.dir === 'up') G.draw(ctx, this.carry, x + (this.carryDx || 0), y + 12);
  G.draw(ctx, n, x, y, flip, this.alpha);
  if (this.carry && this.dir !== 'up') G.draw(ctx, this.carry, x + (this.carryDx || 0), y + 13);
  if (this.emote) G.draw(ctx, 'emote_' + this.emote, x + 4, y - 9 + Math.round(Math.sin(G.t * 4)));
};
G.Actor.prototype.sortY = function () { return this.y + (this.sortBias || 0); };

// movement with collision (axis-separated, with corner nudging)
G.blocked = function (r, self) {
  var M = G.world.map, T = G.TILE;
  if (r.x < 0 || r.y < 0 || r.x + r.w > M.pw || r.y + r.h > M.ph) return true;
  var x0 = Math.floor(r.x / T), x1 = Math.floor((r.x + r.w - 1) / T), y0 = Math.floor(r.y / T), y1 = Math.floor((r.y + r.h - 1) / T);
  for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) if (M.solid[y * M.w + x]) return true;
  var P = G.world.props;
  for (var i = 0; i < P.length; i++) {
    var p = P[i]; if (!p.visible()) continue;
    var f = p.footRect(); if (f && G.rectsOverlap(r, f)) return true;
  }
  var A = G.world.actors;
  for (i = 0; i < A.length; i++) {
    var a = A[i];
    if (a === self || !a.visible || !a.solid || !self.solid || a.pose) continue;
    if (G.rectsOverlap(r, { x: a.x - 4, y: a.y - 3, w: 8, h: 3 })) return true;
  }
  return false;
};
G.Actor.prototype.tryMove = function (dx, dy) {
  var moved = false;
  if (dx) {
    if (!G.blocked(this.box(this.x + dx, this.y), this)) { this.x += dx; moved = true; }
    else if (!dy) { // corner nudge vertically
      for (var n = 1; n <= 5; n++) {
        if (!G.blocked(this.box(this.x + dx, this.y - n), this) && !G.blocked(this.box(this.x, this.y - n), this)) { this.y -= Math.min(1, Math.abs(dx)); moved = true; break; }
        if (!G.blocked(this.box(this.x + dx, this.y + n), this) && !G.blocked(this.box(this.x, this.y + n), this)) { this.y += Math.min(1, Math.abs(dx)); moved = true; break; }
      }
    }
  }
  if (dy) {
    if (!G.blocked(this.box(this.x, this.y + dy), this)) { this.y += dy; moved = true; }
    else if (!dx) {
      for (n = 1; n <= 5; n++) {
        if (!G.blocked(this.box(this.x - n, this.y + dy), this) && !G.blocked(this.box(this.x - n, this.y), this)) { this.x -= Math.min(1, Math.abs(dy)); moved = true; break; }
        if (!G.blocked(this.box(this.x + n, this.y + dy), this) && !G.blocked(this.box(this.x + n, this.y), this)) { this.x += Math.min(1, Math.abs(dy)); moved = true; break; }
      }
    }
  }
  return moved;
};
G.Actor.prototype.surface = function () {
  if (this.surfaceOverride) return this.surfaceOverride;
  var M = G.world.map, def = M.def;
  if (M.surface) {
    var tx = Math.floor(this.x / G.TILE), ty = Math.floor((this.y - 2) / G.TILE);
    var c = (M.surface[ty] || '')[tx];
    if (c && def.surfaces && def.surfaces[c]) return def.surfaces[c];
  }
  return def.floor || 'pave';
};
G.Actor.prototype.step = function (dt, mx, my) {
  // mx,my: desired direction (-1..1)
  // on a flight of stairs: shorter, heavier steps, the body rising tread by tread
  var onStair = this.surface() === 'stair';
  var sp = this.speed * (this.speedMul || 1) * (onStair ? 0.6 : 1) * dt;
  if (!onStair && this._stair) { this._stair = false; this.bob = 0; }
  if (mx || my) {
    if (Math.abs(mx) > Math.abs(my) + 0.05) this.dir = mx > 0 ? 'right' : 'left';
    else if (Math.abs(my) > 0.05) this.dir = my > 0 ? 'down' : 'up';
    var ox = this.x, oy = this.y;
    this.tryMove(mx * sp, 0); this.tryMove(0, my * sp);
    var d = Math.abs(this.x - ox) + Math.abs(this.y - oy);
    this.moving = d > 0.01 || true;
    this.dist += d > 0.01 ? d : sp * 0.35;
    var nf = Math.floor(this.dist / (onStair ? 5 : 7));
    if (nf !== this.frame) {
      this.frame = nf;
      if (onStair) { this._stair = true; this.bob = (this.dir === 'up' || this.dir === 'down') ? -(nf % 2) : 0; }
      if (this.stepSfx && (nf % 2 === 1) && this.onScreen()) G.audio.play('step', { surface: this.surface(), alt: nf % 4 === 1, v: this === G.player ? 1 : 0.5 });
    }
  } else { this.moving = false; this.frame = 0; this.dist = 0; if (this._stair) this.bob = 0; }
};
G.Actor.prototype.onScreen = function () {
  var c = G.world.cam;
  return this.x > c.x - 20 && this.x < c.x + G.screen.W + 20 && this.y > c.y - 10 && this.y < c.y + G.screen.H + 40;
};
G.Actor.prototype.update = function (dt) {
  if (this.pose) { this.poseT += dt; return; }
  if (this.path && this.path.length) {
    var p = this.path[0], dx = p[0] - this.x, dy = p[1] - this.y, d = Math.sqrt(dx * dx + dy * dy);
    var sp = this.speed * (this.speedMul || 1) * dt;
    if (d <= sp + 0.01) {
      this.x = p[0]; this.y = p[1]; this.path.shift();
      if (!this.path.length) { this.path = null; this.moving = false; this.frame = 0; if (p[2]) this.dir = p[2]; var cb = this.onArrive; this.onArrive = null; if (cb) cb(); }
      else this.step(0, dx / d, dy / d);
    } else {
      if (Math.abs(dx) > Math.abs(dy)) this.dir = dx > 0 ? 'right' : 'left'; else this.dir = dy > 0 ? 'down' : 'up';
      this.x += dx / d * sp; this.y += dy / d * sp;
      this.moving = true; this.dist += sp;
      var nf = Math.floor(this.dist / 7);
      if (nf !== this.frame) { this.frame = nf; if (this.stepSfx && nf % 2 === 1 && this.onScreen()) G.audio.play('step', { surface: this.surface(), alt: nf % 4 === 1, v: 0.45 }); }
    }
  }
};
// grid A* (4-neighbour) for NPC routes inside hand-made maps
G.findPath = function (sx, sy, tx, ty, self) {
  var M = G.world.map, T = G.TILE, W = M.w, H = M.h;
  var blocked = new Uint8Array(W * H);
  for (var i = 0; i < W * H; i++) blocked[i] = M.solid[i];
  G.world.props.forEach(function (p) {
    var f = p.footRect(); if (!f || !p.visible()) return;
    for (var y = Math.floor(f.y / T); y <= Math.floor((f.y + f.h - 1) / T); y++)
      for (var x = Math.floor(f.x / T); x <= Math.floor((f.x + f.w - 1) / T); x++) if (x >= 0 && y >= 0 && x < W && y < H) blocked[y * W + x] = 1;
  });
  var s = [Math.floor(sx / T), Math.floor((sy - 2) / T)], t = [Math.floor(tx / T), Math.floor((ty - 2) / T)];
  blocked[s[1] * W + s[0]] = 0; blocked[t[1] * W + t[0]] = 0;
  var open = [[s[0], s[1]]], came = {}, g = {}; g[s[1] * W + s[0]] = 0;
  var key = function (x, y) { return y * W + x; };
  var guard = 0;
  while (open.length && guard++ < 4000) {
    open.sort(function (a, b) { return (g[key(a[0], a[1])] + Math.abs(a[0] - t[0]) + Math.abs(a[1] - t[1])) - (g[key(b[0], b[1])] + Math.abs(b[0] - t[0]) + Math.abs(b[1] - t[1])); });
    var c = open.shift();
    if (c[0] === t[0] && c[1] === t[1]) {
      var path = [], k = key(c[0], c[1]);
      while (k !== key(s[0], s[1])) { path.unshift([(k % W) * T + 8, Math.floor(k / W) * T + 12]); k = came[k]; }
      if (path.length) path[path.length - 1] = [tx, ty];
      else path.push([tx, ty]);
      return path;
    }
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var nx = c[0] + d[0], ny = c[1] + d[1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || blocked[key(nx, ny)]) return;
      var ng = g[key(c[0], c[1])] + 1;
      if (g[key(nx, ny)] === undefined || ng < g[key(nx, ny)]) { g[key(nx, ny)] = ng; came[key(nx, ny)] = key(c[0], c[1]); open.push([nx, ny]); }
    });
  }
  return [[tx, ty]];
};
G.Actor.prototype.goTo = function (tx, ty, dir, cb, direct) {
  this.pose = null;
  this.path = direct ? [[tx, ty, dir]] : G.findPath(this.x, this.y, tx, ty, this);
  if (dir) this.path[this.path.length - 1][2] = dir;
  this.onArrive = cb || null;
};

// ------------------------------------------------------------------ map lifecycle
G.enterMap = function (id, spawn) {
  var def = G.MAPS[id];
  if (!def) { console.error('no map', id); return; }
  var W = G.world;
  W.map = G.buildMap(def);
  W.props = (def.props || []).map(function (d) { return new G.Prop(id, d); });
  W.actors = [G.player];
  W.particles = [];
  if (def.actors) def.actors().forEach(function (a) { W.actors.push(a); });
  var sp = spawn && (typeof spawn === 'string' ? def.spawns[spawn] : spawn);
  if (sp) { G.player.x = sp[0]; G.player.y = sp[1]; if (sp[2]) G.player.dir = sp[2]; }
  G.player.path = null; G.player.pose = null;
  G.S.map = id;
  G.hud.eye = null; G.hud.captions = [];
  W.focus = G.player; W.camOverride = null;
  G.snapCamera();
  G.audio.ambience(def.amb || 'silence');
  if (def.enter) def.enter();
  G.events.emit('enter', id);
};
G.snapCamera = function () { var c = G.camTarget(); G.world.cam.x = c.x; G.world.cam.y = c.y; };
G.camTarget = function () {
  var W = G.world, M = W.map, S = G.screen;
  var f = W.camOverride || (W.focus ? { x: W.focus.x, y: W.focus.y - 14 } : { x: 0, y: 0 });
  var x = f.x - S.W / 2, y = f.y - S.H / 2;
  if (M.pw <= S.W) x = (M.pw - S.W) / 2; else x = G.clamp(x, 0, M.pw - S.W);
  if (M.ph <= S.H) y = (M.ph - S.H) / 2; else y = G.clamp(y, 0, M.ph - S.H);
  return { x: x, y: y };
};

// warps: walking into a warp rect changes map (with a fade)
G.checkWarps = function () {
  var def = G.world.map.def, p = G.player, T = G.TILE;
  if (!def.warps || G.world.transit) return;
  var inAny = false;
  for (var i = 0; i < def.warps.length; i++) {
    var w = def.warps[i];
    var r = { x: w.x * T, y: w.y * T, w: (w.w || 1) * T, h: (w.h || 1) * T };
    if (G.pointIn(p.x, p.y - 2, r)) {
      if (w === G._denied) inAny = true;
      if (w.when && !w.when()) {
        if (w.deny && G._denied !== w && (!w.need || p.dir === w.need)) { G._denied = w; w.deny(); }
        continue;
      }
      if (w.need && p.dir !== w.need) continue;
      if (w.go) { w.go(w); return; }
      if (w.door) { G.useDoor(w); return; }
      G.warpTo(w.to, w.at, w);
      return;
    }
  }
  if (!inAny) G._denied = null;
};
G.warpTo = function (map, at, w) {
  var W = G.world;
  W.transit = true;
  G.player.moving = false;
  if (w && w.sfx) G.audio.play(w.sfx[0], w.sfx[1] || {});
  G.fadeOut(0.35, function () {
    if (w && w.before) w.before();
    var spawn = at && Array.isArray(at) ? [at[0] * G.TILE + 8, at[1] * G.TILE + 12, w && w.dir] : at;
    G.enterMap(map, spawn);
    if (w && w.after) w.after();
    G.fadeIn(0.35, function () { W.transit = false; });
  });
};
// ------------------------------------------------------------------ doors
// A door is drawn closed by its tile; while it moves, its prop draws the
// opening frames over it.  Using one: the walker turns to it and reaches for
// the handle, the leaf swings, he goes through; on the far side the door he
// came out of stands open behind him and swings shut.
G.doorAnim = {};
G.doorFrame = function (key) {
  var s = G.doorAnim[key]; if (!s) return 0;
  var k = (G.t - s.t) / 0.09;
  if (s.open) return k < 0 ? 0 : Math.min(2, 1 + Math.floor(k));
  if (k < 0) return 2;
  var f = 2 - Math.floor(k);
  if (f <= 0) { delete G.doorAnim[key]; if (s.shut) G.audio.play(s.shut[0], s.shut[1] || {}); return 0; }
  return f;
};
G.doorProp = function (id, x, y, frames, extra) {
  var d = { id: id, spr: null, x: x, y: y, w: 16, h: 16, layer: 'wall',
    draw: function (ctx, sx, sy) { var f = G.doorFrame(this.map + ':' + this.id); if (f) G.draw(ctx, frames + f, sx, sy); } };
  for (var k in extra || {}) d[k] = extra[k];
  return d;
};
G.useDoor = function (w) {
  var W = G.world, p = G.player, from = W.map.id, key = from + ':' + w.door;
  W.transit = true; p.moving = false; p.path = null; p.frame = 0;
  p.dir = w.need || p.dir;
  var reach = p.base === 'winston' && (p.dir === 'up' || p.dir === 'down') ? 'winston_reach_' + p.dir : null;
  G.run(function* () {
    if (reach) p.setPose([reach], 1, true);
    G.audio.play('click', { v: 0.5 });
    yield 0.22;
    G.doorAnim[key] = { t: G.t, open: true };
    if (w.sfx) G.audio.play(w.sfx[0], w.sfx[1] || {});
    yield 0.3;
    p.setPose(null);
    var dy = p.dir === 'up' ? -12 : p.dir === 'down' ? 12 : 0, dx = p.dir === 'left' ? -12 : p.dir === 'right' ? 12 : 0;
    p.path = [[p.x + dx, p.y + dy, p.dir]];
    yield 0.25;
    var ww = {}; for (var k in w) ww[k] = w[k];
    ww.sfx = null;
    ww.after = function () {
      G.doorAnim = {};
      var P = G.player;
      if (w.destDoor) {
        G.doorAnim[w.to + ':' + w.destDoor] = { t: G.t + 0.55, open: false, shut: w.shut || ['thud', { v: 0.5 }] };
        // step out of the doorway
        var tx = P.x, ty = P.y;
        P.y += P.dir === 'up' ? 12 : P.dir === 'down' ? -12 : 0;
        P.x += P.dir === 'left' ? 12 : P.dir === 'right' ? -12 : 0;
        P.path = [[tx, ty, P.dir]];
      }
      if (w.after) w.after();
    };
    G.warpTo(w.to, w.at, ww);
  });
};

// (if the screen is already there, the callback runs at once)
G.fadeTo = function (target, dur, cb) {
  var W = G.world; W.fadeSpeed = 1 / (dur || 0.4); W.fadeTarget = target;
  if (W.fade === target) { W.fadeCb = null; if (cb) cb(); } else W.fadeCb = cb;
};
G.fadeOut = function (dur, cb) { G.fadeTo(1, dur, cb); };
G.fadeIn = function (dur, cb) { G.fadeTo(0, dur, cb); };

// ------------------------------------------------------------------ update
G.updateWorld = function (dt, controllable) {
  var W = G.world;
  if (!W.map) return;
  var p = G.player;
  if (controllable && !W.transit && !p.pose && !p.path) {
    var mv = G.input.move;
    p.speedMul = (G.player.speedMulBase || 1) * (G.held('slow') ? 0.5 : 1);
    p.step(dt, mv.x, mv.y);
    G.checkWarps();
  } else if (!p.path && !p.pose) { p.moving = false; p.frame = 0; }
  W.actors.forEach(function (a) { a.update(dt); });
  if (G.LIFE) G.LIFE.update(dt);
  if (W.map.def.update) W.map.def.update(dt);
  // particles (weather, dust) — simple physics, visuals only
  for (var i = W.particles.length - 1; i >= 0; i--) {
    var q = W.particles[i]; q.t += dt;
    if (q.t > q.life) { W.particles.splice(i, 1); continue; }
    if (q.update) q.update(q, dt); else { q.x += q.vx * dt; q.y += q.vy * dt; }
  }
  // camera
  var c = G.camTarget(), k = 1 - Math.pow(0.0006, dt);
  W.cam.x = G.lerp(W.cam.x, c.x, k); W.cam.y = G.lerp(W.cam.y, c.y, k);
  if (Math.abs(W.cam.x - c.x) < 0.3) W.cam.x = c.x;
  if (Math.abs(W.cam.y - c.y) < 0.3) W.cam.y = c.y;
  // fade
  if (W.fade !== W.fadeTarget) {
    W.fade = G.approach(W.fade, W.fadeTarget, W.fadeSpeed * dt);
    if (W.fade === W.fadeTarget && W.fadeCb) { var cb = W.fadeCb; W.fadeCb = null; cb(); }
  }
  if (W.shake > 0) W.shake = Math.max(0, W.shake - dt * 8);
};

// the interactable thing in front of the player (Stardew-like reach)
G.findInteract = function () {
  var p = G.player, W = G.world;
  var fx = p.x, fy = p.y - 3, reach = 11;
  if (p.dir === 'up') fy -= reach; else if (p.dir === 'down') fy += reach - 2; else if (p.dir === 'left') fx -= reach; else fx += reach;
  var best = null, bd = 1e9;
  W.props.forEach(function (pr) {
    if (!pr.d.act || !pr.visible()) return;
    if (pr.d.act.when && !pr.d.act.when.call(pr, pr.state())) return;
    var r = pr.actRect();
    if (G.pointIn(fx, fy, r) || G.pointIn(p.x, p.y - 3, r)) {
      var cx = r.x + r.w / 2, cy = r.y + r.h / 2, d = Math.abs(cx - fx) + Math.abs(cy - fy) - (pr.d.act.pri || 0);
      if (d < bd) { bd = d; best = pr; }
    }
  });
  W.actors.forEach(function (a) {
    if (a === p || !a.visible || !a.talk) return;
    var d = Math.abs(a.x - fx) + Math.abs(a.y - 4 - fy);
    if (d < 14 && d < bd) { bd = d; best = a; }
  });
  // a door: the use button opens it as well as walking into it does
  (W.map.def.warps || []).forEach(function (w) {
    if (!w.door) return;
    var r = G.doorRect(w);
    if (G.pointIn(fx, fy, r) || G.pointIn(p.x, p.y - 3, r)) {
      var d = Math.abs(r.x + r.w / 2 - fx) + Math.abs(r.y + r.h / 2 - fy) - 4;
      if (d < bd) { bd = d; best = { door: w, rect: r }; }
    }
  });
  return best;
};
// where a door can be reached from: its warp tiles and the step in front
G.doorRect = function (w) {
  var T = G.TILE, r = { x: w.x * T - 2, y: w.y * T - 2, w: (w.w || 1) * T + 4, h: (w.h || 1) * T + 4 };
  if (w.need === 'up') r.h += 14; else if (w.need === 'down') { r.y -= 14; r.h += 14; }
  else if (w.need === 'left') r.w += 14; else if (w.need === 'right') { r.x -= 14; r.w += 14; }
  return r;
};

// ------------------------------------------------------------------ draw
G.drawWorld = function (ctx) {
  var W = G.world, M = W.map, S = G.screen, T = G.TILE;
  if (!M) return;
  var cx = Math.round(W.cam.x + (W.shake ? Math.sin(G.t * 60) * W.shake : 0)), cy = Math.round(W.cam.y + (W.shake ? Math.cos(G.t * 53) * W.shake * 0.6 : 0));
  G.rect(ctx, 0, 0, S.W, S.H, M.def.void || '#0d0c12');
  if (M.def.drawBack) M.def.drawBack(ctx, cx, cy);
  var x0 = Math.max(0, Math.floor(cx / T)), y0 = Math.max(0, Math.floor(cy / T));
  var x1 = Math.min(M.w - 1, Math.floor((cx + S.W) / T)), y1 = Math.min(M.h - 1, Math.floor((cy + S.H) / T));
  function layer(L) {
    var g = M.layers[L];
    for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
      var t = g[y * M.w + x]; if (!t) continue;
      for (var k = 0; k < t.length; k++) G.draw(ctx, t[k], x * T - cx, y * T - cy);
    }
  }
  layer('ground');
  W.props.forEach(function (p) { if (p.layer === 'floor' && p.visible()) p.draw(ctx, cx, cy); });
  // cast shadows lying on the ground (hand-placed per map, by the sun's place)
  if (M.def.shade) M.def.shade.forEach(function (r) { ctx.globalAlpha = r[4]; G.rect(ctx, Math.round(r[0] - cx), Math.round(r[1] - cy), r[2], r[3], '#0d0c12'); });
  ctx.globalAlpha = 1;
  layer('walls');
  // the top of a wall gets a lit rim and a dark edge wherever it meets open floor
  var Lw = M.layers.walls, Lg = M.layers.ground;
  for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
    var t = Lw[y * M.w + x]; if (!t || !G.RIM[t[0]]) continue;
    var open = function (xx, yy) { return xx >= 0 && yy >= 0 && xx < M.w && yy < M.h && !Lw[yy * M.w + xx] && Lg[yy * M.w + xx]; };
    var px = x * T - cx, py = y * T - cy;
    if (open(x - 1, y)) { G.rect(ctx, px, py, 1, T, '#1b1a23'); G.rect(ctx, px + 1, py, 1, T, '#6f6e7a'); }
    if (open(x + 1, y)) { G.rect(ctx, px + T - 1, py, 1, T, '#1b1a23'); G.rect(ctx, px + T - 2, py, 1, T, '#555462'); }
    if (open(x, y - 1)) { G.rect(ctx, px, py, T, 1, '#1b1a23'); G.rect(ctx, px, py + 1, T, 1, '#6f6e7a'); }
    if (open(x, y + 1) && t[0] === 'wall_cap') { G.rect(ctx, px, py + T - 1, T, 1, '#1b1a23'); G.rect(ctx, px, py + T - 2, T, 1, '#555462'); }
  }
  W.props.forEach(function (p) { if (p.layer === 'wall' && p.visible()) p.draw(ctx, cx, cy); });
  var list = [];
  W.props.forEach(function (p) { if (p.layer === 'sort' && p.visible()) list.push(p); });
  W.actors.forEach(function (a) { if (a.visible) list.push(a); });
  list.sort(function (a, b) { return a.sortY() - b.sortY(); });
  list.forEach(function (o) {
    var r = o.x - cx;
    if (r < -64 || r > S.W + 64) return;
    o.draw(ctx, cx, cy);
  });
  layer('over');
  W.props.forEach(function (p) { if (p.layer === 'top' && p.visible()) p.draw(ctx, cx, cy); });
  W.particles.forEach(function (q) { if (q.draw) q.draw(ctx, q, cx, cy); });
  G.drawLighting(ctx, cx, cy);
  if (M.def.drawFront) M.def.drawFront(ctx, cx, cy);
  // interaction marker
  if (G.state === 'world' && !G.cutscene && !W.transit && G.ui.stack.length === 0) {
    var it = G.findInteract();
    if (it) {
      var ix, iy;
      if (it instanceof G.Actor) { ix = it.x - 4; iy = it.y - 44; }
      else if (it.door) { ix = (it.door.x + (it.door.w || 1) / 2) * G.TILE - 4; iy = it.door.y * G.TILE + (it.door.need === 'up' ? -26 : -10); }
      else { var r = it.actRect(); ix = r.x + r.w / 2 - 4; iy = (it.d.act.my !== undefined ? it.y + it.d.act.my : r.y - 10); }
      G.draw(ctx, 'mark_act', ix - cx, iy - cy + Math.round(Math.sin(G.t * 5)));
    }
  }
};

// ------------------------------------------------------------------ lighting
// Each map gives an ambient colour (from the clock) and a list of lights.
// The light map is multiplied over the scene; glows are added on top.
G.drawLighting = function (ctx, cx, cy) {
  var M = G.world.map, def = M.def, S = G.screen;
  if (!def.light) return;
  var L = def.light(G.S.clock.min);
  if (!L) return;
  var lc = G._lightCanvas || (G._lightCanvas = document.createElement('canvas'));
  if (lc.width !== S.W || lc.height !== S.H) { lc.width = S.W; lc.height = S.H; }
  var x = lc.getContext('2d');
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = L.ambient; x.fillRect(0, 0, S.W, S.H);
  x.globalCompositeOperation = 'lighter';
  (L.lights || []).forEach(function (l) {
    var lx = l.x - cx, ly = l.y - cy;
    if (lx < -l.r * 2 || lx > S.W + l.r * 2 || ly < -l.r * 2 || ly > S.H + l.r * 2) return;
    if (l.poly) {
      x.fillStyle = l.color;
      x.beginPath();
      l.poly.forEach(function (pt, i) { var px = pt[0] - cx, py = pt[1] - cy; if (i) x.lineTo(px, py); else x.moveTo(px, py); });
      x.closePath(); x.fill();
      return;
    }
    var gr = x.createRadialGradient(lx, ly, 0, lx, ly, l.r);
    gr.addColorStop(0, l.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
  });
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(lc, 0, 0);
  ctx.restore();
  if (L.glows) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    L.glows.forEach(function (gl) {
      var gx = gl.x - cx, gy = gl.y - cy;
      var gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, gl.r);
      gr.addColorStop(0, gl.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.fillRect(gx - gl.r, gy - gl.r, gl.r * 2, gl.r * 2);
    });
    ctx.restore();
  }
};

// ------------------------------------------------------------------ tiny event bus
G.events = {
  h: {},
  on: function (k, f) { (this.h[k] = this.h[k] || []).push(f); },
  emit: function (k, a, b) { (this.h[k] || []).slice().forEach(function (f) { f(a, b); }); },
};
G.prop = function (id) { return G.world.props.find(function (p) { return p.id === id; }); };
G.actor = function (id) { return G.world.actors.find(function (a) { return a.id === id; }); };

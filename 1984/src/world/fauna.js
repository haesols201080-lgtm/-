// Creatures about the place [보충]: pigeons on the square that burst up when
// someone comes near and come back down after; hens scratching round the
// huts that scuttle off; ducks paddling the river; a cat that sits until you
// get close, then slinks away.  A map lists its creatures in def.fauna:
//   { kind: 'pigeon' | 'hen' | 'duck' | 'cat', x, y, area: [x0, y0, x1, y1] }
// Each is drawn as a prop so that it sorts with people and things.
'use strict';
G.FAUNA = {
  list: [],
  // a small fixed sequence instead of chance, so every visit plays the same
  rnd: function (c) { c.seed = (c.seed * 1103515245 + 12345) & 0x7fffffff; return c.seed / 0x7fffffff; },
  enter: function (def) {
    var F = G.FAUNA; F.list = [];
    (def.fauna || []).forEach(function (o, i) {
      var c = { kind: o.kind, x: o.x, y: o.y, hx: o.x, hy: o.y, area: o.area, i: i, seed: 9301 + i * 7919, t: 0,
        state: o.kind === 'cat' ? 'sit' : 'idle', dir: i % 2 ? 1 : -1, z: 0, look: o.look, plumage: o.plumage || ['pg', 'pgp', 'pgd'][i % 3] };
      c.next = 0.6 + F.rnd(c) * 2;
      F.list.push(c);
      var d = { id: 'fauna' + i, spr: null, x: c.x, y: c.y, w: 16, h: 12, layer: 'sort', sort: 0,
        draw: function (ctx) { G.FAUNA.draw(ctx, c); } };
      if (o.look) d.act = { fn: 'look', at: [-8, -12, 16, 14] };
      d.look = o.look;
      var p = new G.Prop(G.world.map.id, d);
      p.sortY = function () { return c.y; };
      c.prop = p;
      G.world.props.push(p);
    });
  },
  near: function (c, r) {
    var best = 1e9;
    G.world.actors.forEach(function (a) { if (a.visible) best = Math.min(best, Math.hypot(a.x - c.x, a.y - c.y)); });
    return best < r;
  },
  update: function (dt) {
    var F = G.FAUNA;
    F.list.forEach(function (c) {
      c.t += dt; c.next -= dt;
      var A = c.area, inA = function (x, y) { return x >= A[0] && x <= A[2] && y >= A[1] && y <= A[3]; };
      if (c.kind === 'pigeon') {
        if (c.state !== 'fly' && c.state !== 'away' && F.near(c, 34)) {
          c.state = 'fly'; c.vx = (c.x < G.player.x ? -1 : 1) * (40 + F.rnd(c) * 30); c.vy = -30 - F.rnd(c) * 20; c.t = 0;
          if (!F._flap || G.t - F._flap > 0.4) { F._flap = G.t; G.audio.play('flap', { v: 0.5 }); }
        }
        if (c.state === 'fly') {
          c.x += c.vx * dt; c.y += c.vy * dt * 0.2; c.z += 46 * dt;
          if (c.t > 1.6) { c.state = 'away'; c.t = 0; c.next = 6 + F.rnd(c) * 8; }
        } else if (c.state === 'away') {
          if (c.next <= 0 && !F.near({ x: c.hx, y: c.hy }, 70)) {
            c.state = 'land'; c.t = 0;
            c.x = A[0] + F.rnd(c) * (A[2] - A[0]); c.y = A[1] + F.rnd(c) * (A[3] - A[1]); c.z = 50;
          }
        } else if (c.state === 'land') {
          c.z = Math.max(0, c.z - 60 * dt); if (c.z === 0) { c.state = 'idle'; c.next = 1; }
        } else {
          if (c.next <= 0) {
            var r = F.rnd(c);
            if (r < 0.5) { c.state = 'peck'; c.next = 0.5 + F.rnd(c); }
            else { c.state = 'hop'; c.next = 0.35; c.dir = F.rnd(c) < 0.5 ? -1 : 1; }
            if (r > 0.93 && F.near(c, 160)) G.audio.play('coo', { v: 0.35 });
          }
          if (c.state === 'hop') { var nx = c.x + c.dir * 14 * dt; if (inA(nx, c.y)) c.x = nx; if (c.next <= 0) c.state = 'idle'; }
          if (c.state === 'peck' && c.next <= 0) { c.state = 'idle'; c.next = 0.4 + F.rnd(c) * 1.5; }
        }
      } else if (c.kind === 'hen') {
        if (F.near(c, 30) && c.state !== 'run') { c.state = 'run'; c.next = 0.8; c.dir = c.x < G.player.x ? -1 : 1; if (F.rnd(c) < 0.6) G.audio.play('cluck', { v: 0.45 }); }
        if (c.state === 'run') {
          var rx = c.x + c.dir * 50 * dt, ry = c.y + (F.rnd(c) - 0.5) * 30 * dt;
          if (inA(rx, ry)) { c.x = rx; c.y = ry; } else c.dir = -c.dir;
          if (c.next <= 0) { c.state = 'idle'; c.next = 1; }
        } else if (c.next <= 0) {
          if (c.state === 'idle') { c.state = F.rnd(c) < 0.5 ? 'peck' : 'walk'; c.dir = F.rnd(c) < 0.5 ? -1 : 1; c.next = 0.6 + F.rnd(c) * 1.4; }
          else { c.state = 'idle'; c.next = 0.5 + F.rnd(c); if (F.rnd(c) < 0.15 && F.near(c, 140)) G.audio.play('cluck', { v: 0.3 }); }
        }
        if (c.state === 'walk') { var wx = c.x + c.dir * 10 * dt; if (inA(wx, c.y)) c.x = wx; else c.dir = -c.dir; }
      } else if (c.kind === 'duck') {
        if (c.next <= 0) { c.dir = F.rnd(c) < 0.5 ? -1 : 1; c.next = 3 + F.rnd(c) * 5; if (F.rnd(c) < 0.25 && F.near(c, 160)) G.audio.play('quack', { v: 0.35 }); }
        var dx = c.x + c.dir * 7 * dt; if (inA(dx, c.y)) c.x = dx; else c.dir = -c.dir;
      } else if (c.kind === 'cat') {
        if (c.state === 'sit' && F.near(c, 44)) { c.state = 'walk'; c.dir = c.x < G.player.x ? -1 : 1; c.next = 2.4; }
        if (c.state === 'walk') {
          var cx2 = c.x + c.dir * 26 * dt; if (inA(cx2, c.y)) c.x = cx2; else c.dir = -c.dir;
          if (c.next <= 0 && !F.near(c, 60)) c.state = 'sit';
        }
      }
      c.prop.x = c.x - 8; c.prop.y = c.y - 10;
    });
  },
  draw: function (ctx, c) {
    var cam = G.world.cam, x = Math.round(c.x - cam.x), y = Math.round(c.y - cam.y), flip = c.dir > 0;
    if (c.kind === 'pigeon') {
      if (c.state === 'away') return;
      var air = c.state === 'fly' || c.state === 'land';
      if (!air) G.draw(ctx, 'pg_sh', x - 4, y - 1);
      var f = air ? 2 + (Math.floor(G.t * 14 + c.i) % 2) : (c.state === 'peck' ? (Math.floor(G.t * 4 + c.i) % 2) : 0);
      G.draw(ctx, c.plumage + '_' + f, x - 6, y - 9 - Math.round(c.z) - (c.state === 'hop' ? Math.round(Math.abs(Math.sin(G.t * 18)) * 2) : 0), !flip);
    } else if (c.kind === 'hen') {
      var hf = (c.state === 'peck' ? Math.floor(G.t * 5 + c.i) % 2 : (c.state === 'run' || c.state === 'walk') ? Math.floor(G.t * 8) % 2 : 0);
      G.draw(ctx, 'hen_' + hf, x - 4, y - 7, flip);
    } else if (c.kind === 'duck') {
      G.draw(ctx, 'duck_' + (Math.floor(G.t * 2 + c.i) % 2), x - 5, y - 6 + Math.round(Math.sin(G.t * 1.6 + c.i)), !flip);
    } else if (c.kind === 'cat') {
      if (c.state === 'sit') G.draw(ctx, 'cat_sit', x - 7, y - 12, !flip);
      else G.draw(ctx, 'cat_walk_' + (Math.floor(G.t * 8) % 2), x - 8, y - 10, !flip);
    }
  },
};
G.events.on('enter', function () { if (G.world.map) G.FAUNA.enter(G.world.map.def); });

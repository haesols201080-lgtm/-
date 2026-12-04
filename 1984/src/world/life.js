// Life: the people of a district going about the day on timetables written
// by hand.  A timetable is a list of entries; each says where the person is
// from a given minute of the game clock and what they are doing there:
//   { t: 13*60, map: 'street', walk: [[x,y], ...], speed, then: 'gone' }
//   { t: ...,   map: 'street', stand: [x, y, dir], pose: [...] }
//   { t: ...,   map: 'street', sweep: { x0, x1, y } }      (the sweeper's round)
//   { t: ...,   map: null }                                 (indoors, out of sight)
// An entry with t: null starts when the walk before it would have ended.
// The world runs whether or not the player is there: entering a map, people
// already walking are placed where they would have got to by now.
'use strict';
G.LIFE = {
  people: [],
  MIN_S: 1.2,                        // real seconds per game minute (G.clock.rate)
  add: function (p) {
    p.speed = p.speed || 34;
    var prev = null;
    p.plan.forEach(function (e) {
      if (e.t === null && prev) e.t = prev.t + (prev.walk ? G.LIFE.pathLen(prev.walk) / (prev.speed || p.speed) / G.LIFE.MIN_S : 0);
      prev = e;
    });
    this.people.push(p);
  },
  pathLen: function (P) { var d = 0; for (var i = 1; i < P.length; i++) d += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return d; },
  // where along a path one would be after walking d pixels
  along: function (P, d) {
    for (var i = 1; i < P.length; i++) {
      var s = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (d <= s) { var k = s ? d / s : 1; return { x: P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, y: P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k, rest: P.slice(i) }; }
      d -= s;
    }
    var L = P[P.length - 1]; return { x: L[0], y: L[1], rest: [], done: true };
  },
  now: function () { return G.S.clock.min + (G.clock.acc || 0); },   // acc: the minute so far
  entryAt: function (p, m) { var e = null; for (var i = 0; i < p.plan.length; i++) if (p.plan[i].t <= m) e = p.plan[i]; return e; },
  active: function () { return !!(G.S && G.S.chapter && G.LIFE.chapters[G.S.chapter]); },
  chapters: {},
  // a map is entered: put everyone who is here now where they are
  enter: function (mapId) {
    var L = this;
    this.people.forEach(function (p) { p.actor = null; p.cur = null; });
    if (!this.active()) return;
    var m = this.now();
    this.people.forEach(function (p) {
      var e = L.entryAt(p, m);
      p.cur = e;
      if (!e || e.map !== mapId) return;
      L.start(p, e, (m - e.t) * L.MIN_S);
    });
  },
  // begin an entry, already `late` seconds into it
  start: function (p, e, late) {
    var a = p.actor;
    if (e.walk) {
      var sp = e.speed || p.speed, pos = this.along(e.walk, Math.max(0, late) * sp);
      if (pos.done && e.then === 'gone') { this.remove(p); return; }
      a = a || this.spawn(p, pos.x, pos.y);
      a.x = pos.x; a.y = pos.y; a.speed = sp; a.setPose(null); a.lifeMode = null;
      if (e.from && late < 0.5) G.audio.play(e.from[0], e.from[1] || {});
      if (pos.done) { this.arrive(p, e); return; }
      a.path = pos.rest.map(function (q) { return [q[0], q[1], q[2]]; });
      var L = this; a.onArrive = function () { L.arrive(p, e); };
    } else if (e.stand) {
      a = a || this.spawn(p, e.stand[0], e.stand[1]);
      a.x = e.stand[0]; a.y = e.stand[1]; a.dir = e.stand[2] || 'down'; a.path = null;
      if (e.pose) a.setPose(e.pose, e.fps || 1, true, e.flip); else a.setPose(null);
    } else if (e.sweep) {
      a = a || this.spawn(p, e.sweep.x0, e.sweep.y);
      a.path = null; a.lifeMode = 'sweep'; a.sw = { phase: 'sweep', t: 4 + (late % 3), dir: 1, x0: e.sweep.x0, x1: e.sweep.x1, n: 0 };
      if (late > 0) a.x = e.sweep.x0 + ((late * 3) % (e.sweep.x1 - e.sweep.x0));
      a.y = e.sweep.y;
    } else this.remove(p);
  },
  arrive: function (p, e) {
    var a = p.actor; if (!a) return;
    if (e.door) e.door(a);
    if (e.then === 'gone') { this.remove(p); return; }
    if (e.then && e.then.pose) a.setPose(e.then.pose, e.then.fps || 1, true, e.then.flip);
    if (e.then && e.then.dir) a.dir = e.then.dir;
  },
  spawn: function (p, x, y) {
    var a = new G.Actor({ id: 'life_' + p.id, base: p.base, x: x, y: y, dir: 'down', speed: p.speed, solid: false });
    a.life = p; a.sortBias = 0;
    a.talk = function () { G.LIFE.look(p); };
    G.world.actors.push(a); p.actor = a;
    return a;
  },
  remove: function (p) {
    if (!p.actor) return;
    var i = G.world.actors.indexOf(p.actor); if (i >= 0) G.world.actors.splice(i, 1);
    p.actor = null;
  },
  // pressing A at someone: what Winston notices, read along the bottom of the
  // screen without stopping the street
  look: function (p) {
    var a = p.actor, pl = G.player;
    if (a && !a.pose && !a.path) a.dir = Math.abs(pl.x - a.x) > Math.abs(pl.y - a.y) ? (pl.x > a.x ? 'right' : 'left') : (pl.y > a.y ? 'down' : 'up');
    var L = p.looks || [], k = (p.looked = (p.looked || 0) + 1) - 1;
    if (L.length) G.flow.line(L[Math.min(k, L.length - 1)]);
  },
  update: function (dt) {
    if (!this.active() || !G.world.map) return;
    var L = this, m = this.now(), mapId = G.world.map.id;
    this.people.forEach(function (p) {
      var e = L.entryAt(p, m);
      if (e !== p.cur) {                       // the clock has moved them on
        p.cur = e;
        if (e && e.map === mapId) L.start(p, e, (m - e.t) * L.MIN_S);
        else L.remove(p);
      }
      var a = p.actor;
      if (a && a.lifeMode === 'sweep') L.sweep(a, dt);
      if (a && p.near) p.near(a, dt);
    });
  },
  // the sweeper's round: a few strokes, a step along, and back the other way
  // at the end of his stretch; he stops and leans on the broom while a
  // Party member goes by
  sweep: function (a, dt) {
    var s = a.sw, pl = G.player, close = Math.abs(pl.x - a.x) < 34 && Math.abs(pl.y - a.y) < 26;
    if (close) { if (s.phase !== 'wait') { s.was = s.phase; s.phase = 'wait'; a.path = null; a.setPose(['sweeper_down_0'], 1, true); } return; }
    if (s.phase === 'wait') { s.phase = 'sweep'; s.t = 1.5; a.setPose(null); }
    if (s.phase === 'sweep') {
      if (!a.pose) a.setPose(['sweeper_sweep_0', 'sweeper_sweep_1'], 1.6, true, s.dir < 0);
      var stroke = Math.floor(a.poseT * 1.6);
      if (stroke !== s.n) {
        s.n = stroke;
        if (stroke % 2 === 1 && a.onScreen()) {
          G.audio.play('sweep', { v: 0.5 });
          var fx = a.x + s.dir * 12;
          G.world.particles.push({ x: fx, y: a.y - 2, t: 0, life: 0.9, d: s.dir,
            update: function (q, dt2) { q.x += q.d * 10 * dt2; q.y -= 4 * dt2; },
            draw: function (ctx, q, cx, cy) { ctx.globalAlpha = Math.max(0, 0.55 - q.t * 0.6); G.rect(ctx, Math.round(q.x - cx), Math.round(q.y - cy), 3, 2, '#a39476'); G.rect(ctx, Math.round(q.x - cx) + q.d * 3, Math.round(q.y - cy) - 2, 2, 2, '#c4b591'); ctx.globalAlpha = 1; } });
        }
      }
      s.t -= dt;
      if (s.t <= 0) {
        var nx = a.x + s.dir * 18;
        if (nx > s.x1 || nx < s.x0) { s.dir = -s.dir; nx = a.x + s.dir * 18; }
        a.setPose(null); s.phase = 'step';
        a.path = [[nx, a.y, s.dir > 0 ? 'right' : 'left']];
        a.onArrive = function () { s.phase = 'sweep'; s.t = 5 + ((s.n * 7) % 4); a.poseT = 0; };
      }
    }
  },
};
G.events.on('enter', function (id) { G.LIFE.enter(id); });

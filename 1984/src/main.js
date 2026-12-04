// Boot, main loop and top-level game flow.
'use strict';
G.state = 'boot';


G.makePlayer = function () {
  G.player = new G.Actor({ id: 'winston', base: 'winston', speed: 50, name: '윈스턴' });
  return G.player;
};

G.newGame = function () {
  G.stopScripts();
  G.ui.stack = [];
  G.S = G.newState();
  G.makePlayer();
  G.state = 'world';
  var ch = G.CHAPTERS[G.S.chapter];
  ch.start();
};
G.loadGame = function (slot) {
  var st = G.save.read(slot);
  if (!st) return;
  G.stopScripts();
  G.ui.stack = [];
  G.S = st;
  G.makePlayer();
  G.state = 'world';
  G.world.fade = 1; G.world.fadeTarget = 1;
  var ch = G.CHAPTERS[G.S.chapter];
  ch.resume();
  G.fadeIn(0.6);
};
G.toTitle = function () {
  G.stopScripts();
  G.ui.stack = [];
  G.audio.stopMusic();
  G.audio.ambience('street');
  G.state = 'title';
  G.world.fade = 0; G.world.fadeTarget = 0; G.world.tint = null;
  G.hud.captions = []; G.hud.toasts = [];
  G.ui.push(new G.Title());
};
// autosave to the most recently used slot at story checkpoints
G.checkpoint = function (beat, logLine) {
  G.S.beat = beat;
  if (logLine) G.logLine(logLine);
  var slot = G.save.last() || 1;
  G.save.write(slot);
};

// a tap (or click) in the world.  On a thing: if it can be used from
// here, turn and use it; otherwise walk round to a spot it can be used
// from, then use it.  On the floor: walk there.  The controls take over
// at once if they are touched on the way.
G.tapWorld = function () {
  var T = G.input.taps;
  if (!T.length || G.world.transit || !G.world.map) return;
  var t = T[T.length - 1]; if (t.moved) return;
  if (G.flow.cur && G.pointIn(t.x, t.y, G.flow.layout())) return;     // the narration panel takes its own taps
  if (G.tapGuard && G.tapGuard(t)) return;                             // so do buttons that stay live in a scene
  var cam = G.world.cam, wx = t.x + cam.x, wy = t.y + cam.y, target = G.thingAt(wx, wy), p = G.player;
  // seated or held in a pose, the feet stay put: only what is in reach
  if (p.pose) {
    if (target && G.findInteract() === target) { G.input.taps = []; G.tryInteract(); }
    return;
  }
  G.input.taps = [];
  var go = function (path, then) {
    G.world.tapMark = { x: path.length ? path[path.length - 1][0] : p.x, y: path.length ? path[path.length - 1][1] : p.y, t: G.t, use: !!target };
    if (!path.length) { if (then) then(); return; }
    p.path = path; p.tapWalk = path;
    p.onArrive = function () { p.tapWalk = null; if (then && !G.ui.blocking() && !G.cutscene && !G.world.transit) then(); };
  };
  if (target) {
    var route = G.routeToUse(target);
    if (!route) { G.hud.note('거기까지 갈 수 없다'); return; }
    var dir = route.length ? route[route.length - 1][2] : null;
    if (!route.length) {
      // already within reach: find the facing that reaches it
      ['up', 'down', 'left', 'right'].some(function (d) { var o = p.dir; p.dir = d; var it = G.findInteract(); if (it === target || (target.door && it && it.door === target.door)) { dir = d; return true; } p.dir = o; return false; });
    }
    go(route, function () {
      if (dir) p.dir = dir;
      var it = G.findInteract();
      if (it === target || (target.door && it && it.door === target.door)) G.tryInteract();
    });
    return;
  }
  // the floor: as near the tapped spot as the feet can stand
  var free = G.walkFree(), best = null;
  for (var r = 0; r <= 12 && !best; r += 2)
    for (var a = 0; a < 16 && !best; a++) {
      var x = Math.round(wx + Math.cos(a / 16 * Math.PI * 2) * r), y = Math.round(wy + 2 + Math.sin(a / 16 * Math.PI * 2) * r);
      if (free(x, y)) best = [x, y];
      if (!r) break;
    }
  if (!best) return;
  var way = G.routeToPoint(best[0], best[1]);
  if (way) go(way, null);
};
G.tryInteract = function () {
  var it = G.findInteract();
  if (!it) return false;
  if (it instanceof G.Actor) { if (it.talk) it.talk(it); return true; }
  if (it.door) {
    var w = it.door;
    if (w.need) G.player.dir = w.need;
    if (w.when && !w.when()) { if (w.deny) w.deny(); G._denied = w; return true; }
    G.useDoor(w);
    return true;
  }
  var a = it.d.act, h = typeof a.fn === 'function' ? a.fn : G.INTERACT[a.fn];
  var p = G.player;
  // turn to face the thing
  var r = it.actRect(), dx = r.x + r.w / 2 - p.x, dy = r.y + r.h / 2 - (p.y - 4);
  if (Math.abs(dx) > Math.abs(dy) + 4) p.dir = dx > 0 ? 'right' : 'left'; else p.dir = dy > 0 ? 'down' : 'up';
  if (h) h.call(it, it, it.state());
  return true;
};

// ------------------------------------------------------------------ loop
G.frame = function (now) {
  requestAnimationFrame(G.frame);
  var dt = Math.min(0.05, (now - (G._last || now)) / 1000);
  G._last = now;
  G.dt = dt; G.t += dt;
  G.updateInput();
  var ctx = G.screen.bctx;
  if (G.state === 'title') {
    G.ui.update(dt);
    G.ui.draw(ctx);
    G.drawTouch(ctx);
  } else if (G.state === 'world') {
    G.S.playTime += dt;
    var blocking = G.ui.blocking();
    G.ui.update(dt);
    G.updateScripts();
    var free = !blocking && !G.cutscene;
    if (free) {
      if (G.hit('a')) G.tryInteract();
      if (G.hit('inv')) { G.audio.play('ui', { k: 'open' }); G.ui.push(new G.InvScreen()); }
      else if (G.hit('map')) G.ui.push(new G.MapScreen());
      else if (G.hit('menu') || G.hit('b')) { G.audio.play('ui', { k: 'open' }); G.ui.push(G.pauseMenu()); }
      G.hud.handleTaps();
      G.tapWorld();
      if (G.input.wheel) { G.S.sel = (G.S.sel + G.input.wheel + G.HOTBAR) % G.HOTBAR; }
    }
    G.updateWorld(dt, free && !G.world.transit);
    G.clock.update(dt);
    G.hud.update(dt);
    if (G.chapterUpdate) G.chapterUpdate(dt);
    G.drawWorld(ctx);
    if (G.world.tint) G.world.tint(ctx);
    var hide = G.ui.stack.some(function (s) { return s.hideHud; });
    if (!hide) G.hud.draw(ctx);
    G.ui.draw(ctx);
    if (G.postFx) G.postFx(ctx);
    if (G.world.fade > 0) { ctx.save(); ctx.globalAlpha = G.world.fade; G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#0d0c12'); ctx.restore(); }
    if (G.world.overlay) G.world.overlay(ctx);
    G.drawTouch(ctx);
  }
  if (G.screen.portrait && G.input.touchMode) {
    G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#0d0c12');
    G.text(ctx, '화면을 가로로 돌려 주십시오.', G.screen.W / 2, G.screen.H / 2 - 6, '#c9c4be', 'g11', null, 'center');
  }
  if (G.debug) G.drawDebug(ctx);
  G.present();
  G.endInputFrame();
  if (G.hit('debug')) G.debug = !G.debug;
};
G.drawDebug = function (ctx) {
  var p = G.player; if (!p || !G.world.map) return;
  G.text(ctx, G.world.map.id + ' ' + Math.round(p.x) + ',' + Math.round(p.y) + ' t' + Math.floor(p.x / 16) + ',' + Math.floor((p.y - 2) / 16) + ' ' + G.S.beat, 4, G.screen.H - 40, '#ffd98a', 'g9', '#0d0c12');
};

G.boot = function () {
  if (G._booted) return; G._booted = true;
  G.initScreen();
  G.loadAssets(function () {
    G.loadSettings();
    G.resize();
    var b = document.getElementById('boot'); if (b) b.remove();
    G.makePlayer();
    G.toTitle();
    // automation hook for testing: ?play=new starts immediately
    var q = location.search;
    if (/dev=1/.test(q)) G.dev = true;
    requestAnimationFrame(G.frame);
  });
};
window.addEventListener('load', function () { setTimeout(G.boot, 0); });
if (document.readyState === 'complete') setTimeout(G.boot, 0);

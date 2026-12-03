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

G.tryInteract = function () {
  var it = G.findInteract();
  if (!it) return false;
  if (it instanceof G.Actor) { if (it.talk) it.talk(it); return true; }
  if (it.door) {
    var w = it.door;
    if (w.need) G.player.dir = w.need;
    if (w.when && !w.when()) { if (w.deny) w.deny(); return true; }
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

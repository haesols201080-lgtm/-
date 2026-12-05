// Input: keyboard, mouse and touch merged into a few actions.
'use strict';
G.input = {
  keys: {}, hits: {}, move: { x: 0, y: 0 },
  pointers: {}, taps: [], downs: [], touchMode: false,
  stick: { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false },
  btn: { a: null, b: null, inv: null, menu: null, map: null },
  held: { a: false, b: false },
  mouse: { x: -1, y: -1 },
  repeatT: 0,
};
(function () {
  var I = G.input;
  var MAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right', KeyE: 'a', Space: 'a', Enter: 'a', KeyZ: 'a', NumpadEnter: 'a',
    Escape: 'b', KeyX: 'b', Backspace: 'b', KeyI: 'inv', Tab: 'inv', KeyM: 'map', KeyP: 'menu',
    ShiftLeft: 'slow', ShiftRight: 'slow', F2: 'debug',
  };
  function press(act) { if (!I.keys[act]) I.hits[act] = true; I.keys[act] = true; }
  window.addEventListener('keydown', function (e) {
    var act = MAP[e.code];
    if (!act) return;
    e.preventDefault();
    I.touchMode = false;
    if (e.repeat) { if (act === 'up' || act === 'down' || act === 'left' || act === 'right') I.hits[act] = true; return; }
    press(act);
    if (G.audio) G.audio.unlock();
  });
  window.addEventListener('keyup', function (e) { var act = MAP[e.code]; if (act) I.keys[act] = false; });
  window.addEventListener('blur', function () { I.keys = {}; });

  // ---- pointer (mouse + touch)
  function layout() {
    var W = G.screen.W, H = G.screen.H;
    return {
      a: { x: W - 34, y: H - 46, r: 17 },
      b: { x: W - 70, y: H - 24, r: 13 },
      inv: { x: W - 20, y: 20, r: 11 },
      menu: { x: W - 46, y: 20, r: 11 },
      map: { x: W - 72, y: 20, r: 11 },
    };
  }
  G.input.layout = layout;
  function hitBtn(p) {
    if (!I.touchMode || !G.showTouch()) return null;
    var L = layout();
    var modal = G.state === 'world' && G.ui && G.ui.blocking();
    for (var k in L) {
      if (modal && (k === 'inv' || k === 'menu' || k === 'map')) continue;
      var b = L[k], dx = p.x - b.x, dy = p.y - b.y;
      if (dx * dx + dy * dy <= (b.r + 6) * (b.r + 6)) return k;
    }
    return null;
  }
  function onDown(e, id, cx, cy, isTouch) {
    if (G.audio) G.audio.unlock();
    if (isTouch) I.touchMode = true;
    var p = G.toPix(cx, cy);
    var b = hitBtn(p);
    I.pointers[id] = { x: p.x, y: p.y, sx: p.x, sy: p.y, btn: b, t: G.t, moved: false };
    if (b) {
      I.btn[b] = id;
      if (b === 'a' || b === 'b') I.held[b] = true;
      I.hits[b] = true;
      return;
    }
    // left part of the screen, while no modal UI wants raw taps: floating stick
    if (isTouch && p.x < G.screen.W * 0.45 && G.wantStick()) {
      I.stick.id = id; I.stick.ox = p.x; I.stick.oy = p.y; I.stick.x = p.x; I.stick.y = p.y; I.stick.active = true;
      I.pointers[id].stick = true;
      return;
    }
    I.downs.push({ x: p.x, y: p.y, id: id });
  }
  function onMove(id, cx, cy) {
    var p = G.toPix(cx, cy);
    I.mouse.x = p.x; I.mouse.y = p.y;
    var P = I.pointers[id];
    if (!P) return;
    P.x = p.x; P.y = p.y;
    if (Math.abs(p.x - P.sx) + Math.abs(p.y - P.sy) > 4) P.moved = true;
    if (I.stick.id === id) { I.stick.x = p.x; I.stick.y = p.y; }
  }
  function onUp(id) {
    var P = I.pointers[id];
    if (!P) return;
    if (P.btn) { I.btn[P.btn] = null; if (P.btn === 'a' || P.btn === 'b') I.held[P.btn] = false; }
    else if (I.stick.id === id) {
      I.stick.id = null; I.stick.active = false;
      // a quick touch that never became a drag was a tap on the world
      if (!P.moved && G.t - P.t < 0.3) I.taps.push({ x: P.x, y: P.y, sx: P.sx, sy: P.sy, moved: false, dur: G.t - P.t });
    }
    else I.taps.push({ x: P.x, y: P.y, sx: P.sx, sy: P.sy, moved: P.moved, dur: G.t - P.t });
    delete I.pointers[id];
  }
  var cv = function () { return G.screen.canvas; };
  window.addEventListener('touchstart', function (e) {
    if (e.cancelable) e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; onDown(e, 't' + t.identifier, t.clientX, t.clientY, true); }
  }, { passive: false });
  window.addEventListener('touchmove', function (e) {
    if (e.cancelable) e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; onMove('t' + t.identifier, t.clientX, t.clientY); }
  }, { passive: false });
  function tend(e) {
    if (e.cancelable) e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) onUp('t' + e.changedTouches[i].identifier);
  }
  window.addEventListener('touchend', tend, { passive: false });
  window.addEventListener('touchcancel', tend, { passive: false });
  window.addEventListener('mousedown', function (e) { if (e.button !== 0) return; I.touchMode = false; onDown(e, 'm', e.clientX, e.clientY, false); });
  window.addEventListener('mousemove', function (e) { onMove('m', e.clientX, e.clientY); });
  window.addEventListener('mouseup', function (e) { if (e.button !== 0) return; onUp('m'); });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('wheel', function (e) { e.preventDefault(); I.wheel = (I.wheel || 0) + Math.sign(e.deltaY); }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
})();

G.showTouch = function () { return G.input.touchMode; };
G.wantStick = function () { return !G.ui || !G.ui.top() || G.ui.top().allowStick; };

// per-frame update of the movement vector
G.updateInput = function () {
  var I = G.input, mx = 0, my = 0;
  if (I.keys.left) mx -= 1; if (I.keys.right) mx += 1;
  if (I.keys.up) my -= 1; if (I.keys.down) my += 1;
  if (I.stick.active) {
    var dx = I.stick.x - I.stick.ox, dy = I.stick.y - I.stick.oy, d = Math.sqrt(dx * dx + dy * dy);
    var R = 18;
    if (d > R) { I.stick.ox = I.stick.x - dx / d * R; I.stick.oy = I.stick.y - dy / d * R; d = R; }
    if (d > 3) { mx = dx / R; my = dy / R; }
    // emit discrete direction hits for menus
    var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    if (d > 10) {
      if (I.stickDir !== dir) { I.hits[dir] = true; I.stickDir = dir; I.repeatT = G.t + 0.4; }
      else if (G.t > I.repeatT) { I.hits[dir] = true; I.repeatT = G.t + 0.16; }
    } else I.stickDir = null;
  } else I.stickDir = null;
  var len = Math.sqrt(mx * mx + my * my);
  if (len > 1) { mx /= len; my /= len; }
  I.move.x = mx; I.move.y = my;
};
G.hit = function (act) { return !!G.input.hits[act]; };
G.held = function (act) { return !!G.input.keys[act] || !!G.input.held[act]; };
G.consume = function (act) { var h = !!G.input.hits[act]; G.input.hits[act] = false; return h; };
G.endInputFrame = function () { G.input.hits = {}; G.input.taps = []; G.input.downs = []; G.input.wheel = 0; };

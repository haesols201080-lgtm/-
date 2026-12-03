// Script runner: story scenes are written as generator functions that
// `yield` waiters (seconds, predicates or UI screens).
'use strict';
G.scripts = [];
G.cutscene = false;
G.run = function (genFn, opts) {
  var co = { it: genFn(), wait: null, done: false, cut: !!(opts && opts.cut), name: opts && opts.name };
  G.scripts.push(co);
  advance(co, undefined);
  return co;
};
G.cut = function (genFn, name) { return G.run(genFn, { cut: true, name: name }); };
function toWaiter(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number') { var until = G.t + v; return function () { return G.t >= until; }; }
  if (typeof v === 'function') return v;
  if (v.it) return function () { return v.done; };                 // another script
  if ('done' in v) return function () { return v.done; };           // UI screen / task
  return null;
}
function advance(co, val) {
  try {
    var r = co.it.next(val);
    if (r.done) { co.done = true; return; }
    co.wait = toWaiter(r.value);
    co.ret = r.value;
    if (!co.wait) advance(co, r.value);
  } catch (e) { console.error('script error', e); co.done = true; }
}
G.updateScripts = function () {
  for (var i = 0; i < G.scripts.length; i++) {
    var co = G.scripts[i];
    if (co.done) continue;
    if (!co.wait || co.wait()) { var v = co.ret && co.ret.result; co.wait = null; advance(co, v); }
  }
  G.scripts = G.scripts.filter(function (c) { return !c.done; });
  G.cutscene = G.scripts.some(function (c) { return c.cut; });
};
G.stopScripts = function () { G.scripts.forEach(function (c) { c.done = true; }); G.scripts = []; G.cutscene = false; };

// ---- helpers usable inside scenes (each returns a waiter)
G.wait = function (s) { return s; };
G.until = function (f) { return f; };
G.walkTo = function (actor, x, y, dir, direct) { var t = { done: false }; actor.goTo(x, y, dir, function () { t.done = true; }, direct); return t; };
G.walkTile = function (actor, tx, ty, dir) { return G.walkTo(actor, tx * G.TILE + 8, ty * G.TILE + 12, dir); };
G.fade = function (out, dur) { var t = { done: false }; (out ? G.fadeOut : G.fadeIn)(dur || 0.5, function () { t.done = true; }); return t; };
G.task = function (fn) { var t = { done: false }; fn(function () { t.done = true; }); return t; };
G.sfx = function (name, o) { G.audio.play(name, o); return null; };

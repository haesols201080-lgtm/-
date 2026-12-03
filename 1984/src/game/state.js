// Game state, clock, inventory, saving.
'use strict';
G.newState = function () {
  return {
    v: G.SAVE_VERSION, build: G.VERSION, created: Date.now(), saved: 0, playTime: 0,
    chapter: 'p1c1',            // current chapter id (see story/chapters.js)
    beat: 'start',              // checkpoint inside the chapter
    flags: {},                  // story & world flags
    objs: {},                   // persistent prop states, key "map:id"
    inv: [],                    // [{id, n}] slot list (null = empty)
    sel: 0,                     // selected hotbar slot
    clock: { year: 1984, month: 4, day: 4, wday: 3, min: 13 * 60, run: true },
    map: 'street', px: 0, py: 0, dir: 'left',
    diary: { open: false, page: 0, entries: [] },
    log: [],                    // chapter journal lines shown in the menu
  };
};
G.S = G.newState();
G.flag = function (k, v) { if (v === undefined) return G.S.flags[k]; G.S.flags[k] = v; return v; };

// ------------------------------------------------------------------ clock
// One game minute passes every 1.2 real seconds in free play.  Scripts set
// the clock directly where the novel fixes a time.
G.clock = {
  rate: 1 / 1.2,
  acc: 0,
  update: function (dt) {
    var C = G.S.clock;
    if (!C.run || G.ui.blocking() || G.cutscene) return;
    this.acc += dt * this.rate;
    while (this.acc >= 1) { this.acc -= 1; C.min += 1; if (C.min >= 1440) { C.min -= 1440; C.day += 1; C.wday = (C.wday + 1) % 7; } G.events.emit('minute', C.min); }
  },
  set: function (h, m) { G.S.clock.min = h * 60 + (m || 0); G.events.emit('minute', G.S.clock.min); },
  hm: function (min) { min = min === undefined ? G.S.clock.min : min; var h = Math.floor(min / 60), m = min % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; },
  // the Party uses the 24-hour clock ("thirteen", "eleven hundred")
  WDAY: ['일', '월', '화', '수', '목', '금', '토'],
};
G.daylight = function (min) { // 0 night .. 1 noon, April in London
  var h = min / 60;
  if (h < 5.5 || h > 20.5) return 0;
  if (h < 7.5) return (h - 5.5) / 2;
  if (h > 18.5) return (20.5 - h) / 2;
  return 1;
};

// ------------------------------------------------------------------ inventory
G.ITEMS = {};
G.defItem = function (id, d) { d.id = id; G.ITEMS[id] = d; };
G.INV_SIZE = 24; G.HOTBAR = 10;
G.inv = {
  has: function (id, n) { return this.count(id) >= (n || 1); },
  count: function (id) { var c = 0; G.S.inv.forEach(function (s) { if (s && s.id === id) c += s.n; }); return c; },
  add: function (id, n, quiet) {
    n = n || 1;
    var I = G.ITEMS[id], inv = G.S.inv;
    for (var i = 0; i < inv.length; i++) if (inv[i] && inv[i].id === id && I.stack) { inv[i].n += n; if (!quiet) G.hud.gain(id, n); G.events.emit('inv'); return true; }
    for (i = 0; i < G.INV_SIZE; i++) if (!inv[i]) { inv[i] = { id: id, n: n }; if (!quiet) G.hud.gain(id, n); G.events.emit('inv'); return true; }
    return false;
  },
  take: function (id, n) {
    n = n || 1; var inv = G.S.inv;
    for (var i = 0; i < inv.length && n > 0; i++) if (inv[i] && inv[i].id === id) {
      var k = Math.min(n, inv[i].n); inv[i].n -= k; n -= k; if (inv[i].n <= 0) inv[i] = null;
    }
    G.events.emit('inv');
    return n === 0;
  },
  selected: function () { return G.S.inv[G.S.sel] || null; },
};

// ------------------------------------------------------------------ save / load
// Browser storage can be missing or refuse (private windows, sandboxed
// frames): every read and write goes through here, and if storage is not
// usable the game keeps saves in memory for this session instead of failing.
G.store = (function () {
  var mem = {}, ok = false;
  try { var k = 'n1984.probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); ok = true; } catch (e) { ok = false; }
  return {
    persistent: ok,
    get: function (k) { if (ok) { try { return localStorage.getItem(k); } catch (e) {} } return mem.hasOwnProperty(k) ? mem[k] : null; },
    set: function (k, v) { mem[k] = String(v); if (ok) { try { localStorage.setItem(k, v); } catch (e) { return false; } } return true; },
    remove: function (k) { delete mem[k]; if (ok) { try { localStorage.removeItem(k); } catch (e) {} } },
  };
})();

// Three save slots.  Each save records its schema version; older saves are
// migrated forward so progress carries across game updates.
G.save = {
  KEY: 'n1984.slot',
  migrations: {
    // 1 -> 2: (example for future versions) add fields with defaults
  },
  list: function () {
    var out = [];
    for (var i = 1; i <= 3; i++) {
      var raw = G.store.get(this.KEY + i);
      if (!raw) { out.push(null); continue; }
      try { var d = JSON.parse(raw); out.push(d.meta || {}); } catch (e) { out.push({ broken: true }); }
    }
    return out;
  },
  write: function (slot) {
    var S = G.S;
    S.saved = Date.now(); S.build = G.VERSION; S.px = G.player.x; S.py = G.player.y; S.dir = G.player.dir;
    var ch = G.CHAPTERS[S.chapter] || {};
    var meta = { chapter: S.chapter, chapterName: ch.title || '', place: (G.MAPS[S.map] || {}).name || '', clock: G.clock.hm(), day: S.clock.month + '월 ' + S.clock.day + '일',
      playTime: Math.floor(S.playTime), saved: S.saved, v: S.v };
    try {
      if (!G.store.set(this.KEY + slot, JSON.stringify({ meta: meta, state: S }))) return false;
      G.store.set('n1984.last', String(slot));
      return true;
    } catch (e) { console.error(e); return false; }
  },
  read: function (slot) {
    var raw = G.store.get(this.KEY + slot);
    if (!raw) return null;
    var d; try { d = JSON.parse(raw); } catch (e) { return null; }
    var st = d && d.state; if (!st) return null;
    while (st.v < G.SAVE_VERSION) {
      var m = this.migrations[st.v];
      if (m) m(st);
      st.v += 1;
    }
    // fill any fields new builds added
    var fresh = G.newState();
    for (var k in fresh) if (st[k] === undefined) st[k] = fresh[k];
    return st;
  },
  last: function () { return parseInt(G.store.get('n1984.last') || '0', 10) || 0; },
  remove: function (slot) { G.store.remove(this.KEY + slot); },
};
G.settings = { vol: { master: 0.9, sfx: 0.9, amb: 0.8, music: 0.6, voice: 0.85 }, textSpeed: 1, zoom: 'auto', touch: 'auto' };
G.loadSettings = function () {
  try { var s = JSON.parse(G.store.get('n1984.settings') || 'null'); if (s) for (var k in s) G.settings[k] = s[k]; } catch (e) {}
  for (var k2 in G.settings.vol) G.audio.vol[k2] = G.settings.vol[k2];
};
G.saveSettings = function () { G.store.set('n1984.settings', JSON.stringify(G.settings)); G.audio.vol = Object.assign(G.audio.vol, G.settings.vol); G.audio.applyVolumes(); };

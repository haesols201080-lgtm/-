// NINETEEN EIGHTY-FOUR — core: namespace, utilities, assets, pixel font, screen.
'use strict';
var G = window.G = {
  VERSION: '0.1.0',          // game build
  SAVE_VERSION: 1,           // save-data schema version (see save.js migrations)
  TILE: 16,
  t: 0,                      // seconds since boot
  dt: 0,
};

G.INTERACT = {};            // handler key -> function(prop, state)

// ------------------------------------------------------------------ utils
G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
G.lerp = (a, b, t) => a + (b - a) * t;
G.ease = (t) => t * t * (3 - 2 * t);
G.approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
G.rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
G.pointIn = (px, py, r) => px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
G.copy = (o) => JSON.parse(JSON.stringify(o));
// Deterministic hash — used only for small visual jitter of weather particles
// and text flicker, never to decide content.
G.hash = function (n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; };

// ------------------------------------------------------------------ assets
G.assets = {
  images: {},     // group -> HTMLImageElement
  sprites: {},    // name -> {img, x, y, w, h, ax, ay, meta}
  fonts: {},
};

G.loadAssets = function (done) {
  var B = window.__BUNDLE__;
  var groups = B.atlas.groups.slice();
  var fontKeys = Object.keys(B.fonts);
  var all = groups.concat(fontKeys.map(function (k) { return 'font_' + k; }));
  var left = all.length;
  all.forEach(function (g) {
    var img = new Image();
    img.onload = function () { if (--left === 0) finish(); };
    img.onerror = function () { console.error('asset failed', g); if (--left === 0) finish(); };
    img.src = B.images ? B.images[g] : 'assets/' + g + '.png?t=' + Date.now();
    G.assets.images[g] = img;
  });
  function finish() {
    var S = B.atlas.sprites;
    for (var n in S) {
      var e = S[n];
      G.assets.sprites[n] = { img: G.assets.images[e[0]], x: e[1], y: e[2], w: e[3], h: e[4],
        ax: e[5] ? e[5][0] : 0, ay: e[5] ? e[5][1] : 0, meta: e[6] || {} };
    }
    fontKeys.forEach(function (k) {
      var f = B.fonts[k];
      G.assets.fonts[k] = { img: G.assets.images['font_' + k], lh: f.lh, asc: f.asc, m: f.m, tint: {} };
    });
    done();
  }
};

G.spr = function (name) {
  var s = G.assets.sprites[name];
  if (!s && !G._warned) { G._warned = {}; }
  if (!s && !G._warned[name]) { G._warned[name] = 1; console.warn('missing sprite', name); }
  return s;
};

// draw sprite with its top-left at (x,y); flip mirrors horizontally
G.draw = function (ctx, name, x, y, flip, alpha) {
  var s = typeof name === 'string' ? G.spr(name) : name;
  if (!s) return;
  x = Math.round(x); y = Math.round(y);
  if (alpha !== undefined && alpha < 1) { ctx.save(); ctx.globalAlpha *= alpha; }
  if (flip) {
    ctx.save();
    ctx.translate(x + s.w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
    ctx.restore();
  } else {
    ctx.drawImage(s.img, s.x, s.y, s.w, s.h, x, y, s.w, s.h);
  }
  if (alpha !== undefined && alpha < 1) ctx.restore();
};
// draw a sub-rectangle of a sprite (used for nine-slices, bars, partial reveals)
G.drawPart = function (ctx, name, sx, sy, sw, sh, x, y, dw, dh) {
  var s = G.spr(name); if (!s) return;
  ctx.drawImage(s.img, s.x + sx, s.y + sy, sw, sh, Math.round(x), Math.round(y), dw || sw, dh || sh);
};

// ------------------------------------------------------------------ font
// Text is drawn from the Galmuri bitmap glyph atlas at native size, so it
// sits on the same pixel grid as the art.  Colours are cached tints.
G.fontTint = function (f, color) {
  var c = f.tint[color];
  if (c) return c;
  c = document.createElement('canvas');
  c.width = f.img.width; c.height = f.img.height;
  var x = c.getContext('2d');
  x.drawImage(f.img, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  f.tint[color] = c;
  return c;
};
G.textWidth = function (str, font) {
  var f = G.assets.fonts[font || 'g11'], w = 0;
  for (var i = 0; i < str.length; i++) { var m = f.m[str[i]]; w += m ? m[2] : 6; }
  return w;
};
// draw a single line; returns width.  opts: font, color, shadow, align
G.text = function (ctx, str, x, y, color, font, shadow, align) {
  var f = G.assets.fonts[font || 'g11'];
  if (!f) return 0;
  str = String(str);
  var w = G.textWidth(str, font);
  if (align === 'center') x -= Math.floor(w / 2); else if (align === 'right') x -= w;
  x = Math.round(x); y = Math.round(y);
  if (shadow) drawRun(G.fontTint(f, shadow), 1, 1);
  drawRun(G.fontTint(f, color || '#e4ddd0'), 0, 0);
  function drawRun(img, ox, oy) {
    var cx = x + ox;
    for (var i = 0; i < str.length; i++) {
      var m = f.m[str[i]];
      if (!m) { cx += 6; continue; }
      if (m[4] > 0) ctx.drawImage(img, m[0], m[1], m[4], f.lh, cx + m[3], y + oy, m[4], f.lh);
      cx += m[2];
    }
  }
  return w;
};
// Word wrap that respects Korean: break at spaces when possible, otherwise
// between any two syllables.  Explicit \n forces a break.
G.wrap = function (str, maxW, font) {
  var out = [];
  String(str).split('\n').forEach(function (para) {
    if (para === '') { out.push(''); return; }
    var words = para.split(' ');
    var line = '';
    words.forEach(function (word, wi) {
      var cand = line === '' ? word : line + ' ' + word;
      if (G.textWidth(cand, font) <= maxW) { line = cand; return; }
      if (line !== '') { out.push(line); line = ''; }
      // word itself too long: hard-break
      var chunk = '';
      for (var i = 0; i < word.length; i++) {
        if (G.textWidth(chunk + word[i], font) > maxW) { out.push(chunk); chunk = ''; }
        chunk += word[i];
      }
      line = chunk;
    });
    out.push(line);
  });
  return out;
};

// ------------------------------------------------------------------ screen
// The game renders into a small canvas (about 400x220 pixels) which is then
// enlarged by a whole-number factor, so every pixel stays square and sharp.
G.screen = {
  canvas: null, ctx: null,        // display canvas (device pixels)
  buf: null, bctx: null,          // low-res buffer
  W: 400, H: 220, scale: 2, ox: 0, oy: 0, dpr: 1,
};
G.initScreen = function () {
  var S = G.screen;
  S.canvas = document.getElementById('screen');
  S.ctx = S.canvas.getContext('2d');
  S.buf = document.createElement('canvas');
  S.bctx = S.buf.getContext('2d');
  window.addEventListener('resize', G.resize);
  window.addEventListener('orientationchange', function () { setTimeout(G.resize, 200); });
  G.resize();
};
G.resize = function () {
  var S = G.screen;
  var dpr = window.devicePixelRatio || 1;
  var cw = window.innerWidth, ch = window.innerHeight;
  var dw = Math.floor(cw * dpr), dh = Math.floor(ch * dpr);
  // choose the largest whole scale that still shows at least ~360x200
  var sc = Math.max(1, Math.floor(Math.min(dw / 360, dh / 200)));
  if (G.settings && G.settings.zoom === 'far' && sc > 2) sc -= 1;
  if (G.settings && G.settings.zoom === 'near') sc += 1;
  S.scale = sc;
  S.W = Math.ceil(dw / sc);
  S.H = Math.ceil(dh / sc);
  S.dpr = dpr;
  S.canvas.width = dw; S.canvas.height = dh;
  S.canvas.style.width = cw + 'px'; S.canvas.style.height = ch + 'px';
  S.buf.width = S.W; S.buf.height = S.H;
  S.bctx.imageSmoothingEnabled = false;
  S.ctx.imageSmoothingEnabled = false;
  S.portrait = ch > cw;
};
G.present = function () {
  var S = G.screen;
  S.ctx.imageSmoothingEnabled = false;
  S.ctx.drawImage(S.buf, 0, 0, S.W, S.H, 0, 0, S.W * S.scale, S.H * S.scale);
};
// convert client (CSS px) coordinates to low-res pixel coordinates
G.toPix = function (cx, cy) {
  var S = G.screen;
  return { x: Math.floor(cx * S.dpr / S.scale), y: Math.floor(cy * S.dpr / S.scale) };
};

// filled rectangle helper (UI only; game objects are always sprites)
G.rect = function (ctx, x, y, w, h, color) {
  ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

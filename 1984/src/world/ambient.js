// Small motions that keep an outdoor scene alive without drawing attention:
// light on moving water, the crowns of trees stirring in the wind, the
// shadows of clouds driven across the ground, glints on puddles, rings
// where a foot or a stone breaks the water.  All of it follows one wind,
// G.wind(), which also drives the dust eddies and the smoke.  A map asks
// for it with  ambient: { clouds: true, water: true }  and marks props
// with  sway: { top: <y where the crown ends>, amp: <pixels> }.
'use strict';
// April 1984: "a bright cold day", "the vile wind".  Gusts come and go.
G.wind = function (t) {
  t = t === undefined ? G.t : t;
  var g = 0.55 + 0.25 * Math.sin(t * 0.21) + 0.2 * Math.sin(t * 0.53 + 1.3) * Math.sin(t * 0.17);
  return Math.max(0.15, g);
};
G.AMB = {
  water: [], puddles: [], clouds: [], rings: [],
  hash: function (a, b) { var h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; },
  enter: function (def) {
    var A = G.AMB, M = G.world.map; A.water = []; A.puddles = []; A.rings = []; A.def = def.ambient || null;
    if (!A.def) return;
    var L = M.layers.ground;
    for (var y = 0; y < M.h; y++) for (var x = 0; x < M.w; x++) {
      var t = L[y * M.w + x]; if (!t) continue;
      var n = t[t.length - 1];
      if (/^wv_\d/.test(n)) A.water.push([x, y]);
      else if (/^st_pud/.test(n)) A.puddles.push([x * G.TILE + 4, y * G.TILE + 7, 8]);
    }
    (A.def.cells || []).forEach(function (c) { A.water.push(c); });
    G.world.props.forEach(function (p) {
      if (p.spr === 'puddle_pave') A.puddles.push([p.x + 3, p.y + 3, 10]);
      if (p.d.pond) A.pond = p;
    });
    // a few clouds, far apart, at fixed places on a long loop
    A.clouds = [];
    if (A.def.clouds) for (var i = 0; i < 4; i++) A.clouds.push({ x: i * 640 + A.hash(i, 3) * 200, y: 120 + A.hash(i, 7) * (M.ph - 240), s: i % 3 });
  },
  // a cloud's shadow: an irregular blob made once of overlapping ellipses
  cloudImg: function (k) {
    var A = G.AMB; A._img = A._img || [];
    if (A._img[k]) return A._img[k];
    var c = document.createElement('canvas'), W = 360, H = 190; c.width = W; c.height = H;
    var x = c.getContext('2d'); x.fillStyle = '#000';
    for (var i = 0; i < 9; i++) {
      var rx = 50 + A.hash(k, i) * 70, ry = 30 + A.hash(i, k + 5) * 34, ex = 70 + A.hash(k + 9, i) * (W - 140), ey = 50 + A.hash(i + 3, k) * (H - 100);
      x.beginPath(); x.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2); x.fill();
    }
    // pixel the edge: snap to 2px cells so the soft canvas ellipse reads as drawn
    var d = x.getImageData(0, 0, W, H), D = d.data;
    for (var yy = 0; yy < H; yy += 2) for (var xx = 0; xx < W; xx += 2) {
      var on = D[(yy * W + xx) * 4 + 3] > 128;
      for (var j = 0; j < 4; j++) { var o = ((yy + (j >> 1)) * W + xx + (j & 1)) * 4; D[o + 3] = on ? 255 : 0; }
    }
    x.putImageData(d, 0, 0);
    A._img[k] = c; return c;
  },
  update: function (dt) {
    var A = G.AMB; if (!A.def) return;
    var w = G.wind(), M = G.world.map;
    A.clouds.forEach(function (c) { c.x += (9 + 14 * w) * dt; if (c.x > M.pw + 40) { c.x = -400; c.y = 80 + Math.random() * (M.ph - 200); } });
    A.rings = A.rings.filter(function (r) { r.t += dt; return r.t < r.life; });
    // Winston's feet in a puddle
    var p = G.player;
    if (p && p.moving && A.puddles.length) {
      A.puddles.forEach(function (q) {
        if (Math.abs(p.x - q[0] - q[2] / 2) < q[2] / 2 + 2 && Math.abs(p.y - q[1]) < 4 && (!A._step || G.t - A._step > 0.3)) {
          A._step = G.t; A.ring(p.x, p.y - 1, 1); G.audio.play('splash', { v: 0.18 });
        }
      });
    }
  },
  ring: function (x, y, size) { G.AMB.rings.push({ x: x, y: y, t: 0, life: 0.9, s: size || 1 }); },
  // under the actors: light on water and puddles, rings
  drawGround: function (ctx, cx, cy) {
    var A = G.AMB; if (!A.def) return;
    var T = G.TILE, S = G.screen, w = G.wind();
    ctx.save();
    // the river: short bright dashes that drift with the current and come
    // and go; more of them, and quicker, when the wind roughens the water
    A.water.forEach(function (c) {
      var px = c[0] * T - cx, py = c[1] * T - cy;
      if (px < -T || py < -T || px > S.W || py > S.H) return;
      for (var i = 0; i < 2; i++) {
        var h = A.hash(c[0] * 3 + i, c[1]), ph = G.t * (0.5 + h * 0.4) + h * 10, k = ph % 1;
        if (k > 0.55 + w * 0.2) continue;
        var a = Math.sin(k / (0.55 + w * 0.2) * Math.PI);
        var gx = Math.round(px + (h * 13 + G.t * (4 + 3 * w)) % 16), gy = Math.round(py + 2 + A.hash(c[1], c[0] + i) * 12);
        if (gx > px + 13) continue;
        ctx.globalAlpha = 0.5 * a; G.rect(ctx, gx, gy, 2 + Math.round(h * 2), 1, '#c9d2d4');
        if (a > 0.7) { ctx.globalAlpha = 0.25 * a; G.rect(ctx, gx + 1, gy + 1, 2, 1, '#e6e9e4'); }
      }
    });
    // the bomb-crater pond: still water, a slow glint
    if (A.pond) {
      var P = A.pond, f = P.d.pond;
      for (var j = 0; j < 7; j++) {
        var hh = A.hash(j, 41), k2 = (G.t * 0.35 + hh) % 1; if (k2 > 0.6) continue;
        var ex = P.x + f[0] + hh * f[2], ey = P.y + f[1] + A.hash(41, j) * f[3];
        ctx.globalAlpha = 0.45 * Math.sin(k2 / 0.6 * Math.PI);
        G.rect(ctx, Math.round(ex - cx + Math.sin(G.t * 0.4 + j) * 2), Math.round(ey - cy), 3, 1, '#c9d2d4');
      }
    }
    // puddles: the sky in them shivers when the wind passes over
    A.puddles.forEach(function (q, i) {
      var px = q[0] - cx, py = q[1] - cy; if (px < -16 || py < -16 || px > S.W || py > S.H) return;
      var k3 = (G.t * (0.6 + w * 0.6) + A.hash(i, 9)) % 1;
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(k3 * Math.PI * 2);
      G.rect(ctx, Math.round(px + 1 + ((G.t * 3 * w + i) % (q[2] - 3))), Math.round(py), 2, 1, '#dfe3df');
    });
    // rings spreading on water
    A.rings.forEach(function (r) {
      var k4 = r.t / r.life, rad = Math.round(1 + k4 * (4 + r.s * 3)), x0 = Math.round(r.x - cx), y0 = Math.round(r.y - cy);
      ctx.globalAlpha = 0.6 * (1 - k4);
      G.rect(ctx, x0 - rad, y0, 1, 1, '#dfe3df'); G.rect(ctx, x0 + rad, y0, 1, 1, '#dfe3df');
      G.rect(ctx, x0 - Math.round(rad * 0.6), y0 - 1, Math.round(rad * 1.2) + 1, 1, '#dfe3df');
      G.rect(ctx, x0 - Math.round(rad * 0.6), y0 + 1, Math.round(rad * 1.2) + 1, 1, '#dfe3df');
    });
    ctx.restore();
  },
  // over everything outdoors: cloud shadows sliding across roofs and ground
  drawSky: function (ctx, cx, cy) {
    var A = G.AMB; if (!A.def || !A.clouds.length) return;
    var S = G.screen;
    ctx.save(); ctx.globalAlpha = 0.11;
    A.clouds.forEach(function (c) {
      var img = A.cloudImg(c.s), x = Math.round(c.x - cx), y = Math.round(c.y - cy);
      if (x > S.W || y > S.H || x + img.width < 0 || y + img.height < 0) return;
      ctx.drawImage(img, x, y);
    });
    ctx.restore();
  },
};
// a tree's crown stirring: the sprite drawn in thin bands, each shifted a
// pixel or two by the wind, more at the top than near the trunk
G.drawSway = function (ctx, name, x, y, sw, phase) {
  var s = G.spr(name); if (!s) return;
  var top = Math.min(sw.top, s.h), band = 3, w = G.wind();
  for (var by = 0; by < top; by += band) {
    var bh = Math.min(band, top - by), k = 1 - by / top;
    var off = Math.round((Math.sin(G.t * (1.1 + w * 0.9) + phase - by * 0.035) * 0.6 + 0.5 * w) * (sw.amp || 1.5) * k * k);
    ctx.drawImage(s.img, s.x, s.y + by, s.w, bh, Math.round(x) + off, Math.round(y) + by, s.w, bh);
  }
  if (top < s.h) ctx.drawImage(s.img, s.x, s.y + top, s.w, s.h - top, Math.round(x), Math.round(y) + top, s.w, s.h - top);
};
(function () {
  var draw = G.Prop.prototype.draw;
  G.Prop.prototype.draw = function (ctx, cx, cy) {
    if (!this.d.sway || this.d.draw) return draw.call(this, ctx, cx, cy);
    var sh = this.d.shadow; if (sh) G.draw(ctx, sh[0], this.x - cx + sh[1], this.y - cy + sh[2]);
    G.drawSway(ctx, this.frameName(), this.x - cx, this.y - cy, this.d.sway, this.x * 0.013 + this.y * 0.007);
    if (this.d.overlay) this.d.overlay.call(this, ctx, this.x - cx, this.y - cy, this.state());
  };
})();
G.events.on('enter', function () { if (G.world.map) G.AMB.enter(G.world.map.def); });

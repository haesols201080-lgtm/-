// Cast shadows, for depth.  At one o'clock on an April afternoon the sun
// stands a little west of south, so everything that stands up throws its
// shadow back and a little to the right of it, onto the ground behind:
// trees, lamps, benches, people, and the houses into the gaps and yards
// beside them.  Each shadow is the thing's own picture as a silhouette,
// laid down on the ground by a shear.  A map asks for it with
//   sun: { lean: 0.38, len: 0.42, alpha: 0.2 }
// and buildings that should throw theirs are marked  cast: true.
'use strict';
G.SHADOW = {
  cache: {},
  sil: function (name) {
    var C = G.SHADOW.cache; if (C[name]) return C[name];
    var s = G.spr(name); if (!s) return null;
    var c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    var x = c.getContext('2d');
    x.drawImage(s.img, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#141026'; x.fillRect(0, 0, s.w, s.h);
    C[name] = c; return c;
  },
  // lay the silhouette of picture `name`, drawn at (sx, sy) on the screen,
  // down on the ground from its foot line baseY
  lay: function (ctx, name, sx, sy, baseY, flip, sun) {
    var img = G.SHADOW.sil(name); if (!img) return;
    var a = sun.lean, b = sun.len;
    ctx.save();
    ctx.setTransform(flip ? -1 : 1, 0, -a, b, (flip ? sx + img.width : sx) + a * (baseY - sy), baseY - b * (baseY - sy));
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  },
};
G.drawCastShadows = function (ctx, cx, cy) {
  var W = G.world, M = W.map, sun = M && M.def.sun; if (!sun) return;
  var S = G.screen, SH = G.SHADOW;
  ctx.save(); ctx.globalAlpha = sun.alpha || 0.2;
  W.props.forEach(function (p) {
    if (!p.visible() || !(p.layer === 'sort' || p.d.cast) || p.d.noShadow) return;
    var name = p.frameName && p.frameName(); var s = name && G.spr(name); if (!s || s.h < 10) return;
    var sx = Math.round(p.x - cx), sy = Math.round(p.y - cy);
    if (sx > S.W + 40 || sx + s.w < -s.h || sy > S.H + 20 || sy + s.h < -20) return;
    var f = p.d.foot, base = f ? p.y + f[1] + f[3] : p.y + s.h;
    SH.lay(ctx, name, sx, sy, Math.round(base - cy), p.flip, sun);
  });
  W.actors.forEach(function (a) {
    if (!a.visible || a.pose && a.pose.sit) return;
    var n = a.spriteName(), s = G.spr(n); if (!s) return;
    var flip = a.pose ? !!a.pose.flip : a.dir === 'left';
    var ax = s.ax || 8; if (flip && s.ax) ax = s.w - s.ax;
    var sx = Math.round(a.x - cx - ax), sy = Math.round(a.y - cy - (s.ay || 31));
    SH.lay(ctx, n, sx, sy, Math.round(a.y - cy), flip, sun);
  });
  ctx.restore();
};

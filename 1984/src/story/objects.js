// Interactions with things in the world (stub, filled in below).
'use strict';
G.drawBroadcast = function (ctx, x, y, which) {
  var f = G.tele && G.tele.frame ? G.tele.frame() : 'tele_pigiron';
  if (which === 'small') return;
  G.draw(ctx, f, x, y, false, 0.85);
};
G.drawTableTop = function () {};
G.drawShelfItems = function (ctx, x, y, st) {
  if (st.gin) G.draw(ctx, 'shelf_gin', x + 4, y - 4);
  if (st.cup) G.draw(ctx, 'shelf_cup', x + 13, y + 2);
  if (st.tin) G.draw(ctx, 'shelf_tin', x + 23, y);
};
G.INTERACT.look = function (p) { G.run(function* () { yield G.narr(p.d.look); }); };

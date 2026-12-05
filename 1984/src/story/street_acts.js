// Things Winston can do in the street and the building besides looking at
// them [보충]: sit a minute on a bench, buy the paper at the kiosk, deal on
// the free market for razor blades (I.1), read the notices, stop at the pub
// door, look into the bins and the still water of the New River, try the
// light (the current is off by day, I.1).  Each says something different
// the next time.
'use strict';
G.pickLine = function (list, key) {
  if (!Array.isArray(list)) return list;
  var F = G.S.flags, k = '_pk_' + key, i = F[k] || 0; F[k] = i + 1;
  return list[i % list.length];
};
// a look whose text is a list says the next line each time
G.INTERACT.look = function (p) { G.run(function* () { yield G.narr(G.pickLine(p.d.look, p.key || p.id)); }); };

G.INTERACT.sit = function (p) {
  var pl = G.player, bx = p.x + 15, front = p.y + 19;
  G.cut(function* () {
    yield G.walkTo(pl, bx, front, 'down');
    G.audio.play('chair', { v: 0.25 });
    pl.dir = 'down'; pl.y = p.y + 15; pl.setPose(['winston_sitf_0'], 1, true);
    yield 0.5;
    yield G.narr(G.pickLine(G.TEXT.bench, 'bench'));
    G.S.clock.min += 2;
    yield 0.4;
    pl.setPose(null); pl.y = front;
  }, 'bench');
};
G.INTERACT.kiosk = function (p) {
  G.run(function* () {
    yield G.narr(G.TEXT.sqKiosk);
    if (!G.inv.has('money')) { yield G.narr(G.TEXT.noMoney); return; }
    var c = G.ask('무엇을 살까?', [{ t: '『타임스』 한 부', v: 'times' }, { t: '빅토리 담배 한 갑', v: 'cig' }, { t: '그만둔다', v: 'no' }]);
    yield c;
    if (c.result === 'times') { G.inv.take('money', 1); G.audio.play('clink', { v: 0.5 }); G.inv.add('times', 1); yield G.narr(G.TEXT.buyTimes); }
    else if (c.result === 'cig') { G.inv.take('money', 1); G.audio.play('clink', { v: 0.5 }); G.inv.add('cigarettes', 10); yield G.narr(G.TEXT.buyCigs); }
  });
};
G.INTERACT.stall = function (p) {
  G.run(function* () {
    yield G.narr(G.pickLine(G.TEXT.stallLook, 'stall'));
    if (!G.inv.has('money')) { yield G.narr(G.TEXT.noMoney); return; }
    var c = G.ask(G.TEXT.freeMarket, [{ t: '면도날을 산다', v: 'razor' }, { t: '구두끈을 산다', v: 'laces' }, { t: '그냥 지나간다', v: 'no' }]);
    yield c;
    if (c.result === 'no') { yield G.narr(G.TEXT.stallNo); return; }
    G.inv.take('money', 1); G.audio.play('clink', { v: 0.5 });
    G.inv.add(c.result, c.result === 'razor' ? 2 : 1);
    yield G.narr(c.result === 'razor' ? G.TEXT.buyRazor : G.TEXT.buyLaces);
  });
};
G.INTERACT.notice = function (p) {
  G.run(function* () {
    G.audio.play('paper', { dur: 0.12, v: 0.3 });
    var L = G.TEXT[p.d.notices || 'notices'];
    yield G.narr(G.pickLine(L, p.d.notices || 'notices'));
  });
};
G.INTERACT.pubdoor = function (p) {
  G.run(function* () {
    G.audio.play('creak', { f: 200, dur: 0.3, v: 0.3 });
    yield G.narr(G.pickLine(G.TEXT.pubDoor, 'pub'));
  });
};
G.INTERACT.bin = function (p) {
  G.run(function* () { G.audio.play('clunk', { v: 0.35 }); yield G.narr(G.pickLine(G.TEXT.bins, 'bins')); });
};
G.INTERACT.water = function (p) {
  G.run(function* () { yield G.narr(G.pickLine(G.TEXT.riverLook, 'river')); if (G.AMB) G.AMB.ring(G.player.x, G.player.y - 30, 2); });
};
G.INTERACT.lamp = function (p) { G.run(function* () { yield G.narr(G.pickLine(G.TEXT.lampLook, 'lamp')); }); };
G.INTERACT.wash = function (p) { G.run(function* () { yield G.narr(G.pickLine(G.TEXT.washLook, 'wash')); }); };
G.INTERACT.lightswitch = function (p) {
  G.run(function* () { G.audio.play('switch', { v: 0.6 }); yield 0.3; yield G.narr(G.pickLine(G.TEXT.lightOff, 'light')); });
};

'use strict';
G.CHAPTERS = {
  p1c1: {
    title: '제1부 제1장',
    start: function () { G.enterMap('flat', 'door'); },
    resume: function () { G.enterMap(G.S.map, [G.S.px, G.S.py, G.S.dir]); },
  },
};
G.drawTitleScene = G.drawTitleScene || function (ctx) { G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#1b1a23'); };

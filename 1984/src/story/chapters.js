'use strict';
// Chapters register themselves here (story/chapter1.js, ...).  Each has
// a title, start() for a new game and resume() for a loaded save.
G.CHAPTERS = {};
G.drawTitleScene = G.drawTitleScene || function (ctx) { G.rect(ctx, 0, 0, G.screen.W, G.screen.H, '#1b1a23'); };

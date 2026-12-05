'use strict';
// Chapters register themselves here (story/chapter1.js, ...).  Each has
// a title, start() for a new game and resume() for a loaded save.
G.CHAPTERS = {};
// Title: the real street outside Victory Mansions, the camera drifting slowly
// along the house-fronts under the posters, dimmed.
G.drawTitleScene = function (ctx, t) {
  var W = G.world, S = G.screen;
  if (!G._title) {
    var def = G.MAPS.street;
    G._title = { map: G.buildMap(def), props: (def.props || []).map(function (d) { return new G.Prop('street', d); }) };
  }
  var keep = { map: W.map, props: W.props, actors: W.actors, particles: W.particles, cam: W.cam, shake: W.shake };
  var span = G._title.map.pw - S.W, k = (Math.sin(t * 0.035 - 1.2) + 1) / 2;
  W.map = G._title.map; W.props = G._title.props; W.actors = []; W.particles = []; W.shake = 0;
  W.cam = { x: Math.round(60 + k * Math.max(0, span - 120)), y: 300 };
  G.drawWorld(ctx);
  W.map = keep.map; W.props = keep.props; W.actors = keep.actors; W.particles = keep.particles; W.cam = keep.cam; W.shake = keep.shake;
  ctx.save();
  ctx.globalAlpha = 0.62; G.rect(ctx, 0, 0, S.W, S.H, '#0d0c12');
  ctx.globalAlpha = 0.25; G.rect(ctx, 0, 0, S.W, Math.floor(S.H * 0.42), '#0d0c12');
  ctx.restore();
};

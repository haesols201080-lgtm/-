// The people of Victory Mansions and its street on the afternoon of the
// first chapter, with their timetables.  None of them is in the novel's
// first chapter: they are [보충], the ordinary life of a London district
// going on around Winston (see docs/p1c1_notes.md).  Party members do not
// greet each other in the street; proles keep out of Party members' way.
'use strict';
G.LIFE.chapters.p1c1 = true;

// the old prole sweeper, all afternoon on the pavement in front of the
// Georgian houses west of Victory Mansions
G.LIFE.add({ id: 'sweeper', base: 'sweeper', speed: 18,
  looks: [
    '늙은 프롤 하나가 보도를 쓸고 있었다. 쓸어 낸 자리로 바람이 먼지를 도로 날라 왔다.',
    '노인은 비질을 멈추고 빗자루에 기댄 채, 당원이 지나가기를 기다렸다.',
  ],
  plan: [
    { t: 11 * 60, map: 'street', sweep: { x0: 40, x1: 520, y: 562 } },
    { t: 17 * 60, map: null },
  ] });

// a tall thin clerk with a briefcase, hurrying along the square and away
// down Canonbury Road
G.LIFE.add({ id: 'clerk', base: 'clerk', speed: 58,
  looks: [
    '서류 가방을 든 외부당원. 어느 부로 가는지 걸음이 빨랐다.',
    '그는 고개를 돌리지 않았다. 거리에서는 서로 아는 체하지 않는 편이 나았다.',
  ],
  plan: [
    { t: 12 * 60 + 59.8, map: 'street', walk: [[-14, 556], [1215, 556], [1215, 1940]], then: 'gone' },
    { t: null, map: null },
  ] });

// a prole woman going home with her string bag: down Canonbury Place, across
// the square, down the alley to the little street, in at her door
G.LIFE.add({ id: 'woman', base: 'woman', speed: 30,
  looks: [
    '장바구니를 든 프롤 여자. 그물 사이로 순무 몇 개와 감자 몇 알이 보였다.',
    '여자는 그를 쳐다보지도 않았다.',
  ],
  plan: [
    { t: 12 * 60 + 59.4, map: 'street', walk: [[2060, -10], [2060, 562], [1430, 562], [1430, 1290], [1680, 1290], [1680, 1652], [1521, 1652], [1521, 1636]],
      then: 'gone', door: function () { G.STREET.hutDoor(); } },
    { t: null, map: null },
  ] });

// the neighbour from the fifth floor going out: down the five flights, out
// of the glass doors and away east.  Winston meets him somewhere on the stairs.
(function () {
  var T = G.TILE, SW = G.SW, R5 = SW.bandTop(5);
  var X_E = 26 * T, X_W = 4 * T, fy = function (f, k) { return (SW.bandTop(f) + 3 + k) * T + 8; };
  var path = [[22 * T + 8, fy(5, 0)], [X_E, fy(5, 3)],
    [X_E, fy(4, 0)], [X_E - 16, fy(4, 3)], [X_W, fy(4, 3)],
    [X_W, fy(3, 0)], [X_W + 16, fy(3, 3)], [X_E, fy(3, 3)],
    [X_E, fy(2, 0)], [X_E - 16, fy(2, 3)], [X_W, fy(2, 3)],
    [X_W, fy(1, 0)], [X_W + 16, fy(1, 3)], [X_E, fy(1, 3)],
    [X_E, (SW.HALL + 3) * T + 8], [X_E - 16, (SW.HALL + 5) * T], [15 * T, (SW.HALL + 8) * T + 8], [15 * T, (SW.walls.length - 1) * T + 6]];
  G.LIFE.add({ id: 'neighbour', base: 'neighbour', speed: 30,
    looks: [
      '같은 건물에 사는 남자. 계단에서 마주쳐도 서로 고개만 까딱할 뿐이었다.',
      '그는 눈을 내리깐 채 지나갔다.',
    ],
    near: function (a) {
      var p = G.player;
      if (!this.passed && Math.abs(p.x - a.x) < 28 && Math.abs(p.y - a.y) < 22) { this.passed = true; G.audio.play('cough', { v: 0.35 }); }
    },
    plan: [
      { t: 13 * 60 + 3, map: 'hall', walk: path, from: ['creak', { f: 160, dur: 0.5, v: 0.6 }], then: 'gone',
        door: function () {
          G.doorAnim['hall:vmdoor_in'] = { t: G.t, open: true };
          G.audio.play('doorGlass', { v: 0.5 });
          G.run(function* () { yield 0.9; G.doorAnim['hall:vmdoor_in'] = { t: G.t, open: false, shut: ['doorGlass', { v: 0.4 }] }; });
        } },
      { t: null, map: 'street', walk: [[864, 542], [872, 566], [1440, 566], [2060, 566], [2060, -20]], speed: 40, then: 'gone' },
      { t: null, map: null },
    ] });
  void R5;
})();

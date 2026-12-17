// ===================== façades: analytic window grid + interior mapping (parallax rooms behind glass) =====================
// Windows are dark, glossy glass (Fresnel sky reflection from the standard BRDF) and the room behind each pane
// (ceiling lights, back wall, desks, blinds) is ray-traced in a box per bay/floor and added as emission.
const FACADE_KINDS = {
  //            bay  floor  window rect (fractions of the bay/floor)  mullion  wall photo / tint (linear)   glass tint      room depth
  curtain:  { bay: 1.52, fl: 4.0, wx: [.02, .98], wy: [.27, .98], mul: .045, wall: 'brushed_concrete', wt: [.07, .08, .09], gt: [.55, .62, .66], depth: 6, spandrelGlass: 1 },
  curtainG: { bay: 1.52, fl: 4.1, wx: [.02, .98], wy: [.24, .98], mul: .04, wall: 'brushed_concrete', wt: [.06, .1, .1], gt: [.42, .62, .6], depth: 6, spandrelGlass: 1 },
  tower:    { bay: 1.52, fl: 4.15, wx: [.07, .93], wy: [.2, .98], mul: .03, wall: 'brushed_concrete', wt: [.55, .56, .56], gt: [.55, .62, .67], depth: 8, fins: 1 },
  punched:  { bay: 3.0, fl: 3.8, wx: [.14, .86], wy: [.26, .86], mul: .035, wall: 'concrete_wall_004', wt: [.32, .31, .29], gt: [.6, .64, .66], depth: 5 },
  stone:    { bay: 2.6, fl: 3.9, wx: [.2, .8], wy: [.3, .86], mul: .04, wall: 'concrete_wall_004', wt: [.42, .37, .3], gt: [.62, .64, .64], depth: 5 },
  brick:    { bay: 2.3, fl: 3.6, wx: [.24, .76], wy: [.28, .86], mul: .05, wall: 'red_brick_03', wt: [1, 1, 1], gt: [.62, .64, .64], depth: 4.5, wscale: 2 },
  concrete: { bay: 3.2, fl: 3.7, wx: [.08, .92], wy: [.3, .8], mul: .03, wall: 'concrete_wall_004', wt: [.36, .36, .35], gt: [.6, .64, .66], depth: 5 },
  foundry:  { bay: 1.52, fl: 4.27, wx: [.02, .98], wy: [.22, .98], mul: .04, wall: 'brushed_concrete', wt: [.05, .09, .09], gt: [.38, .6, .58], depth: 7, spandrelGlass: 1, yoff: 1.38 }, // 500 Howard: floors 2.. start at 5.65 m
  store:    { bay: 6.0, fl: 4.5, wx: [.03, .97], wy: [.03, .8], mul: .05, wall: 'brushed_concrete', wt: [.1, .1, .1], gt: [.72, .74, .73], depth: 9, store: 1 },
};
const FACADE_GLSL = /* glsl */`
varying vec3 vFW; varying vec2 vFUv; varying vec3 vFN;
uniform float uBay, uFl, uMul, uDepth, uNight, uSeed, uWScale, uSpandrelGlass, uFins, uStore, uDay, uYOff;
uniform vec4 uWin; uniform vec3 uWT, uGT, uWMean;
float fHash(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float fNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(fHash(i), fHash(i + vec2(1, 0)), u.x), mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), u.x), u.y); }
float gFbmF(vec2 p) { return .55 * fNoise(p) + .3 * fNoise(p * 2.1 + 5.) + .15 * fNoise(p * 4.3 + 9.); }
// interior colour of the room seen through a pane: returns rgb (radiance)
vec3 roomColor(vec3 ro, vec3 rd, vec3 room, vec2 cell, out float dist) {
  vec3 t3; t3.x = ((rd.x > 0. ? room.x : 0.) - ro.x) / rd.x; t3.y = ((rd.y > 0. ? room.y : 0.) - ro.y) / rd.y; t3.z = (room.z - ro.z) / max(rd.z, 1e-4);
  float t = min(min(t3.x, t3.y), t3.z); vec3 h = ro + rd * t; dist = t;
  float rnd = fHash(cell + uSeed), rnd2 = fHash(cell * 1.7 + uSeed + 3.1);
  float lit = step(rnd, mix(.78, .35, uNight));            // share of rooms with lights on (daytime offices are mostly lit)
  float L = lit * (uStore > .5 ? .85 : .75);
  vec3 col;
  // per-room finish: warm neutral / cool grey / timber / dark lobby
  vec3 wallC = rnd2 < .3 ? vec3(.55, .52, .47) : rnd2 < .55 ? vec3(.36, .38, .4) : rnd2 < .8 ? vec3(.42, .3, .2) : vec3(.16, .16, .17);
  if (t == t3.y && rd.y > 0.) { // ceiling with linear light fixtures
    vec2 q = fract(vec2(h.x / 1.8 + rnd, h.z / 2.4)); float panel = step(abs(q.x - .5), .045) * step(abs(q.y - .5), .38);
    col = mix(vec3(.42, .43, .43) * (.12 + .4 * L), vec3(1., .96, .88) * (2.2 * L + .03), panel);
  } else if (t == t3.y) { // floor
    col = mix(vec3(.07, .07, .075), vec3(.16, .13, .1), rnd2) * (.25 + .8 * L);
  } else if (t == t3.z) { // back wall with desks / shelving / screens
    col = wallC * (.18 + .6 * L);
    float desk = step(h.y, .76) * step(.7, h.y + .06); float scr = step(.8, h.y) * step(h.y, 1.25) * step(.3, fract(h.x / 1.6 + rnd)) * step(fract(h.x / 1.6 + rnd), .62);
    col = mix(col, vec3(.08, .08, .09) * (.4 + L), max(desk, step(h.y, .74) * .6));
    col = mix(col, vec3(.2, .3, .42) * (.5 + 2. * L), scr * step(.35, rnd2));
    if (uStore > .5) { // shelving with goods of varied colour, a counter
      float row = floor(h.y / .45), slot = floor(h.x / .3); float shelf = step(.5, fract(h.y / .45)) * step(h.y, 2.2) * step(.25, fHash(cell + 4.4));
      vec3 goods = .3 + .28 * vec3(fHash(vec2(slot, row) + cell), fHash(vec2(row, slot) + cell + 1.3), fHash(vec2(slot + row, row) + cell + 2.7));
      col = mix(col, goods * (.2 + .6 * L), shelf * .55);
    }
  } else { // side walls (partition / column)
    col = vec3(.55, .54, .52) * (.18 + .7 * L);
  }
  col *= 1. - .35 * smoothstep(1., 0., min(min(h.x, room.x - h.x), min(h.y, room.y - h.y)));  // corner occlusion
  col *= mix(1., .55, smoothstep(2., 9., t));  // light falls off away from the window
  return col;
}
`;
// glass panes are never perfectly coplanar: each one is tilted a little (and bowed), so reflections break up pane by pane
const FACADE_NORMAL = /* glsl */`
if (glass > .5) {
  vec2 pc = vec2(fs / uBay, ft / uFl); vec2 pf = fract(pc) - .5; vec2 pid = floor(pc);
  float ax = (fHash(pid + uSeed + 1.7) - .5) * .045, ay = (fHash(pid + uSeed + 4.2) - .5) * .045;
  vec3 tw = fT * (ax + pf.x * .025) + fB * (ay + pf.y * .02);
  normal = normalize(normal + (viewMatrix * vec4(tw, 0.)).xyz);
}
`;
const FACADE_FRAG = /* glsl */`
float fs = vFUv.x * 6.;                // metres along the façade
float ft = vFW.y - uYOff;              // metres above the floor grid origin
vec2 fcell = floor(vec2(fs / uBay, ft / uFl)); vec2 ff = fract(vec2(fs / uBay, ft / uFl));
vec3 fN = normalize(vFN); vec3 fT = normalize(cross(vec3(0., 1., 0.), fN)); vec3 fB = vec3(0., 1., 0.);
float inWin = step(uWin.x, ff.x) * step(ff.x, uWin.y) * step(uWin.z, ff.y) * step(ff.y, uWin.w);
// mullions (vertical split in the middle of wide windows)
float mulx = abs(ff.x - .5) * uBay; float mull = step(mulx, uMul * .5) * step(2.2, uBay);
float glass = inWin * (1. - mull);
if (uFins > .5) { float fin = step(abs(ff.x - .02) * uBay, .09); glass *= 1. - fin; }
vec3 fWall; float fRough = .85;
{
  vec2 wuv = vec2(fs, ft) / (2. * uWScale);
  vec3 tx = texture2D(map, wuv).rgb / max(uWMean, vec3(.02));
  fWall = uWT * mix(vec3(1.), tx, .8);
  // frames: darker aluminium around the glass
  vec2 e = vec2(min(abs(ff.x - uWin.x), abs(ff.x - uWin.y)) * uBay, min(abs(ff.y - uWin.z), abs(ff.y - uWin.w)) * uFl);
  float frame = inWin * (1. - glass) + (1. - inWin) * step(min(e.x, e.y), .06) * step(uWin.x - .02, ff.x) * step(ff.x, uWin.y + .02) * step(uWin.z - .02, ff.y) * step(ff.y, uWin.w + .02);
  fWall = mix(fWall, vec3(.05, .055, .06), clamp(frame, 0., 1.));
  if (uSpandrelGlass > .5 && inWin < .5) { fWall = mix(fWall, uGT * .05, .85); fRough = .15; }
  // weathering: panel-to-panel tone, rain streaks washing down from every sill and from the parapet, splash grime at street level
  fWall *= .9 + .2 * fHash(fcell * 1.31 + uSeed + 2.);
  float colX = floor(fs * 2.3); float sk = fHash(vec2(colX, uSeed)) ;
  float below = fract(ft / uFl) < uWin.z ? 1. - fract(ft / uFl) / max(uWin.z, .01) : 0.;      // 1 right under a window, fading down
  float streak = smoothstep(.45, 1., sk) * below * (.55 + .45 * fHash(vec2(colX, fcell.y)));
  fWall *= 1. - .28 * streak * (uSpandrelGlass > .5 ? .5 : 1.);
  fWall *= mix(.7, 1., smoothstep(.0, 1.4, ft));                                              // splash / soot band at the base
  fWall *= 1. - .12 * smoothstep(.5, .85, fHash(vec2(floor(fs * .6), floor(ft * .25)) + uSeed)); // patched / repainted areas
}
vec3 fEm = vec3(0.);
if (glass > .5) {
  vec3 dirW = normalize(vFW - cameraPosition);
  vec3 rd = normalize(vec3(dot(dirW, fT), dot(dirW, fB), -dot(dirW, fN)));
  float ww = (uWin.y - uWin.x) * uBay, wh = (uWin.w - uWin.z) * uFl;
  vec3 room = vec3(ww, uFl * .92, uDepth);
  vec3 ro = vec3((ff.x - uWin.x) * uBay, (ff.y - uWin.z) * uFl + uFl * (uWin.z - .02), 0.);
  float dist; vec3 rc = roomColor(ro, rd, room, fcell, dist);
  // roller blinds partly down
  float blind = fHash(fcell + uSeed + 7.7); float bl = blind > .55 ? (blind - .55) * 1.6 : 0.;
  float yb = (ff.y - uWin.z) / (uWin.w - uWin.z);
  if (yb > 1. - bl) rc = vec3(.5, .48, .44) * (.35 + .4 * uDay);
  float cosv = clamp(dot(-dirW, fN), 0., 1.); float fres = .04 + .96 * pow(1. - cosv, 5.);
  float pv = fHash(fcell + uSeed * 1.9 + 11.);
  vec3 gt = uGT * (.88 + .24 * pv);                                     // panes from different batches / coatings
  float film = smoothstep(.35, 0., yb) * .25 + .1 * gFbmF(vec2(fs, ft) * 1.3);  // dust and dried rain at the bottom of each pane
  fEm = rc * gt * mix(.5, .3, uDay) * (1. - fres) * (uStore > .5 ? .55 : 1.) * (1. - film * .6);
  diffuseColor.rgb = uGT * .015 + vec3(.06, .058, .055) * film;
  fRough = .03 + .25 * film;
} else {
  diffuseColor.rgb = fWall;
}
`;
function facadeMat2(kind, variant = 0) {
  const key = 'f2:' + kind + ':' + variant; if (MAT[key]) return MAT[key];
  const K = FACADE_KINDS[kind] || FACADE_KINDS.punched, ph = PHOTO.tex[K.wall];
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, metalness: 0, envMapIntensity: 1.25 });
  if (ph) { m.map = ph.map; m.normalMap = ph.normal; m.normalScale.set(.5, .5); } else { const t = T('plaster'); m.map = t.map; }
  const vt = (variant % 3) * .08 - .08, base = (K.wall === 'red_brick_03' && ph) ? [ph.mean.x, ph.mean.y, ph.mean.z] : K.wt, wt = base.map(c => c * (1 + vt));
  const U = {
    uBay: { value: K.bay }, uFl: { value: K.fl }, uMul: { value: K.mul }, uDepth: { value: K.depth }, uNight: { value: 0 }, uDay: { value: 1 }, uSeed: { value: variant * 13.7 + kind.length },
    uWScale: { value: K.wscale || 1.5 }, uSpandrelGlass: { value: K.spandrelGlass || 0 }, uFins: { value: K.fins || 0 }, uStore: { value: K.store || 0 }, uYOff: { value: K.yoff || 0 },
    uWin: { value: new THREE.Vector4(K.wx[0], K.wx[1], K.wy[0], K.wy[1]) }, uWT: { value: new THREE.Vector3(...wt) }, uGT: { value: new THREE.Vector3(...K.gt) }, uWMean: { value: ph ? ph.mean : new THREE.Vector3(.5, .5, .5) },
  };
  m.userData.facade2 = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFW; varying vec2 vFUv; varying vec3 vFN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFUv = uv; vFN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FACADE_GLSL)
      .replace('#include <map_fragment>', FACADE_FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <normal_fragment_maps>', FACADE_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEm;');
  };
  m.customProgramCacheKey = () => 'facade2';
  return MAT[key] = m;
}
function setFacadeNight(k, day) { for (const [key, m] of Object.entries(MAT)) if (key.startsWith('f2:')) { m.userData.facade2.uNight.value = k; m.userData.facade2.uDay.value = day; } }

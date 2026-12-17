// ===================== façades: analytic window grid + interior mapping (parallax rooms behind glass) =====================
// Windows are dark, glossy glass (Fresnel sky reflection from the standard BRDF) and the room behind each pane
// (ceiling lights, back wall, desks, blinds) is ray-traced in a box per bay/floor and added as emission.
const FACADE_KINDS = {
  //            bay  floor  window rect (fractions of the bay/floor)  mullion  wall photo / tint (linear)   glass tint      room depth
  // rev: how deep the glass sits behind the wall face (m) · sill/lint: stone sill and lintel · fc/fw: sash frame colour and width · tr: transom height (fraction of the opening; 0 none)
  curtain:  { bay: 1.52, fl: 4.0, wx: [.02, .98], wy: [.27, .98], mul: .045, wall: 'brushed_concrete', wt: [.07, .08, .09], gt: [.55, .62, .66], depth: 6, spandrelGlass: 1 },
  curtainG: { bay: 1.52, fl: 4.1, wx: [.02, .98], wy: [.24, .98], mul: .04, wall: 'brushed_concrete', wt: [.06, .1, .1], gt: [.42, .62, .6], depth: 6, spandrelGlass: 1 },
  tower:    { bay: 1.52, fl: 4.15, wx: [.07, .93], wy: [.2, .98], mul: .03, wall: 'brushed_concrete', wt: [.55, .56, .56], gt: [.55, .62, .67], depth: 8, fins: 1 },
  punched:  { bay: 3.0, fl: 3.8, wx: [.14, .86], wy: [.26, .86], mul: .07, wall: 'concrete_wall_004', wt: [.32, .31, .29], gt: [.6, .64, .66], depth: 5, rev: .2, sill: 1, fc: [.035, .036, .038], fw: .055, tr: .74 },
  stone:    { bay: 2.6, fl: 3.9, wx: [.2, .8], wy: [.3, .86], mul: .06, wall: 'concrete_wall_004', wt: [.42, .37, .3], gt: [.62, .64, .64], depth: 5, rev: .3, sill: 1, lint: 1, fc: [.05, .04, .03], fw: .06, tr: .7 },
  brick:    { bay: 2.3, fl: 3.6, wx: [.24, .76], wy: [.28, .86], mul: .05, wall: 'red_brick_03', wt: [1, 1, 1], gt: [.62, .64, .64], depth: 4.5, wscale: .5, rev: .23, sill: 1, lint: 2, fc: [.62, .61, .58], fw: .065, tr: .5 },
  concrete: { bay: 3.2, fl: 3.7, wx: [.08, .92], wy: [.3, .8], mul: .045, wall: 'concrete_wall_004', wt: [.36, .36, .35], gt: [.6, .64, .66], depth: 5, rev: .15, fc: [.04, .042, .045], fw: .05 },
  foundry:  { bay: 1.52, fl: 4.27, wx: [.02, .98], wy: [.22, .98], mul: .04, wall: 'brushed_concrete', wt: [.05, .09, .09], gt: [.38, .6, .58], depth: 7, spandrelGlass: 1, yoff: 1.38 }, // 500 Howard: floors 2.. start at 5.65 m
  store:    { bay: 6.0, fl: 4.5, wx: [.03, .97], wy: [.03, .8], mul: .07, wall: 'brushed_concrete', wt: [.1, .1, .1], gt: [.72, .74, .73], depth: 9, store: 1, rev: .12, fc: [.05, .048, .045], fw: .07, tr: .67 },
};
// the sun direction (toward the sun, world space) for shadows inside window reveals; S.setTime updates it
const FACADE_SUN = { value: new THREE.Vector3(.3, .8, .3) }, FACADE_SUNC = { value: new THREE.Vector3(3, 3, 3) }; // direction · colour × intensity
const FACADE_GLSL = /* glsl */`
varying vec3 vFW; varying vec2 vFUv; varying vec3 vFN; flat varying float vFDoor; flat varying vec3 vFWall;
uniform float uBay, uFl, uMul, uDepth, uNight, uSeed, uWScale, uSpandrelGlass, uFins, uStore, uDay, uYOff, uRev, uSill, uLint, uFW, uTr;
uniform vec4 uWin; uniform vec3 uWT, uGT, uWMean, uFC, uSun, uSunC;
float fHash(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float fNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(fHash(i), fHash(i + vec2(1, 0)), u.x), mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), u.x), u.y); }
float gFbmF(vec2 p) { return .55 * fNoise(p) + .3 * fNoise(p * 2.1 + 5.) + .15 * fNoise(p * 4.3 + 9.); }
// interior colour of the room seen through a pane: returns rgb (radiance)
vec3 roomColor(vec3 ro, vec3 rd, vec3 room, vec2 cell, out float dist) {
  vec3 t3; t3.x = ((rd.x > 0. ? room.x : 0.) - ro.x) / rd.x; t3.y = ((rd.y > 0. ? room.y : 0.) - ro.y) / rd.y; t3.z = (room.z - ro.z) / max(rd.z, 1e-4);
  float t = min(min(t3.x, t3.y), t3.z); vec3 h = ro + rd * t; dist = t;
  float rnd = fHash(cell + uSeed), rnd2 = fHash(cell * 1.7 + uSeed + 3.1), rnd3 = fHash(cell * 2.9 + uSeed + 6.2);
  // homes behind brick row-house fronts (and some stone / punched mid-rises); offices and shops everywhere else
  float home = uStore > .5 ? 0. : uSill > .5 ? step(fHash(cell * 1.3 + uSeed + 8.), uLint > 1.5 ? .85 : .45) : 0.;
  float lit = step(rnd, mix(mix(.78, .22, home), mix(.35, .6, home), uNight)); // offices are lit by day, homes in the evening
  float L = lit * (uStore > .5 ? .85 : .75);
  vec3 col;
  if (home > .5) {
    float E = .3 * uDay * (1. - .5 * smoothstep(1., 4., h.z)) + .55 * L;     // daylight from the window, lamps
    vec3 paint = rnd2 < .35 ? vec3(.78, .75, .68) : rnd2 < .55 ? vec3(.62, .64, .6) : rnd2 < .7 ? vec3(.55, .6, .52) : rnd2 < .85 ? vec3(.5, .55, .62) : vec3(.75, .68, .55);
    if (t == t3.y && rd.y > 0.) {        // plain ceiling, a lamp in the middle
      col = vec3(.8, .78, .74) * E * .75 + vec3(1., .82, .55) * 2.5 * L * (1. - smoothstep(.1, .17, length(vec2(h.x - room.x * .5, h.z - 1.8))));
    } else if (t == t3.y) {              // floorboards and a rug
      float plank = fHash(vec2(floor(h.x / .14), floor(h.z / 1.3 + fract(floor(h.x / .14) * .37))) + cell);
      col = mix(vec3(.3, .19, .11), vec3(.45, .3, .17), plank) * E;
      float rug = step(abs(h.x - room.x * .5), room.x * .33) * step(abs(h.z - 2.3), 1.) * step(.4, rnd3);
      col = mix(col, (rnd3 < .7 ? vec3(.45, .2, .15) : vec3(.36, .37, .42)) * E, rug);
    } else if (t == t3.z) {              // back wall: a picture, a bookcase, a sofa
      col = paint * E;
      float pic = step(abs(h.x - room.x * (.3 + .4 * rnd3)), .32) * step(abs(h.y - 1.6), .23) * step(.3, rnd);
      col = mix(col, mix(vec3(.12, .1, .08), vec3(.55, .48, .36), fHash(floor(h.xy * 8.) + cell)) * E, pic);
      float bc = step(h.x, room.x * .3) * step(h.y, 2.05) * step(.5, rnd2);
      vec2 bq = vec2(floor(h.x / .035), floor(h.y / .36));
      vec3 bookC = .15 + .45 * vec3(fHash(bq + cell), fHash(bq + cell + 1.7), fHash(bq + cell + 3.1));
      col = mix(col, mix(vec3(.16, .11, .07), bookC, step(.07, fract(h.y / .36)) * step(.3, fHash(bq * 1.3 + cell))) * E, bc);
      float sofa = step(h.y, .85) * step(abs(h.x - room.x * .62), room.x * .28) * step(rnd3, .75);
      col = mix(col, (rnd < .5 ? vec3(.24, .26, .3) : vec3(.42, .34, .25)) * E * (h.y < .45 ? .75 : 1.), sofa);
    } else {                             // side walls, a door frame
      col = paint * E * .85; col *= 1. - .5 * step(abs(h.z - 3.), .45) * step(h.y, 2.1) * step(.5, rnd3);
    }
  } else {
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
} else if (fFace > .5) { // the inside faces of the opening: jambs face sideways, the sill faces up, the head faces down
  vec3 nw = fFace < 1.5 ? fT : fFace < 2.5 ? -fT : fFace < 3.5 ? fB : -fB;
  normal = normalize((viewMatrix * vec4(nw, 0.)).xyz);
} else if (fSillTop > .5) {
  normal = normalize((viewMatrix * vec4(normalize(fN * .45 + fB), 0.)).xyz);
}
`;
const FACADE_FRAG = /* glsl */`
float fs = vFUv.x * 6.;                // metres along the façade
float ft = vFW.y - uYOff;              // metres above the floor grid origin
vec2 fcell = floor(vec2(fs / uBay, ft / uFl)); vec2 ff = fract(vec2(fs / uBay, ft / uFl));
vec3 fN = normalize(vFN); vec3 fT = normalize(cross(vec3(0., 1., 0.), fN)); vec3 fB = vec3(0., 1., 0.);
vec2 wl = vec2(ff.x * uBay, ff.y * uFl);                                   // position inside this bay/floor (m)
float X0 = uWin.x * uBay, X1 = uWin.y * uBay, Y0 = uWin.z * uFl, Y1 = uWin.w * uFl;
float inWin = step(X0, wl.x) * step(wl.x, X1) * step(Y0, wl.y) * step(wl.y, Y1);
// street doors (planned in planStreetDoors, passed in uv.y): an entry door takes the place of the ground-floor window in its
// column; in a storefront bay with a door the centre mullion stops at the transom so it does not run behind the door glass
float wKill = 0., sDoor = 0.;
if (fcell.y < .5) {
  if (uStore > .5) { if (vFDoor > .5) sDoor = mod(floor((vFDoor + .25) / exp2(mod(fcell.x, 20.))), 2.); }
  else if (vFDoor > -.5) { float b0 = fcell.x * uBay; wKill = step(vFDoor - .8, b0 + X1) * step(b0 + X0, vFDoor + .8); }
}
// a window has to fit inside its wall: a lower block's roof or a part's base must not slice one in half
if (vFWall.z > .5) {
  float fb = fcell.y * uFl + uYOff;
  wKill = max(wKill, max(step(vFWall.x - .35, fb + Y1), step(fb + Y0, vFWall.y + .05)));
}
inWin *= 1. - wKill;
vec3 dirW = normalize(vFW - cameraPosition);
vec3 rd = normalize(vec3(dot(dirW, fT), dot(dirW, fB), -dot(dirW, fN)));  // view ray in façade space, z into the wall
vec3 sL = vec3(dot(uSun, fT), uSun.y, -dot(uSun, fN));                     // toward the sun, same space
// the opening has depth: follow the view ray into the reveal; it lands on the glass plane or on a jamb, the sill or the head
float fFace = 0., fDepth = 0.; vec2 gl = wl;
if (inWin > .5 && uRev > 0.) {
  float tg = uRev / max(rd.z, 1e-3), tb = tg; vec2 pg = wl + rd.xy * tg;
  if (pg.x < X0) { float t = (X0 - wl.x) / rd.x; if (t < tb) { tb = t; fFace = 1.; } }
  if (pg.x > X1) { float t = (X1 - wl.x) / rd.x; if (t < tb) { tb = t; fFace = 2.; } }
  if (pg.y < Y0) { float t = (Y0 - wl.y) / rd.y; if (t < tb) { tb = t; fFace = 3.; } }
  if (pg.y > Y1) { float t = (Y1 - wl.y) / rd.y; if (t < tb) { tb = t; fFace = 4.; } }
  vec3 hp = vec3(wl, 0.) + rd * tb; gl = clamp(hp.xy, vec2(X0, Y0), vec2(X1, Y1)); fDepth = hp.z;
}
// sun shadow inside the reveal: walk from the hit point toward the sun; if it leaves through the wall, it is shaded
float fShade = 1.;
if (inWin > .5 && uRev > 0. && sL.z < -.01) {
  vec2 q = gl + sL.xy * (fDepth / -sL.z);
  float outx = max(X0 - q.x, q.x - X1), outy = max(Y0 - q.y, q.y - Y1);
  fShade = 1. - .72 * smoothstep(-.01, .015, max(outx, outy));
}
// sash: frame around the glass, a mullion in wide openings, a transom (or a meeting rail on sash windows)
float frameIn = 0.;
if (inWin > .5 && fFace < .5) {
  float ex = min(gl.x - X0, X1 - gl.x), ey = min(gl.y - Y0, Y1 - gl.y);
  if (uRev > 0.) frameIn = step(min(ex, ey), uFW);
  frameIn = max(frameIn, step(abs(gl.x - (X0 + X1) * .5), uMul * .5) * step(1.6, X1 - X0) * (1. - sDoor * step(gl.y, Y0 + (Y1 - Y0) * uTr - uFW)));
  if (uTr > 0.) frameIn = max(frameIn, step(abs(gl.y - (Y0 + (Y1 - Y0) * uTr)), uFW * .55));
}
float glass = inWin * (1. - frameIn) * (1. - step(.5, fFace));
if (uFins > .5) { float fin = step(abs(ff.x - .02) * uBay, .09); glass *= 1. - fin; }
vec3 fWall; float fRough = .85, fSillTop = 0.;
{
  vec2 wuv = vec2(fs, ft) / (2. * uWScale);
  vec3 tx = texture2D(map, wuv).rgb / max(uWMean, vec3(.02));
  fWall = uWT * mix(vec3(1.), tx, .8);
  if (uRev <= 0.) { // curtain wall: darker aluminium around the glass
    vec2 e = vec2(min(abs(ff.x - uWin.x), abs(ff.x - uWin.y)) * uBay, min(abs(ff.y - uWin.z), abs(ff.y - uWin.w)) * uFl);
    float frame = inWin * (1. - glass) + (1. - inWin) * step(min(e.x, e.y), .06) * step(uWin.x - .02, ff.x) * step(ff.x, uWin.y + .02) * step(uWin.z - .02, ff.y) * step(ff.y, uWin.w + .02);
    fWall = mix(fWall, vec3(.05, .055, .06), clamp(frame, 0., 1.));
  }
  if (uSpandrelGlass > .5 && inWin < .5) { fWall = mix(fWall, uGT * .05, .85); fRough = .15; }
  // weathering: panel-to-panel tone, rain streaks washing down from every sill and from the parapet, splash grime at street level
  fWall *= .9 + .2 * fHash(fcell * 1.31 + uSeed + 2.);
  float colX = floor(fs * 2.3); float sk = fHash(vec2(colX, uSeed)) ;
  float below = fract(ft / uFl) < uWin.z ? 1. - fract(ft / uFl) / max(uWin.z, .01) : 0.;      // 1 right under a window, fading down
  float streak = smoothstep(.45, 1., sk) * below * (.55 + .45 * fHash(vec2(colX, fcell.y)));
  fWall *= 1. - .28 * streak * (uSpandrelGlass > .5 ? .5 : 1.);
  fWall *= mix(.7, 1., smoothstep(.0, 1.4, ft));                                              // splash / soot band at the base
  fWall *= 1. - .12 * smoothstep(.5, .85, fHash(vec2(floor(fs * .6), floor(ft * .25)) + uSeed)); // patched / repainted areas
  // stone sill under the opening (sticks out 5 cm: its top catches the light, it throws a shadow on the wall below)
  if (uSill > .5 && inWin < .5 && wKill < .5) {
    float sx = step(X0 - .07, wl.x) * step(wl.x, X1 + .07);
    float top = sx * step(Y0 - .075, wl.y) * step(wl.y, Y0);
    vec3 stoneC = vec3(.46, .43, .39) * (.9 + .2 * fHash(fcell + 3.3)) * (.85 + .15 * texture2D(map, wuv * 3.).r / max(uWMean.r, .02));
    if (top > .5) { fWall = stoneC; fSillTop = step(Y0 - .02, wl.y); fRough = .7; }
    float shLen = sL.z < -.01 && sL.y > 0. ? clamp(.05 * sL.y / -sL.z, 0., .35) : 0.;
    fWall *= 1. - .55 * sx * step(Y0 - .075 - shLen, wl.y) * step(wl.y, Y0 - .075);
    fWall *= 1. - .25 * sx * smoothstep(.5, 0., Y0 - .075 - wl.y) * step(wl.y, Y0 - .075);  // dirt washed off the sill
  }
  // lintel over the opening: a smooth stone header, or a soldier course of upright bricks
  if (uLint > .5 && inWin < .5) {
    float lx = step(X0 - .1, wl.x) * step(wl.x, X1 + .1) * step(Y1, wl.y) * step(wl.y, Y1 + .23) * (1. - wKill);
    if (vFDoor > -.5 && uStore < .5 && fcell.y < .5) lx = max(lx, step(abs(fs - vFDoor), .68) * step(2.6, ft) * step(ft, 2.83)); // over the entry door
    if (lx > .5) {
      if (uLint < 1.5) fWall = vec3(.5, .47, .42) * (.9 + .15 * fHash(fcell + 7.1));
      else { float br = floor(wl.x / .095); fWall = uWT * (.7 + .45 * fHash(vec2(br, fcell.y) + fcell.x)); fWall = mix(vec3(.2, .19, .18), fWall, step(.01, fract(wl.x / .095) * .095)); }
    }
  }
}
vec3 fEm = vec3(0.), fRefl = vec3(0.);
// ---- what a pane reflects: not one environment picture shared by every window, but the street in front of it, traced per pixel.
// The reflected ray (off this pane's own slightly tilted glass) hits the pavement, the buildings across the street (their own
// height, finish and windows, lit by the sun when they face it) or, above them, the sky/city probe.
vec2 rpc = vec2(fs / uBay, ft / uFl); vec2 rpf = fract(rpc) - .5; vec2 rpid = floor(rpc);
float tilt = uRev > 0. ? .6 : .15;                                       // old sash glass is wavier than a curtain wall's float glass
vec3 nP = normalize(fN + (fT * ((fHash(rpid + uSeed + 1.7) - .5) * .045 + rpf.x * .025) + fB * ((fHash(rpid + uSeed + 4.2) - .5) * .045 + rpf.y * .02)) * tilt);
vec3 rW = reflect(dirW, nP);
float rOut = max(dot(rW, fN), .002), rSide = dot(rW, fT);
float stD = 12. + 22. * fNoise(vec2(fs / 80., uSeed * .37 + 3.));     // how far away the façades across the street are
float tOpp = stD / rOut, oX = fs + rSide * tOpp, oY = vFW.y + rW.y * tOpp;
vec2 oW = fwidth(vec2(oX, oY)) + 1e-4;                                   // footprint of a pixel over there, to filter its detail
vec2 fpx = fwidth(vec2(fs, ft));                                         // size of a pixel on this façade (m)
if (glass > .5) {
  float ww = X1 - X0, wh = Y1 - Y0;
  vec3 room = vec3(ww, uFl * .92, uDepth);
  vec3 ro = vec3(gl.x - X0, gl.y - Y0 + uFl * (uWin.z - .02), 0.);
  float dist; vec3 rc = roomColor(ro, rd, room, fcell, dist);
  float yb = (gl.y - Y0) / wh, xb = (gl.x - X0) / ww;
  // daylight on the inside of the glass: the sky's ambient, plus the sun when this side of the building faces it
  vec3 envUp = vec3(.5, .55, .6), skyC = vec3(.7, .78, .85);
  #ifdef ENVMAP_TYPE_CUBE_UV
    envUp = textureCubeUV(envMap, envMapRotation * normalize(fN + vec3(0., .6, 0.)), 1.).rgb * envMapIntensity;
    skyC = textureCubeUV(envMap, envMapRotation * rW, .04).rgb * envMapIntensity;
  #endif
  float sunFace = max(dot(fN, uSun), 0.) * step(0., uSun.y);
  vec3 dayIn = envUp * .45 + uSunC * sunFace * fShade * .22;
  // ---- window coverings: roller blinds, venetian blinds, curtains (homes), sheers; each window its own
  float cv = fHash(fcell + uSeed + 7.7), cv2 = fHash(fcell * 2.3 + uSeed + 1.9), cv3 = fHash(fcell * 3.7 + uSeed + 5.3);
  float covA = 0.; vec3 covC = vec3(.8, .78, .74); float home = uSill * (1. - uStore);
  if (uStore < .5) {
    if (cv < .14) {                                  // roller blind, pulled down part way, with its bottom bar
      float top = 1. - (.12 + .85 * cv2);
      float side = min(gl.x - X0, X1 - gl.x) - uFW * step(.001, uRev);  // blinds hang a few cm narrower than the glass
      covA = step(top, yb) * smoothstep(.025, .035, side); covC = cv3 < .55 ? vec3(.8, .78, .72) : cv3 < .8 ? vec3(.55, .54, .5) : vec3(.2, .2, .2);
      covC *= 1. - .18 * smoothstep(.1, 0., side - .03) - .1 * smoothstep(.7, 1., yb);  // light falls off at the edges and under the roll
      covC *= (.9 + .12 * fNoise(gl * vec2(2.5, 1.2) + cv3 * 9.)) * (1. - .25 * smoothstep(.25, 0., (yb - top) * wh)); // cloth, the roll's shadow
      covC *= 1. - .55 * step(abs((yb - top) * wh - .015), .015); // bottom bar
    } else if (cv < .28) {                           // venetian blind: horizontal slats (filtered to their average far away)
      float top = 1. - (.2 + .8 * cv2), sl = fract(gl.y / .05), aa = clamp(fpx.y / .05 * 1.5, 0., 1.);
      float slat = mix(.55 + .45 * smoothstep(.0, .6, sl) * smoothstep(1., .8, sl), .75, aa);
      covA = step(top, yb) * (cv3 < .3 ? .7 : 1.);   // tilted open: some light between the slats
      covC = (cv3 < .6 ? vec3(.82, .81, .78) : vec3(.6, .6, .58)) * slat;
    } else if (cv < .28 + .32 * home) {              // curtains drawn in from both sides, folds catching the light
      float gap = .55 * cv2 * cv2, side = abs(xb - .5) * 2.;
      float fold = mix(.72 + .28 * sin(gl.x * 46. + cv3 * 6.), .86, clamp(fpx.x * 46. / 6.28 * 2., 0., 1.));
      covA = step(gap, side);
      covC = (cv3 < .35 ? vec3(.86, .84, .78) : cv3 < .6 ? vec3(.7, .62, .5) : cv3 < .8 ? vec3(.33, .38, .34) : vec3(.5, .2, .18)) * fold;
      if (cv3 < .35) covA *= .78;                    // sheer: the room shows faintly through
    }
  }
  // the lit room glows through a covering at night
  float roomLum = dot(rc, vec3(.3, .5, .2));
  vec3 covRad = covC * (dayIn * uDay + vec3(1., .85, .65) * roomLum * 1.6 * uNight + .004);
  // daytime interiors are much darker than the street outside: you see into them only where the reflection is weak
  vec3 inside = rc * mix(.42, .2, uDay) * (uStore > .5 ? .7 : 1.);
  float F0 = uRev > 0. ? .1 : .16;                                     // double glazing ~10 % head-on, coated curtain wall more
  float cosv = clamp(dot(-dirW, nP), 0., 1.); float fres = F0 + (1. - F0) * pow(1. - cosv, 5.);
  float pv = fHash(fcell + uSeed * 1.9 + 11.);
  vec3 gt = uGT * (.88 + .24 * pv);                                     // panes from different batches / coatings
  float film = smoothstep(.35, 0., yb) * .25 + .1 * gFbmF(vec2(fs, ft) * 1.3);  // dust and dried rain at the bottom of each pane
  float edge = min(min(gl.x - X0, X1 - gl.x), min(gl.y - Y0, Y1 - gl.y)) - uFW * step(.001, uRev);
  float lip = 1. - .45 * smoothstep(.03, 0., edge);                     // the sash's shadow along the edge of the glass
  fEm = mix(inside, covRad, covA) * gt * (1. - fres) * (1. - film * .6) * lip;
  // reflection
  vec3 refl;
  float sx = floor(oX / 17.), b1 = fHash(vec2(sx, uSeed + 2.3)), b2 = fHash(vec2(sx + 7.1, uSeed + .7));
  float bH = 7. + 62. * b1 * b1;
  if (rW.y < 0. && vFW.y / -rW.y < tOpp) {          // the street: sidewalk near this wall, asphalt further out
    float tg = vFW.y / -rW.y, dOut = rOut * tg;
    vec3 alb = mix(vec3(.2, .19, .18), vec3(.075, .075, .08), smoothstep(3., 4.5, dOut));
    refl = alb * (uSunC * max(uSun.y, 0.) * .5 / 3.14159 + envUp * .8);
  } else if (oY < bH) {                              // the building across: its finish and its own grid of dark windows
    vec3 alb = b2 < .3 ? vec3(.34, .34, .33) : b2 < .45 ? vec3(.24, .15, .12) : b2 < .7 ? vec3(.42, .4, .37) : vec3(.12, .14, .15);
    float bay = 2.2 + 1.4 * fHash(vec2(sx, 3.3)), fl = 3.4 + .7 * fHash(vec2(sx, 4.4));
    vec2 q = vec2(oX / bay, oY / fl), qa = clamp(oW / vec2(bay, fl) * 2., 0., 1.);
    float wn = smoothstep(.2, .23, fract(q.x)) * smoothstep(.8, .77, fract(q.x)) * smoothstep(.3, .33, fract(q.y)) * smoothstep(.88, .85, fract(q.y));
    wn = mix(wn, .35, max(qa.x, qa.y)) * step(1., q.y) * (b2 < .7 ? .8 : .4);
    vec3 lit = alb * (uSunC * max(dot(-fN, uSun), 0.) / 3.14159 + envUp * .9);
    refl = mix(lit, skyC * .22 + vec3(.012), wn);
    refl *= .75 + .5 * fHash(vec2(sx, floor(oY / fl)) + 9.);  // floor-to-floor and building-to-building variation
    refl = mix(refl, skyC * .8, smoothstep(30., 140., tOpp) * .6); // haze with distance
    refl = mix(refl, skyC, .3);                                      // keep the probe's real skyline in it
  } else {
    refl = skyC;
  }
  refl *= mix(vec3(1.), uGT / max(uGT.g, .01), uRev > 0. ? .2 : .5);     // coated glass tints what it reflects
  fRefl = refl * fres * (1. - film * .3);
  diffuseColor.rgb = uGT * .012 + vec3(.06, .058, .055) * film;
  fRough = .03 + .25 * film;
} else if (fFace > .5) {
  // reveal: the wall material turned inward, darker deeper in, with the sun's shadow from the opposite edge
  vec2 ruv = (fFace < 2.5 ? vec2(fDepth + fs, ft) : vec2(fs, fDepth + ft)) / (2. * uWScale);
  vec3 rt = uWT * mix(vec3(1.), texture2D(map, ruv).rgb / max(uWMean, vec3(.02)), .8);
  if (uLint > 1.5 || uSill > .5) rt = mix(rt, vec3(.45, .42, .38), fFace > 2.5 && fFace < 3.5 ? .85 : 0.); // the sill inside the opening is stone too
  diffuseColor.rgb = rt * mix(1., .6, fDepth / max(uRev, .01)) * fShade; fRough = .9;
} else if (inWin > .5) {
  // sash frame and bars at the glass plane, also in the reveal's shadow
  float fe = min(min(gl.x - X0, X1 - gl.x), min(gl.y - Y0, Y1 - gl.y));
  float bev = 1. - .35 * step(abs(fe - uFW), .012) * step(.001, uRev);    // the sash's inner edge, where it meets the glass
  diffuseColor.rgb = uFC * (.9 + .2 * fHash(fcell + 5.)) * fShade * bev; fRough = .38;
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
    uWin: { value: new THREE.Vector4(K.wx[0], K.wx[1], K.wy[0], K.wy[1]) }, uRev: { value: K.rev || 0 }, uSill: { value: K.sill || 0 }, uLint: { value: K.lint || 0 }, uFW: { value: K.fw || .05 }, uTr: { value: K.tr || 0 }, uFC: { value: new THREE.Vector3(...(K.fc || [.05, .055, .06])) }, uSun: FACADE_SUN, uSunC: FACADE_SUNC, uWT: { value: new THREE.Vector3(...wt) }, uGT: { value: new THREE.Vector3(...K.gt) }, uWMean: { value: ph ? ph.mean : new THREE.Vector3(.5, .5, .5) },
  };
  m.userData.facade2 = U;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFW; varying vec2 vFUv; varying vec3 vFN; flat varying float vFDoor; flat varying vec3 vFWall; attribute vec3 aWall;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFW = (modelMatrix * vec4(transformed, 1.0)).xyz; vFUv = uv; vFDoor = uv.y; vFWall = aWall; vFN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FACADE_GLSL)
      .replace('#include <map_fragment>', FACADE_FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <normal_fragment_maps>', FACADE_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEm;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nif (glass > .5) reflectedLight.indirectSpecular = fRefl;');
  };
  m.customProgramCacheKey = () => 'facade2';
  return MAT[key] = m;
}
function setFacadeNight(k, day) { for (const [key, m] of Object.entries(MAT)) if (key.startsWith('f2:')) { m.userData.facade2.uNight.value = k; m.userData.facade2.uDay.value = day; } }

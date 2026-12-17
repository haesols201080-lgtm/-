// ===================== photo textures (Poly Haven, CC0) & world-space ground materials =====================
// Ground surfaces are shaded in world space: no UV seams, no visible tiling (two virtual-tile lookups blended by noise),
// slow macro tone variation, and per-material details (sidewalk score joints & gum spots, asphalt trench patches).
const PHOTO = { ok: false, tex: {} };
const PHOTO_IDS = ['aerial_asphalt_01', 'asphalt_01', 'concrete_floor_worn_001', 'large_grey_tiles', 'leafy_grass', 'park_dirt', 'bark_platanus', 'tarred_gravel', 'concrete_wall_004', 'red_brick_03', 'brushed_concrete'];
function srgbToLin(c) { c /= 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }
function texMean(img) {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += srgbToLin(d[i]); gg += srgbToLin(d[i + 1]); b += srgbToLin(d[i + 2]); }
  const n = d.length / 4; return new THREE.Vector3(r / n, gg / n, b / n);
}
async function loadPhotos(onProg) {
  if (location.protocol === 'file:') return; // browsers refuse local images in WebGL; procedural textures are used instead
  const L = new THREE.TextureLoader(); let done = 0; const tot = PHOTO_IDS.length * 3; const aniso = Math.min(8, ENG.renderer.capabilities.getMaxAnisotropy());
  const one = (id, m) => new Promise(res => L.load(`assets/tex/${id}_${m}.jpg`, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (m === 'diff') t.colorSpace = THREE.SRGBColorSpace; onProg && onProg(++done / tot); res(t); }, undefined, () => { onProg && onProg(++done / tot); res(null); }));
  await Promise.all(PHOTO_IDS.map(async id => { const [d, n, a] = await Promise.all(['diff', 'nor_gl', 'arm'].map(m => one(id, m))); if (d && n && a) PHOTO.tex[id] = { map: d, normal: n, arm: a, mean: texMean(d.image) }; }));
  PHOTO.ok = Object.keys(PHOTO.tex).length > 0;
}

const GROUND_COMMON = /* glsl */`
varying vec3 vGW;
uniform float uScale, uDScale, uDAmt, uDNs, uContrast, uMacroAmt, uMacro, uAO, uRough, uJoint, uYUp;
uniform vec3 uTint, uMean, uDMean;
uniform sampler2D detailMap, detailNormal;
float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y); }
float gFbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * gNoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
struct NT { vec2 oa; vec2 ob; float w; vec2 dx; vec2 dy; };
NT ntSetup(vec2 uv, float seed) { float k = gNoise(uv * .55 + seed) * 6.; float i = floor(k), f = fract(k); NT t;
  t.oa = sin(vec2(3., 7.) * i); t.ob = sin(vec2(3., 7.) * (i + 1.)); t.w = smoothstep(.25, .75, f); t.dx = dFdx(uv); t.dy = dFdy(uv); return t; }
vec4 ntS(sampler2D s, vec2 uv, NT t) { return mix(textureGrad(s, uv + t.oa, t.dx, t.dy), textureGrad(s, uv + t.ob, t.dx, t.dy), t.w); }
`;
const GROUND_MAP = /* glsl */`
vec2 gP = vec2(vGW.x, -vGW.z);
vec2 gUV = gP / uScale; NT gT = ntSetup(gUV, 0.);
vec3 gAlb = ntS(map, gUV, gT).rgb / max(uMean, vec3(.02));
gAlb = mix(vec3(1.), gAlb, uContrast);
#ifdef G_DETAIL
vec2 dUV = gP / uDScale; NT dT = ntSetup(dUV, 5.3);
gAlb *= mix(vec3(1.), ntS(detailMap, dUV, dT).rgb / max(uDMean, vec3(.02)), uDAmt);
#endif
float gMac = gFbm(vGW.xz / uMacro);
gAlb *= mix(1. - uMacroAmt, 1. + uMacroAmt, gMac);
float gRoughAdd = 0.;
#ifdef G_SIDEWALK
{ // scored concrete slabs (aligned with the SoMa street grid), slab tone, joints, gum spots, stains
  vec2 sp = vGW.xz / uJoint; vec2 cell = floor(sp); vec2 fr = fract(sp); float cr = gHash(cell + 3.1);
  gAlb *= .86 + .2 * cr; if (cr > .93) gAlb *= 1.16; if (cr < .06) gAlb *= .82;   // slabs poured at different times
  vec2 ed = min(fr, 1. - fr) * uJoint; float dj = min(ed.x, ed.y); float aa = fwidth(dj) + 1e-4;
  float j = 1. - smoothstep(.006 - aa, .006 + aa, dj); j *= clamp(1. - aa * 12., 0., 1.);
  gAlb *= 1. - .6 * j; gRoughAdd += .1 * j;
  { float jd = min(ed.x, ed.y); gAlb *= mix(.9, 1., smoothstep(0., .09, jd)); }   // grime collects along the joints
  vec2 gp = vGW.xz * 2.6; vec2 gc = floor(gp); float gr = gHash(gc + 7.7);
  if (gr > .62) { vec2 o = vec2(gHash(gc + 1.3), gHash(gc + 2.9)) * .6 + .2; float d = length(fract(gp) - o) / 1.7; float r = .012 + .02 * gHash(gc + 9.1);
    float a2 = fwidth(d) + 1e-4; gAlb *= mix(.45 + .3 * gHash(gc + 4.4), 1., smoothstep(r - a2, r + a2, d)); }
  float st = gFbm(vGW.xz * .35 + 11.); gAlb *= mix(.72, 1., smoothstep(.22, .6, st));          // broad grime / old spills
  float spl = gFbm(vGW.xz * 1.9 + 31.); gAlb *= mix(1., .7, smoothstep(.66, .78, spl));            // drink / coffee stains
  float wet = gFbm(vGW.xz * .12 + 2.); gAlb *= mix(1., .86, smoothstep(.55, .75, wet)); gRoughAdd -= .25 * smoothstep(.62, .8, wet); // damp patches (hosed doorways)
}
#endif
#ifdef G_ASPHALT
{ // utility trench patches (fresh = darker, smoother)
  vec2 cs = vec2(11., 7.); vec2 cell = floor(vGW.xz / cs); float h = gHash(cell + 1.7);
  if (h > .72) { vec2 c0 = (cell + vec2(gHash(cell + 2.1), gHash(cell + 3.3)) * .5 + .2) * cs; vec2 hs = vec2(.6 + 2.6 * gHash(cell + 4.1), .5 + 1.4 * gHash(cell + 5.9));
    if (gHash(cell + 6.6) > .5) hs = hs.yx; vec2 q = abs(vGW.xz - c0) - hs; float dq = max(q.x, q.y); float aa = fwidth(dq) + 1e-4;
    float m = 1. - smoothstep(-aa, aa, dq); gAlb *= mix(1., h > .9 ? 1.12 : .74, m); gRoughAdd -= .12 * m; }
  float oil = gFbm(vGW.xz * .9 + 3.); gAlb *= mix(1., .78, smoothstep(.58, .8, oil));
  // crack sealant: wobbly cell edges, 3-6 cm wide, darker and glossier than the asphalt; only where the road is old
  vec2 cp = vGW.xz / 3.4 + vec2(gNoise(vGW.xz * .7), gNoise(vGW.xz * .7 + 9.)) * .55;
  vec2 ci = floor(cp), cf = fract(cp); float f1 = 9., f2 = 9.;
  for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) { vec2 g = vec2(float(xx), float(yy)); vec2 o = vec2(gHash(ci + g), gHash(ci + g + 7.3));
    float d = length(g + o - cf); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
  float edge = (f2 - f1) * 3.4; float old = smoothstep(.45, .7, gFbm(vGW.xz * .05 + 1.3)) * step(.35, gHash(ci + 3.));
  float aw = fwidth(edge) + 1e-4; float crack = (1. - smoothstep(.025 - aw, .05 + aw, edge)) * old;
  gAlb *= mix(1., .38, crack); gRoughAdd -= .35 * crack;
  float tc = gFbm(vGW.xz * vec2(4.5, 4.5) + 17.); gAlb *= mix(1., 1.1, smoothstep(.6, .85, tc) * .6);  // raveled, lighter aggregate
}
#endif
#ifdef G_PAINT
{ // thermoplastic / paint on asphalt: the aggregate shows through, wheel paths wear it away, road dirt greys it.
  // per-block age: some blocks were repainted recently, others are years old
  vec2 blk = floor(vGW.xz / 26.); float age = gHash(blk + 5.5);
  float big = gFbm(vGW.xz * .55 + 9.1), fine = gFbm(vGW.xz * 7.3 + 2.2), grit = gHash(floor(vGW.xz * 38.));
  float wear = big * .62 + fine * .38;
  float thr = mix(.66, .42, age);               // higher age → more paint gone
  if (wear > thr + .06 || (wear > thr - .04 && grit > .55)) discard;
  float dirt = gFbm(vGW.xz * 1.7 + 4.4);
  gAlb *= mix(1., .55, smoothstep(.3, .8, dirt) * (.5 + .5 * age));
  float tyre = gFbm(vGW.xz * vec2(.9, 3.1) + 7.) * gFbm(vGW.xz * vec2(3.1, .9) + 3.); gAlb *= mix(1., .7, smoothstep(.3, .5, tyre)); // rubber smears
  gAlb *= mix(1., .8, smoothstep(thr - .2, thr, wear));   // thinning paint goes grey before it disappears
  gRoughAdd += .1 * age;
}
#endif
#ifdef G_CARPET
{ // 50 cm carpet tiles laid quarter-turned: alternate tiles read lighter/darker, seams faintly visible, walked paths flattened
  vec2 cp = vGW.xz / uJoint; vec2 ci = floor(cp), cf = fract(cp);
  float q = mod(ci.x + ci.y, 2.); gAlb *= q > .5 ? 1.05 : .95; gAlb *= .97 + .06 * gHash(ci + 2.);
  vec2 ed = min(cf, 1. - cf) * uJoint; float dj = min(ed.x, ed.y); float aa = fwidth(dj) + 1e-4; gAlb *= 1. - .12 * (1. - smoothstep(.003 - aa, .006 + aa, dj));
  float stripe = sin((q > .5 ? cf.x : cf.y) * 6.2832 * 9.) * .5 + .5; gAlb *= .97 + .05 * stripe;
}
#endif
#ifdef G_STONE
{ // honed limestone slabs, 1.2 x 0.6 m, running bond; tone varies slab to slab, faint veining, hairline joints
  vec2 sp = vGW.xz / vec2(1.2, .6); sp.x += mod(floor(sp.y), 2.) * .5; vec2 ci = floor(sp), cf = fract(sp);
  gAlb *= .95 + .1 * gHash(ci + 4.); float vein = gFbm(vGW.xz * vec2(2.2, 7.) + ci * 3.1); gAlb *= mix(1., .9, smoothstep(.55, .62, vein) * (1. - smoothstep(.62, .7, vein)));
  vec2 ed = min(cf, 1. - cf) * vec2(1.2, .6); float dj = min(ed.x, ed.y); float aa = fwidth(dj) + 1e-4; gAlb *= 1. - .35 * (1. - smoothstep(.0015 - aa, .003 + aa, dj));
  gRoughAdd += .05 * gHash(ci + 9.);
}
#endif
#ifdef G_ROOF
{ // single-ply / built-up roof sections laid at different times: rectangular patches of slightly different tone,
  // lapped seams every ~3 m, ponding stains near drains
  vec2 cs = vec2(9., 13.); vec2 cell = floor((vGW.xz + 4.) / cs); float h = gHash(cell + 8.1);
  gAlb *= .9 + .18 * h;
  vec2 c2 = floor(vGW.xz / vec2(17., 6.) + .37); gAlb *= .96 + .08 * gHash(c2 + 2.2);
  float sm = fract(vGW.x / 3.05 + gHash(cell) * 7.); float aa = fwidth(sm) + 1e-4; gAlb *= 1. - .06 * (1. - smoothstep(0., .02 + aa, min(sm, 1. - sm)));
  float pond = gFbm(vGW.xz * .18 + 5.); gAlb *= mix(1., .82, smoothstep(.62, .78, pond));
}
#endif
diffuseColor.rgb *= uTint * gAlb;
`;
const GROUND_ROUGH = /* glsl */`
vec4 gArm = ntS(roughnessMap, gUV, gT);
float roughnessFactor = clamp(roughness * mix(1., gArm.g, uRough) + gRoughAdd, .1, 1.);
diffuseColor.rgb *= mix(1., gArm.r, uAO);
`;
const GROUND_NORMAL = /* glsl */`
vec3 gN = ntS(normalMap, gUV, gT).xyz * 2. - 1.; gN.xy *= normalScale;
#ifdef G_DETAIL
vec3 gDN = ntS(detailNormal, dUV, dT).xyz * 2. - 1.; gN.xy += gDN.xy * uDNs;
#endif
vec3 gWN = normalize(vec3(gN.x, gN.z * uYUp, -gN.y));
normal = normalize((viewMatrix * vec4(gWN, 0.)).xyz);
`;
// kind presets: photo id, detail id, tile size (m), linear albedo target, contrast, macro variation...
const GROUND_KINDS = {
  asphalt: { id: 'aerial_asphalt_01', det: 'asphalt_01', scale: 30, dscale: 2.1, damt: .55, dns: .9, tint: [.135, .132, .128], contrast: .55, macro: 26, mamt: .1, rough: 1, ns: .7, flag: 'G_ASPHALT' },
  asphaltOld: { id: 'aerial_asphalt_01', det: 'asphalt_01', scale: 30, dscale: 2.1, damt: .55, dns: .9, tint: [.17, .166, .158], contrast: .85, macro: 20, mamt: .12, rough: 1, ns: .7, flag: 'G_ASPHALT' },
  sidewalk: { id: 'concrete_floor_worn_001', det: 'brushed_concrete', scale: 3, dscale: 1.3, damt: .35, dns: .5, tint: [.33, .32, .3], contrast: .7, macro: 14, mamt: .07, rough: 1, ns: .6, joint: 1.52, flag: 'G_SIDEWALK' },
  plaza: { id: 'large_grey_tiles', det: 'concrete_floor_worn_001', scale: 3, dscale: 3, damt: .25, dns: .3, tint: [.36, .35, .33], contrast: .5, macro: 18, mamt: .06, rough: 1, ns: .8 },
  grass: { id: 'leafy_grass', scale: 2.2, tint: [.075, .11, .045], contrast: 1, macro: 9, mamt: .22, rough: 1, ns: 1 },
  dirt: { id: 'park_dirt', scale: 3, tint: [.12, .09, .065], contrast: 1, macro: 6, mamt: .15, rough: 1, ns: 1 },
  paint: { id: 'asphalt_01', scale: 2.1, tint: [.44, .43, .41], contrast: .55, macro: 4, mamt: .1, rough: 1, ns: .55, r0: .9, flag: 'G_PAINT' },
  carpet: { id: 'none', pscale: 1, tint: [.085, .082, .078], contrast: .55, macro: 6, mamt: .07, ns: .5, joint: .5, flag: 'G_CARPET' },
  stone: { id: 'concrete_floor_worn_001', scale: 2.6, tint: [.5, .48, .45], contrast: .3, macro: 8, mamt: .04, rough: .5, ns: .15, r0: .3, flag: 'G_STONE' },
  roof: { id: 'tarred_gravel', det: 'concrete_floor_worn_001', scale: 2.2, dscale: 3, damt: .4, dns: .3, tint: [1, 1, 1], contrast: .45, macro: 12, mamt: .1, rough: 1, ns: .5, flag: 'G_ROOF' },
  concrete: { id: 'concrete_floor_worn_001', det: 'brushed_concrete', scale: 3, dscale: 1.3, damt: .3, dns: .4, tint: [.36, .35, .33], contrast: .7, macro: 10, mamt: .06, rough: 1, ns: .5 },
};
const PROC_FALLBACK = { carpet: 'carpet', stone: 'marble', asphalt: 'asphalt', asphaltOld: 'asphalt', sidewalk: 'sidewalk', plaza: 'sidewalk', grass: 'grass', dirt: 'soil', roof: 'roof', concrete: 'sidewalk' };
function groundMat(kind, o = {}) {
  const K = { ...GROUND_KINDS[kind], ...o };
  const ph = PHOTO.tex[K.id], det = K.det && PHOTO.tex[K.det];
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: K.r0 ?? 1, metalness: 0 });
  let mean = new THREE.Vector3(.5, .5, .5), dmean = new THREE.Vector3(.5, .5, .5);
  if (ph) { m.map = ph.map; m.normalMap = ph.normal; m.roughnessMap = ph.arm; mean = ph.mean; }
  else { const t = T(PROC_FALLBACK[kind] || 'sidewalk'); m.map = t.map; m.normalMap = t.normal; m.roughnessMap = t.rough; mean = new THREE.Vector3(.35, .35, .35); K.scale = K.pscale || 4; }
  m.normalScale.set(K.ns ?? 1, K.ns ?? 1);
  if (o.vertexColors) m.vertexColors = true;
  if (o.poly) { m.polygonOffset = true; m.polygonOffsetFactor = -o.poly; m.polygonOffsetUnits = -o.poly; }
  const U = {
    uScale: { value: K.scale }, uDScale: { value: K.dscale || 1 }, uDAmt: { value: K.damt || 0 }, uDNs: { value: K.dns || 0 },
    uContrast: { value: K.contrast ?? 1 }, uMacroAmt: { value: K.mamt ?? .1 }, uMacro: { value: K.macro ?? 10 }, uAO: { value: ph ? .5 : 0 },
    uRough: { value: ph ? (K.rough ?? 1) : 0 }, uJoint: { value: K.joint || 1.5 }, uYUp: { value: 1 },
    uTint: { value: new THREE.Vector3(...(K.tint || [1, 1, 1])) }, uMean: { value: mean }, uDMean: { value: det ? det.mean : dmean },
    detailMap: { value: det ? det.map : null }, detailNormal: { value: det ? det.normal : null },
  };
  m.userData.ground = U;
  m.defines = m.defines || {}; if (K.flag) m.defines[K.flag] = ''; if (det) m.defines.G_DETAIL = '';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GROUND_COMMON)
      .replace('#include <map_fragment>', GROUND_MAP).replace('#include <roughnessmap_fragment>', GROUND_ROUGH)
      .replace('#include <normal_fragment_maps>', GROUND_NORMAL);
  };
  m.customProgramCacheKey = () => 'ground:' + kind + (det ? 'd' : '') + (o.vertexColors ? 'v' : '') + (o.key || '');
  return m;
}
const GMAT = {};
function G(kind) { return GMAT[kind] || (GMAT[kind] = groundMat(kind)); }

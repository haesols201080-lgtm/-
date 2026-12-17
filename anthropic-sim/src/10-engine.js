// ============================================================
//  Engine: renderer, procedural materials, player, collision,
//  interaction, sun, audio. Everything hangs off ENG.
// ============================================================
const ENG = { exK: 1.36, t: 0, dt: 0, block: 0, scenes: {}, active: null, quality: 'auto', aniso: 8 };
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hashN(...a) { let h = 2166136261; for (const v of a) { h ^= Math.floor(v * 1000) | 0; h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 2246822507); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- tileable value noise ----------
function makeVN(seed) {
  const r = rng(seed), cache = {};
  return (x, y, p) => {
    let L = cache[p]; if (!L) { L = cache[p] = new Float32Array(p * p); for (let i = 0; i < p * p; i++) L[i] = r(); }
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(L[x0 + y0 * p], L[x1 + y0 * p], u), lerp(L[x0 + y1 * p], L[x1 + y1 * p], u), v);
  };
}
function fbm(n, u, v, base, oct) { let s = 0, a = .5, f = base, t = 0; for (let o = 0; o < oct; o++) { s += a * n(u * f, v * f, f); t += a; a *= .5; f *= 2; } return s / t; }

// ---------- canvas textures ----------
function texFromCanvas(c, srgb, rep) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ENG.aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.repeat.set(rep[0], rep[1]);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function canv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
// Build color/rough/height maps from a per-pixel function. fn(u,v,x,y) -> [r,g,b, rough(0-1), height(0-1), metal?, emissive?]
function pixMaps(w, h, fn, opt = {}) {
  const cc = canv(w, h), rc = canv(w, h), H = new Float32Array(w * h);
  const cg = cc.getContext('2d'), rg = rc.getContext('2d');
  const ci = cg.createImageData(w, h), ri = rg.createImageData(w, h);
  let mi = null, mc = null, ei = null, ec = null;
  if (opt.metal) { mc = canv(w, h); mi = mc.getContext('2d').createImageData(w, h); }
  if (opt.emis) { ec = canv(w, h); ei = ec.getContext('2d').createImageData(w, h); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = fn(x / w, y / h, x, y), i = (x + y * w) * 4;
    ci.data[i] = o[0]; ci.data[i + 1] = o[1]; ci.data[i + 2] = o[2]; ci.data[i + 3] = 255;
    const rr = clamp(o[3], 0, 1) * 255;
    // roughness in G, metalness in B (glTF convention) when metal map is merged
    ri.data[i] = 255; ri.data[i + 1] = rr; ri.data[i + 2] = opt.metal ? clamp(o[5] || 0, 0, 1) * 255 : 0; ri.data[i + 3] = 255;
    H[x + y * w] = o[4] == null ? .5 : o[4];
    if (ei) { const e = o[6] || 0; ei.data[i] = e * 255; ei.data[i + 1] = e * 230; ei.data[i + 2] = e * 180; ei.data[i + 3] = 255; }
  }
  cg.putImageData(ci, 0, 0); rg.putImageData(ri, 0, 0);
  const out = { map: texFromCanvas(cc, true), rough: texFromCanvas(rc, false) };
  if (opt.normal !== 0) out.normal = texFromCanvas(normalFromHeight(H, w, h, opt.normal || 2), false);
  if (ec) { ec.getContext('2d').putImageData(ei, 0, 0); out.emis = texFromCanvas(ec, true); }
  return out;
}
function normalFromHeight(H, w, h, s) {
  const c = canv(w, h), g = c.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = H[((x - 1 + w) % w) + y * w], r = H[((x + 1) % w) + y * w], u = H[x + ((y - 1 + h) % h) * w], d = H[x + ((y + 1) % h) * w];
    let nx = (l - r) * s, ny = (u - d) * s, nz = 1; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
    const i = (x + y * w) * 4; im.data[i] = (nx * .5 + .5) * 255; im.data[i + 1] = (ny * .5 + .5) * 255; im.data[i + 2] = (nz * .5 + .5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}
const hex = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// ---------- material library (lazy) ----------
const TEX = {};
function T(name) { if (!TEX[name]) TEX[name] = TEXGEN[name](); return TEX[name]; }
const TEXGEN = {
  sidewalk() { // 3m x 3m tile, 4 slabs
    const n = makeVN(11);
    return pixMaps(512, 512, (u, v) => {
      const f = fbm(n, u, v, 8, 5), sp = n(u * 160, v * 160, 160);
      const ju = Math.min(u % .5, .5 - u % .5), jv = Math.min(v % .5, .5 - v % .5), j = Math.min(ju, jv);
      const joint = j < .004 ? 1 : j < .008 ? .5 : 0;
      const stain = smooth(clamp((fbm(n, u + .3, v + .7, 3, 3) - .55) * 4, 0, 1));
      let c = mix3([176, 172, 164], [150, 146, 139], f); c = mix3(c, [128, 124, 118], stain * .6);
      c = mul3(c, .92 + sp * .16); if (joint) c = mul3(c, 1 - joint * .35);
      return [...c, .82 + sp * .12 - stain * .1, .6 - joint * .5 + sp * .05];
    }, { normal: 3 });
  },
  asphalt() { // 6m tile
    const n = makeVN(23);
    return pixMaps(512, 512, (u, v) => {
      const f = fbm(n, u, v, 6, 5), g = n(u * 256, v * 256, 256), g2 = n(u * 128 + 7, v * 128, 128);
      const patch = smooth(clamp((fbm(n, u + .5, v, 2, 3) - .58) * 5, 0, 1));
      const crack = Math.abs(fbm(n, u * 1.0 + 3, v * 1.0, 4, 4) - .5) < .006 ? 1 : 0;
      let c = mix3([62, 63, 65], [48, 49, 51], f); c = mix3(c, [36, 37, 39], patch * .7);
      c = mul3(c, .8 + g * .35 + (g2 > .82 ? .25 : 0)); if (crack) c = mul3(c, .55);
      return [...c, .88 + g * .1 - patch * .08, .5 + g * .25 - crack * .4];
    }, { normal: 4 });
  },
  roof() {
    const n = makeVN(31);
    return pixMaps(256, 256, (u, v) => { const g = n(u * 128, v * 128, 128), f = fbm(n, u, v, 4, 4); const c = mul3(mix3([120, 118, 112], [95, 94, 90], f), .85 + g * .3); return [...c, .95, g]; }, { normal: 2 });
  },
  oak() { // floor planks, tile 2.4m x 2.4m
    const n = makeVN(41);
    return pixMaps(1024, 1024, (u, v) => {
      const rows = 12, row = Math.floor(v * rows), off = hashN(row, 3) * .8, len = .33;
      const pu = (u + off) % 1, plank = Math.floor(pu / len), pv = v * rows - row;
      const seam = (pv < .02 || pv > .98 || (pu % len) < .0025) ? 1 : 0;
      const tone = hashN(row, plank);
      const grain = fbm(n, u * 1 + tone * 3, v * 14 + tone, 4, 3);
      const fine = n(u * 6 + tone * 9, v * 220, 220);
      let c = mix3([196, 160, 118], [160, 120, 82], tone * .7 + grain * .3); c = mul3(c, .9 + fine * .18 + Math.sin(grain * 40) * .03);
      if (seam) c = mul3(c, .62);
      return [...c, .42 + fine * .14 + seam * .3, .55 - seam * .5 + fine * .03];
    }, { normal: 2.5 });
  },
  carpet() { const n = makeVN(43); return pixMaps(256, 256, (u, v) => { const g = n(u * 256, v * 256, 256), f = fbm(n, u, v, 4, 3), tile = (u % .5 < .004 || v % .5 < .004) ? .9 : 1; const c = mul3(mix3([88, 90, 92], [70, 72, 75], f), (.85 + g * .3) * tile); return [...c, .98, g]; }, { normal: 1.5 }); },
  plaster() { const n = makeVN(47); return pixMaps(256, 256, (u, v) => { const f = fbm(n, u, v, 4, 5); const c = mul3([236, 233, 226], .95 + f * .06); return [...c, .88, f]; }, { normal: .8 }); },
  walnut() { const n = makeVN(53); return pixMaps(512, 512, (u, v) => { const g = fbm(n, u * 2, v * 18, 3, 4), f = n(u * 8, v * 300, 300); const slat = (u * 16) % 1 < .06 ? .55 : 1; const c = mul3(mix3([120, 82, 52], [92, 60, 38], g), (.9 + f * .15) * slat); return [...c, .5 + f * .1, slat < 1 ? .1 : .5 + f * .05]; }, { normal: 3 }); },
  fabric() { const n = makeVN(59); return pixMaps(256, 256, (u, v) => { const w = (Math.sin(u * 256 * Math.PI) * Math.sin(v * 256 * Math.PI)) * .5 + .5, g = n(u * 64, v * 64, 64); const c = mul3([120, 120, 118], .85 + w * .15 + g * .1); return [...c, .95, w]; }, { normal: 1 }); },
  marble() { const n = makeVN(61); return pixMaps(512, 512, (u, v) => { const f = fbm(n, u, v, 3, 6); const vein = Math.pow(1 - Math.abs(Math.sin((u + f * 1.6) * 9)), 18); const tile = (u % .5 < .003 || v % .5 < .003) ? .82 : 1; const c = mul3(mix3([236, 233, 228], [150, 148, 145], vein * .8), tile); return [...c, .12 + vein * .1, .5]; }, { normal: .5 }); },
  leaf() { const n = makeVN(67); return pixMaps(256, 256, (u, v) => { const f = fbm(n, u, v, 8, 4), g = n(u * 64, v * 64, 64); const c = mix3([44, 74, 38], [86, 118, 56], f); return [...mul3(c, .75 + g * .4), .7, f]; }, { normal: 3 }); },
  grass() { const n = makeVN(71); return pixMaps(256, 256, (u, v) => { const f = fbm(n, u, v, 6, 5), g = n(u * 200, v * 200, 200); const c = mix3([66, 92, 44], [98, 120, 60], f); return [...mul3(c, .7 + g * .5), .95, g]; }, { normal: 2 }); },
  soil() { const n = makeVN(73); return pixMaps(128, 128, (u, v) => { const g = n(u * 64, v * 64, 64); return [...mul3([82, 66, 52], .7 + g * .5), 1, g]; }, { normal: 3 }); },
  perforated() { // Salesforce Transit Center skin: white aluminum with perforation pattern
    const n = makeVN(79);
    return pixMaps(512, 512, (u, v, x, y) => {
      const cu = (u * 24) % 1 - .5, cv = (v * 24) % 1 - .5, cell = hashN(Math.floor(u * 24), Math.floor(v * 24));
      const pat = .5 + .5 * Math.sin(u * 12.6 + Math.sin(v * 6.3) * 2) * Math.cos(v * 9.4 - u * 3);
      const rr = .12 + pat * .28, hole = Math.hypot(cu, cv) < rr ? 1 : 0;
      const panel = ((u * 4) % 1 < .006 || (v * 6) % 1 < .006) ? .8 : 1;
      const c = hole ? [70, 74, 78] : mul3([238, 238, 236], panel * (.96 + cell * .04));
      return [...c, hole ? .5 : .32, hole ? .2 : .6, hole ? 0 : .5];
    }, { normal: 1.5, metal: true });
  },
};
// facades: tile = 4 bays x 2 floors; uv: u = meters/6, v = meters/8
function facadeTex(kind, seed, night) {
  const key = kind + seed + (night ? 'n' : ''); if (TEX[key]) return TEX[key];
  const n = makeVN(100 + seed), R = rng(seed + 1);
  const W = 512, H = 512;
  let fn;
  const lit = [];
  for (let i = 0; i < 64; i++) lit.push(R() < (night ? .42 : 0) ? .45 + R() * .55 : 0);
  if (kind === 'curtain' || kind === 'curtainG' || kind === 'tower') {
    const base = kind === 'curtainG' ? [62, 86, 86] : kind === 'tower' ? [150, 160, 168] : [58, 72, 90];
    fn = (u, v) => {
      const bu = (u * 4) % 1, fv = (v * 2) % 1, bay = Math.floor(u * 4), fl = Math.floor(v * 2);
      const mull = bu < .025 || bu > .975, spand = fv > .86, transom = Math.abs(fv - .86) < .01 || fv < .012;
      const pane = hashN(bay, fl, seed);
      const grad = 1 - fv * .25;
      if (kind === 'tower' && (fv > .78 && fv < .86)) return [214, 216, 214, .35, .9, .9, 0];
      if (mull || transom) return [130, 134, 138, .35, .9, .9, 0];
      if (spand) return [...mul3(base, kind === 'tower' ? 1.05 : .7), .4, .75, .7, 0];
      const c = mul3(base, (.8 + pane * .25) * grad);
      const e = lit[(bay + fl * 4 + seed) % 64];
      return [...c, .05 + pane * .05, .3, .92, e];
    };
  } else if (kind === 'punched' || kind === 'stone') {
    const wall = kind === 'stone' ? [205, 196, 178] : [222, 218, 208];
    fn = (u, v) => {
      const bu = (u * 4) % 1, fv = (v * 2) % 1, bay = Math.floor(u * 4), fl = Math.floor(v * 2);
      const win = bu > .16 && bu < .84 && fv > .2 && fv < .82;
      const f = fbm(n, u, v, 8, 4), g = n(u * 128, v * 128, 128);
      const joint = (u * 8) % 1 < .01 || (v * 4) % 1 < .008;
      if (win) { const frame = bu < .19 || bu > .81 || fv < .23 || fv > .79; if (frame) return [70, 72, 74, .4, .55, .6, 0]; const p = hashN(bay, fl, seed); const e = lit[(bay + fl * 4 + seed) % 64]; return [...mul3([52, 60, 70], .8 + p * .4 + (1 - fv) * .1), .06, .3, .9, e]; }
      const sill = fv > .17 && fv < .2 && bu > .12 && bu < .88;
      const c = mul3(wall, (.88 + f * .14 + g * .04) * (joint ? .85 : 1) * (sill ? 1.05 : 1));
      return [...c, .85, sill ? .8 : joint ? .45 : .6, 0, 0];
    };
  } else if (kind === 'brick') {
    const tint = [[140, 68, 50], [122, 74, 58], [156, 92, 66], [110, 96, 86]][seed % 4];
    fn = (u, v) => {
      const bu = (u * 4) % 1, fv = (v * 2) % 1, bay = Math.floor(u * 4), fl = Math.floor(v * 2);
      const win = bu > .2 && bu < .8 && fv > .18 && fv < .86;
      if (win) { const mull = Math.abs(bu - .5) < .012 || Math.abs(fv - .52) < .01; if (bu < .23 || bu > .77 || fv < .21 || fv > .83 || mull) return [48, 50, 48, .5, .55, .5, 0]; const e = lit[(bay + fl * 4 + seed) % 64]; return [...mul3([46, 52, 58], .8 + hashN(bay, fl) * .3), .08, .3, .85, e]; }
      const rows = 96, ry = Math.floor(v * rows), bx = (u * 24 + (ry % 2) * .5), mortar = (v * rows) % 1 < .16 || bx % 1 < .05;
      const b = hashN(Math.floor(bx), ry);
      const c = mortar ? [178, 170, 158] : mul3(tint, .78 + b * .35);
      const lintel = (fv > .86 && fv < .9 && bu > .16 && bu < .84);
      return [...(lintel ? [190, 182, 170] : c), mortar ? .95 : .85, mortar ? .35 : .6, 0, 0];
    };
  } else { // concrete ribbon windows
    fn = (u, v) => {
      const fv = (v * 2) % 1, bay = Math.floor(u * 8), fl = Math.floor(v * 2); const f = fbm(n, u, v, 6, 4);
      if (fv > .3 && fv < .78) { if ((u * 8) % 1 < .03) return [80, 82, 84, .4, .55, .6, 0]; const e = lit[(bay + fl * 8 + seed) % 64]; return [...mul3([56, 64, 72], .85 + hashN(bay, fl) * .3), .07, .3, .9, e]; }
      return [...mul3([170, 168, 162], .85 + f * .2), .9, .6 + f * .1, 0, 0];
    };
  }
  return TEX[key] = pixMaps(W, H, fn, { normal: 2, metal: true, emis: !!night });
}
function std(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xffffff, roughness: o.roughness ?? 1, metalness: o.metalness ?? 0 });
  if (o.t) { const t = o.t; m.map = t.map; m.roughnessMap = t.rough; if (t.normal) { m.normalMap = t.normal; m.normalScale.set(o.ns ?? 1, o.ns ?? 1); } if (o.metalMap) m.metalnessMap = t.rough; if (t.emis && o.emis) { m.emissiveMap = t.emis; m.emissive = new THREE.Color(o.emis); m.emissiveIntensity = o.ei ?? 1.5; } }
  if (o.map) m.map = o.map; if (o.alphaTest) m.alphaTest = o.alphaTest; if (o.vertexColors) m.vertexColors = true;
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.ei ?? 1; }
  if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? .3; m.depthWrite = o.depthWrite ?? false; }
  if (o.side) m.side = o.side;
  if (o.envI != null) m.envMapIntensity = o.envI;
  if (o.poly) { m.polygonOffset = true; m.polygonOffsetFactor = -o.poly; m.polygonOffsetUnits = -o.poly; }
  return m;
}
const MAT = {};
function M(name) {
  if (MAT[name]) return MAT[name];
  const d = {
    sidewalk: () => std({ t: T('sidewalk'), roughness: 1, ns: .8 }),
    asphalt: () => std({ t: T('asphalt'), roughness: 1, ns: .7, poly: 1 }),
    paintW: () => std({ color: 0xe8e6df, roughness: .6, poly: 2 }),
    paintY: () => std({ color: 0xd9a52c, roughness: .6, poly: 2 }),
    paintG: () => std({ color: 0x3f8a55, roughness: .7, poly: 2 }),
    curb: () => std({ color: 0xbab6ad, roughness: .9 }),
    roof: () => std({ t: T('roof'), roughness: 1 }),
    concrete: () => std({ color: 0xa8a49b, roughness: .9 }),
    metalDark: () => std({ color: 0x2a2b2d, roughness: .45, metalness: .8 }),
    alu: () => std({ color: 0xbfc3c7, roughness: .32, metalness: 1 }),
    steel: () => std({ color: 0x55595d, roughness: .5, metalness: .9 }),
    blackPlastic: () => std({ color: 0x18191a, roughness: .55 }),
    whitePlastic: () => std({ color: 0xeeedea, roughness: .45 }),
    glass: () => std({ color: 0x9fb4c0, roughness: .03, metalness: .2, transparent: true, opacity: .16, envI: 1.6 }),
    glassDark: () => std({ color: 0x223040, roughness: .04, metalness: .6, transparent: true, opacity: .55, envI: 1.4 }),
    oak: () => std({ t: T('oak'), roughness: 1, ns: .6 }),
    oakDesk: () => { const m = std({ t: T('oak'), roughness: 1, ns: .3 }); return m; },
    carpet: () => std({ t: T('carpet'), roughness: 1, ns: .6 }),
    plaster: () => std({ t: T('plaster'), roughness: 1, ns: .4 }),
    ceiling: () => std({ color: 0xf1efea, roughness: .95 }),
    walnut: () => std({ t: T('walnut'), roughness: 1, ns: .8 }),
    fabric: () => std({ t: T('fabric'), color: 0xffffff, roughness: 1, ns: .6 }),
    fabricBlue: () => std({ t: T('fabric'), color: 0x8aa0b8, roughness: 1, ns: .6 }),
    fabricRust: () => std({ t: T('fabric'), color: 0xd6a184, roughness: 1, ns: .6 }),
    fabricGreen: () => std({ t: T('fabric'), color: 0x9fb39a, roughness: 1, ns: .6 }),
    marble: () => std({ t: T('marble'), roughness: 1, ns: .3, envI: 1.2 }),
    leaf: () => std({ t: T('leaf'), roughness: 1, ns: 1, side: THREE.DoubleSide }),
    grass: () => std({ t: T('grass'), roughness: 1, poly: 1 }),
    soil: () => std({ t: T('soil'), roughness: 1 }),
    bark: () => std({ color: 0x5b4a3c, roughness: .95 }),
    pot: () => std({ color: 0xd9d4ca, roughness: .75 }),
    potDark: () => std({ color: 0x3a3a38, roughness: .7 }),
    perforated: () => std({ t: T('perforated'), roughness: 1, metalness: 1, metalMap: true, ns: .7 }),
    figure: () => std({ color: 0xe8e5df, roughness: .78 }),
    screenOff: () => std({ color: 0x0c0d0f, roughness: .15, metalness: .3 }),
    lampWarm: () => std({ color: 0xfff1dc, emissive: 0xffd9a8, ei: 3 }),
    ledPanel: () => std({ color: 0xffffff, emissive: 0xfff6ea, ei: 2.2 }),
    sign: () => std({ color: 0x222222, roughness: .5 }),
  };
  return MAT[name] = d[name]();
}

// ---------- geometry buffers & batching ----------
class GeoBuf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.col = null; }
  v(p, n, u) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u[0], u[1]); if (this.col) this.c.push(this.col[0], this.col[1], this.col[2]); }
  tri(a, b, c, n, ua, ub, uc) { this.v(a, n, ua); this.v(b, n, ub); this.v(c, n, uc); }
  quad(a, b, c, d, n, ua, ub, uc, ud) { this.tri(a, b, c, n, ua, ub, uc); this.tri(a, c, d, n, ua, uc, ud); }
  get empty() { return this.p.length === 0; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); if (this.c.length === this.p.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g; }
}
function cleanGeo(g, keepColor = false) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k) && !(keepColor && k === 'color')) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}
class Batch {
  constructor() { this.g = new Map(); }
  add(mat, geo, matrix) {
    let e = this.g.get(mat); if (!e) { e = []; this.g.set(mat, e); }
    const gg = cleanGeo(geo, !!mat.vertexColors); if (matrix) gg.applyMatrix4(matrix); e.push(gg);
  }
  box(mat, x, y, z, w, h, d, ry = 0, r = 0) { // centered box; r>0 → rounded
    const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001)) : new THREE.BoxGeometry(w, h, d);
    this.add(mat, g, new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new V3(1, 1, 1)));
  }
  geo(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.add(mat, g, new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new V3(s, s, s) : s)); }
  build(parent, o = {}) {
    const out = [];
    for (const [mat, list] of this.g) {
      if (!list.length) continue;
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true; m.matrixAutoUpdate = false; m.updateMatrix();
      parent.add(m); out.push(m);
    }
    this.g.clear(); return out;
  }
}

// ---------- collision (2D segments with height ranges) ----------
class Collider {
  constructor() { this.cell = 6; this.grid = new Map(); }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  seg(x1, z1, x2, z2, y0 = -10, y1 = 9999) {
    const s = { x1, z1, x2, z2, y0, y1 }, c = this.cell;
    const i0 = Math.floor(Math.min(x1, x2) / c) - 1, i1 = Math.floor(Math.max(x1, x2) / c) + 1;
    const j0 = Math.floor(Math.min(z1, z2) / c) - 1, j1 = Math.floor(Math.max(z1, z2) / c) + 1;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.key(i, j); let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(s); }
    return s;
  }
  poly(pts, y0, y1, closed = true) { for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.seg(a[0], a[1], b[0], b[1], y0, y1); } }
  box(cx, cz, w, d, ry = 0, y0 = -10, y1 = 9999) {
    const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2;
    const p = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [cx + x * c + z * s, cz - x * s + z * c]);
    this.poly(p, y0, y1);
  }
  resolve(pos, r, y) {
    for (let it = 0; it < 3; it++) {
      const a = this.grid.get(this.key(Math.floor(pos.x / this.cell), Math.floor(pos.z / this.cell))); if (!a) return;
      let moved = false;
      for (const s of a) {
        if (s.off || y < s.y0 - .2 || y > s.y1) continue;
        const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz || 1e-6;
        let t = ((pos.x - s.x1) * dx + (pos.z - s.z1) * dz) / L2; t = clamp(t, 0, 1);
        const cx = s.x1 + dx * t, cz = s.z1 + dz * t; let ex = pos.x - cx, ez = pos.z - cz; const d = Math.hypot(ex, ez);
        if (d < r) { if (d < 1e-5) { ex = -dz; ez = dx; } const L = Math.hypot(ex, ez); pos.x = cx + ex / L * r; pos.z = cz + ez / L * r; moved = true; }
      }
      if (!moved) return;
    }
  }
}

// ---------- solar position (for real sun direction) ----------
function solarPos(ms, lat, lon) {
  const rad = Math.PI / 180, d = ms / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + .98560028 * d) * rad, q = 280.459 + .98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * rad, e = (23.439 - .00000036 * d) * rad;
  const RA = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const GMST = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24, H = (GMST * 15 + lon) * rad - RA, la = lat * rad;
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { az: (az + 2 * Math.PI) % (2 * Math.PI), el };
}

// ---------- abstract "architectural entourage" human figures ----------
const FIG = {};
function figureParts() {
  if (FIG.body) return FIG;
  const caps = (r, l, x, y, z, rx = 0, rz = 0, sx = 1, sz = 1) => { const g = new THREE.CapsuleGeometry(r, l, 4, 10); g.applyMatrix4(new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new V3(sx, 1, sz))); return cleanGeo(g); };
  const head = cleanGeo(new THREE.SphereGeometry(.105, 18, 14)); head.scale(.92, 1.12, 1); head.translate(0, 1.63, .01);
  const neck = caps(.045, .06, 0, 1.49, 0);
  const torso = caps(.16, .34, 0, 1.2, 0, 0, 0, 1.18, .72);
  const hips = caps(.15, .08, 0, .96, 0, 0, Math.PI / 2, 1, .8);
  const armL = caps(.048, .5, -.235, 1.12, 0, 0, .07), armR = caps(.048, .5, .235, 1.12, 0, 0, -.07);
  FIG.upper = mergeGeometries([head, neck, torso, armL, armR]);
  FIG.hips = hips;
  // leg: origin at hip joint, hanging down
  const leg = caps(.07, .74, 0, -.44, 0); const foot = cleanGeo(new RoundedBoxGeometry(.1, .07, .24, 2, .03)); foot.translate(0, -.87, .05);
  FIG.leg = mergeGeometries([leg, foot]);
  // seated pose legs (thigh forward, shin down)
  const thigh = caps(.072, .38, 0, 0, .24, Math.PI / 2); const shin = caps(.065, .38, 0, -.24, .46); const sfoot = cleanGeo(new RoundedBoxGeometry(.1, .07, .24, 2, .03)); sfoot.translate(0, -.47, .53);
  FIG.seatLeg = mergeGeometries([thigh, shin, sfoot]);
  return FIG;
}
// static figure into a batch (standing or seated). tint: clothing color material
function addFigure(batch, x, y, z, ry, pose = 'stand', mats = {}) {
  const F = figureParts(), skin = mats.skin || M('figure'), top = mats.top || skin, bottom = mats.bottom || skin;
  const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new V3(1, 1, 1));
  if (pose === 'sit') {
    const up = new THREE.Matrix4().makeTranslation(0, -.45, -.05);
    batch.add(top, F.upper, m.clone().multiply(up)); batch.add(bottom, F.hips, m.clone().multiply(up));
    for (const sx of [-.09, .09]) batch.add(bottom, F.seatLeg, m.clone().multiply(new THREE.Matrix4().makeTranslation(sx, .48, -.05)));
  } else {
    batch.add(top, F.upper, m); batch.add(bottom, F.hips, m);
    for (const sx of [-.09, .09]) batch.add(bottom, F.leg, m.clone().multiply(new THREE.Matrix4().makeTranslation(sx, .92, 0)));
  }
}
const CLOTH = () => {
  if (FIG.cloth) return FIG.cloth;
  const cols = [0x2d3a4a, 0x7c8a78, 0xb7a48a, 0x3b3b3e, 0x8c5a48, 0xd8d4cc, 0x55667a, 0x6e5a7e, 0xa8b4bc, 0x404a3c];
  return FIG.cloth = cols.map(c => std({ color: c, roughness: .85 }));
};

// ---------- renderer ----------
function initRenderer() {
  const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, logarithmicDepthBuffer: !location.search.includes('nolog') }); // log depth: no z-fighting between kerb, paint and paving layers at distance
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.0; // AgX: filmic roll-off without ACES's hue shifts
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  $('#stage').appendChild(r.domElement);
  ENG.renderer = r; ENG.aniso = Math.min(8, r.capabilities.getMaxAnisotropy());
  ENG.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .1, 4000);
  ENG.camera.rotation.order = 'YXZ';
  RectAreaLightUniformsLib.init();
  ENG.pmrem = new THREE.PMREMGenerator(r);
  const sw = /SwiftShader/i.test(r.getContext().getParameter(r.getContext().RENDERER) || '') || (() => { try { const gl = r.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return /SwiftShader/i.test(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)); } catch (e) { return false; } })();
  ENG.software = sw;
  addEventListener('resize', resize);
}
function qualityPreset() {
  let q = new URLSearchParams(location.search).get('q') || ENG.quality;
  if (q === 'auto') q = (/Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) ? 'low' : 'mid';
  return { low: { pr: 1, shadow: 1024, ao: false, bloom: false }, mid: { pr: Math.min(devicePixelRatio, 1.5), shadow: 2048, ao: true, aoS: 8, bloom: true }, high: { pr: Math.min(devicePixelRatio, 2), shadow: 4096, ao: true, bloom: true } }[q];
}
// GTAO reconstructs view positions from a perspective depth buffer; with a logarithmic depth buffer convert first
function logDepthAO(ao) {
  const fn = `uniform float uLDNear, uLDFar;
  float ldToPersp(float d) { if (d >= 1.0) return 1.0; float w = exp2(d * log2(uLDFar + 1.0)) - 1.0; return ((w - uLDNear) * uLDFar) / ((uLDFar - uLDNear) * max(w, 1e-4)); }
  `;
  for (const m of [ao.gtaoMaterial, ao.pdMaterial]) {
    m.uniforms.uLDNear = { value: ENG.camera.near }; m.uniforms.uLDFar = { value: ENG.camera.far };
    m.fragmentShader = m.fragmentShader.replace(/float getDepth\(/, fn + 'float getDepth(')
      .replace(/return (textureLod|texelFetch)\(tDepth,([^;]*)\)\.(DEPTH_SWIZZLING|a|r);/g, 'return ldToPersp($1(tDepth,$2).$3);');
    m.needsUpdate = true;
  }
}
function buildComposer() {
  const r = ENG.renderer, Q = qualityPreset(); ENG.Q = Q;
  r.setPixelRatio(Q.pr); r.setSize(innerWidth, innerHeight);
  const sc = ENG.active ? ENG.active.scene : new THREE.Scene();
  const c = new EffectComposer(r); c.setPixelRatio(Q.pr); c.setSize(innerWidth, innerHeight);
  ENG.renderPass = new RenderPass(sc, ENG.camera); c.addPass(ENG.renderPass);
  // sun glints on mirror-smooth glass and stone can exceed half-float range; one Inf pixel turns into NaN in the bloom blur
  // and blacks out the frame, so clamp the HDR image (and drop NaNs) before any post effect reads it
  c.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); if (!(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b)) c.rgb = vec3(0.); gl_FragColor = vec4(min(c.rgb, vec3(48.)), c.a); }' }));
  if (Q.ao) { const ao = new GTAOPass(sc, ENG.camera, innerWidth, innerHeight); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = .85; ao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.5, thickness: 1.2, scale: 1.1, samples: Q.aoS || 12 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: Q.aoS || 12 }); logDepthAO(ao); c.addPass(ao); ENG.aoPass = ao; } else ENG.aoPass = null;
  if (Q.bloom) { const b = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .22, .5, .92); c.addPass(b); ENG.bloomPass = b; } else ENG.bloomPass = null;
  c.addPass(new OutputPass());
  // camera-like grade in display space: daylight white balance, gentle S-curve, slightly muted saturation, lens vignette, sensor grain
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uWB: { value: new THREE.Vector3(1.03, 1.0, .955) }, uSat: { value: 1.02 }, uVig: { value: .2 }, uGrain: { value: .014 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uSat, uVig, uGrain; uniform vec3 uWB; varying vec2 vUv;
      float h(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      void main() { vec4 t = texture2D(tDiffuse, vUv); vec3 c = t.rgb * uWB;
        float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat);
        c = mix(c, c * c * (3. - 2. * c), .26);
        float d = length((vUv - .5) * vec2(1.25, 1.)); c *= 1. - uVig * smoothstep(.3, .85, d);
        c += (h(vUv * 1024. + fract(uTime) * 61.) - .5) * uGrain;
        gl_FragColor = vec4(clamp(c, 0., 1.), t.a); }`,
  });
  c.addPass(grade); ENG.grade = grade;
  c.addPass(new SMAAPass(innerWidth * Q.pr, innerHeight * Q.pr));
  ENG.composer = c;
  for (const s of Object.values(ENG.scenes)) if (s.sun) { s.sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (s.sun.shadow.map) { s.sun.shadow.map.dispose(); s.sun.shadow.map = null; } }
}
function resize() {
  ENG.camera.aspect = innerWidth / innerHeight; ENG.camera.updateProjectionMatrix();
  if (ENG.composer) { ENG.renderer.setSize(innerWidth, innerHeight); ENG.composer.setSize(innerWidth, innerHeight); if (ENG.aoPass) ENG.aoPass.setSize(innerWidth, innerHeight); }
  for (const s of Object.values(ENG.scenes)) if (s.onResize) s.onResize();
}
function setActiveScene(name) {
  const s = ENG.scenes[name]; ENG.active = s;
  ENG.renderPass.scene = s.scene; if (ENG.aoPass) ENG.aoPass.scene = s.scene;
  ENG.renderer.toneMappingExposure = (s.exposure ?? 1) * ENG.exK;
  if (s.onEnter) s.onEnter();
}

// ---------- player ----------
const PLAYER = { pos: new V3(), yaw: 0, pitch: 0, floor: 0, eye: 1.64, r: .32, speed: 1.9, bob: 0, moving: false, seated: null, lookLimit: null };
const KEYS = {};
const LOOK = { dx: 0, dy: 0, sens: .0022 };
const TOUCH = { mx: 0, my: 0 };
function canControl() { return ENG.block === 0 && !PLAYER.seated && ENG.active && ENG.playing; }
function updatePlayer(dt) {
  const P = PLAYER, cam = ENG.camera;
  P.yaw -= LOOK.dx * LOOK.sens; P.pitch -= LOOK.dy * LOOK.sens; LOOK.dx = LOOK.dy = 0;
  P.pitch = clamp(P.pitch, -1.35, 1.35);
  if (P.lookLimit) { const L = P.lookLimit; let d = P.yaw - L.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; P.yaw = L.yaw + clamp(d, -L.range, L.range); P.pitch = clamp(P.pitch, L.pmin, L.pmax); }
  let f = 0, s = 0;
  if (canControl()) {
    if (KEYS.KeyW || KEYS.ArrowUp) f += 1; if (KEYS.KeyS || KEYS.ArrowDown) f -= 1; if (KEYS.KeyA || KEYS.ArrowLeft) s -= 1; if (KEYS.KeyD || KEYS.ArrowRight) s += 1;
    f += -TOUCH.my; s += TOUCH.mx;
  }
  const len = Math.hypot(f, s); P.moving = len > .05;
  if (P.moving) {
    const run = KEYS.ShiftLeft || KEYS.ShiftRight ? 1.9 : 1, sp = P.speed * run * Math.min(1, len) / Math.max(1, len);
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
    P.pos.x += (-sy * f + cy * s) * sp * dt; P.pos.z += (-cy * f - sy * s) * sp * dt;
    if (ENG.active.col) ENG.active.col.resolve(P.pos, P.r, P.floor + 1);
    if (ENG.active.groundY && P.floor < 1) P.floor = lerp(P.floor, ENG.active.groundY(P.pos.x, P.pos.z), Math.min(1, dt * 14));
    const ob = P.bob; P.bob += dt * sp * 4.2;
    if (Math.floor(ob / Math.PI) !== Math.floor(P.bob / Math.PI)) AUDIO.step(ENG.active.surface ? ENG.active.surface(P.pos, P.floor) : 'hard');
  }
  const bobY = P.moving ? Math.sin(P.bob * 2) * .028 : 0;
  if (P.seated) { cam.position.lerp(P.seated.eye, 1 - Math.pow(.001, dt)); }
  else cam.position.set(P.pos.x, P.floor + P.eye + bobY, P.pos.z);
  cam.rotation.set(P.pitch, P.yaw, 0);
}
function lookAtYaw(fromX, fromZ, toX, toZ) { return Math.atan2(-(toX - fromX), -(toZ - fromZ)); }

// ---------- interaction ----------
function updateInteract() {
  const s = ENG.active; ENG.focus = null; if (!s || !canControl()) { $('#prompt').classList.add('hidden'); return; }
  const cam = ENG.camera, dir = new V3(); cam.getWorldDirection(dir);
  let best = null, bs = -1;
  for (const it of s.items) {
    if (it.cond && !it.cond()) continue;
    const p = it.pos; const dx = p.x - cam.position.x, dy = p.y - cam.position.y, dz = p.z - cam.position.z; const d = Math.hypot(dx, dy, dz);
    if (d > (it.r || 2.2)) continue;
    const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / (d || 1);
    const need = d < .9 ? .3 : .82;
    if (dot < need) continue;
    const sc = dot - d * .05; if (sc > bs) { bs = sc; best = it; }
  }
  ENG.focus = best;
  const pr = $('#prompt');
  if (best) { pr.innerHTML = `<kbd>E</kbd>${esc(typeof best.label === 'function' ? best.label() : best.label)}`; pr.classList.remove('hidden'); } else pr.classList.add('hidden');
}
function useFocus() { if (ENG.focus && canControl()) { AUDIO.click(); ENG.focus.use(); } }

// ---------- audio (procedural) ----------
const AUDIO = {
  ctx: null, vol: .7, beds: {},
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    const len = c.sampleRate * 4, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.2; } }
    this.brown = buf;
    const wb = c.createBuffer(1, c.sampleRate, c.sampleRate), wd = wb.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; this.white = wb;
    this.mk('city', 420, .5); this.mk('office', 180, .0); this.mk('night', 260, .0);
    this.setBed(this.want || null);
  },
  mk(name, freq, g) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.brown; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; const gn = c.createGain(); gn.gain.value = 0;
    src.connect(f); f.connect(gn); gn.connect(this.master); src.start(); this.beds[name] = gn;
  },
  setBed(name) {
    this.want = name; if (!this.ctx) return; const t = this.ctx.currentTime;
    const lv = { city: .55, office: .22, night: .16 };
    for (const [k, g] of Object.entries(this.beds)) g.gain.setTargetAtTime(k === name ? lv[k] : 0, t, .8);
  },
  noise(dur, f, q, g, type = 'bandpass', when = 0) {
    if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = this.white;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = c.createGain();
    const t = c.currentTime + when; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + .005); gn.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(gn); gn.connect(this.master); s.start(t); s.stop(t + dur + .05);
  },
  tone(f, dur, g = .08, type = 'sine', when = 0) {
    if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), gn = c.createGain(); o.type = type; o.frequency.value = f;
    const t = c.currentTime + when; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + .01); gn.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(gn); gn.connect(this.master); o.start(t); o.stop(t + dur + .05);
  },
  step(surf) { const m = { hard: [900, .9, .16], soft: [500, .7, .07], wood: [700, 1.2, .14] }[surf] || [900, .9, .14]; this.noise(.09, m[0] * (.85 + Math.random() * .3), m[1], m[2]); },
  click() { this.tone(1400, .05, .04, 'triangle'); },
  ping() { this.tone(988, .12, .06); this.tone(1318, .18, .05, 'sine', .08); },
  mail() { this.tone(660, .1, .05); this.tone(880, .16, .05, 'sine', .07); },
  key() { this.noise(.03, 2500 + Math.random() * 1500, 2, .03); },
  car(pan = 0) { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(); s.buffer = this.brown; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .8; const g = c.createGain(); const p = c.createStereoPanner(); p.pan.value = pan; const t = c.currentTime, d = 2.6 + Math.random() * 1.5; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + d * .5); f.frequency.linearRampToValueAtTime(260, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5, t + d * .5); g.gain.linearRampToValueAtTime(0, t + d); s.connect(f); f.connect(g); g.connect(p); p.connect(this.master); s.start(t); s.stop(t + d + .1); },
  ding() { this.tone(1046, 1.2, .06); this.tone(1568, 1.4, .04, 'sine', .02); },
};

// ---------- input ----------
function initInput() {
  const cv = ENG.renderer.domElement;
  addEventListener('keydown', e => {
    KEYS[e.code] = true;
    if (e.code === 'KeyE' && !e.repeat) useFocus();
    if (ENG.onKey) ENG.onKey(e);
  });
  addEventListener('keyup', e => { KEYS[e.code] = false; });
  addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; });
  cv.addEventListener('click', () => {
    AUDIO.init();
    if (!canControl()) return;
    if (document.pointerLockElement !== cv && !ENG.isTouch) { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
    else useFocus();
  });
  document.addEventListener('mousemove', e => { if (document.pointerLockElement === cv && canControl()) { LOOK.dx += e.movementX; LOOK.dy += e.movementY; } else if (ENG.dragLook && e.buttons === 1 && canControl()) { LOOK.dx += e.movementX; LOOK.dy += e.movementY; } });
  cv.addEventListener('mousedown', () => { ENG.dragLook = document.pointerLockElement !== cv; });
  // touch
  ENG.isTouch = matchMedia('(pointer:coarse)').matches;
  if (ENG.isTouch) {
    const st = $('#touch .stick'), kn = st.querySelector('i'); let sid = null, lid = null, lx = 0, ly = 0;
    st.addEventListener('touchstart', e => { sid = e.changedTouches[0].identifier; e.preventDefault(); }, { passive: false });
    const lookEl = $('#touch .look');
    lookEl.addEventListener('touchstart', e => { const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; AUDIO.init(); }, { passive: true });
    addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { const r = st.getBoundingClientRect(); let x = (t.clientX - r.left - 60) / 50, y = (t.clientY - r.top - 60) / 50; const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } TOUCH.mx = x; TOUCH.my = y; kn.style.transform = `translate(${x * 40}px,${y * 40}px)`; }
        if (t.identifier === lid && canControl()) { LOOK.dx += (t.clientX - lx) * 1.6; LOOK.dy += (t.clientY - ly) * 1.6; lx = t.clientX; ly = t.clientY; }
      }
    }, { passive: true });
    addEventListener('touchend', e => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; TOUCH.mx = TOUCH.my = 0; kn.style.transform = ''; } if (t.identifier === lid) lid = null; } });
    $('#touch .act').addEventListener('touchstart', e => { e.preventDefault(); useFocus(); }, { passive: false });
  }
}
function releasePointer() { if (document.pointerLockElement) document.exitPointerLock(); }

// ---------- waypoint marker ----------
const WP = { target: null, label: '' };
function setWaypoint(pos, label) { WP.target = pos ? pos.clone() : null; WP.label = label || ''; }
function updateWaypoint() {
  const w = $('#wp');
  if (!WP.target || !canControl()) { w.classList.add('hidden'); return; }
  const cam = ENG.camera, p = WP.target.clone(); const d = p.distanceTo(cam.position);
  if (d < 2.5) { w.classList.add('hidden'); return; }
  p.project(cam);
  let x = (p.x * .5 + .5) * innerWidth, y = (-p.y * .5 + .5) * innerHeight;
  if (p.z > 1) { x = innerWidth - x; y = innerHeight - 40; }
  x = clamp(x, 40, innerWidth - 40); y = clamp(y, 60, innerHeight - 40);
  w.style.left = x + 'px'; w.style.top = y + 'px';
  w.querySelector('span').textContent = `${WP.label} ${d < 1000 ? Math.round(d) + 'm' : ''}`;
  w.classList.remove('hidden');
}

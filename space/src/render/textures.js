// Procedural texture baking. Everything is generated on the GPU (or a 2D canvas for
// alpha-cut foliage cards) at start-up, so the game ships without any image files.
import * as THREE from 'three';

const NOISE_GLSL = /* glsl */`
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
// periodic 2D gradient noise, P = period in cells
float pnoise(vec2 x, float P){
  vec2 i = floor(x), f = fract(x);
  vec2 u = f*f*f*(f*(f*6.-15.)+10.);
  vec2 ga = hash22(mod(i, P))*2.-1.;
  vec2 gb = hash22(mod(i+vec2(1,0), P))*2.-1.;
  vec2 gc = hash22(mod(i+vec2(0,1), P))*2.-1.;
  vec2 gd = hash22(mod(i+vec2(1,1), P))*2.-1.;
  return mix(mix(dot(ga,f), dot(gb,f-vec2(1,0)), u.x), mix(dot(gc,f-vec2(0,1)), dot(gd,f-vec2(1,1)), u.x), u.y) * 1.4;
}
float pfbm(vec2 x, float P, int oct){
  float s = 0., a = .5;
  for(int i=0;i<10;i++){ if(i>=oct) break; s += a*pnoise(x, P); x = x*2. + vec2(13.1, 7.7); P *= 2.; a *= .5; }
  return s;
}
vec2 pworley(vec2 x, float P){
  vec2 i = floor(x), f = fract(x); float F1 = 9., F2 = 9.;
  for(int y=-1;y<=1;y++) for(int xx=-1;xx<=1;xx++){
    vec2 c = vec2(xx,y); vec2 o = hash22(mod(i+c, P));
    float d = length(c + o - f);
    if(d<F1){ F2=F1; F1=d; } else if(d<F2) F2=d;
  }
  return vec2(F1,F2);
}
// periodic 3D noise
float pnoise3(vec3 x, float P){
  vec3 i = floor(x), f = fract(x);
  vec3 u = f*f*f*(f*(f*6.-15.)+10.);
  float n = 0.;
  float v000 = dot(hash33(mod(i, P))*2.-1., f);
  float v100 = dot(hash33(mod(i+vec3(1,0,0), P))*2.-1., f-vec3(1,0,0));
  float v010 = dot(hash33(mod(i+vec3(0,1,0), P))*2.-1., f-vec3(0,1,0));
  float v110 = dot(hash33(mod(i+vec3(1,1,0), P))*2.-1., f-vec3(1,1,0));
  float v001 = dot(hash33(mod(i+vec3(0,0,1), P))*2.-1., f-vec3(0,0,1));
  float v101 = dot(hash33(mod(i+vec3(1,0,1), P))*2.-1., f-vec3(1,0,1));
  float v011 = dot(hash33(mod(i+vec3(0,1,1), P))*2.-1., f-vec3(0,1,1));
  float v111 = dot(hash33(mod(i+vec3(1,1,1), P))*2.-1., f-vec3(1,1,1));
  return mix(mix(mix(v000,v100,u.x), mix(v010,v110,u.x), u.y), mix(mix(v001,v101,u.x), mix(v011,v111,u.x), u.y), u.z) * 1.6;
}
float pfbm3(vec3 x, float P, int oct){
  float s = 0., a = .5;
  for(int i=0;i<8;i++){ if(i>=oct) break; s += a*pnoise3(x, P); x = x*2. + vec3(5.3, 1.7, 9.1); P *= 2.; a *= .5; }
  return s;
}
float pworley3(vec3 x, float P){
  vec3 i = floor(x), f = fract(x); float F1 = 9.;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int xx=-1;xx<=1;xx++){
    vec3 c = vec3(xx,y,z); vec3 o = hash33(mod(i+c, P));
    F1 = min(F1, length(c + o - f));
  }
  return F1;
}
`;

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

function makeQuad(material) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  m.frustumCulled = false;
  return m;
}

function bake(renderer, size, fragment, uniforms = {}, opts = {}) {
  const rt = new THREE.WebGLRenderTarget(size[0], size[1], {
    type: opts.type || THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: opts.mips === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: opts.mips !== false,
    depthBuffer: false,
    colorSpace: THREE.NoColorSpace,
  });
  rt.texture.anisotropy = opts.aniso || 8;
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: NOISE_GLSL + fragment, uniforms, depthTest: false, depthWrite: false });
  const quad = makeQuad(mat);
  const cam = new THREE.Camera();
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(quad, cam);
  renderer.setRenderTarget(prev);
  mat.dispose(); quad.geometry.dispose();
  return rt;
}

// Normal map (two packed xy normals) derived from up to two height channels of another texture.
function bakeNormals(renderer, src, size, strengthA, strengthB, chA, chB) {
  return bake(renderer, size, /* glsl */`
    uniform sampler2D src; uniform vec2 texel; uniform float sA, sB;
    varying vec2 vUv;
    float hA(vec2 uv){ return texture2D(src, uv).${chA}; }
    float hB(vec2 uv){ return texture2D(src, uv).${chB}; }
    void main(){
      vec2 e = texel;
      vec2 nA = vec2(hA(vUv - vec2(e.x,0.)) - hA(vUv + vec2(e.x,0.)), hA(vUv - vec2(0.,e.y)) - hA(vUv + vec2(0.,e.y))) * sA;
      vec2 nB = vec2(hB(vUv - vec2(e.x,0.)) - hB(vUv + vec2(e.x,0.)), hB(vUv - vec2(0.,e.y)) - hB(vUv + vec2(0.,e.y))) * sB;
      nA = normalize(vec3(nA, 1.)).xy; nB = normalize(vec3(nB, 1.)).xy;
      gl_FragColor = vec4(nA*.5+.5, nB*.5+.5);
    }`, { src: { value: src.texture }, texel: { value: new THREE.Vector2(1 / size[0], 1 / size[1]) }, sA: { value: strengthA }, sB: { value: strengthB } });
}

export function bakeTerrainTextures(renderer) {
  const S = 1024;
  // rock: r = albedo luminance, g = colour variation, b = cavity, a = height
  const rock = bake(renderer, [S, S], /* glsl */`
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      float warp = pfbm(uv*4., 4., 4);
      float base = pfbm(uv*6. + warp*.6, 6., 7)*.5 + .5;
      vec2 w = pworley(uv*5. + warp*.35, 5.);
      float edge = w.y - w.x;
      float crack = 1. - smoothstep(0.015, 0.08, edge);
      vec2 w2 = pworley(uv*17. + warp*.2, 17.);
      float crack2 = 1. - smoothstep(0.01, 0.05, w2.y - w2.x);
      float strata = sin((uv.y*14. + warp*1.4 + pfbm(uv*2.,2.,3)*.8)*6.2831853)*.5+.5;
      float grain = pfbm(uv*64., 64., 4)*.5+.5;
      float h = base*.62 + (1.-w.x)*.28 + strata*.07 + grain*.06 - crack*.32 - crack2*.1;
      float lum = .52 + (base-.5)*.55 + (strata-.5)*.16 + (grain-.5)*.22 - crack*.28 - crack2*.1;
      float vari = pfbm(uv*3. + 7., 3., 4)*.5+.5;
      float cav = clamp(1. - crack*.8 - crack2*.35 - (1.-base)*.25, 0., 1.);
      gl_FragColor = vec4(clamp(lum,0.,1.), vari, cav, clamp(h,0.,1.));
    }`);
  const rockN = bakeNormals(renderer, rock, [S, S], 9.0, 3.0, 'a', 'r');

  // ground: r = grass (blade strokes), g = soil with pebbles (height), b = sand ripples, a = snow
  const ground = bake(renderer, [S, S], /* glsl */`
    varying vec2 vUv;
    float strokes(vec2 x, float P, float len, float wid, float seed){
      vec2 i = floor(x), f = fract(x); float m = 0.;
      for(int y=-1;y<=1;y++) for(int xx=-1;xx<=1;xx++){
        vec2 c = vec2(float(xx), float(y));
        vec2 id = mod(i + c, P);
        vec2 h = hash22(id + seed);
        float a = 1.2 + (hash12(id + seed + 7.) - .5)*1.6;
        vec2 d = vec2(cos(a), sin(a));
        vec2 p = f - (c + h);
        float t = clamp(dot(p, d), 0., len);
        float dist = length(p - d*t);
        float w = wid*(1. - t/len*.8);
        float shade = .45 + .55*hash12(id + seed + 3.);
        m = max(m, (1. - smoothstep(w*.4, w, dist)) * shade * (.55 + .45*t/len));
      }
      return m;
    }
    void main(){
      vec2 uv = vUv;
      float clump = pfbm(uv*8., 8., 4)*.5+.5;
      float g1 = strokes(uv*72., 72., .9, .09, 0.);
      float g2 = strokes(uv*128., 128., .85, .1, 11.);
      float g3 = strokes(uv*190., 190., .8, .12, 23.);
      float grass = clamp(.16 + max(g1*.95, max(g2*.8, g3*.6)) + (clump-.5)*.3, 0., 1.);
      // soil: fine grain, a few cracks and rounded pebbles that sit proud of the dirt
      float grain = pfbm(uv*96., 96., 4)*.5+.5;
      vec2 cw = pworley(uv*14. + pfbm(uv*6.,6.,3)*.4, 14.);
      float crack = 1. - smoothstep(.0, .045, cw.y - cw.x);
      vec2 pw = pworley(uv*44., 44.);
      float pr = .23 + hash12(floor(mod(uv*44., 44.)))*.0;
      float peb = smoothstep(.36, .2, pw.x);
      float pebH = sqrt(max(0., 1. - pw.x*pw.x/.13));
      vec2 pw2 = pworley(uv*110. + 3.1, 110.);
      float peb2 = smoothstep(.3, .15, pw2.x);
      float soil = clamp(.36 + (grain-.5)*.35 - crack*.22 + peb*(.25 + pebH*.3) + peb2*.12, 0., 1.);
      float rip = sin((uv.x*36. + pfbm(uv*6.,6.,3)*2.5)*6.2831853)*.5+.5;
      float sand = clamp(.5 + (pfbm(uv*160.,160.,2))*.3 + (rip-.5)*.2 + peb2*.05, 0., 1.);
      float snow = clamp(.62 + pfbm(uv*12.,12.,5)*.3 + (rip-.5)*.04, 0., 1.);
      gl_FragColor = vec4(grass, soil, sand, snow);
    }`);
  const groundN = bakeNormals(renderer, ground, [S, S], 5.0, 3.5, 'g', 'b');

  // ocean wave normal map (tileable sums of integer-wavevector waves)
  const water = bake(renderer, [512, 512], /* glsl */`
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv; vec2 g = vec2(0.);
      for(int i=0;i<24;i++){
        float fi = float(i);
        vec2 k = floor((hash22(vec2(fi, 3.7))*2.-1.) * (3. + fi*1.3));
        if(k.x==0. && k.y==0.) k = vec2(1.,2.);
        float amp = 1. / (1. + length(k)*.9);
        float ph = hash12(vec2(fi, 9.1))*6.2831853;
        float a = 6.2831853*dot(k, uv) + ph;
        g += amp * cos(a) * k;
      }
      g += vec2(pfbm(uv*32.,32.,3), pfbm(uv*32.+5.,32.,3))*1.5;
      vec3 n = normalize(vec3(-g*0.06, 1.));
      gl_FragColor = vec4(n.xy*.5+.5, 0., 1.);
    }`);

  // bark: r = luminance, g = height (for normal), stretched vertically
  const bark = bake(renderer, [512, 512], /* glsl */`
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      float f = pfbm(vec2(uv.x*10., uv.y*2.), 10., 6);
      vec2 w = pworley(vec2(uv.x*9., uv.y*3.) + f*.3, 9.);
      float ridges = smoothstep(0.0, .25, w.y-w.x);
      float h = ridges*.7 + f*.3;
      float lum = .35 + ridges*.35 + f*.2;
      gl_FragColor = vec4(lum, h, 0., 1.);
    }`);
  const barkN = bake(renderer, [512, 512], /* glsl */`
    uniform sampler2D src; varying vec2 vUv;
    float hh(vec2 uv){ return texture2D(src, uv).g; }
    void main(){
      vec2 e = vec2(1./512.);
      vec3 n = normalize(vec3((hh(vUv-vec2(e.x,0.)) - hh(vUv+vec2(e.x,0.)))*7., (hh(vUv-vec2(0.,e.y)) - hh(vUv+vec2(0.,e.y)))*7., 1.));
      gl_FragColor = vec4(n*.5+.5, 1.);
    }`, { src: { value: bark.texture } });

  for (const t of [rock, rockN, ground, groundN, water, bark, barkN]) {
    t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping;
  }
  return {
    rock: rock.texture, rockN: rockN.texture, ground: ground.texture, groundN: groundN.texture,
    waterN: water.texture, bark: bark.texture, barkN: barkN.texture,
  };
}

// 3D tileable noise volume: r = perlin-worley (cloud base), g = worley fbm (erosion),
// b = low-frequency perlin (coverage), a = perlin fbm (macro variation)
export function bakeNoiseVolume(renderer, size = 128) {
  const rt = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false });
  rt.texture.format = THREE.RGBAFormat;
  rt.texture.type = THREE.UnsignedByteType;
  rt.texture.minFilter = THREE.LinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping;
  rt.texture.generateMipmaps = false;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: NOISE_GLSL + /* glsl */`
      uniform float uZ; varying vec2 vUv;
      void main(){
        vec3 p = vec3(vUv, uZ);
        float perlin = pfbm3(p*4., 4., 6)*.5+.5;
        float w1 = 1. - pworley3(p*6., 6.);
        float w2 = 1. - pworley3(p*12., 12.);
        float w3 = 1. - pworley3(p*24., 24.);
        float wfbm = w1*.625 + w2*.25 + w3*.125;
        float pw = clamp((perlin - (1.-wfbm)*.55) / (1. - (1.-wfbm)*.55 + .0001), 0., 1.);
        float wd = (1.-pworley3(p*10.,10.))*.6 + (1.-pworley3(p*20.,20.))*.3 + (1.-pworley3(p*40.,40.))*.1;
        float low = pfbm3(p*2., 2., 3)*.5+.5;
        float mac = pfbm3(p*8., 8., 5)*.5+.5;
        gl_FragColor = vec4(pw, wd, low, mac);
      }`,
    uniforms: { uZ: { value: 0 } },
    depthTest: false, depthWrite: false,
  });
  const quad = makeQuad(mat);
  const cam = new THREE.Camera();
  const prev = renderer.getRenderTarget();
  for (let z = 0; z < size; z++) {
    mat.uniforms.uZ.value = (z + 0.5) / size;
    renderer.setRenderTarget(rt, z);
    renderer.render(quad, cam);
  }
  renderer.setRenderTarget(prev);
  mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

// ---------- foliage cards drawn on a 2D canvas (need alpha) ----------
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// near-white leaf colours; the planet's foliage tint is multiplied in the shader
function lcol(l, hue, a = 1) {
  const r = Math.min(255, l * (0.86 + hue * 0.3) * 255), g = Math.min(255, l * 255), b = Math.min(255, l * (0.74 - hue * 0.18) * 255);
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

function leaf(g, x, y, len, wid, ang, tone, hue = 0) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.strokeStyle = 'rgba(70,58,38,0.9)'; g.lineWidth = Math.max(1, wid * 0.1);
  g.beginPath(); g.moveTo(-len * 0.16, 0); g.lineTo(0, 0); g.stroke();
  const grd = g.createLinearGradient(0, 0, len, 0);
  grd.addColorStop(0, lcol(tone * 0.72, hue)); grd.addColorStop(0.55, lcol(tone, hue)); grd.addColorStop(1, lcol(tone * 1.06, hue + 0.05));
  g.fillStyle = grd;
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.22, -wid * 1.08, len * 0.68, -wid * 0.86, len, 0);
  g.bezierCurveTo(len * 0.68, wid * 0.86, len * 0.22, wid * 1.08, 0, 0);
  g.fill();
  // one half folded away from the light
  g.fillStyle = 'rgba(0,0,0,0.13)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.bezierCurveTo(len * 0.68, wid * 0.86, len * 0.22, wid * 1.08, 0, 0); g.fill();
  // midrib and veins
  g.strokeStyle = lcol(Math.min(1, tone * 1.25), hue, 0.45); g.lineWidth = Math.max(0.8, wid * 0.07);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.93, 0); g.stroke();
  g.lineWidth = Math.max(0.5, wid * 0.035);
  for (let i = 1; i < 6; i++) {
    const t = i / 6.5, w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * wid * 0.8;
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(len * t, 0); g.quadraticCurveTo(len * (t + 0.07), sd * w * 0.5, len * (t + 0.16), sd * w * 0.85); g.stroke(); }
  }
  // edge darkening
  g.strokeStyle = lcol(tone * 0.6, hue, 0.35); g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.22, -wid * 1.08, len * 0.68, -wid * 0.86, len, 0);
  g.bezierCurveTo(len * 0.68, wid * 0.86, len * 0.22, wid * 1.08, 0, 0); g.stroke();
  g.restore();
}

function twig(g, pts, w0, w1) {
  for (let i = 0; i < pts.length - 1; i++) {
    const t = i / (pts.length - 1);
    g.strokeStyle = `rgb(${78 - t * 10 | 0},${64 - t * 6 | 0},${46 | 0})`;
    g.lineWidth = w0 + (w1 - w0) * t;
    g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke();
  }
}

export function makeFoliageTextures() {
  // Broadleaf spray: twigs carrying overlapping leaves, darker in the back layers
  const broad = canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(7);
    g.lineCap = 'round';
    const sprays = [];
    for (let s = 0; s < 7; s++) {
      const a0 = -Math.PI / 2 + (s - 3) * 0.36 + (r() - 0.5) * 0.2;
      const pts = [[w / 2 + (r() - 0.5) * 40, h * 0.99]];
      let x = pts[0][0], y = pts[0][1], a = a0;
      const L = h * (0.62 + r() * 0.3);
      for (let i = 0; i < 9; i++) { a += (r() - 0.5) * 0.25; x += Math.cos(a) * L / 9; y += Math.sin(a) * L / 9; pts.push([x, y]); }
      sprays.push(pts);
    }
    for (const layer of [0, 1, 2]) {
      if (layer === 0) for (const pts of sprays) twig(g, pts, 7, 2);
      for (const pts of sprays) {
        for (let i = 2; i < pts.length; i++) {
          if (r() < 0.25 + layer * 0.1) continue;
          const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
          const along = Math.atan2(y1 - y0, x1 - x0);
          for (const sd of [-1, 1]) {
            if (r() < 0.2) continue;
            const t = r();
            const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
            const len = 70 + r() * 55, wid = 22 + r() * 14;
            const tone = [0.5, 0.68, 0.86][layer] + r() * 0.14;
            leaf(g, x, y, len, wid, along + sd * (0.55 + r() * 0.5), tone, (r() - 0.4) * 0.6);
          }
        }
        const [xe, ye] = pts[pts.length - 1];
        leaf(g, xe, ye, 80 + r() * 30, 26, Math.atan2(ye - pts[pts.length - 2][1], xe - pts[pts.length - 2][0]), 0.8 + layer * 0.08, (r() - 0.4) * 0.5);
      }
    }
  });
  // Conifer branch: a twig along x with feathered side shoots densely covered in needles
  const conifer = canvasTex(1024, 512, (g, w, h) => {
    const r = rng(11);
    g.lineCap = 'round';
    const cy = h / 2;
    const shoots = [];
    for (let i = 0; i < 26; i++) {
      const t = 0.04 + i / 27 * 0.9;
      for (const sd of [-1, 1]) {
        const x0 = t * w * 0.96, len = h * (0.42 - t * 0.25) * (0.8 + r() * 0.35);
        const a = sd * (0.75 + r() * 0.25);
        shoots.push({ x0, y0: cy + sd * 2, x1: x0 + Math.cos(a) * len * 0.8 + len * 0.25, y1: cy + Math.sin(a) * len, t });
      }
    }
    // needles in three depth passes, back ones darker
    for (const layer of [0, 1, 2]) {
      if (layer === 0) { twig(g, [[0, cy], [w * 0.5, cy - 3], [w * 0.97, cy]], 9, 3); for (const s of shoots) twig(g, [[s.x0, s.y0], [s.x1, s.y1]], 3, 1.2); }
      for (const s of shoots) {
        const n = 34;
        for (let k = 0; k < n; k++) {
          if (r() < 0.35) continue;
          const u = k / n;
          const x = s.x0 + (s.x1 - s.x0) * u, y = s.y0 + (s.y1 - s.y0) * u;
          const along = Math.atan2(s.y1 - s.y0, s.x1 - s.x0);
          for (const sd of [-1, 1]) {
            const a = along + sd * (0.7 + r() * 0.5);
            const L = 16 + r() * 14;
            const tone = [0.42, 0.6, 0.8][layer] + r() * 0.15 + u * 0.1;
            g.strokeStyle = lcol(tone, (r() - 0.5) * 0.3 + u * 0.25);
            g.lineWidth = 2.2 + r() * 1.2;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
          }
        }
      }
    }
  });
  // palm frond: rachis runs along v (canvas y), leaflets across u
  const palm = canvasTex(256, 1024, (g, w, h) => {
    const r = rng(5);
    g.lineCap = 'round';
    for (let i = 0; i < 120; i++) {
      const t = i / 120, y = h - t * h;
      for (const s of [-1, 1]) {
        const len = w * 0.5 * Math.sin(Math.PI * (0.12 + t * 0.88)) * (0.85 + r() * 0.3);
        g.save(); g.translate(w / 2, y); g.rotate(s > 0 ? -0.45 - r() * 0.3 : Math.PI + 0.45 + r() * 0.3);
        const tone = 0.55 + r() * 0.35;
        const grd = g.createLinearGradient(0, 0, len, 0);
        grd.addColorStop(0, lcol(tone * 0.7, 0.1)); grd.addColorStop(1, lcol(tone, 0.25 + r() * 0.3));
        g.fillStyle = grd;
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -5, len, 0); g.quadraticCurveTo(len * 0.5, 5, 0, 0); g.fill();
        g.restore();
      }
    }
    g.strokeStyle = 'rgb(120,108,70)'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke();
  });
  const fern = canvasTex(512, 512, (g, w, h) => {
    const r = rng(3);
    g.lineCap = 'round';
    g.save(); g.translate(w / 2, h * 0.98);
    g.strokeStyle = 'rgb(96,112,64)'; g.lineWidth = 4;
    const L = h * 0.95;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(8, -L * 0.5, 0, -L); g.stroke();
    for (let i = 2; i < 34; i++) {
      const t = i / 34, y = -t * L, ll = Math.sin(Math.PI * Math.min(1, t * 1.1)) * 120 + 8;
      for (const s of [-1, 1]) {
        g.save(); g.translate(0, y); g.rotate(s > 0 ? -0.35 : Math.PI + 0.35);
        for (let k = 1; k < 9; k++) { const u = k / 9; leaf(g, ll * u, 0, ll * (0.28 - u * 0.12) + 6, 5, s > 0 ? -1.1 : 1.1, 0.55 + r() * 0.35 + u * 0.1, r() * 0.2); }
        g.strokeStyle = 'rgb(96,112,64)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(ll, 0); g.stroke();
        g.restore();
      }
    }
    g.restore();
  });
  const flower = canvasTex(256, 256, (g, w, h) => {
    const r = rng(17);
    for (let i = 0; i < 9; i++) {
      const x = 30 + r() * (w - 60), y = 40 + r() * (h - 80);
      g.strokeStyle = 'rgb(80,110,60)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 20, h); g.stroke();
      for (let p = 0; p < 6; p++) {
        g.save(); g.translate(x, y); g.rotate(p / 6 * Math.PI * 2);
        g.fillStyle = 'rgb(255,255,255)';
        g.beginPath(); g.ellipse(8, 0, 9, 4.5, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
      g.fillStyle = 'rgb(240,200,80)'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
  });
  const alien = canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(23);
    for (let i = 0; i < 420; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * w * 0.43;
      const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
      const rad = 10 + r() * 26;
      const tone = 0.55 + (i / 420) * 0.4;
      const grd = g.createRadialGradient(x - rad * 0.35, y - rad * 0.35, rad * 0.08, x, y, rad);
      grd.addColorStop(0, lcol(Math.min(1, tone * 1.2), 0)); grd.addColorStop(0.65, lcol(tone * 0.82, 0.1)); grd.addColorStop(1, lcol(tone * 0.5, 0.2));
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
  });
  return { broad, conifer, palm, fern, flower, alien };
}

// Hull panel detail: r = panel groove mask, g = grime, b = rivets, a = panel tint variation
export function bakePanelTextures(renderer) {
  const S = 1024;
  const panel = bake(renderer, [S, S], /* glsl */`
    varying vec2 vUv;
    float lineMask(float e, float w){ return 1. - smoothstep(w*.5, w, e); }
    void main(){
      vec2 uv = vUv*8.;
      vec2 c = mod(floor(uv), 8.), f = fract(uv);
      float h = hash12(c + .5), h2 = hash12(c + 17.3), h3 = hash12(c + 3.1);
      float w = .018;
      float e = min(min(f.x, 1.-f.x), min(f.y, 1.-f.y));
      float line = lineMask(e, w);
      vec2 cell = vec2(0.);
      if(h > .35){ float sx = h > .7 ? .5 : .32; line = max(line, lineMask(abs(f.x - sx), w)); cell.x = step(sx, f.x); }
      if(h2 > .45){ float sy = h2 > .8 ? .66 : .5; line = max(line, lineMask(abs(f.y - sy), w)); cell.y = step(sy, f.y); }
      // small hatch on some panels
      float hatch = 0.;
      if(h3 > .82){ vec2 q = abs(f - vec2(.25,.7)); float b = max(q.x, q.y*1.6); hatch = lineMask(abs(b - .1), w*.8); }
      line = max(line, hatch);
      // rivet rows just inside each groove
      float riv = 0.;
      vec2 rq = fract(uv*24.) - .5;
      float near = smoothstep(.07, .035, e) * step(.02, e);
      riv = smoothstep(.22, .12, length(rq)) * near;
      float grime = pfbm(vUv*6., 6., 6)*.5 + .5;
      grime = smoothstep(.45, .9, grime + line*.25);
      float tint = hash12(c + cell*3. + 9.);
      gl_FragColor = vec4(line, grime, riv, tint);
    }`);
  const panelN = bake(renderer, [S, S], /* glsl */`
    uniform sampler2D src; varying vec2 vUv;
    float hh(vec2 uv){ vec4 t = texture2D(src, uv); return -t.r*.6 + t.b*.35; }
    void main(){
      vec2 e = vec2(1./1024.);
      vec3 n = normalize(vec3((hh(vUv-vec2(e.x,0.)) - hh(vUv+vec2(e.x,0.)))*10., (hh(vUv-vec2(0.,e.y)) - hh(vUv+vec2(0.,e.y)))*10., 1.));
      gl_FragColor = vec4(n.xy*.5+.5, 0., 1.);
    }`, { src: { value: panel.texture } });
  for (const t of [panel, panelN]) t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping;
  return { panel: panel.texture, panelN: panelN.texture };
}

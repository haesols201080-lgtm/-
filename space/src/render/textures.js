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

  // ground: r = grass/vegetated soil, g = soil/pebbles, b = sand, a = snow  (luminance/height)
  const ground = bake(renderer, [S, S], /* glsl */`
    varying vec2 vUv;
    void main(){
      vec2 uv = vUv;
      float clump = pfbm(uv*8., 8., 4)*.5+.5;
      float blades = pfbm(uv*vec2(96.,96.), 96., 3)*.5+.5;
      float grass = clamp(.45 + (blades-.5)*.7 + (clump-.5)*.45, 0., 1.);
      vec2 w = pworley(uv*28., 28.);
      float peb = smoothstep(.55, .1, w.x);
      float soil = clamp(.45 + peb*.35 + (pfbm(uv*48.,48.,4))*.35 - smoothstep(0.,.05,w.y-w.x)*.0, 0., 1.);
      float rip = sin((uv.x*36. + pfbm(uv*6.,6.,3)*2.5)*6.2831853)*.5+.5;
      float sand = clamp(.5 + (pfbm(uv*160.,160.,2))*.35 + (rip-.5)*.18, 0., 1.);
      float snow = clamp(.6 + pfbm(uv*12.,12.,5)*.35 + (rip-.5)*.05, 0., 1.);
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

function leaf(g, x, y, len, wid, ang, shade) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.45, -wid, len, 0);
  g.quadraticCurveTo(len * 0.45, wid, 0, 0);
  const l = Math.round(150 + shade * 90);
  g.fillStyle = `rgb(${l * 0.86 | 0},${l | 0},${l * 0.78 | 0})`;
  g.fill();
  g.strokeStyle = `rgba(40,40,30,0.35)`; g.lineWidth = Math.max(1, wid * 0.12);
  g.beginPath(); g.moveTo(len * 0.05, 0); g.lineTo(len * 0.9, 0); g.stroke();
  g.restore();
}

export function makeFoliageTextures() {
  // Broadleaf cluster (white-ish leaves, tinted per planet in the shader)
  const broad = canvasTex(512, 512, (g, w, h) => {
    const r = rng(7);
    g.strokeStyle = 'rgba(70,55,40,0.9)';
    for (let i = 0; i < 6; i++) { g.lineWidth = 5 - i * 0.6; g.beginPath(); g.moveTo(w / 2, h); g.quadraticCurveTo(w * (0.2 + r() * 0.6), h * 0.6, w * (0.1 + r() * 0.8), h * (0.1 + r() * 0.5)); g.stroke(); }
    for (let i = 0; i < 230; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * w * 0.44;
      const x = w / 2 + Math.cos(a) * d, y = h * 0.48 + Math.sin(a) * d * 0.95;
      leaf(g, x, y, 34 + r() * 30, 10 + r() * 7, r() * Math.PI * 2, r());
    }
  });
  const conifer = canvasTex(512, 256, (g, w, h) => {
    const r = rng(11);
    g.strokeStyle = 'rgb(80,64,48)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w * 0.97, h / 2); g.stroke();
    for (let i = 0; i < 900; i++) {
      const t = r();
      const x = t * w * 0.95, side = r() < 0.5 ? -1 : 1;
      const len = (1 - t * 0.7) * h * (0.25 + r() * 0.22);
      const l = 140 + r() * 100 | 0;
      g.strokeStyle = `rgb(${l * 0.82 | 0},${l},${l * 0.8 | 0})`;
      g.lineWidth = 1.6 + r() * 1.4;
      g.beginPath(); g.moveTo(x, h / 2 + side * 2); g.lineTo(x + len * 0.55, h / 2 + side * len); g.stroke();
    }
  });
  const palm = canvasTex(512, 128, (g, w, h) => {
    const r = rng(5);
    g.strokeStyle = 'rgb(110,100,70)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, h / 2); g.quadraticCurveTo(w * 0.5, h * 0.42, w, h / 2); g.stroke();
    for (let i = 0; i < 70; i++) {
      const t = i / 70, x = t * w;
      for (const s of [-1, 1]) {
        const len = h * 0.48 * Math.sin(Math.PI * (0.15 + t * 0.85)) * (0.85 + r() * 0.3);
        g.save(); g.translate(x, h / 2); g.rotate(s * (0.9 + r() * 0.3));
        const l = 150 + r() * 80 | 0;
        g.fillStyle = `rgb(${l * 0.85 | 0},${l},${l * 0.72 | 0})`;
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -4, len, 0); g.quadraticCurveTo(len * 0.5, 4, 0, 0); g.fill();
        g.restore();
      }
    }
  });
  const fern = canvasTex(256, 256, (g, w, h) => {
    const r = rng(3);
    for (let f = 0; f < 7; f++) {
      const ang = -Math.PI / 2 + (f - 3) * 0.33;
      g.save(); g.translate(w / 2, h); g.rotate(ang + Math.PI / 2);
      g.strokeStyle = 'rgb(90,110,60)'; g.lineWidth = 2;
      const L = h * (0.7 + r() * 0.25);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.stroke();
      for (let i = 1; i < 22; i++) {
        const t = i / 22, y = -t * L, ll = (1 - t) * 26 + 4;
        for (const s of [-1, 1]) leaf(g, 0, y, ll, 4, s > 0 ? -0.5 : Math.PI + 0.5, r() * 0.7 + 0.3);
      }
      g.restore();
    }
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
  const alien = canvasTex(512, 512, (g, w, h) => {
    const r = rng(23);
    for (let i = 0; i < 160; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * w * 0.42;
      const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
      const rad = 6 + r() * 16;
      const grd = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.7, 'rgba(190,190,190,1)'); grd.addColorStop(1, 'rgba(120,120,120,1)');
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

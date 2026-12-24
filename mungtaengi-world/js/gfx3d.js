'use strict';
// =====================================================================
//  뭉탱이 월드 3D 그래픽 엔진
//  사진 재질(땅·나무·돌·기와…) · 하늘/구름 · 바다 · 풀밭 · 환경광 · 후처리(SSAO·블룸·색보정)
//  재질 사진: ambientCG (CC0)
// =====================================================================
const GFX = (() => {
  // 땅 재질 층 (tex/ground_*.jpg 의 칸 순서)
  const GL = { grass: 0, forest: 1, dirt: 2, sand: 3, snow: 4, rock: 5, mud: 6, asphalt: 7, plaza: 8, paver: 9, plank: 10, concrete: 11 };
  const G_MEAN = [[0.1252, 0.1596, 0.0336], [0.3241, 0.299, 0.1062], [0.2019, 0.1432, 0.0848], [0.4596, 0.3165, 0.1713], [0.7352, 0.8597, 0.9726], [0.08, 0.0918, 0.1055],
    [0.1909, 0.1281, 0.0677], [0.1928, 0.1928, 0.1927], [0.3604, 0.3361, 0.2772], [0.2067, 0.1702, 0.1149], [0.101, 0.0789, 0.0613], [0.4817, 0.4817, 0.4817]];
  //            한 장 크기(m), 노멀 세기, 거칠기 배율, 지역 색을 얼마나 따를지
  const G_PAR = [[2.6, 0.9, 1.0, 1.0], [3.2, 1.0, 1.0, 0.75], [3.0, 1.0, 1.0, 0.12], [3.4, 0.8, 1.0, 0.85], [4.2, 0.8, 0.85, 0.8], [4.4, 1.3, 1.0, 0.3],
    [3.2, 1.1, 0.7, 0.35], [3.0, 0.7, 1.0, 0.0], [4.2, 1.1, 0.95, 0.0], [2.6, 1.0, 1.0, 0.0], [2.6, 1.0, 0.95, 0.0], [3.6, 0.6, 1.0, 0.0]];
  const G_COL = ['#7fa858', '#6a6a3a', '#937650', '#cdb383', '#c6d0db', '#8d8a84', '#57482f', '#505157', '#cbbca2', '#87827b', '#96704a', '#8f959a'];
  // 물체 재질: 칸(-1 은 매끈), 한 장 크기(m), 색 얼룩 세기, 노멀 세기, 거칠기 [낮음, 높음], 금속
  const MATS = {
    none: { id: 0 },
    plaster: { layer: 0, tile: 2.6, a: 0.75, n: 0.8, r: [0.75, 1.0] },
    planks: { layer: 1, tile: 2.0, a: 0.95, n: 1.1, r: [0.6, 1.0], grain: 1 },
    wood: { layer: 2, tile: 1.1, a: 0.85, n: 0.7, r: [0.5, 0.95], grain: 1 },
    stone: { layer: 3, tile: 2.6, a: 1.0, n: 1.2, r: [0.7, 1.0] },
    tile: { layer: 4, tile: 2.2, a: 0.95, n: 1.3, r: [0.55, 1.0] },
    concrete: { layer: 5, tile: 3.2, a: 0.9, n: 0.7, r: [0.7, 1.0] },
    bark: { layer: 6, tile: 1.3, a: 1.0, n: 1.4, r: [0.8, 1.0], grain: 1 },
    rock: { layer: 7, tile: 2.6, a: 0.95, n: 1.3, r: [0.7, 1.0] },
    fabric: { layer: 8, tile: 0.55, a: 0.55, n: 0.7, r: [0.85, 1.0] },
    metal: { layer: 9, tile: 1.6, a: 0.24, n: 0.28, r: [0.35, 0.75] },
    brick: { layer: 10, tile: 2.0, a: 1.0, n: 1.2, r: [0.75, 1.0] },
    slate: { layer: 11, tile: 2.2, a: 0.95, n: 1.3, r: [0.55, 0.95] },
    skin: { layer: 0, tile: 0.9, a: 0.12, n: 0.12, r: [0.5, 0.62] },
    thatch: { layer: 12, tile: 1.7, a: 1.0, n: 1.5, r: [0.85, 1.0] },
    moss: { layer: 13, tile: 1.4, a: 0.95, n: 1.3, r: [0.9, 1.0] },
    vein: { layer: 14, tile: 2.4, a: 0.8, n: 1.0, r: [0.45, 0.9] },
    hair: { layer: 15, tile: 1.2, a: 1.0, n: 1.2, r: [0.6, 0.9], grain: 1 },
  };
  Object.values(MATS).forEach((m, i) => { m.id = i; });
  const LEAF_MEAN = [[0.1598, 0.2779, 0.0523], [0.2364, 0.3629, 0.0725], [0.0616, 0.1484, 0.0347], [0.196, 0.3562, 0.0274]];

  const T = { ground: null, groundN: null, obj: null, objN: null, leaf: null, noise: null };
  const U = {
    tGA: { value: null }, tGN: { value: null }, tOA: { value: null }, tON: { value: null }, tNoise: { value: null }, tLeaf: { value: null },
    uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uPl: { value: new THREE.Vector4(0, 0, 0, 1) }, uWind: { value: 1 },
  };
  const urlQ = (() => { try { const m = /[?&]q=(\d)/.exec(location.search); return m ? +m[1] : null; } catch (_) { return null; } })();
  let mobile = false, level = 3, locked = urlQ != null;

  // ---------- 사진 불러오기 ----------
  const loadImg = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => { console.warn('texture', src); res(null); }; im.src = src; });
  function pixels(im, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h);
    try { return g.getImageData(0, 0, w, h).data; } catch (_) { return null; }
  }
  // 바둑판으로 모은 그림 → 층층이 쌓인 텍스처 (칸 경계가 번지지 않고 반복됨)
  function toArray(im, n, S, o = {}) {
    const cols = 4, rows = Math.ceil(n / cols);
    const px = im && pixels(im, S * cols, S * rows), al = o.alpha && pixels(o.alpha, S * cols, S * rows);
    const out = new Uint8Array(S * S * n * 4).fill(255);
    for (let l = 0; l < n; l++) {
      const ox = (l % cols) * S, oy = ((l / cols) | 0) * S;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const s = ((oy + y) * S * cols + ox + x) * 4, d = (l * S * S + y * S + x) * 4;
        if (px) { out[d] = px[s]; out[d + 1] = px[s + 1]; out[d + 2] = px[s + 2]; } else { const f = o.flat || [188, 188, 188]; out[d] = f[0]; out[d + 1] = f[1]; out[d + 2] = f[2]; }
        out[d + 3] = al ? al[s] : 255;
      }
    }
    const t = new THREE.DataArrayTexture(out, S, S, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (o.srgb) t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = mobile ? 2 : 8; t.needsUpdate = true;
    return t;
  }
  // 이어 붙는 노이즈 (r,g: 다른 무늬 두 개, b: 잔무늬, a: 물결 높이)
  function makeNoise() {
    const S = 256, out = new Uint8Array(S * S * 4);
    const h = (x, y, s) => { let v = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; v = Math.imul(v ^ (v >>> 13), 1274126177); return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };
    const vn = (x, y, p, s) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = q => ((q % p) + p) % p;
      const a = h(w(xi), w(yi), s), b = h(w(xi + 1), w(yi), s), c = h(w(xi), w(yi + 1), s), d = h(w(xi + 1), w(yi + 1), s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    const fb = (x, y, p, s, o) => { let t = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { t += a * vn(x * p, y * p, p, s + i); n += a; a *= 0.5; p *= 2; } return t / n; };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, o = (y * S + x) * 4;
      out[o] = 255 * Math.min(1, Math.max(0, (fb(u, v, 4, 3, 6) - 0.5) * 1.7 + 0.5));
      out[o + 1] = 255 * Math.min(1, Math.max(0, (fb(u, v, 5, 31, 6) - 0.5) * 1.7 + 0.5));
      out[o + 2] = 255 * vn(u * 64, v * 64, 64, 77);
      const r = 1 - Math.abs(2 * fb(u, v, 6, 61, 4) - 1); out[o + 3] = 255 * Math.min(1, r * r);
    }
    const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }
  async function load(isMobile, prog) {
    mobile = !!isMobile; if (locked) level = urlQ; else level = mobile ? 1 : 3;
    const S = mobile ? 256 : 512; let n = 0;
    const L = s => loadImg('tex/' + s).then(im => { if (prog) prog(++n / 6); return im; });
    const [ga, gn, gh, oa, on, lf] = await Promise.all([L('ground_a.jpg'), L('ground_n.jpg'), L('ground_h.jpg'), L('obj_a.jpg'), L('obj_n.jpg'), L('leaf.webp')]);
    T.ground = toArray(ga, 12, S, { srgb: true, alpha: gh }); T.groundN = toArray(gn, 12, S, { flat: [128, 128, 230] });
    T.obj = toArray(oa, 16, S, { srgb: true, flat: [170, 170, 170] }); T.objN = toArray(on, 16, S, { flat: [128, 128, 210] });
    if (lf) {
      const c = document.createElement('canvas'); c.width = c.height = lf.width;
      const t = new THREE.Texture(lf); t.encoding = THREE.sRGBEncoding; t.premultiplyAlpha = false; t.anisotropy = 4; t.needsUpdate = true; T.leaf = t;
    } else { const t = new THREE.DataTexture(new Uint8Array([120, 170, 80, 255]), 1, 1); t.needsUpdate = true; T.leaf = t; }
    T.noise = makeNoise(); moonTex();
    U.tGA.value = T.ground; U.tGN.value = T.groundN; U.tOA.value = T.obj; U.tON.value = T.objN; U.tNoise.value = T.noise; U.tLeaf.value = T.leaf;
  }

  // ---------- 물체 재질: 꼭짓점마다 (u, v, 재질번호) 를 받아 사진 무늬를 곱함 ----------
  const OP = Object.values(MATS).map(m => m.layer == null ? [0, 0, 0, 0] : [m.a, m.n, m.r[0], m.r[1]]);
  const OLAYER = Object.values(MATS).map(m => m.layer == null ? 0 : m.layer);
  const vec = (a) => a.map(v => (+v).toFixed(4)).join(',');
  const DET_V = 'attribute vec3 duv;\nvarying vec3 vDuv;\n';
  const DET_F = `precision highp sampler2DArray;\nuniform sampler2DArray tOA;\nuniform sampler2DArray tON;\nvarying vec3 vDuv;\n
    const vec4 OP[${OP.length}] = vec4[${OP.length}](${OP.map(p => `vec4(${vec(p)})`).join(',')});
    const float OL[${OP.length}] = float[${OP.length}](${OLAYER.map(v => v.toFixed(1)).join(',')});
    vec4 gOP; vec3 gON; float gOK;\n`;
  const BUMP = `
    vec3 bumpN(vec3 N, vec3 vp, vec2 uv, vec2 nxy, float face){
      vec3 q0 = dFdx(vp), q1 = dFdy(vp); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
      vec3 a = cross(q1, N), b = cross(N, q0);
      vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
      float d = max(dot(T, T), dot(B, B)); float sc = d == 0.0 ? 0.0 : inversesqrt(d) * face;
      return normalize(T * (nxy.x * sc) + B * (nxy.y * sc) + N);
    }\n`;
  function detail(sh) {
    sh.uniforms.tOA = U.tOA; sh.uniforms.tON = U.tON;
    sh.vertexShader = DET_V + sh.vertexShader.replace('#include <begin_vertex>', 'vDuv = duv;\n#include <begin_vertex>');
    sh.fragmentShader = DET_F + BUMP + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { int mi = int(vDuv.z + 0.5); gOK = mi > 0 ? 1.0 : 0.0; gOP = OP[mi]; float ly = OL[mi];
          vec3 dt = texture(tOA, vec3(vDuv.xy, ly)).rgb * 2.5; gON = texture(tON, vec3(vDuv.xy, ly)).xyz;
          diffuseColor.rgb *= mix(vec3(1.0), dt, gOP.x * gOK); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, mix(gOP.z, gOP.w, gON.z), gOK);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gOK > 0.5) normal = bumpN(normal, -vViewPosition, vDuv.xy, (gON.xy * 2.0 - 1.0) * vec2(1.0, -1.0) * gOP.y, gl_FrontFacing ? 1.0 : -1.0);`);
  }

  // ---------- 땅 ----------
  function terrainMat(tex, city) {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    const cols = G_COL.map(h => { const c = new THREE.Color(h); return `vec3(${vec([c.r, c.g, c.b])})`; }).join(',');
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { tGA: U.tGA, tGN: U.tGN, tNoise: U.tNoise, uTime: U.uTime, tS0: { value: tex.s[0] }, tS1: { value: tex.s[1] }, tS2: { value: tex.s[2] }, tTint: { value: tex.tint } });
      sh.vertexShader = 'varying vec3 vWp;\nvarying vec3 vWn;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = position; vWn = normal;');
      sh.fragmentShader = `precision highp sampler2DArray;
        uniform sampler2DArray tGA; uniform sampler2DArray tGN; uniform sampler2D tS0; uniform sampler2D tS1; uniform sampler2D tS2; uniform sampler2D tTint; uniform sampler2D tNoise; uniform float uTime;
        varying vec3 vWp; varying vec3 vWn;
        const vec3 GM[12] = vec3[12](${G_MEAN.map(a => `vec3(${vec(a)})`).join(',')});
        const vec4 GP[12] = vec4[12](${G_PAR.map(a => `vec4(${vec(a)})`).join(',')});
        const vec3 GC[12] = vec3[12](${cols});
        vec3 gN; float gR;
        // 한 층의 색(rgb)·높이(a)·노멀·거칠기
        void layerAt(int l, vec3 p, vec3 wn, vec2 dx, vec2 dy, float far, vec3 tint, float mac, out vec4 alb, out vec3 nr){
          float L = float(l), k = 1.0 / GP[l].x; vec2 uv = p.xz * k;
          alb = textureGrad(tGA, vec3(uv, L), dx * k, dy * k); nr = textureGrad(tGN, vec3(uv, L), dx * k, dy * k).xyz;
          bool nat = l < 7;
          #if GQ > 0
          if (nat) { // 멀리서 바둑판 무늬가 안 보이게 큰 무늬를 섞음
            vec2 u2 = mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.23 + 0.37;
            vec4 b = textureGrad(tGA, vec3(u2, L), dx * k * 0.23, dy * k * 0.23);
            alb = mix(alb, b, 0.18 + 0.5 * far);
          }
          if (l == 5 && wn.y < 0.86) { // 비탈 바위: 옆에서 비춘 무늬
            vec3 w = pow(abs(wn), vec3(4.0)); w /= w.x + w.y + w.z;
            vec2 ux = vec2(p.z, -p.y) * k, uz = vec2(p.x, -p.y) * k;
            vec4 ax = texture(tGA, vec3(ux, L)), az = texture(tGA, vec3(uz, L));
            alb = alb * w.y + ax * w.x + az * w.z;
            nr = nr * w.y + texture(tGN, vec3(ux, L)).xyz * w.x + texture(tGN, vec3(uz, L)).xyz * w.z;
          }
          #endif
          vec3 base = mix(GC[l], tint, GP[l].w);
          if (l == 1) base = mix(base, vec3(0.13, 0.09, 0.045), 0.35);
          alb.rgb = alb.rgb / GM[l] * base * mix(1.0, mac, nat ? 1.0 : 0.45);
          nr.xy = (nr.xy * 2.0 - 1.0) * GP[l].y; nr.z = clamp(1.0 - (1.0 - nr.z * GP[l].z) * (l == 6 ? 0.8 : l == 4 ? 0.5 : l < 7 ? 0.2 : 0.55), 0.25, 1.0); // 풀·흙은 번들거리지 않게
        }\n` + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 wn = normalize(vWn); vec2 dx = dFdx(vWp.xz), dy = dFdy(vWp.xz);
          vec4 n0 = texture2D(tNoise, vWp.xz * 0.043), n1 = texture2D(tNoise, vWp.xz * 0.0091 + 0.3);
          vec2 suv = (vWp.xz + ${tex.half.toFixed(1)}) / ${(tex.half * 2).toFixed(1)};
          vec4 p1 = texture2D(tS1, suv), p2 = texture2D(tS2, suv);
          float paved = clamp(p1.a + p2.r + p2.g + p2.a, 0.0, 1.0);
          vec2 wuv = suv + (vec2(n0.r, n0.g) - 0.5) * (1.0 - paved) * 2.6 / ${(tex.half * 2).toFixed(1)};
          vec4 s0 = texture2D(tS0, wuv), s1 = texture2D(tS1, wuv), s2 = texture2D(tS2, wuv);
          float w[12] = float[12](s0.r, s0.g, s0.b, s0.a, s1.r, s1.g, s1.b, s1.a, s2.r, s2.g, s2.b, s2.a);
          int a = 0, b = 0; float wa = -1.0, wb = -1.0;
          for (int i = 0; i < 12; i++) { if (w[i] > wa) { b = a; wb = wa; a = i; wa = w[i]; } else if (w[i] > wb) { b = i; wb = w[i]; } }
          vec3 tint = texture2D(tTint, suv).rgb;
          float far = smoothstep(10.0, 60.0, length(vViewPosition));
          float mac = 0.78 + 0.44 * (n1.r * 0.6 + n0.g * 0.4);
          vec4 A; vec3 NA; layerAt(a, vWp, wn, dx, dy, far, tint, mac, A, NA);
          if (wa - wb < 0.7 && wb > 0.01) {
            vec4 Bq; vec3 NB; layerAt(b, vWp, wn, dx, dy, far, tint, mac, Bq, NB);
            float t = clamp(((wa + A.a * 0.55) - (wb + Bq.a * 0.55)) / 0.16 * 0.5 + 0.5, 0.0, 1.0);
            A = mix(Bq, A, t); NA = mix(NB, NA, t);
          }
          diffuseColor.rgb = A.rgb; gR = NA.z;
          ${city ? `{ // 은평구 차선 · 횡단보도
            vec2 c = vWp.xz - vec2(${city.x.toFixed(1)}, ${city.z.toFixed(1)}); vec2 g = mod(c, 20.0);
            float in7 = smoothstep(0.55, 0.8, p1.a) * step(length(c), 58.0); bool rx = g.x < 6.0, rz = g.y < 6.0; float ln = 0.0, aa = fwidth(vWp.x) + fwidth(vWp.z) + 0.01;
            if (rx != rz) { float s = rx ? g.x : g.y, l = rx ? g.y : g.x;
              ln = max(ln, (1.0 - smoothstep(0.07, 0.07 + aa, abs(s - 3.0))) * step(9.2, l) * step(l, 16.8) * step(mod(l, 2.4), 1.4));
              ln = max(ln, (1.0 - smoothstep(0.05, 0.05 + aa, abs(abs(s - 3.0) - 2.6))) * step(9.0, l) * step(l, 17.0));
              float cw = step(6.4, l) * step(l, 8.2) + step(17.8, l) * step(l, 19.6);
              ln = max(ln, cw * step(0.3, s) * step(s, 5.7) * step(mod(s - 0.3, 0.9), 0.5)); }
            ln *= in7 * (0.55 + 0.45 * n0.b) * smoothstep(0.2, 0.45, A.a + 0.25);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.77, 0.72), ln * 0.85); }` : ''}
          // 물가: 젖어서 짙고 번들거림
          float wet = smoothstep(0.75, 0.12, vWp.y); diffuseColor.rgb *= mix(1.0, 0.62, wet * (1.0 - paved)); gR = mix(gR, 0.42, wet * (1.0 - paved));
          #if GQ > 0
          if (vWp.y < 0.0) { // 물속 빛무늬
            float c1 = texture2D(tNoise, vWp.xz * 0.11 + uTime * vec2(0.012, 0.009)).a, c2 = texture2D(tNoise, vWp.xz * 0.13 - uTime * vec2(0.01, 0.013)).a;
            diffuseColor.rgb *= 1.0 + 2.2 * smoothstep(0.55, 0.95, min(c1, c2) + 0.12) * smoothstep(-3.5, -0.2, vWp.y); }
          #endif
          gN = normalize(wn + vec3(NA.x, 0.0, -NA.y) * mix(1.0, 0.35, far));
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gR;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n reflectedLight.indirectSpecular *= mix(0.95, 0.2, smoothstep(0.45, 0.8, gR));');
      sh.fragmentShader = `#define GQ ${mobile ? 0 : 1}\n` + sh.fragmentShader;
    };
    m.customProgramCacheKey = () => 'terrain' + (mobile ? 0 : 1);
    return m;
  }

  // ---------- 잎사귀 (잎 사진 카드) ----------
  // 카드 노멀은 나무 겉면 방향이라 덩어리째 둥글게 음영이 지고, 해를 등지면 잎이 비쳐 보임
  function leafMat(see) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.leaf, roughness: 0.78, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
    m.envMapIntensity = 0.85;
    m.userData.patch = sh => {
      Object.assign(sh.uniforms, { uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol });
      sh.vertexShader = 'uniform float uTime;\nattribute vec2 lf;\nvarying float vAoL;\nvarying float vSn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float lph = 0.0;
        #ifdef USE_INSTANCING
          lph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.29;
        #endif
        vAoL = lf.y; vSn = lf.x > 1.5 ? smoothstep(-0.25, 0.6, objectNormal.y) : 0.0;
        { float sw = clamp(transformed.y / 6.0, 0.0, 1.4); sw *= sw;
          transformed.x += (sin(uTime * 1.5 + lph) * 0.7 + sin(uTime * 2.7 + lph * 1.7) * 0.3) * 0.16 * sw;
          transformed.z += cos(uTime * 1.2 + lph * 1.3) * 0.09 * sw;
          float fl = sin(uTime * 4.1 + lf.x * 6.28 + lph) * 0.035; transformed += objectNormal * fl; }`);
      sh.fragmentShader = 'float gSnw;\nuniform vec3 uSunDir;\nuniform vec3 uSunCol;\nvarying float vAoL;\nvarying float vSn;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
          vec4 lt = texture2D(map, vUv);
          { vec2 tx = dFdx(vUv) * 1024.0, ty = dFdy(vUv) * 1024.0; float lod = max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty)) + 1e-6)); lt.a = clamp(lt.a * (1.0 + lod * 0.28), 0.0, 1.0); }
          { float gl = lt.g; diffuseColor.rgb *= lt.rgb * 3.4; gSnw = vSn * smoothstep(0.02, 0.11, gl) * 0.94; } diffuseColor.a = lt.a;`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.9), gSnw);')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.indirectDiffuse *= vAoL; reflectedLight.directDiffuse *= mix(0.55, 1.0, vAoL); reflectedLight.indirectSpecular *= vAoL * 0.5; reflectedLight.directSpecular *= 0.35;
          { vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); vec3 vd = normalize(-vViewPosition);
            float tr = pow(max(0.0, dot(vd, sv)), 3.0) * 0.55 + max(0.0, -dot(normal, sv)) * 0.22;
            reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.2, 0.55) * uSunCol * tr * vAoL; }`);
    };
    m.userData.key = 'leaf';
    return see(m);
  }

  // ---------- 풀밭 ----------
  // 플레이어를 따라다니는 격자. 자리마다 고정된 난수라 움직여도 풀이 제자리에 있음
  let grass = null;
  function buildGrass(tex) {
    const mk = (N, L, inner, wide, blades, tall) => {
      const V = [], I = [], seg = inner ? 2 : 1; let vi = 0;
      for (let b = 0; b < blades; b++) {
        for (let s = 0; s <= seg; s++) { const t = s / (seg + (s === seg ? 0 : 0)); if (s < seg) { V.push(-1, s / seg, b, 1, s / seg, b); vi += 2; } else { V.push(0, 1, b); vi += 1; } void t; }
        const o = vi - (seg * 2 + 1);
        for (let s = 0; s < seg - 1; s++) I.push(o + s * 2, o + s * 2 + 1, o + s * 2 + 2, o + s * 2 + 1, o + s * 2 + 3, o + s * 2 + 2);
        I.push(o + seg * 2 - 2, o + seg * 2 - 1, o + seg * 2);
      }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
      g.setIndex(I);
      const c = new Float32Array(N * N * 2); let k = 0;
      // 바깥쪽부터 빼도 고르게 줄어들게 순서를 섞음
      const ord = Array.from({ length: N * N }, (_, i) => i); let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(rn() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
      for (const i of ord) { c[k++] = (i % N) / N * L; c[k++] = Math.floor(i / N) / N * L; }
      g.setAttribute('cell', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = N * N;
      const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
      m.envMapIntensity = 0.9;
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { uTime: U.uTime, uPl: U.uPl, tH: { value: tex.height }, tMask: { value: tex.mask }, tTint: { value: tex.tint }, tNoise: U.tNoise, uSunDir: U.uSunDir, uSunCol: U.uSunCol });
        sh.vertexShader = `uniform float uTime; uniform vec4 uPl; uniform sampler2D tH; uniform sampler2D tMask; uniform sampler2D tTint; uniform sampler2D tNoise; attribute vec2 cell; varying vec3 vGc; varying float vGt;
          float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float hq(ivec2 q){ return texelFetch(tH, clamp(q, ivec2(0), ivec2(${tex.gn - 1})), 0).r; }
          float hgt(vec2 p){ vec2 f = (p + ${tex.half.toFixed(1)}) / ${tex.step.toFixed(1)}; ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
            float a = hq(i), b = hq(i + ivec2(1, 0)), c = hq(i + ivec2(0, 1)), d = hq(i + ivec2(1, 1));
            return u.x + u.y <= 1.0 ? a + (b - a) * u.x + (c - a) * u.y : d + (c - d) * (1.0 - u.x) + (b - d) * (1.0 - u.y); }\n` + sh.vertexShader
          .replace('#include <beginnormal_vertex>', `
            vec2 gp = cell + floor((uPl.xz - cell) / ${L.toFixed(1)} + 0.5) * ${L.toFixed(1)};
            vec2 cid = floor(gp * ${(N / L).toFixed(4)} + 0.5); float r1 = hs(cid), r2 = hs(cid + 17.3), r3 = hs(cid + 41.7);
            gp += (vec2(r1, r2) - 0.5) * ${(L / N * 1.5).toFixed(3)};
            float bi = position.z, ba = r3 * 6.283 + bi * 2.4, br = hs(cid + bi * 3.7 + 5.0);
            vec2 bd = vec2(cos(ba), sin(ba));
            vec2 bp = gp + bd * ${(L / N * 0.42).toFixed(3)} * (0.25 + br);
            vec4 mk = texture2D(tMask, (bp + ${tex.half.toFixed(1)}) / ${(tex.half * 2).toFixed(1)});
            float nz = texture2D(tNoise, bp * 0.031).r; float nb = texture2D(tNoise, bp * 0.0083 + 0.4).g;
            float dist = length(bp - uPl.xz);
            float amt = smoothstep(0.35, 0.75, mk.r) * step(r2 * 0.92, 0.35 + nz * 0.9);
            amt *= 1.0 - smoothstep(${(L * 0.36).toFixed(1)}, ${(L * 0.485).toFixed(1)}, dist + r1 * 3.0);
            ${inner ? '' : `amt *= smoothstep(10.0, 15.5, dist + r2 * 3.0);`}
            float H = ${tall.toFixed(2)} * (0.5 + 0.75 * br) * (0.55 + 0.9 * nz) * (0.45 + 0.75 * mk.g) * amt;
            float gy = hgt(bp), ge = 0.5; H *= smoothstep(0.8, 2.6, distance(cameraPosition, vec3(bp.x, gy + 0.2, bp.y)));
            vec3 objectNormal = normalize(vec3(hgt(bp - vec2(ge, 0.0)) - hgt(bp + vec2(ge, 0.0)), 2.0 * ge, hgt(bp - vec2(0.0, ge)) - hgt(bp + vec2(0.0, ge))));
            objectNormal = normalize(objectNormal + vec3(bd.x, 0.0, bd.y) * 0.25 * position.x);`)
          .replace('#include <begin_vertex>', `
            float t = position.y; vec2 side = vec2(-bd.y, bd.x);
            vec3 transformed = vec3(bp.x, gy - 0.03, bp.y);
            float w = ${wide.toFixed(3)} * (0.7 + 0.6 * br) * (1.0 - t * 0.55) * step(0.02, H);
            transformed.xz += side * position.x * w;
            float gust = texture2D(tNoise, bp * 0.018 + vec2(uTime * 0.045, uTime * 0.02)).r;
            vec2 lean = bd * (0.22 + 0.35 * br) + vec2(0.8, 0.45) * (gust - 0.35) * 1.1 + vec2(sin(uTime * 2.6 + r1 * 6.3), cos(uTime * 2.2 + r2 * 6.3)) * 0.07;
            vec2 away = bp - uPl.xz; float pd = length(away); lean += away / max(pd, 0.05) * smoothstep(1.0, 0.15, pd) * 1.5 * uPl.w;
            transformed.xz += lean * t * t * H; transformed.y += H * t * (1.0 - 0.22 * min(1.0, dot(lean, lean)) * t);
            vec3 tint = texture2D(tTint, (bp + ${tex.half.toFixed(1)}) / ${(tex.half * 2).toFixed(1)}).rgb;
            float mac = 0.78 + 0.44 * (texture2D(tNoise, bp * 0.0091 + 0.3).r * 0.6 + texture2D(tNoise, bp * 0.043).g * 0.4);
            vGc = tint * mac * mix(0.5, 1.42, t) * (0.86 + 0.3 * br) * mix(vec3(1.0), vec3(1.25, 1.08, 0.62), smoothstep(0.55, 0.85, nb) * 0.65 * t); vGt = t;`);
        sh.fragmentShader = 'uniform vec3 uSunDir; uniform vec3 uSunCol; varying vec3 vGc; varying float vGt;\n' + sh.fragmentShader
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = vGc;')
          .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
          .replace('#include <aomap_fragment>', `#include <aomap_fragment>
            reflectedLight.directSpecular *= 0.25; reflectedLight.indirectSpecular *= 0.4;
            { vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz); float tr = pow(max(0.0, dot(normalize(-vViewPosition), sv)), 3.0);
              reflectedLight.directDiffuse += vGc * uSunCol * tr * vGt * 0.55; }`);
      };
      m.customProgramCacheKey = () => 'grass' + N + '_' + L;
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.noCol = true; mesh.userData.src = 'grass'; mesh.userData.full = N * N;
      return mesh;
    };
    grass = mobile ? [mk(70, 30, true, 0.035, 3, 0.55)] : [mk(150, 32, true, 0.021, 4, 0.5), mk(128, 88, false, 0.05, 5, 0.5)];
    applyLevel();
    return grass;
  }

  // ---------- 하늘 ----------
  const SKY_U = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, sunDir: U.uSunDir, sunCol: { value: new THREE.Color() }, sunVis: { value: 1 }, moon: { value: 0 }, tMoon: { value: null },
    cloudC: { value: new THREE.Color('#ffffff') }, cloudS: { value: new THREE.Color('#9fb0c8') }, cover: { value: 0.5 }, uTime: U.uTime, tNoise: U.tNoise, uDisc: { value: 1 } };
  function skyMat(forEnv) {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: !forEnv, uniforms: forEnv ? Object.assign({}, SKY_U, { uDisc: { value: 0 } }) : SKY_U,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunVis; uniform float moon; uniform vec3 cloudC; uniform vec3 cloudS; uniform float cover; uniform float uTime; uniform float uDisc; uniform sampler2D tNoise; uniform sampler2D tMoon; varying vec3 vDir;
        float cl(vec2 p){ float a = texture2D(tNoise, p).r, b = texture2D(tNoise, p * 2.7 + 0.21).g, c = texture2D(tNoise, p * 7.3 - 0.4).r; return a * 0.62 + b * 0.27 + c * 0.11; }
        void main(){ vec3 d = normalize(vDir); float y = d.y; vec3 sd = normalize(sunDir);
          vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y, 0.0, 1.0), 0.48)) : mix(hor, bot, clamp(-y * 3.0, 0.0, 1.0));
          float s = max(dot(d, sd), 0.0);
          c += sunCol * sunVis * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.35) * (1.0 - moon * 0.65);
          c += sunCol * sunVis * exp(-abs(y) * 9.0) * pow(max(0.0, dot(normalize(d.xz + 1e-4), normalize(sd.xz + 1e-4))), 4.0) * 0.22 * (1.0 - moon);
          float disc = smoothstep(0.99905, 0.9994, s) * (1.0 - moon);
          vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), sd)), mu = cross(sd, mr); vec2 mq = vec2(dot(d, mr), dot(d, mu)) / 0.088; float ml = length(mq), mdisc = moon * step(0.0, dot(d, sd)) * smoothstep(1.0, 0.975, ml);
          vec3 mc = texture2D(tMoon, vec2(0.5 - mq.x * 0.5, 0.5 + mq.y * 0.5)).rgb * (1.0 - 0.35 * ml * ml);
          float cd = 0.0;
          if (y > 0.015) {
            vec2 p = d.xz / (y + 0.16) * 0.085 + uTime * vec2(0.0011, 0.0005);
            float n = cl(p); cd = smoothstep(cover, cover + 0.17, n);
            float n2 = cl(p + normalize(sd.xz + 1e-4) * 0.016 / (0.35 + max(sd.y, 0.0)));
            float lit = clamp(0.62 + (n - n2) * 5.5 - (n - cover) * 1.3, 0.0, 1.0);
            vec3 cc = mix(cloudS, cloudC, lit) + sunCol * pow(s, 9.0) * 0.45 * (1.0 - cd * 0.7) * sunVis;
            float hz = smoothstep(0.015, 0.2, y);
            // 얇은 새털구름
            float ci = smoothstep(0.52, 0.95, texture2D(tNoise, d.xz / (y + 0.25) * vec2(0.05, 0.13) + 0.6 + uTime * 0.0004).g) * 0.35;
            c = mix(c, cloudC, ci * hz * 0.7);
            c = mix(c, cc, cd * hz * 0.94);
          }
          if (uDisc < 0.5) { float gy = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(gy) * vec3(0.98, 1.0, 1.03), 0.7) * 1.3; }
          c += sunCol * disc * 9.0 * sunVis * uDisc * (1.0 - cd * 0.92);
          c = mix(c, mc * 1.55, mdisc * uDisc * (1.0 - cd * 0.75)); c += vec3(1.0, 0.86, 0.55) * moon * uDisc * exp(-max(0.0, ml - 1.0) * 1.9) * step(1.0, ml) * step(0.0, dot(d, sd)) * 0.16;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
  }
  // 케인 얼굴이 비치는 보름달
  function moonTex() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const q = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; SKY_U.tMoon.value = t; let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    q.fillStyle = '#f6e3b2'; q.fillRect(0, 0, 512, 512); for (let k = 0; k < 60; k++) { q.fillStyle = `rgba(176,140,84,${0.05 + R() * 0.14})`; q.beginPath(); q.arc(R() * 512, R() * 512, 6 + R() * 46, 0, 7); q.fill(); }
    const im = new Image(); im.onload = () => { const e = document.createElement('canvas'); e.width = e.height = 440; const g = e.getContext('2d'); g.drawImage(im, im.width * 0.08, im.height * 0.08, im.width * 0.84, im.height * 0.84, 0, 0, 440, 440); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, 440, 440); g.globalCompositeOperation = 'screen'; g.fillStyle = '#303030'; g.fillRect(0, 0, 440, 440); g.globalCompositeOperation = 'destination-in'; const rg = g.createRadialGradient(220, 220, 110, 220, 220, 216); rg.addColorStop(0, '#000'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 440, 440); q.globalCompositeOperation = 'multiply'; q.drawImage(e, 36, 36); q.globalCompositeOperation = 'source-over'; t.needsUpdate = true; }; im.src = 'tex/face/smile.webp'; t.needsUpdate = true;
  }
  // 하늘빛을 환경광으로 (물체가 하늘색을 받아 그늘도 살아 있음)
  let pm = null, envScene = null, envRT = null, envT = 0, envKey = '';
  function refreshEnv(renderer, scene, ground, key, dt) {
    envT -= dt;
    if (envT > 0 && key === envKey) return;
    if (envT > 0 && envRT) return;
    envT = 2.5; if (key === envKey && envRT) return; envKey = key;
    if (!pm) {
      pm = new THREE.PMREMGenerator(renderer); envScene = new THREE.Scene();
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), skyMat(true)));
      const g = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: '#667744', toneMapped: false })); g.rotation.x = -Math.PI / 2; g.position.y = -4; envScene.add(g); envScene.userData.g = g;
    }
    envScene.userData.g.material.color.copy(ground);
    const old = envRT; envRT = pm.fromScene(envScene, 0.02, 0.1, 100);
    scene.environment = envRT.texture; if (old) old.dispose();
  }

  // 방(경기장 · 지하실) 안의 환경광: 어두운 상자에 네모난 등을 몇 개 켠 모습을 구워 둠
  const roomC = {};
  function roomEnv(renderer, scene, o) {
    if (!o) { scene.environment = envRT ? envRT.texture : null; envT = 0; envKey = ''; return; }
    if (!roomC[o.key]) { const g = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), box = (c, k, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false })); m.position.set(x, y, z); s.add(m); }; box(o.base, 1, 0, 0, 0, 40, 40, 40); for (const l of o.lights) box(...l); roomC[o.key] = g.fromScene(s, 0.03, 0.1, 100); g.dispose(); }
    scene.environment = roomC[o.key].texture;
  }

  // ---------- 바다 ----------
  function waterMat(tex, swamp) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, roughness: 0.09, metalness: 0.0 });
    m.envMapIntensity = 1.0;
    m.userData.deep = { value: new THREE.Color('#0d4d74') }; m.userData.shal = { value: new THREE.Color('#3fb6b8') };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uTime: U.uTime, tH: { value: tex.heightL }, tNoise: U.tNoise, uDeep: m.userData.deep, uShal: m.userData.shal });
      const sw = `${(tex.half).toFixed(1)}) / ${(tex.half * 2).toFixed(1)}`;
      sh.vertexShader = 'uniform float uTime;\nvarying vec3 vWp;\nuniform sampler2D tH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec2 q = position.xz; float bh = abs(q.x) < ${tex.half.toFixed(1)} && abs(q.y) < ${tex.half.toFixed(1)} ? texture2D(tH, (q + ${sw}).r : -8.0; float a = smoothstep(0.2, -2.5, bh);
          transformed.y += (sin(q.x*0.17 + uTime*1.2)*0.11 + cos(q.y*0.21 + uTime*1.0)*0.09 + sin((q.x+q.y)*0.08 + uTime*0.6)*0.13) * (0.12 + 0.88 * a); }
        vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      sh.fragmentShader = 'uniform float uTime; uniform sampler2D tH; uniform sampler2D tNoise; uniform vec3 uDeep; uniform vec3 uShal; varying vec3 vWp; float wFoam; float wSw;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vWp.xz; float bh = abs(q.x) < ${tex.half.toFixed(1)} && abs(q.y) < ${tex.half.toFixed(1)} ? texture2D(tH, (q + ${sw}).r : -8.0;
          float dep = max(0.0, vWp.y - bh);
          wSw = 1.0 - smoothstep(${(swamp.r * 0.72).toFixed(1)}, ${(swamp.r * 1.15).toFixed(1)}, distance(q, vec2(${swamp.x.toFixed(1)}, ${swamp.z.toFixed(1)})));
          vec3 c = mix(uShal, uDeep, 1.0 - exp(-dep * 0.62)); float a = 1.0 - exp(-dep * 1.15);
          float n = texture2D(tNoise, q * 0.09 + vec2(uTime * 0.02, -uTime * 0.013)).r, n2 = texture2D(tNoise, q * 0.31 - vec2(uTime * 0.03, uTime * 0.02)).b;
          // 물가 거품: 밀려오는 띠 + 가장자리
          float band = sin(dep * 5.5 - uTime * 1.25 + n * 5.0) * 0.5 + 0.5;
          wFoam = smoothstep(0.32, 0.02, dep + (n2 - 0.5) * 0.18) + smoothstep(0.72, 1.0, band) * smoothstep(1.15, 0.2, dep) * smoothstep(0.35, 0.7, n);
          wFoam = clamp(wFoam * (0.45 + 0.75 * n2), 0.0, 1.0) * (1.0 - wSw * 0.85);
          wFoam = max(wFoam, smoothstep(0.86, 0.98, n * 0.75 + n2 * 0.3) * smoothstep(2.0, 6.0, dep) * 0.5);
          // 늪: 탁한 녹갈색 + 개구리밥
          float duck = step(0.62, texture2D(tNoise, floor(q * 5.0) / 5.0 * 0.37).b) * smoothstep(0.45, 0.62, texture2D(tNoise, q * 0.035).g);
          c = mix(c, vec3(0.05, 0.065, 0.022), wSw * 0.95); a = mix(a, min(1.0, 0.55 + dep), wSw);
          c = mix(c, vec3(0.13, 0.24, 0.035), duck * wSw * 0.9);
          c = mix(c, vec3(0.92, 0.97, 1.0), wFoam); a = max(a, wFoam * 0.9);
          diffuseColor.rgb *= c; diffuseColor.a = a; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.8, max(wFoam, wSw * 0.35));')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 q = vWp.xz; float e = 0.35; float fd = 1.0 / (1.0 + length(vViewPosition) * 0.022);
          #define WH(p) (texture2D(tNoise, (p) * 0.042 + vec2(uTime * 0.018, uTime * 0.011)).a * 0.6 + texture2D(tNoise, (p) * 0.115 - vec2(uTime * 0.021, -uTime * 0.016)).a * 0.4 + texture2D(tNoise, (p) * 0.02 + uTime * 0.006).r * 0.9)
          float h0 = WH(q), hx = WH(q + vec2(e, 0.0)), hz = WH(q + vec2(0.0, e));
          vec3 rn = vec3((h0 - hx) / e, 0.0, (h0 - hz) / e) * mix(0.85, 0.25, wSw) * fd;
          normal = normalize(normal + (viewMatrix * vec4(rn, 0.0)).xyz); }`)
        .replace('#include <output_fragment>', `
          { float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0); diffuseColor.a = clamp(diffuseColor.a + fr * 0.75 + dot(reflectedLight.directSpecular, vec3(0.3)), 0.0, 1.0); }
          #include <output_fragment>`);
    };
    return m;
  }

  // ---------- 후처리 ----------
  const P = { rt: null, ao: null, ao2: null, bl: [], w: 0, h: 0, scene: null, cam: null, quad: null, m: {}, on: false };
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pmat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  function initPost() {
    P.scene = new THREE.Scene(); P.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    P.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); P.quad.frustumCulled = false; P.scene.add(P.quad);
    const DEP = 'uniform sampler2D tD; uniform vec4 uCam; float vz(vec2 uv){ float d = texture2D(tD, uv).r; return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }\n'; // 카메라 앞쪽 거리(양수)
    P.m.ao = pmat(DEP + `uniform vec2 uPx; uniform vec2 uTan; varying vec2 vUv;
      vec3 vp(vec2 uv){ float z = vz(uv); return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
      void main(){
        vec3 c = vp(vUv); float z = -c.z;
        if (z > 120.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
        vec3 l = c - vp(vUv - vec2(uPx.x, 0.0)), r = vp(vUv + vec2(uPx.x, 0.0)) - c, d = c - vp(vUv - vec2(0.0, uPx.y)), u = vp(vUv + vec2(0.0, uPx.y)) - c;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float nz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
        float R = 0.85, rs = min(0.16, R / (z * uTan.y) * 0.5), occ = 0.0;
        for (int i = 0; i < 11; i++) { float f = (float(i) + 0.5) / 11.0, a = float(i) * 2.39996 + nz; vec2 o = vec2(cos(a) * uTan.y / uTan.x, sin(a)) * rs * sqrt(f) * mix(0.25, 1.0, f);
          vec3 q = vp(vUv + o) - c; float q2 = dot(q, q); occ += max(0.0, dot(n, q) - 0.018 * z * 0.12 - 0.02) / (q2 + 0.03) * max(0.0, 1.0 - q2 / (R * R)); }
        float ao = clamp(1.0 - occ * 0.30, 0.0, 1.0); ao = mix(ao, 1.0, smoothstep(55.0, 110.0, z));
        gl_FragColor = vec4(ao, z, 0.0, 1.0); }`, { tD: { value: null }, uCam: { value: new THREE.Vector4() }, uPx: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() } });
    P.m.blur = pmat(`uniform sampler2D tA; uniform vec2 uPx; varying vec2 vUv;
      void main(){ vec2 c = texture2D(tA, vUv).rg; float s = 0.0, w = 0.0;
        for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 q = texture2D(tA, vUv + (vec2(x, y) - 0.5) * uPx).rg; float k = max(0.0, 1.0 - abs(q.g - c.g) / (0.05 + c.g * 0.04)) + 0.001; s += q.r * k; w += k; }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { tA: { value: null }, uPx: { value: new THREE.Vector2() } });
    P.m.down = pmat(`uniform sampler2D tA; uniform vec2 uPx; uniform float uTh; varying vec2 vUv;
      void main(){ vec3 c = vec3(0.0); float w = 0.0;
        for (int i = 0; i < 4; i++) { vec2 o = vec2(i % 2 == 0 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0); vec3 q = min(texture2D(tA, vUv + o * uPx).rgb, vec3(24.0)); float k = uTh > 0.0 ? 1.0 / (1.0 + max(q.r, max(q.g, q.b)) * 0.35) : 1.0; c += q * k; w += k; }
        c /= w; if (uTh > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(uTh * 0.82, uTh * 1.7, m); }
        gl_FragColor = vec4(c, 1.0); }`, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uTh: { value: 0 } });
    P.m.up = pmat(`uniform sampler2D tA; uniform vec2 uPx; uniform float uK; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tA, vUv).rgb * 4.0; c += (texture2D(tA, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tA, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tA, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tA, vUv - vec2(0.0, uPx.y)).rgb) * 2.0;
        c += texture2D(tA, vUv + uPx).rgb + texture2D(tA, vUv - uPx).rgb + texture2D(tA, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tA, vUv + vec2(-uPx.x, uPx.y)).rgb; gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`, { tA: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } });
    P.m.up.blending = THREE.AdditiveBlending; P.m.up.transparent = true;
    // 해가 화면에 있을 때 빛줄기
    P.m.ray = pmat(DEP + `uniform vec2 uSun; uniform float uK; uniform vec3 uC; varying vec2 vUv;
      void main(){ vec2 d = (uSun - vUv) / 20.0; vec2 p = vUv + d * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); float s = 0.0, k = 1.0;
        for (int i = 0; i < 20; i++) { s += step(400.0, vz(clamp(p, 0.001, 0.999))) * k; k *= 0.955; p += d; }
        float f = 1.0 - smoothstep(0.0, 0.95, distance(vUv, uSun)); gl_FragColor = vec4(uC * s / 13.0 * f * f * uK, 1.0); }`, { tD: { value: null }, uCam: { value: new THREE.Vector4() }, uSun: { value: new THREE.Vector2() }, uK: { value: 0 }, uC: { value: new THREE.Color() } });
    P.m.ray.blending = THREE.AdditiveBlending; P.m.ray.transparent = true;
    P.m.fin = pmat(`uniform sampler2D tC; uniform sampler2D tA; uniform sampler2D tB; uniform vec2 uAp; uniform float uExp; uniform float uAo; uniform float uBl; uniform float uSat; uniform float uTm; uniform vec4 uHurt; uniform vec3 uFlip; varying vec2 vUv;
      vec3 rrt(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 aces(vec3 c){ const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777); const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602); return clamp(O * rrt(I * (c * uExp / 0.6)), 0.0, 1.0); }
      void main(){
        vec2 uv = vUv; if (uFlip.x > 0.001) { vec2 q = vUv - 0.5; float k = uFlip.x; q.x += (sin(vUv.y * 8.0 + uFlip.z * 2.3) * 0.007 + q.x * (uFlip.y - 0.5) * 0.028) * k; q.y += (sin(vUv.x * 6.5 + uFlip.z * 2.9) * 0.009 - q.y * (uFlip.y - 0.5) * 0.05) * k; uv = clamp(q * (1.0 - 0.045 * k) + 0.5, 0.001, 0.999); }
        vec3 c = texture2D(tC, uv).rgb;
        if (uAo > 0.0) { float a = 0.0; for (int i = 0; i < 4; i++) a += texture2D(tA, uv + (vec2(i % 2, i / 2) - 0.5) * uAp).r; a *= 0.25; float l = dot(c, vec3(0.3, 0.6, 0.1)); a = mix(1.0, a, uAo * (1.0 - smoothstep(1.4, 3.0, l))); c *= mix(vec3(a), vec3(1.0), (1.0 - a) * vec3(0.10, 0.05, 0.02)); }
        if (uBl > 0.0) c += texture2D(tB, uv).rgb * uBl;
        c = aces(c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
        if (uFlip.x > 0.001) { vec3 f = vec3(c.r * 1.05 + c.g * 0.13, c.g * 0.86 + c.b * 0.05, c.b * 1.04 + c.r * 0.12); float fl = dot(f, vec3(0.3, 0.6, 0.1)); c = mix(c, mix(vec3(fl), f, 1.28), uFlip.x * 0.85); }
        c = mix(c * vec3(0.965, 0.995, 1.05), c * vec3(1.03, 1.0, 0.955), smoothstep(0.1, 0.75, l));
        vec2 v = vUv - 0.5; float vg = smoothstep(0.42, 0.98, length(v * vec2(1.0, 0.9)) * 1.18); c *= 1.0 - vg * 0.34;
        c = mix(c, uHurt.rgb, vg * uHurt.a);
        c = clamp(c, 0.0, 1.0); c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTm) * 43758.5453) - 0.5) / 200.0;
        gl_FragColor = vec4(c, 1.0); }`,
      { tC: { value: null }, tA: { value: null }, tB: { value: null }, uAp: { value: new THREE.Vector2() }, uExp: { value: 1 }, uAo: { value: 0 }, uBl: { value: 0 }, uSat: { value: 1.16 }, uTm: { value: 0 }, uHurt: { value: new THREE.Vector4(0.5, 0, 0, 0) }, uFlip: { value: new THREE.Vector3() } });
  }
  const rtOf = (w, h, type) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: type || THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  function sizePost(r) {
    const v = r.getDrawingBufferSize(new THREE.Vector2()), smp = level >= 2 ? 4 : 0;
    if (P.rt && P.w === v.x && P.h === v.y && P.smp === smp) return;
    freePost(); P.w = v.x; P.h = v.y; P.smp = smp;
    const dt = new THREE.DepthTexture(v.x, v.y, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    P.rt = new THREE.WebGLRenderTarget(v.x, v.y, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, samples: smp, depthTexture: dt, depthBuffer: true });
    const w2 = v.x >> 1, h2 = v.y >> 1; P.ao = rtOf(w2, h2); P.ao2 = rtOf(w2, h2);
    P.bl = []; for (let i = 1; i <= 6; i++) P.bl.push(rtOf(v.x >> i, v.y >> i));
  }
  function freePost() { for (const t of [P.rt, P.ao, P.ao2, ...P.bl]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } P.rt = P.ao = P.ao2 = null; P.bl = []; }
  function pass(r, m, to, keep) { P.quad.material = m; r.setRenderTarget(to); const ac = r.autoClear; r.autoClear = !keep; r.render(P.scene, P.cam); r.autoClear = ac; }
  const FX = { exposure: 1, hurt: 0, hurtC: [0.5, 0, 0], sat: 1.16, bloom: 0.5, flip: 0, beat: 0 };
  const _sv = new THREE.Vector3();
  let glErr = false;
  function usePost(r) { return level >= 1 && r.capabilities.isWebGL2 && !glErr && !!r.extensions.get('EXT_color_buffer_float'); }
  function render(r, scene, cam, t) {
    if (!usePost(r)) { r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = FX.exposure; r.setRenderTarget(null); r.render(scene, cam); return; }
    if (!P.scene) initPost();
    sizePost(r);
    r.toneMapping = THREE.NoToneMapping;
    const sa = r.shadowMap.autoUpdate;
    r.setRenderTarget(P.rt); r.render(scene, cam); r.shadowMap.autoUpdate = sa;
    const ty = Math.tan(cam.fov * Math.PI / 360), uc = P.m.ao.uniforms, F = P.m.fin.uniforms;
    const ao = level >= 2 && !FX.noAo;
    if (ao) {
      uc.tD.value = P.rt.depthTexture; uc.uCam.value.set(cam.near, cam.far, 0, 0); uc.uPx.value.set(1 / P.ao.width, 1 / P.ao.height); uc.uTan.value.set(ty * cam.aspect, ty);
      pass(r, P.m.ao, P.ao); P.m.blur.uniforms.tA.value = P.ao.texture; P.m.blur.uniforms.uPx.value.copy(uc.uPx.value); pass(r, P.m.blur, P.ao2);
    }
    // 블룸: 절반씩 줄였다가 다시 키우며 더함
    const D = P.m.down.uniforms, Up = P.m.up.uniforms; let src = P.rt;
    for (let i = 0; i < P.bl.length; i++) { D.tA.value = src.texture; D.uPx.value.set(0.5 / P.bl[i].width, 0.5 / P.bl[i].height); D.uTh.value = i === 0 ? 0.95 : 0; pass(r, P.m.down, P.bl[i]); src = P.bl[i]; }
    // 빛줄기
    if (level >= 2 && U.uSunDir.value.y > 0.02 && FX.ray > 0.01) {
      _sv.copy(U.uSunDir.value).multiplyScalar(300).add(cam.position).project(cam); const fw = _sv.z < 1 && Math.abs(_sv.x) < 1.5 && Math.abs(_sv.y) < 1.5;
      if (fw) { const R = P.m.ray.uniforms; R.tD.value = P.rt.depthTexture; R.uCam.value.set(cam.near, cam.far, 0, 0); R.uSun.value.set(_sv.x * 0.5 + 0.5, _sv.y * 0.5 + 0.5); R.uC.value.copy(U.uSunCol.value); R.uK.value = FX.ray * (1 - Math.max(0, Math.max(Math.abs(_sv.x), Math.abs(_sv.y)) - 0.9) / 0.6); pass(r, P.m.ray, P.bl[1], true); }
    }
    for (let i = P.bl.length - 1; i > 0; i--) { Up.tA.value = P.bl[i].texture; Up.uPx.value.set(1 / P.bl[i].width, 1 / P.bl[i].height); Up.uK.value = 0.85; pass(r, P.m.up, P.bl[i - 1], true); }
    F.tC.value = P.rt.texture; F.tA.value = P.ao2.texture; F.tB.value = P.bl[0].texture; F.uAp.value.set(1 / P.ao.width, 1 / P.ao.height); F.uExp.value = FX.exposure; F.uAo.value = ao ? 0.92 : 0; F.uBl.value = FX.bloom * 0.28; F.uSat.value = FX.sat; F.uTm.value = (t || 0) % 7;
    F.uHurt.value.set(FX.hurtC[0], FX.hurtC[1], FX.hurtC[2], FX.hurt);
    F.uFlip.value.set(FX.flip, FX.beat, (t || 0) % 200);
    pass(r, P.m.fin, null);
  }
  function applyLevel() {
    if (grass) { const k = [0, 0.7, 1, 1][level]; grass.forEach((g, i) => { g.geometry.instanceCount = Math.floor(g.userData.full * k); g.visible = level > 0 && (level > 1 || i === 0); }); }
  }
  // 느리면 한 단계씩 낮춤 (3: 전부, 2: 그대로 + 해상도만, 1: SSAO·MSAA 끔, 0: 후처리 없이 바로 그림)
  function lower() { if (locked || level <= 0) return false; level--; applyLevel(); return true; }
  function setLevel(l) { level = l; applyLevel(); }

  return { roomEnv, T, U, GL, G_COL, MATS, LEAF_MEAN, SKY_U, FX, load, detail, terrainMat, leafMat, buildGrass, skyMat, refreshEnv, waterMat, render, lower, setLevel, get level() { return level; }, get locked() { return locked; }, get mobile() { return mobile; }, P };
})();

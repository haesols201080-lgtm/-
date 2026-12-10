// Deep-space backdrop (baked Milky Way cube map + point stars), the star itself, and the
// environment-light capture used for image based lighting.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { blackbody } from '../world/galaxy.js';

const GAL_N = new THREE.Vector3(0.28, 0.93, 0.24).normalize();
const GAL_C = new THREE.Vector3(0.8, -0.1, -0.55).normalize();

export function bakeMilkyWay(renderer, noise3D, size = 1024) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { uN: { value: noise3D }, uGN: { value: GAL_N }, uGC: { value: GAL_C } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      precision highp sampler3D;
      uniform sampler3D uN; uniform vec3 uGN, uGC;
      varying vec3 vD;
      float n3(vec3 p){ return texture(uN, p).a; }
      float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s += a*n3(p); p = p*2.03 + 1.7; a *= .5; } return s; }
      float h13(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      void main(){
        vec3 d = normalize(vD);
        vec3 e1 = normalize(uGC - uGN*dot(uGC,uGN)); vec3 e2 = cross(uGN, e1);
        float lat = asin(clamp(dot(d, uGN), -1., 1.));
        float lon = atan(dot(d, e2), dot(d, e1));
        float f1 = fbm(d*1.3 + 3.1), f2 = fbm(d*3.7 + 7.3), f3 = fbm(d*9.1);
        float wob = (f1 - .5)*.22;
        float band = exp(-pow((lat + wob*.5)/(.13 + .06*f1), 2.));
        float bulge = exp(-(pow(lat/.2, 2.) + pow(lon/.55, 2.)));
        float wide = exp(-pow(lat/.5, 2.));
        vec3 col = vec3(0.);
        col += band * (.35 + .9*f2*f2) * vec3(.62,.66,.78) * (.4 + .6*smoothstep(-2.5, .3, -abs(lon)));
        col += bulge * (.8 + .6*f3) * vec3(1., .78, .52) * 1.8;
        col += wide * .04 * vec3(.55,.6,.8) * (.6 + f2);
        // dust lanes
        float lane = smoothstep(.42, .72, fbm(d*5.3 + 11.) * .7 + f2*.5) * exp(-pow((lat - .02 + wob*.3)/.07, 2.));
        col *= 1. - lane*.88;
        // emission nebulae
        float neb = smoothstep(.58, .85, fbm(d*2.4 + 21.)) * (band*.8 + .1);
        col += neb * mix(vec3(1., .25, .35), vec3(.3, .55, 1.), f3) * .9;
        // unresolved star haze in the band + individual faint stars
        vec3 q = floor(d * 900.);
        float h = h13(q);
        float st = step(.9965 - band*.004, h) * pow(h13(q + 7.), 6.) * 9.;
        vec3 sc = mix(vec3(1., .82, .62), vec3(.7, .8, 1.), h13(q + 3.));
        col += st * sc;
        gl_FragColor = vec4(col * .0042, 1.);
      }`,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat));
  const cc = new THREE.CubeCamera(0.1, 10, rt);
  cc.update(renderer, scene);
  mat.dispose();
  return rt.texture;
}

export function makeBackground(cube) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { uCube: { value: cube }, uI: { value: 1 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `uniform samplerCube uCube; uniform float uI; varying vec3 vD; void main(){ gl_FragColor = vec4(textureCube(uCube, vD).rgb*uI, 1.); }`,
  });
  const m = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat);
  m.renderOrder = -100; m.frustumCulled = false;
  m.name = 'background';
  return m;
}

export function makeStars(count = 9000) {
  const r = mulberry32(4242);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let x, y, z;
    // a third of stars concentrate toward the galactic plane
    for (;;) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      x = Math.cos(a) * s; y = u; z = Math.sin(a) * s;
      const lat = Math.abs(x * GAL_N.x + y * GAL_N.y + z * GAL_N.z);
      if (i % 3 || r() > lat * 1.6) break;
    }
    pos[i * 3] = x * 100; pos[i * 3 + 1] = y * 100; pos[i * 3 + 2] = z * 100;
    const mag = -1.4 + Math.pow(r(), 0.55) * 8;
    const L = Math.pow(10, -0.4 * mag);
    const T = 2800 + Math.pow(r(), 1.6) * 16000;
    const c = blackbody(T);
    const sat = 0.55;
    for (let k = 0; k < 3; k++) col[i * 3 + k] = (1 - sat + c[k] * sat) * L;
    size[i] = 1.0 + Math.min(2.2, Math.sqrt(L) * 0.9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 1 }, uI: { value: 0.012 } },
    vertexShader: /* glsl */`
      attribute vec3 color; attribute float aSize; varying vec3 vC; uniform float uScale;
      void main(){ vC = color; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; gl_PointSize = aSize * uScale * 2.2; }`,
    fragmentShader: /* glsl */`
      varying vec3 vC; uniform float uI;
      void main(){ vec2 d = gl_PointCoord - .5; float r2 = dot(d,d)*16.; float a = exp(-r2*2.2); gl_FragColor = vec4(vC*a*uI, 1.); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.renderOrder = -99; pts.frustumCulled = false;
  pts.name = 'stars';
  return pts;
}

// The star: emissive sphere with limb darkening; radiance chosen so that the disc delivers E.
export function makeSun() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Vector3(1, 1, 1) }, uL: { value: 1e4 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix*mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uCol; uniform float uL; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        #include <logdepthbuf_fragment>
        float mu = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
        float limb = 1. - .62*(1. - mu) - .2*(1. - mu*mu);
        vec3 c = uCol * mix(vec3(1.), vec3(1., .75, .5), (1.-mu)*.5);
        gl_FragColor = vec4(c * uL * limb, 1.);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), mat);
  m.name = 'sun';
  m.frustumCulled = false;
  return m;
}

// Environment light probe: renders the local sky (atmosphere, planet below, star glow)
// into a small cube map and pre-filters it for PBR.
export class EnvProbe {
  constructor(renderer) {
    this.renderer = renderer;
    this.cubeRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType });
    this.cam = new THREE.CubeCamera(0.05, 10, this.cubeRT);
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.target = null;
    this.box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    this.box.frustumCulled = false;
    this.scene.add(this.box);
    this.airless = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: { uRo: { value: new THREE.Vector3() }, uRp: { value: 1 }, uSunDir: { value: new THREE.Vector3() }, uSunE: { value: new THREE.Vector3() }, uAlb: { value: new THREE.Vector3(0.1, 0.1, 0.1) }, uSpace: { value: new THREE.Vector3(0.0008, 0.0009, 0.0012) } },
      vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`
        uniform vec3 uRo, uSunDir, uSunE, uAlb, uSpace; uniform float uRp; varying vec3 vD;
        void main(){
          vec3 rd = normalize(vD);
          float b = dot(uRo, rd); vec3 pc = uRo - b*rd; float d = uRp*uRp - dot(pc,pc);
          vec3 col = uSpace;
          if(d > 0. && -b - sqrt(d) > 0.){
            vec3 p = uRo + rd*(-b - sqrt(d)); vec3 n = normalize(p);
            col = uAlb * uSunE * max(dot(n, uSunDir), 0.) / 3.14159;
          }
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.lastT = -1e9;
  }
  update(planet, rel, sunDir, sunE, force) {
    const now = performance.now();
    if (!force && now - this.lastT < 350) return this.target ? this.target.texture : null;
    this.lastT = now;
    if (planet && planet.atmo) {
      const m = planet.atmo.envMat;
      m.uniforms.uRo.value.copy(rel);
      m.uniforms.uSunDir.value.copy(sunDir);
      m.uniforms.uSunE.value.copy(sunE);
      this.box.material = m;
    } else {
      const u = this.airless.uniforms;
      if (planet) { u.uRo.value.copy(rel); u.uRp.value = planet.radius; u.uAlb.value.copy(planet.albedo); }
      else { u.uRo.value.set(1e12, 0, 0); u.uRp.value = 1; }
      u.uSunDir.value.copy(sunDir); u.uSunE.value.copy(sunE);
      this.box.material = this.airless;
    }
    this.cam.update(this.renderer, this.scene);
    this.target = this.pmrem.fromCubemap(this.cubeRT.texture, this.target);
    return this.target.texture;
  }
}

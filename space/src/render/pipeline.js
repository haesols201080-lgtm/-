// HDR render pipeline: scene -> atmosphere composites -> first-person overlay ->
// eye adaptation -> physically based bloom -> lens glare -> AgX tone mapping.
import * as THREE from 'three';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

function rt(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: !!opts.depth, generateMipmaps: false, samples: opts.samples || 0,
    ...(opts.depthTexture ? { depthTexture: opts.depthTexture } : {}),
  });
}

export class Pipeline {
  constructor(renderer, quality) {
    this.r = renderer;
    this.q = quality;
    this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.time = 0;
    this.exposureComp = 1;
    this.maxExposure = 60;
    this.flareStrength = 1;
    this.warp = 0;
    this.damage = 0;
    this.scanPulse = 0;

    this.copyMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: `uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }`,
      uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
    });

    this.downMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform vec2 texel; uniform float first;
        varying vec2 vUv;
        vec3 s(vec2 o){ return texture2D(t, vUv + o*texel).rgb; }
        float lw(vec3 c){ return 1./(1. + dot(c, vec3(.2126,.7152,.0722))); }
        void main(){
          vec3 a = s(vec2(-2,2)), b = s(vec2(0,2)), c = s(vec2(2,2));
          vec3 d = s(vec2(-2,0)), e = s(vec2(0,0)), f = s(vec2(2,0));
          vec3 g = s(vec2(-2,-2)), h = s(vec2(0,-2)), i = s(vec2(2,-2));
          vec3 j = s(vec2(-1,1)), k = s(vec2(1,1)), l = s(vec2(-1,-1)), m = s(vec2(1,-1));
          vec3 o;
          if(first > .5){
            vec3 g0 = (a+b+d+e)*.25, g1 = (b+c+e+f)*.25, g2 = (d+e+g+h)*.25, g3 = (e+f+h+i)*.25, g4 = (j+k+l+m)*.25;
            float w0 = lw(g0), w1 = lw(g1), w2 = lw(g2), w3 = lw(g3), w4 = lw(g4);
            o = (g0*w0*.125 + g1*w1*.125 + g2*w2*.125 + g3*w3*.125 + g4*w4*.5) / (w0*.125+w1*.125+w2*.125+w3*.125+w4*.5);
          } else {
            o = e*.125 + (a+c+g+i)*.03125 + (b+d+f+h)*.0625 + (j+k+l+m)*.125;
          }
          gl_FragColor = vec4(min(o, vec3(6e4)), 1.);
        }`,
      uniforms: { t: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 } },
      depthTest: false, depthWrite: false,
    });
    this.upMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform vec2 texel; uniform float radius;
        varying vec2 vUv;
        void main(){
          vec2 r = texel*radius;
          vec3 o = texture2D(t, vUv).rgb*4.;
          o += (texture2D(t, vUv+vec2(-r.x,0.)).rgb + texture2D(t, vUv+vec2(r.x,0.)).rgb + texture2D(t, vUv+vec2(0.,r.y)).rgb + texture2D(t, vUv+vec2(0.,-r.y)).rgb)*2.;
          o += texture2D(t, vUv+r).rgb + texture2D(t, vUv-r).rgb + texture2D(t, vUv+vec2(r.x,-r.y)).rgb + texture2D(t, vUv+vec2(-r.x,r.y)).rgb;
          gl_FragColor = vec4(o/16., 1.);
        }`,
      uniforms: { t: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: 1 } },
      depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lumMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D t;
        void main(){
          float s = 0., w = 0.;
          for(int y=0;y<18;y++) for(int x=0;x<32;x++){
            vec2 uv = (vec2(float(x), float(y)) + .5)/vec2(32.,18.);
            vec2 c = uv - .5;
            float wt = exp(-dot(c*vec2(1.6,2.2), c*vec2(1.6,2.2))*3.) + .15;
            float l = dot(texture2D(t, uv).rgb, vec3(.2126,.7152,.0722));
            s += log(l + 1e-4)*wt; w += wt;
          }
          gl_FragColor = vec4(exp(s/w), 0., 0., 1.);
        }`,
      uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
    });
    this.adaptMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tLum, tPrev; uniform float dt, minE, maxE, reset;
        void main(){
          float L = texture2D(tLum, vec2(.5)).r;
          // brighter scenes (snow, sand, cloud tops) are exposed a little higher, like a photographer's +EV
          float key = .13 * clamp(pow(max(L, 1e-5)/.08, .35), 1., 2.2);
          float target = clamp(key/max(L, 1e-5), minE, maxE);
          float prev = texture2D(tPrev, vec2(.5)).r;
          if(reset > .5 || prev <= 0.) { gl_FragColor = vec4(target,0.,0.,1.); return; }
          float up = target > prev ? 1.3 : 2.4;
          float e = exp(mix(log(prev), log(target), 1. - exp(-dt*up)));
          gl_FragColor = vec4(e, 0., 0., 1.);
        }`,
      uniforms: { tLum: { value: null }, tPrev: { value: null }, dt: { value: 0.016 }, minE: { value: 0.05 }, maxE: { value: 60 }, reset: { value: 1 } },
      depthTest: false, depthWrite: false,
    });
    this.sunVisMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform sampler2D tDepth; uniform vec2 uSun; uniform vec2 uRad;
        void main(){
          vec3 c = vec3(0.); float v = 0.;
          for(int i=0;i<24;i++){
            float a = float(i)*2.39996; float r = sqrt((float(i)+.5)/24.);
            vec2 uv = uSun + vec2(cos(a), sin(a))*r*uRad;
            if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) continue;
            c += min(texture2D(t, uv).rgb, vec3(4e4));
            v += texture2D(tDepth, uv).r >= .999999 ? 1. : 0.;
          }
          gl_FragColor = vec4(c/24., v/24.);
        }`,
      uniforms: { t: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uRad: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D tHdr, tBloom, tExp, tSun;
        uniform float uBloom, uTime, uComp, uAspect, uFlare, uSunOn, uWarp, uDamage, uGrain;
        uniform vec2 uSunUV;
        varying vec2 vUv;
        const mat3 S2R = mat3(vec3(.6274,.0691,.0164), vec3(.3293,.9195,.0880), vec3(.0433,.0113,.8956));
        const mat3 R2S = mat3(vec3(1.6605,-.1246,-.0182), vec3(-.5876,1.1329,-.1006), vec3(-.0728,-.0083,1.1187));
        const mat3 AIN = mat3(vec3(.856627153315983,.137318972929847,.11189821299995), vec3(.0951212405381588,.761241990602591,.0767994186031903), vec3(.0482516061458583,.101439036467562,.811302368396859));
        const mat3 AOUT = mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826), vec3(-.11060664309660323,1.157823702216272,-.11060664309660294), vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
        vec3 contrast(vec3 x){ vec3 x2 = x*x, x4 = x2*x2; return 15.5*x4*x2 - 40.14*x4*x + 31.96*x4 - 6.868*x2*x + .4298*x2 + .1191*x - .00232; }
        vec3 agx(vec3 c){
          c = S2R*c; c = AIN*c; c = max(c, 1e-10);
          c = clamp((log2(c) + 12.47393)/16.5, 0., 1.);
          c = contrast(c);
          float l = dot(c, vec3(.2126,.7152,.0722));
          c = l + (c - l)*1.16;           // a touch of saturation
          c = pow(max(c, 0.), vec3(1.1));
          c = AOUT*c;
          c = pow(max(vec3(0.), c), vec3(2.2));
          return clamp(R2S*c, 0., 1.);
        }
        vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
        float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
        void main(){
          vec2 uv = vUv;
          vec2 cc = uv - .5;
          // subtle chromatic aberration toward the edges
          float ca = dot(cc,cc)*.004 + uDamage*.01;
          vec3 hdr;
          hdr.r = texture2D(tHdr, uv - cc*ca).r;
          hdr.g = texture2D(tHdr, uv).g;
          hdr.b = texture2D(tHdr, uv + cc*ca).b;
          if(uWarp > 0.){
            vec3 acc = vec3(0.);
            for(int i=0;i<12;i++){ float k = 1. - float(i)*.018*uWarp; acc += texture2D(tHdr, .5 + cc*k).rgb; }
            hdr = mix(hdr, acc/12., clamp(uWarp,0.,1.));
          }
          vec3 bloom = texture2D(tBloom, uv).rgb;
          float E = texture2D(tExp, vec2(.5)).r * uComp;
          vec3 c = mix(hdr, bloom * (1./7.), uBloom);   // the additive up-chain sums 7 levels
          // lens glare from the star
          if(uSunOn > .5){
            vec4 sv = texture2D(tSun, vec2(.5));
            vec3 sc = sv.rgb * sv.a;
            vec2 d = (uv - uSunUV)*vec2(uAspect, 1.);
            float r = length(d);
            float ang = atan(d.y, d.x);
            float rays = pow(abs(cos(ang*3. + .4)), 220.) + pow(abs(cos(ang*4. + 1.3)), 300.)*.5;
            float star = (rays*exp(-r*16.)*.35 + exp(-r*40.)*.5) * .0012;
            vec3 fl = sc*star;
            // ghosts mirrored through the centre
            vec2 axis = (vec2(.5) - uSunUV);
            for(int i=0;i<5;i++){
              float fi = float(i);
              float tpos = .35 + fi*.42;
              vec2 gp = uSunUV + axis*tpos*2.;
              float gr = length((uv - gp)*vec2(uAspect,1.));
              float size = .02 + fract(fi*.37)*.06;
              float g = smoothstep(size, size*.6, gr) * .000025 * (1. + fi*.2);
              vec3 tint = .5 + .5*cos(vec3(0.,2.,4.) + fi*1.7);
              fl += sc*g*tint;
            }
            float halo = exp(-pow((length((uv - (uSunUV + axis*1.0))*vec2(uAspect,1.)) - .32)*30., 2.)) * .000008;
            fl += sc*halo*vec3(.6,.8,1.);
            c += fl*uFlare;
          }
          c *= E;
          // damage / hazard vignette
          float vig = smoothstep(1.15, .35, length(cc*vec2(1.,.85))*1.4);
          c *= mix(.62, 1., vig);
          c += uDamage*vec3(.35,.02,.0)*(1.-vig)*.6;
          vec3 o = agx(c);
          o = srgb(o);
          o += (h12(gl_FragCoord.xy + fract(uTime)*311.) - .5)*uGrain;
          gl_FragColor = vec4(o, 1.);
        }`,
      uniforms: {
        tHdr: { value: null }, tBloom: { value: null }, tExp: { value: null }, tSun: { value: null },
        uBloom: { value: 0.05 }, uTime: { value: 0 }, uComp: { value: 1 }, uAspect: { value: 1 }, uFlare: { value: 1 },
        uSunOn: { value: 0 }, uSunUV: { value: new THREE.Vector2() }, uWarp: { value: 0 }, uDamage: { value: 0 }, uGrain: { value: 0.012 },
      },
      depthTest: false, depthWrite: false,
    });

    // ---- screen-space ambient occlusion (normal-oriented hemisphere, half resolution) ----
    const DEPTH_GLSL = /* glsl */`
      uniform sampler2D tDepth; uniform float uLogFar; uniform vec2 uTanFov;
      float linW(vec2 uv){ return exp2(texture2D(tDepth, uv).r * uLogFar) - 1.; }
      vec3 vpos(vec2 uv){ float w = linW(uv); return vec3((uv*2.-1.)*uTanFov*w, -w); }
    `;
    this.aoMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      defines: { AO_N: 12 },
      fragmentShader: DEPTH_GLSL + /* glsl */`
        uniform vec2 texel; uniform float uTime;
        varying vec2 vUv;
        void main(){
          vec3 P = vpos(vUv);
          float w = -P.z;
          if(w > 260.){ gl_FragColor = vec4(1.); return; }
          vec3 pr = vpos(vUv + vec2(texel.x,0.)), pl = vpos(vUv - vec2(texel.x,0.));
          vec3 pu = vpos(vUv + vec2(0.,texel.y)), pd = vpos(vUv - vec2(0.,texel.y));
          vec3 dx = abs(pr.z - P.z) < abs(P.z - pl.z) ? pr - P : P - pl;
          vec3 dy = abs(pu.z - P.z) < abs(P.z - pd.z) ? pu - P : P - pd;
          vec3 N = normalize(cross(dx, dy));
          if(dot(N, P) > 0.) N = -N;
          // per-pixel rotation (interleaved gradient noise)
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          float rot = ign * 6.2831853;
          vec3 T = normalize(abs(N.y) < .9 ? cross(N, vec3(0.,1.,0.)) : cross(N, vec3(1.,0.,0.)));
          vec3 B = cross(N, T);
          float R = clamp(.55 + w*.012, .55, 2.6);
          float occ = 0.;
          for(int i=0;i<AO_N;i++){
            float fi = float(i) + .5;
            float a = fi*2.39996323 + rot;
            float r = sqrt(fi/float(AO_N));
            float h = sqrt(max(0., 1. - r*r));
            vec3 d = (T*cos(a)*r + B*sin(a)*r + N*h) * mix(.15, 1., fract(fi*.618 + ign));
            vec3 S = P + N*.02*w*.02 + d*R;
            vec2 uv = (S.xy/(-S.z)/uTanFov)*.5 + .5;
            if(uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) continue;
            float sw = linW(uv);
            float dz = -S.z - sw;
            occ += step(.03 + w*.0015, dz) * smoothstep(0., 1., R*1.6/max(dz, 1e-3) - 1.);
          }
          float ao = 1. - occ/float(AO_N);
          ao = mix(1., ao, 1. - smoothstep(140., 260., w));
          gl_FragColor = vec4(ao, w, 0., 1.);
        }`,
      uniforms: { tDepth: { value: null }, uLogFar: { value: 1 }, uTanFov: { value: new THREE.Vector2() }, texel: { value: new THREE.Vector2() }, uTime: { value: 0 } },
      depthTest: false, depthWrite: false,
    });
    this.aoBlurMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
        void main(){
          vec2 c = texture2D(t, vUv).rg;
          float s = c.r*.2270270270, ws = .2270270270;
          for(int i=1;i<=4;i++){
            float fi = float(i);
            float k = i==1 ? .1945945946 : i==2 ? .1216216216 : i==3 ? .0540540541 : .0162162162;
            vec2 a = texture2D(t, vUv + dir*fi).rg, b = texture2D(t, vUv - dir*fi).rg;
            float wa = k * exp(-abs(a.g - c.g)/(c.g*.03 + .05)), wb = k * exp(-abs(b.g - c.g)/(c.g*.03 + .05));
            s += a.r*wa + b.r*wb; ws += wa + wb;
          }
          gl_FragColor = vec4(s/ws, c.g, 0., 1.);
        }`,
      uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
    });
    this.aoApplyMat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: /* glsl */`
        uniform sampler2D t, tAo; uniform float uStr; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(t, vUv);
          float ao = texture2D(tAo, vUv).r;
          ao = pow(clamp(ao, 0., 1.), uStr);
          gl_FragColor = vec4(c.rgb*ao, c.a);
        }`,
      uniforms: { t: { value: null }, tAo: { value: null }, uStr: { value: 1.6 } },
      depthTest: false, depthWrite: false,
    });

    this.lum = rt(1, 1); this.expA = rt(1, 1); this.expB = rt(1, 1); this.sunVis = rt(1, 1);
    this.lum.texture.type = THREE.FloatType;
    this.resetExposure = true;
    this.w = 0; this.h = 0;
  }

  setQuality(q) { this.q = q; this.w = 0; }

  setSize(cw, ch) {
    const s = this.q.renderScale;
    const w = Math.max(2, Math.floor(cw * s)), h = Math.max(2, Math.floor(ch * s));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    for (const t of [this.scene, this.a, this.b, this.aoA, this.aoB, ...(this.mips || [])]) if (t) t.dispose();
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    depthTexture.format = THREE.DepthFormat;
    this.scene = rt(w, h, { depth: true, samples: this.q.msaa, depthTexture });
    this.a = rt(w, h, { depth: true });
    this.b = rt(w, h, { depth: true });
    const aw = Math.max(2, w >> 1), ah = Math.max(2, h >> 1);
    this.aoA = rt(aw, ah); this.aoB = rt(aw, ah);
    this.mips = [];
    let mw = w, mh = h;
    for (let i = 0; i < 7; i++) {
      mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
      this.mips.push(rt(mw, mh));
    }
  }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.quad, this.cam);
  }

  // atmos: array of {material} ordered far -> near.  vm: {scene, camera} overlay
  render(scene, camera, atmos, vm, dt, sun) {
    const r = this.r;
    this.time += dt;
    r.autoClear = false;
    r.setRenderTarget(this.scene);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, false);
    r.render(scene, camera);

    // atmosphere composites (ping-pong)
    let src = this.scene.texture;
    let dst = this.a;
    const logFar = Math.log2(camera.far + 1);
    const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const rot = new THREE.Matrix3().setFromMatrix4(camera.matrixWorld);
    const tanFov = new THREE.Vector2(tanY * camera.aspect, tanY);
    if (this.q.ao) {
      const au = this.aoMat.uniforms;
      if (this.aoMat.defines.AO_N !== this.q.ao) { this.aoMat.defines.AO_N = this.q.ao; this.aoMat.needsUpdate = true; }
      au.tDepth.value = this.scene.depthTexture; au.uLogFar.value = logFar; au.uTanFov.value.copy(tanFov);
      au.texel.value.set(1 / this.aoA.width, 1 / this.aoA.height);
      this.pass(this.aoMat, this.aoA);
      const bu = this.aoBlurMat.uniforms;
      bu.t.value = this.aoA.texture; bu.dir.value.set(1.5 / this.aoA.width, 0); this.pass(this.aoBlurMat, this.aoB);
      bu.t.value = this.aoB.texture; bu.dir.value.set(0, 1.5 / this.aoA.height); this.pass(this.aoBlurMat, this.aoA);
      const ap = this.aoApplyMat.uniforms;
      ap.t.value = src; ap.tAo.value = this.aoA.texture;
      this.pass(this.aoApplyMat, dst);
      src = dst.texture; dst = this.b;
    } else if (atmos.length === 0) {
      this.copyMat.uniforms.t.value = src;
      this.pass(this.copyMat, dst);
      src = dst.texture; dst = this.b;
    }
    for (const at of atmos) {
      const u = at.material.uniforms;
      u.tScene.value = src;
      u.tDepth.value = this.scene.depthTexture;
      u.uLogFar.value = logFar;
      u.uTanFov.value.set(tanY * camera.aspect, tanY);
      u.uCamRot.value.copy(rot);
      this.pass(at.material, dst);
      src = dst.texture;
      dst = dst === this.a ? this.b : this.a;
    }
    const hdrRT = src === this.a.texture ? this.a : this.b;

    // first-person overlay (tool, beams) on top of the composite
    if (vm && vm.scene.children.length) {
      r.setRenderTarget(hdrRT);
      r.clearDepth();
      r.render(vm.scene, vm.camera);
    }

    // sun visibility / glare colour
    const fm = this.finalMat.uniforms;
    fm.uSunOn.value = sun && sun.onScreen ? 1 : 0;
    if (sun && sun.onScreen) {
      const su = this.sunVisMat.uniforms;
      su.t.value = hdrRT.texture; su.tDepth.value = this.scene.depthTexture;
      su.uSun.value.copy(sun.uv); su.uRad.value.set(sun.radUV / camera.aspect, sun.radUV);
      this.pass(this.sunVisMat, this.sunVis);
      fm.uSunUV.value.copy(sun.uv);
    }

    // eye adaptation
    this.lumMat.uniforms.t.value = hdrRT.texture;
    this.pass(this.lumMat, this.lum);
    const am = this.adaptMat.uniforms;
    am.tLum.value = this.lum.texture; am.tPrev.value = this.expA.texture;
    am.dt.value = Math.min(dt, 0.1);
    am.reset.value = this.resetExposure ? 1 : 0;
    am.maxE.value += (this.maxExposure - am.maxE.value) * (this.resetExposure ? 1 : Math.min(1, dt * 2));
    this.resetExposure = false;
    this.pass(this.adaptMat, this.expB);
    [this.expA, this.expB] = [this.expB, this.expA];

    // bloom
    const dm = this.downMat.uniforms;
    let s = hdrRT.texture, sw = this.w, sh = this.h;
    for (let i = 0; i < this.mips.length; i++) {
      dm.t.value = s; dm.texel.value.set(1 / sw, 1 / sh); dm.first.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, this.mips[i]);
      s = this.mips[i].texture; sw = this.mips[i].width; sh = this.mips[i].height;
    }
    const um = this.upMat.uniforms;
    for (let i = this.mips.length - 1; i > 0; i--) {
      um.t.value = this.mips[i].texture;
      um.texel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      this.pass(this.upMat, this.mips[i - 1]);
    }

    // final
    fm.tHdr.value = hdrRT.texture; fm.tBloom.value = this.mips[0].texture; fm.tExp.value = this.expA.texture; fm.tSun.value = this.sunVis.texture;
    fm.uTime.value = this.time; fm.uComp.value = this.exposureComp; fm.uAspect.value = camera.aspect;
    fm.uFlare.value = this.flareStrength; fm.uWarp.value = this.warp; fm.uDamage.value = this.damage;
    this.pass(this.finalMat, null);
  }
}

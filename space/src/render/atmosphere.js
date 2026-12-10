// Physically based atmospheric scattering (Rayleigh + Mie + ozone) with a precomputed
// transmittance LUT, volumetric cloud shell and aerial perspective applied as a
// full-screen pass over the HDR scene using its (logarithmic) depth buffer.
import * as THREE from 'three';

export const ATMO_GLSL = /* glsl */`
uniform vec3 uRo;          // camera position relative to planet centre (world axes)
uniform float uRp, uRa;    // planet / atmosphere radius
uniform vec3 uBetaR, uBetaM, uMieAbs, uBetaO;
uniform float uHr, uHm, uG;
uniform vec3 uSunDir;      // unit, towards the star
uniform vec3 uSunE;        // star irradiance at the planet
uniform sampler2D uTrans;
#define PI 3.14159265

vec2 rsi(vec3 ro, vec3 rd, float r){
  float b = dot(ro, rd);
  vec3 pc = ro - b*rd;
  float d = r*r - dot(pc, pc);
  if(d < 0.) return vec2(1e30, -1e30);
  d = sqrt(d);
  return vec2(-b - d, -b + d);
}
vec3 transLUT(float h, float mu){
  vec2 uv = vec2(mu*.5+.5, sqrt(clamp(h/(uRa-uRp), 0., 1.)));
  return texture2D(uTrans, uv).rgb;
}
float ozone(float h){ return max(0., 1. - abs(h - uHr*3.1)/(uHr*1.9)); }
vec3 extinction(float h){
  float dR = exp(-h/uHr), dM = exp(-h/uHm);
  return uBetaR*dR + (uBetaM + uMieAbs)*dM + uBetaO*ozone(h);
}
float phaseR(float mu){ return 3./(16.*PI)*(1.+mu*mu); }
float phaseM(float mu, float g){
  float g2 = g*g;
  return 3./(8.*PI) * ((1.-g2)*(1.+mu*mu)) / ((2.+g2)*pow(max(1.+g2-2.*g*mu, 1e-4), 1.5));
}
float hg(float mu, float g){ float g2 = g*g; return (1.-g2)/(4.*PI*pow(max(1.+g2-2.*g*mu,1e-4),1.5)); }
`;

export const CLOUD_GLSL = /* glsl */`
precision highp sampler3D;
uniform sampler3D uNoise3D;
uniform mat3 uPlanetRotInv;
uniform float uCloudBase, uCloudTop, uCloudCov, uCloudDens;
uniform vec3 uCloudCol, uWind;
float remap(float x, float a, float b, float c, float d){ return c + (x-a)/(b-a)*(d-c); }
float cloudDensity(vec3 p, bool detail){
  float r = length(p);
  float hn = (r - uCloudBase)/(uCloudTop - uCloudBase);
  if(hn < 0. || hn > 1.) return 0.;
  vec3 ql = uPlanetRotInv * p;
  vec3 q = ql + uWind;
  vec4 cv = texture(uNoise3D, q*(1./97000.) + .31);
  // the weather field shears the cloud shapes into fronts and swirls (no extra fetch)
  vec4 sh = texture(uNoise3D, q*(1./15500.) + (cv.rga - .5)*vec3(1.6, .5, 1.6));
  // circulation bands: wet equator, dry subtropics, stormy mid-latitudes
  float ls = abs(ql.y)/r;
  float bands = .1*exp(-ls*ls*70.) - .17*exp(-pow((ls-.45)/.15, 2.)) + .13*exp(-pow((ls-.78)/.14, 2.));
  float cov = clamp(uCloudCov + (cv.b-.5)*1.35 + (cv.r-.5)*.55 + bands, 0., 1.);
  float prof = smoothstep(0., .12, hn) * smoothstep(1., .5 - cov*.25, hn);
  float base = (sh.r*.75 + sh.a*.25);
  float d = remap(base*prof, 1.-cov, 1., 0., 1.);
  if(d <= 0.) return 0.;
  if(detail){
    vec4 dt = texture(uNoise3D, q*(1./2600.) + vec3(uWind.y*.0003));
    d = remap(d, dt.g*.42*(1.-hn*.4), 1., 0., 1.);
  }
  return clamp(d, 0., 1.) * uCloudDens;
}
// cheap shadow factor for terrain: optical depth through a vertical column of cloud
float cloudShadow(vec3 p, vec3 sunDir){
  vec3 up = normalize(p);
  float mu = max(dot(up, sunDir), .05);
  float mid = mix(uCloudBase, uCloudTop, .4);
  float t = (mid - length(p)) / mu;
  if(t < 0.) return 1.;
  float d = cloudDensity(p + sunDir*t, false);
  return exp(-d * (uCloudTop-uCloudBase) * .0035);
}
`;

const VS_FULL = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// ---- transmittance LUT ----
export function bakeTransmittance(renderer, U) {
  const rt = new THREE.WebGLRenderTarget(256, 64, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS_FULL,
    fragmentShader: ATMO_GLSL + /* glsl */`
      varying vec2 vUv;
      void main(){
        float mu = vUv.x*2.-1.;
        float h = vUv.y*vUv.y*(uRa-uRp);
        vec3 ro = vec3(0., uRp + h, 0.);
        vec3 rd = vec3(sqrt(max(0., 1.-mu*mu)), mu, 0.);
        float t1 = rsi(ro, rd, uRa).y;
        vec3 od = vec3(0.);
        const int N = 48;
        float dt = t1/float(N);
        for(int i=0;i<N;i++){
          vec3 p = ro + rd*(float(i)+.5)*dt;
          od += extinction(max(length(p)-uRp, 0.))*dt;
        }
        // soft planet shadow (sun has an angular size)
        float r = uRp + h;
        float muH = -sqrt(max(0., 1. - (uRp*uRp)/(r*r)));
        float vis = smoothstep(-.012, .012, mu - muH);
        gl_FragColor = vec4(exp(-od)*vis, 1.);
      }`,
    uniforms: U, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(prev);
  mat.dispose(); quad.geometry.dispose();
  return rt;
}

export function makeAtmoUniforms(planet) {
  const A = planet.params.atmo;
  const R = planet.params.radius;
  const C = planet.params.clouds;
  const U = {
    uRo: { value: new THREE.Vector3() },
    uRp: { value: R },
    uRa: { value: R + A.height },
    uBetaR: { value: new THREE.Vector3(...A.betaR) },
    uBetaM: { value: new THREE.Vector3(...A.betaM) },
    uMieAbs: { value: new THREE.Vector3(...A.mieAbs) },
    uBetaO: { value: new THREE.Vector3(...A.betaO) },
    uHr: { value: A.Hr }, uHm: { value: A.Hm }, uG: { value: A.mieG },
    uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    uSunE: { value: new THREE.Vector3(1, 1, 1) },
    uTrans: { value: null },
    // clouds
    uNoise3D: { value: null },
    uPlanetRotInv: { value: new THREE.Matrix3() },
    uCloudBase: { value: C ? R + C.base : 0 },
    uCloudTop: { value: C ? R + C.base + C.thick : 0 },
    uCloudCov: { value: C ? C.coverage : 0 },
    uCloudDens: { value: C ? C.density : 0 },
    uCloudCol: { value: new THREE.Vector3(...(C ? C.color : [1, 1, 1])) },
    uWind: { value: new THREE.Vector3() },
  };
  return U;
}

// Full-screen composite for one planet. CLOUDS define enables the cloud shell.
export function makeAtmospherePass(U, clouds, quality) {
  const defines = { AN: quality.atmoSteps, CN: quality.cloudSteps };
  if (clouds) defines.CLOUDS = 1;
  return new THREE.ShaderMaterial({
    defines,
    vertexShader: VS_FULL,
    fragmentShader: ATMO_GLSL + CLOUD_GLSL + /* glsl */`
      uniform sampler2D tScene, tDepth;
      uniform float uLogFar;
      uniform vec2 uTanFov;
      uniform mat3 uCamRot;
      uniform float uScanR, uScanA;
      varying vec2 vUv;

      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }

      void main(){
        vec4 sc = texture2D(tScene, vUv);
        vec3 col = sc.rgb;
        float dz = texture2D(tDepth, vUv).r;
        vec3 vd = vec3((vUv.x*2.-1.)*uTanFov.x, (vUv.y*2.-1.)*uTanFov.y, -1.);
        float vlen = length(vd);
        vec3 rd = normalize(uCamRot * (vd/vlen));
        bool bg = dz >= .999999;
        float sceneT = bg ? 1e30 : (exp2(dz*uLogFar) - 1.) * vlen;
        vec3 ro = uRo;

        vec2 ta = rsi(ro, rd, uRa);
        if(ta.y < 0. || ta.x > ta.y){ gl_FragColor = vec4(col, 1.); return; }
        float tMax = sceneT;
        if(bg){ vec2 tp = rsi(ro, rd, uRp - 50.); if(tp.x > 0.) tMax = tp.x; }
        float t0 = max(ta.x, 0.), t1 = min(ta.y, tMax);
        float jit = ign(gl_FragCoord.xy);
        float mu = dot(rd, uSunDir);

        // ---------------- clouds ----------------
        vec3 cloudL = vec3(0.); float Tc = 1.; float tCloud = 1e30;
#ifdef CLOUDS
        {
          vec2 tOut = rsi(ro, rd, uCloudTop), tIn = rsi(ro, rd, uCloudBase);
          float r0 = length(ro);
          float cs = 0., ce = -1.;
          if(tOut.y > 0. && tOut.x < tOut.y){
            bool hitIn = tIn.x < tIn.y && tIn.x > 0.;
            if(r0 < uCloudBase){ cs = tIn.y; ce = tOut.y; }
            else if(r0 < uCloudTop){ cs = 0.; ce = hitIn ? tIn.x : tOut.y; }
            else { cs = tOut.x; ce = hitIn ? tIn.x : tOut.y; }
          }
          ce = min(ce, tMax);
          if(ce > cs){
            float len = ce - cs;
            float ds = len/float(CN);
            float t = cs + ds*jit;
            float wsum = 0., tsum = 0.;
            float thick = uCloudTop - uCloudBase;
            float ph = mix(hg(mu, .62), hg(mu, -.22), .35) + .03;
            for(int i=0;i<CN;i++){
              vec3 p = ro + rd*t;
              float d = cloudDensity(p, true);
              if(d > .002){
                // light march toward the sun
                float od = 0., ls = thick*.08; vec3 lp = p;
                for(int j=0;j<5;j++){ lp += uSunDir*ls; od += cloudDensity(lp, false)*ls; ls *= 1.7; }
                float r = length(p);
                vec3 up = p/r;
                vec3 sunT = transLUT(r - uRp, dot(up, uSunDir));
                float sigT = d*.0065;
                float beer = exp(-od*.0065) + .25*exp(-od*.0065*.22);
                float powder = 1. - exp(-sigT*thick*.5);
                vec3 L = uSunE*sunT*(beer*ph*mix(1., powder*2., .35));
                float hn = (r-uCloudBase)/thick;
                vec3 amb = uSunE*sunT*vec3(.30,.38,.52)*(.06 + .1*hn);
                vec3 S = (L + amb) * uCloudCol * sigT;
                float Ts = exp(-sigT*ds);
                vec3 Sint = (S - S*Ts)/max(sigT, 1e-7);
                cloudL += Tc*Sint;
                float dT = Tc*(1.-Ts);
                tsum += t*dT; wsum += dT;
                Tc *= Ts;
                if(Tc < .01) break;
              }
              t += ds;
            }
            if(wsum > 0.) tCloud = tsum/wsum;
          }
        }
#endif
        if(t1 <= t0){ gl_FragColor = vec4(col*Tc + cloudL, 1.); return; }

        // ---------------- atmosphere ----------------
        float dt = (t1 - t0)/float(AN);
        vec3 od = vec3(0.);
        vec3 sumR = vec3(0.), sumM = vec3(0.);
        vec3 Tatc = vec3(1.);
        bool passed = tCloud > 1e29;
        for(int i=0;i<AN;i++){
          float t = t0 + (float(i)+jit)*dt;
          vec3 p = ro + rd*t;
          float r = length(p);
          float h = max(r - uRp, 0.);
          float dR = exp(-h/uHr), dM = exp(-h/uHm);
          vec3 e = (uBetaR*dR + (uBetaM+uMieAbs)*dM + uBetaO*ozone(h))*dt;
          vec3 Tv = exp(-(od + e*.5));
          od += e;
          if(!passed && t > tCloud){ passed = true; Tatc = exp(-od); }
          vec3 Ts = transLUT(h, dot(p/r, uSunDir));
          float cw = (tCloud < 1e29 && t > tCloud) ? Tc : 1.;
          sumR += Tv*Ts*dR*dt*cw;
          sumM += Tv*Ts*dM*dt*cw;
        }
        if(!passed) Tatc = exp(-od);
        vec3 T = exp(-od);
        vec3 ins = uSunE*(sumR*uBetaR*phaseR(mu) + sumM*uBetaM*phaseM(mu, uG));
        ins += uSunE*(sumR*uBetaR + sumM*uBetaM)*.045; // crude multiple scattering
        vec3 outc = col*T*Tc + ins + cloudL*Tatc;
        gl_FragColor = vec4(outc, 1.);
      }`,
    uniforms: {
      ...U,
      tScene: { value: null }, tDepth: { value: null },
      uLogFar: { value: 1 }, uTanFov: { value: new THREE.Vector2(1, 1) },
      uCamRot: { value: new THREE.Matrix3() },
      uScanR: { value: 0 }, uScanA: { value: 0 },
    },
    depthTest: false, depthWrite: false,
  });
}

// Sky dome used for the environment (IBL) capture: same physics, no clouds.
export function makeEnvSkyMaterial(U) {
  return new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: ATMO_GLSL + /* glsl */`
      uniform vec3 uGroundAlb;
      uniform float uInside;
      varying vec3 vDir;
      void main(){
        vec3 rd = normalize(vDir);
        vec3 ro = uRo;
        vec3 col = vec3(0.);
        vec2 tp = rsi(ro, rd, uRp);
        vec2 ta = rsi(ro, rd, uRa);
        float tMax = ta.y;
        if(tp.x > 0. && tp.x < tp.y){
          tMax = tp.x;
          vec3 gp = ro + rd*tp.x; vec3 n = normalize(gp);
          vec3 Ts = transLUT(0., dot(n, uSunDir));
          col = uGroundAlb * uSunE * Ts * max(dot(n, uSunDir), 0.) / PI;
          col += uGroundAlb * uSunE * Ts * .04;
        }
        if(ta.y > 0. && ta.x < ta.y){
          float t0 = max(ta.x, 0.), t1 = tMax;
          const int N = 14;
          float dt = (t1-t0)/float(N);
          vec3 od = vec3(0.), sR = vec3(0.), sM = vec3(0.);
          for(int i=0;i<N;i++){
            float t = t0 + (float(i)+.5)*dt;
            vec3 p = ro + rd*t; float r = length(p); float h = max(r-uRp, 0.);
            float dR = exp(-h/uHr), dM = exp(-h/uHm);
            vec3 e = (uBetaR*dR + (uBetaM+uMieAbs)*dM + uBetaO*ozone(h))*dt;
            vec3 Tv = exp(-(od + e*.5)); od += e;
            vec3 Ts = transLUT(h, dot(p/r, uSunDir));
            sR += Tv*Ts*dR*dt; sM += Tv*Ts*dM*dt;
          }
          float mu = dot(rd, uSunDir);
          col = col*exp(-od) + uSunE*(sR*uBetaR*phaseR(mu) + sM*uBetaM*phaseM(mu, uG*.6)) + uSunE*(sR*uBetaR+sM*uBetaM)*.05;
        }
        gl_FragColor = vec4(col, 1.);
      }`,
    uniforms: { ...U, uGroundAlb: { value: new THREE.Vector3(0.1, 0.1, 0.1) }, uInside: { value: 1 } },
    side: THREE.BackSide, depthTest: false, depthWrite: false,
  });
}

// ---- CPU side: transmittance toward the sun for direct lighting ----
export function sunTransmittanceCPU(planet, rel /* camera - centre (Vector3) */, sunDir, out) {
  const A = planet.params.atmo;
  const R = planet.params.radius;
  if (!A) { out.set(1, 1, 1); return out; }
  const Ra = R + A.height;
  const r = rel.length();
  if (r > Ra) { out.set(1, 1, 1); return out; }
  const ux = rel.x / r, uy = rel.y / r, uz = rel.z / r;
  const mu = ux * sunDir.x + uy * sunDir.y + uz * sunDir.z;
  const muH = -Math.sqrt(Math.max(0, 1 - (R * R) / (r * r)));
  const vis = smoothstep(-0.012, 0.012, mu - muH);
  // integrate to atmosphere exit
  const b = rel.x * sunDir.x + rel.y * sunDir.y + rel.z * sunDir.z;
  const c = r * r - Ra * Ra;
  const t1 = -b + Math.sqrt(Math.max(0, b * b - c));
  const N = 24, dt = t1 / N;
  let o0 = 0, o1 = 0, o2 = 0;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) * dt;
    const px = rel.x + sunDir.x * t, py = rel.y + sunDir.y * t, pz = rel.z + sunDir.z * t;
    const h = Math.max(0, Math.hypot(px, py, pz) - R);
    const dR = Math.exp(-h / A.Hr), dM = Math.exp(-h / A.Hm);
    const oz = Math.max(0, 1 - Math.abs(h - A.Hr * 3.1) / (A.Hr * 1.9));
    o0 += (A.betaR[0] * dR + (A.betaM[0] + A.mieAbs[0]) * dM + A.betaO[0] * oz) * dt;
    o1 += (A.betaR[1] * dR + (A.betaM[1] + A.mieAbs[1]) * dM + A.betaO[1] * oz) * dt;
    o2 += (A.betaR[2] * dR + (A.betaM[2] + A.mieAbs[2]) * dM + A.betaO[2] * oz) * dt;
  }
  out.set(Math.exp(-o0) * vis, Math.exp(-o1) * vis, Math.exp(-o2) * vis);
  return out;
}

function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

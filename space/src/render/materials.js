// Material patches on top of three.js PBR: per-fragment sun transmittance through the
// atmosphere, cloud shadows, planet shadow and the procedural terrain / ocean surfaces.
import * as THREE from 'three';
import { CLOUD_GLSL } from './atmosphere.js';

// Uniforms every lit material receives. One object per planet for terrain; a shared
// "local" object (nearest planet) for props, ship and the tool.
// Cascaded sun shadow split, shared by every lit material (near cascade centre + radius, world space)
export const CSM = { uCsmC: { value: new THREE.Vector3() }, uCsmR: { value: 30 } };

export function makeLightUniforms() {
  return {
    uCsmC: CSM.uCsmC, uCsmR: CSM.uCsmR,
    uPlanetPos: { value: new THREE.Vector3(0, -1e9, 0) },
    uPlRp: { value: 1 }, uPlRa: { value: 1 },
    uPlTrans: { value: null },
    uHasAtmo: { value: 0 },
    uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
    uCamDayK: { value: 1 },
    uNightAmb: { value: new THREE.Vector3(0.0025, 0.003, 0.0045) },
    uCloudOn: { value: 0 },
    uTime: { value: 0 },
    // cloud shadow
    uNoise3D: { value: null },
    uPlanetRotInv: { value: new THREE.Matrix3() },
    uCloudBase: { value: 0 }, uCloudTop: { value: 1 }, uCloudCov: { value: 0 }, uCloudDens: { value: 0 },
    uCloudCol: { value: new THREE.Vector3(1, 1, 1) }, uWind: { value: new THREE.Vector3() },
  };
}

const PL_GLSL = /* glsl */`
uniform vec3 uPlanetPos; uniform float uPlRp, uPlRa; uniform sampler2D uPlTrans; uniform float uHasAtmo;
uniform vec3 uSunDirW; uniform float uCamDayK; uniform vec3 uNightAmb; uniform float uCloudOn; uniform float uTime;
varying vec3 vWPos;
` + CLOUD_GLSL + /* glsl */`
vec3 plSunT(vec3 wp){
  vec3 pl = wp - uPlanetPos;
  float r = length(pl);
  float mu = dot(pl/r, uSunDirW);
  vec3 T;
  if(uHasAtmo > .5){
    vec2 uv = vec2(mu*.5+.5, sqrt(clamp((r-uPlRp)/(uPlRa-uPlRp), 0., 1.)));
    T = texture2D(uPlTrans, uv).rgb;
  } else {
    float muH = -sqrt(max(0., 1. - (uPlRp*uPlRp)/(r*r)));
    T = vec3(smoothstep(-.006, .006, mu - muH));
  }
  if(uCloudOn > .5) T *= cloudShadow(pl, uSunDirW);
  return T;
}
uniform vec3 uCsmC; uniform float uCsmR;
// blend weight of cascade i: 0 = near map, 1 = far map, others (lamps) untouched
float plCsm(int i){
  vec3 d = vWPos - uCsmC;
  vec3 dl = d - uSunDirW*dot(d, uSunDirW);
  float w0 = 1. - smoothstep(uCsmR*.7, uCsmR*.93, length(dl));
  return i == 0 ? w0 : (i == 1 ? 1. - w0 : 1.);
}
float plDayK(vec3 wp){
  vec3 pl = wp - uPlanetPos;
  return smoothstep(-.3, .08, dot(normalize(pl), uSunDirW));
}
`;

// lights_fragment_begin with the sun attenuated by the atmosphere and the two shadow cascades blended
const LFB = (() => {
  const src = THREE.ShaderChunk.lights_fragment_begin;
  const k = src.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )');
  const head = src.slice(0, k);
  let dir = src.slice(k);
  dir = dir.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= plT;');
  dir = dir.replace('RE_Direct( directLight,', 'directLight.color *= plCsm( UNROLLED_LOOP_INDEX ); RE_Direct( directLight,');
  return head + dir;
})();

// Patch a MeshStandard/Physical material. ext = { uniforms, vertexPars, vertexMain, fragmentPars,
// fragmentColor (replaces map_fragment), fragmentNormal (after normal_fragment_maps), fragmentRough, fragmentEmissive }
export function patchLit(material, U, ext = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, ext.uniforms || {});
    let vs = shader.vertexShader;
    vs = vs.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\n' + (ext.vertexPars || ''));
    vs = vs.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 plW = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
      plW = instanceMatrix * plW;
      #endif
      vWPos = (modelMatrix * plW).xyz;
      ${ext.vertexMain || ''}`);
    if (ext.vertexBegin) vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + ext.vertexBegin);
    if (ext.vertexNormal) vs = vs.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + ext.vertexNormal);
    shader.vertexShader = vs;

    let fs = shader.fragmentShader;
    fs = fs.replace('#include <common>', '#include <common>\n' + PL_GLSL + (ext.fragmentPars || ''));
    if (ext.fragmentColor) fs = fs.replace('#include <map_fragment>', ext.fragmentColor);
    if (ext.fragmentAlpha) fs = fs.replace('#include <alphatest_fragment>', ext.fragmentAlpha + '\n#include <alphatest_fragment>');
    if (ext.fragmentRough) fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + ext.fragmentRough);
    if (ext.fragmentMetal) fs = fs.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + ext.fragmentMetal);
    if (ext.fragmentNormal) fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + ext.fragmentNormal);
    if (ext.fragmentEmissive) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + ext.fragmentEmissive);
    fs = fs.replace('#include <lights_fragment_begin>', '\nvec3 plT = plSunT(vWPos);\n' + LFB);
    fs = fs.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      {
        float ak = min(1., plDayK(vWPos) / max(uCamDayK, .05));
        #if defined( RE_IndirectDiffuse )
        iblIrradiance *= ak; irradiance *= ak; irradiance += uNightAmb;
        #endif
        #if defined( RE_IndirectSpecular )
        radiance *= ak;
        #endif
      }`);
    shader.fragmentShader = fs;
    if (ext.onShader) ext.onShader(shader);
  };
  material.customProgramCacheKey = () => (ext.key || 'pl') + material.type;
  return material;
}

// ---------------- terrain ----------------
export const TERRAIN_Q = { uTreeDist: { value: 2500 }, uGrassDist: { value: 55 } };
export function createTerrainMaterial(planet, tex, U) {
  const P = planet.params;
  const pal = P.pal;
  const v3 = (c) => new THREE.Vector3(c[0], c[1], c[2]);
  const isDesert = P.type === 'arid' ? 1 : 0;
  const isBarren = P.type === 'barren' ? 1 : 0;
  const TU = {
    tRock: { value: tex.rock }, tRockN: { value: tex.rockN }, tGround: { value: tex.ground }, tGroundN: { value: tex.groundN },
    uRockA: { value: v3(pal.rockA) }, uRockB: { value: v3(pal.rockB) }, uSoil: { value: v3(pal.soil) },
    uGrassDry: { value: v3(pal.grassDry) }, uGrassLush: { value: v3(pal.grassLush) },
    uSand: { value: v3(pal.sand) }, uSnow: { value: v3(pal.snow) },
    uSeaLevel: { value: P.seaLevel }, uHasSea: { value: P.sea === 'water' || P.sea === 'lava' ? 1 : 0 },
    uIce: { value: P.sea === 'ice' ? 1 : 0 }, uLava: { value: P.type === 'volcanic' ? 1 : 0 },
    uDesert: { value: isDesert }, uBarren: { value: isBarren },
    uScan: { value: new THREE.Vector4(0, 0, 0, -1) },
    // far-field forest canopy: beyond the drawn trees the ground takes on the colour of the canopy
    uCanopy: { value: v3(pal.leaf).multiplyScalar(1.25) }, uTreeK: { value: Math.min(1, (P.veg ? P.veg.tree : 0) * (P.veg && P.veg.treeKinds.length ? 1 : 0)) },
    uTreeDist: TERRAIN_Q.uTreeDist, uGrassDist: TERRAIN_Q.uGrassDist,
    uGrassK: { value: Math.min(1, P.veg ? P.veg.grass : 0) },
  };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 1 });
  patchLit(m, U, {
    key: 'terrain',
    uniforms: TU,
    vertexPars: 'attribute vec4 aData; attribute vec3 aTex; varying vec4 vData; varying vec3 vTex; varying vec3 vObjN;',
    vertexBegin: 'vData = aData; vTex = aTex; vObjN = normal;',
    fragmentPars: /* glsl */`
      uniform sampler2D tRock, tRockN, tGround, tGroundN;
      uniform vec3 uRockA, uRockB, uSoil, uGrassDry, uGrassLush, uSand, uSnow;
      uniform float uSeaLevel, uHasSea, uIce, uLava, uDesert, uBarren, uTreeK, uTreeDist, uGrassK, uGrassDist;
      uniform vec3 uCanopy;
      varying vec4 vData; varying vec3 vTex; varying vec3 vObjN;
      vec3 tN; float tRoughV; vec3 tEmis; float tRockW;
      vec3 whiteout(vec2 nX, vec2 nY, vec2 nZ, vec3 n, vec3 w, vec3 s){
        nX.x *= s.x; nY.x *= s.y; nZ.x *= -s.z;
        vec3 a = vec3(nX + n.zy, abs(n.x)*sqrt(max(0., 1.-dot(nX,nX))));
        vec3 b = vec3(nY + n.xz, abs(n.y)*sqrt(max(0., 1.-dot(nY,nY))));
        vec3 c = vec3(nZ + n.xy, abs(n.z)*sqrt(max(0., 1.-dot(nZ,nZ))));
        a.z *= s.x; b.z *= s.y; c.z *= s.z;
        return normalize(a.zyx*w.x + b.xzy*w.y + c.xyz*w.z);
      }
    `,
    fragmentColor: /* glsl */`
      {
        vec3 n = normalize(vObjN);
        vec3 s = vec3(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.);
        vec3 w = pow(abs(n), vec3(4.)); w /= (w.x + w.y + w.z);
        float dist = length(vWPos);
        float fadeN = 1. - smoothstep(60., 700., dist);
        float h = vData.x, moist = vData.y, slope = vData.z, temp = vData.w;
        vec3 pr = vTex/8., pR = vTex/32., pg = vTex/4.;
        vec2 rxs = vec2(pr.z*s.x, pr.y), rys = vec2(pr.x*s.y, pr.z), rzs = vec2(-pr.x*s.z, pr.y);
        vec2 rxl = vec2(pR.y, pR.z*s.x), ryl = vec2(pR.z, pR.x*s.y), rzl = vec2(pR.y, -pR.x*s.z);
        vec2 gxs = vec2(pg.z*s.x, pg.y), gys = vec2(pg.x*s.y, pg.z), gzs = vec2(-pg.x*s.z, pg.y);
        vec4 rk = texture2D(tRock, rxs)*w.x + texture2D(tRock, rys)*w.y + texture2D(tRock, rzs)*w.z;
        vec4 rkL = texture2D(tRock, rxl)*w.x + texture2D(tRock, ryl)*w.y + texture2D(tRock, rzl)*w.z;
        vec4 gr = texture2D(tGround, gxs)*w.x + texture2D(tGround, gys)*w.y + texture2D(tGround, gzs)*w.z;
        // a second, rotated and larger copy of the ground texture hides tiling in the middle distance
        {
          vec3 pq = vTex/17.3 + 3.7;
          const mat2 RT = mat2(.8, -.6, .6, .8);
          vec4 grL = texture2D(tGround, RT*vec2(pq.z*s.x, pq.y))*w.x + texture2D(tGround, RT*vec2(pq.x*s.y, pq.z))*w.y + texture2D(tGround, RT*vec2(-pq.x*s.z, pq.y))*w.z;
          gr = mix(grL, gr, .4 + .45*fadeN);
        }
        float mac = texture(uNoise3D, vTex/1024.).a;
        float mac2 = texture(uNoise3D, vTex/192.).a;
        rk = mix(rkL, rk, .55 + .25*fadeN);
        // close-up detail: the same textures at a finer scale, faded in near the viewer
        float nearK = 1. - smoothstep(10., 42., dist);
        vec4 gd = vec4(.5), rd = vec4(.5);
        vec2 dxs = vec2(0.), dys = vec2(0.), dzs = vec2(0.), exs = vec2(0.), eys = vec2(0.), ezs = vec2(0.);
        if(nearK > 0.){
          vec3 pd = vTex/1.3 + 17.;
          dxs = vec2(pd.z*s.x, pd.y); dys = vec2(pd.x*s.y, pd.z); dzs = vec2(-pd.x*s.z, pd.y);
          gd = texture2D(tGround, dxs)*w.x + texture2D(tGround, dys)*w.y + texture2D(tGround, dzs)*w.z;
          vec3 pe = vTex/2.1 + 5.;
          exs = vec2(pe.z*s.x, pe.y); eys = vec2(pe.x*s.y, pe.z); ezs = vec2(-pe.x*s.z, pe.y);
          rd = texture2D(tRock, exs)*w.x + texture2D(tRock, eys)*w.y + texture2D(tRock, ezs)*w.z;
        }
        float mac3 = texture(uNoise3D, vTex/38.).a;

        vec3 rockCol = mix(uRockA, uRockB, clamp(rk.g*1.3 - .15 + (mac - .5)*.9, 0., 1.)) * (.45 + rk.r*1.05) * mix(.65, 1., rk.b);
        float lush = smoothstep(.25, .8, moist + (mac2 - .5)*.35);
        vec3 grassCol = mix(uGrassDry, uGrassLush, lush) * (.62 + gr.r*.75) * (.85 + (mac2-.5)*.4);
        vec3 soilCol = uSoil * (.55 + gr.g*.9);
        vec3 sandCol = uSand * (.78 + gr.b*.45) * (.92 + (mac-.5)*.25);
        vec3 snowCol = uSnow * (.86 + gr.a*.18);

        float veg = smoothstep(.18, .5, moist + (mac - .5)*.45 + (mac3 - .5)*.25) * smoothstep(-8., 3., temp) * (1. - uDesert*.85) * (1. - uBarren);
        vec3 base = mix(soilCol, grassCol, veg);
        float rough = mix(.97, .93, veg);
        float sandW = uDesert*(.75 + .25*smoothstep(.3, .7, mac)) + uBarren*.55*smoothstep(.35,.7,mac2);
        if(uHasSea > .5 && uLava < .5){
          float beach = 1. - smoothstep(1.2, 5. + mac*7., h - uSeaLevel);
          sandW = max(sandW, beach);
          float wet = 1. - smoothstep(0., 1.2, h - uSeaLevel);
          rough = mix(rough, .45, wet*beach);
          base *= mix(1., .55, wet);
        }
        base = mix(base, sandCol, clamp(sandW, 0., 1.));
        rough = mix(rough, .9, clamp(sandW,0.,1.));
        float rw0 = smoothstep(.86, .68, slope + (mac3 - .5)*.08);
        float rw = smoothstep(-.08, .08, rw0 - .5 + (rk.a - gr.g)*.55);
        rw = max(rw, uBarren*.25*smoothstep(.6, .9, rk.a));
        tRockW = rw;
        vec3 col = mix(base, rockCol, rw);
        rough = mix(rough, .82 - rk.b*.1, rw);
        // snow: cold and not too steep; collects in rock crevices first
        float snow = smoothstep(1., -7., temp + (mac - .5)*10.) * smoothstep(.55, .78, slope + (gr.a-.5)*.2 - (rk.a-.5)*.25*rw) * (1. - uBarren*.85);
        // distant forests: same density rule the worker uses to place trees, shown as canopy colour
        // where individual trees are no longer drawn (and, from orbit, as the green of wooded land)
        if(uTreeK > 0.){
          float wetT = smoothstep(.28, .72, moist + (mac2 - .5)*.2), warmT = smoothstep(-10., 4., temp);
          float dryT = uHasSea > .5 ? smoothstep(1.5, 4., h - uSeaLevel) : 1.;
          float forest = wetT * warmT * uTreeK * dryT * smoothstep(.84, .9, slope);
          float cov = clamp(forest * 2.2, 0., .92) * smoothstep(uTreeDist*.45, uTreeDist, dist);
          vec3 canopy = uCanopy * (.55 + mac3*.5) * (.8 + (mac2 - .5)*.5);
          col = mix(col, canopy, cov * (1. - snow) * (1. - rw));
          rough = mix(rough, .95, cov);
        }
        // soil under drawn grass is shaded by the blades (otherwise the ground reads brighter than the sward)
        float under = veg * uGrassK * smoothstep(.8, .84, slope) * (1. - smoothstep(uGrassDist*.7, uGrassDist*1.05, dist));
        col *= mix(1., .55, clamp(under, 0., 1.) * (1. - rw) * (1. - clamp(sandW, 0., 1.)));
        col = mix(col, snowCol, snow);
        rough = mix(rough, .55, snow);
        tEmis = vec3(0.);
        if(uIce > .5 && h < -.4){
          vec3 ice = mix(vec3(.55,.72,.82), vec3(.82,.9,.95), gr.a) * .9;
          float iceW = smoothstep(-.4, -1., h);
          col = mix(col, ice, iceW); rough = mix(rough, .12 + gr.b*.15, iceW);
        }
        if(uLava > .5){
          float lv = smoothstep(uSeaLevel + 40., uSeaLevel + 3., h) * smoothstep(.85, .2, rk.b + rw*.3);
          float pulse = .75 + .25*sin(uTime*.7 + mac*20.);
          tEmis = vec3(1., .28, .05) * lv * lv * 6. * pulse;
          col *= 1. - lv*.6;
        }
        // fine albedo breakup near the viewer
        float dLum = mix(mix(gd.g, gd.r, veg*(1.-sandW)), rd.r, rw);
        dLum = mix(dLum, gd.b, clamp(sandW,0.,1.)*(1.-rw));
        col *= mix(1., .62 + dLum*.76, nearK*(1. - snow*.6));
        col *= .9 + (mac3 - .5)*.35;
        diffuseColor.rgb = col;
        tRoughV = rough;
        // detail normal (per-projection blend of rock and ground maps, then whiteout)
        vec4 rnX = texture2D(tRockN, rxs), rnY = texture2D(tRockN, rys), rnZ = texture2D(tRockN, rzs);
        vec4 gnX = texture2D(tGroundN, gxs), gnY = texture2D(tGroundN, gys), gnZ = texture2D(tGroundN, gzs);
        float sandMix = clamp(sandW + snow, 0., 1.);
        vec2 nX = mix(mix(gnX.rg, gnX.ba, sandMix), (rnX.rg*.7 + rnX.ba*.3), rw)*2. - 1.;
        vec2 nY = mix(mix(gnY.rg, gnY.ba, sandMix), (rnY.rg*.7 + rnY.ba*.3), rw)*2. - 1.;
        vec2 nZ = mix(mix(gnZ.rg, gnZ.ba, sandMix), (rnZ.rg*.7 + rnZ.ba*.3), rw)*2. - 1.;
        float ns = fadeN * mix(.8, 1.2, rw) * (1. - snow*.5);
        if(nearK > 0.){
          vec4 dnX = texture2D(tGroundN, dxs), dnY = texture2D(tGroundN, dys), dnZ = texture2D(tGroundN, dzs);
          vec4 enX = texture2D(tRockN, exs), enY = texture2D(tRockN, eys), enZ = texture2D(tRockN, ezs);
          float k = nearK*.7;
          nX += (mix(mix(dnX.rg, dnX.ba, sandMix), enX.rg, rw)*2. - 1.)*k;
          nY += (mix(mix(dnY.rg, dnY.ba, sandMix), enY.rg, rw)*2. - 1.)*k;
          nZ += (mix(mix(dnZ.rg, dnZ.ba, sandMix), enZ.rg, rw)*2. - 1.)*k;
        }
        tN = whiteout(nX*ns, nY*ns, nZ*ns, n, w, s);
      }
    `,
    fragmentRough: 'roughnessFactor = tRoughV;',
    fragmentNormal: 'normal = normalize(normalMatrix * tN);',
    fragmentEmissive: 'totalEmissiveRadiance += tEmis;',
    onShader: (sh) => { sh.fragmentShader = 'uniform mat3 normalMatrix;\n' + sh.fragmentShader.replace('uniform mat3 normalMatrix;', ''); },
  });
  m.userData.TU = TU;
  return m;
}

// ---------------- ocean / lava ----------------
export function createLiquidMaterial(planet, tex, U) {
  const P = planet.params;
  const lava = P.sea === 'lava';
  const LU = {
    tWaterN: { value: tex.waterN },
    uDeep: { value: new THREE.Vector3(...P.pal.waterDeep) },
    uShallow: { value: new THREE.Vector3(...P.pal.waterShallow) },
  };
  const m = new THREE.MeshStandardMaterial({
    roughness: lava ? 0.85 : 0.04, metalness: 0, transparent: !lava, depthWrite: true,
    envMapIntensity: 1,
  });
  patchLit(m, U, {
    key: lava ? 'lava' : 'water',
    uniforms: LU,
    vertexPars: 'attribute float aDepth; attribute vec3 aTex; varying float vDepth; varying vec3 vTex; varying vec3 vObjN;',
    vertexBegin: 'vDepth = aDepth; vTex = aTex; vObjN = normal;',
    fragmentPars: /* glsl */`
      uniform sampler2D tWaterN; uniform vec3 uDeep, uShallow;
      varying float vDepth; varying vec3 vTex; varying vec3 vObjN;
      vec3 wN; float wRough; vec3 wEmis;
    `,
    fragmentColor: lava ? /* glsl */`
      {
        vec3 n = normalize(vObjN);
        vec3 w = pow(abs(n), vec3(4.)); w /= (w.x+w.y+w.z);
        vec3 p = vTex/40.;
        float t = uTime*.012;
        vec4 a = texture2D(tWaterN, p.zy + t)*w.x + texture2D(tWaterN, p.xz + t)*w.y + texture2D(tWaterN, p.xy + t)*w.z;
        vec4 b = texture2D(tWaterN, p.zy*.37 - t*.6)*w.x + texture2D(tWaterN, p.xz*.37 - t*.6)*w.y + texture2D(tWaterN, p.xy*.37 - t*.6)*w.z;
        float crust = smoothstep(.45, .62, a.r*.6 + b.g*.6 - .1);
        float heat = 1. - crust;
        diffuseColor.rgb = mix(vec3(.05,.03,.02), vec3(.12,.07,.05), crust);
        wEmis = mix(uShallow, uDeep, .5 + .5*sin(uTime*.4 + b.r*6.)) * heat * heat * 7.;
        wRough = .9;
        wN = n;
      }` : /* glsl */`
      {
        vec3 n = normalize(vObjN);
        vec3 s = sign(n + 1e-6);
        vec3 w = pow(abs(n), vec3(6.)); w /= (w.x+w.y+w.z);
        float dist = length(vWPos);
        vec2 nacc = vec2(0.);
        vec3 nn = vec3(0.);
        // five octaves of drifting wave normals: ripples near the viewer, swell patterns far away
        float farW = smoothstep(150., 900., dist);
        for(int i=0;i<5;i++){
          float sc = i==0 ? 9. : (i==1 ? 27. : (i==2 ? 3.1 : (i==3 ? 85. : 310.)));
          vec2 fl = (i==0 ? vec2(.8,.3) : (i==1 ? vec2(-.4,.7) : (i==2 ? vec2(.2,-.9) : (i==3 ? vec2(.5,.55) : vec2(-.3,.2))))) * uTime * (i==2 ? .18 : (i>2 ? .012 : .05));
          float wt = i==2 ? 1. - smoothstep(20.,120.,dist) : (i>2 ? farW : 1.);
          vec3 p = vTex/sc;
          vec2 a = (texture2D(tWaterN, p.zy + fl).rg*2.-1.);
          vec2 b = (texture2D(tWaterN, p.xz + fl).rg*2.-1.);
          vec2 c = (texture2D(tWaterN, p.xy + fl).rg*2.-1.);
          float amp = i==2 ? .45 : (i>2 ? .75 : 1.);
          vec3 tX = vec3(a*s.x*amp + n.zy, abs(n.x)); vec3 tY = vec3(b*s.y*amp + n.xz, abs(n.y)); vec3 tZ = vec3(c*s.z*amp + n.xy, abs(n.z));
          tX.z *= s.x; tY.z *= s.y; tZ.z *= s.z;
          nn += (tX.zyx*w.x + tY.xzy*w.y + tZ.xyz*w.z) * wt;
        }
        float flat0 = smoothstep(1500., 30000., dist);
        wN = normalize(mix(normalize(nn), n, flat0*.8));
        float d = max(vDepth, 0.);
        vec3 wc = mix(uShallow, uDeep, 1. - exp(-d*.12));
        diffuseColor.rgb = wc * .35;
        if(vDepth < -1.5) discard;
        float foam = smoothstep(.7, 0., d) * (.5 + .5*texture2D(tWaterN, vTex.xz/2. + uTime*.03).g) * .6;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), foam*.6);
        diffuseColor.a = clamp(smoothstep(0., 1.2, d) * .8 + .2*smoothstep(0.,4.,d) + foam*.3, 0., 1.);
        wRough = mix(.03, .1, farW) + flat0*.12 + foam*.5;
        wEmis = vec3(0.);
      }`,
    fragmentRough: 'roughnessFactor = wRough;',
    fragmentNormal: 'normal = normalize(normalMatrix * wN);',
    fragmentEmissive: 'totalEmissiveRadiance += wEmis;',
    onShader: (sh) => { sh.fragmentShader = 'uniform mat3 normalMatrix;\n' + sh.fragmentShader; },
  });
  return m;
}

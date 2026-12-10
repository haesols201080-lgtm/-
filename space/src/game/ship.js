// The player's scout ship: procedural PBR model, engine plumes, landing gear and an
// assisted 6-DOF flight model that works from hovering near the ground up to the
// distance-scaled pulse drive used between planets.
import * as THREE from 'three';
import { patchLit } from '../render/materials.js';

// ---------- materials ----------
function hullMaterial(U, tex, color, opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color, roughness: opts.rough ?? 0.38, metalness: opts.metal ?? 0.0,
    clearcoat: opts.clearcoat ?? 0.7, clearcoatRoughness: 0.12, envMapIntensity: 1.2,
  });
  patchLit(m, U, {
    key: 'hull' + (opts.key || ''),
    uniforms: { tPanel: { value: tex.panel }, tPanelN: { value: tex.panelN }, uDirt: { value: opts.dirt ?? 0.35 } },
    vertexPars: 'varying vec3 vOP; varying vec3 vON;',
    vertexBegin: 'vOP = position; vON = normal;',
    fragmentPars: /* glsl */`
      uniform sampler2D tPanel, tPanelN; uniform float uDirt;
      varying vec3 vOP; varying vec3 vON;
      vec3 hN; float hRough; float hClear;
    `,
    fragmentColor: /* glsl */`
      {
        vec3 n = normalize(vON);
        vec3 w = pow(abs(n), vec3(6.)); w /= (w.x+w.y+w.z);
        vec3 p = vOP / 3.2;
        vec4 a = texture2D(tPanel, p.zy)*w.x + texture2D(tPanel, p.xz)*w.y + texture2D(tPanel, p.xy)*w.z;
        vec3 base = diffuseColor.rgb * (.92 + a.a*.12);
        base *= 1. - a.r*.55;
        base = mix(base, base*.45 + vec3(.03,.025,.02), a.g*uDirt);
        diffuseColor.rgb = base;
        hRough = clamp(roughness + a.g*uDirt*.4 + a.r*.3, .05, 1.);
        hClear = (1. - a.g*uDirt)*(1. - a.r);
        vec2 nX = texture2D(tPanelN, p.zy).rg*2.-1., nY = texture2D(tPanelN, p.xz).rg*2.-1., nZ = texture2D(tPanelN, p.xy).rg*2.-1.;
        vec3 tX = vec3(nX + n.zy, n.x), tY = vec3(nY + n.xz, n.y), tZ = vec3(nZ + n.xy, n.z);
        hN = normalize(tX.zyx*w.x + tY.xzy*w.y + tZ.xyz*w.z);
      }`,
    fragmentRough: 'roughnessFactor = hRough;',
    fragmentNormal: 'normal = normalize(normalMatrix * hN);',
    onShader: (sh) => { sh.fragmentShader = 'uniform mat3 normalMatrix;\n' + sh.fragmentShader; },
  });
  return m;
}

function emissiveMaterial(color, intensity) {
  return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });
}

// ---------- geometry ----------
function lathe(profile, segs = 40) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, segs);
}

export function buildShipModel(U, tex) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hull = hullMaterial(U, tex, new THREE.Color(0.62, 0.6, 0.56), { key: 'w' });
  const accent = hullMaterial(U, tex, new THREE.Color(0.55, 0.16, 0.05), { key: 'a', dirt: 0.25 });
  const dark = hullMaterial(U, tex, new THREE.Color(0.06, 0.065, 0.07), { key: 'd', rough: 0.5, metal: 0.6, clearcoat: 0, dirt: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x55585c, metalness: 1, roughness: 0.32, envMapIntensity: 1.2 });
  patchLit(metal, U, { key: 'metal' });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x05080b, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, ior: 1.5, reflectivity: 0.9 });
  patchLit(glass, U, { key: 'glass' });

  // fuselage: lathe along Y, rotated so the nose points -Z
  const fus = lathe([[0, 6.6], [0.28, 6.2], [0.62, 5.2], [0.95, 3.8], [1.18, 2.2], [1.28, 0.4], [1.25, -1.6], [1.12, -3.4], [0.9, -4.8], [0.78, -5.4], [0, -5.5]]);
  fus.rotateX(-Math.PI / 2);
  fus.scale(1.18, 0.78, 1);
  const fm = new THREE.Mesh(fus, hull);
  body.add(fm);
  // dorsal spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 6.5, 1, 1, 1), hull);
  spine.position.set(0, 0.9, -0.2);
  body.add(spine);
  const spineCap = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 6.5, 16, 1), hull);
  spineCap.rotation.x = Math.PI / 2; spineCap.position.set(0, 1.15, -0.2); spineCap.scale.set(1, 1, 0.6);
  body.add(spineCap);
  // canopy
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  can.scale.set(0.82, 0.62, 2.1); can.position.set(0, 0.62, -3.2);
  body.add(can);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.06, 8, 40, Math.PI), dark);
  frame.rotation.set(0, Math.PI / 2, 0); frame.scale.set(1, 0.76, 1); frame.position.set(0, 0.62, -2.6);
  body.add(frame);

  // wings: swept planform extruded thin with bevels
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 2.2); wingShape.lineTo(5.6, -0.6); wingShape.lineTo(6.0, -1.6); wingShape.lineTo(5.2, -2.0); wingShape.lineTo(0, -2.6); wingShape.lineTo(0, 2.2);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.08, bevelSegments: 2 });
  wingGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, hull);
    w.scale.set(side, 1, 1);
    w.position.set(side * 0.9, -0.05, 0.8);
    w.rotation.z = side * 0.06;
    body.add(w);
    // accent stripe on the leading edge
    const stripeShape = new THREE.Shape();
    stripeShape.moveTo(0, 2.2); stripeShape.lineTo(5.6, -0.6); stripeShape.lineTo(5.4, -1.0); stripeShape.lineTo(0, 1.4);
    const sg = new THREE.ExtrudeGeometry(stripeShape, { depth: 0.18, bevelEnabled: false });
    sg.rotateX(Math.PI / 2);
    const st = new THREE.Mesh(sg, accent);
    st.scale.set(side, 1, 1); st.position.set(side * 0.9, 0.03, 0.8); st.rotation.z = side * 0.06;
    body.add(st);
    // wingtip fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 1.8), dark);
    fin.position.set(side * 6.55, 0.45, 2.3); fin.rotation.x = -0.35; fin.rotation.z = side * 0.15;
    body.add(fin);
    // nav light
    const nl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), emissiveMaterial(side < 0 ? 0xff2010 : 0x10ff40, 60));
    nl.position.set(side * 6.6, 0.1, 2.0);
    nl.userData.nav = true;
    body.add(nl);
    // engine nacelle
    const nac = lathe([[0, 3.2], [0.45, 2.7], [0.62, 1.6], [0.66, -1.8], [0.58, -2.4], [0.5, -2.5]], 28);
    nac.rotateX(-Math.PI / 2);
    const nm = new THREE.Mesh(nac, hull);
    nm.position.set(side * 1.9, 0.1, 2.6);
    body.add(nm);
    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.09, 8, 24), dark);
    intake.position.set(side * 1.9, 0.1, -0.15);
    body.add(intake);
    const nozzle = new THREE.Mesh(lathe([[0.5, 0], [0.56, -0.5], [0.62, -1.0], [0.52, -1.0], [0.42, -0.2], [0.0, -0.1]], 28), metal);
    nozzle.rotation.x = -Math.PI / 2;
    nozzle.position.set(side * 1.9, 0.1, 5.05);
    body.add(nozzle);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.44, 24), emissiveMaterial(0x9fd4ff, 1));
    glow.position.set(side * 1.9, 0.1, 5.18);
    glow.userData.engine = true;
    body.add(glow);
    // vertical stabiliser
    const tail = new THREE.Shape();
    tail.moveTo(0, 0); tail.lineTo(2.2, 0.2); tail.lineTo(2.6, 1.9); tail.lineTo(1.8, 1.9); tail.lineTo(0, 0);
    const tg = new THREE.ExtrudeGeometry(tail, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    tg.rotateY(Math.PI / 2);
    const tm = new THREE.Mesh(tg, accent);
    tm.position.set(side * 0.55, 0.95, 4.6); tm.rotation.z = side * -0.32; tm.rotation.y = 0;
    body.add(tm);
  }
  // chin intake + sensor
  const chin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 1.6), dark);
  chin.position.set(0, -0.72, -1.8);
  body.add(chin);
  const sensor = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 10), glass);
  sensor.position.set(0, -0.55, -4.6);
  body.add(sensor);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.4, 6), metal);
  antenna.position.set(0.25, 1.8, 1.8); antenna.rotation.x = 0.5;
  body.add(antenna);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), emissiveMaterial(0xffffff, 1));
  strobe.position.set(0, 1.55, 3.1); strobe.userData.strobe = true;
  body.add(strobe);

  // landing gear (three struts with pads)
  const gear = new THREE.Group();
  const gearPos = [[0, -0.6, -3.4], [-1.8, -0.5, 2.0], [1.8, -0.5, 2.0]];
  for (const g of gearPos) {
    const leg = new THREE.Group();
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.7, 10), metal);
    strut.position.y = -0.85;
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 10), dark);
    piston.position.y = -0.3;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.12, 16), dark);
    pad.position.y = -1.7;
    leg.add(strut, piston, pad);
    leg.position.set(g[0], g[1], g[2]);
    gear.add(leg);
  }
  body.add(gear);

  // engine plumes (additive, outside of shadow pass)
  const plumes = [];
  for (const side of [-1, 1]) {
    const p = makePlume();
    p.position.set(side * 1.9, 0.1, 5.2);
    root.add(p);
    plumes.push(p);
  }
  root.traverse((o) => { if (o.isMesh && !o.userData.plume) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, body, gear, plumes, glows: root.children[0].children.filter((c) => c.userData.engine), navs: body.children.filter((c) => c.userData.nav), strobe };
}

function makePlume() {
  const geo = new THREE.CylinderGeometry(0.42, 0.12, 1, 24, 12, true);
  geo.translate(0, -0.5, 0);
  geo.rotateX(-Math.PI / 2); // extends toward +Z
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uThr: { value: 0 }, uBoost: { value: 0 } },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vV = -mv.xyz; gl_Position = projectionMatrix*mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uT, uThr, uBoost; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){
        #include <logdepthbuf_fragment>
        float z = clamp(vP.z, 0., 1.);
        float rim = abs(dot(normalize(vN), normalize(vV)));
        float core = pow(rim, 2.2);
        float flick = .85 + .15*sin(uT*60. + vP.z*30.) * sin(uT*37.);
        float shock = .6 + .4*pow(abs(sin(z*18. - uT*30.)), 6.);
        float fade = pow(1. - z, 1.6);
        vec3 hot = mix(vec3(.55,.75,1.), vec3(1.,.95,.9), core);
        vec3 col = hot * core * fade * flick * mix(1., shock, uBoost) * (6. + uBoost*18.) * uThr;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.userData.plume = true;
  m.frustumCulled = false;
  m.castShadow = false;
  return m;
}

// ---------- flight model ----------
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion();

export class Ship {
  constructor(model) {
    this.model = model;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.ang = new THREE.Vector3();
    this.frame = null;          // Planet or null (system frame)
    this.mode = 'landed';       // landed | flying | landing | takeoff
    this.speedTarget = 0;
    this.gearT = 1;
    this.throttleVis = 0;
    this.boost = false;
    this.pulse = false;
    this.pulseSpeed = 0;
    this.hull = 100; this.shield = 100;
    this.fuel = 100;            // launch thruster fuel
    this.pulseFuel = 100;
    this.warpCells = 0;
    this.timer = 0;
    this.landTarget = null;
    this.lastImpact = 0;
    this.msg = null;
    this.alt = 0;
  }

  forward(out) { return out.set(0, 0, -1).applyQuaternion(this.quat); }
  up(out) { return out.set(0, 1, 0).applyQuaternion(this.quat); }

  // ctx: {input, dt, planet (frame), nearest(dist to nearest surface), atmoTop, ground(dirVec)->radius}
  update(dt, input, env) {
    this.timer += dt;
    const fwd = this.forward(_f), up = this.up(_u);
    const P = this.frame;
    let radial = null, alt = Infinity, ground = 0;
    if (P) {
      radial = _r.copy(this.pos).normalize();
      ground = P.surfaceRadius(radial);
      alt = this.pos.length() - ground;
    }
    this.alt = alt;
    const inAtmo = P && P.params.atmo && this.pos.length() < P.radius + P.params.atmo.height;
    const lowAlt = P && alt < 3000;

    if (this.mode === 'landed') {
      this.vel.set(0, 0, 0); this.ang.set(0, 0, 0);
      this.gearT = Math.min(1, this.gearT + dt);
      this.speedTarget = 0; this.pulse = false;
      return;
    }
    if (this.mode === 'takeoff') {
      const k = Math.min(1, this.timer / 2.6);
      this.vel.copy(radial).multiplyScalar(22 * (1 - k * 0.5));
      this.pos.addScaledVector(this.vel, dt);
      this.gearT = Math.max(0, 1 - k * 1.5);
      if (k >= 1) { this.mode = 'flying'; this.speedTarget = 70; this.vel.addScaledVector(fwd, 30); }
      this.steer(dt, input, 0.35);
      return;
    }
    if (this.mode === 'landing') {
      const T = this.landTarget;
      // level out and sink toward the target point
      const n = T.normal;
      const cur = up.clone();
      _q.setFromUnitVectors(cur, n);
      const target = _q.clone().multiply(this.quat);
      this.quat.slerp(target, 1 - Math.exp(-dt * 2.5));
      const to = _t.copy(T.pos).sub(this.pos);
      const d = to.length();
      const sp = Math.min(30, d * 0.9 + 1.2);
      this.vel.lerp(to.normalize().multiplyScalar(sp), 1 - Math.exp(-dt * 3));
      this.pos.addScaledVector(this.vel, dt);
      this.gearT = Math.min(1, this.gearT + dt * 0.7);
      if (d < 0.25) { this.mode = 'landed'; this.vel.set(0, 0, 0); this.pos.copy(T.pos); this.quat.copy(target); }
      return;
    }

    // ----- flying -----
    this.steer(dt, input, 1);
    const maxSp = inAtmo ? (input.boost ? 700 : 300) : (input.boost ? 4200 : 1500);
    const acc = inAtmo ? 120 : 600;
    if (input.throttle !== 0) this.speedTarget += input.throttle * acc * dt * (this.speedTarget < 50 ? 0.6 : 1);
    this.speedTarget = Math.max(0, Math.min(this.speedTarget, maxSp));
    if (input.boost) this.speedTarget = Math.max(this.speedTarget, maxSp * 0.92);
    else if (this.speedTarget > maxSp) this.speedTarget = maxSp;
    this.boost = input.boost && this.speedTarget > 1;

    // pulse drive: only well away from atmospheres / surfaces
    const clearance = env.nearestSurface;
    const canPulse = clearance > (env.nearestAtmo + 4000) && this.pulseFuel > 0;
    if (input.pulse && canPulse) {
      this.pulse = true;
      const vmax = Math.min(2.5e6, Math.max(2000, clearance * 0.55));
      this.pulseSpeed += (vmax - this.pulseSpeed) * (1 - Math.exp(-dt * (this.pulseSpeed < vmax ? 0.9 : 4)));
      this.vel.copy(fwd).multiplyScalar(this.pulseSpeed);
      this.pulseFuel = Math.max(0, this.pulseFuel - dt * 0.55);
      this.speedTarget = Math.min(this.speedTarget, 1500);
    } else {
      if (this.pulse) {
        this.msg = clearance <= env.nearestAtmo + 4000 ? '펄스 드라이브 해제: 행성 근접' : null;
        this.speedTarget = inAtmo ? 300 : Math.min(1500, this.pulseSpeed);
      }
      this.pulse = false;
      this.pulseSpeed = Math.max(this.vel.length(), 0);
      const desired = _t.copy(fwd).multiplyScalar(this.speedTarget);
      const k = 1 - Math.exp(-dt * (inAtmo ? 1.6 : 0.7));
      this.vel.lerp(desired, k);
      // gentle sink when nearly stopped in gravity
      if (P && lowAlt && this.speedTarget < 8) this.vel.addScaledVector(radial, -2.5 * dt * 3);
    }
    this.pos.addScaledVector(this.vel, dt);
    this.throttleVis += ((this.pulse ? 1.4 : Math.min(1, this.speedTarget / 300 + (this.boost ? 0.6 : 0))) - this.throttleVis) * (1 - Math.exp(-dt * 4));

    // terrain collision
    if (P) {
      const r = this.pos.length();
      const minR = ground + 3.2;
      if (r < minR) {
        const vn = this.vel.dot(radial);
        if (vn < -35 && performance.now() - this.lastImpact > 600) {
          const dmg = Math.min(60, (-vn - 35) * 0.5);
          this.damage(dmg);
          this.lastImpact = performance.now();
        }
        this.pos.copy(radial).multiplyScalar(minR);
        if (vn < 0) this.vel.addScaledVector(radial, -vn * 1.3);
        this.speedTarget *= 0.6;
      }
    }
    this.gearT = Math.max(0, this.gearT - dt * 0.8);
  }

  steer(dt, input, scale) {
    const sens = this.pulse ? 0.35 : 1;
    const tgt = _t.set(-input.pitch * 1.6 * sens, -input.yaw * 1.3 * sens, -input.roll * 2.2) .multiplyScalar(scale);
    this.ang.lerp(tgt, 1 - Math.exp(-dt * 5));
    // auto-level roll when near a planet and no roll input
    if (this.frame && Math.abs(input.roll) < 0.01 && this.alt < 20000) {
      const radial = _r.copy(this.pos).normalize();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.quat);
      const bank = right.dot(radial);
      this.ang.z += bank * 1.2 * dt * 6 * scale;
    }
    _q.setFromEuler(new THREE.Euler(this.ang.x * dt, this.ang.y * dt, this.ang.z * dt, 'YXZ'));
    this.quat.multiply(_q).normalize();
  }

  damage(d) {
    const s = Math.min(this.shield, d);
    this.shield -= s;
    this.hull = Math.max(0, this.hull - (d - s) * 0.8);
    this.lastHit = performance.now();
  }

  // find a landing spot below the ship
  planLanding() {
    const P = this.frame;
    if (!P) return false;
    const radial = this.pos.clone().normalize();
    const g = P.surfaceRadius(radial);
    const alt = this.pos.length() - g;
    if (alt > 320 || this.vel.length() > 160) return false;
    // estimate local normal from three samples
    const t1 = new THREE.Vector3(1, 0, 0).cross(radial); if (t1.lengthSq() < 0.01) t1.set(0, 0, 1).cross(radial);
    t1.normalize();
    const t2 = radial.clone().cross(t1).normalize();
    const R = P.radius, e = 3 / R;
    const p0 = radial.clone().multiplyScalar(g);
    const d1 = radial.clone().addScaledVector(t1, e).normalize(), d2 = radial.clone().addScaledVector(t2, e).normalize();
    const p1 = d1.multiplyScalar(P.surfaceRadius(d1)), p2 = d2.multiplyScalar(P.surfaceRadius(d2));
    const n = p1.sub(p0).cross(p2.sub(p0)).normalize();
    if (n.dot(radial) < 0) n.negate();
    if (n.dot(radial) < 0.8) n.copy(radial).lerp(n, 0.4).normalize();
    this.landTarget = { pos: radial.clone().multiplyScalar(g + 2.05), normal: n };
    this.mode = 'landing';
    this.timer = 0;
    this.pulse = false;
    return true;
  }

  takeoff() {
    if (this.mode !== 'landed') return false;
    if (this.fuel < 10) return false;
    this.fuel -= 10;
    this.mode = 'takeoff';
    this.timer = 0;
    return true;
  }

  // animate model parts
  animate(t) {
    const M = this.model;
    const g = this.gearT;
    M.gear.visible = g > 0.02;
    for (const leg of M.gear.children) { leg.scale.y = Math.max(0.05, g); }
    for (const p of M.plumes) {
      p.material.uniforms.uT.value = t;
      p.material.uniforms.uThr.value = this.mode === 'landed' ? 0 : Math.max(0.08, this.throttleVis);
      p.material.uniforms.uBoost.value = this.boost || this.pulse ? 1 : 0;
      p.scale.set(1, 1, 1.2 + this.throttleVis * 7 + (this.pulse ? 9 : 0));
      p.visible = this.mode !== 'landed';
    }
    const e = this.mode === 'landed' ? 0.3 : 4 + this.throttleVis * 60;
    for (const gl of M.glows) gl.material.color.setRGB(0.62 * e, 0.83 * e, 1.0 * e);
    const blink = (t % 1.4) < 0.08 ? 400 : 0;
    M.strobe.material.color.setScalar(blink);
  }
}

// Streaks of space dust that sell speed during pulse travel
export class SpeedDust {
  constructor(n = 260) {
    this.n = n;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 6);
    this.seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.respawn(i, true);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.6, 0.75, 1).multiplyScalar(0.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
  }
  respawn(i, initial) {
    const r = 30 + Math.random() * 120;
    const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u);
    this.seed[i * 3] = Math.cos(a) * s * r; this.seed[i * 3 + 1] = u * r; this.seed[i * 3 + 2] = Math.sin(a) * s * r;
    if (!initial) { /* keep */ }
  }
  update(dt, velDir, speed, strength) {
    this.lines.visible = strength > 0.01;
    if (!this.lines.visible) return;
    const move = Math.min(speed * dt, 400) * 0.08 + 6 * dt * 60;
    const len = Math.min(40, 2 + speed * 0.00004 * 60);
    for (let i = 0; i < this.n; i++) {
      let x = this.seed[i * 3] - velDir.x * move, y = this.seed[i * 3 + 1] - velDir.y * move, z = this.seed[i * 3 + 2] - velDir.z * move;
      if (x * x + y * y + z * z > 150 * 150 && (x * velDir.x + y * velDir.y + z * velDir.z) < 0) {
        // respawn ahead
        const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 90;
        const side = new THREE.Vector3(1, 0, 0).cross(velDir); if (side.lengthSq() < 0.01) side.set(0, 1, 0).cross(velDir);
        side.normalize();
        const up = velDir.clone().cross(side);
        x = velDir.x * 140 + side.x * Math.cos(a) * r + up.x * Math.sin(a) * r;
        y = velDir.y * 140 + side.y * Math.cos(a) * r + up.y * Math.sin(a) * r;
        z = velDir.z * 140 + side.z * Math.cos(a) * r + up.z * Math.sin(a) * r;
      }
      this.seed[i * 3] = x; this.seed[i * 3 + 1] = y; this.seed[i * 3 + 2] = z;
      const o = i * 6;
      this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
      this.pos[o + 3] = x + velDir.x * len; this.pos[o + 4] = y + velDir.y * len; this.pos[o + 5] = z + velDir.z * len;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
    this.mat.color.setRGB(0.6, 0.75, 1).multiplyScalar(0.5 * strength);
  }
}

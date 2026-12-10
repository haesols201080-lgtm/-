// On-foot explorer: first-person controller on a spherical planet (radial gravity,
// jetpack, swimming), plus the hand-held survey tool with its mining beam.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

export class Player {
  constructor() {
    this.pos = new THREE.Vector3();   // planet space (feet)
    this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, -1); // tangent heading
    this.pitch = 0;
    this.planet = null;
    this.onGround = false;
    this.jet = 100;
    this.swimming = false;
    this.eye = 1.68;
    this.bob = 0;
    this.stepAcc = 0;
    this.health = 100;
    this.life = 100;       // life support
    this.hazard = 100;     // hazard protection
    this.colliders = [];
    this.fallSpeed = 0;
    this.onStep = null;
  }

  up(out) { return out.copy(this.pos).normalize(); }

  place(planet, pos, fwd) {
    this.planet = planet;
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    const up = this.up(_a);
    this.fwd.copy(fwd).addScaledVector(up, -fwd.dot(up)).normalize();
    this.pitch = 0;
  }

  // camera orientation in planet space
  orientation(out) {
    const up = this.up(_a);
    const f = this.fwd;
    const r = _b.crossVectors(f, up).normalize();
    _m.makeBasis(r, up, _c.copy(f).negate());
    out.setFromRotationMatrix(_m);
    _q.setFromAxisAngle(_c.set(1, 0, 0), this.pitch);
    return out.multiply(_q);
  }
  eyePos(out) { return out.copy(this.pos).addScaledVector(this.up(_a), this.eye + Math.sin(this.bob) * 0.035); }

  update(dt, input, scatter) {
    const P = this.planet;
    const up = this.up(new THREE.Vector3());
    // look
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - input.lookY));
    this.fwd.applyAxisAngle(up, -input.lookX);
    this.fwd.addScaledVector(up, -this.fwd.dot(up)).normalize();
    const right = new THREE.Vector3().crossVectors(this.fwd, up).normalize();

    // ground
    const dir = up;
    const hT = P.heightAt(dir);
    const water = P.params.sea === 'water' && hT < P.params.seaLevel - 1.2;
    const groundR = P.radius + (water ? P.params.seaLevel - 1.25 : hT);
    const r = this.pos.length();
    const altitude = r - groundR;
    this.swimming = water && altitude < 0.3;

    // desired horizontal motion
    const sprint = input.sprint && !this.swimming;
    const speed = this.swimming ? 2.6 : sprint ? 8.2 : 4.4;
    const wish = new THREE.Vector3().addScaledVector(this.fwd, input.moveF).addScaledVector(right, input.moveR);
    if (wish.lengthSq() > 1) wish.normalize();
    const vUp = this.vel.dot(up);
    const hv = this.vel.clone().addScaledVector(up, -vUp);
    const target = wish.multiplyScalar(speed);
    const ctrl = this.onGround || this.swimming ? 12 : 2.2;
    hv.lerp(target, 1 - Math.exp(-dt * ctrl));

    let vu = vUp;
    const g = P.params.gravity;
    if (this.swimming) {
      vu += (-altitude * 4 - vu * 2) * dt;
    } else {
      vu -= g * dt;
    }
    // jump / jetpack
    if (input.jump && this.onGround && !this.swimming) { vu = 5.2; this.onGround = false; this.jetLock = 0.25; }
    this.jetLock = Math.max(0, (this.jetLock || 0) - dt);
    this.jetting = false;
    if (input.jumpHeld && !this.onGround && this.jetLock <= 0 && this.jet > 0 && !this.swimming) {
      vu += (g + 7.5) * dt;
      vu = Math.min(vu, 9);
      hv.addScaledVector(this.fwd, input.moveF * 6 * dt);
      this.jet = Math.max(0, this.jet - dt * 22);
      this.jetting = true;
    } else if (this.onGround) this.jet = Math.min(100, this.jet + dt * 30);

    this.vel.copy(hv).addScaledVector(up, vu);
    this.pos.addScaledVector(this.vel, dt);

    // collide with ground
    const nr = this.pos.length();
    const nUp = _a.copy(this.pos).normalize();
    const gR = P.radius + (water ? P.params.seaLevel - 1.25 : P.heightAt(nUp));
    if (nr <= gR + 0.02 && !this.swimming) {
      this.fallSpeed = -this.vel.dot(nUp);
      this.pos.copy(nUp).multiplyScalar(gR);
      const vn = this.vel.dot(nUp);
      if (vn < 0) this.vel.addScaledVector(nUp, -vn);
      if (!this.onGround && this.fallSpeed > 13) this.health = Math.max(0, this.health - (this.fallSpeed - 13) * 6);
      this.onGround = true;
    } else if (nr > gR + 0.15) this.onGround = false;
    else if (this.onGround) { this.pos.copy(nUp).multiplyScalar(gR); }

    // obstacles (tree trunks, boulders)
    if (scatter) {
      scatter.colliders(this.pos, 3, this.colliders);
      for (const c of this.colliders) {
        _b.set(c.x - this.pos.x, c.y - this.pos.y, c.z - this.pos.z);
        const vert = _b.dot(nUp);
        if (vert < -c.h || vert > 1.7) continue;
        _b.addScaledVector(nUp, -vert);
        const d = _b.length();
        const minD = c.r + 0.35;
        if (d < minD && d > 1e-4) {
          this.pos.addScaledVector(_b, -(minD - d) / d);
          const into = this.vel.dot(_b) / d;
          if (into > 0) this.vel.addScaledVector(_b, -into / d);
        }
      }
    }

    // head bob + footsteps
    const hs = hv.length();
    if (this.onGround && hs > 0.5) {
      this.bob += dt * hs * 1.9;
      this.stepAcc += hs * dt;
      if (this.stepAcc > (sprint ? 1.9 : 1.45)) { this.stepAcc = 0; if (this.onStep) this.onStep(sprint); }
    } else this.bob *= 0.9;
    this.speed = hs;
    this.altitude = altitude;
  }
}

// ---------- first-person tool ----------
export function buildTool() {
  const g = new THREE.Group();
  const body = new THREE.MeshPhysicalMaterial({ color: 0x1c1f24, metalness: 0.85, roughness: 0.32, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.22 });
  const shell = new THREE.MeshPhysicalMaterial({ color: 0xc9c3b6, metalness: 0, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.18, sheen: 0.2 });
  const accent = new THREE.MeshPhysicalMaterial({ color: 0xa8410f, metalness: 0, roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0, roughness: 0.9 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.8, 1.0).multiplyScalar(6) });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // main housing: rounded shells layered over a dark chassis
  add(new RoundedBoxGeometry(0.072, 0.082, 0.3, 4, 0.018), shell, 0, 0, 0.01);
  add(new RoundedBoxGeometry(0.078, 0.03, 0.16, 3, 0.01), accent, 0, 0.043, 0.04);
  add(new RoundedBoxGeometry(0.06, 0.05, 0.36, 3, 0.012), body, 0, -0.02, -0.02);
  // side vents
  for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.004, 0.006, 0.05), rubber, sx * 0.037, -0.004 - i * 0.009, 0.06);
  // barrel with cooling fins and an emitter crown
  const barrel = new THREE.LatheGeometry([[0, 0], [0.022, 0], [0.024, 0.02], [0.02, 0.1], [0.02, 0.18], [0.028, 0.19], [0.03, 0.215], [0.022, 0.225], [0.016, 0.226], [0, 0.226]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  add(barrel, steel, 0, -0.004, -0.17, -Math.PI / 2);
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 28), body, 0, -0.004, -0.2 - i * 0.017, Math.PI / 2);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.006, 0.012, 0.06), accent, 0, 0.026, -0.24, 0, 0, (i - 1) * 2.1);
  const muzzle = add(new THREE.CylinderGeometry(0.012, 0.014, 0.012, 20), glowMat, 0, -0.004, -0.4, Math.PI / 2);
  // grip
  const grip = add(new RoundedBoxGeometry(0.044, 0.14, 0.058, 3, 0.016), rubber, 0, -0.095, 0.105, 0.28);
  void grip;
  add(new RoundedBoxGeometry(0.05, 0.02, 0.07, 2, 0.008), body, 0, -0.165, 0.125, 0.28);
  // energy cell window + top display
  add(new THREE.BoxGeometry(0.004, 0.022, 0.1), glowMat, 0.0375, 0.008, 0.02);
  const screen = add(new THREE.PlaneGeometry(0.046, 0.03), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.95, 0.85).multiplyScalar(1.6) }), 0, 0.0595, 0.105, -Math.PI / 2 + 0.25);
  add(new RoundedBoxGeometry(0.056, 0.008, 0.042, 2, 0.003), body, 0, 0.055, 0.105, 0.25);
  g.position.set(0.19, -0.18, -0.46);
  g.scale.setScalar(0.92);
  g.userData = { muzzle, glowMat, screen, base: g.position.clone() };
  g.traverse((o) => { if (o.isMesh) o.renderOrder = 5; });
  return g;
}

export class Beam {
  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 8);
    geo.translate(0, 0.5, 0);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uI: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: /* glsl */`
        uniform float uT, uI; varying vec2 vUv;
        void main(){
          float x = abs(vUv.x - .5)*2.;
          float core = exp(-x*x*40.);
          float halo = exp(-x*x*5.)*.35;
          float pulse = .7 + .3*sin(vUv.y*60. - uT*50.);
          vec3 c = vec3(.4,.85,1.)*halo*pulse + vec3(.9,.97,1.)*core;
          gl_FragColor = vec4(c*uI*14., 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 10;
    // impact glow
    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ color: new THREE.Color(0.5, 0.9, 1).multiplyScalar(20), blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, map: glowTexture() }));
    this.spark.visible = false;
    this.spark.renderOrder = 11;
  }
  // a, b in view-camera space
  set(a, b, t, width = 0.05) {
    const d = _a.subVectors(b, a);
    const len = d.length();
    this.mesh.position.copy(a);
    // orient plane: y along beam, face the camera (at origin)
    const y = d.clone().normalize();
    const toCam = a.clone().negate().normalize();
    const x = new THREE.Vector3().crossVectors(y, toCam).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    _m.makeBasis(x, y, z);
    this.mesh.quaternion.setFromRotationMatrix(_m);
    this.mesh.scale.set(width, len, 1);
    this.mat.uniforms.uT.value = t;
    this.spark.position.copy(b);
    const s = Math.max(0.3, len * 0.04);
    this.spark.scale.set(s, s, s);
  }
  show(v) { this.mesh.visible = v; this.spark.visible = v; }
}

let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

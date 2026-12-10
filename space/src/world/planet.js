// A planet: cube-sphere quadtree LOD terrain streamed from worker threads, ocean/lava
// surface, atmosphere resources and the per-planet lighting uniforms.
import * as THREE from 'three';
import { createHeightSampler, cubeToSphere, TYPE_INFO } from './planetgen.js';
import { createTerrainMaterial, createLiquidMaterial, makeLightUniforms } from '../render/materials.js';
import { makeAtmoUniforms, bakeTransmittance, makeAtmospherePass, makeEnvSkyMaterial } from '../render/atmosphere.js';

const RES = 32;
let sharedIndex = null;
function gridIndex() {
  if (sharedIndex) return sharedIndex;
  const N = RES + 1, L = 4 * RES;
  const idx = [];
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const a = j * N + i, b = a + 1, c = a + N + 1, d = a + N;
    idx.push(a, b, c, a, c, d);
  }
  for (let s = 0; s < L; s++) {
    const g = loopIndex(s), g2 = loopIndex((s + 1) % L);
    const sa = N * N + s, sb = N * N + ((s + 1) % L);
    idx.push(g, sa, g2, g2, sa, sb);
  }
  sharedIndex = new THREE.BufferAttribute(new Uint16Array(idx), 1);
  return sharedIndex;
}
function loopIndex(s) {
  const N = RES + 1;
  if (s < RES) return s;
  s -= RES; if (s < RES) return s * N + RES;
  s -= RES; if (s < RES) return RES * N + (RES - s);
  s -= RES; return (RES - s) * N;
}

// ---------------- worker pool ----------------
export class WorkerPool {
  constructor(src, count) {
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    this.workers = [];
    this.handlers = new Map();
    this.queue = [];
    this.inflight = 0;
    this.jobId = 1;
    this.perWorker = 2;
    for (let i = 0; i < count; i++) {
      const w = new Worker(url);
      w.busy = 0;
      w.onmessage = (e) => {
        w.busy--; this.inflight--;
        const h = this.handlers.get(e.data.jobId);
        this.handlers.delete(e.data.jobId);
        if (h) h(e.data);
        this.pump();
      };
      w.onerror = (e) => { console.error('terrain worker error', e.message); };
      this.workers.push(w);
    }
  }
  broadcast(msg) { for (const w of this.workers) w.postMessage(msg); }
  // queue: list of {msg, cb, pri}; caller rebuilds each frame
  setQueue(list) { this.queue = list.sort((a, b) => a.pri - b.pri); this.pump(); }
  pump() {
    while (this.queue.length) {
      let w = null;
      for (const c of this.workers) if (c.busy < this.perWorker && (!w || c.busy < w.busy)) w = c;
      if (!w) return;
      const job = this.queue.shift();
      if (job.cancelled) continue;
      const id = this.jobId++;
      job.msg.jobId = id;
      this.handlers.set(id, job.cb);
      w.busy++; this.inflight++;
      w.postMessage(job.msg);
      job.started = true;
      if (job.onStart) job.onStart();
    }
  }
}

// ---------------- quadtree node ----------------
const tmpDir = [0, 0, 0];
class Node {
  constructor(planet, face, level, x, y, size, parent) {
    this.planet = planet; this.face = face; this.level = level; this.x = x; this.y = y; this.size = size; this.parent = parent;
    const ix = Math.round((x + 1) / size), iy = Math.round((y + 1) / size);
    this.key = face + '/' + level + '/' + ix + '/' + iy;
    this.sizeM = size * planet.radius * 0.785;
    cubeToSphere(face, x + size / 2, y + size / 2, tmpDir);
    this.center = new THREE.Vector3(tmpDir[0], tmpDir[1], tmpDir[2]).multiplyScalar(planet.radius);
    this.bound = this.sizeM * 0.75 + 3000;
    this.state = 0; // 0 idle, 1 queued/in flight, 2 ready
    this.mesh = null; this.water = null;
    this.children = null;
    this.touched = 0;
    this.scatter = null;
  }
  split() {
    if (this.children) return this.children;
    const h = this.size / 2, P = this.planet, L = this.level + 1;
    this.children = [
      new Node(P, this.face, L, this.x, this.y, h, this),
      new Node(P, this.face, L, this.x + h, this.y, h, this),
      new Node(P, this.face, L, this.x, this.y + h, h, this),
      new Node(P, this.face, L, this.x + h, this.y + h, h, this),
    ];
    return this.children;
  }
  dispose() {
    if (this.children) { for (const c of this.children) c.dispose(); this.children = null; }
    this.planet._unload(this);
  }
}

// ---------------- planet ----------------
export class Planet {
  constructor(desc, ctx) {
    this.desc = desc;            // {id, name, params, pos, axis, period, phase, moonOf}
    this.id = desc.id;
    this.name = desc.name;
    this.params = desc.params;
    this.type = desc.params.type;
    this.typeInfo = TYPE_INFO[this.type];
    this.radius = desc.params.radius;
    this.pos = desc.pos.clone();
    this.axis = desc.axis.clone().normalize();
    this.period = desc.period;
    this.phase = desc.phase;
    this.quat = new THREE.Quaternion();
    this.quatInv = new THREE.Quaternion();
    this.ctx = ctx;
    this.sampler = createHeightSampler(this.params);
    this.group = new THREE.Group();
    this.group.name = 'planet-' + this.name;
    this.U = makeLightUniforms();
    this.U.uPlRp.value = this.radius;
    this.U.uNoise3D.value = ctx.noise3D;
    this.terrainMat = createTerrainMaterial(this, ctx.tex, this.U);
    this.liquidMat = (this.params.sea === 'water' || this.params.sea === 'lava') ? createLiquidMaterial(this, ctx.tex, this.U) : null;
    this.roots = [];
    for (let f = 0; f < 6; f++) this.roots.push(new Node(this, f, 0, -1, -1, 2, null));
    this.rootSize = 2 * this.radius * 0.785;
    this.maxLevel = Math.max(4, Math.round(Math.log2(this.rootSize / 40)));
    this.leafSpacing = this.rootSize / Math.pow(2, this.maxLevel) / RES;
    this.levelL = Math.round(Math.log2(this.rootSize / 620));
    this.levelM = Math.min(this.maxLevel - 1, this.levelL + 2);
    this.levelG = this.maxLevel;
    this.splitK = 2.1;
    this.frame = 0;
    this.shown = new Set();
    this.loaded = new Map(); // key -> node with mesh
    this.scatterActive = new Set();
    this.pending = 0;
    this.readyRoots = 0;
    // atmosphere
    this.atmo = null;
    if (this.params.atmo) {
      const AU = makeAtmoUniforms(this);
      AU.uTrans.value = bakeTransmittance(ctx.renderer, AU).texture;
      AU.uNoise3D.value = ctx.noise3D;
      this.atmo = { U: AU, pass: null, passNoClouds: null, envMat: makeEnvSkyMaterial(AU) };
      this.U.uPlTrans.value = AU.uTrans.value;
      this.U.uHasAtmo.value = 1;
      this.U.uPlRa.value = AU.uRa.value;
      if (this.params.clouds) {
        this.U.uCloudBase.value = AU.uCloudBase.value; this.U.uCloudTop.value = AU.uCloudTop.value;
        this.U.uCloudCov.value = AU.uCloudCov.value; this.U.uCloudDens.value = AU.uCloudDens.value;
        this.U.uCloudOn.value = 1;
      }
    }
    // avg albedo for planet-shine in environment capture
    const pal = this.params.pal;
    const base = this.params.sea === 'water' ? pal.waterDeep : this.type === 'arid' ? pal.sand : this.type === 'frozen' ? pal.snow : pal.rockA;
    this.albedo = new THREE.Vector3(base[0], base[1], base[2]).multiplyScalar(this.params.sea === 'water' ? 1.2 : 0.9);
    if (this.atmo) this.atmo.envMat.uniforms.uGroundAlb.value.copy(this.albedo);
    ctx.pool.broadcast({ type: 'planet', id: this.id, params: this.params });
    this.discovered = false;
    this.landed = false;
  }

  atmoPass(quality, clouds) {
    if (!this.atmo) return null;
    const key = clouds ? 'pass' : 'passNoClouds';
    if (!this.atmo[key] || this.atmo[key + 'Q'] !== quality) {
      if (this.atmo[key]) this.atmo[key].dispose();
      this.atmo[key] = makeAtmospherePass(this.atmo.U, clouds && !!this.params.clouds, quality);
      this.atmo[key + 'Q'] = quality;
    }
    return this.atmo[key];
  }

  // rotation at time t (seconds)
  updateRotation(t) {
    const ang = this.phase + (t / this.period) * Math.PI * 2;
    if (!this.tilt) this.tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.axis);
    this.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang).premultiply(this.tilt);
    this.quatInv.copy(this.quat).invert();
  }

  // planet-local up and surface height in metres at a direction
  heightAt(dir) { return this.sampler.height(dir.x, dir.y, dir.z, this.leafSpacing * 1.5); }
  surfaceRadius(dir) {
    let h = this.heightAt(dir);
    if (this.params.sea === 'water' || this.params.sea === 'lava') h = Math.max(h, this.params.seaLevel);
    return this.radius + h;
  }

  // ------------- LOD update ------------
  _select(camLocal, detail, jobs, F, prefetch) {
    const out = [];
    const req = (node, d) => {
      if (node.state !== 0) return;
      const pri = (d / node.sizeM) - node.level * 0.05 + (node.level === 0 ? -100 : 0) + (prefetch ? 3 : 0);
      jobs.push({
        pri,
        msg: {
          type: 'chunk', pid: this.id, key: node.key, face: node.face, level: node.level,
          x0: node.x, y0: node.y, size: node.size, res: RES, sizeM: node.sizeM,
          minWL: Math.max(0.5, node.sizeM / RES),
          scatter: node.level === this.levelL ? 'L' : node.level === this.levelM ? 'M' : node.level === this.levelG ? 'G' : null,
        },
        cb: (res) => this._onChunk(node, res),
        onStart: () => { node.state = 1; this.pending++; },
      });
    };
    const select = (node, list) => {
      if (prefetch) node.touchedP = F; else node.touched = F;
      const d = Math.max(0, camLocal.distanceTo(node.center) - node.bound);
      if (node.state !== 2) { req(node, d); return false; }
      if (node.level < this.maxLevel && d < this.splitK * node.sizeM * detail) {
        const ch = node.split();
        const tmp = [];
        let ok = true;
        for (const c of ch) if (!select(c, tmp)) ok = false;
        if (ok) { for (const t of tmp) list.push(t); return true; }
      }
      list.push(node);
      return true;
    };
    for (const r of this.roots) select(r, out);
    return out;
  }

  update(camLocal, detail, jobs, prefetchOnly = false) {
    if (prefetchOnly) { this._select(camLocal, detail, jobs, this.frame, true); return; }
    this.frame++;
    const F = this.frame;
    const out = this._select(camLocal, detail, jobs, F, false);

    // visibility diff
    const next = new Set(out);
    for (const n of this.shown) if (!next.has(n)) { if (n.mesh) n.mesh.visible = false; if (n.water) n.water.visible = false; }
    for (const n of next) { if (n.mesh) n.mesh.visible = true; if (n.water) n.water.visible = true; }
    this.shown = next;

    // scatter registration: ready + touched this frame
    if (this.ctx.scatter && this.ctx.scatter.planet === this) {
      for (const n of this.loaded.values()) {
        const want = n.scatter && n.touched === F;
        const has = this.scatterActive.has(n);
        if (want && !has) { this.ctx.scatter.addNode(n.key, this._scatterCenter(n), n.scatter); this.scatterActive.add(n); }
        else if (!want && has) { this.ctx.scatter.removeNode(n.key); this.scatterActive.delete(n); }
      }
    }
    // prune untouched subtrees every ~60 frames
    if (F % 60 === 0) this._prune(F);
  }

  _scatterCenter(n) { return n.realCenter; }

  _prune(F) {
    const walk = (node) => {
      if (!node.children) return;
      let stale = true;
      for (const c of node.children) if (F - Math.max(c.touched, c.touchedP || 0) < 240 || this.shown.has(c)) { stale = false; break; }
      if (stale) { for (const c of node.children) c.dispose(); node.children = null; return; }
      for (const c of node.children) walk(c);
    };
    for (const r of this.roots) walk(r);
  }

  _unload(node) {
    if (node.mesh) { this.group.remove(node.mesh); node.mesh.geometry.dispose(); node.mesh = null; }
    if (node.water) { this.group.remove(node.water); node.water.geometry.dispose(); node.water = null; }
    if (this.scatterActive.has(node)) { this.ctx.scatter.removeNode(node.key); this.scatterActive.delete(node); }
    this.loaded.delete(node.key);
    this.shown.delete(node);
    if (node.state === 1) node.cancelled = true;
    node.state = 0;
    node.disposed = true;
  }

  _onChunk(node, r) {
    this.pending--;
    if (node.disposed || r.failed) { node.state = 0; return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(r.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 3));
    g.setAttribute('aData', new THREE.BufferAttribute(r.data, 4));
    g.setAttribute('aTex', new THREE.BufferAttribute(r.tex, 3));
    g.setIndex(gridIndex());
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r.radius);
    const m = new THREE.Mesh(g, this.terrainMat);
    m.position.set(r.center[0], r.center[1], r.center[2]);
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.castShadow = node.sizeM < 1300;
    m.receiveShadow = true;
    m.visible = false;
    this.group.add(m);
    node.mesh = m;
    node.realCenter = new THREE.Vector3(r.center[0], r.center[1], r.center[2]);
    node.center.copy(node.realCenter);
    node.bound = r.radius;
    node.minH = r.minH; node.maxH = r.maxH;
    if (r.water && this.liquidMat) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(r.water.pos, 3));
      wg.setAttribute('normal', new THREE.BufferAttribute(r.water.nrm, 3));
      wg.setAttribute('aDepth', new THREE.BufferAttribute(r.water.depth, 1));
      wg.setAttribute('aTex', new THREE.BufferAttribute(r.water.tex, 3));
      wg.setIndex(gridIndex());
      wg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r.radius + 50);
      const w = new THREE.Mesh(wg, this.liquidMat);
      w.position.copy(m.position);
      w.matrixAutoUpdate = false; w.updateMatrix();
      w.receiveShadow = true;
      w.renderOrder = 2;
      w.visible = false;
      this.group.add(w);
      node.water = w;
    }
    if (r.scatter) node.scatter = r.scatter;
    node.state = 2;
    if (node.level === 0) this.readyRoots++;
    this.loaded.set(node.key, node);
  }

  get rootsReady() { return this.readyRoots >= 6; }

  // number of chunks still being generated near the camera (for loading screens)
  get busy() { return this.pending; }

  disposeAll() {
    for (const r of this.roots) r.dispose();
    this.ctx.pool.broadcast({ type: 'drop', id: this.id });
    if (this.atmo) {
      if (this.atmo.pass) this.atmo.pass.dispose();
      if (this.atmo.passNoClouds) this.atmo.passNoClouds.dispose();
      this.atmo.envMat.dispose();
      this.atmo.U.uTrans.value.dispose();
    }
    this.terrainMat.dispose();
    if (this.liquidMat) this.liquidMat.dispose();
  }
}

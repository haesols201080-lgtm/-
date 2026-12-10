// LUMEN DRIFT — bootstrap, game state, camera-relative world, lighting and the frame loop.
import * as THREE from 'three';
import { bakeTerrainTextures, bakeNoiseVolume, makeFoliageTextures, bakePanelTextures } from './render/textures.js';
import { Pipeline } from './render/pipeline.js';
import { bakeMilkyWay, makeBackground, makeStars, makeSun, EnvProbe } from './render/sky.js';
import { sunTransmittanceCPU } from './render/atmosphere.js';
import { makeLightUniforms, CSM, TERRAIN_Q } from './render/materials.js';
import { Planet, WorkerPool } from './world/planet.js';
import { ScatterSystem, KINDS, ST } from './world/scatter.js';
import { buildSystem, HOME_STAR, starById } from './world/galaxy.js';
import { TYPE_INFO } from './world/planetgen.js';
import { buildShipModel, Ship, SpeedDust } from './game/ship.js';
import { Player, buildTool, Beam } from './game/player.js';
import { Audio } from './game/audio.js';
import { GalaxyMap } from './ui/galaxymap.js';
import { TouchControls } from './ui/touch.js';

/* global __WORKER_SRC__ */
const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const SAVE_KEY = 'lumen-drift-save-v1';
const DBG = Object.fromEntries((new URLSearchParams(location.search).get('dbg') || '').split(',').filter(Boolean).map((k) => [k, true]));
const SET_KEY = 'lumen-drift-settings-v1';

const PRESETS = {
  low: { ao: 0, renderScale: 0.62, msaa: 0, atmoSteps: 12, cloudSteps: 14, shadow: 1024, treeDist: 1300, grassDist: 28, grass: 0.45, detail: 0.7, dpr: 1 },
  medium: { ao: 8, renderScale: 0.8, msaa: 2, atmoSteps: 16, cloudSteps: 22, shadow: 2048, treeDist: 1900, grassDist: 42, grass: 0.75, detail: 0.85, dpr: 1 },
  high: { ao: 12, renderScale: 1, msaa: 4, atmoSteps: 20, cloudSteps: 30, shadow: 2048, treeDist: 2500, grassDist: 55, grass: 1, detail: 1, dpr: 1.25 },
  mobile: { ao: 0, renderScale: 0.55, msaa: 0, atmoSteps: 10, cloudSteps: 10, shadow: 1024, treeDist: 900, grassDist: 18, grass: 0.3, detail: 0.6, dpr: 1 },
  ultra: { ao: 16, renderScale: 1, msaa: 4, atmoSteps: 28, cloudSteps: 44, shadow: 4096, treeDist: 3200, grassDist: 70, grass: 1.2, detail: 1.25, dpr: 2 },
};

// phones and tablets: touch controls and a lighter default preset
const COARSE = (() => { try { return matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches); } catch (e) { return false; } })();
const S = { quality: COARSE ? 'mobile' : 'high', sens: 1, invertY: 0, fov: 72, vol: 0.8, music: 0.5 };
try { Object.assign(S, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { /* ignore */ }
if (!PRESETS[S.quality]) S.quality = 'medium';
const params = new URLSearchParams(location.search);
if (params.get('q') && PRESETS[params.get('q')]) S.quality = params.get('q');
let Q = { ...PRESETS[S.quality] };

// ---------------------------------------------------------------- renderer
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, logarithmicDepthBuffer: true, powerPreference: 'high-performance', stencil: false });
} catch (e) {
  $('bootmsg').textContent = '이 브라우저에서는 WebGL 2를 사용할 수 없어 게임을 실행할 수 없습니다.';
  throw e;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dpr));

const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.1, 1e13);
const scene = new THREE.Scene();
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(60, 1, 0.01, 50);
const pipeline = new Pipeline(renderer, Q);
const audio = new Audio();

// two shadow cascades of the same sun: a sharp near map and a wide far map, blended in the shaders
function makeSunLight(bias, nbias) {
  const l = new THREE.DirectionalLight(0xffffff, 3);
  l.castShadow = true;
  l.shadow.mapSize.set(Q.shadow, Q.shadow);
  l.shadow.bias = bias;
  l.shadow.normalBias = nbias;
  l.shadow.camera.near = 1; l.shadow.camera.far = 9000;
  scene.add(l, l.target);
  return l;
}
const sunLight = makeSunLight(-0.00025, 0.035);
const sunFar = makeSunLight(-0.0006, 0.3);
const flash = new THREE.SpotLight(0xfff0dc, 0, 90, 0.5, 0.55, 2);
flash.castShadow = false;
scene.add(flash, flash.target);

const vmSun = new THREE.DirectionalLight(0xffffff, 3);
const vmAmb = new THREE.HemisphereLight(0x8899aa, 0x332e28, 0.3);
vmScene.add(vmSun, vmAmb);

// ---------------------------------------------------------------- state
const G = {
  state: 'boot', time: 0, mode: 'foot',
  inv: { carbon: 40, silicon: 30, iron: 20, deut: 0 },
  credits: 0,
  disc: { planets: {}, kinds: {}, stars: {} },
  visited: new Set(['home']),
  removed: {},
  hud: true,
  flashlight: false,
  scanT: -100, scanList: [],
  target: null,
  mine: null,
  toolHeat: 0,
};
let ctx, planets = [], system = null, star = null, currentStar = HOME_STAR;
let scatter, ship, player, sunMesh, background, stars, envProbe, tool, beam, dust, gmap;
const LU = makeLightUniforms();
const tmp = { v: new V3(), v2: new V3(), v3: new V3(), q: new THREE.Quaternion(), m3: new THREE.Matrix3(), m4: new THREE.Matrix4() };
const cam = { sys: new V3(), quat: new THREE.Quaternion(), local: new V3(), frame: null, chasePos: new V3(), chaseQuat: new THREE.Quaternion(), orbitYaw: 0.6, orbitPitch: 0.25, init: false };

function setBoot(p, msg) { $('bootbar').style.width = Math.round(p * 100) + '%'; if (msg) $('bootmsg').textContent = msg; }
const frameWait = () => new Promise((r) => requestAnimationFrame(() => r()));

// ---------------------------------------------------------------- boot
async function boot() {
  setBoot(0.05, '지형 재질을 굽는 중…');
  await frameWait();
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) { $('bootmsg').textContent = 'WebGL 2를 지원하는 브라우저가 필요합니다.'; return; }
  const tex = bakeTerrainTextures(renderer);
  Object.assign(tex, bakePanelTextures(renderer));
  setBoot(0.15, '구름 볼륨을 만드는 중…');
  await frameWait();
  const noise3D = bakeNoiseVolume(renderer, Q.renderScale < 0.7 ? 96 : 128);
  setBoot(0.25, '은하수를 그리는 중…');
  await frameWait();
  const mw = bakeMilkyWay(renderer, noise3D, 1024);
  background = makeBackground(mw);
  stars = makeStars();
  sunMesh = makeSun();
  scene.add(background, stars, sunMesh);
  envProbe = new EnvProbe(renderer);
  setBoot(0.35, '식생을 기르는 중…');
  await frameWait();
  const foliage = makeFoliageTextures();
  const workers = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
  const pool = new WorkerPool(__WORKER_SRC__, workers);
  LU.uNoise3D.value = noise3D;
  ctx = { renderer, tex, noise3D, pool, scatter: null };
  scatter = new ScatterSystem(renderer, tex, foliage, LU);
  ctx.scatter = scatter;
  applyQualityToWorld();

  // ship + player
  const model = buildShipModel(LU, tex);
  ship = new Ship(model);
  scene.add(model.root);
  player = new Player();
  player.onStep = (sp) => audio.step(sp);
  tool = buildTool();
  vmScene.add(tool);
  beam = new Beam();
  vmScene.add(beam.mesh, beam.spark);
  dust = new SpeedDust();
  scene.add(dust.lines);
  gmap = new GalaxyMap($('mapc'), onMapSelect);

  setBoot(0.45, '항성계를 생성하는 중…');
  await frameWait();
  const saved = loadSave();
  if (saved && saved.star && saved.star !== 'home') { try { currentStar = starById(saved.star); } catch (e) { currentStar = HOME_STAR; } }
  await loadSystem(currentStar);
  if (saved) $('bContinue').hidden = false;

  setBoot(0.6, '착륙 지점을 준비하는 중…');
  if (saved) applySave(saved); else newGameSetup();
  // warm up terrain near the start + all planet roots
  const t0 = performance.now();
  while (performance.now() - t0 < 25000) {
    const jobs = [];
    for (const p of planets) { p.updateRotation(G.time); p.update(tmp.v.set(0, p.radius * 60, 0), 1, jobs, true); }
    const startPlanet = player.planet || ship.frame || planets[0];
    const camL = G.mode === 'foot' ? player.pos : ship.pos;
    startPlanet.update(camL, Q.detail, jobs, true);
    pool.setQueue(jobs);
    const remain = jobs.length + pool.inflight;
    setBoot(0.6 + 0.38 * Math.min(1, 1 - remain / 60), `지형을 생성하는 중… (${remain})`);
    if (remain === 0) break;
    await new Promise((r) => setTimeout(r, 30));
  }
  setBoot(1, '준비 완료');
  // compile programs once to avoid hitches
  updateWorld(0.016, true);
  try { renderer.compile(scene, camera); } catch (e) { /* optional */ }
  $('boot').hidden = true;
  G.state = 'title';
  $('title').hidden = false;
  pipeline.resetExposure = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

async function loadSystem(st) {
  for (const p of planets) { scene.remove(p.group); p.disposeAll(); }
  planets = [];
  scatter.clear();
  system = buildSystem(st);
  star = system.star;
  currentStar = st;
  G.visited.add(st.id);
  for (const d of system.planets) {
    const p = new Planet(d, ctx);
    p.updateRotation(G.time);
    planets.push(p);
    scene.add(p.group);
  }
  if (player && player.planet && !planets.includes(player.planet)) player.planet = null;
  // star rendering parameters
  const c = star.color;
  sunMesh.material.uniforms.uCol.value.set(c[0], c[1], c[2]);
  sunMesh.scale.setScalar(star.radius);
  scatter.planet = null;
}

function planetById(id) { return planets.find((p) => p.id === id) || null; }

function setScatterPlanet(P) {
  if (scatter.planet === P) return;
  if (scatter.planet) { scatter.planet.group.remove(scatter.group); for (const n of scatter.planet.scatterActive) scatter.removeNode(n.key); scatter.planet.scatterActive.clear(); }
  if (P) {
    scatter.setPlanet(P);
    scatter.removed = new Set(G.removed[P.id] || []);
    P.group.add(scatter.group);
  } else scatter.planet = null;
}

// ---------------------------------------------------------------- new game / save
function sunLocalDir(P, t, out) {
  P.updateRotation(t);
  out.copy(new V3().sub(P.pos)).normalize().applyQuaternion(P.quatInv);
  return out;
}

function findStartSpot(P) {
  const rnd = mulberryLite(1234);
  const sNow = sunLocalDir(P, G.time, new V3());
  const sLater = sunLocalDir(P, G.time + 120, new V3());
  P.updateRotation(G.time);
  const sea = P.params.sea === 'water' || P.params.sea === 'lava' ? P.params.seaLevel : -1e9;
  let best = null, bestScore = -1e9;
  const t1 = new V3(), t2 = new V3(), q1 = new V3(), q2 = new V3();
  for (let i = 0; i < 3000; i++) {
    const d = new V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    const el = d.dot(sNow);
    if (el < 0.1 || el > 0.6) continue;
    if (d.dot(sLater) < el) continue; // morning: the sun is still climbing
    const h = P.heightAt(d);
    if (h < sea + 6) continue;
    const m = P.sampler.moist, tC = P.sampler.temp;
    t1.set(0, 1, 0).cross(d).normalize(); t2.copy(d).cross(t1);
    const e = 8 / P.radius;
    const h1 = P.heightAt(q1.copy(d).addScaledVector(t1, e).normalize()), h2 = P.heightAt(q2.copy(d).addScaledVector(t2, e).normalize());
    const slope = Math.hypot(h1 - h, h2 - h) / 8;
    let score = -Math.max(0, slope - 0.08) * 25 - Math.abs(el - 0.32) * 3 - Math.min(3, Math.abs(tC - 17) * 0.12);
    if (P.type === 'temperate' || P.type === 'lush') score -= Math.max(0, 0.5 - m) * 6;
    if (h - sea < 25) score -= 1.5;
    if (score > bestScore) { bestScore = score; best = { dir: d, h }; }
  }
  if (!best) { const d = sNow.clone(); best = { dir: d, h: P.heightAt(d) }; }
  return best;
}
function mulberryLite(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function newGameSetup() {
  G.time = 120;
  G.inv = { carbon: 40, silicon: 30, iron: 20, deut: 0 };
  G.credits = 0;
  G.disc = { planets: {}, kinds: {}, stars: {} };
  G.removed = {};
  const P = planetById(system.start) || planets[0];
  const spot = findStartSpot(P);
  const up = spot.dir;
  const sun = sunLocalDir(P, G.time, new V3());
  // face away from the low morning sun (sun behind-left): front/side lit first view
  const fwd = sun.clone().addScaledVector(up, -sun.dot(up)).normalize().applyAxisAngle(up, 2.45);
  const right = fwd.clone().cross(up).normalize();
  const pPos = up.clone().multiplyScalar(P.radius + spot.h);
  player.place(P, pPos, fwd);
  // ship to the right and slightly ahead
  const sDir = pPos.clone().addScaledVector(right, 13).addScaledVector(fwd, 7).normalize();
  const sR = P.surfaceRadius(sDir) + 2.05;
  ship.frame = P;
  ship.pos.copy(sDir).multiplyScalar(sR);
  const sUp = sDir.clone();
  const sf = fwd.clone().addScaledVector(sUp, -fwd.dot(sUp)).normalize().applyAxisAngle(sUp, 0.9);
  tmp.m4.makeBasis(sf.clone().cross(sUp).normalize(), sUp, sf.clone().negate());
  ship.quat.setFromRotationMatrix(tmp.m4);
  ship.mode = 'landed'; ship.gearT = 1;
  ship.fuel = 60; ship.pulseFuel = 80; ship.hull = 100; ship.shield = 100; ship.warpCells = 0;
  player.life = 100; player.hazard = 100; player.health = 100;
  G.mode = 'foot';
  G.landedOn = P.id;
}

function saveGame() {
  if (G.state !== 'play') return;
  try {
    if (scatter.planet) G.removed[scatter.planet.id] = [...scatter.removed].slice(-3000);
    const d = {
      v: 1, star: currentStar.id, time: G.time, mode: G.mode, inv: G.inv, credits: G.credits, disc: G.disc,
      visited: [...G.visited], removed: G.removed,
      ship: { frame: ship.frame ? ship.frame.id : null, pos: ship.pos.toArray(), quat: ship.quat.toArray(), mode: ship.mode === 'landed' ? 'landed' : 'flying', fuel: ship.fuel, pulseFuel: ship.pulseFuel, hull: ship.hull, shield: ship.shield, warp: ship.warpCells },
      player: { planet: player.planet ? player.planet.id : null, pos: player.pos.toArray(), fwd: player.fwd.toArray(), pitch: player.pitch, life: player.life, hazard: player.hazard, health: player.health },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(d));
  } catch (e) { /* storage may be unavailable */ }
}
function loadSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); return d && d.v === 1 ? d : null; } catch (e) { return null; } }
function applySave(d) {
  G.time = d.time; G.inv = d.inv; G.credits = d.credits || 0; G.disc = d.disc || { planets: {}, kinds: {}, stars: {} };
  G.visited = new Set(d.visited || ['home']); G.removed = d.removed || {};
  const sf = d.ship.frame ? planetById(d.ship.frame) : null;
  ship.frame = sf; ship.pos.fromArray(d.ship.pos); ship.quat.fromArray(d.ship.quat);
  ship.mode = d.ship.mode === 'landed' ? 'landed' : 'flying'; ship.gearT = ship.mode === 'landed' ? 1 : 0;
  ship.fuel = d.ship.fuel; ship.pulseFuel = d.ship.pulseFuel; ship.hull = d.ship.hull; ship.shield = d.ship.shield; ship.warpCells = d.ship.warp || 0;
  ship.speedTarget = 0; ship.vel.set(0, 0, 0);
  const pp = d.player.planet ? planetById(d.player.planet) : null;
  G.mode = d.mode === 'ship' || !pp ? 'ship' : 'foot';
  if (pp) { player.planet = pp; player.pos.fromArray(d.player.pos); player.fwd.fromArray(d.player.fwd); player.pitch = d.player.pitch || 0; }
  else { player.planet = sf || planets[0]; player.pos.copy(ship.pos); }
  player.life = d.player.life; player.hazard = d.player.hazard; player.health = d.player.health || 100;
}

// ---------------------------------------------------------------- input
const keys = new Set();
const input = { mdx: 0, mdy: 0, lmb: false, stickX: 0, stickY: 0 };
let locked = false, dragLook = false;
const touch = new TouchControls({
  key: (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code })),
  mine: (down) => { input.lmb = down; },
  gesture: () => audio.start(),
});
touch.enable(COARSE);
// a touch anywhere switches a hybrid device to touch controls; a real mouse click switches back
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !touch.enabled) { touch.enable(true); applyTouchText(); }
  else if (e.pointerType === 'mouse' && touch.enabled && !COARSE) { touch.enable(false); applyTouchText(); }
}, true);
addEventListener('keydown', (e) => {
  if (e.repeat) { if (e.code === 'Tab') e.preventDefault(); return; }
  keys.add(e.code);
  if (e.code === 'Tab') { e.preventDefault(); if (G.state === 'play' || G.state === 'inv') toggleInv(); return; }
  if (G.state === 'map' && (e.code === 'KeyM' || e.code === 'Escape')) { closeMap(); return; }
  if (G.state === 'inv' && e.code === 'Escape') { toggleInv(); return; }
  if (G.state !== 'play') return;
  switch (e.code) {
    case 'KeyE': onUse(); break;
    case 'KeyC': onScan(); break;
    case 'KeyF': G.flashlight = !G.flashlight; audio.ui(); break;
    case 'KeyM': openMap(); break;
    case 'KeyH': G.hud = !G.hud; $('hud').style.opacity = G.hud ? 1 : 0; break;
    case 'KeyT': pickTarget(); break;
    case 'Space': if (G.mode === 'ship' && ship.mode === 'landed') doTakeoff(); break;
    case 'Escape': if (!locked) openPause(); break;
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); input.lmb = false; touch.releaseAll(); });
canvas.addEventListener('mousedown', (e) => {
  audio.start();
  if (G.state !== 'play' || touch.enabled) return;
  if (!locked) {
    try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { dragLook = true; }); } catch (err) { dragLook = true; }
  }
  if (e.button === 0) input.lmb = true;
  if (!locked) dragLook = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) input.lmb = false; if (!locked) dragLook = false; });
addEventListener('mousemove', (e) => {
  if (G.state !== 'play') return;
  if (locked || dragLook) { input.mdx += e.movementX || 0; input.mdy += e.movementY || 0; }
});
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (!locked && G.state === 'play') openPause();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function key(c) { return keys.has(c) ? 1 : 0; }

// ---------------------------------------------------------------- actions
// key hints written for the keyboard, reworded for the on-screen buttons
const TOUCH_TEXT = [
  ['<b>왼쪽 클릭</b>을 누르고 있으면 채굴 · <b>C</b> 스캔 · <b>Tab</b> 제작', '<b>채굴</b> 버튼을 누르고 있으면 채굴 · <b>스캔</b> · <b>제작</b>'],
  ['<b>Space</b> 이륙', '<b>이륙</b> 버튼'], ['<b>E</b> 하선', '<b>하선</b> 버튼'], ['<b>Tab</b>에서', '<b>제작</b>에서'],
  ['<b>T</b>를 누르고 있으면', '<b>목표</b> 버튼을 누르고 있으면'],
  ['우주선에 다가가 E를 누르면 탑승합니다.', '우주선에 다가가 탑승 버튼을 누르세요.'],
];
function tt(html) { if (!touch.enabled) return html; for (const [a, b] of TOUCH_TEXT) html = html.split(a).join(b); return html; }
function applyTouchText() {
  $('titleFoot').textContent = touch.enabled ? '왼쪽 엄지로 이동하고 오른쪽을 드래그해 둘러봅니다 · 가로 화면을 권장합니다' : '키보드와 마우스로 플레이합니다 · 화면을 클릭하면 마우스가 고정됩니다';
  $('mapHint').textContent = touch.enabled ? '드래그해서 돌리고, 별을 눌러 선택하세요. 두 손가락으로 확대합니다.' : '드래그해서 돌리고, 별을 눌러 선택하세요. 휠로 확대합니다.';
}
applyTouchText();
function toast(html, big = false, ms = 3800) {
  html = tt(html);
  const el = document.createElement('div');
  el.className = 'toast panel' + (big ? ' big' : '');
  el.innerHTML = html;
  $('toasts').prepend(el);
  while ($('toasts').children.length > 5) $('toasts').lastChild.remove();
  setTimeout(() => el.remove(), ms);
}
let subT = 0;
function subtitle(text, ms = 5000) { $('subtitle').textContent = tt(text); $('subtitle').style.opacity = 1; subT = performance.now() + ms; }

function onUse() {
  if (G.mode === 'foot') {
    if (nearShip()) board();
  } else if (G.mode === 'ship') {
    if (ship.mode === 'landed') disembark();
    else if (ship.mode === 'flying') {
      if (ship.planLanding()) { toast('착륙 절차를 시작합니다'); audio.blip(520, 0.2, 0.05); }
      else if (ship.frame && ship.alt < 2000) toast('착륙하려면 고도 300m 이하로 내려가 속도를 줄이세요');
    }
  }
}
function nearShip() { return ship.frame && ship.frame === player.planet && ship.mode === 'landed' && player.pos.distanceTo(ship.pos) < 11; }
function board() {
  G.mode = 'ship'; audio.blip(300, 0.25, 0.06, 'sine', 200);
  cam.init = false;
  player.life = Math.min(100, player.life + 10);
  toast('우주선에 탑승했습니다 · <b>Space</b> 이륙');
}
function disembark() {
  const P = ship.frame;
  if (!P) return;
  const up = ship.pos.clone().normalize();
  const right = new V3(1, 0, 0).applyQuaternion(ship.quat);
  right.addScaledVector(up, -right.dot(up)).normalize();
  const d = ship.pos.clone().addScaledVector(right, -6.5).normalize();
  const fwd = new V3(0, 0, -1).applyQuaternion(ship.quat);
  player.place(P, d.multiplyScalar(P.radius + P.heightAt(d) + 0.1), fwd);
  G.mode = 'foot';
  audio.blip(260, 0.25, 0.06, 'sine', -120);
  if (!G.disc.planets[P.id]) discoverPlanet(P, true);
}
function doTakeoff() {
  if (ship.takeoff()) { toast('이륙 · 연료 10% 사용'); audio.thud(); }
  else toast('이륙 연료가 부족합니다 · <b>Tab</b>에서 연료를 보급하세요', false, 4500);
}
function discoverPlanet(P, landed) {
  if (G.disc.planets[P.id]) return;
  G.disc.planets[P.id] = { name: P.name, type: P.type, landed: !!landed };
  const reward = 120 + Math.round(P.radius / 1000);
  G.credits += reward;
  toast(`<b>새로운 행성 기록</b><br>${P.name} · ${P.typeInfo.label} <span class="num">+${reward}</span> 크레딧`, true, 6000);
  audio.pickup();
}
function onScan() {
  if (G.mode === 'foot') {
    if (performance.now() - G.scanT < 3500) return;
    G.scanT = performance.now();
    audio.scan();
    G.scanList = scatter.scan(player.pos, 350);
    const n = G.scanList.length;
    setTimeout(() => toast(n ? `스캔 완료 · 광물 반응 <b class="num">${n}</b>곳` : '스캔 완료 · 근처에 광물 반응이 없습니다'), 900);
  } else {
    // orbital scan of the planet in view / nearest
    const P = nearestPlanet();
    if (P && P.d < P.p.radius * 40) {
      audio.scan();
      if (!G.disc.planets[P.p.id]) setTimeout(() => discoverPlanet(P.p, false), 1200);
      else toast(`${P.p.name}: ${P.p.typeInfo.desc}`);
    } else toast('스캔 범위 안에 행성이 없습니다');
  }
}
function pickTarget() {
  if (G.mode !== 'ship') return;
  let best = null, bd = 1e9;
  const f = new V3(0, 0, -1).applyQuaternion(cam.quat);
  for (const p of planets) {
    const d = p.pos.clone().sub(cam.sys);
    const ang = Math.acos(Math.min(1, d.clone().normalize().dot(f)));
    if (ang < bd) { bd = ang; best = p; }
  }
  G.target = G.target === best ? null : best;
  if (G.target) toast(`목표 지정: <b>${G.target.name}</b> · <b>T</b>를 누르고 있으면 기수를 돌립니다`);
  audio.ui();
}
function nearestPlanet() {
  let best = null;
  for (const p of planets) {
    const d = cam.sys.distanceTo(p.pos) - p.radius;
    if (!best || d < best.d) best = { p, d };
  }
  return best;
}

// ---------------------------------------------------------------- panels
const RECIPES = [
  { id: 'life', t: '생명 유지 충전', c: '탄소 20', need: { carbon: 20 }, ok: () => player.life < 99, do: () => { player.life = Math.min(100, player.life + 50); } },
  { id: 'haz', t: '환경 보호막 충전', c: '규소 15', need: { silicon: 15 }, ok: () => player.hazard < 99, do: () => { player.hazard = Math.min(100, player.hazard + 50); } },
  { id: 'fuel', t: '이륙 연료 보급', c: '철 20 · 탄소 15 (우주선 근처)', need: { iron: 20, carbon: 15 }, ok: () => ship.fuel < 99 && (G.mode === 'ship' || nearShipAny()), do: () => { ship.fuel = Math.min(100, ship.fuel + 40); } },
  { id: 'pulse', t: '펄스 연료 보급', c: '규소 25 · 철 10 (우주선 근처)', need: { silicon: 25, iron: 10 }, ok: () => ship.pulseFuel < 99 && (G.mode === 'ship' || nearShipAny()), do: () => { ship.pulseFuel = Math.min(100, ship.pulseFuel + 50); } },
  { id: 'hull', t: '선체 수리', c: '철 35 (우주선 근처)', need: { iron: 35 }, ok: () => ship.hull < 99 && (G.mode === 'ship' || nearShipAny()), do: () => { ship.hull = Math.min(100, ship.hull + 40); ship.shield = 100; } },
  { id: 'warp', t: '워프 셀 제작', c: '중수소 50 · 철 25 · 규소 25', need: { deut: 50, iron: 25, silicon: 25 }, ok: () => ship.warpCells < 5, do: () => { ship.warpCells++; } },
];
const RES_NAMES = { carbon: '탄소', silicon: '규소', iron: '철', deut: '중수소' };
function nearShipAny() { return ship.frame && player.planet === ship.frame && player.pos.distanceTo(ship.pos) < 25; }
function canCraft(r) { for (const k in r.need) if ((G.inv[k] || 0) < r.need[k]) return false; return r.ok(); }
function renderInv() {
  $('resList').innerHTML = Object.keys(RES_NAMES).map((k) => `<div><span>${RES_NAMES[k]}</span><b class="num">${G.inv[k] || 0}</b></div>`).join('') +
    `<div><span>워프 셀</span><b class="num">${ship.warpCells}</b></div><div><span>크레딧</span><b class="num">${G.credits}</b></div>`;
  $('recipes').innerHTML = RECIPES.map((r) => `<div class="recipe"><div><div class="t">${r.t}</div><div class="c">${r.c}</div></div><button data-r="${r.id}" ${canCraft(r) ? '' : 'disabled'}>제작</button></div>`).join('');
  const pl = Object.values(G.disc.planets);
  const kinds = Object.keys(G.disc.kinds).length;
  $('discList').innerHTML = `<b>탐사 기록</b> · 행성 <span class="num">${pl.length}</span> · 생물·광물 <span class="num">${kinds}</span> · 방문한 항성 <span class="num">${G.visited.size}</span><br>` +
    pl.slice(-6).map((p) => `${p.name} (${TYPE_INFO[p.type].label}${p.landed ? ', 착륙' : ''})`).join('<br>');
}
$('recipes').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-r]');
  if (!b) return;
  const r = RECIPES.find((x) => x.id === b.dataset.r);
  if (!canCraft(r)) return;
  for (const k in r.need) G.inv[k] -= r.need[k];
  r.do();
  audio.pickup();
  renderInv();
});
function toggleInv() {
  if (G.state === 'inv') { $('inv').hidden = true; G.state = 'play'; requestLock(); }
  else if (G.state === 'play') { $('inv').hidden = false; G.state = 'inv'; renderInv(); unlock(); }
}
$('invClose').onclick = () => toggleInv();
// tapping outside a sheet closes it (handy on touch screens)
$('inv').addEventListener('click', (e) => { if (e.target === $('inv')) toggleInv(); });
$('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').hidden = true; });
function requestLock() { if (touch.enabled) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* not allowed */ } }
function unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

function openPause() {
  if (G.state !== 'play') return;
  G.state = 'pause'; $('pause').hidden = false;
  syncSettingsUI();
  saveGame();
}
function syncSettingsUI() { $('sQ').value = S.quality; $('sSens').value = S.sens; $('sInv').value = String(S.invertY); $('sFov').value = S.fov; $('sVol').value = S.vol; $('sMus').value = S.music; }
syncSettingsUI();
function closePause() { $('pause').hidden = true; G.state = 'play'; requestLock(); }
$('pResume').onclick = closePause;
$('pTitle').onclick = () => { saveGame(); $('pause').hidden = true; toTitle(); };
$('pHelp').onclick = () => { $('help').hidden = false; };
$('helpClose').onclick = () => { $('help').hidden = true; };
$('bHelp').onclick = () => { $('help').hidden = false; };
$('bSettings').onclick = () => { syncSettingsUI(); G.state = 'pause'; $('pauseTitle').textContent = '설정'; $('pause').hidden = false; $('title').hidden = true; G.fromTitle = true; };
for (const id of ['sQ', 'sSens', 'sInv', 'sFov', 'sVol', 'sMus']) $(id).addEventListener('input', onSettings);
function onSettings() {
  const prevQ = S.quality;
  S.quality = $('sQ').value; S.sens = +$('sSens').value; S.invertY = +$('sInv').value; S.fov = +$('sFov').value; S.vol = +$('sVol').value; S.music = +$('sMus').value;
  try { localStorage.setItem(SET_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
  camera.fov = S.fov; camera.updateProjectionMatrix();
  audio.master = S.vol; audio.musicVol = S.music; if (audio.out) audio.out.gain.value = S.vol;
  if (prevQ !== S.quality) { Q = { ...PRESETS[S.quality] }; pipeline.setQuality(Q); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dpr)); applyQualityToWorld(); resize(); }
}
function applyQualityToWorld() {
  for (const l of [sunLight, sunFar]) {
    const ms = l === sunFar ? Math.min(Q.shadow, 2048) : Q.shadow;
    l.shadow.mapSize.set(ms, ms);
    if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }
  }
  TERRAIN_Q.uTreeDist.value = Q.treeDist; TERRAIN_Q.uGrassDist.value = Q.grass > 0 ? Q.grassDist : 0.01;
  if (scatter) { scatter.quality.treeDist = Q.treeDist; scatter.quality.grassDist = Q.grassDist; scatter.quality.density = Q.grass; scatter.mats.grass.userData.fadeU.value = Q.grassDist; scatter.dirty = true; }
}

$('bNew').onclick = async () => {
  if (loadSave() && !G.confirmNew) { G.confirmNew = true; $('bNew').textContent = '기존 기록을 지우고 새로 시작'; return; }
  audio.start();
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  if (currentStar.id !== 'home') await loadSystem(HOME_STAR);
  G.visited = new Set(['home']);
  newGameSetup();
  startPlay(true);
};
$('bContinue').onclick = () => { audio.start(); startPlay(false); };
// fullscreen (and landscape lock where the browser allows it) for phones
try { if (document.fullscreenEnabled || document.webkitFullscreenEnabled) document.body.classList.add('canfs'); } catch (e) { /* ignore */ }
$('bFull').onclick = async () => {
  const el = document.documentElement;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) { await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()); return; }
    await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen());
    try { await screen.orientation.lock('landscape'); } catch (e) { /* not supported */ }
  } catch (e) { $('bFull').textContent = '전체 화면을 사용할 수 없습니다'; }
};
addEventListener('fullscreenchange', () => { $('bFull').textContent = document.fullscreenElement ? '전체 화면 끝내기' : '전체 화면'; });
function startPlay(fresh) {
  $('title').hidden = true;
  $('hud').hidden = false;
  G.state = 'play';
  cam.init = false;
  pipeline.resetExposure = true;
  requestLock();
  if (fresh) {
    setTimeout(() => subtitle('착륙선 시스템 정상. 주변을 탐사하고 자원을 모으세요. 우주선에 다가가 E를 누르면 탑승합니다.', 8000), 1200);
    setTimeout(() => toast('<b>왼쪽 클릭</b>을 누르고 있으면 채굴 · <b>C</b> 스캔 · <b>Tab</b> 제작'), 3000);
  }
}
function toTitle() {
  G.state = 'title'; $('hud').hidden = true; $('title').hidden = false; $('pauseTitle').textContent = '일시 정지';
  $('bContinue').hidden = !loadSave(); unlock();
}
$('pause').addEventListener('click', (e) => { if (e.target === $('pause') && G.fromTitle) { $('pause').hidden = true; G.fromTitle = false; G.state = 'title'; $('title').hidden = false; $('pauseTitle').textContent = '일시 정지'; } });
$('pResume').addEventListener('click', () => { if (G.fromTitle) { G.fromTitle = false; $('pause').hidden = true; G.state = 'title'; $('title').hidden = false; $('pauseTitle').textContent = '일시 정지'; } });

// ---------------------------------------------------------------- galaxy map + warp
function openMap() {
  G.state = 'map'; $('map').hidden = false; unlock();
  gmap.range = 30;
  gmap.open(currentStar, G.visited);
  onMapSelect(null);
}
function closeMap() { $('map').hidden = true; G.state = 'play'; requestLock(); }
$('mapClose').onclick = closeMap;
function onMapSelect(s) {
  const info = $('mapInfo');
  if (!s) {
    info.innerHTML = `<h3>${currentStar.name}</h3><p>${currentStar.clsName} · 현재 항성계</p><p>보유 워프 셀 <span class="num">${ship.warpCells}</span>개 · 도약 거리 <span class="num">30</span>광년</p><p>다른 별을 선택하세요.</p>`;
    return;
  }
  const d = s.pos.distanceTo(currentStar.pos);
  const inSpace = G.mode === 'ship' && ship.mode === 'flying' && (!ship.frame || ship.alt > (ship.frame.params.atmo ? ship.frame.params.atmo.height + 2000 : 3000));
  const can = s.id !== currentStar.id && d <= 30 && ship.warpCells > 0 && inSpace;
  const why = s.id === currentStar.id ? '지금 있는 항성계입니다.' : d > 30 ? '도약 거리를 벗어났습니다.' : ship.warpCells < 1 ? '워프 셀이 필요합니다 (중수소·철·규소로 제작).' : !inSpace ? '대기권 밖 우주 공간에서만 도약할 수 있습니다.' : '';
  info.innerHTML = `<h3>${s.name}</h3><p>${s.clsName} (${s.cls}형) · 표면 온도 <span class="num">${Math.round(s.temp)}</span>K</p><p>거리 <span class="num">${d.toFixed(1)}</span>광년${G.visited.has(s.id) ? ' · 방문함' : ''}</p>${why ? `<p>${why}</p>` : ''}<div class="row-btn"><button class="pri" id="warpGo" ${can ? '' : 'disabled'}>도약 · 워프 셀 1개</button></div>`;
  const b = $('warpGo');
  if (b) b.onclick = () => { closeMap(); warpTo(s); };
}
let warp = null;
function warpTo(s) {
  ship.warpCells--;
  warp = { t: 0, target: s, swapped: false };
  audio.warp();
  ship.pulse = false;
  toast(`<b>${s.name}</b>(으)로 도약합니다`, true);
}
async function updateWarp(dt) {
  if (!warp) return;
  warp.t += dt;
  const T = warp.t;
  pipeline.warp = Math.min(1, T / 1.5) * (T < 3.2 ? 1 : Math.max(0, 1 - (T - 3.2) / 1.2));
  $('flash').style.opacity = T > 2.6 && T < 3.3 ? 0.9 : 0;
  if (T > 2.9 && !warp.swapped) {
    warp.swapped = true;
    if (G.mode === 'ship') ship.frame = null;
    await loadSystem(warp.target);
    // arrive near the outer approach to a random planet, facing it
    const P = planets[Math.floor(Math.random() * planets.length)];
    const dir = P.pos.clone().normalize();
    const side = new V3(0, 1, 0).cross(dir).normalize();
    ship.frame = null;
    // arrive on the day side, slightly off the star line, so the planet greets us lit
    ship.pos.copy(P.pos).addScaledVector(dir, -P.radius * 12).addScaledVector(side, P.radius * 6).add(new V3(0, P.radius * 2.5, 0));
    const look = P.pos.clone().sub(ship.pos).normalize();
    tmp.m4.lookAt(new V3(), look, new V3(0, 1, 0));
    ship.quat.setFromRotationMatrix(tmp.m4);
    ship.vel.copy(look).multiplyScalar(800); ship.speedTarget = 800; ship.mode = 'flying';
    G.mode = 'ship'; cam.init = false;
    setScatterPlanet(null);
    pipeline.resetExposure = true;
    if (!G.disc.stars[warp.target.id]) { G.disc.stars[warp.target.id] = true; G.credits += 300; }
    saveGame();
  }
  if (T > 4.6) { pipeline.warp = 0; warp = null; subtitle(`${currentStar.name} 항성계 · ${currentStar.clsName}. 행성 ${planets.length}개가 감지되었습니다.`, 6000); }
}

// ---------------------------------------------------------------- frame update
const env = { nearestSurface: 1e12, nearestAtmo: 0 };
const shipIn = { pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false, pulse: false };
let hudT = 0, saveT = 0, last = 0;

function soi(P) { return P.radius * 5; }

function updateFrames() {
  // ship sphere-of-influence transitions
  if (!ship.frame) {
    for (const P of planets) {
      if (ship.pos.distanceTo(P.pos) < soi(P)) {
        ship.frame = P;
        ship.pos.sub(P.pos).applyQuaternion(P.quatInv);
        ship.vel.applyQuaternion(P.quatInv);
        ship.quat.premultiply(P.quatInv);
        if (G.mode === 'ship') { cam.chasePos.sub(P.pos).applyQuaternion(P.quatInv); cam.chaseQuat.premultiply(P.quatInv); }
        break;
      }
    }
  } else {
    const P = ship.frame;
    if (ship.pos.length() > soi(P) * 1.05) {
      ship.pos.applyQuaternion(P.quat).add(P.pos);
      ship.vel.applyQuaternion(P.quat);
      ship.quat.premultiply(P.quat);
      if (G.mode === 'ship') { cam.chasePos.applyQuaternion(P.quat).add(P.pos); cam.chaseQuat.premultiply(P.quat); }
      ship.frame = null;
    }
  }
}

function toSys(frame, p, out) { return frame ? out.copy(p).applyQuaternion(frame.quat).add(frame.pos) : out.copy(p); }

function gameUpdate(dt) {
  G.time += dt;
  for (const P of planets) P.updateRotation(G.time);
  const sens = 0.0022 * S.sens;
  const tj = touch.joy;
  if (touch.enabled) { const l = touch.takeLook(); input.mdx += l.x * 1.7; input.mdy += l.y * 1.7; }
  const dy = input.mdy * (S.invertY ? -1 : 1);
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));

  if (G.mode === 'foot') {
    const P = player.planet;
    const pin = {
      lookX: input.mdx * sens, lookY: dy * sens,
      moveF: clamp1(key('KeyW') - key('KeyS') - tj.y), moveR: clamp1(key('KeyD') - key('KeyA') + tj.x),
      // pushing the touch stick to its rim runs
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(tj.x, tj.y) > 0.93,
      jump: keys.has('Space') && !G.jumpWas, jumpHeld: keys.has('Space'),
    };
    G.jumpWas = keys.has('Space');
    player.update(dt, pin, scatter);
    updateSurvival(dt, P);
    updateMining(dt);
  } else {
    // virtual stick from mouse
    if (ship.mode === 'landed') {
      cam.orbitYaw -= input.mdx * sens; cam.orbitPitch = Math.max(-0.2, Math.min(1.2, cam.orbitPitch + dy * sens));
      input.stickX = input.stickY = 0;
    } else {
      input.stickX = Math.max(-1, Math.min(1, input.stickX + input.mdx * 0.0035 * S.sens));
      input.stickY = Math.max(-1, Math.min(1, input.stickY + dy * 0.0035 * S.sens));
      const l = Math.hypot(input.stickX, input.stickY); if (l > 1) { input.stickX /= l; input.stickY /= l; }
      const dz = (v) => (Math.abs(v) < 0.04 ? 0 : v);
      if (touch.stick.on) { input.stickX = touch.stick.x; input.stickY = touch.stick.y * (S.invertY ? -1 : 1); }
      else if (touch.stickWas) { input.stickX = input.stickY = 0; } // a released touch stick centres at once
      touch.stickWas = touch.stick.on;
      shipIn.yaw = dz(input.stickX); shipIn.pitch = dz(input.stickY);
      input.stickX *= Math.exp(-dt * 1.2); input.stickY *= Math.exp(-dt * 1.2);
    }
    const dzt = (v) => (Math.abs(v) < 0.12 ? 0 : v);
    shipIn.roll = clamp1(key('KeyD') - key('KeyA') + dzt(tj.x));
    shipIn.throttle = clamp1(key('KeyW') - key('KeyS') - dzt(tj.y));
    shipIn.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    shipIn.pulse = keys.has('Space') && ship.mode === 'flying';
    if (ship.mode === 'landed' && (key('KeyW') || tj.y < -0.8)) doTakeoff();
    // target alignment
    if (G.target && keys.has('KeyT') && ship.mode === 'flying') {
      const tgtLocal = ship.frame ? G.target.pos.clone().sub(ship.frame.pos).applyQuaternion(ship.frame.quatInv) : G.target.pos.clone();
      const dir = tgtLocal.sub(ship.pos).normalize();
      tmp.m4.lookAt(new V3(), dir, new V3(0, 1, 0).applyQuaternion(ship.quat));
      tmp.q.setFromRotationMatrix(tmp.m4);
      ship.quat.slerp(tmp.q, 1 - Math.exp(-dt * 2));
      shipIn.pitch = shipIn.yaw = 0;
    }
    // environment for pulse drive
    env.nearestSurface = 1e12; env.nearestAtmo = 0;
    const sp = toSys(ship.frame, ship.pos, tmp.v);
    for (const P of planets) {
      const d = sp.distanceTo(P.pos) - P.radius;
      if (d < env.nearestSurface) { env.nearestSurface = d; env.nearestAtmo = P.params.atmo ? P.params.atmo.height : 2000; }
    }
    const sd = sp.distanceTo(new V3()) - star.radius * 3;
    if (sd < env.nearestSurface) { env.nearestSurface = sd; env.nearestAtmo = star.radius * 2; }
    const prevMode = ship.mode;
    ship.update(dt, shipIn, env);
    if (prevMode === 'landing' && ship.mode === 'landed') {
      audio.thud(); toast('착륙 완료 · <b>E</b> 하선');
      if (ship.frame && !G.disc.planets[ship.frame.id]) discoverPlanet(ship.frame, true);
      else if (ship.frame && G.disc.planets[ship.frame.id]) G.disc.planets[ship.frame.id].landed = true;
    }
    if (ship.msg) { toast(ship.msg); ship.msg = null; }
    updateFrames();
    // life support recharges inside
    player.life = Math.min(100, player.life + dt * 2);
    player.hazard = Math.min(100, player.hazard + dt * 4);
    // star heat
    if (sd < star.radius * 4) { ship.damage(dt * 25); }
    if (ship.hull <= 0) shipDestroyed();
    ship.shield = Math.min(100, ship.shield + dt * (performance.now() - (ship.lastHit || 0) > 4000 ? 6 : 0));
  }
  input.mdx = 0; input.mdy = 0;
  if (G.mode === 'foot' && player.planet !== ship.frame) { /* nothing */ }
}

function localTemp(P, pos) {
  const up = pos.clone().normalize();
  P.heightAt(up);
  const base = P.sampler.temp;
  const sl = P.pos.clone().negate().normalize().applyQuaternion(P.quatInv);
  const el = up.dot(sl);
  return base + (el > 0 ? el * 16 : el * 22) + (P.type === 'barren' ? el * 60 : 0);
}

function updateSurvival(dt, P) {
  player.life = Math.max(0, player.life - dt * 0.12);
  const T = localTemp(P, player.pos);
  G.localTemp = T;
  let drain = 0, why = '';
  if (T > 42) { drain = (T - 42) * 0.04 + 0.4; why = '고온'; }
  if (T < -12) { drain = (-12 - T) * 0.035 + 0.4; why = '극저온'; }
  if (P.type === 'toxic') { drain += 0.55; why = why || '유독성 대기'; }
  if (P.type === 'barren') { drain += 0.35; why = why || '진공·방사선'; }
  if (P.type === 'volcanic') { drain += 0.3; why = why || '화산 가스'; }
  if (P.params.sea === 'lava' && player.pos.length() < P.radius + P.params.seaLevel + 1.2) { player.health -= dt * 30; why = '용암'; }
  G.hazardWhy = why;
  if (drain > 0) player.hazard = Math.max(0, player.hazard - drain * dt);
  else player.hazard = Math.min(100, player.hazard + dt * 0.8);
  if (player.hazard <= 0 && drain > 0) player.health -= dt * 4;
  if (player.life <= 0) player.health -= dt * 3;
  if (player.health <= 0) playerDown();
}
function playerDown() {
  for (const k in G.inv) G.inv[k] = Math.floor(G.inv[k] * 0.5);
  player.health = 100; player.life = 60; player.hazard = 60;
  if (ship.frame) {
    const up = ship.pos.clone().normalize();
    const d = ship.pos.clone().addScaledVector(new V3(1, 0, 0).applyQuaternion(ship.quat), -7).normalize();
    player.place(ship.frame, d.multiplyScalar(ship.frame.radius + ship.frame.heightAt(d) + 0.2), new V3(0, 0, -1).applyQuaternion(ship.quat));
    void up;
  }
  $('flash').style.background = '#000'; $('flash').style.opacity = 1;
  setTimeout(() => { $('flash').style.opacity = 0; setTimeout(() => { $('flash').style.background = '#fff'; }, 400); }, 1200);
  toast('의식을 잃었습니다. 우주선 옆에서 깨어났지만 자원 절반을 잃었습니다.', true, 6000);
}
function shipDestroyed() {
  ship.hull = 40; ship.shield = 0;
  toast('선체가 크게 손상되어 비상 시스템이 작동했습니다.', true);
}

// mining with the tool
function updateMining(dt) {
  const P = player.planet;
  const eye = player.eyePos(tmp.v);
  const dir = new V3(0, 0, -1).applyQuaternion(player.orientation(tmp.q));
  const hit = scatter.raycast(eye, dir, 14);
  G.aim = hit;
  const firing = input.lmb && G.toolHeat < 100 && !G.overheat;
  if (firing) {
    G.toolHeat = Math.min(100, G.toolHeat + dt * 14);
    if (G.toolHeat >= 100) { G.overheat = true; toast('채굴 도구 과열 · 잠시 식히는 중'); }
  } else G.toolHeat = Math.max(0, G.toolHeat - dt * (G.overheat ? 22 : 30));
  if (G.overheat && G.toolHeat <= 0) G.overheat = false;
  G.firing = firing;
  if (firing && hit) {
    const id = hit.key + ':' + hit.index;
    if (!G.mine || G.mine.id !== id) G.mine = { id, t: 0, hit };
    G.mine.t += dt;
    const K = KINDS[hit.type];
    if (G.mine.t >= K.hp * (hit.type <= ST.DEAD ? 1 : Math.max(0.6, hit.scale * 0.6))) {
      scatter.remove(hit);
      const amt = Math.round((K.amt[0] + Math.random() * (K.amt[1] - K.amt[0])) * (hit.type <= ST.DEAD ? 1 : Math.max(0.5, hit.scale)));
      G.inv[K.res] = Math.min(999, (G.inv[K.res] || 0) + amt);
      toast(`+<b class="num">${amt}</b> ${RES_NAMES[K.res]} <span style="opacity:.6">· ${K.name}</span>`);
      audio.pickup();
      const dk = P.id + ':' + hit.type;
      if (!G.disc.kinds[dk]) { G.disc.kinds[dk] = true; G.credits += 25; toast(`새로운 표본 기록: <b>${K.name}</b> +25 크레딧`); }
      G.mine = null;
    }
  } else if (!firing) G.mine = null;
}

// ---------------------------------------------------------------- camera + world transforms
function updateCamera(dt) {
  if (G.state === 'title' || G.state === 'boot') {
    // slow cinematic drift around the start planet: three-quarter lit, sun just off frame
    const P = player.planet || planets[0];
    const sunD = P.pos.clone().negate().normalize();
    const side = new V3(0, 1, 0).cross(sunD).normalize();
    const upv = sunD.clone().cross(side).normalize();
    const t = G.time * 0.0025;
    const a = 1.05 + Math.sin(t) * 0.12;
    const dirC = sunD.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).addScaledVector(upv, 0.22).normalize();
    const pos = P.pos.clone().addScaledVector(dirC, P.radius * 2.7);
    cam.sys.copy(pos);
    const right = dirC.clone().negate().cross(upv).normalize();
    const look = P.pos.clone().addScaledVector(right, -P.radius * 0.62);
    tmp.m4.lookAt(pos, look, upv);
    cam.quat.setFromRotationMatrix(tmp.m4);
    cam.frame = null;
    camera.near = 50;
    return;
  }
  if (G.mode === 'foot') {
    const P = player.planet;
    cam.frame = P;
    player.eyePos(cam.local);
    player.orientation(tmp.q);
    cam.sys.copy(cam.local).applyQuaternion(P.quat).add(P.pos);
    cam.quat.copy(P.quat).multiply(tmp.q);
    camera.near = 0.08;
  } else {
    const F = ship.frame;
    const up = new V3(0, 1, 0).applyQuaternion(ship.quat);
    const fwd = new V3(0, 0, -1).applyQuaternion(ship.quat);
    let desired, look;
    if (ship.mode === 'landed') {
      const yaw = cam.orbitYaw, pitch = cam.orbitPitch;
      const off = new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch) + 0.1, Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(22).applyQuaternion(ship.quat);
      desired = ship.pos.clone().add(off);
      look = ship.pos.clone().addScaledVector(up, 1.5);
    } else {
      const back = ship.pulse ? 30 : 17 + ship.throttleVis * 4;
      desired = ship.pos.clone().addScaledVector(up, ship.pulse ? 5.5 : 4.4).addScaledVector(fwd, -back);
      look = ship.pos.clone().addScaledVector(fwd, 40).addScaledVector(up, 1.2);
    }
    if (!cam.init) { cam.chasePos.copy(desired); cam.init = true; tmp.m4.lookAt(desired, look, up); cam.chaseQuat.setFromRotationMatrix(tmp.m4); }
    const k = ship.mode === 'landed' ? 1 - Math.exp(-dt * 6) : 1 - Math.exp(-dt * (ship.pulse ? 12 : 9));
    // follow in the ship frame; velocity feed-forward keeps the chase stable at speed
    cam.chasePos.addScaledVector(ship.vel, dt).lerp(desired, k);
    tmp.m4.lookAt(cam.chasePos, look, up);
    tmp.q.setFromRotationMatrix(tmp.m4);
    cam.chaseQuat.slerp(tmp.q, 1 - Math.exp(-dt * 10));
    cam.frame = F;
    if (F) { cam.local.copy(cam.chasePos); cam.sys.copy(cam.chasePos).applyQuaternion(F.quat).add(F.pos); cam.quat.copy(F.quat).multiply(cam.chaseQuat); }
    else { cam.sys.copy(cam.chasePos); cam.quat.copy(cam.chaseQuat); }
    camera.near = 0.25;
    // keep the camera above the ground
    if (F) {
      const r = cam.local.length(), g = F.surfaceRadius(cam.local.clone().normalize()) + 1.5;
      if (r < g) { cam.local.setLength(g); cam.chasePos.copy(cam.local); cam.sys.copy(cam.local).applyQuaternion(F.quat).add(F.pos); }
    }
  }
  const fovT = S.fov + (G.mode === 'ship' ? (ship.pulse ? 14 : ship.boost ? 6 : 0) : 0) + (warp ? pipeline.warp * 30 : 0);
  camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 3));
}

let envTex = null;
function updateWorld(dt, force) {
  // ---- camera-relative placement ----
  camera.position.set(0, 0, 0);
  camera.quaternion.copy(cam.quat);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const cs = cam.sys;
  const starRel = tmp.v3.copy(cs).negate(); // star at origin
  sunMesh.position.copy(starRel);
  const dStar = starRel.length();
  const dRef = 5e7;
  const E0 = 3.0;
  const Omega = Math.PI * (star.radius / dRef) ** 2;
  sunMesh.material.uniforms.uL.value = Math.min(6e4, E0 / Omega);
  const sunDir = starRel.clone().normalize();
  const Ecam = E0 * Math.min(4, (dRef / Math.max(dStar, star.radius * 2)) ** 2);

  // planets
  let near = null;
  const jobs = [];
  for (const P of planets) {
    P.group.position.copy(P.pos).sub(cs);
    P.group.quaternion.copy(P.quat);
    const rel = cs.clone().sub(P.pos);
    const d = rel.length();
    const surf = d - P.radius;
    if (!near || surf < near.surf) near = { P, surf, rel };
    const camLocal = rel.clone().applyQuaternion(P.quatInv);
    if (G.state !== 'boot' || force) P.update(camLocal, Q.detail, jobs);
    // per-planet uniforms
    const U = P.U;
    U.uPlanetPos.value.copy(P.pos).sub(cs);
    const sdP = P.pos.clone().negate().normalize();
    U.uSunDirW.value.copy(sdP);
    U.uTime.value = G.time;
    tmp.m4.makeRotationFromQuaternion(P.quatInv);
    U.uPlanetRotInv.value.setFromMatrix4(tmp.m4);
    if (P.params.clouds) { const w = P.params.t.windDir; U.uWind.value.set(w[0], w[1] * 0.2, w[2]).normalize().multiplyScalar(G.time * P.params.clouds.windSpeed); }
    const inAtmo = P.params.atmo ? d < P.radius + P.params.atmo.height : d < P.radius + 3000;
    U.uCamDayK.value = inAtmo ? smoothstep(-0.3, 0.08, rel.clone().normalize().dot(sdP)) : 1;
    P.terrainMat.userData.TU && (P.terrainMat.userData.TU.uScan.value.w = -1);
    if (P.atmo) {
      const A = P.atmo.U;
      A.uRo.value.copy(rel);
      A.uSunDir.value.copy(sdP);
      const Ep = E0 * (dRef / P.pos.length()) ** 2;
      A.uSunE.value.set(star.color[0] * Ep, star.color[1] * Ep, star.color[2] * Ep);
      A.uPlanetRotInv.value.copy(U.uPlanetRotInv.value);
      A.uWind.value.copy(U.uWind.value);
    }
  }
  // prefetch around the ship while on foot so boarding is seamless
  if (G.state === 'title' && player.planet) player.planet.update(player.pos, Q.detail, jobs, true);
  ctx.pool.setQueue(jobs);

  // scatter lives on the planet we are closest to (when close enough)
  const scatterP = near && near.surf < 30000 ? near.P : null;
  setScatterPlanet(scatterP);
  if (scatterP) {
    // keep a clearing around the landed ship so trees never grow through it
    const want = ship.mode === 'landed' && ship.frame === scatterP ? ship.pos : null;
    const cur = scatter.clearings[0];
    if ((!!want !== !!cur) || (want && cur.p.distanceToSquared(want) > 0.25)) {
      scatter.clearings = want ? [{ p: want.clone(), r: 9 }] : [];
      scatter.dirty = true;
    }
    scatter.update(near.rel.clone().applyQuaternion(scatterP.quatInv));
  }

  // ---- shared light uniforms (nearest planet) ----
  const NP = near ? near.P : null;
  if (NP) {
    const U = NP.U;
    for (const k of ['uPlRp', 'uPlRa', 'uPlTrans', 'uHasAtmo', 'uCloudOn', 'uCloudBase', 'uCloudTop', 'uCloudCov', 'uCloudDens', 'uCamDayK']) LU[k].value = U[k].value;
    LU.uPlanetPos.value.copy(U.uPlanetPos.value); LU.uSunDirW.value.copy(U.uSunDirW.value);
    LU.uPlanetRotInv.value.copy(U.uPlanetRotInv.value); LU.uWind.value.copy(U.uWind.value);
  }
  LU.uTime.value = G.time;

  // ---- sun light + shadows ----
  const sc = star.color;
  const camFwd = new V3(0, 0, -1).applyQuaternion(cam.quat);
  const nearHalf = G.mode === 'foot' ? 26 : 110, farHalf = G.mode === 'foot' ? 380 : 1600;
  const cn = placeCascade(sunLight, nearHalf, camFwd.clone().multiplyScalar(nearHalf * 0.55), sunDir, NP, sc, Ecam);
  placeCascade(sunFar, farHalf, camFwd.clone().multiplyScalar(farHalf * 0.45), sunDir, NP, sc, Ecam);
  CSM.uCsmC.value.copy(cn); CSM.uCsmR.value = nearHalf;

  // flashlight
  flash.intensity = G.flashlight && G.mode === 'foot' ? 140 : 0;
  const cf = new V3(0, 0, -1).applyQuaternion(cam.quat);
  flash.position.set(0.25, -0.3, 0).applyQuaternion(cam.quat);
  flash.target.position.copy(cf).multiplyScalar(10);
  flash.target.updateMatrixWorld();

  // ---- ship transform ----
  toSys(ship.frame, ship.pos, tmp.v).sub(cs);
  ship.model.root.position.copy(tmp.v);
  ship.model.root.quaternion.copy(ship.frame ? ship.frame.quat : tmp.q.identity()).multiply(ship.quat);
  ship.animate(G.time);

  // ---- environment light ----
  const relNP = near ? near.rel : new V3(1e12, 0, 0);
  const sunE = new V3(sc[0] * Ecam, sc[1] * Ecam, sc[2] * Ecam);
  const sdNP = NP ? NP.U.uSunDirW.value : sunDir;
  const envOk = envProbe.update(NP && near.surf < NP.radius * 6 ? NP : null, relNP, sdNP, sunE, force);
  if (envOk && envOk !== envTex) { envTex = envOk; scene.environment = envTex; vmScene.environment = envTex; }

  // background stars dim when inside a bright atmosphere (they are also attenuated by the pass)
  stars.material.uniforms.uScale.value = renderer.getPixelRatio() * Q.renderScale;

  // viewmodel light follows the sun in camera space
  const invQ = cam.quat.clone().invert();
  vmScene.environmentRotation.setFromQuaternion(cam.quat);
  vmSun.position.copy(sunDir).applyQuaternion(invQ);
  const T = NP ? sunTransmittanceCPU(NP, relNP, sdNP, new V3()) : new V3(1, 1, 1);
  vmSun.color.setRGB(sc[0] * T.x, sc[1] * T.y, sc[2] * T.z); vmSun.intensity = Ecam * 0.9;
  const dayK = NP ? smoothstep(-0.25, 0.2, relNP.clone().normalize().dot(sdNP)) : 0;
  vmAmb.intensity = 0.05 + 0.55 * dayK;
  G.sunT = T; G.dayK = dayK; G.near = near;
  // exposure ceiling: in space the camera is exposed for sunlit surfaces (so the star field stays dim);
  // inside an atmosphere the eye may adapt to the night side
  let inAtm = 0;
  if (NP) { const top = NP.params.atmo ? NP.params.atmo.height : 0; inAtm = 1 - smoothstep(top * 0.4, top * 1.1, near.surf); }
  const dayEye = NP ? smoothstep(-0.2, 0.1, relNP.clone().normalize().dot(sdNP)) : 0;
  const atmMax = Math.log(9) * dayEye + Math.log(40) * (1 - dayEye);
  // scale the ceiling by the local stellar irradiance so dim outer worlds still read in daylight
  const eK = Math.min(40, Math.max(0.3, E0 / Ecam));
  pipeline.maxExposure = Math.exp(Math.log(1.7) * (1 - inAtm) + atmMax * inAtm) * eK;
  return { sunDir, near };
}

// aim one shadow cascade: an orthographic box of half-size `half` around point D (camera-relative),
// snapped to whole texels in a frame fixed to the planet so the shadows do not shimmer
function placeCascade(l, half, D, sunDir, NP, sc, E) {
  l.color.setRGB(sc[0], sc[1], sc[2]);
  l.intensity = E;
  const c = l.shadow.camera;
  if (c.right !== half) { c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.updateProjectionMatrix(); }
  const center = D.clone();
  if (NP) {
    const pc = NP.group.position;
    const ts = (half * 2) / l.shadow.mapSize.x;
    const r = new V3(0, 1, 0).cross(sunDir); if (r.lengthSq() < 1e-6) r.set(1, 0, 0); r.normalize();
    const u = sunDir.clone().cross(r).normalize();
    const a = Math.round((D.dot(r) - pc.dot(r)) / ts) * ts, b = Math.round((D.dot(u) - pc.dot(u)) / ts) * ts;
    center.copy(pc).addScaledVector(r, a).addScaledVector(u, b).addScaledVector(sunDir, D.dot(sunDir) - pc.dot(sunDir));
  }
  l.target.position.copy(center);
  l.position.copy(center).addScaledVector(sunDir, 4500);
  l.target.updateMatrixWorld();
  return center;
}

function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// ---------------------------------------------------------------- render
function render(dt, info) {
  const { sunDir } = info;
  // atmosphere passes, far to near
  const list = [];
  for (const P of planets) {
    if (!P.atmo) continue;
    const d = cam.sys.distanceTo(P.pos);
    const Ra = P.atmo.U.uRa.value;
    if (d > Ra * 400) continue;
    // skip planets completely behind the camera
    const dir = P.pos.clone().sub(cam.sys).normalize();
    const fwd = new V3(0, 0, -1).applyQuaternion(cam.quat);
    const ang = Math.asin(Math.min(1, Ra / d));
    if (d > Ra && dir.dot(fwd) < Math.cos(Math.min(Math.PI, ang + THREE.MathUtils.degToRad(camera.fov) * 0.9))) continue;
    const mat = P.atmoPass(Q, d < Ra * 45);
    list.push({ material: mat, d });
  }
  list.sort((a, b) => b.d - a.d);
  if (DBG.noatmo) list.length = 0;
  // sun screen position for glare
  const sp = sunDir.clone().multiplyScalar(1e9).project(camera);
  const onScreen = sp.z < 1 && Math.abs(sp.x) < 1.3 && Math.abs(sp.y) < 1.3 && sunDir.dot(new V3(0, 0, -1).applyQuaternion(cam.quat)) > 0;
  const angR = star.radius / cam.sys.length();
  const radUV = Math.max(0.002, Math.tan(angR) / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 0.5);
  // first-person tool
  const vm = G.mode === 'foot' && G.state !== 'title' ? { scene: vmScene, camera: vmCam } : null;
  vmCam.fov = camera.fov; vmCam.aspect = camera.aspect; vmCam.updateProjectionMatrix();
  pipeline.render(scene, camera, list, vm, dt, { onScreen, uv: new THREE.Vector2(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5), radUV });
}

function updateViewmodel(dt) {
  if (G.mode !== 'foot') { beam.show(false); return; }
  const ud = tool.userData;
  const bob = player.bob;
  const moving = player.speed > 0.5 && player.onGround;
  const tx = ud.base.x + (moving ? Math.cos(bob * 0.5) * 0.012 : 0) - input.mdx * 0.00002;
  const ty = ud.base.y + (moving ? Math.abs(Math.sin(bob * 0.5)) * 0.01 : 0) + (G.firing ? Math.sin(G.time * 60) * 0.0015 : 0);
  tool.position.x += (tx - tool.position.x) * Math.min(1, dt * 12);
  tool.position.y += (ty - tool.position.y) * Math.min(1, dt * 12);
  tool.position.z = ud.base.z + (G.firing ? 0.015 : 0);
  const heat = G.toolHeat / 100;
  ud.glowMat.color.setRGB(0.3 + heat * 2, 0.8 - heat * 0.5, 1 - heat * 0.8).multiplyScalar(G.firing ? 14 : 4);
  if (G.firing) {
    const a = new V3(); ud.muzzle.getWorldPosition(a);
    let b;
    if (G.aim) {
      const P = player.planet;
      const p = G.aim.pos.clone().addScaledVector(G.aim.pos.clone().normalize(), G.aim.lift);
      const w = p.applyQuaternion(P.quat).add(P.pos).sub(cam.sys);
      b = w.applyQuaternion(cam.quat.clone().invert());
    } else b = new V3(0, 0, -14);
    beam.set(a, b, G.time, G.aim ? 0.05 : 0.03);
    beam.mat.uniforms.uI.value = G.aim ? 1 : 0.5;
    beam.show(true);
  } else beam.show(false);
}

// ---------------------------------------------------------------- HUD
const fmtDist = (m) => (m < 1000 ? `${Math.round(m)} m` : m < 1e6 ? `${(m / 1000).toFixed(m < 1e4 ? 1 : 0)} km` : m < 1e9 ? `${(m / 1e6).toFixed(1)} Mm` : `${(m / 1e9).toFixed(2)} Gm`);
function bar(label, v, low = 25) { return `<div class="bar ${v < low ? 'low' : ''}"><span>${label}</span><b><i style="width:${Math.max(0, Math.min(100, v)).toFixed(0)}%"></i></b><span class="num">${Math.round(v)}</span></div>`; }

function updateHUD(dt) {
  hudT += dt;
  const fast = hudT > 0.1;
  if (fast) hudT = 0;
  const NP = G.near ? G.near.P : null;
  if (fast) {
    if (G.mode === 'foot') {
      $('stat').innerHTML = bar('생명 유지', player.life) + bar('환경 보호', player.hazard) + bar('제트팩', player.jet, 15) + bar('체력', player.health, 40);
    } else {
      $('stat').innerHTML = bar('선체', ship.hull, 30) + bar('보호막', ship.shield, 20) + bar('이륙 연료', ship.fuel, 15) + bar('펄스 연료', ship.pulseFuel, 15) +
        `<div class="bar"><span>워프 셀</span><span></span><span class="num">${ship.warpCells}</span></div>`;
    }
    // location
    let loc = '';
    if (NP && G.near.surf < NP.radius * 3) {
      const known = G.disc.planets[NP.id];
      const hh = localHour(NP);
      loc = `<div class="nm">${NP.name}</div><div class="ty">${NP.typeInfo.label}${known ? '' : ' · 미기록'}</div>`;
      if (G.mode === 'foot') {
        const t = Math.round(G.localTemp ?? 0);
        loc += `<div class="row"><span>기온 <span class="num">${t}°C</span></span><span>현지 <span class="num">${hh}</span></span></div>`;
        if (G.hazardWhy) loc += `<div class="row warn">${G.hazardWhy} 노출 중</div>`;
      } else loc += `<div class="row"><span>고도 <span class="num">${fmtDist(Math.max(0, ship.alt))}</span></span><span>현지 <span class="num">${hh}</span></span></div>`;
    } else {
      loc = `<div class="nm">${currentStar.name}</div><div class="ty">${currentStar.clsName} · 항성계 공간</div>`;
    }
    $('loc').innerHTML = loc;
    // keys
    $('keys').innerHTML = G.mode === 'foot'
      ? '<span><kbd>왼쪽 클릭</kbd>채굴 · <kbd>C</kbd>스캔 · <kbd>F</kbd>손전등</span><span><kbd>Tab</kbd>제작 · <kbd>M</kbd>은하 지도 · <kbd>Esc</kbd>메뉴</span>'
      : '<span><kbd>W/S</kbd>추력 · <kbd>A/D</kbd>롤 · <kbd>Shift</kbd>부스트 · <kbd>Space</kbd>펄스</span><span><kbd>T</kbd>목표 · <kbd>C</kbd>스캔 · <kbd>E</kbd>착륙/하선 · <kbd>M</kbd>지도</span>';
    $('keys').className = 'keys';
    // prompt
    let pr = '';
    if (G.mode === 'foot' && nearShip()) pr = '<kbd>E</kbd>우주선 탑승';
    else if (G.mode === 'ship' && ship.mode === 'landed') pr = '<kbd>Space</kbd>이륙 · <kbd>E</kbd>하선 · 마우스로 둘러보기';
    else if (G.mode === 'ship' && ship.mode === 'flying' && ship.frame && ship.alt < 320 && ship.vel.length() < 160) pr = '<kbd>E</kbd>착륙';
    else if (G.mode === 'ship' && ship.mode === 'flying' && env.nearestSurface > env.nearestAtmo + 4000 && !ship.pulse) pr = '<kbd>Space</kbd>누르고 있기 · 펄스 드라이브';
    $('prompt').innerHTML = pr; $('prompt').hidden = !pr;
    // flight
    if (G.mode === 'ship' && ship.mode !== 'landed') {
      const spd = ship.vel.length();
      const mode = ship.pulse ? '펄스' : ship.mode === 'landing' ? '착륙 중' : ship.mode === 'takeoff' ? '이륙 중' : ship.boost ? '부스트' : '';
      $('flight').innerHTML = `<div><div class="k">속도</div><div class="v num">${spd < 1e4 ? Math.round(spd) : (spd / 1000).toFixed(0) + 'k'}<small>m/s</small></div></div>` +
        `<div><div class="k">${ship.frame ? '고도' : '가장 가까운 천체'}</div><div class="v num">${fmtDist(ship.frame ? Math.max(0, ship.alt) : env.nearestSurface)}</div></div>` +
        `<div><div class="k">추력 설정</div><div class="v num">${Math.round(ship.speedTarget)}<small>m/s</small></div></div>` + (mode ? `<div class="mode">${mode}</div>` : '');
      $('flight').hidden = false;
    } else $('flight').hidden = true;
    // target
    const tg = $('tgt');
    if (G.mode === 'foot' && G.aim) { const K = KINDS[G.aim.type]; tg.innerHTML = `<b>${K.name}</b>${RES_NAMES[K.res]} · ${G.aim.dist.toFixed(1)} m`; }
    else tg.innerHTML = '';
    if (performance.now() > subT) $('subtitle').style.opacity = 0;
  }
  // mining ring
  const ring = $('ring');
  if (G.mode === 'foot' && (G.mine || G.toolHeat > 1)) {
    ring.hidden = false;
    const K = G.mine ? KINDS[G.mine.hit.type] : null;
    const need = K ? K.hp * (G.mine.hit.type <= ST.DEAD ? 1 : Math.max(0.6, G.mine.hit.scale * 0.6)) : 1;
    const p = G.mine ? Math.min(1, G.mine.t / need) : 0;
    $('ringp').setAttribute('stroke-dashoffset', (150.8 * (1 - p)).toFixed(1));
    $('ringp').setAttribute('stroke', G.overheat ? '#ff5a4a' : '#f1ede4');
  } else ring.hidden = true;
  // stick
  const st = $('stick');
  if (G.mode === 'ship' && ship.mode === 'flying') { st.hidden = false; st.firstChild.style.transform = `translate(${input.stickX * 56}px,${input.stickY * 56}px)`; $('cross').hidden = true; }
  else { st.hidden = true; $('cross').hidden = G.mode !== 'foot'; }
  // compass
  updateCompass();
  // markers
  updateMarkers();
  // damage vignette
  const danger = G.mode === 'foot' ? Math.max(0, (30 - player.health) / 30, player.hazard < 15 && G.hazardWhy ? 0.4 : 0) : Math.max(0, (30 - ship.hull) / 30);
  pipeline.damage += (danger - pipeline.damage) * Math.min(1, dt * 3);
}

function localHour(P) {
  const up = (G.mode === 'foot' ? player.pos : ship.pos).clone().normalize();
  const sl = P.pos.clone().negate().normalize().applyQuaternion(P.quatInv);
  // hour angle around the spin axis (local Y)
  const a1 = Math.atan2(up.x, up.z), a2 = Math.atan2(sl.x, sl.z);
  let h = ((a1 - a2) / (Math.PI * 2)) * 24 + 12;
  h = ((h % 24) + 24) % 24;
  return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
}

let compassBuilt = false;
function updateCompass() {
  const strip = $('cstrip');
  const ok = G.mode === 'foot' || (G.mode === 'ship' && ship.frame && ship.alt < 15000);
  $('compass').style.visibility = ok ? 'visible' : 'hidden';
  if (!ok) return;
  if (!compassBuilt) {
    let h = '';
    const L = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
    for (let k = -1; k <= 1; k++) for (let i = 0; i < 72; i++) {
      const deg = i * 5, x = (k * 360 + deg) * 2.2;
      h += `<div class="tick" style="left:${x}px;height:${deg % 45 === 0 ? 10 : 6}px"></div>`;
      if (deg % 45 === 0) h += `<div class="lbl ${deg % 90 === 0 ? 'c' : ''}" style="left:${x}px">${L[deg / 45]}</div>`;
    }
    strip.innerHTML = h; compassBuilt = true;
  }
  const P = cam.frame; if (!P) return;
  const up = cam.local.clone().normalize();
  const north = new V3(0, 1, 0).addScaledVector(up, -up.y).normalize();
  const east = north.clone().cross(up);
  const f = new V3(0, 0, -1).applyQuaternion(cam.quat).applyQuaternion(P.quatInv);
  const hd = (Math.atan2(f.dot(east), f.dot(north)) * 180) / Math.PI;
  strip.style.transform = `translateX(${-(((hd % 360) + 360) % 360) * 2.2}px)`;
}

const markerPool = [];
function updateMarkers() {
  const wrap = $('markers');
  const W = innerWidth, H = innerHeight;
  const out = [];
  const fwd = new V3(0, 0, -1).applyQuaternion(cam.quat);
  const add = (relPos, label, cls, sub) => {
    if (relPos.dot(fwd) <= 0) return;
    const p = relPos.clone().project(camera);
    if (Math.abs(p.x) > 1.02 || Math.abs(p.y) > 1.02) return;
    out.push({ x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H, label, cls, sub });
  };
  if (G.state === 'play') {
    if (G.mode === 'ship' || (G.near && G.near.surf > 40000)) {
      for (const P of planets) {
        const rel = P.pos.clone().sub(cam.sys);
        const d = rel.length() - P.radius;
        if (ship.frame === P && ship.alt < P.radius * 0.3) continue;
        add(rel, P.name, 'planet' + (G.target === P ? ' sel' : ''), fmtDist(d));
      }
    }
    if (G.mode === 'foot' && ship.frame) {
      const sp = toSys(ship.frame, ship.pos, new V3()).sub(cam.sys);
      const d = player.pos.distanceTo(ship.pos);
      if (d > 14) add(sp.addScaledVector(ship.pos.clone().normalize().applyQuaternion(ship.frame.quat), 3), '우주선', 'ship', fmtDist(d));
    }
    if (G.mode === 'foot' && performance.now() - G.scanT < 30000) {
      const P = player.planet;
      for (const r of G.scanList) {
        if (scatter.removed.size && 0) continue;
        const rel = r.pos.clone().applyQuaternion(P.quat).add(P.pos).sub(cam.sys);
        add(rel, r.type === ST.IRON ? '철' : '중수소', 'res', fmtDist(player.pos.distanceTo(r.pos)));
      }
    }
  }
  while (markerPool.length < out.length) { const d = document.createElement('div'); wrap.appendChild(d); markerPool.push(d); }
  for (let i = 0; i < markerPool.length; i++) {
    const el = markerPool[i];
    if (i >= out.length) { el.style.display = 'none'; continue; }
    const m = out[i];
    el.style.display = '';
    el.className = 'mk ' + m.cls;
    el.style.left = m.x + 'px'; el.style.top = m.y + 'px';
    el.innerHTML = `<b>${m.label}</b><br><span class="num">${m.sub}</span>`;
  }
}

// ---------------------------------------------------------------- loop
// first run without saved settings: step the preset down while the title scene runs slowly
const AQ = { on: true, n: 0, acc: 0, skip: 60 };
try { if (localStorage.getItem(SET_KEY) || params.get('q')) AQ.on = false; } catch (e) { /* ignore */ }
function autoQuality(ms) {
  if (!AQ.on) return;
  if (AQ.skip > 0) { AQ.skip--; return; }
  AQ.acc += ms; AQ.n++;
  if (AQ.n < 90) return;
  const avg = AQ.acc / AQ.n;
  AQ.acc = 0; AQ.n = 0; AQ.skip = 45;
  const order = ['ultra', 'high', 'medium', 'low', 'mobile'];
  const i = order.indexOf(S.quality);
  if (avg > 36 && i < order.length - 1) {
    S.quality = order[i + 1];
    Q = { ...PRESETS[S.quality] }; pipeline.setQuality(Q); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dpr)); applyQualityToWorld(); resize();
  } else AQ.on = false;
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const pr = renderer.getPixelRatio();
  pipeline.setSize(Math.floor(w * pr), Math.floor(h * pr));
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (G.state === 'map') gmap.resize();
}
addEventListener('resize', resize);
resize();

function updateTouch() {
  const play = G.state === 'play';
  document.body.classList.toggle('playing', play);
  if (!touch.enabled) { touch.setContext([], false); return; }
  const f = [];
  if (G.mode === 'foot') { f.push('foot'); if (nearShip()) f.push('board'); }
  else if (ship.mode === 'landed') f.push('landed');
  else {
    f.push('fly');
    if (ship.mode === 'flying' && ship.frame && ship.alt < 320 && ship.vel.length() < 160) f.push('land');
  }
  touch.setContext(f, play);
}

function loop(now) {
  if (!DBG.manual) requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.state === 'boot') return;
  if (G.state === 'play') { gameUpdate(dt); updateWarp(dt); }
  else if (G.state === 'title') { G.time += dt; for (const P of planets) P.updateRotation(G.time); autoQuality(now - (loop.prev || now)); }
  else if (G.state === 'map') gmap.draw(now / 1000);
  loop.prev = now;
  updateCamera(dt);
  const info = updateWorld(dt, false);
  if (G.mode === 'ship' && G.state === 'play') {
    const vd = new V3().copy(ship.vel).applyQuaternion(ship.frame ? ship.frame.quat : tmp.q.identity());
    const sp = vd.length();
    dust.update(dt, sp > 1 ? vd.normalize() : new V3(0, 0, -1), sp, ship.pulse ? 1 : Math.min(1, sp / 2500) * (ship.frame && ship.alt < 20000 ? 0 : 1));
  } else dust.lines.visible = false;
  updateViewmodel(dt);
  if (G.state !== 'map') render(dt, info);
  if (G.state === 'play' || G.state === 'inv') updateHUD(dt);
  updateTouch();
  // audio
  const NP = G.near ? G.near.P : null;
  const dens = NP && NP.params.atmo ? Math.exp(-Math.max(0, G.near.surf) / NP.params.atmo.Hr) : 0;
  audio.update({
    wind: G.state === 'play' ? dens * (G.mode === 'foot' ? 0.35 + 0.25 * Math.sin(G.time * 0.13) ** 2 : Math.min(1.5, ship.vel.length() / 300)) : dens * 0.2,
    engine: G.mode === 'ship' && ship.mode !== 'landed' && G.state === 'play' ? Math.min(1, 0.25 + ship.throttleVis * 0.6) : 0,
    boost: ship.boost, pulse: ship.pulse ? 1 : 0,
    beam: G.firing && G.state === 'play', jet: player.jetting && G.mode === 'foot' && G.state === 'play',
    music: G.state !== 'boot',
  });
  saveT += dt;
  if (saveT > 25 && G.state === 'play') { saveT = 0; saveGame(); }
}
addEventListener('beforeunload', saveGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });

// debug/screenshot hooks
window.__game = { G, keys, touch, frames: (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { last -= dt * 1000; loop(last + dt * 1000); last = performance.now() - 0; } },  openMap, onMapSelect, warpTo, gmap: () => gmap, currentStar: () => currentStar, doTakeoff, disembark, input, get ship() { return ship; }, get player() { return player; }, get planets() { return planets; }, get cam() { return cam; }, pipeline, scatter: () => scatter, startPlay, newGameSetup, board, setTime: (t) => { G.time = t; } };

boot().catch((e) => { console.error(e); $('bootmsg').textContent = '시작하는 중 오류가 발생했습니다: ' + e.message; });

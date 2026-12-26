import {polarSky} from './game/PolarSky.js';
import {snowStep} from './game/SnowTracks.js';
import {weather} from './game/Winter.js';
import {trial,bindTrial,trialFrame} from './game/ExtremeLab.js';
import { Landscape } from './audio/landscape.js';
import labEngineUrl from '../engine-sound-lab/worklet.mjs?worker&url';
import { vehicleEngine } from './audio/vehicle-engine-sound.mjs';
import { CLASSIC_GENERATOR, moveToClassic } from './game/ClassicSave.js';
import { TECHNICAL_GENERATOR, technicalTimeline } from './game/TechnicalRoute.js';
import { refitVehicle } from './game/FieldGarage.js';
import { validate as validateBuild } from './game/Parts.js';
import {current as applyCurrent} from './game/Current.js';
import { wash, collect, coat } from './game/Grime.js';
import { rescue, localReset } from './game/Recovery.js';
let recovery;
import { garage } from './game/Garage.js';
import { dyno } from './game/Motors.js';
let toLab = false;
import { Classic } from './game/Classic.js';
import { skyDome } from './game/Backdrop.js';
import { deform } from './game/Soil.js';
import { course, stations } from './game/Course.js';
let station = null;
const scenery = {plants:true,foam:true,particles:true,distant:true};
import { radio } from './game/Radio.js';
let resumeMusic;
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d';
import { Vehicle } from './vehicle/SoftVehicle.js';
import { prefs, fitTyres, bindSoft, rays, tyreSkin } from './game/SoftPanel.js';
import { makeCarParams } from './vehicle/carParams.js';
import { SURFACES } from './vehicle/tire.js';
import { ChunkManager } from './game/ChunkManager.js';
import { WORLD_CONFIG } from './game/WorldGenerator.js';
import { bindModes, resolveMode } from './game/Modes.js';
import { Exploration } from './game/Exploration.js';
import { showCompass } from './game/FlagCompass.js';
import './lab.css';
import { trail } from './game/Trail.js';
let spray,
  adaptTime = 0,
  adaptFrames = 0;

const H: number = 1 / 240;
const MAX_STEPS: number = 16;
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = (s) => document.querySelector(s);
const sceneEl = $('#c');
const scene = new THREE.Scene();
const worldRoot = new THREE.Group();
scene.add(worldRoot);
scene.background = new THREE.Color('#a9c5c6');
scene.fog = new THREE.Fog('#a9c5c6', 39, 64);
const camera = new THREE.PerspectiveCamera(21, 1, 0.1, 250);
const orbit = new Classic(RAPIER, localStorage);
const sky = skyDome();
scene.add(sky);

const renderer = new THREE.WebGLRenderer({
  canvas: sceneEl,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMappingExposure = 1.09;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const ambient = new THREE.HemisphereLight(0xe6f3ff, 0xb39276, 1.64);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xffebc9, 2.18);
sun.position.set(-20, 34, 18);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.1, far: 60 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.normalBias = 0.028;
sun.shadow.bias = -0.0004;
sun.shadow.radius = 2;
scene.add(sun, sun.target);
const updateSky = polarSky(scene,sky,sun,ambient);
let winterTime=0;
const surfaceDisplay=$('#surfaceDisplay');

const stat: {
  frameMs: number;
  renderMs: number;
  physicsMs: number;
  soilMs: number;
  fps: number;
  checks: number;
} = {
  frameMs: 0,
  renderMs: 0,
  physicsMs: 0,
  soilMs: 0,
  fps: 0,
  checks: 0,
};
let physics,
  vehicle,
  carRoot,
  bodyVisual,
  wheelVisuals,
  surfaces = new Map(),
  world,
  chunkManager;
const worldParams = new URLSearchParams(location.search);
const route = resolveMode(worldParams, trial, localStorage);
const { test: comparisonWorld, seed: comparisonSeed, saves: saveManager } = route;
let gameMode = 'journey',
  paused = false,
  journey = { seed: 1, distance: 0, progress: 0, originIndex: 0, lastSafe: null };
type SurfaceId =
  'asphalt' | 'dirt' | 'gravel' | 'grass' | 'rock' | 'sand' | 'mud' | 'water' | 'concrete' | 'wood';
const colors: Record<SurfaceId, number> = {
  asphalt: 0x485253,
  dirt: 0x84775f,
  gravel: 0x99978a,
  grass: 0x657454,
  rock: 0x7d817e,
  sand: 0xc3aa76,
  mud: 0x554333,
  water: 0x547b82,
  concrete: 0xa2a39b,
  wood: 0x78563a,
};

function fixedBox(x, y, z, hx, hy, hz, surface, material = null, rotation = null) {
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
  const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.8).setRestitution(0.02);
  if (rotation) colDesc.setRotation(rotation);
  const collider = world.createCollider(colDesc, body);
  if (surface) surfaces.set(collider.handle, SURFACES[surface]);
  if (material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), material);
    mesh.position.set(x, y, z);
    if (rotation) mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    mesh.receiveShadow = mesh.castShadow = true;
    worldRoot.add(mesh);
    return { body, collider, mesh };
  }
  return { body, collider };
}
function fixedCylinder(x, y, z, radius, length, surface) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
  const collider = world.createCollider(
    RAPIER.ColliderDesc.cylinder(length / 2, radius)
      .setRotation(q)
      .setFriction(0.78),
    body,
  );
  surfaces.set(collider.handle, SURFACES[surface]);
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, length, 12),
    new THREE.MeshStandardMaterial({ color: colors[surface], roughness: 0.95 }),
  );
  mesh.position.set(x, y, z);
  mesh.quaternion.copy(q);
  worldRoot.add(mesh);
  return mesh;
}
function tile(x0, x1, z0, z1, surface) {
  const cx = (x0 + x1) / 2,
    cz = (z0 + z1) / 2,
    hx = (x1 - x0) / 2,
    hz = (z1 - z0) / 2;
  const mat = new THREE.MeshStandardMaterial({ color: colors[surface], roughness: 0.96 });
  fixedBox(cx, -0.25, cz, hx, 0.25, hz, surface, mat);
}
function label(text, x, z, color = '#f2eee5') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 38px system-ui';
  ctx.fillStyle = 'rgba(20,25,24,.76)';
  ctx.roundRect(0, 5, 512, 82, 16);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 1.5),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.025, z);
  worldRoot.add(mesh);
}
function buildTestGround() {
  const x = [-30, -20, -10, 0, 10, 20, 30];
  const rows = [
    [12, 0, ['dirt', 'asphalt', 'asphalt', 'dirt', 'gravel', 'grass']],
    [0, -18, ['grass', 'sand', 'dirt', 'dirt', 'gravel', 'grass']],
    [-18, -38, ['mud', 'mud', 'dirt', 'rock', 'rock', 'gravel']],
    [-38, -66, ['dirt', 'rock', 'rock', 'dirt', 'sand', 'grass']],
    [-66, -94, ['grass', 'dirt', 'gravel', 'dirt', 'mud', 'water']],
  ];
  for (const [z0, z1, row] of rows) for (let i = 0; i < row.length; i++) tile(x[i], x[i + 1], z1, z0, row[i]);
  for (let i = 0; i <= 6; i++) {
    const xx = x[i];
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, 100),
      new THREE.MeshStandardMaterial({ color: 0xd7cfb9, roughness: 1 }),
    );
    m.position.set(xx, 0.02, -40);
    worldRoot.add(m);
  }
  label('ET · PHYSICS YARD', 0, 9, '#c6e7c2');
  label('SURFACE TEST', -25, -4);
  label('SAND / GRAVEL', 24, -4);
  label('ROCK GARDEN', 0, -34);
  label('WATER / MUD', 20, -81);
  const stepMat = new THREE.MeshStandardMaterial({ color: colors.concrete, roughness: 0.9 });
  [0.15, 0.25, 0.35, 0.45].forEach((h, i) => {
    const z = -7 - i * 2.4;
    fixedBox(0, h / 2, z, 3.5, h / 2, 0.42, 'concrete', stepMat);
    label(`${Math.round(h * 100)} cm`, 0, z - 0.25, '#fff3d4');
  });
  [0.16, 0.25, 0.34].forEach((r, i) => fixedCylinder(11, r, -29 - i * 2.2, r, 7.5, 'wood'));
  const boulderMat = new THREE.MeshStandardMaterial({ color: colors.rock, roughness: 1 });
  [
    [-5, -27, 0.58],
    [-2, -30, 0.72],
    [2, -27, 0.48],
    [5, -31, 0.8],
    [-1, -35, 0.42],
    [7, -36, 0.6],
  ].forEach(([x, z, r]) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, r * 0.78, z));
    const collider = world.createCollider(RAPIER.ColliderDesc.ball(r).setFriction(0.9), body);
    surfaces.set(collider.handle, SURFACES.rock);
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), boulderMat);
    mesh.position.set(x, r * 0.78, z);
    mesh.scale.y = 0.8;
    worldRoot.add(mesh);
  });
  for (const [x, z, deg] of [
    [-13, -48, 15],
    [-7, -55, 25],
    [0, -62, 35],
    [8, -70, 43],
  ]) {
    const a = THREE.MathUtils.degToRad(deg),
      length = 13,
      thick = 0.35;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);
    const y = (Math.sin(a) * length) / 2;
    fixedBox(
      x,
      y + 0.02,
      z,
      4.2,
      thick,
      length / 2,
      'rock',
      new THREE.MeshStandardMaterial({ color: colors.rock, roughness: 1 }),
      q,
    );
    label(`${deg}° CLIMB`, x, z - 1);
  }
  const sideQ = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    THREE.MathUtils.degToRad(20),
  );
  fixedBox(
    -20,
    0.9,
    -53,
    5,
    0.25,
    8,
    'rock',
    new THREE.MeshStandardMaterial({ color: 0x727870, roughness: 1 }),
    sideQ,
  );
  const waterMat = new THREE.MeshStandardMaterial({
    color: colors.water,
    roughness: 0.22,
    transparent: true,
    opacity: 0.8,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(9, 18), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(24, 0.07, -84);
  worldRoot.add(water);
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x303a32, roughness: 0.8 });
  for (const x of [-30, 30]) fixedBox(x, 0.5, -40, 0.12, 0.5, 50, null, fenceMat);
}

import { rig, turntable } from './game/Rigs.js';
import { fleet, kit, stats } from './game/Fleet.js';
import { staticRide } from './vehicle/tuning.js';
let links;
let kits = {};
try {
  kits = JSON.parse(localStorage.getItem('et-garage') || '{}') || {};
} catch {}
let beams;
function buildCar(keepTrail = false) {
  const model = rig(physics);
  if (!keepTrail) spray = trail(worldRoot);
  carRoot = model.root;
  wheelVisuals = model.wheels;
  for (const item of wheelVisuals) item.skin = tyreSkin(item.wheel, physics.tire.radius);
  coat(model, physics.id, chunkManager?.winter ? chunkManager.lights : null);
  links = model.update;
  beams = model.beams;
  worldRoot.add(carRoot);
}

function createControls() {
  const keys = new Set(),
    pointers = new Map();
  const input = { throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: 0 };
  const stick = $('#stick'),
    pad = $('#stickPad');
  let steerPointer = null,
    steerX = 0;
  let origin = 0,
    originY = 0;
  const area = $('#c');
  orbit.bind(area, () => !paused && orbit.view.mode === 'classic');
  area.addEventListener('pointerdown', (e) => {
    if (!paused && orbit.begin(area, e, document.body.classList.contains('noTouch'))) return;
    if (paused || document.body.classList.contains('noTouch') || steerPointer !== null) return;
    steerPointer = e.pointerId;
    origin = e.clientX;
    originY = e.clientY;
    stick.hidden = false;
    stick.style.left = origin + 'px';
    stick.style.top = e.clientY + 'px';
    area.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== steerPointer) return;
    const dx = e.clientX - origin;
    steerX = Math.sign(dx) * clamp(((Math.abs(dx) - 4) * Number($('#sensitivity').value)) / 63, 0, 1);
    const dy = e.clientY - originY,
      scale = Math.min(1, 42 / Math.max(1, Math.hypot(dx, dy)));
    pad.style.transform = 'translate(' + dx * scale + 'px,' + dy * scale + 'px)';
  });
  for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'])
    area.addEventListener(evt, (e) => {
      if (e.pointerId === steerPointer) {
        steerPointer = null;
        steerX = 0;
        pad.style.transform = '';
        stick.hidden = true;
      }
    });
  let gasLevel = 0;
  function pedal(y?: number) {
    const el = $('#gas'),
      r = el.getBoundingClientRect(),
      x = y == null ? 0 : clamp((r.bottom - y - 13) / (r.height - 26), 0, 1);
    gasLevel = x ** Number(prefs.curve);
    el.style.setProperty('--travel', 100 * x + '%');
    el.textContent = y == null ? 'ГАЗ' : Math.round(100 * gasLevel) + '%';
  }
  for (const id of ['gas', 'brake']) {
    const el = $(`#${id}`);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (paused || pointersHas(id)) return;
      ensureAudio();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
      if (id === 'gas') {
        pedal(e.clientY);
      }
      pointers.set(e.pointerId, id);
      el.classList.add('pressed');
    });
    if (id === 'gas')
      el.onpointermove = (e) => {
        if (pointers.get(e.pointerId) !== 'gas') return;
        pedal(e.clientY);
      };
    const up = (e) => {
      const key = pointers.get(e.pointerId);
      if (key === id) {
        pointers.delete(e.pointerId);
        if (id === 'gas') pedal();
        if (!pointersHas(id)) el.classList.remove('pressed');
      }
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }
  const release = () => {
    stick.hidden = true;
    pedal();
    keys.clear();
    orbit.cancel();
    pointers.clear();
    steerPointer = null;
    steerX = 0;
    pad.style.transform = '';
    document.querySelectorAll('.pressed').forEach((e) => e.classList.remove('pressed'));
  };
  const handled = new Set([
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'KeyC',
    'KeyV',
    'KeyR',
    'KeyF',
    'KeyP',
    'Escape',
  ]);
  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (paused) {
      if (preview) {
        if (e.code === 'Escape') closePrep();
        return;
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !document.body.classList.contains('title'))
        setPaused(false);
      return;
    }
    if (handled.has(e.code)) {
      e.preventDefault();
      keys.add(e.code);
      if (!e.repeat && e.code === 'KeyC') toggleCamera();
      if (e.code === 'KeyV') centerView();
      if (e.code === 'KeyR') resetCar();
      if (e.code === 'KeyF') $('#dev').open = !$('#dev').open;
      if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
      ensureAudio();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', release);
  window.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  return {
    input,
    reset: release,
    update() {
      const gas = pointersHas('gas') || keys.has('KeyW') || keys.has('ArrowUp');
      const brake = pointersHas('brake') || keys.has('KeyS') || keys.has('ArrowDown');
      const kSteer =
        (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) +
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      input.throttle = gas && !brake ? (pointersHas('gas') ? gasLevel : 1) : 0;
      input.brake = brake ? 1 : 0;
      input.both = brake && gas;
      input.analogSteer = steerPointer !== null;
      input.steer = steerPointer !== null ? steerX : kSteer;
      input.handbrake = keys.has('Space') ? 1 : 0;
    },
  };
  function pointersHas(id) {
    for (const v of pointers.values()) if (v === id) return true;
    return false;
  }
}
let controls;
function makeAudio() {
  let ctx,
    engineSound,
    ready, landscape;
  async function init() {
    const next = await vehicleEngine(ctx, ctx.destination, {
      labURL: labEngineUrl,
      legacyURL: new URL('./audio/engine-worklet.js', import.meta.url),
      onFallback: (err, available) => console.warn(available ? 'Engine Lab audio: using legacy sound' : 'Engine Lab audio failed', err),
    });
    engineSound = next;
  }
  return {
    mute() {
      ctx?.suspend().catch(() => {});
    },
    async unlock() {
      if (paused || !$('#soundOn').checked) return;
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      ctx ??= new C();
      landscape ??= new Landscape(ctx, prefs);
      // Resume inside the gesture, before loading modules. Share initialization
      // between touch, Start and unpause to avoid duplicate audio graphs.
      const resumed = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
      if (!ready) ready = init().catch((error) => { ready = null; throw error; });
      await Promise.all([resumed, ready]);
      if (paused || !$('#soundOn').checked) await ctx.suspend();
    },
    update() {
      if (!landscape || !$('#soundOn').checked) return;
      landscape.frame(camera, vehicle, chunkManager, recovery?.rope, world);
      if (!engineSound) return;
      engineSound.tick(physics, vehicle.drivetrain, prefs.master * prefs.engine);
    },

  };
}
const audio = makeAudio();
function ensureAudio() {
  audio.unlock().catch((err) => console.warn('AudioWorklet unavailable', err));
}
function showMode() {
  const classic = orbit.view.mode === 'classic';
  $('#cam').textContent = classic ? 'Classic' : 'Iso';
  $('#centerCam').hidden = !classic;
  orbit.first = true;
  boom = 0;
}
function centerView() {
  orbit.home();
  $('#centerCam').hidden = false;
  $('#cam').textContent = 'Classic';
}
function toggleCamera() {
  orbit.cancel();
  orbit.view.mode = orbit.view.mode === 'classic' ? 'iso' : 'classic';
  orbit.save();
  showMode();
}
function updateCarVisuals(alpha) {
  const p = vehicle.pos,
    q = vehicle.quat;
  carRoot.position.set(
    THREE.MathUtils.lerp(prev.x, p.x, alpha),
    THREE.MathUtils.lerp(prev.y, p.y, alpha),
    THREE.MathUtils.lerp(prev.z, p.z, alpha),
  );
  carRoot.quaternion.copy(prevQ).slerp(q, alpha);
  inverseQ.copy(q).invert();
  for (let i = 0; i < vehicle.wheels.length; i++) {
    const w = vehicle.wheels[i],
      v = wheelVisuals[i];
    wheelLocal.copy(w.hub).sub(p).applyQuaternion(inverseQ);
    v.g.position.copy(wheelLocal);
    v.g.quaternion.copy(inverseQ).multiply(w.q);
    v.wheel.rotation.x = -w.spin;
    v.skin(w);
    if (i % 2 === 0) {
      const beam = beams[i / 2];
      beam.position.copy(w.axle.A).sub(p).applyQuaternion(inverseQ);
      beam.quaternion.copy(inverseQ).multiply(w.axle.q);
    }
  }
  links?.();
}
const prev = new THREE.Vector3(),
  prevQ = new THREE.Quaternion();
const inverseQ = new THREE.Quaternion(),
  wheelLocal = new THREE.Vector3();
const viewOffset = new THREE.Vector3(0, 0, -1),
  cameraTarget = new THREE.Vector3(),
  cameraFocus = new THREE.Vector3(),
  isoOffset = new THREE.Vector3(16.8, 18.2, 13);
function updateTelemetry() {
  const kmh = Math.abs(vehicle.speed) * 3.6;
  $('#readout').textContent = `${kmh.toFixed(0)} км/ч  ·  ${vehicle.drivetrain.rpm.toFixed(0)} rpm`;
  const d = vehicle.drivetrain,
    t = d.shaft || 0,
    rope = recovery.rope;
  $('#telemetry').innerHTML =
    `${Math.round(d.rpm)} rpm · ${t.toFixed(0)} Н·м · ${((t * d.rpm) / 9549).toFixed(1)} кВт · нагрузка ${Math.round(d.load * 100)}% · дроссель ${Math.round(d.thr * 100)}%<br>i ${d.currentRatio().toFixed(2)} · мосты ${d.axleDrive.map(Math.round).join('/')} Н·м · LOCK ${+d.frontLock}/${+d.centreLocked}/${+d.rearLock} · трос ${(rope.length || 0).toFixed(1)} м / ${Math.round(rope.tension)} Н<br>` +
    `<b>${stat.fps.toFixed(0)} FPS</b> · frame ${stat.frameMs.toFixed(1)} ms · phys ${stat.physicsMs.toFixed(2)} ms · soil ${stat.soilMs.toFixed(2)} ms · draw ${stat.renderMs.toFixed(1)} ms · mud FX ${spray.activeCount()}<br>Speed ${kmh.toFixed(0)} км/ч · gear ${vehicle.drivetrain.selector} ${vehicle.drivetrain.autoGear || ''} · газ ${Math.round(controls.input.throttle * 100)}%<br>${vehicle.mode} · ${vehicle.fan.length * 3} луч./кол. · ${stat.checks}/кадр · ${rayRate}/с · шины ${vehicle.contactMs.toFixed(2)} мс<br>` +
    vehicle.wheels
      .map(
        (w, i) =>
          `${['FL', 'FR', 'RL', 'RR'][i]} ${w.contact ? '●' : '○'} ${Math.round(w.Fn || 0)} Н · ход ${Math.round(1000 * (w.axle.c + w.side * physics.track * 0.5 * Math.sin(w.axle.phi)))} мм · ${(w.axle.vz - w.axle.vMountU + w.side * 0.5 * physics.track * w.axle.Om * Math.cos(w.axle.phi)).toFixed(2)} м/с · шина ${Math.round(1000 * Math.max(0, w.pen))} мм · slip ${(w.slipSteady || 0).toFixed(2)} · sink ${Math.round((w.sink || 0) * 100)} см · compact ${Math.round((w.compaction || 0) * 100)}% · grip ${(w.muRatio || 0).toFixed(2)} · crr ${(w.crrRatio || 0).toFixed(2)} · ${w.surf?.name || '—'}`,
      )
      .join('<br>');
}
function disposeCurrentWorld() {
  if (chunkManager) {
    chunkManager.dispose();
    chunkManager = null;
  }
  const geometries = new Set(),
    materials = new Set();
  worldRoot.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {
    m.map?.dispose();
    m.dispose();
  }
  worldRoot.clear();
  surfaces.clear();
  if (world) {
    world.free();
    world = null;
  }
}
import { configure, selectDrive, stock, together } from './game/Setup.js';
let boom = 0;
let config = { ...stock },
  preview = null,
  draft,
  garageZoom = 1,
  previewAngle = 0,
  detail = false,
  testIndex = null,
  labSpawn,
  yardStart = null,
  toastTimer, fieldGarage = false;
const sections = {
  1: 'Промоины',
  2: 'Брёвна',
  3: 'Глубокая грязь',
  5: 'Каменный сад',
  6: 'Большой брод',
  7: 'Серпантин',
  8: 'Карниз',
  9: 'Спуск',
  11: 'Развилка',
  12: 'Крутой подъём',
  13: 'Холмы',
  16: 'Трамплин',
  21: 'Диагональ',
};
function message(text) {
  const n = $('#notice');
  n.hidden = false;
  n.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (n.hidden = true), 2300);
}
function driveHUD() {
  const d = vehicle.drivetrain;
  for (const [id, active] of [
    ['range', d.range === 'low'],
    ['lock', d.frontLock || d.rearLock || d.centerLock],
  ]) {
    const el = $('#' + id);
    el.classList.toggle('active', active);
    el.setAttribute('aria-pressed', String(active));
  }
  $('#range').textContent = d.rwd ? '2H' : d.range === 'low' ? '4L' : '4H';
}
function switchMode(range) {
  const d = vehicle.drivetrain;
  const rear = d.rwd;
  const low = d.range === 'low';
  if (
    !selectDrive(
      vehicle,
      range ? !rear && !low : low,
      together(range ? (d.requested ?? d.frontLock) : !(d.requested ?? d.frontLock)),
    )
  )
    message('Сбавь скорость до 4 км/ч и отпусти газ');
  else if (physics.drive.layout === 'parttime' && (range ? low : rear)) d.toggleRwd(vehicle.speed);
  driveHUD();
}
function clearPreview() {
  if (!preview) return;
  scene.remove(preview);
  preview.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.isInstancedMesh) o.dispose();
    o.geometry?.dispose();
    o.material?.dispose();
  });
  preview = null;
  worldRoot.visible = true;
  carRoot.visible = true;
}
function previewCar() {
  clearPreview();
  const p = configure(draft),
    m = rig(p);
  garage(
    $('#bench'),
    draft,
    p,
    (next) => {
      draft = next;
      previewCar();
    },
    () => {
      if (!fieldGarage) { toLab = true; $('#depart').click(); }
    },
  );
  if (fieldGarage||trial) $('#trackTest').hidden = true;
  coat(m, p.id);
  preview = m.root;
  const f = p.profile,
    ride = staticRide(p);
  $('#car').value = p.id;
  $('#role').textContent = f.role;
  $('#spec').textContent = stats(p)
    .join(' · ')
    .replace(/[0-9]* л.с./, dyno(p.engine).hp + ' л.с.');
  $('#story').textContent = f.spring + '. ' + f.description;
  $('#size').replaceChildren(...f.sizes.map((n) => new Option(n + '″', n)));
  for (let i = 0; i < 4; i++) {
    m.wheels[i].g.position.set(((i % 2 ? 1 : -1) * p.track) / 2, ride[i >> 1].hubY, p.axles[i >> 1].z);
    if (i % 2 === 0) m.beams[i >> 1].position.set(0, m.wheels[i].g.position.y, p.axles[i >> 1].z);
  }
  m.update?.();
  preview.position.copy(vehicle.pos);
  preview.position.y +=
    p.tire.radius - ride[0].hubY - staticRide(physics)[0].hubH + staticRide(physics)[0].hubY;
  scene.add(preview);
  turntable(preview, ride[0].hubY - p.tire.radius);
  worldRoot.visible = false;
  carRoot.visible = false;
  for (const b of $('#paints').children) b.classList.toggle('selected', Number(b.value) === draft.paint);
  for (const key of ['size', 'rate', 'lift']) {
    const el = $('#' + key);
    el.selectedIndex = Array.from(el.options).findIndex((o) => Number(o.value) === draft[key]);
  }
}
function openPrep() {
  draft = structuredClone(config);
  if (title)
    try {
      const last = JSON.parse(localStorage.getItem('et-kit'));
      if (last) draft = kit(last.id, last);
    } catch {}
  $('#prep').parentElement.scrollTop = 0;
  previewAngle = 0;
  detail = false;
  $('#rim').textContent = 'Диски';
  document.body.classList.add('preparing');
  $('#prep').hidden = $('#rotateHint').hidden = false;
  $('#depart').textContent = fieldGarage ? 'Применить на месте' : gameMode === 'lab' ? 'На полигон' : 'В путь';
  $('#car').disabled = fieldGarage;
  $('#fieldError').hidden = true;
  previewCar();
}
function openFieldGarage() {
  if (title || paused || gameMode !== 'journey') return;
  if (vehicle.vel.length()>.55 || vehicle.angVel.length()>.32) return message('Остановись, прежде чем открывать гараж');
  fieldGarage = true;
  setPaused(true);
  openPrep();
}
function applyFieldGarage() {
  const hint=$('#fieldError');
  try {
    if (draft.id!==config.id) throw Error('Эта сборка для другой машины. Выбери сборку для текущей машины.');
    const next=validateBuild(draft), params=configure(next), old=vehicle;
    const d=old.drivetrain, drive={low:d.range==='low',locked:together(d.requested??d.frontLock),rwd:d.rwd};
    const c=chunkManager.chunks.get(chunkManager.originIndex-Math.round(old.pos.z/60));
    const soft=old.wheels.some(w=>w.contact&&(w.surf?.mud||w.surf?.name==='Water'))||
      !!c?.plan.muddy(old.pos.x,old.pos.z-c.centerZ)||old.waterY!=null;
    const result=refitVehicle(RAPIER,world,old,params,{soft});
    if(!result.vehicle)throw Error(result.why);
    vehicle=result.vehicle;physics=params;config=next;
    fitTyres(physics);vehicle.setFan(prefs.mode,prefs);vehicle.arcadeAuto=true;
    vehicle.drivetrain.setSelector('D');vehicle.drivetrain.startEngine();selectDrive(vehicle,drive.low,drive.locked);
    if(drive.rwd&&physics.drive.layout==='parttime')vehicle.drivetrain.toggleRwd(0);
    const geos=new Set(),mats=new Set();
    carRoot.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geos.add(o.geometry);if(o.material)mats.add(o.material);});
    worldRoot.remove(carRoot);for(const g of geos)g.dispose();for(const m of mats)if(!Array.isArray(m))m.dispose();
    buildCar(true);driveHUD();prev.copy(vehicle.pos);prevQ.copy(vehicle.quat);
    kits[config.id]=config;try{localStorage.setItem('et-garage',JSON.stringify(kits));localStorage.setItem('et-kit',JSON.stringify(config));}catch{}
    closePrep();saveProgress(true);
    message(result.lifted?'Сборка применена · скорректирован просвет':'Сборка применена на месте');
  }catch(e){hint.textContent=e.message;hint.hidden=false;}
}
function closePrep() {
  const wasField=fieldGarage;fieldGarage=false;
  clearPreview();
  document.body.classList.remove('preparing');
  $('#prep').hidden = $('#rotateHint').hidden = true;
  if(wasField)setPaused(false);
}
function bindExtras() {
  $('#garageZoom').oninput = (e) => (garageZoom = Number(e.target.value));
  $('#wash').onclick = () => wash(draft.id);

  for (const [id, f] of Object.entries(fleet)) $('#car').add(new Option(f.title, id));
  $('#car').onchange = (e) => {
    kits[draft.id] = { ...draft };
    draft = kit(e.target.value, kits[e.target.value]);
    previewCar();
  };
  stations.forEach((name, id) => $('#teleport').add(new Option(name, 'yard' + id)));
  for (const [id, label] of Object.entries(sections)) $('#teleport').add(new Option(label, 'section' + id));
  $('#range').onclick = () => switchMode(true);
  $('#lock').onclick = () => switchMode(false);
  for (const [paint, label] of [
    [stock.paint, 'Лес'],
    [0xcea872, 'Песок'],
    [0xfa580c, 'Мандарин'],
    [0xf6f2e9, 'Снег'],
    [0x163665, 'Индиго'],
    [0x852638, 'Бордо'],
    [0x879192, 'Графит'],
  ]) {
    const el = document.createElement('button');
    el.value = paint;
    el.title = label;
    el.ariaLabel = label;
    el.style.background = '#' + paint.toString(16).padStart(6, '0');
    el.onclick = () => {
      draft.paint = paint;
      previewCar();
    };
    $('#paints').append(el);
  }
  for (const key of ['size', 'rate', 'lift'])
    $('#' + key).onchange = (e) => {
      draft[key] = Number(e.target.value);
      if (key === 'rate' && draft.parts)
        for (const k of ['k0', 'k1', 'bump0', 'bump1', 'rebound0', 'rebound1']) delete draft.parts[k];
      if (key === 'size' && draft.parts?.rimRadius > draft.size * 0.0127 - 0.075) delete draft.parts.rimRadius;
      previewCar();
    };
  $('#testSetup').onclick = $('#newJourney').onclick = openPrep;
  $('#fieldGarage').onclick = openFieldGarage;
  $('#factory').onclick = () => {
    draft = kit(draft.id);
    previewCar();
  };
  $('#cancelPrep').onclick = closePrep;
  $('#depart').onclick = () => {
    if(fieldGarage){applyFieldGarage();return;}
    config = { ...draft };
    kits[config.id] = config;
    try {
      localStorage.setItem('et-garage', JSON.stringify(kits));
      localStorage.setItem('et-kit', JSON.stringify(config));
    } catch {}
    closePrep();
    if (toLab || gameMode === 'lab') {
      if (toLab) {
        testIndex = 3;
        station = station ?? 24;
        toLab = false;
      }
      startWorld('lab');
      setPaused(false);
    } else {
      startNewJourney();
    }
  };
  let finger = null,
    origin;
  sceneEl.addEventListener('pointerdown', (e) => {
    if (preview && finger === null) {
      finger = e.pointerId;
      origin = e.clientX;
      sceneEl.setPointerCapture(finger);
    }
  });
  sceneEl.addEventListener('pointermove', (e) => {
    if (preview && finger === e.pointerId) {
      previewAngle += (e.clientX - origin) * 0.013;
      origin = e.clientX;
    }
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
    sceneEl.addEventListener(ev, () => (finger = null));
  $('#rim').onclick = () => {
    detail = !detail;
    previewAngle = 0;
    $('#rim').textContent = detail ? 'Кузов' : 'Диски';
  };
}
function addStats(dt, chunk) {
  const a = journey.stats,
    v = vehicle;
  a.time += dt;
  if (v.up.y < -0.24 && !a.inverted) {
    a.rolls++;
    a.inverted = true;
  }
  if (v.up.y > 0.74) a.inverted = false;
  if (v.wheels.some((w) => w.contact)) {
    if (a.alt == null || v.pos.y < a.alt) a.alt = v.pos.y;
    if (v.pos.y - a.alt > 0.16) {
      a.climb += v.pos.y - a.alt;
      a.alt = v.pos.y;
    }
  }
  const z = v.pos.z - chunk.centerZ,
    i = chunk.index;
  if(chunk.plan.technicalPlus){
    const stage=chunk.plan.stageAt(z), station=journey.originIndex*60-v.pos.z+30;
    if(v.waterY!=null&&stage.type==='ford'&&a.lastTechnicalFord!==stage.id){a.rivers++;a.lastTechnicalFord=stage.id;}
    if(stage.difficulty>=2 && station-stage.start<8)a.technicalStarted=stage.id;
    if(stage.difficulty>=2 && stage.end-station<6 && a.technicalStarted===stage.id && v.up.y>.7 && a.technicalDone!==stage.id){
      a.technicalDone=stage.id;a.technicalCount=(a.technicalCount||0)+1;
    }
    return;
  }
  if (!chunk.plan.classicPlus && chunk.plan.riverAt?.(v.pos.x,z) && v.waterY != null && a.lastNaturalRiver !== i) {
    a.rivers++;
    a.lastNaturalRiver=i;
  }
  if (chunk.plan.difficulty >= 2 && !a.done.includes(i)) {
    if (z > 14) a.started = i;
    if (chunk.plan.type === 'river' && v.wheels.some((w) => w.contact && w.surf.name === 'Water')) a.waded = i;
    if (z < -22 && a.started === i && v.up.y > 0.7 && (chunk.plan.type !== 'river' || a.waded === i)) {
      a.done.push(i);
      if (a.waded === i) a.rivers++;
    }
  }
}
function statsPanel() {
  const a = journey.stats;
  $('#stats').innerHTML = Object.entries({
    'В пути': Math.floor(a.time / 60) + ' мин ' + Math.floor(a.time % 60) + ' с',
    Пробег: Math.round(a.metres) + ' м',
    Максимум: Math.floor(journey.progress) + ' м',
    Реки: a.rivers,
    'Сложные секции': a.done.length + (a.previousSections || 0) + (a.technicalCount || 0),
    'Набор высоты': Math.floor(a.climb) + ' м',
    Перевороты: a.rolls,
  })
    .map(([k, v]) => '<span>' + k + '</span><b>' + v + '</b>')
    .join('');
}

function startWorld(mode, saved = null) {
  document.body.classList.toggle('lab', mode === 'lab');
  showMode();
  recovery?.close();
  if (mode === 'lab') title = false;
  disposeCurrentWorld();
  gameMode = mode;
  winterTime=saved?.winterTime||0;
  paused = false;

  if (mode === 'journey') {
    testIndex = null;
    station = null;
    yardStart = null;
  }
  if (saved) config = kit(saved.config?.id, saved.config);
  const technicalPlus = mode === 'journey' && ['technical','polar'].includes(route.id);
  const classicPlus = mode === 'journey' && route.id === 'classic';
  const natural = mode === 'journey' && ['natural','explore'].includes(route.id);
  const winter = technicalPlus && route.id === 'polar';
  document.body.classList.toggle('polar', winter);
  const worldGenerator=technicalPlus?TECHNICAL_GENERATOR:CLASSIC_GENERATOR;
  const migrate = (classicPlus||technicalPlus) && saved && saved.generator !== worldGenerator;
  if (migrate) {
    const oldStation = (Number.isFinite(saved.distance) ? saved.distance : 0) + 30;
    saved = moveToClassic(saved, localStorage, 'endless-trophy.before-extreme.' + (comparisonWorld ? comparisonWorld + '.' + comparisonSeed : 'journey'),worldGenerator);
    if(technicalPlus){
      const quiet=technicalTimeline(saved.seed).chapter(Math.floor(oldStation/300)).filter(s=>s.difficulty===0)
        .map(s=>Math.max(s.start+8,Math.min(s.end-8,oldStation))).sort((a,b)=>Math.abs(a-oldStation)-Math.abs(b-oldStation))[0];
      saved.distance=quiet-30;
    }
  }
  const legacy = !classicPlus && !technicalPlus && saved && ![4,8,9,11].includes(saved.generator);
  if (legacy) {
    try {
      if (!localStorage.getItem('et-backup-v03')) localStorage.setItem('et-backup-v03', JSON.stringify(saved));
    } catch {}
  }
  if (legacy)
    saved = {
      ...saved,
      distance: Math.round(Math.max(0, saved.distance || 0) / 60) * 60 - 26,
      lastSafe: null,
      rotation: null,
      yaw: 0,
    };
  const resuming = mode === 'journey' && saved;
  const seed =
    testIndex !== null
      ? 42
      : resuming
        ? saved.seed
        : comparisonWorld ? comparisonSeed : (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const exploration = natural && route.id === 'explore' ? new Exploration(seed, saved?.flags) : null;
  const distance =
    testIndex !== null
      ? testIndex * 60 - (station === null ? 25 : station === 7 ? 23 : 16)
      : resuming
        ? saved.distance || 0
        : exploration ? -exploration.spawn.z : (classicPlus||technicalPlus) ? -24 : 0;
  const storedOrigin = resuming ? saved.originIndex || 0 : 0;
  const originIndex =
    testIndex !== null ? testIndex : resuming ? Math.floor((distance + 30) / WORLD_CONFIG.chunkLength) : 0;
  const localShift = (originIndex - storedOrigin) * WORLD_CONFIG.chunkLength;
  const restoredSafe =
    resuming && saved.lastSafe
      ? {
          ...saved.lastSafe,
          position: { ...saved.lastSafe.position, z: saved.lastSafe.position.z + localShift },
        }
      : null;
  journey = {
    legacyCenter: saved?.generator===4?Math.floor((distance+30)/60):saved?.legacyCenter??null,
    seed,
    distance,
    progress: Math.max(0, resuming ? saved.progress || distance : distance),
    originIndex,
    stats: {
      time: 0,
      metres: saved?.progress || 0,
      rivers: 0,
      climb: 0,
      rolls: 0,
      done: [],
      ...saved?.stats,
    },
    lastSafe: restoredSafe,
  };
  world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = H;
  let spawn = { x: 0, y: 1.35, z: 5 },
    yaw = 0;
  if (mode === 'journey' || testIndex !== null) {
    chunkManager = new ChunkManager({
      RAPIER,
      world,
      root: worldRoot,
      seed,
      originIndex,
      classicPlus, technicalPlus, trial, winter, natural, exploration,
      history: resuming ? saved.soil || [] : [],

      travel: mode==="journey", legacyCenter: journey.legacyCenter,
      course: station === null ? null : course(station),
    });
    chunkManager.beforeUnload=chunk=>{
      const rope=recovery?.rope;
      if(rope?.anchor&&Math.abs(rope.anchor.z-chunk.centerZ)<=30)rope.detach();
    };
    chunkManager.update(distance);
    if(chunkManager.winter && resuming && saved.snow){
      for(const chunk of chunkManager.chunks.values())chunk.tracks.restore(saved.snow[chunk.index]);
    }
    const globalChunk = Math.floor((distance + 30) / WORLD_CONFIG.chunkLength),
      plan = chunkManager.chunks.get(globalChunk).plan;
    const localZ = chunkManager.originIndex * WORLD_CONFIG.chunkLength - distance;
    const routeZ = localZ - chunkManager.localCenter(globalChunk);
    const x = plan.routeAtZ(routeZ),
      y = plan.heightAt(x, routeZ) + 0.06;
    spawn = resuming && !legacy && !migrate ? { ...saved.position, z: saved.position.z + localShift } : { x, y, z: localZ };
    yaw = resuming ? saved.yaw || 0 : 0;
  } else {
    buildTestGround();
    if (yardStart) spawn = { ...yardStart };
  }
  physics = configure(config);
  if (!resuming || legacy || migrate) spawn.y += physics.lift + physics.tire.radius - 0.42 + 0.07;
  labSpawn = { ...spawn };
  const surfaceAt = (col, p) =>
    chunkManager
      ? chunkManager?.surfaceAt(col, p) || SURFACES.dirt
      : surfaces.get(col?.handle) || SURFACES.dirt;
  vehicle = new Vehicle(RAPIER, world, physics, { position: spawn, yaw, surfaceAt, substeps: 4 });
  fitTyres(physics);
  vehicle.setFan(prefs.mode, prefs);
  if (resuming && saved.rotation?.length === 4) {
    vehicle.body.setRotation(
      { x: saved.rotation[0], y: saved.rotation[1], z: saved.rotation[2], w: saved.rotation[3] },
      true,
    );
    vehicle.readBody();
    vehicle.updateGeometry();
  }
  vehicle.arcadeAuto = true;
  vehicle.drivetrain.setSelector('D');
  vehicle.drivetrain.startEngine();
  selectDrive(vehicle, !!saved?.low, together(!!saved?.locked));
  if (saved?.rwd && physics.drive.layout === 'parttime') vehicle.drivetrain.toggleRwd(0);
  driveHUD();
  if (mode === 'journey' && !journey.lastSafe)
    journey.lastSafe = { position: { x: spawn.x, y: spawn.y, z: spawn.z }, yaw };
  prev.copy(vehicle.pos);
  prevQ.copy(vehicle.quat);
  buildCar();
  if (!controls) controls = createControls();
  else controls.reset();
  $('#readout').textContent = '0 km/h';
  $('#fieldGarage').hidden = mode!=='journey';
  $('#teleport').disabled = mode !== 'lab';
  $('#teleport').hidden = mode !== 'lab';
  const label = mode === 'lab' ? 'Испытательный полигон' : trial ? 'Лаборатория препятствий' : route.name;
  $('.brand span').textContent = '· ' + label;
  $('#journeyTitle').textContent = label.toUpperCase();
  $('#modeTitle').textContent = label;
  $('#winterHint').hidden = !winter;
  $('#labToggle').textContent = mode === 'journey' ? 'ПОЛИГОН' : 'ПУТЕШЕСТВИЕ';
  $('#pauseLayer').hidden = true;
  $('#telemetry').hidden = true;
  cameraFocus.set(spawn.x, spawn.y + 0.75, spawn.z);
  setupSettings();
  if (mode === 'journey') saveProgress(true);
}

function currentDistance() {
  return chunkManager ? journey.originIndex * WORLD_CONFIG.chunkLength - vehicle.pos.z : 0;
}
function saveProgress(force = false) {
  if (trial || title || gameMode !== 'journey' || !vehicle) return;
  const distance = currentDistance();
  journey.distance = distance;
  journey.progress = Math.max(journey.progress, distance);
  const upright = Math.abs(vehicle.pos.x) < chunkManager.halfWidth - 3.5 && vehicle.up.y > 0.94 && vehicle.pos.y > -2;
  if (upright && vehicle.wheels.every((w) => w.contact && !w.surf?.mud && !w.surf?.ice && !(w.snowDepth>.24) && w.surf?.name !== 'Water'))
    journey.lastSafe = {
      position: { x: vehicle.pos.x, y: vehicle.pos.y, z: vehicle.pos.z },
      yaw: vehicle.yaw(),
    };
  if (!force && Math.abs(distance - (journey.lastSavedDistance ?? -1e9)) < 1.5) return;
  journey.lastSavedDistance = distance;
  const saved = saveManager.save({
    generator: chunkManager.technicalPlus ? TECHNICAL_GENERATOR : chunkManager.classicPlus ? CLASSIC_GENERATOR :
      chunkManager.exploration ? 11 : chunkManager.natural ? 9 : 8,
    flags: chunkManager.exploration ? [...chunkManager.exploration.collected] : undefined,
    legacyCenter: journey.legacyCenter,
    soil: chunkManager.snapshot(),
    snow: chunkManager.winter ? Object.fromEntries([...chunkManager.chunks.values()]
      .filter(c=>c.tracks.touched.size).map(c=>[c.index,c.tracks.snapshot()])) : undefined,
    config,
    stats: journey.stats, winterTime,
    low: vehicle.drivetrain.range === 'low',
    locked: vehicle.drivetrain.requested ?? vehicle.drivetrain.frontLock,
    rwd: vehicle.drivetrain.rwd,
    seed: journey.seed,
    originIndex: journey.originIndex,
    distance: journey.distance,
    progress: journey.progress,
    position: { x: vehicle.pos.x, y: vehicle.pos.y, z: vehicle.pos.z },
    rotation: [vehicle.quat.x, vehicle.quat.y, vehicle.quat.z, vehicle.quat.w],
    yaw: vehicle.yaw(),
    lastSafe: journey.lastSafe,
  });
  if (saved) hasSave = true;
  $('#saveWarning').hidden = saved;
}
function resetCar(near = false) {
  if (!vehicle) return;
  recovery.close();
  if (!(near && localReset(vehicle, RAPIER, world))) {
    if (gameMode === 'journey' && journey.lastSafe) {
      vehicle.reset(
        { ...journey.lastSafe.position, y: journey.lastSafe.position.y + 0.14 },
        journey.lastSafe.yaw,
      );
    } else vehicle.reset(labSpawn, 0);
  }
  staticRide(physics).forEach((r, i) => (vehicle.axles[i].c = r.c));
  for (const w of vehicle.wheels) {
    w.sink = w.compaction = w.wetness = w.spin = w.Fn = w.FnAvg = 0;
    w.contact = false;
  }
  vehicle.updateGeometry();
  orbit.first = true;
  journey.stats.alt = null;
  prev.copy(vehicle.pos);
  prevQ.copy(vehicle.quat);
  controls?.reset();
  saveProgress(true);
}
function setPaused(value) {
  document.body.classList.toggle('menu', value);
  document.body.classList.toggle('title', value && title);
  $('aside').hidden = true;
  $('#softPanel').hidden = true;
  $('#newJourney').textContent = trial?'Гараж · сменить машину':gameMode === 'lab' ? 'Гараж · сменить машину' : 'Гараж · новое путешествие';
  $('#restartYard').hidden = gameMode !== 'lab';
  $('#labFromMenu').textContent = trial?'К обычному путешествию':gameMode === 'lab' ? 'Вернуться в путешествие' : 'Испытательный полигон';
  if (value && recovery) recovery.rope.reel = 0;
  if (value) $('#dev').open = false;
  const quick=title && !hasSave && !trial;
  $('#resume').hidden = title && !hasSave && !quick;
  $('#resume').textContent = quick ? (chunkManager?.winter ? 'Выехать на зимник' : 'В путь') : title ? 'Продолжить путешествие' : 'Продолжить';
  $('#newJourney').classList.toggle('primary', !hasSave && !quick);
  if (value) {
    $('#notice').hidden = true;
    statsPanel();
    audio.mute();
  }
  paused = value;
  controls?.reset();
  $('#pauseLayer').hidden = !value;
  if (value) saveProgress(true);
  else {
    ensureAudio();
    resumeMusic?.();
  }
}
let title = true,
  hasSave = false;
function togglePause() {
  setPaused(!paused);
}
function updateJourney(dt) {
  if (!chunkManager) return;
  const distance = currentDistance();
  journey.distance = distance;
  journey.progress = Math.max(journey.progress, distance);
  const oldOrigin = chunkManager.originIndex;
  chunkManager.update(distance, vehicle);
  const region = chunkManager.exploration;
  if (!paused && region?.updateFlags(vehicle.pos.x, distance + 30)) {
    for (const chunk of chunkManager.chunks.values()) {
      for (const flag of chunk.group.userData.flags || []) flag.mesh.visible = !region.collected.has(flag.id);
    }
  }
  journey.originIndex = chunkManager.originIndex;
  const shift = (journey.originIndex - oldOrigin) * WORLD_CONFIG.chunkLength;
  if (shift) {
    carRoot.position.z += shift;
    spray(vehicle, 0, shift);
    orbit.shift(shift);
    recovery.shift(shift);
    cameraFocus.z += shift;
    prev.z += shift;
  }
  if (shift && labSpawn) labSpawn.z += shift;
  if (shift && journey.lastSafe) journey.lastSafe.position.z += shift;
  const index = Math.floor((distance + 30) / WORLD_CONFIG.chunkLength),
    chunk = chunkManager.chunks.get(index);
  if (!paused && gameMode === 'journey') addStats(dt, chunk);
  $('#zoneName').textContent = chunk?.plan.stageAt?.(vehicle.pos.z-chunk.centerZ)?.title || chunk?.plan.label || 'ЛЕСНАЯ ДОРОГА';
  $('#distance').textContent =
    journey.progress < 1000
      ? Math.floor(journey.progress) + ' м'
      : (journey.progress / 1000).toFixed(2) + ' км';
  if (
    Math.abs(vehicle.pos.x) < chunkManager.halfWidth - 3.5 &&
    vehicle.up.y > 0.94 &&
    vehicle.pos.y > -2 &&
    vehicle.wheels.every((w) => w.contact && !w.surf?.mud && !w.surf?.ice && !(w.snowDepth>.24) && w.surf?.name !== 'Water')
  )
    journey.lastSafe = {
      position: { x: vehicle.pos.x, y: vehicle.pos.y, z: vehicle.pos.z },
      yaw: vehicle.yaw(),
    };
}
function startNewJourney() {
  title = false;

  startWorld('journey');
  setPaused(false);
}
function registerPWA() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  let activating = false;
  const url = new URL(`${import.meta.env.BASE_URL}sw.js`, location.href);
  navigator.serviceWorker
    .register(url.href, { updateViaCache: 'none' })
    .then((reg) => {
      const show = () => {
        if (reg.waiting && navigator.serviceWorker.controller) $('#updateReady').hidden = false;
      };
      show();
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed') show();
        });
      });
      const check = async () => {
        if (document.visibilityState !== 'visible' || !navigator.onLine) return;
        try {
          const m = await (
            await fetch(import.meta.env.BASE_URL + 'precache-manifest.json', { cache: 'no-store' })
          ).json();
          if (m.version !== APP_VERSION) {
            await reg.update();
            show();
          }
        } catch {}
      };
      check();
      window.addEventListener('online', check);
      document.addEventListener('visibilitychange', check);
      window.addEventListener('pageshow', check);
      setInterval(check, 15 * 60 * 1000);
      $('#updateReady').addEventListener('click', () => {
        activating = true;
        saveProgress(true);
        setPaused(true);
        reg.waiting?.postMessage({ type: 'ET_ACTIVATE_UPDATE' });
      });
    })
    .catch((e) => console.warn('PWA update check unavailable', e));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!activating) return;
    const key = `et-reloaded-${APP_VERSION}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    location.reload();
  });
}
function bindUI() {
  recovery = rescue(scene, camera, () => ({ v: vehicle, m: chunkManager, R: RAPIER, world }));
  const reset = $('#reset');
  let timer, held;
  reset.onpointerdown = (e) => {
    reset.setPointerCapture(e.pointerId);
    held = false;
    timer = setTimeout(() => {
      held = true;
      resetCar();
    }, 2000);
  };
  reset.onpointerup = () => {
    clearTimeout(timer);
    if (!held) resetCar(true);
  };
  reset.onpointercancel = reset.onlostpointercapture = () => clearTimeout(timer);
  reset.onclick = (e) => {
    if (!e.detail && e.pointerType === undefined) resetCar(true);
  };

  bindSoft(() => vehicle);
  for (const key of ['zoom', 'sensitivity']) {
    const el = $('#' + key);
    el.value = localStorage.getItem('et-' + key) || el.value;
    el.oninput = () => localStorage.setItem('et-' + key, el.value);
  }
  $('#centerCam').onclick = centerView;
  $('#cam').addEventListener('click', toggleCamera);

  $('#audioUnlock').addEventListener('click', () => {
    ensureAudio();
    vehicle.drivetrain.startEngine();
  });
  $('#restartYard').onclick = () => {
    startWorld('lab');
    setPaused(false);
  };
  $('#teleport').addEventListener('change', () => {
    recovery.close();
    if (gameMode !== 'lab') return;
    if ($('#teleport').value.startsWith('yard')) {
      station = Number($('#teleport').value.slice(4));
      testIndex = 3;
      startWorld('lab');
      $('#teleport').selectedIndex = 0;
      return;
    }
    station = null;
    if ($('#teleport').value.startsWith('section')) {
      testIndex = Number($('#teleport').value.slice(7));
      startWorld('lab');
      $('#teleport').selectedIndex = 0;
      return;
    }
    const p = JSON.parse($('#teleport').value);
    yardStart = { ...p };
    if (testIndex !== null) {
      testIndex = null;
      startWorld('lab');
    }
    labSpawn = p;
    orbit.first = true;
    vehicle.reset(p, 0);
    $('#teleport').selectedIndex = 0;
  });
  $('#pause').addEventListener('click', togglePause);
  $('#resume').onclick = () => {
    title = false;
    setPaused(false);
  };
  $('#home').onclick = () => {
    title = true;
    if (gameMode === 'lab') startWorld('journey', saveManager.load());
    setPaused(true);
  };
  $('#settings').onclick = () => ($('aside').hidden = false);
  $('#back').onclick = () => ($('aside').hidden = true);
  for (const id of ['buttonsOn', 'soundOn']) {
    const box = $('#' + id);
    box.checked = localStorage.getItem(id) !== 'off';
    box.onchange = () => {
      if (id === 'buttonsOn') document.body.classList.toggle('noTouch', !box.checked);
      if (id === 'soundOn') { if (box.checked) ensureAudio(); else audio.mute(); }
      localStorage.setItem(id, box.checked ? 'on' : 'off');
    };
    box.onchange();
  }
  resumeMusic = radio();
  bindExtras();
  $('#recover').addEventListener('click', () => {
    resetCar();
    setPaused(false);
  });
  const openLab = () => {
    if (gameMode === 'journey') saveProgress(true);
    startWorld('lab');
    setPaused(false);
  };
  $('#labToggle').addEventListener('click', () => {
    if (gameMode === 'journey') openLab();
    else {
      startWorld('journey', saveManager.load());
      setPaused(false);
    }
  });
  $('#labFromMenu').onclick = () => $('#labToggle').click();
  $('#devButton').addEventListener('click', () => {
    $('#dev').open = true;
    $('#telemetry').hidden = false;
    setPaused(false);
  });
  $('#dev').addEventListener('toggle', (e) => ($('#telemetry').hidden = !e.target.open));
  const setQuality = (value) => {
    renderer.shadowMap.enabled = value !== 'low';
    const ratio =
      value === 'low'
        ? 0.86
        : value === 'high'
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : Math.min(window.devicePixelRatio || 1, 1.2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    try {
      localStorage.setItem('et-quality', value);
    } catch {}
  };
  for(const [id,title] of Object.entries({plants:'Растительность',foam:'Эффекты воды',particles:'Брызги и грязь',distant:'Дальний план'})){
    const label=document.createElement('label'), el=document.createElement('select');
    label.textContent=title;
    el.add(new Option('Полные','1'));
    el.add(new Option('Лёгкие','0'));
    el.value=localStorage.getItem('et-detail-'+id)??'1';
    scenery[id]=el.value==='1';
    el.onchange=()=>{scenery[id]=el.value==='1';localStorage.setItem('et-detail-'+id,el.value)};
    label.append(el);
    $('#quality').parentElement.after(label);
  }
  const quality = $('#quality');
  quality.value = localStorage.getItem('et-quality') || 'auto';
  setQuality(quality.value);
  quality.addEventListener('change', () => setQuality(quality.value));
}
async function main() {
  $('#versionLabel').textContent = route.name + ' · ' + APP_VERSION.slice(0, 9);
  try {
    const lastKit = JSON.parse(localStorage.getItem('et-kit') || '{}');
    config = kit(lastKit.id, lastKit);
    kits[config.id] ??= config;
  } catch {}
  const saved = trial?null:saveManager.load();
  hasSave = !!saved;
  startWorld('journey', saved);
  bindUI();
  setPaused(true);
  bindTrial(startNewJourney,openPrep);
  bindModes(route, worldParams, trial, () => gameMode === 'lab');
  registerPWA();
  window.addEventListener('pagehide', () => saveProgress(true));
  window.addEventListener('beforeunload', () => saveProgress(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      controls.reset();
      setPaused(true);
    }
  });
  const resize = () => {
    const w = window.innerWidth,
      h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = Math.max(20, Math.min(54, 43 / camera.aspect));
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  $('#loading').classList.add('gone');
  requestAnimationFrame(frame);
}
let lastMenuFrame = 0,
  acc = 0,
  last = performance.now(),
  sample = 0,
  sampleFrames = 0;
let raySum = 0,
  rayRate = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (paused && now - lastMenuFrame < 100) {
    last = now;
    return;
  }
  lastMenuFrame = now;

  const elapsed = (now - last) / 1000;
  const dt = Math.min(0.06, elapsed);
  last = now;
  sampleFrames++;
  sample += elapsed;
  if (!paused && $('#quality').value === 'auto') {
    adaptFrames++;
    adaptTime += elapsed;
    if (adaptTime > 3 && adaptFrames > 20) {
      const fps = adaptFrames / adaptTime,
        r = renderer.getPixelRatio();
      const next = clamp(r + (fps < 48 ? -0.12 : fps > 57 ? 0.06 : 0), 0.8, Math.min(devicePixelRatio, 1.2));
      if (next !== r) renderer.setPixelRatio(next);
      if(fps < 43 && r<=.92) renderer.shadowMap.enabled=false;
      adaptFrames = adaptTime = 0;
    }
  }
  controls.update();
  vehicle.queries = vehicle.contactMs = 0;
  const t0 = performance.now();
  let steps = 0;
  if (!paused) {
    acc += dt;
    stat.soilMs = 0;
    while (acc >= H && steps < MAX_STEPS) {
      prev.copy(vehicle.pos);
      prevQ.copy(vehicle.quat);
      if (gameMode === 'journey') {
        journey.stats.metres += Math.abs(vehicle.speed) * H;
      }
      recovery.rope.step(vehicle, H);
      vehicle.step(H, controls.input);
      const soilStart = performance.now();
      applyCurrent(chunkManager,vehicle,H);
      deform(chunkManager, vehicle);
      if(chunkManager?.winter){
        winterTime+=H;
        if(vehicle.stepNo%12===0) chunkManager.storm=weather(winterTime,currentDistance()+30,journey.seed).storm;
        snowStep(chunkManager,vehicle,H);
      }
      stat.soilMs += performance.now() - soilStart;
      world.step();
      vehicle.readBody();
      acc -= H;
      steps++;
    }
    stat.soilMs /= Math.max(1, steps);
  }
  if (steps === MAX_STEPS) acc = 0;
  stat.physicsMs = performance.now() - t0;
  stat.checks = vehicle.queries;
  raySum += stat.checks;
  rays(scene, vehicle, !preview && gameMode === 'lab' && $('#showRays').checked);
  updateCarVisuals(acc / H);
  if (!paused) {
    audio.update();
    spray(vehicle, dt, 0, scenery.particles);
    collect(vehicle, dt);
  }
  if (chunkManager) {
    updateJourney(elapsed);
    if (!paused && (Math.abs(vehicle.pos.x) > (chunkManager.halfWidth-.35) || vehicle.pos.y < -3)) resetCar();
  }
  const kmh = Math.abs(vehicle.speed) * 3.6;
  $('#readout').textContent = `${kmh.toFixed(0)} км/ч`;
  cameraTarget.set(
    vehicle.pos.x + vehicle.fwd.x * 3.4,
    vehicle.pos.y + 0.65,
    vehicle.pos.z + vehicle.fwd.z * 3.4,
  );
  cameraFocus.lerp(cameraTarget, 1 - Math.exp(-dt * 5));
  const classic = !title && !preview && orbit.view.mode === 'classic';

  sky.visible = classic && !!chunkManager;
  scene.fog.near = sky.visible ? 15 : 39;
  scene.fog.far = sky.visible ? 47 : 64;
  const fov = classic ? (chunkManager?.winter ? 61 : 55) : Math.max(20, Math.min(54, 43 / camera.aspect));
  if (fov !== camera.fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  const offset = title ? new THREE.Vector3(8.7, 3.2, -9.5) : isoOffset;
  const target = cameraTarget.copy(cameraFocus);
  if (title) target.copy(vehicle.pos).add(new THREE.Vector3(1.44, 0.99, 1.44));
  if (!title) {
    if (viewOffset.z < 0) viewOffset.copy(offset).multiplyScalar(Number($('#zoom').value));
    viewOffset.lerp(offset.clone().multiplyScalar(Number($('#zoom').value)), 1 - Math.exp(-dt * 7));
  } else viewOffset.copy(offset);
  camera.position.copy(target).add(viewOffset);
  if (preview) {
    preview.rotation.y = previewAngle;
    const center = preview.position.clone().add(new THREE.Vector3(1.34, 1.03, 1.34));
    if (detail) center.copy(preview.position).add(new THREE.Vector3(1, 0.45, -0.94));
    if (camera.aspect < 1) center.copy(preview.position).add(new THREE.Vector3(0, -0.6, 0));
    camera.position
      .copy(center)
      .add(
        detail
          ? new THREE.Vector3(3.95, 0.45, -1.54)
          : new THREE.Vector3(9.3, 5.3, -9.3).multiplyScalar(garageZoom),
      );
    camera.lookAt(center);
  } else if (classic) {
    orbit.update(camera, world, vehicle, carRoot, chunkManager, dt);
    sky.position.copy(camera.position);
  } else {
    if (chunkManager && !title) {
      // Raise the eye when the line of sight crosses a hillside.
      let bump = 0;
      for (let j = 2; j <= 16; j++) {
        const t = j / 16,
          x = target.x + viewOffset.x * t,
          z = target.z + viewOffset.z * t;
        const chunk = chunkManager.chunks.get(journey.originIndex + Math.floor((30 - z) / 60));
        if (!chunk || Math.abs(x) > chunkManager.halfWidth) continue;
        const floor = chunk.plan.heightAt(x, z - chunk.centerZ);
        bump = Math.max(bump, (floor + 0.68 - target.y) / t - viewOffset.y);
      }
      boom += (Math.min(19, bump) - boom) * (1 - Math.exp(-dt * 10));
      camera.position.y += boom;
    }
    camera.lookAt(target);
  }
  sun.position.copy(vehicle.pos).add(new THREE.Vector3(-12, 19, 7));
  sun.target.position.copy(vehicle.pos);
  if (chunkManager) {
    const ground = chunkManager.colors.grass;
    if (!chunkManager.winter && !ground.userData.hooked) {
      ground.userData.hooked = true;
      ground.onBeforeCompile = (shader) => {
        shader.uniforms.hull = { value: carRoot.position };
        shader.uniforms.heading = { value: vehicle.fwd };
        shader.vertexShader =
          'attribute float wet; varying float damp; varying vec3 gp;\n' +
          shader.vertexShader.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\ndamp=wet;gp=(modelMatrix*vec4(position,1.)).xyz;',
          );
        shader.fragmentShader =
          'uniform vec3 hull,heading; varying float damp; varying vec3 gp;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          vec2 d=gp.xz-hull.xz;
          float u=dot(d,heading.xz);
          float v=dot(d,vec2(heading.z,-heading.x));
          float pool=sin(gp.x*3.8+sin(gp.z*1.73)+.21*sin(gp.z*13.))*cos(gp.z*1.9+gp.x)+.32*sin(gp.x*7.4-gp.z*5.1)+.27*cos(gp.x*2.1+gp.z*1.8);
          outgoingLight=mix(outgoingLight,vec3(.112,.089,.072)+.045*smoothstep(.89,.94,pool),min(1.,damp)*smoothstep(.36,1.25,pool)*.24);
          float rut=smoothstep(1.035,1.22,damp);
          float glint=pow(max(0.,dot(normal,normalize(vec3(.24,.58,.78)))),14.);
          outgoingLight=mix(outgoingLight,vec3(.078,.055,.039)+vec3(.31,.38,.42)*glint,rut*.87);
          #include <opaque_fragment>`,
          );
      };
    }
    if(chunkManager.technicalPlus){
      const surface=chunkManager.colors.technicalWater;
      if(!surface.userData.ripples){
        const ripples=surface.userData.ripples={
          phase:{value:0}, tyres:{value:Array.from({length:4},()=>new THREE.Vector3())}
        };
        surface.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,ripples);
          shader.vertexShader='varying vec3 pondPosition;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\npondPosition=(modelMatrix*vec4(position,1.)).xyz;');
          shader.fragmentShader='varying vec3 pondPosition;uniform float phase;uniform vec3 tyres[4];\n'+
            shader.fragmentShader.replace('#include <opaque_fragment>',`
              vec2 p=pondPosition.xz;
              float wind=sin(p.y*18.+phase*1.6+sin(p.x*3.1))*cos(p.x*5.-phase*.9+p.y*3.);
              float sky=pow(1.-clamp(normalize(cameraPosition-pondPosition).y,0.,1.),2.);
              outgoingLight=mix(outgoingLight,vec3(.39,.55,.61),.13+.45*sky+.035*wind);
              float foam=.05*smoothstep(.72,1.,wind);
              for(int i=0;i<4;i++){
                vec3 wheel=tyres[i];
                float r=distance(p,wheel.xy);
                foam+=wheel.z*(1.-smoothstep(.15,1.15,r))*smoothstep(.56,1.,sin(21.*r-8.*phase))*.21;
              }
              outgoingLight+=vec3(.82,.93,.91)*foam;
              #include <opaque_fragment>`);
        };
      }
      const fx=surface.userData.ripples;
      if(!paused)fx.phase.value+=dt;
      for(const w of vehicle.wheels){
        const intensity=w.contact&&w.surf.name==='Water'?Math.min(1,Math.abs(vehicle.speed)*.56+w.slipVel*.25):0;
        fx.tyres.value[w.i].set(w.P.x,w.P.z,intensity);
      }
    }
    const water = chunkManager.colors.water;
    for(const material of [chunkManager.colors.peat,chunkManager.colors.silt]){
      if(!material.userData.clock){
        const clock=material.userData.clock={value:0};
        material.onBeforeCompile=shader=>{
          shader.uniforms.clock=clock;
          shader.vertexShader='varying vec2 lake;\n'+shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n lake=position.xy;');
          shader.fragmentShader='varying vec2 lake;uniform float clock;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
            float ripple=sin(lake.y*93.+clock*2.+sin(lake.x*23.))*cos(lake.x*41.-clock);
            outgoingLight+=vec3(.11,.12,.08)*smoothstep(.76,1.,ripple);
            #include <opaque_fragment>`);
        };
      }
      if(!paused&&scenery.foam)material.userData.clock.value+=dt;
    }
    if (!water.userData.time) {
      water.userData.time = { value: 0 };
      water.onBeforeCompile = (shader) => {
        shader.uniforms.t = water.userData.time;
        shader.vertexShader =
          'attribute float flow; uniform float t; varying float crest;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          crest=sin((position.x-t*flow)*2.+sin(position.y*13.))*cos(position.y*8.+t);
          transformed.z+=crest*.029;`,
          );
        shader.fragmentShader =
          'varying float crest;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          outgoingLight+=vec3(.36,.58,.55)*smoothstep(.72,1.,crest);
          #include <opaque_fragment>`,
          );
      };
    }
    if (!paused) water.userData.time.value += dt;
  }
  if (chunkManager)
    for (const { group, centerZ, plan } of chunkManager.chunks.values()) {
      const dz = centerZ - vehicle.pos.z;
      group.visible = Math.abs(dz - (classic ? camera.position.z - vehicle.pos.z : 0)) < (classic && chunkManager.winter ? scene.fog.far+30 : 78);
      if(!group.visible)continue;
      group.userData.edge.visible = (classic || !!plan.width) && scenery.distant;
      const foam=group.userData.foam;
      if(foam){
        foam.visible=scenery.foam&&Math.abs(dz)<48;
        if(foam.visible&&!paused)foam.material.userData.time.value+=dt;
      }
      group.userData.car?.value.copy(vehicle.pos);
      if (group.userData.grass)
        {
        const grass=group.userData.grass;
        grass.visible=Math.abs(centerZ-camera.position.z)<(scenery.plants?59:36);
        grass.count=Math.floor(grass.instanceMatrix.count*(scenery.plants?1:.4));
      }
      for(const band of group.userData.bands) {
        const mesh=band.mesh;
        mesh.visible=Math.abs(band.x-camera.position.x)<92;
        if(band.grass) {
          mesh.visible &&= Math.abs(centerZ-camera.position.z)<(scenery.plants?59:36);
          mesh.count=Math.floor(mesh.instanceMatrix.count*(scenery.plants?1:.4));
        }
      }

    }
  if(chunkManager?.winter)chunkManager.lights.braking.value=controls.input.brake;
  showCompass(chunkManager?.exploration, camera, vehicle.pos.x, journey.distance + 30);
  updateSky(chunkManager,vehicle,camera,winterTime,journey.distance+30,paused?0:dt,preview,scenery.particles);
  if(chunkManager?.winter && !classic && !preview && !title){
    const extra=Math.max(0,camera.position.distanceTo(vehicle.pos)-9);
    scene.fog.near+=extra;
    scene.fog.far+=extra;
  }
  surfaceDisplay.hidden=!chunkManager?.winter;
  if(chunkManager?.winter && (sample>.16 || !surfaceDisplay.textContent)){
    const ice=vehicle.wheels.some(w=>w.contact && w.surf?.ice);
    const depth=Math.round(100*Math.max(...vehicle.wheels.map(w=>w.snowDepth||0)));
    const road=vehicle.waterY!=null?'Вода':ice?'Лёд':depth>13?'Снег '+depth+' см':
      vehicle.wheels.some(w=>w.contact && w.surf?.mud)?'Грязь':'Наст';
    surfaceDisplay.textContent=(chunkManager.storm>.58?'Метель · ':'')+road;
    surfaceDisplay.classList.toggle('ice',ice);
  }
  const r0 = performance.now();
  if (!paused) recovery.draw(vehicle);
  if(trial)trialFrame(camera,chunkManager,vehicle,world,paused);
  renderer.render(scene, camera);
  stat.renderMs = performance.now() - r0;
  stat.frameMs = elapsed * 1000;
  if (sample > 0.25) {
    stat.fps = sampleFrames / sample;
    rayRate = Math.round(raySum / sample);
    raySum = 0;
    sample = 0;
    sampleFrames = 0;
    if (!$('#telemetry').hidden) updateTelemetry();
  }
  if (!paused && gameMode === 'journey' && now - (journey.saveAt || 0) > 2000) {
    journey.saveAt = now;
    saveProgress(false);
  }
}
function setupSettings() {
  const storageKey = 'et-physics-config' + (physics.id === 'lc' ? '' : '-' + physics.id);
  const rates = physics.axles.map((a) => a.k / physics.axles[0].k);
  const defaults = {
    mass: physics.bodyMass,
    spring: physics.axles[0].k,
    pressure: prefs.psi,
    steering: physics.steer.maxAngle,
    grip: physics.tire.grip || 1,
  };
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  } catch {}
  const cfg = { ...defaults, ...(physics.tuned ? {} : saved), pressure: prefs.psi, spring: defaults.spring };
  const fields = {
    mass: ['mass', 600, 3500, 50],
    spring: ['spring', 10000, 100000, 1000],
    pressure: ['pressure', 8, 35, 1],
    steering: ['steering', 0.2, 0.78, 0.01],
    grip: ['grip', 0.5, 1.5, 0.02],
  };
  function apply() {
    physics.bodyMass = cfg.mass;
    physics.tire.pressure = cfg.pressure;
    $('#pressure').disabled = vehicle.mode === 'Legacy';
    physics.steer.maxAngle = cfg.steering;
    physics.tire.grip = cfg.grip;
    physics.axles.forEach((a, i) => (a.k = cfg.spring * rates[i]));
    vehicle.P = physics;
    vehicle.axles.forEach((ax, i) => (ax.k = cfg.spring * rates[i]));
    vehicle.updateMass(true);
    if (vehicle.mode !== 'Legacy' && prefs.psi !== cfg.pressure) {
      prefs.psi = cfg.pressure;
      vehicle.goal.psi = cfg.pressure;
      const slider = $('#soft-psi');
      if (slider) {
        slider.value = cfg.pressure;
        slider.oninput();
      }
    }
    try {
      if (!physics.tuned) localStorage.setItem(storageKey, JSON.stringify(cfg));
    } catch {}
    for (const [id, [key]] of Object.entries(fields)) {
      $(`#${id}Val`).textContent = Number(cfg[key]).toFixed(key === 'steering' || key === 'grip' ? 2 : 0);
      $(`#${id}`).value = cfg[key];
    }
  }
  for (const [id, [key, min, max, step]] of Object.entries(fields)) {
    $(`#${id}`).min = min;
    $(`#${id}`).max = max;
    $(`#${id}`).step = step;
    $(`#${id}`).oninput = (e) => {
      cfg.pressure = prefs.psi;
      cfg[key] = Number(e.target.value);
      apply();
    };
  }
  $('#defaults').onclick = () => {
    Object.assign(cfg, defaults);
    apply();
  };
  $('#export').onclick = () => {
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'endless-trophy-vehicle.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#import').onchange = async (e) => {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      for (const key of Object.keys(defaults))
        if (Number.isFinite(data[key]) && data[key] >= fields[key][1] && data[key] <= fields[key][2])
          cfg[key] = data[key];
      apply();
    } catch {
      alert('Invalid vehicle config JSON');
    }
  };
  apply();
}
main().catch((e) => {
  console.error(e);
  $('#loading').textContent = `Physics initialization failed: ${e.message}`;
});

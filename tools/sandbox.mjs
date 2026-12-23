import R from '@dimforge/rapier3d-compat';
import { Group, Vector3, Quaternion } from 'three';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { builds, ready, validate } from '../src/game/Parts.js';
import { motors, dyno, check } from '../src/game/Motors.js';
import { Rope, localReset } from '../src/game/Recovery.js';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { course } from '../src/game/Course.js';
import { deform } from '../src/game/Soil.js';
import assert from 'node:assert/strict';
await R.init();
// Repeatable starter catch time without changing production randomness.
let seed = 71;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const h = 1 / 240,
  f = (x) => +x.toFixed(3);
for (const [id, mass] of Object.entries({ jimny: 1000, lc: 2240, hilux: 2400 })) {
  const p = configure({ id });
  assert.equal(p.bodyMass + p.axles[0].mass + p.axles[1].mass, mass);
  for (const engine of Object.values(motors)) {
    const v = configure({ id, parts: { v: 1, engine: check(engine) } });
    assert.equal(v.engine.name, engine.name);
    assert(v.bodyInertia.every((x) => Number.isFinite(x) && x > 0));
  }
}
assert.equal(dyno(motors['13b']).hp, 280);
for (const bad of [
  { low: -1 },
  { ratios: [3, 4] },
  { k0: Infinity },
  {
    engine: {
      ...motors.v8,
      torque: [
        [100, 100],
        [99, 200],
      ],
    },
  },
])
  assert.throws(() => validate({ ...ready('Jimny Rotary'), parts: { v: 1, ...bad } }));
function run(name, id = null, cable = false, side = 0, flip = false) {
  const config = builds[name] ? validate(JSON.parse(JSON.stringify(ready(name)))) : { id: name };
  const p = configure(config),
    world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = h;
  let m;
  if (id !== null) {
    m = new ChunkManager({
      RAPIER: R,
      world,
      root: new Group(),
      originIndex: 3,
      seed: 42,
      history: [],
      course: course(id),
    });
    m.add(3);
  } else world.createCollider(R.ColliderDesc.cuboid(200, 0.5, 400).setTranslation(0, -0.5, 0));
  const z = id === null ? 0 : side === 1 ? 15 : 14;
  const v = new Vehicle(R, world, p, {
    position: { x: 0, y: 0.24 + p.lift, z },
    substeps: 4,
    ...(m ? { surfaceAt: (c, q) => m.surfaceAt(c, q) } : {}),
  });
  v.setFan('39', { stiff: p.tire.kScale ?? 0.84 });
  const d = v.drivetrain;
  d.setSelector('D');
  d.startEngine();
  selectDrive(v, !!m, together(!!m));
  if (flip) v.reset({ x: 0, y: 2.6, z }, 0, new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
  const rope = new Rope(),
    times = [];
  let sink = 0,
    peak = 0,
    tension = 0,
    terrain = 0;
  const steps = side === 1 || flip ? 7000 : m ? 3840 : 1920;
  for (let i = 0; i < steps; i++) {
    const start = performance.now();
    if (i === 1200 && cable) {
      const target = side === 0 ? -7 : side === 1 ? 23 : flip ? 14 : 7;
      rope.connect(v, side, new Vector3(flip ? 9 : 5, m.chunks.get(3).plan.heightAt(5, target) + 0.94, target));
      rope.reel = 1;
    }
    rope.step(v, h);
    const brake = i < 480 || (!m && i >= 1440);
    v.step(h, {
      throttle: brake || flip || side === 1 ? 0 : m ? 0.58 : 0.78,
      brake: +brake,
      clutch: 0,
      handbrake: 0,
      steer: 0,
    });
    const time = performance.now();
    if (m) deform(m, v);
    terrain += performance.now() - time;
    world.step();
    v.readBody();
    times.push(performance.now() - start);
    assert([...v.pos, ...d.w].every(Number.isFinite));
    assert(rope.tension >= 0 && rope.tension <= (p.pull ?? 50) * 1000);
    peak = Math.max(peak, v.speed * 3.6);
    tension = Math.max(tension, rope.tension);
    for (const w of v.wheels) sink = Math.max(sink, w.sink || 0);
    if (m && v.pos.z < -15) break;
    if (side === 1 && v.wheels.every((w) => w.contact && !w.surf?.mud) && i > 1500) break;
  }
  times.sort((a, b) => a - b);
  const out = {
    dry: v.wheels.every((w) => w.contact && !w.surf?.mud),
    name,
    id,
    cable,
    side,
    flip,
    dist: f(z - v.pos.z),
    x: f(v.pos.x),
    up: f(v.up.y),
    kmh: f(peak),
    sink: f(sink),
    kN: f(tension / 1000),
    ms95: f(times[Math.floor(times.length * 0.95)]),
    soil: f(terrain / times.length),
  };
  rope.detach();
  assert.equal(rope.tension, 0);
  if (!m) {
    assert(peak > 1);
    assert(v.up.y > 0.8);
    assert(localReset(v, R, world));
    assert.equal(v.body.linvel().x, 0);
  }
  console.log(JSON.stringify(out));
  m?.dispose();
  world.free();
  return out;
}
if (process.argv[2] === 'rescue') {
  const exit = run('lc', 11, true, 1);
  assert(exit.dry && exit.dist < -2 && exit.kN > 0);
  assert(run('lc', 24, true, 2, true).up > 0.9);
  process.exit();
}
if (!process.argv[2] || process.argv[2] === 'flat') for (const n of Object.keys(builds)) run(n);
if (process.argv[2] === 'flat') process.exit();
const soils = [8, 9, 10, 11].map((id) => run('lc', id));
assert(soils[1].dist > 20 && soils[3].dist < 1);
assert(soils.every((s, i) => i === 0 || s.sink > soils[i - 1].sink));
const pulled = run('lc', 11, true);
assert(pulled.dist > soils[3].dist + 1 && pulled.kN > 0);
for (const id of [17, 16]) assert(run('lc', id, true).kN > 0);
assert(run('lc', 11, true, 3).kN > 0);
run('lc', 24, true, 3, true);

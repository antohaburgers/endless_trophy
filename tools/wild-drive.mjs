import { current } from '../src/game/Current.js';
import R from '@dimforge/rapier3d-compat';
import { Group, Vector3 } from 'three';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { motors } from '../src/game/Motors.js';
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
function run(name, id, test = 'stock', opts = {}) {
  const p = configure({ id: name, ...opts });
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = h;
  const m = new ChunkManager({
    world,
    RAPIER: R,
    root: new Group(),
    originIndex: 3,
    seed: 42,
    course: course(id),
  });
  m.add(3);
  const plan = m.chunks.get(3).plan;
  const z = 16,
    x = test === 'ridge' ? 0.85 : 0;
  const v = new Vehicle(R, world, p, {
    position: { x, y: plan.heightAt(x, z) + p.lift + p.tire.radius - 0.24, z },
    substeps: 4,
    surfaceAt: (c, q) => m.surfaceAt(c, q),
  });
  v.setFan('39', { stiff: p.tire.kScale ?? 0.84 });
  const d = v.drivetrain;
  d.setSelector('D');
  d.startEngine();
  selectDrive(v, true, together(test !== 'open'));
  const rope = new Rope(),
    times = [];
  let sink = 0,
    force = 0,
    pull = 0,
    roll = 1,
    exit = false,
    reset = false,
    crest = false,
    peak = 0;
  for (let i = 0; i < 4320; i++) {
    const start = performance.now();
    if ((i === 1440 && test === 'rope') || (i === 600 && test === 'assist')) {
      const t = plan.trees.find((t) => t.z === (test === 'assist' ? -4 : -12));
      rope.connect(v, 0, new Vector3(t.x, plan.heightAt(t.x, t.z) + 0.94, t.z));
      rope.reel = 1;
    }
    rope.step(v, h);
    v.step(h, {
      throttle: i < 480 ? 0 : test === 'assist' ? 0.16 : 0.72,
      brake: +(i < 480),
      clutch: 0,
      handbrake: 0,
      steer: test === 'escape' && v.pos.z < 12.5 && v.pos.z > 6 ? 0.65 : 0,
    });
    force = Math.max(force, Math.abs(current(m, v, h) || 0));
    deform(m, v);
    world.step();
    v.readBody();
    times.push(performance.now() - start);
    assert([...v.pos, ...d.w].every(Number.isFinite));
    roll = Math.min(roll, v.up.y);
    pull = Math.max(pull, rope.tension);
    peak = Math.max(peak, v.pos.y);
    for (const w of v.wheels) sink = Math.max(sink, w.sink || 0);
    if (id === 29 && v.pos.z < 12 && Math.abs(v.pos.x) > 2) exit = true;
    if (v.pos.z < -2 && [35, 36, 37].includes(id)) crest = true;
    if (v.pos.z < -15 || Math.abs(v.pos.x) > 22 || v.pos.z > 24) break;
  }
  rope.detach();
  const dist = z - v.pos.z;
  if (id === 32) reset = localReset(v, R, world);
  times.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      name,
      id,
      test,
      dist: f(dist),
      x: f(v.pos.x),
      roll: f(roll),
      sink: f(sink),
      force: f(force),
      pull: f(pull),
      peak: f(peak),
      crest,
      exit,
      reset,
      p95: f(times[Math.floor(0.95 * times.length)]),
    }),
  );
  m.dispose();
  world.free();
}
for (const name of process.argv.slice(2)) {
  if (process.env.TUNE) {
    run(name, 29, 'spring', { rate: 1.25 });
    run(name, 29, 'ballast', { parts: { v: 1, ballast: 350 } });
    continue;
  }
  if (process.env.EXTRA) {
    run(name, 29, 'escape');
    run(name, 35, 'assist');
    run(name, 32);
    continue;
  }
  for (const id of [33, 34, 27, 28, 29, 30, 31, 32, 35, 36, 37, 38, 39, 9]) run(name, id);
  for (const id of [27, 35]) run(name, id, 'rope');
  for (const test of ['ridge', 'escape']) run(name, 29, test);
  if (name === 'lc')
    for (const [test, opts] of Object.entries({
      wide: { size: 37 },
      spring: { rate: 1.25 },
      pressure: { parts: { v: 1, pressure: 10 } },
      open: {},
      low: { parts: { v: 1, low: 7 } },
      heavy: { parts: { v: 1, mass: 112 } },
      engine: { parts: { v: 1, engine: motors.yamz } },
    }))
      run(name, 29, test, opts);
}

import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { course } from '../src/game/Course.js';
import { deform } from '../src/game/Soil.js';
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 240;
const make = (history) =>
  new ChunkManager({
    RAPIER: R,
    world,
    root: new Group(),
    originIndex: 3,
    seed: 42,
    history,
    course: course(14),
  });
let m = make([]);
m.add(3);
const start = { x: 0, y: 0.15, z: 20 };
const v = new Vehicle(R, world, configure(), {
  position: start,
  yaw: 0,
  surfaceAt: (c, q) => m.surfaceAt(c, q),
});
v.arcadeAuto = false;
v.drivetrain.setSelector('D');
v.drivetrain.startEngine();
selectDrive(v, true, together(true));
function step(throttle = 0) {
  v.step(1 / 240, { throttle, clutch: 0, steer: 0, brake: throttle === 0 ? 1 : 0, handbrake: 0 });
  deform(m, v);
  world.step();
  v.readBody();
  assert(v.up.y > 0.86 && Number.isFinite(v.pos.y));
}
for (let i = 0; i < 500; i++) step();
for (const mode of ['9', '21', '39', '63', 'Legacy', '39']) {
  const state = () => [...v.pos.toArray(), ...v.drivetrain.w, ...v.axles.map((a) => a.c)];
  const old = state();
  v.setFan(mode, { stiff: 0.84 });
  assert.deepEqual(old, state());
  const count = v.queries;
  let excursion = 0;
  for (let j = 0; j < 300; j++) {
    step();
    excursion = Math.max(excursion, Math.abs(old[1] - v.pos.y));
  }
  assert.equal((v.queries - count) / 300, (mode === 'Legacy' ? 39 : +mode) * 4);
  const load = v.wheels.reduce((s, w) => s + w.FnAvg, 0);
  console.log(mode, (v.queries - count) / 300, load.toFixed(), excursion.toFixed(4));
  assert(excursion < 0.015);
}
function cross() {
  for (let j = 0; j < 1700; j++) step(0.42);
  const c = m.chunks.get(3);
  console.log('run', v.pos.z, c.soil.cells.size, Math.max(...c.soil.cells.values()));
  assert(c.soil.cells.size > 100 && v.pos.z < 15);
}
cross();
const snapshot = JSON.parse(JSON.stringify(m.snapshot()));
function check() {
  const tile = m.chunks.get(3).soil;
  let n = 0;
  for (const [k, h] of tile.cells) {
    if (h < 20) continue;
    const i = k >> 9,
      j = k & 511,
      x = i / 8 - 25,
      z = 30 - j / 8;
    const hit = world.castRay(
      new R.Ray({ x, y: 3, z }, { x: 0, y: -1, z: 0 }),
      5,
      true,
      undefined,
      undefined,
      undefined,
      v.body,
    );
    assert(hit && Math.abs(hit.timeOfImpact - 3 - h * 0.001) < 0.001);
    n++;
  }
  assert(n > 50);
  console.log('depth matches Rapier', n);
}
check();
m.dispose();
m = make(snapshot);
m.add(3);
v.reset(start, 0);
world.step();
check();
assert.deepEqual(m.snapshot(), snapshot);
for (let j = 0; j < 260; j++) step();
cross();
let changed = 0;
for (const [k, d] of snapshot[0][1]) if (d > 0 && m.chunks.get(3).soil.cells.get(k) > d) changed++;
console.log('deeper nodes', changed);
assert(changed > 0);
m.dispose();
world.free();

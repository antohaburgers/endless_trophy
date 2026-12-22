import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { Vehicle } from '../src/vehicle/Vehicle.js';
import { makeCarParams } from '../src/vehicle/carParams.js';
import assert from 'node:assert/strict';
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 }),
  root = new Group(),
  m = new ChunkManager({ RAPIER: R, world, root, seed: 42 });
world.timestep = 1 / 240;
m.update(0);
const x = m.chunks.get(0).plan.routeAtZ(0);
const v = new Vehicle(R, world, makeCarParams('defender'), {
  position: { x, y: 1.08, z: 0 },
  yaw: 0,
  surfaceAt: (c, p) => m.surfaceAt(c, p),
  substeps: 4,
});
v.arcadeAuto = true;
v.drivetrain.setSelector('D');
v.drivetrain.startEngine();
let peak = 0;
for (let i = 0; i < 240 * 115; i++) {
  const d = m.originIndex * 40 - v.pos.z;
  m.update(d, v);
  const next = Math.floor((d + 24) / 40),
    p = m.chunks.get(next).plan,
    z = next * 40 - d - 4;
  const target =
    p.routeAtZ(z, p.type === 'fork' ? 1 : 0) +
    (p.type === 'river' ? p.bridgeShift * Math.max(0, Math.min(1, (15 - Math.abs(z)) / 10)) : 0);
  const steer = Math.max(-1, Math.min(1, (Math.atan2(target - v.pos.x, 4) + v.yaw()) * 2.4));
  v.step(1 / 240, {
    throttle: i < 200 ? 0 : v.speed < 4.7 ? 0.52 : 0,
    brake: v.speed > 6 ? 0.5 : 0,
    steer,
    clutch: 0,
    handbrake: 0,
  });
  world.step();
  v.readBody();
  if (!(i % 1200))
    console.log(Math.round(d), v.speed.toFixed(1), v.up.y.toFixed(2), v.pos.y.toFixed(2), p.type);
  peak = Math.max(peak, d);
  if (peak > 405) break;
}
console.log('driven', peak);
assert.ok(peak >= 405);
for (let k = 0; k <= 100; k++) {
  m.update((k <= 50 ? k : 100 - k) * 40);
  assert.equal(root.children.length, 5);
  assert.equal(m.colliderMap.size, 5);
  assert.equal(
    m.colliderSurface.size + 5 + v.chassisColliders.length + v.wheels.length,
    world.colliders.len(),
  );
}
console.log('2km forward and back, five groups, collider accounting ok');

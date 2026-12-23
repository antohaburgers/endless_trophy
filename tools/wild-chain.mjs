import { current } from '../src/game/Current.js';
import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { deform } from '../src/game/Soil.js';
import assert from 'node:assert/strict';
await R.init();
// Repeatable starter catch time without changing production randomness.
let seed = 71;
Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const h = 1 / 240,
  f = (x) => +x.toFixed(3);
for (const name of ['jimny', 'lc', 'hilux']) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = h;
  const m = new ChunkManager({
    world,
    RAPIER: R,
    root: new Group(),
    originIndex: 1,
    seed: 250,
    travel: true,
  });
  m.update(40);
  const p = configure({ id: name }),
    plan = m.chunks.get(1).plan,
    z = 20,
    x = plan.routeAtZ(z);
  const v = new Vehicle(R, world, p, {
    position: { x, y: plan.heightAt(x, z) + p.tire.radius - 0.24, z },
    substeps: 4,
    surfaceAt: (c, q) => m.surfaceAt(c, q),
  });
  v.setFan('39');
  v.drivetrain.setSelector('D');
  v.drivetrain.startEngine();
  selectDrive(v, true, together(true));
  const sections = new Set();
  let stuck = 0,
    record = z;
  for (let i = 0; i < 15000; i++) {
    const distance = 60 - v.pos.z,
      index = Math.floor((distance + 30) / 60);
    if (i % 12 === 0) m.update(distance, v);
    sections.add(m.chunks.get(index).plan.type);
    const ahead = distance + 4.4,
      k = Math.floor((ahead + 30) / 60),
      road = m.chunks.get(k).plan;
    const dx = road.routeAtZ(k * 60 - ahead, k === 2 ? 1 : 0) - v.pos.x;
    const turn = Math.atan2(dx, 4.4) - Math.atan2(v.fwd.x, -v.fwd.z);
    v.step(h, {
      throttle: i < 480 ? 0 : v.speed < 5 ? 0.77 : 0.12,
      brake: +(i < 480),
      clutch: 0,
      handbrake: 0,
      steer: Math.max(-1, Math.min(1, turn * 1.6)),
    });
    current(m, v, h);
    deform(m, v);
    world.step();
    v.readBody();
    assert([...v.pos].every(Number.isFinite));
    if (v.pos.z < record - 0.3) {
      stuck = 0;
      record = v.pos.z;
    }
    if (++stuck > 1900 || distance > 201 || Math.abs(v.pos.x) > 23) break;
  }
  console.log(name, [...sections], f(z - v.pos.z), f(v.pos.x), f(v.up.y));
  m.dispose();
  world.free();
}

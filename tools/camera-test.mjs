import R from '@dimforge/rapier3d-compat';
import { PerspectiveCamera, Group, Vector3, Quaternion } from 'three';
import { Classic, loadView } from '../src/game/Classic.js';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { deform } from '../src/game/Soil.js';
import { course, stations } from '../src/game/Course.js';
import assert from 'node:assert/strict';
await R.init();
let store;
const storage = { getItem: () => store, setItem: (_, s) => (store = s) };
const camera = new PerspectiveCamera(55, 926 / 428, 0.1, 250);
function fixture(id, yard) {
  const physical = new R.World({ x: 0, y: -9.81, z: 0 });
  physical.timestep = 1 / 240;
  const manager =
    yard == null
      ? null
      : new ChunkManager({
          RAPIER: R,
          world: physical,
          root: new Group(),
          originIndex: 3,
          seed: 42,
          history: [],
          course: course(yard),
        });
  if (manager) manager.add(3);
  else physical.createCollider(R.ColliderDesc.cuboid(200, 0.5, 200).setTranslation(0, -0.5, 0));
  const v = new Vehicle(R, physical, configure({ id }), {
    position: { x: 0, y: 0.12, z: 16 },
    substeps: 4,
    ...(manager ? { surfaceAt: (c, q) => manager.surfaceAt(c, q) } : {}),
  });
  const orbit = new Classic(R, storage);
  const root = { position: v.pos, quaternion: v.quat };
  const update = () => orbit.update(camera, physical, v, root, manager, 1 / 60);
  return { physical, manager, v, orbit, update };
}
{
  const { physical, v, orbit, update } = fixture('lc');
  assert.equal(orbit.view.mode, 'classic');
  physical.step();
  update();
  const original = orbit.arm;
  const wall = physical.createCollider(R.ColliderDesc.cuboid(3, 3, 0.15).setTranslation(0, 2, 20.8));
  physical.step();
  update();
  assert(orbit.arm < original && camera.position.z < 20.6);
  console.log('arm', original, orbit.arm);
  physical.removeCollider(wall, true);
  physical.step();
  update();
  assert(orbit.arm < original);
  for (let i = 0; i < 120; i++) update();
  assert(Math.abs(orbit.arm - original) < 0.01);
  orbit.view.yaw = 1.5;
  orbit.view.zoom = 0.71;
  orbit.save();
  assert.deepEqual(loadView(storage), orbit.view);
  for (let i = 0; i < 600; i++) update();
  assert(Math.abs(orbit.azimuth - 1.5) < 0.01);
  orbit.home();
  for (let i = 0; i < 90; i++) update();
  const prior = camera.position.clone();
  v.pos.z += 480;
  orbit.shift(480);
  update();
  assert(
    camera.position
      .clone()
      .sub(prior)
      .sub(new Vector3(0, 0, 480))
      .length() < 0.001,
  );
  physical.free();
}
for (const [id, yard] of [
  ['lc', 1],
  ['jimny', 3],
  ['hilux', 10],
  ['lc', 17],
  ['jimny', 20],
  ['hilux', 19],
  ['lc', 22],
  ['jimny', null],
]) {
  const { physical, manager, v, orbit, update } = fixture(id, yard);
  const d = v.drivetrain;
  d.setSelector(yard === null ? 'R' : 'D');
  d.startEngine();
  selectDrive(v, true, together(true));
  let up = 1,
    minimum = 100,
    maxPitch = 0,
    minPitch = 0,
    frames = 0,
    elapsed = 0,
    hits = 0;
  const right = new Vector3();
  for (let i = 0; i < 4800; i++) {
    v.step(1 / 240, {
      throttle: i < 480 ? 0 : 0.66,
      brake: i < 480 ? 1 : 0,
      handbrake: 0,
      clutch: 0,
      steer: 0,
    });
    if (manager) deform(manager, v);
    physical.step();
    v.readBody();
    if (i % 4) continue;
    if (yard !== null) {
      orbit.view.yaw = i * 0.002;
      orbit.view.pitch = 0.24 + 0.44 * Math.sin(i * 0.004);
    }
    const t = performance.now();
    update();
    elapsed += performance.now() - t;
    frames++;
    assert(Number.isFinite(camera.position.length()));
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    assert(Math.abs(right.y) < 1e-5);
    const overlap = physical.intersectionWithShape(
      camera.position,
      new Quaternion(),
      new R.Ball(0.105),
      undefined,
      undefined,
      undefined,
      v.body,
    );
    if (overlap) hits++;
    minimum = Math.min(minimum, orbit.arm);
    up = Math.min(up, v.up.y);
    const pitch = Math.asin(v.fwd.y);
    maxPitch = Math.max(pitch, maxPitch);
    minPitch = Math.min(pitch, minPitch);
    if (v.pos.z < -15 || v.pos.z > 29 || v.up.y < -0.75) break;
  }
  console.log(
    id,
    stations[yard] || 'reverse',
    'z',
    v.pos.z.toFixed(1),
    'min arm',
    minimum.toFixed(2),
    'up',
    up.toFixed(2),
    'pitch deg',
    Math.round(minPitch * 57),
    Math.round(maxPitch * 57),
    'overlap',
    hits,
    'frames',
    frames,
    'us',
    Math.round((elapsed * 1000) / frames),
  );
  if (yard === null) assert(v.pos.z > 19);
  if (yard === 22) assert(up < 0);
  if (hits) process.exitCode = 1;
  manager?.dispose();
  physical.free();
}
// Sweep across real seams in both directions, including a 480 m origin shift.
// This isolates camera continuity from the steering controller.
{
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  const m = new ChunkManager({ RAPIER: R, world, root: new Group(), seed: 42 });
  const orbit = new Classic(R, storage);
  const v = new Vehicle(R, world, configure(), { position: { x: 0, y: 1, z: 0 } });
  const root = { position: v.pos, quaternion: v.quat };
  let peak = 0;
  const previous = new Vector3();
  for (let tick = 0; tick <= 5200; tick++) {
    const distance = (tick <= 2600 ? tick : 5200 - tick) * 0.2;
    const before = m.originIndex,
      index = m.update(distance);
    const delta = (m.originIndex - before) * 60;
    if (delta) {
      orbit.shift(delta);
      previous.z += delta;
    }
    assert.equal(m.chunks.size, 5);
    const plan = m.chunks.get(index).plan,
      z = index * 60 - distance,
      x = plan.routeAtZ(z);
    v.reset({ x, y: plan.heightAt(x, z) + 0.12, z: m.originIndex * 60 - distance }, 0);
    world.step();
    orbit.update(camera, world, v, root, m, 1 / 60);
    if (tick && Math.abs(z) > 29.6) peak = Math.max(peak, previous.distanceTo(camera.position));
    previous.copy(camera.position);
  }
  console.log('seam peak per 0.2m sample', peak);
  assert(peak < 1);
  m.dispose();
  world.free();
}

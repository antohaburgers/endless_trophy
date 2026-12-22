import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { fleet, stats } from '../src/game/Fleet.js';
import { deform } from '../src/game/Soil.js';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { course, stations } from '../src/game/Course.js';
import assert from 'node:assert/strict';
await R.init();
const h = 1 / 240,
  f = (x) => +x.toFixed(3);
for (const id in fleet) {
  const P = configure({ id });
  console.log(
    id,
    stats(P),
    P.axles.map((a) => [a.k, a.bump, a.rebound].map(Math.round)),
  );
  for (const test of process.argv.length > 2
    ? process.argv.slice(2).map((x) => (isNaN(+x) ? x : +x))
    : ['circle', 'flat', 'turn', 'crawl', 'drop', ...stations.keys()]) {
    const world = new R.World({ x: 0, y: -9.81, z: 0 });
    world.timestep = h;
    const yard = typeof test === 'number',
      m = yard
        ? new ChunkManager({
            RAPIER: R,
            world,
            root: new Group(),
            originIndex: 3,
            seed: 42,
            history: [],
            course: course(test),
          })
        : null;
    if (m) m.add(3);
    else world.createCollider(R.ColliderDesc.cuboid(100, 0.5, 250).setTranslation(0, -0.5, 0));
    const v = new Vehicle(R, world, configure({ id }), {
      position: { x: 0, y: test === 'drop' ? 0.65 : 0.13, z: 16 },
      substeps: 4,
      ...(m ? { surfaceAt: (c, q) => m.surfaceAt(c, q) } : {}),
    });
    v.setFan('39', { stiff: v.P.tire.kScale ?? 0.84 });
    const d = v.drivetrain;
    d.setSelector('D');
    d.startEngine();
    const low = yard || test === 'crawl';
    assert(selectDrive(v, low, together(low)));
    if (id !== 'lc') assert(d.centreLocked);
    let roll = 0,
      bounce = 0,
      up = 1,
      speed = 0,
      brake,
      stop,
      load,
      span = 0,
      started = performance.now(),
      min = Infinity,
      max = 0;
    for (let i = 0; i < (test === 'flat' ? 4560 : test === 'drop' ? 960 : yard ? 4800 : 3840); i++) {
      let throttle =
        test === 'drop' ? 0 : test === 'flat' ? 1 : test === 'turn' ? 0.42 : test === 'crawl' ? 0.06 : 0.6;
      if (test === 'circle') throttle = Math.min(1, Math.max(0, (2 - v.speed) * 0.8));
      let braking = i < 720 || test === 'drop' || (test === 'flat' && i >= 3120);
      v.step(h, {
        throttle: braking ? 0 : throttle,
        brake: +braking,
        clutch: 0,
        handbrake: 0,
        steer: test === 'turn' || test === 'circle' ? 1 : 0,
      });
      if (m) deform(m, v);
      world.step();
      v.readBody();
      assert(Number.isFinite(v.pos.y));
      if (i === 719) load = [v.pos.y, ...v.axles.map((a) => a.c), ...v.wheels.map((w) => w.FnAvg)].map(f);
      if (i === 3120) brake = v.pos.z;
      if (brake && v.speed < 0.1) stop ??= brake - v.pos.z;
      if (i > 2160) {
        min = Math.min(min, v.speed * 3.6);
        max = Math.max(max, v.speed * 3.6);
      }
      span = Math.max(span, Math.abs(v.pos.x));
      roll = Math.max(roll, ...v.axles.map((a) => (Math.abs(a.phi) * 180) / Math.PI));
      up = Math.min(up, v.up.y);
      speed = Math.max(speed, v.speed * 3.6);
      if (i > 480) bounce = Math.max(bounce, Math.abs(v.body.linvel().y));
      if (m && (v.pos.z < -15 || v.up.y < 0 || Math.abs(v.pos.x) > 10)) break;
    }
    console.log(
      id,
      yard ? stations[test] : test,
      ...[16 - v.pos.z, speed, v.speed * 3.6, roll, up, span, bounce, d.rpm, performance.now() - started].map(
        f,
      ),
      test === 'flat'
        ? [stop, load]
        : test === 'crawl'
          ? [f(min), f(max)]
          : m
            ? Math.max(0, ...m.chunks.get(3).soil.cells.values()).toFixed(3)
            : '',
    );
    world.free();
  }
}

import R from '@dimforge/rapier3d-compat';
import { Vehicle } from '../src/vehicle/Vehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { cruiser } from '../src/game/Cruiser.js';
import assert from 'node:assert/strict';
await R.init();
for (const size of [33, 35, 37])
  for (const lift of [0, 0.05, 0.1])
    for (const rate of [0.8, 1, 1.25]) {
      const world = new R.World({ x: 0, y: -9.81, z: 0 }),
        P = configure({ size, lift, rate });
      world.timestep = 1 / 240;
      world.createCollider(R.ColliderDesc.cuboid(6, 0.5, 150).setTranslation(0, -0.5, 0));
      const v = new Vehicle(R, world, P, { position: { x: 0, y: 0.15 + lift, z: 0 }, yaw: 0, substeps: 4 });
      v.arcadeAuto = true;
      v.drivetrain.setSelector('D');
      v.drivetrain.startEngine();
      const mesh = cruiser(P).wheels[0].wheel.geometry;
      mesh.computeBoundingBox();
      assert.ok(Math.abs(mesh.boundingBox.max.y - P.tire.radius) < 0.004);
      const crawl = rate === 1 && size === 33 && lift === 0.05;
      if (crawl) assert.ok(selectDrive(v, true, together(true)));
      let height = 0,
        compression = 0;
      for (let i = 0; i < (crawl ? 2400 : 690); i++) {
        v.step(1 / 240, { throttle: i < 410 ? 0 : 1, brake: 0, steer: 0, clutch: 0, handbrake: 0 });
        world.step();
        v.readBody();
        if (i === 409) {
          height = v.pos.y;
          compression = v.axles[0].c;
        }
        assert.ok(Number.isFinite(v.pos.y) && v.up.y > 0.92);
      }
      assert.ok(v.speed > 1.4);
      assert.equal(selectDrive(v, !crawl, together(false)), false);
      console.log(
        size,
        lift,
        rate,
        ...[P.tire.radius, height, compression, v.speed * 3.6].map((x) => +x.toFixed(4)),
      );
      world.free();
    }

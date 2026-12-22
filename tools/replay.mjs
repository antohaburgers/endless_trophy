import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { Vehicle } from '../src/vehicle/Vehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
await R.init();
for (const range of [6.05, 4.9]) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 }),
    m = new ChunkManager({ RAPIER: R, world, root: new Group(), seed: 42, originIndex: 2 });
  world.timestep = 1 / 240;
  m.update(114);
  const v = new Vehicle(R, world, configure(), {
    position: { x: -1.4782990043950992, y: 0.7194425828901467, z: 6 },
    yaw: 0,
    surfaceAt: (c, pt) => m.surfaceAt(c, pt),
    substeps: 4,
  });
  v.arcadeAuto = true;
  v.drivetrain.setSelector('D');
  v.drivetrain.startEngine();
  selectDrive(v, true, together(false));
  v.P.transfer.low = range;
  v.updateMass(true);
  v.setPressure(v.P.tire.pressure);
  for (let j = 0; j < 540; j++) {
    if (!(j % 120)) console.log(range, j, v.pos.y);
    v.step(1 / 240, { throttle: 0, brake: 0, steer: 0, clutch: 0, handbrake: 0 });
    world.step();
    v.readBody();
  }
  world.free();
}

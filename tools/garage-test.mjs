import R from '@dimforge/rapier3d-compat';
import assert from 'node:assert/strict';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { fleet, kit } from '../src/game/Fleet.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
import { rig } from '../src/game/Rigs.js';
await R.init();
assert.equal(kit(undefined, { size: 35 }).id, 'lc');
const h = 1 / 240;
for (const id in fleet) {
  const mesh = rig(configure({ id }));
  let triangles = 0,
    calls = 0;
  mesh.root.traverse((o) => {
    if (o.geometry) {
      calls++;
      triangles += ((o.count ?? 1) * o.geometry.attributes.position.count) / 3;
    }
  });
  console.log(id, triangles, calls);
  for (const size of fleet[id].sizes)
    for (const lift of [0, 0.05, 0.1])
      for (const rate of [0.8, 1, 1.25]) {
        const P = configure({ id, size, lift, rate }),
          w = new R.World({ x: 0, y: -9.81, z: 0 });
        w.timestep = h;
        w.createCollider(R.ColliderDesc.cuboid(100, 0.5, 120).setTranslation(0, -0.5, 0));
        const v = new Vehicle(R, w, P, { position: { x: 0, y: 0.15 + lift, z: 0 }, substeps: 4 });
        const d = v.drivetrain;
        d.setSelector('D');
        d.startEngine();
        for (const low of [false, true, false]) {
          assert(selectDrive(v, low, together(low)));
          assert.equal(d.frontLock, low);
          assert.equal(d.rearLock, low);
          if (id !== 'lc') {
            assert(d.centreLocked);
            if (!low) {
              d.toggleRwd(0);
              assert(!d.isDriven(0));
              d.toggleRwd(0);
            }
          }
        }
        const step = (throttle, brake, steer = 0) => {
          v.step(h, { throttle, brake, steer, handbrake: 0, clutch: 0 });
          w.step();
          v.readBody();
          assert(Number.isFinite(v.pos.y) && v.up.y > 0.82);
        };
        for (let i = 0; i < 500; i++) step(0, 1);
        assert(d.running, id + ' start');
        for (const mode of ['9', '21', '39', '63', 'Legacy', '39']) {
          v.setFan(mode, { stiff: P.profile.size === 42 ? 0.78 : 0.84 });
          for (let i = 0; i < 25; i++) step(0, 1);
        }
        const base = rate === 1 && !lift && size === fleet[id].size;
        if (base) {
          let time = 0;
          while (v.speed * 3.6 < 20 && time < 7) {
            step(1, 0);
            time += h;
          }
          assert(time < 7);
          const start = v.pos.z,
            speed = v.speed;
          for (let i = 0; i < 720 && v.speed > 0.08; i++) step(0, 1);
          console.log(id, '0-20 s / braking m', time.toFixed(3), (start - v.pos.z).toFixed(3), speed * 3.6);
          const times = [];
          for (let i = 0; i < 2400; i++) {
            const t = performance.now();
            step(0.41, 0, 1);
            times.push(performance.now() - t);
          }
          times.sort((a, b) => a - b);
          console.log(id, 'step median/p95 ms', times[1200], times[2280]);
        } else {
          for (let i = 0; i < 320; i++) step(0.82, 0, 1);
          assert(v.speed > 0.15, JSON.stringify({ id, size, lift, rate, speed: v.speed }));
        }
        w.free();
      }
  console.log(id, '27 OK');
}

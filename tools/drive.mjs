import { current } from '../src/game/Current.js';
import { deform } from '../src/game/Soil.js';
import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';
await R.init();
export function run(i, seed = 42, low = false, lock = false, config = {}, branch = 0, full = false, natural = false) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 }),
    m = new ChunkManager({ RAPIER: R, world, root: new Group(), seed, originIndex: i, natural, travel: natural });
  world.timestep = 1 / 240;
  const p = m.add(i).plan,
    line = p.lines[branch],
    P = configure(config);
  const { x, z } = line[2],
    v = new Vehicle(R, world, P, {
      position: { x, y: p.heightAt(x, z) + 0.15 + P.lift + P.tire.radius - 0.42, z },
      yaw: 0,
      surfaceAt: (c, pt) => m.surfaceAt(c, pt),
      substeps: 4,
    });
  v.setFan('39', { stiff: 0.84 });
  v.arcadeAuto = true;
  v.drivetrain.setSelector('D');
  v.drivetrain.startEngine();
  if (!selectDrive(v, low, together(lock))) throw Error('drive');
  let k = 2,
    air = 0,
    maxAir = 0,
    art = 0,
    wet = 0,
    wood = 0,
    vmax = 0,
    slip = 0;
  const speed = full ? 30 : p.type === 'jump' ? 11.15 : low ? 2.8 : p.type === 'snake' ? 3.4 : 4.35;
  for (let j = 0; j < 240 * (i === 7 ? 90 : 45); j++) {
    const dist = (q) => Math.hypot(q.x - v.pos.x, q.z - v.pos.z);
    while (k < line.length - 1 && dist(line[k + 1]) < dist(line[k])) k++;
    let n = k;
    while (n + 1 < line.length && dist(line[n]) < 3.5) n++;
    const q = line[n],
      dx = q.x - v.pos.x,
      dz = q.z - v.pos.z;
    const angle = Math.atan2(-dx * v.fwd.z + dz * v.fwd.x, dx * v.fwd.x + dz * v.fwd.z);
    const steer = Math.max(-1, Math.min(1, Math.atan((5.588 * Math.sin(angle)) / 3.5) / 0.62));
    v.step(1 / 240, {
      throttle: j < 150 ? 0 : Math.min(1, Math.max(0, (speed - v.speed) * 0.56)),
      brake: v.speed > speed + 0.6 ? 0.44 : 0,
      steer,
      analogSteer: true,
      clutch: 0,
      handbrake: 0,
    });
    if (natural) current(m,v,1/240);
    deform(m, v);
    world.step();
    v.readBody();
    if (j > 240) {
      air = v.wheels.some((w) => w.contact) ? 0 : air + 1;
      maxAir = Math.max(maxAir, air);
      art = Math.max(art, ...v.axles.map((a) => Math.abs(a.phi)));
      wet += +v.wheels.some((w) => w.surf.name === 'Water');
      wood += +v.wheels.some((w) => w.surf.name === 'Wood');
      slip = Math.max(slip, Math.abs(v.drivetrain.w[2] - v.drivetrain.w[3]));
      vmax = Math.max(vmax, v.speed);
    }
    if (k >= line.length - 2 || v.pos.y < -4 || v.up.y < 0) break;
  }
  const result = [
    i,
    p.type,
    low ? 'L' : 'H',
    +lock,
    k + '/' + (line.length - 2),
    v.pos.x,
    v.pos.z,
    v.pos.y,
    maxAir / 240,
    art * 57.3,
    wet,
    wood,
    vmax * 3.6,
    slip,
  ].map((x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x));
  m.dispose();
  world.free();
  return result;
}
if (process.argv[1]?.endsWith('/drive.mjs'))
  for (const i of [2, 1, 5, 6, 7, 16, 3, 8, 9, 11, 12, 13]) {
    const a = run(i);
    console.log(...a);
    if (i !== 16) console.log(...run(i, 42, true, true));
  }

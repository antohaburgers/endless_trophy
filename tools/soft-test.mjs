import { deform } from '../src/game/Soil.js';
import { course } from '../src/game/Course.js';
import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure, selectDrive, together } from '../src/game/Setup.js';

import assert from 'node:assert/strict';
await R.init();
const now = () => performance.now();
function test(mode, i = 2, th = 0.35, low = true, lock = false, size = 33, rate = 1, station = null) {
  const P = configure({ size, rate }),
    start = now(),
    world = new R.World({ x: 0, y: -9.81, z: 0 }),
    m = new ChunkManager({
      RAPIER: R,
      world,
      root: new Group(),
      seed: 42,
      originIndex: i,
      course: station === null ? null : course(station),
    });
  world.timestep = 1 / 240;
  const p = m.add(i).plan,
    z = station === null ? (i === 3 ? 8 : 12) : 14,
    x = p.routeAtZ(z),
    gen = now() - start;
  const v = new Vehicle(R, world, P, {
    position: { x, y: p.heightAt(x, z) + 0.15 + P.tire.radius - 0.42, z },
    yaw: 0,
    surfaceAt: (c, q) => m.surfaceAt(c, q),
    substeps: 4,
  });
  v.setFan(mode, JSON.parse(process.env.TUNE || '{"stiff":0.84}'));
  v.arcadeAuto = true;
  v.drivetrain.setSelector('D');
  v.drivetrain.startEngine();
  selectDrive(v, low, together(lock));
  const times = {};
  function watch(o, k) {
    let f = o[k];
    times[k] = 0;
    o[k] = function (...a) {
      let t = now(),
        r = f.apply(this, a);
      times[k] += now() - t;
      return r;
    };
  }
  watch(v, 'castContact');
  watch(v, 'axleSubstep');
  watch(v.drivetrain, 'substep');
  watch(world, 'step');
  let peak = 0,
    df = 0,
    air = 0,
    slip = 0,
    depth = 0,
    wood = 0,
    sum = 0,
    foot = 0,
    drift = 0,
    mud = 0;
  const frames = [];
  for (let j = 0; j < 1680; j++) {
    let t = now(),
      vy = v.vel.y;
    v.step(1 / 240, { throttle: j < 240 ? 0 : th, brake: 0, handbrake: 0, clutch: 0, steer: 0 });
    const tm = now();
    deform(m, v);
    mud += now() - tm;
    world.step();
    v.readBody();
    const ms = now() - t;
    sum += ms;
    frames.push(ms);
    if (j >= 240) {
      peak = Math.max(peak, Math.abs(v.vel.y - vy) * 240);
      for (const w of v.wheels) {
        df = Math.max(df, Math.abs(w.FnAvg - (w.last ?? w.FnAvg)));
        w.last = w.FnAvg;
        air += +(w.FnAvg <= 0);
        slip += w.slipVel;
        depth = Math.max(depth, w.sink || 0);
        wood += +(w.surf.name === 'Wood');
        if (w.FnAvg > 0) {
          foot++;
          drift += Math.abs(w.latOff - (w.lastOffset ?? w.latOff));
          w.lastOffset = w.latOff;
        }
      }
    }
  }
  const result = {
    station,
    mode,
    i,
    th,
    low,
    lock,
    size,
    rate,
    gen,
    dist: z - v.pos.z,
    peak,
    df,
    air: air / 960,
    slip: slip / 5760,
    depth,
    wood,
    drift: (1000 * drift) / foot,
    ms: sum / 1680,
    p95: frames.sort((a, b) => a - b)[1596],
    mud: mud / 1680,
    ...Object.fromEntries(Object.entries(times).map(([k, x]) => [k, x / 1680])),
    heap: process.memoryUsage().heapUsed / 1e6,
  };
  assert.equal(v.queries, 1680 * 4 * (mode === 'Legacy' ? 39 : +mode));
  assert(Number.isFinite(peak) && v.up.y > 0);
  console.log(JSON.stringify(result, (k, v) => (typeof v === 'number' ? +v.toFixed(4) : v)));
  m.dispose();
  world.free();
}
if (process.argv[2] === 'yard') {
  for (const i of [8, 9, 10, 11]) for (const t of [0.25, 1]) test('39', 3, t, true, false, 33, 1, i);
  for (const args of [
    [false, false, 33, 1],
    [true, true, 33, 1],
    [true, false, 37, 1],
    [true, false, 33, 0.8],
    [true, false, 33, 1.25],
  ])
    test('39', 3, 0.25, ...args, 10);
} else
  for (const mode of process.argv.length > 2 ? process.argv.slice(2) : ['Legacy', '9', '21', '39', '63'])
    for (const i of [3, 2, 5]) test(mode, i);

import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { Group, Raycaster, Vector3 } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { naturalPlan } from '../src/game/NaturalWorld.js';
import { validateChunkPlan } from '../src/game/WorldGenerator.js';
import { run } from './drive.mjs';
await R.init();
let seams = 0,
  routes = 0,
  failed = 0;
for (const seed of [42, 2718, 1907]) {
  let prev;
  const sample = naturalPlan(seed, 10);
  for (let i = -5; i < 40; i++) {
    const p = naturalPlan(seed, i);
    if (i === 10) {
      assert.deepEqual(p.field, sample.field);
      assert.deepEqual(p.trees, sample.trees);
    }
    if (prev) assert(Math.abs(prev.routeAtZ(-30) - p.routeAtZ(30)) < 1e-6);
    if (prev)
      for (let x = -150; x <= 150; x += 2.5) {
        assert(Math.abs(prev.heightAt(x, -30) - p.heightAt(x, 30)) < 1e-6);
        seams++;
      }
    const result = validateChunkPlan(p);
    if (!result.ok) failed++;
    routes++;
    prev = p;
  }
}
console.log({ seams, routes, failed });
assert.equal(failed, 0);
for (const natural of [false, true]) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 }),
    root = new Group();
  const m = new ChunkManager({ world, root, RAPIER: R, seed: 2718, travel: true, natural });
  let peak = 0;
  const times = [],
    slices = [];
  for (const index of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 9, 8, 7]) {
    const start = performance.now();
    m.update(index * 60);
    times.push(performance.now() - start);
    assert.equal(root.children.length, 5);
    assert.equal(world.bodies.len(), 5);
    world.step();
    const c = m.chunks.get(index);
    // Dynamic soil may remove faces only from its own rendered chunk.
    assert.notEqual(c.soil.data.indices.buffer, c.soil.data.terrainGeo.index.array.buffer);
    for (const x of natural ? [-145, -55, -25, 0, 25, 55, 145] : [-24, 0, 24]) {
      const hit = world.castRay(
        new R.Ray({ x, y: 100, z: c.centerZ }, { x: 0, y: -1, z: 0 }),
        150,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (col) => m.colliderMap.has(col.handle),
      );
      assert(
        hit && Math.abs(100 - hit.timeOfImpact - c.plan.heightAt(x, 0)) < 0.001,
        JSON.stringify({ natural, index, x, hit: hit?.timeOfImpact, h: c.plan.heightAt(x, 0) }),
      );
    }
    if (natural) {
      // Isolate the shared side terrain mesh from water, trees and rocks.
      const ground = c.group.children.find((o, n) => n > 0 && o.material === m.colors.grass);
      root.updateMatrixWorld(true);
      for (const x of [-149.95, -78.3, 36.1, 149.95]) {
        const origin = new Vector3(x, 100, c.centerZ + 1.23),
          down = new Vector3(0, -1, 0);
        const visual = new Raycaster(origin, down).intersectObject(ground, false)[0];
        const hit = world.castRay(
          new R.Ray(origin, down),
          150,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (col) => m.colliderMap.has(col.handle),
        );
        assert(visual && hit && Math.abs(visual.distance - hit.timeOfImpact) < 0.001);
      }
    }
    peak = Math.max(peak, world.colliders.len());
    const next = index + (index < 10 ? 3 : -3);
    if (!m.chunks.has(next)) {
      let ready;
      do {
        const t = performance.now();
        ready = m.stage(next);
        slices.push(performance.now() - t);
      } while (!ready);
    }
  }
  m.dispose();
  assert.equal(world.colliders.len(), 0);
  world.free();
  const cold = times.shift();
  const median = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log({
    natural,
    cold,
    medianUpdate: median(times),
    medianBakeSlice: median(slices),
    maxBakeSlice: Math.max(...slices),
    peak,
  });
}

for (const index of [0, 4, 8]) {
  const result = run(index, 2718, true, true, {}, 0, false, true);
  assert.equal(result[4], '59/59', 'Vehicle stopped in ' + result[1]);
  console.log('Vehicle completed', result[1], result[4]);
}

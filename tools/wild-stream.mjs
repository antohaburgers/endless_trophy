import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import assert from 'node:assert/strict';
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 }),
  root = new Group();
const m = new ChunkManager({ world, root, RAPIER: R, seed: 2718, travel: true });
let max = 0,
  probes = 0;
const timings = [];
for (let i = 0; i < 81; i++) {
  const index = 40 - Math.abs(40 - i),
    start = performance.now();
  m.update(index * 60);
  timings.push(performance.now() - start);
  assert.equal(root.children.length, 5);
  assert.equal(world.bodies.len(), 5);
  assert.equal(world.colliders.len(), m.colliderMap.size + m.colliderSurface.size);
  max = Math.max(max, world.colliders.len());
  world.step();
  const c = m.chunks.get(index);
  for (const z of [-20, -10, 0, 10, 20]) {
    const x = Math.round(c.plan.routeAtZ(z) * 2) * 0.5;
    const hit = world.castRay(
      new R.Ray({ x, y: 45, z: z + c.centerZ }, { x: 0, y: -1, z: 0 }),
      90,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      (col) => m.colliderMap.has(col.handle),
    );
    assert(hit && Math.abs(45 - hit.timeOfImpact - c.plan.heightAt(x, z)) < 0.001);
    probes++;
  }
}
m.dispose();
assert.equal(world.colliders.len(), 0);
assert.equal(root.children.length, 0);
world.free();
const cold = timings.shift();
timings.sort((a, b) => a - b);
console.log({ cold, median: timings[40], p95: timings[76], max, probes });

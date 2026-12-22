import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { makeChunkPlan, validateChunkPlan } from '../src/game/WorldGenerator.js';
const bad = [];
for (const seed of [1, 7, 42, 123456, 0xffffffff]) {
  for (let i = -30; i < 50; i++) {
    const p = makeChunkPlan(seed, i),
      q = makeChunkPlan(seed, i + 1);
    const v = validateChunkPlan(p);
    if (!v.ok) bad.push([seed, i, p.type, v.errors]);
    assert.deepEqual(p.lines, makeChunkPlan(seed, i).lines);
    for (let x = -25; x <= 25; x++) assert.ok(Math.abs(p.heightAt(x, -30) - q.heightAt(x, 30)) < 1e-5);
    assert.ok(Math.abs(p.routeAtZ(-30) - q.routeAtZ(30)) < 1e-5);
  }
}
console.log('400 plans, rejected', bad.length, bad.slice(0, 8));
await R.init();
const world = new R.World({ x: 0, y: -9.81, z: 0 }),
  root = new Group(),
  m = new ChunkManager({ RAPIER: R, world, root, seed: 42 });
let peak = 0;
for (let i = 0; i <= 80; i++) {
  m.update((i <= 40 ? i : 80 - i) * 60);
  assert.equal(m.chunks.size, 5);
  assert.equal(root.children.length, 5);
  assert.equal(m.colliderMap.size + m.colliderSurface.size, world.colliders.len());
  peak = Math.max(peak, world.colliders.len());
}
m.dispose();
assert.equal(world.colliders.len(), 0);
world.free();
console.log('4800m streaming, peak colliders', peak);
assert.equal(bad.length, 0);

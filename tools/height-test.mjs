import R from '@dimforge/rapier3d-compat';
import { Group } from 'three';
import { ChunkManager } from '../src/game/ChunkManager.js';
await R.init();
let world = new R.World({ x: 0, y: -9.81, z: 0 }),
  m = new ChunkManager({ RAPIER: R, world, root: new Group(), seed: 42 });
m.update(0);
world.step();
let max = 0;
for (const { plan, terrainCollider, centerZ } of m.chunks.values())
  for (let x = -12; x <= 12; x += 0.5)
    for (let z = -19; z < 20; z += 0.5) {
      const t =
        world.castRay(
          new R.Ray({ x: x + 0.0003, y: 10, z: z + centerZ + 0.0003 }, { x: 0, y: -1, z: 0 }),
          20,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (c) => m.colliderMap.has(c.handle),
        )?.timeOfImpact ?? Infinity;
      max = Math.max(max, Math.abs(10 - t - plan.heightAt(x, z)));
    }
console.log('Max terrain error (m)', max);
if (max > 0.002) throw Error('height mismatch');

import { makeChunkPlan } from '../src/game/WorldGenerator.js';
const scenes = {};
for (const [name, i, z] of [
  ['forest', 0, -2],
  ['rock', 2, 1],
  ['water', 7, 7.2],
  ['fork', 8, 10],
  ['mud', 4, 3],
  ['flex', 2, 2],
  ['flip', 0, 0],
]) {
  const seed = 42,
    p = makeChunkPlan(seed, i),
    r = p.rocks[6];
  const Z = name === 'flex' ? r.z + 1.48 : z;
  const x = name === 'flex' ? r.x - 1.58 : p.routeAtZ(Z);
  const position = { x, y: p.heightAt(x, Z) + (name === 'flex' ? 0.32 : name === 'flip' ? 2.3 : 0.09), z: Z };
  scenes[name] = {
    seed,
    version: 1,
    originIndex: i,
    distance: i * 40 - Z,
    position,
    lastSafe: { position: { x: p.routeAtZ(Z), y: p.heightAt(p.routeAtZ(Z), Z) + 0.1, z: Z }, yaw: 0 },
    rotation: name === 'flip' ? [0, 0, 1, 0] : [0, 0, 0, 1],
  };
}
console.log(JSON.stringify(scenes));

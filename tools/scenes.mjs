import { makeChunkPlan } from '../src/game/WorldGenerator.js';
const scenes = {};
for (const [name, i, z] of [
  ['wash', 1, 10],
  ['logs', 2, 6],
  ['mud', 3, 10],
  ['rocks', 5, 12],
  ['river', 6, 13],
  ['snake', 7, 14],
  ['ridge', 8, 6],
  ['down', 9, 9],
  ['fork', 11, 20],
  ['steps', 12, 16],
  ['jump', 16, 12],
]) {
  const seed = 42,
    p = makeChunkPlan(seed, i);
  const x = i === 7 ? 6 : p.routeAtZ(z);
  const position = { x, y: p.heightAt(x, z) + 0.135, z };
  scenes[name] = {
    seed,
    generator: 4,
    version: 1,
    originIndex: i,
    distance: i * 60 - z,
    position,
    yaw: i === 7 ? 1.57 : 0,
    low: i !== 16,
    locked: i === 5,
  };
}
console.log(JSON.stringify(scenes));

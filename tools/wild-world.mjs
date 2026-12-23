import { makeChunkPlan, validateChunkPlan } from '../src/game/WorldGenerator.js';
import assert from 'node:assert/strict';
const count = {},
  levels = [0, 0, 0, 0],
  warnings = {};
let seams = 0,
  streak = 0,
  extreme = 0;
for (let seed = 1; seed <= 100; seed++) {
  let prev = null,
    n = 1;
  for (let i = -5; i < 35; i++) {
    const plan = makeChunkPlan(seed, i, { travel: true });
    const { type, difficulty } = plan;
    count[type] = (count[type] || 0) + 1;
    levels[difficulty]++;
    if (prev) {
      for (let x = -25; x <= 25; x += 0.5) {
        assert(Math.abs(prev.heightAt(x, -30) - plan.heightAt(x, 30)) < 1e-6, [seed, i, x, type]);
        seams++;
      }
      n = type === prev.type ? n + 1 : 1;
      streak = Math.max(n, streak);
    }
    if (difficulty === 3) {
      assert(plan.lines.length >= 2);
      extreme++;
    }
    const test = validateChunkPlan(plan);
    if (!test.ok) {
      const key = type + '/' + test.errors.join(',');
      warnings[key] = (warnings[key] || 0) + 1;
    }
    const again = makeChunkPlan(seed, i, { travel: true });
    assert.deepEqual(plan.lines, again.lines);
    assert.deepEqual(plan.trees, again.trees);
    for (const pool of plan.pools) assert(Number.isFinite(pool.y) && pool.rx > 0 && pool.rz > 0);
    prev = plan;
  }
}
console.log(JSON.stringify({ seams, count, levels, extreme, streak, warnings }, null, 2));

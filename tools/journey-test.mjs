import { run } from './drive.mjs';
import assert from 'node:assert/strict';
for (const [index, seed, low, lock, branch] of [
  [1, 7, true, false],
  [1, 7, true, true],
  [2, 42, true, true],
  [3, 42, true, true, 1],
  [5, 42, false, false],
  [6, 42, false, false],
  [7, 42, true, true],
  [8, 42, false, false],
  [9, 42, false, false],
  [11, 7, false, false],
  [12, 7, false, false],
  [13, 42, false, false],
  [16, 42, false, false],
]) {
  const result = run(index, seed, low, lock, {}, branch);
  console.log(...result);
  const [n, target] = result[4].split('/').map(Number);
  assert.ok(n >= target);
  if (index === 2) assert.ok(result[11] > 0);
  if (index === 6) assert.ok(result[10] > 0);
  if (index === 16) assert.ok(result[8] > 0.1);
  if (index === 7) assert.ok(result[7] > 15);
}

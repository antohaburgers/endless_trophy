import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journeys, resolveMode } from '../src/game/Modes.js';
import { SaveManager } from '../src/game/SaveManager.js';

const records = new Map();
const storage = {
  getItem: key => records.get(key) ?? null,
  setItem: (key, value) => records.set(key, value),
};
const resolve = (query = '', trial = false) => resolveMode(new URLSearchParams(query), trial, storage);
const oldGame = new SaveManager(storage);
oldGame.save({ seed: 76, position: { x: 5 }, generator: 14, progress: 842 });
assert.equal(resolve().id, 'technical');
assert.deepEqual(resolve().saves.load(), oldGame.load());
const keys = new Set();
for (const { id } of journeys) {
  const { saves } = resolve('mode=' + id);
  keys.add(saves.key);
  if (id === 'technical') continue;
  assert.equal(saves.load(), null);
  saves.save({ seed: 17, position: { x: 23 }, id });
}
assert.equal(keys.size, journeys.length);
for (const { id } of journeys.slice(1)) assert.equal(resolve('mode=' + id).saves.load().id, id);
storage.setItem('endless-trophy.mode.v1', 'polar');
assert.equal(resolve().id, 'polar');
assert.equal(resolve('mode=technical').saves.load().progress, 842);
assert.equal(resolve('mode=invalid').id, 'technical');
assert.equal(resolve('world=classic&seed=76').saves.key, 'endless-trophy.test.classic.76');
assert.equal(resolve('obstacle=mud&mode=polar', true).id, 'technical');
assert.equal(resolve('obstacle=mud', true).saves.load(), null);
assert.equal(oldGame.load().seed, 76);

const { assets } = JSON.parse(readFileSync('dist/precache-manifest.json'));
for (const file of ['route-lab.html', 'environment-lab.html', 'engine-sound-lab/index.html']) {
  assert.ok(assets.includes('./' + file));
  assert.match(readFileSync('dist/' + file, 'utf8'), /\?modes=1/);
}
for (const file of ['app', 'engine', 'presets', 'worklet', 'synth'])
  assert.ok(assets.includes('./engine-sound-lab/' + file + '.mjs'));
console.log('OK: original save, independent modes, deep links, trial isolation, lab shells and Worklet');

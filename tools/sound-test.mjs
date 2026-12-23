import assert from 'node:assert/strict';
import { motors } from '../src/game/Motors.js';
import { configure } from '../src/game/Setup.js';
let Processor;
globalThis.AudioWorkletProcessor = class {
  port = {};
};
globalThis.sampleRate = 48000;
globalThis.registerProcessor = (_, C) => (Processor = C);
await import('../src/audio/engine-worklet.js');
for (const engine of Object.values(motors)) {
  const { sound } = configure({ id: 'jimny', parts: { v: 1, engine } }).profile;
  const node = new Processor();
  node.port.onmessage({ data: sound });
  const ch = new Float32Array(128);
  let max = 0;
  for (let i = 0; i < 320; i++) {
    const t = i / 320;
    node.process([], [[ch]], {
      rpm: [engine.idleRpm + (engine.limiterRpm - engine.idleRpm) * t],
      throttle: [t < 0.8 ? 0.8 : 0],
      running: [1],
      load: [t < 0.8 ? 0.74 : 0],
      starter: [0],
    });
    for (const value of ch) max = Math.max(max, Math.abs(value));
  }
  assert(Number.isFinite(max) && max > 0.0001 && max <= 1, engine.name + ' peak ' + max);
  console.log(engine.name, max.toFixed(3));
}

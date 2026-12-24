import assert from "node:assert/strict";
import { Environment, clips, terrain } from "../src/audio/environment.js";
import { readFileSync, statSync } from "node:fs";
const assets = JSON.parse(readFileSync("dist/precache-manifest.json")).assets;
let bytes = 0;
for (const id of clips) {
  const path = "./environment/" + id + ".mp3";
  assert(assets.includes(path));
  bytes += statSync("dist/" + path).size;
}
assert(bytes < 15e6);
const calls = [];
class Probe extends Environment {
  load() {}
  play(key, id, bus, level) {
    if (level > 0) calls.push(id);
  }
}
const ctx = {
  currentTime: 0,
  createGain: () => ({ connect: () => ({ connect() {} }) }),
  createStereoPanner: () => ({}),
};
const e = new Probe(ctx, { mud: 1 });
const w = {
  contact: true,
  i: 0,
  c: 0,
  FnAvg: 3300,
  sink: 0.5,
  slipVel: 0,
  material: "mud",
  hub: { x: 0, y: 0, z: 0 },
};
const v = { speed: 0, R: 0.5, wheels: [w], drivetrain: { w: [0, 0, 0] } };
function tick(scene = { forest: 1 }) {
  calls.length = 0;
  ctx.currentTime += 0.1;
  e.update({}, scene, v);
}
tick();
assert(calls.includes("forest") && !calls.includes("mud"));
w.slipVel = 7;
v.drivetrain.w[2] = 16;
tick();
assert(
  calls.includes("mud") && calls.includes("clods") && calls.includes("suction"),
);
ctx.currentTime += 3;
tick();
assert(!calls.includes("clods") && !calls.includes("suction"));
w.slipVel = v.drivetrain.w[2] = 0;
tick({ water: {}, flow: 2 });
assert(calls.includes("rapids") && !calls.includes("mud"));
v.speed = 5;
for (const id of terrain) {
  w.material = id;
  tick();
  if (id === "wet") assert(calls.includes("mud") && calls.includes("dirt"));
  else assert(calls.includes(id), id);
}
console.log(
  clips.length,
  "clips,",
  bytes,
  "bytes. Surface, spin, idle and river checks passed.",
);

v.wheels = Array.from({ length: 4 }, (_, i) => ({
  ...w,
  i,
  material: "grass",
}));
v.drivetrain.w = [0, 0, 10, 10, 10, 10];
tick();
assert.equal(calls.filter((id) => id === "grass").length, 1);

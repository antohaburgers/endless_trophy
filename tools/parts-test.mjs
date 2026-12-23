import { Vector3, Quaternion } from 'three';
import { configure } from '../src/game/Setup.js';
import { Rope, hitch } from '../src/game/Recovery.js';
import { motors, dyno } from '../src/game/Motors.js';
import { ready, validate } from '../src/game/Parts.js';
import { staticRide } from '../src/vehicle/tuning.js';
import { strict as assert } from 'node:assert';
const base = configure({ id: 'jimny' });
const heavy = configure({ id: 'jimny', parts: { v: 1, engine: motors.kamaz } });
assert.equal(heavy.bodyMass - base.bodyMass, 930 - 83);
assert(heavy.com[2] < base.com[2]);
assert(staticRide(heavy)[0].c > staticRide(base)[0].c);
assert.equal(dyno(motors.v8).nm, 414);
const spec = ready('Jimny Rotary');
Object.assign(spec.parts, {
  low: 7.3,
  layout: 'awd',
  centre: 'lsd',
  track: 1.55,
  offset: -10,
  bump1: 4600,
  diff0: 'lsd',
  diff1: 'locked',
  mass: 33,
  beam0: 72,
  stopScale0: 1.1,
});
const after = configure(validate(JSON.parse(JSON.stringify(spec))));
assert.equal(after.track, 1.57);
assert.equal(after.axles[0].mass, 138);
assert.equal(after.axles[1].bump, 4600);
assert.equal(after.axles[0].stopScale, 1.1);
assert.equal(after.drive.centre, 'viscous');
assert.equal(after.transfer.low, 7.3);
assert.equal(after.axles[0].diff, 'lsd');
assert.equal(after.axles[1].mode, 'locked');
const r = new Rope(),
  impulses = [];
const v = {
  P: base,
  quat: new Quaternion(),
  pos: new Vector3(),
  body: {
    velocityAtPoint: () => new Vector3(),
    applyImpulseAtPoint: (vec, p) => impulses.push([vec.clone(), p.clone()]),
  },
};
const anchor = new Vector3(0, 1, -15);
r.connect(v, 0, anchor);
r.reel = -1;
r.step(v, 1 / 240);
assert.equal(impulses.length, 0);
r.length = 2;
r.reel = 1;
r.step(v, 1 / 240);
assert.equal(r.tension, 50000);
assert(impulses[0][1].equals(hitch(v, 0)));
r.detach();
r.step(v, 1 / 240);
assert.equal(impulses.length, 1);
r.connect(v, 0, new Vector3(0, 1, 66));
assert(!r.anchor);
console.log('Mass, sag, transfer, offset, damper, LSD, slack, overload cap, release under load and range OK');

import assert from 'node:assert/strict';
import { configure } from '../src/game/Setup.js';
import { motors } from '../src/game/Motors.js';
import { driveTelemetry,soundProfile,vehicleEngine } from '../src/audio/vehicle-engine-sound.mjs';

const tests={f6:'Suzuki',m13:'Suzuki',kz:'Toyota',hd:'Toyota',jz:'Toyota',uz:'Toyota','13b':'Mazda','20b':'Mazda',yamz:'YaMZ'};
const variants=[];
for (const id of Object.keys(tests)) {
  const stock=configure({id:'lc',parts:{v:1,engine:motors[id]}});
  const p=soundProfile(stock);
  assert.equal(stock.engine.source,id);
  assert(p.name.includes(tests[id])||id==='f6'||id==='uz', p.name);
  assert.equal(p.liters,motors[id].litres);
  assert.equal(p.cylinders,stock.profile.sound.cyl);
  if(id==='20b'||id==='13b')assert(p.layout.startsWith('R'));
  variants.push(stock);
}
assert.equal(soundProfile(configure({id:'jimny'})).cylinders,3);
assert.equal(soundProfile(configure({id:'hilux'})).cylinders,8);
assert(soundProfile(configure({id:'jimny'})).turbo);
assert(!soundProfile(configure({id:'hilux'})).turbo);
const custom=configure({id:'lc',parts:{v:1,engine:{...motors.m13, voice:'R3', litres:2.15, name:'Custom R3'}}});
assert.deepEqual([soundProfile(custom).layout,soundProfile(custom).liters],['R3',2.15]);
const d={rpm:4500,thr:.85,load:.7,running:true,cranking:false};
assert(driveTelemetry(d,soundProfile(variants[4])).boost>0);
assert.equal(driveTelemetry({...d,boost:.32},soundProfile(variants[4])).boost,.32);
assert.equal(driveTelemetry(d,soundProfile(variants[5])).boost,0);

const param=()=>({setTargetAtTime(v){this.value=v;},cancelScheduledValues(){}});
const nodes=[];
const createNode=(name)=>{ const n={
  name,connections:0,messages:[],
  port:{postMessage(m){n.messages.push(m);}},
  parameters:new Map(['rpm','load','throttle','running','starter','boost'].map(k=>[k,param()])),
  connect(){this.connections++;},disconnect(){this.connections--;},
  addEventListener(_,fn){this.error=fn;}
}; nodes.push(n);return n; };
const ctx={currentTime:0,createGain:()=>({gain:param(),connect(){}}),audioWorklet:{addModule:async()=>{}}};
const warnings=[];
const e=await vehicleEngine(ctx,{}, {labURL:'lab',legacyURL:'legacy',createNode,onFallback:(error,ok)=>warnings.push(ok)});
const lab=nodes.find(n=>n.name==='engine-sound-lab-v1'),legacy=nodes.find(n=>n.name==='engine-v8');
e.tick(variants[4],d,1);e.tick(variants[4],d,1);
assert.equal(lab.messages.length,1);
assert.equal(lab.messages[0].config.name,variants[4].engine.name);
assert.deepEqual([lab.connections,legacy.connections],[1,0]);
assert(lab.parameters.get('boost').value>0);
e.tick(variants[5],{...d,cranking:true},1);
assert.equal(lab.messages.length,2);
assert.equal(legacy.parameters.get('starter').value,1);
assert.equal(legacy.parameters.get('running').value,0);
ctx.currentTime=.3;e.tick(variants[5],d,1);
assert.equal(legacy.connections,0);
lab.error(new Error('processor failure'));e.tick(variants[5],d,1);
assert.equal(e.mode,'legacy');
assert.deepEqual([lab.connections,legacy.connections,legacy.parameters.get('running').value],[0,1,1]);
assert.deepEqual(warnings,[true]);
const e2=await vehicleEngine({...ctx,audioWorklet:{async addModule(url){if(url==='lab')throw Error('load failed');}}},{},{labURL:'lab',legacyURL:'legacy',createNode});
assert.equal(e2.mode,'legacy');
console.log('9 stock engine profiles; default Jimny/Hilux; custom rotary; telemetry and boost estimate; warm starter; runtime and load fallback');

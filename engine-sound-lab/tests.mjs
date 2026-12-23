import assert from 'node:assert/strict';
import {Voice,fireHz,config} from './synth.mjs';
import {PRESETS} from './presets.mjs';
const sr=48000, rpm=2000;
function snapshot(p,throttle,load,rate=sr){
 const v=new Voice(rate,p);v.rpm=rpm;v.thr=throttle;v.load=load;v.boost=p.turbo?.62:0;
 const n=rate*2;let energy=0,diff=0,last=0,peak=0;const data=new Float32Array(n);
 for(let i=0;i<n;i++){
  const y=v.sample(rpm,throttle,load,p.turbo?.62:0);assert(Number.isFinite(y)&&Math.abs(y)<.8);
  data[i]=y;if(i>=rate/2){energy+=y*y;diff+=(y-last)**2;peak=Math.max(peak,Math.abs(y));}last=y;
 }
 assert(Math.abs(v.pulses-2*fireHz(rpm,p.cylinders,p.layout.startsWith("R")))<=1);
 return {rms:Math.sqrt(energy/(n-rate/2)),rough:Math.sqrt(diff/energy),peak,data};
}
const entries=Object.entries(PRESETS);
let prev=[];
for(const [k,p] of entries) {
 const low=snapshot(p,.12,.15), high=snapshot(p,.79,.75);
 assert(high.rms>low.rms*1.12);assert(high.rms>.005);
 const other=snapshot(p,.79,.75,44100);assert(other.rms>.005);
 for(const x of prev){let aa=0,bb=0,ab=0;for(let n=sr/2;n<high.data.length;n++){aa+=x[n]**2;bb+=high.data[n]**2;ab+=x[n]*high.data[n];}assert(Math.abs(ab/Math.sqrt(aa*bb))<.97);}
 prev.push(high.data);
 console.log(k,Math.round(fireHz(rpm,p.cylinders,p.layout.startsWith('R'))) + ' Hz',high.rms.toFixed(4),high.rough.toFixed(3),high.peak.toFixed(3));
}
const cfg=config({...PRESETS.f6a,intervals:[1,2,1],order:[3,2,1]});
assert.deepEqual(cfg.events.map(e=>e.phase),[0,.25,.75]);
assert.deepEqual(cfg.events.map(e=>e.cylinder),[3,2,1]);
console.log(entries.length+' engines; finite/headroom/load/pulse counts at 44.1 and 48 kHz; waveform contrast; configurable ignition');

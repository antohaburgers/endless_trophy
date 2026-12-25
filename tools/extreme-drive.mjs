import R from '@dimforge/rapier3d-compat';
import {Group} from 'three';
import {Vehicle} from '../src/vehicle/SoftVehicle.js';
import {configure,selectDrive,together} from '../src/game/Setup.js';
import {ChunkManager} from '../src/game/ChunkManager.js';
import {deform} from '../src/game/Soil.js';
import {current} from '../src/game/Current.js';
import assert from 'node:assert/strict';
await R.init();
const h=1/240;
function drive(id,seed,type,grade,pedal,offset=0,low=true,locked=true,psi=20){
 let rng=71;
 Math.random=()=> (rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296;
 const world=new R.World({x:0,y:-9.81,z:0});world.timestep=h;
 const m=new ChunkManager({world,RAPIER:R,root:new Group(),seed,technicalPlus:true,trial:{type,grade}});
 m.add(0);
 const p=configure({id}),plan=m.chunks.get(0).plan,z=22,x=plan.routeAtZ(z)+offset;
 const v=new Vehicle(R,world,p,{position:{x,y:plan.heightAt(x,z)+p.lift+p.tire.radius-.24,z},substeps:4,surfaceAt:(c,q)=>m.surfaceAt(c,q)});
 v.setFan('39',{psi});v.arcadeAuto=false;v.drivetrain.setSelector('D');v.drivetrain.startEngine();
 assert(selectDrive(v,low,together(locked)));
 let sink=0,drag=0,slip=0,minUp=1,i=0;
 for(;i<2880&&v.pos.z>-24&&v.pos.z<26;i++){
  v.step(h,{throttle:i<360?0:pedal,brake:+(i<360),clutch:0,handbrake:0,steer:0});
  current(m,v,h);deform(m,v);world.step();v.readBody();
  assert([...v.pos,...v.drivetrain.w,v.soilDrag].every(Number.isFinite));
  minUp=Math.min(minUp,v.up.y);drag=Math.max(drag,Math.abs(v.soilDrag));
  for(const w of v.wheels){sink=Math.max(sink,w.sink||0);slip+=w.slipVel*h/4;}
 }
 assert(z-v.pos.z>0,'failed to launch');
 if(type==='mud'&&offset===0)assert(sink>0&&drag>0);
 const result=[id,seed,type,grade+1,pedal,offset,low,locked,psi,z-v.pos.z,i*h,sink,drag,slip,minUp];
 console.log(result.map(n=>typeof n==='number'?+n.toFixed(3):n).join(' '));
 m.dispose();world.free();
 return result;
}
for(const id of ['jimny','lc','hilux']){
 for(const pedal of [.56,1])drive(id,76,'mud',3,pedal);
 drive(id,76,'mud',3,.56,2.4);
 drive(id,42,'bog',2,.65);
}
for(const psi of [12,32])drive('lc',76,'mud',3,.56,0,true,true,psi);
for(const low of [false,true])for(const locked of [false,true])drive('lc',4,'wash',3,.65,0,low,locked);
for(const pedal of [.5,1])drive('lc',42,'bog',3,pedal,0,false,false);

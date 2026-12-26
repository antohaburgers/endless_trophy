import R from '@dimforge/rapier3d-compat';
import {Group} from 'three';
import {Vehicle} from '../src/vehicle/SoftVehicle.js';
import {configure,selectDrive,together} from '../src/game/Setup.js';
import {ChunkManager} from '../src/game/ChunkManager.js';
import {snowStep} from '../src/game/SnowTracks.js';
import {deform} from '../src/game/Soil.js';
import assert from 'node:assert/strict';
await R.init();
const h=1/240, seed=76;
function drive(id,offset,psi,packed,storm=0) {
  const world=new R.World({x:0,y:-9.81,z:0});world.timestep=h;
  const m=new ChunkManager({world,RAPIER:R,root:new Group(),seed,technicalPlus:true,winter:true});
  const chunk=m.add(0),plan=chunk.plan;
  m.storm=storm;
  if(packed)chunk.tracks.cells.fill(255);
  const p=configure({id}),z=12,x=plan.routeAtZ(z)+offset;
  const v=new Vehicle(R,world,p,{position:{x,y:plan.heightAt(x,z)+p.lift+p.tire.radius-.24,z},substeps:4,surfaceAt:(c,q)=>m.surfaceAt(c,q)});
  v.setFan('39',{psi});v.arcadeAuto=false;v.drivetrain.setSelector('D');v.drivetrain.startEngine();
  assert(selectDrive(v,true,together(true)));
  let drag=0,minUp=1,i=0,work=0,depth=0;
  for(;i<2400 && v.pos.z>-25;i++){
    v.step(h,{throttle:i<360?0:.65,brake:+(i<360),clutch:0,handbrake:0,steer:0});
    deform(m,v);snowStep(m,v,h);world.step();v.readBody();
    assert([...v.pos,...v.drivetrain.w,v.snowDrag].every(Number.isFinite));
    minUp=Math.min(minUp,v.up.y);drag=Math.max(drag,Math.abs(v.snowDrag));
    work+=Math.abs(v.speed*v.snowDrag*h);
    for(const w of v.wheels)depth=Math.max(depth,w.snowDepth||0);
  }
  assert(z-v.pos.z>0 && drag>0 && minUp>.5);
  assert(chunk.tracks.cells.some(Boolean));
  const result=[id,offset,psi,packed,storm,z-v.pos.z,i*h,depth,drag,work,minUp];
  console.log(result.map(n=>typeof n==='number'?+n.toFixed(3):n).join(' '));
  m.dispose();world.free();
  return work;
}
console.log('car offset psi prepacked storm distance seconds depth maxDrag work minUp');
for(const id of ['jimny','lc','hilux']){
  const fresh=drive(id,0,20,false);
  assert(drive(id,0,20,true)<fresh);
  drive(id,2,20,false);
}
drive('lc',0,12,false);
drive('lc',0,32,false);
drive('lc',0,20,false,1);

import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ChunkManager } from '../src/game/ChunkManager.js';
import { classicLandscape, classicPlusPlan } from '../src/game/ClassicPlus.js';
import { CLASSIC_GENERATOR, moveToClassic } from '../src/game/ClassicSave.js';
import { Vehicle } from '../src/vehicle/Vehicle.js';
import { configure } from '../src/game/Setup.js';
import { current } from '../src/game/Current.js';

for(const seed of [0,4,42,76,485532801,3467678386,4294967295]){
 const land=classicLandscape(seed);
 const kinds=new Set();
 for(let index=-17;index<49;index++){
  const a=classicPlusPlan(seed,index,land), b=classicPlusPlan(seed,index+1,land);
  assert.ok(Math.abs(a.routeAtZ(-30)-b.routeAtZ(30))<1e-10);
  for(const x of [-25,-12,0,9,25])assert.ok(Math.abs(a.heightAt(x,-30)-b.heightAt(x,30))<1e-10);
  for(let z=29;z>-29;z-=2){
    const x=a.routeAtZ(z), y=a.heightAt(x,z);
    assert.ok(Math.abs(x)<10&&Number.isFinite(y));
    const dx=a.routeAtZ(z-4);
    assert.ok(Math.abs(y-a.heightAt(dx,z-4))/4<.28);
  }
  if(a.type==='river'){
   const f=a.pools[0];assert.ok(f && f.rz*2<9);
   assert.ok(f.y-a.heightAt(f.x,f.z)<.40);
   assert.equal(a.surface(f.x,f.z,a.heightAt(f.x,f.z)),'water');
   assert.ok(!a.riverAt(-24,f.z)&&!a.riverAt(24,f.z));
  }
  if(index>=0&&index<16)kinds.add(a.label);
 }
 assert.equal(kinds.size,13); // 11 distinct challenges plus forest and glade.
}
const stored=new Map(),storage={getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)};
const old={seed:76,generator:11,distance:1267,progress:1300,config:{id:'jimny'},stats:{done:[3,17],metres:1600,rivers:2},flags:[9,17],soil:[[21,[[11,.2]]]],position:{x:140,y:3,z:-2},rotation:[0,0,1,0],low:true};
const moved=moveToClassic(old,storage);
assert.deepEqual(JSON.parse(stored.values().next().value),old);
assert.equal(moved.seed,76);assert.equal(moved.config.id,'jimny');assert.equal(moved.progress,1300);
assert.equal(moved.stats.previousSections,2);assert.equal(moved.stats.metres,1600);assert.equal(moved.low,true);
assert.equal(moved.distance,1236);assert.deepEqual(moved.soil,[]);assert.equal(moved.rotation,null);
assert.equal(moveToClassic({...moved,generator:CLASSIC_GENERATOR},storage).distance,moved.distance);

await RAPIER.init();
const world=new RAPIER.World({x:0,y:-9.81,z:0}), root=new THREE.Group(), seed=76;
const manager=new ChunkManager({THREE,RAPIER,world,root,seed,originIndex:6,classicPlus:true});
assert.equal(manager.halfWidth,25);
manager.update(6*60);
world.step();
const ford=manager.chunks.get(6), pool=ford.plan.pools[0], z=ford.centerZ+pool.z;
const ground=ford.plan.heightAt(pool.x,pool.z);
const hit=world.castRay(new RAPIER.Ray({x:pool.x,y:ground+2,z},{x:0,y:-1,z:0}),4,true);
assert.ok(hit && Math.abs(hit.timeOfImpact-2)<.06);
assert.equal(manager.surfaceAt(hit.collider,{x:pool.x,y:ground,z}).name,'Water');
const v=new Vehicle(RAPIER,world,configure({id:'lc'}),{position:{x:pool.x,y:ground+.14,z},surfaceAt:(col,p)=>manager.surfaceAt(col,p)});
v.readBody();current(manager,v,1/240);
assert.equal(v.waterY,pool.y);
const before=manager.chunks.get(6).plan.heightAt(0,0);
manager.rebase(8);assert.equal(manager.chunks.get(6).plan.heightAt(0,0),before);
manager.dispose();assert.equal(root.children.length,0);world.free();
console.log('Classic+: streaming, seams, 50m bounds, save migration, Rapier ford and tyre material verified.');

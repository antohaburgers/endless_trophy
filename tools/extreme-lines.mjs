// Necessary geometric clearance, not a guarantee of mobility or steering.
import assert from 'node:assert/strict';
import { technicalLandscape } from '../src/game/TechnicalTerrain.js';
import {randomInt} from 'node:crypto';
const seeds=[42,76,7981,randomInt(2**32),randomInt(2**32)];
let stages=0,anchors=0;
for(const seed of seeds){
 const land=technicalLandscape(seed);
 for(const s of land.timeline.range(0,2400)){
  const d=land.detail(s);
  if(s.difficulty>=2){
   assert(d.trees.some(t=>t.z>=s.end-6&&Math.abs(t.x-land.mainAt(s,t.z))<7));
   anchors++;
  }
  const height=(x,z)=>land.height(s,x,z,land.near(x,z,s));
  let prev=new Map();
  for(let z=s.start;z<=s.end;z++){
   const row=new Map(),center=land.mainAt(s,z);
   for(let i=Math.ceil(center-9);i<=center+9;i++){
    if(Math.abs(i-center)>3&&(z===s.start||z===s.end))continue;
    if(d.trees.some(t=>Math.hypot(i-t.x,z-t.z)<1.15+t.radius))continue;
    if(d.rocks.some(t=>t.radius*(1-t.sunk)>.26&&Math.hypot(i-t.x,z-t.z)<1+t.radius))continue;
    const a=height(i-.92,z),b=height(i+.92,z);
    if(Math.abs(a-b)>1.05)continue;
    if(z===s.start||[i,i-1,i+1].some(k=>{
     const p=prev.get(k);
     return p&&Math.max(Math.abs(p[0]-a),Math.abs(p[1]-b))<.72*Math.hypot(1,i-k);
    }))row.set(i,[a,b]);
   }
   assert(row.size,`No candidate line at ${seed} / ${s.type} / ${z}`);
   prev=row;
  }
  stages++;
 }
}
console.log({seeds,stages,anchors});

import assert from 'node:assert/strict';
import {technicalPlan,technicalLandscape} from '../src/game/TechnicalTerrain.js';
import {bakeTerrain} from '../src/game/TerrainBake.js';
import {attachBasins} from '../src/game/Basin.js';
import {randomInt} from 'node:crypto';
const seeds=[42,76,7981,...Array.from({length:3},()=>randomInt(2**32))];
let faces=0,wetSeams=0,worst=0;
const profiles=new Set();
for(const seed of seeds){
 const land=technicalLandscape(seed);
 let prev;
 for(let index=-2;index<18;index++){
  const p=technicalPlan(seed,index,land),gen=bakeTerrain(p);
  let result; do{result=gen.next();}while(!result.done);
  const {vertices,basins,wet,profiles:ids,wings}=result.value;
  assert(vertices.every(Number.isFinite)&&wings.pos.every(Number.isFinite));
  for(let k=0;k<ids.length;k++)if(wet[k])profiles.add(ids[k]);
  if(basins){
   attachBasins(p,vertices,basins);
   const v=basins.points;
   for(let j=0;j<v.length;j+=9){
    assert(v[j+1]===v[j+4]&&v[j+4]===v[j+7]);
    const x=(v[j]+v[j+3]+v[j+6])/3,z=(v[j+2]+v[j+5]+v[j+8])/3;
    const w=p.technicalWaterAt(x,z);
    const area=Math.abs((v[j+3]-v[j])*(v[j+8]-v[j+2])-(v[j+6]-v[j])*(v[j+5]-v[j+2]));
    if(area>1e-6)assert(w&&w.depth>0&&w.level===v[j+1],JSON.stringify({seed,index,x,z,w}));
    faces++;
   }
  }
  for(let i=0;i<101;i++){
   const k=i*121;
   if(prev){
    assert.equal(prev.vertices[3*(k+120)+1],vertices[3*k+1],JSON.stringify({seed,index,i,prev:prev.p.heightAt(i*.5-25,-30),next:p.heightAt(i*.5-25,30),wet:!!basins,prior:prev.p.technicalWet}));
    const x=i*.5-25;
    const a=prev.p.technicalWaterAt(x,-30),b=p.technicalWaterAt(x,30);
    assert.equal(a?.level,b?.level);
    if(a)wetSeams++;
   }
   for(let j=0;j<120;j++){
    const a=3*(k+j)+1;
    worst=Math.max(worst,Math.abs(vertices[a]-vertices[a+3]));
   }
  }
  prev={p,vertices};
 }
}
console.log({seeds,faces,wetSeams,worst,profiles});
assert.equal(profiles.size,6);assert(faces>1000&&wetSeams>0);

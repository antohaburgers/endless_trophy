import assert from 'node:assert/strict';
import {technicalPlan,technicalLandscape} from '../src/game/TechnicalTerrain.js';
import {bakeTerrain} from '../src/game/TerrainBake.js';
import {SnowTracks} from '../src/game/SnowTracks.js';
import {MeshStandardMaterial} from 'three';
import {weather, snowCover} from '../src/game/Winter.js';
const bake=plan=>{
  const gen=bakeTerrain(plan);
  let result;
  do{result=gen.next();}while(!result.done);
  return result.value;
};
let count=0, deepest=0, forks=0;
for(const seed of [0,76,7981,4294967295]){
  const land=technicalLandscape(seed,null,true);
  let prev;
  for(let i=-1;i<=21;i++){
    const plan=technicalPlan(seed,i,land),data=bake(plan);
    assert(data.vertices.every(Number.isFinite));
    assert(data.colors.every(Number.isFinite));
    for(let k=0;k<data.snow.length;k++){
      const cm=data.snow[k];
      assert(cm>=-1 && cm<=75);
      if(data.wet[k])assert.equal(cm,0);
      deepest=Math.max(cm,deepest);
    }
    if(prev)for(let x=0;x<=100;x++){
      const k=x*121;
      assert.equal(data.snow[k],prev.snow[k+120]);
      assert.equal(data.vertices[3*k+1],prev.vertices[3*(k+120)+1]);
    }
    prev=data;count++;
  }
  assert.equal(land.timeline.at(6).difficulty,0);
  assert.equal(land.timeline.chapter(0)[1].type,'drift');
  assert.equal(land.timeline.chapter(0)[2].type,'glaze');
  for(const s of land.timeline.range(0,12000)){
    if(s.type!=='glaze')continue;
    const t=(s.start+s.end)/2;
    assert.equal(snowCover(land.near(land.mainAt(s,t),t),t),-1);
    assert(snowCover(land.near(land.alternateAt(s,t),t),t)>0);
    forks++;
  }
}
const material=new MeshStandardMaterial();
const a=new SnowTracks(material,{}),b=new SnowTracks(material,{});
assert.equal(a.stamp(.2,0,.26,0,-1),0);
b.restore(JSON.parse(JSON.stringify(a.snapshot())));
assert.deepEqual(a.cells,b.cells);
assert(b.stamp(.2,0,.26,0,-1)>0);
assert(weather(19,123,76).night>.99);
assert(weather(127,123,76).night<.01);
const storms=Array.from({length:200},(_,i)=>weather(i,550,76).storm);
assert(Math.min(...storms)===0 && Math.max(...storms)>.999 && Math.max(...storms)<=1);
let payload;
globalThis.self={postMessage(data,transfer){payload=structuredClone(data,{transfer});}};
await import('../src/game/biomes/worker.js');
for(const winter of [true,false,true]){
  self.onmessage({data:{seed:76,index:1,technicalPlus:true,winter}});
  const direct=bake(technicalPlan(76,1,technicalLandscape(76,null,winter)));
  assert.deepEqual(payload.vertices,direct.vertices);
  assert.deepEqual(payload.snow,direct.snow);
}
delete globalThis.self;
console.log({count,deepest,forks});
a.dispose();b.dispose();material.dispose();

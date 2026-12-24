import assert from 'node:assert/strict';
import { routeChapter,technicalTimeline,ROUTE_METRES } from '../src/game/TechnicalRoute.js';
import { technicalLandscape,technicalPlan } from '../src/game/TechnicalTerrain.js';
const rad=180/Math.PI;
const seeds=[0,1,4,42,76,7981,485532801,2762957117,3467678386,4294967295];
const results=[];
for(const seed of seeds){
 const world=technicalLandscape(seed), seq=world.timeline.range(0,10000), metres=[0,0,0,0], types={};
 const kmKinds=Array.from({length:10},(_,i)=>new Set(world.timeline.range(i*1000,(i+1)*1000).filter(s=>s.difficulty>0).map(s=>s.type)).size);
 let minSnakeRadius=Infinity;
 let calm=0,combined=0,branches=0,raises=0,long=0,cross=0,issues=0,gap=0,prevEnd=null,breaks=0,worst=null;
 for(const s of seq){
  const ds=Math.min(10000,s.end)-s.start;
  metres[s.difficulty]+=ds; types[s.type]=(types[s.type]||0)+1;
  if(s.difficulty===0)calm=Math.max(calm,ds);
  if(s.difficulty>=2){if(prevEnd!==null)gap=Math.max(gap,s.start-prevEnd);prevEnd=s.end;}
  combined+=s.difficulty===3;branches+=s.fork;raises+=s.type==='snake';
  if(s!==seq[0]&&world.timeline.at(s.start-1).end!==s.start)breaks++;
 }
 for(let z=1;z<9999;z+=2){
  const s=world.timeline.at(z), x=world.mainAt(s,z);
  const a=world.timeline.at(z-1),b=world.timeline.at(z+1);
  const y=(x,z)=>{const near=world.near(x,z);return world.height(near.stage,x,z,near);};
  const xx=world.mainAt(a,z-1),zz=world.mainAt(b,z+1);
  if(s.type==='snake'&&s===a&&s===b){const dx=(zz-xx)/2,dd=zz-2*x+xx;if(Math.abs(dd)>1e-8)minSnakeRadius=Math.min(minSnakeRadius,(1+dx*dx)**1.5/Math.abs(dd));}
  const rise=Math.atan2(Math.abs(y(zz,z+1)-y(xx,z-1)),Math.hypot(2,zz-xx))*rad;
  const roll=Math.atan2(Math.abs(y(x+.88,z)-y(x-.88,z)),1.76)*rad;
  if(rise>long)worst={z,type:s.type,rise};
  long=Math.max(long,rise);cross=Math.max(cross,roll);
  if(!Number.isFinite(x+long+cross)||Math.abs(x)>19)breaks++;
  if(rise>32||roll>34){
   const alt=s.fork?world.alternateAt(s,z):x+1.6*s.sign;
   const safeSide=Math.atan2(Math.abs(y(alt+.88,z)-y(alt-.88,z)),1.76)*rad;
   const riseAlt=Math.atan2(Math.abs(y(alt,z+2)-y(alt,z-2)),4)*rad;
   if(safeSide>32 || riseAlt>32)issues++;
  }
 }
 for(const i of [-7,-1,0,5,14,66,167]){
  const a=technicalPlan(seed,i,world),b=technicalPlan(seed,i+1,world);
  for(const x of [-25,-7,0,8,25])assert.ok(Math.abs(a.heightAt(x,-30)-b.heightAt(x,30))<1e-8);
  assert.equal(a.routeAtZ(-30),b.routeAtZ(30));
  assert.ok(a.rocks.length+a.trees.length+a.logs.length<68);
 }
 for(let i=-1;i<34;i++){
  const group=routeChapter(seed,i), m=[0,0,0,0];
  for(const s of group)m[s.difficulty]+=s.metres;
  assert.deepEqual(m,ROUTE_METRES);assert.deepEqual(world.timeline.chapter(i),group);
 }
 assert.equal(breaks,0); assert.ok(calm<=40 && gap<=80);
 assert.ok(combined>=20 && combined<=40 && branches>=20 && branches<=40 && raises>=10 && raises<=20);
 assert.ok(Math.min(...kmKinds)>=6 && issues===0 && long<=32 && cross<=32);
 results.push({seed,metres,calm,gap,combined,branches,serpentines:raises,minTypesPerKm:Math.min(...kmKinds),minSnakeRadius:+minSnakeRadius.toFixed(1),long:+long.toFixed(1),cross:+cross.toFixed(1),issues,breaks,worst,types});
}
console.log(JSON.stringify(results,null,2));

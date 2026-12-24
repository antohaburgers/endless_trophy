import { technicalTimeline } from './TechnicalRoute.js';
import { bakeGeography, geography } from './biomes/geography.js';
import { makeSimplex2D,mulberry32 } from '../world/noise.js';
const TAU=Math.PI*2;
const clip=(x,l,h)=>Math.max(l,Math.min(h,x));
const smooth=(a,b,x)=>{const u=clip((x-a)/(b-a),0,1);return u*u*(3-2*u);};
const bell=x=>Math.exp(-x*x);
const MAIN=Object.freeze({
 forest:[],meadow:[],berm:['hill'],mud:['mud'],ruts:['ruts'],bog:['bog'],bank:['bank'],
 rock:['rock'],wash:['wash'],logs:['logs'],snake:['snake','steps'],ford:['ford','wash'],
 mire:['hill','mud','ruts'],timber:['ruts','logs','puddles'],ravine:['bank','wash'],
 crag:['hill','rock','wash'],peat:['bog','logs'],ladder:['steps','mud'],maze:['maze','logs','rock'],
 shoulder:['bank','wash'],cascade:['puddles','mud'],riverbed:['rock','wash','puddles']
});
const ALT={ford:['wash'],mire:['rock'],timber:['bank'],ravine:['wash'],crag:['hill'],peat:['rock'],
 ladder:['ruts'],maze:['mud'],shoulder:['logs'],cascade:['ruts'],riverbed:['bank']};
const TYPES={forest:'forest',meadow:'field',ruts:'haul',bog:'bog',bank:'bank',rock:'rocky',wash:'scour',logs:'logs',snake:'stairs',ford:'river',peat:'bog',cascade:'pond',timber:'haul',ladder:'mud'};
function qOf(e,x,z){
 const a=x-e.x,b=z-e.z;
 return Math.hypot((a*e.cos+b*e.sin)/e.rx,(-a*e.sin+b*e.cos)/e.rz);
}
export function technicalLandscape(seed){
 const timeline=technicalTimeline(seed), n=makeSimplex2D(seed^0x5926d), donor=new Map(), details=new WeakMap();
 const phase=mulberry32(seed^99)()*300;
 const center=z=>4.8*n(z/172,phase)+2.2*n(z/61,phase+19);
 const datum=z=>4.2+1.6*n(z/141,phase+42)+1.15*Math.sin(z/46+phase)+.61*n(z/22,phase+51);
 const elevation=(s,recipe,z)=>{
  if(!recipe.includes('hill')&&!recipe.includes('snake'))return 0;
  const u=clip((z-s.start)/s.metres,0,1),snake=recipe.includes('snake');
  const run=s.metres*(snake?.39:.36), height=Math.tan((snake?13+s.variant:8+s.variant*1.25)*Math.PI/180)*run*.52;
  return (snake?s.sign:1)*height*(smooth(.09,.53,u)-smooth(.64,.95,u));
 };
 const widthFor=d=>d===3?2.45:2.2;
 const has=(recipe,k)=>recipe.includes(k);
 const nearDonor=(x,z)=>{
  const i=Math.floor(z/60);
  if(!donor.has(i)){donor.set(i,geography(bakeGeography(seed,i)));if(donor.size>9)donor.delete(donor.keys().next().value);}
  return donor.get(i)(x,30-z+i*60);
 };
 function mainAt(s,z){
  const u=clip((z-s.start)/s.metres,0,1),gate=Math.sin(Math.PI*u)**2;
  const base=center(z);
  if(s.type==='snake'){
   // Amplitude scales with the wavelength: high turn count cannot make a hairpin too tight.
   const amp=Math.min(5.2,.013*(s.metres/s.turns)**2);
   return base+s.sign*amp*gate*Math.sin(Math.PI*s.turns*u);
  }
  if(s.type==='maze'||s.type==='riverbed')return base+s.sign*1.9*gate*Math.sin(3*Math.PI*u);
  return base+s.sign*.95*gate*Math.sin(s.phase+2*Math.PI*u);
 }
 const alternateAt=(s,z)=>mainAt(s,z)+s.sign*9.5*Math.sin(Math.PI*clip((z-s.start)/s.metres,0,1))**2;
 function detail(s){
  if(details.has(s))return details.get(s);
  const rand=mulberry32(seed^Math.imul(Math.floor(s.start),1812433253)^0x78a45), between=(a,b)=>a+(b-a)*rand();
  const recipe=MAIN[s.type], alternate=ALT[s.type]||[], mid=(s.start+s.end)/2;
  const pools=[], rocks=[],logs=[], trees=[];
  const shape=(key,z,x,rx,rz,depth,rot=0,level=datum(z)-.055)=>({key,x,z,rx,rz,depth,level,cos:Math.cos(rot),sin:Math.sin(rot)});
  if(has(recipe,'bog')){
   const count=2+Math.floor(rand()*4), level=datum(mid)-.085, span=Math.min(s.metres-7,54);
   for(let i=0;i<count;i++){
    const z=mid+(i/(count-1)-.5)*span*.63, x=mainAt(s,z)+between(-2.2,2.2);
    pools.push(shape('bog',z,x,between(2.5,5.8),span/count*between(.85,1.3),between(.22,.40),between(-.23,.23),level));
   }
  }
  if(has(recipe,'ford')){
   const width=Math.min(29,s.metres-10), z=mid+between(-1.3,1.3);
   pools.push(shape('ford',z,mainAt(s,z),between(5.1,7.2),width/2,between(.22,.37),between(-.20,.20)));
   if(s.fork)pools.push(shape('ford',z,alternateAt(s,z),between(2.4,3.8),width*.43,between(.10,.18),0,pools[0].level));
  }
  if(has(recipe,'puddles')||has(recipe,'ruts')||has(recipe,'mud')&&s.variant%3===1){
   const count=has(recipe,'puddles')?3+s.variant%2:2+s.variant%3;
   for(let i=0;i<count;i++){
    const z=s.start+s.metres*(.22+i*.55/Math.max(1,count-1)), x=mainAt(s,z)+(i%2?.94:-.94);
    pools.push(shape('puddle',z,x,between(.68,1.6),between(1.7,3.8),between(.10,.24),between(-.24,.24),datum(z)+elevation(s,recipe,z)-.075));
   }
  }
  const stationRock=(z,x,r,sunk=.24)=>rocks.push({z,x,radius:r,sunk});
  function placeOn(base,list,easy){
   if(has(list,'rock')){
    const count=Math.floor(clip(s.metres/2.5,8,18));
    for(let i=0;i<count;i++){
     const z=s.start+s.metres*(.16+.68*(i+.35)/count)+between(-.45,.45);
     const side=i%4<2?1:-1, x=base(s,z)+side*between(1.35,2.55);
     stationRock(z,x,between(.18,easy?.38:.62),between(.13,.45));
     if(i%3===1)stationRock(z+between(.7,1.1),base(s,z)+side*.85,between(.14,.28));
    }
   }
   if(has(list,'logs')){
    const count=3+s.variant%4;
    for(let i=0;i<count;i++){
     const z=s.start+s.metres*(.24+.52*i/(count-1)), side=i%2?1:-1;
     logs.push({x:base(s,z)+side*between(1.06,1.47),z,r:between(.095,.21),angle:i%3===0?0:side*between(.3,.72),length:between(1.6,2.68),sink:i%3===2?.07:.025});
     if(s.variant%3===0&&i===1)logs.push({x:base(s,z)+side*1.74,z:z+.36,r:.115,angle:-side*.52,length:1.75,sink:.055});
    }
   }
   if(has(list,'maze'))for(let i=0;i<6;i++){
    const z=s.start+s.metres*(.2+i*.12),side=i%2?-1:1;
    trees.push({x:base(s,z)+side*2.7,z,radius:.24,height:6.4});
   }
  }
  placeOn(mainAt,recipe,false);
  if(s.fork){
   placeOn(alternateAt,alternate,true);
   for(let i=0;i<4;i++){const z=s.start+s.metres*(.38+i*.08);trees.push({x:(mainAt(s,z)+alternateAt(s,z))*.5,z,radius:.21,height:5.7+i*.42});}
  }
  const d={recipe,alternate,pools,rocks,logs,trees,mix:between(.8,1.14),flow:s.sign*between(.35,1.24)};
  details.set(s,d);return d;
 }
 function terrainNear(x,z,s=timeline.at(z)){
  const a=mainAt(s,z), b=alternateAt(s,z), dx=x-a, ex=x-b;
  const branch=+!!(s.fork&&Math.abs(a-b)>1&&Math.abs(ex)<Math.abs(dx)), signed=branch?ex:dx;
  return {d:Math.abs(signed),dx:signed,b:branch,w:branch?2.05:widthFor(s.difficulty),stage:s};
 }
 function stageTerrain(s,x,z,hit){
  const d=detail(s), u=clip((z-s.start)/s.metres,0,1), a=z-(s.start+s.end)/2;
  const edge=smooth(2,7,z-s.start)*smooth(2,7,s.end-z);
  const lane=1-smooth(2.1,6.2,hit.d), recipe=hit.b?d.alternate:d.recipe, mix=d.mix;
  const contains=k=>has(recipe,k);
  const outer=smooth(4,11,hit.d);
  let y=datum(z)+(outer?outer*(1.55*n(x/21,z/44)+.42*n(x/9,z/16)+1.5*Math.tanh((nearDonor(x,z)-8)/7)):0)+
    .56*smooth(14,25,Math.abs(x))+.051*n(x/3,z/4);
  y+=elevation(s,recipe,z)*lane;
  if(contains('steps')){
    const v=(z-s.start-7+hit.dx*.26)/4.4, k=Math.floor(v),t=v-k;
    const step=k%2===0?smooth(.14,.65,t):1-smooth(.16,.68,t);
    y+=edge*lane*step*(.11+.016*s.variant);
  }
  if(contains('bank')){
    const camber=(s.difficulty===1?6+s.variant*.94:s.difficulty===2?12+s.variant*1.1:20+s.variant*.92);
    const safeFade=1-smooth(1.35,4.55,Math.abs(hit.dx-s.sign*1.14));
    y+=s.sign*Math.tan(camber*Math.PI/180)*clip(hit.dx,-4.8,4.8)*edge*(hit.b?.61:1)*(.35+.65*safeFade);
  }
  if(contains('ruts')){
    const shoulder= .82+.21*Math.sin(z*.14+s.phase), pulse=.26+.74*smooth(.16,.52,.5+.5*n(z/8,s.phase));
    const asymmetric=(hit.dx<0?1:.60+.20*Math.sin(z*.37));
    y+=edge*pulse*mix*(.2*bell(hit.dx/.48)-asymmetric*.34*bell((Math.abs(hit.dx)-shoulder)/.45));
  }
  if(contains('wash')|| contains('ford')){
    const pinch=contains('ford')?.55:1, wave=.18+ .12*mix;
    y-=pinch*edge*lane*wave*(bell((a+7-.63*hit.dx)/1.55)+.85*bell((a-5+.58*hit.dx)/1.9));
    if(contains('wash'))y-=edge*lane*.16*bell((a-1)/2.6)*bell((hit.dx+s.sign*.97)/.52);
  }
  if(contains('rock'))y+=edge*lane*(.10*n(x*1.2,z*.61)+.085*Math.sin(z*1.19+hit.dx*.67));
  if(contains('mud'))y-=edge*lane*(.12+.05*n(x*.55,z*.33))*bell(a/(s.metres*.44));
  if(s.type==='shoulder'&&!hit.b)y-=edge*.26*smooth(.3,1.65,hit.dx*s.sign)*bell((hit.dx-s.sign*1.85)/1.25);
  let best=0, dent=0, level=0;
  for(const p of d.pools){
   if(Math.abs(z-p.z)>p.rz+3||Math.abs(x-p.x)>p.rx+3)continue;
   const q=qOf(p,x,z)+.08*n(x/2.1,z/3.5);
   const v=1-smooth(.67,1.29,q);
   if(v>best){best=v;dent=p.depth*(1-smooth(.28,1.1,q));level=p.level;}
  }
  if(best>0){
    const firm=contains('bog')? .17*smooth(.32,.68,n(x/2.4,z/4.5)) : 0;
    y+=clip(level-dent+firm-y,-.49,.18)*edge*best;
  }
  return y;
 }
 function height(s,x,z,hit){
  if(!s.fork)return stageTerrain(s,x,z,hit);
  const a=mainAt(s,z),b=alternateAt(s,z),da=x-a,db=x-b;
  const w=smooth(-2.4,2.4,Math.abs(da)-Math.abs(db))*smooth(1,5,Math.abs(a-b));
  const A=stageTerrain(s,x,z,{d:Math.abs(da),dx:da,b:0});
  return w>0?A+w*(stageTerrain(s,x,z,{d:Math.abs(db),dx:db,b:1})-A):A;
 }
 function water(x,z,h,s=timeline.at(z)){
  const d=detail(s);
  let best=null, depth=0;
  for(const p of d.pools){
   if(Math.abs(z-p.z)>p.rz+2||Math.abs(x-p.x)>p.rx+3)continue;
   if(qOf(p,x,z)+.08*n(x/2.1,z/3.5)>1.08||p.level-h<=depth)continue;
   best=p;depth=p.level-h;
  }
  return best&&depth>.012?{level:best.level,depth,flow:best.key==='ford'?d.flow:0,kind:best.key}:null;
 }
 return {timeline,detail,mainAt,alternateAt,near:terrainNear,height,water,datum};
}

export function technicalPlan(seed,index,land=technicalLandscape(seed)){
 const start=index*60, local=z=>start+30-z, global=s=>start+30-s;
 const layers=land.timeline.range(start,start+60);
 const waterBounds=layers.flatMap(stage=>land.detail(stage).pools.map(p=>{
   const dx=Math.abs(p.rx*p.cos)+Math.abs(p.rz*p.sin)+1.2;
   const dz=Math.abs(p.rz*p.cos)+Math.abs(p.rx*p.sin)+1.2,z=local(p.z);
   return [p.x-dx,p.x+dx,z-dz,z+dz];
 }));
 const middle=land.timeline.at(start+30);
 const random=mulberry32(seed^Math.imul(index,75577)^0x211c), trees=[],rocks=[],logs=[];
 const routeAtZ=z=>{const s=land.timeline.at(global(z));return land.mainAt(s,global(z));};
 const gridStages=Array.from({length:121},(_,i)=>land.timeline.at(start+i*.5));
 const near=(x,z)=>{const j=(30-z)*2;return land.near(x,global(z),gridStages[j]);};
 const heightAt=(x,z,n=near(x,z))=>land.height(n.stage,x,global(z),n);
 const technicalWaterAt=(x,z,h,n=near(x,z))=>land.detail(n.stage).pools.length?land.water(x,global(z),h??heightAt(x,z,n),n.stage):null;
 const muddy=(x,z,n=near(x,z))=>{
  const s=n.stage,t=global(z),d=land.detail(s),r=n.b?d.alternate:d.recipe;
  if(n.d>3.1||t-s.start<5||s.end-t<5)return false;
  if(r.includes('ruts'))return Math.abs(n.d-1)<.7;
  if(r.includes('bog')){
    const w=technicalWaterAt(x,z);
    return !!w&&w.kind==='bog'&&w.depth>.12 || n.d<2.8&&Math.abs(t-(s.start+s.end)/2)<s.metres*.31&&n.dx*s.sign<.5;
  }
  return r.includes('mud') && (s.variant%3!==0||Math.sin(t*.37+x)>.08) && Math.abs(n.dx+ s.sign*.4)<2.35;
 };
 const soilAt=(x,z)=>{
  const n=near(x,z), recipe=n.b?land.detail(n.stage).alternate:land.detail(n.stage).recipe;
  const peat=recipe.includes('bog'), dirt=recipe.includes('mud');
  const sway=.5+.5*Math.sin(global(z)*.29+x*.85);
  return {depth:peat?.27+.22*sway:dirt?.22+.19*sway:.18,moisture:.71+.25*sway,bearing:peat?.77+.19*sway:1,grip:peat?.93:1};
 };
 const appearanceAt=(x,z,n=near(x,z))=>n.b?(land.detail(n.stage).alternate.includes('rock')?'rocky':'dirt'):(TYPES[n.stage.type]??'dirt');
 const surface=(x,z,h,n=near(x,z))=>{
   if(technicalWaterAt(x,z,h,n))return 'water';
   if(muddy(x,z,n))return 'mud';
   return n.d<n.w?(appearanceAt(x,z,n)==='rocky'?'rock':'dirt'):'grass';
 };
 const inner=s=>s.z>=start&&s.z<start+60;
 for(const stage of layers){
  const d=land.detail(stage);
  for(const a of d.rocks.filter(inner))rocks.push({...a,z:local(a.z)});
  for(const a of d.logs.filter(inner)){const z=local(a.z);logs.push({...a,z,y:heightAt(a.x,z)+a.r*.65-a.sink});}
  for(const a of d.trees.filter(inner))trees.push({...a,z:local(a.z)});
 }
 for(let i=0;i<20;i++){
  const x=(random()-.5)*46,z=(random()-.5)*56,n=near(x,z);
  if(n.d<4.2||technicalWaterAt(x,z)||n.stage.type==='meadow'&&i%5!==0)continue;
  if(n.stage.fork&&Math.abs(x-land.mainAt(n.stage,global(z)))<10.5)continue;
  trees.push({x,z,radius:.18+.15*random(),height:4.7+4*random()});
 }
 return {seed,index,type:TYPES[middle.type]??'forest',label:middle.title,difficulty:middle.difficulty,
  phase:random()*Math.PI, spec:{type:middle.type,difficulty:middle.difficulty}, technicalPlus:true,
  stages:layers, stageAt:z=>land.timeline.at(global(z)), appearanceAt, technicalWaterAt,
  technicalWet:waterBounds.length>0,waterBounds, near, routeAtZ,heightAt, surface,muddy,soilAt,
  limit:(x,z)=>soilAt(x,z).depth,trees,rocks,logs,pools:[],riverZ:null};
}

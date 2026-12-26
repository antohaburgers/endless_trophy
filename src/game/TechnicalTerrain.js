import {driftHeight} from './Winter.js';
import {spillMap} from './Basin.js';
import {ground} from './SoilProfiles.js';
import { technicalTimeline } from './TechnicalRoute.js';
import { bakeGeography, geography } from './biomes/geography.js';
import { makeSimplex2D,mulberry32 } from '../world/noise.js';
const TAU=Math.PI*2;
const clip=(x,l,h)=>Math.max(l,Math.min(h,x));
const smooth=(a,b,x)=>{const u=clip((x-a)/(b-a),0,1);return u*u*(3-2*u);};
const bell=x=>Math.exp(-x*x);
const MAIN=Object.freeze({
 drift:[],glaze:[],forest:[],meadow:[],berm:['hill'],mud:['mud'],ruts:['ruts'],bog:['bog'],bank:['bank'],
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
export function technicalLandscape(seed,trial,winter=false){
 const timeline=technicalTimeline(seed,trial,winter), n=makeSimplex2D(seed^0x5926d), donor=new Map(), details=new WeakMap();
 const phase=mulberry32(seed^99)()*300;
 const center=z=>4.8*n(z/172,phase)+2.2*n(z/61,phase+19);
 const rawDatum=z=>4.2+1.6*n(z/141,phase+42)+1.15*Math.sin(z/46+phase)+.61*n(z/22,phase+51);
 // Reuse the longitudinal samples across each row of the mesh.
 const rowCache=new Map();
 function row(z){
  let r=rowCache.get(z);
  if(!r){
   r={base:rawDatum(z)};
   if(rowCache.size>=512)rowCache.clear();
   rowCache.set(z,r);
  }
  return r;
 }
 const datum=z=>Number.isInteger(2*z)?row(z).base:rawDatum(z);
 const elevation=(s,recipe,z)=>{
  if(!recipe.includes('hill')&&!recipe.includes('snake'))return 0;
  const u=clip((z-s.start)/s.metres,0,1),snake=recipe.includes('snake');
  const run=s.metres*(snake?.39:.36), height=Math.tan((snake?13+s.variant:8+s.variant*1.25)*Math.PI/180)*run*(.46+.085*s.difficulty);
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
  if(!Number.isInteger(2*z))return evaluate(s,z);
  const r=row(z);
  if(r.stage!==s){r.x=evaluate(s,z);r.stage=s;}
  return r.x;
 }
 function evaluate(s,z){
  const u=clip((z-s.start)/s.metres,0,1),gate=Math.sin(Math.PI*u)**2;
  const base=center(z);
  if(s.type==='glaze')return base+s.sign*1.35*gate;
  if(s.type==='snake'){
   // Amplitude scales with the wavelength: high turn count cannot make a hairpin too tight.
   const amp=Math.min(5.2,.013*(s.metres/s.turns)**2);
   return base+s.sign*amp*gate*Math.sin(Math.PI*s.turns*u);
  }
  if(s.type==='maze'||s.type==='riverbed')return base+s.sign*1.9*gate*Math.sin(3*Math.PI*u);
  return base+s.sign*.95*gate*Math.sin(s.phase+2*Math.PI*u);
 }
 const alternateAt=(s,z)=>mainAt(s,z)+s.sign*Math.min(9.5,s.metres*.21)*Math.sin(Math.PI*clip((z-s.start)/s.metres,0,1))**2;
 function detail(s){
  if(details.has(s))return details.get(s);
  const rand=mulberry32(seed^Math.imul(Math.floor(s.start),1812433253)^0x78a45), between=(a,b)=>a+(b-a)*rand();
  const recipe=[...MAIN[s.type]], alternate=ALT[s.type]||[], mid=(s.start+s.end)/2;
  if(s.type==='rock'&&s.variant%2)recipe.push('steps');
  if(s.type==='snake'&&s.sign<0)recipe.push('wash');
  if(s.type==='ruts'&&s.variant%2)recipe.push('wash');
  if(s.type==='logs'&&s.variant%2)recipe.push('mud');
  if(s.type==='ford'&&s.variant%2)recipe.push('rock');
  const strength=.48+.22*s.difficulty;
  const pools=[], rocks=[],logs=[], trees=[];
  const shape=(key,z,x,rx,rz,depth,rot=0,level=datum(z)-.055)=>({key,x,z,rx,rz,depth,level,cos:Math.cos(rot),sin:Math.sin(rot)});
  if(has(recipe,'bog')){
   const count=2+Math.floor(rand()*4), level=datum(mid)-.085, span=Math.min(s.metres-7,54);
   for(let i=0;i<count;i++){
    const z=mid+(i/(count-1)-.5)*span*.63, x=mainAt(s,z)+between(-2.2,2.2);
    pools.push(shape('bog',z,x,between(2.5,5.8),span/count*between(.85,1.3),between(.26,.46)*strength,between(-.23,.23),level));
   }
  }
  if(has(recipe,'ford')){
   const width=Math.min(29,s.metres-10), z=mid+between(-1.3,1.3);
   pools.push(shape('ford',z,mainAt(s,z),between(5.1,7.2),width/2,between(.39,.66)*strength,between(-.20,.20)));
   if(s.fork)pools.push(shape('ford',z,alternateAt(s,z),between(2.4,3.8),width*.43,between(.10,.18),0,pools[0].level));
  }
  if(has(recipe,'puddles')||has(recipe,'ruts')||has(recipe,'mud')||s.type==='forest'&&s.variant%2){
   const tracks=has(recipe,'ruts'), chain=has(recipe,'puddles');
   const count=chain?4:tracks?2:s.difficulty?2:1;
   for(let i=0;i<count;i++){
    const z=mid+(i-(count-1)/2)*(chain?3.5:6), cross=!tracks&&(i+s.variant)%3===0;
    const x=mainAt(s,z)+(i%2?.82:-.82);
    const level=datum(z)+elevation(s,recipe,z)-(tracks?.18:.105);
    const depth=s.difficulty?strength*between(.14,chain?.53:.31):.135;
    pools.push(shape('puddle',z,x,tracks?.76:cross?2.45:between(1.15,1.9),
      tracks?3.6:cross?1.28:between(2.1,3.2),depth,between(-.18,.18),level));
   }
  }
  // Connected basins share a free surface. Separate depressions on a hill
  // retain their local datum and have dry saddles between them.
  for(const p of pools){
   p.rxBound=Math.hypot(p.rx*p.cos,p.rz*p.sin);
   p.rzBound=Math.hypot(p.rz*p.cos,p.rx*p.sin);
  }
  for(let pass=0;pass<pools.length;pass++)for(const p of pools)for(const q of pools){
   if(Math.abs(p.x-q.x)<p.rxBound+q.rxBound+1&&Math.abs(p.z-q.z)<p.rzBound+q.rzBound+1)
    p.level=q.level=Math.min(p.level,q.level);
  }
  const stationRock=(z,x,r,sunk=.24)=>rocks.push({z,x,radius:r,sunk});
  function placeOn(base,list,easy){
   if(has(list,'rock')){
    const count=Math.floor(clip(s.metres/2.5,8,18));
    for(let i=0;i<count;i++){
     const z=s.start+s.metres*(.16+.68*(i+.35)/count)+between(-.45,.45);
     const side=i%4<2?1:-1, x=base(s,z)+side*between(1.35,2.55);
     stationRock(z,x,between(.16,easy?.32:.56*strength),between(.13,.45));
     if(i%3===1)stationRock(z+between(.7,1.1),base(s,z)+side*.85,between(.14,.28));
    }
   }
   if(has(list,'logs')){
    const count=3+s.variant%4;
    for(let i=0;i<count;i++){
     const z=s.start+s.metres*(.24+.52*i/(count-1)), side=i%2?1:-1;
     logs.push({x:base(s,z)+side*between(1.06,1.47),z,r:between(.08,.11+.09*strength),angle:i%3===0?0:side*between(.3,.72),length:between(1.6,2.68),sink:i%3===2?.07:.025});
     if(s.variant%3===0&&i===1)logs.push({x:base(s,z)+side*1.74,z:z+.36,r:.115,angle:-side*.52,length:1.75,sink:.055});
    }
   }
   if(has(list,'maze'))for(let i=0;i<6;i++){
    const z=s.start+s.metres*(.2+i*.12),side=i%2?-1:1;
    trees.push({x:base(s,z)+side*2.7,z,radius:.24,height:6.4});
   }
  }
  placeOn(mainAt,recipe,false);
  if(has(recipe,'ruts')||has(recipe,'logs')){
   for(const side of [-1,1]){
    const z=mid+side*4;
    logs.push({x:mainAt(s,z)+side*1.6,z,r:.09,angle:side*.67,length:1.75,sink:.04});
    stationRock(z+1,mainAt(s,z)+side*1.88,.21,.4);
   }
  }
  if(s.difficulty>=2)for(const side of [-1,1]){
   const z=s.end-4;
   trees.push({x:mainAt(s,z)+side*4.65,z,radius:.28,height:6.7});
  }
  if(s.fork){
   placeOn(alternateAt,alternate,true);
   for(let i=0;i<4;i++){const z=s.start+s.metres*(.38+i*.08);trees.push({x:(mainAt(s,z)+alternateAt(s,z))*.5,z,radius:.21,height:5.7+i*.42});}
  }
  const d={recipe,alternate,pools,rocks,logs,trees,mix:between(.8,1.14),flow:s.sign*between(.35,1.24)};
  details.set(s,d);return d;
 }
 function terrainNear(x,z,s=timeline.at(z)){
  const a=mainAt(s,z), b=s.fork?alternateAt(s,z):a, dx=x-a, ex=x-b;
  const branch=+!!(s.fork&&Math.abs(a-b)>1&&Math.abs(ex)<Math.abs(dx)), signed=branch?ex:dx;
  return {d:Math.abs(signed),dx:signed,b:branch,w:branch?2.05:widthFor(s.difficulty),stage:s};
 }
 function stageTerrain(s,x,z,hit){
  const d=detail(s), u=clip((z-s.start)/s.metres,0,1), a=z-(s.start+s.end)/2;
  const edge=smooth(1,5,z-s.start)*smooth(1,5,s.end-z);
  const severity=.5+.21*s.difficulty;
  const lane=1-smooth(2.1,6.2,hit.d), recipe=hit.b?d.alternate:d.recipe, mix=d.mix;
  const contains=k=>has(recipe,k);
  const outer=smooth(4,11,hit.d);
  let y=datum(z)+(outer?outer*(1.55*n(x/21,z/44)+.42*n(x/9,z/16)+1.5*Math.tanh((nearDonor(x,z)-8)/7)):0)+
    .56*smooth(14,25,Math.abs(x))+.051*n(x/3,z/4);
  if(hit.d>12)return y;
  y+=elevation(s,recipe,z)*lane;
  if(contains('steps')){
    const v=(z-s.start-7+hit.dx*.26)/4.4, k=Math.floor(v),t=v-k;
    const step=k%2===0?smooth(.14,.65,t):1-smooth(.16,.68,t);
    y+=edge*lane*step*(.11+.016*s.variant);
  }
  if(contains('bank')){
    const camber=4+5*s.difficulty+s.variant*.85;
    const safeFade=1-smooth(1.35,4.55,Math.abs(hit.dx-s.sign*1.14));
    y+=s.sign*Math.tan(camber*Math.PI/180)*clip(hit.dx,-4.8,4.8)*edge*(hit.b?.61:1)*(.35+.65*safeFade)*(1-smooth(5,11,hit.d));
  }
  if(contains('ruts')){
    const shoulder= .82+.21*Math.sin(z*.14+s.phase), pulse=.26+.74*smooth(.16,.52,.5+.5*n(z/8,s.phase));
    const asymmetric=(hit.dx<0?1:.60+.20*Math.sin(z*.37));
    const collapse=smooth(.2,.8,n(z/3.2,hit.dx*.26));
    y+=edge*severity*mix*(.19*bell(hit.dx/.47)-asymmetric*(.19+.23*pulse)*
      bell((Math.abs(hit.dx)-shoulder)/(.41+.26*collapse))-.14*collapse*bell((hit.d-1.72)/.6));
  }
  if(contains('wash')|| contains('ford')){
    const pinch=contains('ford')?.55:1, wave=severity*(.23+.14*mix);
    y-=pinch*edge*lane*wave*(bell((a+7-.63*hit.dx)/1.55)+.85*bell((a-5+.58*hit.dx)/1.9));
    if(contains('wash'))for(const side of [-1,1]){
      const offset=hit.dx+side*s.sign*.82;
      y-=edge*severity*.29*bell((a-1.23*side)/1.12)*bell(offset/.64);
    }
  }
  if(contains('rock'))y+=edge*lane*(.10*n(x*1.2,z*.61)+.085*Math.sin(z*1.19+hit.dx*.67));
  if(contains('mud'))y-=edge*lane*(.12+.05*n(x*.55,z*.33))*bell(a/(s.metres*.44));
  if(s.type==='shoulder'&&!hit.b)y-=edge*.26*smooth(.3,1.65,hit.dx*s.sign)*bell((hit.dx-s.sign*1.85)/1.25);
  if(contains('bog'))y+=edge*lane*.16*n(x/1.75,z/2.5);
  let best=0, dent=0, level=0;
  for(const p of d.pools){
   if(Math.abs(z-p.z)>p.rzBound*1.55||Math.abs(x-p.x)>p.rxBound*1.55)continue;
   const q=qOf(p,x,z)+.105*n(x/1.9,z/2.65);
   if(q>=1.43)continue;
   const v=1-smooth(.94,1.43,q);
   if(v>best)level=p.level;
   best=Math.max(best,v);
   dent=Math.max(dent,p.depth*(1-smooth(.18,.96,q)));
  }
  if(best>0){
    const firm=contains('bog')?.48*smooth(.06,.68,n(x/2.4,z/4.5)):0;
    const bed=level+.075-dent*(.94+.14*n(x/1.7,z/2.5))+firm+.12*clip(y-level,-.35,.35);
    y+=clip(bed-y,-.64,.42)*edge*best;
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
  const w=source(x,z,h,s);
  if(!w)return null;
  const d=detail(s);
  d.spill??=spillMap(s,d.pools,(x,t)=>height(s,x,t,terrainNear(x,t,s)),(x,t,h)=>source(x,t,h,s));
  w.level=Math.min(w.level,d.spill(x,z));
  w.depth=w.level-h;
  return w.depth>.000001?w:null;
 }
 function source(x,z,h,s){
  if(z-s.start<3||s.end-z<3)return null;
  const d=detail(s);
  let best=null, depth=0;
  for(const p of d.pools){
   if(Math.abs(z-p.z)>p.rzBound*1.42||Math.abs(x-p.x)>p.rxBound*1.42)continue;
   if(qOf(p,x,z)+.105*n(x/1.9,z/2.65)>1.04||p.level-h<=depth)continue;
   best=p;depth=p.level-h;
  }
  return best&&depth>0?{level:best.level,depth,flow:best.key==='ford'?d.flow*(1+.35*Math.sin(x*.65)):0,kind:best.key}:null;
 }
 return {winter,timeline,detail,mainAt,alternateAt,near:terrainNear,height,water,datum};
}

export function technicalPlan(seed,index,land=technicalLandscape(seed)){
 const start=index*60, local=z=>start+30-z, global=s=>start+30-s;
 const layers=land.timeline.range(start,start+60);
 const waterBounds=layers.flatMap(stage=>land.detail(stage).pools.map(p=>{
   const dx=Math.abs(p.rx*p.cos)+Math.abs(p.rz*p.sin)+1.8;
   const dz=Math.abs(p.rz*p.cos)+Math.abs(p.rx*p.sin)+1.8,z=local(p.z);
   return [p.x-dx,p.x+dx,z-dz,z+dz];
 }));
 const middle=land.timeline.at(start+30);

 const random=mulberry32(seed^Math.imul(index,75577)^0x211c), trees=[],rocks=[],logs=[];
 const routeAtZ=z=>{const s=land.timeline.at(global(z));return land.mainAt(s,global(z));};
 const gridStages=Array.from({length:121},(_,i)=>land.timeline.at(start+i*.5));
 const near=(x,z)=>{const j=(30-z)*2;return land.near(x,global(z),gridStages[j]);};
 const heightAt=(x,z,n=near(x,z))=>land.height(n.stage,x,global(z),n)+(land.winter?driftHeight(n,global(z)):0);
 const technicalWaterAt=(x,z,h,n=near(x,z))=>land.detail(n.stage).pools.length?land.water(x,global(z),h??heightAt(x,z,n),n.stage):null;
 const muddy=(x,z,n=near(x,z))=>{
  const s=n.stage,t=global(z),d=land.detail(s),r=n.b?d.alternate:d.recipe;
  if(n.d>3.1||t-s.start<5||s.end-t<5)return false;
  if(r.includes('ford'))return s.variant%2===0&&n.d<2.6;
  if(r.includes('ruts'))return Math.abs(n.d-1)<.7;
  if(r.includes('bog')){
    const w=technicalWaterAt(x,z);
    return !!w&&w.kind==='bog'&&w.depth>.12 || n.d<2.8&&Math.abs(t-(s.start+s.end)/2)<s.metres*.31&&n.dx*s.sign<.5;
  }
  return r.includes('mud') && (s.difficulty>=2||s.variant%3!==0||Math.sin(t*.37+x)>.08) && Math.abs(n.dx+ s.sign*.4)<2.35;
 };
 const soilAt=(x,z,n=near(x,z))=>{
  const d=land.detail(n.stage);
  return ground(n,global(z),n.b?d.alternate:d.recipe);
 };
 const appearanceAt=(x,z,n=near(x,z))=>n.b?(land.detail(n.stage).alternate.includes('rock')?'rocky':'dirt'):(TYPES[n.stage.type]??'dirt');
 const surface=(x,z,h,n=near(x,z))=>{
   if(n.d<13&&technicalWaterAt(x,z,h,n))return 'water';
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
 for(let side of [-1,1])for(let i=0;i<5;i++){
  const x=side*(27+random()*17),z=5*i-15+random()*12;
  if(trees.length+rocks.length+logs.length<67)trees.push({x,z,radius:.2+.15*random(),height:5+4*random()});
 }
 for(let i=0;i<(land.winter?38:20);i++){
  const x=(random()-.5)*46,z=(random()-.5)*56,n=near(x,z);
  if(n.d<(land.winter?5.4:4.2)||waterBounds.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d)||n.stage.type==='meadow'&&i%5!==0)continue;
  if(n.stage.fork&&Math.abs(x-land.mainAt(n.stage,global(z)))<10.5)continue;
  if(trees.length+rocks.length+logs.length<67)trees.push({x,z,radius:.18+.15*random(),height:4.7+4*random()});
 }
 return {winter:land.winter,seed,index,type:TYPES[middle.type]??'forest',label:middle.title,difficulty:middle.difficulty,
  phase:random()*Math.PI, spec:{type:middle.type,difficulty:middle.difficulty}, technicalPlus:true,width:100,
  stages:layers, alternateAtZ:z=>land.alternateAt(land.timeline.at(global(z)),global(z)), stageAt:z=>land.timeline.at(global(z)), appearanceAt, technicalWaterAt,
  flowAt:(x,z)=>land.detail(land.timeline.at(global(z))).flow*(1+.35*Math.sin(x*.65)),
  technicalWet:waterBounds.length>0,waterBounds, near, routeAtZ,heightAt, surface,muddy,soilAt,
  limit:(x,z)=>soilAt(x,z).depth,trees,rocks,logs,pools:[],riverZ:null};
}

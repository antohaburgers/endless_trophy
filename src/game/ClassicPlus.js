// Reuses the early Endless Trophy 50 m / 60 m track spline (WorldGenerator.js, 0a216c6).
import {makeSimplex2D,mulberry32} from '../world/noise.js';
const hash = (a, b, c = 0) => {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35), 0x27d4eb2d);
  h = Math.imul(h ^ Math.imul((c | 0) + 0x165667b1, 0x7feb352d), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
};
const unitHash = (a, b, c = 0) => hash(a, b, c) / 4294967296;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mod = (x, n) => ((x % n) + n) % n;
const tForZ = (z) => clamp((30 - z) / 60, 0, 1);

function boundaryX(seed, boundary) {
  if ([7, 8, 16, 17].includes(mod(boundary, 20))) return 0;
  return (unitHash(seed, boundary, 17) * 2 - 1) * 3.4;
}

function primaryX(seed, chunk, bend, z) {
  const t = tForZ(z);
  const x0 = boundaryX(seed, chunk),
    x1 = boundaryX(seed, chunk + 1);
  const m0 = 0.5 * (x1 - boundaryX(seed, chunk - 1));
  const m1 = 0.5 * (boundaryX(seed, chunk + 2) - x0);
  const t2 = t * t,
    t3 = t2 * t;
  const smoothPath =
    (2 * t3 - 3 * t2 + 1) * x0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * x1 + (t3 - t2) * m1;
  return smoothPath + bend * Math.sin(Math.PI * t) ** 2;
}

const gauss=x=>Math.exp(-x*x);
const smooth=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};
export const STAGES={
 glade:['Поляна','Открытый участок с пологим рельефом.'],
 forest:['Лесная тропа','Спокойный проезд между деревьями.'],
 rock:['Каменный сад','Группы камней: выбирай, под какое колесо их пускать.'],
 ruts:['Лесовозная колея','Двойная колея с гребнем и мокрыми пятнами.'],
 wash:['Косые промоины','Две канавы под углом; заезжать лучше по диагонали.'],
 logs:['Бурелом','Два смещённых бревна, а не сплошной барьер.'],
 ford:['Мелкий брод','Небольшое русло с пологими въездом и выездом.'],
 mud:['Грязевая ванна','Разбитый мокрый карман, один край суше другого.'],
 side:['Косогор','Поперечный уклон на коротком участке.'],
 climb:['Пологий перевал','Плавный набор высоты, за гребнем спуск.'],
 stairs:['Каменные ступени','Три невысокие ступени на подъёме.'],
 ridge:['Диагональная гряда','Две каменные гряды со смещёнными проходами.'],
 gates:['Слалом между валунами','Камни поочерёдно с разных сторон.'],
};
export function classicLandscape(seed){
 const groups=new Map();
 function chapters(block){
 const rng=mulberry32(seed^0x29b71^Math.imul(block,991948531));rng();
 const reorder=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rng()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
 const medium=reorder(['rock','ruts','wash','logs','side','climb']);
 const hard=reorder(['mud','stairs','gates','ridge']);
 const rhythm=['forest',medium[0],medium[1],hard[0],'glade',medium[2],'ford',hard[1],'forest',
   medium[3],medium[4],hard[2],'glade',medium[5],'ford',hard[3]];
 return rhythm.map((key,i)=>({key,title:STAGES[key][0],desc:STAGES[key][1],start:(block*16+i)*60,end:(block*16+i+1)*60,
   level:[0,1,1,2,0,1,1,2,0,1,1,2,0,1,1,2,0][i], sign:rng()>.5?1:-1,bend:(rng()*2-1)*3.2,at:(block*16+i)*60+30+(rng()-.5)*5}));
 }
 const phase=mulberry32(seed^0x29b71)()*500, n=makeSimplex2D(seed^80091);
 const section=z=>{
   const index=Math.floor(z/60), block=Math.floor(index/16);
   let rows=groups.get(block);
   if(!rows){rows=chapters(block);groups.set(block,rows);if(groups.size>8)groups.delete(groups.keys().next().value);}
   return rows[index-block*16];
 };
 const road=z=>{const s=section(z);return primaryX(seed,s.start/60,s.bend,30-z+s.start)+2.4*n(z/113,phase);};
 const longitudinal=z=>3.4+1.6*n(z/140,phase+19)+1.2*Math.sin(z/65+phase)+.47*n(z/39,phase+72);
 function fordFor(s){
   if(s.key!=='ford')return null;
   if(s.ford)return s.ford;
   const rand=mulberry32(hash(seed,s.start/60,0x4f5244));
   const x=road(s.at), halfAlong=3.25+rand()*1.1, halfCross=7.6+rand()*2.2, level=longitudinal(s.at)-.12;
   return s.ford={x,z:s.at,halfAlong,halfCross,level,depth:.29+rand()*.07,slant:s.sign*.12};
 }
 const fordS=(f,x,z)=> Math.hypot((x-f.x)/f.halfCross,(z-f.z+f.slant*(x-f.x))/f.halfAlong);
 function height(x,z){
  const s=section(z), dx=x-road(z), d=z-s.at, A=smooth(2,7,z-s.start)*smooth(2,7,s.end-z);
  const off=smooth(2.5,12,Math.abs(dx)), local=1-smooth(2.6,6.6,Math.abs(dx));
  let h=longitudinal(z)+off*(1.9*n(x/23,z/45)+.8*n(x/11+19,z/18))+
      .49*smooth(12,25,Math.abs(x))+.04*n(x/5,z/6)-.045*local;
  if(s.key==='wash')h-=A*local*(.29*gauss((d+5-.58*dx)/1.7)+.33*gauss((d-6+.49*dx)/2));
  if(s.key==='ruts')h-=A*(.20*gauss((dx-.98)/.55)+.20*gauss((dx+.98)/.55))*gauss(d/13);
  if(s.key==='side')h+=A*gauss(d/11)*clamp(dx,-7,7)*s.sign*.21;
  if(s.key==='climb')h+=A*2.15*gauss(d/14);
  if(s.key==='stairs'){
    let rise=0;for(let i=0;i<3;i++)rise+=.22*smooth(-9+4*i,-7.3+4*i,d+dx*.38);
    h+=A*local*rise*(1-smooth(7,20,d));
  }
  if(s.key==='ridge')h+=A*local*(.44*gauss((d+4+.7*dx)/2.4)+.34*gauss((d-5-.8*dx)/2.15));
  if(s.key==='mud')h-=A*.29*gauss((dx+s.sign*.63)/2.15)*gauss(d/6.7);
  const f=fordFor(s);
  if(f&&Math.abs(z-f.z)<10){
   const q=fordS(f,x,z);
   const bed=f.level-f.depth*(1-smooth(.20,1,q))+.018*n(x/5,z/4);
   h+=(bed-h)*(1-smooth(.72,1.58,q));
  }
  return h;
 }
 function waterAt(x,z,sampledHeight=height(x,z)){
   const f=fordFor(section(z));
   return f&&Math.abs(z-f.z)<9&&fordS(f,x,z)<1.07&&sampledHeight<f.level?f.level-sampledHeight:0;
 }
 return {section,fordFor,road,height,waterAt};
}

const gameType={forest:'forest',glade:'field',rock:'rocky',ruts:'haul',wash:'scour',logs:'logs',ford:'river',mud:'mud',side:'bank',climb:'climb',stairs:'stairs',gates:'narrow',ridge:'rocky'};

export function classicPlusPlan(seed,index,land=classicLandscape(seed)){
  const s=land.section(index*60+30), rnd=mulberry32(hash(seed,index,0x504c414e));
  const station=z=>s.start+30-z, local=z=>s.start+30-z;
  const routeAtZ=z=>land.road(station(z));
  const heightAt=(x,z)=>land.height(x,station(z));
  const near=(x,z)=>{const dx=x-routeAtZ(z);return {dx,d:Math.abs(dx),b:0,w:2.05};};
  const pools=[],trees=[],rocks=[],logs=[];
  const f=land.fordFor(s);
  const riverAt=f?(x,z,h)=>land.waterAt(x,station(z),h)>.015:undefined;
  if(f)pools.push({x:f.x,z:local(f.z),y:f.level,rx:f.halfCross,rz:f.halfAlong,classicSkew:f.slant});
  const muddy=(x,z,n=near(x,z))=>{
    const d=station(z)-s.at;
    return s.key==='mud'?Math.abs(d)<12&&n.d<2.6:
      s.key==='ruts'?Math.abs(d)<13&&Math.abs(n.d-1)<.59:false;
  };
  const soilAt=(x,z)=>({depth: s.key==='mud'?.33+(s.sign*(x-routeAtZ(z))<0?.12:0):.19,moisture:.85,bearing:.95,grip:1});
  const surface=(x,z,h,n=near(x,z))=>riverAt?.(x,z,h)?'water':muddy(x,z,n)?'mud':
      n.d<2.07?(['rock','stairs','ridge'].includes(s.key)?'rock':'dirt'):'grass';
  const rock=(at,offset,r,sunk=.18)=>{
    const z=local(at),x=routeAtZ(z)+offset;
    rocks.push({x,z,radius:r,sunk});
  };
  if(s.key==='rock'||s.key==='gates')for(let j=-1;j<=1;j++){
    rock(s.at+5*j,s.sign*(j===0?1.12:-.92),s.key==='gates'?.58:.35);
    if(s.key==='rock')rock(s.at+5*j+1.55,-s.sign*.21,.19);
  }
  if(s.key==='stairs')for(let i=0;i<3;i++)rock(s.at-8+4*i,s.sign*(i%2?.78:-.82),.19);
  if(s.key==='ridge')for(const [d,side] of [[-4,-1],[5,1]]) {
    rock(s.at+d,side*s.sign*1.25,.36);rock(s.at+d+.7,side*s.sign*.66,.23);
  }
  if(s.key==='logs')for(const [d,side] of [[-3,-1],[4,1]]){
    const z=local(s.at+d),x=routeAtZ(z)+side*s.sign*.75,r=.15;
    logs.push({x,z,y:heightAt(x,z)+.08,r,length:2.35,angle:side*.29});
  }
  const cover=s.key==='forest'?22:s.key==='glade'?4:12;
  for(let j=0;j<cover;j++){
    const z=(rnd()-.5)*55,x=(rnd()-.5)*46;
    if(near(x,z).d<4.2||riverAt?.(x,z))continue;
    trees.push({x,z,radius:.18+rnd()*.14,height:5+rnd()*3});
  }
  return {seed,index,type:gameType[s.key],label:s.title,difficulty:f?2:s.level,
    phase:rnd()*6.28, spec:{type:gameType[s.key],difficulty:s.level},
    routeAtZ,near,heightAt,muddy,soilAt,limit:(x,z)=>soilAt(x,z).depth,surface,trees,rocks,logs,pools,
    riverAt,riverZ:null,span:f?f.halfAlong*2:0,waterLevel:f?.level,flow:f?s.sign*.43:0,
    classicPlus:true};
}

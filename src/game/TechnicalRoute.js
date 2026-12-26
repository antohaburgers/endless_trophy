import { winterChapter } from './Winter.js';
import { mulberry32 } from '../world/noise.js';
export const REGION_LENGTH = 300;
export const ROUTE_METRES = Object.freeze([60,105,105,30]);
export const TECHNICAL_GENERATOR = 14;
const mod=(n,d)=>(n%d+d)%d;
const rngFor=(seed,index,salt)=>mulberry32(seed^Math.imul(index,0x45d9f3b)^salt);
const randInt=(rng,lo,hi)=>lo+Math.floor(rng()*(hi-lo+1));
export const TYPES=Object.freeze({
 forest:['Хвойная тропа','quiet',0,300],
 meadow:['Поляна','quiet',0,300],
 berm:['Пологий подъём','elevation',15,60],
 mud:['Грязевая полоса','wet',10,50],
 ruts:['Лесовозные колеи','ruts',20,80],
 bog:['Торфяное болото','wet',15,60],
 bank:['Косогор','side',10,35],
 rock:['Каменный сад','rock',10,40],
 wash:['Косые промоины','side',10,30],
 logs:['Бурелом','wood',10,35],
 snake:['Ступенчатый серпантин','elevation',30,80],
 ford:['Брод с размытым выездом','wet',10,40],
 mire:['Грязевой подъём','combo',30,60],
 timber:['Колея и бурелом','combo',30,65],
 ravine:['Косогор с промоинами','combo',25,55],
 crag:['Камни на подъёме','combo',30,58],
 peat:['Болото с островками и брёвнами','combo',30,60],
 ladder:['Грязевая лестница','combo',30,55],
 maze:['Лесной лабиринт','combo',30,55],
 shoulder:['Размытая обочина','combo',25,55],
 cascade:['Каскад луж','combo',25,55],
 riverbed:['Каменистое русло','combo',25,55]
});
const POOL=[
 ['forest','meadow'],['ruts','bank','rock','wash','logs','mud','berm'],
 ['snake','bog','ford','rock','ruts','mud','bank'],['mire','timber','ravine','crag','peat','ladder','maze','shoulder','cascade','riverbed']
];
// Keep two breathers, no consecutive extremes and no more than two hard
// stages together. The distance budget is exact even across chapter boundaries.
const orders=[[1,2,1,3,0,2,1,2],[2,1,3,1,0,2,1,2],[1,2,0,1,2,3,1,2],[2,1,0,3,1,2,1,2]];
const finalType=(seed,i)=>mod(i+seed,2)===0?'snake':mod(i+seed,4)===1?'bog':'ruts';
export function routeChapter(seed,chapter){
 const rng=rngFor(seed,chapter,0x517431), base=chapter*REGION_LENGTH;
 const rest=randInt(rng,25,35), first=randInt(rng,30,40), hard=randInt(rng,30,35);
 const lengths=[[rest,60-rest],[first,35,70-first],[hard,35,70-hard],[30]];
 const previousType=finalType(seed,chapter-1);
 const recent=[{family:TYPES[previousType][1],type:previousType,difficulty:2}];
 const seen=new Set(), stages=[], row=[0,...orders[Math.floor(rng()*orders.length)]];
 let cursor=base;
 for(let i=0;i<row.length;i++){
  const difficulty=row[i],metres=lengths[difficulty].shift();
  const picks=POOL[difficulty].filter(k=>metres>=TYPES[k][2]&&metres<=TYPES[k][3]).map(k=>{
    const f=TYPES[k][1],last=recent.slice(-3);
    return {k,score:rng()-(seen.has(k)?2.4:0)-(last.at(-1)?.family===f?2.8:0)-last.filter(r=>r.family===f).length*.65};
  }).sort((a,b)=>b.score-a.score);
  const combo=POOL[3][mod(chapter*7+Math.floor(seed/3),POOL[3].length)];
  const type=i===row.length-1 ? finalType(seed,chapter) : difficulty===3?combo :
   difficulty===2&&lengths[2].length===2 ? ['ford','rock','bank'][mod(chapter+seed,3)] :
   picks.find(p=>p.k!=='snake')?.k??picks[0].k;
  const [title,family]=TYPES[type], sid=chapter+':'+i, sign=rng()<.5?-1:1;
  const fordFork=mod(chapter+seed,9)===0;
  const fork=fordFork?type==='ford':difficulty===3;
  stages.push({id:sid,type,title:fork&&type==='ford'?'Брод с мелководным объездом':title,family,difficulty,fork,start:cursor,end:cursor+metres,metres,sign,variant:randInt(rng,0,6),
    phase:rng()*Math.PI*2,turns:randInt(rng,2,Math.min(5,Math.floor(metres/12))),previous:recent.slice(-3)});
  if(difficulty){seen.add(type);recent.push({type,family,difficulty,metres});}
  cursor+=metres;
 }
 return stages;
}
export function technicalTimeline(seed,trial,winter=false){
 const cache=new Map();
 function chapter(index){
  if(!cache.has(index)){const stages=routeChapter(seed,index);
   if(winter && !trial) winterChapter(stages,index);
   if(index===0&&trial&&Object.hasOwn(TYPES,trial.type)){
    const [title,family,min,max]=TYPES[trial.type];
    const metres=Math.min(max,Math.max(min,40)), start=10;
    const quiet={...stages[0],end:start,metres:start};
    const obstacle={...stages[1],type:trial.type,title,family,difficulty:trial.grade,
     start,end:start+metres,metres,fork:trial.grade===3&&family==='combo'};
    stages.splice(0,stages.length,quiet,obstacle,{...quiet,id:'finish',start:obstacle.end,end:300,metres:300-obstacle.end});
   }
   cache.set(index,stages);if(cache.size>7)cache.delete(cache.keys().next().value);}
  return cache.get(index);
 }
 function at(distance){
  // Floor, not remainder, so crossing negative chunks is reversible.
  const key=Math.floor(distance/REGION_LENGTH);
  return chapter(key).find(s=>distance<s.end) ?? chapter(key).at(-1);
 }
 function range(start,end){
  const indices=[];
  for(let i=Math.floor(start/REGION_LENGTH);i<=Math.floor((end-1e-8)/REGION_LENGTH);i++)
    for(const s of chapter(i))if(s.start<end&&s.end>start)indices.push(s);
  return indices;
 }
 return {chapter,at,range};
}

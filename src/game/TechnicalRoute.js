import { mulberry32 } from '../world/noise.js';
export const REGION_LENGTH = 300;
export const ROUTE_METRES = Object.freeze([75,90,90,45]);
export const TECHNICAL_GENERATOR = 13;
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
 mire:['Грязевой подъём','combo',35,60],
 timber:['Колея и бурелом','combo',35,65],
 ravine:['Косогор с промоинами','combo',25,55],
 crag:['Камни на подъёме','combo',35,58],
 peat:['Болото с островками и брёвнами','combo',35,60],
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
const coreOrder=[[2,1,1,3,0,1,2],[2,1,0,3,1,1,2],[2,0,1,3,1,1,2]];
const finalType=(seed,chapter)=>mod(chapter+seed,2)===0?'snake':mod(chapter+seed,4)===1?'bog':'ruts';
export function routeChapter(seed,chapter){
 const rng=rngFor(seed,chapter,0x517431), base=chapter*REGION_LENGTH;
 const rest=randInt(rng,35,40), firstLight=randInt(rng,28,32),secondLight=randInt(rng,28,32);
 const technical=randInt(rng,32,40);
 const lengths=[[rest,75-rest],[firstLight,secondLight,90-firstLight-secondLight],[technical,90-technical],[45]];
 const previousType=finalType(seed,chapter-1);
 const prevRng=rngFor(seed,chapter-1,0x517431);randInt(prevRng,35,40);randInt(prevRng,28,32);randInt(prevRng,28,32);
 const recent=[{family:TYPES[previousType][1],type:previousType,difficulty:2,metres:90-randInt(prevRng,32,40)}];
 const seen=new Set(), stages=[], row=[0,...coreOrder[Math.floor(rng()*coreOrder.length)]];
 let cursor=base;
 for(let i=0;i<row.length;i++){
  const difficulty=row[i],metres=lengths[difficulty].shift();
  const picks=POOL[difficulty].filter(k=>metres>=TYPES[k][2]&&metres<=TYPES[k][3]).map(k=>{
    const f=TYPES[k][1],last=recent.slice(-3);
    return {k,score:rng()-(seen.has(k)?2.4:0)-(last.at(-1)?.family===f?2.8:0)-last.filter(r=>r.family===f).length*.65};
  }).sort((a,b)=>b.score-a.score);
  const firstTech=difficulty===2&&lengths[2].length===1;
  const primary= firstTech ? ['ford','rock','bank'][mod(chapter+seed,3)] : null;
  const fixedCombo=POOL[3][mod(chapter+Math.floor(seed/3),POOL[3].length)];
  let type=i===row.length-1 ? finalType(seed,chapter) : difficulty===3?fixedCombo :primary&&picks.some(p=>p.k===primary)?primary : picks.find(p=>p.k!=='snake')?.k??picks[0].k;
  if(metres>TYPES[type][3])type=picks[0].k;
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
export function technicalTimeline(seed){
 const cache=new Map();
 function chapter(index){
  if(!cache.has(index)){cache.set(index,routeChapter(seed,index));if(cache.size>7)cache.delete(cache.keys().next().value);}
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

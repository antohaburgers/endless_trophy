import {technicalPlan,technicalLandscape} from '../src/game/TechnicalTerrain.js';
import {bakeTerrain} from '../src/game/TerrainBake.js';
const land=technicalLandscape(76), ms=[];
for(let i=-10;i<80;i++){
 const start=performance.now(),g=bakeTerrain(technicalPlan(76,i,land));
 while(!g.next().done){}
 if(i>=0)ms.push(performance.now()-start);
}
ms.sort((a,b)=>a-b);
console.log('bake ms median, p95',ms[40],ms[76]);

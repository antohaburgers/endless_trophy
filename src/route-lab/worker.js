import {terrain,generate} from './network.js';
let seed,world;
onmessage=({data:o})=>{
  try{
    const start=performance.now(),changed=seed!==o.seed;
    if(changed){world=terrain(o.seed);seed=o.seed;}
    const result=generate(world,o);
    postMessage({...result,world:changed?world:null,ms:Math.round(performance.now()-start)});
  }catch(error){postMessage({error:error.message});}
};

import {cover} from './Biomes.js';
const {sin,cos,abs,min,max}=Math;
export function wetlands(plan){
  const {spec,routeAtZ:path,heightAt:land,surface:dry,pools,phase}=plan;
  const {type,variant:v,flooded}=spec, bog=type==='bog', pond=type==='pond';
  const pool=(z,rx,rz,depth,offset=0)=>{
    const x=path(z)+offset;
    pools.push({x,z,rx,rz,depth,y:land(x,z)-.06,peat:bog,stone:pond&&v===2});
  };
  if(bog){
    pool(0,[6,4,3.2,6,5][v],12,v===0?.14:.32);
    if(v!==2)plan.trees=plan.trees.filter(t=>abs(t.x-path(t.z))<4||abs(t.z)>16);
    for(const z of [-8,7]){
      const x=path(z)+2.4;
      plan.logs.push({x,z,y:land(x,z)-.05,length:1.9,r:.105,angle:.39});
    }
  }
  if(pond)pool(0,[1.6,3.2,4,3,4][v],[3,5,7,11,8][v],.54+.11*v);
  if(type==='haul' || (type==='deep'&&flooded))for(const z of [7,-3,-9])pool(z,.74,1.95,.16,z>0?.94:-.96);
  const island=(x,z)=>bog && ((v===3&&cos(x*1.78+z*.48)*sin(z*.72)>.39)||
    (v===4&&abs(x-path(z)-1.4*sin(.33*z))<1.12));
  plan.heightAt=(x,z,n)=>{
    let h=land(x,z,n);
    for(const a of pools){
      const q=((x-a.x)/a.rx)**2+((z-a.z)/a.rz)**2;
      if(q>=1.28)continue;
      const bottom=a.y-a.depth*(1-q)*(.84+.16*sin(.7*z+x))+ .04*sin(x*3+z);
      const target=island(x,z)?a.y+.12:bottom;
      h+=(target-h)*min(1,(1.28-q)*2.8);
    }
    return h;
  };
  plan.muddy=(x,z,n=plan.near(x,z))=>!n.b && abs(z)<13 && n.d<(bog?4.8:2.55) &&
    !(pond&&v===2) && !island(x,z);
  plan.soilAt=(x,z)=>{
    const wave=.5+.3*cos(z*.42+x)+.2*sin(x*1.37-z*.28+phase);
    const depth=bog?.3+(.1+.1*v)*wave:type==='deep'?.35+.45*wave:type==='haul'?.05+.16*wave:.15+.21*wave;
    return {depth,moisture:.64+.35*wave,bearing:bog?.68+.44*(1-wave):1,grip:bog?.91:1};
  };
  plan.limit=(x,z)=>cover(plan,x,z).depth;
  plan.surface=(x,z,h,n)=>pools.some(a=>h<a.y&&((x-a.x)/a.rx)**2+((z-a.z)/a.rz)**2<1)?
    'water':plan.muddy(x,z,n)?'mud':dry(x,z,h,n);
  return plan;
}

import {wetlands} from './Wetlands.js';
import {labels} from './Biomes.js';
const {abs,sin,cos,exp,min,max,tan,PI}=Math;
const rad=PI/180;
function ramp(a,b,x){
  const u=max(0,min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
}
const bell=x=>exp(-x*x);
export function wild(plan,spec,lab=false){
  const {type,grade,camber,width,variant,direction:sign,rough,difficulty}=spec;
  const {phase:p,routeAtZ:base,heightAt:H,trees,rocks,logs,pools}=plan;
  const hill=['climb','crag','mire'].includes(type);
  const twist=type==='narrow' && !lab;
  const main=z=>base(z)+(twist?sign*2.35*sin(.26*z)*ramp(22,9,abs(z)):0);
  const bypass=z=>base(z)-sign*10*ramp(28,9,abs(z));
  const route=(z,b=0)=>b?bypass(z):main(z);
  function near(x,z){
    let dx=x-main(z);
    const alt=x-bypass(z),b=+(abs(alt)<abs(dx));
    if(b)dx=alt;
    return {b,dx,d:abs(dx),w:b?2.3:type==='narrow'?width/2:2.1};
  }
  function height(x,z,n=near(x,z)){
    const {d,dx,b}=n, az=abs(z);
    const edge=ramp(29,20,az), lane=ramp(5.5,2.1,abs(x-main(z)))*ramp(18,12,az);
    const raw=H(x,z);
    if(!edge)return raw;
    const floor=.86+.06*sin(z*.44+p)+.055*cos(x*.68+z*.5);
    let y=raw+(floor-raw)*edge*ramp(7,2,d);
    let delta=0;
    if(type==='field'){
      const meadow=.86+.59*sin(.24*x+p)*cos(.22*z)+.27*sin(z*.49+x*.26)
        -.23*bell((z-4+.7*x)/.84)+.075*sin(x*3+z*2);
      return raw+(meadow-raw)*edge*ramp(23,17,abs(x));
    }
    if(hill){
      // A linear ramp with a flat summit and a longer return face.
      const run=lab?9:variant===1?7:12;
      const slope=tan(grade*rad), rise=slope*run;
      const u=max(0,min(run,11-z));
      let h=u*slope;
      if(!lab && variant===2)h=slope*(min(u,4)+max(0,u-6));
      if(!lab && variant>=3)h+=slope*.48*sin(PI*u/run)*(variant===3?1:-1);
      const envelope=ramp(26,12,az)*ramp(8,3,abs(x-main(z)));
      y+=(.86+h-y)*envelope;
      if(type==='crag')delta+=.19*sin(z*2.5+x*.8)+.11*cos(4*x-1.6*z);
      if(type==='mire')delta+=.14*cos(3.2*dx)*sin(z*.54);
    }
    if(type==='bank'||(twist&&variant>1))
      delta+=sign*max(-2,min(2,x-main(z)))*tan(camber*rad);
    if(type==='haul'){
      const gauge=.88+.16*sin(.26*z+p), side=dx>0?1:-1;
      const rut=.15+(.45+(difficulty===3?.2:0))*(.5+.5*cos(.48*z+side*1.6+p));
      delta+= (.29+.13*sin(.38*z))*bell(dx/.46)-rut*bell((d-gauge)/(.39+.08*sin(.63*z)));
      delta-=.29*bell((d-2.1)/.4)*(.5+.5*cos(z));
      if(rough)delta+=.42*sin(.36*z);
    }
    if(type==='scour'||type==='haul'||type==='crag'||twist){
      delta-=.47*bell((z-5+.63*dx)/.76)+.34*bell((z+4-.78*dx)/.98);
      delta+=.14*sin(z*1.48)*sin(dx*1.7);
      if(twist)delta-=.53*ramp(width/2,width/2+.5,sign*dx);
    }
    return y+lane*delta;
  }
  const woods=trees.filter(t=>near(t.x,t.z).d>4.5); trees.length=rocks.length=logs.length=pools.length=0;
  Object.assign(plan,{spec,near,heightAt:height,routeAtZ:route,label:labels[type],
    lines:[0,1].map(b=>Array.from({length:61},(_,i)=>({x:route(30-i,b),z:30-i}))),
    muddy:()=>false,surface:(x,z,y,n=near(x,z))=>n.d>n.w?'grass':type==='crag'?'rock':'dirt'});
  trees.push(...woods);
  const tree=(x,z,radius=.25)=>trees.push({x,z,radius,height:6+2*cos(z)});
  for(const z of [13,5,-4,-12,-19])tree(main(z)+sign*3.1,z);
  if(type==='narrow')for(let z=9;z>=-9;z-=3)for(const side of [-1,1]){
    if(variant%2 && !lab)rocks.push({x:main(z)+side*(width/2+1),z,radius:1,sunk:0});
    else tree(main(z)+side*(width/2+.28),z,.28);
  }
  if(type==='haul'||type==='crag'){
    for(const z of [8,-6]){
      const x=main(z)+.36;
      logs.push({x,z,y:height(x,z)+.04,length:2.7,r:.106,angle:.28*sign});
    }
    for(let i=0;i<11;i++){
      const z=10-i*1.8;
      rocks.push({x:main(z)+1.55*sin(i*3.7+p),z,radius:.16+.12*cos(i),sunk:.27});
    }
  }
  if(type==='field'){
    trees.splice(7);
    const damp=(x,z)=>height(x,z)<.62;
    plan.muddy=(x,z)=>abs(z)<18&&abs(x)<14&&height(x,z)<.27;
    plan.limit=()=>.085;
    plan.surface=(x,z,y,n=near(x,z))=>plan.muddy(x,z)?'mud':n.d<.76?'dirt':damp(x,z)?'damp':'grass';
  }
  if(['haul','pond','deep','bog','mire'].includes(type))return wetlands(plan);
  return plan;
}

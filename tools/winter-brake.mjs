import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { Vehicle } from '../src/vehicle/SoftVehicle.js';
import { configure } from '../src/game/Setup.js';
import { winterMaterial } from '../src/game/SnowTracks.js';
import { tyres } from '../src/game/Parts.js';
await R.init();
const h=1/240;
function stop(tread,cm) {
  const world=new R.World({x:0,y:-9.81,z:0});
  world.timestep=h;
  world.createCollider(R.ColliderDesc.cuboid(5,1,100).setTranslation(0,-1,0));
  const p=configure({id:'lc',parts:{v:1,tread,pressure:20}});
  assert.equal(p.tire.tread,tyres[tread]);
  const v=new Vehicle(R,world,p,{position:{x:0,y:.15,z:0},surfaceAt:()=>winterMaterial(cm),substeps:4});
  v.setFan('39',{psi:20});v.arcadeAuto=false;v.drivetrain.setSelector('D');v.drivetrain.startEngine();
  let start, speed, distance;
  for(let i=0;i<6000;i++){
    if(start===undefined && v.speed>=5){start=v.pos.z;speed=v.speed;}
    const braking=i<240 || start!==undefined;
    v.step(h,{throttle:braking?0:.55,brake:+braking,clutch:0,handbrake:0,steer:0});
    world.step();v.readBody();
    if(start!==undefined && v.speed<.15){distance=start-v.pos.z;break;}
  }
  assert(distance>0 && Math.abs(speed-5)<.05);
  console.log(cm<0?'ice':'crust',tread, (speed*3.6).toFixed(2),'km/h',distance.toFixed(2),'m');
  world.free();
  return distance;
}
const baseline=stop('AT',-1);
assert(stop('Зимние шипы',-1)<baseline*.75);
assert(stop('Снежная целина',-1)>baseline);
assert(stop('AT',5)<baseline*.6);

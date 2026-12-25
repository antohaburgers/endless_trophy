import { Vehicle } from '../vehicle/SoftVehicle.js';
import { staticRide } from '../vehicle/tuning.js';

// Construct in the existing Rapier world, but do not step it. The old body is retained
// until every new solid passes the occupancy query. Terrain, rope and soil stay alive.
export function refitVehicle(R, world, previous, params, { surfaceAt, soft = false } = {}) {
  const pos = previous.body.translation(), q = previous.body.rotation();
  const oldRide = staticRide(previous.P), nextRide = staticRide(params);
  const oldClear = Math.min(...oldRide.map(a=>a.groundY)), nextClear = Math.min(...nextRide.map(a=>a.groundY));
  const geometric = Math.abs(params.tire.radius - previous.R) > .001 ||
    Math.abs(params.tire.width - previous.P.tire.width) > .001 ||
    Math.abs(params.lift - previous.P.lift) > .001 ||
    JSON.stringify(params.colliders)!==JSON.stringify(previous.P.colliders);
  // A capacity increase in deep mud must not lift the chassis out of its rut.
  const correction=geometric&&!soft?Math.max(0,oldClear-nextClear):0;
  if(correction>.24)return {why:'Для этой настройки не хватает места. Попробуй меньшее изменение.'};
  const candidate=new Vehicle(R,world,params,{position:pos,yaw:previous.yaw(),surfaceAt:surfaceAt??previous.surfaceAt,substeps:previous.substeps});
  if(previous.nA===candidate.nA)for(let i=0;i<candidate.nA;i++){
    const a=previous.axles[i],b=candidate.axles[i];
    b.c=Math.max(-b.p.travel,Math.min(b.p.travel,a.c));b.phi=a.phi;b.vz=0;b.Om=0;
    for(let k=0;k<2;k++){
      const before=previous.wheels[i*2+k],after=candidate.wheels[i*2+k];
      after.c=Math.max(-b.p.travel,Math.min(b.p.travel,before.c));after.vz=0;after.spin=before.spin;
    }
  }
  function place(dy){candidate.body.setTranslation({x:pos.x,y:pos.y+dy,z:pos.z},false);candidate.body.setRotation(q,false);
    candidate.readBody();candidate.updateGeometry();world.propagateModifiedBodyPositionsToColliders();}
  const colliders=[...candidate.chassisColliders,...candidate.wheels.map(w=>w.sideCollider)];
  const query=(c,candidateHandle)=>world.intersectionWithShape(c.translation(),c.rotation(),c.shape,undefined,undefined,undefined,previous.body,
     hit=>hit.parent()?.handle!==candidateHandle && !hit.isSensor());
  const baseShapes=[...previous.chassisColliders,...previous.wheels.map(w=>w.sideCollider)];
  function occupied(){
    return colliders.some((c,i)=>{
      if(!query(c,candidate.body.handle))return false;
      // Engine/ratio-only adjustments can be made while sitting against a rock.
      const old=baseShapes[i];
      return geometric||!old||!world.intersectionWithShape(old.translation(),old.rotation(),old.shape,undefined,undefined,undefined,previous.body,
        hit=>hit.parent()?.handle!==candidate.body.handle&&!hit.isSensor());
    });
  }
  place(0);
  let lifted=0;
  if(occupied()&&correction>0){
    for(let d=.015;d<=correction+.022;d+=.015){place(d);if(!occupied()){lifted=d;break;}}
  }
  if(occupied()){
    world.removeRigidBody(candidate.body);
    return {why:soft?'Настройка пересекается с грунтом. Старая сборка сохранена; из колеи машину не поднимаем.':'Не хватает зазора до земли или препятствия. Старая сборка сохранена.'};
  }
  candidate.body.setLinvel({x:0,y:0,z:0},false);
  candidate.body.setAngvel({x:0,y:0,z:0},false);
  world.removeRigidBody(previous.body);
  return {vehicle:candidate,lifted};
}

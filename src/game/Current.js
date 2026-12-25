import { Vector3 } from 'three';
const point = new Vector3(),
  force = new Vector3();
// Four wetted quadrants, SI. The tyre solver handles bed friction separately.
export function current(manager, v, dt) {
  v.flow = 0;
  v.waterY = null;
  if (!manager) return;
  const c = manager.chunks.get(manager.originIndex - Math.round(v.pos.z / 60));
  if (!c) return;
  const center=c.plan;
  if (!center.spec || (!center.technicalWet && !center.riverAt && !center.pools.length && center.riverZ === null && (!center.technicalPlus||Math.abs(v.pos.z-c.centerZ)<26))) return;
  const { length: L, width: W } = v.P.profile;

  let total = 0;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      point
        .set(a * W * 0.39, v.R * 0.56, b * L * 0.32)
        .applyQuaternion(v.quat)
        .add(v.pos);
      const tile=center.technicalPlus?manager.chunks.get(manager.originIndex-Math.round(point.z/60)):c;
      if(!tile)continue;
      const {plan:p,centerZ}=tile;
      const x = point.x,
        z = point.z - centerZ;
      const localWater=p.technicalWet?p.technicalWaterAt(x,z):null;
      const level = p.technicalPlus ? localWater?.level :
        p.riverAt?.(x,z) ? p.waterLevel : p.classicPlus ? null : p.riverZ !== null && Math.abs(z - p.riverZ) < p.span / 2 + 2
          ? 0.34
          : p.pools.find((q) => ((x - q.x) / q.rx) ** 2 + ((z - q.z) / q.rz) ** 2 < 1)?.y;
      if (level == null) continue;
      const depth = Math.min(1.35, level - point.y + v.R * 0.56);
      if (depth <= 0) continue;
      const flow = localWater ? localWater.flow : p.riverAt && level !== p.waterLevel ? 0 : p.flow || 0;
      v.flow = flow;
      v.waterY = level;
      const vel = v.body.velocityAtPoint(point);
      if (flow && p.currentAt) p.currentAt(x,z,force);
      else force.set(flow,0,0);
      force.x -= vel.x;
      force.z -= vel.z;

      const hull = Math.max(0, depth - v.R * 1.12);
      const tyres = Math.min(depth, v.R * 1.6);
      const lateral = Math.abs(force.dot(v.right)),
        forward = Math.abs(force.dot(v.fwd));
      const areaSpeed =
        (lateral * (L * hull + 4 * v.R * tyres) + forward * (W * hull + 2 * v.P.tire.width * tyres)) * 0.25;
      force.multiplyScalar(500 * 1.12 * areaSpeed);
      // Partial displacement of the open underbody and tyres, no sealed cabin.
      force.y = 9810 * (W * L * 0.17 * hull + v.P.tire.width * v.R * tyres) * 0.25;
      total += force.x;
      v.body.applyImpulseAtPoint(force.multiplyScalar(dt), point, true);
    }
  return total;
}

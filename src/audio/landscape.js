import { Environment } from "./environment.js";
const sat = (x) => Math.max(0, Math.min(1, x));
const bushes = new WeakMap();
// Cache only low shrubs from the existing instanced vegetation.
function brush(chunk, p) {
  if (!bushes.has(chunk)) {
    const list = [];
    for (const m of chunk.group.children) {
      if (m.geometry?.type !== "DodecahedronGeometry" || !m.instanceMatrix)
        continue;
      const a = m.instanceMatrix.array;
      for (let i = 0; i < m.count * 16; i += 16) {
        const r = Math.hypot(a[i], a[i + 1], a[i + 2]);
        if (r >= 0.21 && r < 0.67 && Math.abs(a[i + 5] - 0.78 * r) < 0.01)
          list.push([a[i + 12], a[i + 14], r]);
      }
    }
    bushes.set(chunk, list);
  }
  return bushes
    .get(chunk)
    .some(
      ([x, z, r]) => Math.hypot(x - p.x, z + chunk.centerZ - p.z) < r + 0.95,
    );
}
function sample(manager, cam) {
  const info = { forest: 0, bog: 0, mountain: 0 };
  let nearest = 68;
  for (const c of manager?.chunks.values() || []) {
    const p = c.plan,
      z = cam.z - c.centerZ,
      x = cam.x;
    if (Math.abs(z) > 100) continue;
    if (Math.abs(z) <= 30) {
      const geo = p.geography;
      const trees = p.trees.filter(
        (q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 400,
      ).length;
      info.bog =
        p.type === "bog" ? 0.9 : geo ? sat((geo(x, z, 1) - 0.68) * 4) : 0;
      info.forest =
        sat(trees * 0.12 + (geo ? geo(x, z, 2) * 0.55 : 0.1)) * (1 - info.bog);
      info.mountain =
        sat((cam.y - 12) / 12) * (1 - info.forest) * (1 - info.bog);
      info.gravel = ["rocky", "stairs", "wash"].includes(p.type);
    }
    function consider(xx, zz, flow) {
      const d = Math.hypot(xx - x, zz - z);
      if (d < nearest) {
        nearest = d;
        info.water = { x: xx, z: zz + c.centerZ };
        info.flow = flow || 0;
      }
    }
    for (const q of p.pools || []) consider(q.x, q.z, 0);
    if (p.riverAt) {
      // Search from the listener outward, pruning points beyond the closest bank.
      for (let j = -29; j <= 29; j += 4) {
        const span = Math.sqrt(nearest ** 2 - (j - z) ** 2);
        for (let i = 0; i < span; i += 4) {
          if (p.riverAt(x + i, j)) {
            consider(x + i, j, p.flow);
            break;
          }
          if (i && p.riverAt(x - i, j)) {
            consider(x - i, j, p.flow);
            break;
          }
        }
      }
    } else if (p.riverZ != null) consider(x, p.riverZ, p.flow);
  }
  if(manager?.winter){
    info.winter=true;
    info.mountain=.86;info.forest=.14;info.bog=0;
    info.wind=.38+.62*manager.storm;
  }
  return info;
}
export class Landscape extends Environment {
  frame(camera, v, manager, rope, world) {
    const t = this.ctx.currentTime;
    if (t < this.next) return;
    const { x, y, z, w } = camera.quaternion;
    const cam = {
      ...camera.position,
      rx: 1 - 2 * (y * y + z * z),
      rz: 2 * (x * z - w * y),
    };
    if (!(t < this.scan)) {
      this.scan = t + 0.28;
      this.scene = sample(manager, cam);
    }
    this.update(cam, this.scene, v, rope);
    if (Math.abs(v.speed) > 0.22 && manager) {
      const c = manager.chunks.get(
        manager.originIndex - Math.round(v.pos.z / 60),
      );
      const inside = !!c && brush(c, v.pos);
      const entered = inside && !this.insideBrush;
      this.insideBrush = inside;
      if (entered) this.hit("brush", "land", 0.11, v.pos, 0.65);
    }
    if (!(this.cool.scrape > t)) {
      for (const col of v.chassisColliders) {
        world.contactPairsWith(col, (other) => {
          world.contactPair(col, other, (m) => {
            for (let j = 0; j < m.numContacts(); j++) {
              if (m.contactImpulse(j) > 85) {
                const rock =
                  manager?.colliderSurface.get(other.handle)?.name === "Rock";
                this.hit(
                  "scrape",
                  "mechanics",
                  rock ? 0.33 : 0.21,
                  v.pos,
                  0.75,
                  0.45,
                );
                break;
              }
            }
          });
        });
      }
    }
  }
}

import { Vector3, Line, LineBasicMaterial, BufferGeometry, Quaternion } from 'three';
import { staticRide } from '../vehicle/tuning.js';
export function hitch(v, side, out = new Vector3()) {
  const f = v.P.profile;
  return out
    .set(
      side > 1 ? (side === 2 ? -1 : 1) * f.width * 0.49 : 0,
      v.P.com[1] - 0.12,
      side > 1 ? 0 : (side ? 1 : -1) * f.length * 0.48,
    )
    .applyQuaternion(v.quat)
    .add(v.pos);
}
export class Rope {
  point = new Vector3();
  dir = new Vector3();
  tension = 0;
  reel = 0;
  connect(v, side, end) {
    this.side = side;
    this.anchor = end;
    this.length = hitch(v, side, this.point).distanceTo(end);
    if (this.length > 30 || this.length < 1) this.detach();
  }
  detach() {
    this.anchor = null;
    this.tension = this.reel = this.length = 0;
  }
  step(v, h) {
    if (!this.anchor) return;
    const p = hitch(v, this.side, this.point),
      dir = this.dir.subVectors(this.anchor, p),
      dist = dir.length();
    if (dist > 31 || dist < 0.25) return this.detach();
    dir.multiplyScalar(1 / dist);
    const cap = (v.P.pull ?? 50) * 1000;
    this.length = Math.min(
      30,
      Math.max(
        0.7,
        this.length -
          h *
            this.reel *
            (this.reel < 0 ? 2 : dist < this.length - 0.2 ? 1.5 : 0.3 - (0.18 * this.tension) / cap),
      ),
    );
    const stretch = dist - this.length;
    const force =
      stretch <= 0
        ? 0
        : Math.min(cap, Math.max(0, stretch * 72000 - 6500 * dir.dot(v.body.velocityAtPoint(p))));
    this.tension = force;
    if (force) v.body.applyImpulseAtPoint(dir.multiplyScalar(h * force), p, true);
  }
}
export function localReset(v, R, world) {
  const yaw = v.yaw(),
    q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
  const { width, length } = v.P.profile,
    ride = staticRide(v.P);
  const box = new R.Cuboid(width * 0.55, 1.22, length * 0.52);
  for (const [dx, dz] of [
    [0, 0],
    [0, 3],
    [0, -3],
    [3, 0],
    [-3, 0],
    [0, 6],
    [0, -6],
  ]) {
    const x = v.pos.x + dx,
      z = v.pos.z + dz;
    if (Math.abs(x) > 22) continue;
    let lo = Infinity,
      hi = -Infinity;
    for (const X of [-1, 0, 1])
      for (const Z of [-1, 0, 1]) {
        const o = new Vector3(X * width * 0.47, 0, Z * length * 0.46)
          .applyQuaternion(q)
          .add(new Vector3(x, v.pos.y + 4, z));
        const hit = world.castRay(
          new R.Ray(o, { x: 0, y: -1, z: 0 }),
          11,
          true,
          undefined,
          undefined,
          undefined,
          v.body,
        );
        if (!hit) {
          lo = -Infinity;
          continue;
        }
        const y = o.y - hit.timeOfImpact;
        hi = Math.max(hi, y);
        lo = Math.min(lo, y);
      }
    if (!Number.isFinite(hi) || hi - lo > 0.48 || hi > v.pos.y + 1) continue;
    if (world.intersectionWithShape({ x, y: hi + 1.26, z }, q, box, undefined, undefined, undefined, v.body))
      continue;
    v.reset({ x, y: hi - Math.min(...ride.map((r) => r.groundY)) + 0.1, z }, yaw);
    return true;
  }
  return false;
}
export function rescue(scene, camera, get) {
  const rope = new Rope(),
    bar = document.querySelector('#rigging'),
    markers = document.querySelector('#anchors');
  const points = Array.from({ length: 13 }, () => new Vector3());
  const line = new Line(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color: 0xffbb39 }));
  line.visible = line.frustumCulled = false;
  scene.add(line);
  let targets = [],
    meter;
  function clear() {
    targets = [];
    markers.replaceChildren();
    bar.replaceChildren();
  }
  function close() {
    clear();
    rope.detach();
    line.visible = false;
  }
  function button(label, fn, root = bar) {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = fn;
    root.append(b);
    return b;
  }
  function attach(side, end) {
    const { v } = get();
    rope.connect(v, side, end);
    clear();
    if (!rope.anchor) return;
    for (const dir of [1, -1]) {
      const b = button(dir > 0 ? 'Тянуть' : 'Отдать');
      b.onpointerdown = (e) => {
        b.setPointerCapture(e.pointerId);
        rope.reel = dir;
      };
      b.onlostpointercapture =
        b.onpointerup =
        b.onpointercancel =
          () => {
            if (rope.reel === dir) rope.reel = 0;
          };
    }
    meter = document.createElement('span');
    bar.append(meter);
    button('Снять', close);
  }
  function pick(side) {
    clear();
    const { v, m, R, world } = get(),
      p = hitch(v, side);
    for (const { plan, centerZ } of m?.chunks.values() || []) {
      for (const t of plan.trees) {
        const end = new Vector3(t.x, plan.heightAt(t.x, t.z) + 0.94, t.z + centerZ),
          delta = end.clone().sub(p),
          d = delta.length();
        if (d > 30 || d < 1) continue;
        const hit = world.castRay(
          new R.Ray(p, delta.normalize()),
          d - t.radius - 0.12,
          true,
          undefined,
          undefined,
          undefined,
          v.body,
        );
        if (hit) continue;
        targets.push({ end, d });
      }
    }
    targets = targets.sort((a, b) => a.d - b.d).slice(0, 50);
    for (const t of targets) t.b = button('◎', () => attach(side, t.end), markers);
    button(targets.length ? 'Выбери дерево · ×' : 'Нет опор · ×', close);
  }
  document.querySelector('#hook').onclick = () => {
    if (bar.children.length) return close();
    ['Перед', 'Зад', 'Лево', 'Право'].forEach((s, i) => button(s, () => pick(i)));
  };
  const temp = new Vector3(),
    placed = [];
  return {
    rope,
    close,
    shift(d) {
      if (rope.anchor) rope.anchor.z += d;
      for (const t of targets) t.end.z += d;
    },
    draw(v) {
      if (targets.length) camera.updateMatrixWorld();
      placed.length = 0;
      for (const t of targets) {
        const { end, b } = t;
        const { x, y, z } = temp.copy(end).project(camera);
        b.hidden = Math.abs(z) > 1 || Math.abs(x) > 0.95 || Math.abs(y) > 0.88;
        if (!b.hidden) {
          t.x = (x * innerWidth) / 2;
          t.y = (y * innerHeight) / 2;
          b.hidden = placed.some((p) => (p.x - t.x) ** 2 + (p.y - t.y) ** 2 < 36 ** 2);
          if (!b.hidden) placed.push(t);
        }
        if (!b.hidden)
          b.style.transform =
            'translate(' +
            (((x + 1) * innerWidth) / 2 - 19) +
            'px,' +
            (((1 - y) * innerHeight) / 2 - 19) +
            'px)';
      }
      if (!rope.anchor) {
        if (line.visible) close();
        return;
      }
      line.visible = true;
      const p = hitch(v, rope.side, rope.point),
        slack = Math.max(0, rope.length - p.distanceTo(rope.anchor));
      points.forEach((point, i) => {
        point.lerpVectors(p, rope.anchor, i / 12);
        point.y -= Math.sin((i * Math.PI) / 12) * Math.min(0.65, Math.sqrt(slack));
      });
      line.geometry.setFromPoints(points);
      meter.textContent = rope.length.toFixed(1) + ' м · ' + (rope.tension / 1000).toFixed(1) + ' кН';
    },
  };
}

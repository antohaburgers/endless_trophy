import {
  defaults,
  generate,
  terrain,
  STEP,
  N,
  X,
  Y,
} from '../route-lab/network.js';
import { mulberry32 } from '../world/noise.js';

// Region coordinates are metres from the NW corner. Only numerical data survives chunk eviction.
const bin = (x, y) => Math.floor((x + 160) / 8) + 64 * Math.floor(y / 8);
const empty = { d: 1e4, dx: 1e4, w: 0, b: 0, type: -1 };
const worldX = (i) => X(i) * STEP - 150;
const northing = (i) => Y(i) * STEP;
export class Exploration {
  constructor(seed, saved = []) {
    const field = terrain(seed),
      network = generate(field, { ...defaults, seed });
    this.samples = [];
    this.bins = new Map();
    this.collected = new Set(saved);
    this.flags = [];
    const parent = Int32Array.from({ length: N }, (_, i) => i),
      edges = new Map();
    function root(i) {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    }
    for (const road of network.roads) {
      for (let j = 3; j < road.path.length; j += 6) {
        const i = road.path[j];
        this.samples.push({ x: worldX(i), y: northing(i), type: road.type });
      }
      for (let j = 1; j < road.line.length; j++) {
        const [ax, ay] = road.line[j - 1],
          [bx, by] = road.line[j];
        const x = ax * STEP - 150,
          y = ay * STEP,
          dx = (bx - ax) * STEP,
          dy = (by - ay) * STEP,
          l2 = dx * dx + dy * dy;
        if (l2 < 1e-8) continue;
        const s = { x, y, dx, dy, l2, w: road.width / 2, type: road.type };
        for (
          let a = Math.floor((Math.min(x, x + dx) + 155) / 8);
          a <= Math.floor((Math.max(x, x + dx) + 165) / 8);
          a++
        )
          for (
            let b = Math.floor((Math.min(y, y + dy) - 5) / 8);
            b <= Math.floor((Math.max(y, y + dy) + 5) / 8);
            b++
          ) {
            const k = a + 64 * b;
            if (!this.bins.has(k)) this.bins.set(k, []);
            this.bins.get(k).push(s);
          }
      }
      for (let j = 1; j < road.path.length; j++) {
        const a = road.path[j - 1],
          b = road.path[j];
        parent[root(a)] = root(b);
        edges.set(Math.min(a, b) * N + Math.max(a, b), [a, b]);
      }
    }
    const lengths = new Map();
    for (const [a, b] of edges.values()) {
      const k = root(a);
      lengths.set(
        k,
        (lengths.get(k) || 0) +
          Math.hypot(worldX(a) - worldX(b), northing(a) - northing(b)),
      );
    }
    const largest = [...lengths].sort((a, b) => b[1] - a[1])[0]?.[0];
    const rng = mulberry32(seed ^ 39157),
      junctions = new Set(network.junctions);
    let until = 300 + 100 * rng(),
      spawnScore = Infinity;
    for (const [a, b] of edges.values()) {
      if (root(a) !== largest) continue;
      const x = worldX(b),
        y = northing(b);
      if (field.depth[b] < 0.05) {
        const score = Math.abs(y - 30) + 0.03 * Math.abs(x);
        if (score < spawnScore) {
          this.spawn = { x, z: 30 - y };
          spawnScore = score;
        }
      }
      until -= Math.hypot(worldX(a) - x, northing(a) - y);
      if (
        until > 0 ||
        junctions.has(b) ||
        field.depth[b] > 0.04 ||
        Math.hypot(field.gx[b], field.gy[b]) > 0.42
      )
        continue;
      if (this.flags.some((f) => Math.hypot(f.x - x, f.y - y) < 34)) continue;
      this.flags.push({ id: b, x, y });
      until += 300 + 100 * rng();
    }
    this.spawn ??= { x: 0, z: 0 };
  }
  near(x, y) {
    const list = this.bins.get(bin(x, y));
    if (!list) return empty;
    let best = 25,
      hit = null,
      t = 0;
    for (const s of list) {
      const a = x - s.x,
        b = y - s.y,
        u = Math.max(0, Math.min(1, (a * s.dx + b * s.dy) / s.l2));
      const d = (a - u * s.dx) ** 2 + (b - u * s.dy) ** 2;
      if (d < best) {
        best = d;
        hit = s;
        t = u;
      }
    }
    if (!hit) return empty;
    const d = Math.sqrt(best),
      cx = hit.x + t * hit.dx,
      cy = hit.y + t * hit.dy;
    return {
      d,
      dx: Math.sign((x - cx) * hit.dy - (y - cy) * hit.dx) * d,
      w: hit.w,
      b: 0,
      type: hit.type,
      cx,
      cy,
    };
  }
  updateFlags(x, y) {
    let target = null,
      closest = Infinity,
      changed = false;
    for (const f of this.flags) {
      if (this.collected.has(f.id)) continue;
      const d = Math.hypot(x - f.x, y - f.y);
      if (d <= 4) {
        this.collected.add(f.id);
        changed = true;
        continue;
      }
      if (d < closest) {
        target = f;
        closest = d;
      }
    }
    if (
      this.target &&
      !this.collected.has(this.target.id) &&
      Math.hypot(x - this.target.x, y - this.target.y) < closest + 5
    )
      target = this.target;
    this.target = target;
    return changed;
  }
}
export function applyExploration(plan, region) {
  const start = plan.index * 60,
    geo = plan.geography;
  plan.exploration = true;
  plan.near = (x, z) => region.near(x, start + 30 - z);
  plan.routeAtZ = () => region.spawn.x;
  plan.heightAt = (x, z, n = plan.near(x, z)) => {
    const h = geo(x, z);
    if (n.d > n.w + 1 || n.type < 0) return h;
    // Sample lateral relief in the same cross-section, including at chunk seams.
    const crown = geo(n.cx, z) - h;
    const blend = Math.max(0, Math.min(1, n.w + 1 - n.d));
    const rut =
      n.type === 1 && geo(x, z, 1) > 0.48
        ? 0.12 * Math.exp(-((n.d - 0.8) ** 2) / 0.13)
        : 0;
    return h + blend * (Math.max(-0.28, Math.min(0.28, crown)) * 0.48 - rut);
  };
  plan.muddy = (x, z, n = plan.near(x, z)) => {
    const wet = geo(x, z, 1);
    return (
      (wet > 0.74 && geo(x, z, 3) > 0.36) ||
      (n.d < n.w && (n.type === 1 || n.type === 3) && wet > 0.6)
    );
  };
  plan.surface = (x, z, h, n = plan.near(x, z)) =>
    plan.riverAt(x, z, h)
      ? 'water'
      : plan.muddy(x, z, n)
        ? 'mud'
        : n.d <= n.w
          ? n.type === 2 && geo(x, z) > 10
            ? 'rock'
            : 'dirt'
          : geo(x, z, 1) > 0.68
            ? 'damp'
            : 'grass';
  plan.trees = plan.trees.filter((t) => {
    const n = plan.near(t.x, t.z);
    return n.d > n.w + t.radius + 0.65;
  });
  plan.rocks = plan.rocks.filter((r) => {
    const n = plan.near(r.x, r.z);
    return n.d > n.w + r.radius || (n.type === 2 && r.radius < 0.32);
  });
  // Move occasional donor obstacles to matching roads, preserving their existing mesh and collider.
  const points = region.samples;
  const local = points.filter((p) => p.y > start + 4 && p.y < start + 56);
  const haul = local.find((p) => p.type === 1),
    technical = local.find((p) => p.type === 2);
  const log = plan.logs[0];
  plan.logs = [];
  if (log && haul && plan.index % 3 === 0) {
    const z = 30 + start - haul.y;
    plan.logs.push({
      ...log,
      x: haul.x,
      z,
      y: plan.heightAt(haul.x, z) + log.r * 0.6,
      length: Math.min(log.length, 2.2),
    });
  }
  if (technical && plan.index % 2 === 0) {
    const z = 30 + start - technical.y;
    plan.rocks.push({ x: technical.x + 0.7, z, radius: 0.24, sunk: 0.45 });
  }
  plan.pools = plan.pools
    .filter((p) => geo(p.x, p.z, 1) > 0.68)
    .map((p) => ({ ...p, y: plan.heightAt(p.x, p.z) + 0.08 }));
  plan.riverZ = null;
  const soil = plan.soilAt;
  plan.soilAt = (x, z) => ({
    ...soil?.(x, z),
    depth: plan.muddy(x, z) ? 0.26 : 0.055,
  });
  plan.limit = (x, z) => plan.soilAt(x, z).depth;
  return plan;
}

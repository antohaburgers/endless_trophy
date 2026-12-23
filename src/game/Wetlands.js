import { cover } from './Biomes.js';
const { sin, cos, abs, min, max } = Math;
export function wetlands(plan) {
  const { spec, routeAtZ: path, heightAt: land, surface: dry, pools, phase } = plan;
  const { type, variant: v, flooded } = spec,
    bog = type === 'bog',
    pond = type === 'pond';
  const pool = (z, rx, rz, depth, offset = 0) => {
    const x = path(z) + offset;
    pools.push({ x, z, rx, rz, depth, y: land(x, z) - 0.06, peat: bog, stone: pond && v === 2 });
  };
  if (bog) {
    pool(0, [6, 4, 3.2, 6, 5][v], 12, v === 0 ? 0.14 : 0.32);
    if (v !== 2) plan.trees = plan.trees.filter((t) => abs(t.x - path(t.z)) < 4 || abs(t.z) > 16);
    for (const z of [-8, 7]) {
      const x = path(z) + 2.4;
      plan.logs.push({ x, z, y: land(x, z) - 0.05, length: 1.9, r: 0.105, angle: 0.39 });
    }
  }
  if (pond) pool(0, [1.6, 3.2, 4, 3, 4][v], [3, 5, 7, 11, 8][v], 0.54 + 0.11 * v);
  if (type === 'haul' || (type === 'deep' && flooded))
    for (const z of [7, -3, -9]) pool(z, 0.74, 1.95, 0.16, z > 0 ? 0.94 : -0.96);
  const island = (x, z) =>
    bog &&
    ((v === 3 && cos(x * 1.78 + z * 0.48) * sin(z * 0.72) > 0.39) ||
      (v === 4 && abs(x - path(z) - 1.4 * sin(0.33 * z)) < 1.12));
  plan.heightAt = (x, z, n) => {
    let h = land(x, z, n);
    for (const a of pools) {
      const q = ((x - a.x) / a.rx) ** 2 + ((z - a.z) / a.rz) ** 2;
      if (q >= 1.28) continue;
      const bottom = a.y - a.depth * (1 - q) * (0.84 + 0.16 * sin(0.7 * z + x)) + 0.04 * sin(x * 3 + z);
      const target = island(x, z) ? a.y + 0.12 : bottom;
      h += (target - h) * min(1, (1.28 - q) * 2.8);
    }
    return h;
  };
  plan.muddy = (x, z, n = plan.near(x, z)) =>
    !n.b && abs(z) < 13 && n.d < (bog ? 4.8 : 2.55) && !(pond && v === 2) && !island(x, z);
  plan.soilAt = (x, z) => {
    const wave = 0.5 + 0.3 * cos(z * 0.42 + x) + 0.2 * sin(x * 1.37 - z * 0.28 + phase);
    const depth = bog
      ? 0.3 + (0.1 + 0.1 * v) * wave
      : type === 'deep'
        ? 0.35 + 0.45 * wave
        : type === 'haul'
          ? 0.05 + 0.16 * wave
          : 0.15 + 0.21 * wave;
    return {
      depth,
      moisture: 0.64 + 0.35 * wave,
      bearing: bog ? 0.68 + 0.44 * (1 - wave) : 1,
      grip: bog ? 0.91 : 1,
    };
  };
  plan.limit = (x, z) => cover(plan, x, z).depth;
  plan.surface = (x, z, h, n) =>
    pools.some((a) => h < a.y && ((x - a.x) / a.rx) ** 2 + ((z - a.z) / a.rz) ** 2 < 1)
      ? 'water'
      : plan.muddy(x, z, n)
        ? 'mud'
        : dry(x, z, h, n);
  return plan;
}

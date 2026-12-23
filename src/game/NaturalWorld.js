import { makeChunkPlan } from './WorldGenerator.js';
import { mulberry32 } from '../world/noise.js';
import { bakeGeography, geography, riverLevel } from './biomes/geography.js';
import { lerp, smoothstep } from './biomes/noise.js';

export function naturalPlan(seed, index, field = bakeGeography(seed, index)) {
  const geo = geography(field),
    random = mulberry32(seed ^ Math.imul(index, 754877));
  const wet = geo(0, 0, 1),
    forest = geo(0, 0, 2),
    valley = geo(0, 0, 3);
  const slope = Math.hypot(geo(5, 0) - geo(-5, 0), geo(0, 5) - geo(0, -5)) / 10;
  const quiet = random() < 0.48 || index === 0;
  let type = forest > 0.45 ? 'forest' : 'field';
  if (!quiet) {
    if (wet > 0.65 && geo(0, 0) < 8) type = 'bog';
    else if (wet > 0.63) type = random() < 0.5 ? 'haul' : 'pond';
    else if (slope > 0.14) type = wet > 0.5 ? 'bank' : 'crag';
    else if (forest > 0.59) type = random() < 0.5 ? 'logs' : 'narrow';
    else if (geo(0, 0) > 10) type = 'rocky';
  }
  if (valley > 0.4) type = 'glade';
  // Favour the lower approach at both ends. Adjacent chunks sample the same boundary.
  const approach = (z) => 4 * Math.tanh((geo(-10, z) - geo(10, z)) * 0.27);
  const from = approach(30),
    to = approach(-30);
  const roadOffset = (z) => lerp(from, to, smoothstep(30, -30, z));
  const difficulty = quiet ? 0 : ['bog', 'crag', 'haul'].includes(type) ? 2 : 1;
  const p = makeChunkPlan(seed, index, { type, difficulty, roadOffset });
  const localHeight = p.heightAt,
    localSurface = p.surface,
    localMud = p.muddy;
  const edge = (x) => 7 * smoothstep(137, 153, Math.abs(x));
  const land = (x, z, n) => {
    const h = geo(x, z),
      river = geo(x, z, 4);
    // Keep an approach through the river at the existing route.
    const ford = river * (1 - smoothstep(2.5, 9, n.d));
    const roadCut = lerp(0.28, 1, smoothstep(2.6, 22, n.d));
    return riverLevel + (h - riverLevel) * roadCut + ford * 0.1 + edge(x);
  };
  const strength = (x, z, n) =>
    (1 - smoothstep(5, 15, n.d)) * (1 - geo(x, z, 3)) * smoothstep(0, 5, 30 - Math.abs(z));
  p.heightAt = (x, z, n = p.near(x, z)) => {
    const base = land(x, z, n),
      k = strength(x, z, n);
    return k > 0 ? base + 0.68 * k * (localHeight(x, z, n) - 0.86) : base;
  };
  // Preserve the local wetland geometry while moving each pool's horizontal water plane.
  p.pools = p.pools
    .filter((a) => wet > 0.57 && geo(a.x, a.z, 3) < 0.24)
    .map((a) => ({ ...a, y: a.y + p.heightAt(a.x, a.z) - localHeight(a.x, a.z) }));

  p.logs = p.logs.map((l) => ({ ...l, y: l.y + p.heightAt(l.x, l.z) - localHeight(l.x, l.z) }));
  p.field = field;
  p.width = 300;
  p.geography = geo;
  p.riverAt = (x, z, h) => geo(x, z, 4) > 0.01 && (h ?? p.heightAt(x, z)) < riverLevel;
  p.waterLevel = riverLevel;
  p.flow = 0.7 + ((seed >>> 0) % 11) * 0.1;
  p.currentAt = (x, z, out) => {
    const dx = geo(x + 2, z, 5) - geo(x - 2, z, 5),
      dz = geo(x, z + 2, 5) - geo(x, z - 2, 5);
    const length = Math.hypot(dx, dz) || 1;
    return out.set((dz * p.flow) / length, 0, (-dx * p.flow) / length);
  };
  p.spec ??= { type };
  p.muddy = (x, z, n = p.near(x, z)) =>
    (wet > 0.55 && localMud(x, z, n) && n.d < 8) || (n.d > 2.2 && geo(x, z, 1) > 0.72 && geo(x, z, 3) > 0.36);
  const localSoil = p.soilAt;
  p.soilAt = (x, z) => {
    const wetness = geo(x, z, 1),
      saturation = smoothstep(0.52, 0.85, wetness);
    const local = localSoil?.(x, z);
    return {
      ...local,
      moisture: lerp(wetness, local?.moisture ?? wetness, 0.5),
      depth: lerp(
        0.055,
        (local?.depth ?? 0.25) * (0.35 + 0.65 * saturation),
        smoothstep(1.2, 3.8, Math.abs(x - p.routeAtZ(z))),
      ),
    };
  };
  p.limit = (x, z) => p.soilAt(x, z).depth;
  p.surface = (x, z, h, n = p.near(x, z)) => {
    if (
      p.riverAt(x, z, h) ||
      p.pools.some((a) => h < a.y && ((x - a.x) / a.rx) ** 2 + ((z - a.z) / a.rz) ** 2 < 1)
    )
      return 'water';
    if (p.muddy(x, z, n)) return 'mud';
    if (n.d > n.w) return geo(x, z, 1) > 0.68 ? 'damp' : 'grass';
    return localSurface(x, z, localHeight(x, z, n), n) === 'rock' ? 'rock' : 'dirt';
  };
  p.trees = p.trees.filter((t) => random() < geo(t.x, t.z, 2) * 0.7 && !p.riverAt(t.x, t.z));
  for (let i = 0; i < 130 && p.trees.length < 52; i++) {
    const x = (random() - 0.5) * 296,
      z = (random() - 0.5) * 60;
    if (random() > geo(x, z, 2) || p.near(x, z).d < 4 || p.riverAt(x, z)) continue;
    p.trees.push({ x, z, radius: 0.2 + random() * 0.12, height: 5.7 + random() * 5 });
  }
  for (let i = 0; i < 32 && p.rocks.length < 60; i++) {
    const x = (random() - 0.5) * 290,
      z = (random() - 0.5) * 58;
    const bank = geo(x, z, 3) > 0.4,
      upland = geo(x, z) > 9 && geo(x, z, 1) < 0.5;
    if (Math.abs(x) < 20 || !(bank || upland)) continue;
    p.rocks.push({ x, z, radius: 0.18 + random() * 0.72, sunk: 0.38 });
  }
  if (valley > 0.45) p.label = 'Речная долина';
  return p;
}

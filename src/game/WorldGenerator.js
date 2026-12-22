import { makeSimplex2D, mulberry32, smoothstep } from '../world/noise.js';

export const WORLD_CONFIG = Object.freeze({
  width: 25,
  chunkLength: 40,
  activeChunks: 5,
  gridX: 51,
  gridZ: 81,
  heightScale: 12,
  roadWidth: 4.1,
  edgeWidth: 2.8,
});

const TEMPLATE_CYCLE = [
  ['forest-road', 0],
  ['glade', 0],
  ['rocky', 1],
  ['forest-thicket', 1],
  ['mud', 2],
  ['hills', 1],
  ['glade', 0],
  ['river', 2],
  ['fork', 1],
  ['forest-road', 0],
];

const hash = (a, b, c = 0) => {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35), 0x27d4eb2d);
  h = Math.imul(h ^ Math.imul((c | 0) + 0x165667b1, 0x7feb352d), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
};
const unitHash = (a, b, c = 0) => hash(a, b, c) / 4294967296;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mod = (x, n) => ((x % n) + n) % n;
const tForZ = (z) => clamp((20 - z) / 40, 0, 1);

function boundaryX(seed, boundary) {
  return (unitHash(seed, boundary, 17) * 2 - 1) * 3.4;
}

function primaryX(seed, chunk, bend, z) {
  const t = tForZ(z);
  const x0 = boundaryX(seed, chunk),
    x1 = boundaryX(seed, chunk + 1);
  const m0 = 0.5 * (x1 - boundaryX(seed, chunk - 1));
  const m1 = 0.5 * (boundaryX(seed, chunk + 2) - x0);
  const t2 = t * t,
    t3 = t2 * t;
  const smoothPath =
    (2 * t3 - 3 * t2 + 1) * x0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * x1 + (t3 - t2) * m1;
  return smoothPath + bend * Math.sin(Math.PI * t) ** 2;
}

function pathDistance(x, z, route) {
  const t = tForZ(z),
    a = route(t),
    dt = 0.015;
  const x0 = route(clamp(t - dt, 0, 1)),
    x1 = route(clamp(t + dt, 0, 1));
  const dx = x1 - x0,
    dz = -40 * (Math.min(1, t + dt) - Math.max(0, t - dt));
  return Math.abs(dx * (z + 20 - 40 * t) - dz * (x - a)) / (Math.hypot(dx, dz) || 1);
}

export function makeChunkPlan(seed, index) {
  const [type, difficulty] = TEMPLATE_CYCLE[mod(index, TEMPLATE_CYCLE.length)];
  const rnd = mulberry32(hash(seed, index, 91));
  const bend = (rnd() * 2 - 1) * (type === 'hills' ? 5.2 : 3.4);
  const noise = makeSimplex2D(hash(seed, 0, 313));
  const hillX = (rnd() * 2 - 1) * 4;
  const hillLift = type === 'hills' ? 1.5 + rnd() * 1.3 : type === 'rocky' ? 0.45 : 0.16;
  const riverZ = type === 'river' ? (rnd() - 0.5) * 3.5 : null;
  const bridgeShift = type === 'river' ? (rnd() * 2 - 1) * 2.4 : 0;
  const mud = type === 'mud' ? { x: 0, z: (rnd() * 2 - 1) * 4, rx: 4.0, rz: 5.0 } : null;

  const routeXAt = (t, branch = 0) => {
    const z = 20 - 40 * t;
    const base = primaryX(seed, index, bend, z);
    if (type !== 'fork' || branch === 0) return base;
    const envelope = smoothstep(0.18, 0.42, t) * (1 - smoothstep(0.58, 0.82, t));
    return base + (branch < 0 ? -1 : 1) * (3.2 + 0.35 * Math.sin(index + seed)) * envelope;
  };
  const routeAtZ = (z, branch = 0) => routeXAt(tForZ(z), branch);

  const heightAt = (x, z) => {
    const t = tForZ(z),
      globalZ = -index * WORLD_CONFIG.chunkLength + z;
    const broad = noise((x + seed * 0.017) * 0.12, (globalZ - seed * 0.013) * 0.055) * 0.34;
    const fine = noise((x - 11.7) * 0.34, (globalZ + 3.1) * 0.17) * 0.11;
    const envelope = Math.sin(Math.PI * t) ** 2;
    const hill = hillLift * envelope * Math.exp(-(((x - hillX) / 7.5) ** 2));
    const edge = smoothstep(9.4, 12.45, Math.abs(x)) * 3.3;
    const creek = type === 'river' ? 1.25 * Math.exp(-(((z - riverZ) / 2.8) ** 4)) : 0;
    const surface = 0.86;
    return clamp(surface + broad + fine + hill + edge - creek, -0.75, WORLD_CONFIG.heightScale - 0.25);
  };

  const trees = [];
  const targetTrees = type === 'glade' ? 7 : type === 'forest-thicket' ? 30 : 18;
  for (let attempt = 0; attempt < targetTrees * 7 && trees.length < targetTrees; attempt++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const x = side * (type === 'forest-thicket' ? 4.7 + rnd() * 7.0 : 6.2 + rnd() * 5.3);
    const z = -18.3 + rnd() * 36.6;
    const t = tForZ(z),
      nearRoute = [0, -1, 1].some((branch) => Math.abs(x - routeXAt(t, branch)) < 3.2);
    if (nearRoute || (type === 'river' && Math.abs(z - riverZ) < 3.0)) continue;
    if (trees.some((o) => Math.hypot(o.x - x, o.z - z) < 2.4)) continue;
    trees.push({ x, z, height: 6 + rnd() * 5.5, radius: 0.18 + rnd() * 0.12 });
  }

  const rocks = [];
  const rockCount =
    type === 'rocky' ? 12 : type === 'hills' ? 5 : type === 'forest-thicket' ? 4 : type === 'river' ? 4 : 2;
  for (let i = 0; i < rockCount; i++) {
    const z = -16 + ((i + 0.5) * 32) / rockCount + (rnd() - 0.5) * 2.2;
    const route = routeXAt(tForZ(z), type === 'fork' ? (i % 2 ? -1 : 1) : 0);
    const side = i % 2 ? -1 : 1;
    const radius = type === 'rocky' ? 0.42 + rnd() * 0.48 : 0.25 + rnd() * 0.28;
    rocks.push({ x: route + side * (2.65 + radius * 0.35), z, radius, scaleY: 0.72 + rnd() * 0.28 });
  }

  if (type === 'fork') {
    for (let j = rocks.length - 1; j >= 0; j--) {
      const r = rocks[j];
      if (
        Math.abs(r.x) > 10 ||
        [-1, 1].some((b) =>
          Array.from({ length: 17 }, (_, i) => r.z - 2 + i * 0.25).some(
            (z) => Math.hypot(r.x - routeAtZ(z, b), r.z - z) < r.radius + 1.55,
          ),
        )
      )
        rocks.splice(j, 1);
    }
  }
  const obstacles = [
    ...rocks.map((r) => ({ ...r, kind: 'rock' })),
    ...trees.map((t) => ({ x: t.x, z: t.z, radius: t.radius, kind: 'tree' })),
  ];
  const routeSamples = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40,
      z = 20 - 40 * t;
    return {
      z,
      routes: type === 'fork' ? [routeXAt(t, -1), routeXAt(t, 0), routeXAt(t, 1)] : [routeXAt(t, 0)],
    };
  });
  // Check the same branch at every sample. The middle of a fork is not a trail.
  const passable = (type === 'fork' ? [-1, 1] : [0]).some((b) =>
    routeSamples.every(({ z }) => {
      const x = routeAtZ(z, b);
      return Math.abs(x) < 10.6 && !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + 1.15);
    }),
  );

  return {
    seed,
    index,
    type,
    difficulty,
    bend,
    hillX,
    riverZ,
    bridgeShift,
    mud,
    trees,
    rocks,
    routeSamples,
    routeXAt,
    routeAtZ,
    heightAt,
    passable,
    globalZ: -index * WORLD_CONFIG.chunkLength,
    label: {
      'forest-road': 'ЛЕСНАЯ ДОРОГА',
      glade: 'ПОЛЯНА',
      rocky: 'КАМЕНИСТЫЙ УЧАСТОК',
      'forest-thicket': 'ЛЕСНАЯ ЧАЩА',
      mud: 'ГРЯЗЕВОЙ УЧАСТОК',
      hills: 'ХОЛМЫ И СКЛОНЫ',
      river: 'РЕЧНАЯ ПЕРЕПРАВА',
      fork: 'РАЗВИЛКА',
    }[type],
  };
}

export function validateChunkPlan(plan) {
  if (!plan.passable) return { ok: false, reason: 'no clear route' };
  const { gridX, gridZ, width, chunkLength } = WORLD_CONFIG;
  const eps = 1e-5;
  for (let j = 0; j <= gridZ - 1; j++) {
    const z = 20 - (chunkLength * j) / (gridZ - 1);
    const left = plan.heightAt(-width / 2, z),
      right = plan.heightAt(width / 2, z);
    if (!Number.isFinite(left + right)) return { ok: false, reason: 'non-finite terrain' };
  }
  const next = makeChunkPlan(plan.seed, plan.index + 1);
  if (Math.abs(plan.routeAtZ(-20) - next.routeAtZ(20)) > eps) return { ok: false, reason: 'road seam' };
  for (let x = -width / 2; x <= width / 2; x += width / (gridX - 1)) {
    if (Math.abs(plan.heightAt(x, -20) - next.heightAt(x, 20)) > eps)
      return { ok: false, reason: 'terrain seam' };
  }
  return { ok: true };
}

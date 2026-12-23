import { describe, labels, segment } from './Biomes.js';
import { wild } from './Wild.js';
import { makeSimplex2D, mulberry32, smoothstep } from '../world/noise.js';

export const WORLD_CONFIG = Object.freeze({
  width: 50,
  chunkLength: 60,
  activeChunks: 5,
  gridX: 101,
  gridZ: 121,
  heightScale: 32,
  roadWidth: 4.1,
  edgeWidth: 2.8,
});

const hash = (a, b, c = 0) => {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35), 0x27d4eb2d);
  h = Math.imul(h ^ Math.imul((c | 0) + 0x165667b1, 0x7feb352d), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
};
const unitHash = (a, b, c = 0) => hash(a, b, c) / 4294967296;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mod = (x, n) => ((x % n) + n) % n;
const tForZ = (z) => clamp((30 - z) / 60, 0, 1);

function boundaryX(seed, boundary) {
  if ([7, 8, 16, 17].includes(mod(boundary, 20))) return 0;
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

// Each group of 20 has five breaks, seven moderate and six demanding stages.
export const rhythm = [
  'forest',
  'wash',
  'logs',
  'mud',
  'glade',
  'rocky',
  'river',
  'snake',
  'ledge',
  'descent',
  'forest',
  'fork',
  'stairs',
  'hills',
  'mud',
  'glade',
  'jump',
  'logs',
  'river',
  'hills',
];
const levels = [0, 1, 1, 2, 0, 1, 2, 3, 1, 2, 0, 1, 2, 1, 2, 0, 3, 1, 2, 0];
const names = {
  forest: 'Хвойная тропа',
  wash: 'Промоины',
  logs: 'Бурелом',
  mud: 'Грязевая дорога',
  glade: 'Поляна',
  rocky: 'Каменный сад',
  river: 'Большая река',
  snake: 'Серпантин',
  ledge: 'Карниз',
  descent: 'Спуск',
  fork: 'Четыре пути',
  stairs: 'Каменная лестница',
  hills: 'Перевал',
  jump: 'Трамплин',
};
const bell = (t) => Math.exp(-t * t);
const S = (a, b, v) => {
  const u = clamp((v - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
// Rounded switchbacks. Traverse in arc order instead of sorting by longitudinal coordinate.
function hairpins(sign) {
  const points = [];
  function add(x, s) {
    const last = points.at(-1);
    points.push({
      x: x * sign,
      z: 30 - s,
      l: last ? last.l + Math.hypot(x * sign - last.x, 30 - s - last.z) : 0,
    });
  }
  function arc(cx, cy, start, sweep) {
    const n = Math.round(Math.abs(sweep) * 8);
    for (let i = 1; i <= n; i++) {
      const a = start + (sweep * i) / n;
      add(cx + 7 * Math.cos(a), cy + 7 * Math.sin(a));
    }
  }
  const pi = Math.PI;
  add(0, 0);
  add(0, 2);
  arc(7, 2, pi, -pi / 2);
  add(11, 9);
  arc(11, 16, -pi / 2, pi);
  add(-11, 23);
  arc(-11, 30, -pi / 2, -pi);
  add(11, 37);
  arc(11, 44, -pi / 2, pi);
  add(7, 51);
  arc(7, 58, -pi / 2, -pi / 2);
  add(0, 60);
  const len = points.at(-1).l,
    rows = Array.from({ length: 61 }, () => []);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    for (let k = 0; k <= 60; k++)
      if (Math.abs(30 - k - a.z) < 10) rows[k].push({ a, dx, dz, len: b.l - a.l });
  }
  function nearest(x, z) {
    let best = 1000,
      l = 0;
    for (const { a, dx, dz, len } of rows[clamp(Math.round(30 - z), 0, 60)]) {
      const u = x - a.x,
        v = z - a.z,
        f = clamp((u * dx + v * dz) / (len * len), 0, 1),
        d = (u - dx * f) ** 2 + (v - dz * f) ** 2;
      if (d < best) {
        best = d;
        l = a.l + len * f;
      }
    }
    return { d: Math.sqrt(best), l: l / len };
  }
  const line = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      n = Math.ceil(b.l - a.l);
    for (let j = 0; j < n; j++) line.push({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n });
  }
  line.push(points.at(-1));
  return { nearest, line };
}
export function makeChunkPlan(seed, index, options = {}) {
  if (options.travel) options = segment(seed, index, unitHash);
  const slot = mod(index, 20),
    rnd = mulberry32(hash(seed, index, 91)),
    type = options.type ?? rhythm[slot],
    difficulty = options.difficulty ?? levels[slot];
  const sign = rnd() < 0.5 ? -1 : 1,
    bend = type === 'jump' ? 0 : (rnd() * 2 - 1) * 3.6,
    phase = rnd() * 6.28;
  const snake = type === 'snake' ? hairpins(sign) : null;
  const crossing = type === 'river' && options.type;
  const flow =
    options.flow ??
    sign * ([0.2, 0.6, 1.2, 2][difficulty] + unitHash(seed, index, 83) * [0.4, 0.6, 0.8, 1][difficulty]);
  const riverZ = options.straight && crossing ? 0 : type === 'river' ? (rnd() - 0.5) * 3 : null,
    span = riverZ === null ? 0 : (options.span ?? 10 + randInt(15));
  function randInt(max) {
    return Math.floor(rnd() * (max + 1));
  }
  const offsets =
    type === 'fork'
      ? [0, -7, 7, 13]
      : type === 'river'
        ? [0, -9, 9]
        : ['mud', 'rocky', 'wash', 'stairs', 'logs'].includes(type)
          ? [0, 9 * sign]
          : [0];
  const env = (z) => S(28, 8, Math.abs(z));
  function routeAtZ(z, b = 0) {
    if (snake) return snake.line.reduce((a, p) => (Math.abs(z - p.z) < Math.abs(z - a.z) ? p : a)).x;
    if (options.straight) return (offsets[b] || 0) * env(z);
    const base = primaryX(seed, index, bend, z) + (options.roadOffset?.(z) ?? 0);
    return base + (type === 'ledge' ? sign * 9 : offsets[b] || 0) * env(z);
  }
  function near(x, z) {
    if (snake) return { ...snake.nearest(x, z), b: 0, w: 2.45 };
    let dx = x - routeAtZ(z),
      b = 0;
    for (let i = 1; i < offsets.length; i++) {
      const v = x - routeAtZ(z, i);
      if (Math.abs(v) < Math.abs(dx)) {
        dx = v;
        b = i;
      }
    }
    return { d: Math.abs(dx), dx, b, w: b ? 1.75 : type === 'ledge' ? 1.88 : 2.16 };
  }
  const lines = snake
    ? [snake.line]
    : offsets.map((_, b) => Array.from({ length: 61 }, (_, k) => ({ x: routeAtZ(30 - k, b), z: 30 - k })));
  const pools = [],
    logs = [],
    rocks = [],
    trees = [];
  const muddy = (x, z, n) =>
    (type === 'mud' && Math.abs(z) < 17 && n.d < 6 && (!n.b || Math.sin(z * 0.8 + x) > 0.74)) ||
    (type === 'fork' && n.b === 1 && Math.abs(z) < 12) ||
    (type === 'logs' && Math.abs(z + 8) < 3 && n.d < 3) ||
    (type === 'river' && Math.abs(Math.abs(z - riverZ) - span / 2) < 2.6);
  function ground(x, z, n = near(x, z)) {
    const s = 30 - z,
      t = s / 60,
      Z = z - index * 60,
      window = S(0, 6, 30 - Math.abs(z)),
      { d, b, dx = 0 } = n;
    const side = S(2, 8, d) * window;
    let h =
      0.86 +
      3.9 * S(20, 25, Math.abs(x)) +
      0.098 * Math.sin(0.74 * x + Z * 0.43) +
      0.064 * Math.sin(Z * 0.89 - x * 0.47);
    h += side * (1.1 + 1.04 * Math.sin(x * 0.36 + phase) * Math.cos(z * 0.29));
    let f = 0.27 * Math.sin(s * 0.38 + phase) + 0.063 * Math.sin(x * 1.87 + s * 0.82);
    if (snake) {
      const grade = 16 * clamp((n.l - 0.022) / 0.956, 0, 1);
      h += 16 * S(0, 1, t) + (grade - 16 * S(0, 1, t)) * S(7, 2.45, d) * S(0, 2, 30 - Math.abs(z));
      f = 0.09 * Math.sin(70 * n.l) + 0.055 * Math.sin(x * 3 + z);
    } else if (type === 'ledge') {
      h += 16;
      f += sign * dx > 1.98 ? -11 * S(2, 8, d) : 5 * S(2, 9, d);
    } else if (type === 'descent') {
      h += 16 * (1 - S(4, 56, s));
      f += 0.24 * Math.sin(s * 0.73);
    } else if (type === 'hills')
      f +=
        S(4, 11, 30 - Math.abs(z)) *
        (1.76 * Math.sin((s - 6) * 0.134) + 0.13 * Math.sin(0.6 * s) * Math.sin(x));
    else if (type === 'jump') {
      // At 11.1 m/s the lip leads to a flight of roughly 7 metres.
      h += (0.86 - h) * S(0, 7, 30 - Math.abs(z)) * S(6, 3, d);
      f = 1.12 * clamp((s - 19) / 7, 0, 1) ** 1.38 * (1 - S(26, 30, s)) + 0.27 * bell((s - 31) / 5);
    } else if (type === 'river') {
      const edge = Math.abs(z - riverZ) - span / 2;
      const depth = crossing
        ? [options.depth ?? 0.46 + 0.14 * difficulty, 0.33, 0.55][b] +
          0.08 * Math.sin(z * 1.3 + x) +
          (b ? 0 : 0.28 * bell((z - riverZ + span / 2 - 2 + 0.32 * dx) / 1.4))
        : [0.33, 0.71, 0.5][b] + 0.09 * Math.sin(x * 2 + s) * Math.sin(s * 2) + 0.06 * Math.cos(x * 4);
      const bed = 0.34 - depth - 0.64 * S(1.9, 5, d) + 0.075 * Math.cos(x * 2.1 + z * 2);
      h +=
        (bed - h) *
        S(crossing ? (b === 1 ? 5 : z < riverZ ? 1.45 : 3.7) : b ? 2.7 : 4.5, -1.3, edge) *
        S(24, 20, Math.abs(x));
      f *= S(1, 6, edge);
      if (crossing && z < riverZ && b !== 1) f += 0.18 * bell((edge - 1.6 + 0.38 * dx) / 0.58);
    } else if (type === 'stairs') {
      for (let j = 0; j < 13; j++)
        f += (b ? 0.16 : 0.24) * S(12 + 1.65 * j, 12 + 1.65 * j + (b ? 1.52 : 0.52), s + 0.23 * dx);
      f *= 1 - S(37, 57, s);
    } else if (type === 'fork') {
      f += [4.9, 0.25, 2.35, 1.1][b] * bell(z / (b ? 12 : 8)) * S(6, 2, d) * env(z);
    }
    if (type === 'mud' || (type === 'fork' && b === 1)) {
      // Mud starts as irregular wet ground; tyre-shaped ruts belong to Soil.
      f += S(21, 13, Math.abs(z)) * (0.11 * Math.sin(z * 0.87 + x) * 0.6 - 0.12 * bell(z / 12));
    }
    if (type === 'wash' || type === 'logs') {
      const skew = dx * (0.6 + 0.26 * Math.sin(phase));
      const cut = bell((z - 6 - skew) / 0.91) + 0.87 * bell((z + 10 + skew) / 1.15);
      f -= (b ? 0.19 : 0.44) * cut * S(3.2, 1.5, d);
      f -= 0.29 * bell((d - 1.46) / 0.45) * S(19, 4, Math.abs(z));
      if (type === 'wash') f -= 0.39 * bell((z + 2) / 1.36) * bell((dx + 0.79) / 0.8);
    }
    if (type === 'rocky' || (type === 'fork' && b === 2)) {
      const grit = Math.sin(x * 4 + phase) * Math.cos(3.4 * z) + 0.6 * Math.cos(x * 2.5 - 4.5 * z);
      f += S(22, 15, Math.abs(z)) * S(4, 2, d) * (0.14 + grit * (type === 'rocky' && b ? 0.055 : 0.117));
    }
    return h + window * f;
  }
  if (['forest', 'glade', 'wash', 'mud', 'logs'].includes(type)) {
    for (let j = 0; j < 4; j++) {
      const z = 20 - j * 13 - rnd() * 3,
        x = routeAtZ(z) + (j % 2 ? -0.8 : 0.8);
      pools.push({
        x,
        z,
        rx: j === 2 ? 1.9 : 0.67 + rnd() * 0.49,
        rz: 1.23 + rnd() * 1.69,
        y: ground(x, z) - 0.035,
      });
    }
  }
  function heightAt(x, z, n = near(x, z)) {
    let h = ground(x, z, n);
    for (const p of pools) {
      const q = ((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2;
      if (q < 1.9) h += (p.y - 0.13 + 0.22 * q - h) * S(1.9, 0.48, q);
    }
    return h;
  }
  function surface(x, z, y, n = near(x, z)) {
    if (riverZ !== null && Math.abs(z - riverZ) < span / 2 + 2 && y < 0.38) return 'water';
    if (
      pools.some(
        (p) =>
          Math.abs(p.z - z) < p.rz &&
          y < p.y + 0.025 &&
          ((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2 < 1,
      )
    )
      return 'water';
    if (muddy(x, z, n)) return 'mud';
    if (n.d > n.w + 0.38) return 'grass';
    return type === 'rocky' || type === 'stairs' || (type === 'fork' && n.b === 2) ? 'rock' : 'dirt';
  }
  if (type === 'logs' || type === 'mud') {
    for (const z of type === 'logs' ? [15, 1, -1, -8, -15] : [-13]) {
      const x = routeAtZ(z),
        r = 0.078 + rnd() * (type === 'mud' ? 0.03 : 0.078),
        angle = z === 1 ? 0 : sign * (0.17 + rnd() * 0.34);
      logs.push({ x, z, y: heightAt(x, z) + r * 0.69, r, angle, length: 4.45 });
    }
  }
  if (type === 'rocky' || type === 'fork') {
    for (let i = 0; i < 48; i++) {
      const z = 17.5 - i * 0.74,
        x = routeAtZ(z, type === 'fork' ? 2 : 0) + 1.86 * Math.sin(phase + i * 2.31);
      const radius = 0.08 + rnd() ** 2 * 0.32;
      rocks.push({ x, z, radius, sunk: 0.5 });
    }
  }

  for (let i = 0; i < 140 && trees.length < (type === 'glade' ? 20 : 46); i++) {
    const x = rnd() * 43 - 21.5,
      z = rnd() * 56 - 28;
    if (
      near(x, z).d < 3.7 ||
      (riverZ !== null && Math.abs(z - riverZ) < span / 2 + 2) ||
      trees.some((a) => (x - a.x) ** 2 + (z - a.z) ** 2 < 5)
    )
      continue;
    trees.push({ x, z, radius: 0.19 + rnd() * 0.12, height: 5.7 + rnd() * 5 });
  }
  for (let i = 0; i < 10; i++) {
    const x = randInt(2) ? 18 + rnd() * 3 : -18 - rnd() * 3,
      z = rnd() * 54 - 27;
    if (near(x, z).d > 4) rocks.push({ x, z, radius: 0.45 + rnd() * 0.76, sunk: 0.24 });
  }
  const plan = {
    seed,
    index,
    type,
    phase,
    label: names[type],
    difficulty,
    routeAtZ,
    lines,
    near,
    heightAt,
    riverZ,
    span,
    pools,
    trees,
    rocks,
    logs,
    muddy,
    surface,
  };
  if (type === 'river' && !crossing) {
    plan.spec = { type, flow };
    plan.flow = flow;
  }
  if (crossing) {
    const soft = options.soft ?? difficulty >= 2;
    plan.spec = { type, flow, soft };
    plan.flow = flow;
    plan.muddy = (x, z, n = near(x, z)) =>
      soft && n.b === 0 && n.d < 2.6 && Math.abs(z - riverZ) < span / 2 + 3;
    plan.soilAt = () => ({ depth: 0.16, moisture: 1, bearing: 1, grip: 1 });
    plan.limit = () => 0.16;
    for (const z of [riverZ - span / 2 - 4, riverZ + span / 2 + 4])
      trees.push({ x: routeAtZ(z) + 3.3, z, radius: 0.28, height: 7 });
    for (const side of [-1, 1])
      rocks.push({ x: routeAtZ(riverZ) + side * 4.6, z: riverZ, radius: 1.55, sunk: 0.03 });
  }
  if (labels[type] && type !== 'river') {
    const spec = { ...describe(type, difficulty, mulberry32(hash(seed, index, 214))), ...options };
    return wild(plan, spec, options.straight);
  }
  return plan;
}
// Conservative centreline screening, followed by solver runs in tools/drive.mjs.
export function validateChunkPlan(p) {
  const wheelbase = 2.794,
    halfWidth = 1.06,
    turn = wheelbase / Math.tan(0.62),
    clearance = 0.245;
  const errors = p.lines.map((line) => {
    let prev = null,
      lastAngle = null;
    for (const { x, z } of line) {
      const n = p.near(x, z),
        y = p.heightAt(x, z, n);
      if (!Number.isFinite(y) || Math.abs(x) > 23 || n.w < halfWidth + 0.28 || n.d > n.w - halfWidth)
        return 'width';
      if (p.trees.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (halfWidth + t.radius + 0.32) ** 2))
        return 'tree';
      if (
        p.rocks.some(
          (r) =>
            (x - r.x) ** 2 + (z - r.z) ** 2 < (halfWidth + r.radius) ** 2 &&
            r.radius * (1 - r.sunk) > clearance + 0.055,
        )
      )
        return 'boulder';
      if (p.logs.some((l) => l.r * 1.69 > clearance + 0.055)) return 'log';
      if (p.riverZ !== null && 0.34 - y > 0.82) return 'ford';
      if (prev) {
        const dx = x - prev.x,
          dz = z - prev.z,
          l = Math.hypot(dx, dz);
        if (l > 1.9 || Math.abs(y - prev.y) > l * 0.87) return 'grade';
        const a = Math.atan2(dx, -dz);
        if (
          lastAngle !== null &&
          Math.abs(Math.atan2(Math.sin(a - lastAngle), Math.cos(a - lastAngle))) > l / (turn * 0.91)
        )
          return 'turn';
        const left = p.heightAt(x + (0.78 * dz) / l, z - (0.78 * dx) / l),
          right = p.heightAt(x - (0.78 * dz) / l, z + (0.78 * dx) / l);
        if (Math.abs(left - right) > 0.95) return 'bank';
        lastAngle = a;
      }
      prev = { x, z, y };
    }
    return null;
  });
  return { ok: errors.includes(null), errors };
}

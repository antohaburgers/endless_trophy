import { wetlands } from './Wetlands.js';
import { labels } from './Biomes.js';
const { abs, sin, cos, exp, min, max, tan, PI } = Math;
const rad = PI / 180;
function ramp(a, b, x) {
  const u = max(0, min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
const bell = (x) => exp(-x * x);
export function wild(plan, spec, lab = false) {
  const { type, grade, camber, width, variant, direction: sign, rough, difficulty } = spec;
  const { phase: p, routeAtZ: base, heightAt: H, trees, rocks, logs, pools } = plan;
  const hill = ['climb', 'crag', 'mire'].includes(type);
  const twist = type === 'narrow' && !lab;
  // The bake revisits the same 121 rows for every column.
  const row = Array.from({ length: 121 }, (_, i) => base(30 - i * 0.5));
  const centre = (z) => row[(30 - z) * 2] ?? base(z);
  const main = (z) => centre(z) + (twist ? sign * 2.35 * sin(0.26 * z) * ramp(22, 9, abs(z)) : 0);
  const bypass = (z) => centre(z) - sign * 10 * ramp(28, 9, abs(z));
  const route = (z, b = 0) => (b ? bypass(z) : main(z));
  function near(x, z) {
    let dx = x - main(z);
    const alt = x - bypass(z),
      b = +(abs(alt) < abs(dx));
    if (b) dx = alt;
    return {
      b,
      dx,
      d: abs(dx),
      w: b ? 2.3 : type === 'narrow' ? 2.1 + (width / 2 - 2.1) * ramp(20, 10, abs(z)) : 2.1,
    };
  }
  function height(x, z, n = near(x, z)) {
    const { d, dx, b } = n,
      az = abs(z);
    const edge = ramp(29, 20, az),
      lane = ramp(5.5, 2.1, abs(x - main(z))) * ramp(18, 12, az);
    const raw = H(x, z);
    if (!edge) return raw;
    const floor = 0.86 + 0.06 * sin(z * 0.44 + p) + 0.055 * cos(x * 0.68 + z * 0.5);
    let y = raw + (floor - raw) * edge * ramp(7, 2, d);
    let delta = 0;
    if (type === 'field') {
      const meadow =
        0.86 +
        0.59 * sin(0.24 * x + p) * cos(0.22 * z) +
        0.27 * sin(z * 0.49 + x * 0.26) -
        0.23 * bell((z - 4 + 0.7 * x) / 0.84) +
        0.075 * sin(x * 3 + z * 2);
      return raw + (meadow - raw) * edge * ramp(23, 17, abs(x));
    }
    if (hill) {
      // A linear ramp with a flat summit and a longer return face.
      const run = lab ? 9 : variant === 1 ? 7 : 12;
      const slope = tan(grade * rad);
      const u = max(0, min(run, 11 - z));
      let h = u * slope;
      if (!lab && variant === 2) h = slope * (min(u, 4) + max(0, u - 6));
      if (!lab && variant >= 3) h += slope * 0.48 * sin((PI * u) / run) * (variant === 3 ? 1 : -1);
      const envelope = ramp(26, 12, az) * ramp(8, 3, abs(x - main(z)));
      y += (0.86 + h - y) * envelope * ramp(1.95, 5.5, abs(x - bypass(z)));
      if (type === 'crag') delta += 0.19 * sin(z * 2.5 + x * 0.8) + 0.11 * cos(4 * x - 1.6 * z);
      if (type === 'mire') delta += 0.14 * cos(3.2 * dx) * sin(z * 0.54);
    }
    if (type === 'bank' || (twist && variant > 1))
      delta += sign * max(-2, min(2, x - main(z))) * tan(camber * rad);
    if (type === 'haul') {
      const gauge = 0.88 + 0.16 * sin(0.26 * z + p),
        side = dx > 0 ? 1 : -1;
      const rut = 0.15 + (0.45 + (difficulty === 3 ? 0.2 : 0)) * (0.5 + 0.5 * cos(0.48 * z + side * 1.6 + p));
      delta +=
        (0.29 + 0.13 * sin(0.38 * z)) * bell(dx / 0.46) -
        rut * bell((d - gauge) / (0.39 + 0.08 * sin(0.63 * z)));
      delta -= 0.29 * bell((d - 2.1) / 0.4) * (0.5 + 0.5 * cos(z));
      if (rough) delta += 0.42 * sin(0.36 * z);
    }
    if (type === 'scour' || type === 'haul' || type === 'crag' || twist) {
      delta -= 0.47 * bell((z - 5 + 0.63 * dx) / 0.76) + 0.34 * bell((z + 4 - 0.78 * dx) / 0.98);
      delta += 0.14 * sin(z * 1.48) * sin(dx * 1.7);
      if (twist) delta -= 0.53 * ramp(width / 2, width / 2 + 0.5, sign * dx);
    }
    return y + lane * delta;
  }
  const woods = trees.filter((t) => near(t.x, t.z).d > 4.5);
  trees.length = rocks.length = logs.length = pools.length = 0;
  Object.assign(plan, {
    spec,
    near,
    heightAt: height,
    routeAtZ: route,
    label: labels[type],
    lines: [0, 1].map((b) => Array.from({ length: 61 }, (_, i) => ({ x: route(30 - i, b), z: 30 - i }))),
    muddy: () => false,
    surface: (x, z, y, n = near(x, z)) => (n.d > n.w ? 'grass' : type === 'crag' ? 'rock' : 'dirt'),
  });
  trees.push(...woods);
  const tree = (x, z, radius = 0.25) => trees.push({ x, z, radius, height: 6 + 2 * cos(z) });
  for (const z of [13, 5, -4, -12, -19]) tree(main(z) + sign * 3.1, z);
  if (type === 'narrow')
    for (let z = 9; z >= -9; z -= 3)
      for (const side of [-1, 1]) {
        if (variant % 2 && !lab) rocks.push({ x: main(z) + side * (width / 2 + 1), z, radius: 1, sunk: 0 });
        else tree(main(z) + side * (width / 2 + 0.28), z, 0.28);
      }
  if (type === 'haul' || type === 'crag') {
    for (const z of [8, -6]) {
      const x = main(z) + 0.36;
      logs.push({ x, z, y: height(x, z) + 0.04, length: 2.7, r: 0.106, angle: 0.28 * sign });
    }
    for (let i = 0; i < 11; i++) {
      const z = 10 - i * 1.8;
      rocks.push({ x: main(z) + 1.55 * sin(i * 3.7 + p), z, radius: 0.16 + 0.12 * cos(i), sunk: 0.27 });
    }
  }
  if (type === 'field') {
    trees.splice(7);
    const damp = (x, z) => height(x, z) < 0.62;
    plan.muddy = (x, z) => abs(z) < 18 && abs(x) < 14 && height(x, z) < 0.27;
    plan.limit = () => 0.085;
    plan.surface = (x, z, y, n = near(x, z)) =>
      plan.muddy(x, z) ? 'mud' : n.d < 0.76 ? 'dirt' : damp(x, z) ? 'damp' : 'grass';
  }
  if (['haul', 'pond', 'deep', 'bog', 'mire'].includes(type)) return wetlands(plan);
  return plan;
}

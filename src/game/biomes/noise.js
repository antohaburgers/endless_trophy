// Adapted from threejs-biomes noise.ts (Apache-2.0). Numeric terrain functions only.
export function hash4(a, b, c, d) {
  let h =
    Math.imul(a | 0, 0x27d4eb2d) ^
    Math.imul(b | 0, 0x165667b1) ^
    Math.imul(c | 0, 0x9e3779b1) ^
    Math.imul(d | 0, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const G = [
  [1, 1, 0],
  [-1, 1, 0],
  [1, -1, 0],
  [-1, -1, 0],
  [1, 0, 1],
  [-1, 0, 1],
  [1, 0, -1],
  [-1, 0, -1],
  [0, 1, 1],
  [0, -1, 1],
  [0, 1, -1],
  [0, -1, -1],
  [1, 1, 0],
  [-1, 1, 0],
  [0, -1, 1],
  [0, -1, -1],
];
const GX = new Float64Array(G.map((g) => g[0]));
const GY = new Float64Array(G.map((g) => g[1]));
const GZ = new Float64Array(G.map((g) => g[2]));
const NORM = 0.95;
function lerpGrad(ux, uy, uz, ga, gb, gc, gd, ge, gf, gg, gh) {
  return (
    ga +
    ux * (gb - ga) +
    uy * (gc - ga) +
    uz * (ge - ga) +
    ux * uy * (ga - gb - gc + gd) +
    uy * uz * (ga - gc - ge + gg) +
    uz * ux * (ga - gb - ge + gf) +
    ux * uy * uz * (-ga + gb + gc - gd + ge - gf - gg + gh)
  );
}
export function gradientNoise(
  seed,
  x,
  y,
  z,
  out = {
    value: 0,
    dx: 0,
    dy: 0,
    dz: 0,
  },
) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const wx = x - ix,
    wy = y - iy,
    wz = z - iz;
  const ux = wx * wx * wx * (wx * (wx * 6 - 15) + 10);
  const uy = wy * wy * wy * (wy * (wy * 6 - 15) + 10);
  const uz = wz * wz * wz * (wz * (wz * 6 - 15) + 10);
  const dux = 30 * wx * wx * (wx * (wx - 2) + 1);
  const duy = 30 * wy * wy * (wy * (wy - 2) + 1);
  const duz = 30 * wz * wz * (wz * (wz - 2) + 1);
  const a = hash4(ix, iy, iz, seed) & 15,
    b = hash4(ix + 1, iy, iz, seed) & 15;
  const c = hash4(ix, iy + 1, iz, seed) & 15,
    d = hash4(ix + 1, iy + 1, iz, seed) & 15;
  const e = hash4(ix, iy, iz + 1, seed) & 15,
    f = hash4(ix + 1, iy, iz + 1, seed) & 15;
  const g = hash4(ix, iy + 1, iz + 1, seed) & 15,
    h = hash4(ix + 1, iy + 1, iz + 1, seed) & 15;
  const va = GX[a] * wx + GY[a] * wy + GZ[a] * wz;
  const vb = GX[b] * (wx - 1) + GY[b] * wy + GZ[b] * wz;
  const vc = GX[c] * wx + GY[c] * (wy - 1) + GZ[c] * wz;
  const vd = GX[d] * (wx - 1) + GY[d] * (wy - 1) + GZ[d] * wz;
  const ve = GX[e] * wx + GY[e] * wy + GZ[e] * (wz - 1);
  const vf = GX[f] * (wx - 1) + GY[f] * wy + GZ[f] * (wz - 1);
  const vg = GX[g] * wx + GY[g] * (wy - 1) + GZ[g] * (wz - 1);
  const vh = GX[h] * (wx - 1) + GY[h] * (wy - 1) + GZ[h] * (wz - 1);
  const k1 = vb - va,
    k2 = vc - va,
    k3 = ve - va;
  const k4 = va - vb - vc + vd,
    k5 = va - vc - ve + vg,
    k6 = va - vb - ve + vf;
  const k7 = -va + vb + vc - vd + ve - vf - vg + vh;
  out.value =
    (va + ux * k1 + uy * k2 + uz * k3 + ux * uy * k4 + uy * uz * k5 + uz * ux * k6 + ux * uy * uz * k7) *
    NORM;
  out.dx =
    (lerpGrad(ux, uy, uz, GX[a], GX[b], GX[c], GX[d], GX[e], GX[f], GX[g], GX[h]) +
      dux * (k1 + uy * k4 + uz * k6 + uy * uz * k7)) *
    NORM;
  out.dy =
    (lerpGrad(ux, uy, uz, GY[a], GY[b], GY[c], GY[d], GY[e], GY[f], GY[g], GY[h]) +
      duy * (k2 + uz * k5 + ux * k4 + uz * ux * k7)) *
    NORM;
  out.dz =
    (lerpGrad(ux, uy, uz, GZ[a], GZ[b], GZ[c], GZ[d], GZ[e], GZ[f], GZ[g], GZ[h]) +
      duz * (k3 + ux * k6 + uy * k5 + ux * uy * k7)) *
    NORM;
  return out;
}
export function noise3(seed, x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const wx = x - ix,
    wy = y - iy,
    wz = z - iz;
  const ux = wx * wx * wx * (wx * (wx * 6 - 15) + 10);
  const uy = wy * wy * wy * (wy * (wy * 6 - 15) + 10);
  const uz = wz * wz * wz * (wz * (wz * 6 - 15) + 10);
  let g = hash4(ix, iy, iz, seed) & 15;
  const va = GX[g] * wx + GY[g] * wy + GZ[g] * wz;
  g = hash4(ix + 1, iy, iz, seed) & 15;
  const vb = GX[g] * (wx - 1) + GY[g] * wy + GZ[g] * wz;
  g = hash4(ix, iy + 1, iz, seed) & 15;
  const vc = GX[g] * wx + GY[g] * (wy - 1) + GZ[g] * wz;
  g = hash4(ix + 1, iy + 1, iz, seed) & 15;
  const vd = GX[g] * (wx - 1) + GY[g] * (wy - 1) + GZ[g] * wz;
  g = hash4(ix, iy, iz + 1, seed) & 15;
  const ve = GX[g] * wx + GY[g] * wy + GZ[g] * (wz - 1);
  g = hash4(ix + 1, iy, iz + 1, seed) & 15;
  const vf = GX[g] * (wx - 1) + GY[g] * wy + GZ[g] * (wz - 1);
  g = hash4(ix, iy + 1, iz + 1, seed) & 15;
  const vg = GX[g] * wx + GY[g] * (wy - 1) + GZ[g] * (wz - 1);
  g = hash4(ix + 1, iy + 1, iz + 1, seed) & 15;
  const vh = GX[g] * (wx - 1) + GY[g] * (wy - 1) + GZ[g] * (wz - 1);
  const x00 = va + ux * (vb - va),
    x10 = vc + ux * (vd - vc),
    x01 = ve + ux * (vf - ve),
    x11 = vg + ux * (vh - vg);
  const y0 = x00 + uy * (x10 - x00),
    y1 = x01 + uy * (x11 - x01);
  return (y0 + uz * (y1 - y0)) * NORM;
}
const scratch = {
  value: 0,
  dx: 0,
  dy: 0,
  dz: 0,
};
export function visibleOctaves(o, minWavelength) {
  if (!(minWavelength > 0)) return o.octaves;
  const n = Math.floor(Math.log(1 / (o.frequency * minWavelength)) / Math.log(o.lacunarity)) + 1;
  return Math.max(0, Math.min(o.octaves, n));
}
export function fbm(seed, x, y, z, o, minWavelength = 0) {
  const octaves = visibleOctaves(o, minWavelength);
  let sum = 0,
    amp = 1,
    norm = 0,
    f = o.frequency;
  for (let i = 0; i < o.octaves; i++) {
    if (i < octaves) sum += amp * noise3(seed + i * 1013, x * f, y * f, z * f);
    norm += amp;
    amp *= o.gain;
    f *= o.lacunarity;
  }
  return sum / norm;
}
export function ridged(seed, x, y, z, o, sharpness = 2, minWavelength = 0) {
  const octaves = visibleOctaves(o, minWavelength);
  let sum = 0,
    amp = 1,
    norm = 0,
    weight = 1,
    f = o.frequency;
  for (let i = 0; i < o.octaves; i++) {
    if (i < octaves) {
      let n = 1 - Math.abs(noise3(seed + i * 2027, x * f, y * f, z * f));
      n = Math.max(n, 0) ** sharpness * weight;
      weight = Math.min(1, Math.max(0, n * 1.5));
      sum += n * amp;
    }
    norm += amp;
    amp *= o.gain;
    f *= o.lacunarity;
  }
  return sum / norm;
}
export function erodedFbm(seed, x, y, z, o, erosion = 1, minWavelength = 0) {
  const octaves = visibleOctaves(o, minWavelength);
  let sum = 0,
    amp = 1,
    norm = 0,
    dx = 0,
    dy = 0,
    dz = 0,
    f = o.frequency;
  for (let i = 0; i < o.octaves; i++) {
    if (i < octaves) {
      const n = gradientNoise(seed + i * 3001, x * f, y * f, z * f, scratch);
      dx += n.dx;
      dy += n.dy;
      dz += n.dz;
      sum += (amp * n.value) / (1 + erosion * (dx * dx + dy * dy + dz * dz));
    }
    norm += amp;
    amp *= o.gain;
    f *= o.lacunarity;
  }
  return sum / norm;
}
export function warp(seed, x, y, z, frequency, amount, out = [0, 0, 0]) {
  const o = {
    frequency,
    octaves: 2,
    lacunarity: 2,
    gain: 0.5,
  };
  out[0] = x + amount * fbm(seed + 17, x, y, z, o);
  out[1] = y + amount * fbm(seed + 31, x + 5.2, y + 1.3, z + 7.1, o);
  out[2] = z + amount * fbm(seed + 47, x - 3.7, y + 9.2, z - 2.8, o);
  return out;
}
export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
export function clamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x;
}

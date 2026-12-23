// Adapted from threejs-biomes World.sampleAt and weighBiomes (Apache-2.0).
// Plane-only sample, metre-scale regional settings, three temperate climate targets.
import { fbm, erodedFbm, ridged, warp, smoothstep, clamp, lerp } from './noise.js';
const fractal = (scale, octaves) => ({ frequency: 1 / scale, octaves, gain: 0.5, lacunarity: 2 });
const continent = fractal(380, 4),
  erosion = fractal(230, 3),
  ranges = fractal(310, 3);
const mountain = fractal(145, 4),
  hills = fractal(95, 4),
  rivers = fractal(190, 3);
const climate = fractal(220, 3),
  temperature = fractal(450, 3);
const spread = (v) => clamp(2.6 * v, -1, 1);
const targets = [
  [11, 0.33, 0.05],
  [8, 0.51, 0.42],
  [6, 0.69, 0.94],
];
export const riverLevel = 1.4;
const spacing = 5,
  columns = 63,
  rows = 13,
  channels = 6;
export function bakeGeography(seed, index) {
  const values = new Float32Array(columns * rows * channels),
    q = [0, 0, 0],
    y = 137.31;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const x = (i - 31) * spacing,
        z = 30 - j * spacing - index * 60;
      warp(seed + 101, x, y, z, 1 / 646, 152, q);
      const base = 8 + 5 * fbm(seed + 1, ...q, continent);
      const e = 0.5 + 0.5 * spread(fbm(seed + 2, x, y, z, erosion));
      const range =
        smoothstep(0.44, 0.69, 0.5 + 0.5 * spread(fbm(seed + 3, x, y, z, ranges))) * (1 - 0.75 * e);
      const relief =
        27 * range * ridged(seed + 4, x, y, z, mountain, 2) +
        15 * erodedFbm(seed + 5, x, y, z, hills, 1.5) * (0.35 + 0.65 * (1 - e));
      warp(seed + 201, x, y, z, 1 / 152, 66.5, q);
      const signedChannel = fbm(seed + 7, ...q, rivers);
      const channel = Math.abs(signedChannel);
      const valley = smoothstep(0.17, 0, channel),
        river = smoothstep(0.063, 0.018, channel);
      const high = Math.max(2.7, base + relief);
      const height = lerp(lerp(high, riverLevel + 1.1, valley), riverLevel - 0.96, river);
      const wet = clamp(0.5 + 0.47 * spread(fbm(seed + 9, x, y, z, climate)) + 0.23 * valley, 0, 1);
      const temp = 9 + 4 * spread(fbm(seed + 8, x, y, z, temperature));
      let total = 0,
        forest = 0;
      for (const [t, m, cover] of targets) {
        const w = Math.exp(-(((temp - t) / 25) ** 2 + ((wet - m) / 0.45) ** 2) / 0.18);
        total += w;
        forest += cover * w;
      }
      const k = (j * columns + i) * channels;
      values.set([height, wet, forest / total, valley, river, signedChannel], k);
    }
  return values;
}
export function geography(values) {
  return (x, z, channel = 0) => {
    const u = clamp(x / spacing + 31, 0, columns - 1),
      v = clamp((30 - z) / spacing, 0, rows - 1);
    const i = Math.min(columns - 2, Math.floor(u)),
      j = Math.min(rows - 2, Math.floor(v));
    const k = (j * columns + i) * channels + channel,
      next = k + columns * channels;
    return lerp(
      lerp(values[k], values[k + channels], u - i),
      lerp(values[next], values[next + channels], u - i),
      v - j,
    );
  };
}

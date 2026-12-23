import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function workshop(P) {
  const root = new T.Group(),
    parts = [];
  const paint = P.paint ?? 0x116044,
    highlight = paint === 0x116044 ? 0x277e59 : new T.Color(paint).multiplyScalar(1.35),
    trim = 0x182529,
    glass = 0x264052,
    steel = 0xbac6b7,
    rubber = 0x24262d,
    amber = 0xffaf38;
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.54 });
  function add(geo, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const color = new T.Color(c),
      a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) color.toArray(a, i);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    parts.push(g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z));
  }
  const box = (c, x, y, z, w, h, l, r = 0, rx = 0, ry = 0, rz = 0) =>
    add(r ? new RoundedBoxGeometry(w, h, l, 1, r) : new T.BoxGeometry(w, h, l), c, x, y, z, rx, ry, rz);
  const tube = (c, x, y, z, r, l, rz = 0, rx = 0) =>
    add(new T.CylinderGeometry(r, r, l, 16), c, x, y, z, rx, 0, rz);
  function bake() {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    parts.length = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  const pi = Math.PI,
    half = pi / 2;
  return { root, box, tube, add, bake, paint, highlight, trim, glass, steel, rubber, amber, half, pi };
}
export function cruiser(P) {
  const { root, box, tube, add, bake, paint, highlight, trim, glass, steel, rubber, amber, half, pi } =
    workshop(P);
  // Ladder frame and panels between the actual axle cutouts
  box(trim, 0, 0.65, 0.1, 1.24, 0.24, 4.15, 0.05);
  box(paint, 0, 1.17, 0.16, 1.76, 0.34, 4.32, 0.045);
  box(highlight, 0, 1.335, -1.36, 1.71, 0.095, 1.28, 0.045);
  box(paint, 0, 1.385, -1.35, 1.14, 0.036, 0.98, 0.017);
  for (const [z, l] of [
    [0, 1.81],
    [2.1, 0.44],
    [-1.95, 0.13],
  ])
    box(paint, 0, 0.85, z, 1.76, 0.38, l, 0.03);
  box(paint, 0, 1.61, 0.93, 1.68, 0.62, 2.79, 0.05);
  box(glass, 0, 1.62, -0.61, 1.61, 0.64, 0.075, 0.025, 0.44);
  box(paint, 0, 1.94, 0.924, 1.78, 0.115, 2.91, 0.05);
  box(highlight, 0, 1.99, 0.924, 1.61, 0.055, 2.78, 0.025);
  for (let i = -2; i <= 2; i++) box(paint, i * 0.26, 2.02, 1, 0.035, 0.016, 2.27);
  box(trim, 0, 1.115, -2.013, 1.72, 0.425, 0.084, 0.04);
  for (let k = 0; k < 5; k++) box(steel, 0, 1.005 + k * 0.058, -2.06, 0.89, 0.025, 0.035);
  box(trim, 0, 1.13, -2.09, 0.32, 0.116, 0.044);
  box(steel, 0, 1.13, -2.118, 0.22, 0.042, 0.01);
  box(trim, 0, 0.705, -2.11, 1.97, 0.25, 0.225, 0.04);
  box(steel, 0, 0.66, -2.23, 0.61, 0.15, 0.022);
  box(trim, 0, 0.651, 2.403, 1.91, 0.18, 0.18, 0.035);
  box(trim, 0, 1.61, 2.33, 1.56, 0.52, 0.04);
  box(steel, -0.48, 0.98, 2.34, 0.41, 0.134, 0.04);
  for (const d of [-1, 1]) {
    box(paint, d * 0.815, 1.61, -0.62, 0.086, 0.68, 0.085, 0.02, 0.44);
    box(glass, d * 0.39, 1.61, 2.356, 0.71, 0.45, 0.026);
    box(0xdb3421, d * 0.809, 0.954, 2.346, 0.115, 0.32, 0.06, 0.024);
    box(amber, d * 0.81, 1.05, 2.381, 0.105, 0.082, 0.02);
    tube(steel, d * 0.638, 1.14, -2.06, 0.167, 0.065, 0, half);
    tube(0xfff1be, d * 0.638, 1.14, -2.101, 0.13, 0.036, 0, half);
    box(amber, d * 0.822, 1.135, -2.046, 0.086, 0.23, 0.09, 0.02);
    box(trim, d * 0.545, 0.976, -2.172, 0.066, 0.4, 0.07);
    box(steel, d * 0.904, 0.591, 0, 0.165, 0.065, 1.83);
    box(trim, d * 0.95, 1.42, -0.573, 0.24, 0.054, 0.055);
    box(trim, d * 1.046, 1.527, -0.563, 0.174, 0.245, 0.135, 0.038);
    box(steel, d * 1.046, 1.527, -0.49, 0.135, 0.18, 0.016);
    for (const [z, l] of [
      [-0.067, 0.74],
      [0.75, 0.786],
      [1.72, 0.953],
    ]) {
      box(trim, d * 0.84, 1.608, z, 0.034, 0.526, l, 0.016);
      box(glass, d * 0.859, 1.61, z, 0.016, 0.451, l - 0.07);
      box(0x587789, d * 0.869, 1.796, z, 0.01, 0.053, l - 0.08);
      if (z < 1) box(trim, d * 0.9, 1.246, z + 0.22, 0.06, 0.052, 0.168, 0.015);
    }
    for (const z of [-0.745, 0.315, 1.183]) box(trim, d * 0.882, 1.01, z, 0.012, z > 1 ? 0.32 : 0.63, 0.015);
    box(trim, d * 0.885, 1.11, 0.144, 0.019, 0.047, 4.19);
    box(highlight, d * 0.888, 1.29, 0.73, 0.017, 0.031, 3.12);
    for (const ax of P.axles) {
      box(trim, d * 0.63, 0.79, ax.z, 0.09, 0.48, 1.04, 0.04);
      box(paint, d * 0.856, 1.011, ax.z, 0.065, 0.1, 0.54, 0.026);
      for (let i = -4; i <= 4; i++) {
        const a = (i * pi) / 9;
        box(
          trim,
          d * 0.855,
          0.484 + (P.tire.radius - 0.42) + 0.53 * Math.cos(a),
          ax.z + 0.53 * Math.sin(a),
          0.266,
          0.086,
          0.205,
          0,
          a,
        );
      }
    }
    for (const z of [0.55, 1.96]) box(trim, d * 0.68, 2.08, z, 0.085, 0.15, 0.085);
    box(trim, d * 0.69, 2.185, 1.255, 0.051, 0.056, 1.56);
  }
  box(trim, 0, 0.976, -2.174, 1.155, 0.07, 0.07);
  box(trim, -0.91, 1.55, -0.816, 0.11, 0.73, 0.12, 0.03, 0.26);
  box(trim, -0.91, 1.938, -0.736, 0.16, 0.15, 0.245, 0.035);
  for (let j = 0; j < 7; j++) box(trim, 0, 2.131, 0.54 + j * 0.237, 1.45, 0.045, 0.077);
  box(0xc39253, -0.26, 2.29, 1.39, 0.69, 0.275, 0.92, 0.06);
  for (const z of [1.14, 1.64]) box(trim, -0.26, 2.29, z, 0.694, 0.286, 0.052);
  box(0xb64423, 0.365, 2.27, 1.39, 0.409, 0.24, 0.724, 0.042);
  box(trim, 0.365, 2.27, 1.39, 0.425, 0.255, 0.069);
  root.add(bake());
  const R = P.tire.radius,
    W = P.tire.width, rim=P.tire.rimRadius;
  tube(rubber, 0, 0, 0, R - 0.024, W - 0.065, half);
  for (let i = 0; i < 28; i++) {
    const a = (i * 2 * pi) / 28;
    for (const d of [-1, 1])
      box(
        0x30343a,
        d * W * 0.25,
        (R - 0.023) * Math.cos(a),
        (R - 0.023) * Math.sin(a),
        W * 0.525,
        0.041,
        0.068,
        0,
        a,
        d * 0.13,
      );
  }
  for (const d of [-1, 1]) {
    const lip = d * (W * 0.5 + 0.012);
    add(new T.RingGeometry(rim+.005, R - 0.044, 28), rubber, (d * W) / 2, 0, 0, 0, d * half);
    add(new T.CylinderGeometry(R - 0.044, R - 0.044, 0.04, 28, 1, true), rubber, d * 0.115, 0, 0, 0, 0, half);
    add(
      new T.CylinderGeometry(rim+.005,rim+.005, 0.073, 24, 1, true).rotateZ(half).scale(-1, 1, 1),
      0xc6cfd0,
      d * 0.108,
      0,
      0,
    );
    tube(0x283137, d * 0.109, 0, 0, rim-.002, 0.013, half);
    add(new T.TorusGeometry(rim+.002, 0.018, 6, 28), 0xeff4f4, lip, 0, 0, 0, half);
    tube(steel, d * 0.138, 0, 0, 0.087, 0.03, half);
    tube(trim, d * 0.16, 0, 0, 0.05, 0.034, half);
    tube(0xc2c8cb, d * 0.178, 0, 0, 0.036, 0.009, half);
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * pi) / 5;
      box(0xe2e7e9, d * 0.119, 0.136 * Math.cos(a), 0.136 * Math.sin(a), 0.035, 0.138, 0.066, 0.008, a);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 3;
      tube(0x44474a, d * 0.16, 0.066 * Math.cos(a), 0.066 * Math.sin(a), 0.012, 0.025, half);
    }
  }
  const tire = bake(),
    spare = tire.clone();
  spare.rotation.y = half;
  spare.position.set(0.23, 1.289, 2.46);
  root.add(spare);
  const wheels = P.axles.flatMap(() =>
    [-1, 1].map(() => {
      const g = new T.Group(),
        wheel = tire.clone();
      g.add(wheel);
      root.add(g);
      return { g, wheel };
    }),
  );
  tube(trim, 0, 0, 0, 0.079, P.track, half);
  add(new T.IcosahedronGeometry(0.17, 1), trim, 0, 0, 0);
  for (const d of [-1, 1]) tube(amber, d * 0.492, 0.11, 0, 0.059, 0.25);
  const axle = bake(),
    beams = P.axles.map(() => axle.clone());
  root.add(...beams);
  return { root, wheels, beams };
}

import * as T from 'three';
import { cruiser, workshop } from './Cruiser.js';
const up = new T.Vector3(0, 1, 0),
  A = new T.Vector3(),
  B = new T.Vector3();
export function rig(P) {
  if (P.id === 'lc') return cruiser(P);
  const { root, box, tube, add, bake, paint, highlight, trim, glass, steel, rubber, amber, half, pi } =
    workshop(P);
  const big = P.profile.suspension === 'links',
    sides = [-1, 1],
    white = 0xfff3c9,
    red = 0xc62d21,
    dark = 0x10191f;
  const width = P.profile.width / 2,
    L = P.wheelbase / 2,
    nose = big ? -2.12 : -1.53,
    tail = big ? 2.19 : 1.55,
    belt = big ? 1.57 : 1.16,
    roof = big ? 2.27 : 1.78,
    wind = big ? -0.99 : -0.53,
    end = big ? 0.41 : 1.51,
    mid = (wind + end) / 2,
    depth = end - wind,
    base = big ? 1.31 : 0.917;
  function bar(c, a, b, r = 0.033) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a)),
      g = new T.CylinderGeometry(r, r, dir.length(), 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, dir.normalize()));
    add(g, c, ...a.map((v, i) => (v + b[i]) / 2));
  }
  // Chassis, skid and sill panels
  for (const s of sides) box(trim, s * 0.32, big ? 1.09 : 0.78, 0, 0.1, 0.13, -nose * 1.94);
  box(steel, 0, big ? 0.82 : 0.5, 0, big ? 1 : 0.69, 0.11, big ? 1.46 : 1.14, 0.035);
  box(paint, 0, (base + belt) / 2, (nose + end) / 2, width * 2, belt - base, end - nose, 0.045);
  box(highlight, 0, belt, (wind + nose) / 2, width * 1.95, 0.067, wind - nose, 0.03);
  box(paint, 0, belt + 0.044, (wind + nose) / 2, width * 1.22, 0.034, (wind - nose) * 0.78, 0.016);
  box(paint, 0, (belt + roof) / 2, mid + 0.06, 2 * width - 0.11, roof - belt, depth - 0.12, 0.06);
  const h = roof - belt - 0.09;
  box(glass, 0, belt + h / 2 + 0.04, wind + 0.04, width * 2 - 0.165, h + 0.025, 0.07, 0.02, 0.32);
  box(glass, 0, belt + h / 2 + 0.04, end, width * 2 - 0.22, h - 0.02, 0.046, 0.02);
  box(big ? paint : 0xfff2d5, 0, roof, mid + 0.06, width * 2 - 0.025, 0.115, depth - 0.025, 0.055);
  box(trim, 0, belt - 0.122, nose, width * 1.96, big ? 0.246 : 0.217, 0.057, 0.024);
  for (let i = -3; i <= 3; i++)
    if (!big) box(steel, i * 0.09, belt - 0.12, nose - 0.034, 0.033, 0.145, 0.024);
  if (big) for (let i = 0; i < 3; i++) box(steel, 0, belt - 0.19 + 0.066 * i, nose - 0.04, 0.88, 0.023, 0.02);
  box(trim, 0, belt - 0.12, nose - 0.06, 0.26, 0.092, 0.03);
  box(white, 0, belt - 0.12, nose - 0.08, 0.175, 0.038, 0.015);
  for (const s of sides) {
    // Door shut lines, rubber seals and glass highlights
    const x = s * (width - 0.05),
      door = big ? 1.08 : 0.87;
    box(glass, x, belt + h / 2 + 0.04, wind + door / 2 + 0.18, 0.042, h, door, 0.02);
    if (!big) box(glass, x, belt + h / 2 + 0.04, 0.99, 0.045, h, 0.87, 0.02);
    box(paint, x, belt + h / 2 + 0.04, wind + 0.06, 0.074, h + 0.055, 0.081, 0.02, 0.32);
    box(0x405e6c, x + s * 0.023, belt + h - 0.005, wind + door / 2 + 0.18, 0.008, 0.036, door - 0.05);
    bar(trim, [s * 0.05, belt + 0.095, wind - 0.076], [s * 0.54, belt + 0.135, wind - 0.06], 0.014);
    box(trim, s * width, belt - 0.19, wind + 0.215, 0.012, 0.36, 0.013);
    box(trim, s * width, belt - 0.19, wind + door + 0.139, 0.012, 0.36, 0.013);
    box(trim, s * (width + 0.04), belt + 0.14, wind + 0.23, 0.23, 0.04, 0.055);
    box(trim, s * (width + 0.14), belt + 0.19, wind + 0.22, 0.106, 0.181, 0.113, 0.035);
    box(trim, s * width, belt - 0.08, wind + door, 0.033, 0.04, 0.16, 0.012);
    box(
      paint,
      s * (width - 0.006),
      big ? 1.085 : 0.76,
      0,
      width * 0.02,
      big ? 0.48 : 0.35,
      big ? 1.48 : 1.09,
    );
    if (s === 1)
      box(paint, 0, big ? 1.1 : 0.76, 0, width * 2 - 0.026, big ? 0.48 : 0.34, big ? 1.47 : 1.06, 0.023);
    box(trim, s * width, big ? 0.86 : 0.586, 0, 0.115, 0.071, big ? 1.52 : 1.08, 0.025);
    box(big ? white : trim, s * width, belt - 0.21, 0, 0.025, 0.042, big ? 1.45 : 1.06);
    if (big) {
      box(white, s * 0.63, belt - 0.123, nose - 0.043, 0.292, 0.157, 0.045, 0.02);
      box(amber, s * 0.816, belt - 0.123, nose - 0.043, 0.068, 0.174, 0.046);
    } else {
      tube(steel, s * 0.496, 1.046, nose - 0.039, 0.114, 0.05, 0, half);
      tube(white, s * 0.496, 1.046, nose - 0.07, 0.092, 0.026, 0, half);
      box(amber, s * 0.662, 1.047, nose - 0.035, 0.066, 0.132, 0.025);
    }
    const by = big ? 1.02 : 0.68;
    for (const z of [nose - 0.036, tail]) box(red, s * 0.42, by - 0.082, z, 0.07, 0.12, 0.136, 0.024);
    box(red, s * (width - 0.084), big ? 1.471 : 1.031, tail + 0.034, 0.116, 0.273, 0.069, 0.018);
    box(amber, s * (width - 0.084), big ? 1.55 : 1.108, tail + 0.071, 0.11, 0.08, 0.019);
    for (const z of [-L, L]) {
      const r = big ? 0.671 : 0.46,
        y = big ? 0.84 : 0.595;
      for (let k = -2; k <= 2; k++) {
        const angle = k * 0.54;
        box(
          trim,
          s * (width + 0.007),
          y + r * 0.78 * Math.cos(angle),
          z + r * Math.sin(angle),
          big ? 0.232 : 0.148,
          0.084,
          r * 0.58,
          0.017,
          angle,
        );
      }
    }
  }
  for (const z of [nose - 0.035, tail])
    box(trim, 0, big ? 1.028 : 0.68, z, width * 2 + 0.06, 0.154, 0.172, 0.037);
  box(steel, 0, big ? 0.99 : 0.67, nose - 0.134, 0.52, 0.094, 0.035);
  if (big) {
    // Open bobbed bed, ribbed liner, recovery case and triangulated cage
    box(trim, 0, 1.28, 1.35, 1.664, 0.102, 1.69);
    for (let i = -4; i <= 4; i++) box(0x39464a, i * 0.153, 1.34, 1.36, 0.052, 0.025, 1.57);
    box(paint, 0, 1.5, tail, 1.71, 0.42, 0.089, 0.02);
    box(trim, 0, 1.618, tail + 0.055, 0.301, 0.067, 0.028);
    for (const s of sides) {
      box(paint, s * 0.814, 1.52, 1.36, 0.131, 0.4, 1.731, 0.031);
      box(trim, s * 0.818, 1.734, 1.36, 0.145, 0.045, 1.731);
      const x = s * 0.86;
      const path = [
        [x, 1.38, -1.13],
        [x, 2.38, -0.79],
        [x, 2.38, 0.46],
        [x, 1.67, 0.59],
        [x, 0.89, 0.62],
      ];
      for (let i = 1; i < path.length; i++) bar(trim, path[i - 1], path[i], 0.047);
      bar(trim, [x, 2.33, 0.46], [s * 0.73, 1.72, 1.81], 0.045);
      bar(trim, [x, 1.43, -1.13], [x, 0.91, -0.6], 0.042);
      bar(trim, [x, 2.35, 0.46], [-x, 1.53, 0.47]);
    }
    for (const z of [-0.79, 0.46]) bar(trim, [-0.87, 2.38, z], [0.87, 2.38, z], 0.05);
    box(trim, 0, 2.39, -0.815, 1.34, 0.138, 0.152, 0.025);
    for (let i = -6; i <= 6; i++) box(white, i * 0.097, 2.39, -0.9, 0.082, 0.08, 0.018);
    box(red, -0.416, 1.52, 1, 0.46, 0.36, 0.78, 0.045);
    for (const z of [0.77, 1.23]) box(trim, -0.416, 1.52, z, 0.47, 0.37, 0.056);
    box(steel, 0.32, 1.5, 1.38, 0.69, 0.32, 1.232, 0.045);
    box(trim, 0.32, 1.64, 1.38, 0.71, 0.075, 1.26, 0.025);
    box(amber, 0.32, 1.679, 1.38, 0.16, 0.028, 1.24);
  } else {
    for (const s of sides) {
      box(trim, s * 0.54, 1.917, 0.694, 0.04, 0.053, 1.29);
      tube(trim, s * 0.364, 1.922, 0.018, 0.095, 0.095, 0, half);
      tube(white, s * 0.364, 1.922, -0.038, 0.073, 0.028, 0, half);
    }
    for (let i = 0; i < 6; i++) box(trim, 0, 1.872, 0.108 + i * 0.23, 1.13, 0.052, 0.072);
    box(paint, 0, 1.035, 1.54, 1.382, 0.236, 0.065);
  }
  root.add(bake());
  const R = P.tire.radius,
    W = P.tire.width,
    D = P.tire.rimRadius;
  tube(rubber, 0, 0, 0, R - 0.029, W * 0.958, half);
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const a = ((i + s * 0.15) * pi) / 12;
      box(
        i % 2 ? rubber : 0x303138,
        s * W * 0.249,
        (R - 0.026) * Math.cos(a),
        (R - 0.026) * Math.sin(a),
        W * 0.554,
        0.047,
        R * 0.161,
        0,
        a,
        s * 0.22,
      );
    }
    const x = s * W * 0.5;
    tube(trim, x, 0, 0, D, 0.022, half);
    add(new T.TorusGeometry(D, 0.019, 5, 24), big ? paint : steel, x, 0, 0, 0, half);
    for (let i = 0; i < 12; i++) {
      const a = (i * pi) / 6;
      if (i % 2 === 0)
        box(big ? 0x50565b : steel, x, 0.112 * Math.cos(a), 0.112 * Math.sin(a), 0.036, 0.163, 0.052, 0, a);
      if (big) tube(steel, x + s * 0.019, D * Math.cos(a), D * Math.sin(a), 0.012, 0.013, half);
    }
    tube(steel, x, 0, 0, 0.076, 0.056, half);
    tube(trim, x + s * 0.029, 0, 0, 0.049, 0.03, half);
  }
  const tire = bake();
  if (!big) {
    const spare = tire.clone();
    spare.rotation.y = half;
    spare.position.set(0, 1.19, 1.68);
    root.add(spare);
  }
  const wheels = P.axles.flatMap(() =>
    sides.map(() => {
      const g = new T.Group(),
        wheel = tire.clone();
      g.add(wheel);
      root.add(g);
      return { g, wheel };
    }),
  );
  tube(trim, 0, 0, 0, big ? 0.069 : 0.049, P.track, half);
  add(new T.IcosahedronGeometry(P.profile.diff, 1), dark, 0, 0, 0);
  if (!big)
    for (const s of sides)
      for (let k = -1; k <= 1; k++)
        box(trim, s * 0.41, 0.044 * k * k - 0.032, k * 0.321, 0.084, 0.04, 0.346, 0, -k * 0.22);
  const axle = bake(),
    beams = P.axles.map(() => axle.clone());
  root.add(...beams);
  const rods = [],
    pose = new T.Object3D();
  function batch(part, n) {
    const group = new T.InstancedMesh(part.geometry, part.material, n);
    group.castShadow = group.receiveShadow = true;
    group.frustumCulled = false;
    group.instanceMatrix.setUsage(T.DynamicDrawUsage);
    group.count = 0;
    root.add(group);
    return group;
  }
  if (big) {
    tube(steel, 0, 0.5, 0, 0.033, 1);
    for (let i = 1; i < 11; i++) tube(amber, 0, i / 11, 0, 0.076, 0.039);
    const coil = batch(bake(), 4);
    tube(trim, 0, 0.5, 0, 0.034, 1);
    const link = batch(bake(), 8);
    for (const [i, a] of P.axles.entries())
      for (const s of sides) {
        for (const [part, x, y, z] of [
          [coil, 0.575, 1.346, a.z],
          [link, 0.56, 0.9, Math.sign(a.z) * 0.52],
          [link, 0.265, 1, Math.sign(a.z) * 0.62],
        ]) {
          rods.push({
            mesh: part,
            index: part.count++,
            beam: beams[i],
            foot: new T.Vector3(s * x, 0, 0),
            top: new T.Vector3(s * x * 0.8, y, z),
          });
        }
      }
  }
  function update() {
    for (const { mesh, index, beam, foot, top } of rods) {
      A.copy(foot).applyQuaternion(beam.quaternion).add(beam.position);
      B.subVectors(top, A);
      pose.position.copy(A);
      pose.scale.y = B.length();
      pose.quaternion.setFromUnitVectors(up, B.normalize());
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      if (index === mesh.count - 1) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return { root, wheels, beams, update };
}

// A self-contained preview so the active route never obscures the truck.
export function turntable(root, ground) {
  const disk = (r, h, y, color) => {
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, h, 64), new T.MeshStandardMaterial({ color }));
    mesh.position.y = ground + y - h / 2;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  disk(42, 0.1, -0.16, 0x24463d);
  disk(3.21, 0.16, -0.02, 0x132c28);
  disk(3.18, 0.04, -0.008, 0xe79c3a);
  disk(3.13, 0.027, 0, 0x637b70);
  const light = new T.DirectionalLight(0xfff3d9, 2.1);
  light.position.set(6, 7, -4);
  root.add(light, light.target);
}

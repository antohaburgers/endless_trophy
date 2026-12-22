import * as T from 'three';

// Fixed pools for wheel spray and muddy prints
export function trail(root) {
  const hidden = new T.Matrix4().makeScale(0, 0, 0),
    obj = new T.Object3D();
  function pool(g, n) {
    const mesh = new T.InstancedMesh(g, new T.MeshBasicMaterial(), n);
    mesh.frustumCulled = false;
    root.add(mesh);
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, hidden);
    return mesh;
  }
  const drops = pool(new T.IcosahedronGeometry(1), 64),
    tracks = pool(new T.BoxGeometry(0.205, 0.012, 0.128), 96);
  const live = Array.from({ length: 64 }, () => ({ life: 0, p: new T.Vector3(), v: new T.Vector3() }));
  let spray = 0,
    print = 0,
    travel = 0;
  const c = new T.Color();
  return (vehicle, dt, shift) => {
    if (shift) {
      for (const d of live) d.p.z += shift;
      for (let j = 0; j < 96; j++) tracks.setMatrixAt(j, hidden);
      tracks.instanceMatrix.needsUpdate = true;
    }
    const speed = Math.abs(vehicle.speed);
    const spin = vehicle.wheels.reduce(
      (s, w) => (w.surf?.mud && w.FnAvg > 0 ? Math.max(s, w.slipVel) : s),
      0,
    );
    travel += (speed + Math.min(spin, 8)) * dt;
    if (travel > 0.18) {
      travel = 0;
      for (const w of vehicle.wheels) {
        const water = w.surf?.name === 'Water',
          mud = w.surf?.mud;
        if (!w.contact || !(water || mud)) continue;
        if (mud && !w.sink) {
          obj.position.copy(w.P).addScaledVector(w.n, 0.018);
          obj.scale.setScalar(1);
          obj.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), w.n);
          obj.rotateY(vehicle.yaw());
          obj.updateMatrix();
          tracks.setMatrixAt(print, obj.matrix);
          tracks.setColorAt(print, c.set(0x493228));
          print = (print + 1) % 96;
          tracks.instanceColor.needsUpdate = tracks.instanceMatrix.needsUpdate = true;
        }
        const churn = water
          ? 1
          : Math.min(1, 0.12 + (w.wetness || 0) * 0.4 + (w.sink || 0) * 1.6 + w.slipVel * 0.16);
        for (let j = 0; j < Math.ceil(3 * churn); j++) {
          const a = live[spray];
          a.life = 0.25 + 0.21 * churn;
          a.p.copy(w.P);
          if (water) a.p.y = Math.max(0.35, a.p.y);
          a.v
            .copy(vehicle.fwd)
            .multiplyScalar(
              -(water ? vehicle.speed : vehicle.drivetrain.w[w.i + 2] * vehicle.R) * Math.random() * 0.26,
            )
            .addScaledVector(w.spinAxis, w.side * (1 + Math.random()));
          a.v.y = Math.random() * 2.9 * churn + 0.63;
          drops.setColorAt(spray, c.set(water ? 0xc6fff5 : 0x68462a));
          spray = (spray + 1) % 64;
        }
      }
    }
    live.forEach((a, i) => {
      if (a.life <= 0) return;
      a.life -= dt;
      a.v.y -= 10 * dt;
      a.p.addScaledVector(a.v, dt);
      obj.position.copy(a.p);
      obj.scale.setScalar(Math.max(0, a.life * 0.17));
      obj.updateMatrix();
      drops.setMatrixAt(i, obj.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
    if (drops.instanceColor) drops.instanceColor.needsUpdate = true;
  };
}

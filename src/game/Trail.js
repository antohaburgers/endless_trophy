import * as T from 'three';

// Fixed, non-physical instance pools: fine droplets, visible clods, and tread fans.
export function trail(root) {
  const geometry = new T.IcosahedronGeometry(1, 0),
    material = new T.MeshBasicMaterial(),
    dummy = new T.Object3D(),
    color = new T.Color();
  function pool(count) {
    const mesh = new T.InstancedMesh(geometry, material, count),
      hidden = new T.Matrix4().makeScale(0, 0, 0),
      particles = Array.from({ length: count }, () => ({
        life: 0,
        max: 1,
        size: 0.04,
        p: new T.Vector3(),
        v: new T.Vector3(),
      }));
    mesh.frustumCulled = false;
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, hidden);
    root.add(mesh);
    return { mesh, particles, next: 0 };
  }
  const wakes = pool(44);
  const droplets = pool(144),
    clods = pool(48),
    fans = pool(64),
    origin = new T.Vector3(),
    velocity = new T.Vector3();
  let clock = 0;
  const hide = new T.Matrix4().makeScale(0, 0, 0);
  function emit(poolRef, position, velocity, size, life, tint) {
    const index = poolRef.next,
      p = poolRef.particles[index];
    poolRef.next = (index + 1) % poolRef.particles.length;
    p.life = p.max = life;
    p.size = size;
    p.floor = position.y - 0.035;
    p.p.copy(position);
    p.v.copy(velocity);
    poolRef.mesh.setColorAt(index, color.set(tint));
  }
  function render(poolRef, dt) {
    for (let i = 0; i < poolRef.particles.length; i++) {
      const p = poolRef.particles[i];
      if (p.life <= 0) {
        poolRef.mesh.setMatrixAt(i, hide);
        continue;
      }
      p.life -= dt;
      if (poolRef !== wakes) p.v.y -= 9.2 * dt;
      p.p.addScaledVector(p.v, dt);
      if (p.p.y < p.floor) {
        p.p.y = p.floor;
        p.v.y *= -0.12;
        p.life = Math.min(p.life, 0.08);
      }
      dummy.position.copy(p.p);
      const scale = p.size * Math.min(1, p.life / (p.max * 0.25));
      if (poolRef === wakes) dummy.scale.set(scale * (2 - p.life / p.max), 0.012, scale * 0.54);
      else dummy.scale.set(scale * 1.15, scale, scale * 0.9);
      dummy.rotation.set(0, Math.atan2(p.v.x, p.v.z), Math.atan2(p.v.x, Math.max(0.1, p.v.y)));
      if (poolRef === wakes) dummy.rotation.set(0, p.v.x * 0.35, 0);
      dummy.updateMatrix();
      poolRef.mesh.setMatrixAt(i, dummy.matrix);
    }
    poolRef.mesh.instanceMatrix.needsUpdate = true;
    if (poolRef.mesh.instanceColor) poolRef.mesh.instanceColor.needsUpdate = true;
  }
  const update = (vehicle, dt, shift, full = true) => {
    if (shift)
      for (const poolRef of [droplets, clods, fans, wakes])
        for (const p of poolRef.particles) if (p.life > 0) p.p.z += shift;
    clock += dt;
    if (clock >= (full ? 0.045 : 0.115)) {
      clock %= 0.045;
      for (const w of vehicle.wheels) {
        if (!w.contact) continue;
        if (w.surf?.snow && full && Math.abs(vehicle.speed)+Math.abs(w.slipVel)>.9) {
          const motion=Math.min(1,(Math.abs(vehicle.speed)+Math.abs(w.slipVel))*.16);
          const loose=Math.min(1,(w.snowDepth||0)*3);
          for(let i=0;i<1+Math.floor(loose*2);i++){
            origin.copy(w.P).addScaledVector(w.n,.045).addScaledVector(w.spinAxis,(Math.random()-.5)*.24);
            velocity.copy(w.fwd).multiplyScalar(-Math.sign(vehicle.speed)*(.4+motion*3*Math.random()))
              .addScaledVector(w.spinAxis,(Math.random()-.5)*3);
            velocity.y=.25+motion*(.7+loose)*Math.random();
            emit(fans,origin,velocity,.009+(.02+.034*loose)*Math.random(),.16+.2*motion,0xa9c5df);
          }
        }
        if (w.surf?.name === 'Water') {
          const waterSpeed = Math.abs(vehicle.speed)+Math.min(3,w.slipVel*.38);
          if (full && vehicle.waterY != null && waterSpeed > 0.55 && w.i >= 2) {
            origin.copy(w.P);
            origin.y = vehicle.waterY + 0.028;
            velocity.set(vehicle.flow || 0, 0, 0).addScaledVector(w.spinAxis, w.i % 2 ? 0.24 : -0.24);
            emit(wakes, origin, velocity, 0.14+Math.min(.2,waterSpeed*.035), 0.88, w.surf.mud?0x876640:vehicle.flow ? 0xa9dace : 0xab8357);
          }
          if (waterSpeed > 0.6 && Math.random() < Math.min(0.7, waterSpeed * 0.055)) {
            origin.copy(w.P).addScaledVector(w.n, 0.04);
            velocity
              .copy(vehicle.fwd)
              .multiplyScalar(-Math.sign(vehicle.speed) * (0.25 + Math.random() * 0.45))
              .addScaledVector(w.spinAxis, (Math.random() - 0.5) * 0.8);
            origin.y = vehicle.waterY ?? origin.y;
            velocity.x += vehicle.flow || 0;
            velocity.y = 0.55 + Math.random() * 1.05;
            emit(
              droplets,
              origin,
              velocity,
              0.022 + Math.random() * Math.min(.052,.012*waterSpeed),
              0.25 + Math.random() * 0.12,
              vehicle.flow ? 0xb9eee2 : 0xb89564,
            );
          }
          if (!w.surf.mud) continue;
        }
        if (!w.surf?.mud || !(w.wetness > 0)) continue;
        const spin = vehicle.drivetrain.w[w.i + 2],
          slip = Math.min(1, (w.slipVel || 0) / 7),
          depth = Math.min(1, (w.sink || 0) / 0.24),
          load = Math.min(1.25, (w.FnAvg || 0) / 5200),
          moisture = Math.min(1, (w.wetness || 0) * 1.6),
          intensity = Math.min(1, slip * (0.32 + moisture * 0.45 + depth * 0.33) * Math.max(0.35, load)),
          direction = Math.sign(spin || vehicle.speed || 1);
        origin.copy(w.P).addScaledVector(w.n, 0.05);
        if (intensity < 0.035) continue;
        const count = 1 + Math.round((3 + depth * 2) * intensity);
        for (let j = 0; j < count; j++) {
          const lateral = (Math.random() - 0.5) * 4.2;
          velocity
            .copy(vehicle.fwd)
            .multiplyScalar(-direction * (0.8 + Math.random() * 2.4))
            .addScaledVector(w.spinAxis, lateral)
            .addScaledVector(w.n, 1.0 + Math.random() * (1.5 + 2.7 * intensity));
          emit(
            droplets,
            origin,
            velocity,
            0.018 + Math.random() * 0.022,
            0.24 + Math.random() * 0.2,
            0x78583c,
          );
          if (j % 2 === 0 && intensity > 0.16) {
            velocity
              .copy(vehicle.fwd)
              .multiplyScalar(-direction * (0.8 + Math.random() * 2.1))
              .addScaledVector(w.spinAxis, lateral * 0.75)
              .addScaledVector(w.n, 1.5 + Math.random() * 2.8);
            emit(
              clods,
              origin,
              velocity,
              0.055 + Math.random() * 0.055,
              0.42 + Math.random() * 0.3,
              Math.random() < 0.5 ? 0x493326 : 0x735039,
            );
          }
        }
        if (intensity > 0.22) {
          velocity
            .copy(vehicle.fwd)
            .multiplyScalar(-direction * (1.5 + intensity * 3.2))
            .addScaledVector(w.spinAxis, (Math.random() - 0.5) * 2)
            .addScaledVector(w.n, 0.75 + intensity * 1.5);
          emit(fans, origin, velocity, 0.06 + intensity * 0.045, 0.32 + intensity * 0.18, 0x62452f);
        }
      }
    }
    render(wakes, dt);
    render(droplets, dt);
    render(clods, dt);
    render(fans, dt);
  };
  update.activeCount = () =>
    droplets.particles.reduce((n, p) => n + (p.life > 0), 0) +
    clods.particles.reduce((n, p) => n + (p.life > 0), 0) +
    fans.particles.reduce((n, p) => n + (p.life > 0), 0);
  return update;
}

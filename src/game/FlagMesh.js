import * as T from 'three';
export function addFlags(chunk, region, colors) {
  const { plan, group, index } = chunk;
  for (const f of region.flags) {
    if (Math.floor(f.y / 60) !== index || region.collected.has(f.id)) continue;
    const z = 30 + index * 60 - f.y;
    const flag = new T.Group();
    const pole = new T.Mesh(
      new T.CylinderGeometry(0.035, 0.045, 1.8, 5),
      colors.flagPole,
    );
    const cloth = new T.BufferGeometry();
    cloth.setAttribute(
      'position',
      new T.Float32BufferAttribute([0, 1.8, 0, 0.72, 1.61, 0.08, 0, 1.4, 0], 3),
    );
    pole.position.y = 0.9;
    flag.add(pole, new T.Mesh(cloth, colors.flagCloth));
    flag.position.set(f.x, plan.heightAt(f.x, z), z);
    group.add(flag);
    (group.userData.flags ??= []).push({ id: f.id, mesh: flag });
  }
}

import { Color } from 'three';
import { snowCover } from './Winter.js';
import { bakeBasins } from './Basin.js';
import { WORLD_CONFIG } from './WorldGenerator.js';
import { terrainColor } from './Grove.js';
const snowTint=new Color();
export const surfaceNames = ['dirt', 'grass', 'mud', 'water', 'rock', 'damp', 'peat', 'submerged'];
const sampleId = Object.fromEntries(surfaceNames.map((name, i) => [name, i]));
const { gridX, gridZ } = WORLD_CONFIG;
export const terrainIndices = new Uint16Array((gridX - 1) * (gridZ - 1) * 6);
for (let x = 0; x < gridX - 1; x++)
  for (let z = 0; z < gridZ - 1; z++) {
    const a = x * gridZ + z,
      b = a + gridZ;
    terrainIndices.set([a, b, a + 1, b, b + 1, a + 1], 6 * (x * (gridZ - 1) + z));
  }
export function* bakeTerrain(plan) {
  const nx = WORLD_CONFIG.gridX,
    nz = WORLD_CONFIG.gridZ;
  const snow = plan.winter ? new Int8Array(nx*nz) : null;
  const profiles=plan.technicalPlus?new Uint8Array(nx*nz):null;
  const samples = new Uint8Array(nx * nz),
    wet = new Float32Array(nx * nz);
  const vertices = new Float32Array(nx * nz * 3),
    colors = new Float32Array(nx * nz * 3),
    indices = terrainIndices;
  for (let ix = 0; ix < nx; ix++) {
    if (ix % 4 === 0) yield;
    for (let iz = 0; iz < nz; iz++) {
      const x = -WORLD_CONFIG.width / 2 + (ix * WORLD_CONFIG.width) / (nx - 1),
        z = 30 - (iz * WORLD_CONFIG.chunkLength) / (nz - 1);
      const n = plan.near(x, z),
        h = plan.heightAt(x, z, n),
        i = ix * nz + iz;
      vertices[i * 3] = x;
      vertices[i * 3 + 1] = h;
      vertices[i * 3 + 2] = z;
      const surface = plan.surface(x, z, h, n);
      samples[i] = sampleId[surface];
      const soft = surface === 'mud' || (surface === 'water' && plan.spec && plan.muddy(x, z, n));
      if (soft) samples[i] = sampleId.mud;
      if (surface === 'water' && plan.spec) samples[i] = soft ? sampleId.peat : sampleId.submerged;
      wet[i] = +!!soft;
      const color=snow && !soft && surface!=='water' ? snowTint : terrainColor(plan,x,z,h,n);
      if(soft&&profiles){
        const soil=plan.soilAt(x,z,n);
        profiles[i]=soil.profile.id;
        color.multiplyScalar(1.16-.91*soil.depth);
      }
      if(snow && !soft && surface !== 'water'){
        const t=plan.index*60+30-z;
        const cm=snow[i]=snowCover(n,t);
        const grain=Math.sin(x*5.2+t*1.87)*Math.cos(t*2.18-x);
        if(cm<0)color.setHex(0x398aa7).multiplyScalar(1+.15*grain);
        else {
          const pack=Math.max(0,1-Math.abs(n.d-.82)/.45)*Math.max(0,1-cm/32);
          const light=Math.min(1,cm/32);
          color.setRGB(.32+.57*light,.46+.48*light,.64+.36*light)
            .multiplyScalar((1-.43*pack)*(.96+.065*grain));
        }
      }
      color.toArray(colors,i*3);
    }
  }
  const basins=plan.technicalWet?bakeBasins(plan,vertices):null;
  const wings = plan.geography || plan.technicalPlus ? yield* bakeWings(plan) : null;
  return { vertices, colors, samples, indices, wet, wings, profiles, basins, snow };
}

function* bakeWings(plan) {
  const pos = [],
    rgb = [],
    faces = [];
  // The inside edge shares every central mesh vertex. Beyond it use 5 m triangles.
  const columns=plan.technicalPlus?5:plan.exploration?100:25;
  for (const sign of [-1, 1]) {
    let previous = [];
    for (let col = 0; col <= columns; col++) {
      if (col % 4 === 0) yield;
      const x = sign * (25 + (plan.technicalPlus?25:125) * col / columns),
        step = col === 0 ? 0.5 : plan.exploration ? 1 : 5,
        row = [];
      for (let j = 0; j <= 60 / step; j++) {
        const z = 30 - j * step,
          n = plan.near(x, z),
          h = plan.heightAt(x, z, n);
        row.push(pos.length / 3);
        pos.push(x, h, z);
        if(plan.winter)rgb.push(.81,.89,.98);
        else terrainColor(plan, x, z, h, n).toArray(rgb, rgb.length);
      }
      if (col) {
        const ratio = (previous.length - 1) / (row.length - 1);
        const tri = (a, b, c) => (sign === 1 ? faces.push(a, b, c) : faces.push(a, c, b));
        for (let j = 0; j < row.length - 1; j++) {
          for (let k = j * ratio; k < (j + 1) * ratio; k++) tri(previous[k], row[j], previous[k + 1]);
          tri(row[j], row[j + 1], previous[(j + 1) * ratio]);
        }
      }
      previous = row;
    }
  }
  return { pos: new Float32Array(pos), rgb: new Float32Array(rgb), faces: new Uint32Array(faces) };
}

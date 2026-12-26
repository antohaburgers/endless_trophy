import {gearDrop} from '../vehicle/gear.js';
import { cover } from './Biomes.js';
// A sparse plastic depth field. Each mutable tile replaces just 5x5 original
// quads. The renderer and Rapier consume the same coordinates and triangles.
import * as T from 'three';
const stride = 121,
  N = 20,
  pitch = 0.125,
  key = (i, j) => i * 512 + j;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function triangles(n) {
  const f = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j,
        b = a + n + 1;
      f.push(a, b, a + 1, b, b + 1, a + 1);
    }
  return new Uint32Array(f);
}
const fine = triangles(N),
  coarse = triangles(5);
export class Soil {
  constructor(manager, data, group, body, info, handles, baseY) {
    Object.assign(this, { manager, data, group, body, info, baseY });
    const { wet, indices, vertices, plan } = data,
      R = manager.RAPIER;
    this.cells = new Map(manager.history.get(plan.index) || []);
    this.tiles = new Map();
    this.dirty = new Set();
    const fixed = [];
    // Bound the number of independent deformable Rapier patches in broad river valleys.
    // Remaining ground keeps its wet tyre material and shares the fixed terrain mesh.
    let selected;
    if (plan.geography || plan.technicalPlus) {
      const tiles=[];
      for(let i=0;i<100;i+=5) for(let j=0;j<120;j+=5) {
        let count=0;
        for(let a=0;a<=5;a++) for(let b=0;b<=5;b++) count+=wet[(i+a)*stride+j+b];
        if(count) {
          const n=plan.near(-25+(i+2.5)*.5,30-(j+2.5)*.5);
          tiles.push({id:i*stride+j, score:n.d+(36-count)/36});
        }
      }
      selected=new Set(tiles.sort((a,b)=>a.score-b.score).slice(0,plan.technicalPlus?48:40).map(t=>t.id));
    }
    for (let i = 0; i < 100; i += 5)
      for (let j = 0; j < 120; j += 5) {
        let mutable = false;
        for (let a = 0; a <= 5; a++)
          for (let b = 0; b <= 5; b++) if (wet[(i + a) * stride + j + b]) mutable = true;
        if (!mutable || (selected && !selected.has(i*stride+j))) {
          for (let a = i; a < i + 5; a++)
            for (let b = j; b < j + 5; b++) {
              const k = 6 * (a * 120 + b);
              for (let q = 0; q < 6; q++) fixed.push(indices[k + q]);
            }
          continue;
        }
        const pos = new Float32Array(108);
        for (let a = 0; a <= 5; a++)
          for (let b = 0; b <= 5; b++) {
            const k = 3 * ((i + a) * stride + j + b);
            pos.set(vertices.subarray(k, k + 3), 3 * (a * 6 + b));
          }
        const col = manager.world.createCollider(
          R.ColliderDesc.trimesh(pos, coarse, R.TriMeshFlags.FIX_INTERNAL_EDGES)
            .setTranslation(0, -baseY, 0)
            .setFriction(0.84),
          body,
        );
        handles.push(col.handle);
        manager.colliderMap.set(col.handle, info);
        this.tiles.set(key(i * 4, j * 4), { i: i * 4, j: j * 4, col });
      }
    this.fixed = fixed;
    for (const k of this.cells.keys()) this.mark(k >> 9, k & 511);
    this.flush();
  }
  mark(i, j) {
    const x = i - (i % N),
      z = j - (j % N);
    for (let a = x; a > i - N - 1; a -= N)
      for (let b = z; b > j - N - 1; b -= N) {
        const tile = this.tiles.get(key(a, b));
        if (tile) this.dirty.add(tile);
      }
  }
  build(tile) {
    const { vertices, colors, wet } = this.data;
    const g = new T.BufferGeometry(),
      n = (N + 1) ** 2,
      pos = new Float32Array(n * 3),
      rgb = new Float32Array(n * 3),
      moist = new Float32Array(n);
    for (let a = 0; a <= N; a++)
      for (let b = 0; b <= N; b++) {
        const u = (tile.i + a) / 4,
          v = (tile.j + b) / 4,
          x = Math.min(99, Math.floor(u)),
          z = Math.min(119, Math.floor(v)),
          s = u - x,
          t = v - z,
          k = x * stride + z,
          q = a * (N + 1) + b;
        // Preserve the source diagonal, including at tile boundaries.
        const mix = (arr, r, d) => {
          const f = (h) => arr[h * r + d];
          return s + t <= 1
            ? (1 - s - t) * f(k) + s * f(k + stride) + t * f(k + 1)
            : (s + t - 1) * f(k + stride + 1) + (1 - s) * f(k + 1) + (1 - t) * f(k + stride);
        };
        for (let d = 0; d < 3; d++) {
          pos[q * 3 + d] = mix(vertices, 3, d);
          rgb[q * 3 + d] = mix(colors, 3, d);
        }
        moist[q] = mix(wet, 1, 0);
      }
    tile.moist = moist.slice();
    tile.base = pos;
    tile.paint = rgb;
    g.setAttribute('position', new T.BufferAttribute(pos.slice(), 3));
    g.setAttribute('color', new T.BufferAttribute(rgb.slice(), 3));
    g.setAttribute('wet', new T.BufferAttribute(moist, 1));
    g.setIndex(new T.BufferAttribute(fine.slice(), 1));
    const mesh = new T.Mesh(g, this.info.tracks?.material ?? this.manager.colors.grass);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    tile.geo = g;
    const idx = this.data.terrainGeo.index;
    for (let x = tile.i / 4; x < tile.i / 4 + 5; x++)
      for (let z = tile.j / 4; z < tile.j / 4 + 5; z++) {
        const off = 6 * (120 * x + z);
        idx.array.fill(0, off, off + 6);
      }
    idx.needsUpdate = true;
  }
  flush() {
    const R = this.manager.RAPIER;
    for (const tile of this.dirty) {
      if (!tile.geo) this.build(tile);
      const g = tile.geo,
        { position: p, color: c } = g.attributes;
      for (let a = 0; a <= N; a++)
        for (let b = 0; b <= N; b++) {
          const q = a * (N + 1) + b,
            i = tile.i + a,
            j = tile.j + b,
            mm = this.cells.get(key(i, j)) || 0,
            h = mm * 0.001;
          g.attributes.wet.setX(q, tile.moist[q] + Math.max(0, h));
          p.setY(q, tile.base[3 * q + 1] - h);
          const neighbor =
              Math.max(
                Math.abs(mm - (this.cells.get(key(i - 1, j)) || 0)),
                Math.abs(mm - (this.cells.get(key(i + 1, j)) || 0)),
                Math.abs(mm - (this.cells.get(key(i, j - 1)) || 0)),
                Math.abs(mm - (this.cells.get(key(i, j + 1)) || 0)),
              ) * 0.001,
            lip = clamp(neighbor / 0.038, 0, 1),
            // Render compression and raised edges from actual signed rut depth.
            tint = h > 0 ? 1 - Math.min(0.74, h * 7.5) : h < 0 ? 1 + Math.min(0.38, -h * 9) : 1,
            mudTint = h > 0 ? clamp(h * 2.8, 0, 0.78) : 0,
            base = 3 * q;
          c.array[base] = tile.paint[base] * tint * (1 - 0.18 * mudTint) + 0.068 * mudTint;
          c.array[base + 1] =
            tile.paint[base + 1] * tint * (1 - 0.2 * mudTint) + 0.037 * mudTint + lip * 0.012;
          c.array[base + 2] =
            tile.paint[base + 2] * tint * (1 - 0.22 * mudTint) + 0.023 * mudTint + lip * 0.007;
        }
      p.needsUpdate = c.needsUpdate = g.attributes.wet.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
      tile.col.setShape(new R.TriMesh(p.array, fine, R.TriMeshFlags.FIX_INTERNAL_EDGES));
    }
    this.dirty.clear();
  }
  stamp(w, v) {
    const x = w.P.x,
      z = w.P.z - this.info.centerZ,
      R = v.R,
      B = v.P.tire.width;
    const i = (25 + x) / pitch,
      j = (30 - z) / pitch,
      a = Math.round(i),
      b = Math.round(j);
    if ((this.data.plan.geography || this.data.plan.technicalPlus) && !this.tiles.has(key(Math.floor(a/N)*N, Math.floor(b/N)*N))) {
      w.sink = w.compaction = 0;
      return;
    }
    const limit =
      this.data.plan.limit?.(x, z) ??
      (this.data.plan.type === 'mud'
        ? clamp(0.245 + 0.18 * Math.sin(z * 0.25 + x * 0.52) + 0.11 * Math.cos(x * 1.1), 0.045, 0.57)
        : this.data.plan.type === 'river' || this.data.plan.type === 'logs'
          ? 0.05
          : 0.14);
    w.wetness = limit / 0.6;
    w.layer=limit;
    const length = clamp(Math.sqrt(Math.max(0.003, 2 * R * Math.max(0.006, w.pen))), 0.1, R * 0.68);
    // Simplified pressure/sinkage and remoulding, SI. Deeper tracks
    // compact, shear breaks the upper layer; hardpan limits plastic yield.
    const plan = this.data.plan;
    const bearing = plan.soilAt ? cover(plan, x, z).bearing : 1;
    const footprint = plan.soilAt ? clamp(Math.sqrt(22 / v.current.psi), 0.82, 1.55) : 1;
    const pressure = w.FnAvg / (2 * length * B * footprint * bearing);
    const shear = 1 - Math.exp(-Math.abs(w.slipVel) * 0.23);
    // Full layer thickness is not a vertical step in the contact mesh. The
    // wheel displaces a limited depth and pushes the rest of the mud ahead.
    const target = plan.technicalPlus ?
      Math.min(limit,R*.71)*clamp(.64*(pressure/84000)**.79+.59*shear,0,1) :
      limit * clamp(0.93 * ((pressure / (9500 / B + 68000)) ** (1 / 1.15) + 0.72 * shear), 0, 1);
    const radius = Math.ceil((B + length + 0.16) / pitch);
    for (let u = a - radius; u <= a + radius; u++)
      for (let t = b - radius; t <= b + radius; t++) {
        if (
          u < 1 ||
          t < 1 ||
          u >= 400 ||
          t >= 480 ||
          !this.data.wet[Math.round(u / 4) * stride + Math.round(t / 4)]
        )
          continue;
        const dx = (u - i) * pitch,
          dz = (j - t) * pitch;
        const along = Math.abs(dx * w.fwd.x + dz * w.fwd.z),
          side = Math.abs(dx * w.spinAxis.x + dz * w.spinAxis.z);
        const weight =
          clamp((length + 0.105 - along) / 0.125, 0, 1) *
          clamp((B * 0.5 + 0.11 - side) / 0.125, 0, 1) *
          (0.78 + 0.22 * (0.5 + 0.5 * Math.cos(((along + w.spin * R) * Math.PI * 2) / 0.28)));
        const k = key(u, t),
          old = this.cells.get(k) || 0;
        let next = old;
        if (weight > 0) {
          const remaining = target * 1000 - Math.max(0, old);
          if (remaining > 0)
            next += Math.round(weight * Math.min((plan.technicalPlus?15:24) + 19 * shear, remaining * (0.23 + 0.33 * shear)));
        } else if (along < length + 0.1 && side > B * 0.5 + 0.08 && side < B * 0.5 + 0.25)
          next = Math.max(-78, old - Math.round(3 + 4 * shear));
        if (next !== old) {
          this.cells.set(k, next);
          this.mark(u, t);
        }
      }
    w.sink = Math.max(0, this.cells.get(key(a, b)) || 0) * 0.001;
    w.compaction = clamp(w.sink / Math.max(0.09, limit), 0, 1);
  }
}
const soilForce=new T.Vector3();
export function deform(m, v) {
  if (!m || v.mode === 'Legacy') return;
  const update = v.stepNo % 12 === 0;
  for (const w of v.wheels) {
    if (!w.surf?.mud || !w.contact || w.FnAvg <= 0) {
      w.compaction = w.sink = 0;
      w.wetness = w.layer = 0;
      continue;
    }
    if (update) {
      const info = m.colliderMap.get(w.collider?.handle);
      if (info) m.chunks.get(info.plan.index)?.soil.stamp(w, v);
    }
  }
  if(m.technicalPlus){
    // Estimate centre differential immersion at each live axle. The original
    // chassis solids carry the vehicle when the floor actually grounds.
    if(update){
      v.axleDrag=0;
      v.drops??=v.P.axles.map(ap=>-(gearDrop(ap)??0));
      for(let i=0;i<v.wheels.length;i+=2){
        const a=v.wheels[i],b=v.wheels[i+1];
        if(!(a.layer||b.layer))continue;
        const x=(a.hub.x+b.hub.x)*.5,z=(a.hub.z+b.hub.z)*.5;
        const chunk=m.chunks.get(m.originIndex-Math.round(z/60));
        if(!chunk)continue;
        const ground=chunk.plan.heightAt(x,z-chunk.centerZ);
        v.axleDrag+=clamp(ground+v.drops[i/2]-(a.hub.y+b.hub.y)*.5,0,.22)*.55;
      }
    }
    // Rolling torque alone cannot resist a freely spinning tyre. The drag
    // below opposes translation and goes continuously through zero in reverse.
    let drag=(v.axleDrag||0)*v.totalMass*9.81;
    for(const w of v.wheels)if(w.contact&&w.surf.profile){
      const buried=clamp((.43*(w.layer||0)+.57*(w.sink||0))/v.R,0,1.2);
      drag+=w.FnAvg*w.surf.profile.viscosity*buried*buried*(.32+.16*w.remoulded);
    }
    v.soilDrag=drag*Math.tanh(v.speed/.48);
    if(v.soilDrag)v.body.applyImpulse(soilForce.copy(v.fwd).multiplyScalar(-v.soilDrag*m.world.timestep),true);
  }
  if (update) for (const c of m.chunks.values()) if (c.soil.dirty.size) c.soil.flush();
}

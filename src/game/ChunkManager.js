import {SnowTracks, winterMaterial} from './SnowTracks.js';
import {attachBasins} from './Basin.js';
import {soils} from './SoilProfiles.js';
import { technicalLandscape, technicalPlan } from './TechnicalTerrain.js';
import { classicLandscape, classicPlusPlan } from './ClassicPlus.js';
import { applyExploration } from './Exploration.js';
import { addFlags } from './FlagMesh.js';
import { bakeTerrain, surfaceNames, terrainIndices } from './TerrainBake.js';
import { naturalPlan } from './NaturalWorld.js';
import { climate } from './Biomes.js';
import { Soil } from './Soil.js';
import * as THREE from 'three';
import { SURFACES } from '../vehicle/tire.js';
import { makeChunkPlan, WORLD_CONFIG } from './WorldGenerator.js';

import { decorate } from './Grove.js';
const DUMMY = new THREE.Object3D();
const damp = { ...SURFACES.grass, mu: 0.43, crr: 0.052 };
const submerged = { ...SURFACES.rock, name: 'Water', mu: 0.46, crr: 0.038 };
const peat = { ...SURFACES.mud, name: 'Water' };
const beds=[SURFACES.mud,peat].map(base=>soils.map(profile=>({...base,...profile,profile})));
const materials = { ...SURFACES, damp, peat, submerged };
const sampledMaterials = surfaceNames.map((name) => materials[name]);
export class ChunkManager {
  constructor({
    THREE: Three = THREE,
    RAPIER,
    world,
    root,
    seed = 1,
    originIndex = 0,
    history = [],
    course = null,
    travel = false,
    natural = false,
    exploration = null,
    classicPlus = false,
    technicalPlus = false, trial=null, winter=false,
    legacyCenter = null,
    onSurfaceCount = null,
  }) {
    Object.assign(this, { course, travel, legacyCenter, exploration, classicPlus, technicalPlus });
    this.winter=technicalPlus && winter && !trial;
    this.storm=0;
    this.lights={car:{value:new THREE.Vector3()},aim:{value:new THREE.Vector3()},beams:{value:0},braking:{value:0}};
    this.techLand = technicalPlus ? technicalLandscape(seed >>> 0,trial,this.winter) : null;
    this.classicLand = classicPlus ? classicLandscape(seed >>> 0) : null;
    this.halfWidth = natural ? 150 : technicalPlus ? 50 : 25;
    this.natural = natural;
    this.cache = new Map();
    this.requested = null;
    if (!trial && (natural || technicalPlus) && typeof Worker !== 'undefined') {
      this.worker = new Worker(new URL('./biomes/worker.js', import.meta.url), { type: 'module' });
      if (exploration) this.worker.postMessage({ region: { bins: exploration.bins, samples: exploration.samples, spawn: exploration.spawn } });
      this.worker.onmessage = ({ data }) => {
        if (!this.chunks.has(data.index)) this.remember(data.index, { ...data, indices: terrainIndices });
        this.requested = null;
      };
      this.worker.onerror = () => {
        this.worker.terminate();
        this.worker = null;
      };
    }
    this.history = new Map(history);
    this.THREE = Three;
    this.RAPIER = RAPIER;
    this.world = world;
    this.root = root;
    this.seed = seed >>> 0;
    this.originIndex = originIndex;
    this.chunks = new Map();
    this.colliderMap = new Map();
    this.colliderSurface = new Map();
    this.onSurfaceCount = onSurfaceCount;
    this.colors = {
      grass: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 }),
      water: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.24,
        metalness: 0,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
      technicalWater: new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,transparent:true,opacity:.8,depthWrite:false,roughness:.36,side:THREE.DoubleSide}),
      rock: new THREE.MeshStandardMaterial({ flatShading: true, color: 0x887e71, roughness: 1 }),
      peat: new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: 0x668241,
        roughness: 0.36,
        transparent: true,
        opacity: 0.91,
      }),
      silt: new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: 0x896348,
        roughness: 0.3,
        transparent: true,
        opacity: 0.9,
      }),
      pool: new THREE.MeshStandardMaterial({
        color: 0x658c83,
        roughness: 0.23,
        transparent: true,
        opacity: 0.69,
        depthWrite: false,
      }),
    };
    if(exploration){
      this.colors.flagPole=new THREE.MeshBasicMaterial({color:0x725642});
      this.colors.flagCloth=new THREE.MeshBasicMaterial({color:0xffba20,side:THREE.DoubleSide});
    }
    this.rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const pos = this.rockGeo.attributes.position;
    for (let i = 0; !technicalPlus && i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      pos.setXYZ(i, x + 0.13 * y, Math.min(0.79, y + 0.16 * x * z), z + 0.13 * x * y);
    }
  }

  localCenter(index) {
    return -(index - this.originIndex) * WORLD_CONFIG.chunkLength;
  }

  update(distance, vehicle = null) {
    const current = Math.floor((distance + 30) / WORLD_CONFIG.chunkLength);
    const radius = Math.floor(WORLD_CONFIG.activeChunks / 2),
      wanted = new Set();
    for (let k = -radius; k <= radius; k++) wanted.add(current + k);
    for (const [index, chunk] of this.chunks) if (!wanted.has(index)) this.remove(index, chunk);
    for (const index of wanted) if (!this.chunks.has(index)) this.add(index);
    if (Math.abs(current - this.originIndex) >= 8) {
      const delta = this.rebase(current);
      if (vehicle && delta) vehicle.shift(0, -delta);
    }
    // Only numerical data is staged. No sixth scene or physics body is created.
    if (vehicle) {
      const delta = distance - current * 60;
      const direction =
        distance === this.lastDistance
          ? this.direction
          : Math.sign(distance - (this.lastDistance ?? distance));
      this.lastDistance = distance;
      if (direction) this.direction = direction;
      const next = current + (this.direction || 1) * 3;
      if (!this.chunks.has(next)) {
        if (this.worker && this.requested === null && !this.cache.has(next)) {
          this.requested = next;
          this.worker.postMessage({ seed: this.seed, index: next, technicalPlus:this.technicalPlus, winter:this.winter });
        }
        if (!this.worker || this.cache.has(next)) this.stage(next);
      }
    }
    return current;
  }

  *bake(index) {
    // Preserve the saved neighbourhood and never split an elevated pass.
    const slot = ((index % 20) + 20) % 20;
    const pass = slot >= 7 && slot <= 9;
    const legacy =
      this.legacyCenter !== null &&
      Math.abs((pass ? index - slot + 8 : index) - this.legacyCenter) <= (pass ? 3 : 2);
    const plan = this.technicalPlus ? technicalPlan(this.seed,index,this.techLand) : this.classicPlus ? classicPlusPlan(this.seed, index, this.classicLand) : this.natural
      ? naturalPlan(this.seed, index, this.cache.get(index)?.field)
      : makeChunkPlan(this.seed, index, { travel: this.travel && !legacy });
    if (this.exploration) applyExploration(plan,this.exploration);
    if (this.course && index === 3) this.course(plan);
    const data = this.cache.get(index) ?? (yield* bakeTerrain(plan));
    if (this.natural || this.technicalPlus) this.remember(index, { ...data, field: plan.field });
    return { ...data, plan };
  }
  remember(index, data) {
    this.cache.delete(index);
    this.cache.set(index, data);
    if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value);
  }
  stage(index) {
    if (!this.pending || this.pending.index !== index) this.pending = { index, steps: this.bake(index) };
    const job = this.pending;
    if (!job.result) job.result = job.steps.next().value;
    return job.result;
  }
  add(index) {
    while (!this.stage(index)) {}
    const { plan, vertices, colors, samples, indices, wet, wings, profiles, basins, snow } = this.pending.result;
    if(basins)attachBasins(plan,vertices,basins);
    this.pending = null;
    const { THREE: T, RAPIER } = this,
      centerZ = this.localCenter(index);
    const group = new T.Group();
    group.position.z = centerZ;
    group.name = `chunk-${index}-${plan.type}`;
    const terrainGeo = new T.BufferGeometry();
    terrainGeo.setAttribute('wet', new T.BufferAttribute(wet, 1));
    terrainGeo.setAttribute('position', new T.BufferAttribute(vertices, 3));
    terrainGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
    // Soil removes individual faces when it replaces them with deformable tiles.
    terrainGeo.setIndex(new T.BufferAttribute(indices.slice(), 1));
    terrainGeo.computeVertexNormals();
    const tracks = this.winter ? new SnowTracks(this.colors.grass,this.lights) : null;
    const ground = new T.Mesh(terrainGeo, tracks?.material ?? this.colors.grass);
    ground.receiveShadow = true;
    group.add(ground);

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, WORLD_CONFIG.heightScale / 2, centerZ),
    );
    const colliderHandles = [],
      info = { plan, centerZ, samples, profiles, snow, tracks };
    const soil = new Soil(
      this,
      { plan, vertices, colors, wet, indices, terrainGeo },
      group,
      body,
      info,
      colliderHandles,
      WORLD_CONFIG.heightScale / 2,
    );
    const terrainCollider = this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(
        vertices,
        new Uint32Array(soil.fixed),
        RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
      )
        .setTranslation(0, -WORLD_CONFIG.heightScale / 2, 0)
        .setFriction(0.84),
      body,
    );
    colliderHandles.push(terrainCollider.handle);
    this.colliderMap.set(terrainCollider.handle, info);

    if (wings) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.BufferAttribute(wings.pos, 3));
      geometry.setAttribute('color', new T.BufferAttribute(wings.rgb, 3));
      geometry.setAttribute('wet', new T.BufferAttribute(new Float32Array(wings.pos.length / 3), 1));
      geometry.setIndex(new T.BufferAttribute(wings.faces, 1));
      geometry.computeVertexNormals();
      const mesh = new T.Mesh(geometry, tracks?.material ?? this.colors.grass);
      mesh.receiveShadow = true;
      group.add(mesh);
      const side = this.world.createCollider(
        RAPIER.ColliderDesc.trimesh(wings.pos, wings.faces, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
          .setTranslation(0, -WORLD_CONFIG.heightScale / 2, 0)
          .setFriction(0.84),
        body,
      );
      this.colliderMap.set(side.handle, info);
      colliderHandles.push(side.handle);
      if(plan.geography)this.addRiver(group, plan);
    }
    decorate(group, plan);
    plan.trees.forEach((tree) => {
      const y = plan.heightAt(tree.x, tree.z);
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(1.0, tree.radius).setTranslation(
          tree.x,
          y + 1 - WORLD_CONFIG.heightScale / 2,
          tree.z,
        ),
        body,
      );
      this.colliderSurface.set(collider.handle, SURFACES.rock);
      colliderHandles.push(collider.handle);
    });
    const rocks = new T.InstancedMesh(this.rockGeo, this.colors.rock, Math.max(1, plan.rocks.length));
    rocks.count = plan.rocks.length;
    plan.rocks.forEach((rock, i) => {
      const y = plan.heightAt(rock.x, rock.z);
      DUMMY.position.set(rock.x, y - rock.radius * rock.sunk, rock.z);
      DUMMY.scale.set(rock.radius, rock.radius, rock.radius);
      DUMMY.rotation.set(0.38 * (i % 3), i * 1.13, 0.08);
      DUMMY.updateMatrix();
      rocks.setMatrixAt(i, DUMMY.matrix);
      if (rock.radius < 0.125) return;
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.ball(rock.radius)
          .setTranslation(rock.x, y - rock.radius * rock.sunk - WORLD_CONFIG.heightScale / 2, rock.z)
          .setFriction(0.9),
        body,
      );
      this.colliderSurface.set(collider.handle, SURFACES.rock);
      colliderHandles.push(collider.handle);
    });
    rocks.castShadow = rocks.receiveShadow = true;
    group.add(rocks);

    for (const { x, y, z, r, angle, length } of plan.logs) {
      const q = new T.Quaternion().setFromEuler(new T.Euler(0, angle, Math.PI / 2, 'YXZ'));
      const col = this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(length / 2, r)
          .setRotation(q)
          .setTranslation(x, y - WORLD_CONFIG.heightScale / 2, z),
        body,
      );
      colliderHandles.push(col.handle);
      this.colliderSurface.set(col.handle, SURFACES.wood);
    }
    for (const pool of plan.pools) {
      const disk = new T.Mesh(
        new T.CircleGeometry(1, 24),
        pool.peat ? this.colors.peat : pool.depth ? this.colors.silt : this.colors.pool,
      );
      if (pool.depth) {
        const g = disk.geometry;
        const tint = new Float32Array(g.attributes.position.count * 3).fill(1);
        tint.fill(1 - Math.min(0.48, pool.depth * 0.68), 0, 3);
        g.setAttribute('color', new T.BufferAttribute(tint, 3));
      }
      if (pool.classicSkew !== undefined) {
        const pos = disk.geometry.attributes.position;
        for (let i = 0; !this.technicalPlus && i < pos.count; i++) pos.setY(i, pos.getY(i) - pool.classicSkew * pos.getX(i) * pool.rx / pool.rz);
        pos.needsUpdate = true;
        disk.geometry.computeBoundingSphere();
      }
      disk.rotation.x = -Math.PI / 2;
      const factor = pool.classicSkew !== undefined ? 1.05 : pool.depth ? 1 : 0.81;
      disk.scale.set(pool.rx * factor, pool.rz * factor, 1);
      disk.position.set(pool.x, pool.y, pool.z);
      group.add(disk);
    }
    if (basins?.points.length) this.addTechnicalWater(group,basins);
    if (plan.riverZ !== null) {
      const water = new T.Mesh(new T.PlaneGeometry(50, plan.span + 4, 80, 40), this.colors.water);
      const pos = water.geometry.attributes.position,
        c = new T.Color(),
        tones = new Float32Array(pos.count * 3);
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j),
          z = plan.riverZ - pos.getY(j);
        const bed = plan.heightAt(x, z);
        c.set(0x126378)
          .lerp(new T.Color(0x4ec4b2), Math.min(1, Math.max(0, (bed + 1.06) * 0.96)))
          .toArray(tones, j * 3);
      }
      water.geometry.setAttribute(
        'flow',
        new T.BufferAttribute(new Float32Array(pos.count).fill(plan.flow ?? 1.5), 1),
      );
      water.geometry.setAttribute('color', new T.BufferAttribute(tones, 3));
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.34, plan.riverZ);
      group.add(water);
    }
    if(this.exploration) addFlags({plan,group,index},this.exploration,this.colors);
    this.root.add(group);
    this.chunks.set(index, { index, tracks, soil, plan, group, body, terrainCollider, centerZ, colliderHandles });
    if (this.onSurfaceCount) this.onSurfaceCount(this.colliderMap.size);
    return this.chunks.get(index);
  }

  addTechnicalWater(group,{points:pos,colors:rgb}) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
    group.add(new THREE.Mesh(g,this.colors.technicalWater));
  }

  addRiver(group, plan) {
    // One 5 m water grid; shoreline detail comes from intersection with the actual ground.
    const points = [],
      colors = [],
      faces = [],
      c = new THREE.Color(),
      shallow = new THREE.Color(0x4ec4b2);
    const cols = 61,
      rows = 13,
      heights = [];
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const x = -150 + i * 5,
          z = 30 - j * 5,
          h = plan.heightAt(x, z);
        heights.push(h);
        points.push(x, -z, 0);
        c.set(0x126378)
          .lerp(shallow, Math.max(0, Math.min(1, 1 + h - plan.waterLevel)))
          .toArray(colors, colors.length);
      }
    for (let i = 0; i < cols - 1; i++)
      for (let j = 0; j < rows - 1; j++) {
        const a = i * rows + j,
          b = a + rows;
        if (Math.min(heights[a], heights[a + 1], heights[b], heights[b + 1]) > plan.waterLevel + 0.35)
          continue;
        if (plan.geography(-147.5 + i * 5, 27.5 - j * 5, 3) < 0.1) continue;
        faces.push(a, b, a + 1, b, b + 1, a + 1);
      }
    if (!faces.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute(
      'flow',
      new THREE.Float32BufferAttribute(new Float32Array(heights.length).fill(plan.flow), 1),
    );
    g.setIndex(faces);
    g.computeVertexNormals();
    const water = new THREE.Mesh(g, this.colors.water);
    water.rotation.x = -Math.PI / 2;
    water.position.y = plan.waterLevel;
    group.add(water);
  }

  snapshot() {
    const records = new Map(this.history);
    for (const c of this.chunks.values()) if (c.soil.cells.size) records.set(c.index, c.soil.cells);
    return [...records]
      .sort(
        ([a], [b]) =>
          Number(this.chunks.has(b)) - Number(this.chunks.has(a)) ||
          Math.abs(a - this.originIndex) - Math.abs(b - this.originIndex),
      )
      .slice(0, 8)
      .map(([i, cells]) => [i, [...cells].slice(-6000)]);
  }
  remove(index, chunk) {
    this.beforeUnload?.(chunk);
    chunk.tracks?.dispose();
    chunk.group.userData.foam?.material.dispose();
    if (chunk.soil.cells.size) {
      this.history.delete(index);
      this.history.set(index, [...chunk.soil.cells].slice(-6000));
      if (this.history.size > 8) this.history.delete(this.history.keys().next().value);
    }
    this.root.remove(chunk.group);
    chunk.group.userData.mat.dispose();
    chunk.group.userData.grass?.material.dispose();
    chunk.group.userData.treeMat.dispose();
    chunk.group.userData.edge.material.dispose();
    chunk.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && ![this.rockGeo].includes(o.geometry)) o.geometry.dispose();
    });
    this.world.removeRigidBody(chunk.body);
    for (const handle of chunk.colliderHandles) {
      this.colliderMap.delete(handle);
      this.colliderSurface.delete(handle);
    }
    this.chunks.delete(index);
    if (this.onSurfaceCount) this.onSurfaceCount(this.colliderMap.size);
  }

  surfaceAt(collider, point) {
    if (!collider) return SURFACES.dirt;
    const direct = this.colliderSurface.get(collider.handle);
    if (direct) return direct;
    const found = this.colliderMap.get(collider.handle);
    if (!found) return SURFACES.dirt;
    const { plan, centerZ } = found,
      z = point.z - centerZ,
      x = point.x;
    if ((plan.geography || plan.technicalPlus) && Math.abs(x) > 25) {
      if(plan.winter)return winterMaterial(42);
      const s = plan.surface(x, z, point.y);
      return s === 'water' ? submerged : s === 'damp' ? damp : SURFACES[s] || SURFACES.grass;
    }
    const cell=Math.round((x+25)*2)*WORLD_CONFIG.gridZ+Math.round((30-z)*2);
    if(found.snow?.[cell])return winterMaterial(found.snow[cell]);
    let sample=sampledMaterials[found.samples[cell]]||SURFACES.dirt;
    if(found.profiles&&sample.mud)sample=beds[+(sample===peat)][found.profiles[cell]];
    // Hot weather edits can swap coefficients without rebuilding the mesh.
    const override = climate.materials[plan.type];
    if (!override) return sample;
    const grip = override.grip ?? 1,
      resistance = override.resistance ?? 1;
    const cache = (found.adjusted ??= new Map());
    const old = cache.get(sample);
    if (old?.grip === grip && old.resistance === resistance) return old;
    const adjusted = { ...sample, grip, resistance, mu: sample.mu * grip, crr: sample.crr * resistance };
    cache.set(sample, adjusted);
    return adjusted;
  }

  rebase(newOrigin) {
    const delta = (newOrigin - this.originIndex) * WORLD_CONFIG.chunkLength;
    if (!delta) return 0;
    for (const chunk of this.chunks.values()) {
      const p = chunk.body.translation();
      chunk.body.setTranslation({ x: p.x, y: p.y, z: p.z + delta }, false);
      chunk.group.position.z += delta;
      chunk.centerZ += delta;
      const info = this.colliderMap.get(chunk.terrainCollider.handle);
      if (info) info.centerZ += delta;
    }
    this.originIndex = newOrigin;
    return delta;
  }

  dispose() {
    this.worker?.terminate();
    this.cache.clear();
    for (const [index, chunk] of [...this.chunks]) this.remove(index, chunk);
    this.pending = null;
    for (const mat of Object.values(this.colors)) mat.dispose();
    this.rockGeo.dispose();
  }
}

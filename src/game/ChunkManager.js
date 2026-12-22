import * as THREE from 'three';
import { SURFACES } from '../vehicle/tire.js';
import { makeChunkPlan, WORLD_CONFIG } from './WorldGenerator.js';

import { decorate, terrainColor } from './Grove.js';
const DUMMY = new THREE.Object3D();
export class ChunkManager {
  constructor({
    THREE: Three = THREE,
    RAPIER,
    world,
    root,
    seed = 1,
    originIndex = 0,
    onSurfaceCount = null,
  }) {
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
        color: 0x269e9c,
        roughness: 0.24,
        metalness: 0,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      }),
      rock: new THREE.MeshStandardMaterial({ flatShading: true, color: 0x887e71, roughness: 1 }),
      bridge: new THREE.MeshStandardMaterial({ color: 0x8c704d, roughness: 0.9 }),
    };
    this.rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const pos = this.rockGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      pos.setXYZ(i, x + 0.13 * y, Math.min(0.79, y + 0.16 * x * z), z + 0.13 * x * y);
    }
    this.bridgeGeo = new THREE.BoxGeometry(1, 1, 1);
  }

  localCenter(index) {
    return -(index - this.originIndex) * WORLD_CONFIG.chunkLength;
  }

  update(distance, vehicle = null) {
    const current = Math.floor((distance + 20) / WORLD_CONFIG.chunkLength);
    const radius = Math.floor(WORLD_CONFIG.activeChunks / 2),
      wanted = new Set();
    for (let k = -radius; k <= radius; k++) wanted.add(current + k);
    for (const [index, chunk] of this.chunks) if (!wanted.has(index)) this.remove(index, chunk);
    for (const index of wanted) if (!this.chunks.has(index)) this.add(index);
    if (Math.abs(current - this.originIndex) >= 8) {
      const delta = this.rebase(current);
      if (vehicle && delta) vehicle.shift(0, -delta);
    }
    return current;
  }

  add(index) {
    const { THREE: T, RAPIER } = this,
      plan = makeChunkPlan(this.seed, index),
      centerZ = this.localCenter(index);
    const group = new T.Group();
    group.position.z = centerZ;
    group.name = `chunk-${index}-${plan.type}`;
    const nx = WORLD_CONFIG.gridX,
      nz = WORLD_CONFIG.gridZ,
      heights = new Float32Array(nx * nz);
    const vertices = new Float32Array(nx * nz * 3),
      colors = new Float32Array(nx * nz * 3),
      indices = [];
    for (let ix = 0; ix < nx; ix++)
      for (let iz = 0; iz < nz; iz++) {
        const x = -WORLD_CONFIG.width / 2 + (ix * WORLD_CONFIG.width) / (nx - 1),
          z = 20 - (iz * WORLD_CONFIG.chunkLength) / (nz - 1);
        const h = plan.heightAt(x, z),
          i = ix * nz + iz;
        heights[ix * nz + nz - 1 - iz] = h / WORLD_CONFIG.heightScale - 0.5;
        vertices[i * 3] = x;
        vertices[i * 3 + 1] = h;
        vertices[i * 3 + 2] = z;
        terrainColor(plan, x, z, h).toArray(colors, i * 3);
      }
    for (let ix = 0; ix < nx - 1; ix++)
      for (let iz = 0; iz < nz - 1; iz++) {
        const a = ix * nz + iz,
          b = (ix + 1) * nz + iz,
          c = a + 1,
          d = b + 1;
        indices.push(a, b, c, b, d, c);
      }
    const wet = new Float32Array(nx * nz);
    if (plan.mud)
      for (let i = 0; i < wet.length; i++) {
        const x = vertices[3 * i],
          z = vertices[3 * i + 2],
          m = plan.mud;
        if (((x - m.x) / m.rx) ** 2 + ((z - m.z) / m.rz) ** 2 < 0.87) wet[i] = 1;
      }
    const terrainGeo = new T.BufferGeometry();
    terrainGeo.setAttribute('wet', new T.BufferAttribute(wet, 1));
    terrainGeo.setAttribute('position', new T.BufferAttribute(vertices, 3));
    terrainGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
    terrainGeo.setIndex(indices);
    terrainGeo.computeVertexNormals();
    const ground = new T.Mesh(terrainGeo, this.colors.grass);
    ground.receiveShadow = true;
    group.add(ground);

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, WORLD_CONFIG.heightScale / 2, centerZ),
    );
    const terrainCollider = this.world.createCollider(
      RAPIER.ColliderDesc.heightfield(nz - 1, nx - 1, heights, {
        x: WORLD_CONFIG.width,
        y: WORLD_CONFIG.heightScale,
        z: WORLD_CONFIG.chunkLength,
      }).setFriction(0.84),
      body,
    );
    const colliderHandles = [terrainCollider.handle];
    this.colliderMap.set(terrainCollider.handle, { plan, centerZ });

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
      DUMMY.position.set(rock.x, y + rock.radius * 0.68, rock.z);
      DUMMY.scale.set(rock.radius * 1.15, rock.radius * 1.22, rock.radius * 1.08);
      DUMMY.rotation.set(0.38 * (i % 3), i * 1.13, 0.08);
      DUMMY.updateMatrix();
      rocks.setMatrixAt(i, DUMMY.matrix);
      const collider = this.world.createCollider(
        RAPIER.ColliderDesc.ball(rock.radius)
          .setTranslation(rock.x, y + rock.radius - WORLD_CONFIG.heightScale / 2, rock.z)
          .setFriction(0.9),
        body,
      );
      this.colliderSurface.set(collider.handle, SURFACES.rock);
      colliderHandles.push(collider.handle);
    });
    rocks.castShadow = rocks.receiveShadow = true;
    group.add(rocks);

    if (plan.riverZ !== null) {
      const water = new T.Mesh(new T.PlaneGeometry(WORLD_CONFIG.width, 5.2, 100, 40), this.colors.water);
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.34, plan.riverZ);
      group.add(water);
      const bx = plan.routeAtZ(plan.riverZ) + plan.bridgeShift,
        deckY = 0.62;
      const deck = new T.Mesh(this.bridgeGeo, this.colors.bridge);
      deck.position.set(bx, deckY, plan.riverZ);
      deck.scale.set(3.9, 0.26, 5.2);
      deck.updateMatrix();
      deck.matrixAutoUpdate = false;
      group.add(deck);
      const bridgeCol = this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(1.95, 0.13, 2.6)
          .setTranslation(bx, deckY - WORLD_CONFIG.heightScale / 2, plan.riverZ)
          .setFriction(0.8),
        body,
      );
      this.colliderSurface.set(bridgeCol.handle, SURFACES.wood);
      colliderHandles.push(bridgeCol.handle);
    }
    this.root.add(group);
    this.chunks.set(index, { index, plan, group, body, terrainCollider, centerZ, colliderHandles });
    if (this.onSurfaceCount) this.onSurfaceCount(this.colliderMap.size);
    return this.chunks.get(index);
  }

  remove(index, chunk) {
    this.root.remove(chunk.group);
    chunk.group.userData.mat.dispose();
    chunk.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && ![this.rockGeo, this.bridgeGeo].includes(o.geometry)) o.geometry.dispose();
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
    if (plan.riverZ !== null && Math.abs(z - plan.riverZ) < 2.7) {
      const bridgeX = plan.routeAtZ(plan.riverZ) + plan.bridgeShift;
      if (Math.abs(x - bridgeX) > 2.05) return SURFACES.water;
    }
    if (plan.mud && ((x - plan.mud.x) / plan.mud.rx) ** 2 + ((z - plan.mud.z) / plan.mud.rz) ** 2 < 1)
      return SURFACES.mud;
    if (
      (plan.type === 'fork' ? [-1, 1] : [0]).some(
        (b) => Math.abs(x - plan.routeAtZ(z, b)) < (b ? 1.48 : 2.12),
      )
    )
      return SURFACES.dirt;
    return plan.type === 'rocky' && Math.abs(x) < 8 ? SURFACES.rock : SURFACES.grass;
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
    for (const [index, chunk] of [...this.chunks]) this.remove(index, chunk);
    for (const mat of Object.values(this.colors)) mat.dispose();
    this.rockGeo.dispose();
    this.bridgeGeo.dispose();
  }
}

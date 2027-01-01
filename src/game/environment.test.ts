import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { terrainSurface } from './sceneryTerrain';
import { updateFocusSceneryLodTier } from './focusScenery';
import { createFocusUniformState } from './inFocusShader';
import { buildWorldByMapId } from './themedWorlds';
import { MAP_IDS } from './maps';
import { TRACK_SAMPLES } from './trackMath';
import type { ProceduralTexturePack } from './textures';

test('terrain grounding matches ray hits on both halves of a displaced cell and rejects missing terrain', () => {
  const grid = new THREE.PlaneGeometry(12, 16, 2, 2).rotateX(-Math.PI / 2).translate(0, 0, -2160);
  const p = grid.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, 7 * Math.sin(i));
  const sample = terrainSurface(grid);
  const mesh = new THREE.Mesh(grid, new THREE.MeshBasicMaterial());
  try {
    for (const x of [-5, -2, 1, 5]) {
      for (const z of [-2167, -2161, -2158, -2153]) {
        const ray = new THREE.Raycaster(new THREE.Vector3(x, 30, z), new THREE.Vector3(0, -1, 0));
        assert.ok(Math.abs(ray.intersectObject(mesh)[0].point.y - sample(x, z)) < 1e-5);
      }
    }
    assert.ok(Number.isNaN(sample(20, -2160)));
  } finally {
    mesh.material.dispose();
    grid.dispose();
  }
});

for (const id of MAP_IDS) {
  test(id + ' has one course-spanning cloud batch and releases it on map change', () => {
    const texture = new THREE.Texture();
    const textures = new Proxy({}, { get: () => texture }) as ProceduralTexturePack;
    const world = buildWorldByMapId(id, textures, createFocusUniformState('balanced'));
    let released = false;
    try {
      const clouds = world.root.getObjectByName('Valley cloud banks');
      assert.ok(clouds instanceof THREE.InstancedMesh);
      clouds.addEventListener('dispose', () => { released = true; });
      const bounds = new THREE.Box3().setFromObject(clouds);
      assert.ok(bounds.max.z >= TRACK_SAMPLES[0].pos.z - 90);
      assert.ok(bounds.min.z <= TRACK_SAMPLES.at(-1)!.pos.z + 90);
      if (id === 'horizon') assert.equal(world.root.getObjectByName('Distant mountain ring'), undefined);
    } finally {
      world.dispose();
      texture.dispose();
    }
    assert.ok(released);
  });
}

for (const id of ['pinecrest', 'ice'] as const) {
  test(id + ' preserves dense stands, reduces active trees on low and culls distant zones', () => {
    const texture = new THREE.Texture();
    const textures = new Proxy({}, { get: () => texture }) as ProceduralTexturePack;
    const world = buildWorldByMapId(id, textures);
    try {
      world.root.updateMatrixWorld(true);
      const zones = world.sceneryLods!.filter(h => h.forestBatches?.length);
      const camera = new THREE.PerspectiveCamera();
      const count = () => zones.reduce((n, h) => n + h.forestBatches![0].count, 0);
      const balanced = count();
      assert.ok(balanced > 4000);
      updateFocusSceneryLodTier(zones, 'low');
      assert.ok(count() < balanced * 0.7);
      updateFocusSceneryLodTier(zones, 'ultra');
      assert.ok(count() > balanced);
      for (const { lod, forestBatches } of zones) {
        for (const batch of forestBatches!) assert.equal(batch.count, batch.instanceMatrix.count);
        let nearTriangles = 0;
        for (const distance of [0, 220, 600]) {
          camera.position.copy(lod.position);
          camera.position.z += distance;
          camera.updateMatrixWorld();
          lod.update(camera);
          let triangles = 0;
          lod.traverseVisible(obj => {
            if (obj instanceof THREE.InstancedMesh) {
              triangles += obj.count * (obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3;
            }
          });
          if (distance === 0) nearTriangles = triangles;
          else if (distance === 220) assert.ok(triangles > 0 && triangles < nearTriangles);
          else assert.equal(triangles, 0);
        }
      }
      updateFocusSceneryLodTier(zones, 'balanced');
      assert.equal(count(), balanced);
    } finally {
      world.dispose();
      texture.dispose();
    }
  });
}

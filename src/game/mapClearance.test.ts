import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { MAP_IDS } from './maps';
import { activateCourse, getTerrainHeightAt, ROAD_HALF_WIDTH, TRACK_SAMPLES } from './trackMath';
import { buildWorldByMapId } from './themedWorlds';
import type { ProceduralTexturePack } from './textures';

for (const mapId of MAP_IDS.filter(id => id !== 'horizon')) {
  test(mapId + ' keeps the full course and runoff outside rendered mountains at both detail levels', () => {
    // No browser or image decoder required for geometry checks.
    const texture = new THREE.Texture();
    const textures = new Proxy({}, { get: () => texture }) as ProceduralTexturePack;
    const world = buildWorldByMapId(mapId, textures);
    try {
      world.root.updateMatrixWorld(true);
      let rings = 0;
      let cliffs = 0;
      const matrix = new THREE.Matrix4();
      const vertex = new THREE.Vector3();
      const origin = new THREE.Vector3();
      world.root.traverse(mesh => {
        if (!(mesh instanceof THREE.InstancedMesh)) return;
        const distant = mesh.name === 'Distant mountain ring';
        if (!distant && mesh.name !== 'Rock outcrops') return;
        const vertices = mesh.geometry.getAttribute('position');
        for (let i = 0; i < mesh.count; i++) {
          if (distant) rings++;
          else cliffs++;
          mesh.getMatrixAt(i, matrix);
          matrix.premultiply(mesh.matrixWorld);
          origin.setFromMatrixPosition(matrix);
          let radius = 0;
          for (let v = 0; v < vertices.count; v++) {
            vertex.fromBufferAttribute(vertices, v).applyMatrix4(matrix);
            radius = Math.max(radius, Math.hypot(vertex.x - origin.x, vertex.z - origin.z));
          }
          const clearance = radius + ROAD_HALF_WIDTH + (distant ? 300 : 1.5);
          for (let j = 1; j < TRACK_SAMPLES.length; j++) {
            const a = TRACK_SAMPLES[j - 1].pos;
            const b = TRACK_SAMPLES[j].pos;
            const x = origin.x - a.x, z = origin.z - a.z;
            const dx = b.x - a.x, dz = b.z - a.z;
            const t = THREE.MathUtils.clamp((x * dx + z * dz) / (dx * dx + dz * dz), 0, 1);
            if ((x - dx * t) ** 2 + (z - dz * t) ** 2 < clearance ** 2) {
              assert.fail(mesh.name + ' intersects road buffer at ' + TRACK_SAMPLES[j].s);
            }
          }
        }
      });
      assert.ok(rings > 0 && cliffs >= 200);
    } finally {
      world.dispose();
      texture.dispose();
    }
  });
}

test('the valley remains open beyond the end of the runoff', () => {
  activateCourse('pinecrest');
  const end = TRACK_SAMPLES.at(-1)!.pos;
  for (let dz = 0; dz <= 240; dz += 5) {
    for (let dx = -20; dx <= 20; dx += 2) {
      assert.ok(getTerrainHeightAt(end.x + dx, end.z - dz) < end.y);
    }
  }
});

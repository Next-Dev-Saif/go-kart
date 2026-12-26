import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyInFocusMaterial, type InFocusUniformState } from './inFocusShader';
import type { MapId } from './maps';
import { ROAD_HALF_WIDTH, TRACK_SAMPLES, roadToWorld } from './trackMath';

type Part = {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  x: number;
  y: number;
  z: number;
  tilt?: number;
};

/** Build a single instanced patch per biome, with its origin on the road shoulder. */
function shoulderPatch(map: MapId): THREE.BufferGeometry {
  if (map === 'ice') return new THREE.SphereGeometry(1, 12, 6).scale(0.38, 0.21, 1.15);
  if (map === 'pinecrest') {
    const blades: number[] = [];
    for (let i = 0; i < 32; i++) {
      const angle = i * 2.4;
      const x = Math.sin(angle) * 0.24;
      const z = Math.cos(angle * 0.7) * 0.55;
      const height = 0.24 + 0.13 * Math.cos(i * 1.9);
      const dx = Math.cos(angle) * 0.023, dz = Math.sin(angle) * 0.023;
      blades.push(x - dx, -0.08, z - dz, x + dx, -0.08, z + dz, x * 1.45, height, z * 1.16);
    }
    const tuft = new THREE.BufferGeometry();
    tuft.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
    tuft.computeVertexNormals();
    return tuft;
  }
  const pieces: THREE.BufferGeometry[] = [];
  if (map === 'cyberpunk' || map === 'air') {
    for (const x of [-0.21, 0.21]) pieces.push(new THREE.BoxGeometry(0.04, 0.07, 1.12).translate(x, 0, 0));
    for (let i = -5; i <= 5; i++) pieces.push(new THREE.BoxGeometry(0.39, 0.06, 0.055).translate(0, 0, i / 10));
  } else {
    for (let i = 0; i < 6; i++) {
      const radius = 0.08 + 0.13 * Math.abs(Math.cos(i * 2));
      pieces.push(new THREE.DodecahedronGeometry(radius).scale(1, 0.6, 0.8)
        .rotateY(i).translate(0.14 * Math.sin(i * 2), 0, i * 0.19 - 0.48));
    }
  }
  const patch = mergeGeometries(pieces);
  pieces.forEach(part => part.dispose());
  return patch;
}

/**
 * Spatial LOD near-field roadside micro-props (shown only inside the in-focus outer zone)
 * so close-up shoulders look tactile while distant camera frames pay zero draw/vertex cost.
 */
function installFocusLodScatter(
  root: THREE.Group,
  map: MapId,
  focusUniforms: InFocusUniformState | undefined,
  own: <T extends { dispose(): void }>(r: T) => T,
): void {
  const accentColor =
    map === 'pinecrest' ? 0x81904d :
    map === 'cyberpunk' ? 0x1e293b :
    map === 'volcano' ? 0x3b2c26 :
    map === 'air' ? 0x7dd3fc :
    map === 'desert' ? 0xd9a76a :
    0xcbe7f7;
  const rough = map === 'ice' ? 0.36 : map === 'cyberpunk' || map === 'air' ? 0.34 : 0.92;
  const metal = map === 'cyberpunk' || map === 'air' ? 0.72 : 0.04;

  const scatterMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: accentColor,
        side: map === 'pinecrest' ? THREE.DoubleSide : THREE.FrontSide,
        roughness: rough,
        metalness: metal,
        envMapIntensity: map === 'ice' || map === 'cyberpunk' || map === 'air' ? 0.65 : 0.2,
      }),
      focusUniforms,
      {
        mode: map === 'volcano' ? 'volcano' : map === 'ice' ? 'ice' : map === 'cyberpunk' ? 'metal' : map === 'air' ? 'skydeck' : map === 'desert' ? 'sand' : 'meadow',
        triplanar: map === 'pinecrest' || map === 'volcano' || map === 'desert',
        emberCracks: map === 'volcano',
        snowGlint: map === 'ice',
      },
    ),
  );

  const geometry = own(shoulderPatch(map));
  const dummy = new THREE.Object3D();
  const basis = new THREE.Matrix4();
  const shade = new THREE.Color();
  const axis = new THREE.Vector3();
  const cellSize = 18;
  for (let i = 0; i < TRACK_SAMPLES.length; i += cellSize) {
    const cell = TRACK_SAMPLES.slice(i, i + cellSize);
    const stations = cell.filter(sp => !sp.isBridge && !sp.isTunnel);
    if (!stations.length) continue;
    const lod = new THREE.LOD();
    const center = cell[Math.floor(cell.length / 2)].pos;
    lod.position.set(center.x, center.y, center.z);
    const patches = own(new THREE.InstancedMesh(geometry, scatterMat, stations.length * 2));
    let count = 0;
    for (const sp of stations) {
      basis.makeBasis(new THREE.Vector3().copy(sp.right), new THREE.Vector3().copy(sp.up),
        new THREE.Vector3().copy(sp.tangent).negate());
      for (const side of [-1, 1]) {
        const noise = Math.sin(sp.s * 0.173 + side * 1.67);
        const urban = map === 'cyberpunk' || map === 'air';
        if (urban ? Math.floor(sp.s / 6) % 4 !== 0 : noise < -0.58) continue;
        const lat = side * (ROAD_HALF_WIDTH + (urban ? 1.12 : 1.12 + noise * 0.24));
        const wp = roadToWorld(sp.s, lat, urban ? -0.006 : -0.04);
        dummy.position.copy(wp).sub(lod.position);
        dummy.quaternion.setFromRotationMatrix(basis);
        if (!urban) dummy.rotateOnAxis(axis.set(0, 1, 0), noise * 0.18);
        const scale = urban ? 1 : 0.84 + noise * 0.28;
        dummy.scale.set(scale, scale, urban ? 1 : 1.4 + 0.7 * Math.cos(sp.s));
        dummy.updateMatrix();
        patches.setMatrixAt(count, dummy.matrix);
        patches.setColorAt(count++, shade.setScalar(0.85 + noise * 0.14));
      }
    }
    patches.count = count;
    patches.receiveShadow = true;
    patches.computeBoundingSphere();
    lod.addLevel(patches, 0);
    lod.addLevel(new THREE.Group(), 175, 0.08);
    root.add(lod);
  }
}

/** Build small roadside structures from shared parts plus in-focus LOD shoulder scatter. */
export function installRoadsideModels(
  root: THREE.Group,
  map: MapId,
  focusUniforms?: InFocusUniformState,
): () => void {
  const resources: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(r: T): T => {
    resources.push(r);
    return r;
  };
  const materials: THREE.MeshStandardMaterial[] = [];
  const material = (
    color: number,
    roughness: number,
    metalness = 0,
    mode: 'wood' | 'metal' | 'rock' | 'volcano' | 'ice' = 'rock',
  ) => {
    const surface = applyInFocusMaterial(
      new THREE.MeshStandardMaterial({ color, roughness, metalness }),
      focusUniforms,
      { mode, emberCracks: mode === 'volcano', snowGlint: mode === 'ice' },
    );
    materials.push(surface);
    return surface;
  };

  const parts: Part[] = [];
  const box = (w: number, h: number, d: number, surface: THREE.MeshStandardMaterial, x: number, y: number, z: number) =>
    parts.push({ geometry: new THREE.BoxGeometry(w, h, d), material: surface, x, y, z });

  if (map === 'pinecrest') {
    const wood = material(0x755238, 0.9, 0, 'wood');
    const galvanized = material(0x889297, 0.48, 0.65, 'metal');
    for (const z of [-1.5, 1.5]) {
      box(0.22, 1.08, 0.23, wood, 0, 0.47, z);
      box(0.025, 0.09, 0.09, galvanized, -0.116, 0.74, z);
    }
    box(0.18, 0.22, 3.42, wood, 0.13, 0.74, 0);
  } else if (map === 'cyberpunk') {
    const concrete = material(0x64666a, 0.93, 0, 'rock');
    const enamel = material(0x505d60, 0.54, 0.37, 'metal');
    const vent = material(0x212728, 0.8, 0.2, 'metal');
    box(0.78, 0.21, 1.22, concrete, 0, 0.09, 0);
    box(0.63, 1.1, 1.04, enamel, 0, 0.75, 0);
    box(0.72, 0.06, 1.14, enamel, 0, 1.32, 0);
    for (const y of [0.88, 0.95, 1.02]) box(0.65, 0.025, 0.64, vent, 0, y, 0);
  } else if (map === 'volcano') {
    const basalt = material(0x4f4442, 0.94, 0.02, 'volcano');
    for (const [x, z, r, h] of [
      [0, 0, 0.42, 1.25],
      [0.16, 0.68, 0.35, 0.7],
      [-0.12, -0.55, 0.28, 0.92],
    ]) {
      parts.push({ geometry: new THREE.CylinderGeometry(r * 0.82, r, h, 6), material: basalt, x, y: h * 0.45, z, tilt: 0.08 });
    }
  } else if (map === 'air') {
    const alloy = material(0xe2e8f0, 0.36, 0.72, 'metal');
    const cyan = material(0x0ea5e9, 0.32, 0.45, 'metal');
    box(0.55, 0.18, 1.35, alloy, 0, 0.08, 0);
    parts.push({ geometry: new THREE.CylinderGeometry(0.055, 0.075, 1.85, 8), material: alloy, x: 0, y: 0.96, z: 0 });
    parts.push({ geometry: new THREE.TorusGeometry(0.28, 0.05, 8, 16), material: cyan, x: 0, y: 1.9, z: 0 });
  } else if (map === 'desert') {
    const cactus = material(0x2f6b3c, 0.88, 0, 'rock');
    const sandBase = material(0xc9965b, 0.94, 0, 'rock');
    parts.push({ geometry: new THREE.CylinderGeometry(0.32, 0.42, 0.25, 7), material: sandBase, x: 0, y: 0.06, z: 0 });
    parts.push({ geometry: new THREE.CylinderGeometry(0.16, 0.18, 1.75, 8), material: cactus, x: 0, y: 0.95, z: 0 });
    parts.push({ geometry: new THREE.CylinderGeometry(0.1, 0.11, 0.72, 7), material: cactus, x: 0.28, y: 1.15, z: 0, tilt: -0.35 });
    parts.push({ geometry: new THREE.CylinderGeometry(0.1, 0.11, 0.62, 7), material: cactus, x: -0.26, y: 0.98, z: 0, tilt: 0.38 });
  } else {
    const snow = material(0xdde3df, 0.89, 0, 'ice');
    const paint = material(0xad5238, 0.7, 0.1, 'metal');
    const white = material(0xf0e9d5, 0.58, 0, 'ice');
    parts.push({ geometry: new THREE.SphereGeometry(0.43, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), material: snow, x: 0, y: -0.06, z: 0 });
    parts.push({ geometry: new THREE.CylinderGeometry(0.035, 0.045, 1.9, 8), material: paint, x: 0, y: 0.93, z: 0 });
    for (const y of [1.38, 1.66]) {
      parts.push({ geometry: new THREE.CylinderGeometry(0.039, 0.04, 0.13, 8), material: white, x: 0, y, z: 0 });
    }
  }

  const stations = TRACK_SAMPLES.filter((_s, i) => i % 18 === 6 && !_s.isBridge && !_s.isTunnel);
  const meshes = parts.map((p) => new THREE.InstancedMesh(p.geometry, p.material, stations.length));
  const anchor = new THREE.Object3D();
  const local = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  stations.forEach((s, i) => {
    const side = i % 2 ? 1 : -1;
    const p = roadToWorld(s.s, side * (ROAD_HALF_WIDTH + 1.04), -0.025);
    anchor.position.set(p.x, p.y, p.z);
    anchor.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z) + (side < 0 ? Math.PI : 0);
    anchor.scale.setScalar(map === 'volcano' ? 0.84 + 0.15 * Math.sin(i * 2.3) : 1);
    anchor.updateMatrix();
    parts.forEach((part, j) => {
      local.position.set(part.x, part.y, part.z);
      local.rotation.z = part.tilt ?? 0;
      local.updateMatrix();
      meshes[j].setMatrixAt(i, matrix.multiplyMatrices(anchor.matrix, local.matrix));
    });
  });
  meshes.forEach((mesh) => {
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  });

  installFocusLodScatter(root, map, focusUniforms, own);

  return () => {
    meshes.forEach((mesh) => mesh.dispose());
    parts.forEach((p) => p.geometry.dispose());
    materials.forEach((m) => m.dispose());
    resources.forEach((r) => r.dispose());
  };
}

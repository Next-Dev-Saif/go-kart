import * as THREE from 'three';
import { applyInFocusMaterial, type InFocusUniformState } from './inFocusShader';
import { installRoadsideModels } from './roadsideModels';
import type { MapId } from './maps';
import type { ProceduralTexturePack } from './textures';
import { ROAD_HALF_WIDTH, TRACK_SAMPLES, roadToWorld } from './trackMath';


/** Join the banked road to the lowered terrain without stretching across bridge spans. */
export function buildShoulder(side: number, map: MapId) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const width = map === 'cyberpunk' ? 2.3 : map === 'air' ? 2.4 : 4.5;
  const edgeDrop = map === 'air' ? -0.95 : -4.2;
  for (let i = 0; i < TRACK_SAMPLES.length; i++) {
    const sp = TRACK_SAMPLES[i];
    const variation = Math.sin(sp.s * 0.23 + side) * Math.sin(sp.s * 0.081);
    const lip = map === 'ice' ? 0.25 + variation * 0.14 : map === 'cyberpunk' || map === 'air' ? 0 : variation * 0.065;
    const profile = [[-0.02, -0.015], [1.45, -0.025], [1.85, lip], [width, edgeDrop]];
    for (const [offset, height] of profile) {
      const p = roadToWorld(sp.s, side * (ROAD_HALF_WIDTH + offset), height);
      positions.push(p.x, p.y, p.z);
      uvs.push((offset - height) / 3.5, sp.s / 3.5);
    }
    if (!i || TRACK_SAMPLES[i - 1].isBridge) continue;
    for (let col = 0; col < 3; col++) {
      const a = (i - 1) * 4 + col;
      if (side > 0) indices.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      else indices.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Shared grounded verges, reflectors and expansion joints with instanced roadside detail. */
export function addWorldDetail(
  root: THREE.Group,
  map: MapId,
  textures: ProceduralTexturePack,
  focusUniforms?: InFocusUniformState,
): () => void {
  const resources: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(resource: T): T => { resources.push(resource); return resource; };
  const vergeColors: Record<MapId, number> = {
    pinecrest: 0x827969,
    cyberpunk: 0x343b47,
    volcano: 0x4b413b,
    ice: 0xd4e1e5,
    air: 0xdbeafe,
    horizon: 0x273357,
    desert: 0xd4a36a,
  };
  const vergeMat = own(applyInFocusMaterial(new THREE.MeshStandardMaterial({
    color: vergeColors[map],
    map: map === 'ice' ? textures.iceFrostMap : map === 'volcano' ? textures.volcanoBasaltMap :
      map === 'cyberpunk' ? textures.brushedMetalMap : map === 'air' ? textures.airDeckMap :
      map === 'desert' ? textures.desertSandMap : textures.rockMap,
    normalMap: map === 'ice' ? textures.snowNormal : map === 'cyberpunk' || map === 'air' ? textures.metalNormal : textures.rockNormal,
    roughnessMap: map === 'ice' ? textures.snowRough : map === 'cyberpunk' || map === 'air' ? textures.metalRough : textures.rockRough,
    roughness: map === 'ice' ? 0.68 : map === 'air' ? 0.42 : 0.94,
    metalness: map === 'air' ? 0.48 : 0.02,
  }), focusUniforms, {
    mode: map === 'ice' ? 'ice' : map === 'volcano' ? 'volcano' : map === 'cyberpunk' ? 'metal' : map === 'air' ? 'skydeck' : map === 'desert' ? 'sand' : 'rock',
    triplanar: map !== 'ice' && map !== 'air',
    snowGlint: map === 'ice',
    slopeMoss: map === 'pinecrest',
  }));
  for (const side of [-1, 1]) {
    const verge = new THREE.Mesh(own(buildShoulder(side, map)), vergeMat);
    verge.receiveShadow = true;
    root.add(verge);
  }
  const samples = TRACK_SAMPLES.filter((s, i) => i % 10 === 0 && !s.isTunnel);
  const housingMat = own(applyInFocusMaterial(new THREE.MeshStandardMaterial({ color: 0x283039, roughness: 0.62, metalness: 0.42 }), focusUniforms, { mode: 'metal' }));
  const reflectorMat = own(new THREE.MeshStandardMaterial({ color: 0xe8d7a9,
    emissive: 0xd69c39, emissiveIntensity: 0.18, roughness: 0.4 }));
  const housings = new THREE.InstancedMesh(own(new THREE.BoxGeometry(0.14, 0.7, 0.12)), housingMat, samples.length * 2);
  const reflectors = new THREE.InstancedMesh(own(new THREE.BoxGeometry(0.1, 0.18, 0.13)), reflectorMat, samples.length * 2);
  const dummy = new THREE.Object3D();
  const basis = new THREE.Matrix4();
  let index = 0;
  for (const sample of samples) {
    basis.makeBasis(new THREE.Vector3(sample.right.x, sample.right.y, sample.right.z),
      new THREE.Vector3(sample.up.x, sample.up.y, sample.up.z),
      new THREE.Vector3(-sample.tangent.x, -sample.tangent.y, -sample.tangent.z));
    for (const side of [-1, 1]) {
      const p = roadToWorld(sample.s, side * (ROAD_HALF_WIDTH + 0.9), 0.35);
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.setFromRotationMatrix(basis);
      dummy.updateMatrix();
      housings.setMatrixAt(index, dummy.matrix);
      dummy.position.addScaledVector(new THREE.Vector3(sample.up.x, sample.up.y, sample.up.z), 0.2);
      dummy.updateMatrix();
      reflectors.setMatrixAt(index++, dummy.matrix);
    }
  }
  for (const mesh of [housings, reflectors]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
    own(mesh);
  }
  // Flat transverse joints make bridge deck boundaries legible from close chase.
  const jointMat = own(applyInFocusMaterial(new THREE.MeshStandardMaterial({ color: 0x373d42, roughness: 0.72, metalness: 0.3 }), focusUniforms, { mode: 'metal' }));
  const jointGeo = own(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2, 0.018, 0.08));
  for (let i = 1; i < TRACK_SAMPLES.length; i++) {
    const sample = TRACK_SAMPLES[i];
    if (sample.isBridge === TRACK_SAMPLES[i - 1].isBridge) continue;
    const joint = new THREE.Mesh(jointGeo, jointMat);
    const p = roadToWorld(sample.s, 0, 0.04);
    joint.position.set(p.x, p.y, p.z);
    joint.quaternion.setFromRotationMatrix(basis.makeBasis(
      new THREE.Vector3(sample.right.x, sample.right.y, sample.right.z),
      new THREE.Vector3(sample.up.x, sample.up.y, sample.up.z),
      new THREE.Vector3(-sample.tangent.x, -sample.tangent.y, -sample.tangent.z)));
    root.add(joint);
  }
  const removeModels = installRoadsideModels(root, map, focusUniforms);
  return () => { removeModels(); resources.forEach(resource => resource.dispose()); };
}

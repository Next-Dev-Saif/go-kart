import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyInFocusMaterial, type InFocusUniformState } from './inFocusShader';
import type { MapId } from './maps';
import type { SceneryPlacement } from './focusScenery';

const species = {
  pinecrest: ['fir-tree', 10],
  ice: ['eastern-hemlock-tree', 9.5],
  air: ['fir-tree', 9],
  cyberpunk: ['cherry-blossom-tree', 6.5],
  volcano: ['dead-leafless-tree', 6],
  desert: ['joshua-tree', 5.8],
} as const;

type Level = 'Near' | 'Middle' | 'Far';

type TreeMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Model = Record<Level, TreeMesh>;

/** The renderer owns decoded assets across previews, race restarts and map changes. */
export class TreeLibrary {
  private models = new Map<string, Model>();
  private pending = new Map<string, Promise<void>>();
  private resources = new Set<{ dispose(): void }>();
  private disposed = false;

  get(map: MapId) {
    return map === 'horizon' ? undefined : this.models.get(species[map][0]);
  }

  async prepare(map: MapId) {
    if (map === 'horizon' || this.disposed || this.get(map)) return;
    const [asset] = species[map];
    const pending = this.pending.get(asset);
    if (pending) return pending;
    const job = this.load(asset).catch(error => {
      if (!this.disposed) console.warn('Could not load ' + asset, error);
    }).finally(() => this.pending.delete(asset));
    this.pending.set(asset, job);
    return job;
  }

  private async load(asset: string) {
    const { scene } = await new GLTFLoader().loadAsync('/models/trees/' + asset + '.glb');
    scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      this.resources.add(node.geometry);
      this.resources.add(node.material);
      for (const value of Object.values(node.material)) {
        if (value instanceof THREE.Texture) this.resources.add(value);
      }
    });
    if (this.disposed) return this.dispose();
    const model = {} as Model;
    for (const level of ['Near', 'Middle', 'Far'] as const) {
      const mesh = scene.getObjectByName(level);
      if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) {
        throw new Error('Missing tree detail level ' + level);
      }
      model[level] = mesh as TreeMesh;
    }
    this.models.set(asset, model);
  }

  dispose() {
    this.disposed = true;
    this.resources.forEach(resource => resource.dispose());
    this.resources.clear();
    this.models.clear();
  }
}

/** Per-world materials share source maps but use the active camera's focus uniforms. */
export function createBiomeTrees(map: MapId, library: TreeLibrary, focus?: InFocusUniformState) {
  const [asset, height] = species[map === 'horizon' ? 'air' : map];
  const batches: Record<Level, THREE.InstancedMesh[]> = { Near: [], Middle: [], Far: [] };
  const empty = new THREE.BufferGeometry();
  const placeholder = new THREE.MeshBasicMaterial();
  const resources = new Set<{ dispose(): void }>([empty, placeholder]);
  let disposed = false;

  function dispose() {
    disposed = true;
    resources.forEach(resource => resource.dispose());
    resources.clear();
  }

  function install() {
    if (disposed) return;
    const model = library.get(map);
    if (!model) return;
    for (const level of ['Near', 'Middle', 'Far'] as const) {
      const mesh = model[level];
      const geo = mesh.geometry.clone();
      resources.add(geo);
      geo.computeBoundingBox();
      const box = geo.boundingBox!;
      const scale = height / (box.max.y - box.min.y);
      geo.translate(0, -box.min.y, 0);
      geo.scale(scale, scale, scale);
      geo.translate(0, -0.32, 0);
      const material = mesh.material.clone();
      resources.add(material);
      material.metalness = 0;
      material.roughness = 0.9;
      if (map === 'volcano') material.color.setHex(0x675449);
      if (map === 'ice') material.color.setHex(0xcde5ff);
      if (level === 'Near') {
        applyInFocusMaterial(material, focus, {
          mode: map === 'volcano' ? 'wood' : 'foliage',
          windSway: map !== 'volcano', snowFrosted: map === 'ice',
        });
      } else {
        material.normalMap = material.roughnessMap = material.metalnessMap = null;
      }
      for (const batch of batches[level]) {
        batch.geometry = geo;
        batch.material = material;
        // Bound the full population even if a lower quality preset is active.
        const active = batch.count;
        batch.count = batch.instanceMatrix.count;
        batch.computeBoundingSphere();
        batch.count = active;
        batch.visible = true;
      }
    }
  }

  function connect() {
    if (!(library instanceof TreeLibrary)) return;
    if (library.get(map)) install();
    else void library.prepare(map).then(install);
  }

  /** Matrices are local to the parent road zone, identical across mesh changes. */
  function batch(level: Level, trees: SceneryPlacement[], origin: THREE.Vector3) {
    const instances = new THREE.InstancedMesh(empty, placeholder, trees.length);
    instances.visible = false;
    instances.name = asset + ' ' + level;
    instances.castShadow = level === 'Near';
    instances.receiveShadow = level !== 'Far';
    const transform = new THREE.Object3D();
    const tint = new THREE.Color();
    trees.forEach(({ x, y, z, scale, yaw }, i) => {
      transform.position.set(x, y, z).sub(origin);
      transform.rotation.y = yaw;
      const width = scale * (0.94 + 0.1 * Math.cos(yaw * 3));
      transform.scale.set(width, scale, width);
      transform.updateMatrix();
      instances.setMatrixAt(i, transform.matrix);
      const light = 0.91 + Math.sin(yaw * 4) * 0.13;
      instances.setColorAt(i, tint.setRGB(light * (1 + 0.09 * Math.cos(yaw)), light, light * 0.97));
    });
    resources.add(instances);
    batches[level].push(instances);
    return instances;
  }
  return { batch, connect, dispose };
}

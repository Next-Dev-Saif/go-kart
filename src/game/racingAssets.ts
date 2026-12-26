import type { CharacterId } from './catalog';
import { Group, Mesh, type Material } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Templates own shared geometry and textures for the application's lifetime.
// Each kart owns its animation nodes and any customized materials.
const templates = new Map<string, Group>();
let pending: Promise<void> | undefined;

export const riderModels: Record<CharacterId, string> = {
  kira: 'oopi', bram: 'oodi', niko: 'oobi', sora: 'ooli',
  tessa: 'oozi', dax: 'ooli', mila: 'oopi', reno: 'oobi',
};

const paths = [...new Set(['chassis', 'wheel', ...Object.values(riderModels)])];

/** Each GLB consists of named rigid parts in the same bind space. */
export function racingModel(path: string, materials: Record<string, Material>) {
  const template = templates.get(path);
  if (!template) return;
  // Brows exist only on some faces. A partial rig must use the built-in fallback.
  for (const name of Object.keys(materials)) {
    if (name !== 'brows' && !template.children.some(part => part.name === name)) return;
  }
  const model = new Group();
  model.name = path;
  for (const source of template.children) {
    if (!(source instanceof Mesh) || !materials[source.name]) return;
    const part = new Mesh(source.geometry, materials[source.name]);
    part.name = source.name;
    part.castShadow = part.receiveShadow = true;
    model.add(part);
  }
  return model;
}

export function loadRacingModels(): Promise<void> {
  if (pending) return pending;
  const loader = new GLTFLoader();
  pending = Promise.all(paths.map(async path => {
    try {
      const url = '/models/tandem/' + path + '.glb';
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(String(response.status));
      const gltf = await loader.parseAsync(await response.arrayBuffer(), url.slice(0, url.lastIndexOf('/') + 1));
      templates.set(path, gltf.scene);
    } catch (error) {
      console.warn('Using built-in racing model for', path, error);
    }
  })).then(() => undefined);
  return pending;
}

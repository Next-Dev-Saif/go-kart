import type { CharacterId } from './catalog';
import {
  Color, DataTexture, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter,
  MeshPhysicalMaterial, RepeatWrapping, SkinnedMesh, type MeshStandardMaterial, type LoadingManager,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Templates own shared geometry and textures for the application's lifetime.
// Each kart owns its animation nodes and any customized materials.
const templates = new Map<string, Group>();
const pending = new Map<string, Promise<void>>();

export const riderModels: Record<CharacterId, string> = {
  kira: 'meera', bram: 'marcus', niko: 'daniel', sora: 'sarah',
  tessa: 'sarah', dax: 'marcus', mila: 'meera', reno: 'vikram',
};

const paths = [...new Set(Object.values(riderModels))];

export function avatarTemplate(id: CharacterId) {
  return templates.get(riderModels[id]);
}

let pores: DataTexture | undefined;

/** Subtle, mipmapped tangent-space surface variation, shared by every skin material. */
function skinNormals() {
  if (pores) return pores;
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 812;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = 112 + (seed & 31);
    pixels[i + 1] = 112 + ((seed >>> 12) & 31);
    pixels[i + 2] = 254;
    pixels[i + 3] = 255;
  }
  pores = new DataTexture(pixels, 128, 128);
  pores.wrapS = pores.wrapT = RepeatWrapping;
  pores.repeat.set(42, 42);
  pores.magFilter = LinearFilter;
  pores.minFilter = LinearMipmapLinearFilter;
  pores.generateMipmaps = true;
  pores.needsUpdate = true;
  return pores;
}

/** Keep opaque skin depth, with separate coverage rules for corneas and fine hairs. */
function finishAvatar(template: Group) {
  template.traverse(mesh => {
    if (!(mesh instanceof SkinnedMesh)) return;
    const source = mesh.material as MeshStandardMaterial;
    const surface = new MeshPhysicalMaterial({
      name: source.name, color: source.color, map: source.map, aoMap: source.aoMap,
      normalMap: source.normalMap, roughness: .76, metalness: 0, side: source.side,
    });
    if (mesh.name === 'Body') {
      surface.roughness = .52;
      surface.specularIntensity = .48;
      surface.sheen = .15;
      surface.sheenColor.setHex(0xffae91);
      surface.sheenRoughness = .72;
      surface.normalMap = skinNormals();
      surface.normalScale.setScalar(.24);
    } else if (mesh.name === 'Eyes') {
      surface.alphaTest = .48;
      surface.roughness = .16;
      surface.clearcoat = 1;
      surface.clearcoatRoughness = .055;
    } else if (mesh.name === 'Hair') {
      surface.side = DoubleSide;
      surface.alphaTest = .38;
      surface.sheen = .22;
      surface.sheenColor.copy(source.color);
      surface.sheenRoughness = .48;
    } else if (mesh.name === 'Eyebrows' || mesh.name === 'Eyelashes') {
      surface.side = DoubleSide;
      surface.transparent = true;
      surface.depthWrite = false;
      surface.alphaTest = .015;
      surface.specularIntensity = .08;
      mesh.renderOrder = 2;
    } else if (mesh.name.startsWith('Clothes')) {
      const leather = /shoe|boot/i.test(mesh.name);
      surface.roughness = leather ? .44 : .81;
      surface.normalScale.setScalar(.52);
      surface.sheen = leather ? .08 : .38;
      surface.sheenColor.copy(source.color).lerp(new Color(0xffffff), .35);
      surface.sheenRoughness = .84;
    }
    mesh.material = surface;
    source.dispose();
  });
}

async function loadAvatar(path: string, url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(String(response.status));
  const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '/models/tandem/');
  finishAvatar(gltf.scene);
  templates.set(path, gltf.scene);
}

export async function loadRacingModels(manager?: LoadingManager): Promise<void> {
  await Promise.all(paths.map(async path => {
    if (templates.has(path)) return;
    const url = '/models/tandem/' + path + '.glb';
    manager?.itemStart(url);
    try {
      const job = pending.get(path) ?? loadAvatar(path, url);
      pending.set(path, job);
      await job;
    } catch (error) {
      manager?.itemError(url);
      console.warn('Unable to load racing model', path, error);
    } finally {
      pending.delete(path);
      manager?.itemEnd(url);
    }
  }));
}

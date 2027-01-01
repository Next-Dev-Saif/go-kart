import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CHARACTERS } from './catalog';
import { avatarTemplate, loadRacingModels, riderModels } from './racingAssets';
import type { InFocusUniformState } from './inFocusShader';

interface Greeter {
  geometry: THREE.BufferGeometry;
  map: THREE.CanvasTexture;
}

// The UV layout is baked into greeters.glb. Reuse the decoded player images,
// including transparent hair and eyebrows, without downloading any more skins.
function crowdAtlas(source: THREE.Group) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  const tiles: Record<string, number[]> = {
    Body: [0, 0, 512], Clothes: [512, 0, 512], Hair: [0, 512, 256],
    Shoes: [256, 512, 256], Eyes: [512, 512, 256], Eyebrows: [768, 512, 256],
  };
  source.traverse(node => {
    if (!(node instanceof THREE.SkinnedMesh)) return;
    const tile = tiles[/shoe|boot/i.test(node.name) ? 'Shoes' : node.name.split('_')[0]];
    const image = (node.material as THREE.MeshStandardMaterial).map?.image;
    if (!tile || !image) return;
    const [x, y, size] = tile;
    ctx.drawImage(image as CanvasImageSource, x + 3, y + 3, size - 6, size - 6);
    if (y === 0 || x === 256) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = y === 0 && x === 0 ? '#ae785f' : '#34363d';
      ctx.fillRect(x, y, size, size);
      ctx.globalCompositeOperation = 'source-over';
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** Renderer-owned templates shared by the live course and map previews. */
export class GreeterLibrary {
  private models: Greeter[] = [];
  private disposed = false;
  readonly ready: Promise<readonly Greeter[]>;

  constructor(manager: THREE.LoadingManager) {
    const url = '/models/tandem/greeters.glb';
    manager.itemStart(url);
    this.ready = Promise.all([new GLTFLoader().loadAsync(url), loadRacingModels(manager)])
      .then(([gltf]) => {
        gltf.scene.traverse(mesh => {
          if (!(mesh instanceof THREE.Mesh)) return;
          mesh.material.dispose();
          const driver = CHARACTERS.find(ch => riderModels[ch.id] === mesh.name);
          const source = driver && avatarTemplate(driver.id);
          if (!source || this.disposed) {
            mesh.geometry.dispose();
            return;
          }
          mesh.geometry.computeBoundingSphere();
          mesh.geometry.boundingSphere.radius += .48;
          this.models.push({ geometry: mesh.geometry, map: crowdAtlas(source) });
        });
        return this.models;
      }).catch(error => {
        console.warn('Unable to prepare trackside greeters', error);
        return this.models;
      }).finally(() => manager.itemEnd(url));
  }

  dispose() {
    this.disposed = true;
    for (const { geometry, map } of this.models) {
      geometry.dispose();
      map.dispose();
    }
    this.models.length = 0;
  }
}

function crowdMaterial(map: THREE.Texture, focus?: InFocusUniformState) {
  const mat = new THREE.MeshStandardMaterial({
    map, roughness: .81, alphaTest: .32, side: THREE.DoubleSide,
  });
  mat.customProgramCacheKey = () => 'trackside-crew-v1';
  mat.onBeforeCompile = shader => {
    shader.uniforms.crowdTime = focus?.uFocusTime ?? { value: 0 };
    shader.uniforms.crowdCenter = focus?.uFocusCenter ?? { value: new THREE.Vector3() };
    shader.uniforms.crowdRadius = focus?.uFocusOuter ?? { value: 1 };
    shader.uniforms.crowdFx = focus?.uFocusFx ?? { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 _wave;
        attribute vec3 _turn;
        uniform float crowdTime, crowdRadius, crowdFx;
        uniform vec3 crowdCenter;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        // Team colors are restricted to the clothing tile.
        float jersey = step(.5, uv.x) * (1. - step(.66667, uv.y));
        vColor.rgb = mix(vec3(1.), vColor.rgb, jersey * .67);`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 feet = (modelMatrix * instanceMatrix[3]).xyz;
        float phase = dot(feet.xz, vec2(1.43, 2.17));
        float weight = crowdFx * (1. - smoothstep(.55 * crowdRadius, crowdRadius, distance(feet, crowdCenter)));
        float wave = .5 + .5 * weight * sin(crowdTime * (5.4 + sin(phase)) + phase);
        objectNormal = normalize(objectNormal + wave * _turn);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += wave * _wave;`);
  };
  return mat;
}

export interface CrowdBatch {
  group: THREE.Group;
  people: { matrix: THREE.Matrix4; color: number; variant: number }[];
}

/** Build batches only after both the baked geometry and player skin maps are ready. */
export function installGreeters(library: GreeterLibrary, batches: CrowdBatch[], focus?: InFocusUniformState) {
  let disposed = false;
  const materials: THREE.Material[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  void library?.ready?.then(models => {
    if (disposed) return;
    const tint = new THREE.Color();
    models.forEach(({ geometry, map }, index) => {
      const material = crowdMaterial(map, focus);
      materials.push(material);
      for (const { group, people } of batches) {
        const subset = people.filter(person => person.variant % models.length === index);
        if (!subset.length) continue;
        const mesh = new THREE.InstancedMesh(geometry, material, subset.length);
        mesh.name = 'Trackside greeters';
        subset.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, tint.setHex(color));
        });
        mesh.computeBoundingSphere();
        group.add(mesh);
        meshes.push(mesh);
      }
    });
  });
  return {
    dispose() {
      disposed = true;
      meshes.forEach(mesh => mesh.dispose());
      materials.forEach(mat => mat.dispose());
    },
  };
}

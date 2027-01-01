import * as THREE from 'three';
import { generateBiomeEnvironmentTexture } from './biomeEnvironment';
import {
  DEFAULT_CUSTOMIZATION,
  WEAPONS,
  type AbilityId,
  type WeaponId,
} from './catalog';
import { buildKartRig } from './kartModel';
import type { MapId } from './maps';
import type { ProceduralTexturePack } from './textures';
import { buildWorldByMapId } from './themedWorlds';
import { activateCourse, roadToWorld } from './trackMath';
import type { WorldHandles } from './worldBuilder';

const SRGB_LUT = (() => {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const l = i / 255;
    const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
    lut[i] = Math.min(255, Math.max(0, Math.round(s * 255)));
  }
  return lut;
})();

function readTargetToDataUrl(
  renderer: THREE.WebGLRenderer,
  rt: THREE.WebGLRenderTarget,
  width: number,
  height: number,
  transparent: boolean,
): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const pixels = new Uint8Array(width * height * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, width, height, pixels);
  const imgData = ctx.createImageData(width, height);
  const dst = imgData.data;

  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 4;
    const dstRow = y * width * 4;
    for (let x = 0; x < width * 4; x += 4) {
      const a = transparent ? pixels[srcRow + x + 3] : 255;
      if (transparent && a === 0) {
        dst[dstRow + x] = 0;
        dst[dstRow + x + 1] = 0;
        dst[dstRow + x + 2] = 0;
        dst[dstRow + x + 3] = 0;
        continue;
      }
      const invA = transparent && a < 255 ? 255 / a : 1;
      const r = Math.min(255, Math.round(pixels[srcRow + x] * invA));
      const g = Math.min(255, Math.round(pixels[srcRow + x + 1] * invA));
      const b = Math.min(255, Math.round(pixels[srcRow + x + 2] * invA));
      dst[dstRow + x] = SRGB_LUT[r];
      dst[dstRow + x + 1] = SRGB_LUT[g];
      dst[dstRow + x + 2] = SRGB_LUT[b];
      dst[dstRow + x + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

function centerAndFrameMesh(
  root: THREE.Object3D,
  cam: THREE.PerspectiveCamera,
  euler: [number, number, number],
  zoom = 2.35,
): THREE.Group {
  const pivot = new THREE.Group();
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(center);
  pivot.add(root);
  pivot.rotation.set(euler[0], euler[1], euler[2]);
  pivot.updateMatrixWorld(true);

  const sphere = new THREE.Box3().setFromObject(pivot).getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(0.18, sphere.radius);
  cam.position.set(0, radius * 0.28, radius * zoom);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  return pivot;
}

function disposeObjectTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose?.();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose?.());
    } else {
      mat?.dispose?.();
    }
  });
}

function buildAbilityPreviewMesh(id: AbilityId, ramPlowSource: THREE.Group): THREE.Group {
  const grp = new THREE.Group();
  switch (id) {
    case 'ramPlow': {
      const clone = ramPlowSource.clone();
      clone.visible = true;
      grp.add(clone);
      return grp;
    }
    case 'gatling': {
      const steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.32 });
      const brass = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.78, roughness: 0.22 });
      const barrelGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.86, 10).rotateX(Math.PI / 2);
      const collarGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16).rotateX(Math.PI / 2);
      for (const side of [-0.16, 0.16]) {
        const pod = new THREE.Group();
        pod.position.x = side;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const b = new THREE.Mesh(barrelGeo, steel);
          b.position.set(Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0);
          pod.add(b);
        }
        for (const zOff of [-0.26, 0.14]) {
          const col = new THREE.Mesh(collarGeo, dark);
          col.position.z = zOff;
          pod.add(col);
        }
        const breech = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 14).rotateX(Math.PI / 2), brass);
        breech.position.z = 0.34;
        pod.add(breech);
        grp.add(pod);
      }
      return grp;
    }
    case 'sawblade': {
      const teeth = new THREE.Shape();
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10;
        if (!i) teeth.moveTo(0.91, 0);
        teeth.lineTo(1.19 * Math.cos(a + 0.04), 1.19 * Math.sin(a + 0.04));
        teeth.lineTo(0.91 * Math.cos(a + 0.29), 0.91 * Math.sin(a + 0.29));
      }
      teeth.closePath();
      for (let i = 0; i < 6; i++) {
        const vent = new THREE.Path();
        vent.absarc(0.59 * Math.cos((i * Math.PI) / 3), 0.59 * Math.sin((i * Math.PI) / 3), 0.14, 0, Math.PI * 2, true);
        teeth.holes.push(vent);
      }
      const blade = new THREE.Mesh(
        new THREE.ExtrudeGeometry(teeth, { depth: 0.09, bevelSize: 0.015, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 5 }).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xd8e0e6, metalness: 0.78, roughness: 0.26 }),
      );
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.36, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: 0x9a3412, emissive: 0xfa4908, emissiveIntensity: 0.95 }),
      );
      hub.position.y = 0.07;
      grp.add(blade, hub);
      return grp;
    }
    case 'cloakSpike': {
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        metalness: 0.82,
        roughness: 0.2,
        emissive: 0x059669,
        emissiveIntensity: 0.6,
      });
      const geo = new THREE.OctahedronGeometry(0.36, 0);
      for (let k = -1; k <= 1; k++) {
        const spike = new THREE.Mesh(geo, steelMat);
        spike.position.set(k * 0.42, Math.abs(k) === 0 ? 0.16 : 0, k * 0.24);
        spike.rotation.set(k * 0.4, k * 0.7, 0.2);
        grp.add(spike);
      }
      return grp;
    }
    case 'harpoon': {
      const shaftMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.86, roughness: 0.2 });
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 0.9, metalness: 0.45, roughness: 0.24 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 12).rotateX(Math.PI / 2), shaftMat);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6).rotateX(-Math.PI / 2), glowMat);
      head.position.z = -0.62;
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 18), glowMat);
      coil.position.z = 0.28;
      grp.add(shaft, head, coil);
      return grp;
    }
    case 'napalm': {
      const tankMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, metalness: 0.68, roughness: 0.28 });
      const flameMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf97316, emissiveIntensity: 1.15, roughness: 0.2 });
      for (const dx of [-0.14, 0.14]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.48, 14).rotateX(Math.PI / 2), tankMat);
        pipe.position.set(dx, 0, 0.14);
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 10).rotateX(-Math.PI / 2), flameMat);
        jet.position.set(dx, 0, -0.26);
        grp.add(pipe, jet);
      }
      return grp;
    }
    case 'mortar': {
      const shell = new THREE.Mesh(
        new THREE.LatheGeometry(
          [[0, -0.68], [0.18, -0.68], [0.17, -0.44], [0.3, -0.24], [0.31, 0.17], [0.26, 0.38], [0.095, 0.65], [0, 0.69]]
            .map(([x, y]) => new THREE.Vector2(x, y)),
          18,
        ),
        new THREE.MeshStandardMaterial({ color: 0x4d644b, metalness: 0.6, roughness: 0.32 }),
      );
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.316, 0.316, 0.14, 18),
        new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.85 }),
      );
      band.position.y = 0.05;
      grp.add(shell, band);
      return grp;
    }
    case 'cryoNova': {
      const cryoMat = new THREE.MeshPhysicalMaterial({
        color: 0x99f6e4,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.85,
        roughness: 0.08,
        metalness: 0.2,
        clearcoat: 1.0,
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), cryoMat);
      core.scale.set(0.85, 1.45, 0.85);
      grp.add(core);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 5), cryoMat);
        spike.position.set(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34);
        spike.rotation.set(Math.sin(a) * 0.85, 0, -Math.cos(a) * 0.85);
        grp.add(spike);
      }
      return grp;
    }
  }
}

/**
 * Renders transparent 3D WebGL PNG icons directly from the real weapon and ability 3D meshes.
 */
export function captureWeaponAndAbilityThumbnails(
  renderer: THREE.WebGLRenderer,
  environment: THREE.Texture | null,
  textures: ProceduralTexturePack,
): { weapons: Record<string, string>; abilities: Record<string, string> } {
  const size = 144;
  let rt: THREE.WebGLRenderTarget | null = null;
  const weapons: Record<string, string> = {};
  const abilities: Record<string, string> = {};

  try {
    rt = new THREE.WebGLRenderTarget(size, size, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });

    const studio = new THREE.Scene();
    studio.environment = environment;
    studio.environmentIntensity = 1.05;
    studio.add(new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 1.15));
    const key = new THREE.DirectionalLight(0xfff5dd, 2.4);
    key.position.set(-3.2, 4.8, 5.2);
    studio.add(key);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.25);
    rim.position.set(4.5, 2.4, -3.5);
    studio.add(rim);

    const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 30);
    const rig = buildKartRig(DEFAULT_CUSTOMIZATION, {
      combatProps: textures.combatProps,
      carbonMap: textures.carbonMap,
      tireTreadMap: textures.tireTreadMap,
      suitFabricMap: textures.suitFabricMap,
      brushedMetalMap: textures.brushedMetalMap,
      metalNormal: textures.metalNormal,
      metalRough: textures.metalRough,
      contactShadowMap: textures.contactShadowMap,
    });

    const prevTarget = renderer.getRenderTarget();
    const prevClearAlpha = renderer.getClearAlpha();
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevShadow = renderer.shadowMap.enabled;
    const prevExposure = renderer.toneMappingExposure;

    renderer.shadowMap.enabled = false;
    renderer.toneMappingExposure = 1.22;
    renderer.setClearColor(0x000000, 0);

    const weaponAngles: Record<WeaponId, [number, number, number]> = {
      rocket: [0.35, -0.78, 0.32],
      oil: [0.34, -0.52, -0.14],
      shock: [0.28, -0.56, 0.14],
      turbo: [0.24, -0.45, 0.08],
      ice: [0.24, -0.48, 0.06],
      mine: [0.58, -0.4, 0.08],
      sonic: [0.22, -0.76, 0.06],
      repair: [0.26, -0.48, 0.04],
    };

    for (const w of WEAPONS) {
      const prop = rig.heldWeaponMeshes[w.id];
      prop.visible = true;
      prop.position.set(0, 0, 0);
      prop.rotation.set(0, 0, 0);
      const pivot = centerAndFrameMesh(prop, cam, weaponAngles[w.id], 2.25);
      studio.add(pivot);
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(studio, cam);
      const url = readTargetToDataUrl(renderer, rt, size, size, true);
      if (url) weapons[w.id] = url;
      studio.remove(pivot);
    }

    const abilityAngles: Record<AbilityId, [number, number, number]> = {
      gatling: [0.32, -0.68, 0.12],
      ramPlow: [0.46, -0.62, 0.1],
      sawblade: [0.56, -0.35, 0.12],
      cloakSpike: [0.42, -0.52, 0.08],
      harpoon: [0.36, -0.78, 0.24],
      napalm: [0.28, -0.68, 0.1],
      mortar: [0.24, -0.48, -0.18],
      cryoNova: [0.34, -0.5, 0.1],
    };

    (Object.keys(abilityAngles) as AbilityId[]).forEach((abId) => {
      const mesh = buildAbilityPreviewMesh(abId, rig.ramPlowMesh);
      const pivot = centerAndFrameMesh(mesh, cam, abilityAngles[abId], 2.3);
      studio.add(pivot);
      renderer.setRenderTarget(rt!);
      renderer.clear();
      renderer.render(studio, cam);
      const url = readTargetToDataUrl(renderer, rt!, size, size, true);
      if (url) abilities[abId] = url;
      studio.remove(pivot);
      if (abId !== 'ramPlow') disposeObjectTree(mesh);
    });

    rig.dispose();
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.shadowMap.enabled = prevShadow;
    renderer.toneMappingExposure = prevExposure;
    rt.dispose();
  } catch {
    rt?.dispose();
  }

  return { weapons, abilities };
}

/**
 * Renders a genuine 16:9 3D WebGL screenshot from inside the actual Three.js map world.
 */
export function captureMapThumbnail(
  renderer: THREE.WebGLRenderer,
  mapId: MapId,
  textures: ProceduralTexturePack,
  pmremCache: Map<MapId, THREE.Texture>,
  edition: number,
  currentMapId: MapId,
  activeWorld?: WorldHandles,
): string | null {
  const width = 480;
  const height = 270;
  let rt: THREE.WebGLRenderTarget | null = null;
  let tempWorld: WorldHandles | null = null;

  try {
    rt = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
    });

    const useExisting = mapId === currentMapId && activeWorld;
    const world = useExisting
      ? activeWorld
      : (tempWorld = buildWorldByMapId(mapId, textures, undefined, 'low', edition));

    if (useExisting) {
      activateCourse(mapId);
    }

    let envTex = pmremCache.get(mapId);
    if (!envTex) {
      envTex = generateBiomeEnvironmentTexture(renderer, mapId);
      pmremCache.set(mapId, envTex);
    }

    const shotScene = new THREE.Scene();
    shotScene.environment = envTex;
    const l = world.lighting;
    if (l) {
      shotScene.background = new THREE.Color(l.skyBackground);
      shotScene.fog = new THREE.FogExp2(l.fogColor, l.fogDensity);
      shotScene.environmentIntensity = l.envIntensity;
      shotScene.add(new THREE.HemisphereLight(l.hemiSky, l.hemiGround, l.hemiIntensity));
      const dLight = new THREE.DirectionalLight(l.dirColor, l.dirIntensity);
      dLight.position.set(120, 210, -80);
      shotScene.add(dLight);
      const rLight = new THREE.DirectionalLight(l.rimColor, l.rimIntensity);
      rLight.position.set(-80, 120, 120);
      shotScene.add(rLight);
    } else {
      shotScene.add(new THREE.HemisphereLight(0xaad2f5, 0x3b482e, 0.72));
      const dLight = new THREE.DirectionalLight(0xffeed0, 1.9);
      dLight.position.set(120, 210, -80);
      shotScene.add(dLight);
    }

    const cam = new THREE.PerspectiveCamera(62, width / height, 0.25, 14000);
    const viewSpec: Record<MapId, { s: number; targetS: number; lat: number; yOff: number }> = {
      pinecrest: { s: 795, targetS: 970, lat: -3.6, yOff: 8.2 },
      cyberpunk: { s: 72, targetS: 235, lat: -2.0, yOff: 5.5 },
      volcano: { s: 66, targetS: 230, lat: -2.4, yOff: 7.0 },
      ice: { s: 68, targetS: 230, lat: -2.2, yOff: 6.4 },
      air: { s: 74, targetS: 255, lat: -4.2, yOff: 8.4 },
      desert: { s: 72, targetS: 240, lat: -2.6, yOff: 6.6 },
      horizon: { s: 4140, targetS: 4370, lat: -2.4, yOff: 8.2 },
    };
    const v = viewSpec[mapId];
    const camPos = roadToWorld(v.s, v.lat, v.yOff);
    const lookPos = roadToWorld(v.targetS, 0, 2.2);
    cam.position.set(camPos.x, camPos.y, camPos.z);
    cam.lookAt(lookPos.x, lookPos.y, lookPos.z);
    cam.updateMatrixWorld(true);

    if (mapId === 'horizon') {
      world.celebrate?.(2.6, false, 'balanced', cam.position, false);
    }

    // Temporarily reparent world.root for clean isolated capture, then restore immediately
    const origParent = world.root.parent;
    shotScene.add(world.root);
    world.sceneryLods?.forEach((handle) => handle.lod.update(cam));

    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.enabled;
    const prevExposure = renderer.toneMappingExposure;
    renderer.shadowMap.enabled = false;
    renderer.toneMappingExposure = l?.exposure ?? 1.1;

    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(shotScene, cam);
    const dataUrl = readTargetToDataUrl(renderer, rt, width, height, false);

    if (origParent) {
      origParent.add(world.root);
    } else {
      shotScene.remove(world.root);
    }

    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.enabled = prevShadow;
    renderer.toneMappingExposure = prevExposure;
    rt.dispose();
    tempWorld?.dispose();
    activateCourse(currentMapId);
    return dataUrl;
  } catch {
    rt?.dispose();
    tempWorld?.dispose();
    activateCourse(currentMapId);
    return null;
  }
}

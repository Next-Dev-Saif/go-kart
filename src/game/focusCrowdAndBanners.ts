import * as THREE from 'three';
import { installGreeters, type CrowdBatch } from './tracksideCrowd';
import { CHARACTERS } from './catalog';
import {
  applyInFocusMaterial,
  type FocusQualityTier,
  type InFocusUniformState,
} from './inFocusShader';
import { computeFocusLodDistances, type SceneryLodHandle } from './focusScenery';
import type { MapId } from './maps';
import {
  BANNER_ATLAS_COLS,
  BANNER_ATLAS_ROWS,
  BANNER_SLOT_COUNT,
  ARCH_ROWS,
  createArchAtlas,
} from './tracksideSigns';
import type { ProceduralTexturePack } from './textures';
import {
  FINISH_S,
  ROAD_HALF_WIDTH,
  START_S,
  TRACK_SAMPLES,
  roadToWorld,
  sampleTrack,
} from './trackMath';

export interface RoadsideBannerPlacement {
  s: number;
  lat: number;
  yOffset: number;
  side: -1 | 1;
  yaw: number;
  slotIndex: number;
  zoneIdx: number;
}

export interface OverheadArchPlacement {
  s: number;
  slotIndex: number;
  zoneIdx: number;
}

export interface SpectatorPlacement {
  s: number;
  lat: number;
  yOffset: number;
  yaw: number;
  scale: number;
  colorHex: number;
  variant: number;
  platformS: number;
  zoneIdx: number;
}

export interface BarrierPlacement {
  s: number;
  lat: number;
  yOffset: number;
  side: -1 | 1;
  zoneIdx: number;
}

export interface CrowdAndBannerLayout {
  banners: RoadsideBannerPlacement[];
  arches: OverheadArchPlacement[];
  spectators: SpectatorPlacement[];
  barriers: BarrierPlacement[];
}

const ZONES = 64;
const PLATFORM_TOP = .29;
const CROWD_PALETTE = [
  ...CHARACTERS.map((c) => new THREE.Color(c.suitColor).getHex()),
  ...CHARACTERS.map((c) => new THREE.Color(c.accentColor).getHex()),
  0xec4899,
  0x38bdf8,
  0xf8fafc,
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministically generates trackside banners, across-road banner arches,
 * crowd barriers, and cheering spectator clusters across all courses.
 */
export function generateCrowdAndBannerLayout(
  mapId: MapId,
  zoneCount = ZONES,
): CrowdAndBannerLayout {
  const seed = {
    cyberpunk: 7301, volcano: 8429, ice: 9157, horizon: 9271, air: 5113, desert: 4099, pinecrest: 6143,
  }[mapId];
  const rand = mulberry32(seed);
  const totalLen = TRACK_SAMPLES[TRACK_SAMPLES.length - 1].s;
  const zoneForS = (s: number) =>
    Math.min(zoneCount - 1, Math.max(0, Math.floor((s / Math.max(1, totalLen)) * zoneCount)));

  const banners: RoadsideBannerPlacement[] = [];
  const arches: OverheadArchPlacement[] = [];
  const spectators: SpectatorPlacement[] = [];
  const barriers: BarrierPlacement[] = [];

  // Horizon is a continuous suspended deck, tagged as a bridge for terrain culling.
  const clear = (s: number) => {
    const sp = sampleTrack(s);
    return !sp.isTunnel && (!sp.isBridge || mapId === 'horizon');
  };
  const addArch = (s: number, slotIndex: number) => {
    if (clear(s)) arches.push({ s, slotIndex, zoneIdx: zoneForS(s) });
  };
  for (let s = 220; s < FINISH_S - 1120; s += 320) addArch(s, arches.length % 3);
  [1000, 500, 250].forEach((distance, i) => addArch(FINISH_S - distance, 3 + i));

  let driverSeq = 0;
  let bannerSeq = 0;
  for (let s = 18; s < FINISH_S + 28; s += 62) {
    if (!clear(s) || arches.some(a => Math.abs(a.s - s) < 12) ||
        Math.abs(s - START_S) < 4 || Math.abs(s - FINISH_S) < 5) continue;

    const nearStartOrFinish = s < START_S + 55 || s > FINISH_S - 95;
    const sides: Array<-1 | 1> = nearStartOrFinish
      ? [-1, 1]
      : [bannerSeq % 2 === 0 ? -1 : 1];

    for (const side of sides) {
      // Alternate between Apex Ridge logo banners (slots 0..1) and Driver/Kart banners (slots 2..9)
      const slotIndex =
        bannerSeq % 4 === 0 ? (bannerSeq / 4) % 2 : 2 + (driverSeq++ % CHARACTERS.length);
      bannerSeq++;

      const offset = 1.64;
      const yOffset = .54;
      banners.push({
        s,
        lat: side * (ROAD_HALF_WIDTH + offset),
        yOffset,
        side,
        yaw: side * -1.16,
        slotIndex: slotIndex % BANNER_SLOT_COUNT,
        zoneIdx: zoneForS(s),
      });

      // Crowd safety barrier & cheering spectator cluster adjacent to each banner
      const crowdCenterS = s + (side > 0 ? 7.5 : -7.5);
      if (!clear(crowdCenterS - 3.5) || !clear(crowdCenterS + 3.5)) continue;
      const zIdx = zoneForS(crowdCenterS);

      barriers.push({
        s: crowdCenterS,
        lat: side * (ROAD_HALF_WIDTH + 1.32),
        yOffset: PLATFORM_TOP,
        side,
        zoneIdx: zIdx,
      });

      const count = nearStartOrFinish ? 6 : 4 + Math.floor(rand() * 3);
      const first = Math.floor(rand() * 5);
      for (let k = 0; k < count; k++) {
        const specS = crowdCenterS + (k - (count - 1) * 0.5) * 1.12 + (rand() - 0.5) * 0.28;
        const specOff = 1.95 + (k % 2) * .23 + rand() * .12;
        spectators.push({
          s: specS,
          lat: side * (ROAD_HALF_WIDTH + specOff),
          platformS: crowdCenterS,
          variant: first + k,
          yOffset: PLATFORM_TOP,
          yaw: (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) + (rand() - 0.5) * 0.52,
          scale: 0.9 + rand() * 0.22,
          colorHex: CROWD_PALETTE[Math.floor(rand() * CROWD_PALETTE.length)],
          zoneIdx: zIdx,
        });
      }
    }
  }

  return { banners, arches, spectators, barriers };
}

function getBannerAtlasRect(slotIndex: number, arch = false): [number, number, number, number] {
  const columns = arch ? 1 : BANNER_ATLAS_COLS;
  const rows = arch ? ARCH_ROWS : BANNER_ATLAS_ROWS;
  const col = slotIndex % columns;
  const row = Math.floor(slotIndex / columns);
  const cellW = 1 / columns;
  const cellH = 1 / rows;
  const padU = cellW * .009;
  const padV = cellH * .035;
  return [
    col * cellW + padU,
    1 - (row + 1) * cellH + padV,
    cellW - padU * 2,
    cellH - padV * 2,
  ];
}

function createBannerMaterial(
  atlasMap: THREE.Texture,
  focusUniforms: InFocusUniformState | undefined,
): THREE.MeshStandardMaterial {
  const mat = applyInFocusMaterial(
    new THREE.MeshStandardMaterial({
      map: atlasMap,
      color: 0xffffff,
      roughness: 0.44,
      metalness: 0.08,
      emissive: 0xffffff,
      emissiveMap: atlasMap,
      emissiveIntensity: .24,
    }),
    focusUniforms,
    { mode: 'metal', strength: 0.35 },
  );

  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.() ?? 'standard';
  mat.customProgramCacheKey = () => `${prevKey}:bannerAtlas_v2`;
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aBannerRect;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vec2 printUv = abs(normal.z) > .5 ? MAP_UV : vec2(.01, .95);
  vMapUv = aBannerRect.xy + printUv * aBannerRect.zw;
  #ifdef USE_EMISSIVEMAP
    vEmissiveMapUv = vMapUv;
  #endif
#endif`,
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Installs trackside banners, across-road overhead banner arches, crowd barriers, and
 * cheering spectators strictly inside spatial Focus-Sphere `THREE.LOD` zones across all courses.
 */
export function installFocusCrowdAndBanners(
  root: THREE.Group,
  mapId: MapId,
  textures: ProceduralTexturePack,
  focusUniforms: InFocusUniformState | undefined,
  tier: FocusQualityTier = 'balanced',
): { handles: SceneryLodHandle[]; dispose: () => void } {
  const disposables: Array<{ dispose(): void }> = [];
  const own = <T extends { dispose(): void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const layout = generateCrowdAndBannerLayout(mapId, ZONES);
  const { nearDist } = computeFocusLodDistances(tier);

  const bannerMat = own(createBannerMaterial(textures.bannerAtlasMap, focusUniforms));
  const archMat = typeof document === 'undefined' ? bannerMat : own(createBannerMaterial(
    own(createArchAtlas(mapId, textures.bannerAtlasMap.anisotropy)), focusUniforms));
  const batches: CrowdBatch[] = [];

  const postMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: mapId === 'cyberpunk' ? 0x1e293b : mapId === 'air' ? 0xe2e8f0 : 0x334155,
        metalness: 0.72,
        roughness: 0.34,
      }),
      focusUniforms,
      { mode: 'metal' },
    ),
  );
  const skyDeck = mapId === 'air' || mapId === 'horizon';
  const barrierMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: mapId === 'cyberpunk' ? 0x38bdf8 : mapId === 'volcano' ? 0xf97316 : skyDeck ? 0x0ea5e9 : mapId === 'desert' ? 0xf59e0b : 0xf1f5f9,
        emissive: mapId === 'cyberpunk' ? 0x0891b2 : skyDeck ? 0x0284c7 : 0x000000,
        emissiveIntensity: mapId === 'cyberpunk' || skyDeck ? 0.35 : 0,
        roughness: 0.42,
        metalness: 0.2,
      }),
      focusUniforms,
      { mode: 'metal' },
    ),
  );

  // Shared geometries
  const boardGeoBase = own(new THREE.BoxGeometry(5.4, 2.0, 0.14));
  const archBoardGeoBase = own(new THREE.BoxGeometry(14.6, 2.15, 0.22));
  const postGeo = own(new THREE.BoxGeometry(0.14, 3.3, 0.14));
  const archColGeo = own(new THREE.BoxGeometry(0.55, 7.6, 0.55));
  const archBeamGeo = own(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.4, 0.48, 0.58));
  const barrierGeo = own(new THREE.BoxGeometry(0.14, 0.86, 6.2));
  const platformGeo = own(new THREE.BoxGeometry(2.85, .72, 6.95));

  const dummy = new THREE.Object3D();
  const basis = new THREE.Matrix4();
  const basisQuat = new THREE.Quaternion();
  const localRot = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const rightVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const backVec = new THREE.Vector3();

  const handles: SceneryLodHandle[] = [];

  for (let z = 0; z < ZONES; z++) {
    const zBanners = layout.banners.filter((b) => b.zoneIdx === z);
    const zArches = layout.arches.filter((a) => a.zoneIdx === z);
    const zSpecs = layout.spectators.filter((s) => s.zoneIdx === z);
    const zBarriers = layout.barriers.filter((b) => b.zoneIdx === z);

    if (zBanners.length === 0 && zArches.length === 0 && zSpecs.length === 0 && zBarriers.length === 0) {
      continue;
    }

    const anchorS = ((z + 0.5) / ZONES) * TRACK_SAMPLES[TRACK_SAMPLES.length - 1].s;
    const anchorPos = roadToWorld(anchorS, 0, 0);

    const lod = new THREE.LOD();
    lod.position.set(anchorPos.x, anchorPos.y, anchorPos.z);

    const nearGroup = new THREE.Group();
    const farGroup = new THREE.Group(); // Empty group -> 0 draw calls outside Focus Sphere

    // 1. Trackside Banners + Twin Support Posts
    if (zBanners.length > 0) {
      const boardGeo = own(boardGeoBase.clone());
      const bannerMesh = own(new THREE.InstancedMesh(boardGeo, bannerMat, zBanners.length));
      bannerMesh.name = 'Trackside banners';
      bannerMesh.castShadow = true;
      bannerMesh.receiveShadow = true;

      const rects = new Float32Array(zBanners.length * 4);
      const postMesh = own(new THREE.InstancedMesh(postGeo, postMat, zBanners.length * 4));
      postMesh.name = 'Banner stands';
      let postIdx = 0;

      zBanners.forEach((b, idx) => {
        const sp = sampleTrack(b.s);
        basis.makeBasis(
          rightVec.set(sp.right.x, sp.right.y, sp.right.z),
          upVec.set(sp.up.x, sp.up.y, sp.up.z),
          backVec.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
        );
        basisQuat.setFromRotationMatrix(basis);
        localRot.setFromAxisAngle(yAxis, b.yaw);
        basisQuat.multiply(localRot);

        const pos = roadToWorld(b.s, b.lat, b.yOffset + 1.65);
        dummy.position.set(pos.x - anchorPos.x, pos.y - anchorPos.y, pos.z - anchorPos.z);
        dummy.quaternion.copy(basisQuat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bannerMesh.setMatrixAt(idx, dummy.matrix);

        const [u0, v0, uW, vH] = getBannerAtlasRect(b.slotIndex);
        rects[idx * 4] = u0;
        rects[idx * 4 + 1] = v0;
        rects[idx * 4 + 2] = uW;
        rects[idx * 4 + 3] = vH;

        // Twin support posts at ±2.3m along banner local X
        for (const px of [-2.3, 2.3]) {
          const offsetWorld = new THREE.Vector3(px, -.66, -.13).applyQuaternion(basisQuat);
          dummy.position.set(
            pos.x - anchorPos.x + offsetWorld.x,
            pos.y - anchorPos.y + offsetWorld.y,
            pos.z - anchorPos.z + offsetWorld.z,
          );
          dummy.quaternion.copy(basisQuat);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          postMesh.setMatrixAt(postIdx++, dummy.matrix);

          // Cantilever from the road edge to each upright, including on elevated decks.
          const reach = Math.abs(b.lat + offsetWorld.dot(rightVec)) - ROAD_HALF_WIDTH;
          dummy.position.copy(sp.pos).sub(lod.position)
            .addScaledVector(rightVec, b.side * (ROAD_HALF_WIDTH + reach / 2))
            .addScaledVector(backVec, offsetWorld.dot(backVec))
            .addScaledVector(upVec, -.13);
          dummy.quaternion.setFromRotationMatrix(basis);
          dummy.scale.set((reach + .32) / .14, .32 / 3.3, 3.4);
          dummy.updateMatrix();
          postMesh.setMatrixAt(postIdx++, dummy.matrix);
        }
      });

      boardGeo.setAttribute('aBannerRect', new THREE.InstancedBufferAttribute(rects, 4));
      bannerMesh.instanceMatrix.needsUpdate = true;
      bannerMesh.computeBoundingSphere();
      postMesh.instanceMatrix.needsUpdate = true;
      postMesh.computeBoundingSphere();
      nearGroup.add(bannerMesh, postMesh);
    }

    // 2. Across-Road Overhead Banner Arches
    if (zArches.length > 0) {
      const archGeo = own(archBoardGeoBase.clone());
      const archBannerMesh = own(new THREE.InstancedMesh(archGeo, archMat, zArches.length));
      archBannerMesh.name = 'Overhead banner arches';
      archBannerMesh.castShadow = true;

      const archRects = new Float32Array(zArches.length * 4);
      const colMesh = own(new THREE.InstancedMesh(archColGeo, postMat, zArches.length * 4));
      const beamMesh = own(new THREE.InstancedMesh(archBeamGeo, postMat, zArches.length));
      let colIdx = 0;

      zArches.forEach((a, idx) => {
        const sp = sampleTrack(a.s);
        basis.makeBasis(
          rightVec.set(sp.right.x, sp.right.y, sp.right.z),
          upVec.set(sp.up.x, sp.up.y, sp.up.z),
          backVec.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
        );
        basisQuat.setFromRotationMatrix(basis);

        const bannerPos = roadToWorld(a.s, 0, 6.2);
        dummy.position.set(
          bannerPos.x - anchorPos.x,
          bannerPos.y - anchorPos.y,
          bannerPos.z - anchorPos.z,
        );
        dummy.quaternion.copy(basisQuat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        archBannerMesh.setMatrixAt(idx, dummy.matrix);

        const [u0, v0, uW, vH] = getBannerAtlasRect(a.slotIndex, true);
        archRects[idx * 4] = u0;
        archRects[idx * 4 + 1] = v0;
        archRects[idx * 4 + 2] = uW;
        archRects[idx * 4 + 3] = vH;

        const beamPos = roadToWorld(a.s, 0, 7.42);
        dummy.position.set(
          beamPos.x - anchorPos.x,
          beamPos.y - anchorPos.y,
          beamPos.z - anchorPos.z,
        );
        dummy.updateMatrix();
        beamMesh.setMatrixAt(idx, dummy.matrix);

        for (const side of [-1, 1]) {
          const colPos = roadToWorld(a.s, side * (ROAD_HALF_WIDTH + 1.25), 3.7);
          dummy.position.set(
            colPos.x - anchorPos.x,
            colPos.y - anchorPos.y,
            colPos.z - anchorPos.z,
          );
          dummy.updateMatrix();
          colMesh.setMatrixAt(colIdx++, dummy.matrix);
          const shoe = roadToWorld(a.s, side * (ROAD_HALF_WIDTH + .69), -.14);
          dummy.position.copy(shoe).sub(lod.position);
          dummy.scale.set(3.45, .06, 2.1);
          dummy.updateMatrix();
          colMesh.setMatrixAt(colIdx++, dummy.matrix);
          dummy.scale.setScalar(1);
        }
      });

      archGeo.setAttribute('aBannerRect', new THREE.InstancedBufferAttribute(archRects, 4));
      [archBannerMesh, colMesh, beamMesh].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      });
      nearGroup.add(archBannerMesh, colMesh, beamMesh);
    }

    // 3. Road-Edge Crowd Safety Barriers
    if (zBarriers.length > 0) {
      const barMesh = own(new THREE.InstancedMesh(barrierGeo, barrierMat, zBarriers.length));
      barMesh.name = 'Crowd barriers';
      const platforms = own(new THREE.InstancedMesh(platformGeo, postMat, zBarriers.length));
      platforms.name = 'Spectator terraces';
      zBarriers.forEach((b, idx) => {
        const sp = sampleTrack(b.s);
        basis.makeBasis(
          rightVec.set(sp.right.x, sp.right.y, sp.right.z),
          upVec.set(sp.up.x, sp.up.y, sp.up.z),
          backVec.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
        );
        basisQuat.setFromRotationMatrix(basis);
        const pos = roadToWorld(b.s, b.lat, b.yOffset + 0.43);
        dummy.position.set(pos.x - anchorPos.x, pos.y - anchorPos.y, pos.z - anchorPos.z);
        dummy.quaternion.copy(basisQuat);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        barMesh.setMatrixAt(idx, dummy.matrix);
        const deck = roadToWorld(b.s, b.side * (ROAD_HALF_WIDTH + 1.45), PLATFORM_TOP - .36);
        dummy.position.set(deck.x - anchorPos.x, deck.y - anchorPos.y, deck.z - anchorPos.z);
        dummy.updateMatrix();
        platforms.setMatrixAt(idx, dummy.matrix);
      });
      barMesh.instanceMatrix.needsUpdate = true;
      barMesh.computeBoundingSphere();
      nearGroup.add(barMesh, platforms);
    }

    // 4. Cheering Spectators Behind Barriers
    if (zSpecs.length > 0) {
      const people = zSpecs.map(person => {
        // Use the terrace frame for every pair of feet, even on banked bends.
        const sp = sampleTrack(person.platformS);
        basis.makeBasis(rightVec.copy(sp.right), upVec.copy(sp.up), backVec.copy(sp.tangent).negate());
        basisQuat.setFromRotationMatrix(basis);
        dummy.quaternion.copy(basisQuat).multiply(localRot.setFromAxisAngle(yAxis, person.yaw));
        const feet = roadToWorld(person.platformS, person.lat, person.yOffset);
        dummy.position.copy(feet).addScaledVector(backVec, person.platformS - person.s);
        dummy.position.sub(lod.position);
        dummy.scale.setScalar(person.scale);
        dummy.updateMatrix();
        return { matrix: dummy.matrix.clone(), color: person.colorHex, variant: person.variant };
      });
      batches.push({ group: nearGroup, people });
    }

    lod.addLevel(nearGroup, 0);
    lod.addLevel(farGroup, nearDist, 0.08);
    root.add(lod);
    handles.push({ lod, zoneIdx: z });
  }

  own(installGreeters(textures.greeters, batches, focusUniforms));
  return {
    handles,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  type ProceduralTexturePack,
} from './textures';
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
const ARCH_STATIONS = [220, 540, 860, 1180, 1500, 1820, 2140, 2460, 2780, 3100, 3420, 3740, 4060];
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

/** Matches the exact shoulder shelf elevation from `buildShoulder` in `worldDetail.ts`. */
function shoulderHeightAt(offsetFromRoad: number, s: number, side: number, map: MapId): number {
  const width = map === 'cyberpunk' ? 2.3 : map === 'air' ? 2.4 : 4.5;
  const edgeDrop = map === 'air' ? -0.95 : -4.2;
  const variation = Math.sin(s * 0.23 + side) * Math.sin(s * 0.081);
  const lip = map === 'ice' ? 0.25 + variation * 0.14 : map === 'cyberpunk' || map === 'air' ? 0 : variation * 0.065;

  if (offsetFromRoad <= 1.45) {
    const t = Math.max(0, Math.min(1, (offsetFromRoad + 0.02) / 1.47));
    return -0.015 + (-0.025 - -0.015) * t;
  }
  if (offsetFromRoad <= 1.85) {
    const t = (offsetFromRoad - 1.45) / 0.4;
    return -0.025 + (lip - -0.025) * t;
  }
  const t = Math.max(0, Math.min(1, (offsetFromRoad - 1.85) / Math.max(0.1, width - 1.85)));
  return lip + (edgeDrop - lip) * t;
}

/**
 * Deterministically generates trackside banners, across-road banner arches,
 * crowd barriers, and cheering spectator clusters across all 4 maps.
 */
export function generateCrowdAndBannerLayout(
  mapId: MapId,
  zoneCount = ZONES,
): CrowdAndBannerLayout {
  const seed =
    mapId === 'cyberpunk' ? 7301 : mapId === 'volcano' ? 8429 : mapId === 'ice' ? 9157 : mapId === 'air' ? 5113 : mapId === 'desert' ? 4099 : 6143;
  const rand = mulberry32(seed);
  const totalLen = TRACK_SAMPLES[TRACK_SAMPLES.length - 1].s;
  const zoneForS = (s: number) =>
    Math.min(zoneCount - 1, Math.max(0, Math.floor((s / Math.max(1, totalLen)) * zoneCount)));

  const banners: RoadsideBannerPlacement[] = [];
  const arches: OverheadArchPlacement[] = [];
  const spectators: SpectatorPlacement[] = [];
  const barriers: BarrierPlacement[] = [];

  // 1. Overhead across-road banner arches (offset from START, FINISH, and cyberpunk holo-arches)
  ARCH_STATIONS.forEach((s, idx) => {
    const sp = sampleTrack(s);
    if (sp.isBridge || sp.isTunnel) return;
    const slotIndex = idx % 3 === 0 ? idx % 2 : 2 + (idx % 8);
    arches.push({
      s,
      slotIndex: slotIndex % BANNER_SLOT_COUNT,
      zoneIdx: zoneForS(s),
    });
  });

  // 2. Trackside banners & cheering clusters along road edges
  let bannerSeq = 0;
  for (let s = 18; s < FINISH_S + 28; s += 62) {
    const sp = sampleTrack(s);
    if (sp.isBridge || sp.isTunnel) continue;

    const nearStartOrFinish = s < START_S + 55 || s > FINISH_S - 95;
    const sides: Array<-1 | 1> = nearStartOrFinish
      ? [-1, 1]
      : [bannerSeq % 2 === 0 ? -1 : 1];

    for (const side of sides) {
      // Alternate between Apex Ridge logo banners (slots 0..1) and Driver/Kart banners (slots 2..9)
      const slotIndex =
        bannerSeq % 4 === 0 ? (bannerSeq / 4) % 2 : 2 + (bannerSeq % 8);
      bannerSeq++;

      const offset = 1.42;
      const yOffset = shoulderHeightAt(offset, s, side, mapId);
      banners.push({
        s,
        lat: side * (ROAD_HALF_WIDTH + offset),
        yOffset,
        side,
        yaw: side * -0.22,
        slotIndex: slotIndex % BANNER_SLOT_COUNT,
        zoneIdx: zoneForS(s),
      });

      // Crowd safety barrier & cheering spectator cluster adjacent to each banner
      const crowdCenterS = s + (side > 0 ? 7.5 : -7.5);
      const crowdSp = sampleTrack(crowdCenterS);
      if (crowdSp.isBridge || crowdSp.isTunnel) continue;
      const zIdx = zoneForS(crowdCenterS);

      barriers.push({
        s: crowdCenterS,
        lat: side * (ROAD_HALF_WIDTH + 1.32),
        yOffset: shoulderHeightAt(1.32, crowdCenterS, side, mapId),
        side,
        zoneIdx: zIdx,
      });

      const count = nearStartOrFinish ? 6 : 4 + Math.floor(rand() * 3);
      for (let k = 0; k < count; k++) {
        const specS = crowdCenterS + (k - (count - 1) * 0.5) * 1.12 + (rand() - 0.5) * 0.28;
        const specOff = 1.62 + (k % 2) * 0.22 + rand() * 0.14;
        const specSp = sampleTrack(specS);
        if (specSp.isBridge || specSp.isTunnel) continue;
        const specY = shoulderHeightAt(specOff, specS, side, mapId);
        spectators.push({
          s: specS,
          lat: side * (ROAD_HALF_WIDTH + specOff),
          yOffset: specY,
          yaw: (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5) + (rand() - 0.5) * 0.52,
          scale: 0.9 + rand() * 0.22,
          colorHex: CROWD_PALETTE[Math.floor(rand() * CROWD_PALETTE.length)],
          zoneIdx: zoneForS(specS),
        });
      }
    }
  }

  return { banners, arches, spectators, barriers };
}

function getBannerAtlasRect(slotIndex: number): [number, number, number, number] {
  const safe = ((slotIndex % BANNER_SLOT_COUNT) + BANNER_SLOT_COUNT) % BANNER_SLOT_COUNT;
  const col = safe % BANNER_ATLAS_COLS;
  const row = Math.floor(safe / BANNER_ATLAS_COLS);
  const padU = 0.005;
  const padV = 0.005;
  const cellW = 1 / BANNER_ATLAS_COLS;
  const cellH = 1 / BANNER_ATLAS_ROWS;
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
      emissive: 0x0f172a,
      emissiveIntensity: 0.16,
    }),
    focusUniforms,
    { mode: 'metal', strength: 0.35 },
  );

  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey?.() ?? 'standard';
  mat.customProgramCacheKey = () => `${prevKey}:bannerAtlas_v1`;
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
  vMapUv = vec2( aBannerRect.x + MAP_UV.x * aBannerRect.z, aBannerRect.y + MAP_UV.y * aBannerRect.w );
#endif`,
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/** Builds a single stylized cheering spectator geometry with vertex colors and animation masks. */
function buildSpectatorGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pushPart = (
    geo: THREE.BufferGeometry,
    colorHex: number,
    cheerWeight: number,
    clothMask: number,
  ) => {
    const count = geo.attributes.position.count;
    const cols = new Float32Array(count * 3);
    const c = new THREE.Color(colorHex);
    const cheer = new Float32Array(count);
    const cloth = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
      cheer[i] = cheerWeight;
      cloth[i] = clothMask;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.setAttribute('aCheerPart', new THREE.BufferAttribute(cheer, 1));
    geo.setAttribute('aClothMask', new THREE.BufferAttribute(cloth, 1));
    parts.push(geo);
  };

  // Legs (static grounded base)
  for (const lx of [-0.1, 0.1]) {
    pushPart(new THREE.CylinderGeometry(0.08, 0.07, 0.72, 6).translate(lx, 0.36, 0), 0x1e293b, 0.0, 0.0);
  }
  // Jacket torso (bounces slightly with cheer + accepts instanceColor)
  pushPart(new THREE.CylinderGeometry(0.18, 0.15, 0.62, 8).translate(0, 1.03, 0), 0xffffff, 0.32, 1.0);
  // Head (warm neutral skin tone, bounces with torso)
  pushPart(new THREE.SphereGeometry(0.16, 10, 8).translate(0, 1.5, 0), 0xf1c29b, 0.35, 0.0);
  // Baseball cap / beanie crown (accepts instanceColor)
  pushPart(new THREE.SphereGeometry(0.172, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.53, 0), 0xffffff, 0.35, 1.0);
  // Raised cheering arms in V-pose (full arm-wave animation)
  for (const side of [-1, 1]) {
    const arm = new THREE.CylinderGeometry(0.055, 0.05, 0.56, 6);
    arm.rotateZ(side * -0.52);
    arm.translate(side * 0.28, 1.5, 0.04);
    pushPart(arm, 0xffffff, 1.0, 1.0);

    const hand = new THREE.SphereGeometry(0.062, 6, 6).translate(side * 0.41, 1.74, 0.04);
    pushPart(hand, 0xf1c29b, 1.0, 0.0);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

function createSpectatorMaterial(
  focusUniforms: InFocusUniformState | undefined,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
  });

  if (!focusUniforms) return mat;

  mat.customProgramCacheKey = () => 'focus_spectator_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFocusCenter = focusUniforms.uFocusCenter;
    shader.uniforms.uFocusInner = focusUniforms.uFocusInner;
    shader.uniforms.uFocusOuter = focusUniforms.uFocusOuter;
    shader.uniforms.uFocusFx = focusUniforms.uFocusFx;
    shader.uniforms.uFocusTime = focusUniforms.uFocusTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uFocusCenter;
uniform float uFocusInner;
uniform float uFocusOuter;
uniform float uFocusFx;
uniform float uFocusTime;
attribute float aCheerPart;
attribute float aClothMask;`,
      )
      .replace(
        '#include <color_vertex>',
        `#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
  vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR
  vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor.rgb = mix( vColor.rgb, vColor.rgb * instanceColor.rgb, aClothMask );
#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
if ( uFocusFx > 0.5 && aCheerPart > 0.01 ) {
  vec4 specWp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    specWp = instanceMatrix * specWp;
  #endif
  specWp = modelMatrix * specWp;
  float specDist = distance( specWp.xyz, uFocusCenter );
  float specFocus = 1.0 - smoothstep( uFocusInner, uFocusOuter, specDist );
  if ( specFocus > 0.01 ) {
    float phase = dot( specWp.xz, vec2( 0.73, 1.19 ) );
    float jump = max( 0.0, sin( uFocusTime * 6.4 + phase ) );
    transformed.y += jump * 0.16 * min( 1.0, aCheerPart * 2.4 ) * specFocus;
    if ( aCheerPart > 0.75 ) {
      float sideSign = position.x >= 0.0 ? 1.0 : -1.0;
      transformed.y += sin( uFocusTime * 11.2 + phase * 1.3 + sideSign ) * 0.18 * specFocus;
      transformed.x += cos( uFocusTime * 9.5 + phase ) * 0.07 * sideSign * specFocus;
    }
  }
}`,
      );
  };
  mat.needsUpdate = true;
  return mat;
}

/**
 * Installs trackside banners, across-road overhead banner arches, crowd barriers, and
 * cheering spectators strictly inside spatial Focus-Sphere `THREE.LOD` zones across all 4 maps.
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
  const spectatorMat = own(createSpectatorMaterial(focusUniforms));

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
  const barrierMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: mapId === 'cyberpunk' ? 0x38bdf8 : mapId === 'volcano' ? 0xf97316 : mapId === 'air' ? 0x0ea5e9 : mapId === 'desert' ? 0xf59e0b : 0xf1f5f9,
        emissive: mapId === 'cyberpunk' ? 0x0891b2 : mapId === 'air' ? 0x0284c7 : 0x000000,
        emissiveIntensity: mapId === 'cyberpunk' || mapId === 'air' ? 0.35 : 0,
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
  const postGeo = own(new THREE.BoxGeometry(0.14, 2.8, 0.14));
  const archColGeo = own(new THREE.BoxGeometry(0.55, 7.6, 0.55));
  const archBeamGeo = own(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 3.4, 0.48, 0.58));
  const barrierGeo = own(new THREE.BoxGeometry(0.14, 0.86, 6.2));
  const spectatorGeo = own(buildSpectatorGeometry());

  const dummy = new THREE.Object3D();
  const basis = new THREE.Matrix4();
  const basisQuat = new THREE.Quaternion();
  const localRot = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const rightVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const backVec = new THREE.Vector3();
  const colorTmp = new THREE.Color();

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
      const postMesh = own(new THREE.InstancedMesh(postGeo, postMat, zBanners.length * 2));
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
          const offsetWorld = new THREE.Vector3(px, -0.5, 0).applyQuaternion(basisQuat);
          dummy.position.set(
            pos.x - anchorPos.x + offsetWorld.x,
            pos.y - anchorPos.y + offsetWorld.y,
            pos.z - anchorPos.z + offsetWorld.z,
          );
          dummy.quaternion.copy(basisQuat);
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
      const archBannerMesh = own(new THREE.InstancedMesh(archGeo, bannerMat, zArches.length));
      archBannerMesh.name = 'Overhead banner arches';
      archBannerMesh.castShadow = true;

      const archRects = new Float32Array(zArches.length * 4);
      const colMesh = own(new THREE.InstancedMesh(archColGeo, postMat, zArches.length * 2));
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

        const [u0, v0, uW, vH] = getBannerAtlasRect(a.slotIndex);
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
      });
      barMesh.instanceMatrix.needsUpdate = true;
      barMesh.computeBoundingSphere();
      nearGroup.add(barMesh);
    }

    // 4. Cheering Spectators Behind Barriers
    if (zSpecs.length > 0) {
      const specMesh = own(new THREE.InstancedMesh(spectatorGeo, spectatorMat, zSpecs.length));
      specMesh.name = 'Cheering spectators';
      specMesh.castShadow = true;

      zSpecs.forEach((spItem, idx) => {
        const sp = sampleTrack(spItem.s);
        basis.makeBasis(
          rightVec.set(sp.right.x, sp.right.y, sp.right.z),
          upVec.set(sp.up.x, sp.up.y, sp.up.z),
          backVec.set(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
        );
        basisQuat.setFromRotationMatrix(basis);
        localRot.setFromAxisAngle(yAxis, spItem.yaw);
        basisQuat.multiply(localRot);

        const pos = roadToWorld(spItem.s, spItem.lat, spItem.yOffset);
        dummy.position.set(pos.x - anchorPos.x, pos.y - anchorPos.y, pos.z - anchorPos.z);
        dummy.quaternion.copy(basisQuat);
        dummy.scale.setScalar(spItem.scale);
        dummy.updateMatrix();
        specMesh.setMatrixAt(idx, dummy.matrix);
        specMesh.setColorAt(idx, colorTmp.setHex(spItem.colorHex));
      });
      specMesh.instanceMatrix.needsUpdate = true;
      if (specMesh.instanceColor) specMesh.instanceColor.needsUpdate = true;
      specMesh.computeBoundingSphere();
      nearGroup.add(specMesh);
    }

    lod.addLevel(nearGroup, 0);
    lod.addLevel(farGroup, nearDist, 0.08);
    root.add(lod);
    handles.push({ lod, zoneIdx: z });
  }

  return {
    handles,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

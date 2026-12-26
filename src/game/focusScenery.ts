import * as THREE from 'three';
import {
  FOCUS_PRESETS,
  applyInFocusMaterial,
  type FocusQualityTier,
  type InFocusUniformState,
} from './inFocusShader';
import type { MapId } from './maps';
import type { ProceduralTexturePack } from './textures';
import {
  ROAD_HALF_WIDTH,
  TRACK_SAMPLES,
  TRACK_TOTAL_LENGTH,
  getTerrainHeightAt,
  getTrackDistanceToCenterline,
  roadToWorld,
} from './trackMath';

export interface SceneryPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  zoneIdx: number;
}

export interface BiomeSceneryLayout {
  trees: SceneryPlacement[];
  mountains: SceneryPlacement[];
}

export interface SceneryLodHandle {
  lod: THREE.LOD;
  zoneIdx: number;
}

const ZONES = 64;
const CLIFF_RADIUS = 8.2;
const MAX_CLIFF_WIDTH = 1.25;

// Bound every triangle in XZ, including the displaced base and the widest instance.
function horizontalRadius(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position');
  let radius = 0;
  for (let i = 0; i < p.count; i++) radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
  return radius;
}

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

/** Map active focus preset to spatial Three.js LOD transition thresholds. */
export function computeFocusLodDistances(tier: FocusQualityTier): {
  nearDist: number;
  midDist: number;
} {
  // The LOD origin is the middle of a track zone, not the closest tree.
  const outer = FOCUS_PRESETS[tier].outerRadius;
  const padding = Math.ceil(TRACK_TOTAL_LENGTH / (2 * ZONES)) + 12;
  return {
    nearDist: Math.round(outer + padding),
    midDist: Math.round(outer * 3.2 + padding),
  };
}

/**
 * Deterministically generate trackside tree & foreground mountain cliff placements,
 * enforcing full clearance from road asphalt, bridges, tunnels, and water basins.
 */
export function generateRoadsideSceneryPlacements(
  mapId: MapId,
  seed: number,
  zoneCount = 32,
): BiomeSceneryLayout {
  const rand = mulberry32(seed);
  const trees: SceneryPlacement[] = [];
  const mountains: SceneryPlacement[] = [];

  const targetTrees = mapId === 'pinecrest' ? 480 : mapId === 'cyberpunk' ? 210 : mapId === 'volcano' ? 190 : mapId === 'air' ? 195 : mapId === 'desert' ? 225 : 280;
  const targetMountains = mapId === 'cyberpunk' ? 120 : 180;
  const totalLen = TRACK_SAMPLES[TRACK_SAMPLES.length - 1].s;

  const zoneForS = (s: number) =>
    Math.min(zoneCount - 1, Math.max(0, Math.floor((s / Math.max(1, totalLen)) * zoneCount)));

  for (let i = 0; i < 1900 && trees.length < targetTrees; i++) {
    const sp = TRACK_SAMPLES[Math.floor(rand() * (TRACK_SAMPLES.length - 4))];
    if (sp.isBridge || sp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const minDist = mapId === 'cyberpunk' ? ROAD_HALF_WIDTH + 11.2 : ROAD_HALF_WIDTH + 10.6;
    const spread = mapId === 'cyberpunk' ? 18 : 74;
    const offset = side * (minDist + rand() * spread);
    const tx = sp.pos.x + sp.right.x * offset;
    const tz = sp.pos.z + sp.right.z * offset;
    const { dist: checkDist, sample: checkSp } = getTrackDistanceToCenterline(tx, tz);
    if (checkDist < ROAD_HALF_WIDTH + 10.2 || checkSp.isBridge || checkSp.isTunnel) continue;
    const ty = getTerrainHeightAt(tx, tz);
    if ((mapId === 'pinecrest' || mapId === 'ice') && ty < 138 && checkSp.isLakeView) continue;

    trees.push({
      x: tx,
      y: ty,
      z: tz,
      scale: mapId === 'cyberpunk' ? 0.8 + rand() * 0.45 : 0.85 + rand() * 0.85,
      yaw: rand() * Math.PI * 2,
      zoneIdx: zoneForS(checkSp.s),
    });
  }

  for (let i = 0; i < 1100 && mountains.length < targetMountains; i++) {
    const sp = TRACK_SAMPLES[Math.floor(rand() * (TRACK_SAMPLES.length - 4))];
    if (sp.isBridge || sp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = ROAD_HALF_WIDTH + (mapId === 'cyberpunk' ? 42 + rand() * 88 : 22 + rand() * 96);
    const mx = sp.pos.x + sp.right.x * side * dist;
    const mz = sp.pos.z + sp.right.z * side * dist;
    const { dist: checkDist, sample: checkSp } = getTrackDistanceToCenterline(mx, mz);
    if (checkDist < ROAD_HALF_WIDTH + 13.5 || checkSp.isBridge || checkSp.isTunnel) continue;
    const my = getTerrainHeightAt(mx, mz);
    if ((mapId === 'pinecrest' || mapId === 'ice') && my < 136 && checkSp.isLakeView) continue;

    const scale = 0.9 + rand() * 1.45;
    // The ridge deformation is bounded by 1.6. Allow for the space between samples.
    if (checkDist < ROAD_HALF_WIDTH + 5 + CLIFF_RADIUS * 1.6 * MAX_CLIFF_WIDTH * scale) continue;
    mountains.push({
      x: mx,
      y: my,
      z: mz,
      scale,
      yaw: rand() * Math.PI * 2,
      zoneIdx: zoneForS(checkSp.s),
    });
  }

  return { trees, mountains };
}

/** Sculpted root-flared curved bark trunk geometry. */
function buildGnarledTrunkGeometry(height = 5.4, twist = 0.25): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.18, 0.54, height, 8, 5, false);
  geo.translate(0, height * 0.5 - 0.6, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hRatio = Math.max(0, y / height);
    const flare = y < 1.1 ? 1 + (1.1 - y) * 0.28 : 1;
    const bendX = Math.sin(hRatio * Math.PI * 1.15) * twist;
    const bendZ = Math.cos(hRatio * Math.PI * 0.9) * twist * 0.65;
    pos.setXYZ(i, x * flare + bendX, y, z * flare + bendZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Asymmetric crossed card bough cluster for high-detail focus-sphere pine/sakura/hemlock crowns. */
function buildCrossedCrownGeometry(blossoms: boolean, simplified = false): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let baseIdx = 0;

  const tiers = blossoms ? [
    { yBase: 2.0, w: 5.5, h: 3.5, planes: 4 },
    { yBase: 3.5, w: 4.9, h: 3.1, planes: 3 },
  ] : [
    { yBase: 1.35, w: 6.2, h: 4.2, planes: 4 },
    { yBase: 3.1, w: 5.4, h: 4.2, planes: 4 },
    { yBase: 4.9, w: 4.1, h: 3.3, planes: 3 },
    { yBase: 6.5, w: 2.5, h: 2.6, planes: 3 },
  ];

  for (const tier of tiers) {
    const count = simplified ? 2 : tier.planes;
    for (let p = 0; p < count; p++) {
      const ang = (p / count) * Math.PI + tier.yBase * 0.3;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const hw = tier.w * 0.5;
      const y0 = tier.yBase + Math.sin(ang * 7) * 0.22;
      const y1 = y0 + tier.h;

      const corners = [
        [-hw, y0, 0],
        [hw, y0, 0],
        [hw * 0.88, y1, 0],
        [-hw * 0.88, y1, 0],
      ];
      for (const [lx, ly, lz] of corners) {
        positions.push(lx * cos - lz * sin, ly, lx * sin + lz * cos);
        normals.push(-sin * 0.25, 0.94, cos * 0.25);
      }
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      baseIdx += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Displaced multi-ridge foreground cliff buttress geometry rooted deeply below local terrain. */
function buildCliffButtressGeometry(radius = 8.5, height = 22): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius * 0.28, radius, height, 15, 7, false);
  geo.translate(0, height * 0.5 - 4.2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const ridge = 1 + 0.34 * Math.sin(ang * 3 + y * 0.19) + 0.18 * Math.cos(ang * 5 - y * 0.28);
    const shelf = Math.floor((y + 4) / 5.5) * 0.18;
    const cap = Math.max(0, y / height);
    const relief = Math.sin(x * 1.1 + z * 0.8) * 2.3 + x * 0.56;
    pos.setXYZ(i, x * (ridge + shelf * 0.08), y + cap * relief, z * (ridge - shelf * 0.05));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted distant mountain massif (double-spurred asymmetric ridge silhouette with vertex strata colors). */
function buildMassifRingGeometry(mapId: MapId): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(285, 470, 30, 12);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const baseC =
    mapId === 'volcano' ? new THREE.Color('#2c1f1b') :
    mapId === 'cyberpunk' ? new THREE.Color('#11162c') :
    mapId === 'ice' ? new THREE.Color('#5a84ad') :
    mapId === 'air' ? new THREE.Color('#6488b4') :
    mapId === 'desert' ? new THREE.Color('#8c3d19') :
    new THREE.Color('#343f4b');
  const peakC =
    mapId === 'volcano' ? new THREE.Color('#ea580c') :
    mapId === 'cyberpunk' ? new THREE.Color('#38bdf8') :
    mapId === 'ice' ? new THREE.Color('#f4f9ff') :
    mapId === 'air' ? new THREE.Color('#f8fafc') :
    mapId === 'desert' ? new THREE.Color('#eab308') :
    new THREE.Color('#d2e0ee');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const ridge = (Math.sin(ang * 2.0 + y * 0.02) * 0.28 + Math.cos(ang * 5.0 - y * 0.03) * 0.16);
    // Warp the ridgeline in world-sized layers. Keep the cone tip welded.
    const flank = Math.min(1, Math.hypot(x, z) / 45);
    const crag = Math.sin(x * 0.083 + z * 0.042) * Math.cos(z * 0.063);
    pos.setXYZ(i, x * (1 + ridge) + Math.sin(y * 0.03) * 18,
      y + flank * (Math.abs(ridge) * 60 + crag * 19), z * (1 + ridge));
    const t =
      mapId === 'volcano'
        ? Math.max(0, Math.min(1, (y - 160) / 85)) * 0.75
        : mapId === 'cyberpunk'
          ? Math.max(0, Math.min(1, (140 - Math.abs(y - 140)) / 140)) * 0.45
          : Math.max(0, Math.min(1, (y - 68 + Math.sin(x * 0.05) * 16) / 115));
    tmp.copy(baseC).lerp(peakC, t);
    cols[i * 3] = tmp.r;
    cols[i * 3 + 1] = tmp.g;
    cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Update spatial Three.js LOD hysteresis thresholds when user changes quality preset. */
export function updateFocusSceneryLodTier(handles: SceneryLodHandle[], tier: FocusQualityTier): void {
  const { nearDist, midDist } = computeFocusLodDistances(tier);
  for (const h of handles) {
    if (h.lod.levels.length >= 2) {
      h.lod.levels[1].distance = nearDist;
    }
    if (h.lod.levels.length >= 3) {
      h.lod.levels[2].distance = midDist;
    }
  }
}

/**
 * Installs realistic biome trees and mountain formations rendered inside the camera's
 * Focus Sphere via spatial `THREE.LOD` track zones + an upgraded distant mountain massif ring.
 */
export function installBiomeFocusScenery(
  root: THREE.Group,
  mapId: MapId,
  textures: ProceduralTexturePack,
  focusUniforms: InFocusUniformState | undefined,
  tier: FocusQualityTier = 'balanced',
): { handles: SceneryLodHandle[]; dispose: () => void } {
  const disposables: Array<{ dispose: () => void }> = [];
  const own = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };
  const rand = mulberry32(
    mapId === 'cyberpunk' ? 4409 : mapId === 'volcano' ? 7723 : mapId === 'ice' ? 3191 : mapId === 'air' ? 5189 : mapId === 'desert' ? 6827 : 9941,
  );
  const dummy = new THREE.Object3D();

  // 1. Upgraded Multi-Ridge Distant Mountain Massif Ring (all 6 maps!)
  const massifGeo = own(buildMassifRingGeometry(mapId));
  const massifMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: mapId === 'volcano' ? textures.volcanoBasaltMap : mapId === 'ice' ? textures.snowColor : mapId === 'desert' ? textures.desertSandMap : textures.rockMap,
        normalMap: mapId === 'ice' ? textures.snowNormal : textures.rockNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: textures.rockRough,
        roughness: mapId === 'ice' ? 0.78 : mapId === 'cyberpunk' ? 0.56 : 0.94,
        metalness: mapId === 'cyberpunk' ? 0.35 : 0.04,
        envMapIntensity: mapId === 'ice' ? 0.36 : 0.18,
        vertexColors: true,
      }),
      focusUniforms,
      {
        mode: mapId === 'volcano' ? 'volcano' : mapId === 'desert' ? 'sand' : 'rock',
        triplanar: true,
        emberCracks: mapId === 'volcano',
        slopeMoss: mapId === 'pinecrest',
      },
    ),
  );
  // Keep the entire mountain footprint outside a circle containing every segment,
  // including the start and runoff. Testing the peak alone misses the flanks.
  const centerZ = (TRACK_SAMPLES[0].pos.z + TRACK_SAMPLES.at(-1)!.pos.z) / 2;
  const courseRadius = Math.max(...TRACK_SAMPLES.map(({ pos }) => Math.hypot(pos.x, pos.z - centerZ)));
  const mountainRadius = horizontalRadius(massifGeo);
  const massifCount = 34;
  const massifs = own(new THREE.InstancedMesh(massifGeo, massifMat, massifCount));
  massifs.name = 'Distant mountain ring';
  for (let i = 0; i < massifCount; i++) {
    const ang = (i / massifCount) * Math.PI * 2;
    const desiredRadius = mapId === 'cyberpunk' ? 2450 + rand() * 580 : 2120 + rand() * 720;
    const hScale = 1.05 + rand() * 1.4;
    const wScale = 1.15 + rand() * 1.3;
    const radius = Math.max(desiredRadius, courseRadius + mountainRadius * wScale + 380);
    dummy.position.set(Math.cos(ang) * radius, 108 * hScale - 25, centerZ + Math.sin(ang) * radius);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    massifs.setMatrixAt(i, dummy.matrix);
  }
  massifs.instanceMatrix.needsUpdate = true;
  massifs.computeBoundingSphere();
  root.add(massifs);

  // 2. Shared High-Detail Focus-Sphere Tree & Cliff Geometries / Materials
  const trunkGeo = own(buildGnarledTrunkGeometry(mapId === 'cyberpunk' ? 4.6 : 5.6, mapId === 'volcano' ? 0.55 : 0.25));
  const trunkColor =
    mapId === 'volcano' ? 0x261c18 :
    mapId === 'cyberpunk' ? 0x1e293b :
    mapId === 'ice' ? 0x2f2925 :
    mapId === 'desert' ? 0x7c5a3c :
    mapId === 'air' ? 0x5c4738 :
    0x4a3423;
  const trunkMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: trunkColor,
        map: textures.barkMap,
        roughness: mapId === 'ice' ? 0.72 : 0.94,
        metalness: 0.02,
      }),
      focusUniforms,
      mapId === 'volcano' ? { mode: 'volcano', triplanar: true, emberCracks: true } : { mode: 'wood' },
    ),
  );

  const hasCanopy = mapId !== 'volcano';
  const crownGeo = hasCanopy ? own(buildCrossedCrownGeometry(mapId === 'cyberpunk')) : null;
  const crownMat = hasCanopy
    ? own(
        applyInFocusMaterial(
          new THREE.MeshStandardMaterial({
            map: mapId === 'cyberpunk' ? textures.blossomBranchMap : textures.needleBranchMap,
            alphaTest: 0.42,
            side: THREE.DoubleSide,
            roughness: mapId === 'ice' ? 0.62 : 0.88,
            metalness: 0.02,
            emissive: mapId === 'cyberpunk' ? new THREE.Color(0xdb2777) : new THREE.Color(0x000000),
            emissiveIntensity: mapId === 'cyberpunk' ? 0.35 : 0,
            envMapIntensity: mapId === 'ice' ? 0.45 : 0.16,
          }),
          focusUniforms,
          {
            mode: 'foliage',
            windSway: true,
            snowFrosted: mapId === 'ice',
          },
        ),
      )
    : null;

  const planterGeo = mapId === 'cyberpunk' ? own(new THREE.CylinderGeometry(1.75, 1.95, 1.1, 8)) : null;
  const planterMat = mapId === 'cyberpunk'
    ? own(
        applyInFocusMaterial(
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 }),
          focusUniforms,
          { mode: 'metal' },
        ),
      )
    : null;

  const proxyCrownGeo = hasCanopy ? own(buildCrossedCrownGeometry(mapId === 'cyberpunk', true)) : null;
  const proxyTrunkGeo = own(new THREE.CylinderGeometry(0.15, 0.48, 5.6, 5).translate(0, 2.2, 0));

  // Sculpted foreground rocky mountain cliffs
  const cliffGeo = own(buildCliffButtressGeometry(CLIFF_RADIUS, 22));
  const cliffColor =
    mapId === 'volcano' ? 0x3b2c27 :
    mapId === 'cyberpunk' ? 0x1c253a :
    mapId === 'ice' ? 0xa3c5de :
    mapId === 'air' ? 0x94a3b8 :
    mapId === 'desert' ? 0xc27038 :
    0x6e7780;
  const cliffMat = own(
    applyInFocusMaterial(
      new THREE.MeshStandardMaterial({
        color: cliffColor,
        map: mapId === 'volcano' ? textures.volcanoBasaltMap : mapId === 'ice' ? textures.snowColor : mapId === 'desert' ? textures.desertSandMap : textures.rockMap,
        normalMap: mapId === 'ice' ? textures.snowNormal : textures.rockNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: textures.rockRough,
        roughness: mapId === 'ice' ? 0.68 : 0.94,
        metalness: mapId === 'cyberpunk' ? 0.16 : 0.03,
      }),
      focusUniforms,
      {
        mode: mapId === 'volcano' ? 'volcano' : mapId === 'ice' ? 'ice' : mapId === 'desert' ? 'sand' : 'rock',
        triplanar: true,
        slopeMoss: mapId === 'pinecrest',
        emberCracks: mapId === 'volcano',
        snowGlint: mapId === 'ice',
      },
    ),
  );


  // 3. Group nearby instances into short stretches of road
  const zoneCount = ZONES;
  const layout = generateRoadsideSceneryPlacements(
    mapId,
    mapId === 'cyberpunk' ? 8813 : mapId === 'volcano' ? 9127 : mapId === 'ice' ? 5471 : mapId === 'air' ? 4391 : mapId === 'desert' ? 7649 : 6203,
    zoneCount,
  );
  const { nearDist, midDist } = computeFocusLodDistances(tier);
  const handles: SceneryLodHandle[] = [];

  for (let z = 0; z < zoneCount; z++) {
    const zoneTrees = layout.trees.filter((t) => t.zoneIdx === z);
    const zoneMtns = layout.mountains.filter((m) => m.zoneIdx === z);
    if (zoneTrees.length === 0 && zoneMtns.length === 0) continue;

    const anchorS = ((z + 0.5) / zoneCount) * TRACK_SAMPLES[TRACK_SAMPLES.length - 1].s;
    const anchorPos = roadToWorld(anchorS, 0, 0);

    const lod = new THREE.LOD();
    lod.position.set(anchorPos.x, anchorPos.y, anchorPos.z);

    const nearGroup = new THREE.Group();
    const midGroup = new THREE.Group();
    const farGroup = new THREE.Group();

    if (zoneTrees.length > 0) {
      const trunkInst = own(new THREE.InstancedMesh(trunkGeo, trunkMat, zoneTrees.length));
      trunkInst.castShadow = true;
      const crownInst =
        crownGeo && crownMat ? own(new THREE.InstancedMesh(crownGeo, crownMat, zoneTrees.length)) : null;
      const planterInst =
        planterGeo && planterMat ? own(new THREE.InstancedMesh(planterGeo, planterMat, zoneTrees.length)) : null;
      const proxyInst = own(new THREE.InstancedMesh(proxyTrunkGeo, trunkMat, zoneTrees.length));
      const midCrown = proxyCrownGeo && crownMat
        ? own(new THREE.InstancedMesh(proxyCrownGeo, crownMat, zoneTrees.length)) : null;
      const tint = new THREE.Color();
      if (crownInst) crownInst.castShadow = crownInst.receiveShadow = true;

      zoneTrees.forEach((tp, idx) => {
        const lx = tp.x - anchorPos.x;
        const ly = tp.y - anchorPos.y;
        const lz = tp.z - anchorPos.z;
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(0, tp.yaw, 0);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        crownInst?.setMatrixAt(idx, dummy.matrix);
        proxyInst.setMatrixAt(idx, dummy.matrix);
        midCrown?.setMatrixAt(idx, dummy.matrix);
        const light = 0.82 + Math.sin(tp.yaw * 3.1) * 0.16;
        tint.setRGB(light * (1 + 0.12 * Math.sin(tp.yaw)), light, light + 0.06);
        crownInst?.setColorAt(idx, tint);
        midCrown?.setColorAt(idx, tint);
        if (planterInst) {
          dummy.position.set(lx, ly + 0.35, lz);
          dummy.scale.setScalar(tp.scale);
          dummy.updateMatrix();
          planterInst.setMatrixAt(idx, dummy.matrix);
        }
      });

      [trunkInst, crownInst, planterInst, proxyInst, midCrown].forEach((m) => {
        if (!m) return;
        m.instanceMatrix.needsUpdate = true;
        m.computeBoundingSphere();
      });
      nearGroup.add(trunkInst);
      if (crownInst) nearGroup.add(crownInst);
      if (planterInst) nearGroup.add(planterInst);
      midGroup.add(proxyInst);
      if (midCrown) midGroup.add(midCrown);
    }

    if (zoneMtns.length > 0) {
      const cliffInst = own(new THREE.InstancedMesh(cliffGeo, cliffMat, zoneMtns.length));
      cliffInst.receiveShadow = true;
      cliffInst.name = 'Rock outcrops';
      const rockTint = new THREE.Color();

      zoneMtns.forEach((mp, idx) => {
        const lx = mp.x - anchorPos.x;
        const ly = mp.y - anchorPos.y;
        const lz = mp.z - anchorPos.z;
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(0, mp.yaw, 0);
        dummy.scale.set(mp.scale * (MAX_CLIFF_WIDTH - (idx % 3) * 0.2), mp.scale, mp.scale * 0.9);
        dummy.updateMatrix();
        cliffInst.setMatrixAt(idx, dummy.matrix);
        const tone = 0.80 + 0.36 * Math.abs(Math.sin(mp.yaw * 4));
        cliffInst.setColorAt(idx, rockTint.setRGB(tone, tone, tone * (0.96 + idx % 3 * 0.04)));
      });
      cliffInst.computeBoundingSphere();
      // Reuse identical low-poly silhouettes across the focus boundary.
      nearGroup.add(cliffInst);
      const midCliffs = own(cliffInst.clone());
      midGroup.add(midCliffs);
    }

    lod.addLevel(nearGroup, 0);
    lod.addLevel(midGroup, nearDist, 0.08);
    lod.addLevel(farGroup, midDist, 0.08);
    root.add(lod);
    handles.push({ lod, zoneIdx: z });
  }

  return {
    handles,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

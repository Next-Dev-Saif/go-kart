import { createBiomeTrees } from './biomeTrees';
import { terrainSurface } from './sceneryTerrain';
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
  roadside?: boolean;
  zoneIdx: number;
}

export interface BiomeSceneryLayout {
  trees: SceneryPlacement[];
  mountains: SceneryPlacement[];
}

export interface SceneryLodHandle {
  lod: THREE.LOD;
  forestBatches?: THREE.InstancedMesh[];
  treeLod?: THREE.LOD;
  zoneIdx: number;
}

const ZONES = 64;
const CLIFF_RADIUS = 8.2;
const SKY_CLIFF_HEIGHT = 56;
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
  heightAt = getTerrainHeightAt,
): BiomeSceneryLayout {
  const rand = mulberry32(seed);
  const trees: SceneryPlacement[] = [];
  const mountains: SceneryPlacement[] = [];

  const forest = mapId === 'pinecrest' || mapId === 'ice';
  const urban = mapId === 'cyberpunk';
  const targetMountains = urban ? 125 : mapId === 'air' ? 200 : 340;
  const zoneForS = (s: number) => Math.min(zoneCount - 1, Math.floor(s / TRACK_TOTAL_LENGTH * zoneCount));
  const dry = (x: number, y: number, z: number) => Number.isFinite(y) && !(mapId === 'pinecrest' && (
    (Math.abs(x + 285) <= 210 && Math.abs(z + 2250) <= 310 && y <= 135) ||
    (Math.abs(x + 108) <= 130 && Math.abs(z + 960) <= 240 && y <= 259)
  ));

  // Stagger rows along both verges. Correlated gaps form clearings instead of
  // distributing trees uniformly across the valley or leaving whole bends bare.
  const bands = forest ? 6 : urban ? 1 : 2;
  const density = forest ? (mapId === 'ice' ? 0.59 : 0.73) : urban ? 0.58 : 0.32;
  if (mapId !== 'air') {
    for (const sp of TRACK_SAMPLES) {
      if (sp.isBridge || sp.isTunnel) continue;
      for (const side of [-1, 1]) {
        const grove = Math.sin(sp.s * 0.062 + side * 2) + Math.cos(sp.s * 0.023 + side);
        for (let band = 0; band < bands; band++) {
          if (rand() > density + grove * 0.19) continue;
          const offset = side * (ROAD_HALF_WIDTH + 10.7 + band * 7 + rand() * 5);
          const along = (rand() - 0.5) * 3.1;
          const x = sp.pos.x + sp.right.x * offset + sp.tangent.x * along;
          const z = sp.pos.z + sp.right.z * offset + sp.tangent.z * along;
          const { dist, sample } = getTrackDistanceToCenterline(x, z);
          if (dist < ROAD_HALF_WIDTH + 10.2 || sample.isBridge || sample.isTunnel) continue;
          const y = heightAt(x, z);
          if (!dry(x, y, z) || (forest && sample.isLakeView && y < 138)) continue;
          const scale = urban ? 0.85 + rand() * 0.48 : forest
            ? 0.68 + rand() * 0.95 + band * 0.08 : 0.52 + rand() * 0.72;
          trees.push({ x, y, z, scale, roadside: band < 2, yaw: rand() * Math.PI * 2, zoneIdx: zoneForS(sample.s) });
        }
      }
    }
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
    const my = mapId === 'air' ? checkSp.pos.y - 5 - rand() * 23 : heightAt(mx, mz);
    if (!dry(mx, my, mz)) continue;
    if ((mapId === 'pinecrest' || mapId === 'ice') && my < 136 && checkSp.isLakeView) continue;

    const scale = 0.9 + rand() * 1.45;
    // The ridge deformation is bounded by 1.6. Allow for the space between samples.
    if (checkDist < ROAD_HALF_WIDTH + 5 + CLIFF_RADIUS * 1.6 * MAX_CLIFF_WIDTH * scale) continue;
    // On Skyway the cloud sea has no ground. Root trees on the flat summits.
    if (mapId === 'air') {
      trees.push({ x: mx, y: my, z: mz, scale: scale * 0.79, yaw: rand() * Math.PI * 2, zoneIdx: zoneForS(checkSp.s) });
    }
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

/** Displaced multi-ridge foreground cliff buttress geometry rooted deeply below local terrain. */
function buildCliffButtressGeometry(sky: boolean, simplified = false): THREE.BufferGeometry {
  const height = sky ? SKY_CLIFF_HEIGHT : 22;
  const geo = new THREE.CylinderGeometry(CLIFF_RADIUS * (sky ? 0.52 : 0.28), CLIFF_RADIUS, height,
    simplified ? 8 : 15, simplified ? 3 : 7);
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
    pos.setXYZ(i, x * (ridge + shelf * 0.08), sky ? y - height + 4.2 : y + cap * relief, z * (ridge - shelf * 0.05));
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
    if (h.treeLod) h.treeLod.levels[1].distance = FOCUS_PRESETS[tier].innerRadius + 20;
    if (h.forestBatches) {
      const fraction = tier === 'low' ? 0.5 : tier === 'balanced' ? 0.82 : 1;
      for (const batch of h.forestBatches) {
        batch.count = Math.ceil(batch.instanceMatrix.count * fraction);
      }
    }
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
  terrain?: THREE.PlaneGeometry,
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

  const trees = createBiomeTrees(mapId, textures.treeLibrary, focusUniforms);
  disposables.push(trees);

  // Sculpted foreground rocky mountain cliffs
  const cliffGeo = own(buildCliffButtressGeometry(mapId === 'air'));
  const proxyCliffGeo = own(buildCliffButtressGeometry(mapId === 'air', true));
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
  const surface = terrain && terrainSurface(terrain);
  const talus = surface && mapId !== 'cyberpunk' ? own(new THREE.DodecahedronGeometry(1)) : null;
  const zoneCount = ZONES;
  const layout = generateRoadsideSceneryPlacements(
    mapId,
    mapId === 'cyberpunk' ? 8813 : mapId === 'volcano' ? 9127 : mapId === 'ice' ? 5471 : mapId === 'air' ? 4391 : mapId === 'desert' ? 7649 : 6203,
    zoneCount,
    surface,
  );
  const { nearDist, midDist } = computeFocusLodDistances(tier);
  const handles: SceneryLodHandle[] = [];

  const zones = Array.from({ length: zoneCount }, (): BiomeSceneryLayout => ({ trees: [], mountains: [] }));
  for (const tree of layout.trees) zones[tree.zoneIdx].trees.push(tree);
  for (const rock of layout.mountains) zones[rock.zoneIdx].mountains.push(rock);

  for (let z = 0; z < zoneCount; z++) {
    const { trees: zoneTrees, mountains: zoneMtns } = zones[z];
    if (zoneTrees.length === 0 && zoneMtns.length === 0) continue;

    const anchorS = ((z + 0.5) / zoneCount) * TRACK_SAMPLES[TRACK_SAMPLES.length - 1].s;
    const anchorPos = roadToWorld(anchorS, 0, 0);

    const lod = new THREE.LOD();
    lod.position.set(anchorPos.x, anchorPos.y, anchorPos.z);

    const nearGroup = new THREE.Group();
    const midGroup = new THREE.Group();
    const farGroup = new THREE.Group();
    const forestBatches: THREE.InstancedMesh[] = [];
    let treeLod: THREE.LOD | undefined;

    if (zoneTrees.length > 0) {
      const forest = mapId === 'pinecrest' || mapId === 'ice';
      if (forest) zoneTrees.sort((a, b) => b.scale - a.scale);
      const stand = (level: Parameters<typeof trees.batch>[0], placements: SceneryPlacement[]) => {
        const mesh = trees.batch(level, placements, lod.position);
        if (forest) forestBatches.push(mesh);
        return mesh;
      };
      midGroup.add(stand('Far', zoneTrees));
      const verge = zoneTrees.filter(tree => tree.roadside !== false);
      const hillside = zoneTrees.filter(tree => tree.roadside === false);
      if (hillside.length) nearGroup.add(stand('Middle', hillside));
      if (verge.length) {
        // Only the first two rows can use the full model. Both levels retain
        // exactly the same local positions and share the parent zone's culling.
        treeLod = new THREE.LOD();
        treeLod.addLevel(new THREE.Group().add(stand('Near', verge)), 0);
        treeLod.addLevel(new THREE.Group().add(stand('Middle', verge)), FOCUS_PRESETS[tier].innerRadius + 20, 0.08);
        nearGroup.add(treeLod);
      }
      // Scatter low rocks at the forest floor only in the near level.
      if (talus && surface) {
        const stones = own(new THREE.InstancedMesh(talus, cliffMat, Math.ceil(zoneTrees.length / 3)));
        stones.name = 'Roadside scree';
        for (let i = 0; i < stones.count; i++) {
          const tree = zoneTrees[i * 3];
          const size = 0.4 + 0.65 * Math.abs(Math.cos(tree.yaw * 2));
          const x = tree.x + Math.sin(tree.yaw) * size;
          const z = tree.z + Math.cos(tree.yaw) * size;
          dummy.position.set(x - anchorPos.x, surface(x, z) - anchorPos.y, z - anchorPos.z);
          dummy.rotation.set(0.3, tree.yaw, 0.2);
          dummy.scale.set(size * 1.45, size * 0.78, size);
          dummy.updateMatrix();
          stones.setMatrixAt(i, dummy.matrix);
        }
        stones.computeBoundingSphere();
        if (forest) forestBatches.push(stones);
        stones.receiveShadow = true;
        nearGroup.add(stones);
      }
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
        // Skyway peaks descend through the cloud floor at -45 even on the high pass.
        const depth = mapId === 'air' ? Math.max(mp.scale, (mp.y + 50) / SKY_CLIFF_HEIGHT) : mp.scale;
        dummy.scale.set(mp.scale * (MAX_CLIFF_WIDTH - (idx % 3) * 0.2), depth, mp.scale * 0.9);
        dummy.updateMatrix();
        cliffInst.setMatrixAt(idx, dummy.matrix);
        const tone = 0.80 + 0.36 * Math.abs(Math.sin(mp.yaw * 4));
        cliffInst.setColorAt(idx, rockTint.setRGB(tone, tone, tone * (0.96 + idx % 3 * 0.04)));
      });
      cliffInst.computeBoundingSphere();
      // Keep instance transforms and colors while reducing ridge subdivisions.
      nearGroup.add(cliffInst);
      const midCliffs = own(cliffInst.clone());
      midCliffs.geometry = proxyCliffGeo;
      midCliffs.computeBoundingSphere();
      midGroup.add(midCliffs);
    }

    lod.addLevel(nearGroup, 0);
    lod.addLevel(midGroup, nearDist, 0.08);
    lod.addLevel(farGroup, midDist, 0.08);
    root.add(lod);
    handles.push({ lod, zoneIdx: z, forestBatches, treeLod });
  }

  trees.connect();
  updateFocusSceneryLodTier(handles, tier);
  return {
    handles,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

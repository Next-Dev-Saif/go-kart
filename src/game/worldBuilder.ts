import * as THREE from 'three';
import {
  BOOST_PADS,
  FINISH_S,
  ROAD_HALF_WIDTH,
  START_S,
  TRACK_SAMPLES,
  WEAPON_CRATES,
  getTerrainHeightAt,
  getTrackDistanceToCenterline,
  roadToWorld,
  sampleTrack,
} from './trackMath';
import type { ProceduralTexturePack } from './textures';
import type { TrackObstacleDef } from './maps';

export interface CrateMeshHandle {
  index: number;
  group: THREE.Group;
  core: THREE.Mesh;
  beacon: THREE.Mesh;
  respawnAt: number;
  baseY: number;
}

export interface ObstacleMeshHandle {
  def: TrackObstacleDef;
  mesh: THREE.Object3D;
  pulseMesh?: THREE.Mesh;
  pulseMat?: THREE.MeshBasicMaterial;
}

export interface WorldBiomeLighting {
  skyBackground: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  dirColor: number;
  dirIntensity: number;
  rimColor: number;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;
}

export interface WorldHandles {
  root: THREE.Group;
  crates: CrateMeshHandle[];
  boostPadMaterials: THREE.MeshStandardMaterial[];
  skySunDir: THREE.Vector3;
  clouds: THREE.Sprite[];
  obstacles?: ObstacleMeshHandle[];
  lavaMats?: THREE.MeshStandardMaterial[];
  neonMats?: THREE.MeshBasicMaterial[];
  lighting?: WorldBiomeLighting;
  dispose: () => void;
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

export function buildRibbonGeometry(
  leftOffset: number,
  rightOffset: number,
  yOffset: number,
  uvRepeatLen: number,
  predicate?: (isBridge: boolean) => boolean,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertCursor = 0;

  for (let i = 0; i < TRACK_SAMPLES.length - 1; i++) {
    const a = TRACK_SAMPLES[i];
    const b = TRACK_SAMPLES[i + 1];
    if (predicate && !(predicate(a.isBridge) && predicate(b.isBridge))) continue;

    const axL = a.pos.x + a.right.x * leftOffset + a.up.x * yOffset;
    const ayL = a.pos.y + a.right.y * leftOffset + a.up.y * yOffset;
    const azL = a.pos.z + a.right.z * leftOffset + a.up.z * yOffset;

    const axR = a.pos.x + a.right.x * rightOffset + a.up.x * yOffset;
    const ayR = a.pos.y + a.right.y * rightOffset + a.up.y * yOffset;
    const azR = a.pos.z + a.right.z * rightOffset + a.up.z * yOffset;

    const bxL = b.pos.x + b.right.x * leftOffset + b.up.x * yOffset;
    const byL = b.pos.y + b.right.y * leftOffset + b.up.y * yOffset;
    const bzL = b.pos.z + b.right.z * leftOffset + b.up.z * yOffset;

    const bxR = b.pos.x + b.right.x * rightOffset + b.up.x * yOffset;
    const byR = b.pos.y + b.right.y * rightOffset + b.up.y * yOffset;
    const bzR = b.pos.z + b.right.z * rightOffset + b.up.z * yOffset;

    positions.push(axL, ayL, azL, axR, ayR, azR, bxL, byL, bzL, bxR, byR, bzR);
    const v0 = a.s / uvRepeatLen;
    const v1 = b.s / uvRepeatLen;
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);

    indices.push(vertCursor, vertCursor + 1, vertCursor + 2, vertCursor + 1, vertCursor + 3, vertCursor + 2);
    vertCursor += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildWallStripGeometry(
  latOffset: number,
  yBottom: number,
  yTop: number,
  uvRepeatLen: number,
  flipSide: boolean,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vc = 0;

  for (let i = 0; i < TRACK_SAMPLES.length - 1; i++) {
    const a = TRACK_SAMPLES[i];
    const b = TRACK_SAMPLES[i + 1];

    const pushP = (sp: typeof a, yOff: number) => {
      positions.push(
        sp.pos.x + sp.right.x * latOffset + sp.up.x * yOff,
        sp.pos.y + sp.right.y * latOffset + sp.up.y * yOff,
        sp.pos.z + sp.right.z * latOffset + sp.up.z * yOff,
      );
    };
    pushP(a, yBottom);
    pushP(a, yTop);
    pushP(b, yBottom);
    pushP(b, yTop);

    const v0 = a.s / uvRepeatLen;
    const v1 = b.s / uvRepeatLen;
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);

    if (flipSide) indices.push(vc, vc + 1, vc + 2, vc + 1, vc + 3, vc + 2);
    else indices.push(vc, vc + 2, vc + 1, vc + 1, vc + 2, vc + 3);
    vc += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted irregular conifer foliage ring so pine trees look lush and organic, never plain smooth cones
function buildOrganicBoughGeometry(radius: number, height: number, radialSegs = 12): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, radialSegs, 3, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.15) {
      const ang = Math.atan2(z, x);
      const lobe = 0.84 + 0.24 * Math.sin(ang * 5 + y * 1.4) + 0.12 * Math.cos(ang * 9);
      const droop = (y < 0 ? -0.32 : -0.05) * (r / radius);
      pos.setXYZ(i, x * lobe, y + droop, z * lobe);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// Realistic alpine chalet cabin for Summit Start Plaza & Valley Finish Village
function buildAlpineChalet(
  woodMat: THREE.Material,
  stoneMat: THREE.Material,
  roofMat: THREE.Material,
  windowMat: THREE.Material,
  track: <T extends { dispose: () => void }>(d: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  // Deep stone retaining foundation so chalets stay solidly planted on steep alpine slopes
  const base = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 14.0, 8.2)), stoneMat);
  base.position.y = -3.8;
  g.add(base);
  const upper = new THREE.Mesh(track(new THREE.BoxGeometry(11.2, 3.4, 8.8)), woodMat);
  upper.position.y = 4.9;
  g.add(upper);

  // Pitched alpine eaves roof
  const roof = new THREE.Mesh(track(new THREE.ConeGeometry(8.8, 3.8, 4)), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 0.9, 1.0);
  roof.position.y = 8.2;
  g.add(roof);

  // Warm lit windows
  for (const dx of [-3.0, 0, 3.0]) {
    const win = new THREE.Mesh(track(new THREE.BoxGeometry(1.4, 1.2, 0.18)), windowMat);
    win.position.set(dx, 5.0, 4.42);
    g.add(win);
    const winB = win.clone();
    winB.position.z = -4.42;
    g.add(winB);
  }
  return g;
}

export function buildGantry(
  s: number,
  isFinish: boolean,
  textures: ProceduralTexturePack,
  trackDisposable: <T extends { dispose: () => void }>(d: T) => T,
  accentOverride?: number,
): THREE.Group {
  const sp = sampleTrack(s);
  const g = new THREE.Group();
  g.position.set(sp.pos.x, sp.pos.y, sp.pos.z);

  const basis = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
    new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
    new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
  );
  g.quaternion.setFromRotationMatrix(basis);

  const steelMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: 0x222a34, metalness: 0.78, roughness: 0.3 }),
  );
  const accentMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      color: accentOverride ?? (isFinish ? 0xdc2626 : 0xf59e0b),
      emissive: accentOverride ? accentOverride : 0x000000,
      emissiveIntensity: accentOverride ? 0.65 : 0,
      metalness: 0.35,
      roughness: 0.38,
    }),
  );
  const bannerMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      map: textures.checkerMap,
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.08,
    }),
  );

  const halfSpan = ROAD_HALF_WIDTH + 1.2;
  for (const sign of [-1, 1]) {
    const col = new THREE.Mesh(trackDisposable(new THREE.BoxGeometry(0.95, 9.2, 0.95)), steelMat);
    col.position.set(sign * halfSpan, 4.4, 0);
    col.castShadow = true;
    g.add(col);
    const collar = new THREE.Mesh(trackDisposable(new THREE.BoxGeometry(1.18, 0.65, 1.18)), accentMat);
    collar.position.set(sign * halfSpan, 1.9, 0);
    g.add(collar);
  }

  const beam = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(halfSpan * 2 + 1.6, 1.5, 1.25)),
    steelMat,
  );
  beam.position.set(0, 8.4, 0);
  g.add(beam);

  const banner = new THREE.Mesh(
    trackDisposable(new THREE.PlaneGeometry(halfSpan * 2 - 1.4, 1.85)),
    bannerMat,
  );
  banner.position.set(0, 8.35, 0.66);
  g.add(banner);
  const bannerBack = banner.clone();
  bannerBack.rotation.y = Math.PI;
  bannerBack.position.z = -0.66;
  g.add(bannerBack);

  const stripGeo = trackDisposable(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 1.92, 2.3));
  const stripMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      map: textures.checkerMap,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.055;
  g.add(strip);

  return g;
}

export function buildAlpineWorld(textures: ProceduralTexturePack): WorldHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const rand = mulberry32(9917);

  // 1. Realistic Golden-Hour Alpine Sky Dome Shader
  const skySunDir = new THREE.Vector3(0.42, 0.21, -0.88).normalize();
  const skyGeo = track(new THREE.SphereGeometry(5800, 48, 28));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#2c5c8f') },
        uMidColor: { value: new THREE.Color('#7ca8cf') },
        uHorizonColor: { value: new THREE.Color('#ebd5b7') },
        uSunDir: { value: skySunDir },
        uSunColor: { value: new THREE.Color('#fff2cf') },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
          float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          col += uSunColor * pow(sunDot, 420.0) * 0.92;
          col += uSunColor * pow(sunDot, 18.0) * 0.16;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(0, 180, -2180);
  root.add(skyDome);

  // 2. Drifting Sunlit Volumetric Cloud Band High Across the Alpine Valley
  const clouds: THREE.Sprite[] = [];
  const cloudMat = track(
    new THREE.SpriteMaterial({
      map: textures.cloudMap,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  for (let i = 0; i < 32; i++) {
    const sp = new THREE.Sprite(cloudMat);
    const angle = (i / 32) * Math.PI * 2;
    const dist = 1080 + rand() * 1320;
    sp.position.set(Math.cos(angle) * dist, 490 + rand() * 180, -2180 + Math.sin(angle) * dist);
    const w = 340 + rand() * 300;
    sp.scale.set(w, w * 0.44, 1);
    root.add(sp);
    clouds.push(sp);
  }

  // 3. Distant Rugged Snow-Capped Alpine Peaks Ring
  const peakGeo = track(new THREE.ConeGeometry(240, 440, 12, 5));
  const pPos = peakGeo.attributes.position;
  const pColors = new Float32Array(pPos.count * 3);
  const darkRock = new THREE.Color('#39434f');
  const snowCol = new THREE.Color('#b4c4d4');
  const tmpCol = new THREE.Color();
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const y = pPos.getY(i);
    const z = pPos.getZ(i);
    const crag = (Math.sin(x * 0.045) * Math.cos(z * 0.055) + Math.sin(y * 0.035)) * 32;
    if (y < 200) pPos.setXYZ(i, x + crag * 0.85, y + Math.abs(crag) * 0.25, z + crag * 0.85);
    const ridgeNoise = Math.sin(x * 0.06 + z * 0.05) * 18;
    const snowT = Math.max(0, Math.min(1, (y - 78 + ridgeNoise) / 105));
    tmpCol.copy(darkRock).lerp(snowCol, snowT);
    pColors[i * 3] = tmpCol.r;
    pColors[i * 3 + 1] = tmpCol.g;
    pColors[i * 3 + 2] = tmpCol.b;
  }
  peakGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
  peakGeo.computeVertexNormals();
  const peakMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rockMap,
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.18,
      vertexColors: true,
    }),
  );

  const peakCount = 36;
  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const radius = 2350 + rand() * 680;
    const hScale = 1.05 + rand() * 1.35;
    const wScale = 1.2 + rand() * 1.25;
    dummy.position.set(Math.cos(angle) * radius, 110 * hScale - 20, -2180 + Math.sin(angle) * radius);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  root.add(peaks);

  // 4. Photorealistic Alpine Terrain Mesh (with generated meadow tile + world-space square UVs + strict roadbed clearance)
  const segX = 112;
  const segZ = 256;
  const terrainW = 1180;
  const terrainD = 4960;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainW, terrainD, segX, segZ));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const uvAttr = terrainGeo.attributes.uv;
  const vCols = new Float32Array(posAttr.count * 3);
  const lushMeadow = new THREE.Color('#6b8f54');
  const darkForest = new THREE.Color('#3f5d38');
  const slateRock = new THREE.Color('#646d75');
  const ridgeSnow = new THREE.Color('#c6d2de');
  const gravelShoulder = new THREE.Color('#787268');

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 2160;
    const { dist, sample } = getTrackDistanceToCenterline(x, z);
    let y = getTerrainHeightAt(x, z);
    // Double-safety clamp: no vertex within 17m of road centerline can ever rise above road - 2.0m
    if (dist < ROAD_HALF_WIDTH + 9.4) {
      y = Math.min(y, sample.pos.y - 2.0);
    }
    posAttr.setXYZ(i, x, y, z);
    // World-space square UV tiling so slopes never stretch meadow grass into strings
    uvAttr.setXY(i, x / 28, z / 28);

    const relY = y - sample.pos.y;
    const n = (Math.sin(x * 0.05) * Math.cos(z * 0.04) + 1) * 0.5;
    if (sample.isBridge && dist < 50) {
      tmpCol.copy(slateRock).lerp(gravelShoulder, 0.35);
    } else if (dist < ROAD_HALF_WIDTH + 9.0) {
      tmpCol.copy(gravelShoulder).lerp(darkForest, 0.45);
    } else if (relY > 52) {
      tmpCol.copy(slateRock).lerp(ridgeSnow, Math.min(1, (relY - 52) / 50));
    } else if (relY > 18) {
      tmpCol.copy(darkForest).lerp(slateRock, Math.min(1, (relY - 18) / 32));
    } else {
      tmpCol.copy(darkForest).lerp(lushMeadow, 0.35 + n * 0.6);
    }
    vCols[i * 3] = tmpCol.r;
    vCols[i * 3 + 1] = tmpCol.g;
    vCols[i * 3 + 2] = tmpCol.b;
  }
  uvAttr.needsUpdate = true;
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(vCols, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: textures.meadowMap,
      bumpMap: textures.grassBump,
      bumpScale: 0.48,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Shimmering Water Material shared by Gorge River & Lakeview Alpine Lake
  const waterMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x165e7a,
      roughness: 0.12,
      metalness: 0.32,
      clearcoat: 1.0,
      envMapIntensity: 0.85,
    }),
  );
  const gorgeRiver = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 480)), waterMat);
  gorgeRiver.rotation.x = -Math.PI / 2;
  gorgeRiver.position.set(-108, 258, -960);
  root.add(gorgeRiver);

  const alpineLake = new THREE.Mesh(track(new THREE.PlaneGeometry(420, 620)), waterMat);
  alpineLake.rotation.x = -Math.PI / 2;
  alpineLake.position.set(-285, 134, -2250);
  root.add(alpineLake);

  // 5. Photorealistic Asphalt Road Ribbon + Crisp Layered Lane Markings Ribbon
  const asphaltMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.14,
      color: 0xd0d4da,
      roughness: 0.86,
      metalness: 0.03,
      envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    }),
  );
  const roadGeo = track(
    buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.0, 12, (isBridge) => !isBridge),
  );
  const roadMesh = new THREE.Mesh(roadGeo, asphaltMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const bridgeDeckMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.woodMap,
      bumpMap: textures.woodBump,
      bumpScale: 0.22,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.2,
      side: THREE.DoubleSide,
    }),
  );
  const bridgeDeck = new THREE.Mesh(
    track(buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.02, 10, (isBridge) => isBridge)),
    bridgeDeckMat,
  );
  bridgeDeck.receiveShadow = true;
  root.add(bridgeDeck);

  // Razor-sharp lane markings strip floating +0.022m above asphalt/deck
  const laneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.laneMarkingsMap,
      transparent: true,
      depthWrite: false,
      roughness: 0.72,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    }),
  );
  root.add(
    new THREE.Mesh(
      track(buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.026, 16, (isBridge) => !isBridge)),
      laneMat,
    ),
  );

  // Thick concrete roadbed shoulders
  const bedMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rockMap,
      color: 0x9ca3af,
      roughness: 0.94,
      envMapIntensity: 0.16,
    }),
  );
  // Deep concrete retaining roadbed walls (-6.2m down so road always sits on a solid elevated shelf)
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.85, -6.2, 0.12, 14, false)), bedMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.85, -6.2, 0.12, 14, true)), bedMat));

  // Red/White Apex Rumble Curbs
  const curbMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.curbMap,
      color: 0xffffff,
      roughness: 0.74,
      metalness: 0.04,
      envMapIntensity: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH - 0.78, -ROAD_HALF_WIDTH + 0.18, 0.06, 6)), curbMat));
  root.add(new THREE.Mesh(track(buildRibbonGeometry(ROAD_HALF_WIDTH - 0.18, ROAD_HALF_WIDTH + 0.78, 0.06, 6)), curbMat));

  // Steel Highway Guardrails + Instanced Posts
  const railMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbac2cc,
      metalness: 0.72,
      roughness: 0.34,
      envMapIntensity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.75, 0.4, 0.86, 12, true)), railMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.75, 0.4, 0.86, 12, false)), railMat));

  const postGeo = track(new THREE.BoxGeometry(0.18, 1.1, 0.18));
  const postMat = track(new THREE.MeshStandardMaterial({ color: 0x333a44, metalness: 0.58, roughness: 0.46 }));
  const postStep = 4;
  const postCount = Math.floor(TRACK_SAMPLES.length / postStep) * 2;
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  let pi = 0;
  for (let i = 0; i < TRACK_SAMPLES.length && pi < postCount - 1; i += postStep) {
    const sp = TRACK_SAMPLES[i];
    for (const sign of [-1, 1]) {
      dummy.position.set(
        sp.pos.x + sp.right.x * sign * (ROAD_HALF_WIDTH + 0.85),
        sp.pos.y + 0.48,
        sp.pos.z + sp.right.z * sign * (ROAD_HALF_WIDTH + 0.85),
      );
      dummy.rotation.set(0, Math.atan2(-sp.tangent.x, -sp.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pi++, dummy.matrix);
    }
  }
  postInst.count = pi;
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  root.add(postInst);

  // 6. Landmark A: High Steel Arch Gorge Bridge (s = 850–1085)
  const bridgeSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3c4957, metalness: 0.76, roughness: 0.34, envMapIntensity: 0.6 }),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({ map: textures.woodMap, color: 0xffffff, roughness: 0.9, envMapIntensity: 0.18 }),
  );
  const addSteelArchBridge = (startS: number, endS: number, legHeight: number) => {
    const span = endS - startS;
    for (let s = startS + 6; s <= endS - 5; s += 26) {
      const sp = sampleTrack(s);
      const frame = new THREE.Group();
      frame.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
      frame.quaternion.setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(
          new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
          new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
          new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
        ),
      );
      const archT = (s - startS) / Math.max(1, span);
      const archLift = Math.sin(archT * Math.PI) * 18;
      for (const sign of [-1, 1]) {
        const leg = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, legHeight, 1.1)), bridgeSteelMat);
        leg.position.set(sign * (ROAD_HALF_WIDTH - 0.3), -legHeight * 0.5 - 0.3, 0);
        frame.add(leg);
        const pylon = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 3.2 + archLift * 0.55, 0.65)), bridgeSteelMat);
        pylon.position.set(sign * (ROAD_HALF_WIDTH + 0.65), 1.6 + archLift * 0.25, 0);
        frame.add(pylon);
      }
      if (archLift > 5) {
        const overheadTie = new THREE.Mesh(
          track(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 1.8, 0.85, 0.85)),
          bridgeSteelMat,
        );
        overheadTie.position.set(0, 8.8 + archLift * 0.28, 0);
        frame.add(overheadTie);
      }
      root.add(frame);
    }
  };
  addSteelArchBridge(850, 1085, 50);
  addSteelArchBridge(3490, 3705, 44); // Canyon Twin-Span Overpass Bridge

  // 7. Landmark B: Mid-Valley Timber Viaduct Bridge (s = 2780–3010)
  for (let s = 2786; s <= 3004; s += 24) {
    const sp = sampleTrack(s);
    const frame = new THREE.Group();
    frame.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
    frame.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
        new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
        new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      ),
    );
    for (const sign of [-1, 1]) {
      const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 42, 0.95)), woodMat);
      leg.position.set(sign * (ROAD_HALF_WIDTH - 0.4), -21.2, 0);
      frame.add(leg);
      const railPost = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 2.2, 0.55)), woodMat);
      railPost.position.set(sign * (ROAD_HALF_WIDTH + 0.6), 1.1, 0);
      frame.add(railPost);
    }
    root.add(frame);
  }

  // 8. Landmark C: Carved Granite Mountain Tunnel (s = 1660–1895) with generous clearance outside guardrails
  const tunnelRockMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rockMap,
      color: 0x7c828a,
      roughness: 0.95,
      envMapIntensity: 0.14,
    }),
  );
  const tunnelLampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffefc2,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
  );
  for (let s = 1664; s <= 1890; s += 9.5) {
    const sp = sampleTrack(s);
    const archGroup = new THREE.Group();
    archGroup.position.set(sp.pos.x, sp.pos.y, sp.pos.z);
    archGroup.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
        new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
        new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      ),
    );
    const arch = new THREE.Mesh(
      track(new THREE.TorusGeometry(ROAD_HALF_WIDTH + 3.2, 1.85, 8, 18, Math.PI)),
      tunnelRockMat,
    );
    arch.scale.set(1, 0.92, 1.9);
    arch.position.y = 0.0;
    archGroup.add(arch);
    if (Math.round(s) % 19 === 0) {
      const lamp = new THREE.Mesh(track(new THREE.BoxGeometry(1.7, 0.24, 0.45)), tunnelLampMat);
      lamp.position.set(0, 7.6, 0);
      archGroup.add(lamp);
    }
    root.add(archGroup);
  }

  // 9. Landmark D: Alpine Timber Chalets at Summit Plaza & Valley Finish Village
  const chaletStoneMat = track(new THREE.MeshStandardMaterial({ map: textures.rockMap, color: 0xa1a7b0, roughness: 0.94, envMapIntensity: 0.15 }));
  const chaletRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.9, envMapIntensity: 0.15 }));
  const chaletWinMat = track(new THREE.MeshStandardMaterial({ color: 0xffefc2, emissive: 0xf59e0b, emissiveIntensity: 1.1 }));

  const placeChalet = (s: number, lat: number, yawOff: number) => {
    const pos = roadToWorld(s, lat, -0.3);
    const ch = buildAlpineChalet(woodMat, chaletStoneMat, chaletRoofMat, chaletWinMat, track);
    ch.position.set(pos.x, getTerrainHeightAt(pos.x, pos.z) + 0.6, pos.z);
    ch.rotation.y = yawOff;
    root.add(ch);
  };
  placeChalet(34, 18.5, -1.2);
  placeChalet(62, -19, 1.3);
  placeChalet(FINISH_S - 45, 20, -1.4);
  placeChalet(FINISH_S - 18, -20.5, 1.45);
  placeChalet(FINISH_S + 25, 19, -1.6);

  // 10. Start & Finish Gantries
  root.add(buildGantry(START_S, false, textures, track));
  root.add(buildGantry(FINISH_S, true, textures, track));

  // 11. Roadside Curve Warning Chevrons
  const signPostMat = track(new THREE.MeshStandardMaterial({ color: 0x2d3640, metalness: 0.65, roughness: 0.4 }));
  const signFaceMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 }));
  for (let i = 14; i < TRACK_SAMPLES.length - 16; i += 8) {
    const sp = TRACK_SAMPLES[i];
    if (Math.abs(sp.curvature) < 0.0042 || sp.isTunnel) continue;
    const outerSign = sp.curvature > 0 ? -1 : 1;
    const pos = roadToWorld(sp.s, outerSign * (ROAD_HALF_WIDTH + 1.85), 0);
    const sg = new THREE.Group();
    sg.position.set(pos.x, pos.y, pos.z);
    sg.rotation.y = Math.atan2(-sp.tangent.x, -sp.tangent.z);
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6)), signPostMat);
    post.position.y = 1.1;
    sg.add(post);
    const plate = new THREE.Mesh(track(new THREE.BoxGeometry(1.35, 0.95, 0.1)), signFaceMat);
    plate.position.y = 2.15;
    sg.add(plate);
    root.add(sg);
  }

  // 12. Lush Realistic Multi-Tier Alpine Pine Forest (strictly clear of roadbed & shoulders!)
  const treePositions: Array<{ x: number; y: number; z: number; scale: number; tint: THREE.Color }> = [];
  for (let i = 0; i < 1600 && treePositions.length < 620; i++) {
    const sp = TRACK_SAMPLES[Math.floor(rand() * (TRACK_SAMPLES.length - 4))];
    if (sp.isBridge || sp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = ROAD_HALF_WIDTH + 10.5 + rand() * 94;
    const tx = sp.pos.x + sp.right.x * side * dist;
    const tz = sp.pos.z + sp.right.z * side * dist;
    const { dist: checkDist, sample: checkSp } = getTrackDistanceToCenterline(tx, tz);
    if (checkDist < ROAD_HALF_WIDTH + 9.5 || checkSp.isBridge || checkSp.isTunnel) continue;
    const ty = getTerrainHeightAt(tx, tz);
    if (ty < 136 && checkSp.isLakeView) continue; // keep trees out of lake!
    const tint = new THREE.Color().setHSL(0.32 + (rand() - 0.5) * 0.07, 0.28 + rand() * 0.14, 0.52 + rand() * 0.2);
    treePositions.push({ x: tx, y: ty, z: tz, scale: 0.85 + rand() * 0.85, tint });
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.28, 0.48, 4.2, 7));
  const trunkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b2717, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.1 }),
  );
  const bough1Geo = track(buildOrganicBoughGeometry(3.1, 4.8, 12));
  const bough2Geo = track(buildOrganicBoughGeometry(2.45, 4.4, 12));
  const bough3Geo = track(buildOrganicBoughGeometry(1.75, 4.0, 10));
  const bough4Geo = track(buildOrganicBoughGeometry(1.05, 3.2, 10));
  const pineMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.pineFoliageMap,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.08,
    }),
  );

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const b1 = new THREE.InstancedMesh(bough1Geo, pineMat, treePositions.length);
  const b2 = new THREE.InstancedMesh(bough2Geo, pineMat, treePositions.length);
  const b3 = new THREE.InstancedMesh(bough3Geo, pineMat, treePositions.length);
  const b4 = new THREE.InstancedMesh(bough4Geo, pineMat, treePositions.length);
  trunks.castShadow = true;
  b1.castShadow = true;

  treePositions.forEach((tp, idx) => {
    const sc = tp.scale;
    const yaw = rand() * Math.PI * 2;
    dummy.position.set(tp.x, tp.y + 1.8 * sc, tp.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tp.x, tp.y + 4.2 * sc, tp.z);
    dummy.updateMatrix();
    b1.setMatrixAt(idx, dummy.matrix);
    b1.setColorAt(idx, tp.tint.clone().multiplyScalar(0.82));

    dummy.position.set(tp.x, tp.y + 6.5 * sc, tp.z);
    dummy.rotation.y = yaw + 0.7;
    dummy.updateMatrix();
    b2.setMatrixAt(idx, dummy.matrix);
    b2.setColorAt(idx, tp.tint.clone().multiplyScalar(0.95));

    dummy.position.set(tp.x, tp.y + 8.6 * sc, tp.z);
    dummy.rotation.y = yaw + 1.4;
    dummy.updateMatrix();
    b3.setMatrixAt(idx, dummy.matrix);
    b3.setColorAt(idx, tp.tint.clone().multiplyScalar(1.06));

    dummy.position.set(tp.x, tp.y + 10.6 * sc, tp.z);
    dummy.rotation.y = yaw + 2.1;
    dummy.updateMatrix();
    b4.setMatrixAt(idx, dummy.matrix);
    b4.setColorAt(idx, tp.tint.clone().multiplyScalar(1.16));
  });
  [trunks, b1, b2, b3, b4].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    root.add(m);
  });

  // 13. Rugged Photorealistic Granite Boulders
  const boulderGeo = track(new THREE.IcosahedronGeometry(1.75, 2));
  const bPos = boulderGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const n = 0.78 + 0.34 * Math.sin(x * 1.9 + z * 1.4) * Math.cos(y * 1.7);
    bPos.setXYZ(i, x * n, y * n * 0.78, z * n);
  }
  boulderGeo.computeVertexNormals();
  const boulderMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.rockMap,
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.12,
    }),
  );
  const boulderCount = 240;
  const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
  let bi = 0;
  for (let i = 0; i < 820 && bi < boulderCount; i++) {
    const sp = TRACK_SAMPLES[Math.floor(rand() * (TRACK_SAMPLES.length - 4))];
    if (sp.isBridge || sp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = ROAD_HALF_WIDTH + 11.2 + rand() * 52;
    const bx = sp.pos.x + sp.right.x * side * dist;
    const bz = sp.pos.z + sp.right.z * side * dist;
    const { dist: checkDist, sample: checkSp } = getTrackDistanceToCenterline(bx, bz);
    if (checkDist < ROAD_HALF_WIDTH + 10.5 || checkSp.isBridge || checkSp.isTunnel) continue;
    const by = getTerrainHeightAt(bx, bz);
    const sc = 0.65 + rand() * 1.55;
    dummy.position.set(bx, by + sc * 0.3, bz);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(sc * (0.9 + rand() * 0.45), sc * (0.7 + rand() * 0.4), sc * (0.9 + rand() * 0.45));
    dummy.updateMatrix();
    boulders.setMatrixAt(bi, dummy.matrix);
    const tone = 0.58 + rand() * 0.34;
    boulders.setColorAt(bi, new THREE.Color(tone, tone * 0.99, tone * 0.96));
    bi++;
  }
  boulders.count = bi;
  boulders.instanceMatrix.needsUpdate = true;
  if (boulders.instanceColor) boulders.instanceColor.needsUpdate = true;
  boulders.computeBoundingSphere();
  root.add(boulders);

  // 14. Glowing Boost Pads
  const boostPadMaterials: THREE.MeshStandardMaterial[] = [];
  BOOST_PADS.forEach((pad) => {
    const sp = sampleTrack(pad.s);
    const pos = roadToWorld(pad.s, pad.lat, 0.05);
    const tex = track(textures.boostPadMap.clone());
    tex.needsUpdate = true;
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xf59e0b),
        emissiveIntensity: 0.85,
        roughness: 0.3,
        metalness: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    boostPadMaterials.push(mat);

    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(pad.width, pad.length)), mat);
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
        new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
        new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      ),
    );
    mesh.rotateX(-Math.PI / 2);
    root.add(mesh);
  });

  // 15. Detailed Tactical Armored Weapon Supply Crates with Gyro Energy Rings & Beacons
  const crates: CrateMeshHandle[] = [];
  const crateFrameGeo = track(new THREE.BoxGeometry(1.46, 1.46, 1.46));
  const crateFrameMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cratePanelMap,
      bumpMap: textures.cratePanelMap,
      bumpScale: 0.045,
      emissiveMap: textures.cratePanelMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.55,
      metalness: 0.65,
      roughness: 0.34,
    }),
  );
  const crateCornerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2029,
      map: textures.brushedMetalMap,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );
  const railHGeo = track(new THREE.BoxGeometry(1.58, 0.14, 0.14));
  const railVGeo = track(new THREE.BoxGeometry(0.14, 1.56, 0.14));
  const railZGeo = track(new THREE.BoxGeometry(0.14, 0.14, 1.58));
  const gyroRingGeo = track(new THREE.TorusGeometry(1.22, 0.045, 10, 32));
  const gyroRingMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const groundPadGeo = track(new THREE.RingGeometry(0.95, 1.25, 28));
  const groundPadMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const beaconGeo = track(new THREE.CylinderGeometry(0.24, 0.92, 6.8, 12, 1, true));
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const crateShadowGeo = track(new THREE.PlaneGeometry(2.35, 2.35));
  const crateShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );

  WEAPON_CRATES.forEach((def) => {
    const sp = sampleTrack(def.s);
    const groundPos = roadToWorld(def.s, def.lat, 0.04);
    const group = new THREE.Group();
    group.position.set(groundPos.x, groundPos.y + 1.28, groundPos.z);

    // Core armored hazard crate body
    group.add(new THREE.Mesh(crateFrameGeo, crateFrameMat));

    // Reinforced titanium bumper cage around edges
    for (const sy of [-0.72, 0.72]) {
      for (const sz of [-0.72, 0.72]) {
        const barH = new THREE.Mesh(railHGeo, crateCornerMat);
        barH.position.set(0, sy, sz);
        group.add(barH);
      }
      for (const sx of [-0.72, 0.72]) {
        const barZ = new THREE.Mesh(railZGeo, crateCornerMat);
        barZ.position.set(sx, sy, 0);
        group.add(barZ);
      }
    }
    for (const sx of [-0.72, 0.72]) {
      for (const sz of [-0.72, 0.72]) {
        const barV = new THREE.Mesh(railVGeo, crateCornerMat);
        barV.position.set(sx, 0, sz);
        group.add(barV);
      }
    }

    // Spinning holographic containment gyro ring (stored in `core` for animation)
    const core = new THREE.Mesh(gyroRingGeo, gyroRingMat);
    core.rotation.x = Math.PI * 0.35;
    group.add(core);
    root.add(group);

    // Faint vertical pickup light column
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(groundPos.x, groundPos.y + 3.4, groundPos.z);
    root.add(beacon);

    // Ground glow pad + soft shadow
    const padBasis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
      new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
      new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    const padRing = new THREE.Mesh(groundPadGeo, groundPadMat);
    padRing.position.set(groundPos.x, groundPos.y + 0.045, groundPos.z);
    padRing.quaternion.setFromRotationMatrix(padBasis);
    padRing.rotateX(-Math.PI / 2);
    root.add(padRing);

    const sh = new THREE.Mesh(crateShadowGeo, crateShadowMat);
    sh.position.set(groundPos.x, groundPos.y + 0.025, groundPos.z);
    sh.quaternion.setFromRotationMatrix(padBasis);
    sh.rotateX(-Math.PI / 2);
    root.add(sh);

    crates.push({
      index: def.index,
      group,
      core,
      beacon,
      respawnAt: 0,
      baseY: groundPos.y + 1.28,
    });
  });

  return {
    root,
    crates,
    boostPadMaterials,
    skySunDir,
    clouds,
    obstacles: [],
    lighting: {
      skyBackground: '#6b97bf',
      fogColor: '#dccdb8',
      fogDensity: 0.00042,
      hemiSky: 0xaad2f5,
      hemiGround: 0x3b482e,
      hemiIntensity: 0.62,
      dirColor: 0xffeed0,
      dirIntensity: 1.95,
      rimColor: 0x9ecbff,
      rimIntensity: 0.6,
      envIntensity: 0.68,
      exposure: 1.1,
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildSharedBoostPadsAndCrates(
  root: THREE.Group,
  textures: ProceduralTexturePack,
  track: <T extends { dispose: () => void }>(d: T) => T,
  accentHex = 0xf59e0b,
  ringHex = 0x38bdf8,
): { boostPadMaterials: THREE.MeshStandardMaterial[]; crates: CrateMeshHandle[] } {
  const boostPadMaterials: THREE.MeshStandardMaterial[] = [];
  BOOST_PADS.forEach((pad) => {
    const sp = sampleTrack(pad.s);
    const pos = roadToWorld(pad.s, pad.lat, 0.05);
    const tex = track(textures.boostPadMap.clone());
    tex.needsUpdate = true;
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(accentHex),
        emissiveIntensity: 0.95,
        roughness: 0.28,
        metalness: 0.28,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    boostPadMaterials.push(mat);

    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(pad.width, pad.length)), mat);
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
        new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
        new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
      ),
    );
    mesh.rotateX(-Math.PI / 2);
    root.add(mesh);
  });

  const crates: CrateMeshHandle[] = [];
  const crateFrameGeo = track(new THREE.BoxGeometry(1.46, 1.46, 1.46));
  const crateFrameMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.cratePanelMap,
      bumpMap: textures.cratePanelMap,
      bumpScale: 0.045,
      emissiveMap: textures.cratePanelMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.62,
      metalness: 0.65,
      roughness: 0.34,
    }),
  );
  const crateCornerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2029,
      map: textures.brushedMetalMap,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );
  const railHGeo = track(new THREE.BoxGeometry(1.58, 0.14, 0.14));
  const railVGeo = track(new THREE.BoxGeometry(0.14, 1.56, 0.14));
  const railZGeo = track(new THREE.BoxGeometry(0.14, 0.14, 1.58));
  const gyroRingGeo = track(new THREE.TorusGeometry(1.22, 0.045, 10, 32));
  const gyroRingMat = track(
    new THREE.MeshBasicMaterial({
      color: ringHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const groundPadGeo = track(new THREE.RingGeometry(0.95, 1.25, 28));
  const groundPadMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const beaconGeo = track(new THREE.CylinderGeometry(0.24, 0.92, 6.8, 12, 1, true));
  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const crateShadowGeo = track(new THREE.PlaneGeometry(2.35, 2.35));
  const crateShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );

  WEAPON_CRATES.forEach((def) => {
    const sp = sampleTrack(def.s);
    const groundPos = roadToWorld(def.s, def.lat, 0.04);
    const group = new THREE.Group();
    group.position.set(groundPos.x, groundPos.y + 1.28, groundPos.z);
    group.add(new THREE.Mesh(crateFrameGeo, crateFrameMat));
    for (const sy of [-0.72, 0.72]) {
      for (const sz of [-0.72, 0.72]) {
        const barH = new THREE.Mesh(railHGeo, crateCornerMat);
        barH.position.set(0, sy, sz);
        group.add(barH);
      }
      for (const sx of [-0.72, 0.72]) {
        const barZ = new THREE.Mesh(railZGeo, crateCornerMat);
        barZ.position.set(sx, sy, 0);
        group.add(barZ);
      }
    }
    for (const sx of [-0.72, 0.72]) {
      for (const sz of [-0.72, 0.72]) {
        const barV = new THREE.Mesh(railVGeo, crateCornerMat);
        barV.position.set(sx, 0, sz);
        group.add(barV);
      }
    }
    const core = new THREE.Mesh(gyroRingGeo, gyroRingMat);
    core.rotation.x = Math.PI * 0.35;
    group.add(core);
    root.add(group);

    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(groundPos.x, groundPos.y + 3.4, groundPos.z);
    root.add(beacon);

    const padBasis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
      new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
      new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    );
    const padRing = new THREE.Mesh(groundPadGeo, groundPadMat);
    padRing.position.set(groundPos.x, groundPos.y + 0.045, groundPos.z);
    padRing.quaternion.setFromRotationMatrix(padBasis);
    padRing.rotateX(-Math.PI / 2);
    root.add(padRing);

    const sh = new THREE.Mesh(crateShadowGeo, crateShadowMat);
    sh.position.set(groundPos.x, groundPos.y + 0.025, groundPos.z);
    sh.quaternion.setFromRotationMatrix(padBasis);
    sh.rotateX(-Math.PI / 2);
    root.add(sh);

    crates.push({
      index: def.index,
      group,
      core,
      beacon,
      respawnAt: 0,
      baseY: groundPos.y + 1.28,
    });
  });

  return { boostPadMaterials, crates };
}

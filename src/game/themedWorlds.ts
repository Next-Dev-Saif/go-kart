import * as THREE from 'three';
import { getMapObstacles, type MapId } from './maps';
import type { ProceduralTexturePack } from './textures';
import {
  FINISH_S,
  ROAD_HALF_WIDTH,
  START_S,
  TRACK_SAMPLES,
  getTerrainHeightAt,
  getTrackDistanceToCenterline,
  roadToWorld,
  sampleTrack,
} from './trackMath';
import {
  buildAlpineWorld,
  buildGantry,
  buildRibbonGeometry,
  buildSharedBoostPadsAndCrates,
  buildWallStripGeometry,
  type ObstacleMeshHandle,
  type WorldHandles,
} from './worldBuilder';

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

function makeSkyDome(
  topHex: string,
  midHex: string,
  horizonHex: string,
  sunHex: string,
  sunDir: THREE.Vector3,
  track: <T extends { dispose: () => void }>(d: T) => T,
  sunPower = 380,
): THREE.Mesh {
  const skyGeo = track(new THREE.SphereGeometry(5800, 44, 26));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(topHex) },
        uMidColor: { value: new THREE.Color(midHex) },
        uHorizonColor: { value: new THREE.Color(horizonHex) },
        uSunDir: { value: sunDir },
        uSunColor: { value: new THREE.Color(sunHex) },
        uSunPower: { value: sunPower },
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
        uniform float uSunPower;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
          float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          col += uSunColor * pow(sunDot, uSunPower) * 0.95;
          col += uSunColor * pow(sunDot, 16.0) * 0.18;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.position.set(0, 180, -2180);
  return mesh;
}

function orientOnTrack(obj: THREE.Object3D, s: number, lat: number, yOff = 0): void {
  const sp = sampleTrack(s);
  const p = roadToWorld(s, lat, yOff);
  obj.position.set(p.x, p.y, p.z);
  obj.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
      new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
      new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z),
    ),
  );
}

/**
 * 1) CYBERPUNK — "Neo District"
 * Rain-slicked neon cyber highway ringed by glowing skyscrapers, overhead holo-arches,
 * sweeping laser barrier gates, and neon holo-pylon obstacles.
 */
export function buildCyberpunkWorld(textures: ProceduralTexturePack): WorldHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const rand = mulberry32(42077);
  const dummy = new THREE.Object3D();
  const neonMats: THREE.MeshBasicMaterial[] = [];

  const skySunDir = new THREE.Vector3(-0.35, 0.14, -0.92).normalize();
  root.add(makeSkyDome('#0b102c', '#1e164c', '#6b21a8', '#ff47d1', skySunDir, track, 140));

  // Neon cyan/magenta skyline halo ring on the horizon
  const gridFloorGeo = track(new THREE.PlaneGeometry(5200, 6200));
  gridFloorGeo.rotateX(-Math.PI / 2);
  const gridFloorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x070a18,
      roughness: 0.25,
      metalness: 0.72,
      envMapIntensity: 0.45,
    }),
  );
  const floorMesh = new THREE.Mesh(gridFloorGeo, gridFloorMat);
  floorMesh.position.set(0, -18, -2180);
  root.add(floorMesh);

  // Dark elevated cyber terrain shelf with cyan/violet mood tint
  const segX = 72;
  const segZ = 180;
  const terrainGeo = track(new THREE.PlaneGeometry(980, 4960, segX, segZ));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const uvAttr = terrainGeo.attributes.uv;
  const vCols = new Float32Array(posAttr.count * 3);
  const baseCol = new THREE.Color('#0c1228');
  const deckCol = new THREE.Color('#191336');
  const tmpCol = new THREE.Color();
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 2160;
    const { dist, sample } = getTrackDistanceToCenterline(x, z);
    let y = getTerrainHeightAt(x, z);
    // Flatten slopes slightly into terraced urban plateaus
    y = Math.min(y, sample.pos.y - 2.4 + Math.max(0, dist - ROAD_HALF_WIDTH - 14) * 0.14);
    if (dist < ROAD_HALF_WIDTH + 9.4) y = Math.min(y, sample.pos.y - 2.2);
    posAttr.setXYZ(i, x, y, z);
    uvAttr.setXY(i, x / 22, z / 22);
    const pulse = (Math.sin(z * 0.025) + 1) * 0.5;
    tmpCol.copy(baseCol).lerp(deckCol, pulse * 0.6);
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
      map: textures.brushedMetalMap,
      roughness: 0.42,
      metalness: 0.68,
      envMapIntensity: 0.32,
    }),
  );
  root.add(new THREE.Mesh(terrainGeo, terrainMat));

  // Rain-slicked dark asphalt road highway
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.12,
      color: 0x161e2e,
      roughness: 0.36,
      metalness: 0.25,
      envMapIntensity: 0.28,
      side: THREE.DoubleSide,
    }),
  );
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.0, 12)), roadMat));

  // Glowing cyan center stripes & magenta edge neon rails
  const cyanStripMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    }),
  );
  const magentaStripMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xf43f8e,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    }),
  );
  neonMats.push(cyanStripMat, magentaStripMat);

  root.add(new THREE.Mesh(track(buildRibbonGeometry(-0.18, 0.18, 0.032, 16)), cyanStripMat));
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH - 0.55, -ROAD_HALF_WIDTH + 0.22, 0.055, 8)), cyanStripMat));
  root.add(new THREE.Mesh(track(buildRibbonGeometry(ROAD_HALF_WIDTH - 0.22, ROAD_HALF_WIDTH + 0.55, 0.055, 8)), magentaStripMat));

  // Elevated deck retaining walls & glowing glass guardrails
  const deckWallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14192a,
      map: textures.cyberFacadeMap,
      emissiveMap: textures.cyberFacadeMap,
      emissive: new THREE.Color(0x1f2b5a),
      emissiveIntensity: 0.75,
      metalness: 0.7,
      roughness: 0.35,
    }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.85, -14, 0.1, 20, false)), deckWallMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.85, -14, 0.1, 20, true)), deckWallMat));

  const railGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.65,
      metalness: 0.6,
      roughness: 0.22,
      side: THREE.DoubleSide,
    }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.75, 0.32, 0.9, 14, true)), railGlassMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.75, 0.32, 0.9, 14, false)), magentaStripMat));

  // Towering Instanced Skyscrapers flanking the entire neon canyon
  const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const bldgMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cyberFacadeMap,
      emissiveMap: textures.cyberFacadeMap,
      emissive: new THREE.Color(0xa6e8ff),
      emissiveIntensity: 0.95,
      metalness: 0.65,
      roughness: 0.32,
      envMapIntensity: 0.55,
    }),
  );
  const bldgPositions: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw: number; tint: THREE.Color }> = [];
  for (let i = 8; i < TRACK_SAMPLES.length - 6; i += 4) {
    const sp = TRACK_SAMPLES[i];
    for (const side of [-1, 1]) {
      const dist = ROAD_HALF_WIDTH + 18 + rand() * 58;
      const tx = sp.pos.x + sp.right.x * side * dist;
      const tz = sp.pos.z + sp.right.z * side * dist;
      const { dist: checkDist } = getTrackDistanceToCenterline(tx, tz);
      if (checkDist < ROAD_HALF_WIDTH + 16) continue;
      const sy = 44 + rand() * 145;
      const sx = 14 + rand() * 20;
      const sz = 14 + rand() * 22;
      const tint =
        rand() > 0.48
          ? new THREE.Color('#7de8ff').lerp(new THREE.Color('#ffffff'), rand() * 0.45)
          : new THREE.Color('#ff8cd8').lerp(new THREE.Color('#c4b5fd'), rand() * 0.4);
      bldgPositions.push({
        x: tx,
        y: sp.pos.y + sy * 0.35 - 24,
        z: tz,
        sx,
        sy,
        sz,
        yaw: Math.atan2(-sp.tangent.x, -sp.tangent.z),
        tint,
      });
    }
  }
  const bldgs = new THREE.InstancedMesh(bldgGeo, bldgMat, bldgPositions.length);
  bldgPositions.forEach((b, idx) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.yaw, 0);
    dummy.scale.set(b.sx, b.sy, b.sz);
    dummy.updateMatrix();
    bldgs.setMatrixAt(idx, dummy.matrix);
    bldgs.setColorAt(idx, b.tint);
  });
  bldgs.instanceMatrix.needsUpdate = true;
  if (bldgs.instanceColor) bldgs.instanceColor.needsUpdate = true;
  bldgs.computeBoundingSphere();
  root.add(bldgs);

  // Futuristic Neon Overhead Light Arches every 140m
  const archFrameMat = track(
    new THREE.MeshStandardMaterial({ color: 0x161d2f, metalness: 0.85, roughness: 0.25 }),
  );
  for (let s = 140; s < FINISH_S - 90; s += 160) {
    const isCyan = Math.floor(s / 160) % 2 === 0;
    const arch = new THREE.Group();
    orientOnTrack(arch, s, 0, 0);
    const halfSpan = ROAD_HALF_WIDTH + 1.3;
    const legGeo = track(new THREE.BoxGeometry(0.75, 10.5, 0.9));
    for (const sign of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, archFrameMat);
      leg.position.set(sign * halfSpan, 5.1, 0);
      arch.add(leg);
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.22, 10.0, 1.02)),
        isCyan ? cyanStripMat : magentaStripMat,
      );
      strip.position.set(sign * (halfSpan - sign * 0.32), 5.1, 0);
      arch.add(strip);
    }
    const cross = new THREE.Mesh(track(new THREE.BoxGeometry(halfSpan * 2 + 1.4, 0.95, 1.1)), archFrameMat);
    cross.position.set(0, 10.2, 0);
    arch.add(cross);
    const glowBar = new THREE.Mesh(
      track(new THREE.BoxGeometry(halfSpan * 2 - 0.8, 0.26, 1.24)),
      isCyan ? magentaStripMat : cyanStripMat,
    );
    glowBar.position.set(0, 9.7, 0);
    arch.add(glowBar);
    root.add(arch);
  }

  // Start & Finish Neon Gantries
  root.add(buildGantry(START_S, false, textures, track, 0x22d3ee));
  root.add(buildGantry(FINISH_S, true, textures, track, 0xf43f8e));

  // Shared Boost Pads & Weapon Crates (exact same layout for fair MP/SP racing)
  const { boostPadMaterials, crates } = buildSharedBoostPadsAndCrates(root, textures, track, 0x22d3ee, 0xf43f8e);

  // Track-specific Obstacles: Sweeping Laser Gates + Neon Holo-Pylons
  const obstacles: ObstacleMeshHandle[] = [];
  const pylonBodyGeo = track(new THREE.CylinderGeometry(0.45, 0.72, 2.75, 6));
  const pylonBodyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.25 }),
  );
  const pylonRingGeo = track(new THREE.TorusGeometry(0.76, 0.08, 8, 20));
  const laserEmitterGeo = track(new THREE.BoxGeometry(0.55, 2.9, 0.55));
  const laserBeamGeo = track(new THREE.BoxGeometry(2.6, 0.28, 0.22));
  const laserBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff2a85,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  neonMats.push(laserBeamMat);

  getMapObstacles('cyberpunk').forEach((def) => {
    const grp = new THREE.Group();
    orientOnTrack(grp, def.s, def.baseLat, 0);

    if (def.kind === 'laserGate') {
      const core = new THREE.Mesh(laserEmitterGeo, pylonBodyMat);
      core.position.y = 1.45;
      grp.add(core);
      const beamTop = new THREE.Mesh(laserBeamGeo, laserBeamMat);
      beamTop.position.y = 2.05;
      grp.add(beamTop);
      const beamMid = new THREE.Mesh(laserBeamGeo, laserBeamMat);
      beamMid.position.y = 1.25;
      grp.add(beamMid);
      const beamLow = new THREE.Mesh(laserBeamGeo, laserBeamMat);
      beamLow.position.y = 0.55;
      grp.add(beamLow);
      const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 10, 8)), cyanStripMat);
      cap.position.y = 3.0;
      grp.add(cap);
      obstacles.push({ def, mesh: grp, pulseMesh: beamMid, pulseMat: laserBeamMat });
    } else {
      const body = new THREE.Mesh(pylonBodyGeo, pylonBodyMat);
      body.position.y = 1.38;
      grp.add(body);
      const r1 = new THREE.Mesh(pylonRingGeo, cyanStripMat);
      r1.rotation.x = Math.PI / 2;
      r1.position.y = 0.55;
      grp.add(r1);
      const r2 = new THREE.Mesh(pylonRingGeo, magentaStripMat);
      r2.rotation.x = Math.PI / 2;
      r2.position.y = 2.1;
      r2.scale.setScalar(0.76);
      grp.add(r2);
      obstacles.push({ def, mesh: grp });
    }
    root.add(grp);
  });

  // Subtle high drifting cyber-smog lights (no distracting daytime white clouds)
  const clouds: THREE.Sprite[] = [];

  return {
    root,
    crates,
    boostPadMaterials,
    skySunDir,
    clouds,
    obstacles,
    neonMats,
    lighting: {
      skyBackground: '#070a1c',
      fogColor: '#1b1138',
      fogDensity: 0.00055,
      hemiSky: 0x38bdf8,
      hemiGround: 0x3b0764,
      hemiIntensity: 0.68,
      dirColor: 0xa5f3fc,
      dirIntensity: 1.45,
      rimColor: 0xf43f8e,
      rimIntensity: 1.15,
      envIntensity: 0.72,
      exposure: 1.18,
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 2) VOLCANO — "Obsidian Caldera"
 * Rough dark volcanic basalt slopes, glowing scrolling molten lava lakes beneath the canyon,
 * jagged obsidian spires, basalt boulders, and pulsing erupting magma geysers.
 */
export function buildVolcanoWorld(textures: ProceduralTexturePack): WorldHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const rand = mulberry32(77113);
  const dummy = new THREE.Object3D();
  const lavaMats: THREE.MeshStandardMaterial[] = [];

  const skySunDir = new THREE.Vector3(0.28, 0.16, -0.94).normalize();
  root.add(makeSkyDome('#1a0805', '#4c170b', '#c2410c', '#fde047', skySunDir, track, 220));

  // Glowing molten lava river floor filling the caldera chasm
  const lavaMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoLavaMap,
      emissiveMap: textures.volcanoLavaMap,
      emissive: new THREE.Color(0xff6b1a),
      emissiveIntensity: 1.55,
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  lavaMats.push(lavaMat);
  const lavaPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(2400, 5600)), lavaMat);
  lavaPlane.rotation.x = -Math.PI / 2;
  lavaPlane.position.set(0, -16, -2180);
  root.add(lavaPlane);

  // Rough dark basalt caldera terrain
  const segX = 104;
  const segZ = 220;
  const terrainGeo = track(new THREE.PlaneGeometry(1180, 4960, segX, segZ));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const uvAttr = terrainGeo.attributes.uv;
  const vCols = new Float32Array(posAttr.count * 3);
  const darkBasalt = new THREE.Color('#2d2522');
  const ashRock = new THREE.Color('#57443c');
  const emberGlow = new THREE.Color('#c2410c');
  const tmpCol = new THREE.Color();
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 2160;
    const { dist, sample } = getTrackDistanceToCenterline(x, z);
    let y = getTerrainHeightAt(x, z);
    if (dist < ROAD_HALF_WIDTH + 9.4) y = Math.min(y, sample.pos.y - 2.05);
    posAttr.setXYZ(i, x, y, z);
    uvAttr.setXY(i, x / 14, z / 14);
    const relY = y - sample.pos.y;
    const vein = Math.sin(x * 0.11 + z * 0.05) * Math.cos(z * 0.08 - x * 0.06);
    if (sample.isBridge && dist < 44) {
      tmpCol.copy(emberGlow).lerp(darkBasalt, 0.25);
    } else if (dist > ROAD_HALF_WIDTH + 9.5 && dist < ROAD_HALF_WIDTH + 22 && vein > 0.38) {
      tmpCol.copy(emberGlow).lerp(new THREE.Color('#f97316'), 0.4);
    } else if (relY > 20) {
      tmpCol.copy(darkBasalt).lerp(ashRock, Math.min(1, (relY - 20) / 42));
    } else {
      tmpCol.copy(darkBasalt).lerp(new THREE.Color('#1a1412'), 0.35);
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
      map: textures.volcanoBasaltMap,
      bumpMap: textures.grassBump,
      bumpScale: 1.15,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.12,
    }),
  );
  root.add(new THREE.Mesh(terrainGeo, terrainMat));

  // Glowing roadside molten lava trench ribbon visible beside the guardrail
  const sideLavaMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoLavaMap,
      emissiveMap: textures.volcanoLavaMap,
      emissive: new THREE.Color(0xff5500),
      emissiveIntensity: 1.65,
      roughness: 0.28,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );
  lavaMats.push(sideLavaMat);
  root.add(new THREE.Mesh(track(buildRibbonGeometry(ROAD_HALF_WIDTH + 2.0, ROAD_HALF_WIDTH + 10.5, -1.65, 22)), sideLavaMat));
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH - 10.5, -ROAD_HALF_WIDTH - 2.0, -1.65, 22)), sideLavaMat));

  // Scorched volcanic gravel/basalt track ribbon
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.24,
      color: 0x5c4f49,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.18,
      side: THREE.DoubleSide,
    }),
  );
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.0, 12)), roadMat));

  // Glowing ember edge rumble strips + scorched center dashed markings
  const laneMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.laneMarkingsMap,
      transparent: true,
      depthWrite: false,
      color: 0xfdba74,
      emissive: 0xea580c,
      emissiveIntensity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    }),
  );
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.025, 16)), laneMat));

  const magmaEdgeMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoLavaMap,
      emissiveMap: textures.volcanoLavaMap,
      emissive: new THREE.Color(0xf97316),
      emissiveIntensity: 1.25,
      roughness: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  lavaMats.push(magmaEdgeMat);
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH - 0.8, -ROAD_HALF_WIDTH + 0.16, 0.06, 22)), magmaEdgeMat));
  root.add(new THREE.Mesh(track(buildRibbonGeometry(ROAD_HALF_WIDTH - 0.16, ROAD_HALF_WIDTH + 0.8, 0.06, 22)), magmaEdgeMat));

  // Jagged basalt rock retaining walls & iron guardrails
  const basaltWallMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoBasaltMap,
      color: 0x3b2f2a,
      roughness: 0.96,
    }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.85, -8, 0.12, 16, false)), basaltWallMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.85, -8, 0.12, 16, true)), basaltWallMat));

  const ironRailMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b2c27, metalness: 0.72, roughness: 0.45, side: THREE.DoubleSide }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.75, 0.4, 0.86, 12, true)), ironRailMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.75, 0.4, 0.86, 12, false)), ironRailMat));

  // Distant Volcano Cones & Caldera Peaks with glowing crater rims
  const peakGeo = track(new THREE.ConeGeometry(230, 420, 10, 4));
  const peakMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoBasaltMap,
      color: 0x45352e,
      roughness: 0.96,
      envMapIntensity: 0.12,
    }),
  );
  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, 30);
  for (let i = 0; i < 30; i++) {
    const angle = (i / 30) * Math.PI * 2;
    const radius = 2150 + rand() * 720;
    const hScale = 1.0 + rand() * 1.45;
    const wScale = 1.15 + rand() * 1.15;
    dummy.position.set(Math.cos(angle) * radius, 95 * hScale - 20, -2180 + Math.sin(angle) * radius);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  root.add(peaks);

  // Roadside Jagged Obsidian / Basalt Spires (instanced)
  const spireGeo = track(new THREE.ConeGeometry(3.8, 18, 6, 3));
  const sPos = spireGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const y = sPos.getY(i);
    if (y < 8) {
      sPos.setX(i, sPos.getX(i) * (0.82 + 0.32 * Math.sin(y * 0.9)));
      sPos.setZ(i, sPos.getZ(i) * (0.82 + 0.32 * Math.cos(y * 0.8)));
    }
  }
  spireGeo.computeVertexNormals();
  const spireMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoBasaltMap,
      color: 0x3b312d,
      roughness: 0.92,
      metalness: 0.14,
    }),
  );
  const spirePts: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
  for (let i = 0; i < 620 && spirePts.length < 240; i++) {
    const sp = TRACK_SAMPLES[Math.floor(rand() * (TRACK_SAMPLES.length - 4))];
    if (sp.isBridge) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = ROAD_HALF_WIDTH + 13.5 + rand() * 72;
    const tx = sp.pos.x + sp.right.x * side * dist;
    const tz = sp.pos.z + sp.right.z * side * dist;
    const { dist: checkDist } = getTrackDistanceToCenterline(tx, tz);
    if (checkDist < ROAD_HALF_WIDTH + 12.5) continue;
    spirePts.push({
      x: tx,
      y: getTerrainHeightAt(tx, tz) + 2.8,
      z: tz,
      sx: 1.45 + rand() * 2.5,
      sy: 0.72 + rand() * 1.45,
      sz: 1.45 + rand() * 2.5,
      rot: rand() * Math.PI * 2,
    });
  }
  const spires = new THREE.InstancedMesh(spireGeo, spireMat, spirePts.length);
  spirePts.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set((rand() - 0.5) * 0.25, p.rot, (rand() - 0.5) * 0.25);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    spires.setMatrixAt(idx, dummy.matrix);
  });
  spires.instanceMatrix.needsUpdate = true;
  spires.computeBoundingSphere();
  root.add(spires);

  // Overhead Glowing Lava Chasm Arches
  for (let s = 860; s <= 1080; s += 55) {
    const arch = new THREE.Group();
    orientOnTrack(arch, s, 0, 0);
    const rib = new THREE.Mesh(
      track(new THREE.TorusGeometry(ROAD_HALF_WIDTH + 2.8, 1.35, 7, 14, Math.PI)),
      basaltWallMat,
    );
    arch.add(rib);
    root.add(arch);
  }

  root.add(buildGantry(START_S, false, textures, track, 0xf97316));
  root.add(buildGantry(FINISH_S, true, textures, track, 0xef4444));

  const { boostPadMaterials, crates } = buildSharedBoostPadsAndCrates(root, textures, track, 0xf97316, 0xfacc15);

  // Track-specific Obstacles: Rough Basalt Boulders + Erupting Magma Geysers
  const obstacles: ObstacleMeshHandle[] = [];
  const rockGeo = track(new THREE.IcosahedronGeometry(1.42, 1));
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = rPos.getZ(i);
    const f = 0.78 + 0.34 * Math.sin(x * 2.1 + z * 1.7);
    rPos.setXYZ(i, x * f, y * f * 0.85, z * f);
  }
  rockGeo.computeVertexNormals();
  const boulderMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.volcanoBasaltMap,
      color: 0x4c3b35,
      emissive: 0x451205,
      emissiveIntensity: 0.25,
      roughness: 0.94,
    }),
  );
  const geyserVentGeo = track(new THREE.CylinderGeometry(1.55, 2.05, 0.34, 14));
  const geyserFlameGeo = track(new THREE.ConeGeometry(1.35, 5.2, 12, 1, true));

  getMapObstacles('volcano').forEach((def) => {
    const grp = new THREE.Group();
    orientOnTrack(grp, def.s, def.baseLat, 0);

    if (def.kind === 'lavaGeyser') {
      const vent = new THREE.Mesh(geyserVentGeo, basaltWallMat);
      vent.position.y = 0.16;
      grp.add(vent);
      const lavaPool = new THREE.Mesh(track(new THREE.CircleGeometry(1.4, 16)), lavaMat);
      lavaPool.rotation.x = -Math.PI / 2;
      lavaPool.position.y = 0.35;
      grp.add(lavaPool);
      const flameMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xff7b1a,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const flame = new THREE.Mesh(geyserFlameGeo, flameMat);
      flame.position.y = 2.6;
      grp.add(flame);
      obstacles.push({ def, mesh: grp, pulseMesh: flame, pulseMat: flameMat });
    } else {
      const boulder = new THREE.Mesh(rockGeo, boulderMat);
      boulder.position.y = 0.92;
      boulder.scale.set(1.12, 0.96, 1.05);
      grp.add(boulder);
      // Glowing crack ring around boulder base for crisp read at 160 km/h
      const rim = new THREE.Mesh(
        track(new THREE.RingGeometry(1.38, 1.72, 16)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.08;
      grp.add(rim);
      obstacles.push({ def, mesh: grp });
    }
    root.add(grp);
  });

  // Warm drifting ash cloud puffs high above caldera
  const clouds: THREE.Sprite[] = [];
  const ashCloudMat = track(
    new THREE.SpriteMaterial({
      map: textures.cloudMap,
      color: 0x9c6552,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  for (let i = 0; i < 20; i++) {
    const sp = new THREE.Sprite(ashCloudMat);
    const angle = (i / 20) * Math.PI * 2;
    const dist = 960 + rand() * 1200;
    sp.position.set(Math.cos(angle) * dist, 470 + rand() * 160, -2180 + Math.sin(angle) * dist);
    const w = 360 + rand() * 280;
    sp.scale.set(w, w * 0.42, 1);
    root.add(sp);
    clouds.push(sp);
  }

  return {
    root,
    crates,
    boostPadMaterials,
    skySunDir,
    clouds,
    obstacles,
    lavaMats,
    lighting: {
      skyBackground: '#38130a',
      fogColor: '#5c2312',
      fogDensity: 0.0005,
      hemiSky: 0xfb923c,
      hemiGround: 0x451205,
      hemiIntensity: 0.72,
      dirColor: 0xffd1a1,
      dirIntensity: 1.85,
      rimColor: 0xff5a1f,
      rimIntensity: 1.05,
      envIntensity: 0.56,
      exposure: 1.16,
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * 3) ICE — "Glacier Summit"
 * High-altitude sunlit arctic snow ridge, translucent glacier ice arches, frozen valley lake,
 * jagged glacial ice boulders, and glossy black-ice slick patches.
 */
export function buildIceWorld(textures: ProceduralTexturePack): WorldHandles {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const rand = mulberry32(314159);
  const dummy = new THREE.Object3D();

  const skySunDir = new THREE.Vector3(0.45, 0.36, -0.82).normalize();
  root.add(makeSkyDome('#3c7ec2', '#8dc4f0', '#eaf6ff', '#ffffff', skySunDir, track, 460));

  // Crisp sunlit snow clouds
  const clouds: THREE.Sprite[] = [];
  const cloudMat = track(
    new THREE.SpriteMaterial({
      map: textures.cloudMap,
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  for (let i = 0; i < 26; i++) {
    const sp = new THREE.Sprite(cloudMat);
    const angle = (i / 26) * Math.PI * 2;
    const dist = 1040 + rand() * 1240;
    sp.position.set(Math.cos(angle) * dist, 520 + rand() * 180, -2180 + Math.sin(angle) * dist);
    const w = 340 + rand() * 280;
    sp.scale.set(w, w * 0.42, 1);
    root.add(sp);
    clouds.push(sp);
  }

  // Snow-capped arctic peaks ring
  const peakGeo = track(new THREE.ConeGeometry(245, 450, 11, 5));
  const pPos = peakGeo.attributes.position;
  const pColors = new Float32Array(pPos.count * 3);
  const iceBase = new THREE.Color('#6994ba');
  const pureSnow = new THREE.Color('#f1f7fc');
  const tmpCol = new THREE.Color();
  for (let i = 0; i < pPos.count; i++) {
    const x = pPos.getX(i);
    const y = pPos.getY(i);
    const z = pPos.getZ(i);
    const crag = (Math.sin(x * 0.04) * Math.cos(z * 0.05)) * 28;
    if (y < 200) pPos.setXYZ(i, x + crag * 0.7, y, z + crag * 0.7);
    const t = Math.max(0, Math.min(1, (y + 30) / 140));
    tmpCol.copy(iceBase).lerp(pureSnow, t);
    pColors[i * 3] = tmpCol.r;
    pColors[i * 3 + 1] = tmpCol.g;
    pColors[i * 3 + 2] = tmpCol.b;
  }
  peakGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
  peakGeo.computeVertexNormals();
  const peakMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: textures.rockMap,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.35,
    }),
  );
  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, 36);
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    const radius = 2250 + rand() * 680;
    const hScale = 1.05 + rand() * 1.4;
    const wScale = 1.2 + rand() * 1.25;
    dummy.position.set(Math.cos(angle) * radius, 115 * hScale - 20, -2180 + Math.sin(angle) * radius);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.instanceMatrix.needsUpdate = true;
  peaks.computeBoundingSphere();
  root.add(peaks);

  // High-altitude snow & glacial ridge terrain
  const segX = 104;
  const segZ = 220;
  const terrainGeo = track(new THREE.PlaneGeometry(1180, 4960, segX, segZ));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const uvAttr = terrainGeo.attributes.uv;
  const vCols = new Float32Array(posAttr.count * 3);
  const snowBright = new THREE.Color('#eef6fc');
  const glacierBlue = new THREE.Color('#9ecbe8');
  const slateIce = new THREE.Color('#648ab0');
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 2160;
    const { dist, sample } = getTrackDistanceToCenterline(x, z);
    let y = getTerrainHeightAt(x, z);
    if (dist < ROAD_HALF_WIDTH + 9.4) y = Math.min(y, sample.pos.y - 2.0);
    posAttr.setXYZ(i, x, y, z);
    uvAttr.setXY(i, x / 28, z / 28);
    const relY = y - sample.pos.y;
    if (dist < ROAD_HALF_WIDTH + 10.5) {
      tmpCol.copy(glacierBlue).lerp(snowBright, 0.5);
    } else if (relY > 36) {
      tmpCol.copy(slateIce).lerp(snowBright, 0.55);
    } else {
      tmpCol.copy(snowBright).lerp(glacierBlue, Math.max(0, Math.min(0.42, (20 - relY) / 48)));
    }
    vCols[i * 3] = tmpCol.r;
    vCols[i * 3 + 1] = tmpCol.g;
    vCols[i * 3 + 2] = tmpCol.b;
  }
  uvAttr.needsUpdate = true;
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(vCols, 3));
  terrainGeo.computeVertexNormals();
  const iceTerrainTex = track(textures.iceFrostMap.clone());
  iceTerrainTex.wrapS = THREE.RepeatWrapping;
  iceTerrainTex.wrapT = THREE.RepeatWrapping;
  iceTerrainTex.needsUpdate = true;

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: iceTerrainTex,
      bumpMap: textures.grassBump,
      bumpScale: 0.42,
      roughness: 0.76,
      metalness: 0.06,
      envMapIntensity: 0.34,
    }),
  );
  root.add(new THREE.Mesh(terrainGeo, terrainMat));

  // Frozen mirror valley lake
  const frozenLakeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      envMapIntensity: 0.95,
    }),
  );
  const lake = new THREE.Mesh(track(new THREE.PlaneGeometry(460, 660)), frozenLakeMat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(-285, 134, -2250);
  root.add(lake);

  // Packed glacial snow-ice roadway
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.14,
      color: 0xc2d8eb,
      roughness: 0.42,
      metalness: 0.14,
      envMapIntensity: 0.52,
      side: THREE.DoubleSide,
    }),
  );
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.0, 12)), roadMat));

  const iceEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  root.add(new THREE.Mesh(track(buildRibbonGeometry(-ROAD_HALF_WIDTH - 0.78, -ROAD_HALF_WIDTH + 0.18, 0.06, 6)), iceEdgeMat));
  root.add(new THREE.Mesh(track(buildRibbonGeometry(ROAD_HALF_WIDTH - 0.18, ROAD_HALF_WIDTH + 0.78, 0.06, 6)), iceEdgeMat));

  const iceWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb9d8ef, roughness: 0.58, metalness: 0.1 }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.85, -6.2, 0.12, 14, false)), iceWallMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.85, -6.2, 0.12, 14, true)), iceWallMat));

  const railMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.65, roughness: 0.28, side: THREE.DoubleSide }),
  );
  root.add(new THREE.Mesh(track(buildWallStripGeometry(-ROAD_HALF_WIDTH - 0.75, 0.4, 0.86, 12, true)), railMat));
  root.add(new THREE.Mesh(track(buildWallStripGeometry(ROAD_HALF_WIDTH + 0.75, 0.4, 0.86, 12, false)), railMat));

  // Translucent Crystalline Ice Tunnel Arches (s = 1660–1890)
  const crystalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xa5e8ff,
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.74,
    }),
  );
  for (let s = 1668; s <= 1885; s += 22) {
    const arch = new THREE.Group();
    orientOnTrack(arch, s, 0, 0);
    const torus = new THREE.Mesh(
      track(new THREE.TorusGeometry(ROAD_HALF_WIDTH + 3.0, 1.45, 7, 14, Math.PI)),
      crystalMat,
    );
    arch.add(torus);
    root.add(arch);
  }

  // Roadside Crystalline Ice Shards (instanced)
  const shardGeo = track(new THREE.ConeGeometry(2.6, 13.5, 5, 1));
  const shardPts: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];
  for (let i = 0; i < 650 && shardPts.length < 220; i++) {
    const sp = TRACK_SAMPLES[Math.floor(rand() * (TRACK_SAMPLES.length - 4))];
    if (sp.isBridge) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const dist = ROAD_HALF_WIDTH + 12.5 + rand() * 68;
    const tx = sp.pos.x + sp.right.x * side * dist;
    const tz = sp.pos.z + sp.right.z * side * dist;
    const { dist: checkDist } = getTrackDistanceToCenterline(tx, tz);
    if (checkDist < ROAD_HALF_WIDTH + 11.5) continue;
    shardPts.push({
      x: tx,
      y: getTerrainHeightAt(tx, tz) + 2.2,
      z: tz,
      sx: 1.55 + rand() * 2.2,
      sy: 0.7 + rand() * 1.4,
      sz: 1.45 + rand() * 2.1,
      rot: rand() * Math.PI * 2,
    });
  }
  const shards = new THREE.InstancedMesh(shardGeo, crystalMat, shardPts.length);
  shardPts.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set((rand() - 0.5) * 0.35, p.rot, (rand() - 0.5) * 0.35);
    dummy.scale.set(p.sx, p.sy, p.sz);
    dummy.updateMatrix();
    shards.setMatrixAt(idx, dummy.matrix);
  });
  shards.instanceMatrix.needsUpdate = true;
  shards.computeBoundingSphere();
  root.add(shards);

  root.add(buildGantry(START_S, false, textures, track, 0x38bdf8));
  root.add(buildGantry(FINISH_S, true, textures, track, 0x0284c7));

  const { boostPadMaterials, crates } = buildSharedBoostPadsAndCrates(root, textures, track, 0x38bdf8, 0xe0f2fe);

  // Track-specific Obstacles: Glacial Ice Boulders + Slick Black-Ice Patches
  const obstacles: ObstacleMeshHandle[] = [];
  const iceBoulderGeo = track(new THREE.DodecahedronGeometry(1.42, 0));
  const iceBoulderMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      map: textures.iceFrostMap,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const blackIceGeo = track(new THREE.CircleGeometry(2.75, 22));
  const blackIceMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      map: textures.iceFrostMap,
      roughness: 0.04,
      metalness: 0.38,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  getMapObstacles('ice').forEach((def) => {
    const grp = new THREE.Group();
    orientOnTrack(grp, def.s, def.baseLat, 0);

    if (def.kind === 'blackIce') {
      const sheet = new THREE.Mesh(blackIceGeo, blackIceMat);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.y = 0.06;
      grp.add(sheet);
      const border = new THREE.Mesh(
        track(new THREE.RingGeometry(2.58, 2.86, 22)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.62,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        ),
      );
      border.rotation.x = -Math.PI / 2;
      border.position.y = 0.075;
      grp.add(border);
    } else {
      const cube = new THREE.Mesh(iceBoulderGeo, iceBoulderMat);
      cube.position.y = 1.0;
      cube.scale.set(1.15, 0.95, 1.05);
      grp.add(cube);
      const baseGlow = new THREE.Mesh(
        track(new THREE.RingGeometry(1.35, 1.68, 16)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      baseGlow.rotation.x = -Math.PI / 2;
      baseGlow.position.y = 0.08;
      grp.add(baseGlow);
    }
    obstacles.push({ def, mesh: grp });
    root.add(grp);
  });

  return {
    root,
    crates,
    boostPadMaterials,
    skySunDir,
    clouds,
    obstacles,
    lighting: {
      skyBackground: '#7ab5e6',
      fogColor: '#d9eefc',
      fogDensity: 0.0004,
      hemiSky: 0xe0f2fe,
      hemiGround: 0x648eb8,
      hemiIntensity: 0.88,
      dirColor: 0xffffff,
      dirIntensity: 2.05,
      rimColor: 0x7dd3fc,
      rimIntensity: 0.82,
      envIntensity: 0.82,
      exposure: 1.06,
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

export function buildWorldByMapId(mapId: MapId, textures: ProceduralTexturePack): WorldHandles {
  switch (mapId) {
    case 'cyberpunk':
      return buildCyberpunkWorld(textures);
    case 'volcano':
      return buildVolcanoWorld(textures);
    case 'ice':
      return buildIceWorld(textures);
    case 'pinecrest':
    default:
      return buildAlpineWorld(textures);
  }
}

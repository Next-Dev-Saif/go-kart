import { createShield, createDischarge } from './combatVisuals';
import { racingModel, riderModels } from './racingAssets';
import * as THREE from 'three';
import { KART_WHEELS } from './raceTuning';
import { poseArm, type DriverArm } from './driverAnimation';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHARACTERS, getCharacter, getPaint, type CharacterDef, type KartCustomization } from './catalog';
import { buildRacerFace } from './racerFace';

export interface KartTextureMaps {
  carbonMap: THREE.Texture | null;
  tireTreadMap: THREE.Texture | null;
  suitFabricMap: THREE.Texture | null;
  brushedMetalMap: THREE.Texture | null;
  metalNormal?: THREE.Texture;
  metalRough?: THREE.Texture;
  contactShadowMap: THREE.Texture | null;
}

export interface KartRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  driverGroup: THREE.Group;
  headPivot: THREE.Group;
  driverArms: DriverArm[];
  gunnerGroup: THREE.Group;
  gunnerLegs: THREE.Group;
  gunnerHeadPivot: THREE.Group;
  gunnerArms: DriverArm[];
  gunnerWeaponMount: THREE.Group;
  wheelGroup: THREE.Group;
  wheelRadii: number[];
  steeringWheel: THREE.Object3D;
  wheelPivots: THREE.Object3D[]; // [FL, FR, RL, RR]
  wheelSpinners: THREE.Object3D[]; // all 4 spin on X
  wheelSides: number[];
  hoverThrusters: THREE.Mesh[];
  flameMeshes: THREE.Mesh[];
  shield: ReturnType<typeof createShield>;
  discharge: ReturnType<typeof createDischarge>;
  flashes: THREE.Group[];
  vulcanMesh: THREE.Group;
  ramPlowMesh: THREE.Group;
  heldWeaponMeshes: Record<
    'rocket' | 'oil' | 'shock' | 'turbo' | 'ice' | 'mine' | 'sonic' | 'repair',
    THREE.Group
  >;
  bodyMaterials: THREE.MeshPhysicalMaterial[];
  shadowDisc: THREE.Mesh;
  scarfMeshes: THREE.Object3D[];
  dispose: () => void;
}

/**
 * Generates a closed compound-curved lofted BufferGeometry from cross-section stations.
 * Each station is an array of [x, y, z] points ordered consistently around the perimeter (CCW viewed from +Z).
 * Always produces outward normals with zero negative-scale winding inversions.
 */
function buildLoftGeometry(
  stations: Array<Array<[number, number, number]>>,
  capStart = true,
  capEnd = true,
): THREE.BufferGeometry {
  const numStations = stations.length;
  const ringLen = stations[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s < numStations; s++) {
    const v = s / Math.max(1, numStations - 1);
    const ring = stations[s];
    for (let i = 0; i < ringLen; i++) {
      const [x, y, z] = ring[i];
      positions.push(x, y, z);
      uvs.push(i / ringLen, v);
    }
  }

  for (let s = 0; s < numStations - 1; s++) {
    const a0 = s * ringLen;
    const b0 = (s + 1) * ringLen;
    for (let i = 0; i < ringLen; i++) {
      const iNext = (i + 1) % ringLen;
      const p00 = a0 + i;
      const p01 = a0 + iNext;
      const p10 = b0 + i;
      const p11 = b0 + iNext;
      indices.push(p00, p01, p10);
      indices.push(p01, p11, p10);
    }
  }

  const addCap = (sIdx: number, flip: boolean) => {
    const ring = stations[sIdx];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const [x, y, z] of ring) {
      cx += x;
      cy += y;
      cz += z;
    }
    cx /= ringLen;
    cy /= ringLen;
    cz /= ringLen;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0.5);
    const base = sIdx * ringLen;
    for (let i = 0; i < ringLen; i++) {
      const iNext = (i + 1) % ringLen;
      if (flip) {
        indices.push(centerIdx, base + iNext, base + i);
      } else {
        indices.push(centerIdx, base + i, base + iNext);
      }
    }
  };

  if (capStart) addCap(0, true);
  if (capEnd) addCap(numStations - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an elliptical/superellipse ring around a given center (cx, cy, z) in CCW order viewed from +Z.
 */
function superEllipseRing(
  cx: number,
  cy: number,
  z: number,
  rx: number,
  ryTop: number,
  ryBot: number,
  segments = 24,
  power = 0.72,
): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const x = cx + Math.sign(ca) * Math.pow(Math.abs(ca), power) * rx;
    const ry = sa >= 0 ? ryTop : ryBot;
    const y = cy + Math.sign(sa) * Math.pow(Math.abs(sa), power) * ry;
    pts.push([x, y, z]);
  }
  return pts;
}

/**
 * Tapered curved tube along a CatmullRomCurve3 (ideal for horns, winglets, tapered aero ribs, ponytails).
 */
function buildTaperedTube(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  radialSegments: number,
  radiusFn: (t: number) => number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const r = Math.max(0.002, radiusFn(t));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j < radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      positions.push(
        p.x + r * (cos * N.x + sin * B.x),
        p.y + r * (cos * N.y + sin * B.y),
        p.z + r * (cos * N.z + sin * B.z),
      );
      uvs.push(j / radialSegments, t);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const jNext = (j + 1) % radialSegments;
      const a = i * radialSegments + j;
      const b = (i + 1) * radialSegments + j;
      const c = (i + 1) * radialSegments + jNext;
      const d = i * radialSegments + jNext;
      indices.push(a, d, b);
      indices.push(d, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a thin contoured racing stripe ribbon strictly hugging a sampled height/Z profile.
 */
function buildContourRibbon(
  samples: Array<{ z: number; y: number; xOffset: number; halfWidth: number }>,
  thickness = 0.012,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const n = samples.length;

  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const v = i / Math.max(1, n - 1);
    // 4 verts per station: top-left, top-right, bot-right, bot-left
    positions.push(s.xOffset - s.halfWidth, s.y + thickness, s.z);
    positions.push(s.xOffset + s.halfWidth, s.y + thickness, s.z);
    positions.push(s.xOffset + s.halfWidth, s.y - 0.004, s.z);
    positions.push(s.xOffset - s.halfWidth, s.y - 0.004, s.z);
    uvs.push(0, v, 1, v, 1, v, 0, v);
  }

  for (let i = 0; i < n - 1; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Top face
    indices.push(a + 0, b + 0, a + 1, a + 1, b + 0, b + 1);
    // Right bevel
    indices.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    // Left bevel
    indices.push(a + 3, b + 3, a + 0, a + 0, b + 3, b + 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildCharacterFigure(
  charDef: CharacterDef,
  maps: KartTextureMaps,
  shared: {
    carbonMat: THREE.Material;
    brushedSteelMat: THREE.Material;
    darkSteelMat: THREE.Material;
    sidewallRubberMat: THREE.Material;
    chromeMat: THREE.Material;
  },
  track: <T extends { dispose: () => void }>(d: T) => T,
  isPassenger: boolean,
): {
  group: THREE.Group;
  legs: THREE.Group;
  headPivot: THREE.Group;
  arms: DriverArm[];
  scarfMeshes: THREE.Object3D[];
} {
  const { carbonMat, brushedSteelMat, darkSteelMat, sidewallRubberMat, chromeMat } = shared;
  const cid = charDef.id;
  const group = new THREE.Group();

  const suitMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(charDef.suitColor),
      map: maps.suitFabricMap ?? null,
      bumpMap: maps.suitFabricMap ?? null,
      bumpScale: 0.018,
      metalness: 0.06,
      roughness: 0.76,
      sheen: 0.35,
      sheenRoughness: 0.65,
    }),
  );
  const charAccentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(charDef.accentColor),
      metalness: 0.38,
      roughness: 0.25,
      clearcoat: 0.8,
    }),
  );
  const charGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(charDef.accentColor),
      emissive: new THREE.Color(charDef.accentColor),
      emissiveIntensity: 1.05,
      metalness: 0.25,
      roughness: 0.16,
    }),
  );
  const helmetMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(charDef.helmetColor),
      metalness: 0.48,
      roughness: 0.11,
      clearcoat: 1.0,
      clearcoatRoughness: 0.035,
      reflectivity: 1.0,
    }),
  );
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(charDef.visorColor),
      emissive: new THREE.Color(charDef.visorColor),
      emissiveIntensity: 0.035,
      metalness: 0.68,
      roughness: 0.05,
      clearcoat: 1.0,
      iridescence: 0.35,
      iridescenceIOR: 1.48,
    }),
  );

  const shoulderW = cid === 'bram' || cid === 'dax' ? 1.14 : cid === 'sora' || cid === 'mila' ? 0.96 : 1.0;

  // Keep the passenger's knees in the footwell when their upper body turns to aim.
  const legs = new THREE.Group();
  legs.name = 'seatedLegs';
  group.add(legs);

  const rider = racingModel(riderModels[cid], {
    hood: helmetMat, stripe: charAccentMat, mask: sidewallRubberMat, suit: suitMat, boots: charAccentMat,
    features: charGlowMat, brows: charAccentMat,
  });
  if (rider) {
    const torso = rider.getObjectByName('suit')!;
    const boots = rider.getObjectByName('boots')!;
    group.add(torso);
    legs.add(boots);
    torso.rotation.y = boots.rotation.y = Math.PI;
    torso.scale.set(0.93 * shoulderW, 0.58, 0.61);
    torso.position.set(0, -0.055, 0.045);
    boots.scale.set(0.84, 0.82, isPassenger ? 0.62 : 1.15);
    boots.position.set(0, -0.1, 0);
  } else {
    // Horizontal sections from the seated pelvis through the waist, ribs and trapezius.
    // Each section also sets the centerline of the webbing on that part of the suit.
    const sections = [
      // height, half-width, depth center, front depth, back depth, strap offset
      [isPassenger ? 0.025 : -0.155, 0.125, 0.037, 0.085, 0.085, 0.03],
      [isPassenger ? 0.09 : -0.055, 0.188, 0.036, 0.146, 0.127, 0.03],
      [isPassenger ? 0.15 : 0.085, 0.167, 0.04, 0.142, 0.123, 0.035],
      [0.196, 0.177, 0.035, 0.142, 0.147, 0.075],
      [0.292, 0.212, 0.031, 0.156, 0.171, 0.105],
      [0.36, 0.241, 0.03, 0.142, 0.17, 0.128],
      [0.403, 0.239, 0.03, 0.12, 0.144, 0.139],
      [0.445, 0.19, 0.03, 0.094, 0.114, 0.136],
      [0.478, 0.104, 0.025, 0.083, 0.091, 0.084],
    ];
    const torsoRings = sections.map(([y, width, z, front, back]) =>
      superEllipseRing(0, -z, y, width * shoulderW, front, back, 24, 0.82),
    );
    const torso = new THREE.Mesh(track(buildLoftGeometry(torsoRings).rotateX(-Math.PI / 2)), suitMat);
    torso.castShadow = true;
    group.add(torso);

    // Wrap each belt over the shoulder. Sample the same superellipse as the fabric
    // so the inside and outside edges stay flush even on the broader characters.
    function beltRing([y, width, z, front, back, offset]: number[], rear: boolean) {
      return superEllipseRing(offset, 0, y, 0.027, 0.009, 0.009, 8, 0.5).map(
        ([x, thickness]): [number, number, number] => {
          const depth = (1 - (x / width) ** (2 / 0.82)) ** (0.82 / 2);
          const surface = z + (rear ? back : -front) * depth;
          return [x * shoulderW, y, surface + (rear ? 1 : -1) * (0.007 + thickness)];
        },
      );
    }
    const beltSections = sections.slice(2, -1);
    const strapGeo = track(buildLoftGeometry([
      ...beltSections.map(section => beltRing(section, false)),
      superEllipseRing(0.135 * shoulderW, 0.47, 0.031, 0.027 * shoulderW, 0.009, 0.009, 8, 0.5),
      ...beltSections.reverse().map(section => beltRing(section, true)),
    ]));
    const buckle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.043, 0.043, 0.027, 12)), brushedSteelMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, sections[2][0], -0.119);
    group.add(buckle);

    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.081, 0.095, 0.135, 16)), sidewallRubberMat);
    neck.position.set(0, 0.522, 0.022);
    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.098, 0.022, 8, 20)), charAccentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.48, 0.025);
    group.add(neck, collar);

    // Turn the cross sections from vertical at the hip to horizontal at the knee.
    // The raised rear seat has a shorter footwell between its cushion and the roll hoop.
    const kneeZ = isPassenger ? -0.294 : -0.354;
    const kneeY = isPassenger ? 0.165 : 0.014;
    const hipY = isPassenger ? 0.116 : -0.075;
    const ankleZ = isPassenger ? -0.298 : -0.625;
    const ankleY = isPassenger ? -0.117 : -0.135;
    const legSections = [
      // lateral offset, height, depth, width radius, thickness radius, bend angle
      [0.092, hipY, 0.08, 0.08, 0.078, 0],
      [0.106, hipY, -0.03, 0.099, 0.098, 0],
      [0.14, (hipY + kneeY) / 2, kneeZ * 0.55, 0.085, 0.092, 0],
      [0.158, kneeY, kneeZ + 0.06, 0.072, 0.072, 0],
      [0.16, kneeY - 0.018, kneeZ, 0.069, 0.07, isPassenger ? 0.8 : 0.34],
      [0.155, kneeY - 0.086, kneeZ * 0.65 + ankleZ * 0.35, 0.065, 0.07, isPassenger ? 1.57 : 0.48],
      [0.134, ankleY, ankleZ, 0.046, 0.048, isPassenger ? 1.57 : 0.48],
    ];
    const trouserGeo = track(buildLoftGeometry(legSections.map(([x, y, z, width, radius, angle]) =>
      superEllipseRing(x, 0, z, width, radius, radius, 12, 0.9).map(
        ([px, r]): [number, number, number] => [px, y - r * Math.cos(angle), z + r * Math.sin(angle)],
      ),
    )));
    const bootGeo = track(buildLoftGeometry([
      superEllipseRing(0.134, ankleY, ankleZ - 0.123, 0.042, 0.022, 0.024, 12),
      superEllipseRing(0.134, ankleY, ankleZ - 0.08, 0.057, 0.036, 0.049, 12),
      superEllipseRing(0.134, ankleY, ankleZ, 0.058, 0.064, 0.053, 12),
      superEllipseRing(0.134, ankleY, ankleZ + 0.046, 0.044, 0.04, 0.042, 12),
    ]));
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(strapGeo, carbonMat);
      const trouser = new THREE.Mesh(trouserGeo, suitMat);
      const boot = new THREE.Mesh(bootGeo, sidewallRubberMat);
      strap.scale.x = trouser.scale.x = boot.scale.x = side;
      group.add(strap);
      legs.add(trouser, boot);
    }
  }

  const arms: DriverArm[] = [];
  // Sleeves run from proximal (-0.5) to distal (+0.5) along local Y.
  const sleeve = (profile: [number, number][]) => track(new THREE.LatheGeometry(
    profile.map(([radius, y]) => new THREE.Vector2(radius * shoulderW, y)), 12,
  ));
  const upperGeo = sleeve([
    [0.056, -0.5], [0.079, -0.36], [0.074, -0.12], [0.065, 0.18],
    [0.055, 0.37], [0.057, 0.45], [0.048, 0.5],
  ]);
  const lowerGeo = sleeve([
    [0.05, -0.5], [0.061, -0.36], [0.064, -0.23], [0.054, 0],
    [0.04, 0.28], [0.039, 0.5],
  ]);
  const cuffGeo = sleeve([[0.044, 0.23], [0.048, 0.25], [0.047, 0.34], [0.04, 0.36]]);
  const roundGeo = track(new THREE.SphereGeometry(1, 12, 8));
  // One hinged mesh for the four fingers so the wave can open a clenched glove.
  const fingersGeo = track(mergeGeometries([0.052, 0.058, 0.055, 0.043].map((length, index) =>
    new THREE.SphereGeometry(1, 8, 6)
      .scale(0.014, length * 0.62, 0.016)
      .translate((index - 1.5) * 0.023, length * 0.38, 0),
  )));
  for (const sign of [-1, 1]) {
    const shoulder = new THREE.Vector3(sign * 0.25 * shoulderW, 0.37, 0.03);
    const deltoid = new THREE.Mesh(roundGeo, charAccentMat);
    deltoid.position.copy(shoulder);
    deltoid.scale.set(0.083 * shoulderW, 0.085, 0.089);
    const upper = new THREE.Mesh(upperGeo, suitMat);
    const lower = new THREE.Mesh(lowerGeo, suitMat);
    upper.castShadow = lower.castShadow = true;
    lower.add(new THREE.Mesh(cuffGeo, charAccentMat));
    const elbow = new THREE.Mesh(roundGeo, suitMat);
    elbow.scale.setScalar(0.057 * shoulderW);
    const glove = new THREE.Group();
    const palm = new THREE.Mesh(roundGeo, sidewallRubberMat);
    palm.scale.set(0.051, 0.055, 0.043);
    const thumb = new THREE.Mesh(roundGeo, sidewallRubberMat);
    thumb.scale.set(0.022, 0.037, 0.021);
    thumb.position.set(-sign * 0.04, 0.007, -0.024);
    thumb.rotation.x = -0.56;
    const fingers = new THREE.Mesh(fingersGeo, sidewallRubberMat);
    fingers.scale.x = sign;
    fingers.position.set(0, 0.032, -0.022);
    glove.add(palm, fingers, thumb);
    group.add(deltoid, upper, lower, elbow, glove);
    const arm = { shoulder, upper, lower, elbow, glove, fingers, side: sign };
    const grip = isPassenger
      ? new THREE.Vector3(sign * 0.27, 0.14, -0.20)
      : new THREE.Vector3(sign * 0.138, 0.16, -0.35);
    poseArm(arm, grip);
    arms.push(arm);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.68, 0.02);
  headPivot.scale.setScalar(0.8);
  group.add(headPivot);

  if (rider) {
    // Rotate the hood and face around their center while leaving the boots planted.
    headPivot.position.set(0, 0.6, 0.018);
    headPivot.scale.setScalar(1);
    rider.rotation.y = Math.PI;
    rider.scale.setScalar(0.63);
    rider.position.set(0, -0.38, 0);
    headPivot.add(rider);
    return { group, legs, headPivot, arms, scarfMeshes: [] };
  }

  const openFace = cid === 'niko' || cid === 'mila';
  const helmPts = [
    new THREE.Vector2(0.01, -0.185),
    new THREE.Vector2(0.185, -0.175),
    new THREE.Vector2(0.228, -0.09),
    new THREE.Vector2(0.242, 0.02),
    new THREE.Vector2(0.226, 0.135),
    new THREE.Vector2(0.155, 0.22),
    new THREE.Vector2(0.06, 0.25),
    new THREE.Vector2(0.001, 0.255),
  ];
  // Keep the back and sides continuous. Fill the front above the brow and
  // below the nose separately so the face is visible through the actual shell.
  const aperture = openFace ? Math.PI / 3 : THREE.MathUtils.degToRad(50);
  const shellArc = 2 * (Math.PI - aperture);
  const windowProfile = [
    new THREE.Vector2(0.233, -0.062),
    helmPts[3],
    new THREE.Vector2(0.234, 0.078),
  ];
  const chin = [...helmPts.slice(0, 3), windowProfile[0]];
  const crown = [windowProfile[2], ...helmPts.slice(4)];
  const panels = [
    new THREE.LatheGeometry(helmPts, openFace ? 24 : 26, -shellArc / 2, shellArc),
    new THREE.LatheGeometry(openFace ? helmPts.slice(4) : crown, openFace ? 12 : 10, Math.PI - aperture, aperture * 2),
  ];
  if (!openFace) panels.push(new THREE.LatheGeometry(chin, 10, Math.PI - aperture, aperture * 2));
  const shell = mergeGeometries(panels);
  panels.forEach(panel => panel.dispose());
  const helmet = new THREE.Mesh(track(shell), helmetMat);
  helmet.scale.set(0.96, openFace ? 0.98 : 1.0, 1.08);
  helmet.castShadow = true;
  headPivot.add(helmet);

  const gasket = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.194, 0.018, 10, 28, openFace ? shellArc : Math.PI * 2).rotateZ(aperture - Math.PI / 2)),
    sidewallRubberMat,
  );
  gasket.rotation.x = Math.PI / 2;
  gasket.scale.set(1, 1.06, 1);
  gasket.position.set(0, -0.17, 0);
  headPivot.add(gasket);

  const rearSpoiler = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.03, 0.19, 8, 12)).rotateZ(Math.PI / 2), carbonMat);
  rearSpoiler.position.set(0, -0.08, 0.24);
  headPivot.add(rearSpoiler);

  const roundEyes = ['mila', 'kira', 'sora', 'tessa'].includes(cid);
  const face = new THREE.Mesh(
    track(buildRacerFace(roundEyes, new THREE.Color(charDef.skinTone), !openFace)),
    track(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 })),
  );
  face.name = 'racerFace';
  face.castShadow = true;
  headPivot.add(face);

  if (openFace) {
    // Continuous padded lining follows both cheek guards and the helmet opening.
    const rimPath = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.149, -0.164, -0.095),
      new THREE.Vector3(-0.18, -0.087, -0.12),
      new THREE.Vector3(-0.189, 0.02, -0.129),
      new THREE.Vector3(-0.179, 0.117, -0.123),
      new THREE.Vector3(-0.106, 0.116, -0.21),
      new THREE.Vector3(0, 0.114, -0.243),
      new THREE.Vector3(0.106, 0.116, -0.21),
      new THREE.Vector3(0.179, 0.117, -0.123),
      new THREE.Vector3(0.189, 0.02, -0.129),
      new THREE.Vector3(0.18, -0.087, -0.12),
      new THREE.Vector3(0.149, -0.164, -0.095),
    ]);
    headPivot.add(new THREE.Mesh(track(new THREE.TubeGeometry(rimPath, 32, 0.032, 8)), sidewallRubberMat));
  } else {
    const chinVent = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.026, 0.10, 8, 12)).rotateZ(Math.PI / 2),
      darkSteelMat,
    );
    chinVent.position.set(0, -0.115, -0.22);
    headPivot.add(chinVent);
    const chinGrille = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.022, 0.025)), brushedSteelMat);
    chinGrille.position.set(0, -0.115, -0.244);
    headPivot.add(chinGrille);
    // A lightly tinted shield follows the shell, outside the opaque eye band.
    visorMat.transparent = true;
    visorMat.opacity = 0.24;
    visorMat.depthWrite = false;
    const visor = new THREE.Mesh(
      track(new THREE.LatheGeometry(windowProfile, 20, Math.PI - aperture, aperture * 2)),
      visorMat,
    );
    visor.scale.set(1.01, 1, 1.14);
    headPivot.add(visor);
    const rim: THREE.Vector3[] = [];
    for (const edge of [windowProfile[0], windowProfile[2]]) {
      const direction = edge.y < 0 ? 1 : -1;
      for (let i = -5; i <= 5; i++) {
        const angle = direction * aperture * i / 5;
        rim.push(new THREE.Vector3(edge.x * Math.sin(angle), edge.y, -edge.x * 1.11 * Math.cos(angle)));
      }
      rim.push(new THREE.Vector3(direction * 0.182, 0.01, -0.171));
    }
    const visorSeal = new THREE.Mesh(
      track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 48, 0.014, 6, true)),
      sidewallRubberMat,
    );
    headPivot.add(visorSeal);
  }

  for (const sign of [-1, 1]) {
    const pivotBolt = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 16)).rotateZ(Math.PI / 2),
      brushedSteelMat,
    );
    pivotBolt.position.set(sign * 0.23, 0.025, 0.02);
    headPivot.add(pivotBolt);
    const screw = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.022, 0.022, 0.044, 8)).rotateZ(Math.PI / 2),
      chromeMat,
    );
    screw.position.set(sign * 0.232, 0.025, 0.02);
    headPivot.add(screw);
  }

  const scarfMeshes: THREE.Object3D[] = [];
  // Shorten trailing fabric in the front seat to clear the roll hoop and rear rider.
  const trail = (depth: number) => isPassenger ? depth : 0.25 + (depth - 0.25) * 0.36;
  if (cid === 'kira') {
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.235, -0.05),
      new THREE.Vector3(0, 0.275, 0.14),
      new THREE.Vector3(0, 0.21, 0.34),
    ]);
    headPivot.add(
      new THREE.Mesh(track(buildTaperedTube(crestCurve, 14, 10, (t) => 0.032 * (1 - 0.62 * t))), charGlowMat),
    );
    for (const sign of [-1, 1]) {
      const wingCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.21, 0.09, 0.06),
        new THREE.Vector3(sign * 0.245, 0.12, 0.20),
        new THREE.Vector3(sign * 0.22, 0.14, 0.32),
      ]);
      const winglet = new THREE.Mesh(
        track(buildTaperedTube(wingCurve, 10, 8, (t) => 0.024 * (1 - 0.72 * t))),
        charAccentMat,
      );
      headPivot.add(winglet);
      scarfMeshes.push(winglet);
      const shoulderFin = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.022, 0.16, 6, 10)), carbonMat);
      shoulderFin.position.set(sign * 0.29, 0.42, 0.12);
      shoulderFin.rotation.z = sign * -0.45;
      shoulderFin.rotation.x = -0.35;
      group.add(shoulderFin);
    }
  } else if (cid === 'bram') {
    const furMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xdbe3ec,
        map: maps.suitFabricMap ?? null,
        roughness: 0.96,
        metalness: 0,
      }),
    );
    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.056, 14, 28)), furMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.17, 0);
    headPivot.add(collar);
    const gBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.242, 0.022, 8, 28)), sidewallRubberMat);
    gBand.rotation.x = Math.PI / 2;
    gBand.scale.set(0.96, 1.08, 1);
    gBand.position.set(0, 0.103, 0);
    headPivot.add(gBand);
    const peak = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.028, 0.24, 6, 12)).rotateZ(Math.PI / 2),
      charAccentMat,
    );
    peak.scale.set(1.0, 0.75, 1.85);
    peak.position.set(0, 0.16, -0.175);
    peak.rotation.x = 0.24;
    headPivot.add(peak);
    const pack = new THREE.Mesh(track(new THREE.BoxGeometry(0.30, 0.32, 0.13)), carbonMat);
    pack.position.set(0, 0.27, 0.23);
    group.add(pack);
    for (const sign of [-1, 1]) {
      const tank = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.058, 0.26, 8, 14)), brushedSteelMat);
      tank.position.set(sign * 0.10, 0.28, 0.31);
      group.add(tank);
    }
  } else if (cid === 'niko') {
    const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.026, 10, 28)), darkSteelMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.96, 1.08, 1);
    band.position.set(0, 0.09, 0);
    headPivot.add(band);
    for (const sign of [-1, 1]) {
      const rim = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.072, 0.072, 0.048, 22)).rotateX(Math.PI / 2),
        chromeMat,
      );
      rim.position.set(sign * 0.092, 0.132, -0.246);
      headPivot.add(rim);
      const lens = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.056, 0.056, 0.054, 22)).rotateX(Math.PI / 2),
        visorMat,
      );
      lens.position.set(sign * 0.092, 0.132, -0.254);
      headPivot.add(lens);
      const shoulderTab = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.02, 0.14, 6, 8)).rotateZ(Math.PI / 2), brushedSteelMat);
      shoulderTab.position.set(sign * 0.30, 0.44, 0.04);
      group.add(shoulderTab);
    }
    const scarfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.04, -0.14, 0.22),
      new THREE.Vector3(0.08, -0.12, trail(0.48)),
      new THREE.Vector3(0.05, -0.16, trail(0.72)),
    ]);
    const scarf = new THREE.Mesh(track(buildTaperedTube(scarfCurve, 12, 8, (t) => 0.055 * (1 - 0.5 * t))), charAccentMat);
    headPivot.add(scarf);
    scarfMeshes.push(scarf);
  } else if (cid === 'sora') {
    for (const sign of [-1, 1]) {
      const ear = new THREE.Mesh(track(new THREE.ConeGeometry(0.068, 0.28, 12)), carbonMat);
      ear.position.set(sign * 0.145, 0.27, 0.03);
      ear.rotation.z = sign * -0.22;
      ear.rotation.x = -0.24;
      headPivot.add(ear);
      const innerEar = new THREE.Mesh(track(new THREE.ConeGeometry(0.028, 0.16, 10)), charGlowMat);
      innerEar.position.set(sign * 0.145, 0.26, -0.005);
      innerEar.rotation.z = sign * -0.22;
      innerEar.rotation.x = -0.24;
      headPivot.add(innerEar);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.11, -0.13, 0.20),
        new THREE.Vector3(sign * 0.13, -0.11, trail(0.44)),
        new THREE.Vector3(sign * 0.12, -0.14, trail(0.66)),
      ]);
      const tail = new THREE.Mesh(track(buildTaperedTube(tailCurve, 10, 8, (t) => 0.028 * (1 - 0.6 * t))), carbonMat);
      headPivot.add(tail);
      scarfMeshes.push(tail);
    }
    for (let i = 0; i < 4; i++) {
      const node = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.022, 0.045, 6, 8)).rotateZ(Math.PI / 2), charGlowMat);
      node.position.set(0, 0.14 + i * 0.085, [0.153, 0.18, 0.20, 0.18][i]);
      group.add(node);
    }
  } else if (cid === 'tessa') {
    for (const sign of [-1, 1]) {
      const rodCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.13, 0.2, 0.04),
        new THREE.Vector3(sign * 0.20, 0.34, 0.03),
        new THREE.Vector3(sign * 0.24, 0.45, 0.01),
      ]);
      headPivot.add(new THREE.Mesh(track(buildTaperedTube(rodCurve, 10, 8, (t) => 0.02 * (1 - 0.45 * t))), chromeMat));
      const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.052, 16, 16)), charGlowMat);
      orb.position.set(sign * 0.24, 0.46, 0.01);
      headPivot.add(orb);
      const boltFin = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.022, 0.14, 6, 8)), charGlowMat);
      boltFin.position.set(sign * 0.245, 0.09, 0.09);
      boltFin.rotation.x = 0.45;
      headPivot.add(boltFin);
    }
    const coilBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.30, 0.14)), carbonMat);
    coilBase.position.set(0, 0.26, 0.22);
    group.add(coilBase);
    const coilRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.105, 0.022, 12, 24)), charGlowMat);
    coilRing.position.set(0, 0.28, 0.31);
    group.add(coilRing);
  } else if (cid === 'dax') {
    const hornMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xd99b26, metalness: 0.88, roughness: 0.18, clearcoat: 0.8 }),
    );
    for (const sign of [-1, 1]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.15, 0.16, 0.04),
        new THREE.Vector3(sign * 0.28, 0.24, -0.02),
        new THREE.Vector3(sign * 0.32, 0.37, -0.10),
      ]);
      headPivot.add(
        new THREE.Mesh(track(buildTaperedTube(hornCurve, 14, 10, (t) => 0.044 * (1 - 0.82 * t))), hornMat),
      );
      const fuel = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.062, 0.26, 8, 14)), charGlowMat);
      fuel.position.set(sign * 0.12, 0.28, 0.214);
      fuel.rotation.x = 0.18;
      group.add(fuel);
    }
    const mask = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.072, 0.095, 0.09, 16)).rotateX(Math.PI / 2),
      brushedSteelMat,
    );
    mask.position.set(0, -0.105, -0.24);
    headPivot.add(mask);
  } else if (cid === 'mila') {
    const brim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.24, 0.275, 0.055, 20, 1, true, -0.78, 1.56)),
      charAccentMat,
    );
    brim.rotation.y = Math.PI;
    brim.rotation.x = 0.22;
    brim.position.set(0, 0.155, -0.04);
    headPivot.add(brim);
    const knot = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 14, 12)), charAccentMat);
    knot.position.set(0, 0.08, 0.255);
    headPivot.add(knot);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.06, 0.27),
      new THREE.Vector3(0, 0.01, trail(0.50)),
      new THREE.Vector3(0, -0.08, trail(0.72)),
    ]);
    const ponytail = new THREE.Mesh(
      track(buildTaperedTube(tailCurve, 14, 12, (t) => 0.056 * (1 - 0.68 * t))),
      charGlowMat,
    );
    headPivot.add(ponytail);
    scarfMeshes.push(ponytail);
  } else {
    const crystalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x99f6e4,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.72,
        roughness: 0.05,
        metalness: 0.18,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.92,
      }),
    );
    const crownSpike = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.105, 0)), crystalMat);
    crownSpike.scale.set(0.55, 1.8, 0.55);
    crownSpike.position.set(0, 0.31, 0.04);
    crownSpike.rotation.x = -0.3;
    headPivot.add(crownSpike);
    for (const sign of [-1, 1]) {
      const sideSpike = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.08, 0)), crystalMat);
      sideSpike.scale.set(0.5, 1.6, 0.5);
      sideSpike.position.set(sign * 0.15, 0.25, 0.07);
      sideSpike.rotation.z = sign * -0.45;
      sideSpike.rotation.x = -0.28;
      headPivot.add(sideSpike);
      const capeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.10, -0.14, 0.20),
        new THREE.Vector3(sign * 0.12, -0.12, trail(0.45)),
        new THREE.Vector3(sign * 0.10, -0.16, trail(0.68)),
      ]);
      const cape = new THREE.Mesh(track(buildTaperedTube(capeCurve, 10, 8, (t) => 0.045 * (1 - 0.55 * t))), charAccentMat);
      headPivot.add(cape);
      scarfMeshes.push(cape);
    }
    const cryoCore = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 16)).rotateZ(Math.PI / 2),
      crystalMat,
    );
    cryoCore.position.set(0, 0.28, 0.23);
    group.add(cryoCore);
  }

  return { group, legs, headPivot, arms, scarfMeshes };
}

export function buildKartRig(
  customization: KartCustomization,
  texturesOrCarbon: KartTextureMaps | THREE.Texture | null,
  legacyContactShadow?: THREE.Texture | null,
): KartRig {
  const maps: KartTextureMaps =
    texturesOrCarbon && 'carbonMap' in texturesOrCarbon
      ? texturesOrCarbon
      : {
          carbonMap: texturesOrCarbon as THREE.Texture | null,
          tireTreadMap: null,
          suitFabricMap: null,
          brushedMetalMap: null,
          contactShadowMap: legacyContactShadow ?? null,
        };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const wheelGroup = new THREE.Group();
  root.add(wheelGroup);

  const paint = getPaint(customization.paintId);
  const charDef = getCharacter(customization.characterId);
  const cid = customization.characterId;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // --- Realistic Automotive & Motorsport PBR Materials ---
  const paintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paint.hex),
      metalness: paint.metalness,
      roughness: Math.max(0.24, paint.roughness),
      clearcoat: 1.0,
      clearcoatRoughness: 0.16,
      reflectivity: 1.0,
    }),
  );

  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paint.secondaryHex),
      metalness: 0.56,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.98,
    }),
  );

  const carbonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: maps.carbonMap ? 0xdfe4ea : 0x1a1f26,
      map: maps.carbonMap ?? null,
      bumpMap: maps.carbonMap ?? null,
      bumpScale: 0.015,
      metalness: 0.25,
      roughness: 0.34,
      clearcoat: 0.78,
      clearcoatRoughness: 0.1,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: maps.tireTreadMap ? 0x7a8088 : 0x15181c,
      map: maps.tireTreadMap ?? null,
      bumpMap: maps.tireTreadMap ?? null,
      bumpScale: 0.028,
      metalness: 0.02,
      roughness: 0.92,
    }),
  );

  const sidewallRubberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x171a1f,
      metalness: 0.03,
      roughness: 0.86,
    }),
  );

  const metalRimColor =
    customization.wheelStyle === 'goldwire'
      ? 0xd6a43a
      : customization.wheelStyle === 'aero'
        ? 0x353e4a
        : 0xd9e2ec;
  const rimMat = track(
    new THREE.MeshPhysicalMaterial({
      color: metalRimColor,
      map: maps.brushedMetalMap ?? null,
      normalMap: maps.metalNormal ?? null,
      roughnessMap: maps.metalRough ?? null,
      metalness: 0.92,
      roughness: 0.18,
      clearcoat: 0.6,
      clearcoatRoughness: 0.08,
    }),
  );

  const brushedSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbac4d0,
      map: maps.brushedMetalMap ?? null,
      normalMap: maps.metalNormal ?? null,
      roughnessMap: maps.metalRough ?? null,
      metalness: 0.88,
      roughness: 0.25,
    }),
  );

  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262d37,
      map: maps.brushedMetalMap ?? null,
      normalMap: maps.metalNormal ?? null,
      roughnessMap: maps.metalRough ?? null,
      metalness: 0.78,
      roughness: 0.36,
    }),
  );

  const grilleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x101318,
      metalness: 0.4,
      roughness: 0.62,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      metalness: 0.96,
      roughness: 0.08,
    }),
  );

  const caliperMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      metalness: 0.35,
      roughness: 0.22,
      clearcoat: 0.88,
    }),
  );

  const brakeDiscMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      map: maps.brushedMetalMap ?? null,
      normalMap: maps.metalNormal ?? null,
      roughnessMap: maps.metalRough ?? null,
      metalness: 0.9,
      roughness: 0.3,
    }),
  );

  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181b20,
      map: maps.suitFabricMap ?? null,
      bumpMap: maps.suitFabricMap ?? null,
      bumpScale: 0.018,
      metalness: 0.03,
      roughness: 0.9,
    }),
  );

  const glassTintMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.15,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.56,
    }),
  );

  const heatBlueMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x5da9fa,
      metalness: 0.94,
      roughness: 0.15,
      clearcoat: 0.9,
      iridescence: 0.85,
    }),
  );

  const bodyMaterials: THREE.MeshPhysicalMaterial[] = [paintMat, accentMat];

  // Ground Contact Shadow Disc
  const shadowGeo = track(new THREE.PlaneGeometry(2.7, 3.65));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: maps.contactShadowMap ?? null,
      color: 0x000000,
      transparent: true,
      opacity: maps.contactShadowMap ? 0.88 : 0.38,
      depthWrite: false,
    }),
  );
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // =========================================================================
  // 1. Carbon Undertray Floor, Curved Front Wing & Sculpted Venturi Diffuser
  // =========================================================================
  const trim = customization.trimStyle;
  const chassis = racingModel('chassis', {
    shell: paintMat, frame: darkSteelMat, lamps: chromeMat,
    nose: trim === 'carbon' ? carbonMat : trim === 'stripe' ? accentMat : paintMat,
    tips: trim === 'chevron' ? accentMat : carbonMat,
    pods: trim === 'clean' ? paintMat : accentMat,
  });
  if (chassis) {
    chassis.rotation.y = Math.PI;
    chassis.scale.set(1.98, 1.38, 2.18);
    chassis.position.set(0, 0.015, -0.02);
    bodyGroup.add(chassis);
    const light = track(new THREE.MeshStandardMaterial({
      color: 0xff4133, emissive: 0xe0170a, emissiveIntensity: 1.6,
    }));
    const lens = track(new THREE.BoxGeometry(0.34, 0.048, 0.052));
    const rearLight = new THREE.Mesh(lens, light);
    rearLight.position.set(0, 0.425, 1.22);
    bodyGroup.add(rearLight);
  } else {
    const floorShape = new THREE.Shape();
    floorShape.moveTo(-0.5, -1.24);
    floorShape.lineTo(0.5, -1.24);
    floorShape.quadraticCurveTo(0.84, -0.78, 0.86, -0.25);
    floorShape.lineTo(0.86, 0.82);
    floorShape.quadraticCurveTo(0.82, 1.24, 0.56, 1.32);
    floorShape.lineTo(-0.56, 1.32);
    floorShape.quadraticCurveTo(-0.82, 1.24, -0.86, 0.82);
    floorShape.lineTo(-0.86, -0.25);
    floorShape.quadraticCurveTo(-0.84, -0.78, -0.5, -1.24);
    const floorGeo = track(
      new THREE.ExtrudeGeometry(floorShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.024,
        bevelSegments: 3,
        curveSegments: 20,
      }),
    );
    floorGeo.rotateX(Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, carbonMat);
    floorMesh.position.set(0, 0.23, 0.02);
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    bodyGroup.add(floorMesh);

    // Sculpted Dual-Element Curved Front Wing + Aero Endplates
    const wingShape = new THREE.Shape();
    wingShape.moveTo(-0.8, 0.0);
    wingShape.quadraticCurveTo(0, -0.22, 0.8, 0.0);
    wingShape.lineTo(0.83, 0.22);
    wingShape.quadraticCurveTo(0, 0.02, -0.83, 0.22);
    wingShape.closePath();
    const fWingGeo = track(
      new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.032,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 3,
        curveSegments: 20,
      }),
    );
    fWingGeo.rotateX(Math.PI / 2);
    const frontWing = new THREE.Mesh(fWingGeo, carbonMat);
    frontWing.position.set(0, 0.22, -1.36);
    bodyGroup.add(frontWing);

    // Upper front wing flap element
    const flapShape = new THREE.Shape();
    flapShape.moveTo(-0.76, 0.02);
    flapShape.quadraticCurveTo(0, -0.14, 0.76, 0.02);
    flapShape.lineTo(0.76, 0.14);
    flapShape.quadraticCurveTo(0, 0.0, -0.76, 0.14);
    flapShape.closePath();
    const flapGeo = track(
      new THREE.ExtrudeGeometry(flapShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
        curveSegments: 16,
      }),
    );
    flapGeo.rotateX(Math.PI / 2);
    const frontFlap = new THREE.Mesh(flapGeo, paintMat);
    frontFlap.position.set(0, 0.265, -1.26);
    frontFlap.rotation.x = -0.22;
    bodyGroup.add(frontFlap);

    for (const sign of [-1, 1]) {
      const endShape = new THREE.Shape();
      endShape.moveTo(0, 0);
      endShape.lineTo(0.44, 0);
      endShape.lineTo(0.39, 0.2);
      endShape.quadraticCurveTo(0.14, 0.25, 0, 0.1);
      endShape.closePath();
      const endGeo = track(
        new THREE.ExtrudeGeometry(endShape, {
          depth: 0.024,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 2,
        }),
      );
      endGeo.rotateY(Math.PI / 2);
      const endplate = new THREE.Mesh(endGeo, paintMat);
      endplate.position.set(sign * 0.82 - 0.012, 0.17, -1.03);
      bodyGroup.add(endplate);
    }

    // Rear Venturi Diffuser Enclosure & Vertical Strakes
    const diffHousing = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.06, 0.18, 0.26)),
      carbonMat,
    );
    diffHousing.position.set(0, 0.26, 1.38);
    diffHousing.rotation.x = 0.28;
    bodyGroup.add(diffHousing);
    const diffStrakeGeo = track(new THREE.BoxGeometry(0.028, 0.22, 0.34));
    for (const dx of [-0.42, -0.21, 0, 0.21, 0.42]) {
      const fin = new THREE.Mesh(diffStrakeGeo, carbonMat);
      fin.position.set(dx, 0.24, 1.38);
      fin.rotation.x = 0.24;
      bodyGroup.add(fin);
    }

    // =========================================================================
    // 2. Compound-Curved Lofted F1 Nose Cone & Tapered Monocoque Tub (NO boxes!)
    // =========================================================================
    const noseMat = customization.trimStyle === 'carbon' ? carbonMat : paintMat;
    // Ordered front (-1.42) -> cockpit lip (-0.28)
    const noseStations = [
      superEllipseRing(0, 0.30, -1.42, 0.12, 0.07, 0.06, 28, 0.85),
      superEllipseRing(0, 0.33, -1.30, 0.23, 0.12, 0.09, 28, 0.78),
      superEllipseRing(0, 0.38, -1.08, 0.34, 0.18, 0.14, 28, 0.72),
      superEllipseRing(0, 0.42, -0.82, 0.42, 0.22, 0.18, 28, 0.68),
      superEllipseRing(0, 0.44, -0.54, 0.47, 0.25, 0.20, 28, 0.66),
      superEllipseRing(0, 0.45, -0.26, 0.49, 0.26, 0.21, 28, 0.64),
    ];
    const noseLoftGeo = track(buildLoftGeometry(noseStations, true, true));
    const noseMesh = new THREE.Mesh(noseLoftGeo, noseMat);
    noseMesh.castShadow = true;
    noseMesh.receiveShadow = true;
    bodyGroup.add(noseMesh);

    // Flush front nose intake duct & metallic tow ring
    const noseIntake = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 20)).rotateX(Math.PI / 2),
      grilleMat,
    );
    noseIntake.scale.set(1.45, 0.52, 1);
    noseIntake.position.set(0, 0.33, -1.39);
    bodyGroup.add(noseIntake);

    // Cockpit side monocoque walls (smooth curved tubs framing driver seat)
    for (const sign of [-1, 1]) {
      const wallPts = [
        superEllipseRing(sign * 0.41, 0.43, -0.32, 0.10, 0.20, 0.20, 18, 0.7),
        superEllipseRing(sign * 0.41, 0.45, 0.04, 0.10, 0.22, 0.21, 18, 0.7),
        superEllipseRing(sign * 0.40, 0.48, 0.38, 0.11, 0.26, 0.22, 18, 0.7),
      ];
      const wallGeo = track(buildLoftGeometry(wallPts, true, true));
      const wallMesh = new THREE.Mesh(wallGeo, paintMat);
      wallMesh.castShadow = true;
      bodyGroup.add(wallMesh);
    }

    // Compound-Curved Contour Livery Stripes (hugging exact lofted nose surface!)
    if (customization.trimStyle === 'stripe') {
      const samples = [
        { z: -1.34, y: 0.425, xOffset: 0, halfWidth: 0.055 },
        { z: -1.10, y: 0.555, xOffset: 0, halfWidth: 0.08 },
        { z: -0.82, y: 0.635, xOffset: 0, halfWidth: 0.095 },
        { z: -0.54, y: 0.688, xOffset: 0, halfWidth: 0.10 },
        { z: -0.30, y: 0.706, xOffset: 0, halfWidth: 0.095 },
      ];
      const stripeMesh = new THREE.Mesh(track(buildContourRibbon(samples, 0.012)), accentMat);
      bodyGroup.add(stripeMesh);
    } else if (customization.trimStyle === 'chevron') {
      for (const sign of [-1, 1]) {
        const samples = [
          { z: -1.18, y: 0.515, xOffset: sign * 0.06, halfWidth: 0.042 },
          { z: -0.94, y: 0.605, xOffset: sign * 0.16, halfWidth: 0.05 },
          { z: -0.68, y: 0.662, xOffset: sign * 0.26, halfWidth: 0.052 },
          { z: -0.44, y: 0.692, xOffset: sign * 0.30, halfWidth: 0.048 },
        ];
        bodyGroup.add(new THREE.Mesh(track(buildContourRibbon(samples, 0.012)), accentMat));
      }
    }

    // =========================================================================
    // 3. Symmetric Compound-Curved Sidepods (ZERO negative-scale winding bugs!)
    // =========================================================================
    for (const sign of [-1, 1]) {
      // Stations strictly ordered front (-0.58) -> rear (+0.84) with outward normals on BOTH sides!
      const podStations = [
        superEllipseRing(sign * 0.66, 0.41, -0.56, 0.19, 0.15, 0.16, 22, 0.65),
        superEllipseRing(sign * 0.70, 0.43, -0.28, 0.22, 0.18, 0.18, 22, 0.64),
        superEllipseRing(sign * 0.70, 0.43, 0.08, 0.22, 0.18, 0.18, 22, 0.64),
        superEllipseRing(sign * 0.64, 0.42, 0.44, 0.18, 0.16, 0.17, 22, 0.68),
        superEllipseRing(sign * 0.54, 0.40, 0.76, 0.13, 0.12, 0.14, 22, 0.74),
      ];
      const podGeo = track(buildLoftGeometry(podStations, true, true));
      const podMesh = new THREE.Mesh(podGeo, paintMat);
      podMesh.castShadow = true;
      podMesh.receiveShadow = true;
      bodyGroup.add(podMesh);

      // Flush recessed radiator scoop + horizontal titanium louvers cleanly inside front face
      const duct = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.21, 0.05)), grilleMat);
      duct.position.set(sign * 0.66, 0.41, -0.565);
      bodyGroup.add(duct);
      const scoopLip = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.025, 0.09)), carbonMat);
      scoopLip.position.set(sign * 0.66, 0.525, -0.56);
      bodyGroup.add(scoopLip);
      for (let l = 0; l < 3; l++) {
        const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 0.016, 0.04)), brushedSteelMat);
        slat.position.set(sign * 0.66, 0.355 + l * 0.055, -0.585);
        bodyGroup.add(slat);
      }

      // Flush contour accent pinstripe along sidepod shoulder (no thick hovering plank!)
      if (customization.trimStyle !== 'clean') {
        const sideSamples = [
          { z: -0.44, y: 0.578, xOffset: sign * 0.67, halfWidth: 0.055 },
          { z: -0.22, y: 0.608, xOffset: sign * 0.70, halfWidth: 0.065 },
          { z: 0.10, y: 0.608, xOffset: sign * 0.70, halfWidth: 0.065 },
          { z: 0.42, y: 0.58, xOffset: sign * 0.64, halfWidth: 0.052 },
          { z: 0.68, y: 0.532, xOffset: sign * 0.56, halfWidth: 0.036 },
        ];
        bodyGroup.add(new THREE.Mesh(track(buildContourRibbon(sideSamples, 0.011)), accentMat));
      }

      // Carbon sidepod splitter fin along lower outer edge
      const bargeFin = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.12, 0.88)), carbonMat);
      bargeFin.position.set(sign * 0.88, 0.28, -0.02);
      bodyGroup.add(bargeFin);

      // Sleek Teardrop F1 Aero Mirror Pod on curved stalk
      const stalkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.47, 0.61, -0.28),
        new THREE.Vector3(sign * 0.58, 0.71, -0.30),
        new THREE.Vector3(sign * 0.64, 0.74, -0.29),
      ]);
      bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(stalkCurve, 8, 0.013, 8, false)), carbonMat));
      const mirrorPod = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 16, 12)), paintMat);
      mirrorPod.scale.set(1.25, 0.58, 0.92);
      mirrorPod.position.set(sign * 0.66, 0.74, -0.29);
      mirrorPod.rotation.y = sign * -0.18;
      bodyGroup.add(mirrorPod);
      const mirrorGlass = new THREE.Mesh(track(new THREE.CircleGeometry(0.042, 14)), chromeMat);
      mirrorGlass.scale.set(1.2, 0.65, 1);
      mirrorGlass.position.set(sign * 0.66, 0.74, -0.23);
      mirrorGlass.rotation.y = sign * -0.18;
      bodyGroup.add(mirrorGlass);
    }

    // =========================================================================
    // 4. Sculpted Tandem Rear Cockpit Tub, Twin Stabilizer Fins & Engine Cowl
    // =========================================================================
    const cowlStations = [
      superEllipseRing(0, 0.47, 0.40, 0.48, 0.21, 0.24, 28, 0.66),
      superEllipseRing(0, 0.43, 0.62, 0.46, 0.14, 0.22, 28, 0.68),
      superEllipseRing(0, 0.43, 0.94, 0.43, 0.15, 0.22, 28, 0.70),
      superEllipseRing(0, 0.50, 1.16, 0.34, 0.22, 0.24, 28, 0.74),
      superEllipseRing(0, 0.47, 1.34, 0.24, 0.16, 0.20, 28, 0.80),
      superEllipseRing(0, 0.44, 1.46, 0.16, 0.11, 0.15, 28, 0.86),
    ];
    const cowlLoftGeo = track(buildLoftGeometry(cowlStations, true, true));
    const cowlMesh = new THREE.Mesh(cowlLoftGeo, paintMat);
    cowlMesh.castShadow = true;
    cowlMesh.receiveShadow = true;
    bodyGroup.add(cowlMesh);

    // Accent racing stripe continuing down the rear engine spine behind the gunner
    if (customization.trimStyle === 'stripe') {
      const rearSamples = [
        { z: 1.08, y: 0.715, xOffset: 0, halfWidth: 0.068 },
        { z: 1.22, y: 0.71, xOffset: 0, halfWidth: 0.056 },
        { z: 1.38, y: 0.615, xOffset: 0, halfWidth: 0.042 },
      ];
      bodyGroup.add(new THREE.Mesh(track(buildContourRibbon(rearSamples, 0.01)), accentMat));
    }

    // Twin Carbon Rear Shoulder Aero Fins clear behind the gunner seat
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.38, 0);
    finShape.quadraticCurveTo(0.30, 0.22, 0.04, 0.26);
    finShape.lineTo(0, 0.24);
    finShape.closePath();
    const finGeo = track(
      new THREE.ExtrudeGeometry(finShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      }),
    );
    finGeo.rotateY(-Math.PI / 2);
    finGeo.translate(0.01, 0, 0);
    for (const sign of [-1, 1]) {
      const shoulderFin = new THREE.Mesh(finGeo, carbonMat);
      shoulderFin.position.set(sign * 0.20, 0.62, 1.06);
      shoulderFin.rotation.z = sign * -0.16;
      bodyGroup.add(shoulderFin);
    }

    // Rear Intake Airbox & Machined Valve Covers cleanly mounted behind gunner headrest
    const airbox = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.085, 0.115, 0.26, 18)).rotateX(Math.PI / 2),
      carbonMat,
    );
    airbox.scale.set(1.05, 0.72, 1);
    airbox.position.set(0, 0.69, 1.20);
    bodyGroup.add(airbox);
    const airboxLip = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.082, 0.013, 10, 22)),
      chromeMat,
    );
    airboxLip.scale.set(1.05, 0.72, 1);
    airboxLip.position.set(0, 0.69, 1.07);
    bodyGroup.add(airboxLip);

    for (const sign of [-1, 1]) {
      const camCover = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.085, 0.28)), brushedSteelMat);
      camCover.position.set(sign * 0.25, 0.66, 1.20);
      camCover.rotation.z = sign * -0.42;
      bodyGroup.add(camCover);
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.125, 0.016, 0.022)), darkSteelMat);
        rib.position.set(sign * 0.25, 0.695, 1.10 + i * 0.065);
        rib.rotation.z = sign * -0.42;
        bodyGroup.add(rib);
      }
    }

    // Visible Rear FIA Center Rain / Brake Light + Twin Tail LEDs
    const brakeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xff1e1e,
        emissive: 0xef4444,
        emissiveIntensity: 2.2,
        roughness: 0.15,
      }),
    );
    const fiaFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.12, 0.08)), darkSteelMat);
    fiaFrame.position.set(0, 0.43, 1.47);
    bodyGroup.add(fiaFrame);
    const fiaLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.08, 0.03)), brakeMat);
    fiaLed.position.set(0, 0.43, 1.515);
    bodyGroup.add(fiaLed);
    for (const sign of [-1, 1]) {
      const tailLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.032, 0.028)), brakeMat);
      tailLed.position.set(sign * 0.23, 0.43, 1.39);
      tailLed.rotation.y = sign * 0.36;
      bodyGroup.add(tailLed);
    }
  }

  // =========================================================================
  // 5. Tubular Double-Wishbone Suspension A-Arms, Uprights & Roll Hoop
  // =========================================================================
  for (const sign of [-1, 1]) {
    const makeArm = (p0: THREE.Vector3, p1: THREE.Vector3, r = 0.022) => {
      const curve = new THREE.CatmullRomCurve3([p0, p1]);
      bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 4, r, 8, false)), brushedSteelMat));
    };
    // Front double-wishbones cleanly entering nose cone & wheel knuckle
    makeArm(new THREE.Vector3(sign * 0.34, 0.34, -0.72), new THREE.Vector3(sign * 0.88, 0.32, -0.88), 0.021);
    makeArm(new THREE.Vector3(sign * 0.30, 0.34, -1.04), new THREE.Vector3(sign * 0.88, 0.32, -0.88), 0.021);
    makeArm(new THREE.Vector3(sign * 0.34, 0.46, -0.84), new THREE.Vector3(sign * 0.86, 0.36, -0.88), 0.017);
    // Front upright pushrod damper
    makeArm(new THREE.Vector3(sign * 0.42, 0.54, -0.88), new THREE.Vector3(sign * 0.82, 0.33, -0.88), 0.014);
    // Rear suspension links
    makeArm(new THREE.Vector3(sign * 0.36, 0.36, 0.66), new THREE.Vector3(sign * 0.90, 0.38, 0.86), 0.024);
    makeArm(new THREE.Vector3(sign * 0.30, 0.36, 1.04), new THREE.Vector3(sign * 0.90, 0.38, 0.86), 0.024);
    makeArm(new THREE.Vector3(sign * 0.34, 0.52, 0.86), new THREE.Vector3(sign * 0.88, 0.42, 0.86), 0.018);
  }

  // Tubular Roll Hoop behind driver head
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.64, 0.42),
    new THREE.Vector3(-0.26, 1.06, 0.48),
    new THREE.Vector3(0, 1.21, 0.51),
    new THREE.Vector3(0.26, 1.06, 0.48),
    new THREE.Vector3(0.34, 0.64, 0.42),
  ]);
  if (!chassis) bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(hoopCurve, 24, 0.034, 10, false)), brushedSteelMat));

  // =========================================================================
  // 6. Recessed Sculpted LED Projector Headlights (NO boxy cubes!)
  // =========================================================================
  const headMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: 0xffe49e,
      emissiveIntensity: 2.1,
      roughness: 0.08,
    }),
  );
  for (const sign of [-1, 1]) {
    const pod = new THREE.Mesh(track(new THREE.SphereGeometry(0.088, 16, 12)), darkSteelMat);
    pod.scale.set(1.25, 0.52, 1.15);
    if (chassis) pod.position.set(sign * 0.33, 0.41, -1.66);
    else pod.position.set(sign * 0.275, 0.455, -1.06);
    pod.rotation.y = sign * -0.36;
    pod.rotation.x = 0.24;
    bodyGroup.add(pod);
    const lens = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 14, 10)), headMat);
    lens.scale.set(1.22, 0.44, 0.78);
    if (chassis) lens.position.set(sign * 0.34, 0.42, -1.72);
    else lens.position.set(sign * 0.285, 0.46, -1.12);
    lens.rotation.y = sign * -0.36;
    lens.rotation.x = 0.24;
    bodyGroup.add(lens);
  }

  // =========================================================================
  // 7. Quilted Bucket Seat, Sleek Low-Profile Windscreen Cowl & F1 Wheel
  // =========================================================================
  const seatBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.56, 0.09)), seatMat);
  seatBack.position.set(0, 0.56, 0.36);
  seatBack.rotation.x = -0.24;
  bodyGroup.add(seatBack);

  const seatBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.11, 0.5)), seatMat);
  seatBase.position.set(0, 0.33, 0.10);
  bodyGroup.add(seatBase);

  for (const sign of [-1, 1]) {
    const bolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.048, 0.34, 8, 12)), accentMat);
    bolster.rotation.x = Math.PI / 2;
    bolster.position.set(sign * 0.29, 0.48, 0.16);
    bodyGroup.add(bolster);
  }

  // Sculpted Tandem Rear Gunner Racing Bucket Seat (shell + cushion + headrest + bolsters + rails)
  const bucketShellShape = new THREE.Shape();
  bucketShellShape.moveTo(0.56, 0.54);
  bucketShellShape.lineTo(0.55, 0.61);
  bucketShellShape.quadraticCurveTo(0.75, 0.58, 0.94, 0.61);
  bucketShellShape.quadraticCurveTo(0.99, 0.74, 1.02, 0.93);
  bucketShellShape.lineTo(1.04, 1.09);
  bucketShellShape.quadraticCurveTo(1.08, 1.12, 1.11, 1.03);
  bucketShellShape.lineTo(1.07, 0.67);
  bucketShellShape.quadraticCurveTo(1.03, 0.54, 0.91, 0.53);
  bucketShellShape.closePath();
  const bucketShellGeo = track(
    new THREE.ExtrudeGeometry(bucketShellShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.016,
      bevelSegments: 3,
      curveSegments: 16,
    }),
  );
  bucketShellGeo.rotateY(-Math.PI / 2);
  bucketShellGeo.translate(0.23, 0, 0);
  const gunnerShell = new THREE.Mesh(bucketShellGeo, carbonMat);
  gunnerShell.castShadow = true;
  gunnerShell.receiveShadow = true;
  bodyGroup.add(gunnerShell);

  const cushionPanShape = new THREE.Shape();
  cushionPanShape.moveTo(0.57, 0.59);
  cushionPanShape.quadraticCurveTo(0.75, 0.58, 0.93, 0.60);
  cushionPanShape.lineTo(0.98, 0.95);
  cushionPanShape.lineTo(0.93, 0.96);
  cushionPanShape.quadraticCurveTo(0.89, 0.67, 0.76, 0.625);
  cushionPanShape.lineTo(0.57, 0.63);
  cushionPanShape.closePath();
  const cushionGeo = track(
    new THREE.ExtrudeGeometry(cushionPanShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 3,
      curveSegments: 14,
    }),
  );
  cushionGeo.rotateY(-Math.PI / 2);
  cushionGeo.translate(0.18, 0, 0);
  bodyGroup.add(new THREE.Mesh(cushionGeo, seatMat));

  const headrestShape = new THREE.Shape();
  headrestShape.moveTo(0.95, 0.95);
  headrestShape.lineTo(1.01, 0.95);
  headrestShape.lineTo(1.04, 1.08);
  headrestShape.quadraticCurveTo(0.99, 1.11, 0.96, 1.06);
  headrestShape.closePath();
  const headrestGeo = track(
    new THREE.ExtrudeGeometry(headrestShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    }),
  );
  headrestGeo.rotateY(-Math.PI / 2);
  headrestGeo.translate(0.12, 0, 0);
  bodyGroup.add(new THREE.Mesh(headrestGeo, accentMat));

  for (const sign of [-1, 1]) {
    // Winged thigh + rib bolsters cradling the gunner inside the tandem shell
    const thighBolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.048, 0.28, 8, 12)), accentMat);
    thighBolster.rotation.x = Math.PI / 2 - 0.10;
    thighBolster.position.set(sign * 0.225, 0.655, 0.75);
    bodyGroup.add(thighBolster);

    const ribBolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.044, 0.26, 8, 12)), accentMat);
    ribBolster.rotation.x = 0.20;
    ribBolster.rotation.z = sign * -0.14;
    ribBolster.position.set(sign * 0.215, 0.83, 0.94);
    bodyGroup.add(ribBolster);

    // Painted tandem cockpit collar trim wrapping the deck rim
    const collarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.28, 0.57, 0.54),
      new THREE.Vector3(sign * 0.29, 0.62, 0.78),
      new THREE.Vector3(sign * 0.24, 0.68, 1.04),
    ]);
    bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(collarCurve, 12, 0.028, 10, false)), paintMat));

    // Ergonomic steel gunner grab handle aligned directly with gunner grip pose
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.25, 0.58, 0.52),
      new THREE.Vector3(sign * 0.23, 0.74, 0.61),
      new THREE.Vector3(sign * 0.24, 0.60, 0.74),
    ]);
    bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(railCurve, 12, 0.019, 8, false)), brushedSteelMat));
  }

  // Sleek low-profile tapered curved windscreen cowl (replaces giant charcoal brick!)
  const cowlCurveStations = [
    superEllipseRing(0, 0.62, -0.46, 0.24, 0.08, 0.06, 20, 0.75),
    superEllipseRing(0, 0.67, -0.34, 0.27, 0.095, 0.065, 20, 0.75),
    superEllipseRing(0, 0.68, -0.24, 0.26, 0.06, 0.055, 20, 0.75),
  ];
  bodyGroup.add(new THREE.Mesh(track(buildLoftGeometry(cowlCurveStations, true, true)), carbonMat));

  // Curved smoked aero windscreen lip
  const screenGeo = track(
    new THREE.CylinderGeometry(0.255, 0.285, 0.11, 20, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
  );
  const screen = new THREE.Mesh(screenGeo, glassTintMat);
  screen.rotation.y = Math.PI;
  screen.rotation.x = 0.45;
  screen.position.set(0, 0.76, -0.28);
  bodyGroup.add(screen);

  // D-shaped Carbon Steering Wheel w/ Integrated Telemetry LCD & Shift LEDs
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.72, -0.21);
  steeringWheel.rotation.x = -0.38;
  const wheelRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.142, 0.022, 12, 24)), sidewallRubberMat);
  steeringWheel.add(wheelRim);
  const hubPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.19, 0.105, 0.024)), carbonMat);
  steeringWheel.add(hubPlate);
  const lcdScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.12, 0.052)),
    track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
  );
  lcdScreen.position.set(0, -0.006, 0.015);
  steeringWheel.add(lcdScreen);
  for (let i = 0; i < 5; i++) {
    const ledColor = i < 2 ? 0x22c55e : i < 4 ? 0xfacc15 : 0xef4444;
    const led = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.014, 0.012, 0.008)),
      new THREE.MeshBasicMaterial({ color: ledColor }),
    );
    led.position.set((i - 2) * 0.022, 0.036, 0.015);
    steeringWheel.add(led);
  }
  bodyGroup.add(steeringWheel);

  // =========================================================================
  // 8. Customizable Aerodynamic Rear Spoilers (smooth rounded endplates!)
  // =========================================================================
  if (customization.spoilerStyle === 'gt') {
    const drop = chassis ? 0.18 : 0;
    for (const sign of [-1, 1]) {
      const mountCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.28, 0.60, 1.06),
        new THREE.Vector3(sign * 0.30, 0.94 - drop * 0.5, 1.18),
        new THREE.Vector3(sign * 0.30, 1.16 - drop, 1.30),
      ]);
      bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(mountCurve, 12, 0.024, 8, false)), brushedSteelMat));
    }
    const wingAirfoil = new THREE.Shape();
    wingAirfoil.moveTo(-0.18, 0);
    wingAirfoil.quadraticCurveTo(0, 0.075, 0.18, 0.032);
    wingAirfoil.lineTo(0.18, 0.006);
    wingAirfoil.quadraticCurveTo(0, -0.014, -0.18, -0.014);
    wingAirfoil.closePath();
    const wingGeo = track(
      new THREE.ExtrudeGeometry(wingAirfoil, {
        depth: 1.66,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
      }),
    );
    wingGeo.rotateY(Math.PI / 2);
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(-0.83, 1.15 - drop, 1.29);
    wing.rotation.x = 0.16;
    wing.castShadow = true;
    bodyGroup.add(wing);

    // Sculpted GT3 curved endplates (no sharp rectangular boxes!)
    const epShape = new THREE.Shape();
    epShape.moveTo(-0.22, -0.12);
    epShape.lineTo(0.18, -0.14);
    epShape.quadraticCurveTo(0.24, -0.04, 0.22, 0.11);
    epShape.lineTo(-0.14, 0.13);
    epShape.quadraticCurveTo(-0.24, 0.06, -0.22, -0.12);
    epShape.closePath();
    const epGeo = track(
      new THREE.ExtrudeGeometry(epShape, {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.007,
        bevelSize: 0.007,
        bevelSegments: 2,
      }),
    );
    epGeo.rotateY(Math.PI / 2);
    for (const sign of [-1, 1]) {
      const ep = new THREE.Mesh(epGeo, paintMat);
      ep.position.set(sign * 0.84 - 0.013, 1.13 - drop, 1.29);
      bodyGroup.add(ep);
    }
  } else if (customization.spoilerStyle === 'twin') {
    for (const sign of [-1, 1]) {
      const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.54, 0.52)), paintMat);
      fin.position.set(sign * 0.42, 0.92, 1.20);
      fin.rotation.z = sign * -0.14;
      bodyGroup.add(fin);
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.042, 0.32)), accentMat);
      blade.position.set(sign * 0.52, 1.14, 1.24);
      blade.rotation.x = 0.14;
      bodyGroup.add(blade);
    }
  } else if (customization.spoilerStyle === 'ducktail') {
    const tail = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 0.22, 0.10)), paintMat);
    tail.position.set(0, 0.72, 1.32);
    tail.rotation.x = -0.45;
    tail.castShadow = true;
    bodyGroup.add(tail);
    const lip = new THREE.Mesh(track(new THREE.BoxGeometry(1.08, 0.044, 0.075)), accentMat);
    lip.position.set(0, 0.82, 1.38);
    bodyGroup.add(lip);
  } else {
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.42, 0.60, 1.02),
      new THREE.Vector3(-0.34, 1.14, 1.08),
      new THREE.Vector3(0, 1.22, 1.08),
      new THREE.Vector3(0.34, 1.14, 1.08),
      new THREE.Vector3(0.42, 0.60, 1.02),
    ]);
    bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(barCurve, 20, 0.034, 10, false)), chromeMat));
    for (const dx of [-0.2, 0, 0.2]) {
      const lamp = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.072, 0.07, 14)), headMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(dx, 1.26, 1.07);
      bodyGroup.add(lamp);
    }
  }

  // =========================================================================
  // 9. Recessed Curved Heat-Blued Titanium Exhausts + Inner Dark Bore + Flames
  // =========================================================================
  const flameMeshes: THREE.Mesh[] = [];
  const flameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffa800,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const addExhaust = (x: number, y: number, z: number, r = 0.064, len = 0.48, isCenter = false) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * (isCenter ? 1 : 0.65), y - 0.04, z - 0.42),
      new THREE.Vector3(x, y - 0.01, z - 0.14),
      new THREE.Vector3(x, y, z + 0.14),
    ]);
    bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 12, r * 0.88, 12, false)), brushedSteelMat));
    const tip = new THREE.Mesh(
      track(new THREE.CylinderGeometry(r, r * 0.92, len * 0.34, 18)).rotateX(Math.PI / 2),
      heatBlueMat,
    );
    tip.position.set(x, y, z + 0.16);
    bodyGroup.add(tip);
    // Dark inner exhaust bore for realism
    const bore = new THREE.Mesh(
      track(new THREE.CircleGeometry(r * 0.78, 16)),
      grilleMat,
    );
    bore.position.set(x, y, z + 0.16 + len * 0.172);
    bodyGroup.add(bore);

    const flame = new THREE.Mesh(track(new THREE.ConeGeometry(r * 1.4, 0.95, 12)), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(x, y, z + 0.70);
    flame.visible = false;
    bodyGroup.add(flame);
    flameMeshes.push(flame);
  };

  if (customization.exhaustStyle === 'twin') {
    addExhaust(-0.23, 0.56, 1.32, 0.068, 0.42);
    addExhaust(0.23, 0.56, 1.32, 0.068, 0.42);
  } else if (customization.exhaustStyle === 'quad') {
    for (const x of [-0.33, -0.16, 0.16, 0.33]) addExhaust(x, 0.54, 1.30, 0.048, 0.38);
  } else if (customization.exhaustStyle === 'sidepipe') {
    addExhaust(-0.88, 0.34, 0.64, 0.062, 0.52);
    addExhaust(0.88, 0.34, 0.64, 0.062, 0.52);
  } else {
    addExhaust(0, 0.58, 1.34, 0.115, 0.44, true);
  }

  // =========================================================================
  // 10. Realistic Rounded-Shoulder Lathe Tires + Tread + Brake Discs & Calipers
  // =========================================================================
  const wheelPivots: THREE.Object3D[] = [];
  const wheelSpinners: THREE.Object3D[] = [];
  const wheelSides: number[] = [];
  const hoverThrusters: THREE.Mesh[] = [];
  const wheelSpecs = KART_WHEELS;
  const wheelRadii: number[] = [];
  const offroadScale = customization.wheelStyle === 'offroad' ? 1.07 : 1.0;

  const hoverMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const hoverConeGeo = track(new THREE.ConeGeometry(0.24, 0.72, 12, 1, true).rotateX(Math.PI));

  wheelSpecs.forEach((ws) => {
    const pivot = new THREE.Group();
    pivot.position.set(ws.x, ws.r * offroadScale, ws.z);
    wheelGroup.add(pivot);
    wheelPivots.push(pivot);
    wheelSides.push(ws.side);

    const thruster = new THREE.Mesh(hoverConeGeo, hoverMat);
    thruster.position.set(ws.x + ws.side * 0.04, ws.r * 0.42 - 0.34, ws.z);
    thruster.visible = false;
    wheelGroup.add(thruster);
    hoverThrusters.push(thruster);

    // Fixed brake caliper tucked nicely inside wheel hub
    const caliper = new THREE.Mesh(track(new THREE.BoxGeometry(0.095, 0.17, 0.15)), caliperMat);
    caliper.position.set(ws.side * -0.05, ws.r * 0.34, ws.r * 0.16);
    pivot.add(caliper);

    const spinner = new THREE.Group();
    pivot.add(spinner);
    wheelSpinners.push(spinner);

    const rad = ws.r * offroadScale;
    wheelRadii.push(rad);

    // Visible stub axles connect the wheel carriers to the chassis.
    const axle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 8)).rotateZ(Math.PI / 2), darkSteelMat);
    axle.position.x = -ws.side * 0.13;
    pivot.add(axle);
    const width = ws.w * (customization.wheelStyle === 'aero' ? 1.08 : 1.0);
    const halfW = width * 0.5;

    const wheel = customization.wheelStyle === 'rally' && racingModel('wheel', {
      rubber: sidewallRubberMat, hub: rimMat, rim: accentMat,
    });
    if (wheel) {
      // The source wheel's origin is on the inboard face, its axis is X.
      wheel.rotation.y = ws.side > 0 ? Math.PI : 0;
      wheel.position.x = -ws.side * halfW;
      wheel.scale.set(width / 0.20977734, rad / 0.20977734, rad / 0.20977734);
      spinner.add(wheel);
      return;
    }

    // Rounded-shoulder motorsport tire lathe profile (darker sidewall rubber!)
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(rad * 0.58, -halfW),
      new THREE.Vector2(rad * 0.78, -halfW * 1.03),
      new THREE.Vector2(rad * 0.95, -halfW * 0.88),
      new THREE.Vector2(rad, -halfW * 0.72),
      new THREE.Vector2(rad, halfW * 0.72),
      new THREE.Vector2(rad * 0.95, halfW * 0.88),
      new THREE.Vector2(rad * 0.78, halfW * 1.03),
      new THREE.Vector2(rad * 0.58, halfW),
    ];
    const tireGeo = track(new THREE.LatheGeometry(profile, 32));
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, sidewallRubberMat);
    tire.castShadow = true;
    spinner.add(tire);

    // Outer tread contact band cylinder wrapped with photorealistic tire tread JPG
    const treadGeo = track(new THREE.CylinderGeometry(rad + 0.004, rad + 0.004, width * 0.72, 32, 1, true));
    treadGeo.rotateZ(Math.PI / 2);
    spinner.add(new THREE.Mesh(treadGeo, tireMat));

    // Metallic rim barrel (open-ended so spokes, brake disc & red caliper show cleanly!) + outer lip ring
    const barrelGeo = track(new THREE.CylinderGeometry(rad * 0.6, rad * 0.6, width * 0.88, 28, 1, true));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrelMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x202630,
        metalness: 0.75,
        roughness: 0.36,
        side: THREE.DoubleSide,
      }),
    );
    spinner.add(new THREE.Mesh(barrelGeo, barrelMat));

    const lipGeo = track(new THREE.TorusGeometry(rad * 0.605, 0.024, 10, 28));
    lipGeo.rotateY(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = ws.side * halfW * 0.86;
    spinner.add(lip);

    // Perforated steel brake disc visible inside wheel
    const discGeo = track(new THREE.CylinderGeometry(rad * 0.45, rad * 0.45, 0.036, 22));
    discGeo.rotateZ(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, brakeDiscMat);
    disc.position.x = ws.side * halfW * 0.34;
    spinner.add(disc);

    // Sculpted multi-spoke alloy rim
    const spokeCount = customization.wheelStyle === 'aero' ? 6 : customization.wheelStyle === 'goldwire' ? 8 : 5;
    const spGeo = track(new THREE.BoxGeometry(0.038, rad * 1.16, 0.044));
    for (let s = 0; s < spokeCount; s++) {
      const sp = new THREE.Mesh(spGeo, customization.wheelStyle === 'aero' ? accentMat : rimMat);
      sp.position.x = ws.side * halfW * 0.76;
      sp.rotation.x = (s / spokeCount) * Math.PI;
      spinner.add(sp);
    }

    // Center-lock wheel nut
    const hub = new THREE.Mesh(
      track(new THREE.CylinderGeometry(rad * 0.145, rad * 0.175, 0.08, 12)).rotateZ(Math.PI / 2),
      chromeMat,
    );
    hub.position.x = ws.side * halfW * 0.85;
    spinner.add(hub);
  });

  // =========================================================================
  // A continuous live rear axle joins the hubs, with bearing collars at the frame.
  const rearAxle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.038, 1.92, 12)).rotateZ(Math.PI / 2), brushedSteelMat);
  rearAxle.position.set(0, wheelRadii[2], KART_WHEELS[2].z);
  wheelGroup.add(rearAxle);
  const collarGeo = track(new THREE.CylinderGeometry(0.079, 0.079, 0.095, 12)).rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const collar = new THREE.Mesh(collarGeo, darkSteelMat);
    collar.position.copy(rearAxle.position);
    collar.position.x = side * 0.61;
    wheelGroup.add(collar);
  }

  // 11. Realistic Sculpted 3D Tandem Drivers (Main Pilot + Rear Weapon Gunner)
  const sharedCharMats = {
    carbonMat,
    brushedSteelMat,
    darkSteelMat,
    sidewallRubberMat,
    chromeMat,
  };
  const driverFig = buildCharacterFigure(charDef, maps, sharedCharMats, track, false);
  const driverGroup = driverFig.group;
  driverGroup.position.set(0, 0.56, 0.14);
  bodyGroup.add(driverGroup);
  const headPivot = driverFig.headPivot;
  const driverArms = driverFig.arms;

  // Paired Rear Gunner Character responsible for holding, aiming & throwing weapons
  const partnerIdx = (CHARACTERS.findIndex((c) => c.id === charDef.id) + 3) % CHARACTERS.length;
  const partnerDef = CHARACTERS[partnerIdx];
  const gunnerFig = buildCharacterFigure(partnerDef, maps, sharedCharMats, track, true);
  const gunnerGroup = gunnerFig.group;
  gunnerGroup.scale.setScalar(0.84);
  gunnerGroup.position.set(0, 0.62, 0.78);
  bodyGroup.add(gunnerGroup);
  const gunnerHeadPivot = gunnerFig.headPivot;
  const gunnerArms = gunnerFig.arms;

  const gunnerWeaponMount = new THREE.Group();
  gunnerWeaponMount.position.set(0.28, 0.52, -0.05);
  gunnerGroup.add(gunnerWeaponMount);

  const scarfMeshes: THREE.Object3D[] = [...driverFig.scarfMeshes, ...gunnerFig.scarfMeshes];

  // =========================================================================
  // 12. Upgraded Ability VFX Meshes (hidden until active)
  // =========================================================================
  const shield = createShield(track);
  const discharge = createDischarge(track);
  root.add(shield.mesh, discharge.mesh);

  // Pop-out Twin Hood Vulcan Gatling Barrels (Death Race Ability: kira)
  const vulcanMesh = new THREE.Group();
  const gunMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.88, roughness: 0.25 }),
  );
  const flashes: THREE.Group[] = [];
  const flashCore = track(new THREE.MeshBasicMaterial({ color: 0xfff6c0 }));
  const flashHalo = track(new THREE.MeshBasicMaterial({
    color: 0xff7816, transparent: true, opacity: 0.64, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const jet = track(new THREE.ConeGeometry(0.12, 0.8, 7).rotateX(-Math.PI / 2).translate(0, 0, -0.4));
  for (const side of [-0.36, 0.36]) {
    const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.065, 0.92, 8)), gunMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side, 0.56, -1.32);
    vulcanMesh.add(barrel);
    const brake = new THREE.Mesh(track(new THREE.CylinderGeometry(.083, .083, .18, 12)), brushedSteelMat);
    brake.rotation.x = Math.PI / 2;
    brake.position.set(side, .56, -1.76);
    const flash = new THREE.Group();
    flash.position.set(side, .56, -1.85);
    const core = new THREE.Mesh(jet, flashCore);
    core.scale.set(.61, .61, .75);
    flash.add(core, new THREE.Mesh(jet, flashHalo));
    for (let j = 0; j < 5; j++) {
      const jetlet = new THREE.Mesh(jet, flashHalo);
      jetlet.scale.set(.42, .42, .48);
      jetlet.rotation.set(.68, 0, j * Math.PI * .4, 'ZXY');
      flash.add(jetlet);
    }
    flashes.push(flash);
    vulcanMesh.add(brake, flash);
  }
  vulcanMesh.visible = false;
  bodyGroup.add(vulcanMesh);

  // Heavy Spiked Steel Dreadnought Wedge Plow (Death Race Ability: bram)
  const ramPlowMesh = new THREE.Group();
  const plowSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.86,
      roughness: 0.24,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
    }),
  );
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.36, 0.14)), plowSteelMat);
    wing.position.set(side * 0.42, 0.28, -2.02);
    wing.rotation.y = side * -0.52;
    ramPlowMesh.add(wing);
    const spike = new THREE.Mesh(track(new THREE.ConeGeometry(0.075, 0.34, 6)), plowSteelMat);
    spike.rotation.x = -Math.PI / 2;
    spike.position.set(side * 0.68, 0.26, -2.18);
    ramPlowMesh.add(spike);
  }
  const centerSpike = new THREE.Mesh(track(new THREE.ConeGeometry(0.11, 0.44, 6)), plowSteelMat);
  centerSpike.rotation.x = -Math.PI / 2;
  centerSpike.position.set(0, 0.28, -2.35);
  ramPlowMesh.add(centerSpike);
  ramPlowMesh.visible = false;
  bodyGroup.add(ramPlowMesh);

  // =========================================================================
  // 13. Realistic High-Detail 3D Held Weapon Props
  // =========================================================================
  const makeRocketProp = () => {
    const g = new THREE.Group();
    const bodyPts = [
      new THREE.Vector2(0.01, -0.58),
      new THREE.Vector2(0.09, -0.46),
      new THREE.Vector2(0.155, -0.26),
      new THREE.Vector2(0.16, 0.34),
      new THREE.Vector2(0.135, 0.44),
      new THREE.Vector2(0.175, 0.5),
      new THREE.Vector2(0.01, 0.5),
    ];
    const bodyGeo = track(new THREE.LatheGeometry(bodyPts, 24)).rotateX(Math.PI / 2);
    g.add(new THREE.Mesh(bodyGeo, brushedSteelMat));
    const warheadBand = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.166, 0.166, 0.24, 24)).rotateX(Math.PI / 2),
      caliperMat,
    );
    warheadBand.position.z = -0.18;
    g.add(warheadBand);
    const seeker = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.068, 14, 12)),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    seeker.position.z = -0.56;
    g.add(seeker);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.22, 0.24)), carbonMat);
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      fin.position.set(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.36);
      fin.rotation.z = a - Math.PI / 2;
      g.add(fin);
    }
    return g;
  };

  const makeOilProp = () => {
    const g = new THREE.Group();
    const drumPts = [
      new THREE.Vector2(0.01, -0.28),
      new THREE.Vector2(0.22, -0.28),
      new THREE.Vector2(0.235, -0.25),
      new THREE.Vector2(0.22, -0.11),
      new THREE.Vector2(0.242, -0.09),
      new THREE.Vector2(0.22, -0.07),
      new THREE.Vector2(0.22, 0.07),
      new THREE.Vector2(0.242, 0.09),
      new THREE.Vector2(0.22, 0.11),
      new THREE.Vector2(0.235, 0.25),
      new THREE.Vector2(0.22, 0.28),
      new THREE.Vector2(0.01, 0.28),
    ];
    const drumMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x581c87,
        map: maps.brushedMetalMap ?? null,
        normalMap: maps.metalNormal ?? null,
        roughnessMap: maps.metalRough ?? null,
        metalness: 0.65,
        roughness: 0.28,
        clearcoat: 0.7,
      }),
    );
    g.add(new THREE.Mesh(track(new THREE.LatheGeometry(drumPts, 24)), drumMat));
    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12)), chromeMat);
    cap.position.set(0.09, 0.29, 0.05);
    g.add(cap);
    return g;
  };

  const makeShockProp = () => {
    const g = new THREE.Group();
    // Portable capacitor with insulated end caps, steel cage and exposed terminals.
    const charge = track(new THREE.MeshStandardMaterial({
      color: 0x4197c4, emissive: 0x38bdf8, emissiveIntensity: 1.25, roughness: .24,
    }));
    const cell = track(new THREE.CylinderGeometry(.16, .16, .43, 12));
    g.add(new THREE.Mesh(cell, charge));
    const cap = track(new THREE.CylinderGeometry(.215, .215, .09, 8));
    const contact = track(new THREE.CylinderGeometry(.027, .043, .115, 8));
    for (const sign of [-1, 1]) {
      const end = new THREE.Mesh(cap, darkSteelMat);
      end.position.y = sign * .225;
      const pin = new THREE.Mesh(contact, chromeMat);
      pin.position.set(sign * .09, .31, 0);
      g.add(end, pin);
    }
    const brace = track(new THREE.BoxGeometry(.092, .38, .032));
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      const rail = new THREE.Mesh(brace, brushedSteelMat);
      rail.position.set(.178 * Math.sin(a), 0, .178 * Math.cos(a));
      rail.rotation.y = a;
      g.add(rail);
    }
    return g;
  };

  const makeTurboProp = () => {
    const g = new THREE.Group();
    const tankMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        metalness: 0.78,
        roughness: 0.16,
        clearcoat: 1.0,
      }),
    );
    for (const dx of [-0.15, 0.15]) {
      const bottle = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.1, 0.36, 10, 18)), tankMat);
      bottle.position.x = dx;
      bottle.rotation.x = 0.2;
      g.add(bottle);
      const valve = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 12)), chromeMat);
      valve.position.set(dx, 0.29, 0.05);
      g.add(valve);
    }
    const hose = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.15, 0.31, 0.05),
      new THREE.Vector3(0, 0.36, 0.02),
      new THREE.Vector3(0.15, 0.31, 0.05),
    ]);
    g.add(new THREE.Mesh(track(new THREE.TubeGeometry(hose, 10, 0.02, 8, false)), darkSteelMat));
    return g;
  };

  const makeIceProp = () => {
    const g = new THREE.Group();
    const cMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75,
        roughness: 0.05,
        metalness: 0.18,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.9,
      }),
    );
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.32, 0.12, 18)), brushedSteelMat);
    base.position.y = -0.22;
    g.add(base);
    const main = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.26, 0)), cMat);
    main.scale.set(0.68, 1.55, 0.68);
    g.add(main);
    for (const [ox, oz, rz] of [
      [0.18, 0.08, -0.35],
      [-0.17, -0.06, 0.38],
    ]) {
      const shard = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.16, 0)), cMat);
      shard.scale.set(0.6, 1.4, 0.6);
      shard.position.set(ox, -0.06, oz);
      shard.rotation.z = rz;
      g.add(shard);
    }
    return g;
  };

  const makeMineProp = () => {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 20)), carbonMat);
    g.add(shell);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const claw = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.1, 0.14)), brushedSteelMat);
      claw.position.set(Math.cos(a) * 0.33, 0.04, Math.sin(a) * 0.33);
      claw.rotation.y = -a + Math.PI / 2;
      g.add(claw);
    }
    const core = new THREE.Mesh(
      track(new THREE.CylinderGeometry(.11, .15, .055, 8)),
      track(new THREE.MeshBasicMaterial({ color: 0xfb7185 })),
    );
    core.position.y = 0.09;
    g.add(core);
    return g;
  };

  const makeSonicProp = () => {
    const g = new THREE.Group();
    const bellPts = [
      new THREE.Vector2(0.06, -0.32),
      new THREE.Vector2(0.09, -0.14),
      new THREE.Vector2(0.14, 0.05),
      new THREE.Vector2(0.28, 0.24),
      new THREE.Vector2(0.34, 0.3),
    ];
    const bellGeo = track(new THREE.LatheGeometry(bellPts, 24)).rotateX(-Math.PI / 2);
    const bellMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xa3e635,
        map: maps.brushedMetalMap ?? null,
        normalMap: maps.metalNormal ?? null,
        roughnessMap: maps.metalRough ?? null,
        metalness: 0.72,
        roughness: 0.2,
        clearcoat: 0.9,
      }),
    );
    g.add(new THREE.Mesh(bellGeo, bellMat));
    const lip = new THREE.Mesh(track(new THREE.TorusGeometry(0.34, 0.028, 10, 28)), chromeMat);
    lip.position.z = -0.3;
    g.add(lip);
    return g;
  };

  const makeRepairProp = () => {
    const g = new THREE.Group();
    const caseGeo = track(new THREE.BoxGeometry(0.46, 0.36, 0.24));
    const caseMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.22,
        metalness: 0.15,
        clearcoat: 0.85,
      }),
    );
    g.add(new THREE.Mesh(caseGeo, caseMat));
    const crossMat = track(new THREE.MeshBasicMaterial({ color: 0x10b981 }));
    g.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.22, 0.26)), crossMat));
    g.add(new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.09, 0.26)), crossMat));
    const handle = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.022, 8, 16, Math.PI)), darkSteelMat);
    handle.position.y = 0.19;
    g.add(handle);
    return g;
  };

  type AllWeaponId = 'rocket' | 'oil' | 'shock' | 'turbo' | 'ice' | 'mine' | 'sonic' | 'repair';
  const heldWeaponMeshes: Record<AllWeaponId, THREE.Group> = {
    rocket: makeRocketProp(),
    oil: makeOilProp(),
    shock: makeShockProp(),
    turbo: makeTurboProp(),
    ice: makeIceProp(),
    mine: makeMineProp(),
    sonic: makeSonicProp(),
    repair: makeRepairProp(),
  };
  (Object.keys(heldWeaponMeshes) as AllWeaponId[]).forEach((k) => {
    const grp = heldWeaponMeshes[k];
    grp.position.set(0, 0, 0);
    grp.scale.setScalar(0.62);
    grp.visible = false;
    gunnerWeaponMount.add(grp);
  });

  return {
    root,
    bodyGroup,
    driverGroup,
    headPivot,
    driverArms,
    gunnerGroup,
    gunnerLegs: gunnerFig.legs,
    gunnerHeadPivot,
    gunnerArms,
    gunnerWeaponMount,
    wheelGroup,
    wheelRadii,
    steeringWheel,
    wheelPivots,
    wheelSpinners,
    wheelSides,
    hoverThrusters,
    flameMeshes,
    shield,
    discharge,
    flashes,
    vulcanMesh,
    ramPlowMesh,
    heldWeaponMeshes,
    bodyMaterials,
    shadowDisc,
    scarfMeshes,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

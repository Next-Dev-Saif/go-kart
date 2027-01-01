import { jetGeometry, jetMaterial, type JetMesh } from './jetPlume';
import { createShield, createDischarge } from './combatVisuals';
import { buildCrewAvatar } from './crewAvatar';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { KART_WHEELS, REAR_GRIP, REAR_SEAT } from './raceTuning';
import type { DriverArm } from './driverAnimation';
import { CHARACTERS, getCharacter, getPaint, type CharacterDef, type CharacterId, type KartCustomization } from './catalog';
import { buildHumanAnatomyBase } from './humanAnatomy';
import { attachCharacterRaceGear } from './characterGear';

export interface KartTextureMaps {
  combatProps?: import('./combatProps').CombatProps;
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
  driverAvatar?: ReturnType<typeof buildCrewAvatar>;
  rearAvatar?: ReturnType<typeof buildCrewAvatar>;
  brakeLamp?: THREE.MeshStandardMaterial;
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
  hoverThrusters: JetMesh[];
  flameMeshes: JetMesh[];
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
  // Interpolate the longitudinal profile to keep the highlight continuous around a shoulder.
  const controls = stations;
  const subdivisions = 4;
  stations = Array.from({ length: (controls.length - 1) * subdivisions + 1 }, (_, k) => {
    const segment = Math.min(Math.floor(k / subdivisions), controls.length - 2);
    const t = k / subdivisions - segment;
    return controls[segment].map((point, i) => {
      const p = controls[Math.max(0, segment - 1)][i];
      const next = controls[segment + 1][i];
      const last = controls[Math.min(controls.length - 1, segment + 2)][i];
      const smooth = (axis: number) => {
        const start = point[axis];
        const end = next[axis];
        const slopeIn = (end - p[axis]) * .5;
        const slopeOut = (last[axis] - start) * .5;
        return THREE.MathUtils.lerp(start, end, t * t * (3 - 2 * t)) +
          t * (1 - t) * ((1 - t) * slopeIn - t * slopeOut);
      };
      return [smooth(0), smooth(1), smooth(2)] as [number, number, number];
    });
  });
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
    // Cap normals are independent of the curved side panels.
    const base = positions.length / 3;
    for (const [x, y, z] of ring) {
      positions.push(x, y, z);
      uvs.push(.5 + x, .5 + y - cy);
    }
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

/** Chassis-local pinstripes share the panel clearcoat and roughness. */
function bodyLivery(material: THREE.MeshPhysicalMaterial, color: string, style: 'stripe' | 'chevron') {
  material.customProgramCacheKey = () => 'kart-panel-' + style;
  material.onBeforeCompile = shader => {
    shader.uniforms.trimColor = { value: new THREE.Color(color) };
    shader.vertexShader = 'varying vec3 panelPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n panelPoint = position;');
    shader.fragmentShader = 'varying vec3 panelPoint; uniform vec3 trimColor;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
        float center = ${style === 'stripe' ? '0.0' : 'clamp((panelPoint.z + 1.37) * .32, 0., .32)'};
        float width = ${style === 'stripe' ? '.063' : '.024'};
        float stripeDistance = abs(abs(panelPoint.x) - center);
        float aa = max(.0005, fwidth(stripeDistance));
        float stripe = 1.0 - smoothstep(width - aa, width + aa, stripeDistance);
        float upper = smoothstep(.34, .48, panelPoint.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, trimColor, stripe * upper);`);
  };
}

const HAIR_TONES: Record<CharacterId, number> = {
  kira: 0x6b2d1b,
  bram: 0x9a7b4f,
  niko: 0x3b2316,
  sora: 0x151922,
  tessa: 0x372347,
  dax: 0x222026,
  mila: 0x4a2c1d,
  reno: 0xcbd5e1,
};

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
  const skinMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(charDef.skinTone),
      metalness: 0.0,
      roughness: 0.64,
    }),
  );
  const hairMat = track(
    new THREE.MeshStandardMaterial({
      color: HAIR_TONES[charDef.id],
      metalness: 0.05,
      roughness: 0.78,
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

  const mats = {
    suitMat,
    charAccentMat,
    charGlowMat,
    skinMat,
    hairMat,
    helmetMat,
    visorMat,
    carbonMat,
    brushedSteelMat,
    darkSteelMat,
    sidewallRubberMat,
    chromeMat,
  };
  const role = isPassenger ? 'gunner' : 'driver';
  const base = buildHumanAnatomyBase(charDef, role, mats, track);
  const scarfMeshes = attachCharacterRaceGear(
    {
      charDef,
      group: base.group,
      headPivot: base.headPivot,
      shoulderW: base.shoulderW,
      isFemale: base.isFemale,
      mats,
    },
    track,
  );
  return {
    group: base.group,
    legs: base.legs,
    headPivot: base.headPivot,
    arms: base.arms,
    scarfMeshes,
  };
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
      metalness: paint.metalness * .62,
      roughness: paint.roughness + .095,
      clearcoat: paint.clearcoat,
      clearcoatRoughness: .115,
      ior: 1.5,
    }),
  );

  let panelPaint = paintMat;
  // Evaluate paint graphics on the actual panel surface so the stripes follow its curvature.
  const trim = customization.trimStyle;
  if (trim === 'stripe' || trim === 'chevron') {
    const livery = track(paintMat.clone());
    bodyLivery(livery, paint.secondaryHex, trim);
    panelPaint = livery;
  }

  const accentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paint.secondaryHex),
      metalness: .16,
      roughness: .33,
      clearcoat: .86,
      clearcoatRoughness: .145,
      ior: 1.48,
    }),
  );

  const carbonMat = track(
    new THREE.MeshPhysicalMaterial({
      color: maps.carbonMap ? 0xdfe4ea : 0x1a1f26,
      map: maps.carbonMap ?? null,
      bumpMap: maps.carbonMap ?? null,
      bumpScale: 0.015,
      roughnessMap: maps.metalRough ?? null,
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

  const bodyMaterials = Array.from(new Set([paintMat, panelPaint, accentMat]));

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
  const chassis = new THREE.Group();
  chassis.name = 'chassis';
  bodyGroup.add(chassis);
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
  chassis.add(floorMesh);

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
  chassis.add(frontWing);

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
  chassis.add(frontFlap);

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
    chassis.add(endplate);
  }

  // Rear Venturi Diffuser Enclosure & Vertical Strakes
  const diffHousing = new THREE.Mesh(
    track(new RoundedBoxGeometry(1.06, .11, .26, 3, .038)),
    carbonMat,
  );
  diffHousing.position.set(0, 0.26, 1.38);
  diffHousing.rotation.x = 0.28;
  chassis.add(diffHousing);
  const diffStrakeGeo = track(new RoundedBoxGeometry(.012, .165, .35, 1, .005));
  for (const dx of [-0.42, -0.21, 0, 0.21, 0.42]) {
    const fin = new THREE.Mesh(diffStrakeGeo, carbonMat);
    fin.position.set(dx, 0.24, 1.38);
    fin.rotation.x = 0.24;
    chassis.add(fin);
  }

  // =========================================================================
  // 2. Compound-Curved Lofted F1 Nose Cone & Tapered Monocoque Tub (NO boxes!)
  // =========================================================================
  const noseMat = customization.trimStyle === 'carbon' ? carbonMat : panelPaint;
  // Ordered front (-1.42) -> cockpit lip (-0.28)
  const noseStations = [
    superEllipseRing(0, .294, -1.43, .154, .061, .044, 48, .56),
    superEllipseRing(0, .312, -1.33, .194, .082, .055, 48, .58),
    superEllipseRing(0, .34, -1.08, .264, .124, .084, 48, .62),
    superEllipseRing(0, .385, -.82, .357, .166, .135, 48, .64),
    superEllipseRing(0, .425, -.54, .448, .202, .184, 48, .61),
    superEllipseRing(0, .451, -.26, .462, .235, .214, 48, .56),
  ];
  const noseLoftGeo = track(buildLoftGeometry(noseStations, true, true));
  const noseMesh = new THREE.Mesh(noseLoftGeo, noseMat);
  noseMesh.name = 'shell';
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  chassis.add(noseMesh);

  const noseIntake = new THREE.Mesh(track(new RoundedBoxGeometry(.232, .062, .033, 3, .015)), grilleMat);
  noseIntake.position.set(0, .301, -1.422);
  chassis.add(noseIntake);
  const divider = track(new THREE.BoxGeometry(.004, .05, .009));
  for (let i = -5; i <= 5; i++) {
    const slat = new THREE.Mesh(divider, darkSteelMat);
    slat.position.set(i * .019, 0, -.016);
    noseIntake.add(slat);
  }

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
    chassis.add(wallMesh);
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
    chassis.add(podMesh);

    // Flush recessed radiator scoop + horizontal titanium louvers cleanly inside front face
    const duct = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.21, 0.05)), grilleMat);
    duct.position.set(sign * 0.66, 0.41, -0.565);
    chassis.add(duct);
    const scoopLip = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.025, 0.09)), carbonMat);
    scoopLip.position.set(sign * 0.66, 0.525, -0.56);
    chassis.add(scoopLip);
    for (let l = 0; l < 3; l++) {
      const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 0.016, 0.04)), brushedSteelMat);
      slat.position.set(sign * 0.66, 0.355 + l * 0.055, -0.585);
      chassis.add(slat);
    }

    // Carbon sidepod splitter fin along lower outer edge
    const bargeFin = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, 0.12, 0.88)), carbonMat);
    bargeFin.position.set(sign * 0.88, 0.28, -0.02);
    chassis.add(bargeFin);

    // Sleek Teardrop F1 Aero Mirror Pod on curved stalk
    const stalkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.47, 0.61, -0.28),
      new THREE.Vector3(sign * 0.58, 0.71, -0.30),
      new THREE.Vector3(sign * 0.64, 0.74, -0.29),
    ]);
    chassis.add(new THREE.Mesh(track(new THREE.TubeGeometry(stalkCurve, 8, 0.013, 8, false)), carbonMat));
    const mirrorPod = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 16, 12)), paintMat);
    mirrorPod.scale.set(1.25, 0.58, 0.92);
    mirrorPod.position.set(sign * 0.66, 0.74, -0.29);
    mirrorPod.rotation.y = sign * -0.18;
    chassis.add(mirrorPod);
    const mirrorGlass = new THREE.Mesh(track(new THREE.CircleGeometry(0.042, 14)), chromeMat);
    mirrorGlass.scale.set(1.2, 0.65, 1);
    mirrorGlass.position.set(sign * 0.66, 0.74, -0.23);
    mirrorGlass.rotation.y = sign * -0.18;
    chassis.add(mirrorGlass);
  }

  // =========================================================================
  // 4. Sculpted Tandem Rear Cockpit Tub, Twin Stabilizer Fins & Engine Cowl
  // =========================================================================
  const cowlStations = [
    superEllipseRing(0, 0.29, 0.40, 0.48, 0.045, 0.06, 28, 0.66),
    superEllipseRing(0, 0.35, 0.62, 0.46, 0.12, 0.14, 28, 0.68),
    superEllipseRing(0, 0.43, 0.94, 0.43, 0.15, 0.22, 28, 0.70),
    superEllipseRing(0, 0.50, 1.16, 0.34, 0.22, 0.24, 28, 0.74),
    superEllipseRing(0, 0.47, 1.34, 0.24, 0.16, 0.20, 28, 0.80),
    superEllipseRing(0, 0.44, 1.46, 0.16, 0.11, 0.15, 28, 0.86),
  ];
  const cowlLoftGeo = track(buildLoftGeometry(cowlStations, true, true));
  const cowlMesh = new THREE.Mesh(cowlLoftGeo, panelPaint);
  cowlMesh.castShadow = true;
  cowlMesh.receiveShadow = true;
  chassis.add(cowlMesh);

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
    chassis.add(shoulderFin);
  }

  // Rear Intake Airbox & Machined Valve Covers cleanly mounted behind gunner headrest
  const airbox = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.085, 0.115, 0.26, 18)).rotateX(Math.PI / 2),
    carbonMat,
  );
  airbox.scale.set(1.05, 0.72, 1);
  airbox.position.set(0, 0.69, 1.20);
  chassis.add(airbox);
  const airboxLip = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.082, 0.013, 10, 22)),
    chromeMat,
  );
  airboxLip.scale.set(1.05, 0.72, 1);
  airboxLip.position.set(0, 0.69, 1.07);
  chassis.add(airboxLip);

  for (const sign of [-1, 1]) {
    const camCover = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.085, 0.28)), brushedSteelMat);
    camCover.position.set(sign * 0.25, 0.66, 1.20);
    camCover.rotation.z = sign * -0.42;
    chassis.add(camCover);
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.125, 0.016, 0.022)), darkSteelMat);
      rib.position.set(sign * 0.25, 0.695, 1.10 + i * 0.065);
      rib.rotation.z = sign * -0.42;
      chassis.add(rib);
    }
  }

  // Visible Rear FIA Center Rain / Brake Light + Twin Tail LEDs
  const rearPanel = new THREE.Mesh(track(new RoundedBoxGeometry(.63, .115, .082, 3, .032)), carbonMat);
  rearPanel.position.set(0, .435, 1.421);
  chassis.add(rearPanel);
  const brakeLamp = track(
    new THREE.MeshStandardMaterial({
      color: 0xff1e1e,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
  );
  const fiaFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.12, 0.08)), darkSteelMat);
  fiaFrame.position.set(0, 0.43, 1.47);
  chassis.add(fiaFrame);
  const fiaLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.08, 0.03)), brakeLamp);
  fiaLed.position.set(0, 0.43, 1.515);
  chassis.add(fiaLed);
  for (const sign of [-1, 1]) {
    const tailLed = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.032, 0.028)), brakeLamp);
    tailLed.position.set(sign * .215, .435, 1.465);
    tailLed.rotation.y = sign * .025;
    chassis.add(tailLed);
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
    makeArm(new THREE.Vector3(sign * .28, .42, -.84), new THREE.Vector3(sign * 0.86, 0.36, -0.88), 0.017);
    // Front upright pushrod damper
    makeArm(new THREE.Vector3(sign * 0.31, 0.48, -0.88), new THREE.Vector3(sign * 0.82, 0.33, -0.88), 0.014);
    // Rear suspension links
    makeArm(new THREE.Vector3(sign * 0.36, 0.36, 0.66), new THREE.Vector3(sign * 0.90, 0.38, 0.86), 0.024);
    makeArm(new THREE.Vector3(sign * 0.30, 0.36, 1.04), new THREE.Vector3(sign * 0.90, 0.38, 0.86), 0.024);
    makeArm(new THREE.Vector3(sign * 0.34, 0.52, 0.86), new THREE.Vector3(sign * 0.88, 0.42, 0.86), 0.018);
  }

  // Welded hoop anchored behind the rear headrest
  const hoopCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.32, .53, 1.05), new THREE.Vector3(-.25, 1.23, 1.14),
    new THREE.Vector3(-.18, 1.39, 1.15), new THREE.Vector3(0, 1.42, 1.15),
    new THREE.Vector3(.18, 1.39, 1.15), new THREE.Vector3(.25, 1.23, 1.14),
    new THREE.Vector3(.32, .53, 1.05),
  ]);
  bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(hoopCurve, 36, .024, 12, false)), darkSteelMat));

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
    const housing = new THREE.Mesh(track(new RoundedBoxGeometry(.235, .048, .084, 3, .018)), carbonMat);
    housing.position.set(sign * .493, .259, -1.366);
    housing.rotation.y = -sign * .15;
    chassis.add(housing);
    const lens = new THREE.Mesh(track(new RoundedBoxGeometry(.193, .017, .012, 2, .005)), headMat);
    lens.position.set(0, .003, -.042);
    housing.add(lens);
  }

  // =========================================================================
  // 7. Quilted Bucket Seat, Sleek Low-Profile Windscreen Cowl & F1 Wheel
  // =========================================================================
  const seatBack = new THREE.Mesh(track(new RoundedBoxGeometry(.54, .56, .09, 3, .042)), seatMat);
  seatBack.position.set(0, .59, .286);
  seatBack.rotation.x = .115;
  bodyGroup.add(seatBack);

  const seatBase = new THREE.Mesh(track(new RoundedBoxGeometry(.54, .11, .5, 3, .05)), seatMat);
  seatBase.position.set(0, .355, .10);
  bodyGroup.add(seatBase);

  for (const sign of [-1, 1]) {
    const bolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.048, 0.34, 8, 12)), seatMat);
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
  const cushion = new THREE.Mesh(cushionGeo, seatMat);
  cushion.position.set(0, .022, -.035);
  bodyGroup.add(cushion);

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
  const rearRest = new THREE.Mesh(headrestGeo, seatMat);
  rearRest.position.set(0, .065, -.044);
  bodyGroup.add(rearRest);
  const shoulderPad = new THREE.Mesh(track(new RoundedBoxGeometry(.37, .33, .09, 4, .042)), seatMat);
  shoulderPad.position.set(0, .975, .966);
  shoulderPad.rotation.x = .16;
  bodyGroup.add(shoulderPad);

  for (const sign of [-1, 1]) {
    // Winged thigh + rib bolsters cradling the gunner inside the tandem shell
    const thighBolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.048, 0.28, 8, 12)), seatMat);
    thighBolster.rotation.x = Math.PI / 2 - 0.10;
    thighBolster.position.set(sign * 0.225, 0.655, 0.75);
    bodyGroup.add(thighBolster);

    const ribBolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.044, 0.26, 8, 12)), seatMat);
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
      new THREE.Vector3(sign * .365, .49, .51),
      new THREE.Vector3(sign * REAR_GRIP.x, .94, .52),
      new THREE.Vector3(sign * REAR_GRIP.x, REAR_GRIP.y, REAR_GRIP.z),
      new THREE.Vector3(sign * REAR_GRIP.x, .94, .65),
      new THREE.Vector3(sign * .33, .46, .78),
    ]);
    bodyGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(railCurve, 26, .015, 12, false)), darkSteelMat));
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
    const drop = .21;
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
        depth: 1.52,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
      }),
    );
    wingGeo.rotateY(Math.PI / 2);
    const wing = new THREE.Mesh(wingGeo, carbonMat);
    wing.position.set(-.76, 1.15 - drop, 1.29);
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
      ep.scale.set(.68, .76, .79);
      ep.position.set(sign * .765 - .009, 1.13 - drop, 1.29);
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
  const flameMeshes: JetMesh[] = [];
  const flameMat = track(jetMaterial(false));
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

    const flame = new THREE.Mesh(track(jetGeometry(flameMeshes.length)), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.copy(bore.position);
    flame.position.z += .003;
    flame.scale.set(r * 2, .78 + r * 3, r * 2);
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
  const hoverThrusters: JetMesh[] = [];
  const wheelSpecs = KART_WHEELS;
  const lugGeometry = track(new THREE.CylinderGeometry(.012, .012, .02, 6).rotateZ(Math.PI / 2));
  const lugTransform = new THREE.Matrix4();
  const wheelRadii: number[] = [];
  const offroadScale = customization.wheelStyle === 'offroad' ? 1.07 : 1.0;

  const hoverMat = track(jetMaterial(true));

  wheelSpecs.forEach((ws) => {
    const pivot = new THREE.Group();
    pivot.position.set(ws.x, ws.r * offroadScale, ws.z);
    wheelGroup.add(pivot);
    wheelPivots.push(pivot);
    wheelSides.push(ws.side);

    const width = ws.w * (customization.wheelStyle === 'aero' ? 1.08 : 1.0);
    const halfW = width * 0.5;
    const thruster = new THREE.Mesh(track(jetGeometry(hoverThrusters.length)), hoverMat);
    thruster.rotation.x = Math.PI;
    thruster.position.set(ws.x + ws.side * .04, ws.r * .82 * offroadScale - halfW, ws.z);
    thruster.scale.set(ws.r * 1.18, .71, ws.r * 1.18);
    thruster.visible = false;
    wheelGroup.add(thruster);
    hoverThrusters.push(thruster);

    // Fixed brake caliper tucked nicely inside wheel hub
    const caliper = new THREE.Mesh(track(new RoundedBoxGeometry(.066, .12, .117, 3, .019)), caliperMat);
    caliper.position.set(ws.side * .032, ws.r * .28, ws.r * .15);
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
    const tireGeo = track(new THREE.LatheGeometry(profile, 56));
    tireGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, sidewallRubberMat);
    tire.name = 'rubber';
    tire.castShadow = true;
    spinner.add(tire);

    // Outer tread contact band cylinder wrapped with photorealistic tire tread JPG
    const treadGeo = track(new THREE.CylinderGeometry(rad + 0.004, rad + 0.004, width * 0.72, 56, 1, true));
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

    const lipGeo = track(new THREE.TorusGeometry(rad * 0.605, 0.012, 8, 48));
    lipGeo.rotateY(Math.PI / 2);
    const lip = new THREE.Mesh(lipGeo, rimMat);
    lip.position.x = ws.side * halfW * 0.86;
    spinner.add(lip);

    // Perforated steel brake disc visible inside wheel
    const rotor = new THREE.Shape();
    rotor.absarc(0, 0, rad * .47, 0, Math.PI * 2, false);
    for (let i = 0; i < 24; i++) {
      const angle = i * Math.PI / 12;
      const offset = rad * (i % 2 ? .375 : .416);
      const vent = new THREE.Path();
      for (let j = 0; j < 8; j++) {
        const x = Math.cos(angle) * offset + .005 * Math.cos(j * Math.PI / 4);
        const y = Math.sin(angle) * offset + .005 * Math.sin(j * Math.PI / 4);
        if (j === 0) vent.moveTo(x, y);
        else vent.lineTo(x, y);
      }
      vent.closePath();
      rotor.holes.push(vent);
    }
    const discGeo = track(new THREE.ExtrudeGeometry(rotor, { depth: .013, bevelEnabled: false, curveSegments: 16 }));
    discGeo.translate(0, 0, -.0065);
    discGeo.rotateY(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, brakeDiscMat);
    disc.position.x = ws.side * halfW * 0.34;
    spinner.add(disc);

    // Sculpted multi-spoke alloy rim
    const spokeCount = customization.wheelStyle === 'aero' ? 6 : customization.wheelStyle === 'goldwire' ? 8 : 5;
    const spGeo = track(new RoundedBoxGeometry(.032, rad * 1.16, customization.wheelStyle === 'rally' ? .042 : .028, 1, .009));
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
    const flange = new THREE.Mesh(track(new THREE.CylinderGeometry(.086, .086, .026, 36).rotateZ(Math.PI / 2)), darkSteelMat);
    flange.position.x = ws.side * halfW * .86;
    spinner.add(flange);
    const lugs = track(new THREE.InstancedMesh(lugGeometry, brushedSteelMat, 5));
    for (let i = 0; i < lugs.count; i++) {
      const angle = i * Math.PI * .4;
      lugs.setMatrixAt(i, lugTransform.makeTranslation(flange.position.x + ws.side * .02, .068 * Math.sin(angle), .068 * Math.cos(angle)));
    }
    spinner.add(lugs);
    const bead = new THREE.Mesh(track(new THREE.TorusGeometry(rad * .724, .0025, 5, 48).rotateY(Math.PI / 2)), sidewallRubberMat);
    bead.position.x = ws.side * halfW * 1.025;
    spinner.add(bead);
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
  const driverAvatar = buildCrewAvatar(charDef, false, track);
  const driverFig = driverAvatar ?? buildCharacterFigure(charDef, maps, sharedCharMats, track, false);
  const driverGroup = driverFig.group;
  driverGroup.position.set(0, 0.52, 0.12);
  bodyGroup.add(driverGroup);
  const headPivot = driverFig.headPivot;
  const driverArms = driverFig.arms;

  // Paired Rear Gunner Character responsible for holding, aiming & throwing weapons
  const partnerIdx = (CHARACTERS.findIndex((c) => c.id === charDef.id) + 3) % CHARACTERS.length;
  const partnerDef = CHARACTERS[partnerIdx];
  const rearAvatar = buildCrewAvatar(partnerDef, true, track);
  const gunnerFig = rearAvatar ?? buildCharacterFigure(partnerDef, maps, sharedCharMats, track, true);
  const gunnerGroup = gunnerFig.group;
  gunnerGroup.scale.setScalar(0.90);
  gunnerGroup.position.copy(REAR_SEAT);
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
  // Local +Y is the spindle axis, except on the forward-facing launcher and horn.
  const collar = (g: THREE.Group, radius: number, tube: number, offset: number,
    material: THREE.Material, axial = false) => {
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(radius, tube, 6, 28)), material);
    if (axial) ring.position.z = offset;
    else {
      ring.rotation.x = Math.PI / 2;
      ring.position.y = offset;
    }
    g.add(ring);
    return ring;
  };
  const fasteners = (g: THREE.Group, radius: number, height: number, count: number) => {
    const studs = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(.018, .021, .019, 6)), chromeMat, count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      studs.setMatrixAt(i, m.makeTranslation(Math.sin(a) * radius, height, Math.cos(a) * radius));
    }
    g.add(track(studs));
  };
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
      track(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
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
    collar(g, .16, .012, -.055, chromeMat, true);
    collar(g, .155, .016, .21, darkSteelMat, true);
    collar(g, .158, .021, .5, heatBlueMat, true);
    const throat = new THREE.Mesh(track(new THREE.CircleGeometry(.14, 24)), grilleMat);
    throat.position.z = .502;
    g.add(throat);
    collar(g, .092, .008, .506, caliperMat, true);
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
    for (const side of [-1, 1]) {
      collar(g, .224, .014, side * .256, darkSteelMat);
      collar(g, .235, .009, side * .09, brushedSteelMat);
    }
    const seal = new THREE.Mesh(track(new THREE.CylinderGeometry(.039, .044, .025, 8)), darkSteelMat);
    seal.position.set(.09, .327, .05);
    g.add(seal);
    fasteners(g, .17, .281, 6);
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
    for (const side of [-1, 1]) {
      collar(g, .199, .009, side * .21, charge);
      collar(g, .042, .012, .277, darkSteelMat).position.x = side * .09;
    }
    fasteners(g, .16, .272, 6);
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
    for (const x of [-.15, .15]) {
      for (const y of [-.135, .135]) {
        const strap = collar(g, .1, .014, y, brushedSteelMat);
        strap.rotation.x += .2;
        strap.position.set(x, y, y * Math.tan(.2));
      }
    }
    const manifold = new THREE.Mesh(track(new RoundedBoxGeometry(.26, .09, .09, 2, .015)), darkSteelMat);
    manifold.position.y = .11;
    g.add(manifold);
    collar(g, .055, .012, .062, chromeMat, true).position.y = .11;
    const dial = new THREE.Mesh(track(new THREE.CircleGeometry(.051, 18)), caliperMat);
    dial.position.set(0, .11, .063);
    g.add(dial);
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
    collar(g, .286, .016, -.187, darkSteelMat);
    collar(g, .305, .009, -.242, cMat);
    fasteners(g, .247, -.157, 8);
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
    collar(g, .15, .018, .09, chromeMat);
    collar(g, .245, .01, .082, core.material);
    fasteners(g, .197, .085, 6);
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
    bellMat.side = THREE.DoubleSide;
    collar(g, .125, .017, -.007, darkSteelMat, true);
    collar(g, .083, .012, .19, chromeMat, true);
    const diaphragm = new THREE.Mesh(track(new THREE.CircleGeometry(.143, 24)), grilleMat);
    diaphragm.position.z = -.052;
    diaphragm.rotation.y = Math.PI;
    g.add(diaphragm);
    collar(g, .094, .012, -.061, chromeMat, true);
    const grip = new THREE.Mesh(track(new RoundedBoxGeometry(.105, .285, .115, 2, .021)), carbonMat);
    grip.position.set(0, -.177, .136);
    grip.rotation.x = -.19;
    g.add(grip);
    return g;
  };

  const makeRepairProp = () => {
    const g = new THREE.Group();
    const caseGeo = track(new RoundedBoxGeometry(.46, .36, .24, 3, .038));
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
    const gasket = new THREE.Mesh(track(new RoundedBoxGeometry(.47, .37, .032, 2, .014)), darkSteelMat);
    g.add(gasket);
    const clasp = track(new RoundedBoxGeometry(.058, .075, .043, 2, .009));
    for (const side of [-1, 1]) {
      const latch = new THREE.Mesh(clasp, brushedSteelMat);
      latch.position.set(side * .154, .127, .12);
      g.add(latch);
    }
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
    grp.name = `weapon-${k}`;
    grp.position.set(0, 0, 0);
    grp.scale.setScalar(0.62);
    grp.visible = false;
    gunnerWeaponMount.add(grp);
  });

  return {
    root,
    bodyGroup,
    driverAvatar,
    rearAvatar,
    brakeLamp,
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

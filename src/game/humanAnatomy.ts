import * as THREE from 'three';
import type { CharacterDef } from './catalog';
import { poseArm, type DriverArm } from './driverAnimation';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type TrackFn = <T extends { dispose: () => void }>(obj: T) => T;

export interface HumanCharMaterials {
  suitMat: THREE.Material;
  charAccentMat: THREE.Material;
  charGlowMat: THREE.Material;
  skinMat: THREE.Material;
  hairMat: THREE.Material;
  helmetMat: THREE.Material;
  visorMat: THREE.Material;
  carbonMat: THREE.Material;
  brushedSteelMat: THREE.Material;
  darkSteelMat: THREE.Material;
  sidewallRubberMat: THREE.Material;
  chromeMat: THREE.Material;
}

export interface HumanBaseOutput {
  group: THREE.Group;
  legs: THREE.Group;
  headPivot: THREE.Group;
  arms: DriverArm[];
  shoulderW: number;
  hipW: number;
  isFemale: boolean;
}

/** Generate a closed smooth lofted BufferGeometry from cross-section station rings (CCW from +Z). */
export function buildLoftedGeometry(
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
      if (flip) indices.push(centerIdx, base + iNext, base + i);
      else indices.push(centerIdx, base + i, base + iNext);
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

/** Generate a horizontal cross-section ring at height y with asymmetric front (-Z) / back (+Z) depth. */
function horizontalAnatomyRing(
  cx: number,
  y: number,
  cz: number,
  rx: number,
  rzFront: number,
  rzBack: number,
  segments = 24,
  chestCrease = 0,
): Array<[number, number, number]> {
  const ring: Array<[number, number, number]> = [];
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    // theta: 0 -> +X, pi/2 -> +Z (back), pi -> -X, 3pi/2 -> -Z (front/chest)
    const rz = sin >= 0 ? rzBack : rzFront;
    // Slight sternum / spinal groove along center line
    const groove = chestCrease * Math.pow(Math.max(0, Math.abs(sin)), 4) * (1 - Math.abs(cos));
    const x = cx + cos * rx;
    const z = cz + sin * rz + (sin < 0 ? groove : -groove * 0.6);
    ring.push([x, y, z]);
  }
  return ring;
}

/** Generate a smooth variable-radius tube along a 3D spline curve. */
export function buildTaperedHumanTube(
  curve: THREE.Curve<THREE.Vector3>,
  segs: number,
  radialSegs: number,
  radiusFn: (t: number) => number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(segs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, pt);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = Math.max(0.002, radiusFn(t));
    for (let j = 0; j < radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      nrm.set(0, 0, 0).addScaledVector(N, cos).addScaledVector(B, sin);
      positions.push(pt.x + nrm.x * r, pt.y + nrm.y * r, pt.z + nrm.z * r);
      uvs.push(j / radialSegs, t);
    }
  }

  for (let i = 0; i < segs; i++) {
    const a0 = i * radialSegs;
    const b0 = (i + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const jNext = (j + 1) % radialSegs;
      indices.push(a0 + j, b0 + j, a0 + jNext);
      indices.push(a0 + jNext, b0 + j, b0 + jNext);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Place a tube limb segment connecting two 3D joint positions. */
function placeTubeBetween(
  mesh: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
): void {
  const dir = to.clone().sub(from);
  const len = dir.length();
  mesh.position.copy(from).addScaledVector(dir, 0.5);
  mesh.scale.y = len;
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

/** Build an anatomically sculpted seated human figure for driver or rear gunner. */
export function buildHumanAnatomyBase(
  charDef: CharacterDef,
  role: 'driver' | 'gunner',
  mats: HumanCharMaterials,
  track: TrackFn,
): HumanBaseOutput {
  const group = new THREE.Group();
  const cid = charDef.id;
  const isFemale = cid === 'kira' || cid === 'sora' || cid === 'tessa' || cid === 'mila';
  const isHeavy = cid === 'bram' || cid === 'dax';
  const shoulderW = isHeavy ? 1.08 : isFemale ? 0.90 : 0.98;
  const hipW = isFemale ? 1.03 : isHeavy ? 1.02 : 0.95;

  // 1. Compound-Lofted Anatomical Seated Torso (pelvis -> waist -> ribcage -> pecs/lats -> trap slope)
  const chestScale = isFemale ? 0.94 : isHeavy ? 1.08 : 1.0;
  const waistRx = (isFemale ? 0.125 : isHeavy ? 0.155 : 0.14) * chestScale;
  const torsoStations = [
    horizontalAnatomyRing(0, -0.02, 0.015, 0.165 * hipW, 0.105, 0.115, 24, 0),
    horizontalAnatomyRing(0, 0.06, 0.025, 0.155 * hipW, 0.102, 0.108, 24, 0.004),
    horizontalAnatomyRing(0, 0.14, 0.032, waistRx, 0.095, 0.098, 24, 0.006),
    horizontalAnatomyRing(0, 0.23, 0.026, 0.172 * shoulderW, 0.112, 0.106, 24, 0.010),
    horizontalAnatomyRing(0, 0.34, 0.016, 0.205 * shoulderW, 0.126 * chestScale, 0.112, 24, 0.014),
    horizontalAnatomyRing(0, 0.42, 0.014, 0.212 * shoulderW, 0.106, 0.104, 24, 0.008),
    horizontalAnatomyRing(0, 0.465, 0.018, 0.108, 0.078, 0.078, 24, 0),
  ];
  const torsoGeo = track(buildLoftedGeometry(torsoStations, true, true));
  const torso = new THREE.Mesh(torsoGeo, mats.suitMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Subtle sternum zipper placket & waist race belt + metallic buckle
  const placket = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.36, 0.022)), mats.darkSteelMat);
  placket.position.set(0, 0.26, -0.096 * chestScale);
  placket.rotation.x = -0.06;
  group.add(placket);

  const zipPull = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.028, 0.018)), mats.chromeMat);
  zipPull.position.set(0, 0.41, -0.108);
  group.add(zipPull);

  const belt = new THREE.Mesh(track(new THREE.TorusGeometry(0.145 * hipW, 0.019, 8, 24)), mats.sidewallRubberMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.72, 1.0);
  belt.position.set(0, 0.065, 0.022);
  group.add(belt);

  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.062, 0.042, 0.024)), mats.brushedSteelMat);
  buckle.position.set(0, 0.065, -0.092);
  group.add(buckle);

  // Racing suit yoke accent & neck collar + 4-point harness straps
  const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.094, 0.026, 12, 24)), mats.charAccentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.46, 0.014);
  group.add(collar);

  for (const sign of [-1, 1]) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.08 * shoulderW, 0.45, 0.09),
      new THREE.Vector3(sign * 0.095 * shoulderW, 0.43, -0.05),
      new THREE.Vector3(sign * 0.08 * shoulderW, 0.27, -0.115),
      new THREE.Vector3(sign * 0.055 * shoulderW, 0.09, -0.098),
    ]);
    const harness = new THREE.Mesh(
      track(buildTaperedHumanTube(strapCurve, 12, 8, () => 0.018)),
      mats.darkSteelMat,
    );
    harness.scale.set(1.35, 1.0, 0.48);
    group.add(harness);
  }
  const camLock = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 0.022, 14)).rotateX(Math.PI / 2), mats.charAccentMat);
  camLock.position.set(0, 0.145, -0.105);
  group.add(camLock);

  // 2. Anatomical Seated Legs, Kneepads, Shins & Laced Racing Boots (anchored in legs group)
  const legs = new THREE.Group();
  legs.name = 'seatedLegs';
  group.add(legs);

  const bootsGroup = new THREE.Group();
  bootsGroup.name = 'boots';
  legs.add(bootsGroup);

  const thighPts = [
    new THREE.Vector2(0.005, -0.5),
    new THREE.Vector2(0.072 * hipW, -0.42),
    new THREE.Vector2(0.068 * hipW, 0.0),
    new THREE.Vector2(0.054, 0.42),
    new THREE.Vector2(0.005, 0.5),
  ];
  const thighGeo = track(new THREE.LatheGeometry(thighPts, 14));
  const shinPts = [
    new THREE.Vector2(0.005, -0.5),
    new THREE.Vector2(0.053, -0.42),
    new THREE.Vector2(0.058, -0.16),
    new THREE.Vector2(0.044, 0.24),
    new THREE.Vector2(0.038, 0.46),
    new THREE.Vector2(0.005, 0.5),
  ];
  const shinGeo = track(new THREE.LatheGeometry(shinPts, 14));
  const kneePadGeo = track(new THREE.SphereGeometry(0.054, 12, 10));

  for (const sign of [-1, 1]) {
    const hip = new THREE.Vector3(sign * 0.095 * hipW, role === 'driver' ? -0.045 : 0.015, -0.01);
    const knee =
      role === 'driver'
        ? new THREE.Vector3(sign * 0.115, 0.015, -0.34)
        : new THREE.Vector3(sign * 0.195, 0.055, -0.25);
    const ankle =
      role === 'driver'
        ? new THREE.Vector3(sign * 0.105, -0.135, -0.58)
        : new THREE.Vector3(sign * 0.205, -0.155, -0.31);

    const thighMesh = new THREE.Mesh(thighGeo, mats.suitMat);
    thighMesh.castShadow = true;
    placeTubeBetween(thighMesh, hip, knee);
    legs.add(thighMesh);

    const kneePad = new THREE.Mesh(kneePadGeo, mats.charAccentMat);
    kneePad.position.copy(knee);
    kneePad.scale.set(0.95, 0.95, 1.15);
    legs.add(kneePad);

    const shinMesh = new THREE.Mesh(shinGeo, mats.suitMat);
    shinMesh.castShadow = true;
    placeTubeBetween(shinMesh, knee, ankle);
    legs.add(shinMesh);

    // High-top motorsport racing boot (sole + upper vamp + toe box + ankle cuff)
    const bootUnit = new THREE.Group();
    bootUnit.position.copy(ankle);
    bootUnit.rotation.x = role === 'driver' ? 0.42 : 0.18;
    const cuff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.044, 0.047, 0.08, 12)), mats.sidewallRubberMat);
    cuff.position.y = 0.01;
    bootUnit.add(cuff);
    const footUpper = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.042, 0.10, 6, 12)).rotateX(Math.PI / 2), mats.darkSteelMat);
    footUpper.position.set(0, -0.03, -0.045);
    footUpper.scale.set(0.95, 0.8, 1.0);
    bootUnit.add(footUpper);
    const sole = new THREE.Mesh(track(new THREE.BoxGeometry(0.078, 0.02, 0.175)), mats.charAccentMat);
    sole.position.set(0, -0.056, -0.045);
    bootUnit.add(sole);
    bootsGroup.add(bootUnit);
  }

  // 3. Contoured Anatomical Arms & Articulated Gloved Hands (matching DriverArm contract)
  const arms: DriverArm[] = [];
  const upperArmGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.004, -0.5),
        new THREE.Vector2(0.054, -0.42),
        new THREE.Vector2(0.058, -0.06),
        new THREE.Vector2(0.046, 0.36),
        new THREE.Vector2(0.040, 0.48),
        new THREE.Vector2(0.004, 0.5),
      ],
      14,
    ),
  );
  const forearmGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.004, -0.5),
        new THREE.Vector2(0.043, -0.42),
        new THREE.Vector2(0.047, -0.18),
        new THREE.Vector2(0.036, 0.28),
        new THREE.Vector2(0.031, 0.48),
        new THREE.Vector2(0.004, 0.5),
      ],
      14,
    ),
  );
  const cuffRingGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.040, 0.22),
        new THREE.Vector2(0.044, 0.25),
        new THREE.Vector2(0.043, 0.35),
        new THREE.Vector2(0.036, 0.37),
      ],
      12,
    ),
  );
  const elbowPadGeo = track(new THREE.SphereGeometry(0.045, 12, 8));
  const palmGeo = track(new THREE.BoxGeometry(0.066, 0.042, 0.072));
  const fingersGeo = track(
    mergeGeometries(
      [0.046, 0.052, 0.049, 0.038].map((length, index) =>
        new THREE.SphereGeometry(1, 8, 6)
          .scale(0.012, length * 0.58, 0.014)
          .translate((index - 1.5) * 0.018, length * 0.35, 0),
      ),
    ),
  );

  for (const sign of [-1, 1]) {
    const shoulder = new THREE.Vector3(sign * 0.22 * shoulderW, 0.395, 0.02);
    const deltoid = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 14, 10)), mats.charAccentMat);
    deltoid.scale.set(0.95, 1.05, 0.92);
    deltoid.position.copy(shoulder);
    group.add(deltoid);

    const upper = new THREE.Mesh(upperArmGeo, mats.suitMat);
    const lower = new THREE.Mesh(forearmGeo, mats.suitMat);
    lower.add(new THREE.Mesh(cuffRingGeo, mats.charAccentMat));
    const elbow = new THREE.Mesh(elbowPadGeo, mats.charAccentMat);
    const glove = new THREE.Group();
    const palm = new THREE.Mesh(palmGeo, mats.sidewallRubberMat);
    const fingers = new THREE.Mesh(fingersGeo, mats.sidewallRubberMat);
    fingers.scale.x = sign;
    fingers.position.set(0, 0.02, -0.025);
    const knuckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.062, 0.016, 0.026)), mats.charAccentMat);
    knuckle.position.set(0, 0.022, -0.016);
    const thumb = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.013, 0.032, 5, 8)), mats.sidewallRubberMat);
    thumb.position.set(-sign * 0.036, -0.004, -0.022);
    thumb.rotation.x = -0.56;
    glove.add(palm, fingers, knuckle, thumb);

    upper.castShadow = true;
    lower.castShadow = true;
    group.add(upper, lower, elbow, glove);
    const arm: DriverArm = { shoulder, upper, lower, elbow, glove, fingers, side: sign };
    const restTarget =
      role === 'gunner'
        ? new THREE.Vector3(sign * 0.27, 0.14, -0.20)
        : new THREE.Vector3(sign * 0.138, 0.18, -0.32);
    poseArm(arm, restTarget);
    arms.push(arm);
  }

  // 4. Anatomical Neck & Proportionally Realistic Sculpted Human Head
  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.054, 0.068, 0.14, 16)), mats.skinMat);
  neck.position.set(0, 0.515, 0.012);
  neck.rotation.x = -0.06;
  group.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.60, 0.008);
  group.add(headPivot);

  const headMesh = new THREE.Group();
  headMesh.name = 'humanHead';
  headPivot.add(headMesh);

  const addFacePart = <T extends THREE.Object3D>(part: T): T => {
    part.name = 'racerFace';
    headMesh.add(part);
    return part;
  };

  // Cranium + sculpted tapered jawline & chin (width ~0.155m, height ~0.205m, depth ~0.185m)
  const cranium = addFacePart(new THREE.Mesh(track(new THREE.SphereGeometry(0.084, 24, 18)), mats.skinMat));
  cranium.scale.set(0.92, 1.05, 1.04);
  cranium.position.set(0, 0.018, 0.006);
  cranium.castShadow = true;

  const jaw = addFacePart(new THREE.Mesh(track(new THREE.CylinderGeometry(0.066, 0.044, 0.095, 16)), mats.skinMat));
  jaw.scale.set(0.92, 1.0, 1.08);
  jaw.position.set(0, -0.044, -0.016);
  jaw.rotation.x = 0.18;

  const chin = addFacePart(new THREE.Mesh(track(new THREE.SphereGeometry(0.036, 14, 10)), mats.skinMat));
  chin.scale.set(0.95, 0.78, 1.0);
  chin.position.set(0, -0.082, -0.052);

  // Nose bridge + nostrils
  const nose = addFacePart(new THREE.Mesh(track(new THREE.CapsuleGeometry(0.012, 0.028, 6, 8)), mats.skinMat));
  nose.position.set(0, -0.008, -0.086);
  nose.rotation.x = 0.35;

  // Natural lips / mouth contour
  const lipMat = track(
    new THREE.MeshStandardMaterial({ color: 0xa15c54, roughness: 0.75, metalness: 0 }),
  );
  const mouth = addFacePart(
    new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0065, 0.028, 4, 8)).rotateZ(Math.PI / 2), lipMat),
  );
  mouth.position.set(0, -0.048, -0.075);

  // Expressive Eyes (sclera + character-tinted iris + pupil) & sculpted eyebrows + ears
  const scleraMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
  const irisMat = track(
    new THREE.MeshStandardMaterial({
      color: cid === 'tessa' ? 0x7c3aed : cid === 'sora' ? 0x10b981 : cid === 'bram' ? 0x2563eb : 0x452b18,
      roughness: 0.2,
    }),
  );
  const pupilMat = track(new THREE.MeshBasicMaterial({ color: 0x090d13 }));

  for (const sign of [-1, 1]) {
    const eye = addFacePart(new THREE.Mesh(track(new THREE.SphereGeometry(0.015, 12, 10)), scleraMat));
    eye.position.set(sign * 0.028, 0.014, -0.076);

    const iris = addFacePart(new THREE.Mesh(track(new THREE.SphereGeometry(0.009, 10, 8)), irisMat));
    iris.position.set(sign * 0.028, 0.014, -0.086);

    const pupil = addFacePart(new THREE.Mesh(track(new THREE.SphereGeometry(0.0048, 8, 6)), pupilMat));
    pupil.position.set(sign * 0.028, 0.014, -0.091);

    const brow = addFacePart(
      new THREE.Mesh(track(new THREE.CapsuleGeometry(0.0055, 0.026, 4, 8)).rotateZ(Math.PI / 2), mats.hairMat),
    );
    brow.position.set(sign * 0.029, 0.033, -0.078);
    brow.rotation.z = sign * -0.14;

    const ear = addFacePart(new THREE.Mesh(track(new THREE.SphereGeometry(0.02, 10, 8)), mats.skinMat));
    ear.scale.set(0.38, 1.0, 0.72);
    ear.position.set(sign * 0.079, 0.005, 0.008);
  }

  // Sculpted natural hairline & sideburns hugging the human scalp
  const hairCap = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.087, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    mats.hairMat,
  );
  hairCap.scale.set(0.94, 1.06, 1.06);
  hairCap.position.set(0, 0.024, 0.009);
  hairCap.rotation.x = 0.24;
  headMesh.add(hairCap);

  return { group, legs, headPivot, arms, shoulderW, hipW, isFemale };
}

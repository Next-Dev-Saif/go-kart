import * as THREE from 'three';
import type { CharacterDef } from './catalog';
import { buildTaperedHumanTube, type HumanCharMaterials, type TrackFn } from './humanAnatomy';

/** Attach human-proportioned Snell motorsport helmets, translucent shields, hair & gear. */
export function attachCharacterRaceGear(
  opts: {
    charDef: CharacterDef;
    group: THREE.Group;
    headPivot: THREE.Group;
    shoulderW: number;
    isFemale: boolean;
    mats: HumanCharMaterials;
  },
  track: TrackFn,
): THREE.Object3D[] {
  const { charDef, group, headPivot, mats } = opts;
  const cid = charDef.id;
  const scarfMeshes: THREE.Object3D[] = [];
  const openFace = cid === 'niko' || cid === 'mila';

  // Realistic human-scaled Snell helmet shell wrapping cranium (~0.12m rx, NOT a giant 0.24m sphere!)
  const helmPts = openFace
    ? [
        new THREE.Vector2(0.01, -0.092),
        new THREE.Vector2(0.104, -0.084),
        new THREE.Vector2(0.120, -0.02),
        new THREE.Vector2(0.122, 0.045),
        new THREE.Vector2(0.102, 0.108),
        new THREE.Vector2(0.052, 0.136),
        new THREE.Vector2(0.001, 0.142),
      ]
    : [
        new THREE.Vector2(0.01, -0.104),
        new THREE.Vector2(0.108, -0.096),
        new THREE.Vector2(0.124, -0.03),
        new THREE.Vector2(0.126, 0.045),
        new THREE.Vector2(0.104, 0.112),
        new THREE.Vector2(0.052, 0.138),
        new THREE.Vector2(0.001, 0.144),
      ];

  const shellGeo = track(
    new THREE.LatheGeometry(
      helmPts,
      32,
      openFace ? Math.PI * 0.26 : Math.PI * 0.22,
      openFace ? Math.PI * 1.48 : Math.PI * 1.56,
    ),
  );
  // Orient front opening cleanly toward -Z
  const shell = new THREE.Mesh(shellGeo, mats.helmetMat);
  shell.name = 'hood';
  shell.rotation.y = Math.PI;
  shell.scale.set(0.95, 1.0, 1.08);
  shell.position.set(0, 0.01, 0.008);
  shell.castShadow = true;
  headPivot.add(shell);

  // Crown cap so open sector leaves smooth closed top dome above brow
  const dome = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.124, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.44)),
    mats.helmetMat,
  );
  dome.scale.set(0.94, 1.04, 1.08);
  dome.position.set(0, 0.018, 0.008);
  headPivot.add(dome);

  // Neck-roll gasket & rear aero ducktail spoiler
  const gasket = new THREE.Mesh(track(new THREE.TorusGeometry(0.102, 0.013, 10, 24)), mats.sidewallRubberMat);
  gasket.rotation.x = Math.PI / 2;
  gasket.scale.set(0.95, 1.06, 1);
  gasket.position.set(0, -0.088, 0.01);
  headPivot.add(gasket);

  const aeroTail = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.018, 0.11, 8, 12)).rotateZ(Math.PI / 2),
    mats.carbonMat,
  );
  aeroTail.position.set(0, -0.028, 0.132);
  headPivot.add(aeroTail);

  if (openFace) {
    // Soft leather brow trim & chinstrap under human jaw
    const browTrim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.115, 0.011, 8, 24, Math.PI)),
      mats.sidewallRubberMat,
    );
    browTrim.position.set(0, 0.036, -0.025);
    browTrim.rotation.x = Math.PI / 2 - 0.18;
    browTrim.rotation.z = Math.PI;
    headPivot.add(browTrim);

    const chinStrap = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.072, 0.008, 8, 20, Math.PI)),
      mats.sidewallRubberMat,
    );
    chinStrap.position.set(0, -0.078, 0.0);
    chinStrap.rotation.x = -0.35;
    chinStrap.rotation.z = Math.PI;
    headPivot.add(chinStrap);
  } else {
    // Ergonomic lower chinbar with intake grille & semi-transparent tinted visor showing real eyes
    const chinBar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.114, 0.106, 0.072, 20, 1, false, -Math.PI * 0.34, Math.PI * 0.68)),
      mats.helmetMat,
    );
    chinBar.rotation.y = Math.PI;
    chinBar.scale.set(0.95, 1.0, 1.06);
    chinBar.position.set(0, -0.056, -0.01);
    headPivot.add(chinBar);

    const chinVent = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.015, 0.055, 6, 10)).rotateZ(Math.PI / 2),
      mats.darkSteelMat,
    );
    chinVent.position.set(0, -0.058, -0.125);
    headPivot.add(chinVent);

    const chinGrille = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, 0.014, 0.016)), mats.brushedSteelMat);
    chinGrille.position.set(0, -0.058, -0.138);
    headPivot.add(chinGrille);

    const clearShieldMat = track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(charDef.visorColor),
        emissive: new THREE.Color(charDef.visorColor),
        emissiveIntensity: 0.08,
        metalness: 0.45,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.64,
      }),
    );
    const visor = new THREE.Mesh(
      track(
        new THREE.CylinderGeometry(0.118, 0.12, 0.062, 24, 1, true, -Math.PI * 0.35, Math.PI * 0.70),
      ),
      clearShieldMat,
    );
    visor.rotation.y = Math.PI;
    visor.scale.set(0.96, 1.0, 1.06);
    visor.position.set(0, 0.016, -0.008);
    headPivot.add(visor);

    const visorSeal = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.118, 0.007, 8, 24, Math.PI * 0.72)),
      mats.sidewallRubberMat,
    );
    visorSeal.scale.set(0.96, 1.0, 1.06);
    visorSeal.rotation.x = Math.PI / 2 - 0.06;
    visorSeal.rotation.z = Math.PI * 0.64;
    visorSeal.position.set(0, 0.048, -0.008);
    headPivot.add(visorSeal);
  }

  for (const sign of [-1, 1]) {
    const pivotBolt = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 14)).rotateZ(Math.PI / 2),
      mats.brushedSteelMat,
    );
    pivotBolt.position.set(sign * 0.116, 0.014, 0.01);
    headPivot.add(pivotBolt);
    const screw = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.011, 0.011, 0.026, 8)).rotateZ(Math.PI / 2),
      mats.chromeMat,
    );
    screw.position.set(sign * 0.118, 0.014, 0.01);
    headPivot.add(screw);
  }

  // Character-distinct authentic motorsport gear scaled cleanly to human anatomy
  if (cid === 'kira') {
    const crestCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.132, -0.03),
      new THREE.Vector3(0, 0.155, 0.08),
      new THREE.Vector3(0, 0.115, 0.19),
    ]);
    headPivot.add(
      new THREE.Mesh(
        track(buildTaperedHumanTube(crestCurve, 12, 8, (t) => 0.018 * (1 - 0.6 * t))),
        mats.charGlowMat,
      ),
    );
    for (const sign of [-1, 1]) {
      const wingCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.105, 0.045, 0.03),
        new THREE.Vector3(sign * 0.125, 0.06, 0.11),
        new THREE.Vector3(sign * 0.11, 0.07, 0.19),
      ]);
      const winglet = new THREE.Mesh(
        track(buildTaperedHumanTube(wingCurve, 10, 8, (t) => 0.014 * (1 - 0.7 * t))),
        mats.charAccentMat,
      );
      headPivot.add(winglet);
      scarfMeshes.push(winglet);

      const shoulderFin = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.016, 0.10, 6, 8)), mats.carbonMat);
      shoulderFin.position.set(sign * 0.23, 0.43, 0.07);
      shoulderFin.rotation.z = sign * -0.42;
      shoulderFin.rotation.x = -0.32;
      group.add(shoulderFin);
    }
  } else if (cid === 'bram') {
    const furMat = track(
      new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.96, metalness: 0 }),
    );
    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.118, 0.03, 12, 24)), furMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.095, 0.01);
    headPivot.add(collar);

    const gBand = new THREE.Mesh(track(new THREE.TorusGeometry(0.122, 0.013, 8, 24)), mats.sidewallRubberMat);
    gBand.rotation.x = Math.PI / 2;
    gBand.scale.set(0.95, 1.08, 1);
    gBand.position.set(0, 0.052, 0.008);
    headPivot.add(gBand);

    const peak = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.016, 0.14, 6, 10)).rotateZ(Math.PI / 2),
      mats.charAccentMat,
    );
    peak.scale.set(1.0, 0.75, 1.7);
    peak.position.set(0, 0.09, -0.10);
    peak.rotation.x = 0.22;
    headPivot.add(peak);

    const pack = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.24, 0.09)), mats.carbonMat);
    pack.position.set(0, 0.27, 0.16);
    group.add(pack);
    for (const sign of [-1, 1]) {
      const tank = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.042, 0.18, 8, 12)), mats.brushedSteelMat);
      tank.position.set(sign * 0.075, 0.28, 0.215);
      group.add(tank);
    }
  } else if (cid === 'niko') {
    const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.12, 0.014, 8, 24)), mats.darkSteelMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.95, 1.08, 1);
    band.position.set(0, 0.055, 0.006);
    headPivot.add(band);
    const lensMat = track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(charDef.visorColor),
        roughness: 0.06,
        metalness: 0.3,
        transparent: true,
        opacity: 0.55,
      }),
    );
    for (const sign of [-1, 1]) {
      const rim = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.036, 0.036, 0.026, 18)).rotateX(Math.PI / 2),
        mats.chromeMat,
      );
      rim.position.set(sign * 0.044, 0.068, -0.106);
      headPivot.add(rim);
      const lens = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 18)).rotateX(Math.PI / 2),
        lensMat,
      );
      lens.position.set(sign * 0.044, 0.068, -0.11);
      headPivot.add(lens);
    }
    const scarfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, -0.09, 0.10),
      new THREE.Vector3(0.06, -0.08, 0.28),
      new THREE.Vector3(0.04, -0.11, 0.45),
    ]);
    const scarf = new THREE.Mesh(
      track(buildTaperedHumanTube(scarfCurve, 12, 8, (t) => 0.036 * (1 - 0.5 * t))),
      mats.charAccentMat,
    );
    headPivot.add(scarf);
    scarfMeshes.push(scarf);
  } else if (cid === 'sora') {
    for (const sign of [-1, 1]) {
      const ear = new THREE.Mesh(track(new THREE.ConeGeometry(0.038, 0.16, 12)), mats.carbonMat);
      ear.position.set(sign * 0.082, 0.155, 0.02);
      ear.rotation.z = sign * -0.24;
      ear.rotation.x = -0.2;
      headPivot.add(ear);
      const innerEar = new THREE.Mesh(track(new THREE.ConeGeometry(0.018, 0.10, 10)), mats.charGlowMat);
      innerEar.position.set(sign * 0.082, 0.15, 0.0);
      innerEar.rotation.z = sign * -0.24;
      innerEar.rotation.x = -0.2;
      headPivot.add(innerEar);
      const tailCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.065, -0.08, 0.11),
        new THREE.Vector3(sign * 0.08, -0.07, 0.27),
        new THREE.Vector3(sign * 0.07, -0.09, 0.42),
      ]);
      const tail = new THREE.Mesh(
        track(buildTaperedHumanTube(tailCurve, 10, 8, (t) => 0.02 * (1 - 0.6 * t))),
        mats.carbonMat,
      );
      headPivot.add(tail);
      scarfMeshes.push(tail);
    }
    for (let i = 0; i < 4; i++) {
      const node = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.015, 0.032, 6, 8)).rotateZ(Math.PI / 2),
        mats.charGlowMat,
      );
      node.position.set(0, 0.16 + i * 0.068, 0.145);
      group.add(node);
    }
  } else if (cid === 'tessa') {
    for (const sign of [-1, 1]) {
      const rodCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.078, 0.11, 0.02),
        new THREE.Vector3(sign * 0.115, 0.19, 0.02),
        new THREE.Vector3(sign * 0.138, 0.25, 0.01),
      ]);
      headPivot.add(
        new THREE.Mesh(
          track(buildTaperedHumanTube(rodCurve, 10, 8, (t) => 0.013 * (1 - 0.45 * t))),
          mats.chromeMat,
        ),
      );
      const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 14, 12)), mats.charGlowMat);
      orb.position.set(sign * 0.138, 0.255, 0.01);
      headPivot.add(orb);
    }
    const coilBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.20, 0.22, 0.095)), mats.carbonMat);
    coilBase.position.set(0, 0.27, 0.16);
    group.add(coilBase);
    const coilRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.072, 0.016, 10, 22)), mats.charGlowMat);
    coilRing.position.set(0, 0.28, 0.22);
    group.add(coilRing);
  } else if (cid === 'dax') {
    const hornMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0xd99b26, metalness: 0.88, roughness: 0.18, clearcoat: 0.8 }),
    );
    for (const sign of [-1, 1]) {
      const hornCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.088, 0.09, 0.02),
        new THREE.Vector3(sign * 0.16, 0.14, -0.01),
        new THREE.Vector3(sign * 0.185, 0.21, -0.06),
      ]);
      headPivot.add(
        new THREE.Mesh(
          track(buildTaperedHumanTube(hornCurve, 12, 8, (t) => 0.026 * (1 - 0.82 * t))),
          hornMat,
        ),
      );
      const fuel = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.044, 0.18, 8, 12)), mats.charGlowMat);
      fuel.position.set(sign * 0.085, 0.28, 0.18);
      fuel.rotation.x = 0.16;
      group.add(fuel);
    }
    const mask = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.04, 0.055, 0.055, 14)).rotateX(Math.PI / 2),
      mats.brushedSteelMat,
    );
    mask.position.set(0, -0.058, -0.135);
    headPivot.add(mask);
  } else if (cid === 'mila') {
    const brim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.125, 0.148, 0.036, 20, 1, true, -0.78, 1.56)),
      mats.charAccentMat,
    );
    brim.rotation.y = Math.PI;
    brim.rotation.x = 0.22;
    brim.position.set(0, 0.088, -0.02);
    headPivot.add(brim);
    const knot = new THREE.Mesh(track(new THREE.SphereGeometry(0.042, 12, 10)), mats.hairMat);
    knot.position.set(0, 0.045, 0.138);
    headPivot.add(knot);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.035, 0.145),
      new THREE.Vector3(0, -0.01, 0.29),
      new THREE.Vector3(0, -0.07, 0.44),
    ]);
    const ponytail = new THREE.Mesh(
      track(buildTaperedHumanTube(tailCurve, 12, 10, (t) => 0.036 * (1 - 0.68 * t))),
      mats.hairMat,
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
    const crownSpike = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.06, 0)), crystalMat);
    crownSpike.scale.set(0.55, 1.75, 0.55);
    crownSpike.position.set(0, 0.17, 0.025);
    crownSpike.rotation.x = -0.28;
    headPivot.add(crownSpike);
    for (const sign of [-1, 1]) {
      const sideSpike = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.046, 0)), crystalMat);
      sideSpike.scale.set(0.5, 1.55, 0.5);
      sideSpike.position.set(sign * 0.088, 0.14, 0.04);
      sideSpike.rotation.z = sign * -0.42;
      sideSpike.rotation.x = -0.26;
      headPivot.add(sideSpike);
      const capeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sign * 0.06, -0.085, 0.11),
        new THREE.Vector3(sign * 0.075, -0.07, 0.27),
        new THREE.Vector3(sign * 0.065, -0.10, 0.42),
      ]);
      const cape = new THREE.Mesh(
        track(buildTaperedHumanTube(capeCurve, 10, 8, (t) => 0.028 * (1 - 0.55 * t))),
        mats.charAccentMat,
      );
      headPivot.add(cape);
      scarfMeshes.push(cape);
    }
    const cryoCore = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.048, 0.048, 0.29, 14)).rotateZ(Math.PI / 2),
      crystalMat,
    );
    cryoCore.position.set(0, 0.28, 0.16);
    group.add(cryoCore);
  }

  return scarfMeshes;
}

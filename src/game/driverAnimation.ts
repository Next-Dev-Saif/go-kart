import * as THREE from 'three';
import { REAR_GRIP } from './raceTuning';
import type { KartRig } from './kartModel';
import type { RacerEntity } from './physics';
import { CRASH_PROFILES } from './crash';
import { gestureWeight, type GestureEvent } from './gestures';

export interface DriverArm {
  shoulder: THREE.Vector3;
  upper: THREE.Mesh;
  lower: THREE.Mesh;
  elbow: THREE.Mesh;
  glove: THREE.Group;
  fingers: THREE.Mesh;
  side: number;
}

const up = new THREE.Vector3(0, 1, 0);
const hand = new THREE.Vector3();
const elbow = new THREE.Vector3();
const delta = new THREE.Vector3();
const gHand = new THREE.Vector3();
const reach = new THREE.Vector3();
const pole = new THREE.Vector3();

/** Fit a unit-height limb between two joints without allocating geometry per frame. */
function fitLimb(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
  delta.subVectors(to, from);
  const length = delta.length();
  mesh.position.copy(from).addScaledVector(delta, 0.5);
  mesh.scale.y = length;
  mesh.quaternion.setFromUnitVectors(up, delta.normalize());
}

/** Keep each hand on its target while the elbow folds down and away from the ribs. */
export function poseArm(arm: DriverArm, target: THREE.Vector3, open = 0, roll = 0): void {
  reach.subVectors(target, arm.shoulder);
  const span = reach.length();
  reach.normalize();
  // Project the bend direction onto the plane perpendicular to the reach.
  pole.set(arm.side * 0.48, -1, 0.35);
  pole.addScaledVector(reach, -pole.dot(reach));
  if (pole.lengthSq() < 1e-6) pole.crossVectors(reach, up);
  const bend = Math.sqrt(Math.max(0.0016, 0.265 ** 2 - span ** 2 * 0.25));
  elbow.copy(arm.shoulder).lerp(target, 0.5).addScaledVector(pole.normalize(), bend);
  fitLimb(arm.upper, arm.shoulder, elbow);
  fitLimb(arm.lower, elbow, target);
  arm.elbow.position.copy(elbow);
  arm.glove.position.copy(target);
  arm.glove.rotation.set(-0.32 * (1 - open), -arm.side * 0.26, roll);
  arm.fingers.rotation.x = -2.35 * (1 - open);
}

/** Compose front pilot steering grip & rear tandem gunner weapon-handling animations. */
export function animateDriver(
  rig: KartRig,
  racer: RacerEntity,
  time: number,
  event?: GestureEvent,
  reducedMotion = false,
): void {
  const recovering = !!racer.crash || racer.spinTimer > 0 || racer.flipTimer > 0;
  const weight = recovering || reducedMotion ? 0 : gestureWeight(event, time);
  const age = event ? time - event.t : 0;

  if (!racer.crash) {
    rig.driverGroup.rotation.y = 0;
    rig.driverGroup.rotation.z = -racer.steer * 0.09 - racer.bodyRoll * 0.25;
    rig.driverGroup.rotation.x =
      racer.boostTimer > 0 || racer.napalmTimer > 0 || racer.ramPlowTimer > 0 ? 0.08 : 0.02;
    rig.headPivot.rotation.set(
      recovering ? -0.12 : Math.sin(time * 2 + racer.slotIndex) * 0.012,
      racer.steer * -0.15 + (event?.kind === 'angry' ? Math.sin(age * 17) * weight * 0.26 : 0),
      -racer.steer * 0.045,
    );
  } else {
    const profile = CRASH_PROFILES[racer.crash.kind] ?? CRASH_PROFILES.shock;
    const ca = racer.crash.age;
    if (profile.poseKind === 'electro') {
      rig.headPivot.rotation.set(
        Math.sin(ca * 58) * 0.22,
        Math.cos(ca * 64) * 0.35,
        Math.sin(ca * 70) * 0.18,
      );
    } else if (profile.poseKind === 'frozen') {
      rig.headPivot.rotation.set(-0.08, 0, Math.sin(ca * 40) * 0.04);
    } else if (profile.poseKind === 'tumble') {
      rig.headPivot.rotation.set(-0.35, Math.sin(ca * 9) * 0.35, Math.cos(ca * 8) * 0.2);
    } else {
      rig.headPivot.rotation.set(-0.2, Math.sin(ca * 12) * 0.42, 0.12);
    }
  }

  rig.root.updateMatrixWorld(true);
  for (const arm of rig.driverArms) {
    const gesture = arm.side === -1 || event?.kind === 'celebrate' ? weight : 0;
    if (racer.crash) {
      const profile = CRASH_PROFILES[racer.crash.kind] ?? CRASH_PROFILES.shock;
      const ca = racer.crash.age;
      if (profile.poseKind === 'tumble') {
        hand.set(
          arm.side * (0.44 + Math.sin(ca * 16 + arm.side) * 0.12),
          0.62 + Math.cos(ca * 14 + arm.side * 1.5) * 0.24,
          -0.1 + Math.sin(ca * 12) * 0.18,
        );
      } else if (profile.poseKind === 'frozen') {
        hand.set(arm.side * 0.42, 0.46, -0.22);
      } else if (profile.poseKind === 'electro') {
        hand.set(
          arm.side * (0.48 + Math.sin(ca * 68) * 0.1),
          0.5 + Math.cos(ca * 74 + arm.side) * 0.16,
          -0.14 + Math.sin(ca * 62) * 0.1,
        );
      } else {
        hand.set(
          arm.side * (0.52 + Math.sin(ca * 10) * 0.06),
          0.34 + Math.cos(ca * 11 + arm.side) * 0.08,
          -0.06 + arm.side * 0.14,
        );
      }
    } else {
      hand.set(arm.side * 0.138, 0, 0);
      rig.steeringWheel.localToWorld(hand);
      rig.driverGroup.worldToLocal(hand);
      if (gesture > 0) {
        const wave = event?.kind === 'wave';
        hand.x += (arm.side * (wave ? 0.44 : 0.28) - hand.x) * gesture;
        hand.y += ((wave ? 0.81 : 0.79) + Math.sin(age * (wave ? 14 : 10)) * 0.035 - hand.y) * gesture;
        hand.z += ((wave ? -0.04 : -0.22) - hand.z) * gesture;
      }
    }
    const wave = event?.kind === 'wave' ? gesture : 0;
    const gripRoll = racer.crash ? 0 : rig.steeringWheel.rotation.z - rig.driverGroup.rotation.z;
    poseArm(arm, hand, wave, gripRoll * (1 - gesture) + wave * Math.sin(age * 14) * 0.3);
  }

  // Rear Tandem Gunner Seat Animations (dedicated weapon specialist)
  const animKind = racer.weaponAnimTimer > 0 ? racer.weaponAnimKind : null;
  const activeKind = animKind ?? racer.heldWeapon;
  const isBackThrow = activeKind === 'oil' || activeKind === 'ice' || activeKind === 'mine';
  const isFwdLaunch = activeKind === 'rocket' || activeKind === 'sonic';

  if (racer.crash) {
    const ca = racer.crash.age;
    rig.gunnerHeadPivot.rotation.set(-0.32, Math.sin(ca * 14) * 0.45, Math.cos(ca * 11) * 0.2);
  } else if (racer.weaponAnimTimer > 0 && animKind) {
    const p = 1 - Math.max(0, Math.min(1, racer.weaponAnimTimer / 0.7));
    if (isBackThrow) {
      // Wind-up then whip backward over shoulder!
      const wind = p < 0.28 ? p / 0.28 : 1 - (p - 0.28) / 0.72;
      const throwArc = p < 0.28 ? 0 : Math.sin(Math.min(1, (p - 0.28) / 0.45) * Math.PI * 0.5);
      rig.gunnerGroup.rotation.set(-0.22 * throwArc, -0.44 + 0.24 * wind - 0.66 * throwArc, -racer.steer * 0.1);
      rig.gunnerHeadPivot.rotation.set(-0.08, -1.08 - 0.17 * throwArc, 0);
      rig.gunnerWeaponMount.position.set(0.32, 0.68 - 0.12 * throwArc, 0.38 * throwArc);
    } else if (isFwdLaunch) {
      // Bracing shoulder launch & recoil kick
      const recoil = Math.sin(p * Math.PI);
      rig.gunnerGroup.rotation.set(-0.26 * recoil, 0.08, -racer.steer * 0.08);
      rig.gunnerHeadPivot.rotation.set(0.06 * recoil, -0.05, 0);
      rig.gunnerWeaponMount.position.set(0.30, 0.54, -0.32);
    } else {
      // Raise glowing core overhead and slam onto rear deck (turbo/shock/repair)
      const slam = p < 0.35 ? -(p / 0.35) : Math.sin(Math.min(1, (p - 0.35) / 0.45) * Math.PI * 0.5);
      rig.gunnerGroup.rotation.set(0.24 * Math.max(0, slam), 0, 0);
      rig.gunnerHeadPivot.rotation.set(0.18 * slam, 0, 0);
      rig.gunnerWeaponMount.position.set(0, 0.48 - 0.24 * slam, -0.24);
    }
  } else if (racer.heldWeapon) {
    if (isBackThrow) {
      rig.gunnerGroup.rotation.set(-0.04, -0.44, -racer.steer * 0.11);
      rig.gunnerHeadPivot.rotation.set(0, -1.08 + Math.sin(time * 2.5) * 0.12, 0);
      rig.gunnerWeaponMount.position.set(0.30, 0.60, 0.08);
    } else if (isFwdLaunch) {
      rig.gunnerGroup.rotation.set(0.06, 0.10, -racer.steer * 0.1);
      rig.gunnerHeadPivot.rotation.set(-0.04, -racer.steer * 0.12, 0);
      rig.gunnerWeaponMount.position.set(0.30, 0.54, -0.26);
    } else {
      rig.gunnerGroup.rotation.set(0.04, 0, -racer.steer * 0.1);
      rig.gunnerHeadPivot.rotation.set(0.04, Math.sin(time * 2.1) * 0.16, 0);
      rig.gunnerWeaponMount.position.set(0, 0.44, -0.24);
    }
  } else {
    // Overwatch idle: grips rear rails and scans left/right mirrors for attackers
    rig.gunnerGroup.rotation.set(0.03, 0, -racer.steer * 0.12 - racer.bodyRoll * 0.22);
    rig.gunnerHeadPivot.rotation.set(
      0.02,
      Math.sin(time * 1.5 + racer.slotIndex) * 0.34 - racer.steer * 0.18,
      0,
    );
    rig.gunnerWeaponMount.position.set(0.28, 0.52, -0.05);
  }

  // Let the passenger twist to throw without swinging their knees through the seat.
  if (racer.crash) rig.gunnerLegs.quaternion.identity();
  else rig.gunnerLegs.quaternion.copy(rig.gunnerGroup.quaternion).invert();

  for (const arm of rig.gunnerArms) {
    if (racer.crash) {
      const ca = racer.crash.age;
      gHand.set(
        arm.side * (0.48 + Math.cos(ca * 15 + arm.side) * 0.14),
        0.66 + Math.sin(ca * 13 + arm.side) * 0.22,
        0.16 + Math.cos(ca * 11) * 0.14,
      );
    } else if (racer.weaponAnimTimer > 0 && animKind) {
      const p = 1 - Math.max(0, Math.min(1, racer.weaponAnimTimer / 0.7));
      if (isBackThrow) {
        if (arm.side > 0) {
          const throwArc = p < 0.28 ? 0 : Math.sin(Math.min(1, (p - 0.28) / 0.45) * Math.PI * 0.5);
          gHand.set(0.32, 0.78 - 0.46 * throwArc, -0.10 + 0.56 * throwArc);
        } else {
          gHand.set(-0.28, 0.16, -0.20);
        }
      } else if (isFwdLaunch) {
        const thrust = Math.sin(p * Math.PI);
        if (arm.side > 0) {
          gHand.set(0.30, 0.52, -0.24 - 0.22 * thrust);
        } else {
          gHand.set(0.14, 0.44, -0.32);
        }
      } else {
        const lift = p < 0.35 ? p / 0.35 : 1 - (p - 0.35) / 0.65;
        gHand.set(arm.side * 0.20, 0.22 + 0.62 * lift, -0.22);
      }
    } else if (racer.heldWeapon) {
      if (isBackThrow) {
        if (arm.side > 0) gHand.set(0.30, 0.58, 0.06);
        else gHand.set(-0.26, 0.14, -0.20);
      } else if (isFwdLaunch) {
        if (arm.side > 0) gHand.set(0.30, 0.52, -0.16);
        else gHand.set(0.14, 0.44, -0.28);
      } else {
        gHand.set(arm.side * 0.17, 0.40, -0.24);
      }
    } else {
      // Keep the grip on the fixed rail as the torso leans into turns.
      gHand.set(arm.side * REAR_GRIP.x, REAR_GRIP.y, REAR_GRIP.z);
      gHand.sub(rig.gunnerGroup.position).applyQuaternion(rig.gunnerLegs.quaternion).divide(rig.gunnerGroup.scale);
    }

    poseArm(arm, gHand);
  }
  rig.driverAvatar?.sync(undefined, !!racer.crash);
  rig.rearAvatar?.sync(undefined, !!racer.crash);
}

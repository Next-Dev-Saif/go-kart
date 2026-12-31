import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterDef } from './catalog';
import { poseArm, type DriverArm } from './driverAnimation';
import { REAR_GRIP, REAR_SEAT } from './raceTuning';
import { crewHarness } from './crewHarness';
import { avatarTemplate } from './racingAssets';

type Own = <T extends { dispose(): void }>(item: T) => T;
const target = new THREE.Vector3();
const direction = new THREE.Vector3();
const bend = new THREE.Vector3();
const swing = new THREE.Quaternion();
const hinge = new THREE.Quaternion();
const normal = new THREE.Vector3();

/** Measure the actual joint offsets and rotate the lower segment with its parent before flexing it. */
function limb(upper: THREE.Bone, lower: THREE.Bone, end: THREE.Bone, pole: THREE.Vector3) {
  const start = upper.getWorldPosition(new THREE.Vector3());
  const middle = lower.getWorldPosition(new THREE.Vector3());
  const upperAxis = middle.clone().sub(start);
  const lowerAxis = end.getWorldPosition(new THREE.Vector3()).sub(middle);
  const a = upperAxis.length();
  const b = lowerAxis.length();
  upperAxis.normalize();
  lowerAxis.normalize();
  const parentInverse = upper.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
  const restUpper = upper.getWorldQuaternion(new THREE.Quaternion());
  const restLower = lower.getWorldQuaternion(new THREE.Quaternion());
  const restEnd = end.getWorldQuaternion(new THREE.Quaternion());
  const joint = new THREE.Vector3();
  const reach = new THREE.Vector3();
  const upperWorld = new THREE.Quaternion();
  const lowerWorld = new THREE.Quaternion();
  const carriedAxis = new THREE.Vector3();

  return (goal: THREE.Vector3, foot: boolean) => {
    reach.subVectors(goal, start);
    const distance = THREE.MathUtils.clamp(reach.length(), Math.abs(a - b) + .01, a + b - .003);
    reach.normalize();
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    bend.copy(pole).addScaledVector(reach, -pole.dot(reach));
    if (bend.lengthSq() < .0001) bend.set(0, 0, 1).addScaledVector(reach, -reach.z);
    joint.copy(reach).multiplyScalar(along).addScaledVector(bend.normalize(), Math.sqrt(Math.max(0, a * a - along * along)));
    swing.setFromUnitVectors(upperAxis, direction.copy(joint).normalize());
    upperWorld.multiplyQuaternions(swing, restUpper);
    upper.quaternion.multiplyQuaternions(parentInverse, upperWorld);

    carriedAxis.copy(lowerAxis).applyQuaternion(swing);
    direction.copy(reach).multiplyScalar(distance).sub(joint).normalize();
    hinge.setFromUnitVectors(carriedAxis, direction);
    lowerWorld.copy(hinge).multiply(swing).multiply(restLower);
    lower.quaternion.copy(upperWorld).invert().multiply(lowerWorld);
    if (foot) end.quaternion.copy(lowerWorld).invert().multiply(restEnd);
  };
}

/** Curl the fingers in the palm plane using the hand's own knuckle line. */
function grip(joint: (name: string) => THREE.Bone) {
  const index = joint('HandIndex1').getWorldPosition(new THREE.Vector3());
  const pinky = joint('HandPinky1').getWorldPosition(new THREE.Vector3());
  const across = pinky.sub(index).normalize();
  const wrist = joint('Hand').getWorldPosition(new THREE.Vector3());
  const forward = index.sub(wrist).normalize();
  normal.crossVectors(across, forward);
  if (normal.x * wrist.x > 0) across.negate();
  return ['Index', 'Middle', 'Ring', 'Pinky'].flatMap(name =>
    [1, 2, 3].map(i => {
      const segment = joint('Hand' + name + i);
      const axis = across.clone().applyQuaternion(segment.getWorldQuaternion(new THREE.Quaternion()).invert());
      return { segment, axis, rest: segment.quaternion.clone(), flexion: i === 2 ? 1.03 : .58 };
    }));
}

/** The game supplies steering, weapon, boarding and gesture targets in seat-local coordinates. */
export function buildCrewAvatar(character: CharacterDef, rear: boolean, own: Own) {
  const source = avatarTemplate(character.id);
  if (!source) return;
  const model = clone(source);
  const bones = new Map<string, THREE.Bone>();
  const skeletons = new Set<THREE.Skeleton>();
  let shirt: THREE.BufferGeometry | undefined;
  const closeDetails: THREE.Object3D[] = [];
  model.traverse(node => {
    if (node instanceof THREE.Bone) bones.set(node.name.replace(/^mixamorig:?/, ''), node);
    if (!(node instanceof THREE.SkinnedMesh)) return;
    skeletons.add(node.skeleton);
    if (['Eyebrows', 'Eyelashes', 'Tongue', 'Teeth'].includes(node.name)) closeDetails.push(node);
    node.receiveShadow = true;
    node.castShadow = node.name === 'Body' || node.name.startsWith('Clothes');
    // Bounds include the bent legs and outstretched arms even when boarding.
    node.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.5);
    if (node.name.startsWith('Clothes_') && !/shoe|boot/i.test(node.name)) {
      shirt = node.geometry;
      const fabric = own((node.material as THREE.MeshStandardMaterial).clone());
      fabric.color.lerp(new THREE.Color(character.suitColor), .63);
      fabric.roughness = .78;
      node.material = fabric;
    }
  });
  for (const skeleton of skeletons) {
    skeleton.pose();
    own(skeleton);
  }
  model.updateMatrixWorld(true);
  const bone = (key: string) => bones.get(key)!;
  const hips = bone('Hips').getWorldPosition(new THREE.Vector3());
  const head = bone('Head');
  const restHead = head.quaternion.clone();
  // Head-mounted team radio follows the neck during shoulder checks and throws.
  const headset = new THREE.Group();
  const shell = own(new THREE.MeshStandardMaterial({
    color: character.helmetColor, roughness: .32, metalness: .42,
  }));
  const padding = own(new THREE.MeshStandardMaterial({ color: 0x151924, roughness: .84 }));
  const disc = own(new THREE.CylinderGeometry(.05, .05, .038, 16));
  const inset = own(new THREE.CylinderGeometry(.039, .039, .018, 16));
  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(disc, padding);
    cup.position.set(side * .09, .055, -.006);
    cup.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(inset, shell);
    cap.position.y = -side * .021;
    cup.add(cap);
    headset.add(cup);
  }
  const band = new THREE.Mesh(own(new THREE.TorusGeometry(.103, .008, 6, 20, Math.PI)), padding);
  band.scale.y = 1.39;
  band.position.y = .058;
  headset.add(band);
  const micPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.106, .05, .008), new THREE.Vector3(.097, .012, .084),
    new THREE.Vector3(.035, .006, .117),
  ]);
  headset.add(new THREE.Mesh(own(new THREE.TubeGeometry(micPath, 10, .004, 5, false)), padding));
  const mic = new THREE.Mesh(own(new THREE.SphereGeometry(.013, 8, 6)), padding);
  mic.position.copy(micPath.getPoint(1));
  headset.add(mic);
  head.add(headset);
  closeDetails.push(headset);
  const scale = .53 / (head.getWorldPosition(new THREE.Vector3()).y - hips.y);
  const group = new THREE.Group();
  const harness = shirt ? crewHarness(shirt, hips, scale, own) : undefined;
  if (harness) group.add(harness);
  const legs = new THREE.Group();
  legs.name = 'seatedLegs';
  const headPivot = new THREE.Group();
  const geometry = own(new THREE.BufferGeometry());
  const material = own(new THREE.MeshBasicMaterial());
  const control = () => new THREE.Mesh(geometry, material);
  const arms: DriverArm[] = [];
  const chains = [-1, 1].map(side => {
    const prefix = side === -1 ? 'Left' : 'Right';
    const joint = (name: string) => bone(prefix + name);
    const arm = {
      side, shoulder: new THREE.Vector3(side * .19, .4, 0),
      upper: control(), lower: control(), elbow: control(), glove: new THREE.Group(), fingers: control(),
    };
    arms.push(arm);
    const gripTarget = rear
      ? new THREE.Vector3(side * REAR_GRIP.x, REAR_GRIP.y, REAR_GRIP.z).sub(REAR_SEAT).divideScalar(.9)
      : new THREE.Vector3(side * .138, .2, -.33);
    poseArm(arm, gripTarget);
    const aim = limb(joint('Arm'), joint('ForeArm'), joint('Hand'), new THREE.Vector3(-side * .6, -1, -.25));
    const step = limb(joint('UpLeg'), joint('Leg'), joint('Foot'), new THREE.Vector3(-side * (rear ? .32 : .38), 1, .48));
    const fingers = grip(joint);
    const ankle = new THREE.Vector3(side * (rear ? .21 : .13), rear ? -.402 : -.22, rear ? -.32 : -.61);
    const hand = joint('Hand');
    const restHand = hand.quaternion.clone();
    return { arm, aim, step, fingers, ankle, hand, restHand };
  });
  model.rotation.y = Math.PI;
  model.scale.setScalar(scale);
  model.position.set(hips.x, -hips.y, hips.z).multiplyScalar(scale);
  group.add(model, legs, headPivot);

  let nearby = true;
  function setDetail(close: boolean) {
    if (nearby === close) return;
    nearby = close;
    for (const object of closeDetails) object.visible = close;
  }

  function sync(walkFeet?: THREE.Vector3[], ejected = false) {
    if (harness) harness.visible = nearby && !walkFeet && !ejected;
    // Convert the -Z cockpit control into the avatar's +Z coordinate frame.
    swing.copy(headPivot.quaternion);
    swing.x *= -1;
    swing.z *= -1;
    head.quaternion.copy(restHead).multiply(swing);
    for (let i = 0; i < chains.length; i++) {
      const { arm, aim, step, fingers, ankle, hand, restHand } = chains[i];
      target.copy(arm.glove.position);
      target.z += .055;
      if (rear && !walkFeet && arm.glove.position.y < .32) {
        target.y += .028;
        target.x += arm.side * .018;
      }
      target.set(-target.x, target.y, -target.z).divideScalar(scale).add(hips);
      aim(target, false);
      hand.quaternion.copy(restHand);
      hand.rotateY(arm.glove.rotation.z * .6);
      if (nearby) {
        for (const { segment, rest, axis, flexion } of fingers) {
          segment.quaternion.copy(rest);
          segment.rotateOnAxis(axis, -arm.fingers.rotation.x * flexion / 2.35);
        }
      }
      target.copy(walkFeet?.[i] ?? ankle);
      if (!walkFeet) target.applyQuaternion(legs.quaternion);
      target.set(-target.x, target.y, -target.z).divideScalar(scale).add(hips);
      step(target, true);
    }
  }
  sync();
  return { group, legs, headPivot, arms, scarfMeshes: [], sync, setDetail, standingHeight: hips.y * scale };
}

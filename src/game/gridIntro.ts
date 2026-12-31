import * as THREE from 'three';
import { poseArm } from './driverAnimation';
import { CREW_SHOT, gridDuration, gridShot } from './gridTiming';
import type { KartRig } from './kartModel';
import type { RacerEntity } from './physics';

const up = new THREE.Vector3(0, 1, 0);
const delta = new THREE.Vector3();
const hand = new THREE.Vector3();
const ease = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

function connect(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  delta.subVectors(b, a);
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.scale.y = delta.length();
  mesh.quaternion.setFromUnitVectors(up, delta.normalize());
}

/** The imported seated boots are one rigid mesh. Use articulated legs only on the grid. */
function walkingRig(kart: KartRig, passenger: boolean, joint: THREE.BufferGeometry,
  sleeve: THREE.BufferGeometry, shadow: THREE.MeshBasicMaterial, disc: THREE.BufferGeometry) {
  const avatar = passenger ? kart.rearAvatar : kart.driverAvatar;
  const feet = [new THREE.Vector3(), new THREE.Vector3()];
  const body = passenger ? kart.gunnerGroup : kart.driverGroup;
  const arms = passenger ? kart.gunnerArms : kart.driverArms;
  const seated = body.getObjectByName('seatedLegs')!;
  const head = passenger ? kart.gunnerHeadPivot : kart.headPivot;
  const seat = body.position.clone();
  const legs = new THREE.Group();
  const shade = new THREE.Mesh(disc, shadow);
  shade.rotation.x = -Math.PI / 2;
  kart.root.add(shade);
  body.add(legs);
  const limbs = arms.map(arm => {
    const thigh = new THREE.Mesh(sleeve, arm.upper.material);
    const shin = new THREE.Mesh(sleeve, arm.upper.material);
    const knee = new THREE.Mesh(joint, arm.upper.material);
    const shoe = new THREE.Mesh(joint, arm.fingers.material);
    knee.scale.setScalar(0.071);
    shoe.scale.set(0.089, 0.073, 0.16);
    legs.add(thigh, shin, knee, shoe);
    return { thigh, shin, knee, shoe, hip: new THREE.Vector3(arm.side * 0.112, 0.045, 0), arm };
  });
  const ankle = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const scale = body.scale.y;
  function restore() {
    body.position.copy(seat);
    body.rotation.set(0, 0, 0);
    seated.visible = true;
    legs.visible = shade.visible = false;
  }

  function pose(seconds: number, outside: number, reduced: boolean) {
    const age = seconds - (passenger ? 0.14 : 0);
    if (age >= 2.46) return;
    const walk = THREE.MathUtils.clamp(age / 1.42, 0, 1);
    const step = walk * 6;
    const phase = step * Math.PI;
    const stride = ease(walk, 0, 0.08) * (1 - ease(walk, 0.89, 1));
    const jump = THREE.MathUtils.clamp((age - 1.47) / 0.84, 0, 1);
    const travel = ease(jump, 0.05, 0.98);
    const arc = 4 * jump * (1 - jump);
    const crouch = ease(age, 1.28, 1.46) * (1 - ease(age, 1.46, 1.61));
    const settle = Math.sin(Math.PI * THREE.MathUtils.clamp((age - 2.31) / 0.15, 0, 1));
    const bounce = reduced ? 0 : 0.033 * Math.sin(phase) ** 2 * stride;
    const standing = ((avatar?.standingHeight ?? 0.535) + bounce - crouch * 0.11) * scale;
    const distance = mix(passenger ? 3.86 : 3.58, 1.45, walk);
    const offset = passenger ? 0.46 : -0.32;
    body.position.set(outside * distance * (1 - travel),
      mix(standing, seat.y, travel) + arc * (passenger ? 1.05 : 0.91) - settle * 0.045,
      seat.z + offset * (1 - walk) * (1 - travel));
    body.rotation.set(-0.08 * stride - 0.22 * crouch - 0.18 * arc,
      outside * Math.PI * 0.5 * (1 - ease(jump, 0.12, 0.91)),
      reduced ? 0 : Math.sin(phase) * 0.045 * stride);
    head.rotation.set(0.09 * arc, -outside * 0.19 * (1 - travel), 0);
    shade.position.set(body.position.x, 0.012, body.position.z);
    shade.scale.setScalar(scale * (1 - arc * 0.45));
    shade.visible = travel < 0.48;
    seated.visible = jump >= 0.78;
    legs.visible = !avatar && !seated.visible;

    for (const { thigh, shin, knee, shoe, hip, arm } of limbs) {
      // Each planted foot travels backwards relative to the pelvis at walking speed.
      const cycle = (step + (arm.side > 0 ? 1 : 0)) % 2;
      const swing = cycle >= 1;
      const lift = swing ? Math.sin((cycle - 1) * Math.PI) : 0;
      const reach = (swing ? 0.5 - ease(cycle, 1, 2) : cycle - 0.5) * stride;
      const tuck = ease(jump, 0.04, 0.53);
      const strideLength = ((passenger ? 3.86 : 3.58) - 1.45) / (6 * scale);
      ankle.set(hip.x, mix(0.077 - standing / scale + lift * 0.135 * stride, -0.04, tuck),
        mix(reach * strideLength, passenger ? -0.2 : -0.32, tuck));
      feet[arm.side < 0 ? 0 : 1].copy(ankle);
      delta.subVectors(ankle, hip);
      const fold = Math.sqrt(Math.max(0.0005, 0.278 ** 2 - delta.lengthSq() * 0.25));
      delta.normalize();
      bend.set(0, 0, -1).addScaledVector(delta, delta.z).normalize();
      knee.position.copy(hip).lerp(ankle, 0.5).addScaledVector(bend, fold);
      connect(thigh, hip, knee.position);
      connect(shin, knee.position, ankle);
      shoe.position.copy(ankle);
      shoe.position.z -= 0.045;
      shoe.rotation.x = -lift * stride * 0.32;
      // animateDriver supplied the exact steering and rail targets earlier this frame.
      hand.set(arm.side * (0.30 + 0.15 * arc), -0.09 + 0.49 * arc + 0.045 * stride,
        -0.045 - reach * 0.4 - 0.15 * arc).lerp(arm.glove.position, ease(jump, 0.53, 1));
      poseArm(arm, hand, 0.36 * (1 - travel));
    }
    avatar?.sync(seated.visible ? undefined : feet);
  }
  return { pose, restore, dispose() { restore(); legs.removeFromParent(); shade.removeFromParent(); } };
}

/** Timeline sampled in grid order, independently of physics or frame rate. */
export class GridIntro {
  private readonly joint = new THREE.SphereGeometry(1, 12, 8);
  private readonly sleeve = new THREE.CylinderGeometry(0.071, 0.078, 1, 10);
  private readonly disc = new THREE.CircleGeometry(0.31, 18);
  private readonly shadow = new THREE.MeshBasicMaterial({ color: 0x10151c, transparent: true, opacity: 0.36, depthWrite: false });
  private readonly crews: ReturnType<typeof walkingRig>[] = [];
  private readonly aim = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();

  constructor(private racers: RacerEntity[], private rigs: Map<string, KartRig>) {
    for (const racer of racers) {
      const rig = rigs.get(racer.id)!;
      for (const rear of [false, true]) this.crews.push(walkingRig(rig, rear, this.joint, this.sleeve, this.shadow, this.disc));
    }
  }

  resetPose() { for (const rider of this.crews) rider.restore(); }

  update(time: number, camera: THREE.PerspectiveCamera, reduced: boolean) {
    const count = this.racers.length;
    const index = gridShot(time, count);
    for (let i = 0; i < count; i++) {
      const age = time - i * CREW_SHOT;
      const outside = Math.sign(this.racers[i].lat) || 1;
      this.crews[2 * i].pose(age, outside, reduced);
      this.crews[2 * i + 1].pose(age, outside, reduced);
    }
    const racer = index < 0 ? this.racers.find(r => r.isPlayer) ?? this.racers[0] : this.racers[index];
    const root = this.rigs.get(racer.id)!.root;
    const side = Math.sign(racer.lat) || 1;
    const narrow = Math.min(1, camera.aspect / 1.52);
    if (index < 0) {
      // Rear establishing shot eases toward the local player's chase position.
      const t = reduced ? 1 : ease(time, count * CREW_SHOT, gridDuration(count));
      this.eye.set(-racer.lat * (1 - t), mix(4.2, 2.25, t), mix(8, 5.3, t));
      this.aim.set(-racer.lat * (1 - t), 0.9, mix(-1, -12, t));
      camera.fov = 57;
    } else {
      const age = time - index * CREW_SHOT;
      const t = reduced ? 0 : ease(age, 0, 2.5);
      this.eye.set(side * (0.82 + t * 2.45), 1.44 + t * 0.76, -3.26 + t * 1.41);
      this.aim.set(side * (1.38 - t * 1.38), 0.78 + 0.27 * Math.sin(t * Math.PI), 0.08);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.56 / narrow));
    }
    camera.up.copy(up);
    camera.position.copy(root.localToWorld(this.eye));
    camera.lookAt(root.localToWorld(this.aim));
    camera.updateProjectionMatrix();
    return index;
  }

  dispose() {
    this.crews.forEach(rider => rider.dispose());
    this.joint.dispose();
    this.sleeve.dispose();
    this.disc.dispose();
    this.shadow.dispose();
  }
}

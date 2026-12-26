import * as THREE from 'three';
import type { KartRig } from './kartModel';
import type { RacerEntity } from './physics';
import { KART_WHEELS, steeringAngles, wheelRotation } from './raceTuning';
import { roadToWorld, sampleTrack } from './trackMath';

const ground = new THREE.Vector3();
const origin = new THREE.Vector3();
const up = new THREE.Vector3();

/** Keep tires on the road normally, or fold wheels into glowing hover pods when flying on the Air map. */
export function updateKartWheels(rig: KartRig, racer: RacerEntity, airborneHover = false, time = 0): void {
  const [left, right] = steeringAngles(racer.steer, racer.speed);
  rig.wheelPivots[0].rotation.y = left;
  rig.wheelPivots[1].rotation.y = right;
  rig.steeringWheel.rotation.z = -racer.steer * 0.65;
  rig.wheelGroup.rotation.copy(rig.bodyGroup.rotation);
  rig.wheelGroup.position.copy(rig.bodyGroup.position);
  if (!airborneHover && !racer.crash && racer.flipTimer <= 0) {
    rig.wheelGroup.rotation.x = 0;
    rig.wheelGroup.rotation.z = 0;
    rig.wheelGroup.position.y = 0;
  }
  const sp = sampleTrack(racer.s);
  const base = roadToWorld(racer.s, racer.lat, 0);
  origin.set(base.x, base.y, base.z);
  up.set(sp.up.x, sp.up.y, sp.up.z);
  const yaw = rig.wheelGroup.rotation.y;
  KART_WHEELS.forEach((wheel, i) => {
    const spinner = rig.wheelSpinners[i];
    spinner.rotation.order = 'ZYX';
    spinner.rotation.x = airborneHover
      ? time * 24 + i * 0.8
      : wheelRotation(racer.distanceTraveled, rig.wheelRadii[i]);
    spinner.rotation.z = airborneHover ? -rig.wheelSides[i] * Math.PI * 0.44 : 0;

    if (rig.hoverThrusters[i]) {
      rig.hoverThrusters[i].visible = airborneHover && !racer.crash;
      if (airborneHover) {
        const pulse = 0.86 + 0.24 * Math.sin(time * 36 + i * 1.9);
        rig.hoverThrusters[i].scale.set(1, pulse, 1);
      }
    }

    if (airborneHover) {
      rig.wheelPivots[i].position.y = rig.wheelRadii[i] * 0.82;
    } else {
      const x = wheel.x * Math.cos(yaw) + wheel.z * Math.sin(yaw);
      const z = wheel.z * Math.cos(yaw) - wheel.x * Math.sin(yaw);
      const p = roadToWorld(racer.s - z, racer.lat + x, 0);
      const height = ground.set(p.x, p.y, p.z).sub(origin).dot(up);
      rig.wheelPivots[i].position.y = rig.wheelRadii[i] + Math.max(-0.08, Math.min(0.08, height));
    }
  });
}

import * as THREE from 'three';
import type { CombatMove } from './catalog';
import type { CombatProps } from './combatProps';
import type { RacerEntity } from './physics';
import { WALL_HALF_WIDTH, roadToWorld, sampleTrack } from './trackMath';

/** Race-clock instructions shared by online play and replay seeking. */
export interface FlightEvent {
  move: CombatMove;
  phase: 'launch' | 'bank' | 'skip' | 'contact' | 'catch' | 'intercept' | 'expire';
  attackId: string;
  at: number;
  aim: number;
  missileId?: string;
}

const up = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();
export const BANK_TIME = 0.53;
export const RETURN_TIME = 1.32;
export const FLIGHT_LIFE = { interceptor: 4, skipDisc: 2.1, railReturn: RETURN_TIME };
export const FLIGHT_COLOR = { interceptor: 0x38bdf8, skipDisc: 0x67e8f9, railReturn: 0xfacc15 };

/** A rail shot commits to a catch lane at the bank. Turning away forfeits the refund.
 * Longitudinal travel on return follows the owner so braking remains a valid tactic. */
export class CombatFlight {
  readonly hits = new Set<string>();
  readonly mesh: THREE.Group;
  readonly marker?: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  bankLane?: number;
  skipAt?: number;
  skippedTrap?: string;
  warned = false;
  lastTrail = -1;
  s: number;
  lat: number;

  constructor(
    readonly start: FlightEvent,
    readonly ownerId: string,
    public origin: number,
    readonly lane: number,
    props: CombatProps,
  ) {
    this.s = origin;
    this.lat = lane;
    this.mesh = props.create(start.move);
    if (start.move === 'railReturn') {
      this.marker = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 24),
        new THREE.MeshBasicMaterial({ color: FLIGHT_COLOR.railReturn, side: THREE.DoubleSide }));
    }
  }

  place(now: number, owner: RacerEntity, hover: number, reduced: boolean) {
    const age = Math.max(0, now - this.start.at);
    const move = this.start.move;
    let lift = .64;
    if (move === 'interceptor') {
      const angle = reduced ? 0 : age * 3.8;
      this.s = owner.s + Math.sin(angle) * 1.35;
      this.lat = owner.lat + Math.cos(angle) * 1.35;
      lift = 2.35 + (reduced ? 0 : Math.sin(age * 6) * .12);
    } else if (move === 'skipDisc') {
      this.s = this.origin + 88 * age;
      const jump = this.skipAt === undefined ? 0 : THREE.MathUtils.clamp((now - this.skipAt) / .26, 0, 1);
      lift += Math.sin(jump * Math.PI) * 1.25;
    } else {
      const rail = Math.sign(this.start.aim) * (WALL_HALF_WIDTH - .42);
      const bankS = this.origin + 86 * BANK_TIME;
      const returning = age >= BANK_TIME;
      const u = returning ? Math.min(1, (age - BANK_TIME) / (RETURN_TIME - BANK_TIME)) : age / BANK_TIME;
      const catchLane = this.bankLane ?? owner.lat;
      this.s = returning ? THREE.MathUtils.lerp(bankS, owner.s, u) : this.origin + 86 * age;
      this.lat = returning ? THREE.MathUtils.lerp(rail, catchLane, u) : THREE.MathUtils.lerp(this.lane, rail, u);
      const markerS = returning ? owner.s + 2 : bankS;
      this.marker!.position.copy(roadToWorld(markerS, returning ? catchLane : rail, .12 + hover));
      this.marker!.quaternion.setFromUnitVectors(up, normal.copy(sampleTrack(markerS).up).normalize());
      this.marker!.rotateX(-Math.PI / 2);
    }
    this.mesh.position.copy(roadToWorld(this.s, this.lat, lift + hover));
    this.mesh.quaternion.setFromUnitVectors(up, normal.copy(sampleTrack(this.s).up).normalize());
    if (!reduced) this.mesh.rotateY(age * (move === 'interceptor' ? 3.8 : 23));
  }

  dispose() {
    this.mesh.removeFromParent();
    this.marker?.removeFromParent();
    this.marker?.geometry.dispose();
    this.marker?.material.dispose();
  }
}

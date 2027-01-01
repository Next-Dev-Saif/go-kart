import * as THREE from 'three';
import { FINISH_S, WALL_HALF_WIDTH, roadToWorld, sampleTrack } from './trackMath';
import type { RacerEntity } from './physics';

export type RoundKind = 'ice' | 'mine' | 'oil' | 'gatling';
export interface Round {
  kind: RoundKind;
  endS: number;
  endLat: number;
}
export interface Shot {
  eventId: string;
  ownerId: string;
  s: number;
  lat: number;
  round: Round;
}

const config = {
  ice: { duration: .76, color: 0x72ebff, radius: 1.65 },
  mine: { duration: .58, color: 0xff386c, radius: 4.6 },
  oil: { duration: .31, color: 0x9764ff, radius: 2.3 },
  gatling: { duration: .23, color: 0xffbf42, radius: 1.28 },
};

const lane = (x: number) => THREE.MathUtils.clamp(x, .35 - WALL_HALF_WIDTH, WALL_HALF_WIDTH - .35);

/** A mine predicts once at release. The landing ring stays put if the rival dodges. */
export function aimRound(kind: RoundKind, racer: RacerEntity, racers: RacerEntity[], eventId: string): Shot {
  const s = racer.s + (kind === 'oil' ? -2.4 : 2.4);
  let lat = racer.lat;
  let endS = s + 76;
  let endLat = lane(lat + racer.steer * 3.5);
  if (kind === 'mine') {
    const rival = racers.filter(r => r !== racer && !r.finished && !r.crash && !r.phaseTimer &&
      r.s > s && r.s < s + 42 && Math.abs(r.lat - lat) < 4.5).sort((a,b) => a.s - b.s)[0];
    endS = rival ? rival.s + rival.speed * config.mine.duration : s + 39;
    endLat = rival?.lat ?? endLat;
  } else if (kind === 'oil') {
    endS = Math.max(0, s - 13);
    endLat = lane(lat - racer.steer * 3);
  } else if (kind === 'gatling') {
    endS = s + 52;
    endLat = lane(lat + racer.steer * 2);
    lat += Math.floor(racer.gatlingTimer / .16) % 2 ? .54 : -.54;
  }
  return { eventId, ownerId: racer.id, s, lat, round: { kind, endS: Math.min(FINISH_S, endS), endLat } };
}

interface Flying {
  shot: Shot;
  start: number;
  body: THREE.Group;
  ring?: THREE.Mesh;
  previous: number;
  arc: number;
}

/** Shared geometry, one simulation clock, no per-round skeleton or animation mixer. */
export class AttackRounds {
  private active = new Map<string, Flying>();
  private shard = new THREE.OctahedronGeometry(.29);
  private orb = new THREE.IcosahedronGeometry(.42, 1);
  private trail = new THREE.CylinderGeometry(.012, .095, 1, 6).rotateX(Math.PI / 2);
  private marker = new THREE.RingGeometry(4.3, 4.6, 36).rotateX(-Math.PI / 2);
  private colors = new Map<RoundKind, THREE.MeshBasicMaterial>();
  private core = new THREE.MeshBasicMaterial({color: 0xfff9db, toneMapped: false});
  private up = new THREE.Vector3(0, 1, 0);
  private aim = new THREE.Vector3();

  constructor(private scene: THREE.Scene,
    private model: (ownerId: string, weapon: 'mine' | 'ice') => THREE.Group | undefined) {}

  add(shot: Shot, start: number, lift: number) {
    if (this.active.has(shot.eventId)) return;
    const { kind, endS, endLat } = shot.round;
    let mat = this.colors.get(kind);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({color: config[kind].color, toneMapped: false, side: THREE.DoubleSide});
      this.colors.set(kind, mat);
    }
    const body = new THREE.Group();
    const prop = kind === 'mine' || kind === 'ice' ? this.model(shot.ownerId, kind)?.clone() : undefined;
    const head = prop ?? new THREE.Mesh(kind === 'mine' ? this.orb : this.shard, kind === 'gatling' ? this.core : mat);
    head.visible = true;
    head.position.set(0,0,0);
    head.rotation.set(0,0,0);
    if (kind === 'mine') head.scale.setScalar(1.45);
    if (kind === 'gatling') head.scale.set(.29,.29,2.4);
    if (kind === 'ice') {
      head.rotation.x = Math.PI / 2;
      head.scale.set(1.3, 2.85, 1.3);
    }
    body.add(head);
    for (const offset of kind === 'oil' ? [-1.4,-.65,0,.65,1.4] : [0]) {
      const streak = new THREE.Mesh(this.trail, mat);
      streak.scale.z = kind === 'gatling' ? 5 : 2.8;
      streak.position.set(offset,0,-streak.scale.z/2);
      if (kind === 'oil') streak.scale.x = streak.scale.y = 2;
      body.add(streak);
    }
    const ring = kind === 'mine' ? new THREE.Mesh(this.marker, mat) : undefined;
    if (ring) {
      ring.position.copy(roadToWorld(endS, endLat, lift + .13));
      ring.quaternion.setFromUnitVectors(this.up, this.aim.copy(sampleTrack(endS).up));
      this.scene.add(ring);
    }
    let arc = 0;
    if (kind === 'mine') {
      arc = 5.8;
      for (let d = shot.s; d <= endS; d += 2) {
        if (sampleTrack(d).isTunnel) { arc = 2; break; }
      }
    }
    body.position.copy(roadToWorld(shot.s, shot.lat, lift + .84));
    this.scene.add(body);
    this.active.set(shot.eventId, { shot, start, body, ring, previous: 0, arc });
  }

  remove(id: string) {
    const actor = this.active.get(id);
    actor?.body.removeFromParent();
    actor?.ring?.removeFromParent();
    this.active.delete(id);
  }

  step(now: number, lift: number, racers: RacerEntity[], replay: boolean,
       onEnd: (shot: Shot, s: number, lat: number, hits: RacerEntity[]) => void) {
    for (const [id, actor] of this.active) {
      const { shot, body, previous } = actor;
      const { kind, endS, endLat } = shot.round;
      const { duration, radius } = config[kind];
      const t = THREE.MathUtils.clamp((now - actor.start) / duration, 0, 1);
      const s = THREE.MathUtils.lerp(shot.s, endS, t);
      const lat = THREE.MathUtils.lerp(shot.lat, endLat, t);
      const arc = actor.arc;
      const height = lift + .84 + Math.sin(t * Math.PI) * arc;
      body.position.copy(roadToWorld(s, lat, height));
      const distance = Math.max(1, Math.abs(endS - shot.s));
      body.lookAt(this.aim.copy(roadToWorld(s + (kind === 'oil' ? -1 : 1),
        lat + (endLat - shot.lat) / distance, height + Math.cos(t * Math.PI) * Math.PI * arc / distance)));
      if (kind === 'mine') body.children[0].rotation.y = t * Math.PI * 5;
      actor.previous = t;
      const owner = racers.find(r => r.id === shot.ownerId);
      if (replay || !owner || !(owner.isPlayer || owner.isAI)) {
        if (t >= 1) this.remove(id);
        continue;
      }
      if (kind === 'mine' && t < 1) continue;
      const from = THREE.MathUtils.lerp(shot.s, endS, previous);
      const hits = racers.filter(r => {
        if (r === owner || r.finished || r.crash || r.phaseTimer) return false;
        if (kind === 'mine') return Math.hypot(r.s - s, r.lat - lat) <= radius;
        return r.s >= Math.min(from,s) - 1.5 && r.s <= Math.max(from,s) + 1.5 && Math.abs(r.lat - lat) < radius;
      });
      if (!hits.length && t < 1) continue;
      if (kind !== 'mine') hits.sort((a,b) => Math.abs(a.s-from) - Math.abs(b.s-from)).splice(1);
      this.remove(id);
      onEnd(shot, s, lat, hits);
    }
  }

  clear() {
    for (const id of this.active.keys()) this.remove(id);
  }

  dispose() {
    this.clear();
    for (const part of [this.shard, this.orb, this.trail, this.marker, this.core, ...this.colors.values()]) part.dispose();
  }
}

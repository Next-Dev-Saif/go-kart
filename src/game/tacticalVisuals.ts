import * as THREE from 'three';
import { roadToWorld, sampleTrack } from './trackMath';
import { clampLane, decoyLane, frostLane, lifetime, smokeCenter, waveRadius, type TacticEvent } from './tactics';
import type { RacerEntity } from './physics';
import type { ProceduralTexturePack } from './textures';

const up = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();
const end = new THREE.Vector3();
const colors = {
  smoke: 0xb6a6da, snare: 0xff2553, airCannon: 0xcaff69, pitDrone: 0x34ff89, nitro: 0xff9900,
  burst: 0xff5238, plate: 0x4bddff, convoy: 0x3affcc, sling: 0xc084fc, gates: 0xff7b12,
  salvo: 0xff495a, frost: 0x7deaff, markLane: 0xff422f,
};

function setRoad(obj: THREE.Object3D, s: number, lane: number, lift: number) {
  const sample = sampleTrack(s);
  obj.position.copy(roadToWorld(s, lane, lift));
  obj.quaternion.setFromUnitVectors(up, normal.copy(sample.up).normalize());
}

function connect(obj: THREE.Object3D, a: ReturnType<typeof roadToWorld>, b: ReturnType<typeof roadToWorld>) {
  obj.position.copy(a);
  end.copy(b);
  obj.scale.z = obj.position.distanceTo(end);
  obj.lookAt(end);
  obj.position.lerp(end, .5);
}

/** Renderer-local geometry shared across all active effects. The asset pack owns GLBs. */
export class TacticalVisuals {
  private readonly ring = new THREE.RingGeometry(.91, 1, 36).rotateX(-Math.PI / 2);
  private readonly beam = new THREE.BoxGeometry(1, 1, 1);
  private readonly shell = new THREE.SphereGeometry(.36, 12, 8);
  private readonly groups = new Map<string, THREE.Group>();
  private readonly materials = new Map<string, THREE.MeshBasicMaterial>();
  private readonly smoke: THREE.SpriteMaterial;

  constructor(private scene: THREE.Scene, private textures: ProceduralTexturePack) {
    this.smoke = new THREE.SpriteMaterial({ map: textures.cloudMap, color: colors.smoke,
      transparent: true, opacity: .48, depthWrite: false });
  }

  add(event: TacticEvent) {
    const { move, id } = event;
    this.remove(id);
    const root = new THREE.Group();
    this.groups.set(id, root);
    this.scene.add(root);
    let mat = this.materials.get(move);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colors[move], side: THREE.DoubleSide, toneMapped: false,
        transparent: true, opacity: move === 'frost' || move === 'plate' ? .5 : .93, depthWrite: false });
      this.materials.set(move, mat);
    }
    const mesh = (geo: THREE.BufferGeometry, width = 1, height = 1) => {
      const object = new THREE.Mesh(geo, mat);
      object.scale.set(width, height, width);
      root.add(object);
    };
    const prop = (name: Parameters<ProceduralTexturePack['combatProps']['create']>[0]) => root.add(this.textures.combatProps.create(name));
    switch (move) {
      case 'smoke':
        prop('smoke');
        for (let i = 0; i < 6; i++) root.add(new THREE.Sprite(this.smoke));
        break;
      case 'snare': prop('snare'); mesh(this.beam, .12, .18); break;
      case 'convoy': prop('convoy'); prop('convoy'); break;
      case 'pitDrone': prop('pitDrone'); break;
      case 'gates':
        for (let i = 0; i < 2; i++) {
          mesh(this.beam, .28, 2.5);
          mesh(this.beam, .28, 2.5);
          mesh(this.beam, .11, .07);
        }
        break;
      case 'salvo':
        for (let i = 0; i < 2; i++) { mesh(this.ring, 2.05); mesh(this.shell); }
        break;
      case 'frost': for (let i = 0; i < 14; i++) mesh(this.beam, 2.95, .055); break;
      case 'markLane': mesh(this.ring, 1.8); mesh(this.beam, .2, .05); break;
      case 'airCannon': mesh(this.ring); break;
      case 'plate':
        if (event.phase === 'deflect') mesh(this.shell);
        else mesh(this.beam, 3.3, 1.4);
        break;
      case 'burst': case 'sling': mesh(this.beam, .095, .095); break;
    }
  }

  draw(e: TacticEvent, age: number, owner: RacerEntity, target: RacerEntity | undefined,
       lift: number, eye: THREE.Vector3, reduced: boolean) {
    const root = this.groups.get(e.id);
    if (!root) return;
    const c = root.children;
    const { s, lat, aim, move } = e;
    const floor = lift + .11;
    switch (move) {
      case 'smoke': {
        const center = smokeCenter(e, age);
        setRoad(c[0], center, lat, lift + .4);
        c[0].rotateZ(Math.PI / 2);
        for (let i = 1; i < c.length; i++) {
          const scale = Math.max(0, Math.min(1, (age - .36) * 3, lifetime.smoke - age));
          c[i].position.copy(roadToWorld(center + (i - 3.5) * 2.6, lat + Math.sin(i) * .62, lift + 1.18));
          c[i].scale.set(7.2 * scale, 3.2 * scale, 1);
        }
        break;
      }
      case 'snare':
        setRoad(c[0], s, lat - 1.75 * aim, floor + .16);
        connect(c[1], roadToWorld(s, lat - 1.75, floor + .3), roadToWorld(s, lat + 1.75, floor + .3));
        break;
      case 'airCannon':
        setRoad(c[0], s + age * 92, lat, lift + .8);
        c[0].rotateX(Math.PI / 2);
        c[0].scale.setScalar(waveRadius(age * 92));
        break;
      case 'pitDrone':
        setRoad(c[0], owner.s - .8, owner.lat - 1.1, lift + 2 + (reduced ? 0 : Math.sin(age * 6) * .12));
        break;
      case 'convoy':
        c.forEach((kart, i) => {
          const lane = THREE.MathUtils.lerp(owner.lat, decoyLane(owner.lat, i ? 1 : -1), Math.min(1, age * 3));
          setRoad(kart, owner.s + .8, lane, lift + .65);
          kart.lookAt(end.copy(roadToWorld(owner.s + 3, lane, lift + .65)));
        });
        break;
      case 'gates':
        for (let i = 0; i < 2; i++) {
          const station = s + 12 + i * 15;
          setRoad(c[i * 3], station, lat - 2, lift + 1.25);
          setRoad(c[i * 3 + 1], station, lat + 2, lift + 1.25);
          connect(c[i * 3 + 2], roadToWorld(station, lat - 2, floor), roadToWorld(station, lat + 2, floor));
        }
        break;
      case 'frost':
        c.forEach((piece, i) => {
          const d = i * 5;
          const tip = Math.min(d + 5, age * 92);
          piece.visible = tip > d;
          if (piece.visible) connect(piece, roadToWorld(s + d, frostLane(e, d), floor),
            roadToWorld(s + tip, frostLane(e, tip), floor));
        });
        break;
      case 'plate':
        if (e.phase === 'deflect') {
          const t = age / .58;
          setRoad(c[0], s + t * 7, lat, lift + 1 + 10 * t - 6 * t * t);
          c[0].scale.setScalar(1 - t);
          break;
        }
        connect(c[0], roadToWorld(owner.s + 2, owner.lat, lift + .95),
          roadToWorld(owner.s + 2.2, owner.lat, lift + .95));
        break;
      case 'salvo':
        for (let i = 0; i < 2; i++) {
          const u = Math.min(1, age / lifetime.salvo);
          const lane = i * aim * 4.4;
          setRoad(c[i * 2], s + 54, lane, floor);
          setRoad(c[i * 2 + 1], s + 54 * u, THREE.MathUtils.lerp(lat, lane, u), lift + .65 + Math.sin(Math.PI * u) * 8);
        }
        break;
      case 'markLane':
        if (target) {
          setRoad(c[0], target.s + 3, lat, floor);
          connect(c[1], roadToWorld(target.s - 3, lat, floor), roadToWorld(target.s + 10, lat, floor));
        }
        break;
      case 'burst': case 'sling':
        c[0].visible = move === 'sling' || age % .27 < .09;
        connect(c[0], roadToWorld(owner.s + 1.6, owner.lat, lift + .85),
          roadToWorld(target?.s ?? owner.s + 40, target?.lat ?? clampLane(owner.lat), lift + .85));
        break;
    }
    root.visible = !!c.length && c[0].position.distanceToSquared(eye) < 210 ** 2;
  }

  remove(id: string) {
    this.groups.get(id)?.removeFromParent();
    this.groups.delete(id);
  }

  clear() {
    for (const key of this.groups.keys()) this.remove(key);
  }

  dispose() {
    this.clear();
    for (const resource of [this.ring, this.beam, this.shell, this.smoke, ...this.materials.values()]) resource.dispose();
  }
}

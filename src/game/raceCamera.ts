import * as THREE from 'three';
import type { RacerEntity } from './physics';
import { WALL_HALF_WIDTH, roadToWorld, sampleTrack } from './trackMath';
import type { CameraStyle } from './GameEngine';

export interface CameraComfort { reducedMotion: boolean; stableHorizon: boolean; shake: boolean }
const damping = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Close chase with a track corridor constraint and solid-world boom collision. */
export class RaceCamera {
  private position = new THREE.Vector3();
  private look = new THREE.Vector3();
  private target = new THREE.Vector3();
  private aim = new THREE.Vector3();
  private anchor = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private ray = new THREE.Raycaster();
  private hits: THREE.Intersection[] = [];
  private world: THREE.Object3D | null = null;
  private solids: THREE.Object3D[] = [];
  private initialized = false;

  reset(): void { this.initialized = false; }

  /** Cache only solid non-instanced scenery, excluding pickup/VFX meshes. */
  private bindWorld(world: THREE.Object3D): void {
    if (world === this.world) return;
    this.world = world;
    this.solids = [];
    world.updateMatrixWorld(true);
    world.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (materials.some(m => m.transparent || m.type === 'ShaderMaterial' || m.side === THREE.BackSide)) return;
      if (mesh.userData.pickup || mesh.parent?.userData.pickup) return;
      this.solids.push(mesh);
    });
  }

  update(camera: THREE.PerspectiveCamera, racer: RacerEntity, style: CameraStyle,
    dt: number, time: number, trauma: number, comfort: CameraComfort, world: THREE.Object3D,
    hoverOffset = 0): void {
    this.bindWorld(world);
    const sp = sampleTrack(racer.s);
    const boost = racer.boostTimer > 0 || racer.napalmTimer > 0 || racer.ramPlowTimer > 0;
    const narrow = camera.aspect < 1.2;
    const hood = style === 'hood';
    const distance = hood ? -0.2 : style === 'far' ? 8.4 : narrow ? 6.1 : 5.3;
    const lookAhead = hood ? 23 : 12;

    // Sample vertical road slope & curvature ahead/behind so the TPP view never dips under hills or loses crests
    const spBehind = sampleTrack(racer.s - distance);
    const spAhead = sampleTrack(racer.s + lookAhead);
    const slope = sp.slope;
    const slopeCurvature = spAhead.slope - spBehind.slope;
    const slopeLift = hood
      ? 0
      : Math.max(0, slope) * 2.4 +
        Math.max(0, -slope) * 1.9 +
        Math.max(0, slopeCurvature) * 3.2 +
        Math.max(0, -slopeCurvature) * 2.6;

    const baseHeight = hood ? 1.62 : style === 'far' ? 3.6 : 2.25;
    const height = baseHeight + hoverOffset + Math.min(1.65, slopeLift);
    const aimHeight =
      (hood ? 0.9 : 0.9 + Math.max(0, slope) * 0.45 - Math.max(0, -slope) * 0.25) + hoverOffset;

    const lateral = Math.max(-WALL_HALF_WIDTH + 0.7, Math.min(WALL_HALF_WIDTH - 0.7,
      racer.lat - (comfort.reducedMotion ? 0 : racer.steer * 0.22)));
    const behind = roadToWorld(racer.s - distance, lateral, height);
    this.target.set(behind.x, behind.y, behind.z);
    const forward = roadToWorld(racer.s + lookAhead, racer.lat + racer.steer * 0.45, aimHeight);
    this.aim.set(forward.x, forward.y, forward.z);
    const center = roadToWorld(racer.s, racer.lat, 1.2 + hoverOffset);
    this.anchor.set(center.x, center.y, center.z);
    // Ray shortens the boom before rails, tunnel supports or terrain can hide the kart.
    this.direction.subVectors(this.target, this.anchor);
    const desiredLength = this.direction.length();
    this.direction.normalize();
    this.ray.set(this.anchor, this.direction);
    this.ray.near = 0.35;
    this.ray.far = desiredLength + 0.25;
    this.hits.length = 0;
    if (!hood) this.ray.intersectObjects(this.solids, false, this.hits);
    const blocked = this.hits.length > 0;
    if (blocked) this.target.copy(this.anchor).addScaledVector(this.direction,
      Math.max(0.4, this.hits[0].distance - 0.4));
    if (!this.initialized) {
      this.position.copy(this.target);
      this.look.copy(this.aim);
      this.initialized = true;
    } else {
      const xzK = damping(blocked || hood ? 30 : 12, dt);
      const yK = damping(blocked || hood ? 30 : 22, dt);
      this.position.x += (this.target.x - this.position.x) * xzK;
      this.position.z += (this.target.z - this.position.z) * xzK;
      this.position.y += (this.target.y - this.position.y) * yK;
      this.look.lerp(this.aim, damping(15, dt));
    }
    // Enforce vertical road clearance so steep downhill/uphill transitions never sink toward asphalt
    const minCamY = spBehind.pos.y + (hood ? 1.45 : 1.55) + hoverOffset;
    if (this.position.y < minCamY) {
      this.position.y = minCamY;
    }
    // Recheck the smoothed boom so lag cannot carry the camera through a wall.
    this.direction.subVectors(this.position, this.anchor);
    this.ray.far = this.direction.length();
    this.ray.set(this.anchor, this.direction.normalize());
    this.hits.length = 0;
    if (!hood) this.ray.intersectObjects(this.solids, false, this.hits);
    if (this.hits.length) this.position.copy(this.anchor).addScaledVector(this.direction,
      Math.max(0.4, this.hits[0].distance - 0.4));
    this.up.set(comfort.stableHorizon || comfort.reducedMotion ? 0 : sp.up.x,
      comfort.stableHorizon || comfort.reducedMotion ? 1 : sp.up.y,
      comfort.stableHorizon || comfort.reducedMotion ? 0 : sp.up.z);
    camera.up.lerp(this.up, damping(10, dt)).normalize();
    const fov = hood ? 65 : 57 + (comfort.reducedMotion ? 0 : Math.min(3, racer.speed / 20) + (boost ? 3 : 0));
    camera.fov += (fov - camera.fov) * damping(6, dt);
    camera.updateProjectionMatrix();
    camera.position.copy(this.position);
    if (comfort.shake && !comfort.reducedMotion) {
      const shake = trauma * trauma * 0.09;
      camera.position.x += Math.sin(time * 53) * shake;
      camera.position.y += Math.sin(time * 67) * shake;
    }
    camera.lookAt(this.look);
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHARACTERS, DEFAULT_CUSTOMIZATION } from './catalog';
import { createRacerEntity } from './physics';
import { RACE_TUNING, REAR_GRIP, steeringAngles, wheelRotation } from './raceTuning';
import { chooseGesture, gestureWeight, isGestureEvent, type GestureContext, type GestureEvent } from './gestures';
import { DriverDirector } from './driverDirector';
import { buildKartRig } from './kartModel';
import { updateKartWheels } from './kartMotion';
import { animateDriver } from './driverAnimation';
import { RaceCamera } from './raceCamera';
import { roadToWorld, sampleTrack } from './trackMath';
import { pickupScale } from './pickupPresentation';
import { ReplayRecorder } from './replay';

const racer = () => createRacerEntity({ id: 'test-driver', name: 'Driver', isPlayer: true, isAI: false, customization: { ...DEFAULT_CUSTOMIZATION }, slotIndex: 0 });
const maps = { carbonMap: null, tireTreadMap: null, suitFabricMap: null, brushedMetalMap: null, contactShadowMap: null };
const gesture: GestureEvent = { racerId: 'test-driver', kind: 'wave', t: 10, duration: 1.8, seed: 42 };
const context: GestureContext = { racerId: 'driver', time: 10, lastAt: -10, steer: 0, curvature: 0, speed: 30, recovering: false, hit: false, finished: false, rivalNearby: true, overtook: true };

function placeRig(rig: ReturnType<typeof buildKartRig>, r: ReturnType<typeof racer>): void {
  const sp = sampleTrack(r.s);
  const p = roadToWorld(r.s, r.lat, 0.02);
  rig.root.position.set(p.x, p.y, p.z);
  rig.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(sp.right.x, sp.right.y, sp.right.z),
    new THREE.Vector3(sp.up.x, sp.up.y, sp.up.z),
    new THREE.Vector3(-sp.tangent.x, -sp.tangent.y, -sp.tangent.z)));
}

test('steering follows a common turn center, mirrors left/right and limits high-speed angle', () => {
  assert.deepEqual(steeringAngles(0, 40), [0, 0]);
  const [outer, inner] = steeringAngles(1, 20);
  assert.ok(inner < outer && outer < 0);
  const radiusDifference = RACE_TUNING.wheelbase / Math.tan(Math.abs(outer)) - RACE_TUNING.wheelbase / Math.tan(Math.abs(inner));
  assert.ok(Math.abs(radiusDifference - RACE_TUNING.frontTrack) < 1e-8);
  const [leftInner, leftOuter] = steeringAngles(-1, 20);
  assert.equal(leftInner, -inner); assert.equal(leftOuter, -outer);
  assert.ok(Math.abs(steeringAngles(1, 60)[1]) < Math.abs(inner));
  assert.deepEqual(steeringAngles(3, 20), steeringAngles(1, 20));
});

test('tire circumference produces one revolution and larger tires spin less', () => {
  assert.ok(Math.abs(wheelRotation(2 * Math.PI * .33, .33) + Math.PI * 2) < 1e-8);
  assert.ok(Math.abs(wheelRotation(20, .38)) < Math.abs(wheelRotation(20, .33)));
  assert.ok(wheelRotation(0, .33) === 0);
});

test('all drivers maintain steering grips and contact independent of chassis roll, including offroad radii', () => {
  for (const character of CHARACTERS) {
    for (const wheelStyle of ['rally', 'offroad'] as const) {
      const r = racer(); r.customization = { ...r.customization, characterId: character.id, wheelStyle };
      r.s = 1750; r.steer = .7; r.speed = 35; r.headingOffset = -.15;
      const rig = buildKartRig(r.customization, maps);
      placeRig(rig, r);
      rig.bodyGroup.rotation.set(.04, r.headingOffset, -.08);
      updateKartWheels(rig, r);
      animateDriver(rig, r, 5);
      assert.equal(rig.wheelGroup.parent, rig.root);
      assert.equal(rig.wheelGroup.rotation.z, 0);
      assert.equal(rig.wheelGroup.rotation.x, 0);
      const radii = rig.wheelRadii;
      assert.ok(Math.abs(radii[0] - .33 * (wheelStyle === 'offroad' ? 1.07 : 1)) < 1e-8);
      rig.root.updateMatrixWorld(true);
      for (const arm of rig.driverArms) {
        const grip = rig.steeringWheel.localToWorld(new THREE.Vector3(arm.side * .138, 0, 0));
        const glove = arm.glove.getWorldPosition(new THREE.Vector3());
        assert.ok(grip.distanceTo(glove) < 1e-7, `${character.id}: hands stay attached to rotating wheel`);
      }
      r.flipTimer = .5; rig.bodyGroup.position.y = 2; rig.bodyGroup.rotation.x = 2;
      updateKartWheels(rig, r);
      assert.equal(rig.wheelGroup.position.y, 2); assert.equal(rig.wheelGroup.rotation.x, 2);
      rig.dispose();
    }
  }
});

test('gesture priorities suppress waves on curves and latch angry reactions through spin recovery', () => {
  assert.equal(chooseGesture(context), 'wave');
  assert.equal(chooseGesture({ ...context, steer: .7 }), null);
  assert.equal(chooseGesture({ ...context, curvature: .01 }), null);
  assert.equal(chooseGesture({ ...context, recovering: true, hit: true }), null);
  assert.equal(chooseGesture({ ...context, lastAt: 9, hit: true }), null);
  assert.equal(chooseGesture({ ...context, hit: true }), 'angry');
  const director = new DriverDirector(); const r = racer(); r.spinTimer = .8; r.hitFlashTimer = .2;
  assert.equal(director.update(r, [r], 10), null);
  r.spinTimer = 0; r.hitFlashTimer = 0;
  assert.equal(director.update(r, [r], 11)?.kind, 'angry');
  assert.equal(director.update(r, [r], 11.1), null);
  director.reset(); assert.equal(director.events.length, 0);
});

test('cosmetic event validation rejects malformed, huge or non-finite data and deduplicates events', () => {
  assert.equal(isGestureEvent(gesture), true);
  for (const invalid of [null, {}, { ...gesture, kind: 'damage' }, { ...gesture, t: NaN }, { ...gesture, duration: Infinity }, { ...gesture, duration: 20 }, { ...gesture, seed: -1 }, { ...gesture, racerId: 'a'.repeat(81) }]) assert.equal(isGestureEvent(invalid), false);
  const director = new DriverDirector(); assert.equal(director.accept(gesture), true); assert.equal(director.accept(gesture), false);
  assert.equal(director.events.length, 1);
});

test('gesture poses are deterministic under backward replay seeking and fade to driving', () => {
  assert.equal(gestureWeight(gesture, 9), 0); assert.equal(gestureWeight(gesture, 12), 0);
  assert.equal(gestureWeight(gesture, 10.6), 1);
  const r = racer(); const rig = buildKartRig(r.customization, maps);
  const snapshot = (time: number) => { animateDriver(rig, r, time, DriverDirector.active([gesture], r.id, time)); return rig.driverArms.map(arm => arm.glove.position.toArray()); };
  const first = snapshot(10.6); snapshot(11.2); snapshot(9); assert.deepEqual(snapshot(10.6), first);
  const recorder = new ReplayRecorder(); recorder.start([r]); recorder.recordGesture(gesture); recorder.recordFrame(12, [r], true);
  assert.deepEqual(recorder.finalize(12)?.gestures, [gesture]);
  rig.dispose();
});

test('pickup lifecycle immediately blocks availability and scales out/in without timing drift', () => {
  assert.equal(pickupScale(0, 0), 1);
  const respawn = 10 + RACE_TUNING.pickupRespawn;
  assert.equal(pickupScale(10, respawn), 1);
  assert.ok(pickupScale(10.1, respawn) > 0 && pickupScale(10.1, respawn) < 1);
  assert.equal(pickupScale(11, respawn), 0);
  assert.equal(pickupScale(respawn, respawn), 0);
  assert.ok(pickupScale(respawn + .18, respawn) > 0);
  assert.equal(pickupScale(respawn + .4, respawn), 1);
  assert.equal(pickupScale(10, respawn, true), 0);
  assert.equal(pickupScale(respawn, respawn, true), 1);
});

test('close camera stays near the kart, resolves a solid boom obstruction and resets cleanly', () => {
  const r = racer(); r.s = 500;
  const camera = new THREE.PerspectiveCamera(57, 16 / 9, .1, 1000);
  const controller = new RaceCamera(); const world = new THREE.Group();
  const comfort = { reducedMotion: true, stableHorizon: true, shake: false };
  controller.update(camera, r, 'chase', 1/60, 1, 1, comfort, world);
  const position = camera.position.clone(); const p = roadToWorld(r.s, r.lat, 1.2); const anchor = new THREE.Vector3(p.x, p.y, p.z);
  assert.ok(camera.position.distanceTo(anchor) < 6 && camera.position.distanceTo(anchor) > 4);
  assert.ok(camera.fov <= 57.01);
  const barrier = new THREE.Mesh(new THREE.SphereGeometry(.7), new THREE.MeshBasicMaterial());
  barrier.position.copy(anchor).lerp(position, .5); const blockedWorld = new THREE.Group(); blockedWorld.add(barrier);
  controller.reset(); controller.update(camera, r, 'chase', 1/60, 1, 0, comfort, blockedWorld);
  assert.ok(camera.position.distanceTo(anchor) < position.distanceTo(anchor) * .6);
  controller.reset(); controller.update(camera, r, 'chase', 1/60, 1, 0, comfort, world);
  assert.ok(camera.position.distanceTo(position) < 1e-7);
  barrier.geometry.dispose(); barrier.material.dispose();
});

test('camera auto-adjusts vertically on steep slopes and tracks hover altitude on Air map', () => {
  const camera = new THREE.PerspectiveCamera(57, 16 / 9, .1, 1000);
  const controller = new RaceCamera();
  const world = new THREE.Group();
  const comfort = { reducedMotion: true, stableHorizon: true, shake: false };

  const rGround = racer();
  rGround.s = 500;
  controller.reset();
  controller.update(camera, rGround, 'chase', 1 / 60, 1, 0, comfort, world, 0);
  const groundY = camera.position.y;

  controller.reset();
  controller.update(camera, rGround, 'chase', 1 / 60, 1, 0, comfort, world, 0.9);
  const hoverY = camera.position.y;
  assert.ok(hoverY - groundY > 0.85 && hoverY - groundY < 0.95, `Expected camera to track ~0.9m hover offset (got ${hoverY - groundY})`);

  // Driving rapidly down/up vertical slopes never drops camera below road-behind clearance
  const rSlope = racer();
  for (let s = 350; s <= 1500; s += 25) {
    rSlope.s = s;
    controller.update(camera, rSlope, 'chase', 0.04, s * 0.01, 0, comfort, world, 0);
    const spBehind = sampleTrack(s - 5.3);
    assert.ok(camera.position.y >= spBehind.pos.y + 1.5, `Camera sank too low at s=${s}: ${camera.position.y} vs behind ${spBehind.pos.y}`);
  }
});

test('both helmet openings expose the eyes across the roster', () => {
  for (const character of CHARACTERS) {
    const rig = buildKartRig({ ...DEFAULT_CUSTOMIZATION, characterId: character.id }, maps);
    rig.root.updateMatrixWorld(true);
    for (const head of [rig.headPivot, rig.gunnerHeadPivot]) {
      for (const side of [-1, 1]) {
        const origin = head.localToWorld(new THREE.Vector3(side * 0.069, -0.011, -1));
        const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, 0, 1));
        const opaque = ray.intersectObject(head).find(hit => !(hit.object as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material.transparent);
        assert.equal(opaque?.object.name, 'racerFace', character.id);
      }
    }
    rig.dispose();
  }
});

test('passenger grips the rails in turns and twists above the hips during throws', () => {
  const r = racer();
  const rig = buildKartRig(r.customization, maps);
  r.steer = 0.85;
  animateDriver(rig, r, 1);
  for (const arm of rig.gunnerArms) {
    const grip = rig.bodyGroup.localToWorld(new THREE.Vector3(arm.side * REAR_GRIP.x, REAR_GRIP.y, REAR_GRIP.z));
    assert.ok(grip.distanceTo(arm.glove.getWorldPosition(new THREE.Vector3())) < 1e-6);
  }
  const foot = new THREE.Vector3(0.134, -0.117, -0.298);
  const planted = rig.gunnerLegs.localToWorld(foot.clone());
  r.weaponAnimKind = 'mine';
  for (const remaining of [0.7, 0.5, 0.3, 0.1]) {
    r.weaponAnimTimer = remaining;
    animateDriver(rig, r, 2 - remaining);
    assert.ok(rig.gunnerLegs.localToWorld(foot.clone()).distanceTo(planted) < 1e-6);
    assert.ok(Math.abs(rig.gunnerHeadPivot.rotation.y) < Math.PI / 2);
  }
  rig.dispose();
});

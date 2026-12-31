import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Mesh, Vector3 } from 'three';
import { CHARACTERS, DEFAULT_CUSTOMIZATION } from './catalog';
import { animateDriver } from './driverAnimation';
import { buildKartRig } from './kartModel';
import { updateKartWheels } from './kartMotion';
import { createRacerEntity } from './physics';
import { loadRacingModels, riderModels } from './racingAssets';

test('local GLBs and anatomical human tandem riders support independent poses, steering, wheel travel and gestures', async t => {
  const fetchAsset = t.mock.method(globalThis, 'fetch', async (url: string) =>
    new Response(await readFile('public' + url)));
  await Promise.all([loadRacingModels(), loadRacingModels()]);
  assert.equal(fetchAsset.mock.callCount(), new Set(Object.values(riderModels)).size);
  const custom = { ...DEFAULT_CUSTOMIZATION, wheelStyle: 'rally' as const };
  const idle = buildKartRig(custom, null);
  for (const [slotIndex, ch] of CHARACTERS.entries()) {
    const customization = { ...custom, characterId: ch.id };
    const r = createRacerEntity({ id: ch.id, name: ch.name, isPlayer: true, isAI: false, customization, slotIndex });
    const rig = buildKartRig(customization, null);
    assert.ok(rig.bodyGroup.getObjectByName('chassis'));
    if (rig.driverAvatar) assert.ok(rig.driverAvatar.group.getObjectByName('Body'));
    else assert.ok(rig.headPivot.getObjectByName('humanHead'));
    if (rig.rearAvatar) assert.ok(rig.rearAvatar.group.getObjectByName('Body'));
    else {
      assert.ok(rig.gunnerHeadPivot.getObjectByName('humanHead'));
      assert.ok(rig.gunnerHeadPivot.getObjectByName('hood'));
      assert.ok(rig.gunnerLegs.getObjectByName('boots'));
    }
    const shell = rig.root.getObjectByName('shell') as Mesh;
    const idleShell = idle.root.getObjectByName('shell') as Mesh;
    assert.deepEqual(shell.geometry.getAttribute('position').array, idleShell.geometry.getAttribute('position').array);
    assert.notEqual(shell.material, idleShell.material);
    r.steer = 0.8;
    r.distanceTraveled = 7;
    updateKartWheels(rig, r);
    animateDriver(rig, r, 1);
    for (const spinner of rig.wheelSpinners) {
      assert.ok(spinner.getObjectByName('rubber'));
      assert.ok(spinner.rotation.x < 0);
    }
    for (const arm of rig.driverArms) {
      const grip = rig.steeringWheel.localToWorld(new Vector3(arm.side * 0.138, 0, 0));
      assert.ok(grip.distanceTo(arm.glove.getWorldPosition(new Vector3())) < 1e-6);
    }
    r.heldWeapon = 'oil';
    animateDriver(rig, r, 2, { kind: 'wave', t: 1.4, duration: 1.8, seed: 3, racerId: r.id });
    assert.ok(rig.driverArms[0].glove.position.y > 0.6);
    assert.ok(rig.gunnerHeadPivot.rotation.y < -0.8);
    assert.equal(idle.gunnerHeadPivot.rotation.y, 0);
    rig.dispose();
  }
  idle.dispose();
});

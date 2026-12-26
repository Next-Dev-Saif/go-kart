import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PerspectiveCamera, Vector3 } from 'three';
import { CHARACTERS, DEFAULT_CUSTOMIZATION } from './catalog';
import { animateDriver } from './driverAnimation';
import { GridIntro } from './gridIntro';
import { CREW_SHOT, gridDuration, gridShot, LIGHTS_SECONDS } from './gridTiming';
import { buildKartRig } from './kartModel';
import { createRacerEntity } from './physics';
import { loadRacingModels } from './racingAssets';

test('every room size has a full shot per kart and a return to chase before lights', () => {
  for (let count = 1; count <= 4; count++) {
    for (let i = 0; i < count; i++) {
      assert.equal(gridShot(i * CREW_SHOT + 2.61, count), i);
    }
    assert.equal(gridShot(gridDuration(count) - 0.5, count), -1);
    assert.equal(gridDuration(count) + LIGHTS_SECONDS, [7, 10, 12, 15][count - 1]);
  }
});

test('all crews walk into frame and settle into their own seats before GO', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => new Response(await readFile('public' + url)));
  await loadRacingModels();
  const racers = CHARACTERS.slice(0, 4).map((ch, slotIndex) => createRacerEntity({
    id: ch.id, name: ch.name, slotIndex, isPlayer: slotIndex === 2, isAI: slotIndex !== 2,
    customization: { ...DEFAULT_CUSTOMIZATION, characterId: ch.id },
  }));
  const rigs = new Map(racers.map(r => {
    const rig = buildKartRig(r.customization, null);
    rig.root.position.set(r.lat, 0, 24 - r.s);
    return [r.id, rig];
  }));
  const bodies = [...rigs.values()].flatMap(k => [k.driverGroup, k.gunnerGroup]);
  const seats = bodies.map(b => b.position.clone());
  const sizes = bodies.map(b => b.children.length);
  const grid = new GridIntro(racers, rigs);
  const camera = new PerspectiveCamera();
  function frame(time: number, reduced = false) {
    grid.resetPose();
    racers.forEach(r => animateDriver(rigs.get(r.id)!, r, 0));
    const index = grid.update(time, camera, reduced);
    camera.updateMatrixWorld();
    return index;
  }
  for (const [i, r] of racers.entries()) {
    const rig = rigs.get(r.id)!;
    for (const reduced of [true, false]) {
      camera.aspect = reduced ? 16 / 9 : 9 / 16;
      for (let j = 0; j <= 26; j++) {
        assert.equal(frame(i * CREW_SHOT + j / 10, reduced), i);
        for (const head of [rig.headPivot, rig.gunnerHeadPivot]) {
          const p = head.getWorldPosition(new Vector3()).project(camera);
          assert.ok(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1, i + '/' + j + ': ' + p.toArray());
        }
        for (const body of [rig.driverGroup, rig.gunnerGroup]) {
          if (j === 0) assert.ok(Math.abs(body.position.x) > 3);
          if (j === 10) assert.ok(Math.abs(body.position.x) < 2.6);
          if (j === 19) assert.ok(body.position.y > 1);
        }
      }
    }
  }
  assert.equal(frame(gridDuration(4) - 0.1), -1);
  bodies.forEach((body, i) => assert.ok(body.position.equals(seats[i])));
  frame(1.8);
  grid.dispose();
  bodies.forEach((body, i) => {
    assert.ok(body.position.equals(seats[i]));
    assert.ok(body.getObjectByName('seatedLegs')!.visible);
    assert.equal(body.children.length, sizes[i]);
  });
});

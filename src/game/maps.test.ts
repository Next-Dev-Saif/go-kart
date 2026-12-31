import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAP_IDS,
  MAPS,
  getActiveObstacleLat,
  getMapObstacles,
  getObstacleEruptionIntensity,
  isValidMapId,
  pickRandomMapId,
} from './maps';
import { FINISH_S, START_S, TRACK_TOTAL_LENGTH, WALL_HALF_WIDTH } from './trackMath';

describe('Multi-map catalog & obstacles', () => {
  it('defines all seven maps with course distances', () => {
    assert.deepEqual(MAP_IDS, ['pinecrest', 'cyberpunk', 'volcano', 'ice', 'air', 'desert', 'horizon']);
    assert.ok(FINISH_S - START_S > 4000 && TRACK_TOTAL_LENGTH > 4300);
    for (const id of MAP_IDS) {
      const m = MAPS[id];
      assert.equal(m.id, id);
      if (id !== 'horizon') assert.equal(m.lengthLabel, '4.4 KM');
      assert.ok(m.name.length > 0);
      assert.ok(m.bannerUrl.startsWith('/src/assets/images/') || m.bannerUrl.startsWith('/map_'));
    }
  });

  it('pickRandomMapId deterministically covers all maps', () => {
    assert.equal(pickRandomMapId(() => 0.0), 'pinecrest');
    assert.equal(pickRandomMapId(() => 0.2), 'cyberpunk');
    assert.equal(pickRandomMapId(() => 0.4), 'volcano');
    assert.equal(pickRandomMapId(() => 0.55), 'ice');
    assert.equal(pickRandomMapId(() => 0.75), 'air');
    assert.equal(pickRandomMapId(() => 0.99), 'desert');
    assert.equal(isValidMapId('cyberpunk'), true);
    assert.equal(isValidMapId('air'), true);
    assert.equal(isValidMapId('desert'), true);
    assert.equal(isValidMapId('unknown'), false);
  });

  it('places every themed map obstacle inside track length and lateral road bounds', () => {
    for (const mapId of ['cyberpunk', 'volcano', 'ice', 'air', 'desert'] as const) {
      const obs = getMapObstacles(mapId);
      assert.ok(obs.length >= 12, `${mapId} should have rich obstacle density`);
      for (const o of obs) {
        assert.ok(o.s > START_S + 80 && o.s < FINISH_S - 60, `${o.id} s=${o.s} out of safe bounds`);
        for (let t = 0; t <= 12; t += 0.5) {
          const lat = getActiveObstacleLat(o, t);
          assert.ok(Math.abs(lat) <= WALL_HALF_WIDTH, `${o.id} lat=${lat} exceeds wall bounds`);
        }
      }
    }
  });

  it('animates laser gates laterally and lava geyser intensity between 0 and 1', () => {
    const laser = getMapObstacles('cyberpunk').find((o) => o.kind === 'laserGate');
    assert.ok(laser);
    const l0 = getActiveObstacleLat(laser, 0);
    const l1 = getActiveObstacleLat(laser, 1.0);
    assert.notEqual(l0, l1);

    const geyser = getMapObstacles('volcano').find((o) => o.kind === 'lavaGeyser');
    assert.ok(geyser);
    let minI = 1;
    let maxI = 0;
    for (let t = 0; t <= 6; t += 0.1) {
      const v = getObstacleEruptionIntensity(geyser, t);
      assert.ok(v >= 0 && v <= 1);
      minI = Math.min(minI, v);
      maxI = Math.max(maxI, v);
    }
    assert.ok(maxI > 0.85 && minI < 0.15);
  });
});

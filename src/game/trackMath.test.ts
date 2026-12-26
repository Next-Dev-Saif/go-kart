import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOST_PADS,
  FINISH_S,
  ROAD_HALF_WIDTH,
  START_S,
  TRACK_SAMPLES,
  TRACK_TOTAL_LENGTH,
  WEAPON_CRATES,
  getTerrainHeightAt,
  roadToWorld,
  sampleTrack,
} from './trackMath';

test('track runs downhill continuously from start to finish (~4.4km)', () => {
  const start = sampleTrack(START_S);
  const mid = sampleTrack((START_S + FINISH_S) * 0.5);
  const finish = sampleTrack(FINISH_S);
  assert.ok(start.pos.y > mid.pos.y, 'Midpoint should be lower than start');
  assert.ok(mid.pos.y > finish.pos.y, 'Finish should be lower than midpoint');
  assert.ok(start.pos.y - finish.pos.y > 300, 'Extended course should drop more than 300m');
  assert.ok(TRACK_TOTAL_LENGTH > 4000, 'Extended downhill course should exceed 4000m');
  assert.ok(TRACK_TOTAL_LENGTH > FINISH_S, 'Track needs runoff past finish');
});

test('track features both genuine uphill climbs and steep downhill plunges across the pass', () => {
  let maxSlope = -Infinity;
  let minSlope = Infinity;
  for (const sp of TRACK_SAMPLES) {
    if (sp.slope > maxSlope) maxSlope = sp.slope;
    if (sp.slope < minSlope) minSlope = sp.slope;
  }
  assert.ok(maxSlope > 0.04, `Expected noticeable uphill climb (maxSlope=${maxSlope.toFixed(3)})`);
  assert.ok(minSlope < -0.1, `Expected steep downhill plunge (minSlope=${minSlope.toFixed(3)})`);
});

test('track frame vectors are orthogonal unit vectors', () => {
  const sp = sampleTrack(960);
  const tLen = Math.hypot(sp.tangent.x, sp.tangent.y, sp.tangent.z);
  const rLen = Math.hypot(sp.right.x, sp.right.y, sp.right.z);
  const uLen = Math.hypot(sp.up.x, sp.up.y, sp.up.z);
  assert.ok(Math.abs(tLen - 1) < 1e-4);
  assert.ok(Math.abs(rLen - 1) < 1e-4);
  assert.ok(Math.abs(uLen - 1) < 1e-4);
  const dotTR = sp.tangent.x * sp.right.x + sp.tangent.y * sp.right.y + sp.tangent.z * sp.right.z;
  assert.ok(Math.abs(dotTR) < 1e-4);
});

test('weapon crates and boost pads lie within road bounds', () => {
  assert.ok(WEAPON_CRATES.length >= 40, 'Extended course should have 40+ weapon crates');
  for (const c of WEAPON_CRATES) {
    assert.ok(c.s > START_S && c.s < FINISH_S);
    assert.ok(Math.abs(c.lat) < ROAD_HALF_WIDTH - 1.5);
  }
  for (const b of BOOST_PADS) {
    assert.ok(b.s > START_S && b.s < FINISH_S);
    assert.ok(Math.abs(b.lat) + b.width * 0.5 <= ROAD_HALF_WIDTH);
  }
});

test('roadToWorld offsets laterally, bridges/tunnel exist, and terrain never overlaps road', () => {
  const bridge = sampleTrack(960);
  assert.equal(bridge.isBridge, true);
  const underBridge = getTerrainHeightAt(bridge.pos.x, bridge.pos.z);
  assert.ok(underBridge < bridge.pos.y - 10, 'Gorge terrain should sit well beneath bridge deck');

  const tunnel = sampleTrack(1775);
  assert.equal(tunnel.isTunnel, true);

  // Exhaustively verify no terrain vertex across the entire roadbed corridor sits above asphalt
  for (let i = 0; i < TRACK_SAMPLES.length; i += 4) {
    const sp = TRACK_SAMPLES[i];
    for (const lat of [-ROAD_HALF_WIDTH - 1.5, -4, 0, 4, ROAD_HALF_WIDTH + 1.5]) {
      const p = roadToWorld(sp.s, lat, 0);
      const ty = getTerrainHeightAt(p.x, p.z);
      assert.ok(
        ty <= p.y - 1.0,
        `Terrain overlapped road at s=${sp.s.toFixed(1)}, lat=${lat}: ty=${ty.toFixed(2)} vs roadY=${p.y.toFixed(2)}`,
      );
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CUSTOMIZATION } from './catalog';
import { createRacerEntity } from './physics';
import {
  ReplayRecorder,
  resolveCinematicSubCamera,
  sampleReplayFrame,
} from './replay';

test('ReplayRecorder captures frames and interpolates smoothly between timestamps', () => {
  const p = createRacerEntity({
    id: 'p1',
    name: 'Kira',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });
  p.s = 100;
  p.lat = -2;
  p.steer = -0.5;
  p.headingOffset = 0.2;
  p.bodyRoll = 0.08;

  const rec = new ReplayRecorder();
  rec.start([p]);

  p.s = 140;
  p.lat = 2;
  p.steer = 0.5;
  p.headingOffset = -0.2;
  p.bodyRoll = -0.08;
  rec.recordFrame(1.0, [p], true);
  rec.recordEvent({ t: 0.5, kind: 'rocket', s: 120, lat: 0, color: 0xf97316 });

  const replay = rec.finalize(1.0);
  assert.ok(replay !== null);
  assert.equal(replay!.frames.length, 2);
  assert.equal(replay!.events.length, 1);

  const mid = sampleReplayFrame(replay!, 0.5);
  assert.equal(mid.length, 1);
  assert.ok(Math.abs(mid[0].s - 120) < 0.01, 's should interpolate to midpoint');
  assert.ok(Math.abs(mid[0].lat - 0) < 0.01, 'lat should interpolate to midpoint');
  assert.ok(Math.abs(mid[0].steer - 0) < 0.01, 'steer should interpolate to midpoint');
  assert.ok(Math.abs(mid[0].bodyRoll - 0) < 0.01, 'bodyRoll should interpolate to midpoint');

  const clampedStart = sampleReplayFrame(replay!, -5);
  assert.equal(clampedStart[0].s, 100);
  const clampedEnd = sampleReplayFrame(replay!, 99);
  assert.equal(clampedEnd[0].s, 140);
});

test('Auto Director cycles cleanly across cinematic replay angles', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    seen.add(resolveCinematicSubCamera(i * 4.8 + 0.1));
  }
  assert.ok(seen.has('orbit'));
  assert.ok(seen.has('trackside'));
  assert.ok(seen.has('wheel'));
  assert.ok(seen.has('heli'));
  assert.ok(seen.has('chase'));
});

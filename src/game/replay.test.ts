import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CUSTOMIZATION } from './catalog';
import { createRacerEntity } from './physics';
import {
  ReplayRecorder,
  computeActiveReplayEntities,
  computeReplayCrateRespawns,
  extractReplayMissiles,
  resolveCinematicSubCamera,
  sampleReplayFrame,
  type ReplayData,
  type ReplayEvent,
} from './replay';

test('ReplayRecorder captures frames, voices, weapons, and interpolates smoothly between timestamps', () => {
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
  p.gatlingTimer = 2.0;
  p.harpoonTimer = 1.0;

  const rec = new ReplayRecorder();
  rec.start([p]);

  p.s = 140;
  p.lat = 2;
  p.steer = 0.5;
  p.headingOffset = -0.2;
  p.bodyRoll = -0.08;
  p.gatlingTimer = 1.0;
  p.harpoonTimer = 0.0;
  rec.recordFrame(1.0, [p], true);
  rec.recordEvent({
    t: 0.5,
    kind: 'rocket',
    weaponId: 'rocket',
    eventId: 'rk-1',
    ownerId: 'p1',
    targetId: 'ai-bram',
    s: 120,
    lat: 0,
    color: 0xf97316,
  });
  rec.recordVoice({
    t: 0.6,
    racerId: 'p1',
    racerName: 'Kira',
    characterId: 'kira',
    isPlayer: true,
    category: 'taunt',
    text: 'Target destroyed!',
    clip: 'f_target_destroyed.mp3',
    clipKeys: ['kira_taunt', 'taunt'],
    s: 125,
    lat: 0.5,
  });

  const replay = rec.finalize(1.0);
  assert.ok(replay !== null);
  assert.equal(replay!.frames.length, 2);
  assert.equal(replay!.events.length, 1);
  assert.equal(replay!.voices?.length, 1);
  assert.equal(replay!.voices![0].clip, 'f_target_destroyed.mp3');

  const mid = sampleReplayFrame(replay!, 0.5);
  assert.equal(mid.length, 1);
  assert.ok(Math.abs(mid[0].s - 120) < 0.01, 's should interpolate to midpoint');
  assert.ok(Math.abs(mid[0].lat - 0) < 0.01, 'lat should interpolate to midpoint');
  assert.ok(Math.abs(mid[0].steer - 0) < 0.01, 'steer should interpolate to midpoint');
  assert.ok(Math.abs(mid[0].bodyRoll - 0) < 0.01, 'bodyRoll should interpolate to midpoint');
  assert.ok(Math.abs((mid[0].gatlingTimer ?? 0) - 1.5) < 0.01, 'gatlingTimer should interpolate');
  assert.ok(Math.abs((mid[0].harpoonTimer ?? 0) - 0.5) < 0.01, 'harpoonTimer should interpolate');

  const clampedStart = sampleReplayFrame(replay!, -5);
  assert.equal(clampedStart[0].s, 100);
  const clampedEnd = sampleReplayFrame(replay!, 99);
  assert.equal(clampedEnd[0].s, 140);
});

test('computeReplayCrateRespawns and computeActiveReplayEntities reconstruct mid-flight rockets and traps on seek', () => {
  const events: ReplayEvent[] = [
    { t: 2.0, kind: 'pickup', crateIndex: 3, racerId: 'p1', isPlayer: true, s: 180, lat: 0, color: 0xfef08a },
    { t: 4.0, kind: 'rocket', weaponId: 'rocket', eventId: 'rk-1', ownerId: 'p1', targetId: 'ai-1', s: 220, lat: 1, color: 0xf97316 },
    { t: 4.5, kind: 'oil', weaponId: 'oil', eventId: 'oil-1', ownerId: 'ai-1', s: 260, lat: -1.5, color: 0x8b5cf6 },
    { t: 5.0, kind: 'impact', impactKind: 'rocket', eventId: 'rk-1', ownerId: 'p1', victimId: 'ai-2', s: 368, lat: 0, color: 0xf97316, intermediate: true },
    { t: 6.0, kind: 'impact', impactKind: 'rocket', eventId: 'rk-1', ownerId: 'p1', victimId: 'ai-1', s: 516, lat: 0, color: 0xef4444, intermediate: false },
    { t: 7.0, kind: 'impact', impactKind: 'oil', eventId: 'oil-1', ownerId: 'ai-1', victimId: 'p1', s: 260, lat: -1.5, color: 0x8b5cf6 },
  ];

  // Seeking to t = 5.5: crate 3 is still respawning (respawn = 6s -> until 8.0), rocket rk-1 is mid-flight, oil-1 is on road
  const cratesAt55 = computeReplayCrateRespawns(events, 5.5, 6);
  assert.equal(cratesAt55.get(3), 8.0);
  const activeAt44 = computeActiveReplayEntities(events, 4.4);
  const rk44 = activeAt44.find((a) => a.eventId === 'rk-1');
  assert.ok(rk44 && rk44.s > 220 && rk44.s < 270, 'rocket launches forward before reaching cruise');

  const activeAt55 = computeActiveReplayEntities(events, 5.5);
  assert.equal(activeAt55.length, 2);
  const rk55 = activeAt55.find((a) => a.eventId === 'rk-1');
  assert.ok(rk55 && rk55.kind === 'rocket');
  const expectedS55 = 220 + 0.18 * 68 + 0.54 * 54 + (1.5 - 0.72) * 154;
  assert.ok(Math.abs(rk55!.s - expectedS55) < 0.1, 'rocket position advances deterministically across climb & cruise on seek');

  // Seeking to t = 6.5: rocket rk-1 has detonated, oil-1 is still active
  const activeAt65 = computeActiveReplayEntities(events, 6.5);
  assert.equal(activeAt65.length, 1);
  assert.equal(activeAt65[0].eventId, 'oil-1');

  // Seeking to t = 8.5: crate 3 has respawned, oil-1 was hit at t=7.0
  assert.equal(computeReplayCrateRespawns(events, 8.5, 6).size, 0);
  assert.equal(computeActiveReplayEntities(events, 8.5).length, 0);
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

test('extractReplayMissiles pairs every fired match rocket with owner, target, and detonation time', () => {
  const replay: ReplayData = {
    recordedAt: 1000,
    duration: 24,
    racersMeta: [
      { id: 'p1', name: 'Kira Vance', isPlayer: true, customization: DEFAULT_CUSTOMIZATION, slotIndex: 0 },
      { id: 'ai-bram', name: 'Bram Frost', isPlayer: false, customization: DEFAULT_CUSTOMIZATION, slotIndex: 1 },
    ],
    frames: [],
    events: [
      { t: 4.2, kind: 'rocket', weaponId: 'rocket', eventId: 'rk-1', ownerId: 'p1', targetId: 'ai-bram', s: 180, lat: 0, color: 0xf97316 },
      { t: 6.1, kind: 'impact', impactKind: 'rocket', eventId: 'rk-1', ownerId: 'p1', victimId: 'ai-bram', s: 460, lat: 0, color: 0xef4444, intermediate: false },
      { t: 15.0, kind: 'rocket', weaponId: 'rocket', eventId: 'rk-2', ownerId: 'ai-bram', targetId: null, s: 800, lat: 1.5, color: 0xf97316 },
    ],
  };

  const missiles = extractReplayMissiles(replay);
  assert.equal(missiles.length, 2);
  assert.equal(missiles[0].eventId, 'rk-1');
  assert.equal(missiles[0].ownerName, 'Kira Vance');
  assert.equal(missiles[0].targetName, 'Bram Frost');
  assert.equal(missiles[0].launchT, 4.2);
  assert.equal(missiles[0].endT, 6.1);

  assert.equal(missiles[1].eventId, 'rk-2');
  assert.equal(missiles[1].ownerName, 'Bram Frost');
  assert.equal(missiles[1].targetName, null);
  assert.equal(missiles[1].endT, 24);
});

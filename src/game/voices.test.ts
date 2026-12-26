import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from './catalog';
import { computeMissileWarningGain, computeSpatialCue } from './spatialAudio';
import { VOICE_PROFILES, VoiceDirector, type SpeechCategory } from './voices';

const CATEGORIES: SpeechCategory[] = ['taunt', 'boost', 'hit', 'ability', 'overtake', 'finish'];
const MEME_DIR = path.resolve(process.cwd(), 'public/audio/memes');

test('all 8 characters have distinct voice profiles and every paired CC0 audio clip exists on disk', () => {
  const synthSignatures = new Set<string>();

  for (const ch of CHARACTERS) {
    const profile = VOICE_PROFILES[ch.id];
    assert.ok(profile, `Missing voice profile for ${ch.id}`);
    synthSignatures.add(`${profile.playbackRate}:${profile.synthBaseHz}:${profile.synthStyle}`);

    for (const cat of CATEGORIES) {
      const lines = profile.lines[cat];
      assert.ok(lines.length >= 2, `${ch.id} needs >=2 lines for ${cat}`);
      for (const line of lines) {
        assert.ok(line.text.length > 0, `${ch.id}.${cat} line text cannot be empty`);
        const clipPath = path.join(MEME_DIR, line.clip);
        assert.equal(fs.existsSync(clipPath), true, `Missing CC0 audio file: ${clipPath}`);
      }
    }
  }

  assert.equal(synthSignatures.size, CHARACTERS.length, 'Each driver must have a unique voice signature');
});

test('VoiceDirector throttles overlapping chatter, avoids back-to-back repeats, and allows finish interrupt', () => {
  const director = new VoiceDirector();

  const first = director.trigger({
    racerId: 'p1',
    racerName: 'Kira Vance',
    characterId: 'kira',
    isPlayer: true,
    category: 'boost',
    time: 5.0,
    rng: () => 0.1,
  });
  assert.ok(first);
  assert.ok(first.clip.endsWith('.mp3'));
  assert.deepEqual(first.clipKeys, ['kira_boost', 'boost']);
  assert.equal(director.isSpeaking(5.5), true);

  const blockedRival = director.trigger({
    racerId: 'ai-bram',
    racerName: 'Bram Frost',
    characterId: 'bram',
    isPlayer: false,
    category: 'boost',
    time: 5.8,
  });
  assert.equal(blockedRival, null);

  const hitInterrupt = director.trigger({
    racerId: 'ai-bram',
    racerName: 'Bram Frost',
    characterId: 'bram',
    isPlayer: false,
    category: 'hit',
    time: 5.9,
    rng: () => 0.2,
  });
  assert.ok(hitInterrupt);
  assert.equal(hitInterrupt.characterId, 'bram');

  const secondP1 = director.trigger({
    racerId: 'p1',
    racerName: 'Kira Vance',
    characterId: 'kira',
    isPlayer: true,
    category: 'boost',
    time: 10.5,
    rng: () => 0.0,
  });
  assert.ok(secondP1);
  assert.notEqual(secondP1.text, first.text);

  director.reset();
  assert.equal(director.isSpeaking(5.5), false);
});

test('CC0 racing BGM track exists on disk and is non-empty', () => {
  const bgmPath = path.resolve(process.cwd(), 'public/audio/bgm/race_theme.mp3');
  assert.equal(fs.existsSync(bgmPath), true, 'Missing race BGM track at public/audio/bgm/race_theme.mp3');
  const stat = fs.statSync(bgmPath);
  assert.ok(stat.size > 100_000, 'Race BGM MP3 file should be a valid encoded audio track');
});

test('3D spatial audio computes directional pan, distance attenuation, air absorption, and max-range cutoff', () => {
  const pos = { x: 0, y: 2, z: 0 };
  const forward = { x: 0, y: 0, z: -1 };
  const up = { x: 0, y: 1, z: 0 };

  const leftCue = computeSpatialCue(pos, forward, up, { x: -12, y: 2, z: -2 });
  assert.equal(leftCue.audible, true);
  assert.equal(leftCue.direction, 'left');
  assert.ok(leftCue.pan < -0.8);

  const rightCue = computeSpatialCue(pos, forward, up, { x: 14, y: 2, z: -1 });
  assert.equal(rightCue.audible, true);
  assert.equal(rightCue.direction, 'right');
  assert.ok(rightCue.pan > 0.8);

  const aheadNear = computeSpatialCue(pos, forward, up, { x: 0, y: 2, z: -8 });
  const aheadFar = computeSpatialCue(pos, forward, up, { x: 0, y: 2, z: -55 });
  const behindCue = computeSpatialCue(pos, forward, up, { x: 0, y: 2, z: 18 });
  const outOfRange = computeSpatialCue(pos, forward, up, { x: 0, y: 2, z: -120 });

  assert.equal(aheadNear.direction, 'ahead');
  assert.equal(behindCue.direction, 'behind');
  assert.ok(aheadFar.gain < aheadNear.gain, 'Farther rival must attenuate smoothly');
  assert.ok(aheadFar.lowpassHz < aheadNear.lowpassHz, 'Farther rival must have stronger air-absorption rolloff');
  assert.equal(outOfRange.audible, false);
  assert.equal(outOfRange.gain, 0);
});

test('computeMissileWarningGain gives audible multi-second advance warning across 560m without sharp early dropoff', () => {
  const near = computeMissileWarningGain(12);
  const mid = computeMissileWarningGain(120);
  const far = computeMissileWarningGain(350);
  const veryFar = computeMissileWarningGain(480);
  const beyond = computeMissileWarningGain(580);
  const replayMin = computeMissileWarningGain(650, 560, 0.08);

  assert.equal(near, 0.72);
  assert.ok(mid > 0.5, `Expected strong warning gain at 120m (~1.1s out), got ${mid}`);
  assert.ok(far > 0.18, `Expected clear warning gain at 350m (~3.4s out), got ${far}`);
  assert.ok(veryFar > 0.04, `Expected early rumble warning gain at 480m (~4.6s out), got ${veryFar}`);
  assert.ok(near > mid && mid > far && far > veryFar && veryFar > beyond);
  assert.equal(beyond, 0);
  assert.equal(replayMin, 0.08);
});

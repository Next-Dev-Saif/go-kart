import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CUSTOMIZATION } from './catalog';
import {
  activateCharacterAbility,
  applyHitToRacer,
  applyRocketFlip,
  computeRanks,
  createRacerEntity,
  pickRocketTarget,
  resolveKartCollisions,
  stepRacerPhysics,
} from './physics';
import { FINISH_S, WALL_HALF_WIDTH } from './trackMath';

test('kart accelerates downhill, steers laterally, and clamps at guardrail', () => {
  const r = createRacerEntity({
    id: 'p1',
    name: 'Test',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });

  const startS = r.s;
  for (let i = 0; i < 60; i++) {
    stepRacerPhysics(r, { throttle: true, brake: false, left: false, right: true, drift: false }, 0.03, i * 0.03);
  }
  assert.ok(r.s > startS + 20, 'Kart should move forward down the track');
  assert.ok(r.speed > 15, 'Kart should gain speed');
  assert.ok(Math.abs(r.lat) <= WALL_HALF_WIDTH + 1e-3, 'Kart must stay within guardrails');
});

test('character abilities trigger cooldown and distinct protections', () => {
  const bram = createRacerEntity({
    id: 'b',
    name: 'Bram',
    isPlayer: true,
    isAI: false,
    customization: { ...DEFAULT_CUSTOMIZATION, characterId: 'bram' },
    slotIndex: 0,
  });
  const fired = activateCharacterAbility(bram);
  assert.equal(fired, 'aegis');
  assert.ok(bram.shieldTimer > 0);
  assert.ok(bram.abilityCooldown > 0);

  // Shield absorbs incoming hit
  const hitRes = applyHitToRacer(bram, 0.9);
  assert.equal(hitRes, 'blocked');
  assert.equal(bram.spinTimer, 0);
  assert.equal(bram.shieldTimer, 0);

  // Second ability press while on cooldown does nothing
  assert.equal(activateCharacterAbility(bram), null);
});

test('finish flag triggers and rankings sort finished racers ahead of active racers', () => {
  const a = createRacerEntity({
    id: 'a',
    name: 'A',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });
  const b = createRacerEntity({
    id: 'b',
    name: 'B',
    isPlayer: false,
    isAI: true,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 1,
  });
  a.s = FINISH_S - 0.5;
  a.speed = 40;
  b.s = FINISH_S - 120;
  const res = stepRacerPhysics(a, { throttle: true, brake: false, left: false, right: false, drift: false }, 0.04, 42.5);
  assert.equal(res.finishedNow, true);
  assert.equal(a.finished, true);
  computeRanks([b, a]);
  assert.equal(a.rank, 1);
  assert.equal(b.rank, 2);
});

test('kart collision separates overlapping karts cleanly', () => {
  const a = createRacerEntity({
    id: 'a',
    name: 'A',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });
  const b = createRacerEntity({
    id: 'b',
    name: 'B',
    isPlayer: false,
    isAI: true,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 1,
  });
  a.s = 100;
  a.lat = 0;
  b.s = 100;
  b.lat = 0.5;
  const pairs = resolveKartCollisions([a, b]);
  assert.equal(pairs.length, 1);
  assert.ok(Math.abs(b.lat - a.lat) > 0.5, 'Karts should be pushed apart');
});

test('nerfed abilities have long cooldowns and overdrive does not grant full hit immunity', () => {
  const kira = createRacerEntity({
    id: 'k',
    name: 'Kira',
    isPlayer: true,
    isAI: false,
    customization: { ...DEFAULT_CUSTOMIZATION, characterId: 'kira' },
    slotIndex: 0,
  });
  const fired = activateCharacterAbility(kira);
  assert.equal(fired, 'overdrive');
  assert.ok(kira.abilityCooldown >= 18, 'Ability cooldown should be nerfed >= 18s');
  assert.ok(kira.overdriveTimer <= 2.0, 'Overdrive duration should be brief');

  // Overdrive no longer blocks hits completely — only softens spinout
  const hitRes = applyHitToRacer(kira, 0.8);
  assert.equal(hitRes, 'hit');
  assert.ok(kira.spinTimer > 0 && kira.spinTimer < 0.8, 'Overdrive should soften rather than ignore hits');
});

test('all 8 characters trigger unique abilities with balanced cooldowns', () => {
  const ids = ['kira', 'bram', 'niko', 'sora', 'tessa', 'dax', 'mila', 'reno'] as const;
  const seen = new Set<string>();
  for (const id of ids) {
    const r = createRacerEntity({
      id,
      name: id,
      isPlayer: true,
      isAI: false,
      customization: { ...DEFAULT_CUSTOMIZATION, characterId: id },
      slotIndex: 0,
    });
    const fired = activateCharacterAbility(r);
    assert.ok(fired !== null, `${id} should fire an ability`);
    assert.ok(!seen.has(fired!), `Ability ${fired} should be unique`);
    seen.add(fired!);
    assert.ok(r.abilityCooldown >= 18, `${id} cooldown should stay balanced >= 18s`);
  }
  assert.equal(seen.size, 8);
});

test('rocket hunts 1st place across long distance and flips intermediate and leader karts', () => {
  const shooter = createRacerEntity({
    id: 'p1',
    name: 'Shooter',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 3,
  });
  const mid = createRacerEntity({
    id: 'mid',
    name: 'Mid',
    isPlayer: false,
    isAI: true,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 1,
  });
  const leader = createRacerEntity({
    id: 'lead',
    name: 'Leader',
    isPlayer: false,
    isAI: true,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });

  shooter.s = 200;
  mid.s = 320;
  mid.speed = 50;
  leader.s = 1450; // Far beyond old 160m range!
  leader.speed = 55;

  const target = pickRocketTarget(shooter.s, shooter.id, [shooter, mid, leader]);
  assert.equal(target?.id, 'lead', 'Rocket must lock onto 1st-place racer regardless of distance');

  // Intermediate kart gets flipped and slowed
  const flipMid = applyRocketFlip(mid, false);
  assert.equal(flipMid, 'hit');
  assert.ok(mid.flipTimer > 0.7 && mid.speed < 50);

  // Leader detonation flips longer and scrubs more speed
  const flipLead = applyRocketFlip(leader, true);
  assert.equal(flipLead, 'hit');
  assert.ok(leader.flipTimer > mid.flipTimer, 'Leader blast flip should last longer than path flip');
  assert.ok(leader.speed < 30, 'Leader blast should heavily scrub speed');
});

test('hard cornering produces slip angle, body roll, pitch weight transfer, and manual drift mini-turbo', () => {
  const r = createRacerEntity({
    id: 'd1',
    name: 'Drifter',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });
  r.speed = 38;
  r.prevSpeed = 38;

  // Hold manual right drift for ~0.95s
  for (let i = 0; i < 32; i++) {
    stepRacerPhysics(r, { throttle: true, brake: false, left: false, right: true, drift: true }, 0.03, i * 0.03);
  }
  assert.ok(r.driftIntensity > 0.7, 'Manual drift should build driftIntensity');
  assert.ok(Math.abs(r.headingOffset) > 0.25, 'Kart should exhibit visible 3D yaw slip angle while drifting');
  assert.ok(Math.abs(r.bodyRoll) > 0.04, 'Kart chassis should visibly roll during cornering');
  assert.ok(r.driftCharge >= 0.72, 'Holding drift should charge mini-turbo');

  // Straighten out to release mini-turbo boost
  const res = stepRacerPhysics(r, { throttle: true, brake: false, left: false, right: false, drift: false }, 0.03, 1.0);
  assert.equal(res.driftBoostTriggered, true, 'Releasing a charged drift should pop a mini-turbo boost');
  assert.ok(r.boostTimer > 0.5, 'Mini-turbo boost timer should activate');

  // Braking should produce positive nose-dive pitch weight transfer
  r.boostTimer = 0;
  for (let i = 0; i < 10; i++) {
    stepRacerPhysics(r, { throttle: false, brake: true, left: false, right: false, drift: false }, 0.03, 1.1 + i * 0.03);
  }
  assert.ok(r.bodyPitch > 0.015, 'Braking should pitch kart nose downward');
});


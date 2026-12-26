import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CUSTOMIZATION } from './catalog';
import { CRASH_PROFILES, RESPAWN_SHIELD_SECONDS, computeCrashPose, getCrashDuration, type ImpactKind } from './crash';
import { animateDriver } from './driverAnimation';
import { buildKartRig } from './kartModel';
import {
  activateCharacterAbility,
  applyHitToRacer,
  applyRocketFlip,
  computeRanks,
  createRacerEntity,
  pickRocketTarget,
  pickRocketTargets,
  resolveKartCollisions,
  stepLoftedRocketFlight,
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

test('Death Race ramPlow and cloakSpike trigger cooldown and combat defenses', () => {
  const bram = createRacerEntity({
    id: 'b',
    name: 'Bram',
    isPlayer: true,
    isAI: false,
    customization: { ...DEFAULT_CUSTOMIZATION, characterId: 'bram' },
    slotIndex: 0,
  });
  const sora = createRacerEntity({
    id: 's',
    name: 'Sora',
    isPlayer: false,
    isAI: true,
    customization: { ...DEFAULT_CUSTOMIZATION, characterId: 'sora' },
    slotIndex: 1,
  });
  const firedBram = activateCharacterAbility(bram);
  assert.equal(firedBram, 'ramPlow');
  assert.ok(bram.ramPlowTimer > 0);
  assert.ok(bram.abilityCooldown > 0);

  // Ram plow absorbs light hazards cleanly
  const oilHit = applyHitToRacer(bram, 0.9, 'oil');
  assert.equal(oilHit, 'blocked');
  assert.equal(bram.spinTimer, 0);

  // Ram plow catapults rival on collision
  bram.s = 200;
  bram.lat = 0;
  sora.s = 201;
  sora.lat = 0.8;
  const pairs = resolveKartCollisions([bram, sora]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].ramAttacker?.id, 'b');
  assert.equal(pairs[0].ramVictim?.id, 's');
  assert.equal(sora.crash?.kind, 'ramPlow');

  // Second ability press while on cooldown does nothing
  assert.equal(activateCharacterAbility(bram), null);

  // Cloak phase ghosts past incoming hazards
  sora.crash = null;
  sora.invulnTimer = 0;
  const firedSora = activateCharacterAbility(sora);
  assert.equal(firedSora, 'cloakSpike');
  assert.equal(applyHitToRacer(sora, 0.8, 'gatling'), 'phased');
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

test('gatling Death Race ability activates weapon barrels and softens light bumps only on plow', () => {
  const kira = createRacerEntity({
    id: 'k',
    name: 'Kira',
    isPlayer: true,
    isAI: false,
    customization: { ...DEFAULT_CUSTOMIZATION, characterId: 'kira' },
    slotIndex: 0,
  });
  const fired = activateCharacterAbility(kira);
  assert.equal(fired, 'gatling');
  assert.ok(kira.abilityCooldown >= 18, 'Ability cooldown should be >= 18s');
  assert.ok(kira.gatlingTimer > 0, 'Twin Hood Vulcan should stay active briefly');

  const hitRes = applyHitToRacer(kira, 0.8, 'sawblade');
  assert.equal(hitRes, 'hit');
  assert.ok(kira.spinTimer > 0);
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

  leader.phaseTimer = 1;
  assert.equal(pickRocketTarget(shooter.s, shooter.id, [shooter, mid, leader]), mid);
  mid.phaseTimer = 1;
  assert.equal(pickRocketTarget(shooter.s, shooter.id, [shooter, mid, leader]), null);
  leader.phaseTimer = mid.phaseTimer = 0;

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

test('every weapon and obstacle has a unique crash profile separating kart and driver on road', () => {
  const kinds: ImpactKind[] = [
    'rocket', 'oil', 'shock', 'emp', 'ice', 'mine', 'sonic',
    'laserGate', 'cyberPylon', 'volcanoRock', 'lavaGeyser', 'iceBoulder', 'blackIce',
    'skyMine', 'gustRing', 'duneBoulder', 'dustDevil',
  ];
  const styles = new Set<string>();
  const signatures = new Set<string>();

  for (const kind of kinds) {
    const profile = CRASH_PROFILES[kind];
    assert.ok(profile, `Missing crash profile for ${kind}`);
    styles.add(profile.style);

    const midAge = profile.duration * 0.45;
    const pose = computeCrashPose(kind, midAge, 1, false);
    const sep = Math.hypot(
      pose.driverPos.x - pose.kartPos.x,
      pose.driverPos.z - pose.kartPos.z,
    );
    assert.ok(sep > 2.4, `${kind}: driver and kart must separate cleanly on road (got ${sep.toFixed(2)}m)`);
    assert.notEqual(Math.sign(pose.driverPos.x), Math.sign(pose.kartPos.x), `${kind}: kart and driver must move apart laterally`);

    const sig = `${profile.style}:${pose.kartRot.x.toFixed(2)}:${pose.kartRot.y.toFixed(2)}:${pose.kartRot.z.toFixed(2)}:${pose.driverPos.x.toFixed(2)}:${pose.driverPos.z.toFixed(2)}`;
    assert.ok(!signatures.has(sig), `${kind}: crash animation must be unique`);
    signatures.add(sig);
  }
  assert.equal(styles.size, kinds.length, 'Every weapon and obstacle must have its own distinct motion style');
});

test('getting hit slows racer down and respawns with temporary shield that blocks next hit', () => {
  const kinds: ImpactKind[] = ['rocket', 'oil', 'shock', 'emp', 'ice', 'mine', 'sonic', 'laserGate', 'lavaGeyser', 'blackIce'];
  for (const kind of kinds) {
    const r = createRacerEntity({
      id: `r-${kind}`,
      name: 'Tester',
      isPlayer: true,
      isAI: false,
      customization: DEFAULT_CUSTOMIZATION,
      slotIndex: 0,
    });
    r.speed = 55;
    const outcome = kind === 'rocket' ? applyRocketFlip(r, true) : applyHitToRacer(r, 0.72, kind);
    assert.equal(outcome, 'hit');
    assert.equal(r.crash?.kind, kind);
    assert.ok(r.speed < 40, `${kind} impact must immediately scrub speed`);

    const dur = getCrashDuration(kind);
    let respawned = false;
    const dt = 0.04;
    const steps = Math.ceil((dur + 0.15) / dt);
    for (let i = 0; i < steps; i++) {
      const res = stepRacerPhysics(r, { throttle: true, brake: false, left: false, right: false, drift: false }, dt, i * dt);
      if (res.respawnedNow) respawned = true;
    }

    assert.equal(respawned, true, `${kind} crash must respawn after duration`);
    assert.equal(r.crash, null);
    assert.ok(r.speed <= 22, `${kind} respawn must leave racer slowed down before re-accelerating`);
    assert.ok(r.shieldTimer > RESPAWN_SHIELD_SECONDS - 0.25, `${kind} respawn must grant temporary shield`);

    // Advance past brief respawn invuln grace (0.5s) while shield remains active
    for (let i = 0; i < 15; i++) {
      stepRacerPhysics(r, { throttle: true, brake: false, left: false, right: false, drift: false }, dt, dur + 0.2 + i * dt);
    }
    assert.ok(r.shieldTimer > 0.5, `${kind} temporary shield must remain active after respawn grace`);

    // Temporary shield must block an immediate follow-up weapon/obstacle hit
    const blocked = applyHitToRacer(r, 0.72, 'mine');
    assert.equal(blocked, 'blocked');
    assert.equal(r.crash, null);
    assert.equal(r.shieldTimer, 0);
  }
});

test('driver animation produces distinct limb poses across crash families and restores wheel grip after respawn', () => {
  const maps = { carbonMap: null, tireTreadMap: null, suitFabricMap: null, brushedMetalMap: null, contactShadowMap: null };
  const r = createRacerEntity({
    id: 'pose-test',
    name: 'Pose',
    isPlayer: true,
    isAI: false,
    customization: DEFAULT_CUSTOMIZATION,
    slotIndex: 0,
  });
  const rig = buildKartRig(r.customization, maps);
  const sampleGloves = (kind: ImpactKind) => {
    r.crash = { kind, age: 0.35 };
    animateDriver(rig, r, 5);
    return rig.driverArms.map((a) => a.glove.position.toArray().map((n) => Number(n.toFixed(3))));
  };

  const rocketHands = sampleGloves('rocket');
  const iceHands = sampleGloves('ice');
  const shockHands = sampleGloves('shock');
  const oilHands = sampleGloves('oil');

  assert.notDeepEqual(rocketHands, iceHands);
  assert.notDeepEqual(iceHands, shockHands);
  assert.notDeepEqual(shockHands, oilHands);

  r.crash = null;
  animateDriver(rig, r, 6);
  assert.equal(rig.driverGroup.rotation.y, 0);

  // Rear tandem gunner weapon-handling & backward throw animation
  assert.equal(rig.gunnerArms.length, 2);
  r.heldWeapon = 'oil';
  animateDriver(rig, r, 7);
  const holdPos = rig.gunnerArms[1].glove.position.clone();
  assert.ok(holdPos.y > 0.45, 'Gunner right hand should raise while holding oil barrel');

  r.heldWeapon = null;
  r.weaponAnimKind = 'oil';
  r.weaponAnimTimer = 0.25; // past windup, actively whipping arm backward
  animateDriver(rig, r, 7.45);
  const throwPos = rig.gunnerArms[1].glove.position.clone();
  assert.ok(throwPos.z > holdPos.z + 0.25, 'Gunner throwing arm should whip backward behind kart');
  assert.ok(rig.gunnerGroup.rotation.y < -0.5, 'Gunner torso should twist backward while throwing');
  rig.dispose();
});

test('pickRocketTargets locks 1st and 2nd ahead and double-locks 1st when alone', () => {
  const mk = (id: string, s: number) => {
    const r = createRacerEntity({
      id,
      name: id,
      isPlayer: false,
      isAI: true,
      customization: DEFAULT_CUSTOMIZATION,
      slotIndex: 0,
    });
    r.s = s;
    return r;
  };
  const shooter = mk('shooter', 200);
  const first = mk('p1', 420);
  const second = mk('p2', 310);
  const behind = mk('behind', 140);

  const [a, b] = pickRocketTargets(shooter.s, shooter.id, [shooter, behind, second, first]);
  assert.equal(a?.id, 'p1');
  assert.equal(b?.id, 'p2');

  const [soloA, soloB] = pickRocketTargets(shooter.s, shooter.id, [shooter, behind, first]);
  assert.equal(soloA?.id, 'p1');
  assert.equal(soloB?.id, 'p1', 'Both missiles lock 1st when no 2nd rival ahead exists');
});

test('stepLoftedRocketFlight advances forward, climbs skyward, then dives onto target', () => {
  let age = 0;
  let s = 100;
  let lat = 0;
  let y = 0.95;
  const targetS = 420;
  let maxY = 0;
  let climbPitch = 0;
  let divePitch = 0;

  for (let i = 0; i < 90; i++) {
    const res = stepLoftedRocketFlight({
      age,
      s,
      lat,
      y,
      cruiseAlt: 25.5,
      cruiseSpeed: 154,
      targetS,
      targetLat: 2.0,
      dt: 0.03,
      wallHalfWidth: WALL_HALF_WIDTH,
    });
    age = res.age;
    s = res.s;
    lat = res.lat;
    y = res.y;
    maxY = Math.max(maxY, y);
    if (age >= 0.28 && age <= 0.6) climbPitch = Math.max(climbPitch, res.pitchAngle);
    if (s > 360 && s < targetS) divePitch = Math.min(divePitch, res.pitchAngle);
  }

  assert.ok(maxY > 24, `Expected skyward cruise altitude > 24m, got ${maxY}`);
  assert.ok(climbPitch > 0.5, `Expected steep upward climb pitch, got ${climbPitch}`);
  assert.ok(divePitch < -0.4, `Expected steep downward dive pitch toward target, got ${divePitch}`);
  assert.ok(y < 4, `Expected missile to descend onto target altitude, got ${y}`);
});


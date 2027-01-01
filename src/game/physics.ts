import {
  getCharacter,
  computeKartStats,
  type KartCustomization,
  type WeaponId,
  type AbilityId,
} from './catalog';
import { WALL_HALF_WIDTH, FINISH_S, START_S, sampleTrack } from './trackMath';

import {
  RESPAWN_SHIELD_SECONDS,
  getCrashDuration,
  CRASH_PROFILES,
  type Crash,
  type ImpactKind,
} from './crash';

export interface RacerEntity {
  id: string;
  name: string;
  isPlayer: boolean;
  isAI: boolean;
  customization: KartCustomization;
  slotIndex: number;

  // Track coordinates
  s: number;
  lat: number;
  latVel: number;
  speed: number;
  steer: number;
  headingOffset: number;
  bodyRoll: number;
  bodyPitch: number;
  cornerIntensity: number;
  prevSpeed: number;
  prevLatVel: number;
  distanceTraveled: number;

  // Timers & status
  crash: Crash | null;
  spinTimer: number;
  flipTimer: number;
  flipDuration: number;
  boostTimer: number;
  boostPower: number;
  discDrag: number;
  frostGrip: number;
  cleanseTimer: number;
  nitroReserve: boolean;
  shieldTimer: number;
  phaseTimer: number;
  gatlingTimer: number;
  ramPlowTimer: number;
  napalmTimer: number;
  harpoonTimer: number;
  empFlashTimer: number;
  gatlingFireAccum: number;
  napalmDropAccum: number;
  hitFlashTimer: number;
  invulnTimer: number;
  abilityCooldown: number;
  heldWeapon: WeaponId | null;
  weaponAnimTimer: number;
  weaponAnimKind: WeaponId | null;

  // Stats
  finished: boolean;
  finishTime: number | null;
  topSpeedKmh: number;
  hitsLanded: number;
  rank: number;

  // AI parameters
  aiTargetLat: number;
  aiLaneTimer: number;
  aiSkill: number;
  aiAggression: number;
  aiWeaponTimer: number;
  aiAbilityTimer: number;
}

export interface ControlInput {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
}

export function createRacerEntity(params: {
  id: string;
  name: string;
  isPlayer: boolean;
  isAI: boolean;
  customization: KartCustomization;
  slotIndex: number;
  aiSkill?: number;
}): RacerEntity {
  const row = Math.floor(params.slotIndex / 2);
  const col = params.slotIndex % 2;
  const startLat = col === 0 ? -2.4 : 2.4;
  const startS = START_S - row * 5.2;

  return {
    id: params.id,
    name: params.name,
    isPlayer: params.isPlayer,
    isAI: params.isAI,
    customization: params.customization,
    slotIndex: params.slotIndex,
    s: startS,
    lat: startLat,
    latVel: 0,
    speed: 0,
    steer: 0,
    headingOffset: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    cornerIntensity: 0,
    prevSpeed: 0,
    prevLatVel: 0,
    distanceTraveled: 0,
    crash: null,
    spinTimer: 0,
    flipTimer: 0,
    flipDuration: 0.9,
    boostTimer: 0,
    boostPower: 0,
    discDrag: 0,
    frostGrip: 0,
    cleanseTimer: 0,
    nitroReserve: false,
    shieldTimer: 0,
    phaseTimer: 0,
    gatlingTimer: 0,
    ramPlowTimer: 0,
    napalmTimer: 0,
    harpoonTimer: 0,
    empFlashTimer: 0,
    gatlingFireAccum: 0,
    napalmDropAccum: 0,
    hitFlashTimer: 0,
    invulnTimer: 0,
    abilityCooldown: 0,
    heldWeapon: null,
    weaponAnimTimer: 0,
    weaponAnimKind: null,
    finished: false,
    finishTime: null,
    topSpeedKmh: 0,
    hitsLanded: 0,
    rank: params.slotIndex + 1,
    aiTargetLat: startLat,
    aiLaneTimer: 1.5 + params.slotIndex * 0.7,
    aiSkill: params.aiSkill ?? 0.94,
    aiAggression: 0.5 + (params.slotIndex % 3) * 0.2,
    aiWeaponTimer: 2.2,
    aiAbilityTimer: 4.5 + params.slotIndex * 1.4,
  };
}

export function stepRacerPhysics(
  racer: RacerEntity,
  input: ControlInput,
  dt: number,
  raceTime: number,
): { hitWall: boolean; finishedNow: boolean; respawnedNow: boolean } {
  const clampedDt = Math.min(0.05, Math.max(0, dt));
  const stats = computeKartStats(racer.customization);
  const sample = sampleTrack(racer.s);
  const prevSpeed = racer.speed;
  const prevLatVel = racer.latVel;

  // Decrement active timers
  racer.abilityCooldown = Math.max(0, racer.abilityCooldown - clampedDt);
  racer.flipTimer = Math.max(0, racer.flipTimer - clampedDt);
  racer.boostTimer = Math.max(0, racer.boostTimer - clampedDt);
  racer.cleanseTimer = Math.max(0, racer.cleanseTimer - clampedDt);
  racer.frostGrip = Math.max(0, racer.frostGrip - clampedDt);
  racer.discDrag = Math.max(0, racer.discDrag - clampedDt);
  racer.shieldTimer = Math.max(0, racer.shieldTimer - clampedDt);
  racer.phaseTimer = Math.max(0, racer.phaseTimer - clampedDt);
  racer.gatlingTimer = Math.max(0, racer.gatlingTimer - clampedDt);
  racer.ramPlowTimer = Math.max(0, racer.ramPlowTimer - clampedDt);
  racer.napalmTimer = Math.max(0, racer.napalmTimer - clampedDt);
  racer.harpoonTimer = Math.max(0, racer.harpoonTimer - clampedDt);
  racer.empFlashTimer = Math.max(0, racer.empFlashTimer - clampedDt);
  racer.hitFlashTimer = Math.max(0, racer.hitFlashTimer - clampedDt);
  racer.invulnTimer = Math.max(0, racer.invulnTimer - clampedDt);
  if (racer.weaponAnimTimer > 0) {
    racer.weaponAnimTimer = Math.max(0, racer.weaponAnimTimer - clampedDt);
    if (racer.weaponAnimTimer <= 0) racer.weaponAnimKind = null;
  }

  if (racer.crash) {
    const duration = getCrashDuration(racer.crash.kind);
    const profile = CRASH_PROFILES[racer.crash.kind] ?? CRASH_PROFILES.shock;
    racer.crash.age += clampedDt;
    racer.speed *= Math.exp(-3.8 * clampedDt);
    racer.s += racer.speed * clampedDt;
    racer.distanceTraveled += racer.speed * clampedDt;
    racer.spinTimer = Math.max(0, racer.spinTimer - clampedDt);
    racer.latVel = racer.steer = racer.cornerIntensity = 0;
    if (racer.crash.age >= duration) {
      racer.crash = null;
      racer.lat = Math.max(-WALL_HALF_WIDTH + 2, Math.min(WALL_HALF_WIDTH - 2, racer.lat));
      racer.spinTimer = racer.flipTimer = racer.headingOffset = racer.bodyRoll = racer.bodyPitch = 0;
      racer.speed = Math.min(racer.speed, profile.respawnSpeed);
      if (racer.speed < profile.respawnSpeed) racer.speed = profile.respawnSpeed;
      racer.shieldTimer = RESPAWN_SHIELD_SECONDS;
      racer.invulnTimer = 0.5;
      return { hitWall: false, finishedNow: false, respawnedNow: true };
    }
    return { hitWall: false, finishedNow: false, respawnedNow: false };
  }

  // Snappy progressive steering — faster return/counter-steer snap than initial turn-in
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const targetSteer = racer.spinTimer > 0 ? 0 : steerInput;
  const isCounterOrRelease =
    Math.abs(targetSteer) < Math.abs(racer.steer) || targetSteer * racer.steer < 0;
  const steerRate = isCounterOrRelease ? 14.5 : 11.8;
  const steerBlend = 1 - Math.exp(-steerRate * clampedDt);
  racer.steer += (targetSteer - racer.steer) * steerBlend;

  // Compute bidirectional slope effect from track vertical profile (downhill speeds up, uphill climbs push back)
  const slopeAssist = -sample.slope * 22;
  const isBoosting =
    racer.boostTimer > 0 ||
    racer.gatlingTimer > 0 ||
    racer.ramPlowTimer > 0 ||
    racer.phaseTimer > 0 ||
    racer.napalmTimer > 0 ||
    racer.harpoonTimer > 0;

  let maxSpeed = Math.max(26, stats.topSpeedMs + slopeAssist * 0.28);
  if (racer.boostTimer > 0) maxSpeed += racer.boostPower || 11.5;
  else if (racer.napalmTimer > 0) maxSpeed += 6.2;
  else if (racer.harpoonTimer > 0) maxSpeed += 5.8;
  else if (racer.ramPlowTimer > 0) maxSpeed += 5.0;
  else if (racer.phaseTimer > 0) maxSpeed += 4.4;
  else if (racer.gatlingTimer > 0) maxSpeed += 3.5;

  if (racer.discDrag > 0) maxSpeed *= .76;

  if (racer.spinTimer > 0) {
    racer.spinTimer = Math.max(0, racer.spinTimer - clampedDt);
    racer.speed = Math.max(6, racer.speed - 22 * clampedDt);
    racer.latVel *= Math.exp(-5 * clampedDt);
    racer.cornerIntensity += (0 - racer.cornerIntensity) * (1 - Math.exp(-10 * clampedDt));
  } else if (racer.finished) {
    // Gentle coast-down after finish line
    racer.speed = Math.max(0, racer.speed - 11 * clampedDt);
    racer.latVel *= Math.exp(-6 * clampedDt);
    racer.cornerIntensity += (0 - racer.cornerIntensity) * (1 - Math.exp(-8 * clampedDt));
  } else {
    // Normal driving acceleration + terrain slope gravity
    if (input.throttle || isBoosting) {
      const accelBoost = isBoosting ? 1.55 : 1.0;
      racer.speed += Math.max(3.5, stats.accelMs2 * accelBoost + slopeAssist * 0.42) * clampedDt;
    } else if (input.brake) {
      racer.speed -= 28 * clampedDt;
    } else {
      // Coasting rolls down slopes and naturally bleeds speed on uphill climbs
      racer.speed += (slopeAssist * 0.35 - 5.5) * clampedDt;
    }

    // Preserve the normal high-speed cornering response.
    const cornering = racer.speed > 26 && Math.abs(racer.steer) > .62;
    const targetLean = cornering ? .62 : 0;
    racer.cornerIntensity += (targetLean - racer.cornerIntensity) *
      (1 - Math.exp(-(targetLean > racer.cornerIntensity ? 6.5 : 8.5) * clampedDt));

    if (racer.speed > maxSpeed) {
      racer.speed += (maxSpeed - racer.speed) * (1 - Math.exp(-4.5 * clampedDt));
    } else {
      racer.speed *= Math.pow(.998, clampedDt * 60);
    }
    racer.speed = Math.max(0, racer.speed);

    // Steering lateral velocity + speed-sensitive grip curve & centrifugal force
    const speedRatio = Math.min(1, racer.speed / 24);
    const highSpeedAuthority = 1.0 + Math.max(0, Math.min(0.12, (racer.speed - 28) / 120));
    const cornerMultiplier = 1.0 + racer.cornerIntensity * 0.36;
    // Frost weakens cornering while leaving a straight-line recovery available.
    const gripBonus = racer.frostGrip > 0 ? .68 : 1;
    const desiredLatVel =
      racer.steer *
      (10.8 + stats.handlingRate * 3.4) *
      speedRatio *
      highSpeedAuthority *
      cornerMultiplier *
      gripBonus;
    // Lower lateral damping during slides lets tail kick & glide smoothly
    const grip = (cornering ? 7.8 : 10.8) * gripBonus;
    racer.latVel += (desiredLatVel - racer.latVel) * (1 - Math.exp(-grip * clampedDt));

    // Centrifugal outward push on sharper corners so turns feel weighty & physical
    const centFactor = racer.ramPlowTimer > 0 ? 0.1 : 0.16;
    const centrifugal = sample.curvature * racer.speed * racer.speed * centFactor;
    racer.latVel -= centrifugal * clampedDt;
  }

  racer.s += racer.speed * clampedDt;
  racer.distanceTraveled += racer.speed * clampedDt;
  racer.lat += racer.latVel * clampedDt;

  // Dynamic visual yaw slip angle — pronounced 3D rear swing when cornering
  const speedYawFactor = Math.min(1, racer.speed / 20);
  const lateralSlip = Math.max(-0.22, Math.min(0.22, -racer.latVel * 0.011));
  const steerYaw = -racer.steer * (0.24 + racer.cornerIntensity * 0.17) * speedYawFactor;
  const targetHeading = Math.max(-0.52, Math.min(0.52, steerYaw + lateralSlip * 0.45));
  racer.headingOffset += (targetHeading - racer.headingOffset) * (1 - Math.exp(-9.5 * clampedDt));

  // True weight-transfer chassis roll (cornering G-force) & pitch (acceleration squat / brake dive)
  const safeDt = Math.max(0.008, clampedDt);
  const longAccel = (racer.speed - prevSpeed) / safeDt;
  const latAccel = (racer.latVel - prevLatVel) / safeDt;
  const targetPitch = Math.max(-0.075, Math.min(0.068, -longAccel * 0.0018));
  const targetRoll = Math.max(
    -0.145,
    Math.min(0.145, -racer.steer * 0.045 * speedYawFactor - latAccel * 0.0015),
  );
  racer.bodyPitch += (targetPitch - racer.bodyPitch) * (1 - Math.exp(-8.0 * clampedDt));
  racer.bodyRoll += (targetRoll - racer.bodyRoll) * (1 - Math.exp(-10.5 * clampedDt));
  racer.prevSpeed = prevSpeed;
  racer.prevLatVel = prevLatVel;

  // Track guardrail collision (scrub & bounce without full driver ejection)
  let hitWall = false;
  if (Math.abs(racer.lat) > WALL_HALF_WIDTH) {
    const sign = Math.sign(racer.lat);
    racer.lat = sign * WALL_HALF_WIDTH;
    if (Math.abs(racer.latVel) > 2.0) {
      hitWall = true;
      if (!racer.shieldTimer && !racer.phaseTimer && !racer.ramPlowTimer) {
        racer.speed *= 0.96;
      }
    }
    racer.latVel = -sign * Math.max(1.0, Math.abs(racer.latVel) * 0.35);
    racer.bodyRoll -= sign * 0.06;
  }

  const speedKmh = Math.round(racer.speed * 3.6);
  if (speedKmh > racer.topSpeedKmh) racer.topSpeedKmh = speedKmh;

  let finishedNow = false;
  if (!racer.finished && racer.s >= FINISH_S) {
    racer.finished = true;
    racer.finishTime = raceTime;
    finishedNow = true;
  }

  return { hitWall, finishedNow, respawnedNow: false };
}

export function applyHitToRacer(
  target: RacerEntity,
  duration = 0.72,
  kind: ImpactKind = 'shock',
): 'blocked' | 'phased' | 'hit' {
  if (target.crash || target.finished || target.invulnTimer > 0) return 'blocked';
  if (target.phaseTimer > 0) return 'phased';
  if (target.ramPlowTimer > 0 && kind !== 'rocket' && kind !== 'mortar') {
    target.invulnTimer = 0.35;
    target.hitFlashTimer = 0.15;
    return 'blocked';
  }
  if (target.shieldTimer > 0) {
    target.shieldTimer = 0;
    target.invulnTimer = 0.55;
    target.hitFlashTimer = 0.18;
    return 'blocked';
  }
  const profile = CRASH_PROFILES[kind] ?? CRASH_PROFILES.shock;
  const adjustedDur = target.ramPlowTimer > 0 ? duration * 0.65 : duration;
  target.crash = { kind, age: 0 };
  target.spinTimer = adjustedDur;
  target.hitFlashTimer = 0.25;
  target.invulnTimer = profile.duration + 0.1;
  target.speed *= target.ramPlowTimer > 0 ? Math.min(0.76, profile.speedRetention + 0.2) : profile.speedRetention;
  return 'hit';
}

/** Selects 1st and 2nd ahead race positions for twin-missile lock (falls back to 1st for both if only 1 target). */
export function pickRocketTargets(
  shooterS: number,
  shooterId: string,
  racers: readonly RacerEntity[],
): [RacerEntity | null, RacerEntity | null] {
  const ahead = racers
    .filter((r) => r.id !== shooterId && !r.finished && r.phaseTimer <= 0 && r.s > shooterS + 1.5)
    .sort((a, b) => b.s - a.s);
  if (ahead.length === 0) return [null, null];
  if (ahead.length === 1) return [ahead[0], ahead[0]];
  return [ahead[0], ahead[1]];
}

export function pickRocketTarget(
  shooterS: number,
  shooterId: string,
  racers: readonly RacerEntity[],
): RacerEntity | null {
  return pickRocketTargets(shooterS, shooterId, racers)[0];
}

export interface LoftedRocketStepInput {
  age: number;
  s: number;
  lat: number;
  y: number;
  startY?: number;
  targetY?: number;
  cruiseAlt: number;
  cruiseSpeed: number;
  targetS: number | null;
  minimumDiveTime?: boolean;
  targetLat: number | null;
  dt: number;
  wallHalfWidth: number;
}

export interface LoftedRocketStepResult {
  age: number;
  s: number;
  lat: number;
  y: number;
  speed: number;
  pitchAngle: number;
}

/**
 * C1-smooth 3-phase skyward top-attack homing missile trajectory:
 * 1) Forward launch clearing kart (0..0.18s)
 * 2) Steep skyward boost up to cruiseAlt with slower horizontal advance (0.18..0.72s)
 * 3) Supersonic cruise + smooth terminal dive from the sky onto target
 */
export function stepLoftedRocketFlight(input: LoftedRocketStepInput): LoftedRocketStepResult {
  const dt = Math.max(0.001, input.dt);
  const nextAge = input.age + dt;
  const startY = input.startY ?? 0.95;
  const targetY = input.targetY ?? 0.95;
  const railEndY = startY + 0.95;
  let speed = input.cruiseSpeed;
  let nextY = input.y;
  let pitchAngle = 0;

  if (nextAge < 0.18) {
    // Phase 1: Shoot forward ahead of kart
    const u = nextAge / 0.18;
    speed = 60 + u * 16;
    nextY = startY + u * 0.95;
    pitchAngle = 0.12;
  } else if (nextAge < 0.72) {
    // Phase 2: Steep vertical booster climb up into the sky (slow forward ground speed so climb angle is ~45-55 deg)
    const u = (nextAge - 0.18) / 0.54;
    const smooth = u * u * (3 - 2 * u);
    speed = 54 - Math.sin(u * Math.PI) * 14 + u * 36;
    nextY = railEndY + smooth * (input.cruiseAlt - railEndY);
    pitchAngle = 0.85 * Math.sin(u * Math.PI * 0.85 + 0.1);
  } else {
    // Phase 3: Smooth acceleration to supersonic sky cruise + top-attack terminal dive
    const accelU = Math.min(1, (nextAge - 0.72) / 0.28);
    speed = 90 + accelU * (input.cruiseSpeed - 90);
    if (input.targetS !== null && nextAge >= 0.85) {
      const distAhead = Math.max(0, input.targetS - input.s);
      const diveWindow = 95;
      if (distAhead <= diveWindow) {
        const timeLimit = input.minimumDiveTime ? Math.min(1, (nextAge - .85) / .30) : 1;
        const diveU = Math.max(0, Math.min(timeLimit, 1 - distAhead / diveWindow));
        const diveEase = diveU * diveU * (3 - 2 * diveU);
        nextY = input.cruiseAlt + (targetY - input.cruiseAlt) * diveEase;
        pitchAngle = -0.68 * Math.sin(diveU * Math.PI * 0.5);
      } else {
        nextY = input.cruiseAlt;
        pitchAngle = 0;
      }
    } else {
      nextY = input.cruiseAlt;
      pitchAngle = 0;
    }
  }

  // At point-blank range keep the missile above the moving kart until the dive is readable.
  const nextS = input.minimumDiveTime && input.targetS !== null && nextAge < 1.15
    ? Math.max(input.s, Math.min(input.targetS, input.s + speed * dt))
    : input.s + speed * dt;
  let nextLat = input.lat;
  if (input.targetLat !== null && (input.targetS === null || input.targetS > input.s - 2)) {
    nextLat += (input.targetLat - nextLat) * (1 - Math.exp(-12 * dt));
    nextLat = Math.max(-input.wallHalfWidth, Math.min(input.wallHalfWidth, nextLat));
  }

  return { age: nextAge, s: nextS, lat: nextLat, y: nextY, speed, pitchAngle };
}

export function applyRocketFlip(
  target: RacerEntity,
  isLeaderDetonation: boolean,
): 'blocked' | 'phased' | 'hit' {
  if (target.crash || target.finished || target.invulnTimer > 0) return 'blocked';
  if (target.phaseTimer > 0) return 'phased';
  if (target.shieldTimer > 0) {
    target.shieldTimer = 0;
    target.invulnTimer = 0.55;
    target.hitFlashTimer = 0.18;
    return 'blocked';
  }
  const profile = CRASH_PROFILES.rocket;
  const baseDur = isLeaderDetonation ? 1.15 : 0.85;
  const adjustedDur = target.ramPlowTimer > 0 ? baseDur * 0.78 : baseDur;
  target.crash = { kind: 'rocket', age: 0 };
  target.flipDuration = adjustedDur;
  target.flipTimer = adjustedDur;
  target.spinTimer = Math.max(target.spinTimer, isLeaderDetonation ? 0.95 : 0.65);
  target.hitFlashTimer = 0.3;
  target.invulnTimer = profile.duration + 0.1;
  target.speed *= isLeaderDetonation ? 0.42 : 0.58;
  return 'hit';
}

export function activateCharacterAbility(racer: RacerEntity): AbilityId | null {
  if (racer.crash || racer.abilityCooldown > 0 || racer.finished) return null;
  const def = getCharacter(racer.customization.characterId);
  racer.abilityCooldown = def.abilityCooldown;

  switch (def.abilityId) {
    case 'gatling':
      racer.gatlingTimer = def.abilityDuration;
      racer.gatlingFireAccum = 0;
      racer.speed = Math.max(racer.speed + 3.5, 36);
      break;
    case 'ramPlow':
      racer.ramPlowTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 5.0, 40);
      break;
    case 'sawblade':
      racer.speed = Math.max(racer.speed + 2.5, 35);
      break;
    case 'cloakSpike':
      racer.phaseTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 4.0, 38);
      break;
    case 'harpoon':
      racer.harpoonTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 4.5, 38);
      break;
    case 'napalm':
      racer.napalmTimer = def.abilityDuration;
      racer.napalmDropAccum = 0;
      racer.speed = Math.max(racer.speed + 5.5, 41);
      break;
    case 'mortar':
      racer.speed = Math.max(racer.speed + 2.5, 35);
      break;
    case 'cryoNova':
      racer.speed = Math.max(racer.speed + 3.2, 36);
      break;
  }
  return def.abilityId;
}

export function computeRanks(racers: RacerEntity[]): void {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.s - a.s;
  });
  sorted.forEach((r, idx) => {
    r.rank = idx + 1;
  });
}

export interface KartCollisionPair {
  a: RacerEntity;
  b: RacerEntity;
  ramAttacker?: RacerEntity;
  ramVictim?: RacerEntity;
}

export function resolveKartCollisions(racers: RacerEntity[]): KartCollisionPair[] {
  const pairs: KartCollisionPair[] = [];
  const minS = 3.1;
  const minLat = 2.05;
  for (let i = 0; i < racers.length; i++) {
    const a = racers[i];
    if (a.crash || a.phaseTimer > 0) continue;
    for (let j = i + 1; j < racers.length; j++) {
      const b = racers[j];
      if (b.crash || b.phaseTimer > 0) continue;
      const ds = b.s - a.s;
      const dLat = b.lat - a.lat;
      if (Math.abs(ds) < minS && Math.abs(dLat) < minLat) {
        const pushLat = (minLat - Math.abs(dLat)) * 0.52 * (dLat >= 0 ? 1 : -1);
        a.lat = Math.max(-WALL_HALF_WIDTH, Math.min(WALL_HALF_WIDTH, a.lat - pushLat));
        b.lat = Math.max(-WALL_HALF_WIDTH, Math.min(WALL_HALF_WIDTH, b.lat + pushLat));
        a.latVel -= (dLat >= 0 ? 1 : -1) * 2.5;
        b.latVel += (dLat >= 0 ? 1 : -1) * 2.5;

        let ramAttacker: RacerEntity | undefined;
        let ramVictim: RacerEntity | undefined;
        if (a.ramPlowTimer > 0 && b.ramPlowTimer <= 0) {
          ramAttacker = a;
          ramVictim = b;
        } else if (b.ramPlowTimer > 0 && a.ramPlowTimer <= 0) {
          ramAttacker = b;
          ramVictim = a;
        }
        if (ramAttacker && ramVictim) {
          const outcome = applyHitToRacer(ramVictim, 0.95, 'ramPlow');
          if (outcome === 'hit') {
            ramAttacker.hitsLanded++;
            pairs.push({ a, b, ramAttacker, ramVictim });
            continue;
          }
        }
        pairs.push({ a, b });
      }
    }
  }
  return pairs;
}

export function getProgressPercent(s: number): number {
  const pct = ((s - START_S) / Math.max(1, FINISH_S - START_S)) * 100;
  return Math.max(0, Math.min(100, pct));
}

/** Disc drag preserves steering and honors the same defenses as other projectiles. */
export function applyDiscDrag(target: RacerEntity) {
  if (target.finished || target.crash || target.invulnTimer > 0 || target.ramPlowTimer > 0) return 'blocked';
  if (target.phaseTimer > 0) return 'phased';
  if (target.shieldTimer > 0) {
    target.shieldTimer = 0;
    target.invulnTimer = .55;
    return 'blocked';
  }
  if (target.cleanseTimer > 0) {
    target.cleanseTimer = 0;
    return 'blocked';
  }
  target.speed *= .76;
  target.discDrag = 1.15;
  target.hitFlashTimer = .22;
  return 'hit';
}

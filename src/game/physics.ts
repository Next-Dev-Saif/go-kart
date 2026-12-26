import {
  getCharacter,
  computeKartStats,
  type KartCustomization,
  type WeaponId,
  type AbilityId,
} from './catalog';
import { WALL_HALF_WIDTH, FINISH_S, START_S, sampleTrack } from './trackMath';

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
  isDrifting: boolean;
  driftIntensity: number;
  driftCharge: number;
  prevSpeed: number;
  prevLatVel: number;
  distanceTraveled: number;

  // Timers & status
  spinTimer: number;
  flipTimer: number;
  flipDuration: number;
  boostTimer: number;
  boostPower: number;
  shieldTimer: number;
  phaseTimer: number;
  overdriveTimer: number;
  empFlashTimer: number;
  magnetTimer: number;
  afterburnTimer: number;
  stabilizeTimer: number;
  mirageTimer: number;
  hitFlashTimer: number;
  invulnTimer: number;
  abilityCooldown: number;
  heldWeapon: WeaponId | null;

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
  drift: boolean;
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
    isDrifting: false,
    driftIntensity: 0,
    driftCharge: 0,
    prevSpeed: 0,
    prevLatVel: 0,
    distanceTraveled: 0,
    spinTimer: 0,
    flipTimer: 0,
    flipDuration: 0.9,
    boostTimer: 0,
    boostPower: 0,
    shieldTimer: 0,
    phaseTimer: 0,
    overdriveTimer: 0,
    empFlashTimer: 0,
    magnetTimer: 0,
    afterburnTimer: 0,
    stabilizeTimer: 0,
    mirageTimer: 0,
    hitFlashTimer: 0,
    invulnTimer: 0,
    abilityCooldown: 0,
    heldWeapon: null,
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
): { hitWall: boolean; finishedNow: boolean; driftBoostTriggered: boolean } {
  const clampedDt = Math.min(0.05, Math.max(0, dt));
  const stats = computeKartStats(racer.customization);
  const sample = sampleTrack(racer.s);
  const prevSpeed = racer.speed;
  const prevLatVel = racer.latVel;

  // Decrement active timers
  racer.abilityCooldown = Math.max(0, racer.abilityCooldown - clampedDt);
  racer.flipTimer = Math.max(0, racer.flipTimer - clampedDt);
  racer.boostTimer = Math.max(0, racer.boostTimer - clampedDt);
  racer.shieldTimer = Math.max(0, racer.shieldTimer - clampedDt);
  racer.phaseTimer = Math.max(0, racer.phaseTimer - clampedDt);
  racer.overdriveTimer = Math.max(0, racer.overdriveTimer - clampedDt);
  racer.empFlashTimer = Math.max(0, racer.empFlashTimer - clampedDt);
  racer.magnetTimer = Math.max(0, racer.magnetTimer - clampedDt);
  racer.afterburnTimer = Math.max(0, racer.afterburnTimer - clampedDt);
  racer.stabilizeTimer = Math.max(0, racer.stabilizeTimer - clampedDt);
  racer.mirageTimer = Math.max(0, racer.mirageTimer - clampedDt);
  racer.hitFlashTimer = Math.max(0, racer.hitFlashTimer - clampedDt);
  racer.invulnTimer = Math.max(0, racer.invulnTimer - clampedDt);

  // Snappy progressive steering — faster return/counter-steer snap than initial turn-in
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const targetSteer = racer.spinTimer > 0 ? 0 : steerInput;
  const isCounterOrRelease =
    Math.abs(targetSteer) < Math.abs(racer.steer) || targetSteer * racer.steer < 0;
  const steerRate = isCounterOrRelease ? 14.5 : 11.8;
  const steerBlend = 1 - Math.exp(-steerRate * clampedDt);
  racer.steer += (targetSteer - racer.steer) * steerBlend;

  // Compute downhill gravity assistance from actual track slope
  const gravityBonus = Math.max(0, -sample.slope) * 26;
  const isBoosting =
    racer.boostTimer > 0 ||
    racer.overdriveTimer > 0 ||
    racer.phaseTimer > 0 ||
    racer.afterburnTimer > 0 ||
    racer.mirageTimer > 0;

  let maxSpeed = stats.topSpeedMs + gravityBonus * 0.28;
  if (racer.overdriveTimer > 0) maxSpeed += 7.0;
  else if (racer.boostTimer > 0) maxSpeed += racer.boostPower || 11.5;
  else if (racer.phaseTimer > 0) maxSpeed += 4.2;
  else if (racer.magnetTimer > 0) maxSpeed += 4.8;
  else if (racer.afterburnTimer > 0) maxSpeed += 4.5;
  else if (racer.mirageTimer > 0) maxSpeed += 3.8;

  let driftBoostTriggered = false;

  if (racer.spinTimer > 0) {
    racer.spinTimer = Math.max(0, racer.spinTimer - clampedDt);
    racer.speed = Math.max(6, racer.speed - 22 * clampedDt);
    racer.latVel *= Math.exp(-5 * clampedDt);
    racer.isDrifting = false;
    racer.driftIntensity += (0 - racer.driftIntensity) * (1 - Math.exp(-10 * clampedDt));
    racer.driftCharge = 0;
  } else if (racer.finished) {
    // Gentle coast-down after finish line
    racer.speed = Math.max(0, racer.speed - 11 * clampedDt);
    racer.latVel *= Math.exp(-6 * clampedDt);
    racer.isDrifting = false;
    racer.driftIntensity += (0 - racer.driftIntensity) * (1 - Math.exp(-8 * clampedDt));
    racer.driftCharge = 0;
  } else {
    // Normal driving acceleration + downhill roll
    if (input.throttle || isBoosting) {
      const accelBoost = isBoosting ? 1.55 : 1.0;
      racer.speed += (stats.accelMs2 * accelBoost + gravityBonus * 0.45) * clampedDt;
    } else if (input.brake) {
      racer.speed -= 28 * clampedDt;
    } else {
      // Coasting downhill still slowly rolls due to slope
      racer.speed += (gravityBonus * 0.35 - 5.5) * clampedDt;
    }

    // Engage dynamic drift either explicitly (drift key) OR automatically when carving hard at speed
    const manualDrift = input.drift && racer.speed > 18 && Math.abs(racer.steer) > 0.25;
    const autoCarveDrift = racer.speed > 26 && Math.abs(racer.steer) > 0.62;
    racer.isDrifting = manualDrift || autoCarveDrift;
    const targetDrift = manualDrift ? 1.0 : autoCarveDrift ? 0.62 : 0;
    racer.driftIntensity +=
      (targetDrift - racer.driftIntensity) * (1 - Math.exp(-(targetDrift > racer.driftIntensity ? 6.5 : 8.5) * clampedDt));

    if (manualDrift) {
      racer.driftCharge = Math.min(1.5, racer.driftCharge + clampedDt);
    } else if (racer.driftCharge >= 0.72) {
      // Crisp mini-turbo release on straightening out from a held drift
      racer.boostTimer = Math.max(racer.boostTimer, 0.85);
      racer.boostPower = Math.max(racer.boostPower, 10.5);
      racer.driftCharge = 0;
      driftBoostTriggered = true;
    } else {
      racer.driftCharge = Math.max(0, racer.driftCharge - clampedDt * 2.5);
    }

    // Drift slows slightly less on tight curves while tightening turn bite
    const dragFactor = manualDrift ? 0.992 : 0.998;
    if (racer.speed > maxSpeed) {
      racer.speed += (maxSpeed - racer.speed) * (1 - Math.exp(-4.5 * clampedDt));
    } else {
      racer.speed *= Math.pow(dragFactor, clampedDt * 60);
    }
    racer.speed = Math.max(0, racer.speed);

    // Steering lateral velocity + speed-sensitive grip curve & centrifugal force
    const speedRatio = Math.min(1, racer.speed / 24);
    const highSpeedAuthority = 1.0 + Math.max(0, Math.min(0.22, (racer.speed - 28) / 80));
    const driftMultiplier = 1.0 + racer.driftIntensity * 0.36;
    const gripBonus = racer.stabilizeTimer > 0 ? 1.28 : 1.0;
    const desiredLatVel =
      racer.steer *
      (10.8 + stats.handlingRate * 3.4) *
      speedRatio *
      highSpeedAuthority *
      driftMultiplier *
      gripBonus;
    // Lower lateral damping during slides lets tail kick & glide smoothly
    const grip = (manualDrift ? 5.6 : autoCarveDrift ? 7.8 : 10.8) * gripBonus;
    racer.latVel += (desiredLatVel - racer.latVel) * (1 - Math.exp(-grip * clampedDt));

    // Centrifugal outward push on sharper corners so turns feel weighty & physical
    const centFactor = racer.stabilizeTimer > 0 ? 0.04 : 0.16;
    const centrifugal = sample.curvature * racer.speed * racer.speed * centFactor;
    racer.latVel -= centrifugal * clampedDt;
  }

  racer.s += racer.speed * clampedDt;
  racer.distanceTraveled += racer.speed * clampedDt;
  racer.lat += racer.latVel * clampedDt;

  // Dynamic visual yaw slip angle — pronounced 3D rear swing when carving & drifting corners
  const speedYawFactor = Math.min(1, racer.speed / 20);
  const lateralSlip = Math.max(-0.22, Math.min(0.22, -racer.latVel * 0.011));
  const steerYaw = -racer.steer * (0.24 + racer.driftIntensity * 0.24) * speedYawFactor;
  const targetHeading = Math.max(-0.52, Math.min(0.52, steerYaw + lateralSlip * 0.45));
  racer.headingOffset += (targetHeading - racer.headingOffset) * (1 - Math.exp(-9.5 * clampedDt));

  // True weight-transfer chassis roll (cornering G-force) & pitch (acceleration squat / brake dive)
  const safeDt = Math.max(0.008, clampedDt);
  const longAccel = (racer.speed - prevSpeed) / safeDt;
  const latAccel = (racer.latVel - prevLatVel) / safeDt;
  const targetPitch = Math.max(-0.075, Math.min(0.068, -longAccel * 0.0032));
  const targetRoll = Math.max(
    -0.145,
    Math.min(0.145, -racer.steer * 0.095 * speedYawFactor - latAccel * 0.0028),
  );
  racer.bodyPitch += (targetPitch - racer.bodyPitch) * (1 - Math.exp(-8.0 * clampedDt));
  racer.bodyRoll += (targetRoll - racer.bodyRoll) * (1 - Math.exp(-10.5 * clampedDt));
  racer.prevSpeed = prevSpeed;
  racer.prevLatVel = prevLatVel;

  // Track guardrail collision
  let hitWall = false;
  if (Math.abs(racer.lat) > WALL_HALF_WIDTH) {
    const sign = Math.sign(racer.lat);
    racer.lat = sign * WALL_HALF_WIDTH;
    if (Math.abs(racer.latVel) > 2.0) {
      hitWall = true;
      if (!racer.shieldTimer && !racer.phaseTimer) {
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

  return { hitWall, finishedNow, driftBoostTriggered };
}

export function applyHitToRacer(
  target: RacerEntity,
  duration = 0.72,
): 'blocked' | 'phased' | 'hit' {
  if (target.invulnTimer > 0) return 'blocked';
  if (target.phaseTimer > 0) return 'phased';
  if (target.shieldTimer > 0) {
    target.shieldTimer = 0;
    target.invulnTimer = 0.55;
    target.hitFlashTimer = 0.18;
    return 'blocked';
  }
  const adjustedDur = target.overdriveTimer > 0 ? duration * 0.65 : duration;
  target.spinTimer = adjustedDur;
  target.hitFlashTimer = 0.25;
  target.invulnTimer = 1.0;
  target.speed *= target.overdriveTimer > 0 ? 0.78 : 0.6;
  return 'hit';
}

export function pickRocketTarget(shooterS: number, shooterId: string, racers: RacerEntity[]): RacerEntity | null {
  let leader: RacerEntity | null = null;
  for (const r of racers) {
    if (r.id === shooterId || r.finished) continue;
    if (r.s <= shooterS + 1.5) continue;
    if (!leader || r.s > leader.s) {
      leader = r;
    }
  }
  return leader;
}

export function applyRocketFlip(
  target: RacerEntity,
  isLeaderDetonation: boolean,
): 'blocked' | 'phased' | 'hit' {
  if (target.invulnTimer > 0) return 'blocked';
  if (target.phaseTimer > 0) return 'phased';
  if (target.shieldTimer > 0) {
    target.shieldTimer = 0;
    target.invulnTimer = 0.55;
    target.hitFlashTimer = 0.18;
    return 'blocked';
  }
  const baseDur = isLeaderDetonation ? 1.15 : 0.85;
  const adjustedDur = target.overdriveTimer > 0 ? baseDur * 0.78 : baseDur;
  target.flipDuration = adjustedDur;
  target.flipTimer = adjustedDur;
  target.spinTimer = Math.max(target.spinTimer, isLeaderDetonation ? 0.95 : 0.65);
  target.hitFlashTimer = 0.3;
  target.invulnTimer = isLeaderDetonation ? 1.15 : 0.85;
  target.speed *= isLeaderDetonation ? 0.45 : 0.62;
  return 'hit';
}

export function activateCharacterAbility(racer: RacerEntity): AbilityId | null {
  if (racer.abilityCooldown > 0 || racer.finished) return null;
  const def = getCharacter(racer.customization.characterId);
  racer.abilityCooldown = def.abilityCooldown;

  switch (def.abilityId) {
    case 'overdrive':
      racer.overdriveTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 5.5, 42);
      break;
    case 'aegis':
      racer.shieldTimer = def.abilityDuration;
      break;
    case 'emp':
      racer.empFlashTimer = def.abilityDuration;
      break;
    case 'phase':
      racer.phaseTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 3.0, 34);
      break;
    case 'magnet':
      racer.magnetTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 3.5, 36);
      break;
    case 'afterburn':
      racer.afterburnTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 4.0, 37);
      break;
    case 'stabilize':
      racer.stabilizeTimer = def.abilityDuration;
      racer.spinTimer = 0;
      racer.invulnTimer = Math.max(racer.invulnTimer, 0.45);
      break;
    case 'mirage':
      racer.mirageTimer = def.abilityDuration;
      racer.speed = Math.max(racer.speed + 3.8, 35);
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

export function resolveKartCollisions(racers: RacerEntity[]): Array<{ a: RacerEntity; b: RacerEntity }> {
  const pairs: Array<{ a: RacerEntity; b: RacerEntity }> = [];
  const minS = 3.1;
  const minLat = 2.05;
  for (let i = 0; i < racers.length; i++) {
    const a = racers[i];
    if (a.phaseTimer > 0) continue;
    for (let j = i + 1; j < racers.length; j++) {
      const b = racers[j];
      if (b.phaseTimer > 0) continue;
      const ds = b.s - a.s;
      const dLat = b.lat - a.lat;
      if (Math.abs(ds) < minS && Math.abs(dLat) < minLat) {
        const pushLat = (minLat - Math.abs(dLat)) * 0.52 * (dLat >= 0 ? 1 : -1);
        a.lat = Math.max(-WALL_HALF_WIDTH, Math.min(WALL_HALF_WIDTH, a.lat - pushLat));
        b.lat = Math.max(-WALL_HALF_WIDTH, Math.min(WALL_HALF_WIDTH, b.lat + pushLat));
        a.latVel -= (dLat >= 0 ? 1 : -1) * 2.5;
        b.latVel += (dLat >= 0 ? 1 : -1) * 2.5;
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

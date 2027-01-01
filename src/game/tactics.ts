/** Course-relative combat rules. A launch owns its contacts, including in online races.
 * Playback uses the recorded decisions without performing contact detection again. */
import { WALL_HALF_WIDTH, FINISH_S, sampleTrack } from './trackMath';
import type { Tactic } from './catalog';
import type { RacerEntity } from './physics';

import { lifetime } from './catalog';
export { lifetime };

export type Decision = 'launch' | 'drag' | 'slip' | 'push' | 'boost' | 'break' | 'clear' | 'deflect' | 'miss' | 'pulse';

export interface TacticEvent {
  id: string;
  move: Tactic;
  phase: Decision;
  at: number;
  s: number;
  lat: number;
  aim: number;
  ownerId: string;
  targetId?: string;
  reference?: string;
}

export interface Field {
  shot: TacticEvent;
  hits: Set<string>;
  previous: number;
  shots: number;
  marked?: string;
  warned?: boolean;
}

export const clampLane = (lat: number, margin = .8) =>
  Math.max(-WALL_HALF_WIDTH + margin, Math.min(WALL_HALF_WIDTH - margin, lat));

export function inSight(owner: RacerEntity, rival: RacerEntity, range: number, width: number) {
  const distance = rival.s - owner.s;
  if (owner === rival || rival.finished || distance <= 0 || distance > range || Math.abs(owner.lat - rival.lat) > width) return false;
  const curve = sampleTrack(owner.s + distance / 2).curvature;
  return Math.abs(curve) * distance * distance / 8 < width;
}

export function clearSalvoArc(s: number, range = 54) {
  if (s + range >= FINISH_S) return false;
  for (let d = 0; d <= range; d += 2) if (sampleTrack(s + d).isTunnel) return false;
  return true;
}

export function smokeCenter(shot: TacticEvent, age: number) {
  return shot.s - 5 * Math.min(1, Math.max(0, age) / .36);
}

export function frostLane(shot: TacticEvent, distance: number) {
  return clampLane(shot.lat + shot.aim * distance - sampleTrack(shot.s).curvature * distance * distance * .5);
}

export function launchPosition(owner: RacerEntity, move: Tactic) {
  const behind = move === 'smoke' || move === 'snare';
  const aim = move === 'frost' ? Math.max(-.14, Math.min(.14, owner.latVel / Math.max(18, owner.speed)))
    : Math.sign(owner.steer) || (owner.lat < 0 ? -1 : 1);
  return {
    s: owner.s + (behind ? -3.6 : 0),
    lat: clampLane(owner.lat, move === 'gates' ? 2.15 : move === 'snare' ? 1.85 : .7),
    aim,
  };
}

export function decoyLane(lat: number, side: number) {
  const center = clampLane(lat, 3.5);
  return center + side * 3.1;
}

/** Shape calculations are shared with the visible wave and ribbon. */
export function waveRadius(distance: number) {
  return 1.15 + distance * .105;
}

export function zoneContact(field: Field, racer: RacerEntity, age: number): Decision | undefined {
  const { shot } = field;
  if (racer.finished || field.hits.has(racer.id)) return;
  if (racer.id === shot.ownerId && shot.move !== 'gates') return;
  const ds = racer.s - shot.s;
  const x = Math.abs(racer.lat - shot.lat);
  switch (shot.move) {
    case 'snare':
      if (age > .12 && Math.abs(ds) < 2.1 && x < 2.15) return 'drag';
      break;
    case 'gates':
      if (Math.abs(ds - 12) < 2.2 || Math.abs(ds - 27) < 2.2) {
        if (x < 1.53) return 'boost';
        if (x < 2.68) return 'drag';
      }
      break;
    case 'airCannon':
      if (ds >= field.previous * 92 - 1.7 && ds <= age * 92 + 1.7 && x < waveRadius(ds)) return 'push';
      break;
    case 'frost':
      if (ds > 1 && ds <= Math.min(70, age * 92) && Math.abs(racer.lat - frostLane(shot, ds)) < 1.6) return 'slip';
      break;
    case 'salvo':
      if (age >= lifetime.salvo && Math.abs(ds - 54) <= 3.8 &&
          Math.min(Math.abs(racer.lat), Math.abs(racer.lat - shot.aim * 4.4)) <= 2.05) return 'drag';
  }
}

/** Runtime state contains short-lived zones only. It never owns any GPU resources. */
export class TacticalField {
  readonly active = new Map<string, Field>();

  find(ownerId: string, move: Tactic) {
    for (const field of this.active.values()) {
      if (field.shot.phase === 'launch' && field.shot.ownerId === ownerId && field.shot.move === move) return field;
    }
  }

  hidden(racer: RacerEntity, now: number) {
    for (const { shot } of this.active.values()) {
      if (shot.move !== 'smoke') continue;
      const age = now - shot.at;
      if (age >= .36 && age < lifetime.smoke && Math.abs(racer.lat - shot.lat) < 2.7 &&
          Math.abs(racer.s - smokeCenter(shot, age)) < 8) return true;
    }
    return false;
  }

  /** Advance only attacks owned by this client. Effects are published once per victim. */
  step(field: Field, now: number, owner: RacerEntity, racers: RacerEntity[],
       emit: (phase: Decision, target?: RacerEntity, reference?: string, aim?: number) => void) {
    const { shot } = field;
    const age = now - shot.at;
    const target = racers.find(r => r.id === shot.targetId);
    if (shot.move === 'sling') {
      if (!target || owner.crash || !inSight(owner, target, 35, 2.8)) emit('break');
      else if (age >= lifetime.sling) emit('boost', owner, undefined, Math.sign(owner.steer) || shot.aim);
    } else if (shot.move === 'burst') {
      const rival = racers.find(r => r.id === field.marked);
      if (rival && !inSight(owner, rival, 42, 1.65)) field.marked = undefined;
      if (field.shots < 3 && age >= field.shots * .27 && !owner.crash) {
        field.shots++;
        let nearest: RacerEntity | undefined;
        for (const r of racers) {
          if (inSight(owner, r, 42, 1.65) && (!nearest || r.s < nearest.s)) nearest = r;
        }
        for (const { shot: wire } of this.active.values()) {
          if (wire.move === 'snare' && wire.s > owner.s && wire.s < (nearest?.s ?? owner.s + 42) &&
              Math.abs(wire.lat - 1.75 * wire.aim - owner.lat) < .9) {
            emit('clear', undefined, wire.id);
            nearest = undefined;
            break;
          }
        }
        emit('pulse', nearest, undefined, field.shots);
        if (nearest && field.marked === nearest.id && !field.hits.has(nearest.id)) {
          field.hits.add(nearest.id);
          emit('drag', nearest);
        }
        field.marked = nearest?.id;
      }
    } else if (['gates', 'snare', 'airCannon', 'frost', 'salvo'].includes(shot.move)) {
      if (shot.move === 'salvo' && age >= lifetime.salvo) emit('pulse');
      if (shot.move === 'airCannon') {
        for (const { shot: other } of this.active.values()) {
          if (other.move !== 'snare' && other.move !== 'smoke') continue;
          const ds = other.s - shot.s;
          if (ds >= 0 && ds <= age * 92 && Math.abs(other.lat - shot.lat) < waveRadius(ds)) {
            emit('clear', undefined, other.id);
          }
        }
      }
      for (const r of racers) {
        const result = zoneContact(field, r, age);
        if (!result) continue;
        field.hits.add(r.id);
        emit(result, r, undefined, result === 'push' ? Math.sign(r.lat - shot.lat) || shot.aim : shot.aim);
        if (shot.move === 'snare') break;
      }
    }
    field.previous = age;
  }
}

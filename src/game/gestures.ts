import { RACE_TUNING } from './raceTuning';

export type GestureKind = 'wave' | 'angry' | 'celebrate';
export interface GestureEvent {
  racerId: string;
  kind: GestureKind;
  t: number;
  duration: number;
  seed: number;
}

/** Stable cosmetic variation; deliberately independent of gameplay randomness. */
export function gestureSeed(id: string): number {
  let seed = 17;
  for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) >>> 0;
  return seed % 997;
}

/** Validate untrusted cosmetic messages before accepting or relaying them. */
export function isGestureEvent(value: unknown): value is GestureEvent {
  if (!value || typeof value !== 'object') return false;
  const e = value as GestureEvent;
  return typeof e.racerId === 'string' && e.racerId.length <= 80 &&
    ['wave', 'angry', 'celebrate'].includes(e.kind) &&
    Number.isFinite(e.t) && e.t >= 0 && e.t <= 3600 &&
    Number.isFinite(e.duration) && e.duration >= 0.5 && e.duration <= 2.5 &&
    Number.isInteger(e.seed) && e.seed >= 0 && e.seed < 1000;
}

/** Absolute-time envelope allows exact seeking and freezes naturally on pause. */
export function gestureWeight(event: GestureEvent | undefined, time: number): number {
  if (!event) return 0;
  const age = time - event.t;
  if (age <= 0 || age >= event.duration) return 0;
  const fade = Math.min(1, age / 0.28, (event.duration - age) / 0.35);
  return fade * fade * (3 - 2 * fade);
}

export interface GestureContext {
  racerId: string;
  time: number;
  steer: number;
  curvature: number;
  speed: number;
  recovering: boolean;
  hit: boolean;
  finished: boolean;
  rivalNearby: boolean;
  overtook: boolean;
  lastAt: number;
}

/** Safety and cooldown gates keep a gesture cosmetic and occasional. */
export function chooseGesture(c: GestureContext): GestureKind | null {
  if (c.recovering || c.time - c.lastAt < RACE_TUNING.gestureCooldown) return null;
  if (c.hit) return 'angry';
  if (c.finished) return 'celebrate';
  if (c.speed < 8 || Math.abs(c.steer) > 0.25 || Math.abs(c.curvature) > 0.003) return null;
  if (c.overtook && c.rivalNearby) return 'wave';
  const seed = gestureSeed(c.racerId);
  // Each racer has a different 20–27 second schedule, with a short trigger window.
  const period = 20 + seed % 8;
  return c.rivalNearby && c.time > 6 && (c.time + seed % period) % period < 0.25 ? 'wave' : null;
}

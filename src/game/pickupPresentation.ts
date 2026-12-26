import { RACE_TUNING } from './raceTuning';

/** Lifecycle scale is absolute-time based; collection is gated separately by respawnAt. */
export function pickupScale(time: number, respawnAt: number, reducedMotion = false): number {
  if (respawnAt <= 0) return 1;
  if (time < respawnAt) {
    if (reducedMotion) return 0;
    const age = time - (respawnAt - RACE_TUNING.pickupRespawn);
    return Math.max(0, 1 - Math.max(0, age) / 0.18);
  }
  if (reducedMotion) return 1;
  const progress = Math.min(1, (time - respawnAt) / 0.35);
  return progress * progress * (3 - 2 * progress);
}

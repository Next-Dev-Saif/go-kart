/** Shared by the room clock and offline presentation. All durations are seconds. */
export const LIGHTS_SECONDS = 3;
export const CREW_SHOT = 2.7;

export function gridDuration(count: number) {
  return Math.ceil(count * CREW_SHOT + 0.8);
}

export function gridShot(elapsed: number, count: number) {
  const index = Math.floor(Math.max(0, elapsed) / CREW_SHOT);
  return index < count ? index : -1;
}

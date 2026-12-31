export const REAR_SEAT = { x: 0, y: .752, z: .82 } as const;
export const REAR_GRIP = { x: .342, y: .95, z: .576 } as const;

/** Shared physical dimensions and conservative visual tuning (world units are metres). */
export const KART_WHEELS = [
  { x: -0.94, z: -0.88, r: 0.33, w: 0.28, side: -1 },
  { x: 0.94, z: -0.88, r: 0.33, w: 0.28, side: 1 },
  { x: -0.98, z: 0.86, r: 0.38, w: 0.38, side: -1 },
  { x: 0.98, z: 0.86, r: 0.38, w: 0.38, side: 1 },
] as const;

export const RACE_TUNING = {
  wheelbase: 1.74,
  frontTrack: 1.88,
  maxSteeringAngle: 0.46,
  pickupRespawn: 7.5,
  pickupReveal: 1.6,
  gestureDuration: 1.8,
  gestureCooldown: 7,
  maxGestures: 256,
} as const;

/** Positive input turns right: the model faces -Z, so its wheel yaw is negative. */
export function steeringAngles(steer: number, speed: number): [number, number] {
  const angle = Math.min(1, Math.abs(steer)) * RACE_TUNING.maxSteeringAngle /
    (1 + Math.max(0, speed - 12) * 0.014);
  if (angle < 0.00001) return [0, 0];
  const radius = RACE_TUNING.wheelbase / Math.tan(angle);
  const inner = Math.atan(RACE_TUNING.wheelbase / (radius - RACE_TUNING.frontTrack / 2));
  const outer = Math.atan(RACE_TUNING.wheelbase / (radius + RACE_TUNING.frontTrack / 2));
  return steer > 0 ? [-outer, -inner] : [inner, outer];
}

/** Distance-based rotation stays stable across FPS changes and replay seeking. */
export function wheelRotation(distance: number, radius: number): number {
  return -distance / Math.max(0.01, radius);
}

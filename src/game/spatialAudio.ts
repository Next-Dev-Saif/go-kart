/** 3D position or direction vector for spatial audio calculations. */
export interface SpatialVec3 {
  x: number;
  y: number;
  z: number;
}

/** Relative direction of a rival sound source from the camera listener. */
export type SpatialDirection = 'left' | 'right' | 'ahead' | 'behind';

/** Computed attenuation, stereo pan, air absorption, and HUD direction for a 3D sound source. */
export interface SpatialCue {
  distance: number;
  audible: boolean;
  gain: number;
  lowpassHz: number;
  pan: number;
  direction: SpatialDirection;
}

/**
 * Computes 3D distance attenuation, stereo pan, high-frequency air absorption,
 * and cardinal direction relative to the active camera listener.
 */
export function computeSpatialCue(
  listenerPos: SpatialVec3,
  listenerForward: SpatialVec3,
  listenerUp: SpatialVec3,
  sourcePos: SpatialVec3,
  maxDistance = 95,
): SpatialCue {
  const dx = sourcePos.x - listenerPos.x;
  const dy = sourcePos.y - listenerPos.y;
  const dz = sourcePos.z - listenerPos.z;
  const distance = Math.hypot(dx, dy, dz);

  if (!Number.isFinite(distance) || distance > maxDistance) {
    return {
      distance: Number.isFinite(distance) ? distance : maxDistance,
      audible: false,
      gain: 0,
      lowpassHz: 1800,
      pan: 0,
      direction: 'behind',
    };
  }

  // Forward unit vector
  const fLen = Math.hypot(listenerForward.x, listenerForward.y, listenerForward.z) || 1;
  const fx = listenerForward.x / fLen;
  const fy = listenerForward.y / fLen;
  const fz = listenerForward.z / fLen;

  // Right = normalize(forward x up)
  let rx = fy * listenerUp.z - fz * listenerUp.y;
  let ry = fz * listenerUp.x - fx * listenerUp.z;
  let rz = fx * listenerUp.y - fy * listenerUp.x;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  const invDist = distance > 0.001 ? 1 / distance : 0;
  const nx = dx * invDist;
  const ny = dy * invDist;
  const nz = dz * invDist;

  const pan = distance <= 0.001 ? 0 : Math.max(-1, Math.min(1, nx * rx + ny * ry + nz * rz));
  const forwardDot = distance <= 0.001 ? 1 : Math.max(-1, Math.min(1, nx * fx + ny * fy + nz * fz));

  let direction: SpatialDirection;
  if (Math.abs(pan) >= Math.abs(forwardDot) * 0.72 && Math.abs(pan) > 0.25) {
    direction = pan < 0 ? 'left' : 'right';
  } else {
    direction = forwardDot >= 0 ? 'ahead' : 'behind';
  }

  const refDistance = 6;
  const baseRolloff = distance <= refDistance ? 1 : Math.pow(refDistance / distance, 0.85);
  const fadeStart = maxDistance * 0.68;
  const tailFade =
    distance <= fadeStart ? 1 : Math.max(0, 1 - (distance - fadeStart) / Math.max(1, maxDistance - fadeStart));
  const gain = Math.max(0, Math.min(1, baseRolloff * tailFade));

  // Air absorption softens high frequencies smoothly with distance
  const distNorm = Math.max(0, Math.min(1, (distance - refDistance) / Math.max(1, maxDistance - refDistance)));
  const lowpassHz = Math.round(16000 - distNorm * 13900);

  return {
    distance,
    audible: gain > 0.01,
    gain,
    lowpassHz,
    pan,
    direction,
  };
}

/**
 * Wide-radius gain curve for incoming homing missiles without double panner attenuation.
 * Ensures players hear incoming rockets 3.5-5+ seconds before impact (~560m at ~103 m/s closing).
 */
export function computeMissileWarningGain(
  distance: number,
  maxDistance = 560,
  minGain = 0,
): number {
  const safeMax = Math.max(24, maxDistance);
  if (distance >= safeMax) {
    return minGain > 0 ? minGain : 0;
  }
  const fullDist = 18;
  const peakGain = 0.72;
  if (distance <= fullDist) {
    return Math.max(minGain, peakGain);
  }
  const norm = Math.max(0, Math.min(1, (distance - fullDist) / Math.max(1, safeMax - fullDist)));
  return Math.max(minGain, peakGain * Math.pow(1 - norm, 1.35));
}

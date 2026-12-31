export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TrackSample {
  s: number;
  pos: Vec3;
  tangent: Vec3;
  right: Vec3;
  up: Vec3;
  bank: number; // radians, positive tilts right side down
  curvature: number;
  slope: number; // negative when going downhill (dy/ds)
  halfWidth: number;
  isBridge: boolean;
  isTunnel: boolean;
  isLakeView: boolean;
}

export interface WeaponCrateDef {
  index: number;
  s: number;
  lat: number;
}

export interface BoostPadDef {
  index: number;
  s: number;
  lat: number;
  width: number;
  length: number;
}

export const ROAD_HALF_WIDTH = 7.6; // 15.2m wide alpine highway pass
export const WALL_HALF_WIDTH = 7.1; // playable lateral bound before guardrail bounce

// Multi-crest alpine/cyber/caldera/glacier descent (~4,400m) with uphill climbs, camelback bridges & valley plunges
const CONTROL_POINTS: Vec3[] = [
  { x: 0, y: 396, z: 0 },
  { x: 0, y: 386, z: -110 },
  { x: 42, y: 362, z: -225 },
  { x: 112, y: 344, z: -340 },
  { x: 140, y: 358, z: -465 },
  { x: 88, y: 368, z: -595 },
  { x: -16, y: 336, z: -720 },
  { x: -96, y: 314, z: -845 }, // High Steel Arch Gorge Bridge begins
  { x: -120, y: 324, z: -985 }, // Arched bridge crest above gorge river
  { x: -82, y: 294, z: -1115 }, // Upper Pine Switchbacks plunge
  { x: 14, y: 272, z: -1240 },
  { x: 118, y: 288, z: -1360 }, // Uphill switchback climb
  { x: 168, y: 266, z: -1495 },
  { x: 128, y: 240, z: -1630 }, // Granite Arch Tunnel entrance
  { x: 46, y: 224, z: -1760 },
  { x: -34, y: 212, z: -1890 }, // Tunnel exit
  { x: -116, y: 224, z: -2015 }, // Lakeview Overlook Crest
  { x: -158, y: 198, z: -2160 },
  { x: -132, y: 166, z: -2305 },
  { x: -48, y: 178, z: -2445 }, // Lakeview ridge roller climb
  { x: 56, y: 152, z: -2575 },
  { x: 132, y: 130, z: -2715 }, // Mid-Valley Timber Viaduct
  { x: 144, y: 142, z: -2860 }, // Viaduct arch crest
  { x: 78, y: 108, z: -2995 },
  { x: -24, y: 86, z: -3125 },
  { x: -108, y: 106, z: -3260 }, // Steep canyon climb
  { x: -116, y: 92, z: -3405 }, // Canyon Twin-Span Overpass approach
  { x: -58, y: 72, z: -3550 },
  { x: 28, y: 50, z: -3685 },
  { x: 86, y: 62, z: -3820 }, // Stadium kick-up crest
  { x: 64, y: 34, z: -3955 },
  { x: 14, y: 18, z: -4090 },
  { x: 0, y: 9, z: -4225 },
  { x: 0, y: 5, z: -4360 }, // Runoff past Valley Village finish
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function evalControlCurve(tNorm: number, points: Vec3[]): Vec3 {
  const segCount = points.length - 1;
  const scaled = Math.max(0, Math.min(1, tNorm)) * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;

  const p0 = points[Math.max(0, idx - 1)];
  const p1 = points[idx];
  const p2 = points[Math.min(segCount, idx + 1)];
  const p3 = points[Math.min(segCount, idx + 2)];

  return {
    x: catmullRom(p0.x, p1.x, p2.x, p3.x, localT),
    y: catmullRom(p0.y, p1.y, p2.y, p3.y, localT),
    z: catmullRom(p0.z, p1.z, p2.z, p3.z, localT),
  };
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

const SAMPLE_COUNT = 960;
function buildCourse(points: Vec3[], aerial: boolean) {
  const RAW_POINTS: Vec3[] = [];
  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    RAW_POINTS.push(evalControlCurve(i / SAMPLE_COUNT, points));
  }

  const SAMPLES: TrackSample[] = [];
  let accumS = 0;

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const p = RAW_POINTS[i];
    if (i > 0) {
      const prev = RAW_POINTS[i - 1];
      accumS += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    }
    const pPrev = RAW_POINTS[Math.max(0, i - 1)];
    const pNext = RAW_POINTS[Math.min(SAMPLE_COUNT, i + 1)];
    const rawT = { x: pNext.x - pPrev.x, y: pNext.y - pPrev.y, z: pNext.z - pPrev.z };
    const tangent = normalize(rawT);
    const worldUp: Vec3 = { x: 0, y: 1, z: 0 };
    const baseRight = normalize(cross(tangent, worldUp));

    const pBack = RAW_POINTS[Math.max(0, i - 5)];
    const pFwd = RAW_POINTS[Math.min(SAMPLE_COUNT, i + 5)];
    const t1 = normalize({ x: p.x - pBack.x, y: 0, z: p.z - pBack.z });
    const t2 = normalize({ x: pFwd.x - p.x, y: 0, z: pFwd.z - p.z });
    const crossY = t1.z * t2.x - t1.x * t2.z;
    const segDist = Math.max(1, Math.hypot(pFwd.x - pBack.x, pFwd.z - pBack.z));
    const curvature = crossY / segDist;

    const bank = Math.max(-0.1, Math.min(0.1, curvature * 12.0));
    const cosB = Math.cos(bank);
    const sinB = Math.sin(bank);
    const baseUp = normalize(cross(baseRight, tangent));
    const right: Vec3 = normalize({
      x: baseRight.x * cosB + baseUp.x * sinB,
      y: baseRight.y * cosB + baseUp.y * sinB,
      z: baseRight.z * cosB + baseUp.z * sinB,
    });
    const up = normalize(cross(right, tangent));

    const slope = tangent.y;
    const isBridge =
      (accumS >= 850 && accumS <= 1085) || // High Steel Arch Gorge Bridge
      (accumS >= 2780 && accumS <= 3010) || // Mid-Valley Timber Viaduct
      (accumS >= 3490 && accumS <= 3705); // Canyon Twin-Span Overpass Bridge
    const isTunnel = accumS >= 1660 && accumS <= 1895;
    const isLakeView = accumS >= 2040 && accumS <= 2530;

    SAMPLES.push({
      s: accumS,
      pos: p,
      tangent,
      right,
      up,
      bank,
      curvature,
      slope,
      halfWidth: ROAD_HALF_WIDTH,
      isBridge: aerial || isBridge,
      isTunnel: !aerial && isTunnel,
      isLakeView: !aerial && isLakeView,
    });
  }

  return { samples: SAMPLES, length: accumS, finish: accumS - 135 };
}

const ridge = buildCourse(CONTROL_POINTS, false);
const horizon = buildCourse([
  [0, 180, 0], [0, 186, -160], [-85, 213, -390], [-170, 259, -610],
  [-125, 291, -830], [80, 312, -1090], [206, 317, -1310],
  [180, 297, -1530], [15, 261, -1760], [-185, 236, -2000],
  [-240, 230, -2200], [-134, 252, -2410], [130, 277, -2690],
  [232, 271, -2910], [177, 238, -3150], [-42, 206, -3410],
  [-142, 178, -3610], [-95, 155, -3810], [0, 143, -4030],
  [0, 135, -4260], [0, 135, -4450],
].map(([x, y, z]) => ({ x, y, z })), true);

export const START_S = 24;
export const HORIZON_DISTANCE = horizon.finish - START_S;
export let TRACK_SAMPLES: readonly TrackSample[] = ridge.samples;
export let TRACK_TOTAL_LENGTH = ridge.length;
export let FINISH_S = ridge.finish;
export let PROJECTILE_LIMIT = 4380;

/** Switch the single client simulation and its renderers together before building the world. */
export function activateCourse(map: import('./maps').MapId): void {
  const aerial = map === 'horizon';
  const course = aerial ? horizon : ridge;
  TRACK_SAMPLES = course.samples;
  TRACK_TOTAL_LENGTH = course.length;
  FINISH_S = course.finish;
  PROJECTILE_LIMIT = aerial ? course.finish + 20 : 4380;
  WEAPON_CRATES = aerial ? horizonCrates : ridgeCrates;
  BOOST_PADS = aerial ? horizonPads : ridgePads;
}

export function sampleTrack(s: number): TrackSample {
  const clamped = Math.max(0, Math.min(TRACK_TOTAL_LENGTH, s));
  let lo = 0;
  let hi = TRACK_SAMPLES.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (TRACK_SAMPLES[mid].s <= clamped) lo = mid;
    else hi = mid;
  }
  const a = TRACK_SAMPLES[lo];
  const b = TRACK_SAMPLES[hi];
  const span = b.s - a.s || 1;
  const t = (clamped - a.s) / span;

  const lerp = (u: number, v: number) => u + (v - u) * t;
  const tangent = normalize({
    x: lerp(a.tangent.x, b.tangent.x),
    y: lerp(a.tangent.y, b.tangent.y),
    z: lerp(a.tangent.z, b.tangent.z),
  });
  const right = normalize({
    x: lerp(a.right.x, b.right.x),
    y: lerp(a.right.y, b.right.y),
    z: lerp(a.right.z, b.right.z),
  });
  const up = normalize(cross(right, tangent));

  return {
    s: clamped,
    pos: {
      x: lerp(a.pos.x, b.pos.x),
      y: lerp(a.pos.y, b.pos.y),
      z: lerp(a.pos.z, b.pos.z),
    },
    tangent,
    right,
    up,
    bank: lerp(a.bank, b.bank),
    curvature: lerp(a.curvature, b.curvature),
    slope: lerp(a.slope, b.slope),
    halfWidth: ROAD_HALF_WIDTH,
    isBridge: t < 0.5 ? a.isBridge : b.isBridge,
    isTunnel: t < 0.5 ? a.isTunnel : b.isTunnel,
    isLakeView: t < 0.5 ? a.isLakeView : b.isLakeView,
  };
}

export function roadToWorld(s: number, lat: number, yOffset = 0): Vec3 {
  const sample = sampleTrack(s);
  return {
    x: sample.pos.x + sample.right.x * lat + sample.up.x * yOffset,
    y: sample.pos.y + sample.right.y * lat + sample.up.y * yOffset,
    z: sample.pos.z + sample.right.z * lat + sample.up.z * yOffset,
  };
}

// Fast coarse-to-fine exact nearest sample lookup so roadbed carving never misses a curve vertex
export function getTrackDistanceToCenterline(x: number, z: number): { dist: number; sample: TrackSample } {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < TRACK_SAMPLES.length; i += 4) {
    const sp = TRACK_SAMPLES[i];
    const dx = x - sp.pos.x;
    const dz = z - sp.pos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  const lo = Math.max(0, bestIdx - 5);
  const hi = Math.min(TRACK_SAMPLES.length - 1, bestIdx + 5);
  for (let i = lo; i <= hi; i++) {
    const sp = TRACK_SAMPLES[i];
    const dx = x - sp.pos.x;
    const dz = z - sp.pos.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return { dist: Math.sqrt(bestDistSq), sample: TRACK_SAMPLES[bestIdx] };
}

export function getTerrainHeightAt(x: number, z: number): number {
  const { dist, sample } = getTrackDistanceToCenterline(x, z);
  const baseRoadY = sample.pos.y;
  // Wide cleared roadbed shelf (17.2m from centerline) guarantees zero mountain triangles ever clip onto the asphalt
  const edge = ROAD_HALF_WIDTH + 9.6;

  // Multi-octave deterministic alpine ridge relief
  const ridge =
    Math.sin(x * 0.011 + z * 0.008) * 26 +
    Math.cos(x * 0.024 - z * 0.019) * 12 +
    Math.sin(x * 0.052 + z * 0.044) * 3.8;

  if (sample.isBridge) {
    const gorgeDepth = Math.max(0, 1 - dist / 68) * 46;
    return baseRoadY - gorgeDepth - 4.0 + Math.max(0, dist - 42) * 0.3;
  }

  // Strictly depress terrain well beneath road deck & rumble curbs across the entire corridor
  if (dist <= edge) {
    return baseRoadY - 2.15;
  }

  const sideDist = dist - edge;
  const rawT = Math.min(1, sideDist / 34);
  // Quadratic smooth ease-out keeps terrain low right outside the road shoulder so diagonal mesh quads never cut up through the road
  const blend = rawT * rawT * (3 - 2 * rawT) * rawT;

  const dx = x - sample.pos.x;
  const dz = z - sample.pos.z;
  const sideSign = dx * sample.right.x + dz * sample.right.z >= 0 ? 1 : -1;

  // Steep alpine cutbank on left, sweeping vista valley on right (dropping deeply at Lakeview!)
  if (sample.isLakeView && sideSign < 0 && sideDist < 130) {
    const lakeDrop = Math.min(1, sideDist / 48) * 38;
    return baseRoadY - 2.15 - lakeDrop + blend * ridge * 0.14;
  }

  const cliffProfile =
    sideSign < 0
      ? Math.pow(sideDist, 1.05) * 0.5 + Math.max(0, ridge) * 0.6
      : sideDist < 58
        ? -Math.sin((sideDist / 58) * Math.PI) * 15.0 + ridge * 0.22
        : (sideDist - 58) * 0.45 + ridge * 0.72;

  // Nearest-point distance becomes radial beyond the final sample. Fade into
  // a broad valley floor here so the left/right cliff profiles never form an end wall.
  const end = TRACK_SAMPLES[TRACK_SAMPLES.length - 1].pos;
  const approach = Math.max(0, Math.min(1, (end.z + 610 - z) / 530));
  const valley = approach * approach * (3 - 2 * approach);
  const lateral = Math.abs(x - sample.pos.x);
  const foothills = Math.max(0, lateral - 46) * (0.24 + ridge * 0.002);
  return baseRoadY - 2.15 + blend * (cliffProfile * (1 - valley) + foothills * valley);
}

// 16 rows of Weapon Crates (48 pickups across the grand ~4,400m pass)
const CRATE_ROWS = [
  92, 445, 700, 960, 1230, 1510, 1780, 2060,
  2340, 2610, 2890, 3170, 3440, 3690, 3960, 4190,
];
const CRATE_LANES = [-4.2, 0, 4.2];

const ridgeCrates: readonly WeaponCrateDef[] = CRATE_ROWS.flatMap((s, rowIdx) =>
  CRATE_LANES.map((lat, laneIdx) => ({
    index: rowIdx * CRATE_LANES.length + laneIdx,
    s,
    lat,
  })),
);

const ridgePads: readonly BoostPadDef[] = [
  { index: 0, s: 120, lat: -2.4, width: 3.2, length: 10 },
  { index: 1, s: 335, lat: 2.8, width: 3.2, length: 10 },
  { index: 2, s: 585, lat: -2.2, width: 3.2, length: 10 },
  { index: 3, s: 970, lat: 0, width: 4.0, length: 12 }, // High gorge bridge
  { index: 4, s: 1350, lat: 2.5, width: 3.2, length: 10 },
  { index: 5, s: 1775, lat: 0, width: 3.8, length: 11 }, // Inside granite tunnel
  { index: 6, s: 2150, lat: -2.6, width: 3.2, length: 10 },
  { index: 7, s: 2430, lat: 2.4, width: 3.2, length: 10 }, // Lakeview shelf
  { index: 8, s: 2895, lat: 0, width: 3.8, length: 11 }, // Timber viaduct
  { index: 9, s: 3240, lat: -2.4, width: 3.2, length: 10 },
  { index: 10, s: 3595, lat: 0, width: 4.0, length: 12 }, // Canyon overpass bridge
  { index: 11, s: 3860, lat: 2.4, width: 3.2, length: 10 },
  { index: 12, s: 4100, lat: -2.2, width: 3.2, length: 10 },
  { index: 13, s: 4320, lat: 0, width: 4.4, length: 13 }, // Final village sprint
];

// Preserve pickup indices and multiplayer cooldown keys across both layouts.
const horizonCrates = [...ridgeCrates, ...CRATE_LANES.map((lat, lane) => ({
  index: ridgeCrates.length + lane, s: 4550, lat,
}))];
const horizonPads = [...ridgePads, { index: ridgePads.length, s: 4690, lat: 0, width: 4, length: 12 }];
export let WEAPON_CRATES: readonly WeaponCrateDef[] = ridgeCrates;
export let BOOST_PADS: readonly BoostPadDef[] = ridgePads;

import { HORIZON_DISTANCE, WALL_HALF_WIDTH } from './trackMath';

export type MapId = 'pinecrest' | 'cyberpunk' | 'volcano' | 'ice' | 'air' | 'desert' | 'horizon';

export const MAP_IDS: readonly MapId[] = ['pinecrest', 'cyberpunk', 'volcano', 'ice', 'air', 'desert', 'horizon'];

export type TrackObstacleKind =
  | 'laserGate'
  | 'cyberPylon'
  | 'volcanoRock'
  | 'lavaGeyser'
  | 'iceBoulder'
  | 'blackIce'
  | 'skyMine'
  | 'gustRing'
  | 'duneBoulder'
  | 'dustDevil';

export interface TrackObstacleDef {
  id: string;
  kind: TrackObstacleKind;
  s: number;
  baseLat: number;
  radius: number;
  /** For moving barriers (laserGate), lateral oscillation amplitude in meters */
  sweepAmp?: number;
  /** Angular oscillation frequency in rad/s */
  sweepSpeed?: number;
  /** Phase offset in radians */
  phase?: number;
  /** For hazard pulse vents (lavaGeyser), cycle duration in seconds */
  pulsePeriod?: number;
}

export interface MapDef {
  id: MapId;
  airborne?: boolean;
  name: string;
  subtitle: string;
  lengthLabel: string;
  accentHex: string;
  badgeText: string;
  bannerUrl: string;
  hazardSummary: string;
  skyTopHex: string;
  skyHorizonHex: string;
  difficulty: 'Classic' | 'Technical' | 'Brutal' | 'Slippery' | 'Aerial' | 'Arid';
}

export const MAP_STORAGE_KEY = 'apex-ridge-selected-map-v1';

export const MAPS: Record<MapId, MapDef> = {
  pinecrest: {
    id: 'pinecrest',
    name: 'Pinecrest Pass',
    subtitle: 'Golden-Hour Alpine Ridge',
    lengthLabel: '4.4 KM',
    accentHex: '#f59e0b',
    badgeText: 'ALPINE',
    bannerUrl: '/src/assets/images/alpine_meadow_tile_1797717340256.jpg',
    hazardSummary: 'Fast sweepers, timber viaduct & carved granite tunnel',
    skyTopHex: '#2c5c8f',
    skyHorizonHex: '#ebd5b7',
    difficulty: 'Classic',
  },
  cyberpunk: {
    id: 'cyberpunk',
    name: 'Neo District',
    subtitle: 'Futuristic Cyber City',
    lengthLabel: '4.4 KM',
    accentHex: '#22d3ee',
    badgeText: 'CYBERPUNK',
    bannerUrl: '/src/assets/images/map_cyberpunk_banner_1797936838161.jpg',
    hazardSummary: 'Sweeping laser gates & neon holo-pylon chicanes',
    skyTopHex: '#050814',
    skyHorizonHex: '#2b134e',
    difficulty: 'Technical',
  },
  volcano: {
    id: 'volcano',
    name: 'Obsidian Caldera',
    subtitle: 'Erupting peaks & rivers of lava',
    lengthLabel: '4.4 KM',
    accentHex: '#f97316',
    badgeText: 'VOLCANO',
    bannerUrl: '/src/assets/images/map_volcano_banner_1797936838241.jpg',
    hazardSummary: 'Jagged basalt boulders & erupting magma geysers',
    skyTopHex: '#1f0b07',
    skyHorizonHex: '#a33a12',
    difficulty: 'Brutal',
  },
  ice: {
    id: 'ice',
    name: 'Glacier Summit',
    subtitle: 'High-Altitude Ice Ridge',
    lengthLabel: '4.4 KM',
    accentHex: '#38bdf8',
    badgeText: 'ICE',
    bannerUrl: '/src/assets/images/map_ice_banner_1797936837080.jpg',
    hazardSummary: 'Crystalline ice boulders & slick black-ice patches',
    skyTopHex: '#4f8ec9',
    skyHorizonHex: '#e0f2ff',
    difficulty: 'Slippery',
  },
  air: {
    id: 'air',
    airborne: true,
    name: 'Stratosphere Skyway',
    subtitle: 'Balloon-Suspended Cloud Highway',
    lengthLabel: '4.4 KM',
    accentHex: '#0ea5e9',
    badgeText: 'AIR',
    bannerUrl: '/map_air_banner.svg',
    hazardSummary: 'Hovering flight karts, storm tether mines & sky vortices',
    skyTopHex: '#1d4ed8',
    skyHorizonHex: '#e0f2fe',
    difficulty: 'Aerial',
  },
  horizon: {
    id: 'horizon',
    airborne: true,
    name: 'Midnight Horizon',
    subtitle: 'New Year flight · Dec 26 – Jan 7 UTC',
    lengthLabel: (HORIZON_DISTANCE / 1000).toFixed(1) + ' KM',
    accentHex: '#ffd381',
    badgeText: 'NEW YEAR',
    bannerUrl: '/map_horizon_banner.svg',
    hazardSummary: 'Fly through sky mines and gust rings toward the midnight fireworks',
    skyTopHex: '#080f30',
    skyHorizonHex: '#e99071',
    difficulty: 'Aerial',
  },
  desert: {
    id: 'desert',
    name: 'Redrock Dunes',
    subtitle: 'Scorching Canyon & Sandsea',
    lengthLabel: '4.4 KM',
    accentHex: '#eab308',
    badgeText: 'DESERT',
    bannerUrl: '/map_desert_banner.svg',
    hazardSummary: 'Sweeping dust devils & terraced sandstone boulders',
    skyTopHex: '#1d4ed8',
    skyHorizonHex: '#fde68a',
    difficulty: 'Arid',
  },
};

/** Annual UTC window, December 26 through January 7 inclusive. */
export function newYearEdition(now = Date.now()): number {
  const date = new Date(now);
  const year = date.getUTCFullYear();
  if (date.getUTCMonth() === 11 && date.getUTCDate() >= 26) return year + 1;
  if (date.getUTCMonth() === 0 && date.getUTCDate() <= 7) return year;
  return 0;
}

export function trackBadge(map: MapDef, edition = newYearEdition()): string {
  return map.id === 'horizon' && edition ? `NEW YEAR ${edition}` : map.badgeText;
}

export function availableMaps(edition = newYearEdition()): MapDef[] {
  const permanent = STANDARD_MAPS.map(id => MAPS[id]);
  return edition ? [MAPS.horizon, ...permanent] : permanent;
}

const STANDARD_MAPS = MAP_IDS.filter(id => id !== 'horizon');

export function isValidMapId(value: unknown): value is MapId {
  return typeof value === 'string' && (MAP_IDS as readonly string[]).includes(value);
}

export function pickRandomMapId(rng: () => number = Math.random): MapId {
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * STANDARD_MAPS.length);
  return STANDARD_MAPS[idx];
}

export function loadSelectedMap(): MapId {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(MAP_STORAGE_KEY) : null;
    if (isValidMapId(raw) && (raw !== 'horizon' || newYearEdition())) return raw;
  } catch {
    // ignore storage errors
  }
  return 'pinecrest';
}

export function saveSelectedMap(mapId: MapId): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MAP_STORAGE_KEY, mapId);
    }
  } catch {
    // ignore storage errors
  }
}

const CYBERPUNK_OBSTACLES: readonly TrackObstacleDef[] = [
  { id: 'cy-1', kind: 'cyberPylon', s: 220, baseLat: -3.2, radius: 1.15 },
  { id: 'cy-2', kind: 'laserGate', s: 390, baseLat: 0, radius: 1.55, sweepAmp: 4.3, sweepSpeed: 1.75, phase: 0 },
  { id: 'cy-3', kind: 'cyberPylon', s: 615, baseLat: 3.3, radius: 1.15 },
  { id: 'cy-4', kind: 'cyberPylon', s: 790, baseLat: -2.8, radius: 1.15 },
  { id: 'cy-5', kind: 'laserGate', s: 1055, baseLat: 0, radius: 1.55, sweepAmp: 4.4, sweepSpeed: 2.0, phase: 1.2 },
  { id: 'cy-6', kind: 'cyberPylon', s: 1295, baseLat: 2.6, radius: 1.15 },
  { id: 'cy-7', kind: 'cyberPylon', s: 1450, baseLat: -3.5, radius: 1.15 },
  { id: 'cy-8', kind: 'laserGate', s: 1620, baseLat: 0, radius: 1.55, sweepAmp: 4.2, sweepSpeed: 1.9, phase: 2.5 },
  { id: 'cy-9', kind: 'cyberPylon', s: 1920, baseLat: 0.4, radius: 1.15 },
  { id: 'cy-10', kind: 'laserGate', s: 2180, baseLat: 0, radius: 1.55, sweepAmp: 4.5, sweepSpeed: 2.15, phase: 0.7 },
  { id: 'cy-11', kind: 'cyberPylon', s: 2475, baseLat: -3.1, radius: 1.15 },
  { id: 'cy-12', kind: 'cyberPylon', s: 2710, baseLat: 3.0, radius: 1.15 },
  { id: 'cy-13', kind: 'laserGate', s: 3040, baseLat: 0, radius: 1.55, sweepAmp: 4.4, sweepSpeed: 2.2, phase: 3.1 },
  { id: 'cy-14', kind: 'cyberPylon', s: 3320, baseLat: -2.7, radius: 1.15 },
  { id: 'cy-15', kind: 'laserGate', s: 3630, baseLat: 0, radius: 1.55, sweepAmp: 4.3, sweepSpeed: 2.35, phase: 1.8 },
  { id: 'cy-16', kind: 'cyberPylon', s: 3825, baseLat: 3.1, radius: 1.15 },
  { id: 'cy-17', kind: 'cyberPylon', s: 4040, baseLat: -2.5, radius: 1.15 },
  { id: 'cy-18', kind: 'laserGate', s: 4235, baseLat: 0, radius: 1.55, sweepAmp: 4.2, sweepSpeed: 2.0, phase: 0.4 },
];

const VOLCANO_OBSTACLES: readonly TrackObstacleDef[] = [
  { id: 'vo-1', kind: 'volcanoRock', s: 235, baseLat: 3.2, radius: 1.5 },
  { id: 'vo-2', kind: 'lavaGeyser', s: 410, baseLat: -2.6, radius: 2.05, pulsePeriod: 3.6, phase: 0.0 },
  { id: 'vo-3', kind: 'volcanoRock', s: 620, baseLat: -3.3, radius: 1.55 },
  { id: 'vo-4', kind: 'lavaGeyser', s: 820, baseLat: 2.4, radius: 2.05, pulsePeriod: 3.4, phase: 1.4 },
  { id: 'vo-5', kind: 'volcanoRock', s: 1095, baseLat: 0.5, radius: 1.5 },
  { id: 'vo-6', kind: 'lavaGeyser', s: 1325, baseLat: -2.2, radius: 2.05, pulsePeriod: 3.8, phase: 2.1 },
  { id: 'vo-7', kind: 'volcanoRock', s: 1580, baseLat: 3.4, radius: 1.55 },
  { id: 'vo-8', kind: 'volcanoRock', s: 1845, baseLat: -3.1, radius: 1.45 },
  { id: 'vo-9', kind: 'lavaGeyser', s: 2010, baseLat: 2.1, radius: 2.05, pulsePeriod: 3.2, phase: 0.8 },
  { id: 'vo-10', kind: 'volcanoRock', s: 2260, baseLat: -2.8, radius: 1.55 },
  { id: 'vo-11', kind: 'lavaGeyser', s: 2515, baseLat: 0.0, radius: 2.1, pulsePeriod: 3.5, phase: 1.9 },
  { id: 'vo-12', kind: 'volcanoRock', s: 2745, baseLat: 3.2, radius: 1.5 },
  { id: 'vo-13', kind: 'lavaGeyser', s: 3075, baseLat: -2.7, radius: 2.05, pulsePeriod: 3.3, phase: 2.6 },
  { id: 'vo-14', kind: 'volcanoRock', s: 3340, baseLat: 2.8, radius: 1.55 },
  { id: 'vo-15', kind: 'lavaGeyser', s: 3655, baseLat: 2.2, radius: 2.05, pulsePeriod: 3.7, phase: 0.5 },
  { id: 'vo-16', kind: 'volcanoRock', s: 3880, baseLat: -3.1, radius: 1.5 },
  { id: 'vo-17', kind: 'lavaGeyser', s: 4070, baseLat: 0.0, radius: 2.1, pulsePeriod: 3.4, phase: 1.2 },
  { id: 'vo-18', kind: 'volcanoRock', s: 4240, baseLat: 2.9, radius: 1.45 },
];

const ICE_OBSTACLES: readonly TrackObstacleDef[] = [
  { id: 'ic-1', kind: 'blackIce', s: 205, baseLat: -2.2, radius: 2.75 },
  { id: 'ic-2', kind: 'iceBoulder', s: 375, baseLat: 3.1, radius: 1.45 },
  { id: 'ic-3', kind: 'blackIce', s: 560, baseLat: 1.9, radius: 2.9 },
  { id: 'ic-4', kind: 'iceBoulder', s: 780, baseLat: -3.2, radius: 1.5 },
  { id: 'ic-5', kind: 'blackIce', s: 1020, baseLat: 0.0, radius: 3.0 },
  { id: 'ic-6', kind: 'iceBoulder', s: 1275, baseLat: 2.9, radius: 1.5 },
  { id: 'ic-7', kind: 'blackIce', s: 1490, baseLat: -2.4, radius: 2.85 },
  { id: 'ic-8', kind: 'iceBoulder', s: 1715, baseLat: 2.6, radius: 1.45 },
  { id: 'ic-9', kind: 'blackIce', s: 1965, baseLat: 0.2, radius: 2.95 },
  { id: 'ic-10', kind: 'iceBoulder', s: 2225, baseLat: -3.1, radius: 1.5 },
  { id: 'ic-11', kind: 'blackIce', s: 2495, baseLat: 2.3, radius: 2.9 },
  { id: 'ic-12', kind: 'iceBoulder', s: 2730, baseLat: -2.8, radius: 1.5 },
  { id: 'ic-13', kind: 'blackIce', s: 3025, baseLat: -1.8, radius: 2.95 },
  { id: 'ic-14', kind: 'iceBoulder', s: 3295, baseLat: 3.0, radius: 1.45 },
  { id: 'ic-15', kind: 'blackIce', s: 3560, baseLat: 1.8, radius: 2.9 },
  { id: 'ic-16', kind: 'iceBoulder', s: 3810, baseLat: -3.0, radius: 1.5 },
  { id: 'ic-17', kind: 'blackIce', s: 4030, baseLat: -0.4, radius: 3.0 },
  { id: 'ic-18', kind: 'iceBoulder', s: 4235, baseLat: 2.8, radius: 1.45 },
];

const AIR_OBSTACLES: readonly TrackObstacleDef[] = [
  { id: 'ai-1', kind: 'gustRing', s: 230, baseLat: -2.8, radius: 1.65 },
  { id: 'ai-2', kind: 'skyMine', s: 415, baseLat: 0, radius: 1.5, sweepAmp: 3.6, sweepSpeed: 1.5, phase: 0.2 },
  { id: 'ai-3', kind: 'gustRing', s: 640, baseLat: 3.0, radius: 1.65 },
  { id: 'ai-4', kind: 'skyMine', s: 845, baseLat: 0, radius: 1.5, sweepAmp: 3.8, sweepSpeed: 1.65, phase: 1.5 },
  { id: 'ai-5', kind: 'gustRing', s: 1080, baseLat: -2.5, radius: 1.7 },
  { id: 'ai-6', kind: 'skyMine', s: 1320, baseLat: 2.6, radius: 1.45, sweepAmp: 2.2, sweepSpeed: 1.4, phase: 0.8 },
  { id: 'ai-7', kind: 'gustRing', s: 1560, baseLat: 2.4, radius: 1.65 },
  { id: 'ai-8', kind: 'skyMine', s: 1810, baseLat: 0, radius: 1.5, sweepAmp: 4.1, sweepSpeed: 1.7, phase: 2.3 },
  { id: 'ai-9', kind: 'gustRing', s: 2050, baseLat: -3.1, radius: 1.65 },
  { id: 'ai-10', kind: 'skyMine', s: 2310, baseLat: 0, radius: 1.5, sweepAmp: 3.9, sweepSpeed: 1.8, phase: 0.4 },
  { id: 'ai-11', kind: 'gustRing', s: 2560, baseLat: 2.9, radius: 1.7 },
  { id: 'ai-12', kind: 'skyMine', s: 2820, baseLat: -2.4, radius: 1.45, sweepAmp: 2.4, sweepSpeed: 1.55, phase: 1.9 },
  { id: 'ai-13', kind: 'gustRing', s: 3090, baseLat: 0.3, radius: 1.65 },
  { id: 'ai-14', kind: 'skyMine', s: 3360, baseLat: 0, radius: 1.5, sweepAmp: 4.0, sweepSpeed: 1.9, phase: 2.8 },
  { id: 'ai-15', kind: 'gustRing', s: 3630, baseLat: -2.7, radius: 1.65 },
  { id: 'ai-16', kind: 'skyMine', s: 3910, baseLat: 0, radius: 1.5, sweepAmp: 3.7, sweepSpeed: 1.75, phase: 1.1 },
  { id: 'ai-17', kind: 'gustRing', s: 4160, baseLat: 2.6, radius: 1.65 },
];

const DESERT_OBSTACLES: readonly TrackObstacleDef[] = [
  { id: 'ds-1', kind: 'duneBoulder', s: 225, baseLat: 3.1, radius: 1.55 },
  { id: 'ds-2', kind: 'dustDevil', s: 405, baseLat: 0, radius: 1.85, sweepAmp: 3.7, sweepSpeed: 1.35, phase: 0.0 },
  { id: 'ds-3', kind: 'duneBoulder', s: 610, baseLat: -3.2, radius: 1.55 },
  { id: 'ds-4', kind: 'dustDevil', s: 825, baseLat: 0, radius: 1.85, sweepAmp: 3.9, sweepSpeed: 1.45, phase: 1.3 },
  { id: 'ds-5', kind: 'duneBoulder', s: 1065, baseLat: 2.7, radius: 1.5 },
  { id: 'ds-6', kind: 'dustDevil', s: 1310, baseLat: 0, radius: 1.9, sweepAmp: 4.0, sweepSpeed: 1.5, phase: 2.2 },
  { id: 'ds-7', kind: 'duneBoulder', s: 1570, baseLat: -2.9, radius: 1.55 },
  { id: 'ds-8', kind: 'duneBoulder', s: 1835, baseLat: 3.2, radius: 1.5 },
  { id: 'ds-9', kind: 'dustDevil', s: 2040, baseLat: 0, radius: 1.85, sweepAmp: 4.1, sweepSpeed: 1.55, phase: 0.7 },
  { id: 'ds-10', kind: 'duneBoulder', s: 2295, baseLat: -2.7, radius: 1.55 },
  { id: 'ds-11', kind: 'dustDevil', s: 2545, baseLat: 0, radius: 1.9, sweepAmp: 3.8, sweepSpeed: 1.6, phase: 1.8 },
  { id: 'ds-12', kind: 'duneBoulder', s: 2790, baseLat: 2.9, radius: 1.5 },
  { id: 'ds-13', kind: 'dustDevil', s: 3060, baseLat: 0, radius: 1.85, sweepAmp: 4.2, sweepSpeed: 1.65, phase: 2.7 },
  { id: 'ds-14', kind: 'duneBoulder', s: 3330, baseLat: -3.0, radius: 1.55 },
  { id: 'ds-15', kind: 'dustDevil', s: 3610, baseLat: 0, radius: 1.9, sweepAmp: 4.0, sweepSpeed: 1.7, phase: 0.5 },
  { id: 'ds-16', kind: 'duneBoulder', s: 3860, baseLat: 2.8, radius: 1.5 },
  { id: 'ds-17', kind: 'dustDevil', s: 4085, baseLat: 0, radius: 1.85, sweepAmp: 3.6, sweepSpeed: 1.45, phase: 1.5 },
  { id: 'ds-18', kind: 'duneBoulder', s: 4240, baseLat: -2.8, radius: 1.5 },
];

const HORIZON_OBSTACLES: readonly TrackObstacleDef[] = [
  ...AIR_OBSTACLES,
  { id: 'hz-19', kind: 'gustRing', s: 4430, baseLat: 2.6, radius: 1.6 },
  { id: 'hz-20', kind: 'skyMine', s: 4630, baseLat: 0, radius: 1.45, sweepAmp: 3.4, sweepSpeed: 1.4 },
];

export function getMapObstacles(mapId: MapId): readonly TrackObstacleDef[] {
  switch (mapId) {
    case 'cyberpunk':
      return CYBERPUNK_OBSTACLES;
    case 'volcano':
      return VOLCANO_OBSTACLES;
    case 'ice':
      return ICE_OBSTACLES;
    case 'horizon':
      return HORIZON_OBSTACLES;
    case 'air':
      return AIR_OBSTACLES;
    case 'desert':
      return DESERT_OBSTACLES;
    case 'pinecrest':
    default:
      return [];
  }
}

export function getActiveObstacleLat(obs: TrackObstacleDef, raceTime: number): number {
  if (!obs.sweepAmp || !obs.sweepSpeed) return obs.baseLat;
  const raw = obs.baseLat + Math.sin(raceTime * obs.sweepSpeed + (obs.phase ?? 0)) * obs.sweepAmp;
  const maxSafe = WALL_HALF_WIDTH - 0.8;
  return Math.max(-maxSafe, Math.min(maxSafe, raw));
}

/**
 * Returns 0..1 intensity of a pulsing hazard (e.g. magma geyser). Values >= 0.58 are actively erupting & dangerous.
 */
export function getObstacleEruptionIntensity(obs: TrackObstacleDef, raceTime: number): number {
  if (obs.kind !== 'lavaGeyser') return 1;
  const period = obs.pulsePeriod ?? 3.5;
  const wave = Math.sin(((raceTime + (obs.phase ?? 0)) / period) * Math.PI * 2);
  return Math.max(0, Math.min(1, (wave + 1) * 0.5));
}

import type { TrackObstacleKind } from './maps';

/** All weapon, trap, and track obstacle impact types that trigger a crash separation. */
export type ImpactKind =
  | TrackObstacleKind
  | 'rocket'
  | 'oil'
  | 'shock'
  | 'emp'
  | 'ice'
  | 'mine'
  | 'sonic'
  | 'gatling'
  | 'ramPlow'
  | 'sawblade'
  | 'caltrop'
  | 'harpoon'
  | 'napalm'
  | 'mortar'
  | 'cryoNova'
  | 'guardrail';

export type CombatHitKind = Exclude<ImpactKind, TrackObstacleKind | 'guardrail'>;

/** Active crash state tracked on a racer entity. */
export interface Crash {
  kind: ImpactKind;
  age: number;
}

/** Limb/head pose family used by the driver animation controller during a crash. */
export type CrashPoseKind = 'tumble' | 'frozen' | 'electro' | 'skid';

/** Kinematic motion style defining how kart and driver separate and move on impact. */
export type CrashMotionStyle =
  | 'launch_flip'
  | 'blast_barrel'
  | 'oil_spin'
  | 'cryo_freeze'
  | 'black_ice_skid'
  | 'electro_jolt'
  | 'emp_shutdown'
  | 'sonic_shove'
  | 'laser_slice'
  | 'pylon_ricochet'
  | 'rock_crunch'
  | 'lava_eruption'
  | 'ice_slam'
  | 'bullet_shred'
  | 'wedge_catapult'
  | 'blade_sever'
  | 'caltrop_blowout'
  | 'harpoon_yank'
  | 'napalm_engulf'
  | 'mortar_crater'
  | 'cryo_shatter'
  | 'rail_graze'
  | 'sky_mine_zap'
  | 'gust_barrel'
  | 'dune_crunch'
  | 'sand_cyclone';

/** Complete per-weapon / per-obstacle crash configuration. */
export interface CrashProfile {
  style: CrashMotionStyle;
  poseKind: CrashPoseKind;
  duration: number;
  speedRetention: number;
  respawnSpeed: number;
  kartLift: number;
  kartSlide: number;
  kartForward: number;
  kartYaw: number;
  kartPitch: number;
  kartRoll: number;
  driverLift: number;
  driverSlide: number;
  driverForward: number;
  driverSpinYaw: number;
  driverSpinPitch: number;
  driverSpinRoll: number;
  fxHex: number;
  fxSecondaryHex: number;
  emissiveHex: number;
  bannerText: string;
  bannerTone: 'hit' | 'warn';
}

export interface CrashPose {
  progress: number;
  poseKind: CrashPoseKind;
  kartPos: { x: number; y: number; z: number };
  kartRot: { x: number; y: number; z: number };
  driverPos: { x: number; y: number; z: number };
  driverRot: { x: number; y: number; z: number };
  emissiveHex: number;
  emissiveIntensity: number;
}

export const CRASH_SECONDS = 1.35;
export const RESPAWN_SHIELD_SECONDS = 2.4;

/** Legacy export preserved for compatibility checks across network/replay validation. */
export const CRASH_PROFILES: Record<ImpactKind, CrashProfile> = {
  rocket: {
    style: 'launch_flip',
    poseKind: 'tumble',
    duration: 1.45,
    speedRetention: 0.42,
    respawnSpeed: 12,
    kartLift: 2.35,
    kartSlide: 1.85,
    kartForward: 1.5,
    kartYaw: 0.65,
    kartPitch: Math.PI * 2.15,
    kartRoll: 0.45,
    driverLift: 3.3,
    driverSlide: 2.7,
    driverForward: -2.6,
    driverSpinYaw: 2.2,
    driverSpinPitch: -Math.PI * 2.6,
    driverSpinRoll: 1.8,
    fxHex: 0xef4444,
    fxSecondaryHex: 0xfef08a,
    emissiveHex: 0xff5522,
    bannerText: 'ROCKET BLAST!',
    bannerTone: 'hit',
  },
  mine: {
    style: 'blast_barrel',
    poseKind: 'tumble',
    duration: 1.4,
    speedRetention: 0.45,
    respawnSpeed: 12,
    kartLift: 2.05,
    kartSlide: 1.7,
    kartForward: -0.7,
    kartYaw: 0.4,
    kartPitch: -1.15,
    kartRoll: Math.PI * 2.1,
    driverLift: 3.55,
    driverSlide: 2.35,
    driverForward: 1.65,
    driverSpinYaw: -1.9,
    driverSpinPitch: 2.4,
    driverSpinRoll: -Math.PI * 2.2,
    fxHex: 0xfb7185,
    fxSecondaryHex: 0xfda4af,
    emissiveHex: 0xf43f5e,
    bannerText: 'MINE BLAST!',
    bannerTone: 'hit',
  },
  oil: {
    style: 'oil_spin',
    poseKind: 'skid',
    duration: 1.28,
    speedRetention: 0.56,
    respawnSpeed: 14,
    kartLift: 0.12,
    kartSlide: 2.2,
    kartForward: -0.9,
    kartYaw: Math.PI * 4.2,
    kartPitch: 0.06,
    kartRoll: 0.18,
    driverLift: 0.42,
    driverSlide: 3.55,
    driverForward: -1.85,
    driverSpinYaw: -Math.PI * 3.5,
    driverSpinPitch: 0.35,
    driverSpinRoll: 0.65,
    fxHex: 0xa855f7,
    fxSecondaryHex: 0x3b0764,
    emissiveHex: 0x7e22ce,
    bannerText: 'OIL SPIN!',
    bannerTone: 'hit',
  },
  ice: {
    style: 'cryo_freeze',
    poseKind: 'frozen',
    duration: 1.32,
    speedRetention: 0.52,
    respawnSpeed: 13,
    kartLift: 0.25,
    kartSlide: 1.75,
    kartForward: -0.5,
    kartYaw: -1.95,
    kartPitch: -0.05,
    kartRoll: 0.24,
    driverLift: 0.6,
    driverSlide: 3.15,
    driverForward: -1.4,
    driverSpinYaw: 0.85,
    driverSpinPitch: -0.32,
    driverSpinRoll: 0.15,
    fxHex: 0x67e8f9,
    fxSecondaryHex: 0xe0f2fe,
    emissiveHex: 0x38bdf8,
    bannerText: 'FROZEN SOLID!',
    bannerTone: 'hit',
  },
  blackIce: {
    style: 'black_ice_skid',
    poseKind: 'frozen',
    duration: 1.25,
    speedRetention: 0.58,
    respawnSpeed: 15,
    kartLift: 0.1,
    kartSlide: 2.45,
    kartForward: 0.9,
    kartYaw: -Math.PI * 3.2,
    kartPitch: 0.04,
    kartRoll: -0.16,
    driverLift: 0.38,
    driverSlide: 3.85,
    driverForward: -2.1,
    driverSpinYaw: Math.PI * 2.4,
    driverSpinPitch: 0.18,
    driverSpinRoll: -0.4,
    fxHex: 0x7dd3fc,
    fxSecondaryHex: 0xbae6fd,
    emissiveHex: 0x0ea5e9,
    bannerText: 'BLACK ICE SLIP!',
    bannerTone: 'warn',
  },
  shock: {
    style: 'electro_jolt',
    poseKind: 'electro',
    duration: 1.3,
    speedRetention: 0.5,
    respawnSpeed: 13,
    kartLift: 1.05,
    kartSlide: 1.55,
    kartForward: -0.4,
    kartYaw: 1.35,
    kartPitch: 0.42,
    kartRoll: 1.85,
    driverLift: 1.75,
    driverSlide: 2.75,
    driverForward: -0.95,
    driverSpinYaw: -1.6,
    driverSpinPitch: 0.65,
    driverSpinRoll: 2.4,
    fxHex: 0x38bdf8,
    fxSecondaryHex: 0xe0f2fe,
    emissiveHex: 0x38bdf8,
    bannerText: 'SHOCK NOVA!',
    bannerTone: 'hit',
  },
  emp: {
    style: 'emp_shutdown',
    poseKind: 'electro',
    duration: 1.25,
    speedRetention: 0.46,
    respawnSpeed: 12,
    kartLift: 0.38,
    kartSlide: 1.15,
    kartForward: -1.2,
    kartYaw: -0.85,
    kartPitch: 0.42,
    kartRoll: 0.28,
    driverLift: 1.15,
    driverSlide: 1.45,
    driverForward: 2.6,
    driverSpinYaw: 0.9,
    driverSpinPitch: 2.8,
    driverSpinRoll: 0.4,
    fxHex: 0xfacc15,
    fxSecondaryHex: 0xfef9c3,
    emissiveHex: 0xeab308,
    bannerText: 'EMP SHUTDOWN!',
    bannerTone: 'hit',
  },
  sonic: {
    style: 'sonic_shove',
    poseKind: 'skid',
    duration: 1.25,
    speedRetention: 0.55,
    respawnSpeed: 14,
    kartLift: 0.72,
    kartSlide: 2.55,
    kartForward: 0.55,
    kartYaw: 1.75,
    kartPitch: 0.16,
    kartRoll: -0.78,
    driverLift: 1.32,
    driverSlide: 4.15,
    driverForward: -1.15,
    driverSpinYaw: -2.2,
    driverSpinPitch: -0.45,
    driverSpinRoll: 3.1,
    fxHex: 0xa3e635,
    fxSecondaryHex: 0xecfccb,
    emissiveHex: 0x84cc16,
    bannerText: 'SONIC SHOCK!',
    bannerTone: 'hit',
  },
  laserGate: {
    style: 'laser_slice',
    poseKind: 'electro',
    duration: 1.35,
    speedRetention: 0.48,
    respawnSpeed: 12,
    kartLift: 0.85,
    kartSlide: 1.45,
    kartForward: -1.55,
    kartYaw: 0.65,
    kartPitch: -0.95,
    kartRoll: 0.35,
    driverLift: 1.55,
    driverSlide: 2.15,
    driverForward: -3.1,
    driverSpinYaw: -1.2,
    driverSpinPitch: -1.9,
    driverSpinRoll: 0.9,
    fxHex: 0xf43f8e,
    fxSecondaryHex: 0xfbcfe8,
    emissiveHex: 0xec4899,
    bannerText: 'LASER BARRIER!',
    bannerTone: 'hit',
  },
  cyberPylon: {
    style: 'pylon_ricochet',
    poseKind: 'skid',
    duration: 1.22,
    speedRetention: 0.54,
    respawnSpeed: 14,
    kartLift: 0.62,
    kartSlide: 2.1,
    kartForward: -0.8,
    kartYaw: 2.85,
    kartPitch: 0.35,
    kartRoll: 0.68,
    driverLift: 1.3,
    driverSlide: 2.95,
    driverForward: 1.2,
    driverSpinYaw: -2.6,
    driverSpinPitch: 0.95,
    driverSpinRoll: -1.4,
    fxHex: 0x22d3ee,
    fxSecondaryHex: 0xa5f3fc,
    emissiveHex: 0x06b6d4,
    bannerText: 'PYLON IMPACT!',
    bannerTone: 'hit',
  },
  lavaGeyser: {
    style: 'lava_eruption',
    poseKind: 'tumble',
    duration: 1.48,
    speedRetention: 0.44,
    respawnSpeed: 12,
    kartLift: 3.05,
    kartSlide: 1.9,
    kartForward: -0.65,
    kartYaw: 2.4,
    kartPitch: 1.85,
    kartRoll: Math.PI * 1.9,
    driverLift: 4.15,
    driverSlide: 2.4,
    driverForward: -1.65,
    driverSpinYaw: -3.2,
    driverSpinPitch: -2.7,
    driverSpinRoll: -Math.PI * 2.1,
    fxHex: 0xf97316,
    fxSecondaryHex: 0xfacc15,
    emissiveHex: 0xea580c,
    bannerText: 'MAGMA GEYSER!',
    bannerTone: 'hit',
  },
  volcanoRock: {
    style: 'rock_crunch',
    poseKind: 'tumble',
    duration: 1.3,
    speedRetention: 0.47,
    respawnSpeed: 13,
    kartLift: 0.95,
    kartSlide: 1.95,
    kartForward: -1.45,
    kartYaw: -1.3,
    kartPitch: 0.72,
    kartRoll: -0.58,
    driverLift: 1.65,
    driverSlide: 2.45,
    driverForward: 2.35,
    driverSpinYaw: 1.8,
    driverSpinPitch: 2.6,
    driverSpinRoll: 1.2,
    fxHex: 0xf97316,
    fxSecondaryHex: 0x78350f,
    emissiveHex: 0xc2410c,
    bannerText: 'BASALT IMPACT!',
    bannerTone: 'warn',
  },
  iceBoulder: {
    style: 'ice_slam',
    poseKind: 'frozen',
    duration: 1.3,
    speedRetention: 0.5,
    respawnSpeed: 13,
    kartLift: 0.75,
    kartSlide: 2.3,
    kartForward: -0.9,
    kartYaw: 1.45,
    kartPitch: -0.35,
    kartRoll: 0.92,
    driverLift: 1.25,
    driverSlide: 3.2,
    driverForward: -1.5,
    driverSpinYaw: -1.9,
    driverSpinPitch: 0.55,
    driverSpinRoll: -1.8,
    fxHex: 0xbae6fd,
    fxSecondaryHex: 0xe0f2fe,
    emissiveHex: 0x7dd3fc,
    bannerText: 'GLACIER SLAM!',
    bannerTone: 'warn',
  },
  gatling: {
    style: 'bullet_shred',
    poseKind: 'skid',
    duration: 1.28,
    speedRetention: 0.46,
    respawnSpeed: 13,
    kartLift: 0.65,
    kartSlide: 2.85,
    kartForward: -1.1,
    kartYaw: Math.PI * 3.4,
    kartPitch: 0.28,
    kartRoll: 0.88,
    driverLift: 1.45,
    driverSlide: 3.6,
    driverForward: -1.65,
    driverSpinYaw: -Math.PI * 2.8,
    driverSpinPitch: 0.7,
    driverSpinRoll: 1.9,
    fxHex: 0xf59e0b,
    fxSecondaryHex: 0xfef08a,
    emissiveHex: 0xd97706,
    bannerText: 'SHREDDED BY VULCAN!',
    bannerTone: 'hit',
  },
  ramPlow: {
    style: 'wedge_catapult',
    poseKind: 'tumble',
    duration: 1.48,
    speedRetention: 0.38,
    respawnSpeed: 11,
    kartLift: 3.45,
    kartSlide: 2.4,
    kartForward: 1.8,
    kartYaw: 1.15,
    kartPitch: Math.PI * 2.4,
    kartRoll: 1.95,
    driverLift: 4.4,
    driverSlide: 3.1,
    driverForward: -2.2,
    driverSpinYaw: 2.5,
    driverSpinPitch: -Math.PI * 2.8,
    driverSpinRoll: -2.2,
    fxHex: 0x38bdf8,
    fxSecondaryHex: 0xf1f5f9,
    emissiveHex: 0x0284c7,
    bannerText: 'CATAPULTED BY WEDGE!',
    bannerTone: 'hit',
  },
  sawblade: {
    style: 'blade_sever',
    poseKind: 'tumble',
    duration: 1.38,
    speedRetention: 0.44,
    respawnSpeed: 12,
    kartLift: 1.15,
    kartSlide: 2.25,
    kartForward: -0.9,
    kartYaw: Math.PI * 4.6,
    kartPitch: -0.45,
    kartRoll: Math.PI * 1.4,
    driverLift: 2.35,
    driverSlide: 3.1,
    driverForward: 1.35,
    driverSpinYaw: -Math.PI * 4.2,
    driverSpinPitch: 1.6,
    driverSpinRoll: 2.4,
    fxHex: 0xfacc15,
    fxSecondaryHex: 0xffedd5,
    emissiveHex: 0xeab308,
    bannerText: 'SLICED BY RIPPER!',
    bannerTone: 'hit',
  },
  caltrop: {
    style: 'caltrop_blowout',
    poseKind: 'skid',
    duration: 1.26,
    speedRetention: 0.5,
    respawnSpeed: 13,
    kartLift: 0.35,
    kartSlide: 2.75,
    kartForward: -0.8,
    kartYaw: -Math.PI * 3.8,
    kartPitch: 0.22,
    kartRoll: -0.62,
    driverLift: 0.95,
    driverSlide: 3.7,
    driverForward: -1.75,
    driverSpinYaw: Math.PI * 3.1,
    driverSpinPitch: 0.48,
    driverSpinRoll: -1.45,
    fxHex: 0x10b981,
    fxSecondaryHex: 0xd1fae5,
    emissiveHex: 0x059669,
    bannerText: 'CALTROP BLOWOUT!',
    bannerTone: 'hit',
  },
  harpoon: {
    style: 'harpoon_yank',
    poseKind: 'tumble',
    duration: 1.34,
    speedRetention: 0.44,
    respawnSpeed: 12,
    kartLift: 1.25,
    kartSlide: 2.15,
    kartForward: -2.4,
    kartYaw: -2.1,
    kartPitch: 1.15,
    kartRoll: 0.95,
    driverLift: 2.05,
    driverSlide: 2.95,
    driverForward: 2.5,
    driverSpinYaw: 2.8,
    driverSpinPitch: 2.4,
    driverSpinRoll: -1.65,
    fxHex: 0xc084fc,
    fxSecondaryHex: 0xf3e8ff,
    emissiveHex: 0x9333ea,
    bannerText: 'YANKED BY HARPOON!',
    bannerTone: 'hit',
  },
  napalm: {
    style: 'napalm_engulf',
    poseKind: 'tumble',
    duration: 1.44,
    speedRetention: 0.42,
    respawnSpeed: 12,
    kartLift: 1.95,
    kartSlide: 1.95,
    kartForward: -1.1,
    kartYaw: 1.85,
    kartPitch: 1.65,
    kartRoll: -Math.PI * 1.7,
    driverLift: 3.1,
    driverSlide: 2.65,
    driverForward: -2.1,
    driverSpinYaw: -2.4,
    driverSpinPitch: -2.35,
    driverSpinRoll: Math.PI * 2.1,
    fxHex: 0xf97316,
    fxSecondaryHex: 0xfde047,
    emissiveHex: 0xea580c,
    bannerText: 'ENGULFED IN NAPALM!',
    bannerTone: 'hit',
  },
  mortar: {
    style: 'mortar_crater',
    poseKind: 'tumble',
    duration: 1.46,
    speedRetention: 0.4,
    respawnSpeed: 12,
    kartLift: 2.95,
    kartSlide: 2.2,
    kartForward: -1.3,
    kartYaw: -1.4,
    kartPitch: -Math.PI * 2.1,
    kartRoll: 1.35,
    driverLift: 3.95,
    driverSlide: 2.85,
    driverForward: 2.1,
    driverSpinYaw: 2.9,
    driverSpinPitch: Math.PI * 2.5,
    driverSpinRoll: -2.1,
    fxHex: 0x34d399,
    fxSecondaryHex: 0xfef08a,
    emissiveHex: 0x10b981,
    bannerText: 'MORTAR CRATERED!',
    bannerTone: 'hit',
  },
  cryoNova: {
    style: 'cryo_shatter',
    poseKind: 'frozen',
    duration: 1.36,
    speedRetention: 0.48,
    respawnSpeed: 13,
    kartLift: 0.65,
    kartSlide: 2.65,
    kartForward: 0.75,
    kartYaw: -Math.PI * 2.9,
    kartPitch: -0.08,
    kartRoll: 0.45,
    driverLift: 1.15,
    driverSlide: 3.55,
    driverForward: -1.65,
    driverSpinYaw: 1.45,
    driverSpinPitch: -0.25,
    driverSpinRoll: -0.55,
    fxHex: 0x5eead4,
    fxSecondaryHex: 0xe0f2fe,
    emissiveHex: 0x14b8a6,
    bannerText: 'CRYO SHATTERED!',
    bannerTone: 'hit',
  },
  skyMine: {
    style: 'sky_mine_zap',
    poseKind: 'electro',
    duration: 1.34,
    speedRetention: 0.46,
    respawnSpeed: 12,
    kartLift: 1.65,
    kartSlide: 1.75,
    kartForward: -1.1,
    kartYaw: 1.35,
    kartPitch: 0.85,
    kartRoll: -1.15,
    driverLift: 2.55,
    driverSlide: 2.55,
    driverForward: -2.15,
    driverSpinYaw: -2.2,
    driverSpinPitch: 1.75,
    driverSpinRoll: 2.1,
    fxHex: 0x38bdf8,
    fxSecondaryHex: 0xfef08a,
    emissiveHex: 0x0284c7,
    bannerText: 'SKY MINE SHOCK!',
    bannerTone: 'hit',
  },
  gustRing: {
    style: 'gust_barrel',
    poseKind: 'tumble',
    duration: 1.28,
    speedRetention: 0.56,
    respawnSpeed: 14,
    kartLift: 2.15,
    kartSlide: 2.35,
    kartForward: 0.9,
    kartYaw: 2.1,
    kartPitch: 0.45,
    kartRoll: Math.PI * 1.6,
    driverLift: 3.1,
    driverSlide: 3.4,
    driverForward: -0.85,
    driverSpinYaw: -2.9,
    driverSpinPitch: 1.25,
    driverSpinRoll: -Math.PI * 1.8,
    fxHex: 0x7dd3fc,
    fxSecondaryHex: 0xf8fafc,
    emissiveHex: 0x0ea5e9,
    bannerText: 'CROSSWIND SPIN!',
    bannerTone: 'warn',
  },
  duneBoulder: {
    style: 'dune_crunch',
    poseKind: 'tumble',
    duration: 1.3,
    speedRetention: 0.48,
    respawnSpeed: 13,
    kartLift: 1.05,
    kartSlide: 2.1,
    kartForward: -1.5,
    kartYaw: -1.5,
    kartPitch: 0.82,
    kartRoll: 0.65,
    driverLift: 1.85,
    driverSlide: 2.75,
    driverForward: 2.2,
    driverSpinYaw: 2.1,
    driverSpinPitch: 2.4,
    driverSpinRoll: -1.35,
    fxHex: 0xd97706,
    fxSecondaryHex: 0xfde68a,
    emissiveHex: 0xb45309,
    bannerText: 'SANDSTONE CRASH!',
    bannerTone: 'warn',
  },
  dustDevil: {
    style: 'sand_cyclone',
    poseKind: 'tumble',
    duration: 1.36,
    speedRetention: 0.5,
    respawnSpeed: 13,
    kartLift: 2.45,
    kartSlide: 2.6,
    kartForward: 0.4,
    kartYaw: Math.PI * 2.4,
    kartPitch: 0.55,
    kartRoll: 1.25,
    driverLift: 3.35,
    driverSlide: 3.7,
    driverForward: -1.45,
    driverSpinYaw: -Math.PI * 2.8,
    driverSpinPitch: -1.65,
    driverSpinRoll: 2.4,
    fxHex: 0xf59e0b,
    fxSecondaryHex: 0xfef3c7,
    emissiveHex: 0xd97706,
    bannerText: 'DUST DEVIL SPIN!',
    bannerTone: 'warn',
  },
  guardrail: {
    style: 'rail_graze',
    poseKind: 'skid',
    duration: 1.15,
    speedRetention: 0.65,
    respawnSpeed: 16,
    kartLift: 0.35,
    kartSlide: 1.3,
    kartForward: -0.4,
    kartYaw: -1.2,
    kartPitch: 0.12,
    kartRoll: 0.45,
    driverLift: 0.7,
    driverSlide: 2.1,
    driverForward: -0.9,
    driverSpinYaw: 1.4,
    driverSpinPitch: 0.3,
    driverSpinRoll: 0.7,
    fxHex: 0xe2e8f0,
    fxSecondaryHex: 0x94a3b8,
    emissiveHex: 0x64748b,
    bannerText: 'BARRIER HIT!',
    bannerTone: 'warn',
  },
};

export const THROWS = CRASH_PROFILES;

/** Returns the duration (seconds) of a specific weapon or obstacle crash sequence. */
export function getCrashDuration(kind: ImpactKind): number {
  return (CRASH_PROFILES[kind] ?? CRASH_PROFILES.shock).duration;
}

/**
 * Computes deterministic, unique 3D kart and driver poses during a crash,
 * sending kart and driver apart in opposite trajectories on the road.
 */
export function computeCrashPose(
  kind: ImpactKind,
  age: number,
  sideDir: number,
  reducedMotion = false,
): CrashPose {
  const p = CRASH_PROFILES[kind] ?? CRASH_PROFILES.shock;
  const dir = sideDir >= 0 ? 1 : -1;
  const t = Math.max(0, Math.min(1, age / p.duration));
  const motion = reducedMotion ? 0.35 : 1;

  // Ease-out horizontal slide so impact flings both apart immediately then skids to a stop
  const slideEase = 1 - Math.pow(1 - t, 3);
  // Airborne arc lands cleanly on the road around t=0.76 and stays grounded while skidding
  const airPhase = Math.min(1, t / 0.76);
  const arc = Math.sin(airPhase * Math.PI);
  const bounce = t > 0.76 ? Math.abs(Math.sin(((t - 0.76) / 0.24) * Math.PI)) * 0.22 : 0;

  // Style-specific modulation for unmistakable per-weapon / per-obstacle character
  let kartExtraY = 0;
  let kartJitterX = 0;
  let kartJitterY = 0;
  let driverJitterX = 0;
  let driverJitterY = 0;
  let kartRotX = p.kartPitch * arc * motion;
  let kartRotY = p.kartYaw * slideEase * dir * motion;
  let kartRotZ = p.kartRoll * arc * dir * motion;

  let driverRotX = p.driverSpinPitch * slideEase * motion;
  let driverRotY = p.driverSpinYaw * slideEase * dir * motion;
  let driverRotZ = p.driverSpinRoll * slideEase * dir * motion;

  switch (p.style) {
    case 'launch_flip':
      kartRotX = p.kartPitch * airPhase * motion;
      break;
    case 'blast_barrel':
      kartRotZ = p.kartRoll * airPhase * dir * motion;
      break;
    case 'oil_spin':
      // Flat wild spinout with fishtail wobble
      kartRotX = Math.sin(t * Math.PI * 3) * 0.08 * motion;
      kartRotZ = Math.cos(t * Math.PI * 4) * 0.14 * motion;
      driverRotX = -0.75 * Math.min(1, t * 2.4) * motion; // driver lands flat on tarmac
      break;
    case 'cryo_freeze':
      // Stiff frozen shudder on impact then smooth ice glide
      kartJitterX = Math.sin(age * 52) * 0.08 * (1 - t) * motion;
      driverJitterX = Math.cos(age * 48) * 0.06 * (1 - t) * motion;
      driverRotX = -0.25 * Math.min(1, t * 3) * motion;
      break;
    case 'black_ice_skid':
      kartRotY = p.kartYaw * Math.pow(slideEase, 0.85) * dir * motion;
      driverRotX = -0.4 * Math.min(1, t * 2.2) * motion;
      break;
    case 'electro_jolt': {
      // High-voltage convulsion jitter
      const zap = Math.sin(age * 74) * (1 - t * 0.75) * motion;
      kartJitterX = zap * 0.16;
      kartJitterY = Math.abs(Math.cos(age * 62)) * 0.18 * (1 - t) * motion;
      driverJitterX = -zap * 0.2;
      driverJitterY = Math.abs(Math.sin(age * 68)) * 0.22 * (1 - t) * motion;
      kartRotZ = (p.kartRoll * arc + zap * 0.35) * dir * motion;
      break;
    }
    case 'emp_shutdown':
      // Nose-dive lockup: kart pitches nose down while driver flips forward over wheel
      kartRotX = p.kartPitch * Math.min(1, t * 2.5) * (1 - t * 0.45) * motion;
      kartExtraY = -0.05 * Math.sin(t * Math.PI);
      break;
    case 'sonic_shove':
      // Two-wheel tilt shove
      kartRotZ = p.kartRoll * Math.sin(Math.min(1, t * 1.4) * Math.PI) * dir * motion;
      break;
    case 'laser_slice':
      // Sharp upward recoil kick
      kartRotX = p.kartPitch * Math.sin(Math.min(1, t * 1.8) * Math.PI) * motion;
      break;
    case 'lava_eruption':
      // Corkscrew skyward spiral
      kartRotZ = p.kartRoll * airPhase * dir * motion;
      kartRotY = p.kartYaw * slideEase * dir * motion;
      break;
    case 'ice_slam':
      // Heavy tilted crystalline carom
      kartRotZ = p.kartRoll * arc * dir * motion;
      break;
    case 'wedge_catapult':
    case 'mortar_crater':
      kartRotX = p.kartPitch * airPhase * motion;
      kartRotZ = p.kartRoll * airPhase * dir * motion;
      break;
    case 'bullet_shred':
    case 'caltrop_blowout':
      kartJitterX = Math.sin(age * 60) * 0.11 * (1 - t) * motion;
      driverRotX = -0.6 * Math.min(1, t * 2.2) * motion;
      break;
    case 'blade_sever':
    case 'napalm_engulf':
    case 'harpoon_yank':
      kartRotZ = p.kartRoll * airPhase * dir * motion;
      kartRotY = p.kartYaw * slideEase * dir * motion;
      break;
    case 'cryo_shatter':
      kartJitterX = Math.sin(age * 50) * 0.09 * (1 - t) * motion;
      driverRotX = -0.3 * Math.min(1, t * 2.6) * motion;
      break;
    case 'sky_mine_zap':
      kartRotZ = p.kartRoll * airPhase * dir * motion;
      kartJitterX = Math.sin(age * 70) * 0.07 * (1 - t) * motion;
      break;
    case 'gust_barrel':
    case 'sand_cyclone':
      kartRotZ = p.kartRoll * airPhase * dir * motion;
      kartRotY = p.kartYaw * t * dir * motion;
      break;
    case 'dune_crunch':
      kartRotX = p.kartPitch * arc * motion;
      kartRotZ = p.kartRoll * arc * dir * motion;
      break;
    default:
      break;
  }

  // Kart moves opposite to driver (-dir laterally, opposite or distinct fore/aft)
  const kartY = Math.max(0, (arc * p.kartLift + bounce * 0.8) * motion + kartExtraY + kartJitterY);
  const kartX = -dir * p.kartSlide * slideEase * motion + kartJitterX;
  const kartZ = -p.kartForward * slideEase * motion;

  // Driver starts in seat (0, 0.56, 0.14) and lands on tarmac (~0.24)
  const settleY = 0.56 * (1 - Math.min(1, t * 1.6)) + 0.24 * Math.min(1, t * 1.6);
  const driverY = settleY + (arc * p.driverLift + bounce * 0.5) * motion + driverJitterY;
  const driverX = dir * p.driverSlide * slideEase * motion + driverJitterX;
  const driverZ = 0.14 - p.driverForward * slideEase * motion;

  // Pulsing surface emissive tint for immediate material readability
  const pulse = p.style === 'electro_jolt'
    ? (Math.sin(age * 55) > 0 ? 0.95 : 0.2)
    : 0.65 * (1 - t * 0.45);

  return {
    progress: t,
    poseKind: p.poseKind,
    kartPos: { x: kartX, y: kartY, z: kartZ },
    kartRot: { x: kartRotX, y: kartRotY, z: kartRotZ },
    driverPos: { x: driverX, y: driverY, z: driverZ },
    driverRot: { x: driverRotX, y: driverRotY, z: driverRotZ },
    emissiveHex: p.emissiveHex,
    emissiveIntensity: pulse,
  };
}

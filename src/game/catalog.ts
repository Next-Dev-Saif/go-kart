export type CharacterId = 'kira' | 'bram' | 'niko' | 'sora' | 'tessa' | 'dax' | 'mila' | 'reno';
export type AbilityId =
  | 'gatling'
  | 'ramPlow'
  | 'sawblade'
  | 'cloakSpike'
  | 'harpoon'
  | 'napalm'
  | 'mortar'
  | 'cryoNova';
export type WeaponId = 'rocket' | 'oil' | 'shock' | 'turbo' | 'ice' | 'mine' | 'sonic' | 'repair';
export type PaintId = 'crimson' | 'alpine' | 'solar' | 'graphite' | 'emerald' | 'pearl';
export type WheelStyleId = 'rally' | 'aero' | 'offroad' | 'goldwire';
export type SpoilerStyleId = 'gt' | 'twin' | 'ducktail' | 'rollbar';
export type ExhaustStyleId = 'twin' | 'quad' | 'sidepipe' | 'turbine';
export type TrimStyleId = 'stripe' | 'chevron' | 'carbon' | 'clean';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  callsign: string;
  suitColor: string;
  accentColor: string;
  helmetColor: string;
  visorColor: string;
  skinTone: string;
  abilityId: AbilityId;
  abilityName: string;
  abilityDesc: string;
  abilityCooldown: number;
  abilityDuration: number;
  stats: {
    topSpeed: number; // 1-10
    accel: number; // 1-10
    handling: number; // 1-10
    weight: number; // 1-10
  };
  defaultPaint: PaintId;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  role: string;
  color: string;
}

export interface PaintDef {
  id: PaintId;
  label: string;
  hex: string;
  secondaryHex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
}

export interface OptionDef<T extends string> {
  id: T;
  label: string;
  statNote: string;
  speedBonus: number;
  accelBonus: number;
  handlingBonus: number;
}

export interface KartCustomization {
  characterId: CharacterId;
  paintId: PaintId;
  wheelStyle: WheelStyleId;
  spoilerStyle: SpoilerStyleId;
  exhaustStyle: ExhaustStyleId;
  trimStyle: TrimStyleId;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'kira',
    name: 'Kira Vance',
    callsign: 'Trailblazer',
    suitColor: '#b91c1c',
    accentColor: '#f59e0b',
    helmetColor: '#f8fafc',
    visorColor: '#f59e0b',
    skinTone: '#e8c2a0',
    abilityId: 'gatling',
    abilityName: 'Twin Hood Vulcan',
    abilityDesc: 'Fire 12 rapid tracer rounds downrange to shred rival tires (2.2s)',
    abilityCooldown: 19,
    abilityDuration: 2.2,
    stats: { topSpeed: 9, accel: 8, handling: 7, weight: 5 },
    defaultPaint: 'crimson',
  },
  {
    id: 'bram',
    name: 'Bram Frost',
    callsign: 'Dreadnought',
    suitColor: '#1d4ed8',
    accentColor: '#38bdf8',
    helmetColor: '#334155',
    visorColor: '#38bdf8',
    skinTone: '#e5b999',
    abilityId: 'ramPlow',
    abilityName: 'Dreadnought Wedge',
    abilityDesc: 'Deploy spiked steel ram plow: armor plating & catapults rivals on contact (2.8s)',
    abilityCooldown: 20,
    abilityDuration: 2.8,
    stats: { topSpeed: 7, accel: 7, handling: 7, weight: 9 },
    defaultPaint: 'alpine',
  },
  {
    id: 'niko',
    name: 'Niko Sol',
    callsign: 'Ripper',
    suitColor: '#a16207',
    accentColor: '#facc15',
    helmetColor: '#78350f',
    visorColor: '#fde047',
    skinTone: '#c68d63',
    abilityId: 'sawblade',
    abilityName: 'Ricochet Ripper',
    abilityDesc: 'Launch a heated buzzsaw that bounces off guardrails & severs rivals',
    abilityCooldown: 21,
    abilityDuration: 1.0,
    stats: { topSpeed: 8, accel: 9, handling: 8, weight: 6 },
    defaultPaint: 'solar',
  },
  {
    id: 'sora',
    name: 'Sora Kuro',
    callsign: 'Wraith',
    suitColor: '#1e293b',
    accentColor: '#10b981',
    helmetColor: '#0f172a',
    visorColor: '#10b981',
    skinTone: '#ecd0b6',
    abilityId: 'cloakSpike',
    abilityName: 'Caltrop Phase',
    abilityDesc: 'Cloak through hazards while ejecting tire-shredding steel caltrops (2.0s)',
    abilityCooldown: 20,
    abilityDuration: 2.0,
    stats: { topSpeed: 8, accel: 8, handling: 10, weight: 4 },
    defaultPaint: 'graphite',
  },
  {
    id: 'tessa',
    name: 'Tessa Volt',
    callsign: 'Hookline',
    suitColor: '#6d28d9',
    accentColor: '#c084fc',
    helmetColor: '#f3e8ff',
    visorColor: '#a855f7',
    skinTone: '#d9a985',
    abilityId: 'harpoon',
    abilityName: 'Winch Harpoon',
    abilityDesc: 'Fire a magnetic tether up to 48m ahead: slingshot past & yank rival into a spin',
    abilityCooldown: 20,
    abilityDuration: 1.4,
    stats: { topSpeed: 8, accel: 9, handling: 7, weight: 5 },
    defaultPaint: 'pearl',
  },
  {
    id: 'dax',
    name: 'Dax Ember',
    callsign: 'Pyro',
    suitColor: '#c2410c',
    accentColor: '#fb923c',
    helmetColor: '#292524',
    visorColor: '#f97316',
    skinTone: '#9c6b4e',
    abilityId: 'napalm',
    abilityName: 'Scorch Flamethrower',
    abilityDesc: 'Fire dual rear scorchers & paint blazing napalm pools down the lane (2.4s)',
    abilityCooldown: 22,
    abilityDuration: 2.4,
    stats: { topSpeed: 9, accel: 7, handling: 6, weight: 8 },
    defaultPaint: 'solar',
  },
  {
    id: 'mila',
    name: 'Mila Reed',
    callsign: 'Siege',
    suitColor: '#047857',
    accentColor: '#6ee7b7',
    helmetColor: '#ecfdf5',
    visorColor: '#34d399',
    skinTone: '#f0cbb0',
    abilityId: 'mortar',
    abilityName: 'Shockwave Mortar',
    abilityDesc: 'Lob an arcing cluster shell 26m ahead onto the racing line to blast leaders',
    abilityCooldown: 19,
    abilityDuration: 0.7,
    stats: { topSpeed: 7, accel: 8, handling: 10, weight: 6 },
    defaultPaint: 'emerald',
  },
  {
    id: 'reno',
    name: 'Reno Vale',
    callsign: 'Cryo Siege',
    suitColor: '#0f766e',
    accentColor: '#5eead4',
    helmetColor: '#134e4a',
    visorColor: '#99f6e4',
    skinTone: '#d8ad8a',
    abilityId: 'cryoNova',
    abilityName: 'Shatter Mortar Beam',
    abilityDesc: 'Detonate a 14m cryogenic shockwave & freeze nearby rival steering',
    abilityCooldown: 22,
    abilityDuration: 1.8,
    stats: { topSpeed: 8, accel: 7, handling: 8, weight: 7 },
    defaultPaint: 'alpine',
  },
];

export const WEAPONS: WeaponDef[] = [
  { id: 'rocket', name: 'Homing Rocket', role: 'Hunts 1st Place', color: '#ef4444' },
  { id: 'oil', name: 'Oil Slick', role: 'Rear Trap', color: '#a855f7' },
  { id: 'shock', name: 'Shock Nova', role: 'Area Blast', color: '#38bdf8' },
  { id: 'turbo', name: 'Nitro Cell', role: 'Burst Boost', color: '#f59e0b' },
  { id: 'ice', name: 'Cryo Spike', role: 'Freeze Trap', color: '#67e8f9' },
  { id: 'mine', name: 'Plasma Mine', role: 'Proximity Blast', color: '#fb7185' },
  { id: 'sonic', name: 'Sonic Horn', role: 'Forward Push', color: '#a3e635' },
  { id: 'repair', name: 'Repair Kit', role: 'Clear & Guard', color: '#34d399' },
];

export const PAINTS: PaintDef[] = [
  { id: 'crimson', label: 'Corsa Red', hex: '#c81e1e', secondaryHex: '#f59e0b', metalness: 0.45, roughness: 0.24, clearcoat: 1.0 },
  { id: 'alpine', label: 'Glacier Blue', hex: '#1d4ed8', secondaryHex: '#e2e8f0', metalness: 0.55, roughness: 0.22, clearcoat: 1.0 },
  { id: 'solar', label: 'Amber Gold', hex: '#d97706', secondaryHex: '#111827', metalness: 0.62, roughness: 0.25, clearcoat: 0.95 },
  { id: 'graphite', label: 'Slate Carbon', hex: '#334155', secondaryHex: '#10b981', metalness: 0.68, roughness: 0.28, clearcoat: 0.9 },
  { id: 'emerald', label: 'Pine Green', hex: '#15803d', secondaryHex: '#fde047', metalness: 0.48, roughness: 0.26, clearcoat: 0.95 },
  { id: 'pearl', label: 'Summit White', hex: '#e5e7eb', secondaryHex: '#dc2626', metalness: 0.25, roughness: 0.2, clearcoat: 1.0 },
];

export const WHEEL_STYLES: OptionDef<WheelStyleId>[] = [
  { id: 'rally', label: 'Rally 5-Spoke', statNote: 'Balanced Grip', speedBonus: 0, accelBonus: 0.04, handlingBonus: 0.05 },
  { id: 'aero', label: 'Aero Slick', statNote: '+Top Speed', speedBonus: 0.06, accelBonus: 0.01, handlingBonus: 0 },
  { id: 'offroad', label: 'Alpine Tread', statNote: '+Corner Bite', speedBonus: -0.02, accelBonus: 0.06, handlingBonus: 0.09 },
  { id: 'goldwire', label: 'Forged Gold', statNote: '+Acceleration', speedBonus: 0.03, accelBonus: 0.08, handlingBonus: 0.02 },
];

export const SPOILER_STYLES: OptionDef<SpoilerStyleId>[] = [
  { id: 'gt', label: 'GT Carbon Wing', statNote: '+Downforce', speedBonus: 0.01, accelBonus: 0, handlingBonus: 0.08 },
  { id: 'twin', label: 'Twin Fin Aero', statNote: '+High Speed', speedBonus: 0.05, accelBonus: 0.02, handlingBonus: 0.02 },
  { id: 'ducktail', label: 'Rally Ducktail', statNote: '+Agile Exit', speedBonus: 0, accelBonus: 0.06, handlingBonus: 0.04 },
  { id: 'rollbar', label: 'Baja Rollbar', statNote: '+Light Weight', speedBonus: 0.03, accelBonus: 0.05, handlingBonus: 0 },
];

export const EXHAUST_STYLES: OptionDef<ExhaustStyleId>[] = [
  { id: 'twin', label: 'Twin Titanium', statNote: 'Crisp Launch', speedBonus: 0.02, accelBonus: 0.03, handlingBonus: 0 },
  { id: 'quad', label: 'Quad Racing', statNote: '+Top End', speedBonus: 0.05, accelBonus: 0.01, handlingBonus: 0 },
  { id: 'sidepipe', label: 'Side Headers', statNote: '+Mid Punch', speedBonus: 0.01, accelBonus: 0.06, handlingBonus: 0.01 },
  { id: 'turbine', label: 'Jet Turbine', statNote: '+Boost Power', speedBonus: 0.04, accelBonus: 0.04, handlingBonus: 0 },
];

export const TRIM_STYLES: OptionDef<TrimStyleId>[] = [
  { id: 'stripe', label: 'Center Stripe', statNote: 'Classic Livery', speedBonus: 0, accelBonus: 0, handlingBonus: 0 },
  { id: 'chevron', label: 'Apex Chevron', statNote: 'Aero Spec', speedBonus: 0, accelBonus: 0, handlingBonus: 0 },
  { id: 'carbon', label: 'Exposed Carbon', statNote: 'Weight Trim', speedBonus: 0.02, accelBonus: 0.02, handlingBonus: 0.02 },
  { id: 'clean', label: 'Factory Gloss', statNote: 'Pure Paint', speedBonus: 0, accelBonus: 0, handlingBonus: 0 },
];

export const DEFAULT_CUSTOMIZATION: KartCustomization = {
  characterId: 'kira',
  paintId: 'crimson',
  wheelStyle: 'rally',
  spoilerStyle: 'gt',
  exhaustStyle: 'twin',
  trimStyle: 'stripe',
};

export function getCharacter(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function getPaint(id: PaintId): PaintDef {
  return PAINTS.find((p) => p.id === id) ?? PAINTS[0];
}

export function getWeapon(id: WeaponId): WeaponDef {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

export interface ComputedKartStats {
  topSpeedMs: number;
  accelMs2: number;
  handlingRate: number;
  mass: number;
  speedBar: number; // 0-100
  accelBar: number; // 0-100
  handlingBar: number; // 0-100
}

export function computeKartStats(custom: KartCustomization): ComputedKartStats {
  const ch = getCharacter(custom.characterId);
  const wh = WHEEL_STYLES.find((w) => w.id === custom.wheelStyle) ?? WHEEL_STYLES[0];
  const sp = SPOILER_STYLES.find((s) => s.id === custom.spoilerStyle) ?? SPOILER_STYLES[0];
  const ex = EXHAUST_STYLES.find((e) => e.id === custom.exhaustStyle) ?? EXHAUST_STYLES[0];
  const tr = TRIM_STYLES.find((t) => t.id === custom.trimStyle) ?? TRIM_STYLES[0];

  const speedBonus = wh.speedBonus + sp.speedBonus + ex.speedBonus + tr.speedBonus;
  const accelBonus = wh.accelBonus + sp.accelBonus + ex.accelBonus + tr.accelBonus;
  const handlingBonus = wh.handlingBonus + sp.handlingBonus + ex.handlingBonus + tr.handlingBonus;

  const topSpeedMs = 42 + ch.stats.topSpeed * 1.45 + speedBonus * 45; // ~48 to 64 m/s (~175 to 230 km/h)
  const accelMs2 = 16.5 + ch.stats.accel * 0.9 + accelBonus * 26;
  const handlingRate = 2.0 + ch.stats.handling * 0.14 + handlingBonus * 2.8;
  const mass = 0.8 + ch.stats.weight * 0.08;

  return {
    topSpeedMs,
    accelMs2,
    handlingRate,
    mass,
    speedBar: Math.min(100, Math.round(((topSpeedMs - 45) / 22) * 100)),
    accelBar: Math.min(100, Math.round(((accelMs2 - 18) / 15) * 100)),
    handlingBar: Math.min(100, Math.round(((handlingRate - 2.2) / 2.2) * 100)),
  };
}

const STORAGE_KEY = 'apex_ridge_custom_v1';

export function loadSavedCustomization(): KartCustomization {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_CUSTOMIZATION;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<KartCustomization>;
    return {
      characterId: CHARACTERS.some((c) => c.id === parsed.characterId)
        ? (parsed.characterId as CharacterId)
        : DEFAULT_CUSTOMIZATION.characterId,
      paintId: PAINTS.some((p) => p.id === parsed.paintId)
        ? (parsed.paintId as PaintId)
        : DEFAULT_CUSTOMIZATION.paintId,
      wheelStyle: WHEEL_STYLES.some((w) => w.id === parsed.wheelStyle)
        ? (parsed.wheelStyle as WheelStyleId)
        : DEFAULT_CUSTOMIZATION.wheelStyle,
      spoilerStyle: SPOILER_STYLES.some((s) => s.id === parsed.spoilerStyle)
        ? (parsed.spoilerStyle as SpoilerStyleId)
        : DEFAULT_CUSTOMIZATION.spoilerStyle,
      exhaustStyle: EXHAUST_STYLES.some((e) => e.id === parsed.exhaustStyle)
        ? (parsed.exhaustStyle as ExhaustStyleId)
        : DEFAULT_CUSTOMIZATION.exhaustStyle,
      trimStyle: TRIM_STYLES.some((t) => t.id === parsed.trimStyle)
        ? (parsed.trimStyle as TrimStyleId)
        : DEFAULT_CUSTOMIZATION.trimStyle,
    };
  } catch {
    return DEFAULT_CUSTOMIZATION;
  }
}

export function saveCustomization(custom: KartCustomization): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
    }
  } catch {
    // ignore storage quota errors
  }
}

const BEST_TIME_KEY = 'apex_ridge_best_time_v1';

export function loadBestTime(horizon = false): number | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(horizon ? 'horizon_best_v1' : BEST_TIME_KEY);
    if (!raw) return null;
    const val = Number(raw);
    return Number.isFinite(val) && val > 5 ? val : null;
  } catch {
    return null;
  }
}

export function saveBestTime(timeSec: number, horizon = false): boolean {
  try {
    const prev = loadBestTime(horizon);
    if (prev === null || timeSec < prev) {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(horizon ? 'horizon_best_v1' : BEST_TIME_KEY, timeSec.toFixed(3));
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

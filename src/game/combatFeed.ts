import { getCharacter, getWeapon, type AbilityId, type CharacterId, type WeaponId } from './catalog';
import type { ImpactKind } from './crash';

export type CombatBroadcastSource = WeaponId | AbilityId | ImpactKind;

export interface CombatFeedItem {
  id: string;
  attackerId: string | null;
  attackerName: string | null;
  victimId: string | null;
  victimName: string | null;
  source: CombatBroadcastSource;
  outcome: 'fired' | 'hit' | 'blocked' | 'phased';
  weaponLabel: string;
  verb: string;
  tone: 'fired' | 'hit' | 'blocked' | 'hazard';
  involvesPlayer: boolean;
  expiresAt: number;
}

export const MAX_COMBAT_FEED_ITEMS = 4;
export const COMBAT_FEED_TTL_SEC = 4.6;

const IMPACT_LABELS: Record<ImpactKind, string> = {
  rocket: 'Homing Rocket',
  oil: 'Oil Slick',
  shock: 'Shock Nova',
  emp: 'Solar EMP',
  ice: 'Cryo Spike',
  mine: 'Plasma Mine',
  sonic: 'Sonic Horn',
  gatling: 'Twin Vulcan',
  ramPlow: 'Dreadnought Wedge',
  sawblade: 'Ricochet Ripper',
  caltrop: 'Steel Caltrops',
  harpoon: 'Winch Harpoon',
  napalm: 'Scorch Napalm',
  mortar: 'Shockwave Mortar',
  cryoNova: 'Cryo Beam',
  laserGate: 'Laser Barrier',
  cyberPylon: 'Holo Pylon',
  volcanoRock: 'Basalt Boulder',
  lavaGeyser: 'Lava Geyser',
  iceBoulder: 'Glacier Boulder',
  blackIce: 'Black Ice',
  skyMine: 'Sky Mine',
  gustRing: 'Storm Vortex',
  duneBoulder: 'Sandstone Rock',
  dustDevil: 'Dust Devil',
  guardrail: 'Guardrail',
};

const IMPACT_VERBS: Partial<Record<ImpactKind, string>> = {
  rocket: 'FLIPPED',
  ramPlow: 'CATAPULTED',
  gatling: 'SHREDDED',
  sawblade: 'SLICED',
  caltrop: 'PUNCTURED',
  harpoon: 'YANKED',
  napalm: 'SCORCHED',
  mortar: 'CRATERED',
  cryoNova: 'FROZE',
  mine: 'BLASTED',
  shock: 'SHOCKED',
  sonic: 'BLASTED',
  ice: 'FROZE',
  oil: 'SPUN',
};

export function formatWeaponOrAbilityLabel(source: CombatBroadcastSource, attackerCharId?: CharacterId): string {
  if (source === 'cloakSpike') return getCharacter('sora').abilityName;
  if (source === 'caltrop') return 'Caltrop Phase';
  if (source === 'turbo' || source === 'repair') {
    return getWeapon(source).name;
  }
  if (attackerCharId && source !== 'rocket' && source !== 'mine' && source !== 'oil' && source !== 'ice' && source !== 'shock' && source !== 'sonic') {
    const ch = getCharacter(attackerCharId);
    if (ch.abilityId === source) return ch.abilityName;
  }
  if (Object.hasOwn(IMPACT_LABELS, source)) {
    return IMPACT_LABELS[source as ImpactKind];
  }
  return source.toUpperCase();
}

export function formatImpactVerb(kind: ImpactKind, outcome: 'hit' | 'blocked' | 'phased'): string {
  if (outcome === 'blocked') return 'SHIELDED';
  if (outcome === 'phased') return 'PHASED';
  return IMPACT_VERBS[kind] ?? 'HIT';
}

export function pushCombatFeedItem(
  feed: readonly CombatFeedItem[],
  item: CombatFeedItem,
  maxItems = MAX_COMBAT_FEED_ITEMS,
): CombatFeedItem[] {
  const deduped = feed.filter((existing) => existing.id !== item.id);
  return [item, ...deduped].slice(0, maxItems);
}

export function pruneCombatFeed(feed: readonly CombatFeedItem[], currentTime: number): CombatFeedItem[] {
  return feed.filter((item) => item.expiresAt > currentTime);
}

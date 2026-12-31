/**
 * Centralized texture and artwork registry for game-style background cards
 * across Garage, Title, and Lobby interfaces.
 */

export const CARD_TEXTURES = {
  carbon: '/src/assets/images/carbon_fiber_tile_1797719229607.jpg',
  tire: '/src/assets/images/tire_tread_tile_1797719228325.jpg',
  metal: '/src/assets/images/brushed_metal_tile_1797719229811.jpg',
  suit: '/src/assets/images/racing_suit_tile_1797719228077.jpg',
  asphalt: '/src/assets/images/asphalt_road_tile_1797717338848.jpg',
  cyber: '/src/assets/images/cyber_facade_tile_1797936835799.jpg',
  crate: '/src/assets/images/crate_hazard_panel_1797935194171.jpg',
  ice: '/src/assets/images/ice_frost_tile_1797935191401.jpg',
} as const;

export type GaragePartCategory = 'wheels' | 'spoiler' | 'exhaust' | 'trim';

/**
 * Returns the thematic background image URL for a given garage part card.
 */
export function getGaragePartBackground(category: GaragePartCategory, partId: string): string {
  switch (category) {
    case 'wheels':
      return partId === 'goldwire' ? CARD_TEXTURES.metal : CARD_TEXTURES.tire;
    case 'spoiler':
      return partId === 'rollbar' ? CARD_TEXTURES.metal : CARD_TEXTURES.carbon;
    case 'exhaust':
      return partId === 'turbine' ? CARD_TEXTURES.cyber : CARD_TEXTURES.metal;
    case 'trim':
      if (partId === 'carbon') return CARD_TEXTURES.carbon;
      if (partId === 'clean') return CARD_TEXTURES.metal;
      if (partId === 'chevron') return CARD_TEXTURES.asphalt;
      return CARD_TEXTURES.suit;
  }
}

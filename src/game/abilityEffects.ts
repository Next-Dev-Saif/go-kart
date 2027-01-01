import { CanvasTexture, SRGBColorSpace } from 'three';
import { CHARACTERS, type AbilityId, type CharacterId } from './catalog';

export interface AbilityCue {
  driver: CharacterId;
  startedAt: number;
  locked: boolean;
}

export const CUE_SECONDS = 1.8;

// Shared vector silhouettes. The origin is the emission point, with +X pointing outward.
export const signatures: Record<AbilityId, { caption: string; path: string; rays: number }> = {
  gatling: {
    caption: 'Vulcans firing', rays: 18,
    path: 'M4 0 83 -2 100 0 83 2Z M20 6 65 5 72 6 65 7Z',
  },
  ramPlow: {
    caption: 'Wedge engaged', rays: 8,
    path: 'M18 -16 45 0 18 16 32 16 59 0 32 -16Z M47 -16 74 0 47 16 57 16 84 0 57 -16Z',
  },
  sawblade: {
    caption: 'Blade launched', rays: 14,
    path: 'M15 -5 Q56 -16 94 13 L62 7 72 19 Q46 -1 15 -5Z',
  },
  cloakSpike: {
    caption: 'Caltrops away', rays: 10,
    path: 'M8 -8H47V-4H8Z M32 0H95V4H32Z M16 9H65V11H16Z M77 -8H88V-5H77Z',
  },
  harpoon: {
    caption: 'Harpoon locked', rays: 6,
    path: 'M0 -1H65L53 -14 95 0 53 14 65 1H0Z M28 -7 39 0 28 7 33 0Z',
  },
  napalm: {
    caption: 'Flamethrowers firing', rays: 12,
    path: 'M5 0Q28 -19 62 -4Q47 -5 41 0Q65 -2 98 12Q68 5 51 11Q22 19 5 0Z',
  },
  mortar: {
    caption: 'Mortar away', rays: 8,
    path: 'M36 -12H41V12H36Z M74 -24 79 -25Q89 0 79 25L74 24Q83 0 74 -24Z M56 -1H99V1H56Z',
  },
  cryoNova: {
    caption: 'Cryo blast', rays: 12,
    path: 'M2 0 40 -3 28 -17 48 -4 68 -2 62 -12 75 -2 100 0 75 2 62 12 68 2 48 4 28 17 40 3Z',
  },
};

export function createAbilityTextures() {
  const maps = {} as Record<AbilityId, CanvasTexture>;
  for (const { abilityId, accentColor } of CHARACTERS) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const { path, rays } = signatures[abilityId];
    const stamp = new Path2D(path);
    ctx.translate(128, 128);
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 7;
    for (let i = 0; i < rays; i++) {
      ctx.rotate(2 * Math.PI / rays);
      ctx.save();
      const scale = i % 2 ? .72 : 1.08;
      ctx.scale(scale, scale);
      ctx.fillStyle = i % 2 ? '#f2fcff' : accentColor;
      ctx.fill(stamp);
      ctx.restore();
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    maps[abilityId] = map;
  }
  return maps;
}

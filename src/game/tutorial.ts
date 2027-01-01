import {
  getCharacter,
  getWeapon,
  type AbilityId,
  type CharacterId,
  type WeaponId,
} from './catalog';

export const TUTORIAL_STORAGE_KEY = 'apex_ridge_tutorial_v1';

export type TutorialCategory = 'mechanics' | 'weapon' | 'ability';

export type TutorialFormation =
  | 'open'
  | 'ahead_far'
  | 'ahead_close'
  | 'flank_near'
  | 'chase_behind';

export interface TutorialDrill {
  id: string;
  index: number;
  category: TutorialCategory;
  categoryIndex: number;
  categoryTotal: number;
  title: string;
  subtitle: string;
  instruction: string;
  keyLabel: string;
  actionHint: string;
  formation: TutorialFormation;
  weaponId?: WeaponId;
  characterId?: CharacterId;
  abilityId?: AbilityId;
  targetKind: 'steer' | 'weapon' | 'ability';
  dwellSeconds: number;
}

export interface TutorialHudState {
  active: boolean;
  completed: boolean;
  drillIndex: number;
  totalDrills: number;
  drill: TutorialDrill;
  actionTriggered: boolean;
  triggerBanner: string | null;
}

const WEAPON_SPECS: Array<{
  id: WeaponId;
  formation: TutorialFormation;
  instruction: string;
  actionHint: string;
  dwellSeconds: number;
}> = [
  {
    id: 'rocket',
    formation: 'ahead_far',
    instruction:
      'Twin rockets dive onto the leaders. To dodge an incoming missile, leave its marked lane.',
    actionHint: 'Launch Twin Rockets',
    dwellSeconds: 1.85,
  },
  {
    id: 'turbo',
    formation: 'open',
    instruction:
      'Ignites your nitro thruster for a sudden burst of downhill top speed.',
    actionHint: 'Ignite Nitro Cell',
    dwellSeconds: 1.45,
  },
  {
    id: 'sonic',
    formation: 'ahead_close',
    instruction:
      'Blasts an acoustic cone forward to shove close rivals off the racing line.',
    actionHint: 'Blast Sonic Horn',
    dwellSeconds: 1.55,
  },
  {
    id: 'shock',
    formation: 'flank_near',
    instruction:
      'Detonates a 12m EMP pulse around your chassis, stunning nearby traffic.',
    actionHint: 'Pulse Shock Nova',
    dwellSeconds: 1.55,
  },
  {
    id: 'oil',
    formation: 'chase_behind',
    instruction:
      'Spray oil backward to spin out a pursuer. Miss and the oil stays on the road.',
    actionHint: 'Spray Oil Slick',
    dwellSeconds: 1.65,
  },
  {
    id: 'ice',
    formation: 'ahead_close',
    instruction:
      'Aim down the lane and fire a Cryo Spike. A missed spike freezes the road where it lands.',
    actionHint: 'Fire Cryo Spike',
    dwellSeconds: 1.65,
  },
  {
    id: 'mine',
    formation: 'ahead_far',
    instruction:
      'Launch a mine ahead of a rival. The ring marks the blast area. A miss leaves a live mine.',
    actionHint: 'Launch Plasma Mine',
    dwellSeconds: 1.7,
  },
  {
    id: 'repair',
    formation: 'open',
    instruction:
      'Cleanses active static, oil, or spinouts and raises a protective Aegis Shield.',
    actionHint: 'Cleanse & Shield',
    dwellSeconds: 1.55,
  },
];

const ABILITY_SPECS: Array<{
  characterId: CharacterId;
  formation: TutorialFormation;
  actionHint: string;
  dwellSeconds: number;
}> = [
  {
    characterId: 'kira',
    formation: 'ahead_close',
    actionHint: 'Fire Twin Vulcan',
    dwellSeconds: 2.0,
  },
  {
    characterId: 'bram',
    formation: 'ahead_close',
    actionHint: 'Deploy Ram Plow',
    dwellSeconds: 2.1,
  },
  {
    characterId: 'niko',
    formation: 'ahead_close',
    actionHint: 'Launch Buzzsaw',
    dwellSeconds: 1.8,
  },
  {
    characterId: 'sora',
    formation: 'chase_behind',
    actionHint: 'Phase & Drop Caltrops',
    dwellSeconds: 1.85,
  },
  {
    characterId: 'tessa',
    formation: 'ahead_far',
    actionHint: 'Fire Winch Harpoon',
    dwellSeconds: 1.75,
  },
  {
    characterId: 'dax',
    formation: 'chase_behind',
    actionHint: 'Scorch Trail Behind',
    dwellSeconds: 1.9,
  },
  {
    characterId: 'mila',
    formation: 'ahead_far',
    actionHint: 'Lob Shockwave Mortar',
    dwellSeconds: 1.95,
  },
  {
    characterId: 'reno',
    formation: 'flank_near',
    actionHint: 'Trigger Cryo Blast',
    dwellSeconds: 1.75,
  },
];

function buildDrills(): TutorialDrill[] {
  const drills: TutorialDrill[] = [
    {
      id: 'mechanics-basics',
      index: 0,
      category: 'mechanics',
      categoryIndex: 1,
      categoryTotal: 1,
      title: 'Steering basics',
      subtitle: 'Auto-Throttle Active · A/D Steer · S Brake',
      instruction:
        'Your kart accelerates automatically. Steer left or right with A/D or the arrow keys. Hold S to brake.',
      keyLabel: 'A / D',
      actionHint: 'Steer left or right',
      formation: 'open',
      targetKind: 'steer',
      dwellSeconds: 1.5,
    },
  ];

  WEAPON_SPECS.forEach((spec, idx) => {
    const def = getWeapon(spec.id);
    drills.push({
      id: `weapon-${spec.id}`,
      index: drills.length,
      category: 'weapon',
      categoryIndex: idx + 1,
      categoryTotal: WEAPON_SPECS.length,
      title: def.name,
      subtitle: `Track Item · ${def.role}`,
      instruction: spec.instruction,
      keyLabel: 'SPACE',
      actionHint: spec.actionHint,
      formation: spec.formation,
      weaponId: spec.id,
      targetKind: 'weapon',
      dwellSeconds: spec.dwellSeconds,
    });
  });

  ABILITY_SPECS.forEach((spec, idx) => {
    const ch = getCharacter(spec.characterId);
    drills.push({
      id: `ability-${ch.abilityId}`,
      index: drills.length,
      category: 'ability',
      categoryIndex: idx + 1,
      categoryTotal: ABILITY_SPECS.length,
      title: ch.abilityName,
      subtitle: `${ch.name} (${ch.callsign}) · Signature`,
      instruction: ch.abilityDesc,
      keyLabel: 'E',
      actionHint: spec.actionHint,
      formation: spec.formation,
      characterId: ch.id,
      abilityId: ch.abilityId,
      targetKind: 'ability',
      dwellSeconds: spec.dwellSeconds,
    });
  });

  return drills;
}

export const TUTORIAL_DRILLS: TutorialDrill[] = buildDrills();

/** Checks whether the player has completed or skipped the mock-race proving ground. */
export function hasCompletedTutorial(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Persists tutorial completion so returning visits land on TitleScreen. */
export function saveTutorialCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(TUTORIAL_STORAGE_KEY, '1');
    }
  } catch {
    // ignore storage quota errors
  }
}

/** Clears tutorial completion flag when replaying the mock-race guide. */
export function resetTutorialCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TUTORIAL_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

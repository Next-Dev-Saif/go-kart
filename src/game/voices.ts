import { getCharacter, type CharacterId } from './catalog';

/** Situational triggers that prompt a racer to speak during a race. */
export type SpeechCategory = 'taunt' | 'boost' | 'hit' | 'ability' | 'overtake' | 'finish';

/** Paired spoken line text and real CC0 audio filename under /audio/memes/. */
export interface VoiceLine {
  text: string;
  clip: string;
}

/** Acoustic personality and real voice clip bank for each driver. */
export interface VoiceProfile {
  characterId: CharacterId;
  pitch: number;
  rate: number;
  playbackRate: number;
  synthBaseHz: number;
  synthStyle: 'bright' | 'gruff' | 'sharp' | 'breezy' | 'electric' | 'boomy' | 'crisp' | 'chill';
  lines: Record<SpeechCategory, readonly VoiceLine[]>;
}

/** Resolved speech event emitted for real audio playback and HUD subtitle display. */
export interface VoiceCallout {
  racerId: string;
  racerName: string;
  characterId: CharacterId;
  accentColor: string;
  isPlayer: boolean;
  category: SpeechCategory;
  text: string;
  clip: string;
  profile: VoiceProfile;
  clipKeys: readonly string[];
  at: number;
}

const PRIORITY: Record<SpeechCategory, number> = {
  finish: 5,
  hit: 4,
  taunt: 3,
  ability: 2,
  boost: 1,
  overtake: 1,
};

/** Distinct CC0 real-voice profiles & lines for all 8 drivers. */
export const VOICE_PROFILES: Record<CharacterId, VoiceProfile> = {
  kira: {
    characterId: 'kira',
    pitch: 1.08,
    rate: 1.04,
    playbackRate: 1.04,
    synthBaseHz: 285,
    synthStyle: 'bright',
    lines: {
      taunt: [
        { text: 'Target destroyed!', clip: 'f_target_destroyed.mp3' },
        { text: 'Fire in the hole!', clip: 'f_fire_in_the_hole.mp3' },
        { text: 'Look out!', clip: 'f_look_out.mp3' },
      ],
      boost: [
        { text: 'Power up!', clip: 'f_power_up.mp3' },
        { text: 'Go, go, go!', clip: 'f_go_go_go.mp3' },
        { text: 'Go!', clip: 'f_go.mp3' },
      ],
      hit: [
        { text: 'Ouch!!', clip: 'f_hurt_1.mp3' },
        { text: 'Argh!', clip: 'f_hurt_2.mp3' },
        { text: 'Medic!', clip: 'f_medic.mp3' },
      ],
      ability: [
        { text: 'Level up!', clip: 'f_level_up.mp3' },
        { text: 'Target engaged!', clip: 'f_target_engaged.mp3' },
        { text: 'Watch my back!', clip: 'f_watch_my_back.mp3' },
      ],
      overtake: [
        { text: 'Hurry up!', clip: 'f_hurry_up.mp3' },
        { text: 'Go, go, go!', clip: 'f_go_go_go.mp3' },
      ],
      finish: [
        { text: 'You win!', clip: 'f_you_win.mp3' },
        { text: 'Mission completed!', clip: 'f_mission_completed.mp3' },
        { text: 'New high score!', clip: 'f_new_highscore.mp3' },
      ],
    },
  },
  bram: {
    characterId: 'bram',
    pitch: 0.84,
    rate: 0.94,
    playbackRate: 0.88,
    synthBaseHz: 142,
    synthStyle: 'gruff',
    lines: {
      taunt: [
        { text: 'Target destroyed!', clip: 'm_target_destroyed.mp3' },
        { text: 'Wrong!', clip: 'm_wrong.mp3' },
        { text: 'Get down!', clip: 'm_get_down.mp3' },
      ],
      boost: [
        { text: 'Power up!', clip: 'm_power_up.mp3' },
        { text: 'Go, go, go!', clip: 'm_go_go_go.mp3' },
        { text: 'Wraaagh!', clip: 'm_yell_1.mp3' },
      ],
      hit: [
        { text: 'Oof!!', clip: 'm_hurt_1.mp3' },
        { text: 'Urgh!', clip: 'm_hurt_2.mp3' },
        { text: 'Medic!', clip: 'm_medic.mp3' },
      ],
      ability: [
        { text: 'Cover me!', clip: 'm_cover_me.mp3' },
        { text: 'Watch my back!', clip: 'm_watch_my_back.mp3' },
        { text: 'Power up!', clip: 'm_power_up.mp3' },
      ],
      overtake: [
        { text: 'Hurry up!', clip: 'm_hurry_up.mp3' },
        { text: 'Haah!', clip: 'm_yell_2.mp3' },
      ],
      finish: [
        { text: 'Congratulations!', clip: 'm_congratulations.mp3' },
        { text: 'You win!', clip: 'm_you_win.mp3' },
        { text: 'Mission completed!', clip: 'm_mission_completed.mp3' },
      ],
    },
  },
  niko: {
    characterId: 'niko',
    pitch: 1.05,
    rate: 1.06,
    playbackRate: 1.06,
    synthBaseHz: 235,
    synthStyle: 'sharp',
    lines: {
      taunt: [
        { text: 'Fire in the hole!', clip: 'm_fire_in_the_hole.mp3' },
        { text: 'Target destroyed!', clip: 'm_target_destroyed.mp3' },
        { text: 'Look out!', clip: 'm_look_out.mp3' },
      ],
      boost: [
        { text: 'Go!', clip: 'm_go.mp3' },
        { text: 'Level up!', clip: 'm_level_up.mp3' },
        { text: 'Yahhh!', clip: 'm_yell_3.mp3' },
      ],
      hit: [
        { text: 'Ouch!!', clip: 'm_hurt_3.mp3' },
        { text: 'Get down!', clip: 'm_get_down.mp3' },
        { text: 'Gah!', clip: 'm_hurt_4.mp3' },
      ],
      ability: [
        { text: 'Target engaged!', clip: 'm_target_engaged.mp3' },
        { text: 'Fire in the hole!', clip: 'm_fire_in_the_hole.mp3' },
      ],
      overtake: [
        { text: 'Correct!', clip: 'm_correct.mp3' },
        { text: 'Hurry up!', clip: 'm_hurry_up.mp3' },
      ],
      finish: [
        { text: 'New high score!', clip: 'm_new_highscore.mp3' },
        { text: 'You win!', clip: 'm_you_win.mp3' },
      ],
    },
  },
  sora: {
    characterId: 'sora',
    pitch: 1.15,
    rate: 1.08,
    playbackRate: 1.11,
    synthBaseHz: 330,
    synthStyle: 'breezy',
    lines: {
      taunt: [
        { text: 'Wrong!', clip: 'f_wrong.mp3' },
        { text: 'Target destroyed!', clip: 'f_target_destroyed.mp3' },
        { text: 'Get down!', clip: 'f_get_down.mp3' },
      ],
      boost: [
        { text: 'Go!', clip: 'f_go.mp3' },
        { text: 'Power up!', clip: 'f_power_up.mp3' },
        { text: 'Level up!', clip: 'f_level_up.mp3' },
      ],
      hit: [
        { text: 'Ouch!', clip: 'f_hurt_3.mp3' },
        { text: 'Ow!!', clip: 'f_hurt_4.mp3' },
        { text: 'Look out!', clip: 'f_look_out.mp3' },
      ],
      ability: [
        { text: 'Watch my back!', clip: 'f_watch_my_back.mp3' },
        { text: 'Cover me!', clip: 'f_cover_me.mp3' },
      ],
      overtake: [
        { text: 'Correct!', clip: 'f_correct.mp3' },
        { text: 'Hurry up!', clip: 'f_hurry_up.mp3' },
      ],
      finish: [
        { text: 'Congratulations!', clip: 'f_congratulations.mp3' },
        { text: 'You win!', clip: 'f_you_win.mp3' },
      ],
    },
  },
  tessa: {
    characterId: 'tessa',
    pitch: 1.1,
    rate: 1.06,
    playbackRate: 1.07,
    synthBaseHz: 305,
    synthStyle: 'electric',
    lines: {
      taunt: [
        { text: 'Fire in the hole!', clip: 'f_fire_in_the_hole.mp3' },
        { text: 'Target destroyed!', clip: 'f_target_destroyed.mp3' },
        { text: 'Wrong!', clip: 'f_wrong.mp3' },
      ],
      boost: [
        { text: 'Power up!', clip: 'f_power_up.mp3' },
        { text: 'Go, go, go!', clip: 'f_go_go_go.mp3' },
      ],
      hit: [
        { text: 'Aagh!!', clip: 'f_hurt_5.mp3' },
        { text: 'Ouch!', clip: 'f_hurt_6.mp3' },
        { text: 'Medic!', clip: 'f_medic.mp3' },
      ],
      ability: [
        { text: 'Target engaged!', clip: 'f_target_engaged.mp3' },
        { text: 'Power up!', clip: 'f_power_up.mp3' },
      ],
      overtake: [
        { text: 'Hurry up!', clip: 'f_hurry_up.mp3' },
        { text: 'Go!', clip: 'f_go.mp3' },
      ],
      finish: [
        { text: 'New high score!', clip: 'f_new_highscore.mp3' },
        { text: 'Mission completed!', clip: 'f_mission_completed.mp3' },
      ],
    },
  },
  dax: {
    characterId: 'dax',
    pitch: 0.88,
    rate: 1.0,
    playbackRate: 0.92,
    synthBaseHz: 158,
    synthStyle: 'boomy',
    lines: {
      taunt: [
        { text: 'Fire in the hole!', clip: 'm_fire_in_the_hole.mp3' },
        { text: 'Haaah!', clip: 'm_yell_4.mp3' },
        { text: 'Target destroyed!', clip: 'm_target_destroyed.mp3' },
      ],
      boost: [
        { text: 'Go, go, go!', clip: 'm_go_go_go.mp3' },
        { text: 'Raaagh!', clip: 'm_yell_5.mp3' },
        { text: 'Power up!', clip: 'm_power_up.mp3' },
      ],
      hit: [
        { text: 'Argh!!', clip: 'm_hurt_5.mp3' },
        { text: 'Ugh!', clip: 'm_hurt_6.mp3' },
        { text: 'Wrong!', clip: 'm_wrong.mp3' },
      ],
      ability: [
        { text: 'Look out!', clip: 'm_look_out.mp3' },
        { text: 'Fire in the hole!', clip: 'm_fire_in_the_hole.mp3' },
      ],
      overtake: [
        { text: 'Go!', clip: 'm_go.mp3' },
        { text: 'Hurry up!', clip: 'm_hurry_up.mp3' },
      ],
      finish: [
        { text: 'Mission completed!', clip: 'm_mission_completed.mp3' },
        { text: 'Congratulations!', clip: 'm_congratulations.mp3' },
      ],
    },
  },
  mila: {
    characterId: 'mila',
    pitch: 0.98,
    rate: 1.0,
    playbackRate: 0.97,
    synthBaseHz: 272,
    synthStyle: 'crisp',
    lines: {
      taunt: [
        { text: 'Target destroyed!', clip: 'f_target_destroyed.mp3' },
        { text: 'Correct!', clip: 'f_correct.mp3' },
        { text: 'Look out!', clip: 'f_look_out.mp3' },
      ],
      boost: [
        { text: 'Level up!', clip: 'f_level_up.mp3' },
        { text: 'Power up!', clip: 'f_power_up.mp3' },
      ],
      hit: [
        { text: 'Oof!', clip: 'f_hurt_7.mp3' },
        { text: 'Get down!', clip: 'f_get_down.mp3' },
        { text: 'Ouch!', clip: 'f_hurt_2.mp3' },
      ],
      ability: [
        { text: 'Cover me!', clip: 'f_cover_me.mp3' },
        { text: 'Watch my back!', clip: 'f_watch_my_back.mp3' },
      ],
      overtake: [
        { text: 'Correct!', clip: 'f_correct.mp3' },
        { text: 'Go, go, go!', clip: 'f_go_go_go.mp3' },
      ],
      finish: [
        { text: 'Mission completed!', clip: 'f_mission_completed.mp3' },
        { text: 'You win!', clip: 'f_you_win.mp3' },
      ],
    },
  },
  reno: {
    characterId: 'reno',
    pitch: 0.95,
    rate: 0.98,
    playbackRate: 0.95,
    synthBaseHz: 198,
    synthStyle: 'chill',
    lines: {
      taunt: [
        { text: 'Wrong!', clip: 'm_wrong.mp3' },
        { text: 'Look out!', clip: 'm_look_out.mp3' },
        { text: 'Target destroyed!', clip: 'm_target_destroyed.mp3' },
      ],
      boost: [
        { text: 'Power up!', clip: 'm_power_up.mp3' },
        { text: 'Yeeah!', clip: 'm_yell_6.mp3' },
        { text: 'Go!', clip: 'm_go.mp3' },
      ],
      hit: [
        { text: 'Oof!', clip: 'm_hurt_2.mp3' },
        { text: 'Ouch!', clip: 'm_hurt_4.mp3' },
        { text: 'Medic!', clip: 'm_medic.mp3' },
      ],
      ability: [
        { text: 'Cover me!', clip: 'm_cover_me.mp3' },
        { text: 'Watch my back!', clip: 'm_watch_my_back.mp3' },
      ],
      overtake: [
        { text: 'Hurry up!', clip: 'm_hurry_up.mp3' },
        { text: 'Correct!', clip: 'm_correct.mp3' },
      ],
      finish: [
        { text: 'You win!', clip: 'm_you_win.mp3' },
        { text: 'Congratulations!', clip: 'm_congratulations.mp3' },
      ],
    },
  },
};

/**
 * Coordinates character speech callouts with global and per-racer cooldowns
 * so player and rival dialogue stays lively without overlapping spam.
 */
export class VoiceDirector {
  private lastGlobalAt = -Infinity;
  private lastGlobalPriority = 0;
  private lastByRacer = new Map<string, number>();
  private lastLineByRacer = new Map<string, string>();
  private activeUntil = -Infinity;

  public reset(): void {
    this.lastGlobalAt = -Infinity;
    this.lastGlobalPriority = 0;
    this.lastByRacer.clear();
    this.lastLineByRacer.clear();
    this.activeUntil = -Infinity;
  }

  /**
   * Attempts to trigger a voice callout for a racer if cooldown and priority allow.
   * Returns null when throttled.
   */
  public trigger(params: {
    racerId: string;
    racerName: string;
    characterId: CharacterId;
    isPlayer: boolean;
    category: SpeechCategory;
    time: number;
    rng?: () => number;
  }): VoiceCallout | null {
    const { racerId, racerName, characterId, isPlayer, category, time, rng = Math.random } = params;
    const priority = PRIORITY[category];
    const globalGap = time - this.lastGlobalAt;
    const racerGap = time - (this.lastByRacer.get(racerId) ?? -Infinity);

    const canInterrupt = priority >= 4 && priority > this.lastGlobalPriority && globalGap >= 0.65;
    const minGlobalCooldown = isPlayer ? 2.0 : 2.5;
    if (globalGap < minGlobalCooldown && !canInterrupt) {
      return null;
    }
    if (racerGap < (category === 'finish' ? 0.5 : 4.0)) {
      return null;
    }

    const profile = VOICE_PROFILES[characterId] ?? VOICE_PROFILES.kira;
    const pool = profile.lines[category];
    const prev = this.lastLineByRacer.get(racerId);
    const candidates = pool.length > 1 && prev ? pool.filter((l) => l.text !== prev) : pool;
    const picked = candidates[Math.floor(Math.max(0, Math.min(0.9999, rng())) * candidates.length)];

    this.lastGlobalAt = time;
    this.lastGlobalPriority = priority;
    this.lastByRacer.set(racerId, time);
    this.lastLineByRacer.set(racerId, picked.text);
    this.activeUntil = time + 2.25;

    const charDef = getCharacter(characterId);
    return {
      racerId,
      racerName,
      characterId,
      accentColor: charDef.accentColor,
      isPlayer,
      category,
      text: picked.text,
      clip: picked.clip,
      profile,
      clipKeys: [`${characterId}_${category}`, category],
      at: time,
    };
  }

  public isSpeaking(time: number): boolean {
    return time < this.activeUntil;
  }
}

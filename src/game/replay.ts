import type { AbilityId, CharacterId, KartCustomization, WeaponId } from './catalog';
import type { ImpactKind } from './crash';
import { isGestureEvent, type GestureEvent } from './gestures';
import { isValidMapId, type MapId } from './maps';
import { PROJECTILE_LIMIT } from './trackMath';
import type { RacerEntity } from './physics';
import type { SpeechCategory } from './voices';

export type ReplayCameraMode = 'cinematic' | 'chase' | 'orbit' | 'trackside' | 'heli' | 'wheel' | 'missile';

export const REPLAY_CAMERAS: ReadonlyArray<{ id: ReplayCameraMode; label: string; key: string }> = [
  { id: 'cinematic', label: 'Auto Director', key: '1' },
  { id: 'orbit', label: 'Hero Orbit', key: '2' },
  { id: 'trackside', label: 'Trackside TV', key: '3' },
  { id: 'heli', label: 'Heli Cam', key: '4' },
  { id: 'wheel', label: 'Low Wheel', key: '5' },
  { id: 'chase', label: 'Chase 3D', key: '6' },
  { id: 'missile', label: 'Missile Cam', key: '7' },
];

/** Metadata for a homing missile fired during a match, used by Replay Missile Cam. */
export interface ReplayMissileMeta {
  eventId: string;
  ownerId: string;
  ownerName: string;
  targetId: string | null;
  targetName: string | null;
  launchT: number;
  endT: number;
  s: number;
  lat: number;
}

export const REPLAY_STORAGE_KEY = 'apex-ridge-last-replay-v1';
export const REPLAY_SAMPLE_INTERVAL = 1 / 12; // 12 Hz keyframes (~smooth with interpolation)
export const REPLAY_MAX_FRAMES = 2400; // ~3.3 minutes
export const REPLAY_MAX_EVENTS = 1200;
export const REPLAY_MAX_VOICES = 256;

export interface ReplayRacerMeta {
  id: string;
  name: string;
  isPlayer: boolean;
  customization: KartCustomization;
  slotIndex: number;
}

export interface ReplayRacerFrame {
  s: number;
  lat: number;
  speed: number;
  steer: number;
  headingOffset: number;
  bodyRoll: number;
  bodyPitch: number;
  driftIntensity: number; // Legacy recording key for corner intensity.
  crash?: import('./crash').Crash | null;
  spinTimer: number;
  flipTimer: number;
  flipDuration: number;
  boostTimer: number;
  ramPlowTimer: number;
  shieldTimer: number;
  phaseTimer: number;
  napalmTimer: number;
  empFlashTimer: number;
  gatlingTimer?: number;
  harpoonTimer?: number;
  nitroReserve?: boolean;
  heldWeapon: WeaponId | null;
  weaponAnimTimer: number;
  weaponAnimKind: WeaponId | null;
  distanceTraveled: number;
  rank: number;
}

export interface ReplayFrame {
  t: number;
  racers: ReplayRacerFrame[];
}

export type ReplayEventKind =
  | 'round'
  | 'tactic'
  | 'flight'
  | 'boost'
  | 'ability'
  | 'rocket'
  | 'hit'
  | 'shock'
  | 'oil'
  | 'ice'
  | 'mine'
  | 'sonic'
  | 'repair'
  | 'sawblade'
  | 'caltrop'
  | 'napalm'
  | 'mortar'
  | 'harpoon'
  | 'impact'
  | 'pickup'
  | 'wall'
  | 'respawn'
  | 'finish';

export interface ReplayEvent {
  round?: import('./attackRounds').Round;
  action?: import('./tactics').TacticEvent;
  flight?: import('./combatFlight').FlightEvent;
  t: number;
  kind: ReplayEventKind;
  s: number;
  lat: number;
  color: number;
  eventId?: string;
  ownerId?: string;
  targetId?: string | null;
  victimId?: string | null;
  racerId?: string;
  weaponId?: WeaponId;
  abilityId?: AbilityId;
  impactKind?: ImpactKind;
  latVel?: number;
  crateIndex?: number;
  isPlayer?: boolean;
  blocked?: boolean;
  intermediate?: boolean;
  cruiseAlt?: number;
  cruiseSpeed?: number;
}

/** Recorded in-match character voice callout for synchronized replay audio and subtitles. */
export interface ReplayVoiceEvent {
  t: number;
  racerId: string;
  racerName: string;
  characterId: CharacterId;
  isPlayer: boolean;
  category: SpeechCategory;
  text: string;
  clip: string;
  clipKeys: readonly string[];
  s: number;
  lat: number;
}

export interface ReplayData {
  gestures?: GestureEvent[];
  voices?: ReplayVoiceEvent[];
  recordedAt: number;
  duration: number;
  mapId?: MapId;
  edition?: number;
  courseRevision?: number;
  combatRevision?: number;
  racersMeta: ReplayRacerMeta[];
  frames: ReplayFrame[];
  events: ReplayEvent[];
}

/** Active projectile/trap snapshot reconstructed when seeking to an arbitrary replay timestamp. */
export interface ReconstructedProjectile {
  kind: 'rocket' | 'sawblade' | 'mortar' | 'harpoon' | 'oil' | 'ice' | 'mine' | 'caltrop' | 'napalm';
  eventId: string;
  ownerId: string;
  targetId: string | null;
  s: number;
  lat: number;
  latVel: number;
  elapsed: number;
  remainingTtl: number;
  cruiseAlt?: number;
  cruiseSpeed?: number;
}

const TRAP_TTLS: Record<'oil' | 'ice' | 'mine' | 'caltrop' | 'napalm', number> = {
  oil: 18,
  ice: 18,
  mine: 22,
  caltrop: 15,
  napalm: 14,
};

function round(n: number, scale = 100): number {
  return Math.round(n * scale) / scale;
}

function snapshotRacer(r: RacerEntity): ReplayRacerFrame {
  return {
    s: round(r.s, 100),
    lat: round(r.lat, 100),
    speed: round(r.speed, 100),
    steer: round(r.steer, 1000),
    headingOffset: round(r.headingOffset, 1000),
    bodyRoll: round(r.bodyRoll, 1000),
    bodyPitch: round(r.bodyPitch, 1000),
    driftIntensity: round(r.cornerIntensity, 100),
    crash: r.crash ? { ...r.crash } : null,
    spinTimer: round(r.spinTimer, 100),
    flipTimer: round(r.flipTimer, 100),
    flipDuration: round(r.flipDuration, 100),
    boostTimer: round(r.boostTimer, 100),
    ramPlowTimer: round(r.ramPlowTimer, 100),
    shieldTimer: round(r.shieldTimer, 100),
    phaseTimer: round(r.phaseTimer, 100),
    napalmTimer: round(r.napalmTimer, 100),
    empFlashTimer: round(r.empFlashTimer, 100),
    gatlingTimer: round(r.gatlingTimer, 100),
    harpoonTimer: round(r.harpoonTimer, 100),
    nitroReserve: r.nitroReserve,
    heldWeapon: r.heldWeapon,
    weaponAnimTimer: round(r.weaponAnimTimer, 100),
    weaponAnimKind: r.weaponAnimKind,
    distanceTraveled: round(r.distanceTraveled, 100),
    rank: r.rank,
  };
}

/** Records match keyframes, combat/audio events, gestures, and character voice callouts. */
export class ReplayRecorder {
  private racersMeta: ReplayRacerMeta[] = [];
  private frames: ReplayFrame[] = [];
  private events: ReplayEvent[] = [];
  private gestures: GestureEvent[] = [];
  private voices: ReplayVoiceEvent[] = [];
  private lastSampleT = -1;
  private active = false;
  private edition = 0;
  private mapId: MapId = 'pinecrest';

  public start(racers: RacerEntity[], mapId: MapId = 'pinecrest', edition = 0): void {
    this.edition = edition;
    this.mapId = mapId;
    this.racersMeta = racers.map((r) => ({
      id: r.id,
      name: r.name,
      isPlayer: r.isPlayer,
      customization: { ...r.customization },
      slotIndex: r.slotIndex,
    }));
    this.frames = [];
    this.events = [];
    this.gestures = [];
    this.voices = [];
    this.lastSampleT = -1;
    this.active = true;
    this.recordFrame(0, racers, true);
  }

  public recordFrame(t: number, racers: RacerEntity[], force = false): void {
    if (!this.active || racers.length === 0) return;
    if (this.frames.length >= REPLAY_MAX_FRAMES) return;
    if (!force && this.lastSampleT >= 0 && t - this.lastSampleT < REPLAY_SAMPLE_INTERVAL) {
      return;
    }
    this.lastSampleT = t;
    this.frames.push({
      t: round(t, 1000),
      racers: racers.map(snapshotRacer),
    });
  }

  public recordEvent(ev: ReplayEvent): void {
    if (!this.active) return;
    if (this.events.length >= REPLAY_MAX_EVENTS) return;
    this.events.push({
      ...ev,
      t: round(ev.t, 1000),
      s: round(ev.s, 100),
      lat: round(ev.lat, 100),
      ...(ev.latVel !== undefined ? { latVel: round(ev.latVel, 100) } : {}),
    });
  }

  public recordGesture(event: GestureEvent): void {
    if (this.active && this.gestures.length < 256 && isGestureEvent(event)) {
      this.gestures.push({ ...event });
    }
  }

  public recordVoice(voice: ReplayVoiceEvent): void {
    if (!this.active || this.voices.length >= REPLAY_MAX_VOICES) return;
    this.voices.push({
      ...voice,
      t: round(voice.t, 1000),
      s: round(voice.s, 100),
      lat: round(voice.lat, 100),
      clipKeys: [...voice.clipKeys],
    });
  }

  public finalize(currentDuration?: number): ReplayData | null {
    if (!this.active && this.frames.length < 2) return null;
    this.active = false;
    if (this.frames.length < 2) return null;
    const duration = Math.max(
      this.frames[this.frames.length - 1].t,
      currentDuration ?? 0,
    );
    return {
      recordedAt: Date.now(),
      duration: round(duration, 1000),
      mapId: this.mapId,
      edition: this.edition,
      courseRevision: 1,
      combatRevision: 4,
      racersMeta: this.racersMeta,
      frames: this.frames,
      events: this.events,
      gestures: this.gestures,
      voices: this.voices,
    };
  }

  public hasFrames(): boolean {
    return this.frames.length >= 2;
  }

  public reset(): void {
    this.active = false;
    this.racersMeta = [];
    this.frames = [];
    this.events = [];
    this.gestures = [];
    this.voices = [];
    this.lastSampleT = -1;
  }
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/**
 * Pure keyframe interpolation for silky-smooth replay playback at any speed (0.25x..2x) or scrub timestamp.
 */
export function sampleReplayFrame(replay: ReplayData, t: number): ReplayRacerFrame[] {
  const frames = replay.frames;
  if (frames.length === 0) return [];
  if (frames.length === 1 || t <= frames[0].t) {
    return frames[0].racers.map((r) => ({ ...r }));
  }
  const last = frames[frames.length - 1];
  if (t >= last.t) {
    return last.racers.map((r) => ({ ...r }));
  }

  // Binary search for largest index i such that frames[i].t <= t
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const fa = frames[lo];
  const fb = frames[hi];
  const span = Math.max(1e-5, fb.t - fa.t);
  const u = Math.max(0, Math.min(1, (t - fa.t) / span));

  return fa.racers.map((a, idx) => {
    const b = fb.racers[idx] ?? a;
    const isNewFlip = b.flipTimer > a.flipTimer + 0.15;
    const isNewSpin = b.spinTimer > a.spinTimer + 0.15;
    return {
      s: lerp(a.s, b.s, u),
      lat: lerp(a.lat, b.lat, u),
      speed: lerp(a.speed, b.speed, u),
      steer: lerp(a.steer, b.steer, u),
      headingOffset: lerp(a.headingOffset, b.headingOffset, u),
      bodyRoll: lerp(a.bodyRoll, b.bodyRoll, u),
      bodyPitch: lerp(a.bodyPitch, b.bodyPitch, u),
      driftIntensity: lerp(a.driftIntensity, b.driftIntensity, u),
      crash: a.crash && b.crash && a.crash.kind === b.crash.kind
        ? { kind: a.crash.kind, age: lerp(a.crash.age, b.crash.age, u) } : (u < 0.5 ? a.crash : b.crash),
      spinTimer: isNewSpin ? (u < 0.5 ? a.spinTimer : b.spinTimer) : lerp(a.spinTimer, b.spinTimer, u),
      flipTimer: isNewFlip ? (u < 0.5 ? a.flipTimer : b.flipTimer) : lerp(a.flipTimer, b.flipTimer, u),
      flipDuration: b.flipDuration || a.flipDuration || 0.9,
      boostTimer: lerp(a.boostTimer, b.boostTimer, u),
      ramPlowTimer: lerp(a.ramPlowTimer, b.ramPlowTimer, u),
      shieldTimer: lerp(a.shieldTimer, b.shieldTimer, u),
      phaseTimer: lerp(a.phaseTimer, b.phaseTimer, u),
      napalmTimer: lerp(a.napalmTimer, b.napalmTimer, u),
      empFlashTimer: lerp(a.empFlashTimer, b.empFlashTimer, u),
      gatlingTimer: lerp(a.gatlingTimer ?? 0, b.gatlingTimer ?? 0, u),
      harpoonTimer: lerp(a.harpoonTimer ?? 0, b.harpoonTimer ?? 0, u),
      nitroReserve: u < .5 ? a.nitroReserve : b.nitroReserve,
      heldWeapon: u < 0.5 ? a.heldWeapon : b.heldWeapon,
      weaponAnimTimer: lerp(a.weaponAnimTimer ?? 0, b.weaponAnimTimer ?? 0, u),
      weaponAnimKind: u < 0.5 ? (a.weaponAnimKind ?? null) : (b.weaponAnimKind ?? null),
      distanceTraveled: lerp(a.distanceTraveled, b.distanceTraveled, u),
      rank: u < 0.5 ? a.rank : b.rank,
    };
  });
}

/**
 * Computes active crate respawn timestamps at an arbitrary replay scrub timestamp.
 */
export function computeReplayCrateRespawns(
  events: readonly ReplayEvent[],
  targetTime: number,
  respawnSeconds: number,
): Map<number, number> {
  const respawns = new Map<number, number>();
  for (const ev of events) {
    if (ev.t > targetTime) break;
    if (ev.kind === 'pickup' && ev.crateIndex !== undefined) {
      const respawnAt = ev.t + respawnSeconds;
      if (respawnAt > targetTime) {
        respawns.set(ev.crateIndex, respawnAt);
      } else {
        respawns.delete(ev.crateIndex);
      }
    }
  }
  return respawns;
}

/**
 * Reconstructs in-flight projectiles and active road traps at an arbitrary replay seek timestamp.
 */
export function computeActiveReplayEntities(
  events: readonly ReplayEvent[],
  targetTime: number,
): ReconstructedProjectile[] {
  const terminatedIds = new Set<string>();
  for (const ev of events) {
    if (ev.t > targetTime) break;
    if (ev.action?.phase === 'miss') terminatedIds.add(ev.action.id);
    if (ev.action?.phase === 'deflect' && ev.action.reference) terminatedIds.add(ev.action.reference);
    if (ev.flight?.phase === 'intercept' && ev.flight.missileId) terminatedIds.add(ev.flight.missileId);
    if (ev.kind === 'impact' && ev.eventId && !ev.intermediate) {
      terminatedIds.add(ev.eventId);
    }
  }

  const active: ReconstructedProjectile[] = [];
  for (const ev of events) {
    if (ev.t > targetTime) break;
    const elapsed = targetTime - ev.t;
    if (elapsed < 0 || !ev.eventId || !ev.ownerId) continue;

    if (ev.kind === 'rocket') {
      if (elapsed >= 18 || terminatedIds.has(ev.eventId)) continue;
      const cruiseSpeed = ev.cruiseSpeed ?? 154;
      const t1 = Math.min(elapsed, 0.18);
      const t2 = Math.max(0, Math.min(elapsed - 0.18, 0.54));
      const t3 = Math.max(0, elapsed - 0.72);
      const s =
        ev.s +
        t1 * 68 +
        t2 * 54 +
        t3 * cruiseSpeed;
      if (s >= PROJECTILE_LIMIT) continue;
      active.push({
        kind: 'rocket',
        eventId: ev.eventId,
        ownerId: ev.ownerId,
        targetId: ev.targetId ?? null,
        s,
        lat: ev.lat,
        latVel: 0,
        elapsed,
        remainingTtl: 18 - elapsed,
        cruiseAlt: ev.cruiseAlt,
        cruiseSpeed: ev.cruiseSpeed,
      });
    } else if (ev.kind === 'sawblade' || (ev.kind === 'ability' && ev.abilityId === 'sawblade')) {
      const sawId = ev.eventId.endsWith('-saw') ? ev.eventId : `${ev.eventId}-saw`;
      if (elapsed >= 4.5 || terminatedIds.has(sawId) || terminatedIds.has(ev.eventId)) continue;
      const s = ev.s + 84 * elapsed;
      if (s >= PROJECTILE_LIMIT) continue;
      active.push({
        kind: 'sawblade',
        eventId: sawId,
        ownerId: ev.ownerId,
        targetId: null,
        s,
        lat: ev.lat,
        latVel: ev.latVel ?? 14,
        elapsed,
        remainingTtl: 4.5 - elapsed,
      });
    } else if (ev.kind === 'mortar' || (ev.kind === 'ability' && ev.abilityId === 'mortar')) {
      if (elapsed >= 0.65) continue;
      active.push({
        kind: 'mortar',
        eventId: ev.eventId,
        ownerId: ev.ownerId,
        targetId: null,
        s: ev.s,
        lat: ev.lat,
        latVel: 0,
        elapsed,
        remainingTtl: 0.65 - elapsed,
      });
    } else if (ev.kind === 'harpoon' || (ev.kind === 'ability' && ev.abilityId === 'harpoon' && ev.targetId)) {
      if (elapsed >= 0.65 || !ev.targetId) continue;
      active.push({
        kind: 'harpoon',
        eventId: ev.eventId,
        ownerId: ev.ownerId,
        targetId: ev.targetId,
        s: ev.s,
        lat: ev.lat,
        latVel: 0,
        elapsed,
        remainingTtl: 0.65 - elapsed,
      });
    } else if (
      ev.kind === 'oil' ||
      ev.kind === 'ice' ||
      ev.kind === 'mine' ||
      ev.kind === 'caltrop' ||
      ev.kind === 'napalm'
    ) {
      const maxTtl = TRAP_TTLS[ev.kind];
      if (elapsed >= maxTtl || terminatedIds.has(ev.eventId)) continue;
      active.push({
        kind: ev.kind,
        eventId: ev.eventId,
        ownerId: ev.ownerId,
        targetId: null,
        s: ev.s,
        lat: ev.lat,
        latVel: 0,
        elapsed,
        remainingTtl: maxTtl - elapsed,
      });
    } else if (ev.kind === 'ability' && ev.abilityId === 'cryoNova') {
      const iceId = `${ev.eventId}-ice`;
      if (elapsed < 18 && !terminatedIds.has(iceId)) {
        active.push({
          kind: 'ice',
          eventId: iceId,
          ownerId: ev.ownerId,
          targetId: null,
          s: ev.s - 3.6,
          lat: ev.lat,
          latVel: 0,
          elapsed,
          remainingTtl: 18 - elapsed,
        });
      }
    }
  }
  return active;
}

export function resolveCinematicSubCamera(replayTime: number): Exclude<ReplayCameraMode, 'cinematic' | 'missile'> {
  const cycle: Array<Exclude<ReplayCameraMode, 'cinematic' | 'missile'>> = ['orbit', 'trackside', 'wheel', 'heli', 'chase'];
  const slot = Math.floor(Math.max(0, replayTime) / 4.8) % cycle.length;
  return cycle[slot];
}

/**
 * Extracts all homing missiles fired during a match with their launch/detonation windows and racer names.
 */
export function extractReplayMissiles(replay: ReplayData): ReplayMissileMeta[] {
  const nameById = new Map<string, string>();
  for (const r of replay.racersMeta) {
    nameById.set(r.id, r.name);
  }

  const endByEventId = new Map<string, { t: number; victimId: string | null }>();
  for (const ev of replay.events) {
    if (ev.action?.phase === 'miss') endByEventId.set(ev.action.id, { t: ev.t, victimId: null });
    if (ev.action?.phase === 'deflect' && ev.action.reference) endByEventId.set(ev.action.reference, { t: ev.t, victimId: null });
    if (ev.flight?.phase === 'intercept' && ev.flight.missileId) {
      endByEventId.set(ev.flight.missileId, { t: ev.t, victimId: null });
    }
    if (ev.kind === 'impact' && ev.impactKind === 'rocket' && ev.eventId && !ev.intermediate) {
      endByEventId.set(ev.eventId, { t: ev.t, victimId: ev.victimId ?? null });
    }
  }

  const missiles: ReplayMissileMeta[] = [];
  replay.events.forEach((ev, idx) => {
    if (ev.kind !== 'rocket') return;
    const eventId = ev.eventId ?? `legacy-rocket-${idx}`;
    const ownerId = ev.ownerId ?? '';
    const endInfo = endByEventId.get(eventId);
    const targetId = endInfo?.victimId ?? ev.targetId ?? null;
    missiles.push({
      eventId,
      ownerId,
      ownerName: nameById.get(ownerId) ?? 'Racer',
      targetId,
      targetName: targetId ? (nameById.get(targetId) ?? null) : null,
      launchT: ev.t,
      endT: endInfo ? endInfo.t : Math.min(replay.duration, ev.t + 18),
      s: ev.s,
      lat: ev.lat,
    });
  });
  return missiles;
}

export function saveReplayToStorage(replay: ReplayData): void {
  try {
    // Downsample gently if very large so localStorage quota is never exceeded
    let frames = replay.frames;
    if (frames.length > 720) {
      const step = Math.ceil(frames.length / 720);
      frames = frames.filter((_, i) => i % step === 0 || i === replay.frames.length - 1);
    }
    const payload: ReplayData = {
      ...replay,
      frames,
    };
    const json = JSON.stringify(payload);
    if (json.length < 1_800_000) {
      localStorage.setItem(REPLAY_STORAGE_KEY, json);
    }
  } catch {
    // Ignore storage quota or private browsing failures safely
  }
}

export function loadReplayFromStorage(): ReplayData | null {
  try {
    const raw = localStorage.getItem(REPLAY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReplayData;
    if (!parsed || !Array.isArray(parsed.frames) || parsed.frames.length < 2) return null;
    if (!Array.isArray(parsed.racersMeta) || parsed.racersMeta.length === 0) return null;
    if (parsed.mapId !== undefined && !isValidMapId(parsed.mapId)) return null;
    if (parsed.courseRevision !== undefined && parsed.courseRevision !== 1) return null;
    if (!Number.isInteger(parsed.edition)) parsed.edition = 0;
    parsed.gestures = Array.isArray(parsed.gestures) ? parsed.gestures.filter(isGestureEvent).slice(0, 256) : [];
    parsed.voices = Array.isArray(parsed.voices) ? parsed.voices.slice(0, REPLAY_MAX_VOICES) : [];
    return parsed;
  } catch {
    return null;
  }
}

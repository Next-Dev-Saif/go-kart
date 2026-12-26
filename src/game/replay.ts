import type { KartCustomization, WeaponId } from './catalog';
import type { MapId } from './maps';
import type { RacerEntity } from './physics';

export type ReplayCameraMode = 'cinematic' | 'chase' | 'orbit' | 'trackside' | 'heli' | 'wheel';

export const REPLAY_CAMERAS: ReadonlyArray<{ id: ReplayCameraMode; label: string; key: string }> = [
  { id: 'cinematic', label: 'Auto Director', key: '1' },
  { id: 'orbit', label: 'Hero Orbit', key: '2' },
  { id: 'trackside', label: 'Trackside TV', key: '3' },
  { id: 'heli', label: 'Heli Cam', key: '4' },
  { id: 'wheel', label: 'Low Wheel', key: '5' },
  { id: 'chase', label: 'Chase 3D', key: '6' },
];

export const REPLAY_STORAGE_KEY = 'apex-ridge-last-replay-v1';
export const REPLAY_SAMPLE_INTERVAL = 1 / 12; // 12 Hz keyframes (~smooth with interpolation)
export const REPLAY_MAX_FRAMES = 2400; // ~3.3 minutes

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
  driftIntensity: number;
  spinTimer: number;
  flipTimer: number;
  flipDuration: number;
  boostTimer: number;
  overdriveTimer: number;
  shieldTimer: number;
  phaseTimer: number;
  empFlashTimer: number;
  heldWeapon: WeaponId | null;
  distanceTraveled: number;
  rank: number;
}

export interface ReplayFrame {
  t: number;
  racers: ReplayRacerFrame[];
}

export interface ReplayEvent {
  t: number;
  kind: 'boost' | 'ability' | 'rocket' | 'hit' | 'shock' | 'oil' | 'ice' | 'mine';
  s: number;
  lat: number;
  color: number;
}

export interface ReplayData {
  recordedAt: number;
  duration: number;
  mapId?: MapId;
  racersMeta: ReplayRacerMeta[];
  frames: ReplayFrame[];
  events: ReplayEvent[];
}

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
    driftIntensity: round(r.driftIntensity, 100),
    spinTimer: round(r.spinTimer, 100),
    flipTimer: round(r.flipTimer, 100),
    flipDuration: round(r.flipDuration, 100),
    boostTimer: round(r.boostTimer, 100),
    overdriveTimer: round(r.overdriveTimer, 100),
    shieldTimer: round(r.shieldTimer, 100),
    phaseTimer: round(r.phaseTimer, 100),
    empFlashTimer: round(r.empFlashTimer, 100),
    heldWeapon: r.heldWeapon,
    distanceTraveled: round(r.distanceTraveled, 100),
    rank: r.rank,
  };
}

export class ReplayRecorder {
  private racersMeta: ReplayRacerMeta[] = [];
  private frames: ReplayFrame[] = [];
  private events: ReplayEvent[] = [];
  private lastSampleT = -1;
  private active = false;
  private mapId: MapId = 'pinecrest';

  public start(racers: RacerEntity[], mapId: MapId = 'pinecrest'): void {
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
    if (this.events.length > 400) return;
    this.events.push({
      ...ev,
      t: round(ev.t, 1000),
      s: round(ev.s, 100),
      lat: round(ev.lat, 100),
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
      racersMeta: this.racersMeta,
      frames: this.frames,
      events: this.events,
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
      spinTimer: isNewSpin ? (u < 0.5 ? a.spinTimer : b.spinTimer) : lerp(a.spinTimer, b.spinTimer, u),
      flipTimer: isNewFlip ? (u < 0.5 ? a.flipTimer : b.flipTimer) : lerp(a.flipTimer, b.flipTimer, u),
      flipDuration: b.flipDuration || a.flipDuration || 0.9,
      boostTimer: lerp(a.boostTimer, b.boostTimer, u),
      overdriveTimer: lerp(a.overdriveTimer, b.overdriveTimer, u),
      shieldTimer: lerp(a.shieldTimer, b.shieldTimer, u),
      phaseTimer: lerp(a.phaseTimer, b.phaseTimer, u),
      empFlashTimer: lerp(a.empFlashTimer, b.empFlashTimer, u),
      heldWeapon: u < 0.5 ? a.heldWeapon : b.heldWeapon,
      distanceTraveled: lerp(a.distanceTraveled, b.distanceTraveled, u),
      rank: u < 0.5 ? a.rank : b.rank,
    };
  });
}

export function resolveCinematicSubCamera(replayTime: number): Exclude<ReplayCameraMode, 'cinematic'> {
  const cycle: Array<Exclude<ReplayCameraMode, 'cinematic'>> = ['orbit', 'trackside', 'wheel', 'heli', 'chase'];
  const slot = Math.floor(Math.max(0, replayTime) / 4.8) % cycle.length;
  return cycle[slot];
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
    return parsed;
  } catch {
    return null;
  }
}

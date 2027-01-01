// Zero-dependency procedural Web Audio synthesizer for multi-layer racing kart engine,
// gear shifts, turbo whine, screeching rockets, unique weapon audio, abilities, and impacts.
import type { AbilityId, WeaponId } from './catalog';
import type { ImpactKind as CrashImpactKind } from './crash';
import { computeMissileWarningGain, computeSpatialCue, type SpatialVec3 } from './spatialAudio';
import type { VoiceCallout } from './voices';

export type ImpactKind = CrashImpactKind | 'wall';

/** Optional 3D spatialization overrides (used by wide replay cameras). */
export interface SpatialAudioOptions {
  maxDistance?: number;
  minGain?: number;
}

interface ActiveMissileAudio {
  screechOsc: OscillatorNode;
  whineOsc: OscillatorNode;
  lfoOsc: OscillatorNode;
  lfoGain: GainNode;
  roarSrc: AudioBufferSourceNode;
  roarFilter: BiquadFilterNode;
  airFilter: BiquadFilterNode;
  gain: GainNode;
  panner: PannerNode;
  prevDist: number;
  prevTime: number;
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;

  // Multi-layer engine nodes
  private engineMainOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineRaspOsc: OscillatorNode | null = null;
  private engineWhineOsc: OscillatorNode | null = null;
  private engineNoiseSrc: AudioBufferSourceNode | null = null;
  private engineLowFilter: BiquadFilterNode | null = null;
  private engineRaspFilter: BiquadFilterNode | null = null;
  private engineNoiseFilter: BiquadFilterNode | null = null;
  private engineMainGain: GainNode | null = null;
  private engineRaspGain: GainNode | null = null;
  private engineWhineGain: GainNode | null = null;
  private engineNoiseGain: GainNode | null = null;
  private engineMasterGain: GainNode | null = null;

  // 3D spatial listener state & nearest-rival spatial engine nodes
  private listenerPos: SpatialVec3 = { x: 0, y: 0, z: 0 };
  private listenerForward: SpatialVec3 = { x: 0, y: 0, z: -1 };
  private listenerUp: SpatialVec3 = { x: 0, y: 1, z: 0 };
  private rivalOsc: OscillatorNode | null = null;
  private rivalFilter: BiquadFilterNode | null = null;
  private rivalGain: GainNode | null = null;
  private rivalPanner: PannerNode | null = null;

  private lastGear = 1;
  private lastSpeedRatio = 0;
  private popCooldown = 0;
  private muted = false;
  private unlocked = false;
  private voicesEnabled = true;
  private bgmEnabled = true;
  private bgmDesiredActive = false;
  private bgmBuffer: AudioBuffer | null = null;
  private bgmLoadPromise: Promise<AudioBuffer | null> | null = null;
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private memeManifestLoaded = false;
  private memeClipMap: Record<string, string[]> = {};
  private memeBufferCache = new Map<string, AudioBuffer | null>();
  private missileAudio = new Map<string, ActiveMissileAudio>();

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopVoices();
      this.stopAllMissileScreeches();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public isVoicesEnabled(): boolean {
    return this.voicesEnabled;
  }

  public setVoicesEnabled(enabled: boolean): void {
    this.voicesEnabled = enabled;
    if (!enabled) {
      this.stopVoices();
    }
  }

  public stopVoices(): void {
    // Active clip nodes finish naturally or mute immediately via masterGain.
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.stopBgmNode();
    } else if (this.bgmDesiredActive) {
      void this.ensureBgmPlaying();
    }
  }

  /** Starts or stops seamless looping race BGM cleanly with smooth gain fade. */
  public setRaceBgmActive(active: boolean): void {
    this.bgmDesiredActive = active;
    if (active && this.bgmEnabled) {
      void this.ensureBgmPlaying();
    } else {
      this.stopBgmNode();
    }
  }

  private async loadBgmBuffer(): Promise<AudioBuffer | null> {
    if (this.bgmBuffer) return this.bgmBuffer;
    if (this.bgmLoadPromise) return this.bgmLoadPromise;
    if (!this.ctx || typeof fetch === 'undefined') return null;

    this.bgmLoadPromise = (async () => {
      try {
        const res = await fetch('/audio/bgm/race_theme.mp3');
        if (!res.ok || !this.ctx) return null;
        const raw = await res.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(raw);
        this.bgmBuffer = decoded;
        return decoded;
      } catch {
        return null;
      }
    })();

    return this.bgmLoadPromise;
  }

  private async ensureBgmPlaying(): Promise<void> {
    if (!this.ctx || !this.masterGain || !this.bgmEnabled || !this.bgmDesiredActive) return;
    if (this.bgmSource && this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.2);
      return;
    }

    const buffer = await this.loadBgmBuffer();
    if (!buffer || !this.ctx || !this.masterGain || !this.bgmEnabled || !this.bgmDesiredActive) {
      return;
    }
    if (this.bgmSource) return;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.setTargetAtTime(0.24, this.ctx.currentTime, 0.25);
    gain.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start();

    this.bgmGain = gain;
    this.bgmSource = src;
  }

  private stopBgmNode(): void {
    const src = this.bgmSource;
    const gain = this.bgmGain;
    this.bgmSource = null;
    this.bgmGain = null;
    if (!src) return;
    try {
      if (this.ctx && gain) {
        const stopAt = this.ctx.currentTime + 0.22;
        gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
        src.stop(stopAt);
      } else {
        src.stop();
      }
    } catch {
      // ignore stop errors on already-ended nodes
    }
  }

  private async loadMemeManifest(): Promise<void> {
    if (this.memeManifestLoaded || typeof fetch === 'undefined') return;
    this.memeManifestLoaded = true;
    try {
      const res = await fetch('/audio/memes/manifest.json');
      if (!res.ok) return;
      const data = (await res.json()) as { clips?: Record<string, string[]> };
      if (data?.clips && typeof data.clips === 'object') {
        this.memeClipMap = data.clips;
      }
    } catch {
      // Optional local meme audio manifest unavailable; procedural + Web Speech voices remain active
    }
  }

  /** Syncs the Web Audio 3D listener pose to the active Three.js camera. */
  public updateListener(pos: SpatialVec3, forward: SpatialVec3, up: SpatialVec3): void {
    this.listenerPos = { x: pos.x, y: pos.y, z: pos.z };
    this.listenerForward = { x: forward.x, y: forward.y, z: forward.z };
    this.listenerUp = { x: up.x, y: up.y, z: up.z };
    if (!this.ctx) return;

    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if ('positionX' in l && l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.015);
      l.positionY.setTargetAtTime(pos.y, t, 0.015);
      l.positionZ.setTargetAtTime(pos.z, t, 0.015);
      l.forwardX.setTargetAtTime(forward.x, t, 0.015);
      l.forwardY.setTargetAtTime(forward.y, t, 0.015);
      l.forwardZ.setTargetAtTime(forward.z, t, 0.015);
      l.upX.setTargetAtTime(up.x, t, 0.015);
      l.upY.setTargetAtTime(up.y, t, 0.015);
      l.upZ.setTargetAtTime(up.z, t, 0.015);
    } else {
      const legacy = l as AudioListener & {
        setPosition?: (x: number, y: number, z: number) => void;
        setOrientation?: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
      };
      legacy.setPosition?.(pos.x, pos.y, pos.z);
      legacy.setOrientation?.(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  /** Creates a 3D HRTF PannerNode (+ air-absorption filter for distant/rival audio). */
  private createSpatialOutput(
    worldPos?: SpatialVec3,
    maxDistance = 95,
    isRivalVoice = false,
    minGain = 0,
    disablePannerRolloff = false,
  ): { target: AudioNode; gainScale: number } | null {
    if (!this.ctx || !this.masterGain) return null;
    if (!worldPos) {
      return { target: this.masterGain, gainScale: 1 };
    }

    const cue = computeSpatialCue(
      this.listenerPos,
      this.listenerForward,
      this.listenerUp,
      worldPos,
      maxDistance,
    );
    if (!cue.audible && minGain <= 0) return null;
    const gainScale = Math.max(minGain, cue.gain);

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 6;
    panner.maxDistance = disablePannerRolloff ? Math.max(maxDistance, 600) : maxDistance;
    panner.rolloffFactor = disablePannerRolloff ? 0 : 1.15;
    if ('positionX' in panner && panner.positionX) {
      panner.positionX.value = worldPos.x;
      panner.positionY.value = worldPos.y;
      panner.positionZ.value = worldPos.z;
    } else {
      (panner as PannerNode & { setPosition?: (x: number, y: number, z: number) => void }).setPosition?.(
        worldPos.x,
        worldPos.y,
        worldPos.z,
      );
    }
    panner.connect(this.masterGain);

    // Apply helmet/external-air lowpass on rival voices & distant SFX so rivals never sound like player's own dry voice
    if (isRivalVoice || cue.distance > 12) {
      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = isRivalVoice ? Math.min(4400, cue.lowpassHz) : cue.lowpassHz;
      airFilter.Q.value = 0.7;
      airFilter.connect(panner);
      return { target: airFilter, gainScale };
    }

    return { target: panner, gainScale };
  }

  private async playMemeClip(
    filename: string,
    playbackRate = 1,
    worldPos?: SpatialVec3,
    isRivalVoice = false,
    spatialOpts?: SpatialAudioOptions,
  ): Promise<boolean> {
    if (!this.ctx || !this.masterGain || this.muted) return false;
    try {
      let buffer = this.memeBufferCache.get(filename);
      if (buffer === undefined) {
        const res = await fetch(`/audio/memes/${filename}`);
        if (!res.ok) {
          this.memeBufferCache.set(filename, null);
          return false;
        }
        const raw = await res.arrayBuffer();
        buffer = await this.ctx.decodeAudioData(raw);
        this.memeBufferCache.set(filename, buffer);
      }
      if (!buffer || this.muted || !this.ctx || !this.masterGain) return false;
      const out = this.createSpatialOutput(
        worldPos,
        spatialOpts?.maxDistance ?? 90,
        isRivalVoice,
        spatialOpts?.minGain ?? 0,
      );
      if (!out) return true; // Rival out of earshot — silently skip without triggering 2D fallback
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = playbackRate;
      const gain = this.ctx.createGain();
      gain.gain.value = (isRivalVoice ? 0.68 : 0.76) * out.gainScale;
      src.connect(gain);
      gain.connect(out.target);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  private playVocalFormant(
    callout: VoiceCallout,
    worldPos?: SpatialVec3,
    spatialOpts?: SpatialAudioOptions,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 90,
      !callout.isPlayer,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    const now = this.ctx.currentTime;
    const base = callout.profile.synthBaseHz;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type =
      callout.profile.synthStyle === 'gruff' || callout.profile.synthStyle === 'boomy'
        ? 'sawtooth'
        : callout.profile.synthStyle === 'electric'
          ? 'square'
          : 'triangle';

    filter.type = 'bandpass';
    filter.Q.value = 3.2;

    if (callout.category === 'hit') {
      // Comedic downward groan / yelp
      osc.frequency.setValueAtTime(base * 1.25, now);
      osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.24);
      filter.frequency.setValueAtTime(base * 3.1, now);
      filter.frequency.exponentialRampToValueAtTime(base * 1.6, now + 0.24);
    } else if (callout.category === 'boost' || callout.category === 'finish') {
      // Energetic upward exclamation ("Oh yeah!")
      osc.frequency.setValueAtTime(base * 0.9, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.55, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.26);
      filter.frequency.setValueAtTime(base * 2.4, now);
      filter.frequency.exponentialRampToValueAtTime(base * 4.2, now + 0.22);
    } else {
      // Snappy two-syllable taunt ("Take that!")
      osc.frequency.setValueAtTime(base * 1.08, now);
      osc.frequency.setValueAtTime(base * 1.32, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(base * 1.0, now + 0.22);
      filter.frequency.setValueAtTime(base * 3.0, now);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075 * out.gainScale, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out.target);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playVoiceCallout(
    callout: VoiceCallout,
    worldPos?: SpatialVec3,
    spatialOpts?: SpatialAudioOptions,
  ): void {
    if (this.muted || !this.voicesEnabled) return;
    const isRival = !callout.isPlayer;

    // 1. Check optional custom override clips in /audio/memes/manifest.json
    for (const key of callout.clipKeys) {
      const files = this.memeClipMap[key];
      if (Array.isArray(files) && files.length > 0) {
        const chosen = files[Math.floor(Math.random() * files.length)];
        if (chosen) {
          const rate = key === callout.category ? callout.profile.playbackRate : 1;
          void this.playMemeClip(chosen, rate, worldPos, isRival, spatialOpts).then((played) => {
            if (!played) this.playVocalFormant(callout, worldPos, spatialOpts);
          });
          return;
        }
      }
    }

    // 2. Play paired CC0 recorded voice clip positioned in 3D space
    if (callout.clip) {
      void this.playMemeClip(
        callout.clip,
        callout.profile.playbackRate,
        worldPos,
        isRival,
        spatialOpts,
      ).then((played) => {
        if (!played) {
          this.playVocalFormant(callout, worldPos, spatialOpts);
        }
      });
      return;
    }

    // 3. Procedural vocal formant fallback
    this.playVocalFormant(callout, worldPos, spatialOpts);
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.unlocked = true;

      // Soft master limiter/gain bus
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.12;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.masterGain = master;

      // Build reusable 2s white-noise buffer for roars, screeches, steam, explosions, exhaust pops
      const sampleRate = ctx.sampleRate;
      const buf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // --- Multi-layer Racing Kart Engine Synth ---
      const engMaster = ctx.createGain();
      engMaster.gain.value = 0;
      engMaster.connect(master);

      // Layer 1: Primary combustion sawtooth + sub-bass triangle
      const mainOsc = ctx.createOscillator();
      mainOsc.type = 'sawtooth';
      mainOsc.frequency.value = 68;

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.value = 34;

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowpass';
      lowFilter.frequency.value = 280;
      lowFilter.Q.value = 2.6;

      const mainGain = ctx.createGain();
      mainGain.gain.value = 0.42;

      mainOsc.connect(lowFilter);
      subOsc.connect(lowFilter);
      lowFilter.connect(mainGain);
      mainGain.connect(engMaster);

      // Layer 2: Detuned high-RPM cylinder rasp (gives realistic motorsport growl)
      const raspOsc = ctx.createOscillator();
      raspOsc.type = 'square';
      raspOsc.frequency.value = 104;
      raspOsc.detune.value = 9;

      const raspFilter = ctx.createBiquadFilter();
      raspFilter.type = 'bandpass';
      raspFilter.frequency.value = 460;
      raspFilter.Q.value = 2.1;

      const raspGain = ctx.createGain();
      raspGain.gain.value = 0.14;

      raspOsc.connect(raspFilter);
      raspFilter.connect(raspGain);
      raspGain.connect(engMaster);

      // Layer 3: Turbo/supercharger turbine whine
      const whineOsc = ctx.createOscillator();
      whineOsc.type = 'sine';
      whineOsc.frequency.value = 280;

      const whineGain = ctx.createGain();
      whineGain.gain.value = 0;

      whineOsc.connect(whineGain);
      whineGain.connect(engMaster);

      // Layer 4: Exhaust airflow / road wind hiss
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = buf;
      noiseSrc.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 620;
      noiseFilter.Q.value = 0.9;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.04;

      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(engMaster);

      mainOsc.start();
      subOsc.start();
      raspOsc.start();
      whineOsc.start();
      noiseSrc.start();

      this.engineMainOsc = mainOsc;
      this.engineSubOsc = subOsc;
      this.engineRaspOsc = raspOsc;
      this.engineWhineOsc = whineOsc;
      this.engineNoiseSrc = noiseSrc;
      this.engineLowFilter = lowFilter;
      this.engineRaspFilter = raspFilter;
      this.engineNoiseFilter = noiseFilter;
      this.engineMainGain = mainGain;
      this.engineRaspGain = raspGain;
      this.engineWhineGain = whineGain;
      this.engineNoiseGain = noiseGain;
      this.engineMasterGain = engMaster;

      // 3D Spatialized Nearest-Rival Engine Layer
      const rOsc = ctx.createOscillator();
      rOsc.type = 'sawtooth';
      rOsc.frequency.value = 82;
      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'lowpass';
      rFilter.frequency.value = 340;
      rFilter.Q.value = 2.0;
      const rGain = ctx.createGain();
      rGain.gain.value = 0;
      const rPanner = ctx.createPanner();
      rPanner.panningModel = 'HRTF';
      rPanner.distanceModel = 'inverse';
      rPanner.refDistance = 5;
      rPanner.maxDistance = 42;
      rPanner.rolloffFactor = 1.4;
      rOsc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(rPanner);
      rPanner.connect(master);
      rOsc.start();

      this.rivalOsc = rOsc;
      this.rivalFilter = rFilter;
      this.rivalGain = rGain;
      this.rivalPanner = rPanner;
      void this.loadMemeManifest();
    } catch {
      // ignore audio init restrictions
    }
  }

  private playNoise(
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    Q: number,
    duration: number,
    volume: number,
    delay = 0,
    target?: AudioNode,
  ): void {
    if (this.muted || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    filter.Q.value = Q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.025, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(target ?? this.masterGain);

    src.start(now, Math.random() * 0.7);
    src.stop(now + duration + 0.04);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    target?: AudioNode,
  ): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(target ?? this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  private playExhaustPop(volume = 0.09, delay = 0, target?: AudioNode): void {
    this.playNoise('bandpass', 580, 140, 1.4, 0.085, volume, delay, target);
    this.playTone(135, 48, 0.07, 'triangle', volume * 0.85, delay, target);
  }

  public updateEngine(speedRatio: number, boosting: boolean, active: boolean, braking = false): void {
    if (
      !this.ctx ||
      !this.engineMainOsc ||
      !this.engineSubOsc ||
      !this.engineRaspOsc ||
      !this.engineWhineOsc ||
      !this.engineLowFilter ||
      !this.engineRaspFilter ||
      !this.engineNoiseFilter ||
      !this.engineMainGain ||
      !this.engineRaspGain ||
      !this.engineWhineGain ||
      !this.engineNoiseGain ||
      !this.engineMasterGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineMasterGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1.25, speedRatio));
    // Simulated 4-speed racing gearbox for authentic RPM climb & upshift bark
    const gear =
      clamped < 0.26 ? 1 : clamped < 0.52 ? 2 : clamped < 0.77 ? 3 : 4;
    const gearMins = [0, 0, 0.22, 0.48, 0.73];
    const gearMaxs = [0, 0.3, 0.56, 0.81, 1.25];
    const gMin = gearMins[gear];
    const gMax = gearMaxs[gear];
    const rpmInGear = Math.max(0.12, Math.min(1.05, (clamped - gMin) / (gMax - gMin)));

    if (gear > this.lastGear && clamped > 0.25) {
      this.playExhaustPop(0.08);
    }
    this.popCooldown = Math.max(0, this.popCooldown - 0.016);
    if (braking && this.lastSpeedRatio - clamped > 0.008 && this.popCooldown <= 0 && clamped > 0.3) {
      this.playExhaustPop(0.06);
      this.popCooldown = 0.22;
    }
    this.lastGear = gear;
    this.lastSpeedRatio = clamped;

    const baseFreq =
      52 + rpmInGear * (86 + gear * 14) + clamped * 28 + (boosting ? 38 : 0);
    const raspFreq = baseFreq * 1.5;
    const whineFreq = 460 + rpmInGear * 920 + clamped * 540 + (boosting ? 720 : 0);

    this.engineMainOsc.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);
    this.engineRaspOsc.frequency.setTargetAtTime(raspFreq, now, 0.045);
    this.engineWhineOsc.frequency.setTargetAtTime(whineFreq, now, 0.06);

    this.engineLowFilter.frequency.setTargetAtTime(
      240 + rpmInGear * 680 + clamped * 320 + (boosting ? 600 : 0),
      now,
      0.05,
    );
    this.engineRaspFilter.frequency.setTargetAtTime(
      360 + rpmInGear * 940 + (boosting ? 420 : 0),
      now,
      0.05,
    );
    this.engineNoiseFilter.frequency.setTargetAtTime(
      420 + clamped * 1250 + (boosting ? 900 : 0),
      now,
      0.06,
    );

    const loadVol = 0.05 + clamped * 0.045 + (boosting ? 0.025 : 0);
    this.engineMasterGain.gain.setTargetAtTime(loadVol, now, 0.07);
    this.engineMainGain.gain.setTargetAtTime(braking ? 0.32 : 0.44, now, 0.05);
    this.engineRaspGain.gain.setTargetAtTime(
      0.08 + rpmInGear * 0.14 + (boosting ? 0.09 : 0),
      now,
      0.05,
    );
    this.engineWhineGain.gain.setTargetAtTime(
      boosting ? 0.065 : Math.max(0, (clamped - 0.45) * 0.04),
      now,
      0.08,
    );
    this.engineNoiseGain.gain.setTargetAtTime(
      0.04 + clamped * 0.08 + (boosting ? 0.09 : 0),
      now,
      0.06,
    );
  }

  /** Positions and attenuates the nearest rival kart's 3D engine buzz around the player. */
  public updateRivalEngine(
    speedRatio: number,
    boosting: boolean,
    active: boolean,
    worldPos?: SpatialVec3,
  ): void {
    if (!this.ctx || !this.rivalOsc || !this.rivalFilter || !this.rivalGain || !this.rivalPanner) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !active || !worldPos) {
      this.rivalGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const cue = computeSpatialCue(this.listenerPos, this.listenerForward, this.listenerUp, worldPos, 42);
    if (!cue.audible) {
      this.rivalGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    if ('positionX' in this.rivalPanner && this.rivalPanner.positionX) {
      this.rivalPanner.positionX.setTargetAtTime(worldPos.x, now, 0.03);
      this.rivalPanner.positionY.setTargetAtTime(worldPos.y, now, 0.03);
      this.rivalPanner.positionZ.setTargetAtTime(worldPos.z, now, 0.03);
    }
    const clamped = Math.max(0.1, Math.min(1.2, speedRatio));
    this.rivalOsc.frequency.setTargetAtTime(64 + clamped * 96 + (boosting ? 32 : 0), now, 0.06);
    this.rivalFilter.frequency.setTargetAtTime(Math.min(1100, cue.lowpassHz * 0.25) + clamped * 320, now, 0.06);
    this.rivalGain.gain.setTargetAtTime((0.035 + clamped * 0.035) * cue.gain, now, 0.08);
  }

  public playPickup(worldPos?: SpatialVec3, spatialOpts?: SpatialAudioOptions): void {
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 85,
      false,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    const t = out.target;
    const g = out.gainScale;
    this.playTone(523.25, 783.99, 0.11, 'triangle', 0.14 * g, 0, t);
    this.playTone(783.99, 1046.5, 0.14, 'triangle', 0.12 * g, 0.065, t);
    this.playTone(1046.5, 1567.98, 0.2, 'sine', 0.09 * g, 0.12, t);
    this.playNoise('highpass', 2800, 5200, 1.8, 0.12, 0.045 * g, 0.06, t);
  }

  public playBoost(worldPos?: SpatialVec3, spatialOpts?: SpatialAudioOptions): void {
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 85,
      false,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    const t = out.target;
    const g = out.gainScale;
    this.playTone(95, 58, 0.28, 'sawtooth', 0.14 * g, 0, t);
    this.playTone(210, 1180, 0.42, 'sine', 0.08 * g, 0.02, t);
    this.playTone(160, 620, 0.44, 'sawtooth', 0.09 * g, 0.02, t);
    this.playNoise('bandpass', 480, 2900, 1.1, 0.56, 0.16 * g, 0, t);
    this.playExhaustPop(0.11 * g, 0.04, t);
  }

  // Distinct, layered screeching missile launch sound + 7 other unique weapon sounds
  public playWeaponFire(
    kind: WeaponId | 'interceptor' | 'skipDisc',
    worldPos?: SpatialVec3,
    spatialOpts?: SpatialAudioOptions,
  ): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const isRocket = kind === 'rocket';
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? (isRocket ? 280 : 95),
      false,
      spatialOpts?.minGain ?? 0,
      isRocket,
    );
    if (!out) return;
    const t = out.target;
    const g = out.gainScale;
    const now = this.ctx.currentTime;

    switch (kind) {
      case 'rocket': {
        this.playTone(160, 46, 0.22, 'sawtooth', 0.18 * g, 0, t);
        this.playNoise('bandpass', 320, 1950, 0.85, 0.72, 0.24 * g, 0, t);
        this.playNoise('highpass', 2400, 4800, 0.9, 0.58, 0.09 * g, 0.03, t);

        const screech = this.ctx.createOscillator();
        const mod = this.ctx.createOscillator();
        const modGain = this.ctx.createGain();
        const scFilter = this.ctx.createBiquadFilter();
        const scGain = this.ctx.createGain();

        screech.type = 'sawtooth';
        screech.frequency.setValueAtTime(1180, now);
        screech.frequency.exponentialRampToValueAtTime(2680, now + 0.18);
        screech.frequency.exponentialRampToValueAtTime(1420, now + 0.65);

        mod.type = 'sine';
        mod.frequency.setValueAtTime(28, now);
        mod.frequency.linearRampToValueAtTime(42, now + 0.22);
        mod.frequency.linearRampToValueAtTime(22, now + 0.65);
        modGain.gain.setValueAtTime(65, now);
        modGain.gain.exponentialRampToValueAtTime(22, now + 0.65);

        scFilter.type = 'bandpass';
        scFilter.frequency.setValueAtTime(1500, now);
        scFilter.frequency.exponentialRampToValueAtTime(3000, now + 0.18);
        scFilter.frequency.exponentialRampToValueAtTime(1650, now + 0.65);
        scFilter.Q.value = 3.6;

        scGain.gain.setValueAtTime(0.0001, now);
        scGain.gain.linearRampToValueAtTime(0.16 * g, now + 0.035);
        scGain.gain.setValueAtTime(0.14 * g, now + 0.2);
        scGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);

        mod.connect(modGain);
        modGain.connect(screech.frequency);
        screech.connect(scFilter);
        scFilter.connect(scGain);
        scGain.connect(t);

        screech.start(now);
        mod.start(now);
        screech.stop(now + 0.72);
        mod.stop(now + 0.72);

        this.playTone(1760, 2950, 0.22, 'sine', 0.08 * g, 0.01, t);
        this.playTone(2950, 1480, 0.45, 'sine', 0.06 * g, 0.22, t);
        break;
      }

      case 'oil': {
        this.playTone(240, 72, 0.16, 'triangle', 0.15 * g, 0, t);
        this.playTone(175, 58, 0.18, 'sine', 0.13 * g, 0.07, t);
        this.playTone(290, 95, 0.14, 'triangle', 0.09 * g, 0.14, t);
        this.playNoise('bandpass', 420, 180, 2.2, 0.26, 0.14 * g, 0, t);
        break;
      }

      case 'interceptor': {
        // Rotor spin-up followed by a short acquisition chirp.
        this.playNoise('bandpass', 180, 930, 2.1, .44, .11 * g, 0, t);
        this.playTone(95, 290, .39, 'triangle', .12 * g, 0, t);
        this.playTone(1120, 1750, .09, 'sine', .07 * g, .24, t);
        break;
      }

      case 'skipDisc': {
        this.playNoise('highpass', 5400, 1350, 1.3, .28, .12 * g, 0, t);
        this.playTone(1540, 410, .31, 'triangle', .11 * g, .02, t);
        break;
      }

      case 'shock': {
        this.playTone(1950, 140, 0.42, 'sawtooth', 0.12 * g, 0, t);
        this.playTone(1480, 95, 0.36, 'square', 0.075 * g, 0.02, t);
        this.playNoise('highpass', 1800, 650, 2.6, 0.38, 0.15 * g, 0, t);
        this.playTone(90, 38, 0.32, 'triangle', 0.16 * g, 0, t);
        break;
      }

      case 'turbo': {
        this.playNoise('highpass', 3200, 6200, 1.5, 0.24, 0.13 * g, 0, t);
        this.playBoost(worldPos, spatialOpts);
        break;
      }

      case 'ice': {
        this.playNoise('highpass', 3600, 7400, 1.1, 0.48, 0.14 * g, 0, t);
        this.playTone(2093, 3136, 0.18, 'sine', 0.09 * g, 0, t);
        this.playTone(2637, 1760, 0.24, 'triangle', 0.085 * g, 0.045, t);
        this.playTone(3520, 2349, 0.32, 'sine', 0.065 * g, 0.09, t);
        this.playTone(1397, 880, 0.22, 'triangle', 0.075 * g, 0.14, t);
        break;
      }

      case 'mine': {
        this.playNoise('bandpass', 720, 280, 1.8, 0.12, 0.14 * g, 0, t);
        this.playTone(145, 55, 0.12, 'triangle', 0.14 * g, 0, t);
        this.playTone(880, 880, 0.06, 'square', 0.07 * g, 0.08, t);
        this.playTone(1174.66, 1174.66, 0.06, 'square', 0.075 * g, 0.18, t);
        this.playTone(1567.98, 1567.98, 0.11, 'square', 0.085 * g, 0.28, t);
        break;
      }

      case 'sonic': {
        this.playTone(146.83, 138, 0.56, 'sawtooth', 0.12 * g, 0, t);
        this.playTone(220, 206, 0.56, 'sawtooth', 0.11 * g, 0, t);
        this.playTone(293.66, 275, 0.56, 'sawtooth', 0.09 * g, 0, t);
        this.playTone(110, 38, 0.45, 'triangle', 0.18 * g, 0, t);
        this.playNoise('lowpass', 2400, 320, 0.9, 0.48, 0.18 * g, 0, t);
        break;
      }

      case 'repair': {
        this.playNoise('bandpass', 1800, 900, 2.5, 0.07, 0.1 * g, 0, t);
        this.playTone(523.25, 523.25, 0.24, 'triangle', 0.11 * g, 0.04, t);
        this.playTone(659.25, 659.25, 0.26, 'triangle', 0.11 * g, 0.11, t);
        this.playTone(783.99, 783.99, 0.3, 'triangle', 0.12 * g, 0.18, t);
        this.playTone(1046.5, 1046.5, 0.42, 'sine', 0.11 * g, 0.25, t);
        break;
      }
    }
  }

  public playAbility(
    kind: AbilityId,
    worldPos?: SpatialVec3,
    spatialOpts?: SpatialAudioOptions,
  ): void {
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 90,
      false,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    const t = out.target;
    const g = out.gainScale;
    switch (kind) {
      case 'gatling':
        for (let b = 0; b < 14; b++) {
          this.playNoise('bandpass', 1800, 620, 1.4, 0.06, 0.16 * g, b * .16, t);
          this.playTone(220, 75, 0.06, 'sawtooth', 0.14 * g, b * .16, t);
        }
        break;
      case 'ramPlow':
        this.playTone(88, 176, 0.36, 'sawtooth', 0.18 * g, 0, t);
        this.playNoise('bandpass', 1100, 320, 1.1, 0.34, 0.18 * g, 0, t);
        break;
      case 'sawblade':
        this.playTone(540, 1480, 0.34, 'sawtooth', 0.14 * g, 0, t);
        this.playNoise('highpass', 2400, 5600, 1.6, 0.38, 0.14 * g, 0, t);
        break;
      case 'cloakSpike':
        this.playTone(1180, 290, 0.34, 'sine', 0.11 * g, 0, t);
        this.playNoise('highpass', 3200, 6400, 1.8, 0.28, 0.12 * g, 0.04, t);
        break;
      case 'harpoon':
        this.playTone(220, 960, 0.28, 'triangle', 0.14 * g, 0, t);
        this.playTone(680, 240, 0.22, 'sawtooth', 0.1 * g, 0.12, t);
        this.playNoise('bandpass', 1600, 420, 2.0, 0.28, 0.12 * g, 0, t);
        break;
      case 'napalm':
        this.playExhaustPop(0.18 * g, 0, t);
        this.playTone(92, 240, 0.5, 'sawtooth', 0.14 * g, 0, t);
        this.playNoise('lowpass', 2400, 280, 0.8, 0.62, 0.22 * g, 0, t);
        break;
      case 'mortar':
        this.playTone(185, 58, 0.26, 'triangle', 0.18 * g, 0, t);
        this.playNoise('lowpass', 1200, 180, 1.0, 0.32, 0.18 * g, 0, t);
        break;
      case 'cryoNova':
        this.playTone(1760, 420, 0.42, 'sine', 0.12 * g, 0, t);
        this.playNoise('highpass', 3200, 7200, 1.4, 0.42, 0.14 * g, 0, t);
        break;
    }
  }

  public playImpact(
    kind: ImpactKind,
    worldPos?: SpatialVec3,
    spatialOpts?: SpatialAudioOptions,
  ): void {
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 105,
      false,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    const t = out.target;
    const g = out.gainScale;
    switch (kind) {
      case 'rocket':
      case 'mine':
      case 'mortar':
      case 'napalm':
        this.playTone(125, 28, 0.56, 'sawtooth', 0.22 * g, 0, t);
        this.playTone(84, 24, 0.64, 'triangle', 0.2 * g, 0.02, t);
        this.playNoise('lowpass', 2800, 120, 0.7, 0.68, 0.28 * g, 0, t);
        this.playNoise('bandpass', 1400, 340, 1.2, 0.42, 0.14 * g, 0.05, t);
        break;
      case 'ice':
      case 'blackIce':
      case 'iceBoulder':
      case 'cryoNova':
        this.playNoise('highpass', 3200, 6500, 1.2, 0.34, 0.18 * g, 0, t);
        this.playTone(2400, 920, 0.2, 'triangle', 0.12 * g, 0, t);
        this.playTone(3200, 1400, 0.22, 'sine', 0.09 * g, 0.03, t);
        break;
      case 'oil':
      case 'caltrop':
        this.playTone(140, 48, 0.28, 'triangle', 0.14 * g, 0, t);
        this.playNoise('bandpass', 1850, 980, 4.5, 0.36, 0.11 * g, 0, t);
        break;
      case 'shock':
      case 'emp':
      case 'laserGate':
      case 'harpoon':
      case 'skyMine':
        this.playTone(kind === 'laserGate' ? 1240 : 840, 72, 0.38, 'square', 0.12 * g, 0, t);
        this.playNoise('bandpass', 2600, 420, 2.0, 0.34, 0.16 * g, 0, t);
        break;
      case 'lavaGeyser':
      case 'ramPlow':
        this.playTone(115, 28, 0.62, 'sawtooth', 0.22 * g, 0, t);
        this.playNoise('lowpass', 2200, 140, 0.8, 0.66, 0.26 * g, 0, t);
        break;
      case 'cyberPylon':
      case 'volcanoRock':
      case 'duneBoulder':
      case 'sawblade':
      case 'gatling':
        this.playTone(220, 56, 0.26, 'sawtooth', 0.18 * g, 0, t);
        this.playNoise('bandpass', 1800, 320, 1.3, 0.26, 0.16 * g, 0, t);
        break;
      case 'sonic':
      case 'gustRing':
      case 'dustDevil':
        this.playTone(130, 36, 0.38, 'sawtooth', 0.18 * g, 0, t);
        this.playNoise('lowpass', 1600, 220, 0.8, 0.32, 0.16 * g, 0, t);
        break;
      case 'guardrail':
      case 'wall':
        this.playWallBump(worldPos, spatialOpts);
        break;
    }
  }

  /**
   * Starts or updates a continuous 3D HRTF spatialized screech + thruster roar
   * tracked to an in-flight missile's live world position, with Doppler pitch shift.
   */
  public updateMissileScreech(
    eventId: string,
    worldPos: SpatialVec3,
    spatialOpts?: SpatialAudioOptions,
  ): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const maxDist = Math.max(560, spatialOpts?.maxDistance ?? 560);
    const cue = computeSpatialCue(
      this.listenerPos,
      this.listenerForward,
      this.listenerUp,
      worldPos,
      maxDist,
    );
    const minGain = spatialOpts?.minGain ?? 0;
    const now = this.ctx.currentTime;

    let node = this.missileAudio.get(eventId);
    if (!node) {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      // Disable Web Audio panner distance rolloff (pure 3D direction) so computeMissileWarningGain owns the entire warning curve
      panner.distanceModel = 'inverse';
      panner.refDistance = 12;
      panner.maxDistance = Math.max(maxDist, 600);
      panner.rolloffFactor = 0;

      const airFilter = this.ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = cue.lowpassHz;
      airFilter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);

      const screechOsc = this.ctx.createOscillator();
      screechOsc.type = 'sawtooth';
      screechOsc.frequency.value = 1480;

      const screechFilter = this.ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1950;
      screechFilter.Q.value = 2.8;

      const screechGain = this.ctx.createGain();
      screechGain.gain.value = 0.55;

      const whineOsc = this.ctx.createOscillator();
      whineOsc.type = 'triangle';
      whineOsc.frequency.value = 2240;

      const whineGain = this.ctx.createGain();
      whineGain.gain.value = 0.32;

      const lfoOsc = this.ctx.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.value = 28;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 54;
      lfoOsc.connect(lfoGain);
      lfoGain.connect(screechOsc.frequency);

      const roarSrc = this.ctx.createBufferSource();
      roarSrc.buffer = this.noiseBuffer;
      roarSrc.loop = true;
      const roarFilter = this.ctx.createBiquadFilter();
      roarFilter.type = 'bandpass';
      roarFilter.frequency.value = 1150;
      roarFilter.Q.value = 1.3;
      const roarGain = this.ctx.createGain();
      roarGain.gain.value = 0.65;

      screechOsc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(airFilter);

      whineOsc.connect(whineGain);
      whineGain.connect(airFilter);

      roarSrc.connect(roarFilter);
      roarFilter.connect(roarGain);
      roarGain.connect(airFilter);

      airFilter.connect(gain);
      gain.connect(panner);
      panner.connect(this.masterGain);

      screechOsc.start(now);
      whineOsc.start(now);
      lfoOsc.start(now);
      roarSrc.start(now, Math.random() * 0.5);

      node = {
        screechOsc,
        whineOsc,
        lfoOsc,
        lfoGain,
        roarSrc,
        roarFilter,
        airFilter,
        gain,
        panner,
        prevDist: cue.distance,
        prevTime: now,
      };
      this.missileAudio.set(eventId, node);
    }

    if ('positionX' in node.panner && node.panner.positionX) {
      node.panner.positionX.setTargetAtTime(worldPos.x, now, 0.02);
      node.panner.positionY.setTargetAtTime(worldPos.y, now, 0.02);
      node.panner.positionZ.setTargetAtTime(worldPos.z, now, 0.02);
    } else {
      (node.panner as PannerNode & { setPosition?: (x: number, y: number, z: number) => void }).setPosition?.(
        worldPos.x,
        worldPos.y,
        worldPos.z,
      );
    }

    // Frame-rate-independent Doppler shift: rising pitch on approach, falling on recede
    const dtAudio = Math.max(0.008, now - node.prevTime);
    const radialVel = (node.prevDist - cue.distance) / dtAudio;
    node.prevDist = cue.distance;
    node.prevTime = now;
    const doppler = Math.max(0.84, Math.min(1.24, 1 + radialVel * 0.0022));
    node.screechOsc.frequency.setTargetAtTime(1480 * doppler, now, 0.04);
    node.whineOsc.frequency.setTargetAtTime(2240 * doppler, now, 0.04);

    // Wide-radius incoming warning swell audible up to 560m (~5.4s closing warning)
    const targetVol = computeMissileWarningGain(cue.distance, maxDist, minGain);
    node.airFilter.frequency.setTargetAtTime(Math.max(2400, cue.lowpassHz), now, 0.03);
    node.gain.gain.setTargetAtTime(targetVol, now, 0.03);
  }

  /** Stops and disposes the 3D screech synth for a specific missile. */
  public stopMissileScreech(eventId: string): void {
    const node = this.missileAudio.get(eventId);
    if (!node) return;
    this.missileAudio.delete(eventId);
    this.teardownMissileNode(node);
  }

  /** Stops all active 3D missile screeches (used on pause, seek, exit, or mute). */
  public stopAllMissileScreeches(): void {
    this.missileAudio.forEach((node) => this.teardownMissileNode(node));
    this.missileAudio.clear();
  }

  private teardownMissileNode(node: ActiveMissileAudio): void {
    try {
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        node.gain.gain.setTargetAtTime(0.0001, now, 0.015);
        const stopAt = now + 0.06;
        node.screechOsc.stop(stopAt);
        node.whineOsc.stop(stopAt);
        node.lfoOsc.stop(stopAt);
        node.roarSrc.stop(stopAt);
      } else {
        node.screechOsc.stop();
        node.whineOsc.stop();
        node.lfoOsc.stop();
        node.roarSrc.stop();
      }
    } catch {
      // ignore already-stopped nodes
    }
  }

  public playRespawnShield(worldPos?: SpatialVec3, spatialOpts?: SpatialAudioOptions): void {
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 90,
      false,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    const t = out.target;
    const g = out.gainScale;
    this.playTone(392, 784, 0.22, 'sine', 0.1 * g, 0, t);
    this.playTone(587.33, 1174.66, 0.26, 'triangle', 0.08 * g, 0.05, t);
    this.playNoise('highpass', 2600, 5400, 1.8, 0.18, 0.05 * g, 0, t);
  }

  /** A distant report with a low echo and a short scatter of crackle. */
  public playFirework(position: SpatialVec3): void {
    if (this.muted) return;
    const out = this.createSpatialOutput(position, 460, false, .07, true);
    if (!out) return;
    const { target, gainScale } = out;
    this.playNoise('lowpass', 780, 62, .75, .68, .46 * gainScale, 0, target);
    this.playNoise('bandpass', 220, 76, 1.1, .86, .28 * gainScale, .14, target);
    for (const delay of [.18, .26, .32, .46]) {
      this.playNoise('highpass', 2800, 900, .8, .075, .04 * gainScale, delay, target);
    }
  }

  public playHit(): void {
    this.playImpact('rocket');
  }

  public playWallBump(worldPos?: SpatialVec3, spatialOpts?: SpatialAudioOptions): void {
    const out = this.createSpatialOutput(
      worldPos,
      spatialOpts?.maxDistance ?? 70,
      false,
      spatialOpts?.minGain ?? 0,
    );
    if (!out) return;
    this.playTone(135, 48, 0.15, 'triangle', 0.12 * out.gainScale, 0, out.target);
    this.playNoise('bandpass', 920, 260, 1.6, 0.12, 0.1 * out.gainScale, 0, out.target);
  }

  public playCountdown(isGo: boolean): void {
    if (isGo) {
      this.playTone(587.33, 880, 0.36, 'triangle', 0.15);
      this.playTone(880, 1174.66, 0.34, 'sine', 0.11, 0.04);
      this.playExhaustPop(0.09, 0.05);
    } else {
      this.playTone(440, 420, 0.16, 'triangle', 0.11);
    }
  }

  public playFinish(): void {
    this.playTone(523.25, 523.25, 0.16, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.13, 0.12);
    this.playTone(783.99, 783.99, 0.2, 'triangle', 0.14, 0.24);
    this.playTone(1046.5, 1046.5, 0.48, 'triangle', 0.15, 0.36);
    this.playNoise('highpass', 3000, 6200, 1.0, 0.4, 0.06, 0.36);
  }

  public playUiTick(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone(660 * jitter, 520 * jitter, 0.055, 'triangle', 0.055);
  }

  public dispose(): void {
    this.stopVoices();
    this.stopAllMissileScreeches();
    this.bgmDesiredActive = false;
    this.stopBgmNode();
    try {
      this.engineMainOsc?.stop();
      this.engineSubOsc?.stop();
      this.engineRaspOsc?.stop();
      this.engineWhineOsc?.stop();
      this.engineNoiseSrc?.stop();
      this.rivalOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
  }
}
